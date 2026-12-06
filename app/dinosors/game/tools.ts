/* ------------------------------------------------------------------ */
/*  The toy box. Tool + option definitions (for the UI) and what each  */
/*  one does when it touches the world (for the engine).               */
/* ------------------------------------------------------------------ */
import { removeHuman } from "../sim/death";
import { placeHall } from "../sim/riderHall";
import { TECH } from "../data/facts";
import { BERRIES } from "../data/berries";
import { CIV_TECH, LIFT, type CivTechId } from "../data/civ";
import { BUILDINGS, HOUSING, NODES, SCORPION_TIERS, TENT_STAGES, type Cost } from "../data/colony";
import { SHELTER_STAGES } from "../data/facts";
import { sp } from "../data/species";
import { adoptDam, isBeaver } from "../sim/beavers";
import { addHuman } from "../sim/humans";
import { MAX_CLANS } from "../sim/rivals";
import { P } from "../sim/particles";
import { leaveScorpion } from "../sim/tasks";
import { ringFire } from "../sim/shade";
import { placeDragonEgg } from "../sim/dragonNests";
import { BREEDS, type DragonBreed } from "../data/dragons";
import { makePlant } from "../sim/plants";
import { clearPlantsUnderBuilds } from "../sim/buildClear";
import { peopleCap } from "../sim/population";
import { isWaterTile, isWalkTile } from "../sim/terrain";
import { placeLavaFolk } from "../sim/lavaFolk";
import { placeOrcPack } from "../sim/lavaOrcs";
import { awaken as awakenStoneFolk } from "../sim/stoneFolk";
import { MAP_W, MAX_PEOPLE, T, TILE, type BuildingKind, type FarmCrop, type NodeKind, type PlantKind, type SpeciesId, type TechId, type WallKind, type WeatherKind } from "../sim/types";
import type { World } from "../sim/world";
import { GROUP_INFO } from "../sim/folkGroups";

export type ToolId = "hand" | "dino" | "egg" | "food" | "plant" | "land" | "fire" | "weather" | "disaster" | "people" | "build" | "erase";
export type FoodOpt = "meat" | "fish" | "fruit" | "berries";
export type LandOpt = "water" | "rock" | "mud" | "grass" | NodeKind;
export type DisasterOpt = "lightning" | "meteor" | "volcano" | "quake" | "raid" | "dragon" | "supervolcano";
export type PeopleOpt = "adult" | "child" | "clan" | "treeFolk" | "seaFolk" | "sandFolk" | "snowFolk" | "lavaFolk" | "stoneFolk" | "orc" | "burntOrc";
/** How Tree / Sea / Sand People arrive with the People tool: a whole camp, or a group of them (folkGroups.ts). */
export type FolkGroupOpt = "camp" | "family" | "patrol" | "raid" | "caravan";
export type BuildOpt = "tent" | "hut" | "wall" | "stonewall" | "polywall" | "polygate" | "lavawall" | "lavagate" | "bonegate" | "megagate" | "levitate" | "gate" | "stairs" | "pulley" | "tower" | "scorpion" | "farm" | "campfire" | "cleanMud" | BuildingKind;

export interface ToolState {
  id: ToolId;
  species: SpeciesId;
  egg: SpeciesId;
  /** a dragon egg instead (the Eggs tool's dragon row) */
  dragonEgg: DragonBreed | null;
  food: FoodOpt;
  plant: PlantKind;
  land: LandOpt;
  weather: WeatherKind;
  disaster: DisasterOpt;
  people: PeopleOpt;
  folkGroup: FolkGroupOpt;
  build: BuildOpt;
  farmCrop: FarmCrop;
}

export const DEFAULT_TOOL: ToolState = {
  id: "hand",
  species: "trike",
  egg: "trike",
  dragonEgg: null,
  food: "meat",
  plant: "broadleaf",
  land: "water",
  weather: "rain",
  disaster: "lightning",
  people: "adult",
  folkGroup: "camp",
  build: "wall",
  farmCrop: "wheat",
};

export interface Opt<V extends string> {
  value: V;
  icon: string;
  label: string;
}

export const FOOD_OPTS: Opt<FoodOpt>[] = [
  { value: "meat", icon: "🍖", label: "Meat" },
  { value: "fish", icon: "🐟", label: "Fish" },
  { value: "fruit", icon: "🍎", label: "Fruit" },
  { value: "berries", icon: "🫐", label: "Berries" },
];
export const PLANT_OPTS: Opt<PlantKind>[] = [
  { value: "broadleaf", icon: "🌳", label: "Tree" },
  { value: "conifer", icon: "🌲", label: "Pine" },
  { value: "palm", icon: "🌴", label: "Palm" },
  { value: "fruit", icon: "🍎", label: "Fruit tree" },
  { value: "bush", icon: "🫐", label: "Berry bush" },
  { value: "fern", icon: "🌿", label: "Fern" },
  { value: "cycad", icon: "🪴", label: "Cycad" },
  { value: "reeds", icon: "🌾", label: "Reeds" },
];
export const FARM_CROP_OPTS: Opt<NonNullable<ToolState["farmCrop"]>>[] = [
  ...BERRIES.map((b) => ({ value: b.crop, icon: "🫐", label: b.name })),
  { value: "flower", icon: "🌼", label: "Flowers" },
  { value: "wheat", icon: "🌾", label: "Wheat" },
  { value: "barley", icon: "🌿", label: "Barley" },
  { value: "grape", icon: "🍇", label: "Vineyard" },
];
export const LAND_OPTS: Opt<LandOpt>[] = [
  { value: "water", icon: "💧", label: "Water" },
  { value: "rock", icon: "🪨", label: "Rock ground" },
  { value: "mud", icon: "🟤", label: "Mud" },
  { value: "grass", icon: "🟩", label: "Grass" },
  ...(["stone", "limestone", "clay", "flint", "salt", "tar", "coal", "copper", "iron", "silver", "gold", "quartz", "magnetite", "crystal", "diamond", "obsidian", "lavaStone", "meteorite", "fossil", "artifact"] satisfies NodeKind[]).map((kind) => ({ value: kind, icon: NODES[kind].icon, label: NODES[kind].name })),
];
export const WEATHER_OPTS: Opt<WeatherKind>[] = [
  { value: "clear", icon: "☀️", label: "Sun" },
  { value: "cloudy", icon: "⛅", label: "Clouds" },
  { value: "rain", icon: "🌦️", label: "Rain" },
  { value: "heavyRain", icon: "🌧️", label: "Downpour" },
  { value: "storm", icon: "⛈️", label: "Storm" },
  { value: "fog", icon: "🌫️", label: "Fog" },
  { value: "windy", icon: "💨", label: "Wind" },
  { value: "hot", icon: "🥵", label: "Heat" },
  { value: "snow", icon: "🌨️", label: "Snow" },
  { value: "blizzard", icon: "❄️", label: "Blizzard" },
];
export const DISASTER_OPTS: Opt<DisasterOpt>[] = [
  { value: "lightning", icon: "⚡", label: "Lightning" },
  { value: "meteor", icon: "☄️", label: "Meteor" },
  { value: "volcano", icon: "🌋", label: "Erupt!" },
  { value: "quake", icon: "🫨", label: "Quake" },
  { value: "raid", icon: "🥁", label: "Dino raid!" },
  { value: "dragon", icon: "🐉", label: "Dragon!" },
  { value: "supervolcano", icon: "☄️🌋", label: "SUPERVOLCANO" },
];
export const PEOPLE_OPTS: Opt<PeopleOpt>[] = [
  { value: "adult", icon: "🧔", label: "Cave person" },
  { value: "child", icon: "🧒", label: "Cave kid" },
  { value: "clan", icon: "🪓", label: "Neanderthal clan" },
  { value: "treeFolk", icon: "🌿", label: "Tree People camp" },
  { value: "seaFolk", icon: "🛶", label: "Sea People" },
  { value: "sandFolk", icon: "🐪", label: "Sand People" },
  { value: "snowFolk", icon: "🏔️", label: "Snow People" },
  { value: "lavaFolk", icon: "🌋", label: "Lava Monsters" },
  { value: "stoneFolk", icon: "🗿", label: "Stone People" },
  { value: "orc", icon: "👹", label: "Green Orcs" },
  { value: "burntOrc", icon: "👹", label: "Burnt Orcs" },
];
/** (only for the Tree, Sea + Sand People) */
export const FOLK_GROUP_OPTS: Opt<FolkGroupOpt>[] = [
  { value: "camp", icon: "⛺", label: "A whole camp" },
  { value: "family", icon: "👪", label: "A family" },
  { value: "patrol", icon: "🛡️", label: "A patrol" },
  { value: "raid", icon: "⚔️", label: "A raiding party" },
  { value: "caravan", icon: "🐪", label: "A caravan (Sand) / hunting party (Snow)" },
];
export const FOLK_PEOPLE = new Set<PeopleOpt>(["treeFolk", "seaFolk", "sandFolk", "snowFolk"]);

