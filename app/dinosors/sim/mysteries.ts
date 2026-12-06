/* ------------------------------------------------------------------ */
/*  World mysteries: three trails of clues across the land.            */
/*                                                                     */
/*  The Humming Stones: one of the crystals the tribe has found hums.  */
/*    Someone sits and listens to it (the researchers best) → its hum   */
/*    answers something deep in the rocks: the humming chamber (civ.ts)*/
/*    → someone takes the song to the chamber → a Resonance discovery  */
/*    (crystal + quartz tuned on the Resonance path; research for all) */
/*    and the Singing Crystal for the Trophy Hall.                     */
/*  The Giant Bones: the first fossil set's puzzling bone (museum.ts)   */
/*    → with three sets laid out the researchers draw a map → a hidden  */
/*    bone bed in the dry lands (dig it: pick people, tap it) → the    */
/*    giant skeleton goes up in the Trophy Hall.                       */
/*  The Sky Eye: the master sky watchers' first eclipse (skyLore.ts) → */
/*    the dark sun looked like a burning eye: the great Eye tower in   */
/*    the lava lands (or the fire mountain, in a land without one) →   */
/*    someone keeps watch there by night, or sees the volcano wake →   */
/*    the deeper mystery: a stone in the sky, coming closer (the Sky   */
/*    Stone, skyStone.ts).                                             */
/*                                                                     */
/*  Every step is a place on the map (a "?") and a line in the Trophy  */
/*  Hall's Mysteries page. No dice (places come from hashes of the     */
/*  seed). Saved inside the optional `discovery` block.                */
/* ------------------------------------------------------------------ */
import { headline } from "./headlines";
import { lavaEyes } from "./lavaEye";
import { kingdomSeat } from "./kingdomSeat";
import { hash2 } from "./rng";
import { isWalkTile, isWaterTile, LM } from "./terrain";
import { MAP_H, MAP_W, TILE, type Human, type ResNode } from "./types";
import type { SkyEventKind } from "./skyLore";
import type { World } from "./world";

export type MysteryId = "humming" | "giantBones" | "skyEye";

export interface MysteryDef {
  id: MysteryId;
  name: string;
  icon: string;
  /** the steps, in order (stage n = the first n done) */
  steps: string[];
  /** what to do at each stage (before step n+1 is done) */
  hints: string[];
}

export const MYSTERIES: MysteryDef[] = [
  {
    id: "humming", name: "The Humming Stones", icon: "🎵",
    steps: ["A strange crystal", "Listening to it", "The humming chamber", "A Resonance discovery"],
    hints: [
      "Find a crystal deposit (they glint in the mountains and caves once someone walks past).",
      "Send someone to sit by the humming crystal and listen (a researcher learns fastest).",
      "Take its song to the humming chamber: send someone there.",
      "",
    ],
  },
  {
    id: "giantBones", name: "The Giant Bones", icon: "🦴",
    steps: ["A bone too big", "A map of the bones", "The hidden bone bed", "The giant skeleton"],
    hints: [
      "Finish a fossil set in the Trophy Hall.",
      "Finish three fossil sets: laid side by side, they'll show where the big bones lie.",
      "Dig the hidden bone bed: pick people and tap it (marked on the map).",
      "",
    ],
  },
  {
    id: "skyEye", name: "The Sky Eye", icon: "👁️",
    steps: ["Master sky watchers", "The dark sun", "The burning eye", "A stone in the sky"],
    hints: [
      "Let the sky watchers learn until they read the deepest signs (a Grand Observatory helps).",
      "Wait for the eclipse they foretell.",
      "Go where the dark sun pointed (marked on the map) and keep watch there by night, or see that volcano wake.",
      "",
    ],
  },
];
export const MYSTERY_BY_ID = Object.fromEntries(MYSTERIES.map((m) => [m.id, m])) as Record<MysteryId, MysteryDef>;

export const MYSTERY = {
  /** seconds of listening it takes (a researcher counts double) */
  listen: 30,
  /** how close to listen, to reach the chamber, to keep watch at the Eye (px) */
  near: 120,
  chamber: 120,
  watch: 520,
  /** fossil sets it takes to draw the map */
  mapSets: 3,
  /** digs in the hidden bone bed */
  digs: 5,
  /** research points for the Humming Stones */
  rp: 60,
} as const;

