/* ------------------------------------------------------------------ */
/*  The Yeti clan.                                                     */
/*                                                                     */
/*  Five or more Yetis in the peaks stop living as lone cave-dwellers  */
/*  and bands: they come together as one clan under a warlord (the     */
/*  eldest), all in the clan's colours.                                */
/*   • They build a castle: a great stone-and-snow fortress on the      */
/*     high snowfield, one quarried block at a time (prised off the    */
/*     mountain, carried over their heads, set in place). It rises in  */
/*     stages: footings, curtain walls, corner towers, the great keep. */
/*     Once its walls stand they sleep in it, and it draws more Yetis  */
/*     down from the high snow.                                        */
/*   • They make war, and they're good at it. Every so often a war     */
/*     party musters at the castle gate and marches out in a wedge     */
/*     behind the warlord: on the Lava Monsters first of all (ice      */
/*     against fire: their thrown ice cools them solid), on the Sand   */
/*     People and the Snow People too, and on our town if we've        */
/*     killed one of them. Near the enemy they go to ground in an      */
/*     ambush, still as snowdrifts, and spring it together the moment  */
/*     something walks into it (or when the warlord tires of waiting): */
/*     a war roar, one volley of ice from every Yeti at once, then     */
/*     the charge. When it's won (or lost) they march home.            */
/*                                                                     */
/*  They aren't always fighting: between wars (WAR_EVERY, longer while */
/*  the castle's unfinished) they build, drill and raise families: in  */
/*  peacetime two of them at home have a CUB now and then (CUB_EVERY), */
/*  which grows up into a full clan Yeti. Only some go to each war:    */
/*  the rest stay home building + guarding (cubs never go).            */
/*                                                                     */
/*  Saved: how far the castle has got, and a grudge against us. The    */
/*  rest (the war under way, who's carrying what) is moment-to-moment. */
/*  No world dice are rolled here: seeded games play out the same.     */
/* ------------------------------------------------------------------ */
import { addDino, emote, setState } from "./dinos";
import { P } from "./particles";
import { isLavaFolk } from "./lavaFolk";
import { lavaKingdoms } from "./lavaKingdom";
import { heatMarch } from "./armsRace";
import { MAP_H, MAP_W, TILE, type Dino } from "./types";
import { snowGround, snowPath, yetiDens } from "./snowBeasts";
import { armsTick, practice } from "./yetiArms";
import { yetiTowersTick } from "./yetiTowers";
import { season } from "./seasons";
import { giveWorkers, canGive } from "./yetiTribute";
import { say } from "./humans";
import type { World } from "./world";
import { yetiAmbushTick, yetiTucked } from "./yetiAmbush";
import { routeThrough, spotWays } from "./passRoutes";
import { layIce, lavaAcross, startBridge } from "./iceBridges";

/** The clan's band number (every member's `yetiPack`): lower than any id, so other bands that meet it merge in. */
export const CLAN_PACK = -7;
const CLAN_SCARF = "#1f3f7a";
/** Yetis it takes to form the clan, and the fewest it holds together with. */
export const CLAN_MIN = 5;
const CLAN_HOLD = 3;
/** Blocks in the whole castle. */
export const CASTLE_BLOCKS = 90;
/** The castle's footprint (tiles) and how far round it they quarry (px). */
const CASTLE_W = 9;
const CASTLE_H = 6;
const QUARRY = { min: 170, max: 300 };
/** How much bigger than its footprint the castle is drawn (render/yetiCastleArt.ts; the ballistae sit on its towers). */
export const CASTLE_SCALE = 1.45;
/** Seconds between wars (they love a war: a finished castle sends them out more often), how far they go (px), how long one lasts. */
const WAR_EVERY = 420;
/** While the castle's still going up, the peace between wars lasts this much longer (they want it built). */
const BUILDING_PEACE = 1.5;
/** Of those fit to fight, this share goes to a war (the rest stay home building + guarding). */
const WAR_SHARE = 0.6;
/** Peacetime cubs: seconds between them (sooner once the castle's done), how far over the clan's usual number they
 *  grow (so a family can fill up the castle), how near home the parents are (px), and a cub's growth at birth. */
export const CUB_EVERY = 140;
const CUB_ROOM = 4;
const CUB_HOME_R = 700;
const CUB_GROWTH = 0.2;
const WAR_REACH = 4600;
const WAR_LEN = 170;
/** A war party needs this many Yetis fit to fight. */
const WAR_MIN = 4;
/** Ambush: they spring it when something comes this close (px), or after this long (s). */
const AMBUSH_R = 280;
const AMBUSH_WAIT = 22;
/** How long they hold a grudge against us after we hurt or kill one of theirs (s). */
const GRUDGE = 1800;
/** Broken by us: how long before Yetis come back to the peaks at all (s: about 6 days). */
const FALLEN_FOR = 2520;
/** The sentries' beat along the front of the castle (px from the gate), and how long each leg takes (s). */
const BEAT = { from: 70, to: 250, leg: 13 };
/** Tribute: seconds between the warlord's demands, how long the envoy waits at our gates for an answer, how long
 *  bowing to them buys us peace (s), and the price (gold, or workers) — the gold goes on their castle. */
const DEMAND_EVERY = 520;
export const DEMAND_WAIT = 120;
const SUBMIT_FOR = 1000;
const TRIBUTE = { gold: 10, perTier: 5, workers: 2 };
/** Gold it takes to cover the whole castle. */
const GOLD_FULL = 60;
/** Summer drill: seconds of training (a few Yetis at it, by day) for each step up in arms + armour, and the top step. */
const TRAIN_FOR = 300;
export const TOP_TIER = 3;
/** War parties travel by the mountains: a waypoint every this far (px), each moved up onto the highest ground near the line. */
const ROUTE_STEP = 380;

export type WarKind = "lava" | "sand" | "snow" | "town" | "envoy";
type Phase = "muster" | "march" | "ambush" | "parley" | "attack" | "home";
interface War {
  kind: WarKind;
  /** the tribe (sand / snow) it's against */
  tribe: number;
  phase: Phase;
  since: number;
  until: number;
  /** the enemy's ground (px): updated as the fight moves */
  x: number;
  y: number;
  /** the ambush spot short of it */
  sx: number;
  sy: number;
  /** how close the warlord has got to the ambush spot, and when (to see it's stuck) */
  best: number;
  bestAt: number;
  ids: number[];
  leader: number;
  label: string;
  /** the way there, over the high ground, and the waypoint the warlord's making for */
  route: { x: number; y: number }[];
  wp: number;
  /** unseen in the snow until they strike (clan arms tier 1 on) */
  stealth: boolean;
  /** an envoy at our gates: what it wants, and till when it waits */
  demand?: { gold: number; workers: number; until: number };
  /** a river of lava across the way: the ice bridge they've halted to lay over it, bank to bank (tiles) */
  bridge?: { a: { tx: number; ty: number }; b: { tx: number; ty: number } };
  /** an ice bridge they're going over now (bank to bank, tiles), and since when */
  over?: { a: { tx: number; ty: number }; b: { tx: number; ty: number }; at: number };
}
/** What a war is against (picked before the party's made up). */
type WarTarget = Pick<War, "kind" | "tribe" | "x" | "y" | "label">;
type Job = { kind: "quarry"; x: number; y: number; at: number } | { kind: "carry" };

interface Clan {
  acc: number;
  formed: boolean;
  /** 0..1: how far the castle has risen (saved) */
  built: number;
  site: { x: number; y: number } | null | undefined;
  war: War | null;
  nextWar: number;
  wars: number;
  /** we killed one of theirs: until when they'll come for our town (w.elapsed) */
  grudgeUntil: number;
  /** where each member was last (to see who died and where) */
  last: Map<number, { x: number; y: number }>;
  /** we broke the clan: no Yetis come back to the peaks till then (w.elapsed; saved) */
  fallenUntil: number;
  /** how many of them our people have killed (since the clan formed) */
  slain: number;
  /** when the next cub is due (w.elapsed; 0 = not yet set) */
  nextCub?: number;
  /** the two on sentry duty (dino ids; 0 = none) */
  sentries: [number, number];
  /** gold paid in tribute (saved): it goes on the castle */
  gold: number;
  /** arms + armour, 0..TOP_TIER (saved), and summer drill done toward the next step (s, saved) */
  tier: number;
  drill: number;
  /** we bowed to them: peace with us till then (w.elapsed, saved) */
  submitUntil: number;
  /** the warlord's next demand (w.elapsed) */
  nextDemand: number;
}
const clans = new WeakMap<World, Clan>();
function clanOf(w: World): Clan {
  let c = clans.get(w);
  if (!c) clans.set(w, (c = { acc: 0, formed: false, built: 0, site: undefined, war: null, nextWar: 0, wars: 0, grudgeUntil: 0, last: new Map(), fallenUntil: 0, slain: 0, sentries: [0, 0], gold: 0, tier: 0, drill: 0, submitUntil: 0, nextDemand: 0 }));
  return c;
}
const jobs = new WeakMap<Dino, Job>();

