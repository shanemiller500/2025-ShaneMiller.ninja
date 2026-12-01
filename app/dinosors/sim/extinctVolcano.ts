/* ------------------------------------------------------------------ */
/*  The EXTINCT volcano: the first volcano, the one by the camp, went  */
/*  out long ago. It never erupts, its crater is cold, and the land    */
/*  round it has grown back green: grass and woods over the old lava  */
/*  field and up its slopes, wild plants all round.                    */
/*                                                                     */
/*   • Everything that needs a live volcano (eruptions, the            */
/*     supervolcano, the dragons' drops, the Lava Monsters' hot tub)   */
/*     uses the far east's instead: `w.fireMountain`.                  */
/*   • Lava Monsters that called it home go to the far east's.         */
/*   • A save from when it was alive: its Lava Kingdom (castle, Eye,   */
/*     realm, spouts, works) is gone, any lava left round it cools at  */
/*     once, and the burnt land greens up.                             */
/*                                                                     */
/*  Saved: the greened ground (tile edits) and one flag. No dice.      */
/* ------------------------------------------------------------------ */
import { generatePlants } from "./plants";
import { valueNoise } from "./rng";
import { LM, isWaterTile } from "./terrain";
import { MAP_H, MAP_W, T, TILE } from "./types";
import type { World } from "./world";

/** How far round it the land has grown back (tiles): its slopes, its old lava field, the old volcano field. */
export const GREEN_R = 52;
/** The old volcano's index in w.volcanoes. */
export const EXTINCT_VI = 0;
const GREEN_FLAG = "extinctGreen1";

/** Every Lava Kingdom record of the old volcano (flags keyed by its index). */
const STALE = [/^lavaKingdom:0$/, /^lavaQuelled:0$/, /^(lavaSpouts|lavaRealm|lavaCastle|lavaWork|lavaEye):0:/];

const ticks = new WeakMap<World, { acc: number; regreen: number; purged: boolean }>();

/** Within the greened land round the old volcano (tile coords). */
export function inGreenLand(tx: number, ty: number) {
  return Math.hypot(tx - LM.volcano.x, ty - LM.volcano.y) <= GREEN_R;
}

/** Once a second (from World.update). */
export function extinctVolcanoTick(w: World, dt: number) {
  if (!w.volcano.extinct) return;
  let s = ticks.get(w);
  if (!s) ticks.set(w, (s = { acc: 1, regreen: 0, purged: false }));
  s.acc += dt;
  if (s.acc < 1) return;
  s.acc = 0;
  if (!s.purged) {
    s.purged = true;
    for (const f of Array.from(w.flags)) if (STALE.some((re) => re.test(f))) w.flags.delete(f);
  }
  coolDown(w);
  rehome(w);
  // the land grows back: all at once the first time, then now and then (lava thrown its way since, burnt ground)
  s.regreen -= 1;
  if (!w.flags.has(GREEN_FLAG) || s.regreen <= 0) {
    s.regreen = 30;
    const sprout = !w.flags.has(GREEN_FLAG);
    w.flags.add(GREEN_FLAG);
    greenUp(w, sprout);
  }
}

/** No lava left molten round it (not even "held": its old hot tub, its old field's rivers). */
function coolDown(w: World) {
  const L = w.lava;
  let changed = false;
  for (const i of Array.from(L.active)) {
    const x = i % MAP_W;
    const y = (i - x) / MAP_W;
    if (!inGreenLand(x, y)) continue;
    L.heat[i] = 0;
    L.active.delete(i);
    L.held.delete(i);
    changed = true;
  }
  const before = L.heads.length;
  L.heads = L.heads.filter((h) => !inGreenLand(h.x, h.y));
  if (changed || L.heads.length !== before) L.version++;
}

/** Its Lava Monsters move to the far east's volcano. */
function rehome(w: World) {
  const old = w.volcano;
  const to = w.fireMountain;
  for (const d of w.dinos) {
    if (d.species !== "lavaFolk" || Math.hypot(d.homeX - old.x, d.homeY - old.y) >= 900) continue;
    d.homeX = to.x;
    d.homeY = to.y;
    d.lavaKing = undefined;
  }
}

/**
 * The burnt land grows back: the old lava rock, the ash slopes and the scorched ground round it turn to grass and
 * woods (its summit stays bare rock), and wild plants come up on it (`sprout`: the first time).
 */
export function greenUp(w: World, sprout: boolean) {
  const tr = w.terrain;
  const grown = new Set<number>();
  const x0 = Math.max(0, LM.volcano.x - GREEN_R);
  const x1 = Math.min(MAP_W - 1, LM.volcano.x + GREEN_R);
  const y0 = Math.max(0, LM.volcano.y - GREEN_R);
  const y1 = Math.min(MAP_H - 1, LM.volcano.y + GREEN_R);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!inGreenLand(tx, ty)) continue;
      const i = ty * MAP_W + tx;
      const t = tr.tiles[i] as T;
      if (isWaterTile(t)) continue;
      w.fire.burnt[i] = 0;
      w.fire.scorched.delete(i);
      if (t !== T.Basalt && t !== T.Volcano) continue;
      // woods in patches, thicker up the old cone's slopes
      const n = valueNoise(tx / 6, ty / 6, w.seed + 6113);
      const slope = Math.hypot(tx - LM.volcano.x, (ty - LM.volcano.y) * 1.15) < 15;
      tr.setTile(tx, ty, n > (slope ? 0.45 : 0.6) ? T.Forest : T.Grass);
      grown.add(i);
    }
  }
  if (sprout && grown.size) generatePlants(w, (tx, ty) => grown.has(ty * MAP_W + tx));
  // (any plants that were burnt black there are healthy again)
  if (sprout) {
    for (const p of w.plants) {
      if (p.burnt > 0 && inGreenLand(Math.floor(p.x / TILE), Math.floor(p.y / TILE))) p.burnt = 0;
    }
    w.plantsDirty = true;
  }
  return grown.size;
}
