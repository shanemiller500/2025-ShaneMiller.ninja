/* ------------------------------------------------------------------ */
/*  The Lava Kingdom: once a volcano has more than 6 Lava Monsters     */
/*  they stop being a mob and become a kingdom, with a king.           */
/*                                                                     */
/*   • The oldest of them (the first out of the lava) is crowned king  */
/*     and wears a crown of fire. He's bigger, and the cold takes      */
/*     half as long to set him solid.                                  */
/*   • He rules from a lava-stone throne beside their hot tub,         */
/*     flanked by burning obsidian spires: he sits on it, gives the    */
/*     orders, shoots lava arrows and wields a flame sword (lavaKing.ts). */
/*   • Strike the king and every subject in reach comes for you.       */
/*   • A kingdom's volcano keeps more of them (KINGDOM_KEEP).          */
/*   • Kill the king and the next oldest takes the fire crown. Get     */
/*     them down below 4 and the kingdom falls (back to a mob).        */
/*                                                                     */
/*   • A kingdom builds a LAVA CASTLE right round its volcano: a ring  */
/*     of 8 lava-stone towers joined by walls (a gate on the south     */
/*     side), raised piece by piece by the subjects. Every finished    */
/*     tower has a LAVA THROWER on top that lobs lava balls at people, */
/*     the other peoples, predators and low dragons. If the kingdom    */
/*     falls the castle stands on, but cold: the throwers go out.      */
/*     (Its walls are for show: they don't block anyone.)              */
/*                                                                     */
/*  The crown is worked out again every second from who's there, so    */
/*  only "this volcano is a kingdom" and how far its castle is built   */
/*  are saved (world flags). Only the throwers' aim uses dice (the     */
/*  Lava Monsters' own): the rest of the world plays out the same.     */
/* ------------------------------------------------------------------ */
import { landsTick } from "./lavaLands";
import { inKingdomLand, kingdomMoved, kingdomSeat } from "./kingdomSeat";
import { emote, setState } from "./dinos";
import { inTub, isLavaFolk, lavaLob, lavaTub, lavaWalkable, onCone } from "./lavaFolk";
import { P } from "./particles";
import type { Dino } from "./types";
import { realmTick } from "./lavaRealm";
import { lavaRoadsTick } from "./lavaRoads";
import { armsRaceTick, throwerReach, throwerReload } from "./armsRace";
import { eyeTick } from "./lavaEye";
import type { World } from "./world";
import { SHOOT_R } from "./ranges";
import { fortressThrone, lavaHomeTick, lavaTucked } from "./lavaHome";

/** More than 6 on one volcano: a kingdom. */
export const KINGDOM_MIN = 7;
/** Below this many it falls apart again. */
export const KINGDOM_FALL = 4;
/** How many a kingdom's volcano keeps (more in an eruption). */
export const KINGDOM_KEEP = 9;
/** The king stands this much bigger than his subjects. */
export const KING_SIZE = 1.35;
/** …and the cold cools him this much as fast. */
export const KING_COLD = 0.5;
/** Strike the king and his subjects this close come running (px). */
export const RALLY_R = 720;

export interface Realm {
  /** which volcano */
  vi: number;
  /** the king's id */
  king: number;
  /** his throne (px; he stands just in front of it) */
  throne: { x: number; y: number };
  /** how many Lava Monsters it has */
  folk: number;
}

const realms = new WeakMap<World, Realm[]>();
const flagOf = (vi: number) => `lavaKingdom:${vi}`;
/** The volcano a Lava Monster calls home is in a kingdom (saved). */
export const kingdomAt = (w: World, vi: number) => w.flags.has(flagOf(vi));

/** The Lava Kingdoms there are right now (for the art + the card). */
export function lavaKingdoms(w: World): readonly Realm[] {
  return realms.get(w) ?? [];
}

/** The kingdom this Lava Monster belongs to (or null). */
export function realmOf(w: World, d: Dino): Realm | null {
  for (const r of lavaKingdoms(w)) if (inKingdomLand(w, r.vi, d.homeX, d.homeY)) return r;
  return null;
}

