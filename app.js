// Western Ghats and Deccan in 3D. Plain script, no build step. three.js r128.
{
const $ = id => document.getElementById(id);
const OV = window.WG_OVERVIEW, OL = window.WG_OVERLAY;
OL.rivers.push({ n: 'Mandovi', l: [[[74.37, 15.6], [74.25, 15.57], [74.13, 15.53], [74.05, 15.5], [73.98, 15.47], [73.93, 15.48], [73.88, 15.5], [73.82, 15.5]],
  [[74.31, 15.31], [74.22, 15.37], [74.12, 15.42], [74.03, 15.46], [73.98, 15.47]]] });   // approximate, traced by hand (Mhadei and the Dudhsagar branch)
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
// The elevation source has a few one-cell spikes and pits, mostly at reservoirs. Clamp any cell
// that sits far above (400 m) or below (200 m) the median of its 3x3 neighbours.
function despike(z, w, h) {
  const nb = new Int16Array(8);
  for (let r = 1; r < h - 1; r++) for (let c = 1; c < w - 1; c++) {
    const i = r * w + c; let k = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dr || dc) nb[k++] = z[i + dr * w + dc];
    for (let a = 1; a < 8; a++) { const t = nb[a]; let b = a - 1; while (b >= 0 && nb[b] > t) { nb[b + 1] = nb[b]; b--; } nb[b + 1] = t; }   // sort the eight neighbours (by hand: far quicker than nb.sort() for a call made a million times)
    const med = (nb[3] + nb[4]) / 2, v = z[i], spread = nb[6] - nb[1];
    if (Math.abs(v - med) > 80 && spread < 60) z[i] = med;   // a needle or pit on otherwise flat ground
    else if (v > med + 400) z[i] = med + 400; else if (v < med - 200 && med > 0) z[i] = Math.max(0, med - 200);
  }
  return z;
}
OV.zz = despike(despike(b64i16(OV.z), OV.w, OV.h), OV.w, OV.h);
// all-India context layer (lighter terrain around the detailed peninsula)
const CTX = window.WG_CONTEXT || null;
if (CTX) { CTX.zz = despike(b64i16(CTX.z), CTX.w, CTX.h); const b = atob(CTX.mask), u = CTX.mk = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); }
let WORLD = null;   // wide, coarse backdrop (loaded after the first frame)
const inWorld = (lat, lon) => WORLD ? lat <= WORLD.north && lat >= WORLD.south && lon >= WORLD.west && lon <= WORLD.east : inCtx(lat, lon);
const inCtx = (lat, lon) => CTX ? lat <= CTX.north && lat >= CTX.south && lon >= CTX.west && lon <= CTX.east : inBox(lat, lon);
const indiaAt = (lat, lon, notForeign) => { if (!CTX) return 1; const c = Math.round((lon - CTX.west) / CTX.step), r = Math.round((CTX.north - lat) / CTX.step); const v = c < 0 || r < 0 || c >= CTX.w || r >= CTX.h ? 2 : CTX.mk[r * CTX.w + c]; return notForeign ? v !== 2 : v === 1; };

const S = { exag: 18, autoEx: true, sea: 0, mode: 0, rivers: true, states: true, labels: true, regions: true, land: true, curve: true, haze: true, glow: false,
  cats: new Set(['region', 'peak', 'pass', 'hill', 'falls', 'dam', 'heritage', 'city', 'river', 'spot', 'ghat']) };
const seaEff = () => Math.max(3, S.sea);
const chunks = new Map();

function gridSample(z, w, h, x, y) {
  const ix = Math.max(0, Math.min(w - 2, Math.floor(x))), iy = Math.max(0, Math.min(h - 2, Math.floor(y)));
  const fx = Math.min(1, Math.max(0, x - ix)), fy = Math.min(1, Math.max(0, y - iy));
  return (z[iy * w + ix] * (1 - fx) + z[iy * w + ix + 1] * fx) * (1 - fy) + (z[(iy + 1) * w + ix] * (1 - fx) + z[(iy + 1) * w + ix + 1] * fx) * fy;
}
function elevBase(lat, lon) {   // the always-loaded grids only, so totals do not depend on which tiles have streamed in
  if (WORLD && !inCtx(lat, lon)) return gridSample(WORLD.zz, WORLD.w, WORLD.h, (lon - WORLD.west) / WORLD.step, (WORLD.north - lat) / WORLD.step);
  if (CTX && !inBox(lat, lon)) return gridSample(CTX.zz, CTX.w, CTX.h, (lon - CTX.west) / CTX.step, (CTX.north - lat) / CTX.step);
  return gridSample(OV.zz, OV.w, OV.h, (lon - OV.west) / OV.step, (OV.north - lat) / OV.step);
}
function elevAt(lat, lon) {
  const c = chunks.get(Math.floor(lat) + '_' + Math.floor(lon));
  if (c && c.z) { const n = c.n, st = 1 / (n - 1); return gridSample(c.z, n, n, (lon - Math.floor(lon)) / st, (Math.floor(lat) + 1 - lat) / st); }
  if (WORLD && !inCtx(lat, lon)) return gridSample(WORLD.zz, WORLD.w, WORLD.h, (lon - WORLD.west) / WORLD.step, (WORLD.north - lat) / WORLD.step);
  if (CTX && !inBox(lat, lon)) return gridSample(CTX.zz, CTX.w, CTX.h, (lon - CTX.west) / CTX.step, (CTX.north - lat) / CTX.step);
  return gridSample(OV.zz, OV.w, OV.h, (lon - OV.west) / OV.step, (OV.north - lat) / OV.step);
}
let reliefK = 1, hcK = 1;   // reliefK: less stretch over high ground. hcK: above 2,500 m heights grow by this factor (1 = true shape; eases to 0.35 as exaggeration rises)
const comp = e => e < 2500 ? e : 2500 + (e - 2500) * hcK;
const yAt = (lat, lon) => comp(Math.max(elevAt(lat, lon), seaEff())) * M2U * S.exag;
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
let dirtyUntil = 0;   // draw until this time even if the camera is still
function invalidate(ms = 400) { dirtyUntil = Math.max(dirtyUntil, performance.now() + ms); }
for (const ev of ['pointermove', 'pointerdown', 'touchmove', 'keydown', 'input', 'click']) document.addEventListener(ev, () => invalidate(700), { capture: true, passive: true });
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xdfe9ef, 20, 80);
const camera = new THREE.PerspectiveCamera(38, 1, 0.02, 160);
const controls = new THREE.OrbitControls(camera, cv);
controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.48; controls.rotateSpeed = 0.55; controls.panSpeed = 0.9;
const DAMP60 = 0.12;   // share of the remaining motion used up per 1/60 s; the loop converts it to the real frame time
controls.minDistance = 0.12; controls.maxDistance = 90; controls.autoRotateSpeed = 0.5; controls.screenSpacePanning = false;
controls.enableZoom = false;   // wheel, trackpad and pinch all go through zoomBy (eased, towards the cursor or fingers)
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };   // as in phone map apps: one finger moves, two tilt and turn

// Earth curvature: everything drops by R - sqrt(R^2 - d^2) with distance d from the orbit target,
// with R the true radius of the Earth in scene units (1 unit = 1 degree of latitude).
const R_E = 180 / Math.PI;
const CURVE_GLSL = 'uniform vec2 uCC;uniform float uCurve;float cdrop(vec2 p){float d=length(p-uCC),R=' + R_E.toFixed(4) + ';return uCurve*(d<R?R-sqrt(R*R-d*d):R+(d-R)*4.);}\n';
const U = { uHc: { value: 1 }, uCC: { value: new THREE.Vector2() }, uCurve: { value: 1 }, uS: { value: M2U * S.exag }, uSea: { value: seaEff() }, uMode: { value: 0 },
  uBox: { value: new THREE.Vector4(toX(OV.west), toX(OV.east), toZ(OV.north), toZ(OV.south)) } };

// ================= landform regions =================
// Classified from the terrain itself (crest line, height, distance from the coast), plus
// hand-drawn outlines for the broken Eastern Ghats and the Satpura. Approximate by design.
const LAND = [null,
  { n: 'Western Ghats', g: 'm', c: [255, 80, 60], one: 'The steep western rim of the plateau, facing the Arabian Sea: mostly 900–1,500 m high, rising above 2,000 m in the far south.', places: ['Western Ghats', 'Sahyadri', 'Nilgiris', 'Cardamom Hills'] },
  { n: 'Deccan Plateau', g: 'p', c: [255, 196, 40], one: 'The great plateau behind the Ghats, tilted gently east, so most of its rivers run to the Bay of Bengal.', places: ['Deccan Plateau'] },
  { n: 'Eastern Ghats', g: 'm', c: [186, 130, 255], one: 'Lower, broken hills on the eastern side, cut through by the big east-flowing rivers.', places: ['Eastern Ghats', 'Nallamala Hills'] },
  { n: 'Western coastal plain', g: 'l', c: [30, 220, 200], one: 'The lowland between the Ghats and the Arabian Sea: the broad Gujarat plain and Kathiawar in the north, then the narrow Konkan, Kanara and Malabar coasts.', places: ['Konkan', 'Malabar Coast'] },
  { n: 'Eastern coastal plain', g: 'l', c: [170, 230, 80], one: 'The broad, flat east coast: Utkal in Odisha, the Northern Circars in Andhra and the Coromandel Coast in Tamil Nadu, built up by river deltas.', places: ['Coromandel Coast'] },
  { n: 'Satpura Range', g: 'm', c: [255, 120, 205], one: 'Hills between the Narmada and Tapi rift valleys, the northern edge of the Deccan.', places: ['Satpura Range'] },
  { n: 'Mysore Plateau', g: 'p', sub: 2, c: [255, 150, 20], one: 'Also called the Karnataka or South Karnataka Plateau: a smaller, higher part of the southern Deccan, drained mainly by the Kaveri.', places: ['Mysore Plateau'] },
  { n: 'Telangana Plateau', g: 'p', sub: 2, c: [255, 228, 110], one: 'The lower, rolling northeastern Deccan, drained by the Godavari and Krishna.', places: ['Telangana Plateau'] },
  { n: 'Maharashtra Plateau', g: 'p', sub: 2, c: [232, 200, 50], one: 'The northwestern Deccan, built of flat-lying Deccan Traps lava that weathers into fertile black soil.', places: ['Maharashtra Plateau'] },
  { n: 'Malwa Plateau', g: 'p', c: [214, 140, 70], one: 'A lava plateau north of the Narmada, the northern reach of the Deccan Traps, around Indore, Ujjain and Bhopal.', places: ['Malwa Plateau'] },
  { n: 'Bundelkhand', g: 'p', c: [196, 166, 116], one: 'A rocky upland of very old granite between the Malwa and the Ganga plain.', places: ['Bundelkhand'] },
  { n: 'Baghelkhand', g: 'p', c: [210, 122, 92], one: 'An upland around Rewa, between the Son valley and the Ganga plain.', places: ['Baghelkhand'] },
  { n: 'Chota Nagpur Plateau', g: 'p', c: [200, 108, 40], one: 'An old, mineral-rich plateau, mostly in Jharkhand, holding much of India\'s coal and iron ore.', places: ['Chota Nagpur Plateau'] },
  { n: 'Meghalaya Plateau', g: 'p', c: [248, 176, 120], one: 'A detached block of the old peninsular plateau, cut off by the Garo–Rajmahal gap.', places: ['Meghalaya Plateau'] },
  { n: 'Himalaya', g: 'm', c: [110, 150, 255], one: 'The highest mountains on Earth, still rising as India pushes into Asia.', places: ['Himalaya'] },
  { n: 'Aravalli Range', g: 'm', c: [220, 70, 160], one: 'Among the oldest mountains on Earth, now worn down to low ridges between Delhi and Gujarat.', places: ['Aravalli Range'] },
  { n: 'North-eastern hills', g: 'm', c: [130, 110, 220], one: 'The Purvanchal: forested ranges along the Myanmar border.', places: ['North-eastern hills'] },
  { n: 'Thar Desert', g: 'l', c: [226, 186, 112], one: 'The Great Indian Desert, a dry sandy plain in the far west.', places: ['Thar Desert'] },
  { n: 'Northern Plains', g: 'l', c: [80, 205, 110], one: 'With the Brahmaputra valley, the Indo-Gangetic plain: vast, flat and fertile, built from Himalayan silt.', places: ['Northern Plains'] }];
const GROUPS = [['p', 'Plateaus', 'raised, mostly flat land', [2, 9, 7, 8, 10, 11, 12, 13, 14]], ['m', 'Mountains and hills', '', [15, 1, 3, 6, 16, 17]], ['l', 'Plains and desert', 'low, flat land', [19, 4, 5, 18]]];
const landRgb = k => `rgb(${LAND[k].c.join(',')})`;
const placeLand = {}; LAND.forEach((l, i) => l && l.places.forEach(n => placeLand[n] = i));
const inPoly = (x, y, P) => { const bb = P._bb || (P._bb = P.reduce((b, [px, py]) => [Math.min(b[0], px), Math.max(b[1], px), Math.min(b[2], py), Math.max(b[3], py)], [1e9, -1e9, 1e9, -1e9])); if (x < bb[0] || x > bb[1] || y < bb[2] || y > bb[3]) return false; let o = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j], xi = a[0], yi = a[1], xj = b[0], yj = b[1]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) o = !o; } return o; };
// approximate outlines along the state borders (Krishna, Godavari, Penganga, Pranhita), for the Deccan sub-regions
const TELANGANA = [[77.3, 17.0], [77.25, 17.6], [77.5, 18.4], [77.8, 19.2], [78.3, 19.85], [79.2, 19.55], [79.9, 19.0], [80.3, 18.7], [80.9, 18.2], [81.3, 17.8], [81.0, 17.2], [80.5, 17.0], [80.0, 16.8], [79.3, 16.5], [78.5, 16.15], [77.8, 16.2], [77.5, 16.5]];
const MAHA_S = [[72, 15.75], [74.3, 16.0], [74.9, 16.55], [75.6, 17.1], [76.3, 17.35], [77.0, 17.7], [77.3, 18.0], [77.6, 18.5], [78.0, 19.2], [78.4, 19.75], [79.3, 19.65], [80.0, 19.1], [81, 18.9]];
const MAHA_E = [[15, 80.6], [19.5, 80.6], [20.5, 80.4], [21.2, 80.7], [23, 80.5]];   // [lat, lon]
const lerpPts = (P, x) => { if (x <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const [x0, y0] = P[i - 1], [x1, y1] = P[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); } return P[P.length - 1][1]; };
const EG_POLYS = [
  [[[81.3, 17.2], [82.2, 17.0], [83.1, 17.6], [83.9, 18.4], [84.6, 19.0], [84.6, 20.6], [83.6, 20.2], [82.8, 19.4], [82.2, 18.7], [81.5, 18.0]], 400],
  [[[78.2, 14.9], [78.9, 14.7], [79.25, 15.4], [79.2, 16.3], [78.9, 16.6], [78.5, 16.4], [78.3, 15.7]], 380],
  [[[78.7, 13.3], [79.6, 13.6], [79.7, 14.3], [79.4, 15.0], [79.0, 14.8], [78.9, 14.0]], 350],
  [[[78.0, 11.1], [78.6, 11.1], [79.1, 12.3], [79.0, 12.9], [78.4, 12.8], [78.1, 11.8]], 650]];
const PLATEAU_POLYS = [
  [[[73.8, 22.3], [76.5, 22.45], [78.0, 22.9], [78.6, 23.4], [78.2, 24.5], [77.0, 25.0], [75.6, 25.2], [74.6, 24.9], [74.0, 24.0], [73.6, 23.2]], 10, 350],
  [[[78.2, 24.5], [78.6, 23.6], [79.6, 23.7], [80.6, 24.3], [81.0, 25.2], [80.0, 25.8], [78.8, 25.9], [78.0, 25.4]], 11, 170],
  [[[80.6, 23.3], [82.5, 23.3], [82.8, 24.2], [82.4, 24.9], [81.2, 25.0], [80.6, 24.3]], 12, 250],
  [[[82.6, 22.2], [84.3, 21.9], [86.0, 22.0], [87.4, 22.5], [87.6, 23.5], [86.9, 24.6], [85.6, 24.9], [84.0, 24.6], [83.2, 24.0], [82.6, 23.2]], 13, 200],
  [[[89.8, 25.1], [92.8, 25.1], [92.8, 26.1], [89.8, 26.1]], 14, 450]];
const TRIPURA = [[91.15, 22.95], [91.9, 22.9], [92.3, 23.6], [92.3, 24.4], [91.9, 24.5], [91.3, 24.1], [91.1, 23.5]];
const ARAVALLI = [[72.6, 24.0], [73.4, 24.0], [74.6, 25.3], [75.8, 26.8], [77.3, 28.4], [77.1, 28.7], [75.3, 27.2], [74.0, 25.9], [72.75, 24.9], [72.5, 24.7]];
const NE_HILLS = [[92.2, 22.0], [93.5, 21.9], [94.6, 23.5], [95.4, 25.0], [96.9, 27.2], [95.6, 27.4], [94.2, 26.3], [93.2, 25.7], [92.8, 25.0], [92.3, 24.0]];
const EG_ODISHA = [[84.4, 19.0], [85.6, 19.8], [86.0, 20.6], [85.4, 21.6], [84.4, 21.2]];
const THAR = [[69.5, 24.4], [72.0, 24.6], [73.6, 25.6], [74.6, 27.3], [75.2, 28.6], [74.6, 29.8], [73.0, 30.3], [71.0, 28.5], [69.5, 27.0]];
function ctxClass(lat, lon, e) {
  if (e <= 3) return 0;
  if (lat > 21 && inPoly(lon, lat, SATPURA)) return e >= 400 ? 6 : 0;
  for (let q = 0; q < PLATEAU_POLYS.length; q++) { const Q = PLATEAU_POLYS[q]; if (e >= Q[2] && inPoly(lon, lat, Q[0])) return Q[1]; }
  if (e >= 400 && inPoly(lon, lat, ARAVALLI)) return 16;
  if (e >= 400 && inPoly(lon, lat, NE_HILLS)) return 17;
  if (e >= 40 && inPoly(lon, lat, TRIPURA)) return 17;
  if (e >= 300 && inPoly(lon, lat, EG_ODISHA)) return 3;
  if ((lat >= 26.8 && e >= 700) || (lat >= 29.6 && e >= 300 && lon < 81)) return 15;   // includes the Siwalik foothills and the Doon valleys
  if (e < 600 && inPoly(lon, lat, THAR)) return 18;
  if (e < 300 && lat >= 20.4 && lat <= 24.6 && lon < 74.3 && !inPoly(lon, lat, ARAVALLI)) return 4;   // Gujarat plain and Kathiawar: the north end of the western coastal plain (NCERT)
  if (e < 300 && lon >= 73.3 && (lat >= 24 || (lon >= 86.6 && lat >= 21.5)) && (lon < 89.7 || lat >= 25.9) && !inPoly(lon, lat, NE_HILLS)) return 19;
  if (e < 150 && lat >= 19 && lat < 22.5 && lon >= 84.4 && lon <= 87.6) return 5;
  return 0;
}
const SATPURA = [[73.8, 21.3], [75.5, 21.35], [76.5, 21.25], [78.0, 21.45], [79.0, 21.6], [80.6, 22.0], [80.8, 21.7], [81.15, 21.8], [81.5, 22.2], [81.95, 22.6], [81.85, 22.95], [81.3, 22.9], [77.8, 22.6], [76.5, 22.3], [75.0, 22.05], [73.8, 21.85]];
const REG = (() => {
  const w = OV.w, h = OV.h, z = OV.zz, st = OV.step, ids = new Uint8Array(w * h), run = Math.round(0.3 / st);
  const coast = new Int32Array(h).fill(-1), ecoast = new Int32Array(h).fill(-1), crest = new Int32Array(h).fill(-1);
  const land = (r, c) => z[r * w + c] > 3;
  for (let r = 0; r < h; r++) {
    const lat = OV.north - r * st;
    for (let c = 0, n = 0; c < w; c++) { n = land(r, c) ? n + 1 : 0; if (n >= run) { coast[r] = c - run + 1; break; } }   // skip small islands
    if (!land(r, w - 1)) for (let c = w - 1, n = 0; c >= 0; c--) { n = land(r, c) ? n + 1 : 0; if (n >= run) { ecoast[r] = c + run - 1; break; } }
    if (coast[r] < 0 || lat < 8.1 || lat > 21.3) continue;
    let best = -1e9; for (let c = coast[r]; c < Math.min(w, coast[r] + Math.round(1.6 / st)); c++) if (z[r * w + c] > best) { best = z[r * w + c]; crest[r] = c; }
  }
  const cs = Int32Array.from(crest);
  for (let r = 0; r < h; r++) { if (crest[r] < 0) continue; const a = []; for (let k = -12; k <= 12; k++) if (crest[r + k] >= 0) a.push(crest[r + k]); a.sort((p, q) => p - q); cs[r] = a[a.length >> 1]; }
  const SOUTH = 11.62, east03 = Math.round(0.3 / st); let lastWG = -1;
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
      if (k !== 1 && k !== 6) for (let q = 0; q < EG_POLYS.length; q++) { const Q = EG_POLYS[q]; if (e >= Q[1] && inPoly(lon, lat, Q[0])) { k = 3; break; } }
      if (!k && lon >= 78 && e < 150 && lat <= 21.5 && ecoast[r] >= 0 && c >= ecoast[r] - Math.round(1.6 / st)) k = 5;
      if (!k && e >= 250 && lat >= 11.5 && lat <= (lon < 76.5 ? 21.15 : 21.6) && !inPoly(lon, lat, SATPURA)) {
        const eastOk = cr >= 0 ? c > cr : (lat >= SOUTH ? lon > 74.5 : co >= 0 && c > co + Math.round(1.0 / st));
        if (eastOk) k = 2;
      }
      if (!k && lat > 21.5 && !inPoly(lon, lat, SATPURA)) for (let q = 0; q < PLATEAU_POLYS.length; q++) { const Q = PLATEAU_POLYS[q]; if (e >= Q[2] && inPoly(lon, lat, Q[0])) { k = Q[1]; break; } }
      if (!k && e < 300 && lat >= 20.4 && lat <= 24.6 && lon < 74.3 && !inPoly(lon, lat, SATPURA)) k = 4;
      if (!indiaAt(lat, lon)) k = 0;
      if (k === 2) {   // Deccan sub-regions: Mysore by height (it stands higher), Telangana by an approximate outline
        if (lat < 15.2 && lon < 78.7 && e >= 600) k = 7;
        else if (inPoly(lon, lat, TELANGANA)) k = 8;
        else if (lon < lerpPts(MAHA_E, lat) && lat >= lerpPts(MAHA_S, lon)) k = 9;
      }
      ids[i] = k;
    }
    if (firstWG > 0) lastWG = firstWG;
    const fwg = firstWG > 0 ? firstWG : lastWG;   // rows with no Ghats cell (the Palghat Gap) use the row to the north
    if (lat < SOUTH && fwg > 0) for (let c = 0; c < Math.min(fwg, co + Math.round(0.6 / st)); c++) { const i = r * w + c; if (z[i] > 3 && !ids[i]) ids[i] = 4; }
  }
  // tidy speckle: a cell joins a clear majority of its 3x3 neighbourhood
  let out = Uint8Array.from(ids); const cnt = new Uint8Array(32);
  for (let pass = 0; pass < 3; pass++) {
    const src = out; out = Uint8Array.from(src);
    for (let r = 1; r < h - 1; r++) for (let c = 1; c < w - 1; c++) {
      if (z[r * w + c] <= 3) continue; cnt.fill(0);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) cnt[src[(r + a) * w + c + b]]++;
      for (let k = 0; k < LAND.length; k++) if (cnt[k] >= (pass ? 5 : 6) && k !== src[r * w + c]) { out[r * w + c] = k; break; }
    }
  }
  const px = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { px[i * 4] = out[i]; px[i * 4 + 1] = indiaAt(OV.north - Math.floor(i / w) * st, OV.west + (i % w) * st, true) ? 255 : 0; }
  const tex = new THREE.DataTexture(px, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  return { ids: out, tex };
})();
// the same for the whole country, on the coarser context grid
const CREG = CTX && (() => {
  const w = CTX.w, h = CTX.h, st = CTX.step, ids = new Uint8Array(w * h), px = new Uint8Array(w * h * 4);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const i = r * w + c, lat = CTX.north - r * st, lon = CTX.west + c * st;
    if (CTX.mk[i] === 1) ids[i] = ctxClass(lat, lon, CTX.zz[i]);
    px[i * 4 + 1] = CTX.mk[i] === 2 ? 0 : 255;
  }
  const cnt = new Uint8Array(32);
  for (let pass = 0; pass < 2; pass++) {
    const src = Uint8Array.from(ids);
    for (let r = 1; r < h - 1; r++) for (let c = 1; c < w - 1; c++) {
      const i = r * w + c; if (CTX.mk[i] !== 1 || CTX.zz[i] <= 3) continue; cnt.fill(0);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) cnt[src[i + a * w + b]]++;
      for (let k = 1; k < LAND.length; k++) if (cnt[k] >= 5 && k !== src[i]) { ids[i] = k; break; }
    }
  }
  for (let i = 0; i < w * h; i++) px[i * 4] = ids[i];
  const tex = new THREE.DataTexture(px, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  return { ids, tex };
})();
// typical height of each landform (10th to 90th percentile of its cells), for the key and labels
(() => {
  const hist = LAND.map(() => new Uint32Array(900)), add = (k, e) => { if (k && e > 0) hist[k][Math.min(899, Math.floor(e / 10))]++; };
  for (let i = 0; i < REG.ids.length; i++) add(REG.ids[i], OV.zz[i]);
  if (CREG) for (let r = 0; r < CTX.h; r++) for (let c = 0; c < CTX.w; c++) { const i = r * CTX.w + c, lat = CTX.north - r * CTX.step, lon = CTX.west + c * CTX.step; if (!inBox(lat, lon)) add(CREG.ids[i], CTX.zz[i]); }
  const r50 = v => Math.round(v / 50) * 50;
  hist.forEach((hh, k) => { if (!k) return; const n = hh.reduce((a, b) => a + b, 0); if (!n) return; let acc = 0, lo = null, hi = null;
    for (let b = 0; b < 900; b++) { acc += hh[b]; if (lo === null && acc >= n * 0.1) lo = b * 10; if (hi === null && acc >= n * 0.9) hi = b * 10; }
    LAND[k].rng = [r50(lo), Math.max(r50(lo) + 50, r50(hi))]; });
})();
const FACTS_EARLY = window.WG_FACTS || {};
const factRange = k => { const f = FACTS_EARLY[LAND[k].n], m = f && /(?:mostly|about) ([\d,]+–[\d,]+) m/.exec(f.elev); return m ? m[1] + ' m' : null; };
const rngTxt = k => factRange(k) || (LAND[k].rng ? `${LAND[k].rng[0].toLocaleString()}–${LAND[k].rng[1].toLocaleString()} m` : '');
const landAt = (lat, lon) => { if (CREG && !inBox(lat, lon)) { if (!inCtx(lat, lon)) return 0; const c = Math.round((lon - CTX.west) / CTX.step), r = Math.round((CTX.north - lat) / CTX.step); return CREG.ids[r * CTX.w + c] || 0; } if (!inBox(lat, lon)) return 0; const c = Math.round((lon - OV.west) / OV.step), r = Math.round((OV.north - lat) / OV.step); return REG.ids[r * OV.w + c] || 0; };
const landNear = (lat, lon) => {   // coast and border points: take the nearest landform within ~15 km
  let k = landAt(lat, lon); if (k) return k;
  for (const r of [0.03, 0.07, 0.14, 0.25, 0.4]) for (let a = 0; a < 8; a++) { k = landAt(lat + r * Math.sin(a * Math.PI / 4), lon + r * Math.cos(a * Math.PI / 4)); if (k) return k; }
  return 0;
};
const palData = new Uint8Array(256), palTex = new THREE.DataTexture(palData, 32, 2, THREE.RGBAFormat, THREE.UnsignedByteType);
palTex.magFilter = palTex.minFilter = THREE.NearestFilter; palTex.generateMipmaps = false;
let palKey = null;
function setPalette(hi) {
  hi = new Set(hi); LAND.forEach((l, i) => { if (l && l.sub && hi.has(l.sub)) hi.add(i); });
  const fam = new Set(); hi.forEach(i => { const s = LAND[i] && LAND[i].sub; if (s && !hi.has(s)) LAND.forEach((l, j) => { if (l && (j === s || l.sub === s) && !hi.has(j)) fam.add(j); }); });   // a sub-plateau shows its parent around it, dimmer
  const key = [...hi].sort().join() + '|' + [...fam].sort().join(); if (key === palKey) return; palKey = key; invalidate();
  LAND.forEach((l, i) => { if (!l) return; const a = hi.size ? (hi.has(i) ? (fam.size ? 0.5 : 0.4) : fam.has(i) ? 0.2 : 0.08) : 0.3; palData.set([l.c[0] * a, l.c[1] * a, l.c[2] * a, a * 255].map(Math.round), i * 4); palData[(32 + i) * 4] = l.sub || i; });
  palTex.needsUpdate = true;
  document.querySelectorAll('.landkey button').forEach(b => b.classList.toggle('on', hi.has(+b.dataset.k)));
}
setPalette(new Set());
Object.assign(U, { uPalT: { value: palTex }, uRegA: { value: 1 } });

