/* ------------------------------------------------------------------ */
/*  The Lava King at work (the kingdom itself is lavaKingdom.ts).      */
/*                                                                     */
/*  He rules from his throne, but he is a fighting beast: a great      */
/*  crown of fire on his head, a flame sword in his fist and a bow of  */
/*  black obsidian at his side.                                       */
/*   • Anything that comes into his sight (people, the other peoples,  */
/*     predators, Yetis above all), or anything his warriors are       */
/*     fighting near his realm: he roars, points his flame sword at   */
/*     it, sends his subjects, and goes into battle WITH them.         */
/*   • Out on the field he hurls BIG LAVA SPEARS (he forms them from   */
/*     lava in his fist): they hit hard, set what they hit alight and  */
/*     splash lava round where they land.                              */
/*   • Close up he cuts you down with the flame sword (a burning      */
/*     sweep: he hits hard). Once the fight is won he goes back and   */
/*     sits down on his throne again.                                 */
/*   • Dragons flying over get LAVA ARROWS from his bow.               */
/*   • In peace he holds court: his subjects come up one at a time,    */
/*     kneel at the foot of the throne, and he blesses them, sword     */
/*     raised; now and then he roars out a decree.                     */
/*                                                                     */
/*  Nothing here is saved (it's all moment to moment) and no dice are  */
/*  rolled: who and when come from ids + the clock.                    */
/* ------------------------------------------------------------------ */
import { kingdomSeat } from "./kingdomSeat";
import { emote, setState, sizeOf } from "./dinos";
import {
  dragonNear, foeById, heatOf, HEAT, isLavaFolk, march, melt, nearestFoe, okBrute, okDino, okHuman, posOf, scorch, setAflame, type Foe,
} from "./lavaFolk";
import { lavaKingdoms, realmOf, type Realm } from "./lavaKingdom";
import { fortressThrone } from "./lavaHome";
import { kingArmor } from "./lavaArmor";
import { engineShotsTick } from "./lavaRoads";
import { P } from "./particles";
import { hitDino } from "./tribe";
import { MAP_H, MAP_W, TILE, type Dino, type Dragon } from "./types";
import type { World } from "./world";
import { SHOOT_R } from "./ranges";

/** How far from the throne he sees trouble and sends his subjects at it (px). */
export const KING_SIGHT = 560;
/** His bow: range (px), seconds to draw, seconds between arrows, arrow speed (px/s). */
export const KING_BOW = { r: SHOOT_R, draw: 0.55, cd: 1.9, speed: 650 };
/** His big lava spears: range (px), closest he'll throw (px), seconds to heave, seconds between, speed (px/s). */
export const KING_SPEAR = { r: SHOOT_R, min: 80, wind: 0.5, cd: 2.3, speed: 640 };
/** How far from his throne he'll go to fight beside his warriors (px). */
export const KING_WAR = 1100;
/** His flame sword: how close before he gets up to use it (px), how far he'll leave the throne, seconds between cuts. */
export const KING_SWORD = { r: 130, leave: 240, cd: 1.1 };
/** Seconds between his orders, between subjects kneeling to him, between his decrees. */
const ORDER_EVERY = 6;
const HOMAGE_EVERY = 26;
const DECREE_EVERY = 40;
/** How long a subject kneels before him (s). */
const KNEEL_FOR = 4.5;
const G = 340;

const ORDERS = ["ATTAAACK… LAVA!", "BURN… THEM…", "GO… MY… LAVA!", "SEIZE… IT…"];
const DECREES = ["ALL… IS… LAVA…", "KNEEL… TO… LAVA…", "MORE… LAVA…!", "I… AM… THE… FIRE…", "THE… VOLCANO… IS… MINE…"];
const BLESS = ["RISE… LAVA…", "GOOD… LAVA…", "BURN… BRIGHT…"];
const WAR_CRIES = ["TO… WAR… LAVA!", "WITH… ME… LAVA!", "I… FIGHT… TOO!", "BURN… THEM… ALL!"];

