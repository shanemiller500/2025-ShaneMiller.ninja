/* ------------------------------------------------------------------ */
/*  The walls grow with the tribe (Auto).                              */
/*                                                                     */
/*  As the camp fills up (homes + buildings + farms pressing up        */
/*  against the walls, or too many people for the room inside), the   */
/*  tribe lays out a new ring of walls a few tiles further out (STEP), */
/*  in the same stuff as the old ring (palisade, stone, polygon,       */
/*  lava stone), with its gates facing the same ways, a tower at each  */
/*  corner and every so often along the sides (TOWER_EVERY). Builders  */
/*  put it up like any other walls. Once the new ring stands (DONE),   */
/*  the old ring's walls come down (the towers stay), so the camp      */
/*  opens out into the new space: it grows a step at a time,          */
/*  smoothly, one ring at a time, never further out than MAX_R.        */
/*                                                                     */
/*  The ring is whatever the camp's outer walls are: Auto's own oval   */
/*  palisade, or walls the player drew (the new ring is a box round    */
/*  them). Only when Auto is running the tribe (it's an Auto plan),    */
/*  never during a raid, and never back where the player erased walls. */
/*                                                                     */
/*  Saved: the ring being built and the old one to take down (a world  */
/*  flag), so a growth step carries on after a reload.                 */
/* ------------------------------------------------------------------ */
import { shelterDone } from "./build";
import { ANIMAL_KINDS } from "./dinoBounds";
import { MAP_H, MAP_W, TILE, type Wall, type WallKind } from "./types";
import type { World } from "./world";

/** How many tiles further out each new ring goes. */
export const STEP = 3;
/** Free tiles each person needs inside, and each home / building. */
const ROOM = { person: 9, home: 10, building: 14 };
/** Something within this many tiles of the ring's edge is pressing up against it. */
const CROWD = 2;
/** Seconds between growth steps (it takes its time). */
export const GROW_GAP = 150;
/** The new ring counts as standing once this share of it is built. */
const DONE = 0.95;
/** A tower at each corner, and one every this many tiles along a side. */
export const TOWER_EVERY = 12;
/** The furthest out the walls go from the camp (tiles, each way). */
export const MAX_R = 40;
/** How far round the camp the ring's walls are looked for (px). */
const LOOK = 1300;

const FLAG = "wallGrowth:";
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
interface Growth {
  /** the new ring going up */
  ring: Box;
  /** the old ring, to come down once the new one stands */
  old: Box;
  kind: WallKind;
}

const lastStep = new WeakMap<World, number>();

/* ------------------------------ stopped by the player ------------------------------ */

/** Stopped: once it's been stopped, it can't be started again for this many days. */
export const STOP_DAYS = 100;
const STOP_FLAG = "wallGrowthStop:";

/** The day the player stopped the walls growing, or null (they grow). Saved as a world flag. */
export function growthStoppedOn(w: World): number | null {
  for (const f of Array.from(w.flags)) if (f.startsWith(STOP_FLAG)) return Number(f.slice(STOP_FLAG.length)) || 0;
  return null;
}
/** Days till the walls may be set growing again (0: now, or they aren't stopped). */
export function daysTillRestart(w: World): number {
  const on = growthStoppedOn(w);
  return on === null ? 0 : Math.max(0, on + STOP_DAYS - w.day);
}
/** Stop the walls growing (no new ring is started; one already going up is finished). */
export function stopWallGrowth(w: World) {
  if (growthStoppedOn(w) !== null) return;
  w.flags.add(`${STOP_FLAG}${w.day}`);
  w.toast("🛑", `The camp's walls will stop growing outward. You can start them growing again in ${STOP_DAYS} days.`, w.camp.x, w.camp.y);
}
/** Set the walls growing again: only once STOP_DAYS have passed. True = done. */
export function restartWallGrowth(w: World): boolean {
  if (growthStoppedOn(w) === null || daysTillRestart(w) > 0) return false;
  for (const f of Array.from(w.flags)) if (f.startsWith(STOP_FLAG)) w.flags.delete(f);
  w.toast("🧱", "The camp's walls will grow outward again as the camp fills up.", w.camp.x, w.camp.y);
  return true;
}

