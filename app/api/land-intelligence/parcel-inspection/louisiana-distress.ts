// Louisiana distressed-property queries (Phase L3): live, bounded to a map view, a parcel or a study area. Uses the
// shared host breaker and request timeout; rights come from LA_SOURCES (pending sources are not queried outside local
// preview). Only the non-personal columns listed in louisiana-distress.ts are requested.
import { parcelBounds, type InspectionGroup, type ParcelFinding, type ParcelGeometry } from "@/app/land-intelligence/parcel-inspection";
import { LA_DISTRESS_CATEGORIES, LA_DISTRESS_NOT_AN_OFFER, LA_DISTRESS_SOURCES, polygonLabelPoint, type LaDistressCategory, type LaDistressRecord, type LaDistressSource } from "@/app/land-intelligence/louisiana-distress";
import { LA_SOURCES, laSourcePreview, laSourceUsable } from "@/app/land-intelligence/louisiana-sources";
import { HostSkippedError, hostSkipped, noteHostFailure, noteHostSuccess, REQUEST_TIMEOUT_MS } from "./arcgis-query";
import { spatialRelation } from "./spatial-match";

export type Box = [number, number, number, number];
export type DistressSourceStatus = { id: string; label: string; authority: string; categories: LaDistressCategory[]; status: "ok" | "limited" | "not_queried" | "error"; count: number; preview: boolean; note: string; sourceUrl: string; updated: string };

const overlaps = (a: readonly number[], b: readonly number[]) => a[2] >= b[0] && a[0] <= b[2] && a[3] >= b[1] && a[1] <= b[3];
const boxWkt = ([w, s, e, n]: Box) => `POLYGON((${w} ${s}, ${e} ${s}, ${e} ${n}, ${w} ${n}, ${w} ${s}))`;
/** Grow a box by a distance in metres. */
export function growBox([w, s, e, n]: Box, meters: number): Box {
  const dy = meters / 111_320, dx = meters / (111_320 * Math.max(0.2, Math.cos(((s + n) / 2) * Math.PI / 180)));
  return [w - dx, s - dy, e + dx, n + dy];
}

async function getJson(url: string, signal?: AbortSignal, breaker = true): Promise<unknown> {
  if (breaker && hostSkipped(url)) throw new HostSkippedError(`${new URL(url).host} did not respond to a recent request, so it is skipped for a few minutes`);
  let raw: string, ok: boolean;
  try {
    const response = await fetch(url, { cache: "no-store", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]) : AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    ok = response.ok; raw = await response.text();
  } catch (error) { if (breaker) noteHostFailure(url, error, !!signal?.aborted); throw error; }
  if (breaker) noteHostSuccess(url);
  if (!ok || raw.length > 6_000_000) throw new Error("Distress source query failed");
  return JSON.parse(raw);
}

const asGeometry = (value: unknown): GeoJSON.Geometry | null => value && typeof value === "object" && "type" in (value as object) && "coordinates" in (value as object) ? value as GeoJSON.Geometry : null;

/** One source's records in a box (at most `limit`; `capped` when more exist). */
/** `breaker: false` (map views) neither trips nor obeys the inspection host breaker: heavy map queries must not make parcel inspections skip a host. */
export async function queryDistressSource(source: LaDistressSource, box: Box, signal?: AbortSignal, limit = 1000, breaker = true): Promise<{ records: LaDistressRecord[]; capped: boolean }> {
  const verifiedAt = new Date().toISOString();
  let rows: { props: Record<string, unknown>; geometry: GeoJSON.Geometry | null }[];
  if (source.kind === "socrata") {
    const where = `intersects(${source.geometryField}, '${boxWkt(box)}')${source.where ? ` AND (${source.where})` : ""}`;
    const url = `https://${source.domain}/resource/${source.dataset}.json?${new URLSearchParams({ $select: source.fields, $where: where, $limit: String(limit + 1) })}`;
    const json = await getJson(url, signal, breaker);
    if (!Array.isArray(json)) throw new Error("Unexpected open data response");
    rows = (json as Record<string, unknown>[]).map((r) => ({ props: r, geometry: asGeometry(r[source.geometryField!]) }));
  } else {
    const params = new URLSearchParams({ where: source.where ?? "1=1", geometry: box.join(","), geometryType: "esriGeometryEnvelope", inSR: "4326", outSR: "4326", spatialRel: "esriSpatialRelIntersects",
      outFields: source.fields, returnGeometry: "true", resultRecordCount: String(limit + 1), f: "geojson", ...(source.geometry === "polygon" ? { maxAllowableOffset: "0.000005" } : {}) });
    const json = await getJson(`${source.url}/query?${params}`, signal, breaker) as { type?: string; features?: GeoJSON.Feature[]; error?: unknown };
    if (json.error || json.type !== "FeatureCollection" || !Array.isArray(json.features)) throw new Error("Unexpected GIS response");
    rows = json.features.map((f) => ({ props: (f.properties ?? {}) as Record<string, unknown>, geometry: f.geometry ?? null }));
  }
  const seen = new Set<string>();
  const records: LaDistressRecord[] = [];
  for (const { props, geometry } of rows.slice(0, limit)) {
    if (!geometry) continue;
    const polygon = geometry.type === "Polygon" || geometry.type === "MultiPolygon" ? geometry : null;
    const location = geometry.type === "Point" ? geometry.coordinates.slice(0, 2) as [number, number] : polygon ? polygonLabelPoint(polygon) : null;
    if (!location || !location.every(Number.isFinite)) continue;
    const base = source.normalize(props, location, verifiedAt);
    if (!base || seen.has(base.id)) continue;
    seen.add(base.id);
    records.push({ ...base, sourceId: source.id, authority: source.authority, sourceUrl: source.sourceUrl, parish: source.parish, location, verifiedAt, sourceUpdated: source.updated, ...(polygon ? { geometry: polygon } : {}) });
  }
  return { records, capped: rows.length > limit };
}

