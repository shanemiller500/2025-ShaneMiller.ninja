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
  { id: "nc", state: "North Carolina", bounds: [-84.4, 33.7, -75.3, 36.7], url: "https://services.nconemap.gov/secure/rest/services/NC1Map_Parcels/MapServer/1", source: "NC OneMap Parcels", fields: "objectid,parno,altparno,cntyname,siteadd,scity,gisacres,parusecode,parusedesc,parusedsc2,owntype,landval,revisedate,parval" },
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
    if (/public|institution|school|park|government|municipal|civic|exempt|non.?taxable|college|church|religio|dormitor|charitab|cemetery|jail|police|fire station|library/.test(use) || /federal|state|tribal/.test(owner)) return "public";
    // Non-residential condominiums ("OFFICE CONDOMINIUM", "WAREHOUSE CONDO") before the residential condo rule.
    if (/(warehouse|industrial|\bind\b).{0,12}condo/.test(use)) return "industrial";
    if (/(office|commerc|retail|business|medical|professional|storage|\bcom\b).{0,12}condo|condo.{0,6}(office|commerc|retail|storage)/.test(use)) return "commercial";
    if (/^ag\b|^ag_|farm|ranch|agric|crop|pasture|grazing|meadow|irrigat|forest land|orchard/.test(use)) return "agricultural";
    if (/residen|\bres\b|^sfr\b|senior living|housing|single.family|multi.family|multi.?fam\b|multi \d|multiple unit|multi.unit|apartment|household|mobile home|manufactured|condo|townho|duplex|triplex|cooperative|retirement home/.test(use)) return "residential";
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
    : n < 40 ? "Commercial" : n < 50 ? "Industrial" : n < 70 ? "Agricultural" : n < 80 ? "Institutional" : n < 90 ? "Government" : FLORIDA_MISC_USES[n - 90] ?? "Miscellaneous";
  return `${name} (DOR ${code})`;
}
// Florida DOR 090–099 (miscellaneous), as named in the DOR land use code list.
const FLORIDA_MISC_USES = ["Leasehold interest", "Utility", "Mining land", "Subsurface rights", "Right-of-way", "Rivers and lakes", "Sewage disposal / waste land", "Outdoor recreational or parkland", "Centrally assessed", "Acreage, not agricultural"];
const FLORIDA_MISC_CATEGORY: Record<string, ParcelCategory> = { Utility: "industrial", "Mining land": "industrial", "Right-of-way": "public", "Sewage disposal / waste land": "industrial", "Outdoor recreational or parkland": "public", "Acreage, not agricultural": "vacant" };

type Decoded = { label: string; category: ParcelCategory };

/** Florida DOR codes whose group name alone does not say the colour: institutional (070–079) and miscellaneous (090–099). */
export function floridaCategory(code: string): ParcelCategory | null {
  if (!/^0\d\d$/.test(code)) return null;
  const n = Number(code);
  if (n >= 70 && n < 80) return n === 70 ? "vacant" : "public";
  return n >= 90 ? FLORIDA_MISC_CATEGORY[FLORIDA_MISC_USES[n - 90]] ?? null : null;
}

/**
 * Washington Department of Revenue standard land use codes (2 digits, WAC 458-53 / DOR "Land Use Codes"), as published
 * in the WaTech statewide layer's LANDUSE_CD. Unknown codes keep the bare code and stay unclassified.
 */
