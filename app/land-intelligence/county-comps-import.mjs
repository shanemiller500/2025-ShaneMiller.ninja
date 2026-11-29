import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { selectComparables, percentile } from './comps.ts';
import { buildingProfile, buildingType, denverKey, landProfile, lngLat } from './county-comps-classify.ts';

// Comparable-sales indexes for Adams, Douglas and Denver from open county records (CC BY 4.0 / CC BY 3.0), plus a
// holdout backtest and range calibration per county, the same method as Boulder (docs/land-intelligence/
// PHASE3_COMPARABLES_VALUATION.md). Output: data/land-intelligence/comps/<county>.json.gz. Run monthly:
//   npm run land:comps:sync            (all three)      node app/land-intelligence/county-comps-import.mjs douglas
// Sales: priced (≥ $10,000) warranty-type deeds on one parcel in the last five years. No county publishes a
// qualification code, so these are rule-based market sales. Building facts are each county's current record.

export const YEARS = 5, MIN_PRICE = 10000, BACKTEST_MONTHS = 24, BACKTEST_SAMPLE = 3000;
const ADAMS = 'https://services3.arcgis.com/4PNQOtAivErR7nbT/arcgis/rest/services';
const DOUGLAS = 'https://services.arcgis.com/seTexOicoRXDvRsJ/arcgis/rest/services/OpenData/FeatureServer';
const DENVER = 'https://services1.arcgis.com/zdB7qR0BtYrg0Xpl/arcgis/rest/services';

export const COUNTIES = {
  adams: {
    label: 'Adams County Assessor: Property Sales, Property Improvements and Parcels', licence: 'CC BY 4.0',
    attribution: 'Contains Adams County Assessor data, licensed under CC BY 4.0.', sourceUrl: 'https://www.arcgis.com/home/item.html?id=c518fafaabf8476fb83d5a7b7b1aa7be',
    sales: { url: `${ADAMS}/Property_Sales/FeatureServer/0`, where: (since) => `saledt>=DATE '${since}' AND salep>=${MIN_PRICE} AND deedtype IN ('WD','SWD')`, fields: 'parcelnb,areaid,saledt,salep,deedtype,recptno' },
    buildings: { url: `${ADAMS}/Property_Improvements/FeatureServer/0`, where: "proptype IS NOT NULL", fields: 'parcelnb,proptype,bltasdesc,sf,bedrooms,baths,yrblt' },
    points: { url: `${ADAMS}/Parcels/FeatureServer/0`, where: '1=1', fields: 'PARCELNB,CONCATADDR1,LOCCITY', centroid: true },
  },
  douglas: {
    label: 'Douglas County open data: Property Sales, Improvements and Location', licence: 'CC BY 4.0',
    attribution: 'Contains Douglas County property data, licensed under CC BY 4.0.', sourceUrl: 'https://www.arcgis.com/home/item.html?id=bae83f42458a494db9eaea8391f6a060',
    sales: { url: `${DOUGLAS}/7`, where: (since) => `SALE_DATE>=DATE '${since}' AND SALE_PRICE>=${MIN_PRICE} AND DEED_TYPE LIKE '%Warranty Deed%'`, fields: 'ACCOUNT_NO,SALE_DATE,SALE_PRICE,DEED_TYPE,RECORDING_NO' },
    buildings: { url: `${DOUGLAS}/8`, where: '1=1', fields: 'ACCOUNT_NO,PROPERTY_TYPE_CODE,BUILT_AS,IMPROVEMENT_SF,NO_OF_BEDROOM,NO_OF_BATHROOM,BUILT_YEAR,COMPLETION_PERCENT' },
    points: { url: `${DOUGLAS}/5`, where: '1=1', fields: 'ACCOUNT_NO,ACCOUNT_TYPE_CODE,VACANT_FLAG,TOTAL_NET_ACRES,NEIGHBORHOOD_CODE_EXT,ADDRESS_NUMBER,PRE_DIRECTION_CODE,STREET_NAME,STREET_TYPE_CODE,UNIT_NO,CITY_NAME,Location' },
  },
  denver: {
    label: 'City and County of Denver: Real Property Sales and Transfers, Residential Characteristics and Parcels', licence: 'CC BY 3.0',
    attribution: 'Contains information from the City and County of Denver Open Data Catalog, licensed under CC BY 3.0.', sourceUrl: 'https://opendata-geospatialdenver.hub.arcgis.com/',
    sales: { url: `${DENVER}/ODC_real_property_sales_and_transfers/FeatureServer/51`, where: (since) => `RECEPTION_DATE>=${since.replace(/-/g, '')} AND SALE_PRICE>=${MIN_PRICE} AND INSTRUMENT IN ('WD','SW')`, fields: 'PARID,RECEPTION_NUM,INSTRUMENT,SALE_YEAR,SALE_MONTHDAY,RECEPTION_DATE,SALE_PRICE' },
    // Owner and mailing columns are never requested.
    buildings: { url: `${DENVER}/ODC_real_property_residential_characteristics/FeatureServer/50`, where: '1=1', fields: 'PARID,D_CLASS_CN,AREA_ABG,BED_RMS,CCYRBLT,NBHD_1_CN,SITE_NBR,SITE_DIR,SITE_NAME,SITE_MODE' },
    points: { url: `${DENVER}/ODC_PROP_PARCELS_A/FeatureServer/245`, where: '1=1', fields: 'SCHEDNUM', shape: true },
  },
};

