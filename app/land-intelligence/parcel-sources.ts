import { jeffersonZoning, zoningText } from "./louisiana-landuse";
import { isLaSource, LA_PARCEL_SOURCES, laSourceActive, normalizeLaParcel, type LaParcelSource } from "./louisiana-parishes";

export type ParcelCategory ="residential" | "commercial" | "agricultural" | "industrial" | "public" | "vacant" | "other";
export type ParcelRecord = {
  id: string; state: string; county: string; address: string; acres: number | null;
  zoning: string; landUse: string; ownerType: string; landValue: number | null;
  received: string; source: string; sourceUrl: string; recordUrl: string; category: ParcelCategory;
  /** Louisiana: where the map colour came from ("parish land use", "planning land use", "building use", "zoning", ...) and what it said. */
  categorySource?: string; useLabel?: string;
  /** `<state>:<county>:<parcel number>`; stays the same when the source republishes and renumbers OBJECTIDs. Empty when the record has no parcel number. */
  propertyId: string;
  /** Total value published by the statewide layer (definition differs by state; see `valueBasis`), for the value-density map. */
  totalValue?: number | null;
  valueBasis?: string;
};

export const PARCEL_CATEGORIES: { id: ParcelCategory; label: string; color: string }[] = [
  { id: "residential", label: "Residential", color: "#72b8a0" },
  { id: "commercial", label: "Commercial", color: "#d6a465" },
  { id: "agricultural", label: "Agriculture", color: "#a8ba75" },
  { id: "industrial", label: "Industrial", color: "#bd8c9a" },
  { id: "public", label: "Public / exempt", color: "#8ba8cb" },
  { id: "vacant", label: "Vacant land", color: "#e8d9a8" },
  { id: "other", label: "Other / unclassified", color: "#a5aab2" },
];

export const PARCEL_SOURCES = [
  { id: "co", state: "Colorado", bounds: [-109.1, 36.9, -102, 41.1], url: "https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/MapServer/0", source: "Colorado GIS Public Parcels", fields: "OBJECTID,parcel_id,countyName,situsAdd,sitAddCty,landAcres,zoningCode,zoningDesc,landUseDsc,dateReceived,URL,apprValTot" },
  { id: "ut", state: "Utah", bounds: [-114.1, 36.9, -109, 42.1], url: "https://services1.arcgis.com/99lidPhWCzftIe9K/arcgis/rest/services/UtahStatewideParcels/FeatureServer/0", source: "Utah UGRC Statewide Parcels", fields: "OBJECTID,PARCEL_ID,PARCEL_ADD,PARCEL_CITY,OWN_TYPE,ParcelsCur,County,CoParcel_URL" },
  { id: "wa", state: "Washington", bounds: [-125, 45.5, -116.8, 49.1], url: "https://services.arcgis.com/jsIt88o09Q0r1j8h/arcgis/rest/services/Current_Parcels/FeatureServer/0", source: "Washington WaTech Parcels 2026", fields: "OBJECTID,PARCEL_ID_NR,ORIG_PARCEL_ID,SITUS_ADDRESS,SITUS_CITY_NM,COUNTY_NM,FIPS_NR,LANDUSE_CD,VALUE_LAND,VALUE_BLDG,DATA_LINK" },
  { id: "fl", state: "Florida", bounds: [-87.7, 24.3, -80, 31.1], url: "https://services9.arcgis.com/Gh9awoU677aKree0/arcgis/rest/services/Florida_Statewide_Cadastral/FeatureServer/0", source: "Florida DOR Cadastral 2025", fields: "OBJECTID,PARCEL_ID,ALT_KEY,CO_NO,PHY_ADDR1,PHY_CITY,DOR_UC,LND_SQFOOT,LND_VAL,ASMNT_YR,JV" },
  { id: "nc", state: "North Carolina", bounds: [-84.4, 33.7, -75.3, 36.7], url: "https://services.nconemap.gov/secure/rest/services/NC1Map_Parcels/MapServer/1", source: "NC OneMap Parcels", fields: "objectid,parno,altparno,cntyname,siteadd,scity,gisacres,parusedesc,owntype,landval,revisedate,parval" },
  { id: "wi", state: "Wisconsin", bounds: [-92.9, 42.4, -86.2, 47.2], url: "https://services3.arcgis.com/n6uYoouQZW75n5WI/arcgis/rest/services/Wisconsin_Statewide_Parcels_DB/FeatureServer/0", source: "Wisconsin Statewide Parcels V12", fields: "OBJECTID,PARCELID,TAXPARCELID,CONAME,SITEADRESS,GISACRES,PROPCLASS,LNDVALUE,PARCELDATE,TAXROLLYEAR,CNTASSDVALUE" },
] as const;

