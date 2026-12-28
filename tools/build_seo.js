// SEO generator, rounds 1 and 2. Run AFTER tools/build_pages.js (which wipes places/ and rewrites sitemap.xml):
//   node tools/build_pages.js && node tools/build_seo.js        (from repo/)
// It is idempotent. It:
//   1. writes roads/ in English and roads/ml/ in Malayalam: the hub (one comparison table of every ghat road in data/churam.js),
//      one page per road, the "which way up" comparison pages, and roads/roads.css
//   2. patches places/*.html : cleaner meta descriptions, og:site_name, "ghat roads nearby" and "more pages nearby" links
//   3. rewrites sitemap.xml (home, origin/, places/, roads/ with hreflang alternates) and robots.txt
// Facts: every figure on a road page is read from data/churam.js (or is a rounding / min / max of its `el` profile, as app.js does).
// Every town-to-town distance comes from tools/osrm_cache.json, which holds answers of the public OSRM demo server
// (OpenStreetMap data). A route missing from the cache is fetched once with curl and saved, so a later build runs offline.
// Town coordinates are read from WAY_A / WAY_B in app.js. The Malayalam is written here and has NOT been read by a native speaker.
// Cautions: each sentence of a caution carries its own date in the data. A page prints the date of the newest report used (warnAsOf) and the day the
// sources were last read (warnChecked), never one blanket month. Heights: 'top end (SRTM)' is the last sample of the profile; a published height is
// always named with the place it is for (topOf) and is never printed under the same label as the SRTM figure.
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const ROOT = process.argv[2] || path.join(__dirname, '..'), SITE = 'https://laequee.github.io/western-ghats-3d/';
const PL = path.join(ROOT, 'places'), RD = path.join(ROOT, 'roads');
global.window = {};
for (const f of ['places', 'facts', 'facts_places', 'tourist', 'photos', 'native', 'churam', 'ml']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'data', f + '.js'), 'utf8'));
const P = window.WG_PLACES, F = window.WG_FACTS, C = window.WG_CHURAM, MLN = (window.WG_ML || {}).names || {};
const PAGED = new Set(['region', 'peak', 'pass', 'hill', 'falls', 'dam', 'heritage', 'river']);
const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');   // same rule as app.js: ../#slug opens the card
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const km = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
const cut = (s, n) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '').replace(/[,;:]$/, '') + '…';
const r10 = v => (Math.round(v / 10) * 10).toLocaleString('en-US');
// One source as a link whose text is the title of the page (stored with the URL in churam.json), followed by publisher and date where it has them.
const WIKI = /^Wikipedia(?: \((Malayalam)\))?: (.*)$/;
const refLink = (r, G) => { const href = esc(encodeURI(decodeURI(r.u))), w = r.t.match(WIKI), by = [r.p, r.d ? dmy(r.d, G) : ''].filter(Boolean);
  if (/^https?:\/\/[^/]+\/?$/.test(r.u)) throw new Error('source is a bare home page: ' + r.u);
  if (w) return G ? `<a href="${href}">വിക്കിപീഡിയ (${w[1] ? 'മലയാളം' : 'ഇംഗ്ലീഷ്'}): <span lang="${w[1] ? 'ml' : 'en'}">${esc(w[2])}</span></a>` : `<a href="${href}">Wikipedia${w[1] ? ' (Malayalam)' : ''}: <span lang="${w[1] ? 'ml' : 'en'}">${esc(w[2])}</span></a>`;
  return `<a href="${href}" lang="en">${esc(r.t)}</a>${by.length ? ' (' + (G ? by.map((x, i) => i === 0 && r.p ? `<span lang="en">${esc(x)}</span>` : esc(x)).join(', ') : esc(by.join(', '))) + ')' : ''}`; };
const ld = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const crumbs = L => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: L.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });
const pt = q => ({ lon: q[0], lat: q[1] });
const short = s => { const a = s.replace(/\s*\(.*?\)/g, '').split(',').map(x => x.trim()); return /( Road|റോഡ്)$/.test(a[0]) && a[1] ? a[1] : a[0]; };   // 'Gap Road, Devikulam' -> 'Devikulam'
const toLine = (p, c) => Math.min(...c.line.map(q => km(p, pt(q))));
const plink = (p, pre) => PAGED.has(p.t) ? pre + slug(p.n) + '.html' : '../#' + slug(p.n);
const ICON = '<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 16%22%3E%3Cpath d=%22M0 14 5 5l3 4 2-3 6 8z%22 fill=%22%23e2552d%22/%3E%3C/svg%3E">';   // same icon as the app, so static pages do not 404 on /favicon.ico
const SHARE = SITE + 'docs/share.jpg', SHARE_ALT = '3D satellite terrain of the Western Ghats and the Deccan Plateau with labelled peaks and places';
const fit = (L, n) => L.find(x => x && x.length <= n) || L[L.length - 1];
const mid = c => pt(c.line[c.line.length >> 1]);
const hiOf = c => Math.max(...c.el), topOf = c => c.el[c.el.length - 1];
for (const c of C) { for (const k of ['foot', 'top', 'con', 'note', 'dist', 's']) if (!c.m || !c.m[k]) throw new Error('no Malayalam ' + k + ' for ' + c.n); if (c.warn && !c.m.warn) throw new Error('no Malayalam caution for ' + c.n);
  if (c.warn && !(/^\d{4}-\d\d-\d\d$/.test(c.warnAsOf) && /^\d{4}-\d\d-\d\d$/.test(c.warnChecked))) throw new Error('caution without its dates: ' + c.n);
  if (c.topE && !(c.topOf && c.m.topOf)) throw new Error('published height without the place it is for: ' + c.n);
  if (c.topE && Math.abs(c.topE - topOf(c)) > 50 && !(c.topNote && c.m.topNote)) throw new Error('published height differs from the SRTM top end by more than 50 m and has no sentence why: ' + c.n);
  if (!c.refs || c.refs.length !== c.src.length) throw new Error('sources without titles: ' + c.n); }
const UPDATED = fs.statSync(path.join(ROOT, 'data', 'churam.js')).mtime.toISOString().slice(0, 10);   // day the road data was last built

// ---------- towns and road distances for the "which way up" pages ----------
const TOWN = {};
{ const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  for (const k of ['WAY_A', 'WAY_B']) { const m = app.match(new RegExp('const ' + k + ' = (\\[\\[.*?\\]\\]);')); if (!m) throw new Error(k + ' not found in app.js'); for (const [n, ml, lat, lon] of vm.runInNewContext(m[1])) TOWN[n] = { n, ml, lat, lon, sn: n.replace(/\s*\(.*\)/, ''), sml: ml.replace(/\s*\(.*\)/, '') }; } }
const OSRM_FILE = path.join(__dirname, 'osrm_cache.json'), OSRM_URL = 'https://router.project-osrm.org/route/v1/driving/';
const OC = fs.existsSync(OSRM_FILE) ? JSON.parse(fs.readFileSync(OSRM_FILE, 'utf8')) : { about: 'Driving routes from the public OSRM demo server (router.project-osrm.org), which routes on OpenStreetMap data. Key: lon,lat;lon,lat;lon,lat = town, midpoint of the ghat road line in data/churam.js, destination. km is the road distance of the route OSRM returned. Written by tools/build_seo.js; delete an entry to fetch it again.', routes: {} };
let fetched = 0;
function route(pts) {
  const key = pts.map(p => p.lon.toFixed(4) + ',' + p.lat.toFixed(4)).join(';');
  if (!OC.routes[key]) {
    let j; try { j = JSON.parse(cp.execFileSync('curl', ['-s', '--max-time', '40', OSRM_URL + key + '?overview=false'], { encoding: 'utf8' })); } catch (e) { throw new Error('Route ' + key + ' is not in tools/osrm_cache.json and the OSRM server could not be reached: ' + e.message); }
    if (j.code !== 'Ok') throw new Error('OSRM answered ' + j.code + ' for ' + key);
    OC.routes[key] = { km: Math.round(j.routes[0].distance / 100) / 10, fetched: new Date().toISOString().slice(0, 10) };
    fs.writeFileSync(OSRM_FILE, JSON.stringify(OC, null, 1) + '\n'); fetched++;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1200);   // be polite to the free server
  }
  return OC.routes[key];
}
// Each pair is a real choice checked against OSRM before it was listed. `roads` are the ghat roads of data/churam.js that lie on a sensible
// route between the two towns. from / to are the Malayalam case forms ("from Kozhikode", "to Kalpetta"), written by hand because they do not follow one rule.
const PAIRS = [
  { s: 'kozhikode-to-kalpetta', a: 'Kozhikode', b: 'Kalpetta', reg: ['Wayanad', 'വയനാട്'], from: 'കോഴിക്കോട്ടുനിന്ന്', to: 'കൽപ്പറ്റയിലേക്ക്', roads: ['Thamarassery Churam', 'Kuttiady Churam'] },
  { s: 'kozhikode-to-mananthavady', a: 'Kozhikode', b: 'Mananthavady', reg: ['Wayanad', 'വയനാട്'], from: 'കോഴിക്കോട്ടുനിന്ന്', to: 'മാനന്തവാടിയിലേക്ക്', roads: ['Thamarassery Churam', 'Kuttiady Churam'] },
  { s: 'vatakara-to-mananthavady', a: 'Vatakara', b: 'Mananthavady', reg: ['Wayanad', 'വയനാട്'], from: 'വടകരയിൽനിന്ന്', to: 'മാനന്തവാടിയിലേക്ക്', roads: ['Kuttiady Churam', 'Periya Churam', 'Palchuram'] },
  { s: 'kannur-to-mananthavady', a: 'Kannur', b: 'Mananthavady', reg: ['Wayanad', 'വയനാട്'], from: 'കണ്ണൂരിൽനിന്ന്', to: 'മാനന്തവാടിയിലേക്ക്', roads: ['Periya Churam', 'Palchuram', 'Kuttiady Churam'] },
  { s: 'kannur-to-kalpetta', a: 'Kannur', b: 'Kalpetta', reg: ['Wayanad', 'വയനാട്'], from: 'കണ്ണൂരിൽനിന്ന്', to: 'കൽപ്പറ്റയിലേക്ക്', roads: ['Periya Churam', 'Palchuram', 'Kuttiady Churam', 'Thamarassery Churam'] },
  { s: 'malappuram-to-sulthan-bathery', a: 'Malappuram', b: 'Sulthan Bathery', reg: ['Wayanad', 'വയനാട്'], from: 'മലപ്പുറത്തുനിന്ന്', to: 'സുൽത്താൻ ബത്തേരിയിലേക്ക്', roads: ['Thamarassery Churam', 'Nadukani Churam'] },
  { s: 'kozhikode-to-ooty', a: 'Kozhikode', b: 'Ooty', from: 'കോഴിക്കോട്ടുനിന്ന്', to: 'ഊട്ടിയിലേക്ക്', roads: ['Nadukani Churam', 'Thamarassery Churam'] },
  { s: 'kochi-to-thekkady', a: 'Kochi', b: 'Thekkady (Kumily)', from: 'കൊച്ചിയിൽനിന്ന്', to: 'തേക്കടിയിലേക്ക്', roads: ['Kuttikkanam Climb', 'Vagamon Climb'] },
  { s: 'theni-to-thekkady', a: 'Theni', b: 'Thekkady (Kumily)', from: 'തേനിയിൽനിന്ന്', to: 'തേക്കടിയിലേക്ക്', roads: ['Kumily Ghat Road', 'Cumbum Mettu Ghat Road'] }
];
// Journeys with one ghat road on the way. They had thin pages of their own; the distance is now one line on the road's page.
// (Kottayam to Vagamon was compared with a 35 km detour through Kuttikkanam, which is not a real choice.)
const SINGLE = [
  { a: 'Kannur', b: 'Madikeri (Coorg)', from: 'കണ്ണൂരിൽനിന്ന്', to: 'മടിക്കേരിയിലേക്ക്', roads: ['Makutta Ghat'] },
  { a: 'Kochi', b: 'Munnar', from: 'കൊച്ചിയിൽനിന്ന്', to: 'മൂന്നാറിലേക്ക്', roads: ['Neriamangalam-Adimali-Munnar Road'] },
  { a: 'Kottayam', b: 'Vagamon', from: 'കോട്ടയത്തുനിന്ന്', to: 'വാഗമണ്ണിലേക്ക്', roads: ['Vagamon Climb'] }
];
for (const p of [...PAIRS, ...SINGLE]) {
  p.A = TOWN[p.a]; p.B = TOWN[p.b]; if (!p.A || !p.B) throw new Error('town not in app.js: ' + p.a + ' / ' + p.b);
  p.opt = p.roads.map(n => { const c = C.find(x => x.n === n); if (!c) throw new Error('no such road: ' + n); const f = pt(c.line[0]), t = pt(c.line[c.line.length - 1]); if (km(p.A, f) + km(t, p.B) > km(p.A, t) + km(f, p.B)) throw new Error(p.s + ': ' + n + ' would be driven top to foot; the page text assumes a climb'); const r = route([p.A, mid(c), p.B]); return { c, km: Math.round(r.km), raw: r.km, fetched: r.fetched }; }).sort((x, y) => x.raw - y.raw);
  p.day = p.opt.map(o => o.fetched).sort().pop().split('-').map(Number);   // [year, month, day] the newest route was fetched
}
const MONTHS = [['January', 'ജനുവരി'], ['February', 'ഫെബ്രുവരി'], ['March', 'മാർച്ച്'], ['April', 'ഏപ്രിൽ'], ['May', 'മേയ്'], ['June', 'ജൂൺ'], ['July', 'ജൂലൈ'], ['August', 'ഓഗസ്റ്റ്'], ['September', 'സെപ്റ്റംബർ'], ['October', 'ഒക്ടോബർ'], ['November', 'നവംബർ'], ['December', 'ഡിസംബർ']];
const dayText = (d, G) => G ? `${d[0]} ${MONTHS[d[1] - 1][1]} ${d[2]}` : `${d[2]} ${MONTHS[d[1] - 1][0]} ${d[0]}`;
function dmy(s, G) { return dayText(s.split('-').map(Number), G); }   // '2026-12-23' -> '23 December 2026'
const monthOf = (s, G) => { const d = s.split('-').map(Number); return G ? `${d[0]} ${MONTHS[d[1] - 1][1]}` : `${MONTHS[d[1] - 1][0].slice(0, 3)} ${d[0]}`; };
const pairsOf = c => PAIRS.filter(p => p.opt.some(o => o.c === c));
const singlesOf = c => SINGLE.filter(p => p.opt[0].c === c);

