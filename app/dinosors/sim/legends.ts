/* ------------------------------------------------------------------ */
/*  Legendary beasts: five named animals the whole land talks about.   */
/*                                                                     */
/*  One at a time. First a rumour (a wide circle on the map where it's */
/*  said to roam), then tracks once someone of ours gets near (a       */
/*  smaller circle), then a sighting (it's on the map, tap to see it). */
/*  Then it's up to the player: fight it (pick people, tap it), take   */
/*  it alive for the zoo (capture nets + a free enclosure: worn down,  */
/*  it's netted and dragged home), or (Old Scarhorn, a plant-eater)    */
/*  tame it, which takes patience.                                     */
/*                                                                     */
/*  Each is built on what's already in the world: the White Tyrant is  */
/*  the peaks' own Snow Rex and Ashback the lava lands' Magma Rex, made */
/*  alphas; the other three are alphas that come to their haunts. A    */
/*  legend overcome gives a trophy for the Trophy Hall (museum.ts), a  */
/*  hero's name to whoever did it (heroes.ts), word that spreads to    */
/*  the neighbours, a festival, and a lasting gift of its own. One     */
/*  that isn't dealt with in six days slips away, and may come back.   */
/*                                                                     */
/*  Its own dice (makeRng from the seed and a count), never w.rng: the */
/*  animal is even made on them (the world's dice swapped out for it). */
/* ------------------------------------------------------------------ */
import { sp } from "../data/species";
import { addDino, findSpawnSpot, setState, emote } from "./dinos";
import { creditDeed, heroName } from "./heroes";
import { headline } from "./headlines";
import { peaceAt } from "./hotSprings";
import { P } from "./particles";
import { hash2, makeRng, type Rng } from "./rng";
import { EAST_CAVES, LM } from "./terrain";
import { MAP_W, TILE, type Dino, type Human, type SpeciesId } from "./types";
import type { World } from "./world";
import { CAPTURE_AT, cageBeast, captureBlock, freeZoo, netBeast, pen } from "./zoo";

export type LegendId = "whiteTyrant" | "oldScarhorn" | "blackfang" | "ashback" | "deepjaw";
export type LegendHow = "slain" | "captured" | "tamed";

export interface LegendDef {
  id: LegendId;
  name: string;
  icon: string;
  species: SpeciesId;
  /** the land already has one of these: it becomes the legend (else one comes to its haunt) */
  adopt?: boolean;
  /** where it's said to roam */
  region: string;
  rumour: string;
  /** what goes in the Trophy Hall */
  trophy: string;
  /** a plant-eater: it can be tamed */
  tame?: boolean;
  /** its lasting gift, once overcome (any way) */
  gift: string;
}

export const LEGENDS: LegendDef[] = [
  { id: "whiteTyrant", name: "The White Tyrant", icon: "🦖", species: "snowRex", adopt: true, region: "the high snows of the Great Peaks", rumour: "Monks and hunters whisper of the White Tyrant: a Snow Rex bigger than any other, white as the snowfields it rules.", trophy: "white pelt", gift: "Its pelt hangs in the hall: our fighters hold their nerve a little longer." },
  { id: "oldScarhorn", name: "Old Scarhorn", icon: "🦕", species: "trike", tame: true, region: "the open grasslands", rumour: "Herders tell of Old Scarhorn: an ancient Triceratops, scarred from a hundred fights, who has never let anyone near.", trophy: "great horn", gift: "A living legend: the proudest mount (or trophy) in the land lifts the tribe's spirits." },
  { id: "blackfang", name: "Blackfang", icon: "🐊", species: "allo", region: "the dark western forest", rumour: "Woodcutters won't go deep in the forest any more: they say Blackfang hunts there, an Allosaurus with teeth like black glass.", trophy: "black fang", gift: "Spear tips set with its teeth: all our fighters hit 8% harder." },
  { id: "ashback", name: "Ashback", icon: "🌋", species: "magmaRex", adopt: true, region: "the lava lands", rumour: "Travellers from the burnt lands speak of Ashback: a Magma Rex whose back is grey with ash, older than the volcano itself.", trophy: "ash scales", gift: "Its fire-proof scales line the forge: the workshop and blacksmith work 25% faster." },
  { id: "deepjaw", name: "Deepjaw", icon: "🕳️", species: "carno", region: "the caves", rumour: "Something lives in the caves, the miners say. They call it Deepjaw, a Carnotaurus that waits in the dark mouths of the rock.", trophy: "great jaw", gift: "Its jaw hangs over the mine: our miners dig 15% faster." },
];
export const LEGEND_BY_ID = Object.fromEntries(LEGENDS.map((l) => [l.id, l])) as Record<LegendId, LegendDef>;