/** The king's moment-to-moment state (and his pose, for the art). */
interface Court {
  bowCd: number;
  /** drawing an arrow (s so far; 0 = not) */
  draw: number;
  aim: { kind: "foe"; id: number } | { kind: "dragon"; id: number } | null;
  swordCd: number;
  /** a sword cut, 1 → 0 */
  swing: number;
  /** pointing the sword at what he's sending them at, 1 → 0 */
  point: number;
  /** sword raised (a blessing, a decree, the volcano erupting), 1 → 0 */
  raise: number;
  orderAt: number;
  homageAt: number;
  decreeAt: number;
  /** the subject kneeling to him right now */
  kneeler: number;
  /** what he's fighting off the throne (0 = sitting) */
  fight: number;
  /** heaving a big lava spear (s so far; 0 = not) */
  heave: number;
  spearCd: number;
}
const courts = new WeakMap<Dino, Court>();
function courtOf(d: Dino): Court {
  let c = courts.get(d);
  if (!c) courts.set(d, (c = { bowCd: 1, draw: 0, aim: null, swordCd: 0, swing: 0, point: 0, raise: 0, orderAt: -99, homageAt: -99, decreeAt: -99, kneeler: 0, fight: 0, heave: 0, spearCd: 0.6 }));
  return c;
}

/** Subjects kneeling (id → until when, and where). */
const kneeling = new WeakMap<Dino, { until: number; x: number; y: number; at: number }>();

/** Where he sits (px): in front of the throne's back, on the seat. */
export const seatOf = (r: Realm) => ({ x: r.throne.x, y: r.throne.y + 14 });

/** Sitting on his throne right now. */
/** The fortress's top ledge, right in front of the Eye's shaft (px from the volcano's centre: lavaEyeArt's 3rd tier top). */
export const DAIS_Y = -115;
/**
 * Once the fortress of the Eye stands, his throne is drawn high up on its top ledge, under the Eye, looking out
 * over the whole kingdom. (Where he really sits stays at the foot of the fortress, where his subjects can reach
 * him: the ledge is up on the cone, which nobody walks.) For the art: how far over (dx) and up (lift) to draw the
 * throne + him on it, or null (no fortress yet: the throne's on the ground).
 */
export function throneDais(w: World, r: Realm): { dx: number; lift: number } | null {
  const v = kingdomSeat(w, r.vi);
  if (!w.volcanoes[r.vi] || !fortressThrone(w, r.vi)) return null;
  return { dx: v.x - r.throne.x, lift: r.throne.y - (v.y + DAIS_Y) };
}

export function kingSeated(w: World, d: Dino) {
  if (!d.lavaKing) return false;
  const r = realmOf(w, d);
  if (!r) return false;
  const s = seatOf(r);
  return d.state === "idle" && Math.hypot(d.x - s.x, d.y - s.y) < 8 && !(courts.get(d)?.fight ?? 0);
}

/** For the art: how he's holding his sword + bow. */
export function kingPose(d: Dino) {
  const c = courts.get(d);
  return {
    draw: c ? Math.min(1, c.draw / KING_BOW.draw) : 0,
    heave: c ? Math.min(1, c.heave / KING_SPEAR.wind) : 0,
    swing: c?.swing ?? 0, point: c?.point ?? 0, raise: c?.raise ?? 0,
  };
}

/** For the art: a subject kneeling before the king (0..1). */
export function kneelOf(w: World, d: Dino) {
  const k = kneeling.get(d);
  if (!k || k.until < w.elapsed || !k.at) return 0;
  return Math.min(1, (w.elapsed - k.at) / 0.5, (k.until - w.elapsed) / 0.5);
}

/** The nearest foe in his sight, measured from his throne (a Yeti first of all: nearestFoe). */
function foeInSight(w: World, r: Realm): Foe | null {
  const s = seatOf(r);
  return nearestFoe(w, s.x, s.y, KING_SIGHT, false);
}

/**
 * The fight he goes to: what he's already fighting (if it's still near his realm), else the nearest of what
 * he can see from the throne and what his warriors are fighting within KING_WAR of it.
 */