// satellite imagery: Sentinel-2 cloudless 2016 by EOX (CC BY 4.0), baked into data/ as JPEG data URLs
const satLoader = new THREE.TextureLoader();
function makeSatTex(url, onload) {
  const t = satLoader.load(url, onload); t.flipY = false; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t;
}
// Files the map can be built without (the two base images, the place fact files, the photo list): index.html starts them
// downloading without waiting for them. cb(ok) runs once the file has run or failed, also when that happened before this script.
function whenData(file, cb) {
  const src = `data/${file}.js`; let sc = document.querySelector(`script[src="${src}"]`);
  if (!sc) { sc = document.createElement('script'); sc.src = src; document.head.appendChild(sc); }
  else if (sc.dataset.s) { setTimeout(cb, 0, sc.dataset.s === 'ok'); return; }
  sc.addEventListener('load', () => cb(true)); sc.addEventListener('error', () => cb(false));
}
// A base image that is still on its way: the texture is handed out now and filled in when its file has run. Until every one is in,
// Satellite mode draws the elevation colours (setMode), so the first frames are a map and not black ground.
let satWait = 0, satFail = false; const satQ = [];
function lateSatTex(file, key, onload) {
  if (window[key]) return makeSatTex(window[key], onload);
  const t = new THREE.Texture(); t.flipY = false; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); satWait++;
  const done = ok => { if (!ok) satFail = true; if (--satWait) return; if (satFail && S.mode === 4) setMode(0); else U.uMode.value = S.mode; invalidate(); satQ.splice(0).forEach(f => f()); };
  whenData(file, ok => {
    if (!ok || !window[key]) return done(false);
    satLoader.load(window[key], l => { t.image = l.image; t.format = l.format; t.needsUpdate = true; if (onload) onload(t); done(true); }, undefined, () => done(false));
  });
  return t;
}
function dropAt(x, z) {
  if (!S.curve) return 0;
  const t = controls.target, d2 = (x - t.x) ** 2 + (z - t.z) ** 2, R = R_E;
  return d2 < R * R ? R - Math.sqrt(R * R - d2) : R + (Math.sqrt(d2) - R) * 4;
}
function drapeLines(m) {   // lines carry their elevation; the shader lifts and bends them exactly as it does the terrain, so nothing is rebuilt while zooming
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uCC: U.uCC, uCurve: U.uCurve, uS: U.uS, uSea: U.uSea, uHc: U.uHc });
    sh.vertexShader = 'attribute float elev;uniform float uS;uniform float uSea;uniform float uHc;\n' + CURVE_GLSL + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { float he = max(elev, uSea); he = he < 2500. ? he : 2500. + (he - 2500.) * uHc;
        transformed.y = he * uS + 0.0025 + ${(0.00012 / M2U).toExponential(6)} * uS;
        vec4 cw = modelMatrix * vec4(transformed, 1.); transformed.y -= cdrop(cw.xz); }`);
  };
  return m;
}
const miniQ = []; let miniReady = false;
function miniImage(img, B) {   // paint an imagery set into its own rectangle of the minimap
  if (!miniReady) { miniQ.push([img, B]); return; }
  try { const W2 = mbase.width, H2 = mbase.height, x0 = (B.west - MB.west) / (MB.east - MB.west) * W2, y0 = (MB.north - B.north) / (MB.north - MB.south) * H2;
    const g = mbase.getContext('2d'); g.drawImage(img, x0, y0, (B.east - B.west) / (MB.east - MB.west) * W2, (B.north - B.south) / (MB.north - MB.south) * H2);
    if (B === CTX && window._miniShade) g.drawImage(window._miniShade, 0, 0); } catch (e) { }
}
const OV_SATBOX = new THREE.Vector4(toX(OV.west), toX(OV.east), toZ(OV.north), toZ(OV.south));
const ovSat = lateSatTex('sat_overview', 'WG_SAT_OV', tex => miniImage(tex.image, OV));
const TILEMASK = new Uint8Array(40 * 40 * 4), tilesTex = new THREE.DataTexture(TILEMASK, 40, 40, THREE.RGBAFormat, THREE.UnsignedByteType); tilesTex.needsUpdate = true;
const TILEOFF = { uTiles: { value: tilesTex }, uTileOn: { value: 0 } };
const FEAT = { uSat2: { value: ovSat }, uSat2Box: { value: new THREE.Vector4() }, uFeat: { value: 0 } };   // shared by the detailed meshes
function terrainMat(front, sat) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, polygonOffset: front, polygonOffsetFactor: front ? -1 : 0, polygonOffsetUnits: front ? -4 : 0 });
  m.userData.u = Object.assign({ uSat: { value: ovSat }, uSatBox: { value: OV_SATBOX }, uReg: { value: REG.tex }, uRegN: { value: new THREE.Vector2(OV.w, OV.h) },
    uRegBox: { value: OV_SATBOX }, uHole: { value: new THREE.Vector4(0, 0, 0, 0) } }, TILEOFF, FEAT, sat || {});
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, m.userData.u);
    sh.vertexShader = 'attribute float elev;attribute vec2 grad;uniform float uS;uniform float uSea;uniform float uHc;varying float vElev;varying float vSlope;varying vec2 vW;\n' + CURVE_GLSL + sh.vertexShader
      .replace('#include <beginnormal_vertex>', 'float gk = elev>2500. ? uHc : 1.; vec3 objectNormal = elev<=uSea ? vec3(0.,1.,0.) : normalize(vec3(-grad.x*uS*gk,1.,-grad.y*uS*gk));')
      .replace('#include <begin_vertex>', 'float he = max(elev,uSea); he = he<2500. ? he : 2500.+(he-2500.)*uHc; vec3 transformed = vec3(position.x, he*uS, position.z); vElev=elev; vSlope=degrees(atan(length(grad)/111000.)); vW=(modelMatrix*vec4(transformed,1.)).xz; transformed.y -= cdrop(vW);');
    sh.fragmentShader = 'uniform float uSea;uniform int uMode;uniform vec4 uBox;uniform sampler2D uSat;uniform vec4 uSatBox;uniform sampler2D uReg;uniform sampler2D uPalT;uniform vec2 uRegN;uniform float uRegA;uniform vec4 uRegBox;uniform vec4 uHole;uniform sampler2D uSat2;uniform vec4 uSat2Box;uniform float uFeat;uniform sampler2D uTiles;uniform float uTileOn;varying float vElev;varying float vSlope;varying vec2 vW;\n' + 'vec4 rtx(vec2 i){return texture2D(uReg,(clamp(i,vec2(0.),uRegN-1.)+0.5)/uRegN);}\nfloat rid(vec4 t){return floor(t.r*255.+0.5);}\nvec4 rpal(float k){return texture2D(uPalT,vec2((k+0.5)/32.,0.25));}\nfloat rfam(float k){return floor(texture2D(uPalT,vec2((k+0.5)/32.,0.75)).r*255.+0.5);}\n' + glRamp('rampE', RAMP) + '\n' + glRamp('rampS', SLOPE) + '\n' + sh.fragmentShader
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
        if(vW.x<uBox.x||vW.x>uBox.y||vW.y<uBox.z||vW.y>uBox.w) discard;
        if(uHole.y>uHole.x && vW.x>uHole.x && vW.x<uHole.y && vW.y>uHole.z && vW.y<uHole.w) discard;
        if(uTileOn>0.){ vec2 ll = vec2(${LON0.toFixed(4)}+vW.x/${COSL.toFixed(6)}, ${LAT0.toFixed(4)}-vW.y); vec2 cf = fract(ll), tc = floor(ll)-vec2(60.,0.); if(texture2D(uTiles, (tc+0.5)/40.).r>0.5){ vec2 nb = tc; float m = 1.; if(cf.x<0.003){ nb.x -= 1.; m = 0.; } else if(cf.x>0.997){ nb.x += 1.; m = 0.; } if(cf.y<0.003){ nb.y -= 1.; m = 0.; } else if(cf.y>0.997){ nb.y += 1.; m = 0.; } if(m>0.5 || texture2D(uTiles, (nb+0.5)/40.).r>0.5) discard; } }
        vec3 col = rampE(vElev);
        if(uMode==1) col = rampS(vSlope);
        if(uMode==2) col = vec3(0.80,0.79,0.76);
        if(uMode==4){ vec2 st = vec2((vW.x-uSatBox.x)/(uSatBox.y-uSatBox.x), (vW.y-uSatBox.z)/(uSatBox.w-uSatBox.z)); col = texture2D(uSat, st).rgb*1.3;
          if(uFeat>0.){ float ed = min(min(vW.x-uBox.x, uBox.y-vW.x), min(vW.y-uBox.z, uBox.w-vW.y)); if(ed<uFeat){ vec2 s2 = vec2((vW.x-uSat2Box.x)/(uSat2Box.y-uSat2Box.x), (vW.y-uSat2Box.z)/(uSat2Box.w-uSat2Box.z)); col = mix(texture2D(uSat2, s2).rgb*1.3, col, smoothstep(0., uFeat, ed)); } } }
        if(vElev>uSea){
          vec2 g = vec2((vW.x-uRegBox.x)/(uRegBox.y-uRegBox.x), (vW.y-uRegBox.z)/(uRegBox.w-uRegBox.z))*(uRegN-1.), i0 = floor(g), f = g-i0;
          vec4 ta = rtx(i0), tb = rtx(i0+vec2(1.,0.)), tc = rtx(i0+vec2(0.,1.)), td = rtx(i0+vec2(1.,1.));
          if(uRegA>0.001){
            float ra = rid(ta), rb = rid(tb), rc = rid(tc), rd = rid(td);
            vec4 p = mix(mix(rpal(ra),rpal(rb),f.x), mix(rpal(rc),rpal(rd),f.x), f.y);
            // soften the step where the detailed and all-India classifications meet
            vec2 rb0 = vec2(min(uRegBox.x,uRegBox.y), min(uRegBox.z,uRegBox.w)), rb1 = vec2(max(uRegBox.x,uRegBox.y), max(uRegBox.z,uRegBox.w));
            float din = min(min(vW.x-rb0.x, rb1.x-vW.x), min(vW.y-rb0.y, rb1.y-vW.y));
            float dout = uHole.y>uHole.x ? max(max(uHole.x-vW.x, vW.x-uHole.y), max(uHole.z-vW.y, vW.y-uHole.w)) : 9.;
            float ef = mix(0.45, 1., smoothstep(0., 0.35, min(din, dout)));
            p.a *= ef;
            col = col*(1.-p.a*uRegA) + p.rgb*uRegA*ef;
            float mn = min(min(ra>0.?ra:99.,rb>0.?rb:99.),min(rc>0.?rc:99.,rd>0.?rd:99.)), mx = max(max(ra,rb),max(rc,rd));
            float fa = ra>0.?rfam(ra):0., fb = rb>0.?rfam(rb):0., fc = rc>0.?rfam(rc):0., fd = rd>0.?rfam(rd):0.;
            float fmn = min(min(fa>0.?fa:99.,fb>0.?fb:99.),min(fc>0.?fc:99.,fd>0.?fd:99.)), fmx = max(max(fa,fb),max(fc,fd));
            float fw = max(fwidth(g.x), fwidth(g.y)), ew = smoothstep(0.25, 0.7, fw) * (1. - smoothstep(1.2, 3., fw));   // fade cell-sized edges when zoomed in
            if(fmn<99. && fmx>fmn) col = mix(col, vec3(1.), 0.45*uRegA*uRegA*ew);
            else if(mn<99. && mx>mn) col = mix(col, vec3(1.), 0.18*uRegA*uRegA*ew);
          }
          // outside India: muted, so the country reads as the subject
          float ind = mix(mix(ta.g,tb.g,f.x), mix(tc.g,td.g,f.x), f.y);
          float gy = dot(col, vec3(0.3,0.59,0.11));
          col = mix(mix(col, vec3(gy), 0.7)*0.8, col, ind);
        }
        if(uMode==4 && uSea<3.5){ vec3 oc = mix(vec3(0.11,0.31,0.43), vec3(0.03,0.11,0.24), clamp(-vElev/350.,0.,1.)); col = mix(col, oc, smoothstep(3.,40.,-vElev)); }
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
const ovMat = terrainMat(false, { uTileOn: { value: 1 } });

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
let ctxMesh = null, worldMesh = null;
function addWorld() {
  const Wd = window.WG_WORLD; if (!Wd || worldMesh) return;
  Wd.zz = b64i16(Wd.z); WORLD = Wd;
  const WB = new THREE.Vector4(toX(Wd.west), toX(Wd.east), toZ(Wd.north), toZ(Wd.south)), ins = 0.08;
  const none = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType); none.needsUpdate = true;
  const hole = CTX ? new THREE.Vector4(toX(CTX.west + ins), toX(CTX.east - ins), toZ(CTX.north - ins), toZ(CTX.south + ins)) : new THREE.Vector4(toX(OV.west + ins), toX(OV.east - ins), toZ(OV.north - ins), toZ(OV.south + ins));
  const m = terrainMat(false, { uBox: { value: WB }, uSat: { value: window.WG_SAT_WORLD ? makeSatTex(window.WG_SAT_WORLD) : ovSat }, uSatBox: { value: WB },
    uFeat: { value: 0 }, uReg: { value: none }, uRegN: { value: new THREE.Vector2(1, 1) }, uRegBox: { value: WB }, uHole: { value: hole } });
  worldMesh = new THREE.Mesh(buildGeom(Wd.zz, Wd.w, Wd.h, Wd.step), m);
  if (ctxMesh && window.WG_SAT_WORLD) { const cu = ctxMesh.material.userData.u; cu.uSat2.value = m.userData.u.uSat.value; cu.uSat2Box.value.copy(WB); cu.uFeat.value = 0.5; }
  worldMesh.position.set(toX((Wd.west + Wd.east) / 2), -0.004, toZ((Wd.north + Wd.south) / 2)); worldMesh.frustumCulled = false; scene.add(worldMesh);
}
function loadWorld() {   // after the first frames, so the map appears quickly
  let n = 0; const done = () => { if (++n === 2) addWorld(); };
  for (const f of ['data/world.js', 'data/sat_world.js']) { const sc = document.createElement('script'); sc.src = f; sc.onload = done; sc.onerror = done; document.body.appendChild(sc); }
}
if (CTX) {
  const CB = new THREE.Vector4(toX(CTX.west), toX(CTX.east), toZ(CTX.north), toZ(CTX.south)), ins = 0.03;
  const satC = lateSatTex('sat_context', 'WG_SAT_CTX', tex => { miniImage(tex.image, CTX); if (ovSat && ovSat.image) miniImage(ovSat.image, OV); });
  FEAT.uSat2.value = satC; FEAT.uSat2Box.value.copy(CB); FEAT.uFeat.value = 0.22;
  const m = terrainMat(false, { uSat2: { value: satC }, uSat2Box: { value: CB.clone() }, uFeat: { value: 0 }, uBox: { value: CB }, uSat: { value: satC }, uSatBox: { value: CB }, uReg: { value: CREG.tex }, uRegN: { value: new THREE.Vector2(CTX.w, CTX.h) }, uRegBox: { value: CB },
    uHole: { value: new THREE.Vector4(toX(OV.west + ins), toX(OV.east - ins), toZ(OV.north - ins), toZ(OV.south + ins)) } });
  ctxMesh = new THREE.Mesh(buildGeom(CTX.zz, CTX.w, CTX.h, CTX.step), m);
  ctxMesh.position.set(toX((CTX.west + CTX.east) / 2), -0.0012, toZ((CTX.north + CTX.south) / 2)); ctxMesh.frustumCulled = false; scene.add(ctxMesh);
}
const BW = CTX ? (CTX.east - CTX.west) * COSL : W, BH = CTX ? CTX.north - CTX.south : H;
const base = new THREE.Mesh(new THREE.BoxGeometry(BW, 0.1, BH), new THREE.MeshStandardMaterial({ color: 0x24302b, roughness: 1 }));
base.position.set(CTX ? toX((CTX.west + CTX.east) / 2) : 0, -0.08, CTX ? toZ((CTX.north + CTX.south) / 2) : 0);   // kept for reference, not added: the curved world backdrop replaces it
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
const riverMat = drapeLines(new THREE.LineBasicMaterial({ color: 0x3fa9e0, transparent: true, opacity: 0.9 }));
const lakeMat = drapeLines(new THREE.LineBasicMaterial({ color: 0x8fd3ff }));
const stateMat = drapeLines(new THREE.LineBasicMaterial({ color: 0xfff4e0, transparent: true, opacity: 0.75 }));
const indiaMat = drapeLines(new THREE.LineBasicMaterial({ color: 0xffe2a8 }));
function setGlow(on) { S.glow = on; riverMat.color.set(on ? 0x8ff0ff : 0x3fa9e0); riverMat.opacity = on ? 1 : 0.9; }
const cellOf = (la, lo) => (Math.floor(la) + 90) * 360 + Math.floor(lo) + 180;
function drape(lines, step) {
  const pos = [], el = [], cell = [];
  for (const l of lines) for (let i = 1; i < l.length; i++) {
    const [a0, a1] = l[i - 1], [b0, b1] = l[i], n = Math.max(1, Math.ceil(Math.hypot(b0 - a0, b1 - a1) / step));
    for (let k = 0; k < n; k++) for (const t of [k / n, (k + 1) / n]) {
      const lon = a0 + (b0 - a0) * t, lat = a1 + (b1 - a1) * t; pos.push(toX(lon), 0, toZ(lat)); el.push(elevAt(lat, lon)); cell.push(cellOf(lat, lon));
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('elev', new THREE.Float32BufferAttribute(el, 1));
  g.userData.cell = Int32Array.from(cell); return g;
}
function refreshLines(keys) {   // a detail tile arrived or left: re-sample only the vertices inside its square
  const cells = new Set(keys.map(k => cellOf(...k.split('_').map(Number))));
  for (const o of ovl.children) {
    const P = o.geometry.attributes.position.array, E = o.geometry.attributes.elev, C = o.geometry.userData.cell; let a = -1, b = -1;
    for (let i = 0; i < C.length; i++) if (cells.has(C[i])) { E.array[i] = elevAt(toLat(P[i * 3 + 2]), toLon(P[i * 3])); if (a < 0) a = i; b = i; }
    if (a < 0) continue;
    const u = E.updateRange; if (u.count > 0) { b = Math.max(b, u.offset + u.count - 1); a = Math.min(a, u.offset); }   // merge with a change not yet sent to the GPU
    u.offset = a; u.count = b - a + 1; E.needsUpdate = true;
  }
  clearTimeout(routeT); routeT = setTimeout(() => { drawProfileLine(); tripLines(); }, 160); invalidate();
}
let routeT;
function buildOverlays() {
  ovl.children.forEach(o => o.geometry.dispose()); ovl.clear();
  if (S.rivers) {
    ovl.add(new THREE.LineSegments(drape(OL.rivers.flatMap(r => r.l), 0.01), riverMat));
    ovl.add(new THREE.LineSegments(drape(OL.lakes.flatMap(r => r.l), 0.01), lakeMat));
  }
  if (S.states) ovl.add(new THREE.LineSegments(drape(OL.states, 0.01), stateMat));
  if (S.states && OL.india) ovl.add(new THREE.LineSegments(drape(OL.india, 0.01), indiaMat));
  ovl.children.forEach(o => { o.frustumCulled = false; o.renderOrder = 2; }); invalidate();
}

// ================= detail tiles =================
const chunkSet = new Set(OV.chunks); let loading = 0;
// A tile file that fails is asked for again after 2, 4, 8 and 16 s, then once every 5 minutes; coming back online clears the wait.
const tileFail = new Map();
const tileFailed = f => { const o = tileFail.get(f) || { n: 0 }; o.n++; o.until = performance.now() + (o.n < 5 ? 1000 * 2 ** o.n : 3e5); tileFail.set(f, o); };
const tileMay = f => { const o = tileFail.get(f); return !o || performance.now() >= o.until; };
addEventListener('online', () => tileFail.clear());
const tileQ = [];
window.WG_TILE = (key, n, data) => { loading = Math.max(0, loading - 1); tileFail.delete('t' + key); tileQ.push([key, n, data]); };   // building takes ~100 ms, so the loop does it when the camera rests
function buildTile(key, n, data) {
  const c = chunks.get(key);
  if (!c || c.dead || c.mesh) return;
  const [la, lo] = key.split('_').map(Number);
  c.z = despike(despike(b64i16(data), n, n), n, n); c.n = n;
  c.mesh = new THREE.Mesh(buildGeom(c.z, n, n, 1 / (n - 1)), terrainMat(true));
  c.mesh.position.set(toX(lo + 0.5), 0, toZ(la + 0.5)); c.mesh.frustumCulled = false;
  scene.add(c.mesh); c.script.remove(); refreshLines([key]); status();
  clearTimeout(tileRefresh); tileRefresh = setTimeout(() => {   // sharper heights arrived: refresh the open profile and card
    if (prof.a && prof.b && prof.pts.length) computeProfile();
    if (lastCard && cardOpen()) { const sc = $('card').scrollTop; openCard(lastCard, true); $('card').scrollTop = sc; } }, 500);
}
function loadChunk(key) {
  const s = document.createElement('script'); s.src = `data/t_${key}.js`;
  s.onerror = () => { loading = Math.max(0, loading - 1); chunks.delete(key); s.remove(); tileFailed('t' + key); };
  chunks.set(key, { script: s }); loading++; document.body.appendChild(s);
}
let satLoading = 0;
window.WG_SAT = (key, url) => {
  satLoading = Math.max(0, satLoading - 1); tileFail.delete('s' + key);
  const c = chunks.get(key); if (!c || !c.mesh) return;
  const [la, lo] = key.split('_').map(Number);
  c.sat = makeSatTex(url, () => { if (!c.mesh) return; const u = c.mesh.material.userData.u; u.uSat.value = c.sat; u.uSatBox.value = new THREE.Vector4(toX(lo), toX(lo + 1), toZ(la + 1), toZ(la)); });
  if (c.satScript) c.satScript.remove();
};
function loadSat(key, c) {
  const s = document.createElement('script'); s.src = `data/s_${key}.js`;
  s.onerror = () => { satLoading = Math.max(0, satLoading - 1); s.remove(); c.satReq = false; tileFailed('s' + key); };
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
  const keep = new Set(want.map(w => w[1])), gone = [];
  for (const k of [...chunks.keys()]) if (!keep.has(k) && (chunks.size > 18 || dist >= 6)) { if (chunks.get(k).mesh) gone.push(k); dropChunk(k); }
  for (const [, k] of want) if (!chunks.has(k) && loading < 3 && tileMay('t' + k)) loadChunk(k);
  if (S.mode === 4) for (const [, k] of want) { const c = chunks.get(k); if (c && c.mesh && !c.satReq && satLoading < 2 && tileMay('s' + k)) loadSat(k, c); }
  if (gone.length) refreshLines(gone);
  status();
}
function status() {
  const n = [...chunks.values()].filter(c => c.mesh).length;
  { const m = new Uint8Array(40 * 40 * 4); for (const [k, c] of chunks) if (c.mesh) { const [la, lo] = k.split('_').map(Number), i = ((la) * 40 + (lo - 60)) * 4; if (la >= 0 && la < 40 && lo >= 60 && lo < 100) m[i] = 255; }
    if (m.some((v, i) => v !== TILEMASK[i])) { TILEMASK.set(m); tilesTex.needsUpdate = true; } }
  const t0 = controls.target; $('status').hidden = (!n && !loading) || !inBox(toLat(t0.z), toLon(t0.x)) || camera.position.distanceTo(t0) >= 6;
  $('status').textContent = loading ? `Loading detail… ${n} ${n === 1 ? 'tile' : 'tiles'} ready` : `Detail: ${n} ${n === 1 ? 'tile' : 'tiles'}, ~450 m`;
}

// ================= places + labels =================
const CAT = {
  region: { n: 'Regions', one: 'Region', c: '#ffffff' }, peak: { n: 'Peaks', one: 'Peak', c: '#e2552d' }, pass: { n: 'Passes & gaps', one: 'Pass or gap', c: '#f2c14e' }, ghat: { n: 'Ghat roads', one: 'Ghat road', c: '#ff9d2e' },
  hill: { n: 'Hill stations', one: 'Hill station', c: '#9be07a' }, falls: { n: 'Waterfalls', one: 'Waterfall', c: '#5cc8ff' }, dam: { n: 'Dams & reservoirs', one: 'Dam', c: '#2f8fd6' },
  heritage: { n: 'Parks & heritage', one: 'Park or heritage site', c: '#c88cf0' }, city: { n: 'Cities', one: 'City', c: '#ffffff' }, river: { n: 'Rivers', one: 'River', c: '#3fa9e0' }, spot: { n: 'Tourist places', one: 'Tourist place', c: '#ff7eb6' }
};
// ghat roads (churam): each is a place (so it is listed, searched, labelled and has a card) plus a line on the terrain
const CHURAM = window.WG_CHURAM || [];
const GML = !!window.WG_ML_ON, gtx = (c, k) => GML && c.m && c.m[k] || c[k];   // ghat-road text in the page's language
CHURAM.forEach(c => { const m = c.line[c.line.length >> 1]; window.WG_PLACES.push({ t: 'ghat', n: c.n, alt: c.alt + (GML ? '' : ' ' + c.ml), lat: m[1], lon: m[0], s: gtx(c, 'dist').join(', '), h: c.hp ? c.hp + (GML ? ' വളവുകൾ' : ' hairpins') : c.km + ' km', note: gtx(c, 'note'), ch: c }); });
const PLACES = window.WG_PLACES.filter(p => CAT[p.t] && inCtx(p.lat, p.lon));
const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const RANK = { sel: -2, pin: -1, region: 0, pass: 1, ghat: 1, peak: 2, heritage: 3, falls: 4, hill: 5, dam: 6, city: 7, spot: 8 };
const labelsEl = $('labels');
PLACES.forEach((p, i) => {
  const d = document.createElement('div'); d.className = 'lb ' + p.t; d.style.setProperty('--c', CAT[p.t].c);
  if (p.t === 'region' && placeLand[p.n]) d.style.setProperty('--rc', landRgb(placeLand[p.n]));
  const lkk = p.t === 'region' && placeLand[p.n]; if (lkk && LAND[lkk].g === 'p') { const f = FACTS_EARLY[LAND[lkk].n], m = f && /mostly ([\d,]+–[\d,]+) m/.exec(f.elev); p.h2 = rngTxt(lkk) ? (LAND[lkk].sub ? `in the ${LAND[LAND[lkk].sub].n.replace(' Plateau', '')} · ` + rngTxt(lkk) + ' up' : 'mostly ' + rngTxt(lkk) + ' up') : ''; }
  d.textContent = p.n; if (p.h2) { const s = document.createElement('small'); s.textContent = p.h2; d.appendChild(s); } if (p.h) { const s = document.createElement('small'); s.textContent = p.h; d.appendChild(s); }
  d.dataset.i = i; d.setAttribute('role', 'button'); d.tabIndex = -1;
  labelsEl.appendChild(d); p.el = d; p.w = p.n.length * (p.t === 'region' ? 10 : 7.4) + 10; p.hgt = p.t === 'region' ? (p.h2 ? 38 : 24) : (p.h ? 38 : 25);
});
labelsEl.addEventListener('click', e => { const d = e.target.closest('.lb[data-i]'); if (!d) return; const q = PLACES[+d.dataset.i]; if (T.pick) { if (PICKABLE(q)) tripPickAdd(q); return; } selectPlace(q, true); });
const BIG = new Set(['Deccan Plateau', 'Malwa Plateau', 'Chota Nagpur Plateau', 'Himalaya', 'Northern Plains', 'Western Ghats', 'Eastern Ghats', 'Thar Desert']);   // the big landforms label first at country scale
const order = [...PLACES].sort((a, b) => (BIG.has(b.n) - BIG.has(a.n)) || RANK[a.t] - RANK[b.t]);
let highlight = new Set(), selected = null;
const pins = [];
const v3 = new THREE.Vector3();
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _lp = new THREE.Vector3();
function hiddenByTerrain(x, z, p) {   // a few samples along the line of sight: is a ridge in the way?
  const c = camera.position, y = yAt(p.lat, p.lon) + 0.004 - dropAt(x, z);
  for (let i = 1; i <= 6; i++) {
    const f = i / 7, sx = x + (c.x - x) * f, sz = z + (c.z - z) * f, sy = y + (c.y - y) * f, la = toLat(sz), lo = toLon(sx);
    if (inWorld(la, lo) && yAt(la, lo) - dropAt(sx, sz) > sy + 0.002) return true;
  }
  return false;
}
function behindEarth(x, y, z) {   // does the line from the camera to this point pass through the Earth's sphere?
  const R = R_E, c = camera.position; _o.set(c.x - controls.target.x, c.y + R, c.z - controls.target.z); _d.set(x - c.x, y - c.y, z - c.z);
  const a = _d.dot(_d), b = 2 * _o.dot(_d), cc = _o.dot(_o) - R * R, disc = b * b - 4 * a * cc;
  if (disc <= 0) return false; const t1 = (-b - Math.sqrt(disc)) / (2 * a); return t1 > 0.001 && t1 < 0.97;
}
const PANELS = ['rail', 'landKey', 'card', 'storyBox', 'mini', 'attrib', 'compass', 'camBtns', 'status', 'read', 'prof'];
let panelT = 0, panelR = [], labelFrame = 0;
const LSHIFT = p => p.t === 'region' ? 'translate(-50%,-50%)' : p.el.classList.contains('trip') ? 'translate(-50%,-135%)' : 'translate(-50%,-100%)';
function setPos(p, x, y) {   // moved with a transform, and only when it changed, so the browser never re-lays out the label layer
  if (Math.abs(x - (p._x ?? -1e9)) < 0.05 && Math.abs(y - (p._y ?? -1e9)) < 0.05) return;
  p._x = x; p._y = y; p.el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) ` + (p._ls || (p._ls = LSHIFT(p)));
}
function measureLabels() {   // all label sizes in one batch, not one by one inside the frame loop
  const prev = PLACES.map(p => p.el.style.display); labelsEl.style.visibility = 'hidden';
  PLACES.forEach(p => p.el.style.display = '');
  PLACES.forEach(p => { p.mw = p.el.offsetWidth; p.hgt = Math.max(p.t === 'region' ? (p.h2 ? 38 : 24) : (p.h ? 38 : 25), p.el.offsetHeight); });
  PLACES.forEach((p, i) => p.el.style.display = prev[i]); labelsEl.style.visibility = ''; invalidate();
}
function placeLabels() {
  const w = stage.clientWidth, h = stage.clientHeight, dist = camera.position.distanceTo(controls.target);
  const now = performance.now();
  if (now - panelT > 250) {   // panel rectangles, refreshed four times a second
    panelT = now; const sr = stage.getBoundingClientRect(); panelR = [];
    $('read').style.bottom = $('prof').hidden ? '' : ($('prof').offsetHeight + 56) + 'px';
    for (const id of PANELS) { const e = $(id); if (!e || e.hidden || !e.offsetParent) continue; const r = e.getBoundingClientRect(); if (r.width) panelR.push({ l: r.left - sr.left - 4, r: r.right - sr.left + 4, t: r.top - sr.top - 4, b: r.bottom - sr.top + 4 }); }
  }
  labelFrame++; let fading = false;
  const taken = [...panelR], hit = r => taken.some(o => r.l < o.r && r.r > o.l && r.t < o.b && r.b > o.t);
  const first = [...pins, ...order.filter(p => p === selected || highlight.has(p.n))];
  const rest = order.filter(p => p !== selected && !highlight.has(p.n)).sort((a, b) => (BIG.has(b.n) - BIG.has(a.n)) || RANK[a.t] - RANK[b.t] || (b._vis === 1) - (a._vis === 1));   // a label already showing beats a newcomer of the same rank, so labels do not swap back and forth
  for (const p of [...first, ...rest]) {
    const forced = p.t === 'pin' || p === selected || highlight.has(p.n);
    let show = forced || (S.labels && S.cats.has(p.t) && (p.t !== 'region' || S.regions));
    if (p.t === 'region' && dist < 2.2 && !forced) show = false;
    if (show) {
      const lx = toX(p.lon), lz = toZ(p.lat);
      const ly = yAt(p.lat, p.lon) + (p.t === 'region' ? 0.02 : 0.004) - dropAt(lx, lz); v3.set(lx, ly, lz).project(camera);
      if (v3.z > 1 || Math.abs(v3.x) > 1.05 || Math.abs(v3.y) > 1.05) show = false;
      else if (!forced && p.t !== 'pin' && (camera.position.distanceTo(_lp.set(lx, 0, lz)) > (scene.fog.near + scene.fog.far) / 2 || (!BIG.has(p.n) && (p._occ === undefined || (labelFrame + +p.el.dataset.i) % 3 === 0 ? (p._occ = hiddenByTerrain(lx, lz, p)) : p._occ)))) show = false;   // each label is checked every third frame
      else if (S.curve && behindEarth(lx, ly, lz)) show = false;
    }
    if (show) {
      const x = (v3.x + 1) / 2 * w, y = (1 - v3.y) / 2 * h, top = p.t === 'region' ? y - p.hgt / 2 : y - p.hgt;
      const pw = p.mw || p.w, r = { l: x - pw / 2, r: x + pw / 2, t: top, b: top + p.hgt };
      let dy = 0;
      let up = 0;
      if (forced) { let sh = Math.max(8 - r.l, 0) - Math.max(r.r - (w - 8), 0); r.l += sh; r.r += sh;
        if (r.t < 8) { const u = 8 - r.t; r.t += u; r.b += u; up += u; }   // keep highlighted labels inside the top edge
        for (const o of panelR) if (r.l < o.r && r.r > o.l && r.t < o.b && r.b > o.t) { const d = (r.l + r.r) / 2 > (o.l + o.r) / 2 ? o.r - r.l : o.l - r.r; if (r.l + d >= 0 && r.r + d <= w) { r.l += d; r.r += d; sh += d; } else if (o.t - (r.b - r.t) >= 0 && o.t < r.b) { const u = o.t - r.b; r.t += u; r.b += u; up += u; } }   // slide out from under panels (up, for a full-width panel)
        p._sx = sh; } else p._sx = 0;
      if (forced) {   // highlighted labels must show: slide down a little to clear each other
        for (let k = 0; k < 4 && hit({ ...r, t: r.t + dy, b: r.b + dy }); k++) dy += p.hgt * 0.8;
        if (hit({ ...r, t: r.t + dy, b: r.b + dy })) dy = 0;
      }
      const blocked = !forced && (hit(r) || r.l < 8 || r.r > w - 8 || r.t < 8 || r.b > h - 8);
      if (!blocked) taken.push({ ...r, t: r.t + dy, b: r.b + dy });
      if (!blocked || p._vis === 2) setPos(p, x + p._sx, y + dy + up);   // a label that is fading out still follows the map
      if (blocked) show = false;
    }
    if (show) { if (p._vis !== 1) { p._vis = 1; p.el.style.display = ''; p.el.classList.remove('fade'); } }
    else if (p._vis === 1 && p.t !== 'pin') { p._vis = 2; p._hideAt = now; p.el.classList.add('fade'); fading = true; }
    else if (p._vis === 2 && now - p._hideAt <= 180) fading = true;
    else if (p._vis !== 0) { p._vis = 0; p.el.style.display = 'none'; }
    if (p.t !== 'pin') { const sel = p === selected || highlight.has(p.n); if (p._sel !== sel) { p._sel = sel; p.el.classList.toggle('sel', sel); } }
  }
  if (fading) invalidate(60);
}

