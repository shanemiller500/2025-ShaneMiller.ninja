/* ------------------------------------------------------------------ */
/*  The Sky Stone: the long road to the end of an age.                 */
/*                                                                     */
/*  The Sky Eye mystery (mysteries.ts) ends with the watchers seeing a */
/*  stone in the sky. From there the player decides:                   */
/*    • "Begin preparing": a countdown in game days (longer with a     */
/*      Grand Observatory). Daily news, and a checklist of what helps: */
/*      a shelter from the sky (Deep shelter / charged Resonance       */
/*      shield, the Great Work extinction.ts already uses to save      */
/*      people), food stored, strong homes, allies called (diplomacy:  */
/*      friends send food + stone, once), the observatory.             */
/*    • "Let it pass": the watchers were wrong about its path; nothing */
/*      falls. (Never forced on anyone.)                               */
/*  On the day, at noon, the existing asteroid strike runs             */
/*  (extinction.trigger "asteroid", on its own dice): the same omen,   */
/*  shower, impact, shelters and shield. After it, the survival result */
/*  is kept and a new age begins: news, a shard for the Trophy Hall,   */
/*  a lift to morale, a festival for those who made it.                */
/*                                                                     */
/*  Saved inside the optional `discovery` block.                       */
/* ------------------------------------------------------------------ */
import { SHIELD_HOLD } from "../data/civ";
import { shelterDone } from "./build";
import type { NationId } from "./diplomacy";
import { GREAT_WORK } from "./greatWorks";
import { headline } from "./headlines";
import { makeRng } from "./rng";
import type { World } from "./world";

export type SkyStonePhase = "none" | "seen" | "countdown" | "falling" | "after" | "passed";

export const SKY_STONE = {
  /** game days from "begin preparing" to the strike (+3 with the Grand Observatory) */
  days: 6,
  /** the strike's hour on the day */
  hour: 12,
  /** "call allies": each friendly / allied neighbour (at most this many) sends this much */
  allies: 5,
  allyFood: 8,
  allyStone: 8,
  allyTrust: 5,
  /** food per person stored to count as "ready" */
  foodEach: 8,
  /** share of homes at this tier or better (3 = timber house) */
  homeTier: 3,
  homeShare: 0.5,
} as const;

export interface SkyStoneResult {
  day: number;
  peopleBefore: number;
  peopleLost: number;
  sheltered: number;
  shieldHeld: boolean;
  buildingsLost: number;
  /** 0..5 readiness ticks at the strike */
  ready: number;
}

export interface SkyStoneSave {
  phase: SkyStonePhase;
  seenDay?: number;
  impactDay?: number;
  allies?: boolean;
  told?: number;
  result?: SkyStoneResult | null;
  readyAtStrike?: number;
}

export interface ReadyItem {
  id: "shelter" | "food" | "homes" | "allies" | "observatory";
  icon: string;
  label: string;
  ok: boolean;
  detail: string;
}

export class SkyStone {
  phase: SkyStonePhase = "none";
  seenDay = 0;
  impactDay = 0;
  allies = false;
  /** the last day the countdown news went out */
  told = -1;
  result: SkyStoneResult | null = null;
  readyAtStrike = 0;
  private t = 0;

  /** The watchers have seen it (the Sky Eye mystery's last step). */
  reveal(w: World) {
    if (this.phase !== "none") return;
    this.phase = "seen";
    this.seenDay = w.day;
    w.discover("skyStoneSeen");
    headline(w, "☄️", "THE SKY STONE: the watchers are sure now: a great stone is coming out of the sky. Open the Trophy Hall's Sky page to decide what the tribe does.", undefined, undefined, undefined, "skystone-seen");
  }

  /** Days left (fractional), while counting down. */
  daysLeft(w: World) {
    if (this.phase !== "countdown") return 0;
    return Math.max(0, this.impactDay - w.day + (SKY_STONE.hour - w.time) / 24);
  }

