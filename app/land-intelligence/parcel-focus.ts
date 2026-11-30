import type { ParcelGeometry } from "./parcel-inspection";

/** Fit every part of a parcel; never substitute a neighbor or the clicked tile fragment. */
export function parcelFocusBounds(geometry: ParcelGeometry | null): [[number, number], [number, number]] | null {
  if (!geometry) return null;
  const rings = geometry.type === "Polygon" ? geometry.coordinates : geometry.coordinates.flat();
  const points = rings.flat();
  if (!points.length || points.some(([lng, lat]) => !Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90)) return null;
  return points.reduce<[[number, number], [number, number]]>((bounds, [lng, lat]) => [[Math.min(bounds[0][0], lng), Math.min(bounds[0][1], lat)], [Math.max(bounds[1][0], lng), Math.max(bounds[1][1], lat)]], [[Infinity, Infinity], [-Infinity, -Infinity]]);
}

/** Match the inspector's desktop width and mobile sheet, leaving the parcel visible beside it. */
export function parcelFocusPadding(width: number, height: number) {
  return width >= 768
    ? { top: 64, bottom: 64, left: 40, right: Math.min(Math.max(width * 0.48, 400), 860) + 52 }
    : { top: 24, bottom: Math.round(height * 0.68) + 20, left: 24, right: 24 };
}
