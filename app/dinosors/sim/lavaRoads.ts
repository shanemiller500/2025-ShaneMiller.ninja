/* ------------------------------------------------------------------ */
/*  The Fire Road: the Lava Kingdom builds its way to the Yetis.       */
/*                                                                     */
/*  Water and cold used to pin the Lava Monsters to their volcano.     */
/*  Once there's a kingdom, it plans roads out of its castle gate: to  */
/*  the Yeti castle, and across the river toward our camp. A road crew  */
/*  builds the works along them:                                        */
/*   • LAVA BRIDGES: the crew pour lava into the river from the bank,  */
/*     a step at a time; it hisses, steams and sets into an obsidian    */
/*     deck with molten seams and fire posts. Anyone can walk it (the   */
/*     Yetis too), and a Lava Monster can at last cross the water.      */
/*   • FIRE BEACONS: through the snow, every few tiles, a basalt fire   */
/*     basket full of lava. The snow round it melts, and a Lava Monster */
/*     in its warmth doesn't cool off: a chain of them is a warm way    */
/*     right across the snowfields.                                     */
/*   • A road done: FIRE MARCHES. A war band walks it, two of them     */
/*     carrying a HEARTH (a cauldron of lava on poles) that keeps the   */
/*     band warm off the end of the road, fights there a while, and     */
/*     walks home. The Yetis get most of them; every other one (smaller) */
/*     comes over the bridge for our camp (never in Calm).               */
/*   • SIEGE ENGINES at the end of the road to the Yetis, in range of   */
/*     their castle: a LAVA CATAPULT (lobs great burning boulders at    */
/*     the castle) and a GIANT LAVA SPEAR launcher (shoots huge         */
/*     flaming spears at their lookout towers and at Yetis). The road   */
/*     crew man them once the road's done (while there's a Yeti clan).  */
/*  The works can be wrecked. Yetis go and club them to bits (a bridge  */
/*  is tough obsidian; a beacon not so much), and the GIANT ICICLES of  */
/*  an ice siege do far more: two of them bring a bridge down, one      */
/*  shatters a beacon or a hearth. A bridge that falls drops whatever   */
/*  Lava Monster is on it into the river. The crew come back and build  */
/*  them again (after a while: they have to let the wreck cool).        */
/*  Saved in world flags (`lavaWork:…`, one per work). No world dice.   */
/* ------------------------------------------------------------------ */
import { inKingdomLand, kingdomSeat } from "./kingdomSeat";
import { emote, setState, sizeOf } from "./dinos";
import { coolLava, isLavaFolk, march, scorch } from "./lavaFolk";
import { CASTLE_RY, lavaKingdoms, type Realm } from "./lavaKingdom";
import { setLavaDeck } from "./lavaDeck";
import { hasSuit, suitedToGo } from "./lavaArmor";
import { P } from "./particles";
import { isWaterTile, REGION } from "./terrain";
import { MAP_H, MAP_W, T, TILE, type Dino } from "./types";
import type { World } from "./world";
import { castleSite as yetiCastleSite, clanYetis, lavaStrikeCastle, yetiCastle } from "./yetiClan";
import { hitYetiTower, TOWER_TOP, yetiTowers } from "./yetiTowers";
import { burnYeti } from "./lavaWar";

/** The longest stretch of water (tiles) one bridge will span. */
export const MAX_SPAN = 16;
/** Tiles of snowy road between one fire beacon and the next. */
export const BEACON_GAP = 5;
/** How far a lit beacon keeps a Lava Monster warm (px); a hearth, a little less. */
export const WARM_R = 150;
export const HEARTH_R = 125;
/** How many build the road at once. */
export const ROAD_CREW = 3;
/** Building, per crewman a second: bridge steps; a beacon's share; mending (hp). */
export const RATE = { step: 0.12, beacon: 0.03, engine: 0.014, mend: 0.03 };
/** A Yeti clubbing it, a second (of its strength): obsidian is tough. */
export const SMASH = { bridge: 0.035, beacon: 0.09, catapult: 0.05, lance: 0.06, hearth: 0.12 };
/** A giant icicle from an ice siege: far, far worse. */
export const ICICLE_SMASH = { bridge: 0.55, beacon: 1.2, catapult: 0.5, lance: 0.6, hearth: 1, r: 70 };
/** Wrecked: the crew let it cool this long before they start again (s). */
export const REBUILD_WAIT = 30;
/** The road stops this short of the Yeti castle (px), the war camp at its end; this short of our camp. */
export const ROAD_END = 280;
export const CAMP_END = 620;
/** Fire marches: the first this long after the road's done, then one every MARCH_GAP (s); FIGHT_LEN at the castle. */
export const FIRST_MARCH = 120;
export const MARCH_GAP = 480;
export const FIGHT_LEN = 80;
export const BAND = 5;
/** A march on our camp is smaller. */
export const CAMP_BAND = 3;
/** A Yeti goes to wreck a work this close (px). */
export const WRECK_SENSE = 420;
/** The siege engines stand about this far from the Yeti castle (px), and shoot this far. */
export const ENGINE_D = 620;
export const ENGINE_R = 1000;
/** Seconds between shots; a boulder's + a spear's speed (px/s). */
export const ENGINE_CD = { catapult: 7, lance: 4.5 };
const BOULDER_SPEED = 380;
const SPEAR_SPEED = 760;
/** What a lava boulder / giant lava spear does: to a Yeti it lands on (of its health), the castle (of the whole), a tower. */
export const BOULDER = { r: 95, yeti: 0.18, castle: 0.012, tower: 0.3 };
export const GIANT_SPEAR = { r: 44, yeti: 0.35, tower: 0.45 };
/** An engine full of lava keeps its crew warm this close (px). */
const ENGINE_WARM = 110;
const PLAN_EVERY = 120;
const MAX_BEACONS = 40;
const MAX_BRIDGES = 8;

export type WorkKind = "bridge" | "beacon" | "catapult" | "lance";
export const isEngine = (k: WorkKind) => k === "catapult" || k === "lance";
export interface LavaWork {
  kind: WorkKind;
  vi: number;
  /** bridge: [bank before, …the water it spans…, bank after]; beacon: [its tile] (what's saved) */
  key: number[];
  /** a bridge's deck, step by step from the near bank (each step: the path tile + the one beside it) */
  steps: number[][];
  /** where the crew stand: a bridge's near bank, a beacon's foot (px) */
  x: number;
  y: number;
  /** a bridge's far bank (px) */
  ex: number;
  ey: number;
  /** 0..1 */
  built: number;
  hp: number;
  /** its place along the road (built in this order) */
  order: number;
  /** when it was last hit (for the art's shake), when it may be built again after a wreck */
  hitT: number;
  waitUntil: number;
  flag: string;
}
export interface Hearth {
  x: number;
  y: number;
  hp: number;
  /** the two carrying it (it's set down if either goes) */
  bearers: number[];
  carried: boolean;
  /** set down: seconds of fire left */
  left: number;
  hitT: number;
}
export type SpokeTo = "yeti" | "camp";
/** One road out of the gate: where to, its tiles, its waypoints, where a march fights, the works on it. */
interface Spoke {
  to: SpokeTo;
  path: number[];
  wps: { x: number; y: number }[];
  goal: { x: number; y: number };
  works: LavaWork[];
}
interface Band {
  sp: Spoke;
  ids: number[];
  phase: "out" | "fight" | "home";
  t: number;
  wp: Map<number, number>;
  hearth: Hearth | null;
}
interface Road {
  vi: number;
  spokes: Spoke[];
  /** every work on any of its roads */
  works: LavaWork[];
  /** which road the next march takes (round in turn) */
  next: number;
  planAt: number;
  crew: number[];
  band: Band | null;
  marchAt: number;
  /** each work's steps done when last counted (for the nav) */
  done: Map<LavaWork, number>;
}
interface State {
  roads: Map<number, Road>;
  loaded: boolean;
  version: number;
  deck: { v: number; tiles: number[] };
  wreck: Map<number, { tgt: LavaWork | Hearth; t: number }>;
  /** hearths set down and left burning */
  dropped: Hearth[];
  /** lava boulders + giant lava spears in the air, and spears stuck where they landed */
  shots: Shot[];
  stuck: { x: number; y: number; ang: number; t: number }[];
  /** when each engine last shot */
  shotAt: Map<LavaWork, number>;
  /** fire marches from a save, waiting for their roads to be planned */
  pending: SavedBand[];
  told: Set<string>;
}
const states = new WeakMap<World, State>();
function stateOf(w: World): State {
  let s = states.get(w);
  if (!s) states.set(w, (s = { roads: new Map(), loaded: false, version: 0, deck: { v: -1, tiles: [] }, wreck: new Map(), dropped: [], told: new Set(), shots: [], stuck: [], shotAt: new Map(), pending: [] }));
  return s;
}

