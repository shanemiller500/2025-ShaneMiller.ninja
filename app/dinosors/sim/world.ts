/* ------------------------------------------------------------------ */
/*  World: owns every entity + environment system and steps them in   */
/*  a fixed order. No DOM, no React: render/audio/UI read from it and  */
/*  drain `events`. That keeps it testable headless in Node.           */
/* ------------------------------------------------------------------ */
import { hotSpringsTick } from "./hotSprings";
import { LavaLife } from "./lavaBeasts";
import { DISCOVERY_BY_ID, FACTS } from "../data/facts";
import { SPECIES, sp } from "../data/species";
import { actDino, knock, lookUp, thinkDino } from "./behavior";
import { Camp } from "./camp";
import { addDino, findSpawnSpot, isBaby, moveDino, setState, sizeOf, spawnGroup } from "./dinos";
import { RandomEvents } from "./events";
import { FireSystem } from "./fire";
import { addHuman, say, setHumanState, updateHuman } from "./humans";
import { Shifts } from "./shifts";
import { P, Particles } from "./particles";
import { burnPlantsAt, generatePlants, makePlant, naturalizePlants, sproutWildPlant, plantFuelNear, tallestNear, updatePlants, PLANT_H } from "./plants";
import { compostDeposit } from "./plantCycle";
import type { SeedBed } from "./types";
import { clearPlantsUnderBuilds } from "./buildClear";
import { organizeCastles, type CastleCompound } from "./castleCompound";
import { connectWalls, joinMessage } from "./wallLinks";
import { territoryTick } from "./territory";
import { announceEstates } from "./wineEstate";
import { makeRng, type Rng } from "./rng";
import { SpatialHash } from "./spatial";
import { BASE_TERRAIN_GEN, LM, Terrain, VEG_TILES, cliffY, isWaterTile } from "./terrain";
import {
  MAP_H,
  MAP_W,
  OLD_MAP_H,
  OLD_MAP_W,
  PREV_MAP_W,
  FAR_EAST_W,
  T,
  TILE,
  WORLD_H,
  WORLD_W,
  type Campfire,
  type Creature,
  type Dino,
  type Egg,
  type FishSchool,
  type GameEvent,
  type Human,
  type Item,
  type ItemKind,
  type Plant,
  type Prop,
  type Resource,
  type Shelter,
  type SpeciesId,
} from "./types";
import { LavaSystem, Volcano } from "./volcano";
import { extinctVolcanoTick } from "./extinctVolcano";
import { Weather } from "./weather";
import { Tribe } from "./tribe";
import { announceBirth, baseGenes, evolveWorld, inherit, type SpeciesEvo } from "./genetics";
import { Nav } from "./nav";
import { Colony } from "./colony";
import { Civ } from "./civ";
import { Extinction } from "./extinction";
import { Sky } from "./sky";
import { Almanac } from "./almanac";
import { Mine } from "./mine";
import { updateCrew } from "./miners";
import { hospitalTick } from "./hospital";
import { beastsTick } from "./beasts";
import { zooTick } from "./zoo";
import { lavaBallsTick, lavaTick } from "./lavaFolk";
import { lookoutTick } from "./lookout";
import { clanTick, loadClan, saveClan } from "./yetiClan";
import { riverLifeTick } from "./riverBeasts";
import { beaverTick } from "./beavers";
import { grazeTick } from "./grazing";
import { updatePacks } from "./packs";
import { updateDeepBuilds } from "./deepBuild";
import { updateDeepLife } from "./deepLife";
import { Snow } from "./snow";
import { Dragons } from "./dragons";
import { regrowTick } from "./clearing";
import { moveTick } from "./moving";
import { Rivals } from "./rivals";
import { Diplomacy } from "./diplomacy";
import { Forest } from "./treeFolk";
import { SeaFolk } from "./seaFolk";
import { SandFolk } from "./sandFolk";
import { SnowFolk } from "./snowFolk";
import { SNOW_SPECIES, SnowLife, snowMayLay } from "./snowBeasts";
import { MOUNTAIN_SPECIES, MountainLife, mountainMayLay } from "./mountainLife";
import { PLAINS_SPECIES, PlainsHerds, plainsMayLay } from "./plainsHerds";
import { FolkGroups } from "./folkGroups";
import { Hazards } from "./breath";
import { Monks } from "./monks";
import { prepareEasternRealms } from "./easternRealms";
import { EASTERN_REALMS_FLAG } from "./easternRegions";
import { saveOrcs, loadOrcs } from "./lavaOrcs";
import { saveCombat, loadCombat, nearbyDefenseTick, combatStep } from "./combatResponse";
import { lavaCombatClimate } from "./lavaFolk";
import { loadExtras, saveExtras, type Extras } from "./persist";
import { Atlas } from "./atlas";
import { Priorities } from "./priority";
import { denNear } from "./dinoScorpions";
import { TaskBoard, issue } from "./tasks";
import { Population } from "./population";
import { Wildlife } from "./repopulate";
import { remapRoadFlags } from "./lavaRoads";
import { clearJobsTick, keptClear, loadClearJobs, serializeClearJobs, type ClearJob, type ClearRect } from "./clearArea";
import { Trails } from "./trails";
import { sites, type Site } from "./build";
import { HOUSING } from "../data/colony";
import { hurtHuman } from "./injury";
import { actWorkDino } from "./workDinos";
import { updateCarcass } from "./carcass";
import { hitScorpion, type Side } from "./factions";
import { dragonForBolt, lightningHits, meteorHits } from "./dragonPeril";
import { natureKills, natureKillsBrute, strikeGround } from "./lightningStrike";
import { dies } from "./death";
import type { Carcass } from "./types";
import type { Gear, ShelterPlan } from "./types";
import { DEEP_WOODS_FLAG, growDeepWoods } from "./deepWoods";
import { Purpose, type PurposeSave } from "./purpose";
import { Discovery, type DiscoverySave } from "./discovery";
import { headline } from "./headlines";

/** Save format version. v1 = before the colony upgrade (still loads). */
export const SAVE_VERSION = 2;

/** 24 in-game hours take this many real seconds at 1× speed. */
export const DAY_SECONDS = 420;

/** A meteor's crater (px, for a full-size one): everything in it is killed. */
export const METEOR_KILL_R = 100;

export interface Meteor {
  x: number;
  y: number;
  t: number;
  dur: number;
  /** 1 = a normal meteor; shower rocks start tiny and grow */
  size?: number;
  /** part of a shower: no toast, nobody stops to stare */
  quiet?: boolean;
}

export interface Bolt {
  x: number;
  y: number;
  t: number;
  seed: number;
}

export interface Poi {
  x: number;
  y: number;
  t: number;
}

const MAX_DINOS = 110;

/**
 * id -> position over an entity list that the rest of the sim pushes to, splices and
 * replaces freely. Every hit is checked against the list, and a miss falls back to a plain
 * scan, so it can never hand back something stale; it just makes the usual lookup O(1).
 */
class IdIndex<T extends { id: number }> {
  private list: T[] | null = null;
  private len = -1;
  private dirty = true;
  private at = new Map<number, number>();

  get(list: T[], id: number): T | null {
    if (!id) return null;
    if (this.dirty || list !== this.list || list.length !== this.len) {
      this.at.clear();
      for (let i = 0; i < list.length; i++) this.at.set(list[i].id, i);
      this.list = list;
      this.len = list.length;
      this.dirty = false;
    }
    const k = this.at.get(id);
    if (k !== undefined && list[k]?.id === id) return list[k];
    for (let i = 0; i < list.length; i++)
      if (list[i].id === id) {
        // the list was rearranged since the index was built
        this.dirty = true;
        return list[i];
      }
    return null;
  }
}

export class World {
  seed: number;
  rng: Rng;
  terrain: Terrain;
  private idCounter = 1;

  /** hours, 0..24 */
  time = 9;
  day = 1;
  timeSpeed = 1;
  timePaused = false;
  elapsed = 0;
  daylight = 1;

  dinos: Dino[] = [];
  humans: Human[] = [];
  items: Item[] = [];
  eggs: Egg[] = [];
  /** trampled tiles waiting to grow back into grass (see clearing.ts) */
  cleared: { i: number; at: number }[] = [];
  /** Clear area jobs under way, and the boxes the tribe keeps clear (nothing sprouts there) (clearArea.ts) */
  clearJobs: ClearJob[] = [];
  keepClear: ClearRect[] = [];
  /** things the player asked to have repaired now, whatever the damage (site keys: "building:12", "wall:8"…; build.ts) */
  repairs = new Set<string>();
  /** Ask for a repair (the site list is rebuilt at once, not next frame). */
  askRepair(key: string) {
    this.repairs.add(key);
    this.sitesCache.t = -1;
  }
  private regrowT = 0;
  plants: Plant[] = [];
  seedBeds: SeedBed[] = [];
  seedGrowthAt = 0;
  props: Prop[] = [];
  shelters: Shelter[] = [];
  castleCompounds: CastleCompound[] = [];
  campfires: Campfire[] = [];
  schools: FishSchool[] = [];
  meteors: Meteor[] = [];
  bolts: Bolt[] = [];
  pois: Poi[] = [];
  quake = 0;

