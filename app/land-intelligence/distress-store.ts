import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { canServeDistress, distressSources } from "./distress-sources";
import { normalizeDistressRows, type ImportRow } from "./distress-adapters";
import { DISTRESS_LIMIT, type DistressBundle, type DistressRecord } from "./distress";
import { BOULDER_FACTS_OBSERVED_AT, BOULDER_REVIEWED_FACTS } from "./distress-boulder-reviewed";
import { WELD_FACTS_OBSERVED_AT, WELD_REVIEWED_FACTS } from "./distress-weld-reviewed";
import { SOUTHWEST_FACTS_OBSERVED_AT, DOLORES_REVIEWED_FACTS, MONTEZUMA_REVIEWED_FACTS } from "./distress-southwest-reviewed";
import { GSA_FACTS_OBSERVED_AT, GSA_REVIEWED_FACTS } from "./distress-gsa-reviewed";
import { matchDistressRecords } from "./distress-enrichment";
import { createDistressRefresher, type DistressRefreshHealth } from "./distress-refresh";

const refreshSource = createDistressRefresher();
const reviewedCorpora: Record<string, { rows: ImportRow[]; observedAt: string; warning: string }> = {
  "boulder-reviewed-facts": { rows: BOULDER_REVIEWED_FACTS, observedAt: BOULDER_FACTS_OBSERVED_AT,
    warning: "Limited reviewed corpus: 6 court proceedings and 2 historical events, not a complete Boulder feed. Refresh checks source settings and parcel matches; it does not verify current case status." },
  "weld-reviewed-facts": { rows: WELD_REVIEWED_FACTS, observedAt: WELD_FACTS_OBSERVED_AT,
    warning: "Limited Weld corpus: 5 published court proceedings; 3 notice-supplied APNs and 2 independently reviewed legal-description crosswalks. No live auction/status feed. Records without exact geometry remain list-only; deadlines are not auctions." },
  "dolores-reviewed-facts": { rows: DOLORES_REVIEWED_FACTS, observedAt: SOUTHWEST_FACTS_OBSERVED_AT,
    warning: "Two reviewed Dolores proceedings; one published APN and one unresolved multi-section legal description. Elapsed deadlines do not prove sale authorization or resolution. No live status feed." },
  "montezuma-reviewed-facts": { rows: MONTEZUMA_REVIEWED_FACTS, observedAt: SOUTHWEST_FACTS_OBSERVED_AT,
    warning: "One reviewed Montezuma proceeding with a legal-description crosswalk. Elapsed deadlines do not prove sale authorization or resolution. No live status feed." },
  "gsa-reviewed-facts": { rows: GSA_REVIEWED_FACTS, observedAt: GSA_FACTS_OBSERVED_AT,
    warning: "Two dated GSA sale announcements; one reviewed address association, one unmatched. Current sale/ownership status, full legal extent and complete auction terms remain unverified. No live bidding or confirmed upcoming auction feed." },
};
let cache: { expires: number; records: DistressRecord[]; warnings: string[]; health: DistressRefreshHealth[]; key: string } | null = null;
export async function loadDistressBundle(): Promise<DistressBundle> {
  const sources = distressSources(), key = JSON.stringify(sources);
  if (cache && cache.expires > Date.now() && cache.key === key) return { records: cache.records, warnings: cache.warnings, health: cache.health, sources, checkedAt: new Date().toISOString() };
  const records: DistressRecord[] = [], warnings: string[] = [], health: DistressRefreshHealth[] = [];
  // Only scoped reviewed facts or approved snapshots. Disabled feeds are never opened or fetched.
  for (const source of sources.filter((s) => canServeDistress(s) && s.storage)) {
    const corpus = reviewedCorpora[source.id] ?? null;
    const result = await refreshSource(source, { mode: corpus ? "reviewed" : "snapshot", load: async () => {
      if (corpus) {
        const reviewed = normalizeDistressRows(corpus.rows, source, corpus.observedAt);
        if (reviewed.errors.length) throw new Error(reviewed.errors[0]);
        const enriched = await matchDistressRecords(reviewed.records);
        return { records: enriched.records, warnings: [...enriched.warnings, corpus.warning] };
      }
      const text = await readFile(join(process.cwd(), "data/land-intelligence/distress", `${source.id}.json`), "utf8");
      if (text.length > 2 * 1024 * 1024) throw new Error("Snapshot exceeds the review limit.");
      const doc = JSON.parse(text) as { observedAt?: string; rows?: ImportRow[] };
      if (!Array.isArray(doc.rows) || doc.rows.length > DISTRESS_LIMIT || !doc.observedAt) throw new Error("Invalid snapshot contract.");
      const result = normalizeDistressRows(doc.rows, source, doc.observedAt);
      // Atomic snapshot: invalid rows never silently produce partial active-opportunity counts.
      if (result.errors.length) throw new Error(result.errors[0]);
      if (records.length + result.records.length > DISTRESS_LIMIT) throw new Error("Combined snapshot exceeds the review limit.");
      return { records: result.records };
    } });
    records.push(...result.records); warnings.push(...result.warnings); health.push(result.health);
  }
  cache = { expires: Date.now() + 60000, records, warnings, health, key };
  return { records, warnings, health, sources, checkedAt: new Date().toISOString() };
}
