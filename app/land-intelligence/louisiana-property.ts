// Louisiana property history for one assessment, queried live and bounded (Phase L2):
// - East Baton Rouge Parish tax roll (data.brla.gov myfc-nh6n, Public Domain, 4.0 M rows across years): value history
//   and recorded transfers (date, instrument type and number). Taxpayer names and addresses are never requested.
// - Tangipahoa assessment layer (TanGIS TaxParcelAssessment_A): sale price, verified flag, instrument, tax-sale flag.
//   Rights pending (louisiana-sources.ts), so it is read only in local preview.
// Invalid years, placeholder prices and impossible values are dropped, never repaired.
import { LA_SOURCES, laSourceUsable, laSourcePreview } from "./louisiana-sources";
import { asGeometry, parcelWkt, pointToParcelMeters, type ParcelGeometry } from "./parcel-inspection";

type Row = Record<string, unknown>;
const t = (v: unknown) => v == null ? "" : String(v).replace(/\s+/g, " ").trim();
const num = (v: unknown) => { if (v == null || v === "") return null; const n = Number(String(v).replace(/[$,]/g, "")); return Number.isFinite(n) ? n : null; };
const isoDay = (v: unknown) => { const n = num(v); if (n != null && n > 1e11) { const d = new Date(n); return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : ""; } const s = t(v); return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : ""; };

export type LaValueYear = { year: number; status: string; fairMarket: number | null; assessed: number | null; homestead: number | null; taxable: number | null; use: string; units: number | null; vacant: boolean | null; taxFreeze: boolean; abatement: boolean; rows: number };
export type LaTransfer = { date: string; instrument: string; reference: string; price: number | null; verified: boolean | null; note?: string };
export type LaPropertyHistory = { source: string; sourceUrl: string; attribution: string; preview: boolean; values: LaValueYear[]; transfers: LaTransfer[]; taxSale?: { flagged: boolean; date: string } ; dropped: number; note: string };

/** EBR tax-roll rows → one value row per tax year and distinct transfers. Duplicate rows for a year are merged. */
export function ebrHistory(rows: Row[], thisYear = new Date().getFullYear()): { values: LaValueYear[]; transfers: LaTransfer[]; dropped: number } {
  let dropped = 0;
  const years = new Map<number, LaValueYear>();
  const transfers = new Map<string, LaTransfer>();
  for (const r of rows) {
    const year = num(r.tax_year);
    if (year == null || !Number.isInteger(year) || year < 1990 || year > thisYear + 1) { dropped++; continue; }
    const fair = num(r.fair_market_val), total = num(r.total_value);
    if ((fair != null && fair < 0) || (total != null && total < 0)) { dropped++; continue; }
    const prior = years.get(year);
    const row: LaValueYear = { year, status: t(r.assessment_status), fairMarket: fair, assessed: total, homestead: num(r.homestead_exemption), taxable: num(r.taxpayer_val), use: t(r.structure_use), units: num(r.units), vacant: /^y/i.test(t(r.vacant_lot_yn)) ? true : /^n/i.test(t(r.vacant_lot_yn)) ? false : null, taxFreeze: /^y/i.test(t(r.tax_freeze)), abatement: !!t(r.restora_tax_abatements) && !/^n/i.test(t(r.restora_tax_abatements)), rows: 1 };
    // The roll has one row per component (improvement, lot, …): the year's total is their sum. Checked 2026-11-29: the sum
    // of every 2025 row equalled the parcel layer's SUM_ASSESSED_VALUE for 13 of 13 sampled assessments.
    if (prior) {
      prior.rows++;
      const add = (a: number | null, b: number | null) => a == null && b == null ? null : (a ?? 0) + (b ?? 0);
      prior.fairMarket = add(prior.fairMarket, row.fairMarket); prior.assessed = add(prior.assessed, row.assessed);
      prior.homestead = add(prior.homestead, row.homestead); prior.taxable = add(prior.taxable, row.taxable);
      prior.taxFreeze ||= row.taxFreeze; prior.abatement ||= row.abatement;
      if (row.use && !prior.use.includes(row.use)) prior.use = [prior.use, row.use].filter(Boolean).join(", ");
    } else years.set(year, row);
    const date = isoDay(r.transfer_date);
    if (date && Number(date.slice(0, 4)) >= 1900 && Number(date.slice(0, 4)) <= thisYear) {
      // One transfer per date and instrument number: the roll repeats it on every component row, sometimes without the
      // instrument type. Keep the entry that names the type.
      const key = `${date}|${t(r.conv_instrument_no) || t(r.instrument_type)}`;
      const prior = transfers.get(key);
      if (!prior) transfers.set(key, { date, instrument: t(r.instrument_type), reference: t(r.conv_instrument_no) ? `Instrument ${t(r.conv_instrument_no)}` : "", price: null, verified: null });
      else if (!prior.instrument && t(r.instrument_type)) prior.instrument = t(r.instrument_type);
    }
  }
  return { values: Array.from(years.values()).sort((a, b) => b.year - a.year), transfers: Array.from(transfers.values()).sort((a, b) => b.date.localeCompare(a.date)), dropped };
}

