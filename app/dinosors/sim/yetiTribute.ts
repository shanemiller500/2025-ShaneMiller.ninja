/* ------------------------------------------------------------------ */
/*  Tribute to the Yeti clan: the people we hand over (yetiClan.ts).   */
/*                                                                     */
/*  When the warlord's envoy comes to our gates we can bow and pay in  */
/*  gold, send workers, or refuse. Workers sent go with the envoy, up  */
/*  the mountain to the castle, dressed from then on in white yeti     */
/*  fur: they quarry and haul stone for the clan by day (and polish    */
/*  its gold once it's finished), sleep inside its walls by night, and */
/*  the Yetis feed them and leave them be. They're the clan's now:     */
/*  they don't work for us or eat our food.                            */
/* ------------------------------------------------------------------ */
import { go } from "./humans";
import type { Human } from "./types";
import type { World } from "./world";
import { castleSite, thrallBlock, yetiCastle } from "./yetiClan";

/** White yeti-fur clothes. */
export const THRALL_FUR = "#eef2f6";
const QUARRY_R = 220;
const WORK = 4;
/** A worker who can't find the way up gets there anyway after this long (out of sight). */
const LOST_AFTER = 240;

type Job = { kind: "quarry"; x: number; y: number; at: number } | { kind: "carry" } | { kind: "polish"; x: number; y: number; at: number };
const jobs = new WeakMap<Human, Job>();
const since = new WeakMap<Human, number>();

export const isThrall = (h: Pick<Human, "yetiThrall">) => !!h.yetiThrall;

/** Who can be handed over: grown-ups with nothing special to them (no dragon, no partner, not away or hurt). */
export function canGive(w: World) {
  return w.humans.filter((h) => !h.child && !h.stranger && !h.captive && !h.under && !h.hung && !h.yetiHeld && !h.dragon && !h.partner && !h.riding && !h.chariot && !h.wagon && h.state !== "down" && h.hp > 0.5);
}

/** Hand `n` of our people over to the clan (the least needed first): they walk away with the envoy. */
export function giveWorkers(w: World, n: number, x: number, y: number): Human[] {
  const rank = (h: Human) => {
    const r = w.tribe.roleOf(h);
    return (r === "gatherer" || r === "auto" ? 0 : r === "farmer" || r === "cook" ? 1 : r === "builder" ? 2 : 3) + h.id / 1e9;
  };
  const list = canGive(w).sort((a, b) => rank(a) - rank(b) || Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).slice(0, n);
  for (const h of list) {
    h.yetiThrall = true;
    h.stranger = true;
    h.fur = THRALL_FUR;
    h.role = "auto";
    h.taskId = 0;
    h.order = null;
    h.carry = null;
    h.home = 0;
    h.level = 0;
    h.think = 0;
    since.set(h, w.elapsed);
    go(h, "walk", x, y);
  }
  return list;
}

/** A worker of the clan's day (from humans.think, before anything else). */
export function thrallThink(w: World, h: Human) {
  // the Yetis feed them; nobody else's work is theirs
  h.hunger = Math.min(h.hunger, 0.3);
  h.stranger = true;
  const site = castleSite(w);
  if (!site) {
    go(h, "idle", h.x, h.y);
    return;
  }
  const gate = { x: site.x, y: site.y + 70 };
  const far = Math.hypot(h.x - gate.x, h.y - gate.y) > 320;
  if (far) {
    jobs.delete(h);
    // (lost on the mountain too long: they turn up at the castle, out of sight)
    const t0 = since.get(h) ?? w.elapsed;
    if (!since.has(h)) since.set(h, w.elapsed);
    if (w.elapsed - t0 > LOST_AFTER && !w.inView(h.x, h.y, 100)) {
      h.x = gate.x + ((h.id % 5) - 2) * 18;
      h.y = gate.y + 20;
    }
    if (h.state !== "walk" || Math.hypot(h.tx - gate.x, h.ty - gate.y) > 30) go(h, "walk", gate.x, gate.y + 10);
    return;
  }
  since.set(h, w.elapsed);
  // night: inside the walls
  if (w.daylight < 0.22) {
    jobs.delete(h);
    const bed = { x: site.x - 70 + (h.id % 4) * 20, y: site.y - 4 };
    if (Math.hypot(h.x - bed.x, h.y - bed.y) > 12) go(h, "walk", bed.x, bed.y);
    else if (h.state !== "sleep") go(h, "sleep", h.x, h.y);
    return;
  }
  const castle = yetiCastle(w);
  const job = jobs.get(h);
  if (job?.kind === "carry") {
    const drop = { x: site.x + ((h.id % 5) - 2) * 26, y: site.y + 26 };
    if (Math.hypot(h.x - drop.x, h.y - drop.y) < 20) {
      jobs.delete(h);
      thrallBlock(w);
      go(h, "idle", h.x, h.y);
    } else go(h, "carry", drop.x, drop.y);
    return;
  }
  if (job) {
    if (Math.hypot(h.x - job.x, h.y - job.y) > 12) {
      go(h, "walk", job.x, job.y);
      return;
    }
    if (!job.at) job.at = w.elapsed;
    if (h.state !== (job.kind === "quarry" ? "gather" : "build")) go(h, job.kind === "quarry" ? "gather" : "build", h.x, h.y);
    if (w.elapsed - job.at < WORK) return;
    if (job.kind === "quarry") jobs.set(h, { kind: "carry" });
    else jobs.delete(h);
    return;
  }
  // a finished castle: they polish its gold + sweep its snow; else quarry stone for it
  if (castle && castle.built >= 1) {
    const a = (h.id * 1.3 + w.elapsed * 0.02) % (Math.PI * 2);
    jobs.set(h, { kind: "polish", x: site.x + Math.cos(a) * 150, y: site.y + 40 + Math.abs(Math.sin(a)) * 20, at: 0 });
    return;
  }
  const a = h.id * 2.1 + w.elapsed * 0.01;
  const x = site.x + Math.cos(a) * QUARRY_R;
  const y = site.y + 40 + Math.sin(a) * QUARRY_R * 0.5;
  jobs.set(h, { kind: "quarry", x: w.nav.passable("human", x, y) ? x : gate.x + 60, y: w.nav.passable("human", x, y) ? y : gate.y + 30, at: 0 });
}

/** Thralls carrying stone (for the art: a block on the shoulder). */
export const thrallCarrying = (h: Human) => jobs.get(h)?.kind === "carry";
