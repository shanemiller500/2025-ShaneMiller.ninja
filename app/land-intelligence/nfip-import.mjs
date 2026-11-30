import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

// Louisiana flood insurance claims aggregated to census tracts, from FEMA's OpenFEMA NFIP Redacted Claims (v3;
// public, no key). FEMA redacts each claim to its census tract, so only tract totals are kept: no claim row, no
// address, no property identity. Run after FEMA's periodic refresh:
//   npm run land:la:nfip
// Output: data/land-intelligence/la/nfip-tracts.json.gz (commit it).
export const STATE = 'LA';
const API = 'https://www.fema.gov/api/open/v3/NfipClaims';
const PAGE = 10000;
const FIELDS = 'id,censusGeoid,yearOfLoss,amountPaidOnBuildingClaim,amountPaidOnContentsClaim,amountPaidOnIncreasedCostOfComplianceClaim,asOfDate';

/** Fold one claim into the tract table. Tracts must be 11-digit Louisiana GEOIDs; impossible years are dropped. */
export function addClaim(tracts, row, thisYear = new Date().getFullYear()) {
  // v3 publishes the census block group (12 digits); its first 11 digits are the tract.
  const tract = String(row.censusGeoid ?? '').trim().slice(0, 11);
  const year = Number(row.yearOfLoss);
  if (!/^22\d{9}$/.test(tract) || !Number.isInteger(year) || year < 1960 || year > thisYear) return false;
  const paid = ['amountPaidOnBuildingClaim', 'amountPaidOnContentsClaim', 'amountPaidOnIncreasedCostOfComplianceClaim'].reduce((sum, key) => { const n = Number(row[key]); return sum + (Number.isFinite(n) && n > 0 ? n : 0); }, 0);
  const t = tracts[tract] ??= { claims: 0, paid: 0, first: year, last: year, years: {} };
  t.claims++; t.paid += paid; t.first = Math.min(t.first, year); t.last = Math.max(t.last, year);
  t.years[year] = (t.years[year] ?? 0) + 1;
  return true;
}

/** Compact output row: [claims, paid (rounded), first year, last year, claims since 2016, peak year, peak-year claims]. */
export function compactTract(t, since = 2016) {
  const peak = Object.entries(t.years).sort((a, b) => b[1] - a[1] || Number(b[0]) - Number(a[0]))[0];
  const recent = Object.entries(t.years).reduce((sum, [y, n]) => sum + (Number(y) >= since ? n : 0), 0);
  return [t.claims, Math.round(t.paid), t.first, t.last, recent, Number(peak[0]), peak[1]];
}

async function page(skip) {
  const url = `${API}?${new URLSearchParams({ $filter: `state eq '${STATE}'`, $select: FIELDS, $top: String(PAGE), $skip: String(skip), $orderby: 'id' })}`;
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(120000), headers: { 'user-agent': 'land-intelligence-importer' } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return (await response.json()).NfipClaims ?? [];
    } catch (error) {
      if (attempt >= 4) throw error;
      await new Promise((r) => setTimeout(r, attempt * 3000));
    }
  }
}

async function main() {
  const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const tracts = {};
  let rows = 0, kept = 0, asOf = '';
  for (let skip = 0; ; skip += PAGE) {
    const batch = await page(skip);
    for (const row of batch) { rows++; if (addClaim(tracts, row)) kept++; if (row.asOfDate && row.asOfDate > asOf) asOf = row.asOfDate; }
    process.stdout.write(`\r${rows.toLocaleString()} claims read`);
    if (batch.length < PAGE) break;
  }
  const out = { builtAt: new Date().toISOString(), source: `${API} ($filter=state eq '${STATE}')`, asOf: asOf.slice(0, 10), claimsRead: rows, claimsKept: kept, columns: ['claims', 'paidUsd', 'firstYear', 'lastYear', 'claimsSince2016', 'peakYear', 'peakYearClaims'],
    tracts: Object.fromEntries(Object.entries(tracts).sort().map(([k, t]) => [k, compactTract(t)])) };
  const dir = join(root, 'data/land-intelligence/la');
  await mkdir(dir, { recursive: true });
  const gz = gzipSync(JSON.stringify(out));
  await writeFile(join(dir, 'nfip-tracts.json.gz'), gz);
  console.log(`\n${kept.toLocaleString()} of ${rows.toLocaleString()} claims kept in ${Object.keys(out.tracts).length.toLocaleString()} tracts; ${(gz.length / 1024).toFixed(0)} KB; FEMA asOf ${out.asOf}`);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) main().catch((error) => { console.error(error); process.exit(1); });
