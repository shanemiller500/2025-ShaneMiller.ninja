/* ------------------------------------------------------------------ */
/*  The Lava Monsters at war with the Yetis.                           */
/*                                                                     */
/*  Ice and snow are what kill a Lava Monster, so the Yetis are their  */
/*  worst enemy, and when the Yetis come (a Yeti clan's war party, or  */
/*  any wild Yeti that wanders near) they don't just lurch at them:    */
/*  they fight back, armed.                                            */
/*   • Every other one carries a LAVA BOW (odd ids): it keeps its      */
/*     distance and shoots burning lava arrows.                        */
/*   • The rest carry a LAVA SPEAR, its obsidian head on fire (even    */
/*     ids): they charge in and run the Yetis through.                 */
/*   • Fire is the one thing a Yeti really fears: an arrow or a spear  */
/*     goes straight through its armour and sets it alight.            */
/*   • A clan war party marching on them calls every Lava Monster      */
/*     round the volcano to arms (even ones that can't see it yet).    */
/*  Their bows and spears are for the Yetis: everything else still     */
/*  gets the old treatment (lava balls + the burning touch). The king  */
/*  has his own bow and sword (lavaKing.ts).                           */
/*                                                                     */
/*  Nothing here is saved, and no dice are rolled: who carries what    */
/*  comes from ids, the rest from the clock.                           */
/* ------------------------------------------------------------------ */
import { emote, setState, sizeOf } from "./dinos";
import { downDino } from "./tribe";
import { isLavaFolk, setAflame } from "./lavaFolk";
import { atWar, inClan } from "./yetiClan";
import { marchBase } from "./lavaRoads";
import { bowReach, fireVsYeti, yetiBurnt, yetiFell } from "./armsRace";
import { burnKit } from "./yetiArmoury";
import { P } from "./particles";
import type { Dino } from "./types";
import type { World } from "./world";
import { SHOOT_R } from "./ranges";
import { rememberAttack } from "./combatResponse";

/** A Lava Monster sees a Yeti this far off (px) (they hate them more than anything)… */
export const WAR_SENSE = 560;
/** …and a clan war party anywhere this near calls it to arms. */
export const MUSTER_R = 950;
/** It won't chase one further than this from home (px). */
const WAR_LEASH = 1500;
/** The lava bow: range (px), seconds to draw, seconds between arrows, arrow speed (px/s), how much it hurts (of a Yeti's health). */
export const LAVA_BOW = { r: SHOOT_R, min: 140, draw: 0.6, cd: 2.4, speed: 520, hurt: 0.05 };
/** The lava spear: extra reach past touching (px), seconds between thrusts, how much it hurts. */
export const LAVA_SPEAR = { reach: 30, cd: 1.3, hurt: 0.08 };
const G = 340;

export type LavaArm = "bow" | "spear";
/** What it fights the Yetis with (the king has his own: lavaKing.ts). */
export const armOf = (d: Dino): LavaArm | null => (d.lavaKing ? null : d.id % 2 ? "bow" : "spear");

interface Kit {
  /** the Yeti it's fighting */
  foe: number;
  /** drawing the bow (s so far; 0 = not) */
  draw: number;
  /** seconds till it can shoot / thrust again */
  cd: number;
  /** the thrust (counts down from 1) */
  thrust: number;
}
const kits = new WeakMap<Dino, Kit>();
const kitOf = (d: Dino) => {
  let k = kits.get(d);
  if (!k) kits.set(d, (k = { foe: 0, draw: 0, cd: 0, thrust: 0 }));
  return k;
};

/** It puts its weapons up (it's going home: lavaFolk.homewardThink). */
export function standDown(d: Dino) {
  const k = kits.get(d);
  if (!k) return;
  k.foe = 0;
  k.draw = 0;
}

/** For the art: what it's carrying and how far through drawing / thrusting it is (or null: unarmed right now). */
export function warPose(d: Dino): { arm: LavaArm; draw: number; thrust: number } | null {
  const k = kits.get(d);
  const arm = armOf(d);
  if (!k || !k.foe || !arm) return null;
  return { arm, draw: k.draw ? Math.min(1, k.draw / LAVA_BOW.draw) : 0, thrust: k.thrust };
}

const yetiOk = (d: Dino) => d.species === "yeti" && !d.owner && d.health > 0 && !d.under && !d.caged && !d.netted && d.state !== "faint";

/** The nearest wild Yeti within r of (x, y). */
function yetiNear(w: World, x: number, y: number, r: number): Dino | null {
  let best: Dino | null = null;
  let bd = r;
  for (const o of w.dinos) {
    if (o.species !== "yeti" || Math.abs(o.x - x) > bd || !yetiOk(o)) continue;
    const dist = Math.hypot(o.x - x, o.y - y);
    if (dist < bd) {
      bd = dist;
      best = o;
    }
  }
  return best;
}