function battleFoe(w: World, d: Dino, r: Realm, c: Court): Foe | null {
  const seat = seatOf(r);
  const near = (f: Foe | null) => {
    if (!f) return false;
    const p = posOf(f);
    return Math.hypot(p.x - seat.x, p.y - seat.y) < KING_WAR;
  };
  const cur = c.fight ? foeById(w, c.fight) : null;
  if (cur && near(cur)) return cur;
  let best = foeInSight(w, r);
  let bd = best ? Math.hypot(posOf(best).x - d.x, posOf(best).y - d.y) : Infinity;
  for (const o of w.dinos) {
    if (o === d || !o.targetId || o.health <= 0 || o.under || !isLavaFolk(o)) continue;
    if (Math.abs(o.x - seat.x) > KING_WAR || Math.hypot(o.x - seat.x, o.y - seat.y) > KING_WAR) continue;
    const f = foeById(w, o.targetId);
    if (!f || !near(f)) continue;
    const p = posOf(f);
    const dist = Math.hypot(p.x - d.x, p.y - d.y);
    if (dist < bd) {
      bd = dist;
      best = f;
    }
  }
  return best;
}

/**
 * The king's brain (from lavaThink, before the mob's own business). True = handled. Trouble near his realm
 * and he goes to war beside his warriors (spears at range, the sword close up), then back to the throne;
 * too cold, and he goes to warm up like any of them.
 */
export function kingRule(w: World, d: Dino): boolean {
  if (!d.lavaKing) return false;
  // his lava suit, brought to him on his throne (lavaArmor.ts)
  kingArmor(w, d);
  const r = realmOf(w, d);
  if (!r || heatOf(d) < HEAT.cold) return false;
  const c = courtOf(d);
  const seat = seatOf(r);
  const foe = battleFoe(w, d, r, c);
  // war: he leads his warriors at it
  if (foe) {
    const fp = posOf(foe);
    if (!c.fight) {
      d.speech = { text: WAR_CRIES[d.id % WAR_CRIES.length], t: 2.4 };
      emote(d, "😡", 1.4);
      w.sfx("roar", d.x, d.y, 1.1, 0.25);
      c.orderAt = -99;
      if (!w.flags.has("lavaKingWar") && w.inView(d.x, d.y, 300)) {
        w.flags.add("lavaKingWar");
        w.headline("👑", "The Lava King rises from his throne and goes to war beside his Lava warriors! He hurls BIG LAVA SPEARS and cuts down whatever gets close with his flame sword.", d.x, d.y);
      }
    }
    c.fight = fp.id;
    d.targetId = fp.id;
    d.dir = fp.x > d.x ? 1 : -1;
    c.draw = 0;
    if (w.elapsed - c.orderAt > ORDER_EVERY) {
      c.orderAt = w.elapsed;
      c.point = 1;
      sendSubjects(w, d, r, fp);
      d.speech = { text: ORDERS[Math.floor(w.elapsed) % ORDERS.length], t: 2.4 };
      w.sfx("roar", d.x, d.y, 1, 0.3);
    }
    const dist = Math.hypot(fp.x - d.x, fp.y - d.y);
    const reach = sizeOf(d) * 0.5 + 26;
    // he stands to heave a spear; otherwise he presses on into the fight (spear range first, then the sword)
    if (c.heave > 0 || dist <= reach) {
      if (d.state !== "idle") setState(d, "idle", d.x, d.y);
    } else if (c.spearCd > 0 || dist > KING_SPEAR.r * 0.85 || dist < KING_SPEAR.min) march(d, fp.x, fp.y);
    else if (d.state !== "idle") setState(d, "idle", d.x, d.y);
    return true;
  }
  c.fight = 0;
  c.heave = 0;
  // back to the throne
  if (Math.hypot(seat.x - d.x, seat.y - d.y) > 6) {
    if (d.state !== "wander" || Math.hypot(d.tx - seat.x, d.ty - seat.y) > 4) setState(d, "wander", seat.x, seat.y);
    return true;
  }
  d.x = seat.x;
  d.y = seat.y;
  if (d.state !== "idle") setState(d, "idle", d.x, d.y);
  d.targetId = 0;
  d.dir = 1;
  // the volcano's erupting: he raises his sword to it (the mob does the cheering)
  if (w.lava.heads.length) {
    c.raise = Math.max(c.raise, 0.9);
    return true;
  }
  // a decree now and then, sword up
  if (w.elapsed - c.decreeAt > DECREE_EVERY + (d.id % 7)) {
    c.decreeAt = w.elapsed;
    c.raise = 1;
    d.speech = { text: DECREES[Math.floor(w.elapsed / DECREE_EVERY) % DECREES.length], t: 3 };
    w.particles.burst(P.Ember, d.x, d.y, 10, 60, { z: sizeOf(d) * 1.6, vz: 90, g: 120, size: 3, max: 1, color: "#ffc23a" });
  }
  // holding court: one of his subjects comes to kneel before him
  const kneeler = c.kneeler ? w.dinoById(c.kneeler) : null;
  if (kneeler && (kneeling.get(kneeler)?.until ?? 0) < w.elapsed) c.kneeler = 0;
  if (!c.kneeler && w.elapsed - c.homageAt > HOMAGE_EVERY) {
    c.homageAt = w.elapsed;
    const subs = w.dinos.filter((o) => isLavaFolk(o) && o !== d && !o.lavaKing && !o.under && o.health > 0 && !o.targetId && heatOf(o) > 0.5 && Math.hypot(o.x - seat.x, o.y - seat.y) < 700 && realmOf(w, o) === r);
    if (subs.length) {
      const o = subs[Math.floor(w.elapsed) % subs.length];
      const side = o.id % 2 ? 1 : -1;
      kneeling.set(o, { until: w.elapsed + 60, x: seat.x + side * 70, y: seat.y + 46, at: 0 });
      c.kneeler = o.id;
      o.think = 0;
    }
  }
  return true;
}

