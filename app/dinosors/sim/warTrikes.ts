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
  for (const c of w.colony.chariots) {
    if (!c.trike || driverOf(w, c)) continue;
    const d = w.dinos.find((x) => x.id === c.trike && x.health > 0);
    if (!d || d.species !== "trike" || (d.warTraining ?? 0) < 1 || !d.owner) continue;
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
