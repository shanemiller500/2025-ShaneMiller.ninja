/* ------------------------------------------------------------------ */
/*  The Lava Kingdom at home.                                          */
/*                                                                     */
/*   • Once the fortress of the Eye stands round the volcano            */
/*     (lavaEye.ts), it's their HOME: the king's throne sits at its    */
/*     gate (lavaKingdom.ts), and at nightfall every Lava Monster      */
/*     files in through the gate to sleep inside, coming back out in   */
/*     the morning (or at once, if foes come up to the gate).          */
/*   • Their land spreads: every so often the kingdom opens another    */
/*     LAVA SPOUT, each a little further out than the last (never on   */
/*     the Yetis' side: there's a wide no-man's-land between them).   */
/*     The ground round a spout stays burnt black.                     */
/*   • A few of them (SPOUT_GUARDS) lie in wait inside the spouts,      */
/*     out of sight: anything they hate that comes close gets an       */
/*     AMBUSH, a Lava Monster bursting out of the lava at it.          */
/*   • Wherever a Lava Monster walks, the ground is burnt for a while, */
/*     then grows back green (the fire system's ash, fire.ts).          */
/*                                                                     */
/*  Saved: how many spouts each kingdom has opened (a world flag).     */
/* ------------------------------------------------------------------ */
import { kingdomMoved, kingdomSeat } from "./kingdomSeat";
import { emote, setState } from "./dinos";
import { hideoutOf, isTucked, tuck, tucked, untuck } from "./hideouts";
import { goHome, isLavaFolk, lavaRain, lavaWalkable, march, nearestFoe, onCone, posOf } from "./lavaFolk";
import { lavaEyes } from "./lavaEye";
import { kingdomAt, realmOf } from "./lavaKingdom";
import { P } from "./particles";
import { isWaterTile } from "./terrain";
import { MAP_H, MAP_W, TILE, type Dino, type T } from "./types";
import type { World } from "./world";
import { castleSite } from "./yetiClan";
import { onFieldCone } from "./volcanoField";
import { hash2 } from "./rng";
import { ORC_CAMPS, orcCamp } from "./lavaOrcs";
import { realmMonuments } from "./realmMonuments";
import { lavaHearths, lavaWorks } from "./lavaRoads";
import { lavaRealms } from "./lavaRealm";
import { lavaCastles, lavaKingdoms } from "./lavaKingdom";

/** The fortress counts as their home once it's this far built (its tiers round the cone). */
export const FORTRESS_BUILT = 0.45;
/** Its gate, below the volcano's centre (px). */
export const GATE_DY = 186;
/** Dusk + dawn (by the world's daylight 0..1). */
const DUSK = 0.25;
const DAWN = 0.45;
/** Foes this close to the gate wake the sleepers (px). */
const ALARM_R = 420;

/** One more spout every this many seconds, up to SPOUT_MAX. */
export const SPOUT_EVERY = 75;
export const SPOUT_MAX = 8;
/** At most this many lying in wait in the spouts at once (per kingdom). */
export const SPOUT_GUARDS = 3;
/** They burst out at anything this close to the spout (px). */
export const AMBUSH_R = 170;
/** A spout that's just been sprung waits this long for a new guard (s). */
const SPRUNG_REST = 25;
/** No spout opens within this angle of the way to the Yetis' castle (radians, either side). */
const YETI_SIDE = 0.95;

export interface Spout {
  x: number;
  y: number;
  vi: number;
  i: number;
}

/* ------------------------------ the fortress ------------------------------ */

/** The fortress gate of a kingdom's volcano, once the fortress stands (else null). */
export function fortressGate(w: World, vi: number): { x: number; y: number } | null {
  const e = lavaEyes(w).find((x) => x.vi === vi);
  const v = kingdomSeat(w, vi);
  if (!e || !w.volcanoes[vi] || e.built < FORTRESS_BUILT) return null;
  return { x: v.x, y: v.y + GATE_DY };
}

/* ------------------------------ the spouts ------------------------------ */

