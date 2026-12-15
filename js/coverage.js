/*
 * coverage.js: "no records here", drawn on the map
 * --------------------------------------------------
 * An empty map is ambiguous. Nothing drawn over Luhansk, Zaporizhzhia or Crimea could mean
 * that no property was taken there, or that no records were ever collected — and here it is
 * the second. This layer says so: occupied territory we hold no court records for is washed
 * back and hatched, so the blank space reads as a gap in the archive and not as a finding.
 *
 * It speaks about COURT records, nothing else: the shapes are court jurisdictions. Notices
 * were collected over much wider ground, so the layer is drawn only while a category it
 * describes is on (config `coverage.categories`), and is labelled for court records.
 *
 * The shapes come from coverage/index.json and the dated files next to it, written by
 * tools/build-coverage.js as "frontline snapshot minus the documented court areas". Like the
 * frontline, the file drawn is the newest one dated on or before the END of the time window,
 * so the hatch follows the timeline. Files are fetched on demand and cached.
 *
 * Drawn with MapLibre, under the frontline line and under the deck.gl dots and court areas.
 */
(function () {
  const TM = window.TM;
  const CONFIG = window.CONFIG;
  const C = CONFIG.coverage;
  if (!C || !C.index) return;
  const S = TM.state;
  const D = TM.data;
  const map = TM.map;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => TM.escapeHTML(s == null ? "" : s);

  const folder = C.index.replace(/[^/]*$/, "");
  const EMPTY = { type: "FeatureCollection", features: [] };
  const color = C.color || "#c9c4bb";
  const label = C.label || "No court records";

  // the layer only means something while a dataset it describes is switched on
  const watched = (C.datasets && C.datasets.length ? C.datasets : D.datasets.filter((d) => d.areaConf).map((d) => d.id))
    .map((id) => D.datasets.findIndex((d) => d.id === id))
    .filter((i) => i >= 0);
  // ...and while a category it describes is switched on. The hatch is built from court
  // jurisdictions, so it speaks about court records only. Notices were collected far more
  // widely — across Kherson, where no court records exist — so drawing the hatch over a
  // notices-only map would grey out ground that is covered in notice dots and say the
  // opposite of what the map shows. With no categories configured, any category counts.
  const watchedCats = C.categories && C.categories.length ? TM.matchAssocs(C.categories) : [];
  const relevant = () =>
    (!watched.length || watched.some((i) => S.datasetOn[i])) &&
    (!watchedCats.length || watchedCats.some((i) => S.assocOn[i]));

  let meta = {};
  let snaps = [];
  let indexError = "";
  let fileError = "";
  let on = C.on !== false;
  let current = null;
  let loadingTarget = null;
  const cache = new Map();
  let ready = false, pendingData = EMPTY;

  /* ---------- the hatch, drawn once into a tile MapLibre can repeat ---------- */
  function hatchImage(px) {
    const N = 10 * px; // the tile repeats every N px, so lines must meet across its edges
    const c = document.createElement("canvas");
    c.width = c.height = N;
    const g = c.getContext("2d");
    g.strokeStyle = color;
    g.lineWidth = 1.1 * px;
    g.lineCap = "square";
    // lines of slope -1 (y = -x + k) at k = -N … 2N: shifting the tile by N maps each line onto the next
    for (let k = -N; k <= 2 * N; k += N) {
      g.beginPath();
      g.moveTo(-1, k + 1);
      g.lineTo(k + 1, -1);
      g.stroke();
    }
    return g.getImageData(0, 0, N, N);
  }

  /* ---------- map layers ---------- */
  function init() {
    if (ready) return;
    const px = Math.min(2, Math.max(1, Math.round(window.devicePixelRatio || 1)));
    if (!map.hasImage("coverage-hatch")) map.addImage("coverage-hatch", hatchImage(px), { pixelRatio: px });
    map.addSource("coverage", { type: "geojson", data: pendingData });
    // the frontline adds its layers at style load too; keep the hatch underneath it if it got there first
    const before = map.getLayer("frontline-casing") ? "frontline-casing" : undefined;
    // a wash to knock the basemap back, then the hatch on top of it: one fill layer can do only one of the two
    map.addLayer({ id: "coverage-wash", type: "fill", source: "coverage", paint: { "fill-color": "#101010", "fill-opacity": 0.28 } }, before);
    map.addLayer({ id: "coverage-hatch", type: "fill", source: "coverage", paint: { "fill-pattern": "coverage-hatch", "fill-opacity": 0.6 } }, before);
    map.addLayer({ id: "coverage-edge", type: "line", source: "coverage", layout: { "line-join": "round" }, paint: { "line-color": color, "line-opacity": 0.5, "line-width": 1, "line-dasharray": [3, 3] } }, before);
    ready = true;
    applyVisibility();
  }
  if (map.isStyleLoaded()) init();
  else { map.once("style.load", init); map.once("load", init); }

  const LAYERS = ["coverage-wash", "coverage-hatch", "coverage-edge"];
  const drawn = () => on && relevant() && !!current;
  function setData(geojson) {
    pendingData = geojson || EMPTY;
    if (ready) map.getSource("coverage").setData(pendingData);
  }
  function applyVisibility() {
    if (!ready) return;
    const vis = on && relevant() ? "visible" : "none";
    for (const id of LAYERS) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", vis);
  }

  /* ---------- index + snapshots ---------- */
  fetch(C.index, { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error(r.status + " " + r.statusText); return r.json(); })
    .then((j) => {
      meta = j || {};
      snaps = (meta.snapshots || [])
        .map((s) => ({ date: s.date, day: TM.dayFromISO(s.date), url: folder + s.file }))
        .filter((s) => !Number.isNaN(s.day))
        .sort((a, b) => a.day - b.day);
      sync();
    })
    .catch((e) => {
      indexError = "Could not read " + C.index + " (" + e.message + "). Run tools/build-coverage.js, and open the map through a web server rather than by double-clicking index.html.";
      render();
    });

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
    clearTimeout(timer);
    timer = setTimeout(doSync, 120); // the window changes on every drag frame
  }
  function doSync() {
    applyVisibility();
    if (!on || !relevant() || !snaps.length) { render(); return; }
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
  const block = $("coverage-block"), list = $("coverage-list"), hint = $("coverage-hint"), badge = $("coverage-badge");
  function statusText() {
    if (indexError) return indexError;
    if (fileError) return fileError;
    if (!snaps.length) return "No coverage files yet. Run node tools/build-coverage.js.";
    if (on && !relevant()) return "";
    if (on && !pick()) return "The time window ends before the first snapshot (" + TM.fmtDay(snaps[0].day) + ").";
    return "";
  }
  function render() {
    if (!block) return;
    const err = statusText();
    const off = !relevant();
    list.innerHTML =
      `<label class="row"><input type="checkbox" ${on ? "checked" : ""}><span class="box"></span>` +
      `<span class="hatch-sw"></span><span class="lbl">${esc(label)}</span>` +
      `<span class="cnt">${drawn() ? esc("as of " + TM.fmtDay(current.day)) : ""}</span></label>`;
    list.classList.toggle("off", off);
    hint.innerHTML = err
      ? `<span class="warn">${esc(err)}</span>`
      : esc(C.note || "") +
        (meta.documented ? ` <span class="muted">Records held for ${meta.documented.length} court${meta.documented.length === 1 ? "" : "s"}.</span>` : "");
    if (badge) {
      if (drawn()) {
        badge.innerHTML =
          `<span class="hatch-sw"></span><span>${esc(label)}</span>` +
          `<span class="info-i" tabindex="0" role="note" aria-label="${esc(C.tooltip || C.note || "")}" data-tip="${esc(C.tooltip || C.note || "")}">i</span>`;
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
  tip.id = "coverage-tip";
  document.body.appendChild(tip);
  const hideTip = () => { tip.style.display = "none"; };
  map.on("mousemove", (e) => {
    if (!ready || !drawn() || !map.getLayer("coverage-hatch")) return hideTip();
    const at = { x: e.point.x, y: e.point.y };
    // a dot, a court area or the frontline under the cursor wins: each has its own tooltip
    if (TM.overlay && TM.overlay.pickObject({ ...at, radius: 2 })) return hideTip();
    if (map.getLayer("frontline-line") && map.getLayoutProperty("frontline-line", "visibility") !== "none") {
      const r = 6;
      if (map.queryRenderedFeatures([[at.x - r, at.y - r], [at.x + r, at.y + r]], { layers: ["frontline-line"] }).length) return hideTip();
    }
    if (!map.queryRenderedFeatures(e.point, { layers: ["coverage-hatch"] }).length) return hideTip();
    tip.innerHTML =
      `<b>${esc(label)}</b><br>${esc(C.tooltip || "No court records have been collected for this territory. The absence of markers here is a gap in the archive, not a finding.")}`;
    const box = map.getContainer().getBoundingClientRect();
    tip.style.left = at.x + box.left + 14 + "px";
    tip.style.top = at.y + box.top + 14 + "px";
    tip.style.display = "block";
  });
  map.on("mouseout", hideTip);
  map.on("movestart", hideTip);

  TM.coverageOn = drawn; // whether the hatch is currently on the map

  TM.on("change", sync);
  TM.on("view", (v) => {
    if (v.coverage === undefined || on === !!v.coverage) return;
    on = !!v.coverage;
    applyVisibility();
    doSync();
    render();
  });
  render();
})();
