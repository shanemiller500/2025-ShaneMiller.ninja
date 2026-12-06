import { elPasoLandCodes } from "./elpaso-property";
import { assessorCodeCategory, parcelCategory, type ParcelCategory } from "./parcel-sources";
import { UTAH_LIR, UTAH_LIR_COUNTIES } from "./utah-lir";

/**
 * Fills the map color for parcels the statewide layer leaves unclassified (Boulder and El Paso publish no land use
 * there). Only the class is filled in; no owner or mailing fields are requested.
 *
 * - Boulder County: account type from the County's "Parcels (with address and ownership information)" service,
 *   catalog item 90e3547382df4d498b779672d2685b0b, licensed CC BY 4.0. Only ParcelNo and AcctType are read.
 * - El Paso County: assessor land-use code from the local snapshot. Restricted data, so only while
 *   LAND_ELPASO_DATA_APPROVED is set (elPasoLandCodes returns nothing otherwise).
 * - Utah: the statewide layer has no land use; UGRC's county "Parcels_<County>_LIR" layers (Land Information Records,
 *   CC BY 4.0, see utah-lir.ts) carry the assessor's property class, market value and acres. Only PARCEL_ID,
 *   PROP_CLASS, TOTAL_MKT_VALUE and PARCEL_ACRES are read: the class colours the map, the value feeds "Parcel value per
 *   acre" (the statewide layer publishes no value).
 */
export { UTAH_LIR };
export const BOULDER_PARCELS = "https://maps.bouldercounty.org/arcgis/rest/services/PARCELS/PARCELS_OWNER/FeatureServer/0";

type ParcelProps = { state?: string; county?: string; id?: string; landUse?: string; category?: ParcelCategory; categorySource?: string; totalValue?: number | null; valueBasis?: string; valuePerAcre?: number | null };
/** One parcel's county record on the map: property class (may be blank), market value and acres when published. */
export type UtahMapRecord = { propertyClass: string; value: number | null; acres: number | null };
const UTAH_MAP_FIELDS = "PARCEL_ID,PROP_CLASS,TOTAL_MKT_VALUE,PARCEL_ACRES";
type LirRow = { PARCEL_ID?: string; PROP_CLASS?: string | null; TOTAL_MKT_VALUE?: number | null; PARCEL_ACRES?: number | null };
const positiveNumber = (raw: unknown) => { const n = Number(raw); return raw != null && raw !== "" && Number.isFinite(n) && n > 0 ? n : null; };
/** Keeps the first useful row per parcel ID (condominium stacks repeat the ID): a classified row, else one with a value. */
function keep(out: Map<string, UtahMapRecord>, row: LirRow | undefined, wanted?: Set<string>) {
  const id = row?.PARCEL_ID?.trim();
  if (!id || (wanted && !wanted.has(id))) return;
  const type = row?.PROP_CLASS?.trim() ?? "";
  const record: UtahMapRecord = { propertyClass: /^unknown$/i.test(type) ? "" : type, value: positiveNumber(row?.TOTAL_MKT_VALUE), acres: positiveNumber(row?.PARCEL_ACRES) };
  const prior = out.get(id);
  if (!prior) { out.set(id, record); return; }
  out.set(id, { propertyClass: prior.propertyClass || record.propertyClass, value: prior.value ?? record.value, acres: prior.value != null ? prior.acres : record.acres ?? prior.acres });
}
type Feature = { properties: ParcelProps };
type Fetcher = typeof fetch;

const titleCase = (text: string) => text.toLowerCase().replace(/\b[a-z]/g, (char) => char.toUpperCase()).replace(/\bAg\b/g, "Ag").replace(/\/Vl\b/, "/VL");
const needsClass = (p: ParcelProps, county: RegExp) => p.state === "Colorado" && county.test(p.county ?? "") && p.category === "other" && !!p.id;

export async function boulderAccountTypes(parcelIds: string[], fetcher: Fetcher = fetch) {
  const out = new Map<string, string>();
  const ids = Array.from(new Set(parcelIds.filter((id) => /^\d{6,15}$/.test(id))));
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 250) chunks.push(ids.slice(i, i + 250));
  await Promise.all(chunks.map(async (chunk) => {
    const body = new URLSearchParams({ where: `ParcelNo IN (${chunk.map((id) => `'${id}'`).join(",")})`, outFields: "ParcelNo,AcctType", returnGeometry: "false", f: "json" });
    try {
      const response = await fetcher(`${BOULDER_PARCELS}/query`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, signal: AbortSignal.timeout(12000), cache: "no-store" });
      if (!response.ok) return;
      const json = await response.json() as { features?: { attributes?: { ParcelNo?: string; AcctType?: string } }[] };
      for (const feature of json.features ?? []) {
        const id = feature.attributes?.ParcelNo?.trim(), type = feature.attributes?.AcctType?.trim();
        // A parcel can hold several accounts (condo stacks, improvements only); the first classifiable one wins.
        if (id && type && (!out.has(id) || parcelCategory(out.get(id)!, "") === "other")) out.set(id, type);
      }
    } catch { /* the parcel keeps its unclassified color */ }
  }));
  return out;
}

