// Declared, not connected: sources whose data is verified and mapped but whose publisher has not granted permission.
// Each entry records what was checked (endpoint, join key, field layout, refresh) so integration is a parser plus
// a flag once permission arrives. `connectableSources` is the only way code may obtain one, and it returns an entry
// only when the publisher's approval flag is set. Nothing here downloads or queries anything.
// Verified 2026-11-28; see docs/land-intelligence/COLORADO_SPRINGS_EXPANSION_PLAN.md.
import { RESTRICTED_PUBLISHERS, type RestrictedPublisherId } from "./source-rights-guard";
import type { SourceId } from "./inspection-sections";

export type PendingSource = {
  id: string;
  publisher: RestrictedPublisherId;
  rights: SourceId;
  label: string;
  kind: "bulk-file" | "arcgis-layer";
  /** The page that links the current file (bulk files are renamed weekly), or the layer URL. */
  url: string;
  /** Join to the statewide parcel: the El Paso 10-digit schedule number equals OIT `parcel_id`. */
  joinKey: string;
  refresh: string;
  /** Source field → what it fills. Personal mailing fields are listed in `excluded` and never read. */
  fields: Record<string, string>;
  excluded: string[];
  feeds: string[];
};

export const PENDING_SOURCES: PendingSource[] = [
  {
    id: "elpaso-parcel-file", publisher: "elpaso-gis", rights: "elpaso-assessor", label: "El Paso County Assessor weekly parcel file", kind: "bulk-file",
    url: "https://assessor.elpasoco.com/assessordata/", joinKey: "PARCEL", refresh: "Weekly (LastUpdate field)",
    fields: { LOCATION: "site address", PARTIALLEGAL: "legal (first line)", PLATNUM: "subdivision plat", SchoolDist: "school district", ZONING: "zoning code",
      MARKETVALUE: "actual value", ASSESSEDVALUE: "assessed value", LANDCODEDESCR: "land use", Acreage: "acres", IMPCount: "building count", IMPSTATEDESCR: "improvement use",
      YrBlt: "year built", UNITS: "units", RESSTYLE: "style", Rooms: "rooms", Beds: "bedrooms", Baths: "bathrooms", TotalFinishedArea: "finished area",
      TotalBSMT: "basement area", FinishedBSMT: "finished basement", IMPSQFT: "building area", sdate: "last sale date", sprice: "last sale price",
      nprop: "parcels in sale", AsrSaleCmnt: "assessor sale comment", OWNER1: "owner", OWNER2: "owner", OWNER3: "owner" },
    excluded: ["MAILADR", "MAILCITY", "MAILSTATE", "MAILZIPCODE", "MAILINTLPROBADR"],
    feeds: ["ownership", "sales", "comparables", "buildings"],
  },
  {
    id: "elpaso-sales-files", publisher: "elpaso-gis", rights: "elpaso-assessor", label: "El Paso County Assessor monthly and reappraisal sales", kind: "bulk-file",
    url: "https://assessor.elpasoco.com/assessordata/", joinKey: "PARCEL", refresh: "Monthly (one workbook per property type)",
    fields: { SALEDATE: "sale date (Excel serial)", SALEPRICE: "price", "ASR SALE COMMENT": "qualification", IMPSQFT: "building area", "YEAR BUILT": "year built", UNITS: "units", ZONING: "zoning", "PRIMARY LAND USE CODE": "land use" },
    excluded: ["OWNER NAME.1", "OWNER NAME.2"],
    feeds: ["sales", "comparables", "market"],
  },
  {
    id: "elpaso-zoning", publisher: "elpaso-gis", rights: "elpaso-gis", label: "El Paso County consolidated zoning (7 jurisdictions)", kind: "arcgis-layer",
    url: "https://gisservices.elpasoco.com/arcgis2/rest/services/Public/ZoningConsolidatedEPC/FeatureServer/0", joinKey: "spatial", refresh: "Per jurisdiction (SourceDate)",
    fields: { Zoning_Orig: "zoning code", ZoningOrig_Desc: "district name", ZoneCategory: "general category", Jurisdiction: "jurisdiction", SourceDate: "source date" },
    excluded: [], feeds: ["feasibility"],
  },
  {
    id: "elpaso-planning-projects", publisher: "elpaso-gis", rights: "elpaso-gis", label: "El Paso County development applications", kind: "arcgis-layer",
    url: "https://gisservices.elpasoco.com/arcgis2/rest/services/Public/PlanningProjects/MapServer/0", joinKey: "spatial (Parcels field lists schedule numbers)", refresh: "As filed",
    fields: { Project_Name: "project", File_Number: "file", Year: "year", Status: "status", Link: "EDARP page" }, excluded: [], feeds: ["feasibility"],
  },
  {
    id: "cos-base-zone", publisher: "cos-gis", rights: "cos-gis", label: "Colorado Springs base zoning with UDC standards", kind: "arcgis-layer",
    url: "https://gis.coloradosprings.gov/arcgis/rest/services/GeneralUse/PlanningZoning/MapServer/11", joinKey: "spatial", refresh: "last_edited_date",
    fields: { ZONE_CODE: "zoning code", DESCRIPT: "district name", ORD_NO: "ordinance", Allowed_Uses: "allowed uses", Dimensional_Standards: "setbacks and dimensions", ParkIng_Space_Requirements: "parking", Building_Design: "design standards" },
    excluded: [], feeds: ["feasibility"],
  },
  {
    id: "cos-stormwater", publisher: "cos-gis", rights: "cos-gis", label: "Colorado Springs storm lines and drainage fee basins", kind: "arcgis-layer",
    url: "https://gis.coloradosprings.gov/arcgis/rest/services/GeneralUse/PublicWorksStormwater/MapServer", joinKey: "spatial", refresh: "last_edited_date",
    fields: { "4.Type": "pipe type", "4.Material": "material", "4.Size_X": "size", "4.Installed": "installed", "6.NAME": "fee basin", "6.FEE": "fee" }, excluded: [], feeds: ["engineering"],
  },
  {
    id: "cos-buildings", publisher: "cos-gis", rights: "cos-gis", label: "Colorado Springs building footprints and heights", kind: "arcgis-layer",
    url: "https://gis.coloradosprings.gov/arcgis/rest/services/ZoningPortal/Buildings/MapServer/0", joinKey: "PARCEL", refresh: "Unknown",
    fields: { Building_Height: "height", ELEVATION: "base elevation", imp_stor: "stories" }, excluded: [], feeds: ["buildings"],
  },
  {
    id: "cos-geologic-hazards", publisher: "cos-gis", rights: "cos-gis", label: "Colorado Springs geologic hazards (expansive soils, dipping bedrock, coal subsidence, debris flow)", kind: "arcgis-layer",
    url: "https://gis.coloradosprings.gov/arcgis/rest/services/GeneralUse/GeologicHazards/MapServer", joinKey: "spatial", refresh: "Unknown",
    fields: { "5.Rating": "expansive soil rating" }, excluded: [], feeds: ["engineering"],
  },
];

/** Sources whose publisher has recorded written permission (flag set). Empty until then. */
export function connectableSources(env: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {}) {
  const approved = new Set(RESTRICTED_PUBLISHERS.filter((publisher) => env[publisher.flag] === "true").map((publisher) => publisher.id));
  return PENDING_SOURCES.filter((source) => approved.has(source.publisher));
}
