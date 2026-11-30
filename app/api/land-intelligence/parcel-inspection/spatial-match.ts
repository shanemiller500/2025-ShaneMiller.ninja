import polygonClipping, { type MultiPolygon as ClipMultiPolygon } from "polygon-clipping";
import { lineInsideParcelMeters } from "@/app/land-intelligence/parcel-analysis";
import { pointInParcel, pointToParcelMeters, wgs84Scale, type ParcelGeometry } from "@/app/land-intelligence/parcel-inspection";

export type SpatialRelation = { relationship: "inside" | "intersects" | "nearby"; distanceMeters: number | null };

const polygons = (geometry: ParcelGeometry): ClipMultiPolygon =>
  (geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates) as ClipMultiPolygon;

function lineOnBoundary(line: GeoJSON.LineString | GeoJSON.MultiLineString, parcel: ParcelGeometry) {
  const segments = (line.type === "LineString" ? [line.coordinates] : line.coordinates)
    .flatMap((points) => points.slice(1).map((end, index) => [points[index], end]));
  const rings = (parcel.type === "Polygon" ? [parcel.coordinates] : parcel.coordinates).flat();
  const on = (p: number[], a: number[], b: number[]) => {
    const cross = (p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0]);
    const scale = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
    return Math.abs(cross) <= 1e-12 * scale && p[0] >= Math.min(a[0], b[0]) - 1e-10 &&
      p[0] <= Math.max(a[0], b[0]) + 1e-10 && p[1] >= Math.min(a[1], b[1]) - 1e-10 &&
      p[1] <= Math.max(a[1], b[1]) + 1e-10;
  };
  const onBoundary = (point: number[]) => rings.some((ring) =>
    ring.slice(1).some((end, index) => on(point, ring[index], end)));
  return segments.length > 0 && segments.every(([a, b]) =>
    onBoundary(a) && onBoundary(b) && onBoundary([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]));
}

/**
 * Shortest distance in metres between a line or ring set and the parcel boundary (both directions: the feature's
 * vertices to the parcel, and the parcel's vertices to the feature's segments). Local plane with WGS84 scales
 * (wgs84Scale), accurate to ~0.01% for the short screening radii used (≤ 2 km).
 */
export function linesToParcelMeters(lines: GeoJSON.Position[][], parcel: ParcelGeometry): number {
  const rings = (parcel.type === "Polygon" ? [parcel.coordinates] : parcel.coordinates).flat();
  const [kx, ky] = wgs84Scale(rings[0]?.[0]?.[1] ?? 0);
  const segDist = (p: GeoJSON.Position, a: GeoJSON.Position, b: GeoJSON.Position) => {
    const [px, py, ax, ay, bx, by] = [p[0] * kx, p[1] * ky, a[0] * kx, a[1] * ky, b[0] * kx, b[1] * ky];
    const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };
  let best = Infinity;
  for (const line of lines) for (const point of line) if (point.length >= 2) best = Math.min(best, pointToParcelMeters(point as [number, number], parcel));
  for (const ring of rings) for (const point of ring) for (const line of lines) for (let i = 1; i < line.length; i++) best = Math.min(best, segDist(point, line[i - 1], line[i]));
  return best;
}

/** Reject service bbox-only hits and shared-boundary-only polygons/lines. This is screening geometry, not a legal survey. */
export function spatialRelation(feature: GeoJSON.Geometry, parcel: ParcelGeometry, nearbyMeters = 0, nearShapes = false): SpatialRelation | null {
  if (feature.type === "Point" || feature.type === "MultiPoint") {
    const points = feature.type === "Point" ? [feature.coordinates] : feature.coordinates;
    const distances = points.filter((point) => point.length >= 2 && point.every(Number.isFinite))
      .map((point) => pointToParcelMeters(point as [number, number], parcel));
    const distance = Math.min(...distances);
    if (!Number.isFinite(distance) || distance > nearbyMeters) return null;
    return { relationship: distance <= 0.05 && points.some((point) => pointInParcel(point as [number, number], parcel)) ? "inside" : "nearby", distanceMeters: Math.round(distance) };
  }
  // Opt-in (`nearShapes`, Louisiana roads, rail, bridges, projects): lines and polygons that stop short of the parcel
  // count as "nearby" with their measured distance. Other callers keep the original intersect-only behaviour.
  const nearby = (lines: GeoJSON.Position[][]): SpatialRelation | null => {
    if (!nearShapes || !(nearbyMeters > 0)) return null;
    const distance = linesToParcelMeters(lines, parcel);
    return Number.isFinite(distance) && distance <= nearbyMeters ? { relationship: "nearby", distanceMeters: Math.round(distance) } : null;
  };
  if (feature.type === "LineString" || feature.type === "MultiLineString") {
    if (lineOnBoundary(feature, parcel)) return nearby(feature.type === "LineString" ? [feature.coordinates] : feature.coordinates) ? { relationship: "nearby", distanceMeters: 0 } : null;
    if (lineInsideParcelMeters(feature, parcel) <= 0.05) return nearby(feature.type === "LineString" ? [feature.coordinates] : feature.coordinates);
    return { relationship: "intersects", distanceMeters: null };
  }
  if (feature.type === "Polygon" || feature.type === "MultiPolygon") {
    try {
      const overlap = polygonClipping.intersection(polygons(parcel), polygons(feature));
      if (overlap.length) return { relationship: "intersects", distanceMeters: null };
      return nearby((feature.type === "Polygon" ? [feature.coordinates] : feature.coordinates).flat());
    } catch { return null; }
  }
  return null;
}
