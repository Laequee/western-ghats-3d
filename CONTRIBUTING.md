# Contributing

Corrections and additions are welcome: a road that has reopened, a wrong height, a missing waterfall, a better Malayalam name. You do not need to write code.

## The quick way: open an issue

Go to [New issue](https://github.com/Laequee/western-ghats-3d/issues/new/choose) and pick a form:

- **Road update**: a ghat road has closed, reopened or changed, or one of its facts is wrong.
- **Wrong fact**: a height, name, position or other fact on a place card is wrong.
- **New place**: a place the map should have.

Every form asks for a source. That is the one firm rule.

## Rules for facts

1. **Give a source that anyone can check.** A link to a government page, a survey, a news report, Wikipedia or a book reference. For road closures, a dated news report or official notice. "I was there on 14 June 2027" is welcome as extra evidence.
2. **Write in your own words.** Do not paste sentences from Wikipedia, news sites or travel sites. Facts are free to reuse; other people's wording is not. Notes are one to three plain sentences.
3. **Use a number only where a source states it.** If sources disagree, say so. The map can mark a figure as disputed (`est: true` in the fact files) or leave it empty. The hairpin counts of 14 ghat roads are empty for that reason.
4. **Date anything that changes.** Road cautions name the month and year of the event.
5. **Coordinates are decimal degrees, WGS 84,** latitude and longitude, to four decimals for a single spot. Peak cards snap to the highest ground within about 3 km, so a close position is enough for a peak.
6. **Photos come only from Wikimedia Commons** under CC BY, CC BY-SA, CC0 or public domain, with the author and licence recorded. Do not add photos from elsewhere, even your own, without uploading them to Commons first. `tools/build_photos.py` fetches and checks them.

## Where the data lives

The map reads plain script files in `data/`. Edit these, never the generated files.

| To change | Edit |
| --- | --- |
| A place of the main map: name, type, position, height, note | `data/places.js` |
| A tourist place of the trip planner | `data/tourist.js` |
| A fact file (where, height, rivers, climate, history, sources) | `data/facts.js` for landforms, `data/facts_places.js` for the rest |
| A ghat road: hairpins, height, caution, sources | `data/churam.js` |
| A Malayalam name or translation | `data/ml.js`, and `origin/ml.js` for the film |
| A story chapter | `data/story.js` |

Short keys in the place files: `t` type, `n` name, `s` state, `h` height label, `alt` other names, `cat` tourist category. A new place type needs an entry in `CAT` in `app.js`.

The road lines and height profiles in `data/churam.js` are built from OpenStreetMap and SRTM by a script. If a line is wrong, say so in an issue and do not edit the numbers by hand. If the road itself is wrong on OpenStreetMap, the lasting fix is to [correct it there](https://www.openstreetmap.org/fixthemap).

## Generated files: do not edit by hand

| Files | Rebuilt by |
| --- | --- |
| `data/open/*.geojson`, `*.csv`, `datapackage.json` | `node tools/build_open_data.js` |
| `places/*.html` | `node tools/build_pages.js` |
| `data/native.js` | `python tools/build_native.py` |
| `data/photos.js`, `img/` | `python tools/build_photos.py` |

After changing a place or a road, rebuild the open data from the repo root:

```
node tools/build_open_data.js
```

It needs only Node.js, with no packages to install. It writes the five files in `data/open/`, then reads them back and checks them against the source: valid JSON, coordinates in longitude, latitude order, the same counts and values. It also warns when the counts in `data.html` or `data/open/README.md` have gone stale. `node tools/build_open_data.js --check` runs the checks without writing.

If the change adds or removes a field, update the data dictionary in `data/open/README.md` and bump `VERSION` at the top of the script. Use the usual three-part scheme: the first number for a removed or renamed field, the second for a new field or new rows, the third for corrected values.

## Pull requests

- Keep one topic to a pull request and list your sources in its description.
- Test by opening `index.html` in a browser. There is no build step.
- Commit the regenerated files in `data/open/` together with the source change.
- Malayalam corrections from native speakers are especially welcome: much of `data/ml.js` is machine translation.

## Licence of contributions

The code is under the MIT licence. The data keeps the terms of its sources; `data/open/README.md` sets them out. By contributing you agree that your contribution can be published under the licence that applies to the file you change, and that the facts you add can be reused freely. Contribute only text you wrote yourself and facts you can source.

## Conduct

Be kind and stick to the evidence. Disagreements about a fact are settled by sources.
