// Louisiana Phase L2 parcel findings: engineering, oil and gas, coastal, environmental, buildings, permits and planning.
// Each group queries one authoritative service live and bounded to the selected parcel (no downloads). Rights come
// from louisiana-sources.ts: a pending source is not queried (status "not_queried") unless previewed locally.
// Proximity is never reported as impact: "nearby" findings carry a distance, and notes say what a record does not prove.
import { asGeometry, parcelBounds, parcelWkt, pointInParcel, type InspectionGroup, type ParcelFinding, type ParcelGeometry } from "@/app/land-intelligence/parcel-inspection";
export { asGeometry, parcelWkt };
const centreOf = (geometry: ParcelGeometry): GeoJSON.Point => { const [w, s, e, n] = parcelBounds(geometry); return { type: "Point", coordinates: [(w + e) / 2, (s + n) / 2] }; };
import { LA_SOURCES, laSourcePreview, laSourceUsable, type LaSourceId } from "@/app/land-intelligence/louisiana-sources";
import { LA_PARISHES } from "@/app/land-intelligence/louisiana-parishes";
import { laDistressGroup } from "./louisiana-distress";
import { arcgisFeatures, HostSkippedError, hostSkipped, noteHostFailure, noteHostSuccess, REQUEST_TIMEOUT_MS } from "./arcgis-query";
import { spatialRelation } from "./spatial-match";

type Props = Record<string, unknown>;
const t = (value: unknown) => value == null ? "" : String(value).replace(/\s+/g, " ").trim();
const num = (value: unknown) => { const n = Number(String(value ?? "").replace(/[$,]/g, "")); return value == null || value === "" || !Number.isFinite(n) ? null : n; };
const day = (value: unknown) => { const n = num(value); if (n != null && n > 100000) { const d = new Date(n); return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : ""; } const s = t(value); return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : ""; };
const join = (...parts: unknown[]) => parts.map(t).filter(Boolean).join(" · ");
const httpsUrl = (value: unknown) => { const s = t(value); return /^https:\/\//i.test(s) ? s : ""; };
const feet = (meters: number | null) => meters == null ? "" : `${Math.round(meters * 3.28084).toLocaleString("en-US")} ft from the parcel`;

type Base = { id: string; label: string; source: LaSourceId; sourceUrl: string; note: string };
/** Shared rights gate: a pending source is not queried outside local preview. */
function gate(base: Base): InspectionGroup | null {
  const src = LA_SOURCES[base.source];
  if (!laSourceUsable(base.source)) return { id: base.id, label: base.label, source: src.publisher, sourceUrl: base.sourceUrl, status: "not_queried", note: `Not queried: reuse rights are pending. ${src.basis} ${base.note}`, findings: [] };
  return null;
}
const noteFor = (base: Base) => `${laSourcePreview(base.source) ? "Local preview only (rights pending). " : ""}${base.note} ${LA_SOURCES[base.source].attribution}`;
function failed(base: Base, error: unknown, signal?: AbortSignal): InspectionGroup {
  const src = LA_SOURCES[base.source];
  const why = error instanceof HostSkippedError ? `skipped: ${error.message}` : signal?.aborted ? "did not answer within the inspection budget; reopen the parcel to retry" : "did not respond";
  return { id: base.id, label: base.label, source: src.publisher, sourceUrl: base.sourceUrl, status: "source_error", note: `${src.label} ${why}. ${noteFor(base)}`, findings: [] };
}

// ---------------------------------------------------------------------------------------------------------------------
// ArcGIS groups (config-driven)

type ArcSpec = Base & {
  url: string; fields: string; nearbyMeters: number; empty: "no_features" | "coverage_unknown";
  name: (p: Props) => string; detail: (p: Props) => string; recordId: (p: Props) => string;
  recordUrl?: (p: Props) => string; recordDate?: (p: Props) => string; informational?: (p: Props) => boolean; limit?: number;
};

async function arcGroup(spec: ArcSpec, geometry: ParcelGeometry, signal?: AbortSignal): Promise<InspectionGroup> {
  const blocked = gate(spec);
  if (blocked) return blocked;
  const src = LA_SOURCES[spec.source];
  try {
    const result = await arcgisFeatures(spec.url, geometry, spec.fields, spec.nearbyMeters, signal, {}, { nearShapes: true });
    const findings: ParcelFinding[] = result.features.map((feature) => {
      const p = (feature.properties ?? {}) as Props;
      const relation = spatialRelation(feature.geometry!, geometry, spec.nearbyMeters, true);
      const distance = relation?.distanceMeters ?? null;
      return {
        id: `${spec.id}:${spec.recordId(p) || feature.id}`, name: spec.name(p) || spec.label,
        detail: join(spec.detail(p), relation?.relationship === "nearby" ? feet(distance) : ""),
        relationship: relation?.relationship ?? "intersects", distanceMeters: distance, sourceId: spec.id, sourceRecordId: spec.recordId(p),
        recordUrl: spec.recordUrl?.(p) ?? "", recordDate: spec.recordDate?.(p) ?? "", geometry: feature.geometry!, verification: "official_map" as const,
        ...(spec.informational?.(p) ? { informational: true } : {}),
      };
    }).sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0)).slice(0, spec.limit ?? 120);
    return { id: spec.id, label: spec.label, source: src.publisher, sourceUrl: spec.sourceUrl, status: result.capped ? "partial" : findings.length ? "found" : spec.empty, note: noteFor(spec), findings, recordLimit: spec.limit ?? 120 };
  } catch (error) { return failed(spec, error, signal); }
}

const SONRIS = "https://sonris-gis.dnr.la.gov/arcgis/rest/services/DNRSvc";
const LDOTD = "https://maps.dotd.la.gov/road/rest/services/Roads_and_Highways_OpenData/FeatureServer";
const CPRA = "https://cimsgeo.coastal.louisiana.gov/arcgis/rest/services";
const LDWF = "https://gis.wlf.la.gov/arcgis/rest/services/LDWF_ExplorerMap_01/MapServer";
const USACE_NLD = "https://geospatial.sec.usace.army.mil/server/rest/services/Hosted";
// 2,000 ft: the same screening radius as Colorado's wells (no Louisiana setback is implied).
export const LA_WELL_RADIUS_METERS = 610;

