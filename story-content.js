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
 *   introduction · record of one block (Mariupol) · the archive (zooming out) · end of the tour
 *
 * Top level
 *   range     [first, last] day of the time bar on the left (YYYY-MM-DD)
 *   fullMap   link of "Full map" and of the button at the end of the story
 *   autoplay  true: the story moves on by itself and starts over after the last card. false: only by hand
 *   idleSeconds  seconds without a touch after which an open panel (records of a dot, help, pop-up)
 *             closes by itself and the story goes on (0 = never)
 *   Opening the page with #chapter in the link starts there (#archive = first card of the chapter,
 *             #archive-2 = its second card)
 *
 * Chapter
 *   id        short name, used in the link story.html#archive
 *   level     label in the top left corner ("The archive")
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
 *   media     { src, alt, caption } or a list of them: pictures. Without src a grey placeholder is shown.
 *             fullscreen: true shows the picture over the whole map instead of in the card (behind the
 *             card and the bars, next to the time bar; the caption is not shown). it fills the screen and
 *             crops; fit: "contain" shows the whole picture instead. One per card
 *   listing   { dataset, near: [lon, lat], limit }: the events of the dot nearest to the point, read
 *             live from the data (date, category, description, sources and pictures)
 *   map       map settings for this card, merged over the chapter's map (same keys as below)
 *   duration  seconds, for a card with map.scrub
 *   stay      seconds the card stays on screen when the story plays by itself. Left out: worked out from
 *             the length of its text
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
 *   overlay    * { url, bounds: [[west, south], [east, north]], opacity }: an unrotated image placed on the map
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
  [29.6, 45.4],
  [41.4, 51.2],
];
const SOUTH_EAST = [
  [32, 45.2],
  [38.9, 49.6],
];
const RESEARCH_AREA = [
  [32, 47],
  [39.45, 48],
];
const RESEARCH_AREA_tight = [
  [37, 48],
  [38.55, 48],
];
const FULL = ["2022-03-01", "2026-12-31"];
const DISPOSSESSION = ["2023-12-01", "2026-12-31"];
const BUILDING = [37.558021, 47.105195]; // Artema (Archipa Kuindzhi) St. 110, Mariupol: estimated from the situation plan, house numbering and the register map
// Building permit site plan, georeferenced (rotation 0): N 47°6'27.76", S 47°6'11.71", E 37°33'36.90", W 37°33'9.54"
const PERMIT_OVERLAY = {
  url: "story-media/artema110-permit-overlay.png",
  bounds: [
    [37.55265, 47.103253], // [west, south]
    [37.56025, 47.107711], // [east, north]
  ],
  opacity: .8,
};
const PERMIT_OVERLAY_light = {
  url: "story-media/artema110-permit-overlay.png",
  bounds: [
    [37.55265, 47.103253], // [west, south]
    [37.56025, 47.107711], // [east, north]
  ],
  opacity: .5,
};
const BLOCK = [37.558021, 47.105195]; // the block of new houses between Metallurgov Ave, Shevchenko Blvd and Artema St.