export const LEGEND = {
  /** first day a rumour can come, and how many of ours there must be */
  firstDay: 3,
  /** a new world (or an old save meeting legends for the first time) settles in this long (s) before the first rumour */
  settle: 600,
  people: 6,
  /** seconds between legends (after one is dealt with / after one slips away) */
  gap: 630,
  gapEscaped: 900,
  /** seconds a legend stays before it slips away (6 days at normal speed) */
  stays: 2520,
  /** how close someone of ours must get to find its tracks / see it (px) */
  tracks: 1100,
  sight: 560,
  /** the circles on the map: rumour, tracks (px) */
  rumourR: 1400,
  tracksR: 600,
  /** how much bigger + tougher than its kind (on top of being an alpha) */
  size: 1.25,
  tough: 1.6,
  /** taming a legend takes this share of the usual trust per snack */
  tameMul: 0.35,
  /** dragging a netted legend home (px/s), and how long it waits for someone to drag it */
  haul: 55,
  alone: 15,
  /** the neighbours hear of it */
  word: 4,
  morale: 8,
} as const;

export interface LegendHunt {
  id: LegendId;
  phase: "rumour" | "tracks" | "sighted";
  dino: number;
  since: number;
  /** the circle on the map (rumour + tracks) */
  cx: number;
  cy: number;
  r: number;
  /** netted, being dragged home to the zoo */
  haul?: boolean;
  alone?: number;
}
export interface LegendDone {
  how: LegendHow;
  day: number;
  by?: string;
}
export interface LegendsSave {
  hunt: LegendHunt | null;
  done: Partial<Record<LegendId, LegendDone>>;
  escaped: Partial<Record<LegendId, number>>;
  /** w.elapsed when the next rumour may come */
  nextAt: number;
  made: number;
  capture: boolean;
}

const ours = (h: Human) => !h.stranger && !h.captive && !h.under && !h.hung && !h.yetiHeld && !h.yetiThrall;

export class Legends {
  hunt: LegendHunt | null = null;
  done: Partial<Record<LegendId, LegendDone>> = {};
  /** how often each has slipped away */
  escaped: Partial<Record<LegendId, number>> = {};
  /** w.elapsed when the next rumour may come */
  nextAt: number = LEGEND.settle;
  /** legends begun (the dice for the next one come from this) */
  made = 0;
  /** worn down with nets + a free enclosure: take it alive (true) or finish it (false) */
  capture = true;
  private t = 0;

  /** Its lasting gift is the tribe's. */
  has(id: LegendId) {
    return !!this.done[id];
  }
  /** The legend being hunted (the animal), if it's still about. */
  beast(w: World): Dino | null {
    return this.hunt ? dinoOf(w, this.hunt.dino) : null;
  }
  isLegend(w: World, d: Dino) {
    return !!this.hunt && this.hunt.dino === d.id;
  }

  update(w: World, dt: number) {
    if (this.hunt?.haul) this.haulTick(w, dt);
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 1;
    if (!this.hunt) {
      if (w.elapsed >= this.nextAt) this.maybeBegin(w);
      return;
    }
    this.watch(w);
  }

  /* ------------------------------ the rumour ------------------------------ */

  private maybeBegin(w: World) {
    if (w.day < LEGEND.firstDay || w.humans.filter((h) => !h.stranger).length < LEGEND.people) return;
    if (w.extinction.phase !== "idle" && w.extinction.phase !== "ruins") return;
    if (!LEGENDS.some((l) => !this.done[l.id])) return;
    // none could come right now (no Snow Rex in the peaks, no room at its haunt…): look again in a while
    if (!this.begin(w)) this.nextAt = w.elapsed + 120;
  }