/* ------------------------------ who's in it ------------------------------ */

const wildYeti = (d: Dino) => d.species === "yeti" && !d.yetiWarden && !d.owner && !d.caged && !d.netted && !d.under && d.health > 0;
/** Every Yeti of the clan (when there is one). */
export function clanYetis(w: World) {
  if (!clans.get(w)?.formed) return [];
  return w.dinos.filter((d) => wildYeti(d) && d.yetiPack === CLAN_PACK);
}
export const inClan = (w: World, d: Dino) => d.yetiPack === CLAN_PACK && !!clans.get(w)?.formed && wildYeti(d);
/** The warlord: the eldest of the clan. */
export function warlord(w: World): Dino | null {
  let best: Dino | null = null;
  for (const d of clanYetis(w)) if (!best || d.id < best.id) best = d;
  return best;
}

/* ------------------------------ the castle ------------------------------ */

/**
 * Where the castle goes: the biggest open stretch of the high snowfield near the middle of the Yetis' caves,
 * a CASTLE_W x CASTLE_H block of snow they can all walk on. The same spot every time for a world.
 */
export function castleSite(w: World): { x: number; y: number } | null {
  const c = clanOf(w);
  if (c.site !== undefined) return c.site;
  const dens = yetiDens(w);
  c.site = null;
  if (!dens.length) return null;
  const mx = dens.reduce((s, d) => s + d.x, 0) / dens.length;
  const my = dens.reduce((s, d) => s + d.y, 0) / dens.length;
  const ctx = Math.floor(mx / TILE);
  const cty = Math.floor(my / TILE);
  const fits = (tx: number, ty: number, hw: number, hh: number) => {
    for (let y = ty - hh; y <= ty; y++) for (let x = tx - hw; x <= tx + hw; x++) {
      if (x < 1 || y < 1 || x >= MAP_W - 1 || y >= MAP_H - 1) return false;
      const px = x * TILE + TILE / 2;
      const py = y * TILE + TILE / 2;
      if (!snowGround(w, px, py) || !w.nav.passable("dino", px, py)) return false;
    }
    return true;
  };
  for (const [hw, hh] of [[Math.floor(CASTLE_W / 2), CASTLE_H - 1], [3, 4], [2, 3]]) {
    let best: { x: number; y: number } | null = null;
    let bd = Infinity;
    for (let dy = -22; dy <= 22; dy++) for (let dx = -28; dx <= 28; dx++) {
      const tx = ctx + dx;
      const ty = cty + dy;
      const d = Math.hypot(dx, dy);
      if (d >= bd || !fits(tx, ty, hw, hh)) continue;
      // (room in front of the gate to muster)
      if (!fits(tx, ty + 3, 1, 1)) continue;
      bd = d;
      best = { x: tx * TILE + TILE / 2, y: (ty + 1) * TILE };
    }
    if (best) {
      c.site = best;
      return best;
    }
  }
  return null;
}

/** The castle for the art: where, and how far built (null = not begun). */
export function yetiCastle(w: World): { x: number; y: number; built: number; empty: boolean; gold: number; training: boolean } | null {
  const c = clans.get(w);
  if (!c || c.built <= 0) return null;
  const s = castleSite(w);
  return s ? { x: s.x, y: s.y, built: c.built, empty: !c.formed, gold: Math.min(1, c.gold / GOLD_FULL), training: c.formed && summer(w) } : null;
}

const summer = (w: World) => season(w).id === "summer";
const winterNow = (w: World) => season(w).id === "winter";
/** Snowy ground: the Yetis only make war where there's snow (in winter that's nearly everywhere). */
export const snowyAt = (w: World, x: number, y: number) => snowGround(w, x, y) || w.snow.at(x, y) > 0.3;
/** Snow within a stone's throw (px): the Yetis make war from the snow's edge (a Lava Monster melts the snow it stands on). */
export function snowNear(w: World, x: number, y: number, r = 500) {
  if (snowyAt(w, x, y)) return true;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    for (const f of [0.5, 1]) if (snowyAt(w, x + Math.cos(a) * r * f, y + Math.sin(a) * r * f)) return true;
  }
  return false;
}
/** The clan's arms + armour (0..TOP_TIER): stepped up by summer drill. */
export const clanTier = (w: World) => clans.get(w)?.tier ?? 0;
/** We've bowed to the clan lately: they leave our town alone. */
export function submitted(w: World) {
  const c = clans.get(w);
  return !!c && c.submitUntil > w.elapsed;
}
/** Unseen in the snow on the march + lying in ambush (rendered like a snowdrift: snowBeasts.snowCamo). */
export function stealthy(w: World, d: Dino) {
  const war = clans.get(w)?.war;
  return !!war && war.stealth && (war.phase === "march" || war.phase === "ambush") && war.ids.includes(d.id);
}

/** We're at war with the clan (we hurt or killed one of theirs lately). */
export function clanAtWarWithUs(w: World) {
  const c = clans.get(w);
  return !!c?.formed && c.grudgeUntil > w.elapsed;
}

/** They love a war: hurt one of them and the whole clan turns on us, and comes for our town soon. */
function grudge(w: World, c: Clan, at: { x: number; y: number }, text: string) {
  const fresh = c.grudgeUntil < w.elapsed;
  c.grudgeUntil = w.elapsed + GRUDGE;
  if (!fresh) return;
  w.toast("⚔️", text, at.x, at.y);
  if (!c.war) c.nextWar = Math.min(c.nextWar, w.elapsed + 45);
}

/** One of ours hit a clan Yeti (tribe.hitDino): the clan goes to war with us. */
export function clanStruck(w: World, d: Dino, fx: number, fy: number) {
  const c = clans.get(w);
  if (!c?.formed || !inClan(w, d)) return;
  if (!w.humans.some((h) => !h.stranger && Math.hypot(h.x - fx, h.y - fy) < 120)) return;
  grudge(w, c, d, "Our people attacked the Yeti clan! They love a war: the whole clan has turned on us, and their war party will come for our town. Their armour makes them hard to kill: go in numbers, with the best weapons we have.");
}
const gateOf = (s: { x: number; y: number }) => ({ x: s.x, y: s.y + 70 });

/**
 * How many Yetis the peaks keep (snowBeasts.SnowLife): a few; more in deep winter; enough for a clan once its castle
 * stands (empty or not: they come back to it and gather again); more again for the war while the Lava Kingdom stands.
 * Never none: they never die out.
 */
export function yetiKeep(w: World, base: number, winter: boolean) {
  const c = clans.get(w);
  // we broke the clan: only a few come down for days (no clan's worth)
  if (c && c.fallenUntil > w.elapsed) return Math.max(2, base - 1);
  const war = lavaKingdoms(w).length ? 2 : 0;
  if (c?.formed) return Math.max(base, CLAN_MIN + 1) + war;
  if (c && c.built > 0) return Math.max(base, CLAN_MIN);
  return winter ? Math.max(base, CLAN_MIN) : base;
}

/* ------------------------------ the clan's tick ------------------------------ */

/** Twice a second: the clan forms (or breaks up), notices its dead, and starts, runs and ends its wars. */
export function clanTick(w: World, dt: number) {
  const c = clanOf(w);
  // arrows + bolts fly every frame (yetiArms.ts)
  armsTick(w, dt);
  // the lookout towers: raised, watched from, the war horn (yetiTowers.ts)
  yetiTowersTick(w, dt);
  c.acc += dt;
  if (c.acc < 0.5) return;
  c.acc = 0;
  const wild = w.dinos.filter(wildYeti);
  // the ambush posts in the trees (yetiAmbush.ts)
  yetiAmbushTick(w);
  if (!c.formed) {
    if (wild.length < CLAN_MIN || !castleSite(w)) return;
    c.formed = true;
    c.nextWar = w.elapsed + (c.built >= 0.3 ? 180 : WAR_EVERY * BUILDING_PEACE);
    const s = castleSite(w)!;
    w.headline("🏔️", `${wild.length} Yetis have come together as one CLAN under a warlord! They're quarrying the mountain to build a great stone-and-snow castle, and they'll go to war in formation: on the Lava Monsters first of all, and on anyone else they choose. Leave them be (they never forget a Yeti killed).`, s.x, s.y);
  }
  // (a Yeti hidden up an ambush tree still belongs to the clan: yetiAmbush.ts)
  if (wild.length + w.dinos.filter((d) => yetiTucked(w, d)).length < CLAN_HOLD) {
    c.formed = false;
    c.war = null;
    for (const d of wild) if (d.yetiPack === CLAN_PACK) d.yetiPack = undefined;
    // (most of them fell to us: we've broken them, and the peaks stay clear of Yetis for days)
    if (c.slain >= 2) {
      c.fallenUntil = w.elapsed + FALLEN_FOR;
      c.grudgeUntil = 0;
      w.headline("🏆", "We've broken the Yeti clan! Their warlord's banners are down and the castle stands empty on the snowfield. Only a few Yetis will dare come down to the peaks for days (but they'll be back to gather again in the end).");
    } else w.toast("❄️", "The Yeti clan has broken up: too few of them are left. The castle stands empty on the snowfield.");
    c.slain = 0;
    return;
  }
  for (const d of wild) {
    d.yetiPack = CLAN_PACK;
    d.yetiScarf = CLAN_SCARF;
  }
  // the dead: one of ours standing over a dead Yeti means a grudge
  const alive = new Set(wild.map((d) => d.id));
  for (const [id, at] of Array.from(c.last)) {
    if (alive.has(id)) continue;
    c.last.delete(id);
    if (w.humans.some((h) => !h.stranger && Math.hypot(h.x - at.x, h.y - at.y) < 450)) {
      c.slain++;
      grudge(w, c, at, "Our people killed one of the Yeti clan. The clan won't forget it: their war parties will come for our town now.");
    }
  }
  for (const d of wild) c.last.set(d.id, { x: d.x, y: d.y });
  // summer drill: by day, a few of them at it, their arms + armour step up (yetiArms.ts)
  if (summer(w) && w.daylight > 0.3 && c.built >= 0.3 && c.tier < TOP_TIER && wild.filter((d) => drilling.get(d) === true).length >= 2) {
    c.drill += 0.5;
    if (c.drill >= TRAIN_FOR) {
      c.drill = 0;
      c.tier++;
      const site = castleSite(w)!;
      const gear = ["", "steel-banded helms + blue war cloaks, heavier bows", "ice-steel mail, longer spears, war bows that reach further", "gold-trimmed armour and crystal-tipped spears: the finest arms in the mountains"][c.tier];
      w.toast("⚔️", `The Yeti clan's summer drill has made them stronger: ${gear}. They're tougher to hurt and hit harder now${c.tier >= 1 ? ", and they move unseen through the snow" : ""}.`, site.x, site.y);
    }
  }
  if (!c.nextDemand) c.nextDemand = w.elapsed + DEMAND_EVERY * 0.6;
  cubTick(w, c, wild);
  warTick(w, c, wild);
}

