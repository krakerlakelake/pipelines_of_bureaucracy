/*
 * story.js: the scroll story
 * --------------------------
 * Builds the cards of story-content.js and ties the map to the scroll position.
 *
 *   - One chapter per screen. The page snaps (CSS scroll-snap) from chapter to chapter, by swipe,
 *     scroll or the step buttons. The chapter on screen is simply round(scrollY / screen height),
 *     so going back or forth gives the same result.
 *   - The map sits in the background and cannot be touched. When a chapter settles it sets the
 *     map through TM.applyView (datasets, categories, camera, base map, time window, layers).
 *   - Chapters with map.scrub then play the time window out by themselves over `duration`
 *     seconds. Entering a chapter, from either side, always starts it from its beginning.
 *   - The cards are docked at the bottom of the screen; the map gets the space above them.
 *   - Everything else here is navigation: chapter bar, step buttons, keys, #chapter links,
 *     the vertical time bar, the intro screen and the restart after inactivity.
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
  const PLAY_DELAY = 0.7; // a scrub chapter starts playing after this share of the camera flight
  const DEFAULT_DURATION = 10; // seconds a scrub chapter plays

  /* ---------- chapters ----------
   * Map settings carry over from chapter to chapter, so a chapter looks the same whether it is
   * reached by scrolling on or by jumping straight to it.
   */
  const INHERIT = ["datasets", "center", "zoom", "bounds", "bearing", "pitch", "basemap", "window", "areaView", "frontline", "legend", "outlines"];
  const v0 = CONFIG.views[0];
  const carried = { datasets: v0.datasets, center: v0.center, zoom: v0.zoom, basemap: v0.basemap, window: v0.window };
  const chapters = ST.chapters.map((c, i) => {
    const m = c.map || {};
    for (const k of INHERIT) if (m[k] !== undefined) carried[k] = m[k];
    if (m.bounds) { delete carried.center; delete carried.zoom; }
    else if (m.center || m.zoom) delete carried.bounds;
    return {
      ...c,
      id: c.id || "chapter-" + (i + 1),
      view: { ...carried },
      categories: m.categories || "all",
      scrub: m.scrub || null,
      length: m.length,
      duration: (c.duration > 0 ? c.duration : DEFAULT_DURATION) * 1000,
      oblasts: m.oblasts || [],
      pins: m.pins || [],
      select: m.select || null,
    };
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
    let media = "";
    if (c.media) {
      const img = c.media.src ? `<img src="${esc(c.media.src)}" alt="${esc(c.media.alt || "")}" loading="lazy">` : `<div class="ph" role="img" aria-label="Picture to follow"></div>`;
      media = `<figure>${img}${c.media.caption ? `<figcaption>${esc(c.media.caption)}</figcaption>` : ""}</figure>`;
    }
    return `<article class="card">
      ${c.kicker ? `<p class="kicker">${esc(c.kicker)}</p>` : ""}
      ${c.title ? `<h2>${esc(c.title)}</h2>` : ""}
      ${stat}${text}${media}${c.listing ? listingHTML(c.listing) : ""}
    </article>`;
  }

  /* ---------- markup ---------- */
  const total = chapters.length;
  root.innerHTML = chapters.map((c, i) => {
    const end = i === total - 1
      ? `<article class="card end"><p class="kicker">End of the story</p>
           <div class="btns"><a class="btn" href="${esc(ST.fullMap || "index.html")}">Explore the full map</a><button class="btn" type="button" data-act="top">Back to the start</button></div></article>`
      : "";
    return `<section class="ch" id="ch-${esc(c.id)}" data-i="${i}">
      <div class="sheet">${(c.cards || []).map(cardHTML).join("")}${end}</div>
    </section>`;
  }).join("");

  const els = [...root.querySelectorAll(".ch")];
  const segsEl = $("segs");
  segsEl.innerHTML = chapters.map((c, i) => `<button type="button" data-i="${i}" title="${esc(c.level || c.id)}" aria-label="Chapter ${i + 1}: ${esc(c.level || c.id)}"><i><b></b></i></button>`).join("");
  const segs = [...segsEl.querySelectorAll("button")];
  const bars = segs.map((s) => s.querySelector("b"));

  /* ---------- layout: padding and zoom of the map for the space the docked cards take ---------- */
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const railW = () => $("rail").offsetWidth;
  const sheetH = (i) => { const s = els[i] && els[i].querySelector(".sheet"); return s ? s.offsetHeight : 0; };
  function setSheetVar(i) {
    document.documentElement.style.setProperty("--sheet-h", sheetH(i) + "px");
  }
  function layoutFor(i) {
    const W = innerWidth, H = innerHeight;
    const top = Math.round($("hud").getBoundingClientRect().top + 3.2 * rem());
    const l = railW(), r = 0, b = Math.round(sheetH(i) + 1.8 * rem());
    const visW = Math.max(120, W - l - r), visH = Math.max(120, H - top - b);
    const zoom = clamp(Math.log2(Math.min(visW / 900, visH / 600)), -2, 0.6);
    const m = 0.04 * Math.min(visW, visH); // breathing room around bounds
    return { padding: { top, bottom: b, left: l, right: r }, zoom, fit: { top: top + m, bottom: b + m, left: l + m, right: r + m } };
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
    if (activeChapter) setOblasts(activeChapter);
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

  let markers = [];
  function setPins(c) {
    markers.forEach((m) => m.remove());
    const pins = c.select ? [...c.pins, { lonlat: c.select, focus: true }] : c.pins;
    markers = pins.map((p) => {
      const el = document.createElement("div");
      el.className = p.focus ? "pin focus" : "pin";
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

  /* ---------- playing a scrub chapter ---------- */
  let playRaf = 0, playTimer = 0, playP = 0;
  function stopPlay() {
    cancelAnimationFrame(playRaf);
    clearTimeout(playTimer);
  }
  function setProgress(i, p) {
    bars.forEach((b, k) => { b.style.transform = `scaleX(${k < i ? 1 : k === i ? p.toFixed(3) : 0})`; });
  }
  function startPlay(i, delay) {
    stopPlay();
    const c = chapters[i];
    playP = 0;
    if (!c.scrub) return setProgress(i, 1);
    setScrub(c, 0);
    if (reduceMotion) { playP = 1; setScrub(c, 1); return setProgress(i, 1); }
    setProgress(i, 0);
    if (introOpen) return;
    playTimer = setTimeout(() => {
      const t0 = performance.now();
      const tick = (t) => {
        if (shown !== i || introOpen) return;
        playP = clamp((t - t0) / c.duration, 0, 1);
        setScrub(c, playP);
        setProgress(i, playP);
        if (playP < 1) playRaf = requestAnimationFrame(tick);
      };
      playRaf = requestAnimationFrame(tick);
    }, delay);
  }

  /* ---------- applying a chapter ---------- */
  let applied = -1;
  // center and zoom that put the bounds in the free part of the screen, whatever its shape
  function fitBounds(b, pad) {
    const cam = map.cameraForBounds(b, { padding: pad });
    return { center: cam.center, zoom: cam.zoom };
  }
  function applyChapter(i, instant) {
    const c = chapters[i];
    const first = applied < 0;
    applied = i;
    activeChapter = c;
    const L = layoutFor(i);
    const cam = c.view.bounds
      ? { ...fitBounds(c.view.bounds, L.fit), padding: { top: 0, bottom: 0, left: 0, right: 0 } }
      : { center: c.view.center, zoom: c.view.zoom + L.zoom, padding: L.padding };
    if (!instant) { stopPlay(); playP = 0; }
    setSheetVar(i);
    TM.applyView({
      ...c.view,
      ...cam,
      id: "story:" + c.id,
      categories: c.categories,
      flyDuration: first || reduceMotion || instant ? 0 : FLY_MS,
    });
    if (c.scrub) setScrub(c, playP);
    if (c.select) selectNearest(c.select);
    setOblasts(c);
    setPins(c);
    if (!instant) startPlay(i, first || reduceMotion ? 0 : FLY_MS * PLAY_DELAY);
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
    shown = i;
    els.forEach((el, k) => el.classList.toggle("active", k === i));
    renderHud(i);
    stopPlay();
    setProgress(i, 0);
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
    scrollTo({ top: els[Math.max(0, shown)].offsetTop, behavior: "auto" });
    if (applied >= 0) applyChapter(applied, true);
    drawDensity();
  }
  addEventListener("resize", relayout);
  if ("ResizeObserver" in window) new ResizeObserver(() => { if (shown >= 0) setSheetVar(shown); }).observe(root); // pictures loading change the card height

  /* ---------- HUD ---------- */
  function renderHud(i) {
    const c = chapters[i];
    $("hud-n").textContent = `${pad2(i + 1)} / ${pad2(total)}`;
    $("hud-level").textContent = c.level || "";
    segs.forEach((s, k) => s.classList.toggle("on", k === i));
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
    if (introOpen) return;
    goTo((pending >= 0 ? pending : shown) + dir);
  }
  // a touch or the wheel takes over from a jump in progress
  ["pointerdown", "wheel"].forEach((t) => addEventListener(t, () => { pending = -1; }, { passive: true, capture: true }));
  $("next").addEventListener("click", () => step(1));
  $("prev").addEventListener("click", () => step(-1));
  segsEl.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-i]");
    if (b) goTo(+b.dataset.i);
  });
  root.addEventListener("click", (e) => { if (e.target.closest("[data-act=top]")) goTo(0); });
  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "Escape") setHelp(false);
  });

  /* ---------- help ---------- */
  const help = $("help"), helpBtn = $("help-btn");
  function setHelp(on) {
    help.hidden = !on;
    helpBtn.setAttribute("aria-expanded", on ? "true" : "false");
  }
  helpBtn.addEventListener("click", () => setHelp(help.hidden));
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
    const [a, b] = S.window;
    const span = r1 - r0 + 1;
    const y = clamp((a - r0) / span, 0, 1), y2 = clamp((b + 1 - r0) / span, 0, 1);
    winEl.style.top = y * 100 + "%";
    winEl.style.height = `max(0.4rem, ${(y2 - y) * 100}%)`;
    $("hud-date").textContent = a === b ? TM.fmtDay(a) : `${TM.fmtDay(a)} – ${TM.fmtDay(b)}`;
    const n = TM.derived.windowTotal;
    $("hud-count").textContent = S.datasetOn.some(Boolean) ? `${n.toLocaleString("en-GB")} event${n === 1 ? "" : "s"} shown` : "";
  }
  TM.on("change", (info) => {
    if (info.filters) { countBins(); drawDensity(); }
    renderStrip();
  });

  /* ---------- intro screen ---------- */
  const IN = ST.intro || {};
  const introEl = $("intro");
  let introOpen = false;
  $("intro-kicker").textContent = IN.kicker || CONFIG.subtitle || "";
  $("intro-title").textContent = IN.title || CONFIG.title || "";
  $("intro-text").innerHTML = IN.text || "";
  $("intro-text").hidden = !IN.text;
  $("intro-go").textContent = IN.button || "Start";
  function openIntro() {
    introOpen = true;
    introEl.hidden = false;
    document.documentElement.classList.add("lock");
    setHelp(false);
    stopIdle();
    stopPlay();
  }
  function closeIntro() {
    introOpen = false;
    introEl.hidden = true;
    document.documentElement.classList.remove("lock");
    startIdle();
    if (shown >= 0 && applied === shown) startPlay(shown, 0);
  }
  $("intro-go").addEventListener("click", closeIntro);

  /* ---------- inactivity: back to the intro and the first chapter ---------- */
  const IDLE_MS = (ST.idleSeconds === undefined ? 90 : ST.idleSeconds) * 1000;
  const WARN_S = 10;
  let idleTimer = 0, warnTimer = 0, warnLeft = 0;
  const toast = $("toast");
  function stopIdle() {
    clearTimeout(idleTimer);
    clearInterval(warnTimer);
    toast.hidden = true;
  }
  function startIdle() {
    stopIdle();
    if (!(IDLE_MS > 0) || introOpen) return;
    idleTimer = setTimeout(() => {
      warnLeft = WARN_S;
      $("toast-s").textContent = warnLeft;
      toast.hidden = false;
      warnTimer = setInterval(() => {
        warnLeft--;
        $("toast-s").textContent = warnLeft;
        if (warnLeft <= 0) restart();
      }, 1000);
    }, Math.max(0, IDLE_MS - WARN_S * 1000));
  }
  function restart() {
    stopIdle();
    pending = -1;
    scrollTo({ top: 0, behavior: "auto" });
    showChapter(0);
    openIntro();
  }
  // touches, clicks, keys and wheel count as activity; scroll events do not (they also come from the page itself)
  ["pointerdown", "touchstart", "touchmove", "wheel", "keydown"].forEach((t) => addEventListener(t, () => { if (!introOpen) startIdle(); }, { passive: true, capture: true }));

  /* ---------- start ---------- */
  countBins();
  drawDensity();
  const startAt = chapters.findIndex((c) => "#" + c.id === decodeURIComponent(location.hash));
  if (startAt > 0) scrollTo({ top: els[startAt].offsetTop, behavior: "auto" });
  showChapter(Math.max(0, startAt));
  renderStrip();
  if (startAt < 0 && ST.intro !== false) openIntro();
  else startIdle();
  document.fonts && document.fonts.ready.then(() => { drawDensity(); setSheetVar(shown); });
})();
