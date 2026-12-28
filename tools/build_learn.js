// Static "learn" pages: revision notes built only from the map's own data files.
//   node tools/build_learn.js            build learn/*.html and learn/style.css
//   node tools/build_learn.js --check    build, then run the checker (exit code 1 on any failure)
//   node tools/build_learn.js --urls=FILE   also write the list of page URLs to FILE
// Rules this file keeps: every figure on a page comes from a record in data/*.js, every element that states a fact
// carries data-rec="Record name|Record name", and the checker proves that each number in it occurs in those records.
// Nothing here is typed in from memory. Short hand-written phrases restate fields of the named records; cells marked
// data-v are the field text itself. No packages needed.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'learn'), SITE = 'https://laequee.github.io/western-ghats-3d/';
const ARGS = process.argv.slice(2), CHECK = ARGS.includes('--check'), URLS = (ARGS.find(a => a.startsWith('--urls=')) || '').slice(7);
const DATA_FILES = ['places', 'facts', 'facts_places', 'tourist', 'churam', 'native', 'overlay'];
global.window = {};
for (const f of DATA_FILES) vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'data', f + '.js'), 'utf8'), { filename: f + '.js' });
const P = window.WG_PLACES, F = window.WG_FACTS, C = window.WG_CHURAM, N = window.WG_NATIVE || {}, OL = window.WG_OVERLAY;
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
const exists = rel => fs.existsSync(path.join(ROOT, rel));
const WG_STATES = F['Western Ghats'].states.split(/,\s*/);   // Gujarat, Maharashtra, Goa, Karnataka, Kerala, Tamil Nadu
const inState = (p, st) => (p.s || '').split(/,\s*/).includes(st);
const inWGState = p => WG_STATES.some(st => inState(p, st));
const txt = name => JSON.stringify([byName.get(name), F[name]]);
// A record: a place (with its fact file) or a ghat road.
function rec(name) {
  if (byName.has(name)) { const p = byName.get(name), f = F[name] || {}; return { name, p, f, sources: f.sources || [] }; }
  if (roadByName.has(name)) { const c = roadByName.get(name); return { name, c, sources: c.src || [] }; }
  throw new Error('No record named ' + name);
}
const est = name => !!(F[name] && F[name].est);
const DQ = ' <span class="dq">sources differ</span>';
const dq = (name, shown = '') => est(name) && !/sources differ/.test(shown) ? DQ : '';
const ml = name => { const x = (N[name] || []).find(v => v[1] === 'ml'); return x ? ` <span class="nat" lang="ml">${esc(x[0])}</span>` : ''; };
const placeHref = name => roadByName.has(name) ? (exists('roads/' + slug(name) + '.html') ? '../roads/' + slug(name) + '.html' : '../#' + slug(name))
  : exists('places/' + slug(name) + '.html') ? '../places/' + slug(name) + '.html' : '../#' + slug(name);
const a = (name, label) => `<a href="${placeHref(name)}">${esc(label || name)}</a>`;
const m3d = name => `<a class="m3d" href="../#${slug(name)}" aria-label="${esc(name)} on the 3D map">3D</a>`;
const nameCell = (name, extra = '') => `${a(name)}${ml(name)}${extra} ${m3d(name)}`;
const clause = (s, i = 0) => String(s || '').split(/;\s*/)[i] || '';
const rest = s => { const k = String(s || '').indexOf(';'); return k < 0 ? '' : s.slice(k + 1).trim(); };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- page model ----------
function Page(file, title, desc, h1, crumb) {
  const used = new Map();
  const use = names => { for (const n of [].concat(names)) used.set(n, rec(n)); return [].concat(names).join('|'); };
  const srcCell = names => { const seen = new Set(), out = []; for (const n of [].concat(names)) for (const u of rec(n).sources) if (!seen.has(u)) { seen.add(u); out.push(u); }
    return out.slice(0, 2).map(u => `<a href="${esc(u)}">${esc(host(u))}</a>`).join(', ') + (out.length > 2 ? `, <a href="#src-${slug([].concat(names)[0])}">more</a>` : ''); };
  return { file, title, desc, h1, crumb, used, use,
    // fx: a sentence or list item that states facts from the named records
    fx: (names, html, tag = 'p', cls = '') => `<${tag}${cls ? ` class="${cls}"` : ''} data-rec="${esc(use(names))}">${html}</${tag}>`,
    // table: heads = ['Label', ...]; rows = [{ rec: [...], cells: [html | {h, c, x, v}] }]. A "Sources" column is added.
    table(heads, rows, cls = '') {
      const hs = [...heads, 'Sources'];
      const body = rows.map(r => `<tr data-rec="${esc(use(r.rec))}">` + [...r.cells, { h: srcCell(r.rec), x: 1, c: 'sc' }].map((c, i) => { const o = typeof c === 'string' ? { h: c } : c;
        return `<td${o.c ? ` class="${o.c}"` : ''} data-l="${esc(hs[i])}"${o.x ? ' data-x' : ''}${o.v ? ' data-v' : ''}>${o.h === '' || o.h == null ? '<span class="na" title="Not in the data">–</span>' : o.h}</td>`; }).join('') + '</tr>').join('\n');
      return `<div class="tw"><table class="t ${cls}"><thead><tr>${hs.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>\n<tbody>\n${body}\n</tbody></table></div>`;
    } };
}
const V = s => s ? { h: esc(s), v: 1 } : '';              // a field shown as the data has it
const X = (h, c = '') => ({ h, x: 1, c });                // a cell with no sourced figure in it (rank, links)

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
    const t = String(p.label), tw = t.length * (o.namesize || 6.4) + 3, th = 11; let best = null;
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
const fig = (svg, capt) => `<figure class="loc">${svg}<figcaption>${capt} Outlines and rivers: Natural Earth. Not to be used as a boundary map.</figcaption></figure>`;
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
const heightCell = p => { const f = F[p.n] || {}, e1 = clause(f.elev), base = est(p.n) && p.t !== 'spot' && e1 ? esc(e1) : esc(p.h || e1);
  const other = p.h && f.elev && p.t !== 'spot' && !est(p.n) && num(p.h) !== num(f.elev) ? ` <span class="dq">the fact file gives ${esc(fmt(num(f.elev)))} m</span>` : '';
  return base + other + dq(p.n); };
const MISMATCH = P.filter(p => p.h && p.t !== 'spot' && F[p.n] && F[p.n].elev && num(p.h) !== num(F[p.n].elev)).map(p => `${p.n}: label "${p.h}" vs fact file "${clause(F[p.n].elev)}"${est(p.n) ? ' (marked disputed)' : ' (NOT marked disputed)'}`);

const pages = [];
const LEARN = [];   // [file, link text, one line] for the hub and the "more notes" lists

