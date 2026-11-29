// Parcel groups from openly licensed state and federal sources, added for the El Paso County expansion (CS-1) but not
// limited to it. Each replaces a restricted local layer with a reusable public equivalent:
//   taxing and service districts — Colorado DOLA (state, via OIT)       instead of county district layers
//   nearest public schools        — NCES EDGE 2024–25 (public domain)    nationwide
//   wildfire hazard potential     — USFS 2023 WHP, classified (public)   nationwide (CONUS) instead of city/county WUI
//   building footprints           — FEMA/ORNL USA Structures (CC BY 4.0) nationwide instead of city planimetrics
//   shrink-swell (expansive soil) — NRCS SSURGO linear extensibility     nationwide instead of the city's expansive-soils map
// Endpoints and fields checked live 2026-11-28. Parsers are pure and unit tested.
import { pointInParcel, pointToParcelMeters, parcelBounds, type InspectionGroup, type ParcelFinding, type ParcelGeometry } from "@/app/land-intelligence/parcel-inspection";
import { arcgisFeatures } from "./arcgis-query";

export const DOLA_DISTRICTS = "https://services3.arcgis.com/DgjqnJA1rgO92Soi/arcgis/rest/services/All_Active_DOLA_Districts_-_private_staging_area_view/FeatureServer/0";
export const NCES_SCHOOLS = "https://nces.ed.gov/opengis/rest/services/K12_School_Locations/EDGE_GEOCODE_PUBLICSCH_2425/MapServer/0";
export const USFS_WHP = "https://imagery.geoplatform.gov/iipp/rest/services/Fire_Aviation/USFS_EDW_RMRS_WildfireHazardPotentialClassified/ImageServer";
export const USA_STRUCTURES = "https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0";
export const SDA = "https://SDMDataAccess.sc.egov.usda.gov/Tabular/post.rest";

const text = (value: unknown) => value == null ? "" : String(value).trim();
const isColorado = (parcelKey: string) => parcelKey.startsWith("co:");
const failed = (base: Omit<InspectionGroup, "status" | "findings">, who: string): InspectionGroup => ({ ...base, status: "source_error", note: `${who} did not respond. ${base.note}`, findings: [] });

// ---------------------------------------------------------------------------------------------------------------------
// Colorado taxing and service districts (DOLA). Type names follow DOLA's local-government type codes; each label was
// checked against the district names filed under that code (2026-11-28).

export const DOLA_TYPES: Record<string, string> = {
  "6": "Metropolitan district", "7": "Park and recreation district", "8": "Fire protection district", "9": "Hospital district",
  "10": "Sanitation district", "11": "Water district", "12": "Water and sanitation district", "13": "Recreation district",
  "15": "Cemetery district", "16": "Library district", "17": "Ground water management district", "18": "Water conservancy district",
  "19": "Pest control district", "20": "Conservation district", "22": "Irrigation district", "23": "Junior college district",
  "24": "Law enforcement authority", "26": "Downtown development authority", "28": "General improvement district (municipal)",
  "31": "Public improvement district (county)", "33": "Solid waste disposal district", "35": "Water and wastewater authority",
  "37": "Regional transportation district", "43": "Conservancy district", "45": "Ambulance district", "46": "Housing authority",
  "47": "Authority", "51": "Water conservation district", "57": "Business improvement district", "64": "Regional transportation authority",
  "69": "Multi-jurisdictional housing authority", "72": "Special improvement maintenance district", "79": "Metropolitan district (subdistrict)",
  "81": "Early childhood development district", "99": "School district",
};
const METRO = new Set(["6", "79"]);
export const districtType = (code: unknown) => DOLA_TYPES[text(code)] ?? (text(code) ? `DOLA type ${text(code)}` : "District type not reported");
export const dolaProfileUrl = (lgid: unknown) => /^\d{3,6}$/.test(text(lgid)) ? `https://dola.colorado.gov/dlg_lgis_ui_pu/publicLGInfo.jsf?id=${text(lgid)}` : DOLA_DISTRICTS;

