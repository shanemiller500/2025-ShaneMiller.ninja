// Utah inspection groups (TEXAS_UTAH_IMPLEMENTATION_PLAN.md, Utah items approved 2026-12-05): UDOT bridges with
// condition ratings, UDOT traffic counts on nearby state routes, and Utah Geological Survey landslide mapping. Each
// queries one public service live and bounded to the selected parcel; nothing is downloaded or stored.
// UDOT states its data is supplied "for reference" (bridges) and "for informational purposes and must be field
// verified" (UPLAN); notes repeat that. Proximity is never reported as impact.
import type { InspectionGroup, ParcelFinding, ParcelGeometry } from "@/app/land-intelligence/parcel-inspection";
import { arcgisFeatures, HostSkippedError } from "./arcgis-query";
import { spatialRelation } from "./spatial-match";

type Props = Record<string, unknown>;
const t = (value: unknown) => value == null ? "" : String(value).replace(/\s+/g, " ").trim();
/** UDOT publishes -1 (and "Unknown (NBI)") for missing values. */
const known = (value: unknown) => { const n = Number(value); return value == null || value === "" || !Number.isFinite(n) || n < 0 ? null : n; };
/** Blank, "-1", "Unknown (NBI)" and punctuation-only values (UDOT names some structures ",") read as missing. */
const knownText = (value: unknown) => { const s = t(value); return !/[A-Za-z0-9]/.test(s) || /^unknown/i.test(s) || s === "-1" ? "" : s; };
const day = (value: unknown) => { const n = known(value); return n && n > 100000 ? new Date(n).toISOString().slice(0, 10) : ""; };
/** Text parts only: a skipped part (false, null, 0) never prints. */
const join = (...parts: unknown[]) => parts.filter((part): part is string => typeof part === "string").map(t).filter(Boolean).join(" · ");
/** UDOT records an unknown construction year as 1900 (883 structures on 2026-12-05; none in 1899 or 1901). */
const builtYear = (value: unknown) => { const n = known(value); return n && n > 1900 ? n : null; };
/**
 * OWNER_NAME holds the NBI owner code ("01 State Highway Agency", "02 County Hwy Agency") or, for UDOT's own minor
 * structures, a category ("83 State Sign Structure", "82 State Wall Structure"): the 8x codes are shown as a type.
 */
export function udotOwner(value: unknown) {
  const text = knownText(value);
  if (!text) return "";
  if (/^NLIS\b/i.test(text)) return "no longer in service";
  const match = text.match(/^(\d{2})\s+(.+)$/);
  if (!match) return text.toLowerCase();
  return /^8\d$/.test(match[1]) ? `type: ${match[2].toLowerCase()}` : `owner: ${match[2].replace(/\bHwy\b/, "Highway").replace(/\bAg(e)?$/, "Agency")}`;
}
const feet = (meters: number | null) => meters == null ? "" : `${Math.round(meters * 3.28084).toLocaleString("en-US")} ft from the parcel`;

export const UDOT_BRIDGES = "https://maps.udot.utah.gov/central/rest/services/UDOT/UDOTBridgesOpenData/MapServer/0";
export const UDOT_AADT = "https://services.arcgis.com/pA2nEVnB6tquxgOW/arcgis/rest/services/AADT2024_Unrounded/FeatureServer/3";
export const UGS_LANDSLIDES = "https://services1.arcgis.com/99lidPhWCzftIe9K/arcgis/rest/services/LandslideInventoryPolygons/FeatureServer/0";

type Spec = {
  id: string; label: string; source: string; url: string; fields: string; nearbyMeters: number; empty: "no_features" | "coverage_unknown"; note: string; limit: number;
  name: (p: Props) => string; detail: (p: Props) => string; recordId: (p: Props) => string; recordDate?: (p: Props) => string; informational?: (p: Props) => boolean;
};

