/* ------------------------------------------------------------------ */
/*  The volcano range: a small mountain range of tall, steep, jagged   */
/*  volcanoes standing shoulder to shoulder out on the burnt lands of  */
/*  the far east's great volcano (FIELD_VOLCANOES), working together:  */
/*                                                                     */
/*   • RANGE_CONES of them along a ridge across the slope, the middle  */
/*     one tallest and set back, their feet touching.                  */
/*   • Each pours a stream of lava down its front; the streams meet,   */
/*     and from there ONE great LAVA RIVER, as wide as the water       */
/*     rivers (RIVER_W tiles), runs on downhill over the land (the     */
/*     height map) till it reaches water, where it hisses away into    */
/*     steam. Real lava, kept molten: it burns what walks into it      */
/*     (Lava Monsters love it), burns plants along it, and melts stone */
/*     and walls laid across it. (Kept just below the heat that sets   */
/*     fires going all round, so it doesn't burn the land down.) Every */
/*     FORD_EVERY tiles it's crusted over into a FORD of cooled black  */
/*     rock you can walk across: it never cuts the land in two.        */
/*   • Every few minutes the range ERUPTS, one volcano after another   */
/*     down the line (CASCADE apart): fire and rocks thrown high, lava */
/*     raining down, and fresh lava pouring down the great river,      */
/*     cooling into new black rock along its banks.                    */
/*   • The land all round the range and along the river stays burnt    */
/*     black: the lava lands spread out a long way from the volcano.   */
/*                                                                     */
/*  Saved: where the range stands (one world flag per volcano: picked  */
/*  once, so later buildings never move a mountain). Everything else   */
/*  is worked out again from that and the clock. No world dice.        */
/* ------------------------------------------------------------------ */
import { kingdomMoved, kingdomSeat } from "./kingdomSeat";
import { beastDens } from "./beasts";
import { clearOfBuildings } from "./lavaHome";
import { lavaRain, onCone } from "./lavaFolk";
import { P } from "./particles";
import { isWaterTile } from "./terrain";
import { FAR_EAST_W, MAP_H, MAP_W, T, TILE } from "./types";
import type { World } from "./world";
import { castleSite } from "./yetiClan";

/** Which great volcanoes get a range: only the far east's (w.volcanoes[1]). The first volcano stands right by
 *  the people's camp, so it's kept on its own: the volcano range is well away from home. */
export const FIELD_VOLCANOES: readonly number[] = [1];
/** How many volcanoes in the range, and how far apart along the ridge (px). */
export const RANGE_CONES = 5;
export const SPACING = 200;
/** A range needs at least this many of them with room to stand. */
const RANGE_MIN = 4;
/** Their sizes along the ridge (× CONE): the middle one tallest. */
const SIZES = [1.0, 1.25, 1.55, 1.2, 0.95];
/** Where the range may stand: this far out from the great volcano (px). */
export const RANGE_R = { min: 820, max: 2600 };
/** Clear of anything built, and of the beasts' caves + dens (px). */
const CLEAR = 70;
const DEN_CLEAR = 360;
/** No volcano of the range this close to the Yetis' castle (px): there's a wide no-man's-land between them. */
const YETI_CLEAR = 1100;
/** A cone: how tall it stands (px, before its own size), how wide its foot. */
export const CONE = { h: 340, w: 160 };
/** The great river: the longest it runs (tiles along its middle), and how wide (tiles). */
export const RIVER_LEN = 56;
export const RIVER_W = 3;
/** The heat it's kept at: molten (over the 0.15 nothing walks into), but under the fire-starting 0.5. */
export const RIVER_HEAT = 0.46;
/** Every this many tiles down the great river, a crusted-over ford (cool: anyone can cross). */
export const FORD_EVERY = 10;
/** Is tile n down the great river's middle a ford's middle? */
export const isFord = (n: number) => n > 3 && n % FORD_EVERY === FORD_EVERY - 4;
/** Seconds between eruptions of the range, the rumbling before, the blast after, and between one volcano and the next. */
export const ERUPT_EVERY = 240;
export const RUMBLE = 18;
export const BLAST = 9;
export const CASCADE = 5;
/** Lava drops raining down when one blows, how far (px), and the fresh flows it sends down the river. */
const DROPS = 16;
const DROP_R = 300;
const FLOWS = 2;
/** How far round the range the land stays burnt (tiles), and along the river. */
const BURN_R = 16;
const BURN_RIVER = 3;

export interface FieldCone {
  /** which great volcano's range, and which of its volcanoes (0 = the first along the ridge) */
  vi: number;
  i: number;
  x: number;
  y: number;
  /** its size (× CONE) */
  s: number;
  /** its stream: tile by tile from its foot to where the streams meet (tile indices); a lone one's runs on its own */
  river: number[];
  /** a lone volcano standing out on its own (not one of the range): tall + skinny */
  lone?: boolean;
  /** how wide + how tall it's drawn (× its size): the lone ones are skinny */
  wd?: number;
  hs?: number;
}

