// City of Colorado Springs and El Paso County GIS layers as parcel inspection groups. RESTRICTED: both publishers
// reserve all rights, so a layer is queried only when source-rights-guard.ts allows its publisher
// (LAND_COS_DATA_APPROVED / LAND_ELPASO_DATA_APPROVED, set in .env.local for local development). Otherwise the group
// says it is withheld and nothing is requested. Groups appear only for parcels inside El Paso County.
// Layers and fields checked live 2026-11-28; adding a layer is one entry below.
import { parcelBounds, pointToParcelMeters, type InspectionGroup, type ParcelFinding, type ParcelGeometry } from "@/app/land-intelligence/parcel-inspection";
import { restrictedPublisher } from "@/app/land-intelligence/source-rights-guard";
import { arcgisFeatures } from "./arcgis-query";

const COS = "https://gis.coloradosprings.gov/arcgis/rest/services";
const EPC = "https://gisservices.elpasoco.com/arcgis2/rest/services";
/** El Paso County's extent (County boundary service, rounded out). */
export const EL_PASO_BOUNDS: [number, number, number, number] = [-105.08, 38.51, -104.05, 39.14];

type P = Record<string, unknown>;
const t = (value: unknown) => value == null ? "" : String(value).trim();
const join = (...parts: unknown[]) => parts.map(t).filter(Boolean).join(" · ");
const year = (value: unknown) => { const n = Number(value); return Number.isFinite(n) && n > 1e11 ? new Date(n).toISOString().slice(0, 10) : t(value); };
const https = (value: unknown) => /^https:\/\//i.test(t(value)) ? t(value) : "";

export type LocalLayer = { url: string; fields: string; near: number; tag: string; name: (p: P) => string; detail?: (p: P) => string; link?: (p: P) => string; date?: (p: P) => string };
export type LocalGroup = { id: string; label: string; source: string; note: string; layers: LocalLayer[] };

