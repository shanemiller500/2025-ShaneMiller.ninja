"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ExternalLink, FileUp, List, RefreshCw, ShieldCheck, X } from "lucide-react";
import { DISTRESS_COLORS, DISTRESS_SYMBOLS, DISTRESS_STATUSES, EMPTY_DISTRESS_FILTERS, distressFilterErrors, distressFinancials, DISTRESS_KINDS, filterDistress, mountainDay, type DistressFilters, type DistressProjection, type DistressRecord } from "./distress";
import { DISTRESS_CSV_HEADER } from "./distress-adapters";
import { canServeDistress } from "./distress-sources";
import { distressCalendar, distressComparison, distressCountyCoverage, distressCoverage, distressEvidenceAge, shiftDistressMonth, type DistressCalendarMode } from "./distress-discovery";
import type { DistressController } from "./use-distress";
import { distressLifecycle, distressTracking, distressTrackingIndex, emptyDistressMonitor, filterDistressTracking } from "./distress-monitor";

export const DISTRESS_STATE_LABELS = { confirmed: "Confirmed upcoming", historical: "Historical record", resolved: "Cancelled or resolved", unverified: "Current status unverified" };
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const distressMoney = (value: number) => money.format(value);
export function DistressFinancialContext({ row }: { row: DistressProjection }) {
  const r = row.record, f = distressFinancials(r), comparison = distressComparison(row), info = r.parcelInfo;
  return <div className="li-distress-financial" aria-label="Published financial context">
    <dl>{f.bid != null && <><dt>Published minimum bid</dt><dd>{distressMoney(f.bid)}</dd></>}{f.asking != null && <><dt>Published asking price</dt><dd>{distressMoney(f.asking)}</dd></>}{f.tax != null && <><dt>Published tax amount</dt><dd>{distressMoney(f.tax)} (dated publication, not payoff)</dd></>}
      {info?.value != null && <><dt>{info.valueBasis || "Reported valuation"}</dt><dd>{distressMoney(info.value)}</dd><dt>GIS source received</dt><dd>{info.sourceDate || "Date unreported"}</dd></>}
    </dl>
    {f.bid == null && f.asking == null && <p className="li-distress-muted">No published minimum bid or asking price available for this record.</p>}
    {comparison && <p>{comparison.label} is {(comparison.ratio * 100).toFixed(1)}% of {comparison.basis.toLowerCase()}. This compares reported amounts, not market value or investment return. <a href={comparison.sourceUrl} target="_blank" rel="noopener noreferrer">Valuation source</a></p>}
    {!comparison && (f.bid != null || f.asking != null) && <p className="li-distress-muted">No parcel-value ratio: price allocation, single-parcel scope and comparable valuation context must be established. Tax-lien interests are not property purchase prices.</p>}
  </div>;
}
export function DistressEvidence({ row, compact = false, parcelVerified = false, now = new Date() }: { row: DistressProjection; compact?: boolean; parcelVerified?: boolean; now?: Date }) {
  const r = row.record;
  return <div className="li-distress-evidence">
    <p className={`li-distress-badge li-distress-badge-${row.state}`}>{DISTRESS_STATE_LABELS[row.state]}</p>
    <p>{DISTRESS_KINDS[r.kind]} · {r.status} · {r.county} County</p>
    <p className="li-distress-muted">{row.explanation}</p>
    <p className="li-distress-muted">Published lifecycle: {distressLifecycle(row, now).join(" / ")}</p>
    <p className="li-distress-muted">{distressEvidenceAge(row, now)}</p>
    <p className="li-distress-muted">{parcelVerified ? "The county and parcel ID match the inspected parcel. This does not verify current case status." : r.match === "exact_parcel" ? "County/APN matched to service geometry; source evidence describes how the notice was linked. Current case status remains separate." : r.parcelId ? "Parcel reference; current parcel lookup required." : "Parcel identity has not been established."}</p>
    {r.kind === "tax_lien" && <p className="li-distress-muted">A tax lien does not offer ownership or possession of the property.</p>}
    {r.kind === "tax_delinquency" && <p className="li-distress-muted">A dated delinquency publication is not a current payoff quote or an offer of a property or lien.</p>}
    <dl><dt>Case / certificate / publication reference</dt><dd>{r.caseId}</dd><dt>Published / document date</dt><dd>{r.publishedOn}</dd>
      {r.auctionDate && <><dt>Published auction</dt><dd>{r.auctionDate}{r.auctionTime ? ` at ${r.auctionTime} Mountain` : " · time unreported"}</dd></>}
      {r.responseDeadline && <><dt>Court response due</dt><dd>{r.responseDeadline} · not auction date</dd></>}
      {r.amount != null && r.amountType === "unknown" && <><dt>Published amount (unclassified)</dt><dd>{distressMoney(r.amount)}</dd></>}
      {r.originalLoanAmount != null && <><dt>Original loan principal</dt><dd>{r.originalLoanAmount.toLocaleString("en-US", { style: "currency", currency: "USD" })} (not a bid or current balance)</dd></>}
      <dt>Parcel reference</dt><dd>{r.parcelId || "Not matched"}{r.account ? ` · account ${r.account}` : ""}</dd>
      <dt>Notice association</dt><dd>{({ published_apn: "APN in notice", account_legal: "Account and legal-description crosswalk", reviewed_legal: "Reviewed address/unit and legal-description crosswalk", reviewed_address: "Reviewed address association; full legal extent unverified", unmatched: "Not reviewed" })[r.noticeMatch || "unmatched"]}</dd>
      {r.parcelMatchedAt && <><dt>Parcel geometry checked</dt><dd>{r.parcelMatchedAt} {r.parcelMatchSource && <a href={r.parcelMatchSource} target="_blank" rel="noopener noreferrer">parcel source</a>}</dd></>}
      {!compact && <><dt>Observed</dt><dd>{r.observedAt}</dd><dt>Source status checked</dt><dd>{r.currentVerifiedAt || "No current-status check recorded"}</dd></>}
    </dl>
    {!compact && <DistressFinancialContext row={row} />}
    {!compact && <p className="li-distress-muted">Evidence: {r.evidence}</p>}
    <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer">Read source record <ExternalLink size={12} aria-hidden="true" /></a>
    {r.auctionUrl && <a href={r.auctionUrl} target="_blank" rel="noopener noreferrer">Published auction page <ExternalLink size={12} aria-hidden="true" /></a>}
    {!compact && row.history.length > 1 && <details><summary>{row.history.length} available source observations</summary><p>Published history within connected coverage; not a complete court or title history.</p><ol>{row.history.map((v) => {
      const f = distressFinancials(v);
      return <li key={v.id}><p>Effective {v.effectiveAt} / {v.status}{v.caseWide ? " / explicit whole-case scope" : ""}</p>
        <p>Published {v.publishedOn}; observed {v.observedAt}; status checked {v.currentVerifiedAt || "not verified"}.</p>
        {v.auctionDate && <p>Published auction {v.auctionDate} / {v.auctionTime || "time unreported"}</p>}
        {v.responseDeadline && <p>Court response {v.responseDeadline}; not an auction.</p>}
        {f.bid != null && <p>Published minimum bid {distressMoney(f.bid)}</p>}{f.tax != null && <p>Published tax amount {distressMoney(f.tax)}; not payoff</p>}{f.asking != null && <p>Published asking price {distressMoney(f.asking)}</p>}
        {v.originalLoanAmount != null && <p>Original loan principal {distressMoney(v.originalLoanAmount)}; not debt balance or bid</p>}
        <p>{v.evidence}</p><a href={v.sourceUrl} target="_blank" rel="noopener noreferrer">source</a></li>;
    })}</ol></details>}
  </div>;
}