export interface MysteryState {
  stage: number;
  /** where the trail leads now (px) */
  x?: number;
  y?: number;
  /** listening done (s) */
  t?: number;
  /** the hidden bone bed's digs done (its deposit is the fossil at x, y: deposits are saved by place, not id) */
  digs?: number;
  day?: number;
}
export type MysteriesSave = Partial<Record<MysteryId, MysteryState>>;

const ours = (h: Human) => !h.stranger && !h.captive && !h.under && !h.child && !h.hung && !h.yetiHeld && !h.yetiThrall;

export class Mysteries {
  state: Record<MysteryId, MysteryState> = { humming: { stage: 0 }, giantBones: { stage: 0 }, skyEye: { stage: 0 } };
  private t = 0;

  stage(id: MysteryId) {
    return this.state[id].stage;
  }
  solved(id: MysteryId) {
    return this.state[id].stage >= MYSTERY_BY_ID[id].steps.length;
  }

  update(w: World, dt: number) {
    this.t -= dt;
    if (this.t > 0) return;
    const step = 1 - this.t;
    this.t = 1;
    this.humming(w, step);
    this.giantBones(w);
    this.skyEye(w);
  }

  /* ------------------------------ the Humming Stones ------------------------------ */

  private humming(w: World, dt: number) {
    const s = this.state.humming;
    if (s.stage === 0) {
      // the crystal nearest home hums
      let best: ResNode | null = null;
      let bd = Infinity;
      for (const n of w.colony.nodes) {
        if (n.kind !== "crystal" || !n.found) continue;
        const d = Math.hypot(n.x - w.camp.x, n.y - w.camp.y);
        if (d < bd) {
          bd = d;
          best = n;
        }
      }
      if (!best) return;
      this.advance(w, "humming", { x: best.x, y: best.y, t: 0 }, "🎵", "One of the crystals the tribe found HUMS, all by itself, a low note you feel in your teeth. Someone should sit by it and listen (marked on the map).");
      return;
    }
    if (s.stage === 1) {
      for (const h of w.humans) {
        if (!ours(h) || Math.abs(h.x - s.x!) > MYSTERY.near || Math.abs(h.y - s.y!) > MYSTERY.near) continue;
        s.t = (s.t ?? 0) + dt * (w.tribe.roleOf(h) === "researcher" ? 2 : 1);
      }
      if ((s.t ?? 0) < MYSTERY.listen) return;
      const c = w.civ;
      this.advance(w, "humming", c.chamberX ? { x: c.chamberX, y: c.chamberY } : { x: undefined, y: undefined }, "🎵",
        c.chamberX ? "The crystal's hum ANSWERS something deep in the rocks: the humming chamber! Someone should take its song there." : "The crystal's hum answers something deep under the ground… but nobody knows where yet. (The humming chamber surfaces once the tribe is settled.)");
      return;
    }
    if (s.stage === 2) {
      const c = w.civ;
      if (!c.chamberX) return;
      if (s.x === undefined) {
        s.x = c.chamberX;
        s.y = c.chamberY;
        w.toast("🎵", "The hum has found its answer: the humming chamber has surfaced! Take the crystal's song there.", s.x, s.y);
      }
      const by = w.humans.find((h) => ours(h) && Math.hypot(h.x - c.chamberX, h.y - c.chamberY) < MYSTERY.chamber);
      if (!by) return;
      // the reward: the Resonance path learns two true notes; anyone's researchers get a head start
      const tuned: string[] = [];
      if (c.resonance) for (const r of ["crystal", "quartz"] as const) if (!c.tuned.has(r)) {
        c.tuned.add(r);
        tuned.push(r);
      }
      c.addRp(w, MYSTERY.rp);
      w.discovery.museum.add(w, "wonder:singingCrystal", "wonder", "The Singing Crystal", "🎵");
      this.advance(w, "humming", { done: true }, "💠", `${by.name} sang the crystal's note in the chamber, and the whole chamber SANG BACK. ${tuned.length ? `The Resonance researchers have found the true notes of ${tuned.join(" and ")}!` : "The researchers have a head start on their next idea."} The Singing Crystal goes to the Trophy Hall.`, by.x, by.y);
      w.discover("mysteryHumming", by.x, by.y);
      w.purpose.morale.bump("A mystery solved", "❓", 6, 480);
    }
  }

  /* ------------------------------ the Giant Bones ------------------------------ */

