"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl, { type Map as MlMap } from "maplibre-gl";
import { SAFETY_FACILITIES, type SafetyFacilityKind } from "./community-safety";

const empty = (): GeoJSON.FeatureCollection => ({ type: "FeatureCollection", features: [] });
export function useCommunitySafety(map: MlMap | null, visible: Record<string, boolean>) {
  const [collections, setCollections] = useState<Record<string, GeoJSON.FeatureCollection>>({});
  const [status, setStatus] = useState<Record<string, string>>({});
  const [retry, setRetry] = useState(0);
  const popup = useRef<maplibregl.Popup | null>(null);
  const enabled = SAFETY_FACILITIES.filter((spec) => visible[`safety-${spec.id}`]).map((spec) => spec.id).join(",");
  useEffect(() => {
    if (!map) return;
    const kinds = enabled ? enabled.split(",") as SafetyFacilityKind[] : [];
    let timer: ReturnType<typeof setTimeout>;
    let controller: AbortController | undefined;
    const load = () => {
      controller?.abort(); popup.current?.remove();
      const b = map.getBounds(), bounds = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
      setCollections((old) => Object.fromEntries(SAFETY_FACILITIES.map((spec) => [spec.id, kinds.includes(spec.id) ? old[spec.id] || empty() : empty()])));
      if (bounds[2] - bounds[0] > 2 || bounds[3] - bounds[1] > 2) {
        setCollections({}); setStatus(Object.fromEntries(kinds.map((kind) => [kind, "Zoom in to load facilities (maximum two-degree view). "]))); return;
      }
      controller = new AbortController();
      const current = controller;
      for (const kind of kinds) {
        setStatus((old) => ({ ...old, [kind]: "Loading USGS facilities…" }));
        fetch(`/api/land-intelligence/community-safety/map?kind=${kind}&bbox=${bounds.map((value) => value.toFixed(4)).join(",")}`, { signal: current.signal })
          .then(async (r) => { const j = await r.json(); if (!r.ok || j.type !== "FeatureCollection") throw Error(j.error || "USGS response unavailable."); return j; })
          .then((j) => { if (current.signal.aborted) return; setCollections((old) => ({ ...old, [kind]: j })); setStatus((old) => ({ ...old, [kind]: `${j.features.length} published facilities in this view${j.limited ? " · partial: zoom in for more" : ""}. Checked ${j.checkedAt.slice(0, 10)}. Inventory coverage varies.` })); })
          .catch((e) => { if (current.signal.aborted) return; setCollections((old) => ({ ...old, [kind]: empty() })); setStatus((old) => ({ ...old, [kind]: `${e.message} Coverage is unknown; use Retry.` })); });
      }
    };
    const schedule = () => { controller?.abort(); clearTimeout(timer); timer = setTimeout(load, 350); };
    map.on("moveend", schedule); schedule();
    return () => { clearTimeout(timer); controller?.abort(); map.off("moveend", schedule); popup.current?.remove(); };
  }, [map, enabled, retry]);
  useEffect(() => () => { popup.current?.remove(); }, []);
  const data = useMemo(() => Object.fromEntries(SAFETY_FACILITIES.map((spec) => [`safety-${spec.id}-source`, collections[spec.id] || empty()])), [collections]);
  function handleClick(event: maplibregl.MapMouseEvent) {
    if (!map) return false;
    const ids = SAFETY_FACILITIES.filter((spec) => visible[`safety-${spec.id}`]).flatMap((spec) => [`safety-${spec.id}-points`, `safety-${spec.id}-clusters`]).filter((id) => !!map.getLayer(id));
    const hit = ids.length ? map.queryRenderedFeatures([[event.point.x - 10, event.point.y - 10], [event.point.x + 10, event.point.y + 10]], { layers: ids })[0] : null;
    if (!hit || hit.geometry.type !== "Point") return false;
    const center = hit.geometry.coordinates as [number, number];
    if (hit.properties?.cluster_id != null) {
      const source = map.getSource(String(hit.source)) as maplibregl.GeoJSONSource;
      source.getClusterExpansionZoom(Number(hit.properties.cluster_id)).then((zoom) => map.easeTo({ center, zoom, duration: 350 })).catch(() => setRetry((n) => n + 1));
    } else {
      const content = document.createElement("div"); content.className = "li-safety-popup";
      const title = document.createElement("strong"); title.textContent = String(hit.properties?.name || "Public facility"); content.append(title);
      const note = document.createElement("p"); note.textContent = `${hit.properties?.category} · USGS. Source date: ${hit.properties?.sourceDate}. Approximate location; no response-time or ED-availability claim.`; content.append(note);
      const link = document.createElement("a"); link.href = String(hit.properties?.sourceUrl); link.textContent = "Official USGS source ↗"; link.target = "_blank"; link.rel = "noopener noreferrer"; content.append(link);
      popup.current?.remove(); popup.current = new maplibregl.Popup({ maxWidth: "280px", closeOnClick: true }).setLngLat(center).setDOMContent(content).addTo(map);
    }
    return true; // Facility interaction never replaces the selected parcel.
  }
  return { data, status, handleClick, retry: () => setRetry((n) => n + 1) };
}
