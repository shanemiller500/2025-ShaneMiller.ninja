/* ------------------------------------------------------------------ */
/*  Walls that join up. A run of wall should meet what it's built      */
/*  against: a tower, a Dragon Shield, another wall, a corner, or the  */
/*  water's edge.                                                      */
/*  Left a tile or two short, it leaves a gap a raptor walks through,  */
/*  so wherever a run ends near one of those, the gap is filled with   */
/*  wall pieces of the same kind (builders put them up like any other  */
/*  wall) and the player is told what was joined.                      */
/*                                                                     */
/*  Only loose ends are looked at (a piece with at most one join), and */
/*  only straight on from the run (or any way for a lone piece), so    */
/*  two walls side by side are never stitched together. A run that    */
/*  stops one tile diagonally short of another wall or a tower gets    */
/*  the corner piece. Runs after drawing walls, after moving them,     */
/*  and once over an old save's walls (1-tile gaps only).              */
/* ------------------------------------------------------------------ */
import { MAP_W, T, TILE as TILE_PX, type Wall } from "./types";
import type { World } from "./world";
import { wallMaxHp } from "./build";

/** Gaps up to this many tiles are closed when the player draws or moves walls. */
export const JOIN_GAP = 2;

/** Ground a wall can end against and still be sealed (water, cliffs, mountains, lava rock). */
const NATURAL = new Set<T>([T.Deep, T.Shallow, T.River, T.Mountain, T.Cliff, T.Volcano]);

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

export type JoinedTo = "tower" | "shield" | "wall" | "water" | "corner";

export interface WallJoin {
  tx: number;
  ty: number;
  to: JoinedTo;
}

/** Something a wall piece joins onto here (another wall piece that isn't stairs, a tower or a Dragon Shield). */
function anchor(w: World, tx: number, ty: number): "tower" | "shield" | "wall" | null {
  const o = w.tribe.wallAt(tx, ty);
  if (o && o.part !== "stairs") return "wall";
  return w.tribe.wallAnchorAt(w, tx, ty);
}

const natural = (w: World, tx: number, ty: number) => NATURAL.has(w.terrain.tiles[ty * MAP_W + tx] as T);

/** Fill the tiles between a wall end and what it should meet (all or nothing). */
function fill(w: World, from: Wall, tiles: [number, number][], to: JoinedTo, out: WallJoin[]) {
  if (!tiles.every(([x, y]) => w.tribe.wallSpotOk(w, x, y))) return false;
  const kind = from.upgrade ? from.upTo ?? from.kind : from.kind;
  for (const [x, y] of tiles) if (w.tribe.addWall(w, x, y, kind, "wall")) out.push({ tx: x, ty: y, to });
  return true;
}

/** Join one loose wall end to whatever it nearly meets. */
function joinEnd(w: World, wl: Wall, gap: number, out: WallJoin[]) {
  if (wl.part === "stairs") return;
  const links = DIRS.filter(([dx, dy]) => anchor(w, wl.tx + dx, wl.ty + dy));
  if (links.length >= 2) return;
  // straight on from the run (a lone piece: any way)
  const ways = links.length === 1 ? [[-links[0][0], -links[0][1]] as const] : DIRS;
  for (const [dx, dy] of ways) {
    const gapTiles: [number, number][] = [];
    for (let k = 1; k <= gap + 1; k++) {
      const x = wl.tx + dx * k;
      const y = wl.ty + dy * k;
      const a = anchor(w, x, y);
      if (a) {
        if (k > 1 && fill(w, wl, gapTiles, a, out)) return;
        break;
      }
      if (natural(w, x, y)) {
        if (k > 1 && fill(w, wl, gapTiles, "water", out)) return;
        break;
      }
      if (!w.tribe.wallSpotOk(w, x, y)) break;
      gapTiles.push([x, y]);
    }
    // a corner: the next wall or tower is one tile diagonally on; the piece straight ahead joins them
    if (links.length === 1) {
      const ax = wl.tx + dx;
      const ay = wl.ty + dy;
      const side = dx === 0 ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]];
      for (const [sx, sy] of side) {
        if (anchor(w, ax + sx, ay + sy) && !anchor(w, wl.tx + sx, wl.ty + sy) && fill(w, wl, [[ax, ay]], "corner", out)) return;
      }
    }
  }
}

