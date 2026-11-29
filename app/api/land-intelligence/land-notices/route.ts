import { NextRequest, NextResponse } from "next/server";
import { coloradoLandNotices, noticesFor } from "@/app/land-intelligence/land-notices";

export const runtime = "nodejs";

/** BLM Notices of Realty Action naming a Colorado county (Federal Register, public domain). */
export async function GET(request: NextRequest) {
  const county = request.nextUrl.searchParams.get("county")?.trim() ?? "";
  if (!county || county.length > 40) return NextResponse.json({ error: "A Colorado county name is required." }, { status: 400 });
  try {
    const notices = await coloradoLandNotices();
    return NextResponse.json({ county, notices: noticesFor(notices, county), statewide: notices.length, source: "Federal Register API (Bureau of Land Management notices), public domain" }, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
  } catch {
    return NextResponse.json({ error: "The Federal Register did not respond. Try again shortly." }, { status: 503 });
  }
}
