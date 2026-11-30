// Louisiana Phase L2 sources beyond parish parcels: rights, attribution and activation (LOUISIANA_PHASE2.md).
// Decision D1/D3: shown only with an explicit licence, a stated "no use limitations"/public-domain basis, or U.S.
// government authorship. Sources whose rights are unresolved (SONRIS, CPRA, LDWF, NSI) are integrated but queried only
// when LAND_LA_PREVIEW_SOURCES lists them (local testing); never on a Vercel production deployment.
// Pure and client-safe.

export type LaSourceId =
  | "ldotd" | "ebr-open-data" | "nola-open-data" | "usdot-bts-rail" | "epa-cimc" | "usfws-critical-habitat" | "usgs-wbd" | "fema-nri" | "openfema-nfip" | "noaa-coastal"
  | "usace-levees" | "hud-opportunity-zones"
  | "sonris" | "cpra" | "ldwf" | "usace-nsi" | "tangis-assessment"
  // Phase L3: municipal distress and zoning layers with no stated licence (preview only).
  | "shreveport-gis" | "bossier-city-gis" | "nora" | "build-baton-rouge" | "monroe-gis" | "lafayette-lcg";

export type LaSource = {
  id: LaSourceId; label: string; publisher: string; status: "cleared" | "pending";
  basis: string; attribution: string; evidenceUrl: string; reviewed: string;
};

