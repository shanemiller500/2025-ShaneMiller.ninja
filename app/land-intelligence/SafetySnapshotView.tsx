"use client";
import {useState} from "react";
import type {SafetyBlock, SafetySnapshot} from "./safety-snapshot";

const STATUS: Record<SafetyBlock["status"], string> = {found: "", none: "None found nearby", partial: "Partial results", unavailable: "Source didn't respond", outside: "Outside this source's coverage"};

/** "2023 calendar year (provider response-date field)" → "2023"; facility inventories have no period worth showing. */
function shortPeriod(period: string) {
  const year = period.match(/^(\d{4})\b/);
  return year ? year[1] : /current published inventory/i.test(period) ? "" : period.replace(/\s*\(.*?\)/g, "");
}

/** Provider labels in capitals ("INCAPACITATING INJURY") read as sentence case. */
const sentence = (text: string) => /[a-z]/.test(text) ? text : text.charAt(0) + text.slice(1).toLowerCase();

/** One published line as a readable row:
 *  - "Name: 0.82 km approximate; source loaded …" → name + miles
 *  - "ABVEHB - Abandoned Vehicle: 250+" → "Abandoned Vehicle" + "250+" (the provider's code is dropped)
 *  - "INJURY; cyclist flag NO; pedestrian flag YES: 5–19 crash records" → "Injury · pedestrian" + "5–19"
 *  Long values ("1,119,768 estimated offenses; 327.6 per 100,000 …") sit under their label instead of beside it. */
function readLine(line: string): {label: string; value?: string; stacked?: boolean} {
  const facility = line.match(/^(.*): ([\d.]+) km approximate/);
  if (facility) return {label: facility[1], value: `${(Number(facility[2]) * 0.621371).toFixed(1)} mi`};
  const pair = line.match(/^([^:]{2,120}): (.+)$/);
  if (!pair) return {label: line};
  let label = pair[1].replace(/^[A-Z0-9]{2,8} - /, "");
  const flags = label.match(/^(.*?); cyclist flag (YES|NO); pedestrian flag (YES|NO)$/);
  if (flags) label = [sentence(flags[1]), flags[2] === "YES" && "cyclist", flags[3] === "YES" && "pedestrian"].filter(Boolean).join(" · ");
  const value = pair[2].replace(/ crash records$/, "");
  return {label: sentence(label), value, stacked: value.length > 18};
}

function SafetyCard({blocks}: {blocks: SafetyBlock[]}) {
  const [index, setIndex] = useState(blocks.length - 1);
  const [all, setAll] = useState(false);
  const block = blocks[Math.min(index, blocks.length - 1)];
  const rows = block.lines.map(readLine);
  const shown = all ? rows : rows.slice(0, 5);
  const status = STATUS[block.status];
  return <section className="li-safety-card">
    <div className="li-safety-card-head">
      <h4>{block.title}</h4>
      {blocks.length > 1 ? <div className="li-safety-years" role="group" aria-label={`${block.title} year`}>{blocks.map((b, i) => <button key={b.period + i} type="button" aria-pressed={i === index} onClick={() => { setIndex(i); setAll(false); }}>{shortPeriod(b.period)}</button>)}</div>
        : shortPeriod(block.period) && <span className="li-safety-period">{shortPeriod(block.period)}</span>}
    </div>
    {status && <p className={block.status === "unavailable" || block.status === "partial" ? "li-safety-status is-warn" : "li-safety-status"}>{status}</p>}
    {shown.length > 0 && <dl className="li-safety-rows">{shown.map((row, i) => <div key={i} className={row.stacked ? "is-stacked" : undefined}><dt>{row.label}</dt>{row.value && <dd>{row.value}</dd>}</div>)}</dl>}
    {rows.length > shown.length && <button type="button" className="li-safety-more" onClick={() => setAll(true)}>Show all {rows.length}</button>}
    <details className="li-safety-about"><summary>About this data</summary><p>{block.geography}. {block.unit}. Source date: {block.sourceDate}.</p>{block.note && <p>{block.note}</p>}<a href={block.sourceUrl} target="_blank" rel="noopener noreferrer">Official source ↗</a></details>
  </section>;
}

export function SafetySnapshotView({snapshot, loading, error}: {snapshot: SafetySnapshot | null; loading: boolean; error: string}) {
  if (loading && !snapshot) return <p role="status" className="li-safety-note">Loading safety sources…</p>;
  if (error) return <p role="status" className="li-safety-status is-warn">{error}. Try “Retry safety sources” below.</p>;
  if (!snapshot) return <p className="li-safety-note">Safety sources haven't loaded yet.</p>;
  const traffic = snapshot.blocks.filter((b) => b.measures);
  const peak = Math.max(1, ...traffic.map((b) => b.measures!.crashes));
  // One card per source: the same source published for several years becomes one card with year buttons.
  const groups = new Map<string, SafetyBlock[]>();
  for (const block of snapshot.blocks) if (!block.measures) groups.set(block.title, [...(groups.get(block.title) ?? []), block]);
  const checked = new Date(snapshot.checkedAt);
  return <div className="space-y-3" data-testid="safety-snapshot">
    {loading && <p role="status" className="li-safety-note">Refreshing…</p>}
    {traffic.length > 0 && <section className="li-safety-card" aria-label="Fatal traffic crashes nearby">
      <div className="li-safety-card-head"><h4>Fatal traffic crashes nearby</h4></div>
      <div className="li-safety-crashes">{traffic.map((b) => <div key={b.sourceId + b.period}><span className="li-safety-crash-year">{shortPeriod(b.period)}</span><span className="li-safety-crash-bar"><span style={{width: `${Math.max(2, b.measures!.crashes / peak * 100)}%`}} /></span><strong>{b.measures!.crashes}</strong><span className="li-safety-crash-unit">crash{b.measures!.crashes === 1 ? "" : "es"} · {b.measures!.fatalities} death{b.measures!.fatalities === 1 ? "" : "s"}</span></div>)}</div>
      <p className="li-safety-note">Fatal crashes only, in the area around this property. The latest year is an early release.</p>
    </section>}
    {Array.from(groups.values()).map((blocks) => <SafetyCard key={blocks[0].title} blocks={blocks} />)}
    <p className="li-safety-note">Checked {Number.isNaN(checked.getTime()) ? snapshot.checkedAt : checked.toLocaleString()}. Area statistics describe the neighbourhood or city, not this property. Missing data doesn't mean an area is safe.</p>
  </div>;
}
