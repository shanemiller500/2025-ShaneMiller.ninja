/* ------------------------------------------------------------------ */
/*  The Smoke Monsters, born at the lava lands' hot spring.            */
/*                                                                     */
/*   • Tap that one spring (the hot spring out in the lava lands, the  */
/*     nearest the Lava Kingdom's seat): SIX Lava Monsters, charged    */
/*     full, put on dark hooded robes and come to it. They stand round */
/*     the pool and chant; then one of them walks down into the hot    */
/*     water… and is gone in a great hiss of steam that rises up as    */
/*     SWARM Smoke Monsters.                                          */
/*   • Smoke Monsters drift about the hot lands: the lava lands, round  */
/*     the volcanoes, along the lava rivers. In summer, the cold being */
/*     weaker, they sneak out further. Now and then a few of them go   */
/*     off to give people a fright (ours, the Snow People, the orcs,   */
/*     the monks): a swoop, a WOOOO, everyone runs; then home again.  */
/*   • Hard to kill: nothing can hit smoke. Only the cold gets them:   */
/*     too long somewhere cold and a Smoke Monster goes white, puffs   */
/*     up and floats off into the sky as a fluffy white cloud. (Steady */
/*     rain wears them down too, slowly.)                              */
/*                                                                     */
/*  Saved: how many are out (a world flag); they come back round the   */
/*  spring after a reload. The ritual itself isn't saved.             */
/* ------------------------------------------------------------------ */
import { emote, setState } from "./dinos";
import { kingdomMoved, kingdomSeat } from "./kingdomSeat";
import { hotSprings, rimSpot, type HotSpring } from "./hotSprings";
import { P } from "./particles";
import { season } from "./seasons";
import { isWaterTile } from "./terrain";
import { MAP_H, MAP_W, TILE, type Dino, type T } from "./types";
import type { World } from "./world";

/** How many Lava Monsters the ritual takes, and how many Smoke Monsters the one in the pool becomes. */
export const RITUAL_SIX = 6;
export const SWARM = 50;
/** The most out at once (each ritual adds SWARM more, up to this): plenty, without bogging the game down. */
export const MAX_OUT = 150;
/** The ritual's steps (s): longest the six take to gather, the chant, the walk down into the pool, then robes off. */
const GATHER_MAX = 70;
const CHANT_S = 7;
const ENTER_S = 4.5;
const AFTER_S = 14;
/** The lava lands start here (tiles): the hot country they live in. In summer they range this much further west. */
const LAVA_X = 294;
const SUMMER_REACH = 70;
/** How fast they drift about, and how fast on a scare (px/s). */
const ROAM_SPEED = 100;
const SCARE_SPEED = 200;
/** A scare: every so often (s), a few of them go and frighten the people nearest; how near counts as scared (px). */
const SCARE_GAP = 140;
const SCARE_R = 230;
const SCARE_HOLD = 7;
/** Cold: at a chill over COLD_AT they cool (and warm back up in the heat); cold 1 and it's a cloud. Clouds live this long (s). */
const COLD_AT = 0.3;
const COOL_RATE = 0.045;
const CLOUD_S = 120;

export type SmokeMode = "rise" | "roam" | "scare" | "home" | "cloud";
export interface Smoke {
  id: number;
  x: number;
  y: number;
  /** height off the ground (px) */
  z: number;
  vx: number;
  vy: number;
  /** 0..1 how cold it's got (1: it's a cloud) */
  cold: number;
  hp: number;
  mode: SmokeMode;
  tx: number;
  ty: number;
  /** time in this mode (s) */
  t: number;
  /** a cloud: how long it's been one (s) */
  cloud: number;
  seed: number;
  /** the people it's frightening (px), on a scare */
  prey?: { x: number; y: number };
  /** "WOOOO!" on a scare (s left) */
  boo: number;
}

interface Ritual {
  spring: number;
  /** the six (dino ids), and the one who goes into the pool */
  six: number[];
  chosen: number;
  phase: "gather" | "chant" | "enter" | "after";
  t: number;
}