export type StatewideParcelSource = typeof PARCEL_SOURCES[number];
/** A statewide layer, or a reviewed Louisiana parish layer (louisiana-parishes.ts; Louisiana has no statewide layer). */
export type ParcelSource = StatewideParcelSource | LaParcelSource;
export type Bounds = [number, number, number, number];

/** Every parcel layer that may be queried here: statewide layers, plus Louisiana parish layers whose rights are cleared (or previewed locally). */
export function activeParcelSources(): ParcelSource[] {
  return [...PARCEL_SOURCES, ...LA_PARCEL_SOURCES.filter((source) => laSourceActive(source))];
}
export function sourcesForBounds([west, south, east, north]: Bounds): ParcelSource[] {
  return activeParcelSources().filter(({ bounds }) => west <= bounds[2] && east >= bounds[0] && south <= bounds[3] && north >= bounds[1]);
}
/** The active source for a parcel key prefix ("co", "la-22033"); undefined when unknown or not active. */
export function parcelSourceById(id: string): ParcelSource | undefined {
  return activeParcelSources().find((source) => source.id === id);
}
/** Any registered source by id, active or not (client: restores source names on map features). */
export function registeredParcelSource(id: string): ParcelSource | undefined {
  return PARCEL_SOURCES.find((source) => source.id === id) ?? LA_PARCEL_SOURCES.find((source) => source.id === id);
}
/** The layer's object ID field. Statewide layers use OBJECTID (objectid in NC); parish layers vary (ID, FID, OBJECTID_12). */
export function objectIdField(source: ParcelSource) {
  return isLaSource(source) ? source.oid : source.id === "nc" ? "objectid" : "OBJECTID";
}