const spoutFlag = (vi: number) => `lavaSpouts:${vi}:`;
/** How many spouts a kingdom has opened (saved). */
export function spoutCount(w: World, vi: number) {
  const pre = spoutFlag(vi);
  let n = 0;
  w.flags.forEach((f) => {
    if (f.startsWith(pre)) n = Math.max(n, Number(f.slice(pre.length)) || 0);
  });
  return n;
}
function setSpoutCount(w: World, vi: number, n: number) {
  const pre = spoutFlag(vi);
  const old: string[] = [];
  w.flags.forEach((f) => {
    if (f.startsWith(pre)) old.push(f);
  });
  for (const f of old) w.flags.delete(f);
  w.flags.add(pre + n);
}

const spotCache = new WeakMap<World, Map<string, Spout | null>>();
/** Where spout i of volcano vi is (worked out the same way every time; null = nowhere fit for it). */
function spoutSpot(w: World, vi: number, i: number): Spout | null {
  let m = spotCache.get(w);
  if (!m) spotCache.set(w, (m = new Map()));
  const key = `${vi}:${i}`;
  if (m.has(key)) return m.get(key) ?? null;
  const v = w.volcanoes[vi];
  const yetis = castleSite(w);
  const away = yetis ? Math.atan2(yetis.y - v.y, yetis.x - v.x) : null;
  let out: Spout | null = null;
  // each one further out than the last, going round
  // (outside the castle's ring of towers: the kingdom's land, not its town)
  const r0 = 760 + i * 90;
  // (one picked to be a giant looks first for somewhere with room for all of it, further out if need be;
  // every spout keeps well clear of a giant, so it has room to grow)
  const pick = giantPick(w, vi, i);
  const spot = m;
  const crowded = (x: number, y: number) =>
    Array.from(spot.values()).some((o) => o && o.vi === vi && Math.hypot(o.x - x, o.y - y) < (pick || giantPick(w, o.vi, o.i) ? GIANT_GAP : 150));
  for (const roomy of pick ? [true, false] : [false]) {
    for (let k = 0; k < 16 && !out; k++) {
      const a = vi * 1.3 + i * 2.39996 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.33;
      for (const r of roomy ? [r0, r0 * 1.15, r0 * 1.3, r0 * 1.5, r0 * 0.9] : [r0, r0 * 0.9, r0 * 1.12]) {
        const x = v.x + Math.cos(a) * r;
        const y = v.y + 120 + Math.sin(a) * r * 0.72;
        // (judged by where it actually ends up, seen from the volcano)
        const real = Math.atan2(y - v.y, x - v.x);
        if (away !== null && Math.abs(Math.atan2(Math.sin(real - away), Math.cos(real - away))) < YETI_SIDE) continue;
        if (fitForSpout(w, x, y) && clearOfBuildings(w, x, y, roomy ? GIANT_CLEAR : SPOUT_CLEAR) && !crowded(x, y)) {
          out = { x, y, vi, i };
          break;
        }
      }
    }
    if (out) break;
  }
  m.set(key, out);
  return out;
}
function fitForSpout(w: World, x: number, y: number) {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  if (tx < 3 || ty < 3 || tx >= MAP_W - 3 || ty >= MAP_H - 3) return false;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (isWaterTile(w.terrain.tiles[(ty + dy) * MAP_W + tx + dx] as T)) return false;
  }
  // (never on one of the volcano field's tall volcanoes: volcanoField.ts)
  return !onCone(w, x, y) && lavaWalkable(w, x, y) && !onFieldCone(w, x, y, 140);
}

/** Every spout of every kingdom (for the art + the brains). */
export function lavaSpouts(w: World): Spout[] {
  const out: Spout[] = [];
  w.volcanoes.forEach((_, vi) => {
    const n = spoutCount(w, vi);
    for (let i = 0; i < n; i++) {
      const s = spoutSpot(w, vi, i);
      // (a building has gone up right beside it since: that one's closed)
      if (s && clearOfBuildings(w, s.x, s.y, SPOUT_CLEAR * 0.6)) out.push(s);
    }
  });
  return out;
}

/* ------------------------------ room to grow ------------------------------ */