/**
 * Peacetime families: with no war on and their castle under way, two grown Yetis at home have a cub now and then,
 * up to a few over the clan's usual number. It's born at the castle, one of the clan, and grows up into a full Yeti.
 */
function cubTick(w: World, c: Clan, wild: Dino[]) {
  const site = castleSite(w);
  if (!site || !c.formed || c.built < 0.1 || (c.war && c.war.phase !== "muster")) return;
  if (!c.nextCub) c.nextCub = w.elapsed + CUB_EVERY;
  if (w.elapsed < c.nextCub) return;
  c.nextCub = w.elapsed + CUB_EVERY * (c.built >= 1 ? 0.6 : 1);
  const clan = wild.filter((d) => d.yetiPack === CLAN_PACK);
  if (clan.length >= yetiKeep(w, 8, false) + CUB_ROOM) return;
  const home = clan.filter((d) => d.growth >= 1 && d.health > 0.5 && Math.hypot(d.x - site.x, d.y - site.y) < CUB_HOME_R);
  if (home.length < 2) return;
  const [a, b] = home.sort((p, q) => p.id - q.id).slice(Math.floor(w.elapsed / CUB_EVERY) % Math.max(1, home.length - 1));
  if (!a || !b) return;
  const g = gateOf(site);
  const cub = addDino(w, "yeti", g.x + ((a.id % 5) - 2) * 18, g.y + 20, { growth: CUB_GROWTH, homeX: g.x, homeY: g.y });
  cub.yetiPack = CLAN_PACK;
  emote(a, "💕", 2);
  emote(b, "💕", 2);
  emote(cub, "❄️", 2);
  w.particles.burst(P.Spark, cub.x, cub.y, 10, 40, { z: 20, vz: 50, size: 3, max: 0.9, color: "#dff4ff" });
  if (!w.flags.has("yetiCub") || w.inView(cub.x, cub.y, 200)) {
    w.flags.add("yetiCub");
    w.toast("❄️", "A YETI CUB is born at the clan's castle! In peacetime the Yetis raise families: the cubs grow up into full clan Yetis (and they never go to war till they're grown).", cub.x, cub.y);
  }
}
const drilling = new WeakMap<Dino, boolean>();

/** Anything of theirs (people, mounts, Lava Monsters) still up and fighting round the war's target. */
function foesOf(w: World, war: War, r = 900): { id: number; x: number; y: number }[] {
  const near = (o: { x: number; y: number }) => Math.hypot(o.x - war.x, o.y - war.y) < r;
  switch (war.kind) {
    case "lava":
      return w.dinos.filter((d) => isLavaFolk(d) && !d.under && d.health > 0 && near(d));
    case "snow":
      return [...w.snowFolk.members(war.tribe).filter((b) => b.hp > 0 && !b.captive && b.z <= 20 && near(b)), ...w.dinos.filter((d) => d.snowTribe === war.tribe && d.health > 0 && !d.under && near(d))];
    case "sand":
      return [...w.sandFolk.members(war.tribe).filter((b) => b.hp > 0 && !b.captive && b.z <= 20 && near(b)), ...w.dinos.filter((d) => d.sandTribe === war.tribe && d.health > 0 && !d.under && near(d))];
    case "envoy":
      return [];
    case "town":
      return w.humans.filter((h) => !h.stranger && !h.child && h.state !== "down" && !h.hung && h.level === 0 && !h.under && near(h));
  }
}

/** Pick the next enemy: our town while they hold a grudge, else round the others (the Lava Monsters first). */
function pickWar(w: World, c: Clan, from: { x: number; y: number }): WarTarget | null {
  const dist = (o: { x: number; y: number }) => Math.hypot(o.x - from.x, o.y - from.y);
  const options: WarTarget[] = [];
  // summer: no wars (they drill at the castle instead)
  if (summer(w)) return null;
  const grudged = c.grudgeUntil > w.elapsed;
  const bowed = c.submitUntil > w.elapsed;
  // the warlord's demand for tribute comes first, when it's due (not while we're at war with them, or have bowed)
  if (!grudged && !bowed && c.built >= 0.3 && w.elapsed >= c.nextDemand && w.humans.some((h) => !h.stranger && !h.child)) {
    return { kind: "envoy", tribe: 0, x: w.camp.x, y: w.camp.y, label: "our town" };
  }
  // they only make war where there's snow: in winter, when it lies everywhere, they come for us too (unless we've bowed)
  const reach = winterNow(w) ? WAR_REACH * 2.2 : WAR_REACH;
  const townOk = !bowed && snowyAt(w, w.camp.x, w.camp.y);
  if (grudged && townOk) options.push({ kind: "town", tribe: 0, x: w.camp.x, y: w.camp.y, label: "our town" });
  // (once they've learnt to fight in the heat they go for the Lava Monsters snow or no snow: armsRace.ts)
  const hot = heatMarch(w);
  const lava = w.dinos.filter((d) => isLavaFolk(d) && !d.under && d.health > 0 && dist(d) < (hot ? Math.max(reach, WAR_REACH * 2.2) : reach) && (hot || snowNear(w, d.x, d.y))).sort((a, b) => dist(a) - dist(b))[0];
  const sand = w.sandFolk.tribes.filter((t) => dist(t) < reach && snowNear(w, t.x, t.y) && w.sandFolk.members(t.id).some((b) => b.hp > 0)).sort((a, b) => dist(a) - dist(b))[0];
  const snow = w.snowFolk.tribes.filter((t) => dist(t) < reach && snowNear(w, t.x, t.y) && w.snowFolk.members(t.id).some((b) => b.hp > 0)).sort((a, b) => dist(a) - dist(b))[0];
  const rota: (typeof options)[number][] = [];
  if (lava) rota.push({ kind: "lava", tribe: 0, x: lava.x, y: lava.y, label: "the Lava Monsters" });
  if (sand) rota.push({ kind: "sand", tribe: sand.id, x: sand.x, y: sand.y, label: `the ${sand.name} Sand People` });
  if (lava) rota.push({ kind: "lava", tribe: 0, x: lava.x, y: lava.y, label: "the Lava Monsters" });
  if (snow) rota.push({ kind: "snow", tribe: snow.id, x: snow.x, y: snow.y, label: `the ${snow.name} Snow People` });
  // (the Lava Monsters are their sworn enemies: every other war is on them)
  if (lava) rota.push({ kind: "lava", tribe: 0, x: lava.x, y: lava.y, label: "the Lava Monsters" });
  // (in winter our town is one of their marks too)
  if (!grudged && townOk && winterNow(w)) rota.push({ kind: "town", tribe: 0, x: w.camp.x, y: w.camp.y, label: "our town" });
  if (rota.length) options.push(rota[c.wars % rota.length]);
  return options[0] ?? null;
}

