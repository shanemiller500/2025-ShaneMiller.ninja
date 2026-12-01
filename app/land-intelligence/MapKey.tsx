"use client";

import { useEffect, useState } from "react";
import { FACILITY_STATUSES } from "./facility";
import { PARCEL_CATEGORIES } from "./parcel-sources";
import { SOIL_CATEGORIES } from "./soil";
import type { MarketLayerDef } from "./market-layers";
import { PRICE_CLASSES, RECENT_MONTHS, type RecentMonths } from "./recent-sales";
import { UNDERGROUND_KEY } from "./underground";
import { PERMIT_KINDS } from "./permits";
import { DISTRESS_COLORS, DISTRESS_KINDS, DISTRESS_SYMBOLS } from "./distress";
import { PARCEL_KEY_OUTSIDE, parcelKeyFor } from "./parcel-key";

// Legend and map filters share the same scrollable layers panel.
export function MapKey({ soils, parcels, crashes, facilities, soilStatus, parcelStatus, crashStatus, facilityStatus, market = null, marketStatus = "", parcelValue = null, comps = false, wells = false, wildfire = false, recentSales = null, underground = null, permits = null, vacant = false, landStatus = false, distress = false, viewState = null }: { viewState?: string | null; distress?: boolean; permits?: string | null; vacant?: boolean; landStatus?: boolean; soils: boolean; parcels: boolean; crashes: boolean; facilities: boolean; soilStatus: string; parcelStatus: string; crashStatus: string; facilityStatus: string; market?: MarketLayerDef | null; marketStatus?: string; parcelValue?: MarketLayerDef | null; comps?: boolean; wells?: boolean; wildfire?: boolean; recentSales?: { months: RecentMonths; onMonths: (months: RecentMonths) => void; status: string } | null; underground?: string | null }) {
  const [tab, setTab] = useState<"parcels" | "soils">("parcels");
  if (!soils && !parcels && !crashes && !facilities && !market && !parcelValue && !comps && !wells && !wildfire && !recentSales && !underground && permits == null && !vacant && !landStatus && !distress) return null;
  const hasLegend = soils || parcels;
  const active = tab === "parcels" && parcels || !soils ? "parcels" : "soils";
  const categories = active === "parcels" ? PARCEL_CATEGORIES : SOIL_CATEGORIES;
  return <div className="mt-3 border-t border-white/10 pt-3 text-[10px]">
    {distress && <div className="mb-2 border-b border-white/10 pb-2"><p className="font-semibold text-slate-100">Distressed property publications</p><ul className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1" aria-label="Distress record types">{Object.entries(DISTRESS_KINDS).map(([kind, label]) => <li key={kind} className="flex items-center gap-1.5 text-slate-200"><span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: DISTRESS_COLORS[kind as keyof typeof DISTRESS_COLORS] }} />{DISTRESS_SYMBOLS[kind as keyof typeof DISTRESS_SYMBOLS]} / {label}</li>)}</ul><p className="mt-1 leading-relaxed text-slate-400">Clusters count parcels. A numbered parcel marker can contain multiple records; gray indicates mixed categories. Boundaries appear at zoom 13+; dashed outlines flag a weaker notice association. Only records with reviewed locations can appear here. Points are approximate; verify the parcel in the inspector. A blank map does not establish absence of proceedings.</p></div>}
    {hasLegend && <><div className="flex gap-1 border-b border-white/10 pb-2">{parcels && <button type="button" aria-pressed={active === "parcels"} onClick={() => setTab("parcels")} className={`rounded-lg px-2 py-1 font-semibold ${active === "parcels" ? "bg-cyan-400/20 text-cyan-100" : "text-slate-300 hover:bg-white/10"}`}>Parcels{parcelKeyFor(viewState) ? ` · ${parcelKeyFor(viewState)!.name}` : ""}</button>}{soils && <button type="button" aria-pressed={active === "soils"} onClick={() => setTab("soils")} className={`rounded-lg px-2 py-1 font-semibold ${active === "soils" ? "bg-cyan-400/20 text-cyan-100" : "text-slate-300 hover:bg-white/10"}`}>Soils</button>}</div>
    <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1">{categories.map((category) => <div key={category.id} className="flex items-center gap-1.5 text-slate-200"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: category.color }} />{category.label}</div>)}</div>
    {active === "parcels" ? <ParcelKeyDetail state={viewState} status={parcelStatus} /> : <>
      <p className="mt-2 leading-relaxed text-slate-400">{soilStatus}</p>
      <p className="mt-1 leading-relaxed text-slate-500">Soil colors are inferred from map-unit names; component ratings are in the detail card.</p>
    </>}</>}
    {facilities && <div className={hasLegend ? "mt-2 border-t border-white/10 pt-2" : ""}>
      <p className="font-semibold text-slate-100">EPA regulated facilities · current compliance</p>
      <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1">{FACILITY_STATUSES.map((status) => <div key={status.id} className="flex items-center gap-1.5 text-slate-200"><span className="h-2.5 w-2.5 shrink-0 rounded-full border border-white" style={{ background: status.color }} />{status.label}</div>)}</div>
      <p className="mt-1.5 leading-relaxed text-slate-400">{facilityStatus}</p>
    </div>}
    {permits != null && <div className="mt-2 border-t border-white/10 pt-2">
      <p className="font-semibold text-slate-100">Building permits · last 24 months</p>
      <ul className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1" aria-label="Permit types">{PERMIT_KINDS.map((kind) => <li key={kind.id} className="flex items-center gap-1.5 text-slate-200"><span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/70" style={{ background: kind.color }} />{kind.label}</li>)}</ul>
      <p className="mt-1.5 leading-relaxed text-slate-400">{permits}</p>
      <p className="mt-1 leading-relaxed text-slate-500">Building and demolition permits only (no roof, electrical or mechanical). Douglas and Boulder counties cover unincorporated areas; towns with their own building departments are not included. Permits authorize work; not every permit is built.</p>
    </div>}
    {vacant && <div className="mt-2 border-t border-white/10 pt-2">
      <p className="flex items-center gap-1.5 font-semibold text-slate-100"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm border-2 border-amber-400 bg-amber-400/40" />Vacant land</p>
      <p className="mt-1 leading-relaxed text-slate-500">Parcels whose published land use says vacant (zoom 14+). Vacant on the record does not mean for sale or buildable; check zoning and constraints in sections 7 and 8.</p>
    </div>}
    {landStatus && <div className="mt-2 border-t border-white/10 pt-2">
      <p className="font-semibold text-slate-100">Public land ownership</p>
      <p className="mt-1 leading-relaxed text-slate-500">BLM surface management map: yellow BLM, green Forest Service, blue state land (in Colorado, mostly State Land Board trust land, leased and occasionally sold at public auction), other colors other agencies. Private land is unshaded. Not a title record.</p>
    </div>}
    {recentSales && <div className="mt-2 border-t border-white/10 pt-2">
      <div className="flex items-center justify-between gap-2"><p className="font-semibold text-slate-100">Recent home sales</p>
        <div role="group" aria-label="Recent sales period" className="flex gap-0.5">{RECENT_MONTHS.map((months) => <button key={months} type="button" aria-pressed={recentSales.months === months} onClick={() => recentSales.onMonths(months)} className={`rounded px-1.5 py-0.5 font-semibold ${recentSales.months === months ? "bg-cyan-400/20 text-cyan-100" : "text-slate-300 hover:bg-white/10"}`}>{months} mo</button>)}</div></div>
      <ul className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1" aria-label="Sale price classes">{PRICE_CLASSES.map((item) => <li key={item.label} className="flex items-center gap-1.5 text-slate-200"><span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/60" style={{ background: item.color }} />{item.label}</li>)}</ul>
      <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-slate-300"><span className="inline-flex items-center gap-1"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full border-2 border-white bg-slate-500" />Denver, Adams, Douglas (live)</span><span className="inline-flex items-center gap-1"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full border-2 border-amber-400 bg-slate-500" />Statewide last sale (yearly)</span></p>
      <p className="mt-1.5 leading-relaxed text-slate-400">{recentSales.status}</p>
      <p className="mt-1 leading-relaxed text-slate-500">Recorded sales, not MLS data and not verified as market sales. Denver, Adams and Douglas: priced warranty deeds on homes, multi-parcel deals removed. Elsewhere only each parcel&apos;s last sale, a year behind.</p>
    </div>}
    {underground && <div className="mt-2 border-t border-white/10 pt-2">
      <p className="font-semibold text-slate-100">Underground &amp; mines</p>
      <p className="mt-1.5 flex items-center gap-1.5 text-slate-200"><span aria-hidden="true" className="h-3 w-5 shrink-0 rounded-sm border border-purple-200" style={{ background: "repeating-linear-gradient(135deg, #a855f7 0 2px, rgba(88,28,135,.35) 2px 6px)", boxShadow: "0 0 6px #a855f7" }} />{UNDERGROUND_KEY.undermined.label}</p>
      <ul className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1" aria-label="Historical mine symbols">{UNDERGROUND_KEY.kinds.map((kind) => <li key={kind.key} className="flex items-center gap-1.5 text-slate-200"><span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: kind.color, boxShadow: `0 0 6px ${kind.color}` }} />{kind.label}</li>)}</ul>
      <p className="mt-1.5 flex items-center gap-1.5 text-slate-200"><span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full border-2 border-red-500" style={{ background: UNDERGROUND_KEY.opening.color }} />{UNDERGROUND_KEY.opening.label}; red ring = rated dangerous or worse</p>
      <p className="mt-1.5 leading-relaxed text-slate-400">{underground}</p>
      <p className="mt-1 leading-relaxed text-slate-500">Undermined areas are mostly Colorado&apos;s coal fields; mine symbols come from historical USGS topo maps nationwide. Many workings were never mapped, so a blank area is not proof of solid ground.</p>
    </div>}
    {wells && <WellsLegend />}
    {wildfire && <WildfireLegend />}
    {crashes && <p className="mt-2 border-t border-white/10 pt-2 leading-relaxed text-rose-300">● {crashStatus}</p>}
    {market && <ClassLegend def={market} status={marketStatus} />}
    {parcelValue && <ClassLegend def={parcelValue} status={parcelStatus} />}
    {comps && <div className="mt-2 border-t border-white/10 pt-2 text-slate-200"><p className="font-semibold text-slate-100">Comparable sales (selected parcel)<span className="inline-flex items-center gap-1"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full border-2 border-white bg-[#7c3aed]" />Preview</span></p><p className="mt-1 flex flex-wrap gap-x-3 gap-y-1"><span className="inline-flex items-center gap-1"><span aria-hidden="true" className="h-3 w-3 rounded-full border-[3px] border-yellow-400" />Subject</span><span className="inline-flex items-center gap-1"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full border-2 border-white bg-[#2563eb]" />Used</span><span className="inline-flex items-center gap-1"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full border-2 border-white bg-[#b45309]" />Outlier, not used</span></p></div>}
  </div>;
}

type LegendItem = { label: string; image: string | null };
const visibleWellStatus = (label: string) => !/plugged|abandoned location/i.test(label);
const legends = new Map<string, Promise<LegendItem[]>>();
/** A publisher's own symbols for one layer of a service the map draws (ECMC wells, CSFS wildfire); the fallback names otherwise. */
function loadServiceLegend(service: string, layerId: number | null, fallback: LegendItem[], keep: (label: string) => boolean = () => true): Promise<LegendItem[]> {
  const key = `${service}#${layerId}`;
  if (!legends.has(key)) legends.set(key, fetch(`${service}/legend?f=json`).then((response) => response.json()).then((json) => {
    const layers: { layerId: number; legend?: { label: string; imageData: string; contentType: string }[] }[] = json.layers ?? [];
    const items = ((layerId == null ? layers[0] : layers.find((layer) => layer.layerId === layerId))?.legend ?? []).filter((item) => keep(item.label));
    return items.length ? items.map((item) => ({ label: item.label, image: `data:${item.contentType};base64,${item.imageData}` })) : fallback;
  }).catch(() => fallback));
  return legends.get(key)!;
}
function useServiceLegend(service: string, layerId: number | null, fallback: LegendItem[], keep?: (label: string) => boolean) {
  const [items, setItems] = useState<LegendItem[] | null>(null);
  useEffect(() => { let live = true; loadServiceLegend(service, layerId, fallback, keep).then((result) => { if (live) setItems(result); }); return () => { live = false; }; }, [service, layerId, fallback, keep]);
  return items;
}

const WILDFIRE_WUI = "https://tiles.arcgis.com/tiles/unh8qj8OkZd7wlfi/arcgis/rest/services/2022_Wildland_Urban_Interface_Risk_v2/MapServer";
const WILDFIRE_FALLBACK = ["Lowest Risk", "Low Risk", "Moderate Risk", "High Risk", "Highest Risk"].map((label) => ({ label, image: null }));
function WildfireLegend() {
  const items = useServiceLegend(WILDFIRE_WUI, null, WILDFIRE_FALLBACK);
  return <div className="mt-2 border-t border-white/10 pt-2">
    <p className="font-semibold text-slate-100">Wildfire risk to homes · CSFS CO-WRA 2022</p>
    {items ? <ul className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1" aria-label="Wildland-urban interface risk classes">{items.map((item) => <li key={item.label} className="flex items-center gap-1.5 text-slate-200">{item.image ? <img src={item.image} alt="" className="h-3.5 w-3.5 shrink-0 rounded-sm" /> : <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-slate-400" />}{item.label}</li>)}</ul> : <p role="status" className="mt-1 text-slate-400">Loading CSFS classes…</p>}
    <p className="mt-1.5 leading-relaxed text-slate-500">Colorado only, drawn from the Colorado State Forest Service&apos;s own tiles. Relative risk to homes where they exist; not an insurance or code rating. Parcel inspections add the USFS national wildfire hazard class. <a href="https://csfs.colostate.edu/data/" target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline">CSFS data terms</a></p>
  </div>;
}

