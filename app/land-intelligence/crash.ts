export const CRASH_SOURCE = "https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_Fatality_Analysis_Reporting_System_InitialRelease_Accidents/FeatureServer/0";
export const CRASH_FINAL_SOURCE = CRASH_SOURCE.replace("InitialRelease", "FinalRelease");
export const FARS_RELEASES: Record<number, { url: string; label: string }> = {
  2023: { url: CRASH_FINAL_SOURCE, label: "2023 final release" },
  2024: { url: CRASH_SOURCE, label: "2024 initial release" },
};
export const CRASH_FIELDS = "OBJECTID,ST_CASE,STATENAME,COUNTYNAME,CITYNAME,YEAR,MONTH,DAY,TWAY_ID,TWAY_ID2,FATALS,VE_TOTAL,PEDS,HARM_EVNAME";
export type FatalCrash = { id: string; state: string; county: string; city: string; date: string; road: string; fatalities: number | null; vehicles: number | null; pedestrians: number | null; sourceUrl: string; key?: string; release?: string; firstHarmfulEvent?: string; nonMotorists?: number | null };
const value = (raw: unknown) => raw == null ? "" : String(raw).trim();
const numeric = (raw: unknown) => raw == null || raw === "" || !Number.isFinite(Number(raw)) ? null : Number(raw);
export function normalizeCrash(a: Record<string, unknown>): FatalCrash {
  a = Object.fromEntries(Object.entries(a).map(([key, value]) => [key.toUpperCase(), value]));
  const year = numeric(a.YEAR), month = numeric(a.MONTH), day = numeric(a.DAY);
  const validDate = year && month && day && month >= 1 && month <= 12 && day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
  const date = validDate ? `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` : year ? String(year) : "";
  return { id: value(a.ST_CASE), state: value(a.STATENAME), county: value(a.COUNTYNAME), city: value(a.CITYNAME), date,
    road: [value(a.TWAY_ID), value(a.TWAY_ID2)].filter(Boolean).join(" / "), fatalities: numeric(a.FATALS), vehicles: numeric(a.VE_TOTAL), pedestrians: null,
    nonMotorists: numeric(a.PEDS), firstHarmfulEvent: value(a.HARM_EVNAME), key: `${year || "unknown"}:${value(a.STATE || a.STATENAME)}:${value(a.ST_CASE)}`,
    release: FARS_RELEASES[year || 2024]?.label || "Unverified release", sourceUrl: FARS_RELEASES[year || 2024]?.url || CRASH_SOURCE };
}
