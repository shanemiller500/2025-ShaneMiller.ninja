/* ------------------------------------------------------------------ */
/*  Heroes: people earn a name for what they've done.                  */
/*                                                                     */
/*  Deeds are counted as they happen (the killing blow on a predator,  */
/*  an alpha or a dragon; fires put out; animals tamed; great finds in */
/*  the Deep). Enough of one kind of deed and the tribe starts calling */
/*  them by a title: "Ugg Raptorbane". A greater title replaces a      */
/*  lesser one, never the other way round. Heroes who fall are         */
/*  remembered by name.                                                */
/*                                                                     */
/*  Kept here (by person id), saved with the rest of purpose.ts. No    */
/*  dice are rolled.                                                   */
/* ------------------------------------------------------------------ */
import { sp } from "../data/species";
import { headline } from "./headlines";
import { say } from "./humans";
import type { Dino, Human } from "./types";
import type { World } from "./world";

export type Deed = "predator" | "alpha" | "dragon" | "fire" | "tame" | "deep" | "legend";

export interface TitleDef {
  id: string;
  title: string;
  icon: string;
  deed: Deed;
  /** how many of the deed it takes */
  need: number;
  /** what it's for (the card's tooltip, the Goals panel) */
  why: string;
}

/** Greatest first: a person carries the greatest title they've earned. */
export const TITLES: TitleDef[] = [
  { id: "legendary", title: "the Legendary", icon: "🌟", deed: "legend", need: 1, why: "Overcame a legendary beast" },
  { id: "dragonslayer", title: "Dragonslayer", icon: "🐉", deed: "dragon", need: 1, why: "Brought down a wild dragon" },
  { id: "alphabane", title: "Alphabane", icon: "👑", deed: "alpha", need: 1, why: "Felled an alpha" },
  { id: "beastmaster", title: "Beastmaster", icon: "🦕", deed: "tame", need: 3, why: "Tamed three animals" },
  { id: "deepfinder", title: "Deepfinder", icon: "💎", deed: "deep", need: 3, why: "Made three great finds in the Deep" },
  { id: "raptorbane", title: "Raptorbane", icon: "🦖", deed: "predator", need: 3, why: "Killed three predators" },
  { id: "firekeeper", title: "Firekeeper", icon: "🔥", deed: "fire", need: 40, why: "Put out a great deal of fire" },
];
export const TITLE_BY_ID: Record<string, TitleDef> = Object.fromEntries(TITLES.map((t) => [t.id, t]));

export interface HeroRec {
  title?: string;
  deeds: Partial<Record<Deed, number>>;
}
export interface FallenHero {
  name: string;
  title: string;
  day: number;
}
export interface HeroesSave {
  recs: [number, HeroRec][];
  fallen: FallenHero[];
}

export class Heroes {
  recs = new Map<number, HeroRec>();
  /** titled people who died (newest first) */
  fallen: FallenHero[] = [];

  rec(id: number): HeroRec {
    let r = this.recs.get(id);
    if (!r) this.recs.set(id, (r = { deeds: {} }));
    return r;
  }
  titleOf(id: number): TitleDef | null {
    const t = this.recs.get(id)?.title;
    return t ? TITLE_BY_ID[t] ?? null : null;
  }
  serialize(): HeroesSave {
    return { recs: Array.from(this.recs.entries()).filter(([, r]) => r.title || Object.keys(r.deeds).length), fallen: this.fallen.slice(0, 12) };
  }
  load(s: HeroesSave | undefined, w: World) {
    this.recs.clear();
    this.fallen = [];
    if (!s) return;
    const alive = new Set(w.humans.map((h) => h.id));
    for (const [id, r] of s.recs ?? []) if (alive.has(id) && r && typeof r === "object") this.recs.set(id, { title: r.title && TITLE_BY_ID[r.title] ? r.title : undefined, deeds: { ...(r.deeds ?? {}) } });
    this.fallen = (s.fallen ?? []).slice(0, 12);
  }
}

/** "Ugg Raptorbane" (or just "Ugg"). */
export function heroName(w: World, h: Pick<Human, "id" | "name">) {
  const t = w.purpose.heroes.titleOf(h.id);
  return t ? `${h.name} ${t.title}` : h.name;
}

const ours = (h: Human | null | undefined): h is Human => !!h && !h.stranger && !h.child && !h.captive;

/** Count a deed; maybe earn a title. */
export function creditDeed(w: World, h: Human | null | undefined, deed: Deed, n = 1) {
  if (!ours(h) || n <= 0) return;
  const heroes = w.purpose.heroes;
  const r = heroes.rec(h.id);
  r.deeds[deed] = (r.deeds[deed] ?? 0) + n;
  const rank = (id?: string) => (id ? TITLES.findIndex((t) => t.id === id) : TITLES.length);
  const earned = TITLES.find((t) => (r.deeds[t.deed] ?? 0) >= t.need);
  if (!earned || rank(earned.id) >= rank(r.title)) return;
  const before = r.title ? TITLE_BY_ID[r.title] : null;
  r.title = earned.id;
  say(h, before ? `They call me ${earned.title} now!` : `${earned.title}!`, 3);
  headline(w, earned.icon, before
    ? `${h.name} ${before.title} is now ${h.name} ${earned.title}! (${earned.why.toLowerCase()})`
    : `${h.name} has earned a name: ${h.name} ${earned.title}! (${earned.why.toLowerCase()})`, h.x, h.y);
  w.purpose.morale.bump("A new hero", "⭐", 4, 300);
}

/** Who landed the blow: the attacker if it was one of ours, else the person of ours nearest where it came from. */
export function blowFrom(w: World, attacker: { kind: string } | null | undefined, fx: number, fy: number, reach = 90): Human | null {
  if (attacker && attacker.kind === "human") return ours(attacker as Human) ? (attacker as Human) : null;
  if (attacker) return null;
  let best: Human | null = null;
  let bd = reach;
  for (const h of w.humans) {
    if (!ours(h)) continue;
    const d = Math.hypot(h.x - fx, h.y - fy);
    if (d < bd) {
      bd = d;
      best = h;
    }
  }
  return best;
}

/** A dinosaur went down to one of our people's blows (tribe.ts hitDino). */
export function creditKill(w: World, d: Dino, by: Human | null) {
  if (!by || d.owner) return;
  if (d.tier >= 2) creditDeed(w, by, "alpha");
  if (sp(d.species).diet !== "herbivore") creditDeed(w, by, "predator");
}

/** A titled hero died: the tribe mourns them by name (death.ts dies). */
export function heroFell(w: World, h: Human) {
  const heroes = w.purpose.heroes;
  const t = heroes.titleOf(h.id);
  heroes.recs.delete(h.id);
  if (!t) return false;
  heroes.fallen.unshift({ name: h.name, title: t.title, day: w.day });
  heroes.fallen.length = Math.min(heroes.fallen.length, 12);
  headline(w, "🕯️", `${h.name} ${t.title} has fallen. The tribe will remember them.`, h.x, h.y);
  w.purpose.morale.bump("Mourning a hero", "🕯️", -6, 600);
  return true;
}
