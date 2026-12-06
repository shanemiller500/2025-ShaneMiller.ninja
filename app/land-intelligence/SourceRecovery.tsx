"use client";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CircleAlert, ExternalLink, RefreshCw, X } from "lucide-react";
import type { ParcelInspectionReport } from "./parcel-inspection";
import { retryWaitUntil, sourceAttention, sourceRetryIds, sourceStateLabel } from "./inspection-recovery";

export function SourceRecovery({ report, loading, error, onRetry, fallbackSource }: { report: ParcelInspectionReport | null; loading: boolean; error: string; onRetry?: (ids?: string[]) => void; fallbackSource?: { label: string; url: string } }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const attention = sourceAttention(report), retryIds = sourceRetryIds(report);
  const failures = attention.filter((group) => ["source_error", "unavailable", "partial"].includes(group.status));
  useEffect(() => { if (error) setOpen(true); }, [error]);
  // The inspector panel blurs its backdrop, which would trap a fixed overlay inside the panel: render into the app root instead.
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => { setHost(trigger.current?.closest<HTMLElement>(".li-app") ?? document.body); }, []);
  useEffect(() => { if (open) closeRef.current?.focus(); }, [open, host]);
  const close = () => { setOpen(false); requestAnimationFrame(() => trigger.current?.focus()); };
  if (!error && !attention.length && report) return null;
  return <div className="li-source-recovery" aria-busy={loading}>
    <div><CircleAlert aria-hidden="true" className="h-4 w-4 shrink-0" /><span>{loading ? "Checking connected sources..." : error ? "The source check needs attention" : `${failures.length} failed or partial checks; ${attention.length - failures.length} coverage or connection limits`}</span></div>
    <div className="li-recovery-actions"><button ref={trigger} type="button" onClick={() => setOpen(true)}>View issues &amp; sources</button>{onRetry && <button type="button" disabled={loading || !!report && !retryIds.length} onClick={() => { setOpen(true); onRetry(report ? retryIds : undefined); }}><RefreshCw aria-hidden="true" className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />{loading ? "Checking..." : report ? retryIds.length ? `Retry ${retryIds.length} available checks` : "No checks available to retry" : "Retry source check"}</button>}</div>
    <p>Unavailable coverage is different from a failed request. Missing data does not establish that a condition is absent.</p>
    {open && host && createPortal(<div className="li-source-issue-backdrop" onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby={id} className="li-source-issue-popup li-panel" onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); close(); } else if (event.key === "Tab") keepFocusInside(event); }}>
        <header><div><h3 id={id}>Source check details</h3><p>Review what returned, what failed and what can be retried.</p></div><button ref={closeRef} type="button" aria-label="Close source check details" onClick={close}><X aria-hidden="true" className="h-5 w-5" /></button></header>
        <div className="li-source-issue-scroll">
          {error && <article><h4>Parcel source request failed</h4><p role="alert">{error}</p>{fallbackSource && <a href={fallbackSource.url} target="_blank" rel="noopener noreferrer">{fallbackSource.label} <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" /></a>}</article>}
          {attention.map((group) => <article key={group.id}><div className="li-issue-title"><h4>{group.label}</h4><span>{sourceStateLabel(group)}</span></div>
            <a href={group.sourceUrl} target="_blank" rel="noopener noreferrer">{group.source} <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" /></a>
            <p>{group.issue?.message || (group.status === "coverage_unknown" ? "The request completed without matching mapped features. Coverage at this parcel is not independently confirmed." : group.note)}</p>
            {group.issue && <details><summary>Technical details</summary><code>{group.issue.code}{group.issue.httpStatus ? ` - HTTP ${group.issue.httpStatus}` : ""}</code><p>{group.note}</p></details>}
            {group.checkedAt && <small>Last checked: {new Date(group.checkedAt).toLocaleString("en-US")}</small>}
            {retryWaitUntil(group) && <small>Wait until {new Date(retryWaitUntil(group)!).toLocaleTimeString("en-US")} before retrying.</small>}
            {group.status === "not_queried" ? <small>This source cannot be retrieved by a retry. Use the owner records or official source link above.</small> : group.issue?.retryable === false ? <small>The source or access issue must be resolved before retrying.</small> : onRetry && <button type="button" disabled={loading || !retryIds.includes(group.id)} onClick={() => onRetry([group.id])}><RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />{group.status === "coverage_unknown" ? "Check this source again" : "Retry this source"}</button>}
          </article>)}
          {loading && <p role="status">Checking the requested sources...</p>}
          {!loading && report && !error && !attention.length && <p role="status">The retried checks returned successfully.</p>}
        </div>
      </section>
    </div>, host)}
  </div>;
}

/** Tab and Shift+Tab cycle inside the open dialog instead of reaching the map behind it. */
function keepFocusInside(event: React.KeyboardEvent<HTMLElement>) {
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), summary, [tabindex]:not([tabindex='-1'])"));
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}