const WA_USES: Record<number, [string, ParcelCategory]> = {
  11: ["Single family home", "residential"], 12: ["2–4 unit home", "residential"], 13: ["Multi-family (5+ units)", "residential"], 14: ["Residential condominium", "residential"],
  15: ["Mobile home park", "residential"], 16: ["Hotel / motel", "commercial"], 17: ["Institutional lodging", "public"], 18: ["Other residential", "residential"], 19: ["Vacation / cabin", "residential"],
  21: ["Food products manufacturing", "industrial"], 22: ["Textile manufacturing", "industrial"], 23: ["Apparel manufacturing", "industrial"], 24: ["Lumber and wood products", "industrial"],
  25: ["Furniture manufacturing", "industrial"], 26: ["Paper products", "industrial"], 27: ["Printing and publishing", "industrial"], 28: ["Chemicals", "industrial"], 29: ["Petroleum refining", "industrial"],
  30: ["Rubber and plastics", "industrial"], 31: ["Leather products", "industrial"], 32: ["Stone, clay and glass", "industrial"], 33: ["Primary metal", "industrial"], 34: ["Fabricated metal", "industrial"],
  35: ["Instruments manufacturing", "industrial"], 36: ["Not used", "other"], 37: ["Not used", "other"], 38: ["Not used", "other"], 39: ["Miscellaneous manufacturing", "industrial"],
  41: ["Railroad / transit", "industrial"], 42: ["Motor vehicle transportation", "industrial"], 43: ["Aircraft transportation", "industrial"], 44: ["Marine transportation", "industrial"],
  45: ["Highway and street right-of-way", "public"], 46: ["Parking", "commercial"], 47: ["Communication", "industrial"], 48: ["Utilities", "industrial"], 49: ["Other transportation, communication, utilities", "industrial"],
  50: ["Condominium, non-residential", "commercial"], 51: ["Wholesale trade", "commercial"], 52: ["Retail: building materials, hardware, farm equipment", "commercial"], 53: ["Retail: general merchandise", "commercial"],
  54: ["Retail: food", "commercial"], 55: ["Retail: automotive, marine, aircraft", "commercial"], 56: ["Retail: apparel", "commercial"], 57: ["Retail: furniture", "commercial"], 58: ["Eating and drinking", "commercial"], 59: ["Other retail", "commercial"],
  61: ["Finance, insurance, real estate", "commercial"], 62: ["Personal services", "commercial"], 63: ["Business services", "commercial"], 64: ["Repair services", "commercial"], 65: ["Professional services", "commercial"],
  66: ["Contract construction services", "commercial"], 67: ["Government services", "public"], 68: ["Educational services", "public"], 69: ["Miscellaneous services", "commercial"],
  71: ["Cultural activities", "public"], 72: ["Public assembly", "public"], 73: ["Amusements", "commercial"], 74: ["Recreational activities", "commercial"], 75: ["Resorts and group camps", "commercial"], 76: ["Parks", "public"], 79: ["Other cultural, entertainment, recreational", "commercial"],
  81: ["Agriculture", "agricultural"], 82: ["Agriculture-related activities", "agricultural"], 83: ["Agriculture, current use", "agricultural"], 84: ["Fishing activities", "agricultural"], 85: ["Mining", "industrial"],
  86: ["Not used", "other"], 87: ["Not used", "other"], 88: ["Designated forest land", "agricultural"], 89: ["Other resource production", "agricultural"],
  91: ["Undeveloped land", "vacant"], 92: ["Noncommercial forest", "agricultural"], 93: ["Water area", "other"], 94: ["Open space, current use", "vacant"], 95: ["Timberland, current use", "agricultural"], 99: ["Other undeveloped land", "vacant"],
};
export function washingtonUse(code: string): Decoded {
  const raw = code.trim();
  if (!/^\d{1,3}$/.test(raw)) return { label: raw, category: raw ? parcelCategory(raw, "") : "other" };
  const hit = WA_USES[Number(raw)];
  return hit ? { label: `${hit[0]} (WA DOR ${raw.padStart(2, "0")})`, category: hit[1] } : { label: `WA DOR code ${raw}`, category: "other" };
}

/**
 * Wisconsin property tax classes (s. 70.32 Wis. Stats.) in the V-series statewide layer's PROPCLASS, which lists every
 * class on the parcel ("1,4", "X3", "5M,6"). A parcel with several takes the most built-up class.
 */