/** A spout keeps this far from any building (px; past the building's own size), and a giant this far. */
const SPOUT_CLEAR = 90;
/** (a giant grows about 38 px wide each side per unit of size: room for all of it at GIANT_BIG, and then some) */
const GIANT_CLEAR = 380;

/**
 * Everything built that a spout must never grow over (px, with a size): the fortress round the volcano, the
 * castle's towers + walls, the realm inside it, the throne, the fire road's bridges, beacons, engines + hearths,
 * the realm's monuments, the orc camps, and anything of ours. Worked out again every few seconds.
 */
const builtCache = new WeakMap<World, { at: number; list: { x: number; y: number; r: number }[] }>();
function builtThings(w: World): { x: number; y: number; r: number }[] {
  const hit = builtCache.get(w);
  if (hit && w.elapsed - hit.at < 5 && w.elapsed >= hit.at) return hit.list;
  const list: { x: number; y: number; r: number }[] = [];
  // the castle ring itself (towers + walls), and the fortress of the Eye round the cone
  for (const c of lavaCastles(w)) for (const pc of c.pieces) list.push({ x: pc.x, y: pc.y, r: pc.kind === "tower" ? 60 : 40 });
  for (const e of lavaEyes(w)) {
    // (the Eye on its volcano: the whole fortress round the cone, or, a kingdom out at its own seat, its dark tower perched up on it)
    const v = w.volcanoes[e.vi];
    if (v && e.built > 0) list.push({ x: v.x, y: v.y + 80, r: kingdomMoved(w, e.vi) ? 340 : 470 });
  }
  for (const r of lavaRealms(w)) for (const pc of r.pieces) list.push({ x: pc.x, y: pc.y, r: 90 });
  for (const k of lavaKingdoms(w)) list.push({ x: k.throne.x, y: k.throne.y, r: 80 });
  for (const wk of lavaWorks(w)) list.push({ x: wk.x, y: wk.y, r: 80 });
  for (const h of lavaHearths(w)) list.push({ x: h.x, y: h.y, r: 70 });
  for (const m of realmMonuments(w)) list.push({ x: m.x, y: m.y, r: 70 * m.scale });
  ORC_CAMPS.forEach((_, i) => {
    const c = orcCamp(w, i);
    list.push({ x: c.x, y: c.y, r: 240 });
  });
  for (const b of w.colony.buildings) list.push({ x: b.x, y: b.y, r: 110 });
  builtCache.set(w, { at: w.elapsed, list });
  return list;
}
/** Nothing built within `clear` of (x, y) (beyond each thing's own size)? */
export function clearOfBuildings(w: World, x: number, y: number, clear: number) {
  return !builtThings(w).some((b) => Math.hypot(b.x - x, b.y - y) < b.r + clear);
}

/* ------------------------------ grow + blow ------------------------------ */

/** Each spout grows from small to big over this long (s), blows, and starts small again. */
export const SPOUT_CYCLE = 75;
/** How big it is, small (just blown) to big (about to blow). */
export const SPOUT_SMALL = 0.55;
export const SPOUT_BIG = 2.6;
/** The last part of the cycle it shudders and glows, about to go. */
const SWELL = 0.12;
/** Lava drops it throws when it blows, and how far (px; bigger when it's bigger). */
const BLOW_DROPS = 10;
const BLOW_R = 190;

/**
 * A few of them (the third one a kingdom opens, and about one in GIANT_ONE_IN of the rest, at random but the
 * same every time for a world) are GIANTS:
 * they keep on growing, slowly, till they stand as big as a volcano, then erupt: a great blast of fire and
 * lava raining down all over, and they're small again.
 */
const GIANT_ONE_IN = 4;
export const GIANT_CYCLE = 160;
export const GIANT_BIG = 9;
/**
 * Some giants (the kingdom's third spout, and about half the rest) don't blow the moment they're full grown:
 * they stand there huge, rumbling, for this long (s) first.
 */