/** A growth step under way (tests + the UI), or null. */
export function wallGrowth(w: World): Growth | null {
  for (const f of Array.from(w.flags)) {
    if (!f.startsWith(FLAG)) continue;
    const n = f.slice(FLAG.length).split(":");
    const v = n.slice(0, 8).map(Number);
    if (v.length < 8 || v.some((x) => !Number.isFinite(x))) continue;
    return { ring: { x0: v[0], y0: v[1], x1: v[2], y1: v[3] }, old: { x0: v[4], y0: v[5], x1: v[6], y1: v[7] }, kind: (n[8] as WallKind) || "palisade" };
  }
  return null;
}
function saveGrowth(w: World, g: Growth | null) {
  for (const f of Array.from(w.flags)) if (f.startsWith(FLAG)) w.flags.delete(f);
  if (g) w.flags.add(`${FLAG}${g.ring.x0}:${g.ring.y0}:${g.ring.x1}:${g.ring.y1}:${g.old.x0}:${g.old.y0}:${g.old.x1}:${g.old.y1}:${g.kind}`);
}

/** The camp's ring: the box round its outer walls (tiles), or null if it has none. */
export function campRing(w: World): Box | null {
  const c = w.camp;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, n = 0;
  for (const wl of w.tribe.walls) {
    const x = (wl.tx + 0.5) * TILE;
    const y = (wl.ty + 0.5) * TILE;
    if (Math.hypot(x - c.x, y - c.y) > LOOK) continue;
    x0 = Math.min(x0, wl.tx);
    y0 = Math.min(y0, wl.ty);
    x1 = Math.max(x1, wl.tx);
    y1 = Math.max(y1, wl.ty);
    n++;
  }
  if (n < 8 || x1 - x0 < 4 || y1 - y0 < 4) return null;
  return { x0, y0, x1, y1 };
}

/** The most common stuff the ring's walls are made of (what's planned to replace them counts). */
function ringKind(w: World, b: Box): WallKind {
  const count: Record<WallKind, number> = { palisade: 0, stone: 0, polygon: 0, lava: 0 };
  for (const wl of ringWalls(w, b)) count[wl.upgrade && wl.upTo ? wl.upTo : wl.kind]++;
  return (Object.keys(count) as WallKind[]).reduce((a, k) => (count[k] > count[a] ? k : a), "palisade");
}

/** The walls on a ring's edge (within a tile of its box). */
function ringWalls(w: World, b: Box): Wall[] {
  return w.tribe.walls.filter((wl) => {
    const onX = wl.tx >= b.x0 - 1 && wl.tx <= b.x1 + 1;
    const onY = wl.ty >= b.y0 - 1 && wl.ty <= b.y1 + 1;
    if (!onX || !onY) return false;
    return wl.tx <= b.x0 + 1 || wl.tx >= b.x1 - 1 || wl.ty <= b.y0 + 1 || wl.ty >= b.y1 - 1;
  });
}

