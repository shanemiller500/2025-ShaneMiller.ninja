/* ------------------------------------------------------------------ */
/*  War chariots on duty: the camp's security force.                   */
/*                                                                     */
/*  Between expeditions (chariots.ts) every war chariot with a         */
/*  Triceratops in the traces works by itself, crewed by a small       */
/*  security team (two on patrol, four for a fight: guards first),     */
/*  not the whole tribe. Each second it picks the most urgent job:     */
/*   1. bring home whoever it picked up;                               */
/*   2. badly damaged (or an upgrade ordered): home to be fixed;       */
/*   3. RESCUE: one of ours taken (hung from a Yeti's tree, carried    */
/*      off by a Yeti or a dragon, a clan's captive): race there,      */
/*      shoot whoever holds them, pick them up, bring them home;       */
/*   4. DEFEND: anything hostile near our people or the camp           */
/*      (dinosaurs, Yetis, Neanderthals, orcs, any people at war with  */
/*      us): drive at it and fight. Anyone of ours close by jumps      */
/*      aboard to help, and hops off again once it's over;             */
/*   5. ESCORT: people gathering out in dangerous country get a        */
/*      chariot parked beside them, guarding them while they work;     */
/*   6. PATROL: otherwise it drives a loop round outside the walls.    */
/*  Patrol crews work in shifts: home, off, and a fresh team gets on.  */
/*  None of this is saved (it's all worked out again after a load).    */
/* ------------------------------------------------------------------ */
import { CAMP_LEVELS } from "../data/facts";
import { sp } from "../data/species";
import { isBigGame } from "./beasts";
import { sizeOf } from "./dinos";
import { peaceAt } from "./hotSprings";
import { go, say } from "./humans";
import { pick } from "./rng";
import { cutDown } from "./snowBeasts";
import { TILE, type Chariot, type Dino, type Human } from "./types";
import type { World } from "./world";

export type DutyKind = "home" | "repair" | "rescue" | "defend" | "escort" | "patrol" | "wait";

/** Crew for a patrol / an escort, and for a fight or a rescue. */
export const PATROL_CREW = 2;
export const BATTLE_CREW = 4;
/** Seats on a chariot (chariots.ts SEATS: kept here too so this never waits on that module loading). */
const SEATS = 10;
/** A patrol shift (s), then the crew goes off and rests this long before another. */
export const SHIFT = 360;
const REST = 240;
/** Our people this close to something hostile need the chariots (px). */
export const GUARD_R = 420;
/** Bystanders this close to a fighting chariot jump aboard. */
const JUMP_R = 150;
/** Helpers hop off once nothing hostile has been this close for a few seconds. */
const CALM_R = 460;
/** Out working this far past the camp's edge, near danger: an escort. */
const FAR = 350;
/** Too badly hurt to fight on (share of its hp): home for repairs. */
const REPAIR_AT = 0.5;

export interface Foe {
  kind: "dino" | "brute" | "dragon";
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
}

interface DutyState {
  kind: DutyKind;
  /** the foe it's going for / shooting first */
  focus: number;
  /** one of ours it's rescuing */
  victim: number;
  /** escorting: the worker it's guarding */
  ward: number;
  /** the security team (ids): walking to it or aboard */
  crew: number[];
  /** bystanders who jumped aboard for the fight */
  helpers: number[];
  /** picked up (rescued), riding home */
  carry: number[];
  /** when this crew's shift began */
  shift: number;
  /** last time something hostile was close */
  hot: number;
  /** patrol: the waypoint it's heading for */
  wp: number;
  /** stuck since (no way to the waypoint) */
  stuckT: number;
}

const states = new WeakMap<Chariot, DutyState>();
const restUntil = new WeakMap<World, Map<number, number>>();
/** where each person sits on a chariot on duty (human id → seat) */
const seats = new WeakMap<World, Map<number, number>>();

function stateOf(c: Chariot): DutyState {
  let s = states.get(c);
  if (!s) {
    s = { kind: "wait", focus: 0, victim: 0, ward: 0, crew: [], helpers: [], carry: [], shift: 0, hot: -Infinity, wp: -1, stuckT: 0 };
    states.set(c, s);
  }
  return s;
}
const seatMap = (w: World) => {
  let m = seats.get(w);
  if (!m) seats.set(w, (m = new Map()));
  return m;
};
const rests = (w: World) => {
  let m = restUntil.get(w);
  if (!m) restUntil.set(w, (m = new Map()));
  return m;
};