const text = (value) => value == null ? '' : String(value).trim();
const isoDate = (ms) => { const n = Number(ms); return Number.isFinite(n) && ms != null && ms !== '' ? new Date(n).toISOString().slice(0, 10) : ''; };
const DENVER_DEEDS = { WD: 'Warranty deed', SW: 'Special warranty deed' };
const ADAMS_DEEDS = { WD: 'Warranty deed', SWD: 'Special warranty deed' };

/** Area-weighted centroid of the largest ring of an Esri polygon (relative to its first vertex for precision). */
export function ringCentroid(rings) {
  let best = null, bestArea = -1;
  for (const ring of rings ?? []) {
    if (!ring?.length) continue;
    const [ox, oy] = ring[0]; let area = 0, x = 0, y = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const x0 = ring[i][0] - ox, y0 = ring[i][1] - oy, x1 = ring[i + 1][0] - ox, y1 = ring[i + 1][1] - oy, cross = x0 * y1 - x1 * y0;
      area += cross; x += (x0 + x1) * cross; y += (y0 + y1) * cross;
    }
    if (area !== 0 && Math.abs(area) > bestArea) { bestArea = Math.abs(area); best = [ox + x / (3 * area), oy + y / (3 * area)]; }
    else if (!best) best = ring[0];
  }
  return best;
}

/**
 * Every row of a layer, paged by OBJECTID key (deep resultOffset paging fails on some services) in four parallel ranges.
 * `centroid`: the service's own centroid; `shape`: a generalized polygon whose centroid is computed here (faster on
 * services where server centroids are slow, e.g. Denver parcels).
 */
export async function pageAll({ url, where, fields, centroid = false, shape = false }, log = () => {}) {
  const post = async (params) => {
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await fetch(`${url}/query`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ f: 'json', ...params }), signal: AbortSignal.timeout(120000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const json = await response.json();
        if (json.error) throw new Error(JSON.stringify(json.error).slice(0, 200));
        return json;
      } catch (error) { if (attempt >= 3) throw new Error(`${url}: ${error.message}`); await new Promise((r) => setTimeout(r, 2000 * (attempt + 1))); }
    }
  };
  const stats = await post({ where, outStatistics: JSON.stringify([{ statisticType: 'min', onStatisticField: 'OBJECTID', outStatisticFieldName: 'lo' }, { statisticType: 'max', onStatisticField: 'OBJECTID', outStatisticFieldName: 'hi' }, { statisticType: 'count', onStatisticField: 'OBJECTID', outStatisticFieldName: 'n' }]) });
  const { lo, hi, n } = stats.features?.[0]?.attributes ?? {};
  if (!n) return [];
  const extra = centroid ? { returnGeometry: 'false', returnCentroid: 'true', outSR: '4326' } : shape ? { returnGeometry: 'true', outSR: '4326', maxAllowableOffset: '0.0002', geometryPrecision: '6' } : { returnGeometry: 'false' };
  const size = shape || centroid ? 1000 : 2000, step = Math.ceil((hi - lo + 1) / 4), rows = [];
  await Promise.all([0, 1, 2, 3].map(async (part) => {
    let last = lo - 1 + part * step;
    const end = Math.min(hi, lo - 1 + (part + 1) * step);
    while (last < end) {
      const page = await post({ where: `(${where}) AND OBJECTID > ${last} AND OBJECTID <= ${end}`, outFields: `OBJECTID,${fields}`, orderByFields: 'OBJECTID', resultRecordCount: String(size), ...extra });
      const features = page.features ?? [];
      for (const feature of features) rows.push(centroid ? { ...feature.attributes, __centroid: feature.centroid ? [feature.centroid.x, feature.centroid.y] : null } : shape ? { ...feature.attributes, __centroid: ringCentroid(feature.geometry?.rings) } : feature.attributes);
      if (!features.length) break;
      last = features[features.length - 1].attributes.OBJECTID;
      if (rows.length % 20000 < size) log(`  ${url.split('/services/')[1]}: ${rows.length.toLocaleString()} / ${n.toLocaleString()}`);
    }
  }));
  return rows;
}