/** One DOLA district polygon as a finding. Schools and metro districts lead the list (they drive most of a tax bill). */
export function districtFinding(feature: GeoJSON.Feature): ParcelFinding {
  const p = feature.properties ?? {};
  const code = text(p.lgtypeid);
  return {
    id: `colorado-districts:${text(p.lgid) || text(p.OBJECTID)}`, name: text(p.lgname) || "Colorado special district",
    detail: [districtType(code), METRO.has(code) ? "metro districts can levy their own debt and operating mill levies; the county treasurer has the bill" : "", text(p.lastupdate) && `DOLA boundary updated ${text(p.lastupdate)}`, text(p.source) && `boundary source: ${text(p.source)}`].filter(Boolean).join(" · "),
    relationship: "intersects", distanceMeters: null, sourceId: "colorado-districts", sourceRecordId: text(p.lgid),
    recordUrl: dolaProfileUrl(p.lgid), recordDate: text(p.lastupdate), geometry: feature.geometry, verification: "official_map",
  };
}
const districtRank = (finding: ParcelFinding) => /^School district/.test(finding.detail) ? 0 : /^Metropolitan/.test(finding.detail) ? 1 : 2;

export async function coloradoDistrictsGroup(geometry: ParcelGeometry, parcelKey: string, signal?: AbortSignal): Promise<InspectionGroup> {
  const base = { id: "colorado-districts", label: "Taxing and service districts", source: "Colorado Department of Local Affairs (DOLA), via the Governor's Office of Information Technology", sourceUrl: DOLA_DISTRICTS,
    note: "Districts whose DOLA boundary overlaps the parcel: school, metro, fire, water and sanitation, library and others. DOLA says its boundaries are not authoritative, so this is a screening list; the county treasurer's tax-area record decides which districts levy on the parcel. No mill levy or tax amount is calculated here." };
  if (!isColorado(parcelKey)) return { ...base, status: "outside_coverage", note: `Colorado only. ${base.note}`, findings: [] };
  try {
    // Boundaries generalized to about 5 m keep county-sized districts small enough to return.
    const result = await arcgisFeatures(DOLA_DISTRICTS, geometry, "OBJECTID,lgid,lgname,lgtypeid,lastupdate,source", 0, signal, { maxAllowableOffset: "0.00005", geometryPrecision: "6" });
    const findings = result.features.map(districtFinding).sort((a, b) => districtRank(a) - districtRank(b) || a.name.localeCompare(b.name));
    return { ...base, status: result.capped ? "partial" : findings.length ? "found" : "no_features", findings, recordLimit: 120 };
  } catch { return failed(base, "DOLA"); }
}

// ---------------------------------------------------------------------------------------------------------------------
// Nearest public schools (NCES EDGE). Locations only: attendance zones are not published openly.

export const SCHOOL_NEAR_METERS = 1600, SCHOOL_FAR_METERS = 8000, SCHOOLS_SHOWN = 8;
export const ncesSchoolUrl = (id: unknown) => /^\d{12}$/.test(text(id)) ? `https://nces.ed.gov/ccd/schoolsearch/school_detail.asp?ID=${text(id)}` : NCES_SCHOOLS;

export function schoolFindings(features: GeoJSON.Feature[], geometry: ParcelGeometry, limit = SCHOOLS_SHOWN): ParcelFinding[] {
  return features.flatMap((feature) => {
    if (feature.geometry?.type !== "Point") return [];
    const p = feature.properties ?? {};
    const distance = pointToParcelMeters(feature.geometry.coordinates as [number, number], geometry);
    if (!Number.isFinite(distance)) return [];
    const finding: ParcelFinding = {
      id: `schools:${text(p.NCESSCH) || text(p.OBJECTID)}`, name: text(p.NAME) || "Public school",
      detail: [[text(p.STREET), text(p.CITY)].filter(Boolean).join(", "), text(p.SCHOOLYEAR) && `NCES ${text(p.SCHOOLYEAR)} location`, `${(distance / 1609.344).toFixed(distance < 1609 ? 2 : 1)} mi from the parcel`].filter(Boolean).join(" · "),
      relationship: distance <= 1 ? "inside" : "nearby", distanceMeters: Math.round(distance), sourceId: "schools", sourceRecordId: text(p.NCESSCH),
      recordUrl: ncesSchoolUrl(p.NCESSCH), recordDate: text(p.SCHOOLYEAR), geometry: feature.geometry, verification: "official_map",
    };
    return [finding];
  }).sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0)).slice(0, limit);
}

