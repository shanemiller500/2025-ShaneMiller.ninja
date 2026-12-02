/* ------------------------------------------------------------------ */
/*  The Yetis' ICE BRIDGES over the lava rivers.                      */
/*                                                                     */
/*  A Yeti war party marching on the burnt lands that comes to a       */
/*  river of lava across its way (the volcano range's great lava       */
/*  rivers: volcanoField.ts) doesn't stand at the bank. The war party  */
/*  halts there, breathes the cold into the lava and lays slabs of ice  */
/*  across it, a deck two tiles wide, a tile at a time, and marches    */
/*  over. The lava under the deck can't touch whoever's on it (anyone: */
/*  a bridge is a bridge). A finished bridge stays (a world flag), so  */
/*  the next war party marches straight over it.                      */
/*                                                                     */
/*  No world dice.                                                     */
/* ------------------------------------------------------------------ */
import { MAP_H, MAP_W, TILE } from "./types";
import type { World } from "./world";

/** How far ahead of the warlord (px) a lava river across its way is spotted. */
export const SPOT_AHEAD = 10 * TILE;
/** The longest crossing they'll bridge (tiles). */
export const MAX_SPAN = 12;
/** One Yeti's work on one tile of deck (s). */
export const TILE_WORK = 2.2;
/** Lava this hot is a river they need a bridge over. */
const HOT = 0.15;

export interface IceBridge {
  /** deck tiles, bank to bank, in the order they're laid (pairs: two tiles wide) */
  steps: number[][];
  /** 0..1 laid */
  built: number;
  flag: string;
}

interface Bridges {
  list: IceBridge[];
  deck: Set<number>;
  loaded: boolean;
}
const state = new WeakMap<World, Bridges>();
function stateOf(w: World): Bridges {
  let s = state.get(w);
  if (!s) state.set(w, (s = { list: [], deck: new Set(), loaded: false }));
  if (!s.loaded) {
    s.loaded = true;
    // (the finished bridges come back from the save: one flag each, its two ends)
    w.flags.forEach((f) => {
      if (!f.startsWith("iceBridge:")) return;
      const [x0, y0, x1, y1] = f.slice(10).split(":").map(Number);
      const steps = layout(x0, y0, x1, y1);
      if (steps) add(s!, { steps, built: 1, flag: f });
    });
  }
  return s;
}
function add(s: Bridges, b: IceBridge) {
  s.list.push(b);
  if (b.built >= 1) for (const st of b.steps) for (const i of st) s.deck.add(i);
}

/** Every ice bridge (laid or going up), for the art. */
export const iceBridges = (w: World): readonly IceBridge[] => stateOf(w).list;
/** Is there finished ice deck on tile i (the lava under it can't touch whoever's on it)? */
export const onIceBridge = (w: World, i: number) => state.get(w)?.deck.has(i) ?? false;
/** How many deck steps of it are laid. */
export const stepsLaid = (b: IceBridge) => Math.floor(b.built * b.steps.length + 1e-6);

/** The deck from tile (x0, y0) to (x1, y1): a line of steps, each two tiles wide (side by side across the way). */
function layout(x0: number, y0: number, x1: number, y1: number): number[][] | null {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  if (!(n >= 0) || n > MAX_SPAN + 2) return null;
  // (the second tile of each step: to the side, across the line of the bridge)
  const across = Math.abs(x1 - x0) >= Math.abs(y1 - y0) ? [0, 1] : [1, 0];
  const steps: number[][] = [];
  for (let k = 0; k <= n; k++) {
    const tx = Math.round(x0 + ((x1 - x0) * k) / Math.max(1, n));
    const ty = Math.round(y0 + ((y1 - y0) * k) / Math.max(1, n));
    const step: number[] = [];
    for (const [ax, ay] of [[0, 0], across]) {
      const x = tx + ax;
      const y = ty + ay;
      if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) step.push(y * MAP_W + x);
    }
    steps.push(step);
  }
  return steps;
}