/** The great river a range pours out. */
export interface GreatRiver {
  vi: number;
  /** its middle, tile by tile from where the streams meet (tile indices) */
  center: number[];
  /** every tile of it (its full width) */
  tiles: number[];
  /** the fords' tiles (kept cool) */
  fords: Set<number>;
}

interface Range {
  vi: number;
  /** the middle of the ridge (px) */
  x: number;
  y: number;
  /** which of the ridge's volcanoes stand (bit i = volcano i): one with no room is left out */
  mask: number;
}

interface Field {
  ranges: Range[];
  cones: FieldCone[];
  rivers: GreatRiver[];
  /** when the rivers were last traced (they're cut short by anything built across them since) */
  traced: number;
  acc: number;
  burnAcc: number;
  /** each cone's eruption count last second (a new one = it just blew) */
  blew: Map<string, number>;
  /** the lone volcanoes out round the lava lands (where they stand: saved) */
  lones: { vi: number; i: number; x: number; y: number }[];
  /** every molten tile (cached: build() clears it) */
  hot?: number[];
}
const fields = new WeakMap<World, Field>();

/** How many lone, tall, skinny volcanoes stand out round each field volcano's lava lands. */
export const LONE_CONES = 8;
/** Their numbers (FieldCone.i) start here (the range's are 0..RANGE_CONES-1). */
export const LONE_I = 10;
/** A lone volcano's stream: the longest it runs (tiles), and a crusted-over ford every so many tiles. */
export const LONE_RIVER = 24;
export const LONE_FORD = 8;
export const isLoneFord = (n: number) => n % LONE_FORD === LONE_FORD - 3;
/** How skinny + tall they're drawn (× CONE, × their size). */
const LONE_WD = 0.68;
const LONE_HS = 1.18;
/** No lone volcano closer than this to another volcano (px). */
const LONE_GAP = 400;
/** They stand out on the lava lands (tiles: the far east's ash country starts here). */
const LAVA_LANDS_X = 296;

const flagPre = "volcanoRange:";
const keyOf = (c: { vi: number; i: number }) => `${c.vi}:${c.i}`;

/** Every volcano of the range (placing it the first time it's asked). */
export function fieldCones(w: World): readonly FieldCone[] {
  return fieldOf(w).cones;
}
/** The great lava rivers (for the art + tests). */
export function greatRivers(w: World): readonly GreatRiver[] {
  return fieldOf(w).rivers;
}

function fieldOf(w: World): Field {
  let f = fields.get(w);
  if (f) return f;
  f = { ranges: [], cones: [], rivers: [], traced: -99, acc: 0, burnAcc: 99, blew: new Map(), lones: [] };
  fields.set(w, f);
  const saved = new Map<number, { x: number; y: number; mask: number }>();
  const stale: string[] = [];
  const lonesSaved = new Map<string, { x: number; y: number }>();
  w.flags.forEach((fl) => {
    const lm = /^volcanoCone:(\d+):(\d+):(\d+):(\d+)$/.exec(fl);
    if (lm) {
      if (FIELD_VOLCANOES.includes(Number(lm[1]))) lonesSaved.set(`${lm[1]}:${lm[2]}`, { x: Number(lm[3]), y: Number(lm[4]) });
      else stale.push(fl);
      return;
    }
    // (older saves had scattered volcanoes, one flag each: the range replaces them)
    if (fl.startsWith("volcanoField:")) stale.push(fl);
    const m = /^volcanoRange:(\d+):(\d+):(\d+):(\d+)$/.exec(fl);
    if (!m) return;
    if (!FIELD_VOLCANOES.includes(Number(m[1]))) stale.push(fl);
    else saved.set(Number(m[1]), { x: Number(m[2]), y: Number(m[3]), mask: Number(m[4]) });
  });
  stale.forEach((fl) => w.flags.delete(fl));
  w.volcanoes.forEach((v, vi) => {
    if (!v || v.x <= 0 || !FIELD_VOLCANOES.includes(vi)) return;
    const at = saved.get(vi) ?? placeRange(w, vi);
    if (!at) return;
    if (!saved.has(vi)) w.flags.add(`${flagPre}${vi}:${Math.round(at.x)}:${Math.round(at.y)}:${at.mask}`);
    f!.ranges.push({ vi, x: at.x, y: at.y, mask: at.mask });
  });
  // the range first (it picks its ground), then the lone volcanoes round about
  build(w, f);
  w.volcanoes.forEach((v, vi) => {
    if (!v || v.x <= 0 || !FIELD_VOLCANOES.includes(vi)) return;
    for (let k = 0; k < LONE_CONES; k++) {
      const i = LONE_I + k;
      const got = lonesSaved.get(`${vi}:${i}`) ?? placeLone(w, f!, vi, k);
      if (!got) continue;
      if (!lonesSaved.has(`${vi}:${i}`)) w.flags.add(`volcanoCone:${vi}:${i}:${Math.round(got.x)}:${Math.round(got.y)}`);
      f!.lones.push({ vi, i, x: got.x, y: got.y });
    }
  });
  build(w, f);
  return f;
}

