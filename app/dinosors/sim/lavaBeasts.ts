/* ------------------------------------------------------------------ */
/*  The lava lands' beasts: made-up dinosaurs + monsters of the        */
/*  volcano range, the lava rivers and the lava spouts.                */
/*                                                                     */
/*  • The Magma Rex: a black-glass tyrannosaur with lava glowing       */
/*    through the cracks in its hide, the lava lands' apex hunter.     */
/*    Only ever one.                                                   */
/*  • Cinderhorns: horned herds with frills like glowing coals.        */
/*  • Emberwings: pterosaurs with ember-glowing wings, riding the hot  */
/*    air off the rivers.                                              */
/*  • Clinkerbacks: armoured giants with shells of cooled lava.        */
/*  • Magma Wyrms: giant serpents of rock + lava living in the lava    */
/*    rivers (the rarest).                                             */
/*                                                                     */
/*  Fire and lava can't hurt any of them (dinos.ts), they wade         */
/*  through the lava rivers, and the Lava Monsters leave them be (one  */
/*  of theirs: lavaFolk.lavaPrey). The hunters' bites set what they    */
/*  catch alight (behavior.resolveTussle). They never need food or     */
/*  water: they live on the heat. Now and then they wander down to a   */
/*  lava river for a soak, and they keep to the lava lands (one that   */
/*  strays far heads back to the hot spots). Anyone can put them down  */
/*  by hand with the Dinos tool like any animal.                       */
/*                                                                     */
/*  `LavaLife` keeps their numbers round the hot spots (its own dice,  */
/*  so the rest of the world plays out the same), topping them up      */
/*  slowly, out of view. Nothing saved but whether they've arrived.    */
/* ------------------------------------------------------------------ */
import { sp } from "../data/species";
import { addDino, findSpawnSpot, setState } from "./dinos";
import { LAVA_BEAST_LIST, isLavaBeast } from "./lavaBeastKinds";
import { makeRng, type Rng } from "./rng";
import { MAP_W, TILE, type Dino, type SpeciesId } from "./types";
import { fieldCones, greatRivers, nearestRiverTile } from "./volcanoField";
import type { World } from "./world";

export { isLavaBeast, LAVA_BEASTS, LAVA_BEAST_LIST } from "./lavaBeastKinds";

/** How many of each the lava lands keep. */
export const LAVA_KEEP: Readonly<Record<string, number>> = { magmaRex: 1, cinderhorn: 6, emberwing: 4, clinkerback: 3, magmaWyrm: 2 };
/** How many come at a time (a herd or a pair, or one). */
const GROUP: Readonly<Record<string, number>> = { magmaRex: 1, cinderhorn: 3, emberwing: 2, clinkerback: 2, magmaWyrm: 1 };
/** Seconds between newcomers of a kind that's short. */
const BACK = 240;
/** Strays further than this from their hot spot head back (px). */
const STRAY = 1300;
/** How near a lava river has to be for one to wander over for a soak (px). */
const SOAK_R = 600;

/** The hot spots they live round: the volcano range's cones, the lava rivers, the lone volcanoes (px). */
export function hotSpots(w: World): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (const c of fieldCones(w)) out.push({ x: c.x, y: c.y + 120 });
  for (const r of greatRivers(w)) {
    for (let k = 4; k < r.center.length; k += 8) {
      const i = r.center[k];
      out.push({ x: ((i % MAP_W) + 0.5) * TILE, y: (Math.floor(i / MAP_W) + 0.5) * TILE });
    }
  }
  return out;
}

const soaking = new WeakMap<Dino, number>();

/**
 * Its lava-lands habits (from behavior.thinkDino, before the shared animal brain). True = handled: a stray
 * heads back to the hot spots; now and then an idle one goes and soaks in a lava river.
 */
