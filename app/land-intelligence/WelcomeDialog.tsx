"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronRight, MapPin, MapPinned, Minus, X } from "lucide-react";
import { coverageProfile, type CoverageRow } from "./inspection-sections";
import { PARCEL_SOURCES } from "./parcel-sources";
import { LA_LIVE_PARISHES } from "./louisiana-parishes";

type Bounds = readonly [number, number, number, number];
type StateEntry = { state: string; source: string; bounds: Bounds; highlight: string };

/** What each covered state adds beyond its statewide parcel layer (kept short; the rows below carry the detail). */
const HIGHLIGHTS: Record<string, string> = {
  Colorado: "The most detail of any state. Boulder County adds deeds, building records and permits; Adams, Douglas and Denver add comparable sales; oil and gas wells statewide.",
  Utah: "Parcel shapes statewide, with values and building facts where the county publishes them.",
  Washington: "Parcel shapes and market values statewide.",
  Florida: "The fullest statewide record: owner, values, qualified sales and building facts.",
  "North Carolina": "Owner and assessed value statewide.",
  Wisconsin: "Owner and assessed value statewide.",
  Louisiana: "No statewide parcel map exists, so each parish is connected one by one.",
};

const STATES: StateEntry[] = [
  ...PARCEL_SOURCES.map((s) => ({ state: s.state, source: s.source, bounds: s.bounds as Bounds, highlight: HIGHLIGHTS[s.state] ?? "" })),
  { state: "Louisiana", source: `${LA_LIVE_PARISHES.length} parish parcel layers`, bounds: [-94.1, 28.9, -88.8, 33.1], highlight: HIGHLIGHTS.Louisiana },
];

const LEVEL = { yes: { label: "Available", icon: Check, tone: "text-emerald-600 dark:text-emerald-400" }, partial: { label: "Partly", icon: Minus, tone: "text-amber-600 dark:text-amber-400" }, no: { label: "Not available", icon: X, tone: "text-slate-400 dark:text-slate-500" } } as const;

/** The statewide picture: county-only rows (assessor detail, comparables) are summed up in the highlight instead. */
function stateRows(state: string): CoverageRow[] {
  if (state === "Louisiana") return [];
  return coverageProfile(state, "").filter((row) => row.family !== "countyDetail" && row.family !== "comparables");
}

const CARD = "rounded-2xl border border-slate-200/70 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-white/[0.08] dark:bg-white/[0.03]";
const PRIMARY = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-neutral-900 px-4 py-3 text-sm font-semibold text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white";
const SECONDARY = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10";

export function WelcomeDialog({ onExploreBoulder, onContinue, onGoTo }: { onExploreBoulder: () => void; onContinue: () => void; onGoTo: (bounds: Bounds) => void }) {
  const [open, setOpen] = useState<StateEntry | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // Move focus to the new view's heading so screen readers and keyboards follow the switch.
  useEffect(() => { heading.current?.focus(); }, [open]);
  const rows = open ? stateRows(open.state) : [];
  return <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/45 p-3 backdrop-blur-sm [padding-bottom:max(0.75rem,env(safe-area-inset-bottom))] [padding-top:max(0.75rem,env(safe-area-inset-top))] sm:p-6" onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); if (open) setOpen(null); else onContinue(); } }}>
    <section role="dialog" aria-modal="true" aria-labelledby="land-welcome-title" className="my-auto w-full max-w-xl rounded-3xl border border-slate-200/70 bg-slate-50 p-4 text-slate-800 shadow-2xl dark:border-white/10 dark:bg-brand-900 dark:text-slate-100 sm:p-6">
      {!open ? <>
        <div className="flex items-center gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-3 text-indigo-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-indigo-300"><MapPinned className="h-6 w-6" /></div>
          <div><p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Atlas · U.S. study tool</p><h2 id="land-welcome-title" ref={heading} tabIndex={-1} className="mt-0.5 font-aspekta text-2xl font-semibold text-slate-900 outline-none dark:text-white">Land Intelligence</h2></div>
        </div>
        <p className="mt-4 text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">Click any property on the map to see its public record: owner, value, past sales and site conditions like flood, soils and wildfire, all in one place.</p>
        <div className={`${CARD} mt-4 p-4`}>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Where parcel data is connected</h3>
          <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">Tap a state to see what you'll find there.</p>
          <ul className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">{STATES.map((entry) => <li key={entry.state}><button type="button" onClick={() => setOpen(entry)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-sm font-medium text-slate-800 hover:border-indigo-300 hover:bg-indigo-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-100 dark:hover:border-indigo-400/40 dark:hover:bg-indigo-400/10">
            <span>{entry.state}{entry.state === "Louisiana" && <span className="ml-1 text-xs font-normal text-slate-500 dark:text-slate-400">· {LA_LIVE_PARISHES.length} parishes</span>}</span><ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" /></button></li>)}</ul>
        </div>
        <p className="mt-3 text-[13px] text-slate-500 dark:text-slate-400">An early concept: detail varies by county, and more data is coming.</p>
        <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2"><button type="button" onClick={onExploreBoulder} className={PRIMARY}><MapPin className="h-4 w-4" />Explore Boulder County</button><button type="button" onClick={onContinue} className={SECONDARY}>Continue to the map<ArrowRight className="h-4 w-4" /></button></div>
      </> : <>
        <button type="button" onClick={() => setOpen(null)} className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"><ArrowLeft className="h-4 w-4" />All states</button>
        <h2 id="land-welcome-title" ref={heading} tabIndex={-1} className="mt-2 font-aspekta text-2xl font-semibold text-slate-900 outline-none dark:text-white">{open.state}</h2>
        <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">Parcel source: {open.source}</p>
        <p className="mt-3 text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">{open.highlight}</p>
        {rows.length > 0 && <ul className={`${CARD} mt-4 divide-y divide-slate-100 dark:divide-white/[0.06]`}>{rows.map((row) => { const level = LEVEL[row.level]; const Icon = level.icon; return <li key={row.family} className="flex items-start gap-3 px-4 py-3">
          <Icon aria-hidden="true" className={`mt-0.5 h-4 w-4 shrink-0 ${level.tone}`} />
          <div className="min-w-0 flex-1"><div className="flex items-baseline justify-between gap-2"><span className="text-sm font-semibold text-slate-900 dark:text-white">{row.label}</span><span className={`shrink-0 text-xs font-medium ${level.tone}`}>{level.label}</span></div><p className="mt-0.5 text-[13px] leading-snug text-slate-500 dark:text-slate-400">{row.note}</p></div>
        </li>; })}</ul>}
        {open.state === "Louisiana" && <div className={`${CARD} mt-4 p-4`}><h3 className="text-sm font-semibold text-slate-900 dark:text-white">Connected parishes</h3><ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-300">{LA_LIVE_PARISHES.map((parish) => <li key={parish.id}>{parish.parish}</li>)}</ul><p className="mt-3 text-[13px] text-slate-500 dark:text-slate-400">What each parish publishes (owner, value, sale year, zoning) differs; a parcel's record shows exactly what its parish provides.</p></div>}
        <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2"><button type="button" onClick={() => onGoTo(open.bounds)} className={PRIMARY}><MapPin className="h-4 w-4" />Go to {open.state}</button><button type="button" onClick={() => setOpen(null)} className={SECONDARY}>Back to all states</button></div>
      </>}
    </section>
  </div>;
}
