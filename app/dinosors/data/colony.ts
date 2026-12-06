/* ------------------------------------------------------------------ */
/*  Colony data: buildings, housing tiers, weapons + shields, Scorpion */
/*  tiers and resource deposits. Pure data: the sim and the UI both    */
/*  read it, so a cost shown on a button is the cost the builders pay. */
/* ------------------------------------------------------------------ */
import type { Building, BuildingKind, NodeKind, ProjectileKind, Resource, TechId, WeaponKind } from "../sim/types";
import { PYRAMID_STAGES, type CivTechId } from "./civ";

export type Cost = Partial<Record<Resource, number>>;

export const RES_INFO: Record<Resource, { icon: string; name: string }> = {
  stick: { icon: "🪵", name: "Sticks" },
  stone: { icon: "🪨", name: "Stone" },
  limestone: { icon: "⬜", name: "Limestone" },
  grass: { icon: "🌾", name: "Grass" },
  leaves: { icon: "🍃", name: "Leaves" },
  wood: { icon: "🪓", name: "Logs" },
  fish: { icon: "🐟", name: "Fish" },
  berries: { icon: "🫐", name: "Berries" },
  meat: { icon: "🥩", name: "Raw meat" },
  cooked: { icon: "🍗", name: "Roast" },
  crop: { icon: "🌽", name: "Crops" },
  flour: { icon: "🌾", name: "Flour" },
  water: { icon: "💧", name: "Water" },
  clay: { icon: "🏺", name: "Clay" },
  iron: { icon: "⛓️", name: "Iron" },
  gold: { icon: "🪙", name: "Gold" },
  obsidian: { icon: "🔮", name: "Obsidian" },
  flint: { icon: "🔷", name: "Flint" },
  tar: { icon: "🛢️", name: "Tar" },
  salt: { icon: "🧂", name: "Salt" },
  hide: { icon: "🟫", name: "Hide" },
  bone: { icon: "🦴", name: "Bone" },
  tooth: { icon: "🦷", name: "Teeth & claws" },
  copper: { icon: "🟠", name: "Copper" },
  quartz: { icon: "💠", name: "Quartz" },
  magnetite: { icon: "🧲", name: "Magnetite" },
  crystal: { icon: "🔮", name: "Crystal" },
  meteorite: { icon: "☄️", name: "Meteor fragment" },
  shaped: { icon: "🔷", name: "Shaped stone" },
  diamond: { icon: "💎", name: "Diamond" },
  silver: { icon: "🪨", name: "Silver ore" },
  coal: { icon: "⚫", name: "Coal" },
  goldBar: { icon: "🟨", name: "Gold bars" },
  silverBar: { icon: "⬜", name: "Silver bars" },
  copperBar: { icon: "🟧", name: "Copper bars" },
  steel: { icon: "⬛", name: "Steel bars" },
  pearl: { icon: "🦪", name: "Pearls" },
  grapes: { icon: "🍇", name: "Grapes" },
  wine: { icon: "🍷", name: "Wine" },
  lavaStone: { icon: "🌋", name: "Lava stone" },
};

/* ------------------------------ buildings ------------------------------ */

