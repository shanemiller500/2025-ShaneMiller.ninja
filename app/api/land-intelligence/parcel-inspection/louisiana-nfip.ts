// Flood insurance claims for the parcel's census tract (OpenFEMA NFIP Redacted Claims, aggregated by nfip-import.mjs).
// FEMA redacts claims to the tract, so this is area history: it is never attributed to the selected property.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { parcelBounds, type InspectionGroup, type ParcelGeometry } from "@/app/land-intelligence/parcel-inspection";
import { geographyAt } from "@/app/land-intelligence/market-data";
import { LA_SOURCES } from "@/app/land-intelligence/louisiana-sources";

type Snapshot = { builtAt: string; asOf: string; claimsKept: number; tracts: Record<string, [number, number, number, number, number, number, number]> };
let cache: Promise<Snapshot | null> | null = null;
export const loadNfipTracts = (dir = join(process.cwd(), "data/land-intelligence/la")) =>
  cache ??= readFile(join(dir, "nfip-tracts.json.gz")).then((buf) => JSON.parse(gunzipSync(buf).toString("utf8")) as Snapshot).catch(() => null);

const ID = "nfip-tract-claims", LABEL = "Flood insurance claims in this census tract";
const SOURCE_URL = "https://www.fema.gov/openfema-data-page/fima-nfip-redacted-claims-v2";

export function nfipFinding(tract: string, row: Snapshot["tracts"][string] | undefined, point: [number, number]) {
  if (!row) return null;
  const [claims, paid, first, last, recent, peakYear, peakClaims] = row;
  return {
    id: `${ID}:${tract}`, name: `${claims.toLocaleString("en-US")} NFIP claim${claims === 1 ? "" : "s"} in tract ${tract}, ${first}–${last}`,
    detail: [`$${paid.toLocaleString("en-US")} paid in total`, `${recent.toLocaleString("en-US")} since 2016`, `most in ${peakYear} (${peakClaims.toLocaleString("en-US")})`, "tract total; not this property"].join(" · "),
    relationship: "intersects" as const, distanceMeters: null, sourceId: ID, sourceRecordId: tract, recordUrl: SOURCE_URL, recordDate: "",
    geometry: { type: "Point", coordinates: point } as GeoJSON.Point, verification: "official_map" as const, informational: true,
  };
}

/** The parcel's 2010-vintage census tract: FEMA codes older claims to 2010 tracts, a quarter of Louisiana's claims. */
export async function tract2010At(lng: number, lat: number, signal?: AbortSignal): Promise<string> {
  const url = `https://geocoding.geo.census.gov/geocoder/geographies/coordinates?${new URLSearchParams({ x: lng.toFixed(6), y: lat.toFixed(6), benchmark: "Public_AR_Current", vintage: "Census2010_Current", layers: "Census Tracts", format: "json" })}`;
  try {
    const response = await fetch(url, { cache: "no-store", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000) });
    const json = await response.json();
    const geoid = String(json?.result?.geographies?.["Census Tracts"]?.[0]?.GEOID ?? "");
    return /^\d{11}$/.test(geoid) ? geoid : "";
  } catch { return ""; }
}

export async function nfipTractGroup(geometry: ParcelGeometry, signal?: AbortSignal, load = loadNfipTracts, locate = geographyAt, locate2010 = tract2010At): Promise<InspectionGroup> {
  const src = LA_SOURCES["openfema-nfip"];
  const base = { id: ID, label: LABEL, source: src.publisher, sourceUrl: SOURCE_URL };
  const note = `FEMA redacts National Flood Insurance Program claims to the census tract, so these are totals for the whole tract, not claims on this property. Uninsured losses are absent. ${src.attribution}`;
  const snapshot = await load();
  if (!snapshot) return { ...base, status: "unavailable", note: `The tract claims snapshot is not loaded on this server (npm run land:la:nfip). ${note}`, findings: [] };
  const [w, s, e, n] = parcelBounds(geometry), point: [number, number] = [(w + e) / 2, (s + n) / 2];
  const [geography, tract2010] = await Promise.all([locate(point[0], point[1]).catch(() => null), locate2010(point[0], point[1], signal)]);
  const tract = geography?.tract?.fips ?? "";
  if (!tract && !tract2010) return { ...base, status: "source_error", note: `The Census geocoder did not return a tract for this parcel. ${note}`, findings: [] };
  // Claims are coded to the tract vintage of their time; both vintages are reported separately, never apportioned.
  const findings = [
    tract ? nfipFinding(tract, snapshot.tracts[tract], point) : null,
    tract2010 && tract2010 !== tract ? nfipFinding(tract2010, snapshot.tracts[tract2010], point) : null,
  ].filter((item): item is NonNullable<typeof item> => !!item).map((item) => item.sourceRecordId === tract2010 && tract2010 !== tract ? { ...item, name: `${item.name} (2010 tract boundary)` } : item);
  const vintage = tract2010 && tract2010 !== tract ? ` FEMA codes older claims to 2010 tracts; this parcel was in 2010 tract ${tract2010} and is in 2020 tract ${tract || "unknown"}, reported separately and not added together.` : "";
  return { ...base, status: findings.length ? "found" : "no_features", note: `${findings.length ? "" : `No claims are recorded for tract ${tract || tract2010}. `}${note}${vintage} FEMA data as of ${snapshot.asOf}.`, findings };
}
