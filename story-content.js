/*
 * Story page: content
 * -------------------
 * The text and the map settings of story.html. Edit this file only; changes show up on a reload.
 *
 * How it runs: every CARD is one screen (a "step"). A swipe, a scroll or the arrow buttons snap
 * to the next or previous step. The map stays in the background. A chapter is a group of cards
 * (a segment of the bar at the top). The map is set when a chapter starts, and again by any card
 * that has its own `map`; the other cards leave the map as it is. A step with map.scrub then plays
 * its time window out by itself (`duration`). Going back to a chapter plays it again from its
 * start. The card is docked at the bottom of the screen and grows with its content.
 *
 * Structure (after Narration-Outline.md)
 *   context · project brief · methodology ·
 *   data overview · close-up (Mariupol) · record of one building · end of the tour
 *
 * Top level
 *   range     [first, last] day of the time bar on the left (YYYY-MM-DD)
 *   fullMap   link of "Full map" and of the button at the end of the story
 *   idleSeconds  seconds without a touch, click or key before the story restarts at the intro
 *             (a warning shows for the last 10 s; 0 = never restart)
 *   intro     the screen shown at the start and after a restart: { kicker, title, text, button }.
 *             "intro: false" leaves it out. Opening the page with #chapter in the link skips it
 *             (#method = first card of the chapter, #method-2 = its second card)
 *
 * Chapter
 *   id        short name, used in the link story.html#method
 *   level     label in the top left corner ("Methodology")
 *   duration  seconds a map.scrub step takes to play out (default 6)
 *   cards     the cards, one screen each
 *   map       what the map shows from the first card on (see below)
 *
 * Card (all keys optional)
 *   kicker    small line above the title
 *   title     the heading
 *   stat      a big figure: { value, label, color }
 *   text      a list of paragraphs. Simple HTML is fine (<b>, <em>, <a>)
 *   facts     a table of [label, value] pairs
 *   media     { src, alt, caption } or a list of them: pictures. Without src a grey placeholder is shown
 *   listing   { dataset, near: [lon, lat], limit }: the events of the dot nearest to the point, read
 *             live from the data (date, category, description, sources and pictures)
 *   map       map settings for this card, merged over the chapter's map (same keys as below)
 *   duration  seconds, for a card with map.scrub
 *
 * Map. The same keys as a view in config.js, plus a few more. Keys left out keep the value of
 * the step before (very first: the first view of config.js), except those marked *.
 *   datasets     dataset ids to show, [] for none
 *   categories * category ids to show alone ("damage:*" = every id starting with "damage:"). Left out = all
 *   bounds       [[west, south], [east, north]]: this area is fitted into the part of the screen the
 *                card leaves free, on any screen shape. Use it for regions
 *   center, zoom for a spot instead of a region (buildings). zoom is meant for a map area of about
 *                900 × 600 px; the page adjusts it to the real screen and to the space the card takes
 *   bearing, pitch, basemap, window, areaView, frontline, legend
 *   from         { center, zoom, duration }: when the story starts, the map begins there and flies in
 *                to the step's own view (first step only)
 *   coverage     true: hatch the occupied territory with no court records (needs the dispossession
 *                dataset on; off by default on this page)
 *   scrub      * "slide": a window `length` days long travels from window[0] to window[1] over the
 *                `duration`; "grow": the window opens from window[0] to window[1] (the frontline
 *                follows the END of the window). Left out: the window stays as it is
 *   ghost        true: with scrub and the frontline on, a dashed line shows the front at window[0],
 *                so the movement can be compared
 *   length       days, for "slide" (default 30)
 *   oblasts    * names of oblasts to light up, e.g. ["Donetsk"] (data/oblasts.geojson)
 *   outlines     true: draw the borders of all oblasts faintly
 *   pins       * [{ lonlat: [lon, lat], label }]: labelled dots, e.g. for cities
 *   select     * [lon, lat]: marks the nearest dot, as if it had been clicked
 *
 * Text and stat values
 *   {n:court_case}     number of events in a category (all dates); "damage:*" adds up the matching
 *                      ones, a dataset id counts the dataset, "all" counts everything
 *   {{court_case}}     a dot in the colour of the category
 *
 * Time runs forward, except where a chapter starts a new strand (the buildings strand starts again
 * in March 2022) and in the building record, where each card stands at a single moment its document mentions.
 */

