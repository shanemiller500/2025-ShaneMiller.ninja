import { SAFETY_RIGHTS } from "./community-safety";
// The unified property inspection: one section list, source rights and jurisdiction coverage shared by Map Inspection
// and the printable report, so the screen and the printout always show the same sections in the same order.
// Client-safe and pure.
import { parcelDisciplineSummary } from "./parcel-analysis";
import type { ParcelInspectionReport } from "./parcel-inspection";
import { COMPOSITE_COUNTIES, COMPOSITE_COVERAGE } from "./colorado-coverage";
import { restrictedPublishersFor } from "./source-rights-guard";
import { LA_COVERAGE_LABELS, laSourceLive, parishByName, parishCoverage } from "./louisiana-parishes";
import { UTAH_LIR_ATTRIBUTION, UTAH_LIR_FILL, UTAH_LIR_MEASURED, utahLirCounty } from "./utah-lir";

export type SectionId = "overview" | "ownership" | "sales" | "listings" | "comparables" | "market" | "engineering" | "feasibility" | "safety";
export type InspectionSection = { id: SectionId; title: string; summary: string; sources: SourceId[]; lazy: boolean };

export const INSPECTION_SECTIONS: InspectionSection[] = [
  { id: "overview", title: "Property overview", summary: "Parcel, address, land use, mapped area and what records exist here", sources: ["statewide-parcels", "la-parish-parcels", "co-addresses"], lazy: false },
  { id: "ownership", title: "Ownership and legal", summary: "Owners, legal description, assessor accounts and values", sources: ["statewide-parcels", "la-parish-parcels", "ugrc-lir", "boulder-assessor", "adams-values", "co-entities"], lazy: false },
  { id: "sales", title: "Sales history", summary: "Recorded sales and deeds with qualification, permits and tax estimate", sources: ["statewide-parcels", "boulder-assessor", "denver-sales", "adams-sales", "douglas-sales", "adams-values"], lazy: false },
  { id: "listings", title: "Listings and market availability", summary: "County listing inventory, days on market, price cuts, value and rent indexes; links to public listing, foreclosure and tax lien searches", sources: ["realtor-inventory", "zillow-research", "listing-links"], lazy: true },
  { id: "comparables", title: "Comparables and valuation", summary: "Qualified nearby sales and a backtested value range; recent recorded sales elsewhere in Colorado", sources: ["boulder-assessor", "denver-sales", "adams-sales", "douglas-sales", "statewide-parcels"], lazy: true },
  { id: "market", title: "Market intelligence", summary: "Census housing, FHFA prices, permits, rates and rents", sources: ["census-acs", "fhfa-hpi", "census-bps", "fred-pmms", "hud-fmr"], lazy: true },
  { id: "engineering", title: "Land and engineering research", summary: "Mapped public records across 12 subject areas", sources: ["federal-gis", "la-public-sources", "utah-public-sources", "ecmc-wells", "usa-structures", "usfs-whp", "dola-districts", "nces-schools"], lazy: false },
  { id: "feasibility", title: "Development feasibility", summary: "Zoning, mapped constraints and scenario calculators", sources: ["zoning", "user-input", "local-permits", "la-public-sources", "blm-notices", "blm-sma"], lazy: true },
  { id: "safety", title: "Community Safety", summary: "Public facilities, reported crime context, traffic history and official registry links", sources: [], lazy: true },
];

export const sectionNumber = (id: SectionId) => INSPECTION_SECTIONS.findIndex((section) => section.id === id) + 1;
export const sectionTitle = (id: SectionId) => `${sectionNumber(id)}. ${INSPECTION_SECTIONS.find((section) => section.id === id)!.title}`;

// ---------------------------------------------------------------------------------------------------------------------
// Rights. A section is displayed or exported only when every source it draws on allows it. Data whose rights are
// unresolved (Boulder) is withheld by the server, so it never reaches the client unless publication is approved.

export type SourceId = "la-parish-parcels" | "la-public-sources" | "fbi-national-2025" | "boulder-crashes" | "boulder-calls" | "milwaukee-crime" | "usfa-fire-2023" | "seattle-crime" | "seattle-calls" | "seattle-mcpp" | "seattle-code" | "denver-crime" | "usgs-structures" | "fars-2023" | "fars-2024" | "fbi-national-2024" | "statewide-parcels" | "boulder-assessor" | "denver-sales" | "adams-sales" | "douglas-sales" | "adams-values" | "co-entities" | "ecmc-wells" | "listings" | "realtor-inventory" | "zillow-research" | "listing-links" | "local-permits" | "blm-notices" | "blm-sma" | "census-acs" | "fhfa-hpi" | "census-bps" | "fred-pmms" | "hud-fmr" | "federal-gis" | "zoning" | "user-input"
  | "ugrc-lir" | "utah-public-sources" | "co-addresses" | "dola-districts" | "usfs-whp" | "csfs-cowra" | "nces-schools" | "usa-structures" | "elpaso-assessor" | "elpaso-gis" | "cos-gis";
