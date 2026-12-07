import { sp } from "../data/species";
import { peaceBetween } from "./hotSprings";
import { isLavaBeast, lavaKin } from "./lavaBeastKinds";
import { moveDino, sizeOf, setState } from "./dinos";
import { moveHuman, go } from "./humans";
import { hurtHuman } from "./injury";
import { moveBrute, setB } from "./rivals";
import { hitDino } from "./tribe";
import { coolLava, goingHome, lavaFightAct, isLavaFolk, setAflame } from "./lavaFolk";
import { burnYeti } from "./lavaWar";
import { nationOf } from "./diplomacy";
import type { Brute, Dino, Human } from "./types";
import type { World } from "./world";

export type CombatUnit = Human | Brute | Dino;
export interface CombatMemory {
  enemy: number;
  enemyKind: CombatUnit["kind"];
  state: string;
  tx: number;
  ty: number;
  target: number;
  taskId?: number;
  order?: string;
  humanTask?: Human["task"];
  site?: string;
  command?: string;
  phase: "fight" | "recover";
  lastHit: number;
  cd: number;
}
const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const health = (u: CombatUnit) => u.kind === "dino" ? u.health : u.hp;
const orderOf = (h: Human) => JSON.stringify(h.order ?? null);
const dinoOrder = (d: Dino) => JSON.stringify(d.work?.manual ? [d.work.job, d.work.targetX, d.work.targetY, d.work.focus] : null);
export const combatUnit = (w: World, id: number, kind?: CombatUnit["kind"]): CombatUnit | null =>
  (!kind || kind === "human" ? w.humans.find((h) => h.id === id) : null)
  ?? (!kind || kind === "brute" ? w.rivals.byId(id) : null)
  ?? (!kind || kind === "dino" ? w.dinos.find((d) => d.id === id) : null) ?? null;

function available(u: CombatUnit) {
  if (health(u) <= 0) return false;
  if (u.kind === "human") return !u.under && !u.captive && !u.hung && !u.yetiHeld && !u.riding && !u.aloft && !u.chariot && !u.wagon && !u.snatched && u.state !== "down" && u.state !== "tossed" && u.level === 0;
  if (u.kind === "brute") return !u.orcCaptor && !u.snatched && !u.falling && !u.boat && !u.onDragon && !u.captive && u.z < 20;
  // (a Lava Monster on its way home sticks to it: it doesn't turn and fight: lavaFolk.goingHome)
  if (isLavaFolk(u) && goingHome(u)) return false;
  return !u.under && !u.caged && !u.netted && !u.rider && !u.chariot && !u.seaRider && !u.sandRider && !u.snowRider && u.state !== "faint" && u.state !== "carried" && u.state !== "knocked";
}
function capable(u: CombatUnit, againstOrc = false) {
  if (!available(u)) return false;
  if (againstOrc) return u.kind !== "brute" || !u.orc;
  if (u.kind === "human") return !u.child && !u.stranger;
  if (u.kind === "brute") return !u.orc && (u.age ?? 240) >= 120;
  return u.species !== "stoneFolk" && u.growth >= 0.5 && sp(u.species).attack > 0 && sp(u.species).move === "walk";
}
function opponents(w: World, a: CombatUnit, b: CombatUnit) {
  if (a === b || !available(b)) return false;
  // nobody fights at a hot spring (hotSprings.ts)
  if (peaceBetween(w, a, b)) return false;
  // Hunting orcs share a synthetic clan id, not the peaceful peoples' treaties.
  // (nor the Lava Monsters nor the lava lands' beasts: the orcs share the lava lands with them in peace, both ways)
  if (b.kind === "brute" && b.orc) return !(a.kind === "brute" && a.orc || a.kind === "dino" && (isLavaFolk(a) || isLavaBeast(a)));
  if (a.kind === "human" && b.kind === "human") return false;
  if (a.kind === "brute" && b.kind === "brute") return w.diplomacy.hostile(nationOf(a), nationOf(b));
  if (a.kind === "human" && b.kind === "brute") return w.diplomacy.hostileUnit(b);
  if (a.kind === "brute" && b.kind === "human") return w.diplomacy.hostileUnit(a);
  // (the magma beasts + lava snakes never fight each other: lavaBeastKinds.ts)
  if (a.kind === "dino" && b.kind === "dino") return !(a.owner && b.owner) && a.species !== b.species && !(lavaKin(a, b) && !a.owner && !b.owner);
  const d = a.kind === "dino" ? a : b.kind === "dino" ? b : null;
  const other = a.kind === "dino" ? b : a;
  if (d && other.kind === "brute" && other.orc && (d.species === "lavaFolk" || isLavaBeast(d))) return false;
  return !d?.owner || other.kind === "brute" && w.diplomacy.hostileUnit(other);
}