function warTick(w: World, c: Clan, wild: Dino[]) {
  const site = castleSite(w);
  if (!site) return;
  const gate = gateOf(site);
  const war = c.war;
  if (!war) {
    if (w.elapsed < c.nextWar) return;
    // (grown ones only: the cubs stay home)
    const fit = wild.filter((d) => d.growth >= 1 && d.health > dinoFit(d) && d.state !== "faint" && !d.holding);
    const next = pickWar(w, c, site);
    const envoy = next?.kind === "envoy";
    if (fit.length < (envoy ? 3 : WAR_MIN) || !next) {
      c.nextWar = w.elapsed + 60;
      return;
    }
    // the warlord leads; the rest fall in (all fit to fight go; one stays home if they're many). An envoy: the
    // warlord and two of its spearmen
    const lead = fit.reduce((a, b) => (a.id < b.id ? a : b));
    const ids = envoy
      ? [lead.id, ...fit.filter((d) => d !== lead).sort((a, b) => Math.hypot(a.x - lead.x, a.y - lead.y) - Math.hypot(b.x - lead.x, b.y - lead.y)).slice(0, 2).map((d) => d.id)]
      // (a war party, not the whole clan: the rest stay home building + guarding the castle)
      : fit.slice(0, Math.max(WAR_MIN, Math.ceil(fit.length * WAR_SHARE))).map((d) => d.id);
    if (!ids.includes(lead.id)) ids[0] = lead.id;
    // the stop short of the target, on the castle's side of it (an envoy halts at the edge of our town)
    const a = Math.atan2(site.y - next.y, site.x - next.x);
    const stop = envoy ? 300 : 380;
    const sx = next.x + Math.cos(a) * stop;
    const sy = next.y + Math.sin(a) * stop;
    const stealth = !envoy && c.tier >= 1;
    c.war = { ...next, phase: "muster", since: w.elapsed, until: w.elapsed + WAR_LEN + 240, ids, leader: lead.id, sx, sy, best: Infinity, bestAt: w.elapsed, route: warPath(w, gate, { x: sx, y: sy }), wp: 0, stealth };
    // (they know the ways through their own mountains, round the castle: passRoutes.ts)
    spotWays(w, "yetis", gate.x, gate.y);
    for (const d of wild) if (ids.includes(d.id)) {
      jobs.delete(d);
      d.targetId = 0;
    }
    if (envoy) {
      c.nextDemand = w.elapsed + DEMAND_EVERY;
      w.toast("📜", "The Yeti warlord is coming down the mountain with two spearmen as an envoy: it means to demand tribute from us. Gold, workers... or war.", gate.x, gate.y);
      return;
    }
    w.sfx("roar", gate.x, gate.y, 1.3, 0.3);
    // (a stealthy clan musters in silence: the first we know of it may be the ambush)
    if (!stealth) w.headline("⚔️", `The Yeti clan is mustering a war party of ${ids.length} at their castle gate, armoured and in formation: they're going after ${next.label}!`, gate.x, gate.y);
    return;
  }
  const party = wild.filter((d) => war.ids.includes(d.id));
  const lead = party.find((d) => d.id === war.leader) ?? party[0];
  if (!lead || party.length < 2) return endWar(w, c, false);
  war.leader = lead.id;
  const t = w.elapsed - war.since;
  if (war.phase === "muster") {
    if (party.every((d) => Math.hypot(d.x - gate.x, d.y - gate.y) < 170) || t > 60) setPhase(w, war, "march");
    return;
  }
  // (the enemy moves: the war follows the nearest of them)
  const foes = foesOf(w, war, war.phase === "attack" ? 1000 : 1400);
  if (foes.length && war.kind !== "town") {
    const f = foes.reduce((a, b) => (Math.hypot(a.x - lead.x, a.y - lead.y) < Math.hypot(b.x - lead.x, b.y - lead.y) ? a : b));
    war.x = f.x;
    war.y = f.y;
  }
  if (war.phase === "march") {
    // the war drums beat the step (every couple of seconds)
    if (Math.floor(t * 2) % 5 === 0) {
      w.sfx("drums", lead.x, lead.y, 0.7);
      if (Math.floor(t * 2) % 10 === 0) emote(lead, "🥁", 1.2);
    }
    // a river of lava across the way: they halt and bridge it with ice (iceBridges.ts)
    if (bridgeTick(w, war, lead, party, { x: war.sx, y: war.sy })) return;
    // over the mountains: waypoint by waypoint, through the passes (one it can't reach is passed by)
    if (followRoute(w, war, lead) && t < 260 + 25 * war.route.length) return;
    // the ambush spot keeps short of the enemy, on the side they're coming from
    if ((foes.length || war.kind === "town") && war.kind !== "envoy") {
      const a = Math.atan2(lead.y - war.y, lead.x - war.x);
      war.sx = war.x + Math.cos(a) * 380;
      war.sy = war.y + Math.sin(a) * 380;
    }
    // (a ridge or a drift in the way: the warlord sets the ambush where it stands)
    const gap = Math.hypot(lead.x - war.sx, lead.y - war.sy);
    if (gap < war.best - 12) {
      war.best = gap;
      war.bestAt = w.elapsed;
    } else if (w.elapsed - war.bestAt > 10) {
      war.sx = lead.x;
      war.sy = lead.y;
    }
    const there = gap < 70 || Math.hypot(lead.x - war.x, lead.y - war.y) < (war.kind === "envoy" ? 330 : 450) || (war.sx === lead.x && war.sy === lead.y);
    if (war.kind === "envoy") {
      if (there || t > 300) {
        setPhase(w, war, "parley");
        war.demand = { gold: TRIBUTE.gold + TRIBUTE.perTier * c.tier, workers: TRIBUTE.workers, until: w.elapsed + DEMAND_WAIT };
        w.sfx("roar", lead.x, lead.y, 1.2, 0.4);
        w.alarm(lead.x, lead.y, 300, 0.3, "😨", false);
        w.headline("📜", `The Yeti warlord stands at our gates and demands tribute: bow and pay ${war.demand.gold} gold, or hand over ${war.demand.workers} workers to labour at their castle. Refuse, and it's war.`, lead.x, lead.y);
      }
      return;
    }
    // (something on them before the ambush is set: straight into the fight)
    const jumped = foes.some((f) => party.some((d) => Math.hypot(f.x - d.x, f.y - d.y) < 200));
    if (jumped) setPhase(w, war, "attack");
    else if (there || t > 140) setPhase(w, war, "ambush");
    else if (!foes.length && t > 60) endWar(w, c, false);
    return;
  }
  if (war.phase === "ambush") {
    const sprung = foes.some((f) => party.some((d) => Math.hypot(f.x - d.x, f.y - d.y) < AMBUSH_R));
    if (sprung || t > AMBUSH_WAIT) {
      setPhase(w, war, "attack");
      w.alarm(lead.x, lead.y, 700, 0.9, "😱", false);
      w.sfx("roar", lead.x, lead.y, 1.4, 0.3);
      // one volley of ice from every Yeti at once
      for (const d of party) {
        d.hurlCd = 0;
        d.fear = 0;
      }
      if (w.inView(lead.x, lead.y, 400) || war.kind === "town" || w.flags.has("yetiWar") === false) {
        w.flags.add("yetiWar");
        w.headline("❄️", `AMBUSH! The Yeti war party burst up out of the snow on ${war.label}: a volley of ice from every one of them at once, then the charge!`, lead.x, lead.y);
      }
    } else if (!foes.length && t > 20) endWar(w, c, false);
    return;
  }
  if (war.phase === "parley") {
    // no answer in time is an answer
    if (war.demand && w.elapsed > war.demand.until) refuse(w, c, war, lead, "We gave the Yeti warlord no answer.");
    return;
  }
  if (war.phase === "attack") {
    const left = foesOf(w, war, 1000);
    if (!left.length) return endWar(w, c, true);
    if (t > WAR_LEN || party.filter((d) => d.health > dinoFit(d)).length < 2) return endWar(w, c, false);
    // the enemy over a river of lava from them: they bridge it with ice and go on over (iceBridges.ts)
    const near = left.reduce((a, b) => (Math.hypot(a.x - lead.x, a.y - lead.y) < Math.hypot(b.x - lead.x, b.y - lead.y) ? a : b));
    bridgeTick(w, war, lead, party, near);
    return;
  }
  if (war.phase === "home") {
    // home the way they came: back through the passes (passRoutes.ts), over their ice bridges (or a new one)
    if (!bridgeTick(w, war, lead, party, gate)) followRoute(w, war, lead);
    if (party.every((d) => Math.hypot(d.x - gate.x, d.y - gate.y) < 220) || t > 150 + 25 * war.route.length) {
      c.war = null;
      for (const d of party) {
        d.hurry = false;
        setState(d, "idle", d.x, d.y);
      }
    }
  }
}
/** Yetis who've gone over the war's ice bridge (they're on with the war again). */
const crossed = new WeakSet<Dino>();
/**
 * A war party Yeti while the war goes over an ice bridge: to its near end, then over to the far end (the lava's
 * no place to cut a corner). False once it's across.
 */