  begin(w: World): string {
    if (this.phase !== "seen") return "There's nothing to prepare for right now.";
    const days = SKY_STONE.days + (w.discovery.greatWorks.has(w, "observatory") ? GREAT_WORK.stoneDays : 0);
    this.phase = "countdown";
    this.impactDay = w.day + days;
    this.told = w.day;
    headline(w, "⏳", `The tribe begins to PREPARE: the Sky Stone will fall in ${days} days. Shelter, food, strong homes, friends: every one of them will count.`, undefined, undefined, undefined, "skystone-begin");
    w.purpose.morale.bump("Preparing together", "⏳", 3, 600);
    return `Preparing: the Sky Stone falls in ${days} days.`;
  }

  /** Let it go by (the watchers' sums were wrong; it misses). Only before it falls. */
  callOff(w: World): string {
    if (this.phase !== "seen" && this.phase !== "countdown") return "It can't be called off now.";
    this.phase = "passed";
    headline(w, "🌠", "The watchers worked it out again: the Sky Stone will MISS. It slides past, a bright streak, and is gone.", undefined, undefined, undefined, "skystone-passed");
    return "The Sky Stone passes by.";
  }

  /** Friendly and allied neighbours send food + stone, once. */
  callAllies(w: World): string {
    if (this.phase !== "countdown") return "Begin preparing first.";
    if (this.allies) return "The allies have already been called.";
    const d = w.diplomacy;
    const friends = Array.from(d.known as Set<NationId>)
      .filter((id) => d.location(w, id) && (d.status("us", id) === "Friendly" || d.status("us", id) === "Allied"))
      .slice(0, SKY_STONE.allies);
    if (!friends.length) return "No neighbour is friendly enough to help yet (trade, gifts and peace make friends).";
    this.allies = true;
    for (const id of friends) d.change(w, "us", id, SKY_STONE.allyTrust, "Stood with us against the Sky Stone");
    w.camp.stock.cooked += SKY_STONE.allyFood * friends.length;
    w.camp.stock.stone += SKY_STONE.allyStone * friends.length;
    const names = friends.map((id) => d.name(w, id)).join(", ");
    headline(w, "🤝", `Our friends answer the call! ${names} send${friends.length === 1 ? "s" : ""} food and stone for the shelters.`, undefined, undefined, undefined, "skystone-allies");
    return `${friends.length} neighbour${friends.length === 1 ? "" : "s"} sent help.`;
  }

  /** What helps when the sky falls, and whether it's done. */
  readiness(w: World): ReadyItem[] {
    const gw = w.discovery.greatWorks;
    const people = w.humans.filter((h) => !h.stranger && !h.captive && !h.under).length || 1;
    const food = w.tribe.foodTotal(w);
    const homes = w.shelters.filter(shelterDone);
    const strong = homes.filter((s) => s.tier >= SKY_STONE.homeTier).length;
    const shieldBuilt = w.colony.buildings.some((b) => b.kind === "resShield" && b.built >= 1 && b.hp > 0);
    const deepBuilt = w.colony.buildings.some((b) => b.kind === "shelterDeep" && b.built >= 1 && b.hp > 0);
    const charged = shieldBuilt && w.civ.energy >= SHIELD_HOLD;
    return [
      { id: "shelter", icon: "🕳️", label: "A shelter from the sky", ok: deepBuilt || charged,
        detail: deepBuilt ? "The Deep shelter is dug." : shieldBuilt ? `The shield needs ${SHIELD_HOLD} energy (it has ${Math.floor(w.civ.energy)}).` : "Dig a Deep shelter or raise a Resonance shield (Civilization)." },
      { id: "food", icon: "🍖", label: "Food stored", ok: food >= people * SKY_STONE.foodEach, detail: `${Math.floor(food)} of ${people * SKY_STONE.foodEach} (${SKY_STONE.foodEach} each)` },
      { id: "homes", icon: "🏠", label: "Strong homes", ok: homes.length > 0 && strong >= homes.length * SKY_STONE.homeShare, detail: `${strong} of ${homes.length} homes are timber or stone (half will do)` },
      { id: "allies", icon: "🤝", label: "Allies called", ok: this.allies, detail: this.allies ? "Friends sent food and stone." : "Call friendly neighbours for help (once)." },
      { id: "observatory", icon: "🔭", label: "Grand Observatory", ok: gw.has(w, "observatory"), detail: "More warning: 3 extra days to prepare." },
    ];
  }

