import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { unzip } from './zip-reader.mjs';

// ECMC (Colorado Energy and Carbon Management Commission) well surface locations, from ECMC's own daily download.
// Public state records. Replaces the ECMC_Public map service, which was withdrawn from gisdnr.state.co.us in
// November 2026. Output: data/land-intelligence/ecmc/wells.json.gz (sorted by longitude for range lookups).
// Run: npm run land:ecmc:sync
export const ECMC_WELLS_ZIP = 'https://ecmc.state.co.us/documents/data/downloads/gis/WELLS_SHP.ZIP';
const OUT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../data/land-intelligence/ecmc');
export const WELL_FIELDS = ['lng', 'lat', 'api', 'apiLabel', 'name', 'status', 'wellClass', 'operator', 'field', 'spud', 'statusDate', 'maxMd', 'locQual'];

/** dBASE III records as objects (fixed-width text; D = YYYYMMDD; N = number). */
export function* dbfRows(buffer) {
  const count = buffer.readUInt32LE(4), headerLength = buffer.readUInt16LE(8), recordLength = buffer.readUInt16LE(10);
  const fields = [];
  for (let at = 32; buffer[at] !== 0x0d; at += 32) fields.push({ name: buffer.toString('latin1', at, at + 11).replace(/\0.*$/, ''), type: String.fromCharCode(buffer[at + 11]), length: buffer[at + 16] });
  for (let i = 0; i < count; i++) {
    const start = headerLength + i * recordLength;
    if (buffer[start] === 0x2a) continue; // deleted record
    let at = start + 1;
    const row = {};
    for (const field of fields) { row[field.name] = buffer.toString('latin1', at, at + field.length).trim(); at += field.length; }
    yield row;
  }
}

const date = (raw) => /^\d{8}$/.test(raw) ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6)}` : '';
const number = (raw) => { const n = Number(raw); return raw !== '' && Number.isFinite(n) ? n : null; };

/** One DBF row → a compact row in WELL_FIELDS order, or null without usable coordinates. */
export function wellRow(row) {
  const lat = number(row.Latitude), lng = number(row.Longitude);
  if (lat == null || lng == null || lat < 36 || lat > 42 || lng < -110 || lng > -101) return null;
  return [lng, lat, row.API, row.API_Label, row.Well_Title || row.Well_Name, row.Facil_Stat, row.Well_Class, row.Operator, row.Field_Name, date(row.Spud_Date), date(row.Stat_Date), number(row.Max_MD), row.Loc_Qual];
}

async function main() {
  const response = await fetch(ECMC_WELLS_ZIP, { headers: { 'User-Agent': 'Mozilla/5.0 (Land Intelligence data refresh)' }, signal: AbortSignal.timeout(300000) });
  if (!response.ok) throw new Error(`ECMC download HTTP ${response.status}`);
  const modified = response.headers.get('last-modified');
  const files = unzip(Buffer.from(await response.arrayBuffer()));
  const dbf = [...files.keys()].find((name) => /\.dbf$/i.test(name));
  if (!dbf) throw new Error('No DBF in the ECMC download');
  const rows = [];
  for (const row of dbfRows(files.get(dbf)())) { const well = wellRow(row); if (well) rows.push(well); }
  rows.sort((a, b) => a[0] - b[0]);
  await mkdir(OUT, { recursive: true });
  const sourceDate = modified ? new Date(modified).toISOString().slice(0, 10) : '';
  await writeFile(join(OUT, 'wells.json.gz'), gzipSync(JSON.stringify({ source: ECMC_WELLS_ZIP, sourceDate, imported: new Date().toISOString(), fields: WELL_FIELDS, rows })));
  console.log(`Wrote ${rows.length} ECMC wells (ECMC file of ${sourceDate})`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) await main();
