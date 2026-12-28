# Western Ghats 3D Map: the Ghats, the Deccan and India

An interactive 3D terrain atlas of peninsular India: the Western Ghats, the Deccan Plateau, the Eastern Ghats and both coasts, built from real elevation data and running in any modern browser.

**Live:** https://laequee.github.io/western-ghats-3d/ · [All places, A to Z](https://laequee.github.io/western-ghats-3d/places/)

![All of India with its plateaus](docs/india.png)

![Landform regions over the satellite view](docs/landforms.png)

![Satellite view: the monsoon chapter](docs/satellite.png)

## What you can do

- **A curved Earth.** The map sits on the true curve of the Earth, with the rest of Asia and the Indian Ocean around it in NASA Blue Marble imagery. Zoom out and the horizon bends away into haze, as it does from orbit. Turn it off under Layers → Earth curve.
- **Named rivers.** Twelve major rivers, from the Indus to the Kaveri, are labelled, searchable and open a card; search also knows older and other names (Bombay, Madras, Cauvery, Kanchenjunga).
- **Fact files and photos.** Every place, from the big plateaus to single peaks, dams and cities, has its own fact file (where it is, height, people, climate, wildlife, history, how to get there, with sources) and one or two photos from Wikimedia Commons. Photos are under free licences (CC BY, CC BY-SA, CC0 or public domain); the author and licence of each are shown on the card. `tools/build_photos.py` fetches and checks them.
- **Plan a trip.** The *Trip* tab lets anyone plan a road trip across South India. Tick places from about 235 tourist places (beaches, hill stations, waterfalls, temples, forts, wildlife parks, viewpoints and ghat roads in Kerala, Karnataka, Tamil Nadu, Goa, the Maharashtra Ghats, Andhra Pradesh and Telangana), or tap *+ Add to trip* on any card, or tap the map for a custom point. The first stop is the start and the last is the end, unless *Return to start* makes it a round trip; *Best order* sorts the stops in between. The route follows real roads (OpenStreetMap data via the OSRM demo server) and is draped on the 3D terrain, split into days by a daily distance limit, with a height profile for each day, Google Maps links, a GPX download and a share link. When the routing service cannot be reached, the planner falls back to straight-line estimates and says so. An example loads a Kerala hills and coast motorcycle ride.
- **All of India.** The detailed Western Ghats and Deccan sit inside a lighter terrain and satellite map of the whole country, with the Himalaya, the Northern Plains, the Thar and the Northeast. Areas outside India are muted. Press *All of India* in Layers to see it whole.
- **Plateaus made plain.** The key groups landforms into plateaus (warm colours: raised, mostly flat land), mountains and plains, and opens with a real cross-section across south India that shows what a plateau is. Each plateau label gives its typical height, worked out from the terrain: Deccan, Maharashtra, Mysore, Telangana, Malwa, Bundelkhand, Baghelkhand, Chota Nagpur and Meghalaya.
- **See the landforms.** The Western Ghats, Deccan Plateau (with its sub-regions, the higher Mysore Plateau and the Telangana Plateau), Eastern Ghats, both coastal plains and the Satpura Range are shaded on the terrain in their own colours. Hover the key to light one up, click it to fly there. Tapping any point says which landform it is in. The regions are worked out from the terrain (crest line, height, distance from the coast) plus hand-drawn outlines for the broken Eastern Ghats, so their edges are approximate.
- **Satellite view.** A cloud-free Sentinel-2 mosaic draped on the 3D terrain. It is the default view, with sharper imagery (~170 m) streaming in as you zoom. The monsoon story chapter uses it to show green windward forest against the dry rain-shadow plateau.

- **Tap anything.** Every peak, pass, waterfall, dam, park and city opens an infographic card with a short note, a live west–east cross-section through that point, and stats measured from the terrain:
  - elevation
  - local relief within 10 km
  - steepest slope nearby
  - distance to the Arabian Sea
  - which side of the Ghats crest the point drains to

  Tap empty terrain to get the same card for any spot.
