"use client";

import { Modal } from "@/components/ui/modal";
import type { PurposeInfo } from "../game/engine";

/**
 * Goals: where the tribe is headed and how it's feeling. The Age and the milestones to the next one,
 * the chief's requests, morale (and why), festivals, and the tribe's heroes. Everything here is read
 * from sim/purpose.ts through the snapshot: this panel keeps no game state of its own.
 */
export default function GoalsPanel({ open, onClose, info, onGo }: { open: boolean; onClose: () => void; info: PurposeInfo; onGo: (x: number, y: number) => void }) {
  const go = (x?: number, y?: number) => {
    if (x === undefined || y === undefined) return;
    onGo(x, y);
    onClose();
  };
  return (
    <Modal className="dl-modal" open={open} onClose={onClose} size="lg" accent="#f59e0b" labelledBy="dl-goals">
      {open && (
        <div className="dl-scroll max-h-[min(86dvh,760px)] overflow-y-auto p-5 text-slate-800 dark:text-slate-100 sm:p-6">
          <h2 id="dl-goals" className="flex items-center gap-2 text-2xl font-bold">
            🎯 Goals <span className="text-base font-semibold text-slate-400">{info.age.icon} {info.age.name}</span>
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{info.age.blurb}</p>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <MoraleCard info={info} />
            <FestivalCard info={info} go={go} />
          </div>

          <Section title="🗒️ The chief asks" note={`${info.requests.length} of ${info.slots} open${info.slots < 3 ? " · more in later Ages" : ""} · ${info.done} done`}>
            {info.requests.length === 0 && <Empty>Nothing right now. The chief will think of something soon (they're optional: ignoring one does no harm).</Empty>}
            {info.requests.map((r) => (
              <Row key={r.id} icon={r.icon} onGo={r.x !== undefined ? () => go(r.x, r.y) : undefined}>
                <div className="text-[13.5px] font-semibold leading-snug">{r.text}</div>
                <Bar have={r.have} need={r.need} />
                <div className="mt-0.5 flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{Math.min(r.have, r.need)} / {r.need}</span>
                  <span>🪙 +{r.gold} · 🙂 spirits up · {minutes(r.left)} left</span>
                </div>
              </Row>
            ))}
          </Section>

          <Section title={info.age.next ? `${info.age.next.icon} Toward the ${info.age.next.name}` : "👑 The last Age"} note={info.age.next ? `${info.age.milestones.filter((m) => m.done).length} of ${info.age.milestones.length} done` : undefined}>
            {!info.age.next && <Empty>The tribe has become a realm. Every milestone is behind you: what's left is yours to choose.</Empty>}
            <div className="grid gap-1.5 sm:grid-cols-2">
              {info.age.milestones.map((m) => (
                <div key={m.id} className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[13px] ${m.done ? "border-emerald-300/60 bg-emerald-50 dark:border-emerald-400/30 dark:bg-emerald-400/10" : "border-slate-200 dark:border-white/10"}`}>
                  <span className="text-lg">{m.done ? "✅" : m.icon}</span>
                  <span className="flex-1 leading-tight">{m.text}</span>
                  {!m.done && m.need > 1 && <span className="shrink-0 text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">{m.have}/{m.need}</span>}
                </div>
              ))}
            </div>
          </Section>

          <Section title="⭐ Heroes" note={info.heroes.length ? `${info.heroes.length} named` : undefined}>
            {info.heroes.length === 0 && <Empty>Nobody's earned a name yet. Killing blows on predators, alphas and dragons, putting out fires, taming animals and great finds in the Deep all count.</Empty>}
            <div className="flex flex-wrap gap-1.5">
              {info.heroes.map((h) => (
                <button key={h.id} type="button" title={`${h.why} · show me`} onClick={() => go(h.x, h.y)}
                  className="flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-50 px-3 py-1 text-[13px] font-semibold transition hover:brightness-95 active:scale-95 dark:border-amber-300/30 dark:bg-amber-300/10">
                  <span>{h.icon}</span>{h.name} <span className="text-amber-700 dark:text-amber-300">{h.title}</span> <span className="text-xs">📍</span>
                </button>
              ))}
            </div>
            {info.fallen.length > 0 && (
              <p className="mt-2 text-[12px] text-slate-500 dark:text-slate-400">🕯️ Remembered: {info.fallen.map((f) => `${f.name} ${f.title} (day ${f.day})`).join(" · ")}</p>
            )}
          </Section>
        </div>
      )}
    </Modal>
  );
}

function MoraleCard({ info }: { info: PurposeInfo }) {
  const m = info.morale;
  const pace = Math.round((m.work - 1) * 100);
  const trend = m.target > m.value + 2 ? "↗ rising" : m.target < m.value - 2 ? "↘ falling" : "steady";
  return (
    <div className="rounded-2xl border border-slate-200 p-3 dark:border-white/10">
      <div className="flex items-center gap-3">
        <span className="text-4xl leading-none">{m.icon}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between">
            <span className="font-bold">Morale: {m.label}</span>
            <span className="text-sm font-bold tabular-nums">{m.value}</span>
          </div>
          {/* 0..100, with the steady band (25-60) where work + courage are normal */}
          <div className="relative mt-1 h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={m.value} aria-label="Tribe morale">
            <div className="absolute inset-y-0 left-[25%] w-[35%] bg-slate-300/70 dark:bg-white/10" />
            <div className="relative h-full rounded-full bg-gradient-to-r from-rose-400 via-amber-300 to-emerald-400" style={{ width: `${m.value}%` }} />
          </div>
          <div className="mt-1 text-[11.5px] text-slate-500 dark:text-slate-400">
            {trend} · {pace > 0 ? `working ${pace}% faster, braver in a fight` : pace < 0 ? `working ${-pace}% slower, quicker to run` : "normal pace"}
          </div>
        </div>
      </div>
      {m.factors.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-[12.5px]">
          {m.factors.slice(0, 7).map((f) => (
            <li key={f.why} className="flex items-center gap-2">
              <span className="w-5 text-center">{f.icon}</span>
              <span className="flex-1 leading-tight">{f.why}</span>
              <span className={`shrink-0 font-bold tabular-nums ${f.amt > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>{f.amt > 0 ? `+${f.amt}` : f.amt}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FestivalCard({ info, go }: { info: PurposeInfo; go: (x?: number, y?: number) => void }) {
  const f = info.festival;
  return (
    <div className={`rounded-2xl border p-3 ${f.on ? "border-amber-300 bg-amber-50 dark:border-amber-300/40 dark:bg-amber-300/10" : "border-slate-200 dark:border-white/10"}`}>
      <div className="flex items-center justify-between">
        <span className="font-bold">🎉 Festivals</span>
        {f.held > 0 && <span className="text-[11px] text-slate-500 dark:text-slate-400">{f.held} held</span>}
      </div>
      {f.on ? (
        <>
          <p className="mt-1 text-[13px]">A festival is on now! {f.on.reasons.map((r) => `${r.icon} ${r.why}`).join(" · ")}</p>
          <button type="button" onClick={() => go(f.on!.x, f.on!.y)} className="mt-2 rounded-full bg-amber-300 px-3 py-1 text-[12px] font-bold text-slate-900 active:scale-95">📍 Join the party ({f.on.left}s left)</button>
        </>
      ) : f.pending.length ? (
        <>
          <p className="mt-1 text-[13px]">Planned for the next calm evening: {f.pending.map((r) => `${r.icon} ${r.why}`).join(" · ")}</p>
          {f.waiting && <p className="mt-1 text-[11.5px] text-slate-500 dark:text-slate-400">⏳ {f.waiting}</p>}
        </>
      ) : (
        <p className="mt-1 text-[12.5px] text-slate-500 dark:text-slate-400">After something big (every 5th raid beaten, the camp growing, a new Age, a pyramid stage, an alliance, a dragon brought down) the tribe throws a festival on the next calm evening: dancing round the fire, roast on the feast table, a dragon show if you have a pit. It lifts morale for a long while.</p>
      )}
    </div>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2">
        <h3 className="whitespace-nowrap text-lg font-bold">{title}</h3>
        {note && <span className="text-[11.5px] text-slate-500 dark:text-slate-400">{note}</span>}
      </div>
      <div className="space-y-1.5">{children}</div>
    </section>
  );
}

function Row({ icon, onGo, children }: { icon: string; onGo?: () => void; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200 px-3 py-2 dark:border-white/10">
      <span className="text-xl leading-tight">{icon}</span>
      <div className="min-w-0 flex-1">{children}</div>
      {onGo && (
        <button type="button" title="Show me" onClick={onGo} className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs hover:bg-slate-200 active:scale-95 dark:bg-white/10 dark:hover:bg-white/20">
          📍
        </button>
      )}
    </div>
  );
}

function Bar({ have, need }: { have: number; need: number }) {
  return (
    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
      <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400" style={{ width: `${Math.min(100, (Math.max(0, have) / Math.max(1, need)) * 100)}%` }} />
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-[12.5px] text-slate-500 dark:text-slate-400">{children}</p>;
}

const minutes = (s: number) => (s >= 60 ? `${Math.round(s / 60)} min` : `${s}s`);