const cx = (i: number) => (i % MAP_W) * TILE + TILE / 2;
const cy = (i: number) => Math.floor(i / MAP_W) * TILE + TILE / 2;
const water = (w: World, i: number) => isWaterTile(w.terrain.tiles[i] as T);
/** Snow country (whatever the season): snowfields, ice, the high peaks the Yetis live on. */
const snowyTile = (w: World, i: number) => {
  const t = w.terrain.tiles[i] as T;
  if (t === T.Snow || t === T.Ice || w.snow.cap[i]) return true;
  return w.terrain.region[i] === REGION.peaks && (t === T.Rock || w.terrain.elev[i] > 0.5);
};
/** How many of a bridge's steps are done (each one walkable as it sets). */
export const stepsDone = (wk: LavaWork) => (wk.kind === "bridge" ? Math.min(wk.steps.length, Math.floor(wk.built * wk.steps.length + 1e-6)) : 0);
const standing = (wk: LavaWork) => wk.built >= 1 && wk.hp > 0;

/* ------------------------------ for the rest of the sim + the art ------------------------------ */

/** Every work of every road (for the art + the tests). */
export function lavaWorks(w: World): LavaWork[] {
  const out: LavaWork[] = [];
  stateOf(w).roads.forEach((r) => out.push(...r.works));
  return out;
}
/** The hearths about: carried by a fire march (where its bearers are right now), or set down burning. */
export function lavaHearths(w: World): Hearth[] {
  const s = stateOf(w);
  const out: Hearth[] = [...s.dropped];
  s.roads.forEach((r) => {
    const h = r.band?.hearth;
    if (!h) return;
    if (h.carried) {
      const a = w.dinoById(h.bearers[0]);
      const b = w.dinoById(h.bearers[1]);
      if (a && b) {
        h.x = (a.x + b.x) / 2;
        h.y = (a.y + b.y) / 2;
      }
    }
    out.push(h);
  });
  return out;
}
/** The finished deck tiles of every standing bridge, handed to the nav (lavaDeck.ts) whenever they change. */
function publish(w: World, s: State) {
  if (s.deck.v === s.version) return;
  const tiles: number[] = [];
  for (const wk of lavaWorks(w)) {
    if (wk.kind !== "bridge" || wk.hp <= 0) continue;
    const n = stepsDone(wk);
    for (let k = 0; k < n; k++) tiles.push(...wk.steps[k]);
  }
  s.deck = { v: s.version, tiles };
  setLavaDeck(w, s.version, tiles);
}
/** A kingdom's roads + its march (for the tests). */
export function lavaRoad(w: World, vi: number): { spokes: { to: SpokeTo; path: number[]; goal: { x: number; y: number }; works: number }[]; marching: SpokeTo | null; phase: string | null; band: number[]; crew: number[] } | null {
  const r = stateOf(w).roads.get(vi);
  if (!r) return null;
  return { spokes: r.spokes.map((sp) => ({ to: sp.to, path: sp.path, goal: sp.goal, works: sp.works.length })), marching: r.band?.sp.to ?? null, phase: r.band?.phase ?? null, band: r.band?.ids ?? [], crew: r.crew };
}

/** Is (x, y) in the warmth of a lit fire beacon or a hearth? (A Lava Monster there doesn't cool off on the snow.) */
export function roadWarm(w: World, x: number, y: number): boolean {
  const s = states.get(w);
  if (!s) return false;
  let warm = false;
  s.roads.forEach((r) => {
    if (warm) return;
    for (const wk of r.works) {
      const r = wk.kind === "beacon" ? WARM_R : isEngine(wk.kind) ? ENGINE_WARM : 0;
      if (r && standing(wk) && Math.abs(wk.x - x) < r && Math.hypot(wk.x - x, (wk.y - y) * 1.15) < r) {
        warm = true;
        return;
      }
    }
  });
  if (warm) return true;
  for (const h of lavaHearths(w)) if (h.hp > 0 && Math.hypot(h.x - x, h.y - y) < HEARTH_R) return true;
  return false;
}

/** Where a road crewman or fire marcher measures its fights from (lavaWar.ts): itself. Null = not on the road. */
export function marchBase(w: World, d: Dino): { x: number; y: number } | null {
  const s = states.get(w);
  if (!s) return null;
  for (const r of Array.from(s.roads.values())) if (r.crew.includes(d.id) || r.band?.ids.includes(d.id)) return { x: d.x, y: d.y };
  return null;
}

/* ------------------------------ the plan ------------------------------ */

class Heap {
  ids: number[] = [];
  fs: number[] = [];
  push(id: number, f: number) {
    const ids = this.ids;
    const fs = this.fs;
    let i = ids.length;
    ids.push(id);
    fs.push(f);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (fs[p] <= f) break;
      ids[i] = ids[p];
      fs[i] = fs[p];
      i = p;
    }
    ids[i] = id;
    fs[i] = f;
  }
  pop(): number {
    const ids = this.ids;
    const fs = this.fs;
    const top = ids[0];
    const lid = ids.pop()!;
    const lf = fs.pop()!;
    const n = ids.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= n) break;
        if (c + 1 < n && fs[c + 1] < fs[c]) c++;
        if (fs[c] >= lf) break;
        ids[i] = ids[c];
        fs[i] = fs[c];
        i = c;
      }
      ids[i] = lid;
      fs[i] = lf;
    }
    return top;
  }
  get size() {
    return this.ids.length;
  }
}

const DXS = [1, -1, 0, 0, 1, 1, -1, -1];
const DYS = [0, 0, 1, -1, 1, -1, 1, -1];

/**
 * The cheapest way from (fx, fy) to within ROAD_END of (gx, gy) for a Lava Monster that can bridge water:
 * dry ground it can walk is cheap (snow a little dearer), water dear (a bridge is work), anything else no way.
 */
export function planPath(w: World, fx: number, fy: number, gx: number, gy: number, end = ROAD_END): number[] | null {
  const N = MAP_W * MAP_H;
  const cost = (i: number) => {
    const x = i % MAP_W;
    const y = (i / MAP_W) | 0;
    if (x <= 0 || y <= 0 || x >= MAP_W - 1 || y >= MAP_H - 1) return Infinity;
    if (w.nav.ok("lavaDino", i)) return snowyTile(w, i) ? 1.25 : 1;
    // (a bridge is work, but not so much that they'll go miles round)
    if (water(w, i)) return 3;
    return Infinity;
  };
  // (start on the nearest ground it can walk)
  let start = -1;
  const sx = Math.floor(fx / TILE);
  const sy = Math.floor(fy / TILE);
  for (let r = 0; r <= 4 && start < 0; r++)
    for (let dy = -r; dy <= r && start < 0; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const x = sx + dx;
        const y = sy + dy;
        if (x < 1 || y < 1 || x >= MAP_W - 1 || y >= MAP_H - 1) continue;
        if (w.nav.ok("lavaDino", y * MAP_W + x)) {
          start = y * MAP_W + x;
          break;
        }
      }
  if (start < 0) return null;
  // (doubles: a float32 rounds a cost up a hair, and then the same step looks better every time it's tried)
  const g = new Float64Array(N).fill(Infinity);
  const closed = new Uint8Array(N);
  const from = new Int32Array(N).fill(-1);
  const heap = new Heap();
  g[start] = 0;
  heap.push(start, 0);
  const near = (i: number) => Math.hypot(cx(i) - gx, cy(i) - gy) < end;
  while (heap.size) {
    const i = heap.pop();
    if (closed[i]) continue;
    closed[i] = 1;
    if (near(i) && w.nav.ok("lavaDino", i)) {
      const out: number[] = [];
      for (let k = i; k >= 0; k = from[k]) out.push(k);
      return out.reverse();
    }
    const x = i % MAP_W;
    const y = (i / MAP_W) | 0;
    const gi = g[i];
    for (let k = 0; k < 8; k++) {
      const nx = x + DXS[k];
      const ny = y + DYS[k];
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      const j = ny * MAP_W + nx;
      if (closed[j]) continue;
      const c = cost(j);
      if (c === Infinity) continue;
      // (no cutting a corner across water or rock)
      if (k >= 4 && (cost(y * MAP_W + nx) > 2 || cost(ny * MAP_W + x) > 2)) continue;
      const ng = gi + c * (k >= 4 ? Math.SQRT2 : 1);
      if (ng >= g[j]) continue;
      g[j] = ng;
      from[j] = i;
      heap.push(j, ng + Math.hypot(cx(j) - gx, cy(j) - gy) / TILE);
    }
  }
  return null;
}

