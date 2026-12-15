#!/usr/bin/env node
/*
 * Builds data/data.js from the CSV exports listed in config.js.
 *
 *   node build-data.js
 *
 * No npm install needed. It prints a short report of rows it had to skip
 * (bad dates, missing coordinates) so you can fix them in the spreadsheet.
 */
const fs = require("fs");
const path = require("path");

global.window = {};
const CONFIG = require("./config.js");
const ROOT = __dirname;

/* ---------- CSV parsing (handles quotes, commas and newlines inside fields) ---------- */
function parseCSV(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // strip BOM
  const firstLine = text.slice(0, text.indexOf("\n") >>> 0);
  const DELIM = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ";" : ","; // Numbers in some locales uses ;
  const rows = [];
  let row = [], field = "", i = 0, inQuotes = false;
  while (i < text.length) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"') { inQuotes = true; i++; continue; }
    if (c === DELIM) { row.push(field); field = ""; i++; continue; }
    if (c === "\r") { i++; continue; }
    if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; i++; continue; }
    field += c; i++;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const header = (rows.shift() || []).map((h) => h.trim());
  return rows
    .filter((r) => r.some((v) => v.trim() !== ""))
    .map((r) => Object.fromEntries(header.map((h, j) => [h, (r[j] || "").trim()])));
}

function readCSV(file) {
  if (!file || !fs.existsSync(file)) return null;
  return { rows: parseCSV(fs.readFileSync(file, "utf8")), file };
}

// Finds e.g. "events.csv", "EXPORT_EVENTS.csv" or Numbers' "EXPORT_EVENTS-Table 1.csv".
function findCSV(dir, key) {
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir).filter((f) => /\.csv$/i.test(f));
  const lc = (f) => f.toLowerCase();
  const pick =
    files.find((f) => lc(f).startsWith("export_" + key)) ||
    files.find((f) => lc(f) === key + ".csv") ||
    files.find((f) => lc(f).startsWith(key));
  return pick ? path.join(dir, pick) : null;
}

