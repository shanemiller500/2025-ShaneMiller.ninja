import type { Coord } from "./geometry";

export type ParcelGeometry = GeoJSON.Polygon | GeoJSON.MultiPolygon;
export type InspectionStatus = "found" | "no_features" | "coverage_unknown" | "outside_coverage" | "not_queried" | "partial" | "unavailable" | "source_error";
export type ParcelFinding = {
  id: string;
  name: string;
  detail: string;
  relationship: "intersects" | "inside" | "nearby";
  distanceMeters: number | null;
  sourceId: string;
  sourceRecordId: string;
  recordUrl: string;
  recordDate: string;
  geometry: GeoJSON.Geometry;
  verification?: "official_map" | "derived" | "unverified";
  /** Shown with the group but not counted as a constraint (e.g. a non-burnable or low wildfire class). */
  informational?: boolean;
  positionalAccuracyMeters?: number | null;
  /** Louisiana distressed-property record behind this finding (Phase L3). */
  distress?: import("./louisiana-distress").LaDistressRecord;
};
export type InspectionIssue = { code: string; message: string; retryable: boolean; httpStatus?: number; retryAfter?: string };
export type InspectionGroup = {
  issue?: InspectionIssue;
  id: string;
  label: string;
  source: string;
  sourceUrl: string;
  status: InspectionStatus;
  note: string;
  findings: ParcelFinding[];
  checkedAt?: string;
  coverage?: "confirmed" | "unknown" | "outside";
  recordLimit?: number;
  /** Wall time this group took on the server (diagnostics; set by the inspection route). */
  elapsedMs?: number;
};
/** A location-based study area (Phase L3): never a parcel, so it carries no owner, acreage, value or legal description. */
export type SiteStudy = { center: [number, number]; radiusMeters: number | null; drawn: boolean; areaSquareMeters: number; parish: { fips: string; name: string } | null; state: string };
export type ParcelInspectionReport = { requestedGroups?: string[]; parcelKey: string; checkedAt: string; groups: InspectionGroup[]; geometry?: ParcelGeometry; geometrySource?: string;
  /** Present on site reports only. */
  site?: SiteStudy;
  /** True until every group has answered (streamed reports). */
  partial?: boolean };
export const SITE_RADII = [100, 250, 500, 1000, 2000] as const;
export const SITE_DEFAULT_RADIUS = 250;
export const isSiteKey = (key: string) => key.startsWith("site:");
/** A closed geodesic-approximate circle (spherical offsets; well under 0.1% error at site-report radii). */
export function circlePolygon([lng, lat]: [number, number], radiusMeters: number, vertices = 48): GeoJSON.Polygon {
  const R = 6_371_008.8, d = radiusMeters / R, phi = lat * Math.PI / 180, lambda = lng * Math.PI / 180;
  const ring: [number, number][] = [];
  for (let i = 0; i < vertices; i++) {
    const bearing = (2 * Math.PI * i) / vertices;
    const phi2 = Math.asin(Math.sin(phi) * Math.cos(d) + Math.cos(phi) * Math.sin(d) * Math.cos(bearing));
    const lambda2 = lambda + Math.atan2(Math.sin(bearing) * Math.sin(d) * Math.cos(phi), Math.cos(d) - Math.sin(phi) * Math.sin(phi2));
    ring.push([Math.round(lambda2 * 180 / Math.PI * 1e7) / 1e7, Math.round(phi2 * 180 / Math.PI * 1e7) / 1e7]);
  }
  // Bearings run north → east, so the ring is already clockwise, as ArcGIS expects; GeoJSON readers accept either.
  return { type: "Polygon", coordinates: [[...ring, ring[0]]] };
}

