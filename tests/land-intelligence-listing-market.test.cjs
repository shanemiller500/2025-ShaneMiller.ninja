// County listing market (Realtor.com inventory, Zillow ZHVI/ZORI), outbound listing links and the county choropleths.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(file) {
  const abs = path.resolve(file), exports = {};
  const requireLocal = (name) => name.startsWith('node:') ? require(name) : load(name.startsWith('@/') ? name.slice(2) + '.ts' : path.resolve(path.dirname(abs), name) + '.ts');
  const { outputText } = ts.transpileModule(fs.readFileSync(abs, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  vm.runInNewContext(outputText, { exports, require: requireLocal, process: { env: {}, cwd: () => process.cwd() }, URL, URLSearchParams, Date, Map, Set, Math, Number, String, Array, Object, JSON, Promise, Error, encodeURIComponent }, { filename: abs });
  return exports;
}
const plain = (value) => JSON.parse(JSON.stringify(value));
const importer = import(path.resolve('app/land-intelligence/listing-market-import.mjs').replace(/\\/g, '/').replace(/^([A-Za-z]):/, 'file:///$1:'));

const HEADER = 'month_date_yyyymm,county_fips,county_name,median_listing_price,median_listing_price_mm,median_listing_price_yy,active_listing_count,active_listing_count_mm,active_listing_count_yy,median_days_on_market,median_days_on_market_mm,median_days_on_market_yy,new_listing_count,new_listing_count_mm,new_listing_count_yy,price_increased_count,price_increased_count_mm,price_increased_count_yy,price_increased_share,price_increased_share_mm,price_increased_share_yy,price_reduced_count,price_reduced_count_mm,price_reduced_count_yy,price_reduced_share,price_reduced_share_mm,price_reduced_share_yy,pending_listing_count,pending_listing_count_mm,pending_listing_count_yy,median_listing_price_per_square_foot,median_listing_price_per_square_foot_mm,median_listing_price_per_square_foot_yy,median_square_feet,median_square_feet_mm,median_square_feet_yy,average_listing_price,average_listing_price_mm,average_listing_price_yy,total_listing_count,total_listing_count_mm,total_listing_count_yy,pending_ratio,pending_ratio_mm,pending_ratio_yy,quality_flag';

test('Realtor.com rows: quoted county names, FIPS without a leading zero, other states skipped', async () => {
  const { csvFields, realtorRow } = await importer;
  const header = csvFields(HEADER);
  const elPaso = realtorRow(header, csvFields('202610,8041,"el paso, co",475000.0,-0.01,-0.0256,3806,-0.02,0.113,70.0,0.06,0.0687,1004,0,0,10,0,0,0.01,0,0,1708,0,0,0.2966,0,0,1036,0,0,226,0,0,2195,0,0,520000,0,0,4842,0,0,0.2722,0,0,'));
  assert.deepEqual([elPaso.fips, elPaso.name, elPaso.month, elPaso.active, elPaso.dom, elPaso.reducedShare, elPaso.pendingRatio, elPaso.pricePerSqft, elPaso.flagged], ['08041', 'El Paso', '2026-10', 3806, 70, 0.2966, 0.2722, 226, false]);
  assert.equal(realtorRow(header, csvFields('202610,40145,"wagoner, ok",309695.0')), null);
  const flagged = realtorRow(header, csvFields(`202610,08079,"mineral, co",${',1'.repeat(44).slice(1)},1`));
  assert.equal(flagged.flagged, true);
});

test('Zillow county series: state + county FIPS, last months kept, 1- and 5-year change calculated', async () => {
  const { zillowCounties, indexSummary } = await importer;
  const months = Array.from({ length: 72 }, (_, i) => { const d = new Date(Date.UTC(2020, 10 + i, 1)); return `${d.toISOString().slice(0, 7)}-28`; });
  const csv = [`RegionID,SizeRank,RegionName,RegionType,StateName,State,Metro,StateCodeFIPS,MunicipalCodeFIPS,${months.join(',')}`,
    `1,1,El Paso County,county,CO,CO,"Colorado Springs, CO",8,41,${months.map((_, i) => 400000 + i * 1000).join(',')}`,
    `2,2,Wagoner County,county,OK,OK,,40,145,${months.map(() => 1).join(',')}`].join('\n');
  const out = zillowCounties(csv, '08', 61);
  assert.deepEqual(Object.keys(out), ['08041']);
  assert.equal(out['08041'].name, 'El Paso');
  assert.equal(out['08041'].series.length, 61);
  const summary = indexSummary(out['08041'].series);
  assert.equal(summary.month, months.at(-1).slice(0, 7));
  assert.equal(summary.value, 471000);
  assert.equal(summary.oneYear, Math.round((471000 / 459000 - 1) * 1e4) / 1e4);
  assert.equal(summary.fiveYear, Math.round((471000 / 411000 - 1) * 1e4) / 1e4);
});

test('the imported Colorado file covers all 64 counties with attribution-ready source vintages', () => {
  const file = 'data/land-intelligence/market/co-listings.json.gz';
  const bundle = JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(file)).toString('utf8'));
  assert.equal(Object.keys(bundle.counties).length, 64);
  assert.ok(Object.keys(bundle.counties).every((fips) => /^08\d{3}$/.test(fips)));
  assert.match(bundle.sources.realtor.month, /^\d{4}-\d{2}$/);
  assert.ok(bundle.sources.zori.counties >= 30, 'Zillow publishes rents for about half the counties');
  const market = load('app/land-intelligence/listing-market.ts');
  const elPaso = plain(market.listingMarketFor(bundle, '08041'));
  assert.equal(elPaso.name, 'El Paso');
  assert.equal(elPaso.zhvi.series, undefined, 'the long value series stays on the server');
  assert.ok(elPaso.trend.length >= 13);
  assert.equal(market.listingMarketFor(bundle, '49035'), null);
});

