/* ------------------------------------------------------------------ */
/*  Beavers (giant ones: Castoroides of the Ice Age) and their dams.   */
/*                                                                     */
/*  A pair settles on a small stream (STREAMS), well away from camp,   */
/*  where it runs narrow between dry banks. They build a dam across    */
/*  it a stick at a time: off to a tree near the stream, gnaw (some    */
/*  trees come down, chewed to a stump), carry the stick back in their */
/*  teeth, push it into the dam. The dam grows. Finished, it backs the */
/*  stream up into a little pond behind it (the land there floods to   */
/*  shallow water, for good), fish move in, the beavers build a lodge  */
/*  in it, and from then on they swim out, dive for fish, and sit and  */
/*  eat them. The fish come back, slowly.                              */
/*                                                                     */
/*  Like real beavers, a family doesn't stop at one dam: once the    */
/*  main one (with the lodge) is up, they build more along the same   */
/*  stretch of stream, up and down from it (a dam complex), each one  */
/*  backing up its own pond, so the stream steps down in sections.    */
/*                                                                     */
/*  Nothing here is saved: where the dams go comes from the terrain    */
/*  (the same every time), and a finished dam is known by its pond     */
/*  (pond tiles are terrain edits, which are). Beavers + pond fish use */
/*  their own dice, so the rest of the world plays out the same.       */
/* ------------------------------------------------------------------ */
import { addDino, emote, setState, sizeOf } from "./dinos";
import { P } from "./particles";
import { makeRng, pick, type Rng } from "./rng";
import { isWaterTile, STREAMS } from "./terrain";
import { MAP_H, MAP_W, T, TILE, type Dino, type FishSchool, type Plant } from "./types";
import type { World } from "./world";

export const isBeaver = (d: Pick<Dino, "species">) => d.species === "beaver";

/** Sticks a dam takes. */
export const DAM_STICKS = 12;
/** Beavers per family (one family per stretch of stream), and how many families the land has at most. */
const PAIR = 2;
const MAX_DAMS = 5;
/** Family homes the streams have room for: the first MAX_DAMS have beavers from the start, the rest wait for a pair to move in. */
const MAX_FAMILIES = 9;
/** Dams in one family's complex (the main one + the ones up and down the stream from it); a new pair builds the first 3. */
export const DAMS_PER_COLONY = 5;
const FIRST_DAMS = 3;
/** How high a dam can be raised: each level backs up a bigger pond (pond size x this, by level). */
export const MAX_LEVEL = 3;
const POND_GROW = [1, 1.35, 1.7];
/** Seconds between kits born in a family (while it has its pond, fish and room), and the most one family grows to. */
const BREED_EVERY = 180;
const CLAN_MAX = 16;
/** Seconds between a crowded family sending a pair off to start a clan of their own. */
const MOVE_OUT_EVERY = 360;
/** Rows of stream between two dams of one complex (each pond needs its own stretch), and how far it spreads (px). */
const DAM_GAP = 7;
const COLONY_R = 900;
/** No dam this close to the camp (px). */
const CAMP_CLEAR = 1100;
/** How far a beaver goes for a tree (px from its dam). */
const TREE_R = 360;
/** Seconds: gnawing a stick off a tree, diving for a fish, eating it. */
const CHEW = 3;
const DIVE = 1.6;
const EAT = 4.5;
/** Seconds between fishing trips (each beaver). */
const FISH_EVERY = 45;
/** Seconds before a lost beaver is replaced (someone ate it). */
const REPLACE = 240;
/** The pond behind a dam: an oval this big (tiles), this far upstream (tiles). */
const POND = { rx: 3.2, ry: 2.1, up: 3 };

export interface DamSite {
  id: number;
  /** the dam: a row of stream tiles, bank to bank */
  ty: number;
  tx0: number;
  tx1: number;
  /** the pond's middle (px) + size (px) */
  px: number;
  py: number;
  rx: number;
  ry: number;
  /** sticks in so far */
  sticks: number;
  done: boolean;
  /** how high it's built (0 = not finished, 1..MAX_LEVEL): a higher dam holds a bigger pond */
  level: number;
  /** sticks in so far towards raising it a level */
  raise: number;
  /** a family home with nobody there yet (a pair can move in) */
  vacant?: boolean;
  /** the family's main dam (the one with the lodge) this one belongs to: its id (its own, for the main one) */
  colony: number;
}

interface Life {
  rng: Rng;
  acc: number;
  sites: DamSite[] | null;
  seeded: boolean;
  /** each dam: when a lost beaver may next be replaced */
  backAt: Map<number, number>;
  /** each family: when its next kit is due, and when it may next send a pair away */
  breedAt: Map<number, number>;
  moveAt: Map<number, number>;
}
const lives = new WeakMap<World, Life>();
function lifeOf(w: World): Life {
  let l = lives.get(w);
  if (!l) lives.set(w, (l = { rng: makeRng(w.seed * 271 + 17), acc: 0, sites: null, seeded: false, backAt: new Map(), breedAt: new Map(), moveAt: new Map() }));
  return l;
}

const tileAt = (w: World, tx: number, ty: number) => (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H ? T.Deep : (w.terrain.tiles[ty * MAP_W + tx] as T));
const dryLand = (t: T) => t === T.Grass || t === T.Dirt || t === T.Sand || t === T.Forest || t === T.Jungle;

/** A river a family claimed for itself: `beaverRiver:<tx>:<ty>` (the stream tile they settled by). */
const RIVER_FLAG = "beaverRiver:";
/** Their dams' ids start here (clear of the streams' own). */
const CLAIMED_ID = 1000;
/** At most this many claimed rivers. */
const MAX_CLAIMED = 8;
/** A beaver this close to a small river with no dam near it settles there (px)... */
export const NEW_RIVER_R = 320;
/** ...and "no dam near" means none of the others within this (px). */
const OWN_STRETCH = 600;

/** Is this tile inside a site's pond oval? */
function inPondTile(s: DamSite, tx: number, ty: number) {
  const x = tx * TILE + TILE / 2;
  const y = ty * TILE + TILE / 2;
  return ((x - s.px) / s.rx) ** 2 + ((y - s.py) / s.ry) ** 2 <= 1;
}

/**
 * Where the dams go: along each small stream in this world, the first narrow stretch (1–3 tiles of
 * water between dry banks, no rapids) about a third and two thirds of the way down, well away from
 * camp, with dry land upstream to flood. The same every time for a world.
 */
