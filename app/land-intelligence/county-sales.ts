// Open-licensed county sales and transfers, queried live (nothing is downloaded or stored): Adams County Property Sales
// and Douglas County Property Sales Data, both CC BY 4.0 and edited daily (checked 2026-11-29, see
// docs/land-intelligence/COLORADO_REAL_ESTATE_DATA_AUDIT.md §3.1). Denver stays in colorado-live.ts.
// Neither county publishes a sale qualification code, so no row is treated as a qualified market sale. A priced
// warranty-type deed on a single parcel is labelled "rule-based": it looks like an arm's-length sale but is not verified.
// Server-side fetchers plus pure parsers (the parsers are unit tested).
import type { ParcelDetail, ParcelSale } from "./parcel-detail";

export type CountySalesId = "adams" | "douglas";
export const MIN_SALE_PRICE = 10000;

type Fields = { key: string; date: string; price: string; deed: string; reception: string; grantor: string; grantee: string };
export type CountySalesSource = {
  id: CountySalesId; county: string; url: string; source: string; sourceUrl: string; fields: Fields;
  /** The statewide parcel field that equals the county key (Adams parcel number, Douglas account number). */
  parcelKey: (detail: { parcelId: string; account: string }) => string;
  /** Only the warranty-type deeds the rule-based sale label and the map layer accept. */
  warrantyWhere: string; isWarranty: (deed: string) => boolean; deedLabel: (code: string) => string;
};

const text = (value: unknown) => value == null ? "" : String(value).trim();

const ADAMS_DEEDS: Record<string, string> = { WD: "Warranty deed", SWD: "Special warranty deed", QC: "Quitclaim deed", BS: "Bargain and sale deed", PRD: "Personal representative's deed", PTD: "Public trustee's deed" };

export const COUNTY_SALES: Record<CountySalesId, CountySalesSource> = {
  adams: {
    id: "adams", county: "Adams", url: "https://services3.arcgis.com/4PNQOtAivErR7nbT/arcgis/rest/services/Property_Sales/FeatureServer/0",
    source: "Adams County Assessor, Property Sales", sourceUrl: "https://www.arcgis.com/home/item.html?id=c518fafaabf8476fb83d5a7b7b1aa7be",
    fields: { key: "parcelnb", date: "saledt", price: "salep", deed: "deedtype", reception: "recptno", grantor: "grantor", grantee: "grantee" },
    parcelKey: ({ parcelId }) => /^\d{6,15}$/.test(parcelId) ? parcelId : "",
    warrantyWhere: "deedtype IN ('WD','SWD')", isWarranty: (deed) => deed === "WD" || deed === "SWD",
    deedLabel: (code) => ADAMS_DEEDS[code.toUpperCase()] ?? (code ? `Deed type ${code}` : "Deed type not reported"),
  },
  douglas: {
    id: "douglas", county: "Douglas", url: "https://services.arcgis.com/seTexOicoRXDvRsJ/arcgis/rest/services/OpenData/FeatureServer/7",
    source: "Douglas County, Property Sales Data", sourceUrl: "https://www.arcgis.com/home/item.html?id=bae83f42458a494db9eaea8391f6a060",
    fields: { key: "ACCOUNT_NO", date: "SALE_DATE", price: "SALE_PRICE", deed: "DEED_TYPE", reception: "RECORDING_NO", grantor: "GRANTOR", grantee: "GRANTEE" },
    parcelKey: ({ account }) => /^[A-Z]\d{5,9}$/.test(account) ? account : "",
    // Douglas writes deed types out ("Special Warranty Deed Joint"; "Joint" and "Common" describe the buyers' tenancy).
    warrantyWhere: "DEED_TYPE LIKE '%Warranty Deed%'", isWarranty: (deed) => /warranty deed/i.test(deed),
    deedLabel: (code) => code || "Deed type not reported",
  },
};

export const countySalesSource = (county: string) => Object.values(COUNTY_SALES).find((source) => source.county.toLowerCase() === county.trim().toLowerCase());

/** Epoch milliseconds (ArcGIS date) to YYYY-MM-DD; "" when missing or before 1850. */
export function arcgisDate(value: unknown) {
  const ms = Number(value);
  if (!Number.isFinite(ms) || value == null || value === "") return "";
  const iso = new Date(ms).toISOString().slice(0, 10);
  return iso < "1850-01-01" ? "" : iso;
}

