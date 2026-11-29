/* ------------------------------------------------------------------ */
/*  The animals of the snowy Great Peaks.                              */
/*                                                                     */
/*  • Snow leopards: lone ambush hunters, smoky-spotted, almost        */
/*    invisible lying still on the snowy rocks.                        */
/*  • Rimeclaws: fluffy white pack raptors of the snowfields.          */
/*  • Frosthorns: shaggy horned herds of the passes (the Snow People's */
/*    mounts) and Glacierbacks: woolly armoured giants of the ice.     */
/*  • The Snow Rex: a white-furred tyrannosaur, the peaks' apex        */
/*    hunter. Camouflaged on the snowfields, it hunts hardest in a     */
/*    blizzard, sleeps in a mountain cave, and its roar carries for    */
/*    miles. Only ever one.                                            */
/*  • The Yeti: a rare make-believe giant guarding its ice cave. It    */
/*    roars, hurls blocks of ice, then charges anything that comes too */
/*    near, and never strays far from home. Only ever one.             */
/*                                                                     */
/*  They use the shared creature AI (hunting, herding, fleeing, eating */
/*  …) from behavior.ts. This adds what the cold gives them: they keep */
/*  to the snow (anything that strays off it heads back up), shelter   */
/*  in caves, blend in on snow (`snowCamo`), and the Yeti's own den    */
/*  brain. `SnowLife` keeps their numbers (its own dice, so the rest   */
/*  of the world plays out the same): rare ones never breed, the rest  */
/*  are topped up slowly from the high ground, never in view.          */
/* ------------------------------------------------------------------ */
import { iceArrows, iceVsLava } from "./armsRace";
import { siegeThink } from "./iceSiege";
import { sp } from "../data/species";
import { addDino, emote, findSpawnSpot, setState, sizeOf } from "./dinos";
import { hurtHuman } from "./injury";
import { dies } from "./death";
import { P } from "./particles";
import { makeRng, pick, type Rng } from "./rng";
import { go, say } from "./humans";
import { EAST_CAVES, REGION } from "./terrain";
import { hitDino } from "./tribe";
import { yetiDueling } from "./yetiFeud";
import { coolLava, isLavaFolk } from "./lavaFolk";
import { shieldBlock } from "./lavaShield";
import { yetiWreckThink } from "./lavaRoads";
import { lookoutThink } from "./yetiTowers";
import { raidChaseOk, raidOf, raidThink, raidTick } from "./yetiRaid";
import { atWar, castleSite, clanHomeThink, clanWarThink, inClan, snowyAt, stealthy, warChaseOk, yetiKeep } from "./yetiClan";
import { BOW, clanArcher, loose } from "./yetiArms";
import { MAP_H, MAP_W, T, TILE, type Brute, type Dino, type Human, type SpeciesId } from "./types";
import type { World } from "./world";
import { SHOOT_R } from "./ranges";
import { yetiAmbushThink } from "./yetiAmbush";

const SNOW_LIST: SpeciesId[] = ["snowLeopard", "yeti", "snowRex", "frosthorn", "rimeclaw", "glacierback"];
export const SNOW_SPECIES = new Set<SpeciesId>(SNOW_LIST);
export const isSnowBeast = (d: Pick<Dino, "species">) => SNOW_SPECIES.has(d.species);
/** The legends never lay eggs (they arrive from the high snow instead)… */
const RARE = new Set<SpeciesId>(["yeti", "snowRex"]);
/** …and there is only ever one Snow Rex (a few Yetis, each with its own den). */
const ONLY_ONE = new Set<SpeciesId>(["snowRex"]);
/** How many of each the peaks keep (SnowLife tops them up slowly; the common ones may also breed up to this). */
/** Seconds between Yetis coming down to the peaks: when there are hardly any (under 2), and otherwise. */
export const YETI_BACK = { few: 120, more: 200 };
export const SNOW_KEEP: Partial<Record<SpeciesId, number>> = { snowLeopard: 3, rimeclaw: 4, frosthorn: 6, glacierback: 3, snowRex: 1, yeti: 3 };
/** Where each lives (tiles): the high snowfields, the passes' meadows, the ice. */
const SNOW_HOMES: Record<SpeciesId, [number, number][]> = {
  snowLeopard: [[226, 20], [262, 34], [238, 13]],
  rimeclaw: [[234, 30], [258, 27]],
  frosthorn: [[230, 44], [262, 50]],
  glacierback: [[236, 37], [266, 40]],
  snowRex: [[240, 31]],
  // each Yeti its own den: the ice caves + the high snowfields
  yeti: [[271, 26], [233, 42], [241, 13], [258, 34], [226, 19]],
} as Record<SpeciesId, [number, number][]>;

/** The Yeti treats anything this close to its cave as an intruder (px)… */
export const YETI_R = 330;
/** How much further off a Yeti picks out a Lava Monster than anything else (and how far it'll chase one from its den). */
const LAVA_HATE = 1.7;
/** …gives up a chase this far from it… */
const YETI_LEASH = 640;
/** …and throws ice from this far (px). */
const HURL = { min: 110, max: SHOOT_R, cd: 4.2 };
/** …but it lets people walk right up before it springs its ambush (px), then lunges this fast (px/s). */
const AMBUSH_R = 150;
const LUNGE = 125;
/** Out of the cold this far from home (px): head back up. */
const STRAY = 700;
const YETI_SCARVES = ["#c43d4b", "#2877b8", "#d69a22", "#6947a8", "#38865d"];
const winter = (w: World) => Math.floor((w.day - 1) / 3) % 4 === 3;

/** Yetis that meet become a lasting raiding band, marked by matching scarves. */
function yetiBands(w: World) {
  const ys = w.dinos.filter((d) => d.species === "yeti" && !d.owner);
  for (const y of ys) {
    const nearby = ys.filter((o) => o !== y && Math.hypot(o.x - y.x, o.y - y.y) < 420);
    if (!nearby.length) continue;
    const packs = new Set([y.yetiPack ?? y.id, ...nearby.map((o) => o.yetiPack ?? o.id)]);
    const pack = Math.min(...Array.from(packs));
    const scarf = y.yetiScarf ?? nearby.find((o) => o.yetiScarf)?.yetiScarf ?? YETI_SCARVES[Math.abs(pack) % YETI_SCARVES.length];
    for (const member of ys) {
      const memberPack = member.yetiPack ?? member.id;
      if (member.id === y.id || nearby.includes(member) || packs.has(memberPack)) {
        member.yetiPack = pack;
        member.yetiScarf = scarf;
      }
    }
  }
}

type Prey = { kind: "human"; h: Human } | { kind: "dino"; d: Dino } | { kind: "brute"; b: Brute };
const posOf = (p: Prey) => (p.kind === "human" ? p.h : p.kind === "dino" ? p.d : p.b);

/* ------------------------------ the Yetis' caves ------------------------------ */

const densOf = new WeakMap<World, { x: number; y: number }[]>();
/** A Yeti counts as living in a den when its home is this close to one (px). */
const AT_DEN = 40;

/**
 * The Yetis' ice caves: one near each of their haunts, as high up the mountain as a Yeti can stand
 * (the highest walkable snow around, best of all right under a rock face the cave is cut into).
 * Always the same spots for a world, so there's a cave to see whether or not anything lives in it.
 */
