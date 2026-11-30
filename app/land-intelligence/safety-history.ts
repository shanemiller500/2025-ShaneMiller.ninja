// Annual sources retain their real publication years. Presets never silently select partial coverage.
export type SafetyPeriod = "30d" | "90d" | "12m" | "5y" | "custom" | "available";
export const SAFETY_PERIODS = [
  { id: "30d", label: "Previous 30 days" }, { id: "90d", label: "Previous 90 days" },
  { id: "12m", label: "Previous 12 months" }, { id: "5y", label: "Previous five years" },
  { id: "custom", label: "Custom years" }, { id: "available", label: "Published years" },
] as const;
export const FARS_YEARS = [2023, 2024] as const;
export function annualPresetSupported(period: SafetyPeriod, years: readonly number[], now = new Date()) {
  if (period === "available" || period === "custom") return years.length > 0;
  // Whole-calendar-year data cannot answer a trailing daily range, even if it contains that year.
  if (period !== "5y" || now.getUTCMonth() !== 0 || now.getUTCDate() !== 1) return false;
  return Array.from({ length: 5 }, (_, index) => now.getUTCFullYear() - 1 - index).every((year) => years.includes(year));
}
export function crashDateFilter(params: URLSearchParams) {
  const from = params.get("fromYear") || "2024", to = params.get("toYear") || from;
  if (!/^\d{4}$/.test(from) || !/^\d{4}$/.test(to) || !FARS_YEARS.includes(Number(from) as 2023 | 2024) || !FARS_YEARS.includes(Number(to) as 2023 | 2024) || Number(from) > Number(to)) return null;
  return { fromYear: Number(from), toYear: Number(to), where: `YEAR=${from}` };
}
