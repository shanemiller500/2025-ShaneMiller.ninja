// R3: HMDA home-purchase prices by tract/county and HUD Fair Market Rents without a token.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, fetchMock, env = {}) {
  const abs = path.resolve(file), exports = {};
  const requireLocal = (name) => name.startsWith('node:') ? require(name) : name.startsWith('@/') || name.startsWith('.') ? load(name.startsWith('@/') ? name.slice(2) + '.ts' : path.resolve(path.dirname(abs), name) + '.ts', fetchMock, env) : require(name);
  const { outputText } = ts.transpileModule(fs.readFileSync(abs, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  vm.runInNewContext(outputText, { exports, require: requireLocal, fetch: fetchMock, process: { env, cwd: () => process.cwd() }, URL, URLSearchParams, AbortSignal, Date, Map, Set, Math, Number, String, Array, Object, JSON, Promise, Error, Buffer }, { filename: abs });
  return exports;
}
const plain = (value) => JSON.parse(JSON.stringify(value));
const importer = import(path.resolve('app/land-intelligence/hmda-import.mjs').replace(/\\/g, '/').replace(/^([A-Za-z]):/, 'file:///$1:'));
const HEADER = ['action_taken', 'loan_purpose', 'lien_status', 'occupancy_type', 'total_units', 'construction_method', 'business_or_commercial_purpose', 'property_value', 'loan_amount', 'census_tract'];
const row = (overrides = {}) => HEADER.map((name) => String({ action_taken: 1, loan_purpose: 1, lien_status: 1, occupancy_type: 1, total_units: 1, construction_method: 1, business_or_commercial_purpose: 2, property_value: 475000, loan_amount: 425000, census_tract: '08041000100', ...overrides }[name]));

test('only first-lien purchases of owner-occupied single site-built homes are kept', async () => {
  const { purchaseRow } = await importer;
  assert.deepEqual(purchaseRow(HEADER, row()), { tract: '08041000100', county: '08041', value: 475000, loan: 425000 });
  for (const [field, value] of [['lien_status', 2], ['occupancy_type', 3], ['total_units', 2], ['construction_method', 2], ['business_or_commercial_purpose', 1], ['property_value', 'Exempt'], ['property_value', 5000], ['census_tract', 'NA'], ['loan_purpose', 31]])
    assert.equal(purchaseRow(HEADER, row({ [field]: value })), null, `${field}=${value} is excluded`);
});

test('tract and county summaries need five purchases for a median', async () => {
  const { aggregate } = await importer;
  const rows = [400000, 450000, 500000, 550000, 600000].map((value) => ({ tract: '08041000100', county: '08041', value, loan: value * 0.9 }));
  rows.push({ tract: '08041000200', county: '08041', value: 900000, loan: 800000 });
  const out = plain(aggregate(rows));
  assert.deepEqual(out.tracts['08041000100'], { n: 5, median: 500000, p25: 450000, p75: 550000, medianLoan: 450000 });
  assert.deepEqual(out.tracts['08041000200'], { n: 1 }, 'a tract with one purchase reports a count only');
  assert.equal(out.counties['08041'].n, 6);
});

test('the imported file covers every Colorado county for two years', () => {
  const bundle = JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync('data/land-intelligence/market/co-hmda.json.gz')).toString('utf8'));
  assert.equal(bundle.years.length, 2);
  const latest = bundle.byYear[bundle.years[0]];
  assert.equal(Object.keys(latest.counties).length, 64);
  assert.ok(latest.state.n > 50000);
  assert.ok(Object.values(latest.tracts).filter((t) => t.median).length > 1000);
});

test('market context: HMDA for Colorado points only; HUD rents from the public layer without a token', async () => {
  const data = load('app/land-intelligence/market-data.ts', async () => ({ ok: true, json: async () => ({ features: [{ attributes: { FMR_AREANAME: 'Denver-Aurora-Centennial, CO MSA', FMR_0BDR: 1643, FMR_1BDR: 1754, FMR_2BDR: 2089, FMR_3BDR: 2734, FMR_4BDR: 3049 } }] }) }));
  const bundle = { years: [2025, 2024], minSales: 5, filter: 'x', byYear: { 2025: { state: { n: 10, median: 545000 }, counties: { '08031': { n: 9, median: 595000 } }, tracts: { '08031000100': { n: 7, median: 610000 } } }, 2024: { state: { n: 9, median: 545000 }, counties: {}, tracts: {} } } };
  const h = plain(data.hmdaFor(bundle, '08031000100', '08031'));
  assert.deepEqual([h.year, h.tract.median, h.county.median, h.tractPrior], [2025, 610000, 595000, null]);
  assert.equal(data.hmdaFor(bundle, '49035000100', '49035'), null);
  const fmr = plain(await data.hudFmr('08031', '80202', [-104.99, 39.74]));
  assert.equal(fmr.status, 'ready');
  assert.deepEqual([fmr.data.areaName, fmr.data.rents[2].rent, fmr.data.smallArea], ['Denver-Aurora-Centennial, CO MSA', 2089, false]);
  assert.equal(plain(await data.hudFmr('08031', '80202')).status, 'not_configured', 'without a point or token there is nothing to look up');
});

test('HMDA tract layer classes', () => {
  const layers = load('app/land-intelligence/market-layers.ts');
  const def = layers.MARKET_LAYERS['market-hmda'];
  assert.equal(def.level, 'tract');
  assert.deepEqual([300000, 425000, 535000, 705000, 3945000].map((value) => layers.classOf(def, value)), [0, 1, 2, 2, 3]);
});
