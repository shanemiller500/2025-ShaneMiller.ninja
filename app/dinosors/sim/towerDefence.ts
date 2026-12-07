/* ------------------------------------------------------------------ */
/*  Watchtowers as defences + refuges.                                 */
/*                                                                     */
/*  Every finished tower shoots at threats by itself, through its      */
/*  arrow slits, guard on top or not, wherever it stands (out on the   */
/*  far walls too): raiders, hostile people, wild dragons, and animals */
/*  ATTACKING our people (stalking, chasing, biting or carrying one    */
/*  off). Any other animal is left alone, however big or close.        */
/*  Stone towers shoot harder and further; lava-stone ones hardest.    */
/*                                                                     */
/*  And a tower is a refuge: anyone of ours who can't defend runs for  */
/*  cover when danger comes (humans.ts emergencySpot: the closest      */
/*  safe place, a tower among them). Inside, nobody can hurt them, for */
/*  as long as the tower stands. Fighters defend first; the rest hide. */
/* ------------------------------------------------------------------ */
import { towerStages } from "./build";
import { scorpionTarget } from "./colony";
import { isLavaFolk } from "./lavaFolk";
import type { Dino, Human, Tower } from "./types";
import type { World } from "./world";

/** How many can shelter in one tower. */
export const TOWER_ROOM = 6;
/** Arrow-slit shot: reach (px), harm, seconds between shots — wood / stone / lava stone. */
export const SLIT = {
  wood: { range: 360, dmg: 30, reload: 2.2 },
  stone: { range: 420, dmg: 42, reload: 1.9 },
  lava: { range: 470, dmg: 56, reload: 1.6 },
};
/** How close to a tower something dangerous counts as a threat to it (px). */
export const TOWER_WATCH_R = 460;
/** The height the arrows leave from. */
const SLIT_Z = 60;

export const towerDone = (t: Tower) => t.stage >= towerStages(t).length && t.hp > 0;
export const slitOf = (t: Tower) => (t.lava ? SLIT.lava : t.stone ? SLIT.stone : SLIT.wood);

/** Its door: where people go in. */
export const towerDoor = (t: Tower) => ({ x: t.x, y: t.y + 10 });

/** Is there a finished tower near this spot (so whatever prowls here is a threat to it)? */
export function nearTower(w: World, x: number, y: number, r = TOWER_WATCH_R) {
  for (const t of w.tribe.towers) if (Math.abs(t.x - x) < r && Math.abs(t.y - y) < r && towerDone(t) && Math.hypot(t.x - x, t.y - y) < r) return true;
  return false;
}

/** The tower someone is sheltering in (null: not in one, or it's fallen). */
export function shelterTower(w: World, h: Human): Tower | null {
  if (!h.inTower) return null;
  return w.tribe.towers.find((t) => t.id === h.inTower && towerDone(t)) ?? null;
}

/** How many are sheltering in (or on their way into) a tower. */
export const inside = (w: World, t: Tower) => w.humans.filter((o) => o.inTower === t.id).length;

/** Refuges for someone running from danger (humans.ts emergencySpot): every finished tower with room. */
export function towerRefuges(w: World): { x: number; y: number; protection: number; capacity: number }[] {
  const out: { x: number; y: number; protection: number; capacity: number }[] = [];
  for (const t of w.tribe.towers) {
    if (!towerDone(t)) continue;
    const d = towerDoor(t);
    out.push({ ...d, protection: t.lava ? 190 : t.stone ? 170 : 140, capacity: TOWER_ROOM });
  }
  return out;
}

/** Every frame, for one of ours: in a tower while hiding at its door; out again once they come out (or it falls). */
export function towerShelterTick(w: World, h: Human) {
  if (h.state === "hide") {
    if (h.inTower && shelterTower(w, h)) return;
    for (const t of w.tribe.towers) {
      if (!towerDone(t)) continue;
      const d = towerDoor(t);
      if (Math.abs(h.x - d.x) < 26 && Math.abs(h.y - d.y) < 26 && inside(w, t) < TOWER_ROOM) {
        h.inTower = t.id;
        if (!w.flags.has("towerRefuge")) {
          w.flags.add("towerRefuge");
          w.toast("🗼", `${h.name} ran into the watchtower to shelter. Anyone of ours who can't fight hides in the closest tower (or home, or the cave) when danger comes, safe inside as long as it stands.`, t.x, t.y);
        }
        return;
      }
    }
    h.inTower = undefined;
    return;
  }
  if (h.inTower) h.inTower = undefined;
}

const cds = new WeakMap<Tower, number>();

const ourPerson = (w: World, id: number | undefined) => !!id && w.humans.some((h) => h.id === id && !h.stranger && !h.captive);

/** An animal the towers shoot: a raider, or one going for one of our people right now. Everything else is left be. */
export function attackingOurs(w: World, d: Dino) {
  if (d.owner || d.health <= 0 || w.diplomacy.protectedDino(d)) return false;
  if (d.raider) return true;
  if (ourPerson(w, d.holding)) return true;
  const m = d.combatMemory;
  if (m && m.phase === "fight" && m.enemyKind === "human" && ourPerson(w, m.enemy)) return true;
  return (d.state === "stalk" || d.state === "chase" || d.state === "tussle") && ourPerson(w, d.targetId);
}

/** Every finished tower shoots at the nearest threat through its arrow slits. */
export function towerFireTick(w: World, dt: number) {
  for (const t of w.tribe.towers) {
    if (!towerDone(t)) continue;
    const cd = (cds.get(t) ?? 0) - dt;
    if (cd > 0) {
      cds.set(t, cd);
      continue;
    }
    const s = slitOf(t);
    const tg = scorpionTarget(w, t.x, t.y, s.range, (d) => attackingOurs(w, d));
    // (an arrow just melts in a Lava Monster: the Scorpions' water does that job)
    if (!tg || (!tg.dragon && isLavaFolk(w.dinoById(tg.id) ?? { species: "trex" }))) {
      cds.set(t, 0.5);
      continue;
    }
    cds.set(t, s.reload * (0.85 + ((t.id * 7 + Math.floor(w.elapsed)) % 10) * 0.03));
    const sx = t.x + (tg.x > t.x ? 10 : -10);
    const sy = t.y - 4;
    const dist = Math.hypot(tg.x - sx, tg.y - sy);
    const flight = Math.max(0.15, dist / 560);
    const ax = tg.x + tg.vx * flight;
    const ay = tg.y + tg.vy * flight;
    w.tribe.projectiles.push({
      x: sx, y: sy, z: SLIT_Z, vx: (ax - sx) / flight, vy: (ay - sy) / flight, vz: (tg.z - SLIT_Z) / flight + 0.5 * 260 * flight,
      t: 0, dur: flight, kind: "arrow", target: tg.id, dmg: tg.dragon ? s.dmg * 0.6 : s.dmg, hit: false,
    });
    w.sfx("twang", sx, sy, 0.45, 1.1);
    if (!w.flags.has("towerSlits")) {
      w.flags.add("towerSlits");
      w.toast("🏹", "The watchtowers shoot at threats by themselves through their arrow slits, every tower, guard or no guard: raiders, enemies, dragons, and any animal that goes for our people. Animals minding their own business are left alone.", t.x, t.y);
    }
  }
}
