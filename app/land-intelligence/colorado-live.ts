// Colorado records queried live per parcel, so nothing is downloaded or stored: Denver sales and transfers, Adams County
// assessor values, Colorado business-entity filings and ECMC oil and gas wells. Licenses are in inspection-sections.ts.
// Server-side fetchers plus pure parsers (the parsers are unit tested).
import type { ParcelDetail, ParcelSale } from "./parcel-detail";
import { esriParcelGeometry, parcelBounds, pointToParcelMeters, type ParcelGeometry } from "./parcel-inspection";

export const DENVER_SALES = "https://services1.arcgis.com/zdB7qR0BtYrg0Xpl/arcgis/rest/services/ODC_real_property_sales_and_transfers/FeatureServer/51";
export const ADAMS_VALUES = "https://services3.arcgis.com/4PNQOtAivErR7nbT/ArcGIS/rest/services/Property_Values/FeatureServer/0";
export const CO_ENTITIES = "https://data.colorado.gov/resource/4ykn-tg5h.json";
export const CO_ADDRESSES = "https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Addresses/FeatureServer/0";

/** ECMC well status codes (Facil_Stat), labeled as in ECMC's map legend (checked 2026-11-02). */
export const WELL_STATUS: Record<string, string> = {
  AC: "Active well", AL: "Abandoned location", AP: "Active permit", DG: "Drilling", EP: "Expired permit", IJ: "Injecting",
  PA: "Plugged and abandoned", PR: "Producing", SI: "Shut-in", SO: "Suspended operations", TA: "Temporarily abandoned", WO: "Waiting on completion",
};
export const wellStatus = (code: unknown) => WELL_STATUS[String(code ?? "").trim().toUpperCase()] ?? (code ? `Status ${String(code).trim()}` : "Status not reported");

/** Denver INSTRUMENT codes with a clear meaning; any other code is shown as published. */
const DENVER_INSTRUMENTS: Record<string, string> = { WD: "Warranty deed", SW: "Special warranty deed", QC: "Quitclaim deed", BS: "Bargain and sale deed", TR: "Trustee's deed", PR: "Personal representative's deed", PT: "Public trustee's deed" };
export const denverInstrument = (code: unknown) => { const key = String(code ?? "").trim().toUpperCase(); return DENVER_INSTRUMENTS[key] ?? (key ? `Instrument ${key}` : "Instrument not reported"); };

const text = (value: unknown) => value == null ? "" : String(value).trim();
const amount = (value: unknown) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? n : null; };

