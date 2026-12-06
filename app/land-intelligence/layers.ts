import type { AtlasLayer } from "@/components/atlas/types";
import type { ExpressionSpecification } from "maplibre-gl";
import { arcgisExportTiles } from "@/utils/geo/arcgis";
import { SOIL_CATEGORIES } from "./soil";
import { PARCEL_CATEGORIES } from "./parcel-sources";
import { CRASH_SOURCE } from "./crash";
import { FACILITY_STATUSES } from "./facility";
import { MARKET_LAYERS, PARCEL_VALUE_LAYER, fillColorExpression, type MarketLayerId } from "./market-layers";
import { PRICE_CLASSES } from "./recent-sales";
import { UNDERGROUND_KEY } from "./underground";
import { PERMIT_KINDS } from "./permits";
import { DISTRESS_COLORS } from "./distress";

// Later entries draw on top: point layers (crashes, facilities) stay above fills and rasters.
export const LAND_OVERLAYS = [
  { id: "flood", label: "Flood zones", scope: "U.S. mapped areas", source: "FEMA NFHL", url: "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer", layer: 28, minzoom: 7, opacity: 0.56 },
  { id: "wetlands", label: "Wetlands", scope: "U.S. mapped areas", source: "USFWS NWI", url: "https://fwspublicservices.wim.usgs.gov/wetlandsmapservice/rest/services/Wetlands/MapServer", layer: 0, minzoom: 8, opacity: 0.65 },
  { id: "waterways", label: "Waterways", scope: "U.S. legacy dataset", source: "USGS NHD", url: "https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer", layer: 6, minzoom: 8, opacity: 0.65 },
  { id: "faults", label: "Mapped faults", scope: "U.S. 2020 release", source: "USGS Qfaults", url: "https://earthquake.usgs.gov/arcgis/rest/services/haz/Qfaults/MapServer", layer: 21, minzoom: 5, opacity: 0.8 },
  { id: "roads", states: ["CO"], label: "Highway segments", scope: "Colorado pilot", source: "CDOT", url: "https://dtdapps.codot.gov/server/rest/services/Webapps/HighwaySegments/MapServer", layer: 2, minzoom: 9, opacity: 0.8 },
  // Federal surface management: BLM, Forest Service, other federal, state trust (State Land Board) and tribal land (public domain).
  { id: "land-status", label: "Public land ownership", scope: "U.S. · federal and state trust land", source: "BLM Surface Management Agency", url: "https://gis.blm.gov/arcgis/rest/services/lands/BLM_Natl_SMA_Cached_without_PriUnk/MapServer", layer: 0, minzoom: 6, opacity: 0.45, type: "tiles" },
  // Market choropleths (Phase 5): fills beneath soils and parcels. Only one is shown at a time (LandApp keeps them exclusive).
  { id: "market-value", label: "Home values (tracts)", scope: "U.S. · ACS 2020–2024 median", source: "Census ACS · TIGERweb", url: "https://www.census.gov/programs-surveys/acs/data/summary-file.html", layer: 0, minzoom: 9, opacity: 0.62, type: "vector" },
  { id: "market-rent", label: "Rents (tracts)", scope: "U.S. · ACS 2020–2024 median", source: "Census ACS · TIGERweb", url: "https://www.census.gov/programs-surveys/acs/data/summary-file.html", layer: 0, minzoom: 9, opacity: 0.62, type: "vector" },
  { id: "market-trend", label: "Home price change, 5 yr (tracts)", scope: "U.S. · FHFA tract index", source: "FHFA HPI · TIGERweb", url: "https://www.fhfa.gov/data/hpi/datasets", layer: 0, minzoom: 9, opacity: 0.62, type: "vector" },
  { id: "market-hmda", states: ["CO","LA"], label: "Purchase prices (CO, LA tracts)", scope: "Colorado and Louisiana · HMDA 2025 median, financed purchases", source: "FFIEC / CFPB HMDA · TIGERweb", url: "https://ffiec.cfpb.gov/data-browser/", layer: 0, minzoom: 9, opacity: 0.62, type: "vector" },
  { id: "market-dom", states: ["CO","LA"], label: "Days on market (CO counties, LA parishes)", scope: "Colorado and Louisiana · median, monthly", source: "Realtor.com Economic Research", url: "https://www.realtor.com/research/data/", layer: 0, minzoom: 5, opacity: 0.55, type: "vector" },
  { id: "market-price-cuts", states: ["CO","LA"], label: "Price cuts (CO counties, LA parishes)", scope: "Colorado and Louisiana · share of listings, monthly", source: "Realtor.com Economic Research", url: "https://www.realtor.com/research/data/", layer: 0, minzoom: 5, opacity: 0.55, type: "vector" },
  { id: "market-permits", label: "New construction (counties)", scope: "U.S. · permits per 1,000 homes", source: "Census Building Permits Survey", url: "https://www.census.gov/construction/bps/", layer: 0, minzoom: 5, opacity: 0.55, type: "vector" },
  { id: "soils", label: "Soil map units", scope: "U.S. survey areas", source: "USDA NRCS", url: "https://apps.geo.fpac.usda.gov/nrcs-geodata/rest/services/soils/cg_soils/MapServer/0", layer: 0, minzoom: 12, opacity: 0.58, type: "vector" },
  { id: "parcels", label: "Parcel boundaries", scope: "CO, UT, WA, FL, NC, WI, LA public sources", source: "State and county GIS", url: "https://gis.utah.gov/products/sgid/cadastre/parcels/", layer: 0, minzoom: 14, opacity: 0.7, type: "vector" },
  { id: "parcel-vacant", label: "Vacant land (parcels)", scope: "Parcels whose published land use says vacant", source: "State parcel GIS", url: "https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/MapServer", layer: 0, minzoom: 14, opacity: 1, type: "vector" },
  { id: "parcel-value", label: "Parcel value per acre", scope: "CO, WA, FL, NC, WI statewide value fields; UT county market value (UGRC LIR)", source: "State parcel GIS", url: "https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/MapServer", layer: 0, minzoom: 14, opacity: 0.8, type: "vector" },
  { id: "contours", label: "Elevation contours", scope: "U.S. large-scale topography", source: "USGS The National Map", url: "https://carto.nationalmap.gov/arcgis/rest/services/contours/MapServer", layer: 19, minzoom: 12, opacity: 0.75 },
  // CSFS asks that its data be viewed from its own services, not rehosted: these are CSFS's cached tiles (levels 0–16).
  { id: "wildfire-wui", states: ["CO"], label: "Wildfire risk to homes (WUI)", scope: "Colorado · CSFS CO-WRA 2022", source: "Colorado State Forest Service", url: "https://tiles.arcgis.com/tiles/unh8qj8OkZd7wlfi/arcgis/rest/services/2022_Wildland_Urban_Interface_Risk_v2/MapServer", layer: 0, minzoom: 7, opacity: 0.6, type: "tiles" },
  // ECMC withdrew its public map service in Nov 2026; Colorado DNR still publishes the well spots as vector tiles.
  // Louisiana Phase L2 (LOUISIANA_PHASE2.md): NOAA's own cached tiles (public domain) and LDOTD bridges ("no use limitations").
  // Modeled scenarios, not flood zones: the parcel inspection never reads these as a property's exposure.
  { id: "surge-cat1", label: "Storm surge, Category 1 (NHC)", scope: "Gulf and Atlantic coasts · NOAA NHC SLOSH, modeled", source: "NOAA/NWS National Hurricane Center", url: "https://tiles.arcgis.com/tiles/C8EMgrsFcRFL6LrL/arcgis/rest/services/Storm_Surge_HazardMaps_Category1_v3/MapServer", layer: 0, minzoom: 6, opacity: 0.6, type: "tiles" },
  { id: "surge-cat3", label: "Storm surge, Category 3 (NHC)", scope: "Gulf and Atlantic coasts · NOAA NHC SLOSH, modeled", source: "NOAA/NWS National Hurricane Center", url: "https://tiles.arcgis.com/tiles/C8EMgrsFcRFL6LrL/arcgis/rest/services/Storm_Surge_HazardMaps_Category3_v3/MapServer", layer: 0, minzoom: 6, opacity: 0.6, type: "tiles" },
  { id: "slr-3ft", label: "Sea-level rise, 3 ft (NOAA)", scope: "U.S. coasts · NOAA Office for Coastal Management, modeled", source: "NOAA Office for Coastal Management", url: "https://coast.noaa.gov/arcgis/rest/services/dc_slr/slr_3ft/MapServer", layer: 0, minzoom: 6, opacity: 0.55, type: "tiles" },
  { id: "la-bridge-map", states: ["LA"], label: "Bridges (Louisiana)", scope: "Louisiana · LDOTD bridge route events", source: "Louisiana DOTD", url: "https://maps.dotd.la.gov/road/rest/services/Roads_and_Highways_OpenData/MapServer", layer: 24, minzoom: 11, opacity: 0.9 },
  { id: "oil-gas-wells", states: ["CO"], label: "Oil and gas wells", scope: "Colorado · ECMC well locations (DNR tiles)", source: "ECMC via Colorado DNR", url: "https://gisdnr.state.co.us/arcgis/rest/services/Hosted/Wells_Tile/VectorTileServer", layer: 0, minzoom: 10, opacity: 1, type: "vector" },
  { id: "crashes", label: "Fatal crash history", scope: "U.S. mapped fatal crashes; verified year in Community Safety", source: "USDOT BTS / NHTSA FARS", url: CRASH_SOURCE, layer: 0, minzoom: 8, opacity: 1, type: "vector" },
  { id: "facilities", label: "Regulated facilities", scope: "U.S. reported points", source: "EPA ECHO", url: "https://echogeo.epa.gov/arcgis/rest/services/ECHO/Facilities/MapServer", layer: 0, minzoom: 10, opacity: 0.85, type: "vector" },
  { id: "underground", label: "Underground & mines", scope: "Colorado undermined areas · U.S. historical mine symbols", source: "DRMS · USGS USMIN · CGS", url: "https://mrdata.usgs.gov/usmin/", layer: 0, minzoom: 11, opacity: 1, type: "vector" },
  { id: "recent-sales", states: ["CO"], label: "Recent home sales", scope: "Colorado · Denver, Adams, Douglas live; elsewhere the statewide last sale", source: "Denver · Adams · Douglas open data · Colorado parcels", url: "https://opendata-geospatialdenver.hub.arcgis.com/", layer: 0, minzoom: 15, opacity: 1, type: "vector" },
  { id: "permits", states: ["CO"], label: "Building permits", scope: "Douglas and Boulder County (unincorporated), Denver · last 24 months", source: "Douglas · Denver · Boulder County open data", url: "https://www.arcgis.com/home/item.html?id=bae83f42458a494db9eaea8391f6a060", layer: 0, minzoom: 14, opacity: 1, type: "vector" },
  { id: "comps", states: ["CO"], label: "Comparable sales", scope: "Selected Boulder County parcel", source: "Boulder County Assessor", url: "https://bouldercounty.gov/property-and-land/assessor/data-download/", layer: 0, minzoom: 0, opacity: 1, type: "vector" },
  { id: "distress", states: ["CO"], label: "Distressed Property", scope: "Colorado · permitted publications and reviewed imports", source: "Source details in property research", url: "https://bouldercounty.gov/property-and-land/public-trustee/foreclosure/", layer: 0, minzoom: 4, opacity: 1, type: "vector" },
] as const;
const isMarket = (id: string): id is MarketLayerId => id in MARKET_LAYERS;
const money = (value: unknown) => typeof value === "number" ? `$${Math.round(value).toLocaleString()}` : "no estimate";