/** Save the native job before any hit reaction replaces its current action. Never overwrite that saved job. */
export function rememberAttack(w: World, victim: CombatUnit, fx: number, fy: number, attacker?: CombatUnit | null) {
  if (!available(victim)) return;
  let foe = attacker;
  if (!foe) {
    let best = 72;
    for (const u of [...w.humans, ...w.dinos, ...w.rivals.brutes]) {
      if (!opponents(w, victim, u)) continue;
      const dist = Math.hypot(u.x - fx, u.y - fy);
      if (dist < best) { best = dist; foe = u; }
    }
  }
  if (!foe || !capable(victim, foe.kind === "brute" && !!foe.orc) || !opponents(w, victim, foe)) return;
  if (!victim.combatMemory) victim.combatMemory = {
    enemy: foe.id, enemyKind: foe.kind, state: victim.state, tx: victim.tx, ty: victim.ty, target: victim.targetId,
    ...(victim.kind === "human" ? { taskId: victim.taskId, order: orderOf(victim), humanTask: victim.task, site: victim.site } : {}),
    ...(victim.kind === "dino" ? { command: dinoOrder(victim) } : {}),
    phase: "fight", lastHit: w.elapsed, cd: 0,
  };
  // The closest active attacker takes priority, but the interrupted mission remains the same.
  const current = combatUnit(w, victim.combatMemory.enemy, victim.combatMemory.enemyKind);
  if (!current || distance(victim, foe) <= distance(victim, current) + 60) {
    victim.combatMemory.enemy = foe.id; victim.combatMemory.enemyKind = foe.kind;
  }
  victim.combatMemory.lastHit = w.elapsed;
  victim.think = 0;
}

function homeOf(w: World, u: CombatUnit) {
  if (u.kind === "dino") return { x: u.homeX, y: u.homeY };
  if (u.kind === "brute") return u.snow ? w.snowFolk.tribe(u.snow) ?? u : u.tree ? w.forest.tribe(u.tree) ?? u : u.sea ? w.seaFolk.tribe(u.sea) ?? u : u.sand ? w.sandFolk.tribe(u.sand) ?? u : w.rivals.clan(u.clan) ?? u;
  const healer = w.colony.buildings.filter((b) => b.kind === "healer" && b.built >= 1).sort((a, b) => distance(a, u) - distance(b, u))[0];
  return healer ? w.colony.door(healer) : w.shelters.find((s) => s.id === u.home) ?? { x: w.camp.x, y: w.camp.y + 40 };
}
function move(w: World, u: CombatUnit, x: number, y: number, dt: number, fleeing = false, body = true) {
  if (u.kind === "human") { go(u, fleeing ? "flee" : "hunt", x, y); moveHuman(w, u, dt); }
  else if (u.kind === "brute") { setB(u, fleeing ? "flee" : "fight", x, y); moveBrute(w, u, dt, fleeing ? 72 : 60); }
  else { setState(u, fleeing ? "flee" : "chase", x, y); if (body) moveDino(w, u, dt); }
}
function resume(w: World, u: CombatUnit, m: CombatMemory) {
  u.combatMemory = undefined;
  u.targetId = m.target;
  u.tx = m.tx; u.ty = m.ty; u.think = 0;
  u.path = null; u.pathKey = 0;
  // A completed / killed combat objective does not become an endless hunt after recovery.
  const combatState = ["chase", "hunt", "aim", "fight", "defend", "war"].includes(m.state);
  const gone = combatState && m.target > 0 && !combatUnit(w, m.target);
  const state = gone ? "idle" : m.state;
  if (u.kind === "human") { u.state = state as Human["state"]; u.task = m.humanTask ?? null; u.site = m.site ?? ""; u.selfHealing = false; u.dangerUntil = 0; u.refuge = undefined; }
  else if (u.kind === "brute") u.state = state as Brute["state"];
  else u.state = state as Dino["state"];
  u.stateT = 0;
}

