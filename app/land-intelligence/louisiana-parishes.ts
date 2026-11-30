// Louisiana parish parcel registry: all 64 parish identities with an evidenced coverage state, and the reviewed
// parish parcel services (docs/land-intelligence/LOUISIANA_DATA_SOURCE_INVENTORY.md, LOUISIANA_PHASE1.md).
// Louisiana has no statewide parcel layer, so each parish service is pinned here after a live check. Nothing for
// Louisiana is found by catalog search: consultants' copies, test accounts and Regrid-derived layers look official there.
//
// Rights. "cleared": the publisher licenses reuse (decision D1, 2026-11-29). "unlicensed": the publisher's own official
// layer is public but states no reuse licence; by the site owner's decision of 2026-11-30 it is shown in full (owner of
// record included), always labelled "official parish data shown without a stated reuse licence; not endorsed by the
// parish", while permission requests are pending. "pending": not shown; queried locally only when
// LAND_LA_PREVIEW_PARISHES lists the parish. Mailing addresses, contact fields and transaction lists are never requested.
//
// Pure and client-safe. Server-only behaviour (the preview flag) reads `env`, which defaults to process.env.

export type LaBounds = [number, number, number, number];
export type ParishCoverage = "active" | "pending" | "restricted" | "failed" | "unverified" | "copy_only" | "none";
export type LaRights = { status: "cleared" | "unlicensed" | "pending"; basis: string; attribution: string; evidenceUrl: string; reviewed: string };
export type LaParish = { fips: string; name: string; bbox: LaBounds; coverage: Exclude<ParishCoverage, "active" | "pending"> | "source"; note: string };

/** Field names in one parish layer. Every field listed here is requested; none holds a mailing address or contact detail. */
export type LaFieldMap = {
  /** Parcel identifier fields in priority order, and what the parish calls the identifier. */
  id: string[]; idLabel: string;
  assessment?: string;
  /** Street fields joined with spaces (house number, street name). */
  address?: string[]; city?: string; zip?: string;
  acres?: string;
  zoning?: string[]; landUse?: string[];
  /** Shown only for cleared sources (D2). */
  owner?: string[];
  market?: string; assessed?: string; land?: string; improvements?: string; lot?: string; homestead?: string; taxable?: string; taxesOwed?: string;
  legal?: string; subdivision?: string; lotNo?: string; block?: string;
  saleYear?: string; salePrice?: string; saleDate?: string; saleQualified?: string; book?: string; page?: string; deed?: string;
  status?: string; yearBuilt?: string; livingArea?: string;
  /** Record link: a field holding a URL (scheme added when missing). */
  recordUrl?: string;
  received?: string;
  /** Further published facts shown as labelled rows in the property record. */
  extra?: [string, string][];
};

export type LaParcelSource = {
  id: `la-${string}`; state: "Louisiana"; fips: string; parish: string; bounds: LaBounds;
  url: string; source: string; oid: string;
  /** Fields for the map (light). `detailFields` adds the property record fields. */
  fields: string; detailFields: string;
  map: LaFieldMap; rights: LaRights;
  /** Verified 2026-11-29 with returnCountOnly. */
  records: number;
  /** Known publisher caveats, shown with the record. */
  caution?: string;
};

// ---------------------------------------------------------------------------------------------------------------------
// The 64 parishes. Bounding boxes: Census TIGERweb State_County layer 1 (2026-11-29), rounded outward to 0.001°.
// Boxes are a cheap prefilter (they include water); a parcel's parish comes from the parish's own layer.

