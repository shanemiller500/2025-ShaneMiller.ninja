// Louisiana Phase L1: parish registry, rights gating, parish schemas and identifiers, coverage states, discovery off.
// Fixtures are real attribute values read from the parish layers on 2026-11-29 (owner names replaced by placeholders).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, env = {}, cache = new Map()) {
  const abs = path.resolve(file);
  if (cache.has(abs)) return cache.get(abs);
  const exports = {};
  cache.set(abs, exports);
  const requireLocal = (name) => name.startsWith('node:') ? require(name) : name.startsWith('@/') || name.startsWith('.') ? load(name.startsWith('@/') ? name.slice(2) + '.ts' : path.resolve(path.dirname(abs), name) + '.ts', env, cache) : require(name);
  const { outputText } = ts.transpileModule(fs.readFileSync(abs, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  vm.runInNewContext(outputText, { exports, require: requireLocal, process: { env, cwd: () => process.cwd() }, URL, URLSearchParams, AbortSignal, Date, Map, Set, Math, Number, String, Array, Object, JSON, Promise, Error, Buffer, RegExp }, { filename: abs });
  return exports;
}
const json = (value) => JSON.parse(JSON.stringify(value));
const la = load('app/land-intelligence/louisiana-parishes.ts');
const sources = load('app/land-intelligence/parcel-sources.ts');
const detail = load('app/land-intelligence/parcel-detail.ts');
const guard = load('app/land-intelligence/source-rights-guard.ts');
const sections = load('app/land-intelligence/inspection-sections.ts');
const listing = load('app/land-intelligence/listing-market.ts');
const src = (fips) => la.LA_PARCEL_SOURCES.find((item) => item.fips === fips);
// No registered parish is pending any more (owner decision 2026-11-30); the preview gate is still tested with this one.
const pendingCopy = (fips) => ({ ...src(fips), rights: { ...src(fips).rights, status: 'pending' } });

test('registry: all 64 parishes, unique odd FIPS 22001–22127, an evidenced state for each', () => {
  assert.equal(la.LA_PARISHES.length, 64);
  const fips = la.LA_PARISHES.map((item) => item.fips);
  assert.equal(new Set(fips).size, 64);
  assert.deepEqual(json(fips), Array.from({ length: 64 }, (_, i) => `22${String(2 * i + 1).padStart(3, '0')}`));
  assert.equal(new Set(la.LA_PARISHES.map((item) => item.name)).size, 64);
  for (const item of la.LA_PARISHES) {
    const [w, s, e, n] = item.bbox;
    assert.ok(w < e && s < n && w > -94.1 && e < -88.7 && s > 28.8 && n < 33.1, `${item.name} bounding box inside Louisiana`);
    if (item.coverage !== 'source') assert.ok(item.note.length > 20, `${item.name} explains its coverage state`);
  }
  // Coverage tally: the 2026-11-29 audit plus Lafayette's own LCG layer (found 2026-11-30): 12 parish sources, 11 restricted, 4 failed, 7 unverified, 4 copies only, 26 none.
  const tally = {};
  for (const item of la.LA_PARISHES) tally[item.coverage] = (tally[item.coverage] ?? 0) + 1;
  assert.deepEqual(json(tally), { source: 12, unverified: 7, failed: 4, restricted: 11, none: 26, copy_only: 4 });
});

test('the 12 reviewed parish layers match the parishes marked as having a source', () => {
  assert.equal(la.LA_PARCEL_SOURCES.length, 12);
  const withSource = la.LA_PARISHES.filter((item) => item.coverage === 'source').map((item) => item.fips).sort();
  assert.deepEqual(json(la.LA_PARCEL_SOURCES.map((item) => item.fips).sort()), json(withSource));
  for (const source of la.LA_PARCEL_SOURCES) {
    assert.equal(source.id, `la-${source.fips}`);
    assert.equal(source.fields.split(',')[0], source.oid, `${source.parish}: the map query orders by the object ID field`);
    const detailFields = new Set(source.detailFields.split(','));
    for (const field of source.fields.split(',')) assert.ok(detailFields.has(field), `${source.parish} detail includes map field ${field}`);
    const mapped = [...source.map.id, ...(source.map.address ?? []), ...(source.map.owner ?? []), ...(source.map.zoning ?? []), ...(source.map.landUse ?? []),
      ...['assessment', 'city', 'zip', 'acres', 'market', 'assessed', 'land', 'improvements', 'lot', 'homestead', 'taxable', 'taxesOwed', 'legal', 'subdivision', 'lotNo', 'block', 'saleYear', 'salePrice', 'saleDate', 'saleQualified', 'book', 'page', 'deed', 'status', 'yearBuilt', 'livingArea', 'recordUrl', 'received'].map((key) => source.map[key]).filter(Boolean),
      ...(source.map.extra ?? []).flatMap(([, fields]) => fields.split('|'))];
    for (const field of mapped) assert.ok(detailFields.has(field), `${source.parish}: mapped field ${field} is requested`);
    assert.ok(/^https:\/\//.test(source.url) && /\/(MapServer|FeatureServer)\/\d+$/.test(source.url));
    assert.ok(source.records > 10000, `${source.parish} record count recorded`);
  }
  assert.equal(la.LA_PARCEL_SOURCES.reduce((sum, item) => sum + item.records, 0), 1134967 + 117084);
});

test('no mailing address or contact field is ever requested (D2)', () => {
  const personal = /mail|owner_?add|owner_city|address[12]$|^address[12]|pstl(?!city|zip|state)|taxpayer_addr|phone|email|contact|careof/i;
  for (const source of la.LA_PARCEL_SOURCES) for (const field of source.detailFields.split(',')) {
    assert.ok(!personal.test(field.replace(/^PHYSICAL_/, '')), `${source.parish}: ${field} is not a personal field`);
  }
  // Physical (site) address fields are allowed; owner mailing columns present in these layers are not listed.
  assert.ok(!src('22033').detailFields.includes('OWNER_ADDRESS'));
  assert.ok(!src('22071').detailFields.includes('PSTLADDRESS'));
  assert.ok(!src('22087').detailFields.includes('Owner_Address'));
  assert.ok(!/MAIL_|PROPERTY_TRANSACTIONS/.test(src('22055').detailFields), 'Lafayette: no mailing fields or transaction list');
});

test('rights: East Baton Rouge and Tangipahoa are licensed; the other ten are official data shown without a stated licence', () => {
  assert.deepEqual(json(la.LA_PARCEL_SOURCES.filter((item) => item.rights.status === 'cleared').map((item) => item.fips).sort()), ['22033', '22105']);
  assert.deepEqual(json(la.LA_PARCEL_SOURCES.filter((item) => item.rights.status === 'unlicensed').map((item) => item.parish).sort()),
    ['Acadia', 'Calcasieu', 'East Feliciana', 'Jefferson', 'Lafayette', 'Orleans', 'Ouachita', 'St. Bernard', 'St. Tammany', 'Terrebonne']);
  for (const source of la.LA_PARCEL_SOURCES) {
    assert.ok(source.rights.basis.length > 40 && source.rights.attribution && /^https:\/\//.test(source.rights.evidenceUrl), `${source.parish} rights recorded`);
    if (source.rights.status === 'unlicensed') assert.match(source.rights.basis, /states no reuse licence.*not endorsed/, `${source.parish} says where the data comes from and that no licence is stated`);
  }
  assert.deepEqual(json(la.LA_CLEARED_PARISHES.map((item) => item.parish).sort()), ['East Baton Rouge', 'Tangipahoa']);
  assert.equal(la.LA_LIVE_PARISHES.length, 12);
  assert.match(la.LA_UNLICENSED_LABEL, /^Official parish data shown without a stated reuse licence; not endorsed by the parish/);
});

test('activation: licensed and unlicensed parishes are live; a pending source is queried only under a local preview flag, never on Vercel production', () => {
  const orleans = pendingCopy('22071'), ebr = src('22033');
  assert.equal(la.laSourceActive(ebr, {}), true);
  assert.equal(la.laSourceActive(src('22071'), {}), true, 'unlicensed Orleans is live');
  assert.equal(la.laSourceActive(src('22071'), { VERCEL_ENV: 'production' }), true);
  assert.equal(la.laSourceActive(orleans, {}), false);
  assert.equal(la.laSourceActive(orleans, { LAND_LA_PREVIEW_PARISHES: '22071' }), true);
  assert.equal(la.laSourceActive(orleans, { LAND_LA_PREVIEW_PARISHES: 'la-22071, 22051' }), true);
  assert.equal(la.laSourceActive(orleans, { LAND_LA_PREVIEW_PARISHES: 'all' }), true);
  assert.equal(la.laSourceActive(orleans, { LAND_LA_PREVIEW_PARISHES: 'all', VERCEL_ENV: 'production' }), false);
  assert.equal(la.laSourceActive(orleans, { LAND_LA_PREVIEW_PARISHES: '22071; DROP' }), true, 'junk tokens ignored');
  assert.equal(la.laPreviewParishes({ LAND_LA_PREVIEW_PARISHES: '12345,abc' }).size, 0);
});

test('owner fields are requested for live parishes (licensed or unlicensed), never for a pending source', () => {
  assert.match(la.laDetailFields(src('22033')), /(^|,)OWNER(,|$)/);
  assert.match(la.laDetailFields(src('22105')), /(^|,)OWNER(,|$)/);
  assert.match(la.laDetailFields(src('22071')), /OWNERNME1/);
  assert.match(la.laDetailFields(src('22087')), /Owner_Name/);
  assert.match(la.laDetailFields(src('22055')), /(^|,)OWNERS(,|$)/);
  assert.doesNotMatch(la.laDetailFields(pendingCopy('22071')), /OWNERNME/);
  assert.doesNotMatch(la.laDetailFields(pendingCopy('22019')), /(^|,)NAME(,|$)/);
});

test('map sources: statewide layers unchanged; every live parish joins', () => {
  const plain = load('app/land-intelligence/parcel-sources.ts', {});
  const preview = load('app/land-intelligence/parcel-sources.ts', { LAND_LA_PREVIEW_PARISHES: 'all' });
  const ids = (module, bounds) => json(module.sourcesForBounds(bounds).map((item) => item.id));
  assert.deepEqual(ids(plain, [-105.0, 39.7, -104.98, 39.72]), ['co'], 'Denver');
  assert.deepEqual(ids(plain, [-91.19, 30.44, -91.17, 30.46]), ['la-22033'], 'Baton Rouge');
  assert.deepEqual(ids(plain, [-90.48, 30.5, -90.46, 30.52]), ['la-22105'], 'Hammond');
  assert.deepEqual(ids(plain, [-90.08, 29.95, -90.06, 29.97]).sort(), ['la-22051', 'la-22071'], 'a Central City view meets the Orleans and Jefferson boxes (St. Bernard starts east of -90.013)');
  assert.deepEqual(ids(preview, [-90.08, 29.95, -90.06, 29.97]).sort(), ['la-22051', 'la-22071']);
  assert.deepEqual(ids(plain, [-92.03, 30.22, -92.02, 30.23]), ['la-22055'], 'Lafayette');
  assert.equal(plain.PARCEL_SOURCES.length, 6, 'statewide list untouched');
  assert.equal(plain.parcelSourceById('la-22071').parish, 'Orleans');
  assert.equal(preview.parcelSourceById('la-22071').parish, 'Orleans');
  assert.equal(plain.registeredParcelSource('la-22071').parish, 'Orleans', 'the client can still name the source');
  assert.equal(plain.objectIdField(src('22019')), 'OBJECTID_12');
  assert.equal(plain.objectIdField(src('22033')), 'ID');
  assert.equal(plain.objectIdField(src('22073')), 'FID');
  assert.equal(plain.objectIdField(plain.PARCEL_SOURCES.find((item) => item.id === 'nc')), 'objectid');
  assert.equal(plain.objectIdField(plain.PARCEL_SOURCES.find((item) => item.id === 'co')), 'OBJECTID');
});

test('parish schemas normalize to the shared parcel record with durable la:<fips>:<id> identities', () => {
  const ebr = sources.normalizeParcel(src('22033'), { ID: 107335, ASSESSMENT_NUM: '1234567', PRONO: '0', PHYSICAL_ADDRESS: '123 MAIN ST', STATUS: 'AC', SUM_HOMESTEAD_EXEMPTION: 7500, SUM_FAIR_MARKET_VALUE: 245000 });
  assert.equal(ebr.state, 'Louisiana');
  assert.equal(ebr.county, 'East Baton Rouge');
  assert.equal(ebr.id, '1234567');
  assert.equal(ebr.propertyId, 'la:22033:1234567');
  assert.equal(ebr.address, '123 MAIN ST');
  assert.equal(ebr.category, 'residential', 'a homestead exemption marks an owner-occupied home');
  assert.equal(ebr.totalValue, 245000);
  assert.equal(ebr.valueBasis, 'Assessor fair market value');
  const adjudicated = sources.normalizeParcel(src('22033'), { ID: 1, ASSESSMENT_NUM: '9', STATUS: 'AJ', SUM_HOMESTEAD_EXEMPTION: 7500 });
  assert.equal(adjudicated.category, 'other', 'adjudicated property is not classed as a home');
  const tangi = sources.normalizeParcel(src('22105'), { OBJECTID: 1130027, ASSESSMENT_NO: 2087804, PHYSICAL_STREET_ADDR: '1707 PALMETTO STREET', PHYSICAL_PSTLCITY: 'Hammond', SUBDIVISION: 'NONE', last_edited_date: 1751841491000 });
  assert.equal(tangi.id, '2087804');
  assert.equal(tangi.address, '1707 PALMETTO STREET, Hammond');
  assert.equal(tangi.received, '2025-07-06');
  assert.equal(tangi.propertyId, 'la:22105:2087804');
  const calcasieu = sources.normalizeParcel(src('22019'), { OBJECTID_12: 501, OBJECTID: 9, PIN: '121109-2081-1  -0023', ASSESSMENT: '00490016', PHYSICALAD: '1628 WHISPERING PINES DR', ZONE: 'A1', Zn_Descr: '(A1) AGRICULTURAL' });
  assert.equal(calcasieu.id, '121109-2081-1 -0023');
  assert.equal(calcasieu.zoning, '(A1) AGRICULTURAL');
  assert.equal(calcasieu.category, 'agricultural', 'zoning fills the color when no land use is published');
  const acadia = sources.normalizeParcel(src('22001'), { OBJECTID: 501, PARCEL_NO: '0400181200', ASSESSMENT_NO: '0400181200', ACREAGE: '12.50 AC' });
  assert.equal(acadia.acres, 12.5);
  const stBernard = sources.normalizeParcel(src('22087'), { OBJECTID: 505, ParcelNumber: '200200B00002', Address_Number: '1604      ', Street_Name: 'AYCOCK', Assessed_Value: 10808 });
  assert.equal(stBernard.address, '1604 AYCOCK');
  assert.equal(stBernard.propertyId, 'la:22087:200200B00002');
  const terrebonne = sources.normalizeParcel(src('22109'), { OBJECTID: 516, ACCT_NUM: 'R09C-47503', ACCT_NUMBER: '47503' });
  assert.equal(terrebonne.id, 'R09C-47503');
  assert.equal(terrebonne.address, '', 'no address is invented');
  assert.equal(la.laAcres('2.59 AC'), 2.59);
  assert.equal(la.laAcres('abc'), null);
  assert.equal(la.laRecordUrl('www.tangiassessor.com/assessment02087804.html'), 'https://www.tangiassessor.com/assessment02087804.html');
  assert.equal(la.laRecordUrl('http://stbernardassessor.azurewebsites.net/Details/200200B00002/0'), 'https://stbernardassessor.azurewebsites.net/Details/200200B00002/0');
  assert.equal(la.laRecordUrl('not a url'), '');
});

test('property record: live owner shown and labelled, pending owner never; values labelled as published; qualified flag kept', () => {
  const ebr = detail.normalizeParcelDetail(src('22033'), { ID: 107335, ASSESSMENT_NUM: '1234567', PHYSICAL_ADDRESS: '123 MAIN ST', OWNER: 'OWNER OF RECORD', STATUS: 'AJ', SALE_YEAR: '2019', SUM_LAND_VALUE: 20000, SUM_IMPROVEMENT_VALUE: 180000, SUM_FAIR_MARKET_VALUE: 200000, SUM_ASSESSED_VALUE: 20000, SUM_HOMESTEAD_EXEMPTION: 7500, LEGAL_DESCRIPTION: 'LOT 1 SQ 2', SUBDIVISION: 'SAMPLE SUB', LOT: '1', BLOCK: '2' });
  assert.deepEqual(json(ebr.owners), ['OWNER OF RECORD']);
  assert.equal(ebr.estimatedMarketValue, 200000);
  assert.equal(ebr.assessedTotal, 20000);
  assert.equal(ebr.valueLabels.market, 'Assessor fair market value');
  assert.equal(ebr.legalDescription, 'LOT 1 SQ 2');
  assert.equal(ebr.accountNumber, '1234567');
  assert.deepEqual(json(ebr.sales), [], 'no sale field is read from this layer (SALE_YEAR empties the service response)');
  assert.equal(ebr.louisiana.rights, 'cleared');
  assert.equal(ebr.louisiana.parish, 'East Baton Rouge');
  assert.ok(ebr.louisiana.extra.some((row) => row.label === 'Assessor status code' && /^AJ: adjudicated/.test(row.value)));
  const stBernard = detail.normalizeParcelDetail(src('22087'), { OBJECTID: 505, ParcelNumber: '200200B00002', Owner_Name: 'OWNER OF RECORD', Assessed_Value: 10808, HomesteadValue: 7500, SalesPrice: 18000, SaleDate: 1164067200000, Qualified: 1, Book: '815       ', Page: '137       ', LTCStatus: 'AC' });
  assert.deepEqual(json(stBernard.owners), ['OWNER OF RECORD'], 'unlicensed source: owner shown (owner decision 2026-11-30)');
  assert.equal(stBernard.louisiana.rights, 'unlicensed');
  const pending = detail.normalizeParcelDetail(pendingCopy('22087'), { OBJECTID: 505, ParcelNumber: '200200B00002', Owner_Name: 'SHOULD NOT APPEAR' });
  assert.deepEqual(json(pending.owners), [], 'pending source: owner never shown even if a value arrives');
  assert.equal(pending.louisiana.rights, 'preview');
  const lafayette = detail.normalizeParcelDetail(src('22055'), { OBJECTID: 8014, ASSMT_NUM: 'PAR-6015511', PROPERTY_LOCATION: '112 AZALEA ST,,121 NATHALIE ST,', LAND_USE_DESC: 'Office, ', OWNERS: 'OWNER OF RECORD', TOT_ASSESSED_VALUE: 15500, TOT_TAXABLE_VALUE: 15500 });
  assert.equal(lafayette.parcel.address, '112 AZALEA ST; 121 NATHALIE ST', 'empty separators are dropped');
  assert.equal(lafayette.parcel.landUse, 'Office');
  assert.equal(lafayette.assessedTotal, 15500);
  assert.deepEqual(json(lafayette.owners), ['OWNER OF RECORD']);
  assert.deepEqual(json(stBernard.sales), [{ date: '2006-11-21', price: 18000, reference: 'Book 815 / page 137', comparable: true, statusLabel: 'Marked qualified by the parish' }]);
  assert.equal(stBernard.homesteadValue, 7500);
  const tangi = detail.normalizeParcelDetail(src('22105'), { OBJECTID: 1, ASSESSMENT_NO: 5603706, OWNER: 'SAMPLE LLC', TOWNSHIP: 'T7S', RANGE: 'R7E', SECTION: 'S01', SCHOOL_DISTRICT: 'District D', FIRE_PROT_DISTRICT: 'Not Districted', LINK: 'www.tangiassessor.com/assessment05603706.html' });
  assert.deepEqual(json(tangi.owners), ['SAMPLE LLC']);
  assert.ok(tangi.louisiana.extra.some((row) => row.label === 'Township / range / section' && row.value === 'T7S · R7E · S01'));
  assert.ok(!tangi.louisiana.extra.some((row) => /Fire/.test(row.label)), '"Not Districted" is not shown as a district');
  assert.equal(tangi.parcel.recordUrl, 'https://www.tangiassessor.com/assessment05603706.html');
  const orleans = detail.normalizeParcelDetail(src('22071'), { OBJECTID: 109365317, PARCELID: '41066085', SITEADDRESS: '3800 N GALVEZ ST, LA, 70117', LNDVALUE: 26400, CNTASSDVAL: 149100, TOTCNTTXOD: null, RESYRBLT: null, LASTUPDATE: 1781531741000 });
  assert.equal(orleans.assessedTotal, 149100);
  assert.equal(orleans.assessedLand, 26400);
  assert.equal(orleans.yearBuilt, null);
  assert.equal(orleans.louisiana.taxesOwed, null);
  assert.equal(orleans.parcel.received, '2026-06-15');
});

test('parcel keys: Louisiana parish keys are accepted; malformed keys are not', () => {
  for (const key of ['la-22033:107335', 'la-22071:109365317', 'co:1', 'nc:42']) assert.ok(detail.PARCEL_KEY.test(key), key);
  for (const key of ['la-12345:1', 'la-22033:abc', 'la-22033:0', 'la-22033:1 OR 1=1', 'la:22033:1', 'tx:1']) assert.ok(!detail.PARCEL_KEY.test(key), key);
});

test('no live parish is refused by the record routes, in production or locally', () => {
  assert.equal(la.laWithheld('la-22033:107335', {}), null);
  assert.equal(la.laWithheld('co:5', {}), null);
  for (const source of la.LA_PARCEL_SOURCES) assert.equal(la.laWithheld(`${source.id}:1`, { VERCEL_ENV: 'production' }), null, source.parish);
});

test('coverage notes name every parish in view that is not connected, and why', () => {
  const shreveport = la.laCoverageNotes([-93.76, 32.5, -93.74, 32.52], {});
  // Downtown Shreveport sits inside Caddo's box and Bossier's (boxes are a prefilter); both are restricted.
  assert.deepEqual(json(shreveport.map((item) => [item.parish, item.coverage])), [['Bossier', 'restricted'], ['Caddo', 'restricted']]);
  assert.match(shreveport[1].note, /login token/);
  const batonRouge = la.laCoverageNotes([-91.19, 30.44, -91.17, 30.46], {});
  assert.ok(batonRouge.some((item) => item.parish === 'East Baton Rouge' && item.coverage === 'active'));
  const nola = la.laCoverageNotes([-90.08, 29.95, -90.06, 29.97], {});
  assert.ok(nola.some((item) => item.parish === 'Orleans' && item.coverage === 'active' && /without a stated reuse licence/.test(item.note)));
  assert.equal(la.laCoverageNotes([-105, 39.7, -104.9, 39.8], {}).length, 0, 'Colorado views carry no parish notes');
  assert.equal(la.laStatusNote(shreveport), 'Louisiana · Bossier Parish: restricted (login) · Caddo Parish: restricted (login).');
  assert.equal(la.laStatusNote(batonRouge.filter((item) => item.coverage === 'active')), '');
  const summary = la.laCoverageSummary({});
  assert.equal(summary.parishes, 64);
  assert.deepEqual(json(summary.counts), { active: 12, pending: 0, restricted: 11, failed: 4, unverified: 7, copy_only: 4, none: 26 });
  assert.equal(summary.activeParcels, 1134967 + 117084);
});

test('excluded sources (D4) are recognized in every state; catalog discovery is off for Louisiana only', () => {
  for (const url of ['https://gissrv1.romlc.net/arcgis/rest/services/WebMaps/LA_Assessors/MapServer/3', 'https://services6.arcgis.com/1fGAZVgZnPx4zcNH/arcgis/rest/services/East_Baton_Rouge_Parish_Parcel/FeatureServer',
    'https://services1.arcgis.com/fe3XWHMASK948q2c/ArcGIS/rest/services/StLandryParcels/FeatureServer/0', 'https://services1.arcgis.com/Brg1qbmzmFn7JtpX/arcgis/rest/services/Parish_Parcels__All_/FeatureServer/0',
    'https://tiles.arcgis.com/tiles/KzeiCaQsMoeCfoCq/arcgis/rest/services/Regrid_Nationwide_Parcel_Boundaries_v1/MapServer', 'https://app.regrid.com/us/la']) assert.ok(guard.excludedSource(url), url);
  for (const source of la.LA_PARCEL_SOURCES) assert.equal(guard.excludedSource(source.url), null, `${source.parish} reviewed layer is not excluded`);
  assert.equal(guard.excludedSource('https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/MapServer/0'), null);
  assert.equal(guard.catalogDiscoveryDisabled('Louisiana'), true);
  assert.equal(guard.catalogDiscoveryDisabled('LA'), true);
  assert.equal(guard.catalogDiscoveryDisabled('Colorado'), false);
});

test('coverage profile for Louisiana parishes follows each parish layer, never claiming unlicensed owners', () => {
  const rows = (parish) => Object.fromEntries(sections.coverageProfile('Louisiana', parish).map((row) => [row.family, row.level]));
  const ebr = rows('East Baton Rouge');
  assert.equal(ebr.owner, 'yes');
  assert.equal(ebr.value, 'yes');
  assert.equal(ebr.salePrice, 'no');
  assert.equal(ebr.legal, 'yes');
  assert.equal(rows('Tangipahoa').districts, 'yes');
  assert.equal(rows('Orleans').owner, 'yes', 'unlicensed source: owner shown (labelled)');
  assert.equal(rows('Jefferson').zoning, 'yes');
  const caddo = sections.coverageProfile('Louisiana', 'Caddo');
  assert.match(caddo.find((row) => row.family === 'countyDetail').note, /^Restricted \(login\)/);
  assert.equal(sections.sectionAllowed('overview', 'display'), true);
  assert.equal(sections.SOURCE_RIGHTS['la-parish-parcels'].display, true);
  assert.ok(sections.coverageProfile('Colorado', 'Adams').length > 5, 'Colorado profile unchanged');
});

test('county-name collisions: Colorado foreclosure links never attach to a Louisiana parish of the same name', () => {
  assert.ok(listing.distressLinks('Jefferson').length > 0, 'Jefferson County, Colorado keeps its links');
  assert.equal(listing.distressLinks('Jefferson', 'Louisiana').length, 0);
  assert.equal(listing.distressLinks('Lincoln', 'Louisiana').length, 0);
  assert.match(listing.listingSearchLinks('1707 PALMETTO STREET', 'Hammond', '70403', 'LA')[0].url, /Hammond-LA-70403/);
  assert.match(listing.listingSearchLinks('1 Main St', 'Denver', '80202')[0].url, /Denver-CO-80202/, 'Colorado default unchanged');
});

test('summary card: a previewed (pending) parish says the owner is withheld, not missing; a live one shows it', () => {
  const headline = load('app/land-intelligence/parcel-headline.ts');
  const pendingOrleans = detail.normalizeParcelDetail(pendingCopy('22071'), { OBJECTID: 1, PARCELID: '41023329', SITEADDRESS: '716 ORLEANS AVE, LA, 70116', CNTASSDVAL: 1546600 });
  assert.equal(headline.parcelHeadline(pendingOrleans).owner, 'Withheld: rights pending');
  const orleans = detail.normalizeParcelDetail(src('22071'), { OBJECTID: 1, PARCELID: '41023329', OWNERNME1: 'OWNER OF RECORD', CNTASSDVAL: 1546600 });
  assert.equal(headline.parcelHeadline(orleans).owner, 'OWNER OF RECORD');
  const ebr = detail.normalizeParcelDetail(src('22033'), { ID: 1, ASSESSMENT_NUM: '023-0087-7', OWNER: 'OWNER OF RECORD', SUM_FAIR_MARKET_VALUE: 0, SUM_ASSESSED_VALUE: 1097870 });
  const card = headline.parcelHeadline(ebr);
  assert.equal(card.owner, 'OWNER OF RECORD');
  assert.equal(card.value, 1097870);
  assert.equal(card.valueLabel, 'Assessed value (as published)', 'an exempt parcel with no market value shows the published assessed value, labelled');
});
