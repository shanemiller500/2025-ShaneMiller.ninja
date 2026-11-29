import { NextRequest, NextResponse } from "next/server";
import { wellStatus } from "@/app/land-intelligence/colorado-live";
import { ecmcWellUrl, loadWells, wellsInBounds, type WellInfo } from "@/app/land-intelligence/ecmc-wells";

// A map tap on the ECMC well tiles: the nearest well in ECMC's daily download (ecmc-import.mjs) within 60 m of the tapped dot.
const RADIUS_METERS = 60;

export async function GET(request: NextRequest) {
  const lng = Number(request.nextUrl.searchParams.get("lng")), lat = Number(request.nextUrl.searchParams.get("lat"));
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return NextResponse.json({ error: "lng and lat are required" }, { status: 400 });
  const snapshot = await loadWells();
  if (!snapshot) return NextResponse.json({ error: "The ECMC well snapshot is not loaded on this server." }, { status: 503 });
  const pad = RADIUS_METERS / 111320, padLng = pad / Math.cos(lat * Math.PI / 180);
  const meters = (well: { lng: number; lat: number }) => Math.hypot((well.lng - lng) * 111320 * Math.cos(lat * Math.PI / 180), (well.lat - lat) * 111320);
  const nearby = wellsInBounds(snapshot.rows, [lng - padLng, lat - pad, lng + padLng, lat + pad]).map((well) => ({ well, distance: meters(well) })).filter((item) => item.distance <= RADIUS_METERS).sort((a, b) => a.distance - b.distance);
  if (!nearby.length) return NextResponse.json({ error: "No ECMC well record at this spot in the current download." }, { status: 404 });
  const { well } = nearby[0];
  const info: WellInfo = { ...well, statusLabel: wellStatus(well.status), recordUrl: ecmcWellUrl(well.api), sourceDate: snapshot.sourceDate, sameSpot: nearby.filter((item) => Math.abs(item.distance - nearby[0].distance) < 5).length };
  return NextResponse.json(info, { headers: { "Cache-Control": "public, max-age=3600" } });
}
