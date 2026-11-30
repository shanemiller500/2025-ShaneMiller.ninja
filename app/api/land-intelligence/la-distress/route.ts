import { NextRequest, NextResponse } from "next/server";
import { LA_DISTRESS_CATEGORY_IDS, type LaDistressCategory } from "@/app/land-intelligence/louisiana-distress";
import { laPreviewSources } from "@/app/land-intelligence/louisiana-sources";
import { laDistressInBox, type Box } from "../parcel-inspection/louisiana-distress";

export const runtime = "nodejs";

/** Louisiana distressed-property markers for one map view: live source queries, a short cache, no statewide download. */
const MAX_SPAN = 0.6;
const LIMIT = 1500;
const cache = new Map<string, { expires: number; body: unknown }>();

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const box = (params.get("bbox") ?? "").split(",").map(Number) as Box;
  if (box.length !== 4 || !box.every(Number.isFinite) || box[2] <= box[0] || box[3] <= box[1] || box[0] < -180 || box[2] > 180 || box[1] < -90 || box[3] > 90)
    return NextResponse.json({ error: "A valid bbox (west,south,east,north) is required." }, { status: 400 });
  if (box[2] - box[0] > MAX_SPAN || box[3] - box[1] > MAX_SPAN) return NextResponse.json({ error: "Zoom in further to load distressed-property records." }, { status: 400 });
  const categories = (params.get("categories") ?? "").split(",").filter((c): c is LaDistressCategory => (LA_DISTRESS_CATEGORY_IDS as string[]).includes(c));
  if (!categories.length) return NextResponse.json({ records: [], sources: [], checkedAt: new Date().toISOString() });
  // Round outward to ~100 m so small pans reuse the cached answer; the preview set is part of the key.
  const rounded = [Math.floor(box[0] * 1000) / 1000, Math.floor(box[1] * 1000) / 1000, Math.ceil(box[2] * 1000) / 1000, Math.ceil(box[3] * 1000) / 1000] as Box;
  const key = `${rounded.join(",")}|${[...categories].sort().join(",")}|${Array.from(laPreviewSources()).sort().join(",")}`;
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return NextResponse.json(hit.body, { headers: { "Cache-Control": "private, max-age=60" } });
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]);
  const { records, sources } = await laDistressInBox(rounded, categories, signal, LIMIT, false);
  // The map needs points only: parcel polygons stay on the server.
  const body = { records: records.map(({ geometry: _geometry, ...rest }) => rest), sources, checkedAt: new Date().toISOString() };
  if (sources.every((s) => s.status !== "error")) {
    if (cache.size >= 200) cache.delete(cache.keys().next().value!);
    cache.set(key, { expires: Date.now() + 3 * 60_000, body });
  }
  return NextResponse.json(body, { headers: { "Cache-Control": "private, max-age=60" } });
}
