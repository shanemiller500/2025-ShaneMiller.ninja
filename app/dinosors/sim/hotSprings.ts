/* ------------------------------------------------------------------ */
/*  Hot springs: warm pools where the ground runs hot.                 */
/*                                                                     */
/*  They bubble up where they make sense: in the foothills round the   */
/*  volcanoes, along the flanks of the mountain ranges, up in the      */
/*  snowy peaks and the high alps; spread out across the whole land.   */
/*  Placed once per world (from its terrain, so it's the same every    */
/*  time) and kept in the world's flags.                               */
/*                                                                     */
/*  They steam all year, hard in the cold. Anyone who needs warming    */
/*  goes there: our people (when it's nearer than a fire or home), the */
/*  Neanderthals, and the animals, predators and prey side by side.    */
/*  A hot spring is a place of peace: nobody hurts anybody there or    */
/*  round about it. Predators don't hunt there, people don't fight     */
/*  there, and any blow struck there does nothing.                     */
/* ------------------------------------------------------------------ */
import { isWalkTile, isWaterTile, REGION } from "./terrain";
import { hash2 } from "./rng";
import { P } from "./particles";
import { MAP_H, MAP_W, T, TILE, type Brute, type Dino, type Human } from "./types";
import type { World } from "./world";

export interface HotSpring {
  /** index in the world's list (stable: the order they were placed) */
  i: number;
  x: number;
  y: number;
  /** the pool's radius (px) */
  r: number;
}

/** Peace round a spring (px from its middle): no harm done to anyone in here. */
export const PEACE_R = 250;
/** Close enough to soak up the warmth (px from its middle). */
export const WARM_R = 130;
/** How far the cold will walk for one (px). */
export const SEEK_R = 1800;
/** Animals at one spring at once (the rest wait their turn). */
export const SPRING_CAP = 12;
/** Cold enough to go looking for one. */
export const COLD = 0.55;

const FLAG = "hotSprings:1";
const PREFIX = "hotSpring:";
const MAX = 12;
/** Springs at least this far apart (tiles). */
const SPACING = 38;

const cache = new WeakMap<World, HotSpring[]>();

/** The world's hot springs (placed the first time they're asked for, then read back from the flags). */
export function hotSprings(w: World): HotSpring[] {
  const hit = cache.get(w);
  if (hit) return hit;
  if (!w.flags.has(FLAG)) place(w);
  const list: HotSpring[] = [];
  w.flags.forEach((f) => {
    if (!f.startsWith(PREFIX)) return;
    const [, tx, ty, r] = f.split(":").map(Number);
    if (!Number.isFinite(tx) || !Number.isFinite(ty)) return;
    list.push({ i: 0, x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE, r: r || 44 });
  });
  list.sort((a, b) => a.x - b.x || a.y - b.y).forEach((s, i) => (s.i = i));
  cache.set(w, list);
  return list;
}

/** Forget the cached list (after a load / in tests that place their own). */
export function resetHotSprings(w: World) {
  cache.delete(w);
}

/** Put a hot spring at a spot (tests, or a player tool). */
export function addHotSpring(w: World, x: number, y: number, r = 46) {
  if (!w.flags.has(FLAG)) place(w);
  w.flags.add(`${PREFIX}${Math.floor(x / TILE)}:${Math.floor(y / TILE)}:${r}`);
  cache.delete(w);
  return hotSprings(w).find((s) => Math.abs(s.x - x) <= TILE && Math.abs(s.y - y) <= TILE)!;
}

/** Ground a pool can sit on (dry, open, not lava, not a cliff or a peak). */
function poolGround(t: T) {
  return isWalkTile(t) && !isWaterTile(t) && t !== T.Tar && t !== T.Volcano && t !== T.Cave && t !== T.Nest && t !== T.Ice;
}