// ================= camera =================
let anim = null;
const camState = () => { const off = camera.position.clone().sub(controls.target), d = off.length(); return { d, az: Math.atan2(off.x, -off.z) * 180 / Math.PI, pitch: Math.asin(off.y / d) * 180 / Math.PI }; };
function camFor(lat, lon, dist, az, pitch) {
  const ex = S.autoEx ? Math.max(2, autoExag(dist) * reliefK) : S.exag;
  const k0 = hcK; hcK = hcFor(ex); const t = new THREE.Vector3(toX(lon), comp(Math.max(0, elevAt(lat, lon))) * M2U * ex, toZ(lat)); hcK = k0; const a = az * Math.PI / 180, p = pitch * Math.PI / 180;
  return { t, c: t.clone().add(new THREE.Vector3(Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p)).multiplyScalar(dist)) };
}
// A view is {lat, lon, d, az, pitch}. Flights interpolate views, not raw positions, and arc out
// on long hops: zoom out, travel, zoom in (after Mapbox flyTo / van Wijk & Nuij smooth zooming).
let goal = null, storyFollow = false, prevView = null, viewVel = null;
const angDiff = (a, b) => ((b - a + 540) % 360) - 180;
function getView() { const c = camState(), t = controls.target; return { lat: toLat(t.z), lon: toLon(t.x), d: c.d, az: c.az, pitch: c.pitch }; }
function applyView(v) { if (v.d < controls.minDistance) controls.minDistance = Math.max(0.12, v.d); const r = camFor(v.lat, v.lon, v.d, v.az, v.pitch); controls.target.copy(r.t); camera.position.copy(r.c); }
function lerpView(a, b, t, arc) {
  const span = Math.hypot(b.lat - a.lat, (b.lon - a.lon) * COSL), bump = Math.sin(Math.PI * t);
  let d = Math.exp(Math.log(a.d) + (Math.log(b.d) - Math.log(a.d)) * t);
  const lift = arc ? Math.max(0, span * 0.9 - Math.min(a.d, b.d) * 0.3) : 0;
  const tp = lift > 0 ? 0.5 - 0.5 * Math.cos(Math.PI * t) : t;   // only long hops hold back the travel until the view has pulled out
  d += lift * bump;
  return { lat: a.lat + (b.lat - a.lat) * tp, lon: a.lon + (b.lon - a.lon) * tp, d, az: a.az + angDiff(a.az, b.az) * t,
    pitch: Math.min(80, a.pitch + (b.pitch - a.pitch) * t + (lift > 0 ? Math.min(14, lift * 6) * bump : 0)) };
}
function flyTo(lat, lon, dist, az = 200, pitch = 42, instant = false) {
  zoomLn = null; goal = null; storyFollow = false; $('read').hidden = true;
  const to = { lat, lon, d: dist, az, pitch };
  if (instant || reduced.matches) { anim = null; applyView(to); return; }
  const from = getView(), r = Math.min(from.d, dist);
  const P = [(lat - from.lat) / r, (lon - from.lon) * COSL / r, Math.log(dist / from.d), angDiff(from.az, az) / 90, (pitch - from.pitch) / 45];
  const len = Math.hypot(Math.log1p(Math.hypot(P[0], P[1])), P[2], P[3], P[4]), dur = Math.min(2400, 700 + 450 * len);   // longer trips take longer, but not in proportion
  let m0 = 0;   // start at the speed the camera already has, so a new flight takes over from the old one without a stop
  if (viewVel) { const V = [viewVel.lat / r, viewVel.lon * COSL / r, viewVel.ld, viewVel.az / 90, viewVel.pitch / 45], pp = P.reduce((q, x) => q + x * x, 0);
    if (pp > 1e-9) m0 = Math.min(2.5, Math.max(0, P.reduce((q, x, i) => q + x * V[i], 0) / pp * dur / 1000)); }
  anim = { from, to, t0: performance.now(), dur, m0 };
}
function approachGoal(dt) {
  const v = getView(), f = reduced.matches ? 1 : 1 - Math.exp(-(storyFollow ? 6 : 5.3) * dt), g = goal;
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
  else if (k === 'q') g.az -= e.big ? 30 : 7; else if (k === 'e') g.az += e.big ? 30 : 7;
  else if (k === 'r') g.pitch = Math.min(84, g.pitch + (e.big ? 12 : 5)); else if (k === 'f') g.pitch = Math.max(8, g.pitch - (e.big ? 12 : 5));
  else if (k === '+' || k === '=') g.d = Math.max(controls.minDistance, g.d * 0.82); else if (k === '-' || k === '_') g.d = Math.min(controls.maxDistance, g.d / 0.82);
  else return false;
  const B = CTX || OV; g.lat = Math.min(B.north, Math.max(B.south, g.lat)); g.lon = Math.min(B.east, Math.max(B.west, g.lon));
  goal = g; anim = null; storyFollow = false; return true;
}
$('camBtns').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (b) nudge({ key: b.dataset.k, big: true }); });
const regionDistC = {};
function regionDist(p) {   // frame a landform by how far its cells spread around the place point
  if (regionDistC[p.n]) return regionDistC[p.n];
  const k = placeLand[p.n]; let d = 4;
  if (k && LAND[k].n !== p.n) return regionDistC[p.n] = p.r || 3.2;   // a named part of a landform (Konkan, Nilgiris)
  if (k) { let m = 0; const G = CTX || OV; for (let la = G.south; la <= G.north; la += 0.25) for (let lo = G.west; lo <= G.east; lo += 0.25) if (landAt(la, lo) === k) m = Math.max(m, Math.hypot(la - p.lat, (lo - p.lon) * COSL));
    if (m) d = Math.min(22, Math.max(2.5, m * 1.9)); }
  return regionDistC[p.n] = d;
}
const HOME = [15.1, 77.4, 17, 205, 52], INDIA = [21.6, 80, 42, 190, 52];
// a phone screen is tall and the Ghats run north to south: open north-up on the whole range, Surat to the Cardamom Hills
const HOME_NARROW = [14, 75.9, 20, 180, 52], homeView = () => narrow.matches ? HOME_NARROW : HOME;
const placeDist = p => p.t === 'region' ? regionDist(p) * (placeLand[p.n] && LAND[placeLand[p.n]].sub ? 2.2 : 1) : (p.t === 'river' ? 6 : p.t === 'city' ? 1.6 : p.t === 'ghat' ? Math.min(1.1, Math.max(0.35, p.ch.km * 0.022)) : 1.1) * (inBox(p.lat, p.lon) ? 1 : 2.5);   // coarse grid outside the box: stand further back

// Zoom towards the cursor. Wheel, trackpad scroll and pinch are told apart (rates after Mapbox GL's
// ScrollZoomHandler); the zoom eases towards a target distance on a time constant, so it feels the
// same at any frame rate, and the point under the cursor stays pinned even as the terrain stretch changes.
let zoomLn = null, zoomAnchor = null, zoomTau = 0.09, lastWheel = 0, lastWheelXY = [0, 0], gestureScale = 1;
const lnClamp = v => Math.min(Math.log(controls.maxDistance), Math.max(Math.log(controls.minDistance), v));
function zoomBy(dLn, ev, tau) {
  const now = performance.now();
  if (!zoomAnchor || now - lastWheel > 220 || Math.hypot(ev.clientX - lastWheelXY[0], ev.clientY - lastWheelXY[1]) > 4) {
    const hit = pick(ev); zoomAnchor = hit ? { lat: hit.lat, lon: hit.lon, m: elevAt(hit.lat, hit.lon) } : { lat: toLat(controls.target.z), lon: toLon(controls.target.x), m: null };
  }
  lastWheel = now; lastWheelXY = [ev.clientX, ev.clientY]; zoomTau = tau;
  anim = null; goal = null; storyFollow = false;
  zoomLn = lnClamp((zoomLn ?? Math.log(camera.position.distanceTo(controls.target))) + dLn);
}
stage.addEventListener('wheel', e => {
  if (e.target !== cv && !labelsEl.contains(e.target)) return;
  e.preventDefault(); e.stopPropagation();
  let px = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 800 : 1); if (e.shiftKey) px /= 4;
  const pinch = e.ctrlKey, wheel = !pinch && (Math.abs(px) >= 50 || Math.abs(px % 4.000244140625) < 1e-6 && px !== 0);
  const dLn = pinch ? px / 100 : wheel ? Math.sign(px) * Math.min(Math.abs(px), 300) / 380 : px / 200;
  zoomBy(dLn, e, wheel ? 0.09 : 0.035);
}, { capture: true, passive: false });
// Safari sends trackpad pinch as gesture events
stage.addEventListener('gesturestart', e => { e.preventDefault(); gestureScale = 1; });
stage.addEventListener('gesturechange', e => { e.preventDefault(); zoomBy(-Math.log(e.scale / gestureScale), e, 0.035); gestureScale = e.scale; });
function anchorPoint() {
  if (!zoomAnchor) return controls.target.clone();
  const x = toX(zoomAnchor.lon), z = toZ(zoomAnchor.lat), y = zoomAnchor.m === null ? controls.target.y : comp(Math.max(zoomAnchor.m, seaEff())) * M2U * S.exag;
  return new THREE.Vector3(x, y, z);
}
function applyZoom(dt) {
  if (zoomLn === null) return;
  const cur = Math.log(camera.position.distanceTo(controls.target)), gap = zoomLn - cur;
  if (Math.abs(gap) < 0.002) { zoomLn = null; return; }
  const step = Math.max(-0.69, Math.min(0.69, gap * (reduced.matches ? 1 : 1 - Math.exp(-dt / zoomTau)))), sc = Math.exp(step);
  const A = anchorPoint(), d0 = dropAt(A.x, A.z), Ar = A.clone(); Ar.y -= d0;   // the anchor as rendered on the curved Earth
  camera.position.sub(Ar).multiplyScalar(sc).add(Ar);
  controls.target.sub(Ar).multiplyScalar(sc).add(Ar);
  const lift = d0 - dropAt(A.x, A.z);   // the curve's centre moved with the target: keep the anchor where it was on screen
  camera.position.y += lift; controls.target.y += lift;
}
// keep the orbit pivot on the ground after pans and zooms (moving the camera with it, so nothing jumps)
function followGround(dt) {
  if (anim || goal || zoomLn !== null || dragging) return;
  if (zoomAnchor && performance.now() - lastWheel < 600) return;   // let the zoom settle first
  const t = controls.target, gy = yAt(toLat(t.z), toLon(t.x)), gap = gy - t.y;
  if (Math.abs(gap) < 1e-5) return;
  const dir = t.clone().sub(camera.position), len = dir.length(); dir.normalize();
  if (dir.y < -0.2) {   // slide the pivot along the line of sight onto the ground: nothing moves on screen
    let s = gap / dir.y * (1 - Math.exp(-6 * dt)); s = Math.max(-len * 0.3, Math.min(len * 0.3, s));
    if (len + s > controls.minDistance && len + s < controls.maxDistance) { t.addScaledVector(dir, s); return; }
  }
  const dy = gap * (1 - Math.exp(-6 * dt)); t.y += dy; camera.position.y += dy;   // looking along the horizon: lift both
}
let dragging = false;
controls.addEventListener('start', () => { dragging = true; zoomLn = null; });
controls.addEventListener('end', () => { dragging = false; });
cv.addEventListener('dblclick', e => {
  const ll = pick(e); if (!ll) return; const c = camState();
  flyTo(ll.lat, ll.lon, Math.max(0.3, c.d * 0.45), c.az, c.pitch);
});
$('compass').onclick = () => { const c = camState(); const t = controls.target; flyTo(toLat(t.z), toLon(t.x), c.d, 180, c.pitch); };

// touch, as in phone map apps: one finger moves the map, pinch zooms at the fingers, two fingers up or down tilt, a twist turns
cv.style.touchAction = 'none';
let pinch0 = 0, twist0 = null; const UPV = new THREE.Vector3(0, 1, 0);
cv.addEventListener('touchmove', e => {
  if (e.touches.length !== 2) { pinch0 = 0; twist0 = null; return; }
  const [a, b] = e.touches, dx = b.clientX - a.clientX, dy = b.clientY - a.clientY, d = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
  if (pinch0 && d > 0) zoomBy(-Math.log(d / pinch0), { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }, 0.035);
  if (twist0 !== null) { const t = controls.target; camera.position.sub(t).applyAxisAngle(UPV, Math.atan2(Math.sin(ang - twist0), Math.cos(ang - twist0))).add(t); }
  pinch0 = d; twist0 = ang;
}, { passive: true });
for (const ev of ['touchend', 'touchcancel']) cv.addEventListener(ev, () => { pinch0 = 0; twist0 = null; });