  private giantBones(w: World) {
    const s = this.state.giantBones;
    const sets = w.discovery.museum.sets.size;
    if (s.stage === 0) {
      if (sets < 1) return;
      // (the museum already told of the puzzling bone and marked the old bone bed)
      s.stage = 1;
      s.day = w.day;
      return;
    }
    if (s.stage === 1) {
      if (sets < MYSTERY.mapSets) return;
      const spot = this.bedSpot(w);
      if (!spot) return;
      this.placeBed(w, spot.x, spot.y, MYSTERY.digs);
      w.discovery.museum.teasers = w.discovery.museum.teasers.filter((t) => t.id !== "giantBones");
      this.advance(w, "giantBones", { x: spot.x, y: spot.y, digs: 0 }, "🗺️", `Three fossil sets side by side make a MAP: the giant bones lie in a hidden bone bed (marked on the map). Pick people and tap it to dig.`);
      return;
    }
    if (s.stage === 2) {
      if (this.bed(w)) return;
      if ((s.digs ?? 0) < MYSTERY.digs) {
        // the deposit went missing (a slide, something built over it): the bones are still down there
        this.placeBed(w, s.x!, s.y!, MYSTERY.digs - (s.digs ?? 0));
        return;
      }
      w.discovery.museum.add(w, "wonder:giantSkeleton", "wonder", "The giant skeleton", "🦕");
      w.purpose.festival.request(w, "The giant skeleton dug up", "🦕");
      w.purpose.morale.bump("A mystery solved", "❓", 8, 600);
      w.discover("mysteryBones", s.x, s.y);
      this.advance(w, "giantBones", { done: true }, "🦕", `The last giant bone is out! Pieced together, it's a skeleton bigger than any animal alive: it goes up in the ${w.discovery.greatWorks.has(w, "wonderHall") ? "Hall of Wonders" : "Trophy Hall"}.`, s.x, s.y);
    }
  }

  /** A dig in the hidden bone bed (colony.ts mine, before the usual fossil roll). True = it was the giant bed. */
  giantDig(w: World, n: ResNode): boolean {
    const s = this.state.giantBones;
    if (s.stage !== 2 || n !== this.bed(w)) return false;
    s.digs = (s.digs ?? 0) + 1;
    w.toast("🦴", s.digs >= MYSTERY.digs ? "The last GIANT bone is out of the ground!" : `A GIANT bone! (${s.digs} of ${MYSTERY.digs})`, n.x, n.y);
    return true;
  }

  /** The hidden bone bed's deposit, while there is one. */
  bed(w: World): ResNode | null {
    const s = this.state.giantBones;
    if (s.stage !== 2 || s.x === undefined) return null;
    return w.colony.nodes.find((n) => n.kind === "fossil" && Math.abs(n.x - s.x!) < 2 && Math.abs(n.y - s.y!) < 2) ?? null;
  }

  private placeBed(w: World, x: number, y: number, amount: number) {
    const n: ResNode = { id: w.nextId(), kind: "fossil", x, y, amount, max: MYSTERY.digs, found: true, variant: 2 };
    w.colony.nodes.push(n);
    return n;
  }

  /** The hidden bone bed: open ground near the old bone bed in the dry lands (hashed from the seed). */
  private bedSpot(w: World) {
    const cx = LM.fossil.x;
    const cy = LM.fossil.y;
    for (let ring = 2; ring < 30; ring++) {
      for (let k = 0; k < 12; k++) {
        const a = hash2(ring, k, w.seed + 0xb0e5) * Math.PI * 2;
        const tx = Math.round(cx + Math.cos(a) * ring);
        const ty = Math.round(cy + Math.sin(a) * ring * 0.7);
        if (tx < 3 || ty < 3 || tx >= MAP_W - 3 || ty >= MAP_H - 3) continue;
        const x = (tx + 0.5) * TILE;
        const y = (ty + 0.5) * TILE;
        const t = w.terrain.tileAt(x, y);
        if (!isWalkTile(t) || isWaterTile(t) || !w.nav.passable("human", x, y)) continue;
        if (w.colony.nodes.some((o) => Math.abs(o.x - x) < 60 && Math.abs(o.y - y) < 60)) continue;
        return { x, y };
      }
    }
    return null;
  }

  /* ------------------------------ the Sky Eye ------------------------------ */