  particles = new Particles();
  fire = new FireSystem();
  lava = new LavaSystem();
  /** the first volcano, beside the camp: long gone EXTINCT (cold, green, never erupts: extinctVolcano.ts) */
  volcano = new Volcano(LM.volcano, true);
  /** the second volcano, out in the far east: it wakes when the first one does (twinTick) */
  volcano2 = new Volcano(LM.volcano2);
  /** when the far-east volcano follows the first one up (elapsed s; 0 = not due) */
  private twinAt = 0;
  private twinPrev: string = "idle";
  weather = new Weather();
  camp: Camp;
  tribe = new Tribe();
  shifts = new Shifts();
  randomEvents = new RandomEvents();
  nav = new Nav();
  trails = new Trails();
  colony = new Colony();
  snow = new Snow();
  dragons = new Dragons();
  /** Neanderthal clans (CPU rivals) */
  rivals = new Rivals();
  /** the Tree People: feral tribes up in the forest canopy (treeFolk.ts) */
  forest: Forest;
  diplomacy = new Diplomacy();
  /** the Sea People: stilt villages out on the water, canoe raiders, friends of the sea reptiles (seaFolk.ts) */
  seaFolk: SeaFolk;
  /** the Sand People of the central desert: camel riders, archers, Sand Dragon Riders (sandFolk.ts) */
  sandFolk: SandFolk;
  /** the Snow People of the Great Peaks: igloos, Frosthorn riders, hunting parties (snowFolk.ts) */
  snowFolk: SnowFolk;
  /** the peaks' animals' numbers: snow leopards, Rimeclaws, Frosthorns, Glacierbacks, the Snow Rex + the Yeti (snowBeasts.ts) */
  snowLife: SnowLife;
  /** the lava lands' beasts (lavaBeasts.ts) */
  lavaLife: LavaLife;
  /** the mountain ranges' animals: mountain lions, mountain goats + bighorn sheep (mountainLife.ts) */
  mountainLife: MountainLife;
  /** the plains' migrating herds: buffalo + deer (plainsHerds.ts) */
  plains: PlainsHerds;
  /** how the Tree, Sea + Sand People keep together: families, patrols, raiding parties, caravans (folkGroups.ts) */
  groups = new FolkGroups();
  /** hot sand + frost left on the ground by dragon breath (breath.ts) */
  hazards = new Hazards();
  /** the peaceful Mountain Monks of the Great Peaks (monks.ts) */
  monks: Monks;
  /** what the tribe has seen of the world (the minimap) */
  atlas = new Atlas();
  /** Low / Normal / High / Urgent for anything queued: build sites, mine orders, tasks (priority.ts) */
  priority = new Priorities();
  tasks = new TaskBoard();
  population = new Population();
  /** wild dinosaur numbers: good years, lean years, and nothing ever gone for good (repopulate.ts) */
  wildlife = new Wildlife();
  civ = new Civ();
  extinction = new Extinction();
  /** sky watching: knowledge, the moon, weather forecasts */
  sky = new Sky();
  /** the big seasonal events, planned a season ahead (droughts, cold snaps, meteor showers…) */
  almanac = new Almanac();
  /** morale, festivals, the Ages, the chief's requests, heroes (purpose.ts) */
  purpose = new Purpose();
  /** legendary beasts, the Trophy Hall's collection (discovery.ts) */
  discovery = new Discovery();
  /** The Deep: the mine under the cave (its own grid + random numbers) */
  mine: Mine;
  /** Lifted ore waits on the surface until a trained dinosaur carries it. */
  mineLoads: Partial<Record<Resource, number>> = {};
  /** bumps when huts appear / change footprint (nav) */
  shelterVersion = 0;
  /** frames simulated (for staggering occasional checks) */
  frame = 0;
  /** when the save this world came from was written (0 = brand new world) */
  savedAt = 0;
  /** shared hammering timers per construction site */
  workT = new Map<string, number>();
  private sitesCache: { t: number; list: Site[] } = { t: -1, list: [] };
  /** per-species evolution progress */
  evo: Partial<Record<SpeciesId, SpeciesEvo>> = {};
  evoLeaps = 0;
  /** evolve a million years every couple of minutes by itself */
  evoAuto = false;
  private evoT = 0;

  creatureHash = new SpatialHash<Creature>(128);
  plantHash = new SpatialHash<Plant>(96);
  plantsDirty = true;
  private buildClearT = 1;
  visiblePlants: Plant[] = [];
  herdCenters = new Map<number, { x: number; y: number; n: number }>();

  /** camera center + visible rect (set by the engine; used for LOD) */
  camX = LM.camp.x * TILE;
  camY = LM.camp.y * TILE;
  view = { x0: 0, y0: 0, x1: WORLD_W, y1: WORLD_H };

  events: GameEvent[] = [];
  discoveries = new Set<string>();
  unlocked = new Set<SpeciesId>();
  seen = new Set<SpeciesId>();
  flags = new Set<string>();

  private byId = new Map<number, Creature>();
  private itemIndex = new IdIndex<Item>();
  private plantIndex = new IdIndex<Plant>();

  /** a saved world keeps the map generation it was made with (new worlds get the latest) */
  constructor(seed: number, populate = true, terrainGen = BASE_TERRAIN_GEN) {
    this.seed = seed;
    this.rng = makeRng(seed);
    this.terrain = new Terrain(seed, terrainGen);
    this.camp = new Camp(seed);
    this.mine = new Mine(seed);
    this.forest = new Forest(seed);
    this.seaFolk = new SeaFolk(seed);
    this.sandFolk = new SandFolk(seed);
    this.snowFolk = new SnowFolk(seed);
    this.snowLife = new SnowLife(seed);
    this.lavaLife = new LavaLife(seed);
    this.mountainLife = new MountainLife(seed);
    this.plains = new PlainsHerds(seed);
    this.monks = new Monks(seed);
    this.groups = new FolkGroups(seed);
    this.fire.initFuel(this);
    this.snow.init(this);
    for (const s of SPECIES) if (s.starter) this.unlocked.add(s.id);
    if (populate) {
      this.populate();
      if (terrainGen >= 6) prepareEasternRealms(this);
    }
    else {
      this.wildlife.enabled = false;
      this.forest.enabled = false;
      this.seaFolk.enabled = false;
      this.sandFolk.enabled = false;
      this.snowFolk.enabled = false;
      this.snowLife.enabled = false;
      this.lavaLife.enabled = false;
      this.mountainLife.enabled = false;
      this.plains.enabled = false;
      this.monks.enabled = false;
    }
  }

  /** Construction sites (cached per frame: several builders ask every tick). */
  buildSites(): Site[] {
    if (this.sitesCache.t !== this.elapsed) this.sitesCache = { t: this.elapsed, list: sites(this) };
    return this.sitesCache.list;
  }

  nextId() {
    return this.idCounter++;
  }

  /** The id the next new thing will get (to pick out what was made after a moment). */
  peekId() {
    return this.idCounter;
  }

  /** Make sure new ids stay above n (things loaded with saved ids). */
  reserveIds(n: number) {
    this.idCounter = Math.max(this.idCounter, n + 1);
  }

  /* ---------------------------- setup ---------------------------- */

  private populate() {
    generatePlants(this);
    const at = (p: { x: number; y: number }) => ({ x: p.x * TILE, y: p.y * TILE });
    const g = (s: SpeciesId, p: { x: number; y: number }, n: number) => {
      const c = at(p);
      const list = spawnGroup(this, s, c.x, c.y, n);
      for (const d of list) {
        d.homeX = c.x;
        d.homeY = c.y;
      }
      return list;
    };
    const trikes = g("trike", { x: 112, y: 56 }, 4);
    const paras = g("para", { x: 92, y: 72 }, 5);
    g("stego", { x: 122, y: 66 }, 3);
    g("brachio", { x: 44, y: 48 }, 3);
    g("apato", { x: 100, y: 76 }, 2);
    g("ankylo", { x: 146, y: 58 }, 2);
    g("iguano", { x: 62, y: 72 }, 4);
    g("pachy", { x: 132, y: 50 }, 3);
    g("trex", { x: 116, y: 40 }, 1);
    g("raptor", { x: 34, y: 30 }, 3);
    g("allo", { x: 22, y: 62 }, 1);
    g("carno", { x: 146, y: 38 }, 1);
    g("dilo", { x: 18, y: 74 }, 2);
    g("spino", { x: 108, y: 86 }, 1);
    g("compy", { x: 46, y: 62 }, 5);
    g("mosa", { x: 30, y: 100 }, 1);
    g("mosa", { x: 120, y: 106 }, 1);
    g("plesio", { x: 70, y: 104 }, 2);
    g("plio", { x: 150, y: 100 }, 1);
    g("ptera", { x: 90, y: 24 }, 4);
    g("dimorpho", { x: 24, y: 18 }, 3);
    // a few babies tagging along
    for (const herd of [trikes, paras]) {
      const mum = herd[0];
      if (!mum) continue;
      for (let i = 0; i < 2; i++) {
        addDino(this, mum.species, mum.x + 30 + i * 14, mum.y + 16, { growth: 0.1 + this.rng() * 0.2, parent: mum.id, herd: mum.herd, homeX: mum.homeX, homeY: mum.homeY });
      }
    }
    // eggs in the nest
    for (const s of ["trike", "para", "stego"] as SpeciesId[]) {
      const a = this.rng() * Math.PI * 2;
      this.addEgg(s, LM.nest.x * TILE + Math.cos(a) * 50, LM.nest.y * TILE + Math.sin(a) * 30, 0, 0, 40 + this.rng() * 60);
    }

    // cave people: start small, one family (two grown-ups + a kid); the tribe grows from there
    const fam = this.nextId();
    for (let i = 0; i < 3; i++) {
      addHuman(this, this.camp.x + (this.rng() - 0.5) * 160, this.camp.y + (this.rng() - 0.5) * 80, i >= 2, { family: fam });
    }
    this.camp.stock.stick = 3;
    this.camp.stock.stone = 2;
    this.colony.generateNodes(this);

    // props + secrets
    for (let i = 0; i < 3; i++) this.addProp("boulder", this.camp.x - 160 + i * 50 + this.rng() * 30, this.camp.y - 40 + this.rng() * 40);
    this.addProp("fossilDig", LM.fossil.x * TILE, LM.fossil.y * TILE);
    this.addProp("painting", LM.secretCave.x * TILE + TILE / 2, (Math.round(cliffY(LM.secretCave.x, this.seed)) + 1) * TILE + 6);
    this.addProp("goldEgg", LM.glade.x * TILE, LM.glade.y * TILE);
    this.addProp("nest", LM.nest.x * TILE, LM.nest.y * TILE, 1);

    // fish
    const fishSpots: [number, number][] = [
      [LM.lake.x, LM.lake.y],
      [LM.lake.x - 6, LM.lake.y + 2],
      [30, 98],
      [60, 104],
      [110, 106],
      [140, 104],
      [86, 92],
    ];
    for (const [x, y] of fishSpots) this.addSchool(x * TILE, y * TILE);
    this.populateEast();
    this.populateFarEast();
  }