/** A volcano's Lava Monsters (counted the way lavaTick counts them: by where they call home). */
function folkOf(w: World, vi: number) {
  // (asleep in the fortress or lying in wait in a spout still counts: lavaHome.ts)
  // (by the volcano, or out at the kingdom's seat: kingdomSeat.ts)
  return w.dinos.filter((d) => isLavaFolk(d) && (!d.under || lavaTucked(w, d)) && d.health > 0 && inKingdomLand(w, vi, d.homeX, d.homeY));
}

/** Where the throne goes: just behind their hot tub (the live volcano's), else a little below the crater. */
function throneSite(w: World, vi: number, v: { x: number; y: number }) {
  // (a kingdom out at its own seat: in front of where its castle goes, not by the volcano's tub)
  const moved = kingdomMoved(w, vi);
  const seat = kingdomSeat(w, vi);
  const tub = !moved && w.volcanoes[vi] === w.fireMountain ? lavaTub(w) : null;
  const want = tub ? { x: tub.x + tub.rx + 46, y: tub.y - tub.ry * 0.4 } : { x: seat.x + 60, y: seat.y + 230 };
  for (let r = 0; r <= 240; r += 24) {
    for (let k = 0; k < (r ? 12 : 1); k++) {
      const a = (k / 12) * Math.PI * 2;
      const x = want.x + Math.cos(a) * r;
      const y = want.y + Math.sin(a) * r * 0.7;
      // (somewhere he can stand: dry, and not inside the tub itself)
      if (lavaWalkable(w, x, y + 14) && !(tub && Math.hypot((x - tub.x) / tub.rx, (y - tub.y) / tub.ry) < 1.25)) return { x, y };
    }
  }
  return want;
}

/** Once a second (from lavaTick): kingdoms form, crown their kings, and fall. */
export function lavaKingdomTick(w: World) {
  const old = realms.get(w) ?? [];
  const now: Realm[] = [];
  w.volcanoes.forEach((v, vi) => {
    // (no kingdom on a dead volcano: extinctVolcano.ts)
    if (v.extinct) return;
    const folk = folkOf(w, vi);
    const prev = old.find((r) => r.vi === vi);
    let was = kingdomAt(w, vi);
    if (!was && folk.length >= KINGDOM_MIN) {
      w.flags.add(flagOf(vi));
      was = true;
      // the whole mob cheers its new king
      for (const d of folk) {
        d.lavaJoy = 3;
        emote(d, "👑", 2);
      }
      w.toast("👑", `A LAVA KINGDOM! With ${folk.length} Lava Monsters on one volcano they've crowned a king: the oldest of them, wearing a crown of fire. He holds court on a lava-stone throne and is bigger and harder to cool than the rest; strike him and every subject in reach comes for you. Cool them down below ${KINGDOM_FALL} and the kingdom falls.`, v.x, v.y + 200);
    } else if (was && folk.length < KINGDOM_FALL) {
      w.flags.delete(flagOf(vi));
      was = false;
      w.toast("🗿", "The Lava Kingdom has fallen! Too few of them are left to keep a king: the fire crown is out, and what's left is just a mob again.", v.x, v.y + 200);
    }
    if (!was) {
      for (const d of folk) d.lavaKing = undefined;
      return;
    }
    // the king: whoever wears the crown already, else the oldest (the first out of the lava)
    let king = folk.find((d) => d.lavaKing) ?? null;
    if (!king) {
      king = folk.reduce((a, b) => (a.id < b.id ? a : b));
      // the old king is gone (turned to stone): the next one takes the crown
      if (prev && prev.king !== king.id && !w.dinoById(prev.king)) {
        emote(king, "👑", 2.5);
        w.particles.burst(P.Ember, king.x, king.y, 18, 90, { z: 40, vz: 110, g: 140, size: 3, max: 1.2, color: "#ffc23a" });
        w.toast("👑", "The Lava King has turned to stone, but the kingdom lives on: the next oldest takes the crown of fire.", king.x, king.y);
      }
    }
    for (const d of folk) d.lavaKing = d === king ? true : undefined;
    // (a kingdom out at its own seat: its subjects make their homes there, round the castle)
    if (kingdomMoved(w, vi)) {
      const seat = kingdomSeat(w, vi);
      for (const d of folk) {
        if (Math.hypot(d.homeX - seat.x, d.homeY - seat.y) < 700) continue;
        d.homeX = seat.x + ((d.id % 7) - 3) * 70;
        d.homeY = seat.y + 250 + ((d.id % 5) - 2) * 30;
      }
    }
    // (once the fortress stands, his throne is at its gate: lavaHome.ts)
    now.push({ vi, king: king.id, throne: fortressThrone(w, vi) ?? prev?.throne ?? throneSite(w, vi, v), folk: folk.length });
  });
  realms.set(w, now);
  castleTick(w);
  // …and inside its walls, the realm: forge, fire fountain, fire pillars, ember garden, temple, statue (lavaRealm.ts)
  realmTick(w);
  // …and out over the whole lava lands: the river wall + the villages (lavaLands.ts)
  landsTick(w);
  // …and out from its gate, the fire road to the Yetis: lava bridges, fire beacons, fire marches (lavaRoads.ts)
  lavaRoadsTick(w);
  // home: spouts spread the land, ambushes spring, the sleepers wake (lavaHome.ts)
  lavaHomeTick(w);
  // Fire and Ice: both sides keep learning (armsRace.ts)
  armsRaceTick(w);
  // the Eye of the Volcano (lavaEye.ts)
  eyeTick(w);
}