export const LA_ARC_GROUPS: ArcSpec[] = [
  // Transportation and civil
  { id: "la-roads", label: "Road centerlines on or along the parcel", source: "ldotd", sourceUrl: `${LDOTD}/49`, url: `${LDOTD}/49`, nearbyMeters: 30, empty: "no_features",
    fields: "OBJECTID,FullName,RouteID,RouteClassCode,FeatureClassCode,SpeedCategory,FromLanes,OneWay,DataYear",
    name: (p) => t(p.FullName) || "Unnamed road segment", detail: (p) => join(p.FeatureClassCode && `feature class ${t(p.FeatureClassCode)}`, p.SpeedCategory && `speed category ${t(p.SpeedCategory)} mph`, p.FromLanes && `${t(p.FromLanes)} lanes`, p.DataYear && `data year ${t(p.DataYear)}`), recordId: (p) => t(p.OBJECTID),
    note: "LDOTD's statewide centerlines (685,620 segments) within 30 m of the parcel. A centerline next to a parcel does not prove legal access or a public right-of-way." },
  { id: "la-bridges", label: "Bridges within 250 m", source: "ldotd", sourceUrl: `${LDOTD}/24`, url: `${LDOTD}/24`, nearbyMeters: 250, empty: "no_features",
    fields: "OBJECTID,RecallNumber,BRKEY,RouteID,OnUnder,StructureType", name: (p) => `Bridge ${t(p.RecallNumber) || t(p.BRKEY)}`.trim(), detail: (p) => join(p.BRKEY && `structure key ${t(p.BRKEY)}`, p.RouteID && `route ${t(p.RouteID).replace(/_/g, " ")}`), recordId: (p) => t(p.BRKEY) || t(p.OBJECTID),
    note: "LDOTD bridge route events (12,961 statewide). Proximity is context only; condition ratings are in the federal National Bridge Inventory under the structure key." },
  { id: "rail-lines", label: "Rail lines within 250 m", source: "usdot-bts-rail", sourceUrl: "https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_North_American_Rail_Network_Lines/FeatureServer/0", url: "https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_North_American_Rail_Network_Lines/FeatureServer/0", nearbyMeters: 250, empty: "no_features",
    fields: "OBJECTID,FRAARCID,RROWNER1,TRKRGHTS1,SUBDIV,BRANCH,YARDNAME,NET,TRACKS,PASSNGR", name: (p) => `${t(p.RROWNER1) || "Rail"} line${t(p.SUBDIV) ? `, ${t(p.SUBDIV)} subdivision` : ""}`, detail: (p) => join(num(p.TRACKS) ? `${t(p.TRACKS)} track(s)` : "", p.YARDNAME && `yard ${t(p.YARDNAME)}`, p.PASSNGR && `passenger ${t(p.PASSNGR)}`, p.TRKRGHTS1 && `trackage rights ${t(p.TRKRGHTS1)}`), recordId: (p) => t(p.FRAARCID) || t(p.OBJECTID),
    note: "USDOT BTS national rail network lines within 250 m. Line positions are network-scale, not survey alignments." },
  // Oil, gas and geology (SONRIS, rights pending)
  { id: "la-oil-gas-wells", label: "Louisiana oil and gas wells (SONRIS) within 2,000 ft", source: "sonris", sourceUrl: `${SONRIS}/OC/MapServer/0`, url: `${SONRIS}/OC/MapServer/0`, nearbyMeters: LA_WELL_RADIUS_METERS, empty: "no_features",
    fields: "OBJECTID,WELL_SERIAL_NUM,WELL_NAME,WELL_NUM,API_NUM,LEGEND_DESC,ORG_OPER_NAME,FIELD_NAME,SPUD_DATE,ORPHANED_FLAG,MEASURED_DEPTH,HYPERLINK,GIS_UPD_DATE",
    name: (p) => join(`${t(p.WELL_NAME)} ${t(p.WELL_NUM)}`.trim() || "Oil or gas well", p.API_NUM && `API ${t(p.API_NUM)}`), detail: (p) => join(t(p.LEGEND_DESC).toLowerCase(), p.ORPHANED_FLAG && t(p.ORPHANED_FLAG) !== "N" && "flagged orphaned", p.ORG_OPER_NAME, p.FIELD_NAME && `${t(p.FIELD_NAME)} field`, day(p.SPUD_DATE) && `spudded ${day(p.SPUD_DATE).slice(0, 4)}`, num(p.MEASURED_DEPTH) && `${num(p.MEASURED_DEPTH)!.toLocaleString("en-US")} ft measured depth`),
    recordId: (p) => t(p.WELL_SERIAL_NUM), recordUrl: (p) => httpsUrl(p.HYPERLINK), recordDate: (p) => day(p.GIS_UPD_DATE),
    note: "SONRIS well surface locations (247,367 statewide), including plugged and permitted-but-undrilled wells. Distance is to the surface location; it does not show contamination or an effect on the parcel." },
  { id: "la-orphan-wells", label: "Orphaned-well inspections within 2,000 ft", source: "sonris", sourceUrl: `${SONRIS}/OC/MapServer/21`, url: `${SONRIS}/OC/MapServer/21`, nearbyMeters: LA_WELL_RADIUS_METERS, empty: "no_features",
    fields: "OBJECTID,WELL_SERIAL_NUM,PROGRAM,ORPHAN_PRIORITY,LAST_INSPECTION,WELL_STATUS_CODE,FIELD_NAME,HYPERLINK,REFRESH_DATE", name: (p) => `Orphaned well ${t(p.WELL_SERIAL_NUM)}`, detail: (p) => join(p.ORPHAN_PRIORITY && `orphan priority ${t(p.ORPHAN_PRIORITY)}`, p.PROGRAM, day(p.LAST_INSPECTION) && `last inspected ${day(p.LAST_INSPECTION)}`, p.FIELD_NAME && `${t(p.FIELD_NAME)} field`),
    recordId: (p) => t(p.WELL_SERIAL_NUM) || t(p.OBJECTID), recordUrl: (p) => httpsUrl(p.HYPERLINK), recordDate: (p) => day(p.LAST_INSPECTION),
    note: "Wells the Office of Conservation inspects as orphaned (no responsible operator). Listing is not a finding of a leak." },
  { id: "la-injection-wells", label: "Injection wells within 2,000 ft", source: "sonris", sourceUrl: `${SONRIS}/OC/MapServer/9`, url: `${SONRIS}/OC/MapServer/9`, nearbyMeters: LA_WELL_RADIUS_METERS, empty: "no_features",
    fields: "OBJECTID,WELL_SERIAL_NUM,WELL_NAME,WELL_NUM,API_NUM,WELL_CLASS_TYPE_CODE,LEGEND,WELL_STATUS_CODE,PERMIT_DATE,HYPERLINK",
    name: (p) => join(`${t(p.WELL_NAME)} ${t(p.WELL_NUM)}`.trim() || "Injection well", p.API_NUM && `API ${t(p.API_NUM)}`), detail: (p) => join(p.WELL_CLASS_TYPE_CODE && `class ${t(p.WELL_CLASS_TYPE_CODE)}`, day(p.PERMIT_DATE) && `permitted ${day(p.PERMIT_DATE).slice(0, 4)}`), recordId: (p) => t(p.WELL_SERIAL_NUM) || t(p.OBJECTID), recordUrl: (p) => httpsUrl(p.HYPERLINK),
    note: "Underground injection control wells (14,279 statewide)." },
  { id: "la-tank-batteries", label: "Oilfield tank batteries within 2,000 ft", source: "sonris", sourceUrl: `${SONRIS}/OC/MapServer/24`, url: `${SONRIS}/OC/MapServer/24`, nearbyMeters: LA_WELL_RADIUS_METERS, empty: "no_features",
    fields: "OBJECTID,NEAREST_ACTIVE_WELL,SUSPECTED_OPERATOR,UPDATE_DATE", name: () => "Tank battery", detail: (p) => join(p.SUSPECTED_OPERATOR && `suspected operator ${t(p.SUSPECTED_OPERATOR)}`, p.NEAREST_ACTIVE_WELL && `nearest active well ${t(p.NEAREST_ACTIVE_WELL)}`), recordId: (p) => t(p.OBJECTID), recordDate: (p) => day(p.UPDATE_DATE),
    note: "Mapped oilfield tank batteries (9,211 statewide)." },
  { id: "la-legacy-sites", label: "Oilfield legacy (contamination) lawsuits within 1 km", source: "sonris", sourceUrl: `${SONRIS}/OC/MapServer/18`, url: `${SONRIS}/OC/MapServer/18`, nearbyMeters: 1000, empty: "no_features",
    // Case titles name parties, so only the case number, court and counts are requested.
    fields: "OBJECTID,CASE_NUMBER,JURISDICTION_NAME,TOTAL_WELLS,REFRESH_DATE", name: (p) => `Legacy case ${t(p.CASE_NUMBER)}`.trim(), detail: (p) => join(p.JURISDICTION_NAME, p.TOTAL_WELLS && `${t(p.TOTAL_WELLS)} well(s) named`), recordId: (p) => t(p.CASE_NUMBER) || t(p.OBJECTID), recordDate: (p) => day(p.REFRESH_DATE),
    note: "Reference points of oilfield contamination (\"legacy\") lawsuits referred to the Office of Conservation (616 statewide). A case point is not the contaminated area." },
  { id: "la-water-wells", label: "Registered water wells within 500 m", source: "sonris", sourceUrl: `${SONRIS}/OC/MapServer/6`, url: `${SONRIS}/OC/MapServer/6`, nearbyMeters: 500, empty: "no_features",
    // Owner, owner number, driller and site address fields are never requested.
    // SONRIS's own field names (the ArcGIS Online copy truncates them); checked 2026-11-29.
    fields: "OBJECTID,WATER_WELL_NUM,WELL_DEPTH,USE_DESCRIPTION,WELL_STATUS,AQUIFER_NAME,DATE_COMPLETED,YIELD", name: (p) => `Water well ${t(p.WATER_WELL_NUM)}`.trim(), detail: (p) => join(p.USE_DESCRIPTION, p.WELL_STATUS, p.AQUIFER_NAME, num(p.WELL_DEPTH) && `${num(p.WELL_DEPTH)} ft deep`, p.DATE_COMPLETED && `completed ${t(p.DATE_COMPLETED)}`), recordId: (p) => t(p.WATER_WELL_NUM) || t(p.OBJECTID),
    note: "Registered water wells (231,551 statewide). A nearby well's depth or aquifer is context, not a measurement of groundwater under this parcel." },
  { id: "la-caverns", label: "Salt-dome caverns within 2 km", source: "sonris", sourceUrl: `${SONRIS}/Caverns/MapServer/1`, url: `${SONRIS}/Caverns/MapServer/1`, nearbyMeters: 2000, empty: "no_features",
    fields: "OBJECTID,WELL_SERIAL_NUM,SALT_DOME,PERMITTED_USE,CAVERN_STATUS,TOTAL_CAPACITY", name: (p) => `${t(p.SALT_DOME) || "Salt dome"} cavern`, detail: (p) => join(p.PERMITTED_USE, p.CAVERN_STATUS, p.TOTAL_CAPACITY && `capacity ${t(p.TOTAL_CAPACITY)}`), recordId: (p) => t(p.WELL_SERIAL_NUM) || t(p.OBJECTID),
    note: "Solution-mined salt caverns (storage and brine; 273 statewide). Proximity is geological context; it does not indicate sinkhole risk at the parcel." },
  { id: "la-state-leases", label: "State mineral leases on the parcel", source: "sonris", sourceUrl: `${SONRIS}/OMR/MapServer/0`, url: `${SONRIS}/OMR/MapServer/0`, nearbyMeters: 0, empty: "no_features",
    fields: "OBJECTID,LEASE_NUM,STATE_LEAS,LEASE_CLASS_CODE_DESCR,SALE_DATE,ACRES,HYPERLINK", name: (p) => `State lease ${t(p.LEASE_NUM) || t(p.STATE_LEAS)}`, detail: (p) => join(p.LEASE_CLASS_CODE_DESCR, day(p.SALE_DATE) && `sold ${day(p.SALE_DATE)}`, num(p.ACRES) && `${num(p.ACRES)!.toLocaleString("en-US")} acres`), recordId: (p) => t(p.LEASE_NUM) || t(p.OBJECTID), recordUrl: (p) => httpsUrl(p.HYPERLINK),
    note: "Active State of Louisiana mineral leases (state-owned lands and water bottoms). Private mineral rights are recorded in parish conveyance records and are not shown." },
  // Coastal (SONRIS OCM, CPRA, LDWF: rights pending)
  { id: "la-coastal-zone", label: "Louisiana Coastal Zone", source: "sonris", sourceUrl: `${SONRIS}/OCM/MapServer/26`, url: `${SONRIS}/OCM/MapServer/26`, nearbyMeters: 0, empty: "no_features",
    fields: "OBJECTID,REVISION,UPDATE_", name: () => "Inside the State Coastal Zone", detail: (p) => join(p.REVISION && `boundary revision ${t(p.REVISION)}`), recordId: (p) => t(p.OBJECTID),
    note: "Work in the coastal zone may need a Coastal Use Permit from the Office of Coastal Management." },
  { id: "la-coastal-permits", label: "Coastal use permits on the parcel", source: "sonris", sourceUrl: `${SONRIS}/OCM/MapServer/16`, url: `${SONRIS}/OCM/MapServer/16`, nearbyMeters: 0, empty: "no_features",
    fields: "OBJECTID,CUPNO,TYPE,ACRES", name: (p) => `Coastal use permit ${t(p.CUPNO)}`.trim(), detail: (p) => join(p.TYPE, num(p.ACRES) && `${num(p.ACRES)} acres`), recordId: (p) => t(p.CUPNO) || t(p.OBJECTID),
    note: "Coastal use permit areas (39,404 polygons statewide)." },
  { id: "la-cpra-projects", label: "Coastal protection and restoration projects within 1 km", source: "cpra", sourceUrl: `${CPRA}/prot_rest/CPRA_Projects/MapServer/0`, url: `${CPRA}/prot_rest/CPRA_Projects/MapServer/0`, nearbyMeters: 1000, empty: "no_features",
    fields: "*", name: (p) => t(p["CPRA_Polys_WGS84.STATE_ID"]) ? `CPRA project ${t(p["CPRA_Polys_WGS84.STATE_ID"])}` : "CPRA project", detail: (p) => join(p["Project_Status_List.PROJ_STATUS"] ?? p["CPRA_Polys_WGS84.WEB_STATUS"], num(p["CPRA_Polys_WGS84.ACRES"]) && `${Math.round(num(p["CPRA_Polys_WGS84.ACRES"])!)} acres`), recordId: (p) => t(p["CPRA_Polys_WGS84.STATE_ID"]) || t(p["CPRA_Polys_WGS84.OBJECTID"]),
    note: "CPRA protection and restoration project footprints (1,042). A project boundary is not a construction schedule." },
  { id: "la-levee-gates", label: "Levee and floodgates within 1 km", source: "cpra", sourceUrl: `${CPRA}/LIMS/LeveeGates/MapServer/0`, url: `${CPRA}/LIMS/LeveeGates/MapServer/0`, nearbyMeters: 1000, empty: "no_features",
    fields: "ESRI_OID,GateCode,OperatingAgency,ProjectName,GateType,DefaultStatus,SillElevation", name: (p) => `${t(p.GateType) || "Gate"} ${t(p.GateCode)}`.trim(), detail: (p) => join(p.ProjectName, p.OperatingAgency, p.DefaultStatus && `default ${t(p.DefaultStatus)}`, p.SillElevation && `sill elevation ${t(p.SillElevation)} (datum not stated)`), recordId: (p) => t(p.GateCode) || t(p.ESRI_OID),
    note: "CPRA levee information system gates (705). Protection level and accreditation are not shown." },
  { id: "la-oyster-leases", label: "Oyster leases within 250 m", source: "ldwf", sourceUrl: `${LDWF}/2`, url: `${LDWF}/2`, nearbyMeters: 250, empty: "no_features",
    // Lessee names and mailing addresses are in this layer and are never requested.
    fields: "OBJECTID,LEASE_NUMB,ACRES,EXPIRES,ACTIVE", name: (p) => `Oyster lease ${t(p.LEASE_NUMB)}`.trim(), detail: (p) => join(num(p.ACRES) && `${num(p.ACRES)} acres`, p.ACTIVE && `active: ${t(p.ACTIVE)}`, day(p.EXPIRES) && `expires ${day(p.EXPIRES)}`), recordId: (p) => t(p.LEASE_NUMB) || t(p.OBJECTID),
    note: "State oyster leases on public water bottoms (7,865)." },
  { id: "la-water-bottoms", label: "State-claimed water bottoms on the parcel", source: "ldwf", sourceUrl: `${LDWF}/6`, url: `${LDWF}/6`, nearbyMeters: 0, empty: "no_features",
    fields: "OBJECTID,NAME,TITLE_ID,STATECLAIM", name: (p) => t(p.NAME) || "State water bottom", detail: (p) => join(p.STATECLAIM && `state claim ${t(p.STATECLAIM)}`, p.TITLE_ID && `title ${t(p.TITLE_ID)}`), recordId: (p) => t(p.TITLE_ID) || t(p.OBJECTID),
    note: "Water bottoms claimed by the State (Office of State Lands). Coastal parcels can overlap open water after land loss; ownership needs a title review." },
  // Environmental (federal, cleared)
  { id: "epa-cleanups", label: "EPA cleanup sites within 500 m", source: "epa-cimc", sourceUrl: "https://services.arcgis.com/cJ9YHowT8TU7DUyn/ArcGIS/rest/services/Cleanups/FeatureServer/0", url: "https://services.arcgis.com/cJ9YHowT8TU7DUyn/ArcGIS/rest/services/Cleanups/FeatureServer/0", nearbyMeters: 500, empty: "coverage_unknown",
    fields: "OBJECTID,REGISTRY_ID,LOCATION_ADDRESS,CITY_NAME,SF_SITE_ID,SF_NPL_CODE,RCRA_HANDLER_ID,BF_PROPERTY_ID",
    name: (p) => t(p.LOCATION_ADDRESS) ? `Cleanup site, ${t(p.LOCATION_ADDRESS)}` : "EPA cleanup site", detail: (p) => join(p.SF_SITE_ID && `Superfund${t(p.SF_NPL_CODE) ? ` (NPL ${t(p.SF_NPL_CODE)})` : ""}`, p.RCRA_HANDLER_ID && "RCRA corrective action", p.BF_PROPERTY_ID && "Brownfield", p.CITY_NAME), recordId: (p) => t(p.REGISTRY_ID) || t(p.OBJECTID),
    recordUrl: (p) => t(p.REGISTRY_ID) ? `https://echo.epa.gov/detailed-facility-report?fid=${encodeURIComponent(t(p.REGISTRY_ID))}` : "",
    note: "EPA Superfund, RCRA corrective action and brownfield sites (1,084 in Louisiana). A nearby site is not evidence of contamination on this parcel; LDEQ remediation files are not connected." },
  { id: "critical-habitat", label: "Critical habitat on the parcel", source: "usfws-critical-habitat", sourceUrl: "https://services.arcgis.com/QVENGdaPbd4LUkLV/arcgis/rest/services/USFWS_Critical_Habitat/FeatureServer/0", url: "https://services.arcgis.com/QVENGdaPbd4LUkLV/arcgis/rest/services/USFWS_Critical_Habitat/FeatureServer/0", nearbyMeters: 0, empty: "no_features",
    fields: "OBJECTID,comname,sciname,listing_status,unitname,effectdate,fedreg", name: (p) => t(p.comname) || t(p.sciname) || "Critical habitat", detail: (p) => join(p.sciname, p.listing_status, p.unitname, p.fedreg && `Federal Register ${t(p.fedreg)}`), recordId: (p) => join(p.comname, p.unitname) || t(p.OBJECTID), recordDate: (p) => day(p.effectdate),
    note: "Designated critical habitat for listed species. Designation matters mainly for federal actions; it is not a species survey." },
  { id: "huc12-watershed", label: "Watershed (HUC-12)", source: "usgs-wbd", sourceUrl: "https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/6", url: "https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/6", nearbyMeters: 0, empty: "coverage_unknown",
    fields: "objectid,huc12,name,areaacres,tohuc,humod", name: (p) => `${t(p.name)} watershed`, detail: (p) => join(`HUC ${t(p.huc12)}`, num(p.areaacres) && `${Math.round(num(p.areaacres)!).toLocaleString("en-US")} acres`, p.tohuc && `drains to ${t(p.tohuc)}`), recordId: (p) => t(p.huc12), informational: () => true,
    note: "The subwatershed the parcel drains to. Context only." },
  { id: "nri-tract", label: "FEMA National Risk Index (census tract, modeled)", source: "fema-nri", sourceUrl: "https://services.arcgis.com/XG15cJAlne2vxtgt/arcgis/rest/services/National_Risk_Index_Census_Tracts/FeatureServer/0", url: "https://services.arcgis.com/XG15cJAlne2vxtgt/arcgis/rest/services/National_Risk_Index_Census_Tracts/FeatureServer/0", nearbyMeters: 0, empty: "coverage_unknown",
    fields: "OBJECTID,TRACTFIPS,RISK_RATNG,EAL_RATNG,HRCN_RISKR,CFLD_RISKR,IFLD_RISKR,SOVI_RATNG,RESL_RATNG",
    name: (p) => `Tract ${t(p.TRACTFIPS)}: overall risk ${t(p.RISK_RATNG).toLowerCase()}`, detail: (p) => join(p.HRCN_RISKR && `hurricane ${t(p.HRCN_RISKR).toLowerCase()}`, p.CFLD_RISKR && `coastal flooding ${t(p.CFLD_RISKR).toLowerCase()}`, p.IFLD_RISKR && `inland flooding ${t(p.IFLD_RISKR).toLowerCase()}`, p.SOVI_RATNG && `social vulnerability ${t(p.SOVI_RATNG).toLowerCase()}`), recordId: (p) => t(p.TRACTFIPS), informational: () => true,
    note: "Modeled ratings for the whole census tract, relative to all U.S. tracts. They describe the area, not this property, and are not flood zones." },
  // Phase L3: levees (USACE National Levee Database) and Opportunity Zones (HUD); both federal and cleared.
  { id: "la-levees", label: "USACE levees within 1 km", source: "usace-levees", sourceUrl: `${USACE_NLD}/USACE_Embankments/FeatureServer/4`, url: `${USACE_NLD}/USACE_Embankments/FeatureServer/4`, nearbyMeters: 1000, empty: "no_features",
    fields: "objectid,name,segment_na,system_nam,levee_type,lsac_ratin,system_is_", name: (p) => t(p.name) || t(p.segment_na) || "Levee segment",
    detail: (p) => join(t(p.system_nam) && `system ${t(p.system_nam)}`, t(p.levee_type) && t(p.levee_type).toLowerCase(), t(p.lsac_ratin) && `USACE risk rating (LSAC) ${t(p.lsac_ratin).toLowerCase()}`), recordId: (p) => t(p.objectid),
    recordUrl: () => "https://levees.sec.usace.army.mil/",
    note: "Levee embankments in USACE-program systems from the National Levee Database. Non-federal levees are not in this layer, so a blank result does not mean no levee. A levee reduces flood risk; it does not remove it." },
  { id: "la-leveed-areas", label: "USACE leveed area", source: "usace-levees", sourceUrl: `${USACE_NLD}/USACE_Leveed_Areas/FeatureServer/5`, url: `${USACE_NLD}/USACE_Leveed_Areas/FeatureServer/5`, nearbyMeters: 0, empty: "no_features",
    fields: "objectid,system_nam,lsac_ratin,fema_accre,last_updat,area_sq_mi", name: (p) => `Inside the ${t(p.system_nam) || "mapped"} leveed area`,
    detail: (p) => join(t(p.lsac_ratin) && `USACE risk rating (LSAC) ${t(p.lsac_ratin).toLowerCase()}`, t(p.fema_accre) && `FEMA: ${t(p.fema_accre).toLowerCase()}`, t(p.last_updat) && `record updated ${t(p.last_updat)}`), recordId: (p) => t(p.objectid),
    recordUrl: () => "https://levees.sec.usace.army.mil/", informational: () => true,
    note: "The area USACE maps as behind a levee system. Accreditation decides whether FEMA's flood maps credit the levee; \"non accredited\" means they do not. Residual flood risk remains." },
  { id: "opportunity-zone", label: "Qualified Opportunity Zone", source: "hud-opportunity-zones", sourceUrl: "https://services.arcgis.com/VTyQ9soqVukalItT/arcgis/rest/services/Opportunity_Zones/FeatureServer/13", url: "https://services.arcgis.com/VTyQ9soqVukalItT/arcgis/rest/services/Opportunity_Zones/FeatureServer/13", nearbyMeters: 0, empty: "no_features",
    fields: "OBJECTID,GEOID10,STATE,COUNTY,TRACT,Rural", name: (p) => `Opportunity Zone tract ${t(p.GEOID10)}`, detail: (p) => join(t(p.Rural) === "Y" ? "rural tract" : t(p.Rural) === "N" ? "non-rural tract" : "", "2010 census tract geography"), recordId: (p) => t(p.GEOID10) || t(p.OBJECTID), informational: () => true,
    note: "Census tracts designated as Qualified Opportunity Zones by the U.S. Treasury (2018 designations, 2010 tract boundaries). The tax benefit depends on investing through a Qualified Opportunity Fund and on current federal law; this is not tax advice." },
];

