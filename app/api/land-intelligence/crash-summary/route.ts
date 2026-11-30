import { NextRequest, NextResponse } from "next/server";
import { FARS_RELEASES } from "@/app/land-intelligence/crash";
import { safetyBounds, safetySourceAllowed } from "@/app/land-intelligence/community-safety";
import { federalQuery } from "../community-safety/provider";

export async function GET(request: NextRequest) {
  const bbox = safetyBounds(request.nextUrl.searchParams.get("bbox")), year = request.nextUrl.searchParams.get("year") || "2024";
  if (!bbox || !/^202[34]$/.test(year)) return NextResponse.json({ error: "Select valid bounds and a verified FARS year." }, { status: 400 });
  if (bbox[2] - bbox[0] > 2 || bbox[3] - bbox[1] > 2) return NextResponse.json({ error: "Zoom in for a bounded crash summary." }, { status: 422 });
  if (!safetySourceAllowed(`fars-${year}`)) return NextResponse.json({ error: "Release withheld by rights policy." }, { status: 403 });
  const release = FARS_RELEASES[Number(year)];
  try {
    const params = new URLSearchParams({ where: `YEAR=${year}`, geometry: JSON.stringify({ xmin: bbox[0], ymin: bbox[1], xmax: bbox[2], ymax: bbox[3], spatialReference: { wkid: 4326 } }), geometryType: "esriGeometryEnvelope", inSR: "4326", spatialRel: "esriSpatialRelIntersects", returnGeometry: "false", groupByFieldsForStatistics: "MONTH", outStatistics: JSON.stringify([{ statisticType: "count", onStatisticField: "ST_CASE", outStatisticFieldName: "crashes" }, { statisticType: "sum", onStatisticField: "FATALS", outStatisticFieldName: "fatalities" }]), f: "json" });
    const json = await federalQuery(`${release.url}/query`, params, 600000);
    if (!Array.isArray(json.features) || json.exceededTransferLimit || json.features.length > 13) throw Error("Aggregate response incomplete.");
    const months = json.features.map((item: { attributes: Record<string, unknown> }) => {
      const a = Object.fromEntries(Object.entries(item.attributes || {}).map(([k, v]) => [k.toLowerCase(), v]));
      if (!Number.isInteger(a.crashes) || Number(a.crashes) < 0 || !Number.isInteger(a.fatalities) || Number(a.fatalities) < 0) throw Error("Invalid aggregate counts.");
      return { month: Number(a.month), crashes: Number(a.crashes), fatalities: Number(a.fatalities) };
    });
    const eventParams = new URLSearchParams(params); eventParams.set("groupByFieldsForStatistics", "HARM_EVNAME");
    const events = await federalQuery(`${release.url}/query`, eventParams, 600000);
    if (!Array.isArray(events.features) || events.exceededTransferLimit || events.features.length > 100) throw Error("Event aggregate response incomplete.");
    const firstEvents = events.features.map((item: { attributes: Record<string, unknown> }) => { const a = Object.fromEntries(Object.entries(item.attributes || {}).map(([k,v]) => [k.toLowerCase(),v])); if (!Number.isInteger(a.crashes) || Number(a.crashes) < 0) throw Error("Invalid event count"); return { event: String(a.harm_evname || "Unknown first event"), crashes: Number(a.crashes) }; });
    return NextResponse.json({ firstEvents, year: Number(year), release: release.label, months, crashes: months.reduce((n: number, m: { crashes: number }) => n + m.crashes, 0), fatalities: months.reduce((n: number, m: { fatalities: number }) => n + m.fatalities, 0), sourceUrl: release.url, checkedAt: new Date().toISOString(), note: "Mapped fatal crashes in this viewport, not all reported accidents. Monthly counts include unknown-date groups where published. Counts are independent of the 500 displayed-point cap." }, { headers: { "Cache-Control": "public, s-maxage=600" } });
  } catch { return NextResponse.json({ error: "The annual crash summary could not be verified. No zero count is inferred." }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
}