/** The king was struck: every subject in reach turns on whoever did it. */
export function rallyToKing(w: World, king: Dino, foe: { id: number; x: number; y: number }) {
  const r = realmOf(w, king);
  if (!r) return;
  for (const d of folkOf(w, r.vi)) {
    if (d === king || Math.hypot(d.x - king.x, d.y - king.y) > RALLY_R) continue;
    d.targetId = foe.id;
    if (!d.lavaWind) {
      if (d.state !== "wander") setState(d, "wander", foe.x, foe.y);
      else {
        d.tx = foe.x;
        d.ty = foe.y;
      }
    }
    emote(d, "😡", 1.4);
  }
  if (!w.flags.has("lavaRally")) {
    w.flags.add("lavaRally");
    w.toast("👑", "You struck the Lava King! His whole court is coming for you.", king.x, king.y);
  }
}

/* ------------------------------ the Lava Castle ------------------------------ */

/** The castle's ring round the volcano (px, from just below the crater). */
export const CASTLE_RX = 540;
export const CASTLE_RY = 320;
const CASTLE_DY = 30;
/** Towers in the ring. */
export const CASTLE_TOWERS = 8;
/** A wall block every this many px. */
const BLOCK = 36;
/** How much of the whole castle one subject at work raises a second. */
export const BUILD_RATE = 0.0008;
/** A few at a time, each on its own job: at most this many pieces going up at once… */
export const SITES = 3;
/** …with at most this many on each (the rest get on with their own business). */
export const PER_SITE = 2;
/** A builder that hasn't been back at its job for this long (s) gives up its place. */
const CREW_STALE = 12;
/** A lava thrower's reach (px), how often it throws (s), and how high it throws from. */
/** (kept short: a Yeti war party has to be able to get at the castle) */
export const THROWER_R = SHOOT_R;
export const THROWER_CD = 4;
export const THROWER_Z = 104;

export interface CastlePiece {
  kind: "tower" | "wall";
  x: number;
  y: number;
}
export interface Castle {
  vi: number;
  /** in the order they go up (round the ring from the south gate) */
  pieces: CastlePiece[];
  /** 0..1, how much is built in all (saved) */
  built: number;
  /** how far each piece is built (0..1) */
  prog: number[];
  /** who's building what: dino id -> the piece, its place there (0 / 1) and when it was last at it */
  crew: Map<number, { i: number; slot: number; at: number }>;
  /** a kingdom holds it: the throwers are lit (else it's cold) */
  lit: boolean;
  /** per tower piece: seconds till its next throw, and when it last threw (for the art) */
  cd: Map<number, number>;
  shot: Map<number, number>;
  /** the flag its progress is saved under */
  flag: string;
}