const WI_CLASSES: Record<string, [string, ParcelCategory]> = {
  "1": ["Residential", "residential"], "2": ["Commercial", "commercial"], "3": ["Manufacturing", "industrial"], "4": ["Agricultural", "agricultural"],
  "5": ["Undeveloped", "vacant"], "5M": ["Agricultural forest", "agricultural"], "6": ["Productive forest", "agricultural"], "7": ["Other (farm buildings)", "agricultural"],
  X1: ["Exempt: federal", "public"], X2: ["Exempt: state", "public"], X3: ["Exempt: county", "public"], X4: ["Exempt: other", "public"],
  W1: ["Managed forest", "agricultural"], W2: ["Managed forest", "agricultural"], W3: ["Managed forest", "agricultural"], W4: ["Managed forest", "agricultural"], W5: ["Managed forest", "agricultural"],
  W6: ["Managed forest", "agricultural"], W7: ["Managed forest", "agricultural"], W8: ["Managed forest", "agricultural"], W9: ["Managed forest", "agricultural"],
};
const WI_PRIORITY: ParcelCategory[] = ["public", "industrial", "commercial", "residential", "agricultural", "vacant"];
export function wisconsinUse(propclass: string): Decoded {
  const codes = propclass.toUpperCase().split(/[\s,;/]+/).filter(Boolean);
  const hits = codes.map((code) => WI_CLASSES[code]).filter((hit): hit is [string, ParcelCategory] => !!hit);
  if (!hits.length) return { label: propclass.trim() ? `WI class ${propclass.trim()}` : "", category: "other" };
  const category = WI_PRIORITY.find((item) => hits.some((hit) => hit[1] === item)) ?? "other";
  const names = Array.from(new Set(hits.map((hit) => hit[0])));
  return { label: `${names.join(" + ")} (WI class ${codes.join(", ")})`, category };
}

/**
 * North Carolina: NC OneMap carries each county's own wording (over 4,000 variants). Wake County publishes a one-letter
 * class in parusedesc with its land class code in parusecode, decoded here; elsewhere the county wording is classified,
 * then the second use field (parusedsc2: "01-SFR", "OFC GROSS") when the first says nothing.
 */
