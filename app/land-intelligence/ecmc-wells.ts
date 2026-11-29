// ECMC well locations from the daily-download snapshot (ecmc-import.mjs). Server-only. Rows are sorted by longitude,
// so a bounding-box lookup is a binary search plus a latitude filter.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

export type WellRow = { lng: number; lat: number; api: string; apiLabel: string; name: string; status: string; wellClass: string; operator: string; field: string; spud: string; statusDate: string; maxMd: number | null; locQual: string };
/** One well as the map-tap API returns it (api/land-intelligence/well). `sameSpot` counts wells sharing the pad. */
export type WellInfo = WellRow & { statusLabel: string; recordUrl: string; sourceDate: string; sameSpot: number };
export type WellSnapshot ={ rows: WellRow[]; sourceDate: string; source: string };

let cache: Promise<WellSnapshot | null> | null = null;
export function loadWells(): Promise<WellSnapshot | null> {
  cache ??= (async () => readFile(join(process.cwd(), "data", "land-intelligence", "ecmc", "wells.json.gz")))().then((raw) => {
    const json = JSON.parse(gunzipSync(raw).toString("utf8")) as { fields: string[]; rows: unknown[][]; sourceDate: string; source: string };
    const rows = json.rows.map((row) => Object.fromEntries(json.fields.map((field, index) => [field, row[index] ?? ""])) as unknown as WellRow);
    return { rows, sourceDate: json.sourceDate, source: json.source };
  }).catch(() => { cache = null; return null; });
  return cache;
}

/** Wells inside [west, south, east, north]; `rows` must be sorted by longitude. */
export function wellsInBounds(rows: WellRow[], [west, south, east, north]: [number, number, number, number]) {
  let low = 0, high = rows.length;
  while (low < high) { const mid = (low + high) >> 1; if (rows[mid].lng < west) low = mid + 1; else high = mid; }
  const hits: WellRow[] = [];
  for (let i = low; i < rows.length && rows[i].lng <= east; i++) if (rows[i].lat >= south && rows[i].lat <= north) hits.push(rows[i]);
  return hits;
}

export const ecmcWellUrl = (api: string) => /^\d{8}$/.test(api) ? `https://ecmc.state.co.us/cogisdb/Facility/FacilityDetail?api=${api}` : "https://ecmc.colorado.gov/";
