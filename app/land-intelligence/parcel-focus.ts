import type { ParcelGeometry } from "./parcel-inspection";

/** Fit every part of a parcel; never substitute a neighbor or the clicked tile fragment. */
export function parcelFocusBounds(geometry: ParcelGeometry | null): [[number, number], [number, number]] | null {
  if (!geometry) return null;
  const rings = geometry.type === "Polygon" ? geometry.coordinates : geometry.coordinates.flat();
  const points = rings.flat();
  if (!points.length || points.some(([lng, lat]) => !Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90)) return null;
  return points.reduce<[[number, number], [number, number]]>((bounds, [lng, lat]) => [[Math.min(bounds[0][0], lng), Math.min(bounds[0][1], lat)], [Math.max(bounds[1][0], lng), Math.max(bounds[1][1], lat)]], [[Infinity, Infinity], [-Infinity, -Infinity]]);
}

/**
 * Match the inspector's desktop width and mobile sheet, leaving the parcel visible beside it. On phones, `cover` gives
 * the pixels the map controls (top) and the bottom sheet (bottom) actually cover; the parcel is framed in the gap,
 * which never shrinks below 120px (the sheet side gives way first, then the controls side).
 */
export function parcelFocusPadding(width: number, height: number, cover?: { top: number; bottom: number }) {
  if (width >= 768) return { top: 64, bottom: 64, left: 40, right: Math.min(Math.max(width * 0.48, 400), 860) + 52 };
  if (!cover) return { top: 24, bottom: Math.round(height * 0.68) + 20, left: 24, right: 24 };
  const top = Math.max(16, Math.round(cover.top) + 12);
  const bottom = Math.max(16, Math.round(cover.bottom) + 16);
  const room = 120;
  const fitBottom = Math.max(16, Math.min(bottom, height - top - room));
  const fitTop = Math.max(16, Math.min(top, height - fitBottom - room));
  return { top: fitTop, bottom: fitBottom, left: 24, right: 24 };
}
