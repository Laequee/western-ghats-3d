// Western Ghats and Deccan in 3D. Plain script, no build step. three.js r128.
{
const $ = id => document.getElementById(id);
const OV = window.WG_OVERVIEW, OL = window.WG_OVERLAY;
if (!OV || !window.THREE || !window.WG_PLACES) { $('load').textContent = 'Could not load the terrain files. Keep the data folder next to index.html.'; throw new Error('missing data'); }
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 860px)');

// ================= geography =================
const LAT0 = (OV.north + OV.south) / 2, LON0 = (OV.west + OV.east) / 2;
const COSL = Math.cos(LAT0 * Math.PI / 180);
const M2U = 1 / 111000;                       // metres -> scene units (1 unit = 1 degree of latitude)
const toX = lon => (lon - LON0) * COSL, toZ = lat => -(lat - LAT0);
const toLon = x => x / COSL + LON0, toLat = z => -z + LAT0;
const inBox = (lat, lon) => lat <= OV.north && lat >= OV.south && lon >= OV.west && lon <= OV.east;
const b64i16 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Int16Array(u.buffer); };
OV.zz = b64i16(OV.z);

const S = { exag: 18, autoEx: true, sea: 0, mode: 0, rivers: true, states: true, labels: true, regions: true, land: true, haze: true, glow: false,
  cats: new Set(['region', 'peak', 'pass', 'hill', 'falls', 'dam', 'heritage', 'city']) };
const seaEff = () => Math.max(3, S.sea);
const chunks = new Map();

function gridSample(z, w, h, x, y) {
  const ix = Math.max(0, Math.min(w - 2, Math.floor(x))), iy = Math.max(0, Math.min(h - 2, Math.floor(y)));
  const fx = Math.min(1, Math.max(0, x - ix)), fy = Math.min(1, Math.max(0, y - iy));
  return (z[iy * w + ix] * (1 - fx) + z[iy * w + ix + 1] * fx) * (1 - fy) + (z[(iy + 1) * w + ix] * (1 - fx) + z[(iy + 1) * w + ix + 1] * fx) * fy;
}
function elevAt(lat, lon) {
  const c = chunks.get(Math.floor(lat) + '_' + Math.floor(lon));
  if (c && c.z) { const n = c.n, st = 1 / (n - 1); return gridSample(c.z, n, n, (lon - Math.floor(lon)) / st, (Math.floor(lat) + 1 - lat) / st); }
  return gridSample(OV.zz, OV.w, OV.h, (lon - OV.west) / OV.step, (OV.north - lat) / OV.step);
}
const yAt = (lat, lon) => Math.max(elevAt(lat, lon), seaEff()) * M2U * S.exag;
function slopeAt(lat, lon, d = 0.004) {
  const ex = (elevAt(lat, lon + d) - elevAt(lat, lon - d)) / (2 * d * 111000 * Math.cos(lat * Math.PI / 180)), ey = (elevAt(lat + d, lon) - elevAt(lat - d, lon)) / (2 * d * 111000);
  return Math.atan(Math.hypot(ex, ey)) * 180 / Math.PI;
}
function km(a, b) {
  const r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lon - a.lon) * r;
  const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
function bearing(a, b) {
  const ang = Math.atan2((b.lon - a.lon) * Math.cos(a.lat * Math.PI / 180), b.lat - a.lat) * 180 / Math.PI;
  return ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(((ang + 360) % 360) / 45) % 8];
}

// ================= colour ramps =================
const RAMP = [[-1, [60, 122, 72]], [150, [98, 146, 80]], [400, [158, 172, 92]], [650, [206, 186, 112]], [900, [196, 146, 88]], [1300, [160, 104, 72]], [1800, [126, 98, 88]], [2400, [236, 232, 224]]];
const SLOPE = [[0, [236, 238, 226]], [4, [168, 200, 140]], [10, [232, 200, 90]], [20, [226, 120, 60]], [35, [150, 30, 40]]];
const f3 = c => `vec3(${c.map(v => (v / 255).toFixed(3)).join(',')})`;
const glRamp = (name, stops) => `vec3 ${name}(float e){vec3 c=${f3(stops[0][1])};` + stops.slice(1).map((s, i) => `c=mix(c,${f3(s[1])},smoothstep(${stops[i][0].toFixed(1)},${s[0].toFixed(1)},e));`).join('') + 'return c;}';
const cssRamp = (stops, max) => 'linear-gradient(90deg,' + stops.map(s => `rgb(${s[1]}) ${Math.max(0, s[0] / max * 100).toFixed(1)}%`).join(',') + ')';
const rampJS = e => { if (e <= 3) return [32, 84, 120]; let c = RAMP[0][1]; for (let i = 1; i < RAMP.length; i++) { const [a] = RAMP[i - 1], [b, cb] = RAMP[i]; const t = Math.min(1, Math.max(0, (e - a) / (b - a))); c = c.map((v, k) => v + (cb[k] - v) * t); } return c; };

// ================= scene =================
const stage = $('stage'), cv = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xdfe9ef, 20, 80);
const camera = new THREE.PerspectiveCamera(38, 1, 0.02, 120);
const controls = new THREE.OrbitControls(camera, cv);
controls.enableDamping = true; controls.dampingFactor = 0.06; controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 0.12; controls.maxDistance = 40; controls.autoRotateSpeed = 0.5; controls.screenSpacePanning = false;
controls.enableZoom = true; // pinch zoom; the wheel is handled below (zoom to cursor)

const U = { uS: { value: M2U * S.exag }, uSea: { value: seaEff() }, uMode: { value: 0 },
  uBox: { value: new THREE.Vector4(toX(OV.west), toX(OV.east), toZ(OV.north), toZ(OV.south)) } };

// ================= landform regions =================
// Classified from the terrain itself (crest line, height, distance from the coast), plus
// hand-drawn outlines for the broken Eastern Ghats and the Satpura. Approximate by design.
const LAND = [null,
  { n: 'Western Ghats', c: [255, 92, 56], one: 'The steep western rim of the plateau: a scarp up to about 1,000 m high, facing the Arabian Sea.', places: ['Western Ghats', 'Sahyadri', 'Nilgiris', 'Cardamom Hills'] },
  { n: 'Deccan Plateau', c: [255, 196, 40], one: 'The great plateau behind the Ghats, mostly 300 to 900 m high and tilted gently east.', places: ['Deccan Plateau'] },
  { n: 'Eastern Ghats', c: [186, 130, 255], one: 'Lower, broken hills on the eastern side, cut through by the big east-flowing rivers.', places: ['Eastern Ghats', 'Nallamala Hills'] },
  { n: 'Western coastal plain', c: [30, 220, 200], one: 'The narrow lowland between the Ghats and the Arabian Sea: Konkan in the north, Malabar in the south.', places: ['Konkan', 'Malabar Coast'] },
  { n: 'Eastern coastal plain', c: [150, 230, 80], one: 'The broad, flat east coast, built up by the deltas of the rivers that cross the plateau.', places: ['Coromandel Coast'] },
  { n: 'Satpura Range', c: [255, 120, 205], one: 'Hills between the Narmada and Tapi rift valleys, the northern edge of the Deccan.', places: ['Satpura Range'] },
  // sub-regions of the Deccan Plateau (sub: parent id)
  { n: 'Mysore Plateau', sub: 2, c: [255, 150, 20], one: 'Also called the Karnataka or South Karnataka Plateau: a smaller, higher part of the southern Deccan, mostly 600 to 900 m, drained mainly by the Kaveri.', places: ['Mysore Plateau'] },
  { n: 'Telangana Plateau', sub: 2, c: [255, 226, 110], one: 'The lower, rolling northeastern Deccan, drained by the Godavari and Krishna.', places: ['Telangana Plateau'] }];
const landRgb = k => `rgb(${LAND[k].c.join(',')})`;
const placeLand = {}; LAND.forEach((l, i) => l && l.places.forEach(n => placeLand[n] = i));
const inPoly = (x, y, P) => { let o = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) o = !o; } return o; };
const EG_POLYS = [
  [[[81.3, 17.2], [82.2, 17.0], [83.1, 17.6], [83.9, 18.4], [84.6, 19.0], [84.6, 20.6], [83.6, 20.2], [82.8, 19.4], [82.2, 18.7], [81.5, 18.0]], 400],
  [[[78.2, 14.9], [78.9, 14.7], [79.25, 15.4], [79.2, 16.3], [78.9, 16.6], [78.5, 16.4], [78.3, 15.7]], 380],
  [[[78.7, 13.3], [79.6, 13.6], [79.7, 14.3], [79.4, 15.0], [79.0, 14.8], [78.9, 14.0]], 350],
  [[[78.0, 11.1], [78.6, 11.1], [79.1, 12.3], [79.0, 12.9], [78.4, 12.8], [78.1, 11.8]], 650]];