/** Distance (in tiles, capped) from every tile to the nearest tile of a kind. */
function distanceTo(tiles: Uint8Array, hit: (t: T) => boolean, cap: number) {
  const dist = new Uint8Array(MAP_W * MAP_H).fill(255);
  let q: number[] = [];
  for (let i = 0; i < tiles.length; i++) if (hit(tiles[i] as T)) {
    dist[i] = 0;
    q.push(i);
  }
  for (let d = 1; d <= cap && q.length; d++) {
    const next: number[] = [];
    for (const i of q) {
      const x = i % MAP_W;
      const y = (i - x) / MAP_W;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
        const j = ny * MAP_W + nx;
        if (dist[j] !== 255) continue;
        dist[j] = d;
        next.push(j);
      }
    }
    q = next;
  }
  return dist;
}

/** Where the ground runs hot: near volcanoes, along the mountains, up in the snow. Best spots first, spread out. */
function place(w: World) {
  w.flags.add(FLAG);
  const tiles = w.terrain.tiles;
  const region = w.terrain.region;
  const dVolc = distanceTo(tiles, (t) => t === T.Volcano, 18);
  const dMount = distanceTo(tiles, (t) => t === T.Mountain || t === T.Cliff, 10);
  const seed = w.seed ?? 1;
  const camp = { tx: Math.floor(w.camp.x / TILE), ty: Math.floor(w.camp.y / TILE) };
  const cands: { tx: number; ty: number; s: number }[] = [];
  for (let ty = 4; ty < MAP_H - 4; ty++) {
    for (let tx = 4; tx < MAP_W - 4; tx++) {
      const i = ty * MAP_W + tx;
      // a pool needs room: the 5×5 round it all open ground
      let ok = true;
      for (let oy = -2; oy <= 2 && ok; oy++) for (let ox = -2; ox <= 2 && ok; ox++) if (!poolGround(tiles[i + oy * MAP_W + ox] as T)) ok = false;
      if (!ok) continue;
      if (Math.hypot(tx - camp.tx, ty - camp.ty) < 14) continue;
      if (w.lava?.heat && w.lava.heat[i] > 0) continue;
      const dv = dVolc[i];
      const dm = dMount[i];
      const rg = region[i];
      let geo = 0;
      // the foothills of a volcano (not on its slopes: the lava runs there)
      if (dv >= 5 && dv <= 18) geo += 3 - (dv - 5) * 0.14;
      // the flanks of the mountains
      if (dm >= 2 && dm <= 9) geo += 1.6 - (dm - 2) * 0.12;
      if (rg === REGION.peaks || rg === REGION.alps || rg === REGION.crags) geo += 0.9;
      if (tiles[i] === T.Snow) geo += 0.5;
      if (geo <= 1.2) continue;
      cands.push({ tx, ty, s: geo + hash2(tx, ty, seed + 4101) * 0.9 });
    }
  }
  cands.sort((a, b) => b.s - a.s);
  const picked: { tx: number; ty: number }[] = [];
  for (const c of cands) {
    if (picked.length >= MAX) break;
    if (picked.some((p) => Math.hypot(p.tx - c.tx, p.ty - c.ty) < SPACING)) continue;
    picked.push(c);
    const r = 40 + Math.floor(hash2(c.ty, c.tx, seed + 77) * 14);
    w.flags.add(`${PREFIX}${c.tx}:${c.ty}:${r}`);
  }
}

