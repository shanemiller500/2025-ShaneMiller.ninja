"use client";
// Louisiana Phase L3 UI: the "Distressed Properties" map category, its clustered marker layer, record cards, the
// distressed-property report section and the parish coverage card. Uses the Land Intelligence panel styles.
import { Fragment, useState } from "react";
import type { Map as MlMap } from "maplibre-gl";
import { ChevronDown, ExternalLink, Gavel, Info } from "lucide-react";
import type { AtlasLayer } from "@/components/atlas/types";
import { LA_DISTRESS_CATEGORIES, LA_DISTRESS_CATEGORY_IDS, LA_DISTRESS_NOT_AN_OFFER, LA_DISTRESS_PORTALS, LA_DISTRESS_SOURCES, LA_PARISH_PORTALS, type LaDistressCategory, type LaDistressRecord } from "./louisiana-distress";
import { LA_SOURCES } from "./louisiana-sources";
import { LA_COVERAGE_DIMENSIONS, LA_COVERAGE_STATUS_LABELS, laCoverageFor, type LaCoverageStatus } from "./louisiana-coverage";
import type { InspectionGroup } from "./parcel-inspection";

/** Markers load from this zoom; the left panel says so below it. */
export const LA_DISTRESS_MIN_ZOOM = 12;
export type LaDistressSourceState = { id: string; label: string; status: "ok" | "limited" | "not_queried" | "error"; count: number; preview: boolean; note: string; categories: LaDistressCategory[] };

// ---------------------------------------------------------------------------------------------------------------------
// Map layers

function drawIcon(map: MlMap, id: string, color: string, shape: string, text: string, muted: boolean) {
  if (map.hasImage(id) || typeof document === "undefined") return;
  const size = 44, canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const c = size / 2, r = 15;
  ctx.beginPath();
  if (shape === "circle") ctx.arc(c, c, r, 0, Math.PI * 2);
  else if (shape === "square") { const s = r * 1.75; ctx.roundRect(c - s / 2, c - s / 2, s, s, 5); }
  else { ctx.moveTo(c, c - r - 2); ctx.lineTo(c + r + 2, c); ctx.lineTo(c, c + r + 2); ctx.lineTo(c - r - 2, c); ctx.closePath(); }
  ctx.fillStyle = color; ctx.globalAlpha = muted ? 0.5 : 1; ctx.fill();
  ctx.globalAlpha = 1; ctx.lineWidth = 3; ctx.strokeStyle = muted ? "#cbd5e1" : "#ffffff";
  if (muted) ctx.setLineDash([4, 3]);
  ctx.stroke(); ctx.setLineDash([]);
  ctx.font = "700 13px system-ui, -apple-system, Segoe UI, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#0f172a"; ctx.fillText(text, c, c + 1);
  map.addImage(id, ctx.getImageData(0, 0, size, size), { pixelRatio: 2 });
}

