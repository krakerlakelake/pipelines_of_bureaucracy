/*
 * frontline.js: the frontline layer, driven by the timeline
 * ----------------------------------------------------------
 * Reads frontline/index.json (a hand-maintained list of dated GeoJSON snapshots) and draws
 * the snapshot that was current at the END of the time window: the newest one dated on or
 * before that day. Move the window and the line moves with it. Snapshots are fetched on
 * demand and cached. See "Frontline" in the README for how to add one.
 *
 * Only outlines are drawn (polygon edges and lines), no fill; points are ignored. Hovering the line
 * shows a tooltip with the snapshot date.
 * Drawn with MapLibre directly, so it sits under the deck.gl dots and court areas.
 */
(function () {
  const TM = window.TM;
  const CONFIG = window.CONFIG;
  const C = CONFIG.frontline;
  if (!C || !C.index) return;
  const S = TM.state;
  const map = TM.map;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => TM.escapeHTML(s == null ? "" : s);

  const folder = C.index.replace(/[^/]*$/, ""); // snapshot files are looked up next to index.json
  const EMPTY = { type: "FeatureCollection", features: [] };
  const color = C.color || "#ff3b30";

  let meta = {};
  let snaps = []; // [{day, date, url}] sorted by day
  let indexError = "";
  let fileError = "";
  let on = !!C.on;
  let current = null; // snapshot currently drawn
  let loadingTarget = null;
  const cache = new Map();
  let ready = false, pendingData = EMPTY;

  /* ---------- map layers ---------- */
  function init() {
    if (ready) return;
    map.addSource("frontline", { type: "geojson", data: pendingData });
    map.addLayer({ id: "frontline-casing", type: "line", source: "frontline", layout: { "line-join": "round" }, paint: { "line-color": "#000", "line-opacity": 0.55, "line-width": 4.5 } });
    map.addLayer({ id: "frontline-line", type: "line", source: "frontline", layout: { "line-join": "round" }, paint: { "line-color": color, "line-width": 2.2 } });
    ready = true;
    applyVisibility();
  }
  // "style.load" fires as soon as the style is ready; "load" waits for the tiles and can be much later
  if (map.isStyleLoaded()) init();
  else { map.once("style.load", init); map.once("load", init); }

  function setData(geojson) {
    pendingData = geojson || EMPTY;
    if (ready) map.getSource("frontline").setData(pendingData);
  }
  function applyVisibility() {
    if (!ready) return;
    for (const id of ["frontline-casing", "frontline-line"]) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
  }

  /* ---------- index + snapshots ---------- */
  fetch(C.index, { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error(r.status + " " + r.statusText); return r.json(); })
    .then((j) => {
      meta = j || {};
      snaps = (meta.snapshots || [])
        .map((s) => ({ date: s.date, day: TM.dayFromISO(s.date), url: folder + s.file }))
        .filter((s) => {
          if (Number.isNaN(s.day)) console.warn("frontline/index.json: unreadable date, skipped:", s.date);
          return !Number.isNaN(s.day);
        })
        .sort((a, b) => a.day - b.day);
      sync();
      setTimeout(() => snaps.forEach((s) => load(s).catch(() => {})), 1000); // so the line can follow a fast time change
    })
    .catch((e) => {
      indexError = "Could not read " + C.index + " (" + e.message + "). Open the map through a web server, not by double-clicking index.html.";
      render();
    });

  // newest snapshot dated on or before the end of the time window
  function pick() {
    const end = S.window[1];
    let best = null;
    for (const s of snaps) { if (s.day <= end) best = s; else break; }
    return best;
  }

  function load(s) {
    if (cache.has(s.url)) return Promise.resolve(cache.get(s.url));
    return fetch(s.url)
      .then((r) => { if (!r.ok) throw new Error(r.status + " " + r.statusText); return r.json(); })
      .then((g) => { cache.set(s.url, g); return g; });
  }

  let timer = null;
  function sync() {
    // the window changes on every drag frame, so update at most every 120 ms (a debounce would
    // never fire while the window keeps moving, e.g. in the story's autoplay)
    if (timer) return;
    timer = setTimeout(() => { timer = null; doSync(); }, 120);
  }
  function doSync() {
    if (!on || !snaps.length) { render(); return; }
    const target = pick();
    if (target === current && !fileError) { render(); return; }
    if (!target) { current = null; loadingTarget = null; setData(EMPTY); render(); return; }
    if (target === loadingTarget) return;
    loadingTarget = target;
    load(target)
      .then((g) => {
        if (loadingTarget !== target) return; // the window moved on meanwhile
        fileError = "";
        current = target;
        setData(g);
      })
      .catch((e) => {
        if (loadingTarget !== target) return;
        fileError = "Could not load " + target.url + " (" + e.message + ")";
        current = null;
        setData(EMPTY);
      })
      .then(() => { if (loadingTarget === target) loadingTarget = null; render(); });
  }

  /* ---------- UI: layers panel row + on-map badge ---------- */
  const block = $("frontline-block"), list = $("frontline-list"), hint = $("frontline-hint"), badge = $("frontline-badge");
  function statusText() {
    if (indexError) return indexError;
    if (fileError) return fileError;
    if (!snaps.length) return "No snapshots listed yet. Add them to " + C.index + ".";
    if (on && !pick()) return "The time window ends before the first snapshot (" + TM.fmtDay(snaps[0].day) + ").";
    return "";
  }
  function render() {
    if (!block) return;
    const err = statusText();
    const asOf = on && current ? "as of " + TM.fmtDay(current.day) : "";
    list.innerHTML = `<label class="row"><input type="checkbox" ${on ? "checked" : ""}><span class="box"></span><span class="lbl">${esc(C.label || "Frontline")}</span><span class="cnt">${esc(asOf)}</span></label>`;
    hint.innerHTML = err
      ? `<span class="warn">${esc(err)}</span>`
      : esc(meta.attribution || (meta.source ? "Source: " + meta.source : "")) +
        (snaps.length ? ` · ${snaps.length} snapshot${snaps.length === 1 ? "" : "s"}, ${TM.fmtDay(snaps[0].day)} – ${TM.fmtDay(snaps[snaps.length - 1].day)}` : "");
    if (badge) {
      if (on && current) {
        badge.innerHTML = `<button type="button">${esc(C.label || "Frontline")} as of <b>${TM.fmtDay(current.day)}</b></button>`;
        badge.hidden = false;
      } else badge.hidden = true;
    }
  }
  if (list) {
    list.addEventListener("change", (e) => {
      on = e.target.checked;
      applyVisibility();
      doSync();
      render();
    });
  }

  /* ---------- hover tooltip ---------- */
  const tip = document.createElement("div");
  tip.id = "frontline-tip";
  document.body.appendChild(tip);
  const hideTip = () => { tip.style.display = "none"; };
  map.on("mousemove", (e) => {
    if (!ready || !on || !current || !map.getLayer("frontline-line")) return hideTip();
    const r = 6; // forgiving hit area around the 2px line
    const hit = map.queryRenderedFeatures([[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]], { layers: ["frontline-line"] });
    // an event dot or court area under the cursor wins; it has its own tooltip
    if (!hit.length || (TM.overlay && TM.overlay.pickObject({ x: e.point.x, y: e.point.y, radius: 2 }))) return hideTip();
    tip.innerHTML = `<b>${esc(C.label || "Frontline")}</b> as of ${TM.fmtDay(current.day)}${meta.source ? "<br>" + esc(meta.source) : ""}`;
    tip.style.left = e.point.x + map.getContainer().getBoundingClientRect().left + 14 + "px";
    tip.style.top = e.point.y + map.getContainer().getBoundingClientRect().top + 14 + "px";
    tip.style.display = "block";
  });
  map.on("mouseout", hideTip);
  map.on("movestart", hideTip);

  TM.on("change", sync);
  TM.on("view", (v) => {
    if (v.frontline === undefined || on === !!v.frontline) return;
    on = !!v.frontline;
    applyVisibility();
    doSync();
    render();
  });
  render();
})();