/** Where lone volcano k of volcano vi goes: out round the lava lands, clear of the range, its river, the kingdom + each other. */
function placeLone(w: World, f: Field, vi: number, k: number): { x: number; y: number } | null {
  const v = w.volcanoes[vi];
  const yetis = castleSite(w);
  const river = new Set<number>();
  for (const r of f.rivers) for (const i of r.tiles) river.add(i);
  for (const c of f.cones) for (const i of c.river) river.add(i);
  const others = [...f.cones.map((c) => ({ x: c.x, y: c.y })), ...f.lones.map((l) => ({ x: l.x, y: l.y }))];
  // (going round, each a little further out: they spread over the lava lands)
  const a0 = hashN(vi * 17 + k * 5, w.seed + 313) * Math.PI * 2;
  for (let n = 0; n < 60; n++) {
    const a = a0 + n * 2.39996;
    const r = 700 + ((k * 311 + n * 97) % 1900);
    const x = v.x + Math.cos(a) * r;
    const y = v.y + 120 + Math.sin(a) * r * 0.75;
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (tx < LAVA_LANDS_X) continue;
    if (!fitForCone(w, x, y) || nearSeat(w, x, y) || !clearOfBuildings(w, x, y, CLEAR)) continue;
    if (yetis && Math.hypot(yetis.x - x, yetis.y - y) < YETI_CLEAR) continue;
    if (beastDens(w).some((d) => Math.hypot(d.x - x, d.y - y) < DEN_CLEAR)) continue;
    if (others.some((o) => Math.hypot(o.x - x, o.y - y) < LONE_GAP)) continue;
    // (not standing on a river)
    let wet = false;
    for (let dy = -2; dy <= 1 && !wet; dy++) for (let dx = -3; dx <= 3 && !wet; dx++) if (river.has((ty + dy) * MAP_W + tx + dx)) wet = true;
    if (wet) continue;
    return { x, y };
  }
  return null;
}

function hashN(a: number, seed: number) {
  let h = (a * 374761393 + seed * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/* ------------------------------ where it stands ------------------------------ */

/** Downhill from (x, y) (px): a unit vector, worked out from the height map either side; else away from `from`. */
function downhill(w: World, x: number, y: number, from: { x: number; y: number }) {
  const H = w.terrain.height;
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  const h = (ax: number, ay: number) => H[Math.max(0, Math.min(MAP_H - 1, ay)) * MAP_W + Math.max(0, Math.min(MAP_W - 1, ax))];
  let gx = 0;
  let gy = 0;
  for (const r of [3, 6]) {
    gx += h(tx + r, ty) - h(tx - r, ty);
    gy += h(tx, ty + r) - h(tx, ty - r);
  }
  let dx = -gx;
  let dy = -gy;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) {
    dx = x - from.x;
    dy = y - from.y;
  }
  const n = Math.hypot(dx, dy) || 1;
  return { x: dx / n, y: dy / n };
}

/** The range's volcanoes for a ridge centred on (x, y), flowing `d`: along the ridge across it, the middle set back. */
function ridgeOf(w: World, vi: number, x: number, y: number, d: { x: number; y: number }) {
  // (the ridge runs across the slope; kept mostly east-west so they stand side by side on screen)
  let rx = -d.y;
  let ry = d.x;
  if (Math.abs(ry) > Math.abs(rx)) {
    rx = 1;
    ry = 0;
  }
  const n = Math.hypot(rx, ry) || 1;
  rx /= n;
  ry /= n;
  const out: { i: number; x: number; y: number; s: number }[] = [];
  for (let i = 0; i < RANGE_CONES; i++) {
    const off = (i - (RANGE_CONES - 1) / 2) * SPACING;
    const back = (2 - Math.abs(i - (RANGE_CONES - 1) / 2)) * 28;
    out.push({ i, x: x + rx * off - d.x * back, y: y + ry * off * 0.7 - Math.abs(d.y) * back * 0.5 - back * 0.4, s: SIZES[i % SIZES.length] * (0.94 + hashN(vi * 31 + i * 7, w.seed) * 0.12) });
  }
  return out;
}

/** Where the streams meet: just out in front of the middle of the ridge, downhill (px). */
const meetOf = (x: number, y: number, d: { x: number; y: number }) => ({ x: x + d.x * 150, y: y + Math.max(0.35, d.y) * 150 + 40 });

/** Pick where the range stands: round the volcano, the spot where it fits and its river runs furthest. */
function placeRange(w: World, vi: number): { x: number; y: number; mask: number } | null {
  const v = w.volcanoes[vi];
  const yetis = castleSite(w);
  let best: { x: number; y: number; mask: number; score: number } | null = null;
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * Math.PI * 2;
    for (let ri = 0; ri <= 8; ri++) {
      const r = RANGE_R.min + ((RANGE_R.max - RANGE_R.min) * ri) / 8;
      const x = v.x + Math.cos(a) * r;
      const y = v.y + 120 + Math.sin(a) * r * 0.7;
      const d = downhill(w, x, y, v);
      const cones = ridgeOf(w, vi, x, y, d);
      const ok = cones.filter((c) => fitForCone(w, c.x, c.y) && !nearSeat(w, c.x, c.y) && !(yetis && Math.hypot(yetis.x - c.x, yetis.y - c.y) < YETI_CLEAR) && clearOfBuildings(w, c.x, c.y, CLEAR) && !beastDens(w).some((dn) => Math.hypot(dn.x - c.x, dn.y - c.y) < DEN_CLEAR));
      // (at least RANGE_MIN of them, and always the tall middle one)
      if (ok.length < RANGE_MIN || !ok.some((c) => c.i === (RANGE_CONES - 1) >> 1)) continue;
      const mask = ok.reduce((m, c) => m | (1 << c.i), 0);
      const m = meetOf(x, y, d);
      const center = traceMiddle(w, Math.floor(m.x / TILE), Math.floor(m.y / TILE), d, new Set());
      if (center.length < 10) continue;
      // (a long river; and one that ends in water is the best of all)
      const end = center[center.length - 1];
      const wet = end !== undefined && intoWater(w, end % MAP_W, Math.floor(end / MAP_W));
      // (out in the lava lands east of the far east, if it fits there: that's what they were added for)
      const score = center.length + (wet ? 12 : 0) + ok.length * 6 - r / 250 + (x >= FAR_EAST_W * TILE ? 25 : 0);
      if (!best || score > best.score) best = { x, y, mask, score };
    }
  }
  return best ? { x: best.x, y: best.y, mask: best.mask } : null;
}