export function damSites(w: World): DamSite[] {
  const l = lifeOf(w);
  if (l.sites) return l.sites;
  const mains: { site: DamSite; st: (typeof STREAMS)[number]; frac: number }[] = [];
  // the main dam of each family: one per stream (the first good stretch, about a third of the way down, else two thirds)
  for (const st of STREAMS) {
    if (w.terrain.gen < st.gen || mains.length >= MAX_FAMILIES) continue;
    for (const frac of [0.35, 0.65, 0.5]) {
      const site = siteNear(w, st, frac, (px, py) => !mains.some((o) => Math.hypot(o.site.px - px, o.site.py - py) < 600));
      if (!site) continue;
      site.id = mains.length + 1;
      site.colony = site.id;
      // the first families are there from the start; homes past that wait for a pair to move in
      if (mains.length >= MAX_DAMS) site.vacant = true;
      mains.push({ site, st, frac });
      break;
    }
  }
  // then the rest of each complex: more dams along the same stream, nearest first, each with a stretch of its own.
  // (in rounds: everyone's first three exactly as they always were, so old saves' ponds still match up;
  // then the extra dams a growing clan builds; then new family homes further along the streams, empty for now)
  const out: DamSite[] = [];
  let id = mains.length;
  const fams = new Map<number, DamSite[]>();
  const fracsNear = (f0: number) => {
    const fr: number[] = [];
    for (let f = 0.08; f <= 0.92; f += 0.03) fr.push(f);
    return fr.sort((a, b) => Math.abs(a - f0) - Math.abs(b - f0));
  };
  const grow = (m: (typeof mains)[number], upTo: number, all: () => DamSite[]) => {
    const fam = fams.get(m.site.id) ?? [m.site];
    fams.set(m.site.id, fam);
    for (const frac of fracsNear(m.frac)) {
      if (fam.length >= upTo) break;
      const site = siteNear(w, m.st, frac, (px, py, ty) =>
        Math.hypot(px - m.site.px, py - m.site.py) < COLONY_R
        && fam.every((o) => Math.abs(o.ty - ty) >= DAM_GAP)
        && !all().some((o) => o.colony !== m.site.colony && Math.hypot(o.px - px, o.py - py) < 600));
      if (!site) continue;
      site.id = ++id;
      site.colony = m.site.id;
      fam.push(site);
    }
    return fam;
  };
  const placed = () => [...out, ...mains.map((o) => o.site)];
  for (const m of mains) out.push(...grow(m, FIRST_DAMS, placed).filter((x) => !out.includes(x)));
  for (const m of mains) for (const x of grow(m, DAMS_PER_COLONY, placed)) if (!out.includes(x)) out.push(x);
  // new family homes: good stretches well away from every dam so far (a pair from a crowded clan moves in)
  for (const st of STREAMS) {
    if (w.terrain.gen < st.gen) continue;
    for (let frac = 0.06; frac <= 0.94; frac += 0.04) {
      if (mains.length >= MAX_FAMILIES) break;
      const site = siteNear(w, st, frac, (px, py, ty) => !placed().some((o) => Math.hypot(o.px - px, o.py - py) < 640 || (Math.abs(o.ty - ty) < DAM_GAP && Math.abs(o.px - px) < 400)));
      if (!site) continue;
      site.id = ++id;
      site.colony = site.id;
      site.vacant = true;
      const m = { site, st, frac };
      mains.push(m);
      out.push(site);
      for (const x of grow(m, DAMS_PER_COLONY, placed)) if (!out.includes(x)) out.push(x);
    }
  }
  // rivers beavers have claimed for themselves (claimRiver below): saved as flags, back where they were
  const claimed: [number, number][] = [];
  w.flags.forEach((f) => {
    if (!f.startsWith(RIVER_FLAG)) return;
    const [a, b] = f.slice(RIVER_FLAG.length).split(":").map(Number);
    if (Number.isFinite(a) && Number.isFinite(b)) claimed.push([a, b]);
  });
  claimed.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  claimed.forEach(([tx, ty], k) => {
    const site = siteAround(w, tx, ty, (px, py) => !out.some((o) => Math.hypot(o.px - px, o.py - py) < 300));
    if (!site) return;
    site.id = CLAIMED_ID + k;
    site.colony = site.id;
    out.push(site);
  });
  // a dam built before (in a save) shows as its pond: it's finished, and as high as its pond is big
  for (const s of out) if (pondFlooded(w, s)) {
    s.done = true;
    s.sticks = DAM_STICKS;
    let lv = 1;
    for (let k = 2; k <= MAX_LEVEL; k++) if (floodedAt(w, s, k)) lv = k;
    setLevel(s, lv);
  }
  l.sites = out;
  // a family home someone moved into (in a save): its beavers are there, or its pond is
  for (const s of out) if (s.vacant && (s.done || w.dinos.some((d) => isBeaver(d) && Math.hypot(d.homeX - s.px, d.homeY - s.py) < 40))) s.vacant = false;
  return out;
}

/**
 * A dam site on this stream about `frac` of the way down: the first narrow stretch near there (1-3 tiles of
 * water between dry banks, no rapids), well away from camp and the volcanoes, with dry land upstream to flood.
 */
function siteNear(w: World, st: (typeof STREAMS)[number], frac: number, free: (px: number, py: number, ty: number) => boolean): DamSite | null {
  const t = w.terrain;
  const seg = Math.min(st.pts.length - 2, Math.floor(frac * (st.pts.length - 1)));
  const k = frac * (st.pts.length - 1) - seg;
  const sx = Math.round(st.pts[seg][0] + (st.pts[seg + 1][0] - st.pts[seg][0]) * k);
  const sy = Math.round(st.pts[seg][1] + (st.pts[seg + 1][1] - st.pts[seg][1]) * k);
  return siteAround(w, sx, sy, free);
}