/** A Yeti clan war party on the march near it (the nearest of them), or null. */
function warPartyNear(w: World, x: number, y: number): Dino | null {
  let best: Dino | null = null;
  let bd = MUSTER_R;
  for (const o of w.dinos) {
    if (o.species !== "yeti" || Math.abs(o.x - x) > bd || !yetiOk(o) || !atWar(w, o)) continue;
    const dist = Math.hypot(o.x - x, o.y - y);
    if (dist < bd) {
      bd = dist;
      best = o;
    }
  }
  return best;
}

/**
 * Its brain at war (from lavaThink, before anything but the cold + the lava): a Yeti in sight (or a clan war
 * party coming) and it takes up arms. Archers keep their distance; spearmen go in. True = handled.
 */
export function lavaWarThink(w: World, d: Dino): boolean {
  const arm = armOf(d);
  const k = kitOf(d);
  if (!arm) return false;
  const cur = k.foe ? w.dinoById(k.foe) : null;
  const y = (cur && yetiOk(cur) && Math.hypot(cur.x - d.x, cur.y - d.y) < WAR_SENSE * 1.4 ? cur : null) ?? yetiNear(w, d.x, d.y, WAR_SENSE) ?? warPartyNear(w, d.x, d.y);
  // (out on the fire road, building it or marching it, it fights where it is: lavaRoads.ts)
  const base = marchBase(w, d) ?? { x: d.homeX, y: d.homeY };
  if (!y || Math.hypot(y.x - base.x, y.y - base.y) > WAR_LEASH) {
    k.foe = 0;
    k.draw = 0;
    return false;
  }
  if (k.foe !== y.id) {
    k.foe = y.id;
    emote(d, "⚔️", 1.4);
    if (!w.flags.has("lavaWar") && w.inView(d.x, d.y, 300)) {
      w.flags.add("lavaWar");
      w.toast("⚔️", "The Lava Monsters fight back against the Yetis! Half of them shoot burning LAVA ARROWS from their lava bows, the rest charge in with LAVA SPEARS, their heads on fire. Fire goes straight through a Yeti's armour and sets it alight.", d.x, d.y);
    }
  }
  d.targetId = y.id;
  const dist = Math.hypot(y.x - d.x, y.y - d.y);
  d.dir = y.x > d.x ? 1 : -1;
  if (arm === "spear") {
    // in for the kill
    go(d, y.x, y.y);
    return true;
  }
  // an archer: into range, out of its reach, and loose from there
  if (dist > LAVA_BOW.r * bowReach(w) * 0.9) go(d, y.x, y.y);
  else if (dist < LAVA_BOW.min) {
    const a = Math.atan2(d.y - y.y, d.x - y.x);
    go(d, d.x + Math.cos(a) * 90, d.y + Math.sin(a) * 60);
  } else if (d.state !== "idle") setState(d, "idle", d.x, d.y);
  return true;
}

function go(d: Dino, x: number, y: number) {
  if (d.state !== "wander") setState(d, "wander", x, y);
  else {
    d.tx = x;
    d.ty = y;
    d.stateT = Math.min(d.stateT, 5);
  }
}

/** Per frame (from lavaAct): drawing + loosing lava arrows, thrusting the lava spear. */
export function lavaWarAct(w: World, d: Dino, dt: number) {
  const k = kits.get(d);
  if (!k || !k.foe) return;
  k.cd = Math.max(0, k.cd - dt);
  k.thrust = Math.max(0, k.thrust - dt * 3);
  const y = w.dinoById(k.foe);
  if (!y || !yetiOk(y)) {
    k.foe = 0;
    k.draw = 0;
    return;
  }
  const dist = Math.hypot(y.x - d.x, y.y - d.y);
  if (armOf(d) === "bow") {
    if (k.draw) {
      // it stands to draw
      d.vx *= 0.4;
      d.vy *= 0.4;
      d.dir = y.x > d.x ? 1 : -1;
      k.draw += dt;
      if (k.draw < LAVA_BOW.draw) return;
      k.draw = 0;
      k.cd = LAVA_BOW.cd + (d.id % 5) * 0.12;
      loose(w, d, y);
      return;
    }
    if (!k.cd && dist < LAVA_BOW.r * bowReach(w) && dist > 40) k.draw = 0.001;
    return;
  }
  // the spear: a thrust at anything in reach
  if (k.cd || dist > sizeOf(d) * 0.42 + sizeOf(y) * 0.35 + LAVA_SPEAR.reach) return;
  k.cd = LAVA_SPEAR.cd;
  k.thrust = 1;
  d.dir = y.x > d.x ? 1 : -1;
  burnYeti(w, y, LAVA_SPEAR.hurt, d.x, d.y);
  w.sfx("whoosh", d.x, d.y, 0.8, 0.9);
  w.particles.burst(P.Ember, y.x, y.y, 12, 80, { z: sizeOf(y) * 0.5, vz: 50, g: 180, size: 3, max: 0.8, color: "#ffb03a" });
}