const P = (fips: string, name: string, bbox: LaBounds, coverage: LaParish["coverage"], note: string): LaParish => ({ fips, name, bbox, coverage, note });
const NONE = "No public parcel service was found for this parish (ArcGIS Online catalog and known parish GIS hosts, checked 2026-11-29). The assessor may publish through a web search site only.";
const TOKEN = "The parish's parcel layer sits on a shared assessor-vendor server that requires a login token (checked 2026-11-29). Restricted services are not used.";
export const LA_PARISHES: LaParish[] = [
  P("22001", "Acadia", [-92.633, 30.049, -92.141, 30.482], "source", ""),
  P("22003", "Allen", [-93.132, 30.423, -92.582, 30.899], "unverified", "Public copies exist (a vendor-hosted reference map and a consultant's copy), but the publisher and licence are unclear, so none is used."),
  P("22005", "Ascension", [-91.107, 30.062, -90.631, 30.347], "failed", "The parish GIS server returned a web page instead of data (2026-11-29). The parish's public layer holds subdivision lots, not tax parcels; tax parcels exist only as consultants' copies."),
  P("22007", "Assumption", [-91.26, 29.626, -90.885, 30.082], "restricted", "Only consultants' copies exist, one behind a login token. They are not used."),
  P("22009", "Avoyelles", [-92.281, 30.848, -91.677, 31.344], "restricted", TOKEN),
  P("22011", "Beauregard", [-93.742, 30.402, -92.976, 30.884], "none", NONE),
  P("22013", "Bienville", [-93.429, 32.147, -92.773, 32.586], "unverified", "A 2018 parcel copy with an unknown publisher exists; it is not used."),
  P("22015", "Bossier", [-93.846, 32.235, -93.372, 33.02], "restricted", TOKEN),
  P("22017", "Caddo", [-94.043, 32.195, -93.462, 33.02], "restricted", TOKEN),
  P("22019", "Calcasieu", [-93.766, 30.038, -92.887, 30.491], "source", ""),
  P("22021", "Caldwell", [-92.313, 31.927, -91.867, 32.278], "none", NONE),
  P("22023", "Cameron", [-93.93, 29.527, -92.614, 30.053], "unverified", "A 2023 parcel copy with an unclear publisher exists; it is not used."),
  P("22025", "Catahoula", [-92.024, 31.221, -91.535, 31.972], "failed", "The vendor-hosted parcel service returned a web page instead of data (2026-11-29)."),
  P("22027", "Claiborne", [-93.239, 32.584, -92.724, 33.019], "none", NONE),
  P("22029", "Concordia", [-91.868, 30.97, -91.378, 31.762], "none", NONE),
  P("22031", "De Soto", [-94.043, 31.844, -93.353, 32.346], "none", NONE),
  P("22033", "East Baton Rouge", [-91.317, 30.312, -90.844, 30.72], "source", ""),
  P("22035", "East Carroll", [-91.458, 32.537, -91.002, 33.006], "none", NONE),
  P("22037", "East Feliciana", [-91.321, 30.649, -90.825, 31], "source", ""),
  P("22039", "Evangeline", [-92.634, 30.48, -92.172, 31.002], "restricted", "The assessor's public-view layers require a login token (checked 2026-11-29)."),
  P("22041", "Franklin", [-91.934, 31.871, -91.45, 32.406], "none", NONE),
  P("22043", "Grant", [-92.974, 31.388, -92.196, 31.798], "restricted", TOKEN),
  P("22045", "Iberia", [-92.046, 29.358, -91.222, 30.123], "failed", "The parish GIS server's security certificate does not match its address (2026-11-29), so it was not read."),
  P("22047", "Iberville", [-91.702, 30.025, -91.019, 30.498], "restricted", TOKEN),
  P("22049", "Jackson", [-92.822, 32.146, -92.311, 32.497], "none", NONE),
  P("22051", "Jefferson", [-90.281, 29.094, -89.899, 30.19], "source", ""),
  P("22053", "Jefferson Davis", [-93.132, 30.037, -92.583, 30.489], "none", NONE),
  P("22055", "Lafayette", [-92.285, 30.037, -91.905, 30.382], "source", ""),
  P("22057", "Lafourche", [-91.007, 28.995, -89.999, 29.922], "unverified", "A 2020 parcel copy is held by a levee district, not the assessor; publisher and licence unclear, not used."),
  P("22059", "LaSalle", [-92.385, 31.323, -92.005, 31.928], "none", NONE),
  P("22061", "Lincoln", [-92.881, 32.453, -92.415, 32.76], "restricted", TOKEN),
  P("22063", "Livingston", [-90.992, 30.175, -90.473, 30.65], "unverified", "A public assessor-parcel layer holds only 5,541 records (likely partial); the parish government's own service has no parcel polygons."),
  P("22065", "Madison", [-91.558, 32.12, -90.875, 32.563], "none", NONE),
  P("22067", "Morehouse", [-92.086, 32.505, -91.432, 33.008], "none", NONE),
  P("22069", "Natchitoches", [-93.442, 31.346, -92.716, 32.149], "restricted", TOKEN),
  P("22071", "Orleans", [-90.141, 29.866, -89.625, 30.199], "source", ""),
  P("22073", "Ouachita", [-92.416, 32.258, -91.903, 32.723], "source", ""),
  P("22075", "Plaquemines", [-90.076, 28.855, -88.879, 29.905], "copy_only", "Only third-party copies exist (a test account's copy and consultants' copies); they are not used."),
  P("22077", "Pointe Coupee", [-91.824, 30.482, -91.309, 31.02], "none", NONE),
  P("22079", "Rapides", [-92.982, 30.891, -92.072, 31.518], "restricted", TOKEN),
  P("22081", "Red River", [-93.615, 31.887, -93.121, 32.238], "none", NONE),
  P("22083", "Richland", [-92.035, 32.151, -91.431, 32.668], "copy_only", "Only a test account's copy exists; it is not used."),
  P("22085", "Sabine", [-93.883, 31.165, -93.236, 31.846], "none", NONE),
  P("22087", "St. Bernard", [-90.013, 29.617, -88.758, 30.213], "source", ""),
  P("22089", "St. Charles", [-90.55, 29.692, -90.167, 30.164], "none", NONE),
  P("22091", "St. Helena", [-90.912, 30.65, -90.565, 31], "none", NONE),
  P("22093", "St. James", [-90.964, 29.889, -90.642, 30.167], "unverified", "A current parcel view exists, but its publisher is not confirmed; not used."),
  P("22095", "St. John the Baptist", [-90.689, 29.883, -90.154, 30.299], "unverified", "A copy held by a regional planning commission exists; the assessor's own licence is unconfirmed, so it is not used."),
  P("22097", "St. Landry", [-92.494, 30.298, -91.678, 30.85], "copy_only", "Only a test account's copy and a 2020 corridor extract exist; they are not used."),
  P("22099", "St. Martin", [-91.989, 29.699, -91.089, 30.499], "none", NONE),
  P("22101", "St. Mary", [-91.936, 29.239, -91.082, 29.957], "none", NONE),
  P("22103", "St. Tammany", [-90.258, 30.139, -89.495, 30.713], "source", ""),
  P("22105", "Tangipahoa", [-90.568, 30.234, -90.16, 31.001], "source", ""),
  P("22107", "Tensas", [-91.58, 31.733, -91.03, 32.25], "none", NONE),
  P("22109", "Terrebonne", [-91.355, 28.985, -90.376, 29.778], "source", ""),
  P("22111", "Union", [-92.735, 32.58, -92.052, 33.015], "none", NONE),
  P("22113", "Vermilion", [-92.738, 29.481, -91.967, 30.15], "copy_only", "Only a Regrid-derived copy (licensed data) exists; it is not used."),
  P("22115", "Vernon", [-93.579, 30.859, -92.824, 31.365], "failed", "The vendor-hosted parcel service returned a web page instead of data (2026-11-29)."),
  P("22117", "Washington", [-90.348, 30.665, -89.727, 31.005], "none", NONE),
  P("22119", "Webster", [-93.531, 32.41, -93.146, 33.019], "none", NONE),
  P("22121", "West Baton Rouge", [-91.486, 30.322, -91.142, 30.659], "restricted", TOKEN),
  P("22123", "West Carroll", [-91.639, 32.582, -91.261, 33.007], "none", NONE),
  P("22125", "West Feliciana", [-91.75, 30.654, -91.176, 31.045], "none", NONE),
  P("22127", "Winn", [-92.976, 31.708, -92.311, 32.148], "none", NONE),
];