export const LAND_LAYERS: AtlasLayer[] = LAND_OVERLAYS.map((item): AtlasLayer => ({
  id: `land-${item.id}`, label: item.label, group: "Land context", description: item.scope,
  citation: { label: item.source, href: item.url },
  clickable: item.id === "distress" ? ["land-distress-points", "land-distress-clusters", "land-distress-parcels"] : item.id === "soils" ? ["land-soils-fill"] : item.id === "parcels" ? ["land-parcels-fill"] : item.id === "crashes" ? ["land-crashes-points"] : item.id === "facilities" ? ["land-facilities-points"] : item.id === "comps" ? ["land-comps-points"] : item.id === "recent-sales" ? ["land-recent-sales-points"] : item.id === "permits" ? ["land-permits-points"] : item.id === "underground" ? ["land-underground-points", "land-underground-openings", "land-underground-undermined"] : item.id === "parcel-value" ? ["land-parcel-value-fill"] : isMarket(item.id) ? [`land-${item.id}-fill`] : undefined,
  hoverLabel: item.id === "distress" ? (feature) => `${feature.properties?.point_count ? `${feature.properties.point_count} parcels / ${feature.properties.recordCount} records - click to zoom` : feature.properties?.address || "Published property notice"} - ${feature.properties?.state || "current status unverified"}${feature.properties?.approximate ? " - approximate location" : ""}` : item.id === "underground" ? (feature) => {
    const p = feature.properties ?? {};
    return p.layer === "undermined" ? `${p.label} · mapped workings + 100 ft (DRMS)${p.depth ? ` · depth ${p.depth}` : ""}` : p.layer === "opening" ? `${p.label} (CGS inventory, forest land)` : `${p.label}${p.topo ? ` · ${p.topo}` : ""} (USGS topo symbol)`;
  } : item.id === "permits" ? (feature) => {
    const p = feature.properties ?? {};
    return `${p.date} · ${p.label}${typeof p.valuation === "number" ? ` · ${money(p.valuation)} declared` : ""}${p.address ? ` · ${p.address}` : ""} (${p.jurisdiction} permit ${p.id})`;
  } : item.id === "recent-sales" ? (feature) => {
    const p = feature.properties ?? {};
    return `${p.date} · ${money(Number(p.price))} · ${p.propertyClass}${p.source === "denver" || p.source === "county" ? ` · ${p.deed} (${p.county}, recorded sale)` : " · last sale on the statewide layer (updated yearly)"}${p.address ? ` · ${p.address}` : ""}`;
  } : isMarket(item.id) ? (feature) => {
    const p = feature.properties ?? {};
    if (item.id === "market-value") return `${p.name}: ${p.valueBound === "at_least" ? "≥" : ""}${money(p.medianValue)} median value${p.valueReliability === "low" ? " (low reliability)" : ""}`;
    if (item.id === "market-rent") return `${p.name}: ${p.rentBound === "at_least" ? "≥" : ""}${money(p.medianRent)} median rent${p.rentReliability === "low" ? " (low reliability)" : ""}`;
    if (item.id === "market-trend") return `${p.name}: ${typeof p.fiveYear === "number" ? `${p.fiveYear >= 0 ? "+" : ""}${(p.fiveYear * 100).toFixed(1)}% over 5 yr to ${p.trendYear}` : "no FHFA tract index"}`;
    if (item.id === "market-hmda") return `${p.name}: ${typeof p.hmdaMedian === "number" ? `${money(p.hmdaMedian)} median purchase price (${p.hmdaN} financed purchases, 2025)` : "fewer than 5 recorded purchases or outside Colorado"} · HMDA`;
    if (item.id === "market-dom") return `${p.name}: ${typeof p.dom === "number" ? `${p.dom} median days on market (${Number(p.activeListings).toLocaleString()} active, ${p.listingMonth})` : "no listing statistics"} · Realtor.com`;
    if (item.id === "market-price-cuts") return `${p.name}: ${typeof p.reducedShare === "number" ? `${(p.reducedShare * 100).toFixed(0)}% of listings with a price cut (${p.listingMonth})` : "no listing statistics"} · Realtor.com`;
    return `${p.name}: ${typeof p.permitsPerThousand === "number" ? `${p.permitsPerThousand.toFixed(1)} per 1,000 homes (${Number(p.permitUnits).toLocaleString()} units, ${p.permitYear})` : "no permit record"}`;
  } : item.id === "parcel-value" ? (feature) => {
    const p = feature.properties ?? {};
    return typeof p.valuePerAcre === "number" ? `${p.address || p.id || "Parcel"}: $${Math.round(p.valuePerAcre).toLocaleString()} per acre (${p.valueBasis} $${Number(p.totalValue).toLocaleString()})` : `${p.address || p.id || "Parcel"}: no published value`;
  } : item.id === "comps" ? (feature) => String(feature.properties?.label ?? "Comparable sale") : item.id === "soils" ? (feature) => String(feature.properties?.muname ?? "Soil map unit") : item.id === "parcels" ? (feature) => String(feature.properties?.address || feature.properties?.id || "Parcel") : item.id === "crashes" ? () => "2024 fatal crash record" : item.id === "facilities" ? (feature) => `${feature.properties?.name ?? "EPA facility"} · ${feature.properties?.statusLabel ?? ""}` : undefined,
  install(map) {
    const sourceId = `land-${item.id}-source`;
    if (item.id === "soils") {
      map.addSource(sourceId, { type: "geojson", data: { type: "FeatureCollection", features: [] }, attribution: `<a href="${item.url}" target="_blank">USDA NRCS SSURGO</a>` });
      const color: unknown[] = ["match", ["get", "category"]];
      for (const category of SOIL_CATEGORIES) color.push(category.id, category.color);
      color.push("#88a991");
      map.addLayer({ id: "land-soils-fill", type: "fill", source: sourceId, minzoom: 12, paint: { "fill-color": color as ExpressionSpecification, "fill-opacity": 0.62 } });
      map.addLayer({ id: "land-soils-outline", type: "line", source: sourceId, minzoom: 12, paint: { "line-color": "#334155", "line-width": 0.8, "line-opacity": 0.75 } });
      map.addLayer({ id: "land-soils-selected", type: "line", source: sourceId, minzoom: 12, filter: ["==", ["get", "objectid"], -1], paint: { "line-color": "#f8fafc", "line-width": 3 } });
      return ["land-soils-fill", "land-soils-outline", "land-soils-selected"];
    }
    if (item.id === "parcels") {
      map.addSource(sourceId, { type: "geojson", data: { type: "FeatureCollection", features: [] }, attribution: "Public state and county parcel GIS" });
      map.addSource("land-parcels-selected-source", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      const color: unknown[] = ["match", ["get", "category"]];
      for (const category of PARCEL_CATEGORIES) color.push(category.id, category.color);
      color.push("#a5aab2");
      map.addLayer({ id: "land-parcels-fill", type: "fill", source: sourceId, minzoom: 14, paint: { "fill-color": color as ExpressionSpecification, "fill-opacity": 0.84 } });
      map.addLayer({ id: "land-parcels-outline", type: "line", source: sourceId, minzoom: 14, paint: { "line-color": "#f8fafc", "line-width": 1.15, "line-opacity": 0.88 } });
      map.addLayer({ id: "land-parcels-selected-fill", type: "fill", source: "land-parcels-selected-source", minzoom: 0, paint: { "fill-color": "#facc15", "fill-opacity": 0.22 } });
      map.addLayer({ id: "land-parcels-selected-halo", type: "line", source: "land-parcels-selected-source", minzoom: 0, paint: { "line-color": "#0f172a", "line-width": 7, "line-opacity": 0.9 } });
      map.addLayer({ id: "land-parcels-selected", type: "line", source: "land-parcels-selected-source", minzoom: 0, paint: { "line-color": "#facc15", "line-width": 4, "line-opacity": 1 } });
      return ["land-parcels-fill", "land-parcels-outline", "land-parcels-selected-fill", "land-parcels-selected-halo", "land-parcels-selected"];
    }
    if (item.id === "crashes") {
      map.addSource(sourceId, { type: "geojson", data: { type: "FeatureCollection", features: [] }, attribution: `<a href="${CRASH_SOURCE}" target="_blank">USDOT BTS / NHTSA FARS</a>` });
      map.addLayer({ id: "land-crashes-halo", type: "circle", source: sourceId, minzoom: 8, paint: { "circle-radius": 9, "circle-color": "#fb7185", "circle-opacity": 0.2 } });
      map.addLayer({ id: "land-crashes-points", type: "circle", source: sourceId, minzoom: 8, paint: { "circle-radius": 5, "circle-color": "#e11d48", "circle-stroke-color": "#fff", "circle-stroke-width": 1.5 } });
      return ["land-crashes-halo", "land-crashes-points"];
    }
    if (item.id === "facilities") {
      // Own points instead of EPA's raster icons: one color per compliance status (see the map key), violations drawn on top.
      map.addSource(sourceId, { type: "geojson", data: { type: "FeatureCollection", features: [] }, attribution: `<a href="https://echo.epa.gov/" target="_blank">EPA ECHO</a>` });
      const color: unknown[] = ["match", ["get", "status"]];
      for (const status of FACILITY_STATUSES) color.push(status.id, status.color);
      color.push("#94a3b8");
      map.addLayer({ id: "land-facilities-points", type: "circle", source: sourceId, minzoom: item.minzoom, layout: { "circle-sort-key": ["get", "rank"] }, paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 4.5, 15, 7.5], "circle-color": color as ExpressionSpecification, "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.75, "circle-opacity": 0.95 } });
      return ["land-facilities-points"];
    }
    if (isMarket(item.id)) {
      const def = MARKET_LAYERS[item.id];
      const reliability = item.id === "market-value" ? "valueReliability" : item.id === "market-rent" ? "rentReliability" : "";
      map.addSource(sourceId, { type: "geojson", data: { type: "FeatureCollection", features: [] }, attribution: `<a href="${item.url}" target="_blank">${item.source}</a>` });
      // Areas without a value stay unshaded; low-reliability ACS estimates are faded (not hidden).
      map.addLayer({ id: `land-${item.id}-fill`, type: "fill", source: sourceId, minzoom: item.minzoom, filter: ["!=", ["get", def.property], null], paint: { "fill-color": fillColorExpression(def) as ExpressionSpecification, "fill-opacity": reliability ? ["case", ["==", ["get", reliability], "low"], 0.22, item.opacity] as ExpressionSpecification : item.opacity } });
      map.addLayer({ id: `land-${item.id}-outline`, type: "line", source: sourceId, minzoom: item.minzoom, paint: { "line-color": "#f8fafc", "line-width": 0.6, "line-opacity": 0.45 } });
      return [`land-${item.id}-fill`, `land-${item.id}-outline`];
    }
    if (item.id === "parcel-value") {
      // Shares the parcel source (installed just before) so the parcels are fetched once.
      if (!map.getSource("land-parcels-source")) return [];
      map.addLayer({ id: "land-parcel-value-fill", type: "fill", source: "land-parcels-source", minzoom: item.minzoom, filter: ["!=", ["get", PARCEL_VALUE_LAYER.property], null], paint: { "fill-color": fillColorExpression(PARCEL_VALUE_LAYER) as ExpressionSpecification, "fill-opacity": item.opacity } });
      return ["land-parcel-value-fill"];
    }
    if (item.id === "underground") {
      map.addSource(sourceId, { type: "geojson", data: { type: "FeatureCollection", features: [] }, attribution: "Colorado DRMS · USGS USMIN · Colorado Geological Survey" });
      if (!map.hasImage("li-undermined-hatch")) {
        // A 12 px diagonal hatch in the undermined purple, so mapped workings read as "below the surface" over any basemap.
        const size = 12, data = new Uint8Array(size * size * 4);
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          const on = (x + y) % size < 2, i = (y * size + x) * 4;
          data.set(on ? [168, 85, 247, 235] : [88, 28, 135, 70], i);
        }
        map.addImage("li-undermined-hatch", { width: size, height: size, data });
      }
      const kindColor = ["match", ["get", "kind"], ...UNDERGROUND_KEY.kinds.flatMap((kind, index) => [index, kind.color]), "#94a3b8"] as unknown as ExpressionSpecification;
      const isLayer = (name: string) => ["==", ["get", "layer"], name] as unknown as ExpressionSpecification;
      map.addLayer({ id: "land-underground-undermined", type: "fill", source: sourceId, minzoom: 11, filter: isLayer("undermined"), paint: { "fill-pattern": "li-undermined-hatch", "fill-opacity": 0.85 } });
      map.addLayer({ id: "land-underground-undermined-glow", type: "line", source: sourceId, minzoom: 11, filter: isLayer("undermined"), paint: { "line-color": UNDERGROUND_KEY.undermined.color, "line-width": 7, "line-blur": 5, "line-opacity": 0.55 } });
      map.addLayer({ id: "land-underground-undermined-edge", type: "line", source: sourceId, minzoom: 11, filter: isLayer("undermined"), paint: { "line-color": "#e9d5ff", "line-width": 1.2, "line-opacity": 0.9 } });
      map.addLayer({ id: "land-underground-areas", type: "fill", source: sourceId, minzoom: 12, filter: isLayer("usmin-area"), paint: { "fill-color": kindColor, "fill-opacity": 0.32, "fill-outline-color": kindColor } });
      map.addLayer({ id: "land-underground-glow", type: "circle", source: sourceId, minzoom: 12, filter: isLayer("usmin"), paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 6, 17, 13], "circle-color": kindColor, "circle-blur": 1, "circle-opacity": 0.5 } });
      map.addLayer({ id: "land-underground-points", type: "circle", source: sourceId, minzoom: 12, filter: isLayer("usmin"), paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 2.5, 17, 5], "circle-color": kindColor, "circle-stroke-color": "#0b1020", "circle-stroke-width": 1 } });
      // CGS openings: a ring whose weight rises with the hazard rating (0 none … 3 extreme).
      map.addLayer({ id: "land-underground-openings", type: "circle", source: sourceId, minzoom: 11, filter: isLayer("opening"), paint: { "circle-radius": ["+", 4, ["*", 1.2, ["max", 0, ["get", "hazard"]]]], "circle-color": UNDERGROUND_KEY.opening.color, "circle-stroke-color": ["step", ["get", "hazard"], "#ffffff", 2, "#ef4444"], "circle-stroke-width": ["step", ["get", "hazard"], 1.2, 2, 2.4] } });
      return ["land-underground-undermined", "land-underground-undermined-glow", "land-underground-undermined-edge", "land-underground-areas", "land-underground-glow", "land-underground-points", "land-underground-openings"];
    }
    if (item.id === "distress") {
      map.addSource(sourceId, { type: "geojson", data: { type: "FeatureCollection", features: [] }, cluster: true, clusterRadius: 48, clusterMaxZoom: 14,
        clusterProperties: { recordCount: ["+", ["get", "recordCount"]] } });
      map.addSource("land-distress-parcels-source", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      const colors = ["match", ["get", "kind"], "foreclosure", DISTRESS_COLORS.foreclosure, ...Object.entries(DISTRESS_COLORS).filter(([kind]) => kind !== "foreclosure").flat(), "#94a3b8"] as ExpressionSpecification;
      map.addLayer({ id: "land-distress-parcels", type: "fill", source: "land-distress-parcels-source", minzoom: 13, paint: { "fill-color": colors, "fill-opacity": ["case", ["boolean", ["get", "selected"], false], 0.23, 0.07] } });
      map.addLayer({ id: "land-distress-edges", type: "line", source: "land-distress-parcels-source", minzoom: 13, filter: ["!=", ["get", "approximate"], true], paint: { "line-color": colors, "line-width": ["case", ["boolean", ["get", "selected"], false], 4, 1.8], "line-opacity": 0.9 } });
      map.addLayer({ id: "land-distress-edges-review", type: "line", source: "land-distress-parcels-source", minzoom: 13, filter: ["==", ["get", "approximate"], true], paint: { "line-color": colors, "line-width": ["case", ["boolean", ["get", "selected"], false], 4, 1.8], "line-opacity": 0.9, "line-dasharray": [3, 2] } });
      map.addLayer({ id: "land-distress-clusters", type: "circle", source: sourceId, minzoom: 4, filter: ["has", "point_count"], paint: { "circle-color": "#155e75", "circle-stroke-color": "#a5f3fc", "circle-stroke-width": 2, "circle-radius": ["step", ["get", "point_count"], 18, 10, 23, 100, 29] } });
      map.addLayer({ id: "land-distress-cluster-count", type: "symbol", source: sourceId, minzoom: 4, filter: ["has", "point_count"], layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": 12 }, paint: { "text-color": "#ffffff" } });
      map.addLayer({ id: "land-distress-points", type: "circle", source: sourceId, minzoom: 4, filter: ["!", ["has", "point_count"]], paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 6, 13, 10, 17, 12], "circle-color": colors, "circle-stroke-color": ["case", ["boolean", ["get", "selected"], false], "#ffffff", "#0f172a"], "circle-stroke-width": ["case", ["boolean", ["get", "selected"], false], 4, 2], "circle-opacity": ["match", ["get", "state"], "confirmed", 1, "historical", 0.65, 0.9] } });
      map.addLayer({ id: "land-distress-labels", type: "symbol", source: sourceId, minzoom: 12, filter: ["!", ["has", "point_count"]], layout: { "text-field": ["get", "markerLabel"], "text-size": 9, "text-allow-overlap": true }, paint: { "text-color": "#0f172a" } });
      return ["land-distress-parcels", "land-distress-edges", "land-distress-edges-review", "land-distress-clusters", "land-distress-cluster-count", "land-distress-points", "land-distress-labels"];
    }
    if (item.id === "recent-sales") {
      map.addSource(sourceId, { type: "geojson", data: { type: "FeatureCollection", features: [] }, attribution: "City and County of Denver (CC BY 3.0) · Adams and Douglas counties (CC BY 4.0) · Colorado OIT parcels" });
      // Fill = price class. Live county records get a white ring; statewide last sales (yearly, older) a thinner amber ring.
      const color = ["match", ["get", "priceClass"], ...PRICE_CLASSES.flatMap((item, index) => [index, item.color]), "#94a3b8"] as unknown as ExpressionSpecification;
      map.addLayer({ id: "land-recent-sales-points", type: "circle", source: sourceId, minzoom: 15, paint: { "circle-radius": 6, "circle-color": color, "circle-stroke-color": ["match", ["get", "source"], ["denver", "county"], "#ffffff", "#f59e0b"], "circle-stroke-width": ["match", ["get", "source"], ["denver", "county"], 2, 1.5] } });
      return ["land-recent-sales-points"];
    }
    if (item.id === "permits") {
      map.addSource(sourceId, { type: "geojson", data: { type: "FeatureCollection", features: [] }, attribution: "Douglas County (CC BY 4.0) · City and County of Denver (CC BY 3.0) · Boulder County" });
      const color = ["match", ["get", "kind"], ...PERMIT_KINDS.flatMap((kind) => [kind.id, kind.color]), "#94a3b8"] as unknown as ExpressionSpecification;
      // New construction draws larger and on top; additions and other permits smaller beneath.
      map.addLayer({ id: "land-permits-points", type: "circle", source: sourceId, minzoom: item.minzoom, layout: { "circle-sort-key": ["match", ["get", "kind"], ["new-home", "new-commercial", "demolition"], 2, 1] as ExpressionSpecification }, paint: { "circle-radius": ["match", ["get", "kind"], ["new-home", "new-commercial", "demolition"], 5.5, 3.5] as ExpressionSpecification, "circle-color": color, "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.25, "circle-opacity": 0.95 } });
      return ["land-permits-points"];
    }
    if (item.id === "parcel-vacant") {
      // Shares the parcel source; highlights parcels whose published land use says vacant.
      if (!map.getSource("land-parcels-source")) return [];
      const vacant = ["any", ["==", ["get", "category"], "vacant"], ["in", "vacant", ["downcase", ["coalesce", ["get", "landUse"], ""]]]] as unknown as ExpressionSpecification;
      map.addLayer({ id: "land-parcel-vacant-fill", type: "fill", source: "land-parcels-source", minzoom: item.minzoom, filter: vacant, paint: { "fill-color": "#f59e0b", "fill-opacity": 0.35 } });
      map.addLayer({ id: "land-parcel-vacant-outline", type: "line", source: "land-parcels-source", minzoom: item.minzoom, filter: vacant, paint: { "line-color": "#f59e0b", "line-width": 1.6 } });
      return ["land-parcel-vacant-fill", "land-parcel-vacant-outline"];
    }
    if (item.id === "comps") {
      map.addSource(sourceId, { type: "geojson", data: { type: "FeatureCollection", features: [] }, attribution: "Boulder County Assessor" });
      // Subject = large ring; used comparables = filled blue; outliers (shown, not used) = hollow.
      map.addLayer({ id: "land-comps-points", type: "circle", source: sourceId, paint: { "circle-radius": ["case", ["boolean", ["get", "selected"], false], 13, ["==", ["get", "kind"], "subject"], 10, 10], "circle-color": ["case", ["boolean", ["get", "selected"], false], "#7c3aed", ["==", ["get", "kind"], "comp"], "#2563eb", ["==", ["get", "kind"], "outlier"], "#b45309", "rgba(0,0,0,0)"], "circle-stroke-color": ["match", ["get", "kind"], "subject", "#facc15", "#ffffff"], "circle-stroke-width": ["case", ["boolean", ["get", "selected"], false], 3, 2] } });
      map.addLayer({ id: "land-comps-labels", type: "symbol", source: sourceId, filter: ["!=", ["get", "kind"], "subject"], layout: { "text-field": ["to-string", ["get", "number"]], "text-size": 11, "text-allow-overlap": true, "text-ignore-placement": true }, paint: { "text-color": "#ffffff" } });
      return ["land-comps-points", "land-comps-labels"];
    }
    const layerId = `land-${item.id}-raster`;
    if (item.id === "oil-gas-wells") {
      // One colour: the tiles carry no status. Each well's status is in the parcel's "wells within 2,000 ft" list.
      map.addSource(sourceId, { type: "vector", tiles: [`${item.url}/tile/{z}/{y}/{x}.pbf`], minzoom: 0, maxzoom: 19, attribution: `<a href="https://ecmc.colorado.gov/" target="_blank">ECMC</a> via Colorado DNR` });
      map.addLayer({ id: "land-oil-gas-wells-points", type: "circle", source: sourceId, "source-layer": "Wells (API Spots)", minzoom: item.minzoom, paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 2, 16, 6], "circle-color": "#dc2626", "circle-stroke-color": "#ffffff", "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 10, 0.4, 16, 1.2] } });
      return ["land-oil-gas-wells-points"];
    }
    if (item.id === "land-status") {
      // BLM's cached surface management tiles (all zooms; private and unknown ownership left transparent).
      map.addSource(sourceId, { type: "raster", tiles: [`${item.url}/tile/{z}/{y}/{x}`], tileSize: 256, minzoom: item.minzoom, maxzoom: 16, attribution: `<a href="https://www.blm.gov/services/geospatial/GISData" target="_blank">${item.source}</a>` });
      map.addLayer({ id: layerId, type: "raster", source: sourceId, minzoom: item.minzoom, paint: { "raster-opacity": item.opacity } });
      return [layerId];
    }
    if ("type" in item && item.type === "tiles" && item.id !== "wildfire-wui") {
      // Publisher-cached tiles drawn from the publisher's own service (NOAA surge and sea-level rise).
      map.addSource(sourceId, { type: "raster", tiles: [`${item.url}/tile/{z}/{y}/{x}`], tileSize: 256, minzoom: item.minzoom, maxzoom: 16, attribution: `<a href="${item.url}" target="_blank">${item.source}</a>` });
      map.addLayer({ id: layerId, type: "raster", source: sourceId, minzoom: item.minzoom, paint: { "raster-opacity": item.opacity } });
      return [layerId];
    }
    if (item.id === "wildfire-wui") {
      map.addSource(sourceId, { type: "raster", tiles: [`${item.url}/tile/{z}/{y}/{x}`], tileSize: 256, minzoom: item.minzoom, maxzoom: 16, attribution: `<a href="https://csfs.colostate.edu/data/" target="_blank">${item.source}</a>` });
      map.addLayer({ id: layerId, type: "raster", source: sourceId, minzoom: item.minzoom, paint: { "raster-opacity": item.opacity } });
      return [layerId];
    }
    const tiles = arcgisExportTiles(item.url, [item.layer]);
    map.addSource(sourceId, { type: "raster", tiles: [tiles], tileSize: 256, minzoom: item.minzoom, attribution: `<a href="${item.url}" target="_blank">${item.source}</a>` });
    map.addLayer({ id: layerId, type: "raster", source: sourceId, minzoom: item.minzoom, paint: { "raster-opacity": item.opacity } });
    return [layerId];
  },
}));
