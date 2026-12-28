#!/usr/bin/env node
// Open data export: reads the map's data/*.js files and writes data/open/.
//
//   node tools/build_open_data.js           write the files, then check them
//   node tools/build_open_data.js --check   check the files on disk against the source, write nothing
//
// Writes places.geojson, places.csv, ghat-roads.geojson, ghat-roads.csv and datapackage.json.
// No dependencies. The output is the same for the same input, so a re-run with no
// data change gives no diff.
//
// What is left out on purpose (see data/open/README.md, "Licence and attribution"):
//   - the prose notes and fact-file text (written from Wikipedia and other sources),
//   - the photos (each has its own author and licence, see data/photos.js),
//   - the machine-made Malayalam translations of prose.
// Only facts are exported: names, coordinates, types, heights, sourced figures and source links.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');

// ---- Release settings: the owner edits these -------------------------------------------
const VERSION = '1.1.0';            // version of the open data; bump when the files change
const RELEASED = '2026-12-28';      // date of this version
// Licence of the parts the project made itself (place table, road facts). null = not chosen yet.
// Once chosen, set for example { name: 'CC-BY-4.0', path: 'https://creativecommons.org/licenses/by/4.0/', title: 'Creative Commons Attribution 4.0' }
const OWN_LICENCE = null;
// -----------------------------------------------------------------------------------------

const ROOT = path.join(__dirname, '..'), DATA = path.join(ROOT, 'data'), OUT = path.join(DATA, 'open');
const SITE = 'https://laequee.github.io/western-ghats-3d/', REPO = 'https://github.com/Laequee/western-ghats-3d';
const CHECK_ONLY = process.argv.includes('--check');

