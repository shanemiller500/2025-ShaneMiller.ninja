"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DISTRESS_EMPTY, DISTRESS_LIMIT, projectDistress, type DistressRecord } from "./distress";
import { canImportDistress, canServeDistress } from "./distress-sources";
import { normalizeDistressRow } from "./distress-adapters";
import { DISTRESS_MONITOR_KEY, distressFingerprint, emptyDistressMonitor, mergeDistressMonitor, readDistressMonitor, serializeDistressMonitor, toggleDistressWatch, type DistressMonitor } from "./distress-monitor";

const KEY = "land-intelligence:distress:reviewed:v1";
export function useDistress(enabled: boolean) {
  const [bundle, setBundle] = useState(DISTRESS_EMPTY), [local, setLocal] = useState<DistressRecord[]>([]), [error, setError] = useState("");
  const [loading, setLoading] = useState(false), [clock, setClock] = useState(() => new Date()), [revision, setRevision] = useState(0);
  const [monitor, setMonitor] = useState<DistressMonitor>(emptyDistressMonitor), [monitorError, setMonitorError] = useState("");
  const refresh = useCallback(() => setRevision((n) => n + 1), []);
  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 60000); return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController(); setLoading(true); setError("");
    fetch("/api/land-intelligence/distress", { signal: controller.signal, cache: "no-store" }).then(async (r) => {
      if (!r.ok) throw new Error("Source availability could not be checked.");
      const result = await r.json();
      if (controller.signal.aborted) return;
      if (!Array.isArray(result.records) || !Array.isArray(result.sources)) throw new Error("Invalid source response.");
      setBundle(result);
      const checked: DistressRecord[] = [];
      try {
        const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
        if (!Array.isArray(saved) || saved.length > DISTRESS_LIMIT) throw new Error("Invalid saved import.");
        for (const row of saved) {
          const source = result.sources.find((s: { id: string }) => s.id === row.sourceId);
          if (canImportDistress(source)) checked.push(normalizeDistressRow(row, source, row.observedAt));
        }
        setLocal(checked);
      } catch { checked.length = 0; setLocal([]); setError("Saved imports could not be validated. Remove them or import the original file again."); }
        try {
          const stored = readDistressMonitor(localStorage.getItem(DISTRESS_MONITOR_KEY), result.sources, result.records);
          const next = mergeDistressMonitor(stored, [...result.records, ...checked], result.sources, result.records);
          localStorage.setItem(DISTRESS_MONITOR_KEY, serializeDistressMonitor(next)); setMonitor(next); setMonitorError("");
        } catch { setMonitor(emptyDistressMonitor()); setMonitorError("Browser monitoring could not be loaded or saved. Watch persistence and change detection are unavailable; stored history was not overwritten."); }
    }).catch((e) => { if (!controller.signal.aborted) { setBundle(DISTRESS_EMPTY); setLocal([]); setError(e.message || "Source check failed."); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    const timer = setInterval(refresh, 60000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [enabled, revision, refresh]);
  useEffect(() => {
    const changed = (event: StorageEvent) => { if (event.key === DISTRESS_MONITOR_KEY || event.key === KEY || event.key === null) refresh(); };
    window.addEventListener("storage", changed); return () => window.removeEventListener("storage", changed);
  }, [refresh]);
  const records = useMemo(() => {
    const allowed = new Set(bundle.sources.filter(canServeDistress).map((s) => s.id));
    return [...bundle.records, ...local].filter((r) => allowed.has(r.sourceId));
  }, [bundle, local]);
  const monitoredRecords = useMemo(() => {
    const allowed = new Set(bundle.sources.filter((s) => canServeDistress(s) && s.storage).map((s) => s.id));
    const merged = new Map(monitor.observations.filter((v) => allowed.has(v.record.sourceId)).map((v) => [distressFingerprint(v.record), v.record]));
    for (const r of records) {
      const proof = distressFingerprint(r), old = merged.get(proof);
      merged.set(proof, old && old.currentVerifiedAt > r.currentVerifiedAt ? { ...r, verification: old.verification, currentVerifiedAt: old.currentVerifiedAt } : r);
    }
    return Array.from(merged.values());
  }, [records, monitor, bundle.sources]);
  const rows = useMemo(() => projectDistress(monitoredRecords, clock), [monitoredRecords, clock]);
  const persistMonitor = useCallback((next: DistressMonitor) => {
    localStorage.setItem(DISTRESS_MONITOR_KEY, serializeDistressMonitor(next)); setMonitor(next); setMonitorError("");
  }, []);
  const watch = useCallback((propertyId: string) => {
    if (monitorError) { setMonitorError("Monitoring storage needs attention. Clear browser monitoring history to reset it before saving watches; source records are unaffected."); return; }
    try {
      const stored = readDistressMonitor(localStorage.getItem(DISTRESS_MONITOR_KEY), bundle.sources, bundle.records);
      persistMonitor(toggleDistressWatch(stored, propertyId));
    }
    catch { setMonitorError("The watchlist could not be saved. Browser storage may be unavailable or full."); }
  }, [bundle, monitorError, persistMonitor]);
  const clearMonitoring = useCallback(() => {
    try { localStorage.removeItem(DISTRESS_MONITOR_KEY); setMonitor(emptyDistressMonitor()); setMonitorError(""); }
    catch { setMonitorError("Browser monitoring could not be removed."); }
  }, []);
  const save = useCallback((incoming: DistressRecord[]) => {
    const checked = incoming.map((r) => {
      const source = bundle.sources.find((s) => s.id === r.sourceId);
      if (!canImportDistress(source) || !source) throw new Error("Source is not cleared for manual imports.");
      return normalizeDistressRow(r as unknown as Record<string, unknown>, source, r.observedAt);
    });
    const byId = new Map(local.map((r) => [distressFingerprint(r), r])); for (const r of checked) byId.set(distressFingerprint(r), r);
    const next = Array.from(byId.values()); if (next.length > DISTRESS_LIMIT) throw new Error("Remove older imports before exceeding 1,000 observations.");
    localStorage.setItem(KEY, JSON.stringify(next)); setLocal(next);
    try { persistMonitor(mergeDistressMonitor(monitor, checked, bundle.sources, bundle.records)); }
    catch { setMonitorError("Imports were saved, but monitoring history could not be updated. Reload to retry."); }
  }, [bundle, local, monitor, persistMonitor]);
  const remove = useCallback((sourceId?: string) => {
    const next = sourceId ? local.filter((r) => r.sourceId !== sourceId) : [];
    if (!next.length) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify(next));
    setLocal(next);
    try { persistMonitor({ ...monitor, observations: monitor.observations.filter((v) => sourceId ? v.record.sourceId !== sourceId : !bundle.sources.some((s) => s.id === v.record.sourceId && canImportDistress(s))) }); }
    catch { setMonitorError("Imports removed, but retained monitoring history could not be removed. Retry removal before relying on results."); }
  }, [local, monitor, bundle.sources, persistMonitor]);
  return { bundle, rows, local, error, loading, refresh, save, remove, clock, monitor, monitorError, watch, clearMonitoring };
}
export type DistressController = ReturnType<typeof useDistress>;