/** Off they go, at what he's pointing his sword at (the ones not already busy). */
function sendSubjects(w: World, king: Dino, r: Realm, foe: { id: number; x: number; y: number }) {
  for (const o of w.dinos) {
    if (!isLavaFolk(o) || o === king || o.under || o.health <= 0 || o.lavaWind || realmOf(w, o) !== r) continue;
    if (o.targetId && foeById(w, o.targetId)) continue;
    if (Math.hypot(o.x - king.x, o.y - king.y) > KING_SIGHT * 1.2) continue;
    kneeling.delete(o);
    o.targetId = foe.id;
    march(o, foe.x, foe.y);
    emote(o, "🔥", 1.2);
  }
}

/** A subject's part in it (from lavaThink): called up to kneel before the king. True = handled. */
export function homageThink(w: World, d: Dino): boolean {
  const k = kneeling.get(d);
  if (!k) return false;
  if (k.until < w.elapsed || d.targetId) {
    kneeling.delete(d);
    return false;
  }
  if (!k.at) {
    if (Math.hypot(d.x - k.x, d.y - k.y) > 10) {
      march(d, k.x, k.y);
      return true;
    }
    // there: down on one knee for a while, facing the throne
    k.at = w.elapsed;
    k.until = w.elapsed + KNEEL_FOR;
    const king = lavaKingdoms(w).map((r) => w.dinoById(r.king)).find((o) => o && Math.hypot(o.x - d.x, o.y - d.y) < 200);
    if (king) {
      const c = courtOf(king);
      c.raise = 1;
      king.speech = { text: BLESS[d.id % BLESS.length], t: 2.4 };
    }
    w.particles.burst(P.Ember, d.x, d.y, 6, 30, { z: 20, vz: 40, size: 2, max: 0.8, color: "#ffc23a" });
  }
  setState(d, "idle", d.x, d.y);
  // (facing the throne)
  const king = lavaKingdoms(w).find((r) => Math.hypot(r.throne.x - d.x, r.throne.y - d.y) < 200);
  if (king) d.dir = king.throne.x > d.x ? 1 : -1;
  return true;
}

/* ------------------------------ his arms (every frame) ------------------------------ */

/** A lava arrow in flight. */
export interface LavaArrow {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
  /** what it was shot at */
  foe: number;
  dragon: number;
  /** a big lava spear (the king's), not an arrow */
  big?: boolean;
}
const flights = new WeakMap<World, LavaArrow[]>();
/** The lava arrows + the king's big lava spears in the air (for the art: `big` = a spear). */
export const lavaArrows = (w: World): readonly LavaArrow[] => flights.get(w) ?? [];