// ================= picking =================
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(ev) {
  const r = cv.getBoundingClientRect();
  ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const o = ray.ray.origin, d = ray.ray.direction, p = new THREE.Vector3();
  const above = t => { p.copy(o).addScaledVector(d, t); const lat = toLat(p.z), lon = toLon(p.x); if (!inWorld(lat, lon)) return p.y > -dropAt(p.x, p.z) ? 1 : -2; return p.y + dropAt(p.x, p.z) - yAt(lat, lon); };
  let t0 = 0, t = 0.02;
  while (t < 150) {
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
  if (!inBox(lat, lon)) return null;
  if (lat > 21 && lon < 78.5 && (lon > 74.5 || lat < 21.9)) return { k: 'west', t: '<b>Narmada–Tapi country.</b> Rivers here run west along rift valleys to the Arabian Sea.' };
  const coast = westCoast(lat, lon);
  if (coast === null || lat < 8.1) return null;
  const crestAt = la => { const c0 = westCoast(la, lon); if (c0 === null) return null; let best = -1e9, cr = null, bestA = -1e9, crA = c0;
    for (let x = c0; x <= Math.min(OV.east, c0 + 1.6); x += 0.01) { const e = elevAt(la, x); if (e > bestA) { bestA = e; crA = x; } }
    const thr = la >= 12 ? Math.min(0.85 * bestA, 700) : 0.85 * bestA;   // scarp top: inland ridges higher than the scarp are not the crest
    for (let x = c0; x <= crA; x += 0.01) if (elevAt(la, x) >= thr) { cr = x; break; }
    return cr ?? crA; };
  const cs = [-0.12, 0, 0.12].map(d => crestAt(lat + d)).filter(v => v !== null).sort((a, b) => a - b), crest = cs[Math.floor(cs.length / 2)];
  const dk = (lon - crest) * 111 * Math.cos(lat * Math.PI / 180);
  if (dk < -2) return { k: 'west', t: `<b>West of the Ghats crest</b>, about ${Math.round(-dk)} km. Water here generally drains west to the Arabian Sea.` };
  if (dk <= 2) return { k: 'crest', t: '<b>On the Ghats crest.</b> The divide between Arabian Sea and Bay of Bengal drainage runs close by.' };
  if (dk > 200) return { k: 'east', t: '<b>Bay of Bengal drainage.</b> Far east of the Ghats crest; water here drains east to the Bay of Bengal.' };
  return { k: 'east', t: `<b>East of the Ghats crest</b>, about ${Math.round(dk)} km. Water here generally drains east towards the Bay of Bengal.` };
}
function cardStats(lat, lon) {
  const e = elevAt(lat, lon);
  let lo = 1e9, hi = -1e9;
  for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) {
    if (i * i + j * j > 81) continue; const v = elevAt(lat + i * 0.01, lon + j * 0.01 / Math.cos(lat * Math.PI / 180)); if (v > 3) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  }
  let steep = 0;
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) steep = Math.max(steep, slopeAt(lat + i * 0.005, lon + j * 0.005));
  const coast = inBox(lat, lon) ? westCoast(lat, lon) : null;
  let shore = false; if (e > 0) for (let a = 0; a < 8 && !shore; a++) shore = elevAt(lat + 0.018 * Math.sin(a * Math.PI / 4), lon + 0.018 * Math.cos(a * Math.PI / 4) / Math.cos(lat * Math.PI / 180)) <= 0;
  return { e, shore, relief: hi > lo ? hi - lo : 0, steep, sea: coast === null ? null : (lon - coast) * 111 * Math.cos(lat * Math.PI / 180) };
}
function sectionSvg(lat, lon) {
  const svg = $('cardSec'); if (!svg) return; const w = svg.clientWidth || Math.max(240, $('card').clientWidth - 36), h = 96, a = Math.max(CTX ? CTX.west : OV.west, lon - 1.3), b = Math.min(CTX ? CTX.east : OV.east, lon + 1.3), N = 180;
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
function nearestAny(lat, lon) { let best = null; for (const p of PLACES) if (p.t !== 'region' && p.t !== 'river') { const d = km({ lat, lon }, p); if (!best || d < best[1]) best = [p, d]; } return best; }
function nearby(lat, lon, self) {
  return PLACES.filter(p => p !== self && p.t !== 'region' && p.t !== 'river').map(p => [p, km({ lat, lon }, p)]).filter(x => x[1] <= 150).sort((a, b) => a[1] - b[1]).slice(0, 4);
}
function summit(lat, lon) {
  let best = { lat, lon, e: elevAt(lat, lon) };
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const la = lat + i * 0.005, lo = lon + j * 0.005, e = elevAt(la, lo); if (e > best.e) best = { lat: la, lon: lo, e }; }
  return best;
}
let cardLand = 0;
const FACTS = window.WG_FACTS || {};
function factFile(place) {
  if (!place) return '';
  const f = FACTS[place.n]; if (!f || !Object.keys(f).some(k => k !== 'sources' && k !== 'est')) return '';
  const row = (h, v) => v ? `<dt>${h}</dt><dd>${esc(v)}</dd>` : '';
  const host = u => { try { const x = new URL(u), h = x.hostname.replace(/^www\./, ''); return /wikipedia\.org$/.test(h) ? 'Wikipedia: ' + decodeURIComponent(x.pathname.split('/').pop()).replace(/_/g, ' ') : h; } catch (e) { return u; } };
  return `<div class="ffile"><div class="sec"><span>Fact file</span></div><dl>`
    + row('Where', f.where) + row('Area', f.area) + row('Length', f.length) + row('Source', f.source) + row('Mouth', f.mouth) + row('Height', f.elev) + row('Depth', f.depth) + row('People', f.people) + row('States', f.states) + row('Coasts', f.coasts) + row('Rivers', f.rivers) + row('Dams', f.dams)
    + row('Rocks', f.rock) + row('Soils', f.soil) + row('Climate', f.climate) + row('Wildlife', f.wildlife) + row('History', f.history) + row('Economy', f.economy) + row('What to see', f.see) + row('Best time', f.best) + row('Timings', f.timing) + row('Getting there', f.visit) + row('Known for', f.highlight)
    + `</dl>${f.fact ? `<p class="dyk"><b>Did you know?</b> ${esc(f.fact)}</p>` : ''}`
    + `<p class="src">${f.est ? 'Area and heights are estimates; sources differ. ' : ''}Sources: ${(f.sources || []).map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(host(u))}</a>`).join(', ')}</p></div>`;
}
let PHOTOS = window.WG_PHOTOS || {}; const NATIVE = window.WG_NATIVE || {};
function gallery(place) {
  const ph = place && PHOTOS[place.n]; if (!ph || !ph.length) return '';
  return `<div class="gal">${ph.map((q, i) => `<figure><button class="ph" data-ph="${i}" aria-label="Enlarge photo: ${esc(q.cap)}"><img ${q.src ? `src="${esc(q.src)}"` : ""} alt="${esc(q.cap)}" loading="lazy" width="${q.w}" height="${q.h}"></button><figcaption>${esc(q.cap)}. Photo: <a href="${esc(q.page)}" target="_blank" rel="noopener">${esc(q.author)}, ${esc(q.license)}</a>, via Wikimedia Commons</figcaption></figure>`).join('')}</div>`;
}
function heroPhoto(place) {
  const ph = place && PHOTOS[place.n]; if (!ph || !ph.length) return '';
  const q = ph[0];
  return `<figure class="hero"><button class="ph" data-ph="0" aria-label="Enlarge photo: ${esc(q.cap)}"><img ${q.src ? `src="${esc(q.src)}"` : ""} alt="${esc(q.cap)}" width="${q.w}" height="${q.h}"></button><a href="${esc(q.page)}" target="_blank" rel="noopener" title="Photo source on Wikimedia Commons">${esc(q.author)} · ${esc(q.license)}</a></figure>`;
}
// ---- typical season, Kerala places only: a rule of thumb from the two monsoons, not a forecast
const SEAS = { good: ['#4caf7a', 'Good', 'നല്ല സമയം'], hot: ['#f0b24a', 'Hot and humid', 'ചൂടും ഈർപ്പവും'], rain: ['#2f7fc4', 'Heavy rain', 'കനത്ത മഴ'], shower: ['#8fc5e8', 'Showers', 'ഇടവിട്ട മഴ'], low: ['#c9c9c4', 'Little water', 'വെള്ളം കുറവ്'], risk: ['#d9534f', 'Landslide season', 'മണ്ണിടിച്ചിൽ കാലം'] };
function seasonOf(p, e) {
  if (!p || !(p.t === 'ghat' || /Kerala/.test(p.s || '')) || p.t === 'region' || p.t === 'city' || p.t === 'river') return null;
  const m = ['good', 'good', 'hot', 'hot', 'hot', 'rain', 'rain', 'rain', 'shower', 'shower', 'good', 'good'];
  if (e >= 800 || p.t === 'hill' || p.t === 'peak') m[2] = m[3] = m[4] = 'good';   // the hills stay pleasant through the hot months
  if (p.t === 'falls' || p.cat === 'waterfall') { m[8] = m[9] = 'good'; m[1] = m[2] = m[3] = m[4] = 'low'; }
  if (p.t === 'ghat') m[5] = m[6] = m[7] = 'risk';
  return m;
}
function seasonHtml(p, e) {
  const m = seasonOf(p, e); if (!m) return ''; const now = new Date().getMonth(), k = m[now], L = GML ? ['ജ', 'ഫെ', 'മാ', 'ഏ', 'മേ', 'ജൂ', 'ജൂ', 'ഓ', 'സെ', 'ഒ', 'ന', 'ഡി'] : ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  const keys = [...new Set(m)];
  return `<div class="seas" data-noml><div class="sh"><b>${GML ? 'ഈ മാസം: ' + SEAS[k][2] : 'This month: ' + SEAS[k][1].toLowerCase()}</b><span>${GML ? 'സാധാരണ കാലാവസ്ഥ' : 'typical season'}</span></div><div class="sm">${m.map((x, i) => `<i style="--c:${SEAS[x][0]}"${i === now ? ' class="now"' : ''} title="${SEAS[x][GML ? 2 : 1]}">${L[i]}</i>`).join('')}</div><div class="sk">${keys.map(x => `<span><i style="background:${SEAS[x][0]}"></i>${SEAS[x][GML ? 2 : 1]}</span>`).join('')}</div></div>`;
}
function leadFact(o, st, wet) {
  if (o.place && o.place.ch) { const c = o.place.ch, gm = (Math.round(c.up / 10) * 10).toLocaleString(); return GML ? [c.hp ? c.hp + ' ഹെയർപിൻ വളവുകൾ' : c.km + ' കി.മീ', (c.hp ? c.km + ' കി.മീ റോഡ് · ' : '') + 'ഏകദേശം ' + gm + ' മീ കയറ്റം'] : [c.hp ? c.hp + ' hairpins' : c.km + ' km', (c.hp ? c.km + ' km of road · ' : '') + 'climbs about ' + gm + ' m']; }   // the one figure a card leads with
  const p = o.place, f = p && FACTS[p.n], n = v => Math.round(v).toLocaleString();
  if (p && p.h) { const m = /^(?:(drop|about)\s+)?(.+)$/.exec(p.h); return [(m[1] === 'about' ? '~' : '') + m[2], m[1] === 'drop' ? 'drop' : p.t === 'peak' ? 'surveyed summit height' : p.t === 'pass' ? 'height of the pass' : 'above sea level']; }
  const el = f && f.elev, num = el && /(about |around |~)?([\d,.]*\d(?:–[\d,.]*\d)?)\s*m\b(?!²)(\s+above sea level)?(\s+high)?/i.exec(el), ab = num && num[1] ? '~' : '';
  if (p && num && (p.t === 'falls' || p.cat === 'waterfall') && (num[3] || /drop|high|tiers|total/i.test(el))) return [ab + num[2] + ' m', num[3] ? 'above sea level' : /tiers|total/i.test(el) ? 'total drop' : 'drop'];
  if (p && num && p.t === 'dam' && num[4]) return [ab + num[2] + ' m', 'height of the dam'];
  if (p && num && (p.t === 'hill' || p.t === 'city' || p.cat === 'hillstation') && !/^\D*\d[\d,.]*\s*m\s+(drop|high)/i.test(el)) return [ab + num[2] + ' m', 'above sea level'];
  if (p && p.t === 'heritage') { const m = f && f.area && !/varies/i.test(f.area) && /[\d,.]*\d\s*km²/.exec(f.area); if (m) return [m[0], 'protected area']; }
  if (p && p.t === 'river') { const m = f && f.length && /[\d,.]+\s*km/.exec(f.length); return m ? [m[0], 'long'] : null; }
  if (p && p.t === 'region') { const m = f && f.area && /[\d,.]+(?:–[\d,.]+)?(?:\s*million)?\s*km²/.exec(f.area); return m ? [m[0], f.est ? 'in area, an estimate' : 'in area'] : null; }
  if (wet) return st.e < -1 && !(S.sea > 0 && st.e > 3) ? [st.e <= -499 ? '500 m+' : n(-st.e) + ' m', 'deep on this model'] : null;
  return [n(Math.max(0, st.e)) + ' m', 'above sea level on this terrain model'];
}
const phUrl = q => q.src || (window.WG_PH || {})[q.id];
function fillPhotos(place) {   // the artifact copy keeps photos in bundles (data/ph/*.js) loaded on first use
  const ph = place && PHOTOS[place.n]; if (!ph || ph.every(q => q.src)) return;
  const set = () => $('card').querySelectorAll('.ph').forEach(b => { const q = ph[+b.dataset.ph], im = b.querySelector('img'); if (q && phUrl(q) && !im.getAttribute('src')) im.src = phUrl(q); });
  if (ph.every(phUrl)) return set();
  let sc = document.querySelector(`script[data-pk="${ph[0].pk}"]`);
  if (!sc) { sc = document.createElement('script'); sc.src = ph[0].pk; sc.dataset.pk = ph[0].pk; document.head.appendChild(sc); }
  sc.addEventListener('load', set);
}
function showPhoto(q) {
  const v = $('phView'); v.querySelector('img').src = phUrl(q); v.querySelector('img').alt = q.cap;
  v.querySelector('figcaption').innerHTML = `${esc(q.cap)} <span>${esc(q.author)}, <a href="${esc(q.page)}" target="_blank" rel="noopener">${esc(q.license)}</a></span>`;
  v.hidden = false; v.querySelector('button').focus();
}
let lastCard = null, tileRefresh, seaRefresh, cardTab = 'about';
const fmtLL = (lat, lon) => `${Math.abs(lat).toFixed(3)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(3)}° ${lon < 0 ? 'W' : 'E'}`;
function openCard(o, refresh) {
  lastCard = o;
  if (o.place && o.place.t === 'peak') { const s = summit(o.lat, o.lon); o = { ...o, lat: s.lat, lon: s.lon }; }
  const { lat, lon } = o, st = cardStats(lat, lon), side = crestSide(lat, lon), cat = o.place ? (o.place.t === 'spot' ? { ...CAT.spot, one: TCAT[o.place.cat] || 'Tourist place' } : CAT[o.place.t]) : null;
  const fmt = n => Math.round(n).toLocaleString();
  const wet = st.e <= seaEff() && !(st.e >= -2 && S.sea === 0 && o.place && o.place.t !== 'dam');
  const flooded = wet && st.e > 3 && S.sea > 0, noSec = !inCtx(lat, lon) || (wet && !flooded);   // flooded land keeps its landform and section
  const near = nearby(lat, lon, o.place);
  let lk = (wet && !flooded) || (o.place && o.place.t === 'river') ? 0 : (landAt(lat, lon) || (o.place ? landNear(o.place.lat, o.place.lon) : landNear(lat, lon)));
  if (o.place && o.place.t === 'pass' && lk && LAND[lk].g !== 'm') for (const r of [0.04, 0.08, 0.14, 0.2]) for (let a = 0; a < 8 && LAND[lk].g !== 'm'; a++) { const k2 = landAt(lat + r * Math.sin(a * Math.PI / 4), lon + r * Math.cos(a * Math.PI / 4)); if (k2 && LAND[k2].g === 'm') lk = k2; }   // a pass sits in a range
  cardLand = lk;
  const title = o.place ? o.place.n : fmtLL(lat, lon);
  const kind = o.place ? `<i style="--c:${cat.c === '#ffffff' ? 'var(--mute)' : cat.c}"></i><b>${esc(cat.one)}</b>${o.place.s ? ' · ' + esc(o.place.s) : ''}`
    : `<i style="--c:var(--acc)"></i><b>${wet ? 'Point at sea' : indiaAt(lat, lon) ? 'Point on the terrain' : 'Point outside India'}</b>${(() => { const nn = near[0] || nearestAny(lat, lon); return nn ? ` · ${Math.round(nn[1]).toLocaleString()} km ${bearing(nn[0], o)} of ${esc(nn[0].n)}` : ''; })()}`;
  const note = o.place && o.place.note ? `<p class="note">${esc(o.place.note)}</p>` : (o.place && o.place.t === 'city' && !wet ? `<p class="note">A city ${lk && LAND[lk].g === 'm' ? (st.e >= 900 ? 'in the mountains' : `at the edge of the ${LAND[lk].n}`) : lk && LAND[lk].g === 'p' ? 'on the plateau' : lk && LAND[lk].g === 'l' ? 'on the lowland' : st.e > 300 ? 'on high ground' : 'on the lowland'}, ${fmt(Math.max(0, st.e))} m above today's sea on this terrain model${S.sea > 0 ? ` (${fmt(st.e - S.sea)} m above the raised sea)` : ''}.</p>` : '');
  const subK = o.place && o.place.t === 'region' && placeLand[o.place.n] && LAND[placeLand[o.place.n]].sub;
  const parK = !subK && o.place && o.place.t === 'region' && placeLand[o.place.n] && LAND[placeLand[o.place.n]].n !== o.place.n && FACTS[LAND[placeLand[o.place.n]].n] ? placeLand[o.place.n] : 0;
  const nest = parK ? `<p class="nest"><b>Part of the ${LAND[parK].n}.</b> <button class="lnk" data-land="${parK}">See the ${LAND[parK].n}</button></p>` : subK ? `<p class="nest"><b>Part of the ${LAND[subK].n}.</b> It is one piece of the larger plateau: on the map the whole ${LAND[subK].n} is lit around it and this part is brighter. <button class="lnk" data-land="${subK}">See the ${LAND[subK].n}</button></p>` : '';
  const isRegion = !!(o.place && o.place.t === 'region');
  const gh = o.place && o.place.ch, ghat = !gh ? '' : `<div class="ghat" data-noml><p class="note">${GML
    ? `താഴെ <b>${esc(gtx(gh, 'foot'))}</b>, മുകളിൽ <b>${esc(gtx(gh, 'top'))}</b>${gh.road ? ' · ' + esc(gh.road) : ''}${' · റോഡിന്റെ ഏറ്റവും ഉയർന്ന ഭാഗം ഏകദേശം ' + (Math.round(Math.max(...gh.el) / 10) * 10).toLocaleString() + ' മീ'}. ${esc(gtx(gh, 'con'))}.`
    : `<b>${esc(gh.foot)}</b> at the foot to <b>${esc(gh.top)}</b> at the top${gh.road ? ' · ' + esc(gh.road) : ''}${' · road tops out near ' + (Math.round(Math.max(...gh.el) / 10) * 10).toLocaleString() + ' m'}. Links ${esc(gh.con)}.`}</p>
    <p class="note ghw"><b>${GML ? 'പോകും മുമ്പ്.' : 'Before you go.'}</b> ${gh.warn ? esc(gtx(gh, 'warn')) + ' ' : ''}${gh.warn && gh.warnAsOf ? (GML ? `ഇവിടെ ഉപയോഗിച്ച ഏറ്റവും പുതിയ റിപ്പോർട്ട്: ${gh.warnAsOf}. ഉറവിടങ്ങൾ അവസാനം നോക്കിയത്: ${gh.warnChecked}. ` : `Newest report used here: ${gh.warnAsOf}. Sources last read: ${gh.warnChecked}. `) : ''}${GML ? 'ഇത് വാർത്തകളിൽ നിന്നുള്ള കുറിപ്പാണ്, തത്സമയ വിവരമല്ല. മഴക്കാലത്ത് ചുരം റോഡുകൾ പെട്ടെന്ന് അടയാം; പുറപ്പെടും മുമ്പ് നിലവിലെ സ്ഥിതി അന്വേഷിക്കുക.' : 'This is a note from news reports, not a live status. Ghat roads can close at short notice in the monsoon, so check the current status before you set out.'}</p>
    <p class="note"><a href="https://github.com/Laequee/western-ghats-3d/issues/new?title=${encodeURIComponent('Road update: ' + gh.n)}" target="_blank" rel="noopener">${GML ? 'മാറ്റമുണ്ടോ? അറിയിക്കുക' : 'Something changed? Report it'}</a></p>
    <div class="acts"><button id="ghProf">${GML ? 'കയറ്റത്തിന്റെ രേഖാചിത്രം' : 'Climb profile'}</button><button id="ghMap">${GML ? 'ഗൂഗിൾ മാപ്പിൽ തുറക്കുക' : 'Open in Google Maps'}</button></div></div>`;
  const nat = o.place && (window.WG_ML_ON && WG_ML.names[o.place.n] ? [[o.place.n, 'en']] : NATIVE[o.place.n]), lead = leadFact(o, st, wet), hero = heroPhoto(o.place);
  const third = wet || isRegion ? null : st.shore ? ['Coast', 'sea within 2 km'] : st.sea !== null && st.sea <= 100 && !(side && side.k === 'east') ? [fmt(st.sea) + ' km', 'to the Arabian Sea'] : o.place && o.place.h ? [fmt(Math.max(0, st.e)) + ' m', 'on this model'] : null;
  const st3 = wet || isRegion ? '' : `<div class="st3"><div><b>${fmt(st.relief)} m</b><span>local relief</span></div><div><b>${Math.round(st.steep)}°</b><span>steepest slope</span></div>${third ? `<div><b>${third[0]}</b><span>${third[1]}</span></div>` : '<div></div>'}</div>`;
  const about = `${nest}${lk && !(o.place && o.place.t === 'region') ? `<div class="landline"><i style="background:${landRgb(lk)}"></i><span><b>${LAND[lk].n}</b>${LAND[lk].sub ? `, part of the ${LAND[LAND[lk].sub].n}` : ''}. ${o.place && o.place.t === 'pass' && / Gap$/.test(o.place.n) ? 'This is a break in the range, low ground between its high blocks.' : esc(LAND[lk].one)} ${FACTS[LAND[lk].n] ? `<button class="lnk" data-land="${lk}">Fact file</button>` : ''}</span></div>` : ''}
    ${side && !wet && !isRegion ? `<div class="side">${o.place && o.place.t === 'pass' && / Ghat$/.test(o.place.n) ? '<b>A pass up the Ghats scarp.</b> The road climbs from the coastal plain to the crest, the divide between Arabian Sea and Bay of Bengal drainage.' : o.place && o.place.t === 'pass' && / Gap$/.test(o.place.n) ? `<b>A low gap through the Ghats.</b> The hills on either side rise to ${/Palghat/.test(o.place.n) ? 'over 2,000 m (the Nilgiris and the Anaimalai)' : 'about 1,800 m'}; the divide between west- and east-flowing rivers crosses the gap itself.` : side.t + ' <span style="color:var(--mute)">Estimated from the terrain.</span>'}</div>` : ''}
    ${factFile(o.place)}`.trim();
  const terrain = isRegion ? '' : `${noSec ? '' : `<div class="sec"><span>West–east section through this point</span><span>${S.sea ? `sea +${S.sea} m` : ''}</span></div>
    <svg id="cardSec" role="img" aria-label="Terrain cross-section from west to east"></svg>`}
    <div class="stats"><div><strong>${wet && S.sea > 0 && st.e > 3 ? 'Flooded' : wet ? (st.e <= -499 ? 'Deeper than 500 m' : st.e < -1 ? fmt(-st.e) + ' m deep' : 'Sea') : fmt(Math.max(0, st.e)) + ' m'}</strong>${wet && S.sea > 0 && st.e > 3 ? `land ${fmt(st.e)} m high, under the sea raised by ${S.sea} m` : wet ? (st.e <= -499 ? 'depth on this model (clipped at 500 m)' : 'depth on this model') : o.place && o.place.t === 'pass' && o.place.h && Math.abs(parseInt(o.place.h.replace(/,/g, '')) - st.e) > 100 ? `here on this model (pass surveyed ${esc(o.place.h)}; the ${inBox(o.place.lat, o.place.lon) ? '~450 m' : '~5.5 km'} grid blurs the saddle)` : o.place && o.place.t === 'peak' ? 'summit on this model' + (o.place.h && parseInt(o.place.h.replace(/,/g, '')) - st.e > 100 ? ` (surveyed ${esc(o.place.h)}; the ${inBox(o.place.lat, o.place.lon) ? '~450 m' : '~5.5 km'} grid rounds off peaks)` : '') : 'elevation here (model)'}</div>
      ${wet ? '' : `<div class="note">Local relief is the spread of heights within 10 km. The steepest slope is measured within 2 km.</div>`}</div>`;
  const panes = [['about', 'About', about], ['terrain', 'Terrain', terrain], ['photos', 'Photos', gallery(o.place)], ['near', 'Nearby', near.length ? `<div class="near">${near.map(([p, d]) => `<button data-i="${PLACES.indexOf(p)}">${esc(p.n)}<span>${Math.round(d)} km</span></button>`).join('')}</div>` : '']].filter(x => x[2]);
  const tab = panes.some(x => x[0] === cardTab) ? cardTab : panes[0] ? panes[0][0] : '';
  const hadF = $('card').contains(document.activeElement) ? document.activeElement : null, fSel = hadF && (hadF.id ? '#' + hadF.id : hadF.dataset.ct ? `[data-ct="${hadF.dataset.ct}"]` : '#cardX');   // redrawing the card must not drop the keyboard focus
  $('card').innerHTML = `<div class="top"><button class="x" id="cardX" aria-label="Close card">×</button></div>
    <div class="face">${hero}<div class="hd"><div class="kind">${kind}</div><h3${o.place ? '' : ' class="coord"'}>${esc(title)}</h3>${nat ? `<div class="nat">${nat.map(([v, l]) => `<span lang="${l}">${esc(v)}</span>`).join(' · ')}</div>` : ''}</div>
    ${lead ? `<div class="lead"><b>${esc(lead[0])}</b><span>${lead[1]}</span></div>` : ''}${note}${ghat}${wet ? '' : seasonHtml(o.place, st.e)}${st3}
    <div class="acts"><button id="cardTrip" class="addTrip" aria-pressed="false">Add to trip</button>${o.place ? '<button id="cardLink">Copy link</button>' : ''}</div></div>
    ${panes.length > 1 ? `<div class="ctabs" role="tablist">${panes.map(x => `<button role="tab" data-ct="${x[0]}" aria-selected="${x[0] === tab}">${x[1]}</button>`).join('')}</div>` : '<div style="height:16px"></div>'}
    ${panes.map(x => `<div class="cp" data-cp="${x[0]}" role="tabpanel"${x[0] === tab ? '' : ' hidden'}>${x[2]}</div>`).join('')}`;
  if (fSel) ($('card').querySelector(fSel) || $('cardX')).focus({ preventScroll: true });
  const cardEl = $('card'), fresh = !cardOpen(); clearTimeout(cardOutT); cardEl.classList.remove('out', 'in', 'swap'); cardEl.hidden = false; cardEl.scrollTop = 0;
  if (narrow.matches) { if (cardSheet.cur < 0) cardSheet.snap(1); sheet.hide(); }
  else if (tight() && !document.body.classList.contains('pc')) setPanel(false, true);
  else if (!refresh && !reduced.matches) { void cardEl.offsetWidth; cardEl.classList.add(fresh ? 'in' : 'swap'); }
  if (!isRegion && !noSec) sectionSvg(lat, lon);
  const ct = cardEl.querySelector('.ctabs'); if (ct) ct.onclick = e => { const b = e.target.closest('button'); if (!b) return; cardTab = b.dataset.ct;
    ct.querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', x === b)); cardEl.querySelectorAll('.cp').forEach(p => p.hidden = p.dataset.cp !== cardTab);
    if (cardTab === 'terrain') sectionSvg(lat, lon); if (narrow.matches && cardSheet.cur === 0) cardSheet.snap(1); };
  const cl = $('cardLink'); if (cl) cl.onclick = () => { const u = location.href.split('#')[0] + '#' + slug(o.place.n); const ok = () => tripToast('Link copied'); try { navigator.clipboard.writeText(u).then(ok, () => tripToast(u)); } catch (e) { tripToast(u); } };
  if (gh) { $('ghProf').onclick = () => ghatProfile(gh); $('ghMap').onclick = () => { const L = gh.line, P = [0, 0.33, 0.66, 1].map(f => L[Math.round(f * (L.length - 1))]).map(q => ({ lat: q[1], lon: q[0] })); open(gmaps(P), '_blank', 'noopener'); }; }
  $('cardX').onclick = closeCard;
  $('cardTrip').onclick = () => { tripToggle(o.place ? { n: o.place.n, lat: o.place.lat, lon: o.place.lon } : { lat: o.lat, lon: o.lon }); }; tripCardBtn();
  fillPhotos(o.place);
  $('card').querySelectorAll('.ph').forEach(b => b.onclick = () => showPhoto(PHOTOS[o.place.n][+b.dataset.ph]));
  $('card').querySelectorAll('.lnk[data-land]').forEach(ff => ff.onclick = () => { const p = PLACES.find(q => q.n === LAND[+ff.dataset.land].places[0]); if (p) selectPlace(p, true); });
  const nr = $('card').querySelector('.near'); if (nr) nr.onclick = e => { const b = e.target.closest('button'); if (b) selectPlace(PLACES[+b.dataset.i], true); };
}
let selPin = null, cardOutT, cardReturn = null;
const cardOpen = () => !$('card').hidden && !$('card').classList.contains('out');   // false as soon as it starts to close
function closeCard() {
  const c = $('card');
  if (cardReturn) { const r = cardReturn.isConnected ? cardReturn : $('q'), a = document.activeElement; cardReturn = null; if (!narrow.matches && (!a || a === document.body || c.contains(a))) r.focus({ preventScroll: true }); }   // not on a phone: focusing the search box there would raise the keyboard
  if (cardOpen()) {
    const gone = () => { if (c.classList.contains('out')) { c.hidden = true; c.classList.remove('out'); } };
    c.classList.remove('in', 'swap'); c.classList.add('out');
    if (narrow.matches) { cardSheet.hide(gone); if ($('storyBox').hidden) sheet.snap(0); }
    else if (reduced.matches) gone(); else cardOutT = setTimeout(gone, 180);
  }
  if (panelAuto && !narrow.matches) setPanel(true);
  selected = null; cardLand = 0;
  if (selPin) { selPin.el.remove(); pins.splice(pins.indexOf(selPin), 1); selPin = null; }
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
}
function selectPlace(p, fly) {
  if (!$('storyBox').hidden) endStory();
  if (selPin) { selPin.el.remove(); pins.splice(pins.indexOf(selPin), 1); selPin = null; }
  if (!$('prof').hidden) clearProfile();   // one panel at a time
  selected = p; openCard({ lat: p.lat, lon: p.lon, place: p });
  if (fly) { const c = camState(); flyTo(p.lat, p.lon, inBox(p.lat, p.lon) ? Math.min(c.d, placeDist(p) * (narrow.matches ? 1.4 : 1)) : placeDist(p) * (narrow.matches ? 1.4 : 1), c.d > 6 ? 215 : c.az, c.d > 6 ? 38 : c.pitch); }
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
  Object.assign(profPins[i], ll); profPins[i]._vis = 0;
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
  profLine = new THREE.LineSegments(drape([[[prof.a.lon, prof.a.lat], [prof.b.lon, prof.b.lat]]], 0.004), drapeLines(new THREE.LineBasicMaterial({ color: 0xe2552d, depthTest: false })));
  profLine.renderOrder = 5; profLine.frustumCulled = false; scene.add(profLine);
}
function computeProfile() {
  const N = 400, a = prof.a, b = prof.b, total = km(a, b);
  prof.pts = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, lat = a.lat + (b.lat - a.lat) * t, lon = a.lon + (b.lon - a.lon) * t; return { lat, lon, d: total * t, e: elevAt(lat, lon), e0: elevBase(lat, lon) }; });
  prof.total = total; drawProfileLine(); $('prof').hidden = false; drawChart();
}
function drawChart() {
  const svg = $('profSvg'), w = svg.clientWidth, h = svg.clientHeight, pts = prof.pts; if (!pts.length || !w) return;
  const sea = seaEff(), es = pts.map(p => p.e), lo = Math.min(0, ...es), hi = Math.max(200, ...es) * 1.08, L = 58, R = 8, T = 8, B = 20;
  const X = d => L + d / prof.total * (w - L - R), Y = e => T + (1 - (e - lo) / (hi - lo)) * (h - T - B);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + X(p.d).toFixed(1) + ' ' + Y(Math.max(p.e, sea > 3 ? sea : p.e)).toFixed(1)).join('');
  const sp = prof.total / Math.max(1, pts.length - 1), kw = Math.max(1, Math.round(1 / Math.max(0.05, sp))), sm = pts.map((q, i) => { let t = 0, n = 0; for (let j = Math.max(0, i - kw); j <= Math.min(pts.length - 1, i + kw); j++) { t += pts[j].e0 ?? pts[j].e; n++; } return { e: t / n }; });
  let gain = 0, gLo = sm[0].e, gHi = sm[0].e, up = true;   // count climbs of 30 m or more only, so grid noise does not add up
  for (const q of sm) { if (up) { if (q.e > gHi) gHi = q.e; else if (gHi - q.e >= 30) { gain += gHi - gLo; gLo = gHi = q.e; up = false; } } else { if (q.e < gLo) gLo = gHi = q.e; else if (q.e - gLo >= 30) { up = true; gHi = q.e; } } }
  if (up) gain += gHi - gLo;
  const span = hi / 1.08 - lo, stp = [100, 200, 250, 500, 1000, 2000, 2500, 5000].find(v => v * 3 >= span) || 5000, ticks = [0, 1, 2, 3].map(i => Math.ceil(lo / stp) * stp + i * stp || 0).filter(e => e <= hi);
  svg.innerHTML = `<defs><linearGradient id="pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2552d" stop-opacity=".45"/><stop offset="1" stop-color="#e2552d" stop-opacity=".05"/></linearGradient></defs>`
    + ticks.map(e => `<line x1="${L}" x2="${w - R}" y1="${Y(e)}" y2="${Y(e)}" stroke="currentColor" stroke-opacity=".12"/><text x="${L - 6}" y="${Y(e) + 4}" text-anchor="end">${e.toLocaleString()} m</text>`).join('')
    + (sea > 3 || lo < 0 ? `<line x1="${L}" x2="${w - R}" y1="${Y(Math.max(0, S.sea))}" y2="${Y(Math.max(0, S.sea))}" stroke="#3fa9e0" stroke-dasharray="4 3"/>` : '')
    + `<path d="${line}L${X(prof.total)} ${h - B}L${L} ${h - B}Z" fill="url(#pg)"/><path d="${line}" fill="none" stroke="#e2552d" stroke-width="2"/>`
    + `<text x="${L}" y="${h - 4}">${esc(prof.la || 'A')}</text><text x="${w - R}" y="${h - 4}" text-anchor="end">${esc(prof.lb || 'B')} · ${prof.total.toFixed(0)} km</text>`
    + `<line id="pcur" y1="${T}" y2="${h - B}" stroke="currentColor" stroke-opacity=".6" visibility="hidden"/>`;
  svg.style.color = getComputedStyle(document.body).color;
  const mx = Math.max(...es), mxp = pts[es.indexOf(mx)];
  $('profHead').innerHTML = `<strong>${prof.total.toFixed(1)} km</strong> · highest ${Math.round(mx).toLocaleString()} m at ${mxp.d.toFixed(0)} km · total climb ${Math.round(gain).toLocaleString()} m`;
  svg.onpointermove = e => {
    const r = svg.getBoundingClientRect(), d = Math.max(0, Math.min(prof.total, (e.clientX - r.left - L) / (w - L - R) * prof.total));
    const p = pts[Math.round(d / prof.total * (pts.length - 1))], c = svg.querySelector('#pcur');
    c.setAttribute('x1', X(p.d)); c.setAttribute('x2', X(p.d)); c.setAttribute('visibility', 'visible');
    if (!profDot) { profDot = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false })); profDot.renderOrder = 6; scene.add(profDot); }
    profDot.visible = true; profDot.position.set(toX(p.lon), yAt(p.lat, p.lon) - dropAt(toX(p.lon), toZ(p.lat)), toZ(p.lat));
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
  if (narrow.matches) sheet.snap(0);
  const ns = Math.abs(p.a.lat - p.b.lat) > Math.abs(p.a.lon - p.b.lon) * 0.8, ml = (p.a.lat + p.b.lat) / 2, mo = (p.a.lon + p.b.lon) / 2, dd = Math.max(1.8, km(p.a, p.b) / 111 * 2.2);
  flyTo(ns ? ml : ml - dd * 0.12, ns ? mo - dd * 0.12 : mo, dd, ns ? 270 : 180, 40);   // aim beyond the line so both pins sit above the panel
};
$('profBtn').onclick = () => { profMode = !profMode; $('profBtn').setAttribute('aria-pressed', profMode); stage.classList.toggle('pick', profMode); if (profMode) { clearProfile(); closeCard(); if (narrow.matches) sheet.snap(0); } };
$('profClear').onclick = clearProfile;

