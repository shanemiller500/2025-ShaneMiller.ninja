import { DISTRESS_KINDS, DISTRESS_STATUSES, countyKey, distressPropertyId, httpsUrl, isoDay, isoStamp, type DistressRecord, type DistressSource } from "./distress";

export type ImportRow = Record<string, unknown>;
const header = (s: string) => s.trim().replace(/^\uFEFF/, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
const COMMON: Record<string, string[]> = {
  caseId: ["case_id", "case", "foreclosure_number", "certificate_number", "deed_number"],
  address: ["address", "street_address", "situs"], parcelId: ["parcel_id", "apn", "pin", "folio", "parcelno"],
  account: ["account", "account_number", "strap", "schedule"], publishedOn: ["published_on", "publication_date", "report_date"],
  status: ["status", "foreclosure_status"], effectiveAt: ["effective_at", "status_date"], auctionDate: ["auction_date", "current_scheduled_sale_date"],
};
// Native county column aliases are explicit; no AI field mapping or owner-name joins.
export const COUNTY_DISTRESS_ADAPTERS: Record<string, { aliases: Record<string, string[]> }> = {
  BOULDER: { aliases: { account: ["tax_account", "account_no"], caseId: ["public_trustee_number", "pt_number", "court_case"] } },
  LARIMER: { aliases: { account: ["schedule_account_number"], parcelId: ["parcel_number"], caseId: ["treasurers_deed_no"] } },
  WELD: { aliases: { caseId: ["foreclosure"], parcelId: ["parcel_number"] } },
  ADAMS: { aliases: { account: ["AccountId"], parcelId: ["parcelnb"] } },
  JEFFERSON: { aliases: { parcelId: ["property_identification_number"] } },
  BROOMFIELD: { aliases: { account: ["account_no"] } }, GILPIN: { aliases: { caseId: ["foreclosure"] } }, GRAND: { aliases: { account: ["schedule_number"] } },
};
const day = (value: unknown) => {
  const s = String(value ?? "").trim();
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  return isoDay(m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : s);
};
const stamp = (value: unknown) => isoStamp(value) || (day(value) ? `${day(value)}T00:00:00.000Z` : "");
const STATUS_ALIASES: Record<string, DistressRecord["status"]> = { continued: "postponed", "ned recorded": "notice", "new foreclosure": "notice", cured: "resolved", "deed issued": "deeded", "foreclosure in process": "notice", canceled: "cancelled", "rescinded sale": "rescinded" };
export function normalizeDistressRow(row: ImportRow, source: DistressSource, observedAt: string): DistressRecord {
  const fields = Object.fromEntries(Object.entries(row).map(([k, v]) => [header(k), v]));
  const county = String(fields.county ?? (source.county === "Colorado" ? "" : source.county)).trim().replace(/\s+county$/i, "");
  if (!county || county.length > 40 || !/^[a-z ]+$/i.test(county) || (source.county !== "Colorado" && countyKey(county) !== countyKey(source.county))) throw new Error("County is missing or does not match the selected source.");
  const aliases = COUNTY_DISTRESS_ADAPTERS[countyKey(county)]?.aliases ?? {};
  const get = (key: string) => {
    for (const name of [key, ...(aliases[key] ?? []), ...(COMMON[key] ?? [])]) { const v = fields[header(name)]; if (v != null && String(v).trim() !== "") return String(v).trim(); }
    return "";
  };
  const kind = get("kind") as DistressRecord["kind"];
  if (!Object.prototype.hasOwnProperty.call(DISTRESS_KINDS, kind)) throw new Error("Choose an explicit supported opportunity kind, including short_sale or bank_owned when evidenced.");
  const rawStatus = get("status").toLowerCase();
  const status = (STATUS_ALIASES[rawStatus] ?? rawStatus) as DistressRecord["status"];
  if (!DISTRESS_STATUSES.includes(status)) throw new Error("Unrecognized status; use an explicit lifecycle status.");
  const caseId = get("caseId"), publishedOn = day(get("publishedOn")), sourceUrl = httpsUrl(get("source_url")), evidence = get("evidence");
  const effectiveAt = stamp(get("effectiveAt")) || (publishedOn ? `${publishedOn}T00:00:00.000Z` : "");
  if (get("effectiveAt") && !stamp(get("effectiveAt"))) throw new Error("effective_at must be a valid ISO date or timestamp.");
  if (!caseId || caseId.length > 150 || !publishedOn || !effectiveAt || !sourceUrl || !evidence || evidence.length > 4000) throw new Error("A case/certificate ID, valid publication date, HTTPS source URL and supporting evidence are required.");
  if (!isoStamp(observedAt) || Date.parse(publishedOn) > Date.parse(observedAt) || Date.parse(effectiveAt) > Date.parse(observedAt)) throw new Error("Publication/effective dates cannot be later than the observation.");
  const parcelId = get("parcelId").toUpperCase(), account = get("account"), address = get("address");
  if (parcelId && !/^[A-Z0-9-]{1,50}$/.test(parcelId)) throw new Error("Parcel IDs must remain text, including prefixes/leading zeros; invalid parcel ID.");
  if (address.length > 250 || account.length > 60) throw new Error("Address or account is too long.");
  const auctionDate = day(get("auctionDate")), responseDeadline = day(get("response_deadline")), originalAuctionDate = day(get("original_auction_date")) || auctionDate;
  for (const key of ["auctionDate", "response_deadline", "original_auction_date"]) if (get(key) && !day(get(key))) throw new Error(`${key} must be an ISO date or M/D/YYYY.`);
  if (status === "scheduled" && !auctionDate) throw new Error("A scheduled auction requires its published auction date, not a court response deadline.");
  if (kind === "tax_delinquency" && status === "scheduled") throw new Error("Delinquency is not an auction; use the published tax_lien or tax_deed event when supported.");
  const verification = get("verification") || "published_record";
  if (!["published_record", "current_verified"].includes(verification)) throw new Error("Invalid verification tier.");
  const currentVerifiedAt = isoStamp(get("current_verified_at"));
  if (verification === "current_verified" && (!currentVerifiedAt || Date.parse(currentVerifiedAt) > Date.parse(observedAt))) throw new Error("Current verification requires an explicit source-check timestamp, no later than observation.");
  const rawAmount = get("amount"), amount = rawAmount ? Number(rawAmount.replace(/[$,]/g, "")) : null;
  if (amount != null && (!Number.isFinite(amount) || amount < 0)) throw new Error("Amount must be nonnegative or blank.");
  const amountType = get("amount_type") || "unknown";
  if (!["tax", "minimum_bid", "unknown"].includes(amountType)) throw new Error("Amount type must be tax, minimum_bid or unknown.");
  // Revalidate canonical browser records through the same bounds checks as file rows.
  const savedPoint = Array.isArray(row.location) && row.location.length === 2 ? row.location : null;
  const lng = get("longitude") || (savedPoint ? String(savedPoint[0]) : ""), lat = get("latitude") || (savedPoint ? String(savedPoint[1]) : "");
  if (!!lng !== !!lat || lng && (!Number.isFinite(Number(lng)) || !Number.isFinite(Number(lat)) || Number(lng) < -109.1 || Number(lng) > -102 || Number(lat) < 36.9 || Number(lat) > 41.1)) throw new Error("Location must be a complete Colorado longitude/latitude pair or blank.");
  const auctionTime = get("auction_time");
  const auctionUrl = httpsUrl(get("auction_url"));
  if (get("auction_url") && !auctionUrl) throw new Error("auction_url must be HTTPS or blank.");
  if (auctionTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(auctionTime)) throw new Error("Auction time must be 24-hour HH:mm (America/Denver) or blank.");
  const scope = get("case_wide").toLowerCase();
  if (scope && !["true", "false"].includes(scope)) throw new Error("case_wide must be explicitly true or false.");
  const originalLoan = get("original_loan_amount"), originalLoanAmount = originalLoan ? Number(originalLoan.replace(/[$,]/g, "")) : null;
  if (originalLoanAmount != null && (!Number.isFinite(originalLoanAmount) || originalLoanAmount < 0)) throw new Error("Original loan amount must be nonnegative or blank.");
  const caseWide = scope === "true";
  if (caseWide && !["cancelled", "resolved", "redeemed", "withdrawn"].includes(status)) throw new Error("case_wide is reserved for explicit whole-case closure evidence.");
  const noticeMatch = get("notice_match") || "unmatched";
  if (!["published_apn", "account_legal", "reviewed_legal", "reviewed_address", "unmatched"].includes(noticeMatch)) throw new Error("Invalid notice-to-parcel match basis.");
  const price = (key: string) => { const raw = get(key); const v = raw ? Number(raw.replace(/[$,]/g, "")) : null; if (v != null && (!Number.isFinite(v) || v < 0)) throw new Error(`${key} must be nonnegative or blank.`); return v; };
  const minimumBid = price("minimum_bid"), taxAmount = price("tax_amount"), askingPrice = price("asking_price"), financialScope = get("financial_scope") || "unknown";
  if (!["parcel", "case", "unknown"].includes(financialScope)) throw new Error("financial_scope must be parcel, case or unknown.");
  if (amount != null && (amountType === "minimum_bid" && minimumBid != null && amount !== minimumBid || amountType === "tax" && taxAmount != null && amount !== taxAmount)) throw new Error("Conflicting published amounts for the same financial category.");
  const id = [source.id, countyKey(county), caseId, kind, effectiveAt, observedAt, status, auctionDate, auctionTime, parcelId, String(caseWide), String(minimumBid), String(taxAmount), String(askingPrice), String(amount), amountType, financialScope].map(encodeURIComponent).join("|");
  return { id, sourceId: source.id, county, caseId, kind, status, address, parcelId, account, propertyId: distressPropertyId(county, parcelId), match: "unmatched", noticeMatch: noticeMatch as DistressRecord["noticeMatch"], publishedOn, effectiveAt, observedAt, sourceUrl, evidence, auctionDate, auctionTime, auctionUrl, originalAuctionDate, responseDeadline, verification: verification as DistressRecord["verification"], currentVerifiedAt, amount, amountType: amountType as DistressRecord["amountType"], originalLoanAmount, minimumBid, taxAmount, askingPrice, financialScope: financialScope as DistressRecord["financialScope"], caseWide, location: lng ? [Number(lng), Number(lat)] : null, locationPrecision: "approximate" };
}
export function normalizeDistressRows(rows: ImportRow[], source: DistressSource, observedAt: string) {
  const records: DistressRecord[] = [], errors: string[] = [];
  rows.forEach((row, i) => { try { records.push(normalizeDistressRow(row, source, observedAt)); } catch (e) { errors.push(`Row ${i + 2}: ${e instanceof Error ? e.message : "Invalid record"}`); } });
  return { records, errors };
}
export const DISTRESS_CSV_HEADER = "case_id,county,kind,status,address,parcel_id,account,published_on,effective_at,source_url,evidence,auction_date,auction_time,response_deadline,verification,current_verified_at,amount,amount_type,longitude,latitude,case_wide,original_loan_amount,minimum_bid,tax_amount,asking_price,financial_scope,auction_url";
