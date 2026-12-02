/* ------------------------------------------------------------------ */
/*  Where a Lava Kingdom stands.                                       */
/*                                                                     */
/*  A kingdom used to be built right round its volcano's cone (the Eye */
/*  of the Volcano covering it). The far east's kingdom now stands out */
/*  in the open lava lands east of its volcano (KINGDOM_SEAT), with    */
/*  room for its castle ring, its realm and the Eye's tower; the great */
/*  volcano stands clear again behind it. Everything a kingdom builds  */
/*  is laid out round its SEAT (the castle, the Eye's tower, the realm */
/*  inside the walls, the fortress gate + the throne, the forges, the  */
/*  fire road's gate), where it used to be laid round the volcano.     */
/*  Its subjects make their homes there.                               */
/*                                                                     */
/*  A volcano with no seat of its own keeps its kingdom round itself.  */
/*  Fixed (nothing saved), no dice.                                    */
/* ------------------------------------------------------------------ */
import { MAP_W, TILE } from "./types";
import type { World } from "./world";

/** Where the lava lands start (tiles: as lavaLands.LANDS_X; kept here so this file needs no imports). */
const LAVA_LANDS_X = 294;
/** Each volcano's kingdom seat, in tiles (the middle of where the cone used to be: the castle centre is a little below). */
export const KINGDOM_SEAT: Readonly<Record<number, { tx: number; ty: number }>> = { 1: { tx: 364, ty: 78 } };

/** Where volcano vi's kingdom stands (px): its seat out in the lava lands, else the volcano itself. */
export function kingdomSeat(w: World, vi: number): { x: number; y: number } {
  const s = KINGDOM_SEAT[vi];
  const v = w.volcanoes[vi];
  if (s && s.tx < MAP_W - 20) return { x: (s.tx + 0.5) * TILE, y: (s.ty + 0.5) * TILE };
  return { x: v.x, y: v.y };
}

/** Has volcano vi's kingdom moved out from round its cone? */
export const kingdomMoved = (w: World, vi: number) => {
  const s = kingdomSeat(w, vi);
  const v = w.volcanoes[vi];
  return Math.hypot(s.x - v.x, s.y - v.y) > 200;
};

/** Is (x, y) in volcano vi's lands: by the volcano, or by its kingdom's seat (px)? */
export function inKingdomLand(w: World, vi: number, x: number, y: number, r = 900) {
  const v = w.volcanoes[vi];
  if (v && Math.hypot(x - v.x, y - v.y) < r) return true;
  // (a kingdom out at its own seat has the whole lava lands: its villages + the river wall, lavaLands.ts)
  if (KINGDOM_SEAT[vi] && x >= LAVA_LANDS_X * TILE) return true;
  const s = kingdomSeat(w, vi);
  return Math.hypot(x - s.x, y - s.y) < r;
}