/** Room for a cone's foot: on the map, dry, no mountain/cliff/cave under the whole tall cone, off the great volcano. */
function fitForCone(w: World, x: number, y: number) {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  if (tx < 5 || ty < 8 || tx >= MAP_W - 5 || ty >= MAP_H - 4) return false;
  for (let dy = -9; dy <= 3; dy++) for (let dx = -4; dx <= 4; dx++) {
    // (its peak may stand up against the mountains along the top of the map)
    if (ty + dy < 0) continue;
    const t = w.terrain.tiles[(ty + dy) * MAP_W + tx + dx] as T;
    // (no cave mouth or cliff half under it; mountains standing behind it are fine, it's drawn in front of them)
    if (t === T.Cliff || t === T.Cave) return false;
    if (t === T.Mountain && dy > -4) return false;
    if (dy >= -2 && Math.abs(dx) <= 3 && isWaterTile(t)) return false;
  }
  return !onCone(w, x, y) && !w.volcanoes.some((v) => Math.hypot(v.x - x, v.y - y) < 620);
}

/** Is this (px) a cone's foot (things keep off it)? */
export function onFieldCone(w: World, x: number, y: number, pad = 0) {
  return fieldOf(w).cones.some((c) => Math.hypot((c.x - x) / (CONE.w * c.s * (c.wd ?? 1) + pad), (c.y - y) / (CONE.w * c.s * (c.wd ?? 1) * 0.4 + pad)) < 1);
}

/* ------------------------------ the rivers ------------------------------ */

/** No volcano of the range, nor its river, this close to a kingdom's seat (px): the castle ring + room round it. */
const SEAT_CLEAR = 820;
const nearSeat = (w: World, x: number, y: number) => FIELD_VOLCANOES.some((vi) => kingdomMoved(w, vi) && Math.hypot(x - kingdomSeat(w, vi).x, (y - kingdomSeat(w, vi).y) * 1.3) < SEAT_CLEAR);

const okTile = (w: World, x: number, y: number) => {
  if (x < 1 || y < 1 || x >= MAP_W - 1 || y >= MAP_H - 1) return false;
  if (nearSeat(w, (x + 0.5) * TILE, (y + 0.5) * TILE)) return false;
  const t = w.terrain.tiles[y * MAP_W + x] as T;
  return t !== T.Mountain && t !== T.Cliff && t !== T.Cave && clearOfBuildings(w, (x + 0.5) * TILE, (y + 0.5) * TILE, 30);
};

