import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { writeFileSync } from "node:fs";
import { projectDistress, filterDistress, distressGeoJSON, distressBoundaries, EMPTY_DISTRESS_FILTERS } from "../../app/land-intelligence/distress.ts";
const base = process.env.LAND_BROWSER_URL || "http://localhost:3000";
const timings = [];
let bundle, bytes;
for (let i = 0; i < 4; i++) {
  const start = performance.now(), r = await fetch(base + "/api/land-intelligence/distress", { cache: "no-store", signal: AbortSignal.timeout(45000) });
  assert.equal(r.status, 200); const raw = await r.text(); timings.push(performance.now() - start); bytes = Buffer.byteLength(raw); bundle = JSON.parse(raw);
}
assert.equal(bundle.records.length, 13);
assert.ok(bundle.sources.filter(s => !["boulder-reviewed-facts", "weld-reviewed-facts"].includes(s.id)).every(s => !s.enabled));
const now = new Date(), rows = projectDistress(bundle.records, now);
const points = distressGeoJSON(rows), boundaries = distressBoundaries(rows);
assert.equal(points.features.length, 12); assert.equal(boundaries.features.length, 12);
assert.equal(rows.filter(r => r.state === "confirmed").length, 0);
const selected = rows.find(r => r.record.parcelId === "146329305027");
assert.ok(selected && selected.record.address.includes("402"));
const realTests = {
  boulderCity: filterDistress(rows, { ...EMPTY_DISTRESS_FILTERS, city: "BOULDER" }, now).length,
  longmontCity: filterDistress(rows, { ...EMPTY_DISTRESS_FILTERS, city: "LONGMONT" }, now).length,
  condo402: filterDistress(rows, { ...EMPTY_DISTRESS_FILTERS, query: "146329305027" }, now).length,
  historical: filterDistress(rows, { ...EMPTY_DISTRESS_FILTERS, period: "historical" }, now).length,
  upcoming7Days: filterDistress(rows, { ...EMPTY_DISTRESS_FILTERS, period: "7" }, now).length,
  publishedBid: filterDistress(rows, { ...EMPTY_DISTRESS_FILTERS, bidMin: "0" }, now).length,
};
assert.equal(realTests.condo402, 1); assert.equal(realTests.historical, 2); assert.equal(realTests.upcoming7Days, 0); assert.equal(realTests.publishedBid, 0);
const result = { checkedAt: now.toISOString(), counts: { records: rows.length, parcels: points.features.length, boundaries: boundaries.features.length, confirmed: 0 },
  endpointMs: timings.map(n => +n.toFixed(2)), responseBytes: bytes, realFilters: realTests,
  parcelContext: bundle.records.map(r => ({ caseId: r.caseId, parcelId: r.parcelId, city: r.parcelInfo?.city, type: r.parcelInfo?.propertyType, value: r.parcelInfo?.value, basis: r.parcelInfo?.valueBasis, sourceReceived: r.parcelInfo?.sourceDate })) };
console.log(JSON.stringify(result, null, 2));
if (process.env.LAND_PHASE3_METRICS_PATH) writeFileSync(process.env.LAND_PHASE3_METRICS_PATH, JSON.stringify(result, null, 2) + "\n");