/** A new clan can't settle on top of our camp. */
export const CLAN_MIN_DIST = 700;
/** How many times one deposit can be heaped up with the place tool. */
export const PILE_MAX = 10;
export interface BuildDef extends Opt<BuildOpt> {
  cat: "homes" | "defense" | "work" | "land" | "wonders";
  cost: Cost;
  tech?: TechId;
  /** civilization research it needs */
  civ?: CivTechId;
  tip: string;
  /** drag to paint a line of them */
  line?: boolean;
  /** what it costs once the tribe builds it in stone (gates, stairs, towers) */
  stoneCost?: Cost;
}

const hutCost = () => SHELTER_STAGES.reduce<Cost>((c, s) => ({ ...c, [s.need]: (c[s.need] ?? 0) + s.n }), {});
const tentCost = () => TENT_STAGES.reduce<Cost>((c, s) => ({ ...c, [s.need]: (c[s.need] ?? 0) + s.n }), {});
const bld = (kind: BuildingKind, cat: BuildDef["cat"], line = false): BuildDef => ({ value: kind, icon: BUILDINGS[kind].icon, label: BUILDINGS[kind].name, cat, cost: BUILDINGS[kind].cost, tech: BUILDINGS[kind].tech, civ: BUILDINGS[kind].civ, tip: BUILDINGS[kind].tip, line });

export const BUILD_DEFS: BuildDef[] = [
  { value: "tent", icon: HOUSING[0].icon, label: "Tent", cat: "homes", cost: tentCost(), tip: `Quick shelter for ${HOUSING[0].cap}. Upgrade it later: tent → hut → house → stone house.` },
  { value: "hut", icon: HOUSING[2].icon, label: "Hut", cat: "homes", cost: hutCost(), tech: "axe", tip: `A wooden hut for ${HOUSING[2].cap}. Tap a finished home to upgrade it.` },
  { value: "campfire", icon: "🔥", label: "Campfire", cat: "homes", cost: { stick: 2 }, tech: "fire", tip: "Warmth, light and cooking. Scares small dinos. Once you can smelt iron, fires burn in iron baskets: safe on wooden decks + bridges." },
  bld("healer", "homes"),
  bld("canopy", "homes"),
  bld("seatRing", "homes"),
  bld("pavilion", "homes"),
  { value: "wall", icon: "🪵", label: "Wood wall", cat: "defense", cost: { stick: 2 }, tech: "palisade", tip: "Drag to draw. Dinos can't walk through (but can bash it).", line: true },
  { value: "stonewall", icon: "🧱", label: "Stone wall", cat: "defense", cost: { stone: 2 }, tech: "stonewall", tip: "Drag to draw. Much tougher. Draw over wood walls to upgrade them.", line: true },
  { value: "gate", icon: "🚪", label: "Gate", cat: "defense", cost: { wood: 2 }, stoneCost: { stone: 3 }, tech: "palisade", tip: "Put it in a wall. People use the side door; dinos only get through when it's open. Closes itself when danger comes." },
  { value: "bonegate", icon: "🦴", label: "Bone gate", cat: "defense", cost: { bone: 5 }, tech: "palisade", tip: "The grand entrance: giant crossed tusks, a dino rib-cage arch to walk through and bone doors that shut dinos out. Tap a gap, a wall or an old gate to put one in." },
  { value: "megagate", icon: "🦈", label: "Megalodon gate", cat: "defense", cost: { bone: 3 }, tech: "palisade", tip: "A colossal shark mouth across the water between your walls: tap the river and its jaws span it bank to bank (🦴 3 bones per tile). Shut by default: dinos and strangers can't get past the teeth, our people walk the jaw. Tap it to open it for everyone." },
  { value: "stairs", icon: "🪜", label: "Ladder", cat: "defense", cost: { stick: 2 }, stoneCost: { stone: 2 }, tech: "palisade", tip: "Build in a wall gap or on a cliff face: people climb the ramp, and dinosaurs can cross the opening." },
  { value: "pulley", icon: "🪝", label: "Pulley", cat: "defense", cost: { stick: 2, wood: 2 }, tech: "palisade", tip: "Fit onto a finished ladder to help people and hauling dinosaurs carry supplies across walls or cliffs." },
  { value: "tower", icon: "🗼", label: "Watchtower", cat: "defense", cost: { wood: 4, stone: 2 }, stoneCost: { stone: 8 }, tech: "tower", tip: "Guards climb up to see + shoot further. Joins up with walls. Once you know stone walls, towers go up in stone with a Scorpion on top: tap an old wooden tower with this to rebuild it in stone." },
  { value: "scorpion", icon: "🎯", label: "Scorpion", cat: "defense", cost: SCORPION_TIERS[0].cost, tech: "scorpion", tip: "A giant crossbow. Put it on a wall, a tower or the ground. Someone has to crew it." },
  bld("trap", "defense"),
  bld("spikes", "defense", true),
  bld("barricade", "defense", true),
  bld("totem", "defense"),
  { value: "farm", icon: "🌾", label: "Farm", cat: "work", cost: {}, tech: "farming", tip: "Farmers plant grass seed and harvest crops." },
  bld("mill", "work"),
  bld("bakery", "work"),
  bld("storage", "work"),
  bld("tradingPost", "work"),
  bld("foodStore", "work"),
  bld("waterStore", "work"),
  bld("well", "land"),
  bld("tannery", "work"),
  bld("workshop", "work"),
  bld("blacksmith", "work"),
  bld("refinery", "work"),
  bld("pen", "work"),
  bld("zoo", "work"),
  bld("museum", "work"),
  bld("stable", "work"),
  bld("tack", "work"),
  bld("perch", "work"),
  bld("fireStation", "work"),
  bld("hatchery", "work"),
  bld("dragonPit", "work"),
  bld("winery", "work"),
  bld("riderHall", "homes"),
  bld("warChariot", "defense"),
  bld("waterWagon", "defense"),
  bld("roost", "work"),
  bld("feedPit", "work"),
  bld("dragonYard", "work"),
  bld("post", "work"),
  bld("path", "land", true),
  bld("boneTorch", "land", true),
  bld("bridge", "land", true),
  { value: "cleanMud", icon: "🧹", label: "Clean mud", cat: "land", cost: {}, tip: "Tap or drag over mud, swamp or bare dirt near camp to turn it into clean grass. The change is saved and stays clean.", line: true },
  // civilization projects (each needs its research)
  { value: "polywall", icon: "🔷", label: "Polygon wall", cat: "defense", cost: { shaped: 2 }, civ: "precisionStone", tip: "Drag to draw. Many-sided shaped blocks that lock together: the toughest wall. Draw over old walls to upgrade them (their materials come back).", line: true },
  { value: "polygate", icon: "⛩️", label: "Monumental gate", cat: "defense", cost: { shaped: 3 }, civ: "precisionStone", tip: "A shaped-stone gate. Put it in a wall (or draw over an old gate)." },
  // lava stone: dug from the statues the water wagons + Scorpions leave of Lava Monsters
  { value: "lavawall", icon: "🌋", label: "Lava-stone wall", cat: "defense", cost: { lavaStone: 1 }, tech: "firefighting", tip: "Drag to draw. Tall polygon blocks of dense black lava stone with glowing seams, a paved walkway between two rows of battlements, and lanterns that burn all night: the toughest wall there is (1600). Once you have lava stone, every wall is upgraded to it by itself, and Scorpions on it are fully upgraded for free. dragon fire barely marks it and Lava Monsters can't burn through it. Lava stone comes from the statues left when Lava Monsters are turned to stone: send miners to dig them. Draw over old walls to upgrade them.", line: true },
  { value: "lavagate", icon: "🔥", label: "Lava-stone gate", cat: "defense", cost: { lavaStone: 2 }, tech: "firefighting", tip: "A great gate of black lava stone. Put it in a wall (or draw over an old gate)." },
  bld("beamTower", "defense"),
  bld("pylon", "defense"),
  bld("dragonShield", "defense"),
  bld("observatory", "wonders"),
  bld("wonderHall", "wonders"),
  bld("shelterDeep", "wonders"),
  bld("resTable", "wonders"),
  bld("chamber", "wonders"),
  bld("shapingYard", "wonders"),
  bld("energyTower", "wonders"),
  bld("condenser", "wonders"),
  bld("obelisk", "wonders"),
  bld("stoneCircle", "wonders"),
  bld("levPad", "wonders"),
  { value: "levitate", icon: "🪶", label: "Levitate stone", cat: "wonders", cost: { shaped: LIFT.shaped }, civ: "levitation", tip: `Float a megalith from a Lift pad to anywhere in its range (${LIFT.cost} energy + ${LIFT.shaped} shaped stone). The ring shows how far each pad reaches.` },
  bld("pyramid", "wonders"),
  bld("resShield", "wonders"),
];