// Parish and city zoning layers found in Phase L3 (no licence stated: preview only). Picked by parish.
const LAFAYETTE_ZONING: ArcSpec = { id: "la-zoning-local", label: "Parish and city zoning (preview)", source: "lafayette-lcg", sourceUrl: "https://maps.lafayettela.gov/arcgis/rest/services/BaseLayers/LCG_UDC_Zoning/MapServer/0", url: "https://maps.lafayettela.gov/arcgis/rest/services/BaseLayers/LCG_UDC_Zoning/MapServer/0", nearbyMeters: 0, empty: "coverage_unknown",
  fields: "OBJECTID,UDC_ZONING,UDC_DESCRIPTION,CONDITIONAL_ZONING,LAST_EDITED_DATE", name: (p) => `Zoning ${t(p.UDC_ZONING) || "not recorded"}`, detail: (p) => join(t(p.UDC_DESCRIPTION).toLowerCase(), t(p.CONDITIONAL_ZONING)), recordId: (p) => t(p.OBJECTID), recordDate: (p) => day(p.LAST_EDITED_DATE),
  note: "Lafayette Unified Development Code zoning districts (1,012 polygons). Confirm with Lafayette Consolidated Government Planning, Zoning and Development." };
const SHREVEPORT_ZONING: ArcSpec = { id: "la-zoning-local", label: "Parish and city zoning (preview)", source: "shreveport-gis", sourceUrl: "https://services3.arcgis.com/cEsSI6IR59h5UGE4/arcgis/rest/services/MPC_Zoning06022026_view/FeatureServer/32", url: "https://services3.arcgis.com/cEsSI6IR59h5UGE4/arcgis/rest/services/MPC_Zoning06022026_view/FeatureServer/32", nearbyMeters: 0, empty: "coverage_unknown",
  fields: "FID,GEOGNO,BASE_ZONE,PRV_ZONE", name: (p) => `Zoning ${t(p.BASE_ZONE) || "not recorded"}`, detail: (p) => join(t(p.GEOGNO) && `geographic number ${t(p.GEOGNO)}`, t(p.PRV_ZONE) && t(p.PRV_ZONE) !== t(p.BASE_ZONE) && `previously ${t(p.PRV_ZONE)}`), recordId: (p) => t(p.GEOGNO) || t(p.FID),
  note: "Shreveport-Caddo Metropolitan Planning Commission official zoning by parcel (110,614 records, 2026 release). Confirm with the MPC." };