/** Lay the range's volcanoes, their streams, and the great river (again, every so often: buildings cut it short). */
function build(w: World, f: Field) {
  f.cones = [];
  f.rivers = [];
  f.hot = undefined;
  for (const r of f.ranges) {
    const v = w.volcanoes[r.vi];
    const d = downhill(w, r.x, r.y, v);
    for (const c of ridgeOf(w, r.vi, r.x, r.y, d)) if (r.mask & (1 << c.i)) f.cones.push({ vi: r.vi, i: c.i, x: c.x, y: c.y, s: c.s, river: [] });
    const m = meetOf(r.x, r.y, d);
    const mx = Math.floor(m.x / TILE);
    const my = Math.floor(m.y / TILE);
    // each volcano's stream: from its foot, straight down to where they meet
    for (const c of f.cones.filter((o) => o.vi === r.vi)) {
      const fx = Math.floor(c.x / TILE);
      const fy = Math.floor(c.y / TILE) + 1;
      c.river = line(fx, fy, mx, my).filter((i) => okTile(w, i % MAP_W, Math.floor(i / MAP_W)) && !isWaterTile(w.terrain.tiles[i] as T));
    }
    // the great river, from where they meet
    const center = traceMiddle(w, mx, my, d, new Set());
    const tiles = new Set<number>();
    const fords = new Set<number>();
    center.forEach((i, n) => {
      const x = i % MAP_W;
      const y = Math.floor(i / MAP_W);
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        if (Math.abs(ox) + Math.abs(oy) > 1) continue;
        const ax = x + ox;
        const ay = y + oy;
        if (!okTile(w, ax, ay) || isWaterTile(w.terrain.tiles[ay * MAP_W + ax] as T)) continue;
        tiles.add(ay * MAP_W + ax);
      }
      // a ford: everything of the river within reach of this point of its middle, crusted over
      if (isFord(n)) {
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) fords.add((y + oy) * MAP_W + x + ox);
      }
    });
    f.rivers.push({ vi: r.vi, center, tiles: Array.from(tiles), fords });
  }
  // the lone volcanoes, each with its own stream winding off downhill to JOIN the great river (or another stream
  // that does): one river network. (One too far from it all runs off on its own, as before.)
  const taken = new Set<number>();
  for (const r of f.rivers) for (const i of r.tiles) taken.add(i);
  const lones = f.lones.map((l) => {
    const s = 0.9 + hashN(l.vi * 31 + l.i * 7, w.seed + 5) * 0.35;
    const c: FieldCone = { vi: l.vi, i: l.i, x: l.x, y: l.y, s, river: [], lone: true, wd: LONE_WD, hs: LONE_HS };
    const d = downhill(w, l.x, l.y, w.volcanoes[l.vi]);
    const fx = Math.floor(l.x / TILE) + (Math.abs(d.x) > 0.5 ? Math.sign(d.x) * 2 : 0);
    const fy = Math.floor(l.y / TILE) + 2;
    return { c, d, fx, fy };
  });
  const net = f.rivers.length ? towardRivers(w, f, lones.map((o) => o.c)) : null;
  // (nearest the great river first: the further ones then join the streams already laid, as branches do)
  // (its stream starts just below its foot: a step or two further down if that's still under the cone)
  if (net) for (const o of lones) for (let k = 0; k < 3 && !(net.g[o.fy * MAP_W + o.fx] < Infinity); k++) o.fy++;
  const order = lones.map((o) => ({ o, g: net ? net.g[o.fy * MAP_W + o.fx] : Infinity })).sort((p, q) => p.g - q.g);
  const streams = new Set<number>();
  for (const { o, g } of order) {
    const { c, d, fx, fy } = o;
    let path: number[] | null = null;
    if (net && g <= JOIN_MAX) {
      path = [];
      let i = fy * MAP_W + fx;
      for (let n = 0; n < JOIN_MAX * 2 && i >= 0; n++) {
        path.push(i);
        // (it meets the great river, or a stream already running into it: that's where it joins)
        if (net.g[i] === 0 || streams.has(i)) break;
        i = net.next[i];
      }
      if (i < 0) path = null;
    }
    c.river = path ?? traceMiddle(w, fx, fy, { x: d.x, y: Math.max(0.3, d.y) }, taken, LONE_RIVER);
    for (const i of c.river) {
      taken.add(i);
      streams.add(i);
    }
    f.cones.push(c);
  }
  f.traced = w.elapsed;
}

/** The longest a lone volcano's stream winds to join the great river (cost, about tiles). */
export const JOIN_MAX = 150;
/** How much a stream hates running uphill (× the rise, per tile). */
const UPHILL = 90;

/**
 * Every tile's way down to the great river: one search out from the river over the land, cheapest = shortest
 * with the least climbing (lava runs downhill), round mountains, cliffs, water, cones + anything built.
 * `g` = how far (cost) to the river, `next` = the next tile on the way there (-1: none / the river itself).
 */
