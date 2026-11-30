import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { csvFields } from './listing-market-import.mjs';

// Home-purchase prices by census tract and county from HMDA loan records (FFIEC Data Browser API, public domain, no
// key). Audit: docs/land-intelligence/COLORADO_REAL_ESTATE_DATA_AUDIT.md §3.3 (M6). Run yearly after the spring release:
//   npm run land:market:hmda
// Kept: originated first-lien home-purchase loans for a principal residence, one site-built unit, not business purpose.
// HMDA publishes property value as the midpoint of its $10,000 band, and only financed purchases (cash buyers are absent).
// Output: data/land-intelligence/market/co-hmda.json.gz
export const STATE = 'CO', STATE_FIPS = '08';
export const YEARS = [2025, 2024];
export const MIN_SALES = 5;
const API = 'https://ffiec.cfpb.gov/v2/data-browser-api/view/csv';

/** A loan row kept as a home purchase price, or null. */
export function purchaseRow(header, fields) {
  const get = (name) => fields[header.indexOf(name)];
  const value = Number(get('property_value')), loan = Number(get('loan_amount')), tract = String(get('census_tract') ?? '').trim();
  if (get('action_taken') !== '1' || get('loan_purpose') !== '1' || get('lien_status') !== '1' || get('occupancy_type') !== '1') return null;
  if (get('total_units') !== '1' || get('construction_method') !== '1' || get('business_or_commercial_purpose') === '1') return null;
  if (!Number.isFinite(value) || value < 30000 || value > 20000000 || !/^\d{11}$/.test(tract)) return null;
  return { tract, county: tract.slice(0, 5), value, loan: Number.isFinite(loan) && loan > 0 ? loan : null };
}

const quantile = (sorted, p) => { if (!sorted.length) return null; const i = (sorted.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return Math.round(sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo)); };

/** Count and value quartiles; null below MIN_SALES (too few to describe an area). */
export function summarise(rows) {
  if (rows.length < MIN_SALES) return rows.length ? { n: rows.length } : null;
  const values = rows.map((row) => row.value).sort((a, b) => a - b), loans = rows.map((row) => row.loan).filter(Boolean).sort((a, b) => a - b);
  return { n: rows.length, median: quantile(values, 0.5), p25: quantile(values, 0.25), p75: quantile(values, 0.75), medianLoan: quantile(loans, 0.5) };
}

/** Rows grouped by tract, by county and statewide for one year. */
export function aggregate(rows) {
  const by = (key) => { const map = new Map(); for (const row of rows) (map.get(row[key]) ?? map.set(row[key], []).get(row[key])).push(row); return map; };
  const pack = (map) => Object.fromEntries(Array.from(map, ([key, list]) => [key, summarise(list)]).filter(([, value]) => value));
  return { state: summarise(rows), counties: pack(by('county')), tracts: pack(by('tract')) };
}

async function yearRows(year, log, state = STATE) {
  const params = new URLSearchParams({ states: state, years: String(year), actions_taken: '1', loan_purposes: '1' });
  const response = await fetch(`${API}?${params}`, { signal: AbortSignal.timeout(900000) });
  if (!response.ok || !response.body) throw new Error(`HMDA ${year}: HTTP ${response.status}`);
  const lines = createInterface({ input: Readable.fromWeb(response.body), crlfDelay: Infinity });
  let header = null, read = 0; const rows = [];
  for await (const line of lines) {
    if (!header) { header = csvFields(line); continue; }
    read++;
    const row = purchaseRow(header, csvFields(line));
    if (row) rows.push(row);
  }
  log(`HMDA ${year}: ${read.toLocaleString()} originated purchase loans read, ${rows.length.toLocaleString()} kept`);
  return rows;
}

export async function buildHmda(log = console.log, { state = STATE, fips = STATE_FIPS } = {}) {
  const years = {};
  for (const year of YEARS) years[year] = aggregate(await yearRows(year, log, state));
  return {
    builtAt: new Date().toISOString(), state: fips, years: YEARS, minSales: MIN_SALES, source: `${API}?states=${state}&actions_taken=1&loan_purposes=1`,
    filter: 'Originated first-lien home-purchase loans, principal residence, one site-built unit, not business purpose; property value is HMDA’s $10,000-band midpoint',
    byYear: years,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // --state=LA builds Louisiana (la-hmda.json.gz); the default stays Colorado (co-hmda.json.gz).
  const code = (process.argv.find((arg) => arg.startsWith('--state='))?.slice(8) ?? STATE).toUpperCase();
  const fips = { CO: '08', LA: '22' }[code];
  if (!fips) throw new Error(`Unsupported --state=${code}`);
  const bundle = await buildHmda(console.log, { state: code, fips });
  const out = join(process.cwd(), 'data', 'land-intelligence', 'market');
  await mkdir(out, { recursive: true });
  const gz = gzipSync(JSON.stringify(bundle));
  await writeFile(join(out, `${code.toLowerCase()}-hmda.json.gz`), gz);
  const [latest] = YEARS, y = bundle.byYear[latest];
  console.log(`${code.toLowerCase()}-hmda.json.gz ${(gz.length / 1024).toFixed(0)} KB · ${latest}: statewide median $${y.state.median?.toLocaleString()} from ${y.state.n.toLocaleString()} purchases · ${Object.keys(y.counties).length} counties · ${Object.values(y.tracts).filter((t) => t.median).length} tracts with ${MIN_SALES}+ purchases`);
}
