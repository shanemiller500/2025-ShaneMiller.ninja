import { elPasoLandCodes } from "./elpaso-property";
import { assessorCodeCategory, parcelCategory, type ParcelCategory } from "./parcel-sources";

/**
 * Fills the map color for parcels the statewide layer leaves unclassified (Boulder and El Paso publish no land use
 * there). Only the class is filled in; no owner or mailing fields are requested.
 *
 * - Boulder County: account type from the County's "Parcels (with address and ownership information)" service,
 *   catalog item 90e3547382df4d498b779672d2685b0b, licensed CC BY 4.0. Only ParcelNo and AcctType are read.
 * - El Paso County: assessor land-use code from the local snapshot. Restricted data, so only while
 *   LAND_ELPASO_DATA_APPROVED is set (elPasoLandCodes returns nothing otherwise).
 */
export const BOULDER_PARCELS = "https://maps.bouldercounty.org/arcgis/rest/services/PARCELS/PARCELS_OWNER/FeatureServer/0";

type ParcelProps = { state?: string; county?: string; id?: string; landUse?: string; category?: ParcelCategory; categorySource?: string };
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

export async function fillParcelCategories<T extends Feature>(features: T[], fetcher: Fetcher = fetch): Promise<T[]> {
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