/** Every frame (from lavaAct, for the king only): his bow, his sword. Replaces the mob's lava balls. */
export function kingAct(w: World, d: Dino, dt: number) {
  const c = courtOf(d);
  c.bowCd = Math.max(0, c.bowCd - dt);
  c.swordCd = Math.max(0, c.swordCd - dt);
  c.spearCd = Math.max(0, c.spearCd - dt);
  c.swing = Math.max(0, c.swing - dt * 2.4);
  c.point = Math.max(0, c.point - dt * 0.6);
  c.raise = Math.max(0, c.raise - dt * 0.45);
  if (d.state === "faint" || heatOf(d) < 0.25) {
    c.draw = 0;
    c.heave = 0;
    return;
  }
  // the flame sword: anything in reach (what he's fighting first)
  const L = sizeOf(d);
  const reach = L * 0.5 + 34;
  const cur = foeById(w, c.fight || d.targetId);
  const near = cur && Math.hypot(posOf(cur).x - d.x, posOf(cur).y - d.y) < reach ? cur : nearestFoe(w, d.x, d.y, reach, false);
  if (near && !c.swordCd) {
    c.swordCd = KING_SWORD.cd;
    c.swing = 1;
    c.draw = 0;
    c.heave = 0;
    const p = posOf(near);
    d.dir = p.x > d.x ? 1 : -1;
    cut(w, d, near);
    return;
  }
  // a big lava spear: he stands, heaves it back over his head, and hurls it
  if (c.heave > 0) {
    d.vx *= 0.4;
    d.vy *= 0.4;
    c.heave += dt;
    const tgt = aimPos(w, c);
    if (!tgt) {
      c.heave = 0;
      return;
    }
    d.dir = tgt.x > d.x ? 1 : -1;
    if (c.heave < KING_SPEAR.wind) return;
    c.heave = 0;
    c.spearCd = KING_SPEAR.cd;
    hurl(w, d, c, tgt);
    return;
  }
  const seated = kingSeated(w, d);
  if (!c.draw && !c.spearCd && c.fight) {
    const foe = foeById(w, c.fight);
    const fp = foe ? posOf(foe) : null;
    const fd = fp ? Math.hypot(fp.x - d.x, fp.y - d.y) : 0;
    if (fp && fd > KING_SPEAR.min && fd < KING_SPEAR.r) {
      c.aim = { kind: "foe", id: fp.id };
      c.heave = 0.001;
      d.dir = fp.x > d.x ? 1 : -1;
      // (he pulls it up out of the lava in his fist)
      if (w.inView(d.x, d.y, 100)) w.particles.burst(P.Ember, d.x + d.dir * sizeOf(d) * 0.2, d.y, 8, 50, { z: sizeOf(d) * 1.2, vz: 60, g: 120, size: 3, max: 0.6, color: "#ffb03a" });
      return;
    }
  }
  // the bow: at dragons going over (anywhere), and at foes from the throne
  if (c.draw > 0) {
    c.draw += dt;
    const tgt = aimPos(w, c);
    if (!tgt) {
      c.draw = 0;
      return;
    }
    d.dir = tgt.x > d.x ? 1 : -1;
    if (c.draw < KING_BOW.draw) return;
    c.draw = 0;
    c.bowCd = KING_BOW.cd;
    loose(w, d, c, tgt);
    return;
  }
  if (c.bowCd) return;
  const dr = dragonNear(w, d);
  const foe = seated ? foeById(w, d.targetId) : null;
  const fp = foe ? posOf(foe) : null;
  if (dr) c.aim = { kind: "dragon", id: dr.id };
  else if (fp && Math.hypot(fp.x - d.x, fp.y - d.y) < KING_BOW.r) c.aim = { kind: "foe", id: fp.id };
  else return;
  c.draw = 0.001;
}

function aimPos(w: World, c: Court): { x: number; y: number; z: number; vx: number; vy: number } | null {
  if (!c.aim) return null;
  if (c.aim.kind === "dragon") {
    const id = c.aim.id;
    const dr = w.dragons.all().find((x) => x.id === id && x.hp > 0);
    return dr ? { x: dr.x, y: dr.y, z: dr.z, vx: dr.vx, vy: dr.vy } : null;
  }
  const f = foeById(w, c.aim.id);
  if (!f) return null;
  const p = posOf(f);
  return { x: p.x, y: p.y, z: 0, vx: p.vx ?? 0, vy: p.vy ?? 0 };
}