export function yetiDens(w: World): { x: number; y: number }[] {
  let list = densOf.get(w);
  if (list) return list;
  list = [];
  // (walkability comes from the nav grid: make sure it's been built before anything is judged by it)
  if (!w.nav.version) w.nav.sync(w);
  const t = w.terrain;
  const homes = w.terrain.gen >= 6 || w.flags.has("easternRealms:1")
    ? [...SNOW_HOMES.yeti, [227, 63], [268, 79], [239, 90], [282, 57]] : SNOW_HOMES.yeti;
  for (const [bx, by] of homes) {
    let best: { x: number; y: number } | null = null;
    let bs = -Infinity;
    for (let dy = -10; dy <= 10; dy++) {
      for (let dx = -10; dx <= 10; dx++) {
        const tx = bx + dx;
        const ty = by + dy;
        if (tx < 2 || ty < 2 || tx >= MAP_W - 2 || ty >= MAP_H - 2) continue;
        const x = tx * TILE + TILE / 2;
        const y = ty * TILE + TILE / 2;
        if (!snowGround(w, x, y) || !w.nav.passable("dino", x, y) || !w.nav.passable("human", x, y + TILE)) continue;
        if (list.some((d) => Math.hypot(d.x - x, d.y - y) < 340)) continue;
        // open snow round the door: it needs room to ambush, and a hunting party has to be able to get at it
        let open = 0;
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          const p = { x: x + Math.cos(a) * 150, y: y + Math.sin(a) * 90 };
          if (snowPath(w, { x, y }, p) && w.nav.passable("human", p.x, p.y)) open++;
        }
        if (open < 5) continue;
        const north = t.tiles[(ty - 1) * MAP_W + tx];
        const face = north === T.Mountain || north === T.Rock || !w.nav.passable("dino", x, y - TILE) ? 1.5 : 0;
        const score = t.elev[ty * MAP_W + tx] * 12 + face + open * 0.12 - Math.hypot(dx, dy) * 0.08;
        if (score > bs) {
          bs = score;
          best = { x, y };
        }
      }
    }
    if (best) list.push(best);
  }
  densOf.set(w, list);
  return list;
}

/** The cave this Yeti lives in (null = it has none: a stray, or one of ours). */
export function yetiDenOf(w: World, d: Pick<Dino, "homeX" | "homeY">) {
  for (const den of yetiDens(w)) if (Math.hypot(den.x - d.homeX, den.y - d.homeY) < AT_DEN) return den;
  return null;
}

/** A Yeti of the peaks without a cave (an older save: its den was a patch of snow) moves into the nearest empty one. */
function takeDen(w: World, d: Dino) {
  if (yetiDenOf(w, d)) return;
  const i = Math.floor(d.homeY / TILE) * MAP_W + Math.floor(d.homeX / TILE);
  if (w.terrain.region[i] !== REGION.peaks) return;
  let best: { x: number; y: number } | null = null;
  let bd = 900;
  for (const den of yetiDens(w)) {
    if (w.dinos.some((o) => o !== d && o.species === "yeti" && !o.owner && Math.hypot(o.homeX - den.x, o.homeY - den.y) < AT_DEN)) continue;
    const dist = Math.hypot(den.x - d.homeX, den.y - d.homeY);
    if (dist < bd) {
      bd = dist;
      best = den;
    }
  }
  if (!best) return;
  d.homeX = best.x;
  d.homeY = best.y;
}

/** Asleep in its cave for the night (the art shows only its eyes in the dark). */
export function inCave(w: World, d: Dino) {
  return d.species === "yeti" && !d.owner && d.state === "sleep" && !!yetiDenOf(w, d) && Math.hypot(d.x - d.homeX, d.y - d.homeY) < AT_DEN;
}

/** Cold ground: snow, ice, the bare peaks, the high rock (or anywhere deep snow has fallen). */
export function snowGround(w: World, x: number, y: number) {
  const t = w.terrain.tileAt(x, y);
  if (t === T.Snow || t === T.Ice || t === T.Mountain) return true;
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  const i = ty * MAP_W + tx;
  if (i < 0 || i >= w.terrain.tiles.length) return false;
  if (w.terrain.region[i] === REGION.peaks && (t === T.Rock || w.terrain.elev[i] > 0.5)) return true;
  return w.snow.at(x, y) > 0.5;
}

/** Blending in: a pale snow animal standing still (or stalking) on snow is hard to make out. */
export function snowCamo(w: World, d: Dino) {
  if (!isSnowBeast(d) || d.owner) return false;
  if (d.species !== "snowLeopard" && d.species !== "snowRex" && d.species !== "rimeclaw" && d.species !== "yeti") return false;
  const still = d.state === "idle" || d.state === "stalk" || d.state === "sleep" || Math.hypot(d.vx, d.vy) < 18;
  // (a clan war party moving in stealth stays hidden on the snow even on the march: yetiClan.ts)
  return (still || (d.species === "yeti" && stealthy(w, d))) && snowyAt(w, d.x, d.y);
}

/** The nearest mountain cave mouth (px), for sheltering at night / in a blizzard. */
function caveNear(x: number, y: number) {
  let best: { x: number; y: number } | null = null;
  let bd = Infinity;
  for (const c of EAST_CAVES) {
    if (c.kind !== "mountain") continue;
    const cx = (c.x + 0.5) * TILE;
    const cy = (c.y + 1.4) * TILE;
    const d = Math.hypot(cx - x, cy - y);
    if (d < bd) {
      bd = d;
      best = { x: cx, y: cy };
    }
  }
  return best && bd < 1400 ? best : null;
}

/** Unbroken, walkable snow in a straight run from a to b (a Yeti goes nowhere else). */
export function snowPath(w: World, a: { x: number; y: number }, b: { x: number; y: number }) {
  for (let i = 1; i <= 8; i++) {
    const f = i / 8;
    const x = a.x + (b.x - a.x) * f;
    const y = a.y + (b.y - a.y) * f;
    if (!snowGround(w, x, y) || !w.nav.passable("dino", x, y)) return false;
  }
  return true;
}

/** a Yeti that has just hung someone up leaves people alone until then (elapsed s) */
const contentUntil = new WeakMap<Dino, number>();
/** a charging Yeti: the nearest it has got to its prey, and when */
const closing = new WeakMap<Dino, { gap: number; t: number }>();
const PLEASED_FOR = 90;

function intruder(w: World, d: Dino, r: number, snowOnly = false, sparePeople = false, humanR = r): Prey | null {
  const ok = (x: number, y: number) => !snowOnly || snowPath(w, d, { x, y });
  // a Lava Monster: their enemy above all others (fire against ice). Seen from further off, gone for first, off the snow or not
  let foeLava: Dino | null = null;
  let ld = r * LAVA_HATE;
  for (const o of w.dinos) {
    if (!isLavaFolk(o) || o.under || o.state === "faint" || o.health <= 0) continue;
    const dd = Math.hypot(o.x - d.x, o.y - d.y);
    if (dd < ld) {
      ld = dd;
      foeLava = o;
    }
  }
  if (foeLava) return { kind: "dino", d: foeLava };
  let best: Prey | null = null;
  let bd = r;
  const hx = d.homeX;
  const hy = d.homeY;
  for (const h of w.humans) {
    if (Math.abs(h.x - d.x) > humanR + 40 || Math.hypot(h.x - d.x, h.y - d.y) > humanR) continue;
    if (sparePeople || h.under || h.aloft || h.captive || h.hung || h.yetiHeld || h.yetiThrall || h.state === "down" || h.state === "hide" || h.falling || !ok(h.x, h.y)) continue;
    const dd = Math.hypot(h.x - hx, h.y - hy);
    if (dd < bd) {
      bd = dd;
      best = { kind: "human", h };
    }
  }
  for (const b of w.rivals.brutes) {
    if (b.hp <= 0 || b.snatched || b.falling || b.z > 20 || b.captive || !ok(b.x, b.y)) continue;
    const dd = Math.hypot(b.x - hx, b.y - hy);
    if (dd < bd) {
      bd = dd;
      best = { kind: "brute", b };
    }
  }
  for (const o of w.dinos) {
    if (o === d || o.under || o.species === "yeti" || o.state === "faint" || !ok(o.x, o.y)) continue;
    const dd = Math.hypot(o.x - hx, o.y - hy);
    if (dd < bd) {
      bd = dd;
      best = { kind: "dino", d: o };
    }
  }
  return best;
}

