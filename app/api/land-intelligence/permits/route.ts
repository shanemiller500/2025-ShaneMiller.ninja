import { NextRequest, NextResponse } from "next/server";
import { milesBetween } from "@/app/land-intelligence/comps";
import { permitSourcesIn, permitSummary, permitsIn } from "@/app/land-intelligence/permits";

export const runtime = "nodejs";

const MAX_SPAN = 0.12, NEAR_MILES = 0.5;
const MONTHS = [12, 24, 60] as const;

/** Building and demolition permits: `bbox=w,s,e,n` for the map layer, or `near=lng,lat` for permits within half a mile of a parcel. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const months = Number(params.get("months") ?? 24) as (typeof MONTHS)[number];
  if (!MONTHS.includes(months)) return NextResponse.json({ error: "months must be 12, 24 or 60." }, { status: 400 });
  const near = params.get("near")?.split(",").map(Number);
  let bbox = params.get("bbox")?.split(",").map(Number) as [number, number, number, number] | undefined;
  if (near) {
    if (near.length !== 2 || !near.every(Number.isFinite)) return NextResponse.json({ error: "near must be lng,lat." }, { status: 400 });
    const dLat = NEAR_MILES / 69, dLng = NEAR_MILES / (69 * Math.cos(near[1] * Math.PI / 180));
    bbox = [near[0] - dLng, near[1] - dLat, near[0] + dLng, near[1] + dLat];
  }
  if (!bbox || bbox.length !== 4 || !bbox.every(Number.isFinite) || bbox[2] <= bbox[0] || bbox[3] <= bbox[1]) return NextResponse.json({ error: "A bbox or near point is required." }, { status: 400 });
  if (bbox[2] - bbox[0] > MAX_SPAN || bbox[3] - bbox[1] > MAX_SPAN) return NextResponse.json({ error: "Zoom in to see building permits." }, { status: 422 });
  const today = new Date(), since = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - months, today.getUTCDate())).toISOString().slice(0, 10);
  const sources = permitSourcesIn(bbox).map((source) => ({ id: source.id, jurisdiction: source.jurisdiction, licence: source.licence }));
  if (!sources.length) return NextResponse.json({ type: "FeatureCollection", features: [], months, since, coverage: "outside", sources, status: {} });
  let { permits, status } = await permitsIn(bbox, since);
  if (near) permits = permits.map((permit) => ({ ...permit, distanceMiles: Math.round(milesBetween(near as [number, number], permit.point) * 100) / 100 })).filter((permit) => permit.distanceMiles <= NEAR_MILES).sort((a, b) => a.distanceMiles - b.distanceMiles);
  const features = permits.map((permit) => ({ type: "Feature" as const, geometry: { type: "Point" as const, coordinates: permit.point }, properties: { ...permit, point: undefined } }));
  return NextResponse.json({ type: "FeatureCollection", features, months, since, coverage: "covered", sources, status, summary: permitSummary(permits) }, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
}