// ---- Load the data files the same way the page does (they set globals on window) ---------
function load() {
  const w = {}; w.window = w; const ctx = vm.createContext(w);
  // order matters: tourist.js pushes into WG_PLACES, facts_places.js merges into WG_FACTS
  for (const f of ['places', 'tourist', 'facts', 'facts_places', 'native', 'ml', 'churam'])
    vm.runInContext(fs.readFileSync(path.join(DATA, f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
  return { P: w.WG_PLACES, F: w.WG_FACTS || {}, N: w.WG_NATIVE || {}, ML: w.WG_ML || {}, C: w.WG_CHURAM };
}

const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');   // same rule as app.js, so #slug opens the place on the map

// '2,695 m' | 'about 1,070 m' | 'drop 200 m' | 'drop about 200 m' | '35 m dam'
// A bare figure is a height above sea level for the hand-made places, hill stations and viewpoints.
// For other tourist places it can also be the height of the thing itself (a rock, a tower), so it is left unspecified.
function height(p) {
  const h = p.h, none = { m: null, kind: null, approx: null };
  if (!h) return none;
  const m = /(\d[\d,]*)\s*m\b/.exec(h);
  if (!m) return none;
  const asl = p.t !== 'spot' || p.cat === 'hillstation' || p.cat === 'viewpoint';
  return { m: +m[1].replace(/,/g, ''), kind: /^drop\b/.test(h) ? 'drop' : /\bdam$/.test(h) ? 'dam' : asl ? 'elevation' : 'unspecified', approx: /\babout\b/.test(h) };
}

// ---- Field lists: one place for the CSV column order and the datapackage schema -----------
const PLACE_FIELDS = [
  ['id', 'string', 'Stable identifier: the place name in lower case with every run of other characters turned into a hyphen. Also the map link fragment.'],
  ['name', 'string', 'Name in English, as shown on the map.'],
  ['type', 'string', 'Kind of place: region, peak, pass, hill, falls, dam, heritage, river, city or spot (a tourist place).'],
  ['category', 'string', 'For type "spot" only: beach, hillstation, waterfall, lake, wildlife, temple, fort, heritage, viewpoint or nature.'],
  ['state', 'string', 'Indian state(s) or union territory, comma-separated. Empty for regions that span many states.'],
  ['lon', 'number', 'Longitude, decimal degrees east, WGS 84.'],
  ['lat', 'number', 'Latitude, decimal degrees north, WGS 84.'],
  ['height_m', 'integer', 'Height in metres, read from height_label. What it measures is in height_kind.'],
  ['height_kind', 'string', 'elevation (metres above sea level), drop (height of a waterfall), dam (height of a dam wall) or unspecified (a tourist place where the figure may be the height of the thing itself; read height_label and the sources).'],
  ['height_approx', 'boolean', 'true when the source figure is given as "about".'],
  ['height_label', 'string', 'The height exactly as the map shows it, for example "2,695 m" or "drop 200 m".'],
  ['aliases', 'string', 'Other and older names as search keywords, space-separated. Names of more than one word are not delimited.'],
  ['name_ml', 'string', 'Name in Malayalam, where there is one.'],
  ['name_ml_source', 'string', 'wikidata (a Wikidata label, CC0) or machine (machine translation by this project, not checked by a native speaker).'],
  ['names_local', 'string', 'Names in local scripts from Wikidata labels, as lang=name pairs joined by "; " (BCP 47 language codes). An object in the GeoJSON.'],
  ['figures_disputed', 'boolean', 'true when the project found that sources disagree on a headline figure for this place (area, height or length).'],
  ['sources', 'string', 'Web pages the project read for this place, space-separated URLs. An array in the GeoJSON.'],
  ['url', 'string', 'Link that opens the place on the 3D map.'],
];
const ROAD_FIELDS = [
  ['id', 'string', 'Stable identifier, made from the name like the place ids.'],
  ['name', 'string', 'Name in English.'],
  ['name_ml', 'string', 'Name in Malayalam, from Malayalam Wikipedia and Kerala news usage.'],
  ['alt_names', 'string', 'Other names, joined by "; ". An array in the GeoJSON.'],
  ['road_number', 'string', 'Highway number, where a source gives one (NH = national highway, SH = state highway).'],
  ['state', 'string', 'State or states the drawn line lies in, comma-separated, the state of the foot first.'],
  ['districts', 'string', 'Districts the line lies in or ends on the boundary of, foot first, joined by "; ". Districts outside Kerala carry the state in brackets.'],
  ['districts_ml', 'string', 'The same districts in Malayalam (machine translation).'],
  ['foot', 'string', 'Place at the low end of the road.'],
  ['foot_ml', 'string', 'The same in Malayalam (machine translation).'],
  ['top', 'string', 'Place at the high end of the road.'],
  ['top_ml', 'string', 'The same in Malayalam (machine translation).'],
  ['connects', 'string', 'What the road joins, in a short phrase.'],
  ['foot_lon', 'number', 'Longitude of the first point of the line, decimal degrees, WGS 84.'],
  ['foot_lat', 'number', 'Latitude of the first point of the line.'],
  ['top_lon', 'number', 'Longitude of the last point of the line.'],
  ['top_lat', 'number', 'Latitude of the last point of the line.'],
  ['length_km', 'number', 'Driving distance along the line in kilometres, from the OSRM route. Not a surveyed length.'],
  ['hairpins', 'integer', 'Number of hairpin bends, only where a source states one count. Empty means no reliable count was found, not zero.'],
  ['top_elevation_m', 'integer', 'A published height in metres above sea level of the place named in top_elevation_of. It is not the SRTM height where the line ends (elev_end_m) and can differ from it by 200 m. Empty where no source gives one.'],
  ['top_elevation_of', 'string', 'The place the published height is given for (a pass, a town or a hill station).'],
  ['top_elevation_note', 'string', 'Where top_elevation_m and elev_end_m differ by more than 50 m: one or two sentences on why.'],
  ['elev_start_m', 'integer', 'SRTM height at the first point of the line, metres.'],
  ['elev_end_m', 'integer', 'SRTM height at the last point of the line, metres.'],
  ['elev_min_m', 'integer', 'Lowest of the 100 SRTM samples, metres.'],
  ['elev_max_m', 'integer', 'Highest of the 100 SRTM samples, metres.'],
  ['climb_m', 'integer', 'Total climb in metres from foot to top: the sum of every rise of 20 m or more in the SRTM samples.'],
  ['elevation_profile_m', 'string', '100 SRTM 30 m heights in metres at even spacing along the line, foot to top, space-separated. An array in the GeoJSON.'],
  ['caution', 'string', 'Hazards and closures reported in the news, summarised by this project. Each sentence carries the date of its event or report. A record of past reports, not a live status. Empty means none was found.'],
  ['caution_as_of', 'string', 'Date (YYYY-MM-DD) of the newest news report the caution uses. It differs from road to road and can be years old.'],
  ['caution_checked', 'string', 'Date (YYYY-MM-DD) the sources of the caution were last read and newer reports searched for.'],
  ['vertices', 'integer', 'Number of points in the line in ghat-roads.geojson.'],
  ['sources', 'string', 'Web pages the facts were read from, space-separated URLs. An array in the GeoJSON.'],
];

// ---- Build ---------------------------------------------------------------------------------
function build() {
  const { P, F, N, ML, C } = load();
  const mlNames = ML.names || {};
  const places = P.map(p => {
    const h = height(p), nat = N[p.n] || [], f = F[p.n] || {};
    const wd = nat.find(x => x[1] === 'ml'), mlName = wd ? wd[0] : (mlNames[p.n] || null);
    const local = {}; for (const [name, lang] of nat) if (!(lang in local)) local[lang] = name;
    return {
      id: slug(p.n), name: p.n, type: p.t, category: p.cat || null, state: p.s || null, lon: p.lon, lat: p.lat,
      height_m: h.m, height_kind: h.kind, height_approx: h.approx, height_label: p.h || null, aliases: p.alt || null,
      name_ml: mlName, name_ml_source: mlName ? (wd ? 'wikidata' : 'machine') : null,
      names_local: Object.keys(local).length ? local : null,
      figures_disputed: !!f.est, sources: f.sources || [], url: SITE + '#' + slug(p.n),
    };
  });
  const roads = C.map(c => {
    const m = c.m || {}, L = c.line, E = c.el;
    return {
      id: slug(c.n), name: c.n, name_ml: c.ml || null, alt_names: c.alt ? c.alt.split(/,\s*/) : [], road_number: c.road || null,
      state: c.s || null, districts: c.dist || [], districts_ml: m.dist || [], foot: c.foot, foot_ml: m.foot || null, top: c.top, top_ml: m.top || null,
      connects: c.con || null, foot_lon: L[0][0], foot_lat: L[0][1], top_lon: L[L.length - 1][0], top_lat: L[L.length - 1][1],
      length_km: c.km, hairpins: c.hp == null ? null : c.hp, top_elevation_m: c.topE == null ? null : c.topE, top_elevation_of: c.topOf || null, top_elevation_note: c.topNote || null,
      elev_start_m: E[0], elev_end_m: E[E.length - 1], elev_min_m: Math.min(...E), elev_max_m: Math.max(...E), climb_m: c.up,
      elevation_profile_m: E, caution: c.warn || null, caution_as_of: c.warn ? c.warnAsOf : null, caution_checked: c.warn ? c.warnChecked : null, vertices: L.length, sources: c.src || [],
      _line: L,
    };
  });
  return { places, roads };
}

const bbox = pts => { let w = 180, s = 90, e = -180, n = -90; for (const [x, y] of pts) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; } return [w, s, e, n]; };

function geojsonPlaces(places) {
  const feats = places.map(p => { const { lon, lat, ...props } = p; return { type: 'Feature', id: p.id, geometry: { type: 'Point', coordinates: [lon, lat] }, properties: props }; });
  return fc('Places of the Western Ghats, the Deccan and India', bbox(places.map(p => [p.lon, p.lat])), feats);
}
function geojsonRoads(roads) {
  const feats = roads.map(r => {
    const { _line, foot_lon, foot_lat, top_lon, top_lat, vertices, ...props } = r;
    return { type: 'Feature', id: r.id, bbox: bbox(_line), geometry: { type: 'LineString', coordinates: _line }, properties: props };
  });
  return fc('Ghat roads (churam) of Kerala', bbox(roads.flatMap(r => r._line)), feats);
}
// One feature per line keeps the files readable in a diff and in a text editor.
function fc(name, bb, feats) {
  return '{\n"type": "FeatureCollection",\n"name": ' + JSON.stringify(name) + ',\n"version": ' + JSON.stringify(VERSION) +
    ',\n"bbox": ' + JSON.stringify(bb) + ',\n"features": [\n' + feats.map(f => JSON.stringify(f)).join(',\n') + '\n]\n}\n';
}

const cell = v => { if (v == null) return ''; const s = String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
function csv(fields, rows, flat) {
  return fields.map(f => f[0]).join(',') + '\n' + rows.map(r => { const o = flat(r); return fields.map(f => cell(o[f[0]])).join(','); }).join('\n') + '\n';
}
const flatPlace = p => ({ ...p, names_local: p.names_local ? Object.entries(p.names_local).map(([l, n]) => l + '=' + n).join('; ') : null, sources: p.sources.join(' ') });
const flatRoad = r => ({ ...r, alt_names: r.alt_names.join('; '), districts: r.districts.join('; '), districts_ml: r.districts_ml.join('; '), elevation_profile_m: r.elevation_profile_m.join(' '), sources: r.sources.join(' ') });

function datapackage(files, places, roads) {
  const stat = name => ({ bytes: Buffer.byteLength(files[name]), hash: 'sha256:' + crypto.createHash('sha256').update(files[name]).digest('hex') });
  const schema = (fields, enums) => ({
    fields: fields.map(([name, type, description]) => {
      const f = { name, type, description };
      if (name === 'id' || name === 'name') f.constraints = { required: true, unique: true };
      if (name === 'lon' || name === 'lat' || /_(lon|lat)$/.test(name)) f.constraints = { required: true };
      if (enums[name]) f.constraints = { enum: enums[name] };
      return f;
    }), primaryKey: 'id', missingValues: [''],
  });
  const dialect = { delimiter: ',', lineTerminator: '\n', quoteChar: '"', doubleQuote: true, header: true };
  const odbl = [{ name: 'ODbL-1.0', path: 'https://opendatacommons.org/licenses/odbl/1-0/', title: 'Open Database License 1.0 (road lines and their end points are from OpenStreetMap, © OpenStreetMap contributors)' }];
  const srcPlaces = [
    { title: 'Web pages listed in the sources field of each place (mostly English Wikipedia, also UNESCO, Britannica, NCERT and government sites)' },
    { title: 'Wikidata labels (CC0) for names_local and for name_ml where name_ml_source is wikidata', path: 'https://www.wikidata.org/' },
  ];
  const srcRoads = [
    { title: 'Road lines: OpenStreetMap, routed by the OSRM demo server', path: 'https://www.openstreetmap.org/copyright' },
    { title: 'Heights along the road: NASA SRTM 30 m (public domain), read through Open Topo Data', path: 'https://www.opentopodata.org/datasets/srtm/' },
    { title: 'Road facts and cautions: the web pages listed in the sources field of each road' },
  ];
  const own = OWN_LICENCE ? { licenses: [OWN_LICENCE] } : {};
  const pk = { name: 'western-ghats-3d-open-data', title: 'Western Ghats 3D Map: open data', version: VERSION, created: RELEASED + 'T00:00:00Z',
    description: places.length + ' places of the Western Ghats, the Deccan and India (peaks, passes, waterfalls, dams, rivers, landforms, cities and tourist places) and ' + roads.length +
      ' ghat roads of Kerala with their route lines and height profiles. The facts behind the Western Ghats 3D Map, without its prose notes and photos.',
    homepage: SITE + 'data.html', keywords: ['Western Ghats', 'Deccan Plateau', 'India', 'Kerala', 'ghat roads', 'churam', 'gazetteer', 'places', 'GeoJSON', 'Malayalam'],
    contributors: [{ title: 'Laequee', path: 'https://github.com/Laequee', role: 'author' }],
    licenceNote: OWN_LICENCE ? 'Ghat-road lines come from OpenStreetMap and stay under ODbL 1.0. See README.md for attribution.'
      : 'No licence has been chosen yet for the parts this project made itself. Ghat-road lines come from OpenStreetMap and are under ODbL 1.0 whatever is chosen. See README.md, "Licence and attribution".',
    ...own,
    resources: [
      { name: 'places', path: 'places.csv', title: 'Places (table)', format: 'csv', mediatype: 'text/csv', encoding: 'utf-8', profile: 'tabular-data-resource', ...stat('places.csv'), dialect, sources: srcPlaces, ...own,
        schema: schema(PLACE_FIELDS, { type: [...new Set(places.map(p => p.type))], category: [...new Set(places.map(p => p.category).filter(Boolean))], height_kind: ['elevation', 'drop', 'dam', 'unspecified'], name_ml_source: ['wikidata', 'machine'] }) },
      { name: 'places-geojson', path: 'places.geojson', title: 'Places (points)', format: 'geojson', mediatype: 'application/geo+json', encoding: 'utf-8', ...stat('places.geojson'), sources: srcPlaces, ...own,
        description: 'The same ' + places.length + ' places as Point features. Properties are the columns of places.csv without lon and lat; names_local is an object and sources an array.' },
      { name: 'ghat-roads', path: 'ghat-roads.csv', title: 'Ghat roads (table)', format: 'csv', mediatype: 'text/csv', encoding: 'utf-8', profile: 'tabular-data-resource', ...stat('ghat-roads.csv'), dialect, sources: srcRoads, licenses: odbl,
        schema: schema(ROAD_FIELDS, {}) },
      { name: 'ghat-roads-geojson', path: 'ghat-roads.geojson', title: 'Ghat roads (lines)', format: 'geojson', mediatype: 'application/geo+json', encoding: 'utf-8', ...stat('ghat-roads.geojson'), sources: srcRoads, licenses: odbl,
        description: 'The same ' + roads.length + ' roads as LineString features, foot first. Properties are the columns of ghat-roads.csv without the end-point and vertices columns; list columns are arrays.' },
    ] };
  return JSON.stringify(pk, null, 2) + '\n';
}

// ---- Check: read the files back and compare them with the source ---------------------------
function parseCsv(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (ch !== '\r') cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
function check(places, roads) {
  const errs = [], warn = [], ok = (c, m) => { if (!c) errs.push(m); };
  const rd = f => fs.readFileSync(path.join(OUT, f), 'utf8');
  const inIndia = (x, y) => x >= 66 && x <= 99 && y >= 5 && y <= 38;   // lon, lat: a swapped pair fails this for almost all of India
  const src = load();

  // places.geojson
  const gp = JSON.parse(rd('places.geojson'));
  ok(gp.type === 'FeatureCollection' && !('crs' in gp), 'places.geojson: not a plain RFC 7946 FeatureCollection');
  ok(gp.features.length === src.P.length, `places.geojson: ${gp.features.length} features, source has ${src.P.length}`);
  ok(new Set(gp.features.map(f => f.id)).size === gp.features.length, 'places.geojson: ids are not unique');
  gp.features.forEach((f, i) => {
    const p = src.P[i], [x, y] = f.geometry.coordinates;
    ok(f.type === 'Feature' && f.geometry.type === 'Point' && f.geometry.coordinates.length === 2, `places.geojson #${i}: bad feature`);
    ok(f.properties.name === p.n && x === p.lon && y === p.lat, `places.geojson #${i} ${p.n}: name or [lon, lat] differs from the source`);
    ok(inIndia(x, y), `places.geojson ${p.n}: [${x}, ${y}] is outside India as lon, lat`);
    ok(!('note' in f.properties), 'places.geojson: prose note leaked into the export');
    if (p.h) ok(f.properties.height_m > 0, `places.geojson ${p.n}: height "${p.h}" was not parsed`);
  });
  // places.csv
  const cp = parseCsv(rd('places.csv'));
  ok(cp[0].join() === PLACE_FIELDS.map(f => f[0]).join(), 'places.csv: header differs from the field list');
  ok(cp.length - 1 === src.P.length, `places.csv: ${cp.length - 1} rows, source has ${src.P.length}`);
  ok(cp.every(r => r.length === PLACE_FIELDS.length), 'places.csv: a row has the wrong number of cells');
  const ci = n => PLACE_FIELDS.findIndex(f => f[0] === n);
  cp.slice(1).forEach((r, i) => ok(r[ci('name')] === src.P[i].n && +r[ci('lon')] === src.P[i].lon && +r[ci('lat')] === src.P[i].lat, `places.csv row ${i + 1}: differs from the source`));

  // ghat-roads.geojson
  const gr = JSON.parse(rd('ghat-roads.geojson'));
  ok(gr.type === 'FeatureCollection' && !('crs' in gr), 'ghat-roads.geojson: not a plain RFC 7946 FeatureCollection');
  ok(gr.features.length === src.C.length, `ghat-roads.geojson: ${gr.features.length} features, source has ${src.C.length}`);
  ok(new Set(gr.features.map(f => f.id)).size === gr.features.length, 'ghat-roads.geojson: ids are not unique');
  let verts = 0;
  gr.features.forEach((f, i) => {
    const c = src.C[i], L = f.geometry.coordinates; verts += L.length;
    ok(f.geometry.type === 'LineString' && L.length >= 2 && L.length === c.line.length, `ghat-roads.geojson ${c.n}: line has ${L.length} points, source has ${c.line.length}`);
    ok(L.every((q, k) => q.length === 2 && q[0] === c.line[k][0] && q[1] === c.line[k][1] && inIndia(q[0], q[1])), `ghat-roads.geojson ${c.n}: a point differs from the source or is not lon, lat`);
    ok(f.properties.elevation_profile_m.length === c.el.length && f.properties.elevation_profile_m.every(Number.isInteger), `ghat-roads.geojson ${c.n}: bad height profile`);
    ok(f.properties.hairpins === (c.hp == null ? null : c.hp) && f.properties.length_km === c.km, `ghat-roads.geojson ${c.n}: hairpins or length differ`);
    ok(!('note' in f.properties), 'ghat-roads.geojson: prose note leaked into the export');
    const q = f.properties, day = /^\d{4}-\d\d-\d\d$/;
    ok(q.caution ? day.test(q.caution_as_of) && day.test(q.caution_checked) && q.caution_as_of <= q.caution_checked : q.caution_as_of === null && q.caution_checked === null, `ghat-roads.geojson ${c.n}: a caution needs caution_as_of and caution_checked as dates, and no caution needs neither`);
    ok(!q.caution || /\b(19|20)\d\d\b/.test(q.caution), `ghat-roads.geojson ${c.n}: the caution names no year`);
    ok((q.top_elevation_m == null) === (q.top_elevation_of == null), `ghat-roads.geojson ${c.n}: top_elevation_m and top_elevation_of go together`);
    ok(q.top_elevation_m == null || Math.abs(q.top_elevation_m - q.elev_end_m) <= 50 || q.top_elevation_note, `ghat-roads.geojson ${c.n}: published height differs from the SRTM end by more than 50 m without a note`);
    ok(/^(Kerala|Tamil Nadu|Karnataka)(, (Kerala|Tamil Nadu|Karnataka))*$/.test(q.state || ''), `ghat-roads.geojson ${c.n}: state "${q.state}"`);
  });
  // ghat-roads.csv
  const cr = parseCsv(rd('ghat-roads.csv'));
  ok(cr[0].join() === ROAD_FIELDS.map(f => f[0]).join(), 'ghat-roads.csv: header differs from the field list');
  ok(cr.length - 1 === src.C.length, `ghat-roads.csv: ${cr.length - 1} rows, source has ${src.C.length}`);
  ok(cr.every(r => r.length === ROAD_FIELDS.length), 'ghat-roads.csv: a row has the wrong number of cells');

  // datapackage.json
  const dp = JSON.parse(rd('datapackage.json'));
  for (const r of dp.resources) {
    // sizes and hashes are of the files as written and as served (LF line ends); a Windows checkout may have turned them into CRLF
    const buf = Buffer.from(fs.readFileSync(path.join(OUT, r.path), 'utf8').replace(/\r\n/g, '\n'), 'utf8');
    ok(r.bytes === buf.length && r.hash === 'sha256:' + crypto.createHash('sha256').update(buf).digest('hex'), `datapackage.json: size or hash of ${r.path} is stale`);
  }
  // no cell or property may hold a URL with a space (sources are space-separated in the CSV)
  ok([...places, ...roads].every(o => o.sources.every(u => !/\s/.test(u))), 'a source URL contains a space');

  // The hand-written docs should name every field and the current counts.
  const doc = f => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return null; } };
  const readme = doc(path.join(OUT, 'README.md')), page = doc(path.join(ROOT, 'data.html'));
  if (readme) for (const [n] of [...PLACE_FIELDS, ...ROAD_FIELDS]) if (!readme.includes('`' + n + '`')) warn.push('data/open/README.md does not describe the field ' + n);
  for (const [name, text] of [['data/open/README.md', readme], ['data.html', page]]) if (text) {
    if (!new RegExp('\\b' + places.length + ' places').test(text)) warn.push(`${name} does not say "${places.length} places": update the counts`);
    if (!new RegExp('\\b' + roads.length + ' (ghat )?roads').test(text)) warn.push(`${name} does not say "${roads.length} roads": update the counts`);
    if (!text.includes(VERSION)) warn.push(`${name} does not mention version ${VERSION}`);
  }
  return { errs, warn, verts };
}

// ---- Numbers in the hand-written docs -------------------------------------------------------
// data.html and data/open/README.md quote file sizes, point counts and "filled for N roads". They are rewritten here from the files just written,
// so the pages cannot go stale. Each rule is [pattern, replacement]; a rule that matches nothing in either document is an error.
const km2 = (a, b) => { const R = 6371, r = Math.PI / 180, dy = (b[1] - a[1]) * r, dx = (b[0] - a[0]) * r, h = Math.sin(dy / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dx / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
function docRules(places, roads) {
  const size = f => Math.round(Buffer.byteLength(fs.readFileSync(path.join(OUT, f), 'utf8').replace(/\r\n/g, '\n')) / 1000);
  const v = roads.map(r => r.vertices), all = v.reduce((a, b) => a + b, 0), num = n => n.toLocaleString('en-US');
  const short = roads.map(r => { let d = 0; for (let i = 1; i < r._line.length; i++) d += km2(r._line[i - 1], r._line[i]); return (1 - d / r.length_km) * 100; });
  const lo = Math.max(1, Math.floor(Math.min(...short))), hi = Math.ceil(Math.max(...short));
  const newest = roads.filter(r => r.caution).map(r => r.caution_as_of).sort(), checked = [...new Set(roads.filter(r => r.caution).map(r => r.caution_checked))].sort().pop();
  const outside = roads.filter(r => r.state !== 'Kerala').length;
  const rules = ['places.geojson', 'places.csv', 'ghat-roads.geojson', 'ghat-roads.csv', 'datapackage.json'].map(f =>
    [new RegExp('(href="data/open/' + f.replace('.', '\\.') + '" download>[^\\n]*<td class="n">)\\d+ kB'), '$1' + size(f) + ' kB', 'html']);
  rules.push(
    [/line of \d+ to \d+ points/, `line of ${Math.min(...v)} to ${Math.max(...v)} points`, 'html'],
    [/[\d,]+ to [\d,]+ points a road and [\d,]+ in all/, `${num(Math.min(...v))} to ${num(Math.max(...v))} points a road and ${num(all)} in all`, 'md'],
    [/(is|it is) (?:up to about \d+%|about \d+% to \d+%) shorter/g, `$1 about ${lo}% to ${hi}% shorter`, 'both'],
    [/(Version )\d+\.\d+\.\d+/, '$1' + VERSION, 'both'], [/(\(version |version |version      = \{)\d+\.\d+\.\d+/g, '$1' + VERSION, 'both'],
    [/(Empty for )\d+( roads?\.)/, `$1${roads.filter(r => !r.road_number).length}$2`, 'md'],
    [/(`top_elevation_m`[^\n]*Filled for )\d+( roads)/, `$1${roads.filter(r => r.top_elevation_m != null).length}$2`, 'md'],
    [/(`caution` \|[^\n]*Filled for )\d+( roads)/, `$1${roads.filter(r => r.caution).length}$2`, 'md'],
    [/(newest report used for any road is dated )\d{4}-\d\d-\d\d( and the oldest )\d{4}-\d\d-\d\d(; the sources were last read on )\d{4}-\d\d-\d\d/, `$1${newest[newest.length - 1]}$2${newest[0]}$3${checked}`, 'both'],
    [/\d+( of the \d+ lines lie partly or wholly outside Kerala)/, outside + '$1', 'both']);
  return rules;
}
function syncDocs(places, roads, write) {
  const stale = [];
  for (const [f, kind] of [[path.join(ROOT, 'data.html'), 'html'], [path.join(OUT, 'README.md'), 'md']]) {
    let t; try { t = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
    const was = t;
    for (const [re, to, where] of docRules(places, roads)) { if (where !== 'both' && where !== kind) continue; if (!re.test(t)) { stale.push(`${path.basename(f)}: nothing matches ${re}`); continue; } re.lastIndex = 0; t = t.replace(re, to); }
    if (t !== was) { if (write) { fs.writeFileSync(f, t, 'utf8'); console.log('updated the numbers in ' + path.relative(ROOT, f)); } else stale.push(`${path.basename(f)}: numbers differ from the files (run node tools/build_open_data.js)`); }
  }
  return stale;
}

// ---- Run -----------------------------------------------------------------------------------
const { places, roads } = build();
if (new Set(places.map(p => p.id)).size !== places.length) { console.error('Two places share an id (slug).'); process.exit(1); }
if (!CHECK_ONLY) {
  const files = {
    'places.geojson': geojsonPlaces(places), 'places.csv': csv(PLACE_FIELDS, places, flatPlace),
    'ghat-roads.geojson': geojsonRoads(roads), 'ghat-roads.csv': csv(ROAD_FIELDS, roads, flatRoad),
  };
  files['datapackage.json'] = datapackage(files, places, roads);
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, text] of Object.entries(files)) { fs.writeFileSync(path.join(OUT, name), text, 'utf8'); console.log('wrote data/open/' + name.padEnd(20), (Buffer.byteLength(text) / 1024).toFixed(1).padStart(7) + ' kB'); }
}
const docErrs = syncDocs(places, roads, !CHECK_ONLY);
const { errs, warn, verts } = check(places, roads);
errs.push(...docErrs);
const count = (a, k) => a.reduce((o, x) => { o[x[k]] = (o[x[k]] || 0) + 1; return o; }, {});
console.log(`places: ${places.length}  by type: ${JSON.stringify(count(places, 'type'))}`);
console.log(`  with height: ${places.filter(p => p.height_m != null).length}  with Malayalam name: ${places.filter(p => p.name_ml).length} (${JSON.stringify(count(places.filter(p => p.name_ml), 'name_ml_source'))})  with a local-script name: ${places.filter(p => p.names_local).length}  disputed figures: ${places.filter(p => p.figures_disputed).length}`);
console.log(`ghat roads: ${roads.length}  line points: ${verts}  with hairpin count: ${roads.filter(r => r.hairpins != null).length}  with sourced top height: ${roads.filter(r => r.top_elevation_m != null).length}  with caution: ${roads.filter(r => r.caution).length}`);
for (const w of warn) console.log('warning: ' + w);
if (errs.length) { for (const e of errs.slice(0, 40)) console.error('ERROR: ' + e); console.error(errs.length + ' error(s)'); process.exit(1); }
console.log('check passed: valid JSON, coordinates are [lon, lat], counts and values match the source');