/** Let it fly: a lava arrow, fast and flat, led a little onto a moving target. */
function loose(w: World, d: Dino, c: Court, tgt: { x: number; y: number; z: number; vx: number; vy: number }) {
  const L = sizeOf(d);
  const from = launchFrom(w, d, L);
  const flight = Math.max(0.25, Math.hypot(tgt.x - from.x, tgt.y - from.y) / KING_BOW.speed);
  const tx = tgt.x + tgt.vx * flight * 0.9;
  const ty = tgt.y + tgt.vy * flight * 0.9;
  const tz = tgt.z + 14;
  let list = flights.get(w);
  if (!list) flights.set(w, (list = []));
  list.push({
    x: from.x, y: from.y, z: from.z,
    vx: (tx - from.x) / flight, vy: (ty - from.y) / flight, vz: (tz - from.z + 0.5 * G * flight * flight) / flight,
    t: 0, foe: c.aim?.kind === "foe" ? c.aim.id : 0, dragon: c.aim?.kind === "dragon" ? c.aim.id : 0,
  });
  w.sfx("whoosh", d.x, d.y, 0.7, 1.3);
  if (!w.flags.has("lavaArrows") && w.inView(d.x, d.y, 200)) {
    w.flags.add("lavaArrows");
    w.toast("🏹", "The Lava King shoots LAVA ARROWS from his throne! They set whatever they hit on fire. Keep out of his sight, or bring water.", d.x, d.y);
  }
}

/** Where his shots leave from: his bow hand (up on the fortress's top ledge while he's sat there: throneDais). */
function launchFrom(w: World, d: Dino, L: number) {
  const r = kingSeated(w, d) ? realmOf(w, d) : null;
  const dais = r ? throneDais(w, r) : null;
  return { x: d.x + (dais?.dx ?? 0) + d.dir * L * 0.3, y: d.y - 2, z: L * 1.05 + (dais?.lift ?? 0) };
}

/** Hurl it: a big lava spear, fast and nearly flat, led onto a moving target. */
function hurl(w: World, d: Dino, c: Court, tgt: { x: number; y: number; z: number; vx: number; vy: number }) {
  const L = sizeOf(d);
  const from = launchFrom(w, d, L);
  from.z += L * 0.3;
  const flight = Math.max(0.22, Math.hypot(tgt.x - from.x, tgt.y - from.y) / KING_SPEAR.speed);
  const tx = tgt.x + tgt.vx * flight * 0.9;
  const ty = tgt.y + tgt.vy * flight * 0.9;
  const tz = tgt.z + 18;
  let list = flights.get(w);
  if (!list) flights.set(w, (list = []));
  list.push({
    x: from.x, y: from.y, z: from.z,
    vx: (tx - from.x) / flight, vy: (ty - from.y) / flight, vz: (tz - from.z + 0.5 * G * flight * flight) / flight,
    t: 0, foe: c.aim?.kind === "foe" ? c.aim.id : 0, dragon: c.aim?.kind === "dragon" ? c.aim.id : 0, big: true,
  });
  d.speech = { text: "HRRAAAH!", t: 1 };
  w.sfx("whoosh", d.x, d.y, 1, 0.55);
  if (!w.flags.has("lavaSpears") && w.inView(d.x, d.y, 200)) {
    w.flags.add("lavaSpears");
    w.toast("🔥", "The Lava King hurls a BIG LAVA SPEAR! It hits hard, sets its target on fire and splashes lava where it lands.", d.x, d.y);
  }
}

/** Every frame (world-wide, from lavaBallsTick): the lava arrows + spears in flight. */
export function lavaArrowsTick(w: World, dt: number) {
  // (and the siege engines' boulders + giant spears: lavaRoads.ts)
  engineShotsTick(w);
  const list = flights.get(w);
  if (!list?.length) return;
  const keep: LavaArrow[] = [];
  for (const a of list) {
    a.t += dt;
    a.vz -= G * dt;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.z += a.vz * dt;
    if (w.inView(a.x, a.y, 60) && (a.big || Math.floor(a.t * 30) % 2 === 0)) w.particles.spawn(P.Ember, a.x, a.y, { z: a.z, vz: 6, size: a.big ? 3 : 2, max: a.big ? 0.5 : 0.35, color: "#ffb03a" });
    if (a.dragon) {
      const dr = w.dragons.all().find((x) => x.id === a.dragon);
      if (dr && dr.hp > 0 && Math.hypot(dr.x - a.x, dr.y - a.y) < (a.big ? 62 : 50) && Math.abs(dr.z - a.z) < 60) {
        hitDragon(w, dr, a);
        continue;
      }
    } else if (a.foe && strike(w, a)) continue;
    if (a.z <= 0) {
      land(w, a);
      continue;
    }
    if (a.t < 3) keep.push(a);
  }
  flights.set(w, keep);
}