window.STORY = {
  range: ["2022-02-01", "2026-11-30"],
  fullMap: "index.html",
  autoplay: true,
  idleSeconds: 60,

  chapters: [
    /* ---------- introduction ---------- */
    {
      id: "context",
      level: "Introduction",
      cards: [
        {
          kicker: "24 February 2022 – today",
          title: "War, occupation, and a paper trail",
          text: [
            "The red line, as recorded by DeepState, marks the boundaries of Russian occupation since its full-scale invasion on February 24, 2022. Behind it, cities under siege pushed many Ukrainians out, leaving behind their homes.",
            "Building on an investigation by Human Rights Watch in May 2026, this project documents how Russia is using bureaucratic means to seize civilian property in occupied areas against international law.",
          ],
          duration: 10,
          map: {
            window: ["2022-02-28", "2026-11-30"],
            scrub: "grow",
            ghost: false,
          },
        },
      ],
      map: {
        datasets: [],
        bounds: COUNTRY,
        from: { center: [30.5, 47], zoom: 3, duration: 4000 },
        basemap: "map",
        window: ["2022-02-24", "2022-02-28"],
        areaView: false,
        frontline: true,
        legend: false,
      },
    },

    /* ---------- the record of a single building ---------- */
    {
      id: "building",
      level: "Case Study",
      cards: [
        {
          kicker: "Mariupol, Donetsk Oblast",
          title: "The record of a city block",
          text: [
            "Mariupol was under siege for over three months from February 22nd to May 20th 2022. Thousands of buildings were damaged or destroyed, and many owners fled or were driven out.",
            "For now, we will focus on one block in the city centre, tracing how it was demolished, expropriated, and eventually redeveloped by the occupation authorities.",
          ],
          map: {
            datasets: [],
            basemap: "map",
            categories: "all",
            window: ["2022-02-22", "2022-05-20"],
            center: [37.55, 47.1],
            zoom: 11.6,
            scrub: null,
          },
        },
        {
          kicker: "March – May 2022",
          title: "Destruction from War",
          text: [
            "During the siege on Mariupol, UNOSAT satellite assessments on March 14 and May 12, 2022 identify 24 buildings in this block as damaged: 4 severely, 15 moderately and 5 with possible damage.",
          ],
          map: {
            datasets: ["damage"],
            categories: "all",
            window: ["2022-05-12", "2022-05-12"],
            center: BLOCK,
            zoom: 16.1,
            scrub: null,
            legend: true,
          },
        },
        {
          kicker: "June – September 2022",
          title: "Demolition Orders",
          text: [
            "On 14 June 2022 the occupation administration put eleven structures from this block on its demolition list, eight of them are considered “100% destroyed” by the Russian administration. On 29 September 2022, six are ordered to be demolished.",
            "The percentages are the administration's own assessment, not a neutral measurement. A 100% rating turns a building into a vacant site, and it is determined by the same authority that later leases out the land.",
          ],
          map: {
            datasets: ["damage"],
            categories: "all",
            window: ["2022-06-14", "2022-09-29"],
            center: BLOCK,
            zoom: 16.1,
            scrub: null,
            legend: true,
          },
        },
        {
          kicker: "June 2024",
          title: "Right to a new lot",
          text: [
            "On 14 June 2024 the Operational Headquarters for the Restoration of the Donetsk People's Republic grants this plot to “Specialized Developer ‘AZOVSKIE PROSTORY’”. There is no mention made of preivous owners.",
            //MUST CONFIRM:
            //"AZOVSKIE PROSTROY is a subsidiary of SZ SK Azovsky Bereg. Neither has been listed on OFAC's Sanctions List."
          ],
          media: {
            src: "story-media/artema110-development-plan.png",
            alt: "Development plan of 14 June 2024",
            caption: "Development plan, 14 June 2024",
          },
          map: {
            datasets: ["damage"],
            categories: "all",
            window: ["2024-06-14", "2024-06-14"],
            center: BUILDING,
            zoom: 17.7,
            scrub: null,
            overlay: PERMIT_OVERLAY,
          },
        },
        {
          kicker: "October 2025",
          title: "Construction Permit",
          text: [
            "A. V. Koltsov, the Head of the Municipal Formation of the Mariupol Urban District, approved a construction plan for a 365 unit, 17-story residential apartment building on 23 October 2025.", 
          ],
          media: {
            src: "story-media/artema110-permit-signature.png",
            alt: "Permit signature on 23 October 2025",
            caption: "Permit signature on 23 October 2025",
          },
          map: {
            center: BLOCK,
            zoom: 17,
            window: ["2025-10-23", "2025-10-23"],
            scrub: null,
            overlay: PERMIT_OVERLAY_light,
          },
        },
        {
          kicker: "December 2025",
          title: "Construction begins",
          text: [
            "Three years after the begin of the occupation and seventeen months after their approval, the developer started construction of the new building.",
          ],
          media: {
            src: "story-media/artema110-construction-2026-10-30.jpg",
            alt: "Construction site on 30 October 2026",
            caption: "Construction photo of 30 October 2026",
            //CHECK DATE ON THIS PHOTO
          },
          map: {
            datasets: ["damage", "dispossession"],
            categories: "all",
            window: ["2025-12-22", "2025-12-22"],
            center: BUILDING,
            zoom: 17.5,
            scrub: null,
            overlay: PERMIT_OVERLAY_light,
          },
        },
        {
          kicker: "2026",
          title: "Garden Quarters",
          text: [
            "The destroyed block appeared on a Russian real estate platform: 'Garden Quarters' consists of more than 20 buildings, each housing a few hundred apartments. Of the 284 apartments in Artema 110, half of them sold while the block was still under construction.",
            "Mortgage rates for Russians buying property in occupied Ukraine are as low as 2%.",
            // 'Source: <a href="https://наш.дом.рф/сервисы/каталог-новостроек/объект/68677" target="_blank" rel="noopener">наш.дом.рф, object 68677</a>',
          ],
          facts: [
            ["Floors", "17"],
            ["Apartments", "143 of 284 sold (50 %)"],
            ["Price per m²", "about 200,000 ₽"],
            ["Delivery", "Q1 2028"],
          ],
          media: [
            {
              src: "story-media/GardenQuarters-render2.jpg",
              alt: "Rendering of the complex",
              caption: "Listing on Russia's Unified Information System for Housing Construction",
              fullscreen: false
            },
          ],
          map: {
            datasets: ["damage", "dispossession"],
            categories: "all",
            window: ["2026-01-01", "2026-12-31"],
            center: BLOCK,
            zoom: 16.1,
            scrub: null,
          },
        },
        {
          kicker: "February 2024 – March 2026",
          title: "Dispossessing the block",
          text: [
            "At the same time that permitting and construction is underway at Artema 110, the occupation administration has posted notices on the doors and online of the surrounding flats.",
            "These notices give owners 30 days to appear in person, with a Russian passport and proof of title. Whoever does not, or cannot, forfeits their property.",
          ],
          map: {
            datasets: ["dispossession"],
            categories: ["suspected_ownerless_property"],
            window: ["2024-06-14", "2026-08-30"],
            center: BLOCK,
            zoom: 16.1,
            scrub: null,
          },
        },
        {
          kicker: "February 2024 – March 2026",
          title: "475 notices in one block",
          stat: { value: "475", label: "suspected ownerless notices in this block" },
          text: [
            "Five buildings account for 462 of the notices, each naming a different flat.",
          ],
          facts: [
            ["Shevchenko Blvd 64A", "133"],
            ["Artema St. 96", "123"],
            ["Metallurgov Ave 83", "82"],
            ["Artema St. 94", "74"],
            ["Metallurgov Ave 93", "50"],
            ["7 Proezd 3, 5, 8 and 11", "7 (2, 2, 2 and 1)"],
            ["Metallurgov Ave 95", "2"],
            ["Shevchenko Blvd 52/54", "2"],
            ["Shevchenko Blvd 54", "2"],
          ],
        },
        {
          kicker: "The court",
          title: "The ruling that makes it lawful",
          text: [
            "A court set up by the occupation authorities turns the notice into a ruling and codifies municipal ownership.",
            "The judge responsible for this area has 90 cases in the archive: 74 satisfied, 16 left without consideration, none rejected. The court records redact personal details like name and address, so the trace cannot be followed back to an individual property.",
          ],
          map: {
            datasets: ["dispossession"],
            categories: ["court_case"],
            window: FULL,
            center: [37.5531, 47.1022],
            zoom: 14.8,
            pins: [{ lonlat: [37.54131, 47.09514], label: "Court" }],
            scrub: null,
          },
          // media: {
          //   src: "story-media/CourtWebsiteMariupol.png",
          //   alt: "Official Website of the municipal court Mariupol",
          //   caption: "Official Website of the municipal court Mariupol",
          // },
        },
        
        {
          kicker: "Bureaucratic dispossession",
          title: "The Pattern",
          text: [
            "Destroy and displace, demolish, expropriate, sell. The notice and the court are not a way of finding owners. They build a record that the homes were abandoned and nobody came forward, so that the seizure of private property by an occupying power reads as ordinary municipal paperwork.",
          ],
          map: {
            datasets: ["damage", "dispossession"],
            categories: "all",
            window: FULL,
            center: BLOCK,
            zoom: 16.1,
            scrub: null,
          },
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
        zoom: 16.1,
        window: FULL,
        scrub: null,
        frontline: false,
        coverage: false,
        select: BUILDING,
        legend: true,
      },
    },

    /* ---------- the archive: zooming out ---------- */
    {
      id: "archive",
      level: "The archive",
      cards: [
        {
          kicker: "The archive",
          title: "An archive of dispossession",
          stat: { value: "{n:dispossession}", label: "records in the archive" },
          text: [
            "Zoomed out, the block in Mariupol turns into one dot among thousands. The same patterns of dispossession enforced through bureaucratic procedures can be observed in other occupied areas, including Donetsk, Luhansk, Zaporizhzhia and Kherson regions.",
            "The notices and rulings are published by the occupation authorities themselves, on administration websites, channels and in court registers. Together with the Digital Verification Corps, we collect and analyze these records to form an archive of dispossessions across occupied Ukraine.",
          ],
          duration: 8,
          map: {
            datasets: ["dispossession"],
            categories: "all",
            window: DISPOSSESSION,
            scrub: "grow",
          },
        },
        {
          kicker: "The archive · three kinds of record",
          title: "Notices, rulings, damage",
          text: [
            "{{suspected_ownerless_property}} <b>{n:suspected_ownerless_property} notices</b>: addresses the administration declares abandoned, with 30 days to appear in person.",
            "{{court_case}} <b>{n:court_case} court cases</b>: the rulings that turn a notice into municipal property.",
            "{{damage:*}} <b>{n:damage:*} damage records</b>: based on UNOSAT damage assessments.",
          ],
          map: {
            datasets: ["dispossession", "damage"],
            categories: "all",
            window: FULL,
            scrub: null,
            legend: true,
          },
        },
        {
          kicker: "The archive · notices",
          title: "A city's homes in a day",
          text: [
            "Nearly half of these notices, ca. 27,000 in all, come from Mariupol, and they arrive in batches: more than 5,000 addresses on 8 December 2025, another 3,989 on 27 March 2026.",
          ],
          map: {
            datasets: ["dispossession"],
            categories: ["suspected_ownerless_property"],
            center: [37.575, 47.108],
            zoom: 12.1,
            window: ["2025-12-08", "2025-12-08"],
            scrub: null,
            legend: false,
          },
        },
        {
          kicker: "The archive · court cases",
          title: "The courts make it final",
          text: [
            "{{court_case}} {n:court_case} cases, all heard by courts set up by the occupation authorities. The shade of an area is its number of cases.",
          ],
          map: {
            datasets: ["dispossession"],
            categories: ["court_case"],
            bounds: RESEARCH_AREA_tight,
            areaView: true,
            window: DISPOSSESSION,
            scrub: "grow",
            duration: 8,
          },
        },
        {
          kicker: "The archive · negative space",
          title: "What the map does not show",
          text: [
            "Hatched areas are occupied territory where no court records were collected. Blank space there is a gap in the archive, not proof that nothing happened. Where the records are missing, so are the people they concern.",
          ],
          map: {
            datasets: ["dispossession"],
            categories: ["court_case"],
            bounds: RESEARCH_AREA,
            areaView: true,
            coverage: true,
            scrub: null,
          },
        },
      ],
      map: {
        datasets: ["dispossession"],
        categories: "all",
        basemap: "map",
        areaView: false,
        oblasts: [],
        pins: [],
        bounds: RESEARCH_AREA,
        window: DISPOSSESSION,
        scrub: null,
        frontline: false,
        coverage: false,
        legend: false,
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
            'This project emerged from a transnational working group involving <a href="" target="_blank" rel="noopener">New Practice in Art and Technology at TU Berlin</a>, the <a href="" target="_blank" rel="noopener">Center for Urban History in Lviv</a>, the <a href="" target="_blank" rel="noopener">Invisible University for Ukraine</a> and <a href="" target="_blank" rel="noopener">Bard College Berlin</a>.',
            'It was supported by the Foundation for Remembrance, Responsibility and Future (EVZ).',
            'Sources and additional Info can be found on the <a href="" target="_blank" rel="noopener">project website</a>.'
            // "Each dot on the map is a document you can open. In the full map you can switch between the two pipelines, filter categories, move the time window and read the entries one by one.",
            // 'This project emerged from a transnational working group involving <a href="https://www.newpractice.net/" target="_blank" rel="noopener">New Practice in Art and Technology at TU Berlin</a>, the <a href="https://www.lvivcenter.org/" target="_blank" rel="noopener">Center for Urban History in Lviv</a>, the <a href="https://www.ceu.edu/academics/non-degree/Invisible-University" target="_blank" rel="noopener">Invisible University for Ukraine</a> and <a href="https://berlin.bard.edu/" target="_blank" rel="noopener">Bard College Berlin</a>.',
            // 'It was supported by the Foundation for Remembrance, Responsibility and Future (EVZ).',
            // 'Sources and additional Info can be found on the <a href="https://git-we1rdna.github.io/bureaucratic-dispossession-website/" target="_blank" rel="noopener">project website</a>.'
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
        areaView: true,
        legend: true,
      },
    },
  ],
};
