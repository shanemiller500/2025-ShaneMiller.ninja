// Building and land profiles for comparable sales in Adams, Douglas and Denver, from each county's open building
// records. Pure and import-free, so the importer (county-comps-import.mjs, run by Node with type stripping) and the
// live route (county-comps.ts) classify a property identically.

export type CountyCompId = "adams" | "douglas" | "denver";
export type CompProfile = { type: string; basis: "building" | "land"; units: number; yearBuilt: number | null; bedrooms: number | null };
export type ProfileResult = { profile: CompProfile } | { reason: string };

const num = (value: unknown) => { const n = Number(value); return Number.isFinite(n) ? n : null; };
const year = (value: unknown) => { const n = num(value); return n != null && n >= 1800 && n <= 2100 ? Math.round(n) : null; };
const text = (value: unknown) => value == null ? "" : String(value).trim();

/** County property types compared with each other. Out buildings (barns, sheds, garages) are ignored. */
export function buildingType(id: CountyCompId, row: Record<string, unknown>): string | "outbuilding" | null {
  if (id === "denver") {
    const cls = text(row.D_CLASS_CN).toUpperCase();
    if (cls.startsWith("SFR")) return "Single-family";
    if (cls.includes("ROWHOUSE")) return "Townhouse";
    if (cls.includes("CONDOMINIUM") && cls.startsWith("RESIDENTIAL")) return "Condo";
    return null;
  }
  const type = text(id === "adams" ? row.proptype : row.PROPERTY_TYPE_CODE);
  if (type === "Out Building") return "outbuilding";
  return ({ Residential: "Single-family", Townhouse: "Townhouse", Condo: "Condo" } as Record<string, string>)[type] ?? null;
}

const AREA: Record<CountyCompId, string> = { adams: "sf", douglas: "IMPROVEMENT_SF", denver: "AREA_ABG" };
const BUILT: Record<CountyCompId, string> = { adams: "yrblt", douglas: "BUILT_YEAR", denver: "CCYRBLT" };
const BEDS: Record<CountyCompId, string> = { adams: "bedrooms", douglas: "NO_OF_BEDROOM", denver: "BED_RMS" };

/**
 * One property's building profile from its county building rows (Adams parcel, Douglas account, Denver schedule
 * number). Only a single residential building is compared: several buildings, a commercial or multi-unit building, an
 * unfinished house (Douglas completion below 100%) or no above-grade area cannot be matched like for like.
 */
export function buildingProfile(id: CountyCompId, rows: Record<string, unknown>[]): ProfileResult {
  const buildings = rows.filter((row) => buildingType(id, row) !== "outbuilding");
  if (!buildings.length) return { reason: "The county lists no main building for this property." };
  if (buildings.length > 1) return { reason: `The county lists ${buildings.length} main buildings for this property; comparable sales are calculated for single-building properties.` };
  const [row] = buildings, type = buildingType(id, row);
  if (!type || type === "outbuilding") return { reason: "Comparable sales cover single-family homes, townhouses and condos; this building is a different type." };
  if (id === "douglas" && num(row.COMPLETION_PERCENT) != null && num(row.COMPLETION_PERCENT)! < 100) return { reason: "The county lists this building as not yet complete." };
  const units = num(row[AREA[id]]);
  if (!(units != null && units >= 300 && units <= 20000)) return { reason: "The county record has no usable above-grade living area." };
  return { profile: { type, basis: "building", units: Math.round(units), yearBuilt: year(row[BUILT[id]]), bedrooms: num(row[BEDS[id]]) } };
}

/**
 * Douglas vacant land: the county's vacant flag with net acres, compared per land square foot. Lots under half an acre
 * are excluded: in Douglas they are almost all new homes sold before the county records the house (checked 2026-11-29:
 * 419 of 434 such "vacant" sales were in the last 18 months, median $778,000), so their prices are not land prices.
 */
export const MIN_LAND_ACRES = 0.5;
export function landProfile(row: Record<string, unknown>): ProfileResult {
  const acres = num(row.TOTAL_NET_ACRES);
  if (text(row.VACANT_FLAG) !== "Y") return { reason: "Not vacant land." };
  if (acres != null && acres > 0 && acres < MIN_LAND_ACRES) return { reason: "Vacant lots under half an acre are not valued: in Douglas County most are new homes the county has not yet recorded, so nearby lot prices are house prices." };
  if (!(acres != null && acres > 0.02 && acres < 5000)) return { reason: "The county record has no usable land area." };
  return { profile: { type: "Vacant land", basis: "land", units: Math.round(acres * 43560), yearBuilt: null, bedrooms: null } };
}

/** "0003110010000" and 3110010000 are the same Denver schedule number. */
export const denverKey = (value: unknown) => { const n = Number(text(value)); return Number.isFinite(n) && n > 0 ? String(n) : ""; };

/** "-104.7642,39.4881" (Douglas Location fields) to a point inside Colorado, else null. */
export function lngLat(value: unknown): [number, number] | null {
  const [lng, lat] = text(value).split(",").map(Number);
  return Number.isFinite(lng) && Number.isFinite(lat) && lng > -109.2 && lng < -101.9 && lat > 36.9 && lat < 41.1 ? [Math.round(lng * 1e6) / 1e6, Math.round(lat * 1e6) / 1e6] : null;
}