type Preview = { records: DistressRecord[]; errors: string[]; canImport: boolean; reason: string; csv: string; pages?: string[]; sheets?: string[] };
function DistressImport({ controller }: { controller: DistressController }) {
  const [sourceId, setSourceId] = useState("boulder-court"), [preview, setPreview] = useState<Preview | null>(null), [csv, setCSV] = useState(DISTRESS_CSV_HEADER), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const [file, setFile] = useState<File | null>(null), [sheet, setSheet] = useState(0), [reviewed, setReviewed] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const read = async (input: File, selectedSheet = 0) => {
    pending.current?.abort(); const abort = new AbortController(); pending.current = abort;
    setBusy(true); setMessage(""); setPreview(null); setReviewed(false);
    const body = new FormData(); body.set("sourceId", sourceId); body.set("file", input); body.set("sheet", String(selectedSheet));
    try {
      const response = await fetch("/api/land-intelligence/distress/import", { method: "POST", body, signal: abort.signal });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || "Import preview failed.");
      if (abort.signal.aborted) return;
      setPreview(result); if (result.csv) setCSV(result.csv);
    } catch (e) { if (!abort.signal.aborted) setMessage(e instanceof Error ? e.message : "File could not be read."); }
    finally { if (!abort.signal.aborted) setBusy(false); }
  };
  const reset = () => { pending.current?.abort(); setBusy(false); setPreview(null); setReviewed(false); setMessage(""); };
  return <details className="li-distress-import"><summary><FileUp size={14} aria-hidden="true" /> Import a permitted file</summary>
    <p>Preview CSV, XLSX or a text-based PDF (2 MB maximum). Files are processed for review and are not stored on the server. A disabled source cannot be imported onto the map.</p>
    <label>Publication source<select value={sourceId} onChange={(e) => { reset(); setCSV(DISTRESS_CSV_HEADER); setFile(null); setSheet(0); setSourceId(e.target.value); }}>{controller.bundle.sources.map((s) => <option key={s.id} value={s.id}>{s.label}{s.enabled ? "" : " · disabled"}</option>)}</select></label>
    <input aria-label="Choose a distress publication file" type="file" accept=".csv,.xlsx,.pdf" onChange={(e) => { reset(); const f = e.target.files?.[0]; setFile(f ?? null); setSheet(0); if (f) void read(f); }} />
    {preview?.sheets && preview.sheets.length > 1 && <label>Worksheet<select value={sheet} onChange={(e) => { const n = Number(e.target.value); setSheet(n); if (file) void read(file, n); }}>{preview.sheets.map((s, i) => <option key={`${s}-${i}`} value={i}>{s}</option>)}</select></label>}
    {preview?.pages && <details open><summary>Extracted PDF text — review required</summary>{preview.pages.map((page, i) => <div key={i}><strong>Page {i + 1}</strong><pre>{page || "No text found. Scanned PDFs need manual transcription."}</pre></div>)}</details>}
    <label>Reviewed CSV rows<textarea aria-label="Reviewed CSV rows" rows={5} value={csv} onChange={(e) => { reset(); setCSV(e.target.value); }} spellCheck={false} /></label>
    <p>Use the column names above, ISO dates, and one observation per row. Include the document URL and page/row in evidence. Keep court response deadlines separate from auction dates. Prefixes and leading zeros in parcel IDs must remain text. Set case_wide to true only when the source explicitly resolves the entire case; a blank parcel alone does not establish that scope.</p>
    <button type="button" disabled={busy} onClick={() => void read(new File([csv], "reviewed.csv", { type: "text/csv" }))}>{busy ? "Reading file…" : "Validate reviewed rows"}</button>
    {preview && <div role="status"><p>{preview.reason}</p><p>{preview.records.length} valid observation{preview.records.length === 1 ? "" : "s"}; preview only.</p>{preview.errors.slice(0, 12).map((e) => <p key={e}>{e}</p>)}{preview.errors.length > 12 && <p>{preview.errors.length - 12} more errors; all must be corrected.</p>}
      <ul>{preview.records.slice(0, 5).map((r) => <li key={r.id}>{r.caseId} · {r.address || r.parcelId || "Location unresolved"} · {r.status} · published {r.publishedOn}</li>)}</ul>
      <label className="li-distress-check"><input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} /> I checked the source, dates, identifiers and permission for these rows.</label>
      <button type="button" disabled={!preview.canImport || !reviewed || busy} onClick={() => { try { controller.save(preview.records); setMessage("Reviewed observations saved to this browser. Current status still follows the evidence."); setPreview(null); } catch (e) { setMessage(e instanceof Error ? e.message : "Could not save."); } }}>Save permitted rows to this browser</button>
    </div>}
    {message && <p role="status">{message}</p>}
    {(!!controller.local.length || controller.error.startsWith("Saved imports")) && <button type="button" onClick={() => { try { controller.remove(); setMessage("Browser imports removed. They will stay removed after reopening."); } catch { setMessage("Browser storage could not be updated."); } }}>Remove all browser imports</button>}
  </details>;
}

