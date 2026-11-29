// Address search: parsing typed Colorado addresses, matching them to the state's address points, and the search
// route's ordering (state points first when confirmed, no cross-state jumps, Census before a bare street).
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
  vm.runInNewContext(outputText, { exports, require: requireLocal, fetch: fetchMock, process: { env: {}, cwd: () => process.cwd() }, URL, URLSearchParams, AbortSignal, Date, Map, Set, Math, Number, String, Array, Object, JSON, Promise, Error, Buffer, RegExp }, { filename: abs });
  return exports;
}
const plain = (value) => JSON.parse(JSON.stringify(value));
const reply = (body) => ({ ok: true, text: async () => JSON.stringify(body), json: async () => body });
const search = load('app/land-intelligence/colorado-address-search.ts');

test('parseAddress splits number, direction, street, type, city, ZIP and state, with or without commas', () => {
  assert.deepEqual(plain(search.parseAddress('2 N Cascade Ave Colorado Springs')), { number: '2', preDir: 'N', street: 'CASCADE', postType: 'AVE', city: 'COLORADO SPRINGS', zip: '', state: '' });
  assert.deepEqual(plain(search.parseAddress('30 S. Nevada Avenue, Colorado Springs, CO 80903')), { number: '30', preDir: 'S', street: 'NEVADA', postType: 'AVE', city: 'COLORADO SPRINGS', zip: '80903', state: 'Colorado' });
  assert.deepEqual(plain(search.parseAddress('1150 O St Greeley CO')), { number: '1150', preDir: '', street: 'O', postType: 'ST', city: 'GREELEY', zip: '', state: 'Colorado' });
  assert.deepEqual(plain(search.parseAddress('100 Jefferson County Pkwy, Golden')), { number: '100', preDir: '', street: 'JEFFERSON COUNTY', postType: 'PKWY', city: 'GOLDEN', zip: '', state: '' });
  assert.equal(search.parseAddress('1777 Broadway').street, 'BROADWAY');
  assert.equal(search.parseAddress('12 Maple Ct').postType, 'CT', '"Ct" is a street type, not Connecticut');
  assert.equal(search.parseAddress('Broadway, Boulder'), null, 'no house number');
});

test('queryState only reads a state from the place part, never from a street name or type', () => {
  assert.equal(search.queryState('501 N Main St, Pueblo, CO'), 'Colorado');
  assert.equal(search.queryState('100 Main St, Springfield, IL'), 'Illinois');
  assert.equal(search.queryState('3880 Broadway St Boulder CO 80304'), 'Colorado');
  assert.equal(search.queryState('1600 Pennsylvania Ave NW, Washington, DC'), 'District of Columbia');
  assert.equal(search.queryState('100 Washington St, Denver'), '');
  assert.equal(search.queryState('12 Maple Ct'), '');
  assert.equal(search.queryState('1 Main St Denver Colorado'), 'Colorado');
});

