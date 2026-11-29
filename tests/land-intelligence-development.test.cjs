// R5: building permits (Douglas, Denver, Boulder County), BLM land notices, public land and vacant-land layers.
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

test('permit kinds per jurisdiction; trade permits and special events left out', () => {
  const p = load('app/land-intelligence/permits.ts');
  assert.equal(p.denverKind('NEW BUILDING', false), 'new-home');
  assert.equal(p.denverKind('1 - NEW BUILDING', true), 'new-commercial');
  assert.equal(p.denverKind('6 - WRECK', false), 'demolition');
  assert.equal(p.denverKind('ALTERATION/TENANT FINISH', true), 'addition');
  assert.equal(p.denverKind('SPECIAL EVENT', true), null);
  assert.equal(p.douglasKind('Building', 'New', 'Residential'), 'new-home');
  assert.equal(p.douglasKind('Building', 'New', 'Multi-Family'), 'new-commercial');
  assert.equal(p.douglasKind('Building', 'New', 'Accessory Use'), 'other');
  assert.equal(p.douglasKind('Roofing', 'New', 'Residential'), null);
  assert.equal(p.douglasKind('Demolition', '', ''), 'demolition');
  assert.equal(p.boulderKind('Residential', 'Remodel'), 'addition');
  assert.equal(p.boulderKind('Electrical', 'New'), null);
  assert.deepEqual(plain(p.permitSourcesIn([-104.99, 39.74, -104.98, 39.75]).map((s) => s.id)), ['denver-res', 'denver-com']);
  assert.deepEqual(plain(p.permitSourcesIn([-108.6, 39.0, -108.5, 39.1])), []);
});

test('permits query: points normalised, owner fields never requested, a failing source reported', async () => {
  const bodies = [];
  const fetchMock = async (url, options) => {
    bodies.push(new URLSearchParams(options.body));
    if (String(url).includes('OpenData')) return { ok: false, status: 502 };
    return { ok: true, json: async () => ({ features: [{ attributes: { PERMIT_NUM: 'D1', CLASS: 'NEW BUILDING', DATE_ISSUED: Date.parse('2026-05-01'), VALUATION: 450000.4, UNITS: 1, ADDRESS: '1 MAIN ST' }, geometry: { x: -104.98, y: 39.74 } }] }) };
  };
  const p = load('app/land-intelligence/permits.ts', fetchMock);
  const { permits, status } = plain(await p.permitsIn([-104.99, 39.73, -104.97, 39.75], '2024-11-29'));
  assert.equal(permits.length, 2, 'residential and commercial Denver layers each answered');
  assert.deepEqual([permits[0].kind, permits[0].point, permits[0].jurisdiction], ['new-home', [-104.98, 39.74], 'City and County of Denver']);
  assert.ok(bodies.every((body) => !/OWNER|CONTRACTOR|OwnerName|CompanyName/i.test(body.get('outFields'))));
  assert.match(bodies[0].get('where'), /DATE_ISSUED >= DATE '2024-11-29'/);
  const douglas = plain(await p.permitsIn([-104.9, 39.4, -104.88, 39.42], '2024-11-29'));
  assert.deepEqual(douglas.status, { douglas: 'unavailable' });
  assert.equal(plain(p.permitSummary(permits)).valuation, 900001);
});

test('a permit published as several points counts once', async () => {
  const point = (x) => ({ attributes: { CAPID: 'BP-25-0938', Type: 'Commercial', Subtype: 'Remodel', ApplicationDate: Date.parse('2025-03-28'), Address: '7498 ARAPAHOE ROAD' }, geometry: { x, y: 40.0142 } });
  const fetchMock = async () => ({ ok: true, json: async () => ({ features: [point(-105.1789), point(-105.17854), { ...point(-105.17), attributes: { ...point(0).attributes, CAPID: 'BP-25-0001' } }] }) });
  const p = load('app/land-intelligence/permits.ts', fetchMock);
  const { permits } = plain(await p.permitsIn([-105.2, 40.0, -105.15, 40.03], '2024-11-29'));
  assert.deepEqual(permits.map((permit) => permit.id).sort(), ['BP-25-0001', 'BP-25-0938']);
  const ids = permits.map((permit) => `${permit.source}-${permit.id}`);
  assert.equal(new Set(ids).size, ids.length, 'list keys are unique');
});

test('BLM notices: Colorado counties read from titles; other states and non-realty notices ignored', () => {
  const n = load('app/land-intelligence/land-notices.ts');
  const parsed = plain(n.parseNotices([
    { title: 'Notice of Realty Action: Non-Competitive/Modified Competitive Sale of Public Lands in Rio Blanco and Garfield Counties, CO', publication_date: '2022-06-10', html_url: 'https://x/1', document_number: '2022-12573' },
    { title: 'Notice of Realty Action: Proposed Town of Colorado City, Arizona, Airport Conveyance', publication_date: '2019-11-25', html_url: 'https://x/2', document_number: '2' },
    { title: 'Notice of Intent To Amend the White River Resource Management Plan, Colorado', publication_date: '2021-12-29', html_url: 'https://x/3', document_number: '3' },
    { title: 'Notice of Realty Action: Recreation and Public Purposes Act Classification and Conveyance, Montrose County, CO', publication_date: '2020-05-20', html_url: 'https://x/4', document_number: '4' },
  ]));
  assert.deepEqual(parsed.map((notice) => [notice.counties, notice.kind]), [[['Garfield', 'Rio Blanco'], 'sale'], [['Montrose'], 'conveyance']]);
  assert.equal(plain(n.noticesFor(parsed, 'Garfield County')).length, 1);
  assert.equal(n.COLORADO_COUNTIES.length, 64);
});

test('layers: permits, vacant land and public land ownership are registered; rights recorded', () => {
  const layers = fs.readFileSync('app/land-intelligence/layers.ts', 'utf8');
  for (const id of ['permits', 'parcel-vacant', 'land-status']) assert.match(layers, new RegExp(`id: "${id}"`));
  assert.match(layers, /\["in", "vacant", \["downcase"/);
  const sections = load('app/land-intelligence/inspection-sections.ts');
  for (const id of ['local-permits', 'blm-notices', 'blm-sma']) {
    assert.ok(sections.SOURCE_RIGHTS[id].display);
    assert.ok(sections.INSPECTION_SECTIONS.find((s) => s.id === 'feasibility').sources.includes(id));
  }
  assert.ok(!/Eye_On_Adams/.test(fs.readFileSync('app/land-intelligence/permits.ts', 'utf8')), 'Adams permits (no stated licence) are not connected');
});