export const PARCEL_INSPECTION_GROUPS = [
  { id: "flood", label: "Flood mapping", color: "#38bdf8" },
  { id: "wetlands", label: "Mapped wetlands", color: "#2dd4bf" },
  { id: "waterways", label: "Mapped waterways", color: "#60a5fa" },
  { id: "soils", label: "Soil map units", color: "#a3e635" },
  { id: "faults", label: "Mapped faults", color: "#fb7185" },
  { id: "karst", label: "Karst geology", color: "#c084fc" },
  { id: "mines", label: "Historical mines within 500 m", color: "#fbbf24" },
  { id: "undermined-areas", label: "Undermined areas (mapped mine workings)", color: "#a855f7" },
  { id: "colorado-aml", label: "Abandoned mine openings within 500 m", color: "#facc15" },
  { id: "roads", label: "Colorado highways", color: "#f97316" },
  { id: "colorado-local-roads", label: "Colorado local roads", color: "#fb923c" },
  { id: "colorado-bridges", label: "Colorado bridges and culverts", color: "#facc15" },
  { id: "facilities", label: "EPA facilities within 500 m", color: "#f472b6" },
  { id: "superfund", label: "EPA Superfund boundaries", color: "#e879f9" },
  { id: "survey-control", label: "Survey control within 1 km", color: "#facc15" },
  { id: "groundwater-sites", label: "Groundwater wells within 1 km", color: "#22d3ee" },
  { id: "denver-storm", label: "Denver storm sewer mains", color: "#38bdf8" },
  { id: "colorado-tanks", label: "Registered tank facilities within 500 m", color: "#fb923c" },
  { id: "oil-gas-wells", label: "Oil and gas wells within 2,000 ft", color: "#ef4444" },
  { id: "florida-subsidence", label: "Florida subsidence reports within 500 m", color: "#c084fc" },
  { id: "structures", label: "Building footprints", color: "#e2e8f0" },
  { id: "expansive-soils", label: "Expansive (shrink-swell) soils", color: "#d97706" },
  { id: "wildfire-hazard", label: "Wildfire hazard potential", color: "#f43f5e" },
  { id: "colorado-districts", label: "Taxing and service districts", color: "#a78bfa" },
  { id: "schools", label: "Nearest public schools", color: "#34d399" },
  { id: "cos-stormwater", label: "Storm sewers and drainage basin", color: "#0ea5e9" },
  { id: "cos-right-of-way", label: "City right-of-way", color: "#fdba74" },
  { id: "local-surveys", label: "Survey monuments and construction plans", color: "#fde047" },
  { id: "local-geologic-hazards", label: "Local geologic hazard maps", color: "#f472b6" },
  { id: "cos-zoning-overlays", label: "City zoning overlays", color: "#c4b5fd" },
  { id: "local-development", label: "Development applications and plans", color: "#86efac" },
  { id: "wet-utilities", label: "Water and sanitary sewer lines", color: "#06b6d4" },
  { id: "dry-utilities", label: "Gas, power, and telecom lines", color: "#f59e0b" },
  // Louisiana Phase L2 (app/api/land-intelligence/parcel-inspection/louisiana.ts); queried for Louisiana parcels only.
  { id: "la-roads", label: "Louisiana road centerlines", color: "#fb923c" },
  { id: "la-bridges", label: "Louisiana bridges within 250 m", color: "#facc15" },
  { id: "rail-lines", label: "Rail lines within 250 m", color: "#a8a29e" },
  { id: "la-oil-gas-wells", label: "Louisiana oil and gas wells within 2,000 ft", color: "#ef4444" },
  { id: "la-orphan-wells", label: "Orphaned-well inspections within 2,000 ft", color: "#dc2626" },
  { id: "la-injection-wells", label: "Injection wells within 2,000 ft", color: "#f97316" },
  { id: "la-tank-batteries", label: "Oilfield tank batteries within 2,000 ft", color: "#ea580c" },
  { id: "la-legacy-sites", label: "Oilfield legacy lawsuits within 1 km", color: "#b91c1c" },
  { id: "la-water-wells", label: "Registered water wells within 500 m", color: "#22d3ee" },
  { id: "la-caverns", label: "Salt-dome caverns within 2 km", color: "#c084fc" },
  { id: "la-state-leases", label: "State mineral leases", color: "#a16207" },
  { id: "la-coastal-zone", label: "Louisiana Coastal Zone", color: "#0ea5e9" },
  { id: "la-coastal-permits", label: "Coastal use permits", color: "#38bdf8" },
  { id: "la-cpra-projects", label: "Coastal protection and restoration projects", color: "#14b8a6" },
  { id: "la-levee-gates", label: "Levee and floodgates within 1 km", color: "#64748b" },
  { id: "la-oyster-leases", label: "Oyster leases within 250 m", color: "#94a3b8" },
  { id: "la-water-bottoms", label: "State-claimed water bottoms", color: "#1d4ed8" },
  { id: "epa-cleanups", label: "EPA cleanup sites within 500 m", color: "#e879f9" },
  { id: "critical-habitat", label: "Critical habitat", color: "#4ade80" },
  { id: "huc12-watershed", label: "Watershed (HUC-12)", color: "#60a5fa" },
  { id: "nri-tract", label: "FEMA National Risk Index (tract)", color: "#f87171" },
  { id: "nfip-tract-claims", label: "Flood insurance claims in the tract", color: "#3b82f6" },
  { id: "la-buildings", label: "Building footprints and characteristics", color: "#e2e8f0" },
  { id: "nsi-structures", label: "Structures (NSI)", color: "#cbd5e1" },
  { id: "la-permits", label: "Building permits on the parcel", color: "#86efac" },
  { id: "la-planning", label: "Zoning, land use and districts", color: "#c4b5fd" },
  { id: "la-subsidence", label: "Subsidence (CPRA, modeled)", color: "#a78bfa" },
  // Louisiana Phase L3.
  { id: "la-distress", label: "Distressed-property records", color: "#f472b6" },
  { id: "la-levees", label: "USACE levees within 1 km", color: "#78716c" },
  { id: "la-leveed-areas", label: "USACE leveed area", color: "#a8a29e" },
  { id: "opportunity-zone", label: "Qualified Opportunity Zone", color: "#34d399" },
  { id: "la-zoning-local", label: "Parish and city zoning (preview)", color: "#c4b5fd" },
  // Utah (app/api/land-intelligence/parcel-inspection/utah.ts); queried for Utah parcels and site studies only.
  { id: "utah-bridges", label: "UDOT bridges and structures within 250 m", color: "#facc15" },
  { id: "utah-traffic", label: "UDOT traffic counts", color: "#f97316" },
  { id: "utah-landslides", label: "Mapped landslides (UGS)", color: "#a16207" },
] as const;

