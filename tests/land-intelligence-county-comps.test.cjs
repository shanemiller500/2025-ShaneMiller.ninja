// R4: open-data comparables (Adams, Douglas, Denver): profiles, sale joins, backtest/calibration, live subject lookup.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, fetchMock) {
  const abs = path.resolve(file), exports = {};
  const requireLocal = (name) => name.startsWith('node:') ? require(name) : name === 'next/server'
    ? { NextResponse: { json: (body, options = {}) => ({ body, status: options.status ?? 200 }) } }
    : name.startsWith('@/') || name.startsWith('.') ? load(name.startsWith('@/') ? name.slice(2) + '.ts' : path.resolve(path.dirname(abs), name) + '.ts', fetchMock) : require(name);
  const { outputText } = ts.transpileModule(fs.readFileSync(abs, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  vm.runInNewContext(outputText, { exports, require: requireLocal, fetch: fetchMock, process: { env: {}, cwd: () => process.cwd() }, URL, URLSearchParams, AbortSignal, Date, Map, Set, Math, Number, String, Array, Object, JSON, Promise, Error, Buffer }, { filename: abs });
  return exports;
}
const plain = (value) => JSON.parse(JSON.stringify(value));
const importer = import(path.resolve('app/land-intelligence/county-comps-import.mjs').replace(/\\/g, '/').replace(/^([A-Za-z]):/, 'file:///$1:'));
const classify = load('app/land-intelligence/county-comps-classify.ts');
const ms = (iso) => Date.parse(`${iso}T00:00:00Z`);

test('building profiles: one residential building, out buildings ignored, county area fields', () => {
  const adams = plain(classify.buildingProfile('adams', [{ proptype: 'Residential', sf: 2064, yrblt: 1995, bedrooms: 3 }, { proptype: 'Out Building', sf: 400 }]));
  assert.deepEqual(adams.profile, { type: 'Single-family', basis: 'building', units: 2064, yearBuilt: 1995, bedrooms: 3 });
  assert.match(classify.buildingProfile('adams', [{ proptype: 'Residential', sf: 2000 }, { proptype: 'Residential', sf: 900 }]).reason, /2 main buildings/);
  assert.match(classify.buildingProfile('adams', [{ proptype: 'Commercial', sf: 9000 }]).reason, /different type/);
  assert.match(classify.buildingProfile('douglas', [{ PROPERTY_TYPE_CODE: 'Residential', IMPROVEMENT_SF: 2500, COMPLETION_PERCENT: 60 }]).reason, /not yet complete/);
  assert.equal(classify.buildingProfile('douglas', [{ PROPERTY_TYPE_CODE: 'Townhouse', IMPROVEMENT_SF: 1500, BUILT_YEAR: '2016', COMPLETION_PERCENT: 100 }]).profile.type, 'Townhouse');
  assert.equal(classify.buildingProfile('denver', [{ D_CLASS_CN: 'SFR Grade C', AREA_ABG: 1484, CCYRBLT: 2021 }]).profile.units, 1484);
  assert.equal(classify.buildingProfile('denver', [{ D_CLASS_CN: 'RESIDENTIAL-CONDOMINIUM', AREA_ABG: 900 }]).profile.type, 'Condo');
  assert.match(classify.buildingProfile('denver', [{ D_CLASS_CN: 'SFR Grade C', AREA_ABG: 0 }]).reason, /no usable above-grade/);
  assert.deepEqual(plain(classify.landProfile({ VACANT_FLAG: 'Y', TOTAL_NET_ACRES: 2 })).profile, { type: 'Vacant land', basis: 'land', units: 87120, yearBuilt: null, bedrooms: null });
  assert.equal(classify.denverKey('0003110010000'), '3110010000');
  assert.deepEqual(plain(classify.lngLat('-104.76420023,39.48812587')), [-104.7642, 39.488126]);
  assert.equal(classify.lngLat('0,0'), null);
});

test('sales: multi-parcel deeds and out-of-window dates dropped; lot sales before the house was built excluded', async () => {
  const { normaliseSales, compRows, ringCentroid } = await importer;
  const sales = normaliseSales('adams', [
    { parcelnb: 'P1', areaid: '1180', saledt: ms('2025-05-01'), salep: 500000, deedtype: 'SWD', recptno: 'R1' },
    { parcelnb: 'P2', saledt: ms('2025-05-02'), salep: 9000000, deedtype: 'SWD', recptno: 'R2' },
    { parcelnb: 'P3', saledt: ms('2025-05-02'), salep: 9000000, deedtype: 'SWD', recptno: 'R2' },
    { parcelnb: 'P4', saledt: ms('2029-06-19'), salep: 400000, deedtype: 'WD', recptno: 'R4' },
    { parcelnb: 'P5', saledt: ms('2015-01-01'), salep: 150000, deedtype: 'WD', recptno: 'R5' },
  ], '2021-11-29', '2026-11-29');
  assert.deepEqual(sales.map((sale) => sale.key), ['P1', 'P5'].filter((key) => key !== 'P5'));
  const lot = normaliseSales('adams', [{ parcelnb: 'P6', saledt: ms('2022-03-01'), salep: 120000, deedtype: 'SWD', recptno: 'R6' }], '2021-11-29', '2026-11-29');
  const { rows, skipped } = compRows('adams', [...sales, ...lot], [
    { parcelnb: 'P1', proptype: 'Residential', sf: 2000, yrblt: 1990, bedrooms: 3 },
    { parcelnb: 'P6', proptype: 'Residential', sf: 2400, yrblt: 2023 },
  ], [{ PARCELNB: 'P1', CONCATADDR1: '1 A ST', LOCCITY: 'THORNTON', __centroid: [-104.95, 39.9] }]);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].type, rows[0].units, rows[0].neighborhood, rows[0].siteAddress, rows[0].point], ['Single-family', 2000, '1180', '1 A ST', [-104.95, 39.9]]);
  assert.equal(skipped['sold before the house was built'], 1);
  assert.deepEqual(ringCentroid([[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]]), [1, 1]);
});