/** A dam site near stream tile (sx, sy): the first narrow stretch within a few rows (see siteNear), or null. */
function siteAround(w: World, sx: number, sy: number, free: (px: number, py: number, ty: number) => boolean): DamSite | null {
  const t = w.terrain;
  for (let dy = -4; dy <= 4; dy++) {
    const ty = sy + dy;
    // the run of stream water across this row
    let tx0 = -1;
    for (let x = sx - 6; x <= sx + 6; x++) if (tileAt(w, x, ty) === T.River) {
      tx0 = x;
      break;
    }
    if (tx0 < 0) continue;
    let tx1 = tx0;
    while (tileAt(w, tx1 + 1, ty) === T.River && tx1 - tx0 < 6) tx1++;
    // (1-5 tiles of water: the streams were widened, widenWaters.ts)
    if (tx1 - tx0 > 4 || !dryLand(tileAt(w, tx0 - 1, ty)) || !dryLand(tileAt(w, tx1 + 1, ty))) continue;
    let rapid = false;
    for (let x = tx0; x <= tx1; x++) if (t.rapids[ty * MAP_W + x]) rapid = true;
    if (rapid) continue;
    const px = ((tx0 + tx1 + 1) / 2) * TILE;
    const py = (ty - POND.up) * TILE + TILE / 2;
    if (Math.hypot(px - w.camp.x, py - w.camp.y) < CAMP_CLEAR) continue;
    // (not on a volcano's slopes: the Lava Monsters would have them)
    if (w.volcanoes.some((v) => Math.hypot(px - v.x, py - v.y) < 1000)) continue;
    if (!free(px, py, ty)) continue;
    const site: DamSite = { id: 0, ty, tx0, tx1, px, py, rx: POND.rx * TILE, ry: POND.ry * TILE, sticks: 0, done: false, level: 0, raise: 0, colony: 0 };
    // there must be room to flood: mostly dry land (or stream) upstream, no deep water, no cliffs
    let ok = 0;
    let bad = 0;
    for (let y = ty - 6; y < ty; y++) for (let x = tx0 - 4; x <= tx1 + 4; x++) {
      if (!inPondTile(site, x, y)) continue;
      const tt = tileAt(w, x, y);
      // (a pond already flooded there, in a save: it was land before)
      const was = x >= 0 && y >= 0 && x < MAP_W && y < MAP_H ? (t.base[y * MAP_W + x] as T) : T.Deep;
      if (dryLand(tt) || tt === T.River || (tt === T.Shallow && (dryLand(was) || was === T.River))) ok++;
      else bad++;
    }
    if (ok < 8 || bad > 2) continue;
    return site;
  }
  return null;
}

/** The pond is there: its middle is shallow water where the land used to be dry. */
function pondFlooded(w: World, s: DamSite) {
  const tx = Math.floor(s.px / TILE);
  const ty = Math.floor(s.py / TILE);
  const i = ty * MAP_W + tx;
  return w.terrain.tiles[i] === T.Shallow && w.terrain.base[i] !== T.Shallow;
}

/** The pond's size at a dam level (1 = as first built; 0 = no dam, the first size). */
function setLevel(s: DamSite, lv: number) {
  s.level = lv;
  const k = POND_GROW[Math.max(0, Math.min(MAX_LEVEL, lv) - 1)];
  s.rx = POND.rx * TILE * k;
  s.ry = POND.ry * TILE * k;
}

/** Flooded out to a level's size: shallow water out past the pond a level down, where it was land. */
function floodedAt(w: World, s: DamSite, lv: number) {
  const mid = (POND_GROW[lv - 1] + POND_GROW[lv - 2]) / 2;
  for (const sx of [-1, 1]) {
    const tx = Math.floor((s.px + sx * POND.rx * TILE * mid) / TILE);
    const ty = Math.floor(s.py / TILE);
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) continue;
    const i = ty * MAP_W + tx;
    if (w.terrain.tiles[i] === T.Shallow && w.terrain.base[i] !== T.Shallow) return true;
  }
  return false;
}

/** Is this tile one of another dam's (it must never be flooded over)? */
function damTile(w: World, s: DamSite, tx: number, ty: number) {
  const all = lifeOf(w).sites ?? [];
  return all.some((o) => o !== s && ty === o.ty && tx >= o.tx0 - 1 && tx <= o.tx1 + 1);
}

/** Flood the pond behind a dam to its current size (only rows upstream of it; never over another dam). */
function flood(w: World, s: DamSite) {
  const tx0 = Math.floor((s.px - s.rx) / TILE) - 1;
  const tx1 = Math.ceil((s.px + s.rx) / TILE) + 1;
  const ty0 = Math.floor((s.py - s.ry) / TILE) - 1;
  for (let ty = ty0; ty < s.ty; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (!inPondTile(s, tx, ty) || damTile(w, s, tx, ty)) continue;
      const t = tileAt(w, tx, ty);
      if (dryLand(t) || t === T.River || t === T.Swamp || t === T.Mud) w.terrain.setTile(tx, ty, T.Shallow);
    }
  }
  // what grew there is under water now
  const before = w.plants.length;
  w.plants = w.plants.filter((p) => !inPond(s, p.x, p.y));
  if (w.plants.length !== before) w.plantsDirty = true;
}

/**
 * Room to raise this dam a level: the bigger pond would only cover land a pond can flood, not another dam,
 * not our walls or buildings, and stays well clear of the camp.
 */
export function canRaise(w: World, s: DamSite) {
  if (!s.done || s.level >= MAX_LEVEL) return false;
  const k = POND_GROW[s.level];
  const rx = POND.rx * TILE * k;
  const ry = POND.ry * TILE * k;
  if (Math.hypot(s.px - w.camp.x, s.py - w.camp.y) < CAMP_CLEAR + rx) return false;
  const big: DamSite = { ...s, rx, ry };
  let bad = 0;
  for (let ty = Math.floor((s.py - ry) / TILE) - 1; ty < s.ty; ty++) {
    for (let tx = Math.floor((s.px - rx) / TILE) - 1; tx <= Math.ceil((s.px + rx) / TILE) + 1; tx++) {
      if (!inPondTile(big, tx, ty) || inPondTile(s, tx, ty)) continue;
      if (damTile(w, s, tx, ty) || w.tribe.wallAt(tx, ty)) return false;
      const t = tileAt(w, tx, ty);
      if (!(dryLand(t) || t === T.River || t === T.Swamp || t === T.Mud || t === T.Shallow)) bad++;
    }
  }
  if (bad > 3) return false;
  if (w.colony.buildings.some((b) => Math.hypot((b.x - s.px) / (rx + 40), (b.y - s.py) / (ry + 40)) < 1)) return false;
  return true;
}

/** Inside a site's pond (px). */
export function inPond(s: DamSite, x: number, y: number) {
  return ((x - s.px) / s.rx) ** 2 + ((y - s.py) / s.ry) ** 2 < 0.85;
}

