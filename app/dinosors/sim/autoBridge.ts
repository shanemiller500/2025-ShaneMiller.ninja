/* ------------------------------------------------------------------ */
/*  Bridges where our people need to cross.                            */
/*                                                                     */
/*  Our people never walk in water (nav.ts: "human"). So when one of   */
/*  them can't get somewhere and it's only water in the way (an animal */
/*  could wade it), Auto lays a line of bridge blueprints across the   */
/*  narrowest stretch on the way, and the builders put them up from    */
/*  the bank, a tile at a time. Then everyone crosses dry-shod.        */
/* ------------------------------------------------------------------ */
import { BUILDINGS } from "../data/colony";
import { isWaterTile } from "./terrain";
import { MAP_W, TILE, type Building, type Human, type T } from "./types";
import { nodePos } from "./nav";
import type { World } from "./world";

/** A crossing wider than this (tiles of water in a row) isn't worth bridging. */
export const MAX_SPAN = 8;
/** A walk this many times longer than the straight line to get there: worth a bridge, if water's what's in the way. */
export const DETOUR = 1.8;
/** Seconds between crossings Auto plans (so one blocked errand doesn't lay bridges everywhere). */
const EVERY = 6;

const last = new WeakMap<World, number>();

/** Is anyone of ours an Auto worker (who'd plan for the tribe)? */
const autoTribe = (w: World) => w.humans.some((h) => h.role === "auto" && !h.child && !h.stranger && !h.under);

/**
 * One of ours found no way to (gx, gy). If it's only water in the way, plan a bridge across it. Returns how many
 * bridge tiles were laid out (0: none needed / possible right now).
 */
export function bridgeTheWay(w: World, h: Human, gx: number, gy: number, walkTiles = Infinity): number {
  if (h.stranger || h.level || h.under) return 0;
  if (!autoTribe(w) || !w.camp.learned.has(BUILDINGS.bridge.tech!)) return 0;
  const t0 = last.get(w) ?? -Infinity;
  if (w.elapsed - t0 < EVERY && w.elapsed >= t0) return 0;
  last.set(w, w.elapsed);
  const laid = bridgeAcross(w, h, { x: gx, y: gy }, walkTiles);
  if (laid.length) {
    const b = laid[0];
    w.toast("🌉", w.flags.has("autoBridge") ? `Auto planned a bridge (${laid.length} tile${laid.length === 1 ? "" : "s"}) so ${h.name} can get across.` : `Our people don't walk in the water. ${h.name} needs to get across, so Auto planned a bridge there (${laid.length} tile${laid.length === 1 ? "" : "s"}): the builders put it up from the bank.`, b.x, b.y);
    w.flags.add("autoBridge");
  }
  return laid.length;
}

/**
 * Lay bridge blueprints over the water on the way from `from` to `to` (the way an animal would wade it). Nothing if
 * there's no water on the way, a stretch is too wide, or a crossing is already going up close by. Returns the
 * blueprints laid.
 */
export function bridgeAcross(w: World, from: { x: number; y: number }, to: { x: number; y: number }, walkTiles = Infinity): Building[] {
  const path = w.nav.find(w, "dino", from.x, from.y, 0, to.x, to.y, 0, 9000);
  if (!path || !path.length) return [];
  // (they can walk round: only worth it if wading — i.e. a bridge — makes it a much shorter way)
  const pts = [from, ...path.map((n) => nodePos(n)), to];
  if (walkTiles < Infinity && routeLength(pts) / TILE * DETOUR > walkTiles) return [];
  // the water along the way, in order (the route is corners only: walk each leg, half a tile at a time)
  const runs: number[][] = [];
  let run: number[] = [];
  let prev = -1;
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1];
    const b = pts[k];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (TILE / 2)));
    for (let j = 0; j <= steps; j++) {
      const x = a.x + ((b.x - a.x) * j) / steps;
      const y = a.y + ((b.y - a.y) * j) / steps;
      const i = Math.floor(y / TILE) * MAP_W + Math.floor(x / TILE);
      if (i === prev) continue;
      const wetAt = (t: number) => isWaterTile(w.terrain.tiles[t] as T) && !w.nav.isBridge(t) && !w.nav.isGate(t);
      // a diagonal step: bridge the side tile too, so the deck joins edge to edge (nobody squeezes corner to corner)
      if (prev >= 0 && prev % MAP_W !== i % MAP_W && Math.floor(prev / MAP_W) !== Math.floor(i / MAP_W)) {
        const side = Math.floor(prev / MAP_W) * MAP_W + (i % MAP_W);
        if (wetAt(side) && !run.includes(side)) run.push(side);
      }
      prev = i;
      const wet = wetAt(i);
      if (wet) {
        if (!run.includes(i)) run.push(i);
      } else if (run.length) {
        runs.push(run);
        run = [];
      }
    }
  }
  if (run.length) runs.push(run);
  if (!runs.length || runs.some((r) => r.length > MAX_SPAN)) return [];
  const laid: Building[] = [];
  for (const r of runs) {
    // a crossing already going up near here: the builders are on it (don't start a second one beside it)
    const near = (b: Building) => b.kind === "bridge" && b.built < 1 && r.some((i) => Math.abs(b.tx - (i % MAP_W)) <= NEAR && Math.abs(b.ty - Math.floor(i / MAP_W)) <= NEAR);
    if (w.colony.buildings.some(near)) continue;
    for (const i of r) {
      const b = w.colony.addBuilding(w, "bridge", ((i % MAP_W) + 0.5) * TILE, (Math.floor(i / MAP_W) + 0.5) * TILE);
      if (b && typeof b === "object") laid.push(b);
    }
  }
  return laid;
}

/** How far it is along a route (px). */
export function routeLength(pts: { x: number; y: number }[]) {
  let d = 0;
  for (let k = 1; k < pts.length; k++) d += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
  return d;
}

/** A blueprint this close (tiles) to a crossing counts as that crossing being built already. */
const NEAR = 10;