test('listing links: address search, ZIP searches and verified county distress pages only', () => {
  const market = load('app/land-intelligence/listing-market.ts');
  const links = plain(market.listingSearchLinks('2 N Cascade Ave', 'Colorado Springs', '80903'));
  assert.deepEqual(links.map((link) => link.label), ['Zillow: search this address', 'Realtor.com: homes for sale in 80903', 'Redfin: homes for sale in 80903', 'HUD Home Store: HUD-owned homes for sale']);
  assert.equal(links[0].url, 'https://www.zillow.com/homes/2-N-Cascade-Ave-Colorado-Springs-CO-80903_rb/');
  assert.deepEqual(plain(market.listingSearchLinks('', '', 'bad')).map((link) => link.label), ['HUD Home Store: HUD-owned homes for sale'], 'no address and no ZIP: only the HUD search');
  assert.equal(market.distressLinks('Jefferson County').length, 2);
  assert.equal(market.distressLinks('Mesa').length, 0, 'unchecked counties get guidance, not a guessed URL');
  for (const link of [...market.distressLinks('Adams'), ...market.distressLinks('El Paso')]) assert.match(link.url, /^https:\/\//);
});

test('market reading and status line', () => {
  const market = load('app/land-intelligence/listing-market.ts');
  assert.match(market.marketTone({ dom: 120, reducedShare: 0.1 }), /^slow/);
  assert.match(market.marketTone({ dom: 40, reducedShare: 0.1 }), /^fast/);
  assert.equal(market.marketTone({ dom: 70, reducedShare: 0.2 }), 'balanced');
  assert.equal(market.listingStatus({ name: 'El Paso', realtor: { active: 3806, dom: 70 } }), 'El Paso County · 3,806 active listings · 70 days on market');
  assert.equal(market.yoy(-0.0256), '−2.6%');
});

test('county choropleths classify days on market and price-cut share', () => {
  const layers = load('app/land-intelligence/market-layers.ts');
  const dom = layers.MARKET_LAYERS['market-dom'], cuts = layers.MARKET_LAYERS['market-price-cuts'];
  assert.equal(dom.level, 'county'); assert.equal(cuts.level, 'county');
  assert.deepEqual([57, 60, 101, 157].map((value) => layers.classOf(dom, value)), [0, 1, 2, 3]);
  assert.deepEqual([0, 0.0997, 0.2966, 0.3635].map((value) => layers.classOf(cuts, value)), [0, 0, 2, 3]);
  assert.equal(layers.classOf(dom, null), -1);
  const overlays = fs.readFileSync('app/land-intelligence/layers.ts', 'utf8');
  assert.match(overlays, /id: "market-dom"/); assert.match(overlays, /id: "market-price-cuts"/);
});

test('printable report: county statistics with Realtor.com and Zillow credited only when shown', () => {
  const { parcelReportHtml } = load('app/land-intelligence/export-parcel-report.ts');
  const polygon = { type: 'Polygon', coordinates: [[[-104.8, 38.8], [-104.79, 38.8], [-104.79, 38.81], [-104.8, 38.81], [-104.8, 38.8]]] };
  const detail = { parcel: { state: 'Colorado', county: 'El Paso', address: '2 N CASCADE AVE', landUse: '', zoning: '', received: '', recordUrl: '', sourceUrl: '', propertyId: '' }, owners: [], sales: [], valueLabels: {}, legalDescription: '' };
  const listings = { fips: '08041', name: 'El Paso', realtor: { month: '2026-10', active: 3806, activeYoY: 0.113, newListings: 1004, pending: 1036, medianList: 475000, medianListYoY: -0.0256, dom: 70, domYoY: 0.0687, reducedShare: 0.2966, flagged: false }, trend: [], zhvi: { month: '2026-10', value: 440950, oneYear: -0.0168, fiveYear: 0.0263 }, zori: { month: '2026-10', value: 1737, oneYear: 0.0407, fiveYear: null }, sources: {}, builtAt: '' };
  const market = { geography: { state: { name: 'Colorado' }, zcta: '80903' }, acs: { vintage: 'ACS', tract: null, county: null, state: null, us: null }, hpi: {}, permits: null, rates: {}, fmr: { status: 'not_configured', reason: '' }, listings, sources: [] };
  const html = parcelReportHtml({ parcelKey: 'co:1', checkedAt: '', groups: [] }, polygon, { name: 'P', id: '1', locality: 'El Paso', sourceUrl: '' }, detail, null, market);
  assert.match(html, /El Paso County listing market, 2026-10/);
  assert.match(html, /Active listings 3,806 \(\+11\.3% vs a year earlier\)/);
  assert.match(html, /ZHVI \$440,950/);
  assert.match(html, /realestateandhomes-search\/80903/);
  assert.match(html, /El Paso County Treasurer: tax lien sale/);
  assert.match(html, /Realtor\.com® Economic Research, https:\/\/www\.realtor\.com\/research\/data\//);
  assert.match(html, /Zillow Research \(ZHVI, ZORI\)/);
});