/** The family's main dam: home (its pond has the lodge). */
const siteOf = (w: World, d: Dino) => damSites(w).find((s) => s.colony === s.id && Math.hypot(s.px - d.homeX, s.py - d.homeY) < 40) ?? null;
/** Outside the whole dam complex and its foraging range, rather than just away gathering sticks. */
function displaced(w: World, d: Dino, home: DamSite) {
  return Math.hypot(d.x - home.px, d.y - home.py) > COLONY_R
    && colonyDams(w, home).every((s) => Math.hypot(d.x - s.px, d.y - s.py) > TREE_R + NEW_RIVER_R);
}
/** The dams of one family, main first, then in the order they build them (nearest the main one first). */
export const colonyDams = (w: World, s: DamSite) => damSites(w).filter((o) => o.colony === s.colony);
/** How many beavers a family has (everyone whose home is its main pond). */
export const clanSize = (w: World, main: DamSite) => w.dinos.filter((d) => isBeaver(d) && d.health > 0 && Math.hypot(d.homeX - main.px, d.homeY - main.py) < 40).length;
/** How many dams a family this size builds: a pair builds 3; every two more beavers past four, one more (up to 5). */
export const damsFor = (n: number) => Math.min(DAMS_PER_COLONY, FIRST_DAMS + Math.max(0, Math.floor((n - 4) / 2)));
/** How high a family this size raises a dam: the main one goes up first, the rest once the clan is big. */
export const levelFor = (n: number, main: boolean) => Math.min(MAX_LEVEL, 1 + (n >= (main ? 4 : 7) ? 1 : 0) + (n >= (main ? 7 : 10) ? 1 : 0));
/** The most beavers a family's ponds can feed: more dams and bigger ponds, more beavers. */
export function clanRoom(w: World, main: DamSite) {
  const ponds = colonyDams(w, main).filter((s) => s.done);
  return Math.min(CLAN_MAX, PAIR + ponds.length * 2 + ponds.reduce((n, s) => n + Math.max(0, s.level - 1), 0) * 2);
}
/**
 * The dam the family is working on: the first of theirs not finished yet (as many as the family is big
 * enough for), else one they can raise higher. Null = nothing to do.
 */
export function workSite(w: World, main: DamSite) {
  const n = Math.max(PAIR, clanSize(w, main));
  const fam = colonyDams(w, main).slice(0, damsFor(n));
  return fam.find((s) => !s.done) ?? fam.find((s) => s.level < levelFor(n, s === main) && canRaise(w, s)) ?? null;
}
/**
 * The nearest good dam site on any small river within `reach` of (x, y) (narrow, dry banks, room to flood,
 * away from camp + the volcanoes), clear of every other family's stretch. Null = none.
 */
export function riverSiteNear(w: World, x: number, y: number, reach: number): { site: DamSite; tx: number; ty: number } | null {
  const sites = damSites(w);
  const cx = Math.floor(x / TILE);
  const cy = Math.floor(y / TILE);
  const R = Math.ceil(reach / TILE);
  for (let r = 0; r <= R; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const tx = cx + dx;
      const ty = cy + dy;
      if (tileAt(w, tx, ty) !== T.River) continue;
      const site = siteAround(w, tx, ty, (px, py) => !sites.some((o) => Math.hypot(o.px - px, o.py - py) < OWN_STRETCH));
      if (site) return { site, tx, ty };
    }
  }
  return null;
}

/** A family settles a new river: the site becomes theirs (saved as a flag), and these beavers' home. */
export function claimRiver(w: World, found: { site: DamSite; tx: number; ty: number }, who: Dino[]) {
  const l = lifeOf(w);
  let n = 0;
  w.flags.forEach((f) => {
    if (f.startsWith(RIVER_FLAG)) n++;
  });
  if (n >= MAX_CLAIMED) return null;
  const flag = `${RIVER_FLAG}${found.tx}:${found.ty}`;
  w.flags.add(flag);
  // (worked out again with the new one in it, so its id is the one it will have after a load)
  const previous = l.sites ?? [];
  l.sites = null;
  const rebuilt = damSites(w);
  const site = rebuilt.find((s) => s.id >= CLAIMED_ID && Math.hypot(s.px - found.site.px, s.py - found.site.py) < 4) ?? null;
  if (!site) {
    w.flags.delete(flag);
    l.sites = previous;
    return null;
  }
  // Claiming another river must not erase other families' ongoing construction.
  // Keep existing site objects and update any pond ids shifted by the new claim.
  const pondIds = new Map<number, number>();
  for (let i = 0; i < rebuilt.length; i++) {
    const next = rebuilt[i];
    const old = previous.find((s) => s.ty === next.ty && s.tx0 === next.tx0 && s.tx1 === next.tx1);
    if (!old) continue;
    pondIds.set(old.id, next.id);
    old.id = next.id; old.colony = next.colony;
    rebuilt[i] = old;
  }
  for (const fish of w.schools) if (fish.pond !== undefined && pondIds.has(fish.pond)) fish.pond = pondIds.get(fish.pond)!;
  for (const d of who) {
    d.homeX = site.px;
    d.homeY = site.py;
    jobs.delete(d);
    d.think = 0;
  }
  if (!w.flags.has("beaverNewRiver")) {
    w.flags.add("beaverNewRiver");
    w.toast("🦫", "Beavers have found a new river! They are settling in and building a dam across it.", site.px, site.py);
  }
  return site;
}

/** A beaver with no dam of its own, at a river with no dam: it settles it (with any other homeless beaver close by). */
function settleNewRiver(w: World, d: Dino) {
  const found = riverSiteNear(w, d.x, d.y, NEW_RIVER_R);
  if (!found) return false;
  const mates = w.dinos.filter((o) => {
    if (o === d || !isBeaver(o) || o.health <= 0 || o.under || o.caged || o.netted || o.combatMemory || Math.hypot(o.x - d.x, o.y - d.y) >= 260) return false;
    const home = siteOf(w, o);
    return !home || displaced(w, o, home);
  });
  return !!claimRiver(w, found, [d, ...mates]);
}

