// Utah items (TEXAS_UTAH_IMPLEMENTATION_PLAN.md, approved for Utah 2026-12-05): county Land Information Records on the
// parcel record and map, honest coverage, the ownership-class rule (no names, nothing inferred), UDOT bridges and
// traffic, UGS landslides and the federal groups reused for Utah. Network-free: every fetch is mocked.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, globals = {}, cache = new Map()) {
  const abs = path.resolve(file);
  if (cache.has(abs)) return cache.get(abs);
  const exports = {};
  cache.set(abs, exports);
  const requireLocal = (name) => name === 'next/server'
    ? { NextResponse: { json: (body, options = {}) => ({ body, status: options.status ?? 200, headers: options.headers }) } }
    : name.startsWith('node:') ? require(name) : name.startsWith('@/') || name.startsWith('.') ? load(name.startsWith('@/') ? name.slice(2) + '.ts' : path.resolve(path.dirname(abs), name) + '.ts', globals, cache) : require(name);
  const { outputText } = ts.transpileModule(fs.readFileSync(abs, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  vm.runInNewContext(outputText, { exports, require: requireLocal, process: { env: {}, cwd: () => process.cwd() }, URL, URLSearchParams, AbortSignal, AbortController, Date, Map, Set, Math, Number, String, Array, Object, JSON, Promise, Error, TypeError, Buffer, RegExp, Infinity, setTimeout, clearTimeout, TextEncoder, TextDecoder, ReadableStream, Response, fetch: globals.fetch ?? (async () => { throw new Error('network disabled in tests'); }), ...globals }, { filename: abs });
  return exports;
}
const json = (value) => JSON.parse(JSON.stringify(value));
const square = (x, y, d = 0.0005) => ({ type: 'Polygon', coordinates: [[[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d], [x - d, y - d]]] });
const reply = (body) => ({ ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(body), json: async () => body });
const ut = () => load('app/land-intelligence/parcel-sources.ts').PARCEL_SOURCES.find((s) => s.id === 'ut');
const LIR = { PARCEL_ID: '08261060090000', SERIAL_NUM: null, COUNTY_NAME: 'Salt Lake County', CURRENT_ASOF: Date.UTC(2026, 8, 29), TAXEXEMPT_TYPE: null, TAX_DISTRICT: '13', TOTAL_MKT_VALUE: 490600, LAND_MKT_VALUE: 130600, PARCEL_ACRES: 0.16, PROP_CLASS: 'Residential', PROP_TYPE: null, PRIMARY_RES: 'Y', HOUSE_CNT: '1', SUBDIV_NAME: 'Rose Park Pl C 1', BLDG_SQFT: 1622, BLDG_SQFT_INFO: null, FLOORS_CNT: 1, BUILT_YR: 1956, EFFBUILT_YR: 2010, CONST_MATERIAL: 'Br' };

test('Utah statewide record: an ownership class, never an owner name; recorder office phone and ZIP are kept', () => {
  const { normalizeParcelDetail, PARCEL_DETAIL_FIELDS } = load('app/land-intelligence/parcel-detail.ts');
  const detail = normalizeParcelDetail(ut(), { PARCEL_ID: '083180009', County: 'Weber', PARCEL_ADD: '123 MAIN ST', PARCEL_CITY: 'Ogden', PARCEL_ZIP: '84067', OWN_TYPE: 'Private', RECORDER: '1-801-399-8441' });
  assert.deepEqual(json(detail.owners), [], 'the statewide layer publishes no names, and none is inferred');
  assert.match(detail.ownerNote, /ownership class only \(Private\), not owner names/);
  assert.equal(detail.recorderContact, "County recorder's office: 1-801-399-8441");
  assert.match(detail.parcel.address, /84067$/);
  assert.equal(normalizeParcelDetail(ut(), { PARCEL_ID: '1', County: 'Weber', RECORDER: 'see https://example.org' }).recorderContact, undefined, 'only a phone number is shown');
  assert.doesNotMatch(PARCEL_DETAIL_FIELDS.ut, /OWN_NAME|OWNER|MAIL/i);
});

test('the county Land Information Record adds values, acres and building facts, labelled as county figures, never prices', () => {
  const { normalizeParcelDetail, applyUtahLir } = load('app/land-intelligence/parcel-detail.ts');
  const detail = applyUtahLir(normalizeParcelDetail(ut(), { PARCEL_ID: '08261060090000', County: 'SaltLake', OWN_TYPE: 'Private' }), LIR);
  assert.deepEqual([detail.estimatedMarketValue, detail.assessedLand, detail.deedAcres, detail.yearBuilt, detail.effectiveYearBuilt, detail.buildingSqft, detail.floors], [490600, 130600, 0.16, 1956, 2010, 1622, 1]);
  assert.deepEqual([detail.valueLabels.market, detail.valueLabels.land, detail.valueYear], ['County market value', 'County land market value', 'as of 2026-09-29']);
  assert.deepEqual([detail.taxDistrict, detail.primaryResidence, detail.subdivision, detail.constructionMaterial, detail.parcel.landUse], ['13', 'Yes (county flag)', 'Rose Park Pl C 1', 'Br', 'Residential']);
  assert.deepEqual(json(detail.sales), [], 'Utah publishes no sale prices and none is derived from values');
  assert.match(detail.valueNote, /not sale prices; Utah does not disclose sale prices/);
  assert.match(detail.valueNote, /CC BY 4\.0/);
  assert.equal(detail.utahRecord.status, 'ready');
  // No record: the statewide facts stand and the panel says so.
  const none = applyUtahLir(normalizeParcelDetail(ut(), { PARCEL_ID: '1', County: 'SaltLake' }), null);
  assert.deepEqual([none.utahRecord.status, none.estimatedMarketValue], ['no_record', null]);
  // Unknown and zero values stay empty.
  const blank = applyUtahLir(normalizeParcelDetail(ut(), { PARCEL_ID: '1', County: 'Juab' }), { ...LIR, TOTAL_MKT_VALUE: 0, BUILT_YR: 0, PROP_CLASS: 'Unknown', PRIMARY_RES: null });
  assert.deepEqual([blank.estimatedMarketValue, blank.yearBuilt, blank.parcel.landUse, blank.primaryResidence], [null, null, '', '']);
});

test('the LIR lookup maps county names, refuses unsafe IDs without a request, and prefers the row with a value', async () => {
  const lir = load('app/land-intelligence/utah-lir.ts');
  assert.deepEqual([lir.utahLirCounty('Salt Lake'), lir.utahLirCounty('Box Elder County'), lir.utahLirCounty('SaltLake'), lir.utahLirCounty('Travis')], ['SaltLake', 'BoxElder', 'SaltLake', null]);
  const calls = [];
  const fetcher = async (url, init) => { calls.push({ url, body: new URLSearchParams(String(init.body)) }); return reply({ features: [{ attributes: { ...LIR, TOTAL_MKT_VALUE: null } }, { attributes: LIR }] }); };
  assert.equal(await lir.utahLirRecord('Salt Lake', "1' OR '1'='1", fetcher), null);
  assert.equal(await lir.utahLirRecord('Travis', '123', fetcher), null);
  assert.equal(calls.length, 0, 'neither an unsafe ID nor a county without a layer reaches the service');
  const row = await lir.utahLirRecord('Salt Lake', '08261060090000', fetcher);
  assert.equal(row.TOTAL_MKT_VALUE, 490600);
  assert.match(calls[0].url, /Parcels_SaltLake_LIR\/FeatureServer\/0\/query$/);
  assert.equal(calls[0].body.get('where'), "PARCEL_ID='08261060090000'");
  assert.doesNotMatch(calls[0].body.get('outFields'), /OWN|MAIL|NAME_/i, 'no owner or mailing fields are requested');
  await assert.rejects(lir.utahLirRecord('Salt Lake', '1', async () => reply({ error: { message: 'down' } })), /down/);
});

test('Utah coverage reads each county\'s measured record: values where published, no sale prices, names not connected', () => {
  const sections = load('app/land-intelligence/inspection-sections.ts');
  const row = (county, family) => json(sections.coverageProfile('Utah', county)).find((r) => r.family === family);
  assert.equal(row('Salt Lake', 'value').level, 'yes');
  assert.match(row('Salt Lake', 'value').note, /99% of records/);
  assert.equal(row('Sanpete', 'value').level, 'partial');
  assert.equal(row('Box Elder', 'tax').level, 'no', 'Box Elder publishes no tax district');
  assert.equal(row('Salt Lake', 'buildings').level, 'partial');
  assert.equal(row('Salt Lake', 'owner').level, 'partial');
  assert.match(row('Salt Lake', 'owner').note, /Ownership class only/);
  assert.equal(row('Salt Lake', 'salePrice').level, 'no');
  assert.equal(row('Salt Lake', 'countyDetail').level, 'partial');
  assert.equal(json(sections.coverageProfile('Utah', 'Salt Lake')).filter((r) => r.family === 'countyDetail').length, 1);
  assert.equal(sections.SOURCE_RIGHTS['ugrc-lir'].display, true);
  assert.match(sections.SOURCE_RIGHTS['ugrc-lir'].attribution, /CC BY 4\.0/);
  assert.equal(sections.sectionAllowed('ownership', 'export'), true);
  assert.equal(sections.sectionAllowed('engineering', 'export'), true);
});

test('UDOT bridges and traffic, and UGS landslides: unknown (-1) values never print, trucks are a share', async () => {
  const urls = [];
  const fetch = async (url, init) => {
    urls.push(url);
    if (/UDOTBridgesOpenData/.test(url)) return reply({ type: 'FeatureCollection', features: [
      { type: 'Feature', id: 1, geometry: { type: 'Point', coordinates: [-111.9, 40.7] }, properties: { OBJECTID: 1, STRUCTURE_NUMBER: '0C 123', STRUCT_NAME: 'I-15 over 400 S', YEAR_BUILT: 1965, DECK_RATING_DESC: 'Satisfactory', SUPERSTRUCTURE_RATING_DESC: 'Unknown (NBI)', SUBSTRUCTURE_RATING_DESC: 'Fair', CULVERT_RATING_DESC: 'Unknown (NBI)', SUFFICIENCY_RATING: -1, AVERAGE_DAILY_TRAFFIC: 120000, AVERAGE_DAILY_TRAFFIC_YEAR: 2023, OWNER_NAME: '01 State Highway Agency', INSPECTION_DATE: Date.UTC(2025, 4, 1) } },
    ] });
    if (/AADT2024_Unrounded/.test(url)) return reply({ type: 'FeatureCollection', features: [
      { type: 'Feature', id: 2, geometry: { type: 'LineString', coordinates: [[-111.901, 40.7], [-111.899, 40.7]] }, properties: { OBJECTID: 2, Station: '011-0135', RouteID: '0068PM', DESC_: 'Redwood Rd', AADT2024: 9807, AADT2019: 9680, SUTRK2024: 0.104785123, CUTRK2024: 0.116486299 } },
    ] });
    if (/LandslideInventoryPolygons/.test(url)) return reply({ type: 'FeatureCollection', features: [] });
    throw new Error(`unexpected ${url}`);
  };
  const utah = load('app/api/land-intelligence/parcel-inspection/utah.ts', { fetch });
  const groups = await Promise.all(utah.utahGroups(square(-111.9, 40.7)));
  const [bridges, traffic, slides] = groups;
  assert.equal(bridges.status, 'found');
  assert.equal(bridges.findings[0].name, 'I-15 over 400 S · structure 0C 123');
  assert.match(bridges.findings[0].detail, /built 1965 · deck satisfactory · substructure fair · 120,000 vehicles\/day \(2023\) · owner: State Highway Agency/);
  assert.deepEqual([utah.udotOwner('83 State Sign Structure'), utah.udotOwner('02 County Hwy Agency'), utah.udotOwner('NLIS: No Longer in Serv'), utah.udotOwner('-1')], ['type: state sign structure', 'owner: County Highway Agency', 'no longer in service', '']);
  assert.doesNotMatch(bridges.findings[0].detail, /unknown|-1|false|sufficiency/i);
  assert.equal(bridges.findings[0].recordDate, '2025-05-01');
  assert.match(traffic.findings[0].detail, /^9,807 vehicles\/day \(2024 AADT\) · 9,680 in 2019 · 22\.1% trucks/);
  const one = load('app/api/land-intelligence/parcel-inspection/utah.ts', { fetch: async (url) => /UDOTBridges/.test(url) ? reply({ type: 'FeatureCollection', features: [{ type: 'Feature', id: 9, geometry: { type: 'Point', coordinates: [-111.9, 40.7] }, properties: { OBJECTID: 9, STRUCT_NAME: 'Sign', YEAR_BUILT: 1900 } }, { type: 'Feature', id: 10, geometry: { type: 'Point', coordinates: [-111.9, 40.7] }, properties: { OBJECTID: 10, STRUCT_NAME: ', ', STRUCTURE_NUMBER: 'R 351-35A' } }] }) : /AADT/.test(url) ? reply({ type: 'FeatureCollection', features: [{ type: 'Feature', id: 3, geometry: { type: 'LineString', coordinates: [[-111.901, 40.7], [-111.899, 40.7]] }, properties: { OBJECTID: 3, AADT2024: 7116, SUTRK2024: 0, CUTRK2024: 0 } }] }) : reply({ type: 'FeatureCollection', features: [] }) });
  const [placeholder, untrucked] = await Promise.all(one.utahGroups(square(-111.9, 40.7)));
  assert.equal(placeholder.findings[0].name, 'Sign');
  assert.equal(placeholder.findings[1].name, 'Bridge or structure · structure R 351-35A', 'a punctuation-only name reads as missing');
  assert.doesNotMatch(placeholder.findings[0].detail, /1900/, "1900 is UDOT's unknown-year placeholder");
  assert.doesNotMatch(untrucked.findings[0].detail, /trucks/, 'trucks not counted: no share');
  assert.equal(slides.status, 'coverage_unknown', 'no mapped landslide is not a finding of no hazard');
  assert.match(slides.note, /no result does not mean no landslide hazard/);
  assert.ok(urls.every((url) => !/token=/.test(url)));
  // A failing provider is reported as such, not as an empty result.
  const down = load('app/api/land-intelligence/parcel-inspection/utah.ts', { fetch: async () => { throw new Error('offline'); } });
  assert.deepEqual((await Promise.all(down.utahGroups(square(-111.8, 40.6)))).map((g) => g.status), ['source_error', 'source_error', 'source_error']);
});

test('the inspection runs Utah and federal groups for Utah parcels only; site studies locate Utah', () => {
  const route = fs.readFileSync('app/api/land-intelligence/parcel-inspection/route.ts', 'utf8');
  assert.match(route, /const isUtah = site \? site\.state === "Utah" : parcelKey\.startsWith\("ut:"\)/);
  assert.match(route, /isUtah \? \[\{ ids: \[\.\.\.UTAH_GROUP_IDS, \.\.\.FEDERAL_GROUP_IDS\]/);
  const la = load('app/api/land-intelligence/parcel-inspection/louisiana.ts');
  assert.deepEqual(json(la.FEDERAL_GROUP_IDS), ['rail-lines', 'epa-cleanups', 'critical-habitat', 'huc12-watershed', 'nri-tract', 'la-levees', 'la-leveed-areas', 'opportunity-zone']);
  assert.match(fs.readFileSync('app/api/land-intelligence/parcel-inspection/site-locate.ts', 'utf8'), /"49": "Utah"/);
  const groups = load('app/land-intelligence/parcel-inspection.ts').PARCEL_INSPECTION_GROUPS.map((g) => g.id);
  const disciplines = load('app/land-intelligence/parcel-analysis.ts').PARCEL_DISCIPLINES.flatMap((d) => d.groups);
  for (const id of ['utah-bridges', 'utah-traffic', 'utah-landslides']) { assert.ok(groups.includes(id), id); assert.ok(disciplines.includes(id), id); }
});

test('the EPA cleanups note outside Louisiana carries no Louisiana counts', async () => {
  const fetch = async () => reply({ type: 'FeatureCollection', features: [] });
  const la = load('app/api/land-intelligence/parcel-inspection/louisiana.ts', { fetch });
  const groups = await Promise.all(la.federalArcGroups(square(-111.9, 40.7)));
  assert.equal(groups.length, 8);
  const epa = groups.find((g) => g.id === 'epa-cleanups');
  assert.doesNotMatch(epa.note, /Louisiana|LDEQ/);
  // A zero track count prints nothing (it printed a bare "0" before).
  const rail = la.LA_ARC_GROUPS.find((spec) => spec.id === 'rail-lines');
  assert.equal(rail.detail({ TRACKS: 0, YARDNAME: 'North' }), 'yard North');
  assert.equal(rail.detail({ TRACKS: 2 }), '2 track(s)');
});