/**
 * One county transfer as a parcel sale. `shared` = how many rows carry the same recording number (a multi-parcel deed
 * prices several parcels together). Future-dated rows (data-entry errors, e.g. Adams 2029) are flagged, never hidden.
 */
export function countySale(source: CountySalesSource, row: Record<string, unknown>, shared = 1, today = new Date().toISOString().slice(0, 10)): ParcelSale {
  const f = source.fields;
  const price = Number(row[f.price]), priced = Number.isFinite(price) && price >= MIN_SALE_PRICE;
  const code = text(row[f.deed]), deed = source.deedLabel(code), date = arcgisDate(row[f.date]);
  const parties = [text(row[f.grantor]), text(row[f.grantee])].some(Boolean) ? `${text(row[f.grantor]) || "seller not reported"} → ${text(row[f.grantee]) || "buyer not reported"}` : "";
  const future = !!date && date > today, multiParcel = shared > 1, rule = priced && !future && !multiParcel && source.isWarranty(code);
  const statusLabel = future ? `${deed}; the recorded date is in the future (a county data-entry error), so it is not used`
    : !priced ? `${deed}; ${Number.isFinite(price) && price > 0 ? "a nominal price" : "no price"} recorded, so it is treated as a non-market transfer`
    : multiParcel ? `${deed}; one price for ${shared} parcels recorded together, so it is not a price for this parcel alone`
    : rule ? `${deed} with a recorded price (rule-based: priced warranty deed on one parcel). ${source.county} County publishes no qualification code, so this is not verified as an arm's-length sale`
    : `${deed} with a recorded price; not a warranty deed, so its market character is unknown`;
  return {
    date, price: priced ? price : null, reference: text(row[f.reception]), origin: "county", deedType: deed, parties, multiParcel: multiParcel || undefined,
    status: priced && !future ? "unknown" : "non_market", statusLabel, comparable: false,
  };
}