function preyById(w: World, id: number): Prey | null {
  const h = w.humans.find((x) => x.id === id);
  if (h) return h.under || h.aloft || h.captive || h.hung || h.yetiHeld || h.state === "down" ? null : { kind: "human", h };
  const b = w.rivals.byId(id);
  if (b) return b.hp > 0 && !b.snatched ? { kind: "brute", b } : null;
  const o = w.dinoById(id);
  return o && o.state !== "faint" ? { kind: "dino", d: o } : null;
}

/**
 * Its brain's cold-weather part (thinkDino calls it first). True = decided (the Yeti always decides
 * for itself); false = carry on with the shared creature AI.
 */
export function snowThink(w: World, d: Dino): boolean {
  if (d.owner || d.rider || d.raider || d.clan || d.snowRider || d.sandRider) return false;
  if (d.state === "faint" || d.state === "knocked" || d.state === "carried") return false;
  // the legends fear nothing (not even the alarm their own roar raises)
  if (RARE.has(d.species)) d.fear = 0;
  if (d.species === "yeti") return yetiThink(w, d);
  const fromHome = Math.hypot(d.x - d.homeX, d.y - d.homeY);
  // strayed down out of the cold (chasing something, or pushed): head back up to the snow
  if (fromHome > STRAY && !snowGround(w, d.x, d.y) && d.state !== "chase" && d.state !== "flee" && d.state !== "eat") {
    setState(d, "wander", d.homeX + (w.rng() - 0.5) * 160, d.homeY + (w.rng() - 0.5) * 120);
    return true;
  }
  if (d.species === "snowRex") return rexThink(w, d);
  return false;
}

/** The Snow Rex: roars over its range, shelters in a cave by night, hunts hardest in a blizzard. */
function rexThink(w: World, d: Dino): boolean {
  const blizzard = w.weather.snow > 0.5 || w.weather.storm > 0.5;
  // night (and not a blizzard): back to the cave to sleep
  if (w.daylight < 0.22 && !blizzard && d.state !== "chase" && d.hunger < 0.75) {
    const cave = caveNear(d.homeX, d.homeY);
    const spot = cave ?? { x: d.homeX, y: d.homeY };
    if (Math.hypot(d.x - spot.x, d.y - spot.y) > 40) setState(d, "wander", spot.x, spot.y);
    else if (d.state !== "sleep") setState(d, "sleep", d.x, d.y);
    return true;
  }
  if (d.state === "sleep" && w.daylight >= 0.22) setState(d, "idle", d.x, d.y);
  // a blizzard sharpens its hunger: it goes looking even when it isn't starving
  if (blizzard && d.hunger < 0.5) d.hunger = Math.min(1, d.hunger + 0.04);
  // its presence: a great roar now and then when people are within earshot (everything round about hears it)
  if (d.state !== "chase" && d.state !== "roar" && w.rng() < 0.06 && w.humans.some((h) => !h.under && Math.abs(h.x - d.x) < 700 && Math.hypot(h.x - d.x, h.y - d.y) < 700)) {
    setState(d, "roar", d.x, d.y);
    emote(d, "❄️", 1.6);
    w.sfx("roar", d.x, d.y, 1.2, 0.4);
    w.alarm(d.x, d.y, 900, 0.7, "😨", false);
    d.fear = 0;
    if (!w.flags.has("snowRexSeen")) {
      w.flags.add("snowRexSeen");
      w.toast("🦖", "A Snow Rex! A white-furred giant of the peaks: on the snowfields it's almost invisible until it moves, and it hunts hardest in a blizzard. Its roar carries for miles.", d.x, d.y);
      w.discover("snowRex", d.x, d.y);
    }
    return true;
  }
  return false;
}

/* ------------------------------ the Yetis ------------------------------ */

/**
 * The Yetis: several of them, each with a den on the high snow (a cave mouth or a snowfield) and a
 * frosted dead "hanging tree" beside it. They never set foot off the snow. By day they lie in wait,
 * half-buried and all but invisible; anyone of ours who comes walking over their snow gets ambushed:
 * a roar, a charge, and (if it catches them) it grabs them, carries them off to its hanging tree and
 * hangs them up by the feet, for fun. They hang there (cold, miserable, shouting for help) until
 * someone walks out and cuts them down (rescueHungThink). Anything else that trespasses (Neanderthals,
 * the other peoples, dinosaurs) gets clubbed and pelted with ice.
 */