/** The seat this person has on a chariot on duty (undefined: not on duty). */
export function dutySeat(w: World, h: Human) {
  return seats.get(w)?.get(h.id);
}

/** What a chariot is doing right now (for the card). */
export function chariotDuty(c: Chariot): DutyKind {
  return states.get(c)?.kind ?? "wait";
}
export const DUTY_LABEL: Record<DutyKind, string> = {
  home: "Bringing people home",
  repair: "Home for repairs",
  rescue: "Racing to a rescue",
  defend: "Fighting off a threat",
  escort: "Guarding people at work",
  patrol: "Patrolling outside the walls",
  wait: "Waiting for a crew",
};

/** Is this person on a chariot's security team (walking to it or aboard)? */
export function onDuty(w: World, h: Human) {
  return seatMap(w).has(h.id);
}

const campR = (w: World) => CAMP_LEVELS[w.tribe.level]?.radius ?? 300;
const ours = (h: Human) => !h.stranger && !h.yetiThrall;

/* ------------------------------ who's hostile ------------------------------ */

const foeCache = new WeakMap<World, { t: number; foes: Foe[] }>();

/**
 * Everything the chariots fight: hostile people (Neanderthals, orcs, any people at war with us), wild dragons
 * low enough to reach, and dinosaurs that are a danger: raiders, the camp's threats, a big beast (a Yeti), anything
 * attacking or carrying one of ours, and big hunters prowling near our people.
 */
export function chariotFoes(w: World): Foe[] {
  const hit = foeCache.get(w);
  if (hit && w.elapsed - hit.t < 0.5 && w.elapsed >= hit.t) return hit.foes;
  const foes: Foe[] = [];
  const people = w.humans.filter((h) => ours(h) && !h.under && !h.captive && !h.hung);
  const nearPeople = (x: number, y: number, r: number) => people.some((h) => Math.abs(h.x - x) < r && Math.abs(h.y - y) < r && Math.hypot(h.x - x, h.y - y) < r);
  for (const d of w.dinos) {
    // (at a hot spring: left in peace)
    if (peaceAt(w, d.x, d.y)) continue;
    if (enemyDino(w, d, nearPeople)) foes.push({ kind: "dino", id: d.id, x: d.x, y: d.y, z: sizeOf(d) * 0.4, vx: d.vx, vy: d.vy });
  }
  for (const b of w.rivals.brutes) {
    if (b.hp <= 0 || b.captive || b.snatched || !w.rivals.hostile(w, b) || peaceAt(w, b.x, b.y)) continue;
    foes.push({ kind: "brute", id: b.id, x: b.x, y: b.y, z: 18, vx: b.vx, vy: b.vy });
  }
  for (const dr of w.dragons.list) {
    if (dr.hp <= 0 || dr.z > 320 || !w.diplomacy.hostileDragon(dr)) continue;
    foes.push({ kind: "dragon", id: dr.id, x: dr.x, y: dr.y, z: dr.z, vx: dr.vx, vy: dr.vy });
  }
  foeCache.set(w, { t: w.elapsed, foes });
  return foes;
}

function enemyDino(w: World, d: Dino, nearPeople: (x: number, y: number, r: number) => boolean) {
  if (d.health <= 0 || d.owner || d.chariot || d.caged || d.netted || d.under || d.state === "faint") return false;
  if (w.diplomacy.protectedDino(d)) return false;
  if (d.raider) return true;
  // carrying one of ours off (a Yeti)
  if (d.holding && w.humans.some((h) => h.id === d.holding && ours(h))) return true;
  // fighting one of ours right now
  const m = d.combatMemory;
  if (m && m.phase === "fight" && m.enemyKind === "human" && w.humans.some((h) => h.id === m.enemy && ours(h))) return true;
  if (w.tribe.hostile(w, d)) return true;
  if (d.state === "sleep") return false;
  const def = sp(d.species);
  const hunter = isBigGame(d) || (def.diet !== "herbivore" && def.move === "walk" && sizeOf(d) > 30);
  return hunter && nearPeople(d.x, d.y, GUARD_R * 0.7);
}

/* ------------------------------ the crew ------------------------------ */

const role = (w: World, h: Human) => w.tribe.roleOf(h);

/** Free to be put on a chariot team. */
function available(w: World, h: Human) {
  return ours(h) && !h.child && !h.captive && !h.under && !h.aloft && !h.riding && !h.chariot && !h.wagon && !h.catapult && !h.hung && !h.yetiHeld
    && !h.snatched && !h.falling && !h.taskId && !h.order && !h.dragon && !h.clearJob && h.state !== "down" && h.hp >= 0.55
    && !seatMap(w).has(h.id) && !w.colony.scorpions.some((s) => s.crew === h.id) && (rests(w).get(h.id) ?? -Infinity) <= w.elapsed
    && !(w.colony.hunt?.crew.some((m) => m.id === h.id));
}

