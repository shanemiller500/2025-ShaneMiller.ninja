"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import type { DiscoveryInfo } from "../game/engine";

type Tab = "trophies" | "mysteries" | "sky";
type StoneAction = "begin" | "callOff" | "allies";

/**
 * The Trophy Hall: the legend being hunted (and the five legends of the land), the fossil sets, everything the
 * tribe has found and won, the zoo's live attractions and the mysteries the finds point at. Read from
 * sim/discovery.ts through the snapshot: this panel keeps no game state of its own (only which page is open).
 * The Mysteries page holds the three mystery trails + the Great Works; the Sky page the watchers, what they
 * foretell and the Sky Stone.
 */
export default function MuseumPanel({ open, onClose, info, onGo, onCapture, onSkyStone }: { open: boolean; onClose: () => void; info: DiscoveryInfo; onGo: (x: number, y: number) => void; onCapture: (on: boolean) => void; onSkyStone: (a: StoneAction) => string }) {
  const [tab, setTab] = useState<Tab>("trophies");
  const go = (x: number, y: number) => {
    onGo(x, y);
    onClose();
  };
  const sets = info.sets.filter((s) => s.done).length;
  const stoneNews = info.skyStone.phase === "seen" || info.skyStone.phase === "countdown";
  const mystNews = info.mysteries.filter((m) => !m.solved && m.stage > 0).length + info.teasers.length;
  return (
    <Modal className="dl-modal" open={open} onClose={onClose} size="lg" accent="#a16207" labelledBy="dl-museum">
      {open && (
        <div className="dl-scroll max-h-[min(86dvh,760px)] overflow-y-auto p-5 text-slate-800 dark:text-slate-100 sm:p-6">
          <h2 id="dl-museum" className="flex flex-wrap items-center gap-x-2 text-2xl font-bold">
            🏛️ Trophy Hall <span className="text-base font-semibold text-slate-400">{info.pieces.length} finds · worth {info.value}</span>
          </h2>
          <div role="tablist" aria-label="Trophy Hall pages" className="mt-3 flex gap-1 rounded-full bg-slate-100 p-1 text-[13px] font-semibold dark:bg-white/10">
            {([["trophies", "🏆 Trophies", 0], ["mysteries", "❓ Mysteries", mystNews], ["sky", "🔭 Sky", stoneNews ? "!" : 0]] as const).map(([id, label, badge]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`relative flex-1 rounded-full px-2 py-1 active:scale-95 ${tab === id ? "bg-white shadow-sm dark:bg-white/20" : "text-slate-500 dark:text-slate-300"}`}>
                {label}
                {id === "mysteries" && <span className="hidden sm:inline"> & Works</span>}
                {!!badge && <span className="ml-1 rounded-full bg-violet-500 px-1.5 text-[10.5px] text-white">{badge}</span>}
              </button>
            ))}
          </div>
          {tab === "mysteries" && <MysteriesPage info={info} go={go} />}
          {tab === "sky" && <SkyPage info={info} onSkyStone={onSkyStone} />}
          {tab === "trophies" && (<>
          {info.hall ? (
            <div className="mt-2 flex flex-wrap gap-1.5 text-[12px] font-semibold">
              <Chip tone="emerald">🙂 Morale +{info.morale}</Chip>
              <Chip tone="amber">🪙 Caravans tip {info.tip} gold</Chip>
              {info.research > 0 && <Chip tone="sky">🔬 Research +{info.research}%</Chip>}
              <button type="button" onClick={() => go(info.hall!.x, info.hall!.y)} className="rounded-full bg-slate-100 px-2.5 py-0.5 hover:bg-slate-200 active:scale-95 dark:bg-white/10 dark:hover:bg-white/20">📍 Show me</button>
            </div>
          ) : (
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              No hall yet: build a <b>Trophy Hall</b> (Build → Work, after Tools) to put the collection on show. Finds are kept safe till then.{info.research > 0 ? ` Finished fossil sets already help research (+${info.research}%).` : ""}
            </p>
          )}

          <HuntCard info={info} go={go} onCapture={onCapture} />

          <Section title="🌟 Legends of the land" note={`${info.legends.filter((l) => l.status === "slain" || l.status === "captured" || l.status === "tamed").length} of ${info.legends.length} overcome`}>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {info.legends.map((l) => {
                const won = l.status === "slain" || l.status === "captured" || l.status === "tamed";
                const heard = l.status !== "unheard";
                return (
                  <div key={l.id} className={`rounded-xl border px-2.5 py-1.5 text-[13px] ${won ? "border-amber-300/70 bg-amber-50 dark:border-amber-300/30 dark:bg-amber-300/10" : "border-slate-200 dark:border-white/10"}`}>
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{heard ? l.icon : "❔"}</span>
                      <span className="flex-1 font-semibold leading-tight">{heard ? l.name : "An unheard legend"}</span>
                      <span className="shrink-0 text-[11px] font-semibold text-slate-500 dark:text-slate-400">{STATUS[l.status]}{l.status === "escaped" && l.escaped > 1 ? ` ×${l.escaped}` : ""}</span>
                    </div>
                    {won && <p className="mt-0.5 text-[11.5px] leading-snug text-slate-600 dark:text-slate-300">{l.by ? `${l.by}, day ${l.day}. ` : `Day ${l.day}. `}{l.gift}</p>}
                    {!won && heard && <p className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">Roams {l.region}.</p>}
                  </div>
                );
              })}
            </div>
          </Section>

          <Section title="🦴 Fossil sets" note={`${sets} of ${info.sets.length} complete · each +5% research`}>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {info.sets.map((s) => (
                <div key={s.id} className={`rounded-xl border px-2.5 py-1.5 ${s.done ? "border-emerald-300/60 bg-emerald-50 dark:border-emerald-400/30 dark:bg-emerald-400/10" : "border-slate-200 dark:border-white/10"}`}>
                  <div className="flex items-center gap-2 text-[13px] font-semibold">
                    <span className="text-lg">{s.done ? "✅" : s.icon}</span>
                    <span className="flex-1">{s.name}</span>
                    <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">{s.members.filter((m) => m.have).length}/{s.members.length}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {s.members.map((m) => (
                      <span key={m.key} className={`rounded-full px-1.5 py-px text-[11px] ${m.have ? "bg-emerald-100 font-semibold text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200" : "bg-slate-100 text-slate-400 dark:bg-white/5"}`}>
                        {m.have ? "🦴 " : ""}{m.name}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Section>

          <Section title="🗃️ The collection" note={info.pieces.length ? undefined : "empty"}>
            {info.pieces.length === 0 && <Empty>Nothing yet. Dig bone beds and relics (they glint once someone walks past), mine the Deep, bring down alphas and dragons, and pick up the old bones of animals that died of age.</Empty>}
            {info.cats.map((c) => {
              const ps = info.pieces.filter((p) => p.cat === c.id);
              if (!ps.length) return null;
              return (
                <div key={c.id}>
                  <div className="mb-1 mt-2 text-[12px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{c.icon} {c.name}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {ps.map((p) => (
                      <span key={p.key} title={`Found on day ${p.day}${p.note ? ` (${p.note})` : ""}`} className="flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[12.5px] dark:border-white/10 dark:bg-white/5">
                        {p.icon} {p.name}{p.note === "cracked" ? " (cracked)" : ""}{p.n > 1 && <span className="text-[11px] font-bold text-slate-400">×{p.n}</span>}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
            {info.zoo.length > 0 && (
              <p className="mt-2 text-[12.5px]">🎪 <b>Live in the zoo:</b> {info.zoo.join(", ")}</p>
            )}
          </Section>

          </>)}
        </div>
      )}
    </Modal>
  );
}

function MysteriesPage({ info, go }: { info: DiscoveryInfo; go: (x: number, y: number) => void }) {
  return (
    <>
      <Section title="❓ World mysteries" note={`${info.mysteries.filter((m) => m.solved).length} of ${info.mysteries.length} solved`}>
        {info.teasers.map((t) => (
          <div key={t.id} className="flex items-start gap-2.5 rounded-2xl border border-violet-300/50 bg-violet-50 px-3 py-2 dark:border-violet-300/20 dark:bg-violet-300/10">
            <span className="text-xl">{t.icon}</span>
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-semibold">{t.name}</div>
              <p className="text-[12px] text-slate-600 dark:text-slate-300">{t.text}</p>
            </div>
            <button type="button" title="Show me" onClick={() => go(t.x, t.y)} className="shrink-0 rounded-full bg-white/70 px-2 py-0.5 text-xs active:scale-95 dark:bg-white/10">📍</button>
          </div>
        ))}
        {info.mysteries.map((m) => {
          const started = m.stage > 0;
          return (
            <div key={m.id} className={`rounded-2xl border px-3 py-2 ${m.solved ? "border-amber-300/70 bg-amber-50 dark:border-amber-300/30 dark:bg-amber-300/10" : started ? "border-violet-300/60 bg-violet-50/70 dark:border-violet-300/25 dark:bg-violet-300/10" : "border-slate-200 dark:border-white/10"}`}>
              <div className="flex items-center gap-2">
                <span className="text-xl">{started ? m.icon : "❔"}</span>
                <span className="flex-1 text-[14px] font-semibold">{started ? m.name : "An unknown mystery"}</span>
                {m.solved ? <span className="text-[11.5px] font-bold text-amber-700 dark:text-amber-300">✅ Solved</span> : m.x !== undefined && m.y !== undefined && (
                  <button type="button" title="Show me" onClick={() => go(m.x!, m.y!)} className="shrink-0 rounded-full bg-white/70 px-2 py-0.5 text-xs active:scale-95 dark:bg-white/10">📍 Where</button>
                )}
              </div>
              <ol className="mt-1.5 flex flex-wrap gap-1">
                {m.steps.map((s, i) => (
                  <li key={s} className={`rounded-full px-2 py-px text-[11.5px] ${i < m.stage ? "bg-violet-500 font-semibold text-white" : i === m.stage ? "border border-dashed border-violet-400 text-violet-700 dark:text-violet-200" : "bg-slate-100 text-slate-400 dark:bg-white/5"}`}>
                    {i < m.stage || i === m.stage ? s : "?"}
                  </li>
                ))}
              </ol>
              {!m.solved && m.hint && <p className="mt-1 text-[12px] leading-snug text-slate-600 dark:text-slate-300">👉 {m.hint}{m.progress ? ` (${m.progress})` : ""}</p>}
            </div>
          );
        })}
      </Section>

      <Section title="🏗️ Great Works" note="One of each, late on">
        {info.greatWorks.map((g) => (
          <div key={g.id} className={`rounded-2xl border px-3 py-2 ${g.built ? "border-emerald-300/60 bg-emerald-50 dark:border-emerald-400/30 dark:bg-emerald-400/10" : "border-slate-200 dark:border-white/10"}`}>
            <div className="flex items-center gap-2">
              <span className="text-xl">{g.icon}</span>
              <span className="flex-1 text-[14px] font-semibold">{g.name}</span>
              <span className="text-[11.5px] font-semibold text-slate-500 dark:text-slate-400">{g.built ? "✅ Built" : g.progress > 0 ? `🚧 ${Math.round(g.progress * 100)}%` : g.why ? "🔒 Not yet" : "Ready to build"}</span>
              {g.x !== undefined && g.y !== undefined && <button type="button" title="Show me" onClick={() => go(g.x!, g.y!)} className="shrink-0 rounded-full bg-white/70 px-2 py-0.5 text-xs active:scale-95 dark:bg-white/10">📍</button>}
            </div>
            <p className="mt-0.5 text-[12px] leading-snug text-slate-600 dark:text-slate-300">{g.gift}</p>
            {!g.built && (
              <p className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                {g.why ? `🔒 ${g.why}` : g.progress > 0 ? "Being built." : "Build it from Build → Wonders."}
                {g.cost && !g.progress ? ` Costs ${Object.entries(g.cost).map(([r, n]) => `${n} ${r}`).join(", ")}.` : ""}
              </p>
            )}
          </div>
        ))}
      </Section>
    </>
  );
}

function SkyPage({ info, onSkyStone }: { info: DiscoveryInfo; onSkyStone: (a: StoneAction) => string }) {
  const [said, setSaid] = useState<string | null>(null);
  const s = info.sky;
  const st = info.skyStone;
  const act = (a: StoneAction) => setSaid(onSkyStone(a));
  const pct = s.nextAt ? Math.min(100, (s.knowledge / s.nextAt) * 100) : 100;
  return (
    <>
      <Section title="🔭 The sky watchers" note={`level ${s.level} of ${s.levels}`}>
        <div className="rounded-2xl border border-slate-200 px-3 py-2 dark:border-white/10">
          <div className="flex items-center gap-2 text-[14px] font-semibold">
            <span className="text-xl">{s.levelIcon}</span>
            <span className="flex-1">{s.levelName}</span>
            <span className="text-[11.5px] tabular-nums text-slate-500 dark:text-slate-400">{s.nextAt ? `${s.knowledge} / ${s.nextAt}` : "Masters of the sky"}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1.5 text-[12px] leading-snug text-slate-600 dark:text-slate-300">
            {s.lore
              ? s.next ? `${s.next.icon} Foretold: ${s.next.name.toLowerCase()} ${s.next.inDays === 0 ? "today" : s.next.inDays === 1 ? "tomorrow" : `in ${s.next.inDays} days`}.` : `The watchers read the deep sky now: eclipses, auroras, falling stars. They'll say a day ahead what's coming${s.seen ? ` (${s.seen} foretold so far)` : ""}.`
              : `At "${s.loreAt}" the watchers start to read the deep sky: eclipses, auroras, strange falling stars. They learn on clear nights.`}
          </p>
        </div>
      </Section>

      <Section title="☄️ The Sky Stone">
        <SkyStoneCard st={st} act={act} />
        {said && <p className="text-[12px] font-semibold text-violet-700 dark:text-violet-300" role="status">{said}</p>}
      </Section>
    </>
  );
}

function SkyStoneCard({ st, act }: { st: DiscoveryInfo["skyStone"]; act: (a: StoneAction) => void }) {
  if (st.phase === "none") return <Empty>Nothing in the sky but stars… for now. (Follow the Sky Eye mystery to see further.)</Empty>;
  if (st.phase === "passed") return <Empty>🌠 The Sky Stone slid past and was gone. The sky is quiet again.</Empty>;
  if (st.phase === "falling") return <Empty>☄️ It's falling now. Everyone to the shelters!</Empty>;
  if (st.phase === "after" && st.result) {
    const r = st.result;
    const lived = Math.max(0, r.peopleBefore - r.peopleLost);
    return (
      <div className="rounded-2xl border border-amber-300/70 bg-gradient-to-br from-amber-50 to-rose-50 p-3 dark:border-amber-300/30 dark:from-amber-300/10 dark:to-rose-400/10">
        <div className="text-[15px] font-bold">🌅 {lived > 0 ? "A new age" : "The end of an age"} (day {r.day})</div>
        <div className="mt-1.5 flex flex-wrap gap-1.5 text-[12px] font-semibold">
          <Chip tone="emerald">🧍 {lived} of {r.peopleBefore} lived</Chip>
          <Chip tone="sky">🕳️ {r.sheltered} sheltered</Chip>
          {r.shieldHeld && <Chip tone="sky">🌀 The shield held</Chip>}
          <Chip tone="amber">🏚️ {r.buildingsLost} buildings lost</Chip>
          <Chip tone="amber">✅ {r.ready} of 5 ready</Chip>
        </div>
      </div>
    );
  }
  const counting = st.phase === "countdown";
  return (
    <div className="rounded-2xl border border-rose-300/70 bg-gradient-to-br from-rose-50 to-violet-50 p-3 dark:border-rose-300/30 dark:from-rose-400/10 dark:to-violet-400/10">
      <div className="flex items-center gap-2">
        <span className="text-3xl leading-none">☄️</span>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-bold uppercase tracking-wide text-rose-700 dark:text-rose-300">{counting ? `Falls in ${st.daysLeft} days (day ${st.impactDay}, noon)` : "Seen by the watchers"}</div>
          <div className="text-[15px] font-bold leading-tight">{counting ? "The tribe is preparing" : "A great stone is coming out of the sky"}</div>
        </div>
      </div>
      {!counting && (
        <p className="mt-1.5 text-[12.5px] leading-snug">
          Prepare, and in {st.warnDays} days it falls: the same strike as the end of an age, but with time to get ready. Or ask the watchers to work it out again: maybe it misses.
        </p>
      )}
      <ul className="mt-2 space-y-1">
        {st.ready.map((r) => (
          <li key={r.id} className="flex items-start gap-2 text-[12.5px]">
            <span>{r.ok ? "✅" : "⬜"}</span>
            <span className="min-w-0 flex-1"><b>{r.icon} {r.label}</b> <span className="text-slate-500 dark:text-slate-400">· {r.detail}</span></span>
          </li>
        ))}
      </ul>
      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[12.5px] font-semibold">
        {!counting && <button type="button" onClick={() => act("begin")} className="rounded-full bg-rose-500 px-3 py-1 text-white active:scale-95">⏳ Begin preparing</button>}
        {counting && !st.allies && <button type="button" onClick={() => act("allies")} className="rounded-full bg-emerald-500 px-3 py-1 text-white active:scale-95">🤝 Call our allies</button>}
        <button type="button" onClick={() => act("callOff")} className="rounded-full bg-white/80 px-3 py-1 active:scale-95 dark:bg-white/10">🌠 {counting ? "Call it off (it misses)" : "Let it pass"}</button>
      </div>
    </div>
  );
}

const STATUS: Record<DiscoveryInfo["legends"][number]["status"], string> = { unheard: "Not heard of yet", hunting: "🎯 Being hunted", escaped: "Slipped away", slain: "🏆 Slain", captured: "🎪 Captured", tamed: "🐾 Befriended" };

const PHASE = {
  rumour: { icon: "📜", label: "A rumour", hint: "Send people (or a dragon rider) near the circle on the map to find its tracks." },
  tracks: { icon: "🐾", label: "Tracks found", hint: "It's somewhere in the smaller circle: get close to see it." },
  sighted: { icon: "👁️", label: "Sighted!", hint: "It's on the map. Pick people and tap it to hunt it." },
} as const;

function HuntCard({ info, go, onCapture }: { info: DiscoveryInfo; go: (x: number, y: number) => void; onCapture: (on: boolean) => void }) {
  const h = info.hunt;
  if (!h) {
    return (
      <div className="mt-4 rounded-2xl border border-slate-200 p-3 text-[13px] text-slate-500 dark:border-white/10 dark:text-slate-400">
        🌟 {info.nextIn === null ? "Every legend of the land has been overcome. The tales are yours now." : info.nextIn > 0 ? `No legend stirs right now. The next rumour could come in about ${Math.max(1, Math.round(info.nextIn / 60))} min.` : "No legend stirs right now: listen for rumours (from day 3, once the tribe has 6 people)."}
      </div>
    );
  }
  const ph = PHASE[h.phase];
  return (
    <div className="mt-4 rounded-2xl border border-amber-300 bg-gradient-to-br from-amber-50 to-orange-50 p-3 dark:border-amber-300/40 dark:from-amber-300/10 dark:to-orange-400/10">
      <div className="flex items-center gap-2">
        <span className="text-3xl leading-none">{h.phase === "sighted" ? h.icon : ph.icon}</span>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">{h.netted ? "🕸️ Netted: dragging it home" : ph.label} · {minutes(h.left)} before it moves on</div>
          <div className="text-lg font-bold leading-tight">{h.name}</div>
        </div>
        <button type="button" onClick={() => go(h.x, h.y)} className="shrink-0 rounded-full bg-amber-300 px-3 py-1 text-[12px] font-bold text-slate-900 active:scale-95">📍 {h.phase === "sighted" ? "Show me" : "The area"}</button>
      </div>
      <p className="mt-1.5 text-[12.5px] leading-snug">{h.rumour}</p>
      <p className="mt-1 text-[12px] text-slate-600 dark:text-slate-300">{h.netted ? "Keep someone with it till it's in the zoo, or it tears free." : h.tame ? `${ph.hint} Or win it over: send someone to befriend it (it takes a lot of snacks and patience).` : ph.hint}</p>
      {!h.tame && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]">
          <span className="font-semibold">When it's worn down:</span>
          <button type="button" aria-pressed={!info.capture} onClick={() => onCapture(false)} className={`rounded-full px-2.5 py-0.5 font-semibold active:scale-95 ${!info.capture ? "bg-rose-500 text-white" : "bg-white/70 dark:bg-white/10"}`}>⚔️ Finish it</button>
          <button type="button" aria-pressed={info.capture} onClick={() => onCapture(true)} className={`rounded-full px-2.5 py-0.5 font-semibold active:scale-95 ${info.capture ? "bg-emerald-500 text-white" : "bg-white/70 dark:bg-white/10"}`}>🕸️ Take it alive</button>
          {info.capture && h.capture && <span className="text-[11.5px] text-slate-500 dark:text-slate-400">(can't yet: {h.capture}; it'll be finished instead)</span>}
        </div>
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

function Chip({ tone, children }: { tone: "emerald" | "amber" | "sky"; children: React.ReactNode }) {
  const c = tone === "emerald" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200" : tone === "amber" ? "bg-amber-100 text-amber-800 dark:bg-amber-300/15 dark:text-amber-200" : "bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200";
  return <span className={`rounded-full px-2.5 py-0.5 ${c}`}>{children}</span>;
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-[12.5px] text-slate-500 dark:text-slate-400">{children}</p>;
}

const minutes = (s: number) => (s >= 60 ? `${Math.round(s / 60)} min` : `${s}s`);