interface State {
  list: Smoke[];
  ids: number;
  ritual: Ritual | null;
  /** robed till (s): the six keep their robes on a little after */
  robed: Map<number, number>;
  scareAt: number;
  saveAcc: number;
  saved: number;
  /** ones still to rise out of the pool (staggered) */
  toRise: number;
  riseAcc: number;
  coldAcc: number;
}
const states = new WeakMap<World, State>();
const FLAG = "smokeSwarm:";
const looked = new WeakMap<World, number>();

function stateOf(w: World): State {
  let s = states.get(w);
  if (s) return s;
  s = { list: [], ids: 1, ritual: null, robed: new Map(), scareAt: w.elapsed + SCARE_GAP * 0.6, saveAcc: 0, saved: 0, toRise: 0, riseAcc: 0, coldAcc: 0 };
  states.set(w, s);
  // back after a reload: as many as were out, drifting round the spring
  let n = 0;
  for (const f of Array.from(w.flags)) if (f.startsWith(FLAG)) n = Math.max(0, Math.min(MAX_OUT, Number(f.slice(FLAG.length)) || 0));
  const sp = lavaSpring(w);
  const home = sp ?? (kingdomMoved(w, 1) ? kingdomSeat(w, 1) : null);
  if (home) for (let k = 0; k < n; k++) {
    const a = (k / Math.max(1, n)) * Math.PI * 2;
    s.list.push(newSmoke(s, home.x + Math.cos(a) * 260, home.y + Math.sin(a) * 160, "roam"));
  }
  s.saved = n;
  return s;
}

function newSmoke(s: State, x: number, y: number, mode: SmokeMode): Smoke {
  const id = s.ids++;
  return { id, x, y, z: mode === "rise" ? 4 : 60, vx: 0, vy: 0, cold: 0, hp: 1, mode, tx: x, ty: y, t: 0, cloud: 0, seed: (id * 7919) % 1000, boo: 0 };
}

/** The Smoke Monsters out right now (for the art + tests). */
export const smokeMonsters = (w: World): readonly Smoke[] => stateOf(w).list;

/** The one spring the ritual is held at: the hot spring out in the lava lands nearest the kingdom's seat (or null). */
export function lavaSpring(w: World): HotSpring | null {
  const seat = kingdomMoved(w, 1) ? kingdomSeat(w, 1) : w.volcanoes[1] ? { x: w.volcanoes[1].x, y: w.volcanoes[1].y } : null;
  let best: HotSpring | null = null;
  let bd = Infinity;
  for (const sp of hotSprings(w)) {
    if (sp.x / TILE < LAVA_X) continue;
    const d = seat ? Math.hypot(sp.x - seat.x, sp.y - seat.y) : sp.x;
    if (d < bd) {
      bd = d;
      best = sp;
    }
  }
  return best;
}

/* ------------------------------ the ritual ------------------------------ */

/** A tap at (x, y): on the lava lands' spring? (Its card then offers the ritual: engine.summonSmoke.) */
export function tapSmokeSpring(w: World, x: number, y: number): boolean {
  const sp = lavaSpring(w);
  return !!sp && Math.hypot(x - sp.x, (y - sp.y) * 1.3) <= sp.r + 46;
}

/** The Lava Monsters who'd come (the six nearest the spring: never the king). */
function ritualFolk(w: World, sp: HotSpring): Dino[] {
  return w.dinos
    .filter((d) => d.species === "lavaFolk" && d.health > 0.3 && !d.lavaKing && !d.under && d.state !== "faint" && d.state !== "carried" && d.state !== "knocked")
    .sort((a, b) => Math.hypot(a.x - sp.x, a.y - sp.y) - Math.hypot(b.x - sp.x, b.y - sp.y))
    .slice(0, RITUAL_SIX);
}

/** For the spring's card: how it stands, and why the ritual can't be held right now (null: it can). */
export function smokeSpringInfo(w: World): { out: number; clouds: number; ritual: string | null; lava: number; why: string | null } {
  const s = stateOf(w);
  const sp = lavaSpring(w);
  const out = s.list.filter((m) => m.mode !== "cloud").length + s.toRise;
  const clouds = s.list.filter((m) => m.mode === "cloud").length;
  const lava = sp ? ritualFolk(w, sp).length : 0;
  const PH: Record<Ritual["phase"], string> = { gather: "The six are walking to the spring", chant: "The six are chanting round the pool", enter: "One is walking down into the water…", after: "The Smoke Monsters are rising!" };
  const ritual = s.ritual ? PH[s.ritual.phase] : null;
  const why = !sp ? "No hot spring out in the lava lands." : ritual ? "The ritual is under way." : out >= MAX_OUT ? `${out} Smoke Monsters are already out: wait for the cold to thin them out.` : lava < RITUAL_SIX ? `It takes ${RITUAL_SIX} Lava Monsters (only ${lava} about).` : null;
  return { out, clouds, ritual, lava, why };
}