export function parcelBounds(geometry: ParcelGeometry): [number, number, number, number] {
  const rings = geometry.type === "Polygon" ? geometry.coordinates : geometry.coordinates.flat();
  const points = rings.flat() as Coord[];
  return [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1]))];
}

export function validParcelGeometry(value: unknown): value is ParcelGeometry {
  if (!value || typeof value !== "object") return false;
  const geometry = value as ParcelGeometry;
  if (geometry.type !== "Polygon" && geometry.type !== "MultiPolygon") return false;
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  if (!Array.isArray(polygons) || !polygons.length || polygons.length > 30) return false;
  let vertices = 0;
  for (const polygon of polygons) {
    if (!Array.isArray(polygon) || !polygon.length || polygon.length > 30) return false;
    for (const ring of polygon) {
      if (!Array.isArray(ring) || ring.length < 4) return false;
      vertices += ring.length;
      if (vertices > 5000 || !ring.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === "number" && Number.isFinite(n)) && p[0] >= -180 && p[0] <= 180 && p[1] >= -90 && p[1] <= 90)) return false;
      if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) return false;
      if (Math.abs(signedArea(ring)) < 1e-15 || ringSelfIntersects(ring)) return false;
    }
    for (const hole of polygon.slice(1)) {
      if (!insideRing(hole[0] as Coord, polygon[0]) || ringsIntersect(hole, polygon[0])) return false;
    }
  }
  const [w, s, e, n] = parcelBounds(geometry);
  return w >= -180 && e <= 180 && s >= -15 && n <= 72 && e > w && n > s && e - w <= 0.5 && n - s <= 0.5;
}

const signedArea = (ring: number[][]) => ring.slice(0, -1).reduce((sum, point, index) => {
  const next = ring[index + 1];
  const origin = ring[0];
  return sum + (point[0] - origin[0]) * (next[1] - origin[1]) - (next[0] - origin[0]) * (point[1] - origin[1]);
}, 0);

function orientation(a: number[], b: number[], c: number[]) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function segmentsIntersect(a: number[], b: number[], c: number[], d: number[]) {
  const abC = orientation(a, b, c), abD = orientation(a, b, d);
  const cdA = orientation(c, d, a), cdB = orientation(c, d, b);
  if (abC * abD < 0 && cdA * cdB < 0) return true;
  const on = (p: number[], u: number[], v: number[]) => Math.abs(orientation(u, v, p)) < 1e-13 &&
    p[0] >= Math.min(u[0], v[0]) && p[0] <= Math.max(u[0], v[0]) &&
    p[1] >= Math.min(u[1], v[1]) && p[1] <= Math.max(u[1], v[1]);
  return on(c, a, b) || on(d, a, b) || on(a, c, d) || on(b, c, d);
}

