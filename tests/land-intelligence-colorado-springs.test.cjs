// El Paso County / Colorado Springs expansion (CS-0 and CS-1): the rights guard, corrected coverage and the openly
// licensed enrichments (DOLA districts, NCES schools, USFS wildfire hazard, USA Structures, SSURGO shrink-swell,
// state address points).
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
    // polygon-clipping checks for arrays from its own realm, so hand it plain copies of the vm's arrays.
    : name === 'polygon-clipping' ? (() => { const pc = require(name); const wrap = (fn) => (...args) => fn(...JSON.parse(JSON.stringify(args))); const api = { intersection: wrap(pc.intersection), union: wrap(pc.union), difference: wrap(pc.difference), xor: wrap(pc.xor) }; return { ...api, default: api, __esModule: true }; })()
    : name.startsWith('@/') || name.startsWith('.') ? load(name.startsWith('@/') ? name.slice(2) + '.ts' : path.resolve(path.dirname(abs), name) + '.ts', fetchMock, env) : require(name);
  const { outputText } = ts.transpileModule(fs.readFileSync(abs, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  vm.runInNewContext(outputText, { exports, require: requireLocal, fetch: fetchMock, process: { env, cwd: () => process.cwd() }, URL, URLSearchParams, AbortSignal, Date, Map, Set, Math, Number, String, Array, Object, JSON, Promise, Error, Buffer }, { filename: abs });
  return exports;
}
const plain = (value) => JSON.parse(JSON.stringify(value));
const reply = (body) => ({ ok: true, json: async () => body, text: async () => typeof body === 'string' ? body : JSON.stringify(body) });
const square = { type: 'Polygon', coordinates: [[[-104.606, 38.9418], [-104.6045, 38.9418], [-104.6045, 38.9426], [-104.606, 38.9426], [-104.606, 38.9418]]] };
const census = { result: { geographies: { States: [{ NAME: 'Colorado', STUSAB: 'CO' }], Counties: [{ NAME: 'El Paso County' }], 'Incorporated Places': [{ NAME: 'Colorado Springs city' }] } } };

test('rights guard: City, County, their ArcGIS Online orgs and the assessor viewer are restricted until approved', () => {
  const guard = load('app/land-intelligence/source-rights-guard.ts');
  const id = (url, env = {}) => guard.restrictedPublisher(url, env)?.id ?? null;
  assert.equal(id('https://gis.coloradosprings.gov/arcgis/rest/services/GeneralUse/PlanningZoning/MapServer/11'), 'cos-gis');
  assert.equal(id('https://gisstaging.coloradosprings.gov/arcgis/rest/services/OpenDataCOS/Planning/MapServer'), 'cos-gis');
  assert.equal(id('https://services1.arcgis.com/V0JDguEsaeBdf94U/arcgis/rest/services/RPTOS_EASEMENTS/FeatureServer/0'), 'cos-gis');
  assert.equal(id('https://gisservices.elpasoco.com/arcgis2/rest/services/Public/ZoningConsolidatedEPC/FeatureServer/0'), 'elpaso-gis');
  assert.equal(id('https://epc-assets.elpasoco.com/wp-content/uploads/sites/4/Data/EPC-Parcel-Data-20261117.zip'), 'elpaso-gis');
  assert.equal(id('https://services3.arcgis.com/r1Gf4AJYRBIM0N25/arcgis/rest/services/HLA_AreasOfChange/FeatureServer'), 'elpaso-gis');
  assert.equal(id('https://services1.arcgis.com/0plDVQODvYjBRQXP/arcgis/rest/services/PPACG_Parcels/FeatureServer'), 'elpaso-gis', 'PPACG parcels are built from county assessor files');
  assert.equal(id('https://property.spatialest.com/co/elpaso/#/property/6418216004'), 'elpaso-gis');
  assert.equal(id('https://property.spatialest.com/co/mesa/#/property/1'), null, 'another county on the same vendor is not covered');
  assert.equal(id('https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/MapServer/0'), null);
  assert.equal(id('https://services3.arcgis.com/DgjqnJA1rgO92Soi/arcgis/rest/services/x/FeatureServer/0'), null, 'the state OIT organisation is open');
  assert.equal(id('not a url'), null);
  assert.equal(id('https://gis.coloradosprings.gov/x/MapServer', { LAND_COS_DATA_APPROVED: 'true' }), null, 'recorded permission lifts the guard');
  assert.equal(id('https://gisservices.elpasoco.com/x/MapServer', { LAND_COS_DATA_APPROVED: 'true' }), 'elpaso-gis', 'one approval does not cover the other publisher');
  assert.deepEqual(plain(guard.restrictedPublishersFor('Colorado', 'El Paso County').map((p) => p.id)), ['cos-gis', 'elpaso-gis']);
  assert.deepEqual(plain(guard.restrictedPublishersFor('Colorado', 'El Paso', { LAND_ELPASO_DATA_APPROVED: 'true' }).map((p) => p.id)), ['cos-gis']);
  assert.deepEqual(plain(guard.restrictedPublishersFor('Texas', 'El Paso County')), [], 'El Paso, Texas is a different county');
  assert.deepEqual(plain(guard.restrictedPublishersFor('Colorado', 'Denver')), []);
});

test('zoning in El Paso County: restricted layers are never queried and the result says withheld with official links', async () => {
  const calls = [];
  const fetchMock = async (url) => {
    const href = String(url);
    calls.push(href);
    if (href.includes('geocoding.geo.census.gov')) return reply(census);
    if (href.includes('Colorado_Public_Parcels')) return reply({ features: [] });
    if (href.includes('sharing/rest/search')) return reply({ results: [
      { title: 'Planning - Zoning - SV', owner: 'andrew.mead@coloradosprings.gov_coloradosprings', url: 'https://gis.coloradosprings.gov/arcgis/rest/services/GeneralUse/PlanningZoning/MapServer', numViews: 900 },
      { title: 'ZoningConsolidatedEPC', owner: 'VanessaVedral_PPROEM', url: 'https://gisservices.elpasoco.com/arcgis2/rest/services/Public/ZoningConsolidatedEPC/FeatureServer/0', numViews: 50 },
    ] });
    throw new Error(`unexpected ${href}`);
  };
  const { GET } = load('app/api/land-intelligence/zoning/route.ts', fetchMock);
  const result = (await GET({ nextUrl: new URL('http://local/api/land-intelligence/zoning?lng=-104.8226&lat=38.8333') })).body;
  assert.equal(result.status, 'withheld');
  assert.equal(result.district, null);
  assert.match(result.note, /City of Colorado Springs.*El Paso County.*written permission/);
  assert.ok(result.officialLinks.some((link) => link.url === 'https://coloradosprings.gov/planning'));
  assert.equal(calls.some((href) => /coloradosprings\.gov|elpasoco\.com/.test(href)), false, 'no request reached a restricted publisher');
});

test('county parcel record discovery skips restricted publishers', async () => {
  const calls = [];
  const fetchMock = async (url) => {
    const href = String(url);
    calls.push(href);
    if (href.includes('sharing/rest/search')) return reply({ results: [{ title: 'Land Records - SV', owner: 'andrew.mead@coloradosprings.gov_coloradosprings', url: 'https://gis.coloradosprings.gov/arcgis/rest/services/GeneralUse/LandRecords/MapServer' }] });
    throw new Error(`unexpected ${href}`);
  };
  const { findCountyRecord } = load('app/land-intelligence/county-record.ts', fetchMock);
  assert.equal(await findCountyRecord({ lng: -104.8226, lat: 38.8333, county: 'El Paso County', state: 'Colorado', parcelId: '6418216004', address: '' }), null);
  assert.equal(calls.some((href) => href.includes('coloradosprings.gov')), false);
});

test('coverage profile reports what each Colorado county actually publishes', () => {
  const sections = load('app/land-intelligence/inspection-sections.ts');
  const level = (rows, family) => rows.find((row) => row.family === family)?.level;
  const elPaso = plain(sections.coverageProfile('Colorado', 'El Paso'));
  assert.deepEqual(['owner', 'value', 'salePrice', 'legal', 'tax', 'zoning', 'countyDetail', 'comparables'].map((family) => level(elPaso, family)), ['no', 'no', 'no', 'no', 'no', 'no', 'no', 'no']);
  assert.equal(level(elPaso, 'address'), 'partial', 'state address points fill in');
  assert.equal(level(elPaso, 'buildings'), 'partial', 'footprints only');
  assert.match(elPaso.find((row) => row.family === 'countyDetail').note, /weekly file.*withheld until .*written permission/);
  assert.match(elPaso.find((row) => row.family === 'zoning').note, /withheld.*official map linked/);
  assert.equal(level(elPaso, 'districts'), 'yes');
  assert.equal(level(elPaso, 'wildfire'), 'yes');
  assert.match(elPaso.find((row) => row.family === 'owner').note, /0% filled/);
  // Measured gaps elsewhere that the old Colorado-wide row hid.
  assert.equal(level(plain(sections.coverageProfile('Colorado', 'Larimer')), 'value'), 'no');
  assert.equal(level(plain(sections.coverageProfile('Colorado', 'Douglas')), 'salePrice'), 'no');
  assert.equal(level(plain(sections.coverageProfile('Colorado', 'Summit')), 'owner'), 'no');
  assert.equal(level(plain(sections.coverageProfile('Colorado', 'Arapahoe')), 'legal'), 'no');
  // Unchanged where the county is filled, and live county records still win.
  const denver = plain(sections.coverageProfile('Colorado', 'Denver'));
  assert.deepEqual(['owner', 'value', 'legal', 'zoning', 'salePrice'].map((family) => level(denver, family)), ['yes', 'yes', 'yes', 'yes', 'yes']);
  assert.equal(level(plain(sections.coverageProfile('Colorado', 'Adams')), 'value'), 'yes');
  assert.equal(level(plain(sections.coverageProfile('Utah', 'Salt Lake')), 'buildings'), 'partial');
  for (const source of ['elpaso-assessor', 'elpaso-gis', 'cos-gis']) assert.deepEqual([sections.SOURCE_RIGHTS[source].display, sections.SOURCE_RIGHTS[source].export], [false, false], `${source} is not connected`);
  assert.equal(sections.SOURCE_RIGHTS['csfs-cowra'].export, false, 'CSFS tiles are view-only');
  assert.equal(sections.sectionAllowed('engineering', 'export'), true, 'the engineering section stays exportable');
  assert.match(sections.SOURCE_RIGHTS['usa-structures'].attribution, /CC BY 4\.0/);
});

test('DOLA districts: type names, metro note, profile link and order', () => {
  const open = load('app/api/land-intelligence/parcel-inspection/open-enrichments.ts');
  assert.equal(open.districtType('99'), 'School district');
  assert.equal(open.districtType(6), 'Metropolitan district');
  assert.equal(open.districtType('500'), 'DOLA type 500');
  assert.equal(open.dolaProfileUrl('21089'), 'https://dola.colorado.gov/dlg_lgis_ui_pu/publicLGInfo.jsf?id=21089');
  assert.equal(open.dolaProfileUrl('x'), open.DOLA_DISTRICTS);
  const metro = plain(open.districtFinding({ type: 'Feature', geometry: square, properties: { lgid: '21089', lgname: 'Woodmen Hills Metropolitan District', lgtypeid: '6', lastupdate: 'September 2026', source: 'El Paso County Assessor' } }));
  assert.match(metro.detail, /^Metropolitan district · metro districts can levy their own debt and operating mill levies/);
  assert.match(metro.detail, /DOLA boundary updated September 2026/);
  assert.equal(metro.recordDate, 'September 2026');
});

test('district group queries DOLA with generalized polygons and is Colorado only', async () => {
  let body;
  const open = load('app/api/land-intelligence/parcel-inspection/open-enrichments.ts', async (url, options) => {
    body = new URLSearchParams(options.body);
    // Districts are far larger than the parcel and contain it.
    const district = { type: 'Polygon', coordinates: [[[-104.7, 38.9], [-104.5, 38.9], [-104.5, 39.0], [-104.7, 39.0], [-104.7, 38.9]]] };
    return reply({ type: 'FeatureCollection', features: [
      { type: 'Feature', id: 1, geometry: district, properties: { lgid: '21052', lgname: 'Pikes Peak Library District', lgtypeid: '16' } },
      { type: 'Feature', id: 2, geometry: district, properties: { lgid: '21913', lgname: 'Falcon 49 School District', lgtypeid: '99' } },
      { type: 'Feature', id: 3, geometry: district, properties: { lgid: '21089', lgname: 'Woodmen Hills Metropolitan District', lgtypeid: '6' } },
    ] });
  });
  const group = plain(await open.coloradoDistrictsGroup(square, 'co:1'));
  assert.equal(group.status, 'found');
  assert.deepEqual(group.findings.map((finding) => finding.name), ['Falcon 49 School District', 'Woodmen Hills Metropolitan District', 'Pikes Peak Library District']);
  assert.equal(body.get('maxAllowableOffset'), '0.00005');
  assert.equal((await open.coloradoDistrictsGroup(square, 'ut:1')).status, 'outside_coverage');
});

test('schools: nearest first, capped list, NCES link, and a wider search only when none are close', async () => {
  const open = load('app/api/land-intelligence/parcel-inspection/open-enrichments.ts');
  const point = (id, lng, lat, name) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: { NCESSCH: id, NAME: name, STREET: '1 School Rd', CITY: 'PEYTON', SCHOOLYEAR: '2024-2025' } });
  const findings = plain(open.schoolFindings([point('080306000224', -104.59, 38.95, 'Far'), point('080306000225', -104.603, 38.943, 'Near')], square));
  assert.deepEqual(findings.map((finding) => finding.name), ['Near', 'Far']);
  assert.equal(findings[0].recordUrl, 'https://nces.ed.gov/ccd/schoolsearch/school_detail.asp?ID=080306000225');
  assert.match(findings[0].detail, /NCES 2024-2025 location · 0\.\d\d mi from the parcel/);
  const distances = [];
  const grouped = load('app/api/land-intelligence/parcel-inspection/open-enrichments.ts', async (url, options) => {
    const params = new URLSearchParams(options.body);
    distances.push(params.get('distance'));
    return reply({ type: 'FeatureCollection', features: params.get('distance') === '8000' ? [point('080306000224', -104.59, 38.95, 'Far')] : [] });
  });
  const group = plain(await grouped.schoolsGroup(square));
  assert.deepEqual(distances, ['1600', '8000']);
  assert.equal(group.status, 'found');
});