export interface BuildingDef {
  kind: BuildingKind;
  icon: string;
  name: string;
  tip: string;
  cost: Cost;
  /** footprint in tiles */
  w: number;
  h: number;
  /** blocks movement (people use the door in front) */
  solid: boolean;
  tech?: TechId;
  /** civilization research it needs (see data/civ) */
  civ?: CivTechId;
  /** seconds of hammering once the materials are in */
  work: number;
  hp: number;
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  tradingPost: { kind: "tradingPost", icon: "🤝", name: "Trading Post", tip: "Receive caravans, exchange cargo and meet other factions. Upgrade in Diplomacy for better prices and larger shipments.", cost: { wood: 12, stone: 6, hide: 2 }, w: 3, h: 2, solid: true, work: 12, hp: 400 },
  zoo: { kind: "zoo", icon: "🎪", name: "Zoo enclosure", tip: "An iron-barred enclosure for ONE captured great beast: a Yeti or a Dinosaur Scorpion. Make capture nets at the blacksmith, then send a party to bring one back alive (pick people, tap the beast). It has to be fed meat or fish; visiting caravans marvel at it.", cost: { wood: 14, stone: 12, iron: 8, hide: 2 }, w: 8, h: 5, solid: false, tech: "smelting", work: 16, hp: 700 },
  museum: { kind: "museum", icon: "🏛️", name: "Trophy Hall", tip: "A stone hall where the tribe shows off what it has found and won: fossils (finish a set for a skeleton + better research), artifacts, alpha skulls, legendary trophies, dragon remains and one of each rare stone. Lifts morale, and visiting caravans pay to see it. Everything found before it's built goes on show the day it opens.", cost: { stone: 14, wood: 8, clay: 4 }, w: 4, h: 3, solid: true, tech: "tools", work: 12, hp: 600 },
  observatory: { kind: "observatory", icon: "🔭", name: "Grand Observatory", tip: "A Great Work (one of a kind): a stone tower with a great sighting ring on top. Sky watchers learn twice as fast and read the deep sky a level sooner (eclipses, auroras, falling stars), and a Sky Stone would be seen 3 days earlier. Needs sky watchers at Season reckoning.", cost: { stone: 20, wood: 10, quartz: 2 }, w: 3, h: 3, solid: true, tech: "tools", work: 22, hp: 900 },
  wonderHall: { kind: "wonderHall", icon: "✨", name: "Hall of Wonders", tip: "A Great Work (one of a kind): the Trophy Hall's great new wing. The whole collection is worth a quarter more, it lifts morale more, caravans tip twice as much, and the giant skeleton stands here. Needs a Trophy Hall with a collection worth 100.", cost: { stone: 30, wood: 12, clay: 8, gold: 4 }, w: 6, h: 4, solid: true, tech: "tools", work: 30, hp: 1200 },
  storage: { kind: "storage", icon: "📦", name: "Storage", tip: "A drop-off point: gatherers unload here instead of walking back to camp.", cost: { wood: 3, stick: 4 }, w: 2, h: 1, solid: true, tech: "axe", work: 5, hp: 260 },
  workshop: { kind: "workshop", icon: "🛠️", name: "Workshop", tip: "Crafts blades, reinforced bows and shields.", cost: { wood: 5, stone: 4 }, w: 2, h: 2, solid: true, tech: "tools", work: 7, hp: 320 },
  blacksmith: { kind: "blacksmith", icon: "⚒️", name: "Blacksmith", tip: "Forges metal weapons, metal shields and Scorpion parts.", cost: { stone: 8, wood: 4, clay: 4 }, w: 2, h: 2, solid: true, tech: "smelting", work: 9, hp: 420 },
  foodStore: { kind: "foodStore", icon: "🍱", name: "Food store", tip: "Keeps food safe: raiders steal far less.", cost: { wood: 4, leaves: 4 }, w: 2, h: 1, solid: true, tech: "basket", work: 5, hp: 260 },
  waterStore: { kind: "waterStore", icon: "🏺", name: "Water store", tip: "Clay jars of water for fighting fires and greener fields.", cost: { clay: 4, wood: 2 }, w: 1, h: 1, solid: true, tech: "fire", work: 4, hp: 220 },
  well: { kind: "well", icon: "🪣", name: "Freshwater well", tip: "Build on shallow fresh water. A finished well keeps the camp supplied with water.", cost: { stone: 3, stick: 3 }, w: 1, h: 1, solid: false, work: 4, hp: 240 },
  canopy: { kind: "canopy", icon: "⛱️", name: "Hide awning", tip: "A hide shade on poles with seats under it. People rest + chat here in their free time and shelter from rain and hot sun.", cost: { stick: 3, hide: 2 }, w: 1, h: 1, solid: false, work: 3, hp: 90 },
  seatRing: { kind: "seatRing", icon: "🪵", name: "Seating ring", tip: "A big ring of log seats built round a campfire (place it on a fire and it fits itself around it): ten more people can gather there in the evening, and it's a lovely spot to rest by day.", cost: { wood: 5 }, w: 3, h: 3, solid: false, tech: "axe", work: 4, hp: 160 },
  pavilion: { kind: "pavilion", icon: "🛖", name: "Covered rest area", tip: "A big wooden shade shelter with benches. Keeps the rain off; people rest, heal and talk here (it's where neighbourhoods meet).", cost: { wood: 5, stick: 4, leaves: 4 }, w: 3, h: 2, solid: false, tech: "axe", work: 6, hp: 220 },
  stable: { kind: "stable", icon: "🐴", name: "Stable", tip: "Bonded riding dinosaurs sleep here and recover faster; their riders feed them here. Trainers train 20% faster near it.", cost: { wood: 6, stick: 4, grass: 4 }, w: 3, h: 2, solid: false, tech: "taming", work: 7, hp: 260 },
  perch: { kind: "perch", icon: "🪶", name: "Flyer perch", tip: "A tall perch for trained flyers: their home between scouting flights.", cost: { wood: 4, stick: 3 }, w: 1, h: 1, solid: false, tech: "taming", work: 4, hp: 140 },
  roost: { kind: "roost", icon: "🐉", name: "Dragon roost", tip: "A huge timber-and-stone roost for grown dragons: they sleep here, heal and get their strength back 50% faster. Needs a lot of room.", cost: { wood: 10, stone: 8, hide: 4 }, w: 4, h: 3, solid: false, tech: "taming", work: 12, hp: 600 },
  hatchery: { kind: "hatchery", icon: "🥚", name: "Incubation shelter", tip: "A warm stone shelter for dragon eggs. Keep it fuelled (a trainer stokes it with wood, sticks or coal) and an egg inside stays warm, rain or snow.", cost: { stone: 6, clay: 3, wood: 3 }, w: 2, h: 2, solid: true, tech: "taming", work: 8, hp: 400 },
  dragonYard: { kind: "dragonYard", icon: "🎯", name: "Dragon training area", tip: "A big fenced practice ground. Dragon lessons here go 40% faster.", cost: { wood: 8, stick: 6 }, w: 4, h: 3, solid: false, tech: "taming", work: 8, hp: 260 },
  feedPit: { kind: "feedPit", icon: "🍖", name: "Dragon feeding area", tip: "A stone trough where dragons eat from the meat + fish stores. Food here fills them up 30% more.", cost: { stone: 5, wood: 3 }, w: 2, h: 1, solid: false, tech: "taming", work: 5, hp: 220 },
  winery: { kind: "winery", icon: "🍷", name: "Winery", tip: "A grape press and barrels: cooks and farmers tread the vineyards' grapes into wine (3 grapes → 1 wine). Grown-ups enjoy a cup at the evening fire.", cost: { wood: 6, clay: 4, stone: 4 }, w: 2, h: 2, solid: true, tech: "farming", work: 8, hp: 320 },
  dragonBones: { kind: "dragonBones", icon: "🦴", name: "Dragon bones", tip: "The great skeleton of a dragon that died, laid out on a stone plinth with its name carved in: a monument. Pick people and use the Move tool to carry it wherever it should stand.", cost: {}, w: 4, h: 2, solid: true, work: 1, hp: 3000 },
  riderHall: { kind: "riderHall", icon: "🏛️", name: "Dragon Riders' Colosseum", tip: "A great arena of stone tiers built round the dragon pit: every dragon rider + keeper gets their own room right behind where their dragon sleeps. Dragon-head pillars, a horned gate, stone wings. It grows with the pit and the people in it. Needs a dragon pit (it's always built round it).", cost: { stone: 40, wood: 20, hide: 8, bone: 12 }, w: 3, h: 2, solid: false, tech: "taming", work: 30, hp: 1600 },
  warChariot: { kind: "warChariot", icon: "🛡️", name: "War chariot", tip: "A great timber fighting wagon for hunting dragons: a tamed Triceratops pulls it (a huge trike skull on the prow), two Scorpions on top shoot by themselves, and ten ride behind its shields (five spearmen a side, egg runners safe inside). It rolls out when it's built. Tap it to rally a raid; builders repair it at home, and it can be upgraded (bone plates, then iron from the blacksmith).", cost: { wood: 30, bone: 12, hide: 8, stone: 6 }, w: 3, h: 2, solid: false, tech: "dragonHunting", work: 20, hp: 400 },
  dragonPit: { kind: "dragonPit", icon: "🏟️", name: "Dragon pit", tip: "A great sunken stone arena: the tribe's dragons live and sleep here, and their keepers put on shows in it (of an evening, or press Put on a show). Everyone comes to watch from the rim. Goes outside the walls.", cost: { stone: 14, wood: 8, hide: 4 }, w: 5, h: 4, solid: false, tech: "taming", work: 14, hp: 900 },
  waterWagon: { kind: "waterWagon", icon: "💦", name: "Water wagon", tip: "A hand-pushed cart with a big water tank and a pump gun. When a Lava Monster comes near, a crew of 3 rolls it out (two push + pump, one aims the hose) and soaks it till it sets solid into a lava-stone statue. The tank empties as it sprays, so it rolls home to refill from the water stores. Dig the statues for lava stone, the toughest wall there is.", cost: { wood: 14, hide: 6, bone: 4, clay: 4 }, w: 2, h: 2, solid: false, tech: "firefighting", work: 14, hp: 300 },
  fireStation: { kind: "fireStation", icon: "🚒", name: "Sonic fire station", tip: "Stores the ultrasonic fire emitters (smiths make them here) and rings the alarm: when fire breaks out near camp or the station, a crew grabs emitters and shakes the flames out from a safe distance. Emitters go back on the rack afterwards.", cost: { stone: 8, wood: 6, copper: 2 }, w: 3, h: 2, solid: true, tech: "sonicFire", work: 9, hp: 520 },
  tack: { kind: "tack", icon: "🧰", name: "Tack + harness station", tip: "Saddles, harnesses + cargo frames. Trainers train 25% faster with it, and rider teams carry more.", cost: { wood: 3, hide: 3, bone: 2 }, w: 2, h: 1, solid: true, tech: "taming", work: 5, hp: 180 },
  healer: { kind: "healer", icon: "🌿", name: "Healing hut", tip: "Hurt people take one of its two beds for a short stay and walk out mended. Tap it later to grow it into an infirmary (copper bars), then a hospital (silver bars + salt) with more beds.", cost: { wood: 4, leaves: 6 }, w: 2, h: 2, solid: true, tech: "medicine", work: 6, hp: 280 },
  pen: { kind: "pen", icon: "🐾", name: "Animal pen", tip: "Battle-trained pets rest inside at night and stay close between fights. They still leave to eat, drink, defend and carry riders.", cost: { stick: 8, wood: 2 }, w: 3, h: 2, solid: false, tech: "taming", work: 5, hp: 200 },
  post: { kind: "post", icon: "🚩", name: "Gathering post", tip: "A far-away drop-off for wood, stone and ore.", cost: { stick: 4 }, w: 1, h: 1, solid: false, work: 2, hp: 120 },
  trap: { kind: "trap", icon: "🪤", name: "Spike trap", tip: "Hurts and slows dinosaurs that step on it.", cost: { stick: 3, wood: 1 }, w: 1, h: 1, solid: false, tech: "spear", work: 3, hp: 3 },
  bridge: { kind: "bridge", icon: "🌉", name: "Bridge", tip: "Walk across rivers and shallows at full speed. Too wobbly for big dinosaurs — only chicken-sized ones can cross.", cost: { wood: 3 }, w: 1, h: 1, solid: false, tech: "axe", work: 4, hp: 200 },
  path: { kind: "path", icon: "🟨", name: "Path", tip: "Packed stone: people walk faster.", cost: { stone: 1 }, w: 1, h: 1, solid: false, work: 1, hp: 100 },
  boneTorch: { kind: "boneTorch", icon: "🔥", name: "Bone tiki torch", tip: "Drag to string warm lights along walking routes. Always lit without using camp energy; builders need bones and a stick.", cost: { bone: 2, stick: 1 }, w: 1, h: 1, solid: false, tech: "fire", work: 2, hp: 100 },
  tannery: { kind: "tannery", icon: "🪵", name: "Hide rack", tip: "Stretch + dry dinosaur hides. Makes cloaks, rainproof gear, tunics, furs and hide tent covers.", cost: { stick: 6, bone: 2 }, w: 2, h: 1, solid: true, tech: "tools", work: 5, hp: 220 },
  spikes: { kind: "spikes", icon: "🦴", name: "Bone spikes", tip: "Sharpened bones angled outward. Hurt + slow small and medium attackers; big ones just get slowed. Drag to line your walls.", cost: { bone: 2, stick: 1 }, w: 1, h: 1, solid: false, tech: "spear", work: 3, hp: 10 },
  barricade: { kind: "barricade", icon: "✖️", name: "Bone barricade", tip: "A low crossed-bone barrier. Blocks the way like a short wall and pricks anything that shoves it.", cost: { bone: 4, wood: 1 }, w: 1, h: 1, solid: true, tech: "palisade", work: 4, hp: 170 },
  totem: { kind: "totem", icon: "💀", name: "Bone totem", tip: "A tall skull totem. Wild predators think twice about coming near (raiders don't care).", cost: { bone: 3, tooth: 1, stick: 2 }, w: 1, h: 1, solid: true, work: 4, hp: 150 },
  refinery: { kind: "refinery", icon: "🏭", name: "Refinery", tip: "Smelts raw gold, silver and copper from the mine into bars (burns coal first, or a log per bar). Raw ore and stacks of bars pile up outside it.", cost: { stone: 6, clay: 4, iron: 2 }, w: 3, h: 2, solid: true, tech: "smelting", work: 10, hp: 520 },
  mill: { kind: "mill", icon: "🌀", name: "Grain mill", tip: "Grinds harvested wheat and barley into flour. Flour can be baked into filling food.", cost: { wood: 5, stone: 3, stick: 2 }, w: 2, h: 2, solid: true, tech: "farming", work: 7, hp: 320 },
  bakery: { kind: "bakery", icon: "🍞", name: "Bakery", tip: "Bakes flour into hearty bread. Each batch turns 2 flour into 5 cooked food.", cost: { stone: 4, clay: 3, wood: 3 }, w: 2, h: 2, solid: true, tech: "farming", work: 8, hp: 360 },
  shelterDeep: { kind: "shelterDeep", icon: "🕳️", name: "Deep shelter", tip: "A bunker dug deep and roofed with stone. When the sky falls, the people inside have a chance.", cost: { stone: 14, wood: 8 }, w: 3, h: 2, solid: true, civ: "deepShelter", work: 18, hp: 1200 },
  resTable: { kind: "resTable", icon: "🔔", name: "Resonance table", tip: "Researchers study here (twice as fast). Tap it to run tuning experiments.", cost: { stone: 4, wood: 2 }, w: 2, h: 1, solid: true, civ: "resonance", work: 5, hp: 260 },
  chamber: { kind: "chamber", icon: "🔮", name: "Crystal chamber", tip: "A small stone room around a tuned crystal: makes and stores a little energy.", cost: { stone: 6, quartz: 2, crystal: 1 }, w: 2, h: 2, solid: true, civ: "quartzTuning", work: 9, hp: 420 },
  shapingYard: { kind: "shapingYard", icon: "🔷", name: "Shaping yard", tip: "Stone shapers cut raw stone into many-sided blocks (shaped stone) for polygon walls + monuments.", cost: { stone: 6, wood: 3 }, w: 2, h: 2, solid: true, civ: "precisionStone", work: 7, hp: 380 },
  energyTower: { kind: "energyTower", icon: "⚡", name: "Energy tower", tip: "A copper-wound stone spire: makes and stores Resonance energy. Glows brighter in storms.", cost: { stone: 4, copper: 3, quartz: 1 }, w: 1, h: 1, solid: true, civ: "copperRes", work: 7, hp: 320 },
  condenser: { kind: "condenser", icon: "💧", name: "Air condenser", tip: "Pulls water from the air into the jars. Best in rain + fog, slow in dry heat. Uses a little energy.", cost: { copper: 2, clay: 3, stone: 2 }, w: 1, h: 1, solid: true, civ: "waterAir", work: 6, hp: 260 },
  obelisk: { kind: "obelisk", icon: "🗿", name: "Obelisk", tip: "A tall shaped-stone needle with a quartz tip: hums out a steady trickle of energy.", cost: { shaped: 3, quartz: 1 }, w: 1, h: 1, solid: true, civ: "precisionStone", work: 9, hp: 600 },
  stoneCircle: { kind: "stoneCircle", icon: "⭕", name: "Stone circle", tip: "Standing megaliths in a ring. Makes energy, and plant-eaters like to gather around it.", cost: { shaped: 6 }, w: 3, h: 3, solid: false, civ: "monumental", work: 12, hp: 900 },
  levPad: { kind: "levPad", icon: "🪶", name: "Lift pad", tip: "Floats shaped blocks to monuments within range (much faster building) and lets you place megaliths with the Levitate tool.", cost: { shaped: 2, magnetite: 2, copper: 1 }, w: 2, h: 2, solid: false, civ: "levitation", work: 8, hp: 400 },
  beamTower: { kind: "beamTower", icon: "🔆", name: "Beam tower", tip: "Fires a crystal beam at attackers and dragons (uses energy, needs to cool down). Beams can light dry grass!", cost: { shaped: 2, crystal: 1, copper: 2 }, w: 1, h: 1, solid: true, civ: "energyWeapons", work: 10, hp: 520 },
  pylon: { kind: "pylon", icon: "🔹", name: "Pylon", tip: "Pylons link into a bright, vibrating barrier that zaps and repels every unfriendly dinosaur, including flyers. Uses energy.", cost: { copper: 1, magnetite: 1, stone: 2 }, w: 1, h: 1, solid: true, civ: "defensiveEnergy", work: 5, hp: 320 },
  pyramid: { kind: "pyramid", icon: "🔺", name: "Pyramid", tip: "Seven stages. Activate the core, then clad the pyramid in smooth limestone for more power, storage and a brighter beam.", cost: PYRAMID_STAGES[0].cost, w: 5, h: 4, solid: true, civ: "monumental", work: PYRAMID_STAGES[0].work, hp: 4000 },
  dragonShield: { kind: "dragonShield", icon: "🛡️", name: "Dragon Shield", tip: "Fantasy tech: a crystal frequency pylon. Put them round the edge of town: their fields knit together, and a hostile dragon flying in gets rattled by the hum and turns away (it isn't hurt). Uses energy while it works; tap one to upgrade it.", cost: { copper: 2, magnetite: 1, quartz: 1, stone: 2 }, w: 1, h: 1, solid: true, civ: "defensiveEnergy", work: 7, hp: 420 },
  resShield: { kind: "resShield", icon: "🌀", name: "Resonance shield", tip: "Raises a dome of energy over the camp. With enough stored energy it might hold when the sky falls.", cost: { crystal: 3, meteorite: 2, shaped: 4, copper: 4 }, w: 2, h: 2, solid: true, civ: "advancedArch", work: 16, hp: 900 },
};