export const BUILD_BY_ID = Object.fromEntries(BUILD_DEFS.map((b) => [b.value, b])) as Record<BuildOpt, BuildDef>;

/** Has the tribe invented (and researched) everything this needs? */
export function buildUnlocked(b: BuildDef, learned: (t: TechId) => boolean, civ: (c: CivTechId) => boolean) {
  return (!b.tech || learned(b.tech)) && (!b.civ || civ(b.civ));
}

/** Old versions give way once a better one is known (best first): wood → stone → polygon walls, tents → huts. */
const BETTER: Partial<Record<BuildOpt, BuildOpt[]>> = {
  wall: ["polywall", "stonewall"],
  stonewall: ["polywall"],
  gate: ["polygate"],
  tent: ["hut"],
};

/** The version of this build option the tribe should actually make now. */
export function bestBuild(opt: BuildOpt, learned: (t: TechId) => boolean, civ: (c: CivTechId) => boolean): BuildOpt {
  for (const o of BETTER[opt] ?? []) if (buildUnlocked(BUILD_BY_ID[o], learned, civ)) return o;
  return opt;
}

/** Shown in the build menu: unlocked, and not replaced by a better version. */
export function buildVisible(b: BuildDef, learned: (t: TechId) => boolean, civ: (c: CivTechId) => boolean) {
  return buildUnlocked(b, learned, civ) && bestBuild(b.value, learned, civ) === b.value;
}

/** What it costs right now (gates, stairs + towers are stone once stone walls are known). */
export function buildCost(b: BuildDef, learned: (t: TechId) => boolean): Cost {
  return b.stoneCost && learned("stonewall") ? b.stoneCost : b.cost;
}
export const BUILD_OPTS: Opt<BuildOpt>[] = BUILD_DEFS;

export interface ToolDef {
  id: ToolId;
  icon: string;
  label: string;
  tip: string;
  /** drag keeps painting instead of panning */
  brush?: boolean;
}

export const TOOLS: ToolDef[] = [
  { id: "hand", icon: "✋", label: "Explore", tip: "Drag to look around. Tap things! Hold a dino to pick it up." },
  { id: "dino", icon: "🦖", label: "Dinos", tip: "Tap the ground to add a dinosaur" },
  { id: "egg", icon: "🥚", label: "Eggs", tip: "Place an egg and watch it hatch" },
  { id: "food", icon: "🍖", label: "Food", tip: "Drop food for hungry dinos" },
  { id: "plant", icon: "🌳", label: "Plants", tip: "Grow trees and bushes", brush: true },
  { id: "land", icon: "🏞️", label: "Land", tip: "Paint terrain or place loose surface materials to mine", brush: true },
  { id: "fire", icon: "🔥", label: "Fire", tip: "Light a small fire. Nearby adults use buckets to protect the camp; large dinosaurs stomp out flames. Choose Land → Water to douse fires by hand.", brush: true },
  { id: "weather", icon: "🌦️", label: "Weather", tip: "Change the weather" },
  { id: "disaster", icon: "💥", label: "Boom", tip: "Lightning, meteors, volcano, quakes" },
  { id: "people", icon: "🧔", label: "People", tip: "Add cave people (tap one to give them a job!)" },
  { id: "build", icon: "🛠️", label: "Build", tip: "Plan homes, walls, gates, towers, Scorpions + workshops. Drag to draw walls + paths!", brush: true },
  { id: "erase", icon: "🧽", label: "Erase", tip: "Remove things", brush: true },
];

export const TOOL_BY_ID = Object.fromEntries(TOOLS.map((t) => [t.id, t])) as Record<ToolId, ToolDef>;