const groupBy = (rows, key) => { const map = new Map(); for (const row of rows) { const k = key(row); if (!k) continue; (map.get(k) ?? map.set(k, []).get(k)).push(row); } return map; };

/** Sale rows normalised per county: { key, date, price, deed, reception, neighborhood }. Multi-parcel deeds (shared reception) are dropped. */
export function normaliseSales(id, rows, since, today) {
  const sales = rows.map((row) => {
    if (id === 'adams') return { key: text(row.parcelnb), date: isoDate(row.saledt), price: Number(row.salep), deed: ADAMS_DEEDS[text(row.deedtype)] ?? text(row.deedtype), reception: text(row.recptno), neighborhood: text(row.areaid) };
    if (id === 'douglas') return { key: text(row.ACCOUNT_NO).toUpperCase(), date: isoDate(row.SALE_DATE), price: Number(row.SALE_PRICE), deed: text(row.DEED_TYPE), reception: text(row.RECORDING_NO), neighborhood: '' };
    const y = Number(row.SALE_YEAR), md = text(row.SALE_MONTHDAY).padStart(4, '0'), r = text(row.RECEPTION_DATE);
    const date = y > 1850 && Number(md.slice(0, 2)) >= 1 && Number(md.slice(0, 2)) <= 12 ? `${y}-${md.slice(0, 2)}-${md.slice(2)}` : /^\d{8}$/.test(r) ? `${r.slice(0, 4)}-${r.slice(4, 6)}-${r.slice(6)}` : '';
    return { key: denverKey(row.PARID), date, price: Number(row.SALE_PRICE), deed: DENVER_DEEDS[text(row.INSTRUMENT)] ?? text(row.INSTRUMENT), reception: text(row.RECEPTION_NUM), neighborhood: '' };
  });
  const shared = new Map();
  for (const sale of sales) if (sale.reception) shared.set(sale.reception, (shared.get(sale.reception) ?? 0) + 1);
  return sales.filter((sale) => sale.key && sale.date >= since && sale.date <= today && sale.price >= MIN_PRICE && (shared.get(sale.reception) ?? 0) <= 1);
}