const inBox = (b: number[], [w, s, e, n]: readonly number[]) => b[2] >= w && b[0] <= e && b[3] >= s && b[1] <= n;
export async function laLocalZoningGroup(geometry: ParcelGeometry, signal?: AbortSignal): Promise<InspectionGroup> {
  const b = parcelBounds(geometry);
  const box = (fips: string) => LA_PARISHES.find((parish) => parish.fips === fips)!.bbox;
  if (inBox(b, box("22055"))) return arcGroup(LAFAYETTE_ZONING, geometry, signal);
  if (inBox(b, box("22017"))) return arcGroup(SHREVEPORT_ZONING, geometry, signal);
  return { id: "la-zoning-local", label: "Parish and city zoning (preview)", source: "Parish and city planning offices", sourceUrl: LAFAYETTE_ZONING.sourceUrl, status: "outside_coverage", note: "Zoning is connected for East Baton Rouge and New Orleans (zoning section); Lafayette and Shreveport layers await permission. Most Louisiana parishes publish no zoning map service.", findings: [] };
}

export const laArcGroups = (geometry: ParcelGeometry, signal?: AbortSignal) => LA_ARC_GROUPS.map((spec) => arcGroup(spec, geometry, signal));

/** The national federal groups above (cleared U.S. government sources), reused outside Louisiana. */
export const FEDERAL_GROUP_IDS = ["rail-lines", "epa-cleanups", "critical-habitat", "huc12-watershed", "nri-tract", "la-levees", "la-leveed-areas", "opportunity-zone"] as const;
const FEDERAL_NOTES: Partial<Record<(typeof FEDERAL_GROUP_IDS)[number], string>> = {
  "epa-cleanups": "EPA Superfund, RCRA corrective action and brownfield sites within 500 m. A nearby site is not evidence of contamination on this parcel; state remediation files are not connected.",
};
export const federalArcGroups = (geometry: ParcelGeometry, signal?: AbortSignal) => LA_ARC_GROUPS
  .filter((spec) => (FEDERAL_GROUP_IDS as readonly string[]).includes(spec.id))
  .map((spec) => arcGroup({ ...spec, note: FEDERAL_NOTES[spec.id as (typeof FEDERAL_GROUP_IDS)[number]] ?? spec.note }, geometry, signal));