/** Utah county records (property class, market value, acres) by parcel ID, for one county. */
export async function utahMapRecords(county: string, parcelIds: string[], fetcher: Fetcher = fetch, box?: [number, number, number, number]) {
  const out = new Map<string, UtahMapRecord>();
  if (!UTAH_LIR_COUNTIES.has(county)) return out;
  // With the map view known: read the county's records for the view by area (up to three 2,000-record pages at once,
  // about 2 s), several times faster than looking thousands of parcel IDs up in batches.
  if (box) {
    const wanted = new Set(parcelIds);
    const pages = await Promise.all([0, 2000, 4000].map(async (offset) => {
      const body = new URLSearchParams({ where: "1=1", geometry: box.join(","), geometryType: "esriGeometryEnvelope", inSR: "4326", spatialRel: "esriSpatialRelIntersects", outFields: UTAH_MAP_FIELDS, returnGeometry: "false", orderByFields: "OBJECTID", resultOffset: String(offset), resultRecordCount: "2000", f: "json" });
      try {
        const response = await fetcher(`${UTAH_LIR(county)}/query`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, signal: AbortSignal.timeout(8000), cache: "no-store" });
        if (!response.ok) return null;
        return await response.json() as { features?: { attributes?: LirRow }[]; exceededTransferLimit?: boolean };
      } catch { return null; }
    }));
    for (const page of pages) for (const feature of page?.features ?? []) keep(out, feature.attributes, wanted);
    // Every page answered and nothing was cut off: done. Otherwise the remaining IDs are looked up directly below.
    if (pages.every((page) => page) && !pages[2]?.exceededTransferLimit) return out;
    parcelIds = parcelIds.filter((id) => !out.has(id));
  }
  const ids = Array.from(new Set(parcelIds.filter((id) => /^[A-Za-z0-9:.\-]{3,30}$/.test(id))));
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 250) chunks.push(ids.slice(i, i + 250));
  await Promise.all(chunks.map(async (chunk) => {
    const body = new URLSearchParams({ where: `PARCEL_ID IN (${chunk.map((id) => `'${id}'`).join(",")})`, outFields: UTAH_MAP_FIELDS, returnGeometry: "false", f: "json" });
    try {
      const response = await fetcher(`${UTAH_LIR(county)}/query`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, signal: AbortSignal.timeout(8000), cache: "no-store" });
      if (!response.ok) return;
      const json = await response.json() as { features?: { attributes?: LirRow }[] };
      for (const feature of json.features ?? []) keep(out, feature.attributes);
    } catch { /* the parcel keeps its unclassified color (building use may still fill it) and shows no value */ }
  }));
  return out;
}

/** Utah assessor property class ("Residential", "Commercial - Office Space", "Tax Exempt - Government") by parcel ID, for one county. */
export async function utahPropertyClasses(county: string, parcelIds: string[], fetcher: Fetcher = fetch, box?: [number, number, number, number]) {
  const records = await utahMapRecords(county, parcelIds, fetcher, box);
  return new Map(Array.from(records).filter(([, record]) => record.propertyClass).map(([id, record]) => [id, record.propertyClass]));
}

export async function fillParcelCategories<T extends Feature>(features: T[], fetcher: Fetcher = fetch, box?: [number, number, number, number]): Promise<T[]> {
  // Every Utah parcel is looked up: unclassified ones for their colour, all of them for the county market value.
  const utah = features.filter((f) => f.properties.state === "Utah" && !!f.properties.id);
  const utahCounties = Array.from(new Set(utah.map((f) => f.properties.county ?? "")));
  const utahLookups = Promise.all(utahCounties.map((county) => utahMapRecords(county, utah.filter((f) => f.properties.county === county).map((f) => f.properties.id!), fetcher, box)));
  const boulder = features.filter((f) => needsClass(f.properties, /^boulder$/i));
  const elPaso = features.filter((f) => needsClass(f.properties, /^el paso$/i));
  const [types, codes] = await Promise.all([
    boulder.length ? boulderAccountTypes(boulder.map((f) => f.properties.id!), fetcher) : new Map<string, string>(),
    elPaso.length ? elPasoLandCodes(elPaso.map((f) => f.properties.id!)).catch(() => new Map()) : new Map(),
  ]);
  for (const f of boulder) {
    const type = types.get(f.properties.id!);
    if (!type) continue;
    const category = parcelCategory(type, "");
    if (category === "other") continue;
    f.properties.category = category;
    f.properties.categorySource = "Boulder County account type, CC BY 4.0";
    if (!f.properties.landUse) f.properties.landUse = titleCase(type);
  }
  const utahRecords = new Map((await utahLookups).flatMap((records, index) => Array.from(records, ([id, record]) => [`${utahCounties[index]}|${id}`, record] as const)));
  for (const f of utah) {
    const record = utahRecords.get(`${f.properties.county}|${f.properties.id}`);
    if (!record) continue;
    // Value per acre uses the county's own acreage; with none published the map leaves the parcel unshaded.
    if (record.value != null && f.properties.totalValue == null) {
      f.properties.totalValue = record.value;
      f.properties.valueBasis = "County market value";
      f.properties.valuePerAcre = record.acres ? Math.round(record.value / record.acres) : null;
    }
    const type = record.propertyClass;
    if (!type || f.properties.category !== "other" || f.properties.categorySource) continue;
    const category = parcelCategory(type, "");
    if (category === "other") continue;
    f.properties.category = category;
    f.properties.categorySource = "Utah county property class (UGRC LIR parcels)";
    if (!f.properties.landUse) f.properties.landUse = type;
  }
  for (const f of elPaso) {
    const hit = codes.get(f.properties.id!) as { landCode: string; landUse: string } | undefined;
    if (!hit) continue;
    const category = assessorCodeCategory(hit.landCode) ?? parcelCategory(hit.landUse, "");
    if (category === "other") continue;
    f.properties.category = category;
    f.properties.categorySource = "El Paso Assessor code (local)";
    if (!f.properties.landUse && hit.landUse) f.properties.landUse = titleCase(hit.landUse);
  }
  return features;
}