/** A bridge's deck, step by step: each water tile of the span, and the one beside it (a deck two tiles wide). */
function deckOf(key: number[]): number[][] {
  const out: number[][] = [];
  for (let k = 1; k < key.length - 1; k++) {
    const i = key[k];
    const x = i % MAP_W;
    const y = (i / MAP_W) | 0;
    const nx = key[k + 1] % MAP_W;
    const ny = (key[k + 1] / MAP_W) | 0;
    const px = key[k - 1] % MAP_W;
    const py = (key[k - 1] / MAP_W) | 0;
    const dx = Math.sign(nx - px);
    const dy = Math.sign(ny - py);
    const step = [i];
    // beside it (to the right of the way across); on a slant, the corner too, so the deck never pinches
    const sx = x - dy;
    const sy = y + dx;
    if (sx >= 0 && sy >= 0 && sx < MAP_W && sy < MAP_H && (dx === 0 || dy === 0)) step.push(sy * MAP_W + sx);
    if (dx !== 0 && dy !== 0) {
      step.push(y * MAP_W + x + dx);
      step.push((y + dy) * MAP_W + x);
    }
    out.push(step);
  }
  return out;
}

function makeWork(kind: WorkKind, vi: number, key: number[], built: number, hp: number): LavaWork {
  const wk: LavaWork = { kind, vi, key, steps: kind === "bridge" ? deckOf(key) : [], x: cx(key[0]), y: cy(key[0]), ex: cx(key[key.length - 1]), ey: cy(key[key.length - 1]), built, hp, order: 0, hitT: -99, waitUntil: 0, flag: "" };
  return wk;
}

/** Where a beacon goes beside the road at path tile k: a little off to one side, on ground it can stand on. */
function beaconSpot(w: World, path: number[], k: number): number {
  const i = path[k];
  const a = path[Math.max(0, k - 1)];
  const b = path[Math.min(path.length - 1, k + 1)];
  const dx = Math.sign((b % MAP_W) - (a % MAP_W));
  const dy = Math.sign(((b / MAP_W) | 0) - ((a / MAP_W) | 0));
  const x = i % MAP_W;
  const y = (i / MAP_W) | 0;
  for (const s of [1, -1]) {
    const j = (y + dx * s) * MAP_W + x - dy * s;
    if (j >= 0 && j < MAP_W * MAP_H && w.nav.ok("lavaDino", j)) return j;
  }
  return i;
}

/** A spot 2-3 tiles off to one side of the road at path tile k (for a siege engine), on ground it can stand on; -1 none. */
function sideSpot(w: World, path: number[], k: number, side: number): number {
  const a = path[Math.max(0, k - 1)];
  const b = path[Math.min(path.length - 1, k + 1)];
  const dx = Math.sign((b % MAP_W) - (a % MAP_W));
  const dy = Math.sign(((b / MAP_W) | 0) - ((a / MAP_W) | 0));
  const x = path[k] % MAP_W;
  const y = (path[k] / MAP_W) | 0;
  for (const n of [2, 3, 1]) {
    const X = x - dy * side * n;
    const Y = y + dx * side * n;
    if (X < 1 || Y < 1 || X >= MAP_W - 1 || Y >= MAP_H - 1) continue;
    if (w.nav.ok("lavaDino", Y * MAP_W + X)) return Y * MAP_W + X;
  }
  return -1;
}

/** The works the road needs: a bridge over each stretch of water, a beacon every few tiles of snow. Null: a span too long. */
function worksFor(w: World, vi: number, path: number[], warCamp = false, goal?: { x: number; y: number }): LavaWork[] | null {
  const out: LavaWork[] = [];
  let run: number[] = [];
  let gap = 0;
  for (let k = 0; k < path.length; k++) {
    const i = path[k];
    if (water(w, i) && k > 0) {
      run.push(i);
      continue;
    }
    if (run.length) {
      if (run.length > MAX_SPAN) return null;
      out.push(makeWork("bridge", vi, [path[k - run.length - 1], ...run, i], 0, 1));
      run = [];
    }
    if (snowyTile(w, i)) {
      if (gap <= 0) {
        out.push(makeWork("beacon", vi, [beaconSpot(w, path, k)], 0, 1));
        gap = BEACON_GAP;
      }
      gap--;
    } else gap = 1;
  }
  if (run.length) return null;
  // the war camp at the road's end: a beacon there (if there isn't one close), for the march to warm itself at
  const last = path[path.length - 1];
  if (warCamp && !out.some((o) => o.kind === "beacon" && Math.hypot(o.x - cx(last), o.y - cy(last)) < 120)) out.push(makeWork("beacon", vi, [beaconSpot(w, path, path.length - 1)], 0, 1));
  // the siege engines: where the road comes to about ENGINE_D from the castle, a catapult one side, a spear launcher the other
  if (warCamp && goal) {
    let k = path.length - 1;
    let bd = Infinity;
    path.forEach((i, j) => {
      const d = Math.abs(Math.hypot(cx(i) - goal.x, cy(i) - goal.y) - ENGINE_D);
      if (d < bd) {
        bd = d;
        k = j;
      }
    });
    const a = sideSpot(w, path, k, 1);
    const b = sideSpot(w, path, k, -1);
    if (a >= 0) out.push(makeWork("catapult", vi, [a], 0, 1));
    if (b >= 0 && b !== a) out.push(makeWork("lance", vi, [b], 0, 1));
  }
  return out;
}

/** (Re)plan a kingdom's roads; any works they need that aren't there yet are added (none ever taken away). */
function plan(w: World, s: State, road: Road, r: Realm) {
  road.planAt = w.elapsed + PLAN_EVERY;
  if (!w.volcanoes[r.vi]) return;
  const v = kingdomSeat(w, r.vi);
  const gate = { x: v.x, y: v.y + 30 + CASTLE_RY + 50 };
  const ys = yetiCastleSite(w);
  const targets: { to: SpokeTo; x: number; y: number; end: number; goal: { x: number; y: number } }[] = [];
  if (ys) targets.push({ to: "yeti", x: ys.x, y: ys.y + 40, end: ROAD_END, goal: { x: ys.x, y: ys.y + 60 } });
  targets.push({ to: "camp", x: w.camp.x, y: w.camp.y, end: CAMP_END, goal: { x: w.camp.x, y: w.camp.y } });
  const pos = new Map<number, number>();
  const spokes: Spoke[] = [];
  for (const tg of targets) {
    const path = planPath(w, gate.x, gate.y, tg.x, tg.y, tg.end);
    if (!path || path.length < 4) continue;
    const need = worksFor(w, r.vi, path, tg.to === "yeti", tg.goal);
    if (!need) continue;
    const mine: LavaWork[] = [];
    for (const wk of need) {
      const same = road.works.find((o) =>
        o.kind === wk.kind && (wk.kind === "bridge" ? o.key.some((i) => wk.key.indexOf(i) > 0 && wk.key.indexOf(i) < wk.key.length - 1) : Math.hypot(o.x - wk.x, o.y - wk.y) < 90));
      if (same) {
        mine.push(same);
        continue;
      }
      if (wk.kind === "bridge" && road.works.filter((o) => o.kind === "bridge").length >= MAX_BRIDGES) continue;
      if (wk.kind === "beacon" && road.works.filter((o) => o.kind === "beacon").length >= MAX_BEACONS) continue;
      road.works.push(wk);
      mine.push(wk);
    }
    path.forEach((i, k) => pos.set(i, Math.min(pos.get(i) ?? Infinity, k)));
    const wps: { x: number; y: number }[] = [];
    for (let k = 0; k < path.length; k += 5) wps.push({ x: cx(path[k]), y: cy(path[k]) });
    wps.push({ x: cx(path[path.length - 1]), y: cy(path[path.length - 1]) });
    spokes.push({ to: tg.to, path, wps, goal: tg.goal, works: mine });
  }
  road.spokes = spokes;
  // (built in order along the roads: what's nearest the gate first)
  for (const wk of road.works) {
    let best = Infinity;
    for (const i of wk.key) best = Math.min(best, pos.get(i) ?? Infinity);
    if (best === Infinity) best = Math.min(...spokes.map((sp) => nearestOnPath(sp.path, wk.x, wk.y)), 1e6);
    wk.order = best;
  }
  road.works.sort((a, b) => a.order - b.order);
  if (road.works.length && !s.told.has(`road${r.vi}`) && !w.flags.has("lavaRoad")) {
    s.told.add(`road${r.vi}`);
    w.flags.add("lavaRoad");
    const nb = road.works.filter((o) => o.kind === "bridge").length;
    const nf = road.works.length - nb;
    w.toast("🛤️", `The Lava Kingdom is building FIRE ROADS!${nb ? ` ${nb > 1 ? `${nb} LAVA BRIDGES` : "A LAVA BRIDGE"} over the water` : ""}${nb && nf ? " and" : ""}${nf ? ` ${nf} FIRE BEACONS through the snow` : ""}: once they're done, water and cold won't stop them any more, and they'll march out on the Yetis (and on us). The Yetis will want to smash them.`, road.works[0].x, road.works[0].y);
  }
}

