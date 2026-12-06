"use client";
import { useSafetySnapshot } from "./use-safety-snapshot";
import { SafetySnapshotView } from "./SafetySnapshotView";
import { WelcomeDialog } from "./WelcomeDialog";


import type { RecentMonths } from "./recent-sales";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import maplibregl, { type Map as MlMap } from "maplibre-gl";
import { Activity, ArrowLeft, Loader2, ArrowRight, CarFront, Check, ChevronDown, CircleHelp, Crosshair, Download, Droplets, Eraser, Factory, Layers3, Leaf, MapPin, MapPinned, Minus, Moon, Mountain, Plus, RotateCcw, Route, Search, Satellite, Sprout, Sun, Undo2, Users, Waves, X } from "lucide-react";
import { AtlasMap } from "@/components/atlas/AtlasMap";
import { useAtlasTheme } from "@/components/atlas/Hud";
import type { AtlasLayer, Basemap } from "@/components/atlas/types";
import { areaSquareMeters, lengthMeters, shapeCenter, shapeGeoJSON, validShape, type AnalysisShape, type Coord, type ShapeKind } from "./geometry";
import { useMunicipalSafety } from "./use-municipal-safety";
import type { CrimeCategory } from "./municipal-safety";
import { LAND_LAYERS, LAND_OVERLAYS } from "./layers";
import { COMMUNITY_SAFETY_LAYERS } from "./community-safety-layers";
import { CommunitySafetyFilters, SafetyMapLegend } from "./CommunitySafetyFilters";
import { useCommunitySafety } from "./use-community-safety";
import type { SafetyPeriod } from "./safety-history";
import { MARKET_LAYERS, PARCEL_VALUE_LAYER, type MarketLayerId } from "./market-layers";
import { MapInspection, type LaDistressSelection, type SiteSelection } from "./MapInspection";
import { DistressedPropertiesControl, LA_DISTRESS_LAYER, LA_DISTRESS_MIN_ZOOM, SITE_STUDY_LAYER, type LaDistressSourceState } from "./LouisianaDistress";
import { LA_DISTRESS_CATEGORY_IDS, laDistressGeoJSON, type LaDistressCategory, type LaDistressRecord } from "./louisiana-distress";
import { streamInspection, type InspectionRequest } from "./inspection-stream";
import { parcelFocusBounds, parcelFocusPadding } from "./parcel-focus";
import type { ComparableMapTarget } from "./comparable-map";
import { mergeInspectionRetry } from "./inspection-recovery";
import { DistressPanel } from "./DistressPanel";
import { filterDistressTracking } from "./distress-monitor";
import { useDistress } from "./use-distress";
import { distressBoundaries, distressGeoJSON, filterDistress, type DistressFilters, type DistressRecord } from "./distress";
import { PARCEL_INSPECTION_GROUPS, SITE_DEFAULT_RADIUS, circlePolygon, pointInParcel, pointToParcelMeters, type ParcelFinding, type ParcelGeometry, type ParcelInspectionReport } from "./parcel-inspection";
import { MapKey } from "./MapKey";
import { appliesToState, roughState, stateAt, type ViewState } from "./view-state";
import { focusGeoJSON, type FocusScope } from "./report-focus";
import { registeredParcelSource, type ParcelRecord } from "./parcel-sources";
import { LA_LIVE_PARISHES, LA_PARISHES, laStatusNote } from "./louisiana-parishes";
import type { ParcelDetail } from "./parcel-detail";
import type { FatalCrash } from "./crash";
import type { EpaFacility } from "./facility";
import type { WellInfo } from "./ecmc-wells";
import { downloadReport } from "./export-report";
import { EvidenceSummary, TerrainCard } from "./SiteAnalysis";
import type { Facility, Finding, Report, FeatureSet, Parcel, Road, TerrainResult } from "./report-types";

const MARKET_LAYER_IDS = Object.keys(MARKET_LAYERS) as MarketLayerId[];
const isMarketLayer = (id: string): id is MarketLayerId => id in MARKET_LAYERS;
// Overlays with their own GeoJSON data; everything else is a raster answered by /identify.
// Layers drawn from our own GeoJSON, plus cached tile layers with no identify service, are skipped by the point identify.
const VECTOR_OVERLAYS = new Set<string>(["soils", "parcels", "parcel-value", "parcel-vacant", "crashes", "facilities", "comps", "recent-sales", "permits", "land-status", "underground", "wildfire-wui", "oil-gas-wells", "distress", ...MARKET_LAYER_IDS]);
// Presentation order only; LAND_OVERLAYS retains its map rendering order.
const FILTER_SECTIONS = [
  { id: "property", title: "Property & opportunities", description: "Parcels, vacant land and distressed property", layers: ["parcels", "parcel-vacant", "distress"] },
  { id: "sales", title: "Sales & construction", description: "Recent sales, comparables and building activity", layers: ["recent-sales", "comps", "permits", "market-permits"] },
  { id: "market", title: "Market & values", description: "Property values, rents and market trends", layers: ["parcel-value", "market-value", "market-rent", "market-trend", "market-hmda", "market-dom", "market-price-cuts"] },
  { id: "environment", title: "Environmental risks", description: "Flooding, wetlands, wildfire and facilities", layers: ["flood", "wetlands", "waterways", "wildfire-wui", "faults", "facilities"] },
  { id: "land", title: "Land & terrain", description: "Soils, contours, ownership and underground", layers: ["soils", "contours", "land-status", "underground"] },
  { id: "infrastructure", title: "Roads & infrastructure", description: "Highways, crash records and oil or gas wells", layers: ["roads", "crashes", "oil-gas-wells"] },
] as const satisfies readonly { id: string; title: string; description: string; layers: readonly (typeof LAND_OVERLAYS[number]["id"])[] }[];
/** Small floating notice while parcel boundaries load: spinner, elapsed seconds, and the slow-state note when there is one. */
function ParcelLoadingPopup({ status }: { status: string }) {
  const [seconds, setSeconds] = useState(0);
  // Quick loads finish before the notice would appear, so it never flashes.
  const [shown, setShown] = useState(false);
  useEffect(() => { const id = setTimeout(() => setShown(true), 500); return () => clearTimeout(id); }, []);
  // Phones: the controls fill the top of the screen, so the notice sits just below them instead of over the search box.
  const [below, setBelow] = useState<number | null>(null);
  useEffect(() => {
    const place = () => { const panel = document.getElementById("li-map-controls")?.getBoundingClientRect(); setBelow(window.innerWidth < 768 && panel ? Math.round(panel.bottom + 10) : null); };
    const started = Date.now(); place();
    const id = setInterval(() => { setSeconds(Math.floor((Date.now() - started) / 1000)); place(); }, 1000);
    return () => clearInterval(id);
  }, []);
  const note = status.replace(/^Loading public parcel boundaries…\s*/, "");
  if (!shown) return null;
  return <div role="status" aria-live="polite" style={below != null ? { top: below } : undefined} className="li-parcel-loading pointer-events-none absolute left-1/2 top-4 z-30 w-max max-w-[min(340px,calc(100vw-32px))] -translate-x-1/2 rounded-2xl border border-cyan-300/30 li-panel bg-slate-950/90 px-3.5 py-2 text-white shadow-2xl backdrop-blur-xl">
    <div className="flex items-center gap-2.5">
      <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin text-cyan-300 motion-reduce:animate-none" />
      <span className="text-xs font-semibold">Loading parcels…</span>
      {seconds >= 3 && <span className="font-mono text-[10px] tabular-nums text-slate-400">{seconds}s</span>}
    </div>
    {note && <p className="mt-1 pl-[26px] text-[10px] leading-snug text-slate-300">{note}</p>}
  </div>;
}

const EMPTY_COLLECTION: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

type Mode = "browse" | "road" | "site" | ShapeKind;
type SearchResult = { label: string; detail?: string; provider?: string; precisionType?: "address" | "street" | "place" | "coordinate"; center: Coord };
type SoilSelection = { kind: "soil"; point: Coord; properties: Record<string, string | number | null> };
type ParcelSelection = { kind: "parcel"; point: Coord; properties: ParcelRecord & { parcelKey: string } };
type CrashSelection = { kind: "crash"; point: Coord; properties: FatalCrash };
type FacilitySelection = { kind: "facility"; point: Coord; properties: EpaFacility };
type WellSelection = { kind: "well"; point: Coord; properties: WellInfo | null; error?: string };
type OverlaySelection = { kind: "overlay"; results: { id: string; label: string; url: string; status: string; features: Record<string, unknown>[] }[] };
type Inspection = SoilSelection | ParcelSelection | CrashSelection | FacilitySelection | WellSelection | OverlaySelection | SiteSelection | LaDistressSelection;
/** Louisiana parish boxes (a cheap prefilter; the server confirms the state and parish from the Census). */
const inLouisiana = ([lng, lat]: Coord) => LA_PARISHES.some(({ bbox }) => lng >= bbox[0] && lng <= bbox[2] && lat >= bbox[1] && lat <= bbox[3]);
const siteKey = (point: Coord, radius: number, polygon?: ParcelGeometry) => polygon && polygon.type === "Polygon" ? `site:poly:${polygon.coordinates[0].map((p) => p.map((v) => v.toFixed(6)).join(",")).join(";")}` : `site:${point[0].toFixed(5)},${point[1].toFixed(5)}:${radius}`;
type SoilComponent = { name: string; percentage: number | null; hydric: string; drainage: string; classification: string; slopePercent: number | null };