/** A beaver put down by hand: it joins the nearest dam (its pond becomes home), if there's one within reach. */
export function adoptDam(w: World, d: Dino, reach = 2400) {
  // put down by a river nobody has dammed: they build there
  if (!damSites(w).some((s) => Math.hypot(s.px - d.x, s.py - d.y) < OWN_STRETCH) && settleNewRiver(w, d)) return true;
  let best: DamSite | null = null;
  let bd = reach;
  for (const s of damSites(w)) {
    const k = Math.hypot(s.px - d.x, s.py - d.y);
    if (k < bd) {
      bd = k;
      best = s;
    }
  }
  if (!best) return false;
  // (any dam of a family: it joins that family, at their main pond)
  const colony = best.colony;
  const main = damSites(w).find((s) => s.id === colony) ?? best;
  d.homeX = main.px;
  d.homeY = main.py;
  jobs.delete(d);
  d.path = null; d.pathKey = 0; d.think = 0;
  // (an empty family home: it's theirs now)
  main.vacant = false;
  return true;
}
const pondFish = (w: World, s: DamSite) => w.schools.find((f) => f.pond === s.id) ?? null;

/* ------------------------------ the brain ------------------------------ */

type Job =
  | { kind: "tree"; plant: number }
  | { kind: "chew"; plant: number; until: number }
  | { kind: "carry" }
  | { kind: "fish" }
  | { kind: "dive"; until: number }
  /** caught one: swims to the bank (x, y) with it, then sits up and eats it (until: 0 = not there yet) */
  | { kind: "eat"; until: number; x: number; y: number };
const jobs = new WeakMap<Dino, Job>();
const fishAt = new WeakMap<Dino, number>();

/** What it's holding (for the art): a stick in its teeth, or a fish in its paws. */
export function beaverHolding(d: Dino): "stick" | "fish" | null {
  const j = jobs.get(d);
  return j?.kind === "carry" ? "stick" : j?.kind === "eat" ? "fish" : null;
}
/** Under the water, diving for a fish (for the art). */
export const beaverDiving = (d: Dino) => jobs.get(d)?.kind === "dive";

/** Its brain (thinkDino calls it). Always decides. */
export function beaverThink(w: World, d: Dino): boolean {
  if (d.state === "faint" || d.state === "knocked" || d.state === "carried" || d.state === "tussle") return false;
  d.hunger = 0;
  d.thirst = 0;
  d.layT = 1e9;
  let home = siteOf(w, d);
  // A relocated family builds locally instead of trekking back to its old river.
  // Normal trips between dams and trees remain part of the original colony.
  if ((!home || displaced(w, d, home)) && adoptDam(w, d, NEW_RIVER_R + TREE_R)) home = siteOf(w, d);
  // no dam of its own: if it is at a river nobody has dammed, it settles there and starts building
  if (!home && settleNewRiver(w, d)) home = siteOf(w, d);
  if (!home) return false;
  const l = lifeOf(w);
  const job = jobs.get(d);
  // the dam they're building (the main one first, then the rest of the complex), else life round the home pond
  const s = workSite(w, home) ?? home;
  // a fish to eat: out onto the bank with it
  if (job?.kind === "eat" && !job.until) {
    setState(d, "wander", job.x, job.y);
    return true;
  }
  // in the middle of something with a timer (gnawing, diving, eating): the per-frame part finishes it
  if (job && "until" in job) return true;
  // trouble close by (a predator, one of ours): into the pond (or the stream), with a slap of the tail
  if (d.fear > 0.5) {
    const safe = s.done ? { x: s.px, y: s.py } : { x: ((s.tx0 + s.tx1 + 1) / 2) * TILE, y: s.ty * TILE + TILE / 2 };
    if (Math.hypot(d.x - safe.x, d.y - safe.y) > 30) {
      setState(d, "wander", safe.x, safe.y);
      if (l.rng() < 0.4) {
        emote(d, "💦", 1.2);
        w.sfx("splash", d.x, d.y, 0.6, 1.3);
      }
      return true;
    }
  }
  if (w.inView(d.x, d.y, -60)) w.discover("beaver", d.x, d.y);
  if (!s.done) {
    // with the main pond up, they still break off building now and then to go fishing in it
    const fish = home.done ? pondFish(w, home) : null;
    if (fish && fish.n > 0 && (fishAt.get(d) ?? 0) <= w.elapsed && job?.kind !== "carry" && job?.kind !== "tree") {
      jobs.set(d, { kind: "fish" });
      setState(d, "wander", fish.x, fish.y);
      return true;
    }
    return buildThink(w, d, s, l);
  }
  return pondThink(w, d, home, l);
}

/** Building: to a tree, gnaw a stick off, carry it to the dam. */
function buildThink(w: World, d: Dino, s: DamSite, l: Life) {
  const job = jobs.get(d);
  const damX = ((s.tx0 + s.tx1 + 1) / 2) * TILE + (l.rng() - 0.5) * (s.tx1 - s.tx0 + 1) * TILE * 0.6;
  const damY = s.ty * TILE + TILE / 2 - 6;
  if (job?.kind === "carry") {
    setState(d, "wander", damX, damY);
    return true;
  }
  if (job?.kind === "tree") {
    const p = w.plants.find((x) => x.id === job.plant && !x.stump);
    if (p) {
      setState(d, "wander", p.x + (d.x < p.x ? -14 : 14), p.y + 4);
      return true;
    }
  }
  const tree = treeNear(w, s, l);
  if (!tree) {
    // nothing left to gnaw near here: it rests by the stream
    setState(d, "idle", d.x, d.y);
    return true;
  }
  jobs.set(d, { kind: "tree", plant: tree.id });
  setState(d, "wander", tree.x + (d.x < tree.x ? -14 : 14), tree.y + 4);
  return true;
}

/** A tree (or a big bush) near the dam that still has wood on it. */
function treeNear(w: World, s: DamSite, l: Life): Plant | null {
  const cx = ((s.tx0 + s.tx1 + 1) / 2) * TILE;
  const cy = s.ty * TILE;
  const list = w.plants.filter((p) => !p.stump && p.burnt < 0.5 && p.size > 0.35 && (p.kind === "broadleaf" || p.kind === "conifer" || p.kind === "fruit" || p.kind === "palm" || p.kind === "bush" || p.kind === "reeds")
    && Math.abs(p.x - cx) < TREE_R && Math.hypot(p.x - cx, p.y - cy) < TREE_R && !isWaterTile(w.terrain.tileAt(p.x, p.y)));
  if (!list.length) return null;
  list.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
  return list[Math.floor(l.rng() * Math.min(5, list.length))];
}

