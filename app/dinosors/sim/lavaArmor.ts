/* ------------------------------------------------------------------ */
/*  Lava armour: suits + helmets for the Lava Kingdom.                 */
/*                                                                     */
/*   • Every subject of a kingdom goes to have a LAVA SUIT (obsidian    */
/*     plate over its molten body, gold-riveted, glowing at the seams) */
/*     and a HELMET (horned, a slit for its eyes) made: at the realm's  */
/*     Lava Forge once it stands, else poured at the foot of the cone. */
/*     A couple at a time. The king has a suit made too (his crown is   */
/*     his helmet).                                                     */
/*   • They take a LOT before they break: every spear, arrow, block of  */
/*     ice or giant icicle that gets past the shield (lavaShield.ts)    */
/*     knocks a little off. The helmet takes what comes from above      */
/*     (arrows, thrown ice), the suit the rest. One gone, the other     */
/*     takes it all; both gone, the blows land as before.              */
/*   • They keep the heat in: armoured, a Lava Monster cools off far    */
/*     slower in the snow, the rain and away from home, and water,      */
/*     snow + ice cool it less (though a soaking wears the suit down).  */
/*     So it can stay out a lot longer before it has to go back to the  */
/*     lava.                                                           */
/*   • Worn right down (or broken), it goes back for new.              */
/*  Not saved: after a load they're simply made again. No world dice.   */
/* ------------------------------------------------------------------ */
import { kingdomSeat } from "./kingdomSeat";
import { emote, setState, sizeOf } from "./dinos";
import { isLavaFolk } from "./lavaFolk";
import { realmOf } from "./lavaKingdom";
import { lavaRealms, realmBuilt, realmSite } from "./lavaRealm";
import { P } from "./particles";
import type { Dino } from "./types";
import type { World } from "./world";

/** How much a fresh suit / helmet can take (a lava-stone shield takes 4). */
export const SUIT_HP = 14;
export const HELM_HP = 7;
/** What each kind of blow knocks off (as a shield). */
export const ARMOR_COST = { arrow: 1, spear: 1, ice: 2, icicle: 3 } as const;
export type ArmorBlow = keyof typeof ARMOR_COST;
/** How fast it loses heat wearing each (1 = as bare). */
export const SUIT_COLD = 0.5;
export const HELM_COLD = 0.8;
/** A soaking wears a suit down: this much of it per unit of cold that lands. */
const SOAK_WEAR = 5;
/** Go back for new once a suit is down to this share. */
const REFIT = 0.3;
/** Seconds at the forge for a suit + helmet. */
export const FORGE_TIME = 9;
/** At most this many being fitted at once, per kingdom. */
export const ARMORERS = 3;

interface Job {
  vi: number;
  at: number;
  seen: number;
}
const jobs = new WeakMap<World, Map<number, Job>>();
const jobsOf = (w: World) => {
  let m = jobs.get(w);
  if (!m) jobs.set(w, (m = new Map()));
  return m;
};
const struck = new WeakMap<Dino, number>();

export const hasSuit = (d: Dino) => (d.lavaSuit ?? 0) > 0;
/** Fit to go out (on the fire road, on a march): a lava suit on, and not worn down to the point of needing a new one. */
export const suitedToGo = (d: Dino) => (d.lavaSuit ?? 0) > SUIT_HP * REFIT;
export const hasHelm = (d: Dino) => (d.lavaHelm ?? 0) > 0;

/** For the art: how much suit + helmet are left (0..1, 0 = none), and how fresh the last blow on them is (1 … 0). */
export function armorPose(w: World, d: Dino): { suit: number; helm: number; hit: number } {
  const t = struck.get(d);
  return {
    suit: Math.max(0, Math.min(1, (d.lavaSuit ?? 0) / SUIT_HP)),
    helm: Math.max(0, Math.min(1, (d.lavaHelm ?? 0) / HELM_HP)),
    hit: t === undefined ? 0 : Math.max(0, 1 - (w.elapsed - t) / 0.35),
  };
}

/** How fast it loses heat right now (1 = bare; the suit + helmet keep it in). */
export function armorCold(d: Dino) {
  return (hasSuit(d) ? SUIT_COLD : 1) * (hasHelm(d) ? HELM_COLD : 1);
}