export function DistressPanel({ controller, filters, onFilters, onSelect, onClose, selectionError, selecting, filteredRows, selectedPropertyId = "", onFit, onClearSelection, updating = false }: {
  controller: DistressController; filters: DistressFilters; onFilters: (f: DistressFilters) => void;
  onSelect: (r: DistressRecord) => void; onClose: () => void; selectionError: string; selecting: boolean;
  filteredRows?: DistressProjection[]; selectedPropertyId?: string; onFit?: () => void; onClearSelection?: () => void; updating?: boolean;
}) {
  const [view, setView] = useState<"list" | "calendar">("list"), [expanded, setExpanded] = useState<string | null>(null);
  const [calendarMode, setCalendarMode] = useState<DistressCalendarMode>("upcoming"), [month, setMonth] = useState(""), [limit, setLimit] = useState(50);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const monitor = controller.monitor || emptyDistressMonitor();
  const trackingIndex = useMemo(() => distressTrackingIndex(controller.monitor || emptyDistressMonitor()), [controller.monitor]);
  const rows = useMemo(() => filteredRows ?? filterDistressTracking(filterDistress(controller.rows, filters, controller.clock), filters.monitoring, controller.monitor || emptyDistressMonitor(), controller.clock), [filteredRows, controller.rows, filters, controller.clock, controller.monitor]);
  const coverage = useMemo(() => distressCoverage(controller.bundle.sources, controller.rows, filters), [controller.bundle.sources, controller.rows, filters]);
  const countyCoverage = useMemo(() => distressCountyCoverage(controller.bundle.sources, controller.rows), [controller.bundle.sources, controller.rows]);
  const errors = distressFilterErrors(filters);
  const calendar = distressCalendar(rows, calendarMode, controller.clock, month);
  const calendarDays = new Map<string, typeof calendar>();
  for (const event of calendar.slice(0, limit)) calendarDays.set(event.date, [...(calendarDays.get(event.date) || []), event]);
  const update = (key: keyof DistressFilters, value: string | boolean) => onFilters({ ...filters, [key]: value });
  const counties = countyCoverage.map((c) => c.county).sort((a, b) => a === "Boulder" ? -1 : b === "Boulder" ? 1 : a.localeCompare(b));
  const cities = Array.from(new Set(controller.rows.filter((r) => !filters.county || r.record.county === filters.county).map((r) => r.record.parcelInfo?.city).filter((c): c is string => !!c))).sort();
  const types = [["residential", "Residential"], ["commercial", "Commercial"], ["agricultural", "Agricultural"], ["industrial", "Industrial"], ["public", "Public / exempt"], ["vacant", "Vacant land"], ["other", "Unknown / unclassified"]];
  useEffect(() => { setLimit(50); }, [filters, view, calendarMode, month]);
  useEffect(() => { if (filters.period === "historical") setCalendarMode("historical"); else if (filters.period) setCalendarMode("upcoming"); }, [filters.period]);
  useEffect(() => {
    if (!selectedPropertyId) return;
    const selected = Array.from(bodyRef.current?.querySelectorAll<HTMLElement>("[data-property-id]") || []).find((e) => e.dataset.propertyId === selectedPropertyId);
    selected?.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [selectedPropertyId]);
  const chooseCalendar = (mode: DistressCalendarMode) => { setCalendarMode(mode); setMonth(""); if (filters.period) update("period", ""); };
  const card = (row: DistressProjection) => {
    const r = row.record, info = r.parcelInfo, financial = distressFinancials(r), evidenceId = "li-distress-evidence-" + encodeURIComponent(r.id);
    const tracking = distressTracking(row, monitor, controller.clock, trackingIndex);
    return <article key={r.id} className={`li-distress-card ${selectedPropertyId && r.propertyId === selectedPropertyId ? "li-distress-card-selected" : ""}`} data-property-id={r.propertyId} aria-current={selectedPropertyId && r.propertyId === selectedPropertyId ? "true" : undefined}>
      <button type="button" className="li-distress-record-title" aria-expanded={expanded === r.id} aria-controls={evidenceId} onClick={() => setExpanded(expanded === r.id ? null : r.id)}>
        <span className="li-distress-kind"><i aria-hidden="true" style={{ background: DISTRESS_COLORS[r.kind] }}>{DISTRESS_SYMBOLS[r.kind]}</i>{DISTRESS_KINDS[r.kind]}</span>
        {r.address || `Parcel ${r.parcelId || "not matched"}`}<span>{r.county} County / {info?.city || "Locality unreported"} / {r.caseId}</span>
      </button>
      <div className="li-distress-card-meta"><p className={`li-distress-badge li-distress-badge-${row.state}`}>{DISTRESS_STATE_LABELS[row.state]}</p><span>{r.status}</span>{!!selectedPropertyId && r.propertyId === selectedPropertyId && <span>Selected parcel</span>}</div>
      <p className="li-distress-muted">{distressLifecycle(row, controller.clock).join(" / ")}</p>
      {tracking.firstSeen && <p className="li-distress-muted">{tracking.newlySeen ? "New to this browser" : "First seen in this browser"}: {tracking.firstSeen.slice(0, 10)}.{tracking.recentlyUpdated ? " Additional published evidence recently observed." : ""}{tracking.changedDate ? " Published auction schedule changed; review history." : ""}</p>}
      {distressEvidenceAge(row, controller.clock).startsWith("Older") && <p className="li-distress-muted">Older or undated evidence. Recheck the original source.</p>}
      {info && <div className="li-distress-metrics"><div><span>{info.valueBasis || "Parcel valuation"}</span><strong>{info.value == null ? "Not reported" : distressMoney(info.value)}</strong></div><div><span>Reported property type</span><strong>{types.find(([id]) => id === info.propertyType)?.[1] || "Unknown"}</strong></div></div>}
      {(financial.bid != null || financial.asking != null || financial.tax != null) && <div className="li-distress-metrics">{financial.bid != null && <div><span>Published minimum bid</span><strong>{distressMoney(financial.bid)}</strong></div>}{financial.asking != null && <div><span>Published asking price</span><strong>{distressMoney(financial.asking)}</strong></div>}{financial.tax != null && <div><span>Published tax amount</span><strong>{distressMoney(financial.tax)}</strong></div>}</div>}
      {r.auctionDate && <p>Published auction: <time dateTime={r.auctionDate}>{r.auctionDate}</time> / {r.auctionTime || "time unreported"}</p>}
      {view === "calendar" && <p className="li-distress-muted">Status verified: {r.currentVerifiedAt || "No current-status check recorded"}. {r.auctionUrl && <a href={r.auctionUrl} target="_blank" rel="noopener noreferrer">Published auction page</a>}</p>}
      {!r.location && <p className="li-distress-muted">Current parcel location unavailable; source record retained in the list.</p>}
      {r.responseDeadline && <p className="li-distress-muted">Court response: {r.responseDeadline} (not an auction)</p>}
      {r.noticeMatch === "reviewed_address" && <p className="li-distress-muted">Address-based notice association; full legal extent remains unverified.</p>}
      <div id={evidenceId} hidden={expanded !== r.id}>{expanded === r.id && <DistressEvidence row={row} now={controller.clock} />}</div>
      <div className="li-distress-card-actions"><a href={r.sourceUrl} target="_blank" rel="noopener noreferrer">Official notice <ExternalLink size={12} aria-hidden="true" /></a>
        {controller.watch && <button type="button" data-distress-watch aria-pressed={tracking.watched} disabled={!r.propertyId} onClick={() => controller.watch(r.propertyId)}>{tracking.watched ? "Watching property" : "Watch property"}</button>}
        <button type="button" data-distress-inspect disabled={!r.parcelId || selecting} onClick={() => onSelect(r)}>{selecting ? "Checking parcel..." : r.parcelId ? "Verify parcel and inspect" : "Parcel match required"}</button></div>
    </article>;
  };
  return <aside className="li-distress-panel li-panel" aria-label="Distressed Property Intelligence" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
    <header><div><p className="li-distress-eyebrow">Discover / verify / inspect</p><h2>Distressed Property Intelligence</h2></div><button type="button" aria-label="Close property research list" onClick={onClose}><X size={18} aria-hidden="true" /></button></header>
    <div className="li-distress-body" ref={bodyRef}>
      <p className="li-distress-muted">{controller.bundle.sources.some((s) => s.enabled && s.localOnly) ? "Local reviewed facts. Limited county coverage; case availability is not a live feed." : "Published proceedings, tax interests and sale notices. Coverage depends on permitted sources."}</p>
      <div className="li-distress-actions" role="group" aria-label="Opportunity view"><button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}><List size={14} aria-hidden="true" /> Properties</button><button type="button" aria-pressed={view === "calendar"} onClick={() => setView("calendar")}><CalendarDays size={14} aria-hidden="true" /> Calendar</button><button type="button" aria-label="Reload reviewed records and parcel match cache" disabled={controller.loading} onClick={controller.refresh}><RefreshCw size={14} aria-hidden="true" /></button>{onFit && <button type="button" disabled={!rows.some((r) => r.record.location)} onClick={onFit}>Fit results</button>}</div>
      <label>Search properties<input aria-controls="li-distress-results" type="search" placeholder="Address, unit, parcel or case" value={filters.query} onChange={(e) => update("query", e.target.value)} /></label>
      <label>Monitoring<select value={filters.monitoring || ""} onChange={(e) => update("monitoring", e.target.value)}><option value="">All published records</option><option value="published">Recent document dates (7 days)</option><option value="confirmed">Confirmed upcoming auctions</option><option value="proceeding">Published pre-sale proceedings</option><option value="watched">Watched properties</option><option value="new">New to this browser (7 days)</option><option value="updated">Additional evidence observed (7 days)</option><option value="changed_date">Changed auction schedules</option></select></label>
      <p className="li-distress-muted">Watches and observation history stay in this browser. Monitoring runs while research is open; no background alerts or automatic provider collection. A new observation is not proof of a newly filed case.</p>
      {controller.monitorError && <p role="alert">{controller.monitorError}</p>}
      <div className="li-distress-periods" role="group" aria-label="Opportunity period">{[["", "All dates"], ["7", "7 days"], ["30", "30 days"], ["60", "60 days"], ["90", "90 days"], ["historical", "Historical"]].map(([value, label]) => <button type="button" key={value} aria-pressed={(filters.period || "") === value} onClick={() => update("period", value)}>{label}</button>)}</div>
      <p className="li-distress-muted">Day presets use published auction dates. Court response deadlines are excluded.</p>
      <details className="li-distress-refine"><summary>Refine location, type and financial amounts</summary>
        <div className="li-distress-grid">
          <label>State<select value={filters.regionState || ""} onChange={(e) => onFilters({ ...filters, regionState: e.target.value, county: "", city: "" })}><option value="">All covered states</option><option value="Colorado">Colorado</option></select></label>
          <label>County<select value={filters.county} onChange={(e) => onFilters({ ...filters, county: e.target.value, city: "" })}><option value="">All Colorado counties</option>{counties.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>City / reported locality<select value={filters.city || ""} onChange={(e) => update("city", e.target.value)}><option value="">All reported localities</option>{cities.map((city) => <option key={city}>{city}</option>)}</select></label>
          <label>Property type<select value={filters.propertyType || ""} onChange={(e) => update("propertyType", e.target.value)}><option value="">All property types</option>{types.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
          <label>Opportunity type<select value={filters.kind} onChange={(e) => update("kind", e.target.value)}><option value="">All record types</option>{coverage.map((c) => <option key={c.id} value={c.id}>{c.label}{c.connected ? "" : " (no connected source)"}</option>)}</select></label>
          <label>Published status<select value={filters.status || ""} onChange={(e) => update("status", e.target.value)}><option value="">All source statuses</option>{DISTRESS_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
          <label>Verification<select value={filters.state} onChange={(e) => update("state", e.target.value)}><option value="">All verification states</option>{Object.entries(DISTRESS_STATE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="li-distress-check"><input type="checkbox" checked={!!filters.inView} onChange={(e) => update("inView", e.target.checked)} /> Only parcels in map view</label>
          {([["valueMin", "Valuation minimum"], ["valueMax", "Valuation maximum"], ["bidMin", "Minimum bid from"], ["bidMax", "Minimum bid through"], ["taxMin", "Published tax from"], ["taxMax", "Published tax through"]] as const).map(([key, label]) => <label key={key}>{label}<input type="number" min="0" step="any" inputMode="decimal" value={filters[key] || ""} onChange={(e) => update(key, e.target.value)} /></label>)}
          <label>Auction from<input type="date" value={filters.from} onChange={(e) => update("from", e.target.value)} /></label><label>Auction through<input type="date" value={filters.to} onChange={(e) => update("to", e.target.value)} /></label>
        </div>
        <p className="li-distress-muted">Valuation uses its reported basis, not an asking price. Amount filters exclude unreported values. Original loan principal is never a bid or tax amount. Unclassified property types remain unknown.</p>
      </details>
      <div className="li-distress-result-heading"><p role="status" aria-live="polite">{controller.loading ? "Checking sources..." : `${rows.length} property/case records / ${new Set(rows.map((r) => r.record.propertyId).filter(Boolean)).size} referenced parcels`}</p><button type="button" onClick={() => onFilters({ ...EMPTY_DISTRESS_FILTERS })}>Reset filters</button></div>
      {errors.map((error) => <p role="alert" key={error}>{error}</p>)}
      {(controller.error || selectionError) && <p role="alert">{controller.error || selectionError}</p>}
      {selectedPropertyId && !rows.some((r) => r.record.propertyId === selectedPropertyId) && <p className="li-distress-muted">Selected parcel is outside these results. {onClearSelection && <button type="button" onClick={onClearSelection}>Clear selection</button>}</p>}
      {!controller.loading && !rows.length && <div className="li-distress-empty"><ShieldCheck size={22} aria-hidden="true" /><h3>{controller.error ? "Source data unavailable" : coverage.some((c) => c.connected) && (!filters.kind || coverage.find((c) => c.id === filters.kind)?.connected) ? "No matching published records" : "County sources are awaiting clearance"}</h3><p>{controller.bundle.sources.some(canServeDistress) ? "No matching records within the connected publication coverage. A blank result does not establish that no other proceedings exist." : "Official source links and import review are available below. Unresolved feeds stay disabled; no sample opportunities are displayed."}</p>{(filters.bidMin || filters.bidMax) && !controller.rows.some((r) => distressFinancials(r.record).bid != null) && <p>No published minimum bids are available in connected records. Original loan amounts are excluded.</p>}{(filters.taxMin || filters.taxMax) && !controller.rows.some((r) => distressFinancials(r.record).tax != null) && <p>No published tax balances are available in connected records.</p>}</div>}
      <div id="li-distress-results" aria-busy={controller.loading || updating}>
        {view === "list" ? rows.slice(0, limit).map(card) : <>
          <div className="li-distress-calendar-controls">
            <label>Calendar events<select value={calendarMode} onChange={(e) => chooseCalendar(e.target.value as DistressCalendarMode)}>{["upcoming", "postponed", "cancelled", "historical", "all"].map((mode) => <option key={mode} value={mode}>{mode === "all" ? "All published events" : mode[0].toUpperCase() + mode.slice(1)}</option>)}</select></label>
            <div className="li-distress-month"><button type="button" aria-label="Previous auction month" onClick={() => setMonth(shiftDistressMonth(month || mountainDay(controller.clock).slice(0, 7), -1))}>Previous</button><label>Auction month<input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></label><button type="button" aria-label="Next auction month" onClick={() => setMonth(shiftDistressMonth(month || mountainDay(controller.clock).slice(0, 7), 1))}>Next</button></div>
            <button type="button" onClick={() => setMonth("")}>All months</button>
          </div>
          <p className="li-distress-muted">Published auction dates in Mountain time. Cancelled and historical events are research records. Unverified dates never become confirmed from calendar placement; court response deadlines are excluded.</p>
          {!calendar.length && <p role="status">No {calendarMode === "all" ? "published" : calendarMode} published auction dates match these filters. County coverage may be incomplete.</p>}
          {Array.from(calendarDays.entries(), ([date, events]) => <section key={date} className="li-distress-calendar-day" aria-label={`Auctions ${date}`}><h3><time dateTime={date}>{date}</time></h3>{events.map((event) => <div key={event.row.record.id}><p className="li-distress-muted">{event.dateBasis}</p>{card(event.row)}</div>)}</section>)}
        </>}
      </div>
      {(view === "list" ? rows.length : calendar.length) > limit && <button type="button" onClick={() => setLimit((n) => n + 50)}>Show 50 more records</button>}
      <details className="li-distress-sources"><summary>County coverage and official sources</summary><div aria-label="County record coverage">{countyCoverage.map((c) => <p key={c.county}><strong>{c.county}</strong>: {c.connected ? `${c.records} reviewed records / ${c.referenced} parcel references / ${c.mapped} mapped parcels / ${c.confirmed} confirmed upcoming` : "No connected distress source; county coverage unavailable"}{!!c.noParcelReference && ` / ${c.noParcelReference} records without parcel identifiers`}</p>)}</div><div className="li-distress-coverage" aria-label="Opportunity category coverage">{coverage.map((c) => <p key={c.id}><span>{c.label}</span><strong>{c.connected ? `${c.count} reviewed records` : "Not connected"}</strong></p>)}</div>{controller.bundle.sources.map((s) => <div key={s.id}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.label} <ExternalLink size={12} aria-hidden="true" /></a><p>{s.enabled ? s.localOnly ? "Local reviewed facts" : "Connected" : "Not connected"} / {s.reason}</p>{s.rightsBasis && <p>{s.rightsBasis} <a href={s.rightsUrl} target="_blank" rel="noopener noreferrer">Reuse basis</a></p>}</div>)}</details>
      <details className="li-distress-source-health"><summary>Evidence dates and source status</summary><p>App data reloaded: {controller.bundle.checkedAt || "Not checked"}. This is not a current auction-status verification.</p>{controller.bundle.warnings.map((w) => <p key={w}>{w}</p>)}{controller.rows.some((r) => distressEvidenceAge(r, controller.clock).startsWith("Older")) && <p>Some evidence is older than seven days or undated. Recheck official source records.</p>}</details>
      <details className="li-distress-monitor"><summary>Monitoring history and refresh permissions</summary>
        <p>{monitor.watched.length} watched parcel references; {monitor.observations.length} retained source observations. Missing records never establish resolution. Unavailable sources can hide watched parcels without removing the watch.</p>
        <p>{controller.bundle.sources.filter((s) => canServeDistress(s) && s.automated).length} sources cleared for automated refresh. Source permissions control each adapter independently.</p>
        {controller.bundle.health?.map((h) => <p key={h.sourceId}>{controller.bundle.sources.find((s) => s.id === h.sourceId)?.label || h.sourceId}: {h.state} / {h.mode}. {h.message} Checked {h.checkedAt}. Next eligible check {h.nextCheckAt || "not scheduled"}.</p>)}
        {controller.clearMonitoring && <button type="button" onClick={controller.clearMonitoring}>Clear browser watches and monitoring history</button>}
      </details>
      <DistressImport controller={controller} />
    </div>
  </aside>;
}

export function DistressParcelEvidence({ rows, propertyId, onOpen, controller }: { rows: DistressProjection[]; propertyId: string; onOpen: () => void; controller?: DistressController }) {
  const matches = rows.filter((r) => r.record.propertyId === propertyId);
  return <section className="li-distress-parcel" aria-label="Property notice evidence"><h3>Distressed property research</h3>
    {controller && <button type="button" aria-pressed={controller.monitor.watched.includes(propertyId)} onClick={() => controller.watch(propertyId)}>{controller.monitor.watched.includes(propertyId) ? "Watching property" : "Watch property"}</button>}
    {controller?.monitorError && <p role="alert">{controller.monitorError}</p>}
    {matches.length ? matches.map((row) => <DistressEvidence key={row.record.id} row={row} parcelVerified />) : <p>No connected notice records for this parcel. County coverage and current status may be unavailable.</p>}
    <p className="li-distress-muted">The existing inspector below provides property characteristics, comparable sales, zoning, development and environmental context where published.</p>
    <button type="button" onClick={onOpen}>Back to opportunities and source coverage</button>
  </section>;
}