/** Does the camp need more room: things pressing up against the walls, or too little space inside for everyone? */
export function crowded(w: World, b: Box) {
  const inner = Math.max(0, b.x1 - b.x0 - 1) * Math.max(0, b.y1 - b.y0 - 1);
  const homes = w.shelters.filter((s) => shelterDone(s) || s.stage > 0);
  const blds = w.colony.buildings.filter((x) => !ANIMAL_KINDS.has(x.kind));
  const need = w.humans.filter((h) => !h.stranger && !h.captive).length * ROOM.person + homes.length * ROOM.home + blds.length * ROOM.building;
  if (need > inner) return true;
  // pressing up against it: anything of ours within CROWD tiles of the edge (inside or just out)
  const near = (x: number, y: number) => {
    const tx = x / TILE;
    const ty = y / TILE;
    const inX = tx > b.x0 - CROWD && tx < b.x1 + 1 + CROWD;
    const inY = ty > b.y0 - CROWD && ty < b.y1 + 1 + CROWD;
    if (!inX || !inY) return false;
    return tx < b.x0 + 1 + CROWD || tx > b.x1 - CROWD || ty < b.y0 + 1 + CROWD || ty > b.y1 - CROWD;
  };
  let pressing = 0;
  for (const s of homes) if (near(s.x, s.y)) pressing++;
  for (const x of blds) if (near(x.x, x.y)) pressing++;
  for (const f of w.tribe.farms) if (near(f.x, f.y)) pressing++;
  return pressing >= 2;
}

/** The next ring out: STEP tiles further each way (not up past the cliff behind the cave, not off the map, not past MAX_R). */
function nextRing(w: World, b: Box): Box {
  const ctx = Math.floor(w.camp.x / TILE);
  const cty = Math.floor(w.camp.y / TILE);
  const top = Math.floor(w.camp.caveY / TILE) + 1;
  return {
    x0: Math.max(2, ctx - MAX_R, b.x0 - STEP),
    y0: Math.max(2, cty - MAX_R, top, Math.min(b.y0, b.y0 - STEP)),
    x1: Math.min(MAP_W - 3, ctx + MAX_R, b.x1 + STEP),
    y1: Math.min(MAP_H - 3, cty + MAX_R, b.y1 + STEP),
  };
}

/** Lay out a ring: walls round the box, gates facing south + east (the way the camp's gates face), towers at the corners and along the sides. */
function layRing(w: World, b: Box, kind: WallKind) {
  const t = w.tribe;
  const top = Math.floor(w.camp.caveY / TILE) + 1;
  const tiles: [number, number][] = [];
  for (let x = b.x0; x <= b.x1; x++) {
    if (b.y0 >= top) tiles.push([x, b.y0]);
    tiles.push([x, b.y1]);
  }
  for (let y = b.y0 + 1; y < b.y1; y++) {
    if (y >= top) {
      tiles.push([b.x0, y]);
      tiles.push([b.x1, y]);
    }
  }
  const gx = Math.round((b.x0 + b.x1) / 2);
  const gy = Math.round((b.y0 + b.y1) / 2);
  const gates = new Set([`${gx},${b.y1}`, `${b.x1},${gy}`]);
  let n = 0;
  for (const [x, y] of tiles) if (t.addWall(w, x, y, kind, gates.has(`${x},${y}`) ? "gate" : "wall")) n++;
  // stairs just inside each gate
  if (!t.wallAt(gx, b.y1 - 1)) t.addWall(w, gx + 1, b.y1 - 1, kind, "stairs");
  if (!t.wallAt(b.x1 - 1, gy)) t.addWall(w, b.x1 - 1, gy + 1, kind, "stairs");
  // towers: each corner, and every TOWER_EVERY along the sides (on the wall line: a tower takes the wall's place)
  const spots: [number, number][] = [[b.x0, b.y1], [b.x1, b.y1]];
  if (b.y0 >= top) spots.push([b.x0, b.y0], [b.x1, b.y0]);
  for (let x = b.x0 + TOWER_EVERY; x < b.x1 - 4; x += TOWER_EVERY) {
    if (Math.abs(x - gx) > 2) spots.push([x, b.y1]);
    if (b.y0 >= top && Math.abs(x - gx) > 2) spots.push([x, b.y0]);
  }
  for (let y = Math.max(b.y0, top) + TOWER_EVERY; y < b.y1 - 4; y += TOWER_EVERY) {
    spots.push([b.x0, y]);
    if (Math.abs(y - gy) > 2) spots.push([b.x1, y]);
  }
  if (w.camp.learned.has("tower")) {
    for (const [x, y] of spots) {
      const px = (x + 1) * TILE;
      const py = (y + 1) * TILE;
      if (t.towers.some((o) => Math.hypot(o.x - px, o.y - py) < 5 * TILE)) continue;
      t.addTower(w, px, py);
    }
  }
  return n;
}

