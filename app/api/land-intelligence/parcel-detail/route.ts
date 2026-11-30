import { NextRequest, NextResponse } from "next/server";
import { PARCEL_KEY, queryParcelDetail, queryParcelGeometry } from "@/app/land-intelligence/parcel-detail";
import { loadBoulderProperty } from "@/app/land-intelligence/boulder-property";
import { applyAddressPoints, coloradoAddressPoints, coloradoCountyLive } from "@/app/land-intelligence/colorado-live";
import { coloradoCountySales } from "@/app/land-intelligence/county-sales";
import { applyElPaso, loadElPasoProperty } from "@/app/land-intelligence/elpaso-property";
import { parcelMetrics } from "@/app/land-intelligence/parcel-analysis";
import { isLaKey, laWithheld } from "@/app/land-intelligence/louisiana-parishes";
import { ebrNearestAddress, ebrPlanningPoints, ebrTaxHistory, tangipahoaAssessment } from "@/app/land-intelligence/louisiana-property";
import { parcelBounds } from "@/app/land-intelligence/parcel-inspection";
import { louisianaZoningAt } from "@/app/land-intelligence/zoning-lookup";

export async function GET(request: NextRequest) {
  const key = request.nextUrl.searchParams.get("key") ?? "";
  if (!PARCEL_KEY.test(key)) return NextResponse.json({ error: "A valid parcel selection is required." }, { status: 400 });

  const withheld = laWithheld(key);
  if (withheld) return NextResponse.json({ error: withheld }, { status: 403 });
  try {
    const detail = await queryParcelDetail(key);
    if (!detail) return NextResponse.json({ error: "This parcel record was not found in the public source." }, { status: 404 });
    // Louisiana parish layers rarely publish an area: the mapped area of the parcel polygon, labelled "Mapped area".
    if (isLaKey(key)) {
      const [shape, ebr, tangi] = await Promise.all([
        detail.parcel.acres == null ? queryParcelGeometry(key, AbortSignal.timeout(12000)).catch(() => null) : Promise.resolve(null),
        // Value history and transfers, bounded to this one assessment (EBR Public Domain roll; Tangipahoa only in preview).
        key.startsWith("la-22033:") && detail.louisiana?.assessmentNumber ? ebrTaxHistory(detail.louisiana.assessmentNumber) : Promise.resolve(null),
        key.startsWith("la-22105:") && detail.parcel.id ? tangipahoaAssessment(detail.parcel.id) : Promise.resolve(null),
      ]);
      if (shape) { detail.parcel.acres = Math.round(parcelMetrics(shape).areaMeters2 / 4046.8564224 * 1000) / 1000; detail.acresOrigin = "mapped"; }
      const history = [ebr, tangi].filter((item): item is NonNullable<typeof item> => !!item);
      if (detail.louisiana && history.length) detail.louisiana.history = history;
      // East Baton Rouge parcels often carry no site address, land use or zoning: the Planning Commission's address
      // points inside the parcel supply them (data.brla.gov re5c-hrw9, Public Domain), each labelled with its origin.
      if (key.startsWith("la-22033:") && (!detail.parcel.address || !detail.parcel.landUse || !detail.parcel.zoning)) {
        const polygon = shape ?? await queryParcelGeometry(key, AbortSignal.timeout(8000)).catch(() => null);
        const planning = polygon ? await ebrPlanningPoints(polygon).catch(() => null) : null;
        if (planning?.addresses.length && !detail.parcel.address) {
          detail.parcel.address = planning.addresses[0];
          detail.addressOrigin = `City-Parish Planning Commission address point inside the parcel (data.brla.gov, Public Domain)${planning.addresses.length > 1 ? `; ${planning.addresses.length - 1} more: ${planning.addresses.slice(1, 5).join(" · ")}` : ""}`;
        }
        if (planning?.landUse && !detail.parcel.landUse) detail.parcel.landUse = `${planning.landUse} (Planning Commission existing land use)`;
        if (planning?.zoning && !detail.parcel.zoning) detail.parcel.zoning = `${planning.zoning} (Planning Commission)`;
        // No address point inside (common for parking lots and unbuilt lots): zoning comes from the official zoning
        // polygon at the parcel's centre, and the nearest address is named for orientation only, never as this parcel's.
        if (polygon && !planning?.addresses.length) {
          const [w, s, e, n] = parcelBounds(polygon), centre: [number, number] = [(w + e) / 2, (s + n) / 2];
          const [zone, nearest] = await Promise.all([
            detail.parcel.zoning ? Promise.resolve(null) : louisianaZoningAt(centre[0], centre[1]).catch(() => null),
            ebrNearestAddress(polygon, centre).catch(() => null),
          ]);
          if (zone?.district.code) detail.parcel.zoning = `${zone.district.code} (${zone.source.name.replace(/ \(.*\)$/, "")}, at the parcel centre)`;
          if (nearest) {
            detail.addressOrigin = `No Planning Commission address point lies inside this parcel (common for parking and unbuilt lots). Nearest: ${nearest.address}, ${nearest.meters < 5 ? "at the parcel edge" : `${Math.round(nearest.meters * 3.28084).toLocaleString("en-US")} ft ${nearest.direction}`} (a neighbouring property, for orientation only).`;
          }
        }
      }
    }
    if (key.startsWith("co:") && detail.parcel.county.toLowerCase() === "boulder") detail.boulder = await loadBoulderProperty(detail.parcel.id);
    // Denver sales and Adams values are queried live; a slow county service leaves the statewide record in place.
    if (key.startsWith("co:")) {
      // Parcels without a site address in the statewide record (all of El Paso County) get the state's address points.
      // The polygon is fetched only when the record lacks an address or an area (12 s: this runs beside the inspection).
      const geometry = !detail.parcel.address || detail.parcel.acres == null ? queryParcelGeometry(key, AbortSignal.timeout(12000)).catch(() => null) : Promise.resolve(null);
      const [countyLive, countySales, points, shape] = await Promise.all([
        coloradoCountyLive(detail, AbortSignal.timeout(8000)),
        coloradoCountySales(detail, AbortSignal.timeout(8000)),
        detail.parcel.address ? undefined : geometry.then((polygon) => polygon ? coloradoAddressPoints(polygon, AbortSignal.timeout(12000)) : undefined),
        geometry,
      ]);
      detail.countyLive = countyLive;
      detail.countySales = countySales;
      if (points) applyAddressPoints(detail, points);
      // No recorded area: the mapped area of the parcel polygon (labelled "Mapped area" in the panel).
      if (detail.parcel.acres == null && shape) { detail.parcel.acres = Math.round(parcelMetrics(shape).areaMeters2 / 4046.8564224 * 1000) / 1000; detail.acresOrigin = "mapped"; }
      // El Paso County Assessor (restricted; served only where LAND_ELPASO_DATA_APPROVED=true).
      if (detail.parcel.county.toLowerCase() === "el paso") {
        const lookup = await loadElPasoProperty(detail.parcel.id);
        applyElPaso(detail, lookup);
        const { record: _record, ...status } = lookup;
        detail.elPaso = status;
      }
    }
    return NextResponse.json({ detail }, { headers: { "Cache-Control": "private, max-age=0" } });
  } catch {
    return NextResponse.json({ error: "The public property record could not be loaded. Try the source link below." }, { status: 503 });
  }
}