const castles = new WeakMap<World, Castle[]>();

/** The Lava Castles there are (for the art + the tests). */
export function lavaCastles(w: World): readonly Castle[] {
  return castles.get(w) ?? [];
}

/** How far this piece of a castle is built (0..1). */
export function pieceBuilt(c: Castle, i: number) {
  return c.prog[i] ?? 0;
}

/** The pieces going up right now: the first few not finished (round the ring in order). */
export function openSites(c: Castle): number[] {
  const out: number[] = [];
  for (let i = 0; i < c.pieces.length && out.length < SITES; i++) if (c.prog[i] < 1) out.push(i);
  return out;
}

/** Where the castle goes: a ring of towers round the volcano (off the cone, out of the hot tub and the water), walls between. */
function castlePlan(w: World, v: { x: number; y: number }): CastlePiece[] {
  const cx = v.x;
  const cy = v.y + CASTLE_DY;
  const ok = (x: number, y: number) => lavaWalkable(w, x, y) && !onCone(w, x, y) && !inTub(w, x, y);
  const towers: (CastlePiece | null)[] = [];
  for (let k = 0; k < CASTLE_TOWERS; k++) {
    // (offset half a step, so the middle of a wall is due south: that's where the gate goes)
    const a = Math.PI / 2 + ((k + 0.5) / CASTLE_TOWERS) * Math.PI * 2;
    let at: CastlePiece | null = null;
    for (let s = 1; s <= 1.36 && !at; s += 0.06) {
      const x = cx + Math.cos(a) * CASTLE_RX * s;
      const y = cy + Math.sin(a) * CASTLE_RY * s;
      if (ok(x, y)) at = { kind: "tower", x, y };
    }
    towers.push(at);
  }
  const out: CastlePiece[] = [];
  for (let k = 0; k < CASTLE_TOWERS; k++) {
    const A = towers[k];
    const B = towers[(k + 1) % CASTLE_TOWERS];
    if (A) out.push(A);
    if (!A || !B) continue;
    const len = Math.hypot(B.x - A.x, B.y - A.y);
    const n = Math.floor(len / BLOCK);
    for (let j = 1; j < n; j++) {
      const x = A.x + ((B.x - A.x) * j) / n;
      const y = A.y + ((B.y - A.y) * j) / n;
      if (Math.hypot(x - A.x, y - A.y) < 30 || Math.hypot(x - B.x, y - B.y) < 30) continue;
      // the gate: a gap in the wall due south of the crater
      const ang = Math.atan2((y - cy) / CASTLE_RY, (x - cx) / CASTLE_RX);
      if (Math.abs(ang - Math.PI / 2) < 0.13) continue;
      if (ok(x, y)) out.push({ kind: "wall", x, y });
    }
  }
  return out;
}

/** Its saved progress (a "lavaCastle:<vi>:<tenths of a percent>" flag), or null. */
function savedBuilt(w: World, vi: number): { built: number; flag: string } | null {
  const pre = `lavaCastle:${vi}:`;
  let out: { built: number; flag: string } | null = null;
  w.flags.forEach((f) => {
    if (!out && f.startsWith(pre)) out = { built: Math.min(1, Number(f.slice(pre.length)) / 1000 || 0), flag: f };
  });
  return out;
}

/** The first piece still going up (or null: it's finished). */
export function castleSite(c: Castle): { piece: CastlePiece; i: number } | null {
  const i = openSites(c)[0];
  return i === undefined ? null : { piece: c.pieces[i], i };
}

/** A castle on the ground: its pieces, and (from a save) the first so much of them already up, in order. */
function makeCastle(w: World, vi: number, v: { x: number; y: number }, lit: boolean, saved: { built: number; flag: string } | null): Castle {
  // (round the kingdom's seat: kingdomSeat.ts)
  const pieces = castlePlan(w, kingdomSeat(w, vi));
  const built = saved?.built ?? 0;
  const prog = pieces.map((_, i) => Math.max(0, Math.min(1, built * pieces.length - i)));
  return { vi, pieces, built, prog, crew: new Map(), lit, cd: new Map(), shot: new Map(), flag: saved?.flag ?? "" };
}

