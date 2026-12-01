// Louisiana parcel colours. Most parish parcel layers publish no land use, so a parcel's map colour comes from the best
// public source available, in this order, and each parcel records which one it was (shown in the panel and map key):
//   1. the parish layer's own land use (Lafayette, Orleans where filled);
//   2. East Baton Rouge Planning Commission existing land use at the parcel's address points (data.brla.gov, Public Domain);
//   3. the occupancy of the largest mapped building on the parcel (FEMA/ORNL USA Structures, CC BY 4.0, nationwide);
//   4. zoning: the parish layer's own codes (Jefferson, Calcasieu) or New Orleans zoning districts (data.nola.gov, CC0).
// Zoning is last because it describes what is allowed, not what is there. Nothing is called vacant unless a source says
// vacant or undeveloped. Server-side enrichment runs once per map view, with a short time limit and a cache.
import type { ParcelCategory } from "./parcel-sources";
import { pointInParcel, type ParcelGeometry } from "./parcel-inspection";
import { polygonLabelPoint } from "./louisiana-distress";

export type UseSource = "parish land use" | "planning land use" | "building use" | "zoning";
export const USE_SOURCE_LABELS: Record<UseSource, string> = {
  "parish land use": "the parish's published land use",
  "planning land use": "the Planning Commission's existing land use",
  "building use": "the use of the largest mapped building (FEMA/ORNL USA Structures)",
  zoning: "zoning (what is allowed, not necessarily what is there)",
};

// ---------------------------------------------------------------------------------------------------------------------
// Code decoders (pure)

/** East Baton Rouge Planning Commission existing land use codes ("LDR", "C, UND"): the first listed use. */
export function ebrLandUse(code: string): { category: ParcelCategory; label: string } | null {
  const first = code.split(",")[0]?.trim().toUpperCase();
  const table: Record<string, [ParcelCategory, string]> = {
    LDR: ["residential", "Low-density residential"], MDR: ["residential", "Medium-density residential"], HDR: ["residential", "High-density residential"],
    C: ["commercial", "Commercial"], O: ["commercial", "Office"], I: ["industrial", "Industrial"], AG: ["agricultural", "Agricultural"],
    INST: ["public", "Institutional"], OS: ["public", "Open space"], P: ["public", "Park"], V: ["vacant", "Vacant"], UND: ["vacant", "Undeveloped"], U: ["other", "Utility"],
  };
  const hit = first ? table[first] : undefined;
  return hit ? { category: hit[0], label: hit[1] } : null;
}

/** USA Structures occupancy class. "Unclassified" says nothing, so it returns null. */
export function buildingUse(occupancy: string): ParcelCategory | null {
  const text = occupancy.trim().toLowerCase();
  if (text === "residential") return "residential";
  if (text === "commercial") return "commercial";
  if (text === "industrial") return "industrial";
  if (text === "agriculture") return "agricultural";
  if (["government", "education", "assembly"].includes(text)) return "public";
  return null;
}

/** Jefferson Parish zoning codes ("R1A", "C2/R1A", "IL/ILF"): the first code. Unknown codes stay unclassified. */
export function jeffersonZoning(code: string): ParcelCategory | null {
  const first = code.split("/")[0]?.trim().toUpperCase() ?? "";
  if (/^(R\d|RR\d|R1)/.test(first)) return "residential";
  if (/^(C\d|BC\d|GO\d|OBM\d|MUCD|TCMU|FC\d)$/.test(first)) return "commercial";
  if (/^(IL|IH|ILF|IMU|AIM)$/.test(first)) return "industrial";
  return null;
}