  /** Start a legend's rumour (that one, or one the dice pick). True = it began. */
  begin(w: World, only?: LegendId): boolean {
    if (this.hunt) return false;
    const rng = makeRng((w.seed ^ 0x1e9e) + this.made * 7919);
    const left = LEGENDS.filter((l) => !this.done[l.id] && (!only || l.id === only));
    if (!left.length) return false;
    // the ones that slipped away least come first; among those, the dice pick
    const fewest = Math.min(...left.map((l) => this.escaped[l.id] ?? 0));
    const pool = left.filter((l) => (this.escaped[l.id] ?? 0) === fewest);
    const start = Math.floor(rng() * pool.length);
    for (let k = 0; k < pool.length; k++) {
      const def = pool[(start + k) % pool.length];
      const d = this.bring(w, def, rng);
      if (!d) continue;
      this.made++;
      // the rumour's circle: somewhere round it, not on it
      const a = rng() * Math.PI * 2;
      const off = rng() * LEGEND.rumourR * 0.45;
      this.hunt = { id: def.id, phase: "rumour", dino: d.id, since: w.elapsed, cx: d.x + Math.cos(a) * off, cy: d.y + Math.sin(a) * off, r: LEGEND.rumourR };
      headline(w, "📜", `A legend stirs: ${def.rumour} (Said to roam ${def.region}: see the map.)`, this.hunt.cx, this.hunt.cy, undefined, `legend-${def.id}`);
      w.discover("legendRumour", this.hunt.cx, this.hunt.cy);
      return true;
    }
    return false;
  }

  /** The animal: the one that's there (made an alpha), or one come to its haunt. */
  private bring(w: World, def: LegendDef, rng: Rng): Dino | null {
    if (def.adopt) {
      const d = w.dinos.find((x) => x.species === def.species && !x.owner && !x.caged && !x.netted && x.health > 0);
      if (!d) return null;
      this.makeLegend(d, def);
      return d;
    }
    const at = haunt(w, def);
    if (!at) return null;
    // the world's dice are swapped for the legend's own while the animal is made (nothing else shifts)
    const keep = w.rng;
    w.rng = rng;
    try {
      // (never inside a hot spring's peace, where nobody can lay a finger on it)
      let spot: { x: number; y: number } | null = null;
      for (let k = 0; k < 8 && !spot; k++) {
        const s = findSpawnSpot(w, sp(def.species), at.x, at.y, 160 + k * 120);
        if (s && !peaceAt(w, s.x, s.y)) spot = s;
      }
      if (!spot) return null;
      const d = addDino(w, def.species, spot.x, spot.y, { homeX: spot.x, homeY: spot.y, hunger: 0.3, migrant: false });
      this.makeLegend(d, def);
      return d;
    } finally {
      w.rng = keep;
    }
  }

  private makeLegend(d: Dino, def: LegendDef) {
    d.name = def.name;
    d.tier = 2;
    d.growth = 1;
    d.migrant = false;
    d.raider = false;
    d.genes = { ...d.genes, size: Math.max(d.genes.size, 1) * LEGEND.size, tough: Math.max(d.genes.tough, 1) * LEGEND.tough };
    d.health = 1;
  }

  /* ------------------------------ the hunt ------------------------------ */

  private watch(w: World) {
    const h = this.hunt!;
    const def = LEGEND_BY_ID[h.id];
    const d = this.beast(w);
    if (!d || d.health <= 0) return this.lost(w, def, d);
    if (d.caged) return this.resolve(w, "captured", d, nearestOurs(w, d.x, d.y, 500));
    if (d.owner) return this.resolve(w, "tamed", d, null);
    if (h.haul) return;
    if (w.elapsed - h.since > LEGEND.stays && h.phase !== "sighted") return this.slipAway(w, def, d);
    if (w.elapsed - h.since > LEGEND.stays * 1.5) return this.slipAway(w, def, d);
    if (h.phase === "sighted") return;
    const near = nearestOurs(w, d.x, d.y, LEGEND.tracks);
    const dist = near ? Math.hypot(near.x - d.x, near.y - d.y) : Infinity;
    if (dist <= LEGEND.sight) {
      h.phase = "sighted";
      emote(d, "👑", 3);
      w.sfx(sp(d.species).sound.kind, d.x, d.y, 1.2, sp(d.species).sound.pitch * 0.85);
      headline(w, def.icon, `${def.name} sighted by ${near!.name}! ${def.tame ? "Fight it, or win it over (befriend it, slowly)." : captureBlock(w) ? "Pick fighters and tap it to hunt it." : `Hunt it, or wear it down and the nets will take it alive (${this.capture ? "capture is on" : "capture is off"}: see the Trophy Hall).`}`, d.x, d.y, undefined, `legend-${def.id}-seen`);
      return;
    }
    if (h.phase === "rumour" && dist <= LEGEND.tracks) {
      h.phase = "tracks";
      const a = hash2(d.id, Math.floor(w.elapsed), 0x7ac) * Math.PI * 2;
      const off = hash2(d.id, 3, 0x7ad) * LEGEND.tracksR * 0.5;
      h.cx = d.x + Math.cos(a) * off;
      h.cy = d.y + Math.sin(a) * off;
      h.r = LEGEND.tracksR;
      w.particles.burst(P.Dust, near!.x, near!.y, 6, 30, { size: 6, max: 0.8, color: "rgba(140,110,80,0.6)" });
      w.toast("🐾", `${near!.name} found huge tracks: ${def.name} is close! (The circle on the map is smaller now.)`, h.cx, h.cy);
    }
  }

