"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { trackEvent } from "@/utils/mixpanel";
import { Modal } from "@/components/ui/modal";
import { DISCOVERY_BY_ID } from "./data/facts";
import { sp } from "./data/species";
import { Engine, type Snapshot, type UIEvent } from "./game/engine";
import { DEFAULT_SETTINGS, hasIdbWorld, loadIdbWorld, loadSettings, saveSettings, type Settings } from "./game/save";
import { DEFAULT_TOOL, type ToolState } from "./game/tools";
import AboutPanel from "./ui/AboutPanel";
import CampPanel from "./ui/CampPanel";
import ShiftsPanel from "./ui/ShiftsPanel";
import DinoCard from "./ui/DinoCard";
import StickerBook from "./ui/StickerBook";
import Toasts, { type Toast } from "./ui/Toasts";
import GoalsPanel from "./ui/GoalsPanel";
import MuseumPanel from "./ui/MuseumPanel";
import Toolbar from "./ui/Toolbar";
import TrainPanel from "./ui/TrainPanel";
import DragonPanel from "./ui/DragonPanel";
import HatchScene from "./ui/HatchScene";
import TopBar, { type TopPanel } from "./ui/TopBar";
import ViewControls from "./ui/ViewControls";
import { Minimap } from "./ui/Minimap";
import RaidBanner from "./ui/RaidBanner";
import YetiDemandCard from "./ui/YetiDemandCard";
import EvolutionPanel from "./ui/EvolutionPanel";
import CloudPanel from "./ui/CloudPanel";
import SelectionBar from "./ui/SelectionBar";
import EditModeBar from "./ui/EditModeBar";
import InspectPanel from "./ui/InspectPanel";
import SavedGames from "./ui/SavedGames";
import CivPanel, { CivChoice } from "./ui/CivPanel";
import DeepHud from "./ui/DeepHud";
import { HintBubbles, TipCoach } from "./ui/Guide";
import HelpPanel from "./ui/HelpPanel";
import DiplomacyPanel from "./ui/DiplomacyPanel";
import { AgeEnds, ExtinctionBanner, ExtinctionConfirm } from "./ui/Extinction";
import { newestSlot, putSlot } from "./game/slots";
import { hasDinoProgress, useCloud } from "./ui/useCloud";
import { useRouter } from "next/navigation";
import { tidyStorage } from "@/utils/storageJanitor";
import { QUALITY_INFO } from "./render/quality";