  /**
   * The eastern lands' animals: camel herds round the oases, a few Dinosaur Scorpions at their dens
   * (rare), herds + hunters in the lake country, and fish in the east lake.
   */
  populateEast() {
    const herd = (s: SpeciesId, tx: number, ty: number, n: number) => {
      const list = spawnGroup(this, s, tx * TILE, ty * TILE, n);
      for (const d of list) {
        d.homeX = tx * TILE;
        d.homeY = ty * TILE;
      }
      return list;
    };
    herd("camel", LM.oasis.x + 3, LM.oasis.y + 4, 4);
    herd("camel", 172, 76, 3);
    for (const [tx, ty] of [[196, 64], [167, 58], [138, 44]] as const) {
      const den = denNear(this, tx * TILE, ty * TILE, 380);
      if (!den) continue;
      const d = addDino(this, "dinoScorpion", den.x, den.y, { growth: 1 });
      d.homeX = den.x;
      d.homeY = den.y;
    }
    herd("trike", 222, 86, 4);
    herd("para", 254, 92, 4);
    herd("brachio", 270, 84, 2);
    herd("stego", 212, 78, 3);
    herd("raptor", 262, 72, 3);
    herd("ptera", 236, 36, 3);
    this.addSchool(LM.eastLake.x * TILE, LM.eastLake.y * TILE);
    this.addSchool(230 * TILE, 112 * TILE);
  }

  /**
   * The far east (the second volcano's land): a few herds on its grassland, and fish off its coast. Rolled
   * with its own dice, so adding this land didn't change how anything else in the world turns out.
   */
  populateFarEast() {
    const shared = this.rng;
    this.rng = makeRng(this.seed * 613 + 29);
    try {
      this.fillFarEast();
    } finally {
      this.rng = shared;
    }
  }

  private fillFarEast() {
    const herd = (s: SpeciesId, tx: number, ty: number, n: number) => {
      const list = spawnGroup(this, s, tx * TILE, ty * TILE, n);
      for (const d of list) {
        d.homeX = tx * TILE;
        d.homeY = ty * TILE;
      }
      return list;
    };
    herd("trike", 312, 86, 3);
    herd("para", 296, 24, 4);
    herd("stego", 326, 92, 2);
    this.addSchool(316 * TILE, 113 * TILE);
  }

  addProp(kind: Prop["kind"], x: number, y: number, size = 1) {
    const p: Prop = { id: this.nextId(), kind, x, y, size, variant: Math.floor(this.rng() * 4) };
    this.props.push(p);
    return p;
  }

  addSchool(x: number, y: number) {
    if (!isWaterTile(this.terrain.tileAt(x, y))) {
      const t = this.terrain.findTile(x, y, 200, (t) => t === T.Deep || t === T.Shallow, this.rng);
      if (!t) return null;
      x = t.x;
      y = t.y;
    }
    const s: FishSchool = { id: this.nextId(), x, y, vx: 0, vy: 0, n: 6 + Math.floor(this.rng() * 5), t: this.rng() * 10 };
    this.schools.push(s);
    return s;
  }

  addItem(kind: ItemKind, x: number, y: number, o: Partial<Item> = {}): Item {
    const it: Item = { id: this.nextId(), kind, x, y, z: 0, vz: 0, t: 0, amount: 1, claimed: 0, ...o };
    this.items.push(it);
    if (this.items.length > 220) {
      const old = this.items.findIndex((i) => i.kind === "poop" || i.kind === "fruit");
      this.items.splice(old >= 0 ? old : 0, 1);
    }
    if (kind !== "poop") this.pois.push({ x, y, t: this.elapsed });
    return it;
  }

  removeItem(it: Item) {
    const i = this.items.indexOf(it);
    if (i >= 0) this.items.splice(i, 1);
  }

  addEgg(species: SpeciesId, x: number, y: number, herd: number, parent: number, hatchIn = 60 + this.rng() * 40) {
    // genes come from mum + the nearest grown-up of the same species
    const mum = parent ? this.dinoById(parent) : null;
    let mate: Dino | null = null;
    let md = 900;
    let any: Dino | null = null;
    for (const d of this.dinos) {
      if (d.species !== species || d === mum || d.growth < 1) continue;
      any = any ?? d;
      const dist = mum ? Math.hypot(d.x - mum.x, d.y - mum.y) : 0;
      if (dist < md) {
        md = dist;
        mate = d;
      }
    }
    const a = mum ?? mate ?? any;
    const genes = a ? inherit(this.rng, a.genes, mum ? mate?.genes ?? null : any?.genes ?? null) : baseGenes(this.rng);
    const gen = (a?.gen ?? 0) + 1;
    const e: Egg = { id: this.nextId(), species, x, y, t: 0, hatchAt: hatchIn, herd, parent, genes, gen };
    this.eggs.push(e);
    return e;
  }

  removeDino(d: Dino) {
    const i = this.dinos.indexOf(d);
    if (i >= 0) this.dinos.splice(i, 1);
    this.byId.delete(d.id);
    this.events.push({ type: "removed", id: d.id });
  }

  /* ---------------------------- lookups ---------------------------- */

  dinoById(id: number): Dino | null {
    const c = this.byId.get(id);
    return c && c.kind === "dino" ? c : null;
  }
  creatureById(id: number): Creature | null {
    return this.byId.get(id) ?? null;
  }
  itemById(id: number) {
    return this.itemIndex.get(this.items, id);
  }
  plantById(id: number) {
    return this.plantIndex.get(this.plants, id);
  }

  inView(x: number, y: number, margin = 0) {
    const v = this.view;
    return x > v.x0 - margin && x < v.x1 + margin && y > v.y0 - margin && y < v.y1 + margin;
  }

  canLayEgg(s: SpeciesId) {
    // the snow animals: the legends never lay, the rest up to the peaks' number (snowBeasts.ts)
    if (SNOW_SPECIES.has(s)) return snowMayLay(this, s);
    // the mountain ranges' animals, up to the ranges' number (mountainLife.ts)
    if (MOUNTAIN_SPECIES.has(s)) return mountainMayLay(this, s);
    // the plains' migrating herds, up to the herds' number (plainsHerds.ts)
    if (PLAINS_SPECIES.has(s)) return plainsMayLay(this, s);
    let n = 0;
    for (const d of this.dinos) if (d.species === s) n++;
    for (const e of this.eggs) if (e.species === s) n++;
    if (this.dinos.length + this.eggs.length >= MAX_DINOS && n >= 3) return false;
    // a species down to its last few may always lay (so it never dies out); else up to this year's number
    return n < this.wildlife.cap(s);
  }

  plantFuelNear(x: number, y: number) {
    return plantFuelNear(this, x, y);
  }
  burnPlantsAt(x: number, y: number, amt: number) {
    burnPlantsAt(this, x, y, amt);
  }

  /* ---------------------------- events ---------------------------- */

  sfx(sound: string, x: number, y: number, vol = 1, pitch = 1) {
    this.events.push({ type: "sfx", sound, x, y, vol, pitch });
  }
  toast(icon: string, text: string, x?: number, y?: number, fact?: string) {
    this.events.push({ type: "toast", icon, text, x, y, fact });
  }
  /** A big-event message: a banner even with pop-ups off (headlines.ts). */
  headline(icon: string, text: string, x?: number, y?: number, fact?: string) {
    headline(this, icon, text, x, y, fact);
  }
  shake(amount: number, time: number) {
    this.events.push({ type: "shake", amount, time });
  }
  flash(amount: number, color: string) {
    this.events.push({ type: "flash", amount, color });
  }
  discover(id: string, x?: number, y?: number) {
    if (this.discoveries.has(id) || !DISCOVERY_BY_ID[id]) return;
    this.discoveries.add(id);
    this.events.push({ type: "discover", id });
    void x;
    void y;
  }
  /** Mark a species as met (unlocks it in the toy box). */
  meet(s: SpeciesId) {
    this.seen.add(s);
    if (!this.unlocked.has(s)) {
      this.unlocked.add(s);
      this.events.push({ type: "unlock", species: s });
    }
    if (this.seen.size === SPECIES.length) this.discover("allSpecies");
  }
  say(humanId: number, text: string) {
    const h = this.byId.get(humanId);
    if (h && h.kind === "human") say(h, text);
  }
  celebrate(text: string) {
    for (const h of this.humans) {
      if (Math.hypot(h.x - this.camp.x, h.y - this.camp.y) > 700 || h.state === "hide" || h.state === "sleep") continue;
      setHumanState(h, "celebrate");
      say(h, text, 3);
    }
    this.sfx("cheer", this.camp.x, this.camp.y, 0.9);
  }

  /** Frighten everyone within r; optionally make them run. */
  alarm(x: number, y: number, r: number, fear: number, icon: string, flee = false) {
    for (const d of this.dinos) {
      const dist = Math.hypot(d.x - x, d.y - y);
      if (dist > r || d.state === "carried") continue;
      d.fear = Math.min(1, d.fear + fear * (1 - dist / r) + 0.1);
      if (fear > 0.3 && d.state !== "flee") d.emote = { icon, t: 1.6 };
      if (d.state === "sleep") setState(d, "idle");
      if (flee && sp(d.species).move === "walk" && d.state !== "knocked") {
        const a = Math.atan2(d.y - y, d.x - x);
        setState(d, "flee", d.x + Math.cos(a) * 600, d.y + Math.sin(a) * 600);
      }
      d.think = Math.min(d.think, 0.1);
    }
    for (const h of this.humans) {
      if (Math.hypot(h.x - x, h.y - y) > r) continue;
      if (h.state !== "hide") h.think = 0;
      if (fear > 0.5) say(h, "Aaah!");
    }
  }

  /** A spear-waving cave person scares a predator off. */
  scare(d: Dino, fx: number, fy: number) {
    const a = Math.atan2(d.y - fy, d.x - fx);
    setState(d, "flee", d.x + Math.cos(a) * 400, d.y + Math.sin(a) * 400);
    d.emote = { icon: "😨", t: 1.5 };
  }

  knock(x: number, y: number, r: number) {
    for (const d of this.dinos) if (Math.hypot(d.x - x, d.y - y) < r + sizeOf(d) * 0.3 && sp(d.species).move === "walk") knock(this, d, 1.6);
  }

  /* ------------------------- disasters ------------------------- */