// ================= hover + click =================
function showRead(lat, lon, extra) {
  const e = elevAt(lat, lon);
  $('read').hidden = false;
  $('rElev').textContent = e <= seaEff() ? (S.sea > 0 && e > 3 ? 'Flooded' : 'Sea') + (e <= -499 ? ' · deeper than 500 m' : e < 0 ? ` · ${Math.round(-e)} m deep` : '') : Math.round(e).toLocaleString() + ' m';
  $('rInfo').textContent = fmtLL(lat, lon) + (e > seaEff() ? ` · slope ${slopeAt(lat, lon).toFixed(0)}°` : '') + (e > seaEff() ? (landAt(lat, lon) ? ' · ' + LAND[landAt(lat, lon)].n : landNear(lat, lon) ? ' · near ' + LAND[landNear(lat, lon)].n : '') : '') + (extra ? ' · ' + extra : '');
}
let hoverQ = null, down = null;
cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') hoverQ = e; });
cv.addEventListener('pointerleave', () => { hoverQ = null; $('read').hidden = true; });
const ptrs = new Set(); let multi = false, lastTap = null;
cv.addEventListener('pointerdown', e => { ptrs.add(e.pointerId); multi = ptrs.size > 1; down = { x: e.clientX, y: e.clientY, t: performance.now() }; anim = null; goal = null; storyFollow = false; zoomLn = null; });
cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); down = null; });
function labelAt(e) {   // on touch screens labels let the gesture through to the map; a tap finds the nearest one with a finger-sized box
  let best = null, bd = 1e9;
  for (const p of PLACES) {
    if (p._vis !== 1) continue; const r = p.el.getBoundingClientRect(), dx = Math.abs(e.clientX - (r.left + r.width / 2)), dy = Math.abs(e.clientY - (r.top + r.height / 2));
    if (dx <= Math.max(22, r.width / 2 + 8) && dy <= Math.max(22, r.height / 2 + 8) && dx + dy < bd) { bd = dx + dy; best = p; }
  }
  return best;
}
cv.addEventListener('pointerup', e => {
  const touch = e.pointerType === 'touch'; ptrs.delete(e.pointerId);
  if (multi || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > (touch ? 10 : 6) || performance.now() - down.t > 500) return;
  if (touch && !T.pick && !profMode) { const p = labelAt(e); if (p) { clearTimeout(clickT); lastTap = null; selectPlace(p, true); return; } }
  const ll = pick(e); if (!ll) return;
  if (T.pick) { tripPickAdd(snapPlace(e) || ll); return; }
  if (profMode) {
    if (!prof.a || prof.b) { clearProfile(); prof.a = ll; setPin(0, ll); }
    else { prof.b = ll; setPin(1, ll); computeProfile(); profMode = false; $('profBtn').setAttribute('aria-pressed', 'false'); stage.classList.remove('pick'); }
    return;
  }
  if (!$('storyBox').hidden) return;
  if (touch) {   // double-tap zooms in; a single tap waits to see whether a second one follows
    const now = performance.now();
    if (lastTap && now - lastTap.t < 300 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) { clearTimeout(clickT); lastTap = null; const c = camState(); flyTo(ll.lat, ll.lon, Math.max(0.3, c.d * 0.45), c.az, c.pitch); return; }
    lastTap = { t: now, x: e.clientX, y: e.clientY };
  }
  clearTimeout(clickT); clickT = setTimeout(() => selectPoint(ll), 260);
});
let clickT; cv.addEventListener('dblclick', () => clearTimeout(clickT));

// ================= mini-map + compass =================
const MB = CTX || OV, mini = $('mini'), MW = 150, MH = Math.round(MW * (MB.north - MB.south) / ((MB.east - MB.west) * COSL));
mini.width = MW * 2; mini.height = MH * 2; mini.style.width = MW + 'px'; mini.style.height = MH + 'px';
const mctx = mini.getContext('2d'), mimg = mctx.createImageData(mini.width, mini.height);
for (let y = 0; y < mini.height; y++) for (let x = 0; x < mini.width; x++) {
  const la = MB.north - y / mini.height * (MB.north - MB.south), lo = MB.west + x / mini.width * (MB.east - MB.west), c = rampJS(elevAt(la, lo)), i = (y * mini.width + x) * 4, f = CTX && !indiaAt(la, lo, true) ? 0.45 : 1;
  mimg.data[i] = c[0] * f + 40 * (1 - f); mimg.data[i + 1] = c[1] * f + 46 * (1 - f); mimg.data[i + 2] = c[2] * f + 50 * (1 - f); mimg.data[i + 3] = 255;
}
const mbase = document.createElement('canvas'); mbase.width = mini.width; mbase.height = mini.height; mbase.getContext('2d').putImageData(mimg, 0, 0);
if (CTX) {   // grey veil over other countries, laid over the imagery
  const sh = document.createElement('canvas'); sh.width = mini.width; sh.height = mini.height; const sx = sh.getContext('2d'), id = sx.createImageData(sh.width, sh.height);
  for (let y = 0; y < sh.height; y++) for (let x = 0; x < sh.width; x++) if (!indiaAt(MB.north - y / sh.height * (MB.north - MB.south), MB.west + x / sh.width * (MB.east - MB.west), true)) { const i = (y * sh.width + x) * 4; id.data[i] = 40; id.data[i + 1] = 46; id.data[i + 2] = 50; id.data[i + 3] = 150; }
  sx.putImageData(id, 0, 0); window._miniShade = sh;
}
miniReady = true; for (const [img, B] of miniQ.splice(0)) miniImage(img, B);
const compassSvg = $('compass').querySelector('svg');
function drawMini() {
  const s = 2, mx = x => (toLon(x) - MB.west) / (MB.east - MB.west) * MW * s, my = z => (MB.north - toLat(z)) / (MB.north - MB.south) * MH * s;
  const t = controls.target, c = camera.position, dist = c.distanceTo(t);
  const dir = new THREE.Vector2(t.x - c.x, t.z - c.z).normalize(), r = Math.max(0.25, Math.min(14, dist * 0.42));
  compassSvg.style.transform = `rotate(${-Math.atan2(dir.x, -dir.y) * 180 / Math.PI}deg)`;
  if (narrow.matches) return;
  mctx.drawImage(mbase, 0, 0);
  mctx.strokeStyle = '#fff'; mctx.lineWidth = 2; mctx.fillStyle = 'rgba(255,255,255,.22)';
  mctx.beginPath(); mctx.rect(mx(t.x - r * 1.2), my(t.z - r), mx(t.x + r * 1.2) - mx(t.x - r * 1.2), my(t.z + r) - my(t.z - r)); mctx.fill(); mctx.stroke();
  mctx.beginPath(); mctx.moveTo(mx(t.x - dir.x * r * 1.6), my(t.z - dir.y * r * 1.6)); mctx.lineTo(mx(t.x), my(t.z)); mctx.stroke();
  mctx.fillStyle = '#e2552d'; mctx.beginPath(); mctx.arc(mx(t.x), my(t.z), 5, 0, 7); mctx.fill(); mctx.stroke();
}
mini.addEventListener('click', e => {
  const r = mini.getBoundingClientRect(), lon = MB.west + (e.clientX - r.left) / r.width * (MB.east - MB.west), lat = MB.north - (e.clientY - r.top) / r.height * (MB.north - MB.south);
  const c = camState(); flyTo(lat, lon, Math.min(c.d, 3), c.az, c.pitch);
});

// ================= story (scroll-driven) =================
const STORY = window.WG_STORY || [];
$('chapters').innerHTML = STORY.map((c, i) => `<section data-i="${i}"><h3>${esc(c.h)}</h3><p>${esc(c.p)}</p></section>`).join('');
$('rail').innerHTML = STORY.map((c, i) => `<button data-i="${i}" aria-label="Chapter ${i + 1}: ${esc(c.h)}"></button>`).join('');
let chap = -1, saved = null, landDim = 1;
function applyChapter(i) {
  if (i === chap || !STORY[i]) return; chap = i; const c = STORY[i];
  document.querySelectorAll('#chapters section').forEach(s => s.classList.toggle('on', +s.dataset.i === i));
  document.querySelectorAll('#rail button').forEach(b => b.setAttribute('aria-current', +b.dataset.i === i));
  $('storyPos').textContent = `Chapter ${i + 1} of ${STORY.length}`;
  setMode(c.mode ?? saved.mode); setGlow(!!c.glow); landDim = c.land === false ? 0 : 1;
  highlight = new Set(c.hl || []);
}
const chapView = c => { if (!narrow.matches) return { lat: c.v[0], lon: c.v[1], d: c.v[2], az: c.v[3], pitch: c.v[4] };
  const a = c.v[3] * Math.PI / 180, k = c.v[2] * 0.07;   // phone: the story panel covers the lower half, so stand back and aim nearer the camera
  return { lat: c.v[0] + k * Math.cos(a), lon: c.v[1] + k * Math.sin(a) / Math.cos(c.v[0] * Math.PI / 180), d: c.v[2] * 1.6, az: c.v[3], pitch: c.v[4] }; };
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
let chapTarget = null;
function goChapter(i) {
  i = Math.max(0, Math.min(STORY.length - 1, i)); chapTarget = i; clearTimeout(goChapter.t); goChapter.t = setTimeout(() => chapTarget = null, 1200);
  const s = $('chapters').children[i]; if (!s) return;
  const box = $('storyBox'); box.scrollTo({ top: s.offsetHeight > box.clientHeight - 60 ? s.offsetTop - 56 : s.offsetTop - box.clientHeight / 2 + s.offsetHeight / 2, behavior: reduced.matches ? 'auto' : 'smooth' });
}
function startStory() {
  closeCard(); clearProfile(); if (narrow.matches) sheet.hide();
  saved = { mode: S.mode, sea: S.sea }; chap = -1;
  $('storyBox').hidden = false; $('rail').hidden = narrow.matches; $('storyBtn').textContent = 'Close';
  $('rail').style.left = ($('storyBox').offsetLeft + $('storyBox').offsetWidth + 10) + 'px';
  $('storyBox').scrollTop = 0; storyScroll();
  try { history.replaceState(null, '', '#story'); } catch (e) { } $('storyBox').focus?.();
}
function endStory() {
  if ($('storyBox').hidden) return;
  $('storyBox').hidden = true; $('rail').hidden = true; if (narrow.matches) sheet.snap(0); $('storyBtn').textContent = 'Story';
  highlight = new Set(); setGlow(false); goal = null; storyFollow = false; if (saved) { setMode(saved.mode); setSea(saved.sea); }
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
}
let storyRaf = 0;
$('storyBox').addEventListener('scroll', () => { cancelAnimationFrame(storyRaf); storyRaf = requestAnimationFrame(storyScroll); }, { passive: true });
// The Story button plays the origin film (origin/index.html) over the map; the film can hand over to the guided flight.
function closeFilm(tour) { const v = $('film'); if (v && !v.hidden) { v.hidden = true; try { v.lastChild.contentWindow.postMessage({ wgFilm: 'pause' }, '*'); } catch (e) { } } if (tour) startStory(); else invalidate(400); }
function openFilm() {   // the film page loads once and is kept, so opening it again is instant
  closeCard(); let v = $('film');
  if (!v && window.WG_OFFLINE && WG_OFFLINE()) {   // the film is not kept on the device (sw.js explains why): say so, and do not open a frame that cannot load
    const o = document.createElement('div'); o.setAttribute('data-noml', ''); o.setAttribute('role', 'dialog'); o.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:#05080f;color:#cfd8e3;font:500 15px/1.5 var(--fb,sans-serif);text-align:center';
    o.innerHTML = '<p style="max-width:24em;margin:0;padding:0 24px">' + (window.WG_ML_ON ? 'ചിത്രം കാണാൻ കണക്ഷൻ വേണം. ഭൂപടവും മുമ്പ് തുറന്ന സ്ഥലങ്ങളും തുടർന്നും പ്രവർത്തിക്കും.' : 'The film needs a connection. The map and the places you have already opened still work.') + '</p><button type="button" aria-label="' + (window.WG_ML_ON ? 'അടയ്ക്കുക' : 'Close') + '" style="position:absolute;left:50%;top:calc(8px + env(safe-area-inset-top));transform:translateX(-50%);width:44px;height:44px;border:0;border-radius:50%;background:rgba(207,216,227,.14);color:#cfd8e3;font:400 26px/1 sans-serif;cursor:pointer">\u00d7</button>';
    o.onclick = () => { o.remove(); invalidate(400); }; document.body.appendChild(o); o.lastChild.focus(); return; }
  if (v) { v.hidden = false; try { v.lastChild.contentWindow.postMessage({ wgFilm: 'restart' }, '*'); v.lastChild.focus(); } catch (e) { } return; }
  v = document.createElement('div'); v.id = 'film'; v.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#05080f';
  v.innerHTML = '<p style="position:absolute;inset:0;margin:auto;height:1.4em;text-align:center;color:#9aa7b4;font:500 14px var(--fb,sans-serif)">Loading the film\u2026</p>';
  const f = document.createElement('iframe'); f.src = 'origin/index.html' + (window.WG_ML_ON ? '?lang=ml' : ''); f.title = 'How the Western Ghats were made'; f.setAttribute('sandbox', 'allow-scripts'); f.allow = 'autoplay'; f.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0';
  const x = document.createElement('button'); x.type = 'button'; x.textContent = '\u00d7'; x.setAttribute('aria-label', window.WG_ML_ON ? '\u0d05\u0d1f\u0d2f\u0d4d\u0d15\u0d4d\u0d15\u0d41\u0d15' : 'Close the film'); x.style.cssText = 'position:absolute;z-index:2;left:50%;top:calc(8px + env(safe-area-inset-top));transform:translateX(-50%);width:44px;height:44px;border:0;border-radius:50%;background:rgba(5,8,15,.55);color:#cfd8e3;font:400 26px/1 sans-serif;cursor:pointer'; x.onclick = () => closeFilm(false); v.appendChild(x);
  v.appendChild(f); document.body.appendChild(v); f.onload = () => { try { f.focus(); } catch (e) { } };
}
addEventListener('message', e => { const v = $('film'); if (!v || e.source !== v.lastChild.contentWindow || !e.data || !e.data.wgFilm) return; closeFilm(e.data.wgFilm === 'tour'); });
$('storyBtn').onclick = () => $('storyBox').hidden ? openFilm() : endStory();
if (!STORY.length) $('storyBtn').hidden = true;   // story data failed to load
$('storyEnd').onclick = () => { endStory(); flyTo(...homeView()); };
$('rail').onclick = e => { const b = e.target.closest('button'); if (b) goChapter(+b.dataset.i); };
addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input')) { if (e.key === 'Escape' && e.target.id === 'q') { if (e.target.value) { e.target.value = ''; renderList(); } else { e.target.blur(); closeCard(); } } return; }
  if (!$('storyBox').hidden && ['ArrowDown', 'PageDown', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); goChapter((chapTarget ?? chap) + (e.key.endsWith('Down') ? 1 : -1)); }
  else if (e.key === 'Escape') { if ($('film') && !$('film').hidden) closeFilm(false); else if ($('tips')) $('tips').querySelector('button').click(); else if (!$('phView').hidden) { $('phView').hidden = true; $('phView').querySelector('img').src = ''; } else if (!$('storyBox').hidden) endStory(); else closeCard(); }
  else if ($('storyBox').hidden && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target.closest && (e.target.closest('[role=tab]') || e.target.closest('button,a') && e.key === ' '))) { if (nudge(e)) e.preventDefault(); }
});

