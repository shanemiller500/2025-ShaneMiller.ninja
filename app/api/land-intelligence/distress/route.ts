import { NextResponse } from "next/server";
import { loadDistressBundle } from "@/app/land-intelligence/distress-store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  return NextResponse.json(await loadDistressBundle(), { headers: { "Cache-Control": "no-store" } });
}
