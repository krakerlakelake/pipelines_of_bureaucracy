# Ukraine Time Map (rewrite)

A lighter rebuild of the Forensic Architecture timemap for this project. It needs no
datasheet-server and no npm install: the spreadsheet exports are turned into one data
file, and the page draws everything with WebGL, so tens of thousands of events stay smooth.

## Running it

**Mac:** double-click `start.command`. (The first time, right-click → Open to get past
Gatekeeper.) It rebuilds the data and opens http://localhost:8080.

**Any system:**
```
node build-data.js     # after changing the CSVs or the datasets in config.js
node serve.js          # then open http://localhost:8080
```
Node is the only requirement, the same Node you used for the old timemap. Map tiles
are fetched from the internet; everything else is local.

## Updating the data

1. In Numbers, export the spreadsheet as CSV (File → Export To → CSV…).
2. Put the export's `EXPORT_EVENTS`, `EXPORT_ASSOCIATIONS` and (optionally) `EXPORT_SOURCES`
   CSVs into the dataset's folder, e.g. `data-source/dispossession/`. Numbers' file names such as
   `EXPORT_EVENTS-Table 1.csv` are fine. Other CSVs in the folder are ignored.
3. Run `node build-data.js` (or double-click `start.command`).

The build prints a short report: the date range it read (to catch day/month swaps), and any
rows skipped for unreadable dates or missing coordinates, with their spreadsheet row numbers.

**Event columns:** `description`, `date`, `location`, `latitude`, `longitude`, then any number of
`association…` columns and `source…` columns. An optional `time` column (hh:mm) is also read.
**Any other column you add (e.g. `comments`) appears in the event popup automatically.**

## Court areas (points ↔ areas toggle)

The Layers panel has a **Court cases** switch: *Points* draws court cases at the court house as
before; *Areas* shades each court's jurisdiction blue instead, with opacity in proportion to the
number of cases in the time window (or in the highlighted bar). The legend at the top left gives
the scale. Click an area to list its cases. Other events (e.g. suspected ownerless property) stay
as dots on top.

The areas come from `data-source/dispossession/court_areas.geojson`, a GeoJSON export of the court
crosswalk (`court_units.gpkg`). Each feature has a `court` property spelled exactly like the court
in the events' `location` column. Courts whose geometry is identical (e.g. the three Donetsk city
courts, the two Makiivka courts) are merged into one area and their cases add up.

To update the crosswalk: in QGIS, right-click the layer → Export → Save Features As… → format
GeoJSON, CRS EPSG:4326, save over `court_areas.geojson`, then run `node build-data.js`. The build
reports how many events matched an area, courts in the file with no events, and any location
containing "court" that has no area (those stay as dots). Settings: `areas` on the dataset,
plus `areaView`, `areaColor` and `areaOpacity` in `config.js`; a view can set `areaView: true`.

## Frontline

The Layers panel has a **Frontline** switch. The line follows the timeline: the map draws the
newest snapshot dated **on or before the end of the time window**, and a label at the top left, under
the court area legend, says which date that is ("Frontline as of 28 Aug 2026"). If the window ends before the first
snapshot, nothing is drawn. If it ends after the last one, the last snapshot stays.

It is updated by hand, there is no automatic download. Each snapshot is one GeoJSON file in
`frontline/`, listed in `frontline/index.json`:

```json
{
  "source": "DeepState",
  "url": "https://deepstatemap.live",
  "attribution": "Frontline data: DeepState (deepstatemap.live)",
  "snapshots": [
    { "date": "2026-03-01", "file": "2026-03-01.geojson" },
    { "date": "2026-06-01", "file": "2026-06-01.geojson" }
  ]
}
```

To add a snapshot:

1. Get the DeepState GeoJSON for that day and simplify it (see below).
2. Save it as `frontline/YYYY-MM-DD.geojson`.
3. Add `{ "date": "YYYY-MM-DD", "file": "YYYY-MM-DD.geojson" }` to `snapshots`. The order doesn't matter.
4. Reload the page. No build step is needed, and `node build-data.js` is not involved.

