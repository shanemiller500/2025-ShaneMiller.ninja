import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { canServeDistress, distressSources } from "./distress-sources";
import { normalizeDistressRows, type ImportRow } from "./distress-adapters";
import { DISTRESS_LIMIT, type DistressBundle, type DistressRecord } from "./distress";
import { BOULDER_FACTS_OBSERVED_AT, BOULDER_REVIEWED_FACTS } from "./distress-boulder-reviewed";
import { WELD_FACTS_OBSERVED_AT, WELD_REVIEWED_FACTS } from "./distress-weld-reviewed";
import { matchDistressRecords } from "./distress-enrichment";
import { createDistressRefresher, type DistressRefreshHealth } from "./distress-refresh";

const refreshSource = createDistressRefresher();
let cache: { expires: number; records: DistressRecord[]; warnings: string[]; health: DistressRefreshHealth[]; key: string } | null = null;
export async function loadDistressBundle(): Promise<DistressBundle> {
  const sources = distressSources(), key = JSON.stringify(sources);
  if (cache && cache.expires > Date.now() && cache.key === key) return { records: cache.records, warnings: cache.warnings, health: cache.health, sources, checkedAt: new Date().toISOString() };
  const records: DistressRecord[] = [], warnings: string[] = [], health: DistressRefreshHealth[] = [];
  // Only scoped reviewed facts or approved snapshots. Disabled feeds are never opened or fetched.
  for (const source of sources.filter((s) => canServeDistress(s) && s.storage)) {
    const corpus = source.id === "boulder-reviewed-facts" ? { rows: BOULDER_REVIEWED_FACTS, observedAt: BOULDER_FACTS_OBSERVED_AT } : source.id === "weld-reviewed-facts" ? { rows: WELD_REVIEWED_FACTS, observedAt: WELD_FACTS_OBSERVED_AT } : null;
    const result = await refreshSource(source, { mode: corpus ? "reviewed" : "snapshot", load: async () => {
      if (corpus) {
        const reviewed = normalizeDistressRows(corpus.rows, source, corpus.observedAt);
        if (reviewed.errors.length) throw new Error(reviewed.errors[0]);
        const enriched = await matchDistressRecords(reviewed.records);
        return { records: enriched.records, warnings: [...enriched.warnings, source.id === "boulder-reviewed-facts" ? "Limited reviewed corpus: 6 court proceedings and 2 historical events, not a complete Boulder feed. Refresh checks source settings and parcel matches; it does not verify current case status." : "Limited Weld corpus: 5 published court proceedings; 3 notice-supplied APNs and 2 independently reviewed legal-description crosswalks. No live auction/status feed. Records without exact geometry remain list-only; deadlines are not auctions."] };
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