test('wildfire hazard: classes, highest first, low classes informational, outside CONUS unknown', async () => {
  const open = load('app/api/land-intelligence/parcel-inspection/open-enrichments.ts');
  const at = (value) => ({ value: String(value), location: { x: -104.6, y: 38.94 } });
  const findings = plain(open.wildfireFindings([at(2), at(4), at(4), at(6), at(255)]));
  assert.deepEqual(findings.map((finding) => finding.name), ['Wildfire hazard potential: High', 'Wildfire hazard potential: Low', 'Wildfire hazard potential: Non-burnable (developed, rock or bare ground)']);
  assert.deepEqual(findings.map((finding) => finding.informational), [false, true, true]);
  assert.match(findings[0].detail, /class 4 of 5/);
  const points = plain(open.samplePoints(square));
  assert.ok(points.length >= 1 && points.length <= 9);
  let sent;
  const live = load('app/api/land-intelligence/parcel-inspection/open-enrichments.ts', async (url) => { sent = new URL(url); return reply({ samples: [{ value: 'NoData', location: { x: -150, y: 61 } }] }); });
  const group = plain(await live.wildfireGroup(square));
  assert.equal(group.status, 'coverage_unknown');
  assert.equal(sent.pathname.endsWith('/getSamples'), true);
  assert.equal(JSON.parse(sent.searchParams.get('geometry')).spatialReference.wkid, 4326);
});

