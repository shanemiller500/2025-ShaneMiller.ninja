/* ------------------------------------------------------------------ */
/*  The plains' migrating herds: buffalo + deer.                       */
/*                                                                     */
/*   • Buffalo: big shaggy herds on the open grassland.                */
/*   • Deer: smaller, skittish herds on the meadows by the woods.      */
/*                                                                     */
/*  Each kind has a migration route: a string of grazing grounds       */
/*  spread across the lands, worked out from the terrain (always the   */
/*  same for a world), well away from the settlement. A herd grazes    */
/*  at one for a few minutes, then the whole herd sets off together    */
/*  for the next, there and back along the route, over the rivers and  */
/*  through the mountain passes (where the wolf packs wait:            */
/*  mountainLife.ts). Everything else (grazing, drinking, running from */
/*  hunters, raising young) is the usual brain (behavior.ts).          */
/*                                                                     */
/*  Its own dice, a slow tick, and the herds top themselves up the way */
/*  the ranges' animals do. Off in bare test worlds.                   */
/* ------------------------------------------------------------------ */
import { sp } from "../data/species";
import { addDino, findSpawnSpot, navClassOf, setState } from "./dinos";
import { wolfDen } from "./mountainLife";
import { makeRng, type Rng } from "./rng";
import { RANGES } from "./terrain";
import { MAP_H, MAP_W, T, TILE, type Dino, type SpeciesId } from "./types";
import type { NavClass } from "./nav";
import type { World } from "./world";

export const PLAINS_SPECIES = new Set<SpeciesId>(["buffalo", "deer"]);
export const isPlainsHerd = (d: Pick<Dino, "species">) => PLAINS_SPECIES.has(d.species);

type Kind = "buffalo" | "deer";
/** herds of each kind, the head count a new herd turns up with, and the most a herd grows to */
const HERDS: Record<Kind, { herds: number; size: number; max: number; stops: number }> = {
  buffalo: { herds: 2, size: 8, max: 11, stops: 5 },
  deer: { herds: 2, size: 6, max: 8, stops: 6 },
};
/** Grazing grounds keep this far (px) from the settlement: herds pass by, they don't move in. */
const OFF_CAMP = 1100;
/** ... and this far (px) from a wolf den: the packs make the passes dangerous, not the grazing grounds. */
const OFF_DEN = 750;
/** How long (s) a herd grazes at a stop before moving on. */
const STAY = [150, 270] as const;
/** Arrived: the herd's middle is this close (px) to the stop. */
const ARRIVED = 230;
/** Grazing at a stop, one that strays this far (px) heads back to the herd's ground. */
const ROAM = 480;
/** On the move, one this far (px) behind (or ahead of) the herd's middle catches up first. */
const STRAGGLE = 260;
/** How far (tiles) along the way each leg of the walk goes. */
const STEP = 12;

export interface PlainsHerd {
  id: number;
  kind: Kind;
  /** the stop it's at / heading for */
  idx: number;
  /** +1 east along the route, -1 back west */
  dir: 1 | -1;
  /** grazing time left at the stop (s); 0 = on the move */
  stay: number;
  /** how long it's been walking this leg (s) */
  walked: number;
}

interface Route {
  stops: { x: number; y: number }[];
}

const routesOf = new WeakMap<World, Partial<Record<Kind, Route>>>();
const fieldsOf = new WeakMap<World, Map<string, { d: Int32Array; v: number; at: number }>>();

/** Is this tile ground a kind of herd likes to graze (open grass for buffalo, a meadow by the woods for deer)? */
function goodGround(w: World, kind: Kind, tx: number, ty: number) {
  const t = w.terrain;
  let grass = 0;
  let wood = 0;
  let bad = 0;
  for (let y = ty - 3; y <= ty + 3; y++) {
    for (let x = tx - 3; x <= tx + 3; x++) {
      if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) {
        bad++;
        continue;
      }
      const g = t.tileAt(x * TILE + 16, y * TILE + 16);
      if (g === T.Grass || g === T.Dirt) grass++;
      else if (g === T.Forest || g === T.Jungle) wood++;
      else bad++;
      if (t.hasRanges && t.range[y * MAP_W + x]) bad += 2;
    }
  }
  return kind === "buffalo" ? grass >= 40 && bad <= 3 : grass >= 18 && wood >= 9 && bad <= 6;
}

