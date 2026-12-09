/*
 * narration.js: the "Story" layout
 * --------------------------------
 * The chapters of narration.js on one half of the screen, the map and timeline on the other.
 * Whichever chapter crosses the reading line sets the map, through TM.applyView. While
 * playing, the story moves on by itself, one chapter at a time. Scrolling, clicking or
 * pressing a key hands control to the reader; after NARRATION.resumeAfter idle seconds it
 * plays on. The pause button stops it until it is pressed again.
 */
(function () {
  const TM = window.TM;
  const CONFIG = window.CONFIG;
  const N = window.NARRATION;
  const root = document.getElementById("narration");
  if (!root || !N || !Array.isArray(N.chapters) || !N.chapters.length) return;

  const D = TM.data;
  const S = TM.state;
  const esc = (s) => TM.escapeHTML(s == null ? "" : String(s));
  const reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const READ_LINE = 0.42; // the chapter whose top has passed this share of the text column is the current one
  const SCROLL_TO = 0.16; // where a chapter's top lands when the story scrolls to it

  /* ---------- chapters ----------
   * Map settings carry over from chapter to chapter, so a chapter looks the same whether it
   * is reached by reading on or by jumping straight to it.
   */
  const INHERIT = ["datasets", "center", "zoom", "bearing", "pitch", "basemap", "window", "areaView", "coverage", "frontline", "legend"];
  const carried = {};
  const chapters = N.chapters.map((c, i) => {
    const m = c.map || {};
    for (const k of INHERIT) if (m[k] !== undefined) carried[k] = m[k];
    const id = c.id || "chapter-" + (i + 1);
    return { ...c, id, map: m, view: { ...carried, id: "story:" + id, categories: m.categories || null, timeline: m.timeline } };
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
      if (!ids.size) { console.warn(`narration: no category matches {n:${spec}}`); return (counts[spec] = null); }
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
        if (!a) { console.warn(`narration: no category {{${id}}}`); return ""; }
        return `<i class="nr-sw" style="background:${esc(a.color)}" title="${esc(a.title)}"></i>`;
      })
      .replace(/\{n:([^{}]+)\}/g, (_, spec) => {
        const n = count(spec.trim());
        return n === null ? "?" : n.toLocaleString("en-GB");
      });
  }
  const plain = (html) => fill(html).replace(/<[^>]*>/g, " ");

  function whenLine(c) {
    const w = c.view.window;
    if (!w) return "";
    const a = TM.fmtDay(TM.dayFromISO(w[0])), b = TM.fmtDay(TM.dayFromISO(w[1]));
    return a === b ? a : `${a} – ${b}`;
  }

  /* ---------- markup ---------- */
  const pad2 = (n) => String(n).padStart(2, "0");
  root.innerHTML = `
    <header class="nr-head">
      <div class="nr-brand"><p class="nr-title">${esc(CONFIG.title)}</p><p class="nr-sub">${esc(CONFIG.subtitle || "")}</p></div>
      <div class="nr-controls">
        <button class="nr-play" type="button"><svg viewBox="0 0 12 12" aria-hidden="true"><path class="i-pause" d="M3 2h2v8H3zM7 2h2v8H7z"/><path class="i-play" d="M3 1.5v9l7.5-4.5z"/></svg><span></span></button>
        <button class="nr-step" type="button" data-step="-1" title="Previous chapter (↑)" aria-label="Previous chapter">↑</button>
        <span class="nr-count"></span>
        <button class="nr-step" type="button" data-step="1" title="Next chapter (↓)" aria-label="Next chapter">↓</button>
        <span class="nr-status"></span>
      </div>
      <nav class="nr-segs" aria-label="Chapters">${chapters.map((c, i) => `<button type="button" data-i="${i}" title="${esc(c.title)}" aria-label="Chapter ${i + 1}: ${esc(c.title)}"><i><b></b></i></button>`).join("")}</nav>
    </header>
    <div class="nr-scroll" tabindex="-1">
      ${chapters.map((c, i) => {
        const text = [].concat(c.text || []).map((t) => (/^\s*</.test(t) ? fill(t) : `<p>${fill(t)}</p>`)).join("");
        const counted = c.stat && /\{n:([^{}]+)\}/.exec(c.stat.value);
        const statColor = c.stat && (c.stat.color || (counted && (D.assocs[TM.matchAssocs([counted[1].trim()])[0]] || {}).color));
        const stat = c.stat
          ? `<div class="nr-stat"><b${statColor ? ` style="color:${esc(statColor)}"` : ""}>${fill(c.stat.value)}</b><span>${fill(c.stat.label || "")}</span></div>`
          : "";
        const end = i === chapters.length - 1
          ? `<div class="nr-end"><button type="button" data-act="explore">Explore the full map</button><button type="button" data-act="restart">Start again</button></div>`
          : "";
        return `<section class="nr-ch" data-i="${i}">
          ${c.kicker ? `<p class="nr-kicker">${esc(c.kicker)}</p>` : ""}
          <h2>${esc(c.title)}</h2>
          ${whenLine(c) ? `<p class="nr-when">${esc(whenLine(c))}</p>` : ""}
          ${stat}${text}${end}
        </section>`;
      }).join("")}
    </div>`;

  const scroller = root.querySelector(".nr-scroll");
  const els = [...root.querySelectorAll(".nr-ch")];
  const segs = [...root.querySelectorAll(".nr-segs button")];
  const playBtn = root.querySelector(".nr-play");
  const status = root.querySelector(".nr-status");

  /* ---------- applying a chapter to the map ---------- */
  let active = -1;
  let inStory = false;
  let anim = null;

  function applyChapter(c) {
    stopAnim();
    TM.applyView({ ...c.view, flyDuration: reduceMotion ? 0 : 2200 });
    if (c.map.select) selectNearest(c.map.select);
    if (c.map.animate && !reduceMotion) startAnim(c.map);
  }

  function selectNearest([lon, lat]) {
    const k = Math.cos((lat * Math.PI) / 180);
    let best = -1, bestD = Infinity;
    for (let l = 0; l < D.nLocs; l++) {
      if (!S.datasetOn[D.locDs[l]]) continue;
      const dx = (D.locLon[l] - lon) * k, dy = D.locLat[l] - lat, d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = l; }
    }
    if (best >= 0) TM.update({ selectedLoc: best });
  }

  // "grow": the window opens from its start to its end; "slide": a fixed-length window travels across
  function startAnim(m) {
    const [a, b] = S.window;
    const len = Math.max(1, Math.min(m.length || 30, b - a + 1));
    const frame = (t) => {
      if (m.animate === "slide") { const s = Math.round(a + (b - len + 1 - a) * t); return [s, s + len - 1]; }
      return [a, Math.round(a + (b - a) * t)];
    };
    const run = (anim = { t0: performance.now(), dur: (m.duration || 12) * 1000, last: frame(0), raf: 0 });
    TM.update({ window: run.last });
    const step = (now) => {
      if (anim !== run) return;
      const t = Math.min(1, (now - run.t0) / run.dur);
      const w = frame(t);
      if (w[0] !== run.last[0] || w[1] !== run.last[1]) { run.last = w; TM.update({ window: w }); }
      if (t < 1) run.raf = requestAnimationFrame(step);
      else anim = null;
    };
    run.raf = requestAnimationFrame(step);
  }
  function stopAnim() {
    if (anim) cancelAnimationFrame(anim.raf);
    anim = null;
  }

  function activate(i) {
    if (i === active) return;
    active = i;
    els.forEach((el, k) => el.classList.toggle("active", k === i));
    segs.forEach((s, k) => { s.classList.toggle("done", k < i); s.classList.toggle("on", k === i); });
    root.querySelector(".nr-count").textContent = `${pad2(i + 1)} / ${pad2(chapters.length)}`;
    applyChapter(chapters[i]);
    restartClock();
    if (S.layout === "story") {
      const url = new URL(location.href);
      url.searchParams.set("chapter", chapters[i].id);
      history.replaceState(null, "", url);
    }
  }

  /* ---------- scrolling ---------- */
  let lockUntil = 0, scrollRaf = 0, settleTimer = 0;

  function chapterAtLine() {
    if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2) return els.length - 1;
    const line = scroller.getBoundingClientRect().top + scroller.clientHeight * READ_LINE;
    let found = 0;
    els.forEach((el, i) => { if (el.getBoundingClientRect().top <= line) found = i; });
    return found;
  }
  function syncFromScroll() {
    if (!inStory) return;
    const i = chapterAtLine();
    clearTimeout(settleTimer);
    // brief settle, so flicking past several chapters doesn't send the map through all of them
    if (i !== active) settleTimer = setTimeout(() => { if (inStory) activate(i); }, 140);
  }
  scroller.addEventListener("scroll", () => {
    if (!inStory || performance.now() < lockUntil) return;
    cancelAnimationFrame(scrollRaf);
    scrollRaf = requestAnimationFrame(syncFromScroll);
  }, { passive: true });

  function scrollToChapter(i, instant) {
    const top = Math.max(0, els[i].offsetTop - scroller.clientHeight * SCROLL_TO);
    const smooth = !instant && !reduceMotion;
    lockUntil = performance.now() + (smooth ? 1200 : 50);
    scroller.scrollTo({ top, behavior: smooth ? "smooth" : "auto" });
  }

  function goTo(i, instant) {
    i = Math.max(0, Math.min(chapters.length - 1, i));
    clearTimeout(settleTimer);
    activate(i);
    scrollToChapter(i, instant);
  }

  /* ---------- playing ---------- */
  let playing = false;
  let pausedBy = "button"; // "button": stays paused; "reader": plays on after resumeAfter idle seconds
  let elapsed = 0, dwell = 0, lastTick = 0, idleTimer = 0, clockRaf = 0;

  function dwellFor(c) {
    if (c.seconds) return c.seconds * 1000;
    const words = plain([c.title, c.stat ? c.stat.value + " " + (c.stat.label || "") : ""].concat(c.text || []).join(" ")).split(/\s+/).filter(Boolean).length;
    const read = (words / (N.wordsPerMinute || 160)) * 60;
    const animSecs = c.map.animate && !reduceMotion ? (c.map.duration || 12) + 2 : 0;
    return (Math.max(N.minSeconds || 10, read, animSecs) + 1.5) * 1000; // + the camera flight
  }
  function restartClock() {
    elapsed = 0;
    dwell = dwellFor(chapters[active]);
  }

  function setPlaying(on, by) {
    playing = on;
    if (!on) pausedBy = by || "button";
    clearTimeout(idleTimer);
    if (!on && pausedBy === "reader" && N.resumeAfter != null && S.layout === "story") {
      idleTimer = setTimeout(() => setPlaying(true), N.resumeAfter * 1000);
    }
    if (on) restartClock();
    playBtn.classList.toggle("on", on);
    playBtn.setAttribute("aria-pressed", on ? "true" : "false");
    playBtn.querySelector("span").textContent = on ? "Pause" : "Play";
    playBtn.title = on ? "Pause the story" : "Play the story";
    status.textContent = !on && pausedBy === "reader" && N.resumeAfter != null ? "Plays on when you leave it" : "";
    paintProgress();
  }

  function next() {
    if (active < chapters.length - 1) goTo(active + 1);
    else if (N.loop) goTo(0);
    else setPlaying(false);
  }

  function tick(now) {
    const dt = Math.min(100, now - (lastTick || now));
    lastTick = now;
    if (playing) {
      elapsed += dt;
      if (elapsed >= dwell) next();
    }
    paintProgress();
    clockRaf = requestAnimationFrame(tick);
  }
  function paintProgress() {
    const seg = segs[active];
    if (!seg) return;
    seg.querySelector("b").style.width = (playing ? Math.min(100, (elapsed / dwell) * 100) : 100) + "%";
    segs.forEach((s, k) => { if (k !== active) s.querySelector("b").style.width = k < active ? "100%" : "0%"; });
  }

  // the reader takes over: stop moving on, and play on again once they leave it alone
  function readerTookOver() {
    lockUntil = 0;
    if (playing || pausedBy === "reader") setPlaying(false, "reader");
  }

  /* ---------- input ---------- */
  playBtn.addEventListener("click", () => setPlaying(!playing, "button"));
  root.querySelectorAll(".nr-step").forEach((b) => b.addEventListener("click", () => { readerTookOver(); goTo(active + +b.dataset.step); }));
  segs.forEach((s) => s.addEventListener("click", () => { readerTookOver(); goTo(+s.dataset.i); }));
  root.querySelector(".nr-end").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    if (b.dataset.act === "explore") TM.setLayout("full");
    else { goTo(0); setPlaying(true); }
  });
  // clicking a dimmed chapter goes to it
  scroller.addEventListener("click", (e) => {
    const ch = e.target.closest(".nr-ch");
    if (ch && +ch.dataset.i !== active && !e.target.closest("a, button")) goTo(+ch.dataset.i);
  });
  ["wheel", "touchstart", "pointerdown"].forEach((t) => scroller.addEventListener(t, readerTookOver, { passive: true }));
  // exploring the map or the timeline also counts as taking over; dragging the window stops its animation
  ["pointerdown", "wheel"].forEach((t) => {
    document.getElementById("map").addEventListener(t, readerTookOver, { passive: true });
    document.getElementById("timeline").addEventListener(t, () => { stopAnim(); readerTookOver(); }, { passive: true });
  });

  document.addEventListener("keydown", (e) => {
    if (S.layout !== "story" || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    // the focused map pans with the arrow keys
    if (e.defaultPrevented || (e.target.closest && e.target.closest("#map"))) { readerTookOver(); return; }
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const onButton = e.target.closest && e.target.closest("button, a");
    const nextKeys = ["ArrowDown", "PageDown"].concat(onButton ? [] : [" "]);
    if (nextKeys.includes(e.key)) { e.preventDefault(); readerTookOver(); goTo(active + 1); }
    else if (e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); readerTookOver(); goTo(active - 1); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowRight") { stopAnim(); readerTookOver(); }
  });

  /* ---------- entering and leaving the layout ---------- */
  function enter() {
    if (inStory) return;
    inStory = true;
    const wanted = new URLSearchParams(location.search).get("chapter");
    const start = active >= 0 ? active : Math.max(0, chapters.findIndex((c) => c.id === wanted));
    active = -1; // apply the chapter again: the map may have been changed outside the story
    goTo(start, true);
    // the base map layers only exist once the style has loaded
    if (!TM.map.isStyleLoaded()) TM.map.once("load", () => TM.setBasemap(S.basemap));
    setPlaying(N.autoplay !== false && !reduceMotion, "button");
    lastTick = 0;
    cancelAnimationFrame(clockRaf);
    clockRaf = requestAnimationFrame(tick);
  }
  function leave() {
    if (!inStory) return;
    inStory = false;
    stopAnim();
    setPlaying(false, "button");
    cancelAnimationFrame(clockRaf);
    cancelAnimationFrame(scrollRaf);
    clearTimeout(settleTimer);
    // The other layouts have no story to explain a narrowed map, and some have no panels to undo it:
    // keep the place and time, but show every category and the frontline/coverage as configured.
    TM.applyView({
      id: S.view,
      legend: S.viewDef ? S.viewDef.legend : undefined,
      categories: null,
      frontline: !CONFIG.frontline || CONFIG.frontline.on !== false,
      coverage: !CONFIG.coverage || CONFIG.coverage.on !== false,
    });
    const url = new URL(location.href);
    url.searchParams.delete("chapter");
    history.replaceState(null, "", url);
  }
  TM.on("layout", (name) => (name === "story" ? enter() : leave()));
  // panels.js chose the layout before this file loaded; start once the page has finished setting up
  if (S.layout === "story") setTimeout(enter, 0);

  TM.narration = { goTo, play: () => setPlaying(true), pause: () => setPlaying(false, "button"), chapters };
})();