/** What a building still costs right now (the pyramid goes up stage by stage). */
export function buildingCost(b: Pick<Building, "kind" | "stage">): Cost {
  if (b.kind === "pyramid") return PYRAMID_STAGES[Math.min(b.stage ?? 0, PYRAMID_STAGES.length - 1)].cost;
  return BUILDINGS[b.kind].cost;
}
export function buildingWork(b: Pick<Building, "kind" | "stage">): number {
  if (b.kind === "pyramid") return PYRAMID_STAGES[Math.min(b.stage ?? 0, PYRAMID_STAGES.length - 1)].work;
  return BUILDINGS[b.kind].work;
}

/* ------------------------------ housing ------------------------------ */

export interface HousingTier {
  icon: string;
  name: string;
  /** people it sleeps */
  cap: number;
  /** 0..1 how warm it is inside */
  warmth: number;
  /** 0..1 protection from storms, fire and claws */
  protect: number;
  /** contained hearth fire inside */
  hearth: boolean;
  /** cost to upgrade INTO this tier */
  cost: Cost;
  /** needs the polygon age (shaped stone): Precision stone or Dressed masonry */
  polygon?: boolean;
}

export const HOUSING: HousingTier[] = [
  { icon: "⛺", name: "Tent", cap: 2, warmth: 0.3, protect: 0.2, hearth: false, cost: {} },
  { icon: "🏕️", name: "Hide tent", cap: 3, warmth: 0.46, protect: 0.4, hearth: false, cost: { stick: 3, hide: 3, grass: 2 } },
  { icon: "🛖", name: "Wooden hut", cap: 4, warmth: 0.58, protect: 0.5, hearth: false, cost: { wood: 4, stick: 4, leaves: 4 } },
  { icon: "🏠", name: "Reinforced house", cap: 5, warmth: 0.78, protect: 0.72, hearth: true, cost: { wood: 6, stone: 4, clay: 2 } },
  { icon: "🏡", name: "Stone house", cap: 6, warmth: 0.92, protect: 0.92, hearth: true, cost: { stone: 8, clay: 3, wood: 2 } },
  { icon: "💠", name: "Polygon house", cap: 8, warmth: 1, protect: 1, hearth: true, cost: { shaped: 6, stone: 2, copperBar: 1 }, polygon: true },
];

