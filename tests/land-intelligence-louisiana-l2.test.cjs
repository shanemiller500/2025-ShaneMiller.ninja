// Louisiana Phase L2: source rights, provider circuit breaker, Louisiana finding groups, property history filters,
// tract-level flood claims and Louisiana market bundles. Network-free (groups that would query are checked by status).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, env = {}, cache = new Map(), globals = {}) {
  const abs = path.resolve(file);
  if (cache.has(abs)) return cache.get(abs);
  const exports = {};
  cache.set(abs, exports);
  const requireLocal = (name) => name.startsWith('node:') ? require(name) : name.startsWith('@/') || name.startsWith('.') ? load(name.startsWith('@/') ? name.slice(2) + '.ts' : path.resolve(path.dirname(abs), name) + '.ts', env, cache, globals) : require(name);
  const { outputText } = ts.transpileModule(fs.readFileSync(abs, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  vm.runInNewContext(outputText, { exports, require: requireLocal, process: { env, cwd: () => process.cwd() }, URL, URLSearchParams, AbortSignal, AbortController, Date, Map, Set, Math, Number, String, Array, Object, JSON, Promise, Error, TypeError, Buffer, RegExp, ...globals }, { filename: abs });
  return exports;
}
const json = (value) => JSON.parse(JSON.stringify(value));
const square = (x, y, d = 0.0005) => ({ type: 'Polygon', coordinates: [[[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d], [x - d, y - d]]] });

test('L2 sources: only explicitly cleared sources are usable; pending ones only in local preview, never on production', () => {
  const s = load('app/land-intelligence/louisiana-sources.ts');
  const cleared = Object.values(s.LA_SOURCES).filter((x) => x.status === 'cleared').map((x) => x.id).sort();
  assert.deepEqual(json(cleared), ['ebr-open-data', 'epa-cimc', 'fema-nri', 'hud-opportunity-zones', 'ldotd', 'noaa-coastal', 'nola-open-data', 'openfema-nfip', 'usace-levees', 'usdot-bts-rail', 'usfws-critical-habitat', 'usgs-wbd']);
  assert.deepEqual(json(Object.values(s.LA_SOURCES).filter((x) => x.status === 'pending').map((x) => x.id).sort()), ['bossier-city-gis', 'build-baton-rouge', 'cpra', 'lafayette-lcg', 'ldwf', 'monroe-gis', 'nora', 'shreveport-gis', 'sonris', 'tangis-assessment', 'usace-nsi']);
  for (const src of Object.values(s.LA_SOURCES)) assert.ok(src.basis.length > 20 && src.attribution && /^https:\/\//.test(src.evidenceUrl), src.id);
  assert.equal(s.laSourceUsable('ldotd', {}), true);
  assert.equal(s.laSourceUsable('sonris', {}), false);
  assert.equal(s.laSourceUsable('sonris', { LAND_LA_PREVIEW_SOURCES: 'sonris,cpra' }), true);
  assert.equal(s.laSourceUsable('usace-nsi', { LAND_LA_PREVIEW_SOURCES: 'all' }), true);
  assert.equal(s.laSourceUsable('sonris', { LAND_LA_PREVIEW_SOURCES: 'all', VERCEL_ENV: 'production' }), false);
  assert.equal(s.laSourcePreview('ldotd', { LAND_LA_PREVIEW_SOURCES: 'all' }), false, 'a cleared source is never labelled preview');
});

test('circuit breaker: connection failures trip at once, timeouts only when repeated, success resets, caller cancels never trip', () => {
  const q = load('app/api/land-intelligence/parcel-inspection/arcgis-query.ts');
  q.resetHostBreaker();
  const url = 'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28';
  const reset = Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET', message: 'Client network socket disconnected before secure TLS connection was established' } });
  assert.equal(q.noteHostFailure(url, reset, false, 1000), true);
  assert.equal(q.hostSkipped(url, 1000 + 1), true);
  assert.equal(q.hostSkipped(url, 1000 + q.BREAKER_MS + 1), false, 'expires');
  const slow = 'https://fwspublicservices.wim.usgs.gov/wetlandsmapservice/rest/services/Wetlands/MapServer/0';
  const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' });
  assert.equal(q.noteHostFailure(slow, timeout, false, 0), false, 'one slow coastal query does not trip');
  q.noteHostSuccess(slow);
  assert.equal(q.noteHostFailure(slow, timeout, false, 0), false, 'success reset the count');
  assert.equal(q.noteHostFailure(slow, timeout, false, 0), true, 'two in a row trip');
  const nhd = 'https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/6';
  assert.equal(q.noteHostFailure(nhd, reset, true, 0), false, 'the caller cancelled: not a host failure');
  assert.equal(q.noteHostFailure(nhd, new Error('HTTP 500'), false, 0), false, 'HTTP and ArcGIS errors do not trip');
  assert.equal(q.REQUEST_TIMEOUT_MS, 9000);
  q.resetHostBreaker();
});

test('Louisiana groups: pending sources answer "not queried" without any request; cleared ones query (no network here)', async () => {
  const la = load('app/api/land-intelligence/parcel-inspection/louisiana.ts', {});
  const geometry = square(-91.1872, 30.4494);
  const groups = await Promise.all(la.louisianaGroups(geometry));
  const byId = Object.fromEntries(groups.map((g) => [g.id, g]));
  for (const id of ['la-oil-gas-wells', 'la-orphan-wells', 'la-injection-wells', 'la-tank-batteries', 'la-legacy-sites', 'la-water-wells', 'la-caverns', 'la-state-leases', 'la-coastal-zone', 'la-coastal-permits', 'la-cpra-projects', 'la-levee-gates', 'la-oyster-leases', 'la-water-bottoms', 'nsi-structures', 'la-subsidence']) {
    assert.equal(byId[id].status, 'not_queried', id);
    assert.match(byId[id].note, /Not queried: reuse rights are pending/, id);
  }
  for (const id of ['la-roads', 'la-bridges', 'rail-lines', 'epa-cleanups', 'critical-habitat', 'huc12-watershed', 'nri-tract', 'la-buildings', 'la-permits', 'la-planning']) assert.equal(byId[id].status, 'source_error', `${id} tried its cleared source (no fetch in this harness)`);
  const preview = load('app/api/land-intelligence/parcel-inspection/louisiana.ts', { LAND_LA_PREVIEW_SOURCES: 'sonris' });
  const wells = (await Promise.all(preview.louisianaGroups(geometry))).find((g) => g.id === 'la-oil-gas-wells');
  assert.equal(wells.status, 'source_error', 'previewed source is queried');
  const outside = await load('app/api/land-intelligence/parcel-inspection/louisiana.ts', {}).laPermitsGroup(square(-92.1, 32.5));
  assert.equal(outside.status, 'outside_coverage', 'permits outside EBR and Orleans say so');
});

test('every Louisiana group is in the group catalogue and in exactly one discipline; sensitive columns are never requested', () => {
  const la = load('app/api/land-intelligence/parcel-inspection/louisiana.ts', {});
  const { PARCEL_INSPECTION_GROUPS } = load('app/land-intelligence/parcel-inspection.ts');
  const { PARCEL_DISCIPLINES } = load('app/land-intelligence/parcel-analysis.ts');
  const ids = [...la.LA_ARC_GROUPS.map((g) => g.id), 'la-buildings', 'la-permits', 'la-planning', 'nsi-structures', 'la-subsidence', 'nfip-tract-claims'];
  const catalogue = new Set(PARCEL_INSPECTION_GROUPS.map((g) => g.id));
  for (const id of ids) {
    assert.ok(catalogue.has(id), `${id} catalogued`);
    assert.equal(PARCEL_DISCIPLINES.filter((d) => d.groups.includes(id)).length, 1, `${id} in one discipline`);
  }
  // Columns these layers carry that would identify people: owners, lessees, drillers, mailing addresses, case parties.
  const personal = /^(OWNER|OWNERNME|OWNERS_NAM|OWNERS_NUM|Owner_Name|primary_owner|NAME_1)$|FIRSTNAME|LASTNAME|MAILADDR|SITE_ADDRE|DRILLERS|CASE_TITLE|taxpayer|applicant|contractor/i;
  for (const spec of la.LA_ARC_GROUPS) for (const field of spec.fields.split(',')) {
    assert.ok(!personal.test(field), `${spec.id}: ${field}`);
  }
  const oyster = la.LA_ARC_GROUPS.find((g) => g.id === 'la-oyster-leases').fields;
  assert.ok(!/NAME|MAIL|CITY|ZIP/.test(oyster), 'oyster lessee names and addresses are never requested');
});

test('parcel WKT for open-data queries is closed, rounded and generalized', () => {
  const la = load('app/api/land-intelligence/parcel-inspection/louisiana.ts', {});
  assert.equal(la.parcelWkt(square(-91, 30, 0.001)), 'MULTIPOLYGON (((-91.001000 29.999000, -90.999000 29.999000, -90.999000 30.001000, -91.001000 30.001000, -91.001000 29.999000)))');
  const ring = Array.from({ length: 1001 }, (_, i) => [-91 + 0.001 * Math.cos(i / 1000 * 2 * Math.PI), 30 + 0.001 * Math.sin(i / 1000 * 2 * Math.PI)]);
  ring[1000] = ring[0];
  const wkt = la.parcelWkt({ type: 'Polygon', coordinates: [ring] });
  const points = wkt.match(/-?\d+\.\d+ -?\d+\.\d+/g);
  assert.ok(points.length <= 170, `generalized to ${points.length} vertices`);
  assert.equal(points[0], points[points.length - 1], 'ring stays closed');
});

test('EBR tax roll: components summed per year (matches the parcel layer), impossible years dropped, transfers deduplicated', () => {
  const p = load('app/land-intelligence/louisiana-property.ts', {});
  const rows = [
    { tax_year: '2025', assessment_status: 'AC', fair_market_val: '200000', total_value: '20000', homestead_exemption: '7500', taxpayer_val: '12500', transfer_date: '2019-04-02T00:00:00.000', instrument_type: 'CASH SALE', conv_instrument_no: '1234', structure_use: 'SINGLE FAMILY', vacant_lot_yn: 'N' },
    { tax_year: '2025', assessment_status: 'AC', fair_market_val: '200000', total_value: '20000', homestead_exemption: '7500', taxpayer_val: '12500', transfer_date: '2019-04-02T00:00:00.000', instrument_type: 'CASH SALE', conv_instrument_no: '1234' },
    { tax_year: '2024', fair_market_val: '180000', total_value: '18000', transfer_date: '2019-04-02T00:00:00.000', instrument_type: 'CASH SALE', conv_instrument_no: '1234' },
    { tax_year: '2031', fair_market_val: '1' }, { tax_year: 'x' }, { tax_year: '2023', fair_market_val: '-5' },
  ];
  const h = p.ebrHistory(rows, 2026);
  // Two 2025 component rows (for example improvement and lot) sum; live check: sums equalled SUM_ASSESSED_VALUE 13 of 13.
  assert.deepEqual(json(h.values.map((v) => [v.year, v.fairMarket, v.assessed, v.homestead, v.rows])), [[2025, 400000, 40000, 15000, 2], [2024, 180000, 18000, null, 1]]);
  assert.equal(h.dropped, 3);
  assert.deepEqual(json(h.transfers), [{ date: '2019-04-02', instrument: 'CASH SALE', reference: 'Instrument 1234', price: null, verified: null }]);
  assert.equal(h.values[0].vacant, false);
});

test('Tangipahoa assessment: placeholder prices and future tax years are dropped, verified flag and tax-sale flag kept', () => {
  const p = load('app/land-intelligence/louisiana-property.ts', {});
  assert.equal(p.placeholderPrice(99999900), true);
  assert.equal(p.placeholderPrice(999999), true);
  assert.equal(p.placeholderPrice(1111111), true);
  assert.equal(p.placeholderPrice(245000), false);
  assert.equal(p.placeholderPrice(null), false);
  const h = p.tangipahoaHistory([
    { tax_year: 2028, transfer_date: '1997-01-23', purchase_price: 99999900, Verified: 'N', instr_type: 'CASH DEED', tax_sale: 'N' },
    { tax_year: 2025, transfer_date: '2021-06-01', purchase_price: 185000, Verified: 'Y', instr_type: 'CASH DEED', instru_no: '889', conv_book: '12', conv_folio: '34', tax_sale: 'N' },
  ], 2026);
  assert.equal(h.dropped, 2, 'one future tax year and one placeholder price');
  assert.deepEqual(json(h.transfers.map((t) => [t.date, t.price, t.verified, t.note ?? ''])), [['1997-01-23', null, false, 'the recorded price is a placeholder, so it is not shown'], ['2021-06-01', 185000, true, '']]);
  assert.equal(h.transfers[1].reference, 'Instrument 889 · Book 12 / folio 34');
});

test('NFIP claims: tract totals only, impossible rows dropped, worded as area history, 2010 and 2020 tracts reported apart', async () => {
  const imp = await import(require('node:url').pathToFileURL(path.resolve('app/land-intelligence/nfip-import.mjs')).href);
  const tracts = {};
  assert.equal(imp.addClaim(tracts, { censusGeoid: '220871234001', yearOfLoss: 2005, amountPaidOnBuildingClaim: 100000, amountPaidOnContentsClaim: 20000 }, 2026), true);
  assert.equal(imp.addClaim(tracts, { censusGeoid: '220871234002', yearOfLoss: 2021, amountPaidOnBuildingClaim: 5000 }, 2026), true);
  assert.equal(imp.addClaim(tracts, { censusGeoid: '481234567890', yearOfLoss: 2021 }, 2026), false, 'not Louisiana');
  assert.equal(imp.addClaim(tracts, { censusGeoid: null, yearOfLoss: 2021 }, 2026), false, 'no tract');
  assert.equal(imp.addClaim(tracts, { censusGeoid: '220871234001', yearOfLoss: 2031 }, 2026), false, 'future year');
  assert.deepEqual(imp.compactTract(tracts['22087123400']), [2, 125000, 2005, 2021, 1, 2021, 1]);
  const nfip = load('app/api/land-intelligence/parcel-inspection/louisiana-nfip.ts', {});
  const snapshot = { asOf: '2026-11-16', tracts: { '22087030700': [50, 4000000, 1978, 2021, 3, 2005, 40], '22087030800': [7, 90000, 2008, 2024, 2, 2016, 3] } };
  const group = await nfip.nfipTractGroup(square(-89.96, 29.94), undefined, async () => snapshot, async () => ({ tract: { fips: '22087030800' } }), async () => '22087030700');
  assert.equal(group.status, 'found');
  assert.equal(group.findings.length, 2);
  assert.ok(group.findings.every((f) => f.informational && /not this property/.test(f.detail)));
  assert.match(group.findings[1].name, /2010 tract boundary/);
  assert.match(group.note, /not added together/);
  assert.match(group.note, /not claims on this property/);
  const missing = await nfip.nfipTractGroup(square(-89.96, 29.94), undefined, async () => null, async () => null, async () => '');
  assert.equal(missing.status, 'unavailable');
});

test('market bundles: Louisiana listing and HMDA files load by state; Colorado defaults unchanged', () => {
  const m = load('app/land-intelligence/market-data.ts', {});
  assert.deepEqual(json(m.MARKET_FILE_STATES), { '08': 'co', '22': 'la' });
  const bundle = { state: '22', years: [2025, 2024], filter: 'f', minSales: 5, byYear: { 2025: { state: { n: 10, median: 265000 }, counties: { 22033: { n: 9, median: 250000 } }, tracts: {} }, 2024: { state: { n: 9 }, counties: {}, tracts: {} } } };
  assert.equal(m.hmdaFor(bundle, '', '22033').county.median, 250000);
  assert.equal(m.hmdaFor(bundle, '', '08001'), null, 'a Louisiana bundle never answers for a Colorado county');
  assert.equal(m.hmdaFor({ ...bundle, state: undefined }, '', '08001').county, null, 'legacy Colorado bundles still default to 08');
});

test('nearby lines and polygons are measured only when a group opts in; existing callers keep intersect-only matching', () => {
  const sm = load('app/api/land-intelligence/parcel-inspection/spatial-match.ts');
  const parcel = square(-91.0, 30.0, 0.0002);
  // A road centreline about 20 m east of the parcel edge.
  const road = { type: 'LineString', coordinates: [[-90.99960, 29.9990], [-90.99960, 30.0010]] };
  assert.equal(sm.spatialRelation(road, parcel, 30), null, 'default: a line that misses the parcel is dropped');
  const near = sm.spatialRelation(road, parcel, 30, true);
  assert.equal(near.relationship, 'nearby');
  assert.ok(near.distanceMeters >= 15 && near.distanceMeters <= 25, String(near.distanceMeters));
  assert.equal(sm.spatialRelation(road, parcel, 10, true), null, 'outside the radius');
  const area = { type: 'Polygon', coordinates: [[[-90.9990, 29.9990], [-90.9980, 29.9990], [-90.9980, 30.0010], [-90.9990, 30.0010], [-90.9990, 29.9990]]] };
  // polygon-clipping rejects arrays from this vm realm (known harness gotcha), so the polygon distance is checked directly.
  const gap = sm.linesToParcelMeters(area.coordinates, parcel);
  assert.ok(gap > 70 && gap < 85, String(gap));
  assert.equal(sm.spatialRelation(area, parcel, 150), null, 'default polygon behaviour unchanged (Colorado undermined areas)');
  assert.equal(sm.spatialRelation({ type: 'LineString', coordinates: [[-91.001, 30.0], [-90.999, 30.0]] }, parcel, 30, true).relationship, 'intersects', 'crossing lines still intersect');
});

test('breaker and concurrency are per provider: two organisations on one ArcGIS Online host are independent', () => {
  const q = load('app/api/land-intelligence/parcel-inspection/arcgis-query.ts');
  q.resetHostBreaker();
  const karst = 'https://services5.arcgis.com/njRHYVhl2CMXMsap/arcgis/rest/services/CONUS_Karst/FeatureServer/1';
  const other = 'https://services5.arcgis.com/NaE1rjvJf3JdTAkI/arcgis/rest/services/Tax_Parcels/FeatureServer/5';
  assert.equal(q.hostOf(karst), 'services5.arcgis.com/njRHYVhl2CMXMsap');
  assert.equal(q.hostOf('https://tiles.arcgis.com/tiles/C8EMgrsFcRFL6LrL/arcgis/rest/services/x/MapServer'), 'tiles.arcgis.com/C8EMgrsFcRFL6LrL');
  assert.equal(q.hostOf('https://maps.brla.gov/gis/rest/services/Cadastral/Tax_Parcel/MapServer/0'), 'maps.brla.gov/cadastral/tax_parcel');
  // L3: self-hosted servers are keyed by service, so a slow NHD does not skip WBD on the same host.
  assert.notEqual(q.hostOf('https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/6'), q.hostOf('https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/6'));
  assert.equal(q.hostOf('https://data.brla.gov/resource/7fq7-8j7r.json?x=1'), 'data.brla.gov/7fq7-8j7r', 'Socrata: keyed by dataset');
  const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' });
  q.noteHostFailure(karst, timeout, false, 0); q.noteHostFailure(karst, timeout, false, 0);
  assert.equal(q.hostSkipped(karst, 1), true);
  assert.equal(q.hostSkipped(other, 1), false, 'another organisation on services5 is unaffected');
  assert.ok(q.PER_HOST >= 4 && q.GLOBAL >= q.PER_HOST);
  q.resetHostBreaker();
});