// ---------------------------------------------------------------------------------------------------------------------
// Reviewed parish parcel services. Every URL, ID field and field name was checked live on 2026-11-29.

const REVIEWED = "2026-11-29";
/** Official, public layer with no stated reuse licence: shown and labelled (owner decision 2026-11-30). */
export const UNLICENSED_DECIDED = "2026-11-30";
const UNLICENSED = (publisher: string, evidence: string): Omit<LaRights, "attribution" | "evidenceUrl"> => ({
  status: "unlicensed", reviewed: REVIEWED,
  basis: `${publisher} publishes this official layer publicly (${evidence}) but states no reuse licence. It is shown as official parish data without a stated licence (site owner's decision, ${UNLICENSED_DECIDED}); it is not endorsed by the publisher. Permission to reuse has been requested.`,
});
const parish = (fips: string) => LA_PARISHES.find((item) => item.fips === fips)!;
const S = (fips: string, rest: Omit<LaParcelSource, "id" | "state" | "fips" | "parish" | "bounds" | "fields" | "detailFields"> & { mapFields: string[]; detail: string[] }): LaParcelSource => {
  const { mapFields, detail, ...source } = rest;
  return { ...source, id: `la-${fips}`, state: "Louisiana", fips, parish: parish(fips).name, bounds: parish(fips).bbox, fields: mapFields.join(","), detailFields: Array.from(new Set([...mapFields, ...detail])).join(",") };
};

