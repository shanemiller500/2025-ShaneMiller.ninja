import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { unzip } from './zip-reader.mjs';

// El Paso County Assessor: weekly parcel file + monthly/reappraisal sales workbooks → per-parcel gzip buckets.
// RESTRICTED DATA (county: "all rights reserved"; written permission requested, not granted). Local development only:
// the importer refuses to run unless LAND_ELPASO_DATA_APPROVED=true, the output folder is gitignored, and next.config.js
// packages it only when a deployment sets the same flag. Owner mailing addresses are dropped here and never stored.
// Run: npm run land:elpaso:sync
export const ASSESSOR_PAGE = 'https://assessor.elpasoco.com/assessordata/';
const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../data/land-intelligence/elpaso');
export const BUCKETS = 256;

const text = (value) => String(value ?? '').trim();
const num = (value) => { const clean = text(value).replace(/[$,\s]/g, ''); return clean && /^-?\d+(?:\.\d+)?$/.test(clean) ? Number(clean) : null; };
const positive = (value) => { const n = num(value); return n != null && n > 0 ? n : null; };
/** Schedule numbers without leading zeros: the county pads with spaces and the statewide composite drops leading zeros (100000001). */
export const parcelId = (raw) => { const digits = text(raw).replace(/\D/g, '').replace(/^0+/, ''); return digits && digits.length <= 10 ? digits : ''; };
export { unzip };
export function bucketFor(parcel) { let hash = 2166136261; for (const char of parcel) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619); return ((hash >>> 0) % BUCKETS).toString(16).padStart(2, '0'); }
/** YYYYMMDD (parcel file) or an Excel 1900-system serial (sales workbooks) → YYYY-MM-DD. */
export function saleDate(raw) {
  const t = text(raw);
  if (/^\d{8}$/.test(t)) { const iso = `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6)}`; return Number.isFinite(Date.parse(iso)) ? iso : ''; }
  const serial = num(t);
  if (serial != null && serial > 20000 && serial < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.round(serial) * 86400000).toISOString().slice(0, 10);
  return '';
}

// ---- parcel file ----
export const PARCEL_COLUMNS = ['LastUpdate', 'PARCEL', 'LOCATION', 'LOCATIONZIP', 'PLATNUM', 'PARTIALLEGAL', 'SchoolDist', 'ZONING', 'MARKETVALUE', 'ASSESSEDVALUE_NONSCHOOL', 'ASSESSEDVALUE_SCHOOL', 'LANDCODE', 'LANDCODEDESCR', 'Acreage', 'IMPCOUNT', 'IMPSTATECODE', 'IMPSTATEDESCR', 'IMPLOCALCODE', 'IMPLOCALDESCR', 'YearBlt', 'UNITS', 'RESSTYLE', 'Rooms', 'Beds', 'Baths', 'TotalFinishedArea', 'TotalBSMT', 'FinishedBSMT', 'IMPSQFT', 'SALEDATE', 'SALEPRICE', 'AsrSaleCmnt', 'OWNER1', 'OWNER2', 'OWNER3'];
const MAIL = /^MAIL/i;

/** One parcel-file row → the stored record. Mailing fields are never copied. */
export function parcelRecord(row) {
  const owners = [row.OWNER1, row.OWNER2, row.OWNER3].map(text).filter(Boolean);
  const sale = { date: saleDate(row.SALEDATE), price: positive(row.SALEPRICE), comment: text(row.AsrSaleCmnt) };
  return {
    parcel: parcelId(row.PARCEL), location: text(row.LOCATION), zip: text(row.LOCATIONZIP), plat: text(row.PLATNUM), legal: text(row.PARTIALLEGAL),
    schoolDistrict: text(row.SchoolDist), zoning: text(row.ZONING), marketValue: positive(row.MARKETVALUE),
    assessedNonSchool: positive(row.ASSESSEDVALUE_NONSCHOOL), assessedSchool: positive(row.ASSESSEDVALUE_SCHOOL),
    landCode: text(row.LANDCODE), landUse: text(row.LANDCODEDESCR), acres: positive(row.Acreage), improvements: positive(row.IMPCOUNT),
    improvementUse: text(row.IMPSTATEDESCR), localUse: text(row.IMPLOCALDESCR), yearBuilt: positive(row.YearBlt), units: positive(row.UNITS),
    style: text(row.RESSTYLE), rooms: positive(row.Rooms), beds: positive(row.Beds), baths: positive(row.Baths), finishedSqft: positive(row.TotalFinishedArea),
    basementSqft: positive(row.TotalBSMT), finishedBasementSqft: positive(row.FinishedBSMT), buildingSqft: positive(row.IMPSQFT),
    owners, lastSale: sale.date || sale.price ? sale : null, sales: [],
  };
}