export type SourceRights = { label: string; basis: string; display: boolean; export: boolean; attribution?: string; reviewed: string };

export const SOURCE_RIGHTS: Record<SourceId, SourceRights> = {
  ...Object.fromEntries(["fbi-national-2025", "boulder-crashes", "boulder-calls", "milwaukee-crime", "usfa-fire-2023", "seattle-crime", "seattle-calls", "seattle-mcpp", "seattle-code", "denver-crime", "usgs-structures", "fars-2023", "fars-2024", "fbi-national-2024"].map((id) => { const r = SAFETY_RIGHTS[id]; return [id, { label: r.publisher, basis: r.basis, display: r.display, export: r.export, reviewed: r.reviewed, attribution: `${r.publisher}. ${r.termsUrl}` }]; })) as Record<"fbi-national-2025" | "boulder-crashes" | "boulder-calls" | "milwaukee-crime" | "usfa-fire-2023" | "seattle-crime" | "seattle-calls" | "seattle-mcpp" | "seattle-code" | "denver-crime" | "usgs-structures" | "fars-2023" | "fars-2024" | "fbi-national-2024", SourceRights>,
  "statewide-parcels": { label: "Statewide public parcel services (CO, UT, WA, FL, NC, WI)", basis: "Public records published by each state for public use", display: true, export: true, reviewed: "2026-11-01" },
  // Louisiana (LOUISIANA_PHASE1.md): only parish layers whose publisher licenses reuse are served (East Baton Rouge,
  // Public Domain; Tangipahoa, TanGIS terms). Pending parishes are refused by the server outside local preview.
  "la-parish-parcels": { label: "Louisiana parish parcel services (rights-cleared parishes)", basis: "Each parish layer is served only after its publisher's licence is recorded in louisiana-parishes.ts; layers with unresolved rights are not served", display: true, export: true, attribution: "Tax parcels: East Baton Rouge Parish Assessor's Office, EBRGIS (Public Domain); Tangipahoa Parish (TanGIS) and the Tangipahoa Parish Assessor.", reviewed: "2026-11-29" },
  // Louisiana Phase L2: cleared state, city and federal sources (louisiana-sources.ts). Pending ones (SONRIS, CPRA, LDWF,
  // NSI, TanGIS assessments) are gated per finding group and never listed here, so no section is hidden for them.
  "la-public-sources": { label: "Louisiana public sources: LDOTD, Baton Rouge and New Orleans open data, OpenFEMA, FEMA NRI, NOAA, USDOT BTS, EPA, USFWS, USGS", basis: "LDOTD states no use limitations; data.brla.gov Public Domain; data.nola.gov CC0; the federal sources are U.S. government works", display: true, export: true, attribution: "Louisiana DOTD; City-Parish of East Baton Rouge Open Data (Public Domain); City of New Orleans Open Data (CC0); FEMA OpenFEMA and National Risk Index; NOAA; USDOT BTS; U.S. EPA; USFWS; USGS.", reviewed: "2026-11-29" },
  // Utah (TEXAS_UTAH_IMPLEMENTATION_PLAN.md, approved for Utah 2026-12-05): county Land Information Records, and UDOT and
  // UGS layers for the inspection. County owner-name services are not connected (terms unconfirmed).
  "ugrc-lir": { label: "Utah county Land Information Records (UGRC)", basis: "UGRC items licensed CC BY 4.0 (checked 2026-12-05); queried live per parcel and per map view; no owner or mailing fields exist in these layers", display: true, export: true, attribution: UTAH_LIR_ATTRIBUTION, reviewed: "2026-12-05" },
  "utah-public-sources": { label: "Utah public sources: UDOT bridges and traffic counts, Utah Geological Survey landslides", basis: "UDOT open data supplied for reference and informational purposes, to be field verified (UDOT and UPLAN statements); UGS data via UGRC, provided as is; queried live", display: true, export: true, attribution: "Bridges and traffic counts: Utah Department of Transportation (for reference; field verify). Landslides: Utah Geological Survey via UGRC.", reviewed: "2026-12-05" },
  "boulder-assessor": { label: "Boulder County Assessor files", basis: "Republication not yet confirmed by the county: served only where approved (LAND_BOULDER_DATA_APPROVED)", display: true, export: true, reviewed: "2026-11-01" },
  "denver-sales": { label: "City and County of Denver, Real Property Sales and Transfers", basis: "Denver Open Data Catalog, CC BY 3.0 (per the city's GIS page); queried live per parcel", display: true, export: true, attribution: "Contains information from the City and County of Denver Open Data Catalog, licensed under CC BY 3.0.", reviewed: "2026-11-02" },
  "adams-values": { label: "Adams County Assessor, Property Values", basis: "Adams County open data, CC BY 4.0 (stated on the dataset); queried live per parcel", display: true, export: true, attribution: "Contains Adams County Assessor data, licensed under CC BY 4.0.", reviewed: "2026-11-02" },
  // Added 2026-11-29 (COLORADO_REAL_ESTATE_DATA_AUDIT.md §3.1): open-licensed county sales, queried live per parcel and for the map layer.
  "adams-sales": { label: "Adams County Assessor, Property Sales", basis: "Adams County open data, CC BY 4.0 (stated on the ArcGIS item); queried live; no qualification code is published", display: true, export: true, attribution: "Contains Adams County Assessor sales data, licensed under CC BY 4.0.", reviewed: "2026-11-29" },
  "douglas-sales": { label: "Douglas County, Property Sales Data", basis: "Douglas County open data, CC BY 4.0 (stated on the ArcGIS item, provided as is); queried live; no qualification code is published", display: true, export: true, attribution: "Contains Douglas County property sales data, licensed under CC BY 4.0.", reviewed: "2026-11-29" },
  "co-entities": { label: "Colorado Department of State, Business Entities", basis: "Colorado Information Marketplace, public domain (stated on the dataset); queried live by owner name", display: true, export: true, attribution: "Business filings: Colorado Department of State.", reviewed: "2026-11-02" },
  "ecmc-wells": { label: "Colorado Energy and Carbon Management Commission well locations", basis: "Public state records published by ECMC; no license restriction stated; queried live", display: true, export: true, attribution: "Well data: Colorado Energy and Carbon Management Commission (ECMC).", reviewed: "2026-11-02" },
  // Individual listings stay unconnected (MLS licences). Section 4 shows county aggregates and plain links instead (audit 2026-11-29).
  listings: { label: "Sale and rental listings", basis: "MLS and listing feeds require paid or brokerage licenses; none is connected", display: false, export: false, reviewed: "2026-11-29" },
  "realtor-inventory": { label: "Realtor.com Economic Research, county inventory", basis: "Published monthly CSV of county aggregates; free with credit to Realtor.com® Economic Research and a link to its data library (commercial-use terms not confirmed; personal research tool)", display: true, export: true, attribution: "Listing statistics: Realtor.com® Economic Research, https://www.realtor.com/research/data/.", reviewed: "2026-11-29" },
  "zillow-research": { label: "Zillow Research, ZHVI and ZORI", basis: "“Free for public use by consumers, media, analysts, academics and policymakers … Proper and clear attribution of all data to Zillow is required” (commercial use not addressed)", display: true, export: true, attribution: "Home value and rent indexes: Zillow Research (ZHVI, ZORI), https://www.zillow.com/research/data/.", reviewed: "2026-11-29" },
  // R5 (2026-11-29): development activity and public land. Adams County's permit layer states no licence, so it is not connected.
  "local-permits": { label: "Building permits: Douglas County, City and County of Denver, Boulder County", basis: "Douglas County open data CC BY 4.0; Denver Open Data Catalog CC BY 3.0; Boulder County Creative Commons (county catalog); queried live; owner and contractor names never requested", display: true, export: true, attribution: "Permits: Douglas County (CC BY 4.0); City and County of Denver Open Data Catalog (CC BY 3.0); Boulder County.", reviewed: "2026-11-29" },
  "blm-notices": { label: "Federal Register: BLM notices of realty action", basis: "Federal Register public API; U.S. government work, public domain", display: true, export: true, reviewed: "2026-11-29" },
  "blm-sma": { label: "BLM Surface Management Agency map", basis: "U.S. government work, public domain; map tiles from BLM's service", display: true, export: true, attribution: "Land ownership: Bureau of Land Management, Surface Management Agency.", reviewed: "2026-11-29" },
  "listing-links": { label: "Public listing, foreclosure and tax lien searches", basis: "Plain links to public search pages; nothing is fetched, framed or copied from them", display: true, export: true, reviewed: "2026-11-29" },
  "census-acs": { label: "U.S. Census Bureau, American Community Survey", basis: "Public domain (U.S. government work)", display: true, export: true, reviewed: "2026-11-02" },
  "fhfa-hpi": { label: "FHFA House Price Index", basis: "Public domain (U.S. government work)", display: true, export: true, reviewed: "2026-11-02" },
  "census-bps": { label: "U.S. Census Bureau, Building Permits Survey", basis: "Public domain (U.S. government work)", display: true, export: true, reviewed: "2026-11-02" },
  "fred-pmms": { label: "Freddie Mac Primary Mortgage Market Survey via FRED", basis: "Freddie Mac permits use with attribution", display: true, export: true, attribution: "Source: Freddie Mac, Primary Mortgage Market Survey, retrieved from FRED, Federal Reserve Bank of St. Louis.", reviewed: "2026-11-02" },
  "hud-fmr": { label: "HUD Fair Market Rents", basis: "Public data through the HUD USER API (free token)", display: true, export: true, attribution: "This product uses the HUD User Data API but is not endorsed or certified by HUD User.", reviewed: "2026-11-02" },
  "federal-gis": { label: "Federal, state and local public GIS services", basis: "Public records; each source record links to its provider", display: true, export: true, reviewed: "2026-11-01" },
  zoning: { label: "Municipal and county zoning services", basis: "Public records; official code links are marked", display: true, export: true, reviewed: "2026-11-01" },
  "user-input": { label: "Scenario inputs entered in the calculator", basis: "User-supplied assumptions with public-record defaults", display: true, export: true, reviewed: "2026-11-02" },
  // Added for the El Paso County expansion (docs/land-intelligence/COLORADO_SPRINGS_EXPANSION_PLAN.md), reviewed 2026-11-28.
  "co-addresses": { label: "Colorado Public Addresses (OIT)", basis: "State public address points (records marked sharing: Public); queried live inside the parcel", display: true, export: true, reviewed: "2026-11-28" },
  "dola-districts": { label: "Colorado DOLA active local government districts (via OIT)", basis: "State of Colorado data provided as is; DOLA states its boundaries are not authoritative, so they are labeled as screening", display: true, export: true, attribution: "District boundaries: Colorado Department of Local Affairs.", reviewed: "2026-11-28" },
  "usfs-whp": { label: "USDA Forest Service Wildfire Hazard Potential 2023", basis: "U.S. government work; the publisher asks that publications cite it", display: true, export: true, attribution: "Wildfire Hazard Potential: USDA Forest Service, Fire Modeling Institute (2023).", reviewed: "2026-11-28" },
  "csfs-cowra": { label: "Colorado State Forest Service, CO-WRA 2022 map tiles", basis: "Viewing in web maps from CSFS's own services is allowed; the data may not be rehosted without consent, so only CSFS's tiles are drawn and nothing is stored or exported", display: true, export: false, attribution: "Wildfire risk: Colorado State Forest Service, Colorado Wildfire Risk Assessment 2022.", reviewed: "2026-11-28" },
  "nces-schools": { label: "NCES EDGE public school locations 2024–25", basis: "Public domain (U.S. government work)", display: true, export: true, reviewed: "2026-11-28" },
  "usa-structures": { label: "FEMA / ORNL USA Structures", basis: "Creative Commons Attribution 4.0 (stated on the dataset)", display: true, export: true, attribution: "Building footprints: USA Structures, Oak Ridge National Laboratory and FEMA Geospatial Response Office, CC BY 4.0.", reviewed: "2026-11-28" },
  // Restricted publishers: not connected. Nothing is read from them until written permission is recorded (source-rights-guard.ts).
  "elpaso-assessor": { label: "El Paso County Assessor parcel and sales files", basis: "All rights reserved by the county; written permission requested, not granted. Not connected.", display: false, export: false, reviewed: "2026-11-28" },
  "elpaso-gis": { label: "El Paso County GIS services", basis: "“No part … may be reproduced; used to prepare derivative products; or distributed without the specific written approval of the Board of County Commissioners.” Not connected.", display: false, export: false, reviewed: "2026-11-28" },
  "cos-gis": { label: "City of Colorado Springs and Colorado Springs Utilities GIS", basis: "“May not be … publicly displayed … without the prior express written consent” of the City and CSU. Not connected.", display: false, export: false, reviewed: "2026-11-28" },
};