/**
 * Close the small gaps at the loose ends of these walls (all walls if none given). Returns every
 * piece added; the caller tells the player (see joinMessage).
 */
export function connectWalls(w: World, walls: Wall[] = w.tribe.walls, gap = JOIN_GAP): WallJoin[] {
  const out: WallJoin[] = [];
  for (const wl of [...walls]) if (w.tribe.walls.includes(wl)) joinEnd(w, wl, gap, out);
  if (out.length) w.nav.sync(w);
  return out;
}

/** "🧱 Walls joined up: …" for a toast (null when nothing was added). */
export function joinMessage(joins: WallJoin[]) {
  if (!joins.length) return null;
  const what = new Set(joins.map((j) => j.to));
  const names = [what.has("tower") && "the tower", what.has("shield") && "the Dragon Shield", what.has("wall") && "the next wall", what.has("corner") && "the corner", what.has("water") && "the water's edge"].filter(Boolean).join(", ");
  return `Walls joined up: ${joins.length} piece${joins.length === 1 ? "" : "s"} added to connect to ${names}, so nothing slips through the gap.`;
}

/* ------------------------------ lining up a move ------------------------------ */

/** A tile box (inclusive). */
export interface TileBox {
  tx0: number;
  ty0: number;
  tx1: number;
  ty1: number;
}

/**
 * A measuring line from a piece being placed to the nearest wall / gate / tower it would line up
 * with (one per side). ok = it's in line (it will join or run on straight); otherwise it's 1–2 tiles
 * off that line (`off`). gap = the open tiles between them along the line (0 = touching).
 */
export interface AlignGuide {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  ok: boolean;
  gap: number;
  off: number;
}

/** How far along a row / column the guides look for something to line up with (tiles). */
const GUIDE_REACH = 12;
/** Up to this many tiles out of line still shows (red): further off, it isn't meant to line up. */
const GUIDE_SLACK = 2;

/**
 * Measuring lines for a piece (or group) being moved to `box`: to the nearest wall, gate or tower to
 * the east, west, north and south. Pieces being moved (`movingWalls`, `movingTower`) don't count.
 */