export const LOCAL_GROUPS: LocalGroup[] = [
  {
    id: "cos-stormwater", label: "Storm sewers and drainage basin", source: "City of Colorado Springs Stormwater (Public Works)",
    note: "City-mapped storm lines within 30 m of the parcel and the drainage fee basin it lies in (fees are set per basin). Inside city limits only. Mapped alignments are not a locate; use 811 before digging.",
    layers: [
      { url: `${COS}/GeneralUse/PublicWorksStormwater/MapServer/4`, fields: "OBJECTID,ID,Type,Material,Size_X,Size_Y,Installed,Owner,Basin", near: 30, tag: "line",
        name: (p) => `Storm ${t(p.Type).toLowerCase() || "line"}${t(p.Size_X) ? ` ${t(p.Size_X)}${t(p.Size_Y) && t(p.Size_Y) !== "0" ? `×${t(p.Size_Y)}` : ""} in` : ""}`,
        detail: (p) => join(t(p.Material), t(p.Owner) && `owner ${t(p.Owner)}`, t(p.Basin) && `basin ${t(p.Basin)}`, year(p.Installed) && `installed ${year(p.Installed)}`) },
      { url: `${COS}/GeneralUse/PublicWorksStormwater/MapServer/6`, fields: "OBJECTID,NAME,FEE", near: 0, tag: "basin",
        name: (p) => `Drainage fee basin: ${t(p.NAME) || "unnamed"}`, detail: (p) => t(p.FEE) ? `Basin fee as published: ${t(p.FEE)}` : "" },
    ],
  },
  {
    id: "cos-right-of-way", label: "City right-of-way", source: "City of Colorado Springs Right-of-Way Management",
    note: "Mapped city right-of-way polygons touching the parcel. A mapped line is not a survey; the recorded plat and deeds set the boundary.",
    layers: [{ url: `${COS}/GeneralUse/RightofWayManagement/MapServer/0`, fields: "OBJECTID,ID,ROW_Material,Jurisdiction,Owner,ROW_Maintenance,Installed", near: 0, tag: "row",
      name: (p) => `Right-of-way${t(p.ROW_Material) ? `: ${t(p.ROW_Material)}` : ""}`, detail: (p) => join(t(p.Jurisdiction), t(p.Owner) && `owner ${t(p.Owner)}`, t(p.ROW_Maintenance) && `maintenance ${t(p.ROW_Maintenance)}`) }],
  },
  {
    id: "local-surveys", label: "Survey monuments and construction plans", source: "City of Colorado Springs Public Works Engineering · El Paso County survey points",
    note: "City survey monuments within 300 m, City construction-plan sheets indexed within 60 m (as-builts and design plans), and County section-corner survey points within 400 m. Monuments are references, not this parcel's corners.",
    layers: [
      { url: `${COS}/GeneralUse/PublicWorksEngineering/MapServer/2`, fields: "OBJECTID,SurveyMonument_ID,Description,Year_", near: 300, tag: "monument",
        name: (p) => `Survey monument ${t(p.SurveyMonument_ID)}`.trim(), detail: (p) => join(t(p.Description), t(p.Year_) && `set ${t(p.Year_)}`) },
      { url: `${COS}/GeneralUse/PublicWorksEngineering/MapServer/0`, fields: "OBJECTID,PLAN_NUM,Project_Title,Sheet_No,Sheet_Name,WEB_LINK,DATE_ENTERED", near: 60, tag: "plan",
        name: (p) => t(p.Project_Title) || `Plan ${t(p.PLAN_NUM)}`, detail: (p) => join(t(p.PLAN_NUM) && `plan ${t(p.PLAN_NUM)}`, t(p.Sheet_Name) || (t(p.Sheet_No) && `sheet ${t(p.Sheet_No)}`)), link: (p) => https(p.WEB_LINK), date: (p) => year(p.DATE_ENTERED) },
      { url: `${EPC}/HubPublic/SurveyPoints/FeatureServer/0`, fields: "OBJECTID,NAME,ELEVATION,COLLECTMETHOD", near: 400, tag: "corner",
        name: (p) => `Section corner ${t(p.NAME)}`.trim(), detail: (p) => join(t(p.ELEVATION) && `elevation ${t(p.ELEVATION)}`, t(p.COLLECTMETHOD)) },
    ],
  },
  {
    id: "local-geologic-hazards", label: "Local geologic hazard maps", source: "City of Colorado Springs Geologic Hazards · El Paso County (PPROEM hazard study)",
    note: "City and County hazard maps on the parcel: expansive soils, dipping (heaving) bedrock, coal-mine subsidence, landslide susceptibility, debris flow, rockfall and sinkholes. Screening maps from CGS studies; a geotechnical report governs design.",
    layers: [
      { url: `${COS}/GeneralUse/GeologicHazards/MapServer/5`, fields: "OBJECTID,MUNm,Rating", near: 0, tag: "expansive", name: (p) => `Expansive soils${t(p.Rating) ? `, rating ${t(p.Rating)}` : ""}`, detail: (p) => t(p.MUNm) },
      { url: `${COS}/GeneralUse/GeologicHazards/MapServer/4`, fields: "OBJECTID", near: 0, tag: "dipping", name: () => "Dipping bedrock (heave-prone)" },
      { url: `${COS}/GeneralUse/GeologicHazards/MapServer/1`, fields: "OBJECTID,MINE_NAME,SUB_VALUE,F_DESC", near: 0, tag: "coal", name: (p) => `Coal-mine subsidence hazard${t(p.MINE_NAME) ? `: ${t(p.MINE_NAME)}` : ""}`, detail: (p) => join(t(p.F_DESC), t(p.SUB_VALUE) && `subsidence value ${t(p.SUB_VALUE)}`) },
      { url: `${COS}/GeneralUse/GeologicHazards/MapServer/0`, fields: "OID,Name", near: 0, tag: "landslide-city", name: (p) => `CGS landslide susceptibility${t(p.Name) ? `: ${t(p.Name)}` : ""}` },
      { url: `${COS}/GeneralUse/GeologicHazards/MapServer/6`, fields: "OBJECTID,Report_ID,Hyperlink", near: 0, tag: "debris-city", name: () => "Debris-flow area (City map)", detail: (p) => t(p.Report_ID) && `report ${t(p.Report_ID)}`, link: (p) => https(p.Hyperlink) },
      { url: `${EPC}/Public/TetraTechPPROEMHazards/FeatureServer/5`, fields: "OBJECTID,Title,Author,Map_Series,Confidence", near: 0, tag: "landslide-county", name: (p) => `Mapped landslide${t(p.Confidence) && !/^n\/?a$/i.test(t(p.Confidence)) ? ` (${t(p.Confidence)} confidence)` : ""}`, detail: (p) => join(t(p.Title), t(p.Author), t(p.Map_Series)) },
      { url: `${EPC}/Public/TetraTechPPROEMHazards/FeatureServer/3`, fields: "OBJECTID,RF_5", near: 0, tag: "rockfall", name: () => "Rockfall hazard area", detail: (p) => t(p.RF_5) },
      { url: `${EPC}/Public/TetraTechPPROEMHazards/FeatureServer/8`, fields: "OBJECTID,Report_ID,Hyperlink", near: 0, tag: "debris-county", name: () => "Debris-flow area (County map)", detail: (p) => t(p.Report_ID) && `report ${t(p.Report_ID)}`, link: (p) => https(p.Hyperlink) },
      { url: `${EPC}/Public/TetraTechPPROEMHazards/FeatureServer/2`, fields: "OBJECTID,Hazard,Formation,TT_Hazard", near: 0, tag: "sinkhole", name: (p) => `Subsidence / sinkhole hazard${t(p.Hazard) ? `: ${t(p.Hazard)}` : ""}`, detail: (p) => join(t(p.Formation), t(p.TT_Hazard)) },
    ],
  },
  {
    id: "cos-zoning-overlays", label: "City zoning overlays", source: "City of Colorado Springs Planning (zoning overlays)",
    note: "City overlay districts on the parcel (airport, Air Force Academy, high-rise, hillside, streamside, wildland-urban interface, historic, North Nevada, airport accident-potential zones, noise). Each adds standards on top of the base zone; the Unified Development Code governs.",
    layers: [
      ["1", "Airport overlay"], ["2", "USAFA overlay"], ["3", "High-rise overlay"], ["4", "Hillside overlay"], ["5", "Streamside buffer overlay"],
      ["6", "Wildland-urban interface overlay"], ["7", "Historic preservation overlay"], ["8", "North Nevada overlay"], ["9", "Airport accident potential zone"], ["10", "Airport noise contour"],
    ].map(([layer, label]): LocalLayer => ({ url: `${COS}/GeneralUse/PlanningZoning/MapServer/${layer}`, fields: "*", near: 0, tag: `overlay-${layer}`,
      name: (p) => `${label}${t(p.ZoningCode ?? p.APZType ?? p.CONTOUR ?? p.Contour) ? `: ${t(p.ZoningCode ?? p.APZType ?? p.CONTOUR ?? p.Contour)}` : ""}`,
      detail: (p) => t(p.ECP_Zone_Description) || t(p.Purpose).slice(0, 220) })),
  },
  {
    id: "local-development", label: "Development applications and plans", source: "City of Colorado Springs Planning · El Paso County Planning (EDARP)",
    note: "City planning applications within 150 m, City land-use entitlement files on the parcel, City master plans covering it, and County development projects within 150 m (EDARP). Status is as last published; open the file for decisions and conditions.",
    layers: [
      { url: `${COS}/Planning/PlanDevTracker_PRO/MapServer/0`, fields: "OBJECTID,record_id,record_type,record_name,record_description,record_status,record_address", near: 150, tag: "cos-app",
        name: (p) => t(p.record_name) || t(p.record_id) || "City planning application", detail: (p) => join(t(p.record_type), t(p.record_status), t(p.record_id), t(p.record_address), t(p.record_description).slice(0, 160)) },
      { url: `${COS}/GeneralUse/PlanningLandUseEntitlements/MapServer/4`, fields: "OBJECTID,FILE_NUM,LUIS", near: 0, tag: "cos-entitlement", name: (p) => `Entitlement file ${t(p.FILE_NUM) || t(p.LUIS)}`.trim(), detail: (p) => t(p.LUIS) && `LUIS ${t(p.LUIS)}` },
      { url: `${COS}/GeneralUse/PlanningCompPlan/MapServer/8`, fields: "OBJECTID,NAME,TYPE,UPDATED", near: 0, tag: "master-plan", name: (p) => `Master plan: ${t(p.NAME) || "unnamed"}`, detail: (p) => join(t(p.TYPE), year(p.UPDATED) && `updated ${year(p.UPDATED)}`) },
      { url: `${EPC}/Public/PlanningProjects/MapServer/0`, fields: "OBJECTID,Project_Name,File_Number,Year,Status,Link,Description", near: 150, tag: "epc-project",
        name: (p) => t(p.Project_Name) || `County file ${t(p.File_Number)}`, detail: (p) => join(t(p.File_Number), t(p.Status), t(p.Year), t(p.Description).slice(0, 160)), link: (p) => https(p.Link) },
    ],
  },
];