- **Watch how it was made.** The Story button plays a 3 minute narrated, animated film: India and Madagascar as one land, the tear, the hot spot and its lava, and sixty million years of rain. It is also a page of its own at `origin/`. From its last card you can take the guided flight below.
- **Read the story.** Scroll through 14 chapters. The camera is scrubbed by your scroll position: it holds still while you read, then glides to the next view as the next chapter comes in, with the sea level blending between chapters too. The tour runs along the range from the Satpura to Kanyakumari and across to the Eastern Ghats, switching layers to make each point (slope on the Sahyadri scarp, a 100 m sea-level rise on the Konkan, contours on the Nilgiris).
- **Explore freely:**
  - Zoom towards the cursor: the point under it stays put, with mouse wheels, trackpads and pinch each tuned separately; double-click to fly in.
  - On phones the map fills the screen and the panel and place cards are sheets you drag up and down. One finger moves the map, pinch zooms, two fingers up or down tilt, a twist turns, and a double-tap zooms in.
  - Long flights arc out and back in (zoom out, travel, zoom in), so you never lose your place.
  - Fly with the keyboard: `W` `A` `S` `D` or arrows to move, `Q` `E` to turn, `R` `F` to tilt, `+` `-` to zoom.
  - The camera never dips into the terrain, and a new flight picks up from the speed of the last one.
  - The map draws only when something changes, so a still view uses almost no power.
  - Detail tiles (~450 m) stream in as you zoom.
  - Vertical exaggeration lowers itself automatically close up.
  - Colour by elevation, slope, plain relief or contours.
  - Move the sun, raise the sea, and toggle rivers, state lines and haze.
- **Cross-sections.** Click two points for an elevation profile with distance, high point and total climb, or use one of the ready-made sections.
- **Share a place.** Links like `#palghat-gap` or `#anamudi` open straight to that card; `#story` opens the story.

On a phone, one finger scrolls the page and two fingers move the map. The card and the story slide up from the bottom.

<p><img src="docs/card.png" width="62%" alt="Place card for Anamudi"> <img src="docs/phone.png" width="30%" alt="Phone layout"></p>

