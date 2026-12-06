/* ------------------------------------------------------------------ */
/*  The Trophy Hall: what the tribe has found, won and dug up.         */
/*                                                                     */
/*  Every find is kept in the collection as it happens, whether there  */
/*  is a hall to show it in yet or not: fossils (from bone beds, the   */
/*  Deep, and the old bones of animals that died of age, picked up by  */
/*  whoever walks past), artifacts, the skulls of alphas, the trophies */
/*  of legendary beasts (legends.ts), dragon remains, and once the     */
/*  hall stands, one of each rare stone from the stores (a pearl, a    */
/*  crystal, a meteorite, a diamond). The beasts in the zoo count as   */
/*  live attractions.                                                  */
/*                                                                     */
/*  Fossils come in sets. A finished set helps research for good       */
/*  (+5% each), puts a skeleton up in the hall, and the first one      */
/*  hints at a mystery (a hook for later).                             */
/*                                                                     */
/*  A finished Trophy Hall lifts morale, and visiting caravans tip     */
/*  for the sight (diplomacy.ts). museumValue() is there for anything  */
/*  that wants to know how grand the tribe's collection is.            */
/*                                                                     */
/*  No dice: what was found and where comes from the code that found   */
/*  it. Saved as part of the optional `discovery` block.               */
/* ------------------------------------------------------------------ */
import { sp } from "../data/species";
import { GREAT_WORK } from "./greatWorks";
import { headline } from "./headlines";
import { LM } from "./terrain";
import { TILE, type Building, type Resource, type SpeciesId } from "./types";
import type { World } from "./world";
import { zooBeasts } from "./zoo";

export type PieceCat = "fossil" | "deep" | "artifact" | "alpha" | "legend" | "dragon" | "gem" | "wonder";

export const PIECE_CATS: Record<PieceCat, { name: string; icon: string; first: number; more: number }> = {
  /** what the mysteries turn up (mysteries.ts, skyLore.ts) */
  wonder: { name: "Wonders", icon: "✨", first: 25, more: 0 },
  legend: { name: "Legends", icon: "🌟", first: 30, more: 0 },
  alpha: { name: "Alpha skulls", icon: "💀", first: 8, more: 2 },
  dragon: { name: "Dragon remains", icon: "🐉", first: 15, more: 4 },
  fossil: { name: "Fossils", icon: "🦴", first: 3, more: 1 },
  deep: { name: "From the Deep", icon: "⛏️", first: 3, more: 1 },
  artifact: { name: "Artifacts", icon: "🏺", first: 6, more: 2 },
  gem: { name: "Rare stones", icon: "💎", first: 4, more: 0 },
};

/** The rare stones the hall puts on show (one of each, from the stores), what each is worth, and how many the stores keep back. */
export const GEMS: { r: Resource; name: string; icon: string; value: number; keep: number }[] = [
  { r: "pearl", name: "A sea pearl", icon: "🫧", value: 4, keep: 1 },
  { r: "crystal", name: "A cave crystal", icon: "🔮", value: 4, keep: 1 },
  { r: "meteorite", name: "A fallen star (meteorite)", icon: "☄️", value: 8, keep: 1 },
  { r: "diamond", name: "A raw diamond", icon: "💎", value: 10, keep: 2 },
];

/** The fossil sets. Members are species (fossil:<species>) or finds from the Deep (deep:<name>). */
export const FOSSIL_SETS: { id: string; name: string; icon: string; members: string[] }[] = [
  { id: "hunters", name: "The Great Hunters", icon: "🦖", members: ["fossil:trex", "fossil:raptor", "fossil:allo", "fossil:carno"] },
  { id: "armour", name: "Horns & Plates", icon: "🦕", members: ["fossil:trike", "fossil:stego", "fossil:ankylo", "fossil:pachy"] },
  { id: "giants", name: "The Gentle Giants", icon: "🦒", members: ["fossil:brachio", "fossil:apato", "fossil:para", "fossil:iguano"] },
  { id: "wings", name: "Wings & Fins", icon: "🪽", members: ["fossil:ptera", "fossil:dimorpho", "fossil:spino", "fossil:dilo"] },
  { id: "deep", name: "The Deep Record", icon: "⛏️", members: ["deep:dinosaur tooth", "deep:fossilized fern", "deep:prehistoric fish", "deep:ancient footprint", "deep:skull fragment"] },
];
/** What a bone bed gives (one of these, on the digger's dice: the same one roll as before). */
export const BED_FOSSILS: SpeciesId[] = ["trex", "raptor", "allo", "carno", "trike", "stego", "ankylo", "pachy", "brachio", "apato", "para", "iguano", "ptera", "dimorpho", "spino", "dilo"];

