/* ------------------------------------------------------------------ */
/*  Ways through the mountains: the passes over each mountain range    */
/*  and the valleys through the Great Peaks, and who knows them.        */
/*                                                                     */
/*  Each people learns the ways it has found: our people, the orcs,     */
/*  the Snow People and the rest. Someone who comes near a pass or      */
/*  valley, or walks through it, learns it for everyone of their        */
/*  people, and it's remembered for good (a world flag, so it saves).  */
/*                                                                     */
/*  Someone whose way is blocked by mountains (no path, or not getting */
/*  anywhere) doesn't keep pushing against the rock. They take the     */
/*  best way through that they know. Knowing none yet, they go and     */
/*  look for one: they head for the nearest gap on their side and      */
/*  learn it when they get there. Knowing several, they use whichever  */
/*  suits the trip, so different trips can take different passes.    */
/*  Through one pass and still blocked (a range, then the peaks), they */
/*  plan the next leg the same way.                                    */
/* ------------------------------------------------------------------ */
import { RANGES, VALLEYS } from "./terrain";
import { MAP_H, MAP_W, T, TILE, type Brute, type Human } from "./types";
import type { World } from "./world";

/** The ways through for this world: each waypoint moved onto the nearest open ground (the rock is ragged). */
const fitted = new WeakMap<World, WayThrough[]>();
export function waysFor(w: World): WayThrough[] {
  let list = fitted.get(w);
  if (list) return list;
  const open = (x: number, y: number) => w.nav.passable("dino", x, y) && !isRock(w.terrain.tileAt(x, y));
  list = waysThrough().map((wt) => ({
    ...wt,
    pts: wt.pts.map((p) => {
      if (open(p.x, p.y)) return p;
      for (let r = 1; r <= 5; r++)
        for (let k = 0; k < 8 * r; k++) {
          const a = (k / (8 * r)) * Math.PI * 2;
          const x = p.x + Math.cos(a) * r * TILE;
          const y = p.y + Math.sin(a) * r * TILE;
          if (open(x, y)) return { x, y };
        }
      return p;
    }),
  }));
  fitted.set(w, list);
  return list;
}

export interface WayThrough {
  id: string;
  name: string;
  /** the way, end to end (px): off the slopes on one side, through, off them on the other */
  pts: { x: number; y: number }[];
  len: number;
}

/** How close (px) someone must come to a way through to find it. */
export const SPOT_R = 6 * TILE;
/** A waypoint on the way counts as reached this close (px). */
const REACHED = 1.4 * TILE;
/** Gave up on a trip that's taken this long (s): plan again. */
const TRIP_MAX = 240;
/** Not getting any nearer for this long (s) counts as stuck. */
const STUCK_FOR = 4;
/** At most one new plan per mover this often (s). */
const REPLAN = 3;

const VALLEY_NAMES = ["the Great Peaks' west pass", "the Great Peaks' south valley", "the monks' path"];