/** Six Lava Monsters robe up and come to the spring. Returns why not, or null when it's begun. */
export function startRitual(w: World, sp: HotSpring): string | null {
  const s = stateOf(w);
  if (s.ritual) {
    w.toast("🌫️", "The robed Lava Monsters are already at the spring: watch!", sp.x, sp.y);
    return "busy";
  }
  const out = s.list.filter((m) => m.mode !== "cloud").length + s.toRise;
  if (out >= MAX_OUT) {
    w.toast("🌫️", `The spring is quiet: ${out} Smoke Monsters are already out. When the cold has thinned them out, try again.`, sp.x, sp.y);
    return "full";
  }
  const folk = ritualFolk(w, sp);
  if (folk.length < RITUAL_SIX) {
    w.toast("🌋", `It takes ${RITUAL_SIX} Lava Monsters to wake the spring (there ${folk.length === 1 ? "is" : "are"} only ${folk.length} about).`, sp.x, sp.y);
    return "few";
  }
  const six = folk.map((d) => d.id);
  // (the one nearest the pool goes in)
  s.ritual = { spring: sp.i, six, chosen: six[0], phase: "gather", t: 0 };
  for (const d of folk) {
    s.robed.set(d.id, Infinity);
    // full powered up for it
    d.lavaCharge = 1;
    d.lavaHeat = 1;
    d.targetId = 0;
    emote(d, "🔥", 1.5);
  }
  w.sfx("rumble", sp.x, sp.y, 0.8, 0.6);
  w.toast("🌫️", "Six Lava Monsters, charged full of fire, put on dark robes and walk to the hot spring… something is about to happen.", sp.x, sp.y);
  return null;
}

/** For the art: a Lava Monster in its dark ritual robe. */
export const inRobe = (w: World, d: Dino) => (stateOf(w).robed.get(d.id) ?? -1) > w.elapsed;
/** For the art: how far down into the pool the chosen one has gone (0..1). */
export function ritualSink(w: World, d: Dino): number {
  const r = stateOf(w).ritual;
  if (!r || r.chosen !== d.id || r.phase !== "enter") return 0;
  return Math.min(1, r.t / ENTER_S);
}

/**
 * A Lava Monster's part (from lavaThink, early on): one of the six goes to its place round the pool and stands
 * there chanting; the chosen one walks down into it. True = it's busy with the ritual.
 */
export function ritualThink(w: World, d: Dino): boolean {
  const s = states.get(w);
  const r = s?.ritual;
  if (!r || !r.six.includes(d.id) || r.phase === "after") return false;
  const sp = hotSprings(w).find((o) => o.i === r.spring);
  if (!sp) return false;
  d.targetId = 0;
  if (r.phase === "enter" && d.id === r.chosen) {
    if (d.state !== "idle") setState(d, "idle", d.x, d.y);
    return true;
  }
  const spot = rimSpot(sp, r.six.indexOf(d.id) * 3 + 1, 46);
  if (Math.hypot(d.x - spot.x, d.y - spot.y) > 18) {
    if (d.state !== "wander" || Math.hypot(d.tx - spot.x, d.ty - spot.y) > 10) setState(d, "wander", spot.x, spot.y);
  } else {
    if (d.state !== "idle") setState(d, "idle", d.x, d.y);
    d.dir = sp.x > d.x ? 1 : -1;
  }
  if (r.phase === "chant") {
    d.lavaJoy = Math.max(d.lavaJoy ?? 0, 0.6);
    if (!d.speech && (Math.floor(w.elapsed) + d.id) % 3 === 0) d.speech = { text: ["SMOKE… RISE…", "FIRE… AND… WATER…", "HSSSSS…", "BECOME… SMOKE…"][(d.id + Math.floor(w.elapsed / 3)) % 4], t: 2 };
  }
  return true;
}

