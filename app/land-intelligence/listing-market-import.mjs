import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

// Colorado county listing-market statistics from free published aggregates (no API keys), for Map Inspection section 4
// and the county choropleths. Audit: docs/land-intelligence/COLORADO_REAL_ESTATE_DATA_AUDIT.md §3.3 (M1–M3).
// - Realtor.com Economic Research county inventory (monthly): attribution to "Realtor.com® Economic Research" with a link
//   to its data library. These are aggregate counts of MLS-listed homes, never individual listings.
// - Zillow Home Value Index and Zillow Observed Rent Index (county, monthly): "free for public use … Proper and clear
//   attribution of all data to Zillow is required."
// Output: data/land-intelligence/market/co-listings.json.gz (npm run land:market:listings, monthly).
export const STATE_FIPS = '08';
export const SOURCES = {
  realtor: 'https://econdata.s3-us-west-2.amazonaws.com/Reports/Core/RDC_Inventory_Core_Metrics_County.csv',
  realtorHistory: 'https://econdata.s3-us-west-2.amazonaws.com/Reports/Core/RDC_Inventory_Core_Metrics_County_History.csv',
  zhvi: 'https://files.zillowstatic.com/research/public_csvs/zhvi/County_zhvi_uc_sfrcondo_tier_0.33_0.67_sm_sa_month.csv',
  zori: 'https://files.zillowstatic.com/research/public_csvs/zori/County_zori_uc_sfrcondomfr_sm_month.csv',
};
export const HISTORY_MONTHS = 25, ZHVI_MONTHS = 61;

/** One CSV line into fields (quoted fields may hold commas, e.g. "el paso, co"). */
export function csvFields(line) {
  const out = []; let field = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) { if (c === '"' && line[i + 1] === '"') { field += '"'; i++; } else if (c === '"') quoted = false; else field += c; }
    else if (c === '"') quoted = true; else if (c === ',') { out.push(field); field = ''; } else field += c;
  }
  out.push(field.replace(/\r$/, ''));
  return out;
}
const num = (raw) => { const text = String(raw ?? '').trim(); if (!text) return null; const n = Number(text); return Number.isFinite(n) ? n : null; };
const round = (value, digits = 4) => value == null ? null : Math.round(value * 10 ** digits) / 10 ** digits;
const yyyymm = (raw) => /^\d{6}$/.test(String(raw).trim()) ? `${String(raw).slice(0, 4)}-${String(raw).slice(4, 6)}` : '';
const countyName = (raw) => String(raw).replace(/,\s*[a-z]{2}$/i, '').replace(/\b\w/g, (c) => c.toUpperCase()).trim();

/** One Realtor.com county row (current or history file) as the fields the app shows. Null outside the state or without a FIPS. */
export function realtorRow(header, fields, state = STATE_FIPS) {
  const get = (name) => fields[header.indexOf(name)];
  const fips = String(get('county_fips') ?? '').trim().padStart(5, '0');
  if (!/^\d{5}$/.test(fips) || !fips.startsWith(state)) return null;
  return {
    fips, name: countyName(get('county_name')), month: yyyymm(get('month_date_yyyymm')),
    medianList: num(get('median_listing_price')), medianListYoY: round(num(get('median_listing_price_yy'))),
    active: num(get('active_listing_count')), activeYoY: round(num(get('active_listing_count_yy'))),
    newListings: num(get('new_listing_count')), pending: num(get('pending_listing_count')), pendingRatio: round(num(get('pending_ratio'))),
    priceReduced: num(get('price_reduced_count')), reducedShare: round(num(get('price_reduced_share'))),
    dom: num(get('median_days_on_market')), domYoY: round(num(get('median_days_on_market_yy'))),
    medianSqft: num(get('median_square_feet')), pricePerSqft: num(get('median_listing_price_per_square_foot')),
    // Realtor.com flags months whose figures are unusually volatile or affected by a data change.
    flagged: String(get('quality_flag') ?? '').trim() === '1',
  };
}

/** A Zillow county CSV into { fips → { name, series } } for one state; months are the column headers (YYYY-MM-DD). */
export function zillowCounties(text, state = STATE_FIPS, keep = ZHVI_MONTHS) {
  const lines = text.split('\n').filter(Boolean), header = csvFields(lines[0]);
  const months = header.map((name, index) => /^\d{4}-\d{2}-\d{2}$/.test(name) ? index : -1).filter((index) => index >= 0).slice(-keep);
  const out = {};
  for (const line of lines.slice(1)) {
    const fields = csvFields(line), get = (name) => fields[header.indexOf(name)];
    if (String(get('StateCodeFIPS')).padStart(2, '0') !== state) continue;
    const fips = `${state}${String(get('MunicipalCodeFIPS')).padStart(3, '0')}`;
    const series = months.map((index) => [header[index].slice(0, 7), num(fields[index])]).filter(([, value]) => value != null);
    if (series.length) out[fips] = { name: String(get('RegionName')).replace(/ County$/, ''), series: series.map(([month, value]) => [month, Math.round(value)]) };
  }
  return out;
}