export const LA_PARCEL_SOURCES: LaParcelSource[] = [
  S("22033", {
    url: "https://maps.brla.gov/gis/rest/services/Cadastral/Tax_Parcel/MapServer/0", source: "East Baton Rouge Parish Assessor (EBRGIS Tax Parcel)", oid: "ID", records: 205820,
    mapFields: ["ID", "ASSESSMENT_NUM", "PRONO", "PHYSICAL_ADDRESS", "STATUS", "SUM_HOMESTEAD_EXEMPTION", "SUM_FAIR_MARKET_VALUE"],
    // SALE_YEAR is not requested: naming it makes this server return no records at all (checked 2026-11-29).
    detail: ["OWNER", "SUBDIVISION", "WARD_SECTION", "LOT", "BLOCK", "LEGAL_DESCRIPTION", "FLOOD_ZONE", "SUM_LOT_VALUE", "SUM_LAND_VALUE", "SUM_IMPROVEMENT_VALUE", "SUM_ASSESSED_VALUE"],
    map: { id: ["ASSESSMENT_NUM", "PRONO"], idLabel: "Assessment number", assessment: "ASSESSMENT_NUM", address: ["PHYSICAL_ADDRESS"], owner: ["OWNER"], market: "SUM_FAIR_MARKET_VALUE", assessed: "SUM_ASSESSED_VALUE", land: "SUM_LAND_VALUE", improvements: "SUM_IMPROVEMENT_VALUE", lot: "SUM_LOT_VALUE", homestead: "SUM_HOMESTEAD_EXEMPTION", legal: "LEGAL_DESCRIPTION", subdivision: "SUBDIVISION", lotNo: "LOT", block: "BLOCK", status: "STATUS", extra: [["PRONO", "PRONO"], ["Ward / section", "WARD_SECTION"], ["Flood zone (assessor field)", "FLOOD_ZONE"]] },
    rights: { status: "cleared", reviewed: REVIEWED, basis: "Published by the City of Baton Rouge–Parish of East Baton Rouge open data portal as \"Tax Parcel\" (dataset ei2c-krsr) under a Public Domain licence, attributed to the EBR Parish Assessor; the map service is the same dataset (205,820 parcels, same fields).", attribution: "Tax parcels: East Baton Rouge Parish Assessor's Office, EBRGIS (Public Domain).", evidenceUrl: "https://data.brla.gov/d/ei2c-krsr" },
    caution: "Updated annually by the Assessor. One assessment can span several parcels (polygons with different addresses share its number and values). No sale price is published (the layer's sale year cannot be read from this service). Status AJ marks adjudicated property (its count, 4,527, equals the Assessor's Adjudicated Parcel dataset).",
  }),
  S("22105", {
    url: "https://tangis.tangipahoa.org/server/rest/services/Cadastral/TaxParcel_A/MapServer/0", source: "Tangipahoa Parish (TanGIS) Tax Parcels", oid: "OBJECTID", records: 76253,
    mapFields: ["OBJECTID", "ASSESSMENT_NO", "PHYSICAL_STREET_ADDR", "PHYSICAL_PSTLCITY", "SUBDIVISION", "last_edited_date"],
    detail: ["OWNER", "TOWNSHIP", "RANGE", "SECTION", "TAX_WARD", "LINK", "PHYSICAL_PSTLZIP5", "DRAINAGE_DISTRICT", "FIRE_PROT_DISTRICT", "GARBAGE_DISTRICT", "LIGHTING_DISTRICT", "MOSQUITO_DISTRICT", "RECREATION_DISTRICT", "ROAD_DISTRICT", "SCHOOL_DISTRICT", "SCHOOL_TAX_DISTRICT"],
    map: { id: ["ASSESSMENT_NO"], idLabel: "Assessment number", assessment: "ASSESSMENT_NO", address: ["PHYSICAL_STREET_ADDR"], city: "PHYSICAL_PSTLCITY", zip: "PHYSICAL_PSTLZIP5", owner: ["OWNER"], subdivision: "SUBDIVISION", recordUrl: "LINK", received: "last_edited_date",
      extra: [["Township / range / section", "TOWNSHIP|RANGE|SECTION"], ["Tax ward", "TAX_WARD"], ["School district", "SCHOOL_DISTRICT"], ["School tax district", "SCHOOL_TAX_DISTRICT"], ["Drainage district", "DRAINAGE_DISTRICT"], ["Fire protection district", "FIRE_PROT_DISTRICT"], ["Road district", "ROAD_DISTRICT"], ["Recreation district", "RECREATION_DISTRICT"], ["Lighting district", "LIGHTING_DISTRICT"], ["Garbage district", "GARBAGE_DISTRICT"], ["Mosquito district", "MOSQUITO_DISTRICT"]] },
    rights: { status: "cleared", reviewed: REVIEWED, basis: "TanGIS states: \"There are no limitations on how the end user may use these data except that they may not be marketed or sold to third parties, and the end user should attribute Tangipahoa Parish as the source.\" Shown with that attribution; never sold or bulk-redistributed.", attribution: "Tax parcels: Tangipahoa Parish (TanGIS) and the Tangipahoa Parish Assessor.", evidenceUrl: "https://www.arcgis.com/home/item.html?id=0e4c88e039514b188399799c27f15f3d" },
    caution: "Updated about every three weeks from Assessor data. Values and sale prices are in a separate TanGIS layer whose licence is not stated, so they are not shown.",
  }),
  S("22071", {
    url: "https://gis.nola.gov/arcgis/rest/services/LGIM/TaxParcelQuery/MapServer/0", source: "City of New Orleans tax parcels (Orleans Parish Assessor data)", oid: "OBJECTID", records: 161893,
    mapFields: ["OBJECTID", "PARCELID", "SITEADDRESS", "USEDSCRP", "CNTASSDVAL"],
    detail: ["OWNERNME1", "OWNERNME2", "TAXBILLID", "CLASSDSCRP", "LNDVALUE", "CNTTXBLVAL", "TOTCNTTXOD", "RESFLRAREA", "RESYRBLT", "LOT", "SQUARE", "LASTUPDATE"],
    map: { id: ["PARCELID"], idLabel: "Parcel ID", address: ["SITEADDRESS"], landUse: ["USEDSCRP", "CLASSDSCRP"], owner: ["OWNERNME1", "OWNERNME2"], assessed: "CNTASSDVAL", land: "LNDVALUE", taxable: "CNTTXBLVAL", taxesOwed: "TOTCNTTXOD", yearBuilt: "RESYRBLT", livingArea: "RESFLRAREA", lotNo: "LOT", block: "SQUARE", received: "LASTUPDATE", extra: [["Tax bill ID", "TAXBILLID"]] },
    rights: { ...UNLICENSED("The City of New Orleans", "the parcel items carry a general-information disclaimer only; the open-data Parcels dataset has no licence, unlike the city's CC0 datasets"), attribution: "Tax parcels: City of New Orleans and the Orleans Parish Assessor.", evidenceUrl: "https://www.arcgis.com/home/item.html?id=273cc01f8dae4765b2924ba5de028c27" },
    caution: "The current assessed value is published as is; its basis (market or assessed percentage) is not stated in the layer.",
  }),
  S("22051", {
    url: "https://jpgis.jeffparish.net/server/rest/services/Parcels/MapServer/0", source: "Jefferson Parish Planning Department parcels", oid: "OBJECTID", records: 155080,
    mapFields: ["OBJECTID", "SITE_ID", "SUBDIVISION", "SQUARE", "LOT", "PRIMARY_ZONING"],
    detail: ["SECTION", "OVERLAY", "FLOOD_ZONE", "BFE", "LEVEE_BUFFER_ZONE", "FRONTAGE"],
    map: { id: ["SITE_ID"], idLabel: "Planning site ID", zoning: ["PRIMARY_ZONING"], subdivision: "SUBDIVISION", lotNo: "LOT", block: "SQUARE", extra: [["Zoning overlay", "OVERLAY"], ["Flood zone (planning field)", "FLOOD_ZONE"], ["Base flood elevation (planning field)", "BFE"], ["Levee buffer zone", "LEVEE_BUFFER_ZONE"], ["Frontage", "FRONTAGE"]] },
    rights: { ...UNLICENSED("Jefferson Parish", "no licence on the service or its catalog item; the layer is described as created for planning purposes"), attribution: "Parcels: Jefferson Parish Planning Department.", evidenceUrl: "https://www.arcgis.com/home/item.html?id=d734a0d056e8447698eb5b4076cc87ba" },
    caution: "Planning layer: no owner, value or site address. Boundaries are general and not survey quality.",
  }),
  S("22019", {
    url: "https://lak-dc-arcgis2.cppj.net/arcgis/rest/services/HubLayers/Parcels/FeatureServer/0", source: "Calcasieu Parish Police Jury parcels", oid: "OBJECTID_12", records: 168029,
    mapFields: ["OBJECTID_12", "PIN", "ASSESSMENT", "PHYSICALAD", "ZONE", "Zn_Descr"],
    detail: ["NAME", "WARD", "ORD_NO"],
    map: { id: ["PIN", "ASSESSMENT"], idLabel: "PIN", assessment: "ASSESSMENT", address: ["PHYSICALAD"], zoning: ["Zn_Descr", "ZONE"], owner: ["NAME"], extra: [["Ward", "WARD"], ["Zoning ordinance", "ORD_NO"]] },
    rights: { ...UNLICENSED("Calcasieu Parish Police Jury", "no licence on the service or its catalog item"), attribution: "Parcels: Calcasieu Parish Police Jury GIS.", evidenceUrl: "https://www.arcgis.com/home/item.html?id=569fd92b26b54edaab1b4e6f573906db" },
  }),
  S("22103", {
    url: "https://services6.arcgis.com/qTudxJc3aZ26vKe6/arcgis/rest/services/STP_Parcels_2025/FeatureServer/0", source: "St. Tammany Parish Assessor 2025 parcels", oid: "OBJECTID", records: 135083,
    mapFields: ["OBJECTID", "REID", "Assessment", "Physical_A", "PARCEL_ID"], detail: ["LegacyID"],
    map: { id: ["Assessment", "REID"], idLabel: "Assessment number", assessment: "Assessment", address: ["Physical_A"], extra: [["Legacy ID", "LegacyID"]] },
    rights: { ...UNLICENSED("The St. Tammany Parish Assessor's Office", "its notice says the data is \"provided as required under the public records law\" and disclaims other uses, but grants no reuse licence"), attribution: "Parcels: St. Tammany Parish Assessor's Office and St. Tammany Parish Government GIS.", evidenceUrl: "https://www.arcgis.com/home/item.html?id=6ab0f5b358f74e0f9be639ca32953316" },
  }),
  S("22073", {
    url: "https://services7.arcgis.com/MwglueBMxIOHOjKe/arcgis/rest/services/Public_Parcels/FeatureServer/0", source: "Ouachita Parish parcels (City of Monroe GIS)", oid: "FID", records: 92073,
    mapFields: ["FID", "Parcel_ID", "RPID"], detail: [],
    map: { id: ["Parcel_ID"], idLabel: "Parcel ID", extra: [["RPID", "RPID"]] },
    rights: { ...UNLICENSED("The City of Monroe GIS", "the service is described as \"Ouachita Parish parcels for public consumption\" without a licence"), attribution: "Parcels: Ouachita Parish, City of Monroe GIS.", evidenceUrl: "https://services7.arcgis.com/MwglueBMxIOHOjKe/arcgis/rest/services/Public_Parcels/FeatureServer" },
    caution: "Boundaries and identifiers only.",
  }),
  S("22109", {
    url: "https://gis.tpcg.org/server/rest/services/Assessor/Parcel/FeatureServer/0", source: "Terrebonne Parish Consolidated Government assessor parcels", oid: "OBJECTID", records: 55544,
    mapFields: ["OBJECTID", "ACCT_NUM", "ACCT_NUMBER", "parishProp", "last_edited_date"], detail: [],
    map: { id: ["ACCT_NUM", "ACCT_NUMBER"], idLabel: "Assessor account", received: "last_edited_date", extra: [["Parish property flag", "parishProp"]] },
    rights: { ...UNLICENSED("Terrebonne Parish Consolidated Government", "no licence on the service; no catalog item registers it"), attribution: "Parcels: Terrebonne Parish Consolidated Government GIS.", evidenceUrl: "https://gis.tpcg.org/server/rest/services/Assessor/Parcel/FeatureServer" },
    caution: "Boundaries and assessor account numbers only.",
  }),
  S("22001", {
    url: "https://services3.arcgis.com/cWVjJ3EL88oVeYPk/arcgis/rest/services/CAMA_Parcels_Public_View/FeatureServer/0", source: "Acadia Parish Assessor parcels (public view)", oid: "OBJECTID", records: 46637,
    mapFields: ["OBJECTID", "PARCEL_NO", "ASSESSMENT_NO", "ACREAGE"], detail: ["primary_owner", "WARD"],
    map: { id: ["PARCEL_NO", "ASSESSMENT_NO"], idLabel: "Parcel number", assessment: "ASSESSMENT_NO", acres: "ACREAGE", owner: ["primary_owner"], extra: [["Ward", "WARD"]] },
    rights: { ...UNLICENSED("The Acadia Parish Assessor", "no licence on the service or its catalog item"), attribution: "Parcels: Acadia Parish Assessor.", evidenceUrl: "https://www.arcgis.com/home/item.html?id=c984dbe1c59c43f999ad038f1bdd7efc" },
    caution: "No site address is published in this layer.",
  }),
  S("22087", {
    url: "https://lucity.sbpg.net/arcgis/rest/services/ComDev/Parcels3/FeatureServer/0", source: "St. Bernard Parish Government parcels", oid: "OBJECTID", records: 21779,
    mapFields: ["OBJECTID", "ParcelNumber", "Address_Number", "Street_Name", "Assessed_Value"],
    detail: ["Owner_Name", "Subdivision", "Lot", "Block", "Section", "Township", "Range", "Legal_Description", "HomesteadValue", "SalesPrice", "SaleDate", "Qualified", "Book", "Page", "DeedNumber", "Ward", "LTCStatus", "hyperlink"],
    map: { id: ["ParcelNumber"], idLabel: "Parcel number", address: ["Address_Number", "Street_Name"], owner: ["Owner_Name"], assessed: "Assessed_Value", homestead: "HomesteadValue", legal: "Legal_Description", subdivision: "Subdivision", lotNo: "Lot", block: "Block", salePrice: "SalesPrice", saleDate: "SaleDate", saleQualified: "Qualified", book: "Book", page: "Page", deed: "DeedNumber", recordUrl: "hyperlink", extra: [["Ward", "Ward"], ["Tax Commission status code", "LTCStatus"], ["Section / township / range", "Section|Township|Range"]] },
    rights: { ...UNLICENSED("St. Bernard Parish Government", "the layer is \"provided for public information only\" with no reuse licence"), attribution: "Parcels: St. Bernard Parish Government GIS.", evidenceUrl: "https://www.arcgis.com/home/item.html?id=7d8d0f1453d347b480fd45fc92fae636" },
    caution: "Some recorded prices are nominal (for example $1,205), so a price is a market sale only where the parish marks it qualified.",
  }),
  S("22037", {
    url: "https://services6.arcgis.com/KLV8PjHx4dhS4u83/arcgis/rest/services/EFAOParcelsPV/FeatureServer/0", source: "East Feliciana Parish Assessor parcels (public view)", oid: "OBJECTID", records: 16776,
    mapFields: ["OBJECTID", "PIN_Number", "Lot_Number"], detail: ["Zone_Reque"],
    map: { id: ["PIN_Number"], idLabel: "PIN", extra: [["Lot", "Lot_Number"], ["Zoning request", "Zone_Reque"]] },
    rights: { ...UNLICENSED("The East Feliciana Parish Assessor", "no licence on the service or its catalog item"), attribution: "Parcels: East Feliciana Parish Assessor.", evidenceUrl: "https://www.arcgis.com/home/item.html?id=c7aba3ae197247debda8d72c05c976db" },
    caution: "Boundaries, PIN and lot only.",
  }),
  S("22055", {
    url: "https://maps.lafayettela.gov/arcgis/rest/services/BaseLayers/LCG_Parcels_withCAMA_Data/MapServer/0", source: "Lafayette Consolidated Government parcels with assessment data", oid: "OBJECTID", records: 117084,
    mapFields: ["OBJECTID", "ASSMT_NUM", "PROPERTY_LOCATION", "LAND_USE_DESC", "PRIMARY_USE", "TOT_ASSESSED_VALUE", "TOT_HOMESTEAD", "last_edited_date"],
    // Mailing-address fields (MAIL_*) and the PROPERTY_TRANSACTIONS list are never requested.
    detail: ["OWNERS", "PARCEL_STATUS", "TAX_DISTRICT", "PROPERTY_TYPE", "PROPERTY_DESCRIPTION", "SUBDIVISION", "SECTION_TOWNSHIP_RANGE", "TOT_TAXABLE_VALUE", "TOT_EXEMPT", "BLD_TYPE_DESCR", "BLD_STYLE_DESC"],
    map: { id: ["ASSMT_NUM"], idLabel: "Assessment number", assessment: "ASSMT_NUM", address: ["PROPERTY_LOCATION"], landUse: ["LAND_USE_DESC", "PRIMARY_USE"], owner: ["OWNERS"],
      assessed: "TOT_ASSESSED_VALUE", taxable: "TOT_TAXABLE_VALUE", homestead: "TOT_HOMESTEAD", legal: "PROPERTY_DESCRIPTION", subdivision: "SUBDIVISION", received: "last_edited_date",
      extra: [["Account status", "PARCEL_STATUS"], ["Property type", "PROPERTY_TYPE"], ["Primary use", "PRIMARY_USE"], ["Tax district", "TAX_DISTRICT"], ["Section / township / range", "SECTION_TOWNSHIP_RANGE"], ["Building type", "BLD_TYPE_DESCR"], ["Building style", "BLD_STYLE_DESC"], ["Exempt value", "TOT_EXEMPT"]] },
    rights: { ...UNLICENSED("Lafayette Consolidated Government", "served from LCG's own GIS server with no licence, terms or copyright text"), attribution: "Parcels and assessment data: Lafayette Consolidated Government and the Lafayette Parish Assessor.", evidenceUrl: "https://maps.lafayettela.gov/arcgis/rest/services/BaseLayers/LCG_Parcels_withCAMA_Data/MapServer/0" },
    caution: "Assessed and taxable values are the Assessor's (Louisiana assesses at a percentage of market value). A parcel can list several site addresses.",
  }),
];