// ---------- 1. roads/ and roads/ml/ ----------
const U = (lang, file) => SITE + 'roads/' + (lang === 'ml' ? 'ml/' : '') + file;
const MAPML = '../../?lang=ml';   // the app in Malayalam, seen from roads/ml/
const mapLink = (lang, s) => lang === 'ml' ? MAPML + (s ? '#' + s : '') : '../' + (s ? '#' + s : '');
const SITE_ML = 'പശ്ചിമഘട്ടം 3D ഭൂപടം', NUM = v => v.toLocaleString('en-US');
const head = (lang, title, desc, file, lds) => { const url = U(lang, file), up = lang === 'ml' ? '../' : ''; return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="max-image-preview:large">
${ICON}
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="en" href="${U('en', file)}"><link rel="alternate" hreflang="ml" href="${U('ml', file)}"><link rel="alternate" hreflang="x-default" href="${U('en', file)}">
<meta property="og:type" content="article"><meta property="og:site_name" content="Western Ghats 3D"><meta property="og:locale" content="${lang === 'ml' ? 'ml_IN' : 'en_IN'}"><meta property="og:locale:alternate" content="${lang === 'ml' ? 'en_IN' : 'ml_IN'}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${SHARE}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(SHARE_ALT)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400..600&family=Hanken+Grotesk:wght@400..700&display=swap" rel="stylesheet">${lang === 'ml' ? '<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Malayalam:wght@400;500;600;700&family=Noto+Serif+Malayalam:wght@400;500;600&display=swap" rel="stylesheet">' : ''}
<link rel="stylesheet" href="${up}../places/style.css"><link rel="stylesheet" href="${up}roads.css">
${lds.map(ld).join('\n')}
</head>
<body>
`; };
// breadcrumb line with the language switch. here = text of the current page, or null on the hub
const nav = (lang, file, here) => { const G = lang === 'ml', hub = G ? 'ചുരം റോഡുകൾ' : 'Ghat roads';
  return `<nav><a class="lang" href="${G ? '../' + file : 'ml/' + file}" lang="${G ? 'en' : 'ml'}" hreflang="${G ? 'en' : 'ml'}">${G ? 'English' : 'മലയാളം'}</a><a href="${mapLink(lang)}">${G ? SITE_ML : 'Western Ghats 3D Map'}</a> <span>/</span> ${here === null ? hub : `<a href="./">${hub}</a>`}</nav>\n`; };
const footer = (lang, hub) => lang === 'ml'
  ? `<footer><p><a href="${MAPML}">${SITE_ML}</a> എന്ന സൗജന്യ, ഓപ്പൺ സോഴ്സ് ത്രിമാന ഭൂപടത്തിന്റെ ഭാഗമാണ് ഈ പേജ്.${hub ? ' <a href="./">എല്ലാ ചുരം റോഡുകളും</a> ·' : ''} <a href="https://github.com/Laequee/western-ghats-3d">സോഴ്സ് കോഡ് ഗിറ്റ്ഹബിൽ</a>.</p></footer>\n</body>\n</html>\n`
  : `<footer><p>Part of the <a href="../">Western Ghats 3D Map</a>, a free, open-source terrain map of the Western Ghats, the Deccan and India. <a href="../places/">All places, A to Z</a>${hub ? ' · <a href="./">All ghat roads</a>' : ''} · <a href="https://github.com/Laequee/western-ghats-3d">Source on GitHub</a>.</p></footer>\n</body>\n</html>\n`;
// road number in Malayalam. The source strings are few, so the ones with remarks are written out; a new form stops the build.
const ROAD_ML = { 'SH 91 (Karnataka)': 'സംസ്ഥാനപാത 91 (SH 91, കർണാടക)', 'SH 59 (Hill Highway)': 'സംസ്ഥാനപാത 59 (SH 59, മലയോര ഹൈവേ)', 'SH 28 (Kerala; Calicut-Nilambur-Gudalur road)': 'സംസ്ഥാനപാത 28 (SH 28, കേരളത്തിൽ; കോഴിക്കോട്–നിലമ്പൂർ–ഗൂഡല്ലൂർ റോഡ്)', 'SH 43 (Kerala side, Muvattupuzha-Theni Road)': 'സംസ്ഥാനപാത 43 (SH 43, കേരള ഭാഗത്ത്; മൂവാറ്റുപുഴ–തേനി റോഡ്)', 'SH 30 (Kerala) / SH 91 (Karnataka)': 'സംസ്ഥാനപാത 30 (കേരളം) / സംസ്ഥാനപാത 91 (കർണാടക)' };
const roadMl = r => { if (!r) return ''; if (ROAD_ML[r]) return ROAD_ML[r]; const m = r.match(/^(NH|SH) (\d+)$/); if (!m) throw new Error('no Malayalam for road number: ' + r); return (m[1] === 'NH' ? 'ദേശീയപാത ' : 'സംസ്ഥാനപാത ') + m[2] + ' (' + r + ')'; };
const roadShort = (c, G) => !c.road ? '' : G ? roadMl(c.road).replace(/ \((NH|SH) \d+[^)]*\)/g, '') : c.road.includes('/') ? c.road : c.road.replace(/\s*\(.*$/, '');
const X = (c, G) => ({ n: G ? c.ml : c.n, foot: G ? c.m.foot : c.foot, top: G ? c.m.top : c.top, dist: G ? c.m.dist : c.dist, con: G ? c.m.con : c.con, note: G ? c.m.note : c.note, warn: G ? c.m.warn : c.warn });
const KM = G => G ? 'കി.മീ' : 'km';
// The dates of one road's caution: the newest report it uses and the day its sources were last read. Never one month for every road.
const stale = (c, G) => { const old = (Date.parse(c.warnChecked) - Date.parse(c.warnAsOf)) / 864e5 > 365;
  return G ? `ഇവിടെ ഉപയോഗിച്ച ഏറ്റവും പുതിയ റിപ്പോർട്ട്: ${dmy(c.warnAsOf, G)}. ഉറവിടങ്ങൾ അവസാനം വായിച്ചത്: ${dmy(c.warnChecked, G)}.${old ? ' ആ റിപ്പോർട്ടിന് ഒരു വർഷത്തിലേറെ പഴക്കമുണ്ട്; റോഡിന്റെ ഇപ്പോഴത്തെ സ്ഥിതി സ്ഥിരീകരിച്ചിട്ടില്ല.' : ''} ഇത് മുൻ റിപ്പോർട്ടുകളുടെ രേഖയാണ്; റോഡിന്റെ തത്സമയ സ്ഥിതിയല്ല.`
    : `Newest report used here: ${dmy(c.warnAsOf)}. Sources last read: ${dmy(c.warnChecked)}.${old ? ' That report is more than a year old, and the current state of the road is not confirmed.' : ''} This is a record of past reports, not a live status.`; };
const upd = G => `<p class="upd">${G ? `പുതുക്കിയത്: ${dmy(UPDATED, G)}` : `Updated ${dmy(UPDATED)}`}</p>`;
// Malayalam case forms of a road name: "ചുരം" -> "ചുരത്തിന്" / "ചുരത്തിൽ", "റോഡ്" -> "റോഡിന്" / "റോഡിൽ", "പാത" -> "പാതയ്ക്ക്" / "പാതയിൽ"
const mlCase = (n, k) => { for (const [end, dat, loc] of [['ചുരം', 'ചുരത്തിന്', 'ചുരത്തിൽ'], ['റോഡ്', 'റോഡിന്', 'റോഡിൽ'], ['പാത', 'പാതയ്ക്ക്', 'പാതയിൽ']]) if (n.endsWith(end)) return n.slice(0, -end.length) + (k === 'dat' ? dat : loc); throw new Error('no Malayalam case form for ' + n); };
const check = G => G ? 'മഴക്കാലത്ത് ചുരം റോഡുകൾ പെട്ടെന്ന് അടച്ചേക്കാം; പുറപ്പെടും മുമ്പ് നിലവിലെ സ്ഥിതി അന്വേഷിച്ചറിയുക.' : 'Ghat roads can close at short notice in the monsoon, so check the current status before you set out.';
const noWarn = G => G ? 'ഈ ചുരത്തെക്കുറിച്ച് പ്രത്യേക മുന്നറിയിപ്പൊന്നും ഇവിടെ രേഖപ്പെടുത്തിയിട്ടില്ല.' : 'No specific caution is recorded for this road here.';
const pairName = (p, G) => G ? `${p.A.sml} – ${p.B.sml}` : `${p.A.sn} to ${p.B.sn}`;

function profileSvg(c, G) {
  const x = X(c, G), W = 720, H = 230, L = 62, R = 14, T = 14, B = 34, lo = Math.min(...c.el), hi = Math.max(...c.el), y0 = Math.floor(lo / 100) * 100, y1 = Math.max(y0 + 100, Math.ceil(hi / 100) * 100);
  const Xp = i => L + i / (c.el.length - 1) * (W - L - R), Y = e => T + (1 - (e - y0) / (y1 - y0)) * (H - T - B);
  const pts = c.el.map((e, i) => Xp(i).toFixed(1) + ',' + Y(e).toFixed(1)).join(' ');
  const step = (y1 - y0) <= 500 ? 100 : (y1 - y0) <= 1000 ? 200 : 500, ticks = []; for (let v = y0; v <= y1; v += step) ticks.push(v);
  const label = G ? `${x.n}: ഉയരത്തിന്റെ രേഖാചിത്രം. ${x.foot} ഭാഗത്ത് ഏകദേശം ${r10(c.el[0])} മീറ്റർ, ${x.top} ഭാഗത്ത് ഏകദേശം ${r10(topOf(c))} മീറ്റർ; നീളം ${c.km} കി.മീ` : `Height profile of ${c.n}: from about ${r10(c.el[0])} m at ${c.foot} to about ${r10(topOf(c))} m at ${c.top} over ${c.km} km`;
  return `<svg class="prof" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
${ticks.map(v => `<line class="g" x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="ax" x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${NUM(v)} ${G ? 'മീ' : 'm'}</text>`).join('')}
<polygon class="fill" points="${Xp(0)},${Y(y0)} ${pts} ${Xp(c.el.length - 1).toFixed(1)},${Y(y0)}"/><polyline class="ln" points="${pts}"/>
<text class="ax" x="${L}" y="${H - 10}">0 ${KM(G)} · ${esc(short(x.foot))}</text><text class="ax" x="${W - R}" y="${H - 10}" text-anchor="end">${esc(short(x.top))} · ${c.km} ${KM(G)}</text>
</svg>`;
}
function planSvg(c, G) {
  const x = X(c, G), W = 720, H = 300, M = 26, la0 = c.line.reduce((s, q) => s + q[1], 0) / c.line.length, k = Math.cos(la0 * Math.PI / 180);
  const xs = c.line.map(q => q[0] * k), ys = c.line.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const s = Math.min((W - 2 * M) / (x1 - x0 || 1e-6), (H - 2 * M) / (y1 - y0 || 1e-6)), ox = (W - (x1 - x0) * s) / 2, oy = (H - (y1 - y0) * s) / 2;
  const Xp = q => ox + (q[0] * k - x0) * s, Y = q => H - oy - (q[1] - y0) * s, a = c.line[0], b = c.line[c.line.length - 1];
  const kmPerPx = 111.32 / s, bar = [0.5, 1, 2, 5, 10, 20].filter(v => v / kmPerPx <= 160).pop() || 0.5, bw = bar / kmPerPx;
  const label = G ? `${x.n}: റോഡിന്റെ രൂപം, മുകളിൽ വടക്ക്; ${x.foot} മുതൽ ${x.top} വരെ` : `Shape of the ${c.n} road line, north at the top, from ${c.foot} to ${c.top}`;
  return `<svg class="plan" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
<polyline class="ln" points="${c.line.map(q => Xp(q).toFixed(1) + ',' + Y(q).toFixed(1)).join(' ')}"/>
<circle class="a" cx="${Xp(a).toFixed(1)}" cy="${Y(a).toFixed(1)}" r="6"/><circle class="b" cx="${Xp(b).toFixed(1)}" cy="${Y(b).toFixed(1)}" r="6"/>
<line class="sb" x1="14" x2="${(14 + bw).toFixed(1)}" y1="${H - 12}" y2="${H - 12}"/><text class="ax" x="${(20 + bw).toFixed(1)}" y="${H - 8}">${bar} ${KM(G)}</text><text class="ax" x="${W - 14}" y="20" text-anchor="end">${G ? 'വടക്ക്' : 'N'} ↑</text>
</svg>`;
}
const distPhrase = c => c.dist.length === 1 ? `in ${c.dist[0]} district` : c.dist.length === 2 ? `between ${c.dist[0]} and ${c.dist[1]}` : 'in ' + c.dist.join(', ');
const titleOf = (c, G) => { const x = X(c, G), f = short(x.foot), t = short(x.top);
  if (G) return fit([c.hp ? `${x.n}: ${c.km} കി.മീ, ${c.hp} ഹെയർപിൻ വളവുകൾ, ${f} – ${t}` : '', c.hp ? `${x.n}: ${c.km} കി.മീ, ${c.hp} ഹെയർപിൻ വളവുകൾ` : '', `${x.n}: ${c.km} കി.മീ, ${f} മുതൽ ${t} വരെ`, `${x.n}: ${c.km} കി.മീ, ജില്ല, ഭൂപടം, വിവരങ്ങൾ`, `${x.n}: ${c.km} കി.മീ ചുരം റോഡ്`], 65);
  const noun = 'ghat road';   // one word for all of them
  return fit([c.hp ? `${c.n}: ${c.hp} hairpins, ${c.km} km, ${f} to ${t}` : '', `${c.n}: ${c.km} km ${noun}, ${f} to ${t}`, `${c.n}: ${c.km} km ${noun}, map and facts`, `${c.n}: ${c.km} km ${noun}`], 65); };
const descOf = (c, G) => { const x = X(c, G);
  if (G) { const a = `${x.n}: ${short(x.foot)} മുതൽ ${short(x.top)} വരെ ${c.km} കി.മീ${c.hp ? ', ' + c.hp + ' ഹെയർപിൻ വളവുകൾ' : ''}; ആകെ കയറ്റം ഏകദേശം ${r10(c.up)} മീറ്റർ. ${x.dist.length > 1 ? 'ജില്ലകൾ' : 'ജില്ല'}: ${x.dist.join(', ')}.`; return fit([a + ' ബന്ധിപ്പിക്കുന്ന സ്ഥലങ്ങൾ, ഭൂപടം, മുന്നറിയിപ്പുകൾ, ഉറവിടങ്ങൾ.', a + ' ഭൂപടം, മുന്നറിയിപ്പുകൾ, ഉറവിടങ്ങൾ.', a + ' ഭൂപടവും മുന്നറിയിപ്പുകളും.', a], 160); }
  const a = `${c.n}${c.road && !c.road.includes('/') ? ' (' + c.road.replace(/\s*\(.*$/, '') + ')' : ''} runs ${c.km} km from ${short(c.foot)} to ${short(c.top)}${c.hp ? ' with ' + c.hp + ' hairpin bends' : ''}, climbing about ${r10(c.up)} m.`; return [a + ' 3D map, height profile, cautions and sources.', a + ' 3D map, height profile and cautions.', a + ' 3D map and height profile.', a].find(z => z.length <= 160) || cut(a, 158); };

fs.rmSync(RD, { recursive: true, force: true }); fs.mkdirSync(path.join(RD, 'ml'), { recursive: true });
fs.writeFileSync(path.join(RD, 'roads.css'), `.warn{margin:18px 0;padding:12px 16px;border-left:4px solid #e2a02d;background:light-dark(#fff6e2,#2a2414);border-radius:0 10px 10px 0}.warn b{display:block}.warn p{margin:6px 0}
svg.prof,svg.plan{display:block;width:100%;height:auto;border-radius:12px;background:light-dark(#f1f5f2,#15221d)}
svg .ln{fill:none;stroke:var(--acc);stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round}svg .fill{fill:var(--acc);opacity:.14}svg .g{stroke:var(--line);stroke-width:1}
svg .ax{font:13px "Hanken Grotesk",system-ui,sans-serif;fill:var(--mute)}svg .a{fill:var(--bg);stroke:var(--acc);stroke-width:3}svg .b{fill:var(--acc)}svg .sb{stroke:var(--mute);stroke-width:3}
.tw{overflow-x:auto;max-width:100%}table{border-collapse:collapse;width:100%;font-size:16px}th,td{text-align:left;padding:8px 12px 8px 0;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--mute);font-weight:600;font-size:14px}td.n,th.n{text-align:right;white-space:nowrap}
table.all{min-width:1040px;font-size:15px}table.cmp{min-width:560px}
caption{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
table.all th[scope=row],table.all thead th:first-child{position:sticky;left:0;z-index:1;background:var(--bg);min-width:7.2em;max-width:36vw;box-shadow:1px 0 0 var(--line)}
table.all th[scope=row]{color:var(--ink);font-size:15px;font-weight:600}th .o{display:block;font-weight:400;font-size:13px;color:var(--mute)}
.upd{font-size:14px;color:var(--mute);margin:0 0 12px}.toc{font-size:15px;line-height:2;margin:4px 0 14px;padding:8px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}.toc a{display:inline-block;margin-right:14px}
ul.srcl{font-size:15px;color:var(--mute)}ul.srcl li{margin:5px 0}dd small{display:block;font-size:14px;color:var(--mute);margin-top:3px}
th button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;text-align:inherit}th button::after{content:" ↕";opacity:.55}th[aria-sort=ascending] button::after{content:" ↑";opacity:1}th[aria-sort=descending] button::after{content:" ↓";opacity:1}
.go.alt{background:none;color:var(--acc);box-shadow:inset 0 0 0 2px var(--acc);margin-left:8px}
nav .lang{float:right;margin-left:12px;font-weight:600;font-family:"Noto Sans Malayalam","Hanken Grotesk","Nirmala UI",system-ui,sans-serif}
.wide{max-width:1100px}.hint{font-size:14px;color:var(--mute)}h3{font:600 18px/1.3 "Hanken Grotesk",system-ui,sans-serif;margin:22px 0 4px}
html[lang=ml] body{font-family:"Noto Sans Malayalam","Hanken Grotesk","Nirmala UI",system-ui,sans-serif;line-height:1.75;overflow-wrap:break-word}
html[lang=ml] h1{font:600 clamp(27px,6.4vw,44px)/1.3 "Noto Serif Malayalam","Noto Sans Malayalam","Nirmala UI",serif;letter-spacing:0}
html[lang=ml] h2{font:600 23px/1.4 "Noto Serif Malayalam","Noto Sans Malayalam","Nirmala UI",serif}html[lang=ml] h3{font-family:inherit}
html[lang=ml] svg .ax{font-family:"Noto Sans Malayalam","Nirmala UI",system-ui,sans-serif}html[lang=ml] .nat{font-family:"Hanken Grotesk",system-ui,sans-serif;font-size:17px}
html[lang=ml] dl{grid-template-columns:minmax(110px,170px) 1fr}
`);

// ----- one road -----
function roadPage(c, lang) {
  const G = lang === 'ml', x = X(c, G), s = slug(c.n), file = s + '.html', url = U(lang, file), title = titleOf(c, G), desc = descOf(c, G), m = mid(c), a = pt(c.line[0]), b = pt(c.line[c.line.length - 1]);
  const alts = [...new Set((c.alt || '').split(',').map(z => z.trim()).filter(Boolean))], hi = hiOf(c);
  const others = C.filter(o => o !== c).map(o => [o, km(m, mid(o))]).sort((p, q) => p[1] - q[1]).slice(0, 5);
  const near = P.filter(p => p.t !== 'region').map(p => [p, toLine(p, c)]).sort((p, q) => p[1] - q[1]);
  const nearAny = near.slice(0, 8), nearPaged = near.filter(([p]) => PAGED.has(p.t) && !nearAny.some(([q]) => q === p)).slice(0, 4);
  const inPairs = pairsOf(c), dips = c.up > hi - c.el[0] + 30;   // dips: the road loses height on the way, so the total climb is more than top minus foot
  const thr = c.through && P.find(q => q.n === c.through);   // the gap this road runs through (Aryankavu Pass: the Shencottah Gap)
  if (c.through && !(thr && MLN[c.through])) throw new Error('through: no such place or no Malayalam name: ' + c.through);
  const trips = singlesOf(c).map(p => G ? `${p.from} ${p.to} ഈ ചുരം വഴി ഏകദേശം ${p.opt[0].km} കി.മീ റോഡ് ദൂരമുണ്ട് (OpenStreetMap റൂട്ടിങ്, ${dayText(p.day, G)}).` : `${esc(p.A.sn)} to ${esc(p.B.sn)} through this road is about ${p.opt[0].km} km by road (OpenStreetMap routing, ${dayText(p.day, G)}).`).join(' ');
  const toc = L => `<p class="toc">${L.filter(Boolean).map(([id, t]) => `<a href="#${id}">${t}</a>`).join(' ')}</p>`;  // rows hold ready HTML
  const rows = (G ? [['ചുരം തുടങ്ങുന്നത്', esc(x.foot)], ['ചുരം അവസാനിക്കുന്നത്', esc(x.top)], ['റോഡ് നമ്പർ', esc(roadMl(c.road))], ['നീളം', c.km + ' കി.മീ'], ['ഹെയർപിൻ വളവുകൾ', c.hp || ''],
    ['ആകെ കയറ്റം', `ഏകദേശം ${r10(c.up)} മീറ്റർ (SRTM 30 മീ ഉയരക്കണക്കിൽനിന്ന് റോഡിലുടനീളം ഓരോ കയറ്റവും കൂട്ടിയെടുത്തത്)${dips ? '<small>റോഡ് ഇടയ്ക്ക് ഇറങ്ങുന്നുമുണ്ട്; ഓരോ കയറ്റവും കൂട്ടുന്നതിനാൽ ഈ കണക്ക് തുടക്കവും ഏറ്റവും ഉയർന്ന ഭാഗവും തമ്മിലുള്ള വ്യത്യാസത്തെക്കാൾ കൂടുതലാണ്.</small>' : ''}`],
    ['റോഡ് രേഖയിലെ ഉയരം (SRTM 30 മീ)', `തുടക്കത്തിൽ ഏകദേശം ${r10(c.el[0])} മീറ്റർ, രേഖ അവസാനിക്കുന്നിടത്ത് ഏകദേശം ${r10(topOf(c))} മീറ്റർ; ഏറ്റവും ഉയർന്ന ഭാഗം ഏകദേശം ${r10(hi)} മീറ്റർ`],
    [c.topE ? `പ്രസിദ്ധീകരിച്ച ഉയരം: ${esc(c.m.topOf)}` : '', c.topE ? `ഏകദേശം ${NUM(c.topE)} മീറ്റർ. ഇത് മുകളിലെ SRTM കണക്കല്ല; ഉറവിടങ്ങളിൽ ആ സ്ഥലത്തിനു നൽകിയിട്ടുള്ള ഉയരമാണ്.${c.m.topNote ? `<small>${esc(c.m.topNote)}</small>` : ''}` : ''],
    ['സംസ്ഥാനം', esc(c.m.s)], [x.dist.length > 1 ? 'ജില്ലകൾ' : 'ജില്ല', esc(x.dist.join(', '))], ['ബന്ധിപ്പിക്കുന്ന സ്ഥലങ്ങൾ', esc(x.con)], ['ഇംഗ്ലീഷ് പേര്', `<span lang="en">${esc(c.n)}</span>`]]
    : [['Foot', esc(c.foot)], ['Top', esc(c.top)], ['Road number', esc(c.road || '')], ['Length', c.km + ' km'], ['Hairpin bends', c.hp || ''],
    ['Total climb', `about ${r10(c.up)} m: every rise along the road added up, from SRTM 30 m elevation data${dips ? '<small>The road also drops on the way and every rise is counted, so this is more than the difference between the foot and the highest point.</small>' : ''}`],
    ['Height along the road line (SRTM 30 m)', `about ${r10(c.el[0])} m at the foot end and about ${r10(topOf(c))} m at the top end; highest point near ${r10(hi)} m`],
    [c.topE ? `Published height of ${esc(c.topOf)}` : '', c.topE ? `about ${NUM(c.topE)} m. This is the figure the sources give for that place, not the SRTM height above.${c.topNote ? `<small>${esc(c.topNote)}</small>` : ''}` : ''],
    ['State', esc(c.s)], [c.dist.length > 1 ? 'Districts' : 'District', esc(c.dist.join(', '))], ['Links', esc(c.con)], ['Also called', esc(alts.join(', '))], ['Malayalam name', `<span lang="ml">${esc(c.ml)}</span>`]]).filter(([, v]) => v !== '' && v != null);
  const place = { '@context': 'https://schema.org', '@type': 'Place', name: x.n, alternateName: G ? [c.n, ...alts] : [c.ml, ...alts], description: desc, url, image: SHARE, geo: { '@type': 'GeoCoordinates', latitude: m.lat, longitude: m.lon },
    additionalProperty: [{ '@type': 'PropertyValue', name: G ? 'നീളം' : 'Length', value: c.km, unitCode: 'KMT' }, ...(c.hp ? [{ '@type': 'PropertyValue', name: G ? 'ഹെയർപിൻ വളവുകൾ' : 'Hairpin bends', value: c.hp }] : []), { '@type': 'PropertyValue', name: G ? 'ആകെ കയറ്റം' : 'Total climb', value: Math.round(c.up / 10) * 10, unitCode: 'MTR' }],
    isPartOf: { '@type': 'CollectionPage', name: G ? 'കേരളത്തിലെ ചുരങ്ങൾ' : 'Ghat roads of Kerala', url: U(lang, '') } };
  const gmap = `https://www.google.com/maps/dir/?api=1&amp;origin=${a.lat},${a.lon}&amp;destination=${b.lat},${b.lon}&amp;travelmode=driving`;
  const srcs = `<ul class="srcl">${c.refs.map(r => `<li>${refLink(r, G)}</li>`).join('')}</ul>`;
  const body = G ? `<main>
<h1>${esc(x.n)}</h1>
<p class="nat"><span lang="en">${esc(c.n)}</span></p>
<p class="kind">ചുരം റോഡ് · ${esc(x.dist.join(', '))}${c.road ? ' · ' + esc(roadShort(c, true)) : ''}</p>
<p class="lead">${esc(x.note)}</p>
<p>${esc(x.n)} ${x.dist.length === 1 ? esc(x.dist[0]) + ' ജില്ലയിലെ' : esc(x.dist.join(', ')) + ' ജില്ലകൾക്കിടയിലെ'} ചുരം റോഡാണ്. ${esc(x.foot)} മുതൽ ${esc(x.top)} വരെ ${c.km} കി.മീ നീളമുണ്ട്.${c.hp ? ` വഴിയിൽ ${c.hp} ഹെയർപിൻ വളവുകളുണ്ട്.` : ''} റോഡിലുടനീളം ആകെ ഏകദേശം ${r10(c.up)} മീറ്റർ കയറ്റമുണ്ട്; ഏറ്റവും ഉയർന്ന ഭാഗം ഏകദേശം ${r10(hi)} മീറ്റർ ഉയരത്തിലാണ്.${thr ? ` <a href="${mapLink(lang, slug(thr.n))}">${esc(MLN[thr.n])}</a> എന്ന വിടവിലൂടെയുള്ള റോഡാണിത്.` : ''}</p>
${upd(G)}
<a class="go" href="${mapLink(lang, s)}">3D ഭൂപടത്തിൽ കാണുക</a>
${toc([['before', 'യാത്രയ്ക്കു മുമ്പ്'], ['faq', 'പതിവു ചോദ്യങ്ങൾ'], ['profile', 'ഉയരം'], ['route', 'വഴി'], ['facts', 'പ്രധാന വിവരങ്ങൾ'], ['near', 'അടുത്തുള്ളവ'], ['sources', 'ഉറവിടങ്ങൾ']])}
<h2 id="faq">പതിവു ചോദ്യങ്ങൾ</h2>
<h3>${esc(x.n)} ഏത് ജില്ലയിലാണ്?</h3>
<p>${x.dist.length === 1 ? esc(x.dist[0]) + ' ജില്ലയിൽ.' : esc(x.dist.join(', ')) + ' ജില്ലകളിലായി.'}</p>
<h3>${esc(mlCase(x.n, 'dat'))} എത്ര കിലോമീറ്റർ നീളമുണ്ട്?</h3>
<p>${esc(x.foot)} മുതൽ ${esc(x.top)} വരെ ${c.km} കി.മീ.</p>
${c.hp ? `<h3>${esc(mlCase(x.n, 'loc'))} എത്ര ഹെയർപിൻ വളവുകളുണ്ട്?</h3>\n<p>${c.hp} ഹെയർപിൻ വളവുകൾ.</p>\n` : ''}<h3>${esc(x.n)} ഏതെല്ലാം സ്ഥലങ്ങളെ ബന്ധിപ്പിക്കുന്നു?</h3>
<p>${esc(x.con)}.</p>
<h2 id="profile">ഉയരത്തിന്റെ രേഖാചിത്രം</h2>
<figure>${profileSvg(c, G)}<figcaption>${esc(x.foot)} (ഇടത്ത്) മുതൽ ${esc(x.top)} (വലത്ത്) വരെ റോഡിലെ ഉയരം; ${c.el.length} ഇടങ്ങളിൽ അളന്നത്. ഉയരക്കണക്ക്: SRTM 30 മീ.</figcaption></figure>
<h2 id="route">റോഡിന്റെ വഴി</h2>
<figure>${planSvg(c, G)}<figcaption>റോഡിന്റെ രേഖ; മുകളിൽ വടക്ക്. ഒഴിഞ്ഞ വൃത്തം: ${esc(x.foot)} (തുടക്കം). നിറഞ്ഞ വൃത്തം: ${esc(x.top)} (അവസാനം). റോഡ് രേഖ © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap സംഭാവകർ</a>; OSRM ഉപയോഗിച്ച് തയ്യാറാക്കിയത്.</figcaption></figure>
<p><a href="${gmap}" rel="noopener">തുടക്കം മുതൽ അവസാനം വരെയുള്ള വഴി ഗൂഗിൾ മാപ്സിൽ</a></p>
<h2 id="facts">പ്രധാന വിവരങ്ങൾ</h2>
<dl>
${rows.map(([h, v]) => `<dt>${h}</dt><dd>${v}</dd>`).join('\n')}
</dl>
<h2 id="before">യാത്രയ്ക്കു മുമ്പ്</h2>
<div class="warn">${x.warn ? `<p>${esc(x.warn)}</p>` : ''}<p>${x.warn ? stale(c, G) : noWarn(G)} ${check(G)}</p></div>
${trips ? `<p>${trips}</p>\n` : ''}${inPairs.length ? `<h2>ഏതു ചുരം വഴി? താരതമ്യങ്ങൾ</h2>\n<ul>${inPairs.map(p => `<li><a href="${p.s}.html">${esc(pairName(p, G))}</a></li>`).join('')}</ul>\n` : ''}<h2 id="near">അടുത്തുള്ള മറ്റു ചുരങ്ങൾ</h2>
<ul>${others.map(([o, d]) => `<li><a href="${slug(o.n)}.html">${esc(o.ml)}</a>: ${esc(short(o.m.foot))} – ${esc(short(o.m.top))}, ${Math.round(d)} കി.മീ അകലെ</li>`).join('')}</ul>
<p><a href="./">${C.length} ചുരം റോഡുകളും ഒറ്റ പട്ടികയിൽ</a></p>
<h2>ഈ റോഡിനടുത്തുള്ള സ്ഥലങ്ങൾ</h2>
<ul>${near.filter(([q]) => MLN[q.n]).slice(0, 8).map(([q, d]) => `<li><a href="${mapLink(lang, slug(q.n))}">${esc(MLN[q.n])}</a>, ${q === thr ? 'ഈ റോഡ് കടന്നുപോകുന്ന വിടവ്' : d < 1 ? 'റോഡരികിൽ' : Math.round(d) + ' കി.മീ'}</li>`).join('')}</ul>
<p class="src">സ്ഥലങ്ങളിലേക്കും മറ്റു ചുരങ്ങളിലേക്കുമുള്ള ദൂരം നേർരേഖയിലാണ്; സ്ഥലങ്ങളുടെ സ്ഥാനം ഏകദേശം ഒരു കിലോമീറ്റർ കൃത്യതയിലാണ്.</p>
<h2 id="sources">ഉറവിടങ്ങൾ</h2>
${srcs}
<p class="src">നീളവും റോഡ് രേഖയും: OpenStreetMap, OSRM വഴി. ഉയരം: SRTM 30 മീ, Open Topo Data വഴി. റോഡിന്റെ രണ്ടറ്റങ്ങളുടെ സ്ഥാനം: OpenStreetMap.</p>
</main>
` : `<main>
<h1>${esc(c.n)}</h1>
<p class="nat"><span lang="ml">${esc(c.ml)}</span></p>
<p class="kind">Ghat road · ${esc(c.dist.join(', '))}${c.road ? ' · ' + esc(c.road) : ''}</p>
<p class="lead">${esc(c.note)}</p>
<p>${esc(c.n)} is a ghat road ${esc(distPhrase(c))}. It runs ${c.km} km from ${esc(c.foot)} at the foot to ${esc(c.top)} at the top${c.road ? ', on ' + esc(c.road) : ''}${c.hp ? ', through ' + c.hp + ' hairpin bends' : ''}. Along the way the road climbs about ${r10(c.up)} m in total, and its highest point is near ${r10(hi)} m.${thr ? ` It is the road through the <a href="${plink(thr, '../places/')}">${esc(thr.n)}</a>.` : ''}</p>
${upd(G)}
<a class="go" href="${mapLink(lang, s)}">See ${esc(c.n)} on the 3D map</a>
${toc([['before', 'Before you go'], ['profile', 'Height profile'], ['route', 'Route'], ['facts', 'Facts'], inPairs.length ? ['cmp', 'Comparisons'] : null, ['near', 'Nearby'], ['sources', 'Sources']])}
<h2 id="profile">Height profile</h2>
<figure>${profileSvg(c, G)}<figcaption>Height along the road from ${esc(c.foot)} (left) to ${esc(c.top)} (right), sampled at ${c.el.length} points. Elevation: SRTM 30 m.</figcaption></figure>
<h2 id="route">Route</h2>
<figure>${planSvg(c, G)}<figcaption>The road line, north at the top. Open circle: ${esc(c.foot)} (foot). Filled circle: ${esc(c.top)} (top). Road line © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, routed with OSRM.</figcaption></figure>
<p><a href="${gmap}" rel="noopener">Directions from foot to top in Google Maps</a></p>
<h2 id="facts">Facts</h2>
<dl>
${rows.map(([h, v]) => `<dt>${h}</dt><dd>${v}</dd>`).join('\n')}
</dl>
<h2 id="before">Before you go</h2>
<div class="warn">${c.warn ? `<p>${esc(c.warn)}</p>` : ''}<p>${c.warn ? stale(c, G) : noWarn(G)} ${check(G)}</p></div>
${trips ? `<p>${trips}</p>\n` : ''}${inPairs.length ? `<h2 id="cmp">Which way up? Comparisons with this road</h2>\n<ul>${inPairs.map(p => `<li><a href="${p.s}.html">${esc(pairName(p, G))}</a>${p.opt.length > 1 ? ', against ' + esc(p.opt.filter(o => o.c !== c).map(o => o.c.n).join(', ')) : ''}</li>`).join('')}</ul>\n` : ''}<h2 id="near">Other ghat roads nearby</h2>
<ul>${others.map(([o, d]) => `<li><a href="${slug(o.n)}.html">${esc(o.n)}</a>, ${esc(short(o.foot))} to ${esc(short(o.top))}, ${Math.round(d)} km away</li>`).join('')}</ul>
<p><a href="./">All ${C.length} ghat roads in one table</a></p>
<h2>Places near this road</h2>
<ul>${nearAny.map(([q, d]) => `<li><a href="${plink(q, '../places/')}">${esc(q.n)}</a>, ${q === thr ? 'the gap this road runs through' : d < 1 ? 'on the road' : Math.round(d) + ' km'}</li>`).join('')}</ul>
${nearPaged.length ? `<p>More to read: ${nearPaged.map(([q, d]) => `<a href="../places/${slug(q.n)}.html">${esc(q.n)}</a> (${Math.round(d)} km)`).join(', ')}.</p>` : ''}
<p class="src">Distances to places and other roads are straight-line, and place points are good to about a kilometre.</p>
<h2 id="sources">Sources</h2>
${srcs}
<p class="src">Length and road line: OpenStreetMap via OSRM. Heights along the line: SRTM 30 m via Open Topo Data. End points of the line: OpenStreetMap.</p>
</main>
`;
  fs.writeFileSync(path.join(RD, G ? 'ml' : '', file), head(lang, title, desc, file, [place, crumbs([[G ? SITE_ML : 'Western Ghats 3D Map', SITE + (G ? '?lang=ml' : '')], [G ? 'ചുരം റോഡുകൾ' : 'Ghat roads', U(lang, '')], [x.n, url]])]) + nav(lang, file, x.n) + body + footer(lang, true));
}

// ----- the hub: one table of every road -----
const SORT = `<script>document.querySelectorAll('th button').forEach(function(b){b.onclick=function(){var h=b.parentNode,t=h.closest('table').tBodies[0],i=h.cellIndex,d=h.getAttribute('aria-sort')==='ascending'?-1:1;[].slice.call(t.rows).sort(function(p,q){var a=p.cells[i].getAttribute('data-v'),c=q.cells[i].getAttribute('data-v'),n=parseFloat(a)-parseFloat(c);return d*(isNaN(n)?a.localeCompare(c):n)}).forEach(function(r){t.appendChild(r)});[].forEach.call(h.parentNode.cells,function(c){c.removeAttribute('aria-sort')});h.setAttribute('aria-sort',d>0?'ascending':'descending')}})</script>`;
function hubPage(lang) {
  const G = lang === 'ml', url = U(lang, ''), withHp = C.filter(c => c.hp), by = f => C.slice().sort((p, q) => f(q) - f(p));
  const longest = by(c => c.km)[0], shortest = by(c => -c.km)[0], bends = by(c => c.hp || 0)[0], climb = by(c => c.up)[0], warned = C.filter(c => c.warn).length;
  const outside = C.filter(c => c.s !== 'Kerala').length;   // roads whose line lies partly or wholly in another state
  const title = G ? `കേരളത്തിലെ ചുരങ്ങൾ: ${C.length} ചുരം റോഡുകൾ ഒറ്റ പട്ടികയിൽ` : `Ghat roads of Kerala: all ${C.length} churam compared in one table`;
  const desc = G ? `കേരളത്തിലെ ${C.length} ചുരം റോഡുകൾ ഒറ്റ പട്ടികയിൽ: ജില്ല, തുടക്കവും അവസാനവും, റോഡ് നമ്പർ, നീളം, ഹെയർപിൻ വളവുകൾ, ആകെ കയറ്റം, ഉയരം, മുന്നറിയിപ്പുകൾ.`
    : `${C.length} ghat roads (churam) of Kerala and its borders in one table: state, districts, foot and top, road number, length, hairpin bends, total climb and reported cautions.`;
  const list = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: G ? 'കേരളത്തിലെ ചുരങ്ങൾ' : 'Ghat roads of Kerala', url, inLanguage: lang, description: desc, mainEntity: { '@type': 'ItemList', numberOfItems: C.length, itemListElement: C.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: G ? c.ml : c.n, url: U(lang, slug(c.n) + '.html') })) } };
  const th = (t, n) => `<th scope="col"${n ? ' class="n"' : ''}><button type="button">${t}</button></th>`;
  const H = G ? [['ചുരം'], ['സംസ്ഥാനം'], ['ജില്ലകൾ'], ['തുടക്കം → അവസാനം'], ['റോഡ് നമ്പർ'], ['നീളം (കി.മീ)', 1], ['ഹെയർപിൻ വളവുകൾ', 1], ['ആകെ കയറ്റം (മീ)', 1], ['രേഖ അവസാനിക്കുന്നിടത്തെ ഉയരം, SRTM (മീ)', 1], ['റിപ്പോർട്ട് ചെയ്ത മുന്നറിയിപ്പുകൾ']]
    : [['Road'], ['State'], ['Districts'], ['Foot → top'], ['Road number'], ['Length (km)', 1], ['Hairpin bends', 1], ['Total climb (m)', 1], ['Height at the top end, SRTM (m)', 1], ['Reported cautions']];
  const td = (v, html, n) => `<td${n ? ' class="n"' : ''} data-v="${esc(v)}">${html}</td>`;
  // the road name is the row header and stays in view when the table scrolls sideways; the name in the other language sits under it
  const trs = C.map(c => { const x = X(c, G), s = slug(c.n), rd = roadShort(c, G), up = Math.round(c.up / 10) * 10, te = Math.round(topOf(c) / 10) * 10;
    return '<tr>' + `<th scope="row" data-v="${esc(x.n)}"><a href="${s}.html">${esc(x.n)}</a><span class="o" lang="${G ? 'en' : 'ml'}">${esc(G ? c.n : c.ml)}</span></th>` + td(G ? c.m.s : c.s, esc(G ? c.m.s : c.s)) + td(x.dist.join(', '), esc(x.dist.join(', '))) + td(short(x.foot), esc(short(x.foot)) + ' → ' + esc(short(x.top)))
      + td(rd || '~', rd ? esc(rd) : '–') + td(c.km, c.km, 1) + td(c.hp || -1, c.hp || '–', 1) + td(up, NUM(up), 1) + td(te, NUM(te), 1)
      + td(c.warn ? c.warnAsOf : '0', c.warn ? `<a href="${s}.html#before">${G ? `${monthOf(c.warnAsOf, G)} വരെയുള്ള റിപ്പോർട്ടുകൾ` : `Reports to ${monthOf(c.warnAsOf)}`}</a>` : (G ? 'കണ്ടെത്തിയില്ല' : 'None found')) + '</tr>'; }).join('\n');
  const capt = G ? `കേരളത്തിലെയും അതിർത്തിയിലെയും ${C.length} ചുരം റോഡുകൾ: സംസ്ഥാനം, ജില്ല, തുടക്കവും അവസാനവും, റോഡ് നമ്പർ, നീളം, ഹെയർപിൻ വളവുകൾ, ആകെ കയറ്റം, ഉയരം, റിപ്പോർട്ട് ചെയ്ത മുന്നറിയിപ്പുകൾ` : `The ${C.length} ghat roads of Kerala and its borders: state, districts, foot and top, road number, length, hairpin bends, total climb, height and reported cautions`;
  const hubToc = `<p class="toc"><a href="#table">${G ? 'താരതമ്യ പട്ടിക' : 'The table'}</a> <a href="#cmp">${G ? 'ഏതു ചുരം വഴി?' : 'Which way up?'}</a>${G ? '' : ' <a href="#more">More</a>'}</p>`;
  const cmpList = PAIRS.map(p => `<li><a href="${p.s}.html">${esc(pairName(p, G))}</a>: ${esc(p.opt.map(o => G ? o.c.ml : o.c.n).join(', '))}</li>`).join('');
  const body = G ? `<main class="wide">
<h1>കേരളത്തിലെ ചുരങ്ങൾ</h1>
<p class="nat"><span lang="en">Ghat roads of Kerala</span></p>
<p class="lead">കേരളത്തിലും അതിർത്തിയിലുമായി പശ്ചിമഘട്ടം കയറുന്ന ${C.length} ചുരം റോഡുകളുടെ താരതമ്യമാണ് ഈ പേജിൽ; ഇവയിൽ ${outside} എണ്ണം ഭാഗികമായോ പൂർണമായോ തമിഴ്നാട്ടിലോ കർണാടകയിലോ ആണ്. ഇവയിൽ ഏറ്റവും നീളം കൂടിയത് ${esc(longest.ml)} (${longest.km} കി.മീ), ഏറ്റവും നീളം കുറഞ്ഞത് ${esc(shortest.ml)} (${shortest.km} കി.മീ). വളവുകളുടെ എണ്ണം ലഭ്യമായ ${withHp.length} ചുരങ്ങളിൽ ഏറ്റവും കൂടുതൽ ഹെയർപിൻ വളവുകളുള്ളത് ${esc(bends.ml)} (${bends.hp}). ആകെ കയറ്റം ഏറ്റവും കൂടുതലുള്ളത് ${esc(climb.ml)} (ഏകദേശം ${r10(climb.up)} മീറ്റർ).</p>
<p>ചുരം എന്നാൽ മല കയറുന്ന റോഡ്: താഴ്‌വാരത്തുനിന്ന് മലമുകളിലേക്ക്, മിക്കപ്പോഴും ഹെയർപിൻ വളവുകളിലൂടെ കയറുന്ന പാത. ഓരോ ചുരത്തിന്റെയും പേജിൽ തുടക്കവും അവസാനവും, നീളം, ആകെ കയറ്റം, ഉയരത്തിന്റെ രേഖാചിത്രം, വാർത്തകളിൽ വന്ന മുന്നറിയിപ്പുകൾ (ഓരോന്നിനും അതിന്റെ തീയതിയോടെ), ഉറവിടങ്ങൾ എന്നിവയുണ്ട്. ${warned} ചുരങ്ങൾക്ക് ഇവിടെ മുന്നറിയിപ്പ് രേഖപ്പെടുത്തിയിട്ടുണ്ട്. റോഡ് ഇന്ന് തുറന്നിട്ടുണ്ടോ എന്ന് ഈ പേജിനു പറയാനാവില്ല.</p>
${upd(G)}
${hubToc}
<h2 id="table">${C.length} ചുരങ്ങൾ: താരതമ്യ പട്ടിക</h2>
<p class="hint">കോളത്തിന്റെ തലക്കെട്ടിൽ തൊട്ടാൽ പട്ടിക ആ ക്രമത്തിലാകും. ചെറിയ സ്ക്രീനിൽ പട്ടിക വശത്തേക്കു നീക്കി കാണാം; ചുരത്തിന്റെ പേര് ഇടത്ത് നിലനിൽക്കും.</p>
<div class="tw"><table class="all">
<caption>${capt}</caption>
<thead><tr>${H.map(h => th(h[0], h[1])).join('')}</tr></thead>
<tbody>
${trs}
</tbody></table></div>
<p class="src">ഉറവിടങ്ങളിൽ എണ്ണം പറയുന്ന ${withHp.length} ചുരങ്ങൾക്കു മാത്രമാണ് ഹെയർപിൻ വളവുകളുടെ എണ്ണം നൽകിയിട്ടുള്ളത്; മറ്റുള്ളവയ്ക്ക് വര (–) ഇട്ടിരിക്കുന്നു. ആകെ കയറ്റം: SRTM 30 മീ ഉയരക്കണക്കിൽനിന്ന് റോഡിലുടനീളം ഓരോ കയറ്റവും കൂട്ടിയെടുത്ത്, അടുത്ത 10 മീറ്ററിലേക്ക് ക്രമപ്പെടുത്തിയത്. ഉയരം: ഭൂപടത്തിൽ വരച്ച റോഡ് രേഖ അവസാനിക്കുന്നിടത്തെ ഉയരം, അതേ കണക്കിൽനിന്ന്; ആ പട്ടണത്തിന്റെയോ സുഖവാസകേന്ദ്രത്തിന്റെയോ പ്രസിദ്ധീകരിച്ച ഉയരമല്ല ഇത് (അത് ലഭ്യമായിടത്ത് ഓരോ ചുരത്തിന്റെയും പേജിൽ വേറെ കൊടുത്തിട്ടുണ്ട്). നീളവും റോഡ് രേഖയും: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap സംഭാവകർ</a>; OSRM ഉപയോഗിച്ച് തയ്യാറാക്കിയത്. മുന്നറിയിപ്പുകൾ: ഉപയോഗിച്ച ഏറ്റവും പുതിയ റിപ്പോർട്ടിന്റെ മാസം; ഓരോ സംഭവത്തിന്റെയും തീയതി ചുരത്തിന്റെ പേജിലുണ്ട്. മുന്നറിയിപ്പ് “കണ്ടെത്തിയില്ല” എന്നതിന് റോഡ് സുരക്ഷിതമാണെന്ന് അർഥമില്ല.</p>
<h2 id="cmp">ഏതു ചുരം വഴി? താരതമ്യങ്ങൾ</h2>
<p>ഒരേ യാത്രയ്ക്ക് ഒന്നിലധികം ചുരങ്ങൾ തിരഞ്ഞെടുക്കാവുന്ന ഇടങ്ങളിൽ റോഡ് ദൂരവും കയറ്റവും മുന്നറിയിപ്പുകളും അടുത്തടുത്തു വെച്ചു കാണാം.</p>
<ul>${cmpList}</ul>
</main>
` : `<main class="wide">
<h1>Ghat roads of Kerala</h1>
<p class="nat"><span lang="ml">കേരളത്തിലെ ചുരങ്ങൾ</span></p>
<p class="lead">This page compares ${C.length} ghat roads (churam) that climb the Western Ghats in and around Kerala; ${outside} of them lie partly or wholly in Tamil Nadu or Karnataka. The longest is ${esc(longest.n)} (${longest.km} km) and the shortest is ${esc(shortest.n)} (${shortest.km} km). Of the ${withHp.length} roads with a sourced hairpin count, ${esc(bends.n)} has the most (${bends.hp}). ${esc(climb.n)} has the biggest total climb, about ${r10(climb.up)} m.</p>
<p>A churam is a ghat road: a road up the mountain wall, usually by hairpin bends. Each road has its own page with the foot and top, length, total climb, a height profile, cautions reported in the news, each with its own date, and the sources. ${warned} of the ${C.length} roads carry a caution here. This page cannot tell you whether a road is open today.</p>
${upd(G)}
${hubToc}
<h2 id="table">All ${C.length} roads compared</h2>
<p class="hint">Tap a column heading to sort the table by it. On a small screen the table scrolls sideways and the road name stays in view.</p>
<div class="tw"><table class="all">
<caption>${capt}</caption>
<thead><tr>${H.map(h => th(h[0], h[1])).join('')}</tr></thead>
<tbody>
${trs}
</tbody></table></div>
<p class="src">A hairpin count is shown only for the ${withHp.length} roads where the sources give one; the others show a dash. Total climb is every rise added up along the road from SRTM 30 m elevation data, rounded to 10 m. Height at the top end is the SRTM height where the line drawn on the map ends. It is not the published height of the town or hill station there, which each road page gives separately where a source has one. Lengths and road lines: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, routed with OSRM. Reported cautions shows the month of the newest report used; the road page dates each event. "None found" under Reported cautions does not mean a road is safe.</p>
<h2 id="cmp">Which way up? Comparisons</h2>
<p>Where more than one ghat road serves the same journey, these pages set the road distance, the climb and the cautions side by side.</p>
<ul>${cmpList}</ul>
<h2 id="more">More</h2>
<ul><li><a href="../learn/passes-of-the-western-ghats.html">Passes and gaps of the Western Ghats: study notes</a></li><li><a href="../places/">All places on the map, A to Z</a></li><li><a href="../places/western-ghats.html">Western Ghats</a></li><li><a href="../places/palghat-gap.html">Palghat Gap</a></li><li><a href="../places/shencottah-gap.html">Shencottah Gap</a></li><li><a href="../origin/">How the Western Ghats were made: a short film</a></li></ul>
</main>
`;
  fs.writeFileSync(path.join(RD, G ? 'ml' : '', 'index.html'), head(lang, title, desc, '', [list, crumbs([[G ? SITE_ML : 'Western Ghats 3D Map', SITE + (G ? '?lang=ml' : '')], [G ? 'ചുരം റോഡുകൾ' : 'Ghat roads', url]])]) + nav(lang, '', null) + body + SORT + '\n' + footer(lang, false));
}

