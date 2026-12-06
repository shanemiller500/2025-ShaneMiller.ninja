/* ------------------------------------------------------------------ */
/*  Ages: the long road from a cave camp to a realm.                   */
/*                                                                     */
/*  Camp → Village → Town → Realm. Each step has a handful of          */
/*  milestones, all read from what the world already keeps count of    */
/*  (the camp's size, people, buildings, defences, metal, the Deep,    */
/*  research, neighbours, dragons): no points to grind. Meet every     */
/*  milestone of the next Age and the tribe enters it: a headline, a   */
/*  festival, a sticker, and one more of the chief's requests at once. */
/*                                                                     */
/*  The camp's own size ladder (CAMP_LEVELS: Cave Camp … Stone Town)   */
/*  stays as it is: it's one of the milestones here.                   */
/*                                                                     */
/*  An old save with no Age yet catches up quietly on its first look   */
/*  (no pile of festivals for things done long ago).                   */
/* ------------------------------------------------------------------ */
import { CAMP_LEVELS } from "../data/facts";
import { headline } from "./headlines";
import { ourPeople } from "./morale";
import type { BuildingKind } from "./types";
import type { World } from "./world";

export interface AgeDef {
  id: "camp" | "village" | "town" | "realm";
  name: string;
  icon: string;
  /** what it means for the player */
  blurb: string;
  /** chief's requests open at once in this Age */
  requests: number;
}

export const AGES: AgeDef[] = [
  { id: "camp", name: "Age of the Camp", icon: "🔥", blurb: "A handful of people round a fire, and a whole world outside the cave.", requests: 1 },
  { id: "village", name: "Age of the Village", icon: "🛖", blurb: "Farms, a workshop and neighbours: the tribe has put down roots.", requests: 2 },
  { id: "town", name: "Age of the Town", icon: "🏰", blurb: "Walls, metal and friends abroad: a town that can stand its ground.", requests: 3 },
  { id: "realm", name: "Age of the Realm", icon: "👑", blurb: "Great ideas, alliances and dragons: the tribe has become a realm.", requests: 3 },
];

export interface Milestone {
  id: string;
  icon: string;
  text: string;
  /** how far along: have / need (done when have >= need) */
  check: (w: World) => { have: number; need: number };
}

const built = (w: World, kind: BuildingKind) => w.colony.buildings.filter((b) => b.kind === kind && b.built >= 1 && b.hp > 0).length;
const defences = (w: World) => w.tribe.towers.filter((t) => t.stage >= 3 && t.hp > 0).length + w.colony.scorpions.filter((s) => s.built >= 1).length;
/** feet dug down into the Deep (a row is ~6 ft) */
const deepFeet = (w: World) => w.mine.stats.deepest * 6;
const met = (w: World) => Array.from(w.diplomacy.known).filter((id) => id !== "us");
const bestWith = (w: World, ok: (s: string) => boolean) => met(w).filter((id) => ok(w.diplomacy.status("us", id))).length;
const lvl = (n: number) => (w: World) => ({ have: Math.min(n, w.tribe.level), need: n });
const count = (need: number, f: (w: World) => number) => (w: World) => ({ have: Math.min(need, f(w)), need });