let cache: WayThrough[] | null = null;
/** Every way through the mountains (the same for every world: it's the terrain's own plan). */
export function waysThrough(): WayThrough[] {
  if (cache) return cache;
  const px = ([x, y]: [number, number]) => ({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE });
  const out: WayThrough[] = [];
  for (const r of RANGES) {
    for (const p of r.passes) {
      const a = px(p.pts[0]);
      const b = px(p.pts[p.pts.length - 1]);
      // (each end a few tiles further out, clear of the slopes)
      const ux = (b.x - a.x) / (Math.hypot(b.x - a.x, b.y - a.y) || 1);
      const uy = (b.y - a.y) / (Math.hypot(b.x - a.x, b.y - a.y) || 1);
      const ends = [
        { x: a.x - ux * 3 * TILE, y: a.y - uy * 3 * TILE },
        ...p.pts.slice(1, -1).map(px),
        { x: b.x + ux * 3 * TILE, y: b.y + uy * 3 * TILE },
      ];
      out.push(way(`${r.id}:${p.name}`, `${p.name} (${r.name})`, ends));
    }
  }
  VALLEYS.forEach((v, i) => out.push(way(`peaks:${i}`, VALLEY_NAMES[i] ?? `a valley through the Great Peaks`, v.pts.map(px))));
  return (cache = out.map((o) => ({ ...o, pts: o.pts.map((p) => ({ x: clamp(p.x, TILE, (MAP_W - 1) * TILE), y: clamp(p.y, TILE, (MAP_H - 1) * TILE) })) })));
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function way(id: string, name: string, pts: { x: number; y: number }[]): WayThrough {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return { id, name, pts, len };
}

/* ------------------------------ who knows what ------------------------------ */

/** Which people someone belongs to, for what they know of the ways through. */
export function folkOf(e: Human | Brute): string {
  if (e.kind === "human") return e.stranger ? "strangers" : "tribe";
  if (e.orc) return "orcs";
  if (e.snow) return "snow";
  if (e.sand) return "sand";
  if (e.tree) return "tree";
  if (e.sea) return "sea";
  return "clans";
}
const flagOf = (folk: string, id: string) => `passKnown:${folk}:${id}`;
export const knowsWay = (w: World, folk: string, id: string) => w.flags.has(flagOf(folk, id));

const FOLK_NAME: Record<string, string> = { tribe: "Our people", orcs: "The orcs" };
/** They've found it: their whole people knows it from now on. */
export function learnWay(w: World, folk: string, wt: WayThrough, x: number, y: number) {
  const f = flagOf(folk, wt.id);
  if (w.flags.has(f)) return false;
  w.flags.add(f);
  const who = FOLK_NAME[folk];
  if (who) {
    const n = waysThrough().filter((o) => knowsWay(w, folk, o.id)).length;
    w.toast("🗺️", `${who} found ${wt.name}: a way through the mountains. They'll remember it now${n > 1 ? `, and they know ${n} ways through, so they take whichever suits the trip` : ""}.`, x, y);
  }
  return true;
}
/** Distance (px) from a point to a way's line. */
function distTo(wt: WayThrough, x: number, y: number) {
  let best = Infinity;
  for (let i = 1; i < wt.pts.length; i++) {
    const a = wt.pts[i - 1];
    const b = wt.pts[i];
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const k = clamp(((x - a.x) * vx + (y - a.y) * vy) / (vx * vx + vy * vy || 1), 0, 1);
    best = Math.min(best, Math.hypot(a.x + vx * k - x, a.y + vy * k - y));
  }
  return best;
}
/** Anything they've come near enough to see (or are walking through) is learnt. */
export function spotWays(w: World, folk: string, x: number, y: number) {
  for (const wt of waysFor(w)) if (!knowsWay(w, folk, wt.id) && distTo(wt, x, y) < SPOT_R) learnWay(w, folk, wt, x, y);
}

/* ------------------------------ mountains in the way ------------------------------ */

const isRock = (t: T) => t === T.Mountain || t === T.Cliff;
/** Bare mountain (that nobody can climb) somewhere on the straight line between two points? */
export function mountainsBetween(w: World, ax: number, ay: number, bx: number, by: number) {
  const n = Math.ceil(Math.hypot(bx - ax, by - ay) / (TILE * 0.75));
  for (let i = 1; i < n; i++) {
    const x = ax + ((bx - ax) * i) / n;
    const y = ay + ((by - ay) * i) / n;
    if (isRock(w.terrain.tileAt(x, y))) return true;
  }
  return false;
}

/* ------------------------------ trips ------------------------------ */

interface Trip {
  way: WayThrough;
  /** which waypoint next, and which way along it */
  i: number;
  step: 1 | -1;
  /** the goal it was planned for */
  gx: number;
  gy: number;
  at: number;
  /** still looking for it (they didn't know it when they set out) */
  searching: boolean;
}
interface Mover {
  trip: Trip | null;
  plannedAt: number;
  /** where they last were, and since when: someone who hasn't got any further from it is stuck */
  ax: number;
  ay: number;
  anchorAt: number;
  gx: number;
  gy: number;
  /** the pathfinder found no way to the goal (elapsed s) */
  noWayAt: number;
  spotAt: number;
  /** a way they couldn't get to just now (they try the others first for a while) */
  avoid: string;
  avoidAt: number;
}
const movers = new WeakMap<object, Mover>();
function moverOf(e: { x: number; y: number }, now: number): Mover {
  let m = movers.get(e);
  if (!m) movers.set(e, (m = { trip: null, plannedAt: -1e9, ax: e.x, ay: e.y, anchorAt: now, gx: NaN, gy: NaN, noWayAt: -1e9, spotAt: -1e9, avoid: "", avoidAt: -1e9 }));
  return m;
}
/** The pathfinder found no way from here to their goal (moveBrute / moveHuman tell us). */
export function noWayFound(w: World, e: { x: number; y: number }) {
  moverOf(e, w.elapsed).noWayAt = w.elapsed;
}
/** Are they on their way through the mountains (and which way)? For the tests + the inspector. */
export function tripOf(e: object): { way: WayThrough; searching: boolean } | null {
  const t = movers.get(e)?.trip;
  return t ? { way: t.way, searching: t.searching } : null;
}

/**
 * Where someone heading for (gx, gy) should actually walk to right now: the goal itself, or the next point on
 * a way through the mountains between them. Plans a trip when the mountains are in the way and they're
 * blocked; finds (learns) ways they come near.
 */
export function passLeg(w: World, e: Human | Brute, gx: number, gy: number): { x: number; y: number } | null {
  const m = moverOf(e, w.elapsed);
  const folk = folkOf(e);
  // finding ways they come near (a couple of times a second is plenty)
  if (w.elapsed - m.spotAt > 0.5 || w.elapsed < m.spotAt) {
    m.spotAt = w.elapsed;
    spotWays(w, folk, e.x, e.y);
  }
  // getting anywhere? (moved on from where they were: start counting again from here)
  if (Math.hypot(e.x - m.ax, e.y - m.ay) > 1.5 * TILE || w.elapsed < m.anchorAt) {
    m.ax = e.x;
    m.ay = e.y;
    m.anchorAt = w.elapsed;
  }
  const still = w.elapsed - m.anchorAt;
  // a new goal: a trip planned for somewhere else is off
  if (Math.hypot(gx - m.gx, gy - m.gy) > 3 * TILE) {
    m.gx = gx;
    m.gy = gy;
    if (m.trip && Math.hypot(gx - m.trip.gx, gy - m.trip.gy) > 14 * TILE) m.trip = null;
  }
  const dist = Math.hypot(gx - e.x, gy - e.y);
  // on a trip: on to the next waypoint
  const t = m.trip;
  if (t) {
    if (w.elapsed - t.at > TRIP_MAX || w.elapsed < t.at) m.trip = null;
    else {
      const near = (q: { x: number; y: number }) => Math.hypot(q.x - e.x, q.y - e.y);
      // stuck a long way short of the next waypoint: give that way up for a while and try another
      if (still > STUCK_FOR * 2 && near(t.way.pts[t.i]) > 4 * TILE) {
        m.avoid = t.way.id;
        m.avoidAt = w.elapsed;
        m.trip = null;
        m.plannedAt = -1e9;
        return null;
      }
      // (one they can't get right up to, on rock or behind a tree, is as good as reached once they're close)
      let skip = still > STUCK_FOR * 0.75 && near(t.way.pts[t.i]) <= 4 * TILE;
      while (skip || near(t.way.pts[t.i]) < REACHED) {
        skip = false;
        t.i += t.step;
        if (t.i < 0 || t.i >= t.way.pts.length) {
          // through: on to the goal (or the next way through, if there are more mountains)
          m.trip = null;
          m.anchorAt = w.elapsed;
          return null;
        }
      }
      return t.way.pts[t.i];
    }
  }
  // blocked (no path, or getting nowhere) with bare mountain in the way: plan a way through
  const blocked = w.elapsed - m.noWayAt < 1.5 || (dist > 6 * TILE && still > STUCK_FOR);
  if (!blocked || w.elapsed - m.plannedAt < REPLAN) return null;
  m.plannedAt = w.elapsed;
  if (!mountainsBetween(w, e.x, e.y, gx, gy)) return null;
  const plan = planTrip(w, folk, e.x, e.y, gx, gy, w.elapsed - m.avoidAt < 90 ? m.avoid : "");
  if (!plan) return null;
  m.trip = { ...plan, gx, gy, at: w.elapsed };
  m.anchorAt = w.elapsed;
  if (plan.searching && "bubble" in e) {
    const line = folk === "orcs" ? "Where's the way through these mountains?" : "There must be a way through somewhere…";
    e.bubble = { text: line, t: 2.5 };
  }
  return m.trip.way.pts[m.trip.i];
}

/**
 * A long march's whole way: through every range (or the Great Peaks) in the way by the ways through, as
 * waypoints (px), from a to b (neither end included). The ways they know first; knowing none for a range, the
 * nearest one on their side, to go and find. Empty: nothing in the way (or no way through it).
 */
export function routeThrough(w: World, folk: string, a: { x: number; y: number }, b: { x: number; y: number }, hops = 4): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  let cur = a;
  const used = new Set<string>();
  for (let k = 0; k < hops && mountainsBetween(w, cur.x, cur.y, b.x, b.y); k++) {
    const plan = planTrip(w, folk, cur.x, cur.y, b.x, b.y);
    if (!plan || used.has(plan.way.id)) break;
    used.add(plan.way.id);
    const pts = plan.step === 1 ? plan.way.pts : [...plan.way.pts].reverse();
    out.push(...pts);
    cur = pts[pts.length - 1];
  }
  return out;
}