function goOver(w: World, war: War, d: Dino) {
  const o = war.over;
  if (!o || crossed.has(d)) return false;
  const a = { x: (o.a.tx + 0.5) * TILE, y: (o.a.ty + 0.5) * TILE };
  const b = { x: (o.b.tx + 0.5) * TILE, y: (o.b.ty + 0.5) * TILE };
  if (Math.hypot(d.x - b.x, d.y - b.y) < 40) {
    crossed.add(d);
    return false;
  }
  // (past halfway, or at the near end: on over; else to the near end first)
  const past = (d.x - (a.x + b.x) / 2) * (b.x - a.x) + (d.y - (a.y + b.y) / 2) * (b.y - a.y) > 0;
  const to = past || Math.hypot(d.x - a.x, d.y - a.y) < 30 ? b : a;
  d.hurry = true;
  if (d.state !== "wander" || Math.hypot(d.tx - to.x, d.ty - to.y) > 4) setState(d, "wander", to.x, to.y);
  return true;
}

/** A war party Yeti while the ice bridge goes up: at the bank in a line, facing over the lava, breathing the cold into it. */
function atTheBank(w: World, war: War, d: Dino) {
  const br = war.bridge!;
  const k = war.ids.indexOf(d.id);
  const ax = (br.a.tx + 0.5) * TILE;
  const ay = (br.a.ty + 0.5) * TILE;
  const bx = (br.b.tx + 0.5) * TILE;
  const by = (br.b.ty + 0.5) * TILE;
  const len = Math.hypot(bx - ax, by - ay) || 1;
  // (along the bank, either side of where the deck starts, a step back from the lava)
  const along = ((k % 5) - 2) * 26;
  const back = 18 + Math.floor(k / 5) * 26;
  const p = { x: ax - ((by - ay) / len) * along - ((bx - ax) / len) * back, y: ay + ((bx - ax) / len) * along - ((by - ay) / len) * back };
  if (Math.hypot(d.x - p.x, d.y - p.y) > 16) setState(d, "wander", p.x, p.y);
  else {
    if (d.state !== "idle") setState(d, "idle", d.x, d.y);
    if ((Math.floor(w.elapsed) + d.id) % 4 === 0) emote(d, d.id % 2 ? "🧊" : "❄️", 1);
  }
  d.dir = bx > d.x ? 1 : -1;
  return true;
}

/** Hurt worse than this, a Yeti sits a war out (and a war party that's mostly down pulls back). */
const dinoFit = (_d: Dino) => 0.35;

function setPhase(w: World, war: War, phase: Phase) {
  war.phase = phase;
  war.since = w.elapsed;
  war.bestAt = w.elapsed;
  for (const d of w.dinos) if (war.ids.includes(d.id)) d.think = 0;
}

function endWar(w: World, c: Clan, won: boolean) {
  const war = c.war;
  if (!war) return;
  c.wars++;
  // (peace between wars: longer while the castle's still going up, so they get it built)
  c.nextWar = w.elapsed + WAR_EVERY * (c.built >= 1 ? 0.85 : BUILDING_PEACE);
  if (war.phase !== "muster" && war.kind !== "envoy") {
    const where = { x: war.x, y: war.y };
    if (won) w.headline("🏔️", `The Yeti war party routed ${war.label}! They roar their victory and march home to their castle.`, where.x, where.y);
    else if (war.phase === "attack") w.toast("❄️", `The Yeti war party has pulled back from ${war.label} and is marching home.`, where.x, where.y);
  }
  war.phase = "home";
  war.since = w.elapsed;
  // the way home: back through the mountains by the ways through they know
  const lead = w.dinos.find((d) => d.id === war.leader);
  const site = castleSite(w);
  if (lead && site) {
    war.route = warPath(w, lead, gateOf(site));
    war.wp = 0;
    war.best = Infinity;
    war.bestAt = w.elapsed;
  }
  for (const d of w.dinos) if (war.ids.includes(d.id)) {
    d.targetId = 0;
    d.think = 0;
    if (won) emote(d, "💪", 2);
  }
}

/* ------------------------------ a clan Yeti's brain ------------------------------ */

/** On the march / out at war: it goes where its warlord leads, off the snow too. */
export function atWar(w: World, d: Dino) {
  const war = clans.get(w)?.war;
  return !!war && war.phase !== "muster" && war.ids.includes(d.id) && inClan(w, d);
}
/** Still worth chasing in a war: round the enemy's ground. */
export function warChaseOk(w: World, d: Dino, x: number, y: number) {
  const war = clans.get(w)?.war;
  return !!war && war.phase === "attack" && war.ids.includes(d.id) && Math.hypot(x - war.x, y - war.y) < 1100;
}
/** Carrying a quarried block back to the castle (for the art). */
export const carryingBlock = (d: Dino) => jobs.get(d)?.kind === "carry";
/** Quarrying a block off the mountain (for the art: arms up, chips flying). */
export const quarrying = (d: Dino) => jobs.get(d)?.kind === "quarry";

/** Its place in the wedge behind the warlord (px), facing from (fx, fy) to (tx, ty). */
function slot(war: War, d: Dino, lead: Dino, tx: number, ty: number) {
  const k = war.ids.indexOf(d.id);
  const a = Math.atan2(ty - lead.y, tx - lead.x);
  const row = Math.ceil(k / 2);
  const side = k % 2 ? 1 : -1;
  const back = row * 46;
  const off = row * 42 * side;
  return { x: lead.x - Math.cos(a) * back - Math.sin(a) * off, y: lead.y - Math.sin(a) * back + Math.cos(a) * off };
}

/**
 * A clan Yeti at war (from yetiThink, before anything else it'd do). True = decided. False = it's chasing
 * someone already (snowAct runs the fight) or it isn't in this war.
 */
export function clanWarThink(w: World, d: Dino): boolean {
  const c = clans.get(w);
  const war = c?.war;
  if (!c || !war || !war.ids.includes(d.id) || !inClan(w, d)) return false;
  const site = castleSite(w);
  if (!site) return false;
  const gate = gateOf(site);
  const lead = w.dinos.find((o) => o.id === war.leader) ?? d;
  const isLead = lead === d;
  // (quick-march to the muster and home again; on the march the warlord sets the pace and the rest hurry to keep their places)
  d.hurry = war.phase === "muster" || war.phase === "home";
  // (a war party stands its ground: nothing out there scares it)
  d.fear = 0;
  switch (war.phase) {
    case "muster": {
      const k = war.ids.indexOf(d.id);
      const spot = { x: gate.x + ((k % 4) - 1.5) * 40, y: gate.y + Math.floor(k / 4) * 36 };
      if (Math.hypot(d.x - spot.x, d.y - spot.y) > 14) setState(d, "wander", spot.x, spot.y);
      else if (d.state !== "idle") setState(d, "idle", d.x, d.y);
      d.dir = 1;
      return true;
    }
    case "parley": {
      // the warlord in front, its spearmen at its shoulders, all facing our town
      const k = war.ids.indexOf(d.id);
      const a = Math.atan2(w.camp.y - war.sy, w.camp.x - war.sx);
      const p = isLead ? { x: war.sx, y: war.sy } : { x: war.sx - Math.cos(a) * 40 - Math.sin(a) * 50 * (k % 2 ? 1 : -1), y: war.sy - Math.sin(a) * 40 + Math.cos(a) * 50 * (k % 2 ? 1 : -1) };
      if (Math.hypot(d.x - p.x, d.y - p.y) > 14) setState(d, "wander", p.x, p.y);
      else if (d.state !== "idle") setState(d, "idle", d.x, d.y);
      d.dir = w.camp.x > d.x ? 1 : -1;
      return true;
    }
    case "march": {
      if (war.bridge) return atTheBank(w, war, d);
      if (goOver(w, war, d)) return true;
      const wpt = war.route[war.wp] ?? { x: war.sx, y: war.sy };
      if (isLead) {
        setState(d, "wander", wpt.x, wpt.y);
        if (d.stateT < 0.2) emote(d, war.kind === "envoy" ? "📜" : "🚩", 2);
      } else {
        const p = slot(war, d, lead, wpt.x, wpt.y);
        d.hurry = Math.hypot(d.x - p.x, d.y - p.y) > 40;
        setState(d, "wander", p.x, p.y);
      }
      return true;
    }
    case "ambush": {
      // gone to ground round the warlord: still as drifts
      const p = isLead ? { x: war.sx, y: war.sy } : slot(war, d, lead, war.x, war.y);
      if (Math.hypot(d.x - p.x, d.y - p.y) > 20) setState(d, "wander", p.x, p.y);
      else if (d.state !== "stalk") setState(d, "stalk", d.x, d.y);
      d.dir = war.x > d.x ? 1 : -1;
      return true;
    }
    case "attack": {
      if (war.bridge) return atTheBank(w, war, d);
      if (goOver(w, war, d)) return true;
      if (d.state === "chase" && d.targetId) return false;
      const foes = foesOf(w, war, 1000);
      if (!foes.length) return true;
      // spread over them: each Yeti the nearest it can reach, the warlord the biggest threat (the nearest to it)
      const f = foes.reduce((a, b) => (Math.hypot(a.x - d.x, a.y - d.y) < Math.hypot(b.x - d.x, b.y - d.y) ? a : b));
      d.targetId = f.id;
      d.dir = f.x > d.x ? 1 : -1;
      setState(d, "roar", d.x, d.y);
      return true;
    }
    case "home": {
      if (war.bridge) return atTheBank(w, war, d);
      if (goOver(w, war, d)) return true;
      const k = war.ids.indexOf(d.id);
      // home in a column behind the warlord (back through the mountains by the passes: passRoutes.ts)
      const to = war.route[war.wp] ?? gate;
      if (isLead) setState(d, "wander", to.x, to.y);
      else {
        const p = slot(war, d, lead, to.x, to.y);
        setState(d, "wander", k % 2 ? p.x : lead.x - (p.x - lead.x) * 0.2, p.y);
      }
      return true;
    }
  }
}

