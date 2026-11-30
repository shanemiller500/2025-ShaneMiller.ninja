import { PARCEL_SOURCES } from "./parcel-sources";
import { catalogDiscoveryDisabled, excludedSource, restrictedPublisher, restrictedPublishersFor, restrictiveLicense } from "./source-rights-guard";
import { catalogQueries, isMunicipalPlaceholder, isZoningName, jurisdictionFromCensus, rankCatalog, zoningFromAttributes, type CatalogItem, type Jurisdiction, type ZoningDistrict, type ZoningLookup } from "./zoning";

const CENSUS = "https://geocoding.geo.census.gov/geocoder/geographies/coordinates";
const CATALOG = "https://www.arcgis.com/sharing/rest/search";
const SERVICE_URL = /^https?:\/\/[^\s?#]+\/(Feature|Map)Server(\/\d+)?$/i;
type Layer = { url: string; name: string };
type Hit = { district: ZoningDistrict; source: NonNullable<ZoningLookup["source"]> };

const lookupCache = new Map<string, { expires: number; lookup: ZoningLookup }>();
// Layer that last answered for a jurisdiction, so repeat clicks skip catalog discovery.
const winners = new Map<string, Layer>();
function remember<T>(map: Map<string, T>, key: string, value: T) {
  if (map.size >= 200) map.delete(map.keys().next().value!);
  map.set(key, value);
}

export async function getJson(url: string, timeout: number) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeout), cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const raw = await res.text();
  if (raw.length > 2_000_000) throw new Error("Response exceeded limit");
  const json = JSON.parse(raw);
  if (json?.error) throw new Error(json.error.message ?? "Service error");
  return json;
}

async function pointAttributes(layerUrl: string, lng: number, lat: number, outFields = "*", bufferMeters = 0): Promise<Record<string, unknown> | null> {
  const params = new URLSearchParams({ geometry: `${lng},${lat}`, geometryType: "esriGeometryPoint", inSR: "4326", spatialRel: "esriSpatialRelIntersects", outFields, returnGeometry: "false", f: "json" });
  if (bufferMeters) { params.set("distance", String(bufferMeters)); params.set("units", "esriSRUnit_Meter"); }
  const json = await getJson(`${layerUrl}/query?${params}`, 7000);
  return json.features?.[0]?.attributes ?? null;
}

async function zoningAt(layer: Layer, lng: number, lat: number, jurisdiction: Jurisdiction): Promise<Hit | null> {
  try {
    // Zoning polygons usually stop at the street, so a click on a road misses;
    // retry with a small buffer to reach the adjoining district.
    const attributes = await pointAttributes(layer.url, lng, lat) ?? await pointAttributes(layer.url, lng, lat, "*", 12);
    const district = zoningFromAttributes(attributes);
    return district && !isMunicipalPlaceholder(district, jurisdiction) ? { district, source: { name: layer.name, layerUrl: layer.url, method: "catalog" } } : null;
  } catch { return null; }
}

// El Paso County: the County's consolidated layer covers every jurisdiction in the county (with each one's source date);
// inside Colorado Springs the City's base-zone layer adds the UDC standards links. Both publishers reserve all rights,
// so these are used only when source-rights-guard.ts allows them (local development flags).
const EPC_ZONING = "https://gisservices.elpasoco.com/arcgis2/rest/services/Public/ZoningConsolidatedEPC/FeatureServer/0";
const COS_BASE_ZONE = "https://gis.coloradosprings.gov/arcgis/rest/services/GeneralUse/PlanningZoning/MapServer/11";
const COS_STANDARDS: [string, string][] = [["Allowed_Uses", "Allowed uses"], ["Dimensional_Standards", "Dimensional standards (setbacks, height, lot)"], ["Additional_Dimensional_Standards", "Additional dimensional standards"], ["ParkIng_Space_Requirements", "Parking"], ["Building_Design", "Building design"], ["Landscaping", "Landscaping"], ["Exterior_Lighting", "Exterior lighting"], ["Sign_Types_and_Criteria", "Signs"]];
const JURISDICTION_NAMES: Record<string, string> = { COS: "City of Colorado Springs", EPC: "Unincorporated El Paso County" };