/**
 * A kind's migration route: grazing grounds spread right across the lands it can walk to (as far apart as
 * they go), well clear of the settlement, west to east. Always the same for a world.
 */
export function routeOf(w: World, kind: Kind): Route {
  let all = routesOf.get(w);
  if (!all) {
    all = {};
    routesOf.set(w, all);
  }
  const have = all[kind];
  if (have) return have;
  if (!w.nav.version) w.nav.sync(w);
  const cls: NavClass = kind === "buffalo" ? "sealedBig" : "dino";
  const dens = RANGES.map((_, k) => wolfDen(w, k)).filter((p): p is { x: number; y: number } => !!p);
  const cands: { x: number; y: number; i: number }[] = [];
  for (let ty = 4; ty < MAP_H - 4; ty += 2) {
    for (let tx = 4; tx < MAP_W - 4; tx += 2) {
      const px = tx * TILE + TILE / 2;
      const py = ty * TILE + TILE / 2;
      if (Math.hypot(px - w.camp.x, py - w.camp.y) < OFF_CAMP) continue;
      if (dens.some((d) => Math.hypot(px - d.x, py - d.y) < OFF_DEN)) continue;
      if (!w.nav.ok(cls, ty * MAP_W + tx)) continue;
      if (goodGround(w, kind, tx, ty)) cands.push({ x: px, y: py, i: ty * MAP_W + tx });
    }
  }
  // keep the spots that join up with the biggest stretch of walkable land (no herd stranded on an island)
  const comp = new Int32Array(MAP_W * MAP_H).fill(-1);
  let bestComp = -1;
  let bestN = 0;
  let next = 0;
  for (const c of cands) {
    if (comp[c.i] >= 0) continue;
    const id = next++;
    const q = [c.i];
    comp[c.i] = id;
    let n = 0;
    for (let h = 0; h < q.length; h++) {
      const i = q[h];
      const x = i % MAP_W;
      const y = (i / MAP_W) | 0;
      for (const [dx, dy] of NB4) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
        const j = ny * MAP_W + nx;
        if (comp[j] >= 0 || !w.nav.ok(cls, j)) continue;
        comp[j] = id;
        q.push(j);
      }
    }
    for (const o of cands) if (comp[o.i] === id) n++;
    if (n > bestN) {
      bestN = n;
      bestComp = id;
    }
  }
  const pool = cands.filter((c) => comp[c.i] === bestComp);
  // spread them out: start at the far west, then keep taking the spot farthest from those already taken
  const stops: { x: number; y: number }[] = [];
  if (pool.length) {
    pool.sort((a, b) => a.x - b.x || a.y - b.y);
    stops.push(pool[0]);
    while (stops.length < HERDS[kind].stops) {
      let best: (typeof pool)[number] | null = null;
      let bd = 0;
      for (const c of pool) {
        let m = Infinity;
        for (const s of stops) m = Math.min(m, Math.hypot(c.x - s.x, c.y - s.y));
        if (m > bd) {
          bd = m;
          best = c;
        }
      }
      if (!best || bd < 500) break;
      stops.push(best);
    }
  }
  stops.sort((a, b) => a.x - b.x);
  const route = { stops: stops.map((s) => ({ x: s.x, y: s.y })) };
  all[kind] = route;
  return route;
}
const NB4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const NB8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** Walking distance (tiles) to a stop from every tile, for one kind of walker (rebuilt now and then as walls go up). */
function fieldTo(w: World, cls: NavClass, x: number, y: number) {
  let all = fieldsOf.get(w);
  if (!all) {
    all = new Map();
    fieldsOf.set(w, all);
  }
  const key = `${cls}:${Math.round(x)}:${Math.round(y)}`;
  const have = all.get(key);
  if (have && (have.v === w.nav.version || w.elapsed - have.at < 30)) return have.d;
  const d = new Int32Array(MAP_W * MAP_H).fill(-1);
  const s = Math.floor(y / TILE) * MAP_W + Math.floor(x / TILE);
  d[s] = 0;
  const q = [s];
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    const cx = i % MAP_W;
    const cy = (i / MAP_W) | 0;
    for (const [dx, dy] of NB4) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      const j = ny * MAP_W + nx;
      if (d[j] >= 0 || !w.nav.ok(cls, j)) continue;
      d[j] = d[i] + 1;
      q.push(j);
    }
  }
  all.set(key, { d, v: w.nav.version, at: w.elapsed });
  return d;
}