/**
 * A clan Yeti at home (from yetiThink, once there's nothing to fight): building the castle by day, sleeping in it
 * by night once its walls are up. True = decided.
 */
export function clanHomeThink(w: World, d: Dino): boolean {
  const c = clans.get(w);
  if (!c?.formed || !inClan(w, d) || c.war?.ids.includes(d.id)) return false;
  const site = castleSite(w);
  if (!site) return false;
  const gate = gateOf(site);
  d.hurry = false;
  // the sentries: two of them march their beat along the front of the castle, day and night, turning
  // smartly at each end (military style), while the rest build or sleep
  const k = sentryOf(w, d);
  if (k >= 0 && c.built >= 0.3) {
    jobs.delete(d);
    const side = k === 0 ? -1 : 1;
    const leg = Math.floor((w.elapsed + k * 5) / BEAT.leg) % 2;
    const beat = beatOf(w, site, gate.y + 18, side);
    const end = { x: site.x + side * (leg ? beat.b : beat.a), y: beat.y };
    if (Math.hypot(d.x - end.x, d.y - end.y) > 10) {
      if (d.state !== "wander" || Math.hypot(d.tx - end.x, d.ty - end.y) > 4) setState(d, "wander", end.x, end.y);
    } else if (d.state !== "idle") {
      // the about-face: stand to, facing out
      setState(d, "idle", d.x, d.y);
      d.dir = 1;
    }
    return true;
  }
  // summer: drill in ranks in front of the castle, spears thrusting, bows loosing at the butts (yetiArms.ts)
  drilling.set(d, false);
  if (summer(w) && w.daylight > 0.3 && c.built >= 0.3 && d !== warlord(w)) {
    jobs.delete(d);
    drilling.set(d, true);
    const drillers = clanYetis(w).filter((o) => o !== warlord(w) && sentryOf(w, o) < 0 && !c.war?.ids.includes(o.id)).sort((a, b) => a.id - b.id);
    const k = Math.max(0, drillers.indexOf(d));
    // the ranks step forward and back together (lockstep), every few seconds
    const step = Math.floor(w.elapsed / 4) % 2 ? 36 : 0;
    const spot = { x: site.x + ((k % 3) - 1) * 56, y: gate.y + 70 + Math.floor(k / 3) * 44 + step };
    if (Math.hypot(d.x - spot.x, d.y - spot.y) > 10) {
      if (d.state !== "wander" || Math.hypot(d.tx - spot.x, d.ty - spot.y) > 4) setState(d, "wander", spot.x, spot.y);
      return true;
    }
    if (d.state !== "idle") setState(d, "idle", d.x, d.y);
    d.dir = 1;
    const beat = Math.floor(w.elapsed * 2) % 6;
    if (beat === 0 && !d.hurlCd) {
      // archers loose at the butts; spearmen thrust as one
      if (!practice(w, d, site.x + 260, gate.y + 120 + (k % 2) * 30)) d.strike = 1;
      d.hurlCd = 2.5;
    }
    return true;
  }
  // night: inside the walls once there are walls (else the old caves)
  if (w.daylight < 0.22) {
    jobs.delete(d);
    if (c.built < 0.45) return false;
    const k = d.id % 5;
    const bed = { x: site.x + (k - 2) * 26, y: site.y - 10 + (k % 2) * 14 };
    if (Math.hypot(d.x - bed.x, d.y - bed.y) > 18) setState(d, "wander", bed.x, bed.y);
    else if (d.state !== "sleep") setState(d, "sleep", d.x, d.y);
    return true;
  }
  if (d.state === "sleep") setState(d, "idle", d.x, d.y);
  // the warlord keeps watch at the gate while the rest build
  if (d === warlord(w) && clanYetis(w).length > 2) {
    jobs.delete(d);
    if (Math.hypot(d.x - gate.x, d.y - gate.y) > 20) setState(d, "wander", gate.x, gate.y + 10);
    else if (d.state !== "idle") setState(d, "idle", d.x, d.y);
    return true;
  }
  // a finished castle: they stroll the snowfield round it
  if (c.built >= 1) {
    if (d.state === "wander" && Math.hypot(d.tx - d.x, d.ty - d.y) > 12 && d.stateT < 20) return true;
    const a = ((w.elapsed * 0.05 + d.id * 1.7) % (Math.PI * 2));
    const p = { x: site.x + Math.cos(a) * 220, y: site.y + 60 + Math.sin(a) * 110 };
    if (snowGround(w, p.x, p.y) && w.nav.passable("dino", p.x, p.y)) setState(d, "wander", p.x, p.y);
    else setState(d, "wander", gate.x, gate.y + 20);
    return true;
  }
  const job = jobs.get(d);
  if (job?.kind === "carry") {
    const drop = { x: site.x + ((d.id % 5) - 2) * 28, y: site.y + 20 };
    if (Math.hypot(d.x - drop.x, d.y - drop.y) < 40) {
      jobs.delete(d);
      setBlock(w, c, site);
      emote(d, "🧱", 1.2);
      setState(d, "idle", d.x, d.y);
    } else setState(d, "wander", drop.x, drop.y);
    return true;
  }
  if (job?.kind === "quarry") {
    if (Math.hypot(d.x - job.x, d.y - job.y) > 22) {
      setState(d, "wander", job.x, job.y);
      job.at = 0;
      return true;
    }
    if (!job.at) {
      job.at = w.elapsed;
      setState(d, "idle", d.x, d.y);
    }
    // prising a block off the mountain: arms up and down, chips of stone and snow flying
    d.strike = 1;
    if (w.inView(d.x, d.y, 60)) w.particles.burst(P.Rock, d.x + d.dir * 14, d.y - 6, 2, 40, { z: 20, vz: 50, g: 200, size: 3, max: 0.6, color: "#a9a49b" });
    if (w.elapsed - job.at > 3.5) {
      jobs.set(d, { kind: "carry" });
      w.sfx("thud", d.x, d.y, 0.6, 0.6);
    }
    return true;
  }
  // off to quarry another block: its own spot on the snowfield round the castle
  const a = d.id * 2.39996 + c.built * 7;
  for (let k = 0; k < 8; k++) {
    const r = QUARRY.min + ((d.id * 37 + k * 53) % (QUARRY.max - QUARRY.min));
    const ang = a + k * 0.8;
    const x = site.x + Math.cos(ang) * r;
    const y = site.y + 30 + Math.sin(ang) * r * 0.7;
    if (snowGround(w, x, y) && w.nav.passable("dino", x, y) && snowPath(w, site, { x, y })) {
      jobs.set(d, { kind: "quarry", x, y, at: 0 });
      setState(d, "wander", x, y);
      return true;
    }
  }
  return false;
}

/** A sentry's beat on this side: the longest open run along a row in front of the castle (its two ends, px from the gate's x). */
function beatOf(w: World, site: { x: number; y: number }, y0: number, side: number) {
  let best = { y: y0, a: BEAT.from, b: BEAT.from + 40, len: -1 };
  for (const y of [y0, y0 + 26, y0 + 52, y0 - 20]) {
    let start = -1;
    for (let x = 40; x <= BEAT.to + 16; x += 16) {
      const open = x <= BEAT.to && w.nav.passable("dino", site.x + side * x, y);
      if (open && start < 0) start = x;
      if (!open && start >= 0) {
        const len = x - 16 - start;
        if (len > best.len + 20) best = { y, a: start, b: x - 16, len };
        start = -1;
      }
    }
  }
  return best;
}

/** The sentries: the next two eldest after the warlord (index 0 / 1) when the clan has four or more at home; else -1. */
function sentryOf(w: World, d: Dino) {
  const c = clans.get(w);
  const site = castleSite(w);
  if (!c || !site) return -1;
  const home = clanYetis(w).filter((o) => !c.war?.ids.includes(o.id));
  if (home.length < 4) return -1;
  const lord = warlord(w);
  // the watch is kept by the same two till one falls, goes to war or strays far; a gap is filled by the
  // nearest at the castle (one held up across the mountain can't stand a watch here)
  const fit = (o: Dino | undefined) => !!o && o !== lord && home.includes(o) && Math.hypot(o.x - site.x, o.y - site.y - 70) < 900;
  for (let i = 0; i < 2; i++) {
    if (fit(home.find((o) => o.id === c.sentries[i]))) continue;
    const pick = home
      .filter((o) => fit(o) && !c.sentries.includes(o.id) && Math.hypot(o.x - site.x, o.y - site.y - 70) < 450)
      .sort((a, b) => Math.hypot(a.x - site.x, a.y - site.y) - Math.hypot(b.x - site.x, b.y - site.y) || a.id - b.id)[0];
    c.sentries[i] = pick ? pick.id : 0;
  }
  return c.sentries.indexOf(d.id);
}

