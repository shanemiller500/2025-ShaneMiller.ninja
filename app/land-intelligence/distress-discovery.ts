import { DISTRESS_KINDS, auctionGroups, countyKey, distressFinancials, mountainDay, type DistressFilters, type DistressKind, type DistressProjection, type DistressSource } from "./distress";
import { canServeDistress } from "./distress-sources";

export function distressCountyCoverage(sources: DistressSource[], rows: DistressProjection[]) {
  const counties = ["Boulder", "Larimer", "Weld", "Jefferson", "Adams", "Broomfield", "Gilpin", "Grand"];
  for (const county of [...sources.map((s) => s.county), ...rows.map((r) => r.record.county)]) if (county !== "Colorado" && !counties.some((c) => countyKey(c) === countyKey(county))) counties.push(county);
  return counties.map((county) => {
    const connected = sources.filter((s) => canServeDistress(s) && countyKey(s.county) === countyKey(county));
    const records = rows.filter((r) => countyKey(r.record.county) === countyKey(county) && sources.some((s) => s.id === r.record.sourceId && canServeDistress(s)));
    return { county, records: records.length, referenced: new Set(records.map((r) => r.record.propertyId).filter(Boolean)).size,
      mapped: new Set(records.filter((r) => r.record.match === "exact_parcel" && r.record.location).map((r) => r.record.propertyId)).size,
      noParcelReference: records.filter((r) => !r.record.propertyId).length, confirmed: records.filter((r) => r.state === "confirmed").length,
      connected: connected.length, automated: connected.filter((s) => s.automated).length };
  });
}

export function distressCoverage(sources: DistressSource[], rows: DistressProjection[], filters?: DistressFilters) {
  const county = filters?.county.toLowerCase(), state = filters?.regionState;
  const eligible = sources.filter((s) => s.enabled && s.rights === "approved" && s.display && (!county || s.county.toLowerCase() === county || s.county === "Colorado") && (!state || state === "Colorado"));
  return Object.entries(DISTRESS_KINDS).map(([id, label]) => ({ id: id as DistressKind, label,
    count: rows.filter((r) => r.record.kind === id && (!county || r.record.county.toLowerCase() === county) && (!state || (r.record.parcelInfo?.state || "Colorado") === state)).length,
    connected: eligible.some((s) => s.kinds?.includes(id as DistressKind)) || rows.some((r) => r.record.kind === id && eligible.some((s) => s.id === r.record.sourceId)) }));
}

export function distressComparison(row: DistressProjection) {
  const r = row.record, financial = distressFinancials(r), valuation = r.parcelInfo;
  if (row.conflict || row.caseParcelCount !== 1 || !r.propertyId || r.financialScope !== "parcel" || row.history.some((v) => v.caseWide) || !["foreclosure", "tax_deed", "short_sale", "bank_owned", "government"].includes(r.kind) || !valuation?.value || valuation.value <= 0) return null;
  const published = financial.bid ?? financial.asking;
  if (published == null) return null;
  return { label: financial.bid != null ? "Published minimum bid" : "Published asking price", published, value: valuation.value,
    basis: valuation.valueBasis || "Reported parcel value", ratio: published / valuation.value, sourceUrl: valuation.sourceUrl, sourceDate: valuation.sourceDate };
}

export function distressEvidenceAge(row: DistressProjection, now: Date) {
  const age = now.getTime() - Date.parse(row.record.observedAt);
  return !Number.isFinite(age) || age < 0 || age > 7 * 86400000 ? "Older or undated evidence; recheck the original source." : "Dated publication evidence; current availability remains separate.";
}

export type DistressCalendarMode = "upcoming" | "postponed" | "cancelled" | "historical" | "all";
export type DistressCalendarEvent = { row: DistressProjection; date: string; dateBasis: string };
export function distressCalendar(rows: DistressProjection[], mode: DistressCalendarMode, now = new Date(), month = ""): DistressCalendarEvent[] {
  const today = mountainDay(now);
  const upcomingIds = mode === "upcoming" ? new Set(auctionGroups(rows, now).flatMap(([, events]) => events.map((e) => e.record.id))) : null;
  return rows.flatMap((row) => {
    const r = row.record;
    if (r.kind === "tax_delinquency") return [];
    const closed = ["cancelled", "resolved", "withdrawn", "redeemed", "rescinded"].includes(r.status);
    const past = row.state === "historical" || !!r.auctionDate && r.auctionDate < today;
    const fallback = row.history.find((v) => !!v.auctionDate)?.auctionDate || "";
    const date = r.auctionDate || (closed || r.status === "postponed" ? fallback : "");
    if (!date) return [];
    if (upcomingIds && !upcomingIds.has(r.id)) return [];
    if (mode === "postponed" && r.status !== "postponed") return [];
    if (mode === "cancelled" && !closed) return [];
    if (mode === "historical" && !past) return [];
    if (month && !date.startsWith(month)) return [];
    return [{ row, date, dateBasis: r.auctionDate ? r.status === "postponed" ? "Published revised date; confirmation required" : "Published auction date" : "Last published schedule; not a new sale date" }];
  }).sort((a, b) => a.date.localeCompare(b.date) || a.row.record.address.localeCompare(b.row.record.address));
}
export function shiftDistressMonth(month: string, offset: number) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return "";
  const d = new Date(`${month}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + offset);
  return d.toISOString().slice(0, 7);
}