/** Icon + radius shown under the pointer for the active tool. */
export function toolCursor(t: ToolState): { icon: string; radius: number } | null {
  switch (t.id) {
    case "hand":
      return null;
    case "dino":
      return { icon: sp(t.species).emoji, radius: 30 };
    case "egg":
      return { icon: t.dragonEgg ? BREEDS[t.dragonEgg].icon : "🥚", radius: 16 };
    case "food":
      return { icon: FOOD_OPTS.find((o) => o.value === t.food)!.icon, radius: 14 };
    case "plant":
      return { icon: PLANT_OPTS.find((o) => o.value === t.plant)!.icon, radius: 18 };
    case "land":
      return { icon: LAND_OPTS.find((o) => o.value === t.land)!.icon, radius: t.land in NODES ? 24 : TILE * 1.6 };
    case "fire":
      return { icon: "🔥", radius: 22 };
    case "weather":
      return null;
    case "disaster":
      return t.disaster === "lightning" ? { icon: "⚡", radius: 40 } : t.disaster === "meteor" ? { icon: "☄️", radius: 90 } : null;
    case "people":
      return { icon: PEOPLE_OPTS.find((o) => o.value === t.people)!.icon, radius: 16 };
    case "build":
      return { icon: BUILD_BY_ID[t.build].icon, radius: t.build === "cleanMud" ? TILE * 1.6 : BUILD_BY_ID[t.build].line || t.build === "gate" || t.build === "bonegate" || t.build === "megagate" || t.build === "stairs" || t.build === "scorpion" ? 16 : t.build === "farm" ? 38 : 30 };
    case "erase":
      return { icon: "🧽", radius: 28 };
  }
}

function paintTiles(w: World, x: number, y: number, r: number, fn: (t: T, tx: number, ty: number, d: number) => T | null) {
  const cx = Math.floor(x / TILE);
  const cy = Math.floor(y / TILE);
  const rr = Math.ceil(r);
  let n = 0;
  for (let ty = cy - rr; ty <= cy + rr; ty++) {
    for (let tx = cx - rr; tx <= cx + rr; tx++) {
      if (tx < 1 || ty < 1 || tx >= MAP_W - 1 || ty >= 111) continue;
      const d = Math.hypot(tx + 0.5 - x / TILE, ty + 0.5 - y / TILE);
      if (d > r) continue;
      const t = w.terrain.tiles[ty * MAP_W + tx] as T;
      if (t === T.Mountain || t === T.Cliff || t === T.Cave || t === T.Volcano) continue;
      const next = fn(t, tx, ty, d);
      if (next !== null && next !== t) {
        w.terrain.setTile(tx, ty, next);
        n++;
      }
    }
  }
  return n;
}

let lastHint = 0;
function hint(w: World, icon: string, text: string) {
  if (w.elapsed - lastHint < 2.5) return;
  lastHint = w.elapsed;
  w.toast(icon, text);
}

/**
 * Apply the active tool at a world point. `drag` is true for brush strokes
 * after the first touch (so single-shot tools don't spam).
 */
/** The People tool: a group of Tree / Sea / Sand People arrives together where you tap (folkGroups.ts). */
function placeFolkGroup(w: World, tool: ToolState, x: number, y: number): boolean {
  // (the Snow People have no caravans: a hunting party instead)
  const kind = tool.folkGroup === "camp" ? "family" : tool.people === "snowFolk" && tool.folkGroup === "caravan" ? "hunt" : tool.folkGroup;
  const info = GROUP_INFO[kind];
  const r = tool.people === "snowFolk" ? w.snowFolk.placeGroup(w, x, y, kind) : tool.people === "sandFolk" ? w.sandFolk.placeGroup(w, x, y, kind) : tool.people === "seaFolk" ? w.seaFolk.placeGroup(w, x, y, kind) : w.forest.placeGroup(w, x, y, kind);
  const icon = tool.people === "snowFolk" ? "🏔️" : tool.people === "sandFolk" ? "🐪" : tool.people === "seaFolk" ? "🛶" : "🌿";
  if (typeof r === "string") {
    hint(w, icon, r);
    return false;
  }
  const people = tool.people === "snowFolk" ? "Snow People" : tool.people === "sandFolk" ? "Sand People" : tool.people === "seaFolk" ? "Sea People" : "Tree People";
  const what = kind === "raid" ? "They're off on a raid!" : kind === "patrol" ? "They'll patrol their land together." : kind === "caravan" ? "They're taking their camels to the water." : "They head home to their camp.";
  w.sfx("drums", x, y, 0.6, 1.1);
  w.toast(info.icon, `A ${info.name} of the ${r.t.name} ${people} has arrived: they stay together, travel together and fight for each other. ${what}`, x, y);
  return true;
}