  lightning(x: number, y: number, manual: boolean) {
    // a dragon up in the sky is the tallest thing about: the bolt goes for it (dragonPeril.ts)
    const sky = dragonForBolt(this, x, y, manual ? 140 : 320);
    if (sky) {
      this.bolts.push({ x: sky.x, y: sky.y - sky.z, t: 0, seed: Math.floor(this.rng() * 1e6) });
      this.flash(0.6, "#e8f0ff");
      this.sfx("thunder", sky.x, sky.y, 1.3);
      this.particles.burst(P.Spark, sky.x, sky.y, 18, 140, { z: sky.z + 20, vz: 60, g: 200, size: 2.4, max: 0.7, color: "#fffbe0" });
      this.alarm(sky.x, sky.y, 500, 0.6, "⚡", false);
      lightningHits(this, sky.x, sky.y);
      return;
    }
    const tree = tallestNear(this, x, y, manual ? 70 : 220);
    if (tree) {
      x = tree.x;
      y = tree.y;
    }
    this.bolts.push({ x, y, t: 0, seed: Math.floor(this.rng() * 1e6) });
    this.flash(0.55, "#e8f0ff");
    this.sfx("thunder", x, y, 1.2);
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (tree) {
      tree.shake = 1;
      tree.burnt = Math.min(1, tree.burnt + 0.5);
    }
    // in heavy rain strikes rarely start fires
    if (this.rng() > this.weather.rain * 0.7) this.fire.ignite(this, tx, ty, 0.9);
    this.particles.burst(P.Spark, x, y, 14, 120, { vz: 100, g: 200, size: 2, max: 0.6, color: "#fffbe0" });
    this.alarm(x, y, 650, 0.8, "⚡", false);
    lightningHits(this, x, y);
    // right where it lands: people + animals killed, weapons burnt up (lightningStrike.ts)
    strikeGround(this, x, y);
    for (const d of this.dinos) {
      if (Math.hypot(d.x - x, d.y - y) < 260 && sp(d.species).move === "walk" && d.state !== "carried") {
        const a = Math.atan2(d.y - y, d.x - x);
        setState(d, "flee", d.x + Math.cos(a) * 400, d.y + Math.sin(a) * 400);
      }
    }
    if (manual || this.inView(x, y)) {
      this.discover("lightning", x, y);
      if (!this.flags.has("boltFact")) {
        this.flags.add("boltFact");
        this.toast("⚡", "ZAP! Lightning can set trees on fire.", x, y, FACTS.lightning);
      }
    }
  }

  meteor(x: number, y: number, size = 1, quiet = false) {
    const dur = 2 + Math.min(1.2, size * 1.2);
    this.meteors.push({ x, y, t: 0, dur, size, quiet });
    this.sfx("whoosh", x, y, Math.min(1, 0.3 + size * 0.7), 1.3 - Math.min(0.6, size * 0.4));
    if (quiet) return;
    // everyone looks up!
    for (const d of this.dinos) if (Math.hypot(d.x - x, d.y - y) < 1800) lookUp(d);
    for (const h of this.humans) {
      if (Math.hypot(h.x - x, h.y - y) < 1800 && h.state !== "hide" && h.state !== "sleep") {
        setHumanState(h, "lookUp");
        say(h, "?!", dur);
      }
    }
  }

  private impact(m: Meteor) {
    const { x, y } = m;
    const S = m.size ?? 1;
    // a direct hit on the volcano wakes something enormous
    // (whichever volcano it hits, if it's still alive: the first one is long extinct)
    for (const v of this.volcanoes) {
      if (!m.quiet && S >= 1 && !v.extinct && Math.hypot(x - v.x, (y - v.y) * 1.3) < 430 && v.phase === "idle") v.mega(this);
    }
    this.crush(x, y, 120 * S, 0.5 * Math.min(1.6, S));
    // and any dragon under it, or flying low over it (dragonPeril.ts)
    meteorHits(this, x, y, 120 * S, S);
    this.shake(Math.min(26, 18 * S), 0.6 + S * 0.8);
    // shower rocks only flash the screen when they get big (and softly), so the view stays readable
    if (m.quiet ? S > 1 : S > 0.35) this.flash(m.quiet ? 0.22 : Math.min(0.8, 0.25 + S * 0.5), "#fff1d0");
    this.sfx("boom", x, y, Math.min(1.8, 0.5 + S * 1.1), 1.4 - Math.min(0.8, S * 0.5));
    this.particles.spawn(P.Ring, x, y, { size: 30 * S, max: 1.4, color: "rgba(255,240,200,0.9)" });
    this.particles.burst(P.Dust, x, y, Math.round(8 + 22 * S), 220 * S, { size: 18 * Math.max(0.4, S), max: 2, color: "rgba(150,120,90,0.6)" });
    this.particles.burst(P.Rock, x, y, Math.round(5 + 11 * S), 200 * S, { vz: 160, g: 260, size: 4 * Math.max(0.5, S), max: 1.6, color: "#5a4a40" });
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    const CR = Math.max(1, 3.2 * S);
    for (let dy = -Math.ceil(CR); dy <= Math.ceil(CR); dy++) {
      for (let dx = -Math.ceil(CR); dx <= Math.ceil(CR); dx++) {
        const d = Math.hypot(dx, dy);
        if (d > CR) continue;
        const t = this.terrain.tiles[(ty + dy) * MAP_W + tx + dx];
        if (t === undefined || t === T.Mountain || isWaterTile(t)) continue;
        if (d < CR * 0.56) this.terrain.setTile(tx + dx, ty + dy, T.Basalt);
        else if (VEG_TILES.has(t)) this.terrain.setTile(tx + dx, ty + dy, T.Dirt);
        if (d >= CR * 0.56) this.fire.ignite(this, tx + dx, ty + dy, 0.8);
      }
    }
    burnPlantsAt(this, x, y, Math.min(1, S));
    for (const p of this.plants) if (Math.hypot(p.x - x, p.y - y) < 140 * S) p.shake = 1;
    // the crater: everything in it is killed outright, people + animals alike (not a Lava Monster: molten rock)
    const KR = Math.max(26, METEOR_KILL_R * S);
    for (const d of this.dinos.slice()) {
      if (d.species === "lavaFolk" || d.state === "carried" || d.under) continue;
      if (Math.hypot(d.x - x, d.y - y) <= KR + sizeOf(d) * 0.2) {
        if (d.owner || this.inView(d.x, d.y)) this.toast("☄️", `${d.name} the ${sp(d.species).nick} was killed by the meteor.`, d.x, d.y);
        natureKills(this, d);
      }
    }
    for (const h of this.humans.slice()) {
      if (h.under || h.aloft) continue;
      if (Math.hypot(h.x - x, h.y - y) <= KR) dies(this, h, `${h.name} was killed by a meteor.`);
    }
    for (const b of this.rivals.brutes.slice()) {
      if (b.hp > 0 && !b.captive && !b.snatched && Math.hypot(b.x - x, b.y - y) <= KR) natureKillsBrute(this, b, "meteor");
    }
    for (const d of this.dinos) {
      const dist = Math.hypot(d.x - x, d.y - y);
      if (dist < 380 * S && sp(d.species).move === "walk") {
        knock(this, d, 2.2);
        const a = Math.atan2(d.y - y, d.x - x);
        d.x += Math.cos(a) * 40;
        d.y += Math.sin(a) * 30;
      }
    }
    for (const h of this.humans) if (!h.under && Math.hypot(h.x - x, h.y - y) < 300 * S && h.state !== "down") {
      if (Math.hypot(h.x - x, h.y - y) < 140 * S) hurtHuman(this, h, 0.4 * Math.min(1.5, S), x, y, "rock");
      if (h.hp <= 0) continue;
      h.level = 0;
      h.state = "tossed";
      h.vx = Math.sign(h.x - x || 1) * 100;
      h.vy = 0;
      h.vz = 160;
      h.z = 2;
    }
    this.alarm(x, y, 1600 * Math.min(1, S + 0.2), 1, "😱", true);
    if (m.quiet) return;
    this.discover("meteor", x, y);
    this.toast("☄️", "METEOR IMPACT!", x, y, FACTS.meteor);
  }

  private healT = 0;

  /**
   * Ground that was ashed over (eruptions, meteors) slowly turns green again.
   * Rock, lava rock, water and anything people built on stay as they are.
   */
  private healLand(dt: number) {
    this.healT -= dt;
    if (this.healT > 0) return;
    // a supervolcano wasteland stays dead until the ash thins
    if (this.extinction.wasteland) return;
    this.healT = 1;
    const tiles = this.terrain.tiles;
    const base = this.terrain.base;
    for (let k = 0; k < 40; k++) {
      const i = Math.floor(this.rng() * tiles.length);
      if (tiles[i] !== T.Dirt || !VEG_TILES.has(base[i] as T)) continue;
      if (this.fire.heat[i] > 0 || this.lava.heat[i] > 0 || this.fire.scorched.has(i)) continue;
      const x = (i % MAP_W) * TILE + TILE / 2;
      const y = Math.floor(i / MAP_W) * TILE + TILE / 2;
      if (Math.hypot(x - this.camp.x, y - this.camp.y) < 420) continue;
      if (this.rng() > 0.35) continue;
      if (keptClear(this, x, y)) continue;
      this.terrain.setTile(i % MAP_W, Math.floor(i / MAP_W), base[i] as T);
      // and something sprouts there
      if (this.rng() < 0.4) {
        sproutWildPlant(this, x + (this.rng() - 0.5) * 20, y + (this.rng() - 0.5) * 20);
      }
    }
  }

  /** Something heavy landed: walls, towers, homes + buildings nearby take damage (Scorpions only from another side's blow: factions.ts). */
  crush(x: number, y: number, r: number, power: number, by: Side = "nature") {
    for (const wl of this.tribe.walls) {
      if (wl.built < 1) continue;
      const d = Math.hypot(wl.tx * TILE + 16 - x, wl.ty * TILE + 16 - y);
      if (d < r) wl.hp -= (1 - d / r) * power * 500 * (wl.kind === "lava" ? 0.22 : wl.kind === "polygon" ? 0.35 : wl.kind === "stone" ? 0.5 : 1);
    }
    for (const t of this.tribe.towers) if (Math.hypot(t.x - x, t.y - y) < r) t.hp -= power * 260;
    for (const s of this.shelters) if (s.stage > 0 && Math.hypot(s.x - x, s.y - y) < r) s.hp -= power * (1 - HOUSING[s.tier].protect * 0.6);
    for (const b of this.colony.buildings) if (Math.hypot(b.x - x, b.y - y) < r) b.hp -= power * 220 * (b.kind === "pyramid" || b.kind === "shelterDeep" ? 0.2 : 1);
    // (a big impact is a heavy blow; a small one's just a blast the frame shrugs off)
    for (const sc of this.colony.scorpions) if (Math.hypot(sc.x - x, sc.y - y) < r) hitScorpion(this, sc, power * 200, by, power >= 0.8 ? "heavy" : "blast");
  }