// ---------------------------------------------------------------------------------------------------------------------
// Socrata (data.brla.gov Public Domain; data.nola.gov CC0): parcel-bounded queries, never personal columns.


export async function soda(domain: string, dataset: string, params: Record<string, string>, signal?: AbortSignal): Promise<Props[]> {
  const url = `https://${domain}/resource/${dataset}.json?${new URLSearchParams(params)}`;
  if (hostSkipped(url)) throw new HostSkippedError(`${domain} did not respond to a recent request, so it is skipped for a few minutes`);
  let raw: string, ok: boolean;
  try {
    const response = await fetch(url, { cache: "no-store", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]) : AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    ok = response.ok; raw = await response.text();
  } catch (error) { noteHostFailure(url, error, !!signal?.aborted); throw error; }
  noteHostSuccess(url);
  if (!ok || raw.length > 3_000_000) throw new Error("Open data query failed");
  const json = JSON.parse(raw);
  if (!Array.isArray(json)) throw new Error("Unexpected open data response");
  return json as Props[];
}

const EBR = "data.brla.gov", NOLA = "data.nola.gov";
const inEbr = (b: number[]) => b[2] >= -91.317 && b[0] <= -90.844 && b[3] >= 30.312 && b[1] <= 30.72;
const inOrleans = (b: number[]) => b[2] >= -90.141 && b[0] <= -89.625 && b[3] >= 29.866 && b[1] <= 30.199;
/** GeoJSON from a Socrata point/polygon column, or a Point from a "location" column ({ latitude, longitude } strings). */