function WellsLegend() {
  return <div className="mt-2 border-t border-white/10 pt-2">
    <p className="flex items-center gap-1.5 font-semibold text-slate-100"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full border border-white bg-red-600" />Oil and gas wells · ECMC locations</p>
    <p className="mt-1.5 leading-relaxed text-slate-500">Colorado only, zoom 10+, drawn from Colorado DNR&apos;s well tiles (all statuses, including plugged wells). Select a parcel to list wells within 2,000 ft with status, operator and depth from ECMC&apos;s daily well file, each linked to its ECMC record.</p>
  </div>;
}

function ClassLegend({ def, status }: { def: MarketLayerDef; status: string }) {
  return <div className="mt-2 border-t border-white/10 pt-2">
    <p className="font-semibold text-slate-100">{def.title}</p>
    <ul className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1" aria-label={`${def.title} classes`}>{def.classes.map((item) => <li key={item.label} className="flex items-center gap-1.5 text-slate-200"><span aria-hidden="true" className="h-2.5 w-4 shrink-0 rounded-sm" style={{ background: item.color }} />{item.label}</li>)}</ul>
    <p className="mt-1.5 leading-relaxed text-slate-400">{status}</p>
    <p className="mt-1 leading-relaxed text-slate-500">{def.note} Unshaded areas have no published value.</p>
  </div>;
}