  startQuake() {
    this.quake = 4.5;
    this.shake(10, 4.5);
    this.sfx("rumble", this.camX, this.camY, 1.4);
    this.alarm(this.camX, this.camY, 4000, 0.6, "😵", false);
    if (!this.flags.has("quakeFact")) {
      this.flags.add("quakeFact");
      this.toast("🫨", "Earthquake! Everything's wobbling!", undefined, undefined, FACTS.quake);
    }
  }

  /* ---------------------------- update ---------------------------- */

  update(dt: number) {
    this.elapsed += dt;
    this.frame++;
    this.buildClearT -= dt;
    if (this.buildClearT <= 0) {
      this.buildClearT = 1;
      naturalizePlants(this);
      // the Deep Woods grown thick + tall, once (deepWoods.ts)
      if (this.forest.enabled && !this.flags.has(DEEP_WOODS_FLAG)) growDeepWoods(this);
      organizeCastles(this);
      clearPlantsUnderBuilds(this);
      announceEstates(this);
    }
    if (!this.timePaused) {
      this.time += (dt * 24 * this.timeSpeed) / DAY_SECONDS;
      if (this.time >= 24) {
        this.time -= 24;
        this.day++;
      }
    }
    // (a foretold eclipse dims the noon: skyLore.ts)
    this.daylight = daylightAt(this.time) * (1 - this.discovery.skyLore.eclipse(this));

    this.weather.update(this, dt);
    this.nav.budget = 24000;
    this.nav.sync(this);

    // spatial structures
    this.byId.clear();
    for (const d of this.dinos) this.byId.set(d.id, d);
    for (const h of this.humans) this.byId.set(h.id, h);
    this.creatureHash.clear();
    for (const d of this.dinos) if (d.state !== "carried" && !d.under) this.creatureHash.insert(d);
    for (const h of this.humans) if (h.state !== "hide") this.creatureHash.insert(h);
    if (this.plantsDirty) {
      this.plantHash.rebuild(this.plants);
      this.plantsDirty = false;
    }
    this.herdCenters.clear();
    for (const d of this.dinos) {
      if (!d.herd || isBaby(d) || d.under) continue;
      const c = this.herdCenters.get(d.herd);
      if (c) {
        c.x += d.x;
        c.y += d.y;
        c.n++;
      } else this.herdCenters.set(d.herd, { x: d.x, y: d.y, n: 1 });
    }
    this.herdCenters.forEach((c) => {
      c.x /= c.n;
      c.y /= c.n;
    });

    nearbyDefenseTick(this);
    // creatures: brains are throttled, bodies move every frame
    for (let i = this.dinos.length - 1; i >= 0; i--) {
      const d = this.dinos[i];
      // pack dinosaurs down the mine are moved by packs.ts, not the surface brain
      if (!d || d.under) continue;
      if (d.combatMemory && d.health > 0 && d.state !== "faint" && combatStep(this, d, dt, false)) {
        if (d.species === "lavaFolk" && lavaCombatClimate(this, d, dt)) continue;
        moveDino(this, d, dt);
        continue;
      }
      d.think -= dt;
      if (d.think <= 0) thinkDino(this, d);
      moveDino(this, d, dt);
      if (this.dinos[i] === d) actDino(this, d, dt);
      if (this.dinos[i] === d) actWorkDino(this, d, dt);
    }
    for (const h of this.humans) {
      if (h.under) continue;
      const tile = Math.floor(h.x / TILE) + Math.floor(h.y / TILE) * MAP_W;
      updateHuman(this, h, dt);
      // feet wear footpaths where people walk a lot
      if (h.level === 0 && !h.riding && Math.floor(h.x / TILE) + Math.floor(h.y / TILE) * MAP_W !== tile) this.trails.step(this, h.x, h.y);
    }
    this.trails.fade(dt);
    this.camp.update(this, dt);
    this.tribe.update(this, dt);
    lookoutTick(this, dt);
    this.shifts.update(this, dt);
    this.colony.update(this, dt);
    this.dragons.update(this, dt);
    moveTick(this, dt);
    this.regrowT -= dt;
    if (this.regrowT <= 0) {
      this.regrowT = 2;
      regrowTick(this);
    }
    this.diplomacy.update(this, dt);
    this.rivals.update(this, dt);
    this.forest.update(this, dt);
    this.seaFolk.update(this, dt);
    this.sandFolk.update(this, dt);
    this.snowFolk.update(this, dt);
    this.groups.update(this, dt);
    this.monks.update(this, dt);
    this.atlas.update(this, dt);
    this.priority.update(this, dt);
    this.population.update(this, dt);
    this.wildlife.update(this, dt);
    this.snowLife.update(this, dt);
    this.lavaLife.update(this, dt);
    clanTick(this, dt);
    this.mountainLife.update(this, dt);
    this.plains.update(this, dt);
    beastsTick(this, dt);
    lavaTick(this, dt);
    lavaBallsTick(this, dt);
    riverLifeTick(this, dt);
    beaverTick(this, dt);
    grazeTick(this, dt);
    zooTick(this);
    if (this.clearJobs.length && Math.floor(this.elapsed) !== Math.floor(this.elapsed - dt)) clearJobsTick(this);
    // strays on our ground get seen off (territory.ts)
    if (Math.floor(this.elapsed) !== Math.floor(this.elapsed - dt)) territoryTick(this);
    this.civ.update(this, dt);
    this.extinction.update(this, dt);
    this.tasks.update(this, dt);
    this.snow.update(this, dt);
    // hot springs steaming (hotSprings.ts)
    hotSpringsTick(this, dt);
    this.healLand(dt);
    this.mine.update(this, dt);
    updateCrew(this, dt);
    hospitalTick(this);
    updatePacks(this, dt);
    updateDeepBuilds(this, dt);
    updateDeepLife(this, dt);
    if (this.camp.crafting) {
      const by = this.byId.get(this.camp.crafting.by);
      if (!by || by.kind !== "human" || by.state !== "craft") {
        // crafter wandered off: refund + try again later
        this.camp.cancelCraft();
      } else this.camp.updateCraft(this, dt);
    }

    this.updateItems(dt);
    this.updateEggs(dt);
    updatePlants(this, dt);
    this.fire.update(this, dt);
    this.hazards.update(this, dt);
    this.lava.update(this, dt);
    this.volcano.update(this, dt);
    this.volcano2.update(this, dt);
    extinctVolcanoTick(this, dt);
    this.twinTick();
    this.updateFish(dt);
    this.updateDisasters(dt);
    this.randomEvents.update(this, dt);
    if (this.evoAuto) {
      this.evoT += dt;
      if (this.evoT > 150) {
        this.evoT = 0;
        evolveWorld(this);
      }
    }
    this.sky.update(this, dt);
    this.almanac.update(this, dt);
    this.purpose.update(this, dt);
    this.discovery.update(this, dt);
    this.particles.update(dt);

    if (this.pois.length > 20) this.pois.splice(0, this.pois.length - 20);
  }

  private updateItems(dt: number) {
    const gone: Item[] = [];
    for (const it of this.items) {
      it.t += dt;
      if (it.z > 0 || it.vz) {
        it.vz -= 300 * dt;
        it.z += it.vz * dt;
        if (it.z <= 0) {
          it.z = 0;
          it.vz = 0;
          if (it.kind === "fruit") this.sfx("plop", it.x, it.y, 0.3);
        }
      }
      if (it.claimed) {
        const c = this.byId.get(it.claimed);
        if (!c || (c.kind === "dino" && c.state !== "eat" && c.state !== "seekFood" && c.state !== "steal")) it.claimed = 0;
      }
      if (it.kind === "carcass") {
        updateCarcass(this, it, dt);
        continue;
      }
      const life = it.kind === "fossil" ? 900 : it.kind === "poop" ? 45 : it.kind === "meat" ? 160 : 130;
      if (it.t > life) {
        gone.push(it);
        // Compost feeds nearby plants; only viable dispersed seeds enter the soil seed bank.
        if (it.kind === "poop") {
          const t = this.terrain.tileAt(it.x, it.y);
          if ((VEG_TILES.has(t) || t === T.Dirt || t === T.Sand) && !keptClear(this, it.x, it.y)) {
            compostDeposit(this, it);
            if (it.seed && !this.flags.has("poopFact") && this.inView(it.x, it.y)) {
              this.flags.add("poopFact");
              this.toast("🌱", "Compost returned nutrients and a travelling seed to the soil!", it.x, it.y, FACTS.poop);
            }
          }
        }
      }
      if (this.lava.heatAt(Math.floor(it.x / TILE), Math.floor(it.y / TILE)) > 0.3 && it.kind !== "fossil") gone.push(it);
    }
    if (gone.length) this.items = this.items.filter((i) => !gone.includes(i));
  }

  private updateEggs(dt: number) {
    const hatched: Egg[] = [];
    for (const e of this.eggs) {
      e.t += dt;
      if (e.t >= e.hatchAt) hatched.push(e);
    }
    for (const e of hatched) this.hatch(e);
  }

  hatch(e: Egg) {
    const i = this.eggs.indexOf(e);
    if (i >= 0) this.eggs.splice(i, 1);
    const def = sp(e.species);
    const spot = def.move === "swim" ? findSpawnSpot(this, def, e.x, e.y, 400) : { x: e.x, y: e.y };
    if (!spot) return null;
    const parent = e.parent ? this.dinoById(e.parent) : null;
    const baby = addDino(this, e.species, spot.x, spot.y, { growth: 0, herd: e.herd || parent?.herd || 0, parent: e.parent, hunger: 0.3, homeX: e.x, homeY: e.y, ...(e.genes ? { genes: e.genes, gen: e.gen ?? 1 } : {}) });
    announceBirth(this, baby);
    baby.emote = { icon: "🐣", t: 2.5 };
    this.particles.burst(P.Crumb, e.x, e.y, 10, 50, { vz: 60, g: 200, size: 3, max: 0.8, color: "#f3ead2" });
    this.sfx("crack", e.x, e.y, 0.8);
    this.sfx(def.sound.kind, e.x, e.y, 0.5, def.sound.pitch * 1.8);
    if (this.inView(e.x, e.y, 200)) {
      this.discover("hatch", e.x, e.y);
      if (!this.flags.has("eggFact")) {
        this.flags.add("eggFact");
        this.toast("🐣", `A baby ${def.nick} hatched!`, e.x, e.y, FACTS.egg);
      }
    }
    return baby;
  }