**Ghat roads (ചുരം):** 18 roads that climb the Ghats in and around Kerala are drawn on the terrain. Each has a card with its hairpins, length, climb, a climb profile, cautions reported in the news, and a Google Maps link. Road lines come from OpenStreetMap (via OSRM), heights from SRTM 30 m (via Open Topo Data), and the facts and their sources are in `data/churam.js`. Road conditions change: always check the current status before travelling. Each road also has its own page under [`roads/`](https://laequee.github.io/western-ghats-3d/roads/).

**Open data:** the facts behind the map are free to download in standard formats: 400 places as GeoJSON and CSV, and the 18 ghat roads as GeoJSON lines with height profiles, with a data dictionary and a Frictionless data package. See the [open data page](https://laequee.github.io/western-ghats-3d/data.html) and [`data/open/`](data/open/). The files are generated by `node tools/build_open_data.js`. Road lines are © OpenStreetMap contributors (ODbL). To cite the project, use "Cite this repository" on GitHub or `CITATION.cff`. To report a change, see `CONTRIBUTING.md`.

**മലയാളം:** the map has a Malayalam mode (button beside Story, or add `?lang=ml`). Place names, detail cards, fact files, the guided flight and the origin film with its narrator are in Malayalam. The trip planner's stops stay in English. The translation is machine-made; corrections are welcome as issues or pull requests (`data/ml.js`, `origin/ml.js`).

## Run it

No build step and no server needed: clone the repo and open `index.html` in a browser. All data loads through plain `<script>` tags, so it works from `file://` too.

```
git clone https://github.com/Laequee/western-ghats-3d.git
cd western-ghats-3d
start index.html        # or open / xdg-open
```

## Project layout

| Path | What it is |
| --- | --- |
| `index.html` | Page layout and styles |
| `app.js` | All the behaviour (three.js r128 from cdnjs, plain script) |
| `data/places.js` | Places and their notes. **Edit this to add or correct places.** |
| `data/story.js` | Story chapters: text, camera view, layers. **Edit this to improve the story.** |
| `data/overview.js` | 0.02° (~2.2 km) elevation grid for the whole area |
| `data/t_<lat>_<lon>.js` | 157 detail tiles, 1°×1° at 0.004° (~450 m) |
| `data/overlay.js` | Rivers, lakes and state boundaries |
| `data/facts.js` | Fact files for the landform cards, with sources. **Edit this to correct a figure.** |
| `data/context.js`, `data/sat_context.js` | All of India at 0.05°, with a country mask |
| `data/world.js`, `data/sat_world.js` | The world backdrop, 10–150° E and 40° S–80° N at 0.25°, with Blue Marble imagery |
| `data/sat_overview.js`, `data/s_<lat>_<lon>.js` | Satellite imagery: one overview and 157 detail textures, as JPEG data URLs |
| `tools/` | Scripts that rebuild the data, plus a click-through UI test |

## Contributing

Corrections and additions are welcome, especially to `data/places.js` and `data/story.js`:

- Keep notes short (one to three sentences) and stick to well-established facts. Add a source in your pull request description.
- Coordinates are decimal degrees. Peak cards snap to the highest point within about 3 km, so a close position is enough.
- New place types need an entry in `CAT` in `app.js`.

## Rebuilding the data

Python 3 with `numpy` and `Pillow`:

```
python tools/fetch_tiles.py tiles9          # ~410 zoom-9 terrain tiles, ~33 MB
mkdir ne && cd ne
curl -LO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_rivers_lake_centerlines.geojson
curl -LO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces_lines.geojson
curl -LO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_lakes.geojson
cd ..
python tools/build_data.py .                # writes data/overview.js, data/overlay.js, data/t_*.js
```

All-India context layer (terrain, satellite, national outline, and rivers and state lines for the whole country; it rewrites `data/overlay.js`):

```
python tools/build_context.py <workdir> data <natural-earth dir>
```

World backdrop (terrain from the same Terrarium tiles at zoom 5, imagery from NASA Blue Marble via NASA GIBS):

```
python tools/build_world.py <workdir> data
```

Satellite imagery (after the terrain build, since it reads the tile list from `data/overview.js`):

```
python tools/fetch_sat.py sat10              # ~1,575 Sentinel-2 cloudless tiles, ~19 MB
python tools/build_sat.py sat10 data         # writes data/sat_overview.js, data/s_*.js
```

To widen or move the area, change `W, E, S, N` at the top of all four scripts.

UI test (needs `pip install playwright` and Chrome): serve the folder with `python -m http.server`, then run `python tools/ui_test.py http://127.0.0.1:8000/index.html out/`.

## Accuracy notes

- Heights are stretched so the terrain reads at any zoom. When the stretch is strong, heights above 2,500 m are compressed and the stretch eases off over high ground, so the Himalaya stay recognisable instead of turning into needles. Set the exaggeration by hand under Layers for a true-shape view (no compression at 3× or less).

- Heights come from a resampled grid, so summits read lower than surveyed heights, often by a few hundred metres. Peak cards show the surveyed height next to the model summit.
- The crest-side line on each card is an estimate from the terrain: the highest ground within about 175 km inland of the west coast at that latitude. It is not a surveyed watershed.
- State lines are Natural Earth's 1:10m boundaries, for orientation only.

## Data and credits

- Continent positions in the film: [GPlates Web Service](https://gws.gplates.org/), plate model of Müller et al. 2019. The cut-away blocks are diagrams, not to scale.
- Film narration: [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) text-to-speech (Apache-2.0). The music is generated in the browser.
- Malayalam narrator: Microsoft Edge neural voice `ml-IN-SobhanaNeural`, generated with [edge-tts](https://github.com/rany2/edge-tts).

- **Elevation:** [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (Mapzen / Tilezen). Sources include SRTM (NASA, USGS), GMTED2010 and ETOPO1; see [the full attribution list](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- **Satellite imagery:** [Sentinel-2 cloudless](https://s2maps.eu) by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0. The 2016 mosaic is used because later years carry a non-commercial licence.
- **World backdrop imagery:** [NASA Blue Marble Next Generation](https://visibleearth.nasa.gov/collection/1484/blue-marble) (public domain), served by [NASA GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api).
- **Fact files:** NCERT Class XI *India: Physical Environment*, UNESCO, GSI, WMO, Ramsar and the other sources listed on each card.
- **All-India imagery colour balance:** north of the peninsula, broad colour from [NASA Blue Marble Next Generation](https://visibleearth.nasa.gov/collection/1484/blue-marble) (public domain) via NASA GIBS, to remove haze seams in the 2016 Sentinel mosaic.
- **National boundary:** Natural Earth `admin_0_countries_ind`, India's official point of view.
- **Rivers, lakes, state lines:** [Natural Earth](https://www.naturalearthdata.com/), public domain.
- **3D:** [three.js](https://threejs.org/) r128 (MIT).
- **Local-script names:** [Wikidata](https://www.wikidata.org/) labels (CC0), matched through each place's cited Wikipedia article and checked by name and distance. Rebuild with `python tools/build_native.py`.
- **Fonts:** Newsreader, Hanken Grotesk and Geist Mono from Google Fonts (OFL).

## Inspiration

- Google Earth: keyboard flying, and keeping the camera above the ground.
- Mapbox GL `flyTo`, after van Wijk & Nuij's *Smooth and efficient zooming and panning* (2003): the zoom-out-and-in flight arc.
- Scroll-scrubbed product pages and the Mapbox storytelling template: chapters that drive the camera.

Why not Google satellite imagery? The Google Maps Platform terms do not allow tiles to be downloaded, cached or used outside Google's own map services, which a bundled open-source project would need.

## Licence

Code is MIT-licensed (see `LICENSE`). The derived data files keep the terms of their sources listed above.
