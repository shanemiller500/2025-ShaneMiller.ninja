// Adams and Douglas County sales (CC BY 4.0, queried live): sale labels, multi-parcel detection, the recent-sales join.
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
const ms = (iso) => Date.parse(`${iso}T00:00:00Z`);
const square = (x, y, d = 0.0002) => ({ type: 'Polygon', coordinates: [[[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]]] });
const TODAY = '2026-11-29';

test('sources resolve by county name and key on the statewide parcel fields', () => {
  const cs = load('app/land-intelligence/county-sales.ts');
  assert.equal(cs.countySalesSource('Adams').id, 'adams');
  assert.equal(cs.countySalesSource(' douglas ').id, 'douglas');
  assert.equal(cs.countySalesSource('Denver'), undefined, 'Denver stays in colorado-live.ts');
  assert.equal(cs.COUNTY_SALES.adams.parcelKey({ parcelId: '0182111316023', account: '' }), '0182111316023', 'Adams parcelnb keeps the leading zero, like the statewide parcel_id');
  assert.equal(cs.COUNTY_SALES.douglas.parcelKey({ parcelId: '234919317036', account: 'R0625127' }), 'R0625127');
  assert.equal(cs.COUNTY_SALES.douglas.parcelKey({ parcelId: '1', account: "R1' OR 1=1" }), '', 'keys are validated before they reach a where clause');
});

