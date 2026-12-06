import { NextRequest, NextResponse } from "next/server";
import { LAND_OVERLAYS } from "@/app/land-intelligence/layers";
import { createHash } from "node:crypto";
import { PARCEL_KEY, queryParcelGeometry } from "@/app/land-intelligence/parcel-detail";
import { SITE_DEFAULT_RADIUS, SITE_RADII, circlePolygon, parcelBounds, pointToParcelMeters, validParcelGeometry, type InspectionGroup, type ParcelFinding, type ParcelGeometry, type ParcelInspectionReport, type SiteStudy } from "@/app/land-intelligence/parcel-inspection";
import { parcelMetrics } from "@/app/land-intelligence/parcel-analysis";
import { laPreviewSources } from "@/app/land-intelligence/louisiana-sources";
import { inLouisianaBox, locateSite } from "./site-locate";
import { KARST_CLASSES, KARST_SERVICE } from "@/utils/geo/karst";
import { groundwaterSitesGroup, surveyControlGroup } from "./phase2";
import { arcgisFeatures, HostSkippedError } from "./arcgis-query";
import { spatialRelation } from "./spatial-match";
import { inspectionIssue } from "./source-errors";
import { PROVIDER_POLICY, type SourceId } from "./provider-policy";
import { coloradoTankGroup, denverStormGroup, floridaSubsidenceGroup, unqueriedUtilityGroups } from "./phase3";
import { coloradoBridgeGroup, coloradoLocalRoadGroup } from "./colorado-transport";
import { coloradoWellsGroup } from "./colorado-energy";
import { coloradoAmlGroup, mineGroup, underminedGroup } from "./underground";
import { coloradoDistrictsGroup, expansiveSoilsGroup, schoolsGroup, structuresGroup, wildfireGroup } from "./open-enrichments";
import { LOCAL_GROUPS, localGisGroups } from "./local-gis";
import { isLaKey, laWithheld } from "@/app/land-intelligence/louisiana-parishes";
import { FEDERAL_GROUP_IDS, federalArcGroups, LA_ARC_GROUPS, louisianaGroups } from "./louisiana";
import { UTAH_GROUP_IDS, utahGroups } from "./utah";
import { nfipTractGroup } from "./louisiana-nfip";

export const runtime = "nodejs";

const reportCache = new Map<string, { expires: number; report: ParcelInspectionReport }>();
const geometryCache = new Map<string, { expires: number; geometry: ParcelGeometry }>();
const geometryInFlight = new Map<string, Promise<ParcelGeometry | null>>();
const reportsInFlight = new Map<string, Flight>();
// 11: Louisiana site studies and streaming (L3) merged with per-source retries (main). 12: Utah groups (UDOT, UGS, federal).
const INSPECTION_VERSION = "12";
/** Every group shares this budget: a provider that has not answered by then is reported as such, not waited for. */
const INSPECTION_BUDGET_MS = 10_000;
/** Louisiana groups (Louisiana parcels and Louisiana site studies only). */
const LA_GROUP_IDS = [...LA_ARC_GROUPS.map((group) => group.id), "la-buildings", "la-permits", "la-planning", "nsi-structures", "la-subsidence", "la-zoning-local", "la-distress", "nfip-tract-claims"];
const RETRY_IDS = new Set([...Object.keys(PROVIDER_POLICY), "karst", "mines", "undermined-areas", "colorado-aml", "survey-control", "groundwater-sites", "colorado-local-roads", "colorado-bridges", "denver-storm", "colorado-tanks", "oil-gas-wells", "florida-subsidence", "structures", "expansive-soils", "wildfire-hazard", "colorado-districts", "schools", ...LOCAL_GROUPS.map((group) => group.id), ...LA_GROUP_IDS, ...UTAH_GROUP_IDS]);

