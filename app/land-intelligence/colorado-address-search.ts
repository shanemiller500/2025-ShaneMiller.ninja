// Address search against Colorado's statewide address points (OIT Colorado Public Addresses, the same service the
// parcel detail uses). Each point sits on the building or parcel, so the pin lands inside the right parcel, unlike a
// street-interpolated geocode. Server-only (called from api/land-intelligence/search).
import { CO_ADDRESSES } from "./colorado-live";

export type ParsedAddress = { number: string; preDir: string; street: string; postType: string; city: string; zip: string; state: string };
export type AddressMatch = { label: string; detail: string; provider: string; precisionType: "address"; center: [number, number] };

const DIRECTIONS: Record<string, string> = { N: "N", S: "S", E: "E", W: "W", NE: "NE", NW: "NW", SE: "SE", SW: "SW", NORTH: "N", SOUTH: "S", EAST: "E", WEST: "W", NORTHEAST: "NE", NORTHWEST: "NW", SOUTHEAST: "SE", SOUTHWEST: "SW" };
const STREET_TYPES: Record<string, string> = {
  ST: "ST", STREET: "ST", AVE: "AVE", AV: "AVE", AVENUE: "AVE", RD: "RD", ROAD: "RD", DR: "DR", DRIVE: "DR", BLVD: "BLVD", BOULEVARD: "BLVD",
  LN: "LN", LANE: "LN", CT: "CT", COURT: "CT", CIR: "CIR", CIRCLE: "CIR", PL: "PL", PLACE: "PL", PKWY: "PKWY", PARKWAY: "PKWY", HWY: "HWY", HIGHWAY: "HWY",
  TRL: "TRL", TRAIL: "TRL", WAY: "WAY", TER: "TER", TERRACE: "TER", LOOP: "LOOP", PT: "PT", POINT: "PT", SQ: "SQ", SQUARE: "SQ", HTS: "HTS", HEIGHTS: "HTS", PATH: "PATH", RUN: "RUN", XING: "XING", CROSSING: "XING", GRV: "GRV", GROVE: "GRV", VW: "VW", VIEW: "VW",
};
const STATES: Record<string, string> = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming", DC: "District of Columbia" };
const STATE_NAMES = new Map(Object.values(STATES).map((name) => [name.toUpperCase(), name]));
/** Colorado's extent with a small margin, for map-center biasing. */
export const inColorado = (lng: number, lat: number) => lng >= -109.1 && lng <= -102.0 && lat >= 36.95 && lat <= 41.05;

/**
 * The state a query names, or "". Only a state after a comma (or before a ZIP), or a spelled-out name, counts, so a
 * street type like "CT" or "DE" in "12 Maple Ct" is never read as a state.
 */
export function queryState(q: string) {
  const upper = q.toUpperCase().replace(/[.]/g, "").replace(/\s+/g, " ").trim();
  const parts = upper.split(",").map((part) => part.trim());
  // With commas: a later part may hold "CO", "CO 80903" or "Colorado". The last part wins, so the city in
  // "..., Washington, DC" is not read as the state.
  for (const part of parts.slice(1).reverse()) {
    const words = part.replace(/\b\d{5}(-\d{4})?\b/g, "").trim();
    if (STATES[words]) return STATES[words];
    if (STATE_NAMES.has(words)) return STATE_NAMES.get(words)!;
    const last = words.split(" ").pop() ?? "";
    if (parts.length > 2 && STATES[last]) return STATES[last];
  }
  // Without commas: "... CO 80903" or a spelled-out state name at the very end.
  const zipState = upper.match(/ ([A-Z]{2}) \d{5}(?:-\d{4})?$/)?.[1];
  if (zipState && STATES[zipState]) return STATES[zipState];
  const bare = upper.replace(/ \d{5}(-\d{4})?$/, "");
  for (const [name, label] of Array.from(STATE_NAMES)) if (bare.endsWith(` ${name}`) && bare.split(" ").length > 3) return label;
  return "";
}