/** Quick blueprint stages: a tent goes up fast. (Huts use SHELTER_STAGES.) */
export const TENT_STAGES: { label: string; need: "stick" | "leaves"; n: number }[] = [
  { label: "Poles", need: "stick", n: 3 },
  { label: "Cover", need: "leaves", n: 3 },
];

/* ------------------------------ weapons ------------------------------ */

export interface WeaponDef {
  id: string;
  kind: WeaponKind;
  tier: number;
  name: string;
  icon: string;
  /** melee weapons hit from `range`; ranged ones throw / shoot */
  melee: boolean;
  proj?: ProjectileKind;
  range: number;
  dmg: number;
  cd: number;
  /** projectile speed */
  speed: number;
  /** biggest prey (body px) a hunter picks with it */
  prey: number;
  cost: Cost;
  /** building that crafts it */
  at: Station;
  tech?: TechId;
  civ?: CivTechId;
  /** what its blade / head is made of (how it's drawn); metal weapons without one are iron */
  metal?: "copper" | "steel";
  /** runs on its own crystal cell: an energy weapon that doesn't draw on the grid */
  battery?: boolean;
  /** carried by everyone as a sidearm (Gear.sidearm), not a fighter's main weapon (territory.ts) */
  sidearm?: boolean;
}

/** Blade colours by metal (stone + bone, copper, iron, steel). */
export const METAL_COLOR = { stone: "#8f8a82", copper: "#d58a52", iron: "#b8c0c8", steel: "#e6ebf1" } as const;

/** Where things get made. */
export type Station = "camp" | "workshop" | "blacksmith" | "tannery";

