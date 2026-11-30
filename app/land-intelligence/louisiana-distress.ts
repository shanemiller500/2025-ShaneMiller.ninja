// Louisiana distressed-property records (Phase L3): categories, sources, normalizers and official portal links.
// Only publisher records with a geographic position are mapped. Rights gate through LA_SOURCES (louisiana-sources.ts):
// cleared sources are live in production; pending ones are queried only in local preview (LAND_LA_PREVIEW_SOURCES).
// Nothing here is an offer: tax delinquency, code violations and adjudication do not mean a property is for sale, and
// historical records stay labelled historical. Owner names, mailing addresses and free-text notes are never requested.
// Pure and client-safe.
import type { LaSourceId } from "./louisiana-sources";

export const LA_DISTRESS_CATEGORIES = {
  tax_sale: { label: "Tax sales", one: "Tax sale", short: "TS", color: "#f59e0b", shape: "diamond", about: "Parish tax sales (tax lien certificate sales since 2026-01-01)." },
  foreclosure: { label: "Foreclosures", one: "Foreclosure", short: "FC", color: "#fb7185", shape: "diamond", about: "Sheriff's sales after executory or ordinary process." },
  adjudicated: { label: "Adjudicated properties", one: "Adjudicated property", short: "AJ", color: "#c084fc", shape: "square", about: "Property adjudicated to a parish or city after an unsold tax sale." },
  vacant: { label: "Vacant properties", one: "Vacant property", short: "VA", color: "#94a3b8", shape: "circle", about: "Properties a government records as vacant." },
  blighted: { label: "Blighted properties", one: "Blighted property", short: "BL", color: "#fb923c", shape: "circle", about: "Code enforcement (blight and property maintenance) cases." },
  condemned: { label: "Condemned properties", one: "Condemned property", short: "CN", color: "#ef4444", shape: "square", about: "Condemnation and demolition orders for unsafe structures." },
  surplus: { label: "Government surplus", one: "Government property", short: "GS", color: "#2dd4bf", shape: "circle", about: "Publicly owned property a government lists or records." },
  land_bank: { label: "Land bank properties", one: "Land bank property", short: "LB", color: "#38bdf8", shape: "square", about: "Redevelopment-authority (land bank) inventory and holds." },
} as const;
export type LaDistressCategory = keyof typeof LA_DISTRESS_CATEGORIES;
export const LA_DISTRESS_CATEGORY_IDS = Object.keys(LA_DISTRESS_CATEGORIES) as LaDistressCategory[];

/** current: the source lists it as open/active in a recent release; historical: closed, completed or a stale release. */
export type LaDistressTemporal = "current" | "historical" | "unknown";
export type LaDistressSourceId = "ebr-adjudicated" | "ebr-condemnations" | "nola-code-enforcement" | "shreveport-adjudicated" | "bossier-adjudicated" | "nora-listings" | "bbr-on-hold" | "monroe-adjudicated" | "monroe-city-owned";

export type LaDistressRecord = {
  id: string; sourceId: LaDistressSourceId; category: LaDistressCategory; temporal: LaDistressTemporal;
  /** What the record is, in plain words. */
  classification: string;
  /** The publisher's own status text. */
  status: string;
  caseId: string; idLabel: string; address: string; parish: string;
  location: [number, number];
  dates: { label: string; value: string }[];
  /** Published amounts only, each with its meaning; never an estimate of value. */
  amounts: { label: string; value: number }[];
  /** Published auction details; null when the source publishes none. */
  auction: { date: string; detail: string } | null;
  authority: string; sourceUrl: string; recordUrl: string;
  /** When this app read the record from the source (ISO). */
  verifiedAt: string;
  /** The source's own last update, when it states one (YYYY-MM-DD). */
  sourceUpdated: string;
  limitations: string;
  /** Polygon from the source, when the source maps the parcel itself (used for exact parcel matching). */
  geometry?: GeoJSON.Polygon | GeoJSON.MultiPolygon;
};

