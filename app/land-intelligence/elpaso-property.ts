// El Paso County Assessor snapshot (elpaso-import.mjs) → the parcel record. RESTRICTED: the county reserves all rights,
// so this serves data only where LAND_ELPASO_DATA_APPROVED=true (set in .env.local for local development; production
// deployments do not set it, and next.config.js does not package the snapshot without it). Server-only.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import type { ParcelDetail, ParcelSale } from "./parcel-detail";

export type ElPasoSale = { date: string; price: number | null; comment: string; propertyType?: string; files?: string[] };
export type ElPasoRecord = {
  parcel: string; location: string; zip: string; plat: string; legal: string; schoolDistrict: string; zoning: string;
  marketValue: number | null; assessedNonSchool: number | null; assessedSchool: number | null; landCode: string; landUse: string; acres: number | null;
  improvements: number | null; improvementUse: string; localUse: string; yearBuilt: number | null; units: number | null; style: string;
  rooms: number | null; beds: number | null; baths: number | null; finishedSqft: number | null; basementSqft: number | null; finishedBasementSqft: number | null;
  buildingSqft: number | null; owners: string[]; lastSale: ElPasoSale | null; sales: ElPasoSale[];
};
export type ElPasoLookup = { status: "ready" | "not_loaded" | "not_found" | "rights_pending"; record: ElPasoRecord | null; sourceDate: string; sourceUrl: string; checkedAt: string };

export const elPasoApproved = () => process.env.LAND_ELPASO_DATA_APPROVED === "true";
const ROOT = () => join(process.cwd(), "data", "land-intelligence", "elpaso");
/** Same FNV-1a bucket as elpaso-import.mjs (256 buckets). */
export function bucketFor(parcel: string) { let hash = 2166136261; for (const char of parcel) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619); return ((hash >>> 0) % 256).toString(16).padStart(2, "0"); }
export const scheduleKey = (raw: string) => raw.replace(/\D/g, "").replace(/^0+/, "");

let manifestCache: { at: number; value: { snapshot: string; sourceDate: string; sourceUrl: string } | null } | null = null;
const bucketCache = new Map<string, Record<string, ElPasoRecord>>();

export async function loadElPasoProperty(parcelId: string): Promise<ElPasoLookup> {
  const base = { record: null, sourceDate: "", sourceUrl: "https://assessor.elpasoco.com/assessordata/", checkedAt: new Date().toISOString() };
  if (!elPasoApproved()) return { ...base, status: "rights_pending" };
  const key = scheduleKey(parcelId);
  if (!key || key.length > 10) return { ...base, status: "not_found" };
  if (!manifestCache || Date.now() - manifestCache.at > 60_000) {
    try {
      const manifest = JSON.parse(await readFile(join(ROOT(), "manifest.json"), "utf8"));
      manifestCache = { at: Date.now(), value: /^snapshot-[0-9T-Z-]+$/.test(manifest.snapshot) ? manifest : null };
    } catch { manifestCache = { at: Date.now(), value: null }; }
  }
  const manifest = manifestCache.value;
  if (!manifest) return { ...base, status: "not_loaded" };
  const cacheKey = `${manifest.snapshot}/${bucketFor(key)}`;
  try {
    let bucket = bucketCache.get(cacheKey);
    if (!bucket) {
      bucket = JSON.parse(gunzipSync(await readFile(join(ROOT(), manifest.snapshot, `${bucketFor(key)}.json.gz`))).toString("utf8")) as Record<string, ElPasoRecord>;
      if (bucketCache.size >= 24) bucketCache.delete(bucketCache.keys().next().value!);
      bucketCache.set(cacheKey, bucket);
    }
    const record = bucket[key] ?? null;
    return { ...base, sourceDate: manifest.sourceDate, sourceUrl: manifest.sourceUrl, status: record ? "ready" : "not_found", record };
  } catch { return { ...base, status: "not_loaded" }; }
}

const landCodeCache = new Map<string, Map<string, [string, string]>>();
/**
 * Land-use code and label for many parcels at once (map coloring). Restricted data: empty unless the local
 * LAND_ELPASO_DATA_APPROVED flag is set. Keeps only the two fields per parcel, so every bucket can stay cached.
 */
