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

const COUNTRY = [
  [22.1, 44.2],
  [40.3, 52.4],
];
const SOUTH_EAST = [
  [30.5, 44.3],
  [40.4, 50.5],
];
const RESEARCH_AREA = [
  [32.4, 45.7],
  [39.4, 49.4],
];
const FRONT_NOW = ["2026-08-01", "2026-12-31"];
const FULL = ["2022-03-01", "2026-12-31"];
const DISPOSSESSION = ["2023-12-01", "2026-12-31"];
const BUILDING = [37.5572, 47.1063]; // Artema (Archipa Kuindzhi) St. 110, Mariupol: estimated from the situation plan, house numbering and the register map
const BLOCK = [37.5575, 47.1078]; // the block of new houses between Metallurgov Ave, Shevchenko Blvd and Artema St.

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
          kicker: "24 February 2022 – today",
          title: "The line moves",
          text: [
            "Since Russia's full-scale invasion in February 2022, the red line, the edge of Russian-occupied territory as mapped by DeepState, has moved with each month. The dashed line is where the front stood on 28 February 2022.",
          ],
          duration: 10,
          map: {
            window: ["2022-02-28", "2026-11-30"],
            scrub: "grow",
            ghost: true,
          },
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
            "Placeholder: why this may amount to forcible transfer and violate international humanitarian law (to be confirmed).",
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
      level: "The data",
      cards: [
        {
          kicker: "The data",
          title: "Where the data comes from",
          text: [
            "The occupation administrations publish their notices on their own websites and channels, and the courts publish their decisions. The archive holds {n:dispossession} records of the two, from December 2023 to August 2026.",
          ],
          duration: 6,
          map: {
            datasets: ["dispossession"],
            window: DISPOSSESSION,
            areaView: false,
            scrub: "slide",
            length: 30,
          },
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
          stat: {
            value: "{n:suspected_ownerless_property}",
            label: "notices in the archive",
          },
          text: [
            "{{suspected_ownerless_property}} Municipal administrations publish the addresses of flats, houses and shops they claim are showing signs of being abandoned.",
            "Each posting gives the owner 30 days to renounce their Ukrainian citizenship and appear in person in a Russian court.",
          ],
        },
        {
          kicker: "Data overview · court cases",
          title: "The courts decide",
          stat: {
            value: "{n:court_case}",
            label: "court cases in the archive",
          },
          text: [
            "{{court_case}} Next, the claims go to court, all of them heard by courts set up by the occupation authorities. The shade of each area represents the number of cases.",
            "From 8 December 2025, the day of the first Mariupol batch, the cases add up on the map as time moves on.",
          ],
          map: {
            categories: ["court_case"],
            areaView: false,
            window: DISPOSSESSION,
            scrub: "grow",
            duration: 8,
          },
        },
        {
          kicker: "Data overview · notices",
          title: "Over 5,000 addresses in one day",
          text: [
            "Nearly three in five postings, 27,191 in all, come from one city: Mariupol, besieged and heavily damaged in spring 2022.",
            "They arrive in batches. On 8 December 2025 the Mariupol administration published more than 5,000 addresses in a single day; on 27 March 2026, another 3,989.",
          ],
          map: {
            center: [37.575, 47.108],
            zoom: 11.6,
            window: ["2025-12-08", "2025-12-08"],
            scrub: null,
          },
        },
        {
          kicker: "Data overview · limits",
          title: "What the data cannot say",
          text: [
            "Hatched areas are occupied territory for which no court records were collected. Blank space there is a gap in the archive, not a finding.",
          ],
          map: {
            bounds: SOUTH_EAST,
            areaView: true,
            coverage: true,
            scrub: null,
          },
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
            "{{damage:*}} Every dot is a building. Damage and demolition appear as they happened, from March 2022. The bar on the left is the timeline; the red marker is the period shown on the map.",
          ],
          duration: 8,
        },
        {
          kicker: "Close-up",
          title: "The damage",
          stat: { value: "{n:damage:*}", label: "damaged structures" },
          text: [
            "Satellite assessments by UNOSAT from March and May 2022 record {n:damage:*} damaged structures in two districts of Mariupol.",
            "{{damage:destroyed}} {n:damage:destroyed} destroyed, {{damage:severe_damage}} {n:damage:severe_damage} severely and {{damage:moderate_damage}} {n:damage:moderate_damage} moderately damaged.",
          ],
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
      level: "The record of a city block",
      cards: [
        {
          kicker: "July 2023 · the plan",
          title: "The plan comes first",
          text: [
            "While Mariupol is still in ruins, the DNR construction ministry approves planning project No. 6 (order No. 80-od, 6 July 2023): a residential zone over the whole block. Garden Quarters, about sixteen houses on nash.dom.rf, is built to it. The first notice in the block follows only on 19 February 2024.",
            "We follow one lot, Artema 110, and read it against its neighbours. It is one case of a method: the city is planned for new owners before its residents have been dealt with on paper. Even the street is renamed twice, Artema, Kuindzhi, Artema, depending on who is in charge.",
          ],
          facts: [
            ["Document", "Planning project No. 6, order No. 80-od"],
            ["Lot", "Zone 4, residential, 5,253 m²"],
          ],
          media: { src: "story-media/block-listing-map.jpg", alt: "Map of the listed new buildings around the lot", caption: "Houses listed on nash.dom.rf around the lot (large marker)" },
          map: { center: BLOCK, zoom: 15.6, window: FULL, scrub: null },
        },
        {
          kicker: "March – May 2022 · damage",
          title: "Destroyed first",
          text: [
            "After the Russian siege, satellite assessments of 14 March and 12 May 2022 mark 24 buildings in this block as damaged: 4 severely, 15 moderately and 5 possibly. Most are recorded without an address.",
            "The siege and the occupation drive residents out. From here on, what is recorded is no longer the damage, but what the occupation administration makes of it on paper.",
          ],
          listing: { dataset: "damage", near: BUILDING, limit: 3 },
          map: { datasets: ["damage"], categories: "all", window: ["2022-05-12", "2022-05-12"], center: BLOCK, zoom: 15.6, scrub: null },
        },
        {
          kicker: "June – September 2022 · demolition",
          title: "Declared beyond repair",
          text: [
            "On 14 June 2022 the occupation administration puts eleven houses of the block on its demolition list, eight of them at “100 % destruction”. On 29 September 2022 six are ordered demolished.",
            "The percentages are the administration's own assessment, not a neutral measurement. A 100 % rating turns a home into a vacant site, and it is made by the same authority that later leases out the land.",
          ],
          facts: [
            ["Artema 94, 96, 98", "100 %, 98 ordered"],
            ["Shevchenko 62, 68, 70", "100 %, all ordered"],
            ["Metallurgov 89, 91", "100 %, both ordered"],
            ["Shevchenko 64 · 64A", "80 % · 70 %"],
          ],
          map: { datasets: ["damage"], categories: "all", window: ["2022-06-14", "2022-09-29"], center: BLOCK, zoom: 15.6, scrub: null },
        },
        {
          kicker: "2024 · the plot",
          title: "Cleared, leased, “empty”",
          text: [
            "On 2 May 2024 the administration leases the plot. The planning plan of 14 June 2024 certifies that no buildings remain on it, based on photographs. A cleared site leaves nothing to dispute, and the former owners appear in none of the documents we hold.",
            "Our best guess for what stood here is Shevchenko 62 or 64, or Artema 98; the marker is an estimate. The archive itself starts when the plot is already clean: the paper trail of the original dispossession is missing.",
          ],
          facts: [
            ["9 Feb 2024", "Plot scheme approved"],
            ["2 May 2024", "Lease agreement"],
            ["14 Jun 2024", "Planning plan: no buildings"],
          ],
          media: { src: "story-media/artema110-situation-plan.jpg", alt: "Situation plan of the plot from the urban planning plan", caption: "Situation plan, 14 June 2024" },
          map: { datasets: ["damage"], categories: "all", window: FULL, center: BUILDING, zoom: 17.2, scrub: null },
        },
        {
          kicker: "30 July 2024 · notices",
          title: "A notice nobody can answer",
          text: [
            "Two months after the lease the administration starts producing evidence. On 30 July 2024 it announces 156 flats of Metallurgov Avenue 119 as “suspected ownerless” in one day: a posting on its own website, stating that the flats show signs of being abandoned.",
            "The people who lived there were driven out by the siege and the occupation. The notice gives them 30 days to appear in person, with a Russian passport or other identity document and proof of title. Whoever does not, or cannot, is recorded as not responding.",
          ],
          map: { datasets: ["dispossession"], categories: ["suspected_ownerless_property"], window: ["2024-07-30", "2024-07-30"], center: BLOCK, zoom: 15.6, scrub: null },
        },
        {
          kicker: "2025 · notices",
          title: "Abandoned, on paper",
          text: [
            "On 2 April 2025 the administration posts 100 notices for flats in Artema 94 and 96, a day later 70 for Shevchenko 64A, and on 8 December 2025 the same houses again. The block holds 510 notices in all.",
            "In 2022 the same administration rated Artema 94 and 96 at 100 % destruction. Now it files their flats as abandoned property: the authority that made the homes uninhabitable documents that nobody claims them.",
          ],
          listing: { dataset: "dispossession", near: BUILDING, limit: 4 },
          map: { datasets: ["dispossession"], categories: ["suspected_ownerless_property"], window: ["2025-04-02", "2025-04-03"], center: BLOCK, zoom: 15.6, scrub: null },
        },
        {
          kicker: "The courts",
          title: "The ruling that makes it lawful",
          text: [
            "A court set up by the occupation authorities turns the file into a ruling. In the case on Kuindzhi 127, 700 metres away, it notes that the interested parties “did not appear and did not declare a right”, and grants municipal ownership. The absence the notice produced is now the ground for the decision.",
            "The judge, Akhtyamova, has 90 cases in the archive: 74 satisfied, 16 left without consideration, none rejected. The records show court, judge, case number and decision, but no address, so the trace cannot be followed back to a flat.",
          ],
          map: {
            datasets: ["dispossession"],
            categories: ["court_case"],
            window: ["2025-04-02", "2025-12-31"],
            center: [37.5531, 47.1022],
            zoom: 14.3,
            pins: [{ lonlat: [37.54131, 47.09514], label: "Court" }],
            scrub: null,
          },
        },
        {
          kicker: "2025 – 2026 · permit and construction",
          title: "Permitted, then built",
          text: [
            "Building permit No. 93-37-060-2025 is issued on 23 October 2025, seventeen months after the lease. The developer, SZ SK Azovsky Bereg, notifies the start of construction on 22 December 2025.",
            "A photograph of 30 October 2026 shows the shell at around five floors and two tower cranes, beside an apartment block that survived. Every step is lawful on paper, which is the point of the paper.",
          ],
          facts: [
            ["31 Jul 2025", "Expertise, positive"],
            ["23 Oct 2025", "Building permit"],
            ["22 Dec 2025", "Construction starts"],
            ["23 Nov 2026", "Permit amended"],
          ],
          media: { src: "story-media/artema110-construction-2026-10-30.jpg", alt: "Construction site on 30 October 2026", caption: "Construction photo of 30 October 2026" },
          map: { datasets: ["damage", "dispossession"], categories: "all", window: ["2026-10-30", "2026-10-30"], center: BUILDING, zoom: 17, scrub: null },
        },
        {
          kicker: "The listing",
          title: "Sold as Garden Quarters",
          text: [
            "The destroyed home returns as a product: 284 apartments at about 200,000 ₽ per m², half of them sold while the shell is still rising.",
            "The documents we hold do not mention the former owners at all.",
            'Source: <a href="https://наш.дом.рф/сервисы/каталог-новостроек/объект/68677" target="_blank" rel="noopener">наш.дом.рф, object 68677</a>',
          ],
          facts: [
            ["Floors", "17"],
            ["Apartments", "284, 143 sold (50 %)"],
            ["Price per m²", "about 200,000 ₽"],
            ["Delivery", "Q1 2028"],
          ],
          media: [
            { alt: "Screenshot of the listing on nash.dom.rf", caption: "nash.dom.rf, object 68677" },
            { src: "story-media/artema110-rendering.jpg", alt: "Rendering of the complex", caption: "Rendering from the listing" },
          ],
          map: { datasets: ["damage", "dispossession"], categories: "all", window: FULL, center: BLOCK, zoom: 15.6, scrub: null },
        },
        {
          kicker: "One block · in sequence",
          title: "The pattern",
          text: [
            "Destroy and displace, declare, demolish, lease, announce, wait, expropriate, sell. The notice and the court are not a way of finding owners. They build a record that the homes were abandoned and nobody came forward, so that the seizure of private property by an occupying power reads as ordinary municipal paperwork.",
            "Each step has a number, a date and a stamp. The data cannot show how each owner left; it shows the paper written afterwards. The link between the damage records and the new houses is drawn by hand, through streets, plans and dates.",
          ],
          facts: [
            ["14 Jun 2022", "11 houses on the demolition list"],
            ["2 May 2024", "Lease of the lot"],
            ["Jul 2024 – Mar 2026", "510 notices in the block"],
            ["23 Oct 2025", "Building permit"],
            ["Q1 2028", "Planned delivery"],
          ],
          map: { datasets: ["damage", "dispossession"], categories: "all", window: FULL, center: BLOCK, zoom: 15.6, scrub: null },
        },
      ],
      map: {
        datasets: ["damage", "dispossession"],
        categories: "all",
        areaView: false,
        oblasts: [],
        pins: [],
        basemap: "satellite",
        center: BLOCK,
        zoom: 15.6,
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
            'Research by the Digital Verification Corps and Design &amp; Computation, supported by the EVZ Foundation. The sources are listed on the <a href="https://git-we1rdna.github.io/bureaucratic-dispossession-website/" target="_blank" rel="noopener">project website</a>.',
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
