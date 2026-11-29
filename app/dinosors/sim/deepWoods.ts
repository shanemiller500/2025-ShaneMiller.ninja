/* ------------------------------------------------------------------ */
/*  The Deep Woods: the pine forest between the eastern plateau's      */
/*  edge and the Yetis' snow country.                                  */
/*                                                                     */
/*   • Big, close-packed pines, grown tall (planted once per world:     */
/*     DEEP_WOODS_FLAG; the trees are kept like a garden's, so nature's */
/*     thinning never clears them).                                    */
/*   • Hard going: big animals, Yetis, Lava Monsters and Stone People   */
/*     can barely push through (BIG_SLOW), so they go round if they    */
/*     can. People and small animals slip between the trunks, slowly   */
/*     (SMALL_SLOW).                                                   */
/* ------------------------------------------------------------------ */
import { sizeOf } from "./dinos";
import { makePlant } from "./plants";
import { hash2, makeRng } from "./rng";
import { MAP_H, MAP_W, T, TILE, type Dino } from "./types";
import type { World } from "./world";

export const DEEP_WOODS_FLAG = "deepWoods:1";
/** Speed in the woods (× the usual): anything big… and people + small animals. */
export const BIG_SLOW = 0.22;
export const SMALL_SLOW = 0.55;
/** An animal this size or smaller counts as small (px). */
export const SMALL_SIZE = 42;
/** What it costs a path to go through a tile of it (route planners go round if there's a way). */
export const WOODS_COST = 3.2;

/** The band (tiles): from the plateau's edge to just short of the snow country, top to bottom of the eastern lands. */
const Y0 = 8;
const Y1 = 96;
const X0 = 203;
/** the snow country's western edge (easternRegions.ts inSnowRealm), one tile short of it */
const xEnd = (ty: number) => 213 + Math.floor(Math.max(0, ty - 75) * 0.22);

/** Ground the woods grow on (not water, not the desert's sand, not bare mountain). */
const WOODED = new Set<T>([T.Forest, T.Grass, T.Rock, T.Dirt, T.Jungle, T.Snow]);

const masks = new WeakMap<World, { v: number; m: Uint8Array }>();
/** Which tiles are deep woods (worked out again when the land changes). */
export function deepWoodsMask(w: World): Uint8Array {
  const hit = masks.get(w);
  if (hit && hit.v === w.terrain.version) return hit.m;
  const m = new Uint8Array(MAP_W * MAP_H);
  if (MAP_W > 214) {
    for (let ty = Y0; ty <= Y1; ty++) for (let tx = X0; tx <= xEnd(ty); tx++) {
      const i = ty * MAP_W + tx;
      if (WOODED.has(w.terrain.tiles[i] as T)) m[i] = 1;
    }
  }
  masks.set(w, { v: w.terrain.version, m });
  return m;
}

/** In the deep woods at (x, y)? */
export function inDeepWoods(w: World, x: number, y: number) {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  if (tx < X0 || ty < Y0 || ty > Y1 || tx >= MAP_W) return false;
  return deepWoodsMask(w)[ty * MAP_W + tx] === 1;
}

/** How fast an animal gets through the woods where it stands (× its speed; 1 = not in the woods). */
export function woodsSpeed(w: World, d: Dino) {
  if (!inDeepWoods(w, d.x, d.y)) return 1;
  return sizeOf(d) <= SMALL_SIZE ? SMALL_SLOW : BIG_SLOW;
}

/**
 * Once per world: the woods grown thick + tall. The ground turns to forest floor, a big pine stands on
 * (nearly) every tile of it, and the trees already there grow taller. Made with its own dice.
 */
export function growDeepWoods(w: World) {
  if (w.flags.has(DEEP_WOODS_FLAG)) return false;
  w.flags.add(DEEP_WOODS_FLAG);
  const m = deepWoodsMask(w);
  for (let i = 0; i < m.length; i++) {
    if (!m[i] || w.terrain.tiles[i] === T.Forest) continue;
    if (w.terrain.tiles[i] === T.Grass || w.terrain.tiles[i] === T.Dirt || w.terrain.tiles[i] === T.Jungle) w.terrain.setTile(i % MAP_W, Math.floor(i / MAP_W), T.Forest);
  }
  const mask = deepWoodsMask(w);
  const shared = w.rng;
  w.rng = makeRng(w.seed * 811 + 7);
  let added = 0;
  try {
    // the trees already in there grow tall
    for (const p of w.plants) {
      if ((p.kind === "conifer" || p.kind === "broadleaf") && !p.stump && inDeepWoods(w, p.x, p.y)) {
        p.vigor = Math.max(p.vigor ?? 1, 1.3);
        p.size = Math.max(p.size, 1.15);
        p.planted = true;
      }
    }
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      const tx = i % MAP_W;
      const ty = Math.floor(i / MAP_W);
      // (a few gaps, so it isn't a hedge)
      if (hash2(tx, ty, w.seed + 911) > 0.9) continue;
      const x = (tx + 0.25 + hash2(tx, ty, w.seed + 912) * 0.5) * TILE;
      const y = (ty + 0.3 + hash2(tx, ty, w.seed + 913) * 0.6) * TILE;
      if (w.plants.some((p) => !p.stump && Math.abs(p.x - x) < 22 && Math.abs(p.y - y) < 22)) continue;
      const big = 1.12 + hash2(tx, ty, w.seed + 914) * 0.3;
      const p = makePlant(w, hash2(tx, ty, w.seed + 915) > 0.92 ? "broadleaf" : "conifer", x, y, big);
      p.vigor = big;
      p.planted = true;
      w.plants.push(p);
      added++;
    }
  } finally {
    w.rng = shared;
  }
  w.plantsDirty = true;
  w.fire.initFuel(w);
  return added > 0;
}