function towardRivers(w: World, f: Field, lones: FieldCone[]): { g: Float64Array; next: Int32Array } {
  const N = MAP_W * MAP_H;
  const H = w.terrain.height;
  const g = new Float64Array(N).fill(Infinity);
  const next = new Int32Array(N).fill(-1);
  // (each tile's "can lava run here" worked out once, when first reached)
  const ok = new Int8Array(N);
  const feet = [...f.cones, ...lones];
  const can = (x: number, y: number) => {
    const i = y * MAP_W + x;
    if (!ok[i]) {
      const px = (x + 0.5) * TILE;
      const py = (y + 0.5) * TILE;
      const fine = okTile(w, x, y) && !isWaterTile(w.terrain.tiles[i] as T) && !onCone(w, px, py) && !feet.some((c) => Math.hypot((c.x - px) / (CONE.w * c.s * (c.wd ?? 1)), (c.y - py) / (CONE.w * c.s * (c.wd ?? 1) * 0.4)) < 1);
      ok[i] = fine ? 1 : 2;
    }
    return ok[i] === 1;
  };
  // a little binary heap of tiles by cost
  const heap: number[] = [];
  const push = (i: number) => {
    heap.push(i);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (g[heap[p]] <= g[heap[k]]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]];
      k = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = k * 2 + 1;
        const r = l + 1;
        let m = k;
        if (l < heap.length && g[heap[l]] < g[heap[m]]) m = l;
        if (r < heap.length && g[heap[r]] < g[heap[m]]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]];
        k = m;
      }
    }
    return top;
  };
  for (const r of f.rivers) for (const i of r.tiles) {
    if (r.fords.has(i)) continue;
    g[i] = 0;
    push(i);
  }
  const done = new Uint8Array(N);
  while (heap.length) {
    const b = pop();
    if (done[b]) continue;
    done[b] = 1;
    if (g[b] > JOIN_MAX) break;
    const bx = b % MAP_W;
    const by = (b - bx) / MAP_W;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      if (!ox && !oy) continue;
      const ax = bx + ox;
      const ay = by + oy;
      if (ax < 1 || ay < 1 || ax >= MAP_W - 1 || ay >= MAP_H - 1) continue;
      const a = ay * MAP_W + ax;
      if (done[a] || !can(ax, ay)) continue;
      // (no slipping diagonally between two blocked tiles)
      if (ox && oy && (!can(bx, ay) || !can(ax, by))) continue;
      // lava runs a → b: dearer the more it'd have to climb; a touch of wobble so it winds like a river
      const rise = Math.max(0, H[b] - H[a]);
      const cost = (ox && oy ? 1.414 : 1) * (1 + rise * UPHILL) + hashN(a, w.seed + 717) * 0.35;
      if (g[b] + cost < g[a]) {
        g[a] = g[b] + cost;
        next[a] = b;
        push(a);
      }
    }
  }
  return { g, next };
}

/** Tiles in a straight line from a to b (inclusive). */
function line(x0: number, y0: number, x1: number, y1: number): number[] {
  const out: number[] = [];
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  let last = -1;
  for (let k = 0; k <= n; k++) {
    const x = Math.round(x0 + ((x1 - x0) * k) / n);
    const y = Math.round(y0 + ((y1 - y0) * k) / n);
    const i = y * MAP_W + x;
    if (i !== last) out.push(i);
    last = i;
  }
  return out;
}

/**
 * The great river's middle: from (sx, sy) on downhill tile by tile, keeping on the way it's going (a river
 * doesn't zig-zag), never back up toward the range, till it reaches water, rock, something built, or runs its length.
 */
function traceMiddle(w: World, sx: number, sy: number, d0: { x: number; y: number }, taken: Set<number>, len = RIVER_LEN): number[] {
  const H = w.terrain.height;
  const out: number[] = [];
  const seen = new Set<number>();
  let x = sx;
  let y = sy;
  let dx = Math.round(d0.x) || 0;
  let dy = Math.round(d0.y) || 1;
  for (let n = 0; n < len; n++) {
    const i = y * MAP_W + x;
    const t = w.terrain.tiles[i] as T;
    if (isWaterTile(t) || !okTile(w, x, y) || taken.has(i)) break;
    if (n > 2 && onCone(w, (x + 0.5) * TILE, (y + 0.5) * TILE)) break;
    out.push(i);
    seen.add(i);
    let nx = -1;
    let ny = -1;
    let score = Infinity;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      if (!ox && !oy) continue;
      const ax = x + ox;
      const ay = y + oy;
      if (ax < 1 || ay < 1 || ax >= MAP_W - 1 || ay >= MAP_H - 1) continue;
      const j = ay * MAP_W + ax;
      if (seen.has(j)) continue;
      const tt = w.terrain.tiles[j] as T;
      if (tt === T.Mountain || tt === T.Cliff || tt === T.Cave) continue;
      if (!isWaterTile(tt) && !okTile(w, ax, ay)) continue;
      // (never doubling back beside itself, never back up toward the range)
      if (ox && oy && seen.has(y * MAP_W + ax) && seen.has(ay * MAP_W + x)) continue;
      const back = ox * d0.x + oy * d0.y < -0.3 ? 0.08 : 0;
      const turn = (ox !== dx ? 0.01 : 0) + (oy !== dy ? 0.01 : 0);
      const s = H[j] + back + turn + hashN(j, w.seed + 91) * 0.006;
      if (s < score) {
        score = s;
        nx = ax;
        ny = ay;
      }
    }
    if (nx < 0) break;
    dx = nx - x;
    dy = ny - y;
    x = nx;
    y = ny;
  }
  return out;
}

