/* ------------------------------------------------------------------ */
/*  Sky lore: what the best sky watchers see that nobody else can.     */
/*                                                                     */
/*  Once the watchers know the sky through and through (sky.ts' top    */
/*  level; one below with a Grand Observatory), every few days they    */
/*  foretell something in the heavens a day ahead, and it comes:       */
/*    • an eclipse: the sun goes dark round noon (a dip in daylight)   */
/*    • an aurora: ribbons of green and violet light all night         */
/*    • a strange meteor pattern: three falling stars land in a line,  */
/*      leaving star-iron behind (and pointing somewhere…)             */
/*  A foretold sky lifts spirits ("they knew!"). The first one is      */
/*  always an eclipse: it starts the Sky Eye mystery (mysteries.ts).   */
/*                                                                     */
/*  Scheduled in game days + hours on its own dice. The eclipse only   */
/*  dims the day (never below the stargazing dark), the aurora is      */
/*  light only, the falling stars are small and land well away from    */
/*  anyone. Saved inside the optional `discovery` block.               */
/* ------------------------------------------------------------------ */
import { headline } from "./headlines";
import { makeRng } from "./rng";
import { WORLD_H, WORLD_W } from "./types";
import type { World } from "./world";

export type SkyEventKind = "eclipse" | "aurora" | "meteorLine";

export const SKY_EVENTS: Record<SkyEventKind, { name: string; icon: string; foretell: string; happen: string }> = {
  eclipse: { name: "An eclipse", icon: "🌑", foretell: "The sky watchers foretell an ECLIPSE tomorrow around noon: the sun will go dark for a while. Nobody need be afraid.", happen: "ECLIPSE! The moon slides across the sun and the day goes dim… just as the watchers said." },
  aurora: { name: "An aurora", icon: "🌌", foretell: "The sky watchers say the night sky will dance with coloured light tomorrow night.", happen: "An AURORA! Ribbons of green and violet light ripple across the night sky." },
  meteorLine: { name: "A line of falling stars", icon: "☄️", foretell: "The sky watchers have seen three bright stars moving together. They'll fall tomorrow evening, in a line.", happen: "Three falling stars came down in a perfect line! Star-iron lies where they landed." },
};

export const SKY_LORE = {
  /** the watchers' level (sky.ts) it takes; one less with a Grand Observatory */
  level: 5,
  /** game days between sky events */
  everyDays: 3,
  /** the eclipse: when (game hours), and how much of the daylight it takes at its darkest */
  eclipseFrom: 11.4,
  eclipseTo: 12.6,
  eclipseDepth: 0.6,
  /** the aurora: from this hour to that hour the next morning */
  auroraFrom: 21,
  auroraTo: 3,
  /** the falling stars land at this hour */
  meteorAt: 19,
  /** morale when a foretold sky comes true */
  morale: 4,
} as const;

export interface SkyEvent {
  kind: SkyEventKind;
  /** the game day it happens */
  day: number;
  told: boolean;
  done: boolean;
}
export interface SkyLoreSave {
  next: SkyEvent | null;
  made: number;
  seen: Partial<Record<SkyEventKind, number>>;
  /** where the last line of falling stars pointed (px) */
  line?: { x: number; y: number; dx: number; dy: number } | null;
}

export class SkyLore {
  next: SkyEvent | null = null;
  /** sky events planned so far (the dice for the next come from this) */
  made = 0;
  /** how many of each the tribe has seen */
  seen: Partial<Record<SkyEventKind, number>> = {};
  /** the last line of falling stars (where it lay, which way it pointed) */
  line: { x: number; y: number; dx: number; dy: number } | null = null;
  private t = 0;

  /** The watchers are good enough for sky lore. */
  ready(w: World) {
    return w.sky.level() >= SKY_LORE.level - (w.discovery.greatWorks.has(w, "observatory") ? 1 : 0);
  }

  /** 0..1: how dark the eclipse is right now (world.ts takes it off the daylight). */
  eclipse(w: World) {
    const e = this.next;
    if (!e || e.kind !== "eclipse" || e.day !== w.day || w.time < SKY_LORE.eclipseFrom || w.time > SKY_LORE.eclipseTo) return 0;
    const k = (w.time - SKY_LORE.eclipseFrom) / (SKY_LORE.eclipseTo - SKY_LORE.eclipseFrom);
    return Math.sin(k * Math.PI) * SKY_LORE.eclipseDepth;
  }
  /** 0..1: the aurora's strength right now (the renderer draws it). */
  aurora(w: World) {
    const e = this.next;
    if (!e || e.kind !== "aurora") return 0;
    const on = (w.day === e.day && w.time >= SKY_LORE.auroraFrom) || (w.day === e.day + 1 && w.time < SKY_LORE.auroraTo);
    if (!on) return 0;
    const h = w.time >= SKY_LORE.auroraFrom ? w.time - SKY_LORE.auroraFrom : w.time + 24 - SKY_LORE.auroraFrom;
    const len = 24 - SKY_LORE.auroraFrom + SKY_LORE.auroraTo;
    return Math.min(1, h / 1.5, (len - h) / 1.5);
  }