/** A small interrupt around native AI: defend, withdraw/heal if needed, then return the original job. */
export function combatStep(w: World, u: CombatUnit, dt: number, body = true): boolean {
  const m = u.combatMemory;
  if (!m || !available(u)) return false;
  if (u.kind === "human" && (m.taskId !== u.taskId || m.order !== orderOf(u))) { u.combatMemory = undefined; return false; }
  if (u.kind === "dino" && m.command !== undefined && m.command !== dinoOrder(u)) { u.combatMemory = undefined; return false; }
  m.cd = Math.max(0, m.cd - dt);
  if (u.kind === "dino") u.strike = Math.max(0, (u.strike ?? 0) - dt * 2);
  if (health(u) < 0.5 || u.kind === "dino" && isLavaFolk(u) && (u.lavaHeat ?? 1) < 0.3) m.phase = "recover";
  const foe = combatUnit(w, m.enemy, m.enemyKind);
  if (m.phase === "recover") {
    const home = homeOf(w, u);
    const unsafe = foe && available(foe) && distance(u, foe) < 140;
    if (distance(u, home) > 70 || unsafe) {
      const atHome = distance(u, home) < 90;
      const away = unsafe && atHome ? { x: u.x + (u.x - foe.x || 1) * 2, y: u.y + (u.y - foe.y || 1) * 2 } : home;
      move(w, u, away.x, away.y, dt, true, body);
    } else {
      u.vx = u.vy = 0;
      if (u.kind === "dino") { u.state = "sleep"; u.health = Math.min(1, u.health + dt * 0.025); u.energy = Math.min(1, u.energy + dt * 0.03); if (isLavaFolk(u)) u.lavaHeat = Math.min(1, (u.lavaHeat ?? 1) + dt * 0.04); }
      else { u.hp = Math.min(1, u.hp + dt * 0.03); u.state = u.kind === "human" ? "rest" : "sleep"; if (u.kind === "human") u.energy = Math.min(1, u.energy + dt * 0.02); }
    }
    if (health(u) >= 0.9 && !(u.kind === "dino" && isLavaFolk(u) && (u.lavaHeat ?? 1) < 0.85)) { resume(w, u, m); return false; }
    return true;
  }
  if (!foe || !opponents(w, u, foe) || distance(u, foe) > 700 || w.elapsed - m.lastHit > 45) { resume(w, u, m); return false; }
  u.targetId = foe.id;
  if (u.kind === "human") {
    u.cd = Math.max(0, u.cd - dt);
    go(u, "hunt", foe.x, foe.y);
    if (foe.kind === "dino" && isLavaFolk(foe) && lavaFightAct(w, u, dt)) return true;
    const weapon = w.tribe.weaponFor(w, u);
    if (!weapon) {
      // People without equipment still defend themselves with their fists.
      if (distance(u, foe) > 36 || w.nav.wallBetween(u.x, u.y, foe.x, foe.y)) move(w, u, foe.x, foe.y, dt);
      else {
        go(u, "aim", foe.x, foe.y); u.vx = u.vy = 0;
        if (m.cd <= 0 && foe.kind === "brute") {
          m.cd = 1.5; w.rivals.hit(w, foe, u.child ? 0.025 : 0.055, u.x, u.y, true, "melee", u);
        }
      }
      return true;
    }
    const reach = weapon.melee ? weapon.range + (foe.kind === "dino" ? sizeOf(foe) * 0.35 : 8) : weapon.range * 0.9;
    if (distance(u, foe) > reach || w.nav.wallBetween(u.x, u.y, foe.x, foe.y)) move(w, u, foe.x, foe.y, dt);
    else { go(u, "aim", foe.x, foe.y); u.vx = u.vy = 0; if (u.cd <= 0 && foe.kind !== "human") w.tribe.shoot(w, u, foe, weapon); }
    return true;
  }
  const reach = 28 + (u.kind === "dino" ? sizeOf(u) * 0.4 : 0) + (foe.kind === "dino" ? sizeOf(foe) * 0.3 : 0);
  if (u.kind === "dino" && sp(u.species).move === "fly") {
    // Swoop to the ground before striking; normal flight resumes with the mission.
    u.z = Math.max(0, u.z - dt * 65);
    if (u.z > 12) { move(w, u, foe.x, foe.y, dt, false, body); return true; }
  }
  if (distance(u, foe) > reach || w.nav.wallBetween(u.x, u.y, foe.x, foe.y)) { move(w, u, foe.x, foe.y, dt, false, body); return true; }
  u.vx = u.vy = 0; u.dir = foe.x > u.x ? 1 : -1;
  if (u.kind === "dino") setState(u, "idle", u.x, u.y);
  if (m.cd > 0) return true;
  m.cd = u.kind === "dino" ? 1.8 : 1.5;
  if (u.kind === "dino") u.strike = 1;
  const damage = u.kind === "dino" ? Math.max(3, 8 * Math.min(1, u.growth * 2), sp(u.species).attack * sizeOf(u) * 0.45) : 20;
  if (foe.kind === "human") hurtHuman(w, foe, damage / 120, u.x, u.y, u.kind === "dino" && isLavaFolk(u) ? "burn" : "club", u);
  else if (foe.kind === "brute") w.rivals.hit(w, foe, damage / 130, u.x, u.y, true, "melee", u);
  else if (u.kind === "dino" && isLavaFolk(u) && foe.species === "yeti") burnYeti(w, foe, 0.07, u.x, u.y);
  else if (u.kind === "dino" && u.species === "yeti" && isLavaFolk(foe)) coolLava(w, foe, 0.22, u);
  else hitDino(w, foe, damage, u.x, u.y, u);
  // a lava snake's bite sets whatever it bites on fire, fighting back too (riverBeasts.ts)
  // (and the lava lands' hunters: lavaBeasts.ts)
  if (u.kind === "dino" && isLavaBeast(u) && sp(u.species).diet !== "herbivore") setAflame(w, foe, foe.kind);
  // and a giant snake's bite is poison, fighting back too: dizzy + slow for a while (riverBeasts.ts)
  if (u.kind === "dino" && u.species === "snake") foe.slowT = Math.max(foe.slowT ?? 0, 5);
  return true;
}