async function arcgisRows(url: string, where: string, outFields: string, signal?: AbortSignal, extra: Record<string, string> = {}) {
  const params = new URLSearchParams({ where, outFields, returnGeometry: "false", f: "json", ...extra });
  const response = await fetch(`${url}/query?${params}`, { signal: signal ?? AbortSignal.timeout(8000), cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const json = await response.json();
  if (json.error || !Array.isArray(json.features)) throw new Error("Unexpected response");
  return json.features.map((feature: { attributes: Record<string, unknown> }) => feature.attributes) as Record<string, unknown>[];
}

// ---------------------------------------------------------------------------------------------------------------------
// Denver: Real Property Sales and Transfers (2010 to present). PARID is the statewide parcel_id without leading zeros.

/** SALE_YEAR + SALE_MONTHDAY (e.g. 2015 and 120 = 2015-01-20), else the reception date (YYYYMMDD). */
export function denverSaleDate(row: Record<string, unknown>) {
  const year = Number(row.SALE_YEAR), md = text(row.SALE_MONTHDAY).padStart(4, "0");
  const month = Number(md.slice(0, 2)), day = Number(md.slice(2));
  if (Number.isInteger(year) && year > 1850 && month >= 1 && month <= 12 && day >= 1 && day <= 31) return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const reception = text(row.RECEPTION_DATE);
  return /^\d{8}$/.test(reception) ? `${reception.slice(0, 4)}-${reception.slice(4, 6)}-${reception.slice(6)}` : "";
}

/** Denver publishes no sale qualification, so every transfer is of unknown market character; unpriced ones are labeled non-market. */
export function denverSale(row: Record<string, unknown>): ParcelSale {
  const price = amount(row.SALE_PRICE);
  const priced = price != null && price > 100;
  const deed = denverInstrument(row.INSTRUMENT);
  const parties = [text(row.GRANTOR), text(row.GRANTEE)].some(Boolean) ? `${text(row.GRANTOR) || "seller not reported"} → ${text(row.GRANTEE) || "buyer not reported"}` : "";
  return {
    date: denverSaleDate(row), price: priced ? price : null, reference: text(row.RECEPTION_NUM), origin: "county", deedType: deed, parties,
    status: priced ? "unknown" : "non_market",
    statusLabel: priced ? `${deed} with a recorded price; Denver does not publish whether the sale was qualified` : `${deed}; no consideration recorded`,
    comparable: false,
  };
}

export async function denverSales(parcelId: string, signal?: AbortSignal): Promise<ParcelSale[]> {
  if (!/^\d{1,13}$/.test(parcelId) || !Number(parcelId)) return [];
  const rows = await arcgisRows(DENVER_SALES, `PARID=${Number(parcelId)}`, "RECEPTION_NUM,INSTRUMENT,SALE_YEAR,SALE_MONTHDAY,RECEPTION_DATE,SALE_PRICE,GRANTOR,GRANTEE", signal, { orderByFields: "RECEPTION_DATE DESC", resultRecordCount: "200" });
  return rows.map(denverSale);
}

// ---------------------------------------------------------------------------------------------------------------------
// Adams County: assessor property values (updated weekly). PARCELNB matches the statewide parcel_id.

export type CountyAccountValue = {
  account: string; type: string; actualLand: number | null; actualImprovements: number | null; actualTotal: number | null;
  assessedLand: number | null; assessedImprovements: number | null; assessedTotal: number | null;
  /** County definition: the total mills applied to the assessed value to determine the taxes. */
  millLevy: number | null; school: string; fire: string; lotSize: number | null; lotUnit: string; changed: string;
  /** Published but not defined in the county's field guide, so shown and never used in a calculation. */
  alternateAssessed: number | null; alternateMillLevy: number | null;
};

export function adamsAccount(row: Record<string, unknown>): CountyAccountValue {
  const changed = Number(row.DATECHG);
  return {
    account: text(row.ACCOUNTNO), type: text(row.ACCTTYPE), actualLand: amount(row.ACTLANDVAL), actualImprovements: amount(row.ACTIMPSVAL), actualTotal: amount(row.ACTTOTALVAL),
    assessedLand: amount(row.ASDLANDVAL), assessedImprovements: amount(row.ASDIMPSVAL), assessedTotal: amount(row.ASDTOTALVAL),
    millLevy: amount(row.MILLLEVY), school: text(row.SCHOOLNAME), fire: text(row.FIRENAME), lotSize: amount(row.LOTSIZE), lotUnit: text(row.LOTMEASURE),
    changed: Number.isFinite(changed) && changed > 0 ? new Date(changed).toISOString().slice(0, 10) : "",
    alternateAssessed: amount(row.ALTASDTOTALVAL), alternateMillLevy: amount(row.ALTMILLLEVY),
  };
}

export async function adamsValues(parcelId: string, signal?: AbortSignal): Promise<CountyAccountValue[]> {
  if (!/^\d{6,15}$/.test(parcelId)) return [];
  const rows = await arcgisRows(ADAMS_VALUES, `PARCELNB='${parcelId}'`, "ACCOUNTNO,ACCTTYPE,DATECHG,ACTLANDVAL,ACTIMPSVAL,ACTTOTALVAL,ASDLANDVAL,ASDIMPSVAL,ASDTOTALVAL,LOTSIZE,LOTMEASURE,FIRENAME,SCHOOLNAME,MILLLEVY,ALTASDTOTALVAL,ALTMILLLEVY", signal, { resultRecordCount: "50" });
  // The service repeats identical rows for some accounts (account R0038840: 4 copies, seen 2026-11-29); keep one per account.
  return Array.from(new Map(rows.map(adamsAccount).map((account) => [account.account, account])).values());
}

// ---------------------------------------------------------------------------------------------------------------------
// The live county record attached to a Colorado parcel detail.

export type CountyLive = {
  county: "Denver" | "Adams"; kind: "sales" | "values"; status: "ready" | "no_record" | "unavailable";
  source: string; sourceUrl: string; checkedAt: string; sales?: number; accounts?: CountyAccountValue[];
};

const sameSale = (a: ParcelSale, b: ParcelSale) => a.price === b.price && a.date.slice(0, 7) === b.date.slice(0, 7);

/** Denver transfers replace the statewide single last sale (kept only if Denver has no matching row); one Adams account fills the value fields. */
export function applyCountyLive(detail: ParcelDetail, live: { county: "Denver"; sales: ParcelSale[] } | { county: "Adams"; accounts: CountyAccountValue[] }) {
  if (live.county === "Denver") {
    detail.sales = [...live.sales, ...detail.sales.filter((sale) => !live.sales.some((item) => sameSale(item, sale)))];
    return;
  }
  const [only] = live.accounts.length === 1 ? live.accounts : [];
  if (!only) return;
  detail.assessedTotal = only.assessedTotal; detail.assessedLand = only.assessedLand; detail.assessedImprovements = only.assessedImprovements;
  if (only.actualTotal != null) detail.estimatedMarketValue = only.actualTotal;
  detail.valueLabels = { ...detail.valueLabels, total: "County assessed value", land: "Assessed land", improvements: "Assessed improvements", market: "County actual value" };
  detail.taxableValue = null;
  if (only.school) detail.schoolDistrict = only.school;
  detail.valueNote = "Values are the Adams County Assessor's current record (updated weekly). Actual value is the county's valuation, not a sale price; assessed value is the taxable portion.";
}

export async function coloradoCountyLive(detail: ParcelDetail, signal?: AbortSignal): Promise<CountyLive | undefined> {
  const county = detail.parcel.county.toLowerCase();
  const checkedAt = new Date().toISOString();
  if (county === "denver") {
    const base = { county: "Denver" as const, kind: "sales" as const, source: "City and County of Denver, Real Property Sales and Transfers", sourceUrl: "https://opendata-geospatialdenver.hub.arcgis.com/", checkedAt };
    try {
      const sales = await denverSales(detail.parcel.id, signal);
      applyCountyLive(detail, { county: "Denver", sales });
      return { ...base, status: sales.length ? "ready" : "no_record", sales: sales.length };
    } catch { return { ...base, status: "unavailable" }; }
  }
  if (county === "adams") {
    const base = { county: "Adams" as const, kind: "values" as const, source: "Adams County Assessor, Property Values", sourceUrl: "https://data-adcogov.opendata.arcgis.com/", checkedAt };
    try {
      const accounts = await adamsValues(detail.parcel.id, signal);
      applyCountyLive(detail, { county: "Adams", accounts });
      return { ...base, status: accounts.length ? "ready" : "no_record", accounts };
    } catch { return { ...base, status: "unavailable" }; }
  }
  return undefined;
}

// ---------------------------------------------------------------------------------------------------------------------
// Colorado Department of State business entities (public domain). Owner names match filings only on the same name.

export type EntityMatch = { id: string; name: string; status: string; type: string; jurisdiction: string; formed: string; principalCity: string; principalState: string; url: string };

const SUFFIX = /\b(L\.?\s?L\.?\s?L?\.?\s?P|L\.?\s?L\.?\s?C|L\.?\s?L\.?\s?P|L\.?\s?P|INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LTD|LIMITED|PLLC|PC|TRUST)\.?$/;
/** Upper-case, drop punctuation and trailing entity-type words ("The Standard at Boulder, LLC" → "THE STANDARD AT BOULDER"). */
export function entityCore(name: string) {
  let core = name.toUpperCase().replace(/&/g, " AND ").replace(/[^A-Z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  for (let i = 0; i < 3; i++) { const next = core.replace(SUFFIX, "").trim(); if (next === core) break; core = next; }
  return core;
}

export function entityMatches(owner: string, rows: Record<string, unknown>[]): EntityMatch[] {
  const target = entityCore(owner);
  if (target.length < 3) return [];
  return rows.filter((row) => entityCore(text(row.entityname)) === target)
    .map((row) => ({
      id: text(row.entityid), name: text(row.entityname), status: text(row.entitystatus), type: text(row.entitytype), jurisdiction: text(row.jurisdictonofformation),
      formed: text(row.entityformdate).slice(0, 10), principalCity: text(row.principalcity), principalState: text(row.principalstate),
      url: `https://www.coloradosos.gov/biz/BusinessEntityDetail.do?quitButtonDestination=BusinessEntityResults&nameTyp=ENT&masterFileId=${encodeURIComponent(text(row.entityid))}`,
    }))
    .sort((a, b) => Number(/good standing/i.test(b.status)) - Number(/good standing/i.test(a.status)))
    .slice(0, 3);
}

export async function coloradoEntities(owner: string, signal?: AbortSignal): Promise<EntityMatch[]> {
  const core = entityCore(owner);
  if (core.length < 3) return [];
  // Anchored on the first word (a leading wildcard scans the whole registry). "AND" is skipped because filings write "&".
  const pattern = core.split(" ").filter((word, index) => index === 0 || word !== "AND").join("%");
  const params = new URLSearchParams({ $where: `upper(entityname) like '${pattern}%'`, $limit: "25", $select: "entityid,entityname,entitystatus,entitytype,jurisdictonofformation,entityformdate,principalcity,principalstate" });
  const response = await fetch(`${CO_ENTITIES}?${params}`, { signal: signal ?? AbortSignal.timeout(8000), cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error("Unexpected response");
  return entityMatches(owner, rows);
}

// ---------------------------------------------------------------------------------------------------------------------
// Colorado Public Addresses (OIT, public): site addresses for parcels whose statewide record has none (El Paso and
// others). Address points inside the parcel polygon; several for apartments and multi-unit buildings.

export type AddressPoints = { status: "ready" | "no_record" | "unavailable"; addresses: string[]; total: number; modified: string; source: string; sourceUrl: string; checkedAt: string;
  /** With no point inside the parcel: the closest address point within 800 m (half a mile), for orientation only (never the site address). */
  nearest?: { address: string; meters: number; direction: string } };

const COMPASS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
/** Closest address point to an unaddressed parcel, with its distance from the boundary and compass direction from the parcel. */
export function nearestAddress(rows: Record<string, unknown>[], geometry: ParcelGeometry) {
  const [west, south, east, north] = parcelBounds(geometry), center: [number, number] = [(west + east) / 2, (south + north) / 2];
  const best = rows.flatMap((row) => {
    const lng = Number(row.Longitude), lat = Number(row.Latitude);
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || !text(row.AddrFull)) return [];
    return [{ row, meters: pointToParcelMeters([lng, lat], geometry), lng, lat }];
  }).sort((a, b) => a.meters - b.meters)[0];
  if (!best || !Number.isFinite(best.meters)) return undefined;
  const angle = Math.atan2((best.lng - center[0]) * Math.cos(center[1] * Math.PI / 180), best.lat - center[1]) * 180 / Math.PI;
  return { address: addressList([best.row]).addresses[0], meters: Math.round(best.meters), direction: COMPASS[Math.round(((angle + 360) % 360) / 45) % 8] };
}

/** Distinct full addresses, units after their building, with the newest point edit date. */
export function addressList(rows: Record<string, unknown>[], limit = 12) {
  const full = (row: Record<string, unknown>) => [text(row.AddrFull), [text(row.PlaceName), text(row.Zipcode)].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const distinct = Array.from(new Set(rows.map(full).filter(Boolean))).sort((a, b) => Number(/\bUNIT\b|#/i.test(a)) - Number(/\bUNIT\b|#/i.test(b)) || a.localeCompare(b, "en", { numeric: true }));
  const stamps = rows.map((row) => Number(row.MOD_DATE)).filter((n) => Number.isFinite(n) && n > 0);
  return { addresses: distinct.slice(0, limit), total: distinct.length, modified: stamps.length ? new Date(Math.max(...stamps)).toISOString().slice(0, 10) : "" };
}

export async function coloradoAddressPoints(geometry: ParcelGeometry, signal?: AbortSignal): Promise<AddressPoints> {
  const base = { source: "Colorado Public Addresses (Governor's Office of Information Technology)", sourceUrl: CO_ADDRESSES, checkedAt: new Date().toISOString() };
  try {
    const body = new URLSearchParams({ where: "1=1", geometry: JSON.stringify(esriParcelGeometry(geometry)), geometryType: "esriGeometryPolygon", inSR: "4326", spatialRel: "esriSpatialRelIntersects", outFields: "AddrFull,PlaceName,Zipcode,MOD_DATE", returnGeometry: "false", resultRecordCount: "500", f: "json" });
    const response = await fetch(`${CO_ADDRESSES}/query`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, signal: signal ?? AbortSignal.timeout(8000), cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const json = JSON.parse(await response.text());
    if (json.error || !Array.isArray(json.features)) throw new Error("Unexpected response");
    const list = addressList(json.features.map((feature: { attributes: Record<string, unknown> }) => feature.attributes));
    if (list.total) return { ...base, status: "ready", ...list };
    // Nothing inside (farmland, open space, unbuilt lots): find the closest address within 800 m for orientation (rural lots are large).
    const near = new URLSearchParams({ where: "1=1", geometry: JSON.stringify(esriParcelGeometry(geometry)), geometryType: "esriGeometryPolygon", inSR: "4326", spatialRel: "esriSpatialRelIntersects", distance: "800", units: "esriSRUnit_Meter", outFields: "AddrFull,PlaceName,Zipcode,Latitude,Longitude", returnGeometry: "false", resultRecordCount: "200", f: "json" });
    const nearby = await fetch(`${CO_ADDRESSES}/query`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: near, signal: signal ?? AbortSignal.timeout(8000), cache: "no-store" }).then((res) => res.ok ? res.json() : null).catch(() => null);
    const nearest = Array.isArray(nearby?.features) ? nearestAddress(nearby.features.map((feature: { attributes: Record<string, unknown> }) => feature.attributes), geometry) : undefined;
    return { ...base, status: "no_record", ...list, ...(nearest ? { nearest } : {}) };
  } catch { return { ...base, status: "unavailable", addresses: [], total: 0, modified: "" }; }
}

/** Fill an empty statewide site address from the first address point, keeping its origin visible. */
export function applyAddressPoints(detail: ParcelDetail, points: AddressPoints) {
  detail.addressPoints = points;
  if (!detail.parcel.address && points.addresses.length) {
    detail.parcel.address = points.addresses[0];
    detail.addressOrigin = `State address point inside the parcel${points.total > 1 ? ` (1 of ${points.total})` : ""}; the statewide parcel record has no site address`;
  }
}