function ritualTick(w: World, s: State, dt: number) {
  const r = s.ritual;
  if (!r) return;
  const sp = hotSprings(w).find((o) => o.i === r.spring);
  const six = r.six.map((id) => w.dinoById(id) ?? w.dinos.find((o) => o.id === id)).filter((d): d is Dino => !!d && d.health > 0);
  const chosen = six.find((d) => d.id === r.chosen);
  if (!sp || (!chosen && r.phase !== "after")) {
    endRitual(w, s);
    return;
  }
  r.t += dt;
  if (r.phase === "gather") {
    const there = six.filter((d) => Math.hypot(d.x - sp.x, d.y - sp.y) < sp.r + 90);
    if (there.length === six.length || (r.t > GATHER_MAX && chosen && there.includes(chosen))) {
      r.phase = "chant";
      r.t = 0;
      w.sfx("rumble", sp.x, sp.y, 0.9, 0.5);
    } else if (r.t > GATHER_MAX * 1.6) endRitual(w, s);
    return;
  }
  if (r.phase === "chant") {
    // the steam thickens, the pool glows
    if (Math.random() < dt * (4 + r.t * 2)) w.particles.spawn(P.Steam, sp.x + (Math.random() - 0.5) * sp.r * 1.4, sp.y + (Math.random() - 0.5) * sp.r * 0.6, { vz: 50 + r.t * 10, size: 16 + r.t * 3, max: 2.4, color: "rgba(230,230,235,0.6)" });
    if (r.t > CHANT_S) {
      r.phase = "enter";
      r.t = 0;
      if (chosen) chosen.speech = { text: "I… GO…", t: 2.5 };
    }
    return;
  }
  if (r.phase === "enter" && chosen) {
    // it walks down into the middle of the pool
    const k = Math.min(1, dt * 0.9);
    chosen.x += (sp.x - chosen.x) * k;
    chosen.y += (sp.y - chosen.y) * k;
    chosen.vx = chosen.vy = 0;
    // (the hot water would cool any other Lava Monster to stone: not this one, it's going to steam)
    chosen.lavaHeat = 1;
    chosen.health = Math.max(chosen.health, 0.6);
    if (Math.random() < dt * 10) w.particles.spawn(P.Steam, chosen.x + (Math.random() - 0.5) * 30, chosen.y, { vz: 90, size: 22, max: 2, color: "rgba(240,240,240,0.7)" });
    if (Math.floor(r.t * 2) !== Math.floor((r.t - dt) * 2)) w.sfx("hiss", sp.x, sp.y, 0.7);
    if (r.t > ENTER_S) {
      // HSSSSSS: gone, in a great cloud of steam that rises as Smoke Monsters
      w.particles.burst(P.Steam, sp.x, sp.y, 40, 140, { vz: 160, size: 40, max: 3.5, color: "rgba(245,245,245,0.8)" });
      w.particles.burst(P.Smoke, sp.x, sp.y, 30, 120, { z: 30, vz: 120, size: 34, max: 3.5, color: "rgba(48,40,40,0.75)" });
      w.particles.burst(P.Ember, sp.x, sp.y, 40, 160, { vz: 260, g: 300, size: 4, max: 1.6, color: "#ff9a3a" });
      w.sfx("hiss", sp.x, sp.y, 1.4, 0.6);
      w.sfx("boom", sp.x, sp.y, 0.7, 0.8);
      w.shake(8, 0.8);
      w.removeDino(chosen);
      const out = s.list.filter((m) => m.mode !== "cloud").length;
      s.toRise = Math.max(0, Math.min(SWARM, MAX_OUT - out));
      s.riseAcc = 0;
      r.phase = "after";
      r.t = 0;
      for (const id of r.six) if (id !== r.chosen) s.robed.set(id, w.elapsed + AFTER_S);
      for (const d of six) if (d !== chosen) {
        d.lavaJoy = 3;
        emote(d, "😈", 2);
      }
      if (!w.flags.has("smokeBorn")) {
        w.flags.add("smokeBorn");
        w.toast("🌫️", `HSSSSS! The robed Lava Monster stepped into the hot spring and burst into steam: ${s.toRise} SMOKE MONSTERS rise out of it! They'll haunt the hot lands (further in summer), and now and then go and scare people. Nothing can hit smoke… but the cold turns them into harmless white clouds.`, sp.x, sp.y);
      }
    }
    return;
  }
  if (r.phase === "after" && r.t > AFTER_S) endRitual(w, s);
}