/** A recorded price that is a placeholder, not a sale: 99,999,900-style fills, all-nines, or implausibly large. */
export function placeholderPrice(price: number | null) {
  if (price == null) return false;
  const digits = String(Math.round(price));
  return price >= 50_000_000 || /^9{5,}0*$/.test(digits) || /^(\d)\1{5,}$/.test(digits);
}

/** Tangipahoa assessment rows → transfers with the parish's verified flag, and the tax-sale flag. */
export function tangipahoaHistory(rows: Row[], thisYear = new Date().getFullYear()) {
  let dropped = 0;
  const transfers: LaTransfer[] = [];
  let taxSale: { flagged: boolean; date: string } | undefined;
  for (const r of rows) {
    const taxYear = num(r.tax_year);
    if (taxYear != null && (taxYear > thisYear + 1 || taxYear < 1990)) dropped++;
    const date = isoDay(r.transfer_date);
    let price = num(r.purchase_price);
    let note: string | undefined;
    if (placeholderPrice(price)) { dropped++; price = null; note = "the recorded price is a placeholder, so it is not shown"; }
    if (price != null && price <= 0) price = null;
    const reference = [t(r.instru_no) && `Instrument ${t(r.instru_no)}`, t(r.conv_book) && t(r.conv_folio) ? `Book ${t(r.conv_book)} / folio ${t(r.conv_folio)}` : ""].filter(Boolean).join(" · ");
    // Several assessment rows can repeat one transfer: list it once.
    if (date && Number(date.slice(0, 4)) <= thisYear && !transfers.some((x) => x.date === date && x.reference === reference && x.price === price))
      transfers.push({ date, instrument: t(r.instr_type), reference, price, verified: /^y/i.test(t(r.Verified)) ? true : /^n/i.test(t(r.Verified)) ? false : null, ...(note ? { note } : {}) });
    const flagged = /^y/i.test(t(r.tax_sale));
    if (flagged || r.taxsale_date) taxSale = { flagged, date: isoDay(r.taxsale_date) };
  }
  return { transfers, taxSale, dropped };
}

