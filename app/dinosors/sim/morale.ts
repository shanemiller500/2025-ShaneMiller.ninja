/* ------------------------------------------------------------------ */
/*  Tribe morale: one number for how the whole tribe feels (0..100).   */
/*                                                                     */
/*  No per-person moods. Every couple of seconds the tribe's lot is    */
/*  looked over: food in the stores (and how varied), beds, warmth,    */
/*  people held captive, a raid going on, friends soaking at the hot   */
/*  springs (comfort alone tops out inside the steady band). On top of */
/*  that, the moments: a plate from the feast                          */
/*  table, a cup of wine, a dragon show, a festival, a victory lift it */
/*  for a while; a death, a lost fight or a burned building weigh on   */
/*  it for a while. Morale drifts toward where all that points.        */
/*                                                                     */
/*  What it does (gently): between 25 and 60 nothing changes. Above,   */
/*  a happy tribe works up to 10% faster and stands its ground a       */
/*  little longer; below 25, a miserable one is up to 10% slower and a */
/*  little quicker to run.                                             */
/*                                                                     */
/*  Counts the world already keeps (deaths, raids won) are watched for */
/*  changes, so most moments need no hook in the code that makes them. */
/*  No dice are rolled.                                                */
/* ------------------------------------------------------------------ */
import { springWarmth } from "./hotSprings";
import { museumFactors } from "./museum";
import type { Human } from "./types";
import type { World } from "./world";

export const MORALE = {
  /** where it settles with nothing good or bad going on */
  base: 50,
  /** seconds between looks */
  every: 2,
  /** share of the gap to the target closed per look (a ~40 s drift) */
  drift: 0.05,
  /** work speed at 0 and at 100 morale (1 at 50) */
  workLow: 0.9,
  workHigh: 1.1,
  /** seconds of courage added (or taken) at 100 (or 0) morale */
  courage: 1,
  /** everyday comfort (food, beds, warmth…) can lift morale this far at most: above the steady band takes real moments */
  comfortCap: 9,
  /** one kind of moment never moves morale more than this */
  bumpCap: 20,
  /** inside this band the tribe works + fights exactly as normal */
  steadyLow: 25,
  steadyHigh: 60,
} as const;

/** Something steady weighing on morale right now (for the Goals panel). */
export interface MoraleFactor {
  why: string;
  icon: string;
  amt: number;
}
/** A moment whose effect fades: `t` seconds left. */
export interface MoraleBump extends MoraleFactor {
  t: number;
}
export interface MoraleSave {
  value: number;
  bumps: MoraleBump[];
  lost: number;
  raids: number;
}

const FOODS = ["cooked", "fish", "berries", "crop", "flour", "meat"] as const;

export const ourPeople = (w: World) => w.humans.filter((h) => !h.stranger);
const heldAway = (h: Human) => !!h.captive || !!h.hung || !!h.yetiHeld || !!h.yetiThrall;

export function moodOf(v: number): { label: string; icon: string } {
  return v < 25 ? { label: "Miserable", icon: "😞" } : v < 45 ? { label: "Low", icon: "😕" } : v < 60 ? { label: "Steady", icon: "🙂" } : v < 80 ? { label: "Happy", icon: "😀" } : { label: "Joyful", icon: "🤩" };
}

export class Morale {
  value: number = MORALE.base;
  target: number = MORALE.base;
  factors: MoraleFactor[] = [];
  bumps: MoraleBump[] = [];
  private t = 0;
  /** last seen counts (-1 = not looked yet: the first look only takes note) */
  private lost = -1;
  private raids = -1;

  /** A moment: lifts (amt > 0) or weighs on (amt < 0) morale for `dur` seconds, fading out. Same `why` adds up, capped. */
  bump(why: string, icon: string, amt: number, dur = 240) {
    const b = this.bumps.find((x) => x.why === why);
    if (b) {
      b.amt = Math.max(-MORALE.bumpCap, Math.min(MORALE.bumpCap, b.amt + amt));
      b.t = Math.max(b.t, dur);
      return;
    }
    this.bumps.push({ why, icon, amt: Math.max(-MORALE.bumpCap, Math.min(MORALE.bumpCap, amt)), t: dur });
  }

  /** -1 (miserable) … 0 (anywhere in the steady band) … +1 (joyful). */
  lean() {
    const v = this.value;
    return v < MORALE.steadyLow ? (v - MORALE.steadyLow) / MORALE.steadyLow : v > MORALE.steadyHigh ? (v - MORALE.steadyHigh) / (100 - MORALE.steadyHigh) : 0;
  }
  /** Work speed multiplier, 0.9 … 1 (steady) … 1.1. */
  workMul() {
    const l = this.lean();
    return 1 + l * (l < 0 ? 1 - MORALE.workLow : MORALE.workHigh - 1);
  }
  /** Seconds of nerve added to (or taken from) a band sizing up a fight, -1 … +1. */
  courage() {
    return this.lean() * MORALE.courage;
  }

