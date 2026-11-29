// Comparable sales for Adams, Douglas and Denver parcels: the subject's building (or Douglas vacant land) is read live
// from the county's open records, then compared with the imported index of rule-based sales
// (county-comps-import.mjs → data/land-intelligence/comps/<county>.json.gz) using the Boulder method in comps.ts.
// A calibrated range is shown only where that county's holdout backtest passed; otherwise the comparables' middle half.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { selectComparables, type CompResult, type CompRow, type RangeCalibration } from "./comps";
import { buildingProfile, landProfile, lngLat, type CompProfile, type CountyCompId } from "./county-comps-classify";
import type { ParcelDetail } from "./parcel-detail";

export type CountyBacktest = {
  sampled: number; valued: number; insufficient: number; medianAbsError: number | null; medianSignedError: number | null; within10: number | null; heldOutCoverage: number;
  byConfidence: Record<"high" | "medium" | "low", { valued: number; medianAbsError: number | null; fitted: number; checked: number; pooledBand: boolean }>;
};
type CountyIndex = {
  county: CountyCompId; asOf: string; windowStart: string; source: string; licence: string; attribution: string; sourceUrl: string; saleRule: string;
  counts: { rows: number; withPoint: number }; backtest: CountyBacktest; calibration: RangeCalibration | null; rows: CompRow[];
};
/** Same shape as the Boulder response, plus what the panel needs to describe a rule-based source and its backtest. */
export type CountyComparables =
  | { status: "ready"; result: CompResult; source: { asOf: string; windowStart: string; sales: number; centroids: null; sourceUrl: string; account: string; label: string; attribution: string; saleRule: string; backtest: CountyBacktest; calibrated: boolean } }
  | { status: "not_loaded" | "not_supported"; reason: string };

const LIVE = {
  adams: { url: "https://services3.arcgis.com/4PNQOtAivErR7nbT/arcgis/rest/services/Property_Improvements/FeatureServer/0", key: "parcelnb", fields: "parcelnb,areaid,proptype,bltasdesc,sf,bedrooms,baths,yrblt" },
  douglas: { url: "https://services.arcgis.com/seTexOicoRXDvRsJ/arcgis/rest/services/OpenData/FeatureServer/8", key: "ACCOUNT_NO", fields: "ACCOUNT_NO,PROPERTY_TYPE_CODE,BUILT_AS,IMPROVEMENT_SF,NO_OF_BEDROOM,NO_OF_BATHROOM,BUILT_YEAR,COMPLETION_PERCENT" },
  denver: { url: "https://services1.arcgis.com/zdB7qR0BtYrg0Xpl/arcgis/rest/services/ODC_real_property_residential_characteristics/FeatureServer/50", key: "PARID", fields: "PARID,D_CLASS_CN,AREA_ABG,BED_RMS,CCYRBLT,NBHD_1_CN" },
} as const;
const DOUGLAS_LOCATION = "https://services.arcgis.com/seTexOicoRXDvRsJ/arcgis/rest/services/OpenData/FeatureServer/5";

export const countyCompId = (county: string): CountyCompId | null => ({ adams: "adams", douglas: "douglas", denver: "denver" } as Record<string, CountyCompId>)[county.trim().toLowerCase()] ?? null;

const cache = new Map<CountyCompId, CountyIndex>();
async function loadIndex(id: CountyCompId) {
  if (cache.has(id)) return cache.get(id)!;
  const index = JSON.parse(gunzipSync(await readFile(join(process.cwd(), "data", "land-intelligence", "comps", `${id}.json.gz`))).toString("utf8")) as CountyIndex;
  cache.set(id, index);
  return index;
}

