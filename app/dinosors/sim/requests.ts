/* ------------------------------------------------------------------ */
/*  The chief's requests: small, optional goals from what's going on.  */
/*                                                                     */
/*  Winter coming (or the sky watchers foreseeing a cold snap or a     */
/*  drought) → stock up food, firewood, hides. Damaged walls → mend    */
/*  them. People without beds → build homes. A neighbour short of      */
/*  something today (their market) → gather some for them. And now     */
/*  and then: one more tower or Scorpion, a few more pieces of gear.   */
/*                                                                     */
/*  One request at a time in the Age of the Camp, two in the Village,  */
/*  three from the Town on (ages.ts). Done: a little gold and a lift   */
/*  in morale (and the neighbour's goodwill, for theirs). Ignored:     */
/*  nothing happens; after a couple of days the chief lets it go.      */
/*                                                                     */
/*  Requests are picked with their own dice (never the world's), so    */
/*  they don't shift anything else that's random.                      */
/* ------------------------------------------------------------------ */
import { RES_INFO } from "../data/colony";
import { headline } from "./headlines";
import { ourPeople } from "./morale";
import { makeRng } from "./rng";
import { season } from "./seasons";
import type { NationId } from "./diplomacy";
import { TILE, type Resource } from "./types";
import type { World } from "./world";

export type RequestKind = "food" | "wood" | "hides" | "repair" | "beds" | "defence" | "gear" | "want";

export interface ChiefRequest {
  id: number;
  kind: RequestKind;
  icon: string;
  text: string;
  /** progress is measured against this (stock / counts) */
  need: number;
  /** where it started from (counts that only go up: defences, gear) */
  base: number;
  /** a good to hand over (a neighbour's request) */
  good?: Resource;
  faction?: NationId;
  /** sim seconds when the chief lets it go */
  until: number;
  gold: number;
  /** where to look (📍) */
  x?: number;
  y?: number;
}

export interface RequestsSave {
  list: ChiefRequest[];
  made: number;
  done: number;
  nextAt: number;
}

export const REQUESTS = {
  /** seconds before the first request, and between new ones */
  first: 40,
  gap: 60,
  /** seconds a request stays open (about two game days) */
  lasts: 840,
  /** morale for doing one, and for how long */
  morale: 6,
  moraleFor: 420,
} as const;

const wallMax = (kind: string) => (kind === "stone" ? 300 : 110);
const damagedWalls = (w: World) => w.tribe.walls.filter((x) => x.built >= 1 && x.hp < wallMax(x.kind)).length;
const defences = (w: World) => w.tribe.towers.filter((t) => t.stage >= 3 && t.hp > 0).length + w.colony.scorpions.filter((s) => s.built >= 1).length;
const gearCount = (w: World) => Object.values(w.colony.armory).reduce((s, n) => s + (n ?? 0), 0);
const coldAhead = (w: World) => w.almanac.events.some((e) => e.state === 0 && e.told >= 1 && !e.phantom && (e.kind === "coldSnap" || e.kind === "drought"));

export class Requests {
  list: ChiefRequest[] = [];
  /** how many have been made (seeds the dice for the next one) */
  made = 0;
  done = 0;
  nextAt: number = REQUESTS.first;
  private t = 0;

  /** How far along it is: have / need. */
  progress(w: World, r: ChiefRequest): { have: number; need: number } {
    const stock = w.camp.stock;
    switch (r.kind) {
      case "food":
        return { have: Math.floor(w.tribe.foodTotal(w)), need: r.need };
      case "wood":
      case "hides":
      case "want":
        return { have: Math.floor(stock[r.good!] ?? 0), need: r.need };
      case "repair":
        return { have: Math.max(0, r.need - damagedWalls(w)), need: r.need };
      case "beds":
        return { have: Math.min(w.tribe.capacity(w), r.need), need: r.need };
      case "defence":
        return { have: defences(w) - r.base, need: r.need };
      case "gear":
        return { have: Math.max(0, gearCount(w) - r.base), need: r.need };
    }
  }

  update(w: World, dt: number) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 2;
    if (!ourPeople(w).length) return;
    for (const r of [...this.list]) {
      const p = this.progress(w, r);
      if (p.have >= p.need) this.complete(w, r);
      else if (w.elapsed >= r.until) {
        this.list = this.list.filter((x) => x !== r);
        w.toast("🗒️", `The chief let one go: "${r.text}". No harm done.`);
      }
    }
    const slots = w.purpose.ages.def().requests;
    if (this.list.length < slots && w.elapsed >= this.nextAt) {
      const r = this.make(w);
      this.nextAt = w.elapsed + REQUESTS.gap;
      if (r) {
        this.list.push(r);
        w.toast(r.icon, `The chief asks: ${r.text}`, r.x, r.y);
      }
    }
  }

  private complete(w: World, r: ChiefRequest) {
    this.list = this.list.filter((x) => x !== r);
    this.done++;
    w.camp.stock.gold += r.gold;
    w.purpose.morale.bump("Doing what the chief asked", "🗒️", REQUESTS.morale, REQUESTS.moraleFor);
    if (r.kind === "want" && r.good && r.faction) {
      // the goods go out to them
      const sent = r.need - r.base;
      w.camp.stock[r.good] = Math.max(0, (w.camp.stock[r.good] ?? 0) - sent);
      w.diplomacy.change(w, "us", r.faction, 8, `We sent them the ${RES_INFO[r.good].name.toLowerCase()} they needed`);
      headline(w, "🤝", `Request done! ${sent} ${RES_INFO[r.good].name.toLowerCase()} went to the ${w.diplomacy.name(w, r.faction)}: they won't forget it. (+${r.gold} gold)`, r.x, r.y);
    } else {
      w.toast("✅", `Request done: ${r.text} (+${r.gold} gold, spirits up)`, r.x, r.y);
    }
    // a little sooner to the next one after doing one
    this.nextAt = Math.min(this.nextAt, w.elapsed + REQUESTS.gap / 2);
  }

  /** A fitting request for right now (or null if nothing fits). */
  make(w: World): ChiefRequest | null {
    const rng = makeRng((w.seed ^ 0x51ef) + this.made * 7919);
    const options = candidates(w).filter((c) => !this.list.some((r) => r.kind === c.kind));
    if (!options.length) return null;
    // weighted pick
    const total = options.reduce((s, c) => s + c.weight, 0);
    let roll = rng() * total;
    const c = options.find((o) => (roll -= o.weight) < 0) ?? options[options.length - 1];
    this.made++;
    return { ...c.req, id: this.made, kind: c.kind, until: w.elapsed + REQUESTS.lasts };
  }

  serialize(): RequestsSave {
    return { list: this.list.map((r) => ({ ...r })), made: this.made, done: this.done, nextAt: Math.round(this.nextAt) };
  }
  load(s: RequestsSave | undefined, w: World) {
    if (!s) return;
    this.list = (s.list ?? []).filter((r) => r && typeof r.kind === "string" && Number.isFinite(r.need)).slice(0, 3);
    this.made = s.made ?? 0;
    this.done = s.done ?? 0;
    this.nextAt = Number.isFinite(s.nextAt) ? s.nextAt : w.elapsed + REQUESTS.first;
  }
}

