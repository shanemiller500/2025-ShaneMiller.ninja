/* ------------------------------------------------------------------ */
/*  Wider streams + rivers.                                            */
/*                                                                     */
/*  Every river and stream the map was made with is broadened by about */
/*  a tile and a half each side, once per world (a new one when it's   */
/*  made, an older saved one when it loads). Like the mountain ranges  */
/*  (raiseRanges.ts), it keeps well clear of everything built or       */
/*  settled: our town and buildings, every camp, deposits, landmarks + */
/*  wherever anyone's standing. Only open ground floods (grass, dirt,  */
/*  sand, forest, jungle, swamp, mud, snow): never rock or cliffs.     */
/*  The new water is a terrain edit, so it's saved with the world.     */
/*  (Lava Monsters can't cross water at all: nav.ts "lavaDino".)       */
/* ------------------------------------------------------------------ */
import { rangeKeepMask } from "./raiseRanges";
import { MAP_H, MAP_W, T, TILE } from "./types";
import type { World } from "./world";

/** How far each side the water spreads (tiles, from the old edge). */
export const WIDEN = 1.6;
const FLOODS = new Set<T>([T.Grass, T.Dirt, T.Sand, T.Forest, T.Jungle, T.Swamp, T.Mud, T.Snow]);
export const WIDE_FLAG = "watersWide";

/** Broaden the world's rivers + streams (once). Returns how many tiles turned to water. */
export function widenWaters(w: World): number {
  if (w.flags.has(WIDE_FLAG)) return 0;
  w.flags.add(WIDE_FLAG);
  const t = w.terrain;
  const keep = rangeKeepMask(w);
  const N = MAP_W * MAP_H;
  const wet = new Uint8Array(N);
  const rapid = new Uint8Array(N);
  const r = Math.ceil(WIDEN);
  for (let i = 0; i < N; i++) {
    // (the rivers the map was made with: not a beaver pond or anything we've flooded ourselves)
    if (t.base[i] !== T.River || t.tiles[i] !== T.River) continue;
    const x = i % MAP_W;
    const y = (i - x) / MAP_W;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.hypot(dx, dy) > WIDEN) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
        const j = ny * MAP_W + nx;
        if (keep[j] || !FLOODS.has(t.tiles[j] as T)) continue;
        wet[j] = 1;
        if (t.rapids[i]) rapid[j] = 1;
      }
    }
  }
  let n = 0;
  for (let i = 0; i < N; i++) {
    if (!wet[i]) continue;
    t.setTile(i % MAP_W, Math.floor(i / MAP_W), T.River);
    if (rapid[i]) t.rapids[i] = 1;
    n++;
  }
  if (!n) return 0;
  // what grew on the new banks is under water now
  const before = w.plants.length;
  w.plants = w.plants.filter((p) => {
    const i = Math.floor(p.y / TILE) * MAP_W + Math.floor(p.x / TILE);
    return !wet[i];
  });
  if (w.plants.length !== before) w.plantsDirty = true;
  w.fire.initFuel(w);
  w.snow.init(w);
  w.nav.sync(w);
  return n;
}