function yetiThink(w: World, d: Dino): boolean {
  yetiBands(w);
  takeDen(w, d);
  // bands of two or more raid the Snow People now and then (yetiRaid.ts)
  raidTick(w);
  // fighting a dragon: nothing else matters till one of them is down (yetiFeud.ts)
  if (yetiDueling(w, d)) return true;
  // crewing an icicle lance in an ice siege on the Lava Kingdom (iceSiege.ts)
  if (siegeThink(w, d)) return true;
  const home = { x: d.homeX, y: d.homeY };
  const fromHome = Math.hypot(d.x - home.x, d.y - home.y);
  // carrying someone off: to the hanging tree
  if (d.holding) {
    const h = w.humans.find((x) => x.id === d.holding);
    if (!h || h.yetiHeld !== d.id) {
      d.holding = undefined;
    } else {
      const tree = hangTree(w, d);
      setState(d, "wander", tree.x - 16, tree.y + 6);
      return true;
    }
  }
  if (d.state === "chase" && d.targetId) {
    const p = preyById(w, d.targetId);
    const pp = p ? posOf(p) : null;
    // it never follows anyone off the snow (or too far from its den)
    // …and gives up when it can't close in (a drift, a ledge in the way)
    const gap = pp ? Math.hypot(pp.x - d.x, pp.y - d.y) : 0;
    const best = closing.get(d);
    if (!best || gap < best.gap - 8) closing.set(d, { gap, t: w.elapsed });
    const stalled = !!best && w.elapsed - best.t > 5;
    // (on a raid it goes wherever the camp's people run, snow or not)
    // (at war with the clan it goes wherever the fight goes)
    const warring = atWar(w, d);
    const raiding = !!raidOf(w, d);
    // (a Lava Monster it follows off the snow, a good way from home: they're its sworn enemies)
    const lavaFoe = p?.kind === "dino" && isLavaFolk(p.d);
    if (p && pp && !stalled && (warring ? warChaseOk(w, d, pp.x, pp.y) : raiding ? raidChaseOk(w, d, pp.x, pp.y) : lavaFoe ? fromHome < YETI_LEASH * LAVA_HATE : snowPath(w, d, pp) && Math.hypot(pp.x - home.x, pp.y - home.y) < YETI_R * 2.2 && fromHome < YETI_LEASH)) return true;
    closing.delete(d);
    d.targetId = 0;
    setState(d, "wander", home.x, home.y);
    emote(d, "😤", 1.6);
    return true;
  }
  // the clan at war: muster, march in formation, lie in ambush, attack together (yetiClan.ts)
  if (clanWarThink(w, d)) return true;
  // out raiding with its band: the Snow People's camp comes first
  if (raidThink(w, d)) return true;
  // a clan Yeti posted in an ambush tree: off to climb up and hide (yetiAmbush.ts)
  if (yetiAmbushThink(w, d)) return true;
  // pleased with itself after hanging someone up: it leaves people be for a while (a rescue can get in)
  // (a hungry Yeti spares nobody: people are food)
  const pleased = (contentUntil.get(d) ?? -1) > w.elapsed && d.hunger < HUNGRY;
  const coldSeason = winter(w);
  if (d.yetiPack) {
    const ally = w.dinos.find((o) => o.id !== d.id && o.species === "yeti" && o.yetiPack === d.yetiPack && o.targetId);
    const shared = ally ? preyById(w, ally.targetId) : null;
    if (shared && shared.kind !== "human" || (shared && shared.kind === "human" && shared.h.state !== "down")) {
      const p = shared!;
      if (Math.hypot(posOf(p).x - d.x, posOf(p).y - d.y) < (coldSeason ? YETI_R * 2 : YETI_R)) {
        d.targetId = posOf(p).id;
        if (d.state !== "chase" && d.state !== "roar") setState(d, "roar", d.x, d.y);
        return true;
      }
    }
  }
  const foe = intruder(w, d, coldSeason ? YETI_R * 1.8 : YETI_R, true, pleased, coldSeason ? YETI_R * 1.8 : AMBUSH_R);
  if (!foe && coldSeason) {
    const lodgeFire = w.snowFolk.tribes.flatMap((t) => t.lodges.filter((l) => l.kind === "fire" && l.hp > 0).map((l) => ({ l, t })))
      .sort((a, b) => Math.hypot(a.l.x - d.x, a.l.y - d.y) - Math.hypot(b.l.x - d.x, b.l.y - d.y))[0];
    const campfire = w.campfires.filter((f) => f.lit).sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y))[0];
    const lodgeDist = lodgeFire ? Math.hypot(lodgeFire.l.x - d.x, lodgeFire.l.y - d.y) : Infinity;
    const campDist = campfire ? Math.hypot(campfire.x - d.x, campfire.y - d.y) : Infinity;
    if (Math.min(lodgeDist, campDist) < 620) {
      const target = lodgeDist <= campDist ? lodgeFire!.l : campfire!;
      if (Math.hypot(target.x - d.x, target.y - d.y) < 56) {
        if (lodgeDist <= campDist) lodgeFire!.l.hp = 0;
        else campfire!.lit = false;
        w.particles.burst(P.Steam, target.x, target.y, 10, 45, { vz: 28, size: 10, max: 1.2, color: "#dcecf4" });
        w.sfx("hiss", target.x, target.y, 0.8);
        emote(d, "❄️", 1.5);
      } else setState(d, "wander", target.x, target.y);
      return true;
    }
  }
  if (foe) {
    const fp = posOf(foe);
    d.targetId = fp.id;
    if (d.state !== "roar" && d.state !== "chase") {
      // the ambush: up out of the snow with a roar (the alarm sends everything round about running, itself included: raise it first)
      w.alarm(d.x, d.y, 600, 0.8, "😱", foe.kind === "human");
      d.fear = 0;
      setState(d, "roar", d.x, d.y);
      d.dir = fp.x > d.x ? 1 : -1;
      emote(d, "❗", 1.4);
      w.sfx("roar", d.x, d.y, 1.2, 0.35);
      w.particles.burst(P.Poof, d.x, d.y, 12, 70, { size: 14, max: 1, color: "rgba(240,248,255,0.85)" });
      if (foe.kind === "human" && !w.flags.has("yetiSeen")) {
        w.flags.add("yetiSeen");
        w.toast("❄️", "A YETI! It was lying in wait under the snow. Yetis never leave the snow, they ambush anyone who walks on it, and they like to hang people upside down from their trees for fun. Keep off their snowfields (or go in numbers).", d.x, d.y);
        w.discover("yeti", d.x, d.y);
      }
    }
    return true;
  }
  // hungry, and meat lying about (a kill, a carcass, fish): over to it and eat (the shared eating code does the eating)
  if (yetiMeal(w, d)) return true;
  // a Lava Monster's bridge, fire beacon or hearth in sight: over to it and club it to bits (lavaRoads.ts)
  if (yetiWreckThink(w, d, YETI_LEASH * LAVA_HATE)) return true;
  // a lookout: up its tower, keeping watch for the Lava Kingdom (yetiTowers.ts)
  if (lookoutThink(w, d)) return true;
  // the clan at home: building its castle by day, sleeping in it by night (yetiClan.ts)
  if (clanHomeThink(w, d)) return true;
  // night: back up to its cave to sleep (it howls from the mouth: beasts.ts). Winter nights it stays out, prowling.
  const den = yetiDenOf(w, d);
  if (den && w.daylight < 0.22 && !coldSeason) {
    if (Math.hypot(d.x - den.x, d.y - den.y) > 22) setState(d, "wander", den.x, den.y);
    else if (d.state !== "sleep") setState(d, "sleep", d.x, d.y);
    return true;
  }
  if (d.state === "sleep") setState(d, "idle", d.x, d.y);
  // lying in wait: half-buried in the snow near the den, still as a drift
  if (d.state === "stalk" && d.stateT < 30) return true;
  if (fromHome > 40 && w.rng() < 0.5) {
    for (let k = 0; k < 6; k++) {
      const a = w.rng() * Math.PI * 2;
      const r = 40 + w.rng() * YETI_R * 0.6;
      const x = home.x + Math.cos(a) * r;
      const y = home.y + Math.sin(a) * r * 0.7;
      if (snowGround(w, x, y) && w.nav.passable("dino", x, y)) {
        setState(d, "wander", x, y);
        return true;
      }
    }
  }
  if (d.state === "wander" && Math.hypot(d.tx - d.x, d.ty - d.y) > 12 && d.stateT < 20) return true;
  setState(d, "stalk", d.x, d.y);
  return true;
}