/* ---------- Dates ---------- */
function makeDateParser(fmt) {
  const order = fmt.toUpperCase().match(/YYYY|MM|DD/g); // e.g. ["MM","DD","YYYY"]
  return function (s) {
    if (!s) return null;
    let y, m, d;
    const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (iso) { y = +iso[1]; m = +iso[2]; d = +iso[3]; }
    else {
      const parts = s.split(/[^\d]+/).filter(Boolean).slice(0, 3);
      if (parts.length < 3) return null;
      const v = {};
      order.forEach((k, idx) => (v[k] = +parts[idx]));
      y = v.YYYY; m = v.MM; d = v.DD;
      if (y < 100) y += 2000;
    }
    if (!(y > 1900 && y < 2200 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    const t = Date.UTC(y, m - 1, d);
    const back = new Date(t);
    if (back.getUTCDate() !== d) return null; // e.g. 02/31
    return Math.round(t / 86400000); // days since 1970-01-01
  };
}

function parseTime(s) {
  const m = (s || "").match(/^(\d{1,2}):(\d{2})/);
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : "";
}

function cleanUrl(u) {
  if (!u) return "";
  // The spreadsheet prefixes every path with a local file server; drop it for full URLs.
  return u.replace(/^https?:\/\/localhost:\d+\/(?=https?:\/\/)/, "");
}

/* ---------- Areas (e.g. court jurisdictions) ----------
 * A GeoJSON file with one feature per court; the property named by `key` holds the
 * court name exactly as it appears in the events' `location` column. Courts whose
 * geometries are identical are merged into one area, so their cases add up.
 */
function readAreas(dir, conf) {
  const file = path.join(dir, conf.file);
  if (!fs.existsSync(file)) { console.error(`✗ area file not found: ${path.relative(ROOT, file)}`); process.exit(1); }
  const gj = JSON.parse(fs.readFileSync(file, "utf8"));
  const key = conf.key || "court";
  const areas = [];
  const byGeom = new Map();
  const courtArea = new Map();
  const noName = [];
  (gj.features || []).forEach((f, i) => {
    const name = String((f.properties || {})[key] || "").trim();
    if (!name || !f.geometry) { noName.push(i + 1); return; }
    const g = JSON.stringify(f.geometry);
    let a = byGeom.get(g);
    if (a === undefined) { a = areas.length; byGeom.set(g, a); areas.push({ courts: [], geometry: f.geometry }); }
    if (!areas[a].courts.includes(name)) areas[a].courts.push(name);
    courtArea.set(name, a);
  });
  return { file, areas, courtArea, noName };
}

/* ---------- Build ---------- */
const out = { built: new Date().toISOString(), datasets: [] };
let problems = 0;

for (const ds of CONFIG.datasets) {
  const dir = path.join(ROOT, ds.folder);
  const ev = readCSV(findCSV(dir, "events"));
  if (!ev) { console.error(`✗ ${ds.id}: no events CSV found in ${dir}`); process.exit(1); }
  const assocCSV = readCSV(findCSV(dir, "associations"));
  const srcCSV = readCSV(findCSV(dir, "sources"));
  const parseDate = makeDateParser(ds.dateFormat || CONFIG.dateFormat || "MM/DD/YYYY");

  // Associations
  const associations = [];
  const assocIndex = new Map();
  const addAssoc = (a) => { assocIndex.set(a.id, associations.length); associations.push(a); };
  if (assocCSV) {
    for (const r of assocCSV.rows) {
      if (!r.id) continue;
      const mode = (r.mode || "CATEGORY").toUpperCase();
      addAssoc({
        id: r.id,
        title: r.title || r.id,
        desc: r.desc && r.desc !== r.mode ? r.desc : "",
        mode,
        group: mode === "CATEGORY" ? "Categories" : r.filter_path0 || "Filters",
      });
    }
  }

  // Sources
  const sources = [];
  const srcIndex = new Map();
  if (srcCSV) {
    for (const r of srcCSV.rows) {
      if (!r.id) continue;
      srcIndex.set(r.id, sources.length);
      sources.push({
        id: r.id,
        title: r.title || r.id,
        desc: r.description || "",
        type: r.type || "",
        paths: ["path1", "path2", "path3"].map((k) => cleanUrl(r[k])).filter(Boolean),
      });
    }
  }

  // Events
  const known = new Set(["description", "date", "time", "location", "latitude", "longitude"]);
  const headers = Object.keys(ev.rows[0] || {});
  const assocCols = headers.filter((h) => /^association/i.test(h));
  const srcCols = headers.filter((h) => /^source/i.test(h));
  const extraCols = headers.filter((h) => !known.has(h.toLowerCase()) && !assocCols.includes(h) && !srcCols.includes(h));

  const locations = [];
  const locIndex = new Map();
  const names = [];
  const nameIndex = new Map();
  const nameCount = [];
  const events = [];
  const skipped = { date: [], coords: [], dateSamples: [] };
  const unknownAssoc = new Map();
  let uncategorised = 0;

  ev.rows.forEach((r, i) => {
    const line = i + 2; // spreadsheet row number
    const day = parseDate(r.date);
    if (day === null) { skipped.date.push(line); if (skipped.dateSamples.length < 3) skipped.dateSamples.push(r.date || "(empty)"); return; }
    const num = (v) => parseFloat(String(v || "").replace(",", ".")); // tolerate decimal commas
    const lat = num(r.latitude), lon = num(r.longitude);
    if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) { skipped.coords.push(line); return; }

    const key = lat.toFixed(6) + "," + lon.toFixed(6);
    let li = locIndex.get(key);
    if (li === undefined) { li = locations.length; locIndex.set(key, li); locations.push([+lon.toFixed(6), +lat.toFixed(6)]); }

    const name = r.location || "";
    let ni = nameIndex.get(name);
    if (ni === undefined) { ni = names.length; nameIndex.set(name, ni); names.push(name); nameCount.push(0); }
    nameCount[ni]++;

    const aIdx = [];
    for (const c of assocCols) {
      const id = r[c];
      if (!id) continue;
      if (!assocIndex.has(id)) addAssoc({ id, title: id, desc: "", mode: "FILTER", group: "Other", unlisted: true });
      if (associations[assocIndex.get(id)].unlisted) unknownAssoc.set(id, (unknownAssoc.get(id) || 0) + 1);
      const a = assocIndex.get(id);
      if (!aIdx.includes(a)) aIdx.push(a);
    }
    if (!aIdx.some((a) => associations[a].mode === "CATEGORY")) uncategorised++;

    const sIdx = srcCols.map((c) => r[c]).filter(Boolean).map((id) => srcIndex.get(id)).filter((x) => x !== undefined);

    let extra = 0;
    for (const c of extraCols) {
      if (r[c]) { extra = extra || {}; extra[c] = r[c]; }
    }

    events.push([day, li, aIdx, r.description || "", parseTime(r.time), ni, sIdx, extra]);
  });

  const dsOut = { id: ds.id, label: ds.label, associations, sources, locations, names, events };

  // Areas: link each location name to an area (or -1)
  let areaInfo = null;
  if (ds.areas && ds.areas.file) {
    areaInfo = readAreas(dir, ds.areas);
    dsOut.areas = areaInfo.areas;
    dsOut.nameArea = names.map((n) => (areaInfo.courtArea.has(n) ? areaInfo.courtArea.get(n) : -1));
  }
  out.datasets.push(dsOut);

  // Report
  const n = (a) => a.length;
  console.log(`\n■ ${ds.label} (${ds.id})`);
  const iso = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
  let dMin = Infinity, dMax = -Infinity;
  for (const e of events) { if (e[0] < dMin) dMin = e[0]; if (e[0] > dMax) dMax = e[0]; }
  console.log(`  read ${path.relative(ROOT, ev.file)}`);
  console.log(`  ${events.length} events at ${locations.length} locations, ${associations.length} associations`);
  if (events.length) console.log(`  dates run from ${iso(dMin)} to ${iso(dMax)} (check this looks right: if day and month are swapped, set dateFormat)`);
  if (n(skipped.date)) { problems++; console.log(`  ! skipped ${n(skipped.date)} rows with an unreadable date (rows ${summarise(skipped.date)}; e.g. ${skipped.dateSamples.map((x) => JSON.stringify(x)).join(", ")})`); }
  if (n(skipped.coords)) { problems++; console.log(`  ! skipped ${n(skipped.coords)} rows without valid coordinates (rows ${summarise(skipped.coords)})`); }
  if (uncategorised) { problems++; console.log(`  ! ${uncategorised} events have no CATEGORY association; they appear under "Uncategorised"`); }
  if (unknownAssoc.size) {
    problems++;
    console.log(`  ! associations used in events but missing from associations.csv (shown under "Other"):`);
    for (const [id, c] of unknownAssoc) console.log(`      ${id}  (${c} events)`);
  }
  if (areaInfo) {
    let matched = 0;
    names.forEach((nm, ni) => { if (dsOut.nameArea[ni] >= 0) matched += nameCount[ni]; });
    const nCourts = areaInfo.courtArea.size;
    console.log(`  areas: ${path.relative(ROOT, areaInfo.file)}: ${nCourts} courts in ${areaInfo.areas.length} areas; ${matched} events matched to an area`);
    if (n(areaInfo.noName)) { problems++; console.log(`  ! area features without a "${ds.areas.key || "court"}" value or geometry were ignored (features ${summarise(areaInfo.noName)})`); }
    const unused = [...areaInfo.courtArea.keys()].filter((c) => !nameIndex.has(c));
    if (unused.length) { problems++; console.log(`  ! courts in the area file with no events (check the spelling matches the location column):`); unused.forEach((c) => console.log(`      ${c}`)); }
    const re = ds.areas.matchHint ? new RegExp(ds.areas.matchHint, "i") : null;
    const missing = re ? names.map((nm, ni) => [nm, nameCount[ni], dsOut.nameArea[ni]]).filter(([nm, , a]) => a < 0 && re.test(nm)) : [];
    if (missing.length) { problems++; console.log(`  ! locations that look like courts but have no area (they stay as dots):`); missing.forEach(([nm, c]) => console.log(`      ${nm}  (${c} events)`)); }
  }
}

function summarise(lines) {
  const parts = [];
  for (let i = 0; i < lines.length && parts.length < 6; i++) {
    let j = i;
    while (j + 1 < lines.length && lines[j + 1] === lines[j] + 1) j++;
    parts.push(i === j ? `${lines[i]}` : `${lines[i]}–${lines[j]}`);
    i = j;
  }
  return parts.join(", ") + (parts.length >= 6 ? ", …" : "");
}

fs.mkdirSync(path.join(ROOT, "data"), { recursive: true });
const file = path.join(ROOT, "data", "data.js");
fs.writeFileSync(file, "window.TIMEMAP_DATA = " + JSON.stringify(out) + ";\n");
console.log(`\n✓ wrote data/data.js (${(fs.statSync(file).size / 1e6).toFixed(1)} MB)${problems ? "; see warnings above" : ""}`);