/** The parcel key's state-specific part: the live status, then where this state's parcels and colours come from. */
function ParcelKeyDetail({ state, status }: { state: string | null; status: string }) {
  const key = parcelKeyFor(state);
  const loading = status.startsWith("Loading public parcel boundaries");
  // The loading popup carries the slow-server note; the key keeps one short line.
  const [main, ...more] = (loading ? "Loading parcels…" : status).split("\n");
  return <div className="mt-2 space-y-2">
    <p className="flex items-start gap-1.5 leading-relaxed text-slate-300"><span aria-hidden="true" className={`mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full ${loading ? "animate-pulse bg-cyan-300" : /did not respond|unavailable|failed/i.test(main) ? "bg-amber-400" : "bg-emerald-400"}`} />{main}</p>
    {more.length > 0 && <p className="pl-3 leading-relaxed text-slate-400">{more.join(" ")}</p>}
    {key ? <details className="group rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold text-slate-100 [&::-webkit-details-marker]:hidden">Where colors come from in {key.name}<span aria-hidden="true" className="text-cyan-300 transition-transform group-open:rotate-180">⌄</span></summary>
      <ol className="mt-1 list-decimal space-y-0.5 pl-4 leading-relaxed text-slate-300">{key.colours.map((line) => <li key={line}>{line}</li>)}</ol>
      <p className="mt-1.5 leading-relaxed text-slate-400">Parcels: {key.source}.</p>
      {key.note && <p className="mt-1 leading-relaxed text-slate-400">{key.note}</p>}
    </details> : !main.startsWith("No parcel source") && <p className="leading-relaxed text-slate-400">{PARCEL_KEY_OUTSIDE}</p>}
    <p className="leading-relaxed text-slate-500">Gray means no usable class. Open a parcel to see which source set its color. Parcel maps are not a legal boundary survey.</p>
  </div>;
}
