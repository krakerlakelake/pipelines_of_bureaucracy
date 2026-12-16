/*
 * Story page: content
 * -------------------
 * The text and the map settings of story.html. Edit this file only; changes show up on a reload.
 * The story has one screen per chapter. A swipe, a scroll or the arrow buttons snap to the next
 * or previous chapter. The map stays in the background and is set by the chapter on screen; a
 * chapter with map.scrub then plays its time window out by itself (`duration`). Going back to a
 * chapter plays it again from its start. The cards of a chapter share one box docked at the
 * bottom of the screen (it scrolls inside if it gets taller than about half the screen).
 *
 * Top level
 *   range     [first, last] day of the time bar on the left (YYYY-MM-DD)
 *   fullMap   link of "Full map" and of the button at the end of the story
 *   idleSeconds  seconds without a touch, click or key before the story restarts at the intro
 *             (a warning shows for the last 10 s; 0 = never restart)
 *   intro     the screen shown at the start and after a restart: { kicker, title, text, button }.
 *             "intro: false" leaves it out. Opening the page with #chapter in the link skips it
 *
 * Chapter
 *   id        short name, used in the link story.html#court
 *   level     small label in the top left corner ("Oblast level")
 *   duration  seconds a map.scrub chapter takes to play out (default 10)
 *   cards     a list of cards, shown one below the other in the box at the bottom
 *   map       what the map shows (see below)
 *
 * Card (all keys optional)
 *   kicker    small line above the title
 *   title     the heading
 *   stat      a big figure: { value, label, color }
 *   text      a list of paragraphs. Simple HTML is fine (<b>, <em>, <a>)
 *   media     { src, alt, caption }: a picture. Without src a grey placeholder is shown
 *   listing   { dataset, near: [lon, lat], limit }: the events of the dot nearest to the point, read
 *             live from the data (date, category, description, sources and pictures)
 *
 * Map. The same keys as a view in config.js, plus a few more. Keys left out keep the value of
 * the chapter before (first chapter: the first view of config.js), except those marked *.
 *   datasets     dataset ids to show, [] for none
 *   categories * category ids to show alone ("damage:*" = every id starting with "damage:"). Left out = all
 *   bounds       [[west, south], [east, north]]: this area is fitted into the part of the screen the
 *                cards leave free, on any screen shape. Use it for regions
 *   center, zoom for a spot instead of a region (buildings). zoom is meant for a map area of about
 *                900 × 600 px; the page adjusts it to the real screen and to the space the cards take
 *   bearing, pitch, basemap, window, areaView, frontline, legend
 *   scrub      * "slide": a window `length` days long travels from window[0] to window[1] over the
 *                chapter's `duration`; "grow": the window opens from window[0]
 *                to window[1]. Left out: the window stays as it is
 *   length       days, for "slide" (default 30)
 *   oblasts    * names of oblasts to light up, e.g. ["Donetsk"] (data/oblasts.geojson)
 *   outlines     true: draw the borders of all oblasts faintly
 *   pins       * [{ lonlat: [lon, lat], label }]: labelled dots, e.g. for political events
 *   select     * [lon, lat]: marks the nearest dot, as if it had been clicked
 *
 * Text and stat values
 *   {n:court_case}     number of events in a category (all dates); "damage:*" adds up the matching
 *                      ones, a dataset id counts the dataset, "all" counts everything
 *   {{court_case}}     a dot in the colour of the category
 *
 * Time only runs forward, except where a chapter starts a new strand (the buildings strand
 * starts again in March 2022).
 */