  private updateFish(dt: number) {
    for (const s of this.schools) {
      s.t += dt;
      const a = Math.sin(s.t * 0.3 + s.id) * Math.PI;
      // a beaver pond's fish: slow, they keep to the pond, and come back on their own clock (beavers.ts)
      const pond = s.pond !== undefined;
      const pace = pond ? 0.5 : 1;
      s.vx += (Math.cos(a) * 18 * pace - s.vx) * dt * 0.5;
      s.vy += (Math.sin(a * 1.3) * 10 * pace - s.vy) * dt * 0.5;
      if (pond) {
        s.regrow = (s.regrow ?? 0) + dt;
        if (s.regrow > 30) {
          s.regrow = 0;
          if (s.n < 8) s.n++;
        }
      }
      const nx = s.x + s.vx * dt;
      const ny = s.y + s.vy * dt;
      if (isWaterTile(this.terrain.tileAt(nx, ny)) && this.terrain.tileAt(nx, ny) !== T.River) {
        s.x = nx;
        s.y = ny;
      } else {
        s.vx *= -1;
        s.vy *= -1;
        s.t += 3;
      }
      if (!pond && s.n < 10 && this.rng() < dt * 0.02) s.n++;
    }
  }

  private updateDisasters(dt: number) {
    for (const b of this.bolts) b.t += dt;
    this.bolts = this.bolts.filter((b) => b.t < 0.6);
    const hits: Meteor[] = [];
    for (const m of this.meteors) {
      m.t += dt;
      if (m.t >= m.dur) hits.push(m);
    }
    if (hits.length) {
      this.meteors = this.meteors.filter((m) => !hits.includes(m));
      for (const m of hits) this.impact(m);
    }
    if (this.quake > 0) {
      this.quake -= dt;
      for (const d of this.dinos) {
        if (sp(d.species).move !== "walk" || d.state === "knocked" || d.state === "carried") continue;
        if (this.rng() < dt * (isBaby(d) ? 0.5 : 0.15)) knock(this, d, 1.2);
      }
      if (this.rng() < dt * 6) {
        const x = this.camX + (this.rng() - 0.5) * 1600;
        const y = this.camY + (this.rng() - 0.5) * 1000;
        this.particles.spawn(P.Dust, x, y, { vz: 15, size: 16, max: 1.4, color: "rgba(160,140,110,0.45)" });
        const t = this.terrain.tileAt(x, y);
        if ((t === T.Cliff || t === T.Rock || t === T.Mountain) && this.rng() < 0.2) {
          const b = this.addProp("boulder", x, y + TILE, 0.6 + this.rng() * 0.5);
          this.particles.burst(P.Rock, b.x, b.y, 6, 60, { vz: 80, g: 200, size: 3, max: 1, color: "#7a7166" });
        }
      }
    }
  }

  /* ------------------------- player actions ------------------------- */

  placeEgg(species: SpeciesId, x: number, y: number) {
    return this.addEgg(species, x, y, 0, 0, 14 + this.rng() * 6);
  }

  /** Put an animal down (byHand: the player's Dinos tool, which may go well past the wild cap). */
  spawnDino(species: SpeciesId, x: number, y: number, byHand = false) {
    if (this.dinos.length >= MAX_DINOS + (byHand ? 250 : 20)) return null;
    const def = sp(species);
    const spot = findSpawnSpot(this, def, x, y, def.move === "swim" ? 400 : 60);
    if (!spot) return null;
    const near = this.dinos.find((d) => d.species === species && d.herd && Math.hypot(d.x - x, d.y - y) < 500);
    const d = addDino(this, species, spot.x, spot.y, { herd: near?.herd ?? (def.herd > 0.3 ? this.nextId() : 0), homeX: spot.x, homeY: spot.y });
    d.z = def.move === "fly" ? 40 : 30;
    d.emote = { icon: "✨", t: 1.5 };
    this.particles.burst(P.Poof, spot.x, spot.y, 10, 60, { size: 12, max: 0.8, color: "rgba(255,255,255,0.9)" });
    this.sfx("pop", spot.x, spot.y, 0.8);
    this.sfx(def.sound.kind, spot.x, spot.y, 0.7, def.sound.pitch);
    this.pois.push({ x: spot.x, y: spot.y, t: this.elapsed });
    if (def.move === "walk") d.z = 0;
    return d;
  }

  /** When one volcano erupts, the other follows it up a little later (and the reverse). */
  private twinTick() {
    const a = this.volcano.phase;
    if (this.twinPrev === "idle" && a !== "idle" && this.volcano2.phase === "idle") this.twinAt = this.elapsed + 12;
    this.twinPrev = a;
    if (this.twinAt && this.elapsed >= this.twinAt) {
      this.twinAt = 0;
      if (this.volcano2.trigger(this, this.volcano.rumbleOnly) && !this.volcano.rumbleOnly) this.toast("🌋", "The far-east volcano is erupting too!", this.volcano2.x, this.volcano2.y);
    }
  }

  /** Both volcanoes (the first one, and the far east's). */
  get volcanoes() {
    return [this.volcano, this.volcano2];
  }

  /** The volcano that's still alive (the first one is extinct): eruptions, the supervolcano, dragons' drops. */
  get fireMountain() {
    return this.volcano.extinct ? this.volcano2 : this.volcano;
  }

  /** An older, smaller world loaded into the bigger map: plants, deposits + animals for the new lands. */
  settleNewLands(oldW = OLD_MAP_W) {
    if (oldW >= FAR_EAST_W) {
      // from the 336-wide world: only the lava lands out to the east coast are new (plants + deposits;
      // the lava's creatures come out of the volcanoes themselves)
      generatePlants(this, (tx) => tx >= oldW);
      this.colony.generateFarEastNodes(this, oldW);
      return;
    }
    if (oldW < PREV_MAP_W) {
      // from the original valley: everything east of it (and the strip along the south) is new
      generatePlants(this, (tx, ty) => tx >= oldW || ty >= OLD_MAP_H);
      this.colony.generateEastNodes(this);
      this.populateEast();
    } else {
      // from the 288-wide world: only the far east (the second volcano's land) is new
      generatePlants(this, (tx) => tx >= oldW);
    }
    this.colony.generateFarEastNodes(this);
    this.populateFarEast();
  }

  /** Tallest point a plant reaches (for picking + lightning). */
  plantHeight(p: Plant) {
    return PLANT_H[p.kind] * p.size;
  }

  /* --------------------------- save / load --------------------------- */

  serialize() {
    const r = (n: number) => Math.round(n * 100) / 100;
    return {
      v: SAVE_VERSION,
      /** the map width tile indexes below were written with (older saves: the original 160) */
      mapW: MAP_W,
      /** wall-clock time of this save (newest save wins on load) */
      savedAt: Date.now(),
      elapsed: r(this.elapsed),
      seed: this.seed,
      time: r(this.time),
      day: this.day,
      timeSpeed: this.timeSpeed,
      timePaused: this.timePaused,
      weather: this.weather.kind,
      weatherAuto: this.weather.auto,
      idCounter: this.idCounter,
      dinos: this.dinos.map((d) => ({
        id: d.id,
        species: d.species,
        name: d.name,
        x: r(d.x),
        y: r(d.y),
        z: r(d.z),
        growth: r(d.growth),
        age: r(d.age),
        hunger: r(d.hunger),
        thirst: r(d.thirst),
        energy: r(d.energy),
        health: r(d.health),
        herd: d.herd,
        parent: d.parent,
        homeX: r(d.homeX),
        homeY: r(d.homeY),
        layT: r(d.layT),
        migrant: d.migrant,
        tier: d.tier,
        genes: { ...d.genes, size: r(d.genes.size), speed: r(d.genes.speed), tough: r(d.genes.tough), hue: r(d.genes.hue) },
        gen: d.gen,
        tame: r(d.tame),
        owner: d.owner,
        clan: d.clan,
        seaTribe: d.seaTribe,
        sandTribe: d.sandTribe,
        snowTribe: d.snowTribe,
        yetiPack: d.yetiPack,
        yetiWarden: d.yetiWarden,
        yetiScarf: d.yetiScarf,
        caged: d.caged,
        warTraining: r(d.warTraining ?? 0),
        warArmor: d.warArmor ?? 0,
        ...(d.ironhide ? { ironhide: true } : {}),
        rider: d.rider,
        passengers: [...(d.passengers ?? [])],
        under: d.under || undefined,
        work: d.work ? { ...d.work, skills: { ...d.work.skills }, targetX: r(d.work.targetX), targetY: r(d.work.targetY) } : undefined,
        seedMeal: d.seedMeal, nextSeedMeal: d.nextSeedMeal,
      })),
      humans: this.humans.map((h) => ({
        id: h.id,
        name: h.name,
        child: h.child,
        x: r(h.x),
        y: r(h.y),
        hair: h.hair,
        skin: h.skin,
        fur: h.fur,
        role: h.role,
        shift: h.shift,
        shiftManual: h.shiftManual,
        riding: h.riding,
        age: Math.round(h.age),
        hp: r(Math.max(0.05, h.hp)),
        selfHealing: h.selfHealing || undefined,
        warmth: r(h.warmth),
        gear: h.gear,
        home: h.home,
        family: h.family,
        seedMeal: h.seedMeal, nextSeedMeal: h.nextSeedMeal,
        stranger: h.stranger,
        ...(h.yetiThrall ? { yetiThrall: true } : {}),
        ...(h.under ? { under: true } : {}),
        ...(h.captive ? { captive: h.captive } : {}),
        ...(h.partner ? { partner: h.partner } : {}),
        ...(h.dragon ? { dragon: h.dragon } : {}),
        ...(h.sonic ? { sonic: true } : {}),
        ...(h.catapult ? { catapult: h.catapult } : {}),
        ...(h.captive && h.captiveT ? { captiveT: Math.round(h.captiveT), clanGarb: h.clanGarb } : {}),
        ...(h.hung ? { hung: { ...h.hung, x: r(h.hung.x), y: r(h.hung.y), t: r(h.hung.t) } } : {}),
      })),
      tribe: this.tribe.serialize(),
      shifts: this.shifts.serialize(),
      rivals: this.rivals.serialize(),
      diplomacy: this.diplomacy.serialize(),
      forest: this.forest.serialize(this),
      seaFolk: this.seaFolk.serialize(this),
      sandFolk: this.sandFolk.serialize(this),
      snowFolk: this.snowFolk.serialize(this),
      lavaOrcs: saveOrcs(this),
      combatMissions: saveCombat(this),
      snowLife: this.snowLife.serialize(),
      lavaLife: this.lavaLife.serialize(),
      yetiClan: saveClan(this),
      mountainLife: this.mountainLife.serialize(),
      plains: this.plains.serialize(),
      groups: this.groups.serialize(),
      monks: this.monks.serialize(),
      hazards: this.hazards.serialize(),
      atlas: this.atlas.serialize(),
      priority: this.priority.serialize(),
      dragons: this.dragons.serialize(),
      items: this.items.map((i) => ({ kind: i.kind, x: r(i.x), y: r(i.y), amount: r(i.amount), t: r(i.t), species: i.species, carcass: i.carcass, seed: i.seed })),
      cleared: this.cleared.map((c) => [c.i, Math.round(c.at)] as const),
      keepClear: this.keepClear.map((r) => [Math.round(r.x0), Math.round(r.y0), Math.round(r.x1), Math.round(r.y1)] as const),
      clearJobs: serializeClearJobs(this),
      repairs: Array.from(this.repairs),
      eggs: this.eggs.map((e) => ({ species: e.species, x: r(e.x), y: r(e.y), t: r(e.t), hatchAt: r(e.hatchAt), herd: e.herd, parent: e.parent, genes: e.genes, gen: e.gen })),
      evo: this.evo,
      terrainGen: this.terrain.gen,
      sky: this.sky.serialize(),
      worn: this.trails.serializeWorn(),
      almanac: this.almanac.serialize(),
      evoLeaps: this.evoLeaps,
      evoAuto: this.evoAuto,
      plants: this.plants.map((p) => [p.kind, r(p.x), r(p.y), r(p.size), r(p.food), r(p.burnt), p.fruit, p.stump ? 1 : 0, p.planted ? 1 : 0, p.variant, p.vigor, p.decay] as const),
      seedBeds: this.seedBeds.map((bed) => ({ ...bed, seed: { ...bed.seed } })),
      seedGrowthAt: this.seedGrowthAt,
      props: this.props.map((p) => ({ kind: p.kind, x: r(p.x), y: r(p.y), size: r(p.size), found: p.found })),
      shelters: this.shelters.map((s) => ({ id: s.id, x: r(s.x), y: r(s.y), stage: s.stage, have: s.have, plan: s.plan, tier: s.tier, hp: r(s.hp), up: s.up, upHave: s.upHave })),
      colony: this.colony.serialize(),
      castleCompounds: this.castleCompounds.map((c) => ({ ...c, wings: c.wings.map((g) => ({ ...g, ids: [...g.ids] })), pads: c.pads.map((p) => ({ ...p })) })),
      population: this.population.serialize(),
      wildlife: this.wildlife.serialize(),
      civ: this.civ.serialize(),
      extinction: this.extinction.serialize(),
      mine: this.mine.serialize(),
      mineLoads: { ...this.mineLoads },
      campfires: this.campfires.map((f) => ({ x: r(f.x), y: r(f.y), lit: f.lit, fuel: r(f.fuel) })),
      trails: this.trails.serialize(),
      trailDetail: this.trails.serializeDetail(),
      lightLinks: this.trails.lightLinks,
      // Inventing restarts after load; return its reserved supplies to the saved stock.
      camp: { stock: this.camp.savedStock(), learned: Array.from(this.camp.learned), goal: this.camp.goal, manualGoal: this.camp.manualGoal },
      edits: this.terrain.edits(),
      ...(this.terrain.raised ? { ranges: { keep: rleEncode(this.terrain.rangeKeep) } } : {}),
      discoveries: Array.from(this.discoveries),
      unlocked: Array.from(this.unlocked),
      seen: Array.from(this.seen),
      flags: Array.from(this.flags).filter((flag) => flag !== "rallyDinos"),
      // missions, orders + kit that carry on through a reload (persist.ts)
      extras: saveExtras(this),
      // morale, festivals, the Ages, the chief's requests, heroes (purpose.ts)
      purpose: this.purpose.serialize(),
      // legends, the Trophy Hall (discovery.ts)
      discovery: this.discovery.serialize(),
    };
  }