// ---------------------------------------------------------------------------------------------------------------------
// Activation

type Env = Record<string, string | undefined>;
const runtimeEnv = (): Env => (typeof process !== "undefined" && process.env ? process.env : {}) as Env;

/** Parishes enabled for local preview of pending sources. Never honoured on a Vercel production deployment. */
export function laPreviewParishes(env: Env = runtimeEnv()): Set<string> {
  if (env.VERCEL_ENV === "production") return new Set();
  const raw = (env.LAND_LA_PREVIEW_PARISHES ?? "").trim();
  if (!raw) return new Set();
  if (/^all$/i.test(raw)) return new Set(LA_PARCEL_SOURCES.map((source) => source.fips));
  return new Set(raw.split(/[\s,;]+/).map((part) => part.replace(/^la-/i, "")).filter((part) => /^22\d{3}$/.test(part)));
}
export const laSourceCleared = (source: LaParcelSource) => source.rights.status === "cleared";
/** Shown without a stated licence (owner decision 2026-11-30): live, always labelled. */
export const laSourceUnlicensed = (source: LaParcelSource) => source.rights.status === "unlicensed";
/** Served on the public site: licensed, or official-but-unlicensed (labelled). */
export const laSourceLive = (source: LaParcelSource) => laSourceCleared(source) || laSourceUnlicensed(source);
/** A source is queried when live, or when its parish is listed for local preview. */
export function laSourceActive(source: LaParcelSource, env: Env = runtimeEnv()) {
  return laSourceLive(source) || laPreviewParishes(env).has(source.fips);
}
/** Property-record fields to request: owner fields only for live sources (never for local previews). */
export function laDetailFields(source: LaParcelSource) {
  const owner = new Set(laSourceLive(source) ? [] : source.map.owner ?? []);
  return source.detailFields.split(",").filter((field) => !owner.has(field)).join(",");
}
export const laSourceById = (id: string) => LA_PARCEL_SOURCES.find((source) => source.id === id);
export const isLaSource = (source: { id: string }): source is LaParcelSource => source.id.startsWith("la-");
export const isLaKey = (key: string) => /^la-22\d{3}:/.test(key);
/** Why a Louisiana parcel key is refused here (a registered parish whose rights are pending); null when it may be served. */
export function laWithheld(key: string, env: Env = runtimeEnv()): string | null {
  const id = key.split(":")[0];
  const source = isLaKey(key) ? laSourceById(id) : undefined;
  if (!source || laSourceActive(source, env)) return null;
  return `${source.parish} Parish parcels are published by ${source.source}, but their reuse rights are not cleared yet, so the record is not shown here. Use the parish's own site.`;
}
export const parishByName =(name: string) => LA_PARISHES.find((item) => item.name.toLowerCase() === name.trim().toLowerCase().replace(/\s+parish$/, ""));