/** Building footprints with year built, floors, height and ground/roof elevation (EBR); footprints only (Orleans). */
export async function laBuildingsGroup(geometry: ParcelGeometry, signal?: AbortSignal): Promise<InspectionGroup> {
  const base: Base = { id: "la-buildings", label: "Building footprints and characteristics", source: "ebr-open-data", sourceUrl: "https://data.brla.gov/d/w2dv-n5tp", note: "" };
  const b = parcelBounds(geometry), wkt = parcelWkt(geometry);
  if (inEbr(b)) {
    try {
      const rows = await soda(EBR, "w2dv-n5tp", { $where: `intersects(the_geom, '${wkt}')`, $select: "id,year_built,area_sqft,number_floor,height_feet,ground_elevation_ft,rooftop_elevation_ft,structure_type,the_geom", $limit: "60" }, signal);
      const findings = rows.flatMap((r): ParcelFinding[] => {
        const g = asGeometry(r.the_geom); if (!g) return [];
        const relation = spatialRelation(g, geometry, 0); if (!relation) return [];
        const year = num(r.year_built);
        return [{ id: `la-buildings:ebr:${t(r.id)}`, name: `Building${num(r.area_sqft) ? `, ${num(r.area_sqft)!.toLocaleString("en-US")} sq ft footprint` : ""}`,
          detail: join(year && year > 1700 && year <= new Date().getFullYear() ? `built ${year}` : "year built not published", num(r.number_floor) && `${num(r.number_floor)} floor(s)`, num(r.height_feet) && `${num(r.height_feet)} ft tall`, num(r.ground_elevation_ft) != null && `ground elevation ${num(r.ground_elevation_ft)} ft`, num(r.rooftop_elevation_ft) != null && `roof elevation ${num(r.rooftop_elevation_ft)} ft (vertical datum not stated by the publisher)`, r.structure_type),
          relationship: relation.relationship, distanceMeters: relation.distanceMeters, sourceId: "la-buildings", sourceRecordId: t(r.id), recordUrl: "https://data.brla.gov/d/w2dv-n5tp", recordDate: "", geometry: g, verification: "official_map" }];
      });
      return { id: base.id, label: base.label, source: "East Baton Rouge Department of Information Services", sourceUrl: base.sourceUrl, status: findings.length ? "found" : "no_features", note: `EBR building footprints (197,392) with the city-parish's published year built, floors, height and elevations, all in feet. ${LA_SOURCES["ebr-open-data"].attribution}`, findings, recordLimit: 60 };
    } catch (error) { return failed({ ...base, note: "EBR building footprints." }, error, signal); }
  }
  if (inOrleans(b)) {
    const nola: Base = { ...base, source: "nola-open-data", sourceUrl: "https://data.nola.gov/d/prh5-qsuf", note: "" };
    try {
      const rows = await soda(NOLA, "prh5-qsuf", { $where: `intersects(the_geom, '${wkt}')`, $select: "objectid,geopin,activestatus,the_geom", $limit: "60" }, signal);
      const findings = rows.flatMap((r): ParcelFinding[] => {
        const g = asGeometry(r.the_geom); if (!g) return [];
        const relation = spatialRelation(g, geometry, 0); if (!relation) return [];
        return [{ id: `la-buildings:nola:${t(r.objectid)}`, name: "Building footprint", detail: join(r.geopin && `geopin ${t(r.geopin)}`, "characteristics not published with this layer"), relationship: relation.relationship, distanceMeters: relation.distanceMeters, sourceId: "la-buildings", sourceRecordId: t(r.objectid), recordUrl: "https://data.nola.gov/d/prh5-qsuf", recordDate: "", geometry: g, verification: "official_map" }];
      });
      return { id: base.id, label: base.label, source: "City of New Orleans eGIS", sourceUrl: nola.sourceUrl, status: findings.length ? "found" : "no_features", note: `New Orleans building footprints (162,486); permits below carry building area, beds and baths. ${LA_SOURCES["nola-open-data"].attribution}`, findings, recordLimit: 60 };
    } catch (error) { return failed({ ...nola, note: "New Orleans building footprints." }, error, signal); }
  }
  return { id: base.id, label: base.label, source: "Parish open data", sourceUrl: base.sourceUrl, status: "outside_coverage", note: "Building characteristics are connected for East Baton Rouge and Orleans; FEMA/ORNL USA Structures footprints cover the rest of Louisiana (above).", findings: [] };
}