async function getJson(url: string, init: RequestInit = {}) {
  const response = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

/** EBR tax-roll history for one assessment number (format "023-0087-7"). Null when the number is malformed or the portal fails. */
export async function ebrTaxHistory(assessment: string): Promise<LaPropertyHistory | null> {
  if (!/^\d{3}-\d{4}-\d$/.test(assessment) || !laSourceUsable("ebr-open-data")) return null;
  const select = "tax_year,assessment_status,fair_market_val,total_value,homestead_exemption,taxpayer_val,transfer_date,instrument_type,conv_instrument_no,structure_use,units,vacant_lot_yn,tax_freeze,restora_tax_abatements";
  try {
    const rows = await getJson(`https://data.brla.gov/resource/myfc-nh6n.json?${new URLSearchParams({ $where: `assessment_no='${assessment}'`, $select: select, $order: "tax_year DESC", $limit: "120" })}`) as Row[];
    const history = ebrHistory(rows);
    return { source: "East Baton Rouge Parish Assessor, tax roll (data.brla.gov)", sourceUrl: "https://data.brla.gov/d/myfc-nh6n", attribution: LA_SOURCES["ebr-open-data"].attribution, preview: false, ...history,
      note: rows.length
        ? "Yearly roll values as published by the Assessor, summed across the roll's components (improvements and lots). Transfers list the recorded instrument and date; the roll publishes no sale price. Values are the Assessor's, not appraisals."
        : `The tax roll has no rows under assessment ${assessment}; the account may be carried under another number. The Assessor's office has the record.` };
  } catch { return null; }
}

/** Tangipahoa assessment record (rights pending: local preview only). */
export async function tangipahoaAssessment(assessment: string): Promise<LaPropertyHistory | null> {
  if (!/^\d{1,9}$/.test(assessment) || !laSourceUsable("tangis-assessment")) return null;
  const url = "https://tangis.tangipahoa.org/server/rest/services/Cadastral/TaxParcelAssessment_A/MapServer/0/query";
  const body = new URLSearchParams({ where: `ASSESSMENT_NO=${Number(assessment)}`, outFields: "ASSESSMENT_NO,tax_year,occupancy,vacant_lot,transfer_date,purchase_price,Verified,conv_book,conv_folio,instru_no,instr_type,tax_sale,taxsale_date", returnGeometry: "false", f: "json" });
  try {
    const json = await getJson(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body }) as { features?: { attributes: Row }[] };
    const rows = (json.features ?? []).map((f) => f.attributes);
    const history = tangipahoaHistory(rows);
    return { source: "Tangipahoa Parish (TanGIS) Tax Parcels and Assessments", sourceUrl: url.replace(/\/query$/, ""), attribution: LA_SOURCES["tangis-assessment"].attribution, preview: laSourcePreview("tangis-assessment"), values: [], transfers: history.transfers, taxSale: history.taxSale, dropped: history.dropped,
      note: "Last recorded transfer with the parish's verified flag. Placeholder prices are removed. A tax-sale flag reflects the assessment record, not a current auction." };
  } catch { return null; }
}

/** Planning Commission address points inside an EBR parcel (data.brla.gov re5c-hrw9, Public Domain): addresses, the most common existing land use and zoning. */
export async function ebrPlanningPoints(geometry: ParcelGeometry) {
  if (!laSourceUsable("ebr-open-data")) return null;
  const rows = await getJson(`https://data.brla.gov/resource/re5c-hrw9.json?${new URLSearchParams({ $select: "full_address,existing_land_use,zoning_type", $where: `within_polygon(geo_location, '${parcelWkt(geometry)}')`, $limit: "30" })}`) as Row[];
  const most = (values: string[]) => { const counts = new Map<string, number>(); for (const v of values.filter(Boolean)) counts.set(v, (counts.get(v) ?? 0) + 1); return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? ""; };
  return { addresses: Array.from(new Set(rows.map((r) => t(r.full_address)).filter(Boolean))), landUse: most(rows.map((r) => t(r.existing_land_use))), zoning: most(rows.map((r) => t(r.zoning_type))) };
}

/** The nearest Planning Commission address point to a parcel (for orientation only), with distance and direction. */
export async function ebrNearestAddress(geometry: ParcelGeometry, centre: [number, number]) {
  if (!laSourceUsable("ebr-open-data")) return null;
  const rows = await getJson(`https://data.brla.gov/resource/re5c-hrw9.json?${new URLSearchParams({ $select: "full_address,geo_location", $where: `within_circle(geo_location, ${centre[1].toFixed(6)}, ${centre[0].toFixed(6)}, 120)`, $limit: "40" })}`) as Row[];
  const nearest = rows.flatMap((r) => { const g = asGeometry(r.geo_location); if (g?.type !== "Point" || !t(r.full_address)) return []; const at = g.coordinates as [number, number]; return [{ address: t(r.full_address), at, meters: pointToParcelMeters(at, geometry) }]; }).sort((a, b) => a.meters - b.meters)[0];
  if (!nearest) return null;
  const dx = (nearest.at[0] - centre[0]) * Math.cos(centre[1] * Math.PI / 180), dy = nearest.at[1] - centre[1];
  const direction = ["east", "northeast", "north", "northwest", "west", "southwest", "south", "southeast"][Math.round(((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360) / 45) % 8];
  return { address: nearest.address, meters: nearest.meters, direction };
}