/** Joins sales to building (or Douglas vacant-land) profiles and points. A sale dated before the year built priced the lot, not the house, so it is dropped. */
export function compRows(id, sales, buildings, points) {
  const byKey = id === 'adams' ? groupBy(buildings, (row) => text(row.parcelnb)) : id === 'douglas' ? groupBy(buildings, (row) => text(row.ACCOUNT_NO).toUpperCase()) : groupBy(buildings, (row) => denverKey(row.PARID));
  const place = new Map();
  for (const row of points) {
    if (id === 'adams') place.set(text(row.PARCELNB), { point: row.__centroid, address: text(row.CONCATADDR1), city: text(row.LOCCITY), row });
    else if (id === 'douglas') place.set(text(row.ACCOUNT_NO).toUpperCase(), { point: lngLat(row.Location), address: [row.ADDRESS_NUMBER, row.PRE_DIRECTION_CODE, row.STREET_NAME, row.STREET_TYPE_CODE].map(text).filter(Boolean).join(' ') + (text(row.UNIT_NO) ? ` #${text(row.UNIT_NO)}` : ''), city: text(row.CITY_NAME), neighborhood: text(row.NEIGHBORHOOD_CODE_EXT), row });
    else place.set(denverKey(row.SCHEDNUM), { point: row.__centroid, address: '', city: 'Denver', row });
  }
  const round = (point) => point ? [Math.round(point[0] * 1e6) / 1e6, Math.round(point[1] * 1e6) / 1e6] : null;
  const out = [], skipped = {};
  const skip = (reason) => { skipped[reason] = (skipped[reason] ?? 0) + 1; };
  for (const sale of sales) {
    const at = place.get(sale.key), facts = byKey.get(sale.key) ?? [];
    let result = buildingProfile(id, facts);
    if (!('profile' in result) && id === 'douglas' && at && facts.every((row) => buildingType(id, row) === 'outbuilding')) result = landProfile(at.row);
    if (!('profile' in result)) { skip(result.reason.split(';')[0].replace(/\d+/g, 'N').slice(0, 70)); continue; }
    const profile = result.profile;
    if (profile.basis === 'building' && profile.yearBuilt && Number(sale.date.slice(0, 4)) < profile.yearBuilt) { skip('sold before the house was built'); continue; }
    const denver = id === 'denver' ? facts[0] : null;
    out.push({
      folio: sale.key, account: sale.key, date: sale.date, price: sale.price, reception: sale.reception, deedType: sale.deed,
      siteAddress: denver ? [denver.SITE_NBR, denver.SITE_DIR, denver.SITE_NAME, denver.SITE_MODE].map(text).filter(Boolean).join(' ') : at?.address ?? '', city: at?.city ?? '',
      neighborhood: denver ? text(denver.NBHD_1_CN) : (at?.neighborhood || sale.neighborhood), subdivision: '', type: profile.type, basis: profile.basis, units: profile.units,
      landSqft: profile.basis === 'land' ? profile.units : null, yearBuilt: profile.yearBuilt, effectiveYear: null, bedrooms: profile.bedrooms, quality: '', point: round(at?.point ?? null), changedAfterSale: false,
    });
  }
  return { rows: out, skipped };
}

const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const CELL = 0.06;
const cellOf = ([lng, lat]) => `${Math.floor(lng / CELL)}:${Math.floor(lat / CELL)}`;

/**
 * Holdout backtest: each sale in the last BACKTEST_MONTHS is valued only from comparables sold on or before its own date,
 * then the 10th/90th percentile errors by confidence are fitted on one half (by a fixed hash) and checked on the other.
 */
export function backtest(rows, asOf) {
  const start = new Date(Date.parse(asOf) - BACKTEST_MONTHS * 30.4375 * 86_400_000).toISOString().slice(0, 10);
  const grid = new Map();
  for (const row of rows) if (row.point) { const k = cellOf(row.point); (grid.get(k) ?? grid.set(k, []).get(k)).push(row); }
  const near = (point) => { const [cx, cy] = [Math.floor(point[0] / CELL), Math.floor(point[1] / CELL)], out = []; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) out.push(...(grid.get(`${cx + dx}:${cy + dy}`) ?? [])); return out; };
  let targets = rows.filter((row) => row.date >= start && row.point).sort((a, b) => hash(a.folio + a.date) - hash(b.folio + b.date));
  targets = targets.slice(0, BACKTEST_SAMPLE);
  const results = [];
  for (const target of targets) {
    const result = selectComparables({ folio: target.folio, type: target.type, basis: target.basis, units: target.units, yearBuilt: target.yearBuilt, neighborhood: target.neighborhood, point: target.point }, near(target.point).filter((row) => row.date <= target.date), target.date, null);
    if (!result.estimate) { results.push({ confidence: 'insufficient' }); continue; }
    results.push({ confidence: result.confidence, error: target.price / result.estimate.value - 1, half: hash(target.folio) % 2 });
  }
  const levels = ['high', 'medium', 'low'], summary = { sampled: targets.length, insufficient: results.filter((r) => r.confidence === 'insufficient').length, byConfidence: {} };
  const valued = results.filter((r) => r.error != null), mae = (list) => list.length ? percentile(list.map((r) => Math.abs(r.error)).sort((a, b) => a - b), 0.5) : null;
  summary.valued = valued.length; summary.medianAbsError = mae(valued); summary.medianSignedError = valued.length ? percentile(valued.map((r) => r.error).sort((a, b) => a - b), 0.5) : null;
  summary.within10 = valued.length ? valued.filter((r) => Math.abs(r.error) <= 0.1).length / valued.length : null;
  const pooled = valued.filter((r) => r.half === 0).map((r) => r.error).sort((a, b) => a - b);
  const bands = {}, validated = {};
  for (const level of levels) {
    const at = valued.filter((r) => r.confidence === level);
    const fit = at.filter((r) => r.half === 0).map((r) => r.error).sort((a, b) => a - b);
    // Fewer than 40 fitted sales at a level: the pooled errors of all levels, widened to at least the band of every more
    // confident level, so a less certain estimate never gets a narrower range.
    const band = (list) => [Math.round(percentile(list, 0.1) * 1000) / 1000, Math.round(percentile(list, 0.9) * 1000) / 1000];
    if (fit.length >= 40) bands[level] = band(fit);
    else {
      const wider = levels.slice(0, levels.indexOf(level)).map((l) => bands[l]).filter(Boolean);
      const [lo, hi] = band(pooled);
      bands[level] = [Math.min(lo, ...wider.map((b) => b[0])), Math.max(hi, ...wider.map((b) => b[1]))];
    }
    const check = at.filter((r) => r.half === 1);
    validated[level] = check.length ? Math.round(check.filter((r) => r.error >= bands[level][0] && r.error <= bands[level][1]).length / check.length * 100) / 100 : null;
    summary.byConfidence[level] = { valued: at.length, medianAbsError: mae(at), fitted: fit.length, checked: check.length, pooledBand: fit.length < 40 };
  }
  const checked = valued.filter((r) => r.half === 1);
  const coverage = checked.length ? checked.filter((r) => { const b = bands[r.confidence]; return r.error >= b[0] && r.error <= b[1]; }).length / checked.length : 0;
  summary.heldOutCoverage = Math.round(coverage * 100) / 100;
  // A range is published only when the held-out check is close to the 8-in-10 target and the method is not badly off.
  const accepted = checked.length >= 200 && coverage >= 0.72 && summary.medianAbsError != null && summary.medianAbsError <= 0.2;
  return { summary, calibration: accepted ? { checked: asOf, coverage: 0.8, validated: Object.fromEntries(levels.map((l) => [l, validated[l] ?? Math.round(coverage * 100) / 100])), bands } : null };
}