/** Per frame (actDino hands it over): roaring, charging, grabbing, carrying, hanging. True = it handled the frame. */
export function snowAct(w: World, d: Dino, dt: number): boolean {
  if (d.species !== "yeti" || d.owner) return false;
  // netted and bound by a capture party (zoo.ts): it does nothing
  if (d.netted) return true;
  const coldSeason = winter(w);
  d.hurlCd = Math.max(0, (d.hurlCd ?? 0) - dt);
  d.clawCd = Math.max(0, (d.clawCd ?? 0) - dt);
  d.strike = Math.max(0, (d.strike ?? 0) - dt * 1.4);
  // a step off the snow is a step it won't take: back onto it (except on a raid with its band)
  const raiding = !!raidOf(w, d) || atWar(w, d) || lavaFight(w, d);
  // food + water (they'd starve otherwise: nothing else feeds a Yeti)
  yetiFeed(w, d, dt);
  // (a clan Yeti crosses the bare rock between its caves + its castle: the clan's land is the whole high country)
  if (!raiding && !inClan(w, d) && !snowGround(w, d.x, d.y) && d.state !== "roar") {
    d.x -= d.vx * dt * 1.5;
    d.y -= d.vy * dt * 1.5;
    if (!d.holding) {
      d.targetId = 0;
      setState(d, "wander", d.homeX, d.homeY);
    }
  }
  // carrying someone: they come along in its arms; at the tree, up they go by the feet
  if (d.holding) {
    const h = w.humans.find((x) => x.id === d.holding);
    if (!h || h.yetiHeld !== d.id) d.holding = undefined;
    else {
      h.x = d.x + d.dir * 14;
      h.y = d.y - 1;
      h.z = 30;
      h.dir = d.dir;
      if (w.rng() < dt * 0.6) say(h, pick(w.rng, ["Put me down!", "HELP!", "Aaaah!", "Not the tree!"]));
      const tree = hangTree(w, d);
      if (Math.hypot(d.x - (tree.x - 16), d.y - (tree.y + 6)) < 26) {
        // (hungry: they don't get hung up, they get eaten)
        if (d.hunger >= HUNGRY) devour(w, d, h, `${h.name} was carried off and eaten by a hungry Yeti.`);
        else hangUp(w, d, h, tree);
      }
      return false;
    }
  }
  // (a dragon fight is run by yetiFeud.ts)
  if (d.state === "defend" && yetiDueling(w, d)) return true;
  if (d.state === "stalk") {
    d.vx *= 0.7;
    d.vy *= 0.7;
    return true;
  }
  if (d.state === "roar") {
    d.vx *= 0.8;
    d.vy *= 0.8;
    // (an ambush on one of ours is a short roar: it's already on them)
    const prey0 = d.targetId ? preyById(w, d.targetId) : null;
    if (d.stateT > (prey0?.kind === "human" ? 0.45 : 1.3)) {
      if (!prey0) setState(d, "idle", d.x, d.y);
      else setState(d, "chase", posOf(prey0).x, posOf(prey0).y);
    }
    return true;
  }
  if (d.state !== "chase") return false;
  const p = d.targetId ? preyById(w, d.targetId) : null;
  if (!p) {
    d.targetId = 0;
    setState(d, "idle", d.x, d.y);
    return true;
  }
  const pp = posOf(p);
  d.tx = pp.x;
  d.ty = pp.y;
  const dist = Math.hypot(pp.x - d.x, pp.y - d.y);
  // the lunge: bounding across the snow after one of ours, far quicker than they can run (never off the snow)
  if (p.kind === "human" && dist < 260) {
    const k = Math.min(1, (LUNGE * dt) / Math.max(1, dist));
    const nx = d.x + (pp.x - d.x) * k;
    const ny = d.y + (pp.y - d.y) * k;
    if ((raiding || snowGround(w, nx, ny)) && w.nav.passable("dino", nx, ny)) {
      d.x = nx;
      d.y = ny;
      d.dir = pp.x > d.x ? 1 : -1;
      d.anim += dt * 6;
      if (w.rng() < dt * 6) w.particles.spawn(P.Poof, d.x, d.y, { size: 7, max: 0.5, color: "rgba(240,248,255,0.8)" });
    }
  }
  // one of ours, caught: grabbed and carried off (never a child: it just roars at them)
  if (p.kind === "human" && dist < sizeOf(d) * 0.45 && !p.h.child && !coldSeason) {
    grab(w, d, p.h);
    return false;
  }
  // Yetis throw at everyone (people, animals, the other peoples): snowballs + ice, rocks, and whole
  // uprooted trees; in winter (and on a raid) faster and further
  const fierce = coldSeason || raiding;
  // a clan archer shoots instead (ice still for a Lava Monster: arrows just burn up in one) (yetiArms.ts)
  // (once they've learnt ice arrows they shoot those at them too: armsRace.ts)
  const lavaFoe = p.kind === "dino" && p.d.species === "lavaFolk" && !iceArrows(w);
  if (!d.hurlCd && !lavaFoe && dist > 50 && dist < BOW.r && clanArcher(w, d)) {
    d.hurlCd = BOW.cd;
    loose(w, d, { kind: p.kind, id: pp.id });
    return false;
  }
  if (!d.hurlCd && dist > HURL.min * 0.55 && dist < HURL.max) {
    d.hurlCd = fierce ? 2.2 : HURL.cd;
    d.strike = 1;
    d.dir = pp.x > d.x ? 1 : -1;
    // (one of ours it's about to lunge for and carry off only gets snow + ice: it wants them whole)
    // (a Lava Monster always gets ice: it cools them solid)
    const roll = p.kind === "human" && !fierce && dist < 260 ? 1 : p.kind === "dino" && p.d.species === "lavaFolk" ? 1 : w.rng();
    if (roll < 0.3) hurlTree(w, d, p);
    else if (roll < 0.6) hurlRock(w, d, p);
    else hurlIce(w, d, p);
    return false;
  }
  // (a clan spearman reaches further with its great spear, and strikes harder)
  const spear = inClan(w, d) && !clanArcher(w, d);
  if (dist < sizeOf(d) * (spear ? 0.75 : 0.5)) {
    d.dir = pp.x > d.x ? 1 : -1;
    d.vx *= 0.6;
    d.vy *= 0.6;
    if (!d.clawCd) {
      d.clawCd = 1.3;
      d.strike = 0.7;
      if (spear) w.sfx("thunk", pp.x, pp.y, 0.8, 0.7);
      if (p.kind === "human") {
        const knockedOut = hurtHuman(w, p.h, 0.48, d.x, d.y, "club");
        if (knockedOut) devour(w, d, p.h, `${p.h.name} was killed and eaten by a Yeti in the snow.`);
      } else {
        smash(w, d, p);
        if (spear) smash(w, d, p);
      }
    }
  }
  if (d.stateT > 28) {
    d.targetId = 0;
    setState(d, "wander", d.homeX, d.homeY);
  }
  return false;
}

/** Grabbed: whatever they were doing is over, the Yeti has them. */
function grab(w: World, d: Dino, h: Human) {
  const task = w.tasks.get(h.taskId);
  if (task) task.people = task.people.filter((id) => id !== h.id);
  h.taskId = 0;
  h.order = null;
  h.task = null;
  h.site = "";
  if (h.riding) h.riding = 0;
  h.yetiHeld = d.id;
  d.holding = h.id;
  d.targetId = 0;
  d.strike = 1;
  w.sfx("roar", d.x, d.y, 1, 0.5);
  say(h, pick(w.rng, ["Aaah! Let go!", "HELP!", "Put me down, you big snowball!"]), 2);
  const tree = hangTree(w, d);
  setState(d, "wander", tree.x - 16, tree.y + 6);
}

