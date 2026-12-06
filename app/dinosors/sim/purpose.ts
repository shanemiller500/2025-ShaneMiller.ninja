/* ------------------------------------------------------------------ */
/*  Purpose: what keeps the tribe (and the player) going.              */
/*                                                                     */
/*  Holds the pieces that give the settlement a heartbeat and a road   */
/*  ahead: morale (morale.ts), festivals (festival.ts), the Ages        */
/*  (ages.ts), the chief's requests (requests.ts) and the heroes        */
/*  (heroes.ts). Saved together as one optional block: a save from      */
/*  before they existed loads with everything at its start.            */
/*                                                                     */
/*  Also watches a few counts the world keeps (the camp's size, raids  */
/*  won, the pyramid's stages, alliances, dragons brought down) and    */
/*  asks for a festival when one goes up, so the code that makes those */
/*  moments needs no hook.                                             */
/* ------------------------------------------------------------------ */
import { CAMP_LEVELS } from "../data/facts";
import { Ages, type AgesSave } from "./ages";
import { Festivals, type FestivalSave } from "./festival";
import { Heroes, type HeroesSave } from "./heroes";
import { Morale, type MoraleSave } from "./morale";
import { Requests, type RequestsSave } from "./requests";
import type { World } from "./world";

export interface PurposeSave {
  morale?: MoraleSave;
  festival?: FestivalSave;
  ages?: AgesSave;
  requests?: RequestsSave;
  heroes?: HeroesSave;
  watch?: Partial<Watched>;
}

interface Watched {
  level: number;
  raids: number;
  pyramid: number;
  allies: number;
  dragons: number;
}

export class Purpose {
  morale = new Morale();
  festival = new Festivals();
  ages = new Ages();
  requests = new Requests();
  heroes = new Heroes();
  /** last seen counts (null: not looked yet; the first look only takes note) */
  private seen: Watched | null = null;
  private t = 0;
  /** dragons we brought down (dragons.ts fall: counted here, it isn't kept anywhere else) */
  dragonsDown = 0;

  update(w: World, dt: number) {
    this.morale.update(w, dt);
    this.festival.update(w, dt);
    this.ages.update(w, dt);
    this.requests.update(w, dt);
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 2;
    this.watch(w);
  }

  private counts(w: World): Watched {
    const pyramid = w.colony.buildings.filter((b) => b.kind === "pyramid").reduce((m, b) => Math.max(m, (b.stage ?? 0) + (b.built >= 1 ? 1 : 0)), 0);
    const allies = Array.from(w.diplomacy.known).filter((id) => id !== "us" && w.diplomacy.relation("us", id).allied).length;
    return { level: w.tribe.level, raids: w.tribe.raidsWon, pyramid, allies, dragons: this.dragonsDown };
  }

  /** Something big just happened? Ask for a festival. */
  private watch(w: World) {
    const now = this.counts(w);
    const was = this.seen;
    this.seen = now;
    if (!was) return;
    const party = (why: string, icon: string) => this.festival.request(w, why, icon);
    if (now.level > was.level) party(`The camp grew into a ${CAMP_LEVELS[now.level]?.name ?? "bigger camp"}`, CAMP_LEVELS[now.level]?.icon ?? "🏘️");
    // (raids are routine once the camp's grown: every 5th one won is worth a party; each still lifts morale)
    const fifth = Math.floor(now.raids / 5);
    if (fifth > Math.floor(was.raids / 5)) party(`Our ${fifth * 5}th raid beaten off`, "🛡️");
    if (now.pyramid > was.pyramid) party("A stage of the pyramid finished", "🔺");
    if (now.allies > was.allies) party("A new alliance", "🤝");
    if (now.dragons > was.dragons) party("A dragon brought down", "🐉");
  }

  serialize(): PurposeSave {
    return {
      morale: this.morale.serialize(),
      festival: this.festival.serialize(),
      ages: this.ages.serialize(),
      requests: this.requests.serialize(),
      heroes: this.heroes.serialize(),
      ...(this.seen ? { watch: { ...this.seen } } : {}),
    };
  }

  /** After the world's people + buildings are loaded (World.deserialize). */
  load(w: World, s: PurposeSave | undefined) {
    if (!s) return;
    this.morale.load(s.morale);
    this.festival.load(s.festival);
    this.ages.load(s.ages);
    this.requests.load(s.requests, w);
    this.heroes.load(s.heroes, w);
    this.dragonsDown = s.watch?.dragons ?? 0;
    const c = this.counts(w);
    // anything that changed while the game was closed isn't news
    this.seen = s.watch ? { ...c, ...Object.fromEntries(Object.entries(s.watch).filter(([, v]) => Number.isFinite(v))) } as Watched : null;
  }
}