function statusFor(source: LaDistressSource, status: DistressSourceStatus["status"], count: number, note: string): DistressSourceStatus {
  return { id: source.id, label: source.label, authority: source.authority, categories: source.categories, status, count, preview: laSourcePreview(source.rights), note, sourceUrl: source.sourceUrl, updated: source.updated };
}
const why = (error: unknown, signal?: AbortSignal) => error instanceof HostSkippedError ? `Skipped: ${error.message}.` : signal?.aborted ? "Did not answer in time."
  : `Did not respond${process.env.NODE_ENV !== "production" && error instanceof Error ? ` (${error.message})` : ""}.`;

/** Every source overlapping the box for the requested categories, queried in parallel. */
export async function laDistressInBox(box: Box, categories: LaDistressCategory[], signal?: AbortSignal, limit = 1000, breaker = true) {
  const sources = LA_DISTRESS_SOURCES.filter((s) => overlaps(s.bbox, box) && s.categories.some((c) => categories.includes(c)));
  const settled = await Promise.all(sources.map(async (source): Promise<{ status: DistressSourceStatus; records: LaDistressRecord[] }> => {
    if (!laSourceUsable(source.rights)) return { status: statusFor(source, "not_queried", 0, `Not queried: reuse rights are pending. ${LA_SOURCES[source.rights].basis}`), records: [] };
    try {
      const { records, capped } = await queryDistressSource(source, box, signal, limit, breaker);
      return { status: statusFor(source, capped ? "limited" : "ok", records.length, capped ? `Showing the first ${limit.toLocaleString("en-US")}; zoom in for every record.` : ""), records };
    } catch (error) { return { status: statusFor(source, "error", 0, why(error, signal)), records: [] }; }
  }));
  return { sources: settled.map((s) => s.status), records: settled.flatMap((s) => s.records) };
}

/** Distress records on or near a parcel or study area, as an inspection group (each finding carries the record). */
export async function laDistressGroup(geometry: ParcelGeometry, signal?: AbortSignal, nearbyMeters = 100): Promise<InspectionGroup> {
  const base = { id: "la-distress", label: "Distressed-property records", source: "Parish and city open data", sourceUrl: "https://data.brla.gov/d/shrr-fsqq" };
  const box = growBox(parcelBounds(geometry), nearbyMeters);
  const result = await laDistressInBox(box, Object.keys(LA_DISTRESS_CATEGORIES) as LaDistressCategory[], signal, 300);
  const findings = result.records.flatMap((record): ParcelFinding[] => {
    const relation = spatialRelation(record.geometry ?? { type: "Point", coordinates: record.location }, geometry, nearbyMeters, true);
    if (!relation) return [];
    const { geometry: shape, ...rest } = record;
    return [{ id: `la-distress:${record.id}`, name: `${LA_DISTRESS_CATEGORIES[record.category].one}: ${record.classification}`,
      detail: [record.status, record.address, record.caseId && `${record.idLabel} ${record.caseId}`, record.temporal === "historical" ? "historical record" : record.temporal === "unknown" ? "current status unknown" : ""].filter(Boolean).join(" · "),
      relationship: relation.relationship, distanceMeters: relation.distanceMeters, sourceId: "la-distress", sourceRecordId: record.caseId || record.id, recordUrl: record.recordUrl || record.sourceUrl,
      recordDate: record.dates[0]?.value ?? "", geometry: shape ?? { type: "Point", coordinates: record.location }, verification: "official_map", informational: record.temporal !== "current", distress: rest }];
  }).sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0));
  const statuses = result.sources;
  const queried = statuses.filter((s) => s.status !== "not_queried"), errors = statuses.filter((s) => s.status === "error");
  const sourceText = statuses.map((s) => `${s.label}: ${s.status === "not_queried" ? "not queried (rights pending)" : s.status === "error" ? `no answer (${s.note})` : `${s.count} in the search area${s.preview ? " (local preview only)" : ""}`}`).join("; ");
  const note = `${statuses.length ? `${sourceText}. ` : "No distressed-property source with mapped records covers this area. "}Tax sales and sheriff's (foreclosure) sales are not published as open map data in Louisiana; the distressed-property section links to the official portals. ${LA_DISTRESS_NOT_AN_OFFER}`;
  if (!statuses.length) return { ...base, status: "outside_coverage", note, findings: [] };
  if (!queried.length) return { ...base, status: "not_queried", note: `Not queried: reuse rights are pending. ${note}`, findings: [] };
  if (errors.length === queried.length) return { ...base, status: "source_error", note, findings: [] };
  return { ...base, status: errors.length || queried.some((s) => s.status === "limited") ? "partial" : findings.length ? "found" : "no_features", note, findings, recordLimit: 300 };
}
