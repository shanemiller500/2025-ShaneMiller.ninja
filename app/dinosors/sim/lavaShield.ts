/* ------------------------------------------------------------------ */
/*  Lava-stone shields (the Lava Kingdom's spearmen).                  */
/*                                                                     */
/*   • A spearman of a Lava Kingdom without a shield goes to have one  */
/*     made: at the realm's Lava Forge once it stands (lavaRealm.ts),  */
/*     else poured from the lava at the foot of the cone. A couple at  */
/*     a time, a few seconds each.                                     */
/*   • A shield turns aside spears, arrows, thrown ice and giant       */
/*     icicles: each blow knocks some of it away (SHIELD_HITS in all,  */
/*     heavier blows cost more), and the one that's too much for it    */
/*     shatters it. The blow it breaks on is still stopped. Water is   */
/*     not a blow: a shield does nothing against a soaking.            */
/*   • A giant icicle that hits a shield stops there: the ones behind  */
/*     the shield are spared (iceSiege.ts).                            */
/*                                                                     */
/*  Shields aren't saved: after a load they're simply forged again.    */
/* ------------------------------------------------------------------ */
import { kingdomSeat } from "./kingdomSeat";
import { emote, setState, sizeOf } from "./dinos";
import { isLavaFolk } from "./lavaFolk";
import { realmOf } from "./lavaKingdom";
import { lavaRealms, realmBuilt } from "./lavaRealm";
import { armOf } from "./lavaWar";
import { armorBlock } from "./lavaArmor";
import { P } from "./particles";
import type { Dino } from "./types";
import type { World } from "./world";

/** How much a fresh shield can take before it breaks. */
export const SHIELD_HITS = 4;
/** What each kind of blow knocks off it. */
export const SHIELD_COST = { arrow: 1, spear: 1, ice: 2, icicle: 3 } as const;
export type Blow = keyof typeof SHIELD_COST;
/** Seconds at the forge (or the lava) to have one made. */
export const FORGE_TIME = 6;
/** At most this many having shields made at once, per kingdom. */
export const SMITHS = 2;

interface Job {
  vi: number;
  /** when it got there (elapsed s), or 0 on its way */
  at: number;
  seen: number;
}
const jobs = new WeakMap<World, Map<number, Job>>();
const jobsOf = (w: World) => {
  let m = jobs.get(w);
  if (!m) jobs.set(w, (m = new Map()));
  return m;
};
/** When it last took a blow on its shield (for the art's flash). */
const struck = new WeakMap<Dino, number>();

export const hasShield = (d: Dino) => (d.lavaShield ?? 0) > 0;

/** For the art: how much shield is left (0..1, 0 = none) and how fresh the last blow on it is (1 just now … 0). */
export function shieldPose(w: World, d: Dino): { left: number; hit: number } {
  const left = Math.max(0, Math.min(1, (d.lavaShield ?? 0) / SHIELD_HITS));
  const t = struck.get(d);
  return { left, hit: t === undefined ? 0 : Math.max(0, 1 - (w.elapsed - t) / 0.35) };
}

/** Where its kingdom makes shields: at the forge's anvil, or else in the lava at the cone's foot. */
function forgeSpot(w: World, vi: number) {
  const r = lavaRealms(w).find((x) => x.vi === vi);
  const i = r ? r.pieces.findIndex((p, k) => p.kind === "forge" && realmBuilt(r, k) >= 1) : -1;
  if (r && i >= 0) return { x: r.pieces[i].x - 40, y: r.pieces[i].y + 28, forge: true };
  const v = kingdomSeat(w, vi);
  return { x: v.x - 90, y: v.y + 190, forge: false };
}

/**
 * Its brain (from lavaThink, at peace): a spearman of a kingdom with no shield goes and has one made.
 * True = it's busy with that.
 */
export function shieldThink(w: World, d: Dino): boolean {
  const m = jobsOf(w);
  let job = m.get(d.id);
  if (hasShield(d) || d.lavaKing || armOf(d) !== "spear" || d.under) {
    if (job) m.delete(d.id);
    return false;
  }
  const r = realmOf(w, d);
  if (!r) {
    if (job) m.delete(d.id);
    return false;
  }
  if (!job) {
    // (only a couple at a time: the rest wait their turn)
    let busy = 0;
    m.forEach((j, id) => {
      if (w.elapsed - j.seen > 12 || !w.dinoById(id)) m.delete(id);
      else if (j.vi === r.vi) busy++;
    });
    if (busy >= SMITHS) return false;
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
  d.dir = spot.x + 40 > d.x ? 1 : -1;
  if (w.inView(d.x, d.y, 120)) w.particles.burst(P.Spark, x + d.dir * 14, y - 10, 3, 50, { z: 16, vz: 40, g: 200, size: 2, max: 0.4, color: "#ffd04a" });
  if (w.elapsed - job.at < FORGE_TIME) return true;
  d.lavaShield = SHIELD_HITS;
  m.delete(d.id);
  emote(d, "🛡️", 2);
  w.sfx("thunk", d.x, d.y, 0.6, 1.3);
  if (!w.flags.has("lavaShields")) {
    w.flags.add("lavaShields");
    w.toast("🛡️", `LAVA-STONE SHIELDS! The Lava Kingdom's spearmen are ${spot.forge ? "forging" : "pouring"} shields of black lava stone. A shield turns aside several spears, arrows and blocks of ice before it breaks (even a giant icicle, if it's fresh). Water still gets through!`, d.x, d.y);
  }
  return true;
}

/**
 * A blow coming at a Lava Monster (from fx, fy): its shield takes it, if it has one. True = stopped (nothing
 * else happens to it). The blow that's too much for the shield breaks it, but is stopped all the same.
 */
export function shieldBlock(w: World, d: Dino, blow: Blow, fx: number, fy: number): boolean {
  if (!isLavaFolk(d) || d.health <= 0) return false;
  // (no shield: its lava suit or helmet takes it, if it has them: lavaArmor.ts)
  if (!hasShield(d)) return armorBlock(w, d, blow, fx, fy);
  d.lavaShield = (d.lavaShield ?? 0) - SHIELD_COST[blow];
  struck.set(d, w.elapsed);
  // (it turns its shield to meet it)
  if (Math.abs(fx - d.x) > 2) d.dir = fx > d.x ? 1 : -1;
  const z = sizeOf(d) * 0.5;
  const sx = d.x + d.dir * sizeOf(d) * 0.3;
  if (d.lavaShield <= 0) {
    d.lavaShield = 0;
    w.particles.burst(P.Rock, sx, d.y, 10, 90, { z, vz: 80, g: 240, size: 4, max: 0.9, color: "#2b2126" });
    w.particles.burst(P.Ember, sx, d.y, 8, 70, { z, size: 3, max: 0.6, color: "#ff9a3a" });
    w.sfx("crack", d.x, d.y, 0.8, 0.9);
    emote(d, "💢", 1.6);
    if (!w.flags.has("lavaShieldBroke") && w.inView(d.x, d.y, 300)) {
      w.flags.add("lavaShieldBroke");
      w.toast("💥", "A lava-stone shield shattered! It took several blows first. The Lava Monster will go back to the forge for a new one.", d.x, d.y);
    }
  } else {
    w.particles.burst(P.Spark, sx, d.y, 8, 80, { z, vz: 50, g: 200, size: 3, max: 0.5, color: blow === "spear" || blow === "arrow" ? "#ffd27a" : "#d9f4ff" });
    w.sfx("thunk", d.x, d.y, 0.8, 0.8);
  }
  return true;
}