export function* parcelRows(content) {
  const lines = content.split(/\r?\n/);
  const header = lines[0].split('\t').map(text);
  const missing = PARCEL_COLUMNS.filter((name) => !header.includes(name));
  if (missing.length) throw new Error(`Parcel file layout changed; missing ${missing.join(', ')}`);
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    const cells = line.split('\t');
    const row = {};
    header.forEach((name, index) => { if (!MAIL.test(name)) row[name] = cells[index]; });
    yield row;
  }
}

// ---- sales workbooks ----
const column = (ref) => [...ref.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const xmlText = (s) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
/** First worksheet as objects keyed by the header row, honouring cell references (empty cells are omitted in xlsx). */
export function sheetRows(buffer) {
  const files = unzip(buffer);
  const shared = files.has('xl/sharedStrings.xml') ? [...files.get('xl/sharedStrings.xml')().toString('utf8').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => xmlText(m[1])) : [];
  const sheetName = [...files.keys()].filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name)).sort()[0];
  const xml = files.get(sheetName)().toString('utf8');
  const rows = [...xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((m) => {
    const cells = [];
    for (const c of m[1].matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const value = c[3]?.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? c[3]?.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1] ?? '';
      cells[column(c[1])] = /t="s"/.test(c[2]) ? shared[Number(value)] ?? '' : xmlText(value);
    }
    return cells;
  });
  const headerIndex = rows.findIndex((cells) => cells.some((cell) => /^PARCEL$/i.test(text(cell))));
  if (headerIndex < 0) return [];
  const header = rows[headerIndex].map((cell) => text(cell).replace(/\s+/g, ' ').toUpperCase());
  return rows.slice(headerIndex + 1).map((cells) => Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ''])));
}

/** A sales-workbook row → one sale (buyer names are not kept). */
export function workbookSale(row, propertyType, file) {
  const parcel = parcelId(row.PARCEL);
  const date = saleDate(row.SALEDATE ?? row['SALE DATE']);
  const price = positive(row.SALEPRICE ?? row['SALE PRICE']);
  if (!parcel || (!date && !price)) return null;
  return { parcel, sale: { date, price, comment: text(row['ASR SALE COMMENT'] ?? row.ASRSALECOMMENT), propertyType, buildingSqft: positive(row.IMPSQFT), yearBuilt: positive(row['YEAR BUILT']), file } };
}

const TYPES = [[/ExistingSFR/i, 'Single family'], [/MultiFamily/i, 'Multi-family'], [/CommSales/i, 'Commercial'], [/VacantLand/i, 'Vacant land'], [/PlattedResLand/i, 'Residential land'], [/AgLand/i, 'Agricultural'], [/FarmRanch/i, 'Farm/ranch'], [/Manufacturing/i, 'Manufacturing'], [/MHSales/i, 'Mobile home'], [/ThreeMonth/i, 'Three-month report'], [/^Residential/i, 'Residential']];
const typeOf = (file) => TYPES.find(([pattern]) => pattern.test(file))?.[1] ?? 'Sale';