/** Fire goes straight through a Yeti's armour: it's hurt, and it catches. */
/** (also the lava siege engines' boulders + giant spears: lavaRoads.ts) */
export function burnYeti(w: World, y: Dino, hurt: number, fx: number, fy: number) {
  rememberAttack(w, y, fx, fy);
  // (their fire lore against the Yetis' frost armour: armsRace.ts)
  y.health -= hurt * fireVsYeti(w);
  emote(y, "🔥", 1);
  w.sfx("thunk", y.x, y.y, 0.8, 0.8);
  yetiBurnt(w);
  if (y.health <= 0) {
    yetiFell(w, y);
    // (and they burn its bow or spear where it fell: yetiArmoury.ts)
    if (inClan(w, y)) burnKit(w, y);
    downDino(w, y);
    return;
  }
  setAflame(w, y, "dino");
  // it turns on whoever stung it
  if (y.targetId === 0) y.targetId = nearestLava(w, fx, fy)?.id ?? 0;
}

function nearestLava(w: World, x: number, y: number) {
  let best: Dino | null = null;
  let bd = 200;
  for (const o of w.dinos) {
    if (!isLavaFolk(o) || Math.abs(o.x - x) > bd) continue;
    const dist = Math.hypot(o.x - x, o.y - y);
    if (dist < bd) {
      bd = dist;
      best = o;
    }
  }
  return best;
}

/* ------------------------------ their lava arrows ------------------------------ */

export interface WarArrow {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
  /** the Yeti it was shot at */
  foe: number;
}
const flights = new WeakMap<World, WarArrow[]>();
/** The Lava Monsters' arrows in the air (drawn like the king's). */
export const warArrows = (w: World): readonly WarArrow[] => flights.get(w) ?? [];

/** Let fly at the Yeti: fast and flat, led a little onto it. */
function loose(w: World, d: Dino, y: Dino) {
  const L = sizeOf(d);
  const from = { x: d.x + d.dir * L * 0.3, y: d.y - 2, z: L * 0.95 };
  const flight = Math.max(0.2, Math.hypot(y.x - from.x, y.y - from.y) / LAVA_BOW.speed);
  const tx = y.x + y.vx * flight * 0.9;
  const ty = y.y + y.vy * flight * 0.9;
  const tz = sizeOf(y) * 0.6;
  let list = flights.get(w);
  if (!list) flights.set(w, (list = []));
  list.push({
    x: from.x, y: from.y, z: from.z,
    vx: (tx - from.x) / flight, vy: (ty - from.y) / flight, vz: (tz - from.z + 0.5 * G * flight * flight) / flight,
    t: 0, foe: y.id,
  });
  w.sfx("whoosh", d.x, d.y, 0.6, 1.35);
}

/** Every frame (world-wide, from lavaBallsTick): the arrows in flight; each burns the Yeti it hits. */
export function warArrowsTick(w: World, dt: number) {
  const list = flights.get(w);
  if (!list?.length) return;
  const keep: WarArrow[] = [];
  for (const a of list) {
    a.t += dt;
    a.vz -= G * dt;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.z += a.vz * dt;
    if (w.inView(a.x, a.y, 60) && Math.floor(a.t * 30) % 2 === 0) w.particles.spawn(P.Ember, a.x, a.y, { z: a.z, vz: 6, size: 2, max: 0.35, color: "#ffb03a" });
    const y = w.dinoById(a.foe);
    if (y && yetiOk(y) && Math.hypot(y.x - a.x, y.y - a.y) < sizeOf(y) * 0.35 + 10 && a.z < sizeOf(y) * 1.2) {
      burnYeti(w, y, LAVA_BOW.hurt, a.x - a.vx * 0.2, a.y - a.vy * 0.2);
      w.particles.burst(P.Ember, a.x, a.y, 8, 50, { z: Math.max(8, a.z), vz: 40, g: 200, size: 3, max: 0.7, color: "#ffb03a" });
      continue;
    }
    if (a.z <= 0) {
      w.particles.burst(P.Ember, a.x, a.y, 4, 30, { z: 2, vz: 30, g: 200, size: 2.5, max: 0.5, color: "#ff8a2a" });
      continue;
    }
    if (a.t < 3) keep.push(a);
  }
  flights.set(w, keep);
}