/** Where its kingdom makes armour: by the forge, or else in the lava at the cone's foot (the other side from the shields). */
function forgeSpot(w: World, vi: number) {
  const r = lavaRealms(w).find((x) => x.vi === vi);
  const i = r ? r.pieces.findIndex((p, k) => p.kind === "forge" && realmBuilt(r, k) >= 1) : -1;
  if (r && i >= 0) return { x: r.pieces[i].x + 46, y: r.pieces[i].y + 30, forge: true };
  const v = kingdomSeat(w, vi);
  return { x: v.x + 90, y: v.y + 190, forge: false };
}

const needs = (d: Dino) => (d.lavaSuit ?? 0) <= SUIT_HP * REFIT || (!d.lavaKing && !hasHelm(d));

/**
 * Its brain (from lavaThink, at peace): a kingdom's Lava Monster without its armour (or with it worn right down)
 * goes and has a suit + helmet made. True = busy with that.
 */
export function armorThink(w: World, d: Dino): boolean {
  const m = jobsOf(w);
  let job = m.get(d.id);
  if (!needs(d) || d.under) {
    if (job) m.delete(d.id);
    return false;
  }
  const r = realmOf(w, d);
  if (!r) {
    if (job) m.delete(d.id);
    return false;
  }
  // (the king keeps his throne: his subjects bring his to him, kingArmor)
  if (d.lavaKing) return false;
  // (the realm's builders + smith, one in three, finish the realm first: they don't go out on the road anyway)
  const rl = lavaRealms(w).find((x) => x.vi === r.vi);
  if (d.id % 3 === 0 && rl && realmSite(rl)) {
    if (job) m.delete(d.id);
    return false;
  }
  if (!job) {
    let busy = 0;
    m.forEach((j, id) => {
      if (w.elapsed - j.seen > 12 || !w.dinoById(id)) m.delete(id);
      else if (j.vi === r.vi) busy++;
    });
    if (busy >= ARMORERS) return false;
    job = { vi: r.vi, at: 0, seen: w.elapsed };
    m.set(d.id, job);
  }
  job.seen = w.elapsed;
  const spot = forgeSpot(w, r.vi);
  const x = spot.x + ((d.id % 3) - 1) * 26;
  const y = spot.y + ((d.id >> 1) % 2) * 18;
  if (Math.hypot(d.x - x, d.y - y) > 18) {
    job.at = 0;
    if (d.state !== "wander" || Math.hypot(d.tx - x, d.ty - y) > 8) setState(d, "wander", x, y);
    return true;
  }
  if (d.state !== "idle") setState(d, "idle", d.x, d.y);
  if (!job.at) job.at = w.elapsed;
  d.dir = spot.x - 46 > d.x ? 1 : -1;
  if (w.inView(d.x, d.y, 120)) {
    w.particles.burst(P.Spark, d.x, d.y - 10, 3, 50, { z: sizeOf(d) * 0.6, vz: 40, g: 200, size: 2, max: 0.4, color: "#ffd04a" });
    if (Math.floor(w.elapsed * 2) % 3 === 0) w.particles.burst(P.Ember, d.x, d.y, 2, 30, { z: sizeOf(d) * 0.4, vz: 30, size: 2.5, max: 0.5, color: "#ff8a2a" });
  }
  if (w.elapsed - job.at < FORGE_TIME) return true;
  d.lavaSuit = SUIT_HP;
  d.lavaHelm = HELM_HP;
  m.delete(d.id);
  emote(d, "🪖", 2);
  w.sfx("thunk", d.x, d.y, 0.6, 1.1);
  if (!w.flags.has("lavaArmor")) {
    w.flags.add("lavaArmor");
    w.toast("🪖", `LAVA ARMOUR! The Lava Kingdom is ${spot.forge ? "forging" : "pouring"} suits of obsidian plate and horned helmets for its people. They take a LOT of blows before they break, and they keep the heat in: armoured Lava Monsters can stay out in the cold (and the rain) far longer, and water, snow and ice cool them less (though a soaking wears the suit down).`, d.x, d.y);
  }
  return true;
}

