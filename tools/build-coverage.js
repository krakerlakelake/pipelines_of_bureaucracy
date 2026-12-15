/*
 * build-coverage.js: work out which occupied territory we hold NO records for
 * ---------------------------------------------------------------------------
 * The map can only show what was collected. Court records were retrieved for the
 * jurisdictions in the dataset's area file (occupied Donetsk; three Kherson courts
 * are listed but hold nothing); for the rest of occupied Ukraine — Luhansk,
 * Zaporizhzhia, Crimea and Kherson — there are none. Without saying so, the empty
 * map reads as "nothing happened there", which is not what the data says.
 *
 * These shapes speak about COURT records only. Notices were collected far more
 * widely, so notice dots fall on hatched ground; js/coverage.js therefore draws
 * the layer only while a court category is on.
 *
 * This script writes that gap out as GeoJSON, one file per frontline snapshot:
 *
 *     gap  =  occupied territory (frontline snapshot)  −  documented court areas
 *
 * so js/coverage.js can hatch it, and the hatch follows the timeline exactly as
 * the frontline does.
 *
 * Run it after adding a frontline snapshot or changing the court areas:
 *
 *     npm install polygon-clipping          # one-off, build machine only
 *     node tools/build-coverage.js
 *
 * Nothing at runtime needs polygon-clipping: the browser just reads the output.
 */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const FRONTLINE = path.join(ROOT, "frontline");
const OUT = path.join(ROOT, "coverage");
const MIN_KM2 = 5; // drop islands and holes smaller than this, as the frontline files do

let pc;
try {
  pc = require("polygon-clipping");
} catch (e) {
  console.error(
    "polygon-clipping is not installed.\n" +
      "  npm install polygon-clipping\n" +
      "then run this script again. It is only needed here, never in the browser."
  );
  process.exit(1);
}

/* ---------- the documented court areas, read from the built data ----------
 * An area counts as documented only if the data actually holds records for it.
 * A jurisdiction that sits in the area file but has no cases is NOT documented:
 * leaving it unhatched would say the archive covers that ground and simply found
 * nothing on it, which is the very ambiguity this layer exists to remove. The
 * three Kherson courts are the live example — they are in court_areas.geojson,
 * but no cases were collected for them, so their jurisdictions are hatched.
 */
function courtAreas() {
  global.window = {};
  require(path.join(ROOT, "data", "data.js"));
  const data = global.window.TIMEMAP_DATA;
  const out = [];
  const courts = [];
  const empty = [];
  for (const ds of data.datasets) {
    if (!ds.areas) continue;
    // events per area, via the location-name -> area map the build wrote
    const n = new Array(ds.areas.length).fill(0);
    if (ds.nameArea) for (const e of ds.events) { const i = ds.nameArea[e[5]]; if (i >= 0) n[i]++; }
    ds.areas.forEach((a, i) => {
      if (!n[i]) { empty.push(...a.courts); return; }
      out.push(toMulti(a.geometry));
      courts.push(...a.courts);
    });
  }
  return { polys: out, courts, empty };
}

/* ---------- geometry helpers ---------- */
// polygon-clipping wants MultiPolygon coordinates: [ polygon, … ], polygon = [ ring, … ]
function toMulti(geom) {
  if (!geom) return [];
  if (geom.type === "Polygon") return [geom.coordinates];
  if (geom.type === "MultiPolygon") return geom.coordinates;
  if (geom.type === "GeometryCollection") return (geom.geometries || []).flatMap(toMulti);
  return []; // lines and points carry no area
}

function readPolygons(geojson) {
  const feats = geojson.type === "FeatureCollection" ? geojson.features : [geojson];
  const out = [];
  for (const f of feats) out.push(...toMulti(f.geometry || f));
  return out;
}

function union(multis) {
  const parts = multis.filter((m) => m.length);
  if (!parts.length) return [];
  return pc.union(parts[0], ...parts.slice(1));
}

// rough area of a ring in km², good enough to decide what is a sliver
function ringKm2(ring) {
  if (ring.length < 4) return 0;
  const lat = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180);
  const ky = 110.57;
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    a += (ring[j][0] * kx) * (ring[i][1] * ky) - (ring[i][0] * kx) * (ring[j][1] * ky);
  }
  return Math.abs(a / 2);
}

function clean(multi, precision) {
  const p = Math.pow(10, precision);
  const round = (ring) => {
    const out = [];
    for (const [x, y] of ring) {
      const q = [Math.round(x * p) / p, Math.round(y * p) / p];
      const last = out[out.length - 1];
      if (!last || last[0] !== q[0] || last[1] !== q[1]) out.push(q);
    }
    // keep the ring closed
    if (out.length && (out[0][0] !== out[out.length - 1][0] || out[0][1] !== out[out.length - 1][1])) out.push(out[0]);
    return out;
  };
  const out = [];
  for (const poly of multi) {
    const outer = round(poly[0] || []);
    // too small to see: drop the whole polygon, never just its outer ring, or a hole
    // would be promoted to an island of "no records" sitting inside documented land
    if (outer.length < 4 || ringKm2(outer) < MIN_KM2) continue;
    const rings = [outer];
    for (let i = 1; i < poly.length; i++) {
      const r = round(poly[i]);
      if (r.length < 4 || ringKm2(r) < MIN_KM2) continue; // pinhole
      rings.push(r);
    }
    out.push(rings);
  }
  return out;
}

/* ---------- run ---------- */
const index = JSON.parse(fs.readFileSync(path.join(FRONTLINE, "index.json"), "utf8"));
const { polys, courts, empty } = courtAreas();
const documented = union(polys);
console.log(`Documented court areas: ${courts.length} courts, ${documented.length} polygon(s).`);
if (empty.length) {
  console.log(`  ! in the area file but holding no records, so hatched as "no records":`);
  for (const c of empty.slice().sort()) console.log(`      ${c}`);
}

fs.mkdirSync(OUT, { recursive: true });

const snapshots = [];
for (const s of index.snapshots || []) {
  const src = path.join(FRONTLINE, s.file);
  if (!fs.existsSync(src)) {
    console.warn(`  skipped ${s.date}: ${s.file} is not in frontline/`);
    continue;
  }
  const occupied = union(readPolygons(JSON.parse(fs.readFileSync(src, "utf8"))));
  if (!occupied.length) {
    console.warn(`  skipped ${s.date}: no polygons in ${s.file}`);
    continue;
  }
  const gap = clean(documented.length ? pc.difference(occupied, documented) : occupied, 4);
  const file = s.date + ".geojson";
  const fc = {
    type: "FeatureCollection",
    features: [{ type: "Feature", properties: { date: s.date }, geometry: { type: "MultiPolygon", coordinates: gap } }],
  };
  fs.writeFileSync(path.join(OUT, file), JSON.stringify(fc));
  const kb = Math.round(fs.statSync(path.join(OUT, file)).size / 1024);
  snapshots.push({ date: s.date, file });
  console.log(`  ${s.date}  ${String(gap.length).padStart(3)} part(s)  ${String(kb).padStart(4)} KB`);
}

fs.writeFileSync(
  path.join(OUT, "index.json"),
  JSON.stringify(
    {
      note: "Occupied territory for which no court records have been collected. Built by tools/build-coverage.js: the frontline snapshot minus the court areas that hold records. Do not edit by hand.",
      built: new Date().toISOString(),
      documented: courts.sort(),
      undocumented: empty.slice().sort(),
      snapshots,
    },
    null,
    2
  ) + "\n"
);
console.log(`\nWrote ${snapshots.length} file(s) to coverage/.`);