test('backtest: values recent sales only from earlier ones and calibrates when the holdout passes', async () => {
  const { backtest } = await importer;
  // A tidy synthetic market: $300/sq ft everywhere, ±4% noise, so nearly every holdout sale lands inside its band.
  const rows = [];
  for (let i = 0; i < 1600; i++) {
    const units = 1500 + (i % 9) * 100, noise = 1 + (((i * 37) % 9) - 4) / 100;
    const month = String(1 + (i % 12)).padStart(2, '0'), year = 2022 + Math.floor(i / 400);
    rows.push({ folio: `F${i}`, account: `F${i}`, date: `${year}-${month}-15`, price: Math.round(units * 300 * noise), reception: `R${i}`, deedType: 'Warranty deed', siteAddress: '', city: '', neighborhood: 'N1', subdivision: '', type: 'Single-family', basis: 'building', units, landSqft: null, yearBuilt: 2000, effectiveYear: null, bedrooms: 3, quality: '', point: [-104.9 + (i % 40) * 0.001, 39.6 + Math.floor(i / 40) * 0.0005], changedAfterSale: false });
  }
  const { summary, calibration } = plain(backtest(rows, '2025-12-31'));
  assert.ok(summary.valued > 300, 'recent sales were valued');
  assert.ok(summary.medianAbsError < 0.05, `synthetic error is small (${summary.medianAbsError})`);
  assert.ok(calibration, 'a passing holdout publishes a calibration');
  assert.ok(calibration.bands.high[0] < 0 && calibration.bands.high[1] > 0);
  for (const [wide, narrow] of [['low', 'medium'], ['medium', 'high']]) {
    if (!summary.byConfidence[wide].pooledBand) continue;
    assert.ok(calibration.bands[wide][0] <= calibration.bands[narrow][0] && calibration.bands[wide][1] >= calibration.bands[narrow][1], `${wide} band (pooled) is at least as wide as ${narrow}`);
  }
  // Prices unrelated to size or place: comparables cannot predict them, so no calibrated range may be published.
  const noisy = rows.map((row, i) => ({ ...row, price: 100000 + ((i * 7919) % 1900) * 1000 }));
  assert.equal(plain(backtest(noisy, '2025-12-31')).calibration, null, 'a method that misses badly gets no calibrated range');
});

