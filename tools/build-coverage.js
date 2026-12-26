/*
 * build-coverage.js: work out which occupied territory we hold NO records for
 * ---------------------------------------------------------------------------
 * The map can only show what was collected. Court records were retrieved for the
 * jurisdictions in the dataset's area file (occupied Donetsk and three Kherson
 * courts); for the rest of occupied Ukraine — Luhansk, Zaporizhzhia, Crimea and
 * most of Kherson — there are none. Without saying so, the empty map reads as
 * "nothing happened there", which is not what the data says.
 *
 * This script writes that gap out as GeoJSON, one file per frontline snapshot:
 *
 *     gap  =  occupied territory (frontline snapshot)  −  documented court areas
 *                                                         −  districts holding records outside them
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

/* ---------- the documented court areas, read from the built data ---------- */
function courtAreas() {
  global.window = {};
  require(path.join(ROOT, "data", "data.js"));
  const data = global.window.TIMEMAP_DATA;
  const out = [];
  const courts = [];
  const points = [];
  for (const ds of data.datasets) {
    if (!ds.areas) continue;
    for (const a of ds.areas) {
      out.push(toMulti(a.geometry));
      courts.push(...a.courts);
    }
    const n = new Int32Array(ds.locations.length);
    for (const e of ds.events) n[e[1]]++;
    ds.locations.forEach((l, i) => points.push([l[0], l[1], n[i]])); // [lon, lat, number of records]
  }
  return { polys: out, courts, points };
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

/* Records that lie outside every court area (notices at addresses in Kherson and Zaporizhzhia,
 * for instance) document the district they are in, as the court areas are districts too:
 * those districts (GADM level 2, tools/gadm-raions.geojson) are taken out of the gap as well. */
function inRing(x, y, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const inside = (x, y, multi) => multi.some((p) => inRing(x, y, p[0]) && !p.slice(1).some((h) => inRing(x, y, h)));
const MIN_RECORDS = 100; // a district counts as documented from this many records, so stray geocodes do not lift the hatch
function districts(points, documented) {
  const raions = JSON.parse(fs.readFileSync(path.join(__dirname, "gadm-raions.geojson"), "utf8")).features.map((f) => ({
    name: f.properties.NAME_1 + " / " + f.properties.NAME_2,
    multi: toMulti(f.geometry),
    n: 0,
  }));
  for (const [x, y, n] of points) {
    if (inside(x, y, documented)) continue;
    const r = raions.find((q) => inside(x, y, q.multi));
    if (r) r.n += n;
  }
  return new Map(raions.filter((r) => r.n >= MIN_RECORDS).map((r) => [r.name, r.multi]));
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
const { polys, courts, points } = courtAreas();
const courtUnion = union(polys);
const extra = districts(points, courtUnion);
const documented = union([courtUnion, ...extra.values()]);
console.log(`Documented court areas: ${courts.length} courts, ${courtUnion.length} polygon(s), plus ${extra.size} districts with records outside them:`);
console.log("  " + [...extra.keys()].sort().join("\n  "));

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
      note: "Occupied territory for which no court records have been collected. Built by tools/build-coverage.js: the frontline snapshot minus the documented court areas and the districts that hold records outside them. Do not edit by hand.",
      built: new Date().toISOString(),
      documented: courts.sort(),
      snapshots,
    },
    null,
    2
  ) + "\n"
);
console.log(`\nWrote ${snapshots.length} file(s) to coverage/.`);
