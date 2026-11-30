import type { DistressRecord } from "./distress";
import { resolveDistressParcel } from "./distress-parcel";

/** Reusable county/APN join. A lookup failure keeps the sourced record searchable, without a map point. */
export async function matchDistressRecords(records: DistressRecord[], resolve = resolveDistressParcel) {
  const identities = Array.from(new Map(records.filter((r) => r.parcelId).map((r) => [r.propertyId, r])).values());
  if (identities.length > 50) throw new Error("Review at most 50 new parcel identities per source batch.");
  const matched = new Map<string, Awaited<ReturnType<typeof resolve>>>(), warnings: string[] = [];
  let cursor = 0;
  await Promise.all([0, 1].map(async () => {
    while (cursor < identities.length) {
      const r = identities[cursor++];
      try {
        const hit = await resolve(r.county, r.parcelId);
        if (hit.feature.properties.propertyId !== r.propertyId) throw new Error("Identity mismatch");
        matched.set(r.propertyId, hit);
      } catch { warnings.push(`${r.county} parcel ${r.parcelId}: current geometry lookup unavailable; record retained without a map point.`); }
    }
  }));
  return { records: records.map((r) => {
    const hit = matched.get(r.propertyId);
    // Imported/supplied coordinates never become a verified match on lookup failure.
    return hit ? { ...r, match: "exact_parcel" as const, location: hit.center, locationPrecision: "parcel" as const,
      parcelMatchedAt: hit.matchedAt, parcelMatchSource: hit.feature.properties.sourceUrl,
      parcelInfo: { state: hit.feature.properties.state || "Colorado", city: hit.city || "", propertyType: hit.feature.properties.category || "other",
        acres: hit.feature.properties.acres ?? null, zoning: hit.feature.properties.zoning || "", landUse: hit.feature.properties.landUse || "",
        value: hit.feature.properties.totalValue ?? null, valueBasis: hit.feature.properties.valueBasis || "", sourceDate: hit.feature.properties.received || "",
        sourceUrl: hit.feature.properties.sourceUrl, checkedAt: hit.matchedAt, geometry: hit.feature.geometry },
      matchEvidence: "Exact county/APN returned one valid current service polygon. Notice-to-APN crosswalk provenance is in the source evidence; case status is separate." }
      : { ...r, match: "unmatched" as const, location: null, parcelInfo: undefined, locationPrecision: "approximate" as const };
  }), warnings };
}