/* ------------------------------------------------------------------ */
/*  DinosorsClient: mounts the canvas game engine and the floating     */
/*  toy-box UI. The engine runs its own rAF loop; React only polls a   */
/*  snapshot a few times a second and listens for discrete events.     */
/* ------------------------------------------------------------------ */
export default function DinosorsClient({ fontClass }: { fontClass: string }) {
  const uiRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  useEffect(() => {
    const root = uiRef.current;
    if (!root) return;
    let frame = 0;
    let scroller: HTMLElement | null = null;
    let goal = 0;
    let last = 0;
    const stop = () => { if (frame) cancelAnimationFrame(frame); frame = 0; scroller = null; };
    const animate = (now: number) => {
      if (!scroller) return;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
      last = now;
      scroller.scrollTop += (goal - scroller.scrollTop) * (1 - Math.exp(-dt * 16));
      if (Math.abs(goal - scroller.scrollTop) < 0.5) { scroller.scrollTop = goal; stop(); }
      else frame = requestAnimationFrame(animate);
    };
    const wheel = (event: WheelEvent) => {
      if (event.defaultPrevented || event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      // Keep high resolution trackpad scrolling native; ease discrete mouse notches.
      if (event.deltaMode === 0 && Math.abs(event.deltaY) < 40) return;
      if (!(event.target instanceof Element)) return;
      let element = event.target.closest<HTMLElement>(".dl-scroll");
      while (element && element.scrollHeight <= element.clientHeight + 1) element = element.parentElement?.closest<HTMLElement>(".dl-scroll") ?? null;
      if (!element || !root.contains(element)) return;
      const max = element.scrollHeight - element.clientHeight;
      const delta = event.deltaY * (event.deltaMode === 1 ? 28 : event.deltaMode === 2 ? element.clientHeight : 1);
      if ((element.scrollTop <= 0 && delta < 0) || (element.scrollTop >= max - 1 && delta > 0)) return;
      event.preventDefault();
      if (scroller !== element) { stop(); scroller = element; goal = element.scrollTop; last = 0; }
      goal = Math.max(0, Math.min(max, goal + delta));
      if (!frame) frame = requestAnimationFrame(animate);
    };
    root.addEventListener("wheel", wheel, { passive: false });
    root.addEventListener("pointerdown", stop);
    return () => { stop(); root.removeEventListener("wheel", wheel); root.removeEventListener("pointerdown", stop); };
  }, []);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [tool, setToolState] = useState<ToolState>(DEFAULT_TOOL);
  const [toasts, setToasts] = useState<Toast[]>([]);
  /** the latest big event (sim/headlines.ts): a banner whatever the pop-up setting */
  const [headline, setHeadline] = useState<Toast | null>(null);
  /** every message, newest first (the 🔔 list), and how many came in since it was last opened */
  const [log, setLog] = useState<Toast[]>([]);
  const [unread, setUnread] = useState(0);
  const [mobileMapOpen, setMobileMapOpen] = useState(false);
  const popupsRef = useRef(false);
  /** a dragon hatching scene playing (its dragon id) */
  const [hatchId, setHatchId] = useState<number | null>(null);
  const [panel, setPanel] = useState<TopPanel>(null);
  const [campOpen, setCampOpen] = useState(false);
  const [diplomacyOpen, setDiplomacyOpen] = useState(false);
  const [shiftsOpen, setShiftsOpen] = useState(false);
  const [trainOpen, setTrainOpen] = useState(false);
  const [evoOpen, setEvoOpen] = useState(false);
  const [stickersOpen, setStickersOpen] = useState(false);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [museumOpen, setMuseumOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [savesOpen, setSavesOpen] = useState(false);
  const [civOpen, setCivOpen] = useState(false);
  const [choiceOpen, setChoiceOpen] = useState(false);
  const [extOpen, setExtOpen] = useState(false);
  const [help, setHelp] = useState<{ open: boolean; section?: string }>({ open: false });
  const [extCause, setExtCause] = useState<"asteroid" | "supervolcano">("asteroid");
  const [confirm, setConfirm] = useState<null | "new" | "reset">(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  /** the world's first frame is on screen (until then the loading screen covers the empty canvas) */
  const [ready, setReady] = useState(false);
  const [sticker, setSticker] = useState<string | null>(null);
  const toastId = useRef(1);
  const router = useRouter();

  const pushToast = useCallback((t: Omit<Toast, "id">) => {
    const id = toastId.current++;
    setLog((list) => [{ ...t, id }, ...list.filter((x) => x.text !== t.text)].slice(0, 60));
    setUnread((n) => n + 1);
    // a big event always gets its banner
    if (t.major) {
      setHeadline({ ...t, id });
      setToasts([]);
      return;
    }
    // pop-ups only if they've been switched on (they collect in the 🔔 list either way)
    if (!popupsRef.current) return;
    // only the newest evolution update is worth keeping on screen
    setToasts([{ ...t, id }]);
  }, []);
  useEffect(() => {
    popupsRef.current = settings.popups;
  }, [settings.popups]);

  useEffect(() => {
    trackEvent("Dinosors Page Viewed", { page: "Dinosors" });
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    // Building the world (reading the save, growing the land) takes a moment. Doing it straight away would hold
    // up the very first paint, so the loading screen goes up first and the world is built a frame or two later.
    const boot = () => {
    setReady(false);
    // the site's shared storage can fill up with other pages' caches: make room first
    tidyStorage();
    const s = loadSettings();
    setSettings(s);
    const engine = new Engine(canvas);
    engineRef.current = engine;
    // handy for poking at the world from devtools while developing
    if (process.env.NODE_ENV !== "production") (window as unknown as { __dinosors?: Engine }).__dinosors = engine;
    engine.audio.setMuted(s.muted);
    engine.audio.setVolume(s.volume);
    engine.setQuality(s.quality);

    const fit = () => engine.resize(wrap.clientWidth, wrap.clientHeight);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);

    const off = engine.on((e: UIEvent) => {
      switch (e.type) {
        case "toast":
          pushToast({ icon: e.icon, text: e.text, fact: e.fact, x: e.x, y: e.y, major: e.major });
          break;
        case "discover":
          setSticker(e.id);
          window.setTimeout(() => setSticker((cur) => (cur === e.id ? null : cur)), 3600);
          trackEvent("Dinosors Discovery", { id: e.id });
          break;
        case "unlock":
          pushToast({ icon: "🔓", text: `New in the toy box: ${sp(e.species).nick}!` });
          break;
        case "openCamp":
          setPanel(null);
          setCivOpen(false);
          setEvoOpen(false);
          setShiftsOpen(false);
          setTrainOpen(false);
          setMobileMapOpen(false);
          setCampOpen(true);
          break;
        case "openCiv":
          setPanel(null);
          setCampOpen(false);
          setEvoOpen(false);
          setShiftsOpen(false);
          setTrainOpen(false);
          setMobileMapOpen(false);
          setCivOpen(true);
          break;
        case "confirmEnd":
          setExtCause(e.cause);
          setExtOpen(true);
          break;
        case "view":
          // panels from the other world would sit on top of the HUD
          setCampOpen(false);
          setEvoOpen(false);
          setCivOpen(false);
          setSnap(engine.snapshot());
          break;
        case "saved":
          pushToast({ icon: "💾", text: "World saved!" });
          break;
        case "ready":
          setReady(true);
          break;
        case "quality":
          pushToast({ icon: "🎚️", text: `Graphics eased to ${QUALITY_INFO[engine.quality.level].name} to keep things smooth. Change it any time in the menu.` });
          setSnap(engine.snapshot());
          break;
        case "hatchScene":
          setHatchId(e.dragon);
          break;
        case "select":
        case "inspect":
          setSnap(engine.snapshot());
          setToolState({ ...engine.tool });
          break;
      }
    });
    engine.start();
    // a refresh comes back to where you were looking, not the base camp
    engine.restoreCam();
    setSnap(engine.snapshot());
    // pick up where you left off: whichever save is newest wins (this browser's save, the IndexedDB
    // overflow copy when localStorage was full, or a saved-games slot). Decide first, then load once.
    void Promise.all([hasIdbWorld() ? loadIdbWorld() : Promise.resolve(null), newestSlot()]).then(([idb, slot]) => {
      if (engineRef.current !== engine) return;
      let best: { data: string; at: number; day?: number } | null = engine.startedFresh ? null : { data: "", at: engine.world.savedAt };
      if (idb) {
        let at = 0;
        try {
          at = Number((JSON.parse(idb) as { savedAt?: number }).savedAt) || 0;
        } catch {
          /* unreadable: importSave below will refuse it too */
        }
        if (!best || at > best.at) best = { data: idb, at };
      }
      if (slot && (!best || slot.savedAt > best.at + 3000)) best = { data: slot.data, at: slot.savedAt, day: slot.day };
      if (!best?.data) return;
      if (engine.importSave(best.data) && best.day) pushToast({ icon: "▶️", text: `Welcome back! Picked up where you left off — Day ${best.day}.` });
    });
    // the engine refreshes the "latest" slot with every autosave; this one is for leaving the page
    const keepLatest = () => {
      if (engineRef.current === engine) void putSlot(engine.makeSlot("latest"));
    };
    // a snapshot every 5 minutes lets you go back in time
    const autoTimer = window.setInterval(() => {
      if (document.visibilityState === "visible" && engineRef.current === engine) void putSlot(engine.makeSlot("auto"));
    }, 5 * 60_000);
    const poll = window.setInterval(() => setSnap(engine.snapshot()), 500);

    const onHide = () => {
      if (document.visibilityState === "hidden") {
        engine.saveCam();
        engine.save(true);
        keepLatest();
        engine.audio.suspend();
        engine.stop();
      } else {
        engine.audio.resume();
        engine.start();
      }
    };
    const onPageHide = () => {
      engine.saveCam();
      engine.save(true);
      keepLatest();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);

    if (!s.welcomed) {
      window.setTimeout(() => pushToast({ icon: "🦕", text: "Welcome to Dinosaur Land! Drag to explore, tap anything to see what happens." }), 600);
      saveSettings({ ...s, welcomed: true });
    }

    return () => {
      engine.save(true);
      keepLatest();
      window.clearInterval(autoTimer);
      off();
      ro.disconnect();
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      engine.destroy();
      engineRef.current = null;
    };
    };
    let dispose: (() => void) | null = null;
    let started = false;
    let cancelled = false;
    const start = () => {
      if (started || cancelled) return;
      started = true;
      dispose = boot();
    };
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(start);
    });
    // (a tab opened in the background gets no animation frames: start anyway after a moment)
    const fallback = window.setTimeout(start, 500);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.clearTimeout(fallback);
      dispose?.();
    };
  }, [pushToast]);

  // stable (so the memoized toolbar doesn't re-render every poll); reads the latest value from a ref
  const trainOpenRef = useRef(trainOpen);
  trainOpenRef.current = trainOpen;
  const closeNavigation = () => {
    setDiplomacyOpen(false);
    setPanel(null);
    setCampOpen(false);
    setEvoOpen(false);
    setCivOpen(false);
    setShiftsOpen(false);
    setTrainOpen(false);
    setMobileMapOpen(false);
  };
  const toggleTrain = useCallback(() => {
    if (!trainOpenRef.current) {
      setDiplomacyOpen(false);
      setCampOpen(false);
      setEvoOpen(false);
      setCivOpen(false);
      setShiftsOpen(false);
      setMobileMapOpen(false);
      setPanel(null);
    }
    setTrainOpen((open) => !open);
  }, []);

  const setTool = useCallback((t: Partial<ToolState>) => {
    const e = engineRef.current;
    if (!e) return;
    e.audio.unlock();
    e.setTool(t);
    if (t.id && t.id !== "hand") setTrainOpen(false);
    setToolState({ ...e.tool });
  }, []);

  const updateSettings = (s: Partial<Settings>) => {
    const next = { ...settings, ...s };
    setSettings(next);
    saveSettings(next);
    const e = engineRef.current;
    if (e) {
      e.audio.setMuted(next.muted);
      e.audio.setVolume(next.volume);
      if (s.quality) e.setQuality(next.quality);
    }
  };

  const engine = engineRef.current;
  const cloud = useCloud(engine, (icon, text) => pushToast({ icon, text }));
  // the chamber was just opened: offer the big choice (once per discovery)
  const pending = !!snap?.civ.pending;
  const offered = useRef(false);
  useEffect(() => {
    if (pending && !offered.current) {
      offered.current = true;
      setChoiceOpen(true);
    }
    if (!pending) offered.current = false;
  }, [pending]);
  const disc = sticker ? DISCOVERY_BY_ID[sticker] : null;

  return (
    <div ref={uiRef} className={`dl-root fixed inset-0 z-40 select-none overflow-hidden bg-[#1f5f8a] text-white ${fontClass}`} style={{ touchAction: "none" }}>
      <div ref={wrapRef} className="absolute inset-0">
        <canvas ref={canvasRef} data-dl-world-canvas className="block h-full w-full cursor-grab active:cursor-grabbing" aria-label="Dinosaur Land world. Drag to explore, tap to interact." />
      </div>

      {/* the loading screen: up until the world's first frame is actually on the canvas, then it fades away
          (an empty canvas is black, so taking it down any sooner shows a black flash) */}
      <div className={`dl-loading pointer-events-none absolute inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[radial-gradient(120%_90%_at_50%_30%,#2a7fb0,#143e5c)] ${engine && snap && ready ? "dl-loading-done" : ""}`} role="status" aria-live="polite" aria-hidden={!!(engine && snap && ready)}>
        <span className="dl-spinner" aria-hidden />
        <span className="text-[15px] font-semibold tracking-wide text-white/85">Waking up Dinosaur Land…</span>
      </div>
      {engine && snap && (
        <>
          <TopBar
            snap={snap}
            engine={engine}
            panel={panel}
            setPanel={(next) => { if (next) closeNavigation(); setPanel(next); }}
            log={log}
            unread={unread}
            popups={settings.popups}
            onTogglePopups={(on) => { updateSettings({ popups: on }); if (!on) setToasts([]); }}
            onRead={() => setUnread(0)}
            onGo={(x, y) => engine.flyTo(x, y, Math.max(engine.cam.zoom, 0.8))}
            muted={settings.muted}
            onMute={() => {
              engine.audio.unlock();
              updateSettings({ muted: !settings.muted });
            }}
            onStickers={() => { closeNavigation(); setStickersOpen(true); }}
            onGoals={() => { closeNavigation(); setGoalsOpen(true); }}
            onMuseum={() => { closeNavigation(); setMuseumOpen(true); }}
            onSaves={() => { closeNavigation(); setSavesOpen(true); }}
            onAbout={() => { closeNavigation(); setAboutOpen(true); }}
            onSave={() => {
              engine.save();
              if (cloud.state.status === "signedIn") void cloud.saveNow();
            }}
            cloudStatus={cloud.state.status}
            onCloud={() => { closeNavigation(); cloud.show(cloud.state.view ? null : cloud.state.status === "signedIn" ? "account" : "welcome"); }}
            onLeave={() => cloud.leave(() => router.push("/projects"))}
            onNew={() => { closeNavigation(); setConfirm("new"); }}
            onReset={() => { closeNavigation(); setConfirm("reset"); }}
            onDiplomacy={() => { const next = !diplomacyOpen; closeNavigation(); setDiplomacyOpen(next); }}
            diplomacyOpen={diplomacyOpen}
            onCamp={() => { const next = !campOpen; closeNavigation(); setCampOpen(next); }}
            onEvolution={() => { const next = !evoOpen; closeNavigation(); setEvoOpen(next); }}
            onCiv={() => { const next = !civOpen; closeNavigation(); setCivOpen(next); }}
            onDeep={() => { closeNavigation(); if (engine.view === "deep") engine.leaveDeep(); else engine.enterDeep(); }}
            onHelp={() => { closeNavigation(); setHelp({ open: true }); }}
            onTips={() => updateSettings({ tips: !settings.tips })}
            tipsOn={settings.tips}
            quality={settings.quality}
            onQuality={(quality) => updateSettings({ quality })}
            onExtinction={() => {
              setExtCause("asteroid");
              setExtOpen(true);
            }}
            civOpen={civOpen}
            campOpen={campOpen}
            evoOpen={evoOpen}
          />
          <Toasts
            toasts={toasts}
            headline={headline}
            onHeadlineDone={(id) => setHeadline((h) => (h?.id === id ? null : h))}
            log={log}
            unread={unread}
            popups={settings.popups}
            onTogglePopups={(on) => {
              updateSettings({ popups: on });
              if (!on) setToasts([]);
            }}
            onRead={() => setUnread(0)}
            onDismiss={(id) => setToasts((l) => l.filter((t) => t.id !== id))}
            onGo={(x, y) => engine.flyTo(x, y, Math.max(engine.cam.zoom, 0.8))}
          />
          {snap.view === "deep" ? (
            <DeepHud snap={snap} engine={engine} />
          ) : (
            <>
              <ViewControls engine={engine} followId={snap.followId} cardOpen={!!snap.selected} showQuickActions={snap.selection.length === 0 && tool.id === "hand"} wallsAvailable={snap.tribe.walls.built + snap.tribe.walls.planned > 0} />
              <Minimap engine={engine} cardOpen={!!snap.selected} mobileOpen={mobileMapOpen} onMobileToggle={() => { const next = !mobileMapOpen; closeNavigation(); setMobileMapOpen(next); }} />
              <Toolbar tool={tool} setTool={setTool} unlocked={snap.unlocked} learned={snap.camp.learned} stock={snap.camp.stock} ownedBuilds={snap.camp.ownedBuilds} civDone={snap.civ.done} civPath={snap.civ.path} trainOpen={trainOpen} onTrain={toggleTrain} shiftOpen={shiftsOpen} onShifts={() => { const next = !shiftsOpen; closeNavigation(); setShiftsOpen(next); }} orphanNests={snap.orphanNests} onClaimNest={(id) => engineRef.current?.claimNest(id)} mapOpen={mobileMapOpen} onMap={() => { const next = !mobileMapOpen; closeNavigation(); setMobileMapOpen(next); }} />
              {trainOpen && <TrainPanel engine={engine} onClose={() => setTrainOpen(false)} />}
              <SelectionBar snap={snap} engine={engine} toolOn={tool.id !== "hand"} />
              <EditModeBar engine={engine} />
              {snap.inspect && !snap.selected && !engine.selectedDragon() && !engine.selectedEgg && <InspectPanel info={snap.inspect} snap={snap} engine={engine} />}
              {!trainOpen && (engine.selectedDragon() || engine.selectedEgg) ? <DragonPanel engine={engine} snap={snap} /> : null}
            </>
          )}
          {snap.view === "surface" && snap.selected && !trainOpen && (
            <DinoCard
              info={snap.selected}
              engine={engine}
              onCamp={() => { closeNavigation(); setCampOpen(true); }}
              onClose={() => {
                if (snap.selected?.kind === "human") engine.clearSelection();
                else engine.select(0);
                setSnap(engine.snapshot());
              }}
            />
          )}
          <AnimatePresence initial={false} mode="wait">
            {diplomacyOpen && <DiplomacyPanel engine={engine} snap={snap} onClose={() => setDiplomacyOpen(false)} onBuild={() => { setTool({ id: "build", build: "tradingPost" }); setDiplomacyOpen(false); }} />}
            {campOpen && <CampPanel key="camp" snap={snap} engine={engine} onClose={() => setCampOpen(false)} onBuildStation={(kind) => { setTool({ id: "build", build: kind }); setCampOpen(false); }} />}
            {shiftsOpen && <ShiftsPanel key="shifts" snap={snap} engine={engine} onClose={() => setShiftsOpen(false)} onResearch={() => { closeNavigation(); setCivOpen(true); }} />}
            {evoOpen && <EvolutionPanel key="evolution" snap={snap} engine={engine} onClose={() => setEvoOpen(false)} />}
            {civOpen && <CivPanel key="civilization" snap={snap} engine={engine} onClose={() => setCivOpen(false)} onChoose={() => setChoiceOpen(true)} onExtinction={() => setExtOpen(true)} onBuildStation={(kind) => { setTool({ id: "build", build: kind }); setCivOpen(false); }} />}
          </AnimatePresence>
          <RaidBanner snap={snap} engine={engine} />
          <YetiDemandCard snap={snap} engine={engine} />
          {hatchId !== null && <HatchScene key={hatchId} engine={engine} dragonId={hatchId} onClose={() => setHatchId(null)} />}
          <CivChoice open={choiceOpen} onClose={() => setChoiceOpen(false)} engine={engine} fontClass={fontClass} />
          <ExtinctionConfirm open={extOpen} cause={extCause} onClose={() => setExtOpen(false)} snap={snap} engine={engine} fontClass={fontClass} onToast={(icon, text) => pushToast({ icon, text })} />
          <ExtinctionBanner snap={snap} />
          {(() => {
            // tips + bubbles stay out of the way while anything else is open
            const busy = diplomacyOpen || toasts.length > 0 || !!headline || panel !== null || mobileMapOpen || trainOpen || campOpen || shiftsOpen || civOpen || evoOpen || savesOpen || stickersOpen || goalsOpen || museumOpen || aboutOpen || help.open || extOpen || choiceOpen || !!confirm || !!snap.inspect || !!snap.selected || !!engine.selectedDragon() || !!engine.selectedEgg || snap.extinction.phase !== "idle" && snap.extinction.phase !== "ruins";
            return (
              <>
                <TipCoach snap={snap} enabled={settings.tips} busy={busy} onOff={() => updateSettings({ tips: false })} onHelp={(section) => setHelp({ open: true, section })} />
                <HintBubbles engine={engine} enabled={settings.tips} busy={busy || tool.id !== "hand"} view={snap.view} />
              </>
            );
          })()}
          <HelpPanel open={help.open} section={help.section} onClose={() => setHelp({ open: false })} fontClass={fontClass} tipsOn={settings.tips} onTips={() => updateSettings({ tips: !settings.tips })} />
          <AgeEnds
            snap={snap}
            engine={engine}
            fontClass={fontClass}
            onLoad={() => {
              engine.observeRuins();
              setSavesOpen(true);
            }}
            onNew={() => {
              void putSlot(engine.makeSlot("auto", `The age that ended · Day ${engine.world.day}`, "Ages"));
              engine.newWorld();
              pushToast({ icon: "🌋", text: "A fresh Dinosaur Land!" });
            }}
          />
          {snap.orderFor > 0 && (
            <div className="dl-glass pointer-events-auto absolute left-1/2 top-24 z-30 flex -translate-x-1/2 items-center gap-3 rounded-3xl px-4 py-2.5 shadow-2xl sm:top-24">
              <span className="text-2xl">🎯</span>
              <span className="text-[15px] font-semibold">Tap a dino to hunt it — or tap the ground to guard that spot</span>
              <button type="button" onClick={() => { engine.orderFor = 0; setSnap(engine.snapshot()); }} className="rounded-full bg-white/15 px-3 py-1 text-sm font-bold hover:bg-white/25">
                Cancel
              </button>
            </div>
          )}
          {disc && (
            <button
              type="button"
              onClick={() => {
                setSticker(null);
                setStickersOpen(true);
              }}
              className={`dl-pop pointer-events-auto absolute left-1/2 top-24 z-30 sm:top-auto ${snap.tribe.raid ? "sm:bottom-[190px]" : "sm:bottom-36"} flex -translate-x-1/2 items-center gap-3 rounded-3xl border-2 border-amber-300/80 bg-gradient-to-br from-amber-400 to-orange-500 px-5 py-3 text-left shadow-2xl shadow-orange-900/40`}
            >
              <span className="text-4xl drop-shadow">{disc.icon}</span>
              <span>
                <span className="block text-xs font-semibold uppercase tracking-wider text-amber-50/90">New sticker!</span>
                <span className="block text-lg font-bold leading-tight">{disc.name}</span>
              </span>
            </button>
          )}
          <StickerBook open={stickersOpen} onClose={() => setStickersOpen(false)} found={snap.discoveries} seen={snap.seen} />
          <MuseumPanel open={museumOpen} onClose={() => setMuseumOpen(false)} info={snap.discovery} onGo={(x, y) => engine.flyTo(x, y, Math.max(engine.cam.zoom, 0.8))} onCapture={(on) => engine.setLegendCapture(on)} onSkyStone={(a) => engine.skyStone(a)} />
          <GoalsPanel open={goalsOpen} onClose={() => setGoalsOpen(false)} info={snap.purpose} onGo={(x, y) => engine.flyTo(x, y, Math.max(engine.cam.zoom, 0.8))} />
          <AboutPanel
            open={aboutOpen}
            onClose={() => setAboutOpen(false)}
            dragons={aboutOpen ? engine.hatchList() : []}
            onWatchHatch={(id) => {
              setAboutOpen(false);
              setHatchId(id);
            }}
          />
          <SavedGames open={savesOpen} onClose={() => setSavesOpen(false)} engine={engine} fontClass={fontClass} onToast={(icon, text) => pushToast({ icon, text })} />
          <CloudPanel cloud={cloud} fontClass={fontClass} hasLocal={hasDinoProgress(engine)} />
          <Modal className="dl-modal" open={!!confirm} onClose={() => setConfirm(null)} size="sm" accent="#f59e0b" labelledBy="dl-confirm">
            <div className={`p-6 text-slate-800 dark:text-slate-100 ${fontClass}`}>
              <div className="text-4xl">{confirm === "reset" ? "🧨" : "🌍"}</div>
              <h2 id="dl-confirm" className="mt-2 text-xl font-bold">
                {confirm === "reset" ? "Reset everything?" : "Make a brand new world?"}
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {confirm === "reset" ? "This world, your stickers and unlocked dinos will all be wiped." : "This world will be replaced (a copy stays in 📂 Saved games). Your stickers and unlocked dinos stay."}
              </p>
              <div className="mt-5 flex gap-2">
                <button type="button" onClick={() => setConfirm(null)} className="flex-1 rounded-2xl bg-slate-100 px-4 py-3 font-semibold text-slate-700 hover:bg-slate-200 dark:bg-white/10 dark:text-white dark:hover:bg-white/15">
                  Keep playing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    // the world you're leaving stays in Saved games
                    void putSlot(engine.makeSlot("auto", `Before ${confirm === "reset" ? "reset" : "new world"} · Day ${engine.world.day}`));
                    if (confirm === "reset") engine.resetEverything();
                    else engine.newWorld();
                    setConfirm(null);
                    setCampOpen(false);
                    pushToast({ icon: "🌋", text: "A fresh Dinosaur Land!" });
                  }}
                  className="flex-1 rounded-2xl bg-amber-500 px-4 py-3 font-bold text-white hover:bg-amber-600"
                >
                  {confirm === "reset" ? "Reset" : "New world"}
                </button>
              </div>
            </div>
          </Modal>
        </>
      )}
      <style>{`
        @keyframes dl-pop { 0% { transform: translate(-50%, 30px) scale(.6); opacity: 0 } 60% { transform: translate(-50%, -6px) scale(1.06); opacity: 1 } 100% { transform: translate(-50%, 0) scale(1) } }
        .dl-pop { animation: dl-pop .55s cubic-bezier(.2,1.4,.4,1) both }
        /* the loading ring: a transform animation, so it keeps turning even while the world is being built */
        @keyframes dl-spin { to { transform: rotate(360deg) } }
        .dl-loading { opacity: 1; visibility: visible; transition: opacity .3s ease, visibility 0s linear 0s }
        .dl-loading-done { opacity: 0; visibility: hidden; transition: opacity .3s ease, visibility 0s linear .3s }
        .dl-loading-done .dl-spinner { animation: none }
        .dl-spinner { width: 44px; height: 44px; border-radius: 9999px; border: 3px solid rgba(255,255,255,.2); border-top-color: #fbbf24; animation: dl-spin .9s linear infinite; will-change: transform }
        /* the HUD: dark frosted glass, hairline edges, soft depth. One accent (amber) marks what's on. */
        .dl-root {
          --dl-accent: #fbbf24;
          font-feature-settings: "cv11", "ss01", "calt";
          letter-spacing: -0.006em;
          -webkit-font-smoothing: antialiased;
          -moz-osx-font-smoothing: grayscale;
          text-rendering: optimizeLegibility;
        }
        .dl-root button { -webkit-tap-highlight-color: transparent }
        .dl-root button:focus-visible, .dl-root [role="radio"]:focus-visible, .dl-root input:focus-visible { outline: 2px solid var(--dl-accent); outline-offset: 2px }
        .dl-glass {
          background: linear-gradient(180deg, rgba(26,32,44,.80), rgba(13,17,26,.86));
          backdrop-filter: blur(18px) saturate(1.5); -webkit-backdrop-filter: blur(18px) saturate(1.5);
          border: 1px solid rgba(255,255,255,.09);
          box-shadow: inset 0 1px 0 rgba(255,255,255,.07), 0 12px 32px -8px rgba(0,0,0,.55), 0 2px 8px rgba(0,0,0,.28) !important;
        }
        .dl-paper {
          color: #0f172a;
          background: rgba(248,250,252,.97);
          backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
          border: 1px solid rgba(15,23,42,.08);
          box-shadow: 0 14px 36px -10px rgba(0,0,0,.5), 0 2px 6px rgba(0,0,0,.18);
        }
        .dl-leopard { background: linear-gradient(135deg, #f59e0b, #ea580c) }
        .dl-btn { box-shadow: inset 0 1px 0 rgba(255,255,255,.4), 0 6px 16px -6px rgba(245,158,11,.6), 0 1px 2px rgba(0,0,0,.25); transition: transform .12s, box-shadow .12s, filter .12s }
        .dl-btn:hover { filter: brightness(1.06) }
        .dl-btn:active { transform: scale(.97) }
        .dl-ink { text-shadow: 0 1px 2px rgba(0,0,0,.35) }
        .dl-modal { border: 1px solid rgba(15,23,42,.08) !important; border-radius: 24px !important; box-shadow: 0 32px 80px -12px rgba(0,0,0,.65), 0 4px 14px rgba(0,0,0,.25) !important; background: #f8fafc !important }
        .dark .dl-modal { background: #131a26 !important; border-color: rgba(255,255,255,.08) !important }
        .dl-modal.dl-modal-paper, .dark .dl-modal.dl-modal-paper { background: #f8fafc !important }
        /* the bottom bar's selected tool: a lit pill with a marker under it */
        .dl-tool { position: relative; transition: background-color .15s, color .15s, transform .12s }
        .dl-tool[aria-pressed="true"] { background: var(--dl-accent); color: #0f172a; box-shadow: inset 0 1px 0 rgba(255,255,255,.45), 0 8px 20px -8px rgba(251,191,36,.75) }
        .dl-tool[aria-pressed="true"]::after { content: ""; position: absolute; left: 50%; bottom: -5px; width: 14px; height: 3px; margin-left: -7px; border-radius: 3px; background: var(--dl-accent) }
        @media (hover: hover) { .dl-tool[aria-pressed="false"]:hover { background: rgba(255,255,255,.1); color: #fff } }
        .dl-tool:active { transform: scale(.94) }
        .dl-sep { width: 1px; align-self: stretch; margin: 10px 3px; background: rgba(255,255,255,.1); flex: none }
        @media (prefers-reduced-motion: reduce) { .dl-root *, .dl-root *::before, .dl-root *::after { transition-duration: .01ms !important; animation-duration: .01ms !important } }
        .dl-scroll::-webkit-scrollbar { display: none }
        .dl-scroll { scrollbar-width: none; touch-action: pan-x pan-y; overscroll-behavior: contain }
        .dl-noscroll::-webkit-scrollbar { display: none }
        .dl-noscroll { scrollbar-width: none; touch-action: pan-x; overscroll-behavior-x: contain; -webkit-overflow-scrolling: touch }
      `}</style>
    </div>
  );
}