/** The hot spring at/near a spot (within `within` px of its middle), or null. */
export function springNear(w: World, x: number, y: number, within: number): HotSpring | null {
  let best: HotSpring | null = null;
  let bd = within;
  for (const s of hotSprings(w)) {
    const dx = Math.abs(s.x - x);
    const dy = Math.abs(s.y - y);
    if (dx > bd || dy > bd) continue;
    const d = Math.hypot(dx, dy);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}

/** Is this spot at a hot spring's peace (nobody hurts anybody here)? */
export function peaceAt(w: World, x: number, y: number) {
  const list = hotSprings(w);
  for (const s of list) if (Math.abs(s.x - x) < PEACE_R && Math.abs(s.y - y) < PEACE_R && Math.hypot(s.x - x, s.y - y) < PEACE_R) return true;
  return false;
}

/** Either of two at a spring: no fighting between them. */
export const peaceBetween = (w: World, a: { x: number; y: number }, b: { x: number; y: number }) => peaceAt(w, a.x, a.y) || peaceAt(w, b.x, b.y);

/** How warm a spring keeps you at this spot (0..1): full in the steam by the pool, fading out to WARM_R. */
export function springWarmth(w: World, x: number, y: number) {
  const s = springNear(w, x, y, WARM_R);
  if (!s) return 0;
  const d = Math.hypot(s.x - x, s.y - y);
  return Math.max(0, Math.min(1, 1.4 - d / WARM_R));
}

/** A spot round the pool's rim for someone (each their own: by id), out from the water by `out` px. */
export function rimSpot(s: HotSpring, id: number, out = 16) {
  const a = ((id * 2.399963) % (Math.PI * 2)) + 0.2;
  const r = s.r + out;
  return { x: s.x + Math.cos(a) * r, y: s.y + Math.sin(a) * r * 0.6 };
}

/** How hard it steams (0..1): a little all year, billowing in the cold. */
export function steamLevel(w: World, x: number, y: number) {
  return Math.min(1, 0.25 + Math.max(0, rawChill(w, x, y)) * 0.75);
}

/** The cold at a spot without any spring's warmth (snow.ts chill subtracts that). */
export function rawChill(w: World, x: number, y: number) {
  const sn = w.snow as unknown as { rawChill?: (w: World, x: number, y: number) => number; chill: (w: World, x: number, y: number) => number };
  return sn.rawChill ? sn.rawChill(w, x, y) : sn.chill(w, x, y);
}

/* ------------------------------ going there to warm up ------------------------------ */

interface Soak {
  spring: number;
  /** soaking till */
  until: number;
  /** warm again: won't need it till */
  warm: number;
}
const soaks = new WeakMap<object, Soak>();

/** Who's at / headed for each spring (animals + Neanderthals), for the crowd cap. */
function crowd(w: World, s: HotSpring) {
  let n = 0;
  for (const d of w.dinos) {
    const k = soaks.get(d);
    if (k && k.spring === s.i && k.warm <= w.elapsed) n++;
  }
  return n;
}

/**
 * The cold one's trip to a spring: a target to walk to, or to stay put at (true = soaking there now). Null = it
 * doesn't need one (warm enough, warmed up lately, or none in reach).
 */
function springTrip(w: World, u: Dino | Brute, cap: boolean): { x: number; y: number; at: boolean; s: HotSpring; first: boolean } | null {
  const now = w.elapsed;
  let k = soaks.get(u);
  if (k && k.warm > now) return null;
  const list = hotSprings(w);
  if (k && k.until > now) {
    const s = list[k.spring];
    if (!s) {
      soaks.delete(u);
      return null;
    }
    const p = rimSpot(s, u.id, u.kind === "dino" ? 14 + Math.min(40, (u as Dino).growth * 18) : 14);
    return { ...p, at: Math.hypot(p.x - u.x, p.y - u.y) < 30, s, first: false };
  }
  if (k && k.until <= now && k.until > 0) {
    // warmed through: off it goes for a good while
    k.warm = now + 160 + (u.id % 7) * 15;
    k.until = 0;
    return null;
  }
  if (rawChill(w, u.x, u.y) < COLD) return null;
  // the nearest spring in reach with room
  let best: HotSpring | null = null;
  let bd = SEEK_R;
  for (const s of list) {
    const d = Math.hypot(s.x - u.x, s.y - u.y);
    if (d < bd && (!cap || crowd(w, s) < SPRING_CAP)) {
      bd = d;
      best = s;
    }
  }
  if (!best) return null;
  const p = rimSpot(best, u.id, u.kind === "dino" ? 14 + Math.min(40, (u as Dino).growth * 18) : 14);
  const at = Math.hypot(p.x - u.x, p.y - u.y) < 30;
  if (!k) {
    k = { spring: best.i, until: 0, warm: 0 };
    soaks.set(u, k);
  }
  k.spring = best.i;
  // (a soak: about a minute, once it gets there)
  if (at) k.until = now + 45 + (u.id % 5) * 6;
  return { ...p, at, s: best, first: at };
}

/** An animal in the cold (behavior.ts thinkWalker): off to the nearest hot spring, then a long soak. True = handled. */
export function dinoSpringThink(w: World, d: Dino, setState: (d: Dino, s: Dino["state"], x?: number, y?: number) => void, emote: (d: Dino, icon: string, t: number) => void): boolean {
  if (d.owner || d.raider || d.clan || d.hunger > 0.75 || d.thirst > 0.7) return false;
  const trip = springTrip(w, d, true);
  if (!trip) return false;
  if (trip.at) {
    if (d.state !== "idle") setState(d, "idle", d.x, d.y);
    d.dir = trip.s.x > d.x ? 1 : -1;
    if (trip.first) {
      emote(d, "♨️", 2);
      if (w.inView(d.x, d.y)) w.discover("hotSpring", d.x, d.y);
    }
    return true;
  }
  if (d.state !== "wander" || Math.hypot(d.tx - trip.x, d.ty - trip.y) > 30) setState(d, "wander", trip.x, trip.y);
  return true;
}

/** A Neanderthal in the cold with nothing to fight (rivals.ts thinkBrute): the same. True = handled. */
export function bruteSpringThink(w: World, b: Brute, setB: (b: Brute, s: Brute["state"], x: number, y: number) => void, say: (b: Brute, t: string, s: number) => void): boolean {
  if (b.raid || b.war || b.captive || b.loot || b.haul || b.hold) return false;
  const trip = springTrip(w, b, false);
  if (!trip) return false;
  if (trip.at) {
    if (b.state !== "idle") setB(b, "idle", b.x, b.y);
    if (trip.first) say(b, "Ahhh. Warm.", 2);
    return true;
  }
  if (b.state !== "walk" || Math.hypot(b.tx - trip.x, b.ty - trip.y) > 30) setB(b, "walk", trip.x, trip.y);
  return true;
}

/** For our people (humans.ts warmSpot): the nearest spring with its warm rim spot, if one's in reach. */
export function springFor(w: World, h: Human, reach: number) {
  const s = springNear(w, h.x, h.y, reach);
  return s ? { s, ...rimSpot(s, h.id, 10) } : null;
}

/* ------------------------------ per frame ------------------------------ */

/** Steam rising off the pools (thicker in the cold), and a first-sight note. */
export function hotSpringsTick(w: World, dt: number) {
  for (const s of hotSprings(w)) {
    if (!w.inView(s.x, s.y, 200)) continue;
    const lvl = steamLevel(w, s.x, s.y);
    // (steam is only for the eye: its own dice, so the world's stay the same with or without it)
    if (Math.random() < dt * (1 + lvl * 5)) {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.random() * s.r * 0.8;
      w.particles.spawn(P.Steam, s.x + Math.cos(a) * rr, s.y + Math.sin(a) * rr * 0.55, {
        z: 2, vz: 16 + lvl * 26 + Math.random() * 10, vx: w.weather.wind * 14 + (Math.random() - 0.5) * 8, g: -4,
        size: 4 + lvl * 7 + Math.random() * 3, max: 1.8 + lvl * 1.6, color: `rgba(245,250,255,${0.14 + lvl * 0.2})`,
      });
    }
    if (!w.flags.has("hotSpringSeen")) {
      w.flags.add("hotSpringSeen");
      w.toast("♨️", "A hot spring! Warm water bubbling up from deep below, steaming hard in the cold. Anyone who needs warming comes here, people and animals alike, and it's a place of peace: nobody hurts anybody at a hot spring.", s.x, s.y);
    }
  }
}