/**
 * The way through for a trip from (ax, ay) to (bx, by): the best one they know (shortest all told) that gets
 * them nearer; knowing none that helps, the nearest one on their side to go and look for. Null: none helps.
 */
export function planTrip(w: World, folk: string, ax: number, ay: number, bx: number, by: number, avoid = "") {
  const direct = Math.hypot(bx - ax, by - ay);
  let known: { way: WayThrough; i: number; step: 1 | -1; score: number } | null = null;
  let look: { way: WayThrough; i: number; step: 1 | -1; near: number } | null = null;
  for (const wt of waysFor(w)) {
    if (wt.id === avoid) continue;
    const first = wt.pts[0];
    const last = wt.pts[wt.pts.length - 1];
    for (const fwd of [true, false]) {
      const s = fwd ? first : last;
      const f = fwd ? last : first;
      const toStart = Math.hypot(s.x - ax, s.y - ay);
      const fromEnd = Math.hypot(bx - f.x, by - f.y);
      // (it has to get them somewhere nearer, and they come at it from the right side)
      if (fromEnd >= direct - 2 * TILE || toStart > Math.hypot(f.x - ax, f.y - ay)) continue;
      const pick = { way: wt, i: fwd ? 0 : wt.pts.length - 1, step: (fwd ? 1 : -1) as 1 | -1 };
      if (knowsWay(w, folk, wt.id)) {
        const score = toStart + wt.len + fromEnd;
        if (!known || score < known.score) known = { ...pick, score };
      } else if (!look || toStart < look.near) look = { ...pick, near: toStart };
    }
  }
  if (known) return { way: known.way, i: known.i, step: known.step, searching: false };
  if (look) return { way: look.way, i: look.i, step: look.step, searching: true };
  return null;
}
