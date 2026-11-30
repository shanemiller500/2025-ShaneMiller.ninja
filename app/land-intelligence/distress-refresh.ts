import type { DistressRecord, DistressSource } from "./distress";
import { canServeDistress } from "./distress-sources";

export type DistressRefreshHealth = { sourceId: string; mode: "reviewed" | "snapshot" | "automated"; state: "ok" | "failed" | "backoff" | "disabled"; checkedAt: string; succeededAt: string; nextCheckAt: string; message: string };
export type DistressRefreshAdapter = { mode: DistressRefreshHealth["mode"]; load: () => Promise<{ records: DistressRecord[]; warnings?: string[] }> };
export class DistressRefreshError extends Error {
  constructor(message: string, public retryAfterMs = 0) { super(message); }
}
// Process-local coordination reuses the existing snapshot cache; no scheduler or infrastructure.
export function createDistressRefresher() {
  const states = new Map<string, { failures: number; health: DistressRefreshHealth }>();
  const pending = new Map<string, Promise<{ records: DistressRecord[]; warnings: string[]; health: DistressRefreshHealth }>>();
  return async function refresh(source: DistressSource, adapter: DistressRefreshAdapter, now = new Date()) {
    const base: DistressRefreshHealth = { sourceId: source.id, mode: adapter.mode, state: "disabled", checkedAt: now.toISOString(), succeededAt: "", nextCheckAt: "", message: "Source capability is not cleared." };
    if (!canServeDistress(source) || !source.storage || adapter.mode === "automated" && !source.automated) return { records: [], warnings: [base.message], health: base };
    const state = states.get(source.id);
    if (state?.failures && Date.parse(state.health.nextCheckAt) > now.getTime()) return { records: [], warnings: [state.health.message], health: { ...state.health, state: "backoff" as const } };
    if (pending.has(source.id)) return pending.get(source.id)!;
    const task = (async () => {
      try {
        const result = await Promise.resolve().then(() => adapter.load());
        const health: DistressRefreshHealth = { ...base, state: "ok", succeededAt: now.toISOString(), nextCheckAt: new Date(now.getTime() + 60000).toISOString(), message: adapter.mode === "automated" ? "Permitted adapter checked; source evidence controls status." : "Reviewed records reloaded; current proceedings were not reverified." };
        states.set(source.id, { failures: 0, health });
        return { records: result.records, warnings: result.warnings || [], health };
      } catch (e) {
        const failures = (state?.failures || 0) + 1;
        const delay = Math.max(Math.min(3600000, 60000 * 2 ** Math.min(failures - 1, 6)), e instanceof DistressRefreshError && Number.isFinite(e.retryAfterMs) ? Math.max(0, e.retryAfterMs) : 0);
        const health: DistressRefreshHealth = { ...base, state: "failed", succeededAt: state?.health.succeededAt || "", nextCheckAt: new Date(now.getTime() + delay).toISOString(), message: "Source refresh failed; retained observations do not establish current status. Retry is delayed." };
        states.set(source.id, { failures, health });
        return { records: [], warnings: [`${source.label}: ${health.message}`], health };
      } finally { pending.delete(source.id); }
    })();
    pending.set(source.id, task);
    return task;
  };
}