test('expansive soils: NRCS classes, WKT for SDA, low-only parcels report no features', async () => {
  const open = load('app/api/land-intelligence/parcel-inspection/open-enrichments.ts');
  assert.deepEqual([1.5, 3, 5.9, 6, 9, null].map(open.shrinkSwellClass), ['Low', 'Moderate', 'Moderate', 'High', 'Very high', null]);
  const wkt = open.parcelWkt(square);
  assert.match(wkt, /^POLYGON\(\(-104\.606000 38\.941800, .*-104\.606000 38\.941800\)\)$/);
  const big = { type: 'Polygon', coordinates: [[...Array.from({ length: 1200 }, (_, i) => [-104.6 + Math.cos(i / 191) * 0.001, 38.9 + Math.sin(i / 191) * 0.001]), [-104.6 + 0.001, 38.9]]] };
  big.coordinates[0][0] = [-104.6 + 0.001, 38.9];
  assert.ok(open.parcelWkt(big).split(',').length <= 402, 'thinned for SDA');
  const rows = plain(open.shrinkSwellRows([['mukey', 'muname', 'compname', 'comppct_r', 'lep'], ['1', 'Nunn clay loam', 'Nunn', '85', '7.5'], ['2', 'Columbine gravelly sandy loam', 'Columbine', '97', '1.5']]));
  const findings = plain(open.shrinkSwellFindings(rows, square));
  assert.deepEqual(findings.map((finding) => finding.name), ['High shrink-swell: Nunn']);
  assert.match(findings[0].detail, /up to 7\.5% .*Nunn is 85% of map unit Nunn clay loam/);
  let query;
  const live = load('app/api/land-intelligence/parcel-inspection/open-enrichments.ts', async (url, options) => { query = JSON.parse(options.body).query; return reply({ Table: [['mukey', 'muname', 'compname', 'comppct_r', 'lep'], ['2', 'Columbine', 'Columbine', '97', '1.5']] }); });
  const group = plain(await live.expansiveSoilsGroup(square));
  assert.equal(group.status, 'no_features');
  assert.match(group.note, /low shrink-swell \(highest linear extensibility 1\.5%\)/);
  assert.match(query, /SDA_Get_Mukey_from_intersection_with_WktWgs84\('POLYGON/);
  assert.match(query, /majcompflag = 'Yes' AND h\.hzdept_r < 150/);
});

test('USA Structures footprints: occupancy, area, measured height and record link', () => {
  const open = load('app/api/land-intelligence/parcel-inspection/open-enrichments.ts');
  const finding = plain(open.structureFinding({ type: 'Feature', geometry: square, properties: { BUILD_ID: 16898623, OCC_CLS: 'Residential', PRIM_OCC: 'Single Family Dwelling', SQFEET: 1428.92, HEIGHT: null, IMAGE_DATE: 1687132800000, SOURCE: 'ORNL', VAL_METHOD: 'Manual' } }));
  assert.equal(finding.name, 'Residential · Single Family Dwelling');
  assert.equal(finding.detail, '1,429 sq ft footprint · imagery 2023-06-19 · source ORNL · validation: manual');
  assert.match(finding.recordUrl, /USA_Structures_View\/FeatureServer\/0\/query\?where=BUILD_ID%3D16898623/);
  assert.match(plain(open.structureFinding({ type: 'Feature', geometry: square, properties: { BUILD_ID: 1, HEIGHT: 20.54 } })).detail, /^67 ft tall \(measured\)/);
});

test('feasibility roll-up ignores context (districts, schools) and informational wildfire classes', () => {
  const sections = load('app/land-intelligence/inspection-sections.ts');
  const finding = (id, extra = {}) => ({ id, name: id, detail: '', relationship: 'intersects', distanceMeters: null, sourceId: id, sourceRecordId: id, recordUrl: '', recordDate: '', geometry: square, ...extra });
  const rollup = plain(sections.constraintRollup({ parcelKey: 'co:1', checkedAt: '', groups: [
    { id: 'colorado-districts', label: 'Taxing and service districts', source: '', sourceUrl: '', status: 'found', note: '', findings: [finding('d1')] },
    { id: 'wildfire-hazard', label: 'Wildfire hazard potential', source: '', sourceUrl: '', status: 'found', note: '', findings: [finding('w-low', { informational: true })] },
    { id: 'expansive-soils', label: 'Expansive soils', source: '', sourceUrl: '', status: 'found', note: '', findings: [finding('high shrink-swell')] },
  ] }));
  assert.deepEqual(rollup.rows.map((row) => [row.id, row.onParcel]), [['geology', 1]]);
});

test('address points fill an empty site address and keep its origin; the route only asks when needed', async () => {
  const live = load('app/land-intelligence/colorado-live.ts');
  const list = plain(live.addressList([{ AddrFull: '113 E PIKES PEAK AVE UNIT 2', PlaceName: 'COLORADO SPRINGS', Zipcode: '80903', MOD_DATE: 1777273200000 }, { AddrFull: '113 E PIKES PEAK AVE', PlaceName: 'COLORADO SPRINGS', Zipcode: '80903', MOD_DATE: 1700000000000 }, { AddrFull: '113 E PIKES PEAK AVE', PlaceName: 'COLORADO SPRINGS', Zipcode: '80903' }]));
  assert.deepEqual(list.addresses, ['113 E PIKES PEAK AVE, COLORADO SPRINGS 80903', '113 E PIKES PEAK AVE UNIT 2, COLORADO SPRINGS 80903']);
  assert.equal(list.total, 2);
  assert.equal(list.modified, '2026-04-27');
  const detail = { parcel: { address: '' } };
  live.applyAddressPoints(detail, { status: 'ready', addresses: list.addresses, total: 2, modified: list.modified, source: 's', sourceUrl: 'u', checkedAt: '' });
  assert.equal(detail.parcel.address, '113 E PIKES PEAK AVE, COLORADO SPRINGS 80903');
  assert.match(detail.addressOrigin, /State address point inside the parcel \(1 of 2\)/);
  const kept = { parcel: { address: '1 Main St' } };
  live.applyAddressPoints(kept, { status: 'ready', addresses: ['x'], total: 1, modified: '', source: 's', sourceUrl: 'u', checkedAt: '' });
  assert.equal(kept.parcel.address, '1 Main St');
  assert.equal(kept.addressOrigin, undefined);

  const calls = [];
  const { GET } = load('app/api/land-intelligence/parcel-detail/route.ts', async (url, options) => {
    const href = String(url), params = new URLSearchParams(options?.body);
    calls.push(href);
    if (href.includes('Colorado_Public_Addresses')) return reply({ features: [{ attributes: { AddrFull: '7553 JAOUL PT', PlaceName: 'PEYTON', Zipcode: '80831' } }] });
    if (params.get('returnGeometry') === 'true') return reply({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { OBJECTID: 9 }, geometry: square }] });
    return reply({ features: [{ attributes: { OBJECTID: 9, parcel_id: '4306317065', countyName: 'El Paso', URL: 'https://property.spatialest.com/co/elpaso/#/property/4306317065' } }] });
  });
  const result = (await GET({ nextUrl: new URL('http://local.test/?key=co:9') })).body.detail;
  assert.equal(result.parcel.address, '7553 JAOUL PT, PEYTON 80831');
  assert.equal(result.addressPoints.status, 'ready');
  assert.equal(calls.length, 3, 'record, geometry, address points');
});

