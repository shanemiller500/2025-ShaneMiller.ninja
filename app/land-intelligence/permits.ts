// Building and demolition permits from open local records, queried live by map view or near a parcel: Douglas County
// (unincorporated; CC BY 4.0), City and County of Denver residential and commercial construction (CC BY 3.0) and
// Boulder County (unincorporated; Creative Commons per the county's catalog). Trade permits (roof, electrical,
// mechanical, plumbing) are left out. Owner and contractor names are never requested.
// Not connected: Adams County's permit layer states no licence (audit 2026-11-29); cities with their own building
// departments (Castle Rock, Parker, Lone Tree, Boulder city, Longmont, ...) publish separately.

export type PermitKind = "new-home" | "new-commercial" | "addition" | "demolition" | "other";
export const PERMIT_KINDS: { id: PermitKind; label: string; color: string }[] = [
  { id: "new-home", label: "New home", color: "#2a78d6" }, { id: "new-commercial", label: "New commercial or multifamily", color: "#7c3aed" },
  { id: "addition", label: "Addition or alteration", color: "#14b8a6" }, { id: "demolition", label: "Demolition", color: "#e34948" }, { id: "other", label: "Other building permit", color: "#94a3b8" },
];
export type Permit = { id: string; source: PermitSourceId; jurisdiction: string; date: string; kind: PermitKind; label: string; description: string; valuation: number | null; units: number | null; address: string; point: [number, number] };
export type PermitSourceId = "douglas" | "denver-res" | "denver-com" | "boulder";

type Source = { id: PermitSourceId; jurisdiction: string; url: string; bbox: [number, number, number, number]; dateField: string; where: string; fields: string; row: (a: Record<string, unknown>) => Omit<Permit, "source" | "jurisdiction" | "point"> | null; licence: string };

const text = (value: unknown) => value == null ? "" : String(value).trim();
const iso = (value: unknown) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? new Date(n).toISOString().slice(0, 10) : ""; };
const amount = (value: unknown) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? n : null; };
const title = (value: string) => value.toLowerCase().replace(/(^|[\s/-])\w/g, (c) => c.toUpperCase());

/** Denver CLASS ("NEW BUILDING", "1 - NEW BUILDING", "ALTERATION/TENANT FINISH", "WRECK") to a kind. */
export function denverKind(cls: string, commercial: boolean): PermitKind | null {
  const c = cls.toUpperCase().replace(/^\d+\s*-\s*/, "");
  if (/SPECIAL EVENT|CHANGE OF CONTRACTOR/.test(c)) return null;
  if (c === "NEW BUILDING") return commercial ? "new-commercial" : "new-home";
  if (/WRECK/.test(c)) return "demolition";
  if (/ALTERATION|ADDITION|REPAIR/.test(c)) return "addition";
  return "other";
}
/** Douglas: job type Building or Demolition; scope New/Alteration/Addition; category Residential, Commercial, Multi-Family, Accessory Use. */
export function douglasKind(job: string, scope: string, category: string): PermitKind | null {
  if (job === "Demolition") return "demolition";
  if (job !== "Building") return null;
  if (scope === "New") return category === "Residential" ? "new-home" : category === "Commercial" || category === "Multi-Family" ? "new-commercial" : "other";
  return scope === "Alteration" || scope === "Addition" ? "addition" : "other";
}
/** Boulder County Accela: module Building; type Residential/Commercial/Accessory Building; subtype New/Remodel/Addition/Demolition. */
export function boulderKind(type: string, subtype: string): PermitKind | null {
  if (!["Residential", "Commercial", "Accessory Building"].includes(type)) return null;
  if (subtype === "Demolition") return "demolition";
  if (subtype === "New" || subtype === "Manufactured") return type === "Residential" ? "new-home" : type === "Commercial" ? "new-commercial" : "other";
  if (/Remodel|Addition|Window/.test(subtype)) return "addition";
  return "other";
}

const DENVER = "https://services1.arcgis.com/zdB7qR0BtYrg0Xpl/arcgis/rest/services";
const denverRow = (commercial: boolean) => (a: Record<string, unknown>) => {
  const kind = denverKind(text(a.CLASS), commercial);
  if (!kind) return null;
  return { id: text(a.PERMIT_NUM), date: iso(a.DATE_ISSUED), kind, label: title(text(a.CLASS).replace(/^\d+\s*-\s*/, "")), description: "", valuation: amount(a.VALUATION), units: amount(a.UNITS), address: text(a.ADDRESS) };
};
const DENVER_BBOX: [number, number, number, number] = [-105.11, 39.61, -104.6, 39.92];

