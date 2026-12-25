// Plain, readable pages for the landscape places, plus an A-Z index and sitemap.xml, so search engines
// (and people without WebGL) can read what the 3D map shows. Run after changing data/:  node tools/build_pages.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'places'), SITE = 'https://laequee.github.io/western-ghats-3d/';
global.window = {};
for (const f of ['places', 'facts', 'facts_places', 'tourist', 'photos', 'native']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'data', f + '.js'), 'utf8'));
const P = window.WG_PLACES, F = window.WG_FACTS, H = window.WG_PHOTOS, N = window.WG_NATIVE || {};
const KIND = { region: ['Landform', 'Landforms and regions', 'Place'], peak: ['Peak', 'Peaks', 'Mountain'], pass: ['Mountain pass', 'Passes and gaps', 'Place'], hill: ['Hill station', 'Hill stations', 'TouristAttraction'],
  falls: ['Waterfall', 'Waterfalls', 'Waterfall'], dam: ['Dam', 'Dams and reservoirs', 'Place'], heritage: ['Park or heritage site', 'Parks and heritage', 'TouristAttraction'], river: ['River', 'Rivers', 'RiverBodyOfWater'],
  city: ['City', 'Cities and towns', 'City'], spot: ['Tourist place', 'Tourist places', 'TouristAttraction'] };
const PAGED = new Set(['region', 'peak', 'pass', 'hill', 'falls', 'dam', 'heritage', 'river']);   // the rest are listed in the index and open on the map
const ROWS = [['where', 'Where'], ['area', 'Area'], ['length', 'Length'], ['source', 'Source'], ['mouth', 'Mouth'], ['elev', 'Height'], ['depth', 'Depth'], ['people', 'People'], ['states', 'States'], ['coasts', 'Coasts'], ['rivers', 'Rivers'], ['dams', 'Dams'],
  ['rock', 'Rocks'], ['soil', 'Soils'], ['climate', 'Climate'], ['wildlife', 'Wildlife'], ['history', 'History'], ['economy', 'Economy'], ['see', 'What to see'], ['best', 'Best time'], ['timing', 'Timings'], ['visit', 'Getting there'], ['highlight', 'Known for']];