/** Building permits inside the parcel (EBR and New Orleans). Owner, applicant and contractor names are never requested. */
export async function laPermitsGroup(geometry: ParcelGeometry, signal?: AbortSignal): Promise<InspectionGroup> {
  const b = parcelBounds(geometry), wkt = parcelWkt(geometry);
  const make = (src: LaSourceId, url: string, publisher: string, note: string, findings: ParcelFinding[], capped: boolean): InspectionGroup => ({ id: "la-permits", label: "Building permits on the parcel", source: publisher, sourceUrl: url, status: capped ? "partial" : findings.length ? "found" : "no_features", note: `${note} A permit is not proof that work was completed. ${LA_SOURCES[src].attribution}`, findings, recordLimit: 40 });
  if (inEbr(b)) {
    const base: Base = { id: "la-permits", label: "Building permits on the parcel", source: "ebr-open-data", sourceUrl: "https://data.brla.gov/d/7fq7-8j7r", note: "EBR building permits." };
    try {
      const rows = await soda(EBR, "7fq7-8j7r", { $where: `within_polygon(geolocation, '${wkt}')`, $select: "permitnumber,permittype,designation,projectdescription,squarefootage,projectvalue,issueddate,creationdate,address,geolocation", $order: "issueddate DESC", $limit: "41" }, signal);
      const findings = rows.slice(0, 40).map((r): ParcelFinding => ({ id: `la-permits:ebr:${t(r.permitnumber)}`, name: `${t(r.permittype) || "Permit"} ${t(r.permitnumber)}`.trim(),
        detail: join(day(r.issueddate) && `issued ${day(r.issueddate)}`, r.designation, num(r.squarefootage) && `${num(r.squarefootage)!.toLocaleString("en-US")} sq ft`, num(r.projectvalue) && `$${num(r.projectvalue)!.toLocaleString("en-US")} project value`, t(r.projectdescription).slice(0, 160)),
        relationship: "inside", distanceMeters: 0, sourceId: "la-permits", sourceRecordId: t(r.permitnumber), recordUrl: "https://data.brla.gov/d/7fq7-8j7r", recordDate: day(r.issueddate) || day(r.creationdate), geometry: asGeometry(r.geolocation) ?? centreOf(geometry), verification: "official_map" }));
      return make("ebr-open-data", base.sourceUrl, "EBR Permits and Inspections", "EBR building permits (145,342, updated daily) located inside the parcel, newest first.", findings, rows.length > 40);
    } catch (error) { return failed(base, error, signal); }
  }
  if (inOrleans(b)) {
    const base: Base = { id: "la-permits", label: "Building permits on the parcel", source: "nola-open-data", sourceUrl: "https://data.nola.gov/d/rcm3-fn58", note: "New Orleans permits." };
    try {
      const rows = await soda(NOLA, "rcm3-fn58", { $where: `within_polygon(location_1, '${wkt}')`, $select: "numstring,type,description,filingdate,issuedate,currentstatus,landuse,bldgarea,constrval,beds,baths,zoning,historicdistrict,location_1", $order: "filingdate DESC", $limit: "41" }, signal);
      const findings = rows.slice(0, 40).map((r): ParcelFinding => ({ id: `la-permits:nola:${t(r.numstring)}`, name: `${t(r.type) || "Permit"} ${t(r.numstring)}`.trim(),
        detail: join(day(r.issuedate) ? `issued ${day(r.issuedate)}` : day(r.filingdate) && `filed ${day(r.filingdate)}`, r.currentstatus, r.landuse, num(r.bldgarea) && `${num(r.bldgarea)!.toLocaleString("en-US")} sq ft building area`, num(r.beds) && `${num(r.beds)} beds`, num(r.baths) && `${num(r.baths)} baths`, num(r.constrval) && `$${num(r.constrval)!.toLocaleString("en-US")} construction value`, r.historicdistrict && `historic district ${t(r.historicdistrict)}`),
        relationship: "inside", distanceMeters: 0, sourceId: "la-permits", sourceRecordId: t(r.numstring), recordUrl: "https://data.nola.gov/d/rcm3-fn58", recordDate: day(r.issuedate) || day(r.filingdate), geometry: asGeometry(r.location_1) ?? centreOf(geometry), verification: "official_map" }));
      return make("nola-open-data", base.sourceUrl, "City of New Orleans Safety and Permits", "New Orleans permits (350,938, updated daily) located inside the parcel, newest first. Zero beds, baths or area mean not reported.", findings, rows.length > 40);
    } catch (error) { return failed(base, error, signal); }
  }
  return { id: "la-permits", label: "Building permits on the parcel", source: "Parish open data", sourceUrl: "https://data.brla.gov/d/7fq7-8j7r", status: "outside_coverage", note: "Permits are connected for East Baton Rouge and New Orleans.", findings: [] };
}

/** EBR planning record at the parcel: zoning, existing and future land use, overlays and service districts. */
export async function laPlanningGroup(geometry: ParcelGeometry, signal?: AbortSignal): Promise<InspectionGroup> {
  const base: Base = { id: "la-planning", label: "Zoning, land use and districts", source: "ebr-open-data", sourceUrl: "https://data.brla.gov/d/re5c-hrw9", note: "" };
  if (!inEbr(parcelBounds(geometry))) return { id: base.id, label: base.label, source: "City-Parish Planning Commission", sourceUrl: base.sourceUrl, status: "outside_coverage", note: "The parcel-level planning record is connected for East Baton Rouge; zoning for New Orleans is in the zoning section.", findings: [] };
  try {
    const rows = await soda(EBR, "re5c-hrw9", { $where: `within_polygon(geo_location, '${parcelWkt(geometry)}')`, $select: "address_point_id,full_address,zoning_type,existing_land_use,future_land_use,historic_district,historic_landmark,enterprise_zone,economic_dev_zone,redevelopment_district,udd_name,udod_name,design_level,fire_district,school_district,police_district,council_dist_no,industrial_area,subdivision,geo_location", $limit: "30" }, signal);
    // One finding per distinct planning profile (several address points on one parcel usually repeat it).
    const seen = new Set<string>();
    const findings = rows.flatMap((r): ParcelFinding[] => {
      const key = [r.zoning_type, r.existing_land_use, r.future_land_use, r.historic_district, r.enterprise_zone, r.economic_dev_zone, r.redevelopment_district, r.fire_district, r.school_district].map(t).join("|");
      if (seen.has(key)) return []; seen.add(key);
      return [{ id: `la-planning:${t(r.address_point_id)}`, name: `Zoning ${t(r.zoning_type) || "not recorded"}${t(r.full_address) ? ` at ${t(r.full_address)}` : ""}`,
        detail: join(r.existing_land_use && `existing land use ${t(r.existing_land_use)}`, r.future_land_use && `future land use ${t(r.future_land_use)}`, r.design_level && `design level ${t(r.design_level)}`, t(r.historic_district) && `historic district ${t(r.historic_district)}`, t(r.historic_landmark) && `landmark ${t(r.historic_landmark)}`, /^yes$/i.test(t(r.enterprise_zone)) && "enterprise zone", /^yes$/i.test(t(r.economic_dev_zone)) && "economic development zone", r.redevelopment_district && `redevelopment district ${t(r.redevelopment_district)}`, r.udd_name && `urban design district ${t(r.udd_name)}`, r.fire_district && `fire: ${t(r.fire_district)}`, r.school_district && `school: ${t(r.school_district)}`, r.council_dist_no && `council district ${t(r.council_dist_no)}`),
        relationship: "inside", distanceMeters: 0, sourceId: "la-planning", sourceRecordId: t(r.address_point_id), recordUrl: base.sourceUrl, recordDate: "", geometry: asGeometry(r.geo_location) ?? centreOf(geometry), verification: "official_map" }];
    });
    return { id: base.id, label: base.label, source: "City-Parish Planning Commission", sourceUrl: base.sourceUrl, status: findings.length ? "found" : "coverage_unknown", note: `The Planning Commission's property information for address points inside the parcel (223,056 statewide in the parish). Codes are the Commission's; confirm with the Unified Development Code. ${LA_SOURCES["ebr-open-data"].attribution}`, findings, recordLimit: 30 };
  } catch (error) { return failed({ ...base, note: "EBR planning record." }, error, signal); }
}