  static deserialize(data: SaveData): World {
    // worlds saved before map generations were recorded are generation 1
    const w = new World(data.seed, false, (data as { terrainGen?: number }).terrainGen ?? 1);
    w.savedAt = data.savedAt ?? 0;
    w.elapsed = data.elapsed ?? 0;
    w.time = data.time;
    w.day = data.day;
    w.timeSpeed = data.timeSpeed ?? 1;
    w.timePaused = !!data.timePaused;
    w.weather.kind = data.weather;
    w.weather.auto = data.weatherAuto ?? true;
    // saves from before the world grew wrote tile indexes for the old 160-wide map
    const oldW = (data as { mapW?: number }).mapW ?? OLD_MAP_W;
    const grew = oldW !== MAP_W;
    const re = (i: number) => (grew ? (i % oldW) + Math.floor(i / oldW) * MAP_W : i);
    w.terrain.applyEdits((data.edits ?? []).map(([i, t]) => [re(i), t] as [number, number]));
    // an older world the mountain ranges were raised into: their heights (the tiles came back in the edits)
    const ranges = (data as { ranges?: { keep: number[] } }).ranges;
    if (ranges && w.terrain.gen < 5) {
      w.terrain.raised = true;
      // (written at the save's width: each row moved across to the map's width now)
      const keep = rleDecode(ranges.keep, oldW * MAP_H);
      w.terrain.rangeKeep = grew ? regrid(keep, oldW) : keep;
      w.terrain.applyRanges(w.terrain.rangeKeep, false);
    }
    w.fire.initFuel(w);
    w.snow.init(w);
    w.idCounter = Math.max(data.idCounter ?? 1, 1);
    for (const s of data.dinos) {
      if (!SPECIES.some((x) => x.id === s.species)) continue;
      const d = addDino(w, s.species, s.x, s.y, { ...s });
      d.id = s.id;
    }
    for (const h of data.humans) {
      const hu = addHuman(w, h.x, h.y, h.child, {
        name: h.name,
        hair: h.hair,
        skin: h.skin,
        fur: h.fur,
        role: h.role ?? "auto",
        shift: h.shift,
        shiftManual: h.shiftManual,
        riding: h.riding ?? 0,
        age: h.age ?? (h.child ? 0 : 400),
        hp: h.hp ?? 1,
        selfHealing: h.selfHealing,
        warmth: h.warmth ?? 1,
        gear: (h.gear as Gear | undefined) ?? { weapon: null, shield: 0 },
        home: h.home ?? 0,
        family: h.family ?? 0,
        stranger: !!h.stranger,
        ...((h as { yetiThrall?: boolean }).yetiThrall ? { yetiThrall: true } : {}),
        ...((h as { captive?: number }).captive ? { captive: (h as { captive?: number }).captive, state: "captive" as const } : {}),
        ...((h as { hung?: Human["hung"] }).hung ? { hung: { ...(h as { hung: NonNullable<Human["hung"]> }).hung } } : {}),
        ...((h as { partner?: number }).partner ? { partner: (h as { partner?: number }).partner } : {}),
        ...((h as { dragon?: number }).dragon ? { dragon: (h as { dragon?: number }).dragon } : {}),
        ...((h as { sonic?: boolean }).sonic ? { sonic: true } : {}),
        ...((h as { catapult?: number }).catapult ? { catapult: (h as { catapult?: number }).catapult } : {}),
        ...((h as { captiveT?: number }).captiveT ? { captiveT: (h as { captiveT?: number }).captiveT, clanGarb: (h as { clanGarb?: number }).clanGarb } : {}),
      });
      hu.id = h.id;
      hu.seedMeal = h.seedMeal; hu.nextSeedMeal = h.nextSeedMeal;
    }
    for (const i of data.items) {
      const carcass = (i as { carcass?: Carcass }).carcass;
      if (i.kind === "carcass" && !carcass) continue;
      w.addItem(i.kind, i.x, i.y, { amount: i.amount, t: i.t, species: i.species, seed: i.seed, ...(carcass ? { carcass: { ...carcass, max: { ...carcass.max } } } : {}) });
    }
    for (const e of data.eggs) w.eggs.push({ id: w.nextId(), ...e });
    w.cleared = ((data as { cleared?: (readonly [number, number])[] }).cleared ?? []).map(([i, at]) => ({ i: re(i), at }));
    w.keepClear = ((data as { keepClear?: (readonly [number, number, number, number])[] }).keepClear ?? []).map(([x0, y0, x1, y1]) => ({ x0, y0, x1, y1 }));
    // Clear area jobs under way carry on (and no dino is left limited to a box nobody's clearing)
    loadClearJobs(w, (data as { clearJobs?: ReturnType<typeof serializeClearJobs> }).clearJobs);
    w.repairs = new Set((data as { repairs?: string[] }).repairs ?? []);
    for (const [kind, x, y, size, food, burnt, fruit, stump, planted, variant, vigor, decay] of data.plants) {
      const p = makePlant(w, kind, x, y, size);
      p.food = food;
      p.burnt = burnt;
      p.fruit = fruit;
      p.stump = !!stump;
      p.planted = !!planted;
      if (variant !== undefined) p.variant = variant;
      p.vigor = vigor ?? undefined; p.decay = decay ?? undefined;
      w.plants.push(p);
    }
    w.plantsDirty = true;
    w.seedBeds = (data.seedBeds ?? []).slice(0, 48).map((bed) => ({ ...bed, seed: { ...bed.seed } }));
    w.seedGrowthAt = data.seedGrowthAt ?? 0;
    for (const p of data.props) {
      const pr = w.addProp(p.kind, p.x, p.y, p.size);
      pr.found = p.found;
    }
    for (const s of data.shelters) {
      // v1 huts were all the 4-stage wooden hut
      const plan: ShelterPlan = (s.plan as ShelterPlan | undefined) ?? "hut";
      w.shelters.push({ id: s.id ?? w.nextId(), x: s.x, y: s.y, stage: s.stage, have: s.have, plan, tier: s.tier ?? (plan === "tent" ? 0 : 2), hp: s.hp ?? 1, up: !!s.up, upHave: s.upHave ?? {} });
    }
    w.colony.load(w, data.colony);
    w.castleCompounds = (data.castleCompounds ?? []).filter((c) => c.wings.some((g) => g.ids.some((id) => w.shelters.some((s) => s.id === id))));
    w.population.load(data.population);
    w.wildlife.load((data as { wildlife?: Parameters<Wildlife["load"]>[0] }).wildlife);
    w.civ.load(data.civ);
    w.shifts.load((data as SaveData & { shifts?: { mode?: "all" | "split"; auto?: boolean } }).shifts);
    w.extinction.load(data.extinction);
    w.mine.load(data.mine);
    w.mineLoads = { ...(data.mineLoads ?? {}) };
    // people down the mine stay down (anyone the mine lost track of comes back up)
    const crew = new Set(w.mine.crew.map((m) => m.id));
    for (const h of w.humans) {
      h.under = crew.has(h.id) && !!(data.humans.find((x) => x.id === h.id) as { under?: boolean } | undefined)?.under;
      if (h.under) h.state = "hide";
    }
    w.mine.crew = w.mine.crew.filter((m) => w.humans.some((h) => h.id === m.id && h.under));
    // pack dinosaurs too: only the ones the mine knows about stay down
    const packs = new Set(w.mine.packs.map((p) => p.id));
    for (const d of w.dinos) if (d.under && !packs.has(d.id)) d.under = false;
    w.mine.packs = w.mine.packs.filter((p) => w.dinos.some((d) => d.id === p.id && d.under));
    for (const f of data.campfires) w.campfires.push({ id: w.nextId(), ...f, cook: 0 });
    w.camp.stock = { ...w.camp.stock, ...data.camp.stock };
    w.tribe.load(w, data.tribe);
    w.rivals.load(w, (data as { rivals?: ReturnType<Rivals["serialize"]> }).rivals);
    w.forest.load(w, (data as { forest?: ReturnType<Forest["serialize"]> }).forest);
    w.seaFolk.load(w, (data as { seaFolk?: ReturnType<SeaFolk["serialize"]> }).seaFolk);
    w.dragons.load(w, (data as { dragons?: ReturnType<Dragons["serialize"]> }).dragons);
    // (after the dragons: the Sand People's dragons + the monks' rite live in w.dragons.list)
    const more = data as Partial<Pick<SaveData, "groups" | "sandFolk" | "snowFolk" | "snowLife" | "monks" | "hazards" | "atlas" | "priority">>;
    w.groups.load(more.groups);
    w.sandFolk.load(w, more.sandFolk);
    w.snowFolk.load(w, more.snowFolk);
    loadOrcs(w, data.lavaOrcs);
    w.diplomacy.load((data as { diplomacy?: ReturnType<Diplomacy["serialize"]> }).diplomacy, w);
    w.snowLife.load(more.snowLife);
    w.lavaLife.load((more as { lavaLife?: { seeded?: boolean } }).lavaLife);
    loadClan(w, (data as { yetiClan?: Parameters<typeof loadClan>[1] }).yetiClan);
    w.mountainLife.load((data as { mountainLife?: { seeded?: boolean } }).mountainLife);
    w.plains.load((data as { plains?: Parameters<PlainsHerds["load"]>[0] }).plains);
    w.monks.load(w, more.monks);
    w.hazards.load(more.hazards);
    w.atlas.load(more.atlas);
    w.priority.load(more.priority);
    // Older saves kept priority keys but did not save Scorpion ids. Recover an
    // all-Scorpions choice when every queued Scorpion had the same priority.
    if (data.colony?.scorpions?.length && data.colony.scorpions.every((s) => !("id" in s))) {
      const oldScorpionPriorities = (more.priority ?? []).filter(([key]) => key.startsWith("scorpion:"));
      const liveScorpions = w.buildSites().filter((site) => site.kind === "scorpion");
      if (liveScorpions.length > 0 && oldScorpionPriorities.length === liveScorpions.length && oldScorpionPriorities.every(([, p]) => p === oldScorpionPriorities[0][1])) {
        for (const [key] of oldScorpionPriorities) w.priority.set(key, 1);
        for (const site of liveScorpions) w.priority.set(`scorpion:${site.id}`, oldScorpionPriorities[0][1] as 0 | 2 | 3);
      }
    }
    w.evo = data.evo ?? {};
    w.sky.load(data.sky);
    w.trails.loadWorn((data.worn ?? []).map(([i, n]) => [re(i), n] as [number, number]));
    w.almanac.load(data.almanac, w);
    w.evoLeaps = data.evoLeaps ?? 0;
    w.evoAuto = !!data.evoAuto;
    // a world saved before the land grew east: fill the new lands (plants, deposits, wildlife)
    if (grew) w.settleNewLands(oldW);
    w.camp.learned = new Set(data.camp.learned);
    w.camp.goal = data.camp.goal;
    w.camp.pickGoal();
    w.camp.manualGoal = data.camp.manualGoal ?? false;
    w.discoveries = new Set(data.discoveries);
    w.unlocked = new Set(Array.from(w.unlocked).concat(data.unlocked));
    w.seen = new Set(data.seen);
    w.flags = new Set(data.flags);
    // (the fire road's works keep their tiles in their flags: moved across to the map's width now)
    if (grew) remapRoadFlags(w, re);
    if (w.flags.has(EASTERN_REALMS_FLAG)) {
      w.terrain.applyEasternRealms(undefined, false);
      w.snow.init(w);
    }
    // fresh fish each session
    const fishSpots: [number, number][] = [
      [LM.lake.x, LM.lake.y],
      [30, 98],
      [60, 104],
      [110, 106],
      [140, 104],
    ];
    for (const [x, y] of fishSpots) w.addSchool(x * TILE, y * TILE);
    w.pois = [];
    w.events = [];
    // make sure ids never collide after load
    let maxId = w.idCounter;
    for (const c of [...w.dinos, ...w.humans, ...w.shelters]) maxId = Math.max(maxId, c.id);
    w.idCounter = maxId + 1;
    // homes saved by id: drop any that no longer exist
    for (const h of w.humans) if (h.home && !w.shelters.some((s) => s.id === h.home)) h.home = 0;
    w.nav.sync(w);
    // TaskBoard orders are transient, so reconnect an active trainer and rider
    // to the saved animal assignment after their entities are restored.
    for (const d of w.dinos) {
      const training = d.work;
      if (training) training.helper = 0;
      if (training?.focus && (training.skills[training.focus] ?? 0) < 1) {
        const trainer = w.humans.find((h) => h.id === training.trainer && !h.under && !h.child);
        if (trainer) issue(w, [trainer], { kind: "trainWork", icon: "🦕", label: `Train ${d.name} for ${training.focus}`, x: d.x, y: d.y, target: d.id });
        else { training.focus = null; training.trainer = 0; }
      }
      if (d.rider) {
        const rider = w.humans.find((h) => h.id === d.rider && h.riding === d.id);
        if (rider) {
          d.state = "ridden";
          rider.x = d.x; rider.y = d.y;
          if (training?.job === "travel") { rider.state = "walk"; rider.tx = training.targetX; rider.ty = training.targetY; }
        } else d.rider = 0;
      }
      d.passengers = (d.passengers ?? []).filter((id) => {
        const h = w.humans.find((person) => person.id === id && person.riding === d.id);
        if (!h) return false;
        h.x = d.x + (d.passengers?.indexOf(id) ?? 0) * 12 - 6;
        h.y = d.y;
        return true;
      });
      if (!d.rider && d.passengers.length) {
        d.rider = d.passengers.shift()!;
        const rider = w.humans.find((h) => h.id === d.rider)!;
        rider.x = d.x;
        rider.y = d.y;
        d.state = "ridden";
        if (training?.job === "travel") {
          rider.state = "walk";
          rider.tx = training.targetX;
          rider.ty = training.targetY;
        }
      }
    }
    // New saves keep the exact strings the player drew. Older saves infer
    // their deliberate torch routes from placement order.
    if (data.lightLinks) w.trails.loadLinks(w, data.lightLinks);
    else {
      const placedTorches: typeof w.colony.buildings = [];
      for (const torch of w.colony.buildings) {
        if (torch.kind !== "boneTorch" || torch.hp <= 0) continue;
        let nearest: typeof torch | null = null;
        let best = 220;
        for (const previous of placedTorches) {
          const distance = Math.hypot(previous.x - torch.x, previous.y - torch.y);
          if (distance < best) { best = distance; nearest = previous; }
        }
        if (nearest) w.trails.connect(w, nearest.x, nearest.y, torch.x, torch.y);
        placedTorches.push(torch);
      }
    }
    naturalizePlants(w);
    clearPlantsUnderBuilds(w);
    w.nav.sync(w);
    // walls left a tile short of a tower, a wall or the water: joined up once (wallLinks.ts)
    if (!w.flags.has("wallsJoined")) {
      w.flags.add("wallsJoined");
      const msg = joinMessage(connectWalls(w, w.tribe.walls, 1));
      if (msg) w.toast("🧱", msg);
    }
    // missions, orders + kit, back as they were (persist.ts)
    loadExtras(w, (data as { extras?: Extras }).extras);
    w.purpose.load(w, (data as { purpose?: PurposeSave }).purpose);
    w.discovery.load(w, (data as { discovery?: DiscoverySave }).discovery);
    loadCombat(w, data.combatMissions);
    return w;
  }
}