export async function buildCounty(id, log = console.log) {
  const config = COUNTIES[id], today = new Date().toISOString().slice(0, 10);
  const since = `${Number(today.slice(0, 4)) - YEARS}${today.slice(4)}`;
  log(`${id}: sales since ${since}`);
  const rawSales = await pageAll({ ...config.sales, where: config.sales.where(since) }, log);
  const sales = normaliseSales(id, rawSales, since, today);
  log(`${id}: buildings`);
  const buildings = await pageAll(config.buildings, log);
  log(`${id}: parcel points`);
  const points = await pageAll(config.points, log);
  const { rows, skipped } = compRows(id, sales, buildings, points);
  log(`${id}: ${rows.length.toLocaleString()} comparable rows from ${sales.length.toLocaleString()} sales; backtesting`);
  const { summary, calibration } = backtest(rows, today);
  return {
    county: id, asOf: today, windowStart: since, source: config.label, licence: config.licence, attribution: config.attribution, sourceUrl: config.sourceUrl,
    saleRule: 'Priced (at least $10,000) warranty or special-warranty deed on one parcel; the county publishes no qualification code, so this is rule-based',
    counts: { salesFetched: rawSales.length, salesKept: sales.length, rows: rows.length, withPoint: rows.filter((row) => row.point).length, skipped },
    backtest: summary, calibration: calibration && { source: `${config.label.split(':')[0]} rule-based sales`, ...calibration }, rows,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(COUNTIES);
  const out = join(process.cwd(), 'data', 'land-intelligence', 'comps');
  await mkdir(out, { recursive: true });
  for (const id of ids) {
    if (!COUNTIES[id]) throw new Error(`Unknown county ${id}`);
    const index = await buildCounty(id);
    const gz = gzipSync(JSON.stringify(index));
    await writeFile(join(out, `${id}.json.gz`), gz);
    const b = index.backtest;
    console.log(`${id}.json.gz ${(gz.length / 1024).toFixed(0)} KB · ${index.counts.rows} rows · backtest ${b.valued}/${b.sampled} valued, median abs error ${(b.medianAbsError * 100).toFixed(1)}%, held-out coverage ${(b.heldOutCoverage * 100).toFixed(0)}% · calibration ${index.calibration ? 'accepted' : 'NOT accepted'}`);
    console.log(JSON.stringify({ skipped: index.counts.skipped, byConfidence: b.byConfidence, bands: index.calibration?.bands }));
  }
}