/**
 * A blow coming at a Lava Monster from (fx, fy) that got past its shield (lavaShield.shieldBlock): its helmet or
 * suit takes it, if it has one. True = stopped. The blow that breaks a piece is still stopped.
 */
export function armorBlock(w: World, d: Dino, blow: ArmorBlow, fx: number, fy: number): boolean {
  if (!isLavaFolk(d) || d.health <= 0 || (!hasSuit(d) && !hasHelm(d))) return false;
  // (from above: the helmet; the rest: the suit; whichever's left if the other's gone)
  const high = blow === "arrow" || blow === "ice";
  const helm = high ? hasHelm(d) : !hasSuit(d);
  const cost = ARMOR_COST[blow];
  if (helm) d.lavaHelm = Math.max(0, (d.lavaHelm ?? 0) - cost);
  else d.lavaSuit = Math.max(0, (d.lavaSuit ?? 0) - cost);
  struck.set(d, w.elapsed);
  const L = sizeOf(d);
  const z = helm ? L * 1.15 : L * 0.6;
  if ((helm ? d.lavaHelm : d.lavaSuit) === 0) {
    w.particles.burst(P.Rock, d.x, d.y, 12, 100, { z, vz: 90, g: 240, size: 4, max: 0.9, color: "#1e1620" });
    w.particles.burst(P.Ember, d.x, d.y, 10, 70, { z, size: 3, max: 0.6, color: "#ff9a3a" });
    w.sfx("crack", d.x, d.y, 0.9, helm ? 1.1 : 0.8);
    emote(d, "💢", 1.6);
    const key = helm ? "lavaHelmBroke" : "lavaSuitBroke";
    if (!w.flags.has(key) && w.inView(d.x, d.y, 300)) {
      w.flags.add(key);
      w.toast("💥", helm ? "A Lava Monster's helmet shattered! It took a lot of hits first." : "A suit of lava armour broke apart! It took a great many blows. Without it, that Lava Monster will cool much faster: it'll go back to the forge for a new one.", d.x, d.y);
    }
  } else {
    w.particles.burst(P.Spark, d.x + (fx > d.x ? 1 : -1) * L * 0.25, d.y, 8, 80, { z, vz: 50, g: 200, size: 3, max: 0.5, color: blow === "spear" || blow === "arrow" ? "#ffd27a" : "#d9f4ff" });
    w.sfx("thunk", d.x, d.y, 0.7, 0.75);
  }
  return true;
}

/** Cold landing on it (lavaFolk.coolLava): the armour takes some of it, and a soaking wears the suit. Returns what gets through. */
export function armorSoak(w: World, d: Dino, amt: number): number {
  if (!hasSuit(d) && !hasHelm(d)) return amt;
  const through = amt * armorCold(d) * 1.2;
  if (hasSuit(d)) {
    d.lavaSuit = Math.max(0, (d.lavaSuit ?? 0) - amt * SOAK_WEAR);
    if (!hasSuit(d)) {
      w.particles.burst(P.Steam, d.x, d.y, 10, 50, { z: sizeOf(d) * 0.6, vz: 50, size: 14, max: 1.3, color: "rgba(235,235,235,0.75)" });
      w.sfx("crack", d.x, d.y, 0.8, 0.8);
    }
  }
  return Math.min(amt, through);
}

/** Worn out or broken, the king's new suit comes to him this long after (s). */
export const KING_REFIT = 60;
const kingWait = new WeakMap<Dino, number>();
/** The king's suit (from lavaKing.kingRule): he has one from his crowning; worn out, a new one's brought to his throne. */
export function kingArmor(w: World, d: Dino) {
  if (!d.lavaKing || (d.lavaSuit ?? 0) > SUIT_HP * REFIT) {
    kingWait.delete(d);
    return;
  }
  // (crowned just now, never fitted: at once)
  if (d.lavaSuit === undefined) {
    d.lavaSuit = SUIT_HP;
    return;
  }
  const at = kingWait.get(d);
  if (at === undefined) kingWait.set(d, w.elapsed + KING_REFIT);
  else if (w.elapsed >= at) {
    d.lavaSuit = SUIT_HP;
    kingWait.delete(d);
    emote(d, "🪖", 2);
    w.sfx("thunk", d.x, d.y, 0.6, 1);
  }
}