export type SaveData = ReturnType<World["serialize"]>;

/** 0 at night, 1 at noon-ish, with soft dawn/dusk ramps. */
export function daylightAt(h: number) {
  if (h < 5 || h >= 20.5) return 0;
  if (h < 7) return (h - 5) / 2;
  if (h < 18.5) return 1;
  return 1 - (h - 18.5) / 2;
}

export { WORLD_H, WORLD_W };

/** Run-length code a 0/1 tile mask: [start, length, start, length, …] of its 1s. */
/** A per-tile mask written at width `oldW`, laid out again at the map's width (new columns empty). */
export function regrid(m: Uint8Array, oldW: number): Uint8Array {
  const out = new Uint8Array(MAP_W * MAP_H);
  const w = Math.min(oldW, MAP_W);
  for (let y = 0; y < MAP_H; y++) out.set(m.subarray(y * oldW, y * oldW + w), y * MAP_W);
  return out;
}

export function rleEncode(m: Uint8Array | null): number[] {
  const out: number[] = [];
  if (!m) return out;
  for (let i = 0; i < m.length; i++) {
    if (!m[i]) continue;
    let j = i;
    while (j < m.length && m[j]) j++;
    out.push(i, j - i);
    i = j;
  }
  return out;
}

export function rleDecode(runs: number[], n: number): Uint8Array {
  const m = new Uint8Array(n);
  for (let k = 0; k + 1 < runs.length; k += 2) m.fill(1, runs[k], Math.min(n, runs[k] + runs[k + 1]));
  return m;
}