/** Milestones to enter AGES[i] (index 1..3). */
export const MILESTONES: Record<number, Milestone[]> = {
  1: [
    { id: "v-camp", icon: CAMP_LEVELS[1].icon, text: `Grow the camp into a ${CAMP_LEVELS[1].name}`, check: lvl(1) },
    { id: "v-people", icon: "🧑‍🤝‍🧑", text: "10 people in the tribe", check: count(10, (w) => ourPeople(w).length) },
    { id: "v-farm", icon: "🌾", text: "Plant a farm", check: count(1, (w) => w.tribe.farms.length) },
    { id: "v-workshop", icon: "🛠️", text: "Build a workshop", check: count(1, (w) => built(w, "workshop")) },
    { id: "v-meet", icon: "🧭", text: "Meet a neighbouring people", check: count(1, (w) => met(w).length) },
  ],
  2: [
    { id: "t-camp", icon: CAMP_LEVELS[2].icon, text: `Grow the camp into a ${CAMP_LEVELS[2].name}`, check: lvl(2) },
    { id: "t-people", icon: "🧑‍🤝‍🧑", text: "16 people in the tribe", check: count(16, (w) => ourPeople(w).length) },
    { id: "t-defence", icon: "🗼", text: "3 finished towers or Scorpions", check: count(3, defences) },
    { id: "t-smith", icon: "⚒️", text: "Build a blacksmith (metal tools + weapons)", check: count(1, (w) => built(w, "blacksmith")) },
    { id: "t-deep", icon: "⛏️", text: "Dig 60 ft down into the Deep", check: count(60, deepFeet) },
    { id: "t-friend", icon: "🤝", text: "Be on friendly terms with a neighbour", check: count(1, (w) => bestWith(w, (s) => s === "Friendly" || s === "Allied")) },
  ],
  3: [
    { id: "r-camp", icon: CAMP_LEVELS[3].icon, text: `Grow the camp into a ${CAMP_LEVELS[3].name}`, check: lvl(3) },
    { id: "r-people", icon: "🧑‍🤝‍🧑", text: "24 people in the tribe", check: count(24, (w) => ourPeople(w).length) },
    { id: "r-ideas", icon: "📜", text: "Study 5 great ideas (Civilization)", check: count(5, (w) => w.civ.done.size) },
    { id: "r-ally", icon: "🛡️", text: "Form an alliance", check: count(1, (w) => bestWith(w, (s) => s === "Allied")) },
    { id: "r-dragon", icon: "🐉", text: "Raise a dragon of our own", check: count(1, (w) => w.dragons.owned.length) },
    { id: "r-deep", icon: "💎", text: "Reach 300 ft down in the Deep", check: count(300, deepFeet) },
  ],
};

export interface AgesSave {
  age: number;
}

export class Ages {
  age = 0;
  /** false until the first look (an old save catches up quietly then) */
  private looked = false;
  private t = 0;

  def() {
    return AGES[this.age];
  }
  next(): AgeDef | null {
    return AGES[this.age + 1] ?? null;
  }
  /** The next Age's milestones, with progress (empty in the last Age). */
  progress(w: World) {
    return (MILESTONES[this.age + 1] ?? []).map((m) => {
      const p = m.check(w);
      return { id: m.id, icon: m.icon, text: m.text, have: p.have, need: p.need, done: p.have >= p.need };
    });
  }

  update(w: World, dt: number) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 3;
    const quiet = !this.looked;
    this.looked = true;
    // (one Age at a time, except on the quiet first look)
    for (let guard = 0; guard < AGES.length; guard++) {
      const ms = MILESTONES[this.age + 1];
      if (!ms || !ms.every((m) => {
        const p = m.check(w);
        return p.have >= p.need;
      })) return;
      this.age++;
      if (!quiet) {
        this.advanced(w);
        return;
      }
    }
  }

  private advanced(w: World) {
    const a = this.def();
    headline(w, a.icon, `A new age! The tribe enters the ${a.name}. ${a.blurb}`, w.camp.x, w.camp.y);
    w.celebrate(`${a.name}!`);
    w.discover(`age-${a.id}`, w.camp.x, w.camp.y);
    w.purpose.morale.bump("A new age", a.icon, 10, 900);
    w.purpose.festival.request(w, `The ${a.name}`, a.icon);
  }

  serialize(): AgesSave {
    return { age: this.age };
  }
  load(s: AgesSave | undefined) {
    if (!s) return;
    this.age = Math.max(0, Math.min(AGES.length - 1, Math.floor(s.age ?? 0)));
    // a saved Age was already looked at: anything met since the save is news
    this.looked = true;
  }
}
