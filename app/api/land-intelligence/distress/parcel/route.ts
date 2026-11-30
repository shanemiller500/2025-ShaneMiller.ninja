import { NextRequest, NextResponse } from "next/server";
import { resolveDistressParcel } from "@/app/land-intelligence/distress-parcel";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  const county = request.nextUrl.searchParams.get("county") ?? "", parcelId = request.nextUrl.searchParams.get("parcelId") ?? "";
  if (!/^[a-z ]{1,40}$/i.test(county) || !/^[a-z0-9-]{1,50}$/i.test(parcelId)) return NextResponse.json({ error: "Valid county and parcel ID required." }, { status: 400 });
  try { return NextResponse.json(await resolveDistressParcel(county, parcelId.toUpperCase()), { headers: { "Cache-Control": "no-store" } }); }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Parcel matching unavailable." }, { status: 503 }); }
}