/** Whether every source behind a section allows the given use. */
export function sectionAllowed(id: SectionId, use: "display" | "export") {
  return INSPECTION_SECTIONS.find((section) => section.id === id)!.sources.every((source) => SOURCE_RIGHTS[source][use]);
}

// ---------------------------------------------------------------------------------------------------------------------
// Jurisdiction coverage: which record families the connected free sources supply, so an empty section reads as
// "not published here" rather than "nothing exists".

export type CoverageLevel = "yes" | "partial" | "no";
export type CoverageFamily = "address" | "owner" | "value" | "salePrice" | "buildings" | "tax" | "legal" | "zoning" | "countyDetail" | "comparables" | "market" | "districts" | "wildfire" | "wells";
export const COVERAGE_FAMILIES: Record<CoverageFamily, string> = {
  address: "Site address", owner: "Owner of record", value: "Assessor value", salePrice: "Sale prices", buildings: "Building facts", tax: "Property tax",
  legal: "Legal description", zoning: "Zoning", countyDetail: "County assessor detail", comparables: "Comparable sales", market: "Market statistics",
  districts: "Taxing and service districts", wildfire: "Wildfire hazard", wells: "Oil and gas wells",
};
/** Colorado counties with open-data comparable sales (county-comps.ts). */
const OPEN_COMPS_COUNTIES = /^(adams|douglas|denver)$/i;
type StateCoverage =Record<"owner" | "value" | "salePrice" | "buildings" | "tax" | "legal", [CoverageLevel, string]>;