const R = "2026-11-29";
export const LA_SOURCES: Record<LaSourceId, LaSource> = {
  ldotd: { id: "ldotd", label: "LDOTD Roads and Highways open data", publisher: "Louisiana Department of Transportation and Development", status: "cleared", reviewed: R,
    basis: "DOTD's own catalog items: \"There are no use limitations of this data as provided by the Louisiana Department of Transportation and Development (LADOTD).\"", attribution: "Roads and bridges: Louisiana Department of Transportation and Development.", evidenceUrl: "https://maps.dotd.la.gov/road/rest/services/Roads_and_Highways_OpenData/FeatureServer/49" },
  "ebr-open-data": { id: "ebr-open-data", label: "City of Baton Rouge–Parish of East Baton Rouge open data", publisher: "City-Parish of East Baton Rouge (Assessor, Planning Commission, Permits and Inspections, Information Services)", status: "cleared", reviewed: R,
    basis: "Every dataset used (tax roll, building footprints, building permits, property information, adjudicated parcels shrr-fsqq, condemnations uu23-j77y) is published on data.brla.gov under a Public Domain licence.", attribution: "City of Baton Rouge–Parish of East Baton Rouge Open Data (Public Domain).", evidenceUrl: "https://data.brla.gov/" },
  "nola-open-data": { id: "nola-open-data", label: "City of New Orleans open data", publisher: "City of New Orleans", status: "cleared", reviewed: R,
    basis: "Permits (rcm3-fn58), zoning districts (bizp-xi7c) and the code enforcement active pipeline (8pqz-ftzc) are published under CC0 1.0 (public domain dedication); building footprints (prh5-qsuf) are tagged Public Domain. The city's untagged datasets (parcels) are not used.", attribution: "City of New Orleans Open Data (CC0 1.0).", evidenceUrl: "https://data.nola.gov/" },
  "usdot-bts-rail": { id: "usdot-bts-rail", label: "USDOT BTS North American Rail Network", publisher: "U.S. Department of Transportation, Bureau of Transportation Statistics", status: "cleared", reviewed: R,
    basis: "\"This NTAD dataset is a work of the United States government as defined in 17 U.S.C. § 101 and as such are not protected by any U.S. copyrights.\"", attribution: "Rail lines: USDOT BTS National Transportation Atlas Database.", evidenceUrl: "https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_North_American_Rail_Network_Lines/FeatureServer" },
  "epa-cimc": { id: "epa-cimc", label: "EPA Cleanups in My Community", publisher: "U.S. EPA Office of Land and Emergency Management", status: "cleared", reviewed: R,
    basis: "U.S. government work (public domain).", attribution: "Cleanup sites: U.S. EPA Cleanups in My Community.", evidenceUrl: "https://services.arcgis.com/cJ9YHowT8TU7DUyn/ArcGIS/rest/services/Cleanups/FeatureServer/0" },
  "usfws-critical-habitat": { id: "usfws-critical-habitat", label: "USFWS critical habitat", publisher: "U.S. Fish and Wildlife Service", status: "cleared", reviewed: R,
    basis: "USFWS item use constraints: \"None.\" U.S. government work.", attribution: "Critical habitat: U.S. Fish and Wildlife Service.", evidenceUrl: "https://services.arcgis.com/QVENGdaPbd4LUkLV/arcgis/rest/services/USFWS_Critical_Habitat/FeatureServer" },
  "usgs-wbd": { id: "usgs-wbd", label: "USGS Watershed Boundary Dataset", publisher: "U.S. Geological Survey and NRCS", status: "cleared", reviewed: R,
    basis: "U.S. government work (public domain).", attribution: "Watersheds: USGS and NRCS Watershed Boundary Dataset.", evidenceUrl: "https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/6" },
  "fema-nri": { id: "fema-nri", label: "FEMA National Risk Index (census tracts)", publisher: "Federal Emergency Management Agency", status: "cleared", reviewed: R,
    basis: "FEMA-authored model published by FEMA; U.S. government work (17 U.S.C. § 105). No terms are stated on the service.", attribution: "Risk ratings: FEMA National Risk Index.", evidenceUrl: "https://services.arcgis.com/XG15cJAlne2vxtgt/arcgis/rest/services/National_Risk_Index_Census_Tracts/FeatureServer" },
  "openfema-nfip": { id: "openfema-nfip", label: "OpenFEMA NFIP Redacted Claims", publisher: "Federal Emergency Management Agency", status: "cleared", reviewed: R,
    basis: "OpenFEMA public dataset; U.S. government work. Records are redacted to census tract by FEMA and shown only as tract totals here.", attribution: "Flood insurance claims: FEMA OpenFEMA, NFIP Redacted Claims (v3). This product uses the FEMA OpenFEMA API, but is not endorsed by FEMA.", evidenceUrl: "https://www.fema.gov/openfema-data-page/fima-nfip-redacted-claims-v2" },
  "noaa-coastal": { id: "noaa-coastal", label: "NOAA sea-level rise and NHC storm surge maps", publisher: "NOAA Office for Coastal Management; NOAA/NWS National Hurricane Center", status: "cleared", reviewed: R,
    basis: "U.S. government works (public domain), drawn from NOAA's own services.", attribution: "Sea-level rise: NOAA Office for Coastal Management. Storm surge: NOAA/NWS/NHC Storm Surge Unit.", evidenceUrl: "https://coast.noaa.gov/slr/" },
  "usace-levees": { id: "usace-levees", label: "USACE levee embankments and leveed areas (National Levee Database)", publisher: "U.S. Army Corps of Engineers", status: "cleared", reviewed: "2026-11-30",
    basis: "USACE-authored National Levee Database layers served from USACE's own GIS server (geospatial.sec.usace.army.mil); U.S. government work (17 U.S.C. § 105). They cover USACE-program levee systems, not every non-federal levee in the full database.", attribution: "Levees: U.S. Army Corps of Engineers, National Levee Database.", evidenceUrl: "https://geospatial.sec.usace.army.mil/server/rest/services/Hosted/USACE_Embankments/FeatureServer/4" },
  "hud-opportunity-zones": { id: "hud-opportunity-zones", label: "Qualified Opportunity Zones (HUD)", publisher: "U.S. Department of Housing and Urban Development", status: "cleared", reviewed: "2026-11-30",
    basis: "HUD's own layer of Treasury-designated Qualified Opportunity Zones (copyright text: U.S. Department of Housing and Urban Development); U.S. government work.", attribution: "Opportunity Zones: U.S. Department of Housing and Urban Development (designations by the U.S. Treasury).", evidenceUrl: "https://services.arcgis.com/VTyQ9soqVukalItT/arcgis/rest/services/Opportunity_Zones/FeatureServer/13" },
  // Pending: no licence or terms located (LOUISIANA_PERMISSION_REQUESTS.md).
  sonris: { id: "sonris", label: "SONRIS GIS (wells, inspections, water wells, caverns, leases, coastal permits)", publisher: "Louisiana Department of Energy and Natural Resources", status: "pending", reviewed: R,
    basis: "No licence or terms on the services, their item metadata or the catalog; DENR's SONRIS page refuses automated reads. Permission request drafted, not sent.", attribution: "SONRIS: Louisiana Department of Energy and Natural Resources.", evidenceUrl: "https://sonris-gis.dnr.la.gov/arcgis/rest/services/DNRSvc" },
  cpra: { id: "cpra", label: "CPRA coastal projects, subsidence and levee gates", publisher: "Coastal Protection and Restoration Authority of Louisiana", status: "pending", reviewed: R,
    basis: "CPRA's items recommend that data be \"directly acquired from the distributor\" but state no licence. Confirmation drafted, not sent.", attribution: "Coastal Protection and Restoration Authority of Louisiana (CPRA).", evidenceUrl: "https://cimsgeo.coastal.louisiana.gov/arcgis/rest/services" },
  ldwf: { id: "ldwf", label: "LDWF oyster leases and state water bottoms", publisher: "Louisiana Department of Wildlife and Fisheries", status: "pending", reviewed: R,
    basis: "No licence or terms stated on LDWF's services.", attribution: "Louisiana Department of Wildlife and Fisheries.", evidenceUrl: "https://gis.wlf.la.gov/arcgis/rest/services" },
  "usace-nsi": { id: "usace-nsi", label: "USACE National Structure Inventory", publisher: "U.S. Army Corps of Engineers", status: "pending", reviewed: R,
    basis: "No terms on the API or its documentation; the documentation says some inputs are licensed commercial data and restricts some fields to federal users, so public reuse is not assumed.", attribution: "Structures: USACE National Structure Inventory.", evidenceUrl: "https://www.hec.usace.army.mil/confluence/nsi" },
  "tangis-assessment": { id: "tangis-assessment", label: "TanGIS Tax Parcels and Assessments (values, sales, tax-sale flag)", publisher: "Tangipahoa Parish (TanGIS) and Assessor", status: "pending", reviewed: R,
    basis: "TanGIS's licence is stated on its Tax Parcels item, not on this assessment layer; confirmation drafted, not sent.", attribution: "Tangipahoa Parish (TanGIS) and the Tangipahoa Parish Assessor.", evidenceUrl: "https://tangis.tangipahoa.org/server/rest/services/Cadastral/TaxParcelAssessment_A/MapServer/0" },
  "shreveport-gis": { id: "shreveport-gis", label: "City of Shreveport GIS (adjudicated property, MPC zoning)", publisher: "City of Shreveport and the Shreveport-Caddo Metropolitan Planning Commission", status: "pending", reviewed: "2026-11-30",
    basis: "Public city layers with no licence, terms or credits on the items or services (checked 2026-11-30). The adjudicated layer also carries owner and mailing fields, which are never requested.", attribution: "City of Shreveport.", evidenceUrl: "https://services3.arcgis.com/cEsSI6IR59h5UGE4/arcgis/rest/services/AdjudicatedProperty/FeatureServer/0" },
  "bossier-city-gis": { id: "bossier-city-gis", label: "Bossier City Engineering (adjudicated property)", publisher: "City of Bossier City", status: "pending", reviewed: "2026-11-30",
    basis: "Public city layer with no licence or terms (checked 2026-11-30). Its name field is never requested.", attribution: "City of Bossier City.", evidenceUrl: "https://services1.arcgis.com/jh7pbmmfSzUSNziy/arcgis/rest/services/Adjudicated_Property/FeatureServer/1" },
  nora: { id: "nora", label: "New Orleans Redevelopment Authority listings", publisher: "New Orleans Redevelopment Authority (served by the City of New Orleans)", status: "pending", reviewed: "2026-11-30",
    basis: "The city's item carries a general-information disclaimer, not a licence; NORA's listings are not on the CC0 open data portal.", attribution: "New Orleans Redevelopment Authority.", evidenceUrl: "https://gis.nola.gov/arcgis/rest/services/apps/NORA/MapServer/0" },
  "build-baton-rouge": { id: "build-baton-rouge", label: "Build Baton Rouge properties on hold", publisher: "Build Baton Rouge (East Baton Rouge Redevelopment Authority)", status: "pending", reviewed: "2026-11-30",
    basis: "Published on an East Baton Rouge GIS account but not on the Public Domain data.brla.gov portal; no licence on the item. Owner and mailing fields are never requested.", attribution: "Build Baton Rouge.", evidenceUrl: "https://services.arcgis.com/KYvXadMcgf0K1EzK/arcgis/rest/services/Properties_on_Hold/FeatureServer/0" },
  "monroe-gis": { id: "monroe-gis", label: "City of Monroe city-owned and adjudicated property (2021)", publisher: "City of Monroe", status: "pending", reviewed: "2026-11-30",
    basis: "Public city layer with no licence (checked 2026-11-30); last edited 2021-06-29, so it is shown as historical. Name and mailing fields are never requested.", attribution: "City of Monroe.", evidenceUrl: "https://services7.arcgis.com/MwglueBMxIOHOjKe/arcgis/rest/services/City_Properties/FeatureServer" },
  "lafayette-lcg": { id: "lafayette-lcg", label: "Lafayette Consolidated Government UDC zoning", publisher: "Lafayette Consolidated Government, Planning, Zoning and Development", status: "pending", reviewed: "2026-11-30",
    basis: "Served from LCG's own GIS server with no licence or terms (checked 2026-11-30).", attribution: "Lafayette Consolidated Government.", evidenceUrl: "https://maps.lafayettela.gov/arcgis/rest/services/BaseLayers/LCG_UDC_Zoning/MapServer/0" },
};

type Env = Record<string, string | undefined>;
const runtimeEnv = (): Env => (typeof process !== "undefined" && process.env ? process.env : {}) as Env;
/** Pending sources enabled for local preview (`all` or ids). Never honoured on a Vercel production deployment. */
export function laPreviewSources(env: Env = runtimeEnv()): Set<string> {
  if (env.VERCEL_ENV === "production") return new Set();
  const raw = (env.LAND_LA_PREVIEW_SOURCES ?? "").trim();
  if (!raw) return new Set();
  if (/^all$/i.test(raw)) return new Set(Object.keys(LA_SOURCES));
  return new Set(raw.split(/[\s,;]+/).filter((id) => id in LA_SOURCES));
}
export const laSourceUsable = (id: LaSourceId, env: Env = runtimeEnv()) => LA_SOURCES[id].status === "cleared" || laPreviewSources(env).has(id);
export const laSourcePreview = (id: LaSourceId, env: Env = runtimeEnv()) => LA_SOURCES[id].status === "pending" && laPreviewSources(env).has(id);