export async function schoolsGroup(geometry: ParcelGeometry, signal?: AbortSignal): Promise<InspectionGroup> {
  const base = { id: "schools", label: "Nearest public schools", source: "NCES Education Demographic and Geographic Estimates (EDGE), 2024–25", sourceUrl: NCES_SCHOOLS,
    note: "The closest public school locations by straight-line distance, within 1 mile (or 5 miles where none are closer). Private schools are not included, and distance is not school assignment: check the school district's attendance boundaries." };
  try {
    const fields = "OBJECTID,NCESSCH,LEAID,NAME,STREET,CITY,STATE,SCHOOLYEAR";
    let result = await arcgisFeatures(NCES_SCHOOLS, geometry, fields, SCHOOL_NEAR_METERS, signal);
    if (!result.features.length && !result.capped) result = await arcgisFeatures(NCES_SCHOOLS, geometry, fields, SCHOOL_FAR_METERS, signal);
    const findings = schoolFindings(result.features, geometry);
    // A capped page may miss the very nearest school, so it is reported as partial.
    return { ...base, status: result.capped ? "partial" : findings.length ? "found" : "no_features", findings, recordLimit: SCHOOLS_SHOWN };
  } catch { return failed(base, "NCES"); }
}

// ---------------------------------------------------------------------------------------------------------------------
// Wildfire hazard potential (USFS 2023, classified, 270 m cells). Classes as published by the USFS Fire Modeling
// Institute: 1–5 very low to very high; 6 non-burnable; 7 water.

export const WHP_CLASSES: Record<number, { label: string; rank: number }> = {
  1: { label: "Very low", rank: 1 }, 2: { label: "Low", rank: 2 }, 3: { label: "Moderate", rank: 3 }, 4: { label: "High", rank: 4 }, 5: { label: "Very high", rank: 5 },
  6: { label: "Non-burnable (developed, rock or bare ground)", rank: 0 }, 7: { label: "Water", rank: 0 },
};

/** Up to `max` sample points inside the parcel: its interior grid, else its bounding-box centre. */
export function samplePoints(geometry: ParcelGeometry, max = 9): [number, number][] {
  const [west, south, east, north] = parcelBounds(geometry);
  const points: [number, number][] = [];
  for (let i = 1; i <= 3; i++) for (let j = 1; j <= 3; j++) {
    const point: [number, number] = [west + (east - west) * i / 4, south + (north - south) * j / 4];
    if (pointInParcel(point, geometry)) points.push(point);
  }
  return (points.length ? points : [[(west + east) / 2, (south + north) / 2] as [number, number]]).slice(0, max);
}

export function wildfireFindings(samples: { value: unknown; location?: { x?: number; y?: number } }[]): ParcelFinding[] {
  const seen = new Map<number, ParcelFinding>();
  for (const sample of samples) {
    const value = Number(sample.value), cls = WHP_CLASSES[value];
    if (!cls || seen.has(value) || typeof sample.location?.x !== "number" || typeof sample.location?.y !== "number") continue;
    seen.set(value, {
      id: `wildfire-hazard:${value}`, name: `Wildfire hazard potential: ${cls.label}`,
      detail: cls.rank ? `USFS 2023 class ${cls.rank} of 5, from 270 m cells that reflect vegetation and fuels at the end of 2020` : "USFS 2023 class: no wildland fuel mapped in this 270 m cell",
      relationship: "inside", distanceMeters: null, sourceId: "wildfire-hazard", sourceRecordId: `WHP ${value}`, recordUrl: "https://www.firelab.org/project/wildfire-hazard-potential",
      recordDate: "2023", geometry: { type: "Point", coordinates: [sample.location.x, sample.location.y] }, verification: "official_map",
      // Moderate and above count as a constraint; very low, low, non-burnable and water are context.
      informational: cls.rank < 3,
    });
  }
  return Array.from(seen.entries()).sort((a, b) => WHP_CLASSES[b[0]].rank - WHP_CLASSES[a[0]].rank).map(([, finding]) => finding);
}

export async function wildfireGroup(geometry: ParcelGeometry, signal?: AbortSignal): Promise<InspectionGroup> {
  const base = { id: "wildfire-hazard", label: "Wildfire hazard potential", source: "USDA Forest Service, Wildfire Hazard Potential 2023 (classified)", sourceUrl: USFS_WHP,
    note: "A landscape-scale index of how likely and intense a hard-to-control wildfire could be, sampled inside the parcel. It is not a forecast, an insurance rating or a home-ignition assessment, and 270 m cells can blur a parcel's edge. Colorado's own WUI risk map (CSFS) is on the map layer list; the local fire district does site-specific checks." };
  try {
    const params = new URLSearchParams({ geometry: JSON.stringify({ points: samplePoints(geometry), spatialReference: { wkid: 4326 } }), geometryType: "esriGeometryMultipoint", returnFirstValueOnly: "true", f: "json" });
    const response = await fetch(`${USFS_WHP}/getSamples?${params}`, { cache: "no-store", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(11000)]) : AbortSignal.timeout(11000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const json = JSON.parse(await response.text());
    if (json.error || !Array.isArray(json.samples)) throw new Error("Unexpected response");
    const findings = wildfireFindings(json.samples);
    // NoData (outside the conterminous U.S.) leaves nothing to report.
    return { ...base, status: findings.length ? "found" : "coverage_unknown", findings };
  } catch { return failed(base, "The USFS image service"); }
}

// ---------------------------------------------------------------------------------------------------------------------
// Building footprints (FEMA / ORNL USA Structures, CC BY 4.0).

const SQ_FT = (value: unknown) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? `${Math.round(n).toLocaleString("en-US")} sq ft footprint` : ""; };
const HEIGHT = (value: unknown) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? `${Math.round(n * 3.28084)} ft tall (measured)` : ""; };
const DAY = (value: unknown) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? new Date(n).toISOString().slice(0, 10) : ""; };