async function rows(url: string, where: string, outFields: string, signal?: AbortSignal) {
  const body = new URLSearchParams({ where, outFields, returnGeometry: "false", resultRecordCount: "50", f: "json" });
  const response = await fetch(`${url}/query`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, signal: signal ?? AbortSignal.timeout(8000), cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const json = await response.json();
  if (json.error || !Array.isArray(json.features)) throw new Error("Unexpected response");
  return json.features.map((feature: { attributes: Record<string, unknown> }) => feature.attributes) as Record<string, unknown>[];
}

/** The county key for a statewide parcel: Adams and Denver parcel numbers, the Douglas account number. */
export function subjectKey(id: CountyCompId, detail: Pick<ParcelDetail, "accountNumber"> & { parcel: { id: string } }) {
  if (id === "douglas") { const account = String(detail.accountNumber ?? "").trim().toUpperCase(); return /^[A-Z]\d{5,9}$/.test(account) ? account : ""; }
  return /^\d{6,15}$/.test(detail.parcel.id) ? detail.parcel.id : "";
}

/** The subject's profile from the county's live building record (Douglas: or its vacant-land record), with neighborhood and point where published. */
export async function subjectProfile(id: CountyCompId, key: string, signal?: AbortSignal): Promise<{ profile: CompProfile; neighborhood: string; point: [number, number] | null } | { reason: string }> {
  const live = LIVE[id];
  const [buildings, location] = await Promise.all([
    rows(live.url, `${live.key}='${key}'`, live.fields, signal),
    id === "douglas" ? rows(DOUGLAS_LOCATION, `ACCOUNT_NO='${key}'`, "ACCOUNT_NO,VACANT_FLAG,TOTAL_NET_ACRES,NEIGHBORHOOD_CODE_EXT,Location", signal).then((list) => list[0] ?? null) : Promise.resolve(null),
  ]);
  let result = buildingProfile(id, buildings);
  if (!("profile" in result) && location && buildings.every((row) => String(row.PROPERTY_TYPE_CODE ?? "") === "Out Building")) {
    const land = landProfile(location);
    // A vacant lot either gets land comparables or the land rule's own explanation (e.g. small lots that are new homes).
    if ("profile" in land || String(location.VACANT_FLAG ?? "") === "Y") result = land;
  }
  if (!("profile" in result)) return result;
  const neighborhood = id === "adams" ? String(buildings[0]?.areaid ?? "").trim() : id === "denver" ? String(buildings[0]?.NBHD_1_CN ?? "").trim() : String(location?.NEIGHBORHOOD_CODE_EXT ?? "").trim();
  return { profile: result.profile, neighborhood, point: location ? lngLat(location.Location) : null };
}

export async function countyComparables(id: CountyCompId, detail: ParcelDetail, fallbackPoint?: () => Promise<[number, number] | null>, signal?: AbortSignal): Promise<CountyComparables> {
  const key = subjectKey(id, detail);
  if (!key) return { status: "not_supported", reason: "This parcel has no county account or parcel number to look up its building." };
  let index: CountyIndex;
  try { index = await loadIndex(id); } catch { return { status: "not_loaded", reason: "The county comparables index has not been built on this server (npm run land:comps:sync)." }; }
  let subject;
  try { subject = await subjectProfile(id, key, signal); } catch { return { status: "not_supported", reason: "The county building record did not respond. Try again shortly." }; }
  if ("reason" in subject) return { status: "not_supported", reason: subject.reason };
  const point = subject.point ?? (fallbackPoint ? await fallbackPoint() : null);
  const result = selectComparables({ folio: key, type: subject.profile.type, basis: subject.profile.basis, units: subject.profile.units, yearBuilt: subject.profile.yearBuilt, neighborhood: subject.neighborhood, point }, index.rows, index.asOf, index.calibration);
  return { status: "ready", result, source: { asOf: index.asOf, windowStart: index.windowStart, sales: index.rows.length, centroids: null, sourceUrl: index.sourceUrl, account: key, label: index.source, attribution: index.attribution, saleRule: index.saleRule, backtest: index.backtest, calibrated: !!index.calibration } };
}
