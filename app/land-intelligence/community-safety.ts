// Public facilities only. Registry information is deliberately represented by plain links.
export const STRUCTURES_SOURCE = "https://carto.nationalmap.gov/arcgis/rest/services/structures/MapServer";
export const SAFETY_FACILITIES = [
  { id: "police", label: "Police stations", singular: "Police station", layer: 53, color: "#60a5fa", symbol: "P" },
  { id: "fire", label: "Fire and EMS stations", singular: "Fire / EMS station", layer: 51, color: "#fb923c", symbol: "F" },
  { id: "ambulance", label: "Ambulance facilities", singular: "Ambulance facility", layer: 50, color: "#34d399", symbol: "+" },
  { id: "hospital", label: "Hospitals", singular: "Hospital / medical center", layer: 49, color: "#f472b6", symbol: "H" },
] as const;
export type SafetyFacilityKind = typeof SAFETY_FACILITIES[number]["id"];
export type SafetyFacility = {
  id: string; kind: SafetyFacilityKind; name: string; category: string; sourceUrl: string;
  sourceDate: string; locationType: string; attribution: string;
};
export type SafetyFacilityCollection = GeoJSON.FeatureCollection<GeoJSON.Point, SafetyFacility>;
export const STRUCTURE_FIELDS = "OBJECTID,PERMANENT_IDENTIFIER,NAME,LOADDATE,POINTLOCATIONTYPE";
export const REGISTRY_LINKS = [
  { state: "National", label: "NSOPW national geographic search", url: "https://www.nsopw.gov/", conditions: "https://www.nsopw.gov/conditions-use", note: "Browser search only; geographic coverage varies by jurisdiction." },
  { state: "Colorado", label: "Colorado CBI registry", url: "https://apps.colorado.gov/apps/dps/sor/search-agreement.jsf", conditions: "https://apps.colorado.gov/apps/dps/sor/search-agreement.jsf", note: "Accept CBI conditions. Public coverage excludes some registration categories." },
  { state: "Utah", label: "Utah DPS / BCI registry", url: "https://bci.utah.gov/offender-registry/", conditions: "https://bci.utah.gov/offender-registry/", note: "Official entry to geographic searches; read the provider disclaimer." },
  { state: "Washington", label: "Washington WASPC registry", url: "https://www.waspc.org/sex-offender-information", conditions: "https://www.waspc.org/sex-offender-information", note: "Official entry to WASOR and local disclosure conditions." },
  { state: "Florida", label: "Florida FDLE registry", url: "https://offender.fdle.state.fl.us/offender/sops/search.jsf", conditions: "https://offender.fdle.state.fl.us/offender/sops/search.jsf", note: "FDLE provides geographic searches; provider terms apply." },
  { state: "North Carolina", label: "North Carolina SBI registry", url: "https://www.ncsbi.gov/Services/Sex-Offender-Registry", conditions: "https://www.ncsbi.gov/Services/Sex-Offender-Registry", note: "Official registry entry and published statistics links." },
  { state: "Wisconsin", label: "Wisconsin DOC registry", url: "https://wistaysafe.gov/", conditions: "https://wistaysafe.gov/", note: "Read and accept Wisconsin's conditions on the provider site." },
  { state: "Louisiana", label: "Louisiana State Police registry", url: "https://lsp.org/community-outreach/sex-offender-registry/", conditions: "https://lsp.org/community-outreach/sex-offender-registry/", note: "Read LSP conditions before continuing to its registry operator." },
] as const;

