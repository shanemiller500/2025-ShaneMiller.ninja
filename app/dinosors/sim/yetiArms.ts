/* ------------------------------------------------------------------ */
/*  The Yeti clan's arms (yetiClan.ts).                                */
/*                                                                     */
/*  A clan Yeti is a soldier: half of them carry great stone-headed    */
/*  spears (the warlord too), the rest huge bows. Their armour takes   */
/*  half the sting out of anything that hits them (tribe.hitDino).     */
/*   • Archers shoot whatever they're fighting from a distance, and     */
/*     turn their bows up at any dragon that comes over: arrows reach  */
/*     a dragon high in the air, where an ice block never could.       */
/*   • Once the castle's towers stand, a dragon-killer ballista sits   */
/*     on each front tower: a giant crossbow that shoots iron-tipped   */
/*     bolts straight up at any dragon in reach, wild or the Sand      */
/*     People's (ours too, if we're at war with the clan or fly one    */
/*     over their castle).                                             */
/*  Arrows + bolts fly for real (for the art) and hit when they land:  */
/*  something that moved out of the way is missed.                     */
/*  Moment-to-moment (not saved). No world dice.                       */
/* ------------------------------------------------------------------ */
import { dies } from "./death";
import { harmDragon } from "./dragonPeril";
import { sizeOf } from "./dinos";
import { hurtHuman } from "./injury";
import { P } from "./particles";
import { hitDino } from "./tribe";
import { iceArrowHit } from "./armsRace";
import type { Dino, Dragon } from "./types";
import type { World } from "./world";
import { CASTLE_SCALE as SCALE, clanAtWarWithUs, clanTier, clanYetis, inClan, warlord, yetiCastle } from "./yetiClan";
import { SHOOT_R } from "./ranges";

/** Where the ballistae stand on the castle (art px, before CASTLE_SCALE): on the front wall walk beside each front tower. */
export const BALLISTA_X = 104;
export const BALLISTA_Z = 94;
/** Their armour: a clan Yeti takes this share of any hit (by arms tier: summer drill makes them tougher). */
export const CLAN_ARMOR = 0.5;
const ARMOR_BY_TIER = [0.5, 0.42, 0.34, 0.27];
export const clanArmor = (w: World) => ARMOR_BY_TIER[Math.min(3, clanTier(w))];
/** How hard their weapons hit, by tier. */
export const clanMight = (w: World) => 1 + clanTier(w) * 0.2;
/** A bow's reach (px), how high it can hit a dragon (px), seconds between shots. */
export const BOW = { r: SHOOT_R, z: 480, cd: 1.5 };
/** The ballistae: reach (px, any height), seconds between bolts, a bolt's share of a dragon's strength. */
export const BALLISTA = { r: 1100, cd: 3.2, dmg: 0.11 };
const ARROW_DMG = { human: 0.2, dino: 24, brute: 0.18, dragon: 0.03 };

type Target = { kind: "human" | "dino" | "brute" | "dragon" | "spot"; id: number };
interface Missile {
  kind: "arrow" | "bolt";
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  t: number;
  dur: number;
  target: Target;
}
interface Arms {
  missiles: Missile[];
  acc: number;
  /** each ballista's reload (s) */
  reload: [number, number];
  shotDragon: boolean;
}
const armsOf = new WeakMap<World, Arms>();
function arms(w: World): Arms {
  let a = armsOf.get(w);
  if (!a) armsOf.set(w, (a = { missiles: [], acc: 0, reload: [0, 0], shotDragon: false }));
  return a;
}

/** An archer of the clan (the rest carry spears; the warlord a spear + the war banner). */
export function clanArcher(w: World, d: Dino) {
  return inClan(w, d) && d.id % 2 === 1 && warlord(w) !== d;
}

/** The two ballistae on the castle's front towers (world px; z = how high they sit), once the towers stand. */
export function ballistae(w: World): { x: number; y: number; z: number }[] {
  const c = yetiCastle(w);
  if (!c || c.built < 0.8 || !clanYetis(w).length) return [];
  return [-1, 1].map((s) => ({ x: c.x + s * BALLISTA_X * SCALE, y: c.y + 2, z: BALLISTA_Z * SCALE }));
}