/** The coverage state a viewer sees for a parish right now (env decides only whether a pending source is previewed). */
export function parishCoverage(fips: string, env: Env = runtimeEnv()): { coverage: ParishCoverage; note: string; source?: LaParcelSource; preview: boolean } {
  const item = LA_PARISHES.find((entry) => entry.fips === fips);
  if (!item) return { coverage: "none", note: "Not a Louisiana parish.", preview: false };
  const source = LA_PARCEL_SOURCES.find((entry) => entry.fips === fips);
  if (!source) return { coverage: item.coverage as ParishCoverage, note: item.note, preview: false };
  if (laSourceCleared(source)) return { coverage: "active", note: source.rights.attribution, source, preview: false };
  if (laSourceUnlicensed(source)) return { coverage: "active", note: `${source.rights.attribution} ${LA_UNLICENSED_LABEL}`, source, preview: false };
  const preview = laPreviewParishes(env).has(fips);
  return { coverage: "pending", note: preview ? `Local preview only: ${source.rights.basis}` : `Parcels are published by ${source.source}, but rights are not yet cleared for display. ${source.rights.basis}`, source, preview };
}

export const LA_COVERAGE_LABELS: Record<ParishCoverage, string> = {
  active: "Connected", pending: "Rights pending", restricted: "Restricted (login)", failed: "Source failed", unverified: "Unverified copy only", copy_only: "Third-party copy only", none: "No public parcels",
};