export function structureFinding(feature: GeoJSON.Feature): ParcelFinding {
  const p = feature.properties ?? {};
  const id = text(p.BUILD_ID) || text(p.OBJECTID);
  return {
    id: `structures:${id}`, name: [text(p.OCC_CLS), text(p.PRIM_OCC)].filter(Boolean).join(" · ") || "Mapped structure",
    detail: [SQ_FT(p.SQFEET), HEIGHT(p.HEIGHT), text(p.OUTBLDG) && `outbuilding: ${text(p.OUTBLDG)}`, DAY(p.IMAGE_DATE) && `imagery ${DAY(p.IMAGE_DATE)}`, text(p.SOURCE) && `source ${text(p.SOURCE)}`, text(p.VAL_METHOD) && `validation: ${text(p.VAL_METHOD).toLowerCase()}`].filter(Boolean).join(" · "),
    relationship: "intersects", distanceMeters: null, sourceId: "structures", sourceRecordId: id,
    recordUrl: `${USA_STRUCTURES}/query?where=BUILD_ID%3D${encodeURIComponent(id)}&outFields=*&f=pjson`, recordDate: DAY(p.PROD_DATE), geometry: feature.geometry, verification: "official_map",
  };
}

export async function structuresGroup(geometry: ParcelGeometry, signal?: AbortSignal): Promise<InspectionGroup> {
  const base = { id: "structures", label: "Building footprints", source: "FEMA and Oak Ridge National Laboratory, USA Structures (CC BY 4.0)", sourceUrl: USA_STRUCTURES,
    note: "Footprints traced from imagery, with a modeled occupancy class. Footprint area is the roof outline, not finished floor area, and occupancy is not the assessor's use code. Height appears only where it was measured. A footprint that crosses the line may belong to a neighbor: parcel and building lines are drawn from different sources." };
  try {
    const result = await arcgisFeatures(USA_STRUCTURES, geometry, "OBJECTID,BUILD_ID,OCC_CLS,PRIM_OCC,OUTBLDG,HEIGHT,SQFEET,IMAGE_DATE,PROD_DATE,SOURCE,VAL_METHOD", 0, signal, {}, { paged: false });
    const findings = result.features.map(structureFinding);
    return { ...base, status: result.capped ? "partial" : findings.length ? "found" : "coverage_unknown", findings, recordLimit: 120 };
  } catch { return failed(base, "The USA Structures service"); }
}

// ---------------------------------------------------------------------------------------------------------------------
// Shrink-swell (expansive soils) from NRCS SSURGO: the highest linear extensibility of the major components' horizons
// in the upper 150 cm. Classes follow the NRCS National Soil Survey Handbook (618.41): < 3 low, 3–6 moderate, 6–9 high,
// ≥ 9 very high.

export function shrinkSwellClass(lep: number | null) {
  if (lep == null || !Number.isFinite(lep)) return null;
  return lep >= 9 ? "Very high" : lep >= 6 ? "High" : lep >= 3 ? "Moderate" : "Low";
}

