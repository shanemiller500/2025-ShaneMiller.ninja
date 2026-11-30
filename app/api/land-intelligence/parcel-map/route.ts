import { NextRequest, NextResponse } from "next/server";
import { normalizeParcel, objectIdField, sourcesForBounds, type Bounds, type ParcelSource } from "@/app/land-intelligence/parcel-sources";
import { isLaSource, laCoverageNotes } from "@/app/land-intelligence/louisiana-parishes";
import { parcelMetrics } from "@/app/land-intelligence/parcel-analysis";
import type { ParcelGeometry } from "@/app/land-intelligence/parcel-inspection";
import { fillParcelCategories } from "@/app/land-intelligence/parcel-classify";
import { fillLouisianaCategories } from "@/app/land-intelligence/louisiana-landuse";

const PAGE = 1000;
const MAX_PAGES = 5;

/** 6 decimals (about 10 cm) is finer than parcel GIS accuracy and roughly halves the response. */
function compact(geometry: GeoJSON.Geometry): GeoJSON.Geometry {
  const ring = (points: GeoJSON.Position[]) => points.reduce<GeoJSON.Position[]>((out, [x, y]) => {
    const point = [Math.round(x * 1e6) / 1e6, Math.round(y * 1e6) / 1e6];
    const last = out[out.length - 1];
    if (!last || last[0] !== point[0] || last[1] !== point[1]) out.push(point);
    return out;
  }, []);
  if (geometry.type === "Polygon") return { type: "Polygon", coordinates: geometry.coordinates.map(ring) };
  if (geometry.type === "MultiPolygon") return { type: "MultiPolygon", coordinates: geometry.coordinates.map((polygon) => polygon.map(ring)) };
  return geometry;
}

async function queryPage(source: ParcelSource, [west, south, east, north]: Bounds, offset: number) {
  const params = new URLSearchParams({ where: "1=1", geometry: JSON.stringify({ xmin: west, ymin: south, xmax: east, ymax: north, spatialReference: { wkid: 4326 } }), geometryType: "esriGeometryEnvelope", inSR: "4326", outSR: "4326", spatialRel: "esriSpatialRelIntersects", outFields: source.fields, returnGeometry: "true", maxAllowableOffset: "0.000003", orderByFields: source.fields.split(",")[0], resultOffset: String(offset), resultRecordCount: String(PAGE), f: "geojson" });
  const read = async (url: string) => {
    const response = await fetch(`${url}/query`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: params, signal: AbortSignal.timeout(18000), cache: "no-store" });
    if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { noAlternate: response.status < 500 });
    const raw = await response.text();
    if (raw.length > 8_000_000) throw Object.assign(new Error("Parcel view too dense"), { noAlternate: true });
    const json = JSON.parse(raw);
    if (json.error) throw Object.assign(new Error("Parcel service error"), { noAlternate: [400, 401, 403, 429, 498, 499].includes(Number(json.error.code)) });
    if (json.type !== "FeatureCollection" || !Array.isArray(json.features)) throw new Error("Unexpected parcel response");
    return { features: json.features as GeoJSON.Feature[], more: !!(json.exceededTransferLimit || json.properties?.exceededTransferLimit) };
  };
  try { return await read(source.url); }
  catch (error) {
    // Same official Colorado service, identical bounded query. Never switch interfaces to evade access or rate limits.
    if (source.id !== "co" || (error as { noAlternate?: boolean }).noAlternate) throw error;
    return read(source.url.replace("/MapServer/", "/FeatureServer/"));
  }
}

/** Every parcel in the view (up to MAX_PAGES × PAGE), so no part of a dense view is left uncolored. */
async function queryAll(source: ParcelSource, bounds: Bounds) {
  const first = await queryPage(source, bounds, 0);
  if (!first.more || !first.features.length) return { features: first.features, limited: false };
  const size = first.features.length;
  const rest = await Promise.allSettled(Array.from({ length: MAX_PAGES - 1 }, (_, i) => queryPage(source, bounds, size * (i + 1))));
  const pages = [first, ...rest.map((result) => result.status === "fulfilled" ? result.value : null)];
  const features: GeoJSON.Feature[] = [];
  let limited = false;
  for (const page of pages) {
    if (!page) { limited = true; break; }
    features.push(...page.features);
    if (!page.more) break;
    if (page === pages[pages.length - 1]) limited = true;
  }
  return { features, limited };
}