/** Parishes whose boxes meet a map view, with the coverage line for each that is not connected. */
export function laCoverageNotes([west, south, east, north]: LaBounds, env: Env = runtimeEnv()) {
  return LA_PARISHES.filter(({ bbox }) => west <= bbox[2] && east >= bbox[0] && south <= bbox[3] && north >= bbox[1]).map((item) => {
    const state = parishCoverage(item.fips, env);
    return { fips: item.fips, parish: item.name, coverage: state.coverage, preview: state.preview, label: LA_COVERAGE_LABELS[state.coverage], note: state.note };
  });
}

/** Parishes whose publisher licenses reuse. Client-safe: does not depend on the preview flag. */
export const LA_CLEARED_PARISHES = LA_PARCEL_SOURCES.filter((source) => source.rights.status === "cleared");
/** Every parish shown on the public site: licensed, or official data without a stated licence (labelled). */
export const LA_LIVE_PARISHES = LA_PARCEL_SOURCES.filter(laSourceLive);
/** The label shown wherever unlicensed parish data appears. */
export const LA_UNLICENSED_LABEL = "Official parish data shown without a stated reuse licence; not endorsed by the parish. Verify with the parish before relying on it.";

type CoverageNote = { parish: string; coverage: ParishCoverage; preview: boolean; label: string };
/** One status line for the map: Louisiana parishes in view that are not connected (or are a local preview). */
export function laStatusNote(parishes: CoverageNote[] | undefined) {
  const open = (parishes ?? []).filter((item) => item.coverage !== "active");
  if (!open.length) return "";
  const shown = open.slice(0, 4).map((item) => `${item.parish} Parish: ${item.preview ? "local preview, rights pending" : item.label.toLowerCase()}`);
  return `Louisiana · ${shown.join(" · ")}${open.length > 4 ? ` · ${open.length - 4} more parishes in view` : ""}.`;
}

/** Statewide counts for the coverage summary. */
export function laCoverageSummary(env: Env = runtimeEnv()) {
  const counts = Object.fromEntries(Object.keys(LA_COVERAGE_LABELS).map((key) => [key, 0])) as Record<ParishCoverage, number>;
  let parcels = 0;
  for (const item of LA_PARISHES) { const state = parishCoverage(item.fips, env); counts[state.coverage]++; if (state.coverage === "active" && state.source) parcels += state.source.records; }
  return { parishes: LA_PARISHES.length, counts, activeParcels: parcels };
}