export const MUSEUM = {
  /** seconds between looks (fossils lying about, stones for the cases, the hall opening) */
  every: 3,
  /** how close someone of ours walks to an old fossil to pick it up (px) */
  pickup: 60,
  /** a finished fossil set: research bonus, worth to the hall, research points now */
  setResearch: 0.05,
  setValue: 15,
  setRp: 20,
  /** a caged beast in the zoo is worth this much to the visitors */
  zooValue: 10,
  /** the hall's morale lift: 1 + value / this, at most moraleMax */
  moralePer: 40,
  moraleMax: 4,
  /** caravan tip: value / this gold, at most tipMax */
  tipPer: 20,
  tipMax: 10,
} as const;

export interface PieceRec {
  cat: PieceCat;
  name: string;
  icon: string;
  /** how many of it the tribe has */
  n: number;
  /** the day the first was found */
  day: number;
  note?: string;
}
/** Something the finds point at (a hook for the mysteries: a "?" on the map). */
export interface Teaser {
  id: string;
  icon: string;
  name: string;
  text: string;
  x: number;
  y: number;
}
export interface MuseumSave {
  pieces: [string, PieceRec][];
  sets: string[];
  teasers: Teaser[];
  opened: boolean;
}

export class Museum {
  pieces = new Map<string, PieceRec>();
  /** finished fossil sets (ids) */
  sets = new Set<string>();
  teasers: Teaser[] = [];
  /** the hall has opened (its first opening is news) */
  opened = false;
  private t = 0;

  /** A find for the collection. True = the first of its kind. */
  add(w: World, key: string, cat: PieceCat, name: string, icon: string, note?: string) {
    const p = this.pieces.get(key);
    if (p) {
      p.n++;
      return false;
    }
    this.pieces.set(key, { cat, name, icon, n: 1, day: w.day, ...(note ? { note } : {}) });
    if (cat === "fossil" || cat === "deep") this.checkSets(w);
    return true;
  }
  has(key: string) {
    return this.pieces.has(key);
  }

  /** A finished fossil set: a skeleton for the hall, a help to research, and (the first) a hint of something more. */
  private checkSets(w: World) {
    for (const s of FOSSIL_SETS) {
      if (this.sets.has(s.id) || !s.members.every((m) => this.pieces.has(m))) continue;
      this.sets.add(s.id);
      headline(w, s.icon, `Fossil set complete: ${s.name}! The skeleton goes up in the Trophy Hall, and the researchers learn from it (research +${Math.round(MUSEUM.setResearch * 100)}% for good).`, w.camp.x, w.camp.y, undefined, `set-${s.id}`);
      w.civ.addRp(w, MUSEUM.setRp);
      w.purpose.morale.bump("A fossil set complete", "🦴", 4, 300);
      w.discover("fossilSet", w.camp.x, w.camp.y);
      if (!this.teasers.some((t) => t.id === "giantBones")) {
        const x = LM.fossil.x * TILE;
        const y = LM.fossil.y * TILE;
        this.teasers.push({ id: "giantBones", icon: "❓", name: "Giant Bones?", text: "Laid side by side, the bones don't add up: one is far too big for any animal the tribe has seen. The old bone bed in the dry lands might know more.", x, y });
        w.flags.add("mystery:giantBones");
        w.toast("❓", "The researchers are puzzled: one bone is far too big for any animal they know. Something points to the old bone bed (marked on the map).", x, y);
      }
    }
  }

  /** The finished Trophy Hall (null until one stands). */
  hall(w: World): Building | null {
    return w.colony.buildings.find((b) => b.kind === "museum" && b.built >= 1 && b.hp > 0) ?? null;
  }

  /** How grand the collection is (finds, sets, and the zoo's live beasts). */
  value(w: World) {
    let v = 0;
    this.pieces.forEach((p, key) => {
      const c = PIECE_CATS[p.cat];
      const first = p.cat === "gem" ? GEMS.find((g) => `gem:${g.r}` === key)?.value ?? c.first : p.cat === "legend" && p.note === "alive" ? c.first + 10 : c.first;
      v += first + Math.min(first * 2, (p.n - 1) * c.more);
    });
    v += this.sets.size * MUSEUM.setValue;
    v += zooBeasts(w).length * MUSEUM.zooValue;
    // the Hall of Wonders (a Great Work) shows it all off: worth a quarter more
    return w.discovery.greatWorks.has(w, "wonderHall") ? Math.round(v * GREAT_WORK.wonderMul) : v;
  }

  /** Research help from the finished fossil sets (civ.ts addRp). */
  researchMul() {
    return 1 + this.sets.size * MUSEUM.setResearch;
  }

