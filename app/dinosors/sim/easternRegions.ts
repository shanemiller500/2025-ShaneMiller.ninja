import { fbm } from "./rng";
import { T } from "./types";

/** Tile-space boundaries matching the marked eastern plateau, snow country and far-eastern kingdom. */
export const EASTERN_REGIONS = { highland: 208, snowWest: 214, snowEast: 294, ashWest: 294 } as const;
export const ASH_REGION = 6;
export const EASTERN_REALMS_FLAG = "easternRealms:1";
export const SNOW_VILLAGES = [[225, 56], [268, 75], [231, 87], [282, 46]] as const;
export const HERMITAGES = [[230, 68], [252, 83], [277, 63]] as const;

export function inSnowRealm(x: number, y: number) {
  return y >= 8 && y <= 99 && x >= 214 + Math.max(0, y - 75) * 0.22 && x <= 294 - Math.max(0, y - 75) * 0.35;
}

/** Shape, rather than just tint, the land. Waterways and the existing volcanic cones survive. */
export function easternTile(x: number, y: number, seed: number, tile: T, height: number, elev: number, region: number) {
  if (x < EASTERN_REGIONS.highland) return { tile, height, elev, region };
  const wet = tile === T.Deep || tile === T.Shallow || tile === T.River;
  const noise = fbm(x / 9, y / 9, seed + 829);
  if (!wet) height = Math.max(height, 1.1 + noise * 0.28);
  elev = Math.max(elev, wet ? 0 : 0.48);
  if (x >= EASTERN_REGIONS.ashWest) {
    region = ASH_REGION;
    if (!wet && tile !== T.Volcano && tile !== T.Mountain && tile !== T.Cave) tile = T.Basalt;
    // These are volcanic heights: altitude must never give them white snowcaps.
    elev = Math.min(elev, 0.5);
  } else if (inSnowRealm(x, y)) {
    region = 2; // REGION.peaks; kept independent of Terrain to avoid an import cycle.
    if (!wet) {
      elev = Math.max(elev, 0.76 + noise * 0.24);
      height = Math.max(height, 2.2 + noise * 1.1);
      if (tile !== T.Mountain && tile !== T.Cliff && tile !== T.Cave && tile !== T.Ice && tile !== T.Nest) tile = T.Snow;
      // Scattered tall ridges, with broad snowy shelves between them for the inhabitants.
      const ridge = Math.abs(Math.sin(x * 0.23 + y * 0.1 + noise * 2));
      if (!wet && tile === T.Snow && ridge > 0.985 && noise > 0.5) { tile = T.Mountain; elev = 1; }
    }
  }
  return { tile, height, elev, region };
}