export async function elPasoLandCodes(parcelIds: string[]): Promise<Map<string, { landCode: string; landUse: string }>> {
  const out = new Map<string, { landCode: string; landUse: string }>();
  if (!elPasoApproved() || !parcelIds.length) return out;
  const probe = await loadElPasoProperty(parcelIds[0]);
  const manifest = manifestCache?.value;
  if (!manifest || probe.status === "not_loaded") return out;
  const byBucket = new Map<string, string[]>();
  for (const id of parcelIds) { const key = scheduleKey(id); if (key && key.length <= 10) byBucket.set(bucketFor(key), [...(byBucket.get(bucketFor(key)) ?? []), id]); }
  await Promise.all(Array.from(byBucket, async ([bucketId, ids]) => {
    const cacheKey = `${manifest.snapshot}/${bucketId}`;
    let codes = landCodeCache.get(cacheKey);
    if (!codes) {
      try {
        const bucket = JSON.parse(gunzipSync(await readFile(join(ROOT(), manifest.snapshot, `${bucketId}.json.gz`))).toString("utf8")) as Record<string, ElPasoRecord>;
        codes = new Map(Object.entries(bucket).map(([key, record]) => [key, [record.landCode ?? "", record.landUse ?? ""] as [string, string]]));
        landCodeCache.set(cacheKey, codes);
      } catch { return; }
    }
    for (const id of ids) { const hit = codes.get(scheduleKey(id)); if (hit && (hit[0] || hit[1])) out.set(id, { landCode: hit[0], landUse: hit[1] }); }
  }));
  return out;
}

/** The assessor's sale comment → the tool's sale status. Only "Arms-Length Sale" is treated as a market sale. */
export function elPasoSale(sale: ElPasoSale): ParcelSale {
  const comment = sale.comment.trim();
  const market = /^arms[- ]length sale$/i.test(comment);
  const multiple = /multiple properties/i.test(comment);
  return {
    date: sale.date, price: sale.price, reference: sale.propertyType ? `${sale.propertyType} sales file` : "Assessor parcel file", origin: "county",
    status: market ? "market" : comment ? "non_market" : "unknown", multiParcel: multiple,
    statusLabel: market ? "Assessor: arms-length sale" : comment ? `Assessor: ${comment}` : "The assessor did not state whether this sale was arms-length",
    comparable: market && !multiple && sale.price != null,
  };
}

export function applyElPaso(detail: ParcelDetail, lookup: ElPasoLookup) {
  const r = lookup.record;
  if (lookup.status !== "ready" || !r) return;
  const sales = r.sales.map(elPasoSale);
  // The parcel file's last sale often carries a date without a price; keep it unless a workbook sale has the same date.
  if (r.lastSale?.date && !sales.some((sale) => sale.date === r.lastSale!.date)) sales.push(elPasoSale({ ...r.lastSale, comment: r.lastSale.comment }));
  sales.sort((a, b) => b.date.localeCompare(a.date));
  detail.sales = sales;
  detail.owners = r.owners;
  detail.estimatedMarketValue = r.marketValue;
  detail.assessedTotal = r.assessedNonSchool ?? r.assessedSchool;
  detail.taxableValue = null;
  detail.valueLabels = { ...detail.valueLabels, market: "County actual (market) value", total: "Assessed value (non-school)" };
  detail.valueNote = `El Paso County Assessor parcel file of ${lookup.sourceDate}.${r.assessedSchool != null && r.assessedSchool !== r.assessedNonSchool ? ` School assessed value $${r.assessedSchool.toLocaleString("en-US")}.` : ""} Actual value is the assessor's valuation, not a sale price.`;
  detail.yearBuilt = r.yearBuilt;
  detail.livingAreaSqft = r.finishedSqft ?? r.buildingSqft;
  detail.buildingCount = r.improvements;
  detail.residentialUnits = r.units;
  detail.legalDescription = r.legal;
  detail.subdivision = r.plat ? `Plat ${r.plat}` : detail.subdivision;
  detail.schoolDistrict = r.schoolDistrict || detail.schoolDistrict;
  detail.bedrooms = r.beds; detail.bathrooms = r.baths; detail.rooms = r.rooms;
  detail.basementSqft = r.basementSqft; detail.finishedBasementSqft = r.finishedBasementSqft; detail.buildingSqft = r.buildingSqft;
  detail.buildingStyle = r.style; detail.improvementUse = [r.improvementUse, r.localUse && r.localUse !== r.improvementUse ? r.localUse : ""].filter(Boolean).join(" · ");
  if (r.zoning) detail.parcel.zoning = r.zoning;
  if (r.landUse) detail.parcel.landUse = r.landUse;
  if (detail.parcel.acres == null && r.acres != null) detail.parcel.acres = r.acres;
  if (r.location && !/^[A-Z ]+ CO$/.test(r.location)) {
    // The address point carries the place name the assessor file lacks; use it when it is the same street address.
    const point = detail.addressPoints?.addresses.find((address) => address.toUpperCase().startsWith(`${r.location.toUpperCase()},`));
    const assessor = point ?? [r.location, r.zip].filter(Boolean).join(", ");
    if (!detail.parcel.address || detail.addressOrigin) { detail.parcel.address = assessor; detail.addressOrigin = "El Paso County Assessor site address"; }
  }
}