/** Up they go, by the feet, from the hanging tree's branch. */
function hangUp(w: World, d: Dino, h: Human, tree: { x: number; y: number }) {
  h.yetiHeld = undefined;
  d.holding = undefined;
  h.hung = { by: d.id, x: tree.x + 20, y: tree.y + 2, t: w.elapsed };
  h.x = h.hung.x;
  h.y = h.hung.y;
  h.vx = h.vy = 0;
  emote(d, "😄", 2);
  contentUntil.set(d, w.elapsed + PLEASED_FOR);
  w.sfx("thud", tree.x, tree.y, 0.6, 0.8);
  w.particles.burst(P.Poof, tree.x, tree.y - 40, 10, 50, { size: 9, max: 0.8, color: "rgba(240,248,255,0.85)" });
  setState(d, "wander", d.homeX, d.homeY);
  w.toast("❄️", `A Yeti has hung ${h.name} upside down from its tree by the feet! They're freezing up there. Send someone to cut them down (watch out, the Yeti's den is right there).`, h.x, h.y);
  w.alarm(h.x, h.y, 900, 0.5, "😱", false);
}

/**
 * A Yeti's hanging tree: a frosted dead tree on the snow beside its den (the same spot every time for
 * that den, so there's always one there to see). Never off the snow.
 */
export function hangTree(w: World, d: Pick<Dino, "id" | "homeX" | "homeY">): { x: number; y: number } {
  let trees = treesOf.get(w);
  if (!trees) treesOf.set(w, (trees = new Map()));
  const hit = trees.get(d.id);
  if (hit && hit.hx === d.homeX && hit.hy === d.homeY) return hit;
  let spot = { x: d.homeX + 70, y: d.homeY - 10 };
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2 + 0.4;
    const r = 70 + (k % 3) * 24;
    const x = d.homeX + Math.cos(a) * r;
    const y = d.homeY + Math.sin(a) * r * 0.6;
    if (snowGround(w, x, y) && w.nav.passable("dino", x - 16, y + 6)) {
      spot = { x, y };
      break;
    }
  }
  const out = { ...spot, hx: d.homeX, hy: d.homeY };
  trees.set(d.id, out);
  return out;
}
const treesOf = new WeakMap<World, Map<number, { x: number; y: number; hx: number; hy: number }>>();

/** The hanging trees of the Yetis in the world (for the art). */
export function hangTrees(w: World) {
  return w.dinos.filter((d) => d.species === "yeti" && !d.owner).map((d) => ({ id: d.id, ...hangTree(w, d) }));
}

/** Cut them down: they drop into the snow, cold but alive. */
export function cutDown(w: World, h: Human, by?: Human) {
  if (!h.hung) return;
  h.hung = undefined;
  h.z = 0;
  h.y += 8;
  h.warmth = Math.min(h.warmth, 0.4);
  h.think = 0;
  w.particles.burst(P.Poof, h.x, h.y, 8, 40, { size: 8, max: 0.7, color: "rgba(240,248,255,0.85)" });
  say(h, pick(w.rng, ["Thank you!", "Finally! My head!", "Never again…"]), 2);
  if (by) w.toast("🙌", `${by.name} cut ${h.name} down from the Yeti's tree.`, h.x, h.y);
}

/** Every frame while hung (from updateHuman): dangling, cold, shouting. */
export function hungTick(w: World, h: Human, dt: number) {
  const g = h.hung!;
  h.x = g.x;
  h.y = g.y;
  h.vx = h.vy = 0;
  h.anim += dt * 2;
  h.warmth = Math.max(0.08, h.warmth - dt * 0.004);
  if (h.bubble) {
    h.bubble.t -= dt;
    if (h.bubble.t <= 0) h.bubble = null;
  }
  if (w.rng() < dt * 0.08) say(h, pick(w.rng, ["Help! Get me down!", "The blood's going to my head!", "Somebody!", "It's so cold…"]), 2.2);
}

/** How long a rescuer must work at the knots (s). */
const CUT_FOR = 2.4;
const cutting = new WeakMap<Human, { id: number; since: number }>();

/**
 * Someone free goes to cut a hung person down (from think: the two nearest free grown-ups to each one).
 * True = they're on it.
 */
export function rescueHungThink(w: World, h: Human, brave = false): boolean {
  if (h.child || h.stranger || h.captive || h.under || h.aloft || h.hung || h.yetiHeld || h.taskId || h.order || h.state === "down" || h.hp < 0.35) return false;
  const hungList = w.humans.filter((o) => o.hung);
  if (!hungList.length) return false;
  for (const v of hungList) {
    // first thing (before any fear of the Yeti) only while it's pleased with itself, or gone: a window to get them down
    if (brave) {
      const y = w.dinos.find((d) => d.id === v.hung!.by);
      if (y && (contentUntil.get(y) ?? -1) <= w.elapsed && Math.hypot(y.x - v.x, y.y - v.y) < 500) continue;
    }
    const free = w.humans.filter((o) => !o.child && !o.stranger && !o.captive && !o.under && !o.aloft && !o.hung && !o.yetiHeld && !o.taskId && !o.order && o.state !== "down" && o.hp >= 0.35)
      .sort((a, b) => Math.hypot(a.x - v.x, a.y - v.y) - Math.hypot(b.x - v.x, b.y - v.y)).slice(0, 2);
    if (!free.includes(h)) continue;
    // somewhere to stand beside them (walkable), and cut the rope from arm's reach
    const stand = [[-12, 10], [12, 10], [0, 16], [-22, 4], [22, 4], [0, 28]].map(([dx, dy]) => ({ x: v.x + dx, y: v.y + dy })).find((p) => w.nav.passable("human", p.x, p.y)) ?? { x: v.x, y: v.y + 10 };
    const d = Math.min(Math.hypot(h.x - stand.x, h.y - stand.y), Math.hypot(h.x - v.x, h.y - v.y) - 26);
    if (d > 16) {
      cutting.delete(h);
      go(h, "walk", stand.x, stand.y);
      if (w.rng() < 0.05) say(h, pick(w.rng, ["Hang on, I'm coming!", "I'll get you down!"]));
      return true;
    }
    const c = cutting.get(h);
    if (!c || c.id !== v.id) cutting.set(h, { id: v.id, since: w.elapsed });
    else if (w.elapsed - c.since >= CUT_FOR) {
      cutting.delete(h);
      cutDown(w, v, h);
      return false;
    }
    go(h, "idle", h.x, h.y);
    h.dir = v.x > h.x ? 1 : -1;
    return true;
  }
  return false;
}

function smash(w: World, d: Dino, p: Prey) {
  const pp = posOf(p);
  w.sfx("thud", pp.x, pp.y, 1, 0.5);
  w.particles.burst(P.Spark, pp.x, pp.y, 6, 60, { z: 16, size: 3, max: 0.5, color: "#e8f8ff" });
  if (p.kind === "human") {
    hurtHuman(w, p.h, 0.34, d.x, d.y, "club");
    p.h.fear = 1;
  } else if (p.kind === "dino") {
    hitDino(w, p.d, 42, d.x, d.y);
    // (a kill is a meal; a Lava Monster isn't food)
    if ((p.d.health <= 0 || !w.dinos.includes(p.d)) && !isLavaFolk(p.d)) {
      d.hunger = Math.max(0, d.hunger - 0.7);
      emote(d, "🍖", 1.6);
    }
  } else w.rivals.hit(w, p.b, 0.32, d.x, d.y, true);
}

/** Chasing a Lava Monster. */
function lavaFight(w: World, d: Dino) {
  if (!d.targetId || (d.state !== "chase" && d.state !== "roar")) return false;
  const o = w.dinoById(d.targetId);
  return !!o && isLavaFolk(o);
}