async function arcgisQuery(url: string, params: Record<string, string>, signal?: AbortSignal) {
  const body = new URLSearchParams({ returnGeometry: "false", f: "json", ...params });
  const response = await fetch(`${url}/query`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, signal: signal ?? AbortSignal.timeout(8000), cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const json = await response.json();
  if (json.error || !Array.isArray(json.features)) throw new Error("Unexpected response");
  return json.features.map((feature: { attributes: Record<string, unknown> }) => feature.attributes) as Record<string, unknown>[];
}

const quoted = (value: string) => `'${value.replace(/'/g, "''")}'`;

/** Every transfer recorded for the parcel, newest first, with multi-parcel deeds detected by a second count query. */
export async function countySalesHistory(source: CountySalesSource, key: string, signal?: AbortSignal, today?: string): Promise<ParcelSale[]> {
  const f = source.fields;
  const rows = await arcgisQuery(source.url, { where: `${f.key}=${quoted(key)}`, outFields: Object.values(f).join(","), orderByFields: `${f.date} DESC`, resultRecordCount: "200" }, signal);
  const receptions = Array.from(new Set(rows.filter((row) => Number(row[f.price]) >= MIN_SALE_PRICE).map((row) => text(row[f.reception])).filter(Boolean))).slice(0, 100);
  const shared = new Map<string, number>();
  if (receptions.length) {
    // Only priced deeds matter here; a failed count query leaves every deed counted as single-parcel.
    const counts = await arcgisQuery(source.url, { where: `${f.reception} IN (${receptions.map(quoted).join(",")})`, groupByFieldsForStatistics: f.reception, outStatistics: JSON.stringify([{ statisticType: "count", onStatisticField: f.reception, outStatisticFieldName: "n" }]) }, signal).catch(() => []);
    for (const row of counts) shared.set(text(row[f.reception]), Number(row.n) || 1);
  }
  return rows.map((row) => countySale(source, row, shared.get(text(row[f.reception])) ?? 1, today));
}

// ---------------------------------------------------------------------------------------------------------------------
// The county sales record attached to a Colorado parcel detail.

export type CountySalesLive = {
  county: string; status: "ready" | "no_record" | "unavailable"; source: string; sourceUrl: string; checkedAt: string;
  sales?: number; earliest?: string; rightsId: "adams-sales" | "douglas-sales";
};

const sameSale = (a: ParcelSale, b: ParcelSale) => a.price === b.price && a.date.slice(0, 7) === b.date.slice(0, 7);

/** County transfers replace the statewide single last sale, which is kept only when no county row matches it. */
export function applyCountySales(detail: ParcelDetail, sales: ParcelSale[]) {
  detail.sales = [...sales, ...detail.sales.filter((sale) => !sales.some((item) => sameSale(item, sale)))];
}

export async function coloradoCountySales(detail: ParcelDetail, signal?: AbortSignal): Promise<CountySalesLive | undefined> {
  const source = countySalesSource(detail.parcel.county);
  if (!source) return undefined;
  const key = source.parcelKey({ parcelId: detail.parcel.id, account: text(detail.accountNumber).toUpperCase() });
  const base = { county: source.county, source: source.source, sourceUrl: source.sourceUrl, checkedAt: new Date().toISOString(), rightsId: `${source.id}-sales` as const };
  if (!key) return { ...base, status: "no_record" };
  try {
    const sales = await countySalesHistory(source, key, signal);
    applyCountySales(detail, sales);
    const dates = sales.map((sale) => sale.date).filter(Boolean).sort();
    return { ...base, status: sales.length ? "ready" : "no_record", sales: sales.length, earliest: dates[0] };
  } catch { return { ...base, status: "unavailable" }; }
}

// ---------------------------------------------------------------------------------------------------------------------
// Recent sales for the map layer: the county's priced warranty deeds in the last 12 months, keyed by the parcel key,
// fetched page by page and kept for 6 hours (each county records about 1,000 a month).

export type CountyRecent = { key: string; date: string; price: number; deed: string; reception: string };

/** Drops unpriced, future-dated, out-of-window and multi-parcel rows (a recording number shared by several parcels). */
export function countyRecentRows(source: CountySalesSource, rows: Record<string, unknown>[], since: string, today = new Date().toISOString().slice(0, 10)): CountyRecent[] {
  const f = source.fields, receptions = new Map<string, number>();
  for (const row of rows) { const reception = text(row[f.reception]); if (reception) receptions.set(reception, (receptions.get(reception) ?? 0) + 1); }
  return rows.flatMap((row) => {
    const date = arcgisDate(row[f.date]), price = Number(row[f.price]), reception = text(row[f.reception]), code = text(row[f.deed]);
    if (!date || date < since || date > today || !(price >= MIN_SALE_PRICE) || !source.isWarranty(code) || (reception && (receptions.get(reception) ?? 0) > 1)) return [];
    return [{ key: text(row[f.key]), date, price, deed: source.deedLabel(code), reception }];
  });
}

const recentCache = new Map<CountySalesId, { expires: number; sales: Map<string, CountyRecent[]> | null; pending: Promise<Map<string, CountyRecent[]>> | null }>();

export async function countyRecentSales(id: CountySalesId, since: string): Promise<Map<string, CountyRecent[]>> {
  const entry = recentCache.get(id) ?? { expires: 0, sales: null, pending: null };
  recentCache.set(id, entry);
  if (entry.sales && entry.expires > Date.now()) return entry.sales;
  const source = COUNTY_SALES[id], f = source.fields;
  entry.pending ??= (async () => {
    const where = `${f.date}>=DATE '${since}' AND ${f.price}>=${MIN_SALE_PRICE} AND ${source.warrantyWhere}`;
    const rows: Record<string, unknown>[] = [];
    for (let offset = 0; offset < 40000; offset += 2000) {
      const page = await arcgisQuery(source.url, { where, outFields: [f.key, f.date, f.price, f.deed, f.reception].join(","), orderByFields: "OBJECTID", resultOffset: String(offset), resultRecordCount: "2000" }, AbortSignal.timeout(15000));
      rows.push(...page);
      if (page.length < 2000) break;
    }
    const byKey = new Map<string, CountyRecent[]>();
    for (const sale of countyRecentRows(source, rows, since)) byKey.set(sale.key, [...(byKey.get(sale.key) ?? []), sale]);
    entry.sales = byKey;
    entry.expires = Date.now() + 6 * 60 * 60 * 1000;
    return byKey;
  })().finally(() => { entry.pending = null; });
  return entry.pending;
}
