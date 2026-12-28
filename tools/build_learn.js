// Static "learn" pages: revision notes built only from the map's own data files.
//   node tools/build_learn.js            build learn/*.html, learn/ml/*.html (Malayalam) and learn/style.css
//   node tools/build_learn.js --check    build, then run the checker (exit code 1 on any failure)
//   node tools/build_learn.js --urls=FILE   also write the list of page URLs to FILE (--urls-ml=FILE: the Malayalam ones only;
//                                           --own=FILE: the strings translated in this file, as JSON)
// Rules this file keeps: every figure on a page comes from a record in data/*.js, every element that states a fact
// carries data-rec="Record name|Record name", and the checker proves that each number in it occurs in those records.
// Nothing here is typed in from memory. Short hand-written phrases restate fields of the named records; cells marked
// data-v are the field text itself. No packages needed.
// One page (freshwater life) is built on a single report instead: its figures are records in data/freshwater.js, each with the page of the
// report it was read from, and the checker (6e, 6f) ties every number on that page to a record and every record to its page.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'learn'), SITE = 'https://laequee.github.io/western-ghats-3d/';
const ARGS = process.argv.slice(2), CHECK = ARGS.includes('--check'), URLS = (ARGS.find(a => a.startsWith('--urls=')) || '').slice(7);
const URLS_ML = (ARGS.find(a => a.startsWith('--urls-ml=')) || '').slice(10), OWN_LIST = (ARGS.find(a => a.startsWith('--own=')) || '').slice(6);
const DATA_FILES = ['places', 'facts', 'facts_places', 'tourist', 'churam', 'native', 'overlay', 'freshwater', 'river_flow'];
global.window = {};
for (const f of DATA_FILES) vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'data', f + '.js'), 'utf8'), { filename: f + '.js' });
const P = window.WG_PLACES, F = window.WG_FACTS, C = window.WG_CHURAM, N = window.WG_NATIVE || {}, OL = window.WG_OVERLAY;
// data/freshwater.js: fact records from one report (IUCN 2011), each with its printed page. A page cites one as "fw:<id>".
const FWD = window.WG_FRESHWATER, FW = new Map(FWD.facts.map(f => ['fw:' + f.id, f])), fwUrl = (f, i = 0) => FWD.source.url + '#page=' + f.pp[i][1];
// data/river_flow.js: which way the smaller rivers flow and where they end, each row with its source. A page cites one by the river's name.
const RF = new Map(window.WG_RIVER_FLOW.rivers.map(r => [r.n, r]));
const PUBLISHED = '2026-12-28';
const MODIFIED = new Date(Math.max(...DATA_FILES.map(f => fs.statSync(path.join(ROOT, 'data', f + '.js')).mtimeMs))).toISOString().slice(0, 10);

// ---------- helpers ----------
const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');   // same rule as app.js and build_pages.js
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = s => { const m = String(s || '').match(/\d[\d,]*(?:\.\d+)?/); return m ? +m[0].replace(/,/g, '') : null; };
const fmt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const calc = n => `<span class="calc">${n}</span>`;   // a number worked out here (a count), not a figure from a source
const host = u => { const h = new URL(u).hostname.replace(/^www\./, ''); return /wikipedia\.org$/.test(h) ? 'Wikipedia' + (h.startsWith('en.') ? '' : ' (' + h.split('.')[0] + ')') + ': ' + decodeURIComponent(new URL(u).pathname.split('/').pop()).replace(/_/g, ' ') : h; };
const byName = new Map(P.map(p => [p.n, p])), roadByName = new Map(C.map(c => [c.n, c]));
for (const n of RF.keys()) if (byName.has(n) || roadByName.has(n)) throw new Error('data/river_flow.js: ' + n + ' is also the name of a place or road');
const REFS = new Map(); for (const c of C) for (const r of c.refs || []) if (!/wikipedia\.org\//.test(r.u)) REFS.set(r.u, r);   // article titles stored with the road sources
const r10 = n => Math.round(n / 10) * 10;
const exists = rel => fs.existsSync(path.join(ROOT, rel));
const WG_STATES = F['Western Ghats'].states.split(/,\s*/);   // Gujarat, Maharashtra, Goa, Karnataka, Kerala, Tamil Nadu
const inState = (p, st) => (p.s || '').split(/,\s*/).includes(st);
const inWGState = p => WG_STATES.some(st => inState(p, st));
const txt = name => JSON.stringify([byName.get(name), F[name]]);
// A record: a place (with its fact file) or a ghat road.
function rec(name) {
  if (byName.has(name)) { const p = byName.get(name), f = F[name] || {}; return { name, p, f, sources: f.sources || [] }; }
  if (roadByName.has(name)) { const c = roadByName.get(name); return { name, c, sources: c.src || [] }; }
  if (FW.has(name)) { const fw = FW.get(name); return { name, fw, sources: [fwUrl(fw)] }; }
  if (RF.has(name)) { const rf = RF.get(name); return { name, rf, sources: [rf.src] }; }
  throw new Error('No record named ' + name);
}
const est = name => !!(F[name] && F[name].est);
// ---------- Malayalam ----------
// data/ml.js (window.WG_ML) is built by another tool and keeps growing. It is read if it is there. A string it lacks is taken from OWN_T or
// OWN_N below (translated by hand for these pages and listed in the report); failing that it is shown in English and the checker reports it.
// When data/ml.js gains an entry, the hand-made one here is no longer used.
let MLD = { names: {}, states: {}, t: {} }, ML_MOD = MODIFIED;
try { const f = path.join(ROOT, 'data', 'ml.js'); vm.runInThisContext(fs.readFileSync(f, 'utf8'), { filename: 'ml.js' }); MLD = { names: {}, states: {}, t: {}, ...(window.WG_ML || {}) };
  const d = fs.statSync(f).mtime.toISOString().slice(0, 10); if (d > ML_MOD) ML_MOD = d;
} catch (e) { console.warn('data/ml.js could not be read (' + e.message + '). The Malayalam pages fall back to English text and the checker will fail.'); }
const OWN_N = {};   // place names: none needed at present, data/ml.js and data/native.js cover every name the pages use
const OWN_T = {
  '1,925 m (also given as 1,930 m); prominence 1,154 m': '1,925 മീ (1,930 മീ എന്നും കാണാം); പ്രാമുഖ്യം 1,154 മീ',
  // "where" lines of tourist places
  'Kotagiri, Nilgiris district, Tamil Nadu, east of Ooty': 'കോട്ടഗിരി, നീലഗിരി ജില്ല, തമിഴ്നാട്; ഊട്ടിക്കു കിഴക്ക്',
  'Highwavys, near Chinnamanur, Theni district, Tamil Nadu': 'ഹൈവേവിസ്, ചിന്നമനൂരിനടുത്ത്, തേനി ജില്ല, തമിഴ്നാട്',
  'Tarikere taluk, Chikkamagaluru district, Karnataka': 'തരീക്കെരെ താലൂക്ക്, ചിക്കമഗളൂരു ജില്ല, കർണാടക',
  'Mahabaleshwar taluka, Satara district, Maharashtra': 'മഹാബലേശ്വർ താലൂക്ക്, സത്താറ ജില്ല, മഹാരാഷ്ട്ര',
  'Peerumedu taluk, Idukki district (on the Kottayam border), Kerala': 'പീരുമേട് താലൂക്ക്, ഇടുക്കി ജില്ല (കോട്ടയം അതിർത്തിയിൽ), കേരളം',
  'Kuttikkanam, Peerumade, Idukki district, Kerala, on the Kottayam–Kumily road': 'കുട്ടിക്കാനം, പീരുമേട്, ഇടുക്കി ജില്ല, കേരളം; കോട്ടയം–കുമളി റോഡിൽ',
  'Valparai, Coimbatore district, Tamil Nadu, in the Anamalai hills': 'വാൽപ്പാറ, കോയമ്പത്തൂർ ജില്ല, തമിഴ്നാട്; ആനമല മലനിരകളിൽ',
  'Ranipuram (Madathumala), Kasaragod district, Kerala': 'റാണിപുരം (മാടത്തുമല), കാസർഗോഡ് ജില്ല, കേരളം',
  'Sakleshpur taluk, Hassan district, Karnataka': 'സകലേശപുര താലൂക്ക്, ഹാസൻ ജില്ല, കർണാടക',
  'Amboli Ghat, Sawantwadi taluka, Sindhudurg district, Maharashtra': 'അംബോലി ഘാട്ട്, സാവന്ത്‌വാഡി താലൂക്ക്, സിന്ധുദുർഗ് ജില്ല, മഹാരാഷ്ട്ര',
  'Nelliampathy, Chittur taluk, Palakkad district, Kerala': 'നെല്ലിയാമ്പതി, ചിറ്റൂർ താലൂക്ക്, പാലക്കാട് ജില്ല, കേരളം',
  'Manjolai, Ambasamudram taluk, Tirunelveli district, Tamil Nadu': 'മാഞ്ചോല, അംബാസമുദ്രം താലൂക്ക്, തിരുനെൽവേലി ജില്ല, തമിഴ്നാട്',
  'Igatpuri taluka, Nashik district, Maharashtra; about 45 km from Nashik': 'ഇഗത്പുരി താലൂക്ക്, നാസിക് ജില്ല, മഹാരാഷ്ട്ര; നാസിക്കിൽനിന്ന് ഏകദേശം 45 കി.മീ',
  'Yelagiri, Tirupathur district, Tamil Nadu': 'ഏലഗിരി, തിരുപ്പത്തൂർ ജില്ല, തമിഴ്നാട്',
  'Kolli Hills taluk, Namakkal district, Tamil Nadu': 'കൊല്ലിമല താലൂക്ക്, നാമക്കൽ ജില്ല, തമിഴ്നാട്',
  'Lambasingi, Chintapalli mandal, Alluri Sitharama Raju district, Andhra Pradesh': 'ലംബസിംഗി, ചിന്തപ്പള്ളി മണ്ഡലം, അല്ലൂരി സീതാരാമ രാജു ജില്ല, ആന്ധ്രാപ്രദേശ്',
  'Vellarimala, near Meppadi, Wayanad district, Kerala': 'വെള്ളരിമല, മേപ്പാടിക്കടുത്ത്, വയനാട് ജില്ല, കേരളം',
  'Thoseghar village, 20 km from Satara, Satara district, Maharashtra': 'തോസേഘർ ഗ്രാമം, സത്താറയിൽനിന്ന് 20 കി.മീ, സത്താറ ജില്ല, മഹാരാഷ്ട്ര',
  'Near Kemmangundi, Tarikere taluk, Chikkamagaluru district, Karnataka': 'കെമ്മണ്ണുഗുണ്ടിക്കടുത്ത്, തരീക്കെരെ താലൂക്ക്, ചിക്കമഗളൂരു ജില്ല, കർണാടക',
  'Aryankavu, Punalur taluk, Kollam district, Kerala, near the Tamil Nadu border': 'ആര്യങ്കാവ്, പുനലൂർ താലൂക്ക്, കൊല്ലം ജില്ല, കേരളം; തമിഴ്നാട് അതിർത്തിക്കടുത്ത്',
  'Near Kodenchery, Kozhikode district, Kerala': 'കോടഞ്ചേരിക്കടുത്ത്, കോഴിക്കോട് ജില്ല, കേരളം',
  'Pykara, Nilgiris district, Tamil Nadu, about 19 km from Ooty': 'പൈക്കര, നീലഗിരി ജില്ല, തമിഴ്നാട്; ഊട്ടിയിൽനിന്ന് ഏകദേശം 19 കി.മീ',
  'Near Gokak, Belagavi district, Karnataka': 'ഗോകാക്കിനടുത്ത്, ബെളഗാവി ജില്ല, കർണാടക',
  'Near Yellapur, Uttara Kannada district, Karnataka': 'യെല്ലാപുരിനടുത്ത്, ഉത്തര കന്നഡ ജില്ല, കർണാടക' };
const MISS = new Map(), OWN_USED = new Map(), PAIRS = new Map();   // PAIRS: every English wording and the Malayalam written for it here, for a reviewer
const notePair = (en, mlv) => { if (typeof en === 'string') { if (en !== mlv) PAIRS.set(en, mlv); } else if (Array.isArray(en)) en.forEach((e, i) => notePair(e, mlv[i])); else if (en && typeof en === 'object') for (const k in en) notePair(typeof en[k] === 'string' ? en[k] : en[k].h || '', typeof mlv[k] === 'string' ? mlv[k] : (mlv[k] || {}).h || ''); };
const natMl = name => ((N[name] || []).find(v => v[1] === 'ml') || [])[0];
const own = (dict, k) => dict[k] ? (OWN_USED.set(k, dict[k]), dict[k]) : null;
const mlName = name => MLD.names[name] || (roadByName.has(name) && roadByName.get(name).ml) || (RF.has(name) && RF.get(name).ml) || natMl(name) || own(OWN_N, name) || (MISS.set(name, 'name'), name);
const mlStates = s => String(s || '').split(/,\s*/).map(x => MLD.states[x] || MLD.names[x] || (MISS.set(x, 'state'), x)).join(', ');
// a bare figure such as "1,950 m" or "about 200 m": only the unit and "about" change
const mlFig = s => { const m = String(s).match(/^(about )?(\d[\d,.]*(?:–\d[\d,.]*)?) (m|km)$/i); return m ? (m[1] ? 'ഏകദേശം ' : '') + m[2] + (m[3].toLowerCase() === 'm' ? ' മീ' : ' കി.മീ') : null; };
const mlText = s => { if (!s) return ''; if (MLD.t[s]) return MLD.t[s]; const f = mlFig(s); if (f) return f; return own(OWN_T, s) || (MISS.set(s, 'text'), s); };
// one clause of a field ("2,695 m; prominence ..."): cut the Malayalam at the same semicolon when it has as many clauses as the English
const mlPart = (s, i) => { if (!s) return ''; const t = MLD.t[s] || OWN_T[s], en = s.split(/;\s*/);
  if (t) { const parts = t.split(/;\s*/); if (parts.length === en.length) { if (!MLD.t[s]) OWN_USED.set(s, t); return i === 'rest' ? parts.slice(1).join('; ') : parts[i] || ''; } }
  const piece = i === 'rest' ? rest(s) : clause(s, i); return piece ? mlText(piece) : ''; };
// road numbers, as tools/build_seo.js writes them on the Malayalam road pages
const ROAD_ML = { 'SH 91 (Karnataka)': 'സംസ്ഥാനപാത 91 (SH 91, കർണാടക)', 'SH 59 (Hill Highway)': 'സംസ്ഥാനപാത 59 (SH 59, മലയോര ഹൈവേ)', 'SH 28 (Kerala; Calicut-Nilambur-Gudalur road)': 'സംസ്ഥാനപാത 28 (SH 28, കേരളത്തിൽ; കോഴിക്കോട്–നിലമ്പൂർ–ഗൂഡല്ലൂർ റോഡ്)', 'SH 43 (Kerala side, Muvattupuzha-Theni Road)': 'സംസ്ഥാനപാത 43 (SH 43, കേരള ഭാഗത്ത്; മൂവാറ്റുപുഴ–തേനി റോഡ്)', 'SH 30 (Kerala) / SH 91 (Karnataka)': 'സംസ്ഥാനപാത 30 (കേരളം) / സംസ്ഥാനപാത 91 (കർണാടക)' };
const roadMl = r => { if (!r) return ''; if (ROAD_ML[r]) return ROAD_ML[r]; const m = r.match(/^(NH|SH) (\d+)$/); if (!m) { MISS.set(r, 'road number'); return r; } return (m[1] === 'NH' ? 'ദേശീയപാത ' : 'സംസ്ഥാനപാത ') + m[2] + ' (' + r + ')'; };
const vis = s => [...String(s)].filter(ch => !/\p{M}/u.test(ch)).length;   // letters a reader sees: Malayalam vowel signs and the virama do not take a place of their own
const SITE_ML = 'പശ്ചിമഘട്ടം 3D ഭൂപടം';
const clause = (s, i = 0) => String(s || '').split(/;\s*/)[i] || '';
const rest = s => { const k = String(s || '').indexOf(';'); return k < 0 ? '' : s.slice(k + 1).trim(); };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);


// ---------- locator maps (inline SVG, drawn from data/overlay.js outlines and the records' coordinates) ----------
function simplify(pts, tol) {   // Douglas-Peucker
  if (pts.length < 3) return pts; const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) { const [i, j] = st.pop(); let mx = 0, k = -1; const [x1, y1] = pts[i], [x2, y2] = pts[j], dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy || 1e-12;
    for (let q = i + 1; q < j; q++) { const t = Math.max(0, Math.min(1, ((pts[q][0] - x1) * dx + (pts[q][1] - y1) * dy) / L)), d = Math.hypot(pts[q][0] - x1 - t * dx, pts[q][1] - y1 - t * dy); if (d > mx) { mx = d; k = q; } }
    if (mx > tol) { keep[k] = 1; st.push([i, k], [k, j]); } }
  return pts.filter((_, i) => keep[i]);
}
function clipPoly(poly, [w, s, e, n]) {   // Sutherland-Hodgman against a rectangle
  const edges = [[p => p[0] >= w, (a, b) => [w, a[1] + (b[1] - a[1]) * (w - a[0]) / (b[0] - a[0])]], [p => p[0] <= e, (a, b) => [e, a[1] + (b[1] - a[1]) * (e - a[0]) / (b[0] - a[0])]],
    [p => p[1] >= s, (a, b) => [a[0] + (b[0] - a[0]) * (s - a[1]) / (b[1] - a[1]), s]], [p => p[1] <= n, (a, b) => [a[0] + (b[0] - a[0]) * (n - a[1]) / (b[1] - a[1]), n]]];
  let out = poly;
  for (const [inside, cut] of edges) { const inp = out; out = []; for (let i = 0; i < inp.length; i++) { const cur = inp[i], prev = inp[(i + inp.length - 1) % inp.length];
    if (inside(cur)) { if (!inside(prev)) out.push(cut(prev, cur)); out.push(cur); } else if (inside(prev)) out.push(cut(prev, cur)); } if (!out.length) break; }
  return out;
}
function clipLine(line, [w, s, e, n]) {   // keep the runs that touch the box
  const runs = []; let cur = null; const ins = p => p[0] >= w && p[0] <= e && p[1] >= s && p[1] <= n;
  for (let i = 0; i < line.length; i++) { const near = ins(line[i]) || (i > 0 && ins(line[i - 1])) || (i + 1 < line.length && ins(line[i + 1]));
    if (near) { (cur || (runs.push(cur = []), cur)).push(line[i]); } else cur = null; }
  return runs.filter(r => r.length > 1);
}
const RIVER_KEYS = { Godavari: /^God.vari$/, Krishna: /^Krishna$/, Kaveri: /^Cauvery$|^Kolidam$/, Bhima: /^Bhima$/, Tungabhadra: /^Tungabhadra$/, Narmada: /^Narmada$/, Tapi: /^Tapi$/, Mahanadi: /^Mah.na Nad.$/, Ganga: /^Ganges$/, Yamuna: /^Yamuna$/, Brahmaputra: /^Brahmaputra$|^Dihang$/, Indus: /^Indus$/ };
// opts: box [west, south, east, north], pts [{lat, lon, label, shape}], rivers [names], roads [ghat-road names], names [{t, lat, lon}], title
function svgMap(o) {
  const [w, s, e, n] = o.box, W = o.width || 340, cosm = Math.cos((s + n) / 2 * Math.PI / 180), k = W / ((e - w) * cosm), H = Math.round((n - s) * k);
  const X_ = lon => (lon - w) * cosm * k, Y_ = lat => (n - lat) * k, r1 = v => Math.round(v * 10) / 10, m = 0.6, big = [w - m, s - m, e + m, n + m], tol = 0.9 / k;
  const d = (pts, close) => pts.map((p, i) => (i ? 'L' : 'M') + r1(X_(p[0])) + ' ' + r1(Y_(p[1]))).join('') + (close ? 'Z' : '');
  const land = OL.india.map(poly => clipPoly(poly, big)).filter(p => p.length > 2).map(p => d(simplify(p, tol), true)).join('');
  const states = OL.states.flatMap(l => clipLine(l, big)).map(l => d(simplify(l, tol))).join('');
  const rv = (o.rivers || []).flatMap(nm => OL.rivers.filter(r => RIVER_KEYS[nm].test(r.n)).flatMap(r => r.l).flatMap(l => clipLine(l, big)).map(l => d(simplify(l, tol)))).join('');
  const roads = (o.roads || []).map(nm => d(simplify(roadByName.get(nm).line, tol))).join('');
  // place the labels so they do not sit on each other or on a marker
  const boxes = [], hit = b => boxes.some(c => b[0] < c[2] && b[2] > c[0] && b[1] < c[3] && b[3] > c[1]), marks = [], labels = [];
  const pts = (o.pts || []).map(p => ({ ...p, x: X_(p.lon), y: Y_(p.lat) }));
  for (const p of pts) boxes.push([p.x - 4, p.y - 4, p.x + 4, p.y + 4]);
  for (const p of pts) {
    marks.push(p.shape === 'peak' ? `<path class="mk" d="M${r1(p.x)} ${r1(p.y - 4.5)}l4.2 7.6h-8.4z"/>` : p.shape === 'pass' ? `<path class="mk" d="M${r1(p.x)} ${r1(p.y - 4.6)}l4.6 4.6-4.6 4.6-4.6-4.6z"/>`
      : p.shape === 'dam' ? `<rect class="mk" x="${r1(p.x - 3.6)}" y="${r1(p.y - 3.6)}" width="7.2" height="7.2"/>` : `<circle class="mk" cx="${r1(p.x)}" cy="${r1(p.y)}" r="3.6"/>`);
    if (p.label == null) continue;
    const t = String(p.label), tw = (o.len ? o.len(t) * 1.25 : t.length) * (o.namesize || 6.4) + 3, th = 11; let best = null;
    for (const dist of [7, 13, 20, 28, 38, 50]) { for (const [ux, uy] of [[1, 0], [-1, 0], [0, -1], [0, 1], [.7, -.7], [-.7, -.7], [.7, .7], [-.7, .7]]) {
      const cx = p.x + ux * (dist + tw / 2 * Math.abs(ux)), cy = p.y + uy * (dist + th / 2 * Math.abs(uy)), b = [cx - tw / 2, cy - th / 2, cx + tw / 2, cy + th / 2];
      if (b[0] < 1 || b[2] > W - 1 || b[1] < 1 || b[3] > H - 1 || hit(b)) continue; best = { cx, cy, b, dist }; break; } if (best) break; }
    if (!best) best = { cx: Math.min(W - tw / 2 - 1, Math.max(tw / 2 + 1, p.x + 8 + tw / 2)), cy: p.y, b: [0, 0, 0, 0], dist: 7 };
    boxes.push(best.b);
    labels.push((best.dist > 13 ? `<path class="ld" d="M${r1(p.x)} ${r1(p.y)}L${r1(best.cx)} ${r1(best.cy)}"/>` : '') + `<text class="lb" x="${r1(best.cx)}" y="${r1(best.cy + 3.8)}" text-anchor="middle">${esc(t)}</text>`);
  }
  const names = (o.names || []).map(q => `<text class="sl" x="${r1(X_(q.lon))}" y="${r1(Y_(q.lat))}" text-anchor="middle">${esc(q.t)}</text>`).join('');
  return `<svg class="map" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title)}"><title>${esc(o.title)}</title><rect class="sea" width="${W}" height="${H}"/><path class="land" d="${land}"/><path class="st" d="${states}"/>`
    + (rv ? `<path class="rv" d="${rv}"/>` : '') + (roads ? `<path class="rd" d="${roads}"/>` : '') + names + marks.join('') + labels.join('') + '</svg>';
}
const BOX_WG = [72.2, 7.8, 79.3, 21.4], BOX_PEN = [72.2, 7.8, 84.2, 23.2], BOX_INDIA = [67.5, 6.5, 97.6, 36.2], BOX_KERALA = [74.7, 8.2, 78.1, 12.7];
const pt = (name, label, shape) => { const p = byName.get(name); return { lat: p.lat, lon: p.lon, label, shape }; };

// ---------- shared selections ----------
const hgt = p => p.t === 'spot' ? num(p.h) : num(p.h) || num((F[p.n] || {}).elev);
const peaksWG = P.filter(p => p.t === 'peak' && inWGState(p)).sort((x, y) => hgt(y) - hgt(x));
const passesWG = P.filter(p => p.t === 'pass' && inWGState(p)).sort((x, y) => y.lat - x.lat);
const passesOther = P.filter(p => p.t === 'pass' && !inWGState(p)).sort((x, y) => hgt(y) - hgt(x));
const isHill = p => p.t === 'hill' || (p.t === 'spot' && p.cat === 'hillstation');
// A hill station counts as Western Ghats when it lies in one of the six states and its own record does not place it in the Eastern Ghats or on the Mysore plateau.
const offGhats = p => /Eastern Ghats|Mysore plateau/i.test(txt(p.n));
const hillsWG = P.filter(p => isHill(p) && inWGState(p) && !offGhats(p));
const SOUTH = [...WG_STATES, 'Andhra Pradesh', 'Telangana'];
const hillsOther = P.filter(p => isHill(p) && SOUTH.some(st => inState(p, st)) && !hillsWG.includes(p));
const roadsNS = [...C].sort((x, y) => y.line[y.line.length - 1][1] - x.line[x.line.length - 1][1]);
const rivers = P.filter(p => p.t === 'river');
const toSea = p => /Bay of Bengal/.test(F[p.n].mouth) ? 'east' : /Arabian Sea/.test(F[p.n].mouth) ? 'west' : /Joins the Krishna/.test(F[p.n].mouth) ? 'east' : '';
const riversWG = rivers.filter(p => WG_STATES.some(st => F[p.n].source.includes(st)));   // rivers whose source field names a Western Ghats state
const MISMATCH = P.filter(p => p.h && p.t !== 'spot' && F[p.n] && F[p.n].elev && num(p.h) !== num(F[p.n].elev)).map(p => `${p.n}: label "${p.h}" vs fact file "${clause(F[p.n].elev)}"${est(p.n) ? ' (marked disputed)' : ' (NOT marked disputed)'}`);