/**
 * The old ring's walls, all of them: from the ones on its box's edge, every wall joined on to them (an oval ring's
 * curve runs well inside its box), staying inside the box and leaving the new ring's walls alone.
 */
function oldRing(w: World, b: Box, keep: Set<Wall>): Wall[] {
  // (only near the edge: an oval's corners curve in about a third of the way; walls deeper in, like the
  // player's own inner walls joined on to it, stay)
  const band = Math.max(3, Math.ceil(0.33 * Math.min(b.x1 - b.x0, b.y1 - b.y0) / 2));
  const inBox = (wl: Wall) => wl.tx >= b.x0 - 1 && wl.tx <= b.x1 + 1 && wl.ty >= b.y0 - 1 && wl.ty <= b.y1 + 1
    && Math.min(wl.tx - b.x0, b.x1 - wl.tx, wl.ty - b.y0, b.y1 - wl.ty) <= band;
  const out = new Set<Wall>();
  const q = ringWalls(w, b).filter((wl) => !keep.has(wl));
  for (const wl of q) out.add(wl);
  while (q.length) {
    const a = q.pop()!;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const o = w.tribe.wallAt(a.tx + dx, a.ty + dy);
      if (o && !out.has(o) && !keep.has(o) && inBox(o)) {
        out.add(o);
        q.push(o);
      }
    }
  }
  return Array.from(out);
}

/** How much of a ring is up (0..1): its walls built over all its walls. */
function ringBuilt(w: World, b: Box) {
  const list = ringWalls(w, b).filter((wl) => wl.part !== "stairs");
  if (!list.length) return 1;
  return list.filter((wl) => wl.built >= 1).length / list.length;
}

/**
 * The walls grow with the camp (from the tribe's Auto plan, every few seconds). True = it did something:
 * started a new ring, or (the new one standing) took the old one down.
 */
export function growWalls(w: World): boolean {
  // (never in the middle of a raid)
  if (!w.camp.learned.has("palisade") || w.tribe.raid) return false;
  const g = wallGrowth(w);
  if (g) {
    if (ringBuilt(w, g.ring) < DONE) return false;
    // the new ring stands: down come the old walls (not the ones the new ring shares, and not the towers)
    const keep = new Set(ringWalls(w, g.ring));
    let n = 0;
    for (const wl of oldRing(w, g.old, keep)) {
      if (keep.has(wl) || wl.mega) continue;
      w.tribe.removeWall(wl);
      n++;
    }
    saveGrowth(w, null);
    lastStep.set(w, w.elapsed);
    w.toast("🏗️", `The new walls are up, and the old ones come down: the camp has grown${n ? "" : ""}! There's room for more homes inside now.`, w.camp.x, w.camp.y);
    return true;
  }
  if (w.elapsed - (lastStep.get(w) ?? -Infinity) < GROW_GAP) return false;
  // (the player stopped them growing: no new ring)
  if (growthStoppedOn(w) !== null) return false;
  const ring = campRing(w);
  if (!ring || !crowded(w, ring)) return false;
  const next = nextRing(w, ring);
  if (next.x0 === ring.x0 && next.x1 === ring.x1 && next.y1 === ring.y1) return false;
  const kind = ringKind(w, ring);
  const n = layRing(w, next, kind);
  lastStep.set(w, w.elapsed);
  if (!n) return false;
  saveGrowth(w, { ring: next, old: ring, kind });
  w.toast("🧱", "The camp is getting crowded: the tribe has planned a bigger ring of walls further out, with new towers. When it's up, the old walls come down and the camp opens out.", w.camp.x, w.camp.y);
  return true;
}