function nearestOnPath(path: number[], x: number, y: number) {
  let best = 1e6;
  let bd = Infinity;
  path.forEach((i, k) => {
    const d = Math.hypot(cx(i) - x, cy(i) - y);
    if (d < bd) {
      bd = d;
      best = k;
    }
  });
  return best;
}

/* ------------------------------ saving ------------------------------ */

const PRE = "lavaWork:";
const CODE: Record<WorkKind, string> = { bridge: "b", beacon: "f", catapult: "c", lance: "s" };
const KIND: Record<string, WorkKind> = { b: "bridge", f: "beacon", c: "catapult", s: "lance" };
const flagFor = (wk: LavaWork) => `${PRE}${wk.vi}:${CODE[wk.kind]}:${wk.key.map((i) => i.toString(36)).join(".")}:${Math.round(wk.built * 1000)}:${Math.round(wk.hp * 1000)}`;
/**
 * A save written when the map was narrower (World.deserialize): the works' tiles in their flags, moved across
 * to the map's width now (`re` maps an old tile index to a new one).
 */
export function remapRoadFlags(w: World, re: (i: number) => number) {
  for (const f of Array.from(w.flags)) {
    if (!f.startsWith(PRE)) continue;
    const parts = f.slice(PRE.length).split(":");
    if (parts.length < 3) continue;
    parts[2] = (parts[2] ?? "").split(".").map((x) => {
      const i = parseInt(x, 36);
      return Number.isFinite(i) && i >= 0 ? re(i).toString(36) : x;
    }).join(".");
    w.flags.delete(f);
    w.flags.add(PRE + parts.join(":"));
  }
}

function load(w: World, s: State) {
  s.loaded = true;
  for (const f of Array.from(w.flags)) {
    if (!f.startsWith(PRE)) continue;
    const [vis, k, keys, b, h] = f.slice(PRE.length).split(":");
    const vi = Number(vis);
    const key = (keys ?? "").split(".").map((x) => parseInt(x, 36)).filter((x) => Number.isFinite(x) && x >= 0 && x < MAP_W * MAP_H);
    if (!Number.isFinite(vi) || !key.length || (k === "b" && key.length < 3)) {
      w.flags.delete(f);
      continue;
    }
    const wk = makeWork(KIND[k] ?? "beacon", vi, key, Math.max(0, Math.min(1, Number(b) / 1000 || 0)), Math.max(0, Math.min(1, Number(h) / 1000 || 0)));
    if (wk.hp <= 0) {
      wk.built = 0;
      wk.hp = 1;
    }
    wk.flag = f;
    roadFor(s, vi).works.push(wk);
  }
  s.version++;
}
function save(w: World, wk: LavaWork) {
  const f = flagFor(wk);
  if (f === wk.flag) return;
  if (wk.flag) w.flags.delete(wk.flag);
  w.flags.add(f);
  wk.flag = f;
}
function roadFor(s: State, vi: number): Road {
  let r = s.roads.get(vi);
  if (!r) s.roads.set(vi, (r = { vi, spokes: [], works: [], next: 0, planAt: 0, crew: [], band: null, marchAt: 0, done: new Map() }));
  return r;
}

/* ------------------------------ the tick ------------------------------ */

/** The work the road crew are on: the first along the road that isn't up (or is badly knocked about). */
function jobOf(w: World, road: Road): LavaWork | null {
  for (const wk of road.works) if (w.elapsed >= wk.waitUntil && (wk.built < 1 || wk.hp < 0.55)) return wk;
  return null;
}
/** Where a crewman stands to work on it: at a bridge's head (the bank, or the end of the deck so far), at a beacon's side. */
function crewSpot(wk: LavaWork, slot: number): { x: number; y: number; hx: number; hy: number } {
  if (wk.kind !== "bridge") return { x: wk.x + (slot - 1) * 30, y: wk.y + 22, hx: wk.x, hy: wk.y };
  const n = wk.built >= 1 ? 0 : stepsDone(wk);
  const at = n ? { x: cx(wk.steps[n - 1][0]), y: cy(wk.steps[n - 1][0]) } : { x: wk.x, y: wk.y };
  const head = wk.steps[Math.min(wk.steps.length - 1, n)][0];
  return { x: at.x + (slot - 1) * 12, y: at.y + (slot - 1) * 8, hx: cx(head), hy: cy(head) };
}
const subjectsOf = (w: World, r: Realm) => {
  return w.dinos.filter((d) => isLavaFolk(d) && !d.lavaKing && !d.under && d.health > 0 && inKingdomLand(w, r.vi, d.homeX, d.homeY)).sort((a, b) => a.id - b.id);
};

/** Once a second (from lavaKingdomTick): plan, build, mend, the Yetis' wrecking, the marches, saving. */
export function lavaRoadsTick(w: World) {
  const s = stateOf(w);
  if (!s.loaded) load(w, s);
  const kings = lavaKingdoms(w);
  for (const r of kings) {
    const road = roadFor(s, r.vi);
    if (w.elapsed >= road.planAt) plan(w, s, road, r);
    resume(w, s, road);
    const subs = subjectsOf(w, r);
    // the road crew: a few of the kingdom's (one in three of them, the ones who don't build the realm)
    // (nobody goes out without a lava suit on: lavaArmor.ts; one whose suit breaks out there stands down and goes home)
    const pool = [...subs.filter((d) => d.id % 3 === 1), ...subs.filter((d) => d.id % 3 !== 1)].filter((d) => !road.band?.ids.includes(d.id) && (road.crew.includes(d.id) ? hasSuit(d) : suitedToGo(d)));
    const job = jobOf(w, road);
    // (no building to do: they man the siege engines instead, while there's a Yeti clan to shoot at)
    const gunnery = !job && clanYetis(w).length > 0 && road.works.some((o) => isEngine(o.kind) && standing(o));
    road.crew = (job || gunnery) && subs.length >= 4 ? pool.slice(0, ROAD_CREW).map((d) => d.id) : [];
    if (job) buildTick(w, s, road, job);
    engineTick(w, s, road);
    marchTick(w, s, road, subs);
  }
  // a road with no kingdom left: its crew + band stand down (the works stay)
  s.roads.forEach((road, vi) => {
    if (kings.some((r) => r.vi === vi)) return;
    road.crew = [];
    if (road.band) endBand(w, road);
  });
  wreckTick(w, s);
  for (const h of [...s.dropped]) {
    h.left -= 1;
    if (h.left <= 0 || h.hp <= 0) s.dropped.splice(s.dropped.indexOf(h), 1);
  }
  // lit beacons melt the snow round them; nav + saves keep up
  for (const wk of lavaWorks(w)) {
    if (wk.kind === "beacon" && standing(wk)) thaw(w, wk.x, wk.y);
    const n = stepsDone(wk);
    const road = s.roads.get(wk.vi);
    if (road && road.done.get(wk) !== n) {
      road.done.set(wk, n);
      if (wk.kind === "bridge") s.version++;
    }
    save(w, wk);
  }
  publish(w, s);
}

function thaw(w: World, x: number, y: number) {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  for (let dy = -2; dy <= 2; dy++) for (let dx = -3; dx <= 3; dx++) {
    const X = tx + dx;
    const Y = ty + dy;
    if (X < 0 || Y < 0 || X >= MAP_W || Y >= MAP_H || dx * dx + dy * dy * 2 > 10) continue;
    const j = Y * MAP_W + X;
    if (!w.snow.cap[j]) w.snow.depth[j] = Math.max(0, w.snow.depth[j] - 0.25);
  }
}

