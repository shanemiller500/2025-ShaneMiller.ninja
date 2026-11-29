// El Paso County restricted-data adapters (local development only): assessor import parsers, the parcel overlay,
// registered zoning and the City/County GIS groups, all gated by their approval flags.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, fetchMock, env = {}) {
  const abs = path.resolve(file), exports = {};
  const requireLocal = (name) => name.startsWith('node:') ? require(name) : name === 'next/server'
    ? { NextResponse: { json: (body, options = {}) => ({ body, status: options.status ?? 200 }) } }
    : name === 'polygon-clipping' ? (() => { const pc = require(name); const wrap = (fn) => (...args) => fn(...JSON.parse(JSON.stringify(args))); const api = { intersection: wrap(pc.intersection), union: wrap(pc.union), difference: wrap(pc.difference), xor: wrap(pc.xor) }; return { ...api, default: api, __esModule: true }; })()
    : name.startsWith('@/') || name.startsWith('.') ? load(name.startsWith('@/') ? name.slice(2) + '.ts' : path.resolve(path.dirname(abs), name) + '.ts', fetchMock, env) : require(name);
  const { outputText } = ts.transpileModule(fs.readFileSync(abs, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  vm.runInNewContext(outputText, { exports, require: requireLocal, fetch: fetchMock, process: { env, cwd: () => process.cwd() }, URL, URLSearchParams, AbortSignal, Date, Map, Set, Math, Number, String, Array, Object, JSON, Promise, Error, Buffer }, { filename: abs });
  return exports;
}
const plain = (value) => JSON.parse(JSON.stringify(value));
const reply = (body) => ({ ok: true, text: async () => JSON.stringify(body), json: async () => body });
const elpasoSquare = { type: 'Polygon', coordinates: [[[-104.8228, 38.8331], [-104.8222, 38.8331], [-104.8222, 38.8336], [-104.8228, 38.8336], [-104.8228, 38.8331]]] };
const denverSquare = { type: 'Polygon', coordinates: [[[-104.99, 39.73], [-104.98, 39.73], [-104.98, 39.74], [-104.99, 39.74], [-104.99, 39.73]]] };

test('assessor import: IDs match the statewide composite, dates parse, mailing fields are never kept', async () => {
  const imp = await import(require('node:url').pathToFileURL(path.resolve('app/land-intelligence/elpaso-import.mjs')).href);
  assert.equal(imp.parcelId(' 100000001'), '100000001');
  assert.equal(imp.parcelId('0100000001'), '100000001', 'the composite drops leading zeros');
  assert.equal(imp.parcelId('6418216004'), '6418216004');
  assert.equal(imp.parcelId('12345678901'), '');
  assert.equal(imp.saleDate('20220412'), '2022-04-12');
  assert.equal(imp.saleDate('46275'), '2026-09-10', 'Excel 1900-system serial');
  assert.equal(imp.saleDate('0'), '');
  const names = [...imp.PARCEL_COLUMNS, 'MAILADR', 'MAILCITY', 'MAILSTATE', 'MAILZIPCODE', 'MAILINTLPROBADR', 'assignedto'];
  const values = { LastUpdate: '11/17/2026', PARCEL: ' 5205307015', LOCATION: '6835 WILDRIDGE RD', LOCATIONZIP: '80908', ZONING: 'RR-5', MARKETVALUE: '907188', ASSESSEDVALUE_NONSCHOOL: '56930', ASSESSEDVALUE_SCHOOL: '60000', LANDCODEDESCR: 'SINGLE FAMILY RESIDENTIAL', Acreage: '10.02', YearBlt: '1991', Beds: '4', Baths: '3', TotalFinishedArea: '3480', SALEDATE: '20220412', SALEPRICE: '0', OWNER1: 'OWNER A', OWNER2: 'OWNER B', MAILADR: '1 SECRET ST', MAILCITY: 'ELSEWHERE' };
  const [row] = [...imp.parcelRows(`${names.join('\t')}\r\n${names.map((name) => values[name] ?? ' ').join('\t')}\r\n`)];
  assert.equal('MAILADR' in row, false, 'mailing columns are not even read');
  const record = imp.parcelRecord(row);
  assert.deepEqual([record.parcel, record.marketValue, record.assessedNonSchool, record.beds, record.baths, record.finishedSqft, record.yearBuilt, record.acres], ['5205307015', 907188, 56930, 4, 3, 3480, 1991, 10.02]);
  assert.deepEqual(record.lastSale, { date: '2022-04-12', price: null, comment: '' }, 'a zero price is not a price');
  assert.ok(!JSON.stringify(record).includes('SECRET'));
  assert.throws(() => [...imp.parcelRows('PARCEL\tLOCATION\n1\tX\n')], /layout changed/);
  const sale = imp.workbookSale({ PARCEL: '2202411009', SALEDATE: '46274', SALEPRICE: '343000', 'ASR SALE COMMENT': 'Arms-Length Sale', 'OWNER NAME.1': 'BUYER' }, 'Single family', 'x.xlsx');
  assert.deepEqual(plain(sale), { parcel: '2202411009', sale: { date: '2026-09-09', price: 343000, comment: 'Arms-Length Sale', propertyType: 'Single family', buildingSqft: null, yearBuilt: null, file: 'x.xlsx' } });
  assert.equal(imp.bucketFor('6418216004'), load('app/land-intelligence/elpaso-property.ts').bucketFor('6418216004'), 'importer and loader agree on buckets');
});

test('assessor overlay: arms-length only counts as market, owners/values/building facts fill, address keeps the city', () => {
  const ep = load('app/land-intelligence/elpaso-property.ts');
  const market = plain(ep.elPasoSale({ date: '2026-09-09', price: 343000, comment: 'Arms-Length Sale', propertyType: 'Single family' }));
  assert.deepEqual([market.status, market.comparable, market.statusLabel], ['market', true, 'Assessor: arms-length sale']);
  const related = plain(ep.elPasoSale({ date: '2025-01-01', price: 200000, comment: 'Related Parties / Business Affiliate' }));
  assert.deepEqual([related.status, related.comparable], ['non_market', false]);
  assert.equal(plain(ep.elPasoSale({ date: '2025-01-01', price: 1, comment: '' })).status, 'unknown');
  assert.equal(plain(ep.elPasoSale({ date: '2025-01-01', price: 9e5, comment: 'Vacant Land; Multiple Properties' })).multiParcel, true);
  const detail = { parcel: { id: '5205307015', county: 'El Paso', address: '6835 WILDRIDGE RD, BLACK FOREST 80908', acres: null, zoning: '', landUse: '' }, addressOrigin: 'State address point inside the parcel', addressPoints: { addresses: ['6835 WILDRIDGE RD, BLACK FOREST 80908'] }, owners: [], sales: [], valueLabels: {} };
  const record = { parcel: '5205307015', location: '6835 WILDRIDGE RD', zip: '80908', plat: '', legal: 'LOT 1 BLK 2', schoolDistrict: 'ACADEMY SCHOOL DISTRICT #20', zoning: 'RR-5', marketValue: 907188, assessedNonSchool: 56930, assessedSchool: 56930, landCode: '1112', landUse: 'SINGLE FAMILY RESIDENTIAL', acres: 10.02, improvements: 1, improvementUse: 'SINGLE FAMILY RESIDENTIAL', localUse: '', yearBuilt: 1991, units: 1, style: 'BI LEVEL 2 STORY', rooms: 9, beds: 4, baths: 3, finishedSqft: 3480, basementSqft: null, finishedBasementSqft: null, buildingSqft: 2400, owners: ['OWNER A'], lastSale: { date: '2022-04-12', price: null, comment: '' }, sales: [{ date: '2026-09-09', price: 650000, comment: 'Arms-Length Sale' }] };
  ep.applyElPaso(detail, { status: 'ready', record, sourceDate: '2026-11-17', sourceUrl: 'u', checkedAt: '' });
  assert.deepEqual([detail.owners[0], detail.estimatedMarketValue, detail.assessedTotal, detail.bedrooms, detail.bathrooms, detail.livingAreaSqft, detail.parcel.acres, detail.parcel.zoning], ['OWNER A', 907188, 56930, 4, 3, 3480, 10.02, 'RR-5']);
  assert.deepEqual(detail.sales.map((sale) => sale.date), ['2026-09-09', '2022-04-12'], 'workbook sales plus the parcel-file last sale, newest first');
  assert.equal(detail.parcel.address, '6835 WILDRIDGE RD, BLACK FOREST 80908');
  assert.equal(detail.addressOrigin, 'El Paso County Assessor site address');
  assert.match(detail.valueNote, /parcel file of 2026-11-17/);
  const untouched = { parcel: { address: '' }, owners: [], sales: [] };
  ep.applyElPaso(untouched, { status: 'rights_pending', record: null, sourceDate: '', sourceUrl: '', checkedAt: '' });
  assert.deepEqual(plain(untouched), { parcel: { address: '' }, owners: [], sales: [] });
});

test('assessor loader serves nothing without the approval flag', async () => {
  const off = load('app/land-intelligence/elpaso-property.ts', undefined, {});
  assert.equal((await off.loadElPasoProperty('6418216004')).status, 'rights_pending');
  const on = load('app/land-intelligence/elpaso-property.ts', undefined, { LAND_ELPASO_DATA_APPROVED: 'true' });
  assert.ok(['ready', 'not_loaded'].includes((await on.loadElPasoProperty('6418216004')).status), 'reads the local snapshot when one is staged');
});

test('El Paso zoning: City base zone with UDC links over the County consolidated layer', () => {
  const zl = load('app/land-intelligence/zoning-lookup.ts');
  const city = plain(zl.elPasoDistrict({ Zoning_Orig: 'FBZ-CEN', ZoningOrig_Desc: 'Form Based Zone', Jurisdiction: 'COS', SourceDate: 1735689600000 }, { LABEL: 'FBZ-CEN', DESCRIPT: 'Form Based - Central', Allowed_Uses: 'https://online.encodeplus.com/regs/coloradosprings-co/doc-viewer.aspx#secid-1361', Dimensional_Standards: 'None' }));
  assert.deepEqual([city.code, city.description, city.jurisdiction, city.sourceDate], ['FBZ-CEN', 'Form Based - Central', 'City of Colorado Springs', '2025-01-01']);
  assert.deepEqual(city.standards, [{ label: 'Allowed uses', value: 'https://online.encodeplus.com/regs/coloradosprings-co/doc-viewer.aspx#secid-1361' }], '"None" is dropped');
  const county = plain(zl.elPasoDistrict({ Zoning_Orig: 'PUD', ZoningOrig_Desc: 'Planned Unit Development District', Jurisdiction: 'EPC', SourceDate: 1787616000000 }, null));
  assert.deepEqual([county.code, county.jurisdiction, county.standards], ['PUD', 'Unincorporated El Paso County', undefined]);
  assert.equal(zl.elPasoDistrict(null, null), null);
});

test('City/County GIS groups: withheld without permission, queried with it, absent outside El Paso', async () => {
  const calls = [];
  const fetchMock = async (url) => { calls.push(String(url)); return reply({ type: 'FeatureCollection', features: [] }); };
  const off = load('app/api/land-intelligence/parcel-inspection/local-gis.ts', fetchMock, {});
  const withheld = plain(await off.localGisGroups(elpasoSquare, 'co:1'));
  assert.equal(withheld.length, 6);
  assert.ok(withheld.every((group) => group.status === 'not_queried' && /Withheld/.test(group.note)));
  assert.equal(calls.length, 0, 'nothing is requested without permission');
  assert.deepEqual(plain(await off.localGisGroups(denverSquare, 'co:2')), []);
  const on = load('app/api/land-intelligence/parcel-inspection/local-gis.ts', fetchMock, { LAND_COS_DATA_APPROVED: 'true', LAND_ELPASO_DATA_APPROVED: 'true' });
  const queried = plain(await on.localGisGroups(elpasoSquare, 'co:1'));
  assert.ok(queried.every((group) => group.status === 'no_features'));
  assert.ok(calls.some((href) => href.includes('gis.coloradosprings.gov')) && calls.some((href) => href.includes('gisservices.elpasoco.com')));
  const cityOnly = load('app/api/land-intelligence/parcel-inspection/local-gis.ts', fetchMock, { LAND_COS_DATA_APPROVED: 'true' });
  const surveys = plain(await cityOnly.localGisGroups(elpasoSquare, 'co:1')).find((group) => group.id === 'local-surveys');
  assert.equal(surveys.status, 'partial', 'County section corners are still withheld');
  assert.match(surveys.note, /withheld pending permission/);
});