/**
 * How a Yeti lives: it eats snow for water wherever it stands on it, and when it's hungry it digs up
 * the frozen cache at its den (or the clan's stores at the castle): what it's hunted and buried under the
 * snow. Only while it's at rest (lying in wait, idling, asleep, at work round the castle), never mid-fight.
 */
function yetiFeed(w: World, d: Dino, dt: number) {
  if (snowGround(w, d.x, d.y)) d.thirst = Math.max(0, d.thirst - dt * 0.02);
  else if (w.weather.rain > 0.2) d.thirst = Math.max(0, d.thirst - dt * 0.01);
  // a meal once it's properly hungry, eaten right down (not a nibble each time it tips over)
  if (!feeding.has(d) && d.hunger < HUNGRY) return;
  // (on its way to fresh meat: it'll eat that)
  if (toMeat.has(d) && d.state === "wander") return;
  if (d.state === "chase" || d.state === "roar" || d.state === "flee" || d.holding) return;
  const site = castleSite(w);
  const atHome = Math.hypot(d.x - d.homeX, d.y - d.homeY) < 280 || (!!site && inClan(w, d) && Math.hypot(d.x - site.x, d.y - site.y) < 360);
  if (!atHome) return;
  feeding.add(d);
  d.hunger = Math.max(0, d.hunger - dt * 0.05);
  if (d.hunger < 0.08) {
    feeding.delete(d);
    if (w.inView(d.x, d.y, 100)) emote(d, "😋", 1.4);
  }
}
const feeding = new WeakSet<Dino>();
const toMeat = new WeakSet<Dino>();
/** Hungry from here: it goes looking for meat, eats people, and has a meal at its den. */
const HUNGRY = 0.55;

/** One of ours (or anyone) killed by a Yeti: it eats them. */
function devour(w: World, d: Dino, h: Human, msg: string) {
  if (!w.humans.includes(h)) return;
  const x = h.x, y = h.y;
  dies(w, h, msg);
  d.hunger = 0;
  feeding.delete(d);
  emote(d, "😋", 2);
  w.sfx("chomp", x, y, 0.8);
  w.particles.burst(P.Crumb, x, y, 8, 40, { z: 6, vz: 30, g: 150, size: 2, max: 0.6, color: "#a5463a" });
}

/** Hungry with meat lying about (a kill, a carcass, fish): over to it, then eat (the shared "eat" state does the rest). */
function yetiMeal(w: World, d: Dino): boolean {
  const cur = d.state === "eat" ? w.itemById(d.targetId) : null;
  if (d.state === "eat" && (cur || d.stateT < 7)) return true;
  if (d.hunger < HUNGRY) return false;
  const clan = inClan(w, d);
  let best: { id: number; x: number; y: number } | null = null;
  let bd = 520;
  for (const it of w.items) {
    if (it.z > 2) continue;
    if (it.kind === "carcass" ? !it.carcass || it.carcass.meat <= 0 : it.kind !== "meat" && it.kind !== "fish") continue;
    const dd = Math.hypot(it.x - d.x, it.y - d.y);
    if (dd >= bd || (!clan && !snowGround(w, it.x, it.y))) continue;
    bd = dd;
    best = it;
  }
  toMeat.delete(d);
  if (!best) return false;
  if (bd < 20) {
    d.targetId = best.id;
    setState(d, "eat", best.x, best.y);
  } else {
    toMeat.add(d);
    if (d.state !== "wander" || Math.hypot(d.tx - best.x, d.ty - best.y) > 8) setState(d, "wander", best.x, best.y);
  }
  return true;
}

/** The ice block lands a moment later: a hit (and a chill) where it comes down. */
function hurlIce(w: World, d: Dino, p: Prey) {
  const pp = posOf(p);
  const tx = pp.x + (w.rng() - 0.5) * 24;
  const ty = pp.y + (w.rng() - 0.5) * 16;
  w.sfx("whoosh", d.x, d.y, 0.9, 0.55);
  // (a frost patch marks where it shattered; the hit is resolved at once against whoever's there)
  w.particles.burst(P.Spark, tx, ty, 12, 90, { z: 20, vz: 60, g: 200, size: 4, max: 0.8, color: "#d9f4ff" });
  w.particles.burst(P.Poof, tx, ty, 6, 40, { size: 12, max: 0.8, color: "rgba(230,245,255,0.7)" });
  w.hazards.add(w, "frost", tx, ty, 40, false);
  if (Math.hypot(pp.x - tx, pp.y - ty) > 26) return;
  if (p.kind === "human") {
    const knockedOut = hurtHuman(w, p.h, 0.24, d.x, d.y, "rock");
    p.h.slowT = Math.max(p.h.slowT ?? 0, 2.5);
    if (knockedOut) devour(w, d, p.h, `${p.h.name} was killed by a Yeti's ice boulder, and the Yeti ate them.`);
  } else if (p.kind === "dino") {
    // a block of ice on a Lava Monster: a great hiss of steam, and it cools right down (lavaFolk.ts)
    // (stronger with their ice lore, weaker against the Lava Monsters' fire-hardening: armsRace.ts)
    if (p.d.species === "lavaFolk") {
      // (a lava-stone shield takes it: lavaShield.ts)
      if (!shieldBlock(w, p.d, "ice", d.x, d.y)) coolLava(w, p.d, 0.35 * iceVsLava(w), d);
    }
    else hitDino(w, p.d, 30, d.x, d.y);
  }
  else w.rivals.hit(w, p.b, 0.22, d.x, d.y, true);
}

/** A boulder prised off the mountain: a hard, narrow hit. */
function hurlRock(w: World, d: Dino, p: Prey) {
  const pp = posOf(p);
  const tx = pp.x + (w.rng() - 0.5) * 20;
  const ty = pp.y + (w.rng() - 0.5) * 14;
  w.sfx("whoosh", d.x, d.y, 1, 0.45);
  w.particles.spawn(P.Rock, tx, ty, { z: 70, vz: -30, vx: (tx - d.x) * 0.2, vy: (ty - d.y) * 0.2, g: -80, size: 16, max: 0.6, color: "#8f8a82" });
  w.particles.burst(P.Rock, tx, ty, 10, 80, { z: 12, vz: 60, g: 200, size: 5, max: 0.8, color: "#7d776f" });
  w.particles.burst(P.Dust, tx, ty, 5, 40, { size: 10, max: 0.7, color: "rgba(200,190,175,0.6)" });
  w.sfx("thud", tx, ty, 0.8, 0.7);
  if (Math.hypot(pp.x - tx, pp.y - ty) > 30) return;
  if (p.kind === "human") {
    const knockedOut = hurtHuman(w, p.h, 0.4, d.x, d.y, "rock");
    if (knockedOut) devour(w, d, p.h, `${p.h.name} was killed by a boulder a Yeti threw, and the Yeti ate them.`);
  } else if (p.kind === "dino") hitDino(w, p.d, 42, d.x, d.y);
  else w.rivals.hit(w, p.b, 0.34, d.x, d.y, true);
}