export const insideElPaso = (geometry: ParcelGeometry) => {
  const [west, south, east, north] = parcelBounds(geometry), [w, s, e, n] = EL_PASO_BOUNDS;
  return east >= w && west <= e && north >= s && south <= n;
};

function findings(group: LocalGroup, layer: LocalLayer, features: GeoJSON.Feature[], geometry: ParcelGeometry): ParcelFinding[] {
  return features.map((feature) => {
    const p = (feature.properties ?? {}) as P;
    const id = t(p.OBJECTID ?? p.objectid ?? p.OID ?? feature.id);
    const distance = feature.geometry?.type === "Point" ? pointToParcelMeters(feature.geometry.coordinates as [number, number], geometry) : null;
    return {
      id: `${group.id}:${layer.tag}:${id}`, name: layer.name(p), detail: layer.detail?.(p) ?? "",
      relationship: distance != null && distance > 1 ? "nearby" as const : "intersects" as const, distanceMeters: distance != null ? Math.round(distance) : null,
      sourceId: group.id, sourceRecordId: id, recordUrl: layer.link?.(p) || `${layer.url}/query?objectIds=${encodeURIComponent(id)}&outFields=*&f=pjson`,
      recordDate: layer.date?.(p) ?? "", geometry: feature.geometry, verification: "official_map" as const,
    };
  });
}