  update(w: World, dt: number) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 1;
    if (!this.ready(w)) return;
    const e = this.next;
    if (!e) return this.plan(w);
    // a day ahead: they say what's coming
    if (!e.told && w.day >= e.day - 1) {
      e.told = true;
      headline(w, "🔭", SKY_EVENTS[e.kind].foretell, undefined, undefined, undefined, `sky-${e.kind}-told`);
    }
    if (e.done) {
      // the eclipse lasts till it's passed, the aurora on into the next morning; then plan the next sky
      const over = e.kind === "aurora" ? w.day > e.day + 1 || (w.day === e.day + 1 && w.time >= SKY_LORE.auroraTo)
        : e.kind === "eclipse" ? w.day > e.day || w.time > SKY_LORE.eclipseTo
        : true;
      if (over) this.finish(w, e);
      return;
    }
    if (w.day > e.day + 1) return this.finish(w, e);
    if (w.day !== e.day) return;
    const due = e.kind === "eclipse" ? SKY_LORE.eclipseFrom : e.kind === "aurora" ? SKY_LORE.auroraFrom : SKY_LORE.meteorAt;
    if (w.time < due) return;
    this.happen(w, e);
  }

  /** The next sky event: the first one is always an eclipse (the Sky Eye mystery starts with it). */
  private plan(w: World) {
    const rng = makeRng((w.seed ^ 0x5c1e) + this.made * 7919);
    const kinds: SkyEventKind[] = ["eclipse", "aurora", "meteorLine"];
    const kind = this.made === 0 ? "eclipse" : kinds[Math.floor(rng() * kinds.length)];
    this.made++;
    this.next = { kind, day: w.day + (this.made === 1 ? 2 : SKY_LORE.everyDays), told: false, done: false };
  }

  private happen(w: World, e: SkyEvent) {
    e.done = true;
    this.seen[e.kind] = (this.seen[e.kind] ?? 0) + 1;
    const def = SKY_EVENTS[e.kind];
    if (e.kind === "meteorLine") this.fallLine(w);
    headline(w, def.icon, def.happen, this.line && e.kind === "meteorLine" ? this.line.x : undefined, this.line && e.kind === "meteorLine" ? this.line.y : undefined, undefined, `sky-${e.kind}`);
    w.purpose.morale.bump("The watchers foretold the sky", "🔭", SKY_LORE.morale, 300);
    w.sky.knowledge += 20;
    w.discover(e.kind === "eclipse" ? "eclipse" : e.kind === "aurora" ? "aurora" : "starLine");
    w.discovery.mysteries.skyEvent(w, e.kind);
  }

  private finish(w: World, e: SkyEvent) {
    if (!e.done) e.done = true;
    this.next = null;
    this.plan(w);
  }

  /** Three small falling stars in a line, well away from anyone; star-iron where each lands. */
  private fallLine(w: World) {
    const rng = makeRng((w.seed ^ 0x57a1) + this.made * 131);
    for (let tries = 0; tries < 20; tries++) {
      const a = rng() * Math.PI * 2;
      const r = 1500 + rng() * 2500;
      const x = w.camp.x + Math.cos(a) * r;
      const y = w.camp.y + Math.sin(a) * r * 0.6;
      const dx = Math.cos(a + Math.PI / 2);
      const dy = Math.sin(a + Math.PI / 2);
      const pts = [-1, 0, 1].map((k) => ({ x: x + dx * k * 260, y: y + dy * k * 260 }));
      if (pts.some((p) => p.x < 200 || p.y < 200 || p.x > WORLD_W - 200 || p.y > WORLD_H - 200)) continue;
      if (pts.some((p) => w.humans.some((h) => Math.abs(h.x - p.x) < 300 && Math.abs(h.y - p.y) < 300))) continue;
      for (const p of pts) {
        w.meteor(p.x, p.y, 0.3, true);
        w.colony.nodes.push({ id: w.nextId(), kind: "meteorite", x: p.x, y: p.y, amount: 3, max: 3, found: true, variant: 0 });
      }
      this.line = { x, y, dx, dy };
      w.discovery.museum.add(w, "wonder:starIron", "wonder", "Star-iron from the line of falling stars", "☄️");
      return;
    }
  }

  serialize(): SkyLoreSave {
    return { next: this.next ? { ...this.next } : null, made: this.made, seen: { ...this.seen }, line: this.line };
  }
  load(s: SkyLoreSave | undefined) {
    this.next = null;
    this.made = 0;
    this.seen = {};
    this.line = null;
    if (!s) return;
    if (s.next && s.next.kind in SKY_EVENTS && Number.isFinite(s.next.day)) this.next = { ...s.next };
    this.made = s.made ?? 0;
    this.seen = { ...(s.seen ?? {}) };
    this.line = s.line && Number.isFinite(s.line.x) ? s.line : null;
  }
}