/** Zoning text in any parish ("(A1) AGRICULTRAL", "(C2) GENERAL COMMERICAL", "Historic Urban Two-Family Residential District"). Tolerates common misspellings. */
export function zoningText(text: string): ParcelCategory | null {
  const t = text.toLowerCase();
  if (!t || /zoned by (local )?municipal|^row$/.test(t)) return null;
  if (/residen|family|townho|manufactured home|mobile home|\brv\b|vehicle park|estate district/.test(t)) return "residential";
  if (/agri|farm|rural(?!.*residen)/.test(t)) return "agricultural";
  if (/indus|maritime|manufactur|warehouse/.test(t)) return "industrial";
  if (/comm?er|business|bussiness|buisiness|retail|office|mixed.?use/.test(t)) return "commercial";
  if (/open space|park|natural area|campus|educational|medical|institution|public|government|cemetery/.test(t)) return "public";
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// View enrichment (server)

type Feature = { type: "Feature"; id?: string | number; geometry: GeoJSON.Geometry; properties: Record<string, unknown> & { category?: ParcelCategory; categorySource?: string; useLabel?: string } };
type Point = { at: [number, number]; category: ParcelCategory; label: string; weight: number; shape?: ParcelGeometry; extent?: [number, number, number, number] };
const USA_STRUCTURES = "https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0";
const EBR_BOX: [number, number, number, number] = [-91.317, 30.312, -90.844, 30.72];
const ORLEANS_BOX: [number, number, number, number] = [-90.141, 29.866, -89.625, 30.199];
const overlaps = (a: number[], b: number[]) => a[2] >= b[0] && a[0] <= b[2] && a[3] >= b[1] && a[1] <= b[3];
const cache = new Map<string, { expires: number; points: { building: Point[]; planning: Point[]; zones: { polygon: ParcelGeometry; category: ParcelCategory; label: string }[] } }>();

async function getJson(url: string, signal: AbortSignal) {
  const response = await fetch(url, { cache: "no-store", signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

/** Mapped buildings in the view: centroid, occupancy and floor area (the largest building decides a parcel's colour). */
async function buildings(box: number[], signal: AbortSignal): Promise<Point[]> {
  // The service returns at most 2,000 buildings per request: dense city views are read in up to three pages.
  // Simplified footprints (about 1 m), so a townhome or condo unit parcel whose building centre lands on the
  // neighbouring unit or common lot can still be matched by the footprint covering the parcel's own centre.
  type Row = { properties?: Record<string, unknown>; geometry?: GeoJSON.Geometry | null };
  const rows: Row[] = [];
  for (let offset = 0; offset < 6000; offset += 2000) {
    const params = new URLSearchParams({ where: "1=1", geometry: box.join(","), geometryType: "esriGeometryEnvelope", inSR: "4326", outSR: "4326", spatialRel: "esriSpatialRelIntersects", outFields: "OCC_CLS,PRIM_OCC,SQFEET", returnGeometry: "true", maxAllowableOffset: "0.00001", orderByFields: "OBJECTID", resultOffset: String(offset), resultRecordCount: "2000", f: "geojson" });
    const json = await getJson(`${USA_STRUCTURES}/query?${params}`, signal) as { features?: Row[]; exceededTransferLimit?: boolean; properties?: { exceededTransferLimit?: boolean } };
    rows.push(...(json.features ?? []));
    if (!(json.exceededTransferLimit || json.properties?.exceededTransferLimit) || (json.features ?? []).length < 2000) break;
  }
  return rows.flatMap((f) => {
    const occupancy = String(f.properties?.OCC_CLS ?? ""), category = buildingUse(occupancy), g = f.geometry;
    if (!category || !g || (g.type !== "Polygon" && g.type !== "MultiPolygon")) return [];
    const shape = g as ParcelGeometry, at = polygonLabelPoint(shape);
    if (!at) return [];
    const detail = String(f.properties?.PRIM_OCC ?? "").trim();
    return [{ at, category, label: detail && !/unclassified/i.test(detail) ? `${occupancy}: ${detail}` : occupancy, weight: Number(f.properties?.SQFEET) || 1, shape, extent: boundsOf(shape) }];
  });
}

/** East Baton Rouge Planning Commission address points with existing land use. */
async function ebrPlanning(box: number[], signal: AbortSignal): Promise<Point[]> {
  const [w, s, e, n] = box;
  const url = `https://data.brla.gov/resource/re5c-hrw9.json?${new URLSearchParams({ $select: "existing_land_use,geo_location", $where: `within_box(geo_location, ${n}, ${w}, ${s}, ${e}) AND existing_land_use IS NOT NULL`, $limit: "6000" })}`;
  const rows = await getJson(url, signal) as { existing_land_use?: string; geo_location?: { latitude?: string; longitude?: string } }[];
  return rows.flatMap((r) => {
    const use = ebrLandUse(r.existing_land_use ?? ""), lat = Number(r.geo_location?.latitude), lng = Number(r.geo_location?.longitude);
    return use && Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng) ? [{ at: [lng, lat] as [number, number], category: use.category, label: use.label, weight: 1 }] : [];
  });
}

/** New Orleans zoning districts in the view. */
async function orleansZoning(box: number[], signal: AbortSignal) {
  const [w, s, e, n] = box;
  const ring = `POLYGON((${w} ${s}, ${e} ${s}, ${e} ${n}, ${w} ${n}, ${w} ${s}))`;
  const url = `https://data.nola.gov/resource/bizp-xi7c.json?${new URLSearchParams({ $select: "zoneclass,zonedesc,the_geom", $where: `intersects(the_geom, '${ring}')`, $limit: "400" })}`;
  const rows = await getJson(url, signal) as { zoneclass?: string; zonedesc?: string; the_geom?: GeoJSON.Geometry }[];
  return rows.flatMap((r) => {
    const category = zoningText(r.zonedesc ?? ""), g = r.the_geom;
    return category && g && (g.type === "Polygon" || g.type === "MultiPolygon") ? [{ polygon: g as ParcelGeometry, category, label: `${r.zoneclass ?? ""} ${r.zonedesc ?? ""}`.trim() }] : [];
  });
}

const boundsOf = (geometry: ParcelGeometry): [number, number, number, number] => {
  const rings = geometry.type === "Polygon" ? geometry.coordinates : geometry.coordinates.flat();
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const ring of rings) for (const [x, y] of ring) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
  return [w, s, e, n];
};

type ViewPoints = { building: Point[]; planning: Point[]; zones: Awaited<ReturnType<typeof orleansZoning>> };
const inFlight = new Map<string, Promise<ViewPoints>>();
/**
 * Buildings, planning land use and zoning for a map view: cached 10 minutes, and shared while in flight so the parcel
 * route can start the lookup at the same time as the parcel query (prefetchMapCategories) instead of after it.
 * A failed or timed-out lookup is used once but never cached, so the next view retries it.
 */
function viewPoints(box: [number, number, number, number], timeoutMs: number): Promise<ViewPoints> {
  const key = box.map((v) => v.toFixed(3)).join(",");
  const found = cache.get(key);
  if (found && found.expires >= Date.now()) return Promise.resolve(found.points);
  const pending = inFlight.get(key);
  if (pending) return pending;
  const run = (async () => {
    const signal = AbortSignal.timeout(timeoutMs);
    let failed = false;
    const fail = <T,>(empty: T) => () => { failed = true; return empty; };
    const [building, planning, zones] = await Promise.all([
      buildings(box, signal).catch(fail([] as Point[])),
      overlaps(box, EBR_BOX) ? ebrPlanning(box, signal).catch(fail([] as Point[])) : Promise.resolve([] as Point[]),
      overlaps(box, ORLEANS_BOX) ? orleansZoning(box, signal).catch(fail([] as Awaited<ReturnType<typeof orleansZoning>>)) : Promise.resolve([]),
    ]);
    const points = { building, planning, zones };
    if (!failed) {
      if (cache.size >= 300) cache.delete(cache.keys().next().value!);
      cache.set(key, { expires: Date.now() + 10 * 60_000, points });
    }
    return points;
  })().finally(() => inFlight.delete(key));
  inFlight.set(key, run);
  return run;
}

/** Starts the view lookup early (never throws); fillLouisianaCategories then reuses it. */
export function prefetchMapCategories(box: [number, number, number, number], timeoutMs = 6000) {
  void viewPoints(box, timeoutMs).catch(() => undefined);
}

/**
 * Colours Louisiana parcels in a map view that their parish layer leaves unclassified ("other"), or classified only by
 * zoning. Parcels already coloured from the parish's own land use are left as they are. Never throws: on any failure
 * or timeout the parcels keep their current colour.
 */
export async function fillLouisianaCategories<T extends Feature>(features: T[], box: [number, number, number, number], timeoutMs = 6000): Promise<T[]> {
  // Louisiana, final already: the parish's own land use, a homestead exemption (an owner-occupied home) or adjudicated
  // status. Other states: only parcels their statewide layer (and county fill-ins) left unclassified, which then take
  // the same building-use step (Utah publishes no land use at all; North Carolina counties often leave it blank).
  const candidates = features.filter((f) => (String(f.id ?? "").startsWith("la-")
    ? !["parish land use", "homestead", "adjudicated"].includes(String(f.properties.categorySource ?? ""))
    : f.properties.category === "other" && !f.properties.categorySource)
    && (f.geometry.type === "Polygon" || f.geometry.type === "MultiPolygon"));
  if (!candidates.length) return features;
  const { building, planning, zones } = await viewPoints(box, timeoutMs);
  const inside = (points: Point[], geometry: ParcelGeometry) => { const [w, s, e, n] = boundsOf(geometry); return points.filter((p) => p.at[0] >= w && p.at[0] <= e && p.at[1] >= s && p.at[1] <= n && pointInParcel(p.at, geometry)); };
  for (const feature of candidates) {
    const geometry = feature.geometry as ParcelGeometry;
    // 2. Planning Commission land use: the most common use among the parcel's address points.
    const plan = inside(planning, geometry);
    if (plan.length) {
      const counts = new Map<string, { point: Point; n: number }>();
      for (const p of plan) { const k = `${p.category}|${p.label}`; counts.set(k, { point: p, n: (counts.get(k)?.n ?? 0) + 1 }); }
      const top = Array.from(counts.values()).sort((a, b) => b.n - a.n)[0].point;
      Object.assign(feature.properties, { category: top.category, categorySource: "planning land use", useLabel: top.label });
      continue;
    }
    // 3. The largest mapped building on the parcel.
    // Else the building whose footprint covers the parcel's centre (unit parcels of a townhome row or condo block).
    const point = polygonLabelPoint(geometry);
    const built = inside(building, geometry).sort((a, b) => b.weight - a.weight)[0]
      ?? (point ? building.find((b) => b.shape && b.extent && point[0] >= b.extent[0] && point[0] <= b.extent[2] && point[1] >= b.extent[1] && point[1] <= b.extent[3] && pointInParcel(point, b.shape)) : undefined);
    if (built) { Object.assign(feature.properties, { category: built.category, categorySource: "building use", useLabel: built.label }); continue; }
    // 4. Zoning: the parish layer's own (already applied when it decoded) or New Orleans districts at the label point.
    if (feature.properties.categorySource === "zoning") continue;
    const zone = point ? zones.find((z) => pointInParcel(point, z.polygon)) : undefined;
    if (zone) Object.assign(feature.properties, { category: zone.category, categorySource: "zoning", useLabel: zone.label });
  }
  return features;
}
