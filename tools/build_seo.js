// SEO pass, round 1. Run AFTER tools/build_pages.js (which wipes places/ and rewrites sitemap.xml):
//   node tools/build_pages.js && node ../research/round1/build_seo.js        (from repo/)
// It is idempotent. It:
//   1. writes roads/ : one static page per ghat road in data/churam.js, plus roads/index.html and roads/roads.css
//   2. patches places/*.html : cleaner meta descriptions, og:site_name, "ghat roads nearby" and "more pages nearby" links
//   3. rewrites sitemap.xml (home, origin/, places/, roads/, every static page) and robots.txt
// Every figure on a road page is read from data/churam.js (or is a rounding / min / max of its `el` profile, as app.js does).
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const ROOT = process.argv[2] || path.join(__dirname, '..'), SITE = 'https://laequee.github.io/western-ghats-3d/';
const PL = path.join(ROOT, 'places'), RD = path.join(ROOT, 'roads');
global.window = {};
for (const f of ['places', 'facts', 'facts_places', 'tourist', 'photos', 'native', 'churam']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'data', f + '.js'), 'utf8'));
const P = window.WG_PLACES, F = window.WG_FACTS, C = window.WG_CHURAM;
const PAGED = new Set(['region', 'peak', 'pass', 'hill', 'falls', 'dam', 'heritage', 'river']);
const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');   // same rule as app.js: ../#slug opens the card
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const km = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
const cut = (s, n) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '').replace(/[,;:]$/, '') + '…';
const r10 = v => (Math.round(v / 10) * 10).toLocaleString('en-US');
const host = u => { const x = new URL(u), h = x.hostname.replace(/^www\./, ''); return /wikipedia\.org$/.test(h) ? 'Wikipedia (' + h.split('.')[0] + '): ' + decodeURIComponent(x.pathname.split('/').pop()).replace(/_/g, ' ') : h === 'nominatim.openstreetmap.org' ? 'OpenStreetMap Nominatim (place coordinates)' : h; };
const ld = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const crumbs = L => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: L.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });
const pt = q => ({ lon: q[0], lat: q[1] });
const short = s => { const a = s.replace(/\s*\(.*?\)/g, '').split(',').map(x => x.trim()); return / Road$/.test(a[0]) && a[1] ? a[1] : a[0]; };   // 'Gap Road, Devikulam' -> 'Devikulam'
const toLine = (p, c) => Math.min(...c.line.map(q => km(p, pt(q))));
const plink = (p, pre) => PAGED.has(p.t) ? pre + slug(p.n) + '.html' : '../#' + slug(p.n);
const ICON = '<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 16%22%3E%3Cpath d=%22M0 14 5 5l3 4 2-3 6 8z%22 fill=%22%23e2552d%22/%3E%3C/svg%3E">';   // same icon as the app, so static pages do not 404 on /favicon.ico
const SHARE = SITE + 'docs/share.jpg', SHARE_ALT = '3D satellite terrain of the Western Ghats and the Deccan Plateau with labelled peaks and places';

// ---------- 1. roads/ ----------
const head = (title, desc, url, lds) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="max-image-preview:large">
${ICON}
<link rel="canonical" href="${url}">
<meta property="og:type" content="article"><meta property="og:site_name" content="Western Ghats 3D"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${SHARE}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(SHARE_ALT)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400..600&family=Hanken+Grotesk:wght@400..700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../places/style.css"><link rel="stylesheet" href="roads.css">
${lds.map(ld).join('\n')}
</head>
<body>
`;
const foot = `<footer><p>Part of the <a href="../">Western Ghats 3D Map</a>, a free, open-source terrain map of the Western Ghats, the Deccan and India. <a href="../places/">All places, A to Z</a> · <a href="./">All ghat roads</a> · <a href="https://github.com/Laequee/western-ghats-3d">Source on GitHub</a>.</p></footer>
</body>
</html>
`;
function profileSvg(c) {
  const W = 720, H = 230, L = 52, R = 14, T = 14, B = 34, lo = Math.min(...c.el), hi = Math.max(...c.el), y0 = Math.floor(lo / 100) * 100, y1 = Math.max(y0 + 100, Math.ceil(hi / 100) * 100);
  const X = i => L + i / (c.el.length - 1) * (W - L - R), Y = e => T + (1 - (e - y0) / (y1 - y0)) * (H - T - B);
  const pts = c.el.map((e, i) => X(i).toFixed(1) + ',' + Y(e).toFixed(1)).join(' ');
  const step = (y1 - y0) <= 500 ? 100 : (y1 - y0) <= 1000 ? 200 : 500, ticks = []; for (let v = y0; v <= y1; v += step) ticks.push(v);
  return `<svg class="prof" viewBox="0 0 ${W} ${H}" role="img" aria-label="Height profile of ${esc(c.n)}: from about ${r10(c.el[0])} m at ${esc(c.foot)} to about ${r10(c.el[c.el.length - 1])} m at ${esc(c.top)} over ${c.km} km">