export function alignGuides(w: World, box: TileBox, movingWalls: Set<number> = new Set(), movingTower = 0): AlignGuide[] {
  const boxes: TileBox[] = [];
  const near = (b: TileBox) => b.tx1 >= box.tx0 - GUIDE_REACH && b.tx0 <= box.tx1 + GUIDE_REACH && b.ty1 >= box.ty0 - GUIDE_REACH && b.ty0 <= box.ty1 + GUIDE_REACH;
  for (const wl of w.tribe.walls) {
    if (movingWalls.has(wl.id) || wl.part === "stairs") continue;
    const b = { tx0: wl.tx, ty0: wl.ty, tx1: wl.tx, ty1: wl.ty };
    if (near(b)) boxes.push(b);
  }
  for (const t of w.tribe.towers) {
    if (t.id === movingTower) continue;
    const b = { tx0: t.tx, ty0: t.ty, tx1: t.tx + 1, ty1: t.ty + 1 };
    if (near(b)) boxes.push(b);
  }
  const out: AlignGuide[] = [];
  const mid = (a: number, b: number) => ((a + b + 1) / 2) * TILE_PX;
  // east / west: something to the side whose rows meet the box's rows (or are a tile or two off)
  for (const side of [1, -1]) {
    let best: { b: TileBox; dist: number; off: number } | null = null;
    for (const b of boxes) {
      const dist = side > 0 ? b.tx0 - box.tx1 - 1 : box.tx0 - b.tx1 - 1;
      if (dist < 0 || dist > GUIDE_REACH) continue;
      const off = b.ty1 < box.ty0 ? box.ty0 - b.ty1 : b.ty0 > box.ty1 ? b.ty0 - box.ty1 : 0;
      if (off > GUIDE_SLACK) continue;
      if (!best || off < best.off || (off === best.off && dist < best.dist)) best = { b, dist, off };
    }
    if (best) {
      const y = best.off ? mid(best.b.ty0, best.b.ty1) : mid(Math.max(box.ty0, best.b.ty0), Math.min(box.ty1, best.b.ty1));
      const from = side > 0 ? (box.tx1 + 1) * TILE_PX : box.tx0 * TILE_PX;
      const to = side > 0 ? best.b.tx0 * TILE_PX : (best.b.tx1 + 1) * TILE_PX;
      out.push({ x0: from, y0: best.off ? mid(box.ty0, box.ty1) : y, x1: to, y1: y, ok: best.off === 0, gap: best.dist, off: best.off });
    }
  }
  // north / south
  for (const side of [1, -1]) {
    let best: { b: TileBox; dist: number; off: number } | null = null;
    for (const b of boxes) {
      const dist = side > 0 ? b.ty0 - box.ty1 - 1 : box.ty0 - b.ty1 - 1;
      if (dist < 0 || dist > GUIDE_REACH) continue;
      const off = b.tx1 < box.tx0 ? box.tx0 - b.tx1 : b.tx0 > box.tx1 ? b.tx0 - box.tx1 : 0;
      if (off > GUIDE_SLACK) continue;
      if (!best || off < best.off || (off === best.off && dist < best.dist)) best = { b, dist, off };
    }
    if (best) {
      const x = best.off ? mid(best.b.tx0, best.b.tx1) : mid(Math.max(box.tx0, best.b.tx0), Math.min(box.tx1, best.b.tx1));
      const from = side > 0 ? (box.ty1 + 1) * TILE_PX : box.ty0 * TILE_PX;
      const to = side > 0 ? best.b.ty0 * TILE_PX : (best.b.ty1 + 1) * TILE_PX;
      out.push({ x0: best.off ? mid(box.tx0, box.tx1) : x, y0: from, x1: x, y1: to, ok: best.off === 0, gap: best.dist, off: best.off });
    }
  }
  return out;
}

/* ------------------------------ closing every gap ------------------------------ */

/** How far apart two loose wall ends can be and still be linked up by "Close the gaps" (tiles). */
export const SEAL_REACH = 14;

