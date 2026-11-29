// Parcel map colors: land-use wording and Colorado assessor codes → color class, zoning fallback, and the fill-in
// for counties whose statewide records carry no land use (Boulder account type; El Paso only with local approval).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, env = {}) {
  const abs = path.resolve(file), exports = {};
  const requireLocal = (name) => name.startsWith('node:') ? require(name) : name.startsWith('@/') || name.startsWith('.') ? load(name.startsWith('@/') ? name.slice(2) + '.ts' : path.resolve(path.dirname(abs), name) + '.ts', env) : require(name);
  const { outputText } = ts.transpileModule(fs.readFileSync(abs, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  vm.runInNewContext(outputText, { exports, require: requireLocal, process: { env, cwd: () => process.cwd() }, URL, URLSearchParams, AbortSignal, Date, Map, Set, Math, Number, String, Array, Object, JSON, Promise, Error, Buffer, RegExp }, { filename: abs });
  return exports;
}
const sources = load('app/land-intelligence/parcel-sources.ts');
const classify = load('app/land-intelligence/parcel-classify.ts');

test('land-use wording from the county feeds maps to the right color class', () => {
  const cases = {
    'Condo, Res: Attached': 'residential', Townhomes: 'residential', 'Duplex: Two Family': 'residential', 'Multiple Unit': 'residential', 'SFR Grade C': 'residential',
    'AFFORDABLE RES': 'residential', 'RESIDENT LAND': 'residential', 'VACANT RESIDENTIAL LOTS': 'vacant', 'Vacant Land': 'vacant', 'MINOR STRUCT/VL': 'vacant',
    Exempt: 'public', 'Partial Exempt': 'public', College: 'public', 'COUNTY JAIL': 'public', 'General Restaurant': 'commercial', 'Golf Courses': 'commercial', Banks: 'commercial',
    'AG WITH NON-INTEGRAL RES': 'agricultural', 'Forest Land': 'agricultural', 'GRAZING - 30 ACRES PER ANIMAL UNIT': 'agricultural', 'Natural Rsrc': 'industrial',
    'Single Family Residential': 'residential', Forestry: 'other', Resort: 'other', '60B': 'other',
  };
  for (const [use, expected] of Object.entries(cases)) assert.equal(sources.parcelCategory(use, ''), expected, use);
});

test('Colorado 4-digit assessor codes classify by their first digit; 2-digit codes keep the old rule', () => {
  assert.equal(sources.assessorCodeCategory('1112'), 'residential');
  assert.equal(sources.assessorCodeCategory('0100'), 'vacant');
  assert.equal(sources.assessorCodeCategory('2135'), 'commercial');
  assert.equal(sources.assessorCodeCategory('3115'), 'industrial');
  assert.equal(sources.assessorCodeCategory('4144'), 'agricultural');
  assert.equal(sources.assessorCodeCategory('9149'), 'public');
  assert.equal(sources.assessorCodeCategory('70E'), null);
  assert.equal(sources.parcelCategory('11', ''), 'residential');
  assert.equal(sources.parcelCategory('21', ''), 'other');
});

test('zoning text fills in only when the land use is unclassifiable', () => {
  assert.equal(sources.parcelCategory('70E', '', 'RR, Rural Residential'), 'residential');
  assert.equal(sources.parcelCategory('', '', 'I-2 Heavy Industrial'), 'industrial');
  assert.equal(sources.parcelCategory('Commercial', '', 'RR, Rural Residential'), 'commercial', 'a real land use wins over zoning');
  assert.equal(sources.parcelCategory('', '', 'PUD'), 'other');
  assert.ok(sources.PARCEL_CATEGORIES.some((item) => item.id === 'vacant'), 'the map key lists vacant land');
});

test('Boulder parcels without a land use get the County account type; only ParcelNo and AcctType are requested', async () => {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, body: String(init.body) });
    return { ok: true, json: async () => ({ features: [
      { attributes: { ParcelNo: '119726409007', AcctType: 'IMP ONLY' } },
      { attributes: { ParcelNo: '119726409007', AcctType: 'RESIDENTIAL CONDO' } },
      { attributes: { ParcelNo: '146300000001', AcctType: 'VACANT LAND' } },
      { attributes: { ParcelNo: '146300000002', AcctType: 'POSS INTEREST' } },
    ] }) };
  };
  const features = [
    { properties: { state: 'Colorado', county: 'Boulder', id: '119726409007', landUse: '', category: 'other' } },
    { properties: { state: 'Colorado', county: 'Boulder', id: '146300000001', landUse: '', category: 'other' } },
    { properties: { state: 'Colorado', county: 'Boulder', id: '146300000002', landUse: '', category: 'other' } },
    { properties: { state: 'Colorado', county: 'Weld', id: '146935000022', landUse: '', category: 'other' } },
    { properties: { state: 'Colorado', county: 'Boulder', id: '146300000003', landUse: 'Commercial', category: 'commercial' } },
  ];
  await classify.fillParcelCategories(features, fetcher);
  assert.equal(calls.length, 1, 'one batched query; Weld and already-classified parcels are not looked up');
  const body = new URLSearchParams(calls[0].body);
  assert.equal(body.get('outFields'), 'ParcelNo,AcctType', 'no owner or mailing fields');
  assert.match(body.get('where'), /^ParcelNo IN \('119726409007','146300000001','146300000002'\)$/);
  assert.deepEqual(features.map((f) => f.properties.category), ['residential', 'vacant', 'other', 'other', 'commercial']);
  assert.equal(features[0].properties.landUse, 'Residential Condo');
  assert.match(features[0].properties.categorySource, /CC BY 4\.0/);
});

test('El Paso parcels stay unclassified without the local approval flag, and a failed Boulder lookup keeps gray', async () => {
  const features = [
    { properties: { state: 'Colorado', county: 'El Paso', id: '5331106089', landUse: '', category: 'other' } },
    { properties: { state: 'Colorado', county: 'Boulder', id: '119726409007', landUse: '', category: 'other' } },
  ];
  await classify.fillParcelCategories(features, async () => { throw new Error('offline'); });
  assert.deepEqual(features.map((f) => f.properties.category), ['other', 'other']);
  assert.equal(features[0].properties.categorySource, undefined);
});
