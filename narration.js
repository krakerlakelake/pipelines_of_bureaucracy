/*
 * Ukraine Time Map: narration
 * ---------------------------
 * The story shown in the "Story" layout: text on one half of the screen, map and timeline
 * on the other. Each chapter sets the map the way a view in config.js does, and the map
 * follows whichever chapter is being read. Readers scroll at their own pace, or let it play.
 * Changes show up on a page reload; no build step.
 *
 * Settings
 *   autoplay        start playing when the story opens (off for visitors who ask their system
 *                   for reduced motion)
 *   resumeAfter     seconds without any scrolling, clicking or key press before playing resumes
 *                   after a reader took over; null = only the play button resumes it
 *   loop            after the last chapter, start again from the first (for an installation)
 *   wordsPerMinute  reading speed used to time each chapter while playing
 *   minSeconds      shortest time a chapter stays on screen while playing
 *
 * Chapters
 *   id         short name, used in the link to a chapter (?layout=story&chapter=court)
 *   kicker     small line above the title
 *   title      the heading
 *   stat       optional big figure: { value, label }, coloured like the category it counts
 *              (or give color: "#…")
 *   text       a list of paragraphs. Simple HTML is fine (<b>, <em>, <a>, <ul>).
 *   seconds    optional: time on screen while playing, instead of the reading-speed estimate
 *   map        what the map shows, with the same keys as a view in config.js:
 *                datasets, center, zoom, bearing, pitch, basemap, window, areaView,
 *                coverage, frontline, legend
 *              plus
 *                categories  category ids to show alone; "damage:*" matches every id starting
 *                            with "damage:". Leave out (or null) to show every category.
 *                timeline    "window" zooms the timeline to the window, otherwise the full range
 *                animate     "grow": the window opens from its start to its end;
 *                            "slide": a window `length` days long slides from start to end
 *                length      days, for "slide"
 *                duration    seconds the animation takes (default 12)
 *                select      [longitude, latitude]: opens the event cards of the nearest dot
 *              Keys left out of a chapter keep the setting from the chapter before
 *              (except categories, which reset to all).
 *
 * In stat values and text:
 *   {n:court_case}   number of events in a category (all dates); "damage:*" adds up matching
 *                    categories, a dataset id counts the dataset, "all" counts everything
 *   {{court_case}}   a coloured dot in the category's map colour
 * Figures typed out by hand (percentages, single days) were counted from the data built on
 * 14 Dec 2026. Recheck them after rebuilding the data.
 */