// From the field maps in parcel-sources.ts and parcel-detail.ts (checked against live records, Phases 1–5).
const STATE_COVERAGE: Record<string, StateCoverage> = {
  Colorado: { owner: ["yes", "Statewide parcel owner"], value: ["yes", "County actual value"], salePrice: ["partial", "Last sale only, unqualified"], buildings: ["partial", "Footprints only (FEMA USA Structures); no assessor building facts in the statewide file"], tax: ["partial", "Statewide taxable value, not the bill"], legal: ["yes", "Legal description"] },
  Utah: { owner: ["partial", "Ownership class only (private, federal, state, tribal); names are in county recorder records"], value: ["partial", "County market and land value from the county Land Information Record, where the county publishes it"], salePrice: ["no", "Utah does not disclose sale prices"], buildings: ["partial", "Year built, building area and floors from the county record where published; footprints from FEMA USA Structures"], tax: ["partial", "Tax district number and exemption type from the county record; no bill"], legal: ["no", "Not published statewide"] },
  Washington: { owner: ["no", "Not published statewide"], value: ["yes", "Market land and building value"], salePrice: ["no", "Not published statewide"], buildings: ["partial", "Footprints only (FEMA USA Structures); no assessor building facts statewide"], tax: ["no", "Not published statewide"], legal: ["no", "Not published statewide"] },
  Florida: { owner: ["yes", "DOR tax roll owner"], value: ["yes", "Just, assessed and taxable value"], salePrice: ["yes", "Two most recent sales with DOR qualification"], buildings: ["yes", "Year built, living area, quality"], tax: ["partial", "Taxable value, not the bill"], legal: ["yes", "Short legal description"] },
  "North Carolina": { owner: ["yes", "NC OneMap owner"], value: ["yes", "Assessed parcel value"], salePrice: ["partial", "Sale date only, no price"], buildings: ["partial", "Structure count and year"], tax: ["no", "Not published statewide"], legal: ["yes", "Legal description"] },
  Wisconsin: { owner: ["yes", "Statewide parcel owner"], value: ["yes", "Total assessed value (fair market estimate can omit land)"], salePrice: ["no", "Not published statewide"], buildings: ["partial", "Footprints only (FEMA USA Structures); no assessor building facts statewide"], tax: ["yes", "Net property tax"], legal: ["no", "Not published statewide"] },
};