// ================= side panel =================
let panelAuto = false;
function setPanel(open, auto) {
  document.body.classList.toggle('pc', !open); panelAuto = !open && !!auto;
  const b = $('panelBtn'); b.setAttribute('aria-expanded', open); b.title = open ? 'Hide the panel' : 'Show the panel'; invalidate(600);
}
$('panelBtn').onclick = () => setPanel(document.body.classList.contains('pc'));
const tight = () => !narrow.matches && innerWidth < 1240;   // no room for the card and the panel side by side
document.querySelector('.tabs').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; e.currentTarget.style.setProperty('--ti', [...e.currentTarget.children].indexOf(b));
  document.querySelectorAll('.tabs button').forEach(x => { x.setAttribute('aria-selected', x === b); x.tabIndex = x === b ? 0 : -1; });
  document.querySelectorAll('.pane').forEach(p => p.hidden = p.id !== b.dataset.t);
  if (b.dataset.t === 'pTools') drawChart();
};
document.querySelector('.tabs').addEventListener('keydown', e => {   // arrow keys move between tabs
  const bs = [...document.querySelectorAll('.tabs button')], i = bs.indexOf(document.activeElement); if (i < 0) return;
  const j = e.key === 'ArrowRight' ? (i + 1) % bs.length : e.key === 'ArrowLeft' ? (i + bs.length - 1) % bs.length : e.key === 'Home' ? 0 : e.key === 'End' ? bs.length - 1 : -1;
  if (j < 0) return; e.preventDefault(); bs[j].focus(); bs[j].click();
});
const LO = ['peak', 'hill', 'falls', 'ghat', 'pass', 'heritage', 'dam', 'spot', 'river', 'region', 'city'], openCats = new Set();
// ---- spelling slips in the search box. Used only when nothing matches as typed, and only for four letters or more, so short queries stay exact.
const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().replace(/(.)\1+/g, '$1');   // case, accents, punctuation and doubled letters do not count
function editDist(a, b, max) {   // edits to turn a into b (a swap of neighbours counts once); gives up past max
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2 = null, p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const c = [i]; let lo = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (p2 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      c[j] = v; if (v < lo) lo = v;
    }
    if (lo > max) return max + 1; p2 = p; p = c;
  }
  return p[b.length];
}
let foldCache = null;
function looseMatches(q) {
  const fq = fold(q); if (q.trim().length < 4 || fq.length < 3) return [];
  const max = fq.length < 6 ? 1 : 2, out = [];
  if (!foldCache) foldCache = PLACES.map(p => { const W = new Set(); for (const s of [p.n, p.alt || '', ...(NATIVE[p.n] || []).map(x => x[0])]) { const f = fold(s); if (!f) continue; W.add(f); f.split(' ').forEach(w => w.length > 2 && W.add(w)); } return [...W]; });
  PLACES.forEach((p, i) => { let best = 9; for (const w of foldCache[i]) { best = Math.min(best, editDist(fq, w, max)); if (w.length > fq.length + 1) best = Math.min(best, editDist(fq, w.slice(0, fq.length), max) + 0.5); }   // a slip in the first part of a longer name
    if (best <= max) out.push([p, i, best]); });
  return out.sort((a, b) => a[2] - b[2] || LO.indexOf(a[0].t) - LO.indexOf(b[0].t)).slice(0, 8);
}
function renderList() {
  const q = $('q').value.trim().toLowerCase(), L = $('list');
  const dot = p => CAT[p.t].c === '#ffffff' ? 'var(--mute)' : CAT[p.t].c;
  const st1 = p => (p.s || '').split(',')[0].replace(/\s*\(.*/, '');
  const row = ([p, i], withDot) => `<button class="pl" data-i="${i}"${withDot ? ` style="--c:${dot(p)}"` : ''}>${withDot ? '<i></i>' : ''}<b>${esc(p.n)}</b>${p.h ? `<span class="m">${esc(p.h)}</span>` : `<span>${esc(withDot && p.t === 'spot' ? TCAT[p.cat] || st1(p) : st1(p))}</span>`}</button>`;
  const all = PLACES.map((p, i) => [p, i]);
  L.classList.toggle('flat', !!q); $('listHead').textContent = q ? 'Matches' : `Places · ${PLACES.length}`;
  if (q) {
    const items = all.filter(([p]) => p.n.toLowerCase().includes(q) || (p.alt || '').toLowerCase().includes(q) || (p.s || '').toLowerCase().includes(q) || (NATIVE[p.n] || []).some(x => x[0].includes(q)) || (p.t === 'region' && FACTS[p.n] && (FACTS[p.n].states || '').toLowerCase().includes(q)));
    const byName = p => p.n.toLowerCase().startsWith(q) ? 0 : p.n.toLowerCase().includes(q) || (p.alt || '').toLowerCase().includes(q) ? 1 : 2;   // name matches before state matches
    items.sort((a, b) => byName(a[0]) - byName(b[0]) || LO.indexOf(a[0].t) - LO.indexOf(b[0].t));
    if (!items.length) { const loose = looseMatches(q); if (loose.length) { $('listHead').textContent = 'Did you mean'; L.innerHTML = loose.map(x => row(x, true)).join(''); return; } }   // nothing contains the text as typed: offer names that are a slip or two away
    L.innerHTML = items.map(x => row(x, true)).join('') || '<p class="note">No places match.</p>'; return;
  }
  L.innerHTML = LO.map(k => { const its = all.filter(([p]) => p.t === k), on = S.cats.has(k), open = openCats.has(k); if (!its.length) return '';
    return `<div class="grp${on ? '' : ' off'}" style="--c:${CAT[k].c === '#ffffff' ? 'var(--mute)' : CAT[k].c}"><button class="gv" data-k="${k}" aria-pressed="${on}" title="${on ? 'Hide' : 'Show'} ${CAT[k].n.toLowerCase()} on the map" aria-label="Show ${CAT[k].n.toLowerCase()} on the map"><i></i></button><button class="gh" data-k="${k}" aria-expanded="${open}">${CAT[k].n}<span>${its.length}</span></button></div>${open ? `<div class="gl">${its.map(x => row(x, false)).join('')}</div>` : ''}`; }).join('');
}
$('list').addEventListener('click', e => {
  const v = e.target.closest('.gv'), g = e.target.closest('.gh');
  if (v) { const k = v.dataset.k; S.cats.has(k) ? S.cats.delete(k) : S.cats.add(k); renderList(); invalidate(); }
  else if (g) { const k = g.dataset.k; openCats.has(k) ? openCats.delete(k) : openCats.add(k); renderList(); if (narrow.matches && sheet.cur < 2) sheet.snap(2); }
});
$('q').addEventListener('input', renderList);
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { const b = $('list').querySelector('.pl'); if (b) { e.preventDefault(); b.click(); } } });   // prevented, or the same key press would go on to press the card's close button, which now has the focus
$('list').addEventListener('click', e => { const b = e.target.closest('.pl'); if (!b) return; const from = document.activeElement; selectPlace(PLACES[+b.dataset.i], true);
  cardReturn = from && from !== document.body ? from : null; $('cardX').focus({ preventScroll: true }); });   // the keyboard goes into the card just opened, and back here when it closes

const legends = [
  () => `<div class="ramp" style="background:${cssRamp(RAMP, 2400)}"></div><div class="ticks"><span>0</span><span>600</span><span>1,200</span><span>1,800</span><span>2,400 m+</span></div>`,
  () => `<div class="ramp" style="background:${cssRamp(SLOPE, 35)}"></div><div class="ticks"><span>Flat</span><span>10°</span><span>20°</span><span>35°+</span></div>`,
  () => `<p class="note">Shading only, lit by the sun sliders below. Turn the sun low to bring out small ridges.</p>`,
  () => `<div class="ramp" style="background:${cssRamp(RAMP, 2400)}"></div><div class="ticks"><span>0</span><span>600</span><span>1,200</span><span>1,800</span><span>2,400 m</span></div><p class="note">Thin lines every 100 m, bold every 500 m.</p>`,
  () => `<p class="note">Cloud-free Sentinel-2 mosaic, true colour, draped on the terrain. Sharper imagery (~170 m) streams in as you zoom. Note the green, forested windward slopes against the drier plateau in their rain shadow.</p>`
];
function setMode(m) { S.mode = m; U.uMode.value = m === 4 && satWait ? 0 : m; document.body.classList.remove('m0', 'm1', 'm2', 'm3', 'm4'); document.body.classList.add('m' + m); $('attrib').hidden = m !== 4; document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.m === m)); $('legend').innerHTML = '<h2>Legend</h2>' + legends[m](); }
function setSea(v) { clearTimeout(seaRefresh); seaRefresh = setTimeout(() => { if (lastCard && cardOpen()) { const sc = $('card').scrollTop; openCard(lastCard, true); $('card').scrollTop = sc; } }, 250); S.sea = v; $('sea').value = v; U.uSea.value = seaEff(); $('seaOut').textContent = v + ' m'; invalidate(); if (prof.pts.length) drawChart(); }
$('modes').onclick = e => { const b = e.target.closest('button'); if (b) setMode(+b.dataset.m); };
// A real west-east section across south India, coloured by landform: what "plateau" means.
function plateauSvg(w, full) {
  const lat = 12.95, a = 74.3, b = 80.5, n = 150, h = full ? 104 : 84, top = 18, bot = h - (full ? 20 : 16);
  const pts = Array.from({ length: n + 1 }, (_, i) => { const lon = a + (b - a) * i / n; return [lon, elevAt(lat, lon), landAt(lat, lon)]; });
  const X = lon => (lon - a) / (b - a) * w, Y = e => bot - Math.max(0, e) / 1900 * (bot - top), sea = Y(0);
  let out = `<rect x="0" y="${sea}" width="${w}" height="${h - sea}" fill="#2f6f9a"/>`;
  for (let i = 0; i < n; i++) {
    const [l0, e0, k0] = pts[i], [l1, e1] = pts[i + 1]; if (e0 <= 3 && e1 <= 3) continue;
    const c = k0 ? landRgb(k0) : '#9a8a70';
    out += `<path d="M${X(l0).toFixed(1)} ${sea}L${X(l0).toFixed(1)} ${Y(e0).toFixed(1)}L${X(l1).toFixed(1)} ${Y(e1).toFixed(1)}L${X(l1).toFixed(1)} ${sea}Z" fill="${c}" stroke="${c}" stroke-width=".6"/>`;
  }
  out += `<path d="${pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('')}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="1"/>`;
  const t = (x, y, s, anchor = 'middle') => `<text x="${x}" y="${y}" text-anchor="${anchor}">${s}</text>`;
  const plat = pts.filter(p => p[2] === 7 || p[2] === 2), mid = plat[Math.floor(plat.length / 2)], px = mid ? X(mid[0]) : w * 0.5, py = mid ? Y(mid[1]) : top;
  out += t(X(75.55), 12, 'Ghats') + t(px, py - 6, 'Plateau') + (full ? t(X(78.9), 12, 'E. Ghats') + t(4, h - 4, 'Arabian Sea', 'start') + t(w - 4, h - 4, 'Bay of Bengal', 'end') : '');
  return `<svg class="psvg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Cross-section across south India at 13 degrees north: the Western Ghats rise steeply from the Arabian Sea to a high, flat plateau, which falls gently to the Eastern Ghats and the Bay of Bengal">${out}</svg>`;
}
const landRow = (k, full) => { const l = LAND[k]; return `<button data-k="${k}"${l.sub ? ' class="sub"' : ''}><i style="background:${landRgb(k)}"></i><span><b>${l.n}</b>${full ? `<small>${l.g === 'p' && l.rng ? `Mostly ${rngTxt(k)} up. ` : ''}${esc(l.one)}</small>` : ''}</span></button>`; };
const landKeyHtml = full => GROUPS.map(([g, name, sub, ks]) => `<h5>${name}${sub ? ` <span>${sub}</span>` : ''}</h5>` + ks.filter(k => LAND[k]).map(k => landRow(k, full)).join('')).join('');
$('landKey').innerHTML = `<button class="khead" aria-expanded="true">Landforms<span aria-hidden="true">▾</span></button><div class="kbody">${plateauSvg(184, false)}<p class="pcap">A plateau is high, flat land raised above its surroundings. Section across south India, height exaggerated.</p>${landKeyHtml(false)}</div>`;
let keyManual = false;
const setKeyMin = m => { $('landKey').classList.toggle('min', m); $('landKey').querySelector('.khead').setAttribute('aria-expanded', !m); };
$('landKey').querySelector('.khead').onclick = () => { keyManual = true; setKeyMin(!$('landKey').classList.contains('min')); };
$('landLegend').innerHTML = '<h2>Landforms</h2>' + plateauSvg(286, true) + '<p class="note">A plateau is high, mostly flat land raised above its surroundings, usually with a steep edge on at least one side. This is a real section across south India at 13° N, with the height exaggerated about 60 times.</p>' + landKeyHtml(true) + '<p class="note">Worked out from the terrain (crest line, height, distance from the coast) with hand-drawn outlines for the smaller plateaus and broken ranges. Boundaries are approximate, and plateau heights are typical published ranges (or, where none is given, the middle 80% of each area on this terrain model).</p>';
let keyHover = 0;
document.querySelectorAll('.landkey').forEach(el => {
  el.addEventListener('pointerover', e => { const b = e.target.closest('button'); keyHover = b ? +b.dataset.k : 0; });
  el.addEventListener('pointerleave', () => keyHover = 0);
  el.addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (!b || !LAND[+b.dataset.k]) return; const p = PLACES.find(q => q.n === LAND[+b.dataset.k].places[0]); if (p) { if (!S.land) $('oLand').click(); selectPlace(p, true); } });
});
const tog = (id, key, fn) => $(id).onclick = () => { S[key] = !S[key]; $(id).setAttribute('aria-pressed', S[key]); fn && fn(); };
tog('oRivers', 'rivers', buildOverlays); tog('oStates', 'states', buildOverlays); tog('oLabels', 'labels'); $('oLabels').addEventListener('click', () => setTimeout(() => { $('oRegions').disabled = !S.labels; }, 0)); tog('oRegions', 'regions'); tog('oLand', 'land'); tog('oCurve', 'curve'); tog('oHaze', 'haze', setHaze);

function autoExag(d) { return Math.min(18, Math.max(3.5, 3.5 + 14.5 * Math.log(Math.max(1, d)) / Math.log(14))); }
function hcFor(ex) { return 1 - 0.65 * Math.min(1, Math.max(0, (ex - 3) / 6)); }
function setExag(v) {
  if (Math.abs(v - S.exag) / S.exag < 0.004) return;
  const old = S.exag, oldK = hcK; S.exag = v; U.uS.value = M2U * v; hcK = U.uHc.value = hcFor(v);
  $('exagOut').textContent = (S.autoEx ? 'auto ' : '') + v.toFixed(v < 10 ? 1 : 0) + '×';
  if (!anim && !goal) {
    const m = zoomLn !== null && zoomAnchor && zoomAnchor.m !== null ? Math.max(zoomAnchor.m, seaEff()) : (() => { const c = controls.target.y / (M2U * old); return c < 2500 || oldK === 0 ? c : 2500 + (c - 2500) / oldK; })();
    const k1 = hcK; hcK = oldK; const y0 = comp(m) * M2U * old; hcK = k1; const dy = comp(m) * M2U * v - y0; controls.target.y += dy; camera.position.y += dy;
  }
  invalidate();
}
$('exag').oninput = () => { S.autoEx = false; $('autoEx').setAttribute('aria-pressed', 'false'); setExag(+$('exag').value); };
$('autoEx').onclick = () => { S.autoEx = !S.autoEx; $('autoEx').setAttribute('aria-pressed', S.autoEx); S.exag += 0.01; $('exagOut').textContent = (S.autoEx ? 'auto ' : '') + S.exag.toFixed(1) + '×'; };
$('sea').oninput = () => setSea(+$('sea').value);
$('sunAz').oninput = setSun; $('sunAlt').oninput = setSun;
$('spin').onclick = () => { controls.autoRotate = !controls.autoRotate; $('spin').setAttribute('aria-pressed', controls.autoRotate); };
$('reset').onclick = () => { closeCard(); flyTo(...homeView()); };
$('indiaView').onclick = () => { closeCard(); if (!narrow.matches) { keyManual = true; setKeyMin(true); } const v = INDIA.slice(); if (narrow.matches) { v[1] = 81; v[2] *= Math.max(1, 1.25 * innerHeight / innerWidth * 0.75); } flyTo(...v); };