/** On sentry duty at the castle (for the art + tests). */
export const isSentry = (w: World, d: Dino) => inClan(w, d) && sentryOf(w, d) >= 0;

/** One more block set in the castle (and a word when a stage is done). */
function setBlock(w: World, c: Clan, site: { x: number; y: number }) {
  const before = c.built;
  c.built = Math.min(1, c.built + 1 / CASTLE_BLOCKS);
  w.sfx("thud", site.x, site.y, 0.8, 0.5);
  w.particles.burst(P.Poof, site.x, site.y - 20, 6, 40, { size: 10, max: 0.7, color: "rgba(235,245,255,0.8)" });
  const stages: [number, string][] = [
    [0.02, "The Yeti clan has laid the first blocks of their castle on the high snowfield!"],
    [0.3, "The Yeti castle's footings are done: the curtain walls are going up."],
    [0.55, "The Yeti castle's walls stand: the clan sleeps inside them now. Corner towers next."],
    [0.8, "The Yeti castle's towers are up: they're raising the great keep."],
    [1, "The Yeti clan's castle is finished: a huge fortress of stone and snow on the peaks, with frost-blue banners. It draws more Yetis down from the high snow, and the clan goes to war more often now."],
  ];
  for (const [at, text] of stages) if (before < at && c.built >= at) w.toast("🏰", text, site.x, site.y);
}

/* ------------------------------ save ------------------------------ */

export function saveClan(w: World) {
  const c = clans.get(w);
  return c ? {
    built: Math.round(c.built * 1000) / 1000,
    grudge: Math.max(0, Math.round(c.grudgeUntil - w.elapsed)),
    fallen: Math.max(0, Math.round(c.fallenUntil - w.elapsed)),
    gold: c.gold, tier: c.tier, drill: Math.round(c.drill),
    submit: Math.max(0, Math.round(c.submitUntil - w.elapsed)),
    demand: Math.max(0, Math.round(c.nextDemand - w.elapsed)),
    // (still a clan, and at war, after a load: nobody has to band together or muster again)
    formed: c.formed || undefined,
    war: c.war ? (JSON.parse(JSON.stringify(c.war)) as War) : undefined,
    nextWar: Math.max(0, Math.round(c.nextWar - w.elapsed)),
  } : undefined;
}
export function loadClan(w: World, d: { built?: number; grudge?: number; fallen?: number; gold?: number; tier?: number; drill?: number; submit?: number; demand?: number; formed?: boolean; war?: War; nextWar?: number } | undefined) {
  const c = clanOf(w);
  c.built = Math.max(0, Math.min(1, d?.built ?? 0));
  c.grudgeUntil = d?.grudge ? w.elapsed + d.grudge : 0;
  c.fallenUntil = d?.fallen ? w.elapsed + d.fallen : 0;
  c.gold = d?.gold ?? 0;
  c.tier = Math.max(0, Math.min(TOP_TIER, d?.tier ?? 0));
  c.drill = d?.drill ?? 0;
  c.submitUntil = d?.submit ? w.elapsed + d.submit : 0;
  c.nextDemand = d?.demand ? w.elapsed + d.demand : 0;
  if (d?.formed) c.formed = true;
  if (d?.war) c.war = d.war;
  if (d?.nextWar !== undefined) c.nextWar = w.elapsed + d.nextWar;
}
/** For the inspect panel / tests. */
export function clanInfo(w: World) {
  const c = clans.get(w);
  return { formed: !!c?.formed, fallen: !!c && c.fallenUntil > w.elapsed, tier: c?.tier ?? 0, gold: c?.gold ?? 0, submitted: !!c && c.submitUntil > w.elapsed, built: c?.built ?? 0, war: c?.war ? { kind: c.war.kind, phase: c.war.phase, n: c.war.ids.length, label: c.war.label } : null, grudge: !!c && c.grudgeUntil > w.elapsed };
}
/* ------------------------------ tribute ------------------------------ */

/** The warlord's envoy waiting at our gates for an answer (for the card on screen), or null. */
export function yetiDemand(w: World): { gold: number; workers: number; left: number; x: number; y: number; haveGold: number; canGive: number } | null {
  const war = clans.get(w)?.war;
  if (!war || war.kind !== "envoy" || war.phase !== "parley" || !war.demand) return null;
  return { gold: war.demand.gold, workers: war.demand.workers, left: Math.max(0, Math.ceil(war.demand.until - w.elapsed)), x: war.sx, y: war.sy, haveGold: Math.floor(w.camp.stock.gold), canGive: canGive(w).length };
}

/** Answer the warlord: bow + pay gold, hand over workers, or refuse (war). Returns why it can't be done, or null. */
export function answerDemand(w: World, choice: "gold" | "workers" | "refuse"): string | null {
  const c = clans.get(w);
  const war = c?.war;
  if (!c || !war || war.kind !== "envoy" || war.phase !== "parley" || !war.demand) return "There's no Yeti envoy waiting.";
  const lead = w.dinos.find((d) => d.id === war.leader);
  if (!lead) return "The envoy has gone.";
  if (choice === "refuse") {
    refuse(w, c, war, lead, "We refused the Yeti warlord.");
    return null;
  }
  if (choice === "gold") {
    if (w.camp.stock.gold < war.demand.gold) return `We only have ${Math.floor(w.camp.stock.gold)} gold: they want ${war.demand.gold}.`;
    w.camp.stock.gold -= war.demand.gold;
    c.gold += war.demand.gold;
    w.toast("🙇", `We bowed to the Yeti warlord and paid ${war.demand.gold} gold. It grunts, satisfied: their castle will shine with it, and the clan leaves our town alone for now.`, lead.x, lead.y);
  } else {
    if (canGive(w).length < war.demand.workers + 2) return "We can't spare that many people.";
    const given = giveWorkers(w, war.demand.workers, lead.x, lead.y);
    w.toast("🙇", `We bowed and handed ${given.map((h) => h.name).join(" and ")} over to the Yeti clan. They'll labour at the castle now, in white yeti fur. The clan leaves our town alone for now.`, lead.x, lead.y);
  }
  // our people near the envoy bow low
  for (const h of w.humans) if (!h.stranger && !h.child && Math.hypot(h.x - lead.x, h.y - lead.y) < 500) say(h, "🙇", 2.5);
  c.submitUntil = w.elapsed + SUBMIT_FOR;
  c.nextDemand = w.elapsed + DEMAND_EVERY;
  emote(lead, "😤", 2);
  war.demand = undefined;
  endWar(w, c, false);
  return null;
}

/** No tribute: the warlord roars, and its escort attacks there and then; the clan is at war with us. */
function refuse(w: World, c: Clan, war: War, lead: Dino, why: string) {
  war.demand = undefined;
  war.kind = "town";
  war.label = "our town";
  war.x = w.camp.x;
  war.y = w.camp.y;
  c.grudgeUntil = w.elapsed + GRUDGE;
  c.nextDemand = w.elapsed + DEMAND_EVERY;
  setPhase(w, war, "attack");
  w.sfx("roar", lead.x, lead.y, 1.5, 0.3);
  w.alarm(lead.x, lead.y, 700, 0.9, "😱", false);
  w.headline("⚔️", `${why} It roars WAR: its spearmen attack, and the whole clan is our enemy now.`, lead.x, lead.y);
}

/* ------------------------------ the way over the mountains ------------------------------ */

/**
 * A war party's way from (a) to (b): a waypoint every ROUTE_STEP px, each moved up onto the highest walkable
 * ground (snow best) within a few hundred px of the straight line. They keep to the ridges + snowfields.
 */
/**
 * A war party's whole way from a to b: through the mountains in the way by the passes + valleys (the ones the
 * clan knows; else the nearest, to find: passRoutes.ts), and along the high ground on the open stretches between.
 */
function warPath(w: World, a: { x: number; y: number }, b: { x: number; y: number }) {
  const via = routeThrough(w, "yetis", a, b);
  const out: { x: number; y: number }[] = [];
  // (the open stretch up to the first way through, and on from the last: along the high ground)
  out.push(...mountainRoute(w, a, via[0] ?? b));
  if (via.length) {
    out.push(...via);
    out.push(...mountainRoute(w, via[via.length - 1], b));
  }
  return out;
}

/**
 * A river of lava across the warlord's way (toward the next waypoint, or `end`): the war party halts at the bank
 * and lays an ice bridge over it, everyone at the bank working. True while they're at it.
 */
