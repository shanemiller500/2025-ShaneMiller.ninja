import { EASTERN_REALMS_FLAG } from "./easternRegions";
import { hash2 } from "./rng";
import { REGION, isWalkTile, isWaterTile } from "./terrain";
import { MAP_W, MAP_H, TILE } from "./types";
import type { World } from "./world";
import { ORC_CAMPS, orcCamp } from "./lavaOrcs";

export interface RealmMonument { x: number; y: number; side: "yeti" | "lava"; kind: "statue" | "obelisk"; scale: number }
const monuments = new WeakMap<World, RealmMonument[]>();

/** Ancient, nonblocking landmarks distributed across each homeland; deterministic across save/load. */
export function realmMonuments(w: World): readonly RealmMonument[] {
  if (!w.flags.has(EASTERN_REALMS_FLAG)) return [];
  const old = monuments.get(w);
  if (old) return old;
  const list: RealmMonument[] = [];
  for (const side of ["yeti", "lava"] as const) {
    const columns = side === "yeti" ? [225, 244, 264, 282] : [302, 316, 330];
    for (const tx of columns) for (const ty of [17, 37, 57, 77, 94]) {
      const n = hash2(tx, ty, w.seed + 929);
      for (let ring = 0, placed = false; ring < 6 && !placed; ring++) for (let d = -ring; d <= ring && !placed; d++) {
        if (tx + d < 2 || tx + d >= MAP_W - 2 || ty + ring >= MAP_H - 2) continue;
        const x = (tx + d + 0.5) * TILE, y = (ty + ring + 0.5) * TILE;
        const tile = w.terrain.tileAt(x, y);
        const region = w.terrain.region[Math.floor(y / TILE) * MAP_W + Math.floor(x / TILE)];
        if (!isWalkTile(tile) || isWaterTile(tile) || !w.nav.passable("dino", x, y)) continue;
        if (region !== (side === "lava" ? REGION.ash : REGION.peaks)) continue;
        if (side === "lava" && ORC_CAMPS.some((_, i) => { const camp = orcCamp(w, i); return Math.hypot(camp.x - x, camp.y - y) < 240; })) continue;
        if (side === "yeti" && w.snowFolk.tribes.some((t) => t.lodges.some((l) => Math.hypot(l.x - x, l.y - y) < 130))) continue;
        if (w.colony.buildings.some((b) => Math.hypot(b.x - x, b.y - y) < 180) || w.tribe.enclosed(w, x, y)) continue;
        list.push({ x, y, side, kind: n > 0.32 ? "statue" : "obelisk", scale: 0.85 + n * 0.55 });
        placed = true;
      }
    }
  }
  monuments.set(w, list);
  return list;
}