/** NSI structures inside the parcel: occupancy, stories, foundation type and height, ground elevation (rights pending). */
export async function nsiGroup(geometry: ParcelGeometry, signal?: AbortSignal): Promise<InspectionGroup> {
  const base: Base = { id: "nsi-structures", label: "Structures: foundation, stories, elevation (NSI)", source: "usace-nsi", sourceUrl: "https://nsi.sec.usace.army.mil/nsiapi/structures", note: "USACE National Structure Inventory points inside the parcel. NSI values are modeled from multiple sources and are not an elevation certificate." };
  const blocked = gate(base);
  if (blocked) return blocked;
  const ring = (geometry.type === "Polygon" ? geometry.coordinates[0] : geometry.coordinates[0][0]);
  const step = Math.max(1, Math.ceil(ring.length / 60));
  const coords = ring.filter((_, i) => i % step === 0 || i === ring.length - 1).map(([x, y]) => `${x.toFixed(6)},${y.toFixed(6)}`).join(",");
  const url = `${base.sourceUrl}?bbox=${coords}`;
  try {
    if (hostSkipped(url)) throw new HostSkippedError("nsi.sec.usace.army.mil did not respond to a recent request, so it is skipped for a few minutes");
    let raw: string;
    try { const response = await fetch(url, { cache: "no-store", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]) : AbortSignal.timeout(REQUEST_TIMEOUT_MS) }); raw = await response.text(); if (!response.ok) throw new Error(`HTTP ${response.status}`); }
    catch (error) { noteHostFailure(url, error, !!signal?.aborted); throw error; }
    noteHostSuccess(url);
    const features = ((JSON.parse(raw).features ?? []) as GeoJSON.Feature[]).filter((f) => f.geometry?.type === "Point" && pointInParcel((f.geometry as GeoJSON.Point).coordinates as [number, number], geometry)).slice(0, 40);
    const findings = features.map((f): ParcelFinding => { const p = (f.properties ?? {}) as Props; return {
      id: `nsi:${t(p.fd_id) || t(p.bid)}`, name: `${t(p.occtype) || "Structure"}${num(p.sqft) ? `, ${num(p.sqft)!.toLocaleString("en-US")} sq ft` : ""}`,
      detail: join(num(p.num_story) && `${num(p.num_story)} stor${num(p.num_story) === 1 ? "y" : "ies"}`, p.found_type && `foundation type ${t(p.found_type)}`, num(p.found_ht) != null && `foundation height ${num(p.found_ht)} ft`, num(p.ground_elv) != null && `ground elevation ${Math.round(num(p.ground_elv)! * 10) / 10} ft`, num(p.med_yr_blt) && `median year built ${num(p.med_yr_blt)} (area estimate)`, p.firmzone && `NSI flood zone ${t(p.firmzone)}`),
      relationship: "inside", distanceMeters: 0, sourceId: "nsi-structures", sourceRecordId: t(p.fd_id), recordUrl: "", recordDate: "", geometry: f.geometry!, verification: "derived" }; });
    return { id: base.id, label: base.label, source: LA_SOURCES["usace-nsi"].publisher, sourceUrl: base.sourceUrl, status: findings.length ? "found" : "no_features", note: noteFor(base), findings, recordLimit: 40 };
  } catch (error) { return failed(base, error, signal); }
}

/** CPRA 2023 Master Plan subsidence raster at the parcel centroid (rights pending). */
export async function laSubsidenceGroup(geometry: ParcelGeometry, signal?: AbortSignal): Promise<InspectionGroup> {
  const base: Base = { id: "la-subsidence", label: "Subsidence (CPRA 2023 Master Plan, modeled)", source: "cpra", sourceUrl: `${CPRA}/subsidence/cmp2023_subsidence/MapServer`, note: "CPRA's modeled subsidence surface for the 2023 Coastal Master Plan, read at the parcel centre. The service does not state the unit; CPRA's Master Plan documentation should be checked before use. Modeled, not a survey of this parcel." };
  const blocked = gate(base);
  if (blocked) return blocked;
  const [w, s, e, n] = parcelBounds(geometry), x = (w + e) / 2, y = (s + n) / 2;
  const url = `${base.sourceUrl}/identify?${new URLSearchParams({ geometry: `${x},${y}`, geometryType: "esriGeometryPoint", sr: "4326", layers: "all", tolerance: "1", mapExtent: `${x - 0.01},${y - 0.01},${x + 0.01},${y + 0.01}`, imageDisplay: "400,400,96", returnGeometry: "false", f: "json" })}`;
  try {
    if (hostSkipped(url)) throw new HostSkippedError("cimsgeo.coastal.louisiana.gov did not respond to a recent request, so it is skipped for a few minutes");
    let json: { results?: { attributes?: Record<string, string> }[] };
    try { const response = await fetch(url, { cache: "no-store", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]) : AbortSignal.timeout(REQUEST_TIMEOUT_MS) }); json = await response.json(); }
    catch (error) { noteHostFailure(url, error, !!signal?.aborted); throw error; }
    noteHostSuccess(url);
    const raw = json.results?.[0]?.attributes?.["Stretch.Pixel Value"] ?? json.results?.[0]?.attributes?.["Pixel Value"];
    const value = num(raw);
    const findings: ParcelFinding[] = value == null || /nodata/i.test(String(raw)) ? [] : [{ id: "la-subsidence:centre", name: `Modeled subsidence value ${Math.round(value * 100) / 100} (unit not stated by the service)`, detail: "CPRA 2023 Coastal Master Plan subsidence surface at the parcel centre", relationship: "inside", distanceMeters: 0, sourceId: "la-subsidence", sourceRecordId: "cmp2023_subsidence", recordUrl: "https://coastal.la.gov/our-plan/2023-coastal-master-plan/", recordDate: "", geometry: { type: "Point", coordinates: [x, y] }, verification: "derived", informational: true }];
    return { id: base.id, label: base.label, source: LA_SOURCES.cpra.publisher, sourceUrl: base.sourceUrl, status: findings.length ? "found" : "coverage_unknown", note: noteFor(base), findings };
  } catch (error) { return failed(base, error, signal); }
}

/** Every Louisiana group for one parcel (the inspection route adds these only for Louisiana parcels). */
export function louisianaGroups(geometry: ParcelGeometry, signal?: AbortSignal, site = false): Promise<InspectionGroup>[] {
  return [...laArcGroups(geometry, signal), laBuildingsGroup(geometry, signal), laPermitsGroup(geometry, signal), laPlanningGroup(geometry, signal), nsiGroup(geometry, signal), laSubsidenceGroup(geometry, signal),
    // A site study area already is the search area; parcels also show records within 100 m.
    laLocalZoningGroup(geometry, signal), laDistressGroup(geometry, signal, site ? 0 : 100)];
}
