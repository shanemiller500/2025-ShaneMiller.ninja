import { esriParcelGeometry, type ParcelGeometry } from "@/app/land-intelligence/parcel-inspection";
import { spatialRelation } from "./spatial-match";

const PAGE_SIZE = 40;
const MAX_FEATURES = 120;
/** One GIS request may take this long (was 11 s; healthy responses measured 0.3–8.1 s, 2026-11-29). */
export const REQUEST_TIMEOUT_MS = 9000;
/** Providers that answered 429 (or a 5xx with Retry-After) are not asked again until their stated time. */
const providerCooldowns = new Map<string, { until: number; status: number }>();

// ---------------------------------------------------------------------------------------------------------------------
// Host circuit breaker. A host that timed out or refused the connection is skipped for a few minutes, so one dead
// provider (USGS NHD timed out on every query, FEMA's host reset every TLS handshake from one network, 2026-11-29)
// does not add its full timeout to every inspection. HTTP and ArcGIS errors do not trip it; a caller's own cancel
// does not either. Per server instance: a cold instance tries the host again.
export const BREAKER_MS = 3 * 60_000;
/** A connection failure trips the breaker at once; timeouts only when repeated (one heavy coastal wetland query can be slow). */
export const TIMEOUTS_TO_TRIP = 2;
const downUntil = new Map<string, number>();
const timeouts = new Map<string, number>();
/**
 * The provider a request goes to. ArcGIS Online hosts (services*.arcgis.com, tiles.arcgis.com) serve many unrelated
 * publishers, so the key there is host + organisation ID: one slow organisation (USGS karst timed out 2026-11-29) must
 * not trip or throttle FEMA, EPA, USFWS or BTS services on the same host.
 */
export const hostOf = (url: string) => {
  try {
    const parsed = new URL(url), host = parsed.host.toLowerCase();
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (/(^|\.)arcgis\.com$/.test(host)) {
      const org = parts[0] === "tiles" ? parts[1] : parts[0];
      return org ? `${host}/${org}` : host;
    }
    // Self-hosted ArcGIS servers run unrelated services side by side (USGS NHD timed out while WBD on the same host
    // answered, 2026-11-30): key them by service. A dead server still trips each service it hosts.
    const rest = parts.findIndex((part, i) => part.toLowerCase() === "rest" && parts[i + 1]?.toLowerCase() === "services");
    if (rest >= 0) {
      const tail = parts.slice(rest + 2);
      const end = tail.findIndex((part) => /Server$/i.test(part));
      const service = (end >= 0 ? tail.slice(0, end) : tail.slice(0, 1)).join("/");
      return service ? `${host}/${service.toLowerCase()}` : host;
    }
    // Socrata portals: one slow dataset (New Orleans footprints) must not skip the portal's permits or code cases.
    if (parts[0] === "resource" && parts[1]) return `${host}/${parts[1].replace(/\.json$/i, "").toLowerCase()}`;
    return host;
  } catch { return url; }
};
export class HostSkippedError extends Error {}
export function hostSkipped(url: string, now = Date.now()) {
  const until = downUntil.get(hostOf(url));
  if (until && until <= now) downUntil.delete(hostOf(url));
  return !!until && until > now;
}
/** Network-level failures and timeouts trip the breaker; returns true when it did. */
export function noteHostFailure(url: string, error: unknown, callerAborted = false, now = Date.now()) {
  if (callerAborted) return false;
  const host = hostOf(url);
  const name = (error as { name?: string })?.name ?? "";
  const cause = (error as { cause?: { code?: string; message?: string } })?.cause;
  const connection = error instanceof TypeError && /fetch failed|network|socket|ECONN|ENOTFOUND|EAI_AGAIN|certificate|TLS/i.test(`${error.message} ${cause?.code ?? ""} ${cause?.message ?? ""}`);
  if (name === "TimeoutError") {
    const count = (timeouts.get(host) ?? 0) + 1;
    timeouts.set(host, count);
    if (count < TIMEOUTS_TO_TRIP) return false;
  } else if (!connection) return false;
  timeouts.delete(host);
  if (downUntil.size >= 50) downUntil.delete(downUntil.keys().next().value!);
  downUntil.set(host, now + BREAKER_MS);
  return true;
}
/** A host that answered is healthy again: its timeout count starts over. */
export const noteHostSuccess = (url: string) => { timeouts.delete(hostOf(url)); };
export const resetHostBreaker = () => { downUntil.clear(); timeouts.clear(); };
// Concurrency: at most PER_HOST requests to one provider and GLOBAL overall. Louisiana parcels run ~45 groups across
// ~15 hosts; a single global limit of 5 made fast providers wait behind slow ones (measured 2026-11-29).
export const PER_HOST = 4, GLOBAL = 12;
let active = 0;
const activeByHost = new Map<string, number>();
type Waiter = { host: string; resolve: () => void; reject: (error: Error) => void; signal?: AbortSignal; abort: () => void };
const queue: Waiter[] = [];
const hasRoom = (host: string) => active < GLOBAL && (activeByHost.get(host) ?? 0) < PER_HOST;
const take = (host: string) => { active++; activeByHost.set(host, (activeByHost.get(host) ?? 0) + 1); };
function release(host: string) {
  active--;
  const left = (activeByHost.get(host) ?? 1) - 1;
  if (left > 0) activeByHost.set(host, left); else activeByHost.delete(host);
  // Start every waiting request (first come, first served) whose host now has room.
  for (let i = 0; i < queue.length && active < GLOBAL;) {
    const next = queue[i];
    if (!hasRoom(next.host)) { i++; continue; }
    queue.splice(i, 1);
    next.signal?.removeEventListener("abort", next.abort);
    take(next.host);
    next.resolve();
  }
}