${ticks.map(v => `<line class="g" x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="ax" x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${v.toLocaleString('en-US')} m</text>`).join('')}
<polygon class="fill" points="${X(0)},${Y(y0)} ${pts} ${X(c.el.length - 1).toFixed(1)},${Y(y0)}"/><polyline class="ln" points="${pts}"/>
<text class="ax" x="${L}" y="${H - 10}">0 km · ${esc(short(c.foot))}</text><text class="ax" x="${W - R}" y="${H - 10}" text-anchor="end">${esc(short(c.top))} · ${c.km} km</text>
</svg>`;
}
function planSvg(c) {
  const W = 720, H = 300, M = 26, la0 = c.line.reduce((s, q) => s + q[1], 0) / c.line.length, k = Math.cos(la0 * Math.PI / 180);
  const xs = c.line.map(q => q[0] * k), ys = c.line.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const s = Math.min((W - 2 * M) / (x1 - x0 || 1e-6), (H - 2 * M) / (y1 - y0 || 1e-6)), ox = (W - (x1 - x0) * s) / 2, oy = (H - (y1 - y0) * s) / 2;
  const X = q => ox + (q[0] * k - x0) * s, Y = q => H - oy - (q[1] - y0) * s, a = c.line[0], b = c.line[c.line.length - 1];
  const kmPerPx = 111.32 / s, bar = [0.5, 1, 2, 5, 10, 20].filter(v => v / kmPerPx <= 160).pop() || 0.5, bw = bar / kmPerPx;
  return `<svg class="plan" viewBox="0 0 ${W} ${H}" role="img" aria-label="Shape of the ${esc(c.n)} road line, north at the top, from ${esc(c.foot)} to ${esc(c.top)}">