test('rankAddressRows prefers the named city and direction, drops a mismatched street type, and labels read naturally', () => {
  const parsed = search.parseAddress('6 Pikes Peak Ave, Colorado Springs');
  const rows = search.rankAddressRows(parsed, [
    { AddrFull: 'MM6 PIKES PEAK HWY', StreetName: 'PIKES PEAK', PostType: 'HIGHWAY', PlaceName: 'COLORADO SPRINGS', Latitude: 38.9, Longitude: -105 },
    { AddrFull: '6 E PIKES PEAK AVE', PreDir: 'E', StreetName: 'PIKES PEAK', PostType: 'AVE', PlaceName: 'COLORADO SPRINGS', Latitude: 38.83, Longitude: -104.82 },
  ]);
  assert.deepEqual(rows.map((row) => row.AddrFull), ['6 E PIKES PEAK AVE']);
  const cascade = search.rankAddressRows(search.parseAddress('2 N Cascade Ave, Colorado Springs'), [
    { AddrFull: '2 S CASCADE AVE', PreDir: 'S', PostType: 'AVE', PlaceName: 'COLORADO SPRINGS', Latitude: 1, Longitude: 1 },
    { AddrFull: '2 N CASCADE AVE', PreDir: 'N', PostType: 'AVE', PlaceName: 'COLORADO SPRINGS', Latitude: 1, Longitude: 2 },
    { AddrFull: '2 N CASCADE AVE', PreDir: 'N', PostType: 'AVE', PlaceName: 'MONUMENT', Latitude: 3, Longitude: 3 },
  ]);
  assert.deepEqual(cascade.map((row) => `${row.AddrFull} ${row.PlaceName}`), ['2 N CASCADE AVE COLORADO SPRINGS', '2 S CASCADE AVE COLORADO SPRINGS', '2 N CASCADE AVE MONUMENT']);
  assert.deepEqual(plain(search.addressMatch({ AddrFull: '1437 N BANNOCK ST', PlaceName: 'DENVER', County: 'Denver', Zipcode: '80202', Latitude: 39.74, Longitude: -104.99 })), { label: '1437 N Bannock St, Denver', detail: 'Denver · Denver County · Colorado · 80202 · State address point', provider: 'Colorado Public Addresses (OIT)', precisionType: 'address', center: [-104.99, 39.74] });
  assert.equal(search.titleCase('4210 W 1ST AVE'), '4210 W 1st Ave');
});

test('coloradoAddressMatches queries by number and street, confirms only a matching city, and skips other states', async () => {
  const calls = [];
  const fetcher = async (url, init) => { calls.push(String(init.body)); return reply({ features: [{ attributes: { AddrFull: '501 MAIN ST', StreetName: 'MAIN', PostType: 'ST', PlaceName: 'UNINCORPORATED', County: 'Boulder', Latitude: 40.1, Longitude: -105.2 } }] }); };
  const pueblo = await search.coloradoAddressMatches('501 N Main St, Pueblo, CO', undefined, fetcher);
  assert.equal(pueblo.confirmed, false, 'a Boulder County "501 Main St" does not confirm a Pueblo query');
  assert.match(decodeURIComponent(calls[0].replace(/\+/g, ' ')), /AddrNum='501' AND \(StreetName='MAIN' OR StreetName LIKE 'MAIN %'\)/);
  const boulder = await search.coloradoAddressMatches('501 Main St, Unincorporated', { lat: 40, lon: -105 }, fetcher);
  assert.equal(boulder.confirmed, true);
  assert.deepEqual(plain(await search.coloradoAddressMatches('100 Main St, Springfield, IL', undefined, fetcher)), { matches: [], confirmed: false });
  assert.deepEqual(plain(await search.coloradoAddressMatches('100 Main St', { lat: 40.7, lon: -74 }, fetcher)), { matches: [], confirmed: false }, 'no place named and the map is outside Colorado');
  assert.equal(calls.length, 2);
  const quote = [];
  await search.coloradoAddressMatches("12 O'Brien St, Denver, CO", undefined, async (url, init) => { quote.push(String(init.body)); return reply({ features: [] }); });
  assert.match(decodeURIComponent(quote[0].replace(/\+/g, ' ')), /StreetName='O''BRIEN'/, 'quotes are escaped');
});