export const GIANT_HOLD = 120;
/** Does this one stand huge for a while before it goes? */
export const holdsHuge = (w: World, s: Spout) => isGiantSpout(w, s) && (s.i % 5 === 2 || hash2(s.i * 13 + 1, s.vi * 7 + 3, w.seed + 661) < 0.5);
const GIANT_DROPS = 34;
const GIANT_R = 480;
/** Is this one of the giants? */
/** Picked to be a giant (the third spout, and about one in GIANT_ONE_IN of the rest): it still needs the room. */
const giantPick = (w: World, vi: number, i: number) => i % 5 === 2 || hash2(vi * 31 + i, i * 17 + 5, w.seed + 557) < 1 / GIANT_ONE_IN;
/** No other spout this close to a giant (px). */
const GIANT_GAP = 340;
export function isGiantSpout(w: World, s: Spout) {
  if (!giantPick(w, s.vi, s.i)) return false;
  // (only where it has room to grow that big: clear of every building, and of the other spouts)
  const key = s.vi * 100 + s.i;
  const hit = giantRoom.get(w)?.get(key);
  if (hit && w.elapsed - hit.at < 5 && w.elapsed >= hit.at) return hit.ok;
  const ok = clearOfBuildings(w, s.x, s.y, GIANT_CLEAR)
    && !w.volcanoes.some((_, vi) => Array.from({ length: spoutCount(w, vi) }, (_, i) => spoutSpot(w, vi, i)).some((o) => o && o !== s && Math.hypot(o.x - s.x, o.y - s.y) < GIANT_GAP));
  let m = giantRoom.get(w);
  if (!m) giantRoom.set(w, (m = new Map()));
  m.set(key, { at: w.elapsed, ok });
  return ok;
}
const giantRoom = new WeakMap<World, Map<number, { at: number; ok: boolean }>>();
/** A whole cycle (s): growing, standing huge if it does, blowing. */
const growOf = (w: World, s: Spout) => (isGiantSpout(w, s) ? GIANT_CYCLE : SPOUT_CYCLE);
const cycleOf = (w: World, s: Spout) => growOf(w, s) + (holdsHuge(w, s) ? GIANT_HOLD : 0);

/** (each spout runs on its own clock: they don't all go at once) */
const spoutClock = (w: World, s: Spout) => w.elapsed + ((s.vi * 37 + s.i * 23) % cycleOf(w, s));
/** Which grow-and-blow cycle it's on (counts up each time it blows). */
const spoutCycle = (w: World, s: Spout) => Math.floor(spoutClock(w, s) / cycleOf(w, s));

/**
 * How big a spout is right now and how close it is to blowing: `scale` grows from SPOUT_SMALL to SPOUT_BIG
 * over the cycle, `swell` (0..1) rises through its last moments (it shudders and glows), `blown` (1 → 0) the
 * few seconds after it went.
 */
export function spoutGrowth(w: World, s: Spout): { scale: number; swell: number; blown: number; giant: boolean; huge: boolean } {
  const giant = isGiantSpout(w, s);
  const grow = growOf(w, s);
  const cyc = cycleOf(w, s);
  const t = spoutClock(w, s) % cyc;
  const k = Math.min(1, t / grow);
  const ease = k * k * (3 - 2 * k);
  // (it shudders + glows through the last stretch before it blows: the end of the growing, or of the standing huge)
  const warn = grow * SWELL;
  return {
    scale: SPOUT_SMALL + ((giant ? GIANT_BIG : SPOUT_BIG) - SPOUT_SMALL) * ease,
    swell: t > cyc - warn ? (t - (cyc - warn)) / warn : 0,
    blown: Math.max(0, 1 - t / (giant ? 7 : 4)),
    giant,
    huge: t >= grow,
  };
}

/** It blows: a roar of fire straight up, lava raining down all round it (the Lava Monsters love it), then it's small again. */
function blowSpout(w: World, s: Spout) {
  if (isGiantSpout(w, s)) {
    eruptGiant(w, s);
    return;
  }
  for (let k = 0; k < BLOW_DROPS; k++) lavaRain(w, s.x, s.y, BLOW_R);
  if (!w.inView(s.x, s.y, 400)) return;
  w.particles.burst(P.Ember, s.x, s.y, 40, 200, { z: 20, vz: 260, g: 220, size: 4, max: 1.4, color: "#ffb03a" });
  w.particles.burst(P.Smoke, s.x, s.y, 10, 60, { z: 40, vz: 80, size: 22, max: 2, color: "rgba(50,40,36,0.6)" });
  w.sfx("boom", s.x, s.y, 0.8, 1.1);
  if (!w.flags.has("lavaSpoutBlew")) {
    w.flags.add("lavaSpoutBlew");
    w.toast("🌋", "A lava spout BLEW! They swell up bigger and bigger, then burst, raining lava all round, and start small again. Keep clear when one starts to shake!", s.x, s.y);
  }
}