const WAKE_CLASSES: Record<string, [string, ParcelCategory]> = {
  RHS: ["Residential home site", "residential"], AHS: ["Acreage home site", "residential"], AWI: ["Acreage with improvements", "residential"], APT: ["Apartments", "residential"],
  CON: ["Condominium", "residential"], MFG: ["Manufactured home", "residential"], MHP: ["Mobile home park", "residential"], RET: ["Retirement community", "residential"],
  COM: ["Commercial", "commercial"], COX: ["Commercial", "commercial"], GOL: ["Golf course", "commercial"], IND: ["Industrial", "industrial"],
  AGR: ["Agriculture", "agricultural"], FOR: ["Forestry", "agricultural"], HRT: ["Horticulture", "agricultural"], PTX: ["Present-use value (farm/forest)", "agricultural"],
  VAC: ["Vacant", "vacant"], XMT: ["Exempt", "public"], CEM: ["Cemetery", "public"], HOA: ["Homeowners association common area", "other"],
};
function ncWording(text: string): ParcelCategory {
  const t = text.toLowerCase();
  const generic = parcelCategory(text, "");
  if (generic !== "other") return generic;
  if (/vac\b|^vac|undevelop|wasteland|no perk|builders? lot|substandard lot/.test(t)) return "vacant";
  if (/exempt|excluded|\bgov|church|relig|\binst|cemet|publi?c area|county property|airport/.test(t)) return "public";
  if (/dwelling|\bsf[rd]\b|sgl fam|single.fam|\bmh\b|mobile|manuf|\bmanu\b|modular|home ?site|patio home|town ?h|\bapart|\bapt\b|\bcondo|\bres\b|\bresid|duplex|beach|waterfront/.test(t)) return "residential";
  if (/farm|agri|\bag\b|horti|timber|woodland|present use|use value/.test(t)) return "agricultural";
  if (/\bcomm?\b|commerc|\bofc\b|office|retail|restaurant|business|\bstor\b|com serv|com retail/.test(t)) return "commercial";
  if (/\bind\b|industr|warehouse|whse|\bmfg\b/.test(t)) return "industrial";
  return "other";
}
export function northCarolinaUse(code: string, desc: string, desc2: string): Decoded {
  const wake = /^[A-Z]$/.test(desc.trim()) ? WAKE_CLASSES[code.trim().toUpperCase()] : undefined;
  const detail = desc2.trim().replace(/\s+/g, " ");
  if (wake) return { label: `${wake[0]}${detail ? ` (${detail})` : ""}`, category: wake[1] };
  const label = desc.trim().replace(/\s+/g, " ").replace(/\s+-\s+/g, " - ");
  const first = label ? ncWording(label) : "other";
  if (first !== "other" || !detail) return { label: label || detail, category: first };
  const second = ncWording(detail);
  return { label: label ? `${label} (${detail})` : detail, category: second };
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
  // State code lists decoded to a readable use and a colour (washingtonUse, wisconsinUse, northCarolinaUse, floridaCategory).
  const decoded = source.id === "wa" ? washingtonUse(value(a.LANDUSE_CD)) : source.id === "wi" ? wisconsinUse(value(a.PROPCLASS))
    : source.id === "nc" ? northCarolinaUse(value(a.parusecode), value(a.parusedesc), value(a.parusedsc2)) : null;
  const coded = decoded?.category ?? (source.id === "fl" ? floridaCategory(value(a.DOR_UC)) : null);
  let record: Omit<ParcelRecord, "state" | "source" | "sourceUrl" | "category" | "propertyId">;
  if (source.id === "co") record = { id: value(a.parcel_id), county: value(a.countyName), address: siteAddress(value(a.situsAdd), value(a.sitAddCty)), acres: numeric(a.landAcres), zoning: value(a.zoningDesc) || value(a.zoningCode), landUse: value(a.landUseDsc), ownerType: "", landValue: null, received: value(a.dateReceived), recordUrl: safeUrl(a.URL) };
  else if (source.id === "ut") record = { id: value(a.PARCEL_ID), county: value(a.County), address: siteAddress(value(a.PARCEL_ADD), value(a.PARCEL_CITY)), acres: null, zoning: "", landUse: "", ownerType: value(a.OWN_TYPE), landValue: null, received: date(a.ParcelsCur), recordUrl: safeUrl(a.CoParcel_URL) };
  else if (source.id === "wa") record = { id: value(a.PARCEL_ID_NR) || value(a.ORIG_PARCEL_ID), county: /^\d+$/.test(value(a.COUNTY_NM)) ? `County code ${value(a.FIPS_NR) || value(a.COUNTY_NM)}` : value(a.COUNTY_NM), address: siteAddress(value(a.SITUS_ADDRESS), value(a.SITUS_CITY_NM)), acres: null, zoning: "", landUse: decoded?.label ?? "", ownerType: "", landValue: numeric(a.VALUE_LAND), received: "2026", recordUrl: safeUrl(a.DATA_LINK) };
  else if (source.id === "nc") record = { id: value(a.parno) || value(a.altparno), county: value(a.cntyname), address: siteAddress(value(a.siteadd), value(a.scity)), acres: numeric(a.gisacres), zoning: "", landUse: decoded?.label ?? "", ownerType: value(a.owntype), landValue: numeric(a.landval), received: date(a.revisedate), recordUrl: "" };
  else if (source.id === "wi") record = { id: value(a.PARCELID) || value(a.TAXPARCELID), county: value(a.CONAME), address: value(a.SITEADRESS), acres: numeric(a.GISACRES), zoning: "", landUse: decoded?.label ?? "", ownerType: "", landValue: numeric(a.LNDVALUE), received: value(a.PARCELDATE) || value(a.TAXROLLYEAR), recordUrl: "" };
  else { const sqft = numeric(a.LND_SQFOOT); record = { id: value(a.PARCEL_ID) || value(a.ALT_KEY), county: FLORIDA_COUNTIES[Number(value(a.CO_NO)) - 11] ?? (value(a.CO_NO) ? `County code ${value(a.CO_NO)}` : ""), address: siteAddress(value(a.PHY_ADDR1), value(a.PHY_CITY)), acres: sqft != null && sqft > 0 ? sqft / 43560 : null, zoning: "", landUse: floridaUse(value(a.DOR_UC)), ownerType: "", landValue: numeric(a.LND_VAL), received: value(a.ASMNT_YR), recordUrl: "" }; }
  return { ...record, state: source.state, source: source.source, sourceUrl: source.url, category: coded && coded !== "other" ? coded : parcelCategory(record.landUse, record.ownerType, record.zoning), propertyId: propertyId(source, record.id, countyKey(source, a)), ...totalValue(source, a) };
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