**What is in the folder now.** 58 snapshots, the last one of each month from February 2022 to November 2026.
April 2022 onwards come from DeepState's public history, which only starts on 3 April 2022. The February
and March 2022 snapshots (28 Feb, 31 Mar) come from ISW/CTP's "Russian Assessed Control of Terrain" daily
layer (understandingwar.org), a different assessment than DeepState's, merged and simplified the same way. Each file holds a single shape, the occupied area:
DeepState's "Occupied", Crimea and CADR/CALR polygons merged into one (so there are no seams
inside occupied territory), with islands and holes under about 5 km² removed, simplified to about
200–280 m. That is 30–40 KB per file. The "liberated" and "unknown status" patches, strike arrows,
unit markers and DeepState's non-Ukrainian territories are left out.

**Correction (Dec 2026).** The five snapshots from April–August 2022 were missing Crimea, Kherson
oblast, the Zaporizhzhia land corridor (Melitopol, Berdyansk) and Mariupol entirely — about
78,000 km², occupied since 2014 or the opening weeks of the war, silently absent until the
September 2022 file. May and June 2022 also had a separate bug: both were fragmented and dropped
the whole western Donbas core, including Donetsk city, Horlivka and Luhansk city itself. Both are
fixed by rebuilding each month as the union of the previous corrected month with that month's own
original shape, so the front only grows the way it demonstrably did in this stretch of the war
(confirmed against Popasna/Sievierodonetsk/Lysychansk falling in the month each actually fell) and
nothing is invented beyond what the original files already recorded.

**Making new files yourself.** Raw DeepState files are large and mix many feature types, so before
saving one: keep only the occupied polygons, merge them into one shape, and simplify (a tolerance
of a few hundred metres is invisible at this map's zoom). QGIS (Dissolve, then Simplify) or
mapshaper.org (Dissolve, then Simplify) both do this. Only outlines are drawn (no fill), points are ignored, and
hovering the line shows "Frontline as of …". Note the outline also follows the coast and the
Russian border, because it is the outline of the occupied area.

Fetching `frontline/index.json` needs the page to be served over http (`node serve.js` or any static
host); opening `index.html` straight from disk can't read it, and the Layers panel then says so.

Settings: the `frontline` block in `config.js` (`index`, `label`, `on`, `color`). A view
can set `frontline: true/false` to switch the layer on or off when selected.

## Data coverage ("no records here")

Court records were retrieved for the 22 jurisdictions in `court_areas.geojson` — occupied Donetsk
and three Kherson courts. For the rest of occupied Ukraine — **Luhansk, Zaporizhzhia, Crimea and
Kherson** — there are none. Drawn plainly, that reads as "nothing was taken there", which
is not what the data says.

An area counts as documented only if the data actually holds records for it. As of the 14 Dec 2026
build the three Kherson courts hold no cases, so their jurisdictions are hatched like the rest of
Kherson: being named in the area file is not the same as having been collected. `build-coverage.js`
prints the ones it drops for this reason.

**It is about court records only.** The shapes are court jurisdictions, so the layer can only speak
for the court pipeline. Notices were collected over much wider ground — all of occupied Kherson,
where no court records exist at all — so about 15,000 notice dots fall inside the hatching. That is
not a contradiction: notices were collected there, court records were not. To keep it from reading
as one, the layer is labelled **No court records**, and `coverage.categories` in `config.js` keeps
it off the map unless a category it describes (`court_case`) is switched on. A notices-only view —
the announcement chapters of the story, or the full map with court cases filtered out — draws no
hatching, because the court-coverage shapes say nothing about where notices were collected.

The **Data coverage** switch in the Layers panel washes that territory back and hatches it, and a
label under the court area legend names it, and its small "i" icon says what the hatching means.
Hovering the hatched area says so again. The hatch follows
the timeline the way the frontline does: it is the newest snapshot dated on or before the end of
the time window.

Inside a documented court area, an empty area means something quite different, and the map now says
which: hovering or clicking one gives **"No cases in this period"** with the dates actually held
("Records held: 452 cases, 8 Oct 2024 – 29 Jun 2026"), **"All hidden by filters"** when the filters
are doing it, or **"No records collected"** if the court really has nothing. Clicking an empty area
used to do nothing at all.

**Rebuilding it.** The shapes in `coverage/` are `frontline snapshot − documented court areas`,
one file per frontline snapshot, written by `tools/build-coverage.js`. Re-run it after adding a
frontline snapshot or changing the court areas:

```
npm install polygon-clipping    # one-off, on the build machine only
node tools/build-coverage.js
```

That is the only thing in the project that wants an npm package, and only here: the browser just
reads the output. The folder is about 4.8 MB in total, but a page load fetches one file (~90 KB),
on demand and cached, exactly as the frontline does. Like `frontline/`, it is read with `fetch`,
so the page has to be served over http; opening `index.html` from disk makes the Layers panel say so.

Settings: the `coverage` block in `config.js` (`index`, `label`, `on`, `color`, `datasets`, `note`,
`tooltip`). `datasets` limits the layer to the datasets whose records it describes, so it does not
appear over the Mariupol damage view. A view can set `coverage: true/false`.

## Story (narration beside the map)

The page opens in the **Story** layout: a narration on the left half, the map and timeline on the
right. As each chapter reaches the reading line, the map switches to that chapter's datasets,
categories, camera and time window. Some chapters also animate the window, so the timeline,
the frontline and the dots move while the chapter is read.

* **Reading at your own pace.** Scroll the text, click a dimmed chapter or one of the segments at
  the top, or use <kbd>↓</kbd> <kbd>↑</kbd> (also <kbd>Space</kbd>, <kbd>Page Down</kbd>/<kbd>Page Up</kbd>).
* **Letting it play.** The story moves on by itself, giving each chapter time to be read (from
  its word count), and starts again after the last one. As soon as the reader scrolls, clicks
  or touches the map or timeline, it stops. After `resumeAfter` seconds of no input it plays
  on, so a screen left alone in an exhibition keeps going. The **Pause** button stops it until
  **Play** is pressed. Visitors whose system asks for reduced motion get no autoplay, camera
  flights or animations.
* The layout buttons at the top of the map switch between **Map**, **Map + timeline**, **Full**
  and **Story** (keys <kbd>1</kbd>–<kbd>4</kbd>). The URL says which, and links to a chapter
  work: `?layout=story&chapter=court`. `defaultLayout` in `config.js` sets the layout the page
  opens in; set it to `"full"` to open on the full map instead. Leaving the story keeps the place
  and time on screen, but shows every category again and puts the frontline and coverage layers
  back to their `config.js` settings, since chapters narrow them down.

The chapters are in `narration.js`, next to `config.js`, and the comment at the top of that file
explains every setting. A chapter's `map` takes the same keys as a view (`datasets`, `center`,
`zoom`, `window`, `areaView`, `coverage`, `frontline`, `legend`, …), plus `categories` to show
some categories alone, `animate` (`"grow"` or `"slide"`) for the window, and `select` to open the
event cards of one place. Settings a chapter leaves out carry over from the chapters before it.
In the text, `{n:court_case}` is replaced by the number of events in that category and
`{{court_case}}` by a dot in its map colour, so headline figures follow the data when it is
rebuilt. Figures typed out by hand (percentages, single days) need checking after a rebuild.

