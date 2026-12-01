import { NextRequest, NextResponse } from "next/server";

// Which U.S. state a point is in, from the Census Bureau's TIGERweb state boundaries (public domain, no key). The map
// uses it to show state-specific layers only for the state in view; federal layers show everywhere.
const TIGER_STATES = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/0/query";

export async function GET(request: NextRequest) {
  const lng = Number(request.nextUrl.searchParams.get("lng")), lat = Number(request.nextUrl.searchParams.get("lat"));
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || lng < -180 || lng > 180 || lat < -90 || lat > 90) return NextResponse.json({ error: "Valid lng and lat are required." }, { status: 400 });
  const params = new URLSearchParams({ geometry: `${lng},${lat}`, geometryType: "esriGeometryPoint", inSR: "4326", spatialRel: "esriSpatialRelIntersects", outFields: "STUSAB,NAME", returnGeometry: "false", f: "json" });
  try {
    const response = await fetch(`${TIGER_STATES}?${params}`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const json = await response.json() as { error?: unknown; features?: { attributes?: { STUSAB?: string; NAME?: string } }[] };
    if (json.error) throw new Error("State service error");
    const hit = json.features?.[0]?.attributes;
    const state = hit?.STUSAB && /^[A-Z]{2}$/.test(hit.STUSAB) ? hit.STUSAB : null;
    return NextResponse.json({ state, name: state ? hit?.NAME ?? "" : "" }, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
  } catch {
    return NextResponse.json({ state: null, name: "", unavailable: true }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
