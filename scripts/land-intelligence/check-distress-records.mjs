// Read-only verification against the running app; no source activation, imports or writes.
import assert from "node:assert/strict";
const base = process.env.LAND_BROWSER_URL || "http://localhost:3000";
const request = async path => {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(45000), cache: "no-store" });
  assert.equal(response.status, 200, path);
  return response.json();
};
const bundle = await request("/api/land-intelligence/distress");
assert.equal(bundle.records.length, 13, "Controlled reviewed corpora have thirteen observations");
assert.equal(bundle.sources.filter(s => s.enabled).length, 2);
assert.ok(bundle.sources.filter(s => !["boulder-reviewed-facts", "weld-reviewed-facts"].includes(s.id)).every(s => !s.enabled), "Original provider feeds remain off");
const matches = [];
for (const parcelId of ["120528430007", "146329305027", "146309006005", "131919001031", "146528324002", "119702000029", "146312231004"]) {
  const selected = await request("/api/land-intelligence/distress/parcel?county=Boulder&parcelId=" + parcelId);
  assert.equal(selected.feature.properties.propertyId, "co:BOULDER:" + parcelId);
  assert.ok(["Polygon", "MultiPolygon"].includes(selected.feature.geometry.type));
  const key = selected.feature.properties.parcelKey;
  const detail = await request("/api/land-intelligence/parcel-detail?key=" + encodeURIComponent(key));
  assert.equal(detail.detail.parcel.propertyId, selected.feature.properties.propertyId, "Existing inspector API preserves identity");
  if (parcelId === "146329305027") assert.ok(detail.detail.parcel.address.includes("402"), "Condominium unit preserved");
  const records = bundle.records.filter(r => r.parcelId === parcelId);
  assert.ok(records.length && records.every(r => r.match === "exact_parcel" && r.parcelMatchedAt && r.currentVerifiedAt === ""), "Parcel and case verification stay independent");
  matches.push({ parcelId, key, address: detail.detail.parcel.address, recordCount: records.length, geometryCheckedAt: selected.matchedAt, detailStatus: "HTTP 200" });
}
console.log(JSON.stringify({ verifiedAt: new Date().toISOString(), recordCount: bundle.records.length, uniqueParcels: matches.length, matchedObservations: bundle.records.filter(r => r.match === "exact_parcel").length, confirmedUpcoming: 0, matches, warnings: bundle.warnings }, null, 2));
