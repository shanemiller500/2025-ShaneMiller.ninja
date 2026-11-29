/* ------------------------------------------------------------------ */
/*  Hideouts: a creature tucked away out of sight, out of reach.       */
/*                                                                     */
/*  Lava Monsters asleep inside their fortress, or lying in wait in a  */
/*  lava spout (lavaHome.ts); Yetis hidden up in the trees, waiting to */
/*  spring an ambush (yetiAmbush.ts). While tucked away a creature is  */
/*  `under` (not drawn, not targeted, its brain off): the hideout's    */
/*  own once-a-second tick brings it back out. They still count as     */
/*  members of their kingdom or clan while they're tucked away.        */
/*  Not saved: a load brings everyone back out (world.ts clears        */
/*  `under` for anything that isn't down the mine).                    */
/* ------------------------------------------------------------------ */
import { setState } from "./dinos";
import type { Dino } from "./types";
import type { World } from "./world";

export type HideKind = "sleep" | "spout" | "tree";
export interface Hideout {
  kind: HideKind;
  /** where it went in (and comes back out) */
  x: number;
  y: number;
  /** which spout / tree (its index), or which volcano for a sleeper */
  at: number;
  since: number;
}

const hidden = new WeakMap<World, Map<Dino, Hideout>>();
const of = (w: World) => {
  let m = hidden.get(w);
  if (!m) hidden.set(w, (m = new Map()));
  return m;
};

/** Tucked away (asleep inside, or lying in wait). */
export const isTucked = (w: World, d: Dino) => of(w).has(d);
export const hideoutOf = (w: World, d: Dino) => of(w).get(d) ?? null;
/** Everyone tucked away (dropping any who are gone from the world, or were brought out by something else). */
export function tucked(w: World): [Dino, Hideout][] {
  const m = of(w);
  const out: [Dino, Hideout][] = [];
  m.forEach((h, d) => {
    if (!w.dinos.includes(d) || !d.under) m.delete(d);
    else out.push([d, h]);
  });
  return out;
}

/** Tuck it away at (x, y). */
export function tuck(w: World, d: Dino, kind: HideKind, x: number, y: number, at: number) {
  if (d.under) return;
  d.under = true;
  d.vx = d.vy = 0;
  d.x = x;
  d.y = y;
  of(w).set(d, { kind, x, y, at, since: w.elapsed });
}

/** Bring it back out where it went in (a little to one side). */
export function untuck(w: World, d: Dino, dx = 0, dy = 0) {
  const h = of(w).get(d);
  of(w).delete(d);
  if (!h) return;
  d.under = false;
  d.x = h.x + dx;
  d.y = h.y + dy;
  d.think = 0;
  setState(d, "idle", d.x, d.y);
}