export function elPasoDistrict(county: Record<string, unknown> | null, city: Record<string, unknown> | null): ZoningDistrict | null {
  const text = (value: unknown) => value == null ? "" : String(value).trim();
  const code = text(city?.LABEL) || text(county?.Zoning_Orig);
  if (!code) return null;
  const stamp = Number(county?.SourceDate);
  const standards = city ? COS_STANDARDS.map(([field, label]) => ({ label, value: text(city[field]) })).filter((item) => item.value && !/^none$/i.test(item.value)) : [];
  return {
    code, description: text(city?.DESCRIPT) || text(county?.ZoningOrig_Desc) || text(county?.ZoneCategory), futureLandUse: "",
    ...(standards.length ? { standards } : {}),
    ...(Number.isFinite(stamp) && stamp > 0 ? { sourceDate: new Date(stamp).toISOString().slice(0, 10) } : {}),
    ...(text(county?.Jurisdiction) ? { jurisdiction: JURISDICTION_NAMES[text(county?.Jurisdiction)] ?? text(county?.Jurisdiction) } : {}),
  };
}

async function elPasoZoning(lng: number, lat: number, jurisdiction: Jurisdiction): Promise<Hit | null> {
  if (!/^colorado$/i.test(jurisdiction.state) || !/^el paso( county)?$/i.test(jurisdiction.county)) return null;
  const countyAllowed = !restrictedPublisher(EPC_ZONING), cityAllowed = !restrictedPublisher(COS_BASE_ZONE);
  if (!countyAllowed && !cityAllowed) return null;
  const at = async (url: string, fields: string) => { try { return await pointAttributes(url, lng, lat, fields) ?? await pointAttributes(url, lng, lat, fields, 12); } catch { return null; } };
  const [county, city] = await Promise.all([
    countyAllowed ? at(EPC_ZONING, "Zoning_Orig,ZoningOrig_Desc,ZoneCategory,Jurisdiction,SourceDate") : null,
    cityAllowed ? at(COS_BASE_ZONE, ["LABEL", "DESCRIPT", "ORD_NO", ...COS_STANDARDS.map(([field]) => field)].join(",")) : null,
  ]);
  const district = elPasoDistrict(county, city);
  if (!district) return null;
  const name = city ? "City of Colorado Springs base zoning (with UDC standards)" : "El Paso County consolidated zoning";
  return { district, source: { name: county && city ? `${name} · El Paso County consolidated zoning` : name, layerUrl: city ? COS_BASE_ZONE : EPC_ZONING, method: "catalog" } };
}

/**
 * Louisiana's reviewed zoning layers (no catalog discovery there): East Baton Rouge zoning (data.brla.gov 2v82-p7fa,
 * Public Domain) and New Orleans zoning districts (data.nola.gov bizp-xi7c, CC0). Point-in-polygon on the city's own data.
 */