async function limited<T>(run: () => Promise<T>, signal?: AbortSignal, url = ""): Promise<T> {
  if (signal?.aborted) throw new Error("Request aborted");
  const host = hostOf(url);
  if (hasRoom(host)) take(host);
  else await new Promise<void>((resolve, reject) => {
    const item: Waiter = { host, resolve, reject, signal, abort: () => {
      const index = queue.indexOf(item);
      if (index >= 0) queue.splice(index, 1);
      reject(new Error("Request aborted"));
    } };
    queue.push(item);
    signal?.addEventListener("abort", item.abort, { once: true });
  });
  try { return await run(); }
  finally { release(host); }
}

/**
 * `extra` adds query parameters (e.g. maxAllowableOffset to generalize very large polygons such as districts).
 * `paged: false` sends one request without resultOffset, for very large hosted views that cannot page (USA Structures
 * hangs ~55 s, then errors, on any offset); the server's transfer-limit flag still marks a truncated answer as capped.
 */
export async function arcgisFeatures(url: string, geometry: ParcelGeometry, outFields: string, nearbyMeters = 0, signal?: AbortSignal, extra: Record<string, string> = {}, { paged = true, nearShapes = false }: { paged?: boolean; nearShapes?: boolean } = {}) {
  const body = new URLSearchParams({
    where: "1=1", geometry: JSON.stringify(esriParcelGeometry(geometry)), geometryType: "esriGeometryPolygon",
    inSR: "4326", outSR: "4326", spatialRel: "esriSpatialRelIntersects", outFields,
    returnGeometry: "true", f: "geojson", ...(paged ? { resultRecordCount: String(PAGE_SIZE) } : {}), ...extra,
  });
  if (nearbyMeters) { body.set("distance", String(nearbyMeters)); body.set("units", "esriSRUnit_Meter"); }
  const features: GeoJSON.Feature[] = [];
  const seen = new Set<string>();
  let rejected = 0;
  if (hostSkipped(url)) throw new HostSkippedError(`${hostOf(url)} did not respond to a recent request, so it is skipped for a few minutes`);
  for (let offset = 0; offset < MAX_FEATURES; offset += PAGE_SIZE) {
    if (paged) body.set("resultOffset", String(offset));
    const page = await limited(async () => {
      if (hostSkipped(url)) throw new HostSkippedError(`${hostOf(url)} did not respond to a recent request, so it is skipped for a few minutes`);
      const cooldown = providerCooldowns.get(url);
      if (cooldown && cooldown.until > Date.now()) throw Object.assign(new Error("The provider asked clients to wait before retrying."), { httpStatus: cooldown.status, retryAfter: new Date(cooldown.until).toISOString() });
      const requestSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]) : AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const useGet = new URL(url).hostname === "hazards.fema.gov" && body.toString().length < 7500;
      let response: Response, raw: string;
      try {
        // FEMA's public ArcGIS endpoint supports bounded GET queries; its POST connection currently resets.
        response = await fetch(useGet ? `${url}/query?${body}` : `${url}/query`, useGet ? { cache: "no-store", signal: requestSignal } : { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, cache: "no-store", signal: requestSignal });
        // The same public ArcGIS query via GET only when the provider rejects POST's method/media type.
        // Access restrictions and rate limits never trigger an alternate request.
        if (!useGet && [405, 415].includes(response.status) && body.toString().length < 7500) response = await fetch(`${url}/query?${body}`, { cache: "no-store", signal: requestSignal });
      } catch (error) { noteHostFailure(url, error, !!signal?.aborted); throw error; }
      // The host answered (even with an error status): connection-level health is fine.
      noteHostSuccess(url);
      const retryAfter = response.headers?.get("retry-after");
      if (response.status === 429 || retryAfter && response.status >= 500) {
        const until = retryAfter && /^\d+$/.test(retryAfter) ? Date.now() + Number(retryAfter) * 1000 : retryAfter ? Date.parse(retryAfter) : Date.now() + 60000;
        if (Number.isFinite(until) && until > Date.now()) providerCooldowns.set(url, { until, status: response.status });
      }
      if (!response.ok) throw Object.assign(new Error(`Source returned HTTP ${response.status}`), { httpStatus: response.status, retryAfter: providerCooldowns.has(url) ? new Date(providerCooldowns.get(url)!.until).toISOString() : undefined });
      // A body that stalls past the timeout still counts against the host.
      try { raw = await response.text(); } catch (error) { noteHostFailure(url, error, !!signal?.aborted); throw error; }
      if (raw.length > 5_000_000) throw new Error("GIS response too large");
      const json = JSON.parse(raw);
      if (json.error) throw Object.assign(new Error(`ArcGIS ${json.error.code ?? "error"}: ${String(json.error.message || "Query failed").slice(0, 180)}`), { httpStatus: Number(json.error.code) || undefined });
      if (json.type !== "FeatureCollection" || !Array.isArray(json.features)) throw new Error("The source returned an unexpected GIS response.");
      return json as { features: GeoJSON.Feature[]; exceededTransferLimit?: boolean; properties?: { exceededTransferLimit?: boolean } };
    }, signal, url);
    let added = 0;
    for (const feature of page.features) {
      const identity = String(feature.id ?? feature.properties?.OBJECTID ?? feature.properties?.objectid ?? JSON.stringify(feature.geometry));
      if (seen.has(identity)) continue;
      seen.add(identity);
      added++;
      if (!feature.geometry || !spatialRelation(feature.geometry, geometry, nearbyMeters, nearShapes)) { rejected++; continue; }
      features.push(feature);
    }
    const exceeded = !!(page.exceededTransferLimit || page.properties?.exceededTransferLimit);
    if (!paged) return { features, capped: exceeded, rejected };
    if (page.features.length < PAGE_SIZE && !exceeded)
      return { features, capped: false, rejected };
    if (!added) return { features, capped: true, rejected };
  }
  return { features, capped: true, rejected };
}