  update(w: World, dt: number) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = MUSEUM.every;
    this.pickUpFossils(w);
    const hall = this.hall(w);
    if (!hall) return;
    if (!this.opened) {
      this.opened = true;
      w.discover("museum", hall.x, hall.y);
      headline(w, "🏛️", `The Trophy Hall is open! ${this.pieces.size ? `${this.pieces.size} finds go on show.` : "Its cases wait for fossils, artifacts and trophies."} Caravans will come to see it.`, hall.x, hall.y);
      w.purpose.festival.request(w, "The Trophy Hall opened", "🏛️");
    }
    // one of each rare stone goes in the cases (the stores keep enough back to use)
    for (const g of GEMS) {
      if (this.pieces.has(`gem:${g.r}`) || (w.camp.stock[g.r] ?? 0) <= g.keep) continue;
      w.camp.stock[g.r] -= 1;
      this.add(w, `gem:${g.r}`, "gem", g.name, g.icon);
      w.toast(g.icon, `${g.name} went into the Trophy Hall's cases.`, hall.x, hall.y);
    }
  }

  /** Old bones of animals that died of age, lying about: whoever of ours walks past brings them in. */
  private pickUpFossils(w: World) {
    const bones = w.items.filter((it) => it.kind === "fossil" && it.species && !it.claimed);
    if (!bones.length) return;
    for (const it of bones) {
      const by = w.humans.find((h) => !h.stranger && !h.captive && !h.under && Math.abs(h.x - it.x) < MUSEUM.pickup && Math.abs(h.y - it.y) < MUSEUM.pickup);
      if (!by) continue;
      w.removeItem(it);
      addFossil(w, it.species!, it.x, it.y, `${by.name} picked it up`);
    }
  }

  serialize(): MuseumSave {
    return { pieces: Array.from(this.pieces.entries()), sets: Array.from(this.sets), teasers: this.teasers.slice(), opened: this.opened };
  }
  load(s: MuseumSave | undefined) {
    this.pieces.clear();
    this.sets.clear();
    this.teasers = [];
    this.opened = false;
    if (!s) return;
    for (const [k, p] of s.pieces ?? []) if (typeof k === "string" && p && p.cat in PIECE_CATS && Number.isFinite(p.n)) this.pieces.set(k, { ...p });
    for (const id of s.sets ?? []) if (FOSSIL_SETS.some((x) => x.id === id)) this.sets.add(id);
    this.teasers = (s.teasers ?? []).filter((t) => t && Number.isFinite(t.x) && Number.isFinite(t.y)).slice(0, 12);
    this.opened = !!s.opened;
  }
}

/** A fossil of an animal for the collection (and a word about it, the first time). */
export function addFossil(w: World, species: SpeciesId, x?: number, y?: number, how?: string) {
  const nick = sp(species).nick;
  const first = w.discovery.museum.add(w, `fossil:${species}`, "fossil", `${nick} fossil`, "🦴");
  if (first) w.toast("🦴", `A ${nick} fossil for the Trophy Hall${how ? ` (${how})` : ""}!${setHint(w, `fossil:${species}`)}`, x, y);
  return first;
}

/** A find from the Deep (miners.ts): its name, cracked or whole. */
export function addDeepFind(w: World, name: string, cracked: boolean) {
  return w.discovery.museum.add(w, `deep:${name}`, "deep", name, "🦴", cracked ? "cracked" : undefined);
}

/** An artifact (a bone-bed relic or one from the Deep). */
export function addArtifact(w: World, name: string, icon: string, cracked = false) {
  const clean = name.replace(/^(a|an) /, "");
  return w.discovery.museum.add(w, `artifact:${clean}`, "artifact", clean.charAt(0).toUpperCase() + clean.slice(1), icon, cracked ? "cracked" : undefined);
}

/** "2 of 4 Great Hunters" for a toast. */
function setHint(w: World, key: string) {
  const s = FOSSIL_SETS.find((x) => x.members.includes(key));
  if (!s || w.discovery.museum.sets.has(s.id)) return "";
  const have = s.members.filter((m) => w.discovery.museum.has(m)).length;
  return ` (${have} of ${s.members.length} for the ${s.name} set)`;
}

/** The hall's lift to morale (morale.ts steadyFactors), or none without a hall. */
export function museumFactors(w: World) {
  const m = w.discovery.museum;
  if (!m.hall(w)) return [];
  const v = m.value(w);
  const wonders = w.discovery.greatWorks.has(w, "wonderHall");
  const max = MUSEUM.moraleMax + (wonders ? GREAT_WORK.wonderMorale : 0);
  const out = [{ why: `The ${wonders ? "Hall of Wonders" : "Trophy Hall"} (${v} worth seeing)`, icon: wonders ? "✨" : "🏛️", amt: Math.min(max, 1 + Math.floor(v / MUSEUM.moralePer)) }];
  return out;
}

/** What a visiting caravan leaves for the sight of the hall (diplomacy.ts). */
export function museumTip(w: World) {
  const m = w.discovery.museum;
  if (!m.hall(w)) return 0;
  const max = MUSEUM.tipMax * (w.discovery.greatWorks.has(w, "wonderHall") ? GREAT_WORK.wonderTips : 1);
  return Math.min(max, Math.floor(m.value(w) / MUSEUM.tipPer));
}