export type CoverageRow = { family: CoverageFamily; label: string; level: CoverageLevel; note: string };

const pct = (share: number) => `${Math.round(share * 100)}%`;
const filledLevel = (share: number): CoverageLevel => share >= 0.9 ? "yes" : share >= 0.2 ? "partial" : "no";

/**
 * Colorado's statewide row, corrected by what this county actually fills in the composite (colorado-coverage.ts,
 * measured from the state service). El Paso, for one, publishes boundaries only.
 */
function coloradoCounty(county: string, statewide: StateCoverage): StateCoverage {
  const measured = COMPOSITE_COUNTIES[Object.keys(COMPOSITE_COUNTIES).find((name) => name.toLowerCase() === county.toLowerCase()) ?? ""];
  if (!measured) return statewide;
  const f = measured.fill, when = `statewide parcel file, measured ${COMPOSITE_COVERAGE.measured}`;
  const row = (share: number, yes: string, none: string): [CoverageLevel, string] => share >= 0.2 ? [filledLevel(share), `${yes} (${pct(share)} of parcels in the ${when})`] : [ "no", `${none} (${pct(share)} filled in the ${when})`];
  return {
    ...statewide,
    owner: row(f.owner, "Statewide parcel owner", "Not in the statewide parcel file for this county"),
    value: row(f.value, "County actual value", "No value in the statewide parcel file for this county"),
    // One unqualified sale per parcel at most, so never better than partial.
    salePrice: f.salePrice >= 0.2 ? ["partial", `Last sale only, unqualified (${pct(f.salePrice)} of parcels in the ${when})`] : ["no", `No sale price in the statewide parcel file for this county (${pct(f.salePrice)} filled)`],
    tax: f.value >= 0.2 ? statewide.tax : ["no", "No value in the statewide file, so no taxable value"],
    legal: row(f.legal, "Legal description", "No legal description in the statewide parcel file for this county"),
  };
}