// ---------------------------------------------------------------------------------------------------------------------
// Normalization (pure). parcel-sources.ts adds state, source, category and the durable property ID.

const text = (raw: unknown) => raw == null || String(raw).trim().toLowerCase() === "null" ? "" : String(raw).replace(/\s+/g, " ").trim().replace(/(?:\s*,\s*){2,}/g, "; ").replace(/^[\s,;]+|[\s,;]+$/g, "");
const num = (raw: unknown) => { if (raw == null || raw === "") return null; const n = Number(String(raw).replace(/[$,]/g, "")); return Number.isFinite(n) ? n : null; };
const positive = (raw: unknown) => { const n = num(raw); return n != null && n > 0 ? n : null; };
const first = (a: Record<string, unknown>, fields: string[] = []) => fields.map((field) => text(a[field])).find(Boolean) ?? "";
/** "12.50 AC" → 12.5; plain numbers as published. */
export function laAcres(raw: unknown) { const match = text(raw).match(/^(\d+(?:\.\d+)?)\s*(?:ac(?:res?)?\.?)?$/i); const n = match ? Number(match[1]) : null; return n != null && n > 0 ? n : null; }
const epochDate = (raw: unknown) => { const n = num(raw); if (n == null || n <= 0) return ""; const d = new Date(n); return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : ""; };
/** A URL field, https only (parish links are often stored without a scheme). */
export function laRecordUrl(raw: unknown) {
  const value = text(raw);
  if (!value) return "";
  try { const url = new URL(/^https?:\/\//i.test(value) ? value.replace(/^http:/i, "https:") : `https://${value}`); return url.protocol === "https:" && /\./.test(url.hostname) ? url.href : ""; } catch { return ""; }
}

/** Map-level fields for one parish record. */
export function normalizeLaParcel(source: LaParcelSource, a: Record<string, unknown>) {
  const m = source.map;
  const street = (m.address ?? []).map((field) => text(a[field])).filter(Boolean).join(" ");
  const city = text(m.city ? a[m.city] : "");
  const status = text(m.status ? a[m.status] : "").toUpperCase();
  const homestead = positive(m.homestead ? a[m.homestead] : null);
  return {
    id: first(a, m.id), county: source.parish,
    address: street ? [street, city].filter(Boolean).join(", ") : "",
    acres: m.acres ? laAcres(a[m.acres]) : null,
    zoning: first(a, m.zoning), landUse: first(a, m.landUse),
    ownerType: "", landValue: positive(m.land ? a[m.land] : null), received: m.received ? epochDate(a[m.received]) : "",
    recordUrl: m.recordUrl ? laRecordUrl(a[m.recordUrl]) : "",
    // Louisiana's homestead exemption applies only to an owner-occupied home, so a granted exemption marks a residence.
    categoryHint: homestead ? "residential" as const : undefined,
    status,
    totalValue: positive(m.market ? a[m.market] : null), valueBasis: m.market ? "Assessor fair market value" : "",
  };
}

export type LaDetailExtra = { label: string; value: string };
/** Property-record fields for one parish record (owner only for live sources). */
export function normalizeLaDetail(source: LaParcelSource, a: Record<string, unknown>) {
  const m = source.map, at = (field?: string) => field ? a[field] : undefined;
  const live = laSourceLive(source);
  const owners = live ? Array.from(new Set((m.owner ?? []).map((field) => text(a[field])).filter(Boolean))) : [];
  const saleDate = epochDate(at(m.saleDate)) || text(at(m.saleYear)).replace(/^0+$/, "");
  const price = positive(at(m.salePrice));
  const qualifiedRaw = text(at(m.saleQualified));
  const qualified = m.saleQualified ? qualifiedRaw === "1" || /^(y|yes|true|q)$/i.test(qualifiedRaw) ? true : qualifiedRaw === "0" || /^(n|no|false|u)$/i.test(qualifiedRaw) ? false : null : null;
  const reference = [text(at(m.deed)) && `Deed ${text(at(m.deed))}`, [text(at(m.book)), text(at(m.page))].filter(Boolean).length === 2 ? `Book ${text(at(m.book))} / page ${text(at(m.page))}` : ""].filter(Boolean).join(" · ");
  const extra: LaDetailExtra[] = (m.extra ?? []).map(([label, fields]) => ({ label, value: fields.split("|").map((field) => text(a[field])).filter(Boolean).join(" · ") })).filter((row) => row.value && !/^not districted$/i.test(row.value));
  const status = text(at(m.status)).toUpperCase();
  if (status) extra.unshift({ label: "Assessor status code", value: status === "AJ" ? "AJ: adjudicated property (held by the parish after an unpaid tax sale)" : status });
  return {
    owners, assessmentNumber: text(at(m.assessment)), idLabel: m.idLabel,
    estimatedMarketValue: positive(at(m.market)), assessedTotal: positive(at(m.assessed)), assessedLand: positive(at(m.land)) ?? positive(at(m.lot)),
    assessedImprovements: positive(at(m.improvements)), taxableValue: positive(at(m.taxable)), homesteadValue: positive(at(m.homestead)), taxesOwed: num(at(m.taxesOwed)),
    legalDescription: text(at(m.legal)), subdivision: text(at(m.subdivision)), lot: text(at(m.lotNo)), block: text(at(m.block)),
    yearBuilt: (() => { const y = num(at(m.yearBuilt)); return y && y > 1700 && y <= new Date().getFullYear() ? y : null; })(),
    livingAreaSqft: positive(at(m.livingArea)),
    sale: saleDate || price ? { date: saleDate, price, reference, qualified } : null,
    extra,
  };
}