/** Latest value with 1- and 5-year changes (calculated) from a monthly series. */
export function indexSummary(series) {
  if (!series?.length) return null;
  const [month, value] = series[series.length - 1];
  const back = (years) => { const target = `${Number(month.slice(0, 4)) - years}${month.slice(4)}`; const hit = series.find(([m]) => m === target); return hit ? round(value / hit[1] - 1) : null; };
  return { month, value, oneYear: back(1), fiveYear: back(5) };
}

async function fetchText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return { text: await response.text(), modified: response.headers.get('last-modified') ?? '' };
}

/** The history file is about 100 MB: streamed line by line, keeping only this state's last months. */
async function realtorHistory(url, state, months) {
  const response = await fetch(url, { signal: AbortSignal.timeout(600000) });
  if (!response.ok || !response.body) throw new Error(`${url}: HTTP ${response.status}`);
  const lines = createInterface({ input: Readable.fromWeb(response.body), crlfDelay: Infinity });
  // Cheap prefilter before parsing: month, then the county FIPS with or without its leading zero ("8041" or "08041").
  const inState = new RegExp(`^\\d{6},"?0?${Number(state)}\\d{3}"?,`);
  let header = null; const byCounty = {};
  for await (const line of lines) {
    if (!header) { header = csvFields(line); continue; }
    if (!inState.test(line)) continue;
    const row = realtorRow(header, csvFields(line), state);
    if (row?.month) (byCounty[row.fips] ??= []).push([row.month, row.active, row.medianList, row.dom]);
  }
  for (const fips of Object.keys(byCounty)) byCounty[fips] = byCounty[fips].sort((a, b) => a[0].localeCompare(b[0])).slice(-months);
  return byCounty;
}

export async function buildListingMarket({ state = STATE_FIPS, history = true } = {}) {
  const [realtor, zhvi, zori] = await Promise.all([fetchText(SOURCES.realtor), fetchText(SOURCES.zhvi), fetchText(SOURCES.zori)]);
  const lines = realtor.text.split('\n').filter(Boolean), header = csvFields(lines[0]);
  const current = lines.slice(1).map((line) => realtorRow(header, csvFields(line), state)).filter(Boolean);
  const trends = history ? await realtorHistory(SOURCES.realtorHistory, state, HISTORY_MONTHS) : {};
  const values = zillowCounties(zhvi.text, state), rents = zillowCounties(zori.text, state, 13);
  const counties = {};
  for (const row of current) counties[row.fips] = { name: row.name, realtor: row, ...(trends[row.fips] ? { realtorTrend: trends[row.fips] } : {}) };
  for (const [fips, item] of Object.entries(values)) (counties[fips] ??= { name: item.name }).zhvi = { ...indexSummary(item.series), series: item.series };
  for (const [fips, item] of Object.entries(rents)) (counties[fips] ??= { name: item.name }).zori = indexSummary(item.series);
  const month = (list) => list.map((row) => row.month).sort().pop() ?? '';
  const latest = (map) => Object.values(map).map((item) => item.series.at(-1)?.[0] ?? '').sort().pop() ?? '';
  return {
    builtAt: new Date().toISOString(), state,
    sources: {
      realtor: { url: SOURCES.realtor, month: month(current), modified: realtor.modified, counties: current.length },
      zhvi: { url: SOURCES.zhvi, month: latest(values), modified: zhvi.modified, counties: Object.keys(values).length },
      zori: { url: SOURCES.zori, month: latest(rents), modified: zori.modified, counties: Object.keys(rents).length },
    },
    counties,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = join(process.cwd(), 'data', 'land-intelligence', 'market');
  // --state=LA builds Louisiana parishes (la-listings.json.gz); the default stays Colorado (co-listings.json.gz).
  const code = (process.argv.find((arg) => arg.startsWith('--state='))?.slice(8) ?? 'CO').toUpperCase();
  const fips = { CO: '08', LA: '22' }[code];
  if (!fips) throw new Error(`Unsupported --state=${code}`);
  const bundle = await buildListingMarket({ state: fips });
  await mkdir(out, { recursive: true });
  const gz = gzipSync(JSON.stringify(bundle));
  const file = `${code.toLowerCase()}-listings.json.gz`;
  await writeFile(join(out, file), gz);
  const active = Object.values(bundle.counties).reduce((sum, item) => sum + (item.realtor?.active ?? 0), 0);
  console.log(`${file}: ${Object.keys(bundle.counties).length} counties · Realtor.com ${bundle.sources.realtor.month} (${bundle.sources.realtor.counties} counties, ${active.toLocaleString()} active) · ZHVI ${bundle.sources.zhvi.month} (${bundle.sources.zhvi.counties}) · ZORI ${bundle.sources.zori.month} (${bundle.sources.zori.counties}) · ${(gz.length / 1024).toFixed(0)} KB`);
}