export const LA_DISTRESS_LAYER: AtlasLayer = {
  id: "la-distress", label: "Louisiana distressed properties", group: "Distressed properties", citation: { label: "Parish and city open data", href: "https://data.brla.gov/" },
  clickable: ["la-distress-points", "la-distress-clusters"],
  hoverLabel: (feature) => `${LA_DISTRESS_CATEGORIES[feature.properties?.category as LaDistressCategory]?.one ?? "Distress record"}${feature.properties?.temporal === "current" ? "" : feature.properties?.temporal === "historical" ? " (historical)" : " (status unknown)"}`,
  install(map) {
    for (const id of LA_DISTRESS_CATEGORY_IDS) {
      const c = LA_DISTRESS_CATEGORIES[id];
      drawIcon(map, `la-distress-${id}`, c.color, c.shape, c.short, false);
      drawIcon(map, `la-distress-${id}-muted`, c.color, c.shape, c.short, true);
    }
    const source = "la-distress-source";
    map.addSource(source, { type: "geojson", data: { type: "FeatureCollection", features: [] }, cluster: true, clusterRadius: 44, clusterMaxZoom: 16 });
    map.addLayer({ id: "la-distress-clusters", type: "circle", source, minzoom: LA_DISTRESS_MIN_ZOOM - 1, filter: ["has", "point_count"], paint: { "circle-color": "#4c1d95", "circle-opacity": 0.9, "circle-stroke-color": "#f5d0fe", "circle-stroke-width": 2, "circle-radius": ["step", ["get", "point_count"], 15, 10, 19, 50, 24, 200, 29] } });
    map.addLayer({ id: "la-distress-cluster-count", type: "symbol", source, minzoom: LA_DISTRESS_MIN_ZOOM - 1, filter: ["has", "point_count"], layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": 12, "text-allow-overlap": true }, paint: { "text-color": "#ffffff" } });
    map.addLayer({ id: "la-distress-selected", type: "circle", source, minzoom: LA_DISTRESS_MIN_ZOOM - 1, filter: ["all", ["!", ["has", "point_count"]], ["==", ["get", "selected"], true]], paint: { "circle-radius": 17, "circle-color": "#ffffff", "circle-opacity": 0.25, "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 } });
    map.addLayer({ id: "la-distress-points", type: "symbol", source, minzoom: LA_DISTRESS_MIN_ZOOM - 1, filter: ["!", ["has", "point_count"]], layout: { "icon-image": ["get", "icon"], "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-size": ["case", ["==", ["get", "selected"], true], 1.25, 1] } });
    return ["la-distress-clusters", "la-distress-cluster-count", "la-distress-selected", "la-distress-points"];
  },
};

/** The site report's study area: a dashed outline, so it never reads as a parcel boundary. */
export const SITE_STUDY_LAYER: AtlasLayer = {
  id: "site-study", label: "Site study area", group: "Analysis", citation: { label: "Your selected location", href: "#" },
  install(map) {
    map.addSource("site-study-source", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addLayer({ id: "site-study-fill", type: "fill", source: "site-study-source", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#22d3ee", "fill-opacity": 0.07 } });
    map.addLayer({ id: "site-study-line", type: "line", source: "site-study-source", filter: ["==", ["geometry-type"], "Polygon"], paint: { "line-color": "#22d3ee", "line-width": 2.5, "line-dasharray": [2, 2] } });
    map.addLayer({ id: "site-study-center", type: "circle", source: "site-study-source", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 6, "circle-color": "#22d3ee", "circle-stroke-color": "#0f172a", "circle-stroke-width": 2 } });
    return ["site-study-fill", "site-study-line", "site-study-center"];
  },
};

// ---------------------------------------------------------------------------------------------------------------------
// Left-panel category

export function CategoryGlyph({ category, muted = false }: { category: LaDistressCategory; muted?: boolean }) {
  const c = LA_DISTRESS_CATEGORIES[category];
  const shape = c.shape === "circle" ? <circle cx="11" cy="11" r="8" /> : c.shape === "square" ? <rect x="3.5" y="3.5" width="15" height="15" rx="3" /> : <path d="M11 2 20 11 11 20 2 11Z" />;
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" className="shrink-0"><g fill={c.color} fillOpacity={muted ? 0.5 : 1} stroke={muted ? "#cbd5e1" : "#fff"} strokeWidth="1.6" strokeDasharray={muted ? "2 1.5" : undefined}>{shape}</g><text x="11" y="11.5" textAnchor="middle" dominantBaseline="middle" fontSize="7" fontWeight="700" fill="#0f172a">{c.short}</text></svg>;
}

/** Which categories have any cleared or pending mapped source in Louisiana (others are portal links only). */
const SOURCED = new Set(LA_DISTRESS_SOURCES.flatMap((s) => s.categories));
const CLEARED = new Set(LA_DISTRESS_SOURCES.filter((s) => LA_SOURCES[s.rights].status === "cleared").flatMap((s) => s.categories));

export function DistressedPropertiesControl({ visible, onToggle, onAll, open, onOpen, counts, sources, status }: {
  visible: Partial<Record<LaDistressCategory, boolean>>; onToggle: (id: LaDistressCategory) => void; onAll: (on: boolean) => void; open: boolean; onOpen: (open: boolean) => void;
  counts: Partial<Record<LaDistressCategory, number>>; sources: LaDistressSourceState[]; status: string;
}) {
  const active = LA_DISTRESS_CATEGORY_IDS.filter((id) => visible[id]).length;
  return <section className="border-t border-white/10 pt-2" aria-label="Distressed properties">
    <button type="button" aria-expanded={open} aria-controls="li-la-distress-panel" onClick={() => onOpen(!open)} className="flex w-full items-center justify-between gap-2 rounded-lg px-1 py-1 text-left text-xs font-semibold text-white hover:bg-white/5">
      <span className="flex items-center gap-2"><Gavel className="h-4 w-4 text-fuchsia-300" />Distressed Properties{active ? <span className="rounded-full bg-fuchsia-400/20 px-1.5 font-mono text-[9px] text-fuchsia-100">{active} on</span> : null}</span>
      <ChevronDown aria-hidden="true" className={`h-3.5 w-3.5 text-cyan-300 transition-transform ${open ? "rotate-180" : ""}`} />
    </button>
    {open && <div id="li-la-distress-panel" className="mt-1.5 space-y-1">
      <p className="px-1 text-[10px] leading-relaxed text-slate-400">Louisiana government records with a mapped location, from zoom {LA_DISTRESS_MIN_ZOOM}. {LA_DISTRESS_NOT_AN_OFFER}</p>
      <div className="flex gap-1.5 px-1"><button type="button" onClick={() => onAll(true)} className="rounded-md border border-white/15 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-white/10">Show all</button><button type="button" onClick={() => onAll(false)} className="rounded-md border border-white/15 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-white/10">Hide all</button></div>
      <ul className="space-y-0.5">{LA_DISTRESS_CATEGORY_IDS.map((id) => {
        const c = LA_DISTRESS_CATEGORIES[id], sourced = SOURCED.has(id);
        return <li key={id}><label className="flex cursor-pointer items-start gap-2 rounded-lg px-1 py-1.5 hover:bg-white/5">
          <input type="checkbox" checked={!!visible[id]} onChange={() => onToggle(id)} className="mt-1 accent-fuchsia-400" />
          <CategoryGlyph category={id} />
          <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2 text-[11px] font-medium text-white">{c.label}{visible[id] && counts[id] != null && <span className="font-mono text-[10px] text-slate-300">{counts[id]!.toLocaleString("en-US")}</span>}</span>
            <span className="block text-[10px] leading-snug text-slate-400">{!sourced ? "Not published as open map data; official portals in each report." : CLEARED.has(id) ? c.about : `${c.about} Sources await permission (preview only).`}</span></span>
        </label></li>;
      })}</ul>
      {!!status && <p role="status" className="px-1 text-[10px] leading-relaxed text-cyan-100">{status}</p>}
      {sources.some((s) => s.status !== "ok") && <ul className="space-y-0.5 px-1 text-[10px] leading-snug text-amber-200">{sources.filter((s) => s.status !== "ok").map((s) => <li key={s.id}>{s.label}: {s.status === "not_queried" ? "not shown (reuse rights pending)" : s.status === "limited" ? s.note : `no answer. ${s.note}`}</li>)}</ul>}
      {sources.some((s) => s.preview) && <p className="px-1 text-[10px] text-amber-200">Local preview: some markers come from sources whose rights are pending; they never appear in production.</p>}
      <p className="flex items-center gap-1.5 px-1 text-[10px] text-slate-400"><CategoryGlyph category="condemned" muted />Dashed outline: historical, closed or status unknown.</p>
    </div>}
  </section>;
}

// ---------------------------------------------------------------------------------------------------------------------
// Record card and report section

const TEMPORAL = { current: ["Current per source", "border-emerald-300/40 text-emerald-200"], historical: ["Historical", "border-white/20 text-slate-300"], unknown: ["Current status unknown", "border-amber-300/40 text-amber-200"] } as const;
const money = (value: number) => `$${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const stamp = (iso: string) => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : iso; };

export function LaDistressRecordCard({ record, relation }: { record: LaDistressRecord; relation?: string }) {
  const [tone, label] = [TEMPORAL[record.temporal][1], TEMPORAL[record.temporal][0]];
  const c = LA_DISTRESS_CATEGORIES[record.category];
  return <article className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-[11px] text-slate-200">
    <div className="flex items-start gap-2"><CategoryGlyph category={record.category} muted={record.temporal !== "current"} /><div className="min-w-0 flex-1">
      <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-fuchsia-200">{c.one}</p>
      <h4 className="text-xs font-semibold leading-snug text-white">{record.classification}</h4>
      <div className="mt-1 flex flex-wrap gap-1"><span className={`rounded-full border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider ${tone}`}>{label}</span>{relation && <span className="rounded-full border border-cyan-300/30 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-cyan-200">{relation}</span>}</div>
    </div></div>
    <dl className="mt-2 grid grid-cols-[112px_1fr] gap-x-2 gap-y-1">
      <dt className="text-slate-400">Published status</dt><dd className="break-words">{record.status}</dd>
      {record.caseId && <><dt className="text-slate-400">{record.idLabel}</dt><dd className="break-words font-mono text-[10px]">{record.caseId}</dd></>}
      {record.address && <><dt className="text-slate-400">Location</dt><dd>{record.address}</dd></>}
      <dt className="text-slate-400">Parish</dt><dd>{record.parish}</dd>
      {record.dates.map((d) => <Fragment key={d.label}><dt className="text-slate-400">{d.label}</dt><dd>{d.value}</dd></Fragment>)}
      {record.amounts.length ? record.amounts.map((a) => <Fragment key={a.label}><dt className="text-slate-400">Amount</dt><dd>{money(a.value)} <span className="text-slate-400">· {a.label}</span></dd></Fragment>)
        : <><dt className="text-slate-400">Taxes or fees</dt><dd className="text-slate-400">Not published by this source</dd></>}
      <dt className="text-slate-400">Auction</dt><dd className={record.auction ? "" : "text-slate-400"}>{record.auction ? `${record.auction.date} · ${record.auction.detail}` : "No auction details published by this source"}</dd>
      <dt className="text-slate-400">Authority</dt><dd>{record.authority}</dd>
      <dt className="text-slate-400">Last verified</dt><dd>{stamp(record.verifiedAt)} (read live from the source)</dd>
      {record.sourceUpdated && <><dt className="text-slate-400">Source updated</dt><dd>{record.sourceUpdated}</dd></>}
    </dl>
    <p className="mt-2 rounded-lg bg-amber-400/[0.07] p-2 text-[10px] leading-relaxed text-amber-100"><Info className="mr-1 inline h-3 w-3" />{record.limitations}</p>
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px]"><a href={record.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-cyan-300 underline underline-offset-2">Source dataset<ExternalLink className="h-3 w-3" /></a>{record.recordUrl && record.recordUrl !== record.sourceUrl && <a href={record.recordUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-cyan-300 underline underline-offset-2">Record<ExternalLink className="h-3 w-3" /></a>}</div>
  </article>;
}

function PortalLinks({ fips }: { fips: string | null }) {
  const links = [...(fips ? LA_PARISH_PORTALS[fips] ?? [] : []), ...LA_DISTRESS_PORTALS.tax_sale, ...LA_DISTRESS_PORTALS.surplus, LA_DISTRESS_PORTALS.foreclosure[1]];
  const unique = links.filter((link, i) => links.findIndex((other) => other.url === link.url) === i);
  return <ul className="mt-1.5 space-y-1">{unique.map((link) => <li key={link.url}><a href={link.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[10px] text-cyan-300 underline underline-offset-2">{link.label}<ExternalLink className="h-3 w-3" /></a></li>)}</ul>;
}

const STATUS_TONE: Record<LaCoverageStatus, string> = { available: "border-emerald-300/40 text-emerald-200", partial: "border-sky-300/40 text-sky-200", permission_pending: "border-amber-300/40 text-amber-200", source_unavailable: "border-rose-300/40 text-rose-200", not_published: "border-white/15 text-slate-400", not_integrated: "border-white/15 text-slate-300" };
const RELATION = (relationship: string, distance: number | null) => relationship === "nearby" ? `${Math.round((distance ?? 0) * 3.28084).toLocaleString("en-US")} ft away` : "On the parcel or site";

/** The distressed-property section of a Louisiana parcel or site report. */
export function LaDistressSection({ group, loading, fips, site }: { group: InspectionGroup | null; loading: boolean; fips: string | null; site: boolean }) {
  const [showHistorical, setShowHistorical] = useState(false);
  const records = (group?.findings ?? []).filter((f) => f.distress);
  const current = records.filter((f) => f.distress!.temporal === "current"), other = records.filter((f) => f.distress!.temporal !== "current");
  const coverage = fips ? laCoverageFor(fips) : null;
  return <div className="space-y-2">
    <p className="text-[10px] leading-relaxed text-slate-400">{LA_DISTRESS_NOT_AN_OFFER} {site ? "Records inside the study area." : "Records on the parcel and within 100 m."}</p>
    {coverage && <div className="flex flex-wrap gap-1">{(["distressed", "taxSales", "foreclosures"] as const).map((d) => <span key={d} title={coverage[d].note} className={`rounded-full border px-1.5 py-0.5 text-[9px] ${STATUS_TONE[coverage[d].status]}`}>{LA_COVERAGE_DIMENSIONS[d]}: {LA_COVERAGE_STATUS_LABELS[coverage[d].status].toLowerCase()}</span>)}</div>}
    {loading && !group && <p className="text-[11px] text-cyan-200">Checking parish and city records…</p>}
    {group && group.status === "not_queried" && <p className="text-[11px] text-amber-200">Not queried here: the sources for this area await reuse permission.</p>}
    {group && group.status === "source_error" && <p className="text-[11px] text-amber-200">The distress sources did not respond. Reopen the report to retry.</p>}
    {group && group.status === "outside_coverage" && <p className="text-[11px] text-slate-300">No government source publishes mapped distress records for this area.</p>}
    {group && records.length === 0 && ["found", "no_features", "partial"].includes(group.status) && <p className="text-[11px] text-slate-300">No published distress record {site ? "in the study area" : "on or next to this parcel"}. A blank result is not proof of no taxes owed or no code case.</p>}
    {current.map((f) => <LaDistressRecordCard key={f.id} record={f.distress!} relation={RELATION(f.relationship, f.distanceMeters)} />)}
    {other.length > 0 && <button type="button" onClick={() => setShowHistorical((v) => !v)} aria-expanded={showHistorical} className="text-[11px] text-cyan-300 underline underline-offset-2">{showHistorical ? "Hide" : "Show"} {other.length} historical or unknown-status record{other.length === 1 ? "" : "s"}</button>}
    {showHistorical && other.map((f) => <LaDistressRecordCard key={f.id} record={f.distress!} relation={RELATION(f.relationship, f.distanceMeters)} />)}
    {group?.status === "partial" && <p className="text-[10px] text-amber-200">Some sources capped or did not answer: {group.note}</p>}
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5"><p className="text-[11px] font-semibold text-white">Tax sales, sheriff's sales and surplus</p><p className="mt-0.5 text-[10px] leading-relaxed text-slate-400">Not published as open map data in Louisiana. Check the official portals (outbound links; nothing is copied from them):</p><PortalLinks fips={fips} /></div>
  </div>;
}

/** Parish research coverage (production status) for parcel and site reports. */
export function LaCoverageCard({ fips }: { fips: string }) {
  const row = laCoverageFor(fips);
  const [open, setOpen] = useState(false);
  if (!row) return null;
  const dims = Object.keys(LA_COVERAGE_DIMENSIONS) as (keyof typeof LA_COVERAGE_DIMENSIONS)[];
  const available = dims.filter((d) => row[d].status === "available" || row[d].status === "partial").length;
  return <section className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
    <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between text-left text-[11px] font-semibold text-white"><span>{row.parish} Parish research coverage · {available} of {dims.length} available</span><ChevronDown aria-hidden="true" className={`h-3.5 w-3.5 text-cyan-300 transition-transform ${open ? "rotate-180" : ""}`} /></button>
    {open && <ul className="mt-2 space-y-1.5">{dims.map((d) => <li key={d} className="text-[10px] leading-snug"><span className={`mr-1.5 inline-block rounded-full border px-1.5 py-0.5 text-[9px] ${STATUS_TONE[row[d].status]}`}>{LA_COVERAGE_STATUS_LABELS[row[d].status]}</span><span className="font-medium text-white">{LA_COVERAGE_DIMENSIONS[d]}</span><span className="block pl-1 text-slate-400">{row[d].note}</span></li>)}</ul>}
  </section>;
}
