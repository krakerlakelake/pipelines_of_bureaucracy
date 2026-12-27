/*
 * map.js: base map (MapLibre) + event dots and court areas (deck.gl, WebGL)
 * --------------------------------------------------------------------------
 * Events at identical coordinates are drawn as one dot. All dots share one size scale,
 * whatever their category: a dot's area is proportional to its number of shown events. Click a dot to open its event cards.
 * A dot takes the colour of its most frequent category; ties go to the category ranked
 * higher in CONFIG.drawOnTop, which also sets the drawing order (later = on top).
 *
 * Area view (toggle in the Layers panel): events whose location is a court listed
 * in the dataset's area file are not drawn as dots; instead each court's area is
 * shaded blue, more opaque the more of its cases are shown. Courts that share a
 * geometry share one area. Click an area to open its cases.
 */
(function () {
  const TM = window.TM;
  const CONFIG = window.CONFIG;
  const D = TM.data;
  const S = TM.state;

  // The story page sets window.TM_EMBED: a map that only moves when the story tells it to
  const EMBED = !!window.TM_EMBED;
  const TIMELINE_H = () => { const el = document.getElementById("timeline"); return el ? el.offsetHeight : 0; };

  /* ---------- base map ---------- */
  const sources = {}, layers = [{ id: "bg", type: "background", paint: { "background-color": "#111" } }];
  for (const [name, b] of Object.entries(CONFIG.basemaps)) {
    sources[name] = { type: "raster", tiles: b.tiles, tileSize: 256, maxzoom: b.maxzoom || 19, attribution: b.attribution };
    layers.push({ id: name, type: "raster", source: name, layout: { visibility: name === S.basemap ? "visible" : "none" } });
  }

  const v0 = CONFIG.views[0];
  const map = (TM.map = new maplibregl.Map({
    container: "map",
    style: { version: 8, sources, layers },
    center: v0.center,
    zoom: v0.zoom,
    bearing: v0.bearing || 0,
    pitch: v0.pitch || 0,
    attributionControl: false,
    maxPitch: 60,
    interactive: !EMBED,
  }));
  map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
  if (!EMBED) {
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 100 }), "bottom-right");
  }

  function setPadding() { map.setPadding({ top: 0, left: 0, right: 0, bottom: TIMELINE_H() }); }
  if (!EMBED) {
    setPadding();
    window.addEventListener("resize", setPadding);
  }

  TM.setBasemap = function (name) {
    S.basemap = name;
    for (const n of Object.keys(CONFIG.basemaps)) {
      if (map.getLayer(n)) map.setLayoutProperty(n, "visibility", n === name ? "visible" : "none");
    }
    TM.emit("basemap", name);
  };

  TM.on("view", (v) => {
    TM.setBasemap(v.basemap || S.basemap);
    const cam = { center: v.center, zoom: v.zoom, bearing: v.bearing || 0, pitch: v.pitch || 0, duration: v.flyDuration !== undefined ? v.flyDuration : 1600, essential: true };
    if (v.padding) cam.padding = v.padding;
    if (v.flyCurve) cam.curve = v.flyCurve; // lower = less zooming out on the way
    map.flyTo(cam);
  });

  /* ---------- per-location aggregation ---------- */
  const N = D.nLocs;
  const catIndex = new Int32Array(D.assocs.length).fill(-1);
  const catList = [];
  D.assocs.forEach((a, i) => { if (a.mode === "CATEGORY") { catIndex[i] = catList.length; catList.push(i); } });
  const K = catList.length;

  const cnt = new Int32Array(N);
  const hlCnt = new Int32Array(N);
  const tally = new Int32Array(N * K);
  const firstEvent = new Int32Array(N);

  const pos = new Float64Array(N * 2);
  const radius = new Float32Array(N);
  const fill = new Uint8Array(N * 4);
  const line = new Uint8Array(N * 4);
  const lineW = new Float32Array(N);
  let visLocs = new Int32Array(N);
  let nVis = 0;

  const rMin = CONFIG.eventRadius || 5, rMax = CONFIG.maxEventRadius || 22;
  const DIM = [130, 130, 130];
  const domCat = new Int32Array(N);
  const onTopIds = CONFIG.drawOnTop || [];
  // per category: 0 = ordinary, 1, 2, … = its position in CONFIG.drawOnTop (higher = drawn above, wins ties)
  const rank = catList.map((a) => onTopIds.indexOf(D.assocs[a].id) + 1);
  const R = rank.reduce((m, r) => Math.max(m, r), 0) + 1; // draw layers within each highlight state

  /* ---------- per-area aggregation ---------- */
  const NA = D.nAreas;
  const aCnt = new Int32Array(NA);
  const aHl = new Int32Array(NA);
  const aFill = [], aLine = [], aLineW = new Float32Array(NA);
  for (let a = 0; a < NA; a++) { aFill.push([0, 0, 0, 0]); aLine.push([0, 0, 0, 0]); }
  // What the archive holds for each area, before any filter or time window touches it.
  // An area with records but none in view must not read like an area with no records at all.
  const aHeld = new Int32Array(NA), aFirst = new Int32Array(NA), aLast = new Int32Array(NA);
  for (let a = 0; a < NA; a++) {
    let n = 0, lo = Infinity, hi = -Infinity;
    for (let k = D.areaEvStart[a]; k < D.areaEvStart[a + 1]; k++) {
      const d = D.evDay[D.areaEvents[k]];
      n++;
      if (d < lo) lo = d;
      if (d > hi) hi = d;
    }
    aHeld[a] = n; aFirst[a] = n ? lo : 0; aLast[a] = n ? hi : 0;
  }
  // events of an area inside the current window, ignoring the category/filter checkboxes
  function areaInWindow(a) {
    const [w0, w1] = S.window;
    let n = 0;
    for (let k = D.areaEvStart[a]; k < D.areaEvStart[a + 1]; k++) { const d = D.evDay[D.areaEvents[k]]; if (d >= w0 && d <= w1) n++; }
    return n;
  }

  const AREA_RGB = TM.hexToRgb(CONFIG.areaColor || "#1f6fd1");
  const [opMin, opMax] = CONFIG.areaOpacity || [0.06, 0.85];
  const areaFeatures = D.areas.map((a, i) => ({ type: "Feature", geometry: a.geometry, properties: { i } }));
  let areaMax = 0;

  /*
   * Fixed shading scale (CONFIG.areaScale = "fixed", the default): the darkest blue is the
   * most cases any area has in ANY period as long as the current window (or highlighted bar),
   * so sliding the window changes the shading with the counts. It is recomputed only when the
   * window length or the filters change. "window" instead scales to the busiest area in view.
   */
  const fixedScale = (CONFIG.scale || CONFIG.areaScale || "fixed") !== "window"; // also used for dot sizes
  let scaleKey = "", scaleMax = 0;
  const areaDays = []; // per area: sorted days of its events that pass the filters
  function fixedMax(len, filtersChanged) {
    if (filtersChanged || !areaDays.length) {
      areaDays.length = 0;
      const pass = TM.derived.pass;
      for (let a = 0; a < NA; a++) {
        const days = [];
        for (let k = D.areaEvStart[a]; k < D.areaEvStart[a + 1]; k++) { const i = D.areaEvents[k]; if (pass[i]) days.push(D.evDay[i]); }
        days.sort((x, y) => x - y);
        areaDays.push(days);
      }
      scaleKey = "";
    }
    if (scaleKey === String(len)) return scaleMax;
    let best = 0;
    for (const days of areaDays) {
      // most events inside any `len`-day stretch (two pointers over sorted days)
      for (let lo = 0, hi = 0; hi < days.length; hi++) {
        while (days[hi] - days[lo] >= len) lo++;
        if (hi - lo + 1 > best) best = hi - lo + 1;
      }
    }
    scaleKey = String(len);
    scaleMax = best;
    return best;
  }

  // the same fixed scale for dots: per location, sorted days of the events drawn as that dot
  let dotKey = "", dotScale = 1;
  const locDays = [];
  function dotFixedMax(len, filtersChanged) {
    if (filtersChanged || !locDays.length) {
      locDays.length = 0;
      const pass = TM.derived.pass;
      for (let l = 0; l < N; l++) {
        const days = [];
        for (let k = D.locStart[l]; k < D.locStart[l + 1]; k++) {
          const i = D.locEvents[k];
          if (pass[i] && !(S.areaView && D.evArea[i] >= 0)) days.push(D.evDay[i]);
        }
        days.sort((x, y) => x - y);
        locDays.push(days);
      }
      dotKey = "";
    }
    if (dotKey === String(len)) return dotScale;
    let best = 1;
    for (const days of locDays) {
      if (days.length <= best) continue;
      for (let lo = 0, hi = 0; hi < days.length; hi++) {
        while (days[hi] - days[lo] >= len) lo++;
        if (hi - lo + 1 > best) best = hi - lo + 1;
      }
    }
    dotKey = String(len);
    dotScale = best;
    return best;
  }

  function aggregate(filtersChanged) {
    cnt.fill(0); hlCnt.fill(0); tally.fill(0);
    aCnt.fill(0); aHl.fill(0);
    const shown = TM.derived.shown, inHl = TM.derived.inHighlight, col = TM.derived.evColor;
    const areaView = S.areaView;
    for (let i = 0; i < D.nEvents; i++) {
      if (!shown[i]) continue;
      if (areaView) {
        const a = D.evArea[i];
        if (a >= 0) { aCnt[a]++; if (inHl[i]) aHl[a]++; continue; }
      }
      const l = D.evLoc[i];
      if (cnt[l] === 0) firstEvent[l] = i;
      cnt[l]++;
      if (inHl[i]) hlCnt[l]++;
      const c = catIndex[col[i]];
      if (c >= 0) tally[l * K + c]++;
    }
    const hlOn = S.highlight !== null;
    // dominant category per dot (colours it; ties go to the higher drawOnTop rank), and draw order:
    // dimmed, normal, highlighted, selected; within each, by drawOnTop rank (highest last = on top)
    const buckets = [];
    for (let b = 0; b < 4 * R; b++) buckets.push([]);
    for (let l = 0; l < N; l++) {
      if (!cnt[l]) continue;
      let best = -1, bestN = 0;
      for (let c = 0; c < K; c++) {
        const t = tally[l * K + c];
        if (t > bestN || (t > 0 && t === bestN && rank[c] > rank[best])) { bestN = t; best = c; }
      }
      domCat[l] = best;
      const b = l === S.selectedLoc ? 3 : hlOn ? (hlCnt[l] ? 2 : 0) : 1;
      buckets[b * R + (best >= 0 ? rank[best] : 0)].push(l);
    }
    nVis = 0;
    for (const b of buckets) for (const l of b) visLocs[nVis++] = l;

    // dot size scale: the most events any dot has in any period as long as the window
    // (or highlighted bar), so sizes stay comparable while the window slides
    const len = hlOn ? S.highlight.end - S.highlight.start : S.window[1] - S.window[0] + 1;
    let dotMax = 1;
    for (let l = 0; l < N; l++) dotMax = Math.max(dotMax, hlOn ? hlCnt[l] : cnt[l]);
    if (fixedScale) dotMax = Math.max(dotMax, dotFixedMax(len, filtersChanged));
    dotMax = Math.max(dotMax, CONFIG.minScaleTop || 25); // sparse data (1–2 events per dot) stays small

    for (let j = 0; j < nVis; j++) {
      const l = visLocs[j];
      pos[j * 2] = D.locLon[l];
      pos[j * 2 + 1] = D.locLat[l];
      const n = hlOn && hlCnt[l] ? hlCnt[l] : cnt[l];
      // one scale for every dot, whatever its category: dot area grows in proportion to its events
      radius[j] = Math.min(rMax, Math.sqrt(rMin * rMin + (rMax * rMax - rMin * rMin) * ((n - 1) / (dotMax - 1))));
      const best = domCat[l];
      const rgb = best >= 0 ? D.assocs[catList[best]].rgb : DIM;
      const dim = hlOn && !hlCnt[l] && l !== S.selectedLoc;
      fill[j * 4] = dim ? DIM[0] : rgb[0];
      fill[j * 4 + 1] = dim ? DIM[1] : rgb[1];
      fill[j * 4 + 2] = dim ? DIM[2] : rgb[2];
      fill[j * 4 + 3] = dim ? 70 : 215;
      const sel = l === S.selectedLoc;
      // white edge on selected dots and on the drawOnTop categories, none on the rest
      const edged = best >= 0 && rank[best] > 0;
      line[j * 4] = line[j * 4 + 1] = line[j * 4 + 2] = 255;
      line[j * 4 + 3] = sel ? 255 : edged ? (dim ? 90 : 235) : 0;
      lineW[j] = sel ? 2.5 : edged ? 1.2 : 0;
    }

    // areas: opacity in proportion to the number of shown cases (highlighted cases while a bar is highlighted)
    areaMax = 0;
    for (let a = 0; a < NA; a++) areaMax = Math.max(areaMax, hlOn ? aHl[a] : aCnt[a]);
    if (fixedScale && NA && areaView) {
      const len = hlOn ? S.highlight.end - S.highlight.start : S.window[1] - S.window[0] + 1;
      areaMax = Math.max(areaMax, fixedMax(len, filtersChanged));
    }
    for (let a = 0; a < NA; a++) {
      const n = hlOn ? aHl[a] : aCnt[a];
      const on = areaView && S.datasetOn[D.areas[a].ds];
      const sel = a === S.selectedArea;
      const f = aFill[a], ln = aLine[a];
      f[0] = AREA_RGB[0]; f[1] = AREA_RGB[1]; f[2] = AREA_RGB[2];
      f[3] = on && n > 0 ? Math.round(255 * (opMin + (opMax - opMin) * (n / areaMax))) : 0;
      if (sel) { ln[0] = ln[1] = ln[2] = 255; ln[3] = 255; }
      else if (on && n > 0) { ln[0] = AREA_RGB[0]; ln[1] = AREA_RGB[1]; ln[2] = AREA_RGB[2]; ln[3] = 220; }
      else { ln[0] = ln[1] = ln[2] = 120; ln[3] = on ? (aCnt[a] ? 110 : 70) : 0; }
      aLineW[a] = sel ? 3 : 1.2;
    }
  }

  /* ---------- deck.gl overlay ---------- */
  const overlay = new deck.MapboxOverlay({ interleaved: false, layers: [] });
  map.addControl(overlay);
  TM.overlay = overlay; // used by frontline.js to let dots and court areas win over the frontline tooltip
  let version = 0;

  // the dot nearest to a screen point (px), within `radius`, or -1. The story page uses it for taps: its map takes no input itself
  TM.pickLoc = function (x, y, radius) {
    const p = overlay.pickObject({ x, y, radius: radius || 2, layerIds: ["events"] });
    return p && p.index >= 0 ? visLocs[p.index] : -1;
  };

  function selectLoc(l) { TM.update({ selectedLoc: S.selectedLoc === l ? -1 : l, selectedArea: -1 }); }
  function selectArea(a) { TM.update({ selectedArea: S.selectedArea === a ? -1 : a, selectedLoc: -1 }); }

  function render(info) {
    aggregate(!info || info.filters);
    version++;
    const out = [];
    if (NA) {
      out.push(
        new deck.GeoJsonLayer({
          id: "areas",
          data: areaFeatures,
          visible: S.areaView && D.areas.some((a) => S.datasetOn[a.ds]),
          filled: true,
          stroked: true,
          getFillColor: (f) => aFill[f.properties.i],
          getLineColor: (f) => aLine[f.properties.i],
          getLineWidth: (f) => aLineW[f.properties.i],
          lineWidthUnits: "pixels",
          lineJointRounded: true,
          pickable: true,
          autoHighlight: true,
          highlightColor: [255, 255, 255, 45],
          updateTriggers: { getFillColor: version, getLineColor: version, getLineWidth: version },
          onClick: (info) => {
            if (!info.object) return;
            const a = info.object.properties.i;
            if (!S.datasetOn[D.areas[a].ds]) return;
            selectArea(a);
            return true;
          },
          onHover: onAreaHover,
        })
      );
    }
    out.push(
      new deck.ScatterplotLayer({
        id: "events",
        data: {
          length: nVis,
          attributes: {
            getPosition: { value: pos, size: 2 },
            getRadius: { value: radius, size: 1 },
            getFillColor: { value: fill, size: 4, normalized: true },
            getLineColor: { value: line, size: 4, normalized: true },
            getLineWidth: { value: lineW, size: 1 },
          },
        },
        radiusUnits: "pixels",
        lineWidthUnits: "pixels",
        stroked: true,
        filled: true,
        pickable: true,
        autoHighlight: true,
        highlightColor: [255, 255, 255, 90],
        updateTriggers: { all: version },
        onClick: (info) => {
          if (info.index < 0) return;
          selectLoc(visLocs[info.index]);
          return true;
        },
        onHover: onHover,
      })
    );
    overlay.setProps({ layers: out });
    renderLegend();
    renderKeyLegend();
  }

  /* ---------- area legend ---------- */
  const legend = document.getElementById("area-legend");
  function areaUnit(n) {
    const ds = D.datasets[D.areas[0] ? D.areas[0].ds : 0] || {};
    const u = ((ds.areaConf || {}).unit) || "case";
    return n === 1 ? u : u + "s";
  }
  function periodName() {
    const len = S.highlight ? S.highlight.end - S.highlight.start : S.window[1] - S.window[0] + 1;
    if (len === 1) return "single day";
    if (len === 7) return "week";
    if (len >= 28 && len <= 31 && S.highlight) return "month";
    return `${len.toLocaleString()}-day period`;
  }
  function renderLegend() {
    if (!legend) return;
    const anyOn = NA && S.areaView && D.areas.some((a) => S.datasetOn[a.ds]);
    if (!anyOn) { legend.hidden = true; return; }
    const hlOn = S.highlight !== null;
    const [r, g, b] = AREA_RGB;
    const ds = D.datasets[D.areas[0].ds];
    const title = ((ds.areaConf || {}).label || "Cases") + " per court area" + (hlOn ? " · highlighted period" : "");
    legend.innerHTML =
      `<div class="lg-t">${TM.escapeHTML(title)}</div>` +
      `<div class="lg-bar" style="background-image:linear-gradient(to right, rgba(${r},${g},${b},${opMin}), rgba(${r},${g},${b},${opMax}))"></div>` +
      `<div class="lg-s"><span>1</span><span>${areaMax ? areaMax.toLocaleString() : "–"} ${areaUnit(areaMax)}</span></div>` +
      (fixedScale ? `<div class="lg-n">Darkest = the most any court area has in any ${periodName()}</div>` : "") +
      (TM.coverageOn && TM.coverageOn()
        ? `<div class="lg-gap"><span class="hatch-sw"></span><span>No records collected. Unshaded land outside the court areas is not documented either way.</span></div>`
        : "");
    legend.hidden = false;
  }

  /* ---------- category legend (bottom right) ----------
   * Shown when the current view has legend: true (or CONFIG.legend is true and the view
   * doesn't say otherwise). Lists the categories of the datasets that are switched on:
   * the drawOnTop categories first, in their pipeline order, then the rest in the order
   * of CONFIG.colors. A view can instead give legend: ["id", "id", …] to pick and order them.
   * On the story page the setting comes from the step, and only categories with dots in the
   * period on the map are listed.
   */
  const keyLegend = document.getElementById("key-legend");
  const colorOrder = Object.keys(CONFIG.colors || {});
  let stepView = null; // the story passes its own view objects, which are not in CONFIG.views
  if (EMBED) TM.on("view", (v) => { stepView = v; });
  function legendSetting() {
    const v = CONFIG.views.find((x) => x.id === S.view) || stepView || {};
    return v.legend !== undefined ? v.legend : CONFIG.legend || false;
  }
  function renderKeyLegend() {
    if (!keyLegend) return;
    const setting = legendSetting();
    const dsOn = D.datasets.filter((ds) => S.datasetOn[ds.index]);
    if (!setting || !dsOn.length) { keyLegend.hidden = true; return; }
    const sortKey = (a) => {
      const r = onTopIds.indexOf(a.id);
      if (r >= 0) return r;
      const c = colorOrder.indexOf(a.id);
      return 1000 + (c >= 0 ? c : 500) + (a.pseudo ? 1000 : 0);
    };
    let html = "";
    for (const ds of dsOn) {
      let cats = ds.assocIds.map((i) => [i, D.assocs[i]]).filter(([, a]) => a.mode === "CATEGORY" && !a.unused);
      if (Array.isArray(setting)) cats = setting.map((id) => cats.find(([, a]) => a.id === id)).filter(Boolean);
      else cats.sort((x, y) => sortKey(x[1]) - sortKey(y[1]));
      if (EMBED) cats = cats.filter(([i]) => S.assocOn[i] && TM.derived.assocCountWindow[i] > 0);
      if (!cats.length) continue;
      if (dsOn.length > 1) html += `<div class="kl-t">${escapeHTML(ds.label)}</div>`;
      let prevTop = null;
      for (const [i, a] of cats) {
        const top = onTopIds.includes(a.id);
        if (prevTop === true && !top) html += `<div class="kl-sep"></div>`;
        prevTop = top;
        const off = !S.assocOn[i];
        html += `<div class="kl-row${off ? " off" : ""}" title="${escapeHTML(a.desc || a.title)}">` +
          `<span class="kl-sw${top ? " edged" : ""}" style="background:${a.color}"></span>${escapeHTML(a.title)}</div>`;
      }
    }
    keyLegend.innerHTML = html;
    keyLegend.hidden = !html;
  }

  /* ---------- hover tooltip ---------- */
  const tip = document.getElementById("maptip");
  function placeTip(info) {
    tip.style.display = "block";
    tip.style.left = info.x + 14 + "px";
    tip.style.top = info.y + 14 + "px";
    map.getCanvas().style.cursor = "pointer";
  }
  function hideHover() { tip.style.display = "none"; map.getCanvas().style.cursor = ""; }

  function onHover(info) {
    if (info.index < 0 || !info.picked) { hideHover(); return; }
    const l = visLocs[info.index];
    const ev = TM.eventInfo(firstEvent[l]);
    const n = cnt[l];
    tip.innerHTML = `<b>${n.toLocaleString()} event${n === 1 ? "" : "s"}</b>${S.highlight && hlCnt[l] ? ` · ${hlCnt[l]} in highlighted period` : ""}<br>${escapeHTML(ev.location || "")}`;
    placeTip(info);
  }

  function onAreaHover(info) {
    if (!info.object || !info.picked) { hideHover(); return; }
    const a = info.object.properties.i;
    if (!S.datasetOn[D.areas[a].ds]) { hideHover(); return; }
    const n = aCnt[a];
    const courts = D.areas[a].courts.map((c) => escapeHTML(c)).join("<br>");
    tip.innerHTML = `<b>${emptyAware(n, a)}</b>${S.highlight && aHl[a] ? ` · ${aHl[a]} in highlighted period` : ""}<br>${courts}${heldNote(a, n)}`;
    placeTip(info);
  }

  /*
   * Zero is three different statements and the map must not blur them:
   *   nothing in this time window · everything here is filtered out · no records at all.
   * Territory with no records at all is hatched by coverage.js instead.
   */
  function emptyAware(n, a) {
    if (n > 0) return `${n.toLocaleString()} ${areaUnit(n)}`;
    if (!aHeld[a]) return "No records collected";
    return areaInWindow(a) ? "None shown · all hidden by filters" : "No " + areaUnit(2) + " in this period";
  }
  function heldNote(a, n) {
    if (!aHeld[a]) return `<div class="tip-n">No ${areaUnit(2)} have been collected for this court.</div>`;
    if (n > 0) return "";
    return `<div class="tip-n">Records held: ${aHeld[a].toLocaleString()} ${areaUnit(aHeld[a])}, ${TM.fmtDay(aFirst[a])} – ${TM.fmtDay(aLast[a])}.</div>`;
  }
  TM.areaEmptyState = { held: aHeld, first: aFirst, last: aLast, inWindow: areaInWindow, unit: areaUnit };

  // click on empty map closes the cards
  map.on("click", (e) => {
    const picked = overlay.pickObject({ x: e.point.x, y: e.point.y, radius: 2 });
    if (!picked && (S.selectedLoc >= 0 || S.selectedArea >= 0)) TM.update({ selectedLoc: -1, selectedArea: -1 });
  });

  function escapeHTML(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); }
  TM.escapeHTML = escapeHTML;

  const hideTip = () => { tip.style.display = "none"; };
  map.on("movestart", hideTip);
  TM.on("view", hideTip);
  TM.on("change", render);
})();
