import type { CompResult, CompRow } from "./comps";
export type ComparableMapTarget = { id: string; point: [number, number] | null; address: string; folio: string; price: number; date: string; outlier: boolean };
export const comparableMapId = (comp: CompRow) => JSON.stringify([comp.folio, comp.account, comp.date, comp.reception]);
export function comparableMapTarget(comp: CompRow & { outlier?: boolean }): ComparableMapTarget {
  const point = comp.point && comp.point.length === 2 && comp.point.every(Number.isFinite) && Math.abs(comp.point[0]) <= 180 && Math.abs(comp.point[1]) <= 90 ? comp.point : null;
  return { id: comparableMapId(comp), point, address: [comp.siteAddress, comp.city].filter(Boolean).join(", ") || `Parcel ${comp.folio}`, folio: comp.folio, price: comp.price, date: comp.date, outlier: !!comp.outlier };
}
export function comparableMapFeatures(result: CompResult | null): GeoJSON.FeatureCollection {
  if (!result) return { type: "FeatureCollection", features: [] };
  const features: GeoJSON.Feature[] = result.comps.flatMap((comp, index) => {
    const target = comparableMapTarget(comp);
    return target.point ? [{ type: "Feature" as const, id: target.id, properties: { ...target, compId: target.id, kind: target.outlier ? "outlier" : "comp", number: index + 1, selected: false, label: `${target.address} - ${target.price.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })} - ${target.date}${target.outlier ? " - outlier, not used" : ""}` }, geometry: { type: "Point" as const, coordinates: target.point } }] : [];
  });
  if (result.subject.point) features.unshift({ type: "Feature", properties: { kind: "subject", label: "Selected property", selected: false }, geometry: { type: "Point", coordinates: result.subject.point } });
  return { type: "FeatureCollection", features };
}