/** A finished dam: swim, fish, sit on the lodge, eat. */
function pondThink(w: World, d: Dino, s: DamSite, l: Life) {
  const fish = pondFish(w, s);
  if ((fishAt.get(d) ?? 0) <= w.elapsed && fish && fish.n > 0) {
    jobs.set(d, { kind: "fish" });
    setState(d, "wander", fish.x, fish.y);
    return true;
  }
  if (d.state === "wander" && Math.hypot(d.tx - d.x, d.ty - d.y) > 8 && d.stateT < 15) return true;
  if (d.state === "idle" && d.stateT < 5 + (d.id % 5)) return true;
  // a lazy lap of the pond, a sit on the lodge, a groom on the bank
  const r = l.rng();
  if (r < 0.45) {
    const a = l.rng() * Math.PI * 2;
    setState(d, "wander", s.px + Math.cos(a) * s.rx * 0.6, s.py + Math.sin(a) * s.ry * 0.6);
  } else if (r < 0.75) {
    setState(d, "wander", s.px + s.rx * 0.25, s.py - s.ry * 0.1);
  } else {
    setState(d, "idle", d.x, d.y);
    if (l.rng() < 0.5) emote(d, pick(l.rng, ["🦫", "💤", "✨"]), 1.4);
  }
  return true;
}

/** Per frame (actDino calls it): gnawing, carrying, diving, eating. False = walk as usual. */
export function beaverAct(w: World, d: Dino, dt: number): boolean {
  const job = jobs.get(d);
  if (!job) return false;
  const home = siteOf(w, d);
  if (!home) return false;
  // sticks go to the dam being built; fishing + eating happen at the home pond
  const s = job.kind === "carry" ? workSite(w, home) : home;
  if (!s) {
    jobs.delete(d);
    d.think = 0;
    return false;
  }
  const l = lifeOf(w);
  d.strike = Math.max(0, (d.strike ?? 0) - dt);
  switch (job.kind) {
    case "tree": {
      const p = w.plants.find((x) => x.id === job.plant && !x.stump);
      if (!p) {
        jobs.delete(d);
        d.think = 0;
        return false;
      }
      if (Math.hypot(d.x - p.x, d.y - p.y) < 22) {
        jobs.set(d, { kind: "chew", plant: p.id, until: w.elapsed + CHEW });
        setState(d, "idle", d.x, d.y);
        d.dir = p.x > d.x ? 1 : -1;
      }
      return false;
    }
    case "chew": {
      d.vx = d.vy = 0;
      d.strike = 0.6 + Math.sin(w.elapsed * 22) * 0.4;
      if (l.rng() < dt * 8 && w.inView(d.x, d.y, 60)) w.particles.spawn(P.Crumb, d.x + d.dir * 10, d.y, { z: 10, vz: 40, g: 200, size: 2, max: 0.5, color: "#d9b57a" });
      if (w.elapsed < job.until) return true;
      const p = w.plants.find((x) => x.id === job.plant);
      // now and then the whole tree comes down: a beaver-gnawed stump is left
      if (p && !p.stump && l.rng() < 0.3) {
        p.stump = true;
        p.decay = 35;
        p.fruit = 0;
        w.plantsDirty = true;
        w.sfx("timber", p.x, p.y, 0.5, 1.3);
      }
      jobs.set(d, { kind: "carry" });
      d.strike = 0;
      d.think = 0;
      return false;
    }
    case "carry": {
      const dx = ((s.tx0 + s.tx1 + 1) / 2) * TILE;
      const dy = s.ty * TILE + TILE / 2;
      if (Math.abs(d.x - dx) < (s.tx1 - s.tx0 + 1) * TILE * 0.6 + 10 && Math.abs(d.y - dy) < 24) {
        jobs.delete(d);
        if (s.done) s.raise = Math.min(DAM_STICKS, s.raise + 1);
        else s.sticks = Math.min(DAM_STICKS, s.sticks + 1);
        emote(d, "🪵", 1.2);
        w.sfx("knock", dx, dy, 0.5, 1.2);
        w.particles.burst(P.Splash, d.x, d.y, 4, 30, { size: 4, max: 0.5, color: "rgba(200,225,240,0.8)" });
        if (s.sticks >= DAM_STICKS && !s.done) finishDam(w, s);
        else if (s.done && s.raise >= DAM_STICKS) raiseDam(w, s);
        d.think = 0;
      }
      return false;
    }
    case "fish": {
      const f = pondFish(w, s);
      if (!f || f.n <= 0) {
        jobs.delete(d);
        fishAt.set(d, w.elapsed + FISH_EVERY);
        return false;
      }
      d.tx = f.x;
      d.ty = f.y;
      if (Math.hypot(d.x - f.x, d.y - f.y) < 26) {
        jobs.set(d, { kind: "dive", until: w.elapsed + DIVE });
        setState(d, "idle", d.x, d.y);
        w.sfx("splash", d.x, d.y, 0.6, 1.2);
        w.particles.burst(P.Splash, d.x, d.y, 6, 40, { size: 5, max: 0.6, color: "rgba(200,225,240,0.85)" });
      }
      return false;
    }
    case "dive": {
      d.vx = d.vy = 0;
      if (w.elapsed < job.until) return true;
      const f = pondFish(w, s);
      // (it doesn't always catch one)
      if (f && f.n > 0 && l.rng() < 0.75) {
        f.n--;
        const bank = bankSpot(w, s, d.x, d.y);
        jobs.set(d, { kind: "eat", until: 0, x: bank.x, y: bank.y });
        emote(d, "🐟", 2);
        w.particles.burst(P.Splash, d.x, d.y, 5, 30, { size: 4, max: 0.5, color: "rgba(200,225,240,0.85)" });
        if (!w.flags.has("beaverFish") && w.inView(d.x, d.y, 200)) {
          w.flags.add("beaverFish");
          w.toast("🦫", "A beaver dived into its pond and came up with a fish! It sits and nibbles it, holding it in its paws.", d.x, d.y);
        }
      } else {
        jobs.delete(d);
        fishAt.set(d, w.elapsed + FISH_EVERY * 0.4);
        emote(d, "💦", 1.2);
      }
      d.think = 0;
      return true;
    }
    case "eat": {
      // swimming it to the bank first
      if (!job.until) {
        d.tx = job.x;
        d.ty = job.y;
        if (Math.hypot(d.x - job.x, d.y - job.y) > 14 && d.stateT < 12) return false;
        job.until = w.elapsed + EAT;
        setState(d, "idle", d.x, d.y);
        d.dir = s.px > d.x ? 1 : -1;
      }
      d.vx = d.vy = 0;
      d.strike = 0.4 + Math.sin(w.elapsed * 14) * 0.3;
      if (l.rng() < dt * 1.5) w.sfx("munch", d.x, d.y, 0.4, 1.4);
      if (w.elapsed < job.until) return true;
      jobs.delete(d);
      d.strike = 0;
      fishAt.set(d, w.elapsed + FISH_EVERY * (0.8 + l.rng() * 0.6));
      emote(d, "😋", 1.6);
      d.think = 0;
      return false;
    }
  }
  return false;
}