// ----- "which way up": one town pair, the ghat roads between them -----
function pairPage(p, lang) {
  const G = lang === 'ml', file = p.s + '.html', url = U(lang, file), A = G ? p.A.ml : p.A.n, B = G ? p.B.ml : p.B.n, As = G ? p.A.sml : p.A.sn, Bs = G ? p.B.sml : p.B.sn, O = p.opt, one = O.length === 1, best = O[0], nm = o => G ? o.c.ml : o.c.n;
  const reg = p.reg ? (G ? ` (${p.reg[1]})` : `, ${p.reg[0]}`) : '', toAdj = p.to.replace(/്$/, 'ുള്ള'), tie = !one && O[1].km - best.km <= 3;
  const title = G ? (one ? fit([`${As} – ${Bs} റോഡ് യാത്ര: ${nm(best)}, ദൂരം, കയറ്റം`, `${As} – ${Bs} റോഡ് യാത്ര: ദൂരം, കയറ്റം`], 65) : fit([`${As} – ${Bs}${reg}: ഏതു ചുരം വഴി? ദൂരവും കയറ്റവും`, `${As} – ${Bs}: ഏതു ചുരം വഴി? ദൂരവും കയറ്റവും`, `${As} – ${Bs}: ഏതു ചുരം വഴി?`], 65))
    : (one ? fit([`${As} to ${Bs} by road: ${nm(best)}, distance, climb`, `${As} to ${Bs} by road: ghat road, distance, climb`], 65) : fit([`${As} to ${Bs}${reg}: which ghat road? Distance and climb`, `${As} to ${Bs}: which ghat road? Distance and climb`, `${As} to ${Bs}: which ghat road?`], 65));
  const desc = G ? (one ? fit(['. മുന്നറിയിപ്പുകളും ഭൂപടവും.', '.'].map(z => `${p.from} ${p.to} ${nm(best)} വഴി ഏകദേശം ${best.km} കി.മീ റോഡ് ദൂരം; അതിൽ ${best.c.km} കി.മീ ചുരം, ഏകദേശം ${r10(best.c.up)} മീറ്റർ കയറ്റം${z}`), 160)
      : fit([`${p.from} ${p.to}: ${nm(best)} വഴി ഏകദേശം ${best.km} കി.മീ, ${nm(O[1])} വഴി ഏകദേശം ${O[1].km} കി.മീ. ${O.length} ചുരങ്ങളുടെ നീളവും കയറ്റവും മുന്നറിയിപ്പുകളും ഒരുമിച്ച്.`, `${p.from} ${p.to}: ${nm(best)} വഴി ഏകദേശം ${best.km} കി.മീ, ${nm(O[1])} വഴി ഏകദേശം ${O[1].km} കി.മീ. ചുരങ്ങളുടെ താരതമ്യം.`], 160))
    : (one ? fit([' Cautions and map.', ''].map(z => `${As} to ${Bs} is about ${best.km} km by road through ${nm(best)}: ${best.c.km} km of it ghat road, climbing about ${r10(best.c.up)} m.${z}`), 160)
      : fit([`${As} to ${Bs}: about ${best.km} km by road through ${nm(best)}, about ${O[1].km} km through ${nm(O[1])}. Ghat length, climb and cautions for ${O.length} roads, side by side.`, `${As} to ${Bs}: about ${best.km} km by road through ${nm(best)}, about ${O[1].km} km through ${nm(O[1])}. ${O.length} ghat roads compared.`], 160));
  const page = { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description: desc, url, inLanguage: lang, isPartOf: { '@type': 'CollectionPage', name: G ? 'കേരളത്തിലെ ചുരങ്ങൾ' : 'Ghat roads of Kerala', url: U(lang, '') },
    mainEntity: { '@type': 'ItemList', numberOfItems: O.length, itemListElement: O.map((o, i) => ({ '@type': 'ListItem', position: i + 1, name: nm(o), url: U(lang, slug(o.c.n) + '.html') })) } };
  const caut = o => o.c.warn ? `<a href="#${slug(o.c.n)}">${G ? `${monthOf(o.c.warnAsOf, G)} വരെയുള്ള റിപ്പോർട്ടുകൾ` : `Reports to ${monthOf(o.c.warnAsOf)}`}</a>` : (G ? 'കണ്ടെത്തിയില്ല' : 'None found');
  const table = `<div class="tw"><table class="cmp">
<caption>${G ? esc(`${As} – ${Bs}: ചുരം റോഡുകളുടെ താരതമ്യം`) : esc(`${As} to ${Bs}: the ghat roads compared`)}</caption>
<thead><tr><th scope="col">${G ? 'ചുരം' : 'Ghat road'}</th><th scope="col" class="n">${G ? esc(`${As} – ${Bs} റോഡ് ദൂരം`) : esc(`${As} to ${Bs} by road`)}</th><th scope="col" class="n">${G ? 'ചുരത്തിന്റെ നീളം' : 'Ghat section'}</th><th scope="col" class="n">${G ? 'ഹെയർപിൻ വളവുകൾ' : 'Hairpin bends'}</th><th scope="col" class="n">${G ? 'ആകെ കയറ്റം' : 'Total climb'}</th><th scope="col">${G ? 'റിപ്പോർട്ട് ചെയ്ത മുന്നറിയിപ്പുകൾ' : 'Reported cautions'}</th></tr></thead>
<tbody>
${O.map(o => `<tr><td><a href="${slug(o.c.n)}.html">${esc(nm(o))}</a></td><td class="n">${G ? 'ഏകദേശം ' : 'about '}${o.km} ${KM(G)}</td><td class="n">${o.c.km} ${KM(G)}</td><td class="n">${o.c.hp || '–'}</td><td class="n">${G ? 'ഏകദേശം ' : 'about '}${r10(o.c.up)} ${G ? 'മീ' : 'm'}</td><td>${caut(o)}</td></tr>`).join('\n')}
</tbody></table></div>`;
  const lead = G ? (one ? `${p.from} ${p.to} പോകുമ്പോൾ ഈ ഭൂപടത്തിലെ ${C.length} ചുരങ്ങളിൽ ഒന്നാണ് വഴിയിലുള്ളത്: ${esc(nm(best))}. OpenStreetMap റൂട്ടിങ് പ്രകാരം ആകെ റോഡ് ദൂരം ഏകദേശം ${best.km} കി.മീ. അതിൽ ${best.c.km} കി.മീ ചുരമാണ്; ഏകദേശം ${r10(best.c.up)} മീറ്റർ കയറ്റം.`
      : `${p.from} ${p.to} പോകാൻ ഇവിടെ താരതമ്യം ചെയ്യുന്ന ${O.length} ചുരങ്ങളിൽ റോഡ് ദൂരം ഏറ്റവും കുറവ് ${esc(nm(best))} വഴിയാണ്: OpenStreetMap റൂട്ടിങ് പ്രകാരം ആകെ ഏകദേശം ${best.km} കി.മീ. ${O.slice(1).map(o => `${esc(nm(o))} വഴി ഏകദേശം ${o.km} കി.മീ (${o.km - best.km} കി.മീ കൂടുതൽ)`).join('; ')}.`)
    : (one ? `Between ${esc(As)} and ${esc(Bs)}, one of the ${C.length} ghat roads on this map lies on the way: ${esc(nm(best))}. By OpenStreetMap routing the whole drive is about ${best.km} km by road, of which ${best.c.km} km is the ghat section, climbing about ${r10(best.c.up)} m.`
      : `By road distance, ${esc(nm(best))} is the ${O.length === 2 ? 'shorter of the two' : 'shortest of the ' + O.length} ghat roads compared here between ${esc(As)} and ${esc(Bs)}: about ${best.km} km in all by OpenStreetMap routing. ${O.slice(1).map(o => `Through ${esc(nm(o))} it is about ${o.km} km (${o.km - best.km} km more)`).join('. ')}.`);
  const second = G ? `${tie ? 'ഇത്ര ചെറിയ വ്യത്യാസം ഈ കണക്കിന്റെ കൃത്യതയ്ക്കുള്ളിലാണ്; ദൂരത്തിൽ ഇവ ഏതാണ്ട് തുല്യമെന്നു കരുതാം. ' : ''}${one ? '' : 'ദൂരം കുറഞ്ഞ വഴി എപ്പോഴും മെച്ചപ്പെട്ട വഴിയാകണമെന്നില്ല. '}താഴെയുള്ള മുന്നറിയിപ്പുകൾ വായിച്ച്, റോഡിന്റെ നിലവിലെ സ്ഥിതി അന്വേഷിച്ച ശേഷം മാത്രം ${one ? 'പുറപ്പെടുക' : 'വഴി തീരുമാനിക്കുക'}.`
    : `${tie ? 'A difference this small is within the error of the method, so treat them as equal in distance. ' : ''}${one ? '' : 'The shortest road is not always the better choice on the day. '}Read the cautions below and check the current state of the road before you ${one ? 'set out' : 'choose'}.`;
  const sect = o => { const c = o.c, x = X(c, G), s = slug(c.n), m = mid(c), g = `https://www.google.com/maps/dir/?api=1&amp;origin=${p.A.lat},${p.A.lon}&amp;destination=${p.B.lat},${p.B.lon}&amp;waypoints=${m.lat},${m.lon}&amp;travelmode=driving`;
    return G ? `<h2 id="${s}">${esc(x.n)}</h2>
<p>${esc(x.n)} വഴി ${p.from} ${p.to} ഏകദേശം ${o.km} കി.മീ റോഡ് ദൂരമുണ്ട്. ചുരം ഭാഗം ${esc(x.foot)} മുതൽ ${esc(x.top)} വരെ ${c.km} കി.മീ${c.hp ? `; ${c.hp} ഹെയർപിൻ വളവുകൾ` : ''}. ആകെ ഏകദേശം ${r10(c.up)} മീറ്റർ കയറ്റം. ഈ റോഡ് ${esc(x.con)}.</p>
<div class="warn">${x.warn ? `<p>${esc(x.warn)}</p><p>${stale(c, G)}</p>` : `<p>${noWarn(G)} റോഡ് തടസ്സമില്ലാത്തതോ സുരക്ഷിതമോ ആണെന്ന് ഇതിന് അർഥമില്ല.</p>`}</div>
<p><a href="${s}.html">${esc(x.n)}: മുഴുവൻ വിവരങ്ങൾ</a> · <a href="${mapLink(lang, s)}">3D ഭൂപടത്തിൽ കാണുക</a> · <a href="${g}" rel="noopener">ഈ വഴി ഗൂഗിൾ മാപ്സിൽ</a></p>`
      : `<h2 id="${s}">${esc(c.n)}</h2>
<p>${esc(As)} to ${esc(Bs)} through ${esc(c.n)} is about ${o.km} km by road. The ghat section runs ${c.km} km from ${esc(c.foot)} to ${esc(c.top)}${c.hp ? ', with ' + c.hp + ' hairpin bends' : ''}, and climbs about ${r10(c.up)} m in total. Links: ${esc(c.con)}.</p>
<div class="warn">${c.warn ? `<p>${esc(c.warn)}</p><p>${stale(c, G)}</p>` : `<p>${noWarn(G)} That does not mean the road is clear or safe.</p>`}</div>
<p><a href="${s}.html">${esc(c.n)}: full page with height profile</a> · <a href="${mapLink(lang, s)}">See it on the 3D map</a> · <a href="${g}" rel="noopener">This route in Google Maps</a></p>`; };
  const others = PAIRS.filter(q => q !== p).map(q => `<li><a href="${q.s}.html">${esc(pairName(q, G))}</a></li>`).join('');
  const body = G ? `<main>
<h1>${esc(As)} – ${esc(Bs)}: ${one ? 'ചുരം റോഡ്, ദൂരം, കയറ്റം' : 'ഏതു ചുരം വഴി?'}</h1>
<p class="nat"><span lang="en">${esc(p.A.sn)} to ${esc(p.B.sn)}</span></p>
<p class="lead">${lead}</p>
<p>${second}</p>
${upd(G)}
${table}
<p class="hint">റോഡ് ദൂരം: ${esc(A)} മുതൽ ${esc(B)} വരെ, ആ ചുരം വഴി. ചുരത്തിന്റെ നീളവും കയറ്റവും ചുരം ഭാഗത്തിന്റേതു മാത്രം.</p>
${O.map(sect).join('\n')}
<h2>ഈ കണക്കുകൾ എങ്ങനെ കിട്ടി</h2>
<p>ദൂരങ്ങൾ OpenStreetMap വിവരങ്ങളിൽനിന്ന് OSRM റൂട്ടിങ് സെർവർ കണക്കാക്കിയ റോഡ് ദൂരമാണ് (${dayText(p.day, G)}-ന് എടുത്തത്): ${p.from} ചുരത്തിന്റെ നടുഭാഗം വഴി ${toAdj} ഡ്രൈവിങ് റൂട്ട്. പട്ടണങ്ങളുടെ സ്ഥാനം ഏകദേശം ഒരു കിലോമീറ്റർ കൃത്യതയിലാണ്; ദൂരം അടുത്ത കിലോമീറ്ററിലേക്ക് ക്രമപ്പെടുത്തിയിട്ടുണ്ട്. ഭൂപടത്തിലെ പിഴവുകൾ ഈ കണക്കിലും വരാം.</p>
<p>ചുരത്തിന്റെ നടുഭാഗം വഴി കണക്കാക്കുന്നതിനാൽ, മിക്ക ഡ്രൈവർമാരും തിരഞ്ഞെടുക്കാത്ത വഴിയാകാം ചിലപ്പോൾ ഈ റൂട്ട്. യാത്രാസമയം ഇവിടെ നൽകിയിട്ടില്ല: ചുരത്തിലെ സമയം ഗതാഗതത്തെയും കാലാവസ്ഥയെയും റോഡ് അടച്ചിടലിനെയും ആശ്രയിച്ചിരിക്കും. ഒരു വഴിയും സുരക്ഷിതമാണെന്ന് ഈ പേജ് പറയുന്നില്ല. ${check(G)}</p>
<h2>മറ്റു താരതമ്യങ്ങൾ</h2>
<ul>${others}</ul>
<p><a href="./">${C.length} ചുരം റോഡുകളും ഒറ്റ പട്ടികയിൽ</a></p>
<p class="src">റോഡ് ദൂരം: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap സംഭാവകർ</a>, OSRM വഴി. ചുരത്തിന്റെ നീളം, വളവുകൾ, കയറ്റം, മുന്നറിയിപ്പുകൾ എന്നിവയുടെ ഉറവിടങ്ങൾ ഓരോ ചുരത്തിന്റെയും പേജിലുണ്ട്.</p>
</main>
` : `<main>
<h1>${esc(As)} to ${esc(Bs)}: ${one ? 'the ghat road, distance and climb' : 'which ghat road?'}</h1>
<p class="nat"><span lang="ml">${esc(p.A.sml)} – ${esc(p.B.sml)}</span></p>
<p class="lead">${lead}</p>
<p>${second}</p>
${upd(G)}
${table}
<p class="hint">Road distance is from ${esc(A)} to ${esc(B)} through that ghat road. Ghat section and total climb are for the ghat road alone.</p>
${O.map(sect).join('\n')}
<h2>How these figures were made</h2>
<p>The distances are road kilometres from OpenStreetMap data, worked out by the OSRM routing server on ${dayText(p.day, G)}: the driving route from ${esc(As)} through the midpoint of the ghat road to ${esc(Bs)}. The town points are good to about a kilometre, and the distances are rounded to the nearest kilometre. Errors in the map carry into these figures.</p>
<p>Because each route is forced through the midpoint of a ghat road, it may not be the way most drivers go. No travel time is given here: time on a ghat road depends on traffic, weather and closures. This page does not call any road safe. ${check(G)}</p>
<h2>Other comparisons</h2>
<ul>${others}</ul>
<p><a href="./">All ${C.length} ghat roads in one table</a></p>
<p class="src">Road distances: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, routed with OSRM. Sources for each road's length, hairpin count, climb and cautions are on that road's page.</p>
</main>
`;
  fs.writeFileSync(path.join(RD, G ? 'ml' : '', file), head(lang, title, desc, file, [page, crumbs([[G ? SITE_ML : 'Western Ghats 3D Map', SITE + (G ? '?lang=ml' : '')], [G ? 'ചുരം റോഡുകൾ' : 'Ghat roads', U(lang, '')], [pairName(p, G), url]])]) + nav(lang, file, pairName(p, G)) + body + footer(lang, true));
}
for (const p of PAIRS) if (p.opt.length < 2) throw new Error(p.s + ' compares one road: move it to SINGLE');
for (const lang of ['en', 'ml']) { C.forEach(c => roadPage(c, lang)); hubPage(lang); PAIRS.forEach(p => pairPage(p, lang)); }