/** Arrows + bolts in the air (for the art): where each is now, and its heading. */
export function clanMissiles(w: World) {
  const a = armsOf.get(w);
  if (!a) return [];
  return a.missiles.map((m) => {
    const k = Math.min(1, m.t / m.dur);
    const arc = m.kind === "arrow" ? Math.sin(k * Math.PI) * Math.min(60, Math.hypot(m.x1 - m.x0, m.y1 - m.y0) * 0.12) : 0;
    const x = m.x0 + (m.x1 - m.x0) * k;
    const y = m.y0 + (m.y1 - m.y0) * k;
    const z = m.z0 + (m.z1 - m.z0) * k + arc;
    // the screen heading: along the ground, and up/down (z is drawn upward)
    const k2 = Math.min(1, k + 0.02);
    const arc2 = m.kind === "arrow" ? Math.sin(k2 * Math.PI) * Math.min(60, Math.hypot(m.x1 - m.x0, m.y1 - m.y0) * 0.12) : 0;
    const nx = m.x0 + (m.x1 - m.x0) * k2;
    const ny = m.y0 + (m.y1 - m.y0) * k2 - (m.z0 + (m.z1 - m.z0) * k2 + arc2);
    return { kind: m.kind, x, y, z, ang: Math.atan2(ny - (y - z), nx - x) };
  });
}

const dragonById = (w: World, id: number): Dragon | null => w.dragons.list.find((d) => d.id === id) ?? w.dragons.owned.find((d) => d.id === id) ?? null;

/** Where a target is now (null = gone). */
function whereIs(w: World, t: Target): { x: number; y: number; z: number } | null {
  switch (t.kind) {
    case "spot":
      return null;
    case "human": {
      const h = w.humans.find((o) => o.id === t.id);
      return h && !h.under ? { x: h.x, y: h.y, z: h.z ?? 0 } : null;
    }
    case "dino": {
      const d = w.dinos.find((o) => o.id === t.id);
      return d && d.health > 0 ? { x: d.x, y: d.y, z: sizeOf(d) * 0.4 + d.z } : null;
    }
    case "brute": {
      const b = w.rivals.brutes.find((o) => o.id === t.id);
      return b && b.hp > 0 ? { x: b.x, y: b.y, z: 14 + (b.z ?? 0) } : null;
    }
    case "dragon": {
      const dr = dragonById(w, t.id);
      return dr && dr.hp > 0 ? { x: dr.x, y: dr.y, z: dr.z } : null;
    }
  }
}

/** Shoot at something: an arrow from a Yeti's bow, or a bolt from a ballista (from x, y, z). */
function shoot(w: World, kind: Missile["kind"], x: number, y: number, z: number, target: Target) {
  const at = whereIs(w, target);
  if (!at) return false;
  // (lead the target a little: aim where it'll be)
  const dist = Math.hypot(at.x - x, at.y - y, (at.z - z) * 0.7);
  const speed = kind === "bolt" ? 950 : 560;
  arms(w).missiles.push({ kind, x0: x, y0: y, z0: z, x1: at.x, y1: at.y, z1: at.z, t: 0, dur: Math.max(0.12, dist / speed), target });
  w.sfx(kind === "bolt" ? "thunk" : "twang", x, y, kind === "bolt" ? 1 : 0.6, kind === "bolt" ? 0.5 : 0.8);
  return true;
}

/** Summer drill: an archer looses at the butts (x, y). False = it isn't an archer (a spearman thrusts instead). */
export function practice(w: World, d: Dino, x: number, y: number) {
  if (!clanArcher(w, d)) return false;
  d.dir = x > d.x ? 1 : -1;
  d.strike = 0.7;
  const z0 = sizeOf(d) * 0.75;
  arms(w).missiles.push({ kind: "arrow", x0: d.x + d.dir * 10, y0: d.y, z0, x1: x, y1: y, z1: 10, t: 0, dur: Math.max(0.15, Math.hypot(x - d.x, y - d.y) / 560), target: { kind: "spot", id: 0 } });
  if (w.inView(d.x, d.y, 100)) w.sfx("twang", d.x, d.y, 0.4, 0.9);
  return true;
}

/** A clan archer looses an arrow at whatever it's fighting (snowAct calls this instead of throwing). */
export function loose(w: World, d: Dino, target: Target) {
  d.dir = (whereIs(w, target)?.x ?? d.x) > d.x ? 1 : -1;
  d.strike = 0.7;
  return shoot(w, "arrow", d.x + d.dir * 10, d.y, sizeOf(d) * 0.75, target);
}

/** Dragons the clan shoots at: wild ones + the Sand People's, and ours when we're at war with the clan or over their castle. */
function enemyDragons(w: World) {
  const castle = yetiCastle(w);
  const ours = clanAtWarWithUs(w);
  const out: Dragon[] = [];
  for (const dr of w.dragons.list) if (dr.hp > 0 && !dr.monkRite && dr.state !== "leave") out.push(dr);
  for (const dr of w.dragons.owned) {
    if (dr.hp <= 0) continue;
    if (ours || (castle && Math.hypot(dr.x - castle.x, dr.y - castle.y) < 700)) out.push(dr);
  }
  return out;
}