test('built indexes exist for all three counties with their backtest and licence', () => {
  for (const id of ['adams', 'douglas', 'denver']) {
    const file = `data/land-intelligence/comps/${id}.json.gz`;
    assert.ok(fs.existsSync(file), `${file} built`);
    const index = JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(file)).toString('utf8'));
    assert.ok(index.rows.length > 5000, `${id} has comparable rows`);
    assert.match(index.licence, /^CC BY/);
    assert.ok(index.backtest.valued > 500, `${id} backtest valued sales`);
    assert.ok(index.rows.every((row) => !('grantor' in row) && !('grantee' in row)), 'no party names stored');
  }
});

test('live subject lookup: Douglas account building, and a vacant Douglas lot as land', async () => {
  const calls = [];
  const fetchMock = async (url, options) => {
    const where = new URLSearchParams(options.body).get('where'); calls.push([String(url).split('/').slice(-2).join('/'), where]);
    const features = String(url).includes('FeatureServer/8') ? (where.includes('R0001') ? [{ attributes: { ACCOUNT_NO: 'R0001', PROPERTY_TYPE_CODE: 'Residential', IMPROVEMENT_SF: 2500, BUILT_YEAR: '2005', COMPLETION_PERCENT: 100 } }] : [{ attributes: { PROPERTY_TYPE_CODE: 'Out Building', IMPROVEMENT_SF: 300 } }])
      : [{ attributes: { VACANT_FLAG: where.includes('R0002') ? 'Y' : 'N', TOTAL_NET_ACRES: 1, NEIGHBORHOOD_CODE_EXT: ' 100-01', Location: '-104.9,39.5' } }];
    return { ok: true, json: async () => ({ features }) };
  };
  const comps = load('app/land-intelligence/county-comps.ts', fetchMock);
  const home = plain(await comps.subjectProfile('douglas', 'R0001'));
  assert.deepEqual([home.profile.type, home.profile.units, home.neighborhood, home.point], ['Single-family', 2500, '100-01', [-104.9, 39.5]]);
  const lot = plain(await comps.subjectProfile('douglas', 'R0002'));
  assert.deepEqual([lot.profile.type, lot.profile.basis, lot.profile.units], ['Vacant land', 'land', 43560]);
  assert.equal(comps.subjectKey('douglas', { accountNumber: 'r0625127', parcel: { id: '1' } }), 'R0625127');
  assert.equal(comps.subjectKey('douglas', { accountNumber: 'R0001', parcel: { id: '1' } }), '', 'Douglas accounts are a letter and 5–9 digits');
  assert.equal(comps.subjectKey('denver', { parcel: { id: "1' OR 1=1" } }), '', 'keys are validated before a where clause');
  assert.equal(comps.countyCompId('Denver'), 'denver');
  assert.equal(comps.countyCompId('Mesa'), null);
});

test('route sends Adams, Douglas and Denver parcels to the county comparables', () => {
  const route = fs.readFileSync('app/api/land-intelligence/comparables/route.ts', 'utf8');
  assert.match(route, /countyComparables\(county, detail/);
  const sections = load('app/land-intelligence/inspection-sections.ts');
  const adams = plain(sections.coverageProfile('Colorado', 'Adams')).find((row) => row.family === 'comparables');
  assert.equal(adams.level, 'yes');
  assert.match(adams.note, /Rule-based county sales/);
});