/** Utah's statewide row, corrected by what this county's Land Information Record fills (utah-lir.ts, measured). */
function utahCounty(county: string, statewide: StateCoverage): StateCoverage {
  const layer = utahLirCounty(county);
  const measured = layer ? UTAH_LIR_FILL[layer] : undefined;
  if (!measured) return statewide;
  const when = `county Land Information Record, measured ${UTAH_LIR_MEASURED}`;
  const row = (share: number, yes: string, none: string): [CoverageLevel, string] => share >= 0.2 ? [filledLevel(share), `${yes} (${pct(share)} of records in the ${when})`] : ["no", `${none} (${pct(share)} filled in the ${when})`];
  return {
    ...statewide,
    value: row(measured.value, "County market and land value", "Few values in this county's record"),
    // Year built stands for the building facts; footprints come from FEMA nationwide, so never better than partial.
    buildings: measured.yearBuilt >= 0.2 ? ["partial", `Year built, building area and floors (${pct(measured.yearBuilt)} of records in the ${when}); footprints from FEMA USA Structures`] : statewide.buildings,
    tax: measured.taxDistrict >= 0.2 ? ["partial", `Tax district number (${pct(measured.taxDistrict)} of records) and exemption type; no bill`] : ["no", `No tax district in this county's record (${pct(measured.taxDistrict)} filled)`],
  };
}

/**
 * Louisiana has no statewide layer, so coverage is the parish layer's own field map (louisiana-parishes.ts). Owner is
 * counted only where the publisher licenses it; building facts, taxes and districts come from later phases or other layers.
 */
function louisianaCoverage(parishName: string): CoverageRow[] {
  const parish = parishByName(parishName);
  const state = parish ? parishCoverage(parish.fips) : null;
  const source = state?.source;
  const rows: [CoverageFamily, CoverageLevel, string][] = [];
  if (!parish || !source) {
    rows.push(["countyDetail", "no", parish ? `${LA_COVERAGE_LABELS[state!.coverage]}: ${parish.note}` : "Parish not identified"]);
  } else {
    const m = source.map, by = source.source;
    const yes = (field: unknown, label: string): [CoverageLevel, string] => field ? ["yes", `${label} (${by})`] : ["no", `Not in the ${source.parish} Parish layer`];
    rows.push(
      ["address", ...yes(m.address?.length, "Site address")],
      ["owner", ...(laSourceLive(source) ? yes(m.owner?.length, "Owner of record") : ["no", "Not shown: the publisher has not cleared reuse"] as [CoverageLevel, string])],
      ["value", ...(m.market || m.assessed ? yes(true, m.market ? "Fair market, assessed, land and improvement value" : "Assessed value") : ["no", `No value in the ${source.parish} Parish layer`] as [CoverageLevel, string])],
      ["salePrice", ...(m.salePrice ? ["partial", `Last recorded price with the parish's qualified flag (${by})`] : m.saleYear ? ["partial", `Sale year only, no price (${by})`] : ["no", "Not published in this parish layer (Louisiana parishes do not publish sale prices uniformly)"]) as [CoverageLevel, string]],
      ["buildings", "partial", "Footprints only (FEMA USA Structures); assessor building facts are not in this parish layer"],
      ["tax", ...(m.taxesOwed ? ["partial", `Current taxes owed as published (${by})`] : ["no", "Not published in this parish layer; the parish tax collector (usually the sheriff) has the bill"]) as [CoverageLevel, string]],
      ["legal", ...(m.legal ? ["yes", `Legal description (${by})`] : m.subdivision || m.lotNo ? ["partial", "Subdivision, lot and block only"] : ["no", "Not in this parish layer"]) as [CoverageLevel, string]],
      ["zoning", ...(m.zoning?.length ? ["yes", `Zoning on the parcel record (${by})`] : ["no", "No reviewed zoning source connected for this parish yet"]) as [CoverageLevel, string]],
      ["districts", ...(m.extra?.some(([label]) => /district/i.test(label)) ? ["yes", `Service and taxing districts on the parcel record (${by})`] : ["no", "No statewide district registry in Louisiana"]) as [CoverageLevel, string]],
    );
  }
  rows.push(
    ["comparables", "no", "Not connected for Louisiana"],
    ["market", "yes", "Census, FHFA, permits and rates nationwide"],
    ["wildfire", "yes", "USFS national hazard class per parcel (conterminous U.S.)"],
  );
  return rows.map(([family, level, note]) => ({ family, label: COVERAGE_FAMILIES[family], level, note }));
}