function hitDragon(w: World, dr: Dragon, a: LavaArrow) {
  w.dragons.hit(w, dr, a.big ? 80 : 45);
  w.particles.burst(P.Ember, a.x, a.y, 10, 70, { z: a.z, vz: 30, g: 200, size: 3, max: 0.8, color: "#ffb03a" });
  w.sfx("thunk", a.x, a.y, 0.8, 0.8);
}

/** Close enough to what it was shot at: it goes in, burning. */
function strike(w: World, a: LavaArrow): boolean {
  const f = foeById(w, a.foe);
  if (!f) return false;
  const p = posOf(f);
  const r = (f.kind === "dino" ? sizeOf(f.d) * 0.35 + 10 : 14) + (a.big ? 8 : 0);
  if (Math.hypot(p.x - a.x, p.y - a.y) > r || a.z > (f.kind === "dino" ? sizeOf(f.d) * 1.1 : 46) + (a.big ? 10 : 0)) return false;
  if (a.big) {
    burn(w, f, 0.6, 110, "run through by the Lava King's lava spear");
    w.particles.burst(P.Ember, a.x, a.y, 18, 110, { z: Math.max(10, a.z), vz: 60, g: 200, size: 3, max: 0.9, color: "#ffc23a" });
    w.sfx("thud", a.x, a.y, 1, 0.6);
    land(w, a, f);
    return true;
  }
  burn(w, f, 0.3, 46, "shot with a lava arrow by the Lava King");
  w.particles.burst(P.Ember, a.x, a.y, 8, 50, { z: Math.max(8, a.z), vz: 40, g: 200, size: 3, max: 0.7, color: "#ffb03a" });
  w.sfx("thunk", a.x, a.y, 0.8, 0.9);
  return true;
}

/** Where it comes down: a little splash of lava (an arrow), or a big burning splash (a spear: it singes
 * what's standing next to where it hit, but not `hit` itself, which already took the spear). */
function land(w: World, a: LavaArrow, hit?: Foe) {
  const tx = Math.floor(a.x / TILE);
  const ty = Math.floor(a.y / TILE);
  if (tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H) w.lava.warm(w, tx, ty, a.big ? 0.6 : 0.3);
  scorch(w, a.x, a.y);
  if (!a.big) return;
  if (!hit) w.particles.burst(P.Ember, a.x, a.y, 14, 90, { z: 6, vz: 70, g: 220, size: 3, max: 0.8, color: "#ffb03a" });
  const by = nearestFoe(w, a.x, a.y, 44, false);
  if (by && !(hit && by.kind === hit.kind && posOf(by).id === posOf(hit).id)) burn(w, by, 0.2, 30, "splashed by the Lava King's lava spear");
}

/** A cut of the flame sword: a burning sweep in front of him. */
function cut(w: World, d: Dino, f: Foe) {
  const p = posOf(f);
  burn(w, f, 0.55, 95, "cut down by the Lava King's flame sword");
  w.sfx("whoosh", d.x, d.y, 1, 0.8);
  w.sfx("thud", p.x, p.y, 0.9, 0.6);
  w.particles.burst(P.Ember, p.x, p.y, 16, 110, { z: sizeOf(d) * 0.6, vz: 60, g: 160, size: 3, max: 0.9, color: "#ffc23a" });
}

/** Hurt + set alight (people melt, the rest take a hit). */
function burn(w: World, f: Foe, human: number, dino: number, how: string) {
  if (f.kind === "human") {
    if (!okHuman(f.h)) return;
    melt(w, f.h, human, how);
    if (w.humans.includes(f.h)) setAflame(w, f.h, "human");
  } else if (f.kind === "brute") {
    if (!okBrute(f.b)) return;
    w.rivals.hit(w, f.b, human, f.b.x, f.b.y, true);
    setAflame(w, f.b, "brute");
  } else {
    if (!okDino(f.d)) return;
    f.d.burn = 0;
    hitDino(w, f.d, dino, f.d.x - 1, f.d.y);
    if (w.dinos.includes(f.d)) setAflame(w, f.d, "dino");
  }
}
