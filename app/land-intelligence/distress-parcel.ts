import { normalizeParcel, PARCEL_SOURCES, type ParcelRecord } from "./parcel-sources";
import { countyKey, distressPropertyId } from "./distress";
import { validParcelGeometry, parcelBounds } from "./parcel-inspection";

export type ResolvedDistressParcel = { feature: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon, ParcelRecord & { parcelKey: string }>; center: [number, number]; matchedAt: string; city?: string };
type Resolved = ResolvedDistressParcel;
const cache = new Map<string, { value: Resolved; expires: number }>();
/** Exact typed ID + county only. Never geocode/snap a notice to a neighbor, or accept imported geometry. */
export async function resolveDistressParcel(county: string, parcelId: string, fetcher: typeof fetch = fetch): Promise<Resolved> {
  if (!/^[a-z ]{1,40}$/i.test(county) || !/^[A-Z0-9-]{1,50}$/i.test(parcelId)) throw new Error("A county and exact parcel ID are required.");
  const propertyId = distressPropertyId(county, parcelId), cached = cache.get(propertyId);
  if (cached && cached.expires > Date.now()) return cached.value;
  const source = PARCEL_SOURCES[0];
  // SQL literals are constrained above; query only the selected identity.
  const params = new URLSearchParams({ where: `UPPER(countyName)='${countyKey(county)}' AND parcel_id='${parcelId}'`, outFields: source.fields, returnGeometry: "true", outSR: "4326", f: "geojson", resultRecordCount: "5" });
  let response = await fetcher(`${source.url}/query?${params}`, { signal: AbortSignal.timeout(15000), cache: "no-store" });
  if (!response.ok) throw new Error("The parcel provider did not respond. Current parcel matching remains unverified.");
  const raw = await response.text(); if (raw.length > 2 * 1024 * 1024) throw new Error("Parcel response is too large.");
  let json = JSON.parse(raw);
  if (json.error || json.type !== "FeatureCollection" || !Array.isArray(json.features) || json.exceededTransferLimit || json.properties?.exceededTransferLimit) throw new Error("Parcel response is invalid or incomplete.");
  // The same official service publishes both MapServer and FeatureServer query interfaces.
  // Try the alternate only for a valid empty exact query; no fuzzy IDs or neighbor substitution.
  if (!json.features.length) {
    response = await fetcher(`${source.url.replace("/MapServer/", "/FeatureServer/")}/query?${params}`, { signal: AbortSignal.timeout(15000), cache: "no-store" });
    if (!response.ok) throw new Error("The alternate parcel interface did not respond. Current parcel matching remains unverified.");
    const alternate = await response.text(); if (alternate.length > 2 * 1024 * 1024) throw new Error("Parcel response is too large.");
    json = JSON.parse(alternate);
    if (json.error || json.type !== "FeatureCollection" || !Array.isArray(json.features) || json.exceededTransferLimit || json.properties?.exceededTransferLimit) throw new Error("Alternate parcel response is invalid or incomplete.");
  }
  const matches = json.features.filter((f: GeoJSON.Feature) => f.properties && ["Polygon", "MultiPolygon"].includes(f.geometry?.type) && normalizeParcel(source, f.properties).propertyId === propertyId);
  if (matches.length !== 1) throw new Error(matches.length ? "Several parcel rows match. Review multipart/split records before selection." : "No exact current parcel match. No nearby parcel was substituted.");
  const hit = matches[0] as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
  const oid = hit.properties?.OBJECTID ?? hit.id;
  if (!Number.isInteger(Number(oid)) || Number(oid) < 0) throw new Error("Current parcel locator is unavailable.");
  if (!validParcelGeometry(hit.geometry)) throw new Error("Invalid Colorado parcel geometry.");
  const bounds = parcelBounds(hit.geometry);
  if (bounds[0] < -109.1 || bounds[2] > -102 || bounds[1] < 36.9 || bounds[3] > 41.1) throw new Error("Invalid Colorado parcel geometry.");
  const center: [number, number] = [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2];
  const feature: Resolved["feature"] = { ...hit, properties: { ...normalizeParcel(source, hit.properties ?? {}), parcelKey: `co:${oid}` } };
  const value = { feature, center, city: String(hit.properties?.sitAddCty ?? ""), matchedAt: new Date().toISOString() };
  if (cache.size >= 100) cache.delete(cache.keys().next().value!);
  cache.set(propertyId, { value, expires: Date.now() + 300000 });
  return value;
}