test('search route: confirmed state points first, Census before a bare street, no jump to another state', async () => {
  const photon = (features) => reply({ features });
  const house = (housenumber, street, city, state, lng, lat) => ({ geometry: { type: 'Point', coordinates: [lng, lat] }, properties: { housenumber, street, city, state, county: 'Some County', country: 'United States', type: 'house' } });
  const mk = (handlers) => load('app/api/land-intelligence/search/route.ts', async (url, init) => {
    const u = String(url);
    if (u.includes('photon')) return handlers.photon(u);
    if (u.includes('Colorado_Public_Addresses')) return handlers.state(String(init?.body ?? ''));
    if (u.includes('geocoding.geo.census.gov')) return handlers.census(u);
    throw new Error(`unexpected ${u}`);
  });
  const req = (q) => ({ nextUrl: new URL(`http://x/api?q=${encodeURIComponent(q)}`) });
  // Greeley: OSM has only the street, the state file has the house.
  let route = mk({ photon: () => photon([{ geometry: { type: 'Point', coordinates: [-104.7, 40.4] }, properties: { name: 'O Street', street: 'O Street', city: 'Greeley', state: 'Colorado', country: 'United States', type: 'street' } }]), state: () => reply({ features: [{ attributes: { AddrFull: '1150 O ST', PostType: 'ST', PlaceName: 'GREELEY', County: 'Weld', Zipcode: '80631', Latitude: 40.4511, Longitude: -104.6978 } }] }), census: () => reply({ result: { addressMatches: [] } }) });
  let res = await route.GET(req('1150 O St, Greeley, CO'));
  assert.equal(res.body.results[0].label, '1150 O St, Greeley');
  assert.equal(res.body.results[0].provider, 'Colorado Public Addresses (OIT)');
  // Pueblo: OSM's only house is in Wyoming, the state file's only "501 Main" is in Boulder County → Census wins.
  route = mk({ photon: () => photon([house('501', 'North Main Street', 'Thayne', 'Wyoming', -111, 42.9)]), state: () => reply({ features: [{ attributes: { AddrFull: '501 MAIN ST', PostType: 'ST', PlaceName: 'UNINCORPORATED', County: 'Boulder', Latitude: 40.1, Longitude: -105.2 } }] }), census: () => reply({ result: { addressMatches: [{ matchedAddress: '501 N MAIN ST, PUEBLO, CO, 81003', coordinates: { x: -104.6, y: 38.27 }, addressComponents: { city: 'PUEBLO', state: 'CO', zip: '81003' } }] } }) });
  res = await route.GET(req('501 N Main St, Pueblo, CO'));
  assert.equal(res.body.results[0].provider, 'U.S. Census Geocoder');
  assert.ok(!res.body.results.some((result) => /Wyoming/.test(result.detail)), 'never another state');
  assert.match(res.body.results[0].detail, /position estimated along the street/);
  // OSM house on a different street with the same number is not a house match ("3880 Broadway" ≠ "3880 19th Street").
  route = mk({ photon: () => photon([house('3880', '19th Street', 'Boulder', 'Colorado', -105.27, 40.05)]), state: () => reply({ features: [] }), census: () => reply({ result: { addressMatches: [] } }) });
  res = await route.GET(req('3880 Broadway, Boulder, CO'));
  assert.ok(!res.body.results.some((result) => result.label === '3880 19th Street'));
  // Neighborhoods are never reported as counties.
  route = mk({ photon: () => photon([{ geometry: { type: 'Point', coordinates: [-104.98, 39.74] }, properties: { housenumber: '200', street: 'East Colfax Avenue', city: 'Denver', district: 'Capitol Hill', state: 'Colorado', country: 'United States', type: 'house' } }]), state: () => reply({ features: [] }), census: () => reply({ result: { addressMatches: [] } }) });
  res = await route.GET(req('200 E Colfax Ave, Denver, CO'));
  assert.ok(!/Capitol Hill County/.test(res.body.results[0].detail));
});

test('nearestAddress: an unaddressed parcel gets the closest point with distance and direction, for orientation only', () => {
  const live = load('app/land-intelligence/colorado-live.ts');
  const square = { type: 'Polygon', coordinates: [[[-104.858, 40.0095], [-104.85, 40.0095], [-104.85, 40.0149], [-104.858, 40.0149], [-104.858, 40.0095]]] };
  const near = plain(live.nearestAddress([
    { AddrFull: '982 WCR 21', PlaceName: 'BRIGHTON', Zipcode: '80603', Latitude: 40.0142, Longitude: -104.8642 },
    { AddrFull: '10990 WCR 4 1/2', PlaceName: 'BRIGHTON', Zipcode: '80603', Latitude: 40.0185, Longitude: -104.8497 },
    { AddrFull: '', Latitude: 40.012, Longitude: -104.851 },
  ], square));
  assert.equal(near.address, '10990 WCR 4 1/2, BRIGHTON 80603');
  assert.equal(near.direction, 'northeast');
  assert.ok(near.meters > 350 && near.meters < 420, `${near.meters} m`);
  assert.equal(live.nearestAddress([], square), undefined);
});