export const UTAH_SPECS: Spec[] = [
  { id: "utah-bridges", label: "UDOT bridges and structures within 250 m", source: "Utah Department of Transportation", url: UDOT_BRIDGES, nearbyMeters: 250, empty: "no_features", limit: 40,
    fields: "OBJECTID,STRUCTURE_NUMBER,STRUCT_NAME,FACILITY,OWNER_NAME,YEAR_BUILT,AVERAGE_DAILY_TRAFFIC,AVERAGE_DAILY_TRAFFIC_YEAR,DECK_RATING_DESC,SUPERSTRUCTURE_RATING_DESC,SUBSTRUCTURE_RATING_DESC,CULVERT_RATING_DESC,SUFFICIENCY_RATING,INSPECTION_DATE",
    name: (p) => join(knownText(p.STRUCT_NAME) || "Bridge or structure", knownText(p.STRUCTURE_NUMBER) && `structure ${knownText(p.STRUCTURE_NUMBER)}`),
    detail: (p) => join(
      builtYear(p.YEAR_BUILT) ? `built ${builtYear(p.YEAR_BUILT)}` : "",
      knownText(p.DECK_RATING_DESC) && `deck ${knownText(p.DECK_RATING_DESC).toLowerCase()}`,
      knownText(p.SUPERSTRUCTURE_RATING_DESC) && `superstructure ${knownText(p.SUPERSTRUCTURE_RATING_DESC).toLowerCase()}`,
      knownText(p.SUBSTRUCTURE_RATING_DESC) && `substructure ${knownText(p.SUBSTRUCTURE_RATING_DESC).toLowerCase()}`,
      knownText(p.CULVERT_RATING_DESC) && `culvert ${knownText(p.CULVERT_RATING_DESC).toLowerCase()}`,
      known(p.SUFFICIENCY_RATING) != null ? `sufficiency rating ${known(p.SUFFICIENCY_RATING)}` : "",
      known(p.AVERAGE_DAILY_TRAFFIC) ? `${known(p.AVERAGE_DAILY_TRAFFIC)!.toLocaleString("en-US")} vehicles/day${known(p.AVERAGE_DAILY_TRAFFIC_YEAR) ? ` (${known(p.AVERAGE_DAILY_TRAFFIC_YEAR)})` : ""}` : "",
      udotOwner(p.OWNER_NAME)),
    recordId: (p) => knownText(p.STRUCTURE_NUMBER) || t(p.OBJECTID), recordDate: (p) => day(p.INSPECTION_DATE),
    note: "UDOT's bridge and structure inventory (4,439 structures, refreshed daily from its bridge management system), with condition ratings where inspected. UDOT supplies it for reference; ratings describe the structure, not the parcel, and a nearby structure does not establish access." },
  { id: "utah-traffic", label: "UDOT traffic counts on routes within 30 m", source: "Utah Department of Transportation", url: UDOT_AADT, nearbyMeters: 30, empty: "no_features", limit: 20,
    fields: "OBJECTID,Station,RouteID,DESC_,AADT2024,AADT2019,SUTRK2024,CUTRK2024",
    name: (p) => t(p.DESC_) || `Route ${t(p.RouteID)}`,
    detail: (p) => {
      const now = known(p.AADT2024), before = known(p.AADT2019), single = known(p.SUTRK2024), combo = known(p.CUTRK2024);
      // Shares of AADT; 0 on both means trucks were not counted on this segment, so no share is shown.
      const trucks = (single ?? 0) + (combo ?? 0) > 0 ? Math.round(((single ?? 0) + (combo ?? 0)) * 1000) / 10 : null;
      return join(now != null && `${now.toLocaleString("en-US")} vehicles/day (2024 AADT)`, now != null && before ? `${before.toLocaleString("en-US")} in 2019` : "", trucks != null && `${trucks}% trucks`, t(p.RouteID) && `route ${t(p.RouteID)}`, t(p.Station) && `count station ${t(p.Station)}`);
    },
    recordId: (p) => t(p.Station) || t(p.OBJECTID),
    note: "Annual average daily traffic on state routes (UDOT, 2024, unrounded), for segments within 30 m of the parcel. Counts are segment estimates for informational use and must be field verified; a road next to a parcel does not prove legal access. Local streets are not counted." },
  { id: "utah-landslides", label: "Mapped landslides (Utah Geological Survey)", source: "Utah Geological Survey via UGRC", url: UGS_LANDSLIDES, nearbyMeters: 100, empty: "coverage_unknown", limit: 30,
    fields: "OBJECTID,d_name,d_move_type,activity,confidence,category",
    name: (p) => t(p.d_name) || "Mapped landslide deposit",
    detail: (p) => join(t(p.activity) && `activity ${t(p.activity).toLowerCase()}`, t(p.confidence) && `mapping confidence ${t(p.confidence).toLowerCase()}`, t(p.d_move_type) && t(p.d_move_type).toLowerCase()),
    recordId: (p) => t(p.OBJECTID),
    note: "UGS landslide inventory polygons (mapped from lidar, aerial photography and fieldwork; last updated 2016) on or within 100 m of the parcel. Mapping is incomplete statewide, so no result does not mean no landslide hazard; a site-specific geotechnical study is the authority." },
];

async function utahGroup(spec: Spec, geometry: ParcelGeometry, signal?: AbortSignal): Promise<InspectionGroup> {
  try {
    const result = await arcgisFeatures(spec.url, geometry, spec.fields, spec.nearbyMeters, signal, {}, { nearShapes: true });
    const findings: ParcelFinding[] = result.features.map((feature) => {
      const p = (feature.properties ?? {}) as Props;
      const relation = spatialRelation(feature.geometry!, geometry, spec.nearbyMeters, true);
      return {
        id: `${spec.id}:${spec.recordId(p) || feature.id}`, name: spec.name(p),
        detail: join(spec.detail(p), relation?.relationship === "nearby" ? feet(relation.distanceMeters ?? null) : ""),
        relationship: relation?.relationship ?? "intersects", distanceMeters: relation?.distanceMeters ?? null, sourceId: spec.id, sourceRecordId: spec.recordId(p),
        recordUrl: spec.url, recordDate: spec.recordDate?.(p) ?? "", geometry: feature.geometry!, verification: "official_map" as const,
        ...(spec.informational?.(p) ? { informational: true } : {}),
      };
    }).sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0)).slice(0, spec.limit);
    return { id: spec.id, label: spec.label, source: spec.source, sourceUrl: spec.url, status: result.capped ? "partial" : findings.length ? "found" : spec.empty, note: spec.note, findings, recordLimit: spec.limit };
  } catch (error) {
    const why = error instanceof HostSkippedError ? `was skipped: ${error.message}` : signal?.aborted ? "did not answer within the inspection budget; reopen the parcel to retry" : "did not respond";
    return { id: spec.id, label: spec.label, source: spec.source, sourceUrl: spec.url, status: "source_error", note: `${spec.source} ${why}. ${spec.note}`, findings: [] };
  }
}

export const UTAH_GROUP_IDS = UTAH_SPECS.map((spec) => spec.id);
export const utahGroups = (geometry: ParcelGeometry, signal?: AbortSignal) => UTAH_SPECS.map((spec) => utahGroup(spec, geometry, signal));
