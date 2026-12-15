/*
 * Ukraine Time Map: configuration
 * ---------------------------------
 * The browser app and the data build script both read this file.
 * After changing anything in `datasets`, re-run:   node build-data.js
 * Changes to the other settings show up on a page reload.
 */
window.CONFIG = {
  title: "BUREAUCRATIC PIPELINES",
  subtitle: "Dispossession of property in occupied Ukraine",

  /* ---------- Data ----------
   * Each dataset is a folder holding the CSVs exported from the spreadsheet:
   *   events        (EXPORT_EVENTS sheet)        required
   *   associations  (EXPORT_ASSOCIATIONS sheet)  optional, gives titles/groups
   *   sources       (EXPORT_SOURCES sheet)       optional
   * File names are matched loosely: "events.csv", "EXPORT_EVENTS.csv" and Numbers'
   * "EXPORT_EVENTS-Table 1.csv" all work. Other CSVs in the folder are ignored.
   * In events.csv, every column whose name starts with "association" is read as an
   * association, and every column starting with "source" is read as a source id.
   * Any other column (e.g. "comments") is shown in the event popup automatically.
   *
   * areas (optional): a GeoJSON file in the dataset folder with one polygon per court.
   *   key       the property holding the court name, spelled exactly as in the
   *             events' `location` column
   *   label     name of the toggle in the Layers panel
   *   unit      what one event is called in the area tooltip and legend
   *   matchHint the build warns about locations matching this text that have no area
   * Events whose location matches a court can then be drawn as shaded areas instead
   * of dots (toggle in the Layers panel). Courts with identical geometry are merged
   * into one area and their cases add up.
   */
  dateFormat: "MM/DD/YYYY", // also understands YYYY-MM-DD; a time column ("time", hh:mm) is optional.
  // A dataset can override it, e.g. { ..., dateFormat: "DD.MM.YYYY" } if Numbers exports German-style dates.
  datasets: [
    {
      id: "dispossession",
      label: "Property dispossession",
      folder: "data-source/dispossession",
      areas: { file: "court_areas.geojson", key: "court", label: "Court cases", unit: "case", matchHint: "court" },
    },
    { id: "damage", label: "Mariupol damage", folder: "data-source/damage" },
  ],

  /* ---------- Colours ----------
   * Keyed by association id. Associations with mode CATEGORY colour the dots and
   * histogram bars; others (FILTER) only appear as filters.
   */
  colors: {
    suspected_ownerless_property: "#e63946",
    court_case: "#1f5fa8", // deeper, more saturated version of the old #457b9d so it reads against the map and the red
    detention: "#f4a261",

    // Damage levels: one red ramp, darker = worse, drawn underneath the pipeline stages
    "damage:destroyed": "#c60010",
    "damage:severe_damage": "#f3404f",
    "damage:moderate_damage": "#f88a93",
    "damage:possible_damage": "#f9c4c9",
    "damage:impact_crater_(damage_to_field)": "#d18f7b",
    "damage:impact_crater_(damage_to_road)": "#d18f7b",

    // Condemnation pipeline: distinct hues, like notices vs court cases, drawn on top with a white edge
    planned_demolition: "#f4a261", // administration-declared (the "announcement" stage)
    ordered_demolition: "#1f5fa8", // official DNR registry (the "court case" stage: same blue)
    land_grant: "#9b5de5", // land handed to a developer (the final stage)

    default: "#999999",
  },

  /* Categories drawn above all others, with a thin white edge. The order matters:
   * later in the list = drawn higher, and wins when a dot mixes categories in equal numbers.
   * So a building that is damaged, then planned for and ordered for demolition shows as
   * ordered, and a court case sits above a notice at the same address. */
  drawOnTop: ["planned_demolition", "ordered_demolition", "land_grant", "court_case"],

  /* Small category legend in the bottom-right corner. This is the default for every view;
   * a view can override it with its own legend setting: true, false, or a list of
   * category ids to show (in that order). */
  legend: false,

  /* ---------- Court areas ----------
   * areaView: start in area view (true) or point view (false). A view below can
   * override it with its own areaView setting.
   * areaColor: the blue of the areas; its opacity grows in proportion to the number
   * of cases shown, from areaOpacity[0] (one case) to areaOpacity[1] (the top of the scale).
   */
  areaView: true,
  areaColor: "#1f5fa8", // same blue as the court-case dots
  areaOpacity: [0.06, 0.85],

  /* ---------- Frontline ----------
   * A hand-maintained list of dated GeoJSON snapshots (see "Frontline" in the README).
   * The map draws the newest snapshot dated on or before the END of the time window, so the
   * line moves as the window moves.
   *   index         the list of snapshots; the snapshot files sit in the same folder
   *   on            start with the layer switched on (a view can override with frontline: true/false)
   *   color         line colour
   */
  frontline: {
    index: "frontline/index.json",
    label: "Frontline",
    on: true,
    color: "#ff3b30",
  },

  /* ---------- Data coverage ("no records here") ----------
   * The map can only show what was collected, and a blank map does not say which it is:
   * nothing happened, or nothing was found. This layer removes the ambiguity by hatching
   * occupied territory we hold NO court records for. The shapes are built by
   * `node tools/build-coverage.js` into `coverage/` (frontline snapshot minus the court
   * areas that actually hold records), so the hatch follows the timeline exactly as the
   * frontline does. A jurisdiction in the area file with no cases counts as undocumented
   * and is hatched. Re-run that script after adding a frontline snapshot, changing the
   * court areas, or rebuilding the data.
   *   index      the list of coverage files; the files sit in the same folder
   *   datasets   only draw the hatch while one of these datasets is on (it describes their
   *              records). Leave it out to use every dataset that has court areas.
   *   categories only draw it while one of these is on. The shapes are court jurisdictions,
   *              so the layer speaks about court records: notices were collected over much
   *              wider ground (all of Kherson, where no court records exist), and hatching a
   *              notices-only map would grey out territory that is thick with notice dots.
   *   on         start with the layer switched on (a view can override with coverage: true/false)
   *   note       the sentence under the switch in the Layers panel
   *   tooltip    what hovering the hatched area says
   */
  coverage: {
    index: "coverage/index.json",
    label: "No court records",
    on: true,
    color: "#d8d2c6",
    datasets: ["dispossession"],
    categories: ["court_case"],
    note: "Occupied territory with no court records collected: Luhansk, Zaporizhzhia, Crimea and Kherson. Notices were collected more widely, so dots can appear here; court records were not. Blank space is a gap in the archive, not a finding.",
    tooltip: "No court records have been collected for this territory. Notices may still appear here — they come from a different archive. The absence of court markers is a gap, not a finding.",
  },

  /* ---------- Size and shading scale ----------
   * Dot sizes and area shading share one rule. "fixed" (default): the top of the scale is
   * the most events any dot (or area) has in any period as long as the time window, so
   * sliding the window changes sizes and shading with the counts. "window": the biggest
   * dot / busiest area in the current window always gets the top of the scale.
   */
  scale: "fixed",
  minScaleTop: 25, // the biggest dot never stands for fewer events than this, so sparse data stays small

  /* ---------- Views ----------
   * The buttons at the top of the map. A view sets the camera, the base map and
   * which datasets are switched on, plus the time window. Users can still turn
   * any other dataset on afterwards from the Layers panel.
   * center is [longitude, latitude]; window is [start, end] as YYYY-MM-DD.
   * Optional: areaView: true/false to switch between court areas and points.
   * Optional: legend: true/false (or a list of category ids) for the bottom-right legend.
   */
  views: [
    {
      id: "dispossession",
      label: "Court Pipeline",
      datasets: ["dispossession"],
      center: [37.8, 47.62],
      zoom: 8,
      bearing: 0,
      pitch: 0,
      basemap: "map",
      window: ["2026-02-01", "2026-08-31"],
      coverage: true,
    },
    {
      id: "damage",
      label: "Condemnation Pipeline",
      datasets: ["damage"],
      center: [37.6, 47.105],
      zoom: 12.3,
      bearing: 0,
      pitch: 0,
      basemap: "map",
      window: ["2022-03-01", "2026-08-31"],
      legend: true,
      coverage: false,
    },
  ],

  /* ---------- Base maps ---------- */
  basemaps: {
    map: {
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      attribution: "© OpenStreetMap contributors",
      maxzoom: 19,
    },
    satellite: {
      tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
      attribution: "Imagery © Esri, Maxar, Earthstar Geographics",
      maxzoom: 19,
    },
  },

  /* ---------- Look ---------- */
  eventRadius: 4, // radius of a dot with one event, px
  maxEventRadius: 28, // radius of the biggest dot; a dot's area is proportional to its events, the same scale for every category
  defaultLayout: "story", // "story" (narration beside map + timeline, see narration.js) | "map" (map only) | "timeline" (map + timeline) | "full" (toolbar, panels and timeline); ?layout=… in the URL overrides it
  defaultBin: "month", // histogram bin size: "auto" | "day" | "week" | "month"
};

if (typeof module !== "undefined") module.exports = window.CONFIG;