<polyline class="ln" points="${c.line.map(q => X(q).toFixed(1) + ',' + Y(q).toFixed(1)).join(' ')}"/>
<circle class="a" cx="${X(a).toFixed(1)}" cy="${Y(a).toFixed(1)}" r="6"/><circle class="b" cx="${X(b).toFixed(1)}" cy="${Y(b).toFixed(1)}" r="6"/>
<line class="sb" x1="14" x2="${(14 + bw).toFixed(1)}" y1="${H - 12}" y2="${H - 12}"/><text class="ax" x="${(20 + bw).toFixed(1)}" y="${H - 8}">${bar} km</text><text class="ax" x="${W - 14}" y="20" text-anchor="end">N ↑</text>
</svg>`;
}
const mid = c => pt(c.line[c.line.length >> 1]);
const distPhrase = c => c.dist.length === 1 ? `in ${c.dist[0]} district` : c.dist.length === 2 ? `between ${c.dist[0]} and ${c.dist[1]}` : 'in ' + c.dist.join(', ');
const titleOf = c => { const f = short(c.foot), t = short(c.top), noun = /Road$/.test(c.n) && !/Ghat/.test(c.n) ? 'route' : /ghat/i.test(c.n) ? 'climb' : 'ghat road', L = [c.hp ? `${c.n}: ${c.hp} hairpins, ${c.km} km, ${f} to ${t}` : '', `${c.n}: ${c.km} km ${noun}, ${f} to ${t}`, `${c.n}: ${c.km} km ${noun}, map and facts`, `${c.n}: ${c.km} km ${noun}`]; return L.find(x => x && x.length <= 65) || L[3]; };
const descOf = c => { const a = `${c.n}${c.road && !c.road.includes('/') ? ' (' + c.road.replace(/\s*\(.*$/, '') + ')' : ''} runs ${c.km} km from ${short(c.foot)} to ${short(c.top)}${c.hp ? ' with ' + c.hp + ' hairpin bends' : ''}, climbing about ${r10(c.up)} m.`; return [a + ' 3D map, height profile, cautions and sources.', a + ' 3D map, height profile and cautions.', a + ' 3D map and height profile.', a].find(x => x.length <= 160) || cut(a, 158); };
fs.rmSync(RD, { recursive: true, force: true }); fs.mkdirSync(RD);
fs.writeFileSync(path.join(RD, 'roads.css'), `.warn{margin:18px 0;padding:12px 16px;border-left:4px solid #e2a02d;background:light-dark(#fff6e2,#2a2414);border-radius:0 10px 10px 0}.warn b{display:block}
svg.prof,svg.plan{display:block;width:100%;height:auto;border-radius:12px;background:light-dark(#f1f5f2,#15221d)}
svg .ln{fill:none;stroke:var(--acc);stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round}svg .fill{fill:var(--acc);opacity:.14}svg .g{stroke:var(--line);stroke-width:1}
svg .ax{font:13px "Hanken Grotesk",system-ui,sans-serif;fill:var(--mute)}svg .a{fill:var(--bg);stroke:var(--acc);stroke-width:3}svg .b{fill:var(--acc)}svg .sb{stroke:var(--mute);stroke-width:3}
.tw{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:16px}th,td{text-align:left;padding:8px 12px 8px 0;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--mute);font-weight:600;font-size:14px}td.n,th.n{text-align:right;white-space:nowrap}
.go.alt{background:none;color:var(--acc);box-shadow:inset 0 0 0 2px var(--acc);margin-left:8px}
`);
const roadUrls = [];
C.forEach(c => {
  const s = slug(c.n), url = SITE + 'roads/' + s + '.html', title = titleOf(c), desc = descOf(c), m = mid(c), a = pt(c.line[0]), b = pt(c.line[c.line.length - 1]);
  const alts = [...new Set((c.alt || '').split(',').map(x => x.trim()).filter(Boolean))], hi = Math.max(...c.el);
  const others = C.filter(o => o !== c).map(o => [o, km(m, mid(o))]).sort((x, y) => x[1] - y[1]).slice(0, 5);
  const near = P.filter(p => p.t !== 'region').map(p => [p, toLine(p, c)]).sort((x, y) => x[1] - y[1]);
  const nearAny = near.slice(0, 8), nearPaged = near.filter(([p]) => PAGED.has(p.t) && !nearAny.some(([q]) => q === p)).slice(0, 4);
  const rows = [['Foot', c.foot], ['Top', c.top], ['Road number', c.road], ['Length', c.km + ' km'], ['Hairpin bends', c.hp || ''],
    ['Total climb', `about ${r10(c.up)} m, added up along the road from SRTM 30 m elevation data`],
    ['Height along the road', `from about ${r10(c.el[0])} m at the foot to about ${r10(c.el[c.el.length - 1])} m at the top; highest point near ${r10(hi)} m`],
    ['Height of the top in the sources', c.topE ? `about ${c.topE.toLocaleString('en-US')} m` : ''],
    ['Districts', c.dist.join(', ')], ['Links', c.con], ['Also called', alts.join(', ')]].filter(([, v]) => v !== '' && v != null);
  const place = { '@context': 'https://schema.org', '@type': 'Place', name: c.n, alternateName: [c.ml, ...alts], description: desc, url, image: SHARE, geo: { '@type': 'GeoCoordinates', latitude: m.lat, longitude: m.lon },
    additionalProperty: [{ '@type': 'PropertyValue', name: 'Length', value: c.km, unitCode: 'KMT' }, ...(c.hp ? [{ '@type': 'PropertyValue', name: 'Hairpin bends', value: c.hp }] : []), { '@type': 'PropertyValue', name: 'Total climb', value: Math.round(c.up / 10) * 10, unitCode: 'MTR' }],
    isPartOf: { '@type': 'CollectionPage', name: 'Ghat roads of Kerala', url: SITE + 'roads/' } };
  fs.writeFileSync(path.join(RD, s + '.html'), head(title, desc, url, [place, crumbs([['Western Ghats 3D Map', SITE], ['Ghat roads', SITE + 'roads/'], [c.n, url]])]) + `<nav><a href="../">Western Ghats 3D Map</a> <span>/</span> <a href="./">Ghat roads</a></nav>
<main>
<h1>${esc(c.n)}</h1>
<p class="nat"><span lang="ml">${esc(c.ml)}</span></p>
<p class="kind">Ghat road · ${esc(c.dist.join(', '))}${c.road ? ' · ' + esc(c.road) : ''}</p>
<p class="lead">${esc(c.note)}</p>
<p>${esc(c.n)} is a ghat road ${esc(distPhrase(c))}. It runs ${c.km} km from ${esc(c.foot)} at the foot to ${esc(c.top)} at the top${c.road ? ', on ' + esc(c.road) : ''}${c.hp ? ', through ' + c.hp + ' hairpin bends' : ''}. Along the way the road climbs about ${r10(c.up)} m in total, and its highest point is near ${r10(hi)} m.</p>
<a class="go" href="../#${s}">See ${esc(c.n)} on the 3D map</a>
<h2>Height profile</h2>
<figure>${profileSvg(c)}<figcaption>Height along the road from ${esc(c.foot)} (left) to ${esc(c.top)} (right), sampled at ${c.el.length} points. Elevation: SRTM 30 m.</figcaption></figure>
<h2>Route</h2>
<figure>${planSvg(c)}<figcaption>The road line, north at the top. Open circle: ${esc(c.foot)} (foot). Filled circle: ${esc(c.top)} (top). Road line © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, routed with OSRM.</figcaption></figure>
<p><a href="https://www.google.com/maps/dir/?api=1&amp;origin=${a.lat},${a.lon}&amp;destination=${b.lat},${b.lon}&amp;travelmode=driving" rel="noopener">Directions from foot to top in Google Maps</a></p>
<h2>Facts</h2>
<dl>
${rows.map(([h, v]) => `<dt>${h}</dt><dd>${esc(v)}</dd>`).join('\n')}
</dl>
<h2>Before you go</h2>
<div class="warn">${c.warn ? `<p>${esc(c.warn)}</p>` : ''}<p>${c.warn ? 'As reported up to December 2026. ' : 'No specific caution is recorded for this road here. '}Ghat roads can close at short notice in the monsoon, so check the current status before you set out.</p></div>
<h2>Other ghat roads nearby</h2>
<ul>${others.map(([o, d]) => `<li><a href="${slug(o.n)}.html">${esc(o.n)}</a>, ${esc(short(o.foot))} to ${esc(short(o.top))}, ${Math.round(d)} km away</li>`).join('')}</ul>
<p><a href="./">All ${C.length} ghat roads</a></p>
<h2>Places near this road</h2>
<ul>${nearAny.map(([q, d]) => `<li><a href="${plink(q, '../places/')}">${esc(q.n)}</a>, ${d < 1 ? 'on the road' : Math.round(d) + ' km'}</li>`).join('')}</ul>
${nearPaged.length ? `<p>More to read: ${nearPaged.map(([q, d]) => `<a href="../places/${slug(q.n)}.html">${esc(q.n)}</a> (${Math.round(d)} km)`).join(', ')}.</p>` : ''}
<p class="src">Distances to places and other roads are straight-line. Length and road line: OpenStreetMap via OSRM. Heights: SRTM 30 m via Open Topo Data. Sources: ${c.src.map(u => `<a href="${esc(encodeURI(decodeURI(u)))}">${esc(host(u))}</a>`).join(', ')}.</p>
</main>
` + foot);
  roadUrls.push(url);
});
{ const url = SITE + 'roads/', title = `Ghat roads (churam) of Kerala: ${C.length} hill roads on a 3D map`, tot = C.filter(c => c.hp).length;
  const desc = `${C.length} ghat roads (churam) that climb the Western Ghats in and around Kerala: length, hairpin bends, total climb, height profile and cautions for each, on a 3D map.`;
  const list = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Ghat roads of Kerala', url, description: desc, mainEntity: { '@type': 'ItemList', numberOfItems: C.length, itemListElement: C.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.n, url: SITE + 'roads/' + slug(c.n) + '.html' })) } };
  fs.writeFileSync(path.join(RD, 'index.html'), head(title, desc, url, [list, crumbs([['Western Ghats 3D Map', SITE], ['Ghat roads', url]])]) + `<nav><a href="../">Western Ghats 3D Map</a> <span>/</span> Ghat roads</nav>
<main>
<h1>Ghat roads of Kerala</h1>
<p class="nat"><span lang="ml">ചുരം</span></p>
<p class="lead">${C.length} roads that climb the Western Ghats in and around Kerala, each drawn on the 3D terrain. A churam is a ghat road: a road up the mountain wall, usually by hairpin bends.</p>
<p>Each page gives the foot and top of the road, its length, the total climb, a height profile, cautions reported in the news, and the sources. A hairpin count is shown for the ${tot} roads where the sources give one.</p>
<a class="go" href="../">Open the 3D map</a>
<h2>All ${C.length} roads</h2>
<div class="tw"><table>
<thead><tr><th>Road</th><th>Foot to top</th><th class="n">Length</th><th class="n">Hairpins</th><th class="n">Climb</th></tr></thead>
<tbody>
${C.map(c => `<tr><td><a href="${slug(c.n)}.html">${esc(c.n)}</a><br><span lang="ml">${esc(c.ml)}</span></td><td>${esc(short(c.foot))} to ${esc(short(c.top))}<br>${esc(c.dist.join(', '))}</td><td class="n">${c.km} km</td><td class="n">${c.hp || ''}</td><td class="n">${r10(c.up)} m</td></tr>`).join('\n')}
</tbody></table></div>
<p class="src">Climb is the total rise added up along the road from SRTM 30 m elevation data, rounded to 10 m. Lengths and road lines: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, routed with OSRM.</p>
<h2>More</h2>
<ul><li><a href="../places/">All places on the map, A to Z</a></li><li><a href="../places/western-ghats.html">Western Ghats</a></li><li><a href="../places/palghat-gap.html">Palghat Gap</a></li><li><a href="../places/shencottah-gap.html">Shencottah Gap</a></li><li><a href="../origin/">How the Western Ghats were made: a short film</a></li></ul>
</main>
` + foot.replace(' · <a href="./">All ghat roads</a>', ''));
}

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
const gitDay = rel => { try { return cp.execSync(`git log -1 --format=%cs -- "${rel}"`, { cwd: ROOT, encoding: 'utf8' }).trim() || today; } catch (e) { return today; } };
const DIRTY = (() => { try { return cp.execSync('git status --porcelain -uall', { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter(Boolean).map(l => l.slice(3).replace(/"/g, '')); } catch (e) { return null; } })();   // one call: git is slow to spawn on Windows
const dirty = rel => !DIRTY || DIRTY.some(d => d === rel || d.startsWith(rel + '/'));
const mod = rel => dirty(rel) ? today : gitDay(rel);   // lastmod = day the file last really changed
const urls = [[SITE, mod('index.html'), 1], [SITE + 'origin/', mod('origin'), 0.9], [SITE + 'places/', mod('places/index.html'), 0.8], [SITE + 'roads/', mod('roads/index.html'), 0.8],
  ...C.map(c => [SITE + 'roads/' + slug(c.n) + '.html', mod('roads/' + slug(c.n) + '.html'), 0.7]),
  ...P.filter(p => PAGED.has(p.t)).map(p => [SITE + 'places/' + slug(p.n) + '.html', mod('places/' + slug(p.n) + '.html'), 0.6])];
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, d, r]) => `<url><loc>${u}</loc><lastmod>${d}</lastmod><priority>${r}</priority></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
console.log(C.length, 'road pages,', patched, 'place pages patched,', withRoads, 'with road links,', urls.length, 'sitemap urls');