async function querySource(source: ParcelSource, bounds: Bounds) {
  const { features: raw, limited } = await queryAll(source, bounds);
  const polygons: GeoJSON.Feature[] = raw.filter((feature: GeoJSON.Feature) => feature.geometry?.type === "Polygon" || feature.geometry?.type === "MultiPolygon");
  const records = polygons.map((feature) => normalizeParcel(source, feature.properties ?? {}));
  // Condominium units are often published as separate records sharing one footprint; value density sums the stack.
  const stacks = new Map<string, number[]>();
  polygons.forEach((feature, index) => { const key = JSON.stringify((feature.geometry as ParcelGeometry).coordinates); stacks.set(key, [...(stacks.get(key) ?? []), index]); });
  const valuePerAcre = new Map<number, number | null>();
  for (const members of Array.from(stacks.values())) {
    const total = members.reduce((sum, index) => sum + (records[index].totalValue ?? 0), 0);
    // Value density: published total ÷ acres (source acreage for a single record, else the mapped polygon area).
    const acres = (members.length === 1 ? records[members[0]].acres : null) ?? parcelMetrics(polygons[members[0]].geometry as ParcelGeometry).areaMeters2 / 4046.8564224;
    for (const index of members) valuePerAcre.set(index, total > 0 && acres > 0 ? Math.round(total / acres) : null);
  }
  // The source's own object ID field: some parish layers also carry an ordinary attribute named OBJECTID (Calcasieu).
  const oidField = objectIdField(source);
  const features = polygons.map((feature, index) => {
    const objectid = feature.properties?.[oidField] ?? feature.properties?.OBJECTID ?? feature.properties?.objectid ?? feature.id;
    const parcelKey = `${source.id}:${objectid}`;
    return { type: "Feature" as const, id: parcelKey, geometry: compact(feature.geometry), properties: { ...records[index], parcelKey, valuePerAcre: valuePerAcre.get(index) ?? null } };
  });
  // The source name and URL are the same on every parcel of a state; the map restores them from the parcelKey prefix.
  const filled = await fillParcelCategories(features);
  return { features: filled.map(({ properties: { source: _source, sourceUrl: _sourceUrl, ...properties }, ...feature }) => ({ ...feature, properties })), limited };
}

export async function GET(request: NextRequest) {
  const bbox = request.nextUrl.searchParams.get("bbox")?.split(",").map(Number);
  if (!bbox || bbox.length !== 4 || bbox.some((number) => !Number.isFinite(number))) return NextResponse.json({ error: "Valid map bounds are required." }, { status: 400 });
  const bounds = bbox as Bounds;
  const [west, south, east, north] = bounds;
  if (west < -180 || east > 180 || south < -15 || north > 72 || west >= east || south >= north) return NextResponse.json({ error: "Invalid map bounds." }, { status: 400 });
  if (east - west > 0.2 || north - south > 0.2) return NextResponse.json({ error: "Zoom in to display individual parcels." }, { status: 422 });
  const sources = sourcesForBounds(bounds);
  // Louisiana has no statewide layer: every parish in view reports its own coverage (connected, rights pending,
  // restricted, failed, copies only or none), so an empty map there never reads as "no parcels exist".
  const parishes = laCoverageNotes(bounds);
  const label = (source: ParcelSource) => isLaSource(source) ? `${source.parish} Parish, Louisiana` : source.state;
  if (!sources.length) return NextResponse.json({ type: "FeatureCollection", features: [], coverage: "outside", sources: [], limited: false, unavailable: [], ...(parishes.length ? { parishes } : {}) });
  const results = await Promise.allSettled(sources.map((source) => querySource(source, bounds)));
  const fetched = results.flatMap((result) => result.status === "fulfilled" ? result.value.features : []);
  // Louisiana parish layers rarely publish land use: colour the rest from Planning Commission land use, mapped
  // building use or zoning (louisiana-landuse.ts). Never fails the view; parcels keep their colour on any error.
  const features = sources.some(isLaSource) ? await fillLouisianaCategories(fetched as Parameters<typeof fillLouisianaCategories>[0], bounds) : fetched;
  const unavailable = sources.filter((_, index) => results[index].status === "rejected").map(label);
  const limited = results.some((result) => result.status === "fulfilled" && result.value.limited);
  const retryable = results.some((result) => result.status === "rejected" && !result.reason?.noAlternate);
  // Never cache a Louisiana preview (rights-pending) answer publicly; partial answers are not cached at all.
  return NextResponse.json({ type: "FeatureCollection", features, coverage: unavailable.length === sources.length ? "unavailable" : "covered", sources: sources.map((source) => ({ state: label(source), url: source.url })), limited, unavailable, retryable, ...(parishes.length ? { parishes } : {}) }, { headers: { "Cache-Control": parishes.some((item) => item.preview) ? "private, no-store" : unavailable.length || limited ? "no-store" : "public, s-maxage=600, stale-while-revalidate=1800" } });
}