/** The next stretch of the way to (x, y) from where it stands: a dozen tiles down the walking-distance slope. */
function stepToward(w: World, d: Dino, x: number, y: number): { x: number; y: number } {
  const f = fieldTo(w, navClassOf(d), x, y);
  let i = Math.floor(d.y / TILE) * MAP_W + Math.floor(d.x / TILE);
  if (f[i] < 0) return { x, y };
  for (let s = 0; s < STEP; s++) {
    const cx = i % MAP_W;
    const cy = (i / MAP_W) | 0;
    let best = i;
    for (const [dx, dy] of NB8) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      const j = ny * MAP_W + nx;
      if (f[j] >= 0 && f[j] < f[best]) best = j;
    }
    if (best === i) break;
    i = best;
  }
  return { x: (i % MAP_W) * TILE + TILE / 2 + (w.rng() - 0.5) * 40, y: ((i / MAP_W) | 0) * TILE + TILE / 2 + (w.rng() - 0.5) * 30 };
}

const free = (d: Dino) => !d.owner && !d.rider && !d.raider && !d.clan && !d.caged && !d.netted && !d.migrant && !d.under;

/** A herd's middle (its free grown-ups + young), or null when there's nobody left. */
function middle(w: World, h: PlainsHerd) {
  let x = 0;
  let y = 0;
  let n = 0;
  for (const d of w.dinos) {
    if (d.herd !== h.id || d.species !== h.kind || !free(d)) continue;
    x += d.x;
    y += d.y;
    n++;
  }
  return n ? { x: x / n, y: y / n, n } : null;
}

/** The herd's middle as the sim keeps it (w.herdCenters, refreshed every frame). */
const centreOf = (w: World, d: Dino) => {
  const c = d.herd ? w.herdCenters.get(d.herd) : undefined;
  return c && c.n > 1 ? c : null;
};

/** Grazing at a stop, or bedded down for the night on the way: the herd stays put (a herd doesn't travel in the dark). */
export const herdResting = (w: World, h: PlainsHerd) => h.stay > 0 || w.daylight < 0.3;

/** How far (px) from its herd's middle one may graze before it drifts back in (a tight bunch, not a scatter). */
const GRAZE_R = 120;
/** On the move, the ones out in front wait (stand) when they're this far (tiles of walking) ahead of the middle. */
const LEAD = 5;

/**
 * Where a plains animal wanders to (behavior.ts wanderTarget): close in round the herd's middle, the herd
 * drifting toward its grazing ground, or on down the way on a migration. A herd sticks together.
 */
export function plainsWander(w: World, d: Dino): { x: number; y: number } | null {
  const h = w.plains.herdOf(d);
  if (!h) return null;
  const stop = routeOf(w, h.kind).stops[h.idx];
  if (!stop) return null;
  const m = centreOf(w, d);
  if (!herdResting(w, h)) {
    // on the move: catch the herd up first, then on down the way
    if (m && Math.hypot(d.x - m.x, d.y - m.y) > STRAGGLE * 0.6) return { x: m.x + (w.rng() - 0.5) * 60, y: m.y + (w.rng() - 0.5) * 44 };
    return stepToward(w, d, stop.x, stop.y);
  }
  // grazing: round the herd's middle, the bunch as a whole drifting toward the stop
  if (m) {
    const toStop = Math.hypot(m.x - stop.x, m.y - stop.y);
    const k = toStop > ROAM * 0.5 ? Math.min(1, 160 / toStop) : 0;
    const bx = m.x + (stop.x - m.x) * k;
    const by = m.y + (stop.y - m.y) * k;
    return { x: bx + (w.rng() - 0.5) * GRAZE_R * 1.4, y: by + (w.rng() - 0.5) * GRAZE_R };
  }
  // the last of a herd: back to the ground round the stop
  if (Math.hypot(d.x - stop.x, d.y - stop.y) > ROAM) return stepToward(w, d, stop.x, stop.y);
  return null;
}

