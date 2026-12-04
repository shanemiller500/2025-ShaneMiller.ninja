/* ------------------------------------------------------------------ */
/*  War trikes for the chariots: a team of full-grown, fully trained   */
/*  Triceratops, one in the traces of each war chariot that hasn't got */
/*  one, each with a driver of its own (a Dino Rider team).            */
/*                                                                     */
/*  The driver goes wherever their chariot goes: they're the first     */
/*  aboard whenever it rolls out (chariotDuty.ts ranks them first),    */
/*  and while their trike is harnessed they don't try to climb on it   */
/*  and ride it off (riders.ts leaves a harnessed partner be).         */
/* ------------------------------------------------------------------ */
import { addDino, setState } from "./dinos";
import { lessonPlan } from "./riders";
import { workOf } from "./workDinos";
import type { Chariot, Dino, Human } from "./types";
import type { World } from "./world";

/** How many come at once. */
export const WAR_TRIKES = 6;

/** The driver of this chariot (the person bonded to the trike in its traces), if any. */
export function driverOf(w: World, c: Chariot): Human | null {
  if (!c.trike) return null;
  const d = w.dinoById(c.trike) ?? w.dinos.find((x) => x.id === c.trike);
  const id = d?.work?.partner;
  if (!id) return null;
  return w.humans.find((h) => h.id === id && h.partner === d!.id && !h.captive && !h.stranger) ?? null;
}

/** Everything it can learn, learned: riding, heavy hauling, scouting where it can, and battle. */
function fullyTrain(d: Dino) {
  const work = workOf(d);
  for (const l of lessonPlan(d)) {
    if (l === "war") d.warTraining = 1;
    else work.skills[l] = 1;
  }
  d.warTraining = 1;
  work.auto = false;
  work.focus = null;
  // ironhide, in metal war armour: really hard to kill (dinos.ts IRONHIDE)
  d.ironhide = true;
  d.warArmor = 2;
  d.health = Math.max(d.health, 1);
}

/** The war trikes there are now: grown, tame, fully battle-trained Triceratops (alive). */
export const warTrikes = (w: World) => w.dinos.filter((d) => d.species === "trike" && d.owner && (d.ironhide || (d.warTraining ?? 0) >= 1) && d.health > 0 && d.growth >= 0.9);

/**
 * Every war chariot gets an ironhide war trike in its traces: one standing about is harnessed (its rider climbs down
 * first), and an ordinary trike pulling a chariot makes way for one. Returns how many were put in.
 */
export function harnessWarTrikes(w: World): number {
  let n = 0;
  for (const c of w.colony.chariots) {
    const cur = c.trike ? w.dinos.find((d) => d.id === c.trike && d.health > 0) : undefined;
    if (cur?.ironhide) continue;
    const d = w.dinos.find((x) => x.ironhide && x.owner && x.health > 0.3 && !x.chariot && !x.under && x.species === "trike");
    if (!d) break;
    if (d.rider) {
      const r = w.humans.find((h) => h.id === d.rider);
      if (r) {
        r.riding = 0;
        r.z = 0;
      }
      d.rider = 0;
    }
    if (cur) {
      // the plain trike steps out of the traces
      cur.chariot = undefined;
      setState(cur, "idle", cur.x, cur.y + 40);
      cur.y += 40;
    }
    d.chariot = c.id;
    c.trike = d.id;
    d.x = c.x + c.dir * 70;
    d.y = c.y + 2;
    d.dir = c.dir;
    setState(d, "idle", d.x, d.y);
    n++;
  }
  return n;
}

/**
 * Make it six: every war trike there is gets ironhide + armour, new ones come to make up WAR_TRIKES, each goes into the
 * traces of a chariot without a trike, and every one of them gets a driver of its own. Returns a line for the toast.
 */
export function topUpWarTrikes(w: World, n = WAR_TRIKES): string {
  const have = warTrikes(w);
  for (const d of have) fullyTrain(d);
  const added: Dino[] = [];
  for (let k = have.length; k < n; k++) {
    const d = addDino(w, "trike", w.camp.x + 120 + (k % 3) * 70, w.camp.y + 140 + Math.floor(k / 3) * 60, { owner: true, tame: 1, growth: 1, age: 600, health: 1, hunger: 0.1, thirst: 0.1, homeX: w.camp.x + 160, homeY: w.camp.y + 160 });
    d.herd = 0;
    fullyTrain(d);
    setState(d, "idle", d.x, d.y);
    added.push(d);
  }
  const team = [...have, ...added];
  // into the traces: every chariot gets one (an ordinary trike pulling it makes way)
  harnessWarTrikes(w);
  // a driver each
  const named: string[] = [];
  for (const d of team) {
    const cur = d.work?.partner ? w.humans.find((h) => h.id === d.work!.partner && h.partner === d.id) : null;
    if (cur) {
      named.push(`${cur.name} + ${d.name}`);
      continue;
    }
    const h = drivers(w, d, 1)[0];
    if (!h) continue;
    const work = workOf(d);
    work.partner = h.id;
    work.missionAt = 0;
    h.partner = d.id;
    named.push(`${h.name} + ${d.name}`);
  }
  w.celebrate("War trikes!");
  const hitched = team.filter((d) => d.chariot).length;
  return `${n} ironhide war Triceratops, fully trained, in metal war armour and really hard to kill${added.length ? ` (${added.length} new)` : ""}: ${hitched} in the chariots' traces${hitched < team.length ? `, ${team.length - hitched} ready for the next chariot` : ""}. Drivers: ${named.length ? named.join(", ") : "nobody free yet"}.`;
}

