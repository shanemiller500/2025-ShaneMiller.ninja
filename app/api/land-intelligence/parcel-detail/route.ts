import { NextRequest, NextResponse } from "next/server";
import { PARCEL_KEY, queryParcelDetail, queryParcelGeometry } from "@/app/land-intelligence/parcel-detail";
import { loadBoulderProperty } from "@/app/land-intelligence/boulder-property";
import { applyAddressPoints, coloradoAddressPoints, coloradoCountyLive } from "@/app/land-intelligence/colorado-live";
import { coloradoCountySales } from "@/app/land-intelligence/county-sales";
import { applyElPaso, loadElPasoProperty } from "@/app/land-intelligence/elpaso-property";
import { parcelMetrics } from "@/app/land-intelligence/parcel-analysis";

export async function GET(request: NextRequest) {
  const key = request.nextUrl.searchParams.get("key") ?? "";
  if (!PARCEL_KEY.test(key)) return NextResponse.json({ error: "A valid parcel selection is required." }, { status: 400 });

  try {
    const detail = await queryParcelDetail(key);
    if (!detail) return NextResponse.json({ error: "This parcel record was not found in the public source." }, { status: 404 });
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
