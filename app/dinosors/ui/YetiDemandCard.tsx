"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import type { Engine, Snapshot } from "../game/engine";

/** The Yeti warlord at our gates: bow + pay gold, hand over workers, or refuse (sim/yetiClan.ts answerDemand). */
export default function YetiDemandCard({ snap, engine }: { snap: Snapshot; engine: Engine }) {
  const d = snap.yetiDemand;
  const [why, setWhy] = useState("");
  const answer = (choice: "gold" | "workers" | "refuse") => setWhy(engine.answerYetiDemand(choice) ?? "");
  return (
    <AnimatePresence>
      {d && (
        <div className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top)+64px)] z-30 flex justify-center px-2">
          <motion.div
            initial={{ y: -24, opacity: 0, scale: 0.94 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -16, opacity: 0, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
            role="alertdialog"
            aria-labelledby="yeti-demand-title"
            className="pointer-events-auto w-full max-w-[420px] rounded-3xl border-2 border-sky-200/70 bg-gradient-to-br from-slate-800 via-slate-900 to-sky-950 p-3 text-white shadow-2xl sm:p-4"
          >
            <div className="flex items-start gap-3">
              <span className="text-3xl" aria-hidden>🏔️</span>
              <div className="min-w-0 flex-1">
                <div id="yeti-demand-title" className="text-[11px] font-bold uppercase tracking-wider text-sky-200">The Yeti warlord demands tribute</div>
                <div className="mt-0.5 text-sm leading-snug text-white/85">
                  Bow and pay <b>{d.gold} gold</b>, or hand over <b>{d.workers} workers</b> to labour at their castle. Refuse, and the clan goes to war with us.
                </div>
                <div className="mt-1 text-[11px] text-white/55">{d.left}s to answer · we have {d.haveGold} gold</div>
              </div>
              <button type="button" onClick={() => engine.flyTo(d.x, d.y, Math.max(0.6, Math.min(engine.cam.zoom, 0.9)))} className="shrink-0 rounded-xl bg-white/10 px-2 py-1.5 text-xs font-bold hover:bg-white/20 active:scale-95">📍 Look</button>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <button type="button" onClick={() => answer("gold")} disabled={d.haveGold < d.gold}
                className="rounded-2xl bg-amber-400 px-2 py-2 text-xs font-extrabold text-amber-950 transition hover:bg-amber-300 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm">
                🙇 Bow + pay 🪙{d.gold}
              </button>
              <button type="button" onClick={() => answer("workers")} disabled={d.canGive < d.workers + 2}
                className="rounded-2xl bg-slate-100 px-2 py-2 text-xs font-extrabold text-slate-900 transition hover:bg-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm">
                🙇 Give {d.workers} workers
              </button>
              <button type="button" onClick={() => answer("refuse")}
                className="rounded-2xl bg-rose-600 px-2 py-2 text-xs font-extrabold transition hover:bg-rose-500 active:scale-95 sm:text-sm">
                ⚔️ Refuse
              </button>
            </div>
            {why && <p className="mt-2 text-[11px] text-amber-200" role="status">{why}</p>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