/** Coverage for a parcel's jurisdiction. `countyStatus` is the county snapshot status (Boulder or El Paso) for Colorado parcels. */
export function coverageProfile(state: string, county: string, countyStatus?: string): CoverageRow[] {
  if (state === "Louisiana") return louisianaCoverage(county);
  const base = STATE_COVERAGE[state];
  if (!base) return [];
  const statewide = state === "Colorado" ? coloradoCounty(county, base) : state === "Utah" ? utahCounty(county, base) : base;
  const withheld = restrictedPublishersFor(state, county);
  const measured = state === "Colorado" ? COMPOSITE_COUNTIES[Object.keys(COMPOSITE_COUNTIES).find((name) => name.toLowerCase() === county.toLowerCase()) ?? ""] : undefined;
  const boulder = state === "Colorado" && county.toLowerCase() === "boulder";
  const countyReady = boulder && countyStatus === "ready";
  const live = state === "Colorado" ? county.toLowerCase() : "";
  const rows: [CoverageFamily, CoverageLevel, string][] = (Object.keys(statewide) as (keyof StateCoverage)[]).map((family) => [family, ...statewide[family]]);
  if (countyReady) for (const row of rows) if (["salePrice", "buildings", "tax"].includes(row[0])) {
    row[1] = "yes";
    row[2] = row[0] === "salePrice" ? "County deeds with qualification" : row[0] === "buildings" ? "County building records" : "Estimated from assessed value and mill levy";
  }
  // Live county records (colorado-live.ts).
  for (const row of rows) {
    if (live === "denver" && row[0] === "salePrice") { row[1] = "yes"; row[2] = "Denver sales and transfers since 2010, unqualified (live)"; }
    if (live === "adams" && row[0] === "value") { row[1] = "yes"; row[2] = "County actual and assessed value, weekly (live)"; }
    if (live === "adams" && row[0] === "tax") { row[1] = "yes"; row[2] = "Estimated from assessed value × county mill levy (live)"; }
  }
  const permission = withheld.length ? `withheld until ${withheld.map((publisher) => publisher.label.replace(/ GIS.*$| and Assessor data$/, "")).join(" and ")} grant written permission` : "";
  const elPasoAssessor = withheld.some((publisher) => publisher.id === "elpaso-gis");
  if (state === "Colorado" && measured) {
    rows.unshift(["address", filledLevel(measured.fill.address) === "yes" ? "yes" : "partial", measured.fill.address >= 0.9 ? "In the statewide parcel record" : `${pct(measured.fill.address)} in the statewide parcel record; state address points fill in where mapped`]);
    const elPasoZoning = /^el paso$/i.test(county) && !withheld.length;
    rows.push(["zoning", measured.fill.zoning >= 0.9 || elPasoZoning ? "yes" : withheld.length ? "no" : "partial", measured.fill.zoning >= 0.9 ? "Zoning in the statewide parcel record" : elPasoZoning ? "El Paso County consolidated zoning; Colorado Springs base zones with UDC standards links (section 8)" : withheld.length ? `City and county zoning layers exist but are ${permission}; official map linked` : "From a published local zoning layer where one answers (section 8)"]);
  }
  // El Paso County Assessor snapshot, served only where its approval flag is set (local development until permission).
  const elPasoReady = state === "Colorado" && /^el paso$/i.test(county) && countyStatus === "ready";
  if (elPasoReady) {
    const assessor = "El Paso County Assessor parcel file (weekly)";
    for (const row of rows) {
      if (row[0] === "owner" || row[0] === "value" || row[0] === "legal") { row[1] = row[0] === "legal" ? "partial" : "yes"; row[2] = row[0] === "legal" ? "First line of the legal description (assessor file)" : assessor; }
      if (row[0] === "salePrice") { row[1] = "yes"; row[2] = "Assessor sales files with the assessor's arms-length qualification (recent months and the reappraisal period)"; }
      if (row[0] === "buildings") { row[1] = "yes"; row[2] = "Year built, beds, baths, rooms, finished and basement area, style (assessor file)"; }
      if (row[0] === "tax") { row[1] = "partial"; row[2] = "Assessed value only; the bill depends on the tax area (Treasurer)"; }
      if (row[0] === "address") { row[1] = "yes"; row[2] = "Assessor site address"; }
    }
  }
  rows.push(
    ["countyDetail", elPasoReady ? "yes" : countyReady ? "yes" : live === "adams" || live === "denver" ? "partial" : "no", countyReady ? "Accounts, buildings, deeds, permits" : live === "adams" ? "Assessor accounts, mill levy, school and fire district (live)" : live === "denver" ? "County sales and transfers (live)" : elPasoReady ? "El Paso County Assessor values, building facts and qualified sales (local development; publication pending permission)" : boulder ? (countyStatus === "rights_pending" ? "Withheld until the county confirms rights" : "County snapshot not loaded") : elPasoAssessor ? `The assessor publishes a weekly file with values, building facts and sales, ${permission}` : "Not connected for this county"],
    ["comparables", countyReady || OPEN_COMPS_COUNTIES.test(county) && state === "Colorado" ? "yes" : "no", countyReady ? "Qualified county sales" : OPEN_COMPS_COUNTIES.test(county) && state === "Colorado" ? "Rule-based county sales with building area and a county backtest (open data)" : elPasoAssessor ? `Needs the assessor's qualified sales, ${permission}` : "Needs county sale records"],
    ["market", "yes", "Census, FHFA, permits and rates nationwide"],
    ["wildfire", "yes", state === "Colorado" ? "USFS national hazard class per parcel; CSFS Colorado risk map layer" : "USFS national hazard class per parcel (conterminous U.S.)"],
  );
  if (state === "Colorado") rows.push(["districts", "yes", "DOLA district boundaries (screening; the treasurer's tax area decides)"], ["wells", "yes", "ECMC well locations and status statewide (live)"]);
  const utahDetail = state === "Utah" ? rows.find((row) => row[0] === "countyDetail") : undefined;
  if (utahDetail && utahLirCounty(county)) { utahDetail[1] = "partial"; utahDetail[2] = "County Land Information Record (values, acres, building facts, tax district) where the county publishes it; owner names are not connected"; }
  return rows.map(([family, level, note]) => ({ family, label: COVERAGE_FAMILIES[family], level, note }));
}