type Row = Record<string, unknown>;
export type LaDistressSource = {
  id: LaDistressSourceId; label: string; rights: LaSourceId; authority: string; parish: string; fips: string;
  /** Prefilter box [w, s, e, n]. */
  bbox: [number, number, number, number];
  categories: LaDistressCategory[];
  kind: "socrata" | "arcgis";
  /** Socrata domain + dataset, or ArcGIS layer URL. */
  domain?: string; dataset?: string; url?: string;
  /** Socrata $select or ArcGIS outFields: non-personal columns only. */
  fields: string; geometryField?: string; where?: string;
  geometry: "point" | "polygon";
  sourceUrl: string; records: number; updated: string;
  normalize: (row: Row, location: [number, number], verifiedAt: string) => Omit<LaDistressRecord, "location" | "verifiedAt" | "sourceId" | "authority" | "sourceUrl" | "parish" | "sourceUpdated"> | null;
};

const t = (value: unknown) => value == null ? "" : String(value).replace(/\s+/g, " ").trim();
const num = (value: unknown) => { const n = Number(String(value ?? "").replace(/[$,]/g, "")); return value == null || value === "" || !Number.isFinite(n) ? null : n; };
export const laDay = (value: unknown) => {
  const n = typeof value === "number" ? value : null;
  if (n != null && n > 100000) { const d = new Date(n); return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : ""; }
  const s = t(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const us = s.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  return us ? `${us[3]}-${us[1]}-${us[2]}` : "";
};
const dates = (...pairs: [string, unknown][]) => pairs.map(([label, value]) => ({ label, value: laDay(value) })).filter((d) => d.value);
/** EBR publishes "000-0000-0" when a parcel has no assessment number. */
const realAssessment = (value: unknown) => { const s = t(value); return /^0{3}-0{4}-0$/.test(s) ? "" : s; };
const year = (value: unknown) => { const n = num(value); return n && n >= 1900 && n <= 2100 ? String(n) : ""; };
/** A release older than this is labelled historical even when its rows say "open". */
export const LA_DISTRESS_STALE_DAYS = 400;
export const staleRelease = (updated: string, now = new Date()) => !updated || now.getTime() - Date.parse(`${updated}T00:00:00Z`) > LA_DISTRESS_STALE_DAYS * 86400000;

const ADJUDICATED_NOTE = "Adjudicated property passed to the government after an unsold tax sale. It is not automatically for sale: acquisition follows the government's adjudicated-property process, and former owners can have redemption rights. A title review is needed.";
const CONDEMNED_OPEN = /^(CONDEMNED|FOLLOW UP|TITLE\/PAO HOLD|PERMIT ISSUED|WORK ORDER ISSUED|RESCISSION STARTED)/i;
const CONDEMNED_CLOSED = /^(DEMOLISHED|CONDEMNATION RESCINDED|CLOSED|NOT CONDEMNABLE)/i;

export const LA_DISTRESS_SOURCES: LaDistressSource[] = [
  { id: "ebr-adjudicated", label: "East Baton Rouge adjudicated parcels", rights: "ebr-open-data", authority: "East Baton Rouge Parish Assessor / City-Parish (data.brla.gov)", parish: "East Baton Rouge", fips: "22033",
    bbox: [-91.317, 30.312, -90.844, 30.72], categories: ["adjudicated"], kind: "socrata", domain: "data.brla.gov", dataset: "shrr-fsqq", geometryField: "the_geom",
    // Owner and the legal description are never requested.
    fields: "assessment_num,prono,status,sale_year,subdivision,lot,block,the_geom", geometry: "polygon", sourceUrl: "https://data.brla.gov/d/shrr-fsqq", records: 4527, updated: "2026-05-06",
    normalize: (r) => ({ id: `ebr-adjudicated:${realAssessment(r.assessment_num) || t(r.prono)}`, category: "adjudicated", temporal: "current",
      classification: "Adjudicated to the City-Parish for unpaid taxes", status: t(r.status) === "AJ" ? "Adjudicated (AJ)" : t(r.status) || "Adjudicated",
      caseId: realAssessment(r.assessment_num) || t(r.prono), idLabel: realAssessment(r.assessment_num) ? "Assessment number" : "Property number (no assessment number published)", address: [t(r.subdivision) && `${t(r.subdivision)} subdivision`, t(r.lot) && `lot ${t(r.lot)}`, t(r.block) && `block ${t(r.block)}`].filter(Boolean).join(", "),
      dates: year(r.sale_year) ? [{ label: "Tax sale year", value: year(r.sale_year) }] : [], amounts: [], auction: null, recordUrl: "https://data.brla.gov/d/shrr-fsqq",
      limitations: `${ADJUDICATED_NOTE} The list is the parish's published release; outstanding taxes are not published with it.` }) },
  { id: "ebr-condemnations", label: "Baton Rouge condemnations and demolitions", rights: "ebr-open-data", authority: "City-Parish Department of Development, Blight / Condemnations (data.brla.gov)", parish: "East Baton Rouge", fips: "22033",
    bbox: [-91.317, 30.312, -90.844, 30.72], categories: ["condemned"], kind: "socrata", domain: "data.brla.gov", dataset: "uu23-j77y", geometryField: "the_geom", where: "status IS NULL OR status != 'DELETED'",
    // The free-text notes column is never requested.
    fields: "id,street_address,status,date_condemned,order_date,order_number,date_introduced,demolition_cost,blight_court_number,lastmod_date,the_geom", geometry: "point", sourceUrl: "https://data.brla.gov/d/uu23-j77y", records: 1168, updated: "2026-10-02",
    normalize: (r) => {
      const status = t(r.status);
      const temporal: LaDistressTemporal = CONDEMNED_OPEN.test(status) ? "current" : CONDEMNED_CLOSED.test(status) ? "historical" : "unknown";
      const cost = num(r.demolition_cost);
      return { id: `ebr-condemnations:${t(r.id)}`, category: "condemned", temporal,
        classification: /^DEMOLISHED/i.test(status) ? "Demolished after condemnation" : /RESCIND/i.test(status) ? "Condemnation rescinded" : "Condemned structure (unsafe or blighted)",
        status: status || "Status not published", caseId: t(r.blight_court_number) || t(r.order_number) || t(r.id), idLabel: t(r.blight_court_number) ? "Blight court number" : t(r.order_number) ? "Order number" : "Record ID",
        address: t(r.street_address), dates: dates(["Condemned", r.date_condemned], ["Introduced to council", r.date_introduced], ["Order date", r.order_date], ["Record updated", r.lastmod_date]),
        amounts: cost && cost > 0 ? [{ label: "Published demolition cost (city record; not an amount owed unless liened)", value: cost }] : [], auction: null, recordUrl: "https://data.brla.gov/d/uu23-j77y",
        limitations: "A condemnation is a safety order on a structure, not a sale. Demolished and rescinded records are historical. Liens for demolition costs are recorded with the Clerk of Court and are not shown." };
    } },
  { id: "nola-code-enforcement", label: "New Orleans code enforcement (blight) cases", rights: "nola-open-data", authority: "City of New Orleans, Code Enforcement (data.nola.gov)", parish: "Orleans", fips: "22071",
    bbox: [-90.141, 29.866, -89.625, 30.199], categories: ["blighted"], kind: "socrata", domain: "data.nola.gov", dataset: "8pqz-ftzc", geometryField: "pointlocation",
    fields: "caseid,caseno,o_c,stage,keystatus,statdate,casefiled,initinspection,prevhearingdate,nexthearingdate,unpaidfees,geoaddress,geopin,pointlocation", geometry: "point", sourceUrl: "https://data.nola.gov/d/8pqz-ftzc", records: 44861, updated: "2026-11-30",
    normalize: (r) => {
      const open = /^open$/i.test(t(r.o_c)), fees = num(r.unpaidfees);
      return { id: `nola-code-enforcement:${t(r.caseid) || t(r.caseno)}`, category: "blighted", temporal: open ? "current" : /^closed$/i.test(t(r.o_c)) ? "historical" : "unknown",
        classification: "Code enforcement (blight) case", status: [t(r.o_c), t(r.stage)].filter(Boolean).join(" · ") || "Status not published",
        caseId: t(r.caseno), idLabel: "Case number", address: t(r.geoaddress),
        dates: dates(["Case filed", r.casefiled], ["First inspection", r.initinspection], ["Previous hearing", r.prevhearingdate], ["Next hearing", r.nexthearingdate], ["Status date", r.statdate]), amounts: fees && fees > 0 ? [{ label: "Published unpaid code enforcement fees", value: fees }] : [], auction: null,
        recordUrl: "https://data.nola.gov/d/8pqz-ftzc",
        limitations: `${t(r.keystatus) ? `${t(r.keystatus)} ` : ""}A code enforcement case is not a sale. Judgments can lead to liens or, separately, to a city lien-foreclosure sale; this record does not show either.` };
    } },
  // Pending (no licence stated): local preview only.
  { id: "shreveport-adjudicated", label: "Shreveport adjudicated property", rights: "shreveport-gis", authority: "City of Shreveport", parish: "Caddo", fips: "22017",
    bbox: [-94.043, 32.31, -93.6, 33.02], categories: ["adjudicated"], kind: "arcgis", url: "https://services3.arcgis.com/cEsSI6IR59h5UGE4/arcgis/rest/services/AdjudicatedProperty/FeatureServer/0",
    // OWNER, MAIL_ADDRESS and LEGAL_DESCRIPTION are never requested.
    fields: "OBJECTID,GEOG_NUMBER,PROP_ADDRESS,TOWN_TAX,ADJUDICATED", where: "ADJUDICATED='Y'", geometry: "polygon", sourceUrl: "https://services3.arcgis.com/cEsSI6IR59h5UGE4/arcgis/rest/services/AdjudicatedProperty/FeatureServer/0", records: 5838, updated: "2025-06-27",
    normalize: (r) => ({ id: `shreveport-adjudicated:${t(r.GEOG_NUMBER) || t(r.OBJECTID)}`, category: "adjudicated", temporal: staleRelease("2025-06-27") ? "historical" : "current",
      classification: "Adjudicated property (city list)", status: t(r.TOWN_TAX) || "Adjudicated", caseId: t(r.GEOG_NUMBER), idLabel: "Geographic number", address: t(r.PROP_ADDRESS),
      dates: [], amounts: [], auction: null, recordUrl: "", limitations: `${ADJUDICATED_NOTE} City layer last edited 2025-06-27.` }) },
  { id: "bossier-adjudicated", label: "Bossier City adjudicated property", rights: "bossier-city-gis", authority: "City of Bossier City Engineering", parish: "Bossier", fips: "22015",
    bbox: [-93.82, 32.43, -93.6, 32.65], categories: ["adjudicated"], kind: "arcgis", url: "https://services1.arcgis.com/jh7pbmmfSzUSNziy/arcgis/rest/services/Adjudicated_Property/FeatureServer/1",
    // Name and notes are never requested.
    fields: "OBJECTID,Type,AsessNo,Jurisdiction,Address,Import_Date", geometry: "polygon", sourceUrl: "https://services1.arcgis.com/jh7pbmmfSzUSNziy/arcgis/rest/services/Adjudicated_Property/FeatureServer/1", records: 157, updated: "2026-11-30",
    normalize: (r) => ({ id: `bossier-adjudicated:${t(r.AsessNo) || t(r.OBJECTID)}`, category: "adjudicated", temporal: "current", classification: "Adjudicated property (city list)", status: t(r.Type) === "A" ? "Adjudicated (A)" : t(r.Type) || "Adjudicated",
      caseId: t(r.AsessNo), idLabel: "Assessment number", address: t(r.Address), dates: dates(["Imported", r.Import_Date]), amounts: [], auction: null, recordUrl: "", limitations: ADJUDICATED_NOTE }) },
  { id: "nora-listings", label: "NORA available properties", rights: "nora", authority: "New Orleans Redevelopment Authority", parish: "Orleans", fips: "22071",
    bbox: [-90.141, 29.866, -89.625, 30.199], categories: ["land_bank"], kind: "arcgis", url: "https://gis.nola.gov/arcgis/rest/services/apps/NORA/MapServer/0",
    // The layer holds no personal fields; its query rejects explicit field lists, so all fields are read and only these are kept.
    fields: "*", geometry: "point", sourceUrl: "https://gis.nola.gov/arcgis/rest/services/apps/NORA/MapServer/0", records: 207, updated: "",
    normalize: (r) => { const price = num(r.PRICE); return { id: `nora-listings:${t(r.ASSET_ID) || t(r.OBJECTID)}`, category: "land_bank", temporal: "unknown", classification: "Redevelopment authority listing", status: t(r.DESCR).slice(0, 120) || "Listed",
      caseId: t(r.ASSET_ID), idLabel: "NORA asset ID", address: t(r.REF_ADDRES), dates: dates(["Listing updated", r.D_Update]), amounts: price && price > 0 ? [{ label: "Published asking price", value: price }] : [], auction: null, recordUrl: "",
      limitations: "A NORA listing is an offer under NORA's own programme rules and may have closed; confirm with NORA. The listing date is the publisher's." }; } },
  { id: "bbr-on-hold", label: "Build Baton Rouge properties on hold", rights: "build-baton-rouge", authority: "Build Baton Rouge (East Baton Rouge Redevelopment Authority)", parish: "East Baton Rouge", fips: "22033",
    bbox: [-91.317, 30.312, -90.844, 30.72], categories: ["land_bank"], kind: "arcgis", url: "https://services.arcgis.com/KYvXadMcgf0K1EzK/arcgis/rest/services/Properties_on_Hold/FeatureServer/0",
    // Owner and owner address fields are never requested.
    fields: "ID,ASSESSMENT_NUM,PHYSICAL_ADDRESS,STATUS,SALE_YEAR", geometry: "polygon", sourceUrl: "https://services.arcgis.com/KYvXadMcgf0K1EzK/arcgis/rest/services/Properties_on_Hold/FeatureServer/0", records: 243, updated: "2025-07-25",
    normalize: (r) => ({ id: `bbr-on-hold:${t(r.ASSESSMENT_NUM) || t(r.ID)}`, category: "land_bank", temporal: staleRelease("2025-07-25") ? "historical" : "current", classification: "Adjudicated property on hold for Build Baton Rouge", status: t(r.STATUS) || "On hold",
      caseId: t(r.ASSESSMENT_NUM), idLabel: "Assessment number", address: t(r.PHYSICAL_ADDRESS), dates: year(r.SALE_YEAR) ? [{ label: "Tax sale year", value: year(r.SALE_YEAR) }] : [], amounts: [], auction: null, recordUrl: "",
      limitations: "Properties Build Baton Rouge does not own but has on hold with the Sheriff's Office; not an offer. Layer last edited 2025-07-25." }) },
  { id: "monroe-adjudicated", label: "Monroe adjudicated property (2020)", rights: "monroe-gis", authority: "City of Monroe", parish: "Ouachita", fips: "22073",
    bbox: [-92.2, 32.44, -92.0, 32.6], categories: ["adjudicated"], kind: "arcgis", url: "https://services7.arcgis.com/MwglueBMxIOHOjKe/arcgis/rest/services/City_Properties/FeatureServer/2",
    fields: "OBJECTID,PIN,Tax_Status,Street_Num,Street_Nam,Deed_Date", geometry: "polygon", sourceUrl: "https://services7.arcgis.com/MwglueBMxIOHOjKe/arcgis/rest/services/City_Properties/FeatureServer", records: 270, updated: "2021-06-29",
    normalize: (r) => ({ id: `monroe-adjudicated:${t(r.PIN) || t(r.OBJECTID)}`, category: "adjudicated", temporal: "historical", classification: "Adjudicated property (2020 city list)", status: t(r.Tax_Status) || "Adjudicated",
      caseId: t(r.PIN), idLabel: "Parcel PIN", address: [t(r.Street_Num), t(r.Street_Nam)].filter(Boolean).join(" "), dates: dates(["Deed date", r.Deed_Date]), amounts: [], auction: null, recordUrl: "", limitations: `${ADJUDICATED_NOTE} 2020 list, last edited 2021; current status is unknown.` }) },
  { id: "monroe-city-owned", label: "Monroe city-owned property (2021)", rights: "monroe-gis", authority: "City of Monroe", parish: "Ouachita", fips: "22073",
    bbox: [-92.2, 32.44, -92.0, 32.6], categories: ["surplus"], kind: "arcgis", url: "https://services7.arcgis.com/MwglueBMxIOHOjKe/arcgis/rest/services/City_Properties/FeatureServer/1",
    fields: "OBJECTID,PIN,Tax_Status,Street_Num,Street_Nam,Deed_Date", geometry: "polygon", sourceUrl: "https://services7.arcgis.com/MwglueBMxIOHOjKe/arcgis/rest/services/City_Properties/FeatureServer", records: 748, updated: "2021-06-29",
    normalize: (r) => ({ id: `monroe-city-owned:${t(r.PIN) || t(r.OBJECTID)}`, category: "surplus", temporal: "historical", classification: "City-owned property (not a surplus listing)", status: t(r.Tax_Status) || "City-owned",
      caseId: t(r.PIN), idLabel: "Parcel PIN", address: [t(r.Street_Num), t(r.Street_Nam)].filter(Boolean).join(" "), dates: dates(["Deed date", r.Deed_Date]), amounts: [], auction: null, recordUrl: "", limitations: "Public ownership in 2021; the city has not listed these as surplus. Availability is unknown." }) },
];
export const laDistressSource = (id: string) => LA_DISTRESS_SOURCES.find((s) => s.id === id);

// ---------------------------------------------------------------------------------------------------------------------
// Official portals for categories no source publishes as open map data. Outbound links only (checked 2026-11-30).

export type LaPortalLink = { label: string; url: string };
export const LA_DISTRESS_PORTALS: Record<LaDistressCategory, LaPortalLink[]> = {
  tax_sale: [
    { label: "Louisiana Tax Commission (tax sale law and parish tax collectors)", url: "https://www.latax.state.la.us/" },
    { label: "Louisiana Sheriffs' Association (sheriffs are ex officio parish tax collectors)", url: "https://www.lsa.org/" },
  ],
  foreclosure: [
    { label: "Louisiana Sheriffs' Association: find the parish sheriff's sales page", url: "https://www.lsa.org/" },
    { label: "HUD Home Store: HUD-owned homes for sale", url: "https://www.hudhomestore.gov/" },
  ],
  adjudicated: [{ label: "Louisiana Tax Commission", url: "https://www.latax.state.la.us/" }],
  vacant: [],
  blighted: [],
  condemned: [],
  surplus: [{ label: "U.S. GSA Real Estate Sales (federal surplus property)", url: "https://realestatesales.gov/" }],
  land_bank: [],
};
/** Parish programmes with a verified official page (checked 2026-11-30). */
export const LA_PARISH_PORTALS: Record<string, LaPortalLink[]> = {
  "22033": [
    { label: "Build Baton Rouge (adjudicated property and land bank)", url: "https://buildbatonrouge.org/" },
    { label: "East Baton Rouge Sheriff's Office (sheriff's sales and tax collection)", url: "https://www.ebrso.org/" },
  ],
  "22071": [{ label: "City of New Orleans Code Enforcement", url: "https://www.nola.gov/code-enforcement/" }],
  "22051": [{ label: "Jefferson Parish Sheriff's Office (sheriff's sales and tax collection)", url: "https://www.jpso.com/" }],
  "22017": [{ label: "Caddo Parish Sheriff's Office (sheriff's sales and tax collection)", url: "https://www.caddosheriff.org/" }],
};
export const LA_DISTRESS_NOT_AN_OFFER = "Distress records are government case and tax records. They are not listings and do not show that a property is available to buy.";

// ---------------------------------------------------------------------------------------------------------------------
// Geometry helpers (pure)

/** Area-weighted centroid of the largest ring, a stable marker position for a parcel polygon. */
export function polygonLabelPoint(geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon): [number, number] | null {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  let best: [number, number] | null = null, bestArea = -1;
  for (const polygon of polygons) {
    const ring = polygon[0]; if (!ring || ring.length < 4) continue;
    // Relative to the first vertex: raw longitudes and latitudes lose precision in the cross products.
    const [ox, oy] = ring[0];
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < ring.length - 1; i++) { const x0 = ring[i][0] - ox, y0 = ring[i][1] - oy, x1 = ring[i + 1][0] - ox, y1 = ring[i + 1][1] - oy; const f = x0 * y1 - x1 * y0; a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f; }
    if (Math.abs(a) < 1e-16) continue;
    if (Math.abs(a) > bestArea) { bestArea = Math.abs(a); best = [ox + cx / (3 * a), oy + cy / (3 * a)]; }
  }
  return best;
}

/** GeoJSON points for the map. Records stay in client state; features carry only ids and styling fields. */
export function laDistressGeoJSON(records: LaDistressRecord[], visible: Partial<Record<LaDistressCategory, boolean>>, selectedId = ""): GeoJSON.FeatureCollection {
  return { type: "FeatureCollection", features: records.filter((r) => visible[r.category]).map((r) => ({ type: "Feature", geometry: { type: "Point", coordinates: r.location },
    properties: { recordId: r.id, category: r.category, temporal: r.temporal, icon: `la-distress-${r.category}${r.temporal === "current" ? "" : "-muted"}`, selected: r.id === selectedId } })) };
}
