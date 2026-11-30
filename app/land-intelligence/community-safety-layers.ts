import type { AtlasLayer } from "@/components/atlas/types";
import { SAFETY_FACILITIES, STRUCTURES_SOURCE } from "./community-safety";

// Same native MapLibre clustering used by the existing public property layer.
export const COMMUNITY_SAFETY_LAYERS: AtlasLayer[] = SAFETY_FACILITIES.map((spec) => ({
  id: `safety-${spec.id}`, label: spec.label, group: "Community Safety",
  citation: { label: "USGS The National Map · public domain", href: `${STRUCTURES_SOURCE}/${spec.layer}` },
  clickable: [`safety-${spec.id}-points`, `safety-${spec.id}-clusters`],
  hoverLabel: (feature) => feature.properties?.point_count ? `${feature.properties.point_count} ${spec.label.toLowerCase()} · select to expand` : `${feature.properties?.name || spec.singular} · USGS`,
  install(map) {
    const id = `safety-${spec.id}`;
    map.addSource(`${id}-source`, { type: "geojson", data: { type: "FeatureCollection", features: [] }, cluster: true, clusterRadius: 45, clusterMaxZoom: 13, attribution: "USGS The National Map — National Structures Dataset" });
    map.addLayer({ id: `${id}-clusters`, type: "circle", source: `${id}-source`, filter: ["has", "point_count"], paint: { "circle-color": spec.color, "circle-radius": ["step", ["get", "point_count"], 17, 25, 22, 100, 28], "circle-stroke-width": 2, "circle-stroke-color": "#0f172a", "circle-opacity": 0.9 } });
    map.addLayer({ id: `${id}-counts`, type: "symbol", source: `${id}-source`, filter: ["has", "point_count"], layout: { "text-field": "{point_count_abbreviated}", "text-size": 12 }, paint: { "text-color": "#0f172a" } });
    map.addLayer({ id: `${id}-points`, type: "circle", source: `${id}-source`, filter: ["!", ["has", "point_count"]], paint: { "circle-color": spec.color, "circle-radius": 9, "circle-stroke-color": "#0f172a", "circle-stroke-width": 2 } });
    map.addLayer({ id: `${id}-symbols`, type: "symbol", source: `${id}-source`, filter: ["!", ["has", "point_count"]], layout: { "text-field": spec.symbol, "text-size": 12, "text-allow-overlap": true }, paint: { "text-color": "#0f172a" } });
    return [`${id}-clusters`, `${id}-counts`, `${id}-points`, `${id}-symbols`];
  },
}));
COMMUNITY_SAFETY_LAYERS.push({
  id: "safety-crash-density", label: "Historical fatal-crash concentrations", group: "Community Safety",
  citation: { label: "USDOT BTS / NHTSA FARS · displayed points only", href: "https://www.nhtsa.gov/crash-data-systems/fatality-analysis-reporting-system" },
  install(map) {
    map.addLayer({ id: "safety-crash-density-fill", type: "heatmap", source: "land-crashes-source", minzoom: 8, paint: { "heatmap-weight": 1, "heatmap-radius": 28, "heatmap-opacity": 0.55, "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(33,102,172,0)", 0.3, "#67e8f9", 0.6, "#fbbf24", 1, "#f43f5e"] } });
    return ["safety-crash-density-fill"];
  },
});

COMMUNITY_SAFETY_LAYERS.push({id:"safety-crime",label:"Seattle annual reported crime bands",group:"Community Safety",citation:{label:"Seattle Police public-domain aggregates; MCPP geography",href:"https://data.seattle.gov/d/tazs-3rd5"},hoverLabel:feature=>String(feature.properties?.name||"Seattle neighborhood")+": "+String(feature.properties?.label||"Unavailable")+" reported offenses/calls in "+String(feature.properties?.year||""),install(map){
 map.addSource("safety-crime-source",{type:"geojson",data:{type:"FeatureCollection",features:[]},attribution:"Seattle Police Department; annual offense/call bands; MCPP 2023 boundaries"});
 map.addLayer({id:"safety-crime-fill",type:"fill",source:"safety-crime-source",paint:{"fill-color":["match",["get","band"],1,"#cffafe",2,"#67e8f9",3,"#38bdf8",4,"#818cf8","#a78bfa"],"fill-opacity":0.28}});
 map.addLayer({id:"safety-crime-outline",type:"line",source:"safety-crime-source",paint:{"line-color":"#67e8f9","line-width":1,"line-opacity":0.6}});return["safety-crime-fill","safety-crime-outline"];
}});