export const WEAPONS: WeaponDef[] = [
  { id: "spear1", kind: "spear", tier: 1, name: "Wooden spear", icon: "🗡️", melee: false, proj: "spear", range: 120, dmg: 26, cd: 2, speed: 360, prey: 60, cost: { stick: 2, stone: 1 }, at: "camp", tech: "spear" },
  { id: "spearB", kind: "spear", tier: 1, name: "Bone spear", icon: "🦴", melee: false, proj: "spear", range: 125, dmg: 34, cd: 2, speed: 380, prey: 70, cost: { stick: 2, bone: 2 }, at: "camp", tech: "spear" },
  { id: "spearC", metal: "copper", kind: "spear", tier: 2, name: "Copper spear", icon: "🗡️", melee: false, proj: "spear", range: 130, dmg: 37, cd: 2, speed: 390, prey: 78, cost: { wood: 1, copperBar: 1 }, at: "blacksmith" },
  { id: "spear2", kind: "spear", tier: 2, name: "Iron spear", icon: "🔱", melee: false, proj: "spear", range: 135, dmg: 40, cd: 2, speed: 400, prey: 85, cost: { wood: 1, iron: 2 }, at: "blacksmith" },
  { id: "spear3", metal: "steel", kind: "spear", tier: 3, name: "Heavy war spear", icon: "⚜️", melee: false, proj: "spear", range: 145, dmg: 62, cd: 2.3, speed: 420, prey: 120, cost: { wood: 2, steel: 2, obsidian: 1 }, at: "blacksmith" },
  { id: "sword1", kind: "sword", tier: 1, name: "Flint blade", icon: "🔪", melee: true, range: 34, dmg: 30, cd: 1.1, speed: 0, prey: 55, cost: { stick: 1, flint: 2 }, at: "workshop" },
  { id: "knifeB", kind: "sword", tier: 1, name: "Bone knife", icon: "🔪", melee: true, range: 30, dmg: 24, cd: 0.8, speed: 0, prey: 50, cost: { bone: 2, stick: 1 }, at: "camp", tech: "tools" },
  { id: "swordC", metal: "copper", kind: "sword", tier: 2, name: "Copper sword", icon: "🗡️", melee: true, range: 35, dmg: 38, cd: 1.1, speed: 0, prey: 68, cost: { wood: 1, copperBar: 2 }, at: "blacksmith" },
  { id: "sword2", kind: "sword", tier: 2, name: "Iron sword", icon: "🗡️", melee: true, range: 36, dmg: 46, cd: 1.1, speed: 0, prey: 80, cost: { wood: 1, iron: 3 }, at: "blacksmith" },
  { id: "sword3", metal: "steel", kind: "sword", tier: 3, name: "Great battle sword", icon: "⚔️", melee: true, range: 40, dmg: 72, cd: 1.4, speed: 0, prey: 130, cost: { steel: 3, gold: 1 }, at: "blacksmith" },
  // every grown-up starts with one: a knobbly wooden club, until the tribe invents something better (tribe.weaponFor)
  { id: "club", kind: "club", tier: 0, name: "Wooden club", icon: "🏏", melee: true, range: 30, dmg: 16, cd: 1.2, speed: 0, prey: 35, cost: { stick: 1 }, at: "camp" },
  { id: "axe1", kind: "axe", tier: 1, name: "Stone axe", icon: "🪓", melee: true, range: 32, dmg: 28, cd: 1.3, speed: 0, prey: 55, cost: { stick: 1, stone: 2 }, at: "camp", tech: "axe" },
  { id: "axeB", kind: "axe", tier: 1, name: "Bone-edge axe", icon: "🪓", melee: true, range: 32, dmg: 36, cd: 1.3, speed: 0, prey: 65, cost: { wood: 1, bone: 2, tooth: 1 }, at: "camp", tech: "axe" },
  { id: "axeC", metal: "copper", kind: "axe", tier: 2, name: "Copper axe", icon: "🪓", melee: true, range: 33, dmg: 39, cd: 1.3, speed: 0, prey: 72, cost: { wood: 1, copperBar: 1 }, at: "blacksmith" },
  { id: "axe2", kind: "axe", tier: 2, name: "Iron axe", icon: "🪓", melee: true, range: 34, dmg: 44, cd: 1.3, speed: 0, prey: 80, cost: { wood: 1, iron: 2 }, at: "blacksmith" },
  { id: "axe3", metal: "steel", kind: "axe", tier: 3, name: "Battle axe", icon: "🪓", melee: true, range: 38, dmg: 70, cd: 1.7, speed: 0, prey: 130, cost: { steel: 3, obsidian: 1 }, at: "blacksmith" },
  { id: "bow1", kind: "bow", tier: 1, name: "Simple bow", icon: "🏹", melee: false, proj: "arrow", range: 250, dmg: 22, cd: 1.3, speed: 620, prey: 95, cost: { stick: 3, grass: 2 }, at: "camp", tech: "bow" },
  { id: "bow2", kind: "bow", tier: 2, name: "Reinforced bow", icon: "🏹", melee: false, proj: "arrow", range: 290, dmg: 31, cd: 1.3, speed: 680, prey: 120, cost: { wood: 2, tar: 1, grass: 2 }, at: "workshop" },
  { id: "bow3", kind: "bow", tier: 3, name: "War bow", icon: "🎯", melee: false, proj: "bolt", range: 340, dmg: 46, cd: 2, speed: 820, prey: 150, cost: { wood: 2, iron: 1, tar: 1 }, at: "blacksmith" },
  // fantasy tech: a crystal-tipped staff that throws a bolt of light
  { id: "lance", kind: "spear", tier: 3, name: "Resonance lance", icon: "🔆", melee: false, proj: "beam", range: 300, dmg: 58, cd: 1.9, speed: 1500, prey: 140, cost: { copper: 2, crystal: 1, wood: 1 }, at: "workshop", civ: "precisionStone" },
  // sidearms every grown-up carries: they drive wild animals out of the settlement and fight off raiders (territory.ts)
  { id: "shockStick", kind: "sword", tier: 3, name: "Shock stick", icon: "⚡", melee: true, range: 38, dmg: 50, cd: 0.9, speed: 0, prey: 110, cost: { copperBar: 1, crystal: 1, stick: 1 }, at: "workshop", civ: "energyStorage", battery: true, sidearm: true },
  { id: "rayGun", kind: "bow", tier: 3, name: "Ray gun", icon: "🔫", melee: false, proj: "beam", range: 280, dmg: 44, cd: 1.5, speed: 1400, prey: 120, cost: { copperBar: 1, crystal: 1, quartz: 1 }, at: "workshop", civ: "energyStorage", battery: true, sidearm: true },
  { id: "nightSidearm", kind: "bow", tier: 3, name: "Night energy sidearm", icon: "⚡", melee: false, proj: "beam", range: 230, dmg: 42, cd: 2.3, speed: 1350, prey: 105, cost: { copper: 3, crystal: 2, quartz: 1 }, at: "workshop", civ: "nightDefenseGear" },
];

export const WEAPON_BY_ID: Record<string, WeaponDef> = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

export const WEAPON_KINDS: { kind: WeaponKind; icon: string; name: string }[] = [
  { kind: "spear", icon: "🗡️", name: "Spear" },
  { kind: "bow", icon: "🏹", name: "Bow" },
  { kind: "sword", icon: "⚔️", name: "Sword" },
  { kind: "axe", icon: "🪓", name: "Axe" },
];

export interface ShieldDef {
  id: string;
  tier: number;
  name: string;
  /** fraction of damage blocked */
  block: number;
  cost: Cost;
  at: "workshop" | "blacksmith";
}

export const SHIELDS: ShieldDef[] = [
  { id: "shield1", tier: 1, name: "Wood shield", block: 0.18, cost: { wood: 2 }, at: "workshop" },
  { id: "shield2", tier: 2, name: "Reinforced shield", block: 0.3, cost: { wood: 2, tar: 1, stone: 1 }, at: "workshop" },
  { id: "shield3", tier: 3, name: "Iron shield", block: 0.45, cost: { iron: 3 }, at: "blacksmith" },
  { id: "shield4", tier: 4, name: "Steel tower shield", block: 0.55, cost: { steel: 3, hide: 1 }, at: "blacksmith" },
];

export const SHIELD_BY_ID: Record<string, ShieldDef> = Object.fromEntries(SHIELDS.map((s) => [s.id, s]));

/* ------------------------------ hide clothing ------------------------------ */

export interface OutfitDef {
  id: string;
  civ?: CivTechId;
  /** a camp invention it needs */
  tech?: TechId;
  name: string;
  icon: string;
  /** 0..1 how much rain + wet it keeps off */
  rain: number;
  /** 0..1 how much cold it keeps out */
  warmth: number;
  /** fraction of bites blocked (stacks with shields) */
  armor: number;
  cost: Cost;
  at: Station;
  tip: string;
  /** how it's drawn */
  color: string;
  trim: string;
  hood: boolean;
  /** winter gear tier (1 basic hide … 4 elite): drawn with fur trim, boots + mitts */
  winter?: number;
}

