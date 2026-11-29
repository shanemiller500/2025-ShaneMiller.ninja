import { EASTERN_REALMS_FLAG, SNOW_VILLAGES } from "./easternRegions";
import { rangeKeepMask } from "./raiseRanges";
import { REGION, isWalkTile, isWaterTile } from "./terrain";
import { seedOrcs } from "./lavaOrcs";
import { MAP_W, T, TILE } from "./types";
import type { World } from "./world";

/** Migrate the marked eastern lands once; preserve construction, edits, camps and the beings already there. */
export function prepareEasternRealms(w: World) {
  if (w.flags.has(EASTERN_REALMS_FLAG)) return false;
  const keep = rangeKeepMask(w);
  w.terrain.applyEasternRealms(keep);
  w.flags.add(EASTERN_REALMS_FLAG);
  w.plants = w.plants.filter((p) => {
    if (p.planted) return true;
    const i = Math.floor(p.y / TILE) * MAP_W + Math.floor(p.x / TILE);
    if (w.terrain.region[i] === REGION.ash) return false;
    // Keep a sparse belt of snowy pines, rather than green broadleaf forests across the high snow.
    if (w.terrain.region[i] === REGION.peaks && w.terrain.elev[i] > 0.7) return p.kind === "conifer" && p.id % 3 === 0;
    return true;
  });
  w.plantsDirty = true;
  w.fire.initFuel(w);
  w.snow.init(w);
  w.nav.sync(w);
  seedOrcs(w);
  w.snowFolk.started = true;
  const siteNear = (tx: number, ty: number) => {
    for (let r = 0; r < 9; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
      const x = (tx + dx + 0.5) * TILE, y = (ty + dy + 0.5) * TILE;
      const tile = w.terrain.tileAt(x, y);
      if (!isWalkTile(tile) || isWaterTile(tile) || tile === T.Ice || !w.nav.passable("dino", x, y)) continue;
      if (w.tribe.enclosed(w, x, y) || w.colony.buildings.some((b) => Math.hypot(b.x - x, b.y - y) < 350)) continue;
      if (w.snowFolk.tribes.some((t) => Math.hypot(t.x - x, t.y - y) < 650)) continue;
      return { x, y };
    }
    return null;
  };
  for (const [tx, ty] of SNOW_VILLAGES) {
    if (w.snowFolk.tribes.length >= 4) break;
    const at = siteNear(tx, ty);
    if (at) w.snowFolk.settle(w, 1, at);
  }
  // Use the existing den/arrival logic: old animals are retained; only missing residents arrive.
  const yetis = w.dinos.filter((d) => d.species === "yeti" && !d.owner).length;
  for (let i = yetis; i < 8; i++) w.snowLife.arrive(w, "yeti", 1);
  w.monks.spreadAcrossPeaks(w);
  return true;
}