// ---------- 1. Passes and gaps ----------
{ const pg = Page('passes-of-the-western-ghats.html', 'Passes of the Western Ghats, north to south: list and map',
    `The ${passesWG.length} passes and gaps of the Western Ghats from north to south, with heights and what each connects, plus the ${C.length} ghat roads of Kerala. Map and sources.`,
    'Passes and gaps of the Western Ghats, north to south', 'Passes and gaps');
  LEARN.push([pg.file, 'Passes and gaps, north to south', 'The gaps in the wall, what each connects, and the ghat roads of Kerala.']);
  // What each pass connects: short restatements of the "where" and "economy" fields of the same record.
  const CON = {
    'Thal Ghat': 'Kasara in Thane district with Igatpuri in Nashik district. It carries the Mumbai–Nashik road and the Kalyan–Igatpuri railway.',
    'Bhor Ghat': 'Khopoli with Khandala by road, between Raigad and Pune districts. It carries the Mumbai–Pune Expressway, the old Mumbai–Pune highway and the Mumbai–Chennai railway.',
    'Amba Ghat': 'Ratnagiri on the coast with Kolhapur on the plateau, by the Ratnagiri–Kolhapur highway (NH 204, now NH 166).',
    'Agumbe Ghat': 'The Udupi–Agumbe road climbs it to Agumbe village in Shivamogga district.',
    'Palghat Gap': 'Palakkad district in Kerala with Coimbatore district in Tamil Nadu, between the Nilgiri Hills and the Anaimalai Hills. It carries NH 544 (Salem–Kochi) and the Coimbatore–Palakkad railway.',
    'Shencottah Gap': 'Aryankavu in Kollam district, Kerala, with Sengottai in Tenkasi district, Tamil Nadu. It carries NH 744 and the Kollam–Sengottai railway.' };
  const ELEV = { 'Bhor Ghat': { rec: ['Bhor Ghat', 'Lonavala'], h: 'No height in the data for the pass. Lonavala, the town at its top, stands at 624 m.' } };
  const rows = passesWG.map((p, i) => { const f = F[p.n], sp = ELEV[p.n];
    return { rec: sp ? sp.rec : [p.n], cells: [X(i + 1, 'rk'), { h: nameCell(p.n, p.alt ? ` <span class="aka">also ${esc(p.alt)}</span>` : ''), c: 'nm' }, esc(p.s), `${p.lat.toFixed(2)}° N`,
      sp ? sp.h : { h: esc(f.elev || '') + dq(p.n), v: !est(p.n) }, CON[p.n] || ''] }; });
  const himal = passesOther.map(p => ({ rec: [p.n], cells: [{ h: nameCell(p.n), c: 'nm' }, esc(p.s), { h: esc(F[p.n].elev) + dq(p.n) }, V(F[p.n].highlight)] }));
  const road = roadsNS.map((c, i) => ({ rec: [c.n], cells: [X(i + 1, 'rk'), { h: `${a(c.n)} <span class="nat" lang="ml">${esc(c.ml)}</span> ${m3d(c.n)}`, c: 'nm' }, esc(c.dist.join(' to ')), V(cap(c.con)), `${c.km} km`, `${fmt(c.up)} m`,
    c.topE ? `${fmt(c.topE)} m` : '', c.hp ? String(c.hp) : '', esc(c.road || '')] }));
  const withTop = C.filter(c => c.topE).length, withHp = C.filter(c => c.hp).length, cross = C.filter(c => c.dist.some(x => /\(/.test(x))).length;
  pg.body = `
${pg.fx(['Palghat Gap', 'Shencottah Gap', 'Thal Ghat', 'Bhor Ghat', 'Amba Ghat', 'Agumbe Ghat'], `From north to south, the passes and gaps of the Western Ghats in this data set are ${passesWG.map(p => `<b>${esc(p.n)}</b>`).join(', ').replace(/, ([^,]*)$/, ' and $1')}. The Palghat Gap is the only major gap in the range: a lowland about 30 km wide (sources give 24 to 40 km) and mostly under about 300 m. The Shencottah Gap, far to the south, is narrower. The other four are climbs up the scarp, not breaks in it.`, 'p', 'lead')}
<div class="split">
${fig(svgMap({ box: BOX_WG, title: 'Map of the passes and gaps of the Western Ghats, numbered from north to south', pts: passesWG.map((p, i) => pt(p.n, i + 1, 'pass')), names: STATE_LABELS() }), 'Numbers match the table.')}
<div>
<h2>The passes in order</h2>
${pg.table(['No.', 'Pass or gap', 'State', 'Latitude', 'Height', 'What it connects'], rows)}
${pg.fx(['Palghat Gap'], `The width of the Palghat Gap is one of the figures where sources differ: the data gives about 30 km and notes a range of 24 to 40 km.`, 'p', 'note')}
<p class="note">The order is by the latitude of the point where the map places each label. The list holds the passes this project has researched, not every pass in the range.</p>
</div>
</div>
<h2>Why the Palghat Gap matters</h2>
<ul class="key">
${pg.fx(['Palghat Gap'], `It lies between the Nilgiri Hills to the north and the Anaimalai Hills to the south, with hills above 2,000 m on both sides.`, 'li')}
${pg.fx(['Palghat Gap'], `Road, rail and the monsoon winds all pass through it between Kerala and Tamil Nadu.`, 'li')}
${pg.fx(['Palghat Gap'], `The Bharathappuzha, Kerala's second-longest river, flows west through the gap.`, 'li')}
${pg.fx(['Palghat Gap'], `It follows a Precambrian shear zone, a very old line of weakness in the rocks.`, 'li')}
</ul>
<h2>Ghat roads of Kerala, north to south</h2>
${pg.fx(['Shencottah Gap', 'Aryankavu Pass'], `A ghat road (churam in Malayalam) is a road that climbs the Ghats. The data holds ${calc(C.length)} of them in and around Kerala. The last one in the table, the Aryankavu Pass, is the road through the Shencottah Gap.`)}
${fig(svgMap({ box: BOX_KERALA, title: 'Map of the ghat roads of Kerala, numbered from north to south', roads: C.map(c => c.n), pts: roadsNS.map((c, i) => { const q = c.line[c.line.length - 1]; return { lat: q[1], lon: q[0], label: i + 1 }; }) }), 'Each dot is the top of a road; the line is the climb. Road lines: OpenStreetMap contributors.').replace('class="loc"', 'class="loc solo"')}
${pg.table(['No.', 'Ghat road', 'Districts, foot to top', 'Connects', 'Length', 'Total climb', 'Height of the top', 'Hairpins', 'Road number'], road, 'wide')}
<p class="note">Length is the driving distance of the route drawn on the map. Total climb is worked out from satellite height samples, so it shows the size of a climb, not a surveyed figure. A published height for the top is in the data for ${calc(withTop)} roads and a sourced hairpin count for ${calc(withHp)}; the other cells have a dash because sources disagree or give none. ${calc(cross)} of the roads cross into Tamil Nadu or Karnataka.</p>
<h2>For comparison: Himalayan passes in the same data</h2>
<p>These are not in the Western Ghats. They are here because exam questions often mix them in.</p>
${pg.table(['Pass', 'State or territory', 'Height', 'Known for'], himal)}
`;
  pages.push(pg); }

function STATE_LABELS() {   // layout only: where to print the state names on a map
  return [{ t: 'Gujarat', lat: 21.05, lon: 73.45 }, { t: 'Maharashtra', lat: 19.0, lon: 75.6 }, { t: 'Goa', lat: 15.1, lon: 73.25 }, { t: 'Karnataka', lat: 14.6, lon: 76.3 }, { t: 'Kerala', lat: 9.5, lon: 75.45 }, { t: 'Tamil Nadu', lat: 10.9, lon: 78.3 }];
}

// ---------- 2. Highest peaks ----------
{ const top = peaksWG[0], pg = Page('highest-peaks-western-ghats.html', 'Highest peaks of the Western Ghats and South India: ranked',
    `${top.n}, ${top.h}, is the highest peak of the Western Ghats and of India south of the Himalaya. Ranked table of ${peaksWG.length} peaks with heights, states and sources.`,
    'Highest peaks of the Western Ghats and South India', 'Highest peaks');
  LEARN.push([pg.file, 'Highest peaks, ranked', 'Anamudi and the summits below it, with the highest peak in each state.']);
  const rows = peaksWG.map((p, i) => ({ rec: [p.n], cells: [X(i + 1, 'rk'), { h: nameCell(p.n), c: 'nm' }, { h: heightCell(p), c: 'hc' }, esc(p.s), V(F[p.n].where), V(cap(rest(F[p.n].elev)))] }));
  const state = WG_STATES.map(st => { const best = peaksWG.find(p => inState(p, st));
    return best ? { rec: [best.n], cells: [X(esc(st)), { h: nameCell(best.n), c: 'nm' }, { h: heightCell(best), c: 'hc' }, V(best.note)] } : null; }).filter(Boolean);
  const none = WG_STATES.filter(st => !peaksWG.some(p => inState(p, st)));
  const eg = P.filter(p => p.t === 'peak' && /Eastern Ghats/.test(txt(p.n))).sort((x, y) => hgt(y) - hgt(x));
  const egRows = eg.map(p => ({ rec: [p.n], cells: [{ h: nameCell(p.n), c: 'nm' }, { h: heightCell(p), c: 'hc' }, esc(p.s), V(p.note)] }));
  const second = peaksWG[1], third = peaksWG[2];
  pg.body = `
${pg.fx([top.n, second.n, third.n], `<b>${esc(top.n)}</b> in ${esc(top.s)}, ${esc(top.h)}, is the highest peak of the Western Ghats and the highest in India south of the Himalaya. <b>${esc(second.n)}</b>, ${esc(second.h)}, is the second-highest summit of the Western Ghats, and <b>${esc(third.n)}</b>, ${esc(third.h)}, is the highest point of the Nilgiris.`, 'p', 'lead')}
<div class="split">
${fig(svgMap({ box: BOX_WG, title: 'Map of the highest peaks of the Western Ghats, numbered by rank', pts: peaksWG.map((p, i) => pt(p.n, i + 1, 'peak')), names: STATE_LABELS() }), 'Numbers are the ranks in the table.')}
<div>
<h2>Ranked table</h2>
${pg.table(['Rank', 'Peak', 'Height', 'State', 'Where', 'Standing'], rows)}
<p class="note">The rank is among the ${calc(peaksWG.length)} Western Ghats peaks in this project's data. It is not a list of every summit: other high tops of the Nilgiris, Anaimalai and Palani hills are not in the data, so a rank below the first few may differ from a full survey.</p>
<p class="note">Where a height is marked “sources differ”, the data records that published figures disagree, and the cell shows both.</p>
</div>
</div>
<h2>Highest peak in each state</h2>
<p>For each Western Ghats state, this is the highest peak in the data that lies in that state, with what the data says about it.</p>
${pg.table(['State', 'Highest peak in the data', 'Height', 'What the data says'], state)}
${none.length ? pg.fx(['Western Ghats'], `The data has no peak in ${esc(none.join(' or '))}, so there is no row for ${none.length > 1 ? 'them' : 'it'}.`, 'p', 'note') : ''}
<h2>For comparison: the Eastern Ghats</h2>
${pg.fx(['Arma Konda', 'Mahendragiri'], `The Eastern Ghats are much lower. Their highest peak is a disputed point: Arma Konda in Andhra Pradesh is often given, at about 1,680 m (some sources say 1,690 m), while many textbooks still name Mahendragiri in Odisha, 1,501 m.`)}
${pg.table(['Peak', 'Height', 'State', 'What the data says'], egRows)}
`;
  pages.push(pg); }

// ---------- 3. Rivers ----------
{ const pg = Page('rivers-of-the-western-ghats.html', 'Rivers of the Western Ghats: east-flowing and west-flowing',
    'Which rivers rise in the Western Ghats and which way they flow: the Godavari, Krishna and Kaveri east to the Bay of Bengal, short rivers west to the Arabian Sea.',
    'Rivers rising in the Western Ghats: east-flowing versus west-flowing', 'Rivers');
  LEARN.push([pg.file, 'Rivers: east-flowing and west-flowing', 'Where the Godavari, Krishna and Kaveri begin, and why the west-flowing rivers are short.']);
  const row = p => ({ rec: [p.n], cells: [{ h: nameCell(p.n, p.alt ? ` <span class="aka">also ${esc(p.alt)}</span>` : ''), c: 'nm' }, { h: esc(F[p.n].length) + dq(p.n, F[p.n].length), v: !est(p.n) }, V(F[p.n].source), V(F[p.n].mouth), V(F[p.n].states)] });
  const east = riversWG.filter(p => toSea(p) === 'east'), west = riversWG.filter(p => toSea(p) === 'west');
  const notWG = rivers.filter(p => !riversWG.includes(p) && toSea(p) === 'west' && /Gulf of Khambhat/.test(F[p.n].mouth));
  // Smaller rivers that other records trace to the Ghats. Each row quotes one field of one record; the direction is filled in only where a record states it.
  const MORE = [
    ['Sharavati', 'Jog Falls', 'rivers', 'West', ['Jog Falls']],
    ['Periyar', 'Idukki Dam', 'rivers', 'West', ['Idukki Dam', 'Western Ghats']],
    ['Bharathappuzha', 'Palghat Gap', 'rivers', 'West', ['Palghat Gap']],
    ['Chalakudy', 'Athirappilly Falls', 'rivers', '', ['Athirappilly Falls']],
    ['Ulhas, Savitri, Vashishti, Terekhol', 'Konkan', 'rivers', 'West', ['Konkan']],
    ['Karamana, Neyyar and Thamirabarani', 'Agasthyamalai', 'rivers', 'Karamana and Neyyar west; Thamirabarani east', ['Agasthyamalai']],
    ['Koyna, Venna, Gayatri', 'Mahabaleshwar', 'rivers', 'East, as tributaries of the Krishna', ['Mahabaleshwar']],
    ['Tungabhadra', 'Tungabhadra Dam', 'rivers', 'East, as a tributary of the Krishna', ['Tungabhadra Dam']],
    ['Tunga, Bhadra, Netravathi', 'Kudremukh', 'rivers', '', ['Kudremukh']],
    ['Kumaradhara', 'Kumara Parvatha', 'rivers', '', ['Kumara Parvatha']],
    ['Moyar and Bhavani', 'Nilgiris', 'rivers', 'East, feeding the Kaveri', ['Nilgiris']],
    ['Muthirapuzha, Nallathanni, Kundala', 'Munnar', 'rivers', '', ['Munnar']],
    ['Periyar, Mullayar, Pamba', 'Cardamom Hills', 'rivers', '', ['Cardamom Hills']] ];
  const more = MORE.map(([r, name, k, dir, recs]) => ({ rec: recs, cells: [{ h: esc(r), c: 'nm' }, V(F[name][k]), dir ? esc(dir) : '<span class="na">not stated in the data</span>', X(`${a(name)} ${m3d(name)}`)] }));
  const mapPts = [...riversWG, ...notWG].map(p => pt(p.n, p.n));
  pg.body = `
${pg.fx(['Western Ghats', 'Bay of Bengal', 'Godavari', 'Krishna', 'Kaveri'], `The big rivers that rise in the Western Ghats, the <b>Godavari, Krishna and Kaveri</b>, flow east across the Deccan to the Bay of Bengal, because the plateau tilts east, away from the Ghats. The rivers that flow west from the Ghats to the Arabian Sea, such as the <b>Sharavati, Mandovi and Periyar</b>, are short.`, 'p', 'lead')}
${pg.fx(['Narmada', 'Tapi'], `The two long west-flowing rivers of the peninsula, the Narmada (about 1,312 km) and the Tapi (about 724 km), do not rise in the Western Ghats. The Narmada starts at Amarkantak and the Tapi at Multai on the Satpura plateau, both in Madhya Pradesh.`)}
<div class="split">
${fig(svgMap({ box: BOX_PEN, title: 'Map of the main rivers that rise in the Western Ghats, with the Narmada and Tapi', rivers: ['Godavari', 'Krishna', 'Kaveri', 'Bhima', 'Tungabhadra', 'Narmada', 'Tapi'], pts: mapPts, namesize: 5.6 }), 'Each dot is one point on the river\'s course, where the map prints its name. It is not the source or the mouth.')}
<div>
<h2>East-flowing rivers that rise in the Western Ghats</h2>
${pg.table(['River', 'Length', 'Source', 'Mouth', 'States'], east.map(row))}
<h2>West-flowing rivers from the Western Ghats</h2>
<p>The data has a full record for one of them.</p>
${pg.table(['River', 'Length', 'Source', 'Mouth', 'States'], west.map(row))}
</div>
</div>
<h2>More rivers the data traces to the Ghats</h2>
<p>These rivers have no record of their own. Each row shows what another record says, in the data's own words, and a direction only where a record states one.</p>
${pg.table(['River or rivers', 'What the data says', 'Direction', 'Record'], more)}
${pg.fx(['Malabar Coast'], `Kerala alone has 44 rivers, mostly short and west-flowing.`, 'p', 'note')}
<h2>West-flowing, but not from the Western Ghats</h2>
${pg.table(['River', 'Length', 'Source', 'Mouth', 'States'], notWG.map(row))}
${pg.fx(['Satpura Range'], `The Satpura Range stands between these two rivers, with the Narmada to its north and the Tapi to its south.`, 'p', 'note')}
<h2>East versus west in short</h2>
<ul class="key">
${pg.fx(['Godavari'], `The Godavari, about 1,465 km, is the longest river of peninsular India. It rises at Trimbakeshwar in Nashik district, Maharashtra.`, 'li')}
${pg.fx(['Krishna'], `The Krishna, about 1,400 km, rises near Mahabaleshwar at about 1,300 m.`, 'li')}
${pg.fx(['Kaveri'], `The Kaveri, about 800 km, rises at Talakaveri in Kodagu district, Karnataka, at 1,341 m.`, 'li')}
${pg.fx(['Mandovi'], `The Mandovi rises in the Western Ghats in Belagavi district, Karnataka, and reaches the Arabian Sea at Panaji in Goa. Its length is given as about 77–81 km; sources differ.`, 'li')}
${pg.fx(['Sahyadri'], `In the Sahyadri, the Godavari begins at Trimbakeshwar, the Krishna at Mahabaleshwar and the Bhima at Bhimashankar.`, 'li')}
</ul>
`;
  pages.push(pg); }

// ---------- 4. State by state ----------
{ const pg = Page('western-ghats-states.html', 'Western Ghats state by state: peaks, passes, hill stations',
    `What the Western Ghats hold in each of ${WG_STATES.length} states, from Gujarat to Tamil Nadu: ranges, highest peaks, passes, hill stations, rivers and ghat roads, with a map.`,
    'The Western Ghats state by state', 'State by state');
  LEARN.push([pg.file, 'The Western Ghats state by state', 'Which ranges, peaks, passes, hill stations and ghat roads lie in each of the six states.']);
  // Which states a range or coast belongs to: read from the "states" or "where" field of its own record (the checker confirms the state is named there).
  const RANGES = { Sahyadri: ['Maharashtra'], Nilgiris: ['Tamil Nadu', 'Kerala', 'Karnataka'], 'Cardamom Hills': ['Kerala', 'Tamil Nadu'] };
  const COASTS = { Konkan: ['Maharashtra', 'Goa', 'Karnataka'], 'Malabar Coast': ['Kerala'] };
  const FALLS = P.filter(p => p.t === 'falls' && /Arabian Sea|Anaimalai/.test(txt(p.n)));   // falls on rivers the data sends west or traces to the Anaimalai
  const list = (ps, h) => ps.map(p => `${a(p.n)}${h && hgt(p) ? ` (${esc(p.t === 'spot' ? p.h : clause(F[p.n].elev) && !p.h ? clause(F[p.n].elev) : p.h || '')}${dq(p.n)})` : ''}`).join(', ');
  const hillH = p => p.t === 'spot' ? p.h : clause(F[p.n].elev);
  const blocks = WG_STATES.map(st => {
    const rows = [], add = (label, names, html) => { if (names.length) rows.push({ rec: names, cells: [X(label, 'nm'), html] }); };
    const rg = Object.keys(RANGES).filter(r => RANGES[r].includes(st)), co = Object.keys(COASTS).filter(r => COASTS[r].includes(st));
    const pk = peaksWG.filter(p => inState(p, st)), ps = passesWG.filter(p => inState(p, st)), hs = hillsWG.filter(p => inState(p, st)).sort((x, y) => (hgt(y) || 0) - (hgt(x) || 0));
    const rv = riversWG.filter(p => F[p.n].source.includes(st)), fl = FALLS.filter(p => inState(p, st));
    const rd = st === 'Kerala' ? roadsNS : roadsNS.filter(c => c.dist.some(x => x.includes('(' + st + ')')));
    add('Ranges', rg, rg.map(r => a(r)).join(', '));
    add('Coast below the Ghats', co, co.map(r => a(r)).join(', '));
    add('Peaks', pk.map(p => p.n), pk.map(p => `${a(p.n)} (${heightCell(p)})`).join(', '));
    add('Passes and gaps', ps.map(p => p.n), ps.map(p => a(p.n)).join(', '));
    add('Hill stations', hs.map(p => p.n), hs.map(p => `${a(p.n)}${hillH(p) ? ` (${esc(hillH(p))}${dq(p.n)})` : ''}`).join(', '));
    add('Rivers that rise here', rv.map(p => p.n), rv.map(p => `${a(p.n)} (${esc(F[p.n].source)})`).join('; '));
    add('Waterfalls', fl.map(p => p.n), fl.map(p => a(p.n)).join(', '));
    add(st === 'Kerala' ? 'Ghat roads' : 'Ghat roads that cross into it from Kerala', rd.map(c => c.n), rd.map(c => a(c.n)).join(', '));
    return { st, rows, pk, ps, hs };
  });
  const sum = blocks.filter(b => b.pk.length || b.ps.length || b.hs.length).map(b => ({ rec: [...b.pk.slice(0, 1), ...b.ps, ...b.hs.slice(0, 1)].map(p => p.n), cells: [X(`<a href="#${slug(b.st)}">${esc(b.st)}</a>`, 'nm'),
    b.pk[0] ? `${a(b.pk[0].n)}, ${heightCell(b.pk[0])}` : '', b.ps.length ? b.ps.map(p => a(p.n)).join(', ') : '', b.hs[0] && hgt(b.hs[0]) ? `${a(b.hs[0].n)}, ${esc(hillH(b.hs[0]))}${dq(b.hs[0].n)}` : ''] }));
  const pts = [...blocks.flatMap(b => b.pk.slice(0, 1)).map(p => pt(p.n, p.n, 'peak')), ...passesWG.map(p => pt(p.n, null, 'pass'))];
  pg.body = `
${pg.fx(['Western Ghats', 'Anamudi', 'Kalsubai', 'Mullayanagiri'], `The Western Ghats run through six states: <b>${esc(F['Western Ghats'].states)}</b>. The highest ground is in the south: Anamudi in Kerala, 2,695 m. Karnataka's highest peak is Mullayanagiri and Maharashtra's is Kalsubai, 1,646 m.`, 'p', 'lead')}
<div class="split">
${fig(svgMap({ box: [72.2, 7.8, 79.3, 22.3], title: 'Map of the Western Ghats states with the highest peak of each and the passes', pts, names: STATE_LABELS(), namesize: 5.6 }), 'Triangles: the highest peak in the data for each state. Diamonds: passes and gaps.')}
<div>
<h2>Summary</h2>
${pg.table(['State', 'Highest peak in the data', 'Passes and gaps', 'Highest hill station in the data'], sum)}
<p class="note">“In the data” matters: the tables hold the places this project has researched, not a full gazetteer. A place on a state border is listed under both states.</p>
</div>
</div>
${blocks.map(b => `<h2 id="${slug(b.st)}">${esc(b.st)}</h2>\n` + (b.rows.length ? pg.table(['What', 'In the data'], b.rows, 'kv')
    : pg.fx(['Western Ghats', 'Sahyadri'], `The data lists ${esc(b.st)} among the states of the Western Ghats, but it has no named peak, pass, hill station or ghat road there. The Sahyadri record starts the northern Ghats at the Tapi valley.`))).join('\n')}
`;
  pages.push(pg); }

// ---------- 5. Plateaus ----------
{ const pg = Page('plateaus-of-india-deccan.html', 'Plateaus of India and the divisions of the Deccan Plateau',
    'The Deccan Plateau and its three parts, the Maharashtra, Mysore and Telangana plateaus, set beside Malwa, Bundelkhand, Chota Nagpur and Meghalaya.',
    'Plateaus of India and how the Deccan is divided', 'Plateaus and the Deccan');
  LEARN.push([pg.file, 'Plateaus of India and the Deccan', 'The Deccan, its three parts, and the other plateaus of the peninsula side by side.']);
  const PARTS = ['Maharashtra Plateau', 'Mysore Plateau', 'Telangana Plateau'], OTHER = ['Malwa Plateau', 'Bundelkhand', 'Baghelkhand', 'Chota Nagpur Plateau', 'Meghalaya Plateau'];
  const all = ['Deccan Plateau', ...PARTS, ...OTHER];
  const row = (nm, i) => { const f = F[nm]; return { rec: [nm], cells: [X(all.indexOf(nm) + 1, 'rk'), { h: nameCell(nm), c: 'nm' }, V(f.elev), f.area ? { h: esc(f.area) + dq(nm), v: !est(nm) } : '', V(f.states), V(f.rivers), V(f.rock), V(f.soil)] }; };
  pg.body = `
${pg.fx(['Deccan Plateau', 'Maharashtra Plateau', 'Mysore Plateau', 'Telangana Plateau'], `The <b>Deccan Plateau</b> is India's largest plateau: the tableland of the peninsula between the Western and Eastern Ghats, south of the Satpura and Vindhya, mostly 300–900 m high. This site treats three named plateaus as parts of it: the <b>Maharashtra Plateau</b> in the northwest, the <b>Mysore Plateau</b> in southern Karnataka and the <b>Telangana Plateau</b> in the northeast.`, 'p', 'lead')}
${pg.fx(['Mysore Plateau', 'Deccan Plateau'], `The Mysore Plateau is not a separate plateau beside the Deccan. It is a smaller, higher sub-region inside it, mostly 600 to 900 m, where Bengaluru and Mysuru stand. It is also called the Karnataka or South Karnataka Plateau.`)}
<div class="split">
${fig(svgMap({ box: BOX_INDIA, title: 'Map of the plateaus of India, numbered as in the tables', pts: all.map((nm, i) => pt(nm, i + 1)) }), 'Each dot is a hand-picked point near the middle of the plateau, not its outline.')}
<div>
<h2>The Deccan and its parts</h2>
${pg.table(['No.', 'Plateau', 'Height', 'Area', 'States', 'Rivers', 'Rocks', 'Soils'], ['Deccan Plateau', ...PARTS].map(row), 'wide')}
<ul class="key">
${pg.fx(['Maharashtra Plateau'], `<b>Maharashtra Plateau:</b> the northwestern Deccan, built of flat-lying Deccan Traps lava, with black cotton soil.`, 'li')}
${pg.fx(['Mysore Plateau'], `<b>Mysore Plateau:</b> very old gneiss and granite with red soils, drained mainly by the Kaveri and its tributaries.`, 'li')}
${pg.fx(['Telangana Plateau'], `<b>Telangana Plateau:</b> the lower, rolling northeastern Deccan, mostly 300–600 m, drained by the Godavari and Krishna.`, 'li')}
</ul>
</div>
</div>
<h2>What stands at the edges of the Deccan</h2>
<ul class="key">
${pg.fx(['Western Ghats'], `West: the ${a('Western Ghats')}, mostly 900–1,500 m.`, 'li')}
${pg.fx(['Eastern Ghats'], `East: the ${a('Eastern Ghats')}, mostly 450–900 m, cut through by the Mahanadi, Godavari, Krishna and Kaveri.`, 'li')}
${pg.fx(['Satpura Range', 'Deccan Plateau'], `North: the ${a('Satpura Range')}, mostly 500–1,000 m.`, 'li')}
${pg.fx(['Nilgiris'], `South: the ${a('Nilgiris')}, where the Western and Eastern Ghats meet and close the south end of the Deccan.`, 'li')}
${pg.fx(['Bay of Bengal'], `Most of the Deccan drains to the Bay of Bengal because the plateau tilts east.`, 'li')}
</ul>
<h2>Other plateaus and uplands of India</h2>
${pg.table(['No.', 'Plateau', 'Height', 'Area', 'States', 'Rivers', 'Rocks', 'Soils'], OTHER.map(row), 'wide')}
${pg.fx(['Malwa Plateau', 'Meghalaya Plateau', 'Deccan Plateau'], `The Malwa Plateau lies north of the Narmada and is built of the same Deccan Traps lava as Maharashtra. The Meghalaya Plateau is a detached block of the old peninsular plateau, cut off by the Garo–Rajmahal gap.`)}
<p class="note">Areas marked “sources differ” depend on where a boundary is drawn. </p>
`;
  pages.push(pg); }

// ---------- 6. Hill stations ----------
{ const ranked = hillsWG.filter(p => hgt(p)).sort((x, y) => hgt(y) - hgt(x)), noH = hillsWG.filter(p => !hgt(p));
  const top = ranked[0], pg = Page('hill-stations-western-ghats.html', 'Hill stations of the Western Ghats with heights: ranked list',
    `${ranked.length} hill stations of the Western Ghats ranked by height, from ${top.n} down, with state, district and sources, and Eastern Ghats stations for comparison.`,
    'Hill stations of the Western Ghats with heights', 'Hill stations');
  LEARN.push([pg.file, 'Hill stations with heights', 'Ooty to Lonavala in order of height, state by state.']);
  const hh = p => p.t === 'spot' ? esc(p.h) + dq(p.n) : esc(clause(F[p.n].elev)) + dq(p.n);
  const row = (p, i) => ({ rec: [p.n], cells: [...(i == null ? [] : [X(i + 1, 'rk')]), { h: nameCell(p.n), c: 'nm' }, { h: hh(p), c: 'hc' }, esc(p.s), V(F[p.n].where)] });
  const others = hillsOther.filter(p => hgt(p)).sort((x, y) => hgt(y) - hgt(x));
  const sec = ranked[1];
  pg.body = `
${pg.fx([top.n, sec.n, 'Munnar', 'Mahabaleshwar'], `<b>${esc(top.n)}</b> in the Nilgiris of Tamil Nadu, at ${esc(clause(F[top.n].elev))}, is the highest hill station of the Western Ghats in this data, followed by <b>${esc(sec.n)}</b> at ${esc(clause(F[sec.n].elev))}. Munnar, Kerala's best-known hill station, is at 1,532 m, and Mahabaleshwar in Maharashtra is at 1,353 m.`, 'p', 'lead')}
<div class="split">
${fig(svgMap({ box: BOX_WG, title: 'Map of the hill stations of the Western Ghats, numbered by height', pts: ranked.map((p, i) => pt(p.n, i + 1)), names: STATE_LABELS() }), 'Numbers are the ranks in the table.')}
<div>
<h2>Ranked by height</h2>
${pg.table(['Rank', 'Hill station', 'Height', 'State', 'Where'], ranked.map(row))}
<p class="note">Heights are the published figures for the town or hilltop, as the sources give them. “Sources differ” means the data records a disagreement between sources on a figure for that place. The rank is among the ${calc(ranked.length)} stations in this project's data.</p>
</div>
</div>
${noH.length ? `<h2>In the data without a height</h2>
<ul class="key">
${noH.map(p => pg.fx([p.n], `${nameCell(p.n)}, ${esc(p.s)}: ${esc(F[p.n].where)}`, 'li')).join('\n')}
</ul>` : ''}
<h2>For comparison: hill stations off the Western Ghats</h2>
<p>These lie in the same southern states, but their own records place them in the Eastern Ghats or on the plateau.</p>
${pg.table(['Hill station', 'Height', 'State', 'Where'], others.map(p => row(p, null)))}
`;
  pages.push(pg); }

// ---------- 7. Waterfalls and dams ----------
{ const falls = P.filter(p => p.t === 'falls'), dams = P.filter(p => p.t === 'dam');
  const spots = P.filter(p => p.t === 'spot' && p.cat === 'waterfall' && inWGState(p) && /^drop/.test(p.h || '')).sort((x, y) => num(y.h) - num(x.h));
  const pg = Page('waterfalls-dams-western-ghats.html', 'Waterfalls and dams of the Western Ghats: heights and rivers',
    `${falls.length} waterfalls and ${dams.length} big dams on rivers that rise in the Western Ghats, from Jog Falls to the Idukki Dam: height, river, state and source for each.`,
    'Waterfalls and dams on the rivers of the Western Ghats', 'Waterfalls and dams');
  LEARN.push([pg.file, 'Waterfalls and dams', 'Jog, Dudhsagar and the big dams, each with its river and height.']);
  const fRow = (p, i) => ({ rec: [p.n], cells: [X(i + 1, 'rk'), { h: nameCell(p.n), c: 'nm' }, { h: esc(F[p.n].elev) + dq(p.n), v: !est(p.n) }, V(F[p.n].rivers), esc(p.s), V(F[p.n].where)] });
  const dRow = (p, i) => ({ rec: [p.n], cells: [X(falls.length + i + 1, 'rk'), { h: nameCell(p.n), c: 'nm' }, { h: esc(F[p.n].elev) + dq(p.n), v: !est(p.n) }, V(F[p.n].rivers), V(F[p.n].area), esc(p.s)] });
  const sRow = p => ({ rec: [p.n], cells: [{ h: nameCell(p.n), c: 'nm' }, { h: esc(p.h.replace(/^drop /, '')) + dq(p.n), c: 'hc' }, esc(p.s), V(F[p.n].where)] });
  pg.body = `
${pg.fx(['Jog Falls', 'Dudhsagar Falls', 'Idukki Dam'], `<b>Dudhsagar Falls</b> on the Goa–Karnataka border, about 310 m in four tiers on the Mandovi (sources differ; one gives 320 m), and <b>Jog Falls</b> in Karnataka, where the Sharavati drops about 253 m, are the tallest waterfalls in this data. The tallest dam in the tables is the <b>Idukki Dam</b> on the Periyar in Kerala, an arch dam 168.91 m high.`, 'p', 'lead')}
${pg.fx(['Kaveri', 'Krishna', 'Western Ghats'], `The falls and dams below are on rivers that rise in the Western Ghats, or on their tributaries. Many lie far out on the plateau, because the Kaveri and the Krishna cross the whole peninsula before they reach the sea.`)}
<div class="split">
${fig(svgMap({ box: [72.2, 7.8, 81.2, 19.2], title: 'Map of the waterfalls and dams in the tables, numbered', rivers: ['Krishna', 'Kaveri', 'Bhima', 'Tungabhadra', 'Godavari'], pts: [...falls.map((p, i) => pt(p.n, i + 1)), ...dams.map((p, i) => pt(p.n, falls.length + i + 1, 'dam'))] }), 'Circles are waterfalls, squares are dams. Numbers match the tables.')}
<div>
<h2>Waterfalls</h2>
${pg.table(['No.', 'Waterfall', 'Height or drop', 'River', 'State', 'Where'], falls.map(fRow))}
${pg.fx(['Jog Falls', 'Linganamakki'], `Jog Falls now runs full mainly when the spillway of the Linganamakki dam, 9 km upstream, is opened.`, 'p', 'note')}
</div>
</div>
<h2>Dams and reservoirs</h2>
${pg.table(['No.', 'Dam', 'Dam wall', 'River', 'Reservoir', 'State'], dams.map(dRow), 'wide')}
<p class="note">For a dam the height is the height of the wall, not a height above sea level. A waterfall's figure is its drop unless the cell says otherwise.</p>
${spots.length ? `<h2>More waterfalls in the Western Ghats states</h2>
<p>These come from the project's tourist-place data. Only falls with a drop figure in the data are listed, tallest first.</p>
${pg.table(['Waterfall', 'Drop', 'State', 'Where'], spots.map(sRow))}` : ''}
`;
  pages.push(pg); }

// ---------- 8. At a glance ----------
{ const f = F['Western Ghats'], wg = byName.get('Western Ghats');
  const pg = Page('western-ghats-at-a-glance.html', 'Western Ghats at a glance: quick facts for revision',
    'Quick facts on the Western Ghats: length, states, highest peak, rocks and age, the UNESCO listing, the Palghat Gap and the main rivers. Every figure has a source.',
    'Western Ghats at a glance', 'At a glance');
  LEARN.unshift([pg.file, 'Western Ghats at a glance', 'Length, states, highest peak, rocks and age, UNESCO, the Palghat Gap: the quick facts.']);
  const rows = [
    [['Western Ghats'], 'Length', 'About 1,600 km, from Gujarat to the southern tip of India'],
    [['Western Ghats'], 'States', V(f.states)],
    [['Western Ghats'], 'Area', { h: esc(cap(f.area)) + DQ }],
    [['Western Ghats'], 'Usual height', 'Mostly 900–1,500 m'],
    [['Anamudi'], 'Highest peak', `${a('Anamudi')}, 2,695 m, in Kerala: the highest peak in India south of the Himalaya`],
    [['Meesapulimala'], 'Second-highest peak', `${a('Meesapulimala')}, ${esc(clause(F.Meesapulimala.elev))}${dq('Meesapulimala')}`],
    [['Sahyadri'], 'Name of the northern Ghats', `${a('Sahyadri')}; highest point Kalsubai, 1,646 m, the highest peak in Maharashtra`],
    [['Western Ghats'], 'Rocks', V(f.rock)],
    [['Sahyadri'], 'Age of the northern rocks', 'Flat-lying Deccan Traps basalt flows, about 66 million years old'],
    [['Palghat Gap'], 'Main gap', `${a('Palghat Gap')}: about 30 km wide (sources give 24 to 40 km), mostly under about 300 m, between the Nilgiri Hills and the Anaimalai Hills${DQ}`],
    [['Shencottah Gap'], 'Second gap', `${a('Shencottah Gap')}, in the far south, under about 300 m`],
    [['Nilgiris'], 'Where the two Ghats meet', `The ${a('Nilgiris')}; highest point Doddabetta, 2,637 m`],
    [['Western Ghats'], 'UNESCO', 'A World Heritage Site since 2012. The listing covers 39 sites in seven sub-clusters across Kerala, Karnataka, Tamil Nadu and Maharashtra'],
    [['Western Ghats'], 'Threatened species', 'At least 325 globally threatened species'],
    [['Western Ghats'], 'Plants', 'Between 4,000 and 5,000 species of flowering plants, many found nowhere else'],
    [['Western Ghats'], 'Rivers', V(f.rivers)],
    [['Western Ghats'], 'Climate', V(f.climate)],
    [['Western Ghats'], 'Soils', V(f.soil)],
    [['Western Ghats'], 'Wildlife', V(f.wildlife)],
    [['Nilgiris'], 'Biosphere reserve', 'The Nilgiri Biosphere Reserve, India\'s first, set up in 1986'],
    [['Konkan', 'Malabar Coast'], 'Coast below the Ghats', `The ${a('Konkan')} in the north; the ${a('Malabar Coast')} in Kerala`],
  ].map(([r, k, v]) => ({ rec: r, cells: [X(k, 'nm'), v] }));
  const names = ['Western Ghats', 'Sahyadri', 'Nilgiris', 'Cardamom Hills'].map(n => pt(n, n)).concat([pt('Anamudi', 'Anamudi', 'peak'), pt('Kalsubai', 'Kalsubai', 'peak'), pt('Palghat Gap', 'Palghat Gap', 'pass'), pt('Shencottah Gap', 'Shencottah Gap', 'pass')]);
  pg.body = `
${pg.fx(['Western Ghats', 'Anamudi', 'Palghat Gap'], `The <b>Western Ghats</b> run about 1,600 km down the west side of India, from Gujarat to the southern tip, through six states. They are a UNESCO World Heritage Site since 2012. The highest peak is <b>Anamudi</b>, 2,695 m, in Kerala, and the only major break in the range is the <b>Palghat Gap</b>.`, 'p', 'lead')}
<div class="split">
${fig(svgMap({ box: BOX_WG, title: 'Locator map of the Western Ghats with the Sahyadri, Nilgiris, Anamudi and the Palghat Gap', pts: names, namesize: 5.6 }), 'Range names sit at a hand-picked point near the middle of each range.')}
<div>
<h2>Quick facts</h2>
${pg.table(['Fact', 'What the data gives'], rows, 'kv')}
</div>
</div>
<h2>How the range is built</h2>
<ul class="key">
${pg.fx(['Western Ghats', 'Sahyadri'], `North of about 16° N the Ghats are Deccan Traps basalt, lava flows about 66 million years old. To the south the rocks are much older gneiss, granite and charnockite.`, 'li')}
${pg.fx(['Sahyadri'], `The basalt of the Sahyadri lies in flat layers, often capped with laterite on the summits.`, 'li')}
${pg.fx(['Anamudi'], `Anamudi is a fault-block mountain of granite, raised by faulting.`, 'li')}
${pg.fx(['Arabian Sea'], `The southwest monsoon arrives from the Arabian Sea. The Ghats force its moist air upward, so the windward slopes get some of the heaviest rain in India.`, 'li')}
${pg.fx(['Sahyadri', 'Agumbe Ghat'], `Mahabaleshwar gets over 5,000 mm of rain a year, and Agumbe about 7,620 mm.`, 'li')}
</ul>
`;
  pages.push(pg); }

// ---------- hub ----------
{ const pg = Page('index.html', 'Western Ghats study notes: peaks, passes, rivers, states',
    'Revision notes on the Western Ghats for school, UPSC and Kerala PSC: ranked tables of peaks, passes, rivers, hill stations and plateaus, each row with its source.',
    'Learn the Western Ghats', null);
  const regs = ['Western Ghats', 'Deccan Plateau', 'Eastern Ghats', 'Satpura Range', 'Nilgiris'].map(n => pt(n, n));
  pg.body = `
${pg.fx(['Western Ghats', 'Anamudi'], `Short revision notes on the Western Ghats and the Deccan, for school geography, UPSC and Kerala PSC. The Western Ghats run about 1,600 km through six states; their highest peak is Anamudi, 2,695 m. Each page below answers one question first, then gives the tables, a map and the sources.`, 'p', 'lead')}
<div class="split">
${fig(svgMap({ box: BOX_INDIA, title: 'Locator map of India showing the Western Ghats, the Deccan Plateau and the Eastern Ghats', pts: regs, namesize: 5.6 }), 'Each name sits at a hand-picked point near the middle of the landform.')}
<div>
<h2>The notes</h2>
<ul class="cards">
${LEARN.map(([f, t, d]) => `<li><a href="${f}">${esc(t)}</a><span>${esc(d)}</span></li>`).join('\n')}
</ul>
<h2>How these notes are made</h2>
<ul>
<li>Every figure comes from the data behind the <a href="../">3D map</a>, and every table row links to the pages it was read from.</li>
<li>Where sources disagree on a figure, the row says “sources differ” and shows the range.</li>
<li>The tables hold the places this project has researched. They are not a complete gazetteer.</li>
<li>Each page prints cleanly on A4 paper as revision notes.</li>
</ul>
<p>See also the <a href="../places/">place pages</a>, the <a href="../roads/">ghat roads of Kerala</a> and the <a href="../data.html">open data</a>.</p>
</div>
</div>
`;
  pg.hub = true; pages.unshift(pg); }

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
figure.loc.solo{position:static;max-width:340px;margin:0 0 14px}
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
.sources{font-size:7pt;color:#000;columns:2;column-gap:10mm;padding-left:6mm}.sources a::after{content:""}.ponly{display:block;font-size:8pt;color:#333;margin:0 0 6pt}
svg .lb{font-size:11px}ul.cards a{font-size:12pt}ul.cards li{padding:4pt 0}}
`;
function render(pg) {
  const url = SITE + 'learn/' + (pg.hub ? '' : pg.file), img = SITE + 'docs/share.jpg';
  const crumbs = [['Western Ghats 3D Map', SITE], ['Learn', SITE + 'learn/'], ...(pg.hub ? [] : [[pg.crumb, url]])];
  const org = { '@type': 'Organization', name: 'Western Ghats 3D Map', url: SITE };
  const tableRows = [...pg.body.matchAll(/<tr data-rec="[^"]*"><td[^>]*>[^<]*<\/td><td class="nm"[^>]*><a href="([^"]+)">([^<]+)<\/a>/g)];
  const ld = [pg.hub
    ? { '@context': 'https://schema.org', '@type': 'ItemList', name: pg.h1, description: pg.desc, url, numberOfItems: LEARN.length, itemListElement: LEARN.map(([f, t], i) => ({ '@type': 'ListItem', position: i + 1, name: t, url: SITE + 'learn/' + f })) }
    : { '@context': 'https://schema.org', '@type': 'Article', headline: pg.h1, description: pg.desc, url, mainEntityOfPage: url, inLanguage: 'en', image: img, datePublished: PUBLISHED, dateModified: MODIFIED, author: org, publisher: org,
      isAccessibleForFree: true, about: { '@type': 'Place', name: 'Western Ghats' }, citation: [...new Set([...pg.used.values()].flatMap(r => r.sources))] },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) }];
  if (!pg.hub && pg.list) ld.splice(1, 0, pg.list);
  const srcs = [...pg.used.values()].filter(r => r.sources.length).sort((x, y) => x.name.localeCompare(y.name));
  const others = LEARN.filter(([f]) => f !== pg.file);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(pg.title)}</title>
<meta name="description" content="${esc(pg.desc)}">
<meta name="robots" content="max-image-preview:large">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 16%22%3E%3Cpath d=%22M0 14 5 5l3 4 2-3 6 8z%22 fill=%22%23e2552d%22/%3E%3C/svg%3E">
<link rel="canonical" href="${url}">
<meta property="og:type" content="${pg.hub ? 'website' : 'article'}"><meta property="og:site_name" content="Western Ghats 3D"><meta property="og:title" content="${esc(pg.title)}"><meta property="og:description" content="${esc(pg.desc)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${img}">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400..600&amp;family=Hanken+Grotesk:wght@400..700&amp;display=swap" rel="stylesheet">
<link rel="stylesheet" href="style.css">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body>
<nav><a href="../">Western Ghats 3D Map</a> <span>/</span> ${pg.hub ? 'Learn' : '<a href="./">Learn</a>'}</nav>
<main>
<h1>${esc(pg.h1)}</h1>
<p class="ponly">Revision notes from the Western Ghats 3D Map: ${url.replace('https://', '')}</p>
${pg.body.trim()}
<p><a class="go" href="../">Open the 3D map</a><button class="pr" type="button" onclick="window.print()">Print these notes</button></p>
${/class="na" title/.test(pg.body) ? '<p class="note">A dash in a table means the data has no figure for that cell.</p>' : ''}
${pg.hub ? '' : `<h2 class="moreh">More notes</h2>
<ul class="more">
${others.map(([f, t]) => `<li><a href="${f}">${esc(t)}</a></li>`).join('\n')}
<li><a href="./">All notes</a></li>
</ul>`}
<h2 id="sources">Sources</h2>
<p class="note">Each line names a record in the map's data and the pages its facts were read from. Short field texts are shown as the project's fact files have them. Figures were read in ${PUBLISHED.slice(0, 4)}; links are not re-checked.</p>
<ol class="sources">
${srcs.map(r => `<li id="src-${slug(r.name)}"><b>${esc(r.name)}:</b> ${r.sources.map(u => `<a href="${esc(u)}">${esc(host(u))}</a>`).join(', ')}</li>`).join('\n')}
</ol>
</main>
<footer><p>Part of the <a href="../">Western Ghats 3D Map</a>, a free, open-source terrain map of the Western Ghats, the Deccan and India. <a href="../data.html">Open data</a>. <a href="https://github.com/Laequee/western-ghats-3d">Source on GitHub</a>.</p></footer>
</body>
</html>
`;
}
// ItemList for the ranked pages
for (const pg of pages) { const key = { 'highest-peaks-western-ghats.html': peaksWG, 'passes-of-the-western-ghats.html': passesWG, 'hill-stations-western-ghats.html': hillsWG.filter(p => hgt(p)).sort((x, y) => hgt(y) - hgt(x)) }[pg.file];
  if (key) pg.list = { '@context': 'https://schema.org', '@type': 'ItemList', name: pg.h1, numberOfItems: key.length, itemListElement: key.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.n, url: new URL(placeHref(p.n), SITE + 'learn/').href })) }; }

fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (/\.html$|^style\.css$/.test(f)) fs.rmSync(path.join(OUT, f));
fs.writeFileSync(path.join(OUT, 'style.css'), CSS);
const html = new Map();
for (const pg of pages) { const h = render(pg); html.set(pg.file, h); fs.writeFileSync(path.join(OUT, pg.file), h); }
const urlList = pages.map(pg => SITE + 'learn/' + (pg.hub ? '' : pg.file));
if (URLS) fs.writeFileSync(URLS, urlList.join('\n') + '\n');
console.log(`Wrote ${pages.length} pages to learn/ (data last changed ${MODIFIED}).`);
for (const pg of pages) console.log(`  ${pg.file}: ${(html.get(pg.file).match(/<tr data-rec=/g) || []).length} table rows, ${pg.used.size} records, ${(Buffer.byteLength(html.get(pg.file)) / 1024).toFixed(0)} KB`);
if (MISMATCH.length) { console.log('Map label and fact file give different heights:'); MISMATCH.forEach(m => console.log('  ' + m)); }

// ---------- checker ----------
if (CHECK) {
  let fails = 0, checks = 0; const fail = (file, msg) => { fails++; console.log(`FAIL ${file}: ${msg}`); }, ok = () => checks++;
  const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const strip = s => unesc(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  const nums = s => (s.match(/\d[\d,]*(?:\.\d+)?/g) || []).map(x => x.replace(/,/g, '').replace(/^0+(?=\d)/, ''));
  const recText = name => { if (byName.has(name)) { const p = byName.get(name); return JSON.stringify([p, F[name]]) + ` ${p.lat.toFixed(2)} ${p.lon.toFixed(2)}`; }
    if (roadByName.has(name)) { const c = roadByName.get(name), { el, line, m, ...o } = c; return JSON.stringify(o); } return null; };
  const strs = (v, out = []) => { if (typeof v === 'string') out.push(v); else if (v && typeof v === 'object') for (const k in v) if (k !== 'line' && k !== 'el' && k !== 'm') strs(v[k], out); return out; };
  const recStrings = name => byName.has(name) ? strs([byName.get(name), F[name]]) : strs(roadByName.get(name));
  const slugs = new Set([...P.map(p => slug(p.n)), ...C.map(c => slug(c.n))]);
  const VOID = new Set(['meta', 'link', 'br', 'img', 'hr', 'input', 'rect', 'path', 'circle']);
  const titles = new Map(), descs = new Map();
  // titles and descriptions already used elsewhere on the site
  for (const dir of ['places', 'roads', '']) { const d = path.join(ROOT, dir); if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d).filter(f => f.endsWith('.html'))) { const h = fs.readFileSync(path.join(d, f), 'utf8'), t = (h.match(/<title>([^<]*)<\/title>/) || [])[1], ds = (h.match(/<meta name="description" content="([^"]*)"/) || [])[1];
      if (t) titles.set(unesc(t), (dir || '.') + '/' + f); if (ds) descs.set(unesc(ds), (dir || '.') + '/' + f); } }
  for (const pg of pages) { const file = pg.file, h = html.get(file);
    // 1. tags balanced
    { const body = h.replace(/<!DOCTYPE[^>]*>/, '').replace(/<script[\s\S]*?<\/script>/g, m => m.startsWith('<script type="application/ld+json"') ? '<script></script>' : m), st = []; let bad = '';
      for (const m of body.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|[^>"])*?)(\/?)>/g)) { const [, close, tag0, , self] = m, tag = tag0.toLowerCase(); if (VOID.has(tag) || self) { if (close) bad = 'closing void ' + tag; continue; }
        if (!close) st.push(tag); else if (st.pop() !== tag) { bad = `</${tag}> does not match at offset ${m.index}`; break; } }
      if (!bad && st.length) bad = 'unclosed ' + st.join(','); bad ? fail(file, 'tags: ' + bad) : ok(); }
    // 2. one h1
    (h.match(/<h1[\s>]/g) || []).length === 1 ? ok() : fail(file, 'h1 count is not 1');
    // 3. unique title and description, sensible lengths
    { const t = unesc((h.match(/<title>([^<]*)<\/title>/) || [])[1] || ''), d = unesc((h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '');
      !t ? fail(file, 'no title') : titles.has(t) ? fail(file, 'title also used by ' + titles.get(t)) : (titles.set(t, 'learn/' + file), ok());
      !d ? fail(file, 'no description') : descs.has(d) ? fail(file, 'description also used by ' + descs.get(d)) : (descs.set(d, 'learn/' + file), ok());
      t.length > 65 ? fail(file, `title is ${t.length} characters`) : ok(); d.length < 70 || d.length > 165 ? fail(file, `description is ${d.length} characters`) : ok();
      /<link rel="canonical" href="https:\/\/laequee\.github\.io\/western-ghats-3d\/learn\/[^"]*">/.test(h) ? ok() : fail(file, 'no canonical'); }
    // 4. local links resolve; external links are data sources or the site's own
    { const ids = new Set([...h.matchAll(/\sid="([^"]+)"/g)].map(m => m[1])), allowed = new Set([...pg.used.values()].flatMap(r => r.sources)); let bad = 0;
      for (const m of h.matchAll(/<a\s[^>]*href="([^"]*)"/g)) { const u = unesc(m[1]);
        if (/^https?:/.test(u)) { if (!allowed.has(u) && !u.startsWith('https://github.com/Laequee/western-ghats-3d')) { bad++; fail(file, 'external link not from a used record: ' + u); } continue; }
        const [p0, frag] = u.split('#'); let target = path.join(OUT, p0); if (p0 === '' ) { if (!ids.has(frag)) { bad++; fail(file, 'no id for #' + frag); } continue; }
        if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
        if (!fs.existsSync(target)) { bad++; fail(file, 'broken link ' + u); continue; }
        if (frag != null && frag !== '' && path.resolve(target) === path.join(ROOT, 'index.html') && !slugs.has(frag)) { bad++; fail(file, 'map link #' + frag + ' matches no place or road'); } }
      if (!bad) ok();
      /<img\b/.test(h) || [...h.matchAll(/<svg[\s\S]*?<\/svg>/g)].some(m => /https?:|xlink:href|<image|url\(/.test(m[0])) ? fail(file, 'image or external reference in the page') : ok();
      (h.match(/<svg class="map"/g) || []).length >= 1 ? ok() : fail(file, 'no locator map'); }
    // 5. JSON-LD parses and has the expected types
    { const m = h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/); let types = [];
      try { types = JSON.parse(m[1]).map(x => x['@type']); ok(); } catch (e) { fail(file, 'JSON-LD does not parse: ' + e.message); }
      types.includes('BreadcrumbList') && (types.includes('Article') || types.includes('ItemList')) ? ok() : fail(file, 'JSON-LD types are ' + types.join(',')); }
    // 6. every table row and every fact sentence is traceable to source records
    { const main = h.slice(h.indexOf('<main>'), h.indexOf('<h2 id="sources">')), listed = new Set([...h.matchAll(/<li id="src-([^"]+)">/g)].map(m => m[1]));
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
        const pool = new Set(texts.flatMap(nums)), all = unesc(texts.join(' '));
        const parts = it.kind === 'row' ? [...it.inner.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)].map(m => ({ a: m[1], s: m[2] })) : [{ a: '', s: it.inner }];
        for (const c of parts) { if (/\sdata-x/.test(c.a)) continue; const s = strip(c.s.replace(/<span class="(calc|nat)"[^>]*>[\s\S]*?<\/span>/g, ' ').replace(/<a class="m3d"[\s\S]*?<\/a>/g, ' '));
          for (const x of nums(s)) if (!pool.has(x)) { bad++; fail(file, `${label}: the number ${x} is not in ${names.join('|')}`); }
          if (/\sdata-v/.test(c.a)) { const lit = s.slice(1); if (!names.some(n => recStrings(n).some(v => v.replace(/\s+/g, ' ').includes(lit)))) { bad++; fail(file, `${label}: text shown as the data's own is not in the record: "${s.slice(0, 60)}"`); } } }
        if (!bad) ok(); }
      // state names claimed for ranges and coasts must be in the record
      // no bare figures in prose that is not tied to a record
      const prose = main.replace(/<tr[\s\S]*?<\/tr>/g, '').replace(/<(p|li)[^>]*\sdata-rec="[^"]*"[^>]*>[\s\S]*?<\/\1>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<span class="calc">[\s\S]*?<\/span>/g, '').replace(/<p class="ponly">[\s\S]*?<\/p>/g, '');
      for (const m of prose.matchAll(/<(p|li|h2|h3|figcaption)[^>]*>([\s\S]*?)<\/\1>/g)) { const s = strip(m[2]).replace(/\bA4\b|\b3D\b/g, ''); /\d/.test(s) ? fail(file, `figure in prose with no source record: "${s.slice(0, 70)}"`) : ok(); }
      // rows flagged as disputed in the data must say so
      for (const it of items.filter(i => i.kind === 'row')) { const first = unesc(it.recs).split('|')[0], cells = [...it.inner.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)];
        const hasFig = cells.some(c => /class="hc"/.test(c[1])); if (hasFig && est(first) && !/sources differ/.test(it.inner)) fail(file, `row for ${first} is marked disputed in the data but does not say so`); else ok(); } }
  }
  // 7. the hub links to every page and every page links back
  { const hub = html.get('index.html'); for (const pg of pages.filter(p => !p.hub)) { hub.includes(`href="${pg.file}"`) ? ok() : fail('index.html', 'no link to ' + pg.file); html.get(pg.file).includes('href="./"') ? ok() : fail(pg.file, 'no link to the hub'); } }
  // 8. states claimed for ranges and coasts are named in the record
  { const claims = { Sahyadri: ['Maharashtra'], Nilgiris: ['Tamil Nadu', 'Kerala', 'Karnataka'], 'Cardamom Hills': ['Kerala', 'Tamil Nadu'], Konkan: ['Maharashtra', 'Goa', 'Karnataka'], 'Malabar Coast': ['Kerala'] };
    for (const [r, sts] of Object.entries(claims)) for (const st of sts) txt(r).includes(st) ? ok() : fail('western-ghats-states.html', `${r}: record does not name ${st}`); }
  console.log(`\nChecker: ${checks} checks passed, ${fails} failed.`);
  process.exitCode = fails ? 1 : 0;
}