  /** It's gone and nobody of ours brought it down. */
  private lost(w: World, def: LegendDef, d: Dino | null) {
    this.hunt = null;
    this.escaped[def.id] = (this.escaped[def.id] ?? 0) + 1;
    this.nextAt = w.elapsed + LEGEND.gapEscaped;
    w.toast(def.icon, `${def.name} is gone: nobody knows where. Maybe the stories will start again one day.`, d?.x, d?.y);
  }

  private slipAway(w: World, def: LegendDef, d: Dino) {
    this.hunt = null;
    this.escaped[def.id] = (this.escaped[def.id] ?? 0) + 1;
    this.nextAt = w.elapsed + LEGEND.gapEscaped;
    w.toast(def.icon, `${def.name} has slipped away from ${def.region}, back into legend. It may come back one day.`, d.x, d.y);
    // a legend that came for the hunt leaves the land; one that lives here (the Snow Rex, the Magma Rex) just stops being talked about
    if (!def.adopt && !d.owner && !d.caged) w.removeDino(d);
  }

  /** One of our blows brought the legend down (tribe.ts hitDino, before the body falls). */
  felled(w: World, d: Dino, by: Human | null) {
    if (!this.isLegend(w, d)) return;
    this.resolve(w, "slain", d, by);
  }

  /** Someone of ours won its trust (humans.ts tame). */
  tamed(w: World, d: Dino, by: Human) {
    if (!this.isLegend(w, d)) return;
    this.resolve(w, "tamed", d, by);
  }

  private resolve(w: World, how: LegendHow, d: Dino, by: Human | null) {
    const def = LEGEND_BY_ID[this.hunt!.id];
    this.hunt = null;
    this.nextAt = w.elapsed + LEGEND.gap;
    this.done[def.id] = { how, day: w.day, ...(by ? { by: heroName(w, by) } : {}) };
    w.discovery.museum.add(w, `legend:${def.id}`, "legend", how === "slain" ? `${def.name}'s ${def.trophy}` : `${def.name} (alive!)`, def.icon, how === "slain" ? undefined : "alive");
    creditDeed(w, by, "legend");
    const verb = how === "slain" ? "brought down" : how === "captured" ? "taken alive" : "befriended";
    for (const id of Array.from(w.diplomacy.known)) {
      if (id === "us" || w.diplomacy.hostile("us", id)) continue;
      w.diplomacy.change(w, "us", id, LEGEND.word, `Heard how we ${how === "tamed" ? "won over" : how === "captured" ? "caught" : "beat"} ${def.name}`);
    }
    w.purpose.morale.bump("A legend overcome", "🌟", LEGEND.morale, 600);
    w.purpose.festival.request(w, `${def.name} ${verb}`, def.icon);
    w.celebrate(`${def.name}!`);
    w.discover("legend", d.x, d.y);
    headline(w, "🌟", `${def.name} ${verb}${by ? ` by ${by.name}` : ""}! ${how === "slain" ? `Its ${def.trophy} goes to the Trophy Hall.` : how === "captured" ? "It's in the zoo now: the greatest sight in the land." : "A living legend joins the tribe."} ${def.gift} Word is spreading to the neighbours.`, d.x, d.y, undefined, `legend-${def.id}-done`);
  }

  /* ------------------------------ taken alive ------------------------------ */

  /**
   * A blow landed on the legend (tribe.ts hitDino, after captureHit): worn down, with nets and a free
   * enclosure, and capture on, it's netted instead of killed. True = netted.
   */
  captureHit(w: World, d: Dino): boolean {
    const h = this.hunt;
    if (!h || h.dino !== d.id || h.haul || d.netted || !this.capture || d.health > CAPTURE_AT) return false;
    if (sp(d.species).diet === "herbivore" || captureBlock(w)) return false;
    netBeast(w, d);
    h.haul = true;
    h.alone = 0;
    h.phase = "sighted";
    headline(w, "🕸️", `${LEGEND_BY_ID[h.id].name} is netted! Stay with it: it's being dragged home to the zoo.`, d.x, d.y);
    return true;
  }