const SATPURA = [[73.8, 21.3], [75.5, 21.35], [76.5, 21.25], [78.0, 21.45], [79.0, 21.6], [80.6, 22.0], [81.3, 22.5], [81.3, 22.8], [77.8, 22.6], [76.5, 22.3], [75.0, 22.05], [73.8, 21.85]];
const REG = (() => {
  const w = OV.w, h = OV.h, z = OV.zz, st = OV.step, ids = new Uint8Array(w * h), run = Math.round(0.3 / st);
  const coast = new Int32Array(h).fill(-1), ecoast = new Int32Array(h).fill(-1), crest = new Int32Array(h).fill(-1);
  const land = (r, c) => z[r * w + c] > 3;
  for (let r = 0; r < h; r++) {
    const lat = OV.north - r * st;
    for (let c = 0, n = 0; c < w; c++) { n = land(r, c) ? n + 1 : 0; if (n >= run) { coast[r] = c - run + 1; break; } }   // skip small islands
    for (let c = w - 1, n = 0; c >= 0; c--) { n = land(r, c) ? n + 1 : 0; if (n >= run) { ecoast[r] = c + run - 1; break; } }
    if (coast[r] < 0 || lat < 8.1 || lat > 21.3) continue;
    let best = -1e9; for (let c = coast[r]; c < Math.min(w, coast[r] + Math.round(1.6 / st)); c++) if (z[r * w + c] > best) { best = z[r * w + c]; crest[r] = c; }
  }
  const cs = Int32Array.from(crest);
  for (let r = 0; r < h; r++) { if (crest[r] < 0) continue; const a = []; for (let k = -12; k <= 12; k++) if (crest[r + k] >= 0) a.push(crest[r + k]); a.sort((p, q) => p - q); cs[r] = a[a.length >> 1]; }
  const SOUTH = 11.62, east03 = Math.round(0.3 / st);
  for (let r = 0; r < h; r++) {
    const lat = OV.north - r * st, co = coast[r], cr = cs[r];
    let firstWG = -1;
    for (let c = 0; c < w; c++) {
      const i = r * w + c, e = z[i]; if (e <= 3) continue;
      const lon = OV.west + c * st; let k = 0;
      if (co >= 0 && lat >= 8.1) {
        if (lat >= SOUTH && lat <= 21.25 && cr >= 0) { if (c <= cr + east03 && e >= 300) k = 1; else if (c < cr && e < 300) k = 4; }
        else if (lat < SOUTH && c <= co + Math.round(2.1 / st) && e >= 450) k = 1;
      }
      if (k === 1 && firstWG < 0) firstWG = c;
      if (lat > 21 && inPoly(lon, lat, SATPURA)) k = e >= 400 ? 6 : 0;
      if (k !== 1 && k !== 6) for (const [P, m] of EG_POLYS) if (e >= m && inPoly(lon, lat, P)) { k = 3; break; }
      if (!k && lon >= 78 && e < 150 && lat <= 21.5 && ecoast[r] >= 0 && c >= ecoast[r] - Math.round(1.6 / st)) k = 5;
      if (!k && e >= 250 && lat >= 11.5 && lat <= (lon < 76.5 ? 21.15 : 21.6) && !inPoly(lon, lat, SATPURA)) {
        const eastOk = cr >= 0 ? c > cr : (lat >= SOUTH ? lon > 74.5 : co >= 0 && c > co + Math.round(1.0 / st));
        if (eastOk) k = 2;
      }
      if (k === 2) {   // Deccan sub-regions: Mysore by height (it stands higher), Telangana by an approximate outline
        if (lat < 15.2 && lon < 78.7 && e >= 600) k = 7;
        else if (lat >= 15.8 && lat <= 19.9 && lon >= 77.3 && lon <= 81.3) k = 8;
      }
      ids[i] = k;
    }
    if (lat < SOUTH && firstWG > 0) for (let c = 0; c < firstWG; c++) { const i = r * w + c; if (z[i] > 3 && !ids[i]) ids[i] = 4; }
  }
  // tidy speckle: a cell joins a clear majority of its 3x3 neighbourhood
  const out = Uint8Array.from(ids), cnt = new Uint8Array(16);
  for (let r = 1; r < h - 1; r++) for (let c = 1; c < w - 1; c++) {
    if (z[r * w + c] <= 3) continue; cnt.fill(0);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) cnt[ids[(r + a) * w + c + b]]++;
    for (let k = 0; k < LAND.length; k++) if (cnt[k] >= 6 && k !== ids[r * w + c]) { out[r * w + c] = k; break; }
  }
  const px = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) px[i * 4] = out[i];
  const tex = new THREE.DataTexture(px, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  return { ids: out, tex };
})();
const landAt = (lat, lon) => { if (!inBox(lat, lon)) return 0; const c = Math.round((lon - OV.west) / OV.step), r = Math.round((OV.north - lat) / OV.step); return REG.ids[r * OV.w + c] || 0; };
const palData = new Uint8Array(64), palTex = new THREE.DataTexture(palData, 16, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
palTex.magFilter = palTex.minFilter = THREE.NearestFilter; palTex.generateMipmaps = false;
let palKey = null;
function setPalette(hi) {
  hi = new Set(hi); LAND.forEach((l, i) => { if (l && l.sub && hi.has(l.sub)) hi.add(i); });
  const key = [...hi].sort().join(); if (key === palKey) return; palKey = key;
  LAND.forEach((l, i) => { if (!l) return; const a = hi.size ? (hi.has(i) ? 0.58 : 0.1) : 0.3; palData.set([l.c[0] * a, l.c[1] * a, l.c[2] * a, a * 255].map(Math.round), i * 4); });
  palTex.needsUpdate = true;
  document.querySelectorAll('.landkey button').forEach(b => b.classList.toggle('on', hi.has(+b.dataset.k)));
}
setPalette(new Set());
Object.assign(U, { uReg: { value: REG.tex }, uPalT: { value: palTex }, uRegN: { value: new THREE.Vector2(OV.w, OV.h) }, uRegA: { value: 1 } });

// satellite imagery: Sentinel-2 cloudless 2016 by EOX (CC BY 4.0), baked into data/ as JPEG data URLs
const satLoader = new THREE.TextureLoader();
function makeSatTex(url, onload) {
  const t = satLoader.load(url, onload); t.flipY = false; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t;
}
const OV_SATBOX = new THREE.Vector4(toX(OV.west), toX(OV.east), toZ(OV.north), toZ(OV.south));
const ovSat = window.WG_SAT_OV ? makeSatTex(window.WG_SAT_OV, tex => { try { mbase.getContext('2d').drawImage(tex.image, 0, 0, mbase.width, mbase.height); } catch (e) { } }) : null;
function terrainMat(front, sat) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, polygonOffset: front, polygonOffsetFactor: front ? -1 : 0, polygonOffsetUnits: front ? -4 : 0 });
  m.userData.u = sat || { uSat: { value: ovSat }, uSatBox: { value: OV_SATBOX } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, m.userData.u);
    sh.vertexShader = 'attribute float elev;attribute vec2 grad;uniform float uS;uniform float uSea;varying float vElev;varying float vSlope;varying vec2 vW;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = elev<=uSea ? vec3(0.,1.,0.) : normalize(vec3(-grad.x*uS,1.,-grad.y*uS));')
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, max(elev,uSea)*uS, position.z); vElev=elev; vSlope=degrees(atan(length(grad)/111000.)); vW=(modelMatrix*vec4(transformed,1.)).xz;');
    sh.fragmentShader = 'uniform float uSea;uniform int uMode;uniform vec4 uBox;uniform sampler2D uSat;uniform vec4 uSatBox;uniform sampler2D uReg;uniform sampler2D uPalT;uniform vec2 uRegN;uniform float uRegA;varying float vElev;varying float vSlope;varying vec2 vW;\n' + 'float rid(vec2 i){return floor(texture2D(uReg,(i+0.5)/uRegN).r*255.+0.5);}\nvec4 rpal(float k){return texture2D(uPalT,vec2((k+0.5)/16.,0.5));}\n' + glRamp('rampE', RAMP) + '\n' + glRamp('rampS', SLOPE) + '\n' + sh.fragmentShader
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
        if(vW.x<uBox.x||vW.x>uBox.y||vW.y<uBox.z||vW.y>uBox.w) discard;
        vec3 col = rampE(vElev);
        if(uMode==1) col = rampS(vSlope);
        if(uMode==2) col = vec3(0.80,0.79,0.76);
        if(uMode==4){ vec2 st = vec2((vW.x-uSatBox.x)/(uSatBox.y-uSatBox.x), (vW.y-uSatBox.z)/(uSatBox.w-uSatBox.z)); col = texture2D(uSat, st).rgb*1.3; }
        if(uRegA>0.001 && vElev>uSea){
          vec2 g = vec2((vW.x-uBox.x)/(uBox.y-uBox.x), (vW.y-uBox.z)/(uBox.w-uBox.z))*(uRegN-1.), i0 = floor(g), f = g-i0;
          float ra = rid(i0), rb = rid(i0+vec2(1.,0.)), rc = rid(i0+vec2(0.,1.)), rd = rid(i0+vec2(1.,1.));
          vec4 p = mix(mix(rpal(ra),rpal(rb),f.x), mix(rpal(rc),rpal(rd),f.x), f.y);
          float mn = min(min(ra>0.?ra:99.,rb>0.?rb:99.),min(rc>0.?rc:99.,rd>0.?rd:99.)), mx = max(max(ra,rb),max(rc,rd));
          col = col*(1.-p.a*uRegA) + p.rgb*uRegA;
          float fa = ra>6.5?2.:ra, fb = rb>6.5?2.:rb, fc = rc>6.5?2.:rc, fd = rd>6.5?2.:rd;
          float fmn = min(min(fa>0.?fa:99.,fb>0.?fb:99.),min(fc>0.?fc:99.,fd>0.?fd:99.)), fmx = max(max(fa,fb),max(fc,fd));
          if(fmn<99. && fmx>fmn) col = mix(col, vec3(1.), 0.65*uRegA*uRegA);
          else if(mn<99. && mx>mn) col = mix(col, vec3(1.), 0.3*uRegA*uRegA);
        }
        if(uMode==4 && uSea<3.5){ }
        else if(vElev<=uSea){ vec3 w = mix(vec3(0.20,0.46,0.62), vec3(0.06,0.22,0.38), clamp((uSea-vElev)/400.,0.,1.)); col = uMode==4 && vElev>3. ? mix(col, w, 0.78) : w; }
        else if(uMode==3){
          float t = vElev/100.; float d = abs(fract(t+0.5)-0.5)/max(fwidth(t),1e-4);
          float major = 1.-step(0.5, abs(mod(floor(t+0.5),5.)));
          col = mix(col, col*0.32, (1.-min(d,1.))*(0.45+0.45*major));
        }
        vec4 diffuseColor = vec4(col, opacity);`);
  };
  return m;
}
const ovMat = terrainMat(false);

function buildGeom(z, w, h, stepDeg) {
  const g = new THREE.PlaneGeometry(stepDeg * (w - 1) * COSL, stepDeg * (h - 1), w - 1, h - 1);
  g.rotateX(-Math.PI / 2);
  const el = new Float32Array(w * h), gr = new Float32Array(w * h * 2), dx = 2 * stepDeg * COSL, dz = 2 * stepDeg;
  const L = (r, c) => Math.max(0, z[Math.min(h - 1, Math.max(0, r)) * w + Math.min(w - 1, Math.max(0, c))]);
  for (let r = 0, i = 0; r < h; r++) for (let c = 0; c < w; c++, i++) {
    el[i] = z[i]; gr[i * 2] = (L(r, c + 1) - L(r, c - 1)) / dx; gr[i * 2 + 1] = (L(r + 1, c) - L(r - 1, c)) / dz;
  }
  g.setAttribute('elev', new THREE.BufferAttribute(el, 1));
  g.setAttribute('grad', new THREE.BufferAttribute(gr, 2));
  g.deleteAttribute('uv');
  return g;
}
const ov = new THREE.Mesh(buildGeom(OV.zz, OV.w, OV.h, OV.step), ovMat);
ov.frustumCulled = false; scene.add(ov);
const W = (OV.east - OV.west) * COSL, H = OV.north - OV.south;
const base = new THREE.Mesh(new THREE.BoxGeometry(W, 0.1, H), new THREE.MeshStandardMaterial({ color: 0x24302b, roughness: 1 }));
base.position.y = -0.08; scene.add(base);
scene.add(new THREE.HemisphereLight(0xe4f0ff, 0x3b3226, 0.5));
const sun = new THREE.DirectionalLight(0xfff2de, 1.1); scene.add(sun); scene.add(sun.target);
function setSun() {
  const az = +$('sunAz').value * Math.PI / 180, al = +$('sunAlt').value * Math.PI / 180;
  sun.position.set(Math.sin(az) * Math.cos(al) * 30, Math.sin(al) * 30, -Math.cos(az) * Math.cos(al) * 30);
  $('sunAzOut').textContent = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(+$('sunAz').value / 45) % 8];
  $('sunAltOut').textContent = $('sunAlt').value + '°';
}
const hazeProbe = document.createElement('i'); hazeProbe.style.cssText = 'position:absolute;width:0;height:0;color:var(--haze)'; stage.appendChild(hazeProbe);
function setHaze() {
  const m = getComputedStyle(hazeProbe).color.match(/[\d.]+/g);
  scene.fog.color.setRGB(m ? m[0] / 255 : 0.87, m ? m[1] / 255 : 0.91, m ? m[2] / 255 : 0.94);
  stage.style.background = S.haze ? '' : 'var(--bg)';
}

// ================= overlays =================
const ovl = new THREE.Group(); scene.add(ovl);
const riverMat = new THREE.LineBasicMaterial({ color: 0x3fa9e0, transparent: true, opacity: 0.9 });
const lakeMat = new THREE.LineBasicMaterial({ color: 0x8fd3ff });
const stateMat = new THREE.LineBasicMaterial({ color: 0xfff4e0, transparent: true, opacity: 0.75 });
function setGlow(on) { S.glow = on; riverMat.color.set(on ? 0x8ff0ff : 0x3fa9e0); riverMat.opacity = on ? 1 : 0.9; }
function drape(lines, step) {
  const pts = [];
  for (const l of lines) for (let i = 1; i < l.length; i++) {
    const [a0, a1] = l[i - 1], [b0, b1] = l[i], n = Math.max(1, Math.ceil(Math.hypot(b0 - a0, b1 - a1) / step));
    for (let k = 0; k < n; k++) for (const t of [k / n, (k + 1) / n]) {
      const lon = a0 + (b0 - a0) * t, lat = a1 + (b1 - a1) * t; pts.push(toX(lon), yAt(lat, lon) + 0.0025 + 0.00012 * S.exag, toZ(lat));
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); return g;
}
function buildOverlays() {
  ovl.children.forEach(o => o.geometry.dispose()); ovl.clear();
  if (S.rivers) {
    ovl.add(new THREE.LineSegments(drape(OL.rivers.flatMap(r => r.l), 0.01), riverMat));
    ovl.add(new THREE.LineSegments(drape(OL.lakes.flatMap(r => r.l), 0.01), lakeMat));
  }
  if (S.states) ovl.add(new THREE.LineSegments(drape(OL.states, 0.01), stateMat));
  ovl.children.forEach(o => { o.frustumCulled = false; o.renderOrder = 2; });
}
let ovlTimer; const rebuildOverlaysSoon = () => { clearTimeout(ovlTimer); ovlTimer = setTimeout(() => { buildOverlays(); drawProfileLine(); }, 120); };

// ================= detail tiles =================
const chunkSet = new Set(OV.chunks); let loading = 0;
window.WG_TILE = (key, n, data) => {
  const c = chunks.get(key); loading = Math.max(0, loading - 1);
  if (!c || c.dead) return;
  const [la, lo] = key.split('_').map(Number);
  c.z = b64i16(data); c.n = n;
  c.mesh = new THREE.Mesh(buildGeom(c.z, n, n, 1 / (n - 1)), terrainMat(true));
  c.mesh.position.set(toX(lo + 0.5), 0, toZ(la + 0.5)); c.mesh.frustumCulled = false;
  scene.add(c.mesh); c.script.remove(); rebuildOverlaysSoon(); status();
};
function loadChunk(key) {
  const s = document.createElement('script'); s.src = `data/t_${key}.js`;
  s.onerror = () => { loading = Math.max(0, loading - 1); chunks.delete(key); };
  chunks.set(key, { script: s }); loading++; document.body.appendChild(s);
}
let satLoading = 0;
window.WG_SAT = (key, url) => {
  satLoading = Math.max(0, satLoading - 1);
  const c = chunks.get(key); if (!c || !c.mesh) return;
  const [la, lo] = key.split('_').map(Number);
  c.sat = makeSatTex(url, () => { if (!c.mesh) return; const u = c.mesh.material.userData.u; u.uSat.value = c.sat; u.uSatBox.value = new THREE.Vector4(toX(lo), toX(lo + 1), toZ(la + 1), toZ(la)); });
  if (c.satScript) c.satScript.remove();
};
function loadSat(key, c) {
  const s = document.createElement('script'); s.src = `data/s_${key}.js`;
  s.onerror = () => { satLoading = Math.max(0, satLoading - 1); };
  c.satScript = s; c.satReq = true; satLoading++; document.body.appendChild(s);
}
function dropChunk(key) {
  const c = chunks.get(key); if (!c) return;
  if (c.mesh) { scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh.material.dispose(); if (c.sat) c.sat.dispose(); c.mesh = null; } else c.dead = true;
  chunks.delete(key);
}
function manageChunks() {
  const t = controls.target, dist = camera.position.distanceTo(t), lat = toLat(t.z), lon = toLon(t.x), want = [];
  if (dist < 6) {
    const R = Math.max(0.9, Math.min(2.4, dist * 0.55));
    for (const k of chunkSet) { const [la, lo] = k.split('_').map(Number), d = Math.hypot(la + 0.5 - lat, (lo + 0.5 - lon) * COSL); if (d < R) want.push([d, k]); }
    want.sort((a, b) => a[0] - b[0]); want.length = Math.min(want.length, 14);
  }
  const keep = new Set(want.map(w => w[1])); let changed = false;
  for (const k of [...chunks.keys()]) if (!keep.has(k) && (chunks.size > 18 || dist >= 6)) { dropChunk(k); changed = true; }
  for (const [, k] of want) if (!chunks.has(k) && loading < 3) loadChunk(k);
  if (S.mode === 4) for (const [, k] of want) { const c = chunks.get(k); if (c && c.mesh && !c.satReq && satLoading < 2) loadSat(k, c); }
  if (changed) rebuildOverlaysSoon();
  status();
}
function status() {
  const n = [...chunks.values()].filter(c => c.mesh).length;
  $('status').hidden = !n && !loading;
  $('status').textContent = loading ? `Loading detail… ${n} tiles ready` : `Detail: ${n} tiles at ~450 m`;
}

// ================= places + labels =================
const CAT = {
  region: { n: 'Regions', one: 'Region', c: '#ffffff' }, peak: { n: 'Peaks', one: 'Peak', c: '#e2552d' }, pass: { n: 'Passes & gaps', one: 'Pass or gap', c: '#f2c14e' },
  hill: { n: 'Hill stations', one: 'Hill station', c: '#9be07a' }, falls: { n: 'Waterfalls', one: 'Waterfall', c: '#5cc8ff' }, dam: { n: 'Dams & reservoirs', one: 'Dam', c: '#2f8fd6' },
  heritage: { n: 'Parks & heritage', one: 'Park or heritage site', c: '#c88cf0' }, city: { n: 'Cities', one: 'City', c: '#ffffff' }
};
const PLACES = window.WG_PLACES.filter(p => CAT[p.t] && inBox(p.lat, p.lon));
const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const RANK = { sel: -2, pin: -1, region: 0, pass: 1, peak: 2, heritage: 3, falls: 4, hill: 5, dam: 6, city: 7 };
const labelsEl = $('labels');
PLACES.forEach((p, i) => {
  const d = document.createElement('div'); d.className = 'lb ' + p.t; d.style.setProperty('--c', CAT[p.t].c);
  if (p.t === 'region' && placeLand[p.n]) d.style.setProperty('--rc', landRgb(placeLand[p.n]));
  d.textContent = p.n; if (p.h) { const s = document.createElement('small'); s.textContent = p.h; d.appendChild(s); }
  d.dataset.i = i; d.setAttribute('role', 'button'); d.tabIndex = -1;
  labelsEl.appendChild(d); p.el = d; p.w = p.n.length * (p.t === 'region' ? 10 : 7.4) + 10; p.hgt = p.t === 'region' ? 24 : (p.h ? 38 : 25);
});
labelsEl.addEventListener('click', e => { const d = e.target.closest('.lb[data-i]'); if (d) selectPlace(PLACES[+d.dataset.i], true); });
const order = [...PLACES].sort((a, b) => RANK[a.t] - RANK[b.t]);
let highlight = new Set(), selected = null;
const pins = [];
const v3 = new THREE.Vector3();
function placeLabels() {
  const w = stage.clientWidth, h = stage.clientHeight, dist = camera.position.distanceTo(controls.target), taken = [];
  const first = [...pins, ...order.filter(p => p === selected || highlight.has(p.n))];
  for (const p of [...first, ...order.filter(p => p !== selected && !highlight.has(p.n))]) {
    const forced = p.t === 'pin' || p === selected || highlight.has(p.n);
    let show = forced || (S.labels && S.cats.has(p.t) && (p.t !== 'region' || S.regions));
    if (p.t === 'region' && dist < 2.2 && !forced) show = false;
    if (show) {
      v3.set(toX(p.lon), (p.t === 'region' ? 0.02 + yAt(p.lat, p.lon) : yAt(p.lat, p.lon) + 0.004), toZ(p.lat)).project(camera);
      if (v3.z > 1 || Math.abs(v3.x) > 1.05 || Math.abs(v3.y) > 1.05) show = false;
    }
    if (show) {
      const x = (v3.x + 1) / 2 * w, y = (1 - v3.y) / 2 * h, top = p.t === 'region' ? y - p.hgt / 2 : y - p.hgt;
      const r = { l: x - p.w / 2, r: x + p.w / 2, t: top, b: top + p.hgt };
      if (!forced && taken.some(o => r.l < o.r && r.r > o.l && r.t < o.b && r.b > o.t)) show = false;
      else { taken.push(r); p.el.style.left = x + 'px'; p.el.style.top = y + 'px'; }
    }
    p.el.style.display = show ? '' : 'none';
    if (p.t !== 'pin') p.el.classList.toggle('sel', p === selected || highlight.has(p.n));
  }
}

// ================= camera =================
let anim = null;
const camState = () => { const off = camera.position.clone().sub(controls.target), d = off.length(); return { d, az: Math.atan2(off.x, -off.z) * 180 / Math.PI, pitch: Math.asin(off.y / d) * 180 / Math.PI }; };
function camFor(lat, lon, dist, az, pitch) {
  const ex = S.autoEx ? autoExag(dist) : S.exag;
  const t = new THREE.Vector3(toX(lon), Math.max(0, elevAt(lat, lon)) * M2U * ex, toZ(lat)), a = az * Math.PI / 180, p = pitch * Math.PI / 180;
  return { t, c: t.clone().add(new THREE.Vector3(Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p)).multiplyScalar(dist)) };
}
// A view is {lat, lon, d, az, pitch}. Flights interpolate views, not raw positions, and arc out
// on long hops: zoom out, travel, zoom in (after Mapbox flyTo / van Wijk & Nuij smooth zooming).
let goal = null, storyFollow = false;
const angDiff = (a, b) => ((b - a + 540) % 360) - 180;
function getView() { const c = camState(), t = controls.target; return { lat: toLat(t.z), lon: toLon(t.x), d: c.d, az: c.az, pitch: c.pitch }; }
function applyView(v) { const r = camFor(v.lat, v.lon, v.d, v.az, v.pitch); controls.target.copy(r.t); camera.position.copy(r.c); }
function lerpView(a, b, t, arc) {
  const span = Math.hypot(b.lat - a.lat, (b.lon - a.lon) * COSL), tp = 0.5 - 0.5 * Math.cos(Math.PI * t), bump = Math.sin(Math.PI * t);
  let d = Math.exp(Math.log(a.d) + (Math.log(b.d) - Math.log(a.d)) * t);
  const lift = arc ? Math.max(0, span * 0.9 - Math.min(a.d, b.d) * 0.3) : 0;
  d += lift * bump;
  return { lat: a.lat + (b.lat - a.lat) * tp, lon: a.lon + (b.lon - a.lon) * tp, d, az: a.az + angDiff(a.az, b.az) * t,
    pitch: Math.min(80, a.pitch + (b.pitch - a.pitch) * t + (lift > 0 ? Math.min(14, lift * 6) * bump : 0)) };
}
function flyTo(lat, lon, dist, az = 200, pitch = 42, instant = false) {
  zoomVel = 0; goal = null; storyFollow = false;
  const to = { lat, lon, d: dist, az, pitch };
  if (instant || reduced.matches) { anim = null; applyView(to); return; }
  const from = getView(), span = Math.hypot(lat - from.lat, (lon - from.lon) * COSL);
  anim = { from, to, t0: performance.now(), dur: Math.min(3400, 900 + span * 240 + Math.abs(Math.log(dist / from.d)) * 260 + Math.abs(angDiff(from.az, az)) * 3) };
}
function approachGoal() {
  const v = getView(), f = reduced.matches ? 1 : 0.085, g = goal;
  const nv = { lat: v.lat + (g.lat - v.lat) * f, lon: v.lon + (g.lon - v.lon) * f, d: Math.exp(Math.log(v.d) + (Math.log(g.d) - Math.log(v.d)) * f), az: v.az + angDiff(v.az, g.az) * f, pitch: v.pitch + (g.pitch - v.pitch) * f };
  applyView(nv);
  if (!storyFollow && Math.abs(g.lat - nv.lat) + Math.abs(g.lon - nv.lon) < 2e-4 && Math.abs(Math.log(g.d / nv.d)) < 2e-3 && Math.abs(angDiff(nv.az, g.az)) < 0.1 && Math.abs(g.pitch - nv.pitch) < 0.1) goal = null;
}
// keyboard flying (Google Earth style): arrows/WASD move, Q/E turn, R/F tilt, +/- zoom
function nudge(e) {
  const g = goal ? { ...goal } : getView(), b = (g.az + 180) * Math.PI / 180, st = g.d * 0.07, k = e.key.toLowerCase();
  const mv = (ang, dist) => { g.lat += Math.cos(ang) * dist; g.lon += Math.sin(ang) * dist / COSL; };
  if (k === 'arrowup' || k === 'w') mv(b, st); else if (k === 'arrowdown' || k === 's') mv(b, -st);
  else if (k === 'arrowleft' || k === 'a') mv(b - Math.PI / 2, st); else if (k === 'arrowright' || k === 'd') mv(b + Math.PI / 2, st);
  else if (k === 'q') g.az -= 7; else if (k === 'e') g.az += 7;
  else if (k === 'r') g.pitch = Math.min(84, g.pitch + 5); else if (k === 'f') g.pitch = Math.max(8, g.pitch - 5);
  else if (k === '+' || k === '=') g.d = Math.max(controls.minDistance, g.d * 0.82); else if (k === '-' || k === '_') g.d = Math.min(controls.maxDistance, g.d / 0.82);
  else return false;
  g.lat = Math.min(OV.north, Math.max(OV.south, g.lat)); g.lon = Math.min(OV.east, Math.max(OV.west, g.lon));
  goal = g; anim = null; storyFollow = false; return true;
}
const HOME = [15.1, 78.3, 17, 205, 52];
const placeDist = p => p.t === 'region' ? 4 : p.t === 'city' ? 1.6 : 1.1;

// smooth zoom towards the cursor
let zoomVel = 0, zoomAnchor = null;
stage.addEventListener('wheel', e => {
  if (e.target !== cv && !labelsEl.contains(e.target)) return;
  e.preventDefault(); e.stopPropagation(); anim = null; goal = null; storyFollow = false;
  const hit = pick(e);
  zoomAnchor = hit ? new THREE.Vector3(toX(hit.lon), yAt(hit.lat, hit.lon), toZ(hit.lat)) : controls.target.clone();
  zoomVel += Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 100) * 0.16;
}, { capture: true, passive: false });
function applyZoom() {
  if (Math.abs(zoomVel) < 0.0005 || !zoomAnchor) { zoomVel = 0; return; }
  const s = Math.exp(zoomVel * 0.35), d = camera.position.distanceTo(controls.target) * s;
  if ((d < controls.minDistance && s < 1) || (d > controls.maxDistance && s > 1)) { zoomVel = 0; return; }
  camera.position.sub(zoomAnchor).multiplyScalar(s).add(zoomAnchor);
  controls.target.sub(zoomAnchor).multiplyScalar(s).add(zoomAnchor);
  zoomVel *= reduced.matches ? 0 : 0.78;
}
cv.addEventListener('dblclick', e => {
  const ll = pick(e); if (!ll) return; const c = camState();
  flyTo(ll.lat, ll.lon, Math.max(0.3, c.d * 0.45), c.az, c.pitch);
});
$('compass').onclick = () => { const c = camState(); const t = controls.target; flyTo(toLat(t.z), toLon(t.x), c.d, 180, c.pitch); };

// touch: one finger scrolls the page on phones, two fingers move the map
function setTouchMode() { cv.style.touchAction = narrow.matches ? 'pan-y' : 'none'; }
stage.addEventListener('touchstart', e => {
  if (!narrow.matches || e.target !== cv) return;
  if (e.touches.length === 1) { e.stopPropagation(); showHint(); }
}, { capture: true, passive: true });
stage.addEventListener('touchmove', e => {
  if (!narrow.matches || e.target !== cv) return;
  if (e.touches.length === 1) e.stopPropagation(); else e.preventDefault();
}, { capture: true, passive: false });
let hintShown = false;
function showHint() {
  if (hintShown) return; hintShown = true;
  try { if (localStorage.getItem('wg-hint')) return; localStorage.setItem('wg-hint', '1'); } catch (e) { }
  $('hint').hidden = false; setTimeout(() => $('hint').hidden = true, 3500);
}

// ================= picking =================
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(ev) {
  const r = cv.getBoundingClientRect();
  ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const o = ray.ray.origin, d = ray.ray.direction, p = new THREE.Vector3();
  const above = t => { p.copy(o).addScaledVector(d, t); const lat = toLat(p.z), lon = toLon(p.x); if (!inBox(lat, lon)) return p.y > 0 ? 1 : -2; return p.y - yAt(lat, lon); };
  let t0 = 0, t = 0.02;
  while (t < 90) {
    const a = above(t);
    if (a === -2) { if (d.y >= 0) return null; }
    else if (a < 0) { for (let i = 0; i < 18; i++) { const m = (t0 + t) / 2; if (above(m) < 0) t = m; else t0 = m; } p.copy(o).addScaledVector(d, t); return { lat: toLat(p.z), lon: toLon(p.x) }; }
    t0 = t; t += 0.004 + t * 0.006;
  }
  return null;
}

// ================= infographic card =================
function westCoast(lat, lon) { for (let x = lon; x >= OV.west; x -= 0.01) if (elevAt(lat, x) <= 3) return x; return null; }
function crestSide(lat, lon) {
  if (lat > 21 && lon < 78.5) return { k: 'west', t: '<b>Narmada–Tapi country.</b> Rivers here run west along rift valleys to the Arabian Sea.' };
  const coast = westCoast(lat, lon);
  if (coast === null || lat < 8.1) return null;
  let best = -1e9, crest = coast;
  for (let x = coast; x <= Math.min(OV.east, coast + 1.6); x += 0.01) { const e = elevAt(lat, x); if (e > best) { best = e; crest = x; } }
  const dk = (lon - crest) * 111 * Math.cos(lat * Math.PI / 180);
  if (dk < -2) return { k: 'west', t: `<b>West of the Ghats crest</b>, about ${Math.round(-dk)} km. Water here generally drains west to the Arabian Sea.` };
  if (dk <= 2) return { k: 'crest', t: '<b>On the Ghats crest.</b> The divide between Arabian Sea and Bay of Bengal drainage runs close by.' };
  return { k: 'east', t: `<b>East of the Ghats crest</b>, about ${Math.round(dk)} km. Water here generally drains east across the plateau towards the Bay of Bengal.` };
}
function cardStats(lat, lon) {
  const e = elevAt(lat, lon);
  let lo = 1e9, hi = -1e9;
  for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) {
    if (i * i + j * j > 81) continue; const v = elevAt(lat + i * 0.01, lon + j * 0.01 / Math.cos(lat * Math.PI / 180)); if (v > 3) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  }
  let steep = 0;
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) steep = Math.max(steep, slopeAt(lat + i * 0.005, lon + j * 0.005));
  const coast = westCoast(lat, lon);
  return { e, relief: hi > lo ? hi - lo : 0, steep, sea: coast === null ? null : (lon - coast) * 111 * Math.cos(lat * Math.PI / 180) };
}
function sectionSvg(lat, lon) {
  const svg = $('cardSec'), w = svg.clientWidth || 318, h = 96, a = Math.max(OV.west, lon - 1.3), b = Math.min(OV.east, lon + 1.3), N = 180;
  const pts = Array.from({ length: N + 1 }, (_, i) => { const x = a + (b - a) * i / N; return [x, elevAt(lat, x)]; });
  const hi = Math.max(600, ...pts.map(p => p[1])) * 1.1, lo = -60, sea = seaEff();
  const X = x => (x - a) / (b - a) * w, Y = e => 6 + (1 - (e - lo) / (hi - lo)) * (h - 22);
  const land = pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(Math.max(p[1], lo)).toFixed(1)).join('');
  const ex = X(lon), ey = Y(elevAt(lat, lon));
  svg.innerHTML = `<rect x="0" y="${Y(sea)}" width="${w}" height="${h - 16 - Y(sea)}" fill="#3a86b4" opacity=".5"/>`
    + `<path d="${land}L${w} ${h - 16}L0 ${h - 16}Z" fill="#b99363" opacity=".9"/><path d="${land}" fill="none" stroke="#7a5638" stroke-width="1.2"/>`
    + `<line x1="${ex}" x2="${ex}" y1="${ey}" y2="${h - 16}" stroke="#e2552d" stroke-dasharray="3 2"/><circle cx="${ex}" cy="${ey}" r="4.5" fill="#e2552d" stroke="#fff" stroke-width="1.5"/>`
    + `<text x="2" y="${h - 3}">West · ${Math.round((lon - a) * 111 * Math.cos(lat * Math.PI / 180))} km</text><text x="${w - 2}" y="${h - 3}" text-anchor="end">${Math.round((b - lon) * 111 * Math.cos(lat * Math.PI / 180))} km · East</text>`;
}
function nearby(lat, lon, self) {
  return PLACES.filter(p => p !== self && p.t !== 'region').map(p => [p, km({ lat, lon }, p)]).sort((a, b) => a[1] - b[1]).slice(0, 3);
}
function summit(lat, lon) {
  let best = { lat, lon, e: elevAt(lat, lon) };
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const la = lat + i * 0.005, lo = lon + j * 0.005, e = elevAt(la, lo); if (e > best.e) best = { lat: la, lon: lo, e }; }
  return best;
}
let cardLand = 0;
function openCard(o) {
  if (o.place && o.place.t === 'peak') { const s = summit(o.lat, o.lon); o = { ...o, lat: s.lat, lon: s.lon }; }
  const { lat, lon } = o, st = cardStats(lat, lon), side = crestSide(lat, lon), cat = o.place ? CAT[o.place.t] : null;
  const fmt = n => Math.round(n).toLocaleString();
  const wet = st.e <= seaEff();
  const near = nearby(lat, lon, o.place);
  const lk = wet ? 0 : landAt(lat, lon); cardLand = lk;
  const title = o.place ? o.place.n : `${lat.toFixed(3)}° N, ${lon.toFixed(3)}° E`;
  const kind = o.place ? `<i style="--c:${cat.c === '#ffffff' ? 'var(--mute)' : cat.c}"></i><b>${esc(cat.one)}</b>${o.place.h ? ' · ' + esc(o.place.h) + ' surveyed' : ''}`
    : `<i style="--c:var(--acc)"></i><b>Point on the terrain</b> · ${Math.round(near[0][1])} km ${bearing(near[0][0], o)} of ${esc(near[0][0].n)}`;
  const note = o.place && o.place.note ? `<p class="note">${esc(o.place.note)}</p>` : (o.place && o.place.t === 'city' ? `<p class="note">A city on the ${st.e > 300 ? 'plateau' : 'lowland'}, ${fmt(Math.max(0, st.e))} m above the sea on this terrain model.</p>` : '');
  $('card').innerHTML = `<div class="top"><h3>${esc(title)}</h3><button class="x" id="cardX" aria-label="Close card">×</button></div>
    <div class="kind">${kind}</div>${note}
    ${lk && !(o.place && o.place.t === 'region') ? `<div class="landline"><i style="background:${landRgb(lk)}"></i><span><b>${LAND[lk].n}</b>${LAND[lk].sub ? `, part of the ${LAND[LAND[lk].sub].n}` : ''}. ${esc(LAND[lk].one)}</span></div>` : ''}
    <div class="sec"><span>West–east section through this point</span><span>${S.sea ? `sea +${S.sea} m` : ''}</span></div>
    <svg id="cardSec" role="img" aria-label="Terrain cross-section from west to east"></svg>
    <div class="stats">
      <div><strong>${wet ? 'Sea' : fmt(st.e) + ' m'}</strong>${o.place && o.place.t === 'peak' ? 'summit on this model' : 'elevation here (model)'}</div>
      <div><strong>${fmt(st.relief)} m</strong>local relief within 10 km</div>
      <div><strong>${Math.round(st.steep)}°</strong>steepest slope within 2 km</div>
      <div><strong>${st.sea === null ? '—' : fmt(st.sea) + ' km'}</strong>to the Arabian Sea, due west</div>
    </div>
    ${side && !wet ? `<div class="side">${side.t} <span style="color:var(--mute)">Estimated from the terrain.</span></div>` : ''}
    <div class="sec"><span>Nearby</span></div>
    <div class="near">${near.map(([p, d]) => `<button data-i="${PLACES.indexOf(p)}">${esc(p.n)}<span>${Math.round(d)} km</span></button>`).join('')}</div>`;
  $('card').hidden = false; $('card').scrollTop = 0;
  sectionSvg(lat, lon);
  $('cardX').onclick = closeCard;
  $('card').querySelector('.near').onclick = e => { const b = e.target.closest('button'); if (b) selectPlace(PLACES[+b.dataset.i], true); };
}
let selPin = null;
function closeCard() {
  $('card').hidden = true; selected = null; cardLand = 0;
  if (selPin) { selPin.el.remove(); pins.splice(pins.indexOf(selPin), 1); selPin = null; }
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
}
function selectPlace(p, fly) {
  if (!$('storyBox').hidden) endStory();
  if (selPin) { selPin.el.remove(); pins.splice(pins.indexOf(selPin), 1); selPin = null; }
  selected = p; openCard({ lat: p.lat, lon: p.lon, place: p });
  if (fly) { const c = camState(); flyTo(p.lat, p.lon, Math.min(c.d, placeDist(p) * (narrow.matches ? 1.4 : 1)), c.d > 6 ? 215 : c.az, c.d > 6 ? 38 : c.pitch); }
  try { history.replaceState(null, '', '#' + slug(p.n)); } catch (e) { }
}
function selectPoint(ll) {
  if (selPin) { selPin.el.remove(); pins.splice(pins.indexOf(selPin), 1); }
  const d = document.createElement('div'); d.className = 'lb pin sel'; d.textContent = '●'; d.style.fontSize = '0'; labelsEl.appendChild(d);
  selPin = { t: 'pin', el: d, w: 16, hgt: 16, ...ll }; pins.push(selPin); selected = null;
  openCard(ll);
}

// ================= cross-section tool =================
let profMode = false, prof = { a: null, b: null, pts: [] }, profLine = null, profDot = null;
const profPins = [];
function setPin(i, ll) {
  if (!profPins[i]) { const d = document.createElement('div'); d.className = 'lb pin'; d.textContent = i ? 'B' : 'A'; labelsEl.appendChild(d); profPins[i] = { t: 'pin', el: d, w: 20, hgt: 21 }; pins.push(profPins[i]); }
  Object.assign(profPins[i], ll); profPins[i].el.style.display = '';
}
function clearProfile() {
  prof = { a: null, b: null, pts: [] };
  profPins.forEach(p => { p.el.remove(); pins.splice(pins.indexOf(p), 1); }); profPins.length = 0;
  if (profLine) { scene.remove(profLine); profLine.geometry.dispose(); profLine = null; }
  if (profDot) profDot.visible = false;
  $('prof').hidden = true;
}
function drawProfileLine() {
  if (profLine) { scene.remove(profLine); profLine.geometry.dispose(); profLine = null; }
  if (!prof.a || !prof.b) return;
  profLine = new THREE.LineSegments(drape([[[prof.a.lon, prof.a.lat], [prof.b.lon, prof.b.lat]]], 0.004), new THREE.LineBasicMaterial({ color: 0xe2552d, depthTest: false }));
  profLine.renderOrder = 5; profLine.frustumCulled = false; scene.add(profLine);
}
function computeProfile() {
  const N = 400, a = prof.a, b = prof.b, total = km(a, b);
  prof.pts = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, lat = a.lat + (b.lat - a.lat) * t, lon = a.lon + (b.lon - a.lon) * t; return { lat, lon, d: total * t, e: elevAt(lat, lon) }; });
  prof.total = total; drawProfileLine(); $('prof').hidden = false; drawChart();
}
function drawChart() {
  const svg = $('profSvg'), w = svg.clientWidth, h = svg.clientHeight, pts = prof.pts; if (!pts.length || !w) return;
  const sea = seaEff(), es = pts.map(p => p.e), lo = Math.min(0, ...es), hi = Math.max(200, ...es) * 1.08, L = 44, R = 8, T = 8, B = 20;
  const X = d => L + d / prof.total * (w - L - R), Y = e => T + (1 - (e - lo) / (hi - lo)) * (h - T - B);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + X(p.d).toFixed(1) + ' ' + Y(Math.max(p.e, sea > 3 ? sea : p.e)).toFixed(1)).join('');
  let gain = 0; for (let i = 1; i < pts.length; i++) gain += Math.max(0, pts[i].e - pts[i - 1].e);
  const ticks = [0, 0.5, 1].map(f => lo + (hi / 1.08 - lo) * f).map(e => Math.round(e / 100) * 100);
  svg.innerHTML = `<defs><linearGradient id="pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2552d" stop-opacity=".45"/><stop offset="1" stop-color="#e2552d" stop-opacity=".05"/></linearGradient></defs>`
    + ticks.map(e => `<line x1="${L}" x2="${w - R}" y1="${Y(e)}" y2="${Y(e)}" stroke="currentColor" stroke-opacity=".12"/><text x="${L - 6}" y="${Y(e) + 4}" text-anchor="end">${e.toLocaleString()} m</text>`).join('')
    + (sea > 3 || lo < 0 ? `<line x1="${L}" x2="${w - R}" y1="${Y(Math.max(0, S.sea))}" y2="${Y(Math.max(0, S.sea))}" stroke="#3fa9e0" stroke-dasharray="4 3"/>` : '')
    + `<path d="${line}L${X(prof.total)} ${h - B}L${L} ${h - B}Z" fill="url(#pg)"/><path d="${line}" fill="none" stroke="#e2552d" stroke-width="2"/>`
    + `<text x="${L}" y="${h - 4}">A</text><text x="${w - R}" y="${h - 4}" text-anchor="end">B · ${prof.total.toFixed(0)} km</text>`
    + `<line id="pcur" y1="${T}" y2="${h - B}" stroke="currentColor" stroke-opacity=".6" visibility="hidden"/>`;
  svg.style.color = getComputedStyle(document.body).color;
  const mx = Math.max(...es), mxp = pts[es.indexOf(mx)];
  $('profHead').innerHTML = `<strong>${prof.total.toFixed(1)} km</strong> · highest ${Math.round(mx).toLocaleString()} m at ${mxp.d.toFixed(0)} km · total climb ${Math.round(gain).toLocaleString()} m`;
  svg.onpointermove = e => {
    const r = svg.getBoundingClientRect(), d = Math.max(0, Math.min(prof.total, (e.clientX - r.left - L) / (w - L - R) * prof.total));
    const p = pts[Math.round(d / prof.total * (pts.length - 1))], c = svg.querySelector('#pcur');
    c.setAttribute('x1', X(p.d)); c.setAttribute('x2', X(p.d)); c.setAttribute('visibility', 'visible');
    if (!profDot) { profDot = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false })); profDot.renderOrder = 6; scene.add(profDot); }
    profDot.visible = true; profDot.position.set(toX(p.lon), yAt(p.lat, p.lon), toZ(p.lat));
    profDot.scale.setScalar(camera.position.distanceTo(profDot.position) * 0.006);
    showRead(p.lat, p.lon, `${p.d.toFixed(1)} km from A`);
  };
  svg.onpointerleave = () => { if (profDot) profDot.visible = false; $('read').hidden = true; };
}
const PRESETS = [
  { n: 'Ratnagiri → Satara', a: { lat: 16.99, lon: 73.30 }, b: { lat: 17.68, lon: 74.00 } },
  { n: 'Across Palghat Gap', a: { lat: 11.55, lon: 76.70 }, b: { lat: 10.15, lon: 76.75 } },
  { n: 'Mangaluru → Bengaluru', a: { lat: 12.91, lon: 74.86 }, b: { lat: 12.97, lon: 77.59 } },
  { n: 'Goa → Bay of Bengal', a: { lat: 15.45, lon: 73.85 }, b: { lat: 15.9, lon: 81.2 } }
];
$('presets').innerHTML = PRESETS.map((p, i) => `<button data-i="${i}">${p.n}</button>`).join('');
$('presets').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const p = PRESETS[+b.dataset.i];
  clearProfile(); closeCard(); prof.a = p.a; prof.b = p.b; setPin(0, p.a); setPin(1, p.b); computeProfile();
  flyTo((p.a.lat + p.b.lat) / 2, (p.a.lon + p.b.lon) / 2, Math.max(1.4, km(p.a, p.b) / 111 * 1.6), 180, 40);
};
$('profBtn').onclick = () => { profMode = !profMode; $('profBtn').setAttribute('aria-pressed', profMode); stage.classList.toggle('pick', profMode); if (profMode) { clearProfile(); closeCard(); } };
$('profClear').onclick = clearProfile;

// ================= hover + click =================
function showRead(lat, lon, extra) {
  const e = elevAt(lat, lon);
  $('read').hidden = false;
  $('rElev').textContent = e <= seaEff() ? (S.sea > 0 && e > 3 ? 'Flooded' : 'Sea') + (e < 0 ? ` · ${Math.round(-e)} m deep` : '') : Math.round(e).toLocaleString() + ' m';
  $('rInfo').textContent = `${lat.toFixed(3)}° N, ${lon.toFixed(3)}° E` + (e > seaEff() ? ` · slope ${slopeAt(lat, lon).toFixed(0)}°` : '') + (extra ? ' · ' + extra : '');
}
let hoverQ = null, down = null;
cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') hoverQ = e; });
cv.addEventListener('pointerleave', () => { hoverQ = null; $('read').hidden = true; });
cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; anim = null; goal = null; storyFollow = false; });
cv.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || performance.now() - down.t > 500) return;
  const ll = pick(e); if (!ll) return;
  if (profMode) {
    if (!prof.a || prof.b) { clearProfile(); prof.a = ll; setPin(0, ll); }
    else { prof.b = ll; setPin(1, ll); computeProfile(); profMode = false; $('profBtn').setAttribute('aria-pressed', 'false'); stage.classList.remove('pick'); }
    return;
  }
  if ($('storyBox').hidden) { clearTimeout(clickT); clickT = setTimeout(() => selectPoint(ll), e.pointerType === 'mouse' ? 260 : 0); }
});
let clickT; cv.addEventListener('dblclick', () => clearTimeout(clickT));

// ================= mini-map + compass =================
const mini = $('mini'), MW = 170, MH = Math.round(MW * H / W);
mini.width = MW * 2; mini.height = MH * 2; mini.style.width = MW + 'px'; mini.style.height = MH + 'px';
const mctx = mini.getContext('2d'), mimg = mctx.createImageData(mini.width, mini.height);
for (let y = 0; y < mini.height; y++) for (let x = 0; x < mini.width; x++) {
  const c = rampJS(gridSample(OV.zz, OV.w, OV.h, x / mini.width * (OV.w - 1), y / mini.height * (OV.h - 1))), i = (y * mini.width + x) * 4;
  mimg.data[i] = c[0]; mimg.data[i + 1] = c[1]; mimg.data[i + 2] = c[2]; mimg.data[i + 3] = 255;
}
const mbase = document.createElement('canvas'); mbase.width = mini.width; mbase.height = mini.height; mbase.getContext('2d').putImageData(mimg, 0, 0);
const compassSvg = $('compass').querySelector('svg');
function drawMini() {
  const s = 2, mx = x => (toLon(x) - OV.west) / (OV.east - OV.west) * MW * s, my = z => (OV.north - toLat(z)) / (OV.north - OV.south) * MH * s;
  const t = controls.target, c = camera.position, dist = c.distanceTo(t);
  const dir = new THREE.Vector2(t.x - c.x, t.z - c.z).normalize(), r = Math.max(0.25, Math.min(3, dist * 0.35));
  compassSvg.style.transform = `rotate(${-Math.atan2(dir.x, -dir.y) * 180 / Math.PI}deg)`;
  if (narrow.matches) return;
  mctx.drawImage(mbase, 0, 0);
  mctx.strokeStyle = '#fff'; mctx.lineWidth = 2; mctx.fillStyle = 'rgba(255,255,255,.22)';
  mctx.beginPath(); mctx.rect(mx(t.x - r * 1.2), my(t.z - r), mx(t.x + r * 1.2) - mx(t.x - r * 1.2), my(t.z + r) - my(t.z - r)); mctx.fill(); mctx.stroke();
  mctx.beginPath(); mctx.moveTo(mx(t.x - dir.x * r * 1.6), my(t.z - dir.y * r * 1.6)); mctx.lineTo(mx(t.x), my(t.z)); mctx.stroke();
  mctx.fillStyle = '#e2552d'; mctx.beginPath(); mctx.arc(mx(t.x), my(t.z), 5, 0, 7); mctx.fill(); mctx.stroke();
}
mini.addEventListener('click', e => {
  const r = mini.getBoundingClientRect(), lon = OV.west + (e.clientX - r.left) / r.width * (OV.east - OV.west), lat = OV.north - (e.clientY - r.top) / r.height * (OV.north - OV.south);
  const c = camState(); flyTo(lat, lon, Math.min(c.d, 3), c.az, c.pitch);
});

// ================= story (scroll-driven) =================
const STORY = window.WG_STORY || [];
$('chapters').innerHTML = STORY.map((c, i) => `<section data-i="${i}"><div class="n">${i + 1} of ${STORY.length}</div><h3>${esc(c.h)}</h3><p>${esc(c.p)}</p></section>`).join('');
$('rail').innerHTML = STORY.map((c, i) => `<button data-i="${i}" aria-label="Chapter ${i + 1}: ${esc(c.h)}"></button>`).join('');
let chap = -1, saved = null;
function applyChapter(i) {
  if (i === chap) return; chap = i; const c = STORY[i];
  document.querySelectorAll('#chapters section').forEach(s => s.classList.toggle('on', +s.dataset.i === i));
  document.querySelectorAll('#rail button').forEach(b => b.setAttribute('aria-current', +b.dataset.i === i));
  $('storyPos').textContent = `Chapter ${i + 1} of ${STORY.length}`;
  setMode(c.mode ?? saved.mode); setGlow(!!c.glow);
  highlight = new Set(c.hl || []);
}
const chapView = c => ({ lat: c.v[0], lon: c.v[1], d: c.v[2], az: c.v[3], pitch: c.v[4] });
// The camera is scrubbed by the scroll position (Apple-style): it holds still while a chapter is
// being read and travels between chapters as the next one scrolls in. The sea level scrubs too.
function storyScroll() {
  const box = $('storyBox'), cs = [...box.querySelectorAll('#chapters section')].map(s => s.offsetTop + s.offsetHeight / 2), last = STORY.length - 1;
  const mid = box.scrollTop + box.clientHeight / 2;
  let i = 0, t = 0;
  if (box.scrollTop < 8 || mid <= cs[0]) i = 0;
  else if (box.scrollTop + box.clientHeight >= box.scrollHeight - 8 || mid >= cs[last]) i = last;
  else { while (i < last - 1 && mid > cs[i + 1]) i++; t = (mid - cs[i]) / (cs[i + 1] - cs[i]); }
  const raw = Math.min(1, Math.max(0, (t - 0.2) / 0.6)), k = raw * raw * (3 - 2 * raw), j = Math.min(i + 1, last);
  applyChapter(k < 0.5 ? i : j);
  const sa = STORY[i].sea ?? saved.sea, sb = STORY[j].sea ?? saved.sea, sea = Math.round(sa + (sb - sa) * k);
  if (sea !== S.sea) setSea(sea);
  goal = lerpView(chapView(STORY[i]), chapView(STORY[j]), k, true); storyFollow = true; anim = null;
  $('storyProg').style.width = ((i + k) / last * 100).toFixed(1) + '%';
}
function goChapter(i) {
  const s = $('chapters').children[Math.max(0, Math.min(STORY.length - 1, i))]; if (!s) return;
  const box = $('storyBox'); box.scrollTo({ top: s.offsetTop - box.clientHeight / 2 + s.offsetHeight / 2, behavior: reduced.matches ? 'auto' : 'smooth' });
}
function startStory() {
  closeCard(); clearProfile();
  saved = { mode: S.mode, sea: S.sea }; chap = -1;
  $('storyBox').hidden = false; $('rail').hidden = narrow.matches; $('storyBtn').textContent = 'Close the story';
  $('rail').style.left = ($('storyBox').offsetLeft + $('storyBox').offsetWidth + 10) + 'px';
  $('storyBox').scrollTop = 0; storyScroll();
  try { history.replaceState(null, '', '#story'); } catch (e) { } $('storyBox').focus?.();
}
function endStory() {
  if ($('storyBox').hidden) return;
  $('storyBox').hidden = true; $('rail').hidden = true; $('storyBtn').textContent = 'Read the story';
  highlight = new Set(); setGlow(false); goal = null; storyFollow = false; if (saved) { setMode(saved.mode); setSea(saved.sea); }
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
}
let storyRaf = 0;
$('storyBox').addEventListener('scroll', () => { cancelAnimationFrame(storyRaf); storyRaf = requestAnimationFrame(storyScroll); }, { passive: true });
$('storyBtn').onclick = () => $('storyBox').hidden ? startStory() : endStory();
$('storyEnd').onclick = () => { endStory(); flyTo(...HOME); };
$('rail').onclick = e => { const b = e.target.closest('button'); if (b) goChapter(+b.dataset.i); };
addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input')) return;
  if (!$('storyBox').hidden && ['ArrowDown', 'PageDown', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); goChapter(chap + (e.key.endsWith('Down') ? 1 : -1)); }
  else if (e.key === 'Escape') { if (!$('storyBox').hidden) endStory(); else closeCard(); }
  else if ($('storyBox').hidden && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target.closest && e.target.closest('button,a,[role=tab]') && e.key === ' ')) { if (nudge(e)) e.preventDefault(); }
});

// ================= side panel =================
document.querySelector('.tabs').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  document.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
  document.querySelectorAll('.pane').forEach(p => p.hidden = p.id !== b.dataset.t);
  if (b.dataset.t === 'pTools') drawChart();
};
$('cats').innerHTML = Object.entries(CAT).map(([k, c]) => `<button class="chip" data-k="${k}" aria-pressed="true" style="--c:${c.c}"><i></i>${c.n}</button>`).join('');
$('cats').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k; S.cats.has(k) ? S.cats.delete(k) : S.cats.add(k); b.setAttribute('aria-pressed', S.cats.has(k)); renderList(); };
const LO = ['peak', 'pass', 'hill', 'falls', 'heritage', 'dam', 'city', 'region'];
function renderList() {
  const q = $('q').value.trim().toLowerCase();
  const items = PLACES.map((p, i) => [p, i]).sort((a, b) => LO.indexOf(a[0].t) - LO.indexOf(b[0].t)).filter(([p]) => S.cats.has(p.t) && (!q || p.n.toLowerCase().includes(q)));
  $('list').innerHTML = items.map(([p, i]) => `<button data-i="${i}" style="--c:${CAT[p.t].c === '#ffffff' ? 'var(--mute)' : CAT[p.t].c}"><i></i><b>${esc(p.n)}</b><span>${esc(p.h || CAT[p.t].one)}</span></button>`).join('') || '<p class="note">No places match.</p>';
}
$('q').addEventListener('input', renderList);
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { const b = $('list').querySelector('button'); if (b) b.click(); } });
$('list').onclick = e => { const b = e.target.closest('button'); if (b) selectPlace(PLACES[+b.dataset.i], true); };

const legends = [
  () => `<div class="ramp" style="background:${cssRamp(RAMP, 2400)}"></div><div class="ticks"><span>0</span><span>600</span><span>1,200</span><span>1,800</span><span>2,400 m</span></div>`,
  () => `<div class="ramp" style="background:${cssRamp(SLOPE, 35)}"></div><div class="ticks"><span>Flat</span><span>10°</span><span>20°</span><span>35°+</span></div>`,
  () => `<p class="note">Shading only, lit by the sun sliders below. Turn the sun low to bring out small ridges.</p>`,
  () => `<div class="ramp" style="background:${cssRamp(RAMP, 2400)}"></div><div class="ticks"><span>0</span><span>600</span><span>1,200</span><span>1,800</span><span>2,400 m</span></div><p class="note">Thin lines every 100 m, bold every 500 m.</p>`,
  () => `<p class="note">Cloud-free Sentinel-2 mosaic, true colour, draped on the terrain. Sharper imagery (~170 m) streams in as you zoom. Note the green, forested windward slopes against the drier plateau in their rain shadow.</p>`
];
function setMode(m) { S.mode = m; U.uMode.value = m; $('attrib').hidden = m !== 4; document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.m === m)); $('legend').innerHTML = '<h2>Legend</h2>' + legends[m](); }
function setSea(v) { S.sea = v; $('sea').value = v; U.uSea.value = seaEff(); $('seaOut').textContent = v + ' m'; rebuildOverlaysSoon(); if (prof.pts.length) drawChart(); }
$('modes').onclick = e => { const b = e.target.closest('button'); if (b) setMode(+b.dataset.m); };
const KEY_ORDER = [1, 2, 7, 8, 3, 4, 5, 6];
const landKeyHtml = full => KEY_ORDER.map(k => [LAND[k], k]).map(([l, k]) => l ? `<button data-k="${k}"${l.sub ? ' class="sub"' : ''}><i style="background:${landRgb(k)}"></i><span><b>${l.n}</b>${full ? `<small>${esc(l.one)}</small>` : ''}</span></button>` : '').join('');
$('landKey').innerHTML = '<h4>Landforms</h4>' + landKeyHtml(false);
$('landLegend').innerHTML = '<h2>Landforms</h2>' + landKeyHtml(true) + '<p class="note">Worked out from the terrain (crest line, height, distance from the coast) with hand-drawn outlines for the broken Eastern Ghats. Boundaries are approximate.</p>';
let keyHover = 0;
document.querySelectorAll('.landkey').forEach(el => {
  el.addEventListener('pointerover', e => { const b = e.target.closest('button'); keyHover = b ? +b.dataset.k : 0; });
  el.addEventListener('pointerleave', () => keyHover = 0);
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const p = PLACES.find(q => q.n === LAND[+b.dataset.k].places[0]); if (p) { if (!S.land) $('oLand').click(); selectPlace(p, true); } });
});
const tog = (id, key, fn) => $(id).onclick = () => { S[key] = !S[key]; $(id).setAttribute('aria-pressed', S[key]); fn && fn(); };
tog('oRivers', 'rivers', buildOverlays); tog('oStates', 'states', buildOverlays); tog('oLabels', 'labels'); tog('oRegions', 'regions'); tog('oLand', 'land'); tog('oHaze', 'haze', setHaze);

function autoExag(d) { return Math.min(18, Math.max(3.5, 3.5 + 14.5 * Math.log(Math.max(1, d)) / Math.log(14))); }
function setExag(v) {
  if (Math.abs(v - S.exag) / S.exag < 0.004) return;
  const ratio = v / S.exag; S.exag = v; U.uS.value = M2U * v;
  $('exagOut').textContent = (S.autoEx ? 'auto ' : '') + v.toFixed(v < 10 ? 1 : 0) + '×';
  if (!anim) controls.target.y *= ratio;
  rebuildOverlaysSoon();
}
$('exag').oninput = () => { S.autoEx = false; $('autoEx').setAttribute('aria-pressed', 'false'); setExag(+$('exag').value); };
$('autoEx').onclick = () => { S.autoEx = !S.autoEx; $('autoEx').setAttribute('aria-pressed', S.autoEx); S.exag += 0.01; };
$('sea').oninput = () => setSea(+$('sea').value);
$('sunAz').oninput = setSun; $('sunAlt').oninput = setSun;
$('spin').onclick = () => { controls.autoRotate = !controls.autoRotate; $('spin').setAttribute('aria-pressed', controls.autoRotate); };
$('reset').onclick = () => { closeCard(); flyTo(...HOME); };

// ================= loop =================
// keep the focus point in the part of the map that panels do not cover
const off = { x: 0, y: 0 };
function updateOffset() {
  const w = stage.clientWidth, h = stage.clientHeight, st = !$('storyBox').hidden, cd = !$('card').hidden;
  let tx = 0, ty = 0;
  if (narrow.matches) { const el = st ? $('storyBox') : cd ? $('card') : null; if (el) ty = Math.min(h * 0.6, el.offsetHeight + 8) / 2; }
  else { const el = st ? $('storyBox') : cd ? $('card') : null; if (el) tx = -(el.offsetWidth + 12) / 2; }
  const k = reduced.matches ? 1 : 0.12;
  off.x += (tx - off.x) * k; off.y += (ty - off.y) * k;
  if (Math.abs(off.x) < 0.5 && Math.abs(off.y) < 0.5 && !tx && !ty) { if (camera.view && camera.view.enabled) camera.clearViewOffset(); return; }
  camera.setViewOffset(w, h, off.x, off.y, w, h);
}
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); drawChart();
  if (!$('storyBox').hidden) $('rail').style.left = ($('storyBox').offsetLeft + $('storyBox').offsetWidth + 10) + 'px';
}
const ro = new ResizeObserver(resize); ro.observe(stage);
narrow.addEventListener('change', setTouchMode);
const themeObs = new MutationObserver(setHaze); themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', setHaze);
let lastChunk = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (anim) {
    const k = Math.min(1, (now - anim.t0) / anim.dur), e = k < .5 ? 4 * k * k * k : 1 - ((-2 * k + 2) ** 3) / 2;
    applyView(lerpView(anim.from, anim.to, e, true));
    if (k >= 1) anim = null;
  } else if (goal) approachGoal();
  applyZoom();
  updateOffset();
  controls.update();
  { // never let the camera dip into the terrain
    const cl = toLat(camera.position.z), cn = toLon(camera.position.x);
    if (inBox(cl, cn)) { const gy = yAt(cl, cn) + 0.012; if (camera.position.y < gy) camera.position.y = gy; }
  }
  const dist = camera.position.distanceTo(controls.target);
  U.uRegA.value = S.land ? Math.min(1, Math.max(0.3, 0.3 + 0.7 * Math.log(dist / 1.2) / Math.log(5))) : 0;
  { const hi = new Set(); if (keyHover) hi.add(keyHover); if (selected && placeLand[selected.n]) hi.add(placeLand[selected.n]); if (cardLand && !keyHover) hi.add(cardLand); highlight.forEach(n => placeLand[n] && hi.add(placeLand[n])); setPalette(hi); }
  { const show = S.land && !narrow.matches && $('card').hidden && $('storyBox').hidden; if ($('landKey').hidden === show) $('landKey').hidden = !show; }
  if (S.autoEx) { const ae = autoExag(dist); setExag(ae); $('exag').value = ae; }
  scene.fog.near = S.haze ? dist * 1.1 : 1e4; scene.fog.far = S.haze ? dist * 4.2 + 6 : 2e4;
  if (hoverQ) { const ll = pick(hoverQ); hoverQ = null; if (ll) showRead(ll.lat, ll.lon); else $('read').hidden = true; }
  if (now - lastChunk > 400) { lastChunk = now; manageChunks(); }
  renderer.render(scene, camera); placeLabels(); drawMini();
}
function fromHash(instant) {
  const h = location.hash.slice(1); if (!h) return false;
  if (h === 'story') { startStory(); return true; }
  const p = PLACES.find(q => slug(q.n) === h); if (!p) return false;
  flyTo(p.lat, p.lon, placeDist(p), 215, 38, instant); selected = p; openCard({ lat: p.lat, lon: p.lon, place: p }); return true;
}
addEventListener('hashchange', () => fromHash(false));
$('exagOut').textContent = 'auto 18×'; $('seaOut').textContent = '0 m';
setSun(); setMode(ovSat ? 4 : 0); setHaze(); setTouchMode(); renderList(); buildOverlays(); resize();
flyTo(...HOME, true);
requestAnimationFrame(loop);
$('load').remove();
fromHash(true);
}
