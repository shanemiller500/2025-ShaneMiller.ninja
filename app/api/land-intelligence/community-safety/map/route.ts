import { NextRequest, NextResponse } from "next/server";
import { SAFETY_FACILITIES, STRUCTURES_SOURCE, STRUCTURE_FIELDS, normalizeSafetyFacility, safetyBounds, safetySourceAllowed } from "@/app/land-intelligence/community-safety";
import { federalQuery, SafetyProviderError } from "../provider";

export async function GET(request: NextRequest) {
  const bbox = safetyBounds(request.nextUrl.searchParams.get("bbox"));
  const spec = SAFETY_FACILITIES.find((item) => item.id === request.nextUrl.searchParams.get("kind"));
  if (!bbox || !spec) return NextResponse.json({ error: "Valid bounds and a public facility category are required." }, { status: 400 });
  if (bbox[2] - bbox[0] > 2 || bbox[3] - bbox[1] > 2) return NextResponse.json({ error: "Zoom in to view public emergency facilities." }, { status: 422 });
  if (!safetySourceAllowed("usgs-structures")) return NextResponse.json({ error: "Source rights do not permit this query." }, { status: 403 });
  try {
    const params = new URLSearchParams({ where: "1=1", geometry: JSON.stringify({ xmin: bbox[0], ymin: bbox[1], xmax: bbox[2], ymax: bbox[3], spatialReference: { wkid: 4326 } }), geometryType: "esriGeometryEnvelope", inSR: "4326", outSR: "4326", spatialRel: "esriSpatialRelIntersects", outFields: STRUCTURE_FIELDS, returnGeometry: "true", resultRecordCount: "500", f: "geojson" });
    const json = await federalQuery(`${STRUCTURES_SOURCE}/${spec.layer}/query`, params);
    if (request.signal?.aborted) return new NextResponse(null, { status: 499 });
    if (json.type !== "FeatureCollection" || !Array.isArray(json.features)) throw new Error("Invalid federal feature response.");
    const features = json.features.slice(0, 500).flatMap((feature: GeoJSON.Feature) => {
      if (feature.geometry?.type !== "Point") return [];
      const [x, y] = feature.geometry.coordinates;
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < bbox[0] || x > bbox[2] || y < bbox[1] || y > bbox[3]) return [];
      const properties = normalizeSafetyFacility(spec.id, { OBJECTID: feature.id, ...feature.properties });
      return [{ type: "Feature", id: properties.id, geometry: { type: "Point", coordinates: [x, y] }, properties }];
    });
    const limited = !!(json.exceededTransferLimit || json.properties?.exceededTransferLimit || json.features.length >= 500);
    return NextResponse.json({ type: "FeatureCollection", features, limited, coverage: "National inventory; completeness and positional accuracy vary", checkedAt: new Date().toISOString(), sourceUrl: `${STRUCTURES_SOURCE}/${spec.layer}`, note: "Public facility locations. Proximity does not establish service coverage, emergency-department availability or response time." }, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=3600" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "The USGS source did not respond.", status: "source_error" }, { status: error instanceof SafetyProviderError ? error.status : 503, headers: { "Cache-Control": "no-store" } });
  }
}
