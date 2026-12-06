// Which state and county (parish) a site-report point falls in: U.S. Census TIGERweb (public domain), cached, behind the
// shared host breaker. A failed lookup falls back to the parish bounding boxes only when exactly one box holds the point.
import { LA_PARISHES } from "@/app/land-intelligence/louisiana-parishes";
import { HostSkippedError, hostSkipped, noteHostFailure, noteHostSuccess } from "./arcgis-query";

export type SiteLocation = { state: string; stateFips: string; county: { fips: string; name: string } | null; method: "census" | "parish_box" | "unknown" };
const TIGER = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/1/query";
const cache = new Map<string, SiteLocation>();
const STATES: Record<string, string> = { "22": "Louisiana", "08": "Colorado", "49": "Utah" };

export function parishByBox([lng, lat]: [number, number]) {
  const hits = LA_PARISHES.filter((p) => lng >= p.bbox[0] && lng <= p.bbox[2] && lat >= p.bbox[1] && lat <= p.bbox[3]);
  return hits.length === 1 ? hits[0] : null;
}
export const inLouisianaBox = ([lng, lat]: [number, number]) => LA_PARISHES.some((p) => lng >= p.bbox[0] && lng <= p.bbox[2] && lat >= p.bbox[1] && lat <= p.bbox[3]);

export async function locateSite(point: [number, number], signal?: AbortSignal): Promise<SiteLocation> {
  const key = point.map((v) => v.toFixed(4)).join(",");
  const cached = cache.get(key);
  if (cached) return cached;
  const fallback = (): SiteLocation => { const parish = parishByBox(point); return parish ? { state: "Louisiana", stateFips: "22", county: { fips: parish.fips, name: parish.name }, method: "parish_box" } : { state: inLouisianaBox(point) ? "Louisiana" : "", stateFips: inLouisianaBox(point) ? "22" : "", county: null, method: "unknown" }; };
  const url = `${TIGER}?${new URLSearchParams({ geometry: `${point[0]},${point[1]}`, geometryType: "esriGeometryPoint", inSR: "4326", spatialRel: "esriSpatialRelIntersects", outFields: "GEOID,STATE,BASENAME,NAME", returnGeometry: "false", f: "json" })}`;
  try {
    if (hostSkipped(url)) throw new HostSkippedError("TIGERweb skipped");
    let json: { features?: { attributes?: Record<string, string> }[] };
    try { const response = await fetch(url, { cache: "no-store", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(5000)]) : AbortSignal.timeout(5000) }); json = await response.json(); }
    catch (error) { noteHostFailure(url, error, !!signal?.aborted); throw error; }
    noteHostSuccess(url);
    const a = json.features?.[0]?.attributes;
    const located: SiteLocation = a ? { state: STATES[a.STATE] ?? a.STATE, stateFips: a.STATE, county: { fips: a.GEOID, name: a.BASENAME || a.NAME }, method: "census" } : { state: "", stateFips: "", county: null, method: "census" };
    if (cache.size >= 500) cache.delete(cache.keys().next().value!);
    cache.set(key, located);
    return located;
  } catch { return fallback(); }
}
