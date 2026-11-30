import type { InspectionGroup, ParcelInspectionReport } from "./parcel-inspection";
export const attentionStatuses = new Set(["source_error", "unavailable", "partial", "coverage_unknown", "not_queried"]);
export function sourceAttention(report: ParcelInspectionReport | null): InspectionGroup[] { return report?.groups.filter((group) => attentionStatuses.has(group.status)) ?? []; }
export function sourceRetryIds(report: ParcelInspectionReport | null, now = Date.now()): string[] {
  return sourceAttention(report).filter((group) => group.status !== "not_queried" && group.issue?.retryable !== false && !retryWaitUntil(group, now)).map((group) => group.id);
}
export function retryWaitUntil(group: InspectionGroup, now = Date.now()): number | null {
  const value = group.issue?.retryAfter;
  if (!value) return null;
  // Server diagnostics return an absolute timestamp so re-renders do not extend a cooldown.
  const until = Date.parse(value);
  return Number.isFinite(until) && until > now ? until : null;
}
export function sourceStateLabel(group: InspectionGroup): string {
  return group.status === "not_queried" ? "No connected feed / access withheld" : group.status === "coverage_unknown" ? "Request completed; coverage unconfirmed" : group.status === "partial" ? "Partial results" : group.issue?.code === "source_certificate_error" ? "Source certificate problem" : group.issue?.code === "rate_limited" ? "Provider requested a wait" : "Source request failed";
}
/** A retry updates only the named sources; failures never erase previously returned findings. */
export function mergeInspectionRetry(current: ParcelInspectionReport, incoming: ParcelInspectionReport, requested: readonly string[]): ParcelInspectionReport {
  if (current.parcelKey !== incoming.parcelKey) throw new Error("The retry returned a different parcel; its results were not applied.");
  const allowed = new Set(requested);
  const replacements = new Map(incoming.groups.filter((group) => allowed.has(group.id)).map((group) => [group.id, group]));
  const groups = current.groups.map((previous) => {
    const next = replacements.get(previous.id); replacements.delete(previous.id);
    if (!next) return previous;
    if (["source_error", "unavailable"].includes(next.status) && previous.findings.length) return { ...next, status: "partial" as const, findings: previous.findings, checkedAt: previous.checkedAt, note: `Latest retry failed. Previously returned findings are retained and are not newly verified. ${next.note}` };
    return next;
  });
  return { ...current, checkedAt: incoming.checkedAt, groups: [...groups, ...Array.from(replacements.values())] };
}