export const OUTFITS: OutfitDef[] = [
  { id: "cloak", name: "Hide cloak", icon: "🧥", rain: 0.35, warmth: 0.35, armor: 0, cost: { hide: 2 }, at: "tannery", tip: "A warm hide cloak. Keeps off some rain and chill.", color: "#9b6b43", trim: "#6b4527", hood: false },
  { id: "raincloak", name: "Rainproof cloak", icon: "🌧️", rain: 0.92, warmth: 0.3, armor: 0, cost: { hide: 3, tar: 1 }, at: "tannery", tip: "Tar-sealed hide with a hood. Workers keep going in rain and storms.", color: "#4f5a3c", trim: "#2c321f", hood: true },
  { id: "tunic", name: "Hide tunic", icon: "🦺", rain: 0.2, warmth: 0.25, armor: 0.12, cost: { hide: 2, bone: 1 }, at: "tannery", tip: "Thick hide with bone toggles: light armour against bites.", color: "#7d5233", trim: "#e9dcc0", hood: false },
  // dragon raiders (see dragonRaid.ts)
  { id: "dragonMail", name: "Dragon-slayer armour", icon: "🛡️", rain: 0.5, warmth: 0.55, armor: 0.3, cost: { hide: 4, bone: 4, clay: 2 }, at: "tannery", tech: "dragonHunting", tip: "Clay-baked scale armour with bone spikes: dragon fire does less than half the harm. Dragon slayers pull it on.", color: "#8e2f24", trim: "#e8c45d", hood: true },
  { id: "runnerKit", name: "Egg runner's kit", icon: "🎒", rain: 0.3, warmth: 0.3, armor: 0.05, cost: { hide: 3, grass: 3 }, at: "tannery", tech: "dragonHunting", tip: "Light leathers and a padded two-egg satchel: runners carry two dragon eggs and outrun everyone.", color: "#3f7a4a", trim: "#e9d9a6", hood: false },
  // winter gear: basic hide gear → fur winter gear → reinforced → elite cold-weather gear
  { id: "hideGear", name: "Basic hide gear", icon: "🧤", rain: 0.3, warmth: 0.6, armor: 0.04, cost: { hide: 3, grass: 1 }, at: "camp", tip: "Hood, boots + mitts of hide, sewn at the camp fire (no hide rack needed). Fewer cold days lost, a little faster through snow.", color: "#8a6240", trim: "#d9c7a5", hood: true, winter: 1 },
  { id: "furs", name: "Fur winter gear", icon: "🧣", rain: 0.45, warmth: 0.88, armor: 0.06, cost: { hide: 4, grass: 2 }, at: "tannery", tip: "Double hide stuffed with grass, fur-lined. Keeps people working through snow, blizzards and mountain trips.", color: "#a88a68", trim: "#f4efe6", hood: true, winter: 2 },
  { id: "winterMail", name: "Reinforced winter gear", icon: "🥾", rain: 0.55, warmth: 0.93, armor: 0.15, cost: { hide: 4, bone: 3, grass: 2 }, at: "tannery", tip: "Fur gear with bone-plated boots + shoulders: warm and tough. Guards can hold the walls in a blizzard.", color: "#7a6a58", trim: "#efe7da", hood: true, winter: 3 },
  { id: "eliteWinter", name: "Elite cold-weather gear", icon: "🏔️", rain: 0.75, warmth: 1, armor: 0.25, cost: { hide: 5, iron: 2, copperBar: 1 }, at: "blacksmith", tip: "Iron-ringed fur armour with sealed boots. Nothing slows them in the snow; cold barely touches them.", color: "#5f6670", trim: "#f6f2ea", hood: true, winter: 4 },
  { id: "nightHide", civ: "nightClothing", name: "Night hide gear", icon: "🌙", rain: 0.7, warmth: 0.7, armor: 0.12, cost: { hide: 3, copper: 1 }, at: "tannery", tip: "Dark hide, covered shoulders, utility belt and strong boots for night work.", color: "#253044", trim: "#82a3b5", hood: true },
  { id: "nightLit", civ: "energyLitClothing", name: "Resonance night suit", icon: "💠", rain: 0.9, warmth: 0.85, armor: 0.2, cost: { hide: 3, copper: 2, quartz: 1, crystal: 1 }, at: "workshop", tip: "Fantasy pyramid-powered chest and shoulder lights. Falls back to dark hide when the grid is off.", color: "#202d3c", trim: "#62dce6", hood: true },
  { id: "nightArmor", civ: "nightDefenseGear", name: "Night defense suit", icon: "🛡️", rain: 0.95, warmth: 0.9, armor: 0.32, cost: { hide: 4, copper: 2, crystal: 1, shaped: 1 }, at: "workshop", tip: "Reinforced boots, shoulder plates and powered trim for night guards.", color: "#1c2733", trim: "#9ceef2", hood: true },
];

export const OUTFIT_BY_ID: Record<string, OutfitDef> = Object.fromEntries(OUTFITS.map((o) => [o.id, o]));

/* ------------------------------ helmets (metal from the mine) ------------------------------ */

export interface HelmetDef {
  id: string;
  name: string;
  icon: string;
  /** fraction of damage blocked (bites, rocks, cave-ins) */
  armor: number;
  cost: Cost;
  at: Station;
  civ?: CivTechId;
  color: string;
  trim: string;
  /** a magical glow (the crystal helm) */
  glow?: boolean;
  tip: string;
}

export const HELMETS: HelmetDef[] = [
  { id: "helmCopper", name: "Copper helmet", icon: "🪖", armor: 0.12, cost: { copperBar: 1 }, at: "blacksmith", color: "#d07a42", trim: "#8f4a22", tip: "Hammered copper: takes the edge off bites and falling rock." },
  { id: "helmIron", name: "Iron helmet", icon: "⛑️", armor: 0.18, cost: { iron: 2 }, at: "blacksmith", color: "#9aa3ad", trim: "#5d646d", tip: "Plain and tough." },
  { id: "helmSilver", name: "Silver helmet", icon: "🪖", armor: 0.22, cost: { silverBar: 1, iron: 1 }, at: "blacksmith", color: "#e4e8ee", trim: "#9aa3b2", tip: "Bright silver over an iron cap." },
  { id: "helmGold", name: "Gold helmet", icon: "👑", armor: 0.24, cost: { goldBar: 1, iron: 1 }, at: "blacksmith", color: "#f4c84a", trim: "#b8861d", tip: "Gold-plated: heavy, shiny and very proud." },
  { id: "helmCrystal", name: "Crystal helm", icon: "💠", armor: 0.32, cost: { silverBar: 1, crystal: 1, shaped: 1 }, at: "blacksmith", civ: "precisionStone", color: "#8fe3ff", trim: "#e4e8ee", glow: true, tip: "Polygon-cut crystal set in silver. It hums and glows." },
];

export const HELMET_BY_ID: Record<string, HelmetDef> = Object.fromEntries(HELMETS.map((h) => [h.id, h]));

/* ------------------------------ body armour (worn over the clothes) ------------------------------ */

export interface ArmorDef {
  id: string;
  name: string;
  icon: string;
  /** 0..1 how good it is (gear.ts turns it into damage taken) */
  armor: number;
  /** extra protection up on a mount (rider armour) */
  mounted?: number;
  cost: Cost;
  at: Station;
  /** how it's drawn: the plates, their edging, and gold trim for the elite set */
  look: "hide" | "scale" | "mail" | "plate";
  color: string;
  trim: string;
  gilded?: boolean;
  tip: string;
}