const COUNTRY = [[22.1, 44.2], [40.3, 52.4]];
const SOUTH_EAST = [[30.5, 44.3], [40.4, 50.5]];
const RESEARCH_AREA = [[32.4, 45.7], [39.4, 49.4]];
const FRONT_NOW = ["2026-08-01", "2026-08-31"];
const FULL = ["2022-03-01", "2026-08-31"];
const DISPOSSESSION = ["2023-12-01", "2026-08-31"];
const BUILDING = [37.556653, 47.094629]; // Archipa Kuindzhi St. 56, Mariupol

window.STORY = {
  range: ["2022-02-01", "2026-11-30"],
  fullMap: "index.html",
  idleSeconds: 90,

  intro: {
    kicker: "Bureaucratic pipelines",
    title: "Dispossession by paperwork",
    text: "In occupied Ukraine, homes are taken through paperwork as well as by force. This tour follows two paper trails on a map that moves with the story.",
    button: "Start",
  },

  chapters: [
    /* ---------- context ---------- */
    {
      id: "context",
      level: "Context · country level",
      cards: [
        {
          kicker: "24 February 2022",
          title: "The full-scale invasion of Ukraine",
          text: [
            "Placeholder: a very short note on the invasion. The line drawn is the frontline at the end of February 2022.",
            "Placeholder: research by the Digital Verification Corps and Design &amp; Computation, supported by the EVZ Foundation.",
          ],
        },
        {
          kicker: "February 2022 – today",
          title: "The line moves",
          text: [
            "The red line is the edge of Russian-occupied territory on the last day of each month, from February 2022 to November 2026, as mapped by DeepState. As the time moves on, the line moves with it.",
            "The dashed line is where the front stood on 28 February 2022.",
          ],
          duration: 10,
          map: { window: ["2022-02-28", "2026-11-30"], scrub: "grow", ghost: true },
        },
      ],
      map: {
        datasets: [],
        bounds: COUNTRY,
        from: { center: [28, 47], zoom: 3, duration: 4000 },
        basemap: "map",
        window: ["2022-02-24", "2022-02-28"],
        areaView: false,
        frontline: true,
        legend: false,
      },
    },

    /* ---------- project brief ---------- */
    {
      id: "brief",
      level: "Project brief",
      cards: [
        {
          kicker: "Project brief",
          title: "Dispossession by paperwork",
          text: [
            "In occupied Ukraine, property is not only destroyed or seized by force. It is also taken through paperwork: a notice on a municipal website, a court ruling, a demolition order, a decree.",
            "Placeholder: why this violates international humanitarian law and international human rights law (to be confirmed).",
          ],
        },
        {
          kicker: "Objectives",
          title: "What the research shows",
          text: [
            "Placeholder: how property rights, mortgages, reconstruction and the conditions of Russian citizenship (heat, water, electricity) create a coercive environment that may amount to forcible transfer.",
            "Placeholder: which state-run and private companies in construction, banking and real estate take part.",
          ],
          map: { bounds: SOUTH_EAST },
        },
      ],
      map: {
        oblasts: ["Donetsk", "Luhansk", "Zaporizhia", "Kherson"],
        outlines: true,
        bounds: COUNTRY,
        window: FRONT_NOW,
      },
    },

    /* ---------- methodology ---------- */
    {
      id: "method",
      level: "Methodology",
      cards: [
        {
          kicker: "Methodology · 1 Sources and collection",
          title: "Where the data comes from",
          text: [
            "The occupation administrations publish notices of ownerless property on their own websites and channels; court decisions are published by the courts. The archive holds {n:dispossession} records of the two, from December 2023 to August 2026.",
            "Placeholder: when the collection ran, how often the sources were checked, scraping and manual collection, and how the original documents were kept.",
          ],
          duration: 6,
          map: { datasets: ["dispossession"], window: DISPOSSESSION, areaView: false, scrub: "slide", length: 30 },
        },
        {
          kicker: "Methodology · 2 Reading and sorting",
          title: "From document to data",
          text: [
            "Placeholder: translating and reading each notice and decision; the fields taken: date, address, case number, court, outcome; how an address became a point on the map.",
            "{{suspected_ownerless_property}} A notice of suspected ownerless property. {{court_case}} A court case. Placeholder: the other categories.",
          ],
        },
      ],
      map: {
        datasets: ["dispossession"],
        window: DISPOSSESSION,
        areaView: false,
        legend: false,
      },
    },

    /* ---------- data overview ---------- */
    {
      id: "overview",
      level: "Data overview",
      cards: [
        {
          kicker: "Data overview · notices",
          title: "Addresses announced as ownerless",
          stat: { value: "{n:suspected_ownerless_property}", label: "notices in the archive" },
          text: [
            "{{suspected_ownerless_property}} Municipal administrations publish the addresses of flats, houses and shops they claim are showing signs of being abandoned.",
            "Each posting gives the owner 30 days to renounce their Ukrainian citizenship and appear in person in a Russian court.",
          ],
        },
        {
          kicker: "Data overview · notices",
          title: "Over 5,000 addresses in one day",
          text: [
            "Nearly three in five postings, 27,191 in all, come from one city: Mariupol, besieged and heavily damaged in spring 2022.",
            "They arrive in batches, not one by one. On 8 December 2025 the Mariupol administration published more than 5,000 addresses in a single day; on 27 March 2026, another 3,989. On the timeline each batch is a spike.",
          ],
          map: { center: [37.575, 47.108], zoom: 11.6, window: ["2025-12-08", "2025-12-08"], scrub: null },
        },
        {
          kicker: "Data overview · court cases",
          title: "The courts decide",
          stat: { value: "{n:court_case}", label: "court cases in the archive" },
          text: [
            "{{court_case}} Next, the claims go to court. The archive holds {n:court_case} cases, all of them heard by courts set up by the occupation authorities. The shade of each area represents the number of cases.",
          ],
          map: { categories: ["court_case"], areaView: true },
        },
        {
          kicker: "Data overview · limits",
          title: "What the data cannot say",
          text: [
            "Areas that have no court data are greyed out. The hatched areas are occupied territory for which no court records were collected: blank space there is a gap in the archive, not a finding.",
            "Placeholder: notices that were taken down, errors in addresses, and how the entries were checked.",
          ],
          map: { bounds: SOUTH_EAST, areaView: true, coverage: true, scrub: null },
        },
      ],
      map: {
        datasets: ["dispossession"],
        categories: ["suspected_ownerless_property"],
        areaView: false,
        bounds: RESEARCH_AREA,
        window: DISPOSSESSION,
        scrub: "grow",
        coverage: false,
        duration: 6,
        legend: false,
      },
    },

    /* ---------- close-up ---------- */
    {
      id: "closeup",
      level: "Close-up · Mariupol",
      cards: [
        {
          kicker: "Close-up",
          title: "Mariupol, building by building",
          text: [
            "{{damage:*}} Every dot is a building. Damage and demolition appear as they happened, from March 2022; the brighter the dot, the more entries at that address.",
            "The bar on the left is the timeline. The red marker is the period shown on the map.",
          ],
          duration: 8,
        },
        {
          kicker: "Close-up",
          title: "The damage",
          stat: { value: "{n:damage:*}", label: "damaged structures" },
          text: [
            "Satellite damage assessments by UNOSAT from March and May 2022 record {n:damage:*} damaged structures in two districts of Mariupol, Livoberezhnyi and Zhovtnevyi.",
            "{{damage:destroyed}} {n:damage:destroyed} destroyed, {{damage:severe_damage}} {n:damage:severe_damage} with severe and {{damage:moderate_damage}} {n:damage:moderate_damage} with moderate damage. The darker the red, the worse the damage.",
          ],
        },
        {
          kicker: "Close-up",
          title: "One district",
          text: ["Placeholder: a closer look at the district of the building we follow next."],
          map: { center: [37.5567, 47.0946], zoom: 14.2, scrub: null },
        },
      ],
      map: {
        datasets: ["damage"],
        categories: "all",
        areaView: false,
        oblasts: [],
        pins: [],
        center: [37.6, 47.105],
        zoom: 11.2,
        window: FULL,
        scrub: "grow",
        frontline: false,
        coverage: false,
        legend: true,
      },
    },

    /* ---------- the record of a single building ---------- */
    {
      id: "building",
      level: "The record of a single building",
      cards: [
        {
          kicker: "One building",
          title: "Archipa Kuindzhi Street 56, Mariupol",
          text: ["Placeholder: one address, followed from the notice to demolition and to resale as new apartments."],
        },
        {
          kicker: "Document 1 · Notice",
          title: "Announced as ownerless",
          text: [
            "The administration of the Mariupol urban district announces that the house at this address shows signs of being ownerless property, as of 8 December 2025.",
            "The owner is asked to appear in person within 30 calendar days, with a Russian passport or another identity document and documents proving title.",
          ],
          map: { window: ["2025-12-08", "2025-12-08"], scrub: null },
        },
        {
          kicker: "Document 2 · Court decision",
          title: "Recognised as municipal property",
          text: [
            "An inspection on 11 September 2024 could not establish that anyone lived there or who the owner was. The Rosreestr office for the Donetsk People's Republic registered the property as ownerless on 31 October 2024.",
            "Nobody appeared at the hearing. The court granted the application for municipal ownership.",
          ],
          map: { window: ["2024-10-31", "2024-10-31"], scrub: null },
          facts: [
            ["Area", "695.1 m²"],
            ["Address in the decision", "ul. Archipa Kuindzhi 56, also named ul. Artema 56"],
            ["Decision", "Satisfied"],
          ],
        },
        {
          kicker: "Document 3 · Damage record",
          title: "What the damage data holds",
          text: ["The entries of the dot nearest to the address, read live from the data."],
          listing: { dataset: "damage", near: BUILDING, limit: 4 },
          map: { window: FULL, scrub: null },
        },
        {
          kicker: "Document 4 · The new building",
          title: "Sold as Sadovye Kvartaly",
          text: [
            "The plot reappears in a developer's listing for the residential complex Sadovye Kvartaly, with apartments offered for sale.",
          ],
          facts: [
            ["Floors", "16"],
            ["Apartments", "434"],
            ["Parking spaces", "0"],
            ["Land use right", "Lease"],
          ],
          media: { src: "story-media/sadovye-kvartaly-2.png", alt: "Rendering of the Sadovye Kvartaly towers", caption: "Rendering from the listing" },
          map: { window: ["2026-08-06", "2026-08-06"], scrub: null },
        },
      ],
      map: {
        datasets: ["damage", "dispossession"],
        categories: "all",
        areaView: false,
        oblasts: [],
        pins: [],
        basemap: "satellite",
        center: [37.5567, 47.0946],
        zoom: 16.8,
        window: FULL,
        scrub: null,
        frontline: false,
        coverage: false,
        select: BUILDING,
        legend: true,
      },
    },

    /* ---------- end ---------- */
    {
      id: "end",
      level: "End of the tour",
      cards: [
        {
          kicker: "End of the tour",
          title: "Explore the full map",
          text: [
            "Each dot on the map is a document you can open. In the full map you can switch between the two pipelines, filter categories, move the time window and read the entries one by one.",
            'The sources are listed on the <a href="https://git-we1rdna.github.io/bureaucratic-dispossession-website/" target="_blank" rel="noopener">project website</a>.',
          ],
        },
      ],
      map: {
        datasets: ["dispossession", "damage"],
        categories: "all",
        basemap: "map",
        center: CONFIG.views[0].center, // the camera the full map opens with
        zoom: CONFIG.views[0].zoom,
        window: FULL,
        areaView: false,
        legend: false,
      },
    },
  ],
};