function buildTick(w: World, s: State, road: Road, wk: LavaWork) {
  let n = 0;
  road.crew.forEach((id, slot) => {
    const d = w.dinoById(id);
    if (!d) return;
    const p = crewSpot(wk, slot);
    if (Math.hypot(d.x - p.x, d.y - p.y) < 46) n++;
  });
  if (!n) return;
  const p = crewSpot(wk, 1);
  const seen = w.inView(p.hx, p.hy, 200);
  if (wk.built < 1) {
    const before = wk.built;
    wk.built = Math.min(1, wk.built + n * (wk.kind === "bridge" ? RATE.step / wk.steps.length : wk.kind === "beacon" ? RATE.beacon : RATE.engine));
    if (seen) {
      // lava poured in: it spits, hisses and steams where it meets the water
      w.particles.burst(P.Ember, p.hx, p.hy, 8, 70, { z: 10, vz: 70, g: 200, size: 3, max: 0.7, color: "#ffb03a" });
      if (wk.kind === "bridge") w.particles.burst(P.Steam, p.hx, p.hy, 5, 40, { z: 6, vz: 45, size: 14, max: 1.6, color: "rgba(235,238,240,0.7)" });
      w.sfx(wk.kind === "bridge" ? "sizzle" : "whoosh", p.hx, p.hy, 0.6, 0.8);
    }
    if (before < 1 && wk.built >= 1) {
      wk.hp = 1;
      done(w, s, wk);
    }
  } else {
    wk.hp = Math.min(1, wk.hp + n * RATE.mend);
    if (seen) w.particles.burst(P.Ember, p.hx, p.hy, 4, 40, { z: 10, vz: 50, g: 180, size: 2.5, max: 0.6, color: "#ff8a2a" });
  }
}

function done(w: World, s: State, wk: LavaWork) {
  const key = { bridge: "lavaBridge", beacon: "lavaBeacon", catapult: "lavaCatapult", lance: "lavaLance" }[wk.kind];
  if (!w.flags.has(key)) {
    w.flags.add(key);
    if (wk.kind === "catapult")
      w.toast("☄️", "A LAVA CATAPULT! The Lava Kingdom has built a great siege engine of basalt and obsidian within reach of the Yeti castle. Its crew load its bucket with molten rock and hurl BURNING BOULDERS at the castle.", wk.x, wk.y);
    else if (wk.kind === "lance")
      w.toast("🔥", "A GIANT LAVA SPEAR launcher! A huge obsidian crossbow that shoots flaming lava spears as long as a tree, straight and fast: at the Yeti lookout towers, and at any Yeti in reach.", wk.x, wk.y);
    else if (wk.kind === "bridge")
      w.toast("🌉", "A LAVA BRIDGE! The Lava Monsters poured lava into the river until it set into a road of obsidian. Water can't stop them here any more (anyone can use it, Yetis included).", (wk.x + wk.ex) / 2, (wk.y + wk.ey) / 2);
    else w.toast("🔥", "A FIRE BEACON on the snow: a basket of lava on a basalt stand. The snow melts round it, and a Lava Monster in its warmth doesn't cool off. A chain of them is a warm road through the Yeti lands.", wk.x, wk.y);
  }
  const road = s.roads.get(wk.vi);
  if (road && road.works.every(standing) && !w.flags.has("lavaRoadDone")) {
    w.flags.add("lavaRoadDone");
    w.headline("🛤️", "The FIRE ROAD is finished: from the Lava Castle all the way to the Yeti castle. Expect FIRE MARCHES.", wk.x, wk.y);
  }
}

/* ------------------------------ wrecking ------------------------------ */

/** It's wrecked: a bridge falls into the river (and anything of theirs on it with it), a beacon tips over and goes out. */
function wreck(w: World, s: State, wk: LavaWork, how: "yeti" | "icicle") {
  const road = s.roads.get(wk.vi);
  if (wk.kind === "bridge") {
    const deck = new Set<number>();
    for (let k = 0; k < stepsDone(wk); k++) for (const i of wk.steps[k]) deck.add(i);
    for (const i of Array.from(deck)) if (w.inView(cx(i), cy(i), 200)) w.particles.burst(P.Steam, cx(i), cy(i), 4, 50, { z: 4, vz: 55, size: 16, max: 1.8, color: "rgba(230,235,240,0.75)" });
    w.sfx("splash", (wk.x + wk.ex) / 2, (wk.y + wk.ey) / 2, 1.2, 0.6);
    w.sfx("hiss", (wk.x + wk.ex) / 2, (wk.y + wk.ey) / 2, 1, 0.5);
    // whatever's on it: a Lava Monster drops into the river (and that's that); the rest scramble for the bank
    for (const d of [...w.dinos]) {
      const i = Math.floor(d.y / TILE) * MAP_W + Math.floor(d.x / TILE);
      if (!deck.has(i) || d.z > 4) continue;
      if (isLavaFolk(d)) coolLava(w, d, 2);
      else toBank(d, wk);
    }
    for (const h of w.humans) {
      const i = Math.floor(h.y / TILE) * MAP_W + Math.floor(h.x / TILE);
      if (deck.has(i)) toBank(h, wk);
    }
  } else {
    w.particles.burst(P.Steam, wk.x, wk.y, 10, 50, { z: 20, vz: 50, size: 14, max: 1.4, color: "rgba(230,235,240,0.75)" });
    w.particles.burst(P.Ember, wk.x, wk.y, 14, 90, { z: 30, vz: 70, g: 200, size: 3, max: 0.8, color: "#ff8a2a" });
    w.sfx("crack", wk.x, wk.y, 0.9, 0.9);
  }
  wk.built = 0;
  wk.hp = 1;
  wk.waitUntil = w.elapsed + REBUILD_WAIT;
  s.version++;
  if (road) road.done.set(wk, 0);
  publish(w, s);
  w.nav.sync(w);
  const key = `lavaWreck:${wk.kind}:${how}`;
  if (!w.flags.has(key)) {
    w.flags.add(key);
    const what = { bridge: "a LAVA BRIDGE", beacon: "a FIRE BEACON", catapult: "a LAVA CATAPULT", lance: "a GIANT LAVA SPEAR launcher" }[wk.kind];
    const x = wk.kind === "bridge" ? (wk.x + wk.ex) / 2 : wk.x;
    const y = wk.kind === "bridge" ? (wk.y + wk.ey) / 2 : wk.y;
    if (how === "icicle") w.toast("🧊", `A GIANT ICICLE smashed ${what} to pieces!${wk.kind === "bridge" ? " It crashed into the river in clouds of steam." : ""} The Lava Monsters will build it again once the wreck has cooled.`, x, y);
    else w.toast("💢", `The Yetis clubbed ${what} to rubble!${wk.kind === "bridge" ? " It fell into the river in clouds of steam, and anything on it went with it." : ""} The Lava Monsters will be back to build it again.`, x, y);
  }
}
function toBank(e: { x: number; y: number }, wk: LavaWork) {
  const a = Math.hypot(e.x - wk.x, e.y - wk.y) < Math.hypot(e.x - wk.ex, e.y - wk.ey);
  e.x = a ? wk.x : wk.ex;
  e.y = a ? wk.y : wk.ey;
}

/** A hit on a work (or a hearth): it shakes, and at nothing left it's wrecked. */
function hit(w: World, s: State, tgt: LavaWork | Hearth, amt: number, how: "yeti" | "icicle") {
  tgt.hp = Math.max(0, tgt.hp - amt);
  tgt.hitT = w.elapsed;
  if ("kind" in tgt) {
    if (tgt.hp <= 0) wreck(w, s, tgt, how);
    return;
  }
  if (tgt.hp > 0) return;
  // a hearth: knocked over, its lava hissing out into the snow
  w.particles.burst(P.Steam, tgt.x, tgt.y, 12, 60, { z: 30, vz: 50, size: 14, max: 1.4, color: "rgba(230,235,240,0.75)" });
  w.particles.burst(P.Ember, tgt.x, tgt.y, 16, 90, { z: 30, vz: 70, g: 200, size: 3, max: 0.8, color: "#ff8a2a" });
  w.sfx("crack", tgt.x, tgt.y, 0.9, 0.8);
  s.roads.forEach((r) => {
    if (r.band?.hearth === tgt) r.band.hearth = null;
  });
  const i = s.dropped.indexOf(tgt);
  if (i >= 0) s.dropped.splice(i, 1);
  if (!w.flags.has("lavaHearthWreck")) {
    w.flags.add("lavaHearthWreck");
    w.toast("💢", "The fire march's HEARTH has been knocked over! With nothing to keep them warm, the Lava Monsters will be cooling fast out here on the snow.", tgt.x, tgt.y);
  }
}

/** Where a Yeti (or an icicle) goes at it: a bridge's nearest finished deck tile (or its bank), a beacon's foot. */
function aimAt(tgt: LavaWork | Hearth, x: number, y: number): { x: number; y: number } {
  if (!("kind" in tgt) || tgt.kind !== "bridge") return { x: tgt.x, y: tgt.y };
  let best = { x: tgt.x, y: tgt.y };
  let bd = Math.hypot(tgt.x - x, tgt.y - y);
  for (let k = 0; k < stepsDone(tgt); k++) {
    const i = tgt.steps[k][0];
    const d = Math.hypot(cx(i) - x, cy(i) - y);
    if (d < bd) {
      bd = d;
      best = { x: cx(i), y: cy(i) };
    }
  }
  return best;
}
const targets = (w: World): (LavaWork | Hearth)[] => [...lavaWorks(w).filter((wk) => wk.built > 0.05 && wk.hp > 0 && (wk.kind !== "bridge" || stepsDone(wk) > 0)), ...lavaHearths(w).filter((h) => h.hp > 0)];