/** Each set is a breastplate with arm guards + greaves (forearms + shins). */
export const ARMORS: ArmorDef[] = [
  { id: "armorHide", name: "Hardened hide armour", icon: "🦺", armor: 0.12, cost: { hide: 3, bone: 1 }, at: "tannery", look: "hide", color: "#7d5233", trim: "#4e3220", tip: "Boiled, hardened hide with bone studs, arm guards and shin wraps. Light: workers can wear it all day." },
  { id: "armorCopper", name: "Copper scale armour", icon: "🟧", armor: 0.2, cost: { copperBar: 2, hide: 2 }, at: "blacksmith", look: "scale", color: "#d07a42", trim: "#8f4a22", tip: "Overlapping copper scales on hide, copper arm guards and greaves." },
  { id: "armorIron", name: "Iron mail", icon: "⛓️", armor: 0.28, cost: { iron: 4, hide: 1 }, at: "blacksmith", look: "mail", color: "#9aa3ad", trim: "#5d646d", tip: "Riveted iron rings over a padded jacket, iron vambraces and greaves." },
  { id: "armorSteel", name: "Reinforced steel plate", icon: "🛡️", armor: 0.36, cost: { steel: 3, iron: 1, hide: 1 }, at: "blacksmith", look: "plate", color: "#c3cad2", trim: "#59616b", tip: "Steel breastplate, shoulder plates, arm guards and greaves. Bites and clubs mostly glance off." },
  { id: "armorElite", name: "Gold-trimmed elite armour", icon: "👑", armor: 0.42, cost: { steel: 3, goldBar: 1, hide: 1 }, at: "blacksmith", look: "plate", color: "#d3d8de", trim: "#c9972a", gilded: true, tip: "Polished steel plate edged in gold, for the champions of the tribe. The best armour there is." },
  { id: "armorRider", name: "Heavy rider armour", icon: "🏇", armor: 0.32, mounted: 0.25, cost: { steel: 2, iron: 2, hide: 2 }, at: "blacksmith", look: "plate", color: "#8f969e", trim: "#3f454c", tip: "Steel plate cut for the saddle: tough on foot and much tougher up on a dino or a dragon." },
];

export const ARMOR_BY_ID: Record<string, ArmorDef> = Object.fromEntries(ARMORS.map((a) => [a.id, a]));

/* ------------------------------ tribe kits (one-time crafts) ------------------------------ */

export interface KitDef {
  id: string;
  name: string;
  icon: string;
  cost: Cost;
  at: Station;
  tip: string;
  civ?: CivTechId;
}

export const KITS: KitDef[] = [
  { id: "boneKnives", name: "Bone knives", icon: "🔪", cost: { bone: 3, flint: 1 }, at: "camp", tip: "Everyone harvests carcasses much faster." },
  { id: "waterSkins", name: "Water skins", icon: "💧", cost: { hide: 2 }, at: "tannery", tip: "Carry twice the water: faster fire fighting, fuller jars." },
  { id: "storageWraps", name: "Storage wraps", icon: "📦", cost: { hide: 3 }, at: "tannery", tip: "Food wrapped in hide: raiders steal far less from the stockpile." },
  { id: "hideCovers", name: "Hide tent covers", icon: "⛺", cost: { hide: 4, stick: 2 }, at: "tannery", tip: "Every tent + hut gets a hide cover: warmer, drier, fires stay lit." },
  // Resonance tools (fantasy tech)
  { id: "cutter", name: "Resonance cutters", icon: "🪚", cost: { copper: 2, quartz: 1 }, at: "workshop", civ: "precisionStone", tip: "Stone shapers cut twice as fast; quarries give more stone." },
  { id: "drill", name: "Crystal drills", icon: "🔩", cost: { copper: 2, crystal: 1 }, at: "workshop", civ: "quartzTuning", tip: "Miners dig copper, quartz, magnetite + crystal twice as fast." },
  { id: "harness", name: "Levitation harnesses", icon: "🪢", cost: { magnetite: 2, hide: 2 }, at: "workshop", civ: "levitation", tip: "Builders carry three times as much shaped stone." },
  { id: "torch", name: "Energy torches", icon: "🔦", cost: { copper: 1, crystal: 1 }, at: "workshop", civ: "energyStorage", tip: "Builders hammer 50% faster; technicians fix overloads quicker." },
  { id: "precision", name: "Precision tools", icon: "📐", cost: { quartz: 2, copper: 1 }, at: "workshop", civ: "precisionStone", tip: "Polygon walls + monuments go up 50% faster." },
  // down the mine
  { id: "copperPick", name: "Copper picks", icon: "⛏️", cost: { copper: 3, stick: 2 }, at: "camp", tip: "Down the mine: miners dig 15% faster and chip extra ore off rich deposits." },
  { id: "shovel", name: "Copper shovels", icon: "🪏", cost: { wood: 2, copper: 1 }, at: "camp", tip: "Down the mine: soil, clay, sandstone and cave-in rubble shift almost twice as fast." },
  { id: "chisel", name: "Fossil chisels", icon: "🔨", cost: { copper: 1, flint: 2 }, at: "camp", tip: "Down the mine: fossils and artifacts come out whole (without one, some crack) and give more." },
  { id: "minerPack", name: "Miner's packs", icon: "🎒", cost: { hide: 3, stick: 2 }, at: "tannery", tip: "Down the mine: every miner carries half as much again before walking back to the lift." },
  { id: "crystalLantern", name: "Crystal lanterns", icon: "🏮", cost: { crystal: 1, copper: 1, tar: 1 }, at: "workshop", tip: "Down the mine: miners light up much more rock and spot what's in it from two cells away." },
  { id: "reinforcedPick", name: "Reinforced picks", icon: "⚒️", cost: { iron: 3, magnetite: 2 }, at: "blacksmith", tip: "Down the mine: iron picks hardened with magnetite. Faster again, and they can chew through granite (slowly) without a drill." },
  // the zoo (zoo.ts)
  { id: "beastNets", name: "Capture nets + chains", icon: "🕸️", cost: { iron: 3, hide: 3, grass: 4 }, at: "blacksmith", tip: "Weighted rope nets and iron chains. With them a hunting party can take a Yeti or a Dinosaur Scorpion alive (once it's worn down) and haul it home to a zoo enclosure." },
  // riders
  { id: "steelSaddles", name: "Steel saddles + harness", icon: "🐎", cost: { steel: 2, iron: 2, hide: 4 }, at: "blacksmith", tip: "Every dino + dragon rider gets a steel-framed saddle and harness: riders hit a quarter harder from the saddle and are hurt far less up there." },
  // from the Deep
  { id: "diamondDrill", name: "Diamond drill", icon: "💎", cost: { diamond: 2, iron: 2 }, at: "blacksmith", tip: "Down the mine: cuts granite + volcanic rock twice as fast (and counts as a drill)." },
];

export const KIT_BY_ID: Record<string, KitDef> = Object.fromEntries(KITS.map((k) => [k.id, k]));

export type ForgeCat = "weapons" | "shields" | "armor" | "gear" | "kits";

export interface ForgeItem {
  id: string;
  name: string;
  icon: string;
  tier: number;
  cost: Cost;
  at: string;
  tech: TechId | undefined;
  civ?: CivTechId;
  cat: ForgeCat;
  tip?: string;
}

/** Fire gear, made + stored at the sonic fire station. */
export const FIRE_GEAR = [
  { id: "sonicEmitter", name: "Ultrasonic fire emitter", icon: "🔊", cost: { copper: 2, bone: 2, hide: 1 } as Cost, at: "fireStation", tech: "sonicFire" as TechId, tip: "A tuned copper horn on a hide strap. Its ultrasonic vibration shakes fire out from 150 steps away, no water needed. Stored at the fire station." },
];

