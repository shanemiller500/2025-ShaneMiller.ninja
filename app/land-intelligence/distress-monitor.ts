import { countyKey, DISTRESS_LIMIT, isoStamp, mountainDay, type DistressProjection, type DistressRecord, type DistressSource } from "./distress";
import { normalizeDistressRow } from "./distress-adapters";
import { canImportDistress, canServeDistress } from "./distress-sources";

export const DISTRESS_MONITOR_KEY = "land-intelligence:distress:monitor:v1";
export type DistressObservation = { record: DistressRecord; firstSeen: string };
export type DistressMonitor = { version: 1; watched: string[]; observations: DistressObservation[] };
export const emptyDistressMonitor = (): DistressMonitor => ({ version: 1, watched: [], observations: [] });
export const distressCaseKey = (r: DistressRecord) => JSON.stringify([r.sourceId, countyKey(r.county), r.caseId, r.kind, r.propertyId, !!r.caseWide]);
// Download times, geometry and valuation refreshes are not changes to a proceeding.
export function distressFingerprint(r: DistressRecord) {
  return JSON.stringify([distressCaseKey(r), r.effectiveAt, r.publishedOn, r.status, r.auctionDate, r.auctionTime,
    r.originalAuctionDate, r.responseDeadline, r.sourceUrl, r.auctionUrl || "", r.evidence, r.address, r.account,
    r.amount, r.amountType, r.originalLoanAmount ?? null, r.minimumBid ?? null, r.taxAmount ?? null, r.askingPrice ?? null, r.financialScope || "unknown"]);
}
function allowedRecord(r: DistressRecord, sources: DistressSource[], current: DistressRecord[]) {
  const s = sources.find((s) => s.id === r.sourceId);
  if (!canServeDistress(s) || !s?.storage) return false;
  // Read-only finite corpora cannot be extended by editing browser storage.
  return canImportDistress(s) || s.automated || current.some((v) => distressFingerprint(v) === distressFingerprint(r));
}
export function readDistressMonitor(text: string | null, sources: DistressSource[], current: DistressRecord[], now = new Date()): DistressMonitor {
  if (!text) return emptyDistressMonitor();
  if (text.length > 2 * 1024 * 1024) throw new Error("Monitoring storage exceeds its limit.");
  const doc = JSON.parse(text);
  if (doc.version !== 1 || !Array.isArray(doc.watched) || !Array.isArray(doc.observations) || doc.watched.length > DISTRESS_LIMIT || doc.observations.length > DISTRESS_LIMIT) throw new Error("Invalid monitoring storage.");
  const watched: string[] = Array.from(new Set<string>(doc.watched.filter((v: unknown) => typeof v === "string" && /^co:[A-Z0-9-]{1,50}:[A-Z0-9-]{1,50}$/.test(v))));
  const observations: DistressObservation[] = [];
  for (const entry of doc.observations) {
    if (!entry?.record || !isoStamp(entry.firstSeen) || Date.parse(entry.firstSeen) > now.getTime()) throw new Error("Invalid monitoring observation.");
    const s = sources.find((s) => s.id === entry.record.sourceId);
    if (!canServeDistress(s) || !s?.storage) continue;
    let r = normalizeDistressRow(entry.record, s, entry.record.observedAt);
    if (!canImportDistress(s) && !s.automated) {
      const trusted = current.find((v) => distressFingerprint(v) === distressFingerprint(r));
      if (!trusted) continue;
      r = trusted;
    }
    if (allowedRecord(r, sources, current)) observations.push({ record: r, firstSeen: entry.firstSeen });
  }
  return mergeDistressMonitor({ version: 1, watched, observations }, [], sources, current, now);
}
export function mergeDistressMonitor(previous: DistressMonitor, incoming: DistressRecord[], sources: DistressSource[], current = incoming, now = new Date()): DistressMonitor {
  const byProof = new Map<string, DistressObservation>();
  for (const entry of [...previous.observations, ...incoming.map((record) => ({ record, firstSeen: now.toISOString() }))]) {
    if (!allowedRecord(entry.record, sources, current)) continue;
    const key = distressFingerprint(entry.record), old = byProof.get(key);
    if (!old) byProof.set(key, entry);
    else {
      // Keep the newest explicitly dated verification, while retaining original discovery time.
      const r = Date.parse(old.record.currentVerifiedAt || "1970-01-01") >= Date.parse(entry.record.currentVerifiedAt || "1970-01-01") ? old.record : entry.record;
      byProof.set(key, { record: r, firstSeen: old.firstSeen < entry.firstSeen ? old.firstSeen : entry.firstSeen });
    }
  }
  if (byProof.size > DISTRESS_LIMIT) throw new Error("Monitoring history is full (1,000 observations). Clear history before adding more; existing history was preserved.");
  return { version: 1, watched: Array.from(new Set(previous.watched)), observations: Array.from(byProof.values()) };
}
export function serializeDistressMonitor(monitor: DistressMonitor) {
  // Parcel geometry/context stays in the existing service cache, not browser monitoring storage.
  const value = JSON.stringify({ ...monitor, observations: monitor.observations.map(({ record: { parcelInfo: _info, parcelMatchedAt: _at, parcelMatchSource: _source, matchEvidence: _proof, ...record }, firstSeen }) => ({ record, firstSeen })) });
  if (value.length > 2 * 1024 * 1024) throw new Error("Monitoring storage exceeds its limit; existing history was preserved.");
  return value;
}
export function toggleDistressWatch(monitor: DistressMonitor, propertyId: string): DistressMonitor {
  if (!/^co:[A-Z0-9-]{1,50}:[A-Z0-9-]{1,50}$/.test(propertyId)) throw new Error("A matched parcel reference is required to watch a property.");
  const watched = monitor.watched.includes(propertyId) ? monitor.watched.filter((v) => v !== propertyId) : [...monitor.watched, propertyId];
  if (watched.length > DISTRESS_LIMIT) throw new Error("The watchlist is full.");
  return { ...monitor, watched };
}
export function distressTrackingIndex(monitor: DistressMonitor) {
  return new Map(monitor.observations.map((v) => [distressFingerprint(v.record), v]));
}
export function distressTracking(row: DistressProjection, monitor: DistressMonitor, now = new Date(), index = distressTrackingIndex(monitor)) {
  const entries = row.history.map((v) => index.get(distressFingerprint(v))).filter((v): v is DistressObservation => !!v);
  const times = entries.map((v) => v.firstSeen).sort(), firstSeen = times[0] || "", updatedAt = times.some((v) => v > firstSeen) ? times[times.length - 1] : "";
  const recent = (stamp: string) => !!stamp && now.getTime() >= Date.parse(stamp) && now.getTime() - Date.parse(stamp) < 7 * 86400000;
  const dates = new Set(row.history.filter((v) => !!v.auctionDate).map((v) => `${v.auctionDate}|${v.auctionTime}`));
  const changedDate = dates.size > 1 || !!row.record.originalAuctionDate && !!row.record.auctionDate && row.record.originalAuctionDate !== row.record.auctionDate;
  return { watched: monitor.watched.includes(row.record.propertyId), firstSeen, updatedAt, newlySeen: recent(firstSeen), recentlyUpdated: recent(updatedAt), changedDate };
}
export function filterDistressTracking(rows: DistressProjection[], mode: string | undefined, monitor: DistressMonitor, now = new Date()) {
  if (!mode) return rows;
  const index = distressTrackingIndex(monitor);
  const today = mountainDay(now), firstDay = new Date(Date.parse(`${today}T12:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10);
  return rows.filter((row) => {
    if (mode === "published") return row.record.publishedOn >= firstDay && row.record.publishedOn <= today;
    if (mode === "confirmed") return row.state === "confirmed";
    if (mode === "proceeding") return row.state === "unverified" && ["proceeding", "foreclosure", "potential"].includes(row.record.kind) && ["notice", "awaiting_authorization", "unknown"].includes(row.record.status);
    const t = distressTracking(row, monitor, now, index); return mode === "watched" ? t.watched : mode === "new" ? t.newlySeen : mode === "updated" ? t.recentlyUpdated : mode === "changed_date" ? t.changedDate : false;
  });
}
export function distressLifecycle(row: DistressProjection, now = new Date()): string[] {
  const r = row.record;
  if (row.conflict) return ["Current status unverified; conflicting observations"];
  const stages: string[] = [];
  if (r.kind === "proceeding" || r.kind === "foreclosure") stages.push("Foreclosure proceeding published");
  const today = mountainDay(now), end = mountainDay(new Date(now.getTime() + 7 * 86400000));
  if (r.responseDeadline >= today && r.responseDeadline <= end) stages.push("Published court response deadline approaching; not an auction");
  const status: Partial<Record<DistressRecord["status"], string>> = { awaiting_authorization: "Awaiting sale authorization per explicit source evidence", scheduled: "Auction scheduled per dated publication", postponed: "Auction postponed per source", cancelled: "Auction cancelled per source", sold: r.kind === "tax_lien" ? "Tax lien sold per source; not property ownership" : "Sale reported by source", deeded: "Deed issued per source", redeemed: "Redeemed per source", resolved: "Resolved per source", withdrawn: "Withdrawn per source", stayed: "Proceeding stayed per source", rescinded: "Sale rescinded per source" };
  if (status[r.status]) stages.push(status[r.status]!);
  if (row.state === "unverified" || r.auctionDate && r.auctionDate < today && !["sold", "deeded"].includes(r.status) && row.state !== "resolved") stages.push("Current status unverified");
  // Awaiting sale authorization cannot be inferred from a filed motion or elapsed response deadline.
  return stages.length ? stages : ["Published notice; current status unverified"];
}