const value = (raw: unknown) => raw == null || String(raw).toLowerCase() === "null" ? "" : String(raw).trim();
/** "street, city"; blank when the record has no street, so a city alone is never shown as a site address. */
const siteAddress = (street: string, city: string) => street ? [street, city].filter(Boolean).join(", ") : "";
const numeric = (raw: unknown) => raw == null || raw === "" || !Number.isFinite(Number(raw)) ? null : Number(raw);
const date = (raw: unknown) => { const stamp = numeric(raw); if (stamp == null) return ""; const parsed = new Date(stamp); return Number.isFinite(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : ""; };
const safeUrl = (raw: unknown) => { try { const url = new URL(value(raw)); return url.protocol === "https:" ? url.href : ""; } catch { return ""; } };

/** Colorado assessor abstract codes (4 digits, statewide DPT standard): the first digit is the property class. */
export function assessorCodeCategory(code: string): ParcelCategory | null {
  const match = code.trim().match(/^(\d)\d{3}$/);
  if (!match) return null;
  return ({ "0": "vacant", "1": "residential", "2": "commercial", "3": "industrial", "4": "agricultural", "5": "industrial", "9": "public" } as Record<string, ParcelCategory>)[match[1]] ?? "other";
}

/** Zoning text as a fallback when a record carries no land use ("RR, Rural Residential", "Commercial", "I-2 Industrial"). */
export function zoningCategory(zoning: string): ParcelCategory {
  const text = zoning.toLowerCase();
  if (/residen|single.family|multi.family|townho|mobile home|manufactured home/.test(text)) return "residential";
  if (/agric|farm|ranch|grazing/.test(text)) return "agricultural";
  if (/industr|manufactur|warehouse/.test(text)) return "industrial";
  if (/commerc|business|retail|office|mixed.use/.test(text)) return "commercial";
  if (/public|open space|\bpark\b|institution|government/.test(text)) return "public";
  return "other";
}

export function parcelCategory(landUse: string, ownerType: string, zoning = ""): ParcelCategory {
  const use = landUse.toLowerCase().trim();
  const owner = ownerType.toLowerCase();
  const fromUse = (): ParcelCategory => {
    const code = assessorCodeCategory(use);
    if (code) return code;
    // Other numeric codes are not interchangeable between states. Only the residential 11-19
    // group is classified here; the rest stay unclassified until decoded.
    if (/^\d+$/.test(use)) return /^1[1-9]$/.test(use) ? "residential" : "other";
    if (/\bvacant\b|minor struct\/vl/.test(use)) return "vacant";
    if (/public|school|park|government|municipal|civic|exempt|non.?taxable|college|church|religio|dormitor|charitab|cemetery|jail|police|fire station|library/.test(use) || /federal|state|tribal/.test(owner)) return "public";
    if (/^ag\b|^ag_|farm|ranch|agric|crop|pasture|grazing|meadow|irrigat|forest land|orchard/.test(use)) return "agricultural";
    if (/residen|\bres\b|^sfr\b|senior living|housing|single.family|multi.family|multiple unit|multi.unit|apartment|household|mobile home|manufactured|condo|townho|duplex|triplex|cooperative|retirement home/.test(use)) return "residential";
    if (/industrial|manufactur|warehouse|mining|minerals|natural r|earth\/stone/.test(use)) return "industrial";
    if (/commerc|retail|office|hotel|lodging|motel|business|restaurant|store|merchandis|mixed use|golf|bed & break|hangar|recreation|\bbanks?\b|auto service|fitness|theater|market|fraternal/.test(use)) return "commercial";
    return "other";
  };
  const category = fromUse();
  return category === "other" && zoning ? zoningCategory(zoning) : category;
}

// Florida DOR county numbers run alphabetically from 11 (Alachua) to 77 (Washington), with Dade filed under D.
const FLORIDA_COUNTIES = ["Alachua", "Baker", "Bay", "Bradford", "Brevard", "Broward", "Calhoun", "Charlotte", "Citrus", "Clay", "Collier", "Columbia", "Miami-Dade", "DeSoto", "Dixie", "Duval", "Escambia", "Flagler", "Franklin", "Gadsden", "Gilchrist", "Glades", "Gulf", "Hamilton", "Hardee", "Hendry", "Hernando", "Highlands", "Hillsborough", "Holmes", "Indian River", "Jackson", "Jefferson", "Lafayette", "Lake", "Lee", "Leon", "Levy", "Liberty", "Madison", "Manatee", "Marion", "Martin", "Monroe", "Nassau", "Okaloosa", "Okeechobee", "Orange", "Osceola", "Palm Beach", "Pasco", "Pinellas", "Polk", "Putnam", "St. Johns", "St. Lucie", "Santa Rosa", "Sarasota", "Seminole", "Sumter", "Suwannee", "Taylor", "Union", "Volusia", "Wakulla", "Walton", "Washington"];

// Florida DOR use codes (3 digits, "0NN"): 00–09 residential types by name, then the standard groups.
const FLORIDA_RESIDENTIAL_USES = ["Vacant residential", "Single family", "Mobile home", "Multi-family (10+ units)", "Condominium", "Cooperative", "Retirement home", "Miscellaneous residential", "Multi-family (under 10 units)", "Residential common area"];
export function floridaUse(code: string) {
  if (!/^0\d\d$/.test(code)) return code ? `DOR code ${code}` : "";
  const n = Number(code);
  const name = n < 10 ? FLORIDA_RESIDENTIAL_USES[n] : n === 10 ? "Vacant commercial" : n === 40 ? "Vacant industrial" : n === 70 ? "Vacant institutional"
    : n < 40 ? "Commercial" : n < 50 ? "Industrial" : n < 70 ? "Agricultural" : n < 80 ? "Institutional" : n < 90 ? "Government" : "Miscellaneous";
  return `${name} (DOR ${code})`;
}

export function normalizeParcel(source: ParcelSource, a: Record<string, unknown>): ParcelRecord {
  if (isLaSource(source)) {
    const { categoryHint, status, totalValue: total, valueBasis, ...record } = normalizeLaParcel(source, a);
    // Colour source, recorded so the map key and panel can say where a colour came from (louisiana-landuse.ts adds
    // Planning Commission land use and building use for the rest at the map-view level).
    const fromUse = record.landUse ? parcelCategory(record.landUse, "", "") : "other";
    const fromZoning = record.zoning ? (source.fips === "22051" ? jeffersonZoning(record.zoning) : null) ?? zoningText(record.zoning) : null;
    const [category, categorySource]: [ParcelCategory, string] = status === "AJ" ? ["other", "adjudicated"] : categoryHint ? [categoryHint, "homestead"]
      : fromUse !== "other" ? [fromUse, "parish land use"] : fromZoning ? [fromZoning, "zoning"] : ["other", ""];
    const parcelNumber = record.id.trim().toUpperCase().replace(/\s+/g, "");
    return { ...record, state: source.state, source: source.source, sourceUrl: source.url, category, ...(categorySource ? { categorySource, useLabel: categorySource === "zoning" ? record.zoning : categorySource === "homestead" ? "Homestead exemption (owner-occupied home)" : categorySource === "parish land use" ? record.landUse : "Adjudicated property" } : {}), propertyId: parcelNumber ? `la:${source.fips}:${parcelNumber}` : "", totalValue: total, valueBasis };
  }
  let record: Omit<ParcelRecord, "state" | "source" | "sourceUrl" | "category" | "propertyId">;
  if (source.id === "co") record = { id: value(a.parcel_id), county: value(a.countyName), address: siteAddress(value(a.situsAdd), value(a.sitAddCty)), acres: numeric(a.landAcres), zoning: value(a.zoningDesc) || value(a.zoningCode), landUse: value(a.landUseDsc), ownerType: "", landValue: null, received: value(a.dateReceived), recordUrl: safeUrl(a.URL) };
  else if (source.id === "ut") record = { id: value(a.PARCEL_ID), county: value(a.County), address: siteAddress(value(a.PARCEL_ADD), value(a.PARCEL_CITY)), acres: null, zoning: "", landUse: "", ownerType: value(a.OWN_TYPE), landValue: null, received: date(a.ParcelsCur), recordUrl: safeUrl(a.CoParcel_URL) };
  else if (source.id === "wa") record = { id: value(a.PARCEL_ID_NR) || value(a.ORIG_PARCEL_ID), county: /^\d+$/.test(value(a.COUNTY_NM)) ? `County code ${value(a.FIPS_NR) || value(a.COUNTY_NM)}` : value(a.COUNTY_NM), address: siteAddress(value(a.SITUS_ADDRESS), value(a.SITUS_CITY_NM)), acres: null, zoning: "", landUse: value(a.LANDUSE_CD), ownerType: "", landValue: numeric(a.VALUE_LAND), received: "2026", recordUrl: safeUrl(a.DATA_LINK) };
  else if (source.id === "nc") record = { id: value(a.parno) || value(a.altparno), county: value(a.cntyname), address: siteAddress(value(a.siteadd), value(a.scity)), acres: numeric(a.gisacres), zoning: "", landUse: value(a.parusedesc), ownerType: value(a.owntype), landValue: numeric(a.landval), received: date(a.revisedate), recordUrl: "" };
  else if (source.id === "wi") record = { id: value(a.PARCELID) || value(a.TAXPARCELID), county: value(a.CONAME), address: value(a.SITEADRESS), acres: numeric(a.GISACRES), zoning: "", landUse: value(a.PROPCLASS), ownerType: "", landValue: numeric(a.LNDVALUE), received: value(a.PARCELDATE) || value(a.TAXROLLYEAR), recordUrl: "" };
  else { const sqft = numeric(a.LND_SQFOOT); record = { id: value(a.PARCEL_ID) || value(a.ALT_KEY), county: FLORIDA_COUNTIES[Number(value(a.CO_NO)) - 11] ?? (value(a.CO_NO) ? `County code ${value(a.CO_NO)}` : ""), address: siteAddress(value(a.PHY_ADDR1), value(a.PHY_CITY)), acres: sqft != null && sqft > 0 ? sqft / 43560 : null, zoning: "", landUse: floridaUse(value(a.DOR_UC)), ownerType: "", landValue: numeric(a.LND_VAL), received: value(a.ASMNT_YR), recordUrl: "" }; }
  return { ...record, state: source.state, source: source.source, sourceUrl: source.url, category: parcelCategory(record.landUse, record.ownerType, record.zoning), propertyId: propertyId(source, record.id, countyKey(source, a)), ...totalValue(source, a) };
}

// The total each statewide layer publishes, named by what it is. Utah publishes none.
function totalValue(source: StatewideParcelSource, a: Record<string, unknown>): { totalValue: number | null; valueBasis: string } {
  const positive = (raw: unknown) => { const n = numeric(String(raw ?? "").replace(/[$,]/g, "")); return n != null && n > 0 ? n : null; };
  if (source.id === "co") return { totalValue: positive(a.apprValTot), valueBasis: "County actual value" };
  if (source.id === "fl") return { totalValue: positive(a.JV), valueBasis: "Just value" };
  if (source.id === "nc") return { totalValue: positive(a.parval), valueBasis: "Assessed total" };
  // Not ESTFMKVALUE: in Dane County 11–24% of records (checked 2026-11-02) carry the improvement value alone there.
  if (source.id === "wi") return { totalValue: positive(a.CNTASSDVALUE), valueBasis: "Total assessed value" };
  if (source.id === "wa") { const land = positive(a.VALUE_LAND), building = positive(a.VALUE_BLDG); return { totalValue: land != null || building != null ? (land ?? 0) + (building ?? 0) : null, valueBasis: "Market land + building value" }; }
  return { totalValue: null, valueBasis: "" };
}

// The source's own county code where it has one, so a renamed or reformatted county label cannot change the identifier.
function countyKey(source: StatewideParcelSource, a: Record<string, unknown>) {
  if (source.id === "co") return value(a.countyName);
  if (source.id === "ut") return value(a.County);
  if (source.id === "wa") return value(a.FIPS_NR) || value(a.COUNTY_NM);
  if (source.id === "fl") return value(a.CO_NO);
  if (source.id === "nc") return value(a.cntyname);
  return value(a.CONAME);
}

/**
 * A durable parcel identity: parcel numbers repeat across counties, and OBJECTIDs are only row numbers in one
 * publication of the service. Several polygons can share one identity (multipart parcels published as separate rows).
 */
export function propertyId(source: ParcelSource, parcelNumber: string, county: string) {
  const id = parcelNumber.trim().toUpperCase().replace(/\s+/g, "");
  const area = county.trim().toUpperCase().replace(/\s+COUNTY$/, "").replace(/[^A-Z0-9]+/g, "-");
  return id && area ? `${source.id}:${area}:${id}` : "";
}