export function applyTool(w: World, tool: ToolState, x: number, y: number, drag: boolean): boolean {
  const tile = w.terrain.tileAt(x, y);
  switch (tool.id) {
    case "dino": {
      if (drag) return false;
      if (tool.species === "lavaFolk") {
        hint(w, "🌋", "Lava Monsters are placed with the People tool.");
        return false;
      }
      // every animal can be put down by hand (placing one counts as finding it)
      const d = w.spawnDino(tool.species, x, y, true);
      if (!d) {
        hint(w, "🤔", sp(tool.species).move === "swim" ? `${sp(tool.species).nick} needs deep water!` : "Can't put one there: try open ground.");
        return false;
      }
      w.unlocked.add(tool.species);
      if (isBeaver(d) && !adoptDam(w, d)) hint(w, "🦫", "No beaver dam near here: it'll live wild. Put beavers by a stream to have them build a dam.");
      return true;
    }
    case "egg": {
      if (drag) return false;
      if (!isWalkTile(tile) || isWaterTile(tile)) return false;
      if (tool.dragonEgg) {
        const why = placeDragonEgg(w, tool.dragonEgg, x, y);
        if (why) {
          hint(w, "🪺", why);
          return false;
        }
        w.sfx("pop", x, y, 0.7, 0.8);
        w.toast("🥚", `A ${BREEDS[tool.dragonEgg].name.toLowerCase()} egg! Keep it warm and a keeper will raise what hatches.`, x, y);
        return true;
      }
      if (sp(tool.egg).move === "swim") {
        hint(w, "🐋", "Fun fact: Mosasaurs gave birth to live babies — no eggs!");
        return false;
      }
      w.placeEgg(tool.egg, x, y);
      w.sfx("pop", x, y, 0.6);
      w.toast("🥚", `A ${sp(tool.egg).nick} egg! Watch it wobble…`);
      return true;
    }
    case "food": {
      if (drag) return false;
      if (!isWalkTile(tile) && tool.food !== "fish") return false;
      w.addItem(tool.food, x, y, { z: 50, vz: 0, amount: tool.food === "meat" ? 1.5 : 1 });
      w.sfx("plop", x, y, 0.6);
      return true;
    }
    case "plant": {
      if (!isWalkTile(tile) || isWaterTile(tile) || tile === T.Tar || tile === T.Basalt) {
        if (!drag) hint(w, "🌱", "Plants need soil to grow.");
        return false;
      }
      // brushes only plant if there's room
      let crowded = false;
      w.plantHash.each(x, y, drag ? 34 : 12, () => {
        crowded = true;
        return true;
      });
      if (crowded) return false;
      const p = makePlant(w, tool.plant, x, y, 0.25);
      p.planted = true;
      w.plants.push(p);
      w.plantsDirty = true;
      w.particles.burst(P.Leaf, x, y, 4, 30, { z: 6, vz: 30, g: 60, size: 3, max: 0.8, color: "#6f9a3c" });
      w.sfx("rustle", x, y, 0.5);
      return true;
    }
    case "land": {
      if (tool.land in NODES) {
        if (drag) return false;
        const kind = tool.land as NodeKind;
        if (!isWalkTile(tile) || isWaterTile(tile) || tile === T.Tar || tile === T.Cave || tile === T.Volcano) {
          hint(w, NODES[kind].icon, "Deposits need safe, dry ground.");
          return false;
        }
        const def = NODES[kind];
        const amount = Math.round(def.amount[0] + w.rng() * (def.amount[1] - def.amount[0]));
        // tapping on a deposit of the same kind heaps more onto it: the pile grows with each one
        const same = w.colony.nodes.filter((n) => n.kind === kind && Math.hypot(n.x - x, n.y - y) < 54).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
        if (same) {
          const pile = same.pile ?? 1;
          if (pile >= PILE_MAX) {
            hint(w, def.icon, `That ${def.name.toLowerCase()} pile is as big as it gets.`);
            return false;
          }
          same.pile = pile + 1;
          same.amount += amount;
          same.max += amount;
          same.found = true;
          w.particles.burst(P.Rock, same.x, same.y - 6 * same.pile, 6, 40, { vz: 55, g: 180, size: 3, max: 0.7, color: def.color });
          w.sfx("thud", same.x, same.y, 0.55);
          w.toast(def.icon, `${def.name} pile ×${same.pile} — ${same.amount} to dig.`, same.x, same.y);
          return true;
        }
        if (w.colony.nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 54) || w.colony.buildings.some((b) => Math.hypot(b.x - x, b.y - y) < 40)) {
          hint(w, def.icon, "Leave some room between deposits and buildings.");
          return false;
        }
        w.colony.nodes.push({ id: w.nextId(), kind, x, y, amount, max: amount, found: true, variant: Math.floor(w.rng() * 4) });
        w.particles.burst(P.Rock, x, y, 5, 36, { vz: 45, g: 180, size: 3, max: 0.7, color: def.color });
        w.sfx("thud", x, y, 0.5);
        w.toast(def.icon, `${def.name} placed. Send a miner to dig it.`, x, y);
        return true;
      }
      const r = 1.6;
      let n = 0;
      if (tool.land === "water") {
        n = paintTiles(w, x, y, r, (t, _tx, _ty, d) => (t === T.Shallow && d < 0.9 ? T.Deep : isWaterTile(t) ? null : T.Shallow));
        w.fire.extinguish(w, x, y, TILE * 2.5);
        if (n) w.particles.burst(P.Splash, x, y, 8, 50, { vz: 60, g: 200, size: 2.5, max: 0.6 });
        if (n && !drag) w.sfx("splash", x, y, 0.7);
      } else if (tool.land === "mud") {
        n = paintTiles(w, x, y, r, (t) => (isWaterTile(t) ? null : T.Mud));
        if (n) w.particles.burst(P.Mud, x, y, 6, 40, { vz: 40, g: 160, size: 3, max: 0.6 });
      } else if (tool.land === "grass") {
        n = paintTiles(w, x, y, r, () => T.Grass);
        if (n) w.fire.extinguish(w, x, y, TILE * 2);
      } else {
        n = paintTiles(w, x, y, 1.1, (t) => (isWaterTile(t) ? null : T.Rock));
        if (!drag || w.rng() < 0.3) {
          w.addProp("boulder", x, y, 0.6 + w.rng() * 0.6);
          w.sfx("thud", x, y, 0.6);
          n++;
        }
      }
      if (n) w.fire.initFuel(w);
      return n > 0;
    }
    case "fire": {
      if (w.weather.rain > 0.5 && !drag) hint(w, "🌧️", "It's so wet the flames fizzle out! Try when it's dry.");
      const ok = w.fire.ignite(w, Math.floor(x / TILE), Math.floor(y / TILE), 0.8);
      if (!ok && !drag) hint(w, "🔥", "Nothing to burn here — try grass or trees.");
      if (ok) w.pois.push({ x, y, t: w.elapsed });
      return ok;
    }
    case "disaster": {
      if (drag) return false;
      if (tool.disaster === "raid") return false;
      if (tool.disaster === "lightning") w.lightning(x, y, true);
      else if (tool.disaster === "meteor") {
        if (w.meteors.length > 2) return false;
        w.meteor(x, y);
      }
      return true;
    }
    case "people": {
      if (drag) return false;
      if (tool.people === "stoneFolk") {
        if (!isWalkTile(tile) || isWaterTile(tile) || !w.nav.passable("dino", x, y)) {
          hint(w, "🗿", "Stone People need open, dry ground. Tap away from water, cliffs and buildings.");
          return false;
        }
        awakenStoneFolk(w, { x, y, dir: 1 }, "placed");
        return true;
      }
      if (tool.people === "orc" || tool.people === "burntOrc") {
        const pack = placeOrcPack(w, x, y, tool.people === "orc" ? "green" : "burnt");
        if (typeof pack === "string") { hint(w, "👹", pack); return false; }
        w.toast("👹", `A pack of ${pack.length} ${tool.people === "orc" ? "green" : "burnt"} orcs is hunting here!`, x, y);
        w.sfx("thud", x, y, 0.7, 0.7);
        return true;
      }
      // a few Lava Monsters where you tap: they make it their home, and hate everything round about (lavaFolk.ts)
      if (tool.people === "lavaFolk") {
        const r = placeLavaFolk(w, x, y);
        if (typeof r === "string") {
          hint(w, "🌋", r);
          return false;
        }
        w.meet("lavaFolk");
        w.sfx("lava2", x, y, 1, 0.95);
        w.toast("🌋", `${r.length} Lava Monsters heave themselves up out of the ground here! They hate everything alive and burn what they touch. Fire can't hurt them: water, snow and ice can.`, x, y);
        return true;
      }
      // a group of Tree / Sea / Sand People (a family, a patrol, a raiding party, a caravan) where you tap
      if (FOLK_PEOPLE.has(tool.people) && tool.folkGroup !== "camp") return placeFolkGroup(w, tool, x, y);
      // a Snow People camp goes up on the high snowfields where you tap
      if (tool.people === "snowFolk") {
        const t = w.snowFolk.placeCamp(w, x, y, 1000);
        if (typeof t === "string") {
          hint(w, "🏔️", t);
          return false;
        }
        w.sfx("drums", t.x, t.y, 0.8, 0.6);
        w.toast("🏔️", `The ${t.name} Snow People have built their igloos here: ${w.snowFolk.members(t.id).length} of them in furs, with Frosthorn mounts. They guard their land fiercely, but leave travellers be elsewhere.`, t.x, t.y);
        return true;
      }
      // a Sand People camp pitches out on the sand where you tap
      if (tool.people === "sandFolk") {
        const t = w.sandFolk.placeCamp(w, x, y, 1000);
        if (typeof t === "string") {
          hint(w, "🐪", t);
          return false;
        }
        w.sfx("drums", t.x, t.y, 0.8, 0.7);
        w.toast("🐪", `The ${t.name} Sand People have pitched their tents here: ${w.sandFolk.members(t.id).length} of them, with camels${w.dragons.list.some((d) => d.sandTribe === t.id) ? " and a Sand Dragon" : ""}. Out on the dunes they're hard to see. They raid everyone.`, t.x, t.y);
        return true;
      }
      // a Sea People village goes up out on the water where you tap
      if (tool.people === "seaFolk") {
        const t = w.seaFolk.placeVillage(w, x, y, 1000);
        if (typeof t === "string") {
          hint(w, "🛶", t);
          return false;
        }
        w.sfx("drums", t.x, t.y, 0.8, 0.9);
        w.toast("🛶", `The ${t.name} Sea People have built a village on stilts out on the water: ${w.seaFolk.members(t.id).length} of them, with canoes and their sea-beast friends. They'll fish, and raid up the rivers when they're ready.`, t.x, t.y);
        return true;
      }
      if (!isWalkTile(tile) || isWaterTile(tile)) return false;
      // a whole Neanderthal band settles where you tap
      if (tool.people === "clan") {
        if (Math.hypot(x - w.camp.x, y - w.camp.y) < CLAN_MIN_DIST) {
          hint(w, "🪓", "Too close to our camp: a clan needs its own ground further out.");
          return false;
        }
        if (w.rivals.clans.length >= MAX_CLANS) {
          hint(w, "🪓", `There are already ${MAX_CLANS} clans: that's all the land can hold.`);
          return false;
        }
        const clan = w.rivals.spawnClan(w, undefined, { x, y });
        if (!clan) {
          hint(w, "🪓", "No dry ground for a camp there. Try somewhere else.");
          return false;
        }
        w.rivals.started = true;
        w.sfx("drums", clan.x, clan.y, 0.9, 0.8);
        w.toast("🪓", `The ${clan.name} clan has settled here: ${w.rivals.members(clan.id).length} Neanderthals. They'll gather, build, and sooner or later come raiding.`, clan.x, clan.y);
        return true;
      }
      // a Tree People tribe builds its canopy camp in the forest where you tap
      if (tool.people === "treeFolk") {
        const t = w.forest.placeCamp(w, x, y, CLAN_MIN_DIST);
        if (typeof t === "string") {
          hint(w, "🌿", t);
          return false;
        }
        w.sfx("drums", t.x, t.y, 0.8, 1.4);
        w.toast("🌿", `The ${t.name} Tree People have built a camp up in the trees: ${w.forest.members(t.id).length} of them. They'll hide in the leaves, ambush anyone passing and raid when they're strong.`, t.x, t.y);
        return true;
      }
      const cap = peopleCap(w);
      if (w.humans.filter((h) => !h.stranger).length >= w.population.capacity(w)) {
        hint(w, "🛏️", "Every bed is taken. Add a home or a castle wing and finish building it first.");
        return false;
      }
      if (w.humans.filter((h) => !h.stranger).length >= cap) {
        hint(w, "🛖", `That's ${cap} people: as many as the world can manage.`);
        return false;
      }
      const h = addHuman(w, x, y, tool.people === "child");
      w.population.assignHomes(w);
      h.bubble = { text: "Hello!", t: 2 };
      w.sfx("babble", x, y, 0.7);
      return true;
    }
    case "build": {
      const placed = build(w, tool, x, y, drag);
      if (placed) clearPlantsUnderBuilds(w);
      return placed;
    }
    case "erase":
      return erase(w, x, y, drag);
    default:
      return false;
  }
}