/**
 * A Yeti's part (from yetiThink, when there's nothing to fight or eat): a lava work in sight (and not too far
 * from its den) and it goes and clubs it to bits. True = handled.
 */
export function yetiWreckThink(w: World, d: Dino, leash: number): boolean {
  const s = states.get(w);
  if (!s || d.owner || d.caged || d.netted || d.under) return false;
  let best: { tgt: LavaWork | Hearth; x: number; y: number } | null = null;
  let bd = WRECK_SENSE;
  for (const tgt of targets(w)) {
    const p = aimAt(tgt, d.x, d.y);
    const dist = Math.hypot(p.x - d.x, p.y - d.y);
    if (dist >= bd || Math.hypot(p.x - d.homeX, p.y - d.homeY) > leash) continue;
    bd = dist;
    best = { tgt, ...p };
  }
  if (!best) return false;
  const reach = sizeOf(d) * 0.4 + 26;
  if (bd > reach) {
    if (d.state !== "wander" || Math.hypot(d.tx - best.x, d.ty - best.y) > 10) setState(d, "wander", best.x, best.y + 6);
    return true;
  }
  if (d.state !== "idle") setState(d, "idle", d.x, d.y);
  d.dir = best.x > d.x ? 1 : -1;
  if (!s.wreck.has(d.id)) emote(d, "💢", 1.4);
  s.wreck.set(d.id, { tgt: best.tgt, t: w.elapsed });
  if (!w.flags.has("yetiWreck") && w.inView(d.x, d.y, 300)) {
    w.flags.add("yetiWreck");
    w.toast("💢", "A Yeti is smashing the Lava Monsters' works! Their bridges are tough obsidian, but a fire beacon or a hearth soon goes over, and the Yetis' giant icicles break them far faster.", d.x, d.y);
  }
  return true;
}

function wreckTick(w: World, s: State) {
  s.wreck.forEach((e, id) => {
    const d = w.dinoById(id);
    const live = "kind" in e.tgt ? e.tgt.built > 0 && e.tgt.hp > 0 : e.tgt.hp > 0;
    if (!d || d.health <= 0 || w.elapsed - e.t > 2 || !live) {
      s.wreck.delete(id);
      return;
    }
    const p = aimAt(e.tgt, d.x, d.y);
    if (Math.hypot(p.x - d.x, p.y - d.y) > sizeOf(d) * 0.4 + 50) return;
    d.strike = 0.7;
    const amt = "kind" in e.tgt ? SMASH[e.tgt.kind] : SMASH.hearth;
    if (w.inView(p.x, p.y, 200)) {
      w.particles.burst(P.Rock, p.x, p.y, 4, 60, { z: 12, vz: 60, g: 260, size: 3, max: 0.7, color: "#2b2226" });
      w.particles.burst(P.Ember, p.x, p.y, 4, 50, { z: 12, vz: 50, g: 200, size: 2.5, max: 0.6, color: "#ff8a2a" });
    }
    w.sfx("thunk", p.x, p.y, 0.8, 0.7);
    hit(w, s, e.tgt, amt, "yeti");
  });
}

/** A lava work for an icicle lance to shoot at from (x, y): the nearest standing one in reach (iceSiege.ts). */
export function workTarget(w: World, x: number, y: number, r: number): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bd = r;
  for (const tgt of targets(w)) {
    if ("kind" in tgt && tgt.built < 0.3) continue;
    const p = aimAt(tgt, x, y);
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bd && d > 120) {
      bd = d;
      best = p;
    }
  }
  return best;
}
/** A giant icicle comes down at (x, y) (iceSiege.ts): every lava work it lands on takes a terrible blow. True = it hit one. */
export function icicleSmash(w: World, x: number, y: number, mul = 1): boolean {
  const s = states.get(w);
  if (!s) return false;
  let any = false;
  for (const tgt of targets(w)) {
    const p = aimAt(tgt, x, y);
    if (Math.hypot(p.x - x, p.y - y) > ICICLE_SMASH.r) continue;
    any = true;
    w.particles.burst(P.Spark, p.x, p.y, 14, 100, { z: 16, vz: 80, g: 240, size: 3.5, max: 0.8, color: "#d9f4ff" });
    w.particles.burst(P.Steam, p.x, p.y, 8, 60, { z: 10, vz: 60, size: 16, max: 1.5, color: "rgba(235,240,245,0.8)" });
    hit(w, s, tgt, ("kind" in tgt ? ICICLE_SMASH[tgt.kind] : ICICLE_SMASH.hearth) * mul, "icicle");
  }
  return any;
}

/* ------------------------------ fire marches ------------------------------ */

function marchTick(w: World, s: State, road: Road, subs: Dino[]) {
  if (!road.band) {
    // the roads that are done (and worth marching: Yetis to fight; our camp, unless it's Calm)
    const ready = road.spokes.filter((sp) => sp.wps.length > 1 && sp.works.every(standing) && (sp.to === "yeti" ? clanYetis(w).length > 0 : w.tribe.danger !== "calm"));
    if (!ready.length) {
      road.marchAt = Math.max(road.marchAt, w.elapsed + FIRST_MARCH);
      return;
    }
    if (w.elapsed < road.marchAt) return;
    const sp = ready[road.next % ready.length];
    // (only the ones in a good lava suit march: lavaArmor.ts)
    const free = subs.filter((d) => !road.crew.includes(d.id) && suitedToGo(d));
    if (free.length < 5) return;
    road.next++;
    // (the ones who don't build the walls or the realm first, and always some left at home)
    const pick = [...free.filter((d) => d.id % 3 === 2), ...free.filter((d) => d.id % 3 !== 2)].slice(0, Math.min(sp.to === "camp" ? CAMP_BAND : BAND, free.length - 2));
    const hearth: Hearth = { x: pick[0].x, y: pick[0].y, hp: 1, bearers: [pick[0].id, pick[1].id], carried: true, left: 0, hitT: -99 };
    road.band = { sp, ids: pick.map((d) => d.id), phase: "out", t: 0, wp: new Map(), hearth };
    for (const d of pick) {
      road.band.wp.set(d.id, 0);
      emote(d, "🔥", 1.6);
    }
    if (sp.to === "camp") {
      w.headline("🔥", `A FIRE MARCH is coming for OUR CAMP! ${pick.length} Lava Monsters in lava suits are on the fire road${sp.works.some((o) => o.kind === "bridge") ? " over the lava bridge" : ""}. Fill the water stores: buckets, hoses, water cannons and water wagons are what beat them.`, pick[0].x, pick[0].y);
    } else if (!w.flags.has("lavaMarch")) {
      w.flags.add("lavaMarch");
      w.headline("🔥", `A FIRE MARCH! ${pick.length} Lava Monsters in their lava suits are walking the fire road to the Yeti castle, two of them carrying a HEARTH (a cauldron of lava on poles) to keep them warm on the snow. Smash the hearth and they'll freeze.`, pick[0].x, pick[0].y);
    }
    return;
  }
  const b = road.band;
  b.t += 1;
  b.ids = b.ids.filter((id) => {
    const d = w.dinoById(id);
    // (a marcher whose lava suit breaks drops out and goes home)
    return !!d && d.health > 0 && isLavaFolk(d) && hasSuit(d);
  });
  // the hearth: set down where it is if a bearer's gone
  const h = b.hearth;
  if (h && h.carried && !h.bearers.every((id) => b.ids.includes(id))) {
    lavaHearths(w);
    h.carried = false;
    h.left = 60;
    s.dropped.push(h);
    b.hearth = null;
  }
  if (b.ids.length < 2 && b.phase !== "home") {
    b.phase = "home";
    b.t = 0;
  }
  if (b.phase === "out" && b.ids.some((id) => (b.wp.get(id) ?? 0) >= b.sp.wps.length - 1)) {
    b.phase = "fight";
    b.t = 0;
    if (b.sp.to === "yeti" && !w.flags.has("lavaMarchArrive")) {
      w.flags.add("lavaMarchArrive");
      w.headline("⚔️", "The fire march has reached the Yeti castle! Fire and ice, at each other's door.", b.sp.goal.x, b.sp.goal.y);
    }
  } else if ((b.phase === "fight" && b.t > FIGHT_LEN) || (b.phase === "out" && b.t > 420)) {
    b.phase = "home";
    b.t = 0;
  } else if (b.phase === "home" && (b.ids.every((id) => (b.wp.get(id) ?? 0) <= 0) || b.t > 240)) endBand(w, road);
}