type Candidate = { kind: RequestKind; weight: number; req: Omit<ChiefRequest, "id" | "kind" | "until"> };

/** Everything the chief might reasonably ask for right now. */
function candidates(w: World): Candidate[] {
  const out: Candidate[] = [];
  const people = ourPeople(w).length;
  const stock = w.camp.stock;
  const s = season(w).id;
  const cold = s === "autumn" || s === "winter" || coldAhead(w);
  const at = { x: w.camp.x, y: w.camp.y };
  // food before hard times
  const food = Math.floor(w.tribe.foodTotal(w));
  if (cold || food < people * 3) {
    const why = coldAhead(w) ? "before the hard days the sky watchers foresee" : s === "autumn" ? "before winter" : s === "winter" ? "to see us through the winter" : "so nobody goes hungry";
    out.push({ kind: "food", weight: food < people * 3 ? 4 : 3, req: { icon: "🍖", text: `Stock ${food + Math.max(15, people * 2)} food ${why}`, need: food + Math.max(15, people * 2), base: food, gold: 3, ...at } });
  }
  if (cold) {
    const wood = Math.floor(stock.wood ?? 0);
    out.push({ kind: "wood", weight: 2, req: { icon: "🪵", text: `Pile up ${wood + 20} wood for the fires`, need: wood + 20, base: wood, good: "wood", gold: 2, ...at } });
    const hide = Math.floor(stock.hide ?? 0);
    out.push({ kind: "hides", weight: 1.5, req: { icon: "🧥", text: `Gather ${hide + 8} hides for warm clothes`, need: hide + 8, base: hide, good: "hide", gold: 3, ...at } });
  }
  // mend the walls
  const broken = damagedWalls(w);
  if (broken > 0) {
    const wall = w.tribe.walls.find((x) => x.built >= 1 && x.hp < wallMax(x.kind));
    out.push({ kind: "repair", weight: 3, req: { icon: "🧱", text: `Mend the damaged walls (${broken})`, need: broken, base: 0, gold: 3, ...(wall ? { x: (wall.tx + 0.5) * TILE, y: (wall.ty + 0.5) * TILE } : at) } });
  }
  // beds for everyone
  const beds = w.tribe.capacity(w);
  if (people > beds) out.push({ kind: "beds", weight: 3, req: { icon: "🛖", text: `Build homes: beds for all ${people} people`, need: people, base: beds, gold: 4, ...at } });
  // one more tower or Scorpion, once the camp is a village
  if (w.tribe.level >= 1) out.push({ kind: "defence", weight: 1, req: { icon: "🗼", text: "Build one more tower or Scorpion", need: 1, base: defences(w), gold: 4, ...at } });
  // a few more pieces of gear, once there's somewhere to make them
  if (w.colony.buildings.some((b) => (b.kind === "blacksmith" || b.kind === "workshop") && b.built >= 1)) out.push({ kind: "gear", weight: 1, req: { icon: "🛡️", text: "Make 3 more pieces of gear (weapons, shields, armour, kit)", need: 3, base: gearCount(w), gold: 4, ...at } });
  // a neighbour short of something today
  const friends = Array.from(w.diplomacy.known).filter((id) => id !== "us" && !w.diplomacy.hostile("us", id));
  for (const id of friends.slice(0, 6)) {
    const want = w.diplomacy.market(w, id).want;
    if (want.startsWith("gear:") || !(want in RES_INFO)) continue;
    const good = want as Resource;
    const dear = (w.diplomacy.value(id, good) ?? 1) >= 8;
    const n = dear ? 3 : 10;
    const have = Math.floor(stock[good] ?? 0);
    const loc = w.diplomacy.location(w, id);
    out.push({ kind: "want", weight: 1.2, req: { icon: "🤝", text: `The ${w.diplomacy.name(w, id)} are short of ${RES_INFO[good].name.toLowerCase()}: gather ${n} more to send them`, need: have + n, base: have, good, faction: id, gold: dear ? 6 : 5, ...(loc ? { x: loc.x, y: loc.y } : at) } });
    break;
  }
  return out;
}