function bridgeTick(w: World, war: War, lead: Dino, party: Dino[], end: { x: number; y: number }) {
  // going over one: till they're all across (or it's taken too long)
  if (war.over) {
    const far = { x: (war.over.b.tx + 0.5) * TILE, y: (war.over.b.ty + 0.5) * TILE };
    if (party.every((d) => crossed.has(d) || Math.hypot(d.x - far.x, d.y - far.y) < 60) || w.elapsed - war.over.at > 60) {
      war.over = undefined;
      for (const d of party) crossed.delete(d);
    }
    return false;
  }
  if (!war.bridge) {
    const to = war.phase === "attack" ? end : war.route[war.wp] ?? end;
    const x = lavaAcross(w, lead.x, lead.y, to.x, to.y);
    if (!x) return false;
    // (one of their bridges is right there: over it they go)
    if (x.existing) {
      war.over = { a: x.a, b: x.b, at: w.elapsed };
      return false;
    }
    war.bridge = { a: x.a, b: x.b };
    w.sfx("roar", lead.x, lead.y, 1, 0.5);
    emote(lead, "🧊", 2);
    if (!w.flags.has("iceBridgeStart") && w.inView(lead.x, lead.y, 400)) {
      w.flags.add("iceBridgeStart");
      w.toast("🧊", "The Yeti war party has come to a river of LAVA... and they're not turning back: they're breathing the cold into it and laying an ICE BRIDGE across!", lead.x, lead.y);
    }
  }
  const br = startBridge(w, war.bridge.a, war.bridge.b);
  if (!br) {
    war.bridge = undefined;
    return false;
  }
  const bank = { x: (war.bridge.a.tx + 0.5) * TILE, y: (war.bridge.a.ty + 0.5) * TILE };
  const crew = party.filter((d) => Math.hypot(d.x - bank.x, d.y - bank.y) < 170).length;
  // frost blown over the lava, steam hissing up off it
  if (crew && w.inView(bank.x, bank.y, 300)) {
    const i = br.steps[Math.min(br.steps.length - 1, Math.floor(br.built * br.steps.length))][0];
    const px = (i % MAP_W) * TILE + TILE / 2;
    const py = Math.floor(i / MAP_W) * TILE + TILE / 2;
    w.particles.burst(P.Steam, px, py, 4, 30, { z: 8, vz: 50, size: 12, max: 1.1, color: "rgba(230,240,250,0.7)" });
  }
  if (layIce(w, br, crew, 0.5)) {
    war.over = { a: war.bridge.a, b: war.bridge.b, at: w.elapsed };
    war.bridge = undefined;
    war.best = Infinity;
    war.bestAt = w.elapsed;
    emote(lead, "💪", 1.6);
    return false;
  }
  // (working at it: not stuck)
  war.best = Infinity;
  war.bestAt = w.elapsed;
  return true;
}

/**
 * On along the route (the march out, or home): true while there are waypoints left. One the warlord can't get any
 * nearer to is passed by; it learns the ways through it comes near.
 */
function followRoute(w: World, war: War, lead: Dino) {
  if (Math.floor(w.elapsed * 2) % 2 === 0) spotWays(w, "yetis", lead.x, lead.y);
  const wpt = war.route[war.wp];
  if (!wpt) return false;
  const g = Math.hypot(lead.x - wpt.x, lead.y - wpt.y);
  if (g < 80) {
    war.wp++;
    war.best = Infinity;
    war.bestAt = w.elapsed;
  } else if (g < war.best - 12) {
    war.best = g;
    war.bestAt = w.elapsed;
  } else if (w.elapsed - war.bestAt > 8) {
    war.wp++;
    war.best = Infinity;
    war.bestAt = w.elapsed;
  }
  return war.wp < war.route.length;
}

function mountainRoute(w: World, a: { x: number; y: number }, b: { x: number; y: number }) {
  const out: { x: number; y: number }[] = [];
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.floor(len / ROUTE_STEP);
  const t = w.terrain;
  for (let k = 1; k < n; k++) {
    const px = a.x + ((b.x - a.x) * k) / n;
    const py = a.y + ((b.y - a.y) * k) / n;
    let best: { x: number; y: number } | null = null;
    let bs = -Infinity;
    for (let dy = -8; dy <= 8; dy += 2) for (let dx = -8; dx <= 8; dx += 2) {
      const x = px + dx * TILE;
      const y = py + dy * TILE;
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H || !w.nav.passable("bigDino", x, y)) continue;
      const score = t.elev[ty * MAP_W + tx] * 3 + (snowGround(w, x, y) ? 0.8 : 0) - Math.hypot(dx, dy) * 0.05;
      if (score > bs) {
        bs = score;
        best = { x, y };
      }
    }
    if (best) out.push(best);
  }
  return out;
}

/** Tests: the war's waypoints + whether it's stealthy. */
export function warRoute(w: World) {
  const war = clans.get(w)?.war;
  return war ? { route: war.route, stealth: war.stealth, kind: war.kind, phase: war.phase } : null;
}
/** Tests: the warlord's next demand now. */
export function demandNow(w: World) {
  const c = clanOf(w);
  c.nextDemand = w.elapsed;
  c.nextWar = w.elapsed;
}

/** A thrall set a block in the castle (yetiTribute.ts): half a Yeti's. */
export function thrallBlock(w: World) {
  const c = clans.get(w);
  const site = castleSite(w);
  if (!c || !site || c.built >= 1) return;
  c.built = Math.min(1, c.built + 0.5 / CASTLE_BLOCKS);
}

/* ------------------------------ dragon fire ------------------------------ */

const meltToast = new WeakMap<World, number>();
/**
 * A fire dragon's breath lands at (x, y) (dragons.ts, dragonKeep.ts): it burns any Yeti in it, right through
 * their armour (fire is the one thing that kills them), and melts the castle's snow + ice and the stone with it.
 */
export function dragonFireAt(w: World, x: number, y: number, r: number, mul: number, ours: boolean) {
  for (const d of w.dinos) {
    if (d.species !== "yeti" || d.owner || d.health <= 0 || Math.hypot(d.x - x, d.y - y) > r + 30) continue;
    d.health -= 0.22 * mul;
    emote(d, "🔥", 1);
    if (ours && inClan(w, d)) grudgeOn(w, d);
  }
  const c = clans.get(w);
  const s = castleSite(w);
  if (!c || !s || c.built <= 0) return;
  const dx = x - s.x;
  const dy = y - s.y;
  if (Math.abs(dx) > 160 * CASTLE_SCALE || dy < -150 * CASTLE_SCALE || dy > 30) return;
  c.built = Math.max(0, c.built - 0.006 * mul);
  w.particles.burst(P.Steam, x, y - 40, 5, 50, { vz: 50, size: 14, max: 1.4, color: "rgba(235,240,245,0.7)" });
  w.sfx("hiss", x, y, 0.7, 0.6);
  if (ours && c.formed) grudgeOn(w, null);
  if (w.elapsed - (meltToast.get(w) ?? -1e9) > 60) {
    meltToast.set(w, w.elapsed);
    w.toast("🔥", "Dragon fire is melting the Yeti castle! Snow, ice and stone run off it in steaming streams.", x, y);
  }
}
const lavaToast = new WeakMap<World, number>();
/**
 * A lava boulder from the Lava Kingdom's catapults lands at (x, y) (lavaRoads.ts): if it's on the castle, it melts
 * and smashes some of it (`amt` of the whole). True = it hit the castle.
 */
export function lavaStrikeCastle(w: World, x: number, y: number, amt: number): boolean {
  const c = clans.get(w);
  const s = castleSite(w);
  if (!c || !s || c.built <= 0) return false;
  const dx = x - s.x;
  const dy = y - s.y;
  if (Math.abs(dx) > 160 * CASTLE_SCALE || dy < -150 * CASTLE_SCALE || dy > 40) return false;
  c.built = Math.max(0, c.built - amt);
  w.particles.burst(P.Steam, x, y - 50, 8, 60, { vz: 50, size: 16, max: 1.5, color: "rgba(235,240,245,0.75)" });
  w.sfx("hiss", x, y, 0.8, 0.6);
  if (w.elapsed - (lavaToast.get(w) ?? -1e9) > 90) {
    lavaToast.set(w, w.elapsed);
    w.toast("☄️", "A lava boulder smashed into the Yeti castle! Stone shatters and the snow and ice melt off it in steaming streams.", x, y);
  }
  return true;
}

function grudgeOn(w: World, d: Dino | null) {
  const c = clans.get(w);
  if (!c) return;
  const at = d ?? castleSite(w) ?? { x: 0, y: 0 };
  grudge(w, c, at, "Our dragon burned the Yeti clan! They love a war: the whole clan has turned on us.");
}

/** Is this Yeti in the war party (mustering, marching or fighting)? (The rest of the clan stays home.) */
export function inWarParty(w: World, d: Dino) {
  return !!clans.get(w)?.war?.ids.includes(d.id);
}
/** Tests: start the next war now. */
export function warNow(w: World) {
  clanOf(w).nextWar = w.elapsed;
}