function endBand(w: World, road: Road) {
  road.band = null;
  road.marchAt = w.elapsed + MARCH_GAP;
}

/** Its place in the column: the bearers side by side up front, the rest behind (px). */
function slotOf(b: Band, id: number) {
  const k = b.ids.indexOf(id);
  if (k < 2) return { x: k ? 24 : -24, y: 0 };
  return { x: -40 + ((k - 2) % 3) * 40, y: 40 + Math.floor((k - 2) / 3) * 36 };
}

/**
 * A road crewman's or fire marcher's part (from lavaThink, after the Yeti fighting): to the work and build it, or
 * along the road with the march. True = handled.
 */
export function roadThink(w: World, d: Dino): boolean {
  const s = states.get(w);
  if (!s || d.lavaKing) return false;
  for (const road of Array.from(s.roads.values())) {
    const b = road.band;
    if (b && b.ids.includes(d.id)) return marchThink(w, d, road, b);
    const slot = road.crew.indexOf(d.id);
    if (slot < 0) continue;
    const job = jobOf(w, road);
    if (!job) return gunnerThink(w, d, road, slot);
    const p = crewSpot(job, slot);
    if (Math.hypot(p.x - d.x, p.y - d.y) > 30) {
      march(d, p.x, p.y);
      return true;
    }
    if (d.state !== "idle") setState(d, "idle", d.x, d.y);
    d.dir = p.hx > d.x ? 1 : -1;
    if (d.stateT > 2 + (d.id % 3)) {
      emote(d, job.built < 1 ? (job.kind === "bridge" ? "🌋" : "🔥") : "🔨", 1.2);
      setState(d, "idle", d.x, d.y);
    }
    return true;
  }
  return false;
}

function marchThink(w: World, d: Dino, road: Road, b: Band): boolean {
  const off = slotOf(b, d.id);
  const sp = b.sp;
  if (b.phase === "fight") {
    // round the Yeti castle (lavaWar.ts fights any Yeti that shows itself), or the edge of our camp: a new place
    // to stand now and then (their touch + their lava balls do the rest)
    const a = (d.id * 1.7 + Math.floor(w.elapsed / 9)) % (Math.PI * 2);
    const end = sp.wps[sp.wps.length - 1];
    const c = sp.to === "yeti" ? sp.goal : { x: (end.x + sp.goal.x) / 2, y: (end.y + sp.goal.y) / 2 };
    const x = c.x + Math.cos(a) * 140 + off.x * 0.5;
    const y = c.y + 40 + Math.abs(Math.sin(a)) * 80 + off.y * 0.5;
    if (Math.hypot(x - d.x, y - d.y) > 30) march(d, x, y);
    else if (d.state !== "idle") setState(d, "idle", d.x, d.y);
    return true;
  }
  let j = b.wp.get(d.id) ?? 0;
  const home = b.phase === "home";
  // (it keeps to the road: the next waypoint along it, out or back)
  const wp = sp.wps[Math.max(0, Math.min(sp.wps.length - 1, j))];
  const x = wp.x + off.x;
  const y = wp.y + off.y;
  if (Math.hypot(wp.x - d.x, wp.y - d.y) < 70) {
    j = home ? Math.max(0, j - 1) : Math.min(sp.wps.length - 1, j + 1);
    b.wp.set(d.id, j);
    // (bearers keep together: the one ahead waits for the other)
    const mate = b.hearth?.carried && b.hearth.bearers.includes(d.id) ? w.dinoById(b.hearth.bearers.find((o) => o !== d.id)!) : null;
    if (mate && Math.hypot(mate.x - d.x, mate.y - d.y) > 90) {
      if (d.state !== "idle") setState(d, "idle", d.x, d.y);
      return true;
    }
  }
  march(d, x, y);
  return true;
}

/** Tests: start a fire march now (if the road's ready). */
export function marchNow(w: World) {
  stateOf(w).roads.forEach((r) => {
    r.marchAt = w.elapsed;
  });
}

/* ------------------------------ siege engines ------------------------------ */

export interface Shot {
  kind: "boulder" | "spear";
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  /** when it was loosed (w.elapsed), how long it flies (s), how high it arcs (px) */
  at: number;
  dur: number;
  arc: number;
}
/** The boulders + giant spears in the air (for the art), and the spears stuck in the ground. */
export const lavaShots = (w: World): readonly Shot[] => states.get(w)?.shots ?? [];
export const stuckSpears = (w: World) => states.get(w)?.stuck ?? [];
/** Where a shot is now (px, z up), and its direction of travel on screen. */
export function shotAt(w: World, f: Shot): { x: number; y: number; z: number; ang: number } {
  const u = Math.max(0, Math.min(1, (w.elapsed - f.at) / f.dur));
  const x = f.x0 + (f.x1 - f.x0) * u;
  const y = f.y0 + (f.y1 - f.y0) * u;
  const z = f.z0 + (f.z1 - f.z0) * u + Math.sin(u * Math.PI) * f.arc;
  // (screen slope: along the ground, and up/down the arc)
  const dz = (f.z1 - f.z0) / f.dur + Math.cos(u * Math.PI) * Math.PI * f.arc / f.dur;
  return { x, y, z, ang: Math.atan2((f.y1 - f.y0) / f.dur - dz, (f.x1 - f.x0) / f.dur) };
}
/** For the art: how long since this engine last shot (s). */
export const engineShotAgo = (w: World, wk: LavaWork) => w.elapsed - (states.get(w)?.shotAt.get(wk) ?? -99);

/** A gunner's part: to its engine (the first two crew one each, the third loads the catapult), and stand to it. */
function gunnerThink(w: World, d: Dino, road: Road, slot: number): boolean {
  const engines = road.works.filter((o) => isEngine(o.kind) && standing(o));
  if (!engines.length) return false;
  const e = engines.find((o) => o.kind === (slot === 1 ? "lance" : "catapult")) ?? engines[0];
  const x = e.x + (slot === 2 ? 26 : -26);
  const y = e.y + 18;
  if (Math.hypot(x - d.x, y - d.y) > 20) {
    march(d, x, y);
    return true;
  }
  if (d.state !== "idle") setState(d, "idle", d.x, d.y);
  d.dir = e.x > d.x ? 1 : -1;
  return true;
}

/** Once a second: each manned engine that's loaded shoots (the catapult at the castle, the spear launcher at towers + Yetis). */
function engineTick(w: World, s: State, road: Road) {
  for (const e of road.works) {
    if (!isEngine(e.kind) || !standing(e)) continue;
    // manned: one of theirs in a lava suit stood at it
    const manned = road.crew.some((id) => {
      const d = w.dinoById(id);
      return !!d && hasSuit(d) && Math.hypot(d.x - e.x, d.y - e.y) < 50;
    });
    if (!manned) continue;
    const kind = e.kind as "catapult" | "lance";
    if (w.elapsed - (s.shotAt.get(e) ?? -99) < ENGINE_CD[kind]) continue;
    const tgt = kind === "catapult" ? catapultTarget(w, e) : lanceTarget(w, e);
    if (!tgt) continue;
    s.shotAt.set(e, w.elapsed);
    const dist = Math.hypot(tgt.x - e.x, tgt.y - e.y);
    if (kind === "catapult") {
      s.shots.push({ kind: "boulder", x0: e.x, y0: e.y, z0: 70, x1: tgt.x, y1: tgt.y, z1: tgt.z, at: w.elapsed, dur: Math.max(0.6, dist / BOULDER_SPEED), arc: Math.min(340, dist * 0.42) });
      w.sfx("whoosh", e.x, e.y, 1, 0.5);
      w.sfx("thud", e.x, e.y, 0.8, 0.6);
    } else {
      s.shots.push({ kind: "spear", x0: e.x + (tgt.x > e.x ? 30 : -30), y0: e.y, z0: 34, x1: tgt.x, y1: tgt.y, z1: tgt.z, at: w.elapsed, dur: Math.max(0.3, dist / SPEAR_SPEED), arc: Math.min(90, dist * 0.07) });
      w.sfx("twang", e.x, e.y, 1, 0.5);
    }
    if (w.inView(e.x, e.y, 200)) w.particles.burst(P.Ember, e.x, e.y, 12, 80, { z: kind === "catapult" ? 70 : 34, vz: 70, g: 200, size: 3, max: 0.7, color: "#ffb03a" });
  }
}

