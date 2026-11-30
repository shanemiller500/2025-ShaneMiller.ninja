// Louisiana Phase L3: distressed-property sources and normalizers, rights gating (production ignores preview flags),
// map GeoJSON, the 64-parish coverage registry, site study geometry and validation, progressive (NDJSON) inspection
// streaming and the client's stale-update guard. Network-free: every fetch is mocked.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, env = {}, globals = {}, cache = new Map()) {
  const abs = path.resolve(file);
  if (cache.has(abs)) return cache.get(abs);
  const exports = {};
  cache.set(abs, exports);
  const requireLocal = (name) => name === 'next/server'
    ? { NextResponse: { json: (body, options = {}) => ({ body, status: options.status ?? 200, headers: options.headers }) } }
    : name.startsWith('node:') ? require(name) : name.startsWith('@/') || name.startsWith('.') ? load(name.startsWith('@/') ? name.slice(2) + '.ts' : path.resolve(path.dirname(abs), name) + '.ts', env, globals, cache) : require(name);
  const { outputText } = ts.transpileModule(fs.readFileSync(abs, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  vm.runInNewContext(outputText, { exports, require: requireLocal, process: { env, cwd: () => process.cwd() }, URL, URLSearchParams, AbortSignal, AbortController, Date, Map, Set, Math, Number, String, Array, Object, JSON, Promise, Error, TypeError, Buffer, RegExp, Infinity, setTimeout, clearTimeout, TextEncoder, TextDecoder, ReadableStream, Response, ...globals }, { filename: abs });
  return exports;
}
const json = (value) => JSON.parse(JSON.stringify(value));
const square = (x, y, d = 0.0005) => ({ type: 'Polygon', coordinates: [[[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d], [x - d, y - d]]] });
const reply = (body) => ({ ok: true, status: 200, text: async () => JSON.stringify(body), json: async () => body });

test('L3 rights: levees and Opportunity Zones are cleared; municipal distress and zoning layers are pending and never live in production', () => {
  const s = load('app/land-intelligence/louisiana-sources.ts');
  for (const id of ['usace-levees', 'hud-opportunity-zones']) assert.equal(s.LA_SOURCES[id].status, 'cleared', id);
  for (const id of ['shreveport-gis', 'bossier-city-gis', 'nora', 'build-baton-rouge', 'monroe-gis', 'lafayette-lcg']) {
    assert.equal(s.LA_SOURCES[id].status, 'pending', id);
    assert.equal(s.laSourceUsable(id, {}), false, `${id} off by default`);
    assert.equal(s.laSourceUsable(id, { LAND_LA_PREVIEW_SOURCES: 'all' }), true, `${id} previewable locally`);
    assert.equal(s.laSourceUsable(id, { LAND_LA_PREVIEW_SOURCES: 'all', VERCEL_ENV: 'production' }), false, `${id} never in production`);
  }
  assert.match(s.LA_SOURCES['ebr-open-data'].basis, /shrr-fsqq/);
  assert.match(s.LA_SOURCES['nola-open-data'].basis, /8pqz-ftzc/);
});

test('distress sources request no personal columns and every source is gated by a registered rights entry', () => {
  const d = load('app/land-intelligence/louisiana-distress.ts');
  const s = load('app/land-intelligence/louisiana-sources.ts');
  const personal = /(^|,)(owner|OWNER|Name|name|MAIL_ADDRESS|OWNER_ADDRESS|OWNER_CITY_STATE_ZIP|notes|Notes|NOTE_|legal_description|LEGAL_DESCRIPTION|defendant|casetitle)(,|$)/;
  for (const src of d.LA_DISTRESS_SOURCES) {
    assert.ok(src.rights in s.LA_SOURCES, `${src.id} rights entry`);
    if (src.fields !== '*') assert.ok(!personal.test(src.fields), `${src.id}: ${src.fields}`);
    assert.ok(src.categories.length && src.categories.every((c) => c in d.LA_DISTRESS_CATEGORIES), src.id);
    assert.match(src.sourceUrl, /^https:\/\//);
  }
  // Only NORA reads "*": its layer has no personal fields and rejects field lists (checked 2026-11-30).
  assert.deepEqual(json(d.LA_DISTRESS_SOURCES.filter((x) => x.fields === '*').map((x) => x.id)), ['nora-listings']);
  const cleared = d.LA_DISTRESS_SOURCES.filter((x) => s.LA_SOURCES[x.rights].status === 'cleared').map((x) => x.id).sort();
  assert.deepEqual(json(cleared), ['ebr-adjudicated', 'ebr-condemnations', 'nola-code-enforcement']);
  for (const id of d.LA_DISTRESS_CATEGORY_IDS) assert.ok(d.LA_DISTRESS_CATEGORIES[id].one && d.LA_DISTRESS_CATEGORIES[id].short.length === 2, id);
});

test('distress normalizers: status maps to current/historical/unknown, amounts keep their meaning, placeholders are not IDs', () => {
  const d = load('app/land-intelligence/louisiana-distress.ts');
  const src = (id) => d.LA_DISTRESS_SOURCES.find((x) => x.id === id);
  const adj = src('ebr-adjudicated').normalize({ assessment_num: '000-0000-0', prono: '190012', status: 'AJ', sale_year: '1989', subdivision: 'SWART', lot: '5 PT', block: '253' }, [-91.17, 30.44], 'now');
  assert.equal(adj.caseId, '190012');
  assert.match(adj.idLabel, /no assessment number/);
  assert.deepEqual(json(adj.dates), [{ label: 'Tax sale year', value: '1989' }]);
  assert.equal(adj.amounts.length, 0, 'no amount owed is published with the adjudicated list');
  assert.match(adj.limitations, /not automatically for sale/);
  const cond = src('ebr-condemnations');
  const open = cond.normalize({ id: '7', status: 'CONDEMNED - OPEN', date_condemned: '2026-09-23T00:00:00.000Z', demolition_cost: '23000.0', blight_court_number: 'BC-1' }, [0, 0], 'now');
  assert.equal(open.temporal, 'current');
  assert.equal(open.idLabel, 'Blight court number');
  assert.match(open.amounts[0].label, /not an amount owed/);
  assert.equal(cond.normalize({ id: '8', status: 'DEMOLISHED (CONTRACTOR)' }, [0, 0], 'now').temporal, 'historical');
  assert.equal(cond.normalize({ id: '9', status: 'CONDEMNATION RESCINDED' }, [0, 0], 'now').temporal, 'historical');
  assert.equal(cond.normalize({ id: '10' }, [0, 0], 'now').temporal, 'unknown');
  const nola = src('nola-code-enforcement');
  const ce = nola.normalize({ caseid: '1', caseno: '26-1-MPM', o_c: 'Open', stage: '3 - Hearing', unpaidfees: '250', casefiled: '2026-11-24T14:58:48.000', nexthearingdate: '2026-12-15T00:00:00.000' }, [0, 0], 'now');
  assert.equal(ce.temporal, 'current');
  assert.deepEqual(json(ce.amounts), [{ label: 'Published unpaid code enforcement fees', value: 250 }]);
  assert.deepEqual(json(ce.dates.map((x) => x.label)), ['Case filed', 'Next hearing']);
  assert.equal(ce.auction, null, 'code cases carry no auction');
  assert.equal(nola.normalize({ caseid: '2', o_c: 'Closed' }, [0, 0], 'now').temporal, 'historical');
  assert.equal(d.laDay('07-01-1992'), '1992-07-01');
  assert.equal(d.staleRelease('2021-06-29', new Date('2026-11-30')), true);
  assert.equal(d.staleRelease('2026-10-02', new Date('2026-11-30')), false);
});

test('distress queries: pending sources are not requested; cleared sources map to findings with distance and the full record', async () => {
  const calls = [];
  const fetch = async (url) => {
    calls.push(String(url));
    if (/uu23-j77y/.test(url)) return reply([
      { id: '1', street_address: '1 MAIN ST', status: 'CONDEMNED - OPEN', the_geom: { type: 'Point', coordinates: [-91.1872, 30.4494] } },
      { id: '2', street_address: '9 FAR ST', status: 'DEMOLISHED (ARP)', the_geom: { type: 'Point', coordinates: [-91.1872, 30.4506] } },
    ]);
    return reply([]);
  };
  const q = load('app/api/land-intelligence/parcel-inspection/louisiana-distress.ts', {}, { fetch });
  load('app/api/land-intelligence/parcel-inspection/arcgis-query.ts', {}, { fetch }).resetHostBreaker();
  const group = await q.laDistressGroup(square(-91.1872, 30.4494), undefined, 100);
  assert.equal(group.id, 'la-distress');
  assert.ok(!calls.some((u) => /Properties_on_Hold/.test(u)), 'pending Build Baton Rouge layer not requested');
  assert.ok(calls.some((u) => /shrr-fsqq/.test(u)) && calls.some((u) => /uu23-j77y/.test(u)), 'cleared EBR sources requested');
  const ids = group.findings.map((f) => f.distress.id);
  assert.deepEqual(json(ids), ['ebr-condemnations:1', 'ebr-condemnations:2']);
  assert.equal(group.findings[0].relationship, 'inside');
  assert.equal(group.findings[1].relationship, 'nearby');
  assert.ok(group.findings[1].distanceMeters > 50 && group.findings[1].distanceMeters < 100);
  assert.equal(group.findings[1].informational, true, 'historical records are not counted as constraints');
  assert.equal(group.findings[0].distress.geometry, undefined, 'the record travels without polygons');
  assert.match(group.note, /not listings|not published as open map data/i);
  // Outside every distress source: honest outside-coverage status, no request.
  calls.length = 0;
  const rural = await q.laDistressGroup(square(-92.6, 31.9));
  assert.equal(rural.status, 'outside_coverage');
  assert.equal(calls.length, 0);
  // Production ignores the preview flag: pending sources stay unqueried.
  const prod = load('app/api/land-intelligence/parcel-inspection/louisiana-distress.ts', { LAND_LA_PREVIEW_SOURCES: 'all', VERCEL_ENV: 'production' }, { fetch });
  calls.length = 0;
  const shreveport = await prod.laDistressInBox([-93.76, 32.5, -93.74, 32.52], ['adjudicated']);
  assert.deepEqual(json(shreveport.sources.map((x) => [x.id, x.status])), [['shreveport-adjudicated', 'not_queried'], ['bossier-adjudicated', 'not_queried']]);
  assert.equal(calls.length, 0);
});

test('map markers carry ids and styling only; categories toggle; non-current records use the muted icon', () => {
  const d = load('app/land-intelligence/louisiana-distress.ts');
  const rec = (id, category, temporal) => ({ id, category, temporal, location: [-91, 30], classification: '', status: '', caseId: '', idLabel: '', address: 'X', parish: 'P', dates: [], amounts: [], auction: null, authority: '', sourceUrl: '', recordUrl: '', verifiedAt: '', sourceUpdated: '', limitations: '', sourceId: 'ebr-adjudicated' });
  const fc = d.laDistressGeoJSON([rec('a', 'adjudicated', 'current'), rec('b', 'condemned', 'historical'), rec('c', 'blighted', 'current')], { adjudicated: true, condemned: true }, 'b');
  assert.equal(fc.features.length, 2);
  assert.deepEqual(json(Object.keys(fc.features[0].properties).sort()), ['category', 'icon', 'recordId', 'selected', 'temporal']);
  assert.equal(fc.features[0].properties.icon, 'la-distress-adjudicated');
  assert.equal(fc.features[1].properties.icon, 'la-distress-condemned-muted');
  assert.equal(fc.features[1].properties.selected, true);
  const centre = d.polygonLabelPoint(square(-91.2, 30.4));
  assert.ok(Math.abs(centre[0] + 91.2) < 1e-6 && Math.abs(centre[1] - 30.4) < 1e-6);
});

test('coverage registry: 64 parishes x 13 dimensions with explicit statuses; site reports everywhere; no parish overstated', () => {
  const c = load('app/land-intelligence/louisiana-coverage.ts');
  const statuses = new Set(Object.keys(c.LA_COVERAGE_STATUS_LABELS));
  assert.deepEqual(json([...statuses].sort()), ['available', 'not_integrated', 'not_published', 'partial', 'permission_pending', 'source_unavailable']);
  assert.equal(c.LA_COVERAGE.length, 64);
  const dims = Object.keys(c.LA_COVERAGE_DIMENSIONS);
  assert.equal(dims.length, 13);
  for (const row of c.LA_COVERAGE) for (const d of dims) { assert.ok(statuses.has(row[d].status), `${row.parish} ${d}`); assert.ok(row[d].note.length > 10, `${row.parish} ${d} note`); }
  const by = (fips) => c.laCoverageFor(fips);
  assert.equal(by('22033').distressed.status, 'available');
  assert.equal(by('22033').parcels.status, 'available');
  assert.equal(by('22071').distressed.status, 'available');
  assert.equal(by('22071').parcels.status, 'available');
  assert.match(by('22071').parcels.note, /without a stated reuse licence/);
  assert.equal(by('22071').parcelRights.status, 'permission_pending', 'shown, but reuse permission is not claimed');
  assert.equal(by('22055').parcels.status, 'available', 'Lafayette LCG parcels (unlicensed, labelled)');
  assert.equal(by('22017').distressed.status, 'permission_pending');
  const totals = c.laCoverageTotals();
  assert.equal(totals.siteReport.available, 64);
  assert.equal(totals.taxSales.not_published, 64, 'no parish publishes tax sales as open map data');
  assert.equal(totals.foreclosures.not_published, 64);
  assert.equal(totals.parcels.available, 12, 'two licensed and ten shown without a stated licence');
  assert.equal(totals.parcelRights.available, 2, 'only East Baton Rouge and Tangipahoa are licensed');
});

test('site study geometry: closed clockwise circle at the requested radius; invalid sites are refused', async () => {
  const p = load('app/land-intelligence/parcel-inspection.ts');
  const ring = p.circlePolygon([-91.1871, 30.4495], 250).coordinates[0];
  assert.deepEqual(json(ring[0]), json(ring[ring.length - 1]));
  const signed = ring.slice(0, -1).reduce((sum, pt, i) => { const n = ring[i + 1]; return sum + pt[0] * n[1] - n[0] * pt[1]; }, 0);
  assert.ok(signed < 0, 'clockwise exterior ring');
  const g = load('app/land-intelligence/geometry.ts');
  for (const pt of ring) assert.ok(Math.abs(g.distanceMeters([-91.1871, 30.4495], pt) - 250) < 1.5, 'radius within 1.5 m');
  assert.equal(p.validParcelGeometry(p.circlePolygon([-90.07, 29.95], 2000)), true);
  assert.equal(p.isSiteKey('site:-91.18710,30.44950:250'), true);
  const route = load('app/api/land-intelligence/parcel-inspection/route.ts', {}, { fetch: async () => reply({ features: [] }) });
  const post = (body) => route.POST({ json: async () => body, headers: { get: () => '' }, signal: new AbortController().signal });
  assert.equal((await post({ site: { center: [-91.18, 30.44], radiusMeters: 333 } })).status, 400, 'radius must be one of the offered values');
  assert.equal((await post({ site: { center: [500, 30] } })).status, 400);
  const huge = { type: 'Polygon', coordinates: [[[-91.3, 30.3], [-91.0, 30.3], [-91.0, 30.6], [-91.3, 30.6], [-91.3, 30.3]]] };
  assert.equal((await post({ site: { center: [-91.15, 30.45], polygon: huge } })).status, 400, 'study areas over 25 km² are refused');
});

test('site reports stream groups as NDJSON and end with a report marked as a study area, never a parcel', async () => {
  const fetch = async (url) => {
    const u = String(url);
    if (/tigerweb/.test(u)) return reply({ features: [{ attributes: { GEOID: '22055', STATE: '22', BASENAME: 'Lafayette', NAME: 'Lafayette Parish' } }] });
    if (/\/resource\//.test(u)) return reply([]);
    return reply({ type: 'FeatureCollection', features: [] });
  };
  const route = load('app/api/land-intelligence/parcel-inspection/route.ts', {}, { fetch });
  const response = await route.POST({ json: async () => ({ site: { center: [-92.0198, 30.2241], radiusMeters: 250 } }), headers: { get: (h) => h === 'accept' ? 'application/x-ndjson' : '' }, signal: new AbortController().signal });
  const lines = (await response.text()).trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines[0].type, 'start');
  assert.equal(lines[0].site.parish.name, 'Lafayette');
  assert.equal(lines[0].site.state, 'Louisiana');
  assert.ok(lines.filter((l) => l.type === 'group').length > 30, 'groups arrive one by one');
  const report = lines.at(-1);
  assert.equal(report.type, 'report');
  assert.match(report.report.parcelKey, /^site:-92\.01980,30\.22410:250$/);
  assert.match(report.report.geometrySource, /not a parcel boundary/);
  assert.ok(report.report.groups.some((g) => g.id === 'la-distress'), 'Louisiana groups run for Louisiana sites');
  assert.ok(report.report.groups.some((g) => g.id === 'la-levees'));
});

test('client stream reader: batches updates, delivers the final report, and never updates after its selection was replaced', async () => {
  const lines = [{ type: 'start', geometry: square(0, 0), site: { center: [0, 0] } }, { type: 'group', group: { id: 'a', findings: [] } }, { type: 'group', group: { id: 'b', findings: [] } }, { type: 'report', report: { parcelKey: 'server', groups: [{ id: 'a' }, { id: 'b' }], checkedAt: 'x' } }];
  const make = (delayMs) => async () => new Response(new ReadableStream({ async start(controller) { for (const l of lines) { controller.enqueue(new TextEncoder().encode(JSON.stringify(l) + '\n')); await new Promise((r) => setTimeout(r, delayMs)); } controller.close(); } }), { headers: { 'content-type': 'application/x-ndjson' } });
  const s1 = load('app/land-intelligence/inspection-stream.ts', {}, { fetch: make(5) });
  const updates = [];
  await s1.streamInspection({ site: { center: [0, 0], radiusMeters: 250 } }, 'site:key', new AbortController().signal, (r) => updates.push(json(r)));
  const final = updates.at(-1);
  assert.equal(final.parcelKey, 'site:key', 'the client key replaces the server key');
  assert.equal(final.partial, false);
  assert.ok(updates.length < lines.length + 1, 'group updates are batched');
  const s2 = load('app/land-intelligence/inspection-stream.ts', {}, { fetch: make(60) });
  const controller = new AbortController(), late = [];
  const pending = s2.streamInspection({ parcelKey: 'la-22033:1' }, 'la-22033:1', controller.signal, (r) => late.push(r)).catch(() => undefined);
  await new Promise((r) => setTimeout(r, 20));
  controller.abort();
  await pending;
  assert.equal(late.filter((r) => r.partial === false).length, 0, 'no final report after the selection changed');
});

test('Socrata location columns become real points; records without coordinates are never placed at [0, 0]', () => {
  const p = load('app/land-intelligence/parcel-inspection.ts');
  assert.deepEqual(json(p.asGeometry({ latitude: '30.44971', longitude: '-91.1881', human_address: '{}' })), { type: 'Point', coordinates: [-91.1881, 30.44971] });
  assert.deepEqual(json(p.asGeometry({ type: 'Point', coordinates: [-91, 30] })), { type: 'Point', coordinates: [-91, 30] });
  assert.equal(p.asGeometry({ latitude: '0', longitude: '0' }), null);
  assert.equal(p.asGeometry({ human_address: '{}' }), null);
  assert.equal(p.asGeometry(null), null);
  assert.match(p.parcelWkt(square(-91.18, 30.44)), /^MULTIPOLYGON \(\(\(/);
});

test('boundary precision: distances use WGS84 scales, so a feature 499.3 m away stays inside a 500 m search', () => {
  const p = load('app/land-intelligence/parcel-inspection.ts');
  const [kx, ky] = p.wgs84Scale(30.4);
  assert.ok(Math.abs(ky - 110852) < 15 && Math.abs(kx - 96099) < 15, `metres per degree at 30.4°N: ${kx.toFixed(0)}, ${ky.toFixed(0)}`);
  const parcel = square(-90.07, 30.4, 0.0005);
  const north = [-90.07, 30.4005 + 499.3 / ky], east = [-90.0695 + 29.7 / kx, 30.4];
  assert.ok(Math.abs(p.pointToParcelMeters(north, parcel) - 499.3) < 0.2, 'north-south');
  assert.ok(Math.abs(p.pointToParcelMeters(east, parcel) - 29.7) < 0.05, 'east-west');
  const sm = load('app/api/land-intelligence/parcel-inspection/spatial-match.ts');
  assert.equal(sm.spatialRelation({ type: 'Point', coordinates: north }, parcel, 500, true)?.relationship, 'nearby', 'included at 499.3 m');
  assert.equal(sm.spatialRelation({ type: 'Point', coordinates: [-90.07, 30.4005 + 500.8 / ky] }, parcel, 500, true), null, 'excluded at 500.8 m');
  assert.ok(Math.abs(sm.linesToParcelMeters([[[east[0], 30.399], [east[0], 30.401]]], parcel) - 29.7) < 0.05, 'line distance on the same scales');
});

test('parcel colours: parish land use first, then Planning Commission land use, building use, zoning; each colour names its source', () => {
  const lu = load('app/land-intelligence/louisiana-landuse.ts');
  assert.deepEqual(json(lu.ebrLandUse('LDR, UND')), { category: 'residential', label: 'Low-density residential' });
  assert.equal(lu.ebrLandUse('INST').category, 'public');
  assert.equal(lu.ebrLandUse('UND').category, 'vacant', 'undeveloped is the only vacant signal');
  assert.equal(lu.ebrLandUse('XYZ'), null);
  assert.equal(lu.buildingUse('Residential'), 'residential');
  assert.equal(lu.buildingUse('Education'), 'public');
  assert.equal(lu.buildingUse('Unclassified'), null, 'an unclassified building says nothing');
  assert.equal(lu.jeffersonZoning('C2/R1A'), 'commercial');
  assert.equal(lu.jeffersonZoning('R1A/C2'), 'residential');
  assert.equal(lu.jeffersonZoning('IL/ILF'), 'industrial');
  assert.equal(lu.jeffersonZoning('U1S'), null, 'unknown codes are not guessed');
  assert.equal(lu.zoningText('(A1) AGRIGULTURAL'), 'agricultural', 'parish misspellings tolerated');
  assert.equal(lu.zoningText('(C2) GENERAL COMMERICAL'), 'commercial');
  assert.equal(lu.zoningText('Historic Urban Two-Family Residential District'), 'residential');
  assert.equal(lu.zoningText('(CITY) ZONED BY LOCAL MUNICIPALITY'), null);
  const la = load('app/land-intelligence/louisiana-parishes.ts');
  const sources = load('app/land-intelligence/parcel-sources.ts');
  const src = (fips) => la.LA_PARCEL_SOURCES.find((s) => s.fips === fips);
  const jeff = sources.normalizeParcel(src('22051'), { OBJECTID: 1, SITE_ID: '9', PRIMARY_ZONING: 'BC2' });
  assert.equal(jeff.category, 'commercial');
  assert.equal(jeff.categorySource, 'zoning');
  const laf = sources.normalizeParcel(src('22055'), { OBJECTID: 1, ASSMT_NUM: 'PAR-1', LAND_USE_DESC: 'Office, ' });
  assert.equal(laf.categorySource, 'parish land use');
  assert.equal(laf.useLabel, 'Office');
  const aj = sources.normalizeParcel(src('22033'), { ID: 1, ASSESSMENT_NUM: '9', STATUS: 'AJ', SUM_HOMESTEAD_EXEMPTION: 7500 });
  assert.equal(aj.category, 'other');
  assert.equal(aj.categorySource, 'adjudicated', 'adjudicated parcels are never recoloured');
  const calc = sources.normalizeParcel(src('22019'), { OBJECTID_12: 1, PIN: '1', Zn_Descr: '(CITY) ZONED BY LOCAL MUNICIPALITY' });
  assert.equal(calc.category, 'other');
  assert.equal(calc.categorySource, undefined, 'left for the map view to colour from building use');
});