/** Fighters first (guards, then hunters), then the Auto workers; only a fight / a rescue takes anyone else. */
function rank(w: World, h: Human, urgent: boolean) {
  const r = role(w, h);
  if (r === "guard") return 0;
  if (r === "hunter" || r === "dragonSlayer") return 1;
  if (h.role === "auto") return 2;
  return urgent ? 3 : 9;
}

function freeSeat(w: World, c: Chariot) {
  const taken = new Set<number>();
  seatMap(w).forEach((s, id) => { if (w.humans.some((h) => h.id === id && h.chariot === c.id)) taken.add(s); });
  for (let k = 0; k < SEATS; k++) if (!taken.has(k)) return k;
  return -1;
}

/** Climb aboard (a crewman at the chariot, a helper jumping on, someone rescued). */
function boardNow(w: World, c: Chariot, h: Human) {
  const s = freeSeat(w, c);
  if (s < 0) return false;
  seatMap(w).set(h.id, s);
  h.chariot = c.id;
  h.order = null;
  h.task = null;
  h.path = null;
  h.state = "guard";
  return true;
}

/** Off the chariot (where it stands) and back to their own day. */
function getOff(w: World, h: Human, rest = false) {
  seatMap(w).delete(h.id);
  if (rest) rests(w).set(h.id, w.elapsed + REST);
  if (h.chariot) {
    h.chariot = undefined;
    h.z = 0;
    h.y += 24;
    go(h, "idle", h.x, h.y);
  }
}

const person = (w: World, id: number) => w.humans.find((h) => h.id === id) ?? null;
const aboard = (w: World, c: Chariot, ids: number[]) => ids.filter((id) => person(w, id)?.chariot === c.id).length;

/** Let the whole team (and helpers) go (an expedition takes over, or the chariot is gone). */
function release(w: World, c: Chariot, s: DutyState) {
  for (const id of [...s.crew, ...s.helpers, ...s.carry]) {
    const h = person(w, id);
    if (h) getOff(w, h);
    else seatMap(w).delete(id);
  }
  s.crew = [];
  s.helpers = [];
  s.carry = [];
  s.focus = s.victim = s.ward = 0;
  s.kind = "wait";
  c.focus = 0;
}

/** An expedition is setting out: every security team stands down so they can go (chariots.ts startHunt). */
export function releaseDuty(w: World) {
  for (const c of w.colony.chariots) {
    const s = states.get(c);
    if (s) release(w, c, s);
    c.to = null;
  }
}

/** A team member's own part (from humans.ts think): walk to their chariot and climb aboard. True = handled. */
export function chariotDutyThink(w: World, h: Human): boolean {
  if (h.chariot || !seatMap(w).has(h.id)) return false;
  const c = w.colony.chariots.find((x) => states.get(x)?.crew.includes(h.id));
  if (!c) {
    seatMap(w).delete(h.id);
    return false;
  }
  if (h.hp < 0.4 || h.state === "down") {
    // hurt on the way: they drop out
    const s = stateOf(c);
    s.crew = s.crew.filter((id) => id !== h.id);
    seatMap(w).delete(h.id);
    return false;
  }
  const d = Math.hypot(c.x - h.x, c.y + 18 - h.y);
  if (d < 40) {
    boardNow(w, c, h);
    say(h, pick(w.rng, ["On board!", "Security team, ready!", "Let's roll!"]), 1.6);
    return true;
  }
  if (h.state !== "walk" || Math.hypot(h.tx - c.x, h.ty - c.y - 18) > 30) go(h, "walk", c.x, c.y + 18);
  return true;
}

/* ------------------------------ jobs ------------------------------ */

interface Victim { h: Human; x: number; y: number; holder: Foe | null }