export function lavaBeastThink(w: World, d: Dino): boolean {
  if (!isLavaBeast(d) || d.owner || d.caged || d.netted || d.under || d.species === "lavaSnake") return false;
  if (d.state === "faint" || d.state === "sleep" || d.state === "knocked" || d.state === "carried") return false;
  // a stray (carried off, or put down by hand far away) heads back to the hot spots
  if (d.homeX && Math.hypot(d.x - d.homeX, d.y - d.homeY) > STRAY && sp(d.species).move !== "fly") {
    if (d.state !== "wander" || Math.hypot(d.tx - d.homeX, d.ty - d.homeY) > 60) setState(d, "wander", d.homeX, d.homeY);
    return true;
  }
  // soaking: stays put in the lava a while
  const until = soaking.get(d);
  if (until !== undefined) {
    if (w.elapsed > until || d.targetId) soaking.delete(d);
    else return true;
  }
  // nothing doing: now and then (not all together) over to a lava river for a soak
  if (!d.targetId && sp(d.species).move !== "fly" && (Math.floor(w.elapsed / 25) + d.id) % 6 === 0 && d.state === "idle") {
    const at = nearestRiverTile(w, d.x, d.y, SOAK_R);
    if (at) {
      setState(d, "wander", at.x, at.y);
      soaking.set(d, w.elapsed + 20 + (d.id % 10));
      return true;
    }
  }
  return false;
}

export class LavaLife {
  /** off in bare test worlds (and wherever wildlife is off); on in every real game */
  enabled = true;
  seeded = false;
  private rng: Rng;
  private tickT = 0;
  private backT: Partial<Record<SpeciesId, number>> = {};

  constructor(seed = 1) {
    this.rng = makeRng(seed * 173 + 29);
  }

  update(w: World, dt: number) {
    if (!this.enabled || !w.wildlife.enabled || w.extinction.wasteland) return;
    this.tickT -= dt;
    if (this.tickT > 0) return;
    this.tickT = 5;
    if (!this.seeded) {
      if (w.elapsed < 120 || !fieldCones(w).length) return;
      this.seeded = true;
      for (const s of LAVA_BEAST_LIST) this.arrive(w, s, LAVA_KEEP[s] ?? 1);
      return;
    }
    for (const s of LAVA_BEAST_LIST) {
      let n = 0;
      for (const d of w.dinos) if (d.species === s && !d.owner && !d.under && !d.caged) n++;
      if (n >= (LAVA_KEEP[s] ?? 1)) continue;
      const t = (this.backT[s] = (this.backT[s] ?? BACK * (0.7 + this.rng() * 0.6)) - 5);
      if (t > 0) continue;
      this.backT[s] = undefined;
      this.arrive(w, s, Math.min(GROUP[s] ?? 1, (LAVA_KEEP[s] ?? 1) - n));
    }
  }

  /** `n` of a kind turn up at one of the hot spots (out of view). Returns them. */
  arrive(w: World, s: SpeciesId, n: number): Dino[] {
    const spots = hotSpots(w);
    if (!spots.length) return [];
    const def = sp(s);
    const out: Dino[] = [];
    const base = spots[Math.floor(this.rng() * spots.length)];
    const herd = def.herd > 0.3 && n > 1 ? w.nextId() : 0;
    for (let i = 0; i < n; i++) {
      let spot: { x: number; y: number } | null = null;
      for (let k = 0; k < 8 && !spot; k++) {
        const p = findSpawnSpot(w, def, base.x + (this.rng() - 0.5) * 160, base.y + (this.rng() - 0.5) * 120, 200);
        if (p && (k > 4 || !w.inView(p.x, p.y, 80))) spot = p;
      }
      if (!spot) continue;
      const d = addDino(w, s, spot.x, spot.y, { growth: 1, herd, homeX: base.x, homeY: base.y, hunger: 0, thirst: 0 });
      // (the legend never lays eggs: it comes out of the lava lands instead)
      if (s === "magmaRex" || s === "magmaWyrm") d.layT = 1e9;
      out.push(d);
    }
    return out;
  }

  serialize() {
    return { seeded: this.seeded };
  }
  load(d: { seeded?: boolean } | undefined) {
    this.seeded = !!d?.seeded;
  }
}