test('El Paso official record links are links only and cover assessor, treasurer, recorder, permits and planning', () => {
  const { officialRecordLinks } = load('app/land-intelligence/county-links.ts');
  const links = plain(officialRecordLinks('Colorado', 'El Paso County'));
  assert.equal(links.length, 7);
  assert.ok(links.every((link) => link.url.startsWith('https://')));
  assert.deepEqual(plain(officialRecordLinks('Colorado', 'Denver')), []);
});

test('pending sources are declared with their verified layouts but connectable only after permission', () => {
  const pending = load('app/land-intelligence/pending-sources.ts');
  const guard = load('app/land-intelligence/source-rights-guard.ts');
  assert.deepEqual(plain(pending.connectableSources({})), []);
  assert.ok(pending.PENDING_SOURCES.every((source) => guard.restrictedPublisher(source.url, {})?.id === source.publisher), 'every declared URL is caught by the guard');
  const parcelFile = pending.PENDING_SOURCES.find((source) => source.id === 'elpaso-parcel-file');
  assert.ok(parcelFile.excluded.includes('MAILADR') && !('MAILADR' in parcelFile.fields), 'mailing addresses are never mapped');
  assert.deepEqual(plain(pending.connectableSources({ LAND_COS_DATA_APPROVED: 'true' }).map((source) => source.publisher)).every((id) => id === 'cos-gis'), true);
});