/** A giant, grown as big as a volcano, erupts: a huge blast of fire, lava raining down far and wide, the ground scorched. */
function eruptGiant(w: World, s: Spout) {
  for (let k = 0; k < GIANT_DROPS; k++) lavaRain(w, s.x, s.y, GIANT_R);
  burn(w, s.x, s.y, 5, 0.9);
  if (!w.inView(s.x, s.y, 900)) return;
  w.particles.burst(P.Ember, s.x, s.y, 90, 340, { z: 60, vz: 420, g: 220, size: 5, max: 2, color: "#ffb03a" });
  w.particles.burst(P.Smoke, s.x, s.y, 26, 120, { z: 120, vz: 120, size: 40, max: 3.5, color: "rgba(40,32,30,0.65)" });
  w.particles.burst(P.Rock, s.x, s.y, 20, 260, { z: 80, vz: 300, g: 260, size: 6, max: 1.6, color: "#2b2126" });
  w.sfx("boom", s.x, s.y, 1.3, 0.6);
  w.sfx("rumble", s.x, s.y, 1, 0.5);
  if (!w.flags.has("lavaGiantSpout")) {
    w.flags.add("lavaGiantSpout");
    w.toast("🌋", "A GIANT lava spout ERUPTED! A few of the spouts keep growing until they stand as big as a volcano, then blow sky-high, raining lava far and wide, and start all over again small.", s.x, s.y);
  }
}

/** For the art: is someone lying in wait in this spout (a pair of eyes in the lava). */
export function spoutLurker(w: World, s: Spout) {
  return tucked(w).some(([, h]) => h.kind === "spout" && h.at === s.vi * 100 + s.i);
}

/* ------------------------------ their jobs ------------------------------ */

interface Home {
  /** spout key → the one guarding it */
  guards: Map<number, number>;
  /** spout key → when it was last sprung */
  sprung: Map<number, number>;
  /** when the last spout opened, per volcano */
  grewAt: Map<number, number>;
  acc: number;
  steps: number;
  /** each spout: which grow-and-blow cycle it was on last second (a new one = it just blew) */
  cycles: Map<number, number>;
}
const homes = new WeakMap<World, Home>();
function homeOf(w: World): Home {
  let h = homes.get(w);
  if (!h) homes.set(w, (h = { guards: new Map(), sprung: new Map(), grewAt: new Map(), acc: 0, steps: 0, cycles: new Map() }));
  return h;
}
const keyOf = (s: Spout) => s.vi * 100 + s.i;

/**
 * Its brain at home (from lavaThink, at peace): a spout guard goes to its spout and slips in; at nightfall
 * everyone else goes in through the fortress gate to sleep. True = busy with that.
 */
export function lavaHomeThink(w: World, d: Dino): boolean {
  if (d.lavaKing || isTucked(w, d)) return false;
  const r = realmOf(w, d);
  if (!r) return false;
  const hm = homeOf(w);
  // a spout guard
  let mine: Spout | null = null;
  hm.guards.forEach((id, key) => {
    if (id === d.id) mine = lavaSpouts(w).find((s) => keyOf(s) === key) ?? null;
  });
  if (!mine) mine = takeSpout(w, hm, d, r.vi);
  if (mine) {
    const s = mine as Spout;
    if (Math.hypot(d.x - s.x, d.y - s.y) > 20) {
      march(d, s.x, s.y);
      return true;
    }
    tuck(w, d, "spout", s.x, s.y, keyOf(s));
    w.particles.burst(P.Ember, s.x, s.y, 10, 60, { z: 10, vz: 80, g: 200, size: 3, max: 0.7, color: "#ffb03a" });
    return true;
  }
  // nightfall: in through the gate to sleep
  const gate = fortressGate(w, r.vi);
  if (!gate || w.daylight >= DUSK) return false;
  const x = gate.x + ((d.id % 5) - 2) * 12;
  const y = gate.y;
  if (Math.hypot(d.x - x, d.y - y) > 22) {
    // (once it's set off for the gate it sticks to it: lavaFolk.homewardThink)
    goHome(w, d, "sleep", x, y, 22);
    return true;
  }
  tuck(w, d, "sleep", x, y, r.vi);
  emote(d, "💤", 1.5);
  return true;
}