/** Splits "2 N Cascade Ave, Colorado Springs, CO 80903" into number, direction, street, type, city, ZIP and state. */
export function parseAddress(q: string): ParsedAddress | null {
  const upper = q.toUpperCase().replace(/[.#]/g, " ").replace(/\s+/g, " ").trim();
  const head = upper.match(/^(\d+[A-Z]?)\s+(.+)$/);
  if (!head) return null;
  const number = head[1].replace(/[A-Z]$/, "");
  const [streetPart, ...rest] = head[2].split(",").map((part) => part.trim()).filter(Boolean);
  let tokens = streetPart.split(" ");
  let city = "", zip = "", state = queryState(q);
  // Trailing ZIP and state, then (without commas) the city after the last street type.
  const restTokens = rest.join(" ").split(" ").filter(Boolean);
  const pullTail = (list: string[]) => {
    while (list.length) {
      const last = list[list.length - 1];
      if (/^\d{5}(-\d{4})?$/.test(last)) { zip = last.slice(0, 5); list.pop(); }
      else if (STATES[last] && (rest.length || list.length > 3)) { state ||= STATES[last]; list.pop(); }
      else if (last === "COLORADO" || last === "USA" || last === "US") { if (last === "COLORADO") state ||= "Colorado"; list.pop(); }
      else break;
    }
  };
  if (rest.length) { pullTail(restTokens); city = restTokens.join(" "); }
  else {
    pullTail(tokens);
    let typeAt = -1;
    for (let index = tokens.length - 1; index > 0; index--) if (STREET_TYPES[tokens[index]]) { typeAt = index; break; }
    if (typeAt > 0 && typeAt < tokens.length - 1) {
      const after = tokens.slice(typeAt + 1);
      const postDir = DIRECTIONS[after[0]] && after.length === 1;
      if (!postDir) { city = after.join(" "); tokens = tokens.slice(0, typeAt + 1); }
    }
  }
  let preDir = "";
  if (tokens.length > 1 && DIRECTIONS[tokens[0]]) { preDir = DIRECTIONS[tokens[0]]; tokens = tokens.slice(1); }
  let postType = "";
  if (tokens.length > 1 && STREET_TYPES[tokens[tokens.length - 1]]) { postType = STREET_TYPES[tokens[tokens.length - 1]]; tokens = tokens.slice(0, -1); }
  else if (tokens.length > 2 && DIRECTIONS[tokens[tokens.length - 1]] && STREET_TYPES[tokens[tokens.length - 2]]) { postType = STREET_TYPES[tokens[tokens.length - 2]]; tokens = tokens.slice(0, -2); }
  const street = tokens.join(" ").replace(/^(\d+)(ST|ND|RD|TH)$/, "$1$2");
  return street ? { number, preDir, street, postType, city, zip, state } : null;
}

type Row = { AddrFull?: string; PreDir?: string | null; StreetName?: string; PostType?: string | null; PlaceName?: string | null; Zipcode?: string | null; County?: string | null; Unit?: string | null; Latitude?: number; Longitude?: number };
const sql = (text: string) => text.replace(/'/g, "''");

/** Ranks address points for a parsed query: city, ZIP and direction matter most; the map center breaks ties. */
export function rankAddressRows(parsed: ParsedAddress, rows: Row[], bias?: { lat: number; lon: number }) {
  const score = (row: Row) => {
    let value = 0;
    if (parsed.city) value += (row.PlaceName ?? "").toUpperCase() === parsed.city ? 6 : -2;
    if (parsed.zip) value += row.Zipcode === parsed.zip ? 6 : -2;
    if (parsed.preDir) value += (row.PreDir ?? "").toUpperCase() === parsed.preDir ? 3 : row.PreDir ? -4 : 0;
    if (parsed.postType) value += STREET_TYPES[(row.PostType ?? "").toUpperCase()] === parsed.postType ? 2 : row.PostType ? -2 : 0;
    if (row.Unit) value -= 1;
    if (bias && row.Latitude != null && row.Longitude != null) value -= Math.min(3, Math.hypot(row.Latitude - bias.lat, row.Longitude - bias.lon));
    return value;
  };
  const seen = new Set<string>();
  // A typed street type must match ("6 Pikes Peak Ave" is not mile marker "MM6 Pikes Peak Hwy").
  const typed = (row: Row) => !parsed.postType || !row.PostType || STREET_TYPES[row.PostType.toUpperCase()] === parsed.postType;
  return rows.filter((row) => row.Latitude != null && row.Longitude != null && typed(row))
    .map((row) => ({ row, score: score(row) })).sort((a, b) => b.score - a.score)
    .filter(({ row }) => { const key = `${row.AddrFull}|${row.PlaceName}`; if (seen.has(key)) return false; seen.add(key); return true; })
    .map(({ row }) => row);
}

export function addressMatch(row: Row): AddressMatch {
  const place = row.PlaceName ? titleCase(row.PlaceName) : "";
  return {
    label: [titleCase(row.AddrFull ?? ""), place].filter(Boolean).join(", "),
    detail: [place, row.County ? `${row.County} County` : "", "Colorado", row.Zipcode, "State address point"].filter(Boolean).join(" · "),
    provider: "Colorado Public Addresses (OIT)", precisionType: "address", center: [row.Longitude!, row.Latitude!],
  };
}
/** "2 N CASCADE AVE" → "2 N Cascade Ave"; compass directions stay upper case, ordinals stay lower ("1st"). */
export const titleCase = (text: string) => text.split(" ").map((word) => DIRECTIONS[word.toUpperCase()] === word.toUpperCase() ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(" ");

/**
 * Up to six Colorado address points for a house-number query, best first. `confirmed` is false when the query named a
 * city or ZIP that none of the points carry: the caller then ranks them below other geocoders (the address may simply
 * be missing from the state file, so the same number on a same-named street elsewhere must not win).
 */
export async function coloradoAddressMatches(q: string, bias?: { lat: number; lon: number }, fetcher: typeof fetch = fetch): Promise<{ matches: AddressMatch[]; confirmed: boolean }> {
  const none = { matches: [] as AddressMatch[], confirmed: false };
  const parsed = parseAddress(q);
  if (!parsed || (parsed.state && parsed.state !== "Colorado")) return none;
  if (!parsed.state && !(bias && inColorado(bias.lon, bias.lat)) && !parsed.city && !parsed.zip) return none;
  const where = `AddrNum='${sql(parsed.number)}' AND (StreetName='${sql(parsed.street)}' OR StreetName LIKE '${sql(parsed.street)} %')`;
  const body = new URLSearchParams({ where, outFields: "AddrFull,PreDir,StreetName,PostType,PlaceName,Zipcode,County,Unit,Latitude,Longitude", returnGeometry: "false", resultRecordCount: "60", f: "json" });
  const response = await fetcher(`${CO_ADDRESSES}/query`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, signal: AbortSignal.timeout(7000), cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const json = await response.json() as { features?: { attributes: Row }[]; error?: unknown };
  if (json.error || !Array.isArray(json.features)) throw new Error("Unexpected address response");
  const rows = rankAddressRows(parsed, json.features.map((feature) => feature.attributes), bias);
  // A named city or ZIP that matches nothing is still offered when the query is clearly in Colorado (a postal city can
  // differ from the place name), but unconfirmed; otherwise "100 Main St, Springfield" must not jump to Colorado.
  const placeMatch = rows.some((row) => (parsed.city && (row.PlaceName ?? "").toUpperCase() === parsed.city) || (parsed.zip && row.Zipcode === parsed.zip));
  const named = !!(parsed.city || parsed.zip);
  if (named && !placeMatch && parsed.state !== "Colorado" && !(bias && inColorado(bias.lon, bias.lat))) return none;
  return { matches: rows.slice(0, 6).map(addressMatch), confirmed: !named || placeMatch };
}