export type SafetySourceRights = {
  publisher: string; termsUrl: string; reviewed: string; display: boolean; commercial: boolean;
  storage: boolean; automated: boolean; export: boolean; basis: string;
};
export const SAFETY_RIGHTS: Record<string, SafetySourceRights> = {
 "fbi-national-2025": {publisher:"FBI UCR",termsUrl:"https://cde.ucr.cjis.gov/LATEST/resources/reports/UCR_Summary_of_Reported_Crimes_in_the_Nation_2025.pdf",reviewed:"2026-11-29",display:true,commercial:true,storage:true,automated:true,export:true,basis:"Reviewed federal-authored public-domain 2025 summary, released August 2026, printed pages 6-8. Two national estimates, six publisher-estimated annual changes and participation metadata only; no regional allocation or app-derived percentages."},
 "boulder-crashes": {publisher:"City of Boulder Police",termsUrl:"https://bouldercolorado.gov/services/open-data",reviewed:"2026-11-29",display:true,commercial:true,storage:true,automated:true,export:true,basis:"Official Boulder crash dashboard links public item 4918642e10c84c7fbb8d8590c5b9b216, owner PD_CommunityContact (the city's linked Open Data source). City Open Data CC0 1.0; no contrary item license. Only screened annual reported-year severity/road-user aggregates."},
 "boulder-calls": {publisher:"City of Boulder Police",termsUrl:"https://bouldercolorado.gov/services/open-data",reviewed:"2026-11-29",display:true,commercial:true,storage:true,automated:true,export:true,basis:"Official public-safety dashboard links the City of Boulder source (owner BoulderCO); city Open Data policy grants commercial reuse under CC0 1.0, no contrary item license. Fixed annual citywide aggregate bands only."},
 "milwaukee-crime": {publisher:"City of Milwaukee Police",termsUrl:"https://city.milwaukee.gov/ImageLibrary/Groups/cityOpenData/MilwaukeeOpenDataPolicy.pdf",reviewed:"2026-11-29",display:true,commercial:true,storage:true,automated:true,export:true,basis:"City Open Data policy section 3.b dedicates published datasets to public domain; official MPD monthly GIS and crime-data disclaimer reviewed. District burglary aggregate bands only; preliminary WIBRS window, no previous UCR comparisons or area safety ranking."},
 "usfa-fire-2023": {publisher:"USFA / FEMA",termsUrl:"https://www.usfa.fema.gov/statistics/states/",reviewed:"2026-11-29",display:true,commercial:true,storage:true,automated:true,export:true,basis:"Seven reviewed published federal NFIRS 2023 state-profile summaries; federal government work. Pinned aggregate percentages/rates only, not raw NFIRS reports or a complete fire census."},
  "denver-crime": {publisher:"Denver Police Department",termsUrl:"https://www.denvergov.org/Government/Agencies-Departments-Offices/Agencies-Departments-Offices-Directory/Technology-Services/Functions/GIS",reviewed:"2026-11-29",display:true,commercial:true,storage:true,automated:true,export:true,basis:"Denver GIS official page licenses Open Data Catalog under CC BY 3.0; police map guide explicitly identifies this crime source as catalog data. Table 44 disclaimer reviewed. Annual citywide statistics only; no record downloads."},
  "seattle-crime": {publisher:"Seattle Police Department",termsUrl:"https://data.seattle.gov/Public-Safety/SPD-Crime-Data-2008-Present/tazs-3rd5",reviewed:"2026-11-29",display:true,commercial:true,storage:true,automated:true,export:true,basis:"Live dataset metadata PUBLIC_DOMAIN; aggregate-only SODA API reads. Fixed annual geography and count bands, no individual rows."},
  "seattle-calls": {publisher:"Seattle Police Department",termsUrl:"https://data.seattle.gov/Public-Safety/Call-Data/33kz-ixgy",reviewed:"2026-11-29",display:true,commercial:true,storage:true,automated:true,export:true,basis:"Live metadata PUBLIC_DOMAIN. Count distinct CAD events, not dispatched units. No response-time inference."},
  "seattle-mcpp": {publisher:"Seattle Police Department GIS",termsUrl:"https://seattle.gov/documents/Departments/Tech/OpenData/COS_OpenDataPolicy.pdf",reviewed:"2026-11-29",display:true,commercial:true,storage:true,automated:true,export:true,basis:"Official Seattle Open Data MCPP item c1656fa1a86e4e1eab8b7a4a0aa727e6, policy III.D and IV.E open commercial reuse; item disclaims geographic accuracy. Geography version is 2023, not incident coordinates."},
  "seattle-code": {publisher:"Seattle SDCI",termsUrl:"https://data.seattle.gov/Community/Code-Complaints-and-Violations/ez4a-iug7",reviewed:"2026-11-29",display:true,commercial:true,storage:true,automated:true,export:true,basis:"Live metadata PUBLIC_DOMAIN. Parcel proximity screening only; retain case status and dates, exclude narratives/contact names."},
  "fbi-national-2024": { publisher: "FBI UCR", termsUrl: "https://cde.ucr.cjis.gov/LATEST/resources/reports/UCR%20Summary%20of%20Reported%20Crimes%20in%20the%20Nation%202024.pdf", reviewed: "2026-11-29", display: true, commercial: true, storage: true, automated: true, export: true, basis: "Two non-identifying national estimates from the FBI-authored federal publication, printed pages 1, 3 and 10; public-domain government work. This is a pinned historical summary, not a live API or neighborhood feed." },
  "fars-2023": { publisher: "USDOT BTS / NHTSA", termsUrl: "https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_Fatality_Analysis_Reporting_System_FinalRelease_Accidents/FeatureServer/0", reviewed: "2026-11-29", display: true, commercial: true, storage: true, automated: true, export: true, basis: "Official 2023 final-release accident layer explicitly permits unrestricted public use. Named non-identifying fields and bounded queries only." },
  "usgs-structures": { publisher: "USGS The National Map", termsUrl: STRUCTURES_SOURCE, reviewed: "2026-11-29", display: true, commercial: true, storage: true, automated: true, export: true, basis: "Official service describes free public-domain structures downloads and GIS use. Public facility fields only; bounded live queries and short-lived caches." },
  "fars-2024": { publisher: "USDOT BTS / NHTSA", termsUrl: "https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_Fatality_Analysis_Reporting_System_InitialRelease_Accidents/FeatureServer/0", reviewed: "2026-11-29", display: true, commercial: true, storage: true, automated: true, export: true, basis: "Configured federal layer explicitly states unrestricted public use. 2024 initial release only; not all traffic accidents." },
  "fema-shelters": { publisher: "FEMA / contributing operators", termsUrl: "https://gis.fema.gov/arcgis/rest/services/NSS/FEMA_NSS/MapServer/0", reviewed: "2026-11-29", display: false, commercial: false, storage: false, automated: false, export: false, basis: "Operational freshness and contributor reuse permissions not established; official link only." },
  "cms-emergency": { publisher: "CMS", termsUrl: "https://data.cms.gov/provider-data/dataset/xubh-q36u", reviewed: "2026-11-29", display: false, commercial: false, storage: false, automated: false, export: false, basis: "Pinned download/schema and facility identity match not yet verified; no emergency-department capability claims." },
  "fbi-crime": { publisher: "FBI UCR", termsUrl: "https://cde.ucr.cjis.gov/LATEST/", reviewed: "2026-11-29", display: false, commercial: false, storage: false, automated: false, export: false, basis: "Current aggregate endpoint, reporting participation and response schema require verification. Official statistics links available; no neighborhood allocation." },
};
export function safetySourceAllowed(id: string) {
  const rights = SAFETY_RIGHTS[id];
  return !!rights && rights.display && rights.commercial && rights.automated && rights.storage;
}
export function safetyBounds(raw: string | null): [number, number, number, number] | null {
  if (!raw || raw.split(",").some((v) => !v.trim())) return null;
  const a = raw.split(",").map(Number);
  return a.length === 4 && a.every(Number.isFinite) && a[0] >= -180 && a[2] <= 180 && a[1] >= -90 && a[3] <= 90 && a[0] < a[2] && a[1] < a[3] ? a as [number, number, number, number] : null;
}
export function normalizeSafetyFacility(kind: SafetyFacilityKind, a: Record<string, unknown>): SafetyFacility {
  a = Object.fromEntries(Object.entries(a).map(([key, value]) => [key.toUpperCase(), value]));
  const spec = SAFETY_FACILITIES.find((item) => item.id === kind)!;
  const date = typeof a.LOADDATE === "number" ? new Date(a.LOADDATE) : null;
  return { id: `${kind}:${String(a.PERMANENT_IDENTIFIER || a.OBJECTID || "").slice(0, 100)}`, kind,
    name: String(a.NAME || spec.singular).trim().slice(0, 200), category: spec.singular,
    sourceUrl: `${STRUCTURES_SOURCE}/${spec.layer}`, sourceDate: date && Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : "Not published",
    locationType: ({ 1: "Centroid", 2: "Entrance", 3: "Approximate location", 4: "Approximate location" } as Record<number, string>)[Number(a.POINTLOCATIONTYPE)] || "Location accuracy unspecified",
    attribution: "USGS The National Map — National Structures Dataset (public domain)" };
}
