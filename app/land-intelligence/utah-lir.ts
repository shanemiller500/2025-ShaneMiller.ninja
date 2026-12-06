// Utah county Land Information Records (LIR): UGRC's per-county "Parcels_<County>_LIR" layers carry each county
// assessor's tax-roll attributes (market and land value, acres, property class, tax district, building facts).
// Licence: CC BY 4.0 on the UGRC items (checked 2026-12-05, TEXAS_UTAH_SOURCE_INVENTORY.md §F). These layers have no
// owner-name or mailing-address fields, so nothing personal can be requested from them.
// Server and client safe: no Node imports.

export const UTAH_LIR = (county: string) => `https://services1.arcgis.com/99lidPhWCzftIe9K/arcgis/rest/services/Parcels_${county}_LIR/FeatureServer/0`;
/** The statewide layer's County values (no spaces), each with its own LIR layer. */
export const UTAH_LIR_COUNTIES = new Set(["Beaver", "BoxElder", "Cache", "Carbon", "Daggett", "Davis", "Duchesne", "Emery", "Garfield", "Grand", "Iron", "Juab", "Kane", "Millard", "Morgan", "Piute", "Rich", "SaltLake", "SanJuan", "Sanpete", "Sevier", "Summit", "Tooele", "Uintah", "Utah", "Wasatch", "Washington", "Wayne", "Weber"]);
export const UTAH_LIR_ATTRIBUTION = "Contains Utah county Land Information Records from the Utah Geospatial Resource Center (UGRC), licensed CC BY 4.0. Provided as is; see https://gis.utah.gov/documentation/policy/license/.";
export const UTAH_LIR_FIELDS = "PARCEL_ID,SERIAL_NUM,COUNTY_NAME,CURRENT_ASOF,TAXEXEMPT_TYPE,TAX_DISTRICT,TOTAL_MKT_VALUE,LAND_MKT_VALUE,PARCEL_ACRES,PROP_CLASS,PROP_TYPE,PRIMARY_RES,HOUSE_CNT,SUBDIV_NAME,BLDG_SQFT,BLDG_SQFT_INFO,FLOORS_CNT,BUILT_YR,EFFBUILT_YR,CONST_MATERIAL";

/**
 * Share of each county's LIR records with a market value, a year built and a tax district, measured over every record
 * with ArcGIS statistics queries on 2026-12-05 (UTAH_UDOT_COMPREHENSIVE_AUDIT.md §3). Feeds the coverage panel.
 */
export const UTAH_LIR_FILL: Record<string, { value: number; yearBuilt: number; taxDistrict: number }> = Object.fromEntries(Object.entries({
  Beaver: [0.94, 0.51, 0.96], BoxElder: [0.95, 0.35, 0.00], Cache: [0.92, 0.76, 0.98], Carbon: [0.43, 0.28, 0.59], Daggett: [0.92, 0.61, 0.96], Davis: [0.53, 0.85, 0.00], Duchesne: [0.97, 0.53, 0.99], Emery: [0.80, 0.51, 0.98], Garfield: [0.60, 0.24, 0.62], Grand: [0.96, 0.70, 0.99], Iron: [0.88, 0.48, 0.95], Juab: [0.65, 0.00, 0.65], Kane: [0.94, 0.52, 0.95], Millard: [0.95, 0.58, 1.00], Morgan: [0.92, 0.74, 0.98], Piute: [0.95, 0.63, 0.99], Rich: [0.91, 0.51, 0.97], SaltLake: [0.99, 0.88, 0.99], SanJuan: [0.82, 0.28, 0.83], Sanpete: [0.26, 0.14, 0.26], Sevier: [0.99, 0.70, 0.99], Summit: [0.90, 0.56, 0.90], Tooele: [0.96, 0.78, 0.96], Uintah: [0.90, 0.50, 0.90], Utah: [0.79, 0.70, 0.91], Wasatch: [0.87, 0.53, 0.93], Washington: [0.90, 0.73, 0.90], Wayne: [0.97, 0.75, 0.98], Weber: [0.92, 0.60, 0.98],
}).map(([county, [value, yearBuilt, taxDistrict]]) => [county, { value, yearBuilt, taxDistrict }]));
export const UTAH_LIR_MEASURED = "2026-12-05";

/** "Salt Lake", "salt lake county" or "SaltLake" → "SaltLake"; null when the county has no LIR layer. */
export function utahLirCounty(name: string): string | null {
  const key = name.replace(/\s+county$/i, "").replace(/[\s.]+/g, "").toLowerCase();
  return Array.from(UTAH_LIR_COUNTIES).find((county) => county.toLowerCase() === key) ?? null;
}

/** Parcel IDs are digits, letters and a few separators; anything else is refused before it reaches a where clause. */
export const UTAH_PARCEL_ID = /^[A-Za-z0-9:.\- ]{1,40}$/;

export type UtahLirRecord = Record<string, unknown>;
type Fetcher = typeof fetch;

/** One parcel's LIR record by county and parcel ID. Null when the county has no layer or the record is absent; throws when the service fails. */
export async function utahLirRecord(county: string, parcelId: string, fetcher: Fetcher = fetch, signal?: AbortSignal): Promise<UtahLirRecord | null> {
  const layer = utahLirCounty(county);
  const id = parcelId.trim();
  if (!layer || !UTAH_PARCEL_ID.test(id)) return null;
  const body = new URLSearchParams({ where: `PARCEL_ID='${id}'`, outFields: UTAH_LIR_FIELDS, returnGeometry: "false", resultRecordCount: "5", f: "json" });
  const timeout = AbortSignal.timeout(8000);
  const response = await fetcher(`${UTAH_LIR(layer)}/query`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, signal: signal ? AbortSignal.any([signal, timeout]) : timeout, cache: "no-store" });
  if (!response.ok) throw new Error(`UGRC LIR returned HTTP ${response.status}`);
  const json = await response.json() as { error?: { message?: string }; features?: { attributes?: UtahLirRecord }[] };
  if (json.error) throw new Error(json.error.message || "UGRC LIR rejected the request");
  // Several rows can share one ID (condominium stacks): the row carrying a value is preferred.
  const rows = (json.features ?? []).map((feature) => feature.attributes).filter((row): row is UtahLirRecord => !!row && typeof row === "object");
  return rows.find((row) => Number(row.TOTAL_MKT_VALUE) > 0) ?? rows[0] ?? null;
}