/** Ours in enemy hands: hung, carried by a Yeti or a dragon, or a clan's captive. */
function victims(w: World): Victim[] {
  const out: Victim[] = [];
  const foes = chariotFoes(w);
  for (const h of w.humans) {
    if (!ours(h) || h.chariot) continue;
    if (h.hung) {
      const y = foes.find((f) => f.id === h.hung!.by && Math.hypot(f.x - h.x, f.y - h.y) < 260) ?? null;
      out.push({ h, x: h.x, y: h.y, holder: y });
    } else if (h.yetiHeld) {
      const y = foes.find((f) => f.id === h.yetiHeld) ?? null;
      out.push({ h, x: h.x, y: h.y, holder: y });
    } else if (h.snatched) {
      const dr = foes.find((f) => f.id === h.snatched) ?? null;
      if (dr) out.push({ h, x: dr.x, y: dr.y, holder: dr });
    } else if (h.captive) {
      const b = w.rivals.brutes.find((x) => x.captive === h.id && x.hp > 0);
      out.push({ h, x: h.x, y: h.y, holder: b ? foes.find((f) => f.id === b.id) ?? null : null });
    }
  }
  return out;
}

/** The hostile thing nearest a group of our people / the camp, that isn't already taken care of by two chariots. */
function threatFor(w: World, c: Chariot, taken: Map<number, number>): Foe | null {
  const foes = chariotFoes(w);
  if (!foes.length) return null;
  const crewIds = new Set(w.colony.chariots.flatMap((x) => [...(states.get(x)?.crew ?? []), ...(states.get(x)?.helpers ?? [])]));
  const people = w.humans.filter((h) => ours(h) && !h.under && !h.chariot && !h.aloft && !h.captive && !h.hung && !crewIds.has(h.id));
  const R = campR(w) + 150;
  let best: Foe | null = null;
  let bd = Infinity;
  for (const f of foes) {
    if ((taken.get(f.id) ?? 0) >= 2) continue;
    const nearCamp = Math.hypot(f.x - w.camp.x, f.y - w.camp.y) < R;
    if (!nearCamp && !people.some((h) => Math.abs(h.x - f.x) < GUARD_R && Math.abs(h.y - f.y) < GUARD_R && Math.hypot(h.x - f.x, h.y - f.y) < GUARD_R)) continue;
    // (a long way off: leave it to a closer chariot / the people there)
    const d = Math.hypot(f.x - c.x, f.y - c.y);
    if (d > 3200) continue;
    if (d < bd) {
      bd = d;
      best = f;
    }
  }
  return best;
}

/** Someone out working far past the camp's edge with danger about (and not already guarded by another chariot). */
function wardFor(w: World, c: Chariot, guarded: Set<number>): Human | null {
  const R = campR(w) + FAR;
  const foes = chariotFoes(w);
  const dangerAt = (x: number, y: number) => foes.some((f) => Math.abs(f.x - x) < 800 && Math.abs(f.y - y) < 800)
    || w.dinos.some((d) => !d.owner && d.health > 0 && (isBigGame(d) || (sp(d.species).diet !== "herbivore" && sizeOf(d) > 30)) && Math.abs(d.x - x) < 700 && Math.abs(d.y - y) < 700);
  let best: Human | null = null;
  let bs = -Infinity;
  for (const h of w.humans) {
    if (!ours(h) || h.child || h.chariot || h.under || h.captive || h.aloft || h.riding || h.state === "down") continue;
    if (Math.hypot(h.x - w.camp.x, h.y - w.camp.y) < R) continue;
    if (guarded.has(h.id) || Array.from(guarded).some((id) => { const g = person(w, id); return !!g && Math.hypot(g.x - h.x, g.y - h.y) < 260; })) continue;
    if (!dangerAt(h.x, h.y)) continue;
    // the biggest group out there, nearer first
    const group = w.humans.filter((o) => ours(o) && !o.chariot && Math.abs(o.x - h.x) < 250 && Math.abs(o.y - h.y) < 250).length;
    const score = group * 400 - Math.hypot(h.x - c.x, h.y - c.y) * 0.2;
    if (score > bs) {
      bs = score;
      best = h;
    }
  }
  return best;
}

/** The patrol loop: points round the outside of the walls (cached a while). */
const loopCache = new WeakMap<World, { t: number; pts: { x: number; y: number }[] }>();
export function patrolLoop(w: World): { x: number; y: number }[] {
  const hit = loopCache.get(w);
  if (hit && w.elapsed - hit.t < 20 && w.elapsed >= hit.t) return hit.pts;
  const cx = w.camp.x;
  const cy = w.camp.y;
  // just outside most of the wall (a far-off river wall doesn't drag the loop out to the horizon)
  const dists = w.tribe.walls.map((wl) => Math.hypot((wl.tx + 0.5) * TILE - cx, (wl.ty + 0.5) * TILE - cy)).sort((a, b) => a - b);
  const wallR = dists.length ? dists[Math.floor(dists.length * 0.85)] : 0;
  const R = Math.min(1500, Math.max(campR(w) + 160, wallR + 140));
  const pts: { x: number; y: number }[] = [];
  const N = 10;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2;
    for (const r of [R, R + 80, R + 170, R - 60, R + 260]) {
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r * 0.8;
      if (!w.nav.passable("bigDino", x, y) || w.tribe.walledIn(w, x, y)) continue;
      pts.push({ x, y });
      break;
    }
  }
  loopCache.set(w, { t: w.elapsed, pts });
  return pts;
}