  /** A sky event happened (skyLore.ts): the first eclipse starts the trail. */
  skyEvent(w: World, kind: SkyEventKind) {
    const s = this.state.skyEye;
    if (kind !== "eclipse" || s.stage > 1) return;
    if (s.stage === 0) s.stage = 1;
    const at = this.eyeSpot(w);
    this.advance(w, "skyEye", { x: at.x, y: at.y }, "👁️", `In the dark, the sun was a burning EYE… and the watchers say it was looking at ${at.name}. Go there and keep watch by night (marked on the map).`);
  }

  private skyEye(w: World) {
    const s = this.state.skyEye;
    if (s.stage === 0) {
      if (w.discovery.skyLore.ready(w)) s.stage = 1;
      return;
    }
    if (s.stage !== 2 || s.x === undefined) return;
    const night = w.daylight < 0.3;
    const watcher = night ? w.humans.find((h) => ours(h) && Math.abs(h.x - s.x!) < MYSTERY.watch && Math.abs(h.y - s.y!) < MYSTERY.watch) : null;
    const rider = night ? w.dragons.owned.find((d) => Math.abs(d.x - s.x!) < MYSTERY.watch * 1.5 && Math.abs(d.y - s.y!) < MYSTERY.watch * 1.5) : null;
    const woke = w.volcanoes.some((v) => !v.extinct && v.phase === "erupt" && Math.hypot(v.x - s.x!, v.y - s.y!) < 2500) || lavaEyes(w).some((e) => e.erupting);
    if (!watcher && !rider && !woke) return;
    w.discover("mysterySkyEye", s.x, s.y);
    w.purpose.morale.bump("A mystery solved", "❓", 6, 480);
    this.advance(w, "skyEye", { done: true }, "☄️", `${watcher ? `${watcher.name} kept watch by the burning eye all night, and` : woke ? "The fire lit the night sky, and against it" : "From up on a dragon,"} the watchers saw it: a STONE IN THE SKY, among the stars, a little bigger every night. (See the Trophy Hall's Sky page.)`, s.x, s.y);
    w.discovery.skyStone.reveal(w);
  }

  /** Where the dark sun pointed: the great Eye tower in the lava lands, else the fire mountain. */
  private eyeSpot(w: World) {
    const eye = lavaEyes(w).find((e) => e.built >= 1) ?? lavaEyes(w)[0];
    if (eye) {
      const p = kingdomSeat(w, eye.vi);
      return { x: p.x, y: p.y + 300, name: "the great Eye on the volcano" };
    }
    const v = w.fireMountain;
    return { x: v.x, y: v.y + 260, name: "the fire mountain" };
  }

  /* ------------------------------ shared ------------------------------ */

  /** The next step of a trail: news, and where it leads now. */
  private advance(w: World, id: MysteryId, to: Partial<MysteryState> & { done?: boolean }, icon: string, text: string, x?: number, y?: number) {
    const s = this.state[id];
    // (the last news finishes the trail: its last step + reward come together)
    s.stage = to.done ? MYSTERY_BY_ID[id].steps.length : s.stage + 1;
    const hx = x ?? s.x;
    const hy = y ?? s.y;
    s.day = w.day;
    s.x = "x" in to ? to.x : undefined;
    s.y = "y" in to ? to.y : undefined;
    if ("t" in to) s.t = to.t;
    if ("digs" in to) s.digs = to.digs;
    headline(w, icon, `${MYSTERY_BY_ID[id].name}: ${text}`, x ?? s.x ?? hx, y ?? s.y ?? hy, undefined, `mystery-${id}-${s.stage}`);
    if (this.solved(id)) w.discover("mystery", x ?? hx, y ?? hy);
  }

  /** The "?"s on the map: where each unsolved trail leads now. */
  marks() {
    const out: { id: MysteryId; icon: string; label: string; x: number; y: number }[] = [];
    for (const m of MYSTERIES) {
      const s = this.state[m.id];
      if (this.solved(m.id) || s.x === undefined || s.y === undefined) continue;
      out.push({ id: m.id, icon: "❓", label: `${m.name}: ${m.steps[s.stage] ?? ""}`, x: s.x, y: s.y });
    }
    return out;
  }

  serialize(): MysteriesSave {
    return { ...this.state };
  }
  load(s: MysteriesSave | undefined) {
    this.state = { humming: { stage: 0 }, giantBones: { stage: 0 }, skyEye: { stage: 0 } };
    if (!s) return;
    for (const m of MYSTERIES) {
      const v = s[m.id];
      if (v && Number.isFinite(v.stage)) this.state[m.id] = { ...v, stage: Math.max(0, Math.min(m.steps.length, v.stage)) };
    }
  }
}