async function download(url, path) {
  const response = await fetch(url, { signal: AbortSignal.timeout(300000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  await writeFile(path, Buffer.from(await response.arrayBuffer()));
}

async function main() {
  if (process.env.LAND_ELPASO_DATA_APPROVED !== 'true') throw new Error('El Paso County data is restricted. Set LAND_ELPASO_DATA_APPROVED=true (local development) to import it.');
  const raw = join(ROOT, 'raw');
  await mkdir(raw, { recursive: true });
  const page = await (await fetch(ASSESSOR_PAGE, { signal: AbortSignal.timeout(60000) })).text();
  const links = [...new Set([...page.matchAll(/https:\/\/epc-assets\.elpasoco\.com\/wp-content\/uploads\/sites\/4\/Data\/[^"'\s]+\.(?:zip|xlsx)/g)].map((m) => m[0]))];
  const parcelUrl = links.find((url) => /EPC-Parcel-Data-\d+\.zip$/.test(url));
  if (!parcelUrl) throw new Error('Parcel file link not found on the assessor page');
  const sourceDate = parcelUrl.match(/(\d{8})\.zip$/)[1].replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3');
  const parcelPath = join(raw, parcelUrl.split('/').pop());
  if (!existsSync(parcelPath)) await download(parcelUrl, parcelPath);
  const zip = unzip(await readFile(parcelPath));
  const [entry] = [...zip.keys()].filter((name) => /\.txt$/i.test(name));
  const records = new Map();
  for (const row of parcelRows(zip.get(entry)().toString('latin1'))) {
    const record = parcelRecord(row);
    if (!record.parcel) continue;
    const prior = records.get(record.parcel);
    // A parcel can appear once per improvement; keep the first full row and add the extra building areas.
    if (prior) { prior.improvements = Math.max(prior.improvements ?? 0, record.improvements ?? 0) || null; continue; }
    records.set(record.parcel, record);
  }
  console.log(`Parcel file ${sourceDate}: ${records.size} parcels`);

  const saleFiles = links.filter((url) => /Sales?.*\.xlsx$|SaleReport.*\.xlsx$|\/ReApp\/.*\.xlsx$/i.test(url));
  let sales = 0, unmatched = 0;
  for (const url of saleFiles) {
    const file = url.split('/').pop(), path = join(raw, (url.includes('/ReApp/') ? 'ReApp-' : '') + file);
    if (!existsSync(path)) await download(url, path);
    for (const row of sheetRows(await readFile(path))) {
      const hit = workbookSale(row, typeOf(file.replace(/^ReApp-/, '')), file);
      if (!hit) continue;
      const record = records.get(hit.parcel);
      if (!record) { unmatched++; continue; }
      // The same sale appears in a monthly file, the three-month report and the reappraisal set: keep one, note sources.
      const same = record.sales.find((sale) => sale.date === hit.sale.date && sale.price === hit.sale.price);
      if (same) { if (!same.files.includes(file)) same.files.push(file); if (!same.comment && hit.sale.comment) same.comment = hit.sale.comment; if (same.propertyType === 'Three-month report') same.propertyType = hit.sale.propertyType; continue; }
      record.sales.push({ date: hit.sale.date, price: hit.sale.price, comment: hit.sale.comment, propertyType: hit.sale.propertyType, files: [file] });
      sales++;
    }
  }
  console.log(`Sales workbooks: ${saleFiles.length} files, ${sales} sales joined, ${unmatched} rows for parcels not in the parcel file`);

  const snapshot = `snapshot-${new Date().toISOString().replace(/[:.]/g, '-')}`;
  const out = join(ROOT, snapshot);
  await mkdir(out, { recursive: true });
  const buckets = new Map();
  for (const record of records.values()) {
    record.sales.sort((a, b) => b.date.localeCompare(a.date));
    const key = bucketFor(record.parcel);
    if (!buckets.has(key)) buckets.set(key, {});
    buckets.get(key)[record.parcel] = record;
  }
  for (const [key, bucket] of buckets) await writeFile(join(out, `${key}.json.gz`), gzipSync(JSON.stringify(bucket)));
  const manifest = { format: 'json-gzip-v1', snapshot, sourceDate, sourceUrl: ASSESSOR_PAGE, parcelFile: parcelUrl.split('/').pop(), saleFiles: saleFiles.map((url) => url.split('/').pop()), parcels: records.size, sales, updatedAt: new Date().toISOString() };
  await writeFile(join(ROOT, 'manifest.next.json'), JSON.stringify(manifest, null, 1));
  await rename(join(ROOT, 'manifest.next.json'), join(ROOT, 'manifest.json'));
  for (const name of (await import('node:fs')).readdirSync(ROOT)) if (/^snapshot-/.test(name) && name !== snapshot) await rm(join(ROOT, name), { recursive: true, force: true });
  console.log(`Wrote ${snapshot} (${buckets.size} buckets)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) await main();