/** The parcel's outer rings as WKT, thinned to at most `maxVertices` points (SDA rejects very long queries). */
export function parcelWkt(geometry: ParcelGeometry, maxVertices = 400) {
  const rings = (geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates).map((polygon) => polygon[0]);
  const total = rings.reduce((sum, ring) => sum + ring.length, 0);
  const step = Math.max(1, Math.ceil(total / maxVertices));
  const thin = (ring: number[][]) => {
    const kept = ring.filter((_, index) => index % step === 0);
    if (kept.length < 3) return ring;
    const closed = kept[kept.length - 1] === ring[ring.length - 1] ? kept : [...kept, ring[ring.length - 1]];
    return closed[0][0] === closed[closed.length - 1][0] && closed[0][1] === closed[closed.length - 1][1] ? closed : [...closed, closed[0]];
  };
  const polygons = rings.map((ring) => `((${thin(ring).map(([x, y]) => `${x.toFixed(6)} ${y.toFixed(6)}`).join(", ")}))`);
  return polygons.length === 1 ? `POLYGON${polygons[0]}` : `MULTIPOLYGON(${polygons.join(", ")})`;
}

export type ShrinkSwellRow = { mukey: string; muname: string; compname: string; comppct: number | null; lep: number | null };
export function shrinkSwellRows(table: unknown): ShrinkSwellRow[] {
  if (!Array.isArray(table) || table.length < 2) return [];
  const [header, ...rows] = table as unknown[][];
  const at = (row: unknown[], name: string) => row[(header as string[]).indexOf(name)];
  const num = (value: unknown) => value == null || value === "" ? null : Number.isFinite(Number(value)) ? Number(value) : null;
  return rows.map((row) => ({ mukey: text(at(row, "mukey")), muname: text(at(row, "muname")), compname: text(at(row, "compname")), comppct: num(at(row, "comppct_r")), lep: num(at(row, "lep")) }));
}

export function shrinkSwellFindings(rows: ShrinkSwellRow[], geometry: ParcelGeometry): ParcelFinding[] {
  return rows.flatMap((row) => {
    const cls = shrinkSwellClass(row.lep);
    if (!cls || cls === "Low") return [];
    return [{
      id: `expansive-soils:${row.mukey}:${row.compname}`, name: `${cls} shrink-swell: ${row.compname || row.muname}`,
      detail: [`Linear extensibility up to ${row.lep}% in the upper 150 cm`, row.comppct != null ? `${row.compname} is ${row.comppct}% of map unit ${row.muname}` : row.muname].join(" · "),
      // SSURGO's tabular service returns no polygon, so the record points at the parcel it intersects.
      relationship: "intersects" as const, distanceMeters: null, sourceId: "expansive-soils", sourceRecordId: row.mukey,
      recordUrl: "https://websoilsurvey.nrcs.usda.gov/app/", recordDate: "", geometry, verification: "derived" as const,
    }];
  }).sort((a, b) => b.name.localeCompare(a.name));
}

export async function expansiveSoilsGroup(geometry: ParcelGeometry, signal?: AbortSignal): Promise<InspectionGroup> {
  const base = { id: "expansive-soils", label: "Expansive (shrink-swell) soils", source: "USDA NRCS Soil Data Access (SSURGO, current)", sourceUrl: "https://sdmdataaccess.sc.egov.usda.gov/",
    note: "The highest linear extensibility of the main soil components under the parcel, classed by the NRCS handbook (3–6% moderate, 6–9% high, 9%+ very high). Shrink-swell soils and bedrock can heave foundations and slabs; this is a survey-scale screen, and a geotechnical report decides foundation design." };
  try {
    const query = `SELECT mu.mukey, mu.muname, c.compname, c.comppct_r, MAX(h.lep_r) AS lep FROM mapunit mu JOIN component c ON c.mukey = mu.mukey JOIN chorizon h ON h.cokey = c.cokey WHERE mu.mukey IN (SELECT * FROM SDA_Get_Mukey_from_intersection_with_WktWgs84('${parcelWkt(geometry)}')) AND c.majcompflag = 'Yes' AND h.hzdept_r < 150 GROUP BY mu.mukey, mu.muname, c.compname, c.comppct_r`;
    const response = await fetch(SDA, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, format: "JSON+COLUMNNAME" }), cache: "no-store", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const raw = await response.text();
    // SDA answers an empty body when nothing intersects.
    const rows = shrinkSwellRows(raw.trim() ? JSON.parse(raw)?.Table : []);
    if (!rows.length) return { ...base, status: "coverage_unknown", note: `No rated soil components were returned for this parcel. ${base.note}`, findings: [] };
    const findings = shrinkSwellFindings(rows, geometry);
    const max = Math.max(...rows.map((row) => row.lep ?? 0));
    return { ...base, status: findings.length ? "found" : "no_features", note: findings.length ? base.note : `Every rated soil component under the parcel is low shrink-swell (highest linear extensibility ${max}%). ${base.note}`, findings };
  } catch { return failed(base, "NRCS Soil Data Access"); }
}