test('USA Structures is queried in one unpaged request (the view cannot page)', async () => {
  const bodies = [];
  const open = load('app/api/land-intelligence/parcel-inspection/open-enrichments.ts', async (url, options) => {
    bodies.push(new URLSearchParams(options.body));
    return reply({ type: 'FeatureCollection', features: [{ type: 'Feature', id: 7, geometry: square, properties: { BUILD_ID: 7, OCC_CLS: 'Residential', SQFEET: 1500 } }] });
  });
  const group = plain(await open.structuresGroup(square));
  assert.equal(bodies.length, 1);
  assert.equal(bodies[0].has('resultOffset'), false);
  assert.equal(bodies[0].has('resultRecordCount'), false);
  assert.equal(group.status, 'found');
});

test('license text guard: real restrictive terms are caught, plain disclaimers are not', async () => {
  const guard = load('app/land-intelligence/source-rights-guard.ts');
  // Texts as published on the ArcGIS Online items (checked 2026-11-28).
  const restrictive = [
    'This data is provided for use in an academic project and may not be altered or shared publicly. Symbology changes, queries, and similar that do not change the underlying data are allowed.', // City of Fountain zoning
    'COPYRIGHT 2023 by the Board of County Commissioners, El Paso County, Colorado. All rights reserved. No part of this document or data contained hereon may be reproduced; used to prepare derivative products; or distributed without the specific written approval of the Board of County Commissioners', // El Paso County
    'All rights reserved. This work, and/or the data contained hereon, may not be reproduced, modified, distributed, published, used to prepare derivative works, publicly displayed or commercially exploited in any manner without the prior express written consent of the City of Colorado Springs', // City
    'For use by city employees and designated agencies.', // Fountain water mains
  ];
  const open = [
    'The City of Manitou Springs provides this digital geographic data to the general public as a courtesy. The information contained herein was generated from GIS data maintained by different county departments solely for internal use. All data and information is provided “as is” without warranty.',
    'This data, information, or mapping product ("product") is made available by the Pikes Peak Area Council of Governments (PPACG) as a public service. PPACG provides this product "as is" with no warranties of any kind.',
    'This work is licensed under a Creative Commons by Attribution (CC BY 4.0) license.',
    '',
  ];
  for (const text of restrictive) assert.equal(guard.restrictiveLicense(text), true, text.slice(0, 50));
  for (const text of open) assert.equal(guard.restrictiveLicense(text), false, text.slice(0, 50));

  const calls = [];
  const fountain = { result: { geographies: { States: [{ NAME: 'Colorado', STUSAB: 'CO' }], Counties: [{ NAME: 'Pueblo County' }], 'Incorporated Places': [{ NAME: 'Exampletown city' }] } } };
  const { GET } = load('app/api/land-intelligence/zoning/route.ts', async (url) => {
    const href = String(url); calls.push(href);
    if (href.includes('geocoding.geo.census.gov')) return reply(fountain);
    if (href.includes('Colorado_Public_Parcels')) return reply({ features: [] });
    if (href.includes('sharing/rest/search')) return reply({ results: [{ title: 'Zoning', owner: 'planner_ExampletownCO', url: 'https://services.arcgis.com/abc/arcgis/rest/services/Zoning/FeatureServer/25', numViews: 10, licenseInfo: restrictive[0] }] });
    throw new Error(`unexpected ${href}`);
  });
  const result = (await GET({ nextUrl: new URL('http://local/api/land-intelligence/zoning?lng=-104.7&lat=38.4') })).body;
  assert.equal(result.status, 'none', 'outside El Paso a restricted item simply yields no zoning layer');
  assert.equal(calls.some((href) => href.includes('/Zoning/FeatureServer')), false, 'the restricted layer is never queried');
});