/** Every hot tile of the range's lava (the streams + the great river, less its fords). */
/** The molten river tile nearest (x, y) within r (px), or null: somewhere a Lava Monster can dip in to charge up. */
export function nearestRiverTile(w: World, x: number, y: number, r: number): { x: number; y: number } | null {
  const f = fieldOf(w);
  if (!f.hot) f.hot = hotTiles(f);
  let best: { x: number; y: number } | null = null;
  let bd = r;
  for (const i of f.hot) {
    const px = ((i % MAP_W) + 0.5) * TILE;
    if (Math.abs(px - x) > bd) continue;
    const py = (Math.floor(i / MAP_W) + 0.5) * TILE;
    const dist = Math.hypot(px - x, py - y);
    if (dist < bd && w.lava.heat[i] > 0.3) {
      bd = dist;
      best = { x: px, y: py };
    }
  }
  return best;
}

/**
 * A spot to dip in for Lava Monster `id`: one of the molten tiles within r of (x, y), picked by its id (and
 * changing every few minutes), so they spread out up and down all the rivers rather than crowding the nearest
 * bend. Kept off the tiles taken by `others` (other dippers' spots, px). Null: no river in reach.
 */
export function riverSpotFor(w: World, x: number, y: number, r: number, id: number, others: readonly { x: number; y: number }[] = []): { x: number; y: number } | null {
  const f = fieldOf(w);
  if (!f.hot) f.hot = hotTiles(f);
  const near: { x: number; y: number }[] = [];
  for (const i of f.hot) {
    const px = ((i % MAP_W) + 0.5) * TILE;
    if (Math.abs(px - x) > r) continue;
    const py = (Math.floor(i / MAP_W) + 0.5) * TILE;
    if (Math.hypot(px - x, py - y) > r || w.lava.heat[i] <= 0.3) continue;
    if (others.some((o) => Math.hypot(o.x - px, o.y - py) < SPOT_GAP)) continue;
    near.push({ x: px, y: py });
  }
  if (!near.length) return nearestRiverTile(w, x, y, r);
  return near[Math.floor(hashN(id * 13 + Math.floor(w.elapsed / 240), w.seed + 29) * near.length)];
}
/** Dippers keep this far apart along the rivers (px). */
const SPOT_GAP = 70;

function hotTiles(f: Field): number[] {
  const out = new Set<number>();
  for (const c of f.cones) c.river.forEach((i, n) => {
    if (!(c.lone && isLoneFord(n))) out.add(i);
  });
  for (const r of f.rivers) for (const i of r.tiles) out.add(i);
  for (const r of f.rivers) r.fords.forEach((i) => out.delete(i));
  return Array.from(out);
}

/** Every river tile (for tests): the streams cone by cone. */
export function fieldRivers(w: World): readonly { cone: FieldCone; tiles: number[] }[] {
  return fieldOf(w).cones.map((cone) => ({ cone, tiles: cone.river }));
}

/* ------------------------------ eruptions ------------------------------ */

/** Each cone's own clock (s into the range's cycle): one after another down the ridge. */
const offsetOf = (c: FieldCone) => (c.lone ? (c.vi * 97 + c.i * 61) % ERUPT_EVERY : (c.vi * 97) % ERUPT_EVERY + (RANGE_CONES - 1 - c.i) * CASCADE);
const clockOf = (w: World, c: FieldCone) => (w.elapsed + offsetOf(c)) % ERUPT_EVERY;
const cycleOf = (w: World, c: FieldCone) => Math.floor((w.elapsed + offsetOf(c)) / ERUPT_EVERY);

/**
 * For the art: how it's going right now. `rumble` (0..1) rises through the last seconds before it blows (it
 * shakes and smokes harder), `blast` (1 → 0) the seconds after it went.
 */
export function conePhase(w: World, c: FieldCone): { rumble: number; blast: number } {
  const t = clockOf(w, c);
  return {
    rumble: t > ERUPT_EVERY - RUMBLE ? (t - (ERUPT_EVERY - RUMBLE)) / RUMBLE : 0,
    blast: t < BLAST ? 1 - t / BLAST : 0,
  };
}