/**
 * A plains animal's own brain, before the usual one (behavior.ts). True = handled.
 *  - one that's drifted off from its herd (grazing its way off, or left behind) hurries back in: a lone animal
 *    is the one the hunters pick off (behavior.ts findPrey);
 *  - on the move, the herd doesn't stand about: an idle one sets off again down the way, and the ones out in
 *    front wait for the rest.
 * Running from hunters, drinking + young: the usual brain.
 */
export function plainsThink(w: World, d: Dino): boolean {
  if (!free(d)) return false;
  const h = w.plains.herdOf(d);
  if (!h) return false;
  const m = centreOf(w, d);
  const off = m ? Math.hypot(d.x - m.x, d.y - m.y) : 0;
  // off to find food on its own, a long way from the herd: no, the grass is fine right here with the others
  if (d.state === "seekFood" && m && d.hunger < 0.8 && Math.hypot(d.tx - m.x, d.ty - m.y) > GRAZE_R * 2) {
    setState(d, "wander", m.x + (w.rng() - 0.5) * 60, m.y + (w.rng() - 0.5) * 44);
    return true;
  }
  const calm = d.state === "idle" || d.state === "wander" || (d.state === "eat" && d.hunger < 0.5);
  if (!calm || d.thirst > 0.7 || d.hunger > 0.8) return false;
  const resting = herdResting(w, h);
  // strayed: back into the bunch (unless it's already on its way there)
  const far = resting ? GRAZE_R * 1.6 : STRAGGLE * 0.6;
  if (m && off > far && !(d.state === "wander" && Math.hypot(d.tx - m.x, d.ty - m.y) < GRAZE_R)) {
    setState(d, "wander", m.x + (w.rng() - 0.5) * 50, m.y + (w.rng() - 0.5) * 36);
    d.hurry = off > far * 2;
    return true;
  }
  if (d.hurry && off < GRAZE_R) d.hurry = false;
  if (resting) return false;
  const stop = routeOf(w, h.kind).stops[h.idx];
  if (!stop) return false;
  // out in front of the herd: wait for the rest to come up
  if (m && d.state === "wander") {
    const f = fieldTo(w, navClassOf(d), stop.x, stop.y);
    const me = f[Math.floor(d.y / TILE) * MAP_W + Math.floor(d.x / TILE)];
    const mid = f[Math.floor(m.y / TILE) * MAP_W + Math.floor(m.x / TILE)];
    if (me >= 0 && mid >= 0 && me < mid - LEAD) {
      setState(d, "idle");
      return true;
    }
  }
  if (d.state !== "idle" || d.stateT < 1.2) return false;
  const spot = plainsWander(w, d);
  if (!spot) return false;
  setState(d, "wander", spot.x, spot.y);
  return true;
}

/** May one lay an egg? Up to the herds' number for its kind. */
export function plainsMayLay(w: World, s: SpeciesId) {
  const kind = s as Kind;
  if (!HERDS[kind]) return false;
  let n = 0;
  for (const d of w.dinos) if (d.species === s && !d.under) n++;
  for (const e of w.eggs) if (e.species === s) n++;
  return n < HERDS[kind].herds * HERDS[kind].max;
}

/** Keeps the herds moving round their routes + topped up: its own dice, a slow tick. */
export class PlainsHerds {
  /** off in bare test worlds (and wherever wildlife is off); on in every real game */
  enabled = true;
  seeded = false;
  herds: PlainsHerd[] = [];
  private rng: Rng;
  private tickT = 0;
  private backT: Partial<Record<Kind, number>> = {};
  private byId = new Map<number, PlainsHerd>();