  update(w: World, dt: number) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 1;
    if (this.phase === "countdown") return this.countdown(w);
    if (this.phase === "falling") return this.falling(w);
  }

  private countdown(w: World) {
    if (w.day > this.told) {
      this.told = w.day;
      const left = this.impactDay - w.day;
      const missing = this.readiness(w).filter((r) => !r.ok && r.id !== "observatory").map((r) => r.label.toLowerCase());
      if (left > 0) headline(w, "☄️", `The Sky Stone is ${left === 1 ? "ONE day" : `${left} days`} away${left === 1 ? ": it falls tomorrow at noon" : ", bigger in the sky every night"}.${missing.length ? ` Still to do: ${missing.join(", ")}.` : " The tribe is as ready as it can be."}`, undefined, undefined, undefined, `skystone-day-${left}`);
    }
    if (w.day < this.impactDay || (w.day === this.impactDay && w.time < SKY_STONE.hour)) return;
    if (w.extinction.active) return;
    // the strike: the existing asteroid, on our own dice (so the world's dice don't shift)
    const keep = w.rng;
    w.rng = makeRng((w.seed ^ 0x5717) + this.impactDay * 7919);
    let ok = false;
    try {
      ok = w.extinction.trigger(w, "asteroid");
    } finally {
      w.rng = keep;
    }
    if (!ok) return;
    this.readyAtStrike = this.readiness(w).filter((r) => r.ok).length;
    this.phase = "falling";
  }

  private falling(w: World) {
    const ext = w.extinction;
    if (ext.active) return;
    const s = ext.stats;
    this.result = {
      day: w.day,
      peopleBefore: s?.peopleBefore ?? 0,
      peopleLost: s?.peopleLost ?? 0,
      sheltered: s?.sheltered ?? 0,
      shieldHeld: !!s?.shieldHeld,
      buildingsLost: s?.buildingsLost ?? 0,
      ready: this.readyAtStrike,
    };
    this.phase = "after";
    const lived = Math.max(0, this.result.peopleBefore - this.result.peopleLost);
    w.discovery.museum.add(w, "wonder:skyStoneShard", "wonder", "A shard of the Sky Stone", "☄️");
    if (lived > 0) {
      w.discover("skyStoneSurvived");
      w.purpose.morale.bump("We lived through the Sky Stone", "🌅", 10, 900);
      w.purpose.festival.request(w, "We survived the Sky Stone", "🌅");
    }
    headline(w, "🌅", lived > 0
      ? `A NEW AGE: the Sky Stone fell and ${lived} of ${this.result.peopleBefore} lived through it${this.result.sheltered ? ` (${this.result.sheltered} safe in the shelter)` : ""}. A shard of it goes to the Trophy Hall.`
      : "The Sky Stone fell, and the age ended with it.", undefined, undefined, undefined, "skystone-after");
  }

  serialize(): SkyStoneSave | undefined {
    if (this.phase === "none") return undefined;
    return { phase: this.phase, seenDay: this.seenDay, impactDay: this.impactDay, allies: this.allies, told: this.told, result: this.result, readyAtStrike: this.readyAtStrike };
  }
  load(s: SkyStoneSave | undefined) {
    this.phase = "none";
    this.seenDay = 0;
    this.impactDay = 0;
    this.allies = false;
    this.told = -1;
    this.result = null;
    this.readyAtStrike = 0;
    if (!s) return;
    const phases: SkyStonePhase[] = ["none", "seen", "countdown", "falling", "after", "passed"];
    this.phase = phases.includes(s.phase) ? s.phase : "none";
    this.seenDay = s.seenDay ?? 0;
    this.impactDay = s.impactDay ?? 0;
    this.allies = !!s.allies;
    this.told = s.told ?? -1;
    this.result = s.result ?? null;
    this.readyAtStrike = s.readyAtStrike ?? 0;
  }
}