/** Once a second (from lavaTick): the rivers kept molten, the land kept burnt, and the range erupting in its turn. */
export function volcanoFieldTick(w: World, dt = 1) {
  const f = fieldOf(w);
  f.acc += dt;
  if (f.acc < 1) return;
  f.acc = 0;
  // (laid again now and then: something built across the river cuts it short)
  if (w.elapsed - f.traced > 20 || w.elapsed < f.traced) build(w, f);
  for (const i of hotTiles(f)) {
    const h = w.lava.heat[i];
    if (h < RIVER_HEAT) w.lava.warm(w, i % MAP_W, Math.floor(i / MAP_W), RIVER_HEAT - h, true);
  }
  // where the great river runs into water: clouds of steam
  for (const r of f.rivers) {
    const end = r.center[r.center.length - 1];
    if (end === undefined) continue;
    const ex = end % MAP_W;
    const ey = Math.floor(end / MAP_W);
    const px = (ex + 0.5) * TILE;
    const py = (ey + 0.5) * TILE;
    if (w.inView(px, py, 160) && intoWater(w, ex, ey)) {
      for (let k = 0; k < 5; k++) w.particles.spawn(P.Steam, px + (k - 2) * 14, py, { vz: 40 + k * 10, size: 20, max: 2.4, color: "rgba(235,235,235,0.65)" });
      if (Math.floor(w.elapsed) % 2 === 0) w.sfx("hiss", px, py, 0.6);
    }
  }
  for (const c of f.cones) {
    const n = cycleOf(w, c);
    const was = f.blew.get(keyOf(c));
    f.blew.set(keyOf(c), n);
    if (was !== undefined && n > was) erupt(w, f, c);
  }
  f.burnAcc += 1;
  if (f.burnAcc >= 15) {
    f.burnAcc = 0;
    // the lava lands: burnt black all round the range and along the river
    for (const r of f.ranges) scorchAround(w, r.x, r.y, BURN_R, 0.8);
    for (const c of f.cones) {
      scorchAround(w, c.x, c.y, Math.round(6 * c.s), 0.9);
      // nothing grows on its foot or in its stream
      const fr = Math.ceil((CONE.w * c.s) / TILE);
      for (let dy = -2; dy <= 1; dy++) for (let dx = -fr; dx <= fr; dx++) w.burnPlantsAt(c.x + dx * TILE, c.y + dy * TILE, 1);
    }
    for (const r of f.rivers) r.center.forEach((i, n) => {
      if (n % 2 === 0) scorchAround(w, (i % MAP_W + 0.5) * TILE, (Math.floor(i / MAP_W) + 0.5) * TILE, BURN_RIVER, 0.75);
    });
    w.fire.version++;
  }
}

/** One of the range blows: fire, rocks + smoke thrown high, lava raining down, fresh lava down the great river. */
function erupt(w: World, f: Field, c: FieldCone) {
  for (let k = 0; k < DROPS; k++) lavaRain(w, c.x, c.y - 20, DROP_R * c.s);
  // fresh lava pours down: out where the streams meet, and on down the river (cooling into new rock on its banks)
  const r = c.lone ? null : f.rivers.find((o) => o.vi === c.vi);
  const start = r?.center[0] ?? c.river[0] ?? c.river[c.river.length - 1] ?? Math.floor(c.y / TILE + 2) * MAP_W + Math.floor(c.x / TILE);
  for (let k = 0; k < FLOWS; k++) w.lava.spawn(start % MAP_W + (k ? 1 : -1), Math.floor(start / MAP_W), 1.1 + c.s * 0.3);
  scorchAround(w, c.x, c.y, Math.round(8 * c.s), 0.95);
  w.fire.version++;
  if (!w.inView(c.x, c.y, 1000)) return;
  const top = CONE.h * c.s;
  w.particles.burst(P.Ember, c.x, c.y, 80, 300, { z: top, vz: 420, g: 220, size: 5, max: 2, color: "#ffb03a" });
  w.particles.burst(P.Rock, c.x, c.y, 16, 220, { z: top, vz: 320, g: 260, size: 6, max: 1.6, color: "#2b2126" });
  w.particles.burst(P.Smoke, c.x, c.y, 20, 90, { z: top + 30, vz: 110, size: 40, max: 4, color: "rgba(40,32,30,0.65)" });
  w.sfx("boom", c.x, c.y, 1.3, 0.55);
  w.sfx("rumble", c.x, c.y, 1, 0.5);
  if (!w.flags.has("fieldErupt")) {
    w.flags.add("fieldErupt");
    w.toast("🌋", "The VOLCANO RANGE is erupting! Its volcanoes go off one after another down the ridge: lava rains down all round, and fresh lava pours down the great lava river they all feed. Keep clear when they start to rumble!", c.x, c.y);
  }
}

/** Does the river end on the edge of water? */
function intoWater(w: World, x: number, y: number) {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const ax = x + dx;
    const ay = y + dy;
    if (ax >= 0 && ay >= 0 && ax < MAP_W && ay < MAP_H && isWaterTile(w.terrain.tiles[ay * MAP_W + ax] as T)) return true;
  }
  return false;
}

/** Keep the ground round (x, y) burnt black. */
function scorchAround(w: World, x: number, y: number, r: number, amt: number) {
  const cx = Math.floor(x / TILE);
  const cy = Math.floor(y / TILE);
  for (let ty = cy - r; ty <= cy + r; ty++) for (let tx = cx - r; tx <= cx + r; tx++) {
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H || Math.hypot(tx - cx, (ty - cy) * 1.4) > r + 0.5) continue;
    const i = ty * MAP_W + tx;
    if (isWaterTile(w.terrain.tiles[i] as T) || w.fire.burnt[i] >= amt) continue;
    w.fire.burnt[i] = amt;
    w.fire.scorched.add(i);
  }
}
