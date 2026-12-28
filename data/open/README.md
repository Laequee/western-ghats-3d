# Western Ghats 3D Map: open data

Version 1.1.0, 28 December 2026. Web page: https://laequee.github.io/western-ghats-3d/data.html

The facts behind the [Western Ghats 3D Map](https://laequee.github.io/western-ghats-3d/) in standard formats: 400 places of the Western Ghats, the Deccan and India, and 18 ghat roads of Kerala with their route lines and height profiles.

| File | What it is | Format |
| --- | --- | --- |
| `places.geojson` | 400 places as points | GeoJSON ([RFC 7946](https://datatracker.ietf.org/doc/html/rfc7946)) |
| `places.csv` | The same 400 places as a table | CSV, UTF-8, comma, header row |
| `ghat-roads.geojson` | 18 ghat roads as lines, with their height profiles | GeoJSON (RFC 7946) |
| `ghat-roads.csv` | The same 18 roads as a table, without the lines | CSV, UTF-8, comma, header row |
| `datapackage.json` | Machine-readable description of the four files: every column, its type, file sizes and SHA-256 hashes | [Frictionless Data Package](https://datapackage.org/) |

**These files are generated.** Do not edit them by hand. Correct the source in `data/*.js`, then run `node tools/build_open_data.js` from the repo root. See [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Conventions

- Coordinates are WGS 84 decimal degrees. In GeoJSON the order is `[longitude, latitude]`, as RFC 7946 requires. In the CSV files they are separate `lon` and `lat` columns.
- Heights are metres. Distances are kilometres.
- An empty CSV cell, or `null` in GeoJSON, means "not known" or "does not apply". It never means zero.
- The CSV files have no byte-order mark. To open them in Excel with the Malayalam and other scripts intact, use Data → From Text/CSV and pick UTF-8.
- List values are arrays in GeoJSON. In CSV they are joined by a space (`sources`, `elevation_profile_m`) or by `; ` (the rest).
- `id` is stable as long as the English name is. `https://laequee.github.io/western-ghats-3d/#<id>` opens a place on the map.

## What is left out, and why

- **The prose notes and fact files** shown on the map's cards. They were written from the pages in `sources`, mostly English Wikipedia, so they may count as adaptations of text under CC BY-SA. They stay in `data/places.js`, `data/tourist.js`, `data/facts.js` and `data/facts_places.js`; if you reuse them, treat them as CC BY-SA 4.0 and credit Wikipedia.
- **Photos.** Each has its own author and licence (CC BY, CC BY-SA, CC0 or public domain), listed in `data/photos.js`. They are not part of this dataset.
- **Malayalam translations of prose.** They are machine-made translations of the text above.
- **Terrain and satellite grids.** They are large and are plain copies of their sources; get them from the sources named in the main README.

## places.geojson and places.csv

400 places: 161 chosen and placed by hand for the map, and 239 tourist places researched for the trip planner.

| Field | Type | Unit | Meaning | Where it comes from |
| --- | --- | --- | --- | --- |
| `id` | text | | Stable identifier: the name in lower case, with every run of other characters turned into a hyphen. Unique. | Made from `name` |
| `name` | text | | Name in English, as shown on the map. Unique. | The project |
| `type` | text | | `region`, `peak`, `pass`, `hill`, `falls`, `dam`, `heritage`, `river`, `city` or `spot` (a tourist place) | The project |
| `category` | text | | For `spot` only: `beach`, `hillstation`, `waterfall`, `lake` (lakes, dams and backwaters), `wildlife`, `temple` (any place of worship), `fort` (forts and palaces), `heritage`, `viewpoint` (viewpoints and scenic roads) or `nature` | The project |
| `state` | text | | State(s) or union territory, comma-separated. Empty for the 27 places of type `region` (landforms and seas). | The project, from the sources |
| `lon` | number | degrees east | Longitude, WGS 84. CSV only; in GeoJSON it is the first coordinate. | See "Known limits" |
| `lat` | number | degrees north | Latitude, WGS 84. CSV only; in GeoJSON it is the second coordinate. | See "Known limits" |
| `height_m` | integer | metres | The figure in `height_label` as a number. Filled for 64 places. | Parsed from `height_label` |
| `height_kind` | text | | What `height_m` measures: `elevation` (above sea level), `drop` (a waterfall's fall), `dam` (a dam wall) or `unspecified` | Worked out from `height_label`, `type` and `category` |
| `height_approx` | true/false | | `true` when the figure is given as "about" | Parsed from `height_label` |
| `height_label` | text | | The height exactly as the map shows it, such as `2,695 m` or `drop 200 m` | The pages in `sources` |
| `aliases` | text | | Other and older names, as search keywords separated by spaces | The project |
| `name_ml` | text | | Name in Malayalam. Filled for all 400 places. | See `name_ml_source` |
| `name_ml_source` | text | | `wikidata` (84 places) or `machine` (316 places) | |
| `names_local` | text / object | | Names in local scripts. CSV: `lang=name` pairs joined by `; `. GeoJSON: an object keyed by language code. Filled for 361 places. | [Wikidata](https://www.wikidata.org/) labels, CC0 |
| `figures_disputed` | true/false | | `true` for 72 places where the project found that sources disagree on a headline figure (area, height or length) | The project |
| `sources` | text / array | | Web pages read for this place. Every place has at least one. | The project |
| `url` | text | | Link that opens the place on the 3D map | Made from `id` |

Language codes in `names_local` are BCP 47: `hi` Hindi, `mr` Marathi, `kn` Kannada, `ta` Tamil, `te` Telugu, `ml` Malayalam, `gu` Gujarati, `or` Odia, `bn` Bengali, `as` Assamese, `ne` Nepali, `mni` Meitei.

### Known limits

- **A point is where the map puts its label.** For a peak, dam, waterfall or town that is the place itself. For a region, range, plateau, coast or sea it is a hand-picked point near the middle, not a centroid. For a river it is one point on its course, not the source or the mouth. Do not use these points as outlines.
- **Precision varies.** The 161 hand-placed places are given to one to three decimals, mostly two (about 1 to 10 km). The map snaps peaks to the highest ground within about 3 km, so a close position was enough. The 239 tourist places are given to four decimals (about 10 m), but they were not surveyed.
- **Where each coordinate came from is not recorded.** The hand-placed ones were set by the project. The tourist places were taken from Wikipedia or OpenStreetMap, place by place, and the files do not say which.
- **Heights are the published figures** from the pages in `sources`, not measurements made by this project. For 11 tourist places `height_kind` is `unspecified`: the figure is usually a height above sea level (the forts), but it can be the height of the thing itself (Yana Rocks, 120 m). Read `height_label` and the sources.
- **`aliases` cannot be split reliably.** `Anai Mudi Anaimudi` holds two names, one of them two words long. Use it for search, not for display.
- **Malayalam names marked `machine`** are machine translations that no native speaker has checked. This includes 173 of the 239 tourist places: 73 of those names are the Wikidata Malayalam label or Malayalam Wikipedia title of the same place taken by hand, 47 are such a label with the spelling tidied or a word added, and 53 are transliterations made by this project.
- **Wikidata labels were matched by machine,** through each place's Wikipedia article and then checked by name and distance. A few may belong to a neighbouring thing with the same name (a town for its dam, for example).
- **`sources` are the pages that were read,** not a claim that every value comes from every page. Links were live when read in 2026 and are not re-checked.
- **Coverage is uneven.** The south-west of India is dense. The rest of India has only the major landforms, peaks, passes, rivers and cities. This is a curated list, not a full gazetteer.

## ghat-roads.geojson and ghat-roads.csv

18 ghat roads (ചുരം, churam): the roads that climb the Western Ghats in and around Kerala. Each line runs from the foot to the top.

| Field | Type | Unit | Meaning | Where it comes from |
| --- | --- | --- | --- | --- |
| `id` | text | | Stable identifier, made from the name. Unique. | Made from `name` |
| `name` | text | | Name in English | The project |
| `name_ml` | text | | Name in Malayalam | Malayalam Wikipedia and Kerala news usage |
| `alt_names` | text / array | | Other names | The pages in `sources` |
| `road_number` | text | | Highway number: NH is a national highway, SH a state highway. Empty for 4 roads. | The pages in `sources` |
| `state` | text | | State or states the drawn line lies in, comma-separated, the state of the foot first: `Kerala`, `Tamil Nadu`, `Karnataka`, `Kerala, Tamil Nadu` or `Tamil Nadu, Kerala` | The project, from the pages in `sources` |
| `districts` | text / array | | Districts the line lies in or ends on the boundary of, foot first. Those outside Kerala carry the state in brackets. | The pages in `sources` |
| `districts_ml` | text / array | | The same in Malayalam | Machine translation |
| `foot` | text | | Place at the low end | The project |
| `foot_ml` | text | | The same in Malayalam | Machine translation |
| `top` | text | | Place at the high end | The project |
| `top_ml` | text | | The same in Malayalam | Machine translation |
| `connects` | text | | What the road joins, in a short phrase | The project |
| `foot_lon`, `foot_lat` | number | degrees | First point of the line. CSV only. | OpenStreetMap |
| `top_lon`, `top_lat` | number | degrees | Last point of the line. CSV only. | OpenStreetMap |
| `length_km` | number | km | Driving distance from foot to top along the full route | [OSRM](https://project-osrm.org/) route over OpenStreetMap |
| `hairpins` | integer | count | Number of hairpin bends. Filled for 4 roads only. | The pages in `sources` |
| `top_elevation_m` | integer | metres | A published height above sea level of the place named in `top_elevation_of`. Not the SRTM height where the line ends. Filled for 8 roads. | The pages in `sources` |
| `top_elevation_of` | text | | The place the published height is given for: a pass, a town or a hill station | The project, from the pages in `sources` |
| `top_elevation_note` | text | | Where `top_elevation_m` and `elev_end_m` differ by more than 50 m: why | Written by the project |
| `elev_start_m` | integer | metres | Height at the first point of the line | SRTM 30 m |
| `elev_end_m` | integer | metres | Height at the last point of the line | SRTM 30 m |
| `elev_min_m` | integer | metres | Lowest of the 100 samples | SRTM 30 m |
| `elev_max_m` | integer | metres | Highest of the 100 samples | SRTM 30 m |
| `climb_m` | integer | metres | Total climb from foot to top: the sum of every rise of 20 m or more in the samples | Worked out from the samples |
| `elevation_profile_m` | text / array | metres | 100 heights at even spacing along the line, foot to top | NASA SRTM 30 m, read through [Open Topo Data](https://www.opentopodata.org/datasets/srtm/) |
| `caution` | text | | Hazards and closures reported in the news. Each sentence carries the date of its event or report. Filled for 12 roads. | Written by the project from the news pages in `sources` |
| `caution_as_of` | text | YYYY-MM-DD | Date of the newest news report the caution uses. It differs from road to road and can be years old. Empty where `caution` is empty. | The news pages in `sources` |
| `caution_checked` | text | YYYY-MM-DD | Day the sources of the caution were last read and newer reports searched for | The project |
| `vertices` | integer | count | Number of points in the line. CSV only. | |
| `sources` | text / array | | Web pages the facts were read from | The project |

The geometry of each GeoJSON feature is a `LineString` of `[longitude, latitude]` points, 105 to 900 points a road and 5,594 in all. Each feature also has its own `bbox`.

### Known limits

- **Cautions are a record of past news reports. They are not a live road status.** Each sentence carries the date of its event or report, `caution_as_of` is the date of the newest report used for that road, and `caution_checked` is the day the sources were last read. A road whose `caution_as_of` is more than a year before `caution_checked` has no recent report: its current state is not confirmed either way. The newest report used for any road is dated 2026-12-23 and the oldest 2018-09-29; the sources were last read on 2026-12-28. Ghat roads close and reopen with the weather. Check the current status with the Kerala Public Works Department, the district administration or the police before you travel. An empty `caution` means no report was found, not that the road is safe.
- **Hairpin counts are sourced for only four roads:** Thamarassery (9), Kuttiady (10), Palchuram (5) and Ponmudi (22). For the other 14 the cell is empty because sources disagree or give no count. Attappadi is reported with 9 and with 27, Nelliampathy with 23 and with about 10. Empty does not mean the road has no hairpins.
- **Heights are SRTM 30 m samples, not surveyed road levels.** SRTM is a radar model from the year 2000 with cells of about 30 m and a typical vertical error of several metres, more on steep and forested slopes. It can read the tree canopy or the hillside beside a road cut into a slope. So `elev_*`, `climb_m` and the profile are good for the shape of a climb, not for exact heights. `top_elevation_m` is a different thing: a published figure for the place named in `top_elevation_of`, often a whole hill station, and it can differ from `elev_end_m` by 200 m. Where the two differ by more than 50 m, `top_elevation_note` says why. Never print the two under one label.
- **`climb_m` ignores rises under 20 m** so that noise in the samples does not add up. It reads a little low on rolling roads.
- **The line is simplified.** Points closer than about 45 m to the one before were dropped. On twisty sections the line cuts across tight bends, so a length measured along it is about 1% to 11% shorter than `length_km`. Do not count hairpins from the line.
- **The line is a route, not a legal road definition.** It is the fastest driving route that OSRM found between the chosen foot and top on OpenStreetMap data of December 2026. Where the foot and top of a ghat begin is a matter of judgement; other sources draw the same climb longer or shorter. Thamarassery is 11.9 km here, 14 km on English Wikipedia and 12 km on Malayalam Wikipedia.
- **Not every road is in Kerala.** 5 of the 18 lines lie partly or wholly outside Kerala: the Bodimettu and Cumbum Mettu climbs are in Tamil Nadu, the Kumily climb is in Tamil Nadu and ends in Kumily town in Kerala, the Nadukani road starts in Kerala and ends in Tamil Nadu, and the Makutta ghat is in Karnataka. `state` was worked out by the project from the sources, not by testing the line against a boundary file.
- **The list is a selection.** These are the 18 best-known climbs, not every ghat road in Kerala.
- **Malayalam place and district names are machine translations,** not checked by a native speaker. Road names in `name_ml` follow Malayalam Wikipedia and news usage.

## Licence and attribution

The files mix material from several origins. The repository's `LICENSE` (MIT) covers the code. For the data, this is where things stand:

| Part | Origin | Terms |
| --- | --- | --- |
| Road lines and their end points (`ghat-roads.geojson` geometry; `foot_*`, `top_*`, `length_km`) | [OpenStreetMap](https://www.openstreetmap.org/copyright) | **Open Database License (ODbL) 1.0.** Credit "© OpenStreetMap contributors". If you publish a database built from these lines, it must stay under ODbL. |
| Height samples (`elev_*`, `climb_m`, `elevation_profile_m`) | NASA SRTM | Public domain. Credit NASA SRTM as good practice. |
| `names_local`, and `name_ml` where `name_ml_source` is `wikidata` | Wikidata | CC0. No conditions. |
| Names, types, categories, states, heights, hairpin counts, road numbers, district lists | Facts gathered from the pages in `sources` | Single facts are not protected by copyright. The selection and arrangement are the project's own work. |
| `caution`, `connects`, `aliases`, `name_ml` where `name_ml_source` is `machine` | Written by the project | The project's own work |
| Place coordinates | Set by the project, or taken place by place from Wikipedia or OpenStreetMap | Not recorded per place; see "Known limits" |

**No data licence has been chosen yet for the project's own parts.** Until the owner names one, the README's rule applies: the data keeps the terms of its sources. If you need a clear grant today, open an issue.

Whatever is chosen, the OpenStreetMap part stays under ODbL and nothing here relicenses anyone else's text or photos.

Suggested credit:

> Places and ghat roads: Western Ghats 3D Map open data, version 1.1.0, by Laequee (https://laequee.github.io/western-ghats-3d/data.html). Road lines © OpenStreetMap contributors (ODbL). Heights along roads: NASA SRTM. Local-script names: Wikidata (CC0).

## How to cite

> Laequee (2026). *Western Ghats 3D Map: open data* (version 1.1.0) [Data set]. https://laequee.github.io/western-ghats-3d/data.html

`CITATION.cff` in the repo root holds the same in machine-readable form; GitHub shows it under "Cite this repository". There is no DOI yet.

## Report an error

Open an issue at https://github.com/Laequee/western-ghats-3d/issues/new/choose. There are forms for a road update, a wrong fact and a new place. Every correction needs a source.

## Change log

- **1.1.0** (2026-12-28): ghat roads. `state` now names the state or states the line lies in (it said Kerala for all 18). `caution_as_of` is now the date of the newest report used for that road (it was `2026-12` for every road). New columns `caution_checked`, `top_elevation_of` and `top_elevation_note`. Every caution rewritten so that each sentence carries its own date. Athirappilly-Malakkappara Road is in Thrissur district only. Meesapulimala moved to its OpenStreetMap position.
- **1.0.0** (2026-12-28): first release. 400 places, 18 ghat roads.