  constructor(seed = 1) {
    this.rng = makeRng(seed * 173 + 41);
  }

  herdOf(d: Dino): PlainsHerd | null {
    if (!d.herd || !isPlainsHerd(d)) return null;
    const h = this.byId.get(d.herd);
    return h && h.kind === d.species ? h : null;
  }

  update(w: World, dt: number) {
    if (!this.enabled || !w.wildlife.enabled || w.extinction.wasteland) return;
    for (const h of this.herds) if (h.stay <= 0) h.walked += dt;
    this.tickT -= dt;
    if (this.tickT > 0) return;
    this.tickT = 5;
    if (!this.seeded) {
      if (w.elapsed < 90) return;
      this.seeded = true;
      for (const kind of Object.keys(HERDS) as Kind[]) {
        const stops = routeOf(w, kind).stops;
        for (let i = 0; i < HERDS[kind].herds && stops.length >= 2; i++) this.arrive(w, kind, Math.floor(((i + 0.5) / HERDS[kind].herds) * stops.length));
      }
      return;
    }
    for (const h of this.herds.slice()) this.tickHerd(w, h);
    // a herd that's dwindled away is replaced, after a while, by a new one walking in
    for (const kind of Object.keys(HERDS) as Kind[]) {
      const n = this.herds.filter((h) => h.kind === kind).length;
      if (n >= HERDS[kind].herds) continue;
      const t = (this.backT[kind] = (this.backT[kind] ?? 360 * (0.7 + this.rng() * 0.6)) - 5);
      if (t > 0) continue;
      delete this.backT[kind];
      const stops = routeOf(w, kind).stops;
      if (stops.length >= 2) this.arrive(w, kind, Math.floor(this.rng() * stops.length));
    }
  }

  private tickHerd(w: World, h: PlainsHerd) {
    const route = routeOf(w, h.kind);
    const stop = route.stops[h.idx];
    const m = middle(w, h);
    // all gone (eaten, tamed, wandered off with another herd): the herd's no more
    if (!m || !stop) {
      this.herds.splice(this.herds.indexOf(h), 1);
      this.byId.delete(h.id);
      return;
    }
    // the last one or two of a herd don't go it alone: they set off to join the nearest herd of their kind
    // (a long, risky walk on their own, but there's no safety at all in a herd of one)
    if (m.n <= 2) {
      let best: { h: PlainsHerd; d: number } | null = null;
      for (const o of this.herds) {
        if (o === h || o.kind !== h.kind) continue;
        const om = middle(w, o);
        if (!om) continue;
        const dist = Math.hypot(om.x - m.x, om.y - m.y);
        if (dist < 3000 && (!best || dist < best.d)) best = { h: o, d: dist };
      }
      if (best) {
        for (const d of w.dinos) if (d.herd === h.id && d.species === h.kind) d.herd = best.h.id;
        this.herds.splice(this.herds.indexOf(h), 1);
        this.byId.delete(h.id);
        return;
      }
    }
    if (w.inView(m.x, m.y, -60)) w.discover(h.kind === "buffalo" ? "buffaloHerd" : "deerHerd", m.x, m.y);
    // everyone in the herd calls the stop home (that's where they graze, sleep + raise their young)
    for (const d of w.dinos) {
      if (d.herd !== h.id || !free(d)) continue;
      d.homeX = stop.x;
      d.homeY = stop.y;
    }
    if (h.stay > 0) {
      h.stay -= 5;
      if (h.stay > 0) return;
      // (it waits for the morning to set off)
      if (w.daylight < 0.3) {
        h.stay = 5;
        return;
      }
      // time to move on: on to the next grazing ground, turning back at the ends of the route
      if (h.idx + h.dir < 0 || h.idx + h.dir >= route.stops.length) h.dir = h.dir > 0 ? -1 : 1;
      h.idx = Math.max(0, Math.min(route.stops.length - 1, h.idx + h.dir));
      h.stay = 0;
      h.walked = 0;
      this.setOff(w, h, m);
      return;
    }
    // walking: arrived (or it's been walking so long the way must be blocked: it settles where it is)
    if (w.daylight < 0.3) h.walked -= 5;
    if (Math.hypot(m.x - stop.x, m.y - stop.y) < ARRIVED || h.walked > 900) {
      h.stay = STAY[0] + this.rng() * (STAY[1] - STAY[0]);
      h.walked = 0;
    }
  }