  private haulTick(w: World, dt: number) {
    const h = this.hunt!;
    const d = this.beast(w);
    if (!d || !d.netted) {
      h.haul = false;
      return;
    }
    const zoo = freeZoo(w);
    const with_ = nearestOurs(w, d.x, d.y, 420);
    if (!zoo || !with_) {
      h.alone = (h.alone ?? 0) + dt;
      if (h.alone < LEGEND.alone) return;
      // nobody to drag it (or nowhere to put it): it tears free
      h.haul = false;
      d.netted = false;
      d.health = Math.max(d.health, 0.5);
      setState(d, "idle", d.x, d.y);
      d.think = 0;
      w.toast("💥", `${d.name} tore out of the nets${zoo ? " (nobody stayed with it)" : " (there was no free zoo enclosure)"}! It's loose again.`, d.x, d.y);
      return;
    }
    h.alone = 0;
    const p = pen(zoo);
    const gap = Math.hypot(p.cx - d.x, p.cy - d.y);
    if (gap < 30) {
      cageBeast(w, d, zoo);
      h.haul = false;
      return;
    }
    if (d.state !== "carried") setState(d, "carried", d.x, d.y);
    const k = Math.min(1, (LEGEND.haul * dt) / gap);
    d.x += (p.cx - d.x) * k;
    d.y += (p.cy - d.y) * k;
    d.dir = p.cx > d.x ? 1 : -1;
    d.anim += dt * 4;
  }

  serialize(): LegendsSave {
    return { hunt: this.hunt ? { ...this.hunt, since: Math.round(this.hunt.since), cx: Math.round(this.hunt.cx), cy: Math.round(this.hunt.cy) } : null, done: { ...this.done }, escaped: { ...this.escaped }, nextAt: Math.max(0, Math.round(this.nextAt)), made: this.made, capture: this.capture };
  }
  /** After the dinos are loaded (World.deserialize). */
  load(s: LegendsSave | undefined, w: World) {
    this.hunt = null;
    this.done = {};
    this.escaped = {};
    this.nextAt = (w?.elapsed ?? 0) + LEGEND.settle;
    this.made = 0;
    this.capture = true;
    if (!s) return;
    for (const l of LEGENDS) {
      const d = s.done?.[l.id];
      if (d && (d.how === "slain" || d.how === "captured" || d.how === "tamed")) this.done[l.id] = { ...d };
      const e = s.escaped?.[l.id];
      if (Number.isFinite(e)) this.escaped[l.id] = e;
    }
    this.nextAt = Number.isFinite(s.nextAt) ? s.nextAt : 0;
    this.made = s.made ?? 0;
    this.capture = s.capture !== false;
    const h = s.hunt;
    if (h && LEGEND_BY_ID[h.id] && !this.done[h.id] && dinoOf(w, h.dino)) this.hunt = { ...h, haul: !!h.haul && !!dinoOf(w, h.dino)?.netted };
  }
}

/** (the id index is rebuilt each frame: a legend made this frame isn't in it yet) */
const dinoOf = (w: World, id: number) => w.dinoById(id) ?? w.dinos.find((d) => d.id === id) ?? null;

/** Where a legend that comes to the land turns up. */
function haunt(w: World, def: LegendDef): { x: number; y: number } | null {
  const px = (t: { x: number; y: number }) => ({ x: (t.x + 0.5) * TILE, y: (t.y + 0.5) * TILE });
  if (def.id === "oldScarhorn") return px(LM.grass);
  if (def.id === "blackfang") return px(LM.forest);
  if (def.id === "deepjaw") {
    // a cave mouth in the dry east (the bigger maps), else the old secret cave
    const cave = w.terrain.gen >= 3 ? EAST_CAVES.find((c) => c.kind === "desert" && c.x < MAP_W) : null;
    return px(cave ? { x: cave.x, y: cave.y + 2 } : LM.secretCave);
  }
  return null;
}

/** The nearest of our people within r of a point. */
function nearestOurs(w: World, x: number, y: number, r: number): Human | null {
  let best: Human | null = null;
  let bd = r;
  for (const h of w.humans) {
    if (!ours(h) || Math.abs(h.x - x) > bd || Math.abs(h.y - y) > bd) continue;
    const dd = Math.hypot(h.x - x, h.y - y);
    if (dd < bd) {
      bd = dd;
      best = h;
    }
  }
  return best;
}

/** Taming a legend takes longer (humans.ts tame). */
export const tameMul = (w: World, d: Dino) => (w.discovery.legends.isLegend(w, d) ? LEGEND.tameMul : 1);
/** A legend's lasting gift is the tribe's. */
export const legendGift = (w: World, id: LegendId) => w.discovery.legends.has(id);