  update(w: World, dt: number) {
    this.t -= dt;
    if (this.t > 0) return;
    const step = MORALE.every - this.t;
    this.t = MORALE.every;
    this.watch(w);
    this.factors = steadyFactors(w);
    for (const b of this.bumps) b.t -= step;
    this.bumps = this.bumps.filter((b) => b.t > 0);
    // a moment's effect fades over its last minute
    const fade = (b: MoraleBump) => b.amt * Math.min(1, b.t / 60);
    const sum = this.factors.reduce((s, f) => s + f.amt, 0) + this.bumps.reduce((s, b) => s + fade(b), 0);
    this.target = Math.max(0, Math.min(100, MORALE.base + sum));
    this.value = Math.max(0, Math.min(100, this.value + (this.target - this.value) * Math.min(1, MORALE.drift * (step / MORALE.every))));
  }

  /** Counts the world keeps: a death since the last look, a raid won. */
  private watch(w: World) {
    const lost = w.tribe.lost ?? 0;
    const raids = w.tribe.raidsWon;
    if (this.lost >= 0 && lost > this.lost) this.bump("Mourning", "🕊️", -8 * (lost - this.lost), 600);
    if (this.raids >= 0 && raids > this.raids) this.bump("Victory!", "🛡️", 8 * (raids - this.raids), 480);
    this.lost = lost;
    this.raids = raids;
  }

  serialize(): MoraleSave {
    const r = (n: number) => Math.round(n * 10) / 10;
    return { value: r(this.value), bumps: this.bumps.map((b) => ({ ...b, amt: r(b.amt), t: Math.round(b.t) })), lost: this.lost, raids: this.raids };
  }
  load(s: MoraleSave | undefined) {
    if (!s) return;
    if (Number.isFinite(s.value)) this.value = this.target = Math.max(0, Math.min(100, s.value));
    this.bumps = (s.bumps ?? []).filter((b) => b && Number.isFinite(b.amt) && Number.isFinite(b.t)).slice(0, 24);
    this.lost = Number.isFinite(s.lost) ? s.lost : -1;
    this.raids = Number.isFinite(s.raids) ? s.raids : -1;
  }
}

/** What's weighing on (or lifting) the tribe right now. */
export function steadyFactors(w: World): MoraleFactor[] {
  const out: MoraleFactor[] = [];
  const people = ourPeople(w);
  if (!people.length) return out;
  const stock = w.camp.stock;
  // food: how much there is per person, and how varied
  const per = w.tribe.foodTotal(w) / people.length;
  if (per < 1) out.push({ why: "Hungry: the stores are nearly empty", icon: "🍂", amt: -12 });
  else if (per < 3) out.push({ why: "Food is running short", icon: "🥣", amt: -4 });
  else if (per >= 8) out.push({ why: "Full food stores", icon: "🍖", amt: 5 });
  const kinds = FOODS.filter((f) => (stock[f] ?? 0) > 0).length;
  if (kinds >= 4) out.push({ why: `Plenty of choice (${kinds} kinds of food)`, icon: "🧺", amt: 5 });
  else if (kinds >= 3) out.push({ why: "A varied diet", icon: "🧺", amt: 2 });
  const starving = people.filter((h) => h.hunger > 0.8).length;
  if (starving >= Math.max(2, people.length * 0.25)) out.push({ why: "People going hungry", icon: "😣", amt: -6 });
  // beds
  const beds = w.tribe.capacity(w);
  if (people.length > beds) out.push({ why: `Not enough beds (${people.length} people, ${beds} beds)`, icon: "🛏️", amt: -Math.min(10, 2 + (people.length - beds) * 2) });
  else if (people.length >= 4) out.push({ why: "A bed for everyone", icon: "🏠", amt: 3 });
  // warmth
  const out2 = people.filter((h) => !heldAway(h));
  const warmth = out2.length ? out2.reduce((s, h) => s + (h.warmth ?? 1), 0) / out2.length : 1;
  if (warmth < 0.35) out.push({ why: "Freezing cold", icon: "🥶", amt: -10 });
  else if (warmth < 0.55) out.push({ why: "Cold", icon: "❄️", amt: -4 });
  // people taken
  const held = people.filter(heldAway).length;
  if (held) out.push({ why: `${held} of ours held captive`, icon: "⛓️", amt: -Math.min(12, held * 4) });
  // under attack
  if (w.tribe.raid) out.push({ why: "Under attack", icon: "⚔️", amt: -4 });
  // a soak at the hot springs
  const soaking = out2.filter((h) => (h.state === "sitFire" || h.state === "relax") && springWarmth(w, h.x, h.y) > 0.3).length;
  if (soaking) out.push({ why: "Soaking at the hot springs", icon: "♨️", amt: Math.min(4, soaking) });
  // wine in the cellar for the evening fire
  if ((stock.wine ?? 0) >= 3) out.push({ why: "Wine in the cellar", icon: "🍷", amt: 2 });
  // comfort keeps a tribe steady; joy (festivals, shows, victories) is what makes it happy
  const lift = out.reduce((s, f) => s + Math.max(0, f.amt), 0);
  if (lift > MORALE.comfortCap) for (const f of out) if (f.amt > 0) f.amt = Math.round((f.amt * MORALE.comfortCap) / lift * 10) / 10;
  // pride, not comfort (so outside the cap): the Trophy Hall (museum.ts), Old Scarhorn won over or beaten (legends.ts)
  out.push(...museumFactors(w));
  if (w.discovery.legends.has("oldScarhorn")) out.push({ why: "The tale of Old Scarhorn", icon: "🦕", amt: 3 });
  return out;
}
