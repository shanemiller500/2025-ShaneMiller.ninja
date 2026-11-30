import type { Map as MlMap } from "maplibre-gl";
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

/** Lock user zoom/rotation while leaving drag-pan and map selection available. */
export function lockParcelNavigation(map: Pick<MlMap, "scrollZoom" | "boxZoom" | "dragRotate" | "dragPan" | "keyboard" | "doubleClickZoom" | "touchZoomRotate" | "touchPitch">) {
  const handlers = [map.scrollZoom, map.boxZoom, map.dragRotate, map.keyboard, map.doubleClickZoom, map.touchZoomRotate, map.touchPitch];
  const enabled = handlers.map((handler) => handler.isEnabled());
  handlers.forEach((handler) => handler.disable());
  return () => {
    handlers.forEach((handler, index) => { if (enabled[index]) handler.enable(); });
  };
}