/* ------------------------------ per frame ------------------------------ */

/** World flag: the chariots stand idle between expeditions (no patrols, no rescues: tests of the bare vehicle). */
export const DUTY_OFF = "chariotDutyOff";

export function chariotDutyTick(w: World, dt: number) {
  const col = w.colony;
  if (col.hunt || w.flags.has(DUTY_OFF)) return;
  const second = Math.floor(w.elapsed) !== Math.floor(w.elapsed - dt);
  const seatsOf = seatMap(w);
  // (anyone with a seat whose chariot is gone, or who's dead: forget them)
  if (second) for (const id of Array.from(seatsOf.keys())) {
    const h = person(w, id);
    if (!h || (h.chariot && !col.chariots.some((c) => c.id === h.chariot))) {
      seatsOf.delete(id);
      if (h) h.chariot = undefined;
    }
  }
  const adults = w.humans.filter((h) => ours(h) && !h.child && !h.under).length;
  // how many people the patrols + escorts may take off work: just enough
  const budget = adults < 5 ? 0 : Math.max(PATROL_CREW, Math.floor(adults * 0.2));
  const taken = new Map<number, number>();
  const guarded = new Set<number>();
  for (const c of col.chariots) {
    const s = states.get(c);
    if (s?.focus) taken.set(s.focus, (taken.get(s.focus) ?? 0) + 1);
    if (s?.ward) guarded.add(s.ward);
  }
  let routine = 0;
  for (const c of col.chariots) {
    const s = states.get(c);
    if (s && (s.kind === "patrol" || s.kind === "escort" || s.kind === "wait")) routine += s.crew.length;
  }
  const rescuing = new Set(col.chariots.map((c) => states.get(c)?.victim ?? 0).filter(Boolean));
  for (const c of [...col.chariots]) {
    const s = stateOf(c);
    s.crew = s.crew.filter((id) => !!person(w, id));
    s.helpers = s.helpers.filter((id) => person(w, id)?.chariot === c.id);
    s.carry = s.carry.filter((id) => person(w, id)?.chariot === c.id);
    if (!c.trike) {
      // nothing to pull it: it stands where it is
      if (s.crew.length) release(w, c, s);
      continue;
    }
    helpersTick(w, c, s);
    if (!second) continue;
    const before = s.kind;
    if (s.focus) taken.set(s.focus, Math.max(0, (taken.get(s.focus) ?? 1) - 1));
    if (s.ward) guarded.delete(s.ward);
    decide(w, c, s, taken, guarded, rescuing);
    if (s.focus) taken.set(s.focus, (taken.get(s.focus) ?? 0) + 1);
    if (s.ward) guarded.add(s.ward);
    // the team: just enough people for the job
    const urgent = s.kind === "rescue" || s.kind === "defend";
    const need = s.kind === "repair" || s.kind === "home" ? 1 : urgent ? BATTLE_CREW : PATROL_CREW;
    if (s.kind === "patrol" || s.kind === "escort" || s.kind === "wait") {
      // routine work: only what the budget allows (and off shift: home, everyone off, a fresh team)
      if (s.crew.length && w.elapsed - s.shift > SHIFT && Math.hypot(c.x - c.homeX, c.y - c.homeY) < 60) {
        for (const id of s.crew) {
          const h = person(w, id);
          if (h) getOff(w, h, true);
        }
        routine -= s.crew.length;
        s.crew = [];
      }
    }
    if (!urgent && s.kind !== "home" && s.kind !== "repair" && s.crew.length > need) {
      // a fight's over: the extra hands hop off and go back to work (a run home takes everyone home first)
      for (const id of s.crew.splice(need)) {
        const h = person(w, id);
        if (h) getOff(w, h);
        else seatsOf.delete(id);
      }
    }
    if (s.crew.length < need) {
      const room = urgent ? need - s.crew.length : Math.min(need - s.crew.length, budget - routine);
      if (room > 0) {
        // (its own driver, the one paired with the trike in its traces, first: warTrikes.ts)
        const pos = (h: Human) => (h.partner && h.partner === c.trike ? -1 : rank(w, h, urgent));
        const pool = w.humans.filter((h) => available(w, h) && pos(h) < 9 && Math.hypot(h.x - c.x, h.y - c.y) < (urgent ? 1100 : 1600))
          .sort((a, b) => pos(a) - pos(b) || Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))
          .slice(0, room);
        for (const h of pool) {
          if (!s.crew.length) s.shift = w.elapsed;
          s.crew.push(h.id);
          seatsOf.set(h.id, -1);
          const task = w.tasks.get(h.taskId);
          if (task) task.people = task.people.filter((id) => id !== h.id);
          h.task = null;
          if (!urgent) routine++;
          say(h, urgent ? pick(w.rng, ["To the chariot!", "Mount up!", "I'm coming!"]) : pick(w.rng, ["My turn on patrol.", "Security shift!"]), 1.8);
        }
      }
    }
    // patrol crews out of a job when the routine budget's over: off at home
    if (!urgent && routine > budget && s.crew.length && Math.hypot(c.x - c.homeX, c.y - c.homeY) < 60) {
      const h = person(w, s.crew[s.crew.length - 1]);
      if (h) getOff(w, h);
      s.crew.pop();
      routine--;
    }
    drive(w, c, s);
    if (before !== s.kind) announce(w, c, s, before);
  }
}