/** An uprooted snow tree: a heavy, broad hit with a falling trunk effect. */
function hurlTree(w: World, d: Dino, p: Prey) {
  const pp = posOf(p);
  const tx = pp.x + (w.rng() - 0.5) * 18;
  const ty = pp.y + (w.rng() - 0.5) * 12;
  w.sfx("whoosh", d.x, d.y, 1.1, 0.38);
  w.particles.spawn(P.Rock, tx, ty, { z: 90, vz: -40, vx: (tx - d.x) * 0.22, vy: (ty - d.y) * 0.22, g: -90, size: 30, max: 0.7, color: "#dbe8ee" });
  w.particles.burst(P.Rock, tx, ty, 14, 95, { z: 18, vz: 70, g: 180, size: 8, max: 0.9, color: "#f2f8fc" });
  w.particles.burst(P.Leaf, tx, ty, 10, 75, { z: 30, vz: 50, g: 130, size: 7, max: 1, color: "#e8f1f2" });
  w.hazards.add(w, "frost", tx, ty, 68, false);
  if (Math.hypot(pp.x - tx, pp.y - ty) > 42) return;
  if (p.kind === "human") {
    const knockedOut = hurtHuman(w, p.h, 0.7, d.x, d.y, "rock");
    p.h.slowT = Math.max(p.h.slowT ?? 0, 4);
    if (knockedOut) devour(w, d, p.h, `${p.h.name} was killed by a Yeti's thrown snow tree, and the Yeti ate them.`);
  } else if (p.kind === "dino") hitDino(w, p.d, 55, d.x, d.y);
  else w.rivals.hit(w, p.b, 0.42, d.x, d.y, true);
}

/* ------------------------------ their numbers ------------------------------ */

/** Can this snow species lay an egg now? (The legends never do; the rest up to their number.) */
export function snowMayLay(w: World, s: SpeciesId) {
  if (RARE.has(s)) return false;
  let n = 0;
  for (const d of w.dinos) if (d.species === s && !d.under) n++;
  for (const e of w.eggs) if (e.species === s) n++;
  return n < (SNOW_KEEP[s] ?? 3);
}

/**
 * Keeps the peaks stocked: the first time round (a little after the start, in a real game) every
 * species arrives at its home; after that, one that's dropped below its number gets a newcomer every
 * so often, walking in from the high ground out of sight. Its own dice + a slow tick.
 */
export class SnowLife {
  /** off in bare test worlds (and wherever wildlife is off); on in every real game */
  enabled = true;
  seeded = false;
  private rng: Rng;
  private tickT = 0;
  private backT: Partial<Record<SpeciesId, number>> = {};

  constructor(seed = 1) {
    this.rng = makeRng(seed * 131 + 71);
  }

  update(w: World, dt: number) {
    if (!this.enabled || !w.wildlife.enabled || w.extinction.wasteland) return;
    this.tickT -= dt;
    if (this.tickT > 0) return;
    this.tickT = 5;
    if (!this.seeded) {
      if (w.elapsed < 200) return;
      this.seeded = true;
      for (const s of SNOW_LIST) {
        const n = s === "frosthorn" ? 5 : s === "rimeclaw" ? 4 : s === "glacierback" ? 2 : s === "snowLeopard" ? 2 : 1;
        // (the Yetis come one to a den)
        if (s === "yeti") {
          const expanded = w.flags.has("easternRealms:1");
          const have = expanded ? w.dinos.filter((d) => d.species === "yeti" && !d.owner && !d.under && !d.caged).length : 0;
          for (let i = have; i < (expanded ? 8 : SNOW_KEEP.yeti ?? 1); i++) this.arrive(w, s, 1);
        }
        else this.arrive(w, s, n);
      }
      return;
    }
    for (const s of SNOW_LIST) {
      let n = 0;
      for (const d of w.dinos) if (d.species === s && !d.under && !d.caged) n++;
      for (const e of w.eggs) if (e.species === s) n++;
      // (more Yetis come down in deep winter, and to a Yeti clan's castle: yetiClan.ts)
      const keep = s === "yeti" ? yetiKeep(w, w.flags.has("easternRealms:1") ? 8 : SNOW_KEEP.yeti ?? 3, winter(w)) : SNOW_KEEP[s] ?? 2;
      if (n >= (ONLY_ONE.has(s) ? 1 : s === "yeti" ? keep : Math.min(keep, 2))) continue;
      // (a Yeti comes down every few minutes, sooner when there are hardly any: they never die out)
      const gap = s === "yeti" ? (n < 2 ? YETI_BACK.few : YETI_BACK.more) : RARE.has(s) ? 900 : 300;
      const t = (this.backT[s] = (this.backT[s] ?? gap * (0.7 + this.rng() * 0.6)) - 5);
      if (t > 0) continue;
      this.backT[s] = undefined;
      this.arrive(w, s, RARE.has(s) ? 1 : 2);
    }
  }

  /** `n` of a species turn up at one of their homes (out of view). Returns them. */
  arrive(w: World, s: SpeciesId, n: number): Dino[] {
    const def = sp(s);
    const homes = SNOW_HOMES[s] ?? [[240, 30]];
    const out: Dino[] = [];
    // a Yeti takes a den no other Yeti has; everyone else any of their homes
    const taken = (x: number, y: number) => s === "yeti" && w.dinos.some((o) => o.species === "yeti" && !o.owner && Math.hypot(o.homeX - x, o.homeY - y) < 300);
    // (a Yeti moves into one of the ice caves high on the mountain)
    const spots = s === "yeti" ? yetiDens(w) : homes.map(([x, y]) => ({ x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 }));
    const open = spots.filter((p) => !taken(p.x, p.y));
    // (every cave taken: a newcomer joins the clan at its castle)
    const castle = s === "yeti" && !open.length ? castleSite(w) : null;
    if (castle) open.push({ x: castle.x, y: castle.y + 60 });
    if (!open.length) return [];
    const base = open[Math.floor(this.rng() * open.length)];
    const herd = def.herd > 0.3 && n > 1 ? w.nextId() : 0;
    for (let i = 0; i < n; i++) {
      // (a Yeti turns up at the mouth of its cave)
      let spot: { x: number; y: number } | null = s === "yeti" && w.nav.passable("dino", base.x, base.y) ? { x: base.x, y: base.y } : null;
      // (a Yeti only ever stands on snow: its den is on the snowfield itself)
      const tries = s === "yeti" ? 40 : 6;
      for (let k = 0; k < tries && !spot; k++) {
        const p = findSpawnSpot(w, def, base.x + (this.rng() - 0.5) * 80, base.y + (this.rng() - 0.5) * 60, 160 + (s === "yeti" ? k * 12 : 0));
        if (p && w.nav.passable("dino", p.x, p.y) && (s !== "yeti" || snowGround(w, p.x, p.y)) && (k > 3 || !w.inView(p.x, p.y, 80))) spot = p;
      }
      if (!spot) continue;
      const home = base;
      const d = addDino(w, s, spot.x, spot.y, { growth: 1, herd, homeX: home.x, homeY: home.y, hunger: 0.25, thirst: 0.2 });
      if (s === "yeti" && w.flags.has("easternRealms:1") && home.y > 60 * TILE) d.yetiWarden = true;
      if (RARE.has(s)) d.layT = 1e9;
      out.push(d);
    }
    return out;
  }

  serialize() {
    return { seeded: this.seeded };
  }

  load(d: { seeded?: boolean } | undefined) {
    this.enabled = true;
    // saves from before the snow came: they arrive a little into the game, as in a new one
    this.seeded = !!d?.seeded;
  }
}