const DRAW_LAYER: AtlasLayer = {
  id: "study-shape", label: "Study shape", group: "Analysis", citation: { label: "Your drawing", href: "#" },
  install(map) {
    map.addSource("study-shape-source", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addLayer({ id: "study-shape-fill", type: "fill", source: "study-shape-source", paint: { "fill-color": "#06b6d4", "fill-opacity": 0.2 } });
    map.addLayer({ id: "study-shape-line", type: "line", source: "study-shape-source", paint: { "line-color": "#22d3ee", "line-width": 3, "line-opacity": 0.95 } });
    return ["study-shape-fill", "study-shape-line"];
  },
};

const FOCUS_LAYER: AtlasLayer = {
  id: "report-focus", label: "Report focus", group: "Analysis", citation: { label: "Your study boundary", href: "#" },
  install(map) {
    map.addSource("report-focus-source", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addLayer({ id: "report-focus-fill", type: "fill", source: "report-focus-source", paint: { "fill-color": "#facc15", "fill-opacity": 0.2 } });
    map.addLayer({ id: "report-focus-halo", type: "line", source: "report-focus-source", paint: { "line-color": "#0f172a", "line-width": 5, "line-opacity": 0.75 } });
    map.addLayer({ id: "report-focus-line", type: "line", source: "report-focus-source", paint: { "line-color": "#facc15", "line-width": 3, "line-dasharray": [2, 1] } });
    return ["report-focus-fill", "report-focus-halo", "report-focus-line"];
  },
};

// Parcel inspection sources start hidden on the map; the user turns them on per source or discipline (or by tapping a record).
const findingShown = (visible: Record<string, boolean>, id: string) => visible[`parcel-inspection-${id}`] ?? false;
/** Parcels kept across pans (most recently loaded last); about two dense city views. */
const PARCEL_CACHE_LIMIT = 9000;

const INSPECTION_LAYERS: AtlasLayer[] = PARCEL_INSPECTION_GROUPS.map((group) => ({
  id: `parcel-inspection-${group.id}`, label: group.label, group: "Parcel findings", citation: { label: "Source details in Map Inspection", href: "#" },
  clickable: [`parcel-inspection-${group.id}-source-point`, `parcel-inspection-${group.id}-source-line`, `parcel-inspection-${group.id}-source-fill`],
  hoverLabel: (feature) => `${group.label}: ${String(feature.properties?.name ?? "mapped feature")}`,
  install(map) {
    const source = `parcel-inspection-${group.id}-source`;
    map.addSource(source, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    const fill = `${source}-fill`, line = `${source}-line`, point = `${source}-point`;
    map.addLayer({ id: fill, type: "fill", source, filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": group.color, "fill-opacity": 0.24 } });
    map.addLayer({ id: line, type: "line", source, filter: ["in", ["geometry-type"], ["literal", ["LineString", "Polygon"]]], paint: { "line-color": group.color, "line-width": 3, "line-opacity": 0.95 } });
    map.addLayer({ id: point, type: "circle", source, filter: ["==", ["geometry-type"], "Point"], paint: { "circle-color": group.color, "circle-radius": 6, "circle-stroke-color": "#0f172a", "circle-stroke-width": 2 } });
    return [fill, line, point];
  },
}));
const INSPECTION_SELECTED_LAYER: AtlasLayer = {
  id: "parcel-inspection-selected", label: "Selected finding", group: "Parcel findings", citation: { label: "Source details in Map Inspection", href: "#" },
  install(map) {
    const source = "parcel-inspection-selected-source";
    map.addSource(source, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addLayer({ id: `${source}-line`, type: "line", source, filter: ["in", ["geometry-type"], ["literal", ["LineString", "Polygon"]]], paint: { "line-color": "#fff", "line-width": 5, "line-opacity": 0.9 } });
    map.addLayer({ id: `${source}-point`, type: "circle", source, filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 10, "circle-color": "#fff", "circle-opacity": 0.15, "circle-stroke-color": "#fff", "circle-stroke-width": 2 } });
    return [`${source}-line`, `${source}-point`];
  },
};

// Inspect comes first and is the default; a search result still drops a pin and opens its report.
const TOOL = [
  { id: "area" as const, label: "Area", icon: Crosshair, hint: "Click around a site or study area" },
];

/** Map-control icon buttons: compact on desktop, a 44px touch target on phones. */
const ICON_BUTTON = "inline-flex items-center justify-center rounded-lg p-2 max-md:h-11 max-md:w-11";
/** Tool buttons in the controls grid get the same phone touch height. */
const TOOL_BUTTON = "flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors max-md:min-h-11 max-md:shrink-0 max-md:gap-1.5 max-md:whitespace-nowrap";

/** Phones: how far the map controls reach down and the inspector sheet reaches up, measured, for parcel framing. */
function phoneCover() {
  if (window.innerWidth >= 768) return undefined;
  const controls = document.getElementById("li-map-controls")?.getBoundingClientRect();
  const element = document.querySelector<HTMLElement>(".li-sheet"), sheet = element?.getBoundingClientRect();
  // A full-screen sheet hides the map until it is dragged down to half, so frame for the half-height sheet.
  const halfSheet = Math.round(window.innerHeight * 0.6);
  return { top: controls?.bottom ?? 0, bottom: !sheet || element?.dataset.sheet === "full" ? halfSheet : window.innerHeight - sheet.top };
}

const formatLength = (meters: number) => meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters).toLocaleString()} m`;
const formatArea = (squareMeters: number) => squareMeters >= 1000000 ? `${(squareMeters / 1000000).toFixed(2)} km²` : `${Math.round(squareMeters).toLocaleString()} m²`;

export default function LandApp() {
  const dark = useAtlasTheme();
  const { setTheme } = useTheme();
  const [map, setMap] = useState<MlMap | null>(null);
  const [showWelcome, setShowWelcome] = useState(true);
  const addressSearchController = useRef<AbortController | null>(null);
  const addressSearchTimeout = useRef<number | null>(null);
  const keyboardVertex = useRef<number | null>(null);
  const identifyController = useRef<AbortController | null>(null);
  const addressParcelController = useRef<AbortController | null>(null);
  const refreshReport = useRef(false);
  const refreshTerrain = useRef(false);
  const [mode, setMode] = useState<Mode>("browse");
  const [shape, setShape] = useState<AnalysisShape | null>(null);
  const [complete, setComplete] = useState(false);
  const [basemap, setBasemap] = useState<Basemap>("map");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const selectedAddressValue = useRef<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [flyTo, setFlyTo] = useState<{ center: Coord; zoom: number; nonce: number } | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [reportError, setReportError] = useState("");
  const [reporting, setReporting] = useState(false);
  const [reportNonce, setReportNonce] = useState(0);
  const [showReport, setShowReport] = useState(true);
  const [terrain, setTerrain] = useState<TerrainResult | null>(null);
  const [terrainError, setTerrainError] = useState("");
  const [terrainLoading, setTerrainLoading] = useState(false);
  const [terrainNonce, setTerrainNonce] = useState(0);
  const [showLayers, setShowLayers] = useState(false);
  const [showKey, setShowKey] = useState(true);
  // Phones (under 768px): the map key starts closed, and the search/tools panel folds to its title bar while a sheet is open.
  // Short screens (a phone on its side) keep the desktop layout but get the same closed-by-default, out-of-the-way key.
  const [isPhone, setIsPhone] = useState(false);
  const [isShort, setIsShort] = useState(false);
  const [controlsChoice, setControlsChoice] = useState<"auto" | "open" | "closed">("auto");
  useEffect(() => {
    const phone = window.matchMedia("(max-width: 767px)"), short = window.matchMedia("(max-height: 500px)");
    // Also when the window shrinks to phone size later (a rotated tablet, a resized browser), not only on first load.
    const update = () => { setIsPhone(phone.matches); setIsShort(short.matches); if (phone.matches || short.matches) setShowKey(false); };
    update();
    phone.addEventListener("change", update); short.addEventListener("change", update);
    return () => { phone.removeEventListener("change", update); short.removeEventListener("change", update); };
  }, []);
  const [showDistressPanel, setShowDistressPanel] = useState(false);
  const [distressToolsOpen, setDistressToolsOpen] = useState(false);
  const [distressFilters, setDistressFilters] = useState<DistressFilters>({ query: "", county: "", kind: "", state: "", from: "", to: "" });
  const [distressError, setDistressError] = useState("");
  const [distressSelecting, setDistressSelecting] = useState(false);
  const [visibleLayers, setVisibleLayers] = useState<Record<string, boolean>>({ "study-shape": true, "report-focus": true, "land-parcels": true, "land-comps": true });
  const safety = useCommunitySafety(map, visibleLayers);
  const [safetyPeriod, setSafetyPeriod] = useState<SafetyPeriod>("available");
  const [safetyYear, setSafetyYear] = useState(2024);
  const [soilData, setSoilData] = useState<GeoJSON.FeatureCollection>({ type: "FeatureCollection", features: [] });
  const [soilStatus, setSoilStatus] = useState("Zoom in to level 12 to see colored soil map units.");
  const [parcelData, setParcelData] = useState<GeoJSON.FeatureCollection>({ type: "FeatureCollection", features: [] });
  const parcelCache = useRef(new Map<string, GeoJSON.Feature>());
  // Areas whose parcels are already complete on the map, with the status shown for them: zooming or panning inside one
  // never fetches again (no spinner). Survives layer toggles; cleared whenever cached parcels are dropped.
  const parcelDense = useRef(false);
  const parcelCoverage = useRef<{ box: [number, number, number, number]; status: string; at: number; viewArea: number; limited: boolean; ttl?: number }[]>([]);
  const [selectedParcel, setSelectedParcel] = useState<GeoJSON.Feature | null>(null);
  const [parcelInspection, setParcelInspection] = useState<ParcelInspectionReport | null>(null);
  const [parcelInspectionLoading, setParcelInspectionLoading] = useState(false);
  const [parcelInspectionError, setParcelInspectionError] = useState("");
  const inspectionRetryController = useRef<AbortController | null>(null);
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [parcelStatus, setParcelStatus] = useState("Zoom in to level 14 to see parcel boundaries in connected states.");
  const [crashData, setCrashData] = useState<GeoJSON.FeatureCollection>({ type: "FeatureCollection", features: [] });
  const [crashStatus, setCrashStatus] = useState("Zoom in to level 8 to see the selected annual fatal crash points.");
  const [facilityData, setFacilityData] = useState<GeoJSON.FeatureCollection>({ type: "FeatureCollection", features: [] });
  const [facilityStatus, setFacilityStatus] = useState("Zoom in to level 10 to see EPA regulated facilities.");
  const [marketData, setMarketData] = useState<GeoJSON.FeatureCollection>({ type: "FeatureCollection", features: [] });
  const [marketStatus, setMarketStatus] = useState("");
  const [recentData, setRecentData] = useState<GeoJSON.FeatureCollection>({ type: "FeatureCollection", features: [] });
  const [recentStatus, setRecentStatus] = useState("");
  const [recentMonths, setRecentMonths] = useState<RecentMonths>(12);
  const [permitsData, setPermitsData] = useState<GeoJSON.FeatureCollection>({ type: "FeatureCollection", features: [] });
  const [permitsStatus, setPermitsStatus] = useState("");
  const [undergroundData, setUndergroundData] = useState<GeoJSON.FeatureCollection>({ type: "FeatureCollection", features: [] });
  const [undergroundStatus, setUndergroundStatus] = useState("");
  // Comparable-sale markers for the selected parcel, set by Map Inspection once its comparables are loaded.
  const [comparablePreview, setComparablePreview] = useState<ComparableMapTarget | null>(null);
  const focusOrigin = useRef<{ inspection: Extract<Inspection, { kind: "parcel" }>; feature: GeoJSON.Feature | null } | null>(null);
  const frameParcelRef = useRef<() => void>(() => {});
  const [compsData, setCompsData] = useState<GeoJSON.FeatureCollection>({ type: "FeatureCollection", features: [] });
  const activeMarket = MARKET_LAYER_IDS.find((id) => visibleLayers[`land-${id}`]) ?? null;
  const [reportFocus, setReportFocus] = useState<keyof Report | null>(null);
  const [focusScope, setFocusScope] = useState<FocusScope>("inside");
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [inspectionLoading, setInspectionLoading] = useState(false);
  const [propertyDetailResult, setPropertyDetailResult] = useState<{ key: string; detail: ParcelDetail } | null>(null);
  const [propertyLoading, setPropertyLoading] = useState(false);
  const [propertyError, setPropertyError] = useState("");
  const [soilComponents, setSoilComponents] = useState<SoilComponent[] | null>(null);
  const [soilDetailError, setSoilDetailError] = useState("");
  const [siteRadius, setSiteRadius] = useState<number>(SITE_DEFAULT_RADIUS);
  const [laDistressVisible, setLaDistressVisible] = useState<Partial<Record<LaDistressCategory, boolean>>>({});
  const [laDistressOpen, setLaDistressOpen] = useState(false);
  const [laDistressRecords, setLaDistressRecords] = useState<LaDistressRecord[]>([]);
  const [laDistressSources, setLaDistressSources] = useState<LaDistressSourceState[]>([]);
  const [laDistressStatus, setLaDistressStatus] = useState("");
  const inspectionRef = useRef<Inspection | null>(null);
  inspectionRef.current = inspection;
  const laDistressKey = LA_DISTRESS_CATEGORY_IDS.filter((id) => laDistressVisible[id]).join(",");
  const laSelectedId = inspection?.kind === "la-distress" ? inspection.record.id : "";
  const laDistressMapData = useMemo(() => laDistressGeoJSON(laDistressRecords, laDistressVisible, laSelectedId), [laDistressRecords, laDistressVisible, laSelectedId]);
  const laDistressById = useMemo(() => new Map(laDistressRecords.map((record) => [record.id, record])), [laDistressRecords]);
  const laDistressCounts = useMemo(() => { const counts: Partial<Record<LaDistressCategory, number>> = {}; for (const r of laDistressRecords) counts[r.category] = (counts[r.category] ?? 0) + 1; return counts; }, [laDistressRecords]);
  const distress = useDistress(!!visibleLayers["land-distress"] || inspection?.kind === "parcel");
  const deferredDistressFilters = useDeferredValue(distressFilters);
  const distressRows = useMemo(() => filterDistressTracking(filterDistress(distress.rows, deferredDistressFilters, distress.clock), deferredDistressFilters.monitoring, distress.monitor, distress.clock), [distress.rows, deferredDistressFilters, distress.clock, distress.monitor]);
  const distressSelectedProperty = String(selectedParcel?.properties?.propertyId || "");
  const distressMapData = useMemo(() => distressGeoJSON(distressRows, distressSelectedProperty), [distressRows, distressSelectedProperty]);
  const distressParcelData = useMemo(() => distressBoundaries(distressRows, distressSelectedProperty), [distressRows, distressSelectedProperty]);
  useEffect(() => {
    if (!map || !distressFilters.inView) return;
    const update = () => { const b = map.getBounds(); setDistressFilters((f) => ({ ...f, bounds: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()] })); };
    map.on("moveend", update); update(); return () => { map.off("moveend", update); };
  }, [map, distressFilters.inView]);

  // The state at the map centre: federal layers show everywhere, state-specific layers and sections only for that state.
  const [viewState, setViewState] = useState<ViewState>(null);
  useEffect(() => {
    if (!map) return;
    let controller: AbortController | null = null, timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      const centre = map.getCenter(), at: [number, number] = [centre.lng, centre.lat];
      // Zoomed out past a state's scale, no single state is "in view".
      if (map.getZoom() < 5) { setViewState(null); return; }
      setViewState((current) => current ?? roughState(at));
      clearTimeout(timer); controller?.abort();
      timer = setTimeout(() => { controller = new AbortController(); stateAt(at, controller.signal).then(setViewState).catch(() => { if (!controller?.signal.aborted) setViewState(roughState(at)); }); }, 350);
    };
    map.on("moveend", update); update();
    return () => { map.off("moveend", update); clearTimeout(timer); controller?.abort(); };
  }, [map]);
  // Leaving a state switches its state-only layers off, so nothing from the previous state stays drawn or listed.
  // Only a move from one known state into a different known state counts: an unknown state (page load, lookup pending,
  // zoomed out, outside the U.S.) never switches anything off, and layers that also cover the new state stay on.
  const lastState = useRef<ViewState>(null);
  useEffect(() => {
    const previous = lastState.current;
    if (!viewState) return;
    lastState.current = viewState;
    if (!previous || previous === viewState) return;
    setVisibleLayers((current) => {
      const off = LAND_OVERLAYS.filter((layer) => current[`land-${layer.id}`] && appliesToState(layer, previous) && !appliesToState(layer, viewState)).map((layer) => `land-${layer.id}`);
      if (previous === "WA" && current["safety-crime"]) off.push("safety-crime");
      return off.length ? { ...current, ...Object.fromEntries(off.map((id) => [id, false])) } : current;
    });
    if (previous === "LA") setLaDistressVisible((current) => Object.values(current).some(Boolean) ? {} : current);
  }, [viewState]);

  const focusData = useMemo(() => shape && complete && reportFocus ? focusGeoJSON(shape, selectedParcel, focusScope) : { type: "FeatureCollection", features: [] } as GeoJSON.FeatureCollection, [shape, complete, reportFocus, selectedParcel, focusScope]);
  const studySafety=useSafetySnapshot(shape&&complete?shapeCenter(shape.points):null,null,"",shape?.kind==="pin"?"point":"study-area");
  const [crimeCategory,setCrimeCategory]=useState<CrimeCategory>("property");
  const [crimeYear,setCrimeYear]=useState(2025);
  const municipal=useMunicipalSafety(map,!!visibleLayers["safety-crime"],crimeCategory,crimeYear);
  const data = useMemo(() => {
    const currentInspection = inspection?.kind === "parcel" && parcelInspection?.parcelKey === inspection.properties.parcelKey && selectedParcel?.properties?.parcelKey === inspection.properties.parcelKey ? parcelInspection
      : inspection?.kind === "site" && parcelInspection?.parcelKey === inspection.key ? parcelInspection : null;
    const siteShape: GeoJSON.FeatureCollection = inspection?.kind === "site" ? { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: currentInspection?.geometry ?? inspection.polygon ?? circlePolygon(inspection.point, inspection.radiusMeters) }, { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: inspection.point } }] } : EMPTY_COLLECTION;
    const findingData = Object.fromEntries(PARCEL_INSPECTION_GROUPS.map((group) => [`parcel-inspection-${group.id}-source`, { type: "FeatureCollection", features: (currentInspection?.groups.find((item) => item.id === group.id)?.findings ?? []).map((finding) => ({ type: "Feature", id: finding.id, properties: { id: finding.id, name: finding.name }, geometry: finding.geometry })) } as GeoJSON.FeatureCollection]));
    const selectedFinding = currentInspection?.groups.filter((group) => findingShown(visibleLayers, group.id)).flatMap((group) => group.findings).find((finding) => finding.id === selectedFindingId);
    return { "site-study-source": siteShape, "la-distress-source": laDistressMapData, "safety-crime-source": municipal.collection, ...safety.data, "land-distress-source": distressMapData, "land-distress-parcels-source": distressParcelData, ...findingData, "parcel-inspection-selected-source": { type: "FeatureCollection", features: selectedFinding ? [{ type: "Feature", properties: {}, geometry: selectedFinding.geometry }] : [] } as GeoJSON.FeatureCollection, "study-shape-source": shape ? shapeGeoJSON(shape) : { type: "FeatureCollection", features: [] } as GeoJSON.FeatureCollection, "report-focus-source": focusData, "land-soils-source": soilData, "land-parcels-source": parcelData, "land-parcels-selected-source": { type: "FeatureCollection", features: selectedParcel ? [{ ...selectedParcel, geometry: currentInspection?.geometry ?? selectedParcel.geometry }] : [] } as GeoJSON.FeatureCollection, "land-crashes-source": crashData, "land-facilities-source": facilityData,
      // Only the active market overlay's source holds polygons; the others stay empty.
      ...Object.fromEntries(MARKET_LAYER_IDS.map((id) => [`land-${id}-source`, id === activeMarket ? marketData : EMPTY_COLLECTION])), "land-comps-source": { ...compsData, features: compsData.features.map((feature) => ({ ...feature, properties: { ...feature.properties, selected: !!comparablePreview && feature.properties?.compId === comparablePreview.id } })) }, "land-recent-sales-source": recentData, "land-permits-source": permitsData, "land-underground-source": undergroundData };
  }, [shape, soilData, parcelData, selectedParcel, crashData, facilityData, focusData, parcelInspection, selectedFindingId, visibleLayers, inspection, activeMarket, marketData, compsData, recentData, permitsData, undergroundData, distressMapData, distressParcelData, comparablePreview, safety.data, municipal.collection, laDistressMapData]);
  const onMapReady = useCallback((instance: MlMap) => {
    setMap(instance);
    // Development builds only: lets the headless browser checks find rendered markers. Never set in production.
    if (process.env.NODE_ENV === "development") (window as unknown as { __landIntelMap?: MlMap }).__landIntelMap = instance;
  }, []);

  const propertyKey = inspection?.kind === "parcel" ? inspection.properties.parcelKey : null;
  const parcelFocused = !!propertyKey;
  // While the address list is open the controls panel stops scrolling (overflow visible), so the list hangs below it unclipped.
  const suggestionsOpen = query.trim().length >= 4 && (searching || results.length > 0 || !!searchError);
  // Phones: fold the controls while an inspector or location-report sheet is open; the header's search button reopens them.
  const sheetOpen = !!inspection || inspectionLoading || (!!shape && complete && showReport);
  const controlsCollapsed = isPhone && (controlsChoice === "closed" || (controlsChoice === "auto" && sheetOpen));
  const inspectionId = !inspection ? null : inspection.kind === "parcel" ? inspection.properties.parcelKey : inspection.kind === "site" ? inspection.key : inspection.kind;
  useEffect(() => setControlsChoice("auto"), [inspectionId]);
  const focusedSelection = useRef({ inspection, selectedParcel });
  focusedSelection.current = { inspection, selectedParcel };
  useEffect(() => {
    setComparablePreview(null);
    if (inspection?.kind === "parcel") {
      if (!focusOrigin.current) focusOrigin.current = { inspection, feature: selectedParcel };
    } else {
      focusOrigin.current = null;
    }
  }, [propertyKey]);
  const previewComparable = useCallback((target: ComparableMapTarget) => {
    if (!map || !target.point || focusedSelection.current.inspection?.kind !== "parcel") return;
    setComparablePreview(target);
    setVisibleLayers((current) => ({ ...current, "land-comps": true }));
    map.stop();
    map.easeTo({ center: target.point, zoom: map.getZoom(), padding: parcelFocusPadding(window.innerWidth, window.innerHeight, phoneCover()), duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 500 });
  }, [map]);
  // "Back to selected property" appears only once the person has moved on from the property they first opened:
  // a comparable sale previewed on the map, or a second parcel picked while the first was open.
  const backAvailable = !!comparablePreview || (inspection?.kind === "parcel" && !!focusOrigin.current && focusOrigin.current.inspection.properties.parcelKey !== inspection.properties.parcelKey);
  const backToSelected = useCallback(() => {
    const origin = focusOrigin.current;
    setComparablePreview(null);
    if (!origin) return;
    if (focusedSelection.current.inspection?.kind === "parcel" && focusedSelection.current.inspection.properties.parcelKey === origin.inspection.properties.parcelKey) frameParcelRef.current();
    else { setSelectedParcel(origin.feature); setInspection(origin.inspection); setShowReport(false); }
  }, []);

  useEffect(() => {
    if (!map || !propertyKey) return;
    const originalPadding = { ...map.getPadding() };


    const frameParcel = () => {
      const { inspection: selected, selectedParcel: feature } = focusedSelection.current;
      if (selected?.kind !== "parcel") return;
      const geometry = feature?.properties?.parcelKey === propertyKey && (feature.geometry.type === "Polygon" || feature.geometry.type === "MultiPolygon") ? feature.geometry as ParcelGeometry : null;
      const bounds = parcelFocusBounds(geometry);
      const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 650;
      const padding = parcelFocusPadding(window.innerWidth, window.innerHeight, phoneCover());
      map.stop();
      if (bounds) map.fitBounds(bounds, { padding, maxZoom: 18.5, bearing: 0, pitch: 0, duration });
      else map.easeTo({ center: selected.point, zoom: 17, padding, bearing: 0, pitch: 0, duration });
    };
    frameParcelRef.current = frameParcel;
    frameParcel();
    return () => {
      frameParcelRef.current = () => {};
      map.stop(); map.setPadding(originalPadding);
    };
  }, [map, propertyKey]);

  // Selection is a research context, not a navigation mode. Filters remain untouched.
  useEffect(() => {
    if (!map) return;
    // Only a zoom the person makes (pinch, wheel, keys, or the zoom buttons) closes the inspector. The camera's own
    // flights pass through low zooms too: a search result found mid-flight must not be dropped (nor the flight stopped).
    const deselect = (event: { originalEvent?: unknown; userZoom?: boolean }) => {
      if (!event.originalEvent && !event.userZoom) return;
      const threshold = LAND_OVERLAYS.find(layer => layer.id === "parcels")!.minzoom;
      if (map.getZoom() >= threshold || focusedSelection.current.inspection?.kind !== "parcel") return;
      addressParcelController.current?.abort(); addressParcelController.current = null;
      identifyController.current?.abort(); inspectionRetryController.current?.abort();
      focusedSelection.current = { inspection: null, selectedParcel: null };
      focusOrigin.current = null;
      setInspection(null); setSelectedParcel(null); setSelectedFindingId(null);
      setParcelInspection(null); setComparablePreview(null); setCompsData(EMPTY_COLLECTION);
      setInspectionLoading(false); setDistressSelecting(false);
    };
    map.on("zoom", deselect);
    return () => { map.off("zoom", deselect); };
  }, [map]);

  // Parcel and site inspections stream group by group. A new selection aborts the old request, and every update is
  // keyed, so a late answer for an earlier selection can never replace the current one.
  const inspectionKey = propertyKey ?? (inspection?.kind === "site" ? inspection.key : null);
  useEffect(() => {
    setParcelInspection(null); setParcelInspectionError(""); setSelectedFindingId(null);
    const current = inspectionRef.current;
    let body: InspectionRequest | null = null;
    if (current?.kind === "parcel" && propertyKey && selectedParcel && (selectedParcel.geometry.type === "Polygon" || selectedParcel.geometry.type === "MultiPolygon")) body = { parcelKey: propertyKey };
    else if (current?.kind === "site" && current.key === inspectionKey) body = { site: { center: current.point, ...(current.polygon ? { polygon: current.polygon } : { radiusMeters: current.radiusMeters }) } };
    if (!inspectionKey || !body) { setParcelInspectionLoading(false); return; }
    const controller = new AbortController();
    setParcelInspectionLoading(true);
    streamInspection(body, inspectionKey, controller.signal, (report) => { if (!controller.signal.aborted) setParcelInspection(report); })
      .catch((error) => { if (!controller.signal.aborted) setParcelInspectionError(error.message || "The inspection failed."); })
      .finally(() => { if (!controller.signal.aborted) setParcelInspectionLoading(false); });
    return () => { controller.abort(); inspectionRetryController.current?.abort(); };
  }, [inspectionKey, propertyKey, selectedParcel]);
  /** Re-run named sources (or all) for the selected parcel or site; results merge into the current report. */
  const retryParcelInspection = useCallback(async (ids?: string[]) => {
    const current = inspectionRef.current;
    if (!inspectionKey || parcelInspectionLoading || !current) return;
    const base: InspectionRequest | null = current.kind === "parcel" && propertyKey ? { parcelKey: propertyKey } : current.kind === "site" ? { site: { center: current.point, ...(current.polygon ? { polygon: current.polygon } : { radiusMeters: current.radiusMeters }) } } : null;
    if (!base) return;
    inspectionRetryController.current?.abort();
    const controller = new AbortController(); inspectionRetryController.current = controller;
    setParcelInspectionLoading(true); setParcelInspectionError("");
    try {
      const response = await fetch("/api/land-intelligence/parcel-inspection", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...base, ...(ids?.length ? { retryGroups: ids } : {}) }), signal: controller.signal });
      const json = await response.json();
      if (!response.ok) throw new Error([json.error || "Source retry failed.", json.issue?.message].filter(Boolean).join(" "));
      if (controller.signal.aborted) return;
      const result = json as ParcelInspectionReport;
      if (!Array.isArray(result.groups)) throw new Error("The source retry returned an invalid report.");
      if (current.kind === "parcel" && result.parcelKey !== propertyKey) throw new Error("The source returned a different parcel. Results were not applied.");
      // Site reports are keyed on the client (the server echoes its own study key).
      const keyed = { ...result, parcelKey: inspectionKey };
      setParcelInspection((existing) => existing?.parcelKey === inspectionKey && ids?.length ? mergeInspectionRetry(existing, keyed, ids) : keyed);
    } catch (error) { if (!controller.signal.aborted) setParcelInspectionError(error instanceof Error ? error.message : "Source retry failed."); }
    finally { if (inspectionRetryController.current === controller && !controller.signal.aborted) setParcelInspectionLoading(false); }
  }, [inspectionKey, propertyKey, parcelInspectionLoading]);

  /** Close the right-hand report and clear the selection; map filters and layers stay as they are. */
  const clearSelection = useCallback(() => {
    setCompsData(EMPTY_COLLECTION); addressParcelController.current?.abort(); addressParcelController.current = null; identifyController.current?.abort(); inspectionRetryController.current?.abort();
    focusOrigin.current = null; setComparablePreview(null);
    setInspection(null); setSelectedParcel(null); setSelectedFindingId(null); setInspectionLoading(false);
  }, []);
  const siteRadiusRef = useRef(siteRadius);
  siteRadiusRef.current = siteRadius;
  /** Open a location-based site report (no parcel record) at a point, or for a drawn study area. */
  const openSite = useCallback((point: Coord, polygon?: ParcelGeometry, label?: string) => {
    addressParcelController.current?.abort(); addressParcelController.current = null; identifyController.current?.abort();
    setInspectionLoading(false); setSelectedParcel(null); setSelectedFindingId(null); setCompsData(EMPTY_COLLECTION);
    const radius = siteRadiusRef.current;
    setInspection({ kind: "site", key: siteKey(point, radius, polygon), point, radiusMeters: radius, polygon, label: label || (polygon ? "Drawn study area" : `Location ${point[1].toFixed(5)}, ${point[0].toFixed(5)}`) });
  }, []);
  const changeSiteRadius = useCallback((radius: number) => {
    setSiteRadius(radius);
    setInspection((current) => current?.kind === "site" && !current.polygon ? { ...current, radiusMeters: radius, key: siteKey(current.point, radius) } : current);
  }, []);
  // Zooming out past a selection's inspection scale closes it: site reports below zoom 8, distress records below 11.
  // Parcels follow the parcel-focus rule above (below the parcel layer's zoom).
  // The first seconds after a selection are ignored: the camera may still be flying to it from a lower zoom.
  const selectedAt = useRef(0);
  useEffect(() => { if (inspection) selectedAt.current = Date.now(); }, [inspection]);
  useEffect(() => {
    if (!map) return;
    const onZoom = () => {
      if (Date.now() - selectedAt.current < 3000) return;
      const current = inspectionRef.current, zoom = map.getZoom();
      const limit = current?.kind === "la-distress" ? LA_DISTRESS_MIN_ZOOM - 1 : current?.kind === "site" ? 8 : null;
      if (limit != null && zoom < limit) clearSelection();
    };
    map.on("zoomend", onZoom);
    return () => { map.off("zoomend", onZoom); };
  }, [map, clearSelection]);

  // Louisiana distressed-property markers for the view (live, per source, from zoom 12; no statewide download).
  useEffect(() => {
    if (!map) return;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const load = () => {
      controller?.abort();
      if (!laDistressKey) { setLaDistressRecords([]); setLaDistressSources([]); setLaDistressStatus(""); return; }
      if (map.getZoom() < LA_DISTRESS_MIN_ZOOM) { setLaDistressStatus(`Zoom in to level ${LA_DISTRESS_MIN_ZOOM} to load records for the view.`); return; }
      const b = map.getBounds(), box = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
      if (!LA_PARISHES.some(({ bbox }) => box[0] <= bbox[2] && box[2] >= bbox[0] && box[1] <= bbox[3] && box[3] >= bbox[1])) { setLaDistressRecords([]); setLaDistressSources([]); setLaDistressStatus("Distressed-property records are connected for Louisiana."); return; }
      if (box[2] - box[0] > 0.6 || box[3] - box[1] > 0.6) { setLaDistressStatus("Zoom in further to load records."); return; }
      const current = new AbortController(); controller = current;
      setLaDistressStatus("Loading distressed-property records…");
      fetch(`/api/land-intelligence/la-distress?bbox=${box.map((v) => v.toFixed(5)).join(",")}&categories=${laDistressKey}`, { signal: current.signal })
        .then(async (response) => { const json = await response.json(); if (!response.ok) throw new Error(json.error ?? "Distressed-property records unavailable."); return json as { records: LaDistressRecord[]; sources: LaDistressSourceState[] }; })
        .then((json) => {
          if (current.signal.aborted) return;
          setLaDistressRecords(json.records); setLaDistressSources(json.sources);
          const limited = json.sources.some((s) => s.status === "limited");
          setLaDistressStatus(json.sources.length ? `${json.records.length.toLocaleString("en-US")} record${json.records.length === 1 ? "" : "s"} in view${limited ? "; zoom in for every record" : ""}.` : "No government source publishes mapped records for these categories here.");
        })
        .catch((error) => { if (!current.signal.aborted) setLaDistressStatus(error.message); });
    };
    const schedule = () => { if (timer) clearTimeout(timer); timer = setTimeout(load, 300); };
    map.on("moveend", schedule); schedule();
    return () => { map.off("moveend", schedule); if (timer) clearTimeout(timer); controller?.abort(); };
  }, [map, laDistressKey]);
  useEffect(() => {
    setPropertyDetailResult(null);
    setPropertyError("");
    if (!propertyKey) { setPropertyLoading(false); return; }
    const controller = new AbortController();
    setPropertyLoading(true);
    fetch(`/api/land-intelligence/parcel-detail?key=${encodeURIComponent(propertyKey)}`, { signal: controller.signal })
      .then(async (response) => { const json = await response.json(); if (!response.ok) throw new Error(json.error || "Property record unavailable."); return json.detail as ParcelDetail; })
      .then((detail) => { if (!controller.signal.aborted) setPropertyDetailResult({ key: propertyKey, detail }); })
      .catch((error) => { if (!controller.signal.aborted) setPropertyError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setPropertyLoading(false); });
    return () => controller.abort();
  }, [propertyKey]);

  useEffect(() => {
    if (!map) return;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const loadSoils = () => {
      controller?.abort();
      if (!visibleLayers["land-soils"] || map.getZoom() < 12) {
        setSoilData({ type: "FeatureCollection", features: [] });
        setSoilStatus(visibleLayers["land-soils"] ? "Zoom in to level 12 to see colored soil map units." : "Soil layer is off.");
        return;
      }
      const bounds = map.getBounds();
      const coords = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
      if (coords[2] - coords[0] > 0.25 || coords[3] - coords[1] > 0.25) { setSoilStatus("Zoom in further to load individual soil polygons."); setSoilData({ type: "FeatureCollection", features: [] }); return; }
      const currentController = new AbortController();
      controller = currentController;
      setSoilStatus("Loading USDA soil polygons…");
      fetch(`/api/land-intelligence/soil-map?bbox=${coords.map((value) => value.toFixed(6)).join(",")}`, { signal: currentController.signal })
        .then(async (response) => { const json = await response.json(); if (!response.ok) throw new Error(json.error ?? "Soil polygons unavailable."); return json; })
        .then((json) => { setSoilData({ type: "FeatureCollection", features: json.features }); setSoilStatus(json.limited ? `${json.features.length} polygons shown. Zoom in for a complete view.` : `${json.features.length} mapped polygons · click one for details.`); })
        .catch((error) => { if (!currentController.signal.aborted) { setSoilData({ type: "FeatureCollection", features: [] }); setSoilStatus(error.message); } });
    };
    const schedule = () => { if (timer) clearTimeout(timer); timer = setTimeout(loadSoils, 180); };
    map.on("moveend", schedule);
    schedule();
    return () => { map.off("moveend", schedule); if (timer) clearTimeout(timer); controller?.abort(); };
  }, [map, visibleLayers]);

  useEffect(() => {
    if (!map) return;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const loadParcels = (retry = false) => {
      controller?.abort();
      if (!(visibleLayers["land-parcels"] || visibleLayers["land-parcel-value"] || visibleLayers["land-parcel-vacant"])) {
        parcelCache.current.clear();
        parcelCoverage.current = [];
        setParcelData({ type: "FeatureCollection", features: [] });
        setParcelStatus("Parcel layer is off.");
        return;
      }
      // Parcels already loaded stay on the map (the layers hide below zoom 14), so colors never blink out while panning.
      if (map.getZoom() < 14) { setParcelStatus("Zoom in to level 14 to see parcel boundaries in connected states."); return; }
      const bounds = map.getBounds();
      const coords = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
      if (coords[2] - coords[0] > 0.2 || coords[3] - coords[1] > 0.2) { setParcelStatus("Zoom in further to load individual parcels."); return; }
      // Already loaded here (a zoom in, or a pan within the margin loaded last time): nothing to fetch.
      // A view capped at the parcel limit still counts for pans and small zooms; zooming well in (to about a third of its
      // area) fetches once, so the closer view can be complete.
      const viewArea = (coords[2] - coords[0]) * (coords[3] - coords[1]);
      const covered = [...parcelCoverage.current].reverse().find((entry) => Date.now() - entry.at < (entry.ttl ?? 30 * 60_000) && coords[0] >= entry.box[0] && coords[1] >= entry.box[1] && coords[2] <= entry.box[2] && coords[3] <= entry.box[3] && (!entry.limited || viewArea >= entry.viewArea * 0.35));
      if (covered && !retry) { setParcelStatus(covered.status); return; }
      // Load a margin around the view (within the 0.2° request limit) so small pans and zooms out stay covered.
      const width = coords[2] - coords[0], height = coords[3] - coords[1];
      // A margin keeps small pans covered, except where the last answer was capped (dense city): there it would only slow
      // the load and still not be complete.
      const margin = parcelDense.current ? 0 : 0.3;
      const padX = Math.max(0, Math.min(width * margin, (0.19 - width) / 2)), padY = Math.max(0, Math.min(height * margin, (0.19 - height) / 2));
      const request: [number, number, number, number] = [coords[0] - padX, coords[1] - padY, coords[2] + padX, coords[3] + padY];
      const current = new AbortController();
      controller = current;
      // Florida's and Wisconsin's official statewide services are slow at times (no faster official copy exists).
      const slowState = roughState([(coords[0] + coords[2]) / 2, (coords[1] + coords[3]) / 2]);
      const slowNote = slowState === "FL" ? " Florida's state parcel server is slow at times; this can take up to 40 seconds." : slowState === "WI" ? " Wisconsin's state parcel server is slow at times; this can take up to 40 seconds." : "";
      setParcelStatus(`Loading public parcel boundaries…${slowNote}`);
      fetch(`/api/land-intelligence/parcel-map?bbox=${request.map((value) => value.toFixed(5)).join(",")}`, { signal: AbortSignal.any([current.signal, AbortSignal.timeout(45000)]) })
        .then(async (response) => { const json = await response.json(); if (!response.ok) throw Object.assign(new Error(json.error ?? "Parcel data unavailable."), { retryable: response.status >= 500 }); if (json.coverage === "unavailable") throw Object.assign(new Error("The public parcel source did not respond."), { retryable: json.retryable === true }); return json; })
        .then((json) => {
          if (current.signal.aborted) return;
          const cache = parcelCache.current;
          for (const feature of json.features as GeoJSON.Feature[]) {
            const key = String(feature.id ?? feature.properties?.parcelKey);
            const source = registeredParcelSource(key.split(":")[0]);
            if (source && feature.properties && !feature.properties.source) Object.assign(feature.properties, { source: source.source, sourceUrl: source.url });
            cache.delete(key); cache.set(key, feature);
          }
          let evicted = false;
          for (const key of Array.from(cache.keys())) { if (cache.size <= PARCEL_CACHE_LIMIT) break; cache.delete(key); evicted = true; }
          if (evicted) parcelCoverage.current = [];
          setParcelData({ type: "FeatureCollection", features: Array.from(cache.values()) });
          const parishes = laStatusNote(json.parishes);
          if (json.coverage === "outside" && parishes) { setParcelStatus(parishes); return; }
          const status = (json.coverage === "outside" ? `No parcel source connected here yet. CO, UT, WA, FL, NC, WI and ${LA_LIVE_PARISHES.length} Louisiana parishes are connected.` : json.coverage === "unavailable" ? "The public parcel source did not respond." : json.limited ? `${json.features.length} parcels shown · zoom in for a complete view.` : json.features.length === 0 ? `No polygon returned by ${json.sources.map((source: { state: string }) => source.state).join(", ")}; county coverage may have gaps.` : `${json.features.length.toLocaleString()} parcels from ${json.sources.map((source: { state: string }) => source.state).join(", ")} · click a boundary for details.${json.unavailable.length ? " Some sources did not respond." : ""}`) + (parishes ? `\n${parishes}` : "");
          setParcelStatus(status);
          // A source that did not respond is fetched again next time; a capped view is remembered with its zoom.
          if (json.coverage !== "unavailable" && !json.unavailable?.length) {
            parcelCoverage.current = [...parcelCoverage.current.slice(-39), { box: request, status, at: Date.now(), viewArea, limited: !!json.limited }];
            parcelDense.current = !!json.limited;
          }
        })
        .catch((error) => {
          if (current.signal.aborted) return;
          const recover = !retry && (error.retryable === true || error instanceof TypeError);
          const message = `${error.message}${slowNote} Parcels already loaded stay on the map.`;
          setParcelStatus(`${message}${recover ? " Retrying once…" : ""}`);
          if (recover) timer = setTimeout(() => loadParcels(true), 2000);
          // After the retry also fails, moving around the same area does not ask the source again for a minute.
          else parcelCoverage.current = [...parcelCoverage.current.slice(-39), { box: request, status: `${message} Trying again after a minute.`, at: Date.now(), viewArea, limited: false, ttl: 60_000 }];
        });
    };
    const schedule = () => { if (timer) clearTimeout(timer); timer = setTimeout(loadParcels, 220); };
    map.on("moveend", schedule);
    schedule();
    return () => { map.off("moveend", schedule); if (timer) clearTimeout(timer); controller?.abort(); };
  }, [map, visibleLayers]);

  useEffect(() => {
    if (!map) return;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const loadCrashes = () => {
      controller?.abort();
      if (!visibleLayers["land-crashes"] || map.getZoom() < 8) {
        setCrashData({ type: "FeatureCollection", features: [] });
        setCrashStatus(visibleLayers["land-crashes"] ? "Zoom in to level 8 to see the selected annual fatal crash points." : "Fatal crash layer is off.");
        return;
      }
      const bounds = map.getBounds();
      const coords = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
      if (coords[2] - coords[0] > 2 || coords[3] - coords[1] > 2) { setCrashData({ type: "FeatureCollection", features: [] }); setCrashStatus("Zoom in further to load fatal crash points."); return; }
      const current = new AbortController(); controller = current;
      setCrashStatus(`Loading ${safetyYear} fatal crashes...`);
      fetch(`/api/land-intelligence/crash-map?fromYear=${safetyYear}&bbox=${coords.map((value) => value.toFixed(6)).join(",")}`, { signal: current.signal })
        .then(async (response) => { const json = await response.json(); if (!response.ok) throw new Error(json.error ?? "Fatal crash data unavailable."); return json; })
        .then((json) => { if (current.signal.aborted) return; setCrashData({ type: "FeatureCollection", features: json.features }); setCrashStatus(json.limited ? `${json.features.length} fatal crashes shown; zoom in for a complete view.` : `${json.features.length} mapped fatal crashes in this view (${json.release}).`); })
        .catch((error) => { if (!current.signal.aborted) { setCrashData({ type: "FeatureCollection", features: [] }); setCrashStatus(error.message); } });
    };
    const schedule = () => { if (timer) clearTimeout(timer); timer = setTimeout(loadCrashes, 220); };
    map.on("moveend", schedule); schedule();
    return () => { map.off("moveend", schedule); if (timer) clearTimeout(timer); controller?.abort(); };
  }, [map, visibleLayers, safetyYear]);

  useEffect(() => {
    if (!map) return;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const loadFacilities = () => {
      controller?.abort();
      if (!visibleLayers["land-facilities"] || map.getZoom() < 10) {
        setFacilityData({ type: "FeatureCollection", features: [] });
        setFacilityStatus(visibleLayers["land-facilities"] ? "Zoom in to level 10 to see EPA regulated facilities." : "EPA facility layer is off.");
        return;
      }
      const bounds = map.getBounds();
      const coords = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
      if (coords[2] - coords[0] > 1 || coords[3] - coords[1] > 1) { setFacilityData({ type: "FeatureCollection", features: [] }); setFacilityStatus("Zoom in further to load EPA facilities."); return; }
      const current = new AbortController(); controller = current;
      setFacilityStatus("Loading EPA regulated facilities…");
      fetch(`/api/land-intelligence/facility-map?bbox=${coords.map((value) => value.toFixed(6)).join(",")}`, { signal: current.signal })
        .then(async (response) => { const json = await response.json(); if (!response.ok) throw new Error(json.error ?? "EPA facility data unavailable."); return json; })
        .then((json) => { setFacilityData({ type: "FeatureCollection", features: json.features }); setFacilityStatus(json.limited ? `${json.features.length} EPA facilities shown; zoom in for a complete view.` : `${json.features.length} EPA regulated facilit${json.features.length === 1 ? "y" : "ies"} in this view. Tap one for details.`); })
        .catch((error) => { if (!current.signal.aborted) { setFacilityData({ type: "FeatureCollection", features: [] }); setFacilityStatus(error.message); } });
    };
    const schedule = () => { if (timer) clearTimeout(timer); timer = setTimeout(loadFacilities, 220); };
    map.on("moveend", schedule); schedule();
    return () => { map.off("moveend", schedule); if (timer) clearTimeout(timer); controller?.abort(); };
  }, [map, visibleLayers]);

  useEffect(() => {
    if (!map) return;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const loadMarket = () => {
      controller?.abort();
      const def = activeMarket ? MARKET_LAYERS[activeMarket] : null;
      const minZoom = def?.level === "county" ? 5 : 9;
      if (!def || map.getZoom() < minZoom) {
        setMarketData(EMPTY_COLLECTION);
        setMarketStatus(def ? `Zoom in to level ${minZoom} to see ${def.level === "county" ? "counties" : "census tracts"}.` : "");
        return;
      }
      const bounds = map.getBounds();
      const coords = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
      const current = new AbortController(); controller = current;
      setMarketStatus(`Loading ${def.level === "county" ? "counties" : "census tracts"}…`);
      fetch(`/api/land-intelligence/market-map?level=${def.level}&bbox=${coords.map((value) => value.toFixed(5)).join(",")}`, { signal: current.signal })
        .then(async (response) => { const json = await response.json(); if (!response.ok) throw new Error(json.error ?? "Market overlay unavailable."); return json; })
        .then((json) => { setMarketData({ type: "FeatureCollection", features: json.features }); const shaded = json.features.filter((feature: GeoJSON.Feature) => feature.properties?.[def.property] != null).length; setMarketStatus(`${shaded} of ${json.features.length} ${def.level === "county" ? "counties" : "tracts"} in view have a value${json.limited ? "; zoom in for every boundary" : ""}.`); })
        .catch((error) => { if (!current.signal.aborted) { setMarketData(EMPTY_COLLECTION); setMarketStatus(error.message); } });
    };
    const schedule = () => { if (timer) clearTimeout(timer); timer = setTimeout(loadMarket, 260); };
    map.on("moveend", schedule); schedule();
    return () => { map.off("moveend", schedule); if (timer) clearTimeout(timer); controller?.abort(); };
  }, [map, activeMarket]);

  // Recent home sales in view (Colorado). The route caps the view; the layer draws from zoom 15.
  const recentVisible = !!visibleLayers["land-recent-sales"];
  useEffect(() => {
    if (!map) return;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const loadRecent = () => {
      controller?.abort();
      if (!recentVisible || map.getZoom() < 15) { setRecentData(EMPTY_COLLECTION); setRecentStatus(recentVisible ? "Zoom in to level 15 to see recent sales." : ""); return; }
      const bounds = map.getBounds();
      const current = new AbortController(); controller = current;
      setRecentStatus("Loading recent sales…");
      fetch(`/api/land-intelligence/recent-sales?months=${recentMonths}&bbox=${[bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()].map((value) => value.toFixed(5)).join(",")}`, { signal: current.signal })
        .then(async (response) => { const json = await response.json(); if (!response.ok) throw new Error(json.error ?? "Recent sales unavailable."); return json; })
        .then((json) => {
          setRecentData({ type: "FeatureCollection", features: json.features });
          const live = json.features.filter((feature: GeoJSON.Feature) => feature.properties?.source === "denver" || feature.properties?.source === "county").length;
          const down = [json.denver === "unavailable" ? "Denver" : "", ...Object.entries(json.counties ?? {}).filter(([, status]) => status === "unavailable").map(([id]) => id === "adams" ? "Adams" : "Douglas")].filter(Boolean);
          setRecentStatus(json.coverage === "outside" ? "Recent sales are connected for Colorado only." : `${json.features.length} sales since ${json.since} in view (${live} county live, ${json.features.length - live} statewide last sales)${down.length ? `; ${down.join(" and ")} sales did not respond` : ""}${json.limited ? "; zoom in for every parcel" : ""}.`);
        })
        .catch((error) => { if (!current.signal.aborted) { setRecentData(EMPTY_COLLECTION); setRecentStatus(error.message); } });
    };
    const schedule = () => { if (timer) clearTimeout(timer); timer = setTimeout(loadRecent, 300); };
    map.on("moveend", schedule); schedule();
    return () => { map.off("moveend", schedule); if (timer) clearTimeout(timer); controller?.abort(); };
  }, [map, recentVisible, recentMonths]);

  // Building permits in view (Douglas, Denver, Boulder County), last 24 months, from zoom 14.
  const permitsVisible = !!visibleLayers["land-permits"];
  useEffect(() => {
    if (!map) return;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const loadPermits = () => {
      controller?.abort();
      if (!permitsVisible || map.getZoom() < 14) { setPermitsData(EMPTY_COLLECTION); setPermitsStatus(permitsVisible ? "Zoom in to level 14 to see building permits." : ""); return; }
      const bounds = map.getBounds();
      const current = new AbortController(); controller = current;
      setPermitsStatus("Loading building permits…");
      fetch(`/api/land-intelligence/permits?months=24&bbox=${[bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()].map((value) => value.toFixed(5)).join(",")}`, { signal: current.signal })
        .then(async (response) => { const json = await response.json(); if (!response.ok) throw new Error(json.error ?? "Building permits unavailable."); return json; })
        .then((json) => {
          setPermitsData({ type: "FeatureCollection", features: json.features });
          const down = Object.entries(json.status ?? {}).filter(([, status]) => status === "unavailable").length;
          setPermitsStatus(json.coverage === "outside" ? "Building permits are connected for Douglas and Boulder counties (unincorporated) and Denver." : `${json.features.length} building permits since ${json.since} in view${down ? `; ${down} source(s) did not respond` : ""}${Object.values(json.status ?? {}).includes("limited") ? "; zoom in for every permit" : ""}.`);
        })
        .catch((error) => { if (!current.signal.aborted) { setPermitsData(EMPTY_COLLECTION); setPermitsStatus(error.message); } });
    };
    const schedule = () => { if (timer) clearTimeout(timer); timer = setTimeout(loadPermits, 300); };
    map.on("moveend", schedule); schedule();
    return () => { map.off("moveend", schedule); if (timer) clearTimeout(timer); controller?.abort(); };
  }, [map, permitsVisible]);

  // Underground & mines (DRMS undermined areas, USGS USMIN, CGS openings) for the view from zoom 11.
  const undergroundVisible = !!visibleLayers["land-underground"];
  useEffect(() => {
    if (!map) return;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const loadUnderground = () => {
      controller?.abort();
      if (!undergroundVisible || map.getZoom() < 11) { setUndergroundData(EMPTY_COLLECTION); setUndergroundStatus(undergroundVisible ? "Zoom in to level 11 to see underground features." : ""); return; }
      const bounds = map.getBounds();
      const current = new AbortController(); controller = current;
      setUndergroundStatus("Loading underground features…");
      fetch(`/api/land-intelligence/underground?bbox=${[bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()].map((value) => value.toFixed(5)).join(",")}`, { signal: current.signal })
        .then(async (response) => { const json = await response.json(); if (!response.ok) throw new Error(json.error ?? "Underground layer unavailable."); return json; })
        .then((json) => {
          setUndergroundData({ type: "FeatureCollection", features: json.features });
          const count = (layer: string) => json.features.filter((feature: GeoJSON.Feature) => feature.properties?.layer === layer).length;
          const failed = Object.entries(json.parts as Record<string, string>).filter(([, status]) => status === "rejected").map(([part]) => ({ undermined: "DRMS undermined areas", usmin: "USGS mine symbols", openings: "CGS openings" } as Record<string, string>)[part]);
          setUndergroundStatus(`${count("undermined")} undermined areas, ${count("usmin") + count("usmin-area")} mine symbols and areas, ${count("opening")} inventoried openings in view${json.truncated ? "; zoom in for every symbol" : ""}${failed.length ? `. Did not respond: ${failed.join(", ")}` : ""}.`);
        })
        .catch((error) => { if (!current.signal.aborted) { setUndergroundData(EMPTY_COLLECTION); setUndergroundStatus(error.message); } });
    };
    const schedule = () => { if (timer) clearTimeout(timer); timer = setTimeout(loadUnderground, 300); };
    map.on("moveend", schedule); schedule();
    return () => { map.off("moveend", schedule); if (timer) clearTimeout(timer); controller?.abort(); };
  }, [map, undergroundVisible]);

  useEffect(() => {
    if (inspection?.kind !== "soil") { setSoilComponents(null); setSoilDetailError(""); return; }
    const key = String(inspection.properties.mukey ?? "");
    const controller = new AbortController();
    setSoilComponents(null); setSoilDetailError(""); setInspectionLoading(true);
    fetch(`/api/land-intelligence/soil-detail?mukey=${encodeURIComponent(key)}`, { signal: controller.signal })
      .then(async (response) => { const json = await response.json(); if (!response.ok) throw new Error(json.error ?? "Component data unavailable."); return json; })
      .then((json) => setSoilComponents(json.components))
      .catch((error) => { if (!controller.signal.aborted) setSoilDetailError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setInspectionLoading(false); });
    return () => controller.abort();
  }, [inspection]);

  const selectDistress = useCallback(async (record: DistressRecord) => {
    if (focusedSelection.current.inspection?.kind === "parcel") return;
    if (!record.parcelId) { setDistressError("This record needs a reviewed parcel match."); return; }
    addressParcelController.current?.abort(); identifyController.current?.abort();
    const controller = new AbortController(); addressParcelController.current = controller;
    setDistressSelecting(true); setDistressError(""); setInspection(null); setSelectedParcel(null); setInspectionLoading(false);
    try {
      const response = await fetch(`/api/land-intelligence/distress/parcel?county=${encodeURIComponent(record.county)}&parcelId=${encodeURIComponent(record.parcelId)}`, { signal: controller.signal });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || "Exact parcel lookup failed.");
      if (controller.signal.aborted) return;
      const feature = result.feature as GeoJSON.Feature, properties = feature.properties as ParcelRecord & { parcelKey: string };
      if (!properties?.parcelKey || properties.propertyId !== record.propertyId) throw new Error("The current parcel identity does not match this notice.");
      setSelectedParcel(feature); setShowReport(false); setMode("browse"); setShowDistressPanel(false);
      setDistressToolsOpen(false);
      setInspection({ kind: "parcel", point: result.center, properties });
      // The shared parcel-focus effect frames the full geometry for every entry point.
    } catch (e) { if (!controller.signal.aborted) setDistressError(e instanceof Error ? e.message : "Current parcel lookup unavailable."); }
    finally { if (addressParcelController.current === controller) { addressParcelController.current = null; setDistressSelecting(false); } }
  }, [map]);
  const openDistress = () => {
    if (focusedSelection.current.inspection?.kind === "parcel") return;
    addressParcelController.current?.abort(); addressParcelController.current = null; identifyController.current?.abort();
    setDistressSelecting(false); setDistressError(""); setInspectionLoading(false); setInspection(null); setShowReport(false);
    setShowLayers(false); setDistressToolsOpen(false); setMode("browse");
    setVisibleLayers((v) => ({ ...v, "land-distress": true })); setShowDistressPanel(true);
  };
  const closeDistress = () => {
    addressParcelController.current?.abort(); addressParcelController.current = null;
    setDistressSelecting(false); setShowDistressPanel(false);
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(".li-distress-reopen")?.focus());
  };
  const fitDistress = () => {
    const points = distressRows.flatMap((r) => r.record.location ? [r.record.location] : []);
    if (!map || !points.length) return;
    const bounds = points.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(points[0], points[0]));
    const compact = window.innerWidth < 1024;
    map.fitBounds(bounds, { padding: compact ? { top: 90, bottom: Math.round(window.innerHeight * 0.7), left: 24, right: 24 } : { top: 70, bottom: 50, left: 330, right: 450 }, maxZoom: 16, duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 650 });
  };
  const inspectOtherAt = useCallback((point: Coord, roadsOnly = false) => {
    if (!map) return;
    setShowReport(false);
    identifyController.current?.abort();
    const layers = roadsOnly ? ["roads"] : LAND_OVERLAYS.filter((layer) => !VECTOR_OVERLAYS.has(layer.id) && visibleLayers[`land-${layer.id}`] && map.getZoom() >= layer.minzoom).map((layer) => layer.id);
    if (!layers.length) { setInspection({ kind: "overlay", results: [] }); setInspectionLoading(false); return; }
    const controller = new AbortController();
    identifyController.current = controller;
    setInspection(null); setInspectionLoading(true);
    fetch("/api/land-intelligence/identify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lng: point[0], lat: point[1], layers }), signal: controller.signal })
      .then(async (response) => { const json = await response.json(); if (!response.ok) throw new Error(json.error ?? "Feature lookup failed."); return json; })
      .then((json) => { if (!controller.signal.aborted) setInspection({ kind: "overlay", results: json.results }); })
      .catch(() => { if (!controller.signal.aborted) setInspection({ kind: "overlay", results: [] }); })
      .finally(() => { if (!controller.signal.aborted) setInspectionLoading(false); });
  }, [map, visibleLayers]);

  useEffect(() => {
    if (!map) return;
    const click = (event: maplibregl.MapMouseEvent) => {
      if (mode === "browse" && safety.handleClick(event)) return;
      // Comparable markers preview their real locations without replacing the subject's research.
      const nearby: [maplibregl.PointLike, maplibregl.PointLike] = [[event.point.x - 10, event.point.y - 10], [event.point.x + 10, event.point.y + 10]];
      const compHit = visibleLayers["land-comps"] && map.getLayer("land-comps-points") ? map.queryRenderedFeatures(nearby, { layers: ["land-comps-points"] })[0] : null;
      if (inspection?.kind === "parcel" && compHit) {
        if (compHit.properties?.kind === "subject") { backToSelected(); return; }
        const comp = compsData.features.find((feature) => feature.properties?.compId === compHit.properties?.compId);
        if (comp?.geometry.type === "Point" && comp.properties) previewComparable({ id: String(comp.properties.compId), point: comp.geometry.coordinates as Coord, address: String(comp.properties.address), folio: String(comp.properties.folio), price: Number(comp.properties.price), date: String(comp.properties.date), outlier: !!comp.properties.outlier });
        return;
      }
      if (inspection?.kind === "parcel" && mode === "browse") {
        const layers = [visibleLayers["land-parcels"] && "land-parcels-fill", visibleLayers["land-parcel-vacant"] && "land-parcel-vacant-fill"].filter((id): id is string => !!id && !!map.getLayer(id));
        const hit = layers.length ? map.queryRenderedFeatures(event.point, { layers })[0] : null;
        if (hit?.properties?.parcelKey) {
          if (hit.properties.parcelKey === inspection.properties.parcelKey) { setComparablePreview(null); return; }
          const properties = hit.properties as ParcelRecord & { parcelKey: string };
          setSelectedParcel(parcelData.features.find((feature) => feature.properties?.parcelKey === properties.parcelKey) ?? hit as GeoJSON.Feature);
          setInspection({ kind: "parcel", point: [event.lngLat.lng, event.lngLat.lat], properties }); setShowReport(false); setInspectionLoading(false);
        }
        return;
      }
      if (mode === "road") { inspectOtherAt([event.lngLat.lng, event.lngLat.lat], true); setMode("browse"); return; }
      if (mode === "site") { openSite([event.lngLat.lng, event.lngLat.lat]); setMode("browse"); return; }
      if (mode === "browse") {
        addressParcelController.current?.abort();
        addressParcelController.current = null;
        setDistressSelecting(false);
        setInspectionLoading(false);
        identifyController.current?.abort();
        // Small points get a finger-sized target: anything within 10 px of the tap.
        const touch: [maplibregl.PointLike, maplibregl.PointLike] = [[event.point.x - 10, event.point.y - 10], [event.point.x + 10, event.point.y + 10]];
        // Louisiana distressed-property markers: a cluster zooms in; a marker opens its record on the right.
        if (laDistressKey && map.getLayer("la-distress-points")) {
          const laCluster = map.queryRenderedFeatures(touch, { layers: ["la-distress-clusters"] })[0];
          if (laCluster?.geometry.type === "Point") {
            const center = laCluster.geometry.coordinates as [number, number];
            (map.getSource("la-distress-source") as maplibregl.GeoJSONSource).getClusterExpansionZoom(Number(laCluster.properties?.cluster_id)).then((zoom) => map.easeTo({ center, zoom: zoom + 0.2, duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 450 })).catch(() => undefined);
            return;
          }
          const laHit = map.queryRenderedFeatures(touch, { layers: ["la-distress-points"] })[0];
          const record = laHit ? laDistressById.get(String(laHit.properties?.recordId)) : undefined;
          if (record) { setSelectedParcel(null); setShowReport(false); setInspection({ kind: "la-distress", point: record.location, record }); setInspectionLoading(false); return; }
        }
        const cluster = visibleLayers["land-distress"] && map.getLayer("land-distress-clusters") ? map.queryRenderedFeatures(touch, { layers: ["land-distress-clusters"] })[0] : null;
        if (cluster?.geometry.type === "Point") {
          const source = map.getSource("land-distress-source") as maplibregl.GeoJSONSource;
          const center = cluster.geometry.coordinates as [number, number];
          source.getClusterExpansionZoom(Number(cluster.properties?.cluster_id)).then((zoom) => map.easeTo({ center, zoom, duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 450 })).catch(() => { setDistressError("This cluster changed. Wait for the map update and try again."); setShowDistressPanel(true); });
          return;
        }
        const distressHit = visibleLayers["land-distress"] && map.getLayer("land-distress-points") ? map.queryRenderedFeatures(touch, { layers: ["land-distress-points"] })[0] : null;
        const distressBoundary = visibleLayers["land-distress"] && map.getLayer("land-distress-parcels") ? map.queryRenderedFeatures(event.point, { layers: ["land-distress-parcels"] })[0] : null;
        const distressEventId = distressHit?.properties?.eventId || distressBoundary?.properties?.eventId;
        if (distressEventId) {
          const row = distressRows.find((r) => r.record.id === distressEventId);
          setShowDistressPanel(true); if (row) void selectDistress(row.record); return;
        }
        setShowDistressPanel(false);
        const parcelLayers = [visibleLayers["land-parcels"] && "land-parcels-fill", visibleLayers["land-parcel-vacant"] && "land-parcel-vacant-fill"].filter((id): id is string => !!id && !!map.getLayer(id));
        const parcelHit = parcelLayers.length ? map.queryRenderedFeatures(event.point, { layers: parcelLayers })[0] : null;
        const findingLayers = PARCEL_INSPECTION_GROUPS.filter((group) => findingShown(visibleLayers, group.id)).flatMap((group) => [`parcel-inspection-${group.id}-source-point`, `parcel-inspection-${group.id}-source-line`, `parcel-inspection-${group.id}-source-fill`]).filter((id) => map.getLayer(id));
        const findingHit = findingLayers.length ? map.queryRenderedFeatures(touch, { layers: findingLayers })[0] : null;
        if (findingHit?.properties?.id && (inspection?.kind === "parcel" || inspection?.kind === "site")) { setSelectedFindingId(String(findingHit.properties.id)); return; }
        const crashHit = visibleLayers["land-crashes"] && map.getLayer("land-crashes-points") ? map.queryRenderedFeatures(touch, { layers: ["land-crashes-points"] })[0] : null;
        if (crashHit?.properties) { setSelectedParcel(null); setInspection({ kind: "crash", point: [event.lngLat.lng, event.lngLat.lat], properties: crashHit.properties as FatalCrash }); setInspectionLoading(false); return; }
        const facilityHit = visibleLayers["land-facilities"] && map.getLayer("land-facilities-points") ? map.queryRenderedFeatures(touch, { layers: ["land-facilities-points"] })[0] : null;
        if (facilityHit?.properties) { setSelectedParcel(null); setInspection({ kind: "facility", point: [event.lngLat.lng, event.lngLat.lat], properties: facilityHit.properties as EpaFacility }); setInspectionLoading(false); return; }
        const wellHit = visibleLayers["land-oil-gas-wells"] && map.getLayer("land-oil-gas-wells-points") ? map.queryRenderedFeatures(touch, { layers: ["land-oil-gas-wells-points"] })[0] : null;
        if (wellHit) {
          // The DNR tiles carry no attributes we rely on; the dot's position is looked up in ECMC's daily download.
          const point: Coord = wellHit.geometry.type === "Point" ? wellHit.geometry.coordinates as Coord : [event.lngLat.lng, event.lngLat.lat];
          const controller = new AbortController(); identifyController.current = controller;
          setSelectedParcel(null); setShowReport(false); setInspection({ kind: "well", point, properties: null }); setInspectionLoading(true);
          fetch(`/api/land-intelligence/well?lng=${point[0]}&lat=${point[1]}`, { signal: controller.signal })
            .then(async (response) => { const json = await response.json(); setInspection({ kind: "well", point, ...(response.ok ? { properties: json as WellInfo } : { properties: null, error: json.error || "Well record unavailable." }) }); })
            .catch((error) => { if (error?.name !== "AbortError") setInspection({ kind: "well", point, properties: null, error: "ECMC well record could not be loaded." }); })
            .finally(() => { if (identifyController.current === controller) { identifyController.current = null; setInspectionLoading(false); } });
          return;
        }
        if (parcelHit?.properties) {
          const properties = parcelHit.properties as ParcelRecord & { parcelKey: string };
          setSelectedParcel(parcelData.features.find((feature) => feature.properties?.parcelKey === properties.parcelKey) ?? parcelHit as GeoJSON.Feature);
          setShowReport(false); setInspection({ kind: "parcel", point: [event.lngLat.lng, event.lngLat.lat], properties }); setInspectionLoading(false); return;
        }
        setSelectedParcel(null);
        const hit = visibleLayers["land-soils"] && map.getLayer("land-soils-fill") ? map.queryRenderedFeatures(event.point, { layers: ["land-soils-fill"] })[0] : null;
        if (hit?.properties) { setShowReport(false); setInspection({ kind: "soil", point: [event.lngLat.lng, event.lngLat.lat], properties: hit.properties as Record<string, string | number | null> }); setInspectionLoading(true); return; }
        // Louisiana: any other click opens a site report (parcel records are optional there). Elsewhere: layer identify.
        const at: Coord = [event.lngLat.lng, event.lngLat.lat];
        if (inLouisiana(at)) { openSite(at); return; }
        inspectOtherAt(at);
        return;
      }
      const point: Coord = [event.lngLat.lng, event.lngLat.lat];
      if (mode === "pin") {
        setShape({ kind: "pin", points: [point] });
        setComplete(true);
        setMode("browse");
        setShowReport(true);
      } else {
        setShape((current) => ({ kind: mode, points: current?.kind === mode && !complete ? (current.points.length >= 40 ? current.points : [...current.points, point]) : [point] }));
        setComplete(false);
      }
    };
    map.on("click", click);
    return () => { map.off("click", click); };
  }, [map, mode, complete, visibleLayers, parcelData, inspectOtherAt, inspection, propertyKey, distressRows, selectDistress, compsData, previewComparable, backToSelected, safety.handleClick, openSite, laDistressKey, laDistressById]);

  useEffect(() => {
    if (!map || !shape) return;
    const markers = shape.points.map((point, index) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "li-vertex";
      el.title = `Drag point ${index + 1} or use arrow keys to adjust the ${shape.kind}`;
      el.setAttribute("aria-label", el.title);
      el.addEventListener("click", (event) => event.stopPropagation());
      el.addEventListener("keydown", (event) => {
        const delta: Record<string, Coord> = { ArrowUp: [0, 0.0002], ArrowDown: [0, -0.0002], ArrowLeft: [-0.0002, 0], ArrowRight: [0.0002, 0] };
        const move = delta[event.key];
        if (!move) return;
        event.preventDefault(); event.stopPropagation();
        keyboardVertex.current = index;
        setShape((current) => current ? { ...current, points: current.points.map((p, i) => i === index ? [p[0] + move[0], p[1] + move[1]] : p) } : null);
      });
      const marker = new maplibregl.Marker({ element: el, draggable: true, anchor: "center" }).setLngLat(point).addTo(map);
      marker.on("dragend", () => {
        const at = marker.getLngLat();
        setShape((current) => current ? { ...current, points: current.points.map((p, i) => i === index ? [at.lng, at.lat] : p) } : null);
      });
      return marker;
    });
    if (keyboardVertex.current != null) {
      markers[keyboardVertex.current]?.getElement().focus();
      keyboardVertex.current = null;
    }
    return () => markers.forEach((marker) => marker.remove());
  }, [map, shape]);

  useEffect(() => {
    if (!shape || !complete) { setReport(null); setReportError(""); setReporting(false); return; }
    if (!validShape(shape)) { setReport(null); setReportError("The drawing crosses itself or is too small. Adjust its points, then check again."); setReporting(false); return; }
    const controller = new AbortController();
    setReporting(true);
    setReport(null);
    setReportError("");
    const force = refreshReport.current;
    refreshReport.current = false;
    fetch(`/api/land-intelligence/report?crashYear=${safetyYear}`, { method: "POST", headers: { "Content-Type": "application/json", "X-Land-Refresh": force ? "1" : "0" }, body: JSON.stringify(shape), signal: controller.signal })
      .then(async (response) => {
        const json = await response.json();
        if (!response.ok) throw new Error(json.error ?? "The report could not be loaded.");
        return json as Report;
      })
      .then((value) => { if (!controller.signal.aborted) setReport(value); })
      .catch((error) => { if (!controller.signal.aborted) setReportError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setReporting(false); });
    return () => controller.abort();
  }, [shape, complete, reportNonce, safetyYear]);

  useEffect(() => {
    if (!shape || !complete || shape.kind === "pin") { setTerrain(null); setTerrainError(""); setTerrainLoading(false); return; }
    if (!validShape(shape)) { setTerrain(null); setTerrainError(""); setTerrainLoading(false); return; }
    const controller = new AbortController();
    setTerrain(null); setTerrainError(""); setTerrainLoading(true);
    const force = refreshTerrain.current;
    refreshTerrain.current = false;
    fetch("/api/land-intelligence/terrain", { method: "POST", headers: { "Content-Type": "application/json", "X-Land-Refresh": force ? "1" : "0" }, body: JSON.stringify(shape), signal: controller.signal })
      .then(async (response) => { const json = await response.json(); if (!response.ok) throw new Error(json.error ?? "Terrain sampling failed."); return json as TerrainResult; })
      .then(setTerrain)
      .catch((error) => { if (!controller.signal.aborted) setTerrainError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setTerrainLoading(false); });
    return () => controller.abort();
  }, [shape, complete, terrainNonce]);

  const startTool = (next: ShapeKind) => { addressParcelController.current?.abort(); identifyController.current?.abort(); inspectionRetryController.current?.abort(); setInspection(null); setCompsData(EMPTY_COLLECTION); setMode(next); setShape(null); setComplete(false); setReportFocus(null); setSelectedParcel(null); setShowReport(true); };
  const finish = () => {
    if (!shape || !validShape(shape)) return;
    setComplete(true);
    setMode("browse");
    // A drawn area in Louisiana opens the site report for that study area (the screening report stays available, collapsed).
    if (shape.kind === "area" && inLouisiana(shapeCenter(shape.points))) {
      openSite(shapeCenter(shape.points), { type: "Polygon", coordinates: [[...shape.points, shape.points[0]]] }, "Drawn study area");
      setShowReport(false);
      return;
    }
    setShowReport(true);
  };
  const undo = () => {
    setShape((current) => current?.points.length ? { ...current, points: current.points.slice(0, -1) } : null);
    setComplete(false);
  };
  const clear = () => { setShape(null); setComplete(false); setReport(null); setReportFocus(null); setSelectedParcel(null); setMode("pin"); };

  // On phones the inspection opens as a bottom sheet; keep the tapped spot in the map area above it.
  useEffect(() => {
    if (!map || !window.matchMedia("(max-width: 767px)").matches) return;
    const point = inspection && "point" in inspection ? inspection.point : null;
    const ease = () => map.easeTo({ ...(point ? { center: point } : {}), padding: { top: 0, right: 0, left: 0, bottom: point ? Math.round(window.innerHeight * 0.55) : 0 }, duration: 450 });
    // Never cut a fly-to short (a search result is still on its way): ease once the camera stops.
    if (map.isMoving()) { map.once("moveend", ease); return () => { map.off("moveend", ease); }; }
    ease();
  }, [map, inspection]);

  const runAddressSearch = useCallback(async (term: string) => {
    addressSearchController.current?.abort();
    const controller = new AbortController();
    addressSearchController.current = controller;
    setSearching(true); setSearchError("");
    try {
      const center = map?.getCenter();
      const params = new URLSearchParams({ q: term });
      if (center) { params.set("lat", String(center.lat)); params.set("lon", String(center.lng)); }
      const response = await fetch(`/api/land-intelligence/search?${params}`, { signal: controller.signal });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error ?? "Address search is temporarily unavailable.");
      if (controller.signal.aborted || addressSearchController.current !== controller) return;
      setResults(json.results ?? []);
      if (!json.results?.length) setSearchError("No matches yet. Try adding a city, state, or ZIP code.");
    } catch (error) {
      if (!controller.signal.aborted) setSearchError((error as Error).message || "Address search is temporarily unavailable.");
    } finally {
      if (addressSearchController.current === controller) { addressSearchController.current = null; setSearching(false); }
    }
  }, [map]);
  useEffect(() => {
    const term = query.trim();
    if (selectedAddressValue.current === term) { selectedAddressValue.current = null; return; }
    selectedAddressValue.current = null;
    if (term.length < 4) {
      addressSearchController.current?.abort(); addressSearchController.current = null;
      setResults([]); setSearchError(""); setSearching(false);
      return;
    }
    const timeout = window.setTimeout(() => { addressSearchTimeout.current = null; void runAddressSearch(term); }, 600);
    addressSearchTimeout.current = timeout;
    return () => { window.clearTimeout(timeout); if (addressSearchTimeout.current === timeout) addressSearchTimeout.current = null; addressSearchController.current?.abort(); };
  }, [query, runAddressSearch]);
  const search = (event: FormEvent) => {
    event.preventDefault();
    if (results[0]) chooseResult(results[0]);
    else if (query.trim().length >= 4) {
      if (addressSearchTimeout.current != null) window.clearTimeout(addressSearchTimeout.current);
      addressSearchTimeout.current = null;
      void runAddressSearch(query.trim());
    }
  };
  const dismissWelcome = () => {
    setShowWelcome(false);
  };
  /** From the welcome dialog's state list: frame the whole state. */
  const goToState = ([west, south, east, north]: readonly [number, number, number, number]) => {
    dismissWelcome(); setMode("browse"); setShape(null); setComplete(false); setInspection(null); setSelectedParcel(null);
    const span = Math.max(east - west, (north - south) * 1.4);
    setFlyTo({ center: [(west + east) / 2, (south + north) / 2], zoom: Math.min(9, Math.log2(360 / span) + 0.6), nonce: Date.now() });
  };
  const exploreBoulder = () => {
    dismissWelcome(); setMode("browse"); setShape(null); setComplete(false); setInspection(null); setSelectedParcel(null);
    setFlyTo({ center: [-105.2705, 40.015], zoom: 14.2, nonce: Date.now() });
  };
  const chooseResult = async (result: SearchResult) => {
    setShowDistressPanel(false); setDistressSelecting(false);
    selectedAddressValue.current = result.label;
    addressSearchController.current?.abort(); addressSearchController.current = null; setSearching(false);
    setQuery(result.label); setResults([]); setSearchError("");
    addressParcelController.current?.abort();
    const controller = new AbortController();
    addressParcelController.current = controller;
    identifyController.current?.abort();
    setInspection(null); setSelectedParcel(null); setInspectionLoading(true);
    setShape({ kind: "pin", points: [result.center] }); setComplete(true); setMode("browse"); setShowReport(true);
    const zoom = result.precisionType === "street" ? 16 : result.precisionType === "address" || result.precisionType === "coordinate" ? 17 : 12;
    setFlyTo({ center: result.center, zoom, nonce: Date.now() });
    // Use the same parcel source as the map layer, then open the same parcel
    // inspection used by a map click. A geocoder pin alone never selects a parcel.
    if (zoom >= 14) {
      const [lng, lat] = result.center;
      const radius = 0.0004;
      const bounds = [lng - radius, lat - radius, lng + radius, lat + radius];
      try {
        const response = await fetch(`/api/land-intelligence/parcel-map?bbox=${bounds.join(",")}`, { signal: controller.signal });
        const json = await response.json();
        if (!response.ok) throw new Error(json.error || "Parcel boundary lookup failed.");
        if (controller.signal.aborted) return;
        const features = (json.features ?? []) as GeoJSON.Feature[];
        setParcelData((current) => {
          const byKey = new Map(current.features.map((feature) => [feature.properties?.parcelKey, feature]));
          for (const feature of features) byKey.set(feature.properties?.parcelKey, feature);
          return { type: "FeatureCollection", features: Array.from(byKey.values()) };
        });
        const polygons = features.filter((feature) => feature.properties?.parcelKey && feature.geometry && (feature.geometry.type === "Polygon" || feature.geometry.type === "MultiPolygon"));
        // A geocode can sit on the road in front of the lot: take the parcel that contains the pin, else the closest one
        // within 25 m. Never for a street-only match or a Census match, whose position is estimated along the street
        // (it lands on a neighbor's lot as easily as the right one).
        const closest = result.precisionType === "street" || result.provider === "U.S. Census Geocoder" ? null : polygons.map((feature) => ({ feature, meters: pointToParcelMeters(result.center, feature.geometry as ParcelGeometry) })).filter((item) => Number.isFinite(item.meters) && item.meters <= 25).sort((a, b) => a.meters - b.meters)[0]?.feature;
        const parcel = polygons.find((feature) => pointInParcel(result.center, feature.geometry as ParcelGeometry)) ?? closest;
        if (parcel?.properties) {
          const properties = parcel.properties as ParcelRecord & { parcelKey: string };
          setSelectedParcel(parcel);
          setShowReport(false);
          setInspection({ kind: "parcel", point: result.center, properties });
          return;
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        console.warn("Address matched, but parcel boundaries could not be loaded.", error);
      } finally {
        if (addressParcelController.current === controller) {
          addressParcelController.current = null;
          setInspectionLoading(false);
        }
      }
    }
    if (addressParcelController.current === controller) {
      addressParcelController.current = null;
      setInspectionLoading(false);
    }
    // No cleared parcel here: in Louisiana the searched location opens a site report instead of the pin screening.
    if (!controller.signal.aborted && inLouisiana(result.center)) { setShape(null); setComplete(false); openSite(result.center, undefined, result.label); }
  };
  const locate = (point: Coord) => setFlyTo({ center: point, zoom: Math.max(map?.getZoom() ?? 10, 12), nonce: Date.now() });
  const focusOn = (key: Exclude<keyof Report, "checkedAt">) => {
    if (!shape) return;
    if (reportFocus === key) { setReportFocus(null); return; }
    setReportFocus(key);
    const layer = key === "crashes" ? "crashes" : key === "elevation" || key === "census" ? null : key === "facilities" ? "facilities" : key === "roads" ? "roads" : key;
    if (layer) setVisibleLayers((current) => ({ ...current, [`land-${layer}`]: true }));
    setFlyTo({ center: shape.kind === "pin" ? shape.points[0] : shapeCenter(shape.points), zoom: Math.max(map?.getZoom() ?? 10, key === "parcels" || selectedParcel ? 15.5 : key === "soils" ? 14.5 : 12), nonce: Date.now() });
  };

  const measure = shape?.kind === "line" ? formatLength(lengthMeters(shape.points)) : shape?.kind === "area" && shape.points.length >= 3
    ? `${formatArea(areaSquareMeters(shape.points))} · ${formatLength(lengthMeters(shape.points, true))} perimeter` : shape?.kind === "pin"
      ? `${shape.points[0][1].toFixed(5)}, ${shape.points[0][0].toFixed(5)}` : null;

  const mapKey = <MapKey viewState={viewState} distress={!!visibleLayers["land-distress"]} underground={undergroundVisible ? undergroundStatus || "Loading underground features…" : null} recentSales={recentVisible ? { months: recentMonths, onMonths: setRecentMonths, status: recentStatus } : null} wells={!!visibleLayers["land-oil-gas-wells"]} wildfire={!!visibleLayers["land-wildfire-wui"]} soils={!!visibleLayers["land-soils"]} parcels={!!visibleLayers["land-parcels"]} crashes={!!visibleLayers["land-crashes"]} facilities={!!visibleLayers["land-facilities"]} soilStatus={soilStatus} parcelStatus={parcelStatus} crashStatus={crashStatus} facilityStatus={facilityStatus} market={activeMarket ? MARKET_LAYERS[activeMarket] : null} marketStatus={marketStatus} parcelValue={visibleLayers["land-parcel-value"] ? PARCEL_VALUE_LAYER : null} comps={!!visibleLayers["land-comps"] && compsData.features.length > 0} permits={permitsVisible ? permitsStatus || "Loading building permits…" : null} vacant={!!visibleLayers["land-parcel-vacant"]} landStatus={!!visibleLayers["land-land-status"]} />;
  return <div className={`li-app ${parcelFocused ? "li-parcel-focused" : ""} fixed inset-0 overflow-hidden ${visibleLayers["land-distress"] && !distressToolsOpen ? "li-distress-map-mode" : ""} ${dark ? "dark bg-slate-950 text-white" : "bg-slate-50 text-slate-900"}`}>
    <AtlasMap layers={[...LAND_LAYERS, SITE_STUDY_LAYER, ...COMMUNITY_SAFETY_LAYERS, ...INSPECTION_LAYERS, INSPECTION_SELECTED_LAYER, DRAW_LAYER, FOCUS_LAYER, LA_DISTRESS_LAYER]} visible={{ ...Object.fromEntries(PARCEL_INSPECTION_GROUPS.map((group) => [`parcel-inspection-${group.id}`, findingShown(visibleLayers, group.id)])), "parcel-inspection-selected": true, "site-study": true, "la-distress": !!laDistressKey, ...visibleLayers }} data={data} basemap={basemap} terrain="flat" dark={dark} initialView={{ center: [-105.5, 39.1], zoom: 6.5 }} atmosphere onMapReady={onMapReady} flyTo={flyTo} emptyCursor={mode === "browse" ? "grab" : "crosshair"} controls={false} className="absolute inset-0 h-full w-full" />
    <div className="li-map-wash pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/45 via-transparent to-slate-950/30" />

    {showWelcome && <WelcomeDialog onExploreBoulder={exploreBoulder} onContinue={dismissWelcome} onGoTo={goToState} />}

    <aside className={`pointer-events-auto absolute left-3 top-3 ${isPhone && sheetOpen && !controlsCollapsed ? "z-40" : "z-20"} flex max-h-[calc(100dvh-24px)] w-[calc(100vw-24px)] flex-col ${suggestionsOpen ? "overflow-visible" : "overflow-y-auto"} overscroll-contain md:w-[min(290px,calc(100vw-24px))] rounded-2xl border border-white/15 li-panel bg-slate-950/90 p-2.5 shadow-2xl backdrop-blur-xl md:left-5 md:top-5 ${controlsCollapsed ? "li-controls-collapsed pb-0.5" : ""}`} id="li-map-controls" aria-label="Map controls">
      <header className={`flex items-center gap-1.5 ${controlsCollapsed ? "" : "pb-2"}`}>
        {visibleLayers["land-distress"] && <button type="button" className="li-distress-tools-toggle" aria-label="Toggle map tools" aria-controls="li-map-controls" aria-expanded={distressToolsOpen} onClick={() => setDistressToolsOpen((v) => !v)}>Tools</button>}
        <Link href="/projects" aria-label="Back to projects" className={`${ICON_BUTTON} text-slate-300 hover:bg-white/10 hover:text-white`}><ArrowLeft className="h-4 w-4" /></Link>
        <div className="min-w-0 flex-1"><div className="font-mono text-[9px] uppercase tracking-[0.2em] text-cyan-300 max-md:hidden">Atlas / U.S. study tool</div><h1 className="truncate font-aspekta text-[16px] font-semibold leading-5">Land Intelligence</h1></div>
        <button type="button" onClick={() => setTheme(dark ? "light" : "dark")} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} title={dark ? "Light theme" : "Dark theme"} className={`${ICON_BUTTON} text-slate-200 hover:bg-white/10`}>{dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</button>
        {isPhone && !visibleLayers["land-distress"] && <button type="button" onClick={() => setControlsChoice(controlsCollapsed ? "open" : "closed")} aria-expanded={!controlsCollapsed} aria-controls="li-map-controls" aria-label={controlsCollapsed ? "Show search and map tools" : "Hide search and map tools"} className={`${ICON_BUTTON} text-cyan-200 hover:bg-white/10`}>{controlsCollapsed ? <Search className="h-4 w-4" /> : <ChevronDown aria-hidden="true" className="h-4 w-4 rotate-180" />}</button>}
      </header>
      <form onSubmit={search} className="relative flex w-full min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-black/10 px-2.5 py-2">
        <Search className="h-4 w-4 shrink-0 text-cyan-300" />
        <input role="combobox" aria-autocomplete="list" aria-expanded={suggestionsOpen} aria-controls="land-address-suggestions" value={query} onChange={(event) => { addressSearchController.current?.abort(); addressSearchController.current = null; setSearching(false); setQuery(event.target.value); setResults([]); setSearchError(""); }} placeholder="Address, city, or coordinates" aria-label="Search U.S. address or coordinates" className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-slate-400" />
        {query && <button type="button" onClick={() => { addressSearchController.current?.abort(); addressSearchController.current = null; setSearching(false); setQuery(""); setResults([]); setSearchError(""); }} aria-label="Clear search" className="inline-flex items-center justify-center p-1 text-slate-400 hover:text-white max-md:-my-1 max-md:h-10 max-md:w-8"><X className="h-3.5 w-3.5" /></button>}
        <button type="submit" disabled={query.trim().length < 4} className="rounded-lg bg-cyan-400 px-2.5 py-1.5 text-xs font-semibold text-slate-950 disabled:opacity-50 max-md:min-h-10 max-md:px-3">Find</button>
        {suggestionsOpen && <div id="land-address-suggestions" role="listbox" aria-label="Address suggestions" className="absolute left-0 right-0 top-[calc(100%+6px)] z-20 max-h-64 overflow-y-auto rounded-xl border border-white/15 li-panel bg-slate-950 p-1 shadow-2xl">{searching && !results.length && <p role="status" className="px-3 py-2 text-xs text-slate-300">Searching addresses and nearby places…</p>}{results.map((result) => <button type="button" role="option" aria-selected="false" key={`${result.label}-${result.center.join(",")}`} onClick={() => chooseResult(result)} className="flex w-full items-start gap-2 rounded-lg px-3 py-2.5 text-left hover:bg-white/10"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-300" /><span className="min-w-0"><span className="block text-xs font-medium text-slate-100">{result.label}</span><span className="mt-0.5 block text-[10px] text-slate-400">{result.detail || "United States"}</span>{result.provider && <span className="mt-0.5 block text-[9px] text-slate-500">{result.provider}</span>}</span></button>)}{searchError && <p className="px-3 py-2 text-[11px] leading-relaxed text-amber-200">{searchError}</p>}{results.some((result) => result.provider?.includes("OpenStreetMap")) && <div className="border-t border-white/10 px-3 py-2 text-[9px] text-slate-500">Search data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">OpenStreetMap contributors</a> via Photon.</div>}</div>}
      </form>

      {/* Phones: the tools become one sideways-scrolling strip beside the basemap/layers buttons, so the panel stays short. */}
      <div className="border-t border-white/10 pt-2 max-md:mt-2 max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-1">
      <div className="li-tool-row grid grid-cols-2 gap-1.5 max-md:flex max-md:min-w-0 max-md:flex-1 max-md:gap-1 max-md:overflow-x-auto">
        <button type="button" onClick={() => setMode("browse")} title="Click mapped features to inspect them" aria-pressed={mode === "browse"} className={`${TOOL_BUTTON} ${mode === "browse" ? "bg-cyan-400 text-slate-950" : "text-slate-200 hover:bg-white/10"}`}><CircleHelp className="h-4 w-4" />Inspect</button>
        {TOOL.map(({ id, label, icon: Icon, hint }) => <button key={id} type="button" onClick={() => startTool(id)} title={hint} aria-pressed={mode === id} className={`${TOOL_BUTTON} ${mode === id ? "bg-cyan-400 text-slate-950" : "text-slate-200 hover:bg-white/10"}`}><Icon className="h-4 w-4" />{label}</button>)}
        <button type="button" onClick={() => { setMode((current) => current === "site" ? "browse" : "site"); setShowReport(false); }} title="Click any location for a site intelligence report (no parcel needed)" aria-pressed={mode === "site"} className={`col-span-2 ${TOOL_BUTTON} ${mode === "site" ? "bg-cyan-400 text-slate-950" : "text-slate-200 hover:bg-white/10"}`}><MapPinned className="h-4 w-4" /><span className="md:hidden">Site report</span><span className="max-md:hidden">Site report at a location</span></button>
      </div>
      {(mode === "line" || mode === "area") && <div className="mt-2 space-y-2 max-md:order-last max-md:w-full rounded-lg border border-cyan-400/25 p-2 text-[11px]"><p role="status">{shape?.points.length||0} points. Add {mode === "area" ? "at least three boundary" : "at least two route"} points, then finish the study.</p><div className="flex gap-2"><button type="button" onClick={undo} disabled={!shape?.points.length} className="min-h-11 rounded border border-current/20 px-3 disabled:opacity-40">Undo point</button><button type="button" data-testid="finish-study" onClick={finish} disabled={!shape||!validShape(shape)} className="min-h-11 rounded bg-cyan-400 px-3 font-semibold text-slate-950 disabled:opacity-40">Finish study</button></div></div>}
      <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 max-md:mt-0 max-md:shrink-0 max-md:border-t-0 max-md:pt-0">
        <div className="flex items-center gap-1 max-md:hidden">
          <button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => map?.zoomIn({}, { userZoom: true })} className={`${ICON_BUTTON} text-slate-200 hover:bg-white/10`}><Plus className="h-4 w-4" /></button>
          <button type="button" title="Zoom out" aria-label="Zoom out" onClick={() => map?.zoomOut({}, { userZoom: true })} className={`${ICON_BUTTON} text-slate-200 hover:bg-white/10`}><Minus className="h-4 w-4" /></button>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" title={basemap === "map" ? "Switch to satellite basemap" : "Switch to street basemap"} aria-label="Switch basemap" onClick={() => setBasemap((value) => value === "map" ? "satellite" : "map")} className={`${ICON_BUTTON} text-slate-200 hover:bg-white/10`}>{basemap === "map" ? <Satellite className="h-4 w-4" /> : <Layers3 className="h-4 w-4" />}</button>
          <button type="button" title="Map filters and key" aria-label="Map filters and key" aria-expanded={showLayers} onClick={() => setShowLayers((value) => !value)} className={`${ICON_BUTTON} hover:bg-white/10 ${showLayers ? "bg-cyan-400/20 text-cyan-200" : "text-slate-200"}`}><Layers3 className="h-4 w-4" /></button>
          <button type="button" title="Clear drawing" aria-label="Clear drawing" onClick={clear} disabled={!shape} className={`${ICON_BUTTON} ${shape ? "" : "max-md:hidden"} text-slate-200 hover:bg-white/10 disabled:opacity-35`}><Eraser className="h-4 w-4" /></button>
        </div>
      </div>
      </div>
      {viewState === "LA" && <DistressedPropertiesControl visible={laDistressVisible} onToggle={(id) => setLaDistressVisible((current) => ({ ...current, [id]: !current[id] }))} onAll={(on) => setLaDistressVisible(on ? Object.fromEntries(LA_DISTRESS_CATEGORY_IDS.map((id) => [id, true])) : {})} open={laDistressOpen} onOpen={setLaDistressOpen} counts={laDistressCounts} sources={laDistressSources} status={laDistressStatus} />}
      {showLayers && <div className="border-t border-white/10 pt-2">
        <div className="li-filter-header mb-2 flex items-center justify-between"><h2 className="text-xs font-semibold">Map filters &amp; key</h2><button type="button" aria-label="Close map filters and key" onClick={() => setShowLayers(false)} className={`${ICON_BUTTON} -my-1 p-1 text-slate-300 hover:bg-white/10`}><X className="h-4 w-4" /></button></div>
        <p className="mb-3 text-[11px] leading-relaxed text-slate-400">Choose a section to explore its map layers. Layers appear at their supported zoom level.</p>
        <div className="li-filter-sections">
          <CommunitySafetyFilters viewState={viewState} municipal={{enabled:!!visibleLayers["safety-crime"],toggle:(value)=>setVisibleLayers(current=>({...current,"safety-crime":value})),category:crimeCategory,onCategory:setCrimeCategory,year:crimeYear,onYear:setCrimeYear,status:municipal.status}} map={map} parcelAvailable={inspection?.kind === "parcel"} visible={visibleLayers} toggle={(id, checked) => setVisibleLayers((current) => ({ ...current, [id]: checked }))} status={safety.status} retry={safety.retry} period={safetyPeriod} onPeriod={setSafetyPeriod} year={safetyYear} onYear={setSafetyYear} />
          {FILTER_SECTIONS.filter((section) => section.layers.some((id) => LAND_OVERLAYS.some((layer) => layer.id === id && appliesToState(layer, viewState)))).map((section, index) => {
            const layers = section.layers.flatMap((id) => LAND_OVERLAYS.filter((layer) => layer.id === id && appliesToState(layer, viewState)));
            if (!layers.length) return null;
            const active = layers.filter((layer) => visibleLayers[`land-${layer.id}`]).length;
            return <details key={section.id} className="li-filter-section">
              <summary>
                <span className="li-filter-number" aria-hidden="true">{index + 1}</span>
                <span className="li-filter-heading"><span className="block text-xs font-semibold text-white">{section.title}</span><span className="li-filter-description text-slate-400">{section.description}</span></span>
                {active > 0 && <span className="li-filter-active" aria-label={`${active} active filters`}>{active} on</span>}
                <ChevronDown aria-hidden="true" className="li-filter-chevron" />
              </summary>
              <div className="li-filter-content">
                {section.id === "property" && viewState === "CO" && <button type="button" onClick={openDistress} className="li-distress-open li-filter-opportunities">Property list &amp; auction calendar<ArrowRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /></button>}
                {layers.map((layer) => <label key={layer.id} className="li-filter-row"><input type="checkbox" checked={!!visibleLayers[`land-${layer.id}`]} onChange={(event) => { const checked = event.target.checked; if (layer.id === "distress") { if (checked) openDistress(); else closeDistress(); } setVisibleLayers((current) => ({ ...current, ...(checked && isMarketLayer(layer.id) ? Object.fromEntries(MARKET_LAYER_IDS.map((id) => [`land-${id}`, false])) : {}), [`land-${layer.id}`]: checked })); }} className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-400" /><span className="min-w-0"><span className="block text-xs font-medium text-white">{layer.label}</span><span className="block text-[10px] text-slate-400">{layer.scope} · zoom {layer.minzoom}+</span><a href={layer.url} target="_blank" rel="noopener noreferrer" onClick={(event) => event.stopPropagation()} className="text-[10px] text-cyan-300 underline underline-offset-2">{layer.source}</a></span></label>)}
              </div>
            </details>;
          })}
        </div>
        <div className="border-t border-white/10 pt-3 text-[10px] leading-relaxed text-slate-400">Reference guides: <a href="https://www.nrcs.usda.gov/resources/data-and-reports/soil-survey-geographic-database-ssurgo" target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline">SSURGO</a> · <a href="https://www.fws.gov/program/national-wetlands-inventory" target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline">NWI</a> · <a href="https://www.nae.usace.army.mil/Missions/Regulatory/Jurisdiction-and-Wetlands/Wetland-Delineation-Manual/" target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline">USACE delineation</a> · <a href="https://highways.dot.gov/environment/noise" target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline">FHWA noise</a>. USACE and FHWA provide guidance rather than map data here.</div>
        {mapKey}<SafetyMapLegend visible={visibleLayers} />
      </div>}
    </aside>
    {/* Always-on key for whatever is drawn on the map; the full filters live in the layers menu. */}
    {!showLayers && !((isPhone || isShort) && sheetOpen) && <div className={`li-key-pill pointer-events-auto absolute bottom-14 left-3 z-20 w-[min(300px,calc(100vw-24px))] ${showKey ? "" : "max-md:w-auto"} rounded-xl border border-white/15 li-panel bg-slate-950/95 px-3 py-2 text-white shadow-xl backdrop-blur-xl md:bottom-5 md:left-5`}>
      <button type="button" aria-expanded={showKey} onClick={() => setShowKey((value) => !value)} className="flex w-full items-center justify-between gap-2 text-left text-[11px] font-semibold max-md:-my-2 max-md:min-h-11"><span>Map key</span><ChevronDown aria-hidden="true" className={`h-3.5 w-3.5 text-cyan-300 transition-transform ${showKey ? "rotate-180" : ""}`} /></button>
      {showKey && <div className="max-h-[40dvh] overflow-y-auto max-md:max-h-[30dvh] [&>div:first-child]:mt-1 [&>div:first-child]:border-t-0 [&>div:first-child]:pt-0">{mapKey}<SafetyMapLegend visible={visibleLayers} /></div>}
    </div>}
    {parcelStatus.startsWith("Loading public parcel boundaries") && <ParcelLoadingPopup key={parcelStatus} status={parcelStatus} />}
    {mode === "road" && <div role="status" className="pointer-events-none absolute bottom-5 left-1/2 z-20 w-[min(360px,calc(100vw-24px))] -translate-x-1/2 rounded-xl border border-cyan-300/30 li-panel bg-slate-950/95 px-3 py-2 text-center text-[11px] font-medium text-cyan-200 shadow-xl">Tap a Colorado highway line to inspect that segment. Zoom in to level 9+ to see the road layer.</div>}
    {visibleLayers["land-distress"] && !showDistressPanel && !inspection && <button type="button" onClick={openDistress} className="li-distress-reopen li-panel">Property notices & calendar</button>}
    {visibleLayers["land-distress"] && showDistressPanel && <DistressPanel controller={distress} filteredRows={distressRows} selectedPropertyId={distressSelectedProperty} updating={distressFilters !== deferredDistressFilters} onFit={fitDistress} onClearSelection={() => setSelectedParcel(null)} filters={distressFilters} onFilters={setDistressFilters} onSelect={selectDistress} onClose={closeDistress} selectionError={distressError} selecting={distressSelecting} />}
    <MapInspection crashYear={safetyYear} onRetrySources={retryParcelInspection} selectedComparableId={comparablePreview?.id ?? null} comparablePreview={comparablePreview} onSelectComparable={previewComparable} onBackToSelected={backAvailable ? backToSelected : undefined} distressController={distress} distressRows={distress.rows} onOpenDistress={openDistress} inspection={inspection} loading={inspectionLoading} components={soilComponents} error={soilDetailError} propertyDetail={propertyDetailResult?.key === propertyKey ? propertyDetailResult.detail : null} propertyLoading={propertyLoading} propertyError={propertyError} parcelInspection={parcelInspection} parcelGeometry={inspection?.kind === "parcel" && selectedParcel?.properties?.parcelKey === inspection.properties.parcelKey && (selectedParcel.geometry.type === "Polygon" || selectedParcel.geometry.type === "MultiPolygon") ? (parcelInspection?.parcelKey === inspection.properties.parcelKey ? parcelInspection.geometry : null) ?? selectedParcel.geometry as ParcelGeometry : null} parcelInspectionLoading={parcelInspectionLoading} parcelInspectionError={parcelInspectionError} visibleFindingGroups={Object.fromEntries(PARCEL_INSPECTION_GROUPS.map((group) => [group.id, findingShown(visibleLayers, group.id)]))} selectedFindingId={selectedFindingId} onToggleFindingGroup={(id) => setVisibleLayers((current) => ({ ...current, [`parcel-inspection-${id}`]: !findingShown(current, id) }))} onSetFindingGroupsVisible={(ids, shown) => setVisibleLayers((current) => ({ ...current, ...Object.fromEntries(ids.map((id) => [`parcel-inspection-${id}`, shown])) }))} onSelectFinding={(finding: ParcelFinding) => { setSelectedFindingId(finding.id); setVisibleLayers((current) => ({ ...current, [`parcel-inspection-${finding.sourceId}`]: true })); }} onInspectOther={inspectOtherAt} onComparablesMap={(collection) => { setCompsData(collection); if (collection.features.length) setVisibleLayers((current) => ({ ...current, "land-comps": true })); }} onClose={clearSelection} onSiteRadius={changeSiteRadius} onOpenSite={(point) => openSite(point)} />

    {shape && complete && !(isPhone && (inspection || inspectionLoading)) && <div className={`li-report-sheet pointer-events-auto absolute z-20 overflow-hidden rounded-2xl border border-white/15 li-panel bg-slate-950/95 shadow-2xl backdrop-blur-xl transition-all ${showReport ? "bottom-0 left-0 right-0 max-h-[45dvh] rounded-b-none border-x-0 border-b-0 md:bottom-5 md:left-auto md:right-5 md:max-h-[calc(100vh-130px)] md:w-[380px] md:rounded-2xl md:border" : "bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-3 w-auto md:bottom-5 md:right-5"}`}>
      <button type="button" onClick={() => setShowReport((value) => !value)} className="flex w-full items-center justify-between gap-4 border-b border-white/10 px-4 py-3 text-left text-sm font-semibold"><span>Location report</span>{showReport ? <Minus className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</button>
      {showReport && <div className="max-h-[calc(45dvh-48px)] space-y-3 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:max-h-[calc(100vh-180px)] md:pb-4">
        {reporting && <p className="flex items-center gap-2 text-xs text-cyan-200"><RotateCcw className="h-3.5 w-3.5 animate-spin" />Checking public data…</p>}
        {reportError && <p className="rounded-lg bg-amber-500/10 p-3 text-xs text-amber-200">{reportError}</p>}
        {!reporting && (report || reportError) && <button type="button" onClick={() => { refreshReport.current = true; refreshTerrain.current = true; setReportNonce((value) => value + 1); setTerrainNonce((value) => value + 1); }} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-white/10"><RotateCcw className="h-3 w-3" />Check again</button>}
        {report && <>
          <p className="text-[11px] leading-relaxed text-slate-300">{shape.kind === "pin" ? "Point screening" : shape.kind === "line" ? "Route screening" : "Area screening"} · checked {new Date(report.checkedAt).toLocaleString()}</p>
          {measure && <p className="font-mono text-xs text-cyan-200">{measure}</p>}
          <details onToggle={event=>{if(event.currentTarget.open)void studySafety.load().catch(()=>{});}} className="my-2 rounded-lg border border-white/15 p-2 text-[11px]"><summary className="cursor-pointer font-semibold">Community Safety report context</summary><SafetySnapshotView snapshot={studySafety.snapshot} loading={studySafety.loading} error={studySafety.error}/></details>
          <button type="button" data-testid="download-study-report" onClick={async () => { let safety; try { safety=await studySafety.load(); } catch(error) { if(error instanceof Error && error.name === "AbortError")return; safety=null; } downloadReport({...report,safety}, shape, terrain); }} disabled={terrainLoading||studySafety.loading} className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-2 text-[11px] font-semibold text-slate-950 hover:bg-cyan-300 disabled:cursor-wait disabled:opacity-50"><Download className="h-3.5 w-3.5" />{terrainLoading ? "Sampling terrain…" : "Download printable report"}</button>
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3"><div className="flex items-center gap-2 text-[11px] font-semibold text-white"><Crosshair className="h-3.5 w-3.5 text-cyan-300" />Map focus</div><p className="mt-1 text-[10px] leading-relaxed text-slate-400">Select a report item to show its map layer where available and outline the {selectedParcel ? "selected parcel" : "study boundary"}. Outside shows the nearby 1 km ring.</p><div className="mt-2 flex gap-1.5"><button type="button" aria-pressed={focusScope === "inside"} onClick={() => setFocusScope("inside")} className={`rounded-lg px-2.5 py-1 text-[10px] ${focusScope === "inside" ? "bg-cyan-400 text-slate-950" : "border border-white/15 text-slate-300"}`}>Inside boundary</button><button type="button" aria-pressed={focusScope === "outside"} onClick={() => setFocusScope("outside")} className={`rounded-lg px-2.5 py-1 text-[10px] ${focusScope === "outside" ? "bg-cyan-400 text-slate-950" : "border border-white/15 text-slate-300"}`}>Nearby outside</button></div>{reportFocus && <p className="mt-2 text-[10px] text-amber-200">Gold marks the visual focus. The report still analyzes the pin or drawn shape; source layers may extend beyond the focus.</p>}</div>
          <EvidenceSummary report={report} />
          <p className="border-t border-white/10 pt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-cyan-300">Terrain</p>
          <FindingCard title="Ground elevation" finding={report.elevation} active={reportFocus === 'elevation'} onFocus={() => focusOn('elevation')} value={report.elevation.value == null ? null : `${Math.round(report.elevation.value).toLocaleString()} m`} />
          {shape.kind !== "pin" && <TerrainCard terrain={terrain} loading={terrainLoading} error={terrainError} onLocate={locate} onRetry={() => { refreshTerrain.current = true; setTerrainNonce((value) => value + 1); }} />}
          <p className="border-t border-white/10 pt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-cyan-300">Water and hazards</p>
          <FindingCard title="FEMA flood mapping" finding={report.flood} active={reportFocus === 'flood'} onFocus={() => focusOn('flood')} value={report.flood.value?.length ? report.flood.value.map((zone) => `${zone.zone}${zone.special ? " · special flood hazard" : ""}`).join("; ") : null} />
          <FindingCard title="Mapped waterways" finding={report.waterways} active={reportFocus === 'waterways'} onFocus={() => focusOn('waterways')} value={report.waterways.value == null ? null : `${report.waterways.value.toLocaleString()} flowline feature${report.waterways.value === 1 ? "" : "s"}`} />
          <FindingCard title="Mapped wetlands" finding={report.wetlands} active={reportFocus === 'wetlands'} onFocus={() => focusOn('wetlands')} value={featureCount(report.wetlands.value, "feature")} details={report.wetlands.value?.items.map((item) => [item.name, item.detail].filter(Boolean).join(" · "))} />
          <FindingCard title="Mapped faults" finding={report.faults} active={reportFocus === 'faults'} onFocus={() => focusOn('faults')} value={featureCount(report.faults.value, "fault trace")} details={report.faults.value?.items.map((item) => [item.name, item.detail].filter(Boolean).join(" · "))} />
          <p className="border-t border-white/10 pt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-cyan-300">Land and environment</p>
          <FindingCard title="Public parcel records" finding={report.parcels} active={reportFocus === 'parcels'} onFocus={() => focusOn('parcels')} value={featureCount(report.parcels.value, "parcel")} details={report.parcels.value?.items.map(parcelDetail)} links={report.parcels.value?.items.map((item) => ({ label: `${item.state} · ${item.id || item.county || "Parcel"} source`, url: item.recordUrl || item.sourceUrl }))} />
          <FindingCard title="Soil map units" finding={report.soils} active={reportFocus === 'soils'} onFocus={() => focusOn('soils')} value={report.soils.value == null ? null : `${report.soils.value.length} unit${report.soils.value.length === 1 ? "" : "s"}`} details={report.soils.value?.map((item) => `${item.symbol || item.key} · ${item.name}`)} />
          <FindingCard title="EPA regulated facilities" finding={report.facilities} active={reportFocus === 'facilities'} onFocus={() => focusOn('facilities')} value={featureCount(report.facilities.value, "facility")} details={report.facilities.value?.items.map(facilityDetail)} />
          <FindingCard title="Census tract context" finding={report.census} active={reportFocus === 'census'} onFocus={() => focusOn('census')} value={report.census.value?.tract ?? null} details={report.census.value ? [report.census.value.population == null ? "" : `Population estimate: ${report.census.value.population.toLocaleString()}`, report.census.value.medianHouseholdIncome == null ? "" : `Median household income: $${report.census.value.medianHouseholdIncome.toLocaleString()}`, report.census.value.povertyPercent == null ? "" : `People below poverty level: ${report.census.value.povertyPercent}%`].filter(Boolean) : undefined} />
          <p className="border-t border-white/10 pt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-cyan-300">Transportation</p>
          <FindingCard title="Colorado highways" finding={report.roads} active={reportFocus === 'roads'} onFocus={() => focusOn('roads')} value={featureCount(report.roads.value, "segment")} details={report.roads.value?.items.map(roadDetail)} />
          <FindingCard title={`Fatal crashes (${safetyYear})`} finding={report.crashes} active={reportFocus === "crashes"} onFocus={() => focusOn("crashes")} value={featureCount(report.crashes.value, "fatal crash")} details={report.crashes.value?.items.map((item) => [item.date, item.road, [item.city, item.state].filter(Boolean).join(", "), item.fatalities == null ? "" : `${item.fatalities} fatalities`].filter(Boolean).join(" · "))} />
          <p className="border-t border-white/10 pt-3 text-[11px] leading-relaxed text-slate-400">Public GIS screening is preliminary. A blank result is not proof of absence. Mapped boundaries and point elevations are not a survey, flood determination, or site engineering assessment.</p>
        </>}
      </div>}
    </div>}
    <style jsx global>{`.li-vertex { width: 16px; height: 16px; border: 3px solid white; border-radius: 50%; background: #06b6d4; box-shadow: 0 0 0 3px rgba(8,47,73,.75), 0 2px 10px #0008; cursor: grab; } .li-vertex:active { cursor: grabbing; } .li-vertex:focus-visible { outline: 3px solid #facc15; outline-offset: 4px; }`}</style>
  </div>;
}

function featureCount<T>(value: FeatureSet<T> | null, singular: string) {
  return value == null ? null : `${value.count.toLocaleString()} ${singular}${value.count === 1 ? "" : "s"}`;
}

function parcelDetail(item: Parcel) {
  return [item.id || "Parcel", item.address, [item.county, item.state].filter(Boolean).join(", "), item.acres == null ? "" : `${item.acres} acres`, item.zoning ? `Zoning: ${item.zoning}` : "", item.landUse ? `Reported use: ${item.landUse}` : "", item.ownerType ? `Owner type: ${item.ownerType}` : "", item.landValue == null ? "" : `Reported land value: $${item.landValue.toLocaleString()}`, item.received ? `Data: ${item.received}` : ""].filter(Boolean).join(" · ");
}

function roadDetail(item: Road) {
  return [item.route, item.county, item.className, item.aadt == null ? "" : `AADT ${item.aadt.toLocaleString()}${item.aadtYear ? ` (${item.aadtYear})` : ""}`, item.speed == null ? "" : `${item.speed} mph`, item.lanes == null ? "" : `${item.lanes} through lanes`].filter(Boolean).join(" · ");
}

function facilityDetail(item: Facility) {
  return [item.name, [item.city, item.state].filter(Boolean).join(", "), item.programs.length ? item.programs.join("/" ) : "", item.compliance, item.accuracyMeters == null ? "" : `Location accuracy ${Math.round(item.accuracyMeters)} m`].filter(Boolean).join(" · ");
}

const FINDING_ICONS = { "Ground elevation": Mountain, "FEMA flood mapping": Waves, "Mapped waterways": Droplets, "Mapped wetlands": Leaf, "Mapped faults": Activity, "Public parcel records": Layers3, "Soil map units": Sprout, "EPA regulated facilities": Factory, "Census tract context": Users, "Colorado highways": Route, "Fatal crashes (2024)": CarFront } as const;

function FindingCard<T>({ title, finding, value, details, links, active, onFocus }: { title: string; finding: Finding<T>; value: string | null; details?: string[]; links?: { label: string; url: string }[]; active: boolean; onFocus: () => void }) {
  const Icon = FINDING_ICONS[title as keyof typeof FINDING_ICONS] ?? MapPin;
  return <section className={`rounded-xl border bg-white/[0.04] p-3 ${active ? "border-amber-300/70 ring-1 ring-amber-300/30" : "border-white/10"}`}>
    <div className="flex items-center justify-between gap-2"><button type="button" onClick={onFocus} aria-pressed={active} title={active ? "Clear map focus" : `Focus ${title} on map`} className="inline-flex items-center gap-1.5 text-left text-xs font-semibold text-white hover:text-cyan-200"><Icon className="h-3.5 w-3.5 shrink-0 text-cyan-300" /><span>{title}</span><Crosshair className={`h-3 w-3 shrink-0 ${active ? "text-amber-300" : "text-slate-500"}`} /></button><span className={`rounded-full px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider ${finding.status === "found" ? "bg-cyan-400/15 text-cyan-200" : finding.status === "none" || finding.status === "outside" ? "bg-slate-400/15 text-slate-300" : "bg-amber-400/15 text-amber-200"}`}>{finding.status === "none" ? "No mapped result" : finding.status === "outside" ? "Outside coverage" : finding.status}</span></div>
    {value && <p className="mt-2 text-[16px] font-semibold leading-snug text-white">{value}</p>}
    {!!details?.length && <ul className="mt-2 space-y-1 border-l border-cyan-400/30 pl-2 text-[10px] leading-relaxed text-slate-200">{details.map((detail, index) => <li key={`${index}-${detail}`}>{detail}</li>)}</ul>}
    {!!links?.length && <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">{links.filter((link) => link.url.startsWith("https://")).map((link, index) => <a key={`${index}-${link.url}`} href={link.url} target="_blank" rel="noopener noreferrer" className="text-[10px] text-cyan-300 underline underline-offset-2">{link.label} ↗</a>)}</div>}
    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">{finding.note}</p>
    <p className="mt-2 text-[10px] leading-relaxed text-slate-400">Coverage: {finding.coverage}<br />Data age: {finding.freshness}</p>
    <a href={finding.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-[10px] text-cyan-300 underline decoration-cyan-300/40 underline-offset-2 hover:text-white">{finding.source} ↗</a>
  </section>;
}