/** The catapult's mark: the Yeti castle, if it's in reach (a spread of points over it), else a tower, else a Yeti. */
function catapultTarget(w: World, e: LavaWork): { x: number; y: number; z: number } | null {
  const c = yetiCastle(w);
  if (c && c.built > 0.05 && Math.hypot(c.x - e.x, c.y - e.y) < ENGINE_R) {
    const n = Math.floor(w.elapsed / ENGINE_CD.catapult);
    return { x: c.x + ((n * 37) % 160) - 80, y: c.y - 10 - ((n * 23) % 40), z: 30 };
  }
  return towerInReach(w, e) ?? yetiInReach(w, e, BOULDER_SPEED);
}
/** The spear launcher's mark: a lookout tower first (put out their eyes), else the nearest Yeti (led a little). */
function lanceTarget(w: World, e: LavaWork): { x: number; y: number; z: number } | null {
  return towerInReach(w, e) ?? yetiInReach(w, e, SPEAR_SPEED);
}
function towerInReach(w: World, e: LavaWork) {
  let best: { x: number; y: number; z: number } | null = null;
  let bd = ENGINE_R;
  for (const t of yetiTowers(w)) {
    if (t.built < 0.3 || t.hp <= 0) continue;
    const d = Math.hypot(t.x - e.x, t.y - e.y);
    if (d < bd) {
      bd = d;
      best = { x: t.x, y: t.y, z: TOWER_TOP * 0.6 * t.built };
    }
  }
  return best;
}
function yetiInReach(w: World, e: LavaWork, speed: number) {
  let best: { x: number; y: number; z: number } | null = null;
  let bd = ENGINE_R;
  for (const y of w.dinos) {
    if (y.species !== "yeti" || y.owner || y.health <= 0 || y.under || Math.abs(y.x - e.x) > bd) continue;
    const d = Math.hypot(y.x - e.x, y.y - e.y);
    if (d < bd && d > 80) {
      bd = d;
      const t = d / speed;
      best = { x: y.x + y.vx * t * 0.8, y: y.y + y.vy * t * 0.8, z: 30 };
    }
  }
  return best;
}

/** Every frame (from lavaKing.lavaArrowsTick): the shots fly and come down. */
export function engineShotsTick(w: World) {
  const s = states.get(w);
  if (!s) return;
  if (s.stuck.length) s.stuck = s.stuck.filter((k) => w.elapsed - k.t < 10);
  if (!s.shots.length) return;
  const keep: Shot[] = [];
  for (const f of s.shots) {
    const u = (w.elapsed - f.at) / f.dur;
    if (u < 1) {
      // a trail of embers + smoke behind it
      if (w.inView(f.x0, f.y0, 2200) && Math.floor((w.elapsed - f.at) * 30) % 2 === 0) {
        const p = shotAt(w, f);
        w.particles.spawn(P.Ember, p.x, p.y, { z: p.z, vz: -10, size: f.kind === "boulder" ? 4 : 2.5, max: 0.6, color: "#ffb03a" });
        if (f.kind === "boulder") w.particles.spawn(P.Smoke, p.x, p.y, { z: p.z, vz: 10, size: 10, max: 1, color: "rgba(60,40,36,0.5)" });
      }
      keep.push(f);
      continue;
    }
    land(w, s, f);
  }
  s.shots = keep;
}

function land(w: World, s: State, f: Shot) {
  const x = f.x1;
  const y = f.y1;
  if (f.kind === "boulder") {
    // it bursts: burning rock everywhere
    w.particles.burst(P.Ember, x, y, 30, 140, { z: 12, vz: 110, g: 260, size: 4, max: 1, color: "#ff9a3a" });
    w.particles.burst(P.Rock, x, y, 12, 110, { z: 12, vz: 90, g: 280, size: 4, max: 0.9, color: "#2b2126" });
    w.particles.burst(P.Smoke, x, y, 8, 60, { z: 10, vz: 40, size: 18, max: 1.6, color: "rgba(50,34,30,0.6)" });
    w.sfx("boom", x, y, 1, 0.8);
    for (const d of [...w.dinos]) if (d.species === "yeti" && !d.owner && d.health > 0 && Math.hypot(d.x - x, d.y - y) < BOULDER.r) burnYeti(w, d, BOULDER.yeti, x, y);
    lavaStrikeCastle(w, x, y, BOULDER.castle);
    hitYetiTower(w, x, y, 90, BOULDER.tower);
    scorch(w, x, y);
  } else {
    const len = Math.hypot(f.x1 - f.x0, f.y1 - f.y0) || 1;
    const dx = (f.x1 - f.x0) / len;
    const dy = (f.y1 - f.y0) / len;
    w.particles.burst(P.Ember, x, y, 16, 100, { z: 16, vz: 80, g: 240, size: 3, max: 0.8, color: "#ffb03a" });
    w.sfx("thunk", x, y, 1, 0.5);
    // it spears through whatever Yeti's in its line, near where it comes down
    for (const d of [...w.dinos]) {
      if (d.species !== "yeti" || d.owner || d.health <= 0) continue;
      const rx = d.x - (x - dx * 60);
      const ry = d.y - (y - dy * 60);
      const along = rx * dx + ry * dy;
      if (along < 0 || along > 120 || Math.abs(rx * -dy + ry * dx) > GIANT_SPEAR.r) continue;
      burnYeti(w, d, GIANT_SPEAR.yeti, f.x0, f.y0);
    }
    hitYetiTower(w, x, y, 70, GIANT_SPEAR.tower);
    s.stuck.push({ x, y, ang: Math.atan2(dy, dx), t: w.elapsed });
    if (s.stuck.length > 12) s.stuck.shift();
  }
  if (!w.flags.has(f.kind === "boulder" ? "lavaBoulderHit" : "lavaSpearHit") && w.inView(x, y, 300)) {
    w.flags.add(f.kind === "boulder" ? "lavaBoulderHit" : "lavaSpearHit");
    w.toast(f.kind === "boulder" ? "☄️" : "🔥", f.kind === "boulder" ? "A burning lava boulder came down on the Yetis! Fire goes right through a Yeti's armour." : "A giant lava spear struck home! Their lookout towers are what it's aimed at first.", x, y);
  }
}

/* ------------------------------ through a save ------------------------------ */

interface SavedBand {
  vi: number;
  to: SpokeTo;
  phase: Band["phase"];
  t: number;
  ids: number[];
  wp: number[];
  hearth: { hp: number; bearers: number[] } | null;
  marchAt: number;
}
/** A fire march under way, and when the next one's due (World.serialize via persist.ts). */
export function saveRoads(w: World): { bands: SavedBand[]; next: [number, number][] } | undefined {
  const s = states.get(w);
  if (!s) return undefined;
  const bands: SavedBand[] = [];
  const next: [number, number][] = [];
  s.roads.forEach((r) => {
    next.push([r.vi, Math.round(r.marchAt - w.elapsed)]);
    const b = r.band;
    if (!b) return;
    bands.push({ vi: r.vi, to: b.sp.to, phase: b.phase, t: Math.round(b.t), ids: [...b.ids], wp: b.ids.map((id) => b.wp.get(id) ?? 0), hearth: b.hearth ? { hp: b.hearth.hp, bearers: [...b.hearth.bearers] } : null, marchAt: 0 });
  });
  return { bands, next };
}
export function loadRoads(w: World, d: ReturnType<typeof saveRoads> | undefined) {
  if (!d) return;
  const s = stateOf(w);
  s.pending = (d.bands ?? []).map((b) => ({ ...b, marchAt: 0 }));
  for (const [vi, left] of d.next ?? []) roadFor(s, vi).marchAt = w.elapsed + Math.max(0, left);
}
/** Once its road is planned again after a load: the fire march takes up where it left off. */
function resume(w: World, s: State, road: Road) {
  if (!s.pending.length || road.band) return;
  const p = s.pending.find((b) => b.vi === road.vi);
  if (!p) return;
  const sp = road.spokes.find((x) => x.to === p.to);
  if (!sp) return;
  s.pending = s.pending.filter((b) => b !== p);
  const ids = p.ids.filter((id) => !!w.dinoById(id) || w.dinos.some((d) => d.id === id));
  if (!ids.length) return;
  const wp = new Map<number, number>();
  ids.forEach((id) => wp.set(id, Math.min(sp.wps.length - 1, p.wp[p.ids.indexOf(id)] ?? 0)));
  const bearers = p.hearth?.bearers.filter((id) => ids.includes(id)) ?? [];
  const lead = w.dinos.find((d) => d.id === ids[0]);
  road.band = {
    sp, ids, phase: p.phase, t: p.t, wp,
    hearth: p.hearth && bearers.length === 2 ? { x: lead?.x ?? 0, y: lead?.y ?? 0, hp: p.hearth.hp, bearers, carried: true, left: 0, hitT: -99 } : null,
  };
}