/** The run of wall each piece belongs to (connected pieces, stairs left out), by tile index. */
function runsOf(w: World): Map<number, number> {
  const run = new Map<number, number>();
  let id = 0;
  for (const wl of w.tribe.walls) {
    const k0 = wl.ty * MAP_W + wl.tx;
    if (wl.part === "stairs" || run.has(k0)) continue;
    id++;
    const q = [wl];
    run.set(k0, id);
    while (q.length) {
      const c = q.pop()!;
      for (const [dx, dy] of [...DIRS, [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
        const o = w.tribe.wallAt(c.tx + dx, c.ty + dy);
        if (!o || o.part === "stairs") continue;
        const k = o.ty * MAP_W + o.tx;
        if (run.has(k)) continue;
        run.set(k, id);
        q.push(o);
      }
    }
  }
  return run;
}

/** The tiles of a 4-connected line between two tiles (both ends left out). */
function lineTiles(ax: number, ay: number, bx: number, by: number): [number, number][] {
  const out: [number, number][] = [];
  let x = ax;
  let y = ay;
  const sx = Math.sign(bx - ax);
  const sy = Math.sign(by - ay);
  const dx = Math.abs(bx - ax);
  const dy = Math.abs(by - ay);
  for (let guard = 0; guard < 200 && (x !== bx || y !== by); guard++) {
    // one axis a step (never a diagonal hop: a raptor slips through those), along whichever is further behind
    if (x !== bx && Math.abs(bx - x) * dy >= Math.abs(by - y) * dx) x += sx;
    else y += sy;
    if (x !== bx || y !== by) out.push([x, y]);
  }
  return out;
}

export interface SealResult {
  /** pieces added at loose ends (joining a nearby wall, tower or the water's edge) */
  joined: number;
  /** pieces added to link one run's loose end to another's */
  linked: number;
  /** damaged pieces sent for repair */
  repairs: number;
  /** broken pieces (knocked down to their footings) that builders are putting back */
  rebuilding: number;
}

/**
 * "Close the gaps": make the protection walls whole. Loose ends are joined on to whatever they nearly meet
 * (further than the usual 2 tiles), the loose ends of separate runs are linked to each other with new wall,
 * every damaged piece is put on the repair list, and broken ones are rebuilt (builders do all of it).
 */
export function closeGaps(w: World): SealResult {
  const res: SealResult = { joined: 0, linked: 0, repairs: 0, rebuilding: 0 };
  if (!w.tribe.walls.length) return res;
  const before = new Set(w.tribe.walls);
  // 1) loose ends that nearly meet something: join them on (up to 6 tiles)
  res.joined = connectWalls(w, w.tribe.walls, 6).length;
  // 2) loose ends of different runs: link them up, nearest first
  const run = runsOf(w);
  const ends = w.tribe.walls.filter((wl) => wl.part !== "stairs" && DIRS.filter(([dx, dy]) => anchor(w, wl.tx + dx, wl.ty + dy)).length <= 1);
  const size = new Map<number, number>();
  run.forEach((r) => size.set(r, (size.get(r) ?? 0) + 1));
  const pairs: { a: Wall; b: Wall; d: number; same: boolean }[] = [];
  for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
    const a = ends[i];
    const b = ends[j];
    const d = Math.abs(a.tx - b.tx) + Math.abs(a.ty - b.ty);
    if (d > SEAL_REACH) continue;
    const ra = run.get(a.ty * MAP_W + a.tx)!;
    const same = ra === run.get(b.ty * MAP_W + b.tx);
    // the two ends of one run: only a ring with a hole in it (the long way round is far longer than the gap),
    // never the two arms of a short bent wall
    if (same && (size.get(ra) ?? 0) < d * 3) continue;
    pairs.push({ a, b, d, same });
  }
  pairs.sort((p, q) => p.d - q.d);
  const used = new Set<Wall>();
  const merged = new Map<number, number>();
  const root = (r: number): number => (merged.has(r) ? root(merged.get(r)!) : r);
  for (const { a, b, same } of pairs) {
    if (used.has(a) || used.has(b)) continue;
    const ra = root(run.get(a.ty * MAP_W + a.tx)!);
    const rb = root(run.get(b.ty * MAP_W + b.tx)!);
    if (ra === rb && !same) continue;
    const tiles = lineTiles(a.tx, a.ty, b.tx, b.ty).filter(([x, y]) => !w.tribe.wallAt(x, y) && !natural(w, x, y));
    if (!tiles.every(([x, y]) => w.tribe.wallSpotOk(w, x, y))) continue;
    const kind = a.upgrade ? a.upTo ?? a.kind : a.kind;
    for (const [x, y] of tiles) if (w.tribe.addWall(w, x, y, kind, "wall")) res.linked++;
    used.add(a);
    used.add(b);
    if (ra !== rb) merged.set(rb, ra);
  }
  if (res.linked) w.nav.sync(w);
  // 3) every damaged piece on the repair list; broken ones are already blueprints the builders put back
  for (const wl of w.tribe.walls) {
    if (wl.built < 1) {
      // (knocked down: it had been built, it's a blueprint again; new pieces from this pass don't count)
      if (before.has(wl) && wl.hp <= 0) res.rebuilding++;
      continue;
    }
    if (wl.hp < wallMaxHp(wl) && !w.repairs.has(`wall:${wl.id}`)) {
      w.repairs.add(`wall:${wl.id}`);
      res.repairs++;
    }
  }
  return res;
}

/** "🧱 Closing the gaps: …" for a toast. */
export function sealMessage(r: SealResult) {
  const parts = [
    r.joined + r.linked && `${r.joined + r.linked} new piece${r.joined + r.linked === 1 ? "" : "s"} to fill the holes`,
    r.repairs && `${r.repairs} damaged piece${r.repairs === 1 ? "" : "s"} to repair`,
    r.rebuilding && `${r.rebuilding} broken piece${r.rebuilding === 1 ? "" : "s"} being rebuilt`,
  ].filter(Boolean);
  return parts.length ? `Closing the gaps: ${parts.join(", ")}. Builders are on it.` : "The walls are whole: no gaps to close and nothing to repair.";
}
