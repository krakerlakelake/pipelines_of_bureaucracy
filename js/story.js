/*
 * story.js: the scroll story
 * --------------------------
 * Builds the cards of story-content.js and ties the map to the scroll position.
 *
 *   - One chapter per screen. The page snaps (CSS scroll-snap) from chapter to chapter, by swipe,
 *     scroll or the step buttons. The chapter on screen is simply round(scrollY / screen height),
 *     so going back or forth gives the same result.
 *   - The map sits in the background and cannot be moved by hand, but a tap on a dot opens its
 *     records in a panel in place of the card. When a chapter settles it sets the
 *     map through TM.applyView (datasets, categories, camera, base map, time window, layers).
 *   - Chapters with map.scrub then play the time window out by themselves over `duration`
 *     seconds. Entering a chapter, from either side, always starts it from its beginning.
 *   - The cards are docked at the bottom of the screen; the map gets the space above them.
 *   - Everything else here is navigation: chapter bar, step buttons, keys, #chapter links,
 *     the vertical time bar and the pop-up on the way to the full map.
 *   - The story plays by itself, card after card, and starts over after the last one.
 */
(function () {
  const TM = window.TM;
  const CONFIG = window.CONFIG;
  const ST = window.STORY;
  const root = document.getElementById("story");
  if (!root || !ST || !Array.isArray(ST.chapters) || !ST.chapters.length) return;

  const D = TM.data;
  const S = TM.state;
  const map = TM.map;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => TM.escapeHTML(s == null ? "" : String(s));
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const pad2 = (n) => String(n).padStart(2, "0");
  const reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  const FLY_MS = 2200;
  const FLY_CURVE = 0.7; // MapLibre default is 1.42; lower keeps long flights from zooming far out first
  const PLAY_DELAY = 0.5; // a scrub step starts playing after this share of the camera flight
  const DEFAULT_DURATION = 6; // seconds a scrub step plays
  const DATA_MS = 90; // the map data follows the playing window at this interval; the time bar moves every frame

  /* ---------- steps ----------
   * Every card of a chapter is one step (one screen). Map settings carry over from step to step,
   * so a step looks the same whether it is reached by scrolling on or by jumping straight to it.
   * A card may carry its own `map` (merged over the chapter's map); a card without one leaves
   * the map alone while the chapter is on screen.
   */
  const INHERIT = ["datasets", "center", "zoom", "bounds", "bearing", "pitch", "basemap", "window", "areaView", "frontline", "coverage", "legend", "outlines"];
  const v0 = CONFIG.views[0];
  const carried = { datasets: v0.datasets, center: v0.center, zoom: v0.zoom, basemap: v0.basemap, window: v0.window, coverage: false };
  const nCh = ST.chapters.length;
  const chFirst = [];
  const chapters = [];
  ST.chapters.forEach((c, ci) => {
    const cards = c.cards && c.cards.length ? c.cards : [{}];
    const cid = c.id || "chapter-" + (ci + 1);
    chFirst.push(chapters.length);
    cards.forEach((card, k) => {
      const m = { ...(c.map || {}), ...(card.map || {}) };
      if (card.map && (card.map.center || card.map.zoom) && !card.map.bounds) delete m.bounds;
      if (card.map && card.map.bounds) { delete m.center; delete m.zoom; }
      for (const key of INHERIT) if (m[key] !== undefined) carried[key] = m[key];
      if (m.bounds) { delete carried.center; delete carried.zoom; }
      else if (m.center || m.zoom) delete carried.bounds;
      chapters.push({
        ...c,
        id: k ? `${cid}-${k + 1}` : cid,
        ch: ci,
        k,
        n: cards.length,
        card,
        same: k > 0 && !card.map,
        // the legend is asked for card by card (legend: true in the card's own map), so a chapter-wide setting doesn't put it on every screen
        view: { ...carried, legend: (card.map && card.map.legend) || false },
        categories: m.categories || "all",
        scrub: m.scrub || null,
        ghost: !!m.ghost,
        from: m.from || null,
        length: m.length,
        duration: (card.duration > 0 ? card.duration : c.duration > 0 ? c.duration : DEFAULT_DURATION) * 1000,
        oblasts: m.oblasts || [],
        pins: m.pins || [],
        select: m.select || null,
        overlay: m.overlay || null,
      });
    });
  });

  /* ---------- {n:…} counts and {{…}} swatches ---------- */
  const counts = {};
  function count(spec) {
    if (counts[spec] !== undefined) return counts[spec];
    let n = 0;
    const ds = D.datasets.find((d) => d.id === spec);
    if (spec === "all") n = D.nEvents;
    else if (ds) { for (let i = 0; i < D.nEvents; i++) if (D.evDs[i] === ds.index) n++; }
    else {
      const ids = new Set(TM.matchAssocs([spec]));
      if (!ids.size) { console.warn(`story: no category matches {n:${spec}}`); return (counts[spec] = null); }
      for (let i = 0; i < D.nEvents; i++) {
        for (let k = D.evAssocStart[i]; k < D.evAssocStart[i + 1]; k++) if (ids.has(D.evAssoc[k])) { n++; break; }
      }
    }
    return (counts[spec] = n);
  }
  function fill(html) {
    return String(html)
      .replace(/\{\{([^{}]+)\}\}/g, (_, id) => {
        const a = D.assocs[TM.matchAssocs([id.trim()])[0]];
        if (!a) { console.warn(`story: no category {{${id}}}`); return ""; }
        return `<i class="sw" style="background:${esc(a.color)}" title="${esc(a.title)}"></i>`;
      })
      .replace(/\{n:([^{}]+)\}/g, (_, spec) => {
        const n = count(spec.trim());
        return n === null ? "?" : n.toLocaleString("en-GB");
      });
  }

  /* ---------- cards ---------- */
  const IMG = /\.(png|jpe?g|gif|webp|avif)(\?|#|$)/i;

  function listingHTML(spec) {
    const ds = D.datasets.find((d) => d.id === spec.dataset);
    if (!ds || !spec.near) return "";
    const [lon, lat] = spec.near;
    const k = Math.cos((lat * Math.PI) / 180);
    let best = -1, bestD = Infinity;
    for (let l = ds.locStart; l < ds.locEnd; l++) {
      if (D.locStart[l] === D.locStart[l + 1]) continue;
      const dx = (D.locLon[l] - lon) * k, dy = D.locLat[l] - lat, d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = l; }
    }
    if (best < 0) return "";
    const evs = [];
    for (let j = D.locStart[best]; j < D.locStart[best + 1]; j++) evs.push(D.locEvents[j]);
    evs.sort((a, b) => D.evDay[a] - D.evDay[b]);
    const rows = evs.slice(0, spec.limit || 6).map((i) => {
      const ev = TM.eventInfo(i);
      const cats = ev.assocs.filter((a) => a.mode === "CATEGORY" && !a.pseudo);
      const chips = cats.map((a) => `<span class="chip"><i style="background:${esc(a.color)}"></i>${esc(a.title)}</span>`).join("");
      const paths = ev.sources.flatMap((s) => s.paths || []);
      const imgs = paths.filter((p) => IMG.test(p)).slice(0, 2).map((p) => `<img src="${esc(p)}" alt="" loading="lazy">`).join("");
      const links = paths.filter((p) => !IMG.test(p)).map((p) => `<a href="${esc(p)}" target="_blank" rel="noopener">${esc(p.replace(/^https?:\/\//, "").slice(0, 48))}</a>`).join("");
      return `<li><div class="ls-top"><span class="ls-date">${TM.fmtDay(ev.day)}</span>${chips}</div>
        <p>${esc(ev.description)}</p>${imgs ? `<div class="ls-imgs">${imgs}</div>` : ""}${links}</li>`;
    });
    const more = evs.length > rows.length ? `<p class="ls-more">+ ${evs.length - rows.length} more in the full map</p>` : "";
    return `<ul class="listing">${rows.join("")}</ul>${more}`;
  }

  function cardHTML(c) {
    const text = [].concat(c.text || []).map((t) => (/^\s*</.test(t) ? fill(t) : `<p>${fill(t)}</p>`)).join("");
    let stat = "";
    if (c.stat) {
      const counted = /\{n:([^{}]+)\}/.exec(c.stat.value || "");
      const a = counted && D.assocs[TM.matchAssocs([counted[1].trim()])[0]];
      const color = c.stat.color || (a && a.color);
      stat = `<div class="stat"><b${color ? ` style="color:${esc(color)}"` : ""}>${fill(c.stat.value)}</b><span>${fill(c.stat.label || "")}</span></div>`;
    }
    const media = [].concat(c.media || []).filter((md) => !(md.fullscreen && md.src)).map((md) => {
      const img = md.src ? `<img src="${esc(md.src)}" alt="${esc(md.alt || "")}" loading="lazy">` : `<div class="ph" role="img" aria-label="Picture to follow"></div>`;
      return `<figure>${img}${md.caption ? `<figcaption>${esc(md.caption)}</figcaption>` : ""}</figure>`;
    }).join("");
    const facts = c.facts && c.facts.length
      ? `<dl class="facts">${c.facts.map(([k, v]) => `<div><dt>${fill(k)}</dt><dd>${fill(v)}</dd></div>`).join("")}</dl>`
      : "";
    return `<article class="card">
      ${c.kicker ? `<p class="kicker">${esc(c.kicker)}</p>` : ""}
      ${c.title ? `<h2>${esc(c.title)}</h2>` : ""}
      ${stat}${text}${facts}${media}${c.listing ? listingHTML(c.listing) : ""}
    </article>`;
  }

  /* ---------- markup ---------- */
  const total = chapters.length;
  root.innerHTML = chapters.map((c, i) => {
    const end = i === total - 1
      ? `<article class="card end"><p class="kicker">End of the story</p>
           <div class="btns"><a class="btn" data-act="map" href="${esc(ST.fullMap || "index.html")}">Explore the full map</a><button type="button" class="btn" data-act="restart">Restart narrative</button></div></article>`
      : "";
    return `<section class="ch" id="ch-${esc(c.id)}" data-i="${i}">
      <div class="sheet">${cardHTML(c.card)}${end}</div>
    </section>`;
  }).join("");

  const els = [...root.querySelectorAll(".ch")];

  /* ---------- full-screen pictures (media.fullscreen): between the map and the cards, next to the time bar ---------- */
  const backdrop = document.createElement("div");
  backdrop.id = "backdrop";
  $("map").after(backdrop);
  const backdropImgs = chapters.map((c) => {
    const md = [].concat(c.card.media || []).find((m) => m.fullscreen && m.src);
    if (!md) return null;
    const img = document.createElement("img");
    img.src = md.src;
    img.alt = md.alt || "";
    if (md.fit) img.style.objectFit = md.fit;
    backdrop.appendChild(img);
    return img;
  });
  const segsEl = $("segs");
  segsEl.innerHTML = ST.chapters.map((c, i) => `<button type="button" data-i="${i}" title="${esc(c.level || c.id)}" aria-label="Chapter ${i + 1}: ${esc(c.level || c.id)}"><i><b></b></i></button>`).join("");
  const segs = [...segsEl.querySelectorAll("button")];
  const bars = segs.map((s) => s.querySelector("b"));

  /* ---------- layout: padding and zoom of the map for the space the docked cards take ---------- */
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const railW = () => $("rail").offsetWidth;
  const sheetH = (i) => { const s = els[i] && els[i].querySelector(".sheet"); return s ? s.offsetHeight : 0; };
  // the map is fitted above the tallest card of the chapter, so it does not move between its cards
  const chSheetH = (i) => Math.max(...chapters.map((s, k) => (s.ch === chapters[i].ch ? sheetH(k) : 0)));
  function setSheetVar(i) {
    document.documentElement.style.setProperty("--sheet-h", sheetH(i) + "px");
    fitLegend();
  }
  // a long legend that would run into the card is left out (map.js shows it again on the next change)
  function fitLegend() {
    const top = innerHeight - parseFloat(getComputedStyle(els[0]).paddingBottom) - sheetH(shown);
    for (const k of [$("key-legend"), $("area-legend")]) if (!k.hidden && k.getBoundingClientRect().bottom > top) k.hidden = true;
  }
  function layoutFor(i) {
    const W = innerWidth, H = innerHeight;
    const top = Math.round($("hud").getBoundingClientRect().top + 3.2 * rem());
    const l = railW(), r = 0, b = Math.round(chSheetH(i) + 1.8 * rem());
    const visW = Math.max(120, W - l - r), visH = Math.max(120, H - top - b);
    const zoom = clamp(Math.log2(Math.min(visW / 900, visH / 600)), -2, 0.6);
    const m = 0.04 * Math.min(visW, visH); // breathing room around bounds
    // a point (building) sits higher than the middle of the screen only by half the card's height, so it stays near the centre
    const pb = Math.round(b * 0.5);
    return { padding: { top, bottom: pb, left: l, right: r }, zoom, fit: { top: top + m, bottom: b + m, left: l + m, right: r + m } };
  }

  /* ---------- time window of a chapter at play progress p (0–1) ---------- */
  function windowAt(c, p) {
    const w = c.view.window;
    const a = TM.dayFromISO(w[0]), b = TM.dayFromISO(w[1]);
    if (!c.scrub) return [a, b];
    const t = clamp(p, 0, 1);
    if (c.scrub === "slide") {
      const len = Math.max(1, Math.min(c.length || 30, b - a + 1));
      const s = Math.round(a + (b - len + 1 - a) * t);
      return [s, s + len - 1];
    }
    return [a, Math.max(a, Math.round(a + (b - a) * t))];
  }
  function setScrub(c, p) {
    const w = windowAt(c, p);
    if (w[0] !== S.window[0] || w[1] !== S.window[1]) TM.update({ window: w });
  }

  /* ---------- oblast outlines and pins (drawn with MapLibre, under the dots) ---------- */
  let oblastsReady = false;
  let activeChapter = null;
  function initOblasts() {
    if (oblastsReady || map.getSource("oblasts")) return;
    const before = map.getLayer("frontline-casing") ? "frontline-casing" : undefined;
    map.addSource("oblasts", { type: "geojson", data: "data/oblasts.geojson" });
    // lit oblasts get a dark line on a white casing, so they read on both the street map and the satellite
    map.addLayer({ id: "oblast-fill", type: "fill", source: "oblasts", paint: { "fill-color": "#000000", "fill-opacity": 0 } }, before);
    map.addLayer({ id: "oblast-casing", type: "line", source: "oblasts", layout: { "line-join": "round" }, paint: { "line-color": "#ffffff", "line-opacity": 0, "line-width": 0 } }, before);
    map.addLayer({ id: "oblast-line", type: "line", source: "oblasts", layout: { "line-join": "round" }, paint: { "line-color": "#111111", "line-opacity": 0, "line-width": 1 } }, before);
    oblastsReady = true;
    initRef();
    if (activeChapter) { setOblasts(activeChapter); setRef(activeChapter); }
  }
  if (map.isStyleLoaded()) initOblasts();
  else { map.once("style.load", initOblasts); map.once("load", initOblasts); }

  function setOblasts(c) {
    if (!oblastsReady) return;
    const lit = ["match", ["get", "name"], c.oblasts.length ? c.oblasts : ["-"], true, false];
    map.setPaintProperty("oblast-fill", "fill-opacity", ["case", lit, 0.08, 0]);
    map.setPaintProperty("oblast-casing", "line-opacity", ["case", lit, 0.8, 0]);
    map.setPaintProperty("oblast-casing", "line-width", ["case", lit, 5, 0]);
    map.setPaintProperty("oblast-line", "line-opacity", ["case", lit, 0.95, c.view.outlines ? 0.3 : 0]);
    map.setPaintProperty("oblast-line", "line-width", ["case", lit, 2, 0.8]);
  }

  /* ---------- reference line: the frontline at the start of a playing window, dashed, so the change shows ---------- */
  const EMPTY = { type: "FeatureCollection", features: [] };
  let refSnaps = null, refToken = 0;
  const frontCfg = CONFIG.frontline || {};
  if (frontCfg.index) {
    fetch(frontCfg.index).then((r) => r.json()).then((meta) => {
      const folder = frontCfg.index.replace(/[^/]*$/, "");
      refSnaps = (meta.snapshots || []).map((s) => ({ day: TM.dayFromISO(s.date), url: folder + s.file })).sort((a, b) => a.day - b.day);
      if (activeChapter) setRef(activeChapter);
      renderStrip(); // the line of the time bar stops at the last snapshot
    }).catch(() => {});
  }
  function initRef() {
    const before = map.getLayer("frontline-casing") ? "frontline-casing" : undefined;
    map.addSource("frontline-ref", { type: "geojson", data: EMPTY });
    map.addLayer({ id: "frontline-ref-casing", type: "line", source: "frontline-ref", paint: { "line-color": "#000", "line-opacity": 0.5, "line-width": 4 } }, before);
    map.addLayer({ id: "frontline-ref", type: "line", source: "frontline-ref", paint: { "line-color": "#fff", "line-opacity": 0.9, "line-width": 2, "line-dasharray": [2, 2] } }, before);
  }
  function setRef(c) {
    const src = map.getSource("frontline-ref");
    if (!src) return;
    const token = ++refToken;
    if (!c.ghost || !c.view.frontline || !refSnaps) return src.setData(EMPTY);
    const d0 = TM.dayFromISO(c.view.window[0]);
    let snap = null;
    for (const s of refSnaps) if (s.day <= d0) snap = s;
    if (!snap) return src.setData(EMPTY);
    fetch(snap.url).then((r) => r.json()).then((g) => { if (token === refToken) src.setData(g); }).catch(() => {});
  }

  /* ---------- georeferenced image over the map: map.overlay = { url, bounds: [[west, south], [east, north]], opacity } ---------- */
  let overlayUrl = null, mapReady = false;
  // same start-up check as initOblasts; isStyleLoaded() must not be asked later, it is false while tiles load
  const onReady = () => { if (mapReady) return; mapReady = true; if (activeChapter) setOverlay(activeChapter); };
  if (map.isStyleLoaded()) onReady();
  else { map.once("style.load", onReady); map.once("load", onReady); }
  function setOverlay(c) {
    const o = c.overlay;
    if (!mapReady) return;
    if (!o) {
      if (map.getLayer("story-overlay")) map.setPaintProperty("story-overlay", "raster-opacity", 0);
      return;
    }
    const [[w, s], [e, n]] = o.bounds;
    const coordinates = [[w, n], [e, n], [e, s], [w, s]];
    const src = map.getSource("story-overlay");
    if (!src) {
      map.addSource("story-overlay", { type: "image", url: o.url, coordinates });
      map.addLayer({ id: "story-overlay", type: "raster", source: "story-overlay", paint: { "raster-opacity": 0, "raster-fade-duration": 0, "raster-resampling": "linear" } }, map.getLayer("frontline-casing") ? "frontline-casing" : undefined);
    } else if (overlayUrl !== o.url) src.updateImage({ url: o.url, coordinates });
    overlayUrl = o.url;
    map.setPaintProperty("story-overlay", "raster-opacity", o.opacity !== undefined ? o.opacity : 1);
  }

  let markers = [];
  function setPins(c) {
    markers.forEach((m) => m.remove());
    markers = c.pins.map((p) => {
      const el = document.createElement("div");
      el.className = "pin";
      el.innerHTML = `<i></i>${p.label ? `<span>${esc(p.label)}</span>` : ""}`;
      return new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat(p.lonlat).addTo(map);
    });
  }

  function selectNearest([lon, lat]) {
    const k = Math.cos((lat * Math.PI) / 180);
    let best = -1, bestD = Infinity;
    for (let l = 0; l < D.nLocs; l++) {
      if (!S.datasetOn[D.locDs[l]] || D.locStart[l] === D.locStart[l + 1]) continue;
      const dx = (D.locLon[l] - lon) * k, dy = D.locLat[l] - lat, d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = l; }
    }
    if (best >= 0) TM.update({ selectedLoc: best });
  }

  /* ---------- playing a scrub step ----------
   * The time bar is moved here, every frame, from the play progress. The map data is updated
   * only every DATA_MS: recomputing and redrawing the dots is slow and made the bar skip.
   */
  let playRaf = 0, playTimer = 0, playP = 0, playToken = 0, live = null, lastData = 0;
  function stopPlay() {
    playToken++;
    cancelAnimationFrame(playRaf);
    clearTimeout(playTimer);
    if (live) { live = null; renderStrip(); }
  }
  // the bar of a chapter fills steadily over the time its cards stay on screen (p: share of card i that has passed)
  function setProgress(i, p) {
    const c = chapters[i];
    bars.forEach((b, k) => { b.style.transform = `scaleX(${k < c.ch ? 1 : k === c.ch ? ((c.k + p) / c.n).toFixed(3) : 0})`; });
  }
  // `from`: the progress to go on from, after a pause
  function startPlay(i, delay, from = 0) {
    stopPlay();
    const c = chapters[i];
    const token = playToken;
    playP = from;
    if (!c.scrub) return;
    setScrub(c, from);
    if (reduceMotion) { playP = 1; setScrub(c, 1); return; }
    playTimer = setTimeout(() => {
      const t0 = performance.now() - from * c.duration;
      const tick = (t) => {
        if (token !== playToken) return;
        playP = clamp((t - t0) / c.duration, 0, 1);
        live = windowAt(c, playP);
        renderStrip();
        if (playP >= 1 || t - lastData >= DATA_MS) { lastData = t; setScrub(c, playP); }
        if (playP < 1) playRaf = requestAnimationFrame(tick);
        else live = null;
      };
      playRaf = requestAnimationFrame(tick);
    }, delay);
  }

  /* ---------- applying a step ---------- */
  let applied = -1;
  // center and zoom that put the bounds in the free part of the screen, whatever its shape
  function fitBounds(b, pad) {
    // cameraForBounds adds the map's current padding to the given one, so a fit made right after a padded
    // (centre/zoom) view lands far off; measure with a clean transform and restore it right away
    const saved = map.getPadding();
    map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    const cam = map.cameraForBounds(b, { padding: pad });
    map.setPadding(saved);
    return { center: cam.center, zoom: cam.zoom };
  }
  // the next card of a chapter: the map stays as it is
  const continues = (i) => applied >= 0 && chapters[i].same && chapters[applied].ch === chapters[i].ch;
  function cameraFor(i) {
    const c = chapters[i], L = layoutFor(i);
    return c.view.bounds
      ? { ...fitBounds(c.view.bounds, L.fit), padding: { top: 0, bottom: 0, left: 0, right: 0 } }
      : { center: c.view.center, zoom: c.view.zoom + L.zoom, padding: L.padding };
  }
  // a step with `from` starts far out and flies in to its own view
  function flyIn(i) {
    const c = chapters[i];
    map.jumpTo({ center: c.from.center, zoom: c.from.zoom, bearing: 0, pitch: 0, padding: { top: 0, bottom: 0, left: 0, right: 0 } });
    TM.applyView({ ...c.view, ...cameraFor(i), id: "story:" + c.id, categories: c.categories, flyDuration: c.from.duration || 4500, flyCurve: FLY_CURVE });
  }
  function applyChapter(i, instant) {
    const c = chapters[i];
    setSheetVar(i);
    if (!instant && continues(i)) { applied = i; return; }
    const first = applied < 0;
    applied = i;
    activeChapter = c;
    const cam = cameraFor(i);
    if (!instant) { stopPlay(); playP = 0; }
    TM.applyView({
      ...c.view,
      ...cam,
      id: "story:" + c.id,
      categories: c.categories,
      flyDuration: first || reduceMotion || instant ? 0 : FLY_MS,
      flyCurve: FLY_CURVE,
    });
    if (c.scrub) setScrub(c, playP);
    if (c.select) selectNearest(c.select);
    setOblasts(c);
    setRef(c);
    setOverlay(c);
    setPins(c);
    if (instant) return;
    const fly = first && c.from && !reduceMotion;
    if (fly) flyIn(i);
    startPlay(i, fly || !(first || reduceMotion) ? FLY_MS * PLAY_DELAY : 0);
  }

  // the chapter on screen is applied once the reader has stayed on it for a moment
  let applyTimer = 0;
  function scheduleApply() {
    clearTimeout(applyTimer);
    applyTimer = setTimeout(() => applyChapter(shown), applied < 0 ? 0 : 140);
  }

  /* ---------- scroll ----------
   * Sections are one screen high and snap, so the chapter on screen is the nearest one.
   */
  let shown = -1, ticking = false;
  function showChapter(i) {
    closeDot();
    const same = continues(i) && shown >= 0;
    shown = i;
    since = performance.now();
    passed = 0;
    els.forEach((el, k) => el.classList.toggle("active", k === i));
    backdropImgs.forEach((img, k) => img && img.classList.toggle("on", k === i));
    renderHud(i);
    if (!same) stopPlay();
    history.replaceState(null, "", "#" + chapters[i].id);
    $("prev").disabled = i === 0;
    $("next").disabled = i === total - 1;
    scheduleApply();
  }
  function onScroll() {
    ticking = false;
    const i = clamp(Math.round(scrollY / (els[0].offsetHeight || innerHeight)), 0, total - 1);
    if (i !== shown) showChapter(i);
  }
  addEventListener("scroll", () => {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });

  function relayout() {
    closeDot();
    scrollTo({ top: els[Math.max(0, shown)].offsetTop, behavior: "auto" });
    if (applied >= 0) applyChapter(applied, true);
    drawDensity();
  }
  addEventListener("resize", relayout);
  if ("ResizeObserver" in window) new ResizeObserver(() => { if (shown >= 0) setSheetVar(shown); }).observe(root); // pictures loading change the card height

  /* ---------- HUD ---------- */
  function renderHud(i) {
    const c = chapters[i];
    $("hud-n").textContent = `${pad2(c.ch + 1)} / ${pad2(nCh)}${c.n > 1 ? ` · ${c.k + 1} of ${c.n}` : ""}`;
    $("hud-level").textContent = c.level || "";
    segs.forEach((s, k) => s.classList.toggle("on", k === c.ch));
  }

  /* ---------- jumping: always relative to the chapter asked for last, so fast taps add up ---------- */
  let pending = -1, pendingTimer = 0;
  function goTo(i) {
    i = clamp(i, 0, total - 1);
    pending = i;
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(() => { pending = -1; }, 1200);
    scrollTo({ top: els[i].offsetTop, behavior: reduceMotion ? "auto" : "smooth" });
  }
  function step(dir) {
    if (!ask.hidden) return;
    goTo((pending >= 0 ? pending : shown) + dir);
  }
  // a touch or the wheel takes over from a jump in progress
  ["pointerdown", "wheel"].forEach((t) => addEventListener(t, () => { pending = -1; }, { passive: true, capture: true }));
  $("next").addEventListener("click", () => step(1));
  $("prev").addEventListener("click", () => step(-1));
  segsEl.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-i]");
    if (b) goTo(chFirst[+b.dataset.i]);
  });
  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "Escape") { setAsk(false); setHelp(false); closeDot(); }
  });

  /* ---------- tapping a dot ----------
   * The map lies under everything and takes no input, so taps are caught on the page: a press that
   * neither moves (a swipe) nor lasts, on a spot no card or button covers. The dot under it opens its
   * records, for the period on the map, in a panel that takes the place of the card. A playing step
   * pauses meanwhile. The ×, a tap beside the dots, Esc or the next card close it.
   */
  const DOT_PAGE = 50; // records listed at first, and added by "Show more"
  const dotEl = document.createElement("aside");
  dotEl.id = "dot-panel";
  dotEl.hidden = true;
  document.body.appendChild(dotEl);
  let dotLoc = -1, dotY = 0, dotMax = DOT_PAGE, dotKey = "", dotAt = 0;

  function openDot(l, y) {
    if (dotLoc < 0) stopPlay(); // playP keeps the place
    dotLoc = l; dotY = y; dotMax = DOT_PAGE; dotKey = ""; dotAt = performance.now();
    setHelp(false);
    TM.update({ selectedLoc: l, selectedArea: -1 }); // the panel is filled when the selection is ready ("change")
  }
  function closeDot() {
    if (dotLoc < 0) return;
    dotLoc = -1;
    dotEl.hidden = true;
    dotEl.innerHTML = "";
    document.documentElement.classList.remove("dot-open");
    TM.update({ selectedLoc: -1 });
    const c = chapters[applied];
    if (c.select) selectNearest(c.select);
    if (c.scrub && playP < 1) startPlay(applied, 0, playP);
  }

  function recordHTML(i, showPlace) {
    const ev = TM.eventInfo(i);
    const chips = ev.assocs.filter((a) => !a.pseudo || ev.assocs.length === 1)
      .map((a) => `<span class="chip">${a.mode === "CATEGORY" ? `<i style="background:${esc(a.color)}"></i>` : ""}${esc(a.title)}</span>`).join("");
    const extra = Object.entries(ev.extra || {}).map(([k, v]) => `<p class="dp-small">${esc(k)}: ${esc(v)}</p>`).join("");
    const src = ev.sources.map((s) => `<p class="dp-small">${esc(s.type || "Source")}: ${esc(s.title)}</p>` +
      (s.paths || []).map((p) => `<a href="${esc(p)}" target="_blank" rel="noopener">${esc(p.replace(/^https?:\/\//, "").slice(0, 60))}</a>`).join("")).join("");
    return `<li><div class="ls-top"><span class="ls-date">${TM.fmtDay(ev.day)}${ev.time ? " · " + esc(ev.time) : ""}</span>${chips}</div>
      ${showPlace && ev.location ? `<p class="dp-small">${esc(ev.location)}</p>` : ""}<p>${esc(ev.description)}</p>${extra}${src}</li>`;
  }
  function renderDot() {
    const sel = TM.derived.selectedEvents;
    if (!sel.length) return closeDot();
    const key = [dotLoc, sel.length, sel[0], dotMax].join(":");
    if (key === dotKey) return;
    const sameDot = dotKey.split(":")[0] === String(dotLoc);
    const old = dotEl.querySelector(".listing");
    const top = sameDot && old ? old.scrollTop : 0;
    dotKey = key;
    const n = sel.length;
    const names = new Set(sel.map((i) => TM.eventInfo(i).location));
    const a = D.evDay[sel[0]], b = D.evDay[sel[n - 1]];
    const left = n - dotMax;
    dotEl.innerHTML = `<div class="dp-head"><div>
        <h2>${n.toLocaleString("en-GB")} record${n === 1 ? "" : "s"}</h2>
        <p>${esc(names.size === 1 ? [...names][0] : `${names.size.toLocaleString("en-GB")} addresses at this point`)}</p>
        <p class="dp-small">${a === b ? TM.fmtDay(a) : `${TM.fmtDay(a)} – ${TM.fmtDay(b)}`}</p>
      </div><button type="button" class="dp-close" aria-label="Close">×</button></div>
      <ul class="listing">${sel.slice(0, dotMax).map((i) => recordHTML(i, names.size > 1)).join("")}${left > 0
        ? `<li><button type="button" class="btn dp-more">Show ${Math.min(DOT_PAGE, left)} more of ${left.toLocaleString("en-GB")}</button></li>` : ""}</ul>`;
    // as high as the screen allows without covering the dot, but never too low to read
    dotEl.style.maxHeight = Math.round(clamp(innerHeight - dotY - 5 * rem(), 0.4 * innerHeight, 0.65 * innerHeight)) + "px";
    dotEl.hidden = false;
    document.documentElement.classList.add("dot-open");
    dotEl.querySelector(".listing").scrollTop = top;
  }
  TM.on("change", () => { if (dotLoc >= 0) renderDot(); });

  // the click that follows the opening tap must not hit the panel that has just appeared under the finger
  dotEl.addEventListener("click", (e) => {
    if (performance.now() - dotAt < 400) { e.preventDefault(); return; }
    if (e.target.closest(".dp-close")) closeDot();
    else if (e.target.closest(".dp-more")) { dotMax += DOT_PAGE; renderDot(); }
  });

  let press = null;
  const onMap = (el) => el === document.documentElement || el === document.body || el === root || (el.classList && el.classList.contains("ch"));
  addEventListener("pointerdown", (e) => {
    press = e.isPrimary && !e.button && onMap(e.target) ? { x: e.clientX, y: e.clientY, t: performance.now(), top: scrollY } : null;
  });
  addEventListener("pointercancel", () => { press = null; });
  addEventListener("pointerup", (e) => {
    const p = press;
    press = null;
    if (!p || !e.isPrimary || performance.now() - p.t > 700) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 0.8 * rem() || Math.abs(scrollY - p.top) > 2) return;
    if (applied !== shown || backdropImgs[shown]) return; // the map is still changing, or a picture covers it
    const l = TM.pickLoc(e.clientX, e.clientY, e.pointerType === "mouse" ? 4 : Math.round(rem()));
    if (l < 0 || l === dotLoc) closeDot();
    else openDot(l, e.clientY);
  });

  /* ---------- help ---------- */
  const help = $("help"), helpBtn = $("help-btn");
  function setHelp(on) {
    help.hidden = !on;
    helpBtn.setAttribute("aria-expanded", on ? "true" : "false");
  }
  helpBtn.addEventListener("click", () => setHelp(help.hidden));
  help.querySelector("ul").insertAdjacentHTML("beforeend", "<li><b>Tap a dot</b> on the map to read its records.</li>");
  $("help-close").addEventListener("click", () => setHelp(false));

  /* ---------- time bar (vertical, left) ---------- */
  const tmin = (() => { let m = Infinity; D.datasets.forEach((d) => { m = Math.min(m, d.minDay); }); return m; })();
  const tmax = (() => { let m = -Infinity; D.datasets.forEach((d) => { m = Math.max(m, d.maxDay); }); return m; })();
  const r0 = ST.range ? TM.dayFromISO(ST.range[0]) : tmin;
  const r1 = ST.range ? TM.dayFromISO(ST.range[1]) : tmax;
  const BIN = 7;
  const nBins = Math.max(1, Math.ceil((r1 - r0 + 1) / BIN));
  const binAll = new Float32Array(nBins), binOn = new Float32Array(nBins);
  const track = $("track"), canvas = $("dens"), winEl = $("win");
  const ctx = canvas.getContext("2d");

  function countBins() {
    binAll.fill(0); binOn.fill(0);
    const pass = TM.derived.pass;
    for (let i = 0; i < D.nEvents; i++) {
      const b = Math.floor((D.evDay[i] - r0) / BIN);
      if (b < 0 || b >= nBins) continue;
      binAll[b]++;
      if (pass[i]) binOn[b]++;
    }
  }
  // time runs down the bar; bars grow to the right from the axis
  function drawDensity() {
    const w = track.clientWidth, h = track.clientHeight;
    if (!w || !h) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = w + "px"; canvas.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const fs = Math.round(0.8 * rem());
    const axis = Math.round(fs * 3.1), barW = w - axis - 4;
    let max = 1;
    for (let b = 0; b < nBins; b++) max = Math.max(max, binAll[b]);
    const bh = h / nBins;
    for (let b = 0; b < nBins; b++) {
      if (!binAll[b]) continue;
      const wAll = Math.max(2, Math.sqrt(binAll[b] / max) * barW);
      ctx.fillStyle = "#3a3a3a";
      ctx.fillRect(axis, b * bh, wAll, Math.max(1, bh - 0.5));
      if (binOn[b]) {
        const wOn = Math.max(2, Math.sqrt(binOn[b] / max) * barW);
        ctx.fillStyle = "#dfdfdf";
        ctx.fillRect(axis, b * bh, wOn, Math.max(1, bh - 0.5));
      }
    }
    ctx.fillStyle = "#7a7a7a";
    ctx.fillRect(axis - 1, 0, 1, h);
    ctx.font = `${fs}px "GT-Zirkon", Helvetica, sans-serif`;
    ctx.textBaseline = "middle";
    const y0 = new Date(r0 * TM.DAY_MS).getUTCFullYear(), y1 = new Date(r1 * TM.DAY_MS).getUTCFullYear();
    for (let y = y0; y <= y1; y++) {
      const py = ((Date.UTC(y, 0, 1) / TM.DAY_MS - r0) / (r1 - r0 + 1)) * h;
      if (py < 0) continue;
      ctx.fillRect(axis - 6, py, 6, 1);
      ctx.fillText(String(y), 4, Math.min(h - fs / 2, Math.max(fs / 2, py + fs * 0.1)));
    }
  }

  function renderStrip() {
    const [a, b] = live || S.window;
    const at = (d) => clamp((d - r0) / (r1 - r0 + 1), 0, 1) * 100;
    // with the frontline on: one line, at the END of the period (as the frontline is), never past its last
    // snapshot. On the other cards: a box over the period
    const line = !!(activeChapter && activeChapter.view.frontline);
    const last = refSnaps && refSnaps.length ? refSnaps[refSnaps.length - 1].day : r1;
    const top = line ? at(Math.min(b, last)) : at(a);
    winEl.classList.toggle("live", !!live);
    winEl.classList.toggle("line", line);
    winEl.style.top = top + "%";
    winEl.style.height = line ? "0" : `max(0.4rem, ${at(b + 1) - top}%)`;
    $("hud-date").textContent = a === b ? TM.fmtDay(a) : `${TM.fmtDay(a)} – ${TM.fmtDay(b)}`;
    const n = TM.derived.windowTotal;
    $("hud-count").textContent = S.datasetOn.some(Boolean) ? `${n.toLocaleString("en-GB")} event${n === 1 ? "" : "s"} shown` : "";
  }
  TM.on("change", (info) => {
    if (info.filters) { countBins(); drawDensity(); }
    renderStrip();
    fitLegend();
  });

  /* ---------- the way to the full map: visitors are first pointed to the second screen ---------- */
  const mapUrl = ST.fullMap || "index.html";
  const ask = document.createElement("div");
  ask.id = "map-ask";
  ask.hidden = true;
  ask.setAttribute("role", "dialog");
  ask.setAttribute("aria-modal", "true");
  ask.setAttribute("aria-labelledby", "map-ask-text");
  ask.innerHTML = `<div class="ask-in"><p id="map-ask-text">Please explore the full map on the secondary screen</p>
    <button type="button" class="ask-ok">Okay</button><a class="ask-go" href="${esc(mapUrl)}">Continue to map anyway</a></div>`;
  document.body.appendChild(ask);
  function setAsk(on) {
    ask.hidden = !on;
    document.documentElement.classList.toggle("lock", on);
    if (on) { setHelp(false); closeDot(); ask.querySelector(".ask-ok").focus({ preventScroll: true }); }
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("#full-map, [data-act=map]")) { e.preventDefault(); setAsk(true); }
    else if (e.target.closest(".ask-ok") || e.target === ask) setAsk(false);
    else if (e.target.closest("[data-act=restart]")) restart();
  });

  /* ---------- playing by itself ----------
   * Each card stays for its reading time, then the next one comes; after the last card the story
   * starts over. Any touch, click, wheel or key gives the card on screen its full time again (the bar
   * at the top goes on from where it was, only slower). An open
   * panel (records of a dot, help, the question above) holds the story, but closes by itself after
   * idleSeconds without a touch, so the screen is never left standing.
   */
  const IDLE_MS = (ST.idleSeconds === undefined ? 60 : ST.idleSeconds) * 1000;
  const WORDS_PER_S = 3.5;
  let since = performance.now(); // the card's time counts from here
  let passed = 0; // share of the card's bar already filled at `since`
  const stays = [];
  function stayMs(i) {
    if (stays[i]) return stays[i];
    const c = chapters[i], card = c.card;
    if (card.stay > 0) return (stays[i] = card.stay * 1000);
    const words = els[i].querySelector(".sheet").textContent.trim().split(/\s+/).length;
    const pics = [].concat(card.media || []).length;
    const read = 3000 + (words / WORDS_PER_S) * 1000 + pics * 2500;
    return (stays[i] = Math.max(8000, read, c.scrub ? FLY_MS + c.duration + 2000 : 0));
  }
  const holding = () => dotLoc >= 0 || !help.hidden || !ask.hidden;
  ["pointerdown", "pointerup", "touchmove", "wheel", "keydown"].forEach((t) => addEventListener(t, moreTime, { passive: true, capture: true }));
  document.addEventListener("visibilitychange", () => { if (document.hidden) moreTime(); else since = performance.now(); });
  const cardP = () => clamp(passed + ((1 - passed) * (performance.now() - since)) / stayMs(shown), 0, 1);
  function moreTime() {
    if (!holding()) passed = cardP();
    since = performance.now();
  }
  function fillBar() {
    if (ST.autoplay === false) setProgress(shown, 1);
    else if (!holding()) setProgress(shown, cardP());
    requestAnimationFrame(fillBar);
  }
  requestAnimationFrame(fillBar); // the first card is up by then
  if (ST.autoplay !== false) setInterval(() => {
    const t = performance.now() - since;
    if (document.hidden) return;
    if (holding()) {
      if (IDLE_MS > 0 && t >= IDLE_MS) { setAsk(false); setHelp(false); closeDot(); since = performance.now(); }
      return;
    }
    if (t < stayMs(shown)) return;
    since = performance.now();
    passed = 1;
    if (shown === total - 1) restart();
    else goTo(shown + 1);
  }, 250);

  // browsers put the old scroll position back after a reload, which would land on the last card seen
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  // back to the first card, which plays from its beginning, camera flight included
  function restart() {
    setAsk(false);
    setHelp(false);
    closeDot();
    stopPlay();
    pending = -1;
    applied = -1;
    shown = -1;
    scrollTo({ top: 0, behavior: "auto" });
    showChapter(0);
  }

  /* ---------- start ---------- */
  countBins();
  drawDensity();
  const startAt = chapters.findIndex((c) => "#" + c.id === decodeURIComponent(location.hash));
  if (startAt > 0) scrollTo({ top: els[startAt].offsetTop, behavior: "auto" });
  showChapter(Math.max(0, startAt));
  renderStrip();
  document.fonts && document.fonts.ready.then(() => { drawDensity(); setSheetVar(shown); });
})();