window.STORY = {
  range: ["2022-02-01", "2026-11-30"],
  fullMap: "index.html",
  idleSeconds: 90,

  intro: {
    kicker: "Placeholder",
    title: "Title of the story",
    text: "A short introduction. The story follows the destruction on the map, from the first day of the invasion to today.",
    button: "Start",
  },

  chapters: [
    {
      id: "country",
      level: "Country level",
      cards: [
        {
          kicker: "Placeholder · 1",
          title: "Title of the opening",
          text: [
            "Country level. The whole of Ukraine, on the day the full-scale invasion began. The frontline of 28 February 2022 is drawn.",
            "Swipe up to move on. Each chapter then plays out by itself.",
          ],
        },
      ],
      map: {
        datasets: [],
        bounds: [[22.1, 44.2], [40.3, 52.4]],
        basemap: "map",
        window: ["2022-02-24", "2022-02-28"],
        areaView: false,
        frontline: true,
        legend: false,
      },
    },
    {
      id: "politics",
      level: "State level · politics",
      duration: 8,
      cards: [
        {
          kicker: "Placeholder · 2",
          title: "Political events on state level",
          text: ["Decrees, laws and treaties, set against the frontline. Pins on the map can mark where they were issued."],
        },
        {
          kicker: "Placeholder · 2",
          title: "Second card of the chapter",
          text: ["Cards of one chapter share the box at the bottom. The time bar on the left shows the period the map is showing."],
        },
      ],
      map: {
        pins: [{ lonlat: [30.52, 50.45], label: "Kyiv" }],
        window: ["2022-02-24", "2022-11-30"],
        scrub: "grow",
      },
    },
    {
      id: "oblasts",
      level: "Oblast level",
      cards: [
        {
          kicker: "Placeholder · 3",
          title: "The oblasts concerned",
          text: ["Oblast level. The four oblasts of the south-east are lit up; the borders of all others stay faint."],
        },
      ],
      map: {
        oblasts: ["Donetsk", "Luhansk", "Zaporizhia", "Kherson"],
        outlines: true,
        bounds: [[33.2, 45.8], [40.4, 50.2]],
        window: ["2022-12-01", "2022-12-31"],
      },
    },
    {
      id: "frontline",
      level: "Frontline",
      duration: 12,
      cards: [
        {
          kicker: "Placeholder · 4",
          title: "The frontline moves with time",
          text: ["A month-long window travels along the timeline by itself, and the line follows it."],
        },
      ],
      map: {
        oblasts: ["Donetsk", "Luhansk", "Zaporizhia", "Kherson"],
        bounds: [[33.2, 45.8], [40.4, 50.2]],
        window: ["2023-01-01", "2023-11-30"],
        scrub: "slide",
        length: 31,
      },
    },
    {
      id: "notice",
      level: "Notice",
      duration: 10,
      cards: [
        {
          kicker: "Placeholder · 5 · Notice",
          title: "Addresses announced as ownerless",
          stat: { value: "{n:suspected_ownerless_property}", label: "notices in the archive" },
          text: ["{{suspected_ownerless_property}} The first step of the pipeline. Each dot is a place where notices were published."],
        },
      ],
      map: {
        datasets: ["dispossession"],
        categories: ["suspected_ownerless_property"],
        bounds: [[34.8, 46.2], [40.0, 49.6]],
        window: ["2023-12-01", "2026-08-31"],
        areaView: false,
        scrub: "grow",
      },
    },
    {
      id: "court",
      level: "Court case",
      duration: 10,
      cards: [
        {
          kicker: "Placeholder · 6 · Court case",
          title: "The courts decide",
          stat: { value: "{n:court_case}", label: "court cases in the archive" },
          text: ["{{court_case}} The second step. Each court's area is shaded by the cases it handled in the period."],
        },
      ],
      map: {
        categories: ["court_case"],
        areaView: true,
        window: ["2023-12-01", "2026-08-31"],
        scrub: "grow",
      },
    },
    {
      id: "oblast",
      level: "Oblast selected",
      cards: [
        {
          kicker: "Placeholder · 7",
          title: "Donetsk oblast",
          text: ["One oblast is picked. From here the story goes down to single buildings."],
        },
      ],
      map: {
        datasets: ["dispossession", "damage"],
        categories: "all",
        oblasts: ["Donetsk"],
        bounds: [[36.4, 46.8], [39.4, 49.4]],
        window: ["2022-03-01", "2026-08-31"],
        areaView: false,
      },
    },
    {
      id: "buildings",
      level: "Buildings",
      duration: 12,
      cards: [
        {
          kicker: "Placeholder · 8 · Buildings",
          title: "From damage to demolition",
          text: ["Mariupol. Every dot is a building. The window opens from March 2022, so damage, demolition notices and orders appear as they happened."],
        },
      ],
      map: {
        datasets: ["damage"],
        center: [37.6, 47.105],
        zoom: 11.2,
        window: ["2022-03-01", "2026-08-31"],
        scrub: "grow",
        legend: true,
      },
    },
    {
      id: "data",
      level: "Data",
      cards: [
        {
          kicker: "Placeholder · 9 · One building",
          title: "The record of a single building",
          text: ["The satellite view shows the building. The listing under it is read live from the data."],
          listing: { dataset: "damage", near: [37.556653, 47.094629], limit: 6 },
        },
        {
          kicker: "Placeholder · 9 · Pictures",
          title: "Pictures and satellite images",
          media: { caption: "Picture to follow" },
          text: ["Photographs, satellite images before and after, and documents come here."],
        },
      ],
      map: {
        basemap: "satellite",
        center: [37.5567, 47.0946],
        zoom: 16.8,
        window: ["2022-03-01", "2026-08-31"],
        select: [37.556653, 47.094629],
        legend: true,
      },
    },
  ],
};
