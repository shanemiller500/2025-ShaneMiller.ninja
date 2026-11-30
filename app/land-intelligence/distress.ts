// Client-safe event model. Source permission, current status and parcel identity are independent.
export const DISTRESS_KINDS = {
  foreclosure: "Foreclosure notice", proceeding: "Pre-sale proceeding", tax_delinquency: "Delinquent property tax", tax_lien: "Tax lien",
  tax_deed: "Tax deed auction", short_sale: "Short sale", bank_owned: "Bank-owned property", government: "Government-owned property", potential: "Potential upcoming opportunity",
} as const;
export type DistressKind = keyof typeof DISTRESS_KINDS;
export const DISTRESS_COLORS: Record<DistressKind, string> = { foreclosure: "#fb7185", proceeding: "#fbbf24", tax_delinquency: "#fb923c", tax_lien: "#c084fc", tax_deed: "#a78bfa", short_sale: "#60a5fa", bank_owned: "#f472b6", government: "#2dd4bf", potential: "#94a3b8" };
export const DISTRESS_SYMBOLS: Record<DistressKind, string> = { foreclosure: "FN", proceeding: "PR", tax_delinquency: "TX", tax_lien: "LI", tax_deed: "TD", short_sale: "SS", bank_owned: "BK", government: "GV", potential: "?" };
export const DISTRESS_STATUSES = ["notice", "awaiting_authorization", "scheduled", "postponed", "stayed", "sold", "deeded", "cancelled", "resolved", "redeemed", "withdrawn", "rescinded", "unknown"] as const;
export type DistressStatus = typeof DISTRESS_STATUSES[number];
export type DistressRecord = {
  id: string; sourceId: string; county: string; caseId: string; kind: DistressKind; status: DistressStatus;
  address: string; parcelId: string; account: string; propertyId: string;
  match: "exact_parcel" | "account_crosswalk" | "reviewed_address" | "unmatched";
  publishedOn: string; effectiveAt: string; observedAt: string; sourceUrl: string; evidence: string;
  auctionDate: string; auctionTime: string; originalAuctionDate: string;
  auctionUrl?: string;
  // A court response deadline is deliberately never an auctionDate.
  responseDeadline: string; verification: "published_record" | "current_verified";
  currentVerifiedAt: string; amount: number | null; amountType: "tax" | "minimum_bid" | "unknown";
  originalLoanAmount?: number | null;
  askingPrice?: number | null; minimumBid?: number | null; taxAmount?: number | null;
  financialScope?: "parcel" | "case" | "unknown";
  parcelInfo?: { state: string; city: string; propertyType: string; acres: number | null; zoning: string; landUse: string;
    value: number | null; valueBasis: string; sourceDate: string; sourceUrl: string; checkedAt: string; geometry?: GeoJSON.Polygon | GeoJSON.MultiPolygon };
  caseWide?: boolean;
  parcelMatchedAt?: string; parcelMatchSource?: string; matchEvidence?: string;
  noticeMatch?: "published_apn" | "account_legal" | "reviewed_legal" | "reviewed_address" | "unmatched";
  location: [number, number] | null; locationPrecision: "parcel" | "approximate";
};
export type DistressState = "confirmed" | "historical" | "resolved" | "unverified";
export type DistressProjection = { record: DistressRecord; history: DistressRecord[]; conflict: boolean; state: DistressState; explanation: string; caseParcelCount?: number };
export type DistressSource = {
  id: string; county: string; label: string; url: string; flag: string;
  rights: "pending" | "approved"; rightsUrl: string; reviewedOn: string;
  display: boolean; storage: boolean; manual: boolean; automated: boolean;
  enabled: boolean; reason: string;
  localOnly?: boolean; rightsBasis?: string;
  kinds?: DistressKind[];
};
export type DistressBundle = { records: DistressRecord[]; sources: DistressSource[]; checkedAt: string; warnings: string[]; health?: import("./distress-refresh").DistressRefreshHealth[] };
export const DISTRESS_EMPTY: DistressBundle = { records: [], sources: [], checkedAt: "", warnings: [] };
export const DISTRESS_LIMIT = 1000;
export function httpsUrl(value: unknown): string {
  try { const u = new URL(String(value)); return u.protocol === "https:" && !u.username && !u.password ? u.href : ""; } catch { return ""; }
}
export function isoDay(value: unknown): string {
  const s = String(value ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s ? s : "";
}
export function isoStamp(value: unknown): string {
  const s = String(value ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(s) && !!isoDay(s.slice(0, 10)) && Number.isFinite(Date.parse(s)) ? new Date(s).toISOString() : "";
}
const mountainDayFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" });
export function mountainDay(now = new Date()): string { return mountainDayFormatter.format(now); }
export const countyKey = (county: string) => county.trim().replace(/\s+county$/i, "").replace(/\s+/g, " ").toUpperCase();
export function distressPropertyId(county: string, parcelId: string) {
  return parcelId ? `co:${countyKey(county).replace(/[^A-Z0-9]+/g, "-")}:${parcelId.trim().toUpperCase()}` : "";
}
const CLOSED = new Set<DistressStatus>(["cancelled", "resolved", "redeemed", "withdrawn"]);
const HISTORICAL = new Set<DistressStatus>(["sold", "deeded"]);
export function classifyDistress(r: DistressRecord, conflict = false, now = new Date()): Pick<DistressProjection, "state" | "explanation"> {
  if (conflict) return { state: "unverified", explanation: "Source observations conflict. Review the original records." };
  if (CLOSED.has(r.status)) return { state: "resolved", explanation: `Source reports ${r.status} as of ${r.effectiveAt.slice(0, 10)}. This applies to this case only.` };
  if (HISTORICAL.has(r.status)) return { state: "historical", explanation: `Source records ${r.status}; this is not an available offer.` };
  const today = mountainDay(now);
  const age = now.getTime() - Date.parse(r.currentVerifiedAt);
  const soon = !!r.auctionDate && r.auctionDate <= mountainDay(new Date(now.getTime() + 48 * 3600000));
  const fresh = r.verification === "current_verified" && age >= 0 && age <= (soon ? 2 : 24) * 3600000;
  // Date-only events stop being confirmed on sale day; no inferred time or auto-sold transition.
  if (r.status === "scheduled" && r.auctionDate > today && fresh && r.kind !== "potential" && r.kind !== "tax_delinquency")
    return { state: "confirmed", explanation: r.kind === "tax_lien" ? "Upcoming published tax-lien certificate auction; no property ownership is offered by a tax lien." : "Upcoming published auction with a recent source-status check; subject to change." };
  if (r.auctionDate && r.auctionDate < today) return { state: "historical", explanation: "The published auction date has passed. Outcome and current status are unverified." };
  return { state: "unverified", explanation: [r.status === "postponed" ? "Postponed per source; the revised date needs a fresh confirmation." : r.status === "stayed" ? "Proceeding stayed; excluded from available auctions." : r.status === "rescinded" ? "Sale rescinded; a new sale is not assumed." : "Published record; current availability is unverified.", r.responseDeadline ? `Court response deadline ${r.responseDeadline} is not an auction date.` : ""].filter(Boolean).join(" ") };
}
// Effective time controls revisions. Downloading an old report later cannot reactivate a closed case.
export function projectDistress(records: DistressRecord[], now = new Date()): DistressProjection[] {
  const cases = new Map<string, DistressRecord[]>();
  for (const r of records) {
    const key = `${r.sourceId}|${countyKey(r.county)}|${r.caseId}|${r.kind}`;
    const group = cases.get(key) ?? [];
    if (!group.some((v) => v.id === r.id)) group.push(r);
    cases.set(key, group);
  }
  return Array.from(cases.values()).flatMap((caseHistory) => {
    // A case can cover multiple parcels. An explicit case-wide resolution applies to every referenced parcel.
    const refs = Array.from(new Set(caseHistory.map((r) => r.propertyId).filter(Boolean)));
    if (refs.length && caseHistory.some((r) => !r.propertyId && !r.caseWide)) refs.push("");
    return (refs.length ? refs : [""]).map((ref): DistressProjection | null => {
    // A missing parcel is not evidence that an update applies to every parcel.
    const history = caseHistory.filter((r) => r.propertyId === ref || !!ref && r.caseWide && !r.propertyId && CLOSED.has(r.status)).slice();
    if (!history.length) return null;
    history.sort((a, b) => Date.parse(b.effectiveAt) - Date.parse(a.effectiveAt) || Date.parse(b.observedAt) - Date.parse(a.observedAt));
    const latest = history[0], identity = history.find((r) => r.propertyId === ref) ?? latest;
    const record = !latest.propertyId && ref ? { ...latest, id: `${latest.id}|${encodeURIComponent(ref)}`, propertyId: identity.propertyId, parcelId: identity.parcelId, account: identity.account, address: identity.address, location: identity.location, locationPrecision: identity.locationPrecision, match: identity.match,
      parcelInfo: identity.parcelInfo, parcelMatchedAt: identity.parcelMatchedAt, parcelMatchSource: identity.parcelMatchSource, noticeMatch: identity.noticeMatch, matchEvidence: identity.matchEvidence } : latest;
    const conflict = history.some((v) => v.effectiveAt === latest.effectiveAt && (v.status !== latest.status || v.auctionDate !== latest.auctionDate || v.auctionTime !== latest.auctionTime || v.financialScope !== latest.financialScope || JSON.stringify(distressFinancials(v)) !== JSON.stringify(distressFinancials(latest))));
    return { record, history, conflict, caseParcelCount: refs.filter(Boolean).length, ...classifyDistress(record, conflict, now) };
    }).filter((row): row is DistressProjection => row !== null);
  });
}
export type DistressFilters = { query: string; county: string; kind: string; state: string; from: string; to: string;
  regionState?: string; city?: string; propertyType?: string; status?: string; period?: string; monitoring?: string;
  valueMin?: string; valueMax?: string; bidMin?: string; bidMax?: string; taxMin?: string; taxMax?: string;
  inView?: boolean; bounds?: [number, number, number, number] };
export const EMPTY_DISTRESS_FILTERS: DistressFilters = { query: "", county: "", kind: "", state: "", from: "", to: "" };
export function distressFinancials(r: DistressRecord) {
  const usable = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
  return { bid: usable(r.minimumBid) ?? (r.amountType === "minimum_bid" ? usable(r.amount) : null),
    tax: usable(r.taxAmount) ?? (r.amountType === "tax" ? usable(r.amount) : null), asking: usable(r.askingPrice) };
}
export function distressFilterErrors(f: DistressFilters) {
  const errors: string[] = [];
  for (const [lo, hi, label] of [["valueMin", "valueMax", "Valuation"], ["bidMin", "bidMax", "Minimum bid"], ["taxMin", "taxMax", "Tax amount"]] as const) {
    if ([f[lo], f[hi]].some((v) => !!v && (!Number.isFinite(Number(v)) || Number(v) < 0))) errors.push(`${label} bounds must be nonnegative numbers.`);
    else if (f[lo] && f[hi] && Number(f[lo]) > Number(f[hi])) errors.push(`${label} maximum is less than its minimum.`);
  }
  if (f.from && !isoDay(f.from) || f.to && !isoDay(f.to)) errors.push("Use valid auction dates.");
  if (f.from && f.to && f.from > f.to) errors.push("The end date precedes the start date.");
  return errors;
}
export function filterDistress(rows: DistressProjection[], f: DistressFilters, now = new Date()) {
  if (distressFilterErrors(f).length) return [];
  const q = f.query.trim().toLowerCase();
  const today = mountainDay(now), days = ["7", "30", "60", "90"].includes(f.period || "") ? Number(f.period) : 0;
  const end = days ? new Date(Date.parse(`${today}T12:00:00Z`) + (days - 1) * 86400000).toISOString().slice(0, 10) : "";
  const within = (v: number | null | undefined, lo?: string, hi?: string) => !lo && !hi || v != null && Number.isFinite(v) && (!lo || v >= Number(lo)) && (!hi || v <= Number(hi));
  return rows.filter(({ record: r, state }) => {
    const finance = distressFinancials(r), b = f.bounds;
    return (!q || [r.address, r.caseId, r.parcelId, r.account, r.county].join(" ").toLowerCase().includes(q)) && (!f.county || countyKey(r.county) === countyKey(f.county)) && (!f.kind || r.kind === f.kind) && (!f.state || state === f.state)
      && (!f.regionState || (r.parcelInfo?.state || "Colorado").toLowerCase() === f.regionState.toLowerCase()) && (!f.city || (r.parcelInfo?.city || "").toLowerCase() === f.city.toLowerCase())
      && (!f.propertyType || (r.parcelInfo?.propertyType || "other") === f.propertyType) && (!f.status || r.status === f.status)
      && (!f.from || !!r.auctionDate && r.auctionDate >= f.from) && (!f.to || !!r.auctionDate && r.auctionDate <= f.to)
      && (f.period !== "historical" || state === "historical" || state === "resolved")
      && (!days || !!r.auctionDate && r.auctionDate >= today && r.auctionDate <= end && state !== "resolved" && state !== "historical" && !["stayed", "rescinded"].includes(r.status) && r.kind !== "tax_delinquency")
      && within(r.parcelInfo?.value, f.valueMin, f.valueMax) && within(finance.bid, f.bidMin, f.bidMax) && within(finance.tax, f.taxMin, f.taxMax)
      && (!f.inView || !!b && !!r.location && r.location[0] >= b[0] && r.location[0] <= b[2] && r.location[1] >= b[1] && r.location[1] <= b[3]);
  })
    .sort((a, b) => ({ confirmed: 0, unverified: 1, resolved: 2, historical: 3 }[a.state] - { confirmed: 0, unverified: 1, resolved: 2, historical: 3 }[b.state]) || (a.record.auctionDate || "9999").localeCompare(b.record.auctionDate || "9999") || a.record.address.localeCompare(b.record.address));
}
export function auctionGroups(rows: DistressProjection[], now = new Date()) {
  const groups = new Map<string, DistressProjection[]>();
  for (const row of rows) {
    const r = row.record;
    if (!r.auctionDate || r.kind === "tax_delinquency" || r.auctionDate < mountainDay(now) || CLOSED.has(r.status) || HISTORICAL.has(r.status) || ["stayed", "rescinded"].includes(r.status)) continue;
    groups.set(r.auctionDate, [...(groups.get(r.auctionDate) ?? []), row]);
  }
  return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
}
export function distressGeoJSON(rows: DistressProjection[], selectedPropertyId = ""): GeoJSON.FeatureCollection {
  const groups = new Map<string, DistressProjection[]>();
  for (const row of rows) if (row.record.location) { const key = row.record.propertyId || row.record.id; groups.set(key, [...(groups.get(key) || []), row]); }
  return { type: "FeatureCollection", features: Array.from(groups.values(), (group) => {
    const { record: r, state } = group[0], kinds = new Set(group.map((v) => v.record.kind));
    return { type: "Feature", geometry: { type: "Point", coordinates: r.location! }, properties: { eventId: r.id, propertyId: r.propertyId, kind: kinds.size > 1 ? "multiple" : r.kind, state,
      recordCount: group.length, markerLabel: group.length > 1 ? String(group.length) : DISTRESS_SYMBOLS[r.kind], address: r.address,
      selected: !!selectedPropertyId && r.propertyId === selectedPropertyId, approximate: group.some((v) => v.record.locationPrecision !== "parcel" || v.record.noticeMatch === "reviewed_address") } };
  }) };
}
export function distressBoundaries(rows: DistressProjection[], selectedPropertyId = ""): GeoJSON.FeatureCollection {
  const points = distressGeoJSON(rows, selectedPropertyId), records = new Map(rows.map((r) => [r.record.id, r.record]));
  return { type: "FeatureCollection", features: points.features.flatMap((point) => {
    const r = records.get(point.properties?.eventId), geometry = r?.match === "exact_parcel" ? r.parcelInfo?.geometry : null;
    return geometry ? [{ type: "Feature" as const, properties: point.properties, geometry }] : [];
  }) };
}