const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');   // same rule as app.js, so #slug opens the place on the map
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const km = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
const cut = (s, n) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…';
const host = u => { const x = new URL(u), h = x.hostname.replace(/^www\./, ''); return /wikipedia\.org$/.test(h) ? 'Wikipedia: ' + decodeURIComponent(x.pathname.split('/').pop()).replace(/_/g, ' ') : h; };
const link = p => PAGED.has(p.t) ? slug(p.n) + '.html' : '../#' + slug(p.n);
const page = (title, desc, url, img, ld, body) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="article"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${img}">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400..600&family=Hanken+Grotesk:wght@400..700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="style.css">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body>
<nav><a href="../">Western Ghats 3D Map</a> <span>/</span> <a href="./">Places</a></nav>
<main>
${body}
</main>
<footer><p>Part of the <a href="../">Western Ghats 3D Map</a>, a free, open-source terrain map of the Western Ghats, the Deccan and India. <a href="https://github.com/Laequee/western-ghats-3d">Source on GitHub</a>.</p></footer>
</body>
</html>
`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT);
fs.writeFileSync(path.join(OUT, 'style.css'), `:root{color-scheme:light dark;--bg:light-dark(#fff,#0c1411);--ink:light-dark(#14201b,#e8efe9);--mute:light-dark(#53625b,#9db0a6);--line:light-dark(#d9e1dc,#24352e);--acc:light-dark(#c2411c,#ff8a63)}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 "Hanken Grotesk",system-ui,-apple-system,sans-serif}
nav,main,footer{max-width:760px;margin:0 auto;padding:16px 20px}nav{font-size:15px;color:var(--mute)}a{color:var(--acc)}
h1{font:500 clamp(34px,7vw,52px)/1.05 Newsreader,Georgia,serif;letter-spacing:-.015em;margin:12px 0 6px;text-wrap:balance}h2{font:500 25px/1.2 Newsreader,Georgia,serif;margin:34px 0 10px}
.nat{margin:0 0 6px;font:500 19px/1.4 "Noto Sans Malayalam","Noto Sans Kannada","Noto Sans Tamil","Noto Sans Devanagari","Nirmala UI",system-ui,sans-serif;color:light-dark(#1f5d45,#8fd6b4)}
.kind{color:var(--mute);margin:0 0 18px}.lead{font-size:19px}
.go{display:inline-block;background:#c2411c;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:999px;margin:6px 0 18px}
figure{margin:0 0 18px}img{display:block;width:100%;height:auto;border-radius:12px}figcaption{font-size:14px;color:var(--mute);margin-top:6px}
dl{display:grid;grid-template-columns:minmax(90px,130px) 1fr;gap:8px 16px;margin:0}dt{color:var(--mute)}dd{margin:0}
ul{padding-left:20px}.az{columns:2 260px;list-style:none;padding:0}.az li{break-inside:avoid;padding:3px 0}.az span{color:var(--mute);font-size:14px}
footer{border-top:1px solid var(--line);margin-top:30px;color:var(--mute);font-size:15px}.src{font-size:14px;color:var(--mute)}
`);
const urls = [[SITE, 1], [SITE + 'places/', 0.8]]; let n = 0;
for (const p of P.filter(p => PAGED.has(p.t))) {
  const f = F[p.n] || {}, ph = H[p.n] || [], s = slug(p.n), url = SITE + 'places/' + s + '.html', [one, , type] = KIND[p.t];
  const near = P.filter(q => q !== p && q.t !== 'region').map(q => [q, km(p, q)]).sort((a, b) => a[1] - b[1]).slice(0, 8);
  const title = `${p.n} in 3D: map, ${p.t === 'river' ? 'course' : p.t === 'region' ? 'geography' : p.t === 'pass' ? 'location' : 'height'} and facts`;
  const desc = cut([p.note, f.highlight].filter(Boolean).join(' '), 155);
  const img = ph[0] ? SITE + ph[0].src : SITE + 'docs/share.jpg';
  const ld = [{ '@context': 'https://schema.org', '@type': type, name: p.n, ...(p.alt || N[p.n] ? { alternateName: [...(p.alt ? [p.alt] : []), ...(N[p.n] || []).map(x => x[0])] } : {}), description: desc, url, image: img, geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lon } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Western Ghats 3D Map', SITE], ['Places', SITE + 'places/'], [p.n, url]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) }];
  const rows = ROWS.filter(([k]) => typeof f[k] === 'string' && f[k]).map(([k, h]) => `<dt>${h}</dt><dd>${esc(f[k])}</dd>`).join('\n');
  fs.writeFileSync(path.join(OUT, s + '.html'), page(title, desc, url, img, ld, `<h1>${esc(p.n)}</h1>
${N[p.n] ? `<p class="nat">${N[p.n].map(([v, l]) => `<span lang="${l}">${esc(v)}</span>`).join(' · ')}</p>` : ''}
<p class="kind">${one}${p.h ? ' · ' + esc(p.h) : ''}${p.s ? ' · ' + esc(p.s) : ''}${p.alt ? ' · also ' + esc(p.alt) : ''}</p>
${p.note ? `<p class="lead">${esc(p.note)}</p>` : ''}
<a class="go" href="../#${s}">See ${esc(p.n)} on the 3D map</a>
${ph.map((q, i) => `<figure><img src="../${esc(q.src)}" alt="${esc(q.cap)}" width="${q.w}" height="${q.h}"${i ? ' loading="lazy"' : ''}><figcaption>${esc(q.cap)}. Photo: <a href="${esc(q.page)}">${esc(q.author)}, ${esc(q.license)}</a></figcaption></figure>`).join('\n')}
<h2>Facts</h2>
<dl>
${rows}
</dl>
${f.fact ? `<h2>Did you know?</h2>\n<p>${esc(f.fact)}</p>` : ''}
<h2>Nearby</h2>
<ul>${near.map(([q, d]) => `<li><a href="${link(q)}">${esc(q.n)}</a>, ${Math.round(d)} km</li>`).join('')}</ul>
<p class="src">${f.est ? 'Some figures are estimates; sources differ. ' : ''}Distances are straight-line. ${(f.sources || []).length ? 'Sources: ' + f.sources.map(u => `<a href="${esc(u)}">${esc(host(u))}</a>`).join(', ') + '.' : ''}</p>`));
  urls.push([url, 0.6]); n++;
}
const groups = Object.keys(KIND).map(t => { const L = P.filter(p => p.t === t).sort((a, b) => a.n.localeCompare(b.n)); return `<h2>${KIND[t][1]}</h2>\n<ul class="az">${L.map(p => `<li><a href="${link(p)}">${esc(p.n)}</a>${p.h || p.s ? ` <span>${esc(p.h || p.s)}</span>` : ''}</li>`).join('')}</ul>`; }).join('\n');
fs.writeFileSync(path.join(OUT, 'index.html'), page('Places of the Western Ghats, Deccan and India, A to Z', `${P.length} peaks, passes, waterfalls, dams, rivers, hill stations, parks, towns and tourist places of the Western Ghats, the Deccan and India, each on a 3D terrain map.`, SITE + 'places/', SITE + 'docs/share.jpg',
  { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Places of the Western Ghats, Deccan and India', url: SITE + 'places/' },
  `<h1>Places, A to Z</h1>\n<p class="lead">All ${P.length} places on the map. Landforms, peaks, passes, waterfalls, dams, rivers, parks and hill stations have their own page; towns and tourist places open straight on the 3D map.</p>\n<a class="go" href="../">Open the 3D map</a>\n${groups}`));
const day = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, r]) => `<url><loc>${u}</loc><lastmod>${day}</lastmod><priority>${r}</priority></url>`).join('\n')}\n</urlset>\n`);
console.log(n, 'pages,', urls.length, 'sitemap urls');