function ringSelfIntersects(ring: number[][]) {
  const edges = ring.length - 1;
  for (let i = 0; i < edges; i++) {
    if (ring[i][0] === ring[i + 1][0] && ring[i][1] === ring[i + 1][1]) return true;
    for (let j = i + 2; j < edges; j++) {
      if (i === 0 && j === edges - 1) continue;
      if (segmentsIntersect(ring[i], ring[i + 1], ring[j], ring[j + 1])) return true;
    }
  }
  return false;
}

function ringsIntersect(a: number[][], b: number[][]) {
  for (let i = 1; i < a.length; i++) for (let j = 1; j < b.length; j++)
    if (segmentsIntersect(a[i - 1], a[i], b[j - 1], b[j])) return true;
  return false;
}

/** ArcGIS polygon rings use clockwise exteriors and counterclockwise holes. */
export function esriParcelGeometry(geometry: ParcelGeometry) {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  const rings = polygons.flatMap((polygon) => polygon.map((ring, index) => {
    const clockwise = signedArea(ring) < 0;
    return clockwise === (index === 0) ? ring : [...ring].reverse();
  }));
  return { rings, spatialReference: { wkid: 4326 } };
}

function insideRing(point: Coord, ring: number[][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > point[1]) !== (b[1] > point[1]) && point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

export function pointInParcel(point: Coord, geometry: ParcelGeometry) {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some((polygon) => insideRing(point, polygon[0]) && !polygon.slice(1).some((ring) => insideRing(point, ring)));
}

/** Local tangent-plane segment distance, used only to label nearby point records. */
/**
 * Metres per degree of longitude and latitude on the WGS84 ellipsoid at a latitude (prime-vertical and meridional
 * radii). A local plane with these scales is accurate to ~0.01% over a few kilometres; a sphere is off by up to ~0.3%
 * in Louisiana, which moved features 499.3 m away outside a 500 m search (Phase L3 boundary review, 2026-11-30).
 */
export function wgs84Scale(latitude: number): [number, number] {
  const phi = latitude * Math.PI / 180, s = Math.sin(phi) ** 2, a = 6378137, e2 = 0.00669437999014;
  const prime = a / Math.sqrt(1 - e2 * s), meridian = a * (1 - e2) / (1 - e2 * s) ** 1.5;
  return [prime * Math.cos(phi) * Math.PI / 180, meridian * Math.PI / 180];
}

export function pointToParcelMeters(point: Coord, geometry: ParcelGeometry) {
  if (pointInParcel(point, geometry)) return 0;
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  const [kx, ky] = wgs84Scale(point[1]);
  let nearest = Infinity;
  for (const polygon of polygons) for (const ring of polygon) for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1] as Coord, b = ring[i] as Coord;
    const ax = (a[0] - point[0]) * kx, ay = (a[1] - point[1]) * ky;
    const bx = (b[0] - point[0]) * kx, by = (b[1] - point[1]) * ky;
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    nearest = Math.min(nearest, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return nearest;
}

// Socrata helpers shared by Louisiana queries (pure).
/** GeoJSON from a Socrata point/polygon column, or a Point from a "location" column ({ latitude, longitude } strings). */
export const asGeometry = (value: unknown): GeoJSON.Geometry | null => {
  if (!value || typeof value !== "object") return null;
  if ("type" in (value as object) && "coordinates" in (value as object)) return value as GeoJSON.Geometry;
  const { latitude, longitude } = value as { latitude?: unknown; longitude?: unknown };
  const lat = Number(latitude), lng = Number(longitude);
  return latitude != null && longitude != null && Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0) ? { type: "Point", coordinates: [lng, lat] } : null;
};
/** WKT of the parcel, generalized to at most ~160 vertices so the query URL stays short. */
export function parcelWkt(geometry: ParcelGeometry) {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  const total = polygons.reduce((sum, polygon) => sum + polygon.reduce((s, ring) => s + ring.length, 0), 0);
  const step = Math.max(1, Math.ceil(total / 160));
  const ring = (points: GeoJSON.Position[]) => { const kept = points.filter((_, i) => i % step === 0 || i === points.length - 1); if (kept.length < 4) return points; const closed = kept[0][0] === kept[kept.length - 1][0] && kept[0][1] === kept[kept.length - 1][1] ? kept : [...kept, kept[0]]; return `(${closed.map(([x, y]) => `${x.toFixed(6)} ${y.toFixed(6)}`).join(", ")})`; };
  return `MULTIPOLYGON (${polygons.map((polygon) => `(${polygon.map(ring).join(", ")})`).join(", ")})`;
}