function build(w: World, tool: ToolState, x: number, y: number, drag: boolean): boolean {
  const c = w.camp;
  // an old option (wood wall, tent…) builds its better version once that's known
  const opt = bestBuild(tool.build, (t) => c.learned.has(t), (k) => w.civ.has(k));
  const def = BUILD_BY_ID[opt];
  // solid footing: dry land, or the deck of a finished bridge
  const footing = w.colony.footing(w, Math.floor(x / TILE), Math.floor(y / TILE));
  const near = Math.hypot(x - c.x, y - c.y) < 1600;
  if (!near) {
    if (!drag) hint(w, "🏕️", "Build closer to camp so the tribe can reach it.");
    return false;
  }
  if (def.tech && !c.learned.has(def.tech)) {
    if (!drag) hint(w, TECH[def.tech].icon, `The tribe needs to invent ${TECH[def.tech].name} first — open the camp's 💡 Invent tab!`);
    return false;
  }
  if (def.civ && !w.civ.has(def.civ)) {
    if (!drag) hint(w, CIV_TECH[def.civ].icon, `Research ${CIV_TECH[def.civ].name} first — open the 🏛️ Civilization panel!`);
    return false;
  }
  if (drag && !def.line) return false;
  // the riders' colosseum always goes round the dragon pit, wherever you tap
  if (opt === "riderHall") {
    const why = placeHall(w);
    if (why) hint(w, "🏛️", why);
    else w.sfx("build", x, y, 0.6);
    return !why;
  }
  switch (opt) {
    case "levitate": {
      if (drag) return false;
      const why = w.civ.levitate(w, x, y);
      if (why) hint(w, "🪶", why);
      return !why;
    }
    case "cleanMud": {
      const n = paintTiles(w, x, y, 1.6, (t) => (t === T.Mud || t === T.Swamp || t === T.Dirt ? T.Grass : null));
      if (n) {
        w.particles.burst(P.Leaf, x, y, 5, 30, { z: 6, vz: 25, g: 60, size: 3, max: 0.8, color: "#79ad58" });
        if (!drag) w.sfx("rustle", x, y, 0.4);
      } else if (!drag) hint(w, "🧹", "Tap mud, swamp or bare dirt near camp to clean it.");
      return n > 0;
    }
    case "bonegate": {
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      const nb = [w.tribe.wallAt(tx, ty), w.tribe.wallAt(tx - 1, ty), w.tribe.wallAt(tx + 1, ty), w.tribe.wallAt(tx, ty - 1), w.tribe.wallAt(tx, ty + 1)].find((o) => o && o.part !== "stairs");
      const kind: WallKind = nb?.kind ?? (w.civ.polygonAge ? "polygon" : c.learned.has("stonewall") ? "stone" : "palisade");
      const ex = w.tribe.wallAt(tx, ty);
      if (ex?.bone || ex?.boneUp) {
        hint(w, "🦴", "That's already a bone gate.");
        return false;
      }
      const wl = w.tribe.planBoneGate(w, tx, ty, kind);
      if (wl) {
        w.sfx("knock", x, y, 0.4);
        w.toast("🦴", ex ? "Bone gate planned! Builders swap it in once they have 🦴 5 bones." : "Bone gate planned in the gap! Builders need 🦴 5 bones.", x, y);
      } else hint(w, "🦴", "A bone gate goes in a wall, an old gate or a gap between walls.");
      return !!wl;
    }
    case "megagate": {
      if (drag) return false;
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      const kind: WallKind = w.civ.polygonAge ? "polygon" : c.learned.has("stonewall") ? "stone" : "palisade";
      const r = w.tribe.planMegaGate(w, tx, ty, kind);
      if (typeof r === "string") {
        hint(w, "🦈", r);
        return false;
      }
      w.sfx("knock", x, y, 0.5);
      w.toast("🦈", `Megalodon gate planned across the water! Builders need 🦴 ${r.length * 3} bones (${r.length} tiles).`, x, y);
      return true;
    }
    case "wall":
    case "stonewall":
    case "polywall":
    case "polygate":
    case "lavawall":
    case "lavagate":
    case "gate":
    case "pulley":
    case "stairs": {
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      if (opt === "pulley") {
        const ladder = w.tribe.wallAt(tx, ty);
        if (!ladder || ladder.part !== "stairs" || ladder.built < 1) {
          hint(w, "🪝", "Build a ladder beside a wall first, then fit the pulley onto its finished base.");
          return false;
        }
        if (ladder.pulley) {
          hint(w, "🪝", "This ladder already has a pulley.");
          return false;
        }
        if (c.stock.stick < 2 || c.stock.wood < 2) {
          hint(w, "🪝", "A pulley needs 2 sticks and 2 wood.");
          return false;
        }
        c.stock.stick -= 2;
        c.stock.wood -= 2;
        ladder.pulley = true;
        w.tribe.version++;
        w.toast("🪝", "Pulley fitted! Haulers can carry supplies through this ladder opening.", ladder.tx * TILE + TILE / 2, ladder.ty * TILE + TILE / 2);
        return true;
      }
      // once stone walls are known everything here is built in stone
      const kind: WallKind = opt === "lavawall" || opt === "lavagate" ? "lava" : opt === "polywall" || opt === "polygate" ? "polygon" : opt === "stonewall" || c.learned.has("stonewall") ? "stone" : "palisade";
      const part = opt === "gate" || opt === "polygate" || opt === "lavagate" ? "gate" : opt === "stairs" ? "stairs" : "wall";
      const cliff = w.terrain.tiles[ty * MAP_W + tx] === T.Cliff;
      if (part === "stairs" && !cliff && ![w.tribe.wallAt(tx + 1, ty), w.tribe.wallAt(tx - 1, ty), w.tribe.wallAt(tx, ty + 1), w.tribe.wallAt(tx, ty - 1)].some((o) => o && o.part !== "stairs")) {
        hint(w, "🪜", "Place a ladder beside a wall or on a cliff face.");
        return false;
      }
      const wl = w.tribe.addWall(w, tx, ty, kind, part);
      if (wl && !drag) w.sfx("knock", x, y, 0.4);
      if (wl && part === "gate" && !w.flags.has("gateTip")) {
        w.flags.add("gateTip");
        w.toast("🚪", "Gate planned! Tap it once it's built to open or close it.", x, y);
      }
      return !!wl;
    }
    case "tower": {
      // tapping an old wooden tower rebuilds it in stone
      const old = w.tribe.towers.find((o) => x > o.tx * TILE - 6 && x < (o.tx + 2) * TILE + 6 && y > o.ty * TILE - 90 && y < (o.ty + 2) * TILE + 4);
      if (old) {
        if (drag) return false;
        if (w.tribe.upgradeTower(w, old)) {
          w.toast("🏰", "Builders will rebuild this tower in stone, with a Scorpion on top!", old.x, old.y);
          return true;
        }
        hint(w, "🗼", old.stone ? "That's already a stone tower." : old.stage < 3 ? "Let them finish building it first." : "Invent 🧱 Stone walls to rebuild towers in stone.");
        return false;
      }
      const t = w.tribe.addTower(w, x, y);
      if (t) w.toast(t.stone ? "🏰" : "🗼", t.stone ? "Stone tower planned! Builders will need stone. Walls can join right onto it." : "Tower planned! Builders will need wood + stone. Walls can join right onto it.");
      else hint(w, "🗼", "A tower needs 2×2 squares of solid ground or finished bridge deck, with nothing else on them (the green squares).");
      return !!t;
    }
    case "scorpion": {
      const s = w.colony.addScorpion(w, x, y);
      if (typeof s === "string") {
        hint(w, "🎯", s);
        return false;
      }
      w.toast("🎯", `Scorpion planned ${s.mount === "ground" ? "on the ground" : `on the ${s.mount}`}! Builders bring wood, sticks + stone.`, x, y);
      return true;
    }
    case "tent": {
      if (!footing) return false;
      if (w.colony.occupied(w).has(Math.floor(y / TILE) * MAP_W + Math.floor(x / TILE))) return false;
      c.addShelter(w, x, y, "tent");
      w.toast("⛺", "Tent planned! Quick to build — upgrade it later.");
      return true;
    }
    case "farm": {
      const f = w.tribe.addFarm(w, x, y, tool.farmCrop);
      if (f) {
        const berry = BERRIES.find((b) => b.crop === f.crop);
        w.toast(berry ? "🫐" : f.crop === "grape" ? "🍇" : f.crop === "flower" ? "🌼" : "🌾", berry ? `${berry.name} plantation planned! A farmer uses 1 berry for cuttings. The bushes fruit again after each harvest.` : f.crop === "grape" ? "New vineyard! A farmer clears the wild growth here and plants trellised vines (wild berry bushes become the cuttings, else 2 berries)." : `New ${f.crop ?? "wheat"} field! Farmers plant it with grass seeds.`);
      }
      else hint(w, "🌾", "Fields need open soil (and a little space).");
      return !!f;
    }
    case "hut": {
      if (!footing) return false;
      if (w.colony.occupied(w).has(Math.floor(y / TILE) * MAP_W + Math.floor(x / TILE))) return false;
      c.addShelter(w, x, y);
      w.toast("🛖", "Hut planned! More homes = room for more people.");
      return true;
    }
    case "campfire": {
      if (!footing) return false;
      w.campfires.push({ id: w.nextId(), x, y, lit: true, fuel: 1, cook: 0 });
      w.sfx("ignite", x, y, 0.7);
      return true;
    }
    case "boneTorch": {
      // Brush strokes run every few pixels; space the actual lights along the route.
      const torches = w.colony.buildings.filter((b) => b.kind === "boneTorch" && b.hp > 0);
      if (torches.some((b) => Math.hypot(b.x - x, b.y - y) < 96)) return false;
      const b = w.colony.addBuilding(w, "boneTorch", x, y);
      if (!b) {
        if (!drag) hint(w, "🔥", w.colony.canPlace(w, "boneTorch", x, y) ?? "Choose open ground for a torch.");
        return false;
      }
      const stroke = torches.find((torch) => torch.id === w.trails.lastTorch);
      const nearest = drag && stroke ? stroke : torches.sort((a, other) => Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(other.x - b.x, other.y - b.y))[0];
      if (nearest) w.trails.connect(w, nearest.x, nearest.y, b.x, b.y);
      w.trails.lastTorch = b.id;
      if (!drag) w.toast("🔥", "Bone torch planned. Drag to string warm lights along a path. No energy needed.", b.x, b.y);
      return true;
    }
    default: {
      const kind = opt as BuildingKind;
      if (kind === "seatRing") {
        const f = ringFire(w, x, y);
        if (f) {
          x = f.x;
          y = f.y + TILE / 2;
        }
      }
      const why = w.colony.canPlace(w, kind, x, y);
      if (why) {
        if (!drag) hint(w, BUILDINGS[kind].icon, why);
        return false;
      }
      const b = w.colony.addBuilding(w, kind, x, y);
      if (b && !drag) w.toast(BUILDINGS[kind].icon, `${BUILDINGS[kind].name} planned! Builders are on it.`, b.x, b.y);
      return !!b;
    }
  }
}