/** Once a second (from lavaKingdomTick): the castles go up, light up or go cold, and their lava throwers throw. */
function castleTick(w: World) {
  const list = castles.get(w) ?? [];
  castles.set(w, list);
  w.volcanoes.forEach((v, vi) => {
    const lit = kingdomAt(w, vi);
    let c = list.find((x) => x.vi === vi);
    if (!c) {
      const saved = savedBuilt(w, vi);
      if (!lit && !saved) return;
      c = makeCastle(w, vi, v, lit, saved);
      list.push(c);
    }
    const castle = c;
    if (castle.lit && !lit && castle.built > 0.02) w.toast("🏰", "The Lava Castle has gone cold: with no king to hold it, its lava throwers are out.", v.x, v.y + CASTLE_DY + CASTLE_RY);
    castle.lit = lit;
    if (!lit) return;
    // a few at a time, each crew on its own piece: those at their piece raise it
    const site = castleSite(castle);
    if (site) {
      if (castle.built === 0 && !w.flags.has("lavaCastleSeen")) {
        w.flags.add("lavaCastleSeen");
        w.toast("🏰", "The Lava Kingdom is building a LAVA CASTLE right round its volcano: lava-stone towers and walls, with a lava thrower on every tower. Stop them before it's done, or keep well out of range of its throwers!", site.piece.x, site.piece.y);
      }
      const open = openSites(castle);
      castle.crew.forEach((job, id) => {
        const d = w.dinoById(id);
        if (!d || !isLavaFolk(d) || d.lavaKing || !open.includes(job.i) || w.elapsed - job.at > CREW_STALE) castle.crew.delete(id);
      });
      const before = castle.built;
      const n = castle.pieces.length;
      castle.crew.forEach((job, id) => {
        const d = w.dinoById(id)!;
        const p = castle.pieces[job.i];
        if (Math.hypot(d.x - p.x, d.y - p.y) < 64) castle.prog[job.i] = Math.min(1, castle.prog[job.i] + BUILD_RATE * n);
      });
      castle.built = Math.min(1, castle.prog.reduce((a, b) => a + b, 0) / Math.max(1, n));
      if (castle.built >= 1 && before < 1) w.toast("🏰", "The Lava Castle is finished! A ring of lava-stone towers round the volcano, every one with a lava thrower on top.", v.x, v.y + CASTLE_DY + CASTLE_RY);
      saveBuilt(w, castle);
    }
    // the lava throwers on every finished tower
    castle.pieces.forEach((p, i) => {
      if (p.kind !== "tower" || pieceBuilt(castle, i) < 1) return;
      const cd = (castle.cd.get(i) ?? (i % THROWER_CD) + 1) - 1;
      if (cd > 0) {
        castle.cd.set(i, cd);
        return;
      }
      // (🔥3 rocket throwers: faster + further with the fire lore: armsRace.ts)
      const hit = lavaLob(w, p.x, p.y - 2, THROWER_Z, THROWER_R * throwerReach(w));
      castle.cd.set(i, hit ? Math.max(1, Math.round(THROWER_CD * throwerReload(w))) : 1);
      if (!hit) return;
      castle.shot.set(i, w.elapsed);
      w.particles.burst(P.Ember, p.x, p.y, 10, 70, { z: THROWER_Z, vz: 80, g: 160, size: 3, max: 0.8, color: "#ffb03a" });
      if (!w.flags.has("lavaThrower") && w.inView(p.x, p.y, 300)) {
        w.flags.add("lavaThrower");
        w.toast("🔥", `A lava thrower on the Lava Castle! Each finished tower lobs lava balls at anything it hates within about ${Math.round(THROWER_R / 32)} tiles. They only go out if the kingdom falls.`, p.x, p.y);
      }
    });
  });
}