export async function localGroup(group: LocalGroup, geometry: ParcelGeometry, signal?: AbortSignal): Promise<InspectionGroup> {
  const base = { id: group.id, label: group.label, source: group.source, sourceUrl: group.layers[0].url.replace(/\/\d+$/, ""), note: group.note };
  const blocked = group.layers.map((layer) => restrictedPublisher(layer.url)).filter(Boolean);
  const allowed = group.layers.filter((layer) => !restrictedPublisher(layer.url));
  if (!allowed.length) return { ...base, status: "not_queried", note: `Withheld: ${Array.from(new Set(blocked.map((publisher) => publisher!.label))).join(" and ")} have not granted permission to republish this data. ${group.note}`, findings: [] };
  const settled = await Promise.allSettled(allowed.map((layer) => arcgisFeatures(layer.url, geometry, layer.fields, layer.near, signal)));
  const found = settled.flatMap((entry, index) => entry.status === "fulfilled" ? findings(group, allowed[index], entry.value.features, geometry) : []);
  found.sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0));
  const failed = settled.filter((entry) => entry.status === "rejected").length;
  const capped = settled.some((entry) => entry.status === "fulfilled" && entry.value.capped);
  const partial = failed > 0 || capped || blocked.length > 0;
  return { ...base, status: failed === settled.length ? "source_error" : partial ? "partial" : found.length ? "found" : "no_features",
    note: [failed ? `${failed} of ${settled.length} layers did not respond.` : "", blocked.length ? "Some layers are withheld pending permission." : "", group.note].filter(Boolean).join(" "), findings: found, recordLimit: 120 };
}

/** The local El Paso groups for a parcel inside the county; none elsewhere. */
export async function localGisGroups(geometry: ParcelGeometry, parcelKey: string, signal?: AbortSignal, onlyGroups?: string[]): Promise<InspectionGroup[]> {
  if (!parcelKey.startsWith("co:") || !insideElPaso(geometry)) return [];
  return Promise.all(LOCAL_GROUPS.filter((group) => !onlyGroups || onlyGroups.includes(group.id)).map((group) => localGroup(group, geometry, signal)));
}