/** How far off (px) a clan's people come running when one of theirs is set upon. */
export const KIN_R = 300;
/** Two of the same people (a clan, a tribe of Sea / Sand / Tree / Snow People: not orcs, not a catapult crew). */
function kin(a: CombatUnit, b: { kind: string } | null | undefined): boolean {
  if (!b || a === b || a.kind !== "brute" || b.kind !== "brute") return false;
  const o = b as Brute;
  if (a.orc || o.orc || a.weapon === "catapult") return false;
  return nationOf(a) === nationOf(o);
}

/** Orcs are an immediate threat, including before they select their first victim. */
export function nearbyDefenseTick(w: World) {
  const attackers: CombatUnit[] = [
    ...w.rivals.brutes.filter((b) => b.orc || b.targetId && (b.state === "fight" || b.state === "hunt")),
    ...w.dinos.filter((d) => d.targetId && ["chase", "war", "defend"].includes(d.state)),
  ];
  for (const attacker of attackers) {
    if (health(attacker) <= 0) continue;
    const orc = attacker.kind === "brute" && !!attacker.orc;
    const victim = orc && attacker.orcTargetKind === "monk" ? w.monks.byId(attacker.targetId) : combatUnit(w, attacker.targetId, orc ? attacker.orcTargetKind as CombatUnit["kind"] : undefined);
    if (!victim && !orc) continue;
    for (const u of [...w.humans, ...w.dinos, ...w.rivals.brutes]) {
      // (a clan, a tribe of Sea / Sand / Tree / Snow People: everyone of theirs close by piles in when one of them is
      // set upon, by a hippo, a croc, a raptor, anything)
      const clanmate = kin(u, victim);
      if (!orc && u !== victim && !(u.kind === "human" && victim?.kind === "human") && !clanmate) continue;
      if (!orc && victim && distance(u, victim) > (clanmate ? KIN_R : 150)) continue;
      // Water-bound animals can bite at the shore but cannot pursue onto land.
      if (orc && u.kind === "dino" && sp(u.species).move === "swim" && distance(u, attacker) > 28 + sizeOf(u) * 0.4) continue;
      const nearby = distance(u, attacker) <= 260 || victim && distance(u, victim) <= (clanmate ? KIN_R : 150) && distance(u, attacker) <= 320 + (clanmate ? 120 : 0);
      if (u.kind === "brute" && u.orc || !nearby || w.nav.wallBetween(u.x, u.y, attacker.x, attacker.y)) continue;
      rememberAttack(w, u, attacker.x, attacker.y, attacker);
    }
  }
}

interface SavedCombat { id: number; kind: CombatUnit["kind"]; name: string; memory: CombatMemory; enemyName?: string; targetName?: string; order?: Human["order"] }
export function saveCombat(w: World): SavedCombat[] {
  return [...w.humans, ...w.dinos, ...w.rivals.brutes].filter((u) => u.combatMemory).map((u) => ({
    id: u.id, kind: u.kind, name: u.name, memory: { ...u.combatMemory! },
    enemyName: combatUnit(w, u.combatMemory!.enemy, u.combatMemory!.enemyKind)?.name,
    targetName: combatUnit(w, u.combatMemory!.target)?.name,
    ...(u.kind === "human" ? { order: u.order } : {}),
  }));
}
export function loadCombat(w: World, data: SavedCombat[] | undefined) {
  const all = [...w.humans, ...w.dinos, ...w.rivals.brutes];
  for (const row of data ?? []) {
    const u = all.find((o) => o.kind === row.kind && o.id === row.id && o.name === row.name) ?? all.find((o) => o.kind === row.kind && o.name === row.name);
    if (!u) continue;
    const m = { ...row.memory };
    const enemy = all.find((o) => o.kind === m.enemyKind && o.name === row.enemyName);
    if (enemy) m.enemy = enemy.id;
    else if (row.enemyName) m.enemy = 0;
    const target = row.targetName && all.find((o) => o.name === row.targetName);
    if (target) m.target = target.id;
    if (u.kind === "human") {
      // persist.ts has already restored the native task board and assignments.
      u.taskId = w.tasks.get(m.taskId ?? 0) ? m.taskId! : 0; u.order = row.order ?? null;
      m.taskId = u.taskId; m.order = orderOf(u);
    }
    u.combatMemory = m;
  }
}