function endRitual(w: World, s: State) {
  const r = s.ritual;
  if (r) for (const id of r.six) if ((s.robed.get(id) ?? 0) === Infinity) s.robed.set(id, w.elapsed);
  s.ritual = null;
}

/* ------------------------------ the Smoke Monsters ------------------------------ */

/** The west edge of where they roam (px): further out in summer. */
const westEdge = (w: World) => (LAVA_X - (season(w).id === "summer" ? SUMMER_REACH : season(w).id === "winter" ? -8 : 10)) * TILE;

function roamPoint(w: World, m: Smoke): { x: number; y: number } {
  const x0 = westEdge(w);
  for (let k = 0; k < 12; k++) {
    const x = x0 + Math.random() * (MAP_W * TILE - x0 - 6 * TILE);
    const y = (4 + Math.random() * (MAP_H - 10)) * TILE;
    const t = w.terrain.tiles[Math.floor(y / TILE) * MAP_W + Math.floor(x / TILE)] as T;
    if (!isWaterTile(t)) return { x, y };
  }
  return { x: m.x + (Math.random() - 0.5) * 400, y: m.y + (Math.random() - 0.5) * 300 };
}

/** The people nearest a point to go and frighten: ours, the Snow People, the orcs, the monks. */
function peopleToScare(w: World, from: { x: number; y: number }): { x: number; y: number } | null {
  const cands: { x: number; y: number }[] = [];
  for (const h of w.humans) if (!h.under && !h.aloft) cands.push(h);
  for (const b of w.rivals.brutes) if (b.hp > 0 && !b.captive && !b.onDragon) cands.push(b);
  for (const m of w.monks.list) cands.push(m);
  // (and the Yetis: big as they are, smoke with teeth frightens them too)
  for (const d of w.dinos) if (d.species === "yeti" && d.health > 0 && !d.under) cands.push(d);
  if (!cands.length) return null;
  // (somebody a fair way off, picked at random among the nearer half: not always the same ones)
  cands.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
  const pick = cands[Math.floor(Math.random() * Math.max(1, Math.ceil(cands.length / 2)))];
  return { x: pick.x, y: pick.y };
}

/** Everyone within reach of (x, y) runs from it, screaming. (The Yetis too.) */
function frighten(w: World, x: number, y: number) {
  for (const d of w.dinos) {
    if (d.species !== "yeti" || d.health <= 0 || d.under || Math.hypot(d.x - x, d.y - y) > SCARE_R) continue;
    if (d.state === "flee" && d.stateT < 2) continue;
    const a = Math.atan2(d.y - y, d.x - x);
    d.fear = 1;
    setState(d, "flee", d.x + Math.cos(a) * 320, d.y + Math.sin(a) * 220);
    emote(d, "😱", 1.6);
  }
  for (const h of w.humans) {
    if (h.under || h.aloft || Math.hypot(h.x - x, h.y - y) > SCARE_R) continue;
    const a = Math.atan2(h.y - y, h.x - x);
    h.state = "flee";
    h.tx = h.x + Math.cos(a) * 260;
    h.ty = h.y + Math.sin(a) * 180;
    h.stateT = 0;
    h.think = 2.5;
    if (!h.bubble || h.bubble.t < 0.5) h.bubble = { text: ["AAAH! SMOKE GHOSTS!", "RUN!!", "Eek! It's got eyes!", "Not the smoke monsters!"][h.id % 4], t: 2 };
  }
  for (const b of w.rivals.brutes) {
    if (b.hp <= 0 || b.captive || Math.hypot(b.x - x, b.y - y) > SCARE_R) continue;
    const a = Math.atan2(b.y - y, b.x - x);
    b.state = "flee";
    b.tx = b.x + Math.cos(a) * 240;
    b.ty = b.y + Math.sin(a) * 170;
    b.stateT = 0;
    b.think = 2.5;
    if (!b.bubble || b.bubble.t < 0.5) b.bubble = { text: b.orc ? "SMOKE! RUN!" : "Spirits of smoke!", t: 1.8 };
  }
}

