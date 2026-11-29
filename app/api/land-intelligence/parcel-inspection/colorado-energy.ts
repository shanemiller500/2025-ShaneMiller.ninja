import { pointToParcelMeters, parcelBounds, type InspectionGroup, type ParcelFinding, type ParcelGeometry } from "@/app/land-intelligence/parcel-inspection";
import { wellStatus } from "@/app/land-intelligence/colorado-live";
import { ecmcWellUrl, loadWells, wellsInBounds, type WellSnapshot } from "@/app/land-intelligence/ecmc-wells";

// 2,000 ft: the distance ECMC's 2020 rules generally require between new oil and gas locations and homes (Rule 604).
export const WELL_RADIUS_METERS = 610;
export const ECMC_DOWNLOADS = "https://ecmc.colorado.gov/data-maps-reports/downloadable-data-documents";

/**
 * ECMC well surface locations within 2,000 ft of the parcel, with status, operator and the ECMC record. Read from
 * ECMC's daily well download (ecmc-import.mjs), because ECMC withdrew its public map service in November 2026.
 * `load` is injectable for tests.
 */
export async function coloradoWellsGroup(geometry: ParcelGeometry, parcelKey: string, _signal?: AbortSignal, load: () => Promise<WellSnapshot | null> = loadWells): Promise<InspectionGroup> {
  const id = "oil-gas-wells", label = "Oil and gas wells within 2,000 ft", source = "Colorado Energy and Carbon Management Commission (ECMC), daily well download", sourceUrl = ECMC_DOWNLOADS;
  const note = "Well surface locations from ECMC, including plugged and permitted-but-undrilled locations. ECMC's 2020 rules generally require new oil and gas locations to be 2,000 ft from homes (Rule 604), but existing and plugged wells can be closer. Plugged and abandoned wells can still limit where buildings go; check the local setback and the ECMC record. Flowlines and pipelines are not public here.";
  if (!parcelKey.startsWith("co:")) return { id, label, source, sourceUrl, status: "outside_coverage", note: `Colorado only. ${note}`, findings: [] };
  const snapshot = await load();
  if (!snapshot) return { id, label, source, sourceUrl, status: "unavailable", note: `The ECMC well snapshot is not loaded on this server (npm run land:ecmc:sync). ${note}`, findings: [] };
  const [west, south, east, north] = parcelBounds(geometry);
  const pad = WELL_RADIUS_METERS / 111320, padLng = pad / Math.cos(((south + north) / 2) * Math.PI / 180);
  const findings: ParcelFinding[] = wellsInBounds(snapshot.rows, [west - padLng, south - pad, east + padLng, north + pad]).flatMap((well) => {
    const distance = pointToParcelMeters([well.lng, well.lat], geometry);
    if (!Number.isFinite(distance) || distance > WELL_RADIUS_METERS) return [];
    return [{
      id: `${id}:${well.apiLabel || well.api}`, name: [well.name || "Oil and gas well", well.apiLabel && `API ${well.apiLabel}`].filter(Boolean).join(" · "),
      detail: [wellStatus(well.status), well.operator, well.field && `${well.field} field`, well.spud && `spudded ${well.spud.slice(0, 4)}`, well.maxMd ? `${well.maxMd.toLocaleString()} ft measured depth` : "", `${Math.round(distance * 3.28084).toLocaleString()} ft from the parcel`, well.locQual && !/actual/i.test(well.locQual) ? `location ${well.locQual.toLowerCase()}` : ""].filter(Boolean).join(" · "),
      relationship: distance <= 1 ? "inside" as const : "nearby" as const, distanceMeters: Math.round(distance), sourceId: id, sourceRecordId: well.apiLabel || well.api,
      recordUrl: ecmcWellUrl(well.api), recordDate: well.statusDate, geometry: { type: "Point", coordinates: [well.lng, well.lat] } as GeoJSON.Point, verification: "official_map" as const,
    }];
  }).sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0));
  return { id, label, source, sourceUrl, status: findings.length ? "found" : "no_features", note: `${note} ECMC file of ${snapshot.sourceDate}.`, findings, recordLimit: 120 };
}