// ---------- the pages, in one language ----------
// build('en') and build('ml') make the same pages from the same records. L(english, malayalam) picks the wording; names, state names and
// field texts go through nm(), sts() and tx(), which read data/ml.js in Malayalam and leave the text alone in English.
function build(lang) {
  const G = lang === 'ml', L = (en, mlv) => { if (G) notePair(en, mlv); return G ? mlv : en; }, UP = G ? '../../' : '../', MAP = G ? '../../?lang=ml' : '../';
  const pages = [], LEARN = [];   // LEARN: [file, link text, one line] for the hub and the "more notes" lists
  const nm = n => G ? mlName(n) : n, sts = s => G ? mlStates(s) : s, tx = s => G ? mlText(s) : (s || '');
  const cl = (s, i = 0) => G ? mlPart(s, i) : clause(s, i);                    // one clause of a field
  const restOf = s => G ? mlPart(s, 'rest') : cap(rest(s));
  const capx = s => G ? mlText(s) : cap(s);
  const M_ = L(' m', ' മീ'), KM_ = L(' km', ' കി.മീ');
  const DQ = ` <span class="dq">(${L('sources differ', 'ഉറവിടങ്ങളിൽ വ്യത്യാസം')})</span>`;
  const dq = (name, shown = '') => est(name) && !/sources differ/.test(shown) ? DQ : '';   // shown: the English field text
  const mlNat = name => { const x = (N[name] || []).find(v => v[1] === 'ml'); return x ? ` <span class="nat" lang="ml">${esc(x[0])}</span>` : ''; };
  const mapHref = name => MAP + '#' + slug(name);
  const placeHref = name => G ? (roadByName.has(name) && exists('roads/ml/' + slug(name) + '.html') ? '../../roads/ml/' + slug(name) + '.html' : mapHref(name))
    : roadByName.has(name) ? (exists('roads/' + slug(name) + '.html') ? '../roads/' + slug(name) + '.html' : '../#' + slug(name))
    : exists('places/' + slug(name) + '.html') ? '../places/' + slug(name) + '.html' : '../#' + slug(name);
  const a = (name, label) => `<a href="${placeHref(name)}">${esc(label || nm(name))}</a>`;
  const m3d = name => `<a class="m3d" href="${mapHref(name)}" aria-label="${esc(L(name + ' on the 3D map', nm(name) + ': 3D ഭൂപടത്തിൽ'))}">3D</a>`;
  // In Malayalam a place name already opens the map (there are no Malayalam place pages), so only roads get the extra "3D" link.
  const nameCell = (name, alt) => G ? `${a(name)} <span class="nat" lang="en">${esc(name)}${alt ? ' (' + esc(alt) + ')' : ''}</span>${placeHref(name) === mapHref(name) ? '' : ' ' + m3d(name)}`
    : `${a(name)}${roadByName.has(name) ? ` <span class="nat" lang="ml">${esc(roadByName.get(name).ml)}</span>` : mlNat(name)}${alt ? ` <span class="aka">also ${esc(alt)}</span>` : ''} ${m3d(name)}`;
  const srcA = u => { const rf = REFS.get(u), t = rf && rf.p ? rf.p + (rf.d ? ', ' + rf.d : '') : host(u), mlw = /^Wikipedia \(ml\): /.test(t); return `<a href="${esc(u)}"${G && !mlw ? ' lang="en"' : ''}>${esc(G && mlw ? t.replace('Wikipedia (ml): ', 'വിക്കിപീഡിയ (മലയാളം): ') : t)}</a>`; };

  // a link to the report page a freshwater record was read from; short: the first page only (table cells)
  const fwRef = (id, short) => { const f = FW.get('fw:' + id); if (!f) throw new Error('No freshwater record ' + id);
    return `<a class="pg" data-fw="${id}" href="${fwUrl(f)}">${L('p.', 'പേജ്')} ${(short ? f.pp.slice(0, 1) : f.pp).map(x => x[0]).join(', ')}</a>`; };
  function Page(file, title, desc, h1, crumb) {
    const used = new Map();
    const use = names => { for (const n of [].concat(names)) used.set(n, rec(n)); return [].concat(names).join('|'); };
    const srcCell = names => { const seen = new Set(), out = [], all = [].concat(names), fws = all.filter(n => FW.has(n)), pl = all.filter(n => !FW.has(n));
      for (const n of pl) for (const u of rec(n).sources) if (!seen.has(u)) { seen.add(u); out.push(u); }
      return [...fws.map(n => fwRef(n.slice(3), true)), ...out.slice(0, 2).map(srcA)].join(', ') + (out.length > 2 ? `, <a href="#src-${slug(pl[0])}">${L('more', 'കൂടുതൽ')}</a>` : ''); };
    return { file, title, desc, h1, crumb, used, use,
      // fx: a sentence or list item that states facts from the named records
      fx: (names, html, tag = 'p', cls = '') => `<${tag}${cls ? ` class="${cls}"` : ''} data-rec="${esc(use(names))}">${html}</${tag}>`,
      // table: heads = ['Label', ...]; rows = [{ rec: [...], cells: [html | {h, c, x, v}] }]. A "Sources" column is added.
      table(heads, rows, cls = '') {
        const hs = [...heads, L('Sources', 'ഉറവിടങ്ങൾ')];
        const body = rows.map(r => `<tr data-rec="${esc(use(r.rec))}">` + [...r.cells, { h: srcCell(r.rec), x: 1, c: 'sc' }].map((c, i) => { const o = typeof c === 'string' ? { h: c } : c;
          return `<td${o.c ? ` class="${o.c}"` : ''} data-l="${esc(hs[i])}"${o.x ? ' data-x' : ''}${o.v ? ' data-v' : ''}>${o.h === '' || o.h == null ? `<span class="na" title="${L('No sourced figure', 'ഉറവിടമുള്ള കണക്കില്ല')}">–</span>` : o.h}</td>`; }).join('') + '</tr>').join('\n');
        return `<div class="tw"><table class="t ${cls}"><thead><tr>${hs.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>\n<tbody>\n${body}\n</tbody></table></div>`;
      } };
  }
  const V = s => s ? { h: esc(tx(s)), v: 1 } : '';          // a field shown as the data has it (in Malayalam: as data/ml.js has it)
  const X = (h, c = '') => ({ h, x: 1, c });                // a cell with no sourced figure in it (rank, links)
  const smap = o => svgMap({ ...o, len: G ? vis : null });
  const fig = (svg, capt) => `<figure class="loc">${svg}<figcaption>${capt} ${L('Outlines and rivers: Natural Earth. Not to be used as a boundary map.', 'അതിർത്തിരേഖകളും നദികളും: <span lang="en">Natural Earth</span>. അതിർത്തി നിർണയിക്കാൻ ഉപയോഗിക്കാവുന്ന ഭൂപടമല്ല.')}</figcaption></figure>`;
  const ptn = (name, shape) => pt(name, nm(name), shape);
  const STATE_LABELS = () =>   // layout only: where to print the state names on a map
    [{ t: 'Gujarat', lat: 21.05, lon: 73.45 }, { t: 'Maharashtra', lat: 19.0, lon: 75.6 }, { t: 'Goa', lat: 15.1, lon: 73.25 }, { t: 'Karnataka', lat: 14.6, lon: 76.3 }, { t: 'Kerala', lat: 9.5, lon: 75.45 }, { t: 'Tamil Nadu', lat: 10.9, lon: 78.3 }].map(q => ({ ...q, t: sts(q.t) }));
  const heightCell = p => { const f = F[p.n] || {}, e1 = clause(f.elev), base = est(p.n) && p.t !== 'spot' && e1 ? esc(cl(f.elev)) : esc(p.h ? tx(p.h) : cl(f.elev));
    const other = p.h && f.elev && p.t !== 'spot' && !est(p.n) && num(p.h) !== num(f.elev) ? ` <span class="dq">(${L('another figure:', 'മറ്റൊരു കണക്ക്:')} ${esc(fmt(num(f.elev)))}${M_})</span>` : '';
    return base + other + dq(p.n); };
  const roadName = c => `${a(c.n)} <span class="nat" lang="${L('ml', 'en')}">${esc(L(c.ml, c.n))}</span> ${m3d(c.n)}`;
  const DATA = 'വിവരശേഖരം';

  // ---------- 1. Passes and gaps ----------
  { const pg = Page('passes-of-the-western-ghats.html', L('Passes of the Western Ghats, north to south: list and map', 'പശ്ചിമഘട്ടത്തിലെ ചുരങ്ങൾ വടക്കുനിന്ന് തെക്കോട്ട്: പട്ടിക, ഭൂപടം'),
      L(`The ${passesWG.length} passes and gaps of the Western Ghats from north to south, with heights and what each connects, plus the ${C.length} ghat roads of Kerala. Map and sources.`,
        `പശ്ചിമഘട്ടത്തിലെ ${passesWG.length} ചുരങ്ങളും വിടവുകളും വടക്കുനിന്ന് തെക്കോട്ട്: ഉയരം, ബന്ധിപ്പിക്കുന്ന സ്ഥലങ്ങൾ. ഒപ്പം കേരളത്തിലെ ${C.length} ചുരം റോഡുകളും ഭൂപടവും ഉറവിടങ്ങളും.`),
      L('Passes and gaps of the Western Ghats, north to south', 'പശ്ചിമഘട്ടത്തിലെ ചുരങ്ങളും വിടവുകളും, വടക്കുനിന്ന് തെക്കോട്ട്'), L('Passes and gaps', 'ചുരങ്ങളും വിടവുകളും'));
    LEARN.push([pg.file, L('Passes and gaps, north to south', 'ചുരങ്ങളും വിടവുകളും, വടക്കുനിന്ന് തെക്കോട്ട്'), L('The gaps in the wall, what each connects, and the ghat roads of Kerala.', 'മലനിരയിലെ വിടവുകൾ, ഓരോന്നും ബന്ധിപ്പിക്കുന്ന സ്ഥലങ്ങൾ, കേരളത്തിലെ ചുരം റോഡുകൾ.')]);
    // What each pass connects: short restatements of the "where" and "economy" fields of the same record.
    const CON = L({
      'Thal Ghat': 'Kasara in Thane district with Igatpuri in Nashik district. It carries the Mumbai–Nashik road and the Kalyan–Igatpuri railway.',
      'Bhor Ghat': 'Khopoli with Khandala by road, between Raigad and Pune districts. It carries the Mumbai–Pune Expressway, the old Mumbai–Pune highway and the Mumbai–Chennai railway.',
      'Amba Ghat': 'Ratnagiri on the coast with Kolhapur on the plateau, by the Ratnagiri–Kolhapur highway (NH 204, now NH 166).',
      'Agumbe Ghat': 'The Udupi–Agumbe road climbs it to Agumbe village in Shivamogga district.',
      'Palghat Gap': 'Palakkad district in Kerala with Coimbatore district in Tamil Nadu, between the Nilgiri Hills and the Anaimalai Hills. It carries NH 544 (Salem–Kochi) and the Coimbatore–Palakkad railway.',
      'Shencottah Gap': 'Aryankavu in Kollam district, Kerala, with Sengottai in Tenkasi district, Tamil Nadu. It carries NH 744 and the Kollam–Sengottai railway.' }, {
      'Thal Ghat': 'ഠാണെ ജില്ലയിലെ കസാറയെ നാസിക് ജില്ലയിലെ ഇഗത്പുരിയുമായി ബന്ധിപ്പിക്കുന്നു. മുംബൈ–നാസിക് റോഡും കല്യാൺ–ഇഗത്പുരി റെയിൽപ്പാതയും ഇതുവഴിയാണ്.',
      'Bhor Ghat': 'റായ്ഗഢ്, പുണെ ജില്ലകൾക്കിടയിൽ ഖോപോലിയെ ഖണ്ഡാലയുമായി റോഡുമാർഗം ബന്ധിപ്പിക്കുന്നു. മുംബൈ–പുണെ എക്സ്പ്രസ് വേ, പഴയ മുംബൈ–പുണെ ഹൈവേ, മുംബൈ–ചെന്നൈ റെയിൽപ്പാത എന്നിവ ഇതുവഴിയാണ്.',
      'Amba Ghat': 'തീരത്തെ രത്നഗിരിയെ പീഠഭൂമിയിലെ കോലാപ്പൂരുമായി ബന്ധിപ്പിക്കുന്നു; രത്നഗിരി–കോലാപ്പൂർ ഹൈവേ (NH 204, ഇപ്പോൾ NH 166) ഇതുവഴിയാണ്.',
      'Agumbe Ghat': 'ഉഡുപ്പി–ആഗുംബെ റോഡ് ഈ ചുരം കയറി ശിവമൊഗ്ഗ ജില്ലയിലെ ആഗുംബെ ഗ്രാമത്തിലെത്തുന്നു.',
      'Palghat Gap': 'കേരളത്തിലെ പാലക്കാട് ജില്ലയെ തമിഴ്നാട്ടിലെ കോയമ്പത്തൂർ ജില്ലയുമായി ബന്ധിപ്പിക്കുന്നു; നീലഗിരി മലകൾക്കും ആനമല മലകൾക്കും ഇടയിലാണ് ഇത്. ദേശീയപാത 544 (സേലം–കൊച്ചി), കോയമ്പത്തൂർ–പാലക്കാട് റെയിൽപ്പാത എന്നിവ ഇതുവഴിയാണ്.',
      'Shencottah Gap': 'കേരളത്തിലെ കൊല്ലം ജില്ലയിലുള്ള ആര്യങ്കാവിനെ തമിഴ്നാട്ടിലെ തെങ്കാശി ജില്ലയിലുള്ള ചെങ്കോട്ടയുമായി ബന്ധിപ്പിക്കുന്നു. ദേശീയപാത 744, കൊല്ലം–ചെങ്കോട്ട റെയിൽപ്പാത എന്നിവ ഇതുവഴിയാണ്.' });
    const ELEV = { 'Bhor Ghat': { rec: ['Bhor Ghat', 'Lonavala'], h: L('No sourced height for the pass itself. Lonavala, the town at its top, stands at 624 m.', 'ചുരത്തിന്റെ ഉയരത്തിന് ഉറവിടമുള്ള കണക്കില്ല. ചുരത്തിനു മുകളിലെ പട്ടണമായ ലോണാവാല 624 മീ ഉയരത്തിലാണ്.') } };
    const rows = passesWG.map((p, i) => { const f = F[p.n], sp = ELEV[p.n];
      return { rec: sp ? sp.rec : [p.n], cells: [X(i + 1, 'rk'), { h: nameCell(p.n, p.alt), c: 'nm' }, esc(sts(p.s)), `${p.lat.toFixed(2)}° ${L('N', 'വടക്ക്')}`,
        sp ? sp.h : { h: esc(tx(f.elev)) + dq(p.n), v: !est(p.n) }, CON[p.n] || ''] }; });
    const himal = passesOther.map(p => ({ rec: [p.n], cells: [{ h: nameCell(p.n), c: 'nm' }, esc(sts(p.s)), { h: esc(tx(F[p.n].elev)) + dq(p.n) }, V(F[p.n].highlight)] }));
    const road = roadsNS.map((c, i) => ({ rec: [c.n], cells: [X(i + 1, 'rk'), { h: roadName(c), c: 'nm' }, esc(G ? c.m.s : c.s), esc(G ? c.m.dist.join(' → ') : c.dist.join(' to ')), G ? { h: esc(c.m.con), v: 1 } : V(cap(c.con)), `${c.km}${KM_}`, `${calc(fmt(r10(c.up)))}${M_}`,
      `${calc(fmt(r10(c.el[c.el.length - 1])))}${M_}`, c.hp ? String(c.hp) : '', esc(G ? roadMl(c.road) : c.road || '')] }));
    // roads whose drawn line lies partly or wholly outside Kerala: from the state stored with each road, not from a hand list
    const withHp = C.filter(c => c.hp).length, cross = C.filter(c => c.s !== 'Kerala').length, border = C.filter(c => c.s === 'Kerala' && c.dist.some(x => /\(/.test(x))).length;
    const plist = passesWG.map(p => `<b>${esc(nm(p.n))}</b>`).join(', ');
    pg.body = `
${pg.fx(['Palghat Gap', 'Shencottah Gap', 'Thal Ghat', 'Bhor Ghat', 'Amba Ghat', 'Agumbe Ghat'], L(`From north to south, the passes and gaps of the Western Ghats covered here are ${plist.replace(/, ([^,]*)$/, ' and $1')}. The Palghat Gap is the only major gap in the range: a lowland about 30 km wide (sources give 24 to 40 km) and mostly under about 300 m. The Shencottah Gap, far to the south, is narrower. The other four are climbs up the scarp, not breaks in it.`,
  `ഇവിടെ ഉൾപ്പെടുത്തിയ പശ്ചിമഘട്ടത്തിലെ ചുരങ്ങളും വിടവുകളും വടക്കുനിന്ന് തെക്കോട്ട് ഈ ക്രമത്തിലാണ്: ${plist}. മലനിരയിലെ ഒരേയൊരു പ്രധാന വിടവ് പാലക്കാട് ചുരമാണ്: ഏകദേശം 30 കി.മീ വീതിയുള്ള (ഉറവിടങ്ങളിൽ 24 മുതൽ 40 കി.മീ വരെ), ഏറിയ പങ്കും ഏകദേശം 300 മീറ്ററിൽ താഴെ മാത്രം ഉയരമുള്ള താഴ്ന്ന പ്രദേശം. തെക്കേ അറ്റത്തുള്ള ചെങ്കോട്ട ചുരം ഇതിലും ഇടുങ്ങിയതാണ്. മറ്റു നാലും മലനിരയിലെ വിടവുകളല്ല; ചെങ്കുത്തായ മലഞ്ചെരിവ് കയറുന്ന പാതകളാണ്.`), 'p', 'lead')}
<div class="split">
${fig(smap({ box: BOX_WG, title: L('Map of the passes and gaps of the Western Ghats, numbered from north to south', 'പശ്ചിമഘട്ടത്തിലെ ചുരങ്ങളുടെയും വിടവുകളുടെയും ഭൂപടം; വടക്കുനിന്ന് തെക്കോട്ട് ക്രമനമ്പർ'), pts: passesWG.map((p, i) => pt(p.n, i + 1, 'pass')), names: STATE_LABELS() }), L('Numbers match the table.', 'സംഖ്യകൾ പട്ടികയിലെ ക്രമനമ്പറുകളാണ്.'))}
<div>
<h2>${L('The passes in order', 'ചുരങ്ങൾ ക്രമത്തിൽ')}</h2>
${pg.table(L(['No.', 'Pass or gap', 'State', 'Latitude', 'Height', 'What it connects'], ['ക്രമ നം.', 'ചുരം / വിടവ്', 'സംസ്ഥാനം', 'അക്ഷാംശം', 'ഉയരം', 'ബന്ധിപ്പിക്കുന്നത്']), rows)}
${pg.fx(['Palghat Gap'], L(`The width of the Palghat Gap is one of the figures where sources differ: about 30 km is the usual figure, and published figures range from 24 to 40 km.`, `പാലക്കാട് ചുരത്തിന്റെ വീതി ഉറവിടങ്ങൾ യോജിക്കാത്ത കണക്കുകളിലൊന്നാണ്: സാധാരണ പറയുന്നത് ഏകദേശം 30 കി.മീ; ഉറവിടങ്ങളിൽ 24 മുതൽ 40 കി.മീ വരെ കാണാം.`), 'p', 'note')}
<p class="note">${L('The order is by the latitude of the point where the map places each label. The list holds the passes this project has researched, not every pass in the range.', 'ഭൂപടത്തിൽ ഓരോ പേരും അടയാളപ്പെടുത്തിയ സ്ഥാനത്തിന്റെ അക്ഷാംശമനുസരിച്ചാണ് ക്രമം. ഈ പദ്ധതി പഠിച്ച ചുരങ്ങൾ മാത്രമാണ് പട്ടികയിൽ; മലനിരയിലെ എല്ലാ ചുരങ്ങളുമല്ല.')}</p>
</div>
</div>
<h2>${L('Why the Palghat Gap matters', 'പാലക്കാട് ചുരത്തിന്റെ പ്രാധാന്യം')}</h2>
<ul class="key">
${pg.fx(['Palghat Gap'], L(`It lies between the Nilgiri Hills to the north and the Anaimalai Hills to the south, with hills above 2,000 m on both sides.`, `വടക്ക് നീലഗിരി മലകൾക്കും തെക്ക് ആനമല മലകൾക്കും ഇടയിലാണ് ഇത്; ഇരുവശത്തും 2,000 മീറ്ററിലധികം ഉയരമുള്ള മലകളുണ്ട്.`), 'li')}
${pg.fx(['Palghat Gap'], L(`Road, rail and the monsoon winds all pass through it between Kerala and Tamil Nadu.`, `കേരളത്തിനും തമിഴ്നാടിനും ഇടയിൽ റോഡും റെയിൽപ്പാതയും മൺസൂൺ കാറ്റും കടന്നുപോകുന്നത് ഇതുവഴിയാണ്.`), 'li')}
${pg.fx(['Palghat Gap'], L(`The Bharathappuzha, Kerala's second-longest river, flows west through the gap.`, `കേരളത്തിലെ രണ്ടാമത്തെ നീളം കൂടിയ നദിയായ ഭാരതപ്പുഴ ഈ വിടവിലൂടെ പടിഞ്ഞാറോട്ടൊഴുകുന്നു.`), 'li')}
${pg.fx(['Palghat Gap'], L(`It follows a Precambrian shear zone, a very old line of weakness in the rocks.`, `പ്രീകാംബ്രിയൻ കാലത്തെ ഒരു ഷിയർ സോണിലൂടെയാണ് ഈ വിടവ്; ശിലകളിലെ വളരെ പഴക്കമുള്ള ദുർബലരേഖയാണ് അത്.`), 'li')}
</ul>
<h2>${L('Ghat roads of Kerala and its borders, north to south', 'കേരളത്തിലെയും അതിർത്തിയിലെയും ചുരം റോഡുകൾ, വടക്കുനിന്ന് തെക്കോട്ട്')}</h2>
${pg.fx(['Shencottah Gap', 'Aryankavu Pass'], L(`A ghat road (churam in Malayalam) is a road that climbs the Ghats. This page lists ${calc(C.length)} of them in and around Kerala. One of them, the Aryankavu Pass, is the road through the Shencottah Gap.`,
  `പശ്ചിമഘട്ടം കയറുന്ന റോഡാണ് ചുരം റോഡ്. കേരളത്തിലും അതിർത്തിയിലുമായി ${calc(C.length)} ചുരം റോഡുകൾ ഈ പേജിലുണ്ട്. അവയിലൊന്നായ ആര്യങ്കാവ് ചുരം, ചെങ്കോട്ട ചുരം എന്ന വിടവിലൂടെയുള്ള റോഡാണ്.`))}
${fig(smap({ box: BOX_KERALA, title: L('Map of the ghat roads of Kerala, numbered from north to south', 'കേരളത്തിലെ ചുരം റോഡുകളുടെ ഭൂപടം; വടക്കുനിന്ന് തെക്കോട്ട് ക്രമനമ്പർ'), roads: C.map(c => c.n), pts: roadsNS.map((c, i) => { const q = c.line[c.line.length - 1]; return { lat: q[1], lon: q[0], label: i + 1 }; }) }), L('Each dot is the top of a road; the line is the climb. Road lines: OpenStreetMap contributors.', 'ഓരോ ബിന്ദുവും ഒരു ചുരത്തിന്റെ മുകളറ്റം; വര കയറ്റത്തിന്റെ പാത. റോഡ് രേഖകൾ: <span lang="en">OpenStreetMap</span> സംഭാവകർ.')).replace('class="loc"', 'class="loc solo"')}
${pg.table(L(['No.', 'Ghat road', 'State', 'Districts, foot to top', 'Connects', 'Length', 'Total climb', 'Height at the top end (SRTM)', 'Hairpins', 'Road number'], ['ക്രമ നം.', 'ചുരം റോഡ്', 'സംസ്ഥാനം', 'ജില്ലകൾ (അടിവാരം → മുകൾ)', 'ബന്ധിപ്പിക്കുന്നത്', 'നീളം', 'ആകെ കയറ്റം', 'രേഖ അവസാനിക്കുന്നിടത്തെ ഉയരം (ഉപഗ്രഹക്കണക്ക്)', 'ഹെയർപിൻ വളവുകൾ', 'റോഡ് നമ്പർ']), road, 'wide')}
<p class="note">${L(`Length is the driving distance of the route drawn on the map. Total climb and the height at the top end are worked out from satellite height samples (SRTM) and rounded to the nearest ten metres, so they show the size of a climb and are not surveyed figures. Total climb adds up every rise on the way, so on a road that also goes down it can be more than the height of the top end. The height at the top end is where the drawn line stops. It is not the published height of the town or hill station at the top; each road's own page gives that separately where a source has one. A sourced hairpin count exists for ${calc(withHp)} roads; the other cells have a dash because sources disagree or give none. ${calc(cross)} of the roads lie partly or wholly in Tamil Nadu or Karnataka, and ${calc(border)} more end at the Kerala border.`,
  `നീളം: ഭൂപടത്തിൽ വരച്ച പാതയിലൂടെയുള്ള റോഡ് ദൂരം. ആകെ കയറ്റവും രേഖ അവസാനിക്കുന്നിടത്തെ ഉയരവും ഉപഗ്രഹ ഉയരക്കണക്കിൽനിന്ന് (<span lang="en">SRTM</span>) കണക്കാക്കി അടുത്ത പത്തു മീറ്ററിലേക്ക് ക്രമപ്പെടുത്തിയതാണ്; കയറ്റത്തിന്റെ വലുപ്പം മനസ്സിലാക്കാനുള്ളതാണ്, സർവേ കണക്കല്ല. വഴിയിലെ ഓരോ കയറ്റവും കൂട്ടുന്നതിനാൽ, ഇടയ്ക്ക് ഇറങ്ങുന്ന റോഡിൽ ആകെ കയറ്റം മുകളറ്റത്തിന്റെ ഉയരത്തെക്കാൾ കൂടുതലാകാം. വരച്ച രേഖ അവസാനിക്കുന്നിടത്തെ ഉയരമാണ് നൽകിയിരിക്കുന്നത്; മുകളിലെ പട്ടണത്തിന്റെയോ സുഖവാസകേന്ദ്രത്തിന്റെയോ പ്രസിദ്ധീകരിച്ച ഉയരമല്ല ഇത്. അത് ഉറവിടമുള്ളിടത്ത് ഓരോ ചുരത്തിന്റെയും പേജിൽ വേറെ കൊടുത്തിട്ടുണ്ട്. ഉറവിടമുള്ള ഹെയർപിൻ വളവുകളുടെ എണ്ണം ${calc(withHp)} റോഡുകൾക്കുണ്ട്; ഉറവിടങ്ങൾ യോജിക്കാത്തതോ കണക്ക് ഇല്ലാത്തതോ ആയ കളങ്ങളിൽ വര (–) ഇട്ടിരിക്കുന്നു. ${calc(cross)} റോഡുകൾ ഭാഗികമായോ പൂർണമായോ തമിഴ്നാട്ടിലോ കർണാടകയിലോ ആണ്; മറ്റു ${calc(border)} എണ്ണം കേരള അതിർത്തിയിൽ അവസാനിക്കുന്നു.`)}</p>
<h2>${L('For comparison: Himalayan passes', 'താരതമ്യത്തിന്: ഹിമാലയൻ ചുരങ്ങൾ')}</h2>
<p>${L('These are not in the Western Ghats. They are here because exam questions often mix them in.', 'ഇവ പശ്ചിമഘട്ടത്തിലല്ല. പരീക്ഷാചോദ്യങ്ങളിൽ ഇവ ഇടകലർന്നു വരാറുള്ളതുകൊണ്ടാണ് ഇവിടെ ചേർത്തത്.')}</p>
${pg.table(L(['Pass', 'State or territory', 'Height', 'Known for'], ['ചുരം', 'സംസ്ഥാനം / കേന്ദ്രഭരണപ്രദേശം', 'ഉയരം', 'പ്രശസ്തി']), himal)}
`;
    pg.ranked = passesWG; pages.push(pg); }

  // ---------- 2. Highest peaks ----------
  { const top = peaksWG[0], pg = Page('highest-peaks-western-ghats.html', L('Highest peaks of the Western Ghats and South India: ranked', 'പശ്ചിമഘട്ടത്തിലെ ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടികൾ: പട്ടിക'),
      L(`${top.n}, ${top.h}, is the highest peak of the Western Ghats and of India south of the Himalaya. Ranked table of ${peaksWG.length} peaks with heights, states and sources.`,
        `${nm(top.n)} (${tx(top.h)}) ആണ് പശ്ചിമഘട്ടത്തിലെയും ഹിമാലയത്തിനു തെക്ക് ഇന്ത്യയിലെയും ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടി. ${peaksWG.length} കൊടുമുടികളുടെ ഉയരവും സംസ്ഥാനവും ഉറവിടങ്ങളും.`),
      L('Highest peaks of the Western Ghats and South India', 'പശ്ചിമഘട്ടത്തിലെയും ദക്ഷിണേന്ത്യയിലെയും ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടികൾ'), L('Highest peaks', 'ഉയരം കൂടിയ കൊടുമുടികൾ'));
    LEARN.push([pg.file, L('Highest peaks, ranked', 'ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടികൾ'), L('Anamudi and the summits below it, with the highest peak in each state.', 'ആനമുടിയും അതിനു താഴെയുള്ള കൊടുമുടികളും; ഓരോ സംസ്ഥാനത്തെയും ഏറ്റവും ഉയർന്ന കൊടുമുടി.')]);
    const rows = peaksWG.map((p, i) => ({ rec: [p.n], cells: [X(i + 1, 'rk'), { h: nameCell(p.n), c: 'nm' }, { h: heightCell(p), c: 'hc' }, esc(sts(p.s)), V(F[p.n].where), rest(F[p.n].elev) ? { h: esc(restOf(F[p.n].elev)), v: 1 } : ''] }));
    const state = WG_STATES.map(st => { const best = peaksWG.find(p => inState(p, st));
      return best ? { rec: [best.n], cells: [X(esc(sts(st))), { h: nameCell(best.n), c: 'nm' }, { h: heightCell(best), c: 'hc' }, V(best.note)] } : null; }).filter(Boolean);
    const none = WG_STATES.filter(st => !peaksWG.some(p => inState(p, st)));
    const eg = P.filter(p => p.t === 'peak' && /Eastern Ghats/.test(txt(p.n))).sort((x, y) => hgt(y) - hgt(x));
    const egRows = eg.map(p => ({ rec: [p.n], cells: [{ h: nameCell(p.n), c: 'nm' }, { h: heightCell(p), c: 'hc' }, esc(sts(p.s)), V(p.note)] }));
    const second = peaksWG[1], third = peaksWG[2];
    pg.body = `
${pg.fx([top.n, second.n, third.n], L(`<b>${esc(top.n)}</b> in ${esc(top.s)}, ${esc(top.h)}, is the highest peak of the Western Ghats and the highest in India south of the Himalaya. <b>${esc(second.n)}</b>, ${esc(second.h)}, is often called the second-highest summit of the Western Ghats, though sources differ on that rank, and <b>${esc(third.n)}</b>, ${esc(third.h)}, is the highest point of the Nilgiris.`,
  `<b>${esc(nm(top.n))}</b> (${esc(sts(top.s))}, ${esc(tx(top.h))}) ആണ് പശ്ചിമഘട്ടത്തിലെ ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടി; ഹിമാലയത്തിനു തെക്ക് ഇന്ത്യയിലെ ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടിയും ഇതുതന്നെ. <b>${esc(nm(second.n))}</b> (${esc(tx(second.h))}) പശ്ചിമഘട്ടത്തിലെ രണ്ടാമത്തെ ഉയർന്ന കൊടുമുടിയെന്ന് പലപ്പോഴും പറയപ്പെടുന്നു; ആ സ്ഥാനത്തെക്കുറിച്ച് ഉറവിടങ്ങളിൽ വ്യത്യാസമുണ്ട്. <b>${esc(nm(third.n))}</b> (${esc(tx(third.h))}) നീലഗിരിയിലെ ഏറ്റവും ഉയർന്ന സ്ഥാനമാണ്.`), 'p', 'lead')}
<div class="split">
${fig(smap({ box: BOX_WG, title: L('Map of the highest peaks of the Western Ghats, numbered by rank', 'പശ്ചിമഘട്ടത്തിലെ ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടികളുടെ ഭൂപടം; സംഖ്യ റാങ്കാണ്'), pts: peaksWG.map((p, i) => pt(p.n, i + 1, 'peak')), names: STATE_LABELS() }), L('Numbers are the ranks in the table.', 'സംഖ്യകൾ പട്ടികയിലെ റാങ്കുകളാണ്.'))}
<div>
<h2>${L('Ranked table', 'ഉയരത്തിന്റെ ക്രമത്തിൽ')}</h2>
${pg.table(L(['Rank', 'Peak', 'Height', 'State', 'Where', 'Standing'], ['റാങ്ക്', 'കൊടുമുടി', 'ഉയരം', 'സംസ്ഥാനം', 'എവിടെ', 'പ്രത്യേകത']), rows)}
<p class="note">${L(`The rank is the order of the ${calc(peaksWG.length)} peaks listed here, not an official rank. Other high tops of the Nilgiris, Anaimalai and Palani hills are missing from the list, and sources disagree even on which peak is second, so do not quote a rank below the first as a fact.`,
  `ഇവിടെ ഉൾപ്പെടുത്തിയ ${calc(peaksWG.length)} കൊടുമുടികൾക്കിടയിലെ ക്രമമാണ് റാങ്ക്; ഔദ്യോഗിക റാങ്കല്ല. നീലഗിരി, ആനമല, പഴനി മലകളിലെ മറ്റു ചില ഉയർന്ന കൊടുമുടികൾ ഈ പട്ടികയിലില്ല; രണ്ടാമത്തെ കൊടുമുടി ഏതെന്നതിൽപ്പോലും ഉറവിടങ്ങൾ യോജിക്കുന്നില്ല. അതിനാൽ ഒന്നാം സ്ഥാനത്തിനു താഴെയുള്ള റാങ്ക് ഒരു വസ്തുതയായി ഉദ്ധരിക്കരുത്.`)}</p>
<p class="note">${L('Where a height is marked “sources differ”, published figures disagree, and the cell shows more than one.', 'ഉയരത്തിനൊപ്പം “ഉറവിടങ്ങളിൽ വ്യത്യാസം” എന്നു കണ്ടാൽ, പ്രസിദ്ധീകരിച്ച കണക്കുകൾ തമ്മിൽ യോജിക്കുന്നില്ല; ഒന്നിലധികം കണക്കുകൾ കളത്തിൽ കാണാം.')}</p>
</div>
</div>
<h2>${L('Highest peak in each state', 'ഓരോ സംസ്ഥാനത്തെയും ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടി')}</h2>
<p>${L('For each Western Ghats state, the highest peak on this page that lies in that state.', 'പശ്ചിമഘട്ടം കടന്നുപോകുന്ന ഓരോ സംസ്ഥാനത്തും, ഈ പേജിലുള്ള ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടി.')}</p>
${pg.table(L(['State', 'Highest peak listed here', 'Height', 'Notes'], ['സംസ്ഥാനം', 'ഇവിടെയുള്ള ഏറ്റവും ഉയർന്ന കൊടുമുടി', 'ഉയരം', 'കുറിപ്പ്']), state)}
${none.length ? pg.fx(['Western Ghats'], L(`No peak in ${esc(none.join(' or '))} is listed on this page, so there is no row for ${none.length > 1 ? 'them' : 'it'}.`, `${esc(none.map(sts).join(', '))}: ഇവിടെനിന്ന് ഒരു കൊടുമുടിയും ഈ പേജിലില്ല; അതിനാൽ പട്ടികയിൽ വരിയില്ല.`), 'p', 'note') : ''}
<h2>${L('For comparison: the Eastern Ghats', 'താരതമ്യത്തിന്: പൂർവഘട്ടം')}</h2>
${pg.fx(['Arma Konda', 'Mahendragiri'], L(`The Eastern Ghats are much lower. Their highest peak is a disputed point: Arma Konda in Andhra Pradesh is often given, at about 1,680 m (some sources say 1,690 m), while many textbooks still name Mahendragiri in Odisha, 1,501 m.`,
  `പൂർവഘട്ടത്തിന് ഉയരം വളരെ കുറവാണ്. അതിലെ ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടി ഏതെന്നതിൽ തർക്കമുണ്ട്: ആന്ധ്രാപ്രദേശിലെ അർമ കൊണ്ട (ഏകദേശം 1,680 മീ; ചില ഉറവിടങ്ങളിൽ 1,690 മീ) എന്നാണ് പലപ്പോഴും പറയുന്നത്; എന്നാൽ പല പാഠപുസ്തകങ്ങളിലും ഇപ്പോഴും ഒഡീഷയിലെ മഹേന്ദ്രഗിരി (1,501 മീ) ആണ്.`))}
${pg.table(L(['Peak', 'Height', 'State', 'Notes'], ['കൊടുമുടി', 'ഉയരം', 'സംസ്ഥാനം', 'കുറിപ്പ്']), egRows)}
`;
    pg.ranked = peaksWG; pages.push(pg); }

  // ---------- 3. Rivers ----------
  { const pg = Page('rivers-of-the-western-ghats.html', L('Rivers of the Western Ghats: east-flowing and west-flowing', 'പശ്ചിമഘട്ടത്തിലെ നദികൾ: കിഴക്കോട്ടും പടിഞ്ഞാറോട്ടും'),
      L('Which rivers rise in the Western Ghats and which way they flow: the Godavari, Krishna and Kaveri east to the Bay of Bengal, short rivers west to the Arabian Sea.',
        'പശ്ചിമഘട്ടത്തിൽ ഉത്ഭവിക്കുന്ന നദികളും അവയുടെ ദിശയും: ഗോദാവരി, കൃഷ്ണ, കാവേരി കിഴക്കോട്ട് ബംഗാൾ ഉൾക്കടലിലേക്ക്; നീളം കുറഞ്ഞ നദികൾ പടിഞ്ഞാറോട്ട് അറബിക്കടലിലേക്ക്.'),
      L('Rivers rising in the Western Ghats: east-flowing versus west-flowing', 'പശ്ചിമഘട്ടത്തിൽ ഉത്ഭവിക്കുന്ന നദികൾ: കിഴക്കോട്ടൊഴുകുന്നവയും പടിഞ്ഞാറോട്ടൊഴുകുന്നവയും'), L('Rivers', 'നദികൾ'));
    LEARN.push([pg.file, L('Rivers: east-flowing and west-flowing', 'നദികൾ: കിഴക്കോട്ടും പടിഞ്ഞാറോട്ടും'), L('Where the Godavari, Krishna and Kaveri begin, and why the west-flowing rivers are short.', 'ഗോദാവരിയും കൃഷ്ണയും കാവേരിയും തുടങ്ങുന്നത് എവിടെ; പടിഞ്ഞാറോട്ടൊഴുകുന്ന നദികൾക്ക് നീളം കുറയുന്നത് എന്തുകൊണ്ട്.')]);
    const row = p => ({ rec: [p.n], cells: [{ h: nameCell(p.n, p.alt), c: 'nm' }, { h: esc(tx(F[p.n].length)) + dq(p.n, F[p.n].length), v: !est(p.n) }, V(F[p.n].source), V(F[p.n].mouth), V(F[p.n].states)] });
    const east = riversWG.filter(p => toSea(p) === 'east'), west = riversWG.filter(p => toSea(p) === 'west');
    const notWG = rivers.filter(p => !riversWG.includes(p) && toSea(p) === 'west' && /Gulf of Khambhat/.test(F[p.n].mouth));
    // Smaller rivers that other records trace to the Ghats. Each row quotes one field of one record; the direction is filled in only where a record states it.
    // [rivers, record, field, direction, records, rivers in Malayalam, direction in Malayalam]
    const W = 'പടിഞ്ഞാറോട്ട്';
    const MORE = [
      ['Sharavati', 'Jog Falls', 'rivers', 'West', ['Jog Falls'], 'ശരാവതി', W],
      ['Periyar', 'Idukki Dam', 'rivers', 'West', ['Idukki Dam', 'Western Ghats'], 'പെരിയാർ', W],
      ['Bharathappuzha', 'Palghat Gap', 'rivers', 'West', ['Palghat Gap'], 'ഭാരതപ്പുഴ', W],
      ['Chalakudy', 'Athirappilly Falls', 'rivers', '', ['Athirappilly Falls'], 'ചാലക്കുടിപ്പുഴ', '', ['Chalakudy River']],
      ['Ulhas, Savitri, Vashishti, Terekhol', 'Konkan', 'rivers', 'West', ['Konkan'], 'ഉൽഹാസ്, സാവിത്രി, വാശിഷ്ഠി, തെരേഖോൽ', W],
      ['Karamana, Neyyar and Thamirabarani', 'Agasthyamalai', 'rivers', 'Karamana and Neyyar west; Thamirabarani east', ['Agasthyamalai'], 'കരമന, നെയ്യാർ, താമ്രപർണി', 'കരമനയും നെയ്യാറും പടിഞ്ഞാറോട്ട്; താമ്രപർണി കിഴക്കോട്ട്'],
      ['Koyna, Venna, Gayatri', 'Mahabaleshwar', 'rivers', 'East, as tributaries of the Krishna', ['Mahabaleshwar'], 'കൊയ്ന, വെണ്ണ, ഗായത്രി', 'കിഴക്കോട്ട്, കൃഷ്ണയുടെ പോഷകനദികളായി'],
      ['Tungabhadra', 'Tungabhadra Dam', 'rivers', 'East, as a tributary of the Krishna', ['Tungabhadra Dam'], 'തുംഗഭദ്ര', 'കിഴക്കോട്ട്, കൃഷ്ണയുടെ പോഷകനദിയായി'],
      ['Tunga, Bhadra, Netravathi', 'Kudremukh', 'rivers', '', ['Kudremukh'], 'തുംഗ, ഭദ്ര, നേത്രാവതി', '', ['Tunga River', 'Bhadra River', 'Netravati River']],
      ['Kumaradhara', 'Kumara Parvatha', 'rivers', '', ['Kumara Parvatha'], 'കുമാരധാര', '', ['Kumaradhara River']],
      ['Moyar and Bhavani', 'Nilgiris', 'rivers', 'East, feeding the Kaveri', ['Nilgiris'], 'മോയാർ, ഭവാനി', 'കിഴക്കോട്ട്, കാവേരിയിൽ ചേരുന്നു'],
      ['Muthirapuzha, Nallathanni, Kundala', 'Munnar', 'rivers', '', ['Munnar'], 'മുതിരപ്പുഴ, നല്ലതണ്ണി, കുണ്ടള', '', ['Muthirapuzha River']],
      ['Periyar, Mullayar, Pamba', 'Cardamom Hills', 'rivers', '', ['Cardamom Hills'], 'പെരിയാർ, മുല്ലയാർ, പമ്പ', '', ['Periyar River', 'Pamba River']] ];
    // A row whose own record states no direction takes it from data/river_flow.js (each river there has its source); a row with neither is left out.
    const flowOf = (keys, all) => { const rs = keys.map(k => RF.get(k) || (() => { throw new Error('No river_flow record ' + k); })()), same = rs.every(r => r.flow.en === rs[0].flow.en);
      return keys.length === all && same ? esc(L(rs[0].flow.en, rs[0].flow.ml)) : rs.map(r => `${esc(L(r.n, r.ml))}: ${esc(L(r.flow.en.toLowerCase(), r.flow.ml))}`).join('; '); };
    const more = MORE.filter(m => m[3] || m[7]).map(([r, name, k, dir, recs, rml, dml, keys]) => ({ rec: dir ? recs : [...recs, ...keys], cells: [{ h: esc(L(r, rml)), c: 'nm' }, V(F[name][k]), dir ? esc(L(dir, dml)) : flowOf(keys, r.split(/, | and /).length), X(G ? a(name) : `${a(name)} ${m3d(name)}`)] }));
    // West-flowing rivers with no place record of their own, longest first: length and end from data/river_flow.js
    const westMore = [...RF.values()].filter(r => r.dir === 'west').sort((x, y) => (y.km || 0) - (x.km || 0)).map(r => ({ rec: [r.n], cells: [{ h: `${esc(L(r.n, r.ml))}${G ? ` <span class="nat" lang="en">${esc(r.n)}</span>` : ` <span class="nat" lang="ml">${esc(r.ml)}</span>`}`, c: 'nm' }, r.km ? `${L('about', 'ഏകദേശം')} ${r.km}${KM_}` : '', esc(L(r.end.en, r.end.ml))] }));
    const mapPts = [...riversWG, ...notWG].map(p => ptn(p.n));
    const RH = L(['River', 'Length', 'Source', 'Mouth', 'States'], ['നദി', 'നീളം', 'ഉത്ഭവം', 'പതനസ്ഥാനം', 'സംസ്ഥാനങ്ങൾ']);
    pg.body = `
${pg.fx(['Western Ghats', 'Bay of Bengal', 'Godavari', 'Krishna', 'Kaveri'], L(`The big rivers that rise in the Western Ghats, the <b>Godavari, Krishna and Kaveri</b>, flow east across the Deccan to the Bay of Bengal, because the plateau tilts east, away from the Ghats. The rivers that flow west from the Ghats to the Arabian Sea, such as the <b>Sharavati, Mandovi and Periyar</b>, are short.`,
  `പശ്ചിമഘട്ടത്തിൽ ഉത്ഭവിക്കുന്ന വലിയ നദികളായ <b>ഗോദാവരി, കൃഷ്ണ, കാവേരി</b> എന്നിവ ഡെക്കാൻ പീഠഭൂമി കടന്ന് കിഴക്കോട്ടൊഴുകി ബംഗാൾ ഉൾക്കടലിൽ ചേരുന്നു; പീഠഭൂമി പശ്ചിമഘട്ടത്തിൽനിന്ന് കിഴക്കോട്ടു ചരിഞ്ഞുകിടക്കുന്നതാണ് കാരണം. പശ്ചിമഘട്ടത്തിൽനിന്ന് പടിഞ്ഞാറോട്ടൊഴുകി അറബിക്കടലിൽ ചേരുന്ന <b>ശരാവതി, മണ്ഡോവി, പെരിയാർ</b> തുടങ്ങിയ നദികൾക്ക് നീളം കുറവാണ്.`), 'p', 'lead')}
${pg.fx(['Narmada', 'Tapi'], L(`The two long west-flowing rivers of the peninsula, the Narmada (about 1,312 km) and the Tapi (about 724 km), do not rise in the Western Ghats. The Narmada starts at Amarkantak and the Tapi at Multai on the Satpura plateau, both in Madhya Pradesh.`,
  `ഉപദ്വീപിൽ പടിഞ്ഞാറോട്ടൊഴുകുന്ന രണ്ടു നീണ്ട നദികളായ നർമദയും (ഏകദേശം 1,312 കി.മീ) താപിയും (ഏകദേശം 724 കി.മീ) പശ്ചിമഘട്ടത്തിൽ ഉത്ഭവിക്കുന്നവയല്ല. നർമദ അമർകണ്ടകിലും താപി സത്പുര പീഠഭൂമിയിലെ മുൾതായിയിലും തുടങ്ങുന്നു; രണ്ടും മധ്യപ്രദേശിലാണ്.`))}
<div class="split">
${fig(smap({ box: BOX_PEN, title: L('Map of the main rivers that rise in the Western Ghats, with the Narmada and Tapi', 'പശ്ചിമഘട്ടത്തിൽ ഉത്ഭവിക്കുന്ന പ്രധാന നദികളുടെ ഭൂപടം; ഒപ്പം നർമദയും താപിയും'), rivers: ['Godavari', 'Krishna', 'Kaveri', 'Bhima', 'Tungabhadra', 'Narmada', 'Tapi'], pts: mapPts, namesize: 5.6 }), L('Each dot is one point on the river\'s course, where the map prints its name. It is not the source or the mouth.', 'ഓരോ ബിന്ദുവും നദിയുടെ ഗതിയിലെ ഒരു സ്ഥാനമാണ്: ഭൂപടത്തിൽ നദിയുടെ പേര് എഴുതിയിരിക്കുന്നിടം. അത് ഉത്ഭവസ്ഥാനമോ പതനസ്ഥാനമോ അല്ല.'))}
<div>
<h2>${L('East-flowing rivers that rise in the Western Ghats', 'പശ്ചിമഘട്ടത്തിൽ ഉത്ഭവിച്ച് കിഴക്കോട്ടൊഴുകുന്ന നദികൾ')}</h2>
${pg.table(RH, east.map(row))}
<h2>${L('West-flowing rivers from the Western Ghats', 'പശ്ചിമഘട്ടത്തിൽനിന്ന് പടിഞ്ഞാറോട്ടൊഴുകുന്ന നദികൾ')}</h2>
${pg.table(RH, west.map(row))}
</div>
</div>
<h2>${L('More west-flowing rivers, longest first', 'പടിഞ്ഞാറോട്ടൊഴുകുന്ന മറ്റു നദികൾ, നീളത്തിന്റെ ക്രമത്തിൽ')}</h2>
<p>${L('All of these rise in the Western Ghats and flow west. Lengths are the figures of the linked source and vary a little between sources.', 'ഇവയെല്ലാം പശ്ചിമഘട്ടത്തിൽ ഉത്ഭവിച്ച് പടിഞ്ഞാറോട്ടൊഴുകുന്നു. നീളം ലിങ്ക് ചെയ്ത ഉറവിടത്തിലേതാണ്; ഉറവിടങ്ങൾക്കനുസരിച്ച് അല്പം വ്യത്യാസപ്പെടാം.')}</p>
${pg.table(L(['River', 'Length', 'Where it ends'], ['നദി', 'നീളം', 'അവസാനിക്കുന്നത്']), westMore)}
<h2>${L('Rivers by the place they rise at or pass', 'ഉത്ഭവിക്കുന്നതോ കടന്നുപോകുന്നതോ ആയ സ്ഥലമനുസരിച്ച് നദികൾ')}</h2>
<p>${L('Each row gives the rivers linked with one peak, hill station, dam or waterfall, and which way they flow.', 'ഒരു കൊടുമുടിയുമായോ സുഖവാസകേന്ദ്രവുമായോ അണക്കെട്ടുമായോ വെള്ളച്ചാട്ടവുമായോ ബന്ധപ്പെട്ട നദികളും അവ ഒഴുകുന്ന ദിശയുമാണ് ഓരോ വരിയിലും.')}</p>
${pg.table(L(['River or rivers', 'Notes', 'Direction', 'Place'], ['നദി / നദികൾ', 'കുറിപ്പ്', 'ദിശ', 'സ്ഥലം']), more)}
${pg.fx(['Malabar Coast'], L(`Kerala alone has 44 rivers, mostly short and west-flowing.`, `കേരളത്തിൽ മാത്രം 44 നദികളുണ്ട്; മിക്കവയും നീളം കുറഞ്ഞവയും പടിഞ്ഞാറോട്ടൊഴുകുന്നവയുമാണ്.`), 'p', 'note')}
<h2>${L('West-flowing, but not from the Western Ghats', 'പടിഞ്ഞാറോട്ടൊഴുകുന്നവ, പക്ഷേ പശ്ചിമഘട്ടത്തിൽനിന്നല്ല')}</h2>
${pg.table(RH, notWG.map(row))}
${pg.fx(['Satpura Range'], L(`The Satpura Range stands between these two rivers, with the Narmada to its north and the Tapi to its south.`, `ഈ രണ്ടു നദികൾക്കിടയിലാണ് സത്പുര പർവതനിര: അതിനു വടക്ക് നർമദ, തെക്ക് താപി.`), 'p', 'note')}
<h2>${L('East versus west in short', 'കിഴക്കും പടിഞ്ഞാറും: ചുരുക്കത്തിൽ')}</h2>
<ul class="key">
${pg.fx(['Godavari'], L(`The Godavari, about 1,465 km, is the longest river of peninsular India. It rises at Trimbakeshwar in Nashik district, Maharashtra.`, `ഏകദേശം 1,465 കി.മീ നീളമുള്ള ഗോദാവരിയാണ് ഉപദ്വീപീയ ഇന്ത്യയിലെ ഏറ്റവും നീളം കൂടിയ നദി. മഹാരാഷ്ട്രയിലെ നാസിക് ജില്ലയിലുള്ള ത്ര്യംബകേശ്വറിലാണ് ഉത്ഭവം.`), 'li')}
${pg.fx(['Krishna'], L(`The Krishna, about 1,400 km, rises near Mahabaleshwar at about 1,300 m.`, `ഏകദേശം 1,400 കി.മീ നീളമുള്ള കൃഷ്ണ മഹാബലേശ്വറിനടുത്ത് ഏകദേശം 1,300 മീ ഉയരത്തിൽ ഉത്ഭവിക്കുന്നു.`), 'li')}
${pg.fx(['Kaveri'], L(`The Kaveri, about 800 km, rises at Talakaveri in Kodagu district, Karnataka, at 1,341 m.`, `ഏകദേശം 800 കി.മീ നീളമുള്ള കാവേരി കർണാടകയിലെ കുടക് ജില്ലയിലുള്ള തലക്കാവേരിയിൽ 1,341 മീ ഉയരത്തിൽ ഉത്ഭവിക്കുന്നു.`), 'li')}
${pg.fx(['Mandovi'], L(`The Mandovi rises in the Western Ghats in Belagavi district, Karnataka, and reaches the Arabian Sea at Panaji in Goa. Its length is given as about 77–81 km; sources differ.`, `മണ്ഡോവി കർണാടകയിലെ ബെളഗാവി ജില്ലയിൽ പശ്ചിമഘട്ടത്തിൽ ഉത്ഭവിച്ച് ഗോവയിലെ പനാജിയിൽ അറബിക്കടലിൽ ചേരുന്നു. നീളം ഏകദേശം 77–81 കി.മീ; ഉറവിടങ്ങളിൽ വ്യത്യാസമുണ്ട്.`), 'li')}
${pg.fx(['Sahyadri'], L(`In the Sahyadri, the Godavari begins at Trimbakeshwar, the Krishna at Mahabaleshwar and the Bhima at Bhimashankar.`, `സഹ്യാദ്രിയിൽ ഗോദാവരി ത്ര്യംബകേശ്വറിലും കൃഷ്ണ മഹാബലേശ്വറിലും ഭീമ ഭീമാശങ്കറിലും തുടങ്ങുന്നു.`), 'li')}
</ul>
`;
    pages.push(pg); }

  // ---------- 4. State by state ----------
  { const pg = Page('western-ghats-states.html', L('Western Ghats state by state: peaks, passes, hill stations', 'പശ്ചിമഘട്ടം സംസ്ഥാനം തിരിച്ച്: കൊടുമുടികൾ, ചുരങ്ങൾ'),
      L(`What the Western Ghats hold in each of ${WG_STATES.length} states, from Gujarat to Tamil Nadu: ranges, highest peaks, passes, hill stations, rivers and ghat roads, with a map.`,
        `ഗുജറാത്ത് മുതൽ തമിഴ്നാട് വരെ ${WG_STATES.length} സംസ്ഥാനങ്ങളിൽ ഓരോന്നിലും പശ്ചിമഘട്ടത്തിലുള്ളത്: മലനിരകൾ, കൊടുമുടികൾ, ചുരങ്ങൾ, സുഖവാസകേന്ദ്രങ്ങൾ, നദികൾ, ചുരം റോഡുകൾ; ഭൂപടം സഹിതം.`),
      L('The Western Ghats state by state', 'പശ്ചിമഘട്ടം ഓരോ സംസ്ഥാനത്തും'), L('State by state', 'സംസ്ഥാനം തിരിച്ച്'));
    LEARN.push([pg.file, L('The Western Ghats state by state', 'പശ്ചിമഘട്ടം ഓരോ സംസ്ഥാനത്തും'), L('Which ranges, peaks, passes, hill stations and ghat roads lie in each of the six states.', 'ആറു സംസ്ഥാനങ്ങളിൽ ഓരോന്നിലുമുള്ള മലനിരകൾ, കൊടുമുടികൾ, ചുരങ്ങൾ, സുഖവാസകേന്ദ്രങ്ങൾ, ചുരം റോഡുകൾ.')]);
    // Which states a range or coast belongs to: read from the "states" or "where" field of its own record (the checker confirms the state is named there).
    const RANGES = { Sahyadri: ['Maharashtra'], Nilgiris: ['Tamil Nadu', 'Kerala', 'Karnataka'], 'Cardamom Hills': ['Kerala', 'Tamil Nadu'] };
    const COASTS = { Konkan: ['Maharashtra', 'Goa', 'Karnataka'], 'Malabar Coast': ['Kerala'] };
    const FALLS = [...P.filter(p => p.t === 'falls' && /Arabian Sea|Anaimalai/.test(txt(p.n))),   // falls on rivers the data sends west or traces to the Anaimalai
      ...P.filter(p => p.t === 'spot' && p.cat === 'waterfall' && inWGState(p) && /^drop/.test(p.h || '')).sort((x, y) => num(y.h) - num(x.h))];   // and the falls the waterfalls page lists (same rule), so the two pages agree
    // Said in words, each from the record named: the Nilgiris record gives Kerala and Karnataka only its edges; the Konkan record stops at Karwar in north Karnataka
    // and the Malabar Coast record names the Kanara coast; the Palghat Gap record puts the Anaimalai Hills to its south.
    if (!/edges in Kerala and Karnataka/.test(txt('Nilgiris')) || !/north Karnataka/.test(txt('Konkan')) || !/Kanara coast/.test(txt('Malabar Coast')) || !/Anaimalai Hills/.test(txt('Palghat Gap'))) throw new Error('states page: a record no longer says what the page says in words');
    const rangeA = (r, st) => a(r) + (r === 'Nilgiris' && st !== 'Tamil Nadu' ? ` (${L('its edge only', 'അരികു മാത്രം')})` : '');
    const coastA = (r, st) => a(r) + (r === 'Konkan' && st === 'Karnataka' ? ` (${L('the north, as far as Karwar; the coast south of it is usually called the Kanara coast', 'വടക്കൻ ഭാഗം, കാർവാർ വരെ; അതിനു തെക്കുള്ള തീരത്തെ സാധാരണ കാനറ തീരം എന്നു വിളിക്കുന്നു')})` : '');
    const hillH = p => p.t === 'spot' ? tx(p.h) : cl(F[p.n].elev);
    const blocks = WG_STATES.map(st => {
      const rows = [], add = (label, names, html) => { if (names.length) rows.push({ rec: names, cells: [X(label, 'nm'), html] }); };
      const rg = Object.keys(RANGES).filter(r => RANGES[r].includes(st)), co = Object.keys(COASTS).filter(r => COASTS[r].includes(st));
      const pk = peaksWG.filter(p => inState(p, st)), ps = passesWG.filter(p => inState(p, st)), hs = hillsWG.filter(p => inState(p, st)).sort((x, y) => (hgt(y) || 0) - (hgt(x) || 0));
      const rv = riversWG.filter(p => F[p.n].source.includes(st)), fl = FALLS.filter(p => inState(p, st));
      // roads by the state their line lies in (data/churam.js "s"), and Kerala roads that stop at this state's border
      const rd = roadsNS.filter(c => c.s.split(', ').includes(st)), rdB = roadsNS.filter(c => !c.s.split(', ').includes(st) && c.dist.some(x => x.includes('(' + st + ')')));
      const anai = inState(byName.get('Palghat Gap'), st);   // the Anaimalai Hills have no record of their own: named from the Palghat Gap record
      const ends = [...riversWG.filter(p => F[p.n].mouth.includes(st)).map(p => p.n), ...[...RF.values()].filter(r => r.end.en.includes(st)).map(r => r.n)];
      add(L('Ranges', 'മലനിരകൾ'), [...rg, ...(anai ? ['Palghat Gap'] : [])], [...rg.map(r => rangeA(r, st)), ...(anai ? [L('Anaimalai Hills, south of the Palghat Gap', 'ആനമല മലകൾ (പാലക്കാട് ചുരത്തിനു തെക്ക്)')] : [])].join(', '));
      add(L('Coast below the Ghats', 'ഘട്ടത്തിനു താഴെയുള്ള തീരം'), [...co, ...(st === 'Karnataka' ? ['Malabar Coast'] : [])], co.map(r => coastA(r, st)).join(', '));
      add(L('Peaks', 'കൊടുമുടികൾ'), pk.map(p => p.n), pk.map(p => `${a(p.n)} (${heightCell(p)})`).join(', '));
      add(L('Passes and gaps', 'ചുരങ്ങളും വിടവുകളും'), ps.map(p => p.n), ps.map(p => a(p.n)).join(', '));
      add(L('Hill stations', 'മലയോര സുഖവാസകേന്ദ്രങ്ങൾ'), hs.map(p => p.n), hs.map(p => `${a(p.n)}${hillH(p) ? ` (${esc(hillH(p))}${dq(p.n)})` : ''}`).join(', '));
      add(L('Rivers that rise here', 'ഇവിടെ ഉത്ഭവിക്കുന്ന നദികൾ'), rv.map(p => p.n), rv.map(p => `${a(p.n)} (${esc(tx(F[p.n].source))})`).join('; '));
      add(L('Waterfalls', 'വെള്ളച്ചാട്ടങ്ങൾ'), fl.map(p => p.n), fl.map(p => a(p.n)).join(', '));
      add(L('Rivers that end here', 'ഇവിടെ അവസാനിക്കുന്ന നദികൾ'), ends, ends.map(n => byName.has(n) ? `${a(n)} (${esc(tx(F[n].mouth))})` : `${esc(nm(n))} (${esc(L(RF.get(n).end.en, RF.get(n).end.ml))})`).join('; '));
      add(st === 'Kerala' ? L('Ghat roads', 'ചുരം റോഡുകൾ') : L('Ghat roads that lie partly or wholly here', 'ഭാഗികമായോ പൂർണമായോ ഇവിടെയുള്ള ചുരം റോഡുകൾ'), rd.map(c => c.n), rd.map(c => a(c.n)).join(', '));
      add(L('Ghat roads from the next state that end at its border', 'അയൽസംസ്ഥാനത്തുനിന്നു വന്ന് ഇതിന്റെ അതിർത്തിയിൽ അവസാനിക്കുന്ന ചുരം റോഡുകൾ'), rdB.map(c => c.n), rdB.map(c => a(c.n)).join(', '));
      return { st, rows, pk, ps, hs };
    });
    const sum = blocks.filter(b => b.pk.length || b.ps.length || b.hs.length).map(b => ({ rec: [...b.pk.slice(0, 1), ...b.ps, ...b.hs.slice(0, 1)].map(p => p.n), cells: [X(`<a href="#${slug(b.st)}">${esc(sts(b.st))}</a>`, 'nm'),
      b.pk[0] ? `${a(b.pk[0].n)}, ${heightCell(b.pk[0])}` : '', b.ps.length ? b.ps.map(p => a(p.n)).join(', ') : '', b.hs[0] && hgt(b.hs[0]) ? `${a(b.hs[0].n)}, ${esc(hillH(b.hs[0]))}${dq(b.hs[0].n)}` : ''] }));
    const pts = [...blocks.flatMap(b => b.pk.slice(0, 1)).map(p => ptn(p.n, 'peak')), ...passesWG.map(p => pt(p.n, null, 'pass'))];
    pg.body = `
${pg.fx(['Western Ghats', 'Anamudi', 'Kalsubai', 'Mullayanagiri'], L(`The Western Ghats run through six states: <b>${esc(F['Western Ghats'].states)}</b>. The highest ground is in the south: Anamudi in Kerala, 2,695 m. Karnataka's highest peak is Mullayanagiri and Maharashtra's is Kalsubai, 1,646 m.`,
  `പശ്ചിമഘട്ടം ആറു സംസ്ഥാനങ്ങളിലൂടെ കടന്നുപോകുന്നു: <b>${esc(tx(F['Western Ghats'].states))}</b>. ഏറ്റവും ഉയർന്ന ഭാഗം തെക്കാണ്: കേരളത്തിലെ ആനമുടി, 2,695 മീ. കർണാടകയിലെ ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടി മുല്ലയനഗിരിയാണ്; മഹാരാഷ്ട്രയിലേത് കൽസുബായി, 1,646 മീ.`), 'p', 'lead')}
<div class="split">
${fig(smap({ box: [72.2, 7.8, 79.3, 22.3], title: L('Map of the Western Ghats states with the highest peak of each and the passes', 'പശ്ചിമഘട്ട സംസ്ഥാനങ്ങളുടെ ഭൂപടം; ഓരോന്നിലെയും ഏറ്റവും ഉയർന്ന കൊടുമുടിയും ചുരങ്ങളും'), pts, names: STATE_LABELS(), namesize: 5.6 }), L('Triangles: the highest peak listed here for each state. Diamonds: passes and gaps.', 'ത്രികോണങ്ങൾ: ഓരോ സംസ്ഥാനത്തും ഇവിടെയുള്ള ഏറ്റവും ഉയർന്ന കൊടുമുടി. ചരിഞ്ഞ ചതുരങ്ങൾ: ചുരങ്ങളും വിടവുകളും.'))}
<div>
<h2>${L('Summary', 'സംഗ്രഹം')}</h2>
${pg.table(L(['State', 'Highest peak listed here', 'Passes and gaps', 'Highest hill station listed here'], ['സംസ്ഥാനം', 'ഇവിടെയുള്ള ഏറ്റവും ഉയർന്ന കൊടുമുടി', 'ചുരങ്ങളും വിടവുകളും', 'ഇവിടെയുള്ള ഏറ്റവും ഉയരത്തിലുള്ള സുഖവാസകേന്ദ്രം']), sum)}
<p class="note">${L('The tables hold the places these notes cover, not a full gazetteer. A place on a state border is listed under both states.', 'ഈ കുറിപ്പുകളിൽ ഉൾപ്പെടുത്തിയ സ്ഥലങ്ങൾ മാത്രമാണ് പട്ടികകളിൽ; എല്ലാ സ്ഥലങ്ങളുടെയും സമ്പൂർണ പട്ടികയല്ല. സംസ്ഥാന അതിർത്തിയിലുള്ള സ്ഥലം രണ്ടു സംസ്ഥാനങ്ങളുടെയും കീഴിൽ കാണാം.')}</p>
</div>
</div>
${blocks.map(b => `<h2 id="${slug(b.st)}">${esc(sts(b.st))}</h2>\n` + (b.rows.length ? pg.table(L(['What', 'Names'], ['ഇനം', 'പേരുകൾ']), b.rows, 'kv')
    : pg.fx(['Western Ghats', 'Sahyadri'], L(`${esc(b.st)} holds only the northern end of the Western Ghats, which begin near the Tapi valley. These notes do not yet cover a peak, pass, hill station or ghat road in the state, so there is no table for it.`,
      `പശ്ചിമഘട്ടത്തിന്റെ വടക്കേ അറ്റം മാത്രമാണ് ${esc(sts(b.st))} സംസ്ഥാനത്തുള്ളത്; താപി താഴ്‌വരയ്ക്കടുത്താണ് മലനിര തുടങ്ങുന്നത്. ഈ സംസ്ഥാനത്തെ കൊടുമുടിയോ ചുരമോ സുഖവാസകേന്ദ്രമോ ചുരം റോഡോ ഈ കുറിപ്പുകളിൽ ഇതുവരെ ഉൾപ്പെടുത്തിയിട്ടില്ല; അതിനാൽ പട്ടികയില്ല.`)))).join('\n')}
`;
    pages.push(pg); }

  // ---------- 5. Plateaus ----------
  { const pg = Page('plateaus-of-india-deccan.html', L('Plateaus of India and the divisions of the Deccan Plateau', 'ഇന്ത്യയിലെ പീഠഭൂമികളും ഡെക്കാൻ പീഠഭൂമിയുടെ ഭാഗങ്ങളും'),
      L('The Deccan Plateau and its three parts, the Maharashtra, Mysore and Telangana plateaus, set beside Malwa, Bundelkhand, Chota Nagpur and Meghalaya.',
        'ഡെക്കാൻ പീഠഭൂമിയും അതിന്റെ മൂന്നു ഭാഗങ്ങളായ മഹാരാഷ്ട്ര, മൈസൂർ, തെലങ്കാന പീഠഭൂമികളും; താരതമ്യത്തിന് മാൾവ, ബുന്ദേൽഖണ്ഡ്, ഛോട്ടാ നാഗ്പൂർ, മേഘാലയ പീഠഭൂമികളും.'),
      L('Plateaus of India and how the Deccan is divided', 'ഇന്ത്യയിലെ പീഠഭൂമികളും ഡെക്കാന്റെ ഭാഗങ്ങളും'), L('Plateaus and the Deccan', 'പീഠഭൂമികളും ഡെക്കാനും'));
    LEARN.push([pg.file, L('Plateaus of India and the Deccan', 'ഇന്ത്യയിലെ പീഠഭൂമികളും ഡെക്കാനും'), L('The Deccan, its three parts, and the other plateaus of the peninsula side by side.', 'ഡെക്കാനും അതിന്റെ മൂന്നു ഭാഗങ്ങളും ഉപദ്വീപിലെ മറ്റു പീഠഭൂമികളും അടുത്തടുത്ത്.')]);
    const PARTS = ['Maharashtra Plateau', 'Mysore Plateau', 'Telangana Plateau'], OTHER = ['Malwa Plateau', 'Bundelkhand', 'Baghelkhand', 'Chota Nagpur Plateau', 'Meghalaya Plateau'];
    const all = ['Deccan Plateau', ...PARTS, ...OTHER];
    const row = (name, i) => { const f = F[name]; return { rec: [name], cells: [X(all.indexOf(name) + 1, 'rk'), { h: nameCell(name), c: 'nm' }, V(f.elev), f.area ? { h: esc(tx(f.area)) + dq(name), v: !est(name) } : '', V(f.states), V(f.rivers), V(f.rock), V(f.soil)] }; };
    const PH = L(['No.', 'Plateau', 'Height', 'Area', 'States', 'Rivers', 'Rocks', 'Soils'], ['ക്രമ നം.', 'പീഠഭൂമി', 'ഉയരം', 'വിസ്തീർണം', 'സംസ്ഥാനങ്ങൾ', 'നദികൾ', 'ശിലകൾ', 'മണ്ണ്']);
    pg.body = `
${pg.fx(['Deccan Plateau', 'Maharashtra Plateau', 'Mysore Plateau', 'Telangana Plateau'], L(`The <b>Deccan Plateau</b> is India's largest plateau: the tableland of the peninsula between the Western and Eastern Ghats, south of the Satpura and Vindhya, mostly 300–900 m high. This site treats three named plateaus as parts of it: the <b>Maharashtra Plateau</b> in the northwest, the <b>Mysore Plateau</b> in southern Karnataka and the <b>Telangana Plateau</b> in the northeast.`,
  `<b>ഡെക്കാൻ പീഠഭൂമി</b> ഇന്ത്യയിലെ ഏറ്റവും വലിയ പീഠഭൂമിയാണ്: പശ്ചിമഘട്ടത്തിനും പൂർവഘട്ടത്തിനും ഇടയിൽ, സത്പുരയ്ക്കും വിന്ധ്യനും തെക്കായി കിടക്കുന്ന ഉപദ്വീപിലെ ഉയർന്ന സമതലം; ഉയരം ഏറിയ പങ്കും 300–900 മീ. പേരുള്ള മൂന്നു പീഠഭൂമികളെ ഈ സൈറ്റ് അതിന്റെ ഭാഗങ്ങളായി കണക്കാക്കുന്നു: വടക്കുപടിഞ്ഞാറ് <b>മഹാരാഷ്ട്ര പീഠഭൂമി</b>, തെക്കൻ കർണാടകയിൽ <b>മൈസൂർ പീഠഭൂമി</b>, വടക്കുകിഴക്ക് <b>തെലങ്കാന പീഠഭൂമി</b>.`), 'p', 'lead')}
${pg.fx(['Mysore Plateau', 'Deccan Plateau'], L(`The Mysore Plateau is not a separate plateau beside the Deccan. It is a smaller, higher sub-region inside it, mostly 600 to 900 m, where Bengaluru and Mysuru stand. It is also called the Karnataka or South Karnataka Plateau.`,
  `മൈസൂർ പീഠഭൂമി ഡെക്കാനോടു ചേർന്നുകിടക്കുന്ന വേറൊരു പീഠഭൂമിയല്ല; ഡെക്കാനുള്ളിലെ ചെറുതും കൂടുതൽ ഉയർന്നതുമായ ഒരു ഉപമേഖലയാണ്. ഉയരം ഏറിയ പങ്കും 600 മുതൽ 900 മീ വരെ; ബെംഗളൂരുവും മൈസൂരുവും ഇവിടെയാണ്. കർണാടക പീഠഭൂമി എന്നും ദക്ഷിണ കർണാടക പീഠഭൂമി എന്നും ഇതിനു പേരുണ്ട്.`))}
<div class="split">
${fig(smap({ box: BOX_INDIA, title: L('Map of the plateaus of India, numbered as in the tables', 'ഇന്ത്യയിലെ പീഠഭൂമികളുടെ ഭൂപടം; സംഖ്യകൾ പട്ടികകളിലേതുപോലെ'), pts: all.map((name, i) => pt(name, i + 1)) }), L('Each dot is a hand-picked point near the middle of the plateau, not its outline.', 'ഓരോ ബിന്ദുവും പീഠഭൂമിയുടെ ഏകദേശം നടുക്കായി തിരഞ്ഞെടുത്ത ഒരു സ്ഥാനമാണ്; പീഠഭൂമിയുടെ അതിർത്തിയല്ല.'))}
<div>
<h2>${L('The Deccan and its parts', 'ഡെക്കാനും അതിന്റെ ഭാഗങ്ങളും')}</h2>
${pg.table(PH, ['Deccan Plateau', ...PARTS].map(row), 'wide')}
<ul class="key">
${pg.fx(['Maharashtra Plateau'], L(`<b>Maharashtra Plateau:</b> the northwestern Deccan, built of flat-lying Deccan Traps lava, with black cotton soil.`, `<b>മഹാരാഷ്ട്ര പീഠഭൂമി:</b> ഡെക്കാന്റെ വടക്കുപടിഞ്ഞാറൻ ഭാഗം; നിരപ്പായി കിടക്കുന്ന ഡെക്കാൻ ട്രാപ്പ് ലാവകൊണ്ടു രൂപപ്പെട്ടത്; പരുത്തിക്കൃഷിക്കു പറ്റിയ കറുത്ത മണ്ണ്.`), 'li')}
${pg.fx(['Mysore Plateau'], L(`<b>Mysore Plateau:</b> very old gneiss and granite with red soils, drained mainly by the Kaveri and its tributaries.`, `<b>മൈസൂർ പീഠഭൂമി:</b> വളരെ പഴക്കമുള്ള നൈസും ഗ്രാനൈറ്റും, ചെമ്മണ്ണ്; പ്രധാനമായും കാവേരിയും അതിന്റെ പോഷകനദികളുമാണ് ഇവിടത്തെ വെള്ളം ഒഴുക്കിക്കൊണ്ടുപോകുന്നത്.`), 'li')}
${pg.fx(['Telangana Plateau'], L(`<b>Telangana Plateau:</b> the lower, rolling northeastern Deccan, mostly 300–600 m, drained by the Godavari and Krishna.`, `<b>തെലങ്കാന പീഠഭൂമി:</b> ഡെക്കാന്റെ ഉയരം കുറഞ്ഞ, ഉയർന്നും താഴ്ന്നും കിടക്കുന്ന വടക്കുകിഴക്കൻ ഭാഗം; ഉയരം ഏറിയ പങ്കും 300–600 മീ; ഗോദാവരിയും കൃഷ്ണയുമാണ് ഇവിടത്തെ വെള്ളം ഒഴുക്കിക്കൊണ്ടുപോകുന്നത്.`), 'li')}
</ul>
</div>
</div>
<h2>${L('What stands at the edges of the Deccan', 'ഡെക്കാന്റെ അതിരുകളിൽ')}</h2>
<ul class="key">
${pg.fx(['Western Ghats'], L(`West: the ${a('Western Ghats')}, mostly 900–1,500 m.`, `പടിഞ്ഞാറ്: ${a('Western Ghats')}; ഉയരം ഏറിയ പങ്കും 900–1,500 മീ.`), 'li')}
${pg.fx(['Eastern Ghats'], L(`East: the ${a('Eastern Ghats')}, mostly 450–900 m, cut through by the Mahanadi, Godavari, Krishna and Kaveri.`, `കിഴക്ക്: ${a('Eastern Ghats')}; ഉയരം ഏറിയ പങ്കും 450–900 മീ; മഹാനദി, ഗോദാവരി, കൃഷ്ണ, കാവേരി എന്നീ നദികൾ ഇതിനെ മുറിച്ചു കടക്കുന്നു.`), 'li')}
${pg.fx(['Satpura Range', 'Deccan Plateau'], L(`North: the ${a('Satpura Range')}, mostly 500–1,000 m.`, `വടക്ക്: ${a('Satpura Range')}; ഉയരം ഏറിയ പങ്കും 500–1,000 മീ.`), 'li')}
${pg.fx(['Nilgiris'], L(`South: the ${a('Nilgiris')}, where the Western and Eastern Ghats meet and close the south end of the Deccan.`, `തെക്ക്: ${a('Nilgiris')}; ഇവിടെ പശ്ചിമഘട്ടവും പൂർവഘട്ടവും സംഗമിച്ച് ഡെക്കാന്റെ തെക്കേ അറ്റം അടയ്ക്കുന്നു.`), 'li')}
${pg.fx(['Bay of Bengal'], L(`Most of the Deccan drains to the Bay of Bengal because the plateau tilts east.`, `പീഠഭൂമി കിഴക്കോട്ടു ചരിഞ്ഞുകിടക്കുന്നതിനാൽ ഡെക്കാനിലെ വെള്ളത്തിന്റെ ഏറിയ പങ്കും ബംഗാൾ ഉൾക്കടലിലേക്കാണ് ഒഴുകുന്നത്.`), 'li')}
</ul>
<h2>${L('Other plateaus and uplands of India', 'ഇന്ത്യയിലെ മറ്റു പീഠഭൂമികളും ഉയർന്ന പ്രദേശങ്ങളും')}</h2>
${pg.table(PH, OTHER.map(row), 'wide')}
${pg.fx(['Malwa Plateau', 'Meghalaya Plateau', 'Deccan Plateau'], L(`The Malwa Plateau lies north of the Narmada and is built of the same Deccan Traps lava as Maharashtra. The Meghalaya Plateau is a detached block of the old peninsular plateau, cut off by the Garo–Rajmahal gap.`,
  `മാൾവ പീഠഭൂമി നർമദയ്ക്കു വടക്കാണ്; മഹാരാഷ്ട്രയിലേതുപോലെ ഡെക്കാൻ ട്രാപ്പ് ലാവകൊണ്ടാണ് ഇതും രൂപപ്പെട്ടത്. മേഘാലയ പീഠഭൂമി പഴയ ഉപദ്വീപീയ പീഠഭൂമിയിൽനിന്ന് വേർപെട്ട ഒരു ഭാഗമാണ്; ഗാരോ–രാജ്മഹൽ വിടവാണ് അതിനെ വേർതിരിക്കുന്നത്.`))}
<p class="note">${L('Areas marked “sources differ” depend on where a boundary is drawn. ', '“ഉറവിടങ്ങളിൽ വ്യത്യാസം” എന്നു കാണിച്ച വിസ്തീർണങ്ങൾ അതിർത്തി എവിടെ വരയ്ക്കുന്നു എന്നതിനെ ആശ്രയിച്ചിരിക്കുന്നു.')}</p>
`;
    pages.push(pg); }

  // ---------- 6. Hill stations ----------
  { const ranked = hillsWG.filter(p => hgt(p)).sort((x, y) => hgt(y) - hgt(x)), noH = hillsWG.filter(p => !hgt(p));
    const top = ranked[0], pg = Page('hill-stations-western-ghats.html', L('Hill stations of the Western Ghats with heights: ranked list', 'പശ്ചിമഘട്ടത്തിലെ സുഖവാസകേന്ദ്രങ്ങൾ: ഉയരവും പട്ടികയും'),
      L(`${ranked.length} hill stations of the Western Ghats ranked by height, from ${top.n} down, with state, district and sources, and Eastern Ghats stations for comparison.`,
        `പശ്ചിമഘട്ടത്തിലെ ${ranked.length} മലയോര സുഖവാസകേന്ദ്രങ്ങൾ ഉയരത്തിന്റെ ക്രമത്തിൽ, ${nm(top.n)} മുതൽ താഴേക്ക്: സംസ്ഥാനം, ജില്ല, ഉറവിടങ്ങൾ. താരതമ്യത്തിന് പൂർവഘട്ടത്തിലെ കേന്ദ്രങ്ങളും.`),
      L('Hill stations of the Western Ghats with heights', 'പശ്ചിമഘട്ടത്തിലെ മലയോര സുഖവാസകേന്ദ്രങ്ങളും അവയുടെ ഉയരവും'), L('Hill stations', 'സുഖവാസകേന്ദ്രങ്ങൾ'));
    LEARN.push([pg.file, L('Hill stations with heights', 'സുഖവാസകേന്ദ്രങ്ങളും ഉയരവും'), L('Ooty to Lonavala in order of height, state by state.', 'ഊട്ടി മുതൽ ലോണാവാല വരെ ഉയരത്തിന്റെ ക്രമത്തിൽ, സംസ്ഥാനം സഹിതം.')]);
    const hh = p => p.t === 'spot' ? esc(tx(p.h)) + dq(p.n) : esc(cl(F[p.n].elev)) + dq(p.n);
    const row = (p, i) => ({ rec: [p.n], cells: [...(i == null ? [] : [X(i + 1, 'rk')]), { h: nameCell(p.n), c: 'nm' }, { h: hh(p), c: 'hc' }, esc(sts(p.s)), V(F[p.n].where)] });
    const others = hillsOther.filter(p => hgt(p)).sort((x, y) => hgt(y) - hgt(x));
    const sec = ranked[1];
    pg.body = `
${pg.fx([top.n, sec.n, 'Munnar', 'Mahabaleshwar'], L(`<b>${esc(top.n)}</b> in the Nilgiris of Tamil Nadu, at ${esc(clause(F[top.n].elev))}, is the highest of the Western Ghats hill stations listed here, followed by <b>${esc(sec.n)}</b> at ${esc(clause(F[sec.n].elev))}. Munnar, Kerala's best-known hill station, is at 1,532 m, and Mahabaleshwar in Maharashtra is at 1,353 m.`,
  `തമിഴ്നാട്ടിലെ നീലഗിരിയിലുള്ള <b>${esc(nm(top.n))}</b> (${esc(cl(F[top.n].elev))}) ആണ് ഇവിടെ ഉൾപ്പെടുത്തിയ പശ്ചിമഘട്ട സുഖവാസകേന്ദ്രങ്ങളിൽ ഏറ്റവും ഉയരത്തിലുള്ളത്; തൊട്ടുപിന്നിൽ <b>${esc(nm(sec.n))}</b> (${esc(cl(F[sec.n].elev))}). കേരളത്തിലെ ഏറ്റവും പ്രശസ്തമായ സുഖവാസകേന്ദ്രമായ മൂന്നാർ 1,532 മീ ഉയരത്തിലാണ്; മഹാരാഷ്ട്രയിലെ മഹാബലേശ്വർ 1,353 മീ ഉയരത്തിലും.`), 'p', 'lead')}
<div class="split">
${fig(smap({ box: BOX_WG, title: L('Map of the hill stations of the Western Ghats, numbered by height', 'പശ്ചിമഘട്ടത്തിലെ സുഖവാസകേന്ദ്രങ്ങളുടെ ഭൂപടം; സംഖ്യ ഉയരത്തിന്റെ ക്രമത്തിൽ'), pts: ranked.map((p, i) => pt(p.n, i + 1)), names: STATE_LABELS() }), L('Numbers are the ranks in the table.', 'സംഖ്യകൾ പട്ടികയിലെ റാങ്കുകളാണ്.'))}
<div>
<h2>${L('Ranked by height', 'ഉയരത്തിന്റെ ക്രമത്തിൽ')}</h2>
${pg.table(L(['Rank', 'Hill station', 'Height', 'State', 'Where'], ['റാങ്ക്', 'സുഖവാസകേന്ദ്രം', 'ഉയരം', 'സംസ്ഥാനം', 'എവിടെ']), ranked.map(row))}
<p class="note">${L(`Heights are the published figures for the town or hilltop, as the sources give them. “Sources differ” means published figures for that place disagree. The rank is the order of the ${calc(ranked.length)} stations listed here, not an official rank.`,
  `പട്ടണത്തിന്റെയോ മലമുകളിന്റെയോ പ്രസിദ്ധീകരിച്ച ഉയരമാണ് നൽകിയിരിക്കുന്നത്, ഉറവിടങ്ങളിൽ ഉള്ളതുപോലെ. “ഉറവിടങ്ങളിൽ വ്യത്യാസം” എന്നാൽ ആ സ്ഥലത്തെക്കുറിച്ചുള്ള പ്രസിദ്ധീകരിച്ച കണക്കുകൾ തമ്മിൽ യോജിക്കുന്നില്ല എന്നർഥം. ഇവിടെ ഉൾപ്പെടുത്തിയ ${calc(ranked.length)} കേന്ദ്രങ്ങൾക്കിടയിലെ ക്രമമാണ് റാങ്ക്; ഔദ്യോഗിക റാങ്കല്ല.`)}</p>
</div>
</div>
${noH.length ? `<h2>${L('Hill stations with no sourced height', 'ഉറവിടമുള്ള ഉയരക്കണക്കില്ലാത്ത സുഖവാസകേന്ദ്രങ്ങൾ')}</h2>
<ul class="key">
${noH.map(p => pg.fx([p.n], `${nameCell(p.n)}, ${esc(sts(p.s))}: ${esc(tx(F[p.n].where))}`, 'li')).join('\n')}
</ul>` : ''}
<h2>${L('For comparison: hill stations off the Western Ghats', 'താരതമ്യത്തിന്: പശ്ചിമഘട്ടത്തിനു പുറത്തുള്ള സുഖവാസകേന്ദ്രങ്ങൾ')}</h2>
<p>${L('These lie in the same southern states, but their own records place them in the Eastern Ghats or on the plateau.', 'ഇവ ഇതേ ദക്ഷിണേന്ത്യൻ സംസ്ഥാനങ്ങളിലാണ്; എന്നാൽ ഇവയുടെ രേഖകൾ പ്രകാരം ഇവ പൂർവഘട്ടത്തിലോ പീഠഭൂമിയിലോ ആണ്.')}</p>
${pg.table(L(['Hill station', 'Height', 'State', 'Where'], ['സുഖവാസകേന്ദ്രം', 'ഉയരം', 'സംസ്ഥാനം', 'എവിടെ']), others.map(p => row(p, null)))}
`;
    pg.ranked = ranked; pages.push(pg); }

  // ---------- 7. Waterfalls and dams ----------
  { const falls = P.filter(p => p.t === 'falls'), dams = P.filter(p => p.t === 'dam');
    const spots = P.filter(p => p.t === 'spot' && p.cat === 'waterfall' && inWGState(p) && /^drop/.test(p.h || '')).sort((x, y) => num(y.h) - num(x.h));
    const pg = Page('waterfalls-dams-western-ghats.html', L('Waterfalls and dams of the Western Ghats: heights and rivers', 'പശ്ചിമഘട്ടത്തിലെ വെള്ളച്ചാട്ടങ്ങളും അണക്കെട്ടുകളും'),
      L(`${falls.length} waterfalls and ${dams.length} big dams on rivers that rise in the Western Ghats, from Jog Falls to the Idukki Dam: height, river, state and source for each.`,
        `പശ്ചിമഘട്ടത്തിൽ ഉത്ഭവിക്കുന്ന നദികളിലെ ${falls.length} വെള്ളച്ചാട്ടങ്ങളും ${dams.length} വലിയ അണക്കെട്ടുകളും, ജോഗ് വെള്ളച്ചാട്ടം മുതൽ ഇടുക്കി അണക്കെട്ട് വരെ: ഉയരം, നദി, സംസ്ഥാനം, ഉറവിടം.`),
      L('Waterfalls and dams on the rivers of the Western Ghats', 'പശ്ചിമഘട്ടത്തിലെ നദികളിലെ വെള്ളച്ചാട്ടങ്ങളും അണക്കെട്ടുകളും'), L('Waterfalls and dams', 'വെള്ളച്ചാട്ടങ്ങളും അണക്കെട്ടുകളും'));
    LEARN.push([pg.file, L('Waterfalls and dams', 'വെള്ളച്ചാട്ടങ്ങളും അണക്കെട്ടുകളും'), L('Jog, Dudhsagar and the big dams, each with its river and height.', 'ജോഗ്, ദൂധ്സാഗർ വെള്ളച്ചാട്ടങ്ങളും വലിയ അണക്കെട്ടുകളും; ഓരോന്നിന്റെയും നദിയും ഉയരവും.')]);
    const fRow = (p, i) => ({ rec: [p.n], cells: [X(i + 1, 'rk'), { h: nameCell(p.n), c: 'nm' }, { h: esc(tx(F[p.n].elev)) + dq(p.n), v: !est(p.n) }, V(F[p.n].rivers), esc(sts(p.s)), V(F[p.n].where)] });
    const dRow = (p, i) => ({ rec: [p.n], cells: [X(falls.length + i + 1, 'rk'), { h: nameCell(p.n), c: 'nm' }, { h: esc(tx(F[p.n].elev)) + dq(p.n), v: !est(p.n) }, V(F[p.n].rivers), V(F[p.n].area), esc(sts(p.s))] });
    const sRow = p => ({ rec: [p.n], cells: [{ h: nameCell(p.n), c: 'nm' }, { h: esc(tx(p.h.replace(/^drop /, ''))) + dq(p.n), c: 'hc' }, esc(sts(p.s)), V(F[p.n].where)] });
    pg.body = `
${pg.fx(['Jog Falls', 'Dudhsagar Falls', 'Idukki Dam'], L(`<b>Dudhsagar Falls</b> on the Goa–Karnataka border, about 310 m in four tiers on the Mandovi (sources differ; one gives 320 m), and <b>Jog Falls</b> in Karnataka, where the Sharavati drops about 253 m, are the tallest waterfalls in this data. The tallest dam in the tables is the <b>Idukki Dam</b> on the Periyar in Kerala, an arch dam 168.91 m high.`,
  `ഗോവ–കർണാടക അതിർത്തിയിൽ മണ്ഡോവി നദിയിലുള്ള <b>ദൂധ്സാഗർ വെള്ളച്ചാട്ടം</b> (നാലു തട്ടുകളിലായി ഏകദേശം 310 മീ; ഉറവിടങ്ങളിൽ വ്യത്യാസമുണ്ട്, ഒന്നിൽ 320 മീ), കർണാടകയിൽ ശരാവതി നദി ഏകദേശം 253 മീ താഴേക്കു പതിക്കുന്ന <b>ജോഗ് വെള്ളച്ചാട്ടം</b> എന്നിവയാണ് ഈ വിവരശേഖരത്തിലെ ഏറ്റവും ഉയരം കൂടിയ വെള്ളച്ചാട്ടങ്ങൾ. പട്ടികകളിലെ ഏറ്റവും ഉയരം കൂടിയ അണക്കെട്ട് കേരളത്തിൽ പെരിയാറിലുള്ള <b>ഇടുക്കി അണക്കെട്ട്</b> ആണ്: 168.91 മീ ഉയരമുള്ള ആർച്ച് ഡാം.`), 'p', 'lead')}
${pg.fx(['Kaveri', 'Krishna', 'Western Ghats'], L(`The falls and dams below are on rivers that rise in the Western Ghats, or on their tributaries. Many lie far out on the plateau, because the Kaveri and the Krishna cross the whole peninsula before they reach the sea.`,
  `താഴെയുള്ള വെള്ളച്ചാട്ടങ്ങളും അണക്കെട്ടുകളും പശ്ചിമഘട്ടത്തിൽ ഉത്ഭവിക്കുന്ന നദികളിലോ അവയുടെ പോഷകനദികളിലോ ആണ്. പലതും പീഠഭൂമിയിൽ ഏറെ ദൂരെയാണ്; കാവേരിയും കൃഷ്ണയും ഉപദ്വീപ് മുഴുവൻ കടന്നാണ് കടലിലെത്തുന്നത്.`))}
<div class="split">
${fig(smap({ box: [72.2, 7.8, 81.2, 19.2], title: L('Map of the waterfalls and dams in the tables, numbered', 'പട്ടികകളിലെ വെള്ളച്ചാട്ടങ്ങളുടെയും അണക്കെട്ടുകളുടെയും ഭൂപടം; ക്രമനമ്പർ സഹിതം'), rivers: ['Krishna', 'Kaveri', 'Bhima', 'Tungabhadra', 'Godavari'], pts: [...falls.map((p, i) => pt(p.n, i + 1)), ...dams.map((p, i) => pt(p.n, falls.length + i + 1, 'dam'))] }), L('Circles are waterfalls, squares are dams. Numbers match the tables.', 'വൃത്തങ്ങൾ വെള്ളച്ചാട്ടങ്ങൾ; ചതുരങ്ങൾ അണക്കെട്ടുകൾ. സംഖ്യകൾ പട്ടികകളിലെ ക്രമനമ്പറുകളാണ്.'))}
<div>
<h2>${L('Waterfalls', 'വെള്ളച്ചാട്ടങ്ങൾ')}</h2>
${pg.table(L(['No.', 'Waterfall', 'Height or drop', 'River', 'State', 'Where'], ['ക്രമ നം.', 'വെള്ളച്ചാട്ടം', 'ഉയരം / വീഴ്ച', 'നദി', 'സംസ്ഥാനം', 'എവിടെ']), falls.map(fRow))}
${pg.fx(['Jog Falls', 'Linganamakki'], L(`Jog Falls now runs full mainly when the spillway of the Linganamakki dam, 9 km upstream, is opened.`, `ജോഗ് വെള്ളച്ചാട്ടം ഇപ്പോൾ നിറഞ്ഞൊഴുകുന്നത് പ്രധാനമായും, നദിയിൽ 9 കി.മീ മുകളിലുള്ള ലിംഗനമക്കി അണക്കെട്ടിന്റെ സ്പിൽവേ തുറക്കുമ്പോഴാണ്.`), 'p', 'note')}
</div>
</div>
<h2>${L('Dams and reservoirs', 'അണക്കെട്ടുകളും ജലസംഭരണികളും')}</h2>
${pg.table(L(['No.', 'Dam', 'Dam wall', 'River', 'Reservoir', 'State'], ['ക്രമ നം.', 'അണക്കെട്ട്', 'അണക്കെട്ടിന്റെ ഉയരം', 'നദി', 'ജലസംഭരണി', 'സംസ്ഥാനം']), dams.map(dRow), 'wide')}
<p class="note">${L('For a dam the height is the height of the wall, not a height above sea level. A waterfall\'s figure is its drop unless the cell says otherwise.', 'അണക്കെട്ടിന് നൽകിയിരിക്കുന്നത് അണക്കെട്ടിന്റെ ഭിത്തിയുടെ ഉയരമാണ്; സമുദ്രനിരപ്പിൽനിന്നുള്ള ഉയരമല്ല. വെള്ളച്ചാട്ടത്തിന്റെ കണക്ക്, കളത്തിൽ മറ്റൊന്നു പറയുന്നില്ലെങ്കിൽ, വെള്ളം വീഴുന്ന ഉയരമാണ്.')}</p>
${spots.length ? `<h2>${L('More waterfalls in the Western Ghats states', 'പശ്ചിമഘട്ട സംസ്ഥാനങ്ങളിലെ മറ്റു വെള്ളച്ചാട്ടങ്ങൾ')}</h2>
<p>${L('Only falls with a sourced drop figure are listed, tallest first.', 'വീഴ്ചയുടെ ഉയരത്തിന് ഉറവിടമുള്ള കണക്കുള്ളവ മാത്രം; ഉയരം കൂടിയത് ആദ്യം.')}</p>
${pg.table(L(['Waterfall', 'Drop', 'State', 'Where'], ['വെള്ളച്ചാട്ടം', 'വീഴ്ച', 'സംസ്ഥാനം', 'എവിടെ']), spots.map(sRow))}` : ''}
`;
    pages.push(pg); }

  // ---------- 7b. Freshwater life (one report: IUCN 2011; records in data/freshwater.js) ----------
  // Every figure here is a field of a record in data/freshwater.js, which gives the page of the report it was read from. The wording is this
  // project's own. No species is named with a category: the report is a 2011 baseline and categories have changed since.
  { const pg = Page('freshwater-life-western-ghats.html', L('Freshwater life of the Western Ghats: IUCN 2011 baseline', 'പശ്ചിമഘട്ടത്തിലെ ശുദ്ധജല ജീവജാലങ്ങൾ: 2011-ലെ കണക്ക്'),
      L('Fishes, molluscs, dragonflies and water plants of Western Ghats rivers in the IUCN assessment of 2011: how many are threatened, the richest rivers and the threats.',
        'പശ്ചിമഘട്ട നദികളിലെ മത്സ്യങ്ങൾ, മൊളസ്കുകൾ, തുമ്പികൾ, ജലസസ്യങ്ങൾ: 2011-ലെ ഐ.യു.സി.എൻ. വിലയിരുത്തലിൽ ഭീഷണി നേരിടുന്നവ, സമ്പന്നമായ നദികൾ, പ്രധാന ഭീഷണികൾ.'),
      L('Freshwater life of the Western Ghats: what the IUCN assessment of 2011 found', 'പശ്ചിമഘട്ടത്തിലെ ശുദ്ധജല ജീവജാലങ്ങൾ: 2011-ലെ ഐ.യു.സി.എൻ. വിലയിരുത്തൽ കണ്ടെത്തിയത്'), L('Freshwater life', 'ശുദ്ധജല ജീവജാലങ്ങൾ'));
    LEARN.push([pg.file, L('Freshwater life: fishes, molluscs, dragonflies, water plants', 'ശുദ്ധജല ജീവജാലങ്ങൾ: മത്സ്യങ്ങൾ, മൊളസ്കുകൾ, തുമ്പികൾ, ജലസസ്യങ്ങൾ'), L('How many are threatened, which rivers are richest and what harms them, from one IUCN report. An old baseline, clearly marked.', 'ഭീഷണി നേരിടുന്നവ എത്ര, ഏറ്റവും സമ്പന്നമായ നദികൾ ഏവ, ദോഷം ചെയ്യുന്നത് എന്ത്: ഒരു ഐ.യു.സി.എൻ. റിപ്പോർട്ടിൽനിന്ന്. പഴയ കണക്കാണെന്ന് വ്യക്തമായി പറഞ്ഞിട്ടുണ്ട്.')]);
    pg.fw = true; pg.extra = [FWD.source.url, FWD.source.redlist];
    const fv = id => FW.get('fw:' + id).v, n_ = x => fmt(x), pc = x => x + '%';
    // a sentence or list item from report records (and, where a place is linked, that place's record), with the report pages after it
    const fw = (ids, html, tag = 'p', cls = '', places = []) => pg.fx([...ids.map(i => 'fw:' + i), ...places], `${html} <span class="pgs">(${ids.map(i => fwRef(i)).join('; ')})</span>`, tag, cls);
    const two = ` <span class="dq">(${L('the report gives both', 'റിപ്പോർട്ടിൽ രണ്ടും കാണാം')})</span>`;
    const redlist = L(`<a href="${FWD.source.redlist}">IUCN Red List</a>`, `<a href="${FWD.source.redlist}" lang="en">IUCN Red List</a>`);
    const lk = name => G || placeHref(name) === mapHref(name) ? a(name) : `${a(name)} ${m3d(name)}`;   // place page and 3D map (in Malayalam the name opens the map)
    const GROUPS = [['fishes', L('Fishes', 'മത്സ്യങ്ങൾ')], ['molluscs', L('Molluscs (snails, mussels)', 'മൊളസ്കുകൾ (ഒച്ചുകൾ, കക്കകൾ)')], ['odonates', L('Odonates (dragonflies, damselflies)', 'തുമ്പികൾ (കല്ലൻതുമ്പികൾ, സൂചിത്തുമ്പികൾ)')], ['plants', L('Aquatic plants', 'ജലസസ്യങ്ങൾ')]];
    const ALLG = L('All four groups', 'നാലു വിഭാഗങ്ങളും ചേർത്ത്');
    // 1. Red List counts
    const statusRows = [...GROUPS, ['all', ALLG]].map(([g, label]) => { const s = fv('status-' + g);
      return { rec: ['fw:status-' + g], cells: [{ h: esc(label), c: 'nm' }, n_(s.total), n_(s.CR), n_(s.EN), n_(s.VU), `<b>${n_(s.threatened)}</b>`, `<b>${pc(s.pctThreatened)}</b>`, n_(s.NT), n_(s.LC), n_(s.DD)] }; });
    // 2. endemism
    const ef = fv('endemic-fishes'), efo = fv('endemic-fishes-older'), em = fv('endemic-molluscs'), eo = fv('endemic-odonates'), ep = fv('endemic-plants');
    const endemicRows = [
      { rec: ['fw:endemic-fishes', 'fw:endemic-fishes-older'], cells: [{ h: esc(GROUPS[0][1]), c: 'nm' }, n_(ef.endemic), L(`${pc(ef.pct)} of ${n_(ef.of)}`, `${n_(ef.of)}-ൽ ${pc(ef.pct)}`),
        L(`${n_(ef.onlyInHotspot)} of them live only in the Western Ghats proper. An earlier chapter quotes ${pc(efo.pct)} from older studies.${two}`, `ഇവയിൽ ${n_(ef.onlyInHotspot)} എണ്ണം പശ്ചിമഘട്ട മലനിരയിൽ മാത്രം കാണുന്നവ. റിപ്പോർട്ടിന്റെ ആദ്യ അധ്യായത്തിൽ പഴയ പഠനങ്ങളിൽനിന്ന് ${pc(efo.pct)} എന്നും ഉദ്ധരിക്കുന്നുണ്ട്.${two}`)] },
      { rec: ['fw:endemic-molluscs'], cells: [{ h: esc(GROUPS[1][1]), c: 'nm' }, n_(em.endemic), pc(em.pct), L('Most of them live in the Western Ghats proper.', 'ഏറിയ പങ്കും പശ്ചിമഘട്ട മലനിരയിൽത്തന്നെയാണ്.')] },
      { rec: ['fw:endemic-odonates'], cells: [{ h: esc(GROUPS[2][1]), c: 'nm' }, L(`${n_(eo.endemicInAssessment)} counted in the assessment; ${n_(eo.endemicInLiterature)} quoted from earlier books and papers${two}`, `വിലയിരുത്തലിൽ എണ്ണിയത് ${n_(eo.endemicInAssessment)}; മുൻകാല ഗ്രന്ഥങ്ങളിൽനിന്ന് ഉദ്ധരിക്കുന്നത് ${n_(eo.endemicInLiterature)}${two}`), '',
        L(`${pc(eo.pctOfEndemicsOnlyInRivers)} of the endemic kinds live only in rivers and streams.`, `തദ്ദേശീയ ഇനങ്ങളിൽ ${pc(eo.pctOfEndemicsOnlyInRivers)} നദികളിലും അരുവികളിലും മാത്രം ജീവിക്കുന്നവ.`)] },
      { rec: ['fw:endemic-plants'], cells: [{ h: esc(GROUPS[3][1]), c: 'nm' }, n_(ep.endemic), L(`${pc(ep.pct)} of ${n_(ep.of)}`, `${n_(ep.of)}-ൽ ${pc(ep.pct)}`), ''] }];
    // 3. rivers. Whether a river is in a class is read from the "rivers" list of the record, not typed here.
    //    [name, Malayalam, names the records use, places on this map whose own record names the river]
    const RIV = [
      ['Periyar', 'പെരിയാർ', ['Periyar'], ['Idukki Dam', 'Periyar']], ['Pamba', 'പമ്പ', ['Pamba'], ['Periyar']], ['Bharathapuzha', 'ഭാരതപ്പുഴ', ['Bharathapuzha'], ['Palghat Gap', 'Silent Valley']],
      ['Chaliyar', 'ചാലിയാർ', ['Chaliyar'], ['Vavul Mala']], ['Meenachil', 'മീനച്ചിലാർ', ['Meenachil'], ['Illikkal Kallu']], ['Muvattupuzha', 'മൂവാറ്റുപുഴയാർ', ['Muvattupuzha'], []], ['Manimala', 'മണിമലയാർ', ['Manimala'], []],
      ['Karuvannur', 'കരുവന്നൂർ പുഴ', ['Karuvannur'], []], ['Kuttiyadi', 'കുറ്റ്യാടിപ്പുഴ', ['Kuttiyadi'], ['Kuttiady']], ['Valapattanam', 'വളപട്ടണം പുഴ', ['Valapattanam'], []], ['Netravati', 'നേത്രാവതി', ['Netravati'], ['Kumara Parvatha', 'Kudremukh']],
      ['Kabini (upper part)', 'കബിനി (മുകൾഭാഗം)', ['upper Kabini', 'Kabini'], ['Kabini Reservoir', 'Bandipur']], ['Kaveri (upper part; the report writes Cauvery)', 'കാവേരി (മുകൾഭാഗം)', ['upper Cauvery'], ['Kaveri']],
      ['Bhavani', 'ഭവാനി', ['Bhavani', 'upper Bhavani'], ['Nilgiris', 'Mukurthi']], ['Moyar', 'മോയാർ', ['Moyar'], ['Nilgiris', 'Bandipur']], ['Amaravati', 'അമരാവതി', ['Amaravati', 'upper Amaravati'], []], ['Vaippar (upper part)', 'വൈപ്പാർ (മുകൾഭാഗം)', ['upper Vaippar'], []]];
    const CLASSES = ['rich-all', 'endemic-all', 'threatened-all', 'kba-top'], YES = L('yes', 'ഉണ്ട്'), NO = `<span class="na">${L('not named', 'പേരില്ല')}</span>`;
    const riverRows = RIV.map(([en, mlv, keys, places]) => ({ rec: CLASSES.map(c => 'fw:' + c), cells: [{ h: esc(L(en, mlv)) + (G ? ` <span class="nat" lang="en">${esc(en.replace(/ \(.*/, ''))}</span>` : ''), c: 'nm' },
      ...CLASSES.map(c => FW.get('fw:' + c).rivers.some(r => keys.includes(r)) ? YES : NO), X(places.length ? places.map(lk).join(', ') : `<span class="na">${L('no matching place on this map', 'ഈ ഭൂപടത്തിൽ യോജിക്കുന്ന സ്ഥലമില്ല')}</span>`)] }));
    // 4. the places on the locator map, north to south. The last column restates the place's own record.
    const WHERE = L({ 'Jog Falls': ['Sharavati', 'The falls are on the Sharavati.'], 'Kudremukh': ['Tunga, Netravati', 'Its grasslands feed the Tunga, the Bhadra and the Netravati.'], 'Kumara Parvatha': ['Netravati', 'Source of the Kumaradhara, the main tributary of the Netravati.'],
      'Kaveri': ['Kaveri', 'The point where the map prints the river\'s name. The Kabini, Bhavani and Amaravati are among its tributaries.'], 'Kabini Reservoir': ['Kabini', 'A reservoir on the Kabini.'], 'Bandipur': ['Kabini, Moyar', 'The Kabini bounds it on the north and the Moyar on the south.'],
      'Kuttiady': ['Kuttiyadi', 'A town on the river.'], 'Nilgiris': ['Moyar, Bhavani', 'Both rivers drain these hills and feed the Kaveri.'], 'Vavul Mala': ['Chaliyar', 'The Chaliyar valley cuts its range off from the Nilgiris.'], 'Mukurthi': ['Bhavani', 'Its streams feed the Bhavani.'],
      'Silent Valley': ['Bharathapuzha', 'The Kunthipuzha, a tributary, flows through the park.'], 'Palghat Gap': ['Bharathapuzha', 'The river flows west through the gap.'], 'Athirappilly Falls': ['Chalakudy', 'The falls are on the Chalakudy.'],
      'Idukki Dam': ['Periyar', 'The dam stands on the Periyar.'], 'Illikkal Kallu': ['Meenachil', 'Streams from this peak form the river.'], 'Periyar': ['Periyar, Pamba', 'The tiger reserve holds the sources of both rivers.'] },
    { 'Jog Falls': ['ശരാവതി', 'വെള്ളച്ചാട്ടം ശരാവതി നദിയിലാണ്.'], 'Kudremukh': ['തുംഗ, നേത്രാവതി', 'ഇവിടത്തെ പുൽമേടുകളിൽനിന്നാണ് തുംഗ, ഭദ്ര, നേത്രാവതി നദികൾക്കു വെള്ളം കിട്ടുന്നത്.'], 'Kumara Parvatha': ['നേത്രാവതി', 'നേത്രാവതിയുടെ പ്രധാന പോഷകനദിയായ കുമാരധാരയുടെ ഉത്ഭവസ്ഥാനം.'],
      'Kaveri': ['കാവേരി', 'ഭൂപടത്തിൽ നദിയുടെ പേര് എഴുതിയിരിക്കുന്ന സ്ഥാനം. കബിനി, ഭവാനി, അമരാവതി എന്നിവ കാവേരിയുടെ പോഷകനദികളിൽപ്പെടുന്നു.'], 'Kabini Reservoir': ['കബിനി', 'കബിനി നദിയിലെ ജലസംഭരണി.'], 'Bandipur': ['കബിനി, മോയാർ', 'വടക്ക് കബിനിയും തെക്ക് മോയാറും അതിരിടുന്നു.'],
      'Kuttiady': ['കുറ്റ്യാടിപ്പുഴ', 'പുഴയോരത്തുള്ള പട്ടണം.'], 'Nilgiris': ['മോയാർ, ഭവാനി', 'രണ്ടു നദികളും ഈ മലകളിൽനിന്നൊഴുകി കാവേരിയിൽ ചേരുന്നു.'], 'Vavul Mala': ['ചാലിയാർ', 'ചാലിയാർ താഴ്‌വരയാണ് ഈ മലനിരയെ നീലഗിരിയിൽനിന്ന് വേർതിരിക്കുന്നത്.'], 'Mukurthi': ['ഭവാനി', 'ഇവിടത്തെ അരുവികൾ ഭവാനിയിൽ ചേരുന്നു.'],
      'Silent Valley': ['ഭാരതപ്പുഴ', 'പോഷകനദിയായ കുന്തിപ്പുഴ ഉദ്യാനത്തിലൂടെ ഒഴുകുന്നു.'], 'Palghat Gap': ['ഭാരതപ്പുഴ', 'നദി ഈ വിടവിലൂടെ പടിഞ്ഞാറോട്ടൊഴുകുന്നു.'], 'Athirappilly Falls': ['ചാലക്കുടിപ്പുഴ', 'വെള്ളച്ചാട്ടം ചാലക്കുടിപ്പുഴയിലാണ്.'],
      'Idukki Dam': ['പെരിയാർ', 'അണക്കെട്ട് പെരിയാറിലാണ്.'], 'Illikkal Kallu': ['മീനച്ചിലാർ', 'ഈ മലയിൽനിന്നുള്ള അരുവികൾ ചേർന്നാണ് നദി രൂപപ്പെടുന്നത്.'], 'Periyar': ['പെരിയാർ, പമ്പ', 'രണ്ടു നദികളുടെയും ഉത്ഭവസ്ഥാനങ്ങൾ ഈ കടുവാസങ്കേതത്തിലാണ്.'] });
    const SHAPE = { 'Kudremukh': 'peak', 'Kumara Parvatha': 'peak', 'Vavul Mala': 'peak', 'Mukurthi': 'peak', 'Palghat Gap': 'pass', 'Idukki Dam': 'dam', 'Kabini Reservoir': 'dam' };
    const wherePlaces = Object.keys(WHERE).map(n => byName.get(n)).sort((x, y) => y.lat - x.lat);
    const whereRows = wherePlaces.map((p, i) => ({ rec: [p.n], cells: [X(i + 1, 'rk'), { h: nameCell(p.n), c: 'nm' }, esc(WHERE[p.n][0]), esc(WHERE[p.n][1])] }));
    // 5. threats: share of all species in the group
    const T = id => fv('threat-' + id), cellp = x => x == null ? '' : pc(x);
    const THREATS = [
      ['pollution', L('Pollution', 'മലിനീകരണം'), L(`${pc(T('pollution').threatenedFishes)} of the threatened fishes. For fishes the largest source is household and town waste, then farm runoff (${pc(T('pollution').fishesAgricultural)}).`, `ഭീഷണി നേരിടുന്ന മത്സ്യങ്ങളിൽ ${pc(T('pollution').threatenedFishes)}. മത്സ്യങ്ങൾക്ക് ഏറ്റവും വലിയ ഉറവിടം വീടുകളിലെയും നഗരങ്ങളിലെയും മാലിന്യം; അതു കഴിഞ്ഞാൽ കൃഷിയിടങ്ങളിൽനിന്നുള്ള മലിനജലം (${pc(T('pollution').fishesAgricultural)}).`)],
      ['harvest', L('Fishing and harvesting', 'മീൻപിടിത്തവും ശേഖരണവും'), L('Fishing for food and the catch for the aquarium trade.', 'ഭക്ഷണത്തിനുള്ള മീൻപിടിത്തവും അലങ്കാരമത്സ്യ വ്യാപാരത്തിനുള്ള പിടിത്തവും.')],
      ['development', L('Housing and commercial building', 'പാർപ്പിട, വാണിജ്യ നിർമാണം'), L(`${pc(T('development').threatenedPlants)} of the threatened plants: the main threat to aquatic plants.`, `ഭീഷണി നേരിടുന്ന സസ്യങ്ങളിൽ ${pc(T('development').threatenedPlants)}: ജലസസ്യങ്ങൾക്കുള്ള പ്രധാന ഭീഷണി.`)],
      ['dams', L('Dams and other changes to flow', 'അണക്കെട്ടുകളും നീരൊഴുക്കിലെ മറ്റു മാറ്റങ്ങളും'), L(`${pc(T('dams').threatenedMolluscs)} of the threatened molluscs.`, `ഭീഷണി നേരിടുന്ന മൊളസ്കുകളിൽ ${pc(T('dams').threatenedMolluscs)}.`)],
      ['invasive', L('Invasive species', 'അധിനിവേശ ജീവജാതികൾ'), L(`${pc(T('invasive').threatenedFishes)} of the threatened fishes. The report names this as a major threat for fishes only.`, `ഭീഷണി നേരിടുന്ന മത്സ്യങ്ങളിൽ ${pc(T('invasive').threatenedFishes)}. മത്സ്യങ്ങൾക്കു മാത്രമാണ് റിപ്പോർട്ട് ഇതിനെ പ്രധാന ഭീഷണിയായി പറയുന്നത്.`)],
      ['farming', L('Farming and fish farming (apart from pollution)', 'കൃഷിയും മത്സ്യകൃഷിയും (മലിനീകരണം ഒഴികെ)'), ''],
      ['energy', L('Energy production and mining', 'ഊർജോൽപാദനവും ഖനനവും'), '']];
    const threatRows = THREATS.map(([id, label, what]) => ({ rec: ['fw:threat-' + id], cells: [{ h: esc(label), c: 'nm' }, ...GROUPS.map(([g]) => cellp(T(id)[g])), what] }));
    // 6. potential Key Biodiversity Areas
    const kb = fv('kba'), km = fv('kba-method'), kt = fv('kba-top'), pa = fv('protected-areas');
    const kbaRows = [...GROUPS.slice(0, 3), ['all', L('All three groups', 'മൂന്നു വിഭാഗങ്ങളും ചേർത്ത്')]].map(([g, label]) => ({ rec: ['fw:kba'], cells: [{ h: esc(label), c: 'nm' }, n_(kb[g].threatened), n_(kb[g].restrictedRange), `<b>${n_(kb[g].total)}</b>`] }));
    // 7. the categories in plain words (the report, p. 17, gives the three threatened ones; the rest are the usual IUCN meanings)
    const CATS = [
      ['EX', L('Extinct', 'വംശനാശം സംഭവിച്ചവ'), L('No individual is left alive anywhere.', 'ഒരെണ്ണം പോലും എവിടെയും ജീവനോടെ ശേഷിക്കുന്നില്ല.')],
      ['EW', L('Extinct in the Wild', 'വന്യതയിൽ വംശനാശം സംഭവിച്ചവ'), L('It survives only in captivity or in cultivation.', 'വളർത്തുകേന്ദ്രങ്ങളിലോ കൃഷിയിലോ മാത്രം ശേഷിക്കുന്നു.')],
      ['CR', L('Critically Endangered', 'ഗുരുതരമായ വംശനാശഭീഷണി നേരിടുന്നവ'), L('An extremely high risk of dying out in the wild.', 'പ്രകൃതിയിൽനിന്ന് ഇല്ലാതാകാൻ അത്യധികം സാധ്യത.')],
      ['EN', L('Endangered', 'വംശനാശഭീഷണി നേരിടുന്നവ'), L('A very high risk of dying out in the wild.', 'പ്രകൃതിയിൽനിന്ന് ഇല്ലാതാകാൻ വളരെ ഉയർന്ന സാധ്യത.')],
      ['VU', L('Vulnerable', 'വംശനാശ സാധ്യതയുള്ളവ'), L('A high risk of dying out in the wild.', 'പ്രകൃതിയിൽനിന്ന് ഇല്ലാതാകാൻ ഉയർന്ന സാധ്യത.')],
      ['NT', L('Near Threatened', 'ഭീഷണിയുടെ വക്കിലുള്ളവ'), L('Close to qualifying as threatened, or likely to qualify soon.', 'ഭീഷണി നേരിടുന്നവയുടെ പട്ടികയിൽ ഉൾപ്പെടാൻ അടുത്തെത്തിയവ.')],
      ['LC', L('Least Concern', 'ആശങ്കാജനകമല്ലാത്തവ'), L('Assessed and found not to be near any threatened category. Often widespread.', 'വിലയിരുത്തിയപ്പോൾ ഭീഷണിയുടെ അടുത്തെങ്ങുമില്ലെന്നു കണ്ടവ. പലതും വ്യാപകമായി കാണുന്നവ.')],
      ['DD', L('Data Deficient', 'വിവരങ്ങൾ അപര്യാപ്തമായവ'), L('Too little is known to judge the risk. It does not mean the species is safe.', 'അപകടസാധ്യത നിർണയിക്കാൻ വേണ്ടത്ര വിവരമില്ല. ജീവജാതി സുരക്ഷിതമാണെന്ന് ഇതിന് അർഥമില്ല.')]];
    const CATS_EN = { EX: 'Extinct', EW: 'Extinct in the Wild', CR: 'Critically Endangered', EN: 'Endangered', VU: 'Vulnerable', NT: 'Near Threatened', LC: 'Least Concern', DD: 'Data Deficient' };
    const catRows = CATS.map(([code, name, what]) => ({ rec: ['fw:categories'], cells: [{ h: `<b>${code}</b> ${esc(name)}${G ? ` <span class="nat" lang="en">${esc(CATS_EN[code])}</span>` : ''}`, c: 'nm' }, what] }));
    const sc = fv('scope'), ov = fv('overall'), sf = fv('status-fishes'), sm = fv('status-molluscs'), sa = fv('status-all'), eft = fv('endemic-fishes-threat'), oc = fv('odonate-count'), ra = fv('rich-all'), ea = fv('endemic-all'), ta = fv('threatened-all'),
      rf = fv('rich-fishes'), efr = fv('endemic-fishes-rivers'), rm = fv('rich-molluscs'), ro = fv('rich-odonates'), rp = fv('rich-plants'), ppl = fv('people'), tp = fv('threat-pollution');
    const SOUTH_BOX = [73.9, 8.0, 78.5, 14.7];
    pg.body = `
${fw(['published', 'scope', 'overall', 'status-fishes', 'endemic-fishes-threat', 'rich-all'], L(`In ${fv('published').year} the International Union for Conservation of Nature (IUCN) and the Zoo Outreach Organisation published an assessment of freshwater life in the rivers that rise in the Western Ghats. It covered <b>${n_(sc.all)}</b> kinds of fishes, molluscs, dragonflies and damselflies, and aquatic plants. Of those with enough data to judge, <b>${pc(ov.pctThreatened)}</b> (${n_(ov.threatened)}) were threatened with extinction. Fishes were worst off: ${pc(sf.pctThreatened)} threatened (${n_(sf.threatened)} of ${n_(sf.total)} assessed), and ${pc(eft.pct)} of the fishes found nowhere else. The rivers with the most species, and the most threatened species, were in the south: in Kerala, southern Karnataka and western Tamil Nadu.`,
  `പശ്ചിമഘട്ടത്തിൽ ഉത്ഭവിക്കുന്ന നദികളിലെ ശുദ്ധജല ജീവജാലങ്ങളെക്കുറിച്ചുള്ള ഒരു വിലയിരുത്തൽ ${fv('published').year}-ൽ അന്താരാഷ്ട്ര പ്രകൃതിസംരക്ഷണ സംഘടനയും (ഐ.യു.സി.എൻ.) സൂ ഔട്ട്റീച്ച് ഓർഗനൈസേഷനും ചേർന്നു പ്രസിദ്ധീകരിച്ചു. മത്സ്യങ്ങൾ, മൊളസ്കുകൾ, തുമ്പികൾ, ജലസസ്യങ്ങൾ എന്നിവയിലായി <b>${n_(sc.all)}</b> ജീവജാതികളെയാണ് അതിൽ പരിശോധിച്ചത്. വേണ്ടത്ര വിവരങ്ങളുള്ളവയിൽ <b>${pc(ov.pctThreatened)}</b> (${n_(ov.threatened)} എണ്ണം) വംശനാശഭീഷണി നേരിടുന്നതായി കണ്ടു. ഏറ്റവും മോശം അവസ്ഥ മത്സ്യങ്ങളുടേതാണ്: ${pc(sf.pctThreatened)} ഭീഷണിയിൽ (വിലയിരുത്തിയ ${n_(sf.total)}-ൽ ${n_(sf.threatened)}); മറ്റെങ്ങും കാണാത്ത മത്സ്യങ്ങളിൽ ${pc(eft.pct)}. ഏറ്റവും കൂടുതൽ ജീവജാതികളും ഭീഷണി നേരിടുന്നവയും ഉള്ള നദികൾ തെക്കാണ്: കേരളത്തിലും തെക്കൻ കർണാടകയിലും പടിഞ്ഞാറൻ തമിഴ്നാട്ടിലും.`), 'p', 'lead')}
<div class="base">
<h2>${L('Read this first: an old baseline', 'ആദ്യം ഇതു വായിക്കുക: ഇതൊരു പഴയ കണക്കാണ്')}</h2>
${fw(['published', 'workshops'], L(`<b>These figures are a baseline, not today's position.</b> The report was published in ${fv('published').year} and its assessments were made at workshops in ${fv('workshops').year}. It shows what was known then.`,
  `<b>ഈ കണക്കുകൾ ഒരു അടിസ്ഥാനരേഖയാണ്; ഇന്നത്തെ സ്ഥിതിയല്ല.</b> റിപ്പോർട്ട് പ്രസിദ്ധീകരിച്ചത് ${fv('published').year}-ലാണ്; അതിലെ വിലയിരുത്തലുകൾ നടന്നത് ${fv('workshops').year}-ലെ ശിൽപശാലകളിലും. അന്ന് അറിയാമായിരുന്ന കാര്യങ്ങളാണ് ഇതിലുള്ളത്.`))}
<p>${L(`<b>The status of species has changed since.</b> Species have been assessed again, new species have been described and some scientific names have changed. So this page gives counts only and does not state the category of any single species. To find the status of a species today, look it up on the live ${redlist}.`,
  `<b>അതിനുശേഷം ജീവജാതികളുടെ പദവികൾ മാറിയിട്ടുണ്ട്.</b> പലതിനെയും വീണ്ടും വിലയിരുത്തി, പുതിയ ജീവജാതികളെ കണ്ടെത്തി, ചില ശാസ്ത്രനാമങ്ങൾ മാറി. അതിനാൽ ഈ പേജിൽ എണ്ണങ്ങൾ മാത്രമേയുള്ളൂ; ഒരു ജീവജാതിയുടെയും പദവി ഇവിടെ പറയുന്നില്ല. ഒരു ജീവജാതിയുടെ ഇന്നത്തെ പദവി അറിയാൻ ഐ.യു.സി.എൻ. റെഡ് ലിസ്റ്റിന്റെ വെബ്സൈറ്റിൽ (${redlist}) നോക്കുക.`)}</p>
${fw(['survey-bias'], L(`<b>The southern lead is partly a matter of where people have looked.</b> The report says so itself: it puts the lower numbers recorded in the northern Ghats down mainly to too few surveys of the rivers there, and warns that maps of species numbers can simply follow survey effort.`,
  `<b>തെക്കൻ ഭാഗത്തിന്റെ മുൻതൂക്കം ഭാഗികമായി സർവേകൾ നടന്ന ഇടങ്ങളെ ആശ്രയിച്ചാണ്.</b> റിപ്പോർട്ടുതന്നെ ഇതു പറയുന്നു: വടക്കൻ പശ്ചിമഘട്ടത്തിൽ രേഖപ്പെടുത്തിയ എണ്ണം കുറയാൻ പ്രധാന കാരണം അവിടത്തെ നദികളിൽ വേണ്ടത്ര സർവേകൾ നടക്കാത്തതാണെന്നും, ജീവജാതികളുടെ എണ്ണം കാണിക്കുന്ന ഭൂപടങ്ങൾ സർവേകളുടെ തോതിനെ പിന്തുടരാമെന്നും അതു മുന്നറിയിപ്പു നൽകുന്നു.`))}
</div>
<h2>${L('What was assessed', 'വിലയിരുത്തിയത് എന്തെല്ലാം')}</h2>
<ul class="key">
${fw(['scope', 'plant-families'], L(`Four groups: ${n_(sc.fishes)} fishes; ${n_(sc.molluscs)} molluscs (snails and mussels); ${n_(sc.odonates)} odonates (dragonflies and damselflies); and ${n_(sc.plants)} aquatic plants, taken from ${n_(fv('plant-families').families)} chosen plant families.`,
  `നാലു വിഭാഗങ്ങൾ: ${n_(sc.fishes)} മത്സ്യങ്ങൾ; ${n_(sc.molluscs)} മൊളസ്കുകൾ (ഒച്ചുകളും കക്കകളും); ${n_(sc.odonates)} തുമ്പികൾ (കല്ലൻതുമ്പികളും സൂചിത്തുമ്പികളും); തിരഞ്ഞെടുത്ത ${n_(fv('plant-families').families)} സസ്യകുടുംബങ്ങളിൽനിന്ന് ${n_(sc.plants)} ജലസസ്യങ്ങൾ.`), 'li')}
${fw(['area'], L(`The area is wider than the hills. Every river system that begins in the Western Ghats is followed to the sea, so the whole of the Krishna, Godavari, Kaveri and Tapi systems is counted.`,
  `മലനിരയെക്കാൾ വിശാലമാണ് പഠനപ്രദേശം. പശ്ചിമഘട്ടത്തിൽ തുടങ്ങുന്ന ഓരോ നദീവ്യൂഹത്തെയും കടൽ വരെ പിന്തുടരുന്നു; അതിനാൽ കൃഷ്ണ, ഗോദാവരി, കാവേരി, താപി നദീവ്യൂഹങ്ങൾ മുഴുവനായും ഇതിൽപ്പെടും.`), 'li')}
${fw(['sub-basins'], L(`Each species was mapped to the river sub-basins it lives in. There are ${n_(fv('sub-basins').subBasins)} sub-basins in the area.`, `ഓരോ ജീവജാതിയെയും അതു ജീവിക്കുന്ന ഉപനദീതടങ്ങളിൽ ഭൂപടത്തിൽ രേഖപ്പെടുത്തി. പഠനപ്രദേശത്ത് ${n_(fv('sub-basins').subBasins)} ഉപനദീതടങ്ങളുണ്ട്.`), 'li')}
${fw(['experts'], L(`More than ${n_(fv('experts').experts)} experts took part, and the assessments were reviewed at workshops.`, `${n_(fv('experts').experts)}-ലധികം വിദഗ്ധർ പങ്കെടുത്തു; വിലയിരുത്തലുകൾ ശിൽപശാലകളിൽ പുനഃപരിശോധിച്ചു.`), 'li')}
${fw(['people'], L(`Why it matters to people: the report says the Ghats directly supply about ${n_(ppl.direct)} million people with drinking water, irrigation and hydropower, and that the wider region these rivers cross supports about ${n_(ppl.wider)} million.`,
  `ജനങ്ങൾക്ക് ഇതിന്റെ പ്രാധാന്യം: പശ്ചിമഘട്ടം ഏകദേശം ${n_(ppl.direct)} ദശലക്ഷം പേർക്ക് കുടിവെള്ളവും ജലസേചനവും ജലവൈദ്യുതിയും നേരിട്ടു നൽകുന്നുവെന്നും, ഈ നദികൾ ഒഴുകുന്ന വിശാല പ്രദേശം ഏകദേശം ${n_(ppl.wider)} ദശലക്ഷം പേരെ താങ്ങിനിർത്തുന്നുവെന്നും റിപ്പോർട്ട് പറയുന്നു.`), 'li')}
</ul>
<h2>${L('How many are threatened, group by group', 'ഭീഷണി നേരിടുന്നവ എത്ര: വിഭാഗം തിരിച്ച്')}</h2>
<p>${L('The letters are Red List categories, explained at the foot of the page. Threatened means the three categories CR, EN and VU together.', 'അക്ഷരങ്ങൾ റെഡ് ലിസ്റ്റ് വിഭാഗങ്ങളുടെ ചുരുക്കപ്പേരുകളാണ്; വിശദീകരണം പേജിന്റെ ഒടുവിലുണ്ട്. CR, EN, VU എന്നീ മൂന്നു വിഭാഗങ്ങളും ചേർന്നതാണ് “ഭീഷണി നേരിടുന്നവ”.')}</p>
${pg.table(L(['Group', 'Assessed', 'CR', 'EN', 'VU', 'Threatened', 'Share threatened', 'NT', 'LC', 'DD'], ['വിഭാഗം', 'വിലയിരുത്തിയവ', 'CR', 'EN', 'VU', 'ഭീഷണി നേരിടുന്നവ', 'ഭീഷണി നേരിടുന്നവയുടെ ശതമാനം', 'NT', 'LC', 'DD']), statusRows, 'wide')}
<ul class="key">
${fw(['status-all', 'overall'], L(`The share threatened is worked out over the species with enough data, so the Data Deficient ones are left out of the sum. None of the ${n_(sa.total)} was assessed as Extinct or Extinct in the Wild.`,
  `ഭീഷണി നേരിടുന്നവയുടെ ശതമാനം കണക്കാക്കുന്നത് വേണ്ടത്ര വിവരങ്ങളുള്ള ജീവജാതികളെ മാത്രം അടിസ്ഥാനമാക്കിയാണ്; വിവരങ്ങൾ അപര്യാപ്തമായവയെ (DD) കണക്കിൽ ഉൾപ്പെടുത്തിയിട്ടില്ല. ${n_(sa.total)} ജീവജാതികളിൽ ഒന്നിനെയും വംശനാശം സംഭവിച്ചതായോ വന്യതയിൽ വംശനാശം സംഭവിച്ചതായോ വിലയിരുത്തിയിട്ടില്ല.`), 'li')}
${fw(['overall'], L(`A further ${pc(ov.pctNearThreatened)} were Near Threatened. ${n_(ov.dataDeficient)} were Data Deficient; in the two invertebrate groups, molluscs and odonates, the share was ${pc(ov.pctDataDeficientInvertebrates)} on average. Many Data Deficient species are known only from old records, and the report expects many of them to prove threatened.`,
  `മറ്റൊരു ${pc(ov.pctNearThreatened)} ഭീഷണിയുടെ വക്കിലുള്ളവയാണ് (NT). ${n_(ov.dataDeficient)} എണ്ണം വിവരങ്ങൾ അപര്യാപ്തമായവ (DD); നട്ടെല്ലില്ലാത്ത രണ്ടു വിഭാഗങ്ങളിൽ (മൊളസ്കുകൾ, തുമ്പികൾ) ഇതു ശരാശരി ${pc(ov.pctDataDeficientInvertebrates)}. ഇവയിൽ പലതും പഴയ രേഖകളിൽനിന്നു മാത്രം അറിയപ്പെടുന്നവയാണ്; പലതും ഭീഷണി നേരിടുന്നവയാകാമെന്ന് റിപ്പോർട്ട് കരുതുന്നു.`), 'li')}
</ul>
<h2>${L('Found nowhere else: endemic species', 'മറ്റെങ്ങും കാണാത്തവ: തദ്ദേശീയ ജീവജാതികൾ')}</h2>
<p>${L('Endemic here means living only in the area the report covers.', 'റിപ്പോർട്ട് ഉൾക്കൊള്ളുന്ന പ്രദേശത്തു മാത്രം ജീവിക്കുന്നവയെയാണ് ഇവിടെ തദ്ദേശീയം എന്നു പറയുന്നത്.')}</p>
${pg.table(L(['Group', 'Endemic species', 'Share of the group', 'Note'], ['വിഭാഗം', 'തദ്ദേശീയ ജീവജാതികൾ', 'വിഭാഗത്തിലെ പങ്ക്', 'കുറിപ്പ്']), endemicRows)}
${fw(['endemic-fishes-threat'], L(`The endemic fishes carry most of the risk. ${pc(eft.pct)} of those with enough data (${n_(eft.threatened)} species) were threatened and another ${n_(eft.dataDeficient)} were Data Deficient. Of the ${n_(eft.allThreatened)} threatened fishes, all but one were endemic.`,
  `അപകടസാധ്യതയുടെ ഏറിയ പങ്കും തദ്ദേശീയ മത്സ്യങ്ങൾക്കാണ്. വേണ്ടത്ര വിവരങ്ങളുള്ളവയിൽ ${pc(eft.pct)} (${n_(eft.threatened)} ജീവജാതികൾ) ഭീഷണി നേരിടുന്നു; മറ്റൊരു ${n_(eft.dataDeficient)} എണ്ണം വിവരങ്ങൾ അപര്യാപ്തമായവ. ഭീഷണി നേരിടുന്ന ${n_(eft.allThreatened)} മത്സ്യങ്ങളിൽ ഒന്നൊഴികെ എല്ലാം തദ്ദേശീയമാണ്.`))}
<h2>${L('The rivers the report names as richest', 'ഏറ്റവും സമ്പന്നമെന്നു റിപ്പോർട്ട് പറയുന്ന നദികൾ')}</h2>
${fw(['rich-all', 'endemic-all', 'threatened-all', 'kba-top'], L(`The report counts species in each sub-basin and names the rivers in the top class of each map. For fishes, molluscs and odonates together, the richest sub-basins hold ${ra.topClass} species, the ones with most endemics ${ea.topClass} endemic species, and the ones with most threatened species ${ta.topClass}. The sub-basins that best fit the tests for a Key Biodiversity Area hold ${kt.topClassAll} qualifying species. Aquatic plants are left out of these combined counts, because not every plant could be mapped to a sub-basin.`,
  `ഓരോ ഉപനദീതടത്തിലെയും ജീവജാതികളെ റിപ്പോർട്ട് എണ്ണുകയും, ഓരോ ഭൂപടത്തിലെയും ഏറ്റവും ഉയർന്ന ശ്രേണിയിൽ വരുന്ന നദികളുടെ പേരു പറയുകയും ചെയ്യുന്നു. മത്സ്യങ്ങളും മൊളസ്കുകളും തുമ്പികളും ചേർത്ത്, ഏറ്റവും സമ്പന്നമായ ഉപനദീതടങ്ങളിൽ ${ra.topClass} ജീവജാതികളുണ്ട്; തദ്ദേശീയ ജീവജാതികൾ ഏറ്റവും കൂടുതലുള്ളവയിൽ ${ea.topClass}; ഭീഷണി നേരിടുന്നവ ഏറ്റവും കൂടുതലുള്ളവയിൽ ${ta.topClass}. പ്രധാന ജൈവവൈവിധ്യ മേഖലയുടെ മാനദണ്ഡങ്ങൾ ഏറ്റവും നന്നായി പാലിക്കുന്ന ഉപനദീതടങ്ങളിൽ യോഗ്യതയുള്ള ${kt.topClassAll} ജീവജാതികളുണ്ട്. എല്ലാ സസ്യങ്ങളെയും ഉപനദീതടം തിരിച്ചു രേഖപ്പെടുത്താൻ കഴിയാത്തതിനാൽ ജലസസ്യങ്ങളെ ഈ സംയുക്ത കണക്കുകളിൽ ചേർത്തിട്ടില്ല.`))}
<div class="split">
${fig(smap({ box: SOUTH_BOX, title: L('Map of the southern Western Ghats with numbered places on the rivers the report names', 'തെക്കൻ പശ്ചിമഘട്ടത്തിന്റെ ഭൂപടം: റിപ്പോർട്ടിൽ പേരുള്ള നദികളിലെ സ്ഥലങ്ങൾ ക്രമനമ്പർ സഹിതം'), rivers: ['Kaveri', 'Tungabhadra', 'Krishna'], pts: wherePlaces.map((p, i) => pt(p.n, i + 1, SHAPE[p.n])), names: [{ t: 'Karnataka', lat: 13.6, lon: 76.6 }, { t: 'Kerala', lat: 9.0, lon: 75.2 }, { t: 'Tamil Nadu', lat: 10.2, lon: 77.75 }].map(q => ({ ...q, t: sts(q.t) })) }),   // layout only: where the state names are printed
  L('Numbers match the second table. Each mark is a place in this map\'s data whose own record names the river; it is not the river\'s source or mouth, and it is not a species record. Of these rivers only the Kaveri is drawn as a line.', 'സംഖ്യകൾ രണ്ടാമത്തെ പട്ടികയിലെ ക്രമനമ്പറുകളാണ്. ഓരോ അടയാളവും ഈ ഭൂപടത്തിന്റെ വിവരശേഖരത്തിലുള്ള ഒരു സ്ഥലമാണ്; ആ സ്ഥലത്തിന്റെ രേഖയിൽ നദിയുടെ പേരുണ്ട്. അത് നദിയുടെ ഉത്ഭവസ്ഥാനമോ പതനസ്ഥാനമോ അല്ല; ജീവജാതിയെ കണ്ട ഇടവുമല്ല. ഈ നദികളിൽ കാവേരി മാത്രമാണ് വരയായി കാണിച്ചിരിക്കുന്നത്.'))}
<div>
<p>${L('Yes means the report names the river in the top class of that map.', '“ഉണ്ട്” എന്നാൽ ആ ഭൂപടത്തിലെ ഏറ്റവും ഉയർന്ന ശ്രേണിയിൽ റിപ്പോർട്ട് ആ നദിയുടെ പേരു പറയുന്നു എന്നർഥം.')}</p>
${pg.table(L(['River', 'Most species', 'Most endemic species', 'Most threatened species', 'Best fit for a Key Biodiversity Area', 'On this site'], ['നദി', 'ഏറ്റവും കൂടുതൽ ജീവജാതികൾ', 'ഏറ്റവും കൂടുതൽ തദ്ദേശീയ ജീവജാതികൾ', 'ഭീഷണി നേരിടുന്നവ ഏറ്റവും കൂടുതൽ', 'പ്രധാന ജൈവവൈവിധ്യ മേഖലയ്ക്ക് ഏറ്റവും യോജിച്ചവ', 'ഈ സൈറ്റിൽ']), riverRows, 'wide')}
</div>
</div>
<h2>${L('Where these rivers are on this site', 'ഈ നദികൾ ഈ സൈറ്റിൽ എവിടെ')}</h2>
<p>${L('The map\'s data has no record of its own for most of these rivers. These are the places whose records name them, north to south. Each name opens its place page where there is one; the small link opens the place on the map.', 'ഈ നദികളിൽ മിക്കതിനും ഭൂപടത്തിന്റെ വിവരശേഖരത്തിൽ സ്വന്തമായ രേഖയില്ല. അവയുടെ പേരു പറയുന്ന രേഖകളുള്ള സ്ഥലങ്ങളാണ് താഴെ, വടക്കുനിന്ന് തെക്കോട്ട്. ഓരോ പേരും ത്രിമാന ഭൂപടത്തിൽ ആ സ്ഥലം തുറക്കും.')}</p>
${pg.table(L(['No.', 'Place', 'River or rivers', 'What the place\'s record says'], ['നമ്പർ', 'സ്ഥലം', 'നദി / നദികൾ', 'സ്ഥലത്തിന്റെ രേഖയിൽ പറയുന്നത്']), whereRows)}
<h2>${L('Group by group', 'ഓരോ വിഭാഗത്തിലും')}</h2>
<ul class="key">
${fw(['rich-fishes'], L(`<b>Fishes.</b> The richest sub-basins hold ${rf.topClass} fish species: the Periyar, Chalakudy, Bharathapuzha, Pamba and Chaliyar, and the upper Kaveri, Pambar, Moyar and Bhavani. The upper Tunga, Bhadra, Krishna and Bhima come next with ${rf.nextClass}. The Periyar, Chalakudy and Pambar have the most threatened fishes. On this site the Chalakudy is at ${lk('Athirappilly Falls')}.`,
  `<b>മത്സ്യങ്ങൾ.</b> ഏറ്റവും സമ്പന്നമായ ഉപനദീതടങ്ങളിൽ ${rf.topClass} മത്സ്യജാതികളുണ്ട്: പെരിയാർ, ചാലക്കുടിപ്പുഴ, ഭാരതപ്പുഴ, പമ്പ, ചാലിയാർ; കാവേരിയുടെ മുകൾഭാഗം, പാമ്പാർ, മോയാർ, ഭവാനി. തൊട്ടുപിന്നിൽ ${rf.nextClass} ജീവജാതികളുമായി തുംഗ, ഭദ്ര, കൃഷ്ണ, ഭീമ നദികളുടെ മുകൾഭാഗങ്ങൾ. ഭീഷണി നേരിടുന്ന മത്സ്യങ്ങൾ ഏറ്റവും കൂടുതൽ പെരിയാറിലും ചാലക്കുടിപ്പുഴയിലും പാമ്പാറിലുമാണ്. ഈ സൈറ്റിൽ ചാലക്കുടിപ്പുഴ കാണാവുന്നത്: ${lk('Athirappilly Falls')}.`), 'li', '', ['Athirappilly Falls'])}
${fw(['endemic-fishes-rivers'], L(`<b>Endemic fishes.</b> The top class is ${efr.topClass} endemic species in a sub-basin: the Chaliyar, Bharathapuzha, Chalakudy, Periyar and Pamba, and the upper Bhavani, Tambraparni and Kaveri.`,
  `<b>തദ്ദേശീയ മത്സ്യങ്ങൾ.</b> ഏറ്റവും ഉയർന്ന ശ്രേണി ഒരു ഉപനദീതടത്തിൽ ${efr.topClass} തദ്ദേശീയ ജീവജാതികളാണ്: ചാലിയാർ, ഭാരതപ്പുഴ, ചാലക്കുടിപ്പുഴ, പെരിയാർ, പമ്പ; ഭവാനി, താമ്രപർണി, കാവേരി എന്നിവയുടെ മുകൾഭാഗങ്ങൾ.`), 'li')}
${fw(['rich-molluscs'], L(`<b>Molluscs.</b> The pattern is the other way round. The richest sub-basins, with ${rm.topClass} species, are in the north of the area: the Purna, Wardha, lower Narmada and Manjira, and the upper Krishna and Bhima. The most threatened molluscs, ${n_(rm.threatenedPerSubBasin)} in a sub-basin, are in the Tunga and Varada, the Sharavati and the Savitri. None is recorded in the southern Ghats. The report puts both findings down to where molluscs have been studied. On this site the Sharavati is at ${lk('Jog Falls')} and the Tunga at ${lk('Kudremukh')}.`,
  `<b>മൊളസ്കുകൾ.</b> ഇവിടെ ചിത്രം നേരെ മറിച്ചാണ്. ${rm.topClass} ജീവജാതികളുള്ള ഏറ്റവും സമ്പന്നമായ ഉപനദീതടങ്ങൾ പഠനപ്രദേശത്തിന്റെ വടക്കാണ്: പൂർണ, വർധ, നർമദയുടെ താഴ്ഭാഗം, മഞ്ജീര; കൃഷ്ണയുടെയും ഭീമയുടെയും മുകൾഭാഗങ്ങൾ. ഭീഷണി നേരിടുന്ന മൊളസ്കുകൾ ഏറ്റവും കൂടുതൽ (ഒരു ഉപനദീതടത്തിൽ ${n_(rm.threatenedPerSubBasin)}) തുംഗ, വരദ, ശരാവതി, സാവിത്രി നദികളിലാണ്. തെക്കൻ പശ്ചിമഘട്ടത്തിൽ ഒന്നും രേഖപ്പെടുത്തിയിട്ടില്ല. മൊളസ്കുകളെക്കുറിച്ചു പഠനം നടന്ന ഇടങ്ങളാണ് ഈ രണ്ടു ഫലങ്ങൾക്കും കാരണമെന്നു റിപ്പോർട്ട് പറയുന്നു. ഈ സൈറ്റിൽ ശരാവതി: ${lk('Jog Falls')}; തുംഗ: ${lk('Kudremukh')}.`), 'li', '', ['Jog Falls', 'Kudremukh'])}
${fw(['rich-odonates'], L(`<b>Dragonflies and damselflies.</b> The richest sub-basins, with ${ro.topClass} species, are in southern Karnataka and northern Kerala.`, `<b>തുമ്പികൾ.</b> ${ro.topClass} ജീവജാതികളുള്ള ഏറ്റവും സമ്പന്നമായ ഉപനദീതടങ്ങൾ തെക്കൻ കർണാടകയിലും വടക്കൻ കേരളത്തിലുമാണ്.`), 'li')}
${fw(['rich-plants'], L(`<b>Aquatic plants.</b> Two areas stand out: ${rp.southClass} species in Kerala and Tamil Nadu (the Chaliyar, Bhavani, Kabini, Periyar and Pamba systems), and ${rp.konkanClass} from the Shastri river to the Kali river in southern Maharashtra, Goa and northern Karnataka.`,
  `<b>ജലസസ്യങ്ങൾ.</b> രണ്ടു മേഖലകൾ മുന്നിട്ടുനിൽക്കുന്നു: കേരളത്തിലും തമിഴ്നാട്ടിലും ${rp.southClass} ജീവജാതികൾ (ചാലിയാർ, ഭവാനി, കബിനി, പെരിയാർ, പമ്പ നദീവ്യൂഹങ്ങൾ); തെക്കൻ മഹാരാഷ്ട്ര, ഗോവ, വടക്കൻ കർണാടക എന്നിവിടങ്ങളിൽ ശാസ്ത്രി നദി മുതൽ കാളി നദി വരെ ${rp.konkanClass}.`), 'li')}
</ul>
<h2>${L('Main threats', 'പ്രധാന ഭീഷണികൾ')}</h2>
<p>${L('Each figure is the share of all species in the group that the threat affects. One species can face several threats, so a column does not add up to a whole.', 'ഓരോ കണക്കും ആ വിഭാഗത്തിലെ ആകെ ജീവജാതികളിൽ ആ ഭീഷണി ബാധിക്കുന്നവയുടെ ശതമാനമാണ്. ഒരു ജീവജാതിക്കു പല ഭീഷണികൾ ഉണ്ടാകാം; അതിനാൽ ഒരു നിരയിലെ കണക്കുകൾ കൂട്ടിയാൽ പൂർണസംഖ്യ കിട്ടില്ല.')}</p>
${pg.table(L(['Threat', 'Fishes', 'Molluscs', 'Odonates', 'Aquatic plants', 'What stands out'], ['ഭീഷണി', 'മത്സ്യങ്ങൾ', 'മൊളസ്കുകൾ', 'തുമ്പികൾ', 'ജലസസ്യങ്ങൾ', 'ശ്രദ്ധേയമായത്']), threatRows)}
<h2>${L('Protection and Key Biodiversity Areas', 'സംരക്ഷണവും പ്രധാന ജൈവവൈവിധ്യ മേഖലകളും')}</h2>
<ul class="key">
${fw(['protected-areas'], L(`The report counts ${n_(pa.protectedAreas)} protected areas in the Western Ghats proper: ${n_(pa.nationalParks)} national parks and ${n_(pa.wildlifeSanctuaries)} wildlife sanctuaries, covering ${n_(pa.areaKm2)} km², or ${pc(pa.pctOfHotspot)} of it. Land above ${n_(pa.bestAboveM)} m is the best covered and land below ${n_(pa.leastBelowM)} m the least. These figures come from an earlier study that the report cites.`,
  `പശ്ചിമഘട്ട മലനിരയിൽ ${n_(pa.protectedAreas)} സംരക്ഷിത പ്രദേശങ്ങളുണ്ടെന്നു റിപ്പോർട്ട് പറയുന്നു: ${n_(pa.nationalParks)} ദേശീയോദ്യാനങ്ങളും ${n_(pa.wildlifeSanctuaries)} വന്യജീവി സങ്കേതങ്ങളും; ആകെ ${n_(pa.areaKm2)} ച.കി.മീ, അതായത് മലനിരയുടെ ${pc(pa.pctOfHotspot)}. ${n_(pa.bestAboveM)} മീറ്ററിനു മുകളിലുള്ള പ്രദേശങ്ങൾക്കാണ് ഏറ്റവും നല്ല സംരക്ഷണം; ${n_(pa.leastBelowM)} മീറ്ററിനു താഴെയുള്ളവയ്ക്ക് ഏറ്റവും കുറവ്. റിപ്പോർട്ട് ഉദ്ധരിക്കുന്ന ഒരു മുൻപഠനത്തിൽനിന്നുള്ളതാണ് ഈ കണക്കുകൾ.`), 'li')}
${fw(['protected-areas', 'no-freshwater-reserve'], L(`Hill streams lie mostly inside protected areas. The larger rivers of the lowlands are largely unprotected and open to all. No protected area had been set up only for freshwater life.`,
  `മലയരുവികൾ ഏറിയ പങ്കും സംരക്ഷിത പ്രദേശങ്ങൾക്കുള്ളിലാണ്. സമതലങ്ങളിലെ വലിയ നദികൾക്ക് മിക്കയിടത്തും സംരക്ഷണമില്ല; അവ ആർക്കും പ്രവേശിക്കാവുന്നവയാണ്. ശുദ്ധജല ജീവജാലങ്ങൾക്കു മാത്രമായി ഒരു സംരക്ഷിത പ്രദേശവും സ്ഥാപിച്ചിരുന്നില്ല.`), 'li')}
${fw(['kba', 'kba-method'], L(`${n_(kb.qualify)} of the ${n_(kb.ofSubBasins)} sub-basins passed the tests for a potential freshwater Key Biodiversity Area. A sub-basin passed if it held a threatened species, or a species with a small range: under ${n_(km.rangeFishesMolluscsKm2)} km² for fishes and molluscs, under ${n_(km.rangeOdonatesKm2)} km² for odonates. The word potential matters. This was a first screening, and the report did not formally designate any area.`,
  `${n_(kb.ofSubBasins)} ഉപനദീതടങ്ങളിൽ ${n_(kb.qualify)} എണ്ണം സാധ്യതയുള്ള ശുദ്ധജല പ്രധാന ജൈവവൈവിധ്യ മേഖലയുടെ മാനദണ്ഡങ്ങൾ പാലിച്ചു. ഭീഷണി നേരിടുന്ന ഒരു ജീവജാതിയോ, ചെറിയ വ്യാപനപരിധി മാത്രമുള്ള ഒരു ജീവജാതിയോ ഉണ്ടെങ്കിൽ ഉപനദീതടം യോഗ്യത നേടും: മത്സ്യങ്ങൾക്കും മൊളസ്കുകൾക്കും ${n_(km.rangeFishesMolluscsKm2)} ച.കി.മീറ്ററിൽ താഴെ, തുമ്പികൾക്ക് ${n_(km.rangeOdonatesKm2)} ച.കി.മീറ്ററിൽ താഴെ. “സാധ്യതയുള്ള” എന്ന വാക്ക് പ്രധാനമാണ്. ഇത് ആദ്യഘട്ട പരിശോധന മാത്രമായിരുന്നു; ഒരു പ്രദേശത്തെയും റിപ്പോർട്ട് ഔദ്യോഗികമായി പ്രഖ്യാപിച്ചിട്ടില്ല.`), 'li')}
</ul>
${pg.table(L(['Group', 'Sub-basins with a threatened species', 'Sub-basins with a small-range species', 'Sub-basins that pass'], ['വിഭാഗം', 'ഭീഷണി നേരിടുന്ന ജീവജാതിയുള്ള ഉപനദീതടങ്ങൾ', 'ചെറിയ വ്യാപനപരിധിയുള്ള ജീവജാതിയുള്ള ഉപനദീതടങ്ങൾ', 'യോഗ്യത നേടുന്ന ഉപനദീതടങ്ങൾ']), kbaRows)}
${fw(['kba-top'], L(`The sub-basins with the most qualifying species (${kt.topClassAll}) are the Pamba, Manimala, Periyar, Bharathapuzha and Chaliyar, with the upper Bhavani, the Moyar and the upper Kabini; for fishes alone the top class is ${kt.topClassFishes}. In the next class (${kt.nextClassAll}) the Meenachil, upper Muvattupuzha and Kuttiyadi catchments had no cover at all from the Key Biodiversity Areas already mapped for land animals and plants.`,
  `യോഗ്യതയുള്ള ജീവജാതികൾ ഏറ്റവും കൂടുതലുള്ള (${kt.topClassAll}) ഉപനദീതടങ്ങൾ പമ്പ, മണിമലയാർ, പെരിയാർ, ഭാരതപ്പുഴ, ചാലിയാർ എന്നിവയും ഭവാനിയുടെ മുകൾഭാഗം, മോയാർ, കബിനിയുടെ മുകൾഭാഗം എന്നിവയുമാണ്; മത്സ്യങ്ങൾ മാത്രമെടുത്താൽ ഏറ്റവും ഉയർന്ന ശ്രേണി ${kt.topClassFishes}. തൊട്ടടുത്ത ശ്രേണിയിലെ (${kt.nextClassAll}) മീനച്ചിലാർ, മൂവാറ്റുപുഴയാറിന്റെ മുകൾഭാഗം, കുറ്റ്യാടിപ്പുഴ എന്നീ വൃഷ്ടിപ്രദേശങ്ങൾക്ക്, കരയിലെ ജീവികൾക്കും സസ്യങ്ങൾക്കുമായി നേരത്തേ അടയാളപ്പെടുത്തിയ പ്രധാന ജൈവവൈവിധ്യ മേഖലകളുടെ പരിധിയിൽ ഒട്ടും ഇടമില്ല.`))}
<h2>${L('Where the report gives two figures', 'റിപ്പോർട്ടിൽ രണ്ടു കണക്കുകൾ കാണുന്നിടങ്ങൾ')}</h2>
<p>${L('The report does not always agree with itself. Both figures are shown each time, and neither is corrected here.', 'റിപ്പോർട്ടിലെ കണക്കുകൾ എല്ലായിടത്തും തമ്മിൽ യോജിക്കുന്നില്ല. അത്തരം ഇടങ്ങളിൽ രണ്ടു കണക്കും ഇവിടെ കൊടുത്തിരിക്കുന്നു; ഒന്നും തിരുത്തിയിട്ടില്ല.')}</p>
<ul class="key">
${fw(['overall'], L(`Data Deficient species: ${pc(ov.pctDataDeficientSummary)} in the summary, ${pc(ov.pctDataDeficientChapter)} in the closing chapter. The summary also rounds the threatened share of ${pc(ov.pctThreatened)} to “close to ${pc(ov.summaryRoundsTo)}”.`,
  `വിവരങ്ങൾ അപര്യാപ്തമായ ജീവജാതികൾ: സംഗ്രഹത്തിൽ ${pc(ov.pctDataDeficientSummary)}, അവസാന അധ്യായത്തിൽ ${pc(ov.pctDataDeficientChapter)}. ഭീഷണി നേരിടുന്നവയുടെ ${pc(ov.pctThreatened)} എന്ന കണക്കിനെ സംഗ്രഹം “${pc(ov.summaryRoundsTo)}-ത്തോളം” എന്നും പറയുന്നു.`), 'li')}
${fw(['odonate-count'], L(`Odonates assessed: one page says all ${n_(oc.assessedSaysPage63)} known species were assessed; a later page says ${n_(oc.assessedSaysPage65)} were assessed and ${n_(oc.leftOut)} were left out by mistake. The tables use ${n_(oc.assessedSaysPage65)}.`,
  `വിലയിരുത്തിയ തുമ്പികൾ: അറിയപ്പെടുന്ന ${n_(oc.assessedSaysPage63)} ജീവജാതികളെയും വിലയിരുത്തിയെന്ന് ഒരു പേജിൽ; ${n_(oc.assessedSaysPage65)} എണ്ണത്തെ വിലയിരുത്തിയെന്നും ${n_(oc.leftOut)} എണ്ണം അബദ്ധത്തിൽ വിട്ടുപോയെന്നും പിന്നീടൊരു പേജിൽ. പട്ടികകളിൽ ${n_(oc.assessedSaysPage65)} ആണ്.`), 'li')}
${fw(['endemic-odonates'], L(`Endemic odonates: ${n_(eo.endemicInLiterature)} quoted from earlier books and papers, ${n_(eo.endemicInAssessment)} counted in the assessment.`, `തദ്ദേശീയ തുമ്പികൾ: മുൻകാല ഗ്രന്ഥങ്ങളിൽനിന്ന് ഉദ്ധരിക്കുന്നത് ${n_(eo.endemicInLiterature)}; വിലയിരുത്തലിൽ എണ്ണിയത് ${n_(eo.endemicInAssessment)}.`), 'li')}
${fw(['endemic-fishes', 'endemic-fishes-older'], L(`Endemic fishes: ${pc(ef.pct)} in the fish chapter, from the assessment itself; ${pc(efo.pct)} in the opening chapter, quoted from older studies.`, `തദ്ദേശീയ മത്സ്യങ്ങൾ: മത്സ്യങ്ങളെക്കുറിച്ചുള്ള അധ്യായത്തിൽ, വിലയിരുത്തലിൽനിന്നുതന്നെ, ${pc(ef.pct)}; ആദ്യ അധ്യായത്തിൽ, പഴയ പഠനങ്ങളിൽനിന്ന് ഉദ്ധരിച്ച്, ${pc(efo.pct)}.`), 'li')}
${fw(['status-fishes', 'status-molluscs', 'threat-pollution'], L(`Rounding: the chapters give the threatened share of fishes as ${pc(sf.roundedInChapter)} (table: ${pc(sf.pctThreatened)}) and of molluscs as ${pc(sm.roundedInChapter)} (table: ${pc(sm.pctThreatened)}). The summary gives the share of fishes harmed by pollution as about ${pc(tp.summaryRoundsFishesTo)} (chapter: ${pc(tp.fishes)}).`,
  `ഏകദേശ സംഖ്യകൾ: ഭീഷണി നേരിടുന്ന മത്സ്യങ്ങളുടെ പങ്ക് അധ്യായത്തിൽ ${pc(sf.roundedInChapter)} (പട്ടികയിൽ ${pc(sf.pctThreatened)}); മൊളസ്കുകളുടേത് ${pc(sm.roundedInChapter)} (പട്ടികയിൽ ${pc(sm.pctThreatened)}). മലിനീകരണം ബാധിക്കുന്ന മത്സ്യങ്ങളുടെ പങ്ക് സംഗ്രഹത്തിൽ ഏകദേശം ${pc(tp.summaryRoundsFishesTo)} (അധ്യായത്തിൽ ${pc(tp.fishes)}).`), 'li')}
</ul>
<h2>${L('Red List categories in plain words', 'റെഡ് ലിസ്റ്റ് വിഭാഗങ്ങൾ ലളിതമായി')}</h2>
${pg.table(L(['Category', 'What it means'], ['വിഭാഗം', 'അർഥം']), catRows, 'kv')}
${fw(['categories'], L(`The report lists the names of all eight categories and describes the three threatened ones. The other meanings in this table are the usual IUCN ones, put here in plain words.`, `എട്ടു വിഭാഗങ്ങളുടെയും പേരുകൾ റിപ്പോർട്ടിലുണ്ട്; ഭീഷണി നേരിടുന്ന മൂന്നു വിഭാഗങ്ങളെ അതു വിശദീകരിക്കുന്നു. ഈ പട്ടികയിലെ മറ്റ് അർഥങ്ങൾ ഐ.യു.സി.എൻ. സാധാരണ നൽകുന്നവയാണ്; ഇവിടെ ലളിതമായ വാക്കുകളിൽ കൊടുത്തിരിക്കുന്നു.`), 'p', 'note')}
<ul class="key">
<li>${L('<b>Threatened</b> is not a category of its own. It is the three categories CR, EN and VU taken together.', '<b>ഭീഷണി നേരിടുന്നവ</b> എന്നത് പ്രത്യേകമായ ഒരു വിഭാഗമല്ല. CR, EN, VU എന്നീ മൂന്നു വിഭാഗങ്ങളും ചേർന്നതാണ് അത്.')}</li>
<li>${L('<b>Endemic</b>: living in one region and nowhere else.', '<b>തദ്ദേശീയം</b>: ഒരു പ്രദേശത്തു മാത്രം കാണുന്ന, മറ്റെങ്ങും ഇല്ലാത്ത.')}</li>
<li>${L('<b>Odonates</b>: dragonflies and damselflies, the insect order <i lang="la">Odonata</i>.', '<b>തുമ്പികൾ</b>: കല്ലൻതുമ്പികളും സൂചിത്തുമ്പികളും ഉൾപ്പെടുന്ന ഷഡ്പദ ഗോത്രം, <i lang="la">Odonata</i>.')}</li>
<li>${L('<b>Sub-basin</b>: the land drained by one branch of a river system. The report counts species sub-basin by sub-basin.', '<b>ഉപനദീതടം</b>: ഒരു നദീവ്യൂഹത്തിന്റെ ഒരു ശാഖയിലേക്കു വെള്ളമൊഴുകിയെത്തുന്ന പ്രദേശം. റിപ്പോർട്ട് ജീവജാതികളെ എണ്ണുന്നത് ഉപനദീതടം തിരിച്ചാണ്.')}</li>
<li>${L('<b>Key Biodiversity Area</b>: a site that matters for the survival of species, picked by set tests.', '<b>പ്രധാന ജൈവവൈവിധ്യ മേഖല</b>: ജീവജാതികളുടെ നിലനിൽപ്പിനു പ്രധാനമായ, നിശ്ചിത മാനദണ്ഡങ്ങൾ വെച്ചു തിരഞ്ഞെടുക്കുന്ന പ്രദേശം.')}</li>
</ul>
`;
    pages.push(pg); }

  // ---------- 8. At a glance ----------
  { const f = F['Western Ghats'];
    const pg = Page('western-ghats-at-a-glance.html', L('Western Ghats at a glance: quick facts for revision', 'പശ്ചിമഘട്ടം ഒറ്റനോട്ടത്തിൽ: പ്രധാന വസ്തുതകൾ'),
      L('Quick facts on the Western Ghats: length, states, highest peak, rocks and age, the UNESCO listing, the Palghat Gap and the main rivers. Every figure has a source.',
        'പശ്ചിമഘട്ടത്തെക്കുറിച്ചുള്ള പ്രധാന വസ്തുതകൾ: നീളം, സംസ്ഥാനങ്ങൾ, ഏറ്റവും ഉയർന്ന കൊടുമുടി, ശിലകളും പഴക്കവും, യുനെസ്കോ പദവി, പാലക്കാട് ചുരം, പ്രധാന നദികൾ. ഓരോ കണക്കിനും ഉറവിടമുണ്ട്.'),
      L('Western Ghats at a glance', 'പശ്ചിമഘട്ടം ഒറ്റനോട്ടത്തിൽ'), L('At a glance', 'ഒറ്റനോട്ടത്തിൽ'));
    LEARN.unshift([pg.file, L('Western Ghats at a glance', 'പശ്ചിമഘട്ടം ഒറ്റനോട്ടത്തിൽ'), L('Length, states, highest peak, rocks and age, UNESCO, the Palghat Gap: the quick facts.', 'നീളം, സംസ്ഥാനങ്ങൾ, ഏറ്റവും ഉയർന്ന കൊടുമുടി, ശിലകളും പഴക്കവും, യുനെസ്കോ, പാലക്കാട് ചുരം: പ്രധാന വസ്തുതകൾ.')]);
    const rows = [
      [['Western Ghats'], L('Length', 'നീളം'), L('About 1,600 km, from Gujarat to the southern tip of India', 'ഏകദേശം 1,600 കി.മീ; ഗുജറാത്ത് മുതൽ ഇന്ത്യയുടെ തെക്കേ അറ്റം വരെ')],
      [['Western Ghats'], L('States', 'സംസ്ഥാനങ്ങൾ'), V(f.states)],
      [['Western Ghats'], L('Area', 'വിസ്തീർണം'), { h: esc(capx(f.area)) + DQ }],
      [['Western Ghats'], L('Usual height', 'സാധാരണ ഉയരം'), L('Mostly 900–1,500 m', 'ഏറിയ പങ്കും 900–1,500 മീ')],
      [['Anamudi'], L('Highest peak', 'ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടി'), L(`${a('Anamudi')}, 2,695 m, in Kerala: the highest peak in India south of the Himalaya`, `${a('Anamudi')}, 2,695 മീ, കേരളത്തിൽ: ഹിമാലയത്തിനു തെക്ക് ഇന്ത്യയിലെ ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടി`)],
      [['Meesapulimala'], L('Often called the second-highest peak', 'രണ്ടാമത്തെ ഉയർന്ന കൊടുമുടിയെന്ന് പലപ്പോഴും പറയപ്പെടുന്നത്'), `${a('Meesapulimala')}, ${esc(cl(F.Meesapulimala.elev))}${dq('Meesapulimala')}`],
      [['Sahyadri'], L('Name of the northern Ghats', 'വടക്കൻ ഘട്ടത്തിന്റെ പേര്'), L(`${a('Sahyadri')}; highest point Kalsubai, 1,646 m, the highest peak in Maharashtra`, `${a('Sahyadri')}; ഏറ്റവും ഉയർന്ന സ്ഥാനം കൽസുബായി, 1,646 മീ: മഹാരാഷ്ട്രയിലെ ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടി`)],
      [['Western Ghats'], L('Rocks', 'ശിലകൾ'), V(f.rock)],
      [['Sahyadri'], L('Age of the northern rocks', 'വടക്കൻ ഭാഗത്തെ ശിലകളുടെ പഴക്കം'), L('Flat-lying Deccan Traps basalt flows, about 66 million years old', 'നിരപ്പായി കിടക്കുന്ന ഡെക്കാൻ ട്രാപ്പ് ബസാൾട്ട് പാളികൾ; ഏകദേശം 66 ദശലക്ഷം വർഷം പഴക്കം')],
      [['Palghat Gap'], L('Main gap', 'പ്രധാന വിടവ്'), L(`${a('Palghat Gap')}: about 30 km wide (sources give 24 to 40 km), mostly under about 300 m, between the Nilgiri Hills and the Anaimalai Hills${DQ}`, `${a('Palghat Gap')}: ഏകദേശം 30 കി.മീ വീതി (ഉറവിടങ്ങളിൽ 24 മുതൽ 40 കി.മീ വരെ); ഏറിയ പങ്കും ഏകദേശം 300 മീറ്ററിൽ താഴെ ഉയരം; നീലഗിരി മലകൾക്കും ആനമല മലകൾക്കും ഇടയിൽ${DQ}`)],
      [['Shencottah Gap'], L('Second gap', 'രണ്ടാമത്തെ വിടവ്'), L(`${a('Shencottah Gap')}, in the far south, under about 300 m`, `${a('Shencottah Gap')}: തെക്കേ അറ്റത്ത്; ഏകദേശം 300 മീറ്ററിൽ താഴെ ഉയരം`)],
      [['Nilgiris'], L('Where the two Ghats meet', 'രണ്ടു ഘട്ടങ്ങളും സംഗമിക്കുന്നിടം'), L(`The ${a('Nilgiris')}; highest point Doddabetta, 2,637 m`, `${a('Nilgiris')}; ഏറ്റവും ഉയർന്ന സ്ഥാനം ദൊഡ്ഡബെട്ട, 2,637 മീ`)],
      [['Western Ghats'], L('UNESCO', 'യുനെസ്കോ'), L('A World Heritage Site since 2012. The listing covers 39 sites in seven sub-clusters across Kerala, Karnataka, Tamil Nadu and Maharashtra', '2012 മുതൽ ലോക പൈതൃക കേന്ദ്രം. കേരളം, കർണാടക, തമിഴ്നാട്, മഹാരാഷ്ട്ര എന്നീ സംസ്ഥാനങ്ങളിലായി ഏഴ് ഉപവിഭാഗങ്ങളിലെ 39 സ്ഥലങ്ങൾ ഈ പട്ടികയിലുണ്ട്')],
      [['Western Ghats'], L('Threatened species', 'വംശനാശഭീഷണി നേരിടുന്ന ജീവജാലങ്ങൾ'), L('At least 325 globally threatened species', 'ആഗോളതലത്തിൽ വംശനാശഭീഷണി നേരിടുന്ന 325 ജീവജാതികളെങ്കിലും')],
      [['Western Ghats'], L('Plants', 'സസ്യങ്ങൾ'), L('Between 4,000 and 5,000 species of flowering plants, many found nowhere else', '4,000–5,000 ഇനം സപുഷ്പി സസ്യങ്ങൾ; പലതും മറ്റെങ്ങും കാണാത്തവ')],
      [['Western Ghats'], L('Rivers', 'നദികൾ'), V(f.rivers)],
      [['Western Ghats'], L('Climate', 'കാലാവസ്ഥ'), V(f.climate)],
      [['Western Ghats'], L('Soils', 'മണ്ണ്'), V(f.soil)],
      [['Western Ghats'], L('Wildlife', 'വന്യജീവികൾ'), V(f.wildlife)],
      [['Nilgiris'], L('Biosphere reserve', 'ബയോസ്ഫിയർ റിസർവ്'), L('The Nilgiri Biosphere Reserve, India\'s first, set up in 1986', '1986-ൽ സ്ഥാപിച്ച നീലഗിരി ബയോസ്ഫിയർ റിസർവ്; ഇന്ത്യയിലെ ആദ്യത്തേത്')],
      [['Konkan', 'Malabar Coast'], L('Coast below the Ghats', 'ഘട്ടത്തിനു താഴെയുള്ള തീരം'), L(`The ${a('Konkan')} in the north; the ${a('Malabar Coast')} in Kerala`, `വടക്ക് ${a('Konkan')}; കേരളത്തിൽ ${a('Malabar Coast')}`)],
    ].map(([r, k, v]) => ({ rec: r, cells: [X(k, 'nm'), v] }));
    const names = ['Western Ghats', 'Sahyadri', 'Nilgiris', 'Cardamom Hills'].map(n => ptn(n)).concat([ptn('Anamudi', 'peak'), ptn('Kalsubai', 'peak'), ptn('Palghat Gap', 'pass'), ptn('Shencottah Gap', 'pass')]);
    pg.body = `
${pg.fx(['Western Ghats', 'Anamudi', 'Palghat Gap'], L(`The <b>Western Ghats</b> run about 1,600 km down the west side of India, from Gujarat to the southern tip, through six states. They are a UNESCO World Heritage Site since 2012. The highest peak is <b>Anamudi</b>, 2,695 m, in Kerala, and the only major break in the range is the <b>Palghat Gap</b>.`,
  `<b>പശ്ചിമഘട്ടം</b> ഇന്ത്യയുടെ പടിഞ്ഞാറൻ അരികിലൂടെ, ഗുജറാത്ത് മുതൽ തെക്കേ അറ്റം വരെ, ആറു സംസ്ഥാനങ്ങളിലായി ഏകദേശം 1,600 കി.മീ നീളുന്നു. 2012 മുതൽ യുനെസ്കോ ലോക പൈതൃക കേന്ദ്രമാണ്. ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടി കേരളത്തിലെ <b>ആനമുടി</b> (2,695 മീ); മലനിരയിലെ ഒരേയൊരു പ്രധാന വിടവ് <b>പാലക്കാട് ചുരം</b>.`), 'p', 'lead')}
<div class="split">
${fig(smap({ box: BOX_WG, title: L('Locator map of the Western Ghats with the Sahyadri, Nilgiris, Anamudi and the Palghat Gap', 'പശ്ചിമഘട്ടത്തിന്റെ സ്ഥാനഭൂപടം: സഹ്യാദ്രി, നീലഗിരി, ആനമുടി, പാലക്കാട് ചുരം'), pts: names, namesize: 5.6 }), L('Range names sit at a hand-picked point near the middle of each range.', 'മലനിരകളുടെ പേരുകൾ ഓരോ നിരയുടെയും ഏകദേശം നടുക്കായി തിരഞ്ഞെടുത്ത സ്ഥാനത്താണ്.'))}
<div>
<h2>${L('Quick facts', 'പ്രധാന വസ്തുതകൾ')}</h2>
${pg.table(L(['Fact', 'Answer'], ['വസ്തുത', 'ഉത്തരം']), rows, 'kv')}
</div>
</div>
<h2>${L('How the range is built', 'മലനിരയുടെ ഘടന')}</h2>
<ul class="key">
${pg.fx(['Western Ghats', 'Sahyadri'], L(`North of about 16° N the Ghats are Deccan Traps basalt, lava flows about 66 million years old. To the south the rocks are much older gneiss, granite and charnockite.`, `ഏകദേശം 16° വടക്കൻ അക്ഷാംശത്തിനു വടക്ക് പശ്ചിമഘട്ടം ഡെക്കാൻ ട്രാപ്പ് ബസാൾട്ടാണ്: ഏകദേശം 66 ദശലക്ഷം വർഷം പഴക്കമുള്ള ലാവാപ്രവാഹങ്ങൾ. തെക്കോട്ട് അതിലും വളരെ പഴക്കമുള്ള നൈസ്, ഗ്രാനൈറ്റ്, ചാർണോക്കൈറ്റ് ശിലകളാണ്.`), 'li')}
${pg.fx(['Sahyadri'], L(`The basalt of the Sahyadri lies in flat layers, often capped with laterite on the summits.`, `സഹ്യാദ്രിയിലെ ബസാൾട്ട് നിരപ്പായ പാളികളായാണ് കിടക്കുന്നത്; കൊടുമുടികളിൽ പലയിടത്തും അതിനു മുകളിൽ വെട്ടുകല്ല് (ലാറ്ററൈറ്റ്) പാളിയുണ്ട്.`), 'li')}
${pg.fx(['Anamudi'], L(`Anamudi is a fault-block mountain of granite, raised by faulting.`, `ആനമുടി ഭ്രംശനം മൂലം ഉയർന്ന, ഗ്രാനൈറ്റ് കൊണ്ടുള്ള ഖണ്ഡപർവതമാണ്.`), 'li')}
${pg.fx(['Arabian Sea'], L(`The southwest monsoon arrives from the Arabian Sea. The Ghats force its moist air upward, so the windward slopes get some of the heaviest rain in India.`, `തെക്കുപടിഞ്ഞാറൻ മൺസൂൺ അറബിക്കടലിൽനിന്നാണ് എത്തുന്നത്. ഈർപ്പം നിറഞ്ഞ ആ കാറ്റിനെ പശ്ചിമഘട്ടം മുകളിലേക്ക് ഉയർത്തുന്നു; അതിനാൽ കാറ്റിന് അഭിമുഖമായ ഈ ചെരിവുകൾ ഇന്ത്യയിൽ ഏറ്റവുമധികം മഴ ലഭിക്കുന്ന ഇടങ്ങളിൽപ്പെടുന്നു.`), 'li')}
${pg.fx(['Sahyadri', 'Agumbe Ghat'], L(`Mahabaleshwar gets over 5,000 mm of rain a year, and Agumbe about 7,620 mm.`, `മഹാബലേശ്വറിൽ വർഷത്തിൽ 5,000 മി.മീറ്ററിലധികം മഴ ലഭിക്കുന്നു; ആഗുംബെയിൽ ഏകദേശം 7,620 മി.മീ.`), 'li')}
</ul>
`;
    pages.push(pg); }

  // ---------- 9. Kerala's ghat roads for PSC revision (Malayalam only) ----------
  // Not built in English: the 18-road table is already in learn/passes-of-the-western-ghats.html and in roads/index.html.
  if (G) { const KP = 'keralathile-churangal.html', PG = byName.get('Palghat Gap'), SG = byName.get('Shencottah Gap'), fp = F['Palghat Gap'], fs_ = F['Shencottah Gap'];
    const pg = Page(KP, `കേരളത്തിലെ ചുരങ്ങൾ PSC: ജില്ല, ബന്ധിപ്പിക്കുന്ന സ്ഥലങ്ങൾ`,
      `കേരളത്തിലെ ${C.length} ചുരങ്ങൾ പി.എസ്.സി. പഠനത്തിന്: ജില്ല, ബന്ധിപ്പിക്കുന്ന സ്ഥലങ്ങൾ, നീളം, ഹെയർപിൻ വളവുകൾ. ഒപ്പം പാലക്കാട് ചുരം, ആര്യങ്കാവ് ചുരം, ചോദ്യോത്തരങ്ങൾ, ഭൂപടം.`,
      'കേരളത്തിലെ ചുരങ്ങൾ: പി.എസ്.സി. പഠനക്കുറിപ്പ്', 'കേരളത്തിലെ ചുരങ്ങൾ');
    pg.only = true;
    LEARN.push([pg.file, 'കേരളത്തിലെ ചുരങ്ങൾ: പി.എസ്.സി. പഠനക്കുറിപ്പ്', 'ചുരം റോഡുകൾ ജില്ല തിരിച്ച്, പാലക്കാട് ചുരം, ആര്യങ്കാവ് ചുരം, ചോദ്യോത്തരങ്ങൾ.']);
    const gaps = [PG, SG].map(p => { const f = F[p.n]; return { rec: [p.n], cells: [{ h: nameCell(p.n, p.alt), c: 'nm' }, V(f.where), { h: esc(tx(f.elev)) + dq(p.n), v: !est(p.n) }, V(f.economy), V(f.highlight)] }; });
    const road = roadsNS.map((c, i) => ({ rec: [c.n], cells: [X(i + 1, 'rk'), { h: roadName(c), c: 'nm' }, esc(c.m.dist.join(', ')), `${esc(c.m.foot)} → ${esc(c.m.top)}`, { h: esc(c.m.con), v: 1 }, `${c.km} കി.മീ`, c.hp ? String(c.hp) : '', esc(roadMl(c.road))] }));
    const byKm = [...C].sort((x, y) => y.km - x.km), longest = byKm[0], shortest = byKm[byKm.length - 1], withHp = C.filter(c => c.hp), bends = [...withHp].sort((x, y) => y.hp - x.hp)[0];
    const rl = cs => cs.map(c => a(c.n)).join(', '), names = cs => cs.map(c => c.n);
    const qa = (recs, q, an) => pg.fx(recs, `<b class="q">${q}</b> <span class="an">${an}</span>`, 'li');
    const span = c => `${esc(c.m.foot)} മുതൽ ${esc(c.m.top)} വരെ`;
    const toWayanad = roadsNS.filter(c => c.dist.includes('Wayanad')), toTN = roadsNS.filter(c => c.dist.some(x => x.includes('(Tamil Nadu)'))), toKA = roadsNS.filter(c => c.dist.some(x => x.includes('(Karnataka)')));
    const nh = [...new Set(roadsNS.map(c => c.road).filter(r => /^NH \d+$/.test(r || '')))];
    const dot = s => /[.!?]$/.test(s) ? s : s + '.';
    const Q = [
      qa(['Palghat Gap'], 'പശ്ചിമഘട്ടത്തിലെ ഏറ്റവും വീതിയുള്ള വിടവ് ഏത്? അത് എവിടെയാണ്?', `${a('Palghat Gap')}. ${esc(dot(tx(fp.where)))}`),
      qa(['Palghat Gap'], 'പാലക്കാട് ചുരത്തിന്റെ വീതി എത്ര?', `ഏകദേശം 30 കി.മീ; ഉറവിടങ്ങളിൽ 24 മുതൽ 40 കി.മീ വരെ കാണാം.${DQ}`),
      qa(['Palghat Gap'], 'പാലക്കാട് ചുരത്തിലൂടെ കടന്നുപോകുന്ന ദേശീയപാതയും റെയിൽപ്പാതയും ഏതെല്ലാം?', esc(dot(tx(fp.economy)))),
      qa(['Palghat Gap'], 'പാലക്കാട് ചുരത്തിലൂടെ ഒഴുകുന്ന നദി ഏത്?', esc(dot(tx(fp.rivers)))),
      qa(['Palghat Gap'], 'പാലക്കാട് ചുരം കാലാവസ്ഥയെ എങ്ങനെ സ്വാധീനിക്കുന്നു?', esc(dot(tx(fp.climate)))),
      qa(['Shencottah Gap'], 'ആര്യങ്കാവ് ചുരം (ചെങ്കോട്ട ചുരം) ഏതെല്ലാം സ്ഥലങ്ങൾക്കിടയിലാണ്?', esc(dot(tx(fs_.where)))),
      qa(['Shencottah Gap'], 'ആര്യങ്കാവ് ചുരത്തിലൂടെ കടന്നുപോകുന്ന ദേശീയപാതയും റെയിൽപ്പാതയും ഏതെല്ലാം?', esc(dot(tx(fs_.economy)))),
      qa(['Shencottah Gap'], 'കൊല്ലം–ചെങ്കോട്ട റെയിൽപ്പാതയുടെ ചരിത്രം?', esc(dot(tx(fs_.history)))),
      qa(['Shencottah Gap'], 'ആര്യങ്കാവ് തുരങ്കത്തിന്റെ പ്രത്യേകത എന്ത്?', esc(dot(tx(fs_.fact)))),
      qa(names(toWayanad), 'വയനാട് ജില്ലയിലേക്കു കയറുന്ന ചുരങ്ങൾ ഏതെല്ലാം?', `ഈ പട്ടികയിൽ ${calc(toWayanad.length)} എണ്ണം: ${rl(toWayanad)}.`),
      qa(names(toTN), 'കേരളത്തെ തമിഴ്നാടുമായി ബന്ധിപ്പിക്കുന്ന ചുരം റോഡുകൾ ഏതെല്ലാം?', `ഈ പട്ടികയിൽ ${calc(toTN.length)} എണ്ണം: ${rl(toTN)}.`),
      ...(toKA.length ? [qa(names(toKA), 'കേരളത്തെ കർണാടകയുമായി ബന്ധിപ്പിക്കുന്ന ചുരം റോഡ് ഏത്?', `${rl(toKA)}: ${esc(toKA.map(c => c.m.dist.join(', ')).join('; '))}.`)] : []),
      ...['Thamarassery Churam', 'Nadukani Churam'].filter(n => roadByName.has(n)).map(n => { const c = roadByName.get(n); return qa([n], `${esc(c.ml)} ഏതു ജില്ലയിലാണ്? ഏതെല്ലാം സ്ഥലങ്ങളെ ബന്ധിപ്പിക്കുന്നു?`, `${a(n)}: ${esc(c.m.dist.join(', '))}. ${esc(dot(c.m.con))} ${span(c)} ${c.km} കി.മീ.`); }),
      ...withHp.map(c => qa([c.n], `${esc(c.ml)}: ഹെയർപിൻ വളവുകൾ എത്ര?`, `${c.hp} ഹെയർപിൻ വളവുകൾ (${a(c.n)}, ${span(c)}).`)),
      qa([bends.n], 'വളവുകളുടെ എണ്ണം ഉറവിടങ്ങളിൽ ലഭ്യമായ ചുരങ്ങളിൽ ഏറ്റവും കൂടുതൽ ഹെയർപിൻ വളവുകളുള്ളത് ഏത്?', `${a(bends.n)}: ${bends.hp} ഹെയർപിൻ വളവുകൾ. എണ്ണം ലഭ്യമായത് ${calc(withHp.length)} ചുരങ്ങൾക്കു മാത്രമാണ്.`),
      qa([longest.n], 'ഈ പട്ടികയിലെ ഏറ്റവും നീളം കൂടിയ ചുരം റോഡ് ഏത്?', `${a(longest.n)}: ${span(longest)} ${longest.km} കി.മീ.`),
      qa([shortest.n], 'ഈ പട്ടികയിലെ ഏറ്റവും നീളം കുറഞ്ഞ ചുരം റോഡ് ഏത്?', `${a(shortest.n)}: ${span(shortest)} ${shortest.km} കി.മീ.`),
      ...nh.map(r => { const cs = roadsNS.filter(c => c.road === r); return qa(names(cs), `${esc(roadMl(r))} കടന്നുപോകുന്ന ${cs.length > 1 ? 'ചുരങ്ങൾ ഏതെല്ലാം' : 'ചുരം ഏത്'}?`, `${rl(cs)}.`); }),
    ];
    pg.body = `
${pg.fx(['Palghat Gap', 'Shencottah Gap', 'Aryankavu Pass'], `കേരളത്തിലും അതിർത്തിയിലുമായി പശ്ചിമഘട്ടം കയറുന്ന ${calc(C.length)} ചുരം റോഡുകളും, മലനിരയിലെ രണ്ടു വിടവുകളായ <b>പാലക്കാട് ചുരവും</b> <b>ചെങ്കോട്ട ചുരവും</b> (ആര്യങ്കാവ് ചുരം) ഒറ്റ പേജിൽ: ജില്ല, ബന്ധിപ്പിക്കുന്ന സ്ഥലങ്ങൾ, നീളം, ഹെയർപിൻ വളവുകൾ, റോഡ് നമ്പർ. പശ്ചിമഘട്ടത്തിലെ ഒരേയൊരു പ്രധാന വിടവ് പാലക്കാട് ചുരമാണ്; വീതി ഏകദേശം 30 കി.മീ (ഉറവിടങ്ങളിൽ 24 മുതൽ 40 കി.മീ വരെ).`, 'p', 'lead')}
<p>ചുരം എന്നാൽ മല കയറുന്ന പാത: താഴ്‌വാരത്തുനിന്ന് മലമുകളിലേക്ക്, മിക്കപ്പോഴും ഹെയർപിൻ വളവുകളിലൂടെ കയറുന്ന റോഡ്. മലനിരയ്ക്കു കുറുകെയുള്ള താഴ്ന്ന വിടവിനെയും ചുരം എന്നു വിളിക്കുന്നു; പാലക്കാട് ചുരം അത്തരമൊരു വിടവാണ്. താഴെ ആദ്യം വിടവുകൾ, പിന്നെ ചുരം റോഡുകൾ, ഒടുവിൽ ചോദ്യോത്തരങ്ങൾ.</p>
<div class="split">
${fig(smap({ box: BOX_KERALA, title: 'കേരളത്തിലെ ചുരങ്ങളുടെ ഭൂപടം: ചുരം റോഡുകൾ വടക്കുനിന്ന് തെക്കോട്ട് ക്രമനമ്പറിൽ, ഒപ്പം പാലക്കാട് ചുരവും ചെങ്കോട്ട ചുരവും', roads: C.map(c => c.n), pts: [...roadsNS.map((c, i) => { const q = c.line[c.line.length - 1]; return { lat: q[1], lon: q[0], label: i + 1 }; }), ptn('Palghat Gap', 'pass'), ptn('Shencottah Gap', 'pass')], namesize: 5.6 }), 'ഓരോ ബിന്ദുവും ഒരു ചുരം റോഡിന്റെ മുകളറ്റം; വര കയറ്റത്തിന്റെ പാത; സംഖ്യകൾ പട്ടികയിലെ ക്രമനമ്പറുകൾ. ചരിഞ്ഞ ചതുരങ്ങൾ രണ്ടു വിടവുകൾ. റോഡ് രേഖകൾ: <span lang="en">OpenStreetMap</span> സംഭാവകർ.')}
<div>
<h2>രണ്ടു വിടവുകൾ: പാലക്കാട് ചുരവും ചെങ്കോട്ട ചുരവും</h2>
${pg.table(['വിടവ്', 'എവിടെ', 'ഉയരം', 'റോഡും റെയിലും', 'പ്രാധാന്യം'], gaps)}
${pg.fx(['Palghat Gap'], `പാലക്കാട് ചുരത്തിന്റെ വീതിയിൽ ഉറവിടങ്ങൾ യോജിക്കുന്നില്ല: സാധാരണ പറയുന്നത് ഏകദേശം 30 കി.മീ; ഉറവിടങ്ങളിൽ 24 മുതൽ 40 കി.മീ വരെ കാണാം.`, 'p', 'note')}
</div>
</div>
<h2>${calc(C.length)} ചുരം റോഡുകൾ, വടക്കുനിന്ന് തെക്കോട്ട്</h2>
${pg.table(['ക്രമ നം.', 'ചുരം', 'ജില്ല', 'തുടക്കം → അവസാനം', 'ബന്ധിപ്പിക്കുന്നത്', 'നീളം', 'ഹെയർപിൻ വളവുകൾ', 'റോഡ് നമ്പർ'], road, 'wide')}
<p class="note">നീളം: ഭൂപടത്തിൽ വരച്ച പാതയിലൂടെയുള്ള റോഡ് ദൂരം. ഹെയർപിൻ വളവുകളുടെ എണ്ണം ഉറവിടങ്ങളിൽ വ്യക്തമായി പറയുന്ന ${calc(withHp.length)} ചുരങ്ങൾക്കു മാത്രമാണ് നൽകിയിട്ടുള്ളത്; മറ്റുള്ളവയ്ക്ക് വര (–) ഇട്ടിരിക്കുന്നു. ഈ പദ്ധതി പഠിച്ച ചുരങ്ങൾ മാത്രമാണ് പട്ടികയിൽ; കേരളത്തിലെ എല്ലാ ചുരങ്ങളുമല്ല. ഓരോ ചുരത്തിന്റെയും ഉയരത്തിന്റെ രേഖാചിത്രവും മുന്നറിയിപ്പുകളും അതിന്റെ പേജിലുണ്ട്; താരതമ്യ പട്ടിക <a href="../../roads/ml/">ചുരം റോഡുകൾ</a> എന്ന പേജിൽ.</p>
<h2>ചോദ്യോത്തരങ്ങൾ</h2>
<p>മുകളിലെ പട്ടികകളിലെ വസ്തുതകളിൽനിന്നു മാത്രം തയ്യാറാക്കിയ ചോദ്യങ്ങൾ. “ഈ പട്ടികയിൽ” എന്നു പറയുന്നിടത്ത് ഉത്തരം ഈ പേജിലെ ചുരങ്ങൾക്കു മാത്രം ബാധകമാണ്.</p>
<ul class="qa">
${Q.join('\n')}
</ul>
<p class="note">ഇംഗ്ലീഷിൽ സമാനമായ പേജുകൾ: <a href="../passes-of-the-western-ghats.html" lang="en" hreflang="en">Passes and gaps of the Western Ghats</a>, <a href="../../roads/" lang="en" hreflang="en">Ghat roads of Kerala</a>.</p>
`;
    pages.push(pg); }

  // ---------- hub ----------
  { const pg = Page('index.html', L('Western Ghats study notes: peaks, passes, rivers, states', 'പശ്ചിമഘട്ടം പഠനക്കുറിപ്പുകൾ: കൊടുമുടികൾ, ചുരങ്ങൾ, നദികൾ'),
      L('Revision notes on the Western Ghats for school, UPSC and Kerala PSC: ranked tables of peaks, passes, rivers, hill stations and plateaus, each row with its source.',
        'സ്കൂൾ, കേരള പി.എസ്.സി., യു.പി.എസ്.സി. പഠനത്തിന് പശ്ചിമഘട്ടത്തെക്കുറിച്ചുള്ള കുറിപ്പുകൾ: കൊടുമുടികൾ, ചുരങ്ങൾ, നദികൾ, സുഖവാസകേന്ദ്രങ്ങൾ, പീഠഭൂമികൾ; ഓരോ വരിക്കും ഉറവിടം.'),
      L('Learn the Western Ghats', 'പശ്ചിമഘട്ടം പഠിക്കാം'), null);
    const regs = ['Western Ghats', 'Deccan Plateau', 'Eastern Ghats', 'Satpura Range', 'Nilgiris'].map(n => ptn(n));
    pg.body = `
${pg.fx(['Western Ghats', 'Anamudi'], L(`Short revision notes on the Western Ghats and the Deccan, for school geography, UPSC and Kerala PSC. The Western Ghats run about 1,600 km through six states; their highest peak is Anamudi, 2,695 m. Each page below answers one question first, then gives the tables, a map and the sources.`,
  `സ്കൂൾ ഭൂമിശാസ്ത്ര പഠനത്തിനും കേരള പി.എസ്.സി., യു.പി.എസ്.സി. പരീക്ഷകൾക്കുമായി പശ്ചിമഘട്ടത്തെയും ഡെക്കാനെയും കുറിച്ചുള്ള ചെറിയ പഠനക്കുറിപ്പുകൾ. പശ്ചിമഘട്ടം ആറു സംസ്ഥാനങ്ങളിലൂടെ ഏകദേശം 1,600 കി.മീ നീളുന്നു; ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടി ആനമുടി, 2,695 മീ. താഴെയുള്ള ഓരോ പേജും ആദ്യം ഒരു ചോദ്യത്തിന് ഉത്തരം നൽകുന്നു; തുടർന്ന് പട്ടികകളും ഭൂപടവും ഉറവിടങ്ങളും.`), 'p', 'lead')}
<div class="split">
${fig(smap({ box: BOX_INDIA, title: L('Locator map of India showing the Western Ghats, the Deccan Plateau and the Eastern Ghats', 'ഇന്ത്യയുടെ ഭൂപടത്തിൽ പശ്ചിമഘട്ടം, ഡെക്കാൻ പീഠഭൂമി, പൂർവഘട്ടം എന്നിവയുടെ സ്ഥാനം'), pts: regs, namesize: 5.6 }), L('Each name sits at a hand-picked point near the middle of the landform.', 'ഓരോ പേരും ആ ഭൂരൂപത്തിന്റെ ഏകദേശം നടുക്കായി തിരഞ്ഞെടുത്ത സ്ഥാനത്താണ്.'))}
<div>
<h2>${L('The notes', 'കുറിപ്പുകൾ')}</h2>
<ul class="cards">
${LEARN.map(([f, t, d]) => `<li><a href="${f}">${esc(t)}</a><span>${esc(d)}</span></li>`).join('\n')}
</ul>
<h2>${L('How these notes are made', 'ഈ കുറിപ്പുകൾ തയ്യാറാക്കിയ വിധം')}</h2>
<ul>
${L(`<li>Every figure comes from the data behind the <a href="../">3D map</a>, and every table row links to the pages it was read from.</li>
<li>Where sources disagree on a figure, the row says “sources differ” and shows the range.</li>
<li>The tables hold the places this project has researched. They are not a complete gazetteer.</li>
<li>Each page prints cleanly on A4 paper as revision notes.</li>`, `<li>എല്ലാ കണക്കുകളും <a href="${MAP}">3D ഭൂപടത്തിനു</a> പിന്നിലെ വിവരശേഖരത്തിൽനിന്നാണ്; പട്ടികയിലെ ഓരോ വരിയിലും അതിലെ വിവരങ്ങൾ എടുത്ത പേജുകളിലേക്കുള്ള ലിങ്കുണ്ട്.</li>
<li>ഒരു കണക്കിൽ ഉറവിടങ്ങൾ യോജിക്കാത്തിടത്ത് “ഉറവിടങ്ങളിൽ വ്യത്യാസം” എന്നു കാണിച്ച്, കാണുന്ന കണക്കുകൾ നൽകിയിട്ടുണ്ട്.</li>
<li>ഈ പദ്ധതി പഠിച്ച സ്ഥലങ്ങളാണ് പട്ടികകളിൽ; എല്ലാ സ്ഥലങ്ങളുടെയും സമ്പൂർണ പട്ടികയല്ല.</li>
<li>ഓരോ പേജും A4 കടലാസിൽ പഠനക്കുറിപ്പായി അച്ചടിക്കാം.</li>
<li>മലയാളം പരിഭാഷ ഒരു ഭാഷാവിദഗ്ധൻ വായിച്ചു പരിശോധിച്ചിട്ടില്ല; സംശയം തോന്നുന്നിടത്ത് ഇംഗ്ലീഷ് പേജുമായി ഒത്തുനോക്കുക.</li>`)}
</ul>
${L(`<p>See also the <a href="../places/">place pages</a>, the <a href="../roads/">ghat roads of Kerala</a> and the <a href="../data.html">open data</a>.</p>`,
  `<p>ഇവയും കാണുക: <a href="../../roads/ml/">കേരളത്തിലെ ചുരം റോഡുകൾ</a>, <a href="../../places/" hreflang="en">സ്ഥലങ്ങളുടെ പേജുകൾ (ഇംഗ്ലീഷിൽ)</a>, <a href="../../data.html" hreflang="en">ഓപ്പൺ ഡാറ്റ (ഇംഗ്ലീഷിൽ)</a>.</p>`)}
</div>
</div>
`;
    pg.hub = true; pages.unshift(pg); }

  // ItemList for the ranked pages
  for (const pg of pages) if (pg.ranked) pg.list = { '@context': 'https://schema.org', '@type': 'ItemList', name: pg.h1, numberOfItems: pg.ranked.length, itemListElement: pg.ranked.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: nm(p.n), url: new URL(placeHref(p.n), SITE + 'learn/' + (G ? 'ml/' : '')).href })) };
  return { lang, G, L, nm, pages, LEARN, dir: G ? path.join(OUT, 'ml') : OUT, base: SITE + 'learn/' + (G ? 'ml/' : ''), MAP };
}
const EN = build('en'), ML = build('ml'), BUILDS = [EN, ML];
const twin = (B, pg) => (B.G ? EN : ML).pages.find(q => q.file === pg.file);   // the same page in the other language, if there is one

// ---------- render ----------
// ---------- render ----------
const CSS = `:root{color-scheme:light dark;--bg:light-dark(#fff,#0c1411);--ink:light-dark(#14201b,#e8efe9);--mute:light-dark(#53625b,#9db0a6);--line:light-dark(#d9e1dc,#24352e);--acc:light-dark(#c2411c,#ff8a63);--land:light-dark(#f3f1e7,#1b2a23);--sea:light-dark(#dcebf3,#0d1a22);--riv:light-dark(#3f86bd,#6fb1e0);--soft:light-dark(#f4f7f5,#13201b)}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 "Hanken Grotesk",system-ui,-apple-system,sans-serif}
nav,main,footer{max-width:1240px;margin:0 auto;padding:16px 20px}nav{font-size:15px;color:var(--mute)}a{color:var(--acc)}
h1{font:500 clamp(32px,6vw,48px)/1.08 Newsreader,Georgia,serif;letter-spacing:-.015em;margin:12px 0 14px;text-wrap:balance;max-width:20em}h2{font:500 25px/1.2 Newsreader,Georgia,serif;margin:34px 0 10px}
main>p,main>ul,.split>div>p{max-width:46em}.lead{font-size:19px}.note{font-size:15px;color:var(--mute)}
.go{display:inline-block;background:#c2411c;color:#fff;text-decoration:none;font-weight:600;padding:11px 20px;border-radius:999px;margin:4px 8px 8px 0}
.pr{font:inherit;font-weight:600;color:var(--acc);background:none;border:0;box-shadow:inset 0 0 0 2px var(--acc);padding:11px 20px;border-radius:999px;cursor:pointer}
.split{display:grid;grid-template-columns:minmax(0,300px) minmax(0,1fr);gap:8px 30px;align-items:start;margin-top:18px}.split>div>h2:first-child{margin-top:0}
figure.loc{margin:0;position:sticky;top:12px}figcaption{font-size:13px;color:var(--mute);margin-top:6px}
svg.map{display:block;width:100%;height:auto;border-radius:12px;border:1px solid var(--line)}
svg .sea{fill:var(--sea)}svg .land{fill:var(--land);stroke:var(--mute);stroke-width:.7;stroke-linejoin:round}svg .st{fill:none;stroke:var(--mute);stroke-width:.5;stroke-dasharray:2 2;opacity:.7}
svg .rv{fill:none;stroke:var(--riv);stroke-width:1.2;stroke-linejoin:round;stroke-linecap:round}svg .rd{fill:none;stroke:var(--acc);stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}
svg .mk{fill:var(--acc);stroke:var(--bg);stroke-width:1}svg .ld{stroke:var(--ink);stroke-width:.6;opacity:.6}
svg .lb{font:700 11px "Hanken Grotesk",system-ui,sans-serif;fill:var(--ink);paint-order:stroke;stroke:var(--land);stroke-width:3px;stroke-linejoin:round}
svg .sl{font:600 10px "Hanken Grotesk",system-ui,sans-serif;fill:var(--mute);letter-spacing:.08em;text-transform:uppercase;opacity:.85}
.tw{overflow-x:auto;margin:0 0 12px}table.t{border-collapse:collapse;width:100%;font-size:15.5px;line-height:1.45}
.t th,.t td{text-align:left;padding:8px 12px 8px 0;border-bottom:1px solid var(--line);vertical-align:top}.t th{color:var(--mute);font-weight:600;font-size:13.5px}
.t td.rk{color:var(--mute);font-variant-numeric:tabular-nums}.t td.nm{font-weight:600}.t td.hc{min-width:6.5em}.t td.hc .dq{display:inline-block;line-height:1.3}.t td.sc{font-size:13px;color:var(--mute);max-width:13em}.t td.sc a{color:var(--mute)}
.t.kv td.nm{width:11em;color:var(--mute);font-weight:500}.t.wide{font-size:14.5px}
.nat{display:block;font:400 14px/1.4 "Noto Sans Malayalam","Nirmala UI",system-ui,sans-serif;color:light-dark(#1f5d45,#8fd6b4)}.aka{display:block;font-weight:400;font-size:13px;color:var(--mute)}
.m3d{font-size:11px;font-weight:700;text-decoration:none;border:1px solid currentColor;border-radius:5px;padding:0 4px;margin-left:2px;vertical-align:1px}
.dq{font-size:12.5px;color:light-dark(#8a5a00,#f0c060);background:light-dark(#fff4d6,#2c2410);border-radius:5px;padding:1px 6px;white-space:normal}.na{color:var(--mute);font-size:13.5px}
ul.key{padding-left:20px}ul.key li{margin:4px 0}
ul.cards{list-style:none;padding:0;margin:0}ul.cards li{padding:11px 0;border-bottom:1px solid var(--line)}ul.cards a{display:block;font:500 21px/1.25 Newsreader,Georgia,serif}ul.cards span{color:var(--mute);font-size:15.5px}
.more{columns:2 280px;padding-left:20px}.sources{font-size:14px;color:var(--mute);padding-left:20px;columns:2 320px}.sources li{break-inside:avoid;margin-bottom:4px}.sources b{color:var(--ink);font-weight:600}
footer{border-top:1px solid var(--line);margin-top:30px;color:var(--mute);font-size:15px}.ponly{display:none}
.upd{font-size:14px;color:var(--mute);margin:0 0 10px}.toc{font-size:15px;line-height:2;margin:0 0 16px;padding:8px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}.toc a{margin-right:14px;display:inline-block}.toc b{margin-right:8px;font-weight:600}
figure.loc.solo{position:static;max-width:340px;margin:0 0 14px}
.base{border:2px solid var(--acc);border-radius:12px;padding:2px 18px 6px;margin:18px 0 6px;background:var(--soft);max-width:48em}.base h2{margin-top:12px}.pgs{font-size:12.5px;color:var(--mute)}.pgs a,.t td.sc a.pg{color:var(--mute);white-space:nowrap}
.cite{font-size:15px;max-width:52em}.sources .pp{opacity:.8}h2.srch{font-size:18px;margin-top:18px}
nav .lang{float:right;margin-left:12px;font-weight:600;font-family:"Noto Sans Malayalam","Hanken Grotesk","Nirmala UI",system-ui,sans-serif}
ul.qa{list-style:none;padding:0;margin:0;max-width:46em}ul.qa li{padding:10px 0;border-bottom:1px solid var(--line)}ul.qa .q{display:block;font-weight:600}ul.qa .an{display:block}
html[lang=ml] body{font-family:"Noto Sans Malayalam","Hanken Grotesk","Nirmala UI",system-ui,sans-serif;line-height:1.75;overflow-wrap:break-word}
html[lang=ml] h1{font:600 clamp(27px,6.4vw,44px)/1.3 "Noto Serif Malayalam","Noto Sans Malayalam","Nirmala UI",serif;letter-spacing:0;max-width:24em}
html[lang=ml] h2{font:600 23px/1.4 "Noto Serif Malayalam","Noto Sans Malayalam","Nirmala UI",serif}
html[lang=ml] ul.cards a{font:600 19px/1.5 "Noto Serif Malayalam","Noto Sans Malayalam","Nirmala UI",serif}
html[lang=ml] table.t{line-height:1.6}html[lang=ml] .t.wide{font-size:13.5px}html[lang=ml] .t td.sc{overflow-wrap:anywhere;max-width:9.5em;font-size:12.5px}html[lang=ml] .t th{font-size:13px}html[lang=ml] .t.kv td.nm{width:12em}
html[lang=ml] svg .lb,html[lang=ml] svg .sl{font-family:"Noto Sans Malayalam","Nirmala UI",system-ui,sans-serif;letter-spacing:0;text-transform:none}html[lang=ml] svg .lb{font-weight:600}
html[lang=ml] .nat{font:400 13px/1.4 "Hanken Grotesk",system-ui,sans-serif;color:var(--mute)}html[lang=ml] [lang=en]{font-family:"Hanken Grotesk",system-ui,sans-serif}
@media screen and (max-width:1500px){html[lang=ml] .split{grid-template-columns:1fr}html[lang=ml] figure.loc{position:static;max-width:360px;margin:0 auto 8px}}
@media(max-width:1100px){.split{grid-template-columns:1fr}figure.loc{position:static;max-width:360px;margin:0 auto 8px}}
@media(max-width:640px){body{font-size:16.5px}.t thead{position:absolute;left:-9999px}.t tr{display:block;padding:10px 0;border-bottom:1px solid var(--line)}.t td{display:block;border:0;padding:2px 0;white-space:normal}
.t td::before{content:attr(data-l) ": ";color:var(--mute);font-size:13px;font-weight:400}.t td.nm::before,.t td.rk::before{content:none}.t td.nm{font-size:18px}.t td.rk{float:left;margin-right:8px;font-size:18px}.t td.rk::after{content:"."}
.t.kv td.nm{width:auto;font-size:14px}.t.kv td:nth-child(2)::before{content:none}.nat,.aka{display:inline}}
@media print{@page{size:A4;margin:14mm 13mm}:root{color-scheme:light}html{print-color-adjust:exact;-webkit-print-color-adjust:exact}body{font:10pt/1.4 Georgia,"Times New Roman",serif;color:#000;background:#fff}
nav,footer,.go,.pr,.m3d,.more,.moreh,.t td.sc,.t th:last-child{display:none}main{max-width:none;padding:0}main>p,main>ul,.split>div>p{max-width:none}
h1{font:700 19pt/1.15 Georgia,serif;margin:0 0 6pt;max-width:none}h2{font:700 12.5pt/1.2 Georgia,serif;margin:12pt 0 4pt;break-after:avoid}.lead{font-size:10.5pt}.note{font-size:8.5pt;color:#333}
a{color:#000;text-decoration:none}.split{grid-template-columns:58mm 1fr;gap:0 6mm;margin-top:6pt}figure.loc,figure.loc.solo{position:static;break-inside:avoid;margin:0}figure.loc.solo{max-width:48mm;margin:0 0 3mm}.tw{overflow:visible}svg.map{max-height:150mm;border-color:#999}figcaption{font-size:7.5pt;color:#333}
table.t{font-size:8.5pt;line-height:1.3}.t.wide{font-size:7.5pt;line-height:1.25}.t.wide .nat{font-size:7pt}.t td.sc{max-width:none}.t th,.t td{padding:3pt 6pt 3pt 0;border-bottom:.5pt solid #999}.t th{font-size:8pt;color:#000}.t thead{display:table-header-group}.t tr{break-inside:avoid}.t td.hc{white-space:nowrap}
.nat{font-size:8pt;color:#000}.aka,.na{font-size:8pt;color:#333}.dq{font-size:7.5pt;background:none;color:#000;border:.5pt solid #666;padding:0 3pt}ul.key li{margin:1pt 0}
.sources{font-size:7pt;color:#000;columns:2;column-gap:10mm;padding-left:6mm}.sources a::after{content:""}.ponly{display:block;font-size:8pt;color:#333;margin:0 0 6pt}.toc{display:none}.upd{font-size:8pt;color:#333;margin:0}
html[lang=ml] body{font:9.5pt/1.5 "Noto Serif Malayalam","Noto Sans Malayalam","Nirmala UI",serif}html[lang=ml] h1{font:700 17pt/1.3 "Noto Serif Malayalam","Noto Sans Malayalam","Nirmala UI",serif;margin:0 0 6pt;max-width:none}
html[lang=ml] h2{font:700 12pt/1.35 "Noto Serif Malayalam","Noto Sans Malayalam","Nirmala UI",serif}html[lang=ml] table.t{line-height:1.4}html[lang=ml] .t.wide{font-size:7.5pt}html[lang=ml] .t th{font-size:7.5pt}html[lang=ml] .nat{font-size:7pt;color:#333}
html[lang=ml] ul.cards a{font-size:11.5pt}ul.qa li{padding:3pt 0;border-bottom:.5pt solid #999;break-inside:avoid}
svg .lb{font-size:11px}ul.cards a{font-size:12pt}ul.cards li{padding:4pt 0}
.base{border:1pt solid #000;background:none;padding:0 8pt 2pt;margin:6pt 0;max-width:none;break-inside:avoid}.base h2{margin-top:5pt}.pgs{font-size:7pt;color:#333}.cite{font-size:8pt;max-width:none}h2.srch{font-size:9pt}}
`;
function render(pg, B) {
  const { G, L, nm, LEARN } = B, url = B.base + (pg.hub ? '' : pg.file), img = SITE + 'docs/share.jpg', tw = twin(B, pg), UP = G ? '../' : '';
  const alt = l => SITE + 'learn/' + (l === 'ml' ? 'ml/' : '') + (pg.hub ? '' : pg.file), hubName = L('Learn', 'പഠനക്കുറിപ്പുകൾ');
  const crumbs = [[L('Western Ghats 3D Map', SITE_ML), SITE + (G ? '?lang=ml' : '')], [hubName, B.base], ...(pg.hub ? [] : [[pg.crumb, url]])];
  const org = { '@type': 'Organization', name: 'Western Ghats 3D Map', url: SITE };
  const ld = [pg.hub
    ? { '@context': 'https://schema.org', '@type': 'ItemList', name: pg.h1, description: pg.desc, url, ...(G ? { inLanguage: 'ml' } : {}), numberOfItems: LEARN.length, itemListElement: LEARN.map(([f, t], i) => ({ '@type': 'ListItem', position: i + 1, name: t, url: B.base + f })) }
    : { '@context': 'https://schema.org', '@type': 'Article', headline: pg.h1, description: pg.desc, url, mainEntityOfPage: url, inLanguage: B.lang, image: img, datePublished: PUBLISHED, dateModified: G ? ML_MOD : MODIFIED, author: org, publisher: org,
      isAccessibleForFree: true, about: { '@type': 'Place', name: nm('Western Ghats') },
      citation: [...(pg.fw ? [{ '@type': 'Report', name: FWD.source.title, author: FWD.source.authors.map(n => ({ '@type': 'Person', name: n })), publisher: { '@type': 'Organization', name: FWD.source.publisher }, datePublished: String(FWD.source.year), isbn: FWD.source.isbn, url: FWD.source.url }] : []),
        ...new Set([...pg.used.values()].filter(r => !r.fw).flatMap(r => r.sources))] },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) }];
  if (!pg.hub && pg.list) ld.splice(1, 0, pg.list);
  const srcs = [...pg.used.values()].filter(r => r.sources.length && !r.fw).sort((x, y) => x.name.localeCompare(y.name));
  // a page built on the report: the full citation, the terms of reuse, then one line for each fact record with its page
  const fwRecs = FWD.facts.filter(f => pg.used.has('fw:' + f.id)), fwPage = x => `${L('p.', 'പേജ്')} ${x[0]} <span class="pp">(${L('PDF page', 'PDF പേജ്')} ${x[1]})</span>`;
  const citeHtml = `${esc(FWD.source.cite).replace(esc(FWD.source.title), `<i>${esc(FWD.source.title)}</i>`)}`;
  const fwSources = !pg.fw ? '' : `<p class="cite">${G ? `<span lang="en">${citeHtml.replace(/<i>([^<]*)<\/i>/, '<span class="ti" lang="en">$1</span>')}</span>` : citeHtml} <a href="${FWD.source.url}"${G ? ' lang="en"' : ''}>${G ? 'PDF: portals.iucn.org' : 'Read the report (PDF, portals.iucn.org)'}</a></p>
<p class="note">${L(`Every figure on this page comes from that one report. The report allows reproduction for educational or other non-commercial purposes when the source is fully acknowledged, and this page is offered on those terms: facts and figures only, in this site's own words. No sentence, photograph, map or chart of the report is reproduced. Each line below is one fact record in this project's data, with the page of the report it was read from; the link opens the PDF at that page. Page numbers are the printed ones. The figures were checked against the report in ${PUBLISHED.slice(0, 4)}.`,
  `ഈ പേജിലെ എല്ലാ കണക്കുകളും ആ ഒരൊറ്റ റിപ്പോർട്ടിൽനിന്നാണ്. ഉറവിടം പൂർണമായി രേഖപ്പെടുത്തിയാൽ വിദ്യാഭ്യാസപരമോ വാണിജ്യേതരമോ ആയ ആവശ്യങ്ങൾക്ക് റിപ്പോർട്ട് പുനരുപയോഗിക്കാൻ അനുവാദമുണ്ട്; ആ വ്യവസ്ഥയിലാണ് ഈ പേജ്: വസ്തുതകളും കണക്കുകളും മാത്രം, ഈ സൈറ്റിന്റെ സ്വന്തം വാക്കുകളിൽ. റിപ്പോർട്ടിലെ ഒരു വാക്യമോ ഫോട്ടോയോ ഭൂപടമോ ചിത്രമോ ഇവിടെ പകർത്തിയിട്ടില്ല. താഴെയുള്ള ഓരോ വരിയും ഈ പദ്ധതിയുടെ വിവരശേഖരത്തിലെ ഒരു വസ്തുതാരേഖയാണ്; അതു വായിച്ചെടുത്ത റിപ്പോർട്ടിലെ പേജും ഒപ്പമുണ്ട്. ലിങ്ക് ആ പേജിൽ PDF തുറക്കും. പേജ് നമ്പറുകൾ അച്ചടിച്ചവയാണ്. കണക്കുകൾ റിപ്പോർട്ടുമായി ഒത്തുനോക്കിയത് ${PUBLISHED.slice(0, 4)}-ൽ.`)}</p>
<ol class="sources">
${fwRecs.map(f => `<li id="src-fw-${f.id}"><b>${esc(L(f.en, f.ml))}:</b> <a href="${fwUrl(f)}">${fwPage(f.pp[0])}</a>${f.pp.slice(1).map(x => ', ' + fwPage(x)).join('')}</li>`).join('\n')}
</ol>
<h2 class="srch">${L('Places linked on this page', 'ഈ പേജിൽ ലിങ്ക് ചെയ്ത സ്ഥലങ്ങൾ')}</h2>`;
  const others = LEARN.filter(([f]) => f !== pg.file);
  // a jump menu on long pages: every h2 gets an id, and the menu lists them
  const MONTHS_ML = ['ജനുവരി', 'ഫെബ്രുവരി', 'മാർച്ച്', 'ഏപ്രിൽ', 'മേയ്', 'ജൂൺ', 'ജൂലൈ', 'ഓഗസ്റ്റ്', 'സെപ്റ്റംബർ', 'ഒക്ടോബർ', 'നവംബർ', 'ഡിസംബർ'], MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const dayText = d => { const [y, m, dd] = d.split('-').map(Number); return G ? `${y} ${MONTHS_ML[m - 1]} ${dd}` : `${dd} ${MONTHS_EN[m - 1]} ${y}`; };
  let hN = 0; const heads = [];
  const body = pg.body.trim().replace(/<h2( id="([^"]+)")?((?: class="[^"]*")?)>([\s\S]*?)<\/h2>/g, (m0, a0, id, cls, inner) => { const i = id || 'sec-' + (++hN); heads.push([i, inner.replace(/<[^>]+>/g, '')]); return `<h2 id="${i}"${cls}>${inner}</h2>`; });
  const toc = !pg.hub && heads.length > 2 ? `<p class="toc"><b>${L('On this page', 'ഈ പേജിൽ')}:</b> ${heads.map(([i, t]) => `<a href="#${i}">${t}</a>`).join('')}<a href="#sources">${L('Sources', 'ഉറവിടങ്ങൾ')}</a></p>\n` : '';
  const srcA = u => { const rf = REFS.get(u), t = rf ? rf.t + (rf.p ? ' (' + rf.p + (rf.d ? ', ' + rf.d : '') + ')' : '') : host(u), mlw = /^Wikipedia \(ml\): /.test(t); return `<a href="${esc(u)}"${G && !mlw ? ' lang="en"' : ''}>${esc(G && mlw ? t.replace('Wikipedia (ml): ', 'വിക്കിപീഡിയ (മലയാളം): ') : t)}</a>`; };
  // hreflang: both languages name each other and themselves; the English page is the default. A page with no twin names only itself.
  const hreflang = tw ? `<link rel="alternate" hreflang="en" href="${alt('en')}"><link rel="alternate" hreflang="ml" href="${alt('ml')}"><link rel="alternate" hreflang="x-default" href="${alt('en')}">` : `<link rel="alternate" hreflang="${B.lang}" href="${url}">`;
  const sw = !tw ? '' : G ? `<a class="lang" href="../${pg.hub ? '' : pg.file}" lang="en" hreflang="en">English</a>` : `<a class="lang" href="ml/${pg.hub ? '' : pg.file}" lang="ml" hreflang="ml">മലയാളം</a>`;
  return `<!DOCTYPE html>
<html lang="${B.lang}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(pg.title)}</title>
<meta name="description" content="${esc(pg.desc)}">
<meta name="robots" content="max-image-preview:large">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 16%22%3E%3Cpath d=%22M0 14 5 5l3 4 2-3 6 8z%22 fill=%22%23e2552d%22/%3E%3C/svg%3E">
<link rel="canonical" href="${url}">
${hreflang}
<meta property="og:type" content="${pg.hub ? 'website' : 'article'}"><meta property="og:site_name" content="Western Ghats 3D"><meta property="og:locale" content="${G ? 'ml_IN' : 'en_IN'}">${tw ? `<meta property="og:locale:alternate" content="${G ? 'en_IN' : 'ml_IN'}">` : ''}<meta property="og:title" content="${esc(pg.title)}"><meta property="og:description" content="${esc(pg.desc)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${img}">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400..600&amp;family=Hanken+Grotesk:wght@400..700&amp;display=swap" rel="stylesheet">${G ? '<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Malayalam:wght@400;500;600;700&amp;family=Noto+Serif+Malayalam:wght@400;500;600;700&amp;display=swap" rel="stylesheet">' : ''}
<link rel="stylesheet" href="${UP}style.css">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body>
<nav>${sw}<a href="${B.MAP}">${L('Western Ghats 3D Map', SITE_ML)}</a> <span>/</span> ${pg.hub ? hubName : `<a href="./">${hubName}</a>`}</nav>
<main>
<h1>${esc(pg.h1)}</h1>
<p class="upd">${L('Updated', 'പുതുക്കിയത്:')} <time datetime="${G ? ML_MOD : MODIFIED}">${dayText(G ? ML_MOD : MODIFIED)}</time></p>
<p class="ponly">${L('Revision notes from the Western Ghats 3D Map:', SITE_ML + ' എന്ന സൈറ്റിലെ പഠനക്കുറിപ്പ്:')} ${G ? `<span lang="en">${url.replace('https://', '')}</span>` : url.replace('https://', '')}</p>
${toc}${body}
<p><a class="go" href="${B.MAP}">${L('Open the 3D map', '3D ഭൂപടം തുറക്കുക')}</a><button class="pr" type="button" onclick="window.print()">${L('Print these notes', 'ഈ കുറിപ്പ് അച്ചടിക്കുക')}</button></p>
${/class="na" title/.test(pg.body) ? `<p class="note">${pg.fw ? L('A dash in a table means the report gives no figure for that cell.', 'പട്ടികയിലെ വര (–): ആ കളത്തിനുള്ള കണക്ക് റിപ്പോർട്ടിലില്ല.') : L('A dash in a table means no sourced figure was found for that cell.', 'പട്ടികയിലെ വര (–): ആ കളത്തിന് ഉറവിടമുള്ള കണക്ക് കണ്ടെത്തിയില്ല.')}</p>` : ''}
${pg.hub ? '' : `<h2 class="moreh">${L('More notes', 'മറ്റു കുറിപ്പുകൾ')}</h2>
<ul class="more">
${others.map(([f, t]) => `<li><a href="${f}">${esc(t)}</a></li>`).join('\n')}
<li><a href="./">${L('All notes', 'എല്ലാ കുറിപ്പുകളും')}</a></li>
</ul>`}
<h2 id="sources">${L('Sources', 'ഉറവിടങ്ങൾ')}</h2>
${fwSources}<p class="note">${L(`Each line names a record in the map's data and the pages its facts were read from. Short field texts are shown as the project's fact files have them. Figures were read in ${PUBLISHED.slice(0, 4)}; links are not re-checked.`,
  `ഓരോ വരിയിലും ഭൂപടത്തിന്റെ വിവരശേഖരത്തിലെ ഒരു രേഖയുടെ പേരും, അതിലെ വസ്തുതകൾ എടുത്ത പേജുകളും. വസ്തുതകളുടെ മലയാളം വാചകങ്ങൾ ഭൂപടത്തിന്റെ മലയാളം പതിപ്പിലേതുതന്നെ. കണക്കുകൾ വായിച്ചെടുത്തത് ${PUBLISHED.slice(0, 4)}-ൽ; ലിങ്കുകൾ പിന്നീട് വീണ്ടും പരിശോധിച്ചിട്ടില്ല.`)}</p>
<ol class="sources">
${srcs.map(r => `<li id="src-${slug(r.name)}"><b>${esc(nm(r.name))}:</b> ${r.sources.map(srcA).join(', ')}</li>`).join('\n')}
</ol>
</main>
<footer><p>${L(`Part of the <a href="../">Western Ghats 3D Map</a>, a free, open-source terrain map of the Western Ghats, the Deccan and India. <a href="../data.html">Open data</a>. <a href="https://github.com/Laequee/western-ghats-3d">Source on GitHub</a>.`,
  `<a href="${B.MAP}">${SITE_ML}</a> എന്ന സൗജന്യ, ഓപ്പൺ സോഴ്സ് ത്രിമാന ഭൂപടത്തിന്റെ ഭാഗമാണ് ഈ പേജ്. <a href="./">എല്ലാ കുറിപ്പുകളും</a> · <a href="../../roads/ml/">ചുരം റോഡുകൾ</a> · <a href="https://github.com/Laequee/western-ghats-3d">സോഴ്സ് കോഡ് ഗിറ്റ്ഹബിൽ</a>.`)}</p></footer>
</body>
</html>
`;
}

fs.mkdirSync(path.join(OUT, 'ml'), { recursive: true });
for (const d of [OUT, path.join(OUT, 'ml')]) for (const f of fs.readdirSync(d)) if (/\.html$|^style\.css$/.test(f)) fs.rmSync(path.join(d, f));
fs.writeFileSync(path.join(OUT, 'style.css'), CSS);
const html = new Map(), key = (B, pg) => (B.G ? 'ml/' : '') + pg.file;
for (const B of BUILDS) for (const pg of B.pages) { const h = render(pg, B); html.set(key(B, pg), h); fs.writeFileSync(path.join(B.dir, pg.file), h); }
const urlList = BUILDS.flatMap(B => B.pages.map(pg => B.base + (pg.hub ? '' : pg.file)));
if (URLS) fs.writeFileSync(URLS, urlList.join('\n') + '\n');
if (URLS_ML) fs.writeFileSync(URLS_ML, ML.pages.map(pg => ML.base + (pg.hub ? '' : pg.file)).join('\n') + '\n');
console.log(`Wrote ${EN.pages.length} pages to learn/ and ${ML.pages.length} to learn/ml/ (data last changed ${MODIFIED}; data/ml.js ${ML_MOD}).`);
for (const B of BUILDS) for (const pg of B.pages) { const h = html.get(key(B, pg)); console.log(`  ${key(B, pg)}: ${(h.match(/<tr data-rec=/g) || []).length} table rows, ${pg.used.size} records, ${(Buffer.byteLength(h) / 1024).toFixed(0)} KB`); }
if (MISMATCH.length) { console.log('Map label and fact file give different heights:'); MISMATCH.forEach(m => console.log('  ' + m)); }
console.log(`Malayalam: ${OWN_USED.size} strings translated in this file (not yet in data/ml.js), ${MISS.size} with no Malayalam at all.`);
{ const stale = [...Object.keys(OWN_T).filter(k => MLD.t[k]), ...Object.keys(OWN_N).filter(k => MLD.names[k])]; if (stale.length) console.log(`  ${stale.length} hand-made translations are now in data/ml.js and no longer used here: ${stale.slice(0, 8).join(' | ')}${stale.length > 8 ? ' ...' : ''}`); }
if (OWN_LIST) fs.writeFileSync(OWN_LIST, JSON.stringify({ note: 'English beside the Malayalam written in tools/build_learn.js. data: field texts and names not yet in data/ml.js. wording: labels, headings and sentences (HTML and ${...} already filled in).', data: [...OWN_USED], wording: [...PAIRS], missing: [...MISS] }, null, 1));

// ---------- checker ----------
if (CHECK) {
  let fails = 0, checks = 0, warns = 0; const fail = (file, msg) => { fails++; console.log(`FAIL ${file}: ${msg}`); }, ok = () => checks++, warn = (file, msg) => { warns++; console.log(`warn ${file}: ${msg}`); };
  const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const strip = s => unesc(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  const nums = s => (s.match(/\d[\d,]*(?:\.\d+)?/g) || []).map(x => x.replace(/,/g, '').replace(/^0+(?=\d)/, ''));
  const recText = name => { if (byName.has(name)) { const p = byName.get(name); return JSON.stringify([p, F[name]]) + ` ${p.lat.toFixed(2)} ${p.lon.toFixed(2)}`; }
    if (roadByName.has(name)) { const c = roadByName.get(name), { el, line, m, ...o } = c; return JSON.stringify(o); }
    if (FW.has(name)) return JSON.stringify(FW.get(name).v);   // only the figures: not the page numbers, not the wording
    if (RF.has(name)) return JSON.stringify(RF.get(name));
    return null; };
  const strs = (v, out = []) => { if (typeof v === 'string') out.push(v); else if (v && typeof v === 'object') for (const k in v) if (k !== 'line' && k !== 'el' && k !== 'm') strs(v[k], out); return out; };
  const recStrings = name => byName.has(name) ? strs([byName.get(name), F[name]]) : RF.has(name) ? strs(RF.get(name)) : strs(roadByName.get(name));
  // the same strings as a Malayalam page may show them: the entry in data/ml.js (or the hand-made one), and a road's own Malayalam fields
  const recStringsMl = name => [...recStrings(name).map(s => MLD.t[s] || mlFig(s) || OWN_T[s]).filter(Boolean), ...(roadByName.has(name) ? strs(Object.values(roadByName.get(name).m || {})) : [])];
  const slugs = new Set([...P.map(p => slug(p.n)), ...C.map(c => slug(c.n))]);
  const VOID = new Set(['meta', 'link', 'br', 'img', 'hr', 'input', 'rect', 'path', 'circle']);
  const titles = new Map(), descs = new Map();
  // titles and descriptions already used elsewhere on the site
  for (const dir of ['places', 'roads', 'roads/ml', '']) { const d = path.join(ROOT, dir); if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d).filter(f => f.endsWith('.html'))) { const h = fs.readFileSync(path.join(d, f), 'utf8'), t = (h.match(/<title>([^<]*)<\/title>/) || [])[1], ds = (h.match(/<meta name="description" content="([^"]*)"/) || [])[1];
      if (t) titles.set(unesc(t), (dir || '.') + '/' + f); if (ds) descs.set(unesc(ds), (dir || '.') + '/' + f); } }
  // Latin-script words a Malayalam page may carry outside an element marked lang="en": abbreviations and road numbers
  const LATIN_OK = new Set(['3D', 'A4', 'NH', 'SH', 'PSC', 'KK', 'PDF', 'EX', 'EW', 'CR', 'EN', 'VU', 'NT', 'LC', 'DD', 'ii', 'vii', 'viii']);   // also: Red List category codes, roman page numbers
  const alts = h => Object.fromEntries([...h.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map(m => [m[1], m[2]]));
  for (const B of BUILDS) for (const pg of B.pages) { const file = key(B, pg), h = html.get(file), G = B.G, url = B.base + (pg.hub ? '' : pg.file);
    // 1. tags balanced
    { const body = h.replace(/<!DOCTYPE[^>]*>/, '').replace(/<script[\s\S]*?<\/script>/g, m => m.startsWith('<script type="application/ld+json"') ? '<script></script>' : m), st = []; let bad = '';
      for (const m of body.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|[^>"])*?)(\/?)>/g)) { const [, close, tag0, , self] = m, tag = tag0.toLowerCase(); if (VOID.has(tag) || self) { if (close) bad = 'closing void ' + tag; continue; }
        if (!close) st.push(tag); else if (st.pop() !== tag) { bad = `</${tag}> does not match at offset ${m.index}`; break; } }
      if (!bad && st.length) bad = 'unclosed ' + st.join(','); bad ? fail(file, 'tags: ' + bad) : ok(); }
    // 2. one h1
    (h.match(/<h1[\s>]/g) || []).length === 1 ? ok() : fail(file, 'h1 count is not 1');
    // 3. unique title and description, sensible lengths, self canonical, language
    { const t = unesc((h.match(/<title>([^<]*)<\/title>/) || [])[1] || ''), d = unesc((h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '');
      !t ? fail(file, 'no title') : titles.has(t) ? fail(file, 'title also used by ' + titles.get(t)) : (titles.set(t, 'learn/' + file), ok());
      !d ? fail(file, 'no description') : descs.has(d) ? fail(file, 'description also used by ' + descs.get(d)) : (descs.set(d, 'learn/' + file), ok());
      // Malayalam is counted in letters a reader sees, and kept shorter because the letters are wider
      const [tMax, dMin, dMax] = G ? [52, 60, 150] : [65, 70, 165];
      vis(t) > tMax ? fail(file, `title is ${vis(t)} characters`) : ok(); vis(d) < dMin || vis(d) > dMax ? fail(file, `description is ${vis(d)} characters`) : ok();
      h.includes(`<link rel="canonical" href="${url}">`) && (h.match(/<link rel="canonical"/g) || []).length === 1 ? ok() : fail(file, 'canonical is not the page\'s own address');
      h.includes(`<html lang="${B.lang}">`) ? ok() : fail(file, 'wrong html lang'); }
    // 3b. hreflang: en, ml and x-default on both versions, each naming itself and the other, and both versions agreeing; a visible language switch
    { const tw = twin(B, pg), mine = alts(h), enU = SITE + 'learn/' + (pg.hub ? '' : pg.file), mlU = SITE + 'learn/ml/' + (pg.hub ? '' : pg.file);
      if (tw) { const theirs = alts(html.get(key(G ? EN : ML, tw)));
        mine.en === enU && mine.ml === mlU && mine['x-default'] === enU && Object.keys(mine).length === 3 ? ok() : fail(file, 'hreflang links are not en, ml and x-default with the right addresses');
        JSON.stringify(mine) === JSON.stringify(theirs) ? ok() : fail(file, 'hreflang links differ from those of the other language version');
        mine[B.lang] === url ? ok() : fail(file, 'hreflang does not name the page itself');
        fs.existsSync(path.join(G ? EN.dir : ML.dir, pg.file)) ? ok() : fail(file, 'the other language version is not on disk');
        const sw = G ? `<a class="lang" href="../${pg.hub ? '' : pg.file}" lang="en" hreflang="en">English</a>` : `<a class="lang" href="ml/${pg.hub ? '' : pg.file}" lang="ml" hreflang="ml">മലയാളം</a>`;
        h.includes(sw) ? ok() : fail(file, 'no language switch');
      } else { Object.keys(mine).length === 1 && mine[B.lang] === url ? ok() : fail(file, 'a page with no twin must carry only its own hreflang'); /class="lang"/.test(h) ? fail(file, 'language switch on a page with no twin') : ok(); } }
    // 4. local links resolve; external links are data sources or the site's own
    { const ids = new Set([...h.matchAll(/\sid="([^"]+)"/g)].map(m => m[1])), allowed = new Set([...[...pg.used.values()].flatMap(r => r.sources), ...(pg.extra || [])]); let bad = 0;
      for (const m of h.matchAll(/<a\s[^>]*href="([^"]*)"[^>]*>/g)) { const u = unesc(m[1]);
        if (/^https?:/.test(u)) { if (!allowed.has(u) && !u.startsWith('https://github.com/Laequee/western-ghats-3d')) { bad++; fail(file, 'external link not from a used record: ' + u); } continue; }
        const [pq, frag] = u.split('#'), [p0, query] = pq.split('?'); if (pq === '') { if (!ids.has(frag)) { bad++; fail(file, 'no id for #' + frag); } continue; }
        let target = path.join(B.dir, p0);
        if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
        if (!fs.existsSync(target)) { bad++; fail(file, 'broken link ' + u); continue; }
        const toMap = path.resolve(target) === path.join(ROOT, 'index.html'), en = /\shreflang="en"/.test(m[0]);
        if (frag != null && frag !== '' && toMap && !slugs.has(frag)) { bad++; fail(file, 'map link #' + frag + ' matches no place or road'); }
        if (G) {   // a Malayalam page opens the map in Malayalam and sends a named ghat road to its Malayalam page
          if (toMap && query !== 'lang=ml') { bad++; fail(file, 'map link without ?lang=ml: ' + u); }
          if (!toMap && query) { bad++; fail(file, 'query string on a link that is not the map: ' + u); }
          const rel = path.relative(ROOT, target).replace(/\\/g, '/');
          if (/^(roads\/[^/]+\.html|places\/|data\.html|learn\/[^/]+\.html)/.test(rel) && !en) { bad++; fail(file, 'link to an English page not marked hreflang="en": ' + u); }
        } else if (query) { bad++; fail(file, 'query string in a link: ' + u); } }
      if (G) for (const c of C) { const s = slug(c.n); if (new RegExp(`#${s}"`).test(h) && exists('roads/ml/' + s + '.html') && !h.includes(`href="../../roads/ml/${s}.html"`)) { bad++; fail(file, `${c.n} is named but not linked to roads/ml/`); } }
      if (!bad) ok();
      /<img\b/.test(h) || [...h.matchAll(/<svg[\s\S]*?<\/svg>/g)].some(m => /https?:|xlink:href|<image|url\(/.test(m[0])) ? fail(file, 'image or external reference in the page') : ok();
      (h.match(/<svg class="map"/g) || []).length >= 1 ? ok() : fail(file, 'no locator map'); }
    // 5. JSON-LD parses and has the expected types
    { const m = h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/); let types = [];
      try { types = JSON.parse(m[1]).map(x => x['@type']); ok(); } catch (e) { fail(file, 'JSON-LD does not parse: ' + e.message); }
      types.includes('BreadcrumbList') && (types.includes('Article') || types.includes('ItemList')) ? ok() : fail(file, 'JSON-LD types are ' + types.join(',')); }
    // 6. every table row and every fact sentence is traceable to source records
    const main = h.slice(h.indexOf('<main>'), h.indexOf('<h2 id="sources">'));
    { const listed = new Set([...h.matchAll(/<li id="src-([^"]+)">/g)].map(m => m[1]));
      const srcUrls = new Set([...h.slice(h.indexOf('<ol class="sources">')).matchAll(/href="([^"]+)"/g)].map(m => unesc(m[1])));
      const rows = [...main.matchAll(/<tr( data-rec="([^"]*)")?>([\s\S]*?)<\/tr>/g)].filter(m => !/<th/.test(m[3]));
      const facts = [...main.matchAll(/<(p|li)([^>]*)\sdata-rec="([^"]*)"[^>]*>([\s\S]*?)<\/\1>/g)];
      const items = [...rows.map(m => ({ kind: 'row', recs: m[2], inner: m[3] })), ...facts.map(m => ({ kind: 'fact', recs: m[3], inner: m[4] }))];
      for (const it of items) { const label = `${it.kind} "${strip(it.inner).slice(0, 50)}"`;
        if (!it.recs) { fail(file, label + ' has no source record'); continue; }
        const names = unesc(it.recs).split('|'), texts = names.map(recText);
        if (texts.some(t => t == null)) { fail(file, label + ' names a record that does not exist: ' + names.join('|')); continue; }
        let bad = 0;
        for (const n of names) { const r = rec(n); if (!r.sources.length) { bad++; fail(file, `${label}: record ${n} has no source`); }
          if (!listed.has(slug(n))) { bad++; fail(file, `${label}: record ${n} is not in the sources list`); }
          for (const u of r.sources) if (!srcUrls.has(u)) { bad++; fail(file, `${label}: source ${u} of ${n} is not linked on the page`); } }
        const pool = new Set(texts.flatMap(nums));
        const parts = it.kind === 'row' ? [...it.inner.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)].map(m => ({ a: m[1], s: m[2] })) : [{ a: '', s: it.inner }];
        for (const c of parts) { if (/\sdata-x/.test(c.a)) continue; const s = strip(c.s.replace(/<span class="(calc|nat)"[^>]*>[\s\S]*?<\/span>/g, ' ').replace(/<a class="(m3d|pg)"[\s\S]*?<\/a>/g, ' '));   // a.pg: a page of the report, checked in 6e
          for (const x of nums(s)) if (!pool.has(x)) { bad++; fail(file, `${label}: the number ${x} is not in ${names.join('|')}`); }
          if (/\sdata-v/.test(c.a)) { const lit = G ? s : s.slice(1); if (!names.some(n => (G ? recStringsMl(n) : recStrings(n)).some(v => v.replace(/\s+/g, ' ').includes(lit)))) { bad++; fail(file, `${label}: text shown as the data's own is not in the record${G ? ' (or its Malayalam in data/ml.js)' : ''}: "${s.slice(0, 60)}"`); } } }
        if (!bad) ok(); }
      // no bare figures in prose that is not tied to a record
      const prose = main.replace(/<tr[\s\S]*?<\/tr>/g, '').replace(/<(p|li)[^>]*\sdata-rec="[^"]*"[^>]*>[\s\S]*?<\/\1>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<span class="calc">[\s\S]*?<\/span>/g, '').replace(/<p class="(?:ponly|upd|toc)">[\s\S]*?<\/p>/g, '');
      for (const m of prose.matchAll(/<(p|li|h2|h3|figcaption)[^>]*>([\s\S]*?)<\/\1>/g)) { const s = strip(m[2]).replace(/\bA4\b|\b3D\b/g, ''); /\d/.test(s) ? fail(file, `figure in prose with no source record: "${s.slice(0, 70)}"`) : ok(); }
      // rows flagged as disputed in the data must say so
      for (const it of items.filter(i => i.kind === 'row')) { const first = unesc(it.recs).split('|')[0], cells = [...it.inner.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)];
        const hasFig = cells.some(c => /class="hc"/.test(c[1])); if (hasFig && est(first) && !(G ? /class="dq"/ : /sources differ/).test(it.inner)) fail(file, `row for ${first} is marked disputed in the data but does not say so`); else ok(); } }
    // 6b. a Malayalam page: no English left in the text. Text inside an element marked lang="en" (English names, source sites) is set aside first.
    if (G) { const body = h.slice(h.indexOf('<body>')).replace(/<script[\s\S]*?<\/script>/g, ''); let t = body, prev;
      do { prev = t; t = t.replace(/<(span|a|i)\b[^>]*\slang="(?:en|la)"[^>]*>[^<]*<\/\1>/g, ' '); } while (t !== prev);   // lang="la": a scientific name, kept in Latin
      const text = strip(t.replace(/<(title)>[\s\S]*?<\/\1>/g, ' ')), runs = (text.match(/[A-Za-z][A-Za-z'’.-]*(?:[ ,;:–-]+[A-Za-z][A-Za-z'’.-]*){2,}/g) || []).filter(r => r.split(/[ ,;:–-]+/).some(w => !LATIN_OK.has(w)));   // a run of codes such as "CR, EN, VU" is not English
      runs.length ? fail(file, `English left in the text: ${[...new Set(runs)].slice(0, 6).map(r => '"' + r.slice(0, 60) + '"').join(', ')}`) : ok();
      const words = [...new Set((text.match(/[A-Za-z][A-Za-z'’-]+/g) || []).filter(w => !LATIN_OK.has(w)))];
      if (words.length) warn(file, `Latin-script words outside lang="en": ${words.slice(0, 20).join(', ')}`);
      /[\u0D00-\u0D7F]/.test(strip((h.match(/<h1>([\s\S]*?)<\/h1>/) || [])[1] || '')) ? ok() : fail(file, 'h1 is not in Malayalam');
      // the head too: title and description in Malayalam
      for (const [what, s] of [['title', (h.match(/<title>([^<]*)<\/title>/) || [])[1] || ''], ['description', (h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '']]) {
        const lat = (unesc(s).match(/[A-Za-z]{2,}/g) || []).filter(w => !LATIN_OK.has(w)); lat.length ? fail(file, `${what} has English words: ${lat.join(', ')}`) : ok(); }
      // attributes a reader meets: table labels on phones, map titles
      const attrs = [...body.matchAll(/\s(?:data-l|aria-label|title)="([^"]*)"/g)].map(m => unesc(m[1])).filter(s => (s.match(/[A-Za-z]{2,}/g) || []).some(w => !LATIN_OK.has(w)));
      attrs.length ? fail(file, `English in a label: ${[...new Set(attrs)].slice(0, 5).join(' | ')}`) : ok(); }
    // 6e. a page built on the report (data/freshwater.js): every number traces to a fact record, and every fact record to a page of the report
    if (pg.fw) { const SRC = FWD.source, usedFw = [...pg.used.values()].filter(r => r.fw).map(r => r.fw), stripRef = s => s.replace(/<a class="(m3d|pg)"[\s\S]*?<\/a>/g, ' ').replace(/<span class="nat"[^>]*>[\s\S]*?<\/span>/g, ' ');
      const els = [...main.matchAll(/<(tr|p|li)([^>]*)\sdata-rec="([^"]*)"[^>]*>([\s\S]*?)<\/\1>/g)].map(m => ({ recs: unesc(m[3]).split('|'), inner: m[4] }));
      // each record is complete: wording in both languages, a printed page and its PDF page, a note of what was seen there
      for (const f of usedFw) { const pool = new Set(nums(JSON.stringify(f.v)));
        f.en && f.ml && f.seen && Array.isArray(f.pp) && f.pp.length && f.pp.every(x => x.length === 2 && Number.isInteger(x[1]) && (typeof x[0] !== 'number' || x[1] === x[0] + 10)) ? ok() : fail(file, `record ${f.id} lacks wording, a page or a verification note (printed page n is PDF page n + 10)`);
        nums(f.en).every(x => pool.has(x)) ? ok() : fail(file, `record ${f.id}: a number in its wording is not among its figures`); }
      FWD.facts.filter(f => !pg.used.has('fw:' + f.id)).forEach(f => warn(file, `record ${f.id} in data/freshwater.js is not used by the page`));
      // each page link names a used record, shows pages of that record, and opens the PDF at the first page shown
      const refs = [...main.matchAll(/<a class="pg" data-fw="([^"]+)" href="([^"]+)">([^<]*)<\/a>/g)]; refs.length ? ok() : fail(file, 'no page references');
      for (const m of refs) { const f = FW.get('fw:' + m[1]), shown = m[3].replace(/^\S+\s/, '').split(', ');
        const good = f && pg.used.has('fw:' + m[1]) && shown.length && shown.every(l => f.pp.some(x => String(x[0]) === l)) && unesc(m[2]) === SRC.url + '#page=' + f.pp.find(x => String(x[0]) === shown[0])[1];
        good ? ok() : fail(file, `page reference "${m[3]}" does not match record ${m[1]}`); }
      // each row or sentence that draws on the report shows the page of every report record it names, and names every record it shows a page for
      for (const el of els) { const fws = el.recs.filter(n => n.startsWith('fw:')).map(n => n.slice(3)), shown = new Set([...el.inner.matchAll(/data-fw="([^"]+)"/g)].map(m => m[1]));
        if (!fws.length) { /\d/.test(strip(stripRef(el.inner.replace(/<td class="rk"[^>]*>[\s\S]*?<\/td>/g, '')))) ? fail(file, `a figure with no report record: "${strip(el.inner).slice(0, 50)}"`) : ok(); continue; }
        fws.every(i => shown.has(i)) && [...shown].every(i => fws.includes(i)) ? ok() : fail(file, `page references and records differ in "${strip(el.inner).slice(0, 50)}"`); }
      // nothing worked out here, no figure in a cell exempt from the number check, no figure anywhere outside a row or sentence tied to records
      /class="calc"/.test(main) ? fail(file, 'a number worked out on the page (class calc)') : ok();
      [...main.matchAll(/<td([^>]*\sdata-x[^>]*)>([\s\S]*?)<\/td>/g)].filter(m => !/class="(rk|sc)"/.test(m[1]) && /\d/.test(strip(stripRef(m[2])))).length ? fail(file, 'a figure in a cell that the number check skips') : ok();
      { const rest = strip(main.replace(/<(tr|p|li)[^>]*\sdata-rec="[^"]*"[^>]*>[\s\S]*?<\/\1>/g, ' ').replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<p class="(?:ponly|upd|toc)">[\s\S]*?<\/p>/g, ' ').replace(/<h1>[\s\S]*?<\/h1>/, ' ')).replace(/\bA4\b|\b3D\b/g, '');
        /\d/.test(rest) ? fail(file, `a figure outside any element tied to a record: "${(rest.match(/.{0,30}\d.{0,30}/) || [''])[0]}"`) : ok();
        const h1n = nums(strip((h.match(/<h1>([\s\S]*?)<\/h1>/) || [])[1] || '')), yr = new Set(nums(JSON.stringify(FW.get('fw:published').v))); h1n.every(x => yr.has(x)) ? ok() : fail(file, 'a number in the heading is not the year of publication'); }
      // the warning comes before the first table and gives both years; the live Red List and the PDF are linked; the citation is in full
      { const base = (main.match(/<div class="base">([\s\S]*?)<\/div>/) || [])[1] || '', need = [...nums(JSON.stringify(FW.get('fw:published').v)), ...nums(JSON.stringify(FW.get('fw:workshops').v))];
        base && main.indexOf('<div class="base">') < main.indexOf('<table') && need.every(x => nums(strip(stripRef(base))).includes(x)) && base.includes(`href="${SRC.redlist}"`) && /data-rec="[^"]*fw:survey-bias/.test(base) ? ok() : fail(file, 'the baseline warning (years, live Red List link, survey bias) is missing or comes after the tables');
        const tail = h.slice(h.indexOf('<h2 id="sources">')); tail.includes(`href="${SRC.url}"`) && strip(tail).includes(SRC.isbn) && strip(tail).includes(SRC.title) && SRC.authors.every(n => strip(tail).includes(n.split(' ').pop())) ? ok() : fail(file, 'the full citation or the PDF link is missing');
        for (const f of usedFw) { const li = (tail.match(new RegExp(`<li id="src-fw-${f.id}">([\\s\\S]*?)</li>`)) || [])[1] || '', t = strip(li);
          f.pp.every(x => new RegExp(`(p\\.|പേജ്) ${x[0]} \\((PDF page|PDF പേജ്) ${x[1]}\\)`).test(t)) && li.includes(`href="${fwUrl(f)}"`) ? ok() : fail(file, `the sources list does not give the pages of record ${f.id}`); } }
      // no species is named: the only scientific name allowed is that of the insect order
      [...h.matchAll(/<i\b[^>]*lang="la"[^>]*>([^<]*)<\/i>/g)].every(m => m[1] === 'Odonata') && !/<(i|em)>/.test(main) ? ok() : fail(file, 'a scientific name other than Odonata, or unmarked italics');
      // the two language versions carry the same records and the same numbers, element by element
      if (G) { const eh = html.get(pg.file), emain = eh.slice(eh.indexOf('<main>'), eh.indexOf('<h2 id="sources">')), other = [...emain.matchAll(/<(tr|p|li)([^>]*)\sdata-rec="([^"]*)"[^>]*>([\s\S]*?)<\/\1>/g)].map(m => ({ recs: unesc(m[3]).split('|'), inner: m[4] }));
        const sig = el => el.recs.join('|') + ' :: ' + nums(strip(stripRef(el.inner))).sort().join(' ');
        els.length === other.length && els.every((el, i) => sig(el) === sig(other[i])) ? ok() : fail(file, `numbers differ from the English page: ${(els.map((el, i) => other[i] && sig(el) !== sig(other[i]) ? '"' + strip(el.inner).slice(0, 40) + '"' : '').filter(Boolean).slice(0, 3).join(', ')) || 'different number of elements'}`); }
    }
  }
  // 6f. the fact records against the text of the report itself. The text (one "=====PDFPAGE n=====" line before each page, made with PyMuPDF) is
  // kept outside the repository; where it is absent this check is skipped and says so.
  { const tf = path.join(ROOT, '..', 'research', 'round4', 'freshwater', 'iucn-pages.txt');
    if (!fs.existsSync(tf)) console.log('note: report text not found (' + tf + '); the fact records were not re-checked against the report in this run.');
    else { const pagesTxt = new Map(fs.readFileSync(tf, 'utf8').split(/^=====PDFPAGE (\d+)=====$/m).slice(1).reduce((a, x, i, all) => (i % 2 ? a : a.concat([[+x, all[i + 1]]])), []));
      for (const f of FWD.facts) { let bad = 0;
        for (const [label, n] of f.pp) { const t = pagesTxt.get(n) || ''; if (!new RegExp(`^\\s*${label}\\s*$`, 'm').test(t)) { bad++; fail('data/freshwater.js', `${f.id}: PDF page ${n} is not printed page ${label}`); } }
        const all = f.pp.map(x => pagesTxt.get(x[1]) || '').join('\n'), pool = new Set(nums(all));
        for (const x of new Set(nums(JSON.stringify(f.v)))) if (!pool.has(x) && !((f.spelt || {})[x] && new RegExp(`\\b${f.spelt[x]}\\b`, 'i').test(all))) { bad++; fail('data/freshwater.js', `${f.id}: the figure ${x} is not on page ${f.pp.map(p => p[0]).join(', ')} of the report`); }
        for (const r of [...(f.rivers || []), ...(f.mostThreatened || []), ...(f.noCover || [])]) { const key = r.replace(/^upper /, '').replace(/ tributaries$/, ''), alt = { Bharathapuzha: 'Bharatapuzha', Kuttiyadi: 'Kuttyadi', Valapattanam: 'Valappattanam', Vaippar: 'Vaipar', Chalakudy: 'Chalakkudy', Muvattupuzha: 'Muvv?att?upuzha' }[key] || key;
          if (!new RegExp(alt).test(all)) { bad++; fail('data/freshwater.js', `${f.id}: the river ${r} is not named on page ${f.pp.map(p => p[0]).join(', ')} of the report`); } }
        if (!bad) ok(); } } }
  // 6c. every English string a Malayalam page needed has a Malayalam form
  MISS.size ? [...MISS].forEach(([s, kind]) => fail('ml', `no Malayalam for ${kind}: "${String(s).slice(0, 90)}"`)) : ok();
  // 6d. names the hand-written Malayalam sentences spell out must still match data/ml.js
  { const RELIED = { 'Palghat Gap': 'പാലക്കാട് ചുരം', 'Shencottah Gap': 'ചെങ്കോട്ട ചുരം', 'Aryankavu Pass': 'ആര്യങ്കാവ് ചുരം', Anamudi: 'ആനമുടി', 'Western Ghats': 'പശ്ചിമഘട്ടം', Kalsubai: 'കൽസുബായി', Mullayanagiri: 'മുല്ലയനഗിരി', Doddabetta: 'ദൊഡ്ഡബെട്ട', Nilgiris: 'നീലഗിരി', Sahyadri: 'സഹ്യാദ്രി', Munnar: 'മൂന്നാർ', Mahabaleshwar: 'മഹാബലേശ്വർ',
      'Deccan Plateau': 'ഡെക്കാൻ പീഠഭൂമി', 'Mysore Plateau': 'മൈസൂർ പീഠഭൂമി', 'Maharashtra Plateau': 'മഹാരാഷ്ട്ര പീഠഭൂമി', 'Telangana Plateau': 'തെലങ്കാന പീഠഭൂമി', 'Malwa Plateau': 'മാൾവ പീഠഭൂമി', 'Meghalaya Plateau': 'മേഘാലയ പീഠഭൂമി', 'Satpura Range': 'സത്പുര പർവതനിര', Godavari: 'ഗോദാവരി', Krishna: 'കൃഷ്ണ', Kaveri: 'കാവേരി', Narmada: 'നർമദ', Tapi: 'താപി', Mandovi: 'മണ്ഡോവി', Bhima: 'ഭീമ',
      'Jog Falls': 'ജോഗ് വെള്ളച്ചാട്ടം', 'Dudhsagar Falls': 'ദൂധ്സാഗർ വെള്ളച്ചാട്ടം', 'Idukki Dam': 'ഇടുക്കി അണക്കെട്ട്', Linganamakki: 'ലിംഗനമക്കി', 'Arma Konda': 'അർമ കൊണ്ട', Mahendragiri: 'മഹേന്ദ്രഗിരി', Lonavala: 'ലോണാവാല', Ooty: 'ഊട്ടി', 'Arabian Sea': 'അറബിക്കടൽ', 'Bay of Bengal': 'ബംഗാൾ ഉൾക്കടൽ' };
    for (const [n, m] of Object.entries(RELIED)) { const now = mlName(n); now === m ? ok() : warn('ml', `the sentences written here call ${n} "${m}" but the data now says "${now}"`); } }
  // 7. the hub links to every page and every page links back
  for (const B of BUILDS) { const hub = html.get(key(B, B.pages.find(p => p.hub))); for (const pg of B.pages.filter(p => !p.hub)) { hub.includes(`href="${pg.file}"`) ? ok() : fail(key(B, B.pages[0]), 'no link to ' + pg.file); html.get(key(B, pg)).includes('href="./"') ? ok() : fail(key(B, pg), 'no link to the hub'); } }
  // 7b. every English page has its Malayalam version, with the same tables
  for (const pg of EN.pages) { const tw = twin(EN, pg); if (!tw) { fail(pg.file, 'no Malayalam version'); continue; }
    const cnt = h => (h.match(/<tr data-rec=/g) || []).length + '/' + (h.match(/<(p|li)[^>]*\sdata-rec=/g) || []).length + '/' + (h.match(/<svg class="map"/g) || []).length;
    cnt(html.get(pg.file)) === cnt(html.get('ml/' + pg.file)) ? ok() : fail('ml/' + pg.file, `rows/facts/maps ${cnt(html.get('ml/' + pg.file))} differ from the English page's ${cnt(html.get(pg.file))}`); }
  // 8. states claimed for ranges and coasts are named in the record
  { const claims = { Sahyadri: ['Maharashtra'], Nilgiris: ['Tamil Nadu', 'Kerala', 'Karnataka'], 'Cardamom Hills': ['Kerala', 'Tamil Nadu'], Konkan: ['Maharashtra', 'Goa', 'Karnataka'], 'Malabar Coast': ['Kerala'] };
    for (const [r, sts] of Object.entries(claims)) for (const st of sts) txt(r).includes(st) ? ok() : fail('western-ghats-states.html', `${r}: record does not name ${st}`); }
  // 9. the print rules cover Malayalam
  /@media print\{[\s\S]*html\[lang=ml\] body\{[^}]*Malayalam/.test(CSS) ? ok() : fail('style.css', 'no Malayalam font in the print rules');
  console.log(`\nChecker: ${checks} checks passed, ${fails} failed, ${warns} warnings.`);
  process.exitCode = fails ? 1 : 0;
}