const hotAt = (w: World, tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H && w.lava.heat[ty * MAP_W + tx] > HOT;

/**
 * A river of lava across the way from (x, y) toward (gx, gy), close ahead: the crossing to bridge (the last dry
 * tile on this bank to the first on the far one), or null (no lava ahead, already bridged, or too wide).
 */
export function lavaAcross(w: World, x: number, y: number, gx: number, gy: number) {
  const d = Math.hypot(gx - x, gy - y);
  if (d < TILE) return null;
  const ux = (gx - x) / d;
  const uy = (gy - y) / d;
  let first = -1;
  for (let s = 0; s <= SPOT_AHEAD; s += TILE / 2) {
    const tx = Math.floor((x + ux * s) / TILE);
    const ty = Math.floor((y + uy * s) / TILE);
    if (hotAt(w, tx, ty) && !onIceBridge(w, ty * MAP_W + tx)) {
      first = s;
      break;
    }
  }
  if (first < 0) return null;
  const px = x + ux * first;
  const py = y + uy * first;
  const hot = (qx: number, qy: number) => hotAt(w, Math.floor(qx / TILE), Math.floor(qy / TILE));
  const end = (b: { tx: number; ty: number }) => ({ x: (b.tx + 0.5) * TILE, y: (b.ty + 0.5) * TILE });
  // a bridge of theirs over this river close by already: they go over that one
  for (const br of stateOf(w).list) {
    if (br.built < 1) continue;
    const e0 = br.steps[0][0];
    const e1 = br.steps[br.steps.length - 1][0];
    const ends = [e0, e1].map((i) => ({ tx: i % MAP_W, ty: Math.floor(i / MAP_W) }));
    const mid = br.steps[Math.floor(br.steps.length / 2)][0];
    if (Math.hypot((mid % MAP_W) * TILE - px, Math.floor(mid / MAP_W) * TILE - py) > 8 * TILE) continue;
    const [a, b] = Math.hypot(end(ends[0]).x - x, end(ends[0]).y - y) <= Math.hypot(end(ends[1]).x - x, end(ends[1]).y - y) ? ends : [ends[1], ends[0]];
    return { a, b, bank: end(a), far: end(b), existing: true };
  }
  // straight across it, the shortest way over (not slantwise along it), from dry ground to dry ground
  let best: { a: { tx: number; ty: number }; b: { tx: number; ty: number }; span: number } | null = null;
  for (let k = 0; k < 16; k++) {
    const th = (k / 16) * Math.PI;
    const dx = Math.cos(th);
    const dy = Math.sin(th);
    let f = 0;
    while (f < (MAX_SPAN + 1) * TILE && hot(px + dx * f, py + dy * f)) f += TILE / 2;
    let bk = 0;
    while (bk < (MAX_SPAN + 1) * TILE && hot(px - dx * bk, py - dy * bk)) bk += TILE / 2;
    const span = f + bk;
    if (span > MAX_SPAN * TILE || (best && span >= best.span)) continue;
    const e1 = { tx: Math.floor((px + dx * (f + TILE * 0.5)) / TILE), ty: Math.floor((py + dy * (f + TILE * 0.5)) / TILE) };
    const e2 = { tx: Math.floor((px - dx * (bk + TILE * 0.5)) / TILE), ty: Math.floor((py - dy * (bk + TILE * 0.5)) / TILE) };
    if (hotAt(w, e1.tx, e1.ty) || hotAt(w, e2.tx, e2.ty)) continue;
    // (both ends on ground they can stand on: not a cliff or bare mountain)
    if (!w.nav.passable("bigDino", end(e1).x, end(e1).y) || !w.nav.passable("bigDino", end(e2).x, end(e2).y)) continue;
    // (the near end on the side they're coming from)
    const nearFirst = Math.hypot(end(e2).x - x, end(e2).y - y) <= Math.hypot(end(e1).x - x, end(e1).y - y);
    const na = nearFirst ? e2 : e1;
    const fb = nearFirst ? e1 : e2;
    // it has to take them over, the way they're going: the near end behind the lava, the far end well ahead of it
    const along = (q: { tx: number; ty: number }) => (end(q).x - px) * ux + (end(q).y - py) * uy;
    if (along(na) > -TILE * 0.25 || along(fb) < TILE) continue;
    // (and point mostly that way: not off sideways out of the end of a lava pool)
    const bl = Math.hypot(end(fb).x - end(na).x, end(fb).y - end(na).y) || 1;
    if (((end(fb).x - end(na).x) * ux + (end(fb).y - end(na).y) * uy) / bl < 0.5) continue;
    best = { a: na, b: fb, span };
  }
  if (!best) return null;
  return { a: best.a, b: best.b, bank: end(best.a), far: end(best.b), existing: false };
}

/** Start an ice bridge over that crossing (or the one already going up there). */
export function startBridge(w: World, a: { tx: number; ty: number }, b: { tx: number; ty: number }): IceBridge | null {
  const s = stateOf(w);
  const near = s.list.find((o) => {
    const e = o.steps[0][0];
    return Math.abs((e % MAP_W) - a.tx) <= 2 && Math.abs(Math.floor(e / MAP_W) - a.ty) <= 2;
  });
  if (near) return near;
  const steps = layout(a.tx, a.ty, b.tx, b.ty);
  if (!steps) return null;
  const br: IceBridge = { steps, built: 0, flag: `iceBridge:${a.tx}:${a.ty}:${b.tx}:${b.ty}` };
  add(s, br);
  return br;
}

/** `crew` Yetis lay ice on it for dt seconds. True once it's finished (it's saved then, and walkable). */
export function layIce(w: World, br: IceBridge, crew: number, dt: number) {
  if (br.built >= 1) return true;
  br.built = Math.min(1, br.built + (crew * dt) / (TILE_WORK * br.steps.length));
  if (br.built < 1) return false;
  const s = stateOf(w);
  for (const st of br.steps) for (const i of st) s.deck.add(i);
  w.flags.add(br.flag);
  w.nav.version++;
  if (!w.flags.has("iceBridgeSeen")) {
    w.flags.add("iceBridgeSeen");
    const i = br.steps[Math.floor(br.steps.length / 2)][0];
    w.toast("🧊", "The Yetis have bridged a river of LAVA with ICE! Their war party breathed the cold into it and laid slabs of ice across, and marched over. The bridge stays: the next war party goes straight across.", (i % MAP_W) * TILE, Math.floor(i / MAP_W) * TILE);
  }
  return true;
}