// ---------------------------------------------------------------------------------------------------------------------
// Development feasibility: the mapped records that touch the parcel, by subject area. A count is not a risk score, and
// sources that did not answer are listed so a short list never reads as a clean site.

export type ConstraintRow = { id: string; label: string; onParcel: number; nearby: number; names: string[] };
export type ConstraintRollup = { rows: ConstraintRow[]; unchecked: string[] };

export function constraintRollup(report: ParcelInspectionReport | null): ConstraintRollup | null {
  if (!report) return null;
  const rows: ConstraintRow[] = [], unchecked: string[] = [];
  for (const discipline of parcelDisciplineSummary(report)) {
    // Property records and context (districts, schools) are not constraints; informational findings (e.g. a
    // non-burnable wildfire class) are kept on screen but not counted.
    if (discipline.property || discipline.context) continue;
    const findings = discipline.groups.flatMap((group) => group.findings).filter((finding) => !finding.informational);
    const touching = findings.filter((finding) => finding.relationship !== "nearby");
    if (findings.length) rows.push({ id: discipline.id, label: discipline.label, onParcel: touching.length, nearby: findings.length - touching.length, names: Array.from(new Set(touching.map((finding) => finding.name))).slice(0, 3) });
    for (const group of discipline.groups) if (["unavailable", "source_error", "partial", "not_queried", "coverage_unknown"].includes(group.status)) unchecked.push(group.label);
  }
  rows.sort((a, b) => b.onParcel - a.onParcel || b.nearby - a.nearby);
  return { rows, unchecked };
}
