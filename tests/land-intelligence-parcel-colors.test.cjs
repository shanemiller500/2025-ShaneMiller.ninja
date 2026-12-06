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

test('state land-use codes decode to a readable use and a colour (WA, WI, NC, FL, CO wording)', () => {
  assert.deepEqual({ ...sources.washingtonUse('11') }, { label: 'Single family home (WA DOR 11)', category: 'residential' });
  assert.equal(sources.washingtonUse('63').category, 'commercial');
  assert.equal(sources.washingtonUse('46').category, 'commercial');
  assert.equal(sources.washingtonUse('68').category, 'public');
  assert.equal(sources.washingtonUse('91').category, 'vacant');
  assert.equal(sources.washingtonUse('93').category, 'other', 'water stays unclassified');
  assert.equal(sources.washingtonUse('77').label, 'WA DOR code 77');
  assert.equal(sources.wisconsinUse('1').category, 'residential');
  assert.equal(sources.wisconsinUse('1,4').category, 'residential', 'a farm with a home takes the more built-up class');
  assert.equal(sources.wisconsinUse('X3').category, 'public');
  assert.equal(sources.wisconsinUse('5').category, 'vacant');
  assert.equal(sources.wisconsinUse('5M,6').category, 'agricultural');
  assert.equal(sources.wisconsinUse('Q').category, 'other');
  assert.deepEqual({ ...sources.northCarolinaUse('RHS', 'R', 'SINGLFAM') }, { label: 'Residential home site (SINGLFAM)', category: 'residential' });
  assert.equal(sources.northCarolinaUse('XMT', 'E', '').category, 'public');
  assert.equal(sources.northCarolinaUse('HOA', 'I', '').category, 'other');
  const nc = { '1.01-SFD Dwelling': 'residential', 'SFR BEACH': 'residential', 'MANU/HOME/DW': 'residential', 'COMM': 'commercial', 'GOV OWNED': 'public', 'C100-COMMERC': 'commercial',
    'VACANT RURAL': 'vacant', 'FARM DEFERRED': 'agricultural', 'OFFICE CONDOMINIUM': 'commercial', 'WAREHOUSE CONDOMINIUM': 'industrial', 'CONDOMINIUM': 'residential', 'INDUSTRIAL WAREHOUSE': 'industrial', 'Improved': 'other' };
  for (const [desc, expected] of Object.entries(nc)) assert.equal(sources.northCarolinaUse('', desc, '').category, expected, desc);
  assert.equal(sources.northCarolinaUse('', 'Improved', '13-353-Retail Store').category, 'commercial', 'second use field when the first says nothing');
  assert.equal(sources.floridaCategory('071'), 'public');
  assert.equal(sources.floridaCategory('091'), 'industrial');
  assert.equal(sources.floridaCategory('099'), 'vacant');
  assert.equal(sources.floridaCategory('001'), null);
  assert.equal(sources.parcelCategory('Multi-Fam 4-8', ''), 'residential');
  assert.equal(sources.parcelCategory('Multi 9 - Up', ''), 'residential');
  assert.equal(sources.parcelCategory('Institutional (DOR 071)', ''), 'public');
});

test('statewide records carry the decoded use; Utah stays grey for the building-use step', () => {
  const wa = sources.normalizeParcel(sources.PARCEL_SOURCES.find((s) => s.id === 'wa'), { PARCEL_ID_NR: '1', COUNTY_NM: 'King', LANDUSE_CD: '58' });
  assert.equal(wa.landUse, 'Eating and drinking (WA DOR 58)');
  assert.equal(wa.category, 'commercial');
  const wi = sources.normalizeParcel(sources.PARCEL_SOURCES.find((s) => s.id === 'wi'), { PARCELID: '1', CONAME: 'DANE', PROPCLASS: '2' });
  assert.equal(wi.category, 'commercial');
  const nc = sources.normalizeParcel(sources.PARCEL_SOURCES.find((s) => s.id === 'nc'), { parno: '1', cntyname: 'Wake', parusecode: 'IND', parusedesc: 'D', parusedsc2: 'WAREHSE' });
  assert.equal(nc.category, 'industrial');
  assert.match(sources.PARCEL_SOURCES.find((s) => s.id === 'nc').fields, /parusecode,parusedesc,parusedsc2/);
  const ut = sources.normalizeParcel(sources.PARCEL_SOURCES.find((s) => s.id === 'ut'), { PARCEL_ID: '1', County: 'Utah', OWN_TYPE: 'Private' });
  assert.equal(ut.category, 'other');
  assert.equal(ut.categorySource, undefined);
});

test('Utah parcels take the county property class and market value from UGRC LIR parcels; only class, value and acres are read', async () => {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, body: String(init.body) });
    return { ok: true, json: async () => ({ features: [
      { attributes: { PARCEL_ID: '15012510030000', PROP_CLASS: 'Commercial - Office Space', TOTAL_MKT_VALUE: 2000000, PARCEL_ACRES: 0.5 } },
      { attributes: { PARCEL_ID: '15012510040000', PROP_CLASS: 'Commercial - Apartment & Condo' } },
      { attributes: { PARCEL_ID: '15012520070000', PROP_CLASS: 'Tax Exempt - Government', TOTAL_MKT_VALUE: 900000, PARCEL_ACRES: null } },
      { attributes: { PARCEL_ID: '15012540030000', PROP_CLASS: 'Residential', TOTAL_MKT_VALUE: 450000, PARCEL_ACRES: 0.25 } },
      { attributes: { PARCEL_ID: '15012540020000', PROP_CLASS: 'Unknown' } },
    ] }) };
  };
  const p = (id, extra = {}) => ({ properties: { state: 'Utah', county: 'SaltLake', id, landUse: '', category: 'other', ...extra } });
  const features = [p('15012510030000'), p('15012510040000'), p('15012520070000'), p('15012540020000'), p('15012540030000', { category: 'public' }), p('1', { county: 'Nowhere' })];
  await classify.fillParcelCategories(features, fetcher);
  assert.equal(calls.length, 1, 'one batched query for the county; unknown counties and classified parcels are skipped');
  assert.match(calls[0].url, /Parcels_SaltLake_LIR\/FeatureServer\/0\/query$/);
  assert.equal(new URLSearchParams(calls[0].body).get('outFields'), 'PARCEL_ID,PROP_CLASS,TOTAL_MKT_VALUE,PARCEL_ACRES', 'no owner or mailing fields');
  assert.deepEqual(features.map((f) => f.properties.category), ['commercial', 'residential', 'public', 'other', 'public', 'other']);
  assert.match(features[0].properties.categorySource, /UGRC LIR/);
  assert.equal(features[0].properties.landUse, 'Commercial - Office Space');
  assert.equal(features[3].properties.categorySource, undefined, '"Unknown" leaves the parcel for the building-use step');
  // Value per acre for "Parcel value per acre": the county's market value over the county's own acreage.
  assert.deepEqual([features[0].properties.totalValue, features[0].properties.valuePerAcre, features[0].properties.valueBasis], [2000000, 4000000, 'County market value']);
  assert.equal(features[2].properties.valuePerAcre, null, 'no county acreage: the map leaves the parcel unshaded');
  assert.equal(features[4].properties.category, 'public', 'an already-classified parcel keeps its class');
  assert.equal(features[4].properties.valuePerAcre, 1800000, 'but still gets its value');
  assert.equal(features[3].properties.totalValue, undefined, 'no published value, no value');
});