function waitForReport(promise: Promise<ParcelInspectionReport>, signal?: AbortSignal) {
  if (!signal) return promise;
  return new Promise<ParcelInspectionReport>((resolve, reject) => {
    if (signal.aborted) { reject(new Error("Request aborted")); return; }
    const abort = () => reject(new Error("Request aborted"));
    signal.addEventListener("abort", abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

async function resolvedGeometry(key: string) {
  const cached = geometryCache.get(key);
  if (cached && cached.expires > Date.now()) return cached.geometry;
  let pending = geometryInFlight.get(key);
  if (!pending) {
    pending = queryParcelGeometry(key).then((geometry) => {
      if (geometry) {
        if (geometryCache.size >= 30) geometryCache.delete(geometryCache.keys().next().value!);
        geometryCache.set(key, { expires: Date.now() + 3 * 60_000, geometry });
      }
      return geometry;
    }).finally(() => geometryInFlight.delete(key));
    geometryInFlight.set(key, pending);
  }
  return pending;
}

const field = (value: unknown) => value == null ? "" : String(value).trim();
const service = (id: SourceId) => {
  if (id === "superfund") return { label: "EPA Superfund boundaries", source: "U.S. EPA", url: "https://geopub.epa.gov/ArcGIS/rest/services/NEPAssist/NEPAVELayersPublic_fgdb/MapServer/14" };
  const overlay = LAND_OVERLAYS.find((item) => item.id === id)!;
  return { label: overlay.label, source: overlay.source, url: id === "soils" ? overlay.url : `${overlay.url}/${overlay.layer}` };
};

function finding(id: string, feature: GeoJSON.Feature, geometry: ParcelGeometry, tag = ""): ParcelFinding {
  const p = feature.properties ?? {};
  const recordId = field(p.EPA_ID ?? p.OBJECTID ?? p.objectid ?? p.FID ?? p.REGISTRY_ID ?? p.mukey ?? feature.id);
  const names: Record<string, string> = {
    flood: `Zone ${field(p.FLD_ZONE) || "unclassified"}`,
    wetlands: field(p.WETLAND_TYPE) || "Mapped wetland",
    waterways: field(p.GNIS_NAME) || "Mapped waterway",
    soils: field(p.muname) || "Soil map unit",
    faults: field(p.fault_name) || "Mapped fault",
    roads: [field(p.ROUTE), field(p.ALIAS)].filter(Boolean).join(" ") || "State highway",
    facilities: field(p.FAC_NAME) || "EPA regulated facility",
    karst: field(p.UNIT_NAME) || field(p.KARST_TYPE) || "Karst map unit",
    superfund: field(p.Site_Name) || "Mapped Superfund site",
  };
  const details: Record<string, string> = {
    flood: [field(p.ZONE_SUBTY), field(p.SFHA_TF).toUpperCase() === "T" ? "Special flood hazard area" : ""].filter(Boolean).join(" · "),
    wetlands: [field(p.ATTRIBUTE), p.ACRES == null ? "" : `${p.ACRES} reported acres`].filter(Boolean).join(" · "),
    waterways: [field(p.FTYPE), field(p.FCODE)].filter(Boolean).join(" · "),
    soils: [field(p.musym), field(p.farmlndcl)].filter(Boolean).join(" · "),
    faults: [field(p.age), field(p.mapped_certainty)].filter(Boolean).join(" · "),
    roads: p.AADT == null ? "" : `${Number(p.AADT).toLocaleString()} reported vehicles/day${p.AADTYR ? ` (${p.AADTYR})` : ""}`,
    facilities: [field(p.FAC_CITY), field(p.FAC_STATE), p.FAC_ACCURACY_METERS ? `Reported accuracy ${p.FAC_ACCURACY_METERS} m` : ""].filter(Boolean).join(" · "),
    karst: [field(p.KARST_TYPE), field(p.UNIT_AGE)].filter(Boolean).join(" · "),
    superfund: [field(p.NPL_Status), field(p.City), field(p.State)].filter(Boolean).join(" · "),
  };
  const relation = spatialRelation(feature.geometry, geometry, id === "facilities" ? 500 : 0);
  const source = id === "karst" ? KARST_SERVICE : service(id as SourceId).url;
  return {
    id: `${id}:${tag}:${recordId || feature.id || JSON.stringify(feature.geometry).slice(0, 80)}`,
    name: names[id] || "Mapped feature", detail: details[id] || "",
    relationship: relation?.relationship ?? "intersects",
    distanceMeters: relation?.distanceMeters ?? null,
    sourceId: id, sourceRecordId: recordId,
    recordUrl: id === "roads" && /^\d+$/.test(recordId) ? `${source}/query?objectIds=${recordId}&outFields=*&f=pjson` : id === "facilities" && p.REGISTRY_ID ? `https://echo.epa.gov/detailed-facility-report?fid=${encodeURIComponent(field(p.REGISTRY_ID))}` : id === "superfund" && /^https:\/\//.test(field(p.FACILITY_URL)) ? field(p.FACILITY_URL) : source,
    recordDate: field(p.last_review ?? p.AADTYR ?? p.topoDate), geometry: feature.geometry,
    verification: "official_map",
    positionalAccuracyMeters: id === "facilities" && Number.isFinite(Number(p.FAC_ACCURACY_METERS)) ? Number(p.FAC_ACCURACY_METERS) : null,
  };
}

async function landGroup(id: SourceId, geometry: ParcelGeometry, isColorado: boolean, signal?: AbortSignal): Promise<InspectionGroup> {
  const meta = service(id);
  const policy = PROVIDER_POLICY[id];
  if ("state" in policy && policy.state === "co" && !isColorado) return { id, label: meta.label, source: meta.source, sourceUrl: meta.url, status: "outside_coverage", note: policy.note, findings: [] };
  try {
    const result = await arcgisFeatures(meta.url, geometry, policy.fields, policy.nearbyMeters, signal);
    const findings = result.features.map((feature) => finding(id, feature, geometry));
    return { id, label: meta.label, source: meta.source, sourceUrl: meta.url, status: result.capped ? "partial" : findings.length ? "found" : policy.emptyStatus, note: policy.note, findings, recordLimit: 120 };
  } catch (error) {
    return { issue: inspectionIssue(error), id, label: meta.label, source: meta.source, sourceUrl: meta.url, status: "source_error", note: `${failureNote(meta.source, error, signal)} ${policy.note}`, findings: [] };
  }
}

/** Why a provider gave no answer: skipped after a recent failure, over the inspection budget, or no response. */
function failureNote(source: string, error: unknown, signal?: AbortSignal) {
  if (error instanceof HostSkippedError) return `${source} was skipped: ${error.message}.`;
  if (signal?.aborted) return `${source} did not answer within the ${INSPECTION_BUDGET_MS / 1000}-second inspection budget; reopen the parcel to retry.`;
  return `${source} did not respond.`;
}

async function karstGroup(geometry: ParcelGeometry, signal?: AbortSignal): Promise<InspectionGroup> {
  const id = "karst", label = "Karst geology", source = "USGS karst map", sourceUrl = KARST_SERVICE;
  // The USGS karst layers key rows by FID (checked live 2026-11-01); requesting OBJECTID makes every query fail.
  const settled = await Promise.allSettled(KARST_CLASSES.map((cls) => arcgisFeatures(`${KARST_SERVICE}/${cls.layer}`, geometry, "FID,KARST_TYPE,UNIT_NAME,UNIT_AGE", 0, signal)));
  const findings = settled.flatMap((entry, index) => entry.status === "fulfilled" ? entry.value.features.map((feature) => finding(id, feature, geometry, KARST_CLASSES[index].key)) : []);
  const failed = settled.filter((entry) => entry.status === "rejected").length;
  const capped = settled.some((entry) => entry.status === "fulfilled" && entry.value.capped);
  return { id, label, source, sourceUrl, status: failed === settled.length ? "source_error" : failed || capped ? "partial" : findings.length ? "found" : "no_features", note: "Mapped rock type only. It does not locate caves, voids, or parcel-specific sinkhole risk.", findings };
}

type SiteRequest = { center?: unknown; radiusMeters?: unknown; polygon?: unknown };
const SITE_MAX_AREA = 25_000_000;
/** A site study: the circle (or drawn polygon) is the inspected geometry. No parcel attributes are ever attached. */
async function siteStudy(site: SiteRequest, signal?: AbortSignal): Promise<{ key: string; geometry: ParcelGeometry; study: SiteStudy } | { error: string }> {
  const center = Array.isArray(site.center) && site.center.length === 2 && site.center.every((n) => typeof n === "number" && Number.isFinite(n)) ? site.center as [number, number] : null;
  if (!center || center[0] < -180 || center[0] > 180 || center[1] < -15 || center[1] > 72) return { error: "A valid study location is required." };
  let geometry: ParcelGeometry, radius: number | null = null;
  if (site.polygon !== undefined) {
    if (!validParcelGeometry(site.polygon)) return { error: "The drawn study area is not a valid polygon." };
    geometry = site.polygon;
    const area = parcelMetrics(geometry).areaMeters2;
    if (area > SITE_MAX_AREA) return { error: "Draw a study area under 25 km², or use a radius." };
  } else {
    radius = Number(site.radiusMeters ?? SITE_DEFAULT_RADIUS);
    if (!(SITE_RADII as readonly number[]).includes(radius)) return { error: `Choose a radius of ${SITE_RADII.join(", ")} m.` };
    geometry = circlePolygon(center, radius);
  }
  const where = await locateSite(center, signal);
  const key = site.polygon !== undefined ? `site:poly:${createHash("sha256").update(JSON.stringify(geometry)).digest("hex").slice(0, 16)}` : `site:${center[0].toFixed(5)},${center[1].toFixed(5)}:${radius}`;
  return { key, geometry, study: { center, radiusMeters: radius, drawn: site.polygon !== undefined, areaSquareMeters: Math.round(parcelMetrics(geometry).areaMeters2), parish: where.stateFips === "22" && where.county ? where.county : null, state: where.state } };
}
const inColoradoBox = ([w, s, e, n]: number[]) => e >= -109.06 && w <= -102.04 && n >= 36.99 && s <= 41.01;

export async function POST(request: NextRequest) {
  let body: { parcelKey?: string; geometry?: unknown; site?: SiteRequest; retryGroups?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid parcel inspection request." }, { status: 400 }); }
  if (body.retryGroups !== undefined && (!Array.isArray(body.retryGroups) || !body.retryGroups.length || body.retryGroups.length > 32 || body.retryGroups.some((id) => typeof id !== "string" || !RETRY_IDS.has(id)))) return NextResponse.json({ error: "Retry only named, connected parcel sources." }, { status: 400 });
  const retryGroups = body.retryGroups === undefined ? undefined : Array.from(new Set(body.retryGroups as string[])).sort();
  let parcelKey: string, geometry: ParcelGeometry | null, site: SiteStudy | undefined;
  if (body.site && typeof body.site === "object") {
    const study = await siteStudy(body.site, request.signal);
    if ("error" in study) return NextResponse.json({ error: study.error }, { status: 400 });
    ({ key: parcelKey, geometry, study: site } = study);
  } else {
    if (!PARCEL_KEY.test(body.parcelKey ?? "") || (body.geometry !== undefined && !validParcelGeometry(body.geometry)))
      return NextResponse.json({ error: "A valid selected parcel key is required." }, { status: 400 });
    parcelKey = body.parcelKey!;
    const withheld = laWithheld(parcelKey);
    if (withheld) return NextResponse.json({ error: withheld }, { status: 403 });
    try { geometry = await resolvedGeometry(parcelKey); }
    catch (error) { return NextResponse.json({ error: "The parcel source could not verify this boundary. Try again shortly.", issue: inspectionIssue(error), source: { label: "Authoritative parcel boundary service" } }, { status: 503 }); }
    if (!geometry) return NextResponse.json({ error: "The selected parcel was not found in its source." }, { status: 404 });
  }
  if (request.signal?.aborted) return NextResponse.json({ error: "Inspection cancelled." }, { status: 408 });
  const fingerprint = createHash("sha256").update(JSON.stringify(geometry)).digest("hex");
  const cacheKey = `${INSPECTION_VERSION}:${parcelKey}:${fingerprint}:${Array.from(laPreviewSources()).sort().join(",")}${retryGroups ? `:retry:${retryGroups.join(",")}` : ""}`;
  const stream = /application\/x-ndjson/.test(request.headers?.get?.("accept") ?? "");
  const cached = reportCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return stream ? ndjson([{ type: "report", report: cached.report }]) : NextResponse.json(cached.report, { headers: { "Cache-Control": "private, max-age=0" } });
  let flight = reportsInFlight.get(cacheKey);
  if (!flight) {
    const controller = new AbortController();
    const made: Flight = { promise: null!, controller, users: 0, groups: [], listeners: new Set() };
    made.promise = buildReport(cacheKey, parcelKey, geometry, controller.signal, { site, retryGroups, onGroup: (group) => { made.groups.push(group); made.listeners.forEach((listener) => listener(group)); } }).finally(() => reportsInFlight.delete(cacheKey));
    flight = made;
    reportsInFlight.set(cacheKey, flight);
  }
  flight.users++;
  const current = flight;
  let released = false;
  const release = () => { if (released) return; released = true; current.users--; if (current.users === 0 && reportsInFlight.get(cacheKey) === current) current.controller.abort(); };
  if (stream) return streamReport(current, { parcelKey, geometry, site }, release, request.signal);
  try {
    const report = await waitForReport(current.promise, request.signal);
    return NextResponse.json(report, { headers: { "Cache-Control": "private, max-age=0" } });
  } catch {
    return NextResponse.json({ error: request.signal?.aborted ? "Inspection cancelled." : "Parcel inspection failed." }, { status: request.signal?.aborted ? 408 : 503 });
  } finally { release(); }
}

type Flight = { promise: Promise<ParcelInspectionReport>; controller: AbortController; users: number; groups: InspectionGroup[]; listeners: Set<(group: InspectionGroup) => void> };
const ndjson = (lines: unknown[]) => new Response(lines.map((line) => `${JSON.stringify(line)}\n`).join(""), { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "private, max-age=0" } });
/** Progressive results: a start line, one line per group as it answers, then the full report (or an error line). */
function streamReport(flight: Flight, head: { parcelKey: string; geometry: ParcelGeometry; site?: SiteStudy }, release: () => void, signal: AbortSignal) {
  const encoder = new TextEncoder();
  let listener: ((group: InspectionGroup) => void) | null = null;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      let open = true;
      const send = (line: unknown) => { if (open) { try { controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`)); } catch { open = false; } } };
      const finish = () => { if (!open) return; open = false; if (listener) flight.listeners.delete(listener); release(); try { controller.close(); } catch { /* already closed */ } };
      send({ type: "start", ...head });
      for (const group of flight.groups) send({ type: "group", group });
      listener = (group) => send({ type: "group", group });
      flight.listeners.add(listener);
      signal.addEventListener("abort", finish, { once: true });
      flight.promise.then((report) => send({ type: "report", report }), () => send({ type: "error", error: "Parcel inspection failed." })).finally(finish);
    },
    cancel() { if (listener) flight.listeners.delete(listener); release(); },
  });
  return new Response(body, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "private, max-age=0", "X-Accel-Buffering": "no" } });
}

async function buildReport(cacheKey: string, parcelKey: string, geometry: ParcelGeometry, requestSignal: AbortSignal, { site, retryGroups, onGroup }: { site?: SiteStudy; retryGroups?: string[]; onGroup?: (group: InspectionGroup) => void } = {}): Promise<ParcelInspectionReport> {
  const isColorado = site ? inColoradoBox(parcelBounds(geometry)) : parcelKey.startsWith("co:");
  // Louisiana groups: Louisiana parish parcels, and site studies located in Louisiana (Census county, else the parish boxes).
  const isLouisiana = site ? site.state === "Louisiana" || (!site.state && inLouisianaBox(site.center)) : isLaKey(parcelKey);
  const isUtah = site ? site.state === "Utah" : parcelKey.startsWith("ut:");
  // Groups stop at the shared budget; the caller's cancel still stops everything.
  const signal = AbortSignal.any([requestSignal, AbortSignal.timeout(INSPECTION_BUDGET_MS)]);
  const jobs: { ids: string[]; run: () => Promise<InspectionGroup | InspectionGroup[]> }[] = [
    ...(Object.keys(PROVIDER_POLICY) as SourceId[]).map((id) => ({ ids: [id], run: () => landGroup(id, geometry, isColorado, signal) })),
    { ids: ["karst"], run: () => karstGroup(geometry, signal) },
    { ids: ["mines"], run: () => mineGroup(geometry, signal) },
    { ids: ["undermined-areas"], run: () => underminedGroup(geometry, parcelKey, signal) },
    { ids: ["colorado-aml"], run: () => coloradoAmlGroup(geometry, parcelKey, signal) },
    { ids: ["survey-control"], run: () => surveyControlGroup(geometry, signal) },
    { ids: ["groundwater-sites"], run: () => groundwaterSitesGroup(geometry, signal) },
    { ids: ["colorado-local-roads"], run: () => coloradoLocalRoadGroup(geometry, parcelKey, signal) },
    { ids: ["colorado-bridges"], run: () => coloradoBridgeGroup(geometry, parcelKey, signal) },
    { ids: ["denver-storm"], run: () => denverStormGroup(geometry, parcelKey, signal) },
    { ids: ["colorado-tanks"], run: () => coloradoTankGroup(geometry, parcelKey, signal) },
    { ids: ["oil-gas-wells"], run: () => coloradoWellsGroup(geometry, parcelKey, signal) },
    { ids: ["florida-subsidence"], run: () => floridaSubsidenceGroup(geometry, parcelKey, signal) },
    { ids: ["structures"], run: () => structuresGroup(geometry, signal) },
    { ids: ["expansive-soils"], run: () => expansiveSoilsGroup(geometry, signal) },
    { ids: ["wildfire-hazard"], run: () => wildfireGroup(geometry, signal) },
    { ids: ["colorado-districts"], run: () => coloradoDistrictsGroup(geometry, parcelKey, signal) },
    { ids: ["schools"], run: () => schoolsGroup(geometry, signal) },
    { ids: LOCAL_GROUPS.map((group) => group.id), run: () => localGisGroups(geometry, parcelKey, signal, retryGroups) },
    // Louisiana only: other states' reports are unchanged.
    ...(isLouisiana ? [{ ids: LA_GROUP_IDS, run: () => Promise.all([...louisianaGroups(geometry, signal, !!site), nfipTractGroup(geometry, signal)]) }] : []),
    // Utah: UDOT bridges and traffic, UGS landslides, and the national federal groups first built for Louisiana.
    ...(isUtah ? [{ ids: [...UTAH_GROUP_IDS, ...FEDERAL_GROUP_IDS], run: () => Promise.all([...utahGroups(geometry, signal), ...federalArcGroups(geometry, signal)]) }] : []),
  ];
  const selected = retryGroups ? jobs.filter((job) => job.ids.some((id) => retryGroups.includes(id))) : jobs;
  // Each group is streamed (onGroup) the moment it answers, with its own wall time.
  const timed = (job: (typeof jobs)[number]) => { const start = Date.now(); return job.run().then((result) => (Array.isArray(result) ? result : [result])
    .filter((group) => !retryGroups || retryGroups.includes(group.id))
    .map((group) => { const done = { ...group, elapsedMs: group.elapsedMs ?? Date.now() - start }; onGroup?.(done); return done; })); };
  const groups = (await Promise.all(selected.map(timed))).flat();
  const checkedAt = new Date().toISOString();
  const geometrySource = site ? site.drawn ? "Your drawn study area; not a parcel boundary" : `A ${site.radiusMeters?.toLocaleString("en-US")} m radius around the selected location; not a parcel boundary` : "Authoritative parcel layer; full-resolution feature";
  const report: ParcelInspectionReport = { parcelKey, geometry, geometrySource, checkedAt, requestedGroups: retryGroups, ...(site ? { site } : {}), groups: [...groups, ...(retryGroups ? [] : unqueriedUtilityGroups())].map((group) => ({ ...group, checkedAt, coverage: group.status === "outside_coverage" ? "outside" : "unknown" })) };
  if (!retryGroups && !signal.aborted && groups.every((group) => !["unavailable", "source_error", "partial"].includes(group.status))) {
    if (reportCache.size >= 12) reportCache.delete(reportCache.keys().next().value!);
    reportCache.set(cacheKey, { expires: Date.now() + 3 * 60 * 1000, report });
  }
  return report;
}