## Where things are

| To change… | Edit |
|---|---|
| Title, colours, views (camera, base map, time window), dataset folders, court areas | `config.js` |
| Fonts, colours of the interface, sizes | `css/style.css` (variables at the top) |
| How data is loaded and filtered | `js/store.js` |
| The map, dots and court areas | `js/map.js` |
| The frontline layer | `js/frontline.js`, `frontline/index.json` |
| The "no records" hatching | `js/coverage.js`, `tools/build-coverage.js`, `coverage/` |
| The histogram / time window | `js/histogram.js` |
| Panels, popups, buttons, keyboard shortcuts, layouts | `js/panels.js` |
| The story: chapter text and what the map shows | `narration.js` |
| How the story scrolls, plays and drives the map | `js/narration.js` |
| CSV → data conversion | `build-data.js` |

`lib/` holds MapLibre GL and deck.gl (open source, MIT/BSD licences included); you don't need
to touch it.

## Filter rules

* **Categories** (associations with mode `CATEGORY`) colour the dots and bars. An event stays
  visible while *any* of its categories is ticked, so events in several categories behave as you'd expect.
* **Other associations** (mode `FILTER`) are grouped by `filter_path0`. An event is hidden only when
  all of its associations in a group are unticked.
* Events with no category are listed as **Uncategorised**, so nothing silently disappears.
* An empty map is never left to speak for itself: see **Data coverage** above for how the map
  separates "no records were collected" from "nothing in this time window" and "hidden by filters".

## Hosting later

Copy the whole folder to any static host (GitHub Pages, Netlify, a plain web server). Only
`data-source/`, `tools/` and the `*.js` build/serve scripts are unnecessary online; `frontline/`
and `coverage/` are read by the page and must go up with it. Before publishing,
check the OpenStreetMap tile usage policy; for heavy traffic, switch `basemaps` in
`config.js` to a tile provider with a key.