/** Anything a smith / tanner can make. */
export const FORGE_ITEMS: ForgeItem[] = [
  ...WEAPONS.map((w) => ({ id: w.id, name: w.name, icon: w.icon, tier: w.tier, cost: w.cost, at: w.at as string, tech: w.tech, civ: w.civ, cat: "weapons" as ForgeCat })),
  ...SHIELDS.map((s) => ({ id: s.id, name: s.name, icon: "🛡️", tier: s.tier, cost: s.cost, at: s.at as string, tech: undefined, cat: "shields" as ForgeCat })),
  ...OUTFITS.map((o) => ({ id: o.id, name: o.name, icon: o.icon, tier: 1, cost: o.cost, at: o.at as string, tech: o.tech, civ: o.civ, cat: "gear" as ForgeCat, tip: o.tip })),
  ...HELMETS.map((h) => ({ id: h.id, name: h.name, icon: h.icon, tier: 2, cost: h.cost, at: h.at as string, tech: undefined, civ: h.civ, cat: "gear" as ForgeCat, tip: h.tip })),
  ...ARMORS.map((a) => ({ id: a.id, name: a.name, icon: a.icon, tier: 2, cost: a.cost, at: a.at as string, tech: undefined, cat: "armor" as ForgeCat, tip: a.tip })),
  ...FIRE_GEAR.map((g) => ({ id: g.id, name: g.name, icon: g.icon, tier: 2, cost: g.cost, at: g.at, tech: g.tech, cat: "gear" as ForgeCat, tip: g.tip })),
  ...KITS.map((k) => ({ id: k.id, name: k.name, icon: k.icon, tier: 1, cost: k.cost, at: k.at as string, tech: undefined, civ: k.civ, cat: "kits" as ForgeCat, tip: k.tip })),
];

/** What a dead dinosaur gives (scales with its size). */
export function carcassYield(size: number, carnivore: boolean, horned: boolean) {
  return {
    meat: Math.max(1, Math.round(size / 13)),
    hide: Math.max(1, Math.round(size / 24)),
    bone: Math.max(1, Math.round(size / 15)),
    tooth: carnivore ? Math.max(1, Math.round(size / 40)) : horned ? 1 : 0,
  };
}

/* ------------------------------ scorpions ------------------------------ */

export interface ScorpionTier {
  name: string;
  /** cost to build (tier 1) or upgrade into this tier */
  cost: Cost;
  range: number;
  dmg: number;
  reload: number;
  speed: number;
  hp: number;
  /** bonus vs dragons */
  big: number;
  at?: "blacksmith";
}

export const SCORPION_TIERS: ScorpionTier[] = [
  { name: "Scorpion", cost: { wood: 4, stick: 4, stone: 2 }, range: 340, dmg: 70, reload: 4.2, speed: 900, hp: 300, big: 1.8 },
  { name: "Reinforced Scorpion", cost: { wood: 4, iron: 2, tar: 1 }, range: 390, dmg: 105, reload: 3.6, speed: 980, hp: 420, big: 2, at: "blacksmith" },
  { name: "Heavy Siege Scorpion", cost: { wood: 4, iron: 4, obsidian: 1, gold: 1 }, range: 450, dmg: 160, reload: 3.4, speed: 1060, hp: 560, big: 2.3, at: "blacksmith" },
];

/* ------------------------------ deposits ------------------------------ */

export const NODES: Record<NodeKind, { icon: string; name: string; gives: Resource | null; per: number; amount: [number, number]; hidden: boolean; color: string; needs?: TechId }> = {
  stone: { icon: "🪨", name: "Loose stone", gives: "stone", per: 2, amount: [14, 22], hidden: false, color: "#9b958b" },
  limestone: { icon: "⬜", name: "Limestone blocks", gives: "limestone", per: 2, amount: [14, 22], hidden: false, color: "#e0d8bd", needs: "tools" },
  clay: { icon: "🟫", name: "Clay lumps", gives: "clay", per: 2, amount: [10, 16], hidden: false, color: "#b6764f" },
  flint: { icon: "🔷", name: "Flint shards", gives: "flint", per: 2, amount: [8, 14], hidden: false, color: "#5f7d99" },
  iron: { icon: "⛓️", name: "Iron ore chunks", gives: "iron", per: 1, amount: [10, 16], hidden: true, color: "#9a5a46", needs: "tools" },
  coal: { icon: "⚫", name: "Coal chunks", gives: "coal", per: 2, amount: [10, 18], hidden: true, color: "#34343b", needs: "tools" },
  silver: { icon: "🥈", name: "Silver ore chunks", gives: "silver", per: 1, amount: [6, 11], hidden: true, color: "#c9d4dc", needs: "tools" },
  gold: { icon: "🪙", name: "Gold nuggets", gives: "gold", per: 1, amount: [4, 7], hidden: true, color: "#f2c94c", needs: "tools" },
  obsidian: { icon: "🔮", name: "Obsidian shards", gives: "obsidian", per: 1, amount: [5, 9], hidden: true, color: "#2b2238", needs: "tools" },
  salt: { icon: "🧂", name: "Salt crystals", gives: "salt", per: 2, amount: [8, 12], hidden: true, color: "#efeae0" },
  tar: { icon: "🛢️", name: "Tar pool", gives: "tar", per: 1, amount: [8, 12], hidden: false, color: "#1d1a17" },
  artifact: { icon: "🏺", name: "Relic fragments", gives: null, per: 1, amount: [1, 1], hidden: true, color: "#c2a26d" },
  fossil: { icon: "🦴", name: "Fossil bones", gives: null, per: 1, amount: [2, 3], hidden: true, color: "#e8dcc0" },
  copper: { icon: "🟠", name: "Copper ore chunks", gives: "copper", per: 1, amount: [10, 16], hidden: false, color: "#c8743f", needs: "tools" },
  quartz: { icon: "💠", name: "Quartz pieces", gives: "quartz", per: 1, amount: [8, 12], hidden: true, color: "#dff1f7", needs: "tools" },
  magnetite: { icon: "🧲", name: "Magnetite stones", gives: "magnetite", per: 1, amount: [6, 10], hidden: true, color: "#3d414b", needs: "tools" },
  crystal: { icon: "🔮", name: "Crystal shards", gives: "crystal", per: 1, amount: [4, 7], hidden: true, color: "#8fe3ff", needs: "tools" },
  diamond: { icon: "💎", name: "Raw diamonds", gives: "diamond", per: 1, amount: [3, 5], hidden: true, color: "#b7f4ef", needs: "tools" },
  meteorite: { icon: "☄️", name: "Meteor fragments", gives: "meteorite", per: 1, amount: [2, 4], hidden: false, color: "#5d4d70", needs: "tools" },
  // dense fire-proof black lava stone to dig: a Lava Monster that set solid (lavaFolk.ts), or placed from the Land tab
  lavaStone: { icon: "🌋", name: "Lava stone", gives: "lavaStone", per: 1, amount: [6, 6], hidden: false, color: "#3b3340", needs: "tools" },
};

/** Deposits the civilization paths care about (older saves get them scattered on load). */
export const CIV_NODES: NodeKind[] = ["copper", "quartz", "magnetite", "crystal", "meteorite"];

/** Little treasures diggers find in artifact mounds. */
export const ARTIFACTS = [
  { icon: "🦟", name: "an insect trapped in amber" },
  { icon: "🪈", name: "a bone flute" },
  { icon: "🐚", name: "a shell necklace" },
  { icon: "🗿", name: "a tiny carved statue" },
  { icon: "🪶", name: "a giant fossil feather" },
  { icon: "🦷", name: "a T. rex tooth" },
  { icon: "🌀", name: "a spiral ammonite" },
];

/** Species gentle enough (and big enough) to ride. */
export const RIDEABLE = new Set(["trike", "para", "iguano", "stego", "ankylo", "apato", "brachio", "camel", "frosthorn"]);
/** Herbivores the tribe can befriend at all. */
export const TAMEABLE = new Set(["trike", "para", "iguano", "stego", "ankylo", "pachy", "apato", "brachio", "ptera", "camel", "frosthorn", "glacierback"]);