/** A free spout for it to guard, if this kingdom is short of guards (only every fourth subject is one). */
function takeSpout(w: World, hm: Home, d: Dino, vi: number): Spout | null {
  if (d.id % 4 !== 1) return null;
  const mine = lavaSpouts(w).filter((s) => s.vi === vi);
  let guards = 0;
  hm.guards.forEach((id, key) => {
    const g = w.dinoById(id);
    if (!g || g.health <= 0 || !isLavaFolk(g)) hm.guards.delete(key);
    else if (Math.floor(key / 100) === vi) guards++;
  });
  if (guards >= SPOUT_GUARDS) return null;
  let best: Spout | null = null;
  let bd = Infinity;
  for (const s of mine) {
    const k = keyOf(s);
    if (hm.guards.has(k) || w.elapsed - (hm.sprung.get(k) ?? -1e9) < SPRUNG_REST) continue;
    const dist = Math.hypot(s.x - d.x, s.y - d.y);
    if (dist < bd) {
      bd = dist;
      best = s;
    }
  }
  if (best) hm.guards.set(keyOf(best), d.id);
  return best;
}

/* ------------------------------ ticks ------------------------------ */

/** Once a second (from lavaKingdomTick): spouts open, ambushes spring, the sleepers wake. */
export function lavaHomeTick(w: World) {
  const hm = homeOf(w);
  w.volcanoes.forEach((v, vi) => {
    if (!kingdomAt(w, vi)) return;
    // the land spreads: another spout, a little further out
    const n = spoutCount(w, vi);
    const last = hm.grewAt.get(vi);
    if (last === undefined) hm.grewAt.set(vi, w.elapsed);
    else if (n < SPOUT_MAX && w.elapsed - last >= SPOUT_EVERY - 0.05) {
      hm.grewAt.set(vi, w.elapsed);
      setSpoutCount(w, vi, n + 1);
      const s = spoutSpot(w, vi, n);
      if (s) {
        w.particles.burst(P.Ember, s.x, s.y, 24, 120, { z: 10, vz: 160, g: 200, size: 4, max: 1.2, color: "#ffb03a" });
        w.sfx("boom", s.x, s.y, 0.5, 1.4);
        if (!w.flags.has("lavaSpoutSeen")) {
          w.flags.add("lavaSpoutSeen");
          w.toast("🌋", "The Lava Kingdom is SPREADING: a new lava spout has burst out of the ground, and the land round it is burnt black. Careful: Lava Monsters hide in the spouts and burst out to ambush anything that comes near!", s.x, s.y);
        }
      }
    }
  });
  // the burnt ground round each spout stays burnt; a spout that's grown as big as it gets blows (spoutGrowth)
  for (const s of lavaSpouts(w)) {
    burn(w, s.x, s.y, isGiantSpout(w, s) ? Math.max(2, Math.round(spoutGrowth(w, s).scale * 0.8)) : 2, 0.9);
    const cyc = spoutCycle(w, s);
    const last = hm.cycles.get(keyOf(s));
    hm.cycles.set(keyOf(s), cyc);
    if (last !== undefined && cyc > last) blowSpout(w, s);
  }
  const spouts = lavaSpouts(w);
  for (const [d, h] of tucked(w)) {
    if (!isLavaFolk(d)) continue;
    if (h.kind === "spout") {
      const s = spouts.find((x) => keyOf(x) === h.at);
      const foe = s && kingdomAt(w, s.vi) ? nearestFoe(w, h.x, h.y, AMBUSH_R, false) : null;
      if (!s || !kingdomAt(w, s.vi)) {
        untuck(w, d);
        hm.guards.delete(h.at);
      } else if (foe) spring(w, hm, d, s, foe);
      continue;
    }
    if (h.kind === "sleep") {
      // morning, the kingdom fallen, the fortress gone, or foes at the gate: out they come
      const gate = fortressGate(w, h.at);
      const alarm = gate ? nearestFoe(w, gate.x, gate.y, ALARM_R, false) : null;
      if (w.daylight > DAWN || !kingdomAt(w, h.at) || !gate || alarm) {
        untuck(w, d, ((d.id % 7) - 3) * 10, 8 + (d.id % 3) * 10);
        if (alarm) {
          d.targetId = posOf(alarm).id;
          emote(d, "❗", 1.4);
        } else emote(d, "☀️", 1.4);
      }
    }
  }
}