export async function louisianaZoningAt(lng: number, lat: number): Promise<Hit | null> {
  const point = `POINT (${lng.toFixed(6)} ${lat.toFixed(6)})`;
  const inside = `intersects(the_geom, '${point}')`;
  const sources = [
    { box: [-91.317, 30.312, -90.844, 30.72], domain: "data.brla.gov", id: "2v82-p7fa", where: inside, select: "zoning_type", name: "East Baton Rouge City-Parish Planning Commission zoning (Public Domain)", code: (r: Record<string, unknown>) => String(r.zoning_type ?? ""), description: () => "", link: () => "" },
    // EBR zoning polygons leave gaps (rights-of-way, some subdivisions): the Planning Commission's own address-point
    // record within 50 m carries the same zoning code.
    { box: [-91.317, 30.312, -90.844, 30.72], domain: "data.brla.gov", id: "re5c-hrw9", where: `within_circle(geo_location, ${lat.toFixed(6)}, ${lng.toFixed(6)}, 50)`, select: "zoning_type", name: "East Baton Rouge Planning Commission property information, nearest address point within 50 m (Public Domain)", code: (r: Record<string, unknown>) => String(r.zoning_type ?? ""), description: () => "", link: () => "" },
    { box: [-90.141, 29.866, -89.625, 30.199], domain: "data.nola.gov", id: "bizp-xi7c", where: inside, select: "zoneclass,zonedesc,hyperlink", name: "City of New Orleans City Planning Commission zoning districts (CC0)", code: (r: Record<string, unknown>) => String(r.zoneclass ?? ""), description: (r: Record<string, unknown>) => String(r.zonedesc ?? ""), link: (r: Record<string, unknown>) => String((r.hyperlink as { url?: string } | undefined)?.url ?? r.hyperlink ?? "") },
  ];
  for (const s of sources) {
    if (lng < s.box[0] || lng > s.box[2] || lat < s.box[1] || lat > s.box[3]) continue;
    try {
      const rows = await getJson(`https://${s.domain}/resource/${s.id}.json?${new URLSearchParams({ $where: s.where, $select: s.select, $limit: "3" })}`, 8000) as Record<string, unknown>[];
      const row = Array.isArray(rows) ? rows.find((r) => s.code(r).trim()) : undefined;
      if (!row) continue;
      const link = s.link(row).replace(/^http:\/\//i, "https://");
      return { district: { code: s.code(row).trim(), description: s.description(row).trim(), futureLandUse: "", ...(/^https:\/\//.test(link) ? { standards: [{ label: "Zoning ordinance article", value: link }] } : {}) }, source: { name: s.name, layerUrl: `https://${s.domain}/d/${s.id}`, method: "reviewed" } };
    } catch { /* try the next reviewed source */ }
  }
  return null;
}

/** Statewide parcel feeds that carry a zoning attribute answer without any discovery. */
async function parcelZoning(lng: number, lat: number): Promise<Hit | null> {
  for (const source of PARCEL_SOURCES) {
    const [west, south, east, north] = source.bounds;
    if (!/zoning/i.test(source.fields) || lng < west || lng > east || lat < south || lat > north) continue;
    try {
      const district = zoningFromAttributes(await pointAttributes(source.url, lng, lat, source.fields));
      if (district) return { district, source: { name: `${source.source} · parcel zoning attribute`, layerUrl: source.url, method: "parcel" } };
    } catch { /* fall through to catalog discovery */ }
  }
  return null;
}

/** Candidate zoning layers from the public ArcGIS Online catalog. `reached` is false when no search answered. */
async function catalogLayers(jurisdiction: Jurisdiction): Promise<{ layers: Layer[]; reached: boolean }> {
  const searches = await Promise.all(catalogQueries(jurisdiction).map(async (q) => {
    try {
      const json = await getJson(`${CATALOG}?${new URLSearchParams({ f: "json", q, num: "15", sortField: "numViews", sortOrder: "desc" })}`, 8000);
      return (json.results ?? []).map((item: Record<string, unknown>): CatalogItem => ({ title: String(item.title ?? ""), url: String(item.url ?? "").trim().replace(/\/+$/, ""), owner: String(item.owner ?? ""), numViews: Number(item.numViews) || 0, licenseInfo: String(item.licenseInfo ?? "") }));
    } catch { return null; }
  }));
  const seen = new Set<string>();
  const items: CatalogItem[] = [];
  // Searches are ordered city before county; keep that priority and rank within each.
  // Publishers that reserve all rights in their data are never queried (source-rights-guard.ts).
  for (const list of searches) for (const item of rankCatalog((list ?? []).filter((entry: CatalogItem) => SERVICE_URL.test(entry.url) && !restrictedPublisher(entry.url) && !excludedSource(entry.url) && !restrictiveLicense(entry.licenseInfo ?? "")), jurisdiction)) {
    if (!seen.has(item.url)) { seen.add(item.url); items.push(item); }
  }
  const expanded = await Promise.all(items.slice(0, 8).map(async (item): Promise<Layer[]> => {
    if (/\/\d+$/.test(item.url)) return [{ url: item.url, name: item.title }];
    try {
      const meta = await getJson(`${item.url}?f=json`, 6000);
      return (meta.layers ?? [])
        .filter((layer: { id?: unknown; name?: unknown; geometryType?: unknown }) => Number.isInteger(layer.id) && isZoningName(String(layer.name ?? "")) && (!layer.geometryType || /polygon/i.test(String(layer.geometryType))))
        .slice(0, 3).map((layer: { id: number; name: string }) => ({ url: `${item.url}/${layer.id}`, name: `${item.title} · ${layer.name}` }));
    } catch { return []; }
  }));
  return { layers: expanded.flat().slice(0, 12), reached: searches.some(Boolean) };
}

/** State, county and incorporated place at a point from the Census geocoder; null outside the U.S., undefined when it doesn't answer. */
export async function jurisdictionAt(lng: number, lat: number): Promise<Jurisdiction | null | undefined> {
  const url = `${CENSUS}?${new URLSearchParams({ x: lng.toFixed(6), y: lat.toFixed(6), benchmark: "Public_AR_Current", vintage: "Current_Current", format: "json" })}`;
  return getJson(url, 12000).then(jurisdictionFromCensus, () => undefined);
}

export const validPoint =(lng: unknown, lat: unknown): lng is number =>
  typeof lng === "number" && typeof lat === "number" && Number.isFinite(lng) && Number.isFinite(lat) && lng >= -180 && lng <= -64 && lat >= 17 && lat <= 72;

/** Jurisdiction and zoning district at a U.S. point. Callers validate the coordinates. */
export async function lookupZoning(lng: number, lat: number): Promise<ZoningLookup> {
  const key = `${lng.toFixed(5)},${lat.toFixed(5)}`;
  const cached = lookupCache.get(key);
  if (cached && cached.expires > Date.now()) return cached.lookup;

  const [census, parcelZone] = await Promise.all([jurisdictionAt(lng, lat), parcelZoning(lng, lat)]);
  const jurisdiction = census ?? null;
  const parcelHit = parcelZone && !(jurisdiction && isMunicipalPlaceholder(parcelZone.district, jurisdiction)) ? parcelZone : null;
  const base = { checkedAt: new Date().toISOString(), jurisdiction };
  const authority = jurisdiction?.authority ?? "the local planning department";
  const found = (hit: Hit): ZoningLookup => ({ ...base, status: "found", ...hit, note: `Zoning district returned by ${hit.source.method === "parcel" ? "the parcel record" : "a published zoning layer"} at this point. Confirm with ${authority} before relying on it; published layers can lag recent rezonings.` });

  let lookup: ZoningLookup;
  if (parcelHit) lookup = found(parcelHit);
  else if (census === null) lookup = { ...base, status: "outside", district: null, source: null, note: "No U.S. state and county were found at this point." };
  else if (!jurisdiction) lookup = { ...base, status: "unavailable", district: null, source: null, note: "The Census jurisdiction lookup did not respond, so the zoning search could not start." };
  else {
    const jurisdictionKey = `${jurisdiction.state}|${jurisdiction.county}|${jurisdiction.city}`.toLowerCase();
    const cachedWinner = winners.get(jurisdictionKey);
    const winner = cachedWinner && !restrictedPublisher(cachedWinner.url) ? cachedWinner : undefined;
    let hit = await elPasoZoning(lng, lat, jurisdiction) ?? (winner ? await zoningAt(winner, lng, lat, jurisdiction) : null);
    let reached = true;
    // Louisiana: no catalog discovery (copies dominate the results there); reviewed parish zoning arrives with the registry.
    const noDiscovery = catalogDiscoveryDisabled(jurisdiction.state);
    if (!hit && noDiscovery) hit = await louisianaZoningAt(lng, lat);
    if (!hit && noDiscovery) {
      lookup = { ...base, status: "none", district: null, source: null, note: `No reviewed zoning source is connected for this Louisiana parish yet; automatic catalog search is off in Louisiana because its results there are mostly unofficial copies. Check ${authority}'s official zoning map or planning department.` };
      remember(lookupCache, key, { expires: Date.now() + 30 * 60 * 1000, lookup });
      return lookup;
    }
    if (!hit) {
      const catalog = await catalogLayers(jurisdiction);
      reached = catalog.reached;
      const layers = catalog.layers.filter((layer) => layer.url !== winner?.url);
      const hits = await Promise.all(layers.map((layer) => zoningAt(layer, lng, lat, jurisdiction)));
      const index = hits.findIndex(Boolean);
      if (index >= 0) { hit = hits[index]; remember(winners, jurisdictionKey, layers[index]); }
    }
    const withheld = hit ? [] : restrictedPublishersFor(jurisdiction.state, jurisdiction.county);
    lookup = hit ? found(hit)
      : withheld.length ? { ...base, status: "withheld", district: null, source: null, officialLinks: withheld.flatMap((publisher) => publisher.officialLinks),
        note: `${withheld.map((publisher) => publisher.label).join(" and ")} publish zoning for this area, but their terms do not allow it to be republished here without written permission (requested; not yet granted). Check the official zoning map from ${authority}.` }
      : reached ? { ...base, status: "none", district: null, source: null, note: `No published zoning layer answered at this point. Check ${authority}'s official zoning map or planning department.` }
      : { ...base, status: "unavailable", district: null, source: null, note: "The ArcGIS Online catalog did not respond, so no zoning layer could be checked." };
  }
  if (lookup.status !== "unavailable") remember(lookupCache, key, { expires: Date.now() + 30 * 60 * 1000, lookup });
  return lookup;
}
