import { NextRequest, NextResponse } from "next/server";
import { CRASH_FIELDS, FARS_RELEASES, normalizeCrash } from "@/app/land-intelligence/crash";
import { crashDateFilter } from "@/app/land-intelligence/safety-history";
import { safetySourceAllowed } from "@/app/land-intelligence/community-safety";
import { federalQuery } from "../community-safety/provider";

export async function GET(request: NextRequest) {
  const period = crashDateFilter(request.nextUrl.searchParams);
  if (!period || period.fromYear !== period.toYear) return NextResponse.json({ error: "Select one verified FARS year (2023 or 2024)." }, { status: 400 });
  const release = FARS_RELEASES[period.fromYear];
  if (!safetySourceAllowed(`fars-${period.fromYear}`)) return NextResponse.json({ error: "Source rights do not permit this release." }, { status: 403 });
  const bbox = request.nextUrl.searchParams.get("bbox")?.split(",").map(Number);
  if (!bbox || bbox.length !== 4 || bbox.some((value) => !Number.isFinite(value))) return NextResponse.json({ error: "Valid map bounds are required." }, { status: 400 });
  const [west, south, east, north] = bbox;
  if (west < -180 || east > 180 || south < -15 || north > 72 || west >= east || south >= north) return NextResponse.json({ error: "Invalid map bounds." }, { status: 400 });
  if (east - west > 2 || north - south > 2) return NextResponse.json({ error: "Zoom in to see individual crash locations." }, { status: 422 });
  try {
    const params = new URLSearchParams({ where: period.where, geometry: JSON.stringify({ xmin: west, ymin: south, xmax: east, ymax: north, spatialReference: { wkid: 4326 } }), geometryType: "esriGeometryEnvelope", inSR: "4326", outSR: "4326", spatialRel: "esriSpatialRelIntersects", outFields: CRASH_FIELDS, returnGeometry: "true", resultRecordCount: "500", f: "geojson" });
    const json = await federalQuery(`${release.url}/query`, params, 600000, "POST");
    if (json.error || json.type !== "FeatureCollection" || !Array.isArray(json.features)) throw new Error("Unexpected crash response");
    const features = json.features.slice(0, 500).filter((feature: GeoJSON.Feature) => feature.geometry?.type === "Point" && feature.geometry.coordinates.length >= 2 && feature.geometry.coordinates.every(Number.isFinite) && feature.geometry.coordinates[0] >= west && feature.geometry.coordinates[0] <= east && feature.geometry.coordinates[1] >= south && feature.geometry.coordinates[1] <= north).map((feature: GeoJSON.Feature) => { const properties = normalizeCrash(feature.properties ?? {}); return { type: "Feature" as const, id: properties.key || feature.id, geometry: feature.geometry, properties }; });
    return NextResponse.json({ type: "FeatureCollection", features, limited: !!(json.exceededTransferLimit || json.properties?.exceededTransferLimit) || features.length >= 500, year: period.fromYear, release: release.label }, { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1800" } });
  } catch { return NextResponse.json({ error: "The national fatal crash source did not respond." }, { status: 503 }); }
}