/** Out of the spout at it! */
function spring(w: World, hm: Home, d: Dino, s: Spout, foe: ReturnType<typeof nearestFoe>) {
  if (!foe) return;
  const p = posOf(foe);
  untuck(w, d);
  hm.guards.delete(keyOf(s));
  hm.sprung.set(keyOf(s), w.elapsed);
  d.targetId = p.id;
  setState(d, "chase", p.x, p.y);
  d.dir = p.x > d.x ? 1 : -1;
  emote(d, "❗", 1.6);
  d.speech = { text: "AMBUSH!", t: 1.6 };
  w.particles.burst(P.Ember, s.x, s.y, 30, 150, { z: 10, vz: 200, g: 220, size: 4, max: 1.1, color: "#ffb03a" });
  w.particles.burst(P.Smoke, s.x, s.y, 6, 40, { z: 20, vz: 50, size: 18, max: 1.4, color: "rgba(60,50,46,0.55)" });
  w.sfx("boom", s.x, s.y, 0.7, 1.2);
  if (!w.flags.has("lavaAmbush") && w.inView(s.x, s.y, 300)) {
    w.flags.add("lavaAmbush");
    w.toast("❗", "AMBUSH! A Lava Monster was hiding in a lava spout and burst out of it. Keep clear of the spouts round the Lava Kingdom.", s.x, s.y);
  }
}

/** Per frame (from lavaBallsTick): wherever a Lava Monster walks, the ground is burnt (for a while). */
export function lavaFootprintsTick(w: World, dt: number) {
  const hm = homeOf(w);
  hm.acc += dt;
  if (hm.acc < 0.3) return;
  hm.acc = 0;
  let any = false;
  for (const d of w.dinos) {
    if (!isLavaFolk(d) || d.under || d.health <= 0) continue;
    if (burn(w, d.x, d.y, 0, 0.8, false)) any = true;
  }
  if (any) w.fire.version++;
}

/** Burn the ground round (x, y) (r tiles out) to at least `amt`. True = something changed. */
function burn(w: World, x: number, y: number, r: number, amt: number, bump = true) {
  const cx = Math.floor(x / TILE);
  const cy = Math.floor(y / TILE);
  let changed = false;
  for (let ty = cy - r; ty <= cy + r; ty++) for (let tx = cx - r; tx <= cx + r; tx++) {
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H || Math.hypot(tx - cx, ty - cy) > r + 0.5) continue;
    const i = ty * MAP_W + tx;
    if (isWaterTile(w.terrain.tiles[i] as T) || w.fire.burnt[i] >= amt) continue;
    w.fire.burnt[i] = amt;
    w.fire.scorched.add(i);
    changed = true;
  }
  if (changed && bump) w.fire.version++;
  return changed;
}

/** Asleep in the fortress, or lying in wait in a spout (they still belong to the kingdom). */
export const lavaTucked = (w: World, d: Dino) => isLavaFolk(d) && !!hideoutOf(w, d);

/** Where the king's throne goes once the fortress stands: beside its gate (null = no fortress yet). */
export function fortressThrone(w: World, vi: number): { x: number; y: number } | null {
  const g = fortressGate(w, vi);
  return g ? { x: g.x + 92, y: g.y + 12 } : null;
}