// ---------- 2. places/ patches ----------
const strip = (h, k) => h.replace(new RegExp(`\\n?<!--seo:${k}-->[\\s\\S]*?<!--/seo:${k}-->`, 'g'), '');
const setDesc = (h, d) => { const e = esc(d); return h.replace(/(<meta name="description" content=")[^"]*"/, `$1${e}"`).replace(/(<meta property="og:description" content=")[^"]*"/, `$1${e}"`); };
let patched = 0, withRoads = 0;
for (const p of P.filter(p => PAGED.has(p.t))) {
  const file = path.join(PL, slug(p.n) + '.html'); if (!fs.existsSync(file)) { console.warn('missing place page', p.n); continue; }
  let h = fs.readFileSync(file, 'utf8'); const f = F[p.n] || {};
  // description: the generator glued note + highlight and cut mid-sentence. Prefer whole sentences.
  const c1 = [p.note, f.highlight].filter(Boolean).join(' '), desc = c1.length <= 160 ? c1 : (p.note && p.note.length >= 70 && p.note.length <= 160) ? p.note : cut(c1, 155);
  h = setDesc(h, desc);
  h = h.replace(/(<script type="application\/ld\+json">)(.*?)(<\/script>)/, (m, a, j, z) => { const o = JSON.parse(j); o[0].description = desc; return a + JSON.stringify(o).replace(/</g, '\\u003c') + z; });
  if (!h.includes('og:site_name')) h = h.replace('<meta property="og:type" content="article">', '<meta property="og:type" content="article"><meta property="og:site_name" content="Western Ghats 3D">');
  if (!h.includes('name="robots"')) h = h.replace('<link rel="canonical"', '<meta name="robots" content="max-image-preview:large">\n<link rel="canonical"');
  if (!h.includes('rel="icon"')) h = h.replace('<link rel="canonical"', ICON + '\n<link rel="canonical"');
  h = strip(strip(h, 'roads'), 'more');
  const lim = p.t === 'region' ? Math.max(40, (p.r || 0) * 111) : 40, rs = C.map(c => [c, toLine(p, c)]).filter(x => x[1] <= lim).sort((x, y) => x[1] - y[1]).slice(0, 5);
  const listed = new Set([...h.matchAll(/<a href="([a-z0-9-]+)\.html"/g)].map(m => m[1]));
  const more = P.filter(q => q !== p && PAGED.has(q.t) && !listed.has(slug(q.n))).map(q => [q, km(p, q)]).sort((x, y) => x[1] - y[1]).slice(0, 5);
  let add = '';
  if (rs.length) { withRoads++; add += `\n<!--seo:roads--><h2>Ghat roads nearby</h2>\n<ul>${rs.map(([c, d]) => `<li><a href="../roads/${slug(c.n)}.html">${esc(c.n)}</a>, ${c.km} km of road${c.hp ? ', ' + c.hp + ' hairpins' : ''}${p.t === 'region' ? '' : ', ' + (d < 1 ? 'here' : Math.round(d) + ' km away')}</li>`).join('')}</ul>\n<p><a href="../roads/">All ${C.length} ghat roads of Kerala</a></p><!--/seo:roads-->`; }
  add += `\n<!--seo:more--><p>More pages nearby: ${more.map(([q, d]) => `<a href="${slug(q.n)}.html">${esc(q.n)}</a> (${Math.round(d)} km)`).join(', ')}.</p><!--/seo:more-->`;
  h = h.replace(/\n<p class="src">/, add + '\n<p class="src">');
  fs.writeFileSync(file, h); patched++;
}
{ const file = path.join(PL, 'index.html'); let h = strip(strip(fs.readFileSync(file, 'utf8'), 'roads'), 'roadsnav');
  if (!h.includes('rel="icon"')) h = h.replace('<link rel="canonical"', ICON + '\n<link rel="canonical"');
  if (!h.includes('og:site_name')) h = h.replace('<meta property="og:type" content="article">', '<meta property="og:type" content="website"><meta property="og:site_name" content="Western Ghats 3D">');
  h = h.replace('<a class="go" href="../">Open the 3D map</a>', `<a class="go" href="../">Open the 3D map</a>\n<!--seo:roadsnav--><p>Also: <a href="../roads/">the ${C.length} ghat roads of Kerala</a>, each with its length, climb and height profile.</p><!--/seo:roadsnav-->`);
  h = h.replace('\n</main>', `\n<!--seo:roads--><h2>Ghat roads</h2>\n<ul class="az">${C.map(c => `<li><a href="../roads/${slug(c.n)}.html">${esc(c.n)}</a> <span>${esc(c.dist.join(', '))}</span></li>`).join('')}</ul><!--/seo:roads-->\n</main>`);
  fs.writeFileSync(file, h); }

// ---------- 3. sitemap.xml + robots.txt ----------
const today = new Date().toISOString().slice(0, 10);
const LAST = (() => { const m = {}; try { let d = ''; for (const l of cp.execSync('git log --name-only --format=@%cs', { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n')) { if (l[0] === '@') d = l.slice(1); else if (l && !m[l]) m[l] = d; } } catch (e) { } return m; })();   // newest commit day of every path, from one git call (git is slow to spawn on Windows)
const gitDay = rel => LAST[rel] || Object.keys(LAST).filter(k => k.startsWith(rel + '/')).map(k => LAST[k]).sort().pop() || today;
const DIRTY = (() => { try { return cp.execSync('git status --porcelain -uall', { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter(Boolean).map(l => l.slice(3).replace(/"/g, '')); } catch (e) { return null; } })();   // one call: git is slow to spawn on Windows
const dirty = rel => !DIRTY || DIRTY.some(d => d === rel || d.startsWith(rel + '/'));
const mod = rel => dirty(rel) ? today : gitDay(rel);   // lastmod = day the file last really changed
// a roads page in both languages: two <url> entries, each naming both versions (and x-default = English)
const both = (file, pri) => ['en', 'ml'].map(l => [U(l, file), mod('roads/' + (l === 'ml' ? 'ml/' : '') + (file || 'index.html')), l === 'ml' ? pri - 0.1 : pri, file]);
const urls = [[SITE, mod('index.html'), 1], [SITE + 'origin/', mod('origin'), 0.9], [SITE + 'places/', mod('places/index.html'), 0.8], [SITE + 'data.html', mod('data.html'), 0.7], ...(fs.existsSync(path.join(ROOT, 'learn')) ? fs.readdirSync(path.join(ROOT, 'learn')).filter(f => f.endsWith('.html')).sort().map(f => [SITE + 'learn/' + (f === 'index.html' ? '' : f), mod('learn/' + f), 0.8]) : []), ...(fs.existsSync(path.join(ROOT, 'learn', 'ml')) ? fs.readdirSync(path.join(ROOT, 'learn', 'ml')).filter(f => f.endsWith('.html')).sort().map(f => [SITE + 'learn/ml/' + (f === 'index.html' ? '' : f), mod('learn/ml/' + f), 0.8]) : []), ...both('', 0.8),
  ...C.flatMap(c => both(slug(c.n) + '.html', 0.7)), ...PAIRS.flatMap(p => both(p.s + '.html', 0.7)),
  ...P.filter(p => PAGED.has(p.t)).map(p => [SITE + 'places/' + slug(p.n) + '.html', mod('places/' + slug(p.n) + '.html'), 0.6])];
const alt = f => `<xhtml:link rel="alternate" hreflang="en" href="${U('en', f)}"/><xhtml:link rel="alternate" hreflang="ml" href="${U('ml', f)}"/><xhtml:link rel="alternate" hreflang="x-default" href="${U('en', f)}"/>`;
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.map(([u, d, r, f]) => `<url><loc>${u}</loc><lastmod>${d}</lastmod><priority>${r.toFixed(1)}</priority>${f !== undefined ? alt(f) : ''}</url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
console.log(C.length, 'road pages and', PAIRS.length, 'comparison pages in 2 languages,', patched, 'place pages patched,', withRoads, 'with road links,', urls.length, 'sitemap urls,', fetched, 'routes fetched from OSRM,', Object.keys(OC.routes).length, 'in the cache');