export const PERMIT_SOURCES: Source[] = [
  {
    id: "douglas", jurisdiction: "Douglas County (unincorporated)", url: "https://services.arcgis.com/seTexOicoRXDvRsJ/arcgis/rest/services/OpenData/FeatureServer/0", bbox: [-105.22, 39.12, -104.66, 39.57],
    dateField: "ISSUED_DATE", where: "PERMIT_JOB_TYPE IN ('Building','Demolition')", fields: "PERMIT_NUMBER,PERMIT_JOB_TYPE,SCOPE_OF_WORK,CONSTRUCTION_CATEGORY,DESCRIPTION,ISSUED_DATE,JOB_VALUATION,ORIGINAL_ADDRESS_1,ORIGINAL_CITY", licence: "CC BY 4.0",
    row: (a) => { const kind = douglasKind(text(a.PERMIT_JOB_TYPE), text(a.SCOPE_OF_WORK), text(a.CONSTRUCTION_CATEGORY)); return kind && { id: text(a.PERMIT_NUMBER), date: iso(a.ISSUED_DATE), kind, label: [text(a.SCOPE_OF_WORK), text(a.CONSTRUCTION_CATEGORY)].filter(Boolean).join(" · ") || text(a.PERMIT_JOB_TYPE), description: text(a.DESCRIPTION).slice(0, 160), valuation: amount(a.JOB_VALUATION), units: null, address: [text(a.ORIGINAL_ADDRESS_1), title(text(a.ORIGINAL_CITY))].filter(Boolean).join(", ") }; },
  },
  { id: "denver-res", jurisdiction: "City and County of Denver", url: `${DENVER}/ODC_DEV_RESIDENTIALCONSTPERMIT_P/FeatureServer/316`, bbox: DENVER_BBOX, dateField: "DATE_ISSUED", where: "1=1", fields: "PERMIT_NUM,CLASS,DATE_ISSUED,VALUATION,UNITS,ADDRESS", licence: "CC BY 3.0", row: denverRow(false) },
  { id: "denver-com", jurisdiction: "City and County of Denver", url: `${DENVER}/ODC_DEV_COMMERCIALCONSTPERMIT_P/FeatureServer/317`, bbox: DENVER_BBOX, dateField: "DATE_ISSUED", where: "1=1", fields: "PERMIT_NUM,CLASS,DATE_ISSUED,VALUATION,UNITS,ADDRESS", licence: "CC BY 3.0", row: denverRow(true) },
  {
    id: "boulder", jurisdiction: "Boulder County (unincorporated)", url: "https://maps.bouldercounty.org/arcgis/rest/services/PLANNING/OP_Accela_Point/MapServer/0", bbox: [-105.7, 39.91, -105.05, 40.27],
    dateField: "ApplicationDate", where: "Module='Building'", fields: "CAPID,Type,Subtype,Description,ApplicationDate,Address", licence: "Creative Commons (county catalog)",
    row: (a) => { const kind = boulderKind(text(a.Type), text(a.Subtype)); return kind && { id: text(a.CAPID), date: iso(a.ApplicationDate), kind, label: [text(a.Type), text(a.Subtype)].filter(Boolean).join(" · "), description: text(a.Description).slice(0, 160), valuation: null, units: null, address: text(a.Address) }; },
  },
];

export const PERMIT_ATTRIBUTION = "Permits: Douglas County open data (CC BY 4.0); City and County of Denver Open Data Catalog (CC BY 3.0); Boulder County (unincorporated).";
const overlaps = (a: [number, number, number, number], b: [number, number, number, number]) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
export const permitSourcesIn = (bbox: [number, number, number, number]) => PERMIT_SOURCES.filter((source) => overlaps(source.bbox, bbox));

/** Permits issued since `since` inside the box, from every source that covers it. A source that fails is reported, not fatal. */
export async function permitsIn(bbox: [number, number, number, number], since: string, signal?: AbortSignal) {
  const status: Partial<Record<PermitSourceId, "ready" | "unavailable" | "limited">> = {};
  const lists = await Promise.all(permitSourcesIn(bbox).map(async (source) => {
    const body = new URLSearchParams({
      where: `${source.where} AND ${source.dateField} >= DATE '${since}'`, outFields: source.fields, returnGeometry: "true", outSR: "4326",
      geometry: JSON.stringify({ xmin: bbox[0], ymin: bbox[1], xmax: bbox[2], ymax: bbox[3], spatialReference: { wkid: 4326 } }), geometryType: "esriGeometryEnvelope", inSR: "4326", spatialRel: "esriSpatialRelIntersects",
      orderByFields: `${source.dateField} DESC`, resultRecordCount: "1000", f: "json",
    });
    try {
      const response = await fetch(`${source.url}/query`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, signal: signal ?? AbortSignal.timeout(12000), cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const json = await response.json();
      if (json.error || !Array.isArray(json.features)) throw new Error("Unexpected response");
      status[source.id] = json.exceededTransferLimit ? "limited" : "ready";
      return json.features.flatMap((feature: { attributes: Record<string, unknown>; geometry?: { x?: number; y?: number } }): Permit[] => {
        const x = feature.geometry?.x, y = feature.geometry?.y, row = source.row(feature.attributes);
        if (!row || !row.date || !Number.isFinite(x) || !Number.isFinite(y)) return [];
        return [{ ...row, source: source.id, jurisdiction: source.jurisdiction, point: [Math.round(x! * 1e6) / 1e6, Math.round(y! * 1e6) / 1e6] }];
      });
    } catch { status[source.id] = "unavailable"; return []; }
  }));
  return { permits: uniquePermits(lists.flat()).sort((a, b) => b.date.localeCompare(a.date)), status };
}

/**
 * One row per permit. Boulder County publishes some permits as several points (BP-25-0938 twice, one permit 107 times,
 * checked 2026-11-29), which would inflate counts and stack map dots. Permits without a number are all kept.
 */
export function uniquePermits(permits: Permit[]) {
  const seen = new Set<string>();
  return permits.filter((permit) => {
    if (!permit.id) return true;
    const key = `${permit.source}:${permit.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Counts by kind and the total declared valuation, for the section 8 summary. */
export function permitSummary(permits: Permit[]) {
  const byKind = Object.fromEntries(PERMIT_KINDS.map((kind) => [kind.id, 0])) as Record<PermitKind, number>;
  let valuation = 0;
  for (const permit of permits) { byKind[permit.kind]++; valuation += permit.valuation ?? 0; }
  return { total: permits.length, byKind, valuation: Math.round(valuation), newUnits: permits.filter((permit) => permit.kind === "new-home").length };
}