test('sale labels: rule-based warranty sale, non-market, multi-parcel and future-dated rows', () => {
  const cs = load('app/land-intelligence/county-sales.ts');
  const adams = cs.COUNTY_SALES.adams;
  const row = (deedtype, salep, saledt, recptno = 'R1') => ({ parcelnb: '0182111316023', deedtype, salep, saledt: ms(saledt), recptno, grantor: 'SELLER', grantee: 'BUYER' });
  const rule = plain(cs.countySale(adams, row('SWD', 467507, '2026-11-24'), 1, TODAY));
  assert.equal(rule.price, 467507); assert.equal(rule.date, '2026-11-24'); assert.equal(rule.status, 'unknown'); assert.equal(rule.comparable, false);
  assert.match(rule.statusLabel, /^Special warranty deed with a recorded price \(rule-based/);
  assert.equal(rule.parties, 'SELLER → BUYER'); assert.equal(rule.origin, 'county'); assert.equal(rule.reference, 'R1');
  const quit = plain(cs.countySale(adams, row('QC', 0, '2025-03-01'), 1, TODAY));
  assert.equal(quit.price, null); assert.equal(quit.status, 'non_market'); assert.match(quit.statusLabel, /^Quitclaim deed; no price recorded/);
  const nominal = plain(cs.countySale(adams, row('WD', 10, '2025-03-01'), 1, TODAY));
  assert.match(nominal.statusLabel, /a nominal price recorded/);
  const multi = plain(cs.countySale(adams, row('SWD', 9000000, '2026-06-01'), 4, TODAY));
  assert.equal(multi.multiParcel, true); assert.match(multi.statusLabel, /one price for 4 parcels/);
  const future = plain(cs.countySale(adams, row('WD', 500000, '2029-06-19'), 1, TODAY));
  assert.equal(future.status, 'non_market'); assert.match(future.statusLabel, /in the future/);
  const other = plain(cs.countySale(adams, row('DTH', 300000, '2025-01-01'), 1, TODAY));
  assert.match(other.statusLabel, /^Deed type DTH with a recorded price; not a warranty deed/);
  const douglas = plain(cs.countySale(cs.COUNTY_SALES.douglas, { ACCOUNT_NO: 'R0625127', DEED_TYPE: 'Special Warranty Deed Joint', SALE_PRICE: 1212484, SALE_DATE: ms('2026-11-23'), RECORDING_NO: '2026056684' }, 1, TODAY));
  assert.match(douglas.statusLabel, /^Special Warranty Deed Joint with a recorded price \(rule-based/, '"Joint" is the buyers\' tenancy and still a warranty deed');
});

test('per-parcel history counts shared recording numbers and merges with the statewide sale', async () => {
  const calls = [];
  const fetchMock = async (url, options) => {
    const body = new URLSearchParams(options.body); calls.push(body.get('where'));
    const features = body.get('groupByFieldsForStatistics')
      ? [{ attributes: { recptno: 'A', n: 1 } }, { attributes: { recptno: 'B', n: 3 } }]
      : [
        { attributes: { parcelnb: '0182111316023', deedtype: 'SWD', salep: 467507, saledt: ms('2026-11-24'), recptno: 'A' } },
        { attributes: { parcelnb: '0182111316023', deedtype: 'WD', salep: 1500000, saledt: ms('2019-05-02'), recptno: 'B' } },
        { attributes: { parcelnb: '0182111316023', deedtype: 'QC', salep: 0, saledt: ms('2015-01-10'), recptno: 'C' } },
      ];
    return { ok: true, json: async () => ({ features }) };
  };
  const cs = load('app/land-intelligence/county-sales.ts', fetchMock);
  const detail = { parcel: { county: 'Adams', id: '0182111316023' }, accountNumber: '', sales: [{ date: '2026-11-24', price: 467507, reference: '' }, { date: '2010-02-01', price: 200000, reference: '' }] };
  const live = plain(await cs.coloradoCountySales(detail));
  assert.equal(calls[0], "parcelnb='0182111316023'");
  assert.equal(calls[1], "recptno IN ('A','B')", 'only priced deeds are counted');
  assert.equal(live.status, 'ready'); assert.equal(live.sales, 3); assert.equal(live.earliest, '2015-01-10'); assert.equal(live.rightsId, 'adams-sales');
  const sales = plain(detail.sales);
  assert.equal(sales.length, 4, 'the statewide copy of the 2026 sale is dropped; the unmatched 2010 sale is kept');
  assert.equal(sales[1].multiParcel, true);
  assert.equal(sales[3].date, '2010-02-01');
});

test('a county outage reports unavailable and leaves the statewide sale', async () => {
  const cs = load('app/land-intelligence/county-sales.ts', async () => ({ ok: false, status: 502 }));
  const detail = { parcel: { county: 'Douglas', id: '234919317036' }, accountNumber: 'r0625127', sales: [{ date: '2024-01-01', price: 1, reference: '' }] };
  const live = plain(await cs.coloradoCountySales(detail));
  assert.equal(live.status, 'unavailable'); assert.equal(detail.sales.length, 1);
  const none = plain(await cs.coloradoCountySales({ parcel: { county: 'Douglas', id: '1' }, accountNumber: '', sales: [] }));
  assert.equal(none.status, 'no_record', 'a Douglas parcel without an account number has nothing to look up');
  assert.equal(await cs.coloradoCountySales({ parcel: { county: 'Mesa', id: '1' }, sales: [] }), undefined);
});

test('recent rows drop unpriced, non-warranty, future, out-of-window and multi-parcel deeds', () => {
  const cs = load('app/land-intelligence/county-sales.ts');
  const d = cs.COUNTY_SALES.douglas;
  const r = (ACCOUNT_NO, DEED_TYPE, SALE_PRICE, date, RECORDING_NO) => ({ ACCOUNT_NO, DEED_TYPE, SALE_PRICE, SALE_DATE: ms(date), RECORDING_NO });
  const kept = plain(cs.countyRecentRows(d, [
    r('R1', 'Warranty Deed', 650000, '2026-10-01', '1'), r('R2', 'Quit Claim', 650000, '2026-10-01', '2'), r('R3', 'Warranty Deed', 5000, '2026-10-01', '3'),
    r('R4', 'Special Warranty Deed', 900000, '2026-12-30', '4'), r('R5', 'Warranty Deed', 400000, '2024-01-01', '5'),
    r('R6', 'Special Warranty Deed', 3000000, '2026-09-01', '6'), r('R7', 'Special Warranty Deed', 3000000, '2026-09-01', '6'),
  ], '2025-11-29', TODAY));
  assert.deepEqual(kept.map((sale) => [sale.key, sale.date, sale.deed]), [['R1', '2026-10-01', 'Warranty Deed']]);
});

test('recent-sales join uses county sales for Adams/Douglas residential parcels and the statewide sale elsewhere', () => {
  const recent = load('app/land-intelligence/recent-sales.ts');
  const feature = (props, x) => ({ type: 'Feature', geometry: square(x, 39.5), properties: props });
  const parcels = [
    feature({ parcel_id: '0182111316023', countyName: 'Adams', landUseDsc: 'Residential', situsAdd: '1 A ST' }, -104.9),
    feature({ parcel_id: '234919317036', account: 'R0625127', countyName: 'Douglas', landUseDsc: 'Vacant Land' }, -104.8),
    feature({ parcel_id: '999', account: 'R0000009', countyName: 'Douglas', landUseDsc: 'Residential' }, -104.7),
    feature({ parcel_id: '777', countyName: 'Mesa', landUseDsc: 'Residential', saleDate: '2026-08-01', salePrice: '420000' }, -108.5),
  ];
  const counties = {
    adams: new Map([['0182111316023', [{ key: '0182111316023', date: '2026-11-24', price: 467507, deed: 'Special warranty deed', reception: 'A' }]]]),
    douglas: new Map([['R0625127', [{ key: 'R0625127', date: '2026-11-23', price: 1212484, deed: 'Warranty Deed', reception: 'B' }]]]),
  };
  const sales = plain(recent.recentSalesFor(parcels, null, 12, new Date('2026-11-29T12:00:00Z'), counties));
  assert.deepEqual(sales.map((sale) => [sale.county, sale.source, sale.price]), [['Adams', 'county', 467507], ['Mesa', 'statewide', 420000]], 'vacant land is not a home sale; the Douglas parcel with no county sale shows none');
  assert.deepEqual(plain(recent.countiesIn(parcels)).sort(), ['adams', 'douglas']);
  const fallback = plain(recent.recentSalesFor([feature({ parcel_id: '0182111316023', countyName: 'Adams', landUseDsc: 'Residential', saleDate: '2026-07-01', salePrice: '455000' }, -104.9)], null, 12, new Date('2026-11-29T12:00:00Z'), { adams: null }));
  assert.equal(fallback[0].source, 'statewide', 'a county that failed to load falls back to the statewide last sale');
});

test('rights registry credits both counties in the sales and comparables sections', () => {
  const sections = load('app/land-intelligence/inspection-sections.ts');
  for (const id of ['adams-sales', 'douglas-sales']) {
    const rights = sections.SOURCE_RIGHTS[id];
    assert.equal(rights.display, true); assert.equal(rights.export, true); assert.match(rights.attribution, /CC BY 4\.0/);
    for (const section of ['sales', 'comparables']) assert.ok(sections.INSPECTION_SECTIONS.find((item) => item.id === section).sources.includes(id));
  }
});