/** Every frame: arrows + bolts fly and land; four times a second the archers + ballistae pick their shots. */
export function armsTick(w: World, dt: number) {
  const a = armsOf.get(w);
  if (a?.missiles.length) fly(w, a, dt);
  const yetis = clanYetis(w);
  if (!yetis.length) return;
  const s = arms(w);
  s.reload[0] = Math.max(0, s.reload[0] - dt);
  s.reload[1] = Math.max(0, s.reload[1] - dt);
  s.acc += dt;
  if (s.acc < 0.25) return;
  s.acc = 0;
  const dragons = enemyDragons(w);
  if (!dragons.length) return;
  // archers turn their bows on any dragon in reach
  for (const d of yetis) {
    if (d.hurlCd || d.state === "sleep" || d.state === "faint" || !clanArcher(w, d)) continue;
    let best: Dragon | null = null;
    let bd = BOW.r;
    for (const dr of dragons) {
      const dist = Math.hypot(dr.x - d.x, dr.y - d.y);
      if (dr.z < BOW.z && dist < bd) {
        bd = dist;
        best = dr;
      }
    }
    if (!best) continue;
    d.hurlCd = BOW.cd;
    loose(w, d, { kind: "dragon", id: best.id });
  }
  // the ballistae
  ballistae(w).forEach((b, i) => {
    if (s.reload[i] > 0) return;
    let best: Dragon | null = null;
    let bd = BALLISTA.r;
    for (const dr of dragons) {
      const dist = Math.hypot(dr.x - b.x, dr.y - b.y);
      if (dist < bd) {
        bd = dist;
        best = dr;
      }
    }
    if (!best) return;
    s.reload[i] = BALLISTA.cd;
    shoot(w, "bolt", b.x, b.y, b.z, { kind: "dragon", id: best.id });
    w.particles.burst(P.Poof, b.x, b.y - b.z, 6, 40, { size: 9, max: 0.6, color: "rgba(235,245,255,0.8)" });
  });
}

function fly(w: World, a: Arms, dt: number) {
  const keep: Missile[] = [];
  for (const m of a.missiles) {
    m.t += dt;
    if (m.t < m.dur) {
      keep.push(m);
      continue;
    }
    land(w, a, m);
  }
  a.missiles = keep;
}

/** It lands: a hit if the target's still there (within reach of where it was aimed), else it sticks in the ground. */
function land(w: World, a: Arms, m: Missile) {
  if (m.target.kind === "spot") {
    // a practice shot: it thuds into the butt
    w.particles.burst(P.Dust, m.x1, m.y1, 3, 20, { size: 4, max: 0.5, color: "rgba(220,200,150,0.7)" });
    return;
  }
  const at = whereIs(w, m.target);
  const near = !!at && Math.hypot(at.x - m.x1, at.y - m.y1) < (m.target.kind === "dragon" ? 70 : 34) && (m.target.kind !== "dragon" || Math.abs(at.z - m.z1) < 90);
  if (!at || !near) {
    w.particles.burst(P.Dust, m.x1, m.y1, 3, 20, { size: 5, max: 0.5, color: "rgba(200,200,210,0.6)" });
    return;
  }
  const t = m.target;
  if (t.kind === "dragon") {
    const dr = dragonById(w, t.id);
    if (!dr) return;
    w.particles.burst(P.Spark, dr.x, dr.y - dr.z, m.kind === "bolt" ? 12 : 4, 60, { size: 3, max: 0.6, color: "#e8f4ff" });
    w.sfx("thunk", dr.x, dr.y, m.kind === "bolt" ? 1 : 0.5, 0.6);
    const killed = harmDragon(w, dr, dr.maxHp * (m.kind === "bolt" ? BALLISTA.dmg : ARROW_DMG.dragon * clanMight(w)), "yeti");
    if (m.kind === "bolt" && !a.shotDragon) {
      a.shotDragon = true;
      w.toast("🏹", "The Yeti castle's dragon-killer ballistae! Giant crossbows on its towers shoot iron bolts straight up at any dragon in reach, and the clan's archers shoot them out of the sky too.", dr.x, dr.y);
    }
    if (killed) w.toast("🐉", "The Yetis shot a dragon out of the sky!", dr.x, dr.y);
    return;
  }
  if (t.kind === "human") {
    const h = w.humans.find((o) => o.id === t.id);
    if (!h) return;
    const out = hurtHuman(w, h, ARROW_DMG.human * clanMight(w), m.x0, m.y0, "rock");
    if (out) dies(w, h, `${h.name} was shot by a Yeti archer.`);
    return;
  }
  if (t.kind === "dino") {
    const d = w.dinos.find((o) => o.id === t.id);
    // (a Lava Monster: an ice arrow cools it instead: armsRace.ts)
    if (d && iceArrowHit(w, d)) return;
    if (d) hitDino(w, d, ARROW_DMG.dino * clanMight(w), m.x0, m.y0);
    return;
  }
  const b = w.rivals.brutes.find((o) => o.id === t.id);
  if (b) w.rivals.hit(w, b, ARROW_DMG.brute * clanMight(w), m.x0, m.y0, true);
}