/** A dry spot on the pond's edge, nearest (x, y): where it sits to eat. */
function bankSpot(w: World, s: DamSite, x: number, y: number) {
  const a0 = Math.atan2((y - s.py) / s.ry, (x - s.px) / s.rx);
  for (let k = 0; k < 12; k++) {
    const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.45;
    const bx = s.px + Math.cos(a) * (s.rx + 14);
    const by = s.py + Math.sin(a) * (s.ry + 12);
    if (!isWaterTile(w.terrain.tileAt(bx, by)) && by < s.ty * TILE) return { x: bx, y: by };
  }
  return { x: s.px + s.rx * 0.25, y: s.py - s.ry * 0.05 - 4 };
}

/** The last stick goes in: the stream backs up behind the dam into a pond, and fish move in. */
export function finishDam(w: World, s: DamSite) {
  s.done = true;
  s.sticks = DAM_STICKS;
  s.raise = 0;
  s.vacant = false;
  setLevel(s, Math.max(1, s.level));
  flood(w, s);
  stockPond(w, s);
  w.particles.burst(P.Splash, s.px, s.py, 16, 80, { size: 7, max: 1, color: "rgba(200,225,240,0.85)" });
  w.sfx("splash", s.px, s.py, 1, 0.9);
  if (!w.flags.has("beaverDam") || w.inView(s.px, s.py, 200)) {
    w.flags.add("beaverDam");
    w.toast("🦫", "The beavers finished their dam! The stream is backing up into a little pond behind it, and fish are moving in. They'll build a lodge in it and go fishing.", s.px, s.py);
  }
  w.discover("beaverDam", s.px, s.py);
}

/** Raised a level: the dam is taller and longer, and the pond behind it spreads out bigger (more fish). */
export function raiseDam(w: World, s: DamSite) {
  s.raise = 0;
  if (!canRaise(w, s)) return false;
  setLevel(s, s.level + 1);
  flood(w, s);
  w.nav.sync(w);
  const f = pondFish(w, s);
  if (f) f.n = Math.max(f.n, 6 + s.level * 3);
  w.particles.burst(P.Splash, s.px, s.py, 20, 100, { size: 8, max: 1.1, color: "rgba(200,225,240,0.85)" });
  w.sfx("splash", s.px, s.py, 1, 0.8);
  if (w.inView(s.px, s.py, 300) || !w.flags.has("beaverRaise")) {
    w.flags.add("beaverRaise");
    w.toast("🦫", `The beaver clan raised their dam higher (level ${s.level})! The pond behind it spreads out bigger, with more fish.`, s.px, s.py);
  }
  return true;
}

/** Fish for the pond (a school of its own: it comes back slowly, without the world's dice). */
function stockPond(w: World, s: DamSite) {
  if (pondFish(w, s)) return;
  const school: FishSchool = { id: w.nextId(), x: s.px, y: s.py, vx: 0, vy: 0, n: 6, t: s.id * 3.1, pond: s.id, regrow: 0 };
  w.schools.push(school);
}

/** The lodge: a dome of sticks + mud in the family's finished main pond (px), or null (their other ponds have none). */
export function lodgeOf(s: DamSite) {
  return s.done && s.colony === s.id ? { x: s.px + s.rx * 0.25, y: s.py - s.ry * 0.05 } : null;
}

/* ------------------------------ their numbers ------------------------------ */

/** Once a second: each family has its pair of beavers (+ a grown kit for each extra dam), and every finished pond has its fish. */
export function beaverTick(w: World, dt: number) {
  const l = lifeOf(w);
  l.acc += dt;
  if (l.acc < 1) return;
  l.acc = 0;
  if (!w.wildlife.enabled || w.extinction.wasteland) return;
  const sites = damSites(w);
  // a Lava Monster standing by a dam sets the sticks alight: it burns away, and a finished one lets its pond out
  for (const s of sites) burnTick(w, s, 1);
  for (const s of sites) if (s.done) stockPond(w, s);
  for (const s of sites) {
    if (s.colony !== s.id || s.vacant) continue;
    const n = clanSize(w, s);
    clanGrowth(w, s, n, l);
    // (a pair and a grown kit for each of their first dams: the clan never dies out)
    const keep = PAIR + Math.min(FIRST_DAMS, colonyDams(w, s).length) - 1;
    if (n >= keep) continue;
    // the first ones are there from the start; a lost one is replaced after a while, out of sight
    if (l.seeded && (w.elapsed < (l.backAt.get(s.id) ?? 0) || w.inView(s.px, s.py, 400))) continue;
    for (let k = n; k < keep; k++) {
      const a = l.rng() * Math.PI * 2;
      const x = ((s.tx0 + s.tx1 + 1) / 2) * TILE + Math.cos(a) * 60;
      const y = s.ty * TILE + Math.sin(a) * 30;
      const shared = w.rng;
      w.rng = l.rng;
      try {
        const d = addDino(w, "beaver", x, y, { growth: 1, homeX: s.px, homeY: s.py, hunger: 0, thirst: 0 });
        d.layT = 1e9;
      } finally {
        w.rng = shared;
      }
    }
    if (l.seeded) l.backAt.set(s.id, w.elapsed + REPLACE);
  }
  l.seeded = true;
}

/* ------------------------------ Lava Monsters burn dams ------------------------------ */

/** How close a Lava Monster has to stand to a dam to set it burning (px, beyond the dam's ends). */
export const DAM_BURN_R = 46;
/** Sticks burnt away a second with one Lava Monster there (a dam is DAM_STICKS: about 6s for one). */
const BURN_RATE = 2;

/** The middle of a dam (px). */
const damMid = (s: DamSite) => ({ x: ((s.tx0 + s.tx1 + 1) / 2) * TILE, y: s.ty * TILE + TILE / 2 });