window.NARRATION = {
  autoplay: true,
  resumeAfter: 40,
  loop: true,
  wordsPerMinute: 160,
  minSeconds: 10,

  chapters: [
    {
      id: "intro",
      kicker: "Bureaucratic pipelines",
      title: "Dispossession by paperwork",
      text: [
        "In occupied Ukraine, property is not only destroyed or seized by force. It is also taken through paperwork: a notice on a municipal website, a court ruling, a demolition order, a decree.",
        "This story follows two of these paper trails through {n:all} records. The map and the timeline move with the text. Scroll at your own pace, or let the story play.",
      ],
      map: {
        datasets: ["dispossession"],
        center: [37.85, 47.7],
        zoom: 7.7,
        basemap: "map",
        window: ["2023-12-01", "2026-11-30"],
        areaView: true,
        coverage: true,
        frontline: true,
      },
    },
    {
      id: "frontline",
      kicker: "Context",
      title: "Behind the line",
      text: [
        "The red line is the edge of Russian-occupied territory on the last day of each month, from February 2022 to November 2026, as mapped by DeepState. As the window on the timeline moves, the line moves with it.",
        "Everything that follows happens behind this line, in places run by administrations installed under occupation.",
      ],
      map: {
        datasets: ["dispossession"],
        center: [36.4, 47.9],
        zoom: 6.1,
        window: ["2022-02-01", "2026-11-30"],
        animate: "slide",
        length: 31,
        duration: 16,
        coverage: false,
        frontline: true,
      },
    },
    {
      id: "announcement",
      kicker: "Court pipeline · 1 · Announcement",
      title: "“Showing signs of being abandoned”",
      stat: { value: "{n:suspected_ownerless_property}", label: "addresses published as ownerless" },
      text: [
        "The first step is a notice. {{suspected_ownerless_property}} Municipal administrations publish the addresses of flats, houses and shops they claim are showing signs of being abandoned.",
        "Each posting gave the owners 30 days to renounce their Ukrainian citizenship and appear in person in a Russian court.",
        "The archive holds postings from about 20 administrations, from December 2023 to November 2026. They cover 274 settlements, most of them in occupied Donetsk oblast, and since the latest update a large share in occupied Kherson oblast as well.",
      ],
      map: {
        datasets: ["dispossession"],
        categories: ["suspected_ownerless_property"],
        center: [37.85, 47.7],
        zoom: 7.7,
        window: ["2023-12-01", "2026-11-30"],
        animate: "grow",
        duration: 14,
        areaView: false,
        coverage: true,
        frontline: true,
      },
    },
    {
      id: "mariupol",
      kicker: "Court pipeline · 1 · Announcement",
      title: "5,050 addresses in one day",
      text: [
        "Nearly three in five postings, 27,191 in all, come from one city: Mariupol, besieged and heavily damaged in spring 2022.",
        "They do not arrive one by one but in batches. On 8 December 2025 the Mariupol administration published 5,050 addresses in a single day. On 27 March 2026 it published another 3,989. On the timeline each batch is a spike.",
      ],
      map: {
        datasets: ["dispossession"],
        categories: ["suspected_ownerless_property"],
        center: [37.575, 47.108],
        zoom: 11.6,
        window: ["2025-12-08", "2025-12-08"],
        areaView: false,
        coverage: true,
        frontline: false,
      },
    },
    {
      id: "court",
      kicker: "Court pipeline · 2 · Court decision",
      title: "The court almost always agrees",
      stat: { value: "{n:court_case}", label: "court cases" },
      text: [
        "Next, the claims go to court. {{court_case}} The archive holds {n:court_case} cases from 22 courts, all of them courts of the so-called Donetsk People's Republic. Each court's area is shaded by its cases in the time window, darker for more.",
        // VERIFY: the 53 days assume a court case's date in the data is the day it was registered.
        "7,027 claims, 82%, were satisfied. 169, about one in fifty, were refused. Most of the rest were returned or left without consideration. Half of all rulings came within 53 days of the case being registered.",
      ],
      map: {
        datasets: ["dispossession"],
        categories: ["court_case"],
        center: [37.85, 47.7],
        zoom: 7.7,
        window: ["2024-01-01", "2026-08-31"],
        animate: "grow",
        duration: 12,
        areaView: true,
        coverage: true,
        frontline: true,
      },
    },
    {
      id: "gaps",
      kicker: "A note on the archive",
      title: "What the map does not show",
      text: [
        "The map can only show records that were collected. Court records were retrieved for occupied Donetsk oblast, and for nowhere else: three Kherson courts were sought, but hold no cases. So occupied Kherson is hatched along with Luhansk, Zaporizhzhia and Crimea.",
        "The hatching is about court records alone. Notices were collected far more widely, so red dots do appear on hatched ground: there the notices are held and the court records are not. An empty space under the hatching is a gap in the archive, not a finding. Inside a documented court area, “no cases in this period” does mean what it says.",
      ],
      map: {
        datasets: ["dispossession"],
        center: [35.7, 46.95],
        zoom: 6.1,
        window: ["2024-01-01", "2026-08-31"],
        areaView: true,
        coverage: true,
        frontline: true,
      },
    },
    {
      id: "damage",
      kicker: "Condemnation pipeline · Damage",
      title: "It starts with destruction",
      stat: { value: "{n:damage:*}", label: "damaged structures" },
      text: [
        "The second paper trail runs through Mariupol. Satellite damage assessments by UNOSAT from March and May 2022 record {n:damage:*} damaged structures in two districts, Livoberezhnyi and Zhovtnevyi.",
        "{{damage:destroyed}} {n:damage:destroyed} destroyed, {{damage:severe_damage}} {n:damage:severe_damage} with severe and {{damage:moderate_damage}} {n:damage:moderate_damage} with moderate damage. The darker the red, the worse the damage.",
      ],
      map: {
        datasets: ["damage"],
        categories: ["damage:*"],
        center: [37.6, 47.105],
        zoom: 11.9,
        basemap: "map",
        window: ["2022-03-01", "2022-05-31"],
        legend: true,
        coverage: false,
        frontline: false,
      },
    },
    {
      id: "planned",
      kicker: "Condemnation pipeline · 1 · Planned demolition",
      title: "One list, one day",
      stat: { value: "{n:planned_demolition}", label: "buildings declared for demolition" },
      text: [
        "On 14 June 2022 the occupation administration published a reconstruction list declaring {n:planned_demolition} buildings in these two districts for demolition. {{planned_demolition}}",
        "The list gives a degree of destruction for each building. 188 are recorded as 100% destroyed. The other 276 are recorded at between 65% and 95%.",
      ],
      map: {
        datasets: ["damage"],
        categories: ["damage:*", "planned_demolition"],
        window: ["2022-03-01", "2022-06-30"],
        legend: true,
      },
    },
    {
      id: "ordered",
      kicker: "Condemnation pipeline · 2 · Ordered demolition",
      title: "Orders, building by building",
      stat: { value: "{n:ordered_demolition}", label: "demolition orders" },
      text: [
        "Then come the orders. {{ordered_demolition}} The official DNR demolition registry lists {n:ordered_demolition} of them for these buildings. 278 were issued between August and December 2022. The rest followed until October 2024.",
        "200 of the orders were issued by the DNR State Defense Committee (GKO DNR). For the others the registry does not name the issuing body.",
      ],
      map: {
        datasets: ["damage"],
        categories: ["planned_demolition", "ordered_demolition"],
        window: ["2022-06-01", "2024-10-31"],
        animate: "grow",
        duration: 10,
        legend: true,
      },
    },
    {
      id: "land",
      kicker: "Condemnation pipeline · 3 · Land grant",
      title: "The land goes to developers",
      stat: { value: "{n:land_grant}", label: "plots granted without auction" },
      text: [
        "The last step. {{land_grant}} By orders signed by Denis Pushilin, head of the so-called DNR, plots of land are handed to developers without an auction.",
        "The archive holds {n:land_grant} such grants: three in September 2023 and sixteen between April and August 2026. Several sit at the same locations as buildings on the demolition list.",
      ],
      map: {
        datasets: ["damage"],
        categories: ["ordered_demolition", "land_grant"],
        center: [37.6, 47.1],
        zoom: 11.9,
        window: ["2022-06-01", "2026-08-31"],
        animate: "grow",
        duration: 10,
        legend: true,
      },
    },
    {
      id: "address",
      kicker: "One address",
      title: "Avenue Pobedy 106",
      text: [
        "One apartment building in the Livoberezhnyi district, followed through the records:",
        "<ul>" +
          "<li><b>7 May 2022</b> UNOSAT records moderate damage at three points within about 80 metres of it.</li>" +
          "<li><b>14 June 2022</b> The reconstruction list records it as 80% destroyed and declares it for demolition.</li>" +
          "<li><b>29 September 2022</b> Order No. 56 of the GKO DNR orders its demolition.</li>" +
          "<li><b>12 August 2026</b> Order No. 302 grants the land to a developer, without an auction.</li>" +
          "</ul>",
        "The cards beside the map list the official records for this address.",
      ],
      map: {
        datasets: ["damage"],
        center: [37.6705, 47.1064],
        zoom: 16.4,
        basemap: "satellite",
        window: ["2022-03-01", "2026-08-31"],
        select: [37.670393, 47.106346],
        legend: true,
      },
    },
    {
      id: "explore",
      kicker: "Explore",
      title: "Every dot is a record",
      text: [
        "Each dot on this map is a document you can open. In the full map you can switch between the two pipelines, filter categories, move the time window and read the entries one by one.",
        'The sources are listed on the <a href="https://git-we1rdna.github.io/bureaucratic-dispossession-website/" target="_blank" rel="noopener">project website</a>.',
      ],
      map: {
        datasets: ["dispossession"],
        center: [37.85, 47.7],
        zoom: 7.7,
        basemap: "map",
        window: ["2026-02-01", "2026-08-31"],
        areaView: true,
        coverage: true,
        frontline: true,
        legend: false,
      },
    },
  ],
};
