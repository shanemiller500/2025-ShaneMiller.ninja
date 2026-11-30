// Client reader for progressive parcel and site inspections (NDJSON from /api/land-intelligence/parcel-inspection).
// Updates are batched (~150 ms) so the panel re-renders a few times a second, not once per provider. The caller's
// AbortSignal cancels the request; no update is delivered after an abort, so a newer selection is never overwritten.
import type { InspectionGroup, ParcelGeometry, ParcelInspectionReport, SiteStudy } from "./parcel-inspection";

export type InspectionRequest = { parcelKey: string } | { site: { center: [number, number]; radiusMeters?: number; polygon?: ParcelGeometry } };

export async function streamInspection(body: InspectionRequest, key: string, signal: AbortSignal, onUpdate: (report: ParcelInspectionReport) => void): Promise<void> {
  const response = await fetch("/api/land-intelligence/parcel-inspection", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" }, body: JSON.stringify(body), signal });
  if (!response.ok) { const json = await response.json().catch(() => ({})); throw new Error(json.error || "The inspection could not be loaded."); }
  if (!response.body || !/ndjson/.test(response.headers.get("content-type") ?? "")) { const json = await response.json(); if (!signal.aborted) onUpdate({ ...json, parcelKey: key }); return; }
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let buffer = "", geometry: ParcelGeometry | undefined, site: SiteStudy | undefined, timer: ReturnType<typeof setTimeout> | null = null, finished = false;
  const groups = new Map<string, InspectionGroup>();
  const flush = () => { timer = null; if (!signal.aborted && !finished) onUpdate({ parcelKey: key, checkedAt: new Date().toISOString(), groups: Array.from(groups.values()), geometry, ...(site ? { site } : {}), partial: true }); };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let index: number;
      while ((index = buffer.indexOf("\n")) >= 0) {
        const raw = buffer.slice(0, index).trim(); buffer = buffer.slice(index + 1);
        if (!raw) continue;
        const line = JSON.parse(raw) as { type: string; group?: InspectionGroup; report?: ParcelInspectionReport; geometry?: ParcelGeometry; site?: SiteStudy; error?: string };
        if (line.type === "start") { geometry = line.geometry; site = line.site; if (!timer) timer = setTimeout(flush, 0); }
        else if (line.type === "group" && line.group) { groups.set(line.group.id, line.group); if (!timer) timer = setTimeout(flush, 150); }
        else if (line.type === "report" && line.report) { finished = true; if (timer) clearTimeout(timer); if (!signal.aborted) onUpdate({ ...line.report, parcelKey: key, partial: false }); return; }
        else if (line.type === "error") throw new Error(line.error || "The inspection failed.");
      }
    }
    throw new Error("The inspection ended before every source answered.");
  } finally {
    finished = true;
    if (timer) clearTimeout(timer);
    reader.cancel().catch(() => undefined);
  }
}
