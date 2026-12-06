/* ------------------------------------------------------------------ */
/*  Great Works: a few huge things a tribe builds once, late on.       */
/*                                                                     */
/*  Only three, each on top of a system that's already there:          */
/*    • the Grand Observatory (sky.ts, skyLore.ts, skyStone.ts): the   */
/*      watchers learn twice as fast, read the deep sky a level        */
/*      sooner, and see the Sky Stone days earlier                     */
/*    • the Hall of Wonders (museum.ts): the Trophy Hall's great new   */
/*      wing, the collection worth a quarter more, a bigger lift to    */
/*      morale, bigger caravan tips, and room for the giant skeleton   */
/*    • the Sky Stone's shelter: the Deep shelter (Old Ways) or the    */
/*      Resonance shield, already in the game: the Great Work that     */
/*      decides who lives if the sky falls (extinction.ts)             */
/*  Each new one can only be built once its time has come (canPlace    */
/*  asks greatWorkBlock), and only one of each.                        */
/* ------------------------------------------------------------------ */
import { BUILDINGS } from "../data/colony";
import { headline } from "./headlines";
import type { BuildingKind } from "./types";
import type { World } from "./world";

export type GreatWorkId = "observatory" | "wonderHall" | "skyShelter";

export interface GreatWorkDef {
  id: GreatWorkId;
  name: string;
  icon: string;
  /** what it does, once built */
  gift: string;
}

export const GREAT_WORKS: GreatWorkDef[] = [
  { id: "observatory", name: "Grand Observatory", icon: "🔭", gift: "Sky watchers learn twice as fast, read the deep sky one level sooner, and would see a Sky Stone 3 days earlier." },
  { id: "wonderHall", name: "Hall of Wonders", icon: "🏛️", gift: "The collection is worth a quarter more; the Trophy Hall lifts morale more and caravans tip twice as much. The giant skeleton stands here." },
  { id: "skyShelter", name: "Shelter from the sky", icon: "🕳️", gift: "The Deep shelter (Old Ways) or the Resonance shield: when the sky falls, the people inside have a chance." },
];

export const GREAT_WORK = {
  /** the watchers' level (sky.ts) before an observatory can be built */
  observatorySky: 4,
  /** what the collection must be worth before the Hall of Wonders */
  wonderValue: 100,
  /** the Hall of Wonders: collection worth, morale cap added, tip cap times */
  wonderMul: 1.25,
  wonderMorale: 3,
  wonderTips: 2,
  /** the observatory: sky knowledge per second times, Sky Stone warning days added */
  skyGain: 2,
  stoneDays: 3,
} as const;

const finished = (w: World, kind: BuildingKind) => w.colony.buildings.some((b) => b.kind === kind && b.built >= 1 && b.hp > 0);

export class GreatWorks {
  private t = 0;
  /** the ones already announced (re-derived on load: built ones don't announce twice) */
  private told = new Set<GreatWorkId>();
  private primed = false;

  /** Every few seconds: news + a sticker when one is finished. */
  update(w: World, dt: number) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 3;
    for (const g of GREAT_WORKS) {
      if (g.id === "skyShelter" || this.told.has(g.id) || !this.has(w, g.id)) continue;
      this.told.add(g.id);
      if (!this.primed) continue;
      const b = w.colony.buildings.find((o) => o.kind === g.id);
      w.discover(g.id, b?.x, b?.y);
      headline(w, g.icon, `A GREAT WORK: the ${g.name} is finished! ${g.gift}`, b?.x, b?.y, undefined, `greatwork-${g.id}`);
      w.purpose.morale.bump(`The ${g.name}`, g.icon, 6, 900);
      w.purpose.festival.request(w, `The ${g.name} is finished`, g.icon);
    }
    this.primed = true;
  }

  /** Built (and standing)? */
  has(w: World, id: GreatWorkId) {
    if (id === "skyShelter") return finished(w, "shelterDeep") || finished(w, "resShield");
    return finished(w, id);
  }

  /** For the panel: each one, whether it's built, being built, or what it still needs. */
  view(w: World) {
    return GREAT_WORKS.map((g) => {
      const kinds: BuildingKind[] = g.id === "skyShelter" ? ["shelterDeep", "resShield"] : [g.id];
      const site = w.colony.buildings.find((b) => kinds.includes(b.kind));
      const built = this.has(w, g.id);
      const why = built ? null : g.id === "skyShelter" ? shelterNeed(w) : greatWorkBlock(w, g.id);
      return { ...g, built, progress: site ? Math.min(1, site.built) : 0, x: site?.x, y: site?.y, why, cost: g.id === "skyShelter" ? null : BUILDINGS[g.id].cost };
    });
  }
}

/** Why this Great Work can't be placed right now (null = it can). colony.canPlace asks. */
export function greatWorkBlock(w: World, kind: BuildingKind): string | null {
  if (kind !== "observatory" && kind !== "wonderHall") return null;
  if (w.colony.buildings.some((b) => b.kind === kind)) return `There's already a ${BUILDINGS[kind].name}: it's a Great Work, one of a kind.`;
  if (kind === "observatory" && w.sky.level() < GREAT_WORK.observatorySky) return `The sky watchers must reach "Season reckoning" first (they learn on clear nights).`;
  if (kind === "wonderHall") {
    const m = w.discovery.museum;
    if (!m.hall(w)) return "Build the Trophy Hall first: this is its great new wing.";
    if (m.value(w) < GREAT_WORK.wonderValue) return `The collection must be worth ${GREAT_WORK.wonderValue} first (it's worth ${m.value(w)}).`;
  }
  return null;
}

function shelterNeed(w: World) {
  if (w.civ.path === "resonance") return "Research and build the Resonance shield (Civilization), and keep it charged.";
  if (w.civ.path === "traditional") return "Research the Deep shelter and dig it (Civilization).";
  return "Choose a path at the humming chamber first: the Old Ways dig a Deep shelter, the Resonance raises a shield.";
}