// ================= phone bottom sheets =================
// Detents are visible heights, most collapsed first. A drag follows the finger, a release springs to the
// detent nearest where the flick would carry it, and a fast flick always moves at least one detent.
let sheetVis = 0;
function makeSheet(el, o) {
  let y = 1e4, raf = 0, cur = -1, drag = null;
  const H = () => el.offsetHeight, det = () => o.detents.map(f => Math.max(0, H() - f(innerHeight, el)));
  const set = ny => { y = ny; el.style.transform = `translate3d(0,${y}px,0)`; o.onMove && o.onMove(Math.max(0, H() - y)); };
  function spring(to, v0, done) {   // damped spring: stiffness 520, damping ratio 0.86, starts at the finger's speed
    cancelAnimationFrame(raf);
    if (reduced.matches) { set(to); return done && done(); }
    let v = v0 || 0, last = 0; const k = 520, c = 2 * Math.sqrt(k) * 0.86;
    const step = now => {
      const dt = last ? Math.max(0, Math.min(0.032, (now - last) / 1000)) : 0; last = now;   // the first frame only starts the clock; a frame stamped earlier than the last one (a long task ran in between) must not run the spring backwards
      v += (-k * (y - to) - c * v) * dt; set(y + v * dt);
      if (Math.abs(y - to) < 0.5 && Math.abs(v) < 20) { set(to); return done && done(); }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  function snap(i, v0, done) {
    if (i < 0) { cur = -1; el.dataset.detent = 'hidden'; return spring(H() + 30, v0, done); }
    const d = det(); cur = Math.max(0, Math.min(d.length - 1, i)); el.dataset.detent = o.names[cur];
    if (y > H()) set(H());   // first show: slide up from just below the screen
    spring(d[cur], v0);
  }
  function release(v) {   // v in px/s, positive = down
    const d = det(), proj = y + v * 0.2;
    if (o.onDismiss && v > -100 && (y > d[0] + 40 || (cur === 0 && proj > d[0] + 70))) return spring(H() + 30, v, () => { cur = -1; o.onDismiss(); });
    let i = d.reduce((b, t, j) => Math.abs(t - proj) < Math.abs(d[b] - proj) ? j : b, 0);
    if (Math.abs(v) > 900 && i === cur) i = cur + (v < 0 ? 1 : -1);
    snap(i, v);
  }
  el.addEventListener('touchstart', e => {
    drag = null; if (!narrow.matches || cur < 0 || e.touches.length > 1 || e.target.closest('input[type=range]')) return;
    cancelAnimationFrame(raf); const t = e.touches[0];
    drag = { y0: t.clientY, sy: y, on: null, h: [[t.clientY, e.timeStamp]] };
  }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (!drag || drag.on === false) return; const t = e.touches[0], dy = t.clientY - drag.y0;
    if (drag.on === null) {   // decide on the first move, while the browser still lets us cancel the scroll
      if (!dy) return; const s = o.scroller(), full = cur === o.detents.length - 1;
      drag.on = !!e.target.closest(o.handle) || !full || !s || !s.contains(e.target) || (dy > 0 && s.scrollTop <= 0);
      if (!drag.on) return;
    }
    e.preventDefault();
    const d = det(); let ny = drag.sy + dy;
    if (ny < d.at(-1)) ny = d.at(-1) - Math.sqrt(d.at(-1) - ny) * 3;   // rubber band past the top...
    if (!o.onDismiss && ny > d[0]) ny = d[0] + Math.sqrt(ny - d[0]) * 3;   // ...and below the peek
    set(ny); drag.h.push([t.clientY, e.timeStamp]); if (drag.h.length > 5) drag.h.shift();
  }, { passive: false });
  const end = () => {
    if (!drag) return; const g = drag; drag = null;
    if (!g.on) { if (cur >= 0 && Math.abs(y - det()[cur]) > 1) snap(cur); return; }
    const a = g.h[0], b = g.h.at(-1); release(b[1] > a[1] ? (b[0] - a[0]) / (b[1] - a[1]) * 1000 : 0);
  };
  el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
  addEventListener('resize', () => { if (cur >= 0) set(det()[cur]); });
  return { snap, get cur() { return cur; }, hide: done => snap(-1, 0, done), reset: () => { cancelAnimationFrame(raf); cur = -1; y = 1e4; el.style.transform = ''; } };
}
const sheetEl = $('sheet'), grab = document.createElement('button');
grab.className = 'grab'; grab.innerHTML = '<i></i>'; grab.setAttribute('aria-label', 'Resize the panel'); sheetEl.prepend(grab);
const RIDERS = ['attrib', 'tripToast', 'pickDone', 'prof', 'read'].map($);   // these sit on top of whichever sheet is up
function setVis(v) { sheetVis = v; const px = Math.min(v, innerHeight * 0.55) + 'px'; RIDERS.forEach(e => e.style.setProperty('--sheet-vis', px)); panelT = 0; invalidate(); }
const PEEK = (h, el) => 180 + (parseFloat(getComputedStyle(el).paddingBottom) || 0);   // grabber, tabs, the search box and the row of section links under it
const sheet = makeSheet(sheetEl, { names: ['peek', 'half', 'full'], detents: [PEEK, h => h * 0.5, h => h], handle: '.grab,.tabs',
  scroller: () => sheetEl.querySelector('.pane:not([hidden])'), onMove: v => { if (!cardOpen()) setVis(v); } });
const cardSheet = makeSheet($('card'), { names: ['peek', 'half', 'full'], detents: [() => 200, h => h * 0.5, h => h], handle: '.top',
  scroller: () => $('card'), onDismiss: closeCard, onMove: v => { if (cardOpen()) setVis(v); } });
grab.onclick = () => sheet.snap((sheet.cur + 1) % 3);
document.querySelector('.tabs').addEventListener('click', () => { if (narrow.matches && sheet.cur === 0) sheet.snap(1); });
for (const id of ['q', 'tq']) $(id).addEventListener('focus', () => { if (narrow.matches) sheet.snap(2); });
if (narrow.matches) sheet.snap(0);
narrow.addEventListener('change', () => {
  if (narrow.matches) { if (cardOpen()) { sheet.hide(); cardSheet.snap(1); } else sheet.snap(0); }
  else { sheet.reset(); cardSheet.reset(); setVis(0); }
});

// ================= loop =================
// keep the focus point in the part of the map that panels do not cover
const off = { x: 0, y: 0 };
function updateOffset(dt = 0.016) {
  const w = stage.clientWidth, h = stage.clientHeight, st = !$('storyBox').hidden, cd = cardOpen();
  let tx = 0, ty = 0;
  if (narrow.matches) { ty = Math.min(h * 0.55, st ? $('storyBox').offsetHeight + 8 : sheetVis) / 2; }
  else { const el = st ? $('storyBox') : cd ? $('card') : null; if (el) tx = -(el.offsetWidth + 12) / 2; if (!document.body.classList.contains('pc')) tx += 186; }
  const k = reduced.matches ? 1 : 1 - Math.exp(-7.7 * dt);
  off.x += (tx - off.x) * k; off.y += (ty - off.y) * k; if (Math.abs(tx - off.x) < 0.05) off.x = tx; if (Math.abs(ty - off.y) < 0.05) off.y = ty;
  if (Math.abs(off.x) < 0.5 && Math.abs(off.y) < 0.5 && !tx && !ty) { if (camera.view && camera.view.enabled) camera.clearViewOffset(); return; }
  camera.setViewOffset(w, h, off.x, off.y, w, h);
}
let measT;
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); drawChart(); clearTimeout(measT); measT = setTimeout(measureLabels, 60); invalidate();
  if (!$('storyBox').hidden) $('rail').style.left = ($('storyBox').offsetLeft + $('storyBox').offsetWidth + 10) + 'px';
}
const ro = new ResizeObserver(resize); ro.observe(stage); document.fonts.ready.then(measureLabels);
const themeObs = new MutationObserver(setHaze); themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', setHaze);
let lastChunk = 0;
let lastT = 0, hzPct = -1, regA = 1;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0.001, (now - (lastT || now - 16)) / 1000)); lastT = now;
  { const want = inBox(toLat(controls.target.z), toLon(controls.target.x)) ? (S.mode === 4 ? 0.3 : 0.16) : 1.2, mind = controls.minDistance; controls.minDistance = mind + (want - mind) * (1 - Math.exp(-2.5 * dt)); }
  if (anim) {
    const k = Math.min(1, (now - anim.t0) / anim.dur), e = k * k * (3 - 2 * k) + anim.m0 * k * (1 - k) * (1 - k);
    applyView(lerpView(anim.from, anim.to, e, true));
    if (k >= 1) anim = null;
  } else if (goal) approachGoal(dt);
  applyZoom(dt);
  updateOffset(dt);
  controls.dampingFactor = 1 - Math.pow(1 - DAMP60, dt * 60); controls.update();   // the same glide at 30, 60 or 120 frames a second
  followGround(dt);
  { // never let the camera dip into the terrain
    const cl = toLat(camera.position.z), cn = toLon(camera.position.x);
    const dd = camera.position.distanceTo(controls.target), clear = Math.max(0.012, 0.035 * dd);
    if (inWorld(cl, cn)) { const gy = yAt(cl, cn) - dropAt(camera.position.x, camera.position.z) + clear; if (camera.position.y < gy) { const up = gy - camera.position.y; camera.position.y += up; controls.target.y += up; } }
  }
  { const v = getView(); if (prevView) viewVel = { lat: (v.lat - prevView.lat) / dt, lon: (v.lon - prevView.lon) / dt, ld: Math.log(v.d / prevView.d) / dt, az: angDiff(prevView.az, v.az) / dt, pitch: (v.pitch - prevView.pitch) / dt }; prevView = v; }
  const dist = camera.position.distanceTo(controls.target);
  if (S.land && $('storyBox').hidden) landDim = 1;
  regA += ((S.land ? landDim * (S.mode === 4 ? 1 : 0.55) : 0) - regA) * (1 - Math.exp(-4 * dt));
  U.uRegA.value = regA * (Math.min(1, Math.max(0.3, 0.3 + 0.7 * Math.log(dist / 1.2) / Math.log(5))));
  { const hi = new Set(); if (keyHover) hi.add(keyHover); if (selected && placeLand[selected.n]) hi.add(placeLand[selected.n]); if (cardLand && !keyHover) hi.add(cardLand); highlight.forEach(n => placeLand[n] && hi.add(placeLand[n])); setPalette(hi); }
  { const cb = !narrow.matches || (!cardOpen() && $('storyBox').hidden); if ($('camBtns').hidden === cb) $('camBtns').hidden = !cb; }
  { const show = S.land && !narrow.matches && !cardOpen() && $('storyBox').hidden && $('prof').hidden; if ($('landKey').hidden === show) $('landKey').hidden = !show;
    if (!keyManual) { const m = dist < 2.6; if (m !== $('landKey').classList.contains('min')) setKeyMin(m); } }
  { // high, rugged ground nearby gets less stretch, so the Himalaya stay mountains and not needles
    const t = controls.target, la = toLat(t.z), lo = toLon(t.x), r = Math.min(3, 0.15 + dist * 0.12);
    let em = 0; for (const [a, c] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) em = Math.max(em, elevAt(la + a, lo + c / COSL));
    const want = 1 / (1 + Math.max(0, em - 1500) / 3000); reliefK += (want - reliefK) * (1 - Math.exp(-2 * dt)); }
  if (S.autoEx) { const ae = Math.max(2, autoExag(dist) * reliefK); setExag(ae); $('exag').value = ae; }
  U.uCC.value.set(controls.target.x, controls.target.z); U.uCurve.value = S.curve ? 1 : 0;
  { // fog becomes the atmosphere at the horizon; the sky gradient follows the horizon line
    const hgt = Math.max(0.05, camera.position.y), hor = S.curve ? Math.sqrt(2 * R_E * hgt + hgt * hgt) : dist * 4.2 + 6;
    scene.fog.near = S.haze ? Math.max(dist * 1.1, hor * 0.42) : 1e4; scene.fog.far = S.haze ? Math.max(scene.fog.near + Math.max(6, hor * 0.5), hor * 1.04) : 2e4;
    if (S.curve) {
      const f = new THREE.Vector3(controls.target.x - camera.position.x, 0, controls.target.z - camera.position.z).normalize();
      const hp = camera.position.clone().addScaledVector(f, hor); hp.y = 0; hp.y -= dropAt(hp.x, hp.z); hp.project(camera);
      const pct = Math.round(Math.min(98, Math.max(2, (1 - hp.y) / 2 * 100)));
      if (pct !== hzPct) { hzPct = pct; stage.style.setProperty('--hz', pct + '%'); }
    }
  }
  if (hoverQ) { const ll = pick(hoverQ); hoverQ = null; if (ll) showRead(ll.lat, ll.lon); else $('read').hidden = true; }
  if (now - lastChunk > 400) { lastChunk = now; manageChunks(); }
  // draw only when something changed (twice a second otherwise), so a still map leaves the laptop cool and the next gesture has the whole machine
  const pj = camera.projectionMatrix.elements, moved = camera.position.distanceTo(drawn.p) > 1e-6 * dist || Math.abs(camera.quaternion.dot(drawn.q)) < 1 - 1e-12 || Math.abs(regA - drawn.r) > 1e-3 || pj[0] !== drawn.a || pj[8] !== drawn.b || pj[9] !== drawn.c;
  if (moved || anim || goal || zoomLn !== null || now < dirtyUntil || now - drawn.t > 500) {
    if (moved) pace(now - drawn.t);
    drawn.p.copy(camera.position); drawn.q.copy(camera.quaternion); drawn.r = regA; drawn.a = pj[0]; drawn.b = pj[8]; drawn.c = pj[9]; drawn.t = now;
    renderer.render(scene, camera); placeLabels(); drawMini();
  }
  if (tileQ.length && !dragging && !anim && zoomLn === null && !(goal && !storyFollow) && now - lastWheel > 250) buildTile(...tileQ.shift());
}
const drawn = { p: new THREE.Vector3(1e9, 0, 0), q: new THREE.Quaternion(), r: -1, a: 0, b: 0, c: 0, t: 0 };
let slow = 0;
function pace(ms) {   // a graphics chip that cannot keep up at full sharpness gets a slightly softer, smoother picture
  if (ms > 200) return; slow = ms > 24 ? slow + 1 : Math.max(0, slow - 2);
  const r = renderer.getPixelRatio(); if (slow > 40 && r > 1) { slow = 0; renderer.setPixelRatio(Math.max(1, r * 0.8)); resize(); }
}
// ================= trip planner =================
const TCAT = { beach: 'Beach', hillstation: 'Hill station', waterfall: 'Waterfall', lake: 'Lake, dam or backwater', wildlife: 'Wildlife park', temple: 'Temple or shrine', fort: 'Fort or palace', heritage: 'Heritage site', viewpoint: 'Viewpoint or ghat road', nature: 'Nature spot' };
const TCOL = [0xff5d8f, 0xffb347, 0x4fc3f7, 0x9be07a, 0xd59cff, 0xffe066, 0xff8a65, 0x4dd0e1];
const hex6 = c => '#' + c.toString(16).padStart(6, '0');
const OSRM = 'https://router.project-osrm.org';
const T = { pts: [], round: false, maxKm: 200, veh: 'm', res: null, day: -1, pick: false, cat: '' };
let tripMeshes = [], tripPins = [], tripW = 0, tripTimer = 0, tripReq = 0;
const tripCache = {};
const tripName = p => p.n || fmtLL(p.lat, p.lon);
const tripKey = p => p.n ? slug(p.n) : '@' + p.lat.toFixed(4) + ',' + p.lon.toFixed(4);
const tripSame = (a, b) => a.n || b.n ? a.n === b.n : Math.abs(a.lat - b.lat) < 1e-4 && Math.abs(a.lon - b.lon) < 1e-4;
const tripHas = p => T.pts.some(q => tripSame(q, p));
const tripSeq = () => T.round && T.pts.length > 1 ? [...T.pts, T.pts[0]] : T.pts;
const tripFac = () => T.veh === 'm' ? 1.5 : 1.4;   // routing times assume clear roads; Indian roads, towns and ghats run slower, plus short breaks
const fmtH = h => h < 0.75 ? Math.max(5, Math.round(h * 12) * 5) + ' min' : (Math.round(h * 2) / 2).toLocaleString() + ' h';
const fmtKm = k => Math.round(k).toLocaleString() + ' km';
const PICKABLE = p => p && p.n && p.t !== 'region' && p.t !== 'river';   // areas and rivers have no single spot to drive to
function snapPlace(e) {   // in "tap the map" mode, a tap on or near a named place picks that place rather than a bare point
  const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, w = stage.clientWidth, h = stage.clientHeight;
  let best = null, bd = 1e9;
  for (const p of PLACES) {
    if (!PICKABLE(p)) continue;
    const lx = toX(p.lon), lz = toZ(p.lat); v3.set(lx, yAt(p.lat, p.lon) + 0.004 - dropAt(lx, lz), lz).project(camera);
    if (v3.z > 1 || Math.abs(v3.x) > 1.05 || Math.abs(v3.y) > 1.05) continue;
    const sx = (v3.x + 1) / 2 * w, sy = (1 - v3.y) / 2 * h, shown = p._vis === 1;
    let d = Math.hypot(x - sx, y - sy); const lim = shown ? 30 : 16;   // labelled places catch taps further out
    if (shown && x > sx - (p.mw || p.w) / 2 - 4 && x < sx + (p.mw || p.w) / 2 + 4 && y > sy - p.hgt - 4 && y < sy + 6) d = Math.min(d, 4);   // on the label itself
    if (d < lim && d < bd) { bd = d; best = p; }
  }
  return best;
}
let toastT;
function tripToast(msg) { const t = $('tripToast'); t.textContent = msg; t.hidden = false; t.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => { t.style.opacity = 0; toastT = setTimeout(() => { t.hidden = true; }, 180); }, 1800); }
function tripPickAdd(p) {
  if (tripHas(p)) { tripToast(tripName(p) + ' is already in your trip'); return; }
  tripAdd(p); tripToast('Added ' + tripName(p) + ' · stop ' + (T.pts.findIndex(q => tripSame(q, p)) + 1));
}
function tripAdd(p) {   // new stops go before the end, so the start and end stay put
  if (tripHas(p)) return; const q = p.n ? { n: p.n, lat: p.lat, lon: p.lon } : { lat: +p.lat.toFixed(4), lon: +p.lon.toFixed(4) };
  if (T.pts.length >= 2 && !T.round) T.pts.splice(T.pts.length - 1, 0, q); else T.pts.push(q); tripChanged(); pickDoneText();
}
const pickDoneText = () => { $('pickDone').textContent = T.pts.length ? `Done · ${T.pts.length} stop${T.pts.length > 1 ? 's' : ''}` : 'Done'; };
function tripToggle(p) { const i = T.pts.findIndex(q => tripSame(q, p)); if (i >= 0) { T.pts.splice(i, 1); tripChanged(); } else tripAdd(p); }
function tripSave() { try { localStorage.setItem('wg3d-trip', JSON.stringify({ p: T.pts, r: T.round, k: T.maxKm, v: T.veh })); } catch (e) { } }
function tripChanged(now) {
  T.day = -1; tripSave(); tripPinsDraw(); tripRenderStops(); tripRenderList(); tripCardBtn();
  clearTimeout(tripTimer); tripTimer = setTimeout(tripRoute, now ? 0 : 450);
}
function tripCardBtn() {
  const b = $('cardTrip'); if (!b || !lastCard) return;
  const p = lastCard.place || lastCard, on = tripHas(p);
  b.setAttribute('aria-pressed', on); b.textContent = on ? `✓ Stop ${T.pts.findIndex(q => tripSame(q, p)) + 1} · Remove` : 'Add to trip';
}

// ---- road routes (OpenStreetMap OSRM), with a straight-line estimate when it cannot be reached
function thin(line) {   // drop points closer than ~300 m to the last kept one
  const out = [line[0]]; for (let i = 1; i < line.length - 1; i++) { const a = out[out.length - 1], b = line[i]; if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 0.003) out.push(b); }
  if (line.length > 1) out.push(line[line.length - 1]); return out;
}
async function tripRoute() {
  const P = tripSeq(), my = ++tripReq;
  if (P.length < 2) { T.res = null; tripLines(); tripRenderPlan(); return; }
  $('tripSum').textContent = 'Finding road routes…';
  const key = P.map(p => p.lon.toFixed(4) + ',' + p.lat.toFixed(4)).join(';');
  let res = tripCache[key];
  if (!res) {
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 15000);
      const r = await fetch(`${OSRM}/route/v1/driving/${key}?overview=full&geometries=geojson`, { signal: ctl.signal }); clearTimeout(to);
      const j = await r.json(); if (j.code !== 'Ok' || !j.routes || !j.routes[0]) throw new Error(j.code || 'no route');
      const R = j.routes[0], line = R.geometry.coordinates, cum = [0];
      for (let k = 1; k < line.length; k++) cum.push(cum[k - 1] + km({ lat: line[k - 1][1], lon: line[k - 1][0] }, { lat: line[k][1], lon: line[k][0] }));
      const sc = cum[cum.length - 1] / Math.max(0.001, R.distance / 1000); let s = 0, acc = 0;
      const legs = R.legs.map((L, i) => {   // cut the line where the running distance reaches each stop
        acc += L.distance / 1000; let e = s; if (i === R.legs.length - 1) e = line.length - 1; else while (e < line.length - 1 && cum[e] < acc * sc) e++;
        const g = { km: L.distance / 1000, h: L.duration / 3600, line: thin(line.slice(s, e + 1)) }; s = e; return g;
      });
      res = { legs, road: true }; tripCache[key] = res;
    } catch (e) {
      res = { legs: P.slice(1).map((b, i) => { const a = P[i], d = km(a, b) * 1.3; return { km: d, h: d / 45, line: [[a.lon, a.lat], [b.lon, b.lat]] }; }), road: false };
    }
  }
  if (my !== tripReq) return;
  T.res = res; tripDays(); tripLines(); tripRenderPlan();
}
function tripDays() {
  const days = []; let cur = null;
  T.res.legs.forEach((g, i) => {
    if (!cur || cur.km + g.km > T.maxKm) { cur = { from: i, to: i, km: 0, h: 0 }; days.push(cur); }
    cur.to = i; cur.km += g.km; cur.h += g.h * tripFac();
  });
  T.res.days = days;
}

// ---- drawing: a ribbon per day draped on the terrain, numbered pins at the stops
function ribbon(line, w) {
  const P = [];
  for (let i = 0; i < line.length; i++) {
    if (!i) { P.push(line[0]); continue; }
    const [a0, a1] = line[i - 1], [b0, b1] = line[i], n = Math.max(1, Math.ceil(Math.hypot(b0 - a0, b1 - a1) / 0.006));
    for (let k = 1; k <= n; k++) P.push([a0 + (b0 - a0) * k / n, a1 + (b1 - a1) * k / n]);
  }
  const pos = [], el = [], idx = [];
  P.forEach(([lon, lat], i) => {
    const x = toX(lon), z = toZ(lat), e = elevAt(lat, lon), A = P[Math.max(0, i - 1)], B = P[Math.min(P.length - 1, i + 1)];
    let dx = toX(B[0]) - toX(A[0]), dz = toZ(B[1]) - toZ(A[1]); const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    pos.push(x - dz * w, 0, z + dx * w, x + dz * w, 0, z - dx * w); el.push(e, e);
    if (i) { const b = 2 * i; idx.push(b - 2, b - 1, b, b - 1, b + 1, b); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('elev', new THREE.Float32BufferAttribute(el, 1)); g.setIndex(idx); return g;
}
function tripLines() {
  tripMeshes.forEach(m => { scene.remove(m); m.geometry.dispose(); m.material.dispose(); }); tripMeshes = []; invalidate();
  if (!T.res) return;
  tripW = camera.position.distanceTo(controls.target); const w = Math.min(0.03, Math.max(0.0012, tripW * 0.0024));
  T.res.days.forEach((dy, k) => {
    const pts = T.res.legs.slice(dy.from, dy.to + 1).flatMap((g, i) => i ? g.line.slice(1) : g.line);
    const m = new THREE.Mesh(ribbon(pts, w), drapeLines(new THREE.MeshBasicMaterial({ color: TCOL[k % TCOL.length], depthTest: false, transparent: true, opacity: T.day < 0 || T.day === k ? 0.95 : 0.3, side: THREE.DoubleSide })));
    m.renderOrder = 4; m.frustumCulled = false; scene.add(m); tripMeshes.push(m);
  });
}
setInterval(() => { if (!T.res) return; const d = camera.position.distanceTo(controls.target); if (d / tripW > 1.35 || tripW / d > 1.35) tripLines(); }, 300);
// ---- ghat roads: lines on the terrain, redrawn when the zoom, the layer switch or the selected road changes
let ghatMeshes = [], ghatKey = '';
function ghatLines() {
  const on = S.cats.has('ghat') && CHURAM.length, d = camera.position.distanceTo(controls.target), sel = lastCard && lastCard.place && lastCard.place.ch && cardOpen() ? lastCard.place.n : '';
  const key = on ? Math.round(Math.log(d) / Math.log(1.3)) + '|' + sel + '|' + chunks.size : ''; if (key === ghatKey) return; ghatKey = key;
  ghatMeshes.forEach(m => { scene.remove(m); m.geometry.dispose(); m.material.dispose(); }); ghatMeshes = []; invalidate(); if (!on) return;
  const w = Math.min(0.02, Math.max(0.0007, d * 0.0015));
  CHURAM.forEach(c => { const s = c.n === sel, m = new THREE.Mesh(ribbon(c.line, s ? w * 1.7 : w), drapeLines(new THREE.MeshBasicMaterial({ color: s ? 0xffffff : 0xff9d2e, depthTest: false, transparent: true, opacity: s ? 1 : 0.9, side: THREE.DoubleSide })));
    m.renderOrder = s ? 4 : 3; m.frustumCulled = false; scene.add(m); ghatMeshes.push(m); });
}
if (CHURAM.length) setInterval(ghatLines, 350);
function ghatProfile(c) {
  const line = c.line, cum = [0]; for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + km({ lat: line[i - 1][1], lon: line[i - 1][0] }, { lat: line[i][1], lon: line[i][0] }));
  const sc = c.km / Math.max(0.001, cum[cum.length - 1]), N = 300, pts = [];
  for (let s = 0, j = 0; s <= N; s++) {
    const t = cum[cum.length - 1] * s / N; while (j < cum.length - 2 && cum[j + 1] < t) j++;
    const f = cum[j + 1] > cum[j] ? (t - cum[j]) / (cum[j + 1] - cum[j]) : 0, lon = line[j][0] + (line[j + 1][0] - line[j][0]) * f, lat = line[j][1] + (line[j + 1][1] - line[j][1]) * f;
    const u = s / N * (c.el.length - 1), u0 = Math.floor(u), e = c.el[u0] + ((c.el[Math.min(c.el.length - 1, u0 + 1)] - c.el[u0]) * (u - u0));
    pts.push({ lat, lon, d: t * sc, e, e0: e });   // heights stored with the road (SRTM 30 m), so the figures do not depend on which map tiles have loaded
  }
  clearProfile(); closeCard(); prof.pts = pts; prof.total = c.km; prof.la = gtx(c, 'foot'); prof.lb = gtx(c, 'top'); $('prof').hidden = false; drawChart();
}
// ---- which way up: compare the ghat roads between a lowland town and a hill destination
const WAY_A = [['Kozhikode', 'കോഴിക്കോട്', 11.25, 75.78], ['Vatakara', 'വടകര', 11.61, 75.59], ['Kuttiady', 'കുറ്റ്യാടി', 11.65, 75.75], ['Thalassery', 'തലശ്ശേരി', 11.75, 75.49], ['Kannur', 'കണ്ണൂർ', 11.87, 75.37], ['Kasaragod', 'കാസർഗോഡ്', 12.50, 74.99], ['Malappuram', 'മലപ്പുറം', 11.05, 76.07], ['Nilambur', 'നിലമ്പൂർ', 11.28, 76.23], ['Palakkad', 'പാലക്കാട്', 10.78, 76.65], ['Thrissur', 'തൃശ്ശൂർ', 10.52, 76.21], ['Kochi', 'കൊച്ചി', 9.97, 76.28], ['Alappuzha', 'ആലപ്പുഴ', 9.50, 76.34], ['Kottayam', 'കോട്ടയം', 9.59, 76.52], ['Kollam', 'കൊല്ലം', 8.89, 76.61], ['Thiruvananthapuram', 'തിരുവനന്തപുരം', 8.52, 76.94]];
const WAY_B = [['Kalpetta', 'കൽപ്പറ്റ', 11.61, 76.08], ['Mananthavady', 'മാനന്തവാടി', 11.80, 76.00], ['Sulthan Bathery', 'സുൽത്താൻ ബത്തേരി', 11.66, 76.26], ['Madikeri (Coorg)', 'മടിക്കേരി (കുടക്)', 12.42, 75.74], ['Mysuru', 'മൈസൂരു', 12.30, 76.64], ['Gudalur', 'ഗൂഡല്ലൂർ', 11.50, 76.49], ['Ooty', 'ഊട്ടി', 11.41, 76.70], ['Agali (Attappadi)', 'അഗളി (അട്ടപ്പാടി)', 11.10, 76.58], ['Nelliampathy', 'നെല്ലിയാമ്പതി', 10.53, 76.69], ['Valparai', 'വാൽപ്പാറ', 10.33, 76.95], ['Munnar', 'മൂന്നാർ', 10.09, 77.06], ['Vagamon', 'വാഗമൺ', 9.69, 76.90], ['Thekkady (Kumily)', 'തേക്കടി (കുമളി)', 9.60, 77.16], ['Theni', 'തേനി', 10.01, 77.48], ['Ponmudi', 'പൊന്മുടി', 8.76, 77.11], ['Tenkasi', 'തെങ്കാശി', 8.96, 77.31]];
let wayReq = 0, wayPins = [];
function wayPinsDraw(P) {   // the two towns, marked on the map while a comparison is showing
  wayPins.forEach(p => { p.el.remove(); pins.splice(pins.indexOf(p), 1); }); wayPins = [];
  P.forEach(([p, name], i) => { const d = document.createElement('div'); d.className = 'lb pin trip way'; d.textContent = i ? '\u25B2' : '\u25CF'; d.title = name; labelsEl.appendChild(d);
    const o = { t: 'pin', el: d, w: 24, hgt: 30, lat: p.lat, lon: p.lon }; wayPins.push(o); pins.push(o); });
  invalidate();
}
function flyFit(P) {   // bring a set of points into view, looking from the south like tripFly
  const los = P.map(p => p.lon), las = P.map(p => p.lat), lo0 = Math.min(...los), lo1 = Math.max(...los), la0 = Math.min(...las), la1 = Math.max(...las);
  const dd = Math.max(1.2, Math.max(lo1 - lo0, la1 - la0) * 2.1) * (narrow.matches ? 1.5 : 1);
  flyTo((la0 + la1) / 2 - dd * 0.1, (lo0 + lo1) / 2, dd, 200, 46);
}
function wayFind() {
  const A = WAY_A[+$('wayA').value], B = WAY_B[+$('wayB').value], out = $('wayOut'), my = ++wayReq; if (!A || !B) { out.innerHTML = ''; wayPinsDraw([]); if ($('storyBox').hidden) highlight = new Set(); return; }
  const a = { n: A[0], lat: A[2], lon: A[3] }, b = { n: B[0], lat: B[2], lon: B[3] }, pt = q => ({ lat: q[1], lon: q[0] });
  let C = CHURAM.map(c => { const f = pt(c.line[0]), t = pt(c.line[c.line.length - 1]), d1 = km(a, f) * 1.3 + c.km + km(t, b) * 1.3, d2 = km(a, t) * 1.3 + c.km + km(f, b) * 1.3; return { c, up: d1 <= d2, km: Math.min(d1, d2), est: true, mid: pt(c.line[c.line.length >> 1]) }; }).sort((x, y) => x.km - y.km);
  C = C.filter(x => x.km <= C[0].km * 1.3 + 8).slice(0, 3);
  const draw = () => { C.sort((x, y) => x.km - y.km); const real = C.filter(x => !x.est).map(x => x.km), best = real.length ? Math.min(...real) : Infinity, V = C.filter(x => x.est || x.km <= best * 1.25 + 10);   // a road that makes the journey much longer is not an alternative
    out.innerHTML = V.map((x, i) => { const c = x.c, hrs = x.h ? x.h * tripFac() : x.km / 32, hm = GML ? fmtH(hrs).replace(' min', ' മി').replace(' h', ' മ') : fmtH(hrs);   // the same rounding as the trip planner
      return `<button class="way" data-n="${esc(c.n)}"><b>${i === 0 ? (GML ? 'ഏറ്റവും ചെറിയ വഴി · ' : 'Shortest · ') : ''}${esc(GML ? c.ml : c.n)}</b><span>${x.est ? '~' : ''}${Math.round(x.km)} ${GML ? 'കി.മീ' : 'km'} · ${GML ? 'ഏകദേശം ' : 'about '}${hm}</span><span>${GML ? 'ചുരം' : 'Ghat'} ${c.km} ${GML ? 'കി.മീ' : 'km'} · ${x.up ? (GML ? 'കയറ്റം' : 'climbs') : (GML ? 'ഇറക്കം' : 'descends')} ${(Math.round(c.up / 10) * 10).toLocaleString()} ${GML ? 'മീ' : 'm'}${c.hp ? ' · ' + c.hp + (GML ? ' വളവുകൾ' : ' hairpins') : ''}</span>${c.warn ? `<span class="ww">${GML ? 'മുന്നറിയിപ്പുണ്ട്: തുറന്നു വായിക്കുക' : 'Has a caution: open to read'}</span>` : ''}</button>`; }).join('')
      + `<p class="note">${GML ? 'ദൂരം OpenStreetMap റോഡ് വഴി; സമയം ഏകദേശ കണക്ക്. ഒരു വഴിയിൽ തൊട്ടാൽ ആ ചുരം ഭൂപടത്തിൽ തുറക്കും.' : 'Distances by road from OpenStreetMap; times are estimates. Tap a route to open that ghat road on the map.'}</p><button id="wayTrip">${GML ? 'ഒന്നാമത്തെ വഴി യാത്രാ പ്ലാനിൽ ചേർക്കുക' : 'Send the first route to the trip planner'}</button>`;
    $('wayTrip').onclick = () => { const x = V[0]; T.pts = [a, { n: x.c.n, lat: x.mid.lat, lon: x.mid.lon }, b]; T.round = false; tripChanged(true); $('tTrip').click(); wayPinsDraw([]); flyFit([a, b, ...x.c.line.map(pt)]); };
    if ($('storyBox').hidden) highlight = new Set(V.map(x => x.c.n));   // the candidate roads keep their labels on the map
  };
  draw(); wayPinsDraw([[a, GML ? A[1] : A[0]], [b, GML ? B[1] : B[0]]]); flyFit([a, b, ...C.flatMap(x => x.c.line.map(pt))]);
  C.forEach(async x => { try {
    const key = [a, x.mid, b].map(p => p.lon.toFixed(4) + ',' + p.lat.toFixed(4)).join(';'), ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 15000);
    const j = await (await fetch(`${OSRM}/route/v1/driving/${key}?overview=false`, { signal: ctl.signal })).json(); clearTimeout(to);
    if (my !== wayReq || j.code !== 'Ok') return; x.km = j.routes[0].distance / 1000; x.h = j.routes[0].duration / 3600; x.est = false; draw();
  } catch (e) { } });
}
if (CHURAM.length && $('wayA')) {
  const opt = (L, ph) => `<option value="">${ph}</option>` + L.map((x, i) => `<option value="${i}">${GML ? x[1] : x[0]}</option>`).join('');
  $('wayA').innerHTML = opt(WAY_A, GML ? 'എവിടെ നിന്ന്' : 'From'); $('wayB').innerHTML = opt(WAY_B, GML ? 'എവിടേക്ക്' : 'To');
  $('wayH').textContent = GML ? 'ഏതു ചുരം വഴി?' : 'Which way up?'; $('wayP').textContent = GML ? 'ഒരു പട്ടണവും ഒരു മലയോര കേന്ദ്രവും തിരഞ്ഞെടുക്കൂ. അവയ്ക്കിടയിലെ ചുരം റോഡുകൾ താരതമ്യം ചെയ്തു കാണാം.' : 'Pick a town and a hill destination to compare the ghat roads between them.';
  $('wayA').onchange = $('wayB').onchange = wayFind;
  $('wayOut').onclick = e => { const w = e.target.closest('.way'); if (w) { const p = PLACES.find(q => q.n === w.dataset.n); if (p) selectPlace(p, true); } };
  $('wayBox').hidden = false;
}
// ---- the row of section links under the search box: the Malayalam pages where they exist
if (GML) { const A = $('secNav').querySelectorAll('a'), T = ['ചുരം റോഡുകൾ', 'പഠിക്കാം', 'ഓപ്പൺ ഡാറ്റ']; $('secNav').setAttribute('aria-label', 'ഈ സൈറ്റിൽ കൂടുതൽ');
  A.forEach((a, i) => { a.textContent = T[i]; if (i < 2) { a.href += 'ml/'; a.hreflang = 'ml'; } }); }
// ---- three tips, once, for a first visit
try { if (!localStorage.getItem('wg-tips') && !location.hash) setTimeout(() => {
  const d = document.createElement('div'); d.id = 'tips'; d.setAttribute('data-noml', ''); d.innerHTML = GML
    ? '<b>തുടങ്ങാൻ</b><ul><li>വലിച്ചാൽ ഭൂപടം നീങ്ങും; രണ്ടു വിരൽ കൊണ്ട് വലുതാക്കാം, ചരിക്കാം.</li><li>ഏതു പേരിലും തൊട്ടാൽ അതിന്റെ വിവരങ്ങൾ കാണാം.</li><li><em>കഥ</em> അമർത്തിയാൽ പശ്ചിമഘട്ടം ഉണ്ടായ കഥ കാണാം.</li></ul><button>മനസ്സിലായി</button>'
    : '<b>Getting started</b><ul><li>Drag to move the map; pinch or scroll to zoom and tilt.</li><li>Tap any name to read about that place.</li><li>Press <em>Story</em> for the film of how the Ghats were made.</li></ul><button>Got it</button>';
  d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', d.querySelector('b').textContent); d.style.setProperty('--sheet-vis', Math.min(sheetVis, innerHeight * 0.55) + 'px'); RIDERS.push(d);   // on a phone it rides above the bottom sheet, clear of the tabs
  document.body.appendChild(d); d.querySelector('button').onclick = () => { d.remove(); RIDERS.splice(RIDERS.indexOf(d), 1); try { localStorage.setItem('wg-tips', '1'); } catch (e) { } };
}, 2500); } catch (e) { }
function tripPinsDraw() {
  invalidate();
  tripPins.forEach(p => { p.el.remove(); pins.splice(pins.indexOf(p), 1); }); tripPins = [];
  T.pts.forEach((p, i) => {
    const d = document.createElement('div'); d.className = 'lb pin trip'; d.textContent = i + 1; d.title = tripName(p); labelsEl.appendChild(d);
    const o = { t: 'pin', el: d, w: 24, hgt: 30, lat: p.lat, lon: p.lon }; tripPins.push(o); pins.push(o);
  });
}

// ---- best order: nearest neighbour, then 2-opt, keeping the start (and the end unless it is a round trip)
function tripOptimize() {
  const P = T.pts, n = P.length; if (n < 3 || (n < 4 && !T.round)) return;
  const D = P.map(a => P.map(b => km(a, b)));
  const endFixed = !T.round, last = n - 1, left = new Set(P.map((_, i) => i).filter(i => i && !(endFixed && i === last)));
  const seq = [0]; while (left.size) { const c = seq[seq.length - 1]; let b = -1; for (const i of left) if (b < 0 || D[c][i] < D[c][b]) b = i; seq.push(b); left.delete(b); }
  seq.push(endFixed ? last : 0);
  for (let better = true, it = 0; better && it < 200; it++) {
    better = false;
    for (let i = 1; i < seq.length - 2; i++) for (let j = i + 1; j < seq.length - 1; j++) {
      const d = D[seq[i - 1]][seq[j]] + D[seq[i]][seq[j + 1]] - D[seq[i - 1]][seq[i]] - D[seq[j]][seq[j + 1]];
      if (d < -1e-6) { seq.splice(i, j - i + 1, ...seq.slice(i, j + 1).reverse()); better = true; }
    }
  }
  seq.pop(); if (endFixed) seq.push(last);
  T.pts = seq.map(i => P[i]); tripChanged(true);
}

// ---- profile of the route (the cross-section panel, fed with points along the road)
function tripProfile(k) {
  if (!T.res) return;
  const legs = k < 0 ? T.res.legs : T.res.legs.slice(T.res.days[k].from, T.res.days[k].to + 1);
  const line = legs.flatMap((g, i) => i ? g.line.slice(1) : g.line), cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + km({ lat: line[i - 1][1], lon: line[i - 1][0] }, { lat: line[i][1], lon: line[i][0] }));
  const total = legs.reduce((s, g) => s + g.km, 0), sc = total / Math.max(0.001, cum[cum.length - 1]), N = 500, pts = [];
  for (let s = 0, j = 0; s <= N; s++) {
    const t = cum[cum.length - 1] * s / N; while (j < cum.length - 2 && cum[j + 1] < t) j++;
    const f = cum[j + 1] > cum[j] ? (t - cum[j]) / (cum[j + 1] - cum[j]) : 0, lon = line[j][0] + (line[j + 1] ? (line[j + 1][0] - line[j][0]) * f : 0), lat = line[j][1] + (line[j + 1] ? (line[j + 1][1] - line[j][1]) * f : 0);
    pts.push({ lat, lon, d: t * sc, e: elevAt(lat, lon), e0: elevBase(lat, lon) });
  }
  const P = tripSeq(), a = k < 0 ? P[0] : P[T.res.days[k].from], b = k < 0 ? P[P.length - 1] : P[T.res.days[k].to + 1];
  clearProfile(); closeCard(); prof.pts = pts; prof.total = total; prof.la = tripName(a); prof.lb = tripName(b); $('prof').hidden = false; drawChart();
}
function tripFly(k) {
  const line = k < 0 ? T.res.legs.flatMap(g => g.line) : T.res.legs.slice(T.res.days[k].from, T.res.days[k].to + 1).flatMap(g => g.line);
  const los = line.map(p => p[0]), las = line.map(p => p[1]), lo0 = Math.min(...los), lo1 = Math.max(...los), la0 = Math.min(...las), la1 = Math.max(...las);
  const dd = Math.max(1.2, Math.max(lo1 - lo0, la1 - la0) * 2.1);
  flyTo((la0 + la1) / 2 - dd * 0.1, (lo0 + lo1) / 2, dd, 200, 46);
  if (narrow.matches) sheet.snap(0);
}
function tripPickDay(k) { T.day = T.day === k ? -1 : k; tripLines(); tripRenderPlan(); if (T.day >= 0) { tripFly(k); tripProfile(k); } }