/** Lava Monsters standing close to this dam (it's sticks: it burns). */
function burnersAt(w: World, s: DamSite) {
  const m = damMid(s);
  const halfW = ((s.tx1 - s.tx0 + 1) * TILE) / 2;
  return w.dinos.filter((d) => d.species === "lavaFolk" && d.health > 0 && !d.under && Math.abs(d.x - m.x) < halfW + DAM_BURN_R && Math.abs(d.y - m.y) < DAM_BURN_R);
}

/** A second of a dam's life: Lava Monsters next to it burn it down. */
export function burnTick(w: World, s: DamSite, dt: number) {
  if (s.sticks <= 0) return;
  const n = burnersAt(w, s).length;
  if (!n) return;
  const m = damMid(s);
  s.sticks = Math.max(0, s.sticks - BURN_RATE * n * dt);
  if (w.inView(m.x, m.y, 100)) {
    w.particles.burst(P.Ember, m.x, m.y, 6, 50, { z: 6, vz: 60, g: -20, size: 3, max: 0.9, color: "#ffb04a" });
    w.particles.spawn(P.Smoke, m.x, m.y, { z: 10, vz: 30, size: 16, max: 1.6, color: "rgba(60,50,46,0.5)" });
  }
  if (s.sticks <= 0) breakDam(w, s);
}

/**
 * The dam is gone (burnt): the pond behind it drains back to what the land was before, its fish go with
 * the water, and the beavers start again from nothing.
 */
export function breakDam(w: World, s: DamSite) {
  const wasDone = s.done;
  s.done = false;
  s.sticks = 0;
  s.raise = 0;
  if (wasDone) {
    const tx0 = Math.floor((s.px - s.rx) / TILE) - 1;
    const tx1 = Math.ceil((s.px + s.rx) / TILE) + 1;
    const ty0 = Math.floor((s.py - s.ry) / TILE) - 1;
    for (let ty = ty0; ty < s.ty; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (!inPondTile(s, tx, ty) || tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) continue;
        const i = ty * MAP_W + tx;
        const was = w.terrain.base[i] as T;
        if (w.terrain.tiles[i] === T.Shallow && was !== T.Shallow) w.terrain.setTile(tx, ty, was);
      }
    }
    w.schools = w.schools.filter((f) => f.pond !== s.id);
    setLevel(s, 0);
    w.nav.sync(w);
  }
  const m = damMid(s);
  w.particles.burst(P.Splash, m.x, m.y, wasDone ? 22 : 8, 110, { size: 8, max: 1.1, color: "rgba(200,225,240,0.85)" });
  w.particles.burst(P.Smoke, m.x, m.y, 8, 50, { vz: 30, size: 18, max: 1.8, color: "rgba(60,50,46,0.55)" });
  w.sfx("hiss", m.x, m.y, 1, 0.7);
  if (wasDone) w.sfx("splash", m.x, m.y, 1, 0.7);
  w.toast("🔥", wasDone ? "A Lava Monster burnt down a beaver dam! The pond is draining away downstream. The beavers will have to start again." : "A Lava Monster burnt the beavers' half-built dam to nothing.", m.x, m.y);
}

/**
 * A family growing like a clan: with its home pond up and fish in it, a kit is born every few minutes while
 * its ponds have room (more dams + bigger ponds = more room). Crowded, a grown pair sets off to an empty
 * stretch of stream to start a clan of their own.
 */
function clanGrowth(w: World, main: DamSite, n: number, l: Life) {
  if (!main.done) return;
  const room = clanRoom(w, main);
  const fish = pondFish(w, main);
  // a kit
  const due = l.breedAt.get(main.id);
  if (due === undefined) l.breedAt.set(main.id, w.elapsed + BREED_EVERY);
  else if (w.elapsed >= due && n >= PAIR && n < room && fish && fish.n > 0) {
    l.breedAt.set(main.id, w.elapsed + BREED_EVERY * (0.8 + l.rng() * 0.4));
    const lodge = lodgeOf(main) ?? { x: main.px, y: main.py };
    const spot = bankSpot(w, main, lodge.x, lodge.y);
    const shared = w.rng;
    w.rng = l.rng;
    try {
      const kit = addDino(w, "beaver", spot.x, spot.y, { growth: 0.35, homeX: main.px, homeY: main.py, hunger: 0, thirst: 0 });
      kit.layT = 1e9;
    } finally {
      w.rng = shared;
    }
    if (w.inView(main.px, main.py, 200)) w.toast("🦫", `A beaver kit is born at the lodge! The clan is ${n + 1} strong.`, main.px, main.py);
  }
  // moving out: a crowded family sends a grown pair to an empty family home
  if (n < Math.max(6, room) || w.elapsed < (l.moveAt.get(main.id) ?? 0)) return;
  l.moveAt.set(main.id, w.elapsed + MOVE_OUT_EVERY);
  const free = damSites(w).filter((o) => o.colony === o.id && o.vacant).sort((a, b) => Math.hypot(a.px - main.px, a.py - main.py) - Math.hypot(b.px - main.px, b.py - main.py))[0];
  const pair = w.dinos.filter((d) => isBeaver(d) && d.health > 0 && d.growth >= 1 && Math.hypot(d.homeX - main.px, d.homeY - main.py) < 40).slice(-2);
  if (pair.length < 2) return;
  if (!free) {
    // no empty home on the streams: off to find a new river of their own
    const found = riverSiteNear(w, main.px, main.py, 3200);
    if (found && claimRiver(w, found, pair)) w.toast("🦫", "The beaver clan has grown too big for its ponds: a pair sets off to a new river to build a dam of their own!", main.px, main.py);
    return;
  }
  for (const d of pair) {
    d.homeX = free.px;
    d.homeY = free.py;
    jobs.delete(d);
    d.think = 0;
  }
  free.vacant = false;
  w.toast("🦫", "The beaver clan has grown too big for its ponds: a pair sets off downstream to start a clan of their own!", main.px, main.py);
}

/** Everything the art needs about the dams. */
export function beaverDams(w: World) {
  const all = lives.get(w)?.sites ?? [];
  // (a family home nobody has moved into yet shows nothing)
  return all.filter((s) => !all.some((m) => m.id === s.colony && m.vacant));
}
export const beaverSize = (d: Dino) => sizeOf(d);