/** Keep its progress in a world flag (to a tenth of a percent). */
/**
 * Yeti ice + fists on the castle (armsRace.ts siege): every standing piece within r of (x, y) loses `amt` of
 * itself (the builders put it back up), and a tower's lava thrower is frozen for `freeze` s. Returns how
 * many pieces it hit.
 */
export function frostCastle(w: World, x: number, y: number, r: number, amt: number, freeze: number) {
  let hit = 0;
  for (const c of lavaCastles(w)) {
    let any = false;
    c.pieces.forEach((p, i) => {
      if (!(c.prog[i] > 0) || Math.abs(p.x - x) > r || Math.hypot(p.x - x, p.y - y) > r) return;
      any = true;
      hit++;
      c.prog[i] = Math.max(0, c.prog[i] - amt);
      if (p.kind === "tower" && freeze > 0) c.cd.set(i, Math.max(c.cd.get(i) ?? 0, Math.round(freeze)));
      if (w.inView(p.x, p.y, 120)) w.particles.burst(P.Steam, p.x, p.y, 5, 40, { z: 40, vz: 40, size: 12, max: 1.2, color: "rgba(230,240,250,0.7)" });
    });
    if (!any) continue;
    c.built = Math.min(1, c.prog.reduce((a, b) => a + b, 0) / Math.max(1, c.pieces.length));
    saveBuilt(w, c);
  }
  return hit;
}

function saveBuilt(w: World, c: Castle) {
  const flag = `lavaCastle:${c.vi}:${Math.floor(c.built * 1000)}`;
  if (flag === c.flag) return;
  if (c.flag) w.flags.delete(c.flag);
  w.flags.add(flag);
  c.flag = flag;
}

/**
 * A subject's work on the castle (from lavaThink, when nothing's after it and nothing's in reach). Not the
 * whole kingdom at once: a few at a time, each with its own job. At most PER_SITE on a piece and SITES pieces
 * going up, so a handful are building while the rest go about their own business. A builder keeps its job
 * till the piece is done (or it wanders off too long). True = handled.
 */
export function castleThink(w: World, d: Dino): boolean {
  // (one in three never works on the walls: they're the realm's builders + smith, lavaRealm.ts)
  if (d.lavaKing || d.id % 3 === 0) return false;
  const r = realmOf(w, d);
  if (!r) return false;
  const c = lavaCastles(w).find((x) => x.vi === r.vi);
  if (!c) return false;
  const open = openSites(c);
  let job = c.crew.get(d.id);
  if (job && !open.includes(job.i)) {
    c.crew.delete(d.id);
    job = undefined;
  }
  if (!job) {
    // a free place on one of the pieces going up (the least-manned first), else it's not needed
    let best = -1;
    let bn = PER_SITE;
    const taken = new Map<number, number[]>();
    c.crew.forEach((j) => taken.set(j.i, [...(taken.get(j.i) ?? []), j.slot]));
    for (const i of open) {
      const n = taken.get(i)?.length ?? 0;
      if (n < bn) {
        bn = n;
        best = i;
      }
    }
    if (best < 0) return false;
    job = { i: best, slot: taken.get(best)?.includes(0) ? 1 : 0, at: w.elapsed };
    c.crew.set(d.id, job);
  }
  job.at = w.elapsed;
  const piece = c.pieces[job.i];
  // its place: one either side of the piece
  const x = piece.x + (job.slot ? 30 : -30);
  const y = piece.y + 12;
  if (Math.hypot(x - d.x, y - d.y) > 18) {
    if (d.state !== "wander" || Math.hypot(d.tx - x, d.ty - y) > 4) setState(d, "wander", x, y);
    return true;
  }
  if (d.state !== "idle") setState(d, "idle", d.x, d.y);
  d.dir = piece.x > d.x ? 1 : -1;
  if (d.stateT > 2.5 + (d.id % 3)) {
    emote(d, "🔨", 1.2);
    w.particles.burst(P.Ember, piece.x, piece.y, 4, 40, { z: 20, vz: 60, g: 160, size: 2.5, max: 0.6, color: "#ff8a2a" });
    setState(d, "idle", d.x, d.y);
  }
  return true;
}