/** Every frame (from lavaBallsTick): the ritual, and the Smoke Monsters drifting, scaring, cooling into clouds. */
export function smokeTick(w: World, dt: number) {
  const s = states.get(w);
  if (!s) {
    // (nothing out, nothing saved: nothing to do till the spring's tapped; the save's looked at now and then)
    if (w.elapsed - (looked.get(w) ?? -99) < 2) return;
    looked.set(w, w.elapsed);
    if (!Array.from(w.flags).some((f) => f.startsWith(FLAG))) return;
  }
  const st = s ?? stateOf(w);
  ritualTick(w, st, dt);
  // rising out of the spring, a few a second
  if (st.toRise > 0) {
    st.riseAcc += dt * 12;
    const sp = lavaSpring(w);
    while (st.riseAcc >= 1 && st.toRise > 0 && sp) {
      st.riseAcc--;
      st.toRise--;
      const m = newSmoke(st, sp.x + (Math.random() - 0.5) * sp.r, sp.y + (Math.random() - 0.5) * sp.r * 0.5, "rise");
      m.vx = (Math.random() - 0.5) * 60;
      m.vy = (Math.random() - 0.5) * 40;
      st.list.push(m);
    }
    if (!sp) st.toRise = 0;
  }
  // now and then: a few go off and scare someone
  const live = st.list.filter((m) => m.mode === "roam");
  if (w.elapsed > st.scareAt && live.length) {
    st.scareAt = w.elapsed + SCARE_GAP * (0.7 + Math.random() * 0.6);
    const lead = live[Math.floor(Math.random() * live.length)];
    const target = peopleToScare(w, lead);
    if (target) {
      const n = Math.min(live.length, 3 + Math.floor(Math.random() * 3));
      const gang = live.sort((a, b) => Math.hypot(a.x - lead.x, a.y - lead.y) - Math.hypot(b.x - lead.x, b.y - lead.y)).slice(0, n);
      gang.forEach((m, k) => {
        m.mode = "scare";
        m.t = 0;
        m.prey = target;
        m.tx = target.x + Math.cos(k * 2.1) * 60;
        m.ty = target.y + Math.sin(k * 2.1) * 40;
      });
    }
  }
  // the cold: worked out a few times a second
  st.coldAcc += dt;
  const coldNow = st.coldAcc >= 0.25;
  if (coldNow) st.coldAcc = 0;
  for (let i = st.list.length - 1; i >= 0; i--) {
    const m = st.list[i];
    m.t += dt;
    if (m.boo > 0) m.boo -= dt;
    if (m.mode === "cloud") {
      // a white fluffy cloud: up into the sky, drifting with the wind, slowly fading away
      m.cloud += dt;
      m.z += (300 - m.z) * Math.min(1, dt * 0.4);
      m.x += (14 + w.weather.wind * 40) * dt;
      m.y += Math.sin(m.cloud * 0.3 + m.seed) * 4 * dt;
      if (m.cloud > CLOUD_S) st.list.splice(i, 1);
      continue;
    }
    if (coldNow) {
      const chill = Math.max(0, w.snow.chill(w, m.x, m.y));
      const tile = w.terrain.tiles[Math.max(0, Math.min(MAP_H - 1, Math.floor(m.y / TILE))) * MAP_W + Math.max(0, Math.min(MAP_W - 1, Math.floor(m.x / TILE)))] as T;
      const overWater = isWaterTile(tile);
      // the lava lands are theirs: in there nothing wears them down, not snow, not rain, not water
      const home = m.x >= LAVA_X * TILE;
      if (home) {
        m.cold = Math.max(0, m.cold - 0.12 * 0.25);
        m.hp = Math.min(1, m.hp + 0.02 * 0.25);
      } else {
        // (cold builds where it's cold, and over water; it melts away again in the heat)
        if (chill > COLD_AT || overWater) m.cold += ((chill - COLD_AT) + (overWater ? 0.25 : 0)) * COOL_RATE * 4 * 0.25;
        else m.cold -= 0.04 * 0.25;
        m.cold = Math.max(0, m.cold);
        // steady rain wears them down, slowly (they're hard to kill)
        if (w.weather.rain > 0.3) m.hp -= w.weather.rain * 0.0025 * 0.25;
      }
      if (m.cold >= 1) {
        m.mode = "cloud";
        m.cloud = 0;
        m.vx = m.vy = 0;
        w.particles.burst(P.Steam, m.x, m.y, 8, 40, { z: m.z, vz: 30, size: 18, max: 1.6, color: "rgba(255,255,255,0.8)" });
        if (!w.flags.has("smokeCloud")) {
          w.flags.add("smokeCloud");
          w.toast("☁️", "Too cold for it out there: a Smoke Monster went pale, puffed up, and floated off into the sky as a fluffy white cloud.", m.x, m.y);
        }
        continue;
      }
      if (m.hp <= 0) {
        w.particles.burst(P.Steam, m.x, m.y, 10, 50, { z: m.z, vz: 40, size: 16, max: 1.4, color: "rgba(220,220,225,0.7)" });
        st.list.splice(i, 1);
        continue;
      }
    }
    // where it's off to
    if (m.mode === "rise") {
      m.z += (70 - m.z) * Math.min(1, dt * 1.2);
      if (m.t > 2.5) {
        m.mode = "roam";
        m.t = 0;
        const p = roamPoint(w, m);
        m.tx = p.x;
        m.ty = p.y;
      }
    } else if (m.mode === "roam") {
      // (too far west for the season, or bored of this spot: somewhere else in the hot lands)
      if (Math.hypot(m.tx - m.x, m.ty - m.y) < 40 || m.t > 25 || m.tx < westEdge(w)) {
        const p = roamPoint(w, m);
        m.tx = p.x;
        m.ty = p.y;
        m.t = 0;
      }
    } else if (m.mode === "scare") {
      const d = Math.hypot(m.tx - m.x, m.ty - m.y);
      if (d < 60) {
        if (m.boo <= 0) {
          m.boo = 1.6;
          w.sfx("howl", m.x, m.y, 0.35, 1.6);
        }
        frighten(w, m.x, m.y);
        // circle about over them a while
        const a = m.t * 2 + m.seed;
        m.tx = (m.prey?.x ?? m.x) + Math.cos(a) * 70;
        m.ty = (m.prey?.y ?? m.y) + Math.sin(a) * 45;
      }
      if (m.t > SCARE_HOLD + d / SCARE_SPEED + 4 && d < 140) {
        m.mode = "home";
        m.t = 0;
        const p = roamPoint(w, m);
        m.tx = p.x;
        m.ty = p.y;
      }
      // (a long way to go: they give up after a while)
      if (m.t > 140) m.mode = "home";
    } else if (m.mode === "home") {
      if (m.x >= westEdge(w) && Math.hypot(m.tx - m.x, m.ty - m.y) < 60) {
        m.mode = "roam";
        m.t = 0;
      }
    }
    // fly there: a drifting, wobbling glide
    const speed = m.mode === "scare" ? SCARE_SPEED : m.mode === "home" ? ROAM_SPEED * 1.4 : ROAM_SPEED;
    const dx = m.tx - m.x;
    const dy = m.ty - m.y;
    const d = Math.hypot(dx, dy) || 1;
    const wob = Math.sin(w.elapsed * 1.3 + m.seed) * 0.6;
    const ax = (dx / d) * speed - (dy / d) * speed * wob * 0.4;
    const ay = (dy / d) * speed + (dx / d) * speed * wob * 0.4;
    const k = Math.min(1, dt * 1.6);
    m.vx += (ax - m.vx) * k;
    m.vy += (ay - m.vy) * k;
    m.x = Math.max(TILE, Math.min((MAP_W - 1) * TILE, m.x + m.vx * dt));
    m.y = Math.max(TILE, Math.min((MAP_H - 1) * TILE, m.y + m.vy * dt));
    if (m.mode !== "rise") m.z += (55 + Math.sin(w.elapsed * 0.9 + m.seed) * 22 - m.z) * Math.min(1, dt * 1.5);
  }
  // saved: how many are out (not the clouds)
  st.saveAcc += dt;
  if (st.saveAcc > 3) {
    st.saveAcc = 0;
    const n = st.list.filter((m) => m.mode !== "cloud").length + st.toRise;
    if (n !== st.saved) {
      for (const f of Array.from(w.flags)) if (f.startsWith(FLAG)) w.flags.delete(f);
      if (n > 0) w.flags.add(`${FLAG}${n}`);
      st.saved = n;
    }
  }
}