let driverT = 0;
/**
 * Every few seconds: a war trike (fully battle-trained) in a chariot's traces with nobody to drive it - a spare that
 * waited at camp and has now been harnessed, or one whose driver died - gets a driver of its own.
 */
export function warTrikesTick(w: World, dt: number) {
  driverT -= dt;
  if (driverT > 0) return;
  driverT = 3;
  // a chariot without a war trike in its traces gets one that's standing about (or being ridden)
  harnessWarTrikes(w);
  for (const d of w.dinos) {
    // every ironhide war trike has a person of its own (one in the traces is its chariot's driver)
    if (!d.ironhide || !d.owner || d.health <= 0) continue;
    if (d.work?.partner && w.humans.some((h) => h.id === d.work!.partner && h.partner === d.id && !h.captive && !h.stranger)) continue;
    const c = w.colony.chariots.find((x) => x.trike === d.id) ?? d;
    const h = drivers(w, c, 1)[0];
    if (!h) return;
    const work = workOf(d);
    work.partner = h.id;
    work.missionAt = 0;
    h.partner = d.id;
    w.toast("🦏", `${h.name} takes the reins of ${d.name}, the war trike.`);
  }
}

/** Who drives: grown-ups not already paired with an animal, fighters first, the closest to the chariot. */
function drivers(w: World, near: { x: number; y: number }, n: number): Human[] {
  const rank = (h: Human) => {
    const r = w.tribe.roleOf(h);
    return r === "guard" ? 0 : r === "hunter" || r === "dragonSlayer" ? 1 : r === "builder" || r === "gatherer" ? 3 : r === "trainer" ? 5 : 2;
  };
  return w.humans
    .filter((h) => !h.child && !h.stranger && !h.captive && !h.under && h.state !== "down" && !h.partner && !w.dragons.owned.some((dr) => dr.partner === h.id))
    .sort((a, b) => rank(a) - rank(b) || Math.hypot(a.x - near.x, a.y - near.y) - Math.hypot(b.x - near.x, b.y - near.y))
    .slice(0, n);
}

/**
 * Bring in WAR_TRIKES full-grown, fully trained Triceratops, each harnessed to a war chariot that hasn't got one
 * (any over wait by the camp and are harnessed as soon as another chariot rolls out), and give each a driver.
 * Returns a line for the toast.
 */
export function bringWarTrikes(w: World, n = WAR_TRIKES): string {
  const col = w.colony;
  const empty = col.chariots.filter((c) => !c.trike || !w.dinos.some((d) => d.id === c.trike && d.health > 0));
  const people = drivers(w, empty[0] ?? { x: w.camp.x, y: w.camp.y }, Math.min(n, empty.length));
  const made: { d: Dino; h: Human | null; c: Chariot | null }[] = [];
  for (let k = 0; k < n; k++) {
    const c = empty[k] ?? null;
    const x = c ? c.x + c.dir * 70 : w.camp.x + 120 + (k % 3) * 70;
    const y = c ? c.y + 2 : w.camp.y + 140 + Math.floor(k / 3) * 60;
    const d = addDino(w, "trike", x, y, { owner: true, tame: 1, growth: 1, age: 600, health: 1, hunger: 0.1, thirst: 0.1, homeX: w.camp.x + 160, homeY: w.camp.y + 160 });
    d.herd = 0;
    d.dir = c?.dir ?? 1;
    fullyTrain(d);
    if (c) {
      if (c.trike) c.trike = 0;
      d.chariot = c.id;
      c.trike = d.id;
      d.rider = 0;
    }
    setState(d, "idle", d.x, d.y);
    // its driver: a Dino Rider team
    // (only for one in the traces: a spare left with a rider would be ridden off and never harnessed)
    const h = c ? people[k] ?? null : null;
    if (h) {
      const work = workOf(d);
      work.partner = h.id;
      work.missionAt = 0;
      h.partner = d.id;
    }
    made.push({ d, h, c });
  }
  if ("unlocked" in w && w.unlocked instanceof Set) (w.unlocked as Set<string>).add("trike");
  const hitched = made.filter((m) => m.c).length;
  const named = made.filter((m) => m.h).map((m) => `${m.h!.name} + ${m.d.name}`);
  w.celebrate("War trikes!");
  w.sfx("roar", made[0]?.d.x ?? w.camp.x, made[0]?.d.y ?? w.camp.y, 0.7, 0.8);
  const spare = n - hitched;
  return `${n} full-grown, fully trained war Triceratops! ${hitched ? `${hitched} harnessed to the war chariot${hitched === 1 ? "" : "s"}` : "No chariot was free"}${spare ? `; ${spare} wait at the camp for the next chariot to roll out` : ""}. Drivers: ${named.length ? named.join(", ") : "nobody free to drive"}.`;
}