function erase(w: World, x: number, y: number, drag: boolean) {
  const R = 28;
  const wl = w.tribe.wallAt(Math.floor(x / TILE), Math.floor(y / TILE));
  if (wl) {
    w.tribe.noteErased("wall", wl.tx * TILE + TILE / 2, wl.ty * TILE + TILE / 2);
    for (const h of w.humans) if (h.level === 1 && Math.floor(h.x / TILE) === wl.tx && Math.floor(h.y / TILE) === wl.ty) h.level = 0;
    w.tribe.removeWall(wl);
    w.particles.burst(P.Dust, x, y, 5, 30, { size: 8, max: 0.6, color: "rgba(160,130,90,0.6)" });
    w.sfx("pop", x, y, 0.4);
    return true;
  }
  const tower = w.tribe.towers.find((t) => Math.hypot(t.x - x, t.y - 30 - y) < 40);
  if (tower && !drag) {
    w.tribe.towers.splice(w.tribe.towers.indexOf(tower), 1);
    w.tribe.noteErased("tower", tower.x, tower.y);
    // its Scorpion comes down with it; anyone up top is back on the ground
    for (const s of [...w.colony.scorpions]) if (s.mount === "tower" && Math.hypot(s.x - tower.x, s.y - tower.y) < 50) {
      for (const h of w.humans) if (h.id === s.crew) leaveScorpion(w, h);
      w.colony.scorpions.splice(w.colony.scorpions.indexOf(s), 1);
    }
    for (const h of w.humans) if (h.level === 1 && Math.hypot(h.x - tower.x, h.y - tower.y) < 50) {
      h.level = 0;
      h.wantTop = false;
      h.think = 0;
    }
    w.tribe.version++;
    w.colony.version++;
    w.particles.burst(P.Dust, tower.x, tower.y - 20, 14, 60, { size: 12, max: 0.9, color: "rgba(160,130,90,0.6)" });
    w.sfx("pop", x, y, 0.5);
    return true;
  }
  const sc = w.colony.scorpions.find((s) => Math.hypot(s.x - x, s.y - 8 - y) < 22);
  if (sc && !drag) {
    w.tribe.noteErased("scorpion", sc.x, sc.y);
    for (const h of w.humans) if (h.id === sc.crew) leaveScorpion(w, h);
    w.colony.scorpions.splice(w.colony.scorpions.indexOf(sc), 1);
    w.colony.version++;
    return true;
  }
  // Structures go before the paving or bridge deck underneath them.
  const hit = (bd: (typeof w.colony.buildings)[number]) => x > bd.tx * TILE && x < (bd.tx + BUILDINGS[bd.kind].w) * TILE && y > bd.ty * TILE - 24 && y < bd.y + 6;
  const covered = w.shelters.some((s) => Math.hypot(s.x - x, s.y - 16 - y) < 40) || w.campfires.some((f) => Math.hypot(f.x - x, f.y - y) < R) || w.tribe.farms.some((f) => Math.hypot(f.x - x, (f.y - y) * 1.6) < 40);
  const b = w.colony.buildings.find((bd) => bd.kind !== "bridge" && bd.kind !== "path" && hit(bd)) ?? (covered ? undefined : w.colony.buildings.find(hit));
  if (b) {
    w.tribe.noteErased(b.kind, b.x, b.y);
    w.colony.removeBuilding(b);
    if (b.kind === "boneTorch") w.trails.disconnectTorch(w, b.x, b.y);
    w.particles.burst(P.Dust, b.x, b.y, 8, 40, { size: 9, max: 0.7, color: "rgba(160,130,90,0.6)" });
    w.sfx("pop", x, y, 0.4);
    return true;
  }
  const farm = w.tribe.farms.find((f) => Math.hypot(f.x - x, (f.y - y) * 1.6) < 40);
  if (farm && !drag) {
    w.tribe.noteErased("farm", farm.x, farm.y);
    w.tribe.farms.splice(w.tribe.farms.indexOf(farm), 1);
    return true;
  }
  const poof = (px: number, py: number) => {
    w.particles.burst(P.Poof, px, py, 6, 40, { size: 10, max: 0.6, color: "rgba(255,255,255,0.9)" });
    w.sfx("pop", px, py, 0.4);
  };
  const dino = w.dinos.find((d) => Math.hypot(d.x - x, d.y - d.z - y) < Math.max(R, sp(d.species).size * 0.4));
  if (dino && !drag) {
    w.removeDino(dino);
    poof(dino.x, dino.y);
    return true;
  }
  const egg = w.eggs.find((e) => Math.hypot(e.x - x, e.y - y) < R);
  if (egg) {
    w.eggs.splice(w.eggs.indexOf(egg), 1);
    poof(egg.x, egg.y);
    return true;
  }
  const item = w.items.find((i) => Math.hypot(i.x - x, i.y - y) < R);
  if (item) {
    w.removeItem(item);
    poof(item.x, item.y);
    return true;
  }
  const human = w.humans.find((h) => Math.hypot(h.x - x, h.y - 10 - y) < 16);
  if (human && !drag && w.humans.length > 2) {
    removeHuman(w, human);
    poof(human.x, human.y);
    return true;
  }
  const fire = w.campfires.find((f) => Math.hypot(f.x - x, f.y - y) < R);
  if (fire) {
    w.campfires.splice(w.campfires.indexOf(fire), 1);
    poof(fire.x, fire.y);
    return true;
  }
  const shelter = w.shelters.find((s) => Math.hypot(s.x - x, s.y - 16 - y) < 40);
  if (shelter && !drag) {
    w.tribe.noteErased("shelter", shelter.x, shelter.y);
    w.shelters.splice(w.shelters.indexOf(shelter), 1);
    w.shelterVersion++;
    for (const h of w.humans) if (h.home === shelter.id) h.home = 0;
    poof(shelter.x, shelter.y);
    return true;
  }
  const boulder = w.props.find((p) => p.kind === "boulder" && Math.hypot(p.x - x, p.y - y) < R);
  if (boulder) {
    w.props.splice(w.props.indexOf(boulder), 1);
    poof(boulder.x, boulder.y);
    return true;
  }
  let plant: (typeof w.plants)[number] | null = null;
  w.plantHash.each(x, y, R, (p) => {
    plant = p;
    return true;
  });
  if (plant) {
    w.plants.splice(w.plants.indexOf(plant), 1);
    w.plantsDirty = true;
    poof(x, y);
    return true;
  }
  // nothing there: undo terrain painting + douse fire
  const n = paintTiles(w, x, y, 1.4, (_t, tx, ty) => w.terrain.base[ty * MAP_W + tx] as T);
  w.fire.extinguish(w, x, y, TILE * 1.5);
  if (n) w.fire.initFuel(w);
  return n > 0;
}