  /** The herd sets off for its next stop: the whole herd turns at once, and a first sighting is news. */
  private setOff(w: World, h: PlainsHerd, m: { x: number; y: number }) {
    const stop = routeOf(w, h.kind).stops[h.idx];
    for (const d of w.dinos) {
      if (d.herd !== h.id || !free(d) || (d.state !== "idle" && d.state !== "wander" && d.state !== "eat")) continue;
      if (d.state === "eat" && d.hunger > 0.4) continue;
      const spot = stepToward(w, d, stop.x, stop.y);
      setState(d, "wander", spot.x, spot.y);
    }
    const flag = `herdMoves:${h.kind}`;
    if (!w.flags.has(flag) && w.inView(m.x, m.y, 300)) {
      w.flags.add(flag);
      const def = sp(h.kind);
      w.toast(def.emoji, h.kind === "buffalo"
        ? "The buffalo herd is on the move! They follow the fresh grass right round the plains, over the rivers and through the mountain passes, where the wolves wait for them."
        : "A herd of deer is moving on to new meadows! Deer roam from wood to wood with the seasons: quick, shy, and always listening.", m.x, m.y);
    }
  }

  /** A new herd turns up at stop `idx` of its route (out of view when it can). */
  arrive(w: World, kind: Kind, idx: number): Dino[] {
    const stops = routeOf(w, kind).stops;
    const at = stops[idx];
    const out: Dino[] = [];
    if (!at) return out;
    const def = sp(kind);
    const id = w.nextId();
    const n = HERDS[kind].size;
    for (let i = 0; i < n; i++) {
      let spot: { x: number; y: number } | null = null;
      for (let tries = 0; tries < 8 && !spot; tries++) {
        const p = findSpawnSpot(w, def, at.x + (this.rng() - 0.5) * 160, at.y + (this.rng() - 0.5) * 110, 140);
        if (p && w.nav.passable("dino", p.x, p.y) && (tries > 4 || !w.inView(p.x, p.y, 80))) spot = p;
      }
      if (!spot) continue;
      // a calf or two among the grown-ups
      const young = i >= n - 2 && this.rng() < 0.6;
      // (its own dice for the newcomer's looks too: the world's stay as they were)
      const keep = w.rng;
      w.rng = this.rng;
      try {
        out.push(addDino(w, kind, spot.x, spot.y, { growth: young ? 0.35 + this.rng() * 0.3 : 1, herd: id, homeX: at.x, homeY: at.y, hunger: 0.25, thirst: 0.2 }));
      } finally {
        w.rng = keep;
      }
    }
    if (!out.length) return out;
    const h: PlainsHerd = { id, kind, idx, dir: this.rng() < 0.5 ? 1 : -1, stay: STAY[0] * this.rng(), walked: 0 };
    this.herds.push(h);
    this.byId.set(id, h);
    return out;
  }

  serialize() {
    return { seeded: this.seeded, herds: this.herds.map((h) => ({ ...h, stay: Math.round(h.stay), walked: Math.round(h.walked) })) };
  }

  load(d: { seeded?: boolean; herds?: PlainsHerd[] } | undefined) {
    this.enabled = true;
    this.seeded = !!d?.seeded;
    this.herds = (d?.herds ?? []).filter((h) => HERDS[h.kind]).map((h) => ({ id: h.id, kind: h.kind, idx: h.idx | 0, dir: h.dir < 0 ? -1 : 1, stay: h.stay ?? 0, walked: h.walked ?? 0 }));
    this.byId = new Map(this.herds.map((h) => [h.id, h]));
  }
}
