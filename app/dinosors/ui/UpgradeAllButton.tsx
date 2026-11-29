"use client";

import { useState } from "react";
import type { Engine } from "../game/engine";
import { upgradeStatus, type UpgradeKind } from "../sim/build";

/**
 * "⬆️ Upgrade all …": clickable whenever there's anything left to queue, even while earlier upgrades are
 * still being built (those just show as "· N on the way"). Only greyed out when there's truly nothing to do.
 */
export function UpgradeAllButton({ engine, kind = "all", label, emptyLabel, className = "" }: { engine: Engine; kind?: UpgradeKind; label: string; emptyLabel?: string; className?: string }) {
  const [, refresh] = useState(0);
  const { available, queued } = upgradeStatus(engine.world, kind);
  const disabled = available === 0;
  const onTheWay = queued ? ` · ${queued} on the way` : "";
  const text = disabled
    ? queued ? `${queued} upgrade${queued === 1 ? "" : "s"} on the way` : emptyLabel ? `${emptyLabel}: nothing to upgrade yet` : "No upgrades available"
    : `${label}${onTheWay}`;
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={text}
      onClick={() => { engine.upgradeAll(kind); refresh((n) => n + 1); }}
      className={`flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-3 py-2 text-sm font-bold text-slate-950 transition hover:bg-amber-300 active:scale-95 disabled:cursor-default disabled:bg-amber-400/50 disabled:text-slate-900/70 ${className}`}
    >
      <span aria-hidden="true">⬆️</span>
      <span>{text}</span>
    </button>
  );
}