/** Pick the job (most urgent first). */
function decide(w: World, c: Chariot, s: DutyState, taken: Map<number, number>, guarded: Set<number>, rescuing: Set<number>) {
  s.focus = 0;
  s.ward = 0;
  const home = Math.hypot(c.x - c.homeX, c.y - c.homeY) < 90;
  // 1. people picked up: home with them
  if (s.carry.length) {
    s.kind = "home";
    s.victim = 0;
    if (home) {
      for (const id of s.carry) {
        const h = person(w, id);
        if (!h) continue;
        getOff(w, h);
        say(h, pick(w.rng, ["Home! Thank you!", "Safe at last!", "I thought I was done for!"]), 2.4);
        w.toast("🛡️", `The war chariot brought ${h.name} home safe!`, h.x, h.y);
      }
      w.celebrate("Rescued!");
      s.carry = [];
    } else return;
  }
  // 2. badly knocked about (or an upgrade's waiting): home to be fixed
  if (c.hp < c.maxHp * REPAIR_AT || c.up || (s.kind === "repair" && c.hp < c.maxHp * 0.9)) {
    s.kind = "repair";
    s.victim = 0;
    return;
  }
  // 3. a rescue: the nearest of ours in enemy hands (one chariot each)
  const vs = victims(w).filter((v) => v.h.id === s.victim || !rescuing.has(v.h.id));
  vs.sort((a, b) => Number(b.h.id === s.victim) - Number(a.h.id === s.victim) || Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
  const v = vs[0];
  if (v && Math.hypot(v.x - c.x, v.y - c.y) < 6000) {
    if (s.victim !== v.h.id) {
      rescuing.delete(s.victim);
      s.victim = v.h.id;
      rescuing.add(v.h.id);
    }
    s.kind = "rescue";
    s.focus = v.holder?.id ?? 0;
    // a guard over a captive at the clan camp: shoot it first
    if (!s.focus && v.h.captive) {
      const g = w.rivals.brutes.filter((b) => b.clan === v.h.captive && b.hp > 0.2 && Math.hypot(b.x - v.x, b.y - v.y) < 140).sort((a, b) => Math.hypot(a.x - v.x, a.y - v.y) - Math.hypot(b.x - v.x, b.y - v.y))[0];
      if (g) s.focus = g.id;
    }
    if (!s.focus && v.h.hung) {
      const y = w.dinos.find((d) => d.id === v.h.hung!.by && d.health > 0 && Math.hypot(d.x - v.x, d.y - v.y) < 220);
      if (y) s.focus = y.id;
    }
    return;
  }
  // (rescued already / dropped by whoever held them: still out there and close? pick them up)
  if (s.victim) {
    const h = person(w, s.victim);
    if (h && !h.chariot && !h.captive && !h.hung && !h.yetiHeld && !h.snatched && Math.hypot(h.x - w.camp.x, h.y - w.camp.y) > campR(w) + 200) {
      s.kind = "rescue";
      return;
    }
    rescuing.delete(s.victim);
    s.victim = 0;
  }
  // 4. defend: whatever's hostile near our people or the camp
  const t = threatFor(w, c, taken);
  if (t) {
    s.kind = "defend";
    s.focus = t.id;
    return;
  }
  // 5. escort: people working out in dangerous country
  const ward = wardFor(w, c, guarded);
  if (ward && s.crew.length) {
    s.kind = "escort";
    s.ward = ward.id;
    return;
  }
  // 6. patrol (with a team aboard), else wait at home for one
  s.kind = s.crew.length && aboard(w, c, s.crew) >= Math.min(PATROL_CREW, s.crew.length) ? "patrol" : "wait";
}

/** Steer the chariot for its job, and do what's done on arrival (cut down, free, pick up). */
function drive(w: World, c: Chariot, s: DutyState) {
  c.focus = s.focus;
  const crewAboard = aboard(w, c, s.crew);
  // nobody aboard yet: wait where it is for the team (in a hurry, it goes once one's on)
  const go2 = (x: number, y: number) => {
    if (!w.nav.passable("bigDino", x, y)) {
      // somewhere it can stand close by
      for (const [dx, dy] of [[0, 40], [40, 0], [-40, 0], [0, -40], [60, 60], [-60, 60], [60, -60], [-60, -60], [0, 90], [90, 0], [-90, 0]]) {
        if (w.nav.passable("bigDino", x + dx, y + dy)) {
          x += dx;
          y += dy;
          break;
        }
      }
    }
    if (!c.to || Math.hypot(c.to.x - x, c.to.y - y) > 24) c.to = { x, y };
  };
  if (!crewAboard && s.kind !== "home" && s.kind !== "repair" && s.kind !== "wait") {
    // nobody aboard yet: it waits for its team (they walk out to it)
    c.to = null;
    return;
  }
  switch (s.kind) {
    case "home":
    case "repair":
      if (Math.hypot(c.x - c.homeX, c.y - c.homeY) > 10) go2(c.homeX, c.homeY);
      else c.to = null;
      return;
    case "wait":
      if (Math.hypot(c.x - c.homeX, c.y - c.homeY) > 10 && !s.crew.length) go2(c.homeX, c.homeY);
      else c.to = null;
      return;
    case "rescue": {
      const h = person(w, s.victim);
      if (!h) return;
      const holder = s.focus ? chariotFoes(w).find((f) => f.id === s.focus) : null;
      const at = holder && !h.captive && !h.hung ? holder : h;
      const d = Math.hypot(at.x - c.x, at.y - c.y);
      if (d > 70) go2(at.x + (c.x < at.x ? -55 : 55), at.y + 12);
      else c.to = null;
      // there: free them once whoever holds them is down / gone
      const hd = Math.hypot(h.x - c.x, h.y - c.y);
      if (hd > 110) return;
      const crew = s.crew.map((id) => person(w, id)).find((x) => x?.chariot === c.id) ?? undefined;
      if (h.hung) {
        if (s.focus && w.dinos.some((d2) => d2.id === s.focus && d2.health > 0 && Math.hypot(d2.x - h.x, d2.y - h.y) < 200)) return;
        cutDown(w, h, crew);
      }
      if (h.captive) {
        if (w.rivals.brutes.some((b) => b.captive === h.id) || w.rivals.brutes.some((b) => b.clan === h.captive && b.hp > 0.2 && Math.hypot(b.x - h.x, b.y - h.y) < 120)) return;
        w.rivals.free(w, h, `The war chariot burst into the camp and snatched ${h.name} back!`);
      }
      if (h.yetiHeld || h.snatched || h.hung || h.captive) return;
      // aboard, and home
      if (boardNow(w, c, h)) {
        s.carry.push(h.id);
        say(h, pick(w.rng, ["You came for me!", "Get me out of here!", "Go, go, go!"]), 2);
        s.victim = 0;
        s.kind = "home";
        go2(c.homeX, c.homeY);
      }
      return;
    }
    case "defend": {
      // (a threat at the gate doesn't wait for a full team: it rolls once anyone's aboard)
      const f = chariotFoes(w).find((x) => x.id === s.focus);
      if (!f) return;
      const d = Math.hypot(f.x - c.x, f.y - c.y);
      // close enough for the spears + Scorpions, not on top of it (the spiked wheels of a fortress do go in)
      const keep = 150;
      if (d > keep + 40) {
        const k = (d - keep) / d;
        go2(c.x + (f.x - c.x) * k, c.y + (f.y - c.y) * k);
      } else c.to = null;
      return;
    }
    case "escort": {
      const h = person(w, s.ward);
      if (!h) return;
      const tx = h.x + (h.x < w.camp.x ? 70 : -70);
      const ty = h.y + 10;
      if (Math.hypot(tx - c.x, ty - c.y) > 90) go2(tx, ty);
      else c.to = null;
      return;
    }
    case "patrol": {
      const pts = patrolLoop(w);
      if (!pts.length) {
        c.to = null;
        return;
      }
      if (s.wp < 0 || s.wp >= pts.length) {
        // start at the point nearest (each chariot its own way round)
        let bi = 0;
        let bd = Infinity;
        pts.forEach((p, i) => {
          const d = Math.hypot(p.x - c.x, p.y - c.y);
          if (d < bd) {
            bd = d;
            bi = i;
          }
        });
        s.wp = bi;
      }
      const p = pts[s.wp];
      const dir = w.colony.chariots.indexOf(c) % 2 ? -1 : 1;
      if (Math.hypot(p.x - c.x, p.y - c.y) < 30 || (c.stuck && w.elapsed - s.stuckT > 6)) {
        s.wp = (s.wp + dir + pts.length) % pts.length;
        s.stuckT = w.elapsed;
      }
      if (!c.stuck) s.stuckT = w.elapsed;
      go2(pts[s.wp].x, pts[s.wp].y);
      return;
    }
  }
}

/** Anyone of ours close by who can fight (not on a job the player gave them) jumps on to help. */
function canJumpIn(w: World, h: Human) {
  return ours(h) && !h.child && !h.chariot && !h.captive && !h.hung && !h.yetiHeld && !h.snatched && !h.under && !h.aloft && !h.riding && !h.falling
    && h.state !== "down" && h.hp >= 0.45 && !h.dragon && !h.wagon && !h.catapult && !h.taskId && !seatMap(w).has(h.id)
    && !w.colony.scorpions.some((s) => s.crew === h.id) && !(w.colony.hunt?.crew.some((m) => m.id === h.id));
}

/** Bystanders jump on to help in a fight; they hop off again once it's quiet. */
function helpersTick(w: World, c: Chariot, s: DutyState) {
  const foes = chariotFoes(w);
  const close = foes.some((f) => Math.abs(f.x - c.x) < CALM_R && Math.abs(f.y - c.y) < CALM_R && Math.hypot(f.x - c.x, f.y - c.y) < CALM_R);
  if (close) s.hot = w.elapsed;
  if (close && (s.kind === "defend" || s.kind === "rescue" || s.kind === "escort" || s.kind === "patrol")) {
    for (const h of w.humans) {
      if (Math.abs(h.x - c.x) > JUMP_R || Math.abs(h.y - c.y) > JUMP_R) continue;
      if (!canJumpIn(w, h) || Math.hypot(h.x - c.x, h.y - c.y) > JUMP_R) continue;
      if (aboard(w, c, [...s.crew, ...s.helpers, ...s.carry]) >= SEATS) break;
      if (!boardNow(w, c, h)) break;
      s.helpers.push(h.id);
      say(h, pick(w.rng, ["I'm with you!", "Make room!", "Let me at them!"]), 1.6);
      if (!w.flags.has("chariotJumpIn")) {
        w.flags.add("chariotJumpIn");
        w.toast("🛡️", `${h.name} jumped aboard the war chariot to help fight! Anyone close by joins in, and hops off again when it's over.`, c.x, c.y);
      }
    }
  } else if (s.helpers.length && w.elapsed - s.hot > 6) {
    for (const id of s.helpers) {
      const h = person(w, id);
      if (h) getOff(w, h);
    }
    s.helpers = [];
  }
}

function announce(w: World, c: Chariot, s: DutyState, before: DutyKind) {
  if (s.kind === "rescue") {
    const h = person(w, s.victim);
    if (h) w.toast("🛡️", `A war chariot races out to rescue ${h.name}!`, h.x, h.y);
  } else if (s.kind === "defend" && before !== "defend" && !w.flags.has("chariotDefend")) {
    w.flags.add("chariotDefend");
    w.toast("🛡️", "War chariots ride out by themselves to fight off anything that threatens our people or the camp.", c.x, c.y);
  } else if (s.kind === "escort" && !w.flags.has("chariotEscort")) {
    w.flags.add("chariotEscort");
    const h = person(w, s.ward);
    w.toast("🛡️", `A war chariot rolls out to guard ${h?.name ?? "our people"} working out in dangerous country.`, c.x, c.y);
  } else if (s.kind === "patrol" && !w.flags.has("chariotPatrol")) {
    w.flags.add("chariotPatrol");
    w.toast("🛡️", `The war chariots patrol outside the walls with a security team of ${PATROL_CREW} each (guards first), taking turns in shifts. The rest of the tribe keeps working.`, c.x, c.y);
  }
}