// ---- export: Google Maps (per day, at most 9 waypoints) and GPX
function gmaps(P) {
  const ll = p => p.lat.toFixed(5) + ',' + p.lon.toFixed(5), mid = P.slice(1, -1), step = Math.max(1, Math.ceil(mid.length / 9));
  const wp = mid.filter((_, i) => i % step === 0).slice(0, 9);
  return `https://www.google.com/maps/dir/?api=1&origin=${ll(P[0])}&destination=${ll(P[P.length - 1])}${wp.length ? '&waypoints=' + encodeURIComponent(wp.map(ll).join('|')) : ''}&travelmode=driving`;
}
function tripGpx() {
  if (!T.res) return;
  const x = s => esc(s), P = tripSeq();
  const body = T.pts.map((p, i) => `<wpt lat="${p.lat.toFixed(5)}" lon="${p.lon.toFixed(5)}"><name>${i + 1}. ${x(tripName(p))}</name></wpt>`).join('\n')
    + '\n' + T.res.days.map((d, k) => `<trk><name>Day ${k + 1}: ${x(tripName(P[d.from]))} to ${x(tripName(P[d.to + 1]))}</name><trkseg>${T.res.legs.slice(d.from, d.to + 1).flatMap(g => g.line).map(([lon, lat]) => `<trkpt lat="${lat.toFixed(5)}" lon="${lon.toFixed(5)}"/>`).join('')}</trkseg></trk>`).join('\n');
  const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Western Ghats 3D trip planner" xmlns="http://www.topografix.com/GPX/1/1">\n${body}\n</gpx>\n`], { type: 'application/gpx+xml' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'trip.gpx'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function tripLink() { return location.href.split('#')[0] + '#trip=' + T.pts.map(tripKey).join('~') + `&km=${T.maxKm}&v=${T.veh}${T.round ? '&r=1' : ''}`; }
function tripFromHash(h) {
  const q = new URLSearchParams(h); const list = (q.get('trip') || '').split('~').filter(Boolean);
  T.pts = list.map(k => { if (k[0] === '@') { const [lat, lon] = k.slice(1).split(',').map(Number); return isFinite(lat) && isFinite(lon) ? { lat, lon } : null; } const p = PLACES.find(x => slug(x.n) === k); return p ? { n: p.n, lat: p.lat, lon: p.lon } : null; }).filter(Boolean);
  T.maxKm = Math.min(600, Math.max(60, +q.get('km') || 200)); T.veh = q.get('v') === 'c' ? 'c' : 'm'; T.round = q.get('r') === '1';
  tripControls(); showTab('pTrip'); tripChanged(true);
}

// ---- side panel
function tripRenderStops() {
  $('tripN').textContent = T.pts.length ? `(${T.pts.length})` : '';
  $('tripList').innerHTML = T.pts.length ? T.pts.map((p, i) => `<li><button class="tn" data-open="${i}"><b>${i + 1}</b>${esc(tripName(p))}${!i ? '<em>start</em>' : i === T.pts.length - 1 && !T.round ? '<em>end</em>' : ''}</button><span><button data-up="${i}" aria-label="Move ${esc(tripName(p))} earlier" ${i ? '' : 'disabled'}>↑</button><button data-dn="${i}" aria-label="Move ${esc(tripName(p))} later" ${i < T.pts.length - 1 ? '' : 'disabled'}>↓</button><button data-rm="${i}" aria-label="Remove ${esc(tripName(p))}">×</button></span></li>`).join('') + (T.round && T.pts.length > 1 ? `<li class="tback"><button class="tn" data-open="0"><b>↩</b>Back to ${esc(tripName(T.pts[0]))}<em>end</em></button></li>` : '')
    : '<li class="empty">No stops yet. Add places from the list below, tap <b>+ Add to trip</b> on any card, or load the example. The first two places you add become the start and the end; later ones go in between.</li>';
  $('tripOpt').disabled = T.pts.length < (T.round ? 3 : 4);
}
function tripRenderList() {
  const q = $('tq').value.trim().toLowerCase();
  const pool = PLACES.filter(p => p.t !== 'region' && p.t !== 'river' && (T.cat === 'other' ? p.t !== 'spot' : T.cat ? p.t === 'spot' && p.cat === T.cat : true)
    && (!q || p.n.toLowerCase().includes(q) || (p.alt || '').toLowerCase().includes(q) || (p.s || '').toLowerCase().includes(q) || (TCAT[p.cat] || '').toLowerCase().includes(q)));
  pool.sort((a, b) => (a.t !== 'spot') - (b.t !== 'spot') || a.n.localeCompare(b.n));
  $('tlist').innerHTML = pool.slice(0, 400).map(p => { const on = tripHas(p), i = PLACES.indexOf(p); return `<div class="trow"><button class="tn" data-i="${i}"><b>${esc(p.n)}</b><span>${esc(p.t === 'spot' ? (TCAT[p.cat] || 'Tourist place') : CAT[p.t].one)}${p.s ? ' · ' + esc(p.s) : ''}</span></button><button class="tadd" data-add="${i}" aria-pressed="${on}" aria-label="${on ? 'Remove' : 'Add'} ${esc(p.n)} ${on ? 'from' : 'to'} trip">${on ? '✓' : '+'}</button></div>`; }).join('') || '<p class="note">No places match.</p>';
}
function tripRenderPlan() {
  const r = T.res, P = tripSeq();
  $('tripAll').disabled = $('tripGpx').disabled = $('tripShare').disabled = !r; $('tripGm').hidden = !r;
  if (!r) { $('tripSum').textContent = T.pts.length === 1 ? 'Add at least one more stop to plan a route.' : ''; $('tripDays').innerHTML = ''; return; }
  const tk = r.legs.reduce((s, g) => s + g.km, 0), th = r.days.reduce((s, d) => s + d.h, 0);
  $('tripSum').innerHTML = `<strong>${fmtKm(tk)}</strong> · about ${fmtH(th)} on the road · <strong>${r.days.length} ${r.days.length > 1 ? 'days' : 'day'}</strong> at up to ${T.maxKm} km a day.<br>${r.road ? 'Road distances from OpenStreetMap (OSRM). Times allow for slower town and ghat roads and short breaks.' : 'The routing service could not be reached, so distances are straight-line estimates ×1.3 and the lines are straight.'}`;
  $('tripGm').href = P.length <= 11 ? gmaps(P) : gmaps(P.slice(0, 11)); $('tripGm').textContent = P.length <= 11 ? 'Open in Google Maps' : 'Google Maps (first 11 stops)';
  $('tripDays').innerHTML = r.days.map((d, k) => {
    const a = P[d.from], b = P[d.to + 1], via = P.slice(d.from + 1, d.to + 1).map(tripName), long = d.km > T.maxKm;
    return `<div class="tday${T.day === k ? ' on' : ''}" style="--c:${hex6(TCOL[k % TCOL.length])}"><button class="dh" data-d="${k}" aria-pressed="${T.day === k}"><i></i><b>Day ${k + 1}</b><span class="dr">${esc(tripName(a))} → ${esc(tripName(b))}</span><span class="dk">${fmtKm(d.km)} · ${fmtH(d.h)}</span></button>`
      + `<p>${via.length ? 'Via ' + esc(via.join(', ')) + '. ' : ''}${tripSame(b, P[P.length - 1]) && k === r.days.length - 1 ? 'Trip ends' : 'Night at ' + esc(tripName(b))}.${long ? ' <b>Long day:</b> one leg is longer than your daily limit.' : ''} <a href="${gmaps(P.slice(d.from, d.to + 2))}" target="_blank" rel="noopener">Google Maps</a></p></div>`;
  }).join('');
}
function tripControls() {
  $('tkm').value = T.maxKm; $('tkmOut').textContent = T.maxKm + ' km'; $('tripRound').setAttribute('aria-pressed', T.round);
  $('tveh').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === T.veh));
}
function showTab(id) { if (document.body.classList.contains('pc')) setPanel(true); const b = document.querySelector(`.tabs button[data-t="${id}"]`); if (b && b.getAttribute('aria-selected') !== 'true') b.click(); }
$('tcats').innerHTML = [['', 'All'], ...Object.entries(TCAT), ['other', 'Towns, peaks and more']].map(([k, n]) => `<button class="chip" data-c="${k}" aria-pressed="${k === T.cat}">${n}</button>`).join('');
$('tcats').onclick = e => { const b = e.target.closest('button'); if (!b) return; T.cat = b.dataset.c; $('tcats').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); tripRenderList(); };
$('tq').addEventListener('input', tripRenderList);
$('tlist').onclick = e => {
  const a = e.target.closest('[data-add]'); if (a) { tripToggle(PLACES[+a.dataset.add]); return; }
  const b = e.target.closest('[data-i]'); if (b) selectPlace(PLACES[+b.dataset.i], true);
};
$('tripList').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const P = T.pts;
  if (b.dataset.up) { const i = +b.dataset.up; [P[i - 1], P[i]] = [P[i], P[i - 1]]; tripChanged(); }
  else if (b.dataset.dn) { const i = +b.dataset.dn; [P[i + 1], P[i]] = [P[i], P[i + 1]]; tripChanged(); }
  else if (b.dataset.rm) { P.splice(+b.dataset.rm, 1); tripChanged(); }
  else if (b.dataset.open) { const p = P[+b.dataset.open], pl = p.n && PLACES.find(x => x.n === p.n); if (pl) selectPlace(pl, true); else { flyTo(p.lat, p.lon, 1.2, 200, 42); selectPoint({ lat: p.lat, lon: p.lon }); } }
};
$('tripDays').onclick = e => { const b = e.target.closest('.dh'); if (b) tripPickDay(+b.dataset.d); };
$('tripOpt').onclick = tripOptimize;
$('tripRound').onclick = () => { T.round = !T.round; tripControls(); tripChanged(true); };
$('tripPick').onclick = () => { T.pick = !T.pick; $('tripPick').setAttribute('aria-pressed', T.pick); stage.classList.toggle('pick', T.pick); if (T.pick && profMode) $('profBtn').click(); if (T.pick) { tripToast('Tap a place, or any spot on the map'); closeCard(); if (narrow.matches) sheet.snap(0); } pickDoneText(); $('pickDone').hidden = !T.pick; };
$('pickDone').onclick = () => { $('tripPick').click(); if (narrow.matches) sheet.snap(1); };
$('tripClear').onclick = () => { T.pts = []; clearProfile(); tripChanged(true); };
$('tkm').oninput = () => { T.maxKm = +$('tkm').value; $('tkmOut').textContent = T.maxKm + ' km'; tripSave(); if (T.res) { T.day = -1; tripDays(); tripLines(); tripRenderPlan(); } };
$('tveh').onclick = e => { const b = e.target.closest('button'); if (!b) return; T.veh = b.dataset.v; if (T.veh === 'c' && T.maxKm < 250) T.maxKm = 300; if (T.veh === 'm' && T.maxKm > 250) T.maxKm = 200; tripControls(); tripSave(); if (T.res) { tripDays(); tripLines(); tripRenderPlan(); } };
$('tripAll').onclick = () => { T.day = -1; tripLines(); tripRenderPlan(); tripFly(-1); tripProfile(-1); };
$('tripGpx').onclick = tripGpx;
$('tripShare').onclick = () => {
  const u = tripLink(), done = () => { $('tripShare').textContent = 'Link copied'; setTimeout(() => $('tripShare').textContent = 'Copy share link', 1800); };
  const fall = () => { const i = $('tripUrl'); i.hidden = false; i.value = u; i.select(); };
  try { navigator.clipboard.writeText(u).then(done, fall); } catch (e) { fall(); }
};
const TRIP_EXAMPLE = window.WG_TRIP_EXAMPLE || [];
$('tripEx').hidden = !TRIP_EXAMPLE.length;
$('tripEx').onclick = () => { T.pts = TRIP_EXAMPLE.map(n => PLACES.find(p => p.n === n)).filter(Boolean).map(p => ({ n: p.n, lat: p.lat, lon: p.lon })); T.round = false; T.maxKm = 170; T.veh = 'm'; tripControls(); tripChanged(true); setTimeout(() => { if (T.res) tripFly(-1); }, 1500); };
try { const s = JSON.parse(localStorage.getItem('wg3d-trip') || 'null'); if (s && Array.isArray(s.p)) { T.pts = s.p.filter(p => p && isFinite(p.lat) && isFinite(p.lon)); T.round = !!s.r; T.maxKm = s.k || 200; T.veh = s.v === 'c' ? 'c' : 'm'; } } catch (e) { }
tripControls(); tripRenderStops(); tripRenderList(); tripPinsDraw(); if (T.pts.length > 1) tripRoute(); else tripRenderPlan();

function fromHash(instant) {
  const h = location.hash.slice(1); if (!h) return false;
  if (h === 'story') { if (STORY.length) startStory(); return true; }
  if (h.startsWith('trip=')) { tripFromHash(h); return true; }
  const p = PLACES.find(q => slug(q.n) === h) || PLACES.find(q => q.alt && slug(q.alt) === h); if (!p) return false;
  flyTo(p.lat, p.lon, placeDist(p), 215, 38, instant); selected = p; openCard({ lat: p.lat, lon: p.lon, place: p }); return true;
}
addEventListener('hashchange', () => fromHash(false));
{ // fact files and photos that arrive after a card was opened: draw that card again, where it was
  const redraw = () => { if (lastCard && cardOpen()) { const sc = $('card').scrollTop; openCard(lastCard, true); $('card').scrollTop = sc; } };
  if (!window.WG_PHOTOS) whenData('photos', () => { PHOTOS = window.WG_PHOTOS || {}; redraw(); });
  whenData('facts_places', ok => { if (!ok) return; redraw(); if ($('q').value.trim()) renderList(); });   // a search also looks in the fact files (states of a region)
}
$('exagOut').textContent = 'auto 18×'; $('seaOut').textContent = '0 m';
setSun(); setMode(4); setHaze(); renderList(); buildOverlays(); resize();
flyTo(...homeView(), true);
requestAnimationFrame(loop);
$('load').remove();
setTimeout(() => satWait ? satQ.push(loadWorld) : loadWorld(), 300);   // the wide backdrop waits its turn behind the base imagery
if (!fromHash(true) && CTX && !reduced.matches) { flyTo(...INDIA, true); setTimeout(() => { if (!anim && !goal && !cardOpen() && $('storyBox').hidden) flyTo(...homeView()); }, 1400); }
}
{ const v = document.getElementById('phView'); if (v) { const close = () => { v.hidden = true; v.querySelector('img').src = ''; };
  v.querySelector('button').onclick = close; v.onclick = e => { if (e.target === v) close(); }; addEventListener('keydown', e => { if (e.key === 'Escape' && !v.hidden) { e.stopPropagation(); close(); } }, true); } }
// ================= offline =================
// sw.js keeps what has been viewed. The note below is shown while the device says it is offline, or while sw.js reports that the
// server did not answer and it fell back to saved files (a phone on a ghat road often claims to be online with no signal).
{ const sw = navigator.serviceWorker, tip = document.createElement('div'); let swDown = false, ping = 0;
  tip.id = 'offTip'; tip.className = 'float'; tip.hidden = true; tip.setAttribute('data-noml', ''); tip.setAttribute('role', 'status');
  tip.textContent = window.WG_ML_ON ? 'ഓഫ്‌ലൈൻ: സേവ് ചെയ്ത ഭൂപടം കാണിക്കുന്നു; വഴികൾക്കും പുതിയ പ്രദേശങ്ങൾക്കും കണക്ഷൻ വേണം' : 'Offline: showing saved map; routes and new areas need a connection';
  document.getElementById('status').parentNode.appendChild(tip);
  const show = () => { tip.hidden = navigator.onLine && !swDown; clearInterval(ping); ping = 0;
    // while only sw.js says the server is out of reach, ask for one small file now and then: its answer clears the note
    if (swDown && navigator.onLine) ping = setInterval(() => { if (!document.hidden) fetch('manifest.webmanifest').catch(() => { }); }, 20000); };
  addEventListener('online', show); addEventListener('offline', show); show();
  window.WG_OFFLINE = () => !navigator.onLine || swDown;
  if (sw) {
    sw.addEventListener('message', e => { if (e.data && typeof e.data.wgNet === 'boolean') { swDown = !e.data.wgNet; show(); } });
    const first = !sw.controller;   // this visit loaded before sw.js was in charge: hand it the list of what was loaded, to save
    sw.ready.then(r => { const w = r.active; if (!w) return; w.postMessage({ wg: 'status' });
      if (first) for (const ms of [4000, 40000]) setTimeout(() => w.postMessage({ wg: 'save', urls: [location.href.split('#')[0], ...performance.getEntriesByType('resource').map(x => x.name)] }), ms); }).catch(() => { });
  } }
