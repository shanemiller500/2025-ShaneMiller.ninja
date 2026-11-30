"use client";
import { useEffect, useState } from "react";
import { SAFETY_FACILITIES, type SafetyFacilityCollection } from "./community-safety";
import { distanceMeters, type Coord } from "./geometry";
import { parcelBounds, pointToParcelMeters, type ParcelGeometry } from "./parcel-inspection";

export function NearbySafetyFacilities({ point, geometry }: { point: Coord; geometry: ParcelGeometry | null }) {
  const [open, setOpen] = useState(false), [retry, setRetry] = useState(0);
  const [results, setResults] = useState<{ items: { name: string; category: string; distance: number; sourceDate: string; sourceUrl: string; id: string }[]; notes: string[]; loading: boolean }>({ items: [], notes: [], loading: false });
  const geometryKey = JSON.stringify(geometry);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const origin = geometry ? parcelBounds(geometry) : [point[0], point[1], point[0], point[1]];
    const middleLat = (origin[1] + origin[3]) / 2;
    const dy = 5000 / 111200, dx = dy / Math.max(0.1, Math.cos(middleLat * Math.PI / 180));
    const bbox = [Math.max(-180, origin[0] - dx), Math.max(-90, origin[1] - dy), Math.min(180, origin[2] + dx), Math.min(90, origin[3] + dy)];
    setResults({ items: [], notes: [], loading: true });
    Promise.all(SAFETY_FACILITIES.map(async (spec) => {
      try {
        const response = await fetch(`/api/land-intelligence/community-safety/map?kind=${spec.id}&bbox=${bbox.map((v) => v.toFixed(5)).join(",")}`, { signal: controller.signal });
        const raw = await response.json();
        if (!response.ok || raw.type !== "FeatureCollection") throw Error(raw.error || "Source unavailable");
        const json = raw as SafetyFacilityCollection & { limited: boolean };
        return { items: json.features.map((feature) => ({ ...feature.properties, distance: geometry ? pointToParcelMeters(feature.geometry.coordinates as Coord, geometry) : distanceMeters(point, feature.geometry.coordinates as Coord) })).filter((item) => item.distance <= 5000), note: json.limited ? `${spec.label}: result capped; nearest facilities may be omitted.` : "" };
      } catch (e) { return { items: [], note: `${spec.label}: ${e instanceof Error ? e.message : "source unavailable"}. Coverage unknown.` }; }
    })).then((all) => { if (!controller.signal.aborted) setResults({ items: all.flatMap((r) => r.items).sort((a, b) => a.distance - b.distance).slice(0, 12), notes: all.map((r) => r.note).filter(Boolean), loading: false }); });
    return () => controller.abort();
  }, [open, point[0], point[1], geometryKey, retry]);
  return <section className="li-nearby-safety rounded-xl border border-white/15 bg-white/[0.04] p-3">
    <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="w-full text-left text-xs font-semibold text-cyan-200">{open ? "Hide" : "Show"} nearby emergency facilities</button>
    {open && <div className="mt-2 space-y-2 text-[11px]"><p className="text-slate-400">USGS public facilities within approximately 5 km of {geometry ? "the parcel boundary" : "the selected point"}. Up to 12 closest returned locations; approximate straight-line distance, not travel or response time. Hospital location does not confirm an emergency department.</p>{results.loading ? <p role="status">Checking USGS facilities…</p> : <><ul className="space-y-2">{results.items.map((item) => <li key={item.id}><a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline">{item.name} ↗</a><p>{item.category} · {item.distance < 1000 ? `${Math.round(item.distance)} m` : `${(item.distance / 1000).toFixed(1)} km`} approx.</p><p className="text-[10px] text-slate-400">Source record loaded: {item.sourceDate}</p></li>)}</ul>{!results.items.length && <p>No facilities returned in this search; inventory coverage may be incomplete.</p>}{results.notes.map((note) => <p key={note} className="text-amber-200">{note}</p>)}<button type="button" onClick={() => setRetry((n) => n + 1)} className="rounded border border-white/20 px-2 py-1 text-cyan-200">Retry nearby facilities</button><p className="text-[10px] text-slate-400">USGS The National Map · public domain. These S1 facility results are not yet included in the eight-section printable parcel report.</p></>}</div>}
  </section>;
}
