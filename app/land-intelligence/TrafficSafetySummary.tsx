"use client";
import { useEffect, useState } from "react";
import type { Map } from "maplibre-gl";
export function TrafficSafetySummary({ map, year, active }: { map: Map | null; year: number; active: boolean }) {
  const [result, setResult] = useState<{ crashes: number; fatalities: number; release: string; note: string; months: { month: number; crashes: number; fatalities: number }[]; sourceUrl: string; firstEvents?: { event: string; crashes: number }[] } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!map || !active) return;
    let controller: AbortController | undefined, timer: ReturnType<typeof setTimeout>;
    const load = () => {
      controller?.abort(); controller = new AbortController(); const current = controller;
      const b = map.getBounds(); setResult(null); setError("");
      if (b.getEast() - b.getWest() > 2 || b.getNorth() - b.getSouth() > 2) { setError("Zoom in for a bounded annual summary."); return; }
      fetch(`/api/land-intelligence/crash-summary?year=${year}&bbox=${[b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map((v) => v.toFixed(6)).join(",")}`, { signal: current.signal }).then(async (r) => { const j = await r.json(); if (!r.ok) throw Error(j.error); return j; }).then((j) => { if (!current.signal.aborted) setResult(j); }).catch((e) => { if (!current.signal.aborted) setError(e.message); });
    };
    const schedule = () => { controller?.abort(); clearTimeout(timer); timer = setTimeout(load, 350); };
    map.on("moveend", schedule); schedule(); return () => { clearTimeout(timer); controller?.abort(); map.off("moveend", schedule); };
  }, [map, year, active]);
  if (!active) return null;
  return <section aria-label="Annual fatal crash statistics" className="rounded border border-white/15 p-2 text-[10px] leading-relaxed">{error ? <p role="status" className="text-amber-200">{error}</p> : result ? <><p className="font-semibold">This view · {result.release}</p><p>{result.crashes.toLocaleString()} mapped fatal crashes · {result.fatalities.toLocaleString()} fatalities</p><p className="text-slate-400">{result.note}</p><p>First harmful event: pedestrian {result.firstEvents?.filter((r) => /pedestrian/i.test(r.event)).reduce((n,r) => n + r.crashes, 0) ?? "unavailable"}; pedalcyclist {result.firstEvents?.filter((r) => /pedalcycl|bicycl|other cyclist/i.test(r.event)).reduce((n,r) => n + r.crashes, 0) ?? "unavailable"}. These are first-event subsets, not all pedestrian/cyclist involvement or road-user fatalities.</p><details><summary className="cursor-pointer text-cyan-300">Monthly crash counts</summary><ul>{result.months.sort((a, b) => a.month - b.month).map((m) => <li key={m.month}>{m.month >= 1 && m.month <= 12 ? new Date(Date.UTC(year, m.month - 1, 1)).toLocaleString("en-US", { month: "short", timeZone: "UTC" }) : "Unknown month"}: {m.crashes} crashes · {m.fatalities} fatalities</li>)}</ul></details><a href={result.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline">FARS source ↗</a></> : <p role="status">Loading annual crash statistics…</p>}</section>;
}
