/* ------------------------------------------------------------------ */
/*  Engine: the rAF game loop + camera + input + tools. Owns the       */
/*  World, Renderer and AudioManager and talks to React only through   */
/*  a tiny event emitter and a polled snapshot (never per-frame state). */
/* ------------------------------------------------------------------ */
import { FESTIVAL, type FestivalReason } from "../sim/festival";
import type { FallenHero } from "../sim/heroes";
import { discoveryMarks } from "../sim/discovery";
import { LEGEND, LEGENDS, LEGEND_BY_ID, type LegendId } from "../sim/legends";
import { FOSSIL_SETS, PIECE_CATS, museumFactors, museumTip, type PieceCat, type Teaser } from "../sim/museum";
import { MYSTERIES, MYSTERY, type MysteryId } from "../sim/mysteries";
import { SKY_EVENTS, SKY_LORE } from "../sim/skyLore";
import { SKY_STONE, type ReadyItem, type SkyStonePhase, type SkyStoneResult } from "../sim/skyStone";
import { GREAT_WORK, type GreatWorks } from "../sim/greatWorks";
import { captureBlock, zooBeasts } from "../sim/zoo";
import { moodOf as tribeMood, type MoraleBump, type MoraleFactor } from "../sim/morale";
import { lavaSpring, smokeSpringInfo, startRitual, tapSmokeSpring } from "../sim/smokeMonsters";
import { restartWallGrowth, stopWallGrowth } from "../sim/wallGrowth";
import { tapEyeVolcano } from "../sim/eyeVolcano";
import { startClearJob, type ClearRect } from "../sim/clearArea";
import { ownedBuildCounts } from "./buildCounts";
import { BERRIES } from "../data/berries";
import { planWing } from "../sim/estate";
import { compoundOf, keepHeight, wingUnits } from "../sim/castleCompound";
import { CONDITION_LABEL, OBSIDIAN_SHIELD, obsidianProblem, obsidianStatus, orderObsidian, orderObsidianAll, scorpionCondition, scorpionCost, scorpionMaxHp, scorpionWorks } from "../sim/scorpionArmor";
import { closeGaps, connectWalls, joinMessage, sealMessage } from "../sim/wallLinks";
import { startSweep } from "../sim/territory";
import { raiseRanges } from "../sim/raiseRanges";
import { widenWaters } from "../sim/widenWaters";
import { prepareEasternRealms } from "../sim/easternRealms";
import { chariotDuty, DUTY_LABEL } from "../sim/chariotDuty";
import { chariotParked, chariotTier, chariotUpgradeProblem, nextChariotTier, orderChariotUpgrade } from "../sim/chariotTiers";
import { HEALER_TIERS, upgradeHealer, wardView } from "../sim/hospital";
import { zooView } from "../sim/zoo";
import { isLavaFolk, lavaSpeak } from "../sim/lavaFolk";
import { lore } from "../sim/armsRace";
import { lookoutOf } from "../sim/lookout";
import { answerDemand, yetiDemand } from "../sim/yetiClan";
import { dreadLabel, dreadOf } from "../sim/beasts";
import { lavaInReach, recallWagon, sendWagon, wagonAt, WAGON_CREW, WAGON_MODE_LABEL } from "../sim/waterWagons";
import { assaultNest, chariotAt, huntFoeName, huntTargetName, MUSTER_FOR, raidPool, raidTargets, retargetHunt, startHunt, startRaid, type RaidTarget } from "../sim/chariots";
import type { HuntFormation } from "../sim/types";
import { CLAN_TECH, techOf } from "../sim/clanTech";
import { upgradeCatapult, upgradeCost } from "../sim/ourCatapults";
import { claimNest, nestEggs, orphanNests, parentOf } from "../sim/dragonNests";
import { CLAN_BUILDS, nextProject } from "../sim/clanLife";
import type { ClanBuild } from "../sim/types";
import { FACTS, ROLES } from "../data/facts";
import { bulkProtected, evenSplit, protectedRole, type JobGuard, type ProtectedRole } from "../sim/duties";
import { supplyNeeds, type SupplyNeed } from "../sim/supplyNeeds";
import { SHIELD, SHIELD_UP_ORDER, SHIELD_UPS, shieldLinks, shieldRadius, shieldView, upgradeShield, type ShieldUp } from "../sim/dragonShield";
import { SPECIES, sp } from "../data/species";
import { AudioManager } from "../audio/audio";
import { musicMood } from "./musicMood";
import { DeepView, type DeepInfo } from "./deepView";
import { canSend, pickMiners, recallAll, resetMine, sendDown, setOrder, type OrderKind } from "../sim/miners";
import { demolishDeep } from "../sim/deepBuild";
import { SKY_LEVELS } from "../sim/sky";
import { dayForSeason, SEASON_DAYS, seasonAt, type SeasonId } from "../sim/seasons";
import { canSendPack, packCap, recallPacks, sendPack } from "../sim/packs";
import type { DeepKind } from "../data/mine";
import { CIV_TECH, ENERGY_GEN, PYRAMID_STAGES, buildingGen, SHIELD_HOLD, type CivPath, type CivTechId } from "../data/civ";
import { buildingCost, NODES } from "../data/colony";
import type { ResNode } from "../sim/types";
import { go, say } from "../sim/humans";
import type { ExperimentResult } from "../sim/civ";
import type { ExtPhase, ExtStats } from "../sim/extinction";
import { pokeDino } from "../sim/behavior";
import { canStand, emote, findSpawnSpot, isBaby, setState, sizeOf } from "../sim/dinos";
import { P } from "../sim/particles";
import { TALL, shakeFruit } from "../sim/plants";
import { LM, TERRAIN_GEN, isWaterTile } from "../sim/terrain";
import { TILE, WORLD_H, WORLD_W, type Brute, type Danger, type Dino, type DinoState, type Dragon, type Human, type Resource, type Role, type SpeciesId, type TechId, type WeaponKind, type WeatherKind } from "../sim/types";
import { CAMP_LEVELS } from "../data/facts";
import { ARMOR_BY_ID, BUILDINGS, FORGE_ITEMS, HELMET_BY_ID, HOUSING, RIDEABLE, SCORPION_TIERS, SHIELDS, WEAPON_BY_ID, type Cost } from "../data/colony";
import { protection } from "../sim/gear";
import { carcassAt, carcassSummary, inferCommand, issue, dismount, leaveScorpion, rallyBattlePets, weaponKindsFor, type Command } from "../sim/tasks";
import { carcassStage, makeCarcass, STAGE_LABEL } from "../sim/carcass";
import { OUTFIT_BY_ID, type ForgeCat } from "../data/colony";
import { condition, type Condition } from "../sim/injury";
import { nextTowerTier, towerUpCost, queueUpgrades, shelterDone, stagesOf, towerMaxHp, wallMaxHp, wallStretch, sites, siteKey, type Site, type UpgradeKind } from "../sim/build";
import { PRIOS, mineKey, type Prio } from "../sim/priority";
import { ATLAS_H, ATLAS_PLACES, ATLAS_W } from "../sim/atlas";
import { SAND_ROLE_NAMES } from "../sim/sandFolk";
import { YEAR_DAYS } from "../sim/seasons";
import { WEATHER_LABEL } from "../sim/weather";
import { commandCollect, commandDeliver, commandTravel, eligible, workOf, type WorkSkill } from "../sim/workDinos";
import { bond, callRider, chooseRider, giftRiderSquad, jobSpot, rideTeamTo, riderOf, riderReady, unbond } from "../sim/riders";
import { BREEDS, BREED_LIST, DRAGON_COMMANDS, DRAGON_NAMES, type DragonCmdKind } from "../data/dragons";
import { bondDragon, commandDragon, dismountDragon, unbondDragon } from "../sim/dragonKeep";
import { revealNest } from "../sim/dragonNests";
import { launchRaid, raidTarget } from "../sim/dragonRaid";
import { canClear, commandClear } from "../sim/clearing";
import { canMove, startMove, type MoveRef } from "../sim/moving";
import { callKeeper, keeperOf, makeKeeper, stoke } from "../sim/keepers";
import { startShow } from "../sim/shows";
import type { BuildingKind, DragonEgg, DragonNest, ShelterPlan } from "../sim/types";
import { SAVE_VERSION } from "../sim/world";
import { evolveWorld, speciesStats, traitsOf, type Mutation } from "../sim/genetics";
import { World, type SaveData } from "../sim/world";
import { orcAntic } from "../sim/orcAntics";
import { ORC_CAMPS, orcCamp } from "../sim/lavaOrcs";
import { addCampOrcs } from "../sim/orcCampLife";
import { campOf, PLAN as ORC_PLAN } from "../sim/orcSettlement";
import { EASTERN_REALMS_FLAG } from "../sim/easternRegions";
import { bringWarTrikes, driverOf, topUpWarTrikes, warTrikesTick } from "../sim/warTrikes";
import { Renderer, type Camera, type Overlay } from "../render/renderer";
import { Q, pickedQuality, setQuality, stepQualityDown, type QualityId, type QualityLevel } from "../render/quality";
import { loadWorld, saveWorld } from "./save";
import { newId, putSlot, type Slot, type SlotKind } from "./slots";
import { DEFAULT_TOOL, PILE_MAX, TOOL_BY_ID, applyTool, toolCursor, type ToolState } from "./tools";


/** The orc camps by ORC_CAMPS index, for the camp panel. */
const ORC_CAMP_NAMES = ["North Orc Camp", "East Orc Camp", "South Orc Camp"];
export type UIEvent =
  | { type: "toast"; icon: string; text: string; x?: number; y?: number; fact?: string; major?: boolean }
  | { type: "discover"; id: string }
  | { type: "unlock"; species: SpeciesId }
  | { type: "openCamp" }
  | { type: "openCiv" }
  | { type: "view" }
  | { type: "confirmEnd"; cause: "asteroid" | "supervolcano" }
  | { type: "select" }
  | { type: "saved" }
  | { type: "inspect" }
  /** Auto quality just stepped down a preset */
  | { type: "quality" }
  /** the first frame of this world is on screen (the loading screen can go) */
  | { type: "ready" }
  /** play a dragon's hatching scene (ui/HatchScene.tsx) */
  | { type: "hatchScene"; dragon: number };

export interface DinoInfo {
  kind: "dino";
  id: number;
  name: string;
  species: SpeciesId;
  baby: boolean;
  growth: number;
  ageDays: number;
  hunger: number;
  thirst: number;
  health: number;
  energy: number;
  state: DinoState;
  mood: { icon: string; label: string };
  speedKmh: number;
  gen: number;
  traits: { icon: string; name: string }[];
  genes: { size: number; speed: number; tough: number };
  owner: boolean;
  tame: number;
  ridden: boolean;
  warTraining: number;
  warArmor: number;
  work: Dino["work"];
  rideable: boolean;
  tamingKnown: boolean;
  /** its bonded rider (a Dino Rider team) */
  rider: { id: number; name: string; mounted: boolean; job: string } | null;
  /** trained enough to take a rider, but nobody's bonded yet */
  needsRider: boolean;
  /** waiting for the player to tap where the team should ride */
  rideAim: boolean;
  /** big / trained enough to push trees over */
  canClear: boolean;
  /** clearing land now (or waiting for the tap) */
  clearing: boolean;
}

export interface HumanInfo {
  kind: "human";
  id: number;
  name: string;
  /** a hero's title (heroes.ts): "Raptorbane"… */
  title: { title: string; icon: string; why: string } | null;
  child: boolean;
  activity: string;
  role: Role;
  autoRole: Role;
  ordered: boolean;
  hp: number;
  warmth: number;
  condition: Condition;
  weapon: { id: string; name: string; icon: string } | null;
  shield: number;
  shieldName: string | null;
  /** the shock stick / ray gun they carry */
  sidearm: { name: string; icon: string } | null;
  armor: { name: string; icon: string } | null;
  helmet: { name: string; icon: string } | null;
  /** share of a bite / club their gear blocks (0..0.88) */
  protection: number;
  home: string;
  task: { icon: string; label: string } | null;
  riding: string | null;
  /** weapon kinds this person could swap to from the armory */
  canEquip: WeaponKind[];
  outfit: { id: string; name: string; icon: string; rain: number; warmth: number } | null;
  shift: "all" | "day" | "night";
  shiftPowered: boolean;
  nightEquipment: string | null;
  nightSidearmAvailable: boolean;
  partner: string | null;
}

export interface PersonRow {
  id: number;
  name: string;
  child: boolean;
  role: Role;
  autoRole: Role;
  state: string;
  hp: number;
  condition: Condition;
  task: string | null;
  stranger: boolean;
  availableForJob: boolean;
  /** a protected role (duties.ts): shown as a badge */
  protectedAs: ProtectedRole | null;
  /** kept out of the bulk job tools right now */
  guarded: boolean;
  /** a hero's title (heroes.ts) */
  title: string | null;
}

/** One picked person in the selection bar. */
export interface SelRow {
  id: number;
  name: string;
  child: boolean;
  hp: number;
  condition: Condition;
  icon: string;
  activity: string;
}

/** What the last world click turned into (+ other things it could have meant). */
export interface CommandInfo {
  icon: string;
  label: string;
  alts: { icon: string; label: string; i: number }[];
  weapons: WeaponKind[];
  weapon: WeaponKind | null;
  at: number;
}

/** Tapped a building: what's inside, what it needs, what you can do. */
export type InspectInfo =
  | { kind: "shelter"; id: number; icon: string; name: string; tier: number; cap: number; addBeds: number; built: boolean; progress: string; hp: number; hearth: boolean; warmth: number; residents: { id: number; name: string; child: boolean; inside: boolean; state: string }[]; upgrade: { icon: string; name: string; cost: Cost; have: Cost; started: boolean } | null }
  | { kind: "building"; id: number; bkind: BuildingKind; icon: string; name: string; tip: string; built: number; hp: number; maxHp: number; cost: Cost; have: Cost; stage?: { n: number; of: number; name: string; next: string | null }; note?: string;
      /** a Dragon Shield: its field, charge + the upgrades on offer (dragonShield.ts) */
      shield?: { r: number; charge: number; powered: boolean; pushing: boolean; linked: number; ups: { key: ShieldUp; icon: string; name: string; tip: string; lvl: number; max: number; cost: Cost; ok: boolean }[] };
      /** a healing hut / infirmary / hospital: its beds, who's in them and the next size up (hospital.ts) */
      ward?: ReturnType<typeof wardView>;
      /** a zoo enclosure: what's in it and when it eats next (zoo.ts) */
      zoo?: ReturnType<typeof zooView> & { dread: string } }
  | { kind: "scorpion"; id: number; condition: string; conditionTone: "good" | "warn" | "bad" | "info"; working: boolean; obsidian: boolean; obsidianOffer: { cost: Cost; fitting: boolean; blocked: string | null } | null; name: string; tier: number; built: number; hp: number; maxHp: number; drone: boolean; crew: string | null; mount: string; cost: Cost; have: Cost; next: { name: string; cost: Cost; locked: boolean } | null; upgrading: boolean }
  | { kind: "gate"; id: number; open: boolean; auto: boolean; mega: boolean; hp: number; maxHp: number; material: string }
  | { kind: "wall"; id: number; material: string; part: string; built: number; hp: number; maxHp: number }
  | { kind: "farm"; id: number; crop: string; growth: number; planted: boolean }
  | { kind: "tower"; id: number; stage: number; hp: number; maxHp: number; guards: number; stone: boolean; lava: boolean; up: boolean; watch: boolean; lookout: string | null; canUpgrade: boolean; upCost: number; upTo: "stone" | "lava" | null; upNeed: string; locked: string | null }
  | { kind: "carcass"; id: number; name: string; stage: string; left: { r: string; n: number; max: number }[]; working: number; burnt: boolean; fresh: number }
  | { kind: "wagon"; id: number; hp: number; tank: number; tankMax: number; mode: string; auto: boolean; crew: string[]; crewNeed: number; stoned: number; lava: number; water: number; target: string | null }
  | { kind: "chariot"; id: number; hp: number; trike: boolean; warTrikes: boolean; driver: string | null; crew: number; duty: string | null; name: string; icon: string; parked: boolean; repairKey: string;
      /** why this chariot can't ride out (null = it can) */
      why: string | null;
      next: { name: string; icon: string; tip: string; cost: Cost; hp: number } | null; up: boolean; have: Cost; upProblem: string | null;
      cars: number; seats: number; dragonRiders: number; dinoRiders: number; fillers: number; targets: { kind: RaidTarget["kind"]; id: number; icon: string; name: string; note: string; dist: number }[]; busy: boolean }
  // a dragon nest we know of: what's in it, and "attack / clear it" with every war chariot
  | { kind: "nest"; id: number; breed: string; eggs: number; young: number; parent: string | null; home: boolean; cars: number; seats: number; dragonRiders: number; dinoRiders: number; fillers: number; busy: boolean; here: boolean; why: string | null }
  // the Mountain Monks (tap one, or their huts / shrine)
  | { kind: "monks"; id: number; n: number; pilgrims: number; activity: string; rite: string | null; daysToRite: number; names: string[]; found: boolean }
  // a Sand People camp (tap its tents)
  | { kind: "sandCamp"; id: number; name: string; color: string; folk: number; young: number; roles: { icon: string; name: string; n: number }[]; camels: number; dragons: string[]; raiding: boolean; tier: number }
  // the lava lands' hot spring: summon the Smoke Monsters (sim/smokeMonsters.ts)
  | { kind: "smokeSpring"; id: number; out: number; clouds: number; ritual: string | null; lava: number; why: string | null }
  // an orc camp (tap inside its ring): a little map of all three camps + how many orcs, and add more
  | { kind: "orcCamp"; id: number; name: string; n: number; home: number; out: number; green: number; burnt: number; captives: number; built: number; of: number;
      camps: { i: number; name: string; x: number; y: number; n: number }[]; dots: { x: number; y: number; camp: number; home: boolean }[] };

export interface PurposeInfo {
  morale: { value: number; target: number; label: string; icon: string; work: number; factors: MoraleFactor[] };
  festival: { on: { reasons: FestivalReason[]; left: number; x: number; y: number } | null; pending: FestivalReason[]; waiting: string | null; held: number };
  age: { index: number; name: string; icon: string; blurb: string; next: { name: string; icon: string } | null; milestones: { id: string; icon: string; text: string; have: number; need: number; done: boolean }[] };
  requests: { id: number; icon: string; text: string; have: number; need: number; gold: number; left: number; x?: number; y?: number }[];
  /** requests open at once in this Age, and how many have been done */
  slots: number;
  done: number;
  heroes: { id: number; name: string; title: string; icon: string; why: string; x: number; y: number }[];
  fallen: FallenHero[];
}

/** The Goals panel's view of sim/purpose.ts. */
export function purposeInfo(w: World): PurposeInfo {
  const p = w.purpose;
  const m = p.morale;
  const mood = tribeMood(m.value);
  const fade = (b: MoraleBump) => b.amt * Math.min(1, b.t / 60);
  const factors = [...m.factors, ...m.bumps.map((b) => ({ why: b.why, icon: b.icon, amt: fade(b) }))]
    .filter((f) => Math.abs(f.amt) >= 0.5)
    .sort((a, b) => Math.abs(b.amt) - Math.abs(a.amt))
    .map((f) => ({ ...f, amt: Math.round(f.amt) }));
  const f = p.festival;
  const age = p.ages.def();
  const next = p.ages.next();
  return {
    morale: { value: Math.round(m.value), target: Math.round(m.target), label: mood.label, icon: mood.icon, work: m.workMul(), factors },
    festival: { on: f.on ? { reasons: f.on.reasons, left: Math.max(0, Math.round(FESTIVAL.seconds - f.on.t)), x: f.on.x, y: f.on.y } : null, pending: f.pending, waiting: f.pending.length ? f.blocked(w) : null, held: f.held },
    age: { index: p.ages.age, name: age.name, icon: age.icon, blurb: age.blurb, next: next ? { name: next.name, icon: next.icon } : null, milestones: p.ages.progress(w) },
    requests: p.requests.list.map((r) => {
      const pr = p.requests.progress(w, r);
      return { id: r.id, icon: r.icon, text: r.text, have: Math.max(0, pr.have), need: pr.need, gold: r.gold, left: Math.max(0, Math.round(r.until - w.elapsed)), x: r.x, y: r.y };
    }),
    slots: age.requests,
    done: p.requests.done,
    heroes: w.humans.flatMap((h) => {
      const t = p.heroes.titleOf(h.id);
      return t ? [{ id: h.id, name: h.name, title: t.title, icon: t.icon, why: t.why, x: h.x, y: h.y }] : [];
    }),
    fallen: p.heroes.fallen,
  };
}

export interface DiscoveryInfo {
  /** the finished Trophy Hall, if there is one */
  hall: { x: number; y: number } | null;
  value: number;
  tip: number;
  morale: number;
  research: number;
  pieces: { key: string; cat: PieceCat; name: string; icon: string; n: number; day: number; note?: string }[];
  cats: { id: PieceCat; name: string; icon: string }[];
  sets: { id: string; name: string; icon: string; done: boolean; members: { key: string; name: string; have: boolean }[] }[];
  zoo: string[];
  teasers: Teaser[];
  hunt: { id: LegendId; name: string; icon: string; phase: "rumour" | "tracks" | "sighted"; region: string; rumour: string; x: number; y: number; netted: boolean; left: number; tame: boolean; capture: string | null } | null;
  capture: boolean;
  legends: { id: LegendId; name: string; icon: string; region: string; gift: string; status: "unheard" | "hunting" | "escaped" | "slain" | "captured" | "tamed"; by?: string; day?: number; escaped: number }[];
  /** seconds till the next rumour can come (null: one is under way, or none are left) */
  nextIn: number | null;
  /** the three mystery trails (sim/mysteries.ts) */
  mysteries: { id: MysteryId; name: string; icon: string; stage: number; steps: string[]; hint: string; solved: boolean; x?: number; y?: number; progress?: string }[];
  /** the sky watchers (sim/sky.ts) + what the masters see (sim/skyLore.ts) */
  sky: { level: number; levelName: string; levelIcon: string; levels: number; knowledge: number; nextAt: number | null; lore: boolean; loreAt: string; next: { name: string; icon: string; inDays: number; told: boolean } | null; seen: number };
  greatWorks: ReturnType<GreatWorks["view"]>;
  skyStone: { phase: SkyStonePhase; daysLeft: number; impactDay: number; allies: boolean; ready: ReadyItem[]; result: SkyStoneResult | null; warnDays: number };
}

/** The Trophy Hall panel's view of sim/discovery.ts (legends.ts + museum.ts). */
export function discoveryInfo(w: World): DiscoveryInfo {
  const { legends: L, museum: M } = w.discovery;
  const hall = M.hall(w);
  const value = M.value(w);
  const h = L.hunt;
  const d = L.beast(w);
  const hdef = h ? LEGEND_BY_ID[h.id] : null;
  const nice = (key: string) => {
    const [cat, rest] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
    return cat === "fossil" ? `${sp(rest as SpeciesId)?.nick ?? rest}` : rest.charAt(0).toUpperCase() + rest.slice(1);
  };
  return {
    hall: hall ? { x: hall.x, y: hall.y } : null,
    value,
    tip: museumTip(w),
    morale: museumFactors(w)[0]?.amt ?? 0,
    research: Math.round((M.researchMul() - 1) * 100),
    pieces: Array.from(M.pieces.entries()).map(([key, p]) => ({ key, ...p })),
    cats: (Object.keys(PIECE_CATS) as PieceCat[]).map((id) => ({ id, name: PIECE_CATS[id].name, icon: PIECE_CATS[id].icon })),
    sets: FOSSIL_SETS.map((s) => ({ id: s.id, name: s.name, icon: s.icon, done: M.sets.has(s.id), members: s.members.map((k) => ({ key: k, name: nice(k), have: M.has(k) })) })),
    zoo: zooBeasts(w).map((z) => (z.species === "yeti" ? "Yeti" : z.species === "dinoScorpion" ? "Dinosaur Scorpion" : z.name)),
    teasers: M.teasers,
    hunt: h && hdef ? {
      id: h.id, name: hdef.name, icon: hdef.icon, phase: h.phase, region: hdef.region, rumour: hdef.rumour,
      x: h.phase === "sighted" && d ? d.x : h.cx, y: h.phase === "sighted" && d ? d.y : h.cy,
      netted: !!d?.netted, left: Math.max(0, Math.round(h.since + (h.phase === "sighted" ? LEGEND.stays * 1.5 : LEGEND.stays) - w.elapsed)), tame: !!hdef.tame,
      capture: hdef.tame ? null : captureBlock(w),
    } : null,
    capture: L.capture,
    legends: LEGENDS.map((l) => {
      const done = L.done[l.id];
      const status = done ? done.how : h?.id === l.id ? "hunting" : (L.escaped[l.id] ?? 0) > 0 ? "escaped" : "unheard";
      return { id: l.id, name: l.name, icon: l.icon, region: l.region, gift: l.gift, status, by: done?.by, day: done?.day, escaped: L.escaped[l.id] ?? 0 };
    }),
    nextIn: h || LEGENDS.every((l) => L.done[l.id]) ? null : Math.max(0, Math.round(L.nextAt - w.elapsed)),
    mysteries: MYSTERIES.map((m) => {
      const s = w.discovery.mysteries.state[m.id];
      const solved = s.stage >= m.steps.length;
      const progress = m.id === "humming" && s.stage === 1 ? `listened ${Math.floor(s.t ?? 0)} of ${MYSTERY.listen}s`
        : m.id === "giantBones" && s.stage === 1 ? `${w.discovery.museum.sets.size} of ${MYSTERY.mapSets} sets`
        : m.id === "giantBones" && s.stage === 2 ? `${s.digs ?? 0} of ${MYSTERY.digs} bones` : undefined;
      return { id: m.id, name: m.name, icon: m.icon, stage: s.stage, steps: m.steps, hint: solved ? "" : m.hints[s.stage] ?? "", solved, x: s.x, y: s.y, progress };
    }),
    sky: skyView(w),
    greatWorks: w.discovery.greatWorks.view(w),
    skyStone: (() => {
      const S = w.discovery.skyStone;
      return { phase: S.phase, daysLeft: Math.round(S.daysLeft(w) * 10) / 10, impactDay: S.impactDay, allies: S.allies, ready: S.phase === "seen" || S.phase === "countdown" ? S.readiness(w) : [], result: S.result,
        warnDays: SKY_STONE.days + (w.discovery.greatWorks.has(w, "observatory") ? GREAT_WORK.stoneDays : 0) };
    })(),
  };
}

function skyView(w: World): DiscoveryInfo["sky"] {
  const lvl = w.sky.level();
  const L = SKY_LEVELS[lvl];
  const lore = w.discovery.skyLore;
  const needLvl = SKY_LORE.level - (w.discovery.greatWorks.has(w, "observatory") ? 1 : 0);
  const e = lore.next;
  return {
    level: lvl, levelName: L.name, levelIcon: L.icon, levels: SKY_LEVELS.length - 1, knowledge: Math.floor(w.sky.knowledge), nextAt: SKY_LEVELS[lvl + 1]?.at ?? null,
    lore: lore.ready(w), loreAt: SKY_LEVELS[needLvl].name,
    // (only what the watchers have told: an event a day ahead)
    next: e && e.told && !e.done ? { name: SKY_EVENTS[e.kind].name, icon: SKY_EVENTS[e.kind].icon, inDays: Math.max(0, e.day - w.day), told: e.told } : null,
    seen: Object.values(lore.seen).reduce((a, b) => a + (b ?? 0), 0),
  };
}

export interface Snapshot {
  shifts: { mode: "all" | "split"; auto: boolean; day: number; night: number; draw: number; required: number; powered: number; pyramid: boolean; people: { id: number; name: string; job: string; shift: "day" | "night"; manual: boolean; outfit: string | null; powered: boolean }[] };
  time: number;
  day: number;
  daylight: number;
  paused: boolean;
  speed: number;
  weather: WeatherKind;
  weatherAuto: boolean;
  selected: DinoInfo | HumanInfo | null;
  followId: number;
  dinos: number;
  humans: number;
  eggs: number;
  volcano: string;
  camp: {
    ownedBuilds: ReturnType<typeof ownedBuildCounts>;
    stock: Record<string, number>;
    learned: TechId[];
    goal: TechId | null;
    crafting: { tech: TechId; prog: number } | null;
    shelters: { stage: number; have: number; plan: ShelterPlan; beds: number }[];
  };
  discoveries: string[];
  /** war chariots, and the chariot dragon hunt under way */
  chariots: { id: number; hp: number; trike: boolean }[];
  hunt: { phase: string; formation: string; alive: number; start: number; eggs: number; result: string | null; ready: number; need: number; left: number; target: string; targetKey: string; fighting: string | null } | null;
  /** nests that still have eggs but no dragon (one can be sent to take over: Dinos tool) */
  orphanNests: { id: number; breed: string; eggs: number; found: boolean }[];
  unlocked: SpeciesId[];
  seen: SpeciesId[];
  fps: number;
  /** smoothed ms per frame: simulating + drawing */
  perf: { sim: number; render: number };
  /** sky watching: how far it's got, tonight's moon (once learned), forecast record */
  sky: { level: number; name: string; icon: string; knowledge: number; next: number | null; moon: { icon: string; name: string } | null; hits: number; misses: number; watching: boolean; forecasts: { icon: string; text: string }[] };
  /** the season (a year is four of them) */
  season: { name: string; icon: string; dayOf: number; days: number; year: number };
  /** morale, festivals, the Ages, the chief's requests, heroes (sim/purpose.ts) */
  purpose: PurposeInfo;
  discovery: DiscoveryInfo;
  /** the settlement's neighbourhoods */
  zones: { homes: number; residents: number; beds: number; fires: number; stores: number }[];
  /** Neanderthal clans around the map */
  rivals: {
    clans: { id: number; name: string; color: string; size: number; children: number; food: number; style: string; campTier: number; x: number; y: number; captives: string[]; wars: string[]; pacts: string[];
      /** clan life: stores, what's built, what's next, pits dug, trained warriors, and the dragon they've fed */
      bones: number; wood: number; builds: string[]; project: string | null; traps: number; trained: number; dragonFriend: string | null; rite: boolean; warDinos: number;
      /** their science: inventions so far (icons), progress to the next, and parts of our town they hold */
      tech: string[]; science: number; holds: number }[];
    /** clan catapults we captured */
    catapults: { id: number; level: number; wear: number; keeper: string; cost: string; x: number; y: number }[];
  };
  /** Tree People camps we've found signs of (treeFolk.ts) */
  forest: {
    tribes: { id: number; name: string; color: string; colors: string[]; merges: number; found: boolean; warriors: number; young: number; tier: number; decks: number; decksUp: number; outpost: boolean; raiding: boolean; captives: string[]; x: number; y: number }[];
    /** forests nobody's looked into yet that have Tree People in them */
    unknown: number;
  };
  /** Sea People villages we've spotted (seaFolk.ts) */
  sea: {
    tribes: { id: number; name: string; color: string; colors: string[]; merges: number; folk: number; young: number; tier: number; huts: number; hutsUp: number; raiding: boolean; dragons: number; farms: string[]; pearls: number; x: number; y: number }[];
  };
  /** the priority picker for the structure being inspected (only while it's a build / repair / upgrade site) */
  inspectPrio: { key: string; p: Prio; what: string; sameCount: number; sameName: string } | null;
  /** every building site waiting on work, most urgent first (CampPanel's build queue) */
  buildQueue: { key: string; icon: string; name: string; need: string | null; repair: boolean; p: Prio }[];
  /** supplies we're short of, and why (Camp panel: "Needed") */
  needs: SupplyNeed[];
  tribe: {
    level: number;
    levelName: string;
    levelIcon: string;
    next: { name: string; icon: string; people: number; huts: number; need?: string; havePeople: number; haveHuts: number; haveTech: boolean } | null;
    capacity: number;
    danger: Danger;
    /** which protected roles the bulk job tools leave alone (Dragon Riders always) */
    jobGuard: JobGuard;
    evolution: number;
    raidsWon: number;
    raid: { phase: "warn" | "attack"; label: string; left: number; x: number; y: number; t: number; brutes: boolean } | null;
    people: PersonRow[];
    walls: { built: number; planned: number; damaged: number };
    farms: number;
    towers: number;
  };
  orderFor: number;
  rallied: boolean;
  /** the Yeti warlord's envoy at our gates demanding tribute (yetiClan.ts), or null */
  yetiDemand: ReturnType<typeof yetiDemand>;
  selection: SelRow[];
  command: CommandInfo | null;
  inspect: InspectInfo | null;
  forge: {
    queue: { id: string; name: string; icon: string; ok: boolean }[];
    armory: { id: string; name: string; icon: string; n: number }[];
    items: { id: string; name: string; icon: string; tier: number; cost: Cost; at: string; can: boolean; why: string | null; cat: ForgeCat; tip?: string; fresh: boolean; done: boolean }[];
    hasTannery: boolean;
    hasWorkshop: boolean;
    hasSmith: boolean;
  };
  colony: { buildings: number; scorpions: number; deposits: number; found: number; homes: number; dragons: number; strangers: number; snow: number; mega: boolean };
  civ: CivInfo;
  /** which world you're looking at: the surface or the Deep */
  view: "surface" | "deep";
  deep: DeepInfo | null;
  /** people down the mine (+ on their way) */
  crew: number;
  extinction: { phase: ExtPhase; cause: "asteroid" | "supervolcano"; countdown: number; stats: ExtStats | null; shelter: boolean; shield: boolean; shieldReady: boolean };
  evolution: {
    leaps: number;
    auto: boolean;
    species: { id: SpeciesId; n: number; size: number; speed: number; tough: number; gen: number; mut: Mutation | null }[];
  };
}

export interface CivInfo {
  path: CivPath;
  /** the chamber has surfaced somewhere */
  chamber: boolean;
  found: boolean;
  pending: boolean;
  ripe: boolean;
  current: { id: CivTechId; rp: number; need: number; paid: boolean; missing: string | null; cost: Cost } | null;
  done: CivTechId[];
  options: { id: CivTechId; cost: Cost; rp: number; cross: boolean }[];
  crossOpen: boolean;
  energy: number;
  cap: number;
  gen: number;
  use: number;
  strain: number;
  condensed: number;
  tuned: string[];
  notes: Record<string, number>;
  canExperiment: boolean;
  jobs: Record<string, number>;
  grid: { kind: string; icon: string; name: string; n: number; gen: number }[];
  monuments: { id: number; icon: string; name: string; built: number; stage: number; stages: number; stageName: string; done: boolean }[];
  megaliths: number;
}

const HOME = { x: 66 * TILE, y: 46 * TILE, zoom: 0.75 };
/** where the player was last looking (see saveCam) */
const CAM_KEY = "dinosors:cam:v1";

/** Same keys + same values (one level deep), for arrays and plain objects. */
function shallowSame(a: readonly unknown[] | Record<string, unknown>, b: readonly unknown[] | Record<string, unknown>) {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) if ((a as Record<string, unknown>)[k] !== (b as Record<string, unknown>)[k]) return false;
  return true;
}
/** Frames closer together than this are skipped (caps drawing at ~72 fps on high-refresh screens). */
const MIN_FRAME_MS = 13;
/** Longest stretch of game time one frame may cover (slower devices still run in real time down to ~10 fps). */
const MAX_FRAME_DT = 0.1;
/** The sim never takes a single step longer than this (big steps make movement + collisions sloppy). */
const MAX_SIM_STEP = 1 / 30;
/** Seconds between autosaves (the local save + the "latest" saved-games slot share one serialization). */
const AUTOSAVE_S = 30;
/** Saves asked for within this many ms of each other reuse the same serialized world. */
const SAVE_SHARE_MS = 2000;
/** The "latest" slot's screenshot is refreshed at most this often (reading the canvas back is slow). */
const THUMB_EVERY_MS = 5 * 60_000;
const MIN_ZOOM = 0.22;
const MAX_ZOOM = 2.4;

interface Ptr {
  x: number;
  y: number;
  sx: number;
  sy: number;
  t: number;
  lastMoveAt: number;
  pointerType: string;
  moved: boolean;
  /** dino under the finger at press time (hand tool) */
  grab: Dino | null;
}

export const ROLE_ICON: Record<string, string> = { gatherer: "🧺", builder: "🔨", hunter: "🏹", guard: "🛡️", cook: "🍖", farmer: "🌾", smith: "⚒️", researcher: "📜", shaper: "🔷", technician: "⚡", miner: "⛏️", trainer: "🐾", dragonSlayer: "⚔️", eggRunner: "🥚", dragonKeeper: "🐉", firefighter: "🧑‍🚒" };
export function moodOf(d: Dino): { icon: string; label: string } {
  const s = d.state;
  if (s === "sleep") return { icon: "💤", label: "Sleepy" };
  if (s === "annoyed") return { icon: "😤", label: "Grumpy" };
  if (s === "flee" || d.fear > 0.6) return { icon: "😱", label: "Scared" };
  if (s === "chase" || s === "stalk") return { icon: "🎯", label: "Hunting" };
  if (s === "eat") return { icon: "😋", label: "Munching" };
  if (s === "drink") return { icon: "💧", label: "Drinking" };
  if (s === "play" || s === "splash" || s === "wallow") return { icon: "🤸", label: "Playful" };
  if (s === "defend") return { icon: "🛡️", label: "Protective" };
  if (s === "tussle") return { icon: "💥", label: "Scuffling" };
  if (s === "knocked" || s === "stuck") return { icon: "😵", label: "Dizzy" };
  if (s === "lookUp") return { icon: "😮", label: "Amazed" };
  if (d.health < 0.4) return { icon: "🤒", label: "Unwell" };
  if (d.hunger > 0.7) return { icon: "🍽️", label: "Hungry" };
  if (d.thirst > 0.7) return { icon: "🥵", label: "Thirsty" };
  if (d.energy < 0.25) return { icon: "🥱", label: "Tired" };
  if (s === "investigate") return { icon: "🧐", label: "Curious" };
  if (s === "nest") return { icon: "🥚", label: "Nesting" };
  return { icon: "😊", label: "Happy" };
}

const ACTIVITY: Partial<Record<Human["state"], string>> = {
  idle: "Taking a break",
  walk: "Walking",
  gather: "Gathering",
  carry: "Carrying stuff home",
  fish: "Fishing",
  sitFire: "Warming up by the fire",
  sleep: "Sleeping",
  flee: "Running away!",
  hide: "Hiding in the cave",
  build: "Building a hut",
  craft: "Inventing something",
  celebrate: "Celebrating!",
  talk: "Chatting",
  tossed: "Flying through the air!",
  eat: "Eating",
  lookUp: "Looking at the sky",
  explore: "Exploring",
  hunt: "On the hunt",
  aim: "Taking aim!",
  haul: "Dragging dinner home",
  cook: "Roasting food",
  farm: "Farming",
  guard: "Standing guard",
  repair: "Repairing",
  heal: "Patching someone up",
  operate: "Crewing a Scorpion",
  tame: "Making friends with a dino",
  ride: "Riding",
  down: "Knocked out!",
  douse: "Throwing water on the fire",
  rest: "Resting",
  smith: "Forging",
  research: "Researching",
  captive: "Held captive by Neanderthals!",
  resonate: "Working the stone + crystals",
  stargaze: "Watching the stars",
  relax: "Resting in the shade",
  sonic: "Blasting the fire with ultrasound",
  lift: "Carrying a building",
  dragonPlay: "Playing with their dragon",
  show: "Putting on a dragon show",
  watch: "Watching the dragon show",
  drill: "Dragon-slaying drill",
  dragonCare: "Caring for a dragon",
};

/** The hatching film without a real dragon: a demo with a random baby (About panel). */
export const DEMO_HATCH = -1;

const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

export class Engine {
  world: World;
  renderer: Renderer;
  audio = new AudioManager();
  cam: Camera = { ...HOME };
  /** the saved camera spot has been read back (saveCam waits for it) */
  private camReady = false;
  tool: ToolState = { ...DEFAULT_TOOL };
  selectedId = 0;
  followId = 0;
  /** waiting for the player to tap a target for this person's order */
  orderFor = 0;
  /** selected people (the next world tap tells them what to do) */
  selection: number[] = [];
  /** "add to selection" mode for touch screens */
  addMode = false;
  /** lets mouse, pen or touch drag a box around several people */
  groupSelectMode = false;
  /** 🪓 Clear area: the next drag marks a box to clear down to grass */
  clearAreaMode = false;
  private boxForClear = false;
  /** the pointer drawing the selection / clear box (other fingers never move it) */
  private boxPtr: number | null = null;
  /** last command + its alternatives (for the "instead…" chip) */
  private lastCmd: { cmd: Command; people: number[]; at: number; weapon: WeaponKind | null } | null = null;
  /** tapped building being looked at */
  inspectRef: { kind: "shelter" | "building" | "scorpion" | "gate" | "wall" | "farm" | "tower" | "carcass" | "chariot" | "wagon" | "nest" | "monks" | "sandCamp" | "smokeSpring" | "orcCamp"; id: number } | null = null;
  /** shift-drag selection box (screen px) */
  private box: { x0: number; y0: number; x1: number; y1: number } | null = null;
  private hoverHint: { x: number; y: number; icon: string; label: string } | null = null;
  private hoverItem: { x: number; y: number; radius: number } | null = null;
  private hintT = 0;
  /** where the last order points (a pulsing marker) */
  private marker: { x: number; y: number; t: number; icon: string } | null = null;
  private canvas: HTMLCanvasElement;
  private raf = 0;
  private last = 0;
  private running = false;
  private listeners = new Set<(e: UIEvent) => void>();
  private ptrs = new Map<number, Ptr>();
  private pinch: { d: number; zoom: number; cx: number; cy: number } | null = null;
  private vel = { x: 0, y: 0 };
  /** a camera move in progress: eased from where it started to where it's going */
  private fly: { x: number; y: number; zoom: number; t: number; fx: number; fy: number; fz: number; dur: number; dip: number } | null = null;
  /** keyboard pan speed (eases in and out instead of starting and stopping dead) */
  private keyVel = { x: 0, y: 0 };
  /** how fast the followed creature is moving (the camera leads it a little) */
  private lead = { x: 0, y: 0, px: 0, py: 0, id: 0 };
  /** a brief push-in on a big impact */
  private punch = 0;
  /** what the last frame was drawn with (to draw it again at once when the canvas is re-sized) */
  private lastView: { cam: Camera; ov: Overlay } | null = null;
  /** has anything been drawn yet? */
  private drawn = false;
  /** seconds the frame cost has stayed too high (Auto quality steps down after a while) */
  private heavyT = 0;
  private wheelZoom: { target: number; x: number; y: number } | null = null;
  private shake = { amt: 0, t: 0 };
  private flash = { a: 0, color: "#fff" };
  private hover: { x: number; y: number } | null = null;
  private carried: Dino | null = null;
  private lastTap = { t: 0, x: 0, y: 0 };
  private bedT = 0;
  private musicT = 0;
  private saveT = 0;
  /** the last serialized world, shared by saves that land close together */
  private saveCache: { world: World; at: number; text: string } | null = null;
  private latestThumb: { world: World | null; at: number; url: string | undefined } = { world: null, at: -Infinity, url: undefined };
  private fpsAcc = { n: 0, t: 0, fps: 60 };
  /** smoothed ms per frame spent simulating / drawing (shown next to the fps) */
  private perf = { sim: 0, render: 0 };
  private holdTimer = 0;
  private volcanoTaps = 0;
  private lastPaint = { x: -1e9, y: -1e9 };
  private keys = new Set<string>();
  private w = 1;
  private h = 1;

  /** no local save was found / readable: the newest saved-games slot should be offered */
  startedFresh = false;
  /** looking at the surface or down the mine */
  view: "surface" | "deep" = "surface";
  deep: DeepView;
  private svCam = false;
  /** the fade between the two views */
  private dive: { t: number; to: "surface" | "deep"; switched: boolean } | null = null;

  constructor(canvas: HTMLCanvasElement, opts: { fresh?: boolean; seed?: number } = {}) {
    this.canvas = canvas;
    const saved = opts.fresh ? null : loadWorld();
    this.startedFresh = !saved;
    // (a brand new game gets the newest map: the old lands' streams too)
    this.world = saved ?? new World(opts.seed ?? Math.floor(Math.random() * 1e9), true, TERRAIN_GEN);
    // wider rivers + streams (a new world now; a saved one did it as it loaded: widenWaters.ts)
    widenWaters(this.world);
    prepareEasternRealms(this.world);
    this.renderer = new Renderer(canvas, this.world);
    this.deep = new DeepView(canvas);
    this.deep.world = () => this.world;
    this.bind();
    this.grantOnce();
  }

  /**
   * One-off gifts for the player's own game, given once per browser on the next load and saved straight away:
   * 6 fully tamed + trained Triceratops, each with its own grown-up rider bonded to it.
   */
  private grantOnce() {
    const KEY = "dinosors:gift:trikeSquad6";
    try {
      if (typeof localStorage === "undefined" || localStorage.getItem(KEY)) return;
      if (!giftRiderSquad(this.world, 6, "trike").length) return;
      localStorage.setItem(KEY, String(Date.now()));
      this.save();
    } catch {
      /* storage blocked: no gift */
    }
  }

  /* ----------------------------- lifecycle ----------------------------- */

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      // 120/144 Hz screens: draw every other refresh (~60-72 fps), not every one
      if (now - this.last < MIN_FRAME_MS) return;
      const dt = Math.min(MAX_FRAME_DT, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  destroy() {
    this.stop();
    this.unbind();
    this.audio.dispose();
    this.listeners.clear();
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    // sharp on high-DPI screens: the real pixel ratio, up to what the quality preset allows
    const dpr = Math.max(1, Math.min(Q.dprCap, window.devicePixelRatio || 1));
    const wiped = this.renderer.resize(w, h, dpr);
    this.deep.resize(w, h, dpr);
    this.clampCam();
    // re-sizing a canvas wipes it to black: paint the picture back in the same breath, so it never shows
    if (wiped) this.repaint();
  }

  /** Draw the last frame again, now (nothing moves: no time passes). */
  private repaint() {
    if (!this.drawn) return;
    try {
      if (this.view === "deep") this.deep.render(this.world, 0, 0);
      else if (this.lastView) this.renderer.render(this.lastView.cam, this.lastView.ov, 0);
    } catch {
      /* the next frame will draw it */
    }
  }

  /** The first frame is up: let the page know (once per engine). */
  private firstFrame() {
    if (this.drawn) return;
    this.drawn = true;
    this.emit({ type: "ready" });
  }

  /** Graphics quality: "auto" picks for the device (and eases off if frames get heavy). */
  setQuality(id: QualityId) {
    setQuality(id);
    this.applyQuality();
  }

  get quality(): { picked: QualityId; level: QualityLevel } {
    return { picked: pickedQuality(), level: Q.id };
  }

  /** The live graphics config (handy when tuning from devtools). */
  get qualityConfig() {
    return Q;
  }

  private applyQuality() {
    this.heavyT = 0;
    this.renderer.restyle();
    this.resize(this.w, this.h);
  }

  on(fn: (e: UIEvent) => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(e: UIEvent) {
    this.listeners.forEach((fn) => fn(e));
  }

  /* ----------------------------- loop ----------------------------- */

  private frame(dt: number) {
    const w = this.world;
    this.keyboardPan(dt);
    this.updateCamera(dt);
    const v = this.renderer.viewRect(this.cam);
    w.view = v;
    // zoomed far out: thin the decorative particles (full detail from zoom 0.5 in; at most a fifth at the furthest)
    w.particles.zoomDetail = Math.max(0.2, Math.min(1, (this.cam.zoom / 0.5) ** 2));
    w.camX = this.cam.x;
    w.camY = this.cam.y;

    if (this.carried) {
      // a held dino wiggles where the pointer is
      this.carried.state = "carried";
      this.carried.stateT += dt;
    }
    // a long frame is split into even sub-steps so the sim stays in real time without huge jumps
    const t0 = performance.now();
    const steps = Math.max(1, Math.ceil(dt / MAX_SIM_STEP - 1e-6));
    for (let i = 0; i < steps; i++) w.update(dt / steps);
    // the war trikes come by themselves, once, as soon as there's a war chariot to put them on
    if (!w.flags.has("warTrikes") && w.colony.chariots.length) this.bringWarTrikes();
    // …and once: six ironhide war trikes, each with a person (a save that had them before gets topped up to six)
    if (!w.flags.has("warTrikes2") && w.colony.chariots.length) {
      w.flags.add("warTrikes2");
      w.toast("🦏", topUpWarTrikes(w));
    }
    warTrikesTick(w, dt);
    this.perf.sim = this.perf.sim * 0.9 + (performance.now() - t0) * 0.1;
    this.drainEvents();
    this.musicT -= dt;
    if (this.musicT <= 0) {
      this.musicT = 0.25;
      this.audio.setMusicMood(musicMood(w));
    }

    this.shake.t = Math.max(0, this.shake.t - dt);
    // shake: a smooth rumble that dies away (never a jitter), the same size on screen at any zoom, and capped
    const ease = Math.min(1, this.shake.t * 2);
    const sk = this.shake.t > 0 ? (Math.min(11, this.shake.amt) * ease * ease) / this.cam.zoom : 0;
    const st = performance.now() / 1000;
    const shakeX = (Math.sin(st * 43) * 0.6 + Math.sin(st * 71 + 1.3) * 0.4) * sk;
    const shakeY = (Math.sin(st * 37 + 2.1) * 0.6 + Math.sin(st * 59 + 0.4) * 0.4) * sk;
    this.punch *= Math.pow(0.004, dt);
    this.flash.a = Math.max(0, this.flash.a - dt * 2.5);
    const cursor = this.hover ? toolCursor(this.tool) : null;
    this.updateHoverHint(dt);
    if (this.marker) {
      this.marker.t += dt;
      if (this.marker.t > 1.6) this.marker = null;
    }
    this.selection = this.selection.filter((id) => w.creatureById(id)?.kind === "human");
    // the dive: fade to black, swap views, fade back in
    const DIVE = 0.55;
    let fade = 0;
    if (this.dive) {
      const dv = this.dive;
      dv.t += dt;
      if (dv.t >= DIVE && !dv.switched) {
        dv.switched = true;
        this.view = dv.to;
        if (dv.to === "deep") this.deep.enter(w.mine);
        this.emit({ type: "view" });
      }
      fade = dv.t < DIVE ? dv.t / DIVE : Math.max(0, 1 - (dv.t - DIVE) / DIVE);
      if (dv.t >= DIVE * 2) this.dive = null;
    }
    this.mineSounds();
    // the supervolcano: swing round to watch the mountain go up
    const ex = w.extinction;
    if (ex.cause === "supervolcano" && ex.phase === "impact" && ex.t < 0.1 && !this.svCam) {
      this.svCam = true;
      this.flyTo(ex.x, ex.y - 260, 0.3);
    } else if (ex.phase !== "impact") this.svCam = false;
    if (this.view === "deep") {
      this.deep.update(dt);
      const r0 = performance.now();
      this.deep.render(w, dt, fade);
      this.firstFrame();
      this.perf.render = this.perf.render * 0.9 + (performance.now() - r0) * 0.1;
      this.deepAudio(dt);
      this.tickSave(dt);
      return;
    }
    const viewCam = this.punch > 0.0005 ? { x: this.cam.x, y: this.cam.y, zoom: this.cam.zoom * (1 + this.punch) } : this.cam;
    const viewOv: Overlay = {
      selectedId: this.selectedId,
      followId: this.followId,
      selection: this.selection,
      box: this.box,
      boxClear: this.boxForClear,
      clearMode: this.clearAreaMode,
      wallEdit: this.wallEditView(),
      hint: this.hoverHint,
      hoverItem: this.hoverItem,
      marker: this.marker,
      inspect: this.inspectRef,
      buildPreview: this.tool.id === "build" && this.hover ? { x: this.hover.x, y: this.hover.y, build: this.tool.build } : null,
      movePreview: this.moveAim && this.hover ? { x: this.hover.x, y: this.hover.y, ref: this.moveAim } : null,
      hover: cursor && this.hover ? { ...this.hover, ...cursor } : null,
      shakeX,
      shakeY,
      flash: this.flash.a,
      flashColor: this.flash.color,
    };
    this.renderer.render(viewCam, viewOv, dt);
    this.lastView = { cam: viewCam, ov: viewOv };
    this.firstFrame();
    if (fade > 0) this.deep.renderer.fade(fade);
    this.perf.render = this.renderer.cost;

    // adaptive quality: fewer cosmetic particles if frames get heavy
    const cost = this.renderer.cost;
    w.particles.budget = (cost > 22 ? 0.35 : cost > 14 ? 0.65 : 1) * Math.min(1, Q.particles);
    // …and on Auto, if drawing stays slow for a few seconds, drop to the next preset down
    // (only judged in close and middle views: zoomed right out, the cost is the sheer number of things
    // in view, and a lower preset wouldn't buy it back)
    this.heavyT = cost > 23 && this.cam.zoom >= 0.6 ? this.heavyT + dt : Math.max(0, this.heavyT - dt * 2);
    if (this.heavyT > 5 && stepQualityDown()) {
      this.applyQuality();
      this.emit({ type: "quality" });
    }

    // ambience + listener
    this.audio.listener = { x: this.cam.x, y: this.cam.y, zoom: this.cam.zoom, span: this.w / 2 / this.cam.zoom };
    this.bedT -= dt;
    if (this.bedT <= 0) {
      this.bedT = 0.25;
      // (the nearer of the two volcanoes that's awake)
      const vd = Math.min(...w.volcanoes.filter((v) => v.active).map((v) => Math.hypot(v.x - this.cam.x, v.y - this.cam.y)), 1e9);
      this.audio.updateBeds({
        rain: w.weather.rain,
        wind: w.weather.wind,
        water: Math.min(1, this.renderer.waterInView * 2),
        fire: this.renderer.fireInView + w.campfires.filter((f) => f.lit && Math.hypot(f.x - this.cam.x, f.y - this.cam.y) < 600).length * 2,
        night: Math.max(0, 0.7 - w.daylight) * (1 - w.weather.rain),
        day: w.daylight,
        volcano: Math.max(0, 1 - vd / 3000),
      }, 0.25);
    }

    this.tickSave(dt);
  }

  private tickSave(dt: number) {
    this.saveT += dt;
    if (this.saveT > AUTOSAVE_S) {
      this.saveT = 0;
      // one serialization feeds both the local save and the "latest" saved-games slot
      this.save(true);
      void putSlot(this.makeSlot("latest"));
    }
    this.fpsAcc.n++;
    this.fpsAcc.t += dt;
    if (this.fpsAcc.t > 1) {
      this.fpsAcc.fps = Math.round(this.fpsAcc.n / this.fpsAcc.t);
      this.fpsAcc.n = 0;
      this.fpsAcc.t = 0;
    }
  }

  private drainEvents() {
    const w = this.world;
    for (const e of w.events) {
      switch (e.type) {
        case "sfx":
          this.audio.play(e.sound, e.x, e.y, e.vol, e.pitch);
          break;
        case "shake":
          this.shake.amt = Math.max(this.shake.t > 0 ? this.shake.amt : 0, e.amount);
          this.shake.t = Math.max(this.shake.t, e.time);
          // the big ones (eruptions, impacts, a dragon landing) also push the camera in for a beat
          if (e.amount >= 8) this.punch = Math.max(this.punch, Math.min(0.04, e.amount * 0.0022));
          break;
        case "flash":
          this.flash.a = Math.max(this.flash.a, e.amount);
          this.flash.color = e.color;
          break;
        case "toast":
          this.emit(e);
          break;
        case "discover":
          this.audio.play("sticker", 0, 0, 0.7);
          this.emit(e);
          break;
        case "unlock":
          this.emit(e);
          break;
        case "hatched":
          this.emit({ type: "hatchScene", dragon: e.dragon });
          break;
        case "removed":
          if (this.selectedId === e.id) {
            this.selectedId = 0;
            this.emit({ type: "select" });
          }
          if (this.followId === e.id) this.followId = 0;
          if (this.carried?.id === e.id) this.carried = null;
          break;
      }
    }
    w.events.length = 0;
  }

  /* ----------------------------- camera ----------------------------- */

  private updateCamera(dt: number) {
    const cam = this.cam;
    if (this.followId) {
      const d = this.world.dinoById(this.followId) ?? this.world.humans.find((h) => h.id === this.followId) ?? this.world.dragons.anyById(this.followId) ?? null;
      if (!d) this.followId = 0;
      else {
        // ease toward a point a little ahead of where it's heading: the subject stays framed with room to move into
        const ld = this.lead;
        if (ld.id !== d.id) {
          ld.id = d.id;
          ld.px = d.x;
          ld.py = d.y;
          ld.x = ld.y = 0;
        }
        const inv = 1 / Math.max(0.001, dt);
        const sm = 1 - Math.exp(-dt * 2.5);
        ld.x += (Math.max(-260, Math.min(260, (d.x - ld.px) * inv)) - ld.x) * sm;
        ld.y += (Math.max(-260, Math.min(260, (d.y - ld.py) * inv)) - ld.y) * sm;
        ld.px = d.x;
        ld.py = d.y;
        const k = 1 - Math.exp(-dt * 4.2);
        const ty = d.y - d.z - (d.kind === "dino" ? sizeOf(d) * 0.3 : d.kind === "dragon" ? 30 : 14);
        cam.x += (d.x + ld.x * 0.45 - cam.x) * k;
        cam.y += (ty + ld.y * 0.45 - cam.y) * k;
      }
    } else if (this.fly) {
      const f = this.fly;
      f.t += dt;
      const k = easeInOut(Math.min(1, f.t / f.dur));
      cam.x = f.fx + (f.x - f.fx) * k;
      cam.y = f.fy + (f.y - f.fy) * k;
      // a long trip pulls back in the middle, so you see where you're going
      cam.zoom = Math.exp(Math.log(f.fz) + (Math.log(f.zoom) - Math.log(f.fz)) * k) * (1 - f.dip * Math.sin(Math.PI * k));
      if (f.t >= f.dur) this.fly = null;
    } else if (!this.ptrs.size && (Math.abs(this.vel.x) > 1 || Math.abs(this.vel.y) > 1)) {
      // pan inertia
      cam.x -= (this.vel.x * dt) / cam.zoom;
      cam.y -= (this.vel.y * dt) / cam.zoom;
      const f = Math.pow(0.01, dt);
      this.vel.x *= f;
      this.vel.y *= f;
    }
    if (this.wheelZoom) {
      const wheel = this.wheelZoom;
      wheel.target = Math.max(Math.max(MIN_ZOOM, Math.min(this.w / WORLD_W, this.h / WORLD_H) * 0.9), Math.min(MAX_ZOOM, wheel.target));
      const blend = 1 - Math.exp(-dt * 14);
      const next = this.cam.zoom * Math.exp(Math.log(wheel.target / this.cam.zoom) * blend);
      this.zoomBy(next / this.cam.zoom, wheel.x, wheel.y, true);
      if (Math.abs(Math.log(wheel.target / this.cam.zoom)) < 0.002) {
        this.zoomBy(wheel.target / this.cam.zoom, wheel.x, wheel.y, true);
        this.wheelZoom = null;
      }
    }
    this.clampCam();
  }

  private clampCam() {
    const cam = this.cam;
    const minZ = Math.max(MIN_ZOOM, Math.min(this.w / WORLD_W, this.h / WORLD_H) * 0.9);
    cam.zoom = Math.max(minZ, Math.min(MAX_ZOOM, cam.zoom));
    const hw = this.w / 2 / cam.zoom;
    const hh = this.h / 2 / cam.zoom;
    const m = 200;
    cam.x = hw * 2 > WORLD_W + m * 2 ? WORLD_W / 2 : Math.max(hw - m, Math.min(WORLD_W - hw + m, cam.x));
    cam.y = hh * 2 > WORLD_H + m * 2 ? WORLD_H / 2 : Math.max(hh - m - 200, Math.min(WORLD_H - hh + m, cam.y));
  }

  flyTo(x: number, y: number, zoom = this.cam.zoom) {
    this.followId = 0;
    this.wheelZoom = null;
    const cam = this.cam;
    // how far, in screens: a hop next door is quick, a trip across the map takes its time and pulls back
    const screens = Math.hypot(x - cam.x, y - cam.y) / Math.max(1, this.w / cam.zoom);
    const dz = Math.abs(Math.log(zoom / cam.zoom));
    const dur = Math.max(0.35, Math.min(1.5, 0.4 + screens * 0.22 + dz * 0.35));
    this.fly = { x, y, zoom, t: 0, fx: cam.x, fy: cam.y, fz: cam.zoom, dur, dip: Math.max(0, Math.min(0.32, (screens - 1.2) * 0.09)) };
    this.vel.x = this.vel.y = 0;
  }

  /** Zoom by a factor about the middle of the screen, eased (the +/- buttons and keys). */
  zoomSmooth(f: number) {
    const base = this.wheelZoom?.target ?? this.cam.zoom;
    const minZ = Math.max(MIN_ZOOM, Math.min(this.w / WORLD_W, this.h / WORLD_H) * 0.9);
    this.fly = null;
    this.wheelZoom = { target: Math.max(minZ, Math.min(MAX_ZOOM, base * f)), x: this.w / 2, y: this.h / 2 };
  }

  goHome() {
    this.flyTo(HOME.x, HOME.y, HOME.zoom);
  }

  /** Remember where the player is looking (this world only), so a page refresh comes back to the same spot. */
  saveCam() {
    // (not till the saved spot has been read back: the camera starts out at home)
    if (!this.camReady) return;
    try {
      localStorage.setItem(CAM_KEY, JSON.stringify({ seed: this.world.seed, x: Math.round(this.cam.x), y: Math.round(this.cam.y), zoom: this.cam.zoom }));
    } catch {
      /* storage full or blocked: it just opens at home */
    }
  }

  /** Back to where the player was last looking in this world (after a refresh). False = nothing saved for it. */
  restoreCam() {
    this.camReady = true;
    try {
      const c = JSON.parse(localStorage.getItem(CAM_KEY) ?? "null") as { seed?: number; x?: number; y?: number; zoom?: number } | null;
      if (!c || c.seed !== this.world.seed || !Number.isFinite(c.x) || !Number.isFinite(c.y) || !Number.isFinite(c.zoom)) return false;
      this.cam = { ...this.cam, x: c.x as number, y: c.y as number, zoom: c.zoom as number };
      this.clampCam();
      return true;
    } catch {
      return false;
    }
  }

  zoomBy(f: number, sx = this.w / 2, sy = this.h / 2, fromWheel = false) {
    if (!fromWheel) this.wheelZoom = null;
    const before = this.renderer.toWorld(this.cam, sx, sy);
    this.cam.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.cam.zoom * f));
    this.clampCam();
    const after = this.renderer.toWorld(this.cam, sx, sy);
    if (!this.followId) {
      this.cam.x += before.x - after.x;
      this.cam.y += before.y - after.y;
    }
    this.fly = null;
    this.clampCam();
  }

  follow(id: number) {
    this.followId = id;
    this.fly = null;
  }

  /* ----------------------------- picking ----------------------------- */

  private pickDino(x: number, y: number): Dino | null {
    let best: Dino | null = null;
    let bestY = -Infinity;
    for (const d of this.world.dinos) {
      if (d.under) continue;
      const L = sizeOf(d);
      const def = sp(d.species);
      const cy = d.y - d.z - L * (def.plan === "sauropod" ? 0.35 : def.move === "fly" && d.z > 4 ? 0 : 0.22);
      const rx = Math.max(20, L * (def.move === "fly" && d.z > 4 ? 0.7 : 0.5));
      const ry = Math.max(20, L * (def.plan === "sauropod" ? 0.5 : 0.32));
      const k = ((x - d.x) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (k < 1 && d.y > bestY) {
        bestY = d.y;
        best = d;
      }
    }
    return best;
  }

  private pickBrute(x: number, y: number): Brute | null {
    let best: Brute | null = null;
    let bd = 24;
    for (const b of this.world.rivals.brutes) {
      // a Tree Person hidden in the leaves can't be picked out (that's the point)
      if (b.hidden) continue;
      const d = Math.hypot(b.x - x, b.y - b.z - 18 - y);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }

  private pickDragon(x: number, y: number): Dragon | null {
    for (const dr of this.world.dragons.owned) if (Math.hypot(dr.x - x, dr.y - dr.z - 20 - y) < 30 + 50 * (0.38 + 0.62 * (dr.growth ?? 0))) return dr;
    for (const dr of this.world.dragons.list) if (Math.hypot(dr.x - x, dr.y - dr.z - 20 - y) < 90) return dr;
    return null;
  }

  private pickNest(x: number, y: number): DragonNest | null {
    return this.world.dragons.nests.find((n) => Math.abs(n.x - x) < 52 && Math.abs(n.y - y) < 26) ?? null;
  }

  private pickDragonEgg(x: number, y: number): DragonEgg | null {
    return this.world.dragons.eggs.find((e) => (e.at === "ground" || e.at === "camp") && Math.hypot(e.x - x, e.y - 8 - y) < 16) ?? null;
  }

  /* ----------------------------- dragons ----------------------------- */

  /** a dragon order waiting for the player to tap where/what */
  dragonAim: { id: number; kind: DragonCmdKind; pts: { x: number; y: number }[] } | null = null;
  /** the egg being looked at */
  selectedEgg = 0;

  selectedDragon() {
    return this.world.dragons.owned.find((d) => d.id === this.selectedId) ?? null;
  }

  /** A command button: orders that need a spot / target wait for the next tap. */
  dragonCommand(kind: DragonCmdKind) {
    const dr = this.selectedDragon();
    if (!dr) return;
    const def = DRAGON_COMMANDS.find((c) => c.id === kind)!;
    if (def.aim) {
      const old = dr.cmd ?? null;
      const oldPost = dr.post;
      const pre = commandDragon(this.world, dr, kind, { x: dr.x, y: dr.y, pts: kind === "route" ? [{ x: 0, y: 0 }, { x: 1, y: 1 }] : undefined });
      // only check it *could* obey (keep doing what it was doing); the real order comes with the tap
      dr.cmd = old;
      dr.post = oldPost;
      if (pre) {
        this.world.toast("🐉", pre, dr.x, dr.y);
        return;
      }
      this.dragonAim = { id: dr.id, kind, pts: [] };
      this.world.toast(def.icon, kind === "route" ? "Tap up to 5 waypoints, then press Fly route." : kind === "attack" ? `Tap the creature ${dr.name} should attack.` : kind === "volcano" ? `Tap the Neanderthal ${dr.name} should carry off to the volcano.` : `Tap where ${dr.name} should ${def.name.toLowerCase()}.`);
    } else {
      const why = commandDragon(this.world, dr, kind);
      if (why) this.world.toast("🐉", why, dr.x, dr.y);
    }
    this.emit({ type: "select" });
  }

  /** Route mode: fly the waypoints tapped so far. */
  finishRoute() {
    const aim = this.dragonAim;
    const dr = aim ? this.world.dragons.owned.find((d) => d.id === aim.id) : null;
    this.dragonAim = null;
    if (!dr || !aim) return;
    const why = commandDragon(this.world, dr, "route", { pts: aim.pts });
    if (why) this.world.toast("🐉", why, dr.x, dr.y);
    this.emit({ type: "select" });
  }

  cancelDragonAim() {
    this.dragonAim = null;
    this.emit({ type: "select" });
  }

  /** The tap that completes an aimed dragon order. */
  private aimTap(x: number, y: number) {
    const w = this.world;
    const aim = this.dragonAim!;
    const dr = w.dragons.owned.find((d) => d.id === aim.id);
    if (!dr) {
      this.dragonAim = null;
      return;
    }
    if (aim.kind === "route") {
      aim.pts.push({ x, y });
      w.particles.spawn(P.Ring, x, y, { size: 8, max: 0.8, color: "rgba(160,255,190,0.9)" });
      if (aim.pts.length >= 5) this.finishRoute();
      this.emit({ type: "select" });
      return;
    }
    let target: number | undefined;
    if (aim.kind === "attack") {
      const d = this.pickDino(x, y);
      const foe = (d && !d.owner ? d : null) ?? this.pickBrute(x, y) ?? w.dragons.list.find((o) => Math.hypot(o.x - x, o.y - o.z - 20 - y) < 90) ?? null;
      if (!foe) {
        w.toast("🐉", "Tap a wild creature, a raider or a Neanderthal to attack.");
        return;
      }
      target = foe.id;
    }
    if (aim.kind === "volcano") {
      const b = this.pickBrute(x, y);
      if (!b || b.weapon === "catapult") {
        w.toast("🌋", "Tap a Neanderthal to carry off to the volcano.");
        return;
      }
      target = b.id;
    }
    this.dragonAim = null;
    const why = commandDragon(w, dr, aim.kind, { x, y, target });
    if (why) w.toast("🐉", why, dr.x, dr.y);
    else {
      w.particles.spawn(P.Ring, x, y, { size: 10, max: 0.9, color: aim.kind === "fire" ? "rgba(255,140,60,0.95)" : "rgba(160,255,190,0.9)" });
      this.audio.play("pop", 0, 0, 0.5);
    }
    this.emit({ type: "select" });
  }

  setDragonAuto(id: number, on: boolean) {
    const dr = this.world.dragons.owned.find((d) => d.id === id);
    if (!dr) return;
    dr.auto = on;
    if (on && dr.cmd && !dr.cmd.auto) dr.cmd = null;
    this.emit({ type: "select" });
  }

  bondDragonRider(dragonId: number, humanId: number) {
    const w = this.world;
    const dr = w.dragons.owned.find((d) => d.id === dragonId);
    const h = w.humans.find((x) => x.id === humanId);
    if (!dr || !h) return;
    const why = bondDragon(w, dr, h);
    if (why) w.toast("🐉", why, dr.x, dr.y);
    this.emit({ type: "select" });
  }

  unbondDragonRider(dragonId: number) {
    const dr = this.world.dragons.owned.find((d) => d.id === dragonId);
    if (!dr) return;
    unbondDragon(this.world, dr);
    this.emit({ type: "select" });
  }

  /** The rider hops off (on the ground) / the dragon lands first. */
  dragonDismount(dragonId: number) {
    const w = this.world;
    const dr = w.dragons.owned.find((d) => d.id === dragonId);
    const h = dr?.rider ? w.humans.find((x) => x.id === dr.rider) : null;
    if (!dr || !h) return;
    const post = dr.post;
    if (dr.z > 6) commandDragon(w, dr, "land");
    else dismountDragon(w, h);
    dr.post = post;
    this.emit({ type: "select" });
  }

  selectEgg(id: number) {
    this.selectedEgg = id;
    this.emit({ type: "select" });
  }

  private pickHuman(x: number, y: number): Human | null {
    let best: Human | null = null;
    let bd = 20;
    for (const h of this.world.humans) {
      if (this.renderer.hidden(h)) continue;
      const d = Math.hypot(h.x - x, h.y - h.z - (h.state === "down" ? 4 : 12) - y);
      if (d < bd) {
        bd = d;
        best = h;
      }
    }
    return best;
  }

  /* ----------------------------- input ----------------------------- */

  private onDown = (e: PointerEvent) => {
    this.audio.unlock();
    this.wheelZoom = null;
    this.canvas.setPointerCapture?.(e.pointerId);
    const { x: sx, y: sy } = this.local(e);
    if (this.view === "deep") {
      this.deep.down(e.pointerId, sx, sy, e.pointerType);
      return;
    }
    const wp = this.renderer.toWorld(this.cam, sx, sy);
    if (this.moveAim?.kind === "wall" || this.moveAim?.kind === "farm" || this.moveAim?.kind === "tower") {
      const ref = this.moveAim;
      const wl = ref.kind === "wall" ? this.world.tribe.walls.find((v) => v.id === ref.id) : null;
      const farm = ref.kind === "farm" ? this.world.tribe.farms.find((v) => v.id === ref.id) : null;
      const tw = ref.kind === "tower" ? this.world.tribe.towers.find((v) => v.id === ref.id) : null;
      if (wl && Math.hypot(wp.x - (wl.tx + 0.5) * TILE, wp.y - (wl.ty + 0.5) * TILE) < TILE || farm && Math.hypot(wp.x - farm.x, wp.y - farm.y) < 44 || tw && Math.abs(wp.x - tw.x) < TILE * 1.2 && wp.y > tw.y - 110 && wp.y < tw.y + 10) this.moveDrag = e.pointerId;
    }
    // a second finger while a box is being dragged: it's a pinch, not a box (the box is dropped, the mode stays on)
    if (this.box && this.boxPtr !== e.pointerId) {
      this.box = null;
      this.boxForClear = false;
      this.boxPtr = null;
    } else if (this.wallDrag && this.wallDrag.ptr !== e.pointerId) {
      // a second finger mid wall-drag: a pinch (the pieces stay where they were)
      this.wallDrag = null;
    } else if (this.wallEditMode && this.tool.id === "hand" && this.ptrs.size === 0 && !(e.shiftKey && e.pointerType === "mouse") && this.wallUnder(wp.x, wp.y)) {
      // ✏️ wall edit: press on a piece (a tap toggles it, a drag moves the picked group)
      const wl = this.wallUnder(wp.x, wp.y)!;
      this.wallDrag = { ptr: e.pointerId, id: wl.id, sx, sy, fromTx: Math.floor(wp.x / TILE), fromTy: Math.floor(wp.y / TILE), rawX: 0, rawY: 0, dtx: 0, dty: 0, fits: [], moved: false };
      const now = performance.now();
      this.ptrs.set(e.pointerId, { x: sx, y: sy, sx, sy, t: now, lastMoveAt: now, pointerType: e.pointerType, moved: false, grab: null });
      this.vel.x = this.vel.y = 0;
      return;
    } else if ((e.shiftKey && e.pointerType === "mouse" || ((this.groupSelectMode || this.clearAreaMode) && !this.wallEditMode)) && this.tool.id === "hand" && this.ptrs.size === 0) {
      // shift-drag draws a box to select people (or, in 🪓 Clear area mode, marks the box to clear; in wall edit, picks walls)
      this.box = { x0: sx, y0: sy, x1: sx, y1: sy };
      this.boxForClear = this.clearAreaMode;
      this.boxPtr = e.pointerId;
      this.canvas.setPointerCapture?.(e.pointerId);
      const now = performance.now();
      this.ptrs.set(e.pointerId, { x: sx, y: sy, sx, sy, t: now, lastMoveAt: now, pointerType: e.pointerType, moved: false, grab: null });
      return;
    }
    const grab = this.moveDrag === e.pointerId ? null : this.tool.id === "hand" && this.ptrs.size === 0 && !this.selection.length ? this.pickDino(wp.x, wp.y) : null;
    const now = performance.now();
    this.ptrs.set(e.pointerId, { x: sx, y: sy, sx, sy, t: now, lastMoveAt: now, pointerType: e.pointerType, moved: false, grab });
    this.vel.x = this.vel.y = 0;
    this.fly = null;
    if (this.ptrs.size === 2) {
      const [a, b] = Array.from(this.ptrs.values());
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.cam.zoom, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
      this.cancelHold();
      return;
    }
    if (grab) {
      window.clearTimeout(this.holdTimer);
      this.holdTimer = window.setTimeout(() => {
        const p = this.ptrs.get(e.pointerId);
        if (p && !p.moved && p.grab) this.lift(p.grab);
      }, 380);
    }
    // brush tools paint straight away
    if (TOOL_BY_ID[this.tool.id].brush && this.tool.id !== "hand") {
      if (this.tool.id === "build" && this.tool.build === "boneTorch") this.world.trails.lastTorch = 0;
      this.lastPaint = { x: wp.x, y: wp.y };
      if (applyTool(this.world, this.tool, wp.x, wp.y, false)) this.audio.play("click", 0, 0, 0.3);
    }
  };

  private onMove = (e: PointerEvent) => {
    const { x: sx, y: sy } = this.local(e);
    if (this.view === "deep") {
      this.deep.move(e.pointerId, sx, sy, e.pointerType === "mouse");
      return;
    }
    if (e.pointerType === "mouse") this.hover = this.renderer.toWorld(this.cam, sx, sy);
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    if (this.box && this.boxPtr === e.pointerId) {
      this.box.x1 = sx;
      this.box.y1 = sy;
      return;
    }
    if (this.wallEditMode && this.wallDragMove(e.pointerId, sx, sy)) return;
    const dx = sx - p.x;
    const dy = sy - p.y;
    const now = performance.now();
    const moveDt = Math.max(1 / 240, Math.min(0.1, (now - p.lastMoveAt) / 1000));
    p.x = sx;
    p.y = sy;
    p.lastMoveAt = now;
    if (Math.hypot(sx - p.sx, sy - p.sy) > 7) p.moved = true;

    if (this.pinch && this.ptrs.size >= 2) {
      const [a, b] = Array.from(this.ptrs.values());
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      const before = this.renderer.toWorld(this.cam, cx, cy);
      this.cam.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.pinch.zoom * (d / Math.max(1, this.pinch.d))));
      this.clampCam();
      const after = this.renderer.toWorld(this.cam, cx, cy);
      this.cam.x += before.x - after.x - (cx - this.pinch.cx) / this.cam.zoom;
      this.cam.y += before.y - after.y - (cy - this.pinch.cy) / this.cam.zoom;
      this.pinch.cx = cx;
      this.pinch.cy = cy;
      this.followId = 0;
      this.clampCam();
      return;
    }

    const wp = this.renderer.toWorld(this.cam, sx, sy);
    if (this.moveDrag === e.pointerId) { this.hover = wp; p.x = sx; p.y = sy; if (Math.hypot(sx - p.sx, sy - p.sy) > 7) p.moved = true; return; }
    if (this.carried) {
      const d = this.carried;
      d.x = wp.x;
      d.y = wp.y + 30;
      d.z = 30;
      if (Math.abs(dx) > 1) d.dir = dx > 0 ? 1 : -1;
      return;
    }
    if (p.grab && p.moved && performance.now() - p.t < 450 && !this.carried) {
      this.lift(p.grab);
      return;
    }
    if (!p.moved) return;
    this.cancelHold();
    const brush = TOOL_BY_ID[this.tool.id].brush && this.tool.id !== "hand";
    if (brush) {
      // paint along the stroke with spacing
      const spacing = this.tool.id === "plant" ? 36 : 22;
      if (Math.hypot(wp.x - this.lastPaint.x, wp.y - this.lastPaint.y) > spacing / Math.max(0.6, this.cam.zoom)) {
        this.lastPaint = { x: wp.x, y: wp.y };
        applyTool(this.world, this.tool, wp.x, wp.y, true);
      }
      return;
    }
    this.followId = 0;
    this.cam.x -= dx / this.cam.zoom;
    this.cam.y -= dy / this.cam.zoom;
    if (e.pointerType === "mouse") this.vel.x = this.vel.y = 0;
    else {
      const vx = Math.max(-520, Math.min(520, dx / moveDt));
      const vy = Math.max(-520, Math.min(520, dy / moveDt));
      this.vel.x = vx * 0.25 + this.vel.x * 0.75;
      this.vel.y = vy * 0.25 + this.vel.y * 0.75;
    }
    this.clampCam();
  };

  private onUp = (e: PointerEvent) => {
    if (this.view === "deep") {
      if (this.deep.up(e.pointerId, e.type === "pointercancel")) {
        this.audio.play("click", 0, 0, 0.3);
        if (this.deep.lastWhy) {
          this.world.toast("⛏️", this.deep.lastWhy);
          this.deep.lastWhy = null;
        }
        this.emit({ type: "select" });
      }
      return;
    }
    const p = this.ptrs.get(e.pointerId);
    this.ptrs.delete(e.pointerId);
    this.cancelHold();
    if (p && (e.type === "pointercancel" || performance.now() - p.lastMoveAt > 100 || p.pointerType === "mouse")) {
      this.vel.x = this.vel.y = 0;
    }
    if (this.box && this.boxPtr === e.pointerId) {
      const b = this.box;
      this.box = null;
      this.boxPtr = null;
      // the browser took the touch (a scroll / system gesture): nothing was meant, keep the mode for another try
      if (e.type === "pointercancel") {
        this.boxForClear = false;
        this.emit({ type: "select" });
        return;
      }
      if (this.boxForClear) {
        this.boxForClear = false;
        if (Math.abs(b.x1 - b.x0) > 8 || Math.abs(b.y1 - b.y0) > 8) {
          const a = this.renderer.toWorld(this.cam, Math.min(b.x0, b.x1), Math.min(b.y0, b.y1));
          const c = this.renderer.toWorld(this.cam, Math.max(b.x0, b.x1), Math.max(b.y0, b.y1));
          this.clearArea({ x0: a.x, y0: a.y, x1: c.x, y1: c.y });
        }
        return;
      }
      if (this.wallEditMode) {
        // shift-drag in wall edit: add every piece inside the box to the picked group
        const a = this.renderer.toWorld(this.cam, Math.min(b.x0, b.x1), Math.min(b.y0, b.y1));
        const c = this.renderer.toWorld(this.cam, Math.max(b.x0, b.x1), Math.max(b.y0, b.y1));
        for (const wl of this.world.tribe.walls) {
          const x = (wl.tx + 0.5) * TILE;
          const y = (wl.ty + 0.5) * TILE;
          if (x > a.x && x < c.x && y > a.y && y < c.y) this.wallSel.add(wl.id);
        }
        this.emit({ type: "select" });
        return;
      }
      if (Math.abs(b.x1 - b.x0) > 8 || Math.abs(b.y1 - b.y0) > 8) {
        const a = this.renderer.toWorld(this.cam, Math.min(b.x0, b.x1), Math.min(b.y0, b.y1));
        const c = this.renderer.toWorld(this.cam, Math.max(b.x0, b.x1), Math.max(b.y0, b.y1));
        const ids = this.world.humans.filter((h) => !h.stranger && !h.under && h.x > a.x && h.x < c.x && h.y - 12 > a.y && h.y - 12 < c.y).map((h) => h.id);
        this.groupSelectMode = false;
        this.selectPeople(e.ctrlKey || e.metaKey || this.addMode ? Array.from(new Set([...this.selection, ...ids])) : ids);
        return;
      }
      if (p) {
        // a shift-click: add / remove one person
        const wp = this.renderer.toWorld(this.cam, p.sx, p.sy);
        const h = this.pickHuman(wp.x, wp.y);
        if (h) this.toggleSelect(h.id);
        return;
      }
    }
    if (this.wallDrag && this.wallDrag.ptr === e.pointerId) {
      // ✏️ wall edit: a tap toggles the piece, a drag drops the picked group (a cancelled touch does nothing)
      const d = this.wallDrag;
      if (e.type === "pointercancel") this.wallDrag = null;
      else if (!d.moved) {
        this.wallDrag = null;
        this.toggleWallPiece(d.id);
      } else this.wallDrop();
      return;
    }
    if (this.ptrs.size < 2) this.pinch = null;
    if (!p) return;
    if (this.moveDrag === e.pointerId) {
      this.moveDrag = null;
      if (e.type !== "pointercancel" && p.moved) {
        const wp = this.renderer.toWorld(this.cam, p.x, p.y);
        this.tap(wp.x, wp.y, p.x, p.y);
        return;
      }
    }
    if (this.carried) {
      this.drop();
      this.vel.x = this.vel.y = 0;
      return;
    }
    if (e.type === "pointercancel") return;
    const brushTool = TOOL_BY_ID[this.tool.id].brush && this.tool.id !== "hand";
    if (!p.moved && !brushTool && performance.now() - p.t < 600 && this.ptrs.size === 0) {
      const wp = this.renderer.toWorld(this.cam, p.sx, p.sy);
      this.tap(wp.x, wp.y, p.sx, p.sy);
    } else if (p.moved && TOOL_BY_ID[this.tool.id].brush && this.tool.id !== "hand") {
      this.vel.x = this.vel.y = 0;
    }
  };

  /** Where a stroke of the wall tools started (new pieces have ids from here on). */
  private strokeFrom = 0;
  private onStrokeStart = () => {
    this.strokeFrom = this.world.peekId();
  };
  /** A stroke of walls just drawn: join its loose ends onto the tower / wall / water's edge it nearly meets. */
  private onStrokeEnd = () => {
    if (this.view === "deep" || !this.strokeFrom) return;
    const w = this.world;
    const fresh = w.tribe.walls.filter((wl) => wl.id >= this.strokeFrom && wl.part !== "stairs");
    this.strokeFrom = 0;
    if (!fresh.length) return;
    const joins = connectWalls(w, fresh);
    const msg = joinMessage(joins);
    if (msg) w.toast("🧱", msg, (joins[0].tx + 0.5) * TILE, (joins[0].ty + 0.5) * TILE);
  };

  private onLeave = () => {
    this.hover = null;
    this.deep.leave();
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const { x, y } = this.local(e);
    const delta = Math.max(-240, Math.min(240, e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.h : 1)));
    if (this.view === "deep") {
      this.deep.wheel(delta, x, y, e.ctrlKey);
      return;
    }
    const base = this.wheelZoom?.target ?? this.cam.zoom;
    const minZ = Math.max(MIN_ZOOM, Math.min(this.w / WORLD_W, this.h / WORLD_H) * 0.9);
    this.wheelZoom = { target: Math.max(minZ, Math.min(MAX_ZOOM, base * Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.0015)))), x, y };
    this.fly = null;
  };

  private onKey = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (this.view === "deep") {
      if (this.deep.key(e.key.toLowerCase(), e.type === "keydown")) {
        e.preventDefault();
        this.emit({ type: "select" });
      }
      return;
    }
    if (e.type === "keyup") {
      this.keys.delete(e.key.toLowerCase());
      return;
    }
    const k = e.key.toLowerCase();
    // wall edit: Ctrl/⌘+Z undoes the last move
    if (this.wallEditMode && k === "z" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      this.undoWallMove();
      return;
    }
    // wall edit: R turns the picked pieces (Shift+R the other way)
    if (this.wallEditMode && k === "r" && !e.ctrlKey && !e.metaKey && this.wallSel.size) {
      e.preventDefault();
      this.rotateWallSelection(!e.shiftKey);
      return;
    }
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d"].includes(k)) {
      this.keys.add(k);
      this.followId = 0;
      e.preventDefault();
    } else if (k === "+" || k === "=") this.zoomSmooth(1.25);
    else if (k === "-" || k === "_") this.zoomSmooth(1 / 1.25);
    else if (k === "h") this.goHome();
    else if (k === "escape") {
      this.dragonAim = null;
      this.rideAim = 0;
      this.clearAim = 0;
      this.moveAim = null;
      this.selectedEgg = 0;
      this.orderFor = 0;
      this.groupSelectMode = false;
      this.clearAreaMode = false;
      this.box = null;
      this.boxPtr = null;
      // wall edit: Esc first cancels a drag in progress, then the selection, then leaves the mode
      if (this.wallEditMode && this.wallEscape()) {
        this.emit({ type: "select" });
        return;
      }
      this.tool = { ...this.tool, id: "hand" };
      this.select(0);
      this.selection = [];
      this.inspectRef = null;
      this.lastCmd = null;
      this.followId = 0;
      this.emit({ type: "select" });
    } else if (k === "f" && (this.selectedId || this.selection.length === 1)) this.follow(this.selectedId || this.selection[0]);
  };

  private keyboardPan(dt: number) {
    const kv = this.keyVel;
    if (!this.keys.size && Math.abs(kv.x) < 1 && Math.abs(kv.y) < 1) {
      kv.x = kv.y = 0;
      return;
    }
    const has = (a: string, b: string) => this.keys.has(a) || this.keys.has(b);
    const ax = (has("arrowright", "d") ? 1 : 0) - (has("arrowleft", "a") ? 1 : 0);
    const ay = (has("arrowdown", "s") ? 1 : 0) - (has("arrowup", "w") ? 1 : 0);
    // ease up to speed and glide to a stop (diagonals aren't faster)
    const n = Math.hypot(ax, ay) || 1;
    const k = 1 - Math.exp(-dt * (ax || ay ? 9 : 7));
    kv.x += ((ax / n) * 760 - kv.x) * k;
    kv.y += ((ay / n) * 760 - kv.y) * k;
    if (ax || ay) {
      this.fly = null;
      this.followId = 0;
    }
    this.cam.x += (kv.x * dt) / this.cam.zoom;
    this.cam.y += (kv.y * dt) / this.cam.zoom;
  }

  private local(e: { clientX: number; clientY: number }) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private bind() {
    const c = this.canvas;
    c.addEventListener("pointerdown", this.onDown);
    c.addEventListener("pointerdown", this.onStrokeStart);
    c.addEventListener("pointermove", this.onMove);
    c.addEventListener("pointerup", this.onUp);
    c.addEventListener("pointerup", this.onStrokeEnd);
    c.addEventListener("pointercancel", this.onUp);
    c.addEventListener("pointerleave", this.onLeave);
    c.addEventListener("wheel", this.onWheel, { passive: false });
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKey);
  }

  private unbind() {
    const c = this.canvas;
    c.removeEventListener("pointerdown", this.onDown);
    c.removeEventListener("pointerdown", this.onStrokeStart);
    c.removeEventListener("pointermove", this.onMove);
    c.removeEventListener("pointerup", this.onUp);
    c.removeEventListener("pointerup", this.onStrokeEnd);
    c.removeEventListener("pointercancel", this.onUp);
    c.removeEventListener("pointerleave", this.onLeave);
    c.removeEventListener("wheel", this.onWheel);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKey);
    window.clearTimeout(this.holdTimer);
  }

  private cancelHold() {
    window.clearTimeout(this.holdTimer);
  }

  /* ----------------------------- interactions ----------------------------- */

  private lift(d: Dino) {
    const def = sp(d.species);
    const p = Array.from(this.ptrs.values())[0];
    if (p) p.grab = null;
    if (!def.liftable) {
      emote(d, "💪", 1.5);
      this.toastOnce("heavy", "🏋️", `${def.nick} is WAY too heavy to lift!`);
      return;
    }
    this.carried = d;
    setState(d, "carried", d.x, d.y);
    d.z = 30;
    emote(d, isBaby(d) ? "😆" : "😲", 1.5);
    this.world.sfx(def.sound.kind, d.x, d.y, 0.6, def.sound.pitch * 1.3);
    this.selectedId = d.id;
    this.world.meet(d.species);
    this.emit({ type: "select" });
  }

  private drop() {
    const d = this.carried;
    this.carried = null;
    if (!d) return;
    const w = this.world;
    const def = sp(d.species);
    if (def.move === "fly") {
      d.z = 40;
      setState(d, "wander", d.x + (w.rng() - 0.5) * 300, d.y - 150);
      return;
    }
    if (!canStand(w, def, d.x, d.y)) {
      const tile = w.terrain.tileAt(d.x, d.y);
      if (isWaterTile(tile)) {
        w.particles.burst(P.Splash, d.x, d.y, 14, 80, { vz: 100, g: 220, size: 3, max: 0.8 });
        w.sfx("splash", d.x, d.y, 1);
      }
      const spot = findSpawnSpot(w, def, d.x, d.y, 80);
      if (spot) {
        d.x = spot.x;
        d.y = spot.y;
      }
    }
    d.z = 0;
    setState(d, "idle", d.x, d.y);
    d.think = 0.6;
    w.particles.burst(P.Dust, d.x, d.y, 8, 50, { size: 6 + sizeOf(d) / 15, max: 0.8, color: "rgba(190,170,130,0.6)" });
    w.sfx("thud", d.x, d.y, Math.min(1, 0.4 + sizeOf(d) / 150));
    emote(d, w.rng() < 0.5 ? "😵‍💫" : "😄", 1.4);
  }

  private tap(x: number, y: number, sx: number, sy: number) {
    const w = this.world;
    const now = performance.now();
    const dbl = now - this.lastTap.t < 320 && Math.hypot(sx - this.lastTap.x, sy - this.lastTap.y) < 24;
    this.lastTap = { t: now, x: sx, y: sy };

    if (this.orderFor) {
      const h = w.humans.find((o) => o.id === this.orderFor);
      this.orderFor = 0;
      if (h) {
        const d = this.pickDino(x, y);
        if (d) {
          h.order = { kind: "hunt", id: d.id };
          h.bubble = { text: `Get that ${sp(d.species).nick}!`, t: 2.5 };
          w.toast("🎯", `${h.name} is going after the ${sp(d.species).nick}!`);
        } else {
          h.order = { kind: "guard", x, y };
          h.bubble = { text: "I'll stand guard here!", t: 2.5 };
          w.particles.spawn(P.Ring, x, y, { size: 8, max: 0.8, color: "rgba(255,215,90,0.9)" });
        }
        h.think = 0;
        this.audio.play("pop", 0, 0, 0.5);
      }
      this.emit({ type: "select" });
      return;
    }
    if (this.dragonAim) {
      this.aimTap(x, y);
      return;
    }
    // ✏️ wall edit: taps on pieces are handled on press/release; a tap on open ground does nothing
    if (this.wallEditMode && this.tool.id === "hand") return;
    if (this.moveAim) {
      const ref = this.moveAim;
      const people = this.selectionHumans();
      const why = startMove(w, ref, x, y, people.length ? people : undefined);
      if (why) w.toast("🚚", why, x, y);
      else {
        this.moveAim = null;
        this.inspectRef = null;
        w.particles.spawn(P.Ring, x, y, { size: 22, max: 1, color: "rgba(255,215,90,0.95)" });
        this.audio.play("pop", 0, 0, 0.5);
      }
      this.emit({ type: "select" });
      return;
    }
    if (this.clearAim) {
      const d = w.dinoById(this.clearAim);
      this.clearAim = 0;
      if (d) {
        const why = commandClear(w, d, x, y);
        if (why) w.toast("🌳", why, x, y);
        else w.particles.spawn(P.Ring, x, y, { size: 20, max: 0.9, color: "rgba(140,220,120,0.9)" });
      }
      this.emit({ type: "select" });
      return;
    }
    if (this.rideAim) {
      const d = w.dinoById(this.rideAim);
      this.rideAim = 0;
      if (d) {
        const why = rideTeamTo(w, d, { x, y });
        if (why) w.toast("🏇", why, d.x, d.y);
        else w.particles.spawn(P.Ring, x, y, { size: 8, max: 0.8, color: "rgba(255,215,90,0.9)" });
      }
      this.emit({ type: "select" });
      return;
    }
    if (this.tool.id !== "hand") {
      const ok = applyTool(w, this.tool, x, y, false);
      if (ok) this.audio.play("click", 0, 0, 0.3);
      return;
    }

    const selectedWorkDino = w.dinoById(this.selectedId);
    const tappedPassenger = selectedWorkDino ? this.pickHuman(x, y) : null;
    // a big work dino selected + trees/shrubs tapped: clear the land there
    if (selectedWorkDino?.owner && !this.selection.length && !tappedPassenger && !this.pickDino(x, y) && canClear(selectedWorkDino) && !sites(w).some((s) => Math.hypot(s.x - x, s.y - y) < 56)) {
      let plant = false;
      w.plantHash.each(x, y, 26, () => {
        plant = true;
        return true;
      });
      if (plant) {
        const why = commandClear(w, selectedWorkDino, x, y);
        if (!why) {
          w.toast("🌳", `${selectedWorkDino.name}: clear the land here.`, x, y);
          w.particles.spawn(P.Ring, x, y, { size: 20, max: 0.9, color: "rgba(140,220,120,0.9)" });
          this.emit({ type: "select" });
          return;
        }
      }
    }
    if (selectedWorkDino?.owner && selectedWorkDino.work && selectedWorkDino.work.skills && !this.selection.length && (!this.pickDino(x, y) || tappedPassenger)) {
      const work = workOf(selectedWorkDino);
      const site = sites(w).find((s) => Math.hypot(s.x - x, s.y - y) < 56 && !s.locked);
      const mine = Math.hypot(w.camp.caveX - x, w.camp.caveY - y) < 75;
      const store = w.colony.buildings.find((b) => ["storage", "foodStore"].includes(b.kind) && b.built >= 1 && Math.hypot(b.x - x, b.y - y) < 64);
      const atPile = Math.hypot(w.camp.pileX - x, w.camp.pileY - y) < 75;
      let ordered = false;
      const passenger = tappedPassenger;
      const seatAvailable = !selectedWorkDino.rider || ((selectedWorkDino.species === "apato" || selectedWorkDino.species === "brachio") && (selectedWorkDino.passengers?.length ?? 0) < 2);
      if (passenger && seatAvailable && !passenger.riding && !passenger.child && (work.skills.riding ?? 0) >= 0.35) {
        const task = issue(w, [passenger], { kind: "ride", icon: "🏇", label: `Ride ${selectedWorkDino.name}`, x: selectedWorkDino.x, y: selectedWorkDino.y, target: selectedWorkDino.id });
        if (task) { work.boardUntil = w.elapsed + 30; ordered = true; }
      } else if (work.cargoN && (site || store || atPile)) ordered = commandDeliver(w, selectedWorkDino, site ? siteKey(site) : "", site?.sx ?? store?.x ?? w.camp.pileX, site?.sy ?? store?.y ?? w.camp.pileY);
      else if (!work.cargoN && (mine || store || atPile)) {
        const stock = mine ? w.mineLoads : w.camp.stock;
        const res = work.cargo && (stock[work.cargo] ?? 0) > 0 ? work.cargo : (Object.entries(stock).find(([, n]) => (n ?? 0) > 0)?.[0] as Resource | undefined);
        if (res) ordered = commandCollect(w, selectedWorkDino, mine ? "mine" : "stock", res, mine ? w.camp.caveX : store?.x ?? w.camp.pileX, mine ? w.camp.caveY : store?.y ?? w.camp.pileY);
      } else if ((work.skills.riding ?? 0) >= 0.35 && selectedWorkDino.rider) {
        const rider = w.humans.find((h) => h.id === selectedWorkDino.rider);
        if (rider) { go(rider, "walk", x, y); work.job = "travel"; work.targetX = x; work.targetY = y; work.manual = true; ordered = true; }
      } else if ((work.skills.riding ?? 0) >= 0.35) ordered = commandTravel(w, selectedWorkDino, x, y);
      if (ordered) { w.toast("🦕", `${selectedWorkDino.name}: ${work.job === "collect" ? "collect cargo" : work.job === "deliver" ? "deliver cargo" : "travel"}.`, x, y); this.emit({ type: "select" }); return; }
    }

    // people selected: the tap is an order (unless you tapped another person to pick them)
    if (this.selection.length) {
      const people = this.selectionHumans();
      const tappedDragon = this.pickDragon(x, y);
      const nest = this.pickNest(x, y);
      const picked = { dino: this.pickDino(x, y), human: this.pickHuman(x, y), dragon: tappedDragon?.owner ? null : tappedDragon, brute: this.pickBrute(x, y), nest: nest?.found ? nest : null, egg: this.pickDragonEgg(x, y)?.at === "ground" ? this.pickDragonEgg(x, y) : null };
      if (picked.human && !people.includes(picked.human) && !picked.human.captive && (this.addMode || condition(picked.human) === "healthy")) {
        if (this.addMode) this.toggleSelect(picked.human.id);
        else this.selectPeople([picked.human.id]);
        return;
      }
      if (picked.human && people.includes(picked.human) && !picked.dino) {
        // tapped someone already picked: just them
        if (people.length > 1) this.selectPeople([picked.human.id]);
        return;
      }
      const cmd = inferCommand(w, people, x, y, picked);
      if (cmd) this.runCommand(cmd, people, null);
      return;
    }

    const br = this.pickBrute(x, y);
    if (br?.orc) {
      // a tap sets it (and every orc close by) off on something daft (sim/orcAntics.ts)
      const fun = orcAntic(w, br);
      const about = w.flags.has("orcAnticTip") ? "" : " Fast hunting packs kill and eat people, animals and monks, and burn conquered homes and stores. Defeat a carrier or clear prison guards to rescue captives. Tap an orc for mischief: every orc close by joins in.";
      w.flags.add("orcAnticTip");
      w.toast(fun ? "😂" : "🪓", `${w.rivals.label(w, br)}. ${fun ? `${fun.title}${fun.n > 1 ? ` (${fun.n} orcs in on it)` : ""}!` : ""}${about}`, br.x, br.y);
      return;
    }
    if (br?.snow) {
      w.toast("❄️", `${w.snowFolk.label(br)}. ${br.orcCaptor ? "Held hostage by the Lava Kingdom's orcs. Defeat the carrier or clear the nearby prison guards to free them." : "A hunter of the snowy highlands, defending the lodges and mountain paths."}`, br.x, br.y);
      return;
    }
    if (br?.sea) {
      w.toast("🛶", `${w.seaFolk.label(br)}: a canoe raider from the coast. The sea beasts are their friends. Hit them with bows from the bank, or catch them on land. Select armed people and tap them to fight.`, br.x, br.y);
      return;
    }
    if (br?.tree) {
      w.toast("🌿", `${w.forest.label(br)}: fast, sneaky and never alone. Each one falls quicker than a Neanderthal, so go in numbers. Select armed people and tap them to fight.`, br.x, br.y);
      return;
    }
    if (br) {
      const cl = w.rivals.clan(br.clan);
      w.toast("🪓", `${br.name} of the ${cl?.name ?? "?"} clan: a Neanderthal. Bigger + stronger than us, but no smarter. Select armed people and tap him to fight.`, br.x, br.y);
      return;
    }
    const dr = this.pickDragon(x, y);
    if (dr?.owner) {
      if (dbl) this.follow(dr.id);
      this.selectedEgg = 0;
      this.select(dr.id);
      this.emit({ type: "select" });
      return;
    }
    if (dr) {
      const nest = dr.nest ? w.dragons.nests.find((n) => n.id === dr.nest) : null;
      // a dragon at a nest we know: its nest's card (what's there + "Attack + clear the nest")
      const tappedNest = this.pickNest(x, y);
      const card = tappedNest?.found ? tappedNest : nest?.found ? nest : null;
      if (card) {
        this.inspect({ kind: "nest", id: card.id });
        return;
      }
      this.toastOnce(nest ? "dragonTapHome" : "dragonTap", "🐉", nest
        ? `${dr.name} the ${dr.breed ? dr.breed + " " : ""}dragon lives around here.${nest.found ? " Its nest is known." : " Select people and tap it to track it to its nest."} Fight it with bows + Scorpions.`
        : `${dr.name} the dragon! Select people with bows (or crew a Scorpion) and tap it to fight back.`);
      return;
    }
    const egg = this.pickDragonEgg(x, y);
    if (egg) {
      this.select(0);
      this.selectEgg(egg.id);
      return;
    }
    const nest = this.pickNest(x, y);
    if (nest) {
      if (!nest.found) revealNest(w, nest, "You");
      // its card: what's in it + "Attack / clear the nest" (every war chariot, filled up)
      this.inspect({ kind: "nest", id: nest.id });
      return;
    }
    // a water wagon (its crew are part of it): its card
    const wagon = wagonAt(w, x, y);
    if (wagon) {
      this.inspect({ kind: "wagon", id: wagon.id });
      return;
    }
    // a war chariot (its trike + crew are part of it): its card, to set up a raid
    const car = chariotAt(w, x, y);
    if (car) {
      this.inspect({ kind: "chariot", id: car.id });
      return;
    }
    // a Tree People camp (once we know something lives there)
    const grove = w.forest.campAt(x, y, 140);
    if (grove?.found) {
      const n = w.forest.members(grove.id).length;
      const up = grove.pods.filter((p) => p.hp > 0).length;
      w.toast("🌳", `The ${grove.name} tree camp: ${n} Tree People, ${up} of ${grove.pods.length} decks standing${grove.parent ? " (an outpost)" : ""}. Select armed people and tap it to attack: beat them down out of the trees, then pull the decks down. Fire works too.`, grove.x, grove.y);
      return;
    }
    const village = w.seaFolk.villageAt(x, y, 180);
    if (village?.found) {
      const up = village.huts.filter((h) => h.hp > 0).length;
      w.toast("🛶", `The ${village.name} sea village: ${w.seaFolk.members(village.id).length} Sea People, ${up} of ${village.huts.length} stilt-houses standing. Select armed people and tap it to attack: beat them, then wade in and pull the houses down. Mind the sea beasts in their waters!`, village.x, village.y);
      return;
    }
    if (grove?.seen) {
      w.toast("🪶", "Something lives up in these trees… Send a few people closer to scout it (better not alone).", grove.x, grove.y);
      return;
    }
    const d = this.pickDino(x, y);
    if (d) {
      if (dbl) {
        this.follow(d.id);
        this.emit({ type: "select" });
        return;
      }
      this.select(d.id);
      pokeDino(w, d);
      // a Lava Monster moans "LAVA… lava…" (lavaFolk.ts)
      if (isLavaFolk(d)) lavaSpeak(w, d);
      w.meet(d.species);
      this.emit({ type: "select" });
      return;
    }
    const h = this.pickHuman(x, y);
    if (h) {
      if (h.stranger) {
        h.bubble = { text: "Is there room for us?", t: 2 };
        return;
      }
      this.selectPeople([h.id]);
      if (h.state !== "down") h.bubble = { text: ["Hi!", "Ooga!", "Yes?", "Ready!", "What job?"][Math.floor(w.rng() * 5)], t: 1.8 };
      w.sfx("babble", h.x, h.y, 0.6);
      return;
    }
    if (this.tapStructure(x, y)) return;
    if (this.tapProp(x, y)) return;
    // camp
    const camp = w.camp;
    if (Math.hypot(x - camp.pileX, y - camp.pileY) < 70 || Math.hypot(x - camp.craftX, y - camp.craftY) < 50 || Math.hypot(x - camp.caveX, y - camp.caveY) < 55) {
      this.emit({ type: "openCamp" });
      this.audio.play("pop", 0, 0, 0.4);
      return;
    }
    // volcano (either of them): grumble on tap, erupt on a second tap
    const tappedVolcano = w.volcanoes.find((v) => !v.extinct && Math.hypot(x - v.x, (y - v.y) * 1.4) < 360);
    if (tappedVolcano) {
      if (tappedVolcano.phase === "idle") {
        this.volcanoTaps++;
        if (this.volcanoTaps >= 2) {
          this.volcanoTaps = 0;
          tappedVolcano.trigger(w);
        } else {
          w.shake(3, 0.6);
          w.sfx("rumble", tappedVolcano.x, tappedVolcano.y, 0.7);
          w.toast("🌋", "The volcano grumbles… (tap again if you dare!)");
        }
      }
      return;
    }
    this.select(0);
    this.emit({ type: "select" });
    // plants shake, fruit falls
    let tree = null as (typeof w.plants)[number] | null;
    w.plantHash.each(x, y + 20, 40, (p) => {
      if (!p.stump && Math.abs(p.x - x) < 24 && y < p.y + 6 && y > p.y - (TALL.has(p.kind) ? 110 : 30) * p.size) {
        tree = p;
        return true;
      }
    });
    if (tree) {
      if (tree.kind === "fruit" && tree.fruit > 0) shakeFruit(w, tree);
      else {
        tree.shake = 1;
        w.sfx("rustle", x, y, 0.6);
        w.particles.burst(P.Leaf, tree.x, tree.y, 4, 30, { z: 40, vz: 10, g: 40, size: 3, max: 1.5, color: "#6f9a3c" });
      }
      return;
    }
    // water ripples + scattering fish
    const t = w.terrain.tileAt(x, y);
    if (isWaterTile(t)) {
      w.particles.spawn(P.Ripple, x, y, { size: 6, max: 1.4 });
      w.particles.spawn(P.Ripple, x, y, { size: 3, max: 1 });
      w.sfx("plop", x, y, 0.5);
      for (const s of w.schools) {
        const dd = Math.hypot(s.x - x, s.y - y);
        if (dd < 150) {
          s.vx += ((s.x - x) / (dd + 1)) * 60;
          s.vy += ((s.y - y) / (dd + 1)) * 60;
        }
      }
      return;
    }
    w.pois.push({ x, y, t: w.elapsed });
  }

  private tapProp(x: number, y: number) {
    const w = this.world;
    // the lava lands' hot spring: its card offers the ritual (six robed Lava Monsters → Smoke Monsters: smokeMonsters.ts)
    if (tapSmokeSpring(w, x, y)) return this.inspect({ kind: "smokeSpring", id: 0 });
    // the great Eye tower: tap it a few times and the volcano hidden under it erupts (eyeVolcano.ts)
    if (tapEyeVolcano(w, x, y)) return true;
    // the humming chamber: go look, or open the civilization panel
    const civ = w.civ;
    if (civ.chamberX && Math.hypot(x - civ.chamberX, y - (civ.chamberY - 14)) < 42) {
      if (!civ.found) {
        this.goToChamber();
        w.toast("🎵", "Someone's going to take a look at that humming…", civ.chamberX, civ.chamberY);
      } else this.emit({ type: "openCiv" });
      this.audio.play("pop", 0, 0, 0.4);
      return true;
    }
    for (const p of w.props) {
      const r = p.kind === "painting" ? 50 : p.kind === "fossilDig" ? 34 : 22;
      if (Math.hypot(p.x - x, p.y - 8 - y) > r) continue;
      if (p.kind === "goldEgg" && !p.found) {
        p.found = true;
        // (Lava Monsters don't come from eggs: the volcano makes them)
        const hatchable = (s: (typeof SPECIES)[number]) => s.move === "walk" && s.id !== "lavaFolk" && s.id !== "stoneFolk" && s.id !== "croc" && s.id !== "hippo" && s.id !== "snake" && s.id !== "lavaSnake" && s.id !== "beaver";
        const locked = SPECIES.filter((s) => !w.unlocked.has(s.id) && hatchable(s));
        const pick = (locked.length ? locked : SPECIES.filter(hatchable))[Math.floor(w.rng() * (locked.length || 1))];
        const egg = w.placeEgg(pick.id, p.x, p.y);
        egg.hatchAt = 2.5;
        w.discover("goldEgg", p.x, p.y);
        w.toast("✨", "You found the golden egg! Something is hatching…", p.x, p.y);
        w.sfx("sticker", p.x, p.y, 0.8);
        // meeting it happens when it hatches next to you
        setTimeout(() => w.meet(pick.id), 3000);
        return true;
      }
      if (p.kind === "fossilDig") {
        if (!p.found) {
          p.found = true;
          const species = SPECIES[Math.floor(w.rng() * SPECIES.length)].id;
          w.addItem("fossil", p.x + 30, p.y + 10, { species });
          w.particles.burst(P.Dust, p.x, p.y, 14, 60, { size: 8, max: 1, color: "rgba(160,120,80,0.6)" });
          w.sfx("chop", p.x, p.y, 0.7);
          w.discover("fossil", p.x, p.y);
          w.toast("🦴", `You dug up a ${sp(species).nick} fossil!`, p.x, p.y, FACTS.fossil);
          // a new dig spot appears after a while
          setTimeout(() => {
            p.found = false;
          }, 90000);
        } else w.toast("⛏️", "Nothing left here… come back later!");
        return true;
      }
      if (p.kind === "painting") {
        p.found = true;
        w.discover("painting", p.x, p.y);
        w.toast("🖐️", "A secret cave with ancient handprints!", p.x, p.y, FACTS.painting);
        return true;
      }
    }
    // tar pit bubbles
    if (Math.hypot(x - LM.tar.x * TILE, y - LM.tar.y * TILE) < 80) {
      w.particles.burst(P.Mud, x, y, 6, 30, { vz: 40, g: 160, size: 3, max: 0.6, color: "#1d1a17" });
      w.sfx("plop", x, y, 0.6);
      this.toastOnce("tar", "🛢️", "Sticky tar! Animals that wander in get stuck.", FACTS.tar);
      return true;
    }
    return false;
  }

  /** Tapped a building / gate / Scorpion / tower with nobody selected: inspect it (gates toggle). */
  private tapStructure(x: number, y: number) {
    const w = this.world;
    const body = carcassAt(w, x, y);
    if (body) return this.inspect({ kind: "carcass", id: body.id });
    const wagon = wagonAt(w, x, y);
    if (wagon) return this.inspect({ kind: "wagon", id: wagon.id });
    const car = chariotAt(w, x, y);
    if (car) return this.inspect({ kind: "chariot", id: car.id });
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    const sc = w.colony.scorpions.find((s) => Math.hypot(s.x - x, s.y - (s.mount === "tower" ? 46 : s.mount === "wall" ? 26 : 10) - y) < 30);
    if (sc) return this.inspect({ kind: "scorpion", id: sc.id });
    // the Mountain Monks (a monk, or one of their huts / the shrine / the altar)
    if (w.monks.list.some((m) => Math.hypot(m.x - x, m.y - 14 - m.z - y) < 22) || w.monks.places.some((p) => Math.abs(p.x - x) < 40 && y < p.y + 8 && y > p.y - 50)) return this.inspect({ kind: "monks", id: 0 });
    // a Sand People camp
    const sand = w.sandFolk.tribes.find((t) => t.found && t.tents.some((s) => Math.abs(s.x - x) < 50 && y < s.y + 10 && y > s.y - 60));
    if (sand) return this.inspect({ kind: "sandCamp", id: sand.id });
    // an orc camp: anywhere inside its stone ring
    if (w.flags.has(EASTERN_REALMS_FLAG)) {
      const oc = ORC_CAMPS.findIndex((_, i) => { const p = orcCamp(w, i); return ((x - p.x) / 330) ** 2 + ((y - p.y - 20) / 225) ** 2 < 1; });
      if (oc >= 0) return this.inspect({ kind: "orcCamp", id: oc });
    }
    const tower = w.tribe.towers.find((t) => x > t.tx * TILE - 6 && x < (t.tx + 2) * TILE + 6 && y > t.ty * TILE - (t.watch ? 190 : 140) && y < (t.ty + 2) * TILE + 4);
    if (tower) return this.inspect({ kind: "tower", id: tower.id });
    const wl = w.tribe.wallAt(tx, ty) ?? w.tribe.wallAt(tx, Math.floor((y + 14) / TILE));
    if (wl && wl.part === "gate" && wl.built >= 1) {
      w.tribe.setGate(wl, !wl.open, true);
      w.sfx(wl.open ? "whoosh" : "thud", x, y, 0.6);
      w.toast("🚪", wl.open ? "Gate opened — dinos can wander through now." : "Gate shut! Only people can get through (by the side door).");
      return this.inspect({ kind: "gate", id: wl.id });
    }
    if (wl) return this.inspect({ kind: "wall", id: wl.id });
    const farm = w.tribe.farms.find((f) => Math.hypot(f.x - x, (f.y - y) * 1.6) < 40);
    if (farm) return this.inspect({ kind: "farm", id: farm.id });
    const s = this.shelterAt(x, y);
    if (s) return this.inspect({ kind: "shelter", id: s.id });
    const b = w.colony.buildingAt(x, y);
    if (b) return this.inspect({ kind: "building", id: b.id });
    return false;
  }

  private inspect(ref: NonNullable<Engine["inspectRef"]>) {
    this.inspectRef = ref;
    this.select(0);
    this.audio.play("pop", 0, 0, 0.4);
    this.emit({ type: "inspect" });
    return true;
  }

  closeInspect() {
    this.inspectRef = null;
    this.emit({ type: "inspect" });
  }

  /* ----------------------------- selection + orders ----------------------------- */

  selectionHumans() {
    return this.selection.map((id) => this.world.humans.find((h) => h.id === id)).filter((h): h is Human => !!h);
  }

  selectPeople(ids: number[]) {
    this.selection = ids.filter((id) => this.world.humans.some((h) => h.id === id && !h.stranger));
    this.selectedId = this.selection.length === 1 ? this.selection[0] : 0;
    this.lastCmd = null;
    this.inspectRef = null;
    if (this.selection.length) this.audio.play("pop", 0, 0, 0.4);
    this.emit({ type: "select" });
  }

  toggleSelect(id: number) {
    const has = this.selection.includes(id);
    this.selectPeople(has ? this.selection.filter((x) => x !== id) : [...this.selection, id]);
  }

  clearSelection() {
    this.selectPeople([]);
  }

  toggleGroupSelectMode() {
    this.groupSelectMode = !this.groupSelectMode;
    if (this.groupSelectMode) this.clearAreaMode = false;
    this.emit({ type: "select" });
  }

  /** 🪓 Clear area: the next drag marks the box (the people you've picked, and a picked dino, do the work). */
  toggleClearAreaMode() {
    this.clearAreaMode = !this.clearAreaMode;
    this.box = null;
    this.boxPtr = null;
    this.boxForClear = false;
    if (this.clearAreaMode) {
      this.groupSelectMode = false;
      this.wallEditMode = false;
      // the box is drawn with the Hand: switch to it so the very next drag works on any tool
      if (this.tool.id !== "hand") this.tool = { ...this.tool, id: "hand" };
      this.toastOnce("clearAreaHow", "🪓", "Drag a box over the trees + bushes to clear. Whoever you've picked (and a picked dino) will clear it down to grass; with nobody picked, free hands go.");
    }
    this.emit({ type: "select" });
  }

  /** Has the player asked for this to be repaired (and it's still waiting)? */
  repairAsked(key: string) {
    return this.world.repairs.has(key);
  }

  /** 🔧 Repair now: anything damaged at all gets fixed, by the next free hands, right after Urgent jobs (build.ts). */
  requestRepair(key: string) {
    const w = this.world;
    w.askRepair(key);
    const site = w.buildSites().find((s) => s.repair && `${s.kind}:${s.id}` === key);
    if (!site) {
      w.repairs.delete(key);
      w.toast("🔧", "Nothing to repair there.");
    } else {
      // free hands look again straight away
      for (const h of w.humans) if (!h.taskId && !h.order) h.think = Math.min(h.think, 0.1);
      w.toast("🔧", "Repair ordered: the next free builders + Auto workers fix it, right after any Urgent jobs.", site.x, site.y);
      this.audio.play("click", 0, 0, 0.35);
    }
    this.emit({ type: "select" });
  }

  /** Healing hut → infirmary → hospital (Inspect card). */
  upgradeHealer(id: number) {
    const w = this.world;
    const b = w.colony.buildings.find((x) => x.id === id);
    if (!b) return;
    const why = upgradeHealer(w, b);
    if (why) w.toast("🏥", why, b.x, b.y);
    else this.audio.play("pop", 0, 0, 0.5);
    this.emit({ type: "select" });
  }

  /** Upgrade a Dragon Shield (Inspect card). */
  upgradeDragonShield(id: number, key: ShieldUp) {
    const w = this.world;
    const b = w.colony.buildings.find((x) => x.id === id);
    if (!b) return;
    const why = upgradeShield(w, b, key);
    if (why) w.toast("🛡️", why, b.x, b.y);
    else this.audio.play("pop", 0, 0, 0.5);
    this.emit({ type: "select" });
  }

  /** Clear everything in a box down to grass, with the picked people + dino (or free hands). */
  clearArea(r: ClearRect) {
    const w = this.world;
    this.clearAreaMode = false;
    const people = this.selectionHumans().filter((h) => !h.child);
    const dino = w.dinoById(this.selectedId);
    const r2 = startClearJob(w, r, people, dino ? [dino] : []);
    w.toast(r2.ok ? "🪓" : "🤷", r2.msg, (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2);
    if (r2.ok) this.audio.play("pop", 0, 0, 0.5);
    this.emit({ type: "select" });
  }

  /** Send the currently selected adult fighters to a specific clan camp. */
  /** Dinos tool: send a new dragon to take over a nest whose eggs have nobody left to guard them. */
  claimNest(nestId: number) {
    const w = this.world;
    const nest = w.dragons.nests.find((n) => n.id === nestId);
    if (!nest) return;
    const dr = claimNest(w, nest);
    if (!dr) w.toast("🐉", "That nest already has a dragon (or no eggs left).", nest.x, nest.y);
    else this.flyTo(nest.x, nest.y, 0.8);
    this.emit({ type: "select" });
  }

  /** Everything the hatching scene needs: the dragon as it was the moment it hatched, and the person who was there. */
  hatchSceneData(id: number) {
    const w = this.world;
    const d = id === DEMO_HATCH ? this.demoDragon() : w.dragons.owned.find((x) => x.id === id) ?? w.dragons.list.find((x) => x.id === id);
    if (!d) return null;
    const k = w.humans.find((h) => h.id === (d.hatchedBy ?? d.keeper)) ?? null;
    const dragon = { ...d, x: 0, y: 0, z: 0, vx: 0, vy: 0, growth: 0.04, age: 0, skills: {}, cmd: null, carrying: null, vet: 0, fury: false, breath: 0, hop: 0, hit: 0, spread: 0, skyFire: false, aimX: undefined, aimY: undefined, state: "sleep" as const, dir: -1 as const, anim: 0 };
    const keeper = k ? { ...k, gear: { ...k.gear }, x: 0, y: 0, z: 0, riding: 0, aloft: undefined, carry: null, carryN: 0, bubble: null, state: "watch" as const, dir: 1 as const, anim: 0, captive: 0, clanGarb: undefined, egg: undefined, egg2: undefined } : null;
    const def = BREEDS[d.breed ?? "fire"];
    return { dragon, keeper, name: d.name, breed: def.name, icon: def.icon, rare: !!d.rare, egg: { id: d.id, breed: d.breed ?? "fire", x: 0, y: 0, at: "camp" as const, nest: 0, carrier: 0, heat: 1, progress: 0.2, health: 1, rare: !!d.rare, hatchT: 0 } };
  }

  /** A made-up baby dragon for the demo film (its own random breed + looks; nothing in the world changes). */
  private demoDragon(): Dragon {
    const w = this.world;
    const breeds = BREED_LIST;
    const breed = breeds[Math.floor(Math.random() * breeds.length)].id;
    const keeper = w.humans.filter((h) => !h.child && !h.stranger)[Math.floor(Math.random() * Math.max(1, w.humans.filter((h) => !h.child && !h.stranger).length))];
    return {
      id: DEMO_HATCH, kind: "dragon", name: DRAGON_NAMES[Math.floor(Math.random() * DRAGON_NAMES.length)], x: 0, y: 0, z: 0, vx: 0, vy: 0, dir: -1, hp: 1, maxHp: 1,
      state: "sleep", t: 0, target: 0, tx: 0, ty: 0, breath: 0, anim: 0, hue: 0, passes: 0, hit: 0, breed, owner: true, growth: 0.04,
      rare: Math.random() < 0.15, tint: Math.round((Math.random() - 0.5) * 70), marks: Math.floor(Math.random() * 4) as Dragon["marks"],
      eye: ["#9be36b", "#ffd23f", "#5ad1ff", "#ff8a3d", "#c38bff", "#ff5d7a"][Math.floor(Math.random() * 6)], hatchedBy: keeper?.id,
    };
  }

  /** Our dragons, for picking whose hatching to watch again (About panel). */
  hatchList() {
    return this.world.dragons.owned.map((d) => ({ id: d.id, name: d.name, icon: BREEDS[d.breed ?? "fire"].icon }));
  }

  /** Watch a dragon's hatching scene again (dragon panel). */
  watchHatch(id: number) {
    this.emit({ type: "hatchScene", dragon: id });
  }

  /** Upgrade one of the clan catapults we captured. */
  upgradeCatapult(id: number) {
    const c = this.world.rivals.taken.find((x) => x.id === id);
    if (!c) return;
    const why = upgradeCatapult(this.world, c);
    if (why) this.world.toast("🪨", why, c.x, c.y);
    this.emit({ type: "select" });
  }

  raidClan(clanId: number) {
    const w = this.world;
    const clan = w.rivals.clan(clanId);
    const fighters = this.selectionHumans().filter((h) => !h.child && !h.stranger && !h.captive && !h.under && h.state !== "down");
    if (!clan) return false;
    if (!fighters.length) {
      w.toast("⚔️", "Select at least one available adult before starting a rescue raid.");
      this.emit({ type: "select" });
      return false;
    }
    const weapons = weaponKindsFor(w, fighters);
    if (!weapons.length) {
      w.toast("🛡️", "Your group needs weapons before it can raid a clan camp.", clan.x, clan.y);
      this.emit({ type: "select" });
      return false;
    }
    const held = w.rivals.captives(w, clan.id).length;
    const cmd: Command = {
      kind: "raid",
      icon: "🛟",
      label: held ? `Rescue ${held} camp ${held === 1 ? "member" : "members"} from ${clan.name}` : `Attack the ${clan.name} clan camp`,
      x: clan.x,
      y: clan.y,
      target: clan.id,
      weapons,
    };
    this.runCommand(cmd, fighters, null);
    return true;
  }

  /** Send the people picked against a Sea People village we've spotted. */
  raidSeaVillage(id: number) {
    const w = this.world;
    const vil = w.seaFolk.tribe(id);
    if (!vil?.found) return false;
    const fighters = this.selectionHumans().filter((h) => !h.child && !h.stranger && !h.captive && !h.under && h.state !== "down");
    if (!fighters.length) {
      w.toast("⚔️", "Select a group of armed people first (bows are best against canoes).", vil.x, vil.y);
      this.emit({ type: "select" });
      return false;
    }
    const weapons = weaponKindsFor(w, fighters);
    if (!weapons.length) {
      w.toast("🛡️", "Your group needs weapons before it can attack a sea village.", vil.x, vil.y);
      this.emit({ type: "select" });
      return false;
    }
    const n = w.seaFolk.members(vil.id).length;
    this.runCommand({ kind: "seaRaid", icon: "🔥", label: `Attack the ${vil.name} sea village${n ? ` (${n} Sea People)` : ""}`, x: vil.x, y: vil.y, target: vil.id, weapons }, fighters, null);
    return true;
  }

  /** Send the people picked against a Tree People camp we've found. */
  raidTreeCamp(id: number) {
    const w = this.world;
    const camp = w.forest.tribe(id);
    if (!camp?.found) return false;
    const fighters = this.selectionHumans().filter((h) => !h.child && !h.stranger && !h.captive && !h.under && h.state !== "down");
    if (!fighters.length) {
      w.toast("⚔️", "Select a group of armed people first (Tree People never fight fair: bring plenty).", camp.x, camp.y);
      this.emit({ type: "select" });
      return false;
    }
    const weapons = weaponKindsFor(w, fighters);
    if (!weapons.length) {
      w.toast("🛡️", "Your group needs weapons before it can attack a tree camp.", camp.x, camp.y);
      this.emit({ type: "select" });
      return false;
    }
    const n = w.forest.members(camp.id).length;
    this.runCommand({ kind: "treeRaid", icon: "🔥", label: `Attack the ${camp.name} tree camp${n ? ` (${n} Tree People)` : ""}`, x: camp.x, y: camp.y, target: camp.id, weapons }, fighters, null);
    return true;
  }

  /** Everyone grown-up (or everyone idle) in one go. */
  selectAll(idleOnly = false) {
    const w = this.world;
    const ids = w.humans.filter((h) => !h.child && !h.stranger && !h.under && h.state !== "down" && (!idleOnly || (!h.taskId && (h.state === "idle" || h.state === "walk" || h.state === "talk" || h.state === "sitFire")))).map((h) => h.id);
    this.selectPeople(ids);
  }

  private runCommand(cmd: Command, people: Human[], weapon: WeaponKind | null) {
    const w = this.world;
    const wpn = weapon ?? (cmd.weapons && cmd.weapons.length > 1 ? null : cmd.weapons?.[0] ?? null);
    // an attack on a clan camp or a dragon's nest goes out as one force: chariots filled, riders mounted, 98% in place first
    // a Yeti or a Dinosaur Scorpion: the party goes as one expedition, to kill it or to net it for the zoo
    if (cmd.beast) {
      if (wpn) for (const h of people) if (!h.child) w.colony.equipKind(h, wpn);
      const why = startHunt(w, this.huntFormation, { people, beast: cmd.target, capture: cmd.beast === "capture" });
      if (why) w.toast(cmd.beast === "capture" ? "🕸️" : "🏹", why, cmd.x, cmd.y);
      else {
        this.marker = { x: cmd.x, y: cmd.y, t: 0, icon: cmd.icon };
        this.audio.play("pop", 0, 0, 0.5);
        this.selectedId = 0;
      }
      this.emit({ type: "select" });
      return;
    }
    if ((cmd.kind === "raid" || cmd.kind === "dragonRaid") && !w.colony.hunt) {
      if (wpn) for (const h of people) if (!h.child) w.colony.equipKind(h, wpn);
      const why = startHunt(w, this.huntFormation, cmd.kind === "raid" ? { people, clan: cmd.target } : { people, nest: cmd.target });
      if (!why) {
        this.marker = { x: cmd.x, y: cmd.y, t: 0, icon: cmd.icon };
        this.audio.play("pop", 0, 0, 0.5);
        this.selectedId = 0;
        this.emit({ type: "select" });
        return;
      }
    }
    const t = issue(w, people, cmd, wpn ?? undefined);
    this.lastCmd = { cmd, people: people.map((h) => h.id), at: performance.now(), weapon: wpn };
    this.marker = { x: cmd.x, y: cmd.y, t: 0, icon: cmd.icon };
    w.particles.spawn(P.Ring, cmd.x, cmd.y, { size: 10, max: 0.8, color: "rgba(255,215,90,0.95)" });
    this.audio.play("pop", 0, 0, 0.5);
    if (!t) this.toastOnce(`no-${cmd.kind}`, "🤷", "Nobody picked can do that.");
    else this.selectedId = 0;
    this.emit({ type: "select" });
  }

  /** Give a nearby adult the order to befriend or train the selected dinosaur. */
  startWorkTraining(dinoId: number, skill: WorkSkill, trainerId: number) {
    const w = this.world;
    const d = w.dinoById(dinoId);
    const h = w.humans.find((person) => person.id === trainerId);
    if (!d || !h || !d.owner || !eligible(d, skill) || !w.camp.learned.has("taming") || h.child || h.under || h.stranger || h.state === "down") return false;
    const work = workOf(d);
    work.focus = skill; work.trainer = h.id; work.practice = 0;
    const task = issue(w, [h], { kind: "trainWork", icon: "🦕", label: `Train ${d.name} for ${skill}`, x: d.x, y: d.y, target: d.id });
    if (!task) { work.focus = null; work.trainer = 0; return false; }
    d.think = 0;
    this.emit({ type: "select" });
    return true;
  }

  /** Send every dragon slayer + egg runner on a raid at the best known nest (or the selected people). */
  launchDragonRaid() {
    const w = this.world;
    const nest = raidTarget(w);
    if (!nest) return w.toast("🪺", "No known dragon nest yet. Track a wild dragon home, or send scouts out to find one.");
    const picked = this.selectionHumans();
    const band = picked.length >= 2 ? picked : w.humans.filter((h) => !h.child && !h.stranger && !h.under && (w.tribe.roleOf(h) === "dragonSlayer" || w.tribe.roleOf(h) === "eggRunner"));
    if (band.length < 2) return w.toast("⚔️", "A raid needs at least a few people: make some Dragon slayers + Egg runners in Your tribe → Assign a duty, or select a group.");
    const why = w.colony.hunt ? "busy" : startHunt(w, this.huntFormation, { people: band, nest: nest.id });
    if (why && !launchRaid(w, band, nest)) w.toast("⚔️", "Nobody could set out.");
    this.emit({ type: "select" });
  }

  /** From a nest's card: every war chariot that can roll, every seat filled, all riders along: attack it, take the eggs, pull it down. */
  attackNest(nestId: number) {
    const w = this.world;
    const why = assaultNest(w, nestId, this.huntFormation);
    const nest = w.dragons.nests.find((n) => n.id === nestId);
    if (why) w.toast("🛡️", why, nest?.x, nest?.y);
    else {
      if (nest) this.marker = { x: nest.x, y: nest.y, t: 0, icon: "⚔️" };
      this.audio.play("pop", 0, 0, 0.5);
      this.closeInspect();
    }
    this.emit({ type: "select" });
    return !why;
  }

  /** From a chariot's card: form a unit (every seat filled + the chosen dragon + dino riders) and raid. */
  chariotRaid(target: RaidTarget, formation: HuntFormation, dragons: number, dinos: number) {
    const w = this.world;
    this.huntFormation = formation;
    const why = startRaid(w, target, formation, dragons, dinos);
    if (why) w.toast("🛡️", why);
    else this.closeInspect();
    this.emit({ type: "select" });
    return !why;
  }

  /** From a water wagon's card: send it after the nearest Lava Monster. */
  sendWagon(id: number) {
    const w = this.world;
    const g = w.colony.wagons.find((x) => x.id === id);
    if (!g) return;
    const why = sendWagon(w, g);
    if (why) w.toast("💦", why, g.x, g.y);
    else this.audio.play("click", 0, 0, 0.35);
    this.emit({ type: "select" });
  }

  /** From a water wagon's card: call it home to refill. */
  recallWagon(id: number) {
    const g = this.world.colony.wagons.find((x) => x.id === id);
    if (!g) return;
    recallWagon(this.world, g);
    this.emit({ type: "select" });
  }

  /** From a water wagon's card: roll out by itself whenever a Lava Monster comes near (or only when sent). */
  setWagonAuto(id: number, on: boolean) {
    const g = this.world.colony.wagons.find((x) => x.id === id);
    if (!g) return;
    g.auto = on;
    this.emit({ type: "select" });
  }

  /** From a chariot's card: order its next upgrade (builders bring the materials, then fit it at home). */
  /** Orc camp panel: n more orcs for this camp. */
  addOrcsToCamp(camp: number, n = 3) {
    const w = this.world;
    const made = addCampOrcs(w, camp, n);
    const p = orcCamp(w, camp);
    w.toast("🪓", `${made.length} new orc${made.length === 1 ? "" : "s"} for ${ORC_CAMP_NAMES[camp] ?? "the camp"}: ${made.map((o) => o.name).join(", ")}!`, p.x, p.y);
    w.sfx("roar", p.x, p.y, 0.5, 1.3);
    this.audio.play("click", 0, 0, 0.35);
    this.emit({ type: "select" });
  }

  /** Orc camp panel's map: look at (and inspect) another camp. */
  viewOrcCamp(camp: number) {
    const p = orcCamp(this.world, camp);
    this.flyTo(p.x, p.y);
    this.inspect({ kind: "orcCamp", id: camp });
  }

  /** The chariot panel's one-off: six full-grown, fully trained war Triceratops, in the traces, each with a driver. */
  bringWarTrikes() {
    const w = this.world;
    if (w.flags.has("warTrikes")) return;
    w.flags.add("warTrikes");
    w.toast("🦏", bringWarTrikes(w));
    this.audio.play("click", 0, 0, 0.35);
    this.emit({ type: "select" });
  }

  upgradeChariot(id: number) {
    const w = this.world;
    const c = w.colony.chariots.find((x) => x.id === id);
    if (!c) return;
    const why = orderChariotUpgrade(w, c);
    if (why) w.toast("🛡️", why);
    else {
      for (const h of w.humans) if (!h.taskId && !h.order) h.think = Math.min(h.think, 0.1);
      w.toast("🔨", `Upgrade ordered: builders will bring the materials and fit the ${nextChariotTier(c)?.name ?? "upgrade"} while it's parked at home.`, c.x, c.y);
      this.audio.play("click", 0, 0, 0.35);
    }
    this.emit({ type: "select" });
  }

  /** A unit still gathering or on the march: point it at a different target. */
  retargetRaid(target: RaidTarget) {
    const why = retargetHunt(this.world, target);
    if (why) this.world.toast("🛡️", why);
    this.emit({ type: "select" });
  }

  /** Send the war chariots on a dragon hunt in the chosen formation. */
  /** the formation the last attack used (clan raids + nest raids go out in it too) */
  huntFormation: HuntFormation = "ring";
  startChariotHunt(formation: HuntFormation) {
    this.huntFormation = formation;
    const why = startHunt(this.world, formation);
    if (why) this.world.toast("🛡️", why);
    this.emit({ type: "select" });
  }

  /** a rider team waiting for the player to tap where to ride (dino id) */
  rideAim = 0;
  /** a dino waiting for the player to tap where to clear the land */
  clearAim = 0;
  /** a building / home waiting for the player to tap where it should go */
  moveAim: MoveRef | null = null;
  private moveDrag: number | null = null;

  /** Make someone the keeper of an egg / dragon (from the incubator or dragon panel). */
  setKeeper(kind: "egg" | "dragon", id: number, humanId: number) {
    const w = this.world;
    const thing = kind === "egg" ? w.dragons.eggs.find((e) => e.id === id) : w.dragons.owned.find((d) => d.id === id);
    const h = w.humans.find((x) => x.id === humanId);
    if (!thing || !h) return;
    makeKeeper(w, thing, h);
    this.emit({ type: "select" });
  }

  /** Call an egg's / dragon's keeper over. */
  callKeeperOf(kind: "egg" | "dragon", id: number) {
    const w = this.world;
    const thing = kind === "egg" ? w.dragons.eggs.find((e) => e.id === id) : w.dragons.owned.find((d) => d.id === id);
    if (!thing) return;
    const why = callKeeper(w, thing);
    w.toast("📣", why ?? `${keeperOf(w, thing)?.name} is on the way.`, thing.x, thing.y);
    this.emit({ type: "select" });
  }

  /** Put fuel on an incubation shelter's fire now. */
  stokeHatchery(id: number) {
    const w = this.world;
    if (!stoke(w, id)) w.toast("🔥", "No wood, sticks or coal in the stores to burn.");
    this.emit({ type: "select" });
  }

  /** Start a dragon show in the pit. */
  putOnShow() {
    const why = startShow(this.world);
    if (why) this.world.toast("🎪", why);
    this.emit({ type: "select" });
  }

  /** Move: drag the selected wall or farm, or tap a destination. */
  startMoveSelected() {
    const ref = this.inspectRef;
    if (!ref || !(["building", "shelter", "wall", "farm", "gate", "tower"] as string[]).includes(ref.kind)) return;
    const kind = ref.kind === "gate" ? "wall" : ref.kind as MoveRef["kind"];
    const why = canMove(this.world, { kind, id: ref.id });
    if (why) return this.world.toast("🚚", why);
    this.moveAim = { kind, id: ref.id };
    this.world.toast("🔷", kind === "wall" || kind === "farm" || kind === "tower" ? `Drag it to a new spot, or tap where it should go.${kind === "tower" ? " Its Scorpion comes along." : ""}` : "Tap where it should go.");
    this.emit({ type: "select" });
  }

  cancelMove() {
    this.moveAim = null;
    this.moveDrag = null;
    this.emit({ type: "select" });
  }

  /* ----------------------------- ✏️ wall edit mode ----------------------------- */

  /** Edit walls: tap pieces to pick them (tap again to drop one), drag the picked group to move it. */
  wallEditMode = false;
  /** the picked wall pieces (ids) */
  wallSel = new Set<number>();
  /** a drag under way: the grabbed piece, the raw + snapped tile offset, and whether each piece fits there */
  private wallDrag: { ptr: number; id: number; sx: number; sy: number; fromTx: number; fromTy: number; rawX: number; rawY: number; dtx: number; dty: number; fits: boolean[]; moved: boolean } | null = null;
  /** moves that can be undone (newest last) */
  private wallUndo: { id: number; tx: number; ty: number }[][] = [];

  get wallUndoCount() {
    return this.wallUndo.length;
  }

  /** Enter / leave wall edit mode (optionally with one piece already picked). */
  toggleWallEditMode(open = false) {
    this.wallEditMode = open ? true : !this.wallEditMode;
    this.wallDrag = null;
    // the mode always opens (and closes) with nothing picked: the player chooses every piece themselves
    this.wallSel.clear();
    if (!this.wallEditMode) {
      this.emit({ type: "select" });
      return;
    }
    // …and nobody / no dino left selected from before, so a tap can't act on them by surprise
    this.selection = [];
    this.selectedId = 0;
    this.clearAreaMode = false;
    this.groupSelectMode = false;
    this.moveAim = null;
    this.box = null;
    this.boxPtr = null;
    if (this.tool.id !== "hand") this.tool = { ...this.tool, id: "hand" };
    this.inspectRef = null;
    this.toastOnce("wallEditHow", "✏️", "Edit walls: tap wall pieces to pick them (tap again to drop one). Drag any picked piece to slide the whole group: it keeps its shape and snaps onto the tile grid (and onto walls it lands next to). Green = fits, red = blocked. ↶ Undo puts the last move back.");
    this.emit({ type: "select" });
  }

  private selectedWalls() {
    return this.world.tribe.walls.filter((wl) => this.wallSel.has(wl.id));
  }

  /** The wall piece drawn at a world point (the art stands up off its tile, so the tile below counts too). */
  private wallUnder(x: number, y: number) {
    const t = this.world.tribe;
    const tx = Math.floor(x / TILE);
    return t.wallAt(tx, Math.floor(y / TILE)) ?? t.wallAt(tx, Math.floor((y + TILE * 0.6) / TILE)) ?? null;
  }

  private toggleWallPiece(id: number) {
    if (this.wallSel.has(id)) this.wallSel.delete(id);
    else this.wallSel.add(id);
    this.audio.play("click", 0, 0, 0.3);
    this.emit({ type: "select" });
  }

  /** Pick every piece joined (side or corner) to the ones already picked: a whole wall run at once. */
  selectConnectedWalls() {
    const t = this.world.tribe;
    const todo = this.selectedWalls();
    if (!todo.length) return this.world.toast("✏️", "Pick one piece of the wall first, then this picks the rest of it.");
    while (todo.length) {
      const wl = todo.pop()!;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const o = t.wallAt(wl.tx + dx, wl.ty + dy);
        if (o && !this.wallSel.has(o.id)) {
          this.wallSel.add(o.id);
          todo.push(o);
        }
      }
    }
    this.emit({ type: "select" });
  }

  clearWallSelection() {
    this.wallSel.clear();
    this.wallDrag = null;
    this.emit({ type: "select" });
  }

  /** Put the last wall move back. */
  undoWallMove() {
    const last = this.wallUndo.pop();
    if (!last) return;
    const why = this.world.tribe.restoreWalls(this.world, last);
    if (why) {
      this.wallUndo.push(last);
      this.world.toast("↶", why);
    } else {
      this.wallSel = new Set(last.map((f) => f.id));
      this.audio.play("pop", 0, 0, 0.4);
    }
    this.emit({ type: "select" });
  }

  /** Esc in wall edit mode: cancel a drag, else drop the selection, else leave. True when it handled the key. */
  private wallEscape() {
    if (this.wallDrag) {
      this.wallDrag = null;
      return true;
    }
    if (this.wallSel.size) {
      this.wallSel.clear();
      return true;
    }
    this.wallEditMode = false;
    return true;
  }

  /** A wall drag's pointer moved (true when it was the drag's pointer). */
  private wallDragMove(ptr: number, sx: number, sy: number) {
    const d = this.wallDrag;
    if (!d || d.ptr !== ptr) return false;
    if (!d.moved) {
      if (Math.hypot(sx - d.sx, sy - d.sy) < 8) return true;
      d.moved = true;
      // dragging a piece that isn't picked yet picks it up too
      if (!this.wallSel.has(d.id)) this.wallSel.add(d.id);
      this.cancelHold();
    }
    const wp = this.renderer.toWorld(this.cam, sx, sy);
    const rawX = Math.floor(wp.x / TILE) - d.fromTx;
    const rawY = Math.floor(wp.y / TILE) - d.fromTy;
    if (rawX === d.rawX && rawY === d.rawY && d.fits.length) return true;
    d.rawX = rawX;
    d.rawY = rawY;
    const pieces = this.selectedWalls();
    const s = this.world.tribe.snapWallMove(this.world, pieces, rawX, rawY);
    d.dtx = s.dtx;
    d.dty = s.dty;
    d.fits = this.world.tribe.wallMoveFits(this.world, pieces, d.dtx, d.dty);
    return true;
  }

  /** Drop the dragged group where the preview shows it. */
  private wallDrop() {
    const d = this.wallDrag;
    this.wallDrag = null;
    if (!d) return;
    const w = this.world;
    const pieces = this.selectedWalls();
    if (!d.dtx && !d.dty) return this.emit({ type: "select" });
    const r = w.tribe.moveWalls(w, pieces, d.dtx, d.dty);
    if (typeof r === "string") w.toast("✏️", r);
    else {
      this.wallUndo.push(r.from);
      if (this.wallUndo.length > 20) this.wallUndo.shift();
      for (const wl of pieces) if (w.inView(wl.tx * TILE, wl.ty * TILE, 40)) w.particles.burst(P.Dust, (wl.tx + 0.5) * TILE, (wl.ty + 0.8) * TILE, 3, 30, { size: 7, max: 0.6, color: wl.kind === "polygon" ? "rgba(155,185,240,0.8)" : "rgba(160,130,90,0.6)" });
      w.sfx("thud", (pieces[0].tx + 0.5) * TILE, (pieces[0].ty + 0.5) * TILE, 0.6, 0.8);
      // the moved run snaps onto the tower / wall / water it now nearly meets
      const msg = joinMessage(connectWalls(w, pieces));
      if (msg) w.toast("🧱", msg, (pieces[0].tx + 0.5) * TILE, (pieces[0].ty + 0.5) * TILE);
      // placed: nothing stays picked (pick again to move it some more)
      this.wallSel.clear();
    }
    this.emit({ type: "select" });
  }

  /** Turn the picked pieces a quarter turn; they mould onto the walls, towers + shields they now meet. */
  rotateWallSelection(clockwise = true) {
    const w = this.world;
    const pieces = this.selectedWalls();
    if (!pieces.length) return w.toast("✏️", "Pick the wall pieces to turn first.");
    const r = w.tribe.rotateWalls(w, pieces, clockwise);
    if (typeof r === "string") {
      w.toast("⟳", r);
      return this.emit({ type: "select" });
    }
    this.wallUndo.push(r.from);
    if (this.wallUndo.length > 20) this.wallUndo.shift();
    w.sfx("thud", (pieces[0].tx + 0.5) * TILE, (pieces[0].ty + 0.5) * TILE, 0.6, 0.8);
    const msg = joinMessage(connectWalls(w, pieces));
    w.toast("⟳", `Turned ${pieces.length} piece${pieces.length === 1 ? "" : "s"}.${msg ? ` ${msg}` : ""}`, (pieces[0].tx + 0.5) * TILE, (pieces[0].ty + 0.5) * TILE);
    this.wallSel.clear();
    this.emit({ type: "select" });
  }

  /** What the renderer shows in wall edit mode. */
  wallEditView() {
    if (!this.wallEditMode) return null;
    const d = this.wallDrag?.moved ? this.wallDrag : null;
    const pieces = d ? this.selectedWalls() : [];
    return {
      sel: this.wallSel,
      ghost: d ? pieces.map((wl, i) => ({ tx: wl.tx + d.dtx, ty: wl.ty + d.dty, ok: d.fits[i] ?? false })) : null,
      hover: this.hover ? this.wallUnder(this.hover.x, this.hover.y)?.id ?? 0 : 0,
    };
  }

  /** Clear land: the next tap picks the patch of trees + shrubs. */
  clearLandWith(dinoId: number) {
    const d = this.world.dinoById(dinoId);
    if (!d) return;
    if (!canClear(d)) return this.world.toast("🌳", `${d.name} isn't big or trained enough to push trees over.`);
    this.clearAim = d.id;
    this.world.toast("🌳", `Tap the trees + shrubs ${d.name} should clear.`);
    this.emit({ type: "select" });
  }

  /** Call a dinosaur's bonded rider over to climb on. */
  callDinoRider(dinoId: number) {
    const w = this.world;
    const d = w.dinoById(dinoId);
    if (!d) return;
    const why = callRider(w, d);
    if (why) w.toast("🏇", why, d.x, d.y);
    else {
      const h = riderOf(w, d);
      if (h && h.riding !== d.id) w.toast("🏇", `${h.name} is on the way to ride ${d.name}.`, d.x, d.y);
    }
    this.emit({ type: "select" });
  }

  /** Send a rider team to the rider's job, back to camp, or (tap next) somewhere on the map. */
  rideDinoTo(dinoId: number, where: "job" | "camp" | "spot") {
    const w = this.world;
    const d = w.dinoById(dinoId);
    if (!d) return;
    if (where === "spot") {
      this.rideAim = d.id;
      w.toast("🏇", `Tap where ${d.name} and their rider should ride.`);
      this.emit({ type: "select" });
      return;
    }
    const h = riderOf(w, d);
    const label = h ? (where === "job" ? jobSpot(w, h).label : "camp") : "";
    const why = rideTeamTo(w, d, where);
    w.toast("🏇", why ?? `${h?.name} rides ${d.name} to ${label}.`, d.x, d.y);
    this.emit({ type: "select" });
  }

  /** The rider hops off. */
  dismountDinoRider(dinoId: number) {
    const w = this.world;
    const d = w.dinoById(dinoId);
    const h = d ? riderOf(w, d) : null;
    if (!d || !h || h.riding !== d.id) return;
    workOf(d).rideTo = null;
    workOf(d).boardUntil = 0;
    dismount(w, h);
    this.emit({ type: "select" });
  }

  /** Bond the best free grown-up to a trained dinosaur. */
  autoBondRider(dinoId: number) {
    const w = this.world;
    const d = w.dinoById(dinoId);
    if (!d) return;
    const h = chooseRider(w, d);
    if (!h) return w.toast("🏇", "Nobody is free to become a rider right now.");
    const why = bond(w, d, h);
    if (why) w.toast("🏇", why, d.x, d.y);
    this.emit({ type: "select" });
  }

  /** Pair a grown-up with a riding-trained dinosaur as a Dino Rider team (null = done, else why not). */
  bondRider(dinoId: number, humanId: number): string | null {
    const w = this.world;
    const d = w.dinoById(dinoId);
    const h = w.humans.find((person) => person.id === humanId);
    if (!d || !h) return "Nobody to pair.";
    const why = bond(w, d, h);
    if (why) w.toast("🐾", why, d.x, d.y);
    this.emit({ type: "select" });
    return why;
  }

  /** Break up a rider team: the dinosaur goes back to ordinary work. */
  unbondRider(dinoId: number) {
    const d = this.world.dinoById(dinoId);
    if (!d) return;
    unbond(this.world, d);
    this.emit({ type: "select" });
  }

  equipWorkHarness(dinoId: number) {
    const d = this.world.dinoById(dinoId);
    if (!d || !d.owner || !d.work || Math.max(d.work.skills.hauler ?? 0, d.work.skills.heavy ?? 0, d.work.skills.runner ?? 0) < 0.35) return false;
    const stock = this.world.camp.stock;
    const next = d.work.harness + 1;
    if (next > 2 || stock.hide < (next === 1 ? 2 : 3) || stock.wood < (next === 1 ? 2 : 4)) return false;
    stock.hide -= next === 1 ? 2 : 3; stock.wood -= next === 1 ? 2 : 4;
    d.work.harness = next;
    this.world.toast("🧰", `${d.name} has ${next === 1 ? "a pack harness" : "a reinforced cargo rig"}!`, d.x, d.y);
    this.emit({ type: "select" });
    return true;
  }

  setDinoAutoWork(dinoId: number, on: boolean) {
    const d = this.world.dinoById(dinoId);
    if (!d?.owner) return;
    const work = workOf(d);
    work.auto = on;
    if (!on && !work.manual && !work.cargoN) work.job = null;
    d.think = 0;
    this.emit({ type: "select" });
  }

  chooseDinoCargo(dinoId: number, resource: Resource) {
    const d = this.world.dinoById(dinoId);
    if (!d?.owner || !d.work || d.work.cargoN) return;
    d.work.cargo = resource;
    this.emit({ type: "select" });
  }

  trainSelectedDino() {
    const w = this.world;
    const d = w.dinoById(this.selectedId);
    if (!d) return;
    if (!w.camp.learned.has("taming")) {
      w.toast("🐾", "Learn Taming at camp first.", d.x, d.y);
      return;
    }
    const people = this.selectionHumans().filter((h) => !h.child && !h.stranger && !h.under && h.state !== "down");
    const trainer = people[0] ?? w.humans.filter((h) => !h.child && !h.stranger && !h.under && h.state !== "down" && !h.captive).sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y))[0];
    if (!trainer) {
      w.toast("🐾", "An adult is needed to work with this dinosaur.", d.x, d.y);
      return;
    }
    if (d.owner && (d.warTraining ?? 0) >= 1) return;
    this.runCommand({ kind: d.owner ? "train" : "tame", icon: "🐾", label: d.owner ? `Train ${d.name} for battle` : `Befriend ${d.name}`, x: d.x, y: d.y, target: d.id }, [trainer], null);
  }

  rideSelectedDino() {
    const w = this.world;
    const d = w.dinoById(this.selectedId);
    if (!d || !d.owner || !RIDEABLE.has(d.species) || isBaby(d) || d.rider) return;
    const rider = this.selectionHumans().find((h) => !h.child && !h.riding && !h.under && h.state !== "down")
      ?? w.humans.filter((h) => !h.child && !h.riding && !h.under && !h.stranger && h.state !== "down").sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y))[0];
    if (rider) this.runCommand({ kind: "ride", icon: "🏇", label: `Ride ${d.name}`, x: d.x, y: d.y, target: d.id }, [rider], null);
  }

  /** Swap the last order for one of its alternatives (the "instead…" chip). */
  commandAlt(i: number) {
    const lc = this.lastCmd;
    const alt = lc?.cmd.alts?.[i];
    if (!lc || !alt) return;
    const people = lc.people.map((id) => this.world.humans.find((h) => h.id === id)).filter((h): h is Human => !!h);
    const swapped: Command = { ...alt, alts: [{ ...lc.cmd, alts: undefined }, ...(lc.cmd.alts ?? []).filter((_, k) => k !== i)] };
    this.runCommand(swapped, people, null);
  }

  /** Re-issue the last fight order with a particular weapon. */
  commandWeapon(kind: WeaponKind) {
    const lc = this.lastCmd;
    if (!lc) return;
    const people = lc.people.map((id) => this.world.humans.find((h) => h.id === id)).filter((h): h is Human => !!h);
    this.runCommand(lc.cmd, people, kind);
  }

  dismissCommand() {
    this.lastCmd = null;
  }

  /** Stop what the selected people were told to do: back to auto. */
  /** ⚡ Sweep: the picked people drive every stray animal out of the settlement (territory.ts). */
  sweepArea() {
    const w = this.world;
    const people = this.selectionHumans().filter((h) => !h.child && !h.stranger);
    if (!people.length) return w.toast("⚡", "Pick some grown-ups first.");
    const n = startSweep(w, people);
    const unarmed = people.filter((h) => !w.tribe.weaponFor(w, h)).length;
    w.toast("⚡", n ? `${people.length} on a sweep: driving ${n} stray animal${n === 1 ? "" : "s"} off our ground.${unarmed ? ` (${unarmed} have nothing to fight with: make shock sticks + ray guns.)` : ""}` : "No stray animals on our ground right now. They'll see off any that come in.", people[0].x, people[0].y);
    this.emit({ type: "select" });
  }

  cancelOrders() {
    const w = this.world;
    for (const h of this.selectionHumans()) h.sweep = false;
    for (const h of this.selectionHumans()) {
      if (h.taskId) {
        const t = w.tasks.get(h.taskId);
        if (t) t.people = t.people.filter((id) => id !== h.id);
        h.taskId = 0;
      }
      h.order = null;
      h.site = "";
      h.wantTop = false;
      leaveScorpion(w, h);
      h.think = 0;
      h.bubble = { text: "Back to my job!", t: 1.6 };
    }
    this.lastCmd = null;
    this.emit({ type: "select" });
  }

  dismountSelected() {
    for (const h of this.selectionHumans()) if (h.riding) dismount(this.world, h);
  }

  equipSelected(kind: WeaponKind) {
    for (const h of this.selectionHumans()) {
      if (!this.world.colony.equipKind(h, kind)) h.bubble = { text: "None left in the armory!", t: 1.8 };
      else h.bubble = { text: "Got it!", t: 1.4 };
    }
  }

  private updateHoverHint(dt: number) {
    this.hintT -= dt;
    if (this.hintT > 0) return;
    this.hintT = 0.12;
    if (this.hover && !this.selection.length && this.tool.id === "hand" && !this.box) {
      const target = this.hoverStructure(this.hover.x, this.hover.y);
      this.hoverItem = target ? { x: target.x, y: target.y, radius: target.radius } : null;
      // nobody picked: still say what a dinosaur body is worth
      const body = carcassAt(this.world, this.hover.x, this.hover.y);
      this.hoverHint = body && body.species ? { x: this.hover.x, y: this.hover.y, icon: "🔪", label: `${sp(body.species).nick} · ${STAGE_LABEL[carcassStage(body.carcass!)]} · ${carcassSummary(body)} — tap to harvest` } : target ? { x: this.hover.x, y: this.hover.y, icon: target.icon, label: target.label } : null;
      return;
    }
    // placing deposits: name the one under the pointer, and say whether a tap heaps more on
    if (this.hover && this.tool.id === "land" && this.tool.land in NODES) {
      const dep = this.hoverDeposit(this.hover.x, this.hover.y);
      const node = dep?.node;
      this.hoverItem = dep ? { x: dep.x, y: dep.y, radius: dep.radius } : null;
      this.hoverHint = dep ? { x: this.hover.x, y: this.hover.y, icon: dep.icon, label: dep.label + (node?.kind === this.tool.land ? ((node.pile ?? 1) >= PILE_MAX ? " · pile is full" : " · tap to heap more on") : "") } : null;
      return;
    }
    this.hoverItem = null;
    if (!this.hover || !this.selection.length || this.tool.id !== "hand" || this.box) {
      this.hoverHint = null;
      return;
    }
    const { x, y } = this.hover;
    const people = this.selectionHumans();
    const picked = { dino: this.pickDino(x, y), human: this.pickHuman(x, y), dragon: this.pickDragon(x, y), brute: this.pickBrute(x, y) };
    if (picked.human && !people.includes(picked.human) && !picked.human.captive && condition(picked.human) === "healthy") {
      this.hoverHint = { x, y, icon: "👆", label: `Pick ${picked.human.name}` };
      return;
    }
    const cmd = inferCommand(this.world, people, x, y, picked);
    this.hoverHint = cmd ? { x, y, icon: cmd.icon, label: cmd.label } : null;
  }

  private hoverStructure(x: number, y: number) {
    const w = this.world;
    const wagon = wagonAt(w, x, y);
    if (wagon) return { x: wagon.x, y: wagon.y - 24, radius: 44, icon: "💦", label: `Water wagon · ${Math.round((wagon.tank / wagon.tankMax) * 100)}% full · tap to inspect` };
    const car = chariotAt(w, x, y);
    if (car) return { x: car.x, y: car.y - 24, radius: 52, icon: "🛡️", label: "War chariot · tap to set up a raid" };
    const grove = w.forest.campAt(x, y, 120);
    if (grove?.found) return { x: grove.x, y: grove.y - 50, radius: 90, icon: "🌳", label: `${grove.name} tree camp · tap to inspect` };
    const village = w.seaFolk.villageAt(x, y, 150);
    if (village?.found) return { x: village.x, y: village.y - 30, radius: 110, icon: "🛶", label: `${village.name} sea village · tap to inspect` };
    const sc = w.colony.scorpions.find((s) => Math.hypot(s.x - x, s.y - (s.mount === "tower" ? 46 : s.mount === "wall" ? 26 : 10) - y) < 30);
    if (sc) return { x: sc.x, y: sc.y - (sc.mount === "tower" ? 46 : sc.mount === "wall" ? 26 : 10), radius: 27, icon: "🎯", label: "Scorpion · tap to inspect" };
    const tower = w.tribe.towers.find((t) => x >= t.x - 34 && x <= t.x + 34 && y >= t.y - 90 && y <= t.y + 4);
    if (tower) return { x: tower.x, y: tower.y - 46, radius: 36, icon: "🗼", label: "Watchtower · tap to inspect" };
    const wl = w.tribe.wallAt(Math.floor(x / TILE), Math.floor(y / TILE));
    if (wl) return { x: (wl.tx + 0.5) * TILE, y: (wl.ty + 0.5) * TILE, radius: 20, icon: "🔷", label: `${wl.kind} ${wl.part} · tap to edit` };
    const farm = w.tribe.farms.find((f) => Math.hypot(f.x - x, (f.y - y) * 1.6) < 40);
    if (farm) return { x: farm.x, y: farm.y, radius: 38, icon: "🌾", label: "Farm · tap to edit" };
    const shelter = this.shelterAt(x, y);
    if (shelter) return { x: shelter.x, y: shelter.y - 18, radius: 34, icon: "🏠", label: "Home · tap to inspect" };
    const building = w.colony.buildingAt(x, y);
    if (building) return { x: building.x, y: building.y - 8, radius: BUILDINGS[building.kind].w * 18, icon: BUILDINGS[building.kind].icon, label: `${BUILDINGS[building.kind].name} · tap to inspect` };
    return this.hoverDeposit(x, y);
  }

  /** A deposit under the pointer (heaped piles reach further), named with what's left to dig. */
  private hoverDeposit(x: number, y: number) {
    let best: ResNode | null = null;
    let bestD = Infinity;
    for (const n of this.world.colony.nodes) {
      if (!n.found) continue;
      const s = Math.min(2.3, 1 + ((n.pile ?? 1) - 1) * 0.15);
      const d = Math.hypot(n.x - x, (n.y - 6 * s - y) * 1.3);
      if (d < 24 * s && d < bestD) {
        best = n;
        bestD = d;
      }
    }
    if (!best) return null;
    const def = NODES[best.kind];
    const s = Math.min(2.3, 1 + ((best.pile ?? 1) - 1) * 0.15);
    const pile = (best.pile ?? 1) > 1 ? ` pile ×${best.pile}` : "";
    return { x: best.x, y: best.y - 6 * s, radius: 24 * s, icon: def.icon, label: `${def.name}${pile} · ${best.amount} left to dig`, node: best };
  }

  private shelterAt(x: number, y: number) {
    const matches = this.world.shelters.filter((s) => {
      const castle = compoundOf(this.world, s.id);
      const width = castle?.layout === "keep" ? (castle.halfWidth ?? 64) + 8 : 32;
      const height = castle?.layout === "keep" ? keepHeight(wingUnits(this.world, s).length) + 56 : 58;
      return Math.abs(s.x - x) < width && y < s.y + 8 && y > s.y - height;
    });
    return matches.find((s) => shelterDone(s)) ?? matches[0];
  }

  /* ----------------------------- building actions ----------------------------- */

  upgradeHome(id: number) {
    const s = this.world.shelters.find((x) => x.id === id);
    if (s && this.world.camp.startUpgrade(this.world, s)) this.emit({ type: "inspect" });
  }

  expandHome(id: number) {
    const result = planWing(this.world, id);
    if (typeof result === "string") {
      this.world.toast("🏰", result);
      return;
    }
    this.world.toast("🏰", `Castle rooms planned: builders will bring stone, timber and bedding. ${HOUSING[result.tier].cap + (this.world.civ.has("greatHalls") ? 2 : 0)} beds open when it is finished.`, result.x, result.y);
    this.inspectRef = { kind: "shelter", id: result.id };
    this.emit({ type: "inspect" });
  }

  /** Rebuild a finished wooden watchtower in stone (it gets a Scorpion on top). */
  /** Make a tower a lookout post (a guard keeps watch from a crow's nest and sounds the horn), or a plain tower again. */
  toggleLookout(id: number) {
    const w = this.world;
    const t = w.tribe.towers.find((x) => x.id === id);
    if (!t) return;
    t.watch = !t.watch;
    w.tribe.version++;
    for (const h of w.humans) if (w.tribe.roleOf(h) === "guard") h.think = 0;
    if (t.watch) w.toast("📯", "Lookout post! A guard climbs to the crow's nest on top, watches far out, and blows the horn when raiders, dragons or big beasts come: guards turn to face it and everyone in its path takes cover early. (Needs someone on the Guard job.)", t.x, t.y);
    this.audio.play("click", 0, 0, 0.5);
    this.emit({ type: "inspect" });
  }

  upgradeTower(id: number) {
    const w = this.world;
    const t = w.tribe.towers.find((x) => x.id === id);
    if (!t || !w.tribe.upgradeTower(w, t)) return;
    const c = towerUpCost(t);
    w.toast(t.stone ? "🌋" : "🏰", t.stone ? `Builders will rebuild this tower bigger, in lava stone (🌋 ${c.n}). Miners dig lava stone from Lava Monster statues and the black basalt.` : `Builders will rebuild this tower in stone (🪨 ${c.n}).`, t.x, t.y);
    this.emit({ type: "inspect" });
  }

  upgradeScorpion(id: number) {
    const w = this.world;
    const s = w.colony.scorpions.find((x) => x.id === id);
    if (!s || s.up || s.obsidianUp || s.built < 1 || !SCORPION_TIERS[s.tier]) return;
    const next = SCORPION_TIERS[s.tier];
    if (next.at === "blacksmith" && !w.colony.finished("blacksmith")) {
      w.toast("⚒️", "That upgrade needs a finished Blacksmith.");
      return;
    }
    s.up = true;
    s.have = {};
    w.toast("🎯", `Builders will upgrade it to a ${next.name}.`, s.x, s.y);
    this.emit({ type: "inspect" });
  }

  /** Fit a Scorpion with the Obsidian Fire Shield (builders bring the obsidian). */
  /** Fit the Obsidian Fire Shield on every Scorpion that can take it now. */
  fitObsidianAll() {
    const w = this.world;
    const n = orderObsidianAll(w);
    w.toast("🛡️", n ? `Builders will bolt obsidian plates onto ${n} Scorpion${n === 1 ? "" : "s"}: fire, breath and catapult boulders will glance off.` : w.colony.finished("blacksmith") ? "Every Scorpion already has the shield (or is mid-upgrade)." : "Build a Blacksmith first.");
    this.emit({ type: "inspect" });
    return n;
  }

  /** For the "Fit on all" button. */
  obsidianStatus() {
    return obsidianStatus(this.world);
  }

  fitObsidian(id: number) {
    const w = this.world;
    const s = w.colony.scorpions.find((x) => x.id === id);
    if (!s) return;
    const why = obsidianProblem(w, s);
    if (why) {
      w.toast("🛡️", `Can't fit the Obsidian Fire Shield: ${why}.`, s.x, s.y);
      return;
    }
    if (!orderObsidian(w, s)) return;
    w.toast("🛡️", "Builders will bolt black obsidian plates over this Scorpion.", s.x, s.y);
    this.emit({ type: "inspect" });
  }

  /** Queue every available upgrade of the requested type for builders. */
  upgradeAll(kind: UpgradeKind = "all") {
    const w = this.world;
    const counts = queueUpgrades(w, kind);
    const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
    w.toast("⬆️", total ? `Planned ${total} upgrades: ${Object.entries(counts).filter(([, n]) => n).map(([name, n]) => `${n} ${name}`).join(", ")}. Builders will gather what they need.` : "Everything available is already upgraded or waiting on research or construction.");
    this.emit({ type: "inspect" });
    return total;
  }

  setGateAuto(id: number) {
    const g = this.world.tribe.walls.find((x) => x.id === id);
    if (g) {
      g.auto = true;
      this.emit({ type: "inspect" });
    }
  }

  /** From a wall or gate card: fill every hole in the walls, link the runs, repair + rebuild what's broken. */
  closeWallGaps() {
    const w = this.world;
    const r = closeGaps(w);
    w.toast("🧱", sealMessage(r));
    this.emit({ type: "inspect" });
  }

  /** Keep the walls whole by themselves (a gap-closing pass every 20 seconds). Saved with the world. */
  get autoSealWalls() {
    return this.world.flags.has("autoSealWalls");
  }

  /** 🌫️ The Smoke Spring's card: hold the ritual (six robed Lava Monsters; one steams into Smoke Monsters). */
  summonSmoke() {
    const sp = lavaSpring(this.world);
    if (sp) startRitual(this.world, sp);
    this.emit({ type: "inspect" });
  }

  /** 🛑 Stop the walls growing outward (or, STOP_DAYS on, set them growing again: wallGrowth.ts). */
  setWallGrowth(on: boolean) {
    if (on) restartWallGrowth(this.world);
    else stopWallGrowth(this.world);
    this.emit({ type: "inspect" });
  }

  setAutoSealWalls(on: boolean) {
    const w = this.world;
    if (on) {
      w.flags.add("autoSealWalls");
      this.closeWallGaps();
    } else w.flags.delete("autoSealWalls");
    this.emit({ type: "inspect" });
  }

  toggleGate(id: number) {
    const g = this.world.tribe.walls.find((x) => x.id === id);
    if (g) {
      // a Megalodon gate's jaws are one piece: the whole span opens or shuts together
      const open = !g.open;
      for (const o of g.mega ? this.world.tribe.megaSpan(g) : [g]) this.world.tribe.setGate(o, open, true);
      this.emit({ type: "inspect" });
    }
  }

  /** From a wild animal's card: the nearest free grown-ups (armed ones first) go and attack it. */
  attackSelectedWild() {
    const w = this.world;
    const d = w.dinoById(this.selectedId);
    if (!d || d.owner) return;
    const size = sp(d.species).size;
    const want = Math.max(2, Math.min(8, Math.round(2 + size / 30)));
    const free = w.humans
      .filter((h) => !h.child && !h.stranger && !h.captive && !h.under && h.state !== "down" && h.state !== "operate" && h.hp > 0.35)
      .sort((a, b) => Number(!!b.gear.weapon) - Number(!!a.gear.weapon) || Number(!a.taskId) - Number(!b.taskId) || Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y))
      .slice(0, want);
    if (!free.length) {
      w.toast("🤷", "Nobody's free to fight right now.", d.x, d.y);
      return;
    }
    const cmd = inferCommand(w, free, d.x, d.y - d.z, { dino: d, human: null, dragon: null });
    if (!cmd) {
      w.toast("🤷", "They can't attack that.", d.x, d.y);
      return;
    }
    this.runCommand(cmd, free, null);
    w.toast("⚔️", `${free.length} set out to attack the ${sp(d.species).nick}.`, d.x, d.y);
  }

  /** Send the nearest idle grown-ups to harvest a body. */
  harvestWithIdle(itemId: number) {
    const w = this.world;
    const it = w.items.find((i) => i.id === itemId);
    if (!it?.carcass) return;
    const idle = w.humans
      .filter((h) => !h.child && !h.stranger && !h.taskId && h.state !== "down" && h.state !== "operate")
      .sort((a, b) => Math.hypot(a.x - it.x, a.y - it.y) - Math.hypot(b.x - it.x, b.y - it.y))
      .slice(0, Math.min(4, 1 + Math.floor(it.carcass.size / 45)));
    if (!idle.length) {
      w.toast("🤷", "Nobody's free right now — pick someone and tap the body.");
      return;
    }
    const cmd = inferCommand(w, idle, it.x, it.y - 8, { dino: null, human: null, dragon: null });
    if (cmd) this.runCommand(cmd, idle, null);
    this.selectPeople(idle.map((h) => h.id));
  }

  /** Dev/test helper: drop a dinosaur body (optionally part-harvested, 0..1). */
  debugCarcass(species: SpeciesId, x: number, y: number, k = 0) {
    const w = this.world;
    const d = w.spawnDino(species, x, y);
    if (!d) return null;
    const it = makeCarcass(w, d);
    w.removeDino(d);
    const c = it.carcass!;
    c.meat = c.max.meat * (1 - k);
    c.hide = c.max.hide * (1 - k);
    it.amount = c.meat;
    return it.id;
  }

  /** The forge tab was opened: those recipes aren't "new" any more. */
  seenRecipes() {
    this.world.colony.fresh.clear();
  }

  /** Select whoever lives in a home (and wake them up: there's work to do). */
  selectResidents(id: number) {
    const home = this.world.shelters.find((s) => s.id === id);
    const homeIds = new Set(home ? wingUnits(this.world, home).map((s) => s.id) : [id]);
    const ids = this.world.humans.filter((h) => homeIds.has(h.home) && !h.child && h.state !== "down").map((h) => h.id);
    for (const h of this.world.humans) if (ids.includes(h.id) && (h.state === "hide" || h.state === "sleep" || h.state === "rest")) {
      h.state = "idle";
      h.think = 0;
    }
    this.selectPeople(ids);
  }

  queueForge(id: string) {
    const w = this.world;
    if (w.colony.queue.length >= 8) return;
    w.colony.queue.push(id);
    const it = FORGE_ITEMS.find((f) => f.id === id);
    if (it && !w.colony.canCraft(w, id)) w.toast("⚒️", `${it.name} needs a ${it.at === "blacksmith" ? "Blacksmith" : "Workshop"} first — it'll wait in the queue.`);
  }

  unqueueForge(i: number) {
    const w = this.world;
    if (i === 0) w.colony.craftT = 0;
    w.colony.queue.splice(i, 1);
  }

  private onceKeys = new Set<string>();
  private toastOnce(key: string, icon: string, text: string, fact?: string) {
    if (this.onceKeys.has(key)) return;
    this.onceKeys.add(key);
    this.emit({ type: "toast", icon, text, fact });
  }

  /* ----------------------------- UI API ----------------------------- */

  select(id: number) {
    this.selectedId = id;
  }

  setTool(t: Partial<ToolState>) {
    const prev = this.tool.id;
    this.tool = { ...this.tool, ...t };
    // picking another tool ends the Hand's edit modes (nothing stays half-selected)
    if (this.tool.id !== "hand" && (this.clearAreaMode || this.wallEditMode)) {
      this.clearAreaMode = false;
      this.box = null;
      this.boxPtr = null;
      this.wallEditMode = false;
      this.wallDrag = null;
      this.wallSel.clear();
    }
    const w = this.world;
    // weather + volcano + quake act instantly, then hand back the previous tool
    const back = () => {
      this.tool = { ...this.tool, id: prev === "weather" || prev === "disaster" ? "hand" : prev };
    };
    if (this.tool.id === "weather") {
      if (t.weather && t.weather === w.weather.kind && !w.weather.auto) {
        w.weather.auto = true;
        w.toast("🎲", "Weather is back on surprise mode.");
      } else if (t.weather) {
        w.weather.auto = false;
        w.weather.set(w, t.weather);
        this.audio.play("pop", 0, 0, 0.4);
      }
      back();
    } else if (this.tool.id === "disaster" && t.disaster === "raid") {
      if (w.tribe.danger === "calm") w.toast("🕊️", "Raids are off in Calm mode (change it in the menu).");
      else if (!w.tribe.startRaid(w)) w.toast("🥁", "A raid is already on its way!");
      else this.flyTo(w.camp.x, w.camp.y, Math.min(this.cam.zoom, 0.7));
      back();
    } else if (this.tool.id === "disaster" && t.disaster === "supervolcano") {
      // game-ending: ask first
      if (w.extinction.active) w.toast("🌋", "The world is already ending!");
      else this.emit({ type: "confirmEnd", cause: "supervolcano" });
      back();
    } else if (this.tool.id === "disaster" && t.disaster === "dragon") {
      const dr = w.dragons.summon(w);
      if (!dr) w.toast("🐉", "The sky is crowded enough with dragons!");
      back();
    } else if (this.tool.id === "disaster" && (t.disaster === "volcano" || t.disaster === "quake")) {
      if (t.disaster === "volcano") {
        if (w.fireMountain.phase === "idle") {
          this.flyTo(w.fireMountain.x, w.fireMountain.y + 200, 0.55);
          w.fireMountain.trigger(w);
        } else w.toast("🌋", "The volcano is already busy!");
      } else w.startQuake();
      back();
    }
  }

  /* ----------------------------- tribe API ----------------------------- */

  private availableForJob(h: Human) {
    return !h.child && !h.stranger && !h.captive && !h.under && h.state !== "down" && h.state !== "tossed" && !this.world.mine.pending.has(h.id);
  }

  private changeRole(h: Human, role: Role) {
    if (h.role === role) return;
    const task = this.world.tasks.get(h.taskId);
    if (task) task.people = task.people.filter((id) => id !== h.id);
    h.taskId = 0;
    h.taskStep = 0;
    h.site = "";
    h.order = null;
    h.wantTop = false;
    leaveScorpion(this.world, h);
    if (h.carry && h.carryN > 0) this.world.camp.stock[h.carry] += h.carryN;
    h.carry = null;
    h.carryN = 0;
    h.role = role;
    h.task = null;
    h.think = 0;
    if (!h.under && h.state !== "down" && h.state !== "tossed") go(h, "idle", h.x, h.y);
  }

  setRole(id: number, role: Role) {
    const w = this.world;
    const h = w.humans.find((x) => x.id === id);
    if (!h || h.child) return;
    // assigning one person by hand always works (it's the player's choice), but a Dragon Rider's bond is never
    // broken by it: they keep their dragon, and the panel says what that means
    const dr = protectedRole(w, h) === "dragonRider" && role !== "dragonKeeper" && h.role === "dragonKeeper" ? w.dragons.owned.find((d) => d.partner === h.id || d.keeper === h.id) : null;
    this.changeRole(h, role);
    h.bubble = { text: role === "auto" ? "I'll help wherever!" : `I'm a ${role}!`, t: 2 };
    if (dr) w.toast("🐉", `${h.name} is still bonded to ${dr.name} and still flies it, but won't tend it full-time as a ${ROLES.find((r) => r.id === role)?.name ?? role}. Set them back to Dragon keeper any time.`, h.x, h.y);
    this.audio.play("pop", 0, 0, 0.4);
  }

  setShiftMode(mode: "all" | "split") { this.world.shifts.setMode(this.world, mode); }
  setShiftAuto(auto: boolean) { this.world.shifts.auto = auto; if (auto) this.world.shifts.balance(this.world); }
  assignShift(id: number, shift: "day" | "night") {
    const h = this.world.humans.find((p) => p.id === id);
    if (h) this.world.shifts.assign(this.world, h, shift);
  }
  equipNightSidearm(id: number) {
    const w = this.world;
    const h = w.humans.find((p) => p.id === id);
    if (!h || h.child || h.shift !== "night" || !w.civ.has("nightDefenseGear") || (w.colony.armory.nightSidearm ?? 0) < 1) return;
    const old = h.gear.weapon;
    w.colony.armory.nightSidearm--;
    if (old) w.colony.armory[old] = (w.colony.armory[old] ?? 0) + 1;
    h.gear.weapon = "nightSidearm";
  }

  /** Can bulk job tools (Set number, All, Split evenly) move this person? Protected riders + specialists stay put (duties.ts). */
  private availableForBulk(h: Human) {
    return this.availableForJob(h) && !bulkProtected(this.world, h);
  }

  /** "(3 protected kept their roles)" for the bulk-tool toasts. */
  private keptNote() {
    const n = this.world.humans.filter((h) => this.availableForJob(h) && bulkProtected(this.world, h)).length;
    return n ? ` (${n} protected ${n === 1 ? "rider/specialist kept their role" : "riders/specialists kept their roles"})` : "";
  }

  /** Camp → Jobs: should bulk tools leave Dino Riders / specialists alone? (Dragon Riders always are.) */
  setJobGuard(key: keyof JobGuard, on: boolean) {
    this.world.tribe.jobGuard = { ...this.world.tribe.jobGuard, [key]: on };
    this.emit({ type: "select" });
  }

  /** Set the exact number of available surface adults manually assigned to a duty. */
  setRoleCount(role: Role, requested: number) {
    const people = this.world.humans.filter((h) => this.availableForBulk(h)).sort((a, b) => a.id - b.id);
    const count = Number.isFinite(requested) ? Math.max(0, Math.min(people.length, Math.trunc(requested))) : 0;
    const assigned = people.filter((h) => h.role === role);
    for (const h of assigned.slice(count)) this.changeRole(h, role === "auto" ? "gatherer" : "auto");
    const need = count - Math.min(count, assigned.length);
    const priority = (h: Human) => h.role === "auto" ? 0 : h.role === "gatherer" ? 1 : 2;
    const candidates = people.filter((h) => h.role !== role).sort((a, b) => priority(a) - priority(b) || a.id - b.id);
    for (const h of candidates.slice(0, need)) this.changeRole(h, role);
    this.rallyRoles = null;
    this.world.flags.delete("rallyDinos");
    this.world.toast("👥", `${count} ${count === 1 ? "person" : "people"} assigned to ${role === "auto" ? "Auto" : role}.${this.keptNote()}`);
    return count;
  }

  /** The duties that can be split across right now (dragon-raid jobs need Dragon hunting). */
  splitRoleList(): Role[] {
    const hunting = this.world.camp.learned.has("dragonHunting");
    const fire = this.world.camp.learned.has("firefighting");
    return ROLES.map((r) => r.id).filter((r) => r !== "auto" && (hunting || (r !== "dragonSlayer" && r !== "eggRunner")) && (fire || r !== "firefighter"));
  }

  /** Spread every available adult evenly across all the duties (people already in a job keep it where they can). */
  splitRolesEvenly() {
    const roles = this.splitRoleList();
    const people = this.world.humans.filter((h) => this.availableForBulk(h)).sort((a, b) => a.id - b.id);
    if (!roles.length || !people.length) return 0;
    evenSplit(people, roles).forEach((r, h) => this.changeRole(h, r));
    this.rallyRoles = null;
    this.world.flags.delete("rallyDinos");
    const each = Math.floor(people.length / roles.length);
    this.world.toast("⚖️", `Duties split evenly: ${people.length} people across ${roles.length} jobs (${each}${people.length % roles.length ? `–${each + 1}` : ""} each).${this.keptNote()}`);
    this.emit({ type: "select" });
    return people.length;
  }

  setAllRoles(role: Role) {
    return this.setRoleCount(role, this.world.humans.filter((h) => this.availableForBulk(h)).length);
  }

  /** Next world tap gives this person an order (dino = hunt, ground = guard there). */
  startOrder(id: number) {
    this.orderFor = id;
    this.tool = { ...this.tool, id: "hand" };
  }

  clearOrder(id: number) {
    const h = this.world.humans.find((x) => x.id === id);
    if (h) {
      h.order = null;
      h.think = 0;
    }
  }

  /** jobs from before a rally, so "Stand down" can put everyone back */
  private rallyRoles: Map<number, Role> | null = null;
  private rallyRiders = new Set<number>();

  /** Every grown-up grabs a weapon and defends the camp — tap again to stand down. */
  /** Answer the Yeti warlord's demand: bow + pay gold, hand over workers, or refuse (war). Returns why not, or null. */
  answerYetiDemand(choice: "gold" | "workers" | "refuse") {
    const why = answerDemand(this.world, choice);
    if (!why) this.audio.play(choice === "refuse" ? "drums" : "click", 0, 0, 0.6);
    this.emit({ type: "inspect" });
    return why;
  }

  rally() {
    const w = this.world;
    if (this.rallyRoles) {
      w.flags.delete("rallyDinos");
      for (const h of w.humans) {
        if (this.rallyRiders.has(h.id)) {
          if (h.riding) dismount(w, h);
          const task = w.tasks.get(h.taskId);
          if (task?.kind === "ride") {
            task.people = task.people.filter((id) => id !== h.id);
            h.taskId = 0;
            if (!task.people.length) w.tasks.remove(task);
          }
        }
        const r = this.rallyRoles.get(h.id);
        if (r) {
          h.role = r;
          h.think = 0;
        }
      }
      this.rallyRoles = null;
      this.rallyRiders.clear();
      w.toast("🏳️", "Stand down! Everyone goes back to their jobs.");
      return;
    }
    this.rallyRoles = new Map(w.humans.filter((h) => !h.child).map((h) => [h.id, h.role]));
    let n = 0;
    for (const h of w.humans) {
      if (h.child || h.stranger || h.captive || h.state === "down") continue;
      // Dragon Riders fight from their dragons: the rally never takes their bond's job away (duties.ts)
      if (protectedRole(w, h) === "dragonRider") continue;
      h.role = "guard";
      h.order = null;
      h.think = 0;
      n++;
    }
    w.flags.add("rallyDinos");
    this.rallyRiders = new Set(rallyBattlePets(w));
    w.sfx("drums", w.camp.x, w.camp.y, 0.8);
    w.toast("📣", n ? `RALLY! ${n} fighters advance with ${this.rallyRiders.size} battle dinos!` : "Nobody's old enough to fight yet!");
  }

  allAuto() {
    this.setAllRoles("auto");
  }

  planWalls(kind: "palisade" | "stone") {
    const w = this.world;
    const tech = kind === "palisade" ? "palisade" : "stonewall";
    if (!w.camp.learned.has(tech)) {
      w.toast("🔒", `Invent ${kind === "palisade" ? "Palisade" : "Stone walls"} first!`);
      return 0;
    }
    let n = w.tribe.planRing(w, kind);
    if (kind === "stone") for (const wl of w.tribe.walls) if (wl.kind === "palisade" && !wl.upgrade) { wl.upgrade = true; n++; }
    w.toast(kind === "stone" ? "🧱" : "🪵", n ? `Planned ${n} wall pieces around the camp. Builders, go!` : "The wall is already planned!");
    this.flyTo(w.camp.x, w.camp.y + 30, Math.min(this.cam.zoom, 0.6));
    return n;
  }

  /** A row of bone spikes outside the walls. */
  planSpikes() {
    const w = this.world;
    if (!w.camp.learned.has("spear")) {
      w.toast("🔒", "Invent the Spear first: then the tribe knows how to sharpen bones.");
      return 0;
    }
    const n = w.tribe.planSpikes(w);
    w.toast("🦴", n ? `Planned ${n} bone spikes outside the walls. Builders need ${n * 2} bones: harvest some dinosaurs!` : "Build some walls first (or the spikes are already planned).");
    if (n) this.flyTo(w.camp.x, w.camp.y + 30, Math.min(this.cam.zoom, 0.65));
    return n;
  }

  /** Jump a million years: every species shifts the way its world pushes it. */
  evolve() {
    this.audio.unlock();
    return evolveWorld(this.world);
  }

  setEvoAuto(on: boolean) {
    this.world.evoAuto = on;
    this.world.toast("🧬", on ? "Auto-evolve is ON — a million years pass every few minutes." : "Auto-evolve is off.");
  }

  setDanger(d: Danger) {
    this.world.tribe.danger = d;
    if (d === "calm" && this.world.tribe.raid) {
      for (const id of this.world.tribe.raid.ids) {
        const r = this.world.dinoById(id);
        if (r) r.raider = false;
      }
      this.world.tribe.raid = null;
    }
  }

  setTime(h: number) {
    this.world.time = ((h % 24) + 24) % 24;
  }

  setSeason(id: SeasonId) {
    const w = this.world;
    const previousDay = w.day;
    w.day = dayForSeason(w.day, id);
    w.almanac.jumpCalendar(w, (w.day - previousDay) * 24);
    w.weather.set(w, id === "winter" ? "snow" : id === "autumn" ? "windy" : "clear");
    w.weather.settle(w);
    w.snow.applySeason(w, true);
    const s = seasonAt(w.day).def;
    w.toast(s.icon, `${s.name}: ${s.arrives}`);
    this.emit({ type: "inspect" });
  }
  setSpeed(s: number) {
    this.world.timeSpeed = s;
    this.world.timePaused = s === 0;
  }
  setWeatherAuto(on: boolean) {
    this.world.weather.auto = on;
  }
  /** Back to the seasons' own weather after the player has been playing with the sky. */
  syncWeather() {
    const w = this.world;
    const k = w.weather.syncToSeason(w);
    const s = seasonAt(w.day).def;
    w.toast(s.icon, `Weather follows ${s.name} again: ${WEATHER_LABEL[k].icon} ${WEATHER_LABEL[k].label}`);
  }

  setCampGoal(t: TechId) {
    return this.world.camp.setGoal(this.world, t);
  }

  /** Give the camp a little help (a few of each resource). */
  helpCamp() {
    const s = this.world.camp.stock;
    s.stick += 3;
    s.stone += 2;
    s.grass += 2;
    s.leaves += 2;
    if (this.world.camp.learned.has("axe")) s.wood += 1;
    this.world.sfx("pop", this.world.camp.pileX, this.world.camp.pileY, 0.6);
  }

  feedSelected() {
    const d = this.world.dinoById(this.selectedId);
    if (!d) return;
    const def = sp(d.species);
    const kind = def.diet === "herbivore" ? "fruit" : def.diet === "piscivore" ? "fish" : "meat";
    const it = this.world.addItem(kind, d.x + d.dir * sizeOf(d) * 0.5, d.y + 6, { z: 40 });
    if (def.move === "walk") {
      d.targetId = it.id;
      setState(d, "seekFood", it.x, it.y);
    }
    this.world.sfx("plop", it.x, it.y, 0.6);
  }

  removeSelected() {
    const d = this.world.dinoById(this.selectedId);
    if (d) {
      this.world.particles.burst(P.Poof, d.x, d.y, 8, 50, { size: 12, max: 0.7, color: "rgba(255,255,255,0.9)" });
      this.world.removeDino(d);
    }
  }

  renameSelected(name: string) {
    const d = this.world.dinoById(this.selectedId);
    if (d && name.trim()) d.name = name.trim().slice(0, 18);
  }

  /**
   * The world as save text. A copy made in the last `maxAgeMs` is reused, so a burst of
   * saves (the tab hiding: local + latest slot + cloud) serializes the world only once.
   */
  saveText(maxAgeMs = 0) {
    const now = performance.now();
    const c = this.saveCache;
    if (c && c.world === this.world && now - c.at <= maxAgeMs) return c.text;
    const text = JSON.stringify(this.world.serialize());
    this.saveCache = { world: this.world, at: now, text };
    return text;
  }

  save(auto = false) {
    let json: string;
    try {
      // a save the player asked for is always fresh
      json = this.saveText(auto ? SAVE_SHARE_MS : 0);
    } catch {
      return false;
    }
    const ok = saveWorld(json);
    this.saveCam();
    if (ok && !auto) this.emit({ type: "saved" });
    return ok;
  }

  /** Priority changes must survive a refresh even before the next autosave. */
  private savePriorityChange() {
    this.saveCache = null;
    if (this.save(true)) void putSlot(this.makeSlot("latest"));
  }

  /** A small JPEG of what's on screen (for the saved-games list). */
  thumbnail(): string | undefined {
    try {
      const src = this.canvas;
      const t = document.createElement("canvas");
      t.width = 240;
      t.height = 150;
      const g = t.getContext("2d");
      if (!g || !src.width) return undefined;
      const sw = src.width;
      const sh = src.height;
      const k = Math.max(240 / sw, 150 / sh);
      g.drawImage(src, (240 - sw * k) / 2, (150 - sh * k) / 2, sw * k, sh * k);
      return t.toDataURL("image/jpeg", 0.62);
    } catch {
      return undefined;
    }
  }

  /** Package the world as a saved-games slot. */
  makeSlot(kind: SlotKind, name?: string, group = ""): Slot {
    const w = this.world;
    const h = Math.floor(w.time);
    const m = Math.floor((w.time - h) * 60);
    const clock = `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
    return {
      id: kind === "latest" ? "latest" : newId(),
      kind,
      name: name || (kind === "latest" ? "Latest" : `Day ${w.day} · ${clock}`),
      group: group || (kind === "auto" ? "Autosaves" : kind === "latest" ? "" : "My saves"),
      savedAt: Date.now(),
      day: w.day,
      time: w.time,
      people: w.humans.filter((x) => !x.stranger).length,
      level: CAMP_LEVELS[w.tribe.level].name,
      thumb: this.slotThumb(kind),
      data: this.saveText(SAVE_SHARE_MS),
    };
  }

  /** The "latest" slot is rewritten every autosave: its screenshot only every few minutes. */
  private slotThumb(kind: SlotKind) {
    if (kind !== "latest") return this.thumbnail();
    const now = performance.now();
    const t = this.latestThumb;
    if (t.world !== this.world || now - t.at >= THUMB_EVERY_MS || !t.url) this.latestThumb = { world: this.world, at: now, url: this.thumbnail() };
    return this.latestThumb.url;
  }

  /** The world as a save string + a few headline numbers (for cloud saves). */
  exportSave() {
    const w = this.world;
    return {
      data: this.saveText(SAVE_SHARE_MS),
      meta: {
        day: w.day,
        dinos: w.dinos.length,
        people: w.humans.length,
        level: CAMP_LEVELS[w.tribe.level].name,
        stickers: w.discoveries.size,
      },
    };
  }

  /** Swap in a world from a save string. Returns false if it couldn't be read. */
  importSave(json: string) {
    try {
      const data = JSON.parse(json) as SaveData;
      if (!data || typeof data.v !== "number" || data.v < 1 || data.v > SAVE_VERSION) return false;
      const w = World.deserialize(data);
      // an older world gets the mountain ranges raised into it, once (raiseRanges.ts)
      raiseRanges(w);
      widenWaters(w);
      prepareEasternRealms(w);
      this.world = w;
      this.renderer.setWorld(w);
      this.selectedId = 0;
      this.followId = 0;
      this.orderFor = 0;
      this.selection = [];
      this.inspectRef = null;
      this.lastCmd = null;
      this.carried = null;
      this.rallyRoles = null;
      this.rallyRiders.clear();
      w.flags.delete("rallyDinos");
      this.cam = { ...HOME };
      this.clampCam();
      // (the same world reloaded: back to where they were looking)
      this.restoreCam();
      this.save(true);
      this.emit({ type: "select" });
      return true;
    } catch {
      return false;
    }
  }

  /* ----------------------------- guide bubbles ----------------------------- */

  /** Things on screen right now that a "?" bubble could explain (world coords of the current view). */
  hintTargets(): { key: string; x: number; y: number }[] {
    const w = this.world;
    const out: { key: string; x: number; y: number }[] = [];
    if (this.view === "deep") {
      const m = w.mine;
      const r = this.deep.renderer;
      const { w: sw, h: sh } = r.size;
      const inView = (x: number, y: number) => {
        const p = r.toScreen(this.deep.cam, x, y);
        return p.x > 60 && p.y > 120 && p.x < sw - 60 && p.y < sh - 160;
      };
      const lift = { x: 4 * 32 + 16, y: m.liftY * 32 };
      if (inView(lift.x, lift.y)) out.push({ key: "lift", ...lift });
      const a = r.toWorld(this.deep.cam, 0, 0);
      const b = r.toWorld(this.deep.cam, sw, sh);
      const x0 = Math.max(0, Math.floor(a.x / 32));
      const x1 = Math.min(47, Math.floor(b.x / 32));
      const y0 = Math.max(0, Math.floor(a.y / 32));
      const y1 = Math.min(199, Math.floor(b.y / 32));
      let vein = false;
      let bed = false;
      for (let y = y0; y <= y1 && !(vein && bed); y++)
        for (let x = x0; x <= x1; x++) {
          const i = y * 48 + x;
          const cx = x * 32 + 16;
          const cy = y * 32 + 16;
          if (!vein && m.seen[i] === 2 && m.ore[i] && inView(cx, cy)) {
            out.push({ key: `vein:${i}`, x: cx, y: cy - 10 });
            vein = true;
          }
          if (!bed && m.seen[i] && m.cells[i] === 11 && inView(cx, cy)) {
            out.push({ key: `bedrock:${i}`, x: cx, y: cy - 10 });
            bed = true;
          }
        }
      return out;
    }
    const v = this.renderer.viewRect(this.cam);
    const pad = 80;
    const inView = (x: number, y: number) => x > v.x0 + pad && x < v.x1 - pad && y > v.y0 + pad * 1.6 && y < v.y1 - pad * 2;
    const add = (key: string, x: number, y: number) => {
      if (inView(x, y)) out.push({ key, x, y });
    };
    const c = w.camp;
    const fire = w.campfires.find((f) => f.lit);
    if (fire) add("campfire", fire.x, fire.y - 24);
    add("cave", c.caveX, c.caveY - 30);
    add("pile", c.pileX, c.pileY - 24);
    const site = w.buildSites().find((s) => !s.repair);
    if (site) add(`site:${site.kind}${site.id}`, site.x, site.y - 40);
    const node = w.colony.nodes.find((n) => n.found && inView(n.x, n.y));
    if (node) add(`node:${node.id}`, node.x, node.y - 24);
    if (w.civ.chamberX) add("chamber", w.civ.chamberX, w.civ.chamberY - 50);
    const body = w.items.find((it) => it.kind === "carcass" && inView(it.x, it.y));
    if (body) add(`carcass:${body.id}`, body.x, body.y - 30);
    add("volcano", w.volcano.x, w.volcano.y - 160);
    add("volcano2", w.volcano2.x, w.volcano2.y - 160);
    const egg = w.eggs.find((e) => inView(e.x, e.y));
    if (egg) add(`egg:${egg.id}`, egg.x, egg.y - 20);
    const dino = w.dinos.find((d) => inView(d.x, d.y) && d.state !== "carried");
    if (dino) add(`dino:${dino.id}`, dino.x, dino.y - sizeOf(dino) * 0.7);
    const monk = w.monks.list.find((m) => inView(m.x, m.y));
    if (monk) add("monks", monk.x, monk.y - 40);
    const sand = w.sandFolk.tribes.find((t) => t.found && inView(t.x, t.y));
    if (sand) add(`sandCamp:${sand.id}`, sand.x, sand.y - 80);
    return out;
  }

  /** Screen position of a point in whichever view is showing. */
  screenOf(x: number, y: number) {
    return this.view === "deep" ? this.deep.renderer.toScreen(this.deep.cam, x, y) : this.renderer.toScreen(this.cam, x, y);
  }

  /* ----------------------------- the Deep ----------------------------- */

  /** Go down the mine (zooms into the cave mouth, fades, comes out underground). */
  enterDeep() {
    if (this.view === "deep" || this.dive) return;
    this.flyTo(this.world.camp.caveX, this.world.camp.caveY, Math.min(MAX_ZOOM, 2.2));
    this.select(0);
    this.selection = [];
    this.inspectRef = null;
    this.tool = { ...this.tool, id: "hand" };
    this.dive = { t: 0, to: "deep", switched: false };
    this.audio.play("whoosh", 0, 0, 0.6, 0.6);
  }

  /** Back up to the surface. */
  /** Start the mine over with new rock + minerals (keeps everything already made). */
  deepReset() {
    resetMine(this.world);
    this.deepClearSelection();
    this.world.toast("♻️", "Fresh mine! New rock, caves and mineral veins. Your rooms, lift and everything hauled up are kept.");
  }

  leaveDeep() {
    if (this.view === "surface" || this.dive) return;
    this.dive = { t: 0, to: "surface", switched: false };
    this.cam = { x: this.world.camp.caveX, y: this.world.camp.caveY, zoom: Math.min(MAX_ZOOM, 2) };
    this.flyTo(this.world.camp.caveX, this.world.camp.caveY + 60, 1);
    this.audio.play("whoosh", 0, 0, 0.6, 1.2);
  }

  /** Send up to n people down the mine. */
  deepSend(n: number) {
    const list = pickMiners(this.world, n);
    for (const h of list) sendDown(this.world, h);
    if (!list.length) this.world.toast("⛏️", "Nobody free to send: grown-ups who aren't hurt or busy guarding.");
    else this.world.mine.recall = false;
    this.emit({ type: "select" });
    return list.length;
  }

  /** From a person's card on the surface. */
  sendToDeep(id: number) {
    const h = this.world.humans.find((x) => x.id === id);
    if (!h || !canSend(h)) return false;
    this.world.mine.recall = false;
    const ok = sendDown(this.world, h);
    if (ok) {
      this.world.toast("⛏️", `${h.name} is heading for the cave to go down the mine.`);
      this.select(0);
      this.emit({ type: "select" });
    }
    return ok;
  }

  /** Send the best free pack dinosaur down (trained, small enough for the tunnels). */
  deepSendPack() {
    const w = this.world;
    const best = w.dinos.filter(canSendPack).sort((a, b) => packCap(b) - packCap(a))[0];
    const why = best ? sendPack(w, best) : "No trained hauler small enough for the tunnels (stegos, ankylos, iguanodons, parasaurs, pachys + most trikes fit; the long-necks haul from the cave mouth).";
    if (why) w.toast("🦕", why);
    this.emit({ type: "select" });
  }

  deepRecallPacks() {
    recallPacks(this.world);
    this.emit({ type: "select" });
  }

  deepRecall() {
    recallAll(this.world);
    this.world.toast("⬆️", "Everyone's heading back up the lift.");
    this.emit({ type: "select" });
  }

  /** Pick a room to place (switches to build mode). */
  deepBuild(kind: DeepKind) {
    this.deep.buildKind = kind;
    this.deep.mode = "build";
    this.deep.sel = null;
    this.emit({ type: "select" });
  }

  deepDemolish(id: number) {
    if (demolishDeep(this.world, id)) {
      this.world.toast("🧱", "Taken down — half the materials went back on the stockpile.");
      this.deep.sel = null;
    }
    this.emit({ type: "select" });
  }

  deepMode(mode: "look" | OrderKind | "clear" | "build") {
    this.deep.mode = mode;
    if (mode !== "look") this.deep.sel = null;
    this.emit({ type: "select" });
  }

  /** Put an order on the selected cell (null = remove it). */
  deepOrder(kind: OrderKind | null) {
    const s = this.deep.sel;
    if (s === null) return;
    const why = setOrder(this.world, s % 48, Math.floor(s / 48), kind);
    if (why) this.world.toast("⛏️", why);
    else this.audio.play("click", 0, 0, 0.3);
    this.emit({ type: "select" });
  }

  deepToggleAuto() {
    this.world.mine.autoMine = !this.world.mine.autoMine;
    this.emit({ type: "select" });
  }

  /** Mine sounds (only heard while you're looking down there). */
  private mineSounds() {
    const mine = this.world.mine;
    if (!mine.sfx.length) return;
    if (this.view === "deep") {
      const camRow = this.deep.cam.y / 32;
      for (const e of mine.sfx.slice(0, 4)) {
        const d = Math.abs(Math.floor(e.cell / 48) - camRow);
        const vol = Math.max(0, 1 - d / 25) * (e.s === "boom" ? 1.4 : e.s === "rumble" ? 1 : 0.35);
        if (vol > 0.05) this.audio.play(e.s, this.cam.x, this.cam.y, vol, e.s === "knock" ? 0.8 + Math.random() * 0.4 : 0.8);
      }
    }
    mine.sfx.length = 0;
  }

  deepPing() {
    const why = this.deep.ping(this.world.mine);
    if (why) this.world.toast("📡", why);
    else this.audio.play("chime", 0, 0, 0.5, 0.7);
    this.emit({ type: "select" });
    return why;
  }

  deepUpgradeLift() {
    const why = this.world.mine.upgradeLift(this.world);
    if (why) this.world.toast("🛗", why);
    else {
      this.world.toast("🛗", `The lift now reaches ${this.world.mine.liftMax * 6} ft down!`);
      this.audio.play("build", 0, 0, 0.7);
      this.save(true);
    }
    this.emit({ type: "select" });
    return why;
  }

  deepCallLift(row: number) {
    this.world.mine.callLift(row);
    this.audio.play("hum", 0, 0, 0.4, 1.4);
  }

  deepFocus(x: number | null, row: number) {
    this.deep.focus(x, row);
  }

  deepClearSelection() {
    this.deep.sel = null;
    this.deep.selectMiner(0);
    this.emit({ type: "select" });
  }

  drawDeepMinimap(canvas: HTMLCanvasElement) {
    this.deep.drawMinimap(this.world, canvas);
  }

  /** Muffled surface sounds, dripping water, the deep rumble. */
  private deepAudio(dt: number) {
    const w = this.world;
    this.bedT -= dt;
    if (this.bedT > 0) return;
    this.bedT = 0.25;
    const depth = Math.max(0, this.deep.cam.y / (200 * 32));
    // drips + far-off creaks in the dark
    if (Math.random() < 0.12) this.audio.play("plop", this.cam.x, this.cam.y, 0.12 + Math.random() * 0.12, 0.7 + Math.random() * 0.6);
    if (depth > 0.5 && Math.random() < 0.05) this.audio.play("rumble", this.cam.x, this.cam.y, 0.25, 0.6);
    this.audio.updateBeds({
      rain: w.weather.rain * 0.15,
      wind: 0,
      water: Math.min(1, w.mine.springs.size * 0.3),
      fire: 0,
      night: 0.6,
      day: 0,
      volcano: Math.min(1, depth * depth * 1.2),
    }, 0.25);
  }

  /* ----------------------------- civilization ----------------------------- */

  civInfo(): CivInfo {
    const w = this.world;
    const civ = w.civ;
    const jobs: Record<string, number> = { researcher: 0, shaper: 0, technician: 0, miner: 0 };
    for (const h of w.humans) {
      const r = w.tribe.roleOf(h);
      if (r in jobs) jobs[r]++;
    }
    const grid = new Map<string, { kind: string; icon: string; name: string; n: number; gen: number }>();
    for (const b of w.colony.buildings) {
      if (b.built < 1 || !(b.kind in ENERGY_GEN || b.kind === "condenser" || b.kind === "beamTower" || b.kind === "pylon" || b.kind === "levPad" || b.kind === "resShield" || b.kind === "dragonShield")) continue;
      const d = BUILDINGS[b.kind];
      const g = grid.get(b.kind) ?? { kind: b.kind, icon: d.icon, name: d.name, n: 0, gen: 0 };
      g.n++;
      g.gen += buildingGen(b);
      grid.set(b.kind, g);
    }
    const notes: Record<string, number> = {};
    civ.tuned.forEach((r) => (notes[r] = civ.noteOf(w, r)));
    return {
      path: civ.path,
      chamber: civ.chamberX > 0,
      found: civ.found,
      pending: civ.choicePending,
      ripe: civ.ripe(w),
      current: civ.current ? { id: civ.current, rp: civ.rp, need: civ.rpOf(civ.current), paid: civ.paid, missing: civ.missing(w), cost: civ.costOf(civ.current) } : null,
      done: this.stable("civDone", civ.polygonAge && !civ.done.has("precisionStone") ? [...Array.from(civ.done), "precisionStone" as CivTechId] : Array.from(civ.done)),
      options: civ.options().map((id) => ({ id, cost: civ.costOf(id), rp: civ.rpOf(id), cross: civ.isCross(id) })),
      crossOpen: civ.crossOpen(),
      energy: civ.energy,
      cap: civ.cap,
      gen: civ.gen * (w.weather.storm > 0.3 ? 1.6 : 1),
      use: civ.use,
      strain: civ.strain,
      condensed: civ.condensed,
      tuned: Array.from(civ.tuned),
      notes,
      canExperiment: civ.canExperiment(w),
      jobs,
      grid: Array.from(grid.values()),
      monuments: w.colony.buildings
        .filter((b) => b.kind === "pyramid" || b.kind === "obelisk" || b.kind === "stoneCircle" || b.kind === "resShield" || b.kind === "shelterDeep")
        .map((b) => {
          const st = b.kind === "pyramid" ? PYRAMID_STAGES : null;
          return { id: b.id, icon: BUILDINGS[b.kind].icon, name: BUILDINGS[b.kind].name, built: b.built, stage: st ? (b.stage ?? 0) : 0, stages: st ? st.length : 1, stageName: st ? st[Math.min(b.stage ?? 0, st.length - 1)].name : "", done: b.built >= 1 };
        }),
      megaliths: w.props.filter((p) => p.kind === "megalith").length,
    };
  }

  chooseCivPath(path: Exclude<CivPath, "none">) {
    const ok = this.world.civ.choose(this.world, path);
    if (ok) this.save(true);
    this.emit({ type: "select" });
    return ok;
  }

  setCivResearch(id: CivTechId) {
    const ok = this.world.civ.setResearch(this.world, id);
    if (ok) this.audio.play("pop", 0, 0, 0.4);
    return ok;
  }

  /** Ring a material on the Resonance table at a frequency (plays the tone). */
  civExperiment(r: Resource, freq: number): ExperimentResult {
    const w = this.world;
    const res = w.civ.experiment(w, r, freq);
    if (res.result !== "locked") {
      this.audio.unlock();
      this.audio.tone(freq, r, res.close, res.result === "resonant" ? 1.8 : 0.9);
      if (res.result === "fracture") this.audio.play("crack", 0, 0, 0.8);
      if (res.result === "spark") this.audio.play("zap", 0, 0, 0.7);
      if (res.result === "resonant") window.setTimeout(() => this.audio.play("chime", 0, 0, 0.8), 400);
    }
    return res;
  }

  /** Preview a tone without using the table (the slider's "listen" button). */
  civTone(freq: number, r: string) {
    this.audio.unlock();
    this.audio.tone(freq, r, 0, 0.6);
  }

  /** Fly to the humming chamber; if nobody has looked yet, send the nearest grown-up. */
  goToChamber() {
    const w = this.world;
    const civ = w.civ;
    if (!civ.chamberX) {
      if (!civ.ripe(w)) return "The tribe needs at least 3 grown-ups first.";
      w.civ.update(w, 2.1);
    }
    if (!civ.chamberX) return "Couldn't find the chamber yet — try again soon.";
    this.flyTo(civ.chamberX, civ.chamberY, Math.max(this.cam.zoom, 0.9));
    if (!civ.found) {
      const h = w.humans.filter((x) => !x.child && !x.stranger && x.state !== "down").sort((a, b) => Math.hypot(a.x - civ.chamberX, a.y - civ.chamberY) - Math.hypot(b.x - civ.chamberX, b.y - civ.chamberY))[0];
      if (h) {
        h.order = null;
        h.taskId = 0;
        go(h, "explore", civ.chamberX + 24, civ.chamberY + 16);
        say(h, "I'll look!");
      }
    }
    return null;
  }

  /** The player confirmed: call down the extinction asteroid. */
  triggerExtinction(cause: "asteroid" | "supervolcano" = "asteroid") {
    if (this.view === "deep") this.leaveDeep();
    const ok = this.world.extinction.trigger(this.world, cause);
    if (ok) {
      // the supervolcano is best watched from between the volcano and the camp
      if (cause === "supervolcano") this.flyTo((this.world.camp.x + this.world.fireMountain.x) / 2, (this.world.camp.y + this.world.fireMountain.y) / 2, 0.3);
      else this.flyTo(this.world.camp.x, this.world.camp.y, Math.min(this.cam.zoom, 0.45));
      this.closeInspect();
    }
    return ok;
  }

  /** Close "THE AGE ENDS" and keep watching the ruined world. */
  observeRuins() {
    this.world.extinction.observe();
    this.flyTo(this.world.extinction.x, this.world.extinction.y, 0.4);
  }

  /** Start this same world again from its seed. */
  restartWorld() {
    this.newWorld(this.world.seed);
  }

  newWorld(seed = Math.floor(Math.random() * 1e9)) {
    const keep = { discoveries: this.world.discoveries, unlocked: this.world.unlocked, seen: this.world.seen };
    this.world = new World(seed, true, TERRAIN_GEN);
    widenWaters(this.world);
    // stickers + unlocked species are the player's, not the world's
    this.world.discoveries = keep.discoveries;
    this.world.unlocked = keep.unlocked;
    this.world.seen = keep.seen;
    this.renderer.setWorld(this.world);
    this.selectedId = 0;
    this.followId = 0;
    this.selection = [];
    this.inspectRef = null;
    this.lastCmd = null;
    this.carried = null;
    this.cam = { ...HOME };
    this.clampCam();
    this.save(true);
    this.emit({ type: "select" });
  }

  resetEverything() {
    this.newWorld();
    this.world.discoveries = new Set();
    this.world.seen = new Set();
    this.world.unlocked = new Set(SPECIES.filter((s) => s.starter).map((s) => s.id));
    this.save(true);
  }

  /** last snapshot's arrays/objects, handed out again while their contents are unchanged */
  private kept = new Map<string, unknown>();
  /** Reuse the previous value when nothing in it changed, so memoized UI (the toolbar, the sticker book) can skip re-rendering. */
  private stable<T extends readonly unknown[] | Record<string, unknown>>(key: string, next: T): T {
    const prev = this.kept.get(key) as T | undefined;
    if (prev && shallowSame(prev, next)) return prev;
    this.kept.set(key, next);
    return next;
  }

  snapshot(): Snapshot {
    const w = this.world;
    let selected: Snapshot["selected"] = null;
    const c = w.creatureById(this.selectedId) ?? w.dinos.find((d) => d.id === this.selectedId) ?? w.humans.find((h) => h.id === this.selectedId) ?? null;
    if (c && c.kind === "dino") {
      const def = sp(c.species);
      selected = {
        kind: "dino",
        id: c.id,
        name: c.name,
        species: c.species,
        baby: isBaby(c),
        growth: c.growth,
        ageDays: Math.floor(c.age / 60) + (c.growth < 1 ? 0 : 3),
        hunger: c.hunger,
        thirst: c.thirst,
        health: Math.max(0, c.health),
        energy: c.energy,
        state: c.state,
        mood: moodOf(c),
        speedKmh: Math.round((def.run / TILE) * 3.6 * 2 * c.genes.speed),
        gen: c.gen,
        traits: [
          ...(c.lavaKing ? [{ icon: "👑", name: "Lava King" }] : []),
          // Fire and Ice: how far their side has got in the arms race (armsRace.ts)
          ...(isLavaFolk(c) ? [{ icon: "🔥", name: `Fire lore ${lore(w, "lava").toFixed(1)}` }] : c.species === "yeti" && !c.owner ? [{ icon: "🧊", name: `Ice lore ${lore(w, "yeti").toFixed(1)}` }] : []),
          ...traitsOf(c.genes),
        ],
        genes: { size: c.genes.size, speed: c.genes.speed, tough: c.genes.tough },
        owner: c.owner,
        tame: c.tame,
        ridden: !!c.rider,
        warTraining: c.warTraining ?? 0,
        warArmor: c.warArmor ?? 0,
        work: c.work ? { ...c.work, skills: { ...c.work.skills } } : undefined,
        rideable: RIDEABLE.has(c.species),
        tamingKnown: w.camp.learned.has("taming"),
        rider: (() => {
          const r = c.owner ? riderOf(w, c) : null;
          return r ? { id: r.id, name: r.name, mounted: r.riding === c.id, job: jobSpot(w, r).label } : null;
        })(),
        needsRider: c.owner && riderReady(c) && !riderOf(w, c),
        canClear: canClear(c),
        clearing: c.work?.job === "clear" || this.clearAim === c.id,
        rideAim: this.rideAim === c.id,
      };
    } else if (c && c.kind === "human") {
      let activity = ACTIVITY[c.state] ?? "Busy";
      if (c.state === "gather" && c.task) activity = `Gathering ${c.task}`;
      if (c.state === "walk" && c.task) activity = `Off to get ${c.task === "craft" ? "inventing" : c.task === "build" ? "building" : c.task}`;
      if (c.order?.kind === "hunt") {
        const d = w.dinoById(c.order.id);
        activity = d ? `Hunting the ${sp(d.species).nick}!` : activity;
      } else if (c.order?.kind === "guard") activity = c.order.top ? "Defending from the wall" : "Guarding the spot you picked";
      const task = w.tasks.get(c.taskId);
      const wp = w.tribe.weaponFor(w, c);
      const mount = c.riding ? w.dinoById(c.riding) : null;
      const kinds = new Set<WeaponKind>();
      for (const [id, n] of Object.entries(w.colony.armory)) if (n > 0 && WEAPON_BY_ID[id]) kinds.add(WEAPON_BY_ID[id].kind);
      const hero = w.purpose.heroes.titleOf(c.id);
      selected = {
        kind: "human",
        id: c.id,
        name: c.name,
        title: hero ? { title: hero.title, icon: hero.icon, why: hero.why } : null,
        child: c.child,
        activity: c.state === "down" ? "Knocked out — needs help!" : activity,
        role: c.role,
        autoRole: c.autoRole,
        ordered: !!c.order || !!c.taskId,
        hp: c.hp,
        warmth: c.warmth,
        condition: condition(c),
        weapon: wp ? { id: wp.id, name: wp.name, icon: wp.icon } : null,
        shield: c.gear.shield,
        shieldName: c.gear.shield ? SHIELDS[c.gear.shield - 1]?.name ?? null : null,
        sidearm: c.gear.sidearm && WEAPON_BY_ID[c.gear.sidearm] ? { name: WEAPON_BY_ID[c.gear.sidearm].name, icon: WEAPON_BY_ID[c.gear.sidearm].icon } : null,
        armor: c.gear.armor && ARMOR_BY_ID[c.gear.armor] ? { name: ARMOR_BY_ID[c.gear.armor].name, icon: ARMOR_BY_ID[c.gear.armor].icon } : null,
        helmet: c.gear.helmet && HELMET_BY_ID[c.gear.helmet] ? { name: HELMET_BY_ID[c.gear.helmet].name, icon: HELMET_BY_ID[c.gear.helmet].icon } : null,
        protection: protection(w, c),
        home: w.population.bedLabel(w, c),
        task: task ? { icon: task.icon, label: task.label } : null,
        riding: mount ? `${mount.name} the ${sp(mount.species).nick}` : null,
        canEquip: Array.from(kinds),
        outfit: c.gear.outfit && OUTFIT_BY_ID[c.gear.outfit] ? { id: c.gear.outfit, name: OUTFIT_BY_ID[c.gear.outfit].name, icon: OUTFIT_BY_ID[c.gear.outfit].icon, rain: OUTFIT_BY_ID[c.gear.outfit].rain, warmth: OUTFIT_BY_ID[c.gear.outfit].warmth } : null,
        shift: w.shifts.mode === "all" ? "all" : c.shift ?? "day",
        shiftPowered: w.shifts.poweredOutfit(w, c),
        nightEquipment: c.gear.weapon === "nightSidearm" ? "Night energy sidearm" : c.gear.outfit?.startsWith("night") ? "Night work gear" : null,
        nightSidearmAvailable: c.shift === "night" && w.civ.has("nightDefenseGear") && (w.colony.armory.nightSidearm ?? 0) > 0 && c.gear.weapon !== "nightSidearm",
        partner: c.partner ? w.dinoById(c.partner)?.name ?? null : null,
      };
    }
    const cr = w.camp.crafting;
    return {
      shifts: (() => {
        const people = w.shifts.workers(w).map((h) => ({ id: h.id, name: h.name, job: w.tribe.roleOf(h), shift: h.shift ?? "day" as const, manual: !!h.shiftManual, outfit: h.gear.outfit ?? null, powered: w.shifts.poweredOutfit(w, h) }));
        return { mode: w.shifts.mode, auto: w.shifts.auto, day: w.shifts.mode === "all" ? people.length : people.filter((p) => p.shift === "day").length, night: w.shifts.mode === "all" ? 0 : people.filter((p) => p.shift === "night").length, draw: w.shifts.draw, required: w.shifts.mode === "split" ? people.filter((p) => p.shift === "night" && (p.outfit === "nightLit" || p.outfit === "nightArmor")).length * (w.civ.has("advancedNightOps") ? 0.055 : 0.035) : 0, powered: w.shifts.powered.size, pyramid: w.shifts.pyramid(w), people };
      })(),
      time: w.time,
      day: w.day,
      daylight: w.daylight,
      paused: w.timePaused,
      speed: w.timeSpeed,
      weather: w.weather.kind,
      weatherAuto: w.weather.auto,
      selected,
      followId: this.followId,
      dinos: w.dinos.length,
      humans: w.humans.length,
      eggs: w.eggs.length,
      volcano: w.fireMountain.phase,
      camp: {
        ownedBuilds: this.stable("ownedBuilds", ownedBuildCounts(w)),
        stock: this.stable("stock", { ...w.camp.stock }),
        learned: this.stable("learned", Array.from(w.camp.learned)),
        goal: w.camp.goal,
        crafting: cr ? { tech: cr.tech, prog: Math.min(1, cr.t / cr.dur) } : null,
        shelters: w.shelters.map((s) => ({ stage: s.stage, have: s.have, plan: s.plan, beds: HOUSING[s.tier].cap + (w.civ.has("greatHalls") ? 2 : 0) })),
      },
      discoveries: this.stable("discoveries", Array.from(w.discoveries)),
      chariots: w.colony.chariots.map((c) => ({ id: c.id, hp: Math.round((c.hp / c.maxHp) * 100), trike: !!c.trike })),
      hunt: w.colony.hunt ? {
        phase: w.colony.hunt.phase, formation: w.colony.hunt.formation, start: w.colony.hunt.start,
        alive: w.colony.hunt.crew.filter((m) => w.humans.some((h) => h.id === m.id)).length,
        eggs: w.humans.filter((h) => w.colony.hunt!.crew.some((m) => m.id === h.id) && (h.egg || h.egg2)).length,
        result: w.colony.hunt.result ?? null,
        ready: w.colony.hunt.ready ?? 0,
        need: w.colony.hunt.need ?? 0,
        left: w.colony.hunt.phase === "muster" ? Math.max(0, Math.ceil(MUSTER_FOR - w.colony.hunt.t)) : 0,
        target: huntTargetName(w),
        targetKey: w.colony.hunt.dragon ? `dragon:${w.colony.hunt.dragon}` : w.colony.hunt.camp ? `camp:${w.colony.hunt.camp}` : w.colony.hunt.clan ? `clan:${w.colony.hunt.clan}` : `nest:${w.colony.hunt.nest}`,
        fighting: w.colony.hunt.engage ? huntFoeName(w, w.colony.hunt.engage) : null,
      } : null,
      orphanNests: this.stable("orphanNests", orphanNests(w).map((n) => ({ id: n.id, breed: n.breed, eggs: nestEggs(w, n).length, found: !!n.found }))),
      unlocked: this.stable("unlocked", Array.from(w.unlocked)),
      seen: this.stable("seen", Array.from(w.seen)),
      fps: this.fpsAcc.fps,
      perf: { sim: Math.round(this.perf.sim * 10) / 10, render: Math.round(this.perf.render * 10) / 10 },
      sky: (() => {
        const lv = w.sky.level();
        const def = SKY_LEVELS[lv];
        return { level: lv, name: def.name, icon: def.icon, knowledge: Math.floor(w.sky.knowledge), next: SKY_LEVELS[lv + 1]?.at ?? null, moon: lv >= 1 ? w.sky.moon(w) : null, hits: w.sky.hits, misses: w.sky.misses, watching: !!w.sky.watcher, forecasts: w.almanac.forecasts(w).map((f) => ({ icon: f.icon, text: f.text })) };
      })(),
      season: (() => {
        const s = seasonAt(w.day);
        return { name: s.def.name, icon: s.def.icon, dayOf: s.dayOf, days: SEASON_DAYS, year: s.year };
      })(),
      zones: w.tribe.zones.map((z) => ({ homes: z.homes.length, residents: z.residents, beds: z.beds, fires: z.fires, stores: z.stores })),
      tribe: this.tribeSnapshot(),
      purpose: purposeInfo(w),
      discovery: discoveryInfo(w),
      rivals: {
        clans: w.rivals.clans.map((cl) => {
          const others = w.rivals.clans.filter((o) => o !== cl);
          return {
            id: cl.id,
            name: cl.name,
            color: cl.color,
            size: w.rivals.members(cl.id).length,
            children: w.rivals.members(cl.id).filter((b) => (b.age ?? 180) < 180).length,
            food: Math.floor(cl.food),
            style: cl.style ?? "hide",
            campTier: cl.campTier ?? 0,
            x: cl.x,
            y: cl.y,
            captives: w.rivals.captives(w, cl.id).map((h) => h.name),
            wars: others.filter((o) => w.rivals.relation(o.id, cl.id) === -1).map((o) => o.name),
            pacts: others.filter((o) => w.rivals.relation(o.id, cl.id) === 1).map((o) => o.name),
            bones: Math.floor(cl.bones ?? 0),
            wood: Math.floor(cl.wood ?? 0),
            builds: (Object.entries(cl.builds ?? {}) as [ClanBuild, number][]).filter(([, lv]) => lv > 0).map(([k, lv]) => `${CLAN_BUILDS[k].icon} ${CLAN_BUILDS[k].label}${CLAN_BUILDS[k].max > 1 ? ` ${lv}` : ""}`),
            project: (() => {
              const k = nextProject(cl);
              return k ? CLAN_BUILDS[k].label : null;
            })(),
            traps: w.rivals.traps.filter((t) => t.clan === cl.id && !t.caught).length,
            trained: w.rivals.members(cl.id).filter((b) => (b.skill ?? 0) >= 0.25).length,
            dragonFriend: cl.favor && (cl.favorT ?? 0) > 0 ? w.dragons.byId(cl.favor)?.name ?? "a dragon" : null,
            rite: w.rivals.rite?.clan === cl.id,
            warDinos: w.dinos.filter((d) => d.clan === cl.id).length,
            tech: CLAN_TECH.slice(0, techOf(cl)).map((t) => `${t.icon} ${t.name}`),
            science: Math.round((cl.science ?? 0) * 100),
            holds: w.rivals.holds.filter((h) => h.clan === cl.id).length,
          };
        }),
        catapults: w.rivals.taken.map((c) => ({
          id: c.id, level: c.level, wear: Math.round(c.wear * 100), x: c.x, y: c.y,
          keeper: w.humans.find((h) => h.id === c.keeper)?.name ?? "nobody",
          cost: c.level >= 3 ? "" : Object.entries(upgradeCost(c)).map(([r, n]) => `${n} ${r}`).join(", "),
        })),
      },
      forest: {
        tribes: w.forest.tribes.filter((t) => t.seen || t.found).map((t) => {
          const folk = w.forest.members(t.id);
          const young = folk.filter((b) => (b.age ?? 100) < 100).length;
          return {
            id: t.id, name: t.name, color: t.color, colors: t.colors?.length ? t.colors : [t.color], merges: t.merges ?? 0, found: !!t.found, tier: t.tier, x: t.x, y: t.y, outpost: !!t.parent,
            warriors: t.found ? folk.length - young : 0, young: t.found ? young : 0,
            decks: t.pods.length, decksUp: t.pods.filter((p) => p.hp > 0).length,
            raiding: w.forest.bands.some((b) => b.tribe === t.id && b.mode === "raid"),
            captives: w.forest.captivesOf(w, t).map((h) => h.name),
          };
        }),
        unknown: w.forest.tribes.filter((t) => !t.seen && !t.found).length,
      },
      sea: {
        tribes: w.seaFolk.tribes.filter((t) => t.found).map((t) => {
          const folk = w.seaFolk.members(t.id);
          const young = folk.filter((b) => (b.age ?? 120) < 120).length;
          return {
            id: t.id, name: t.name, color: t.color, colors: t.colors?.length ? t.colors : [t.color], merges: t.merges ?? 0, tier: t.tier, x: t.x, y: t.y, folk: folk.length - young, young,
            dragons: w.dinos.filter((d) => d.seaTribe === t.id && d.health > 0).length,
            farms: t.huts.filter((h) => h.hp > 0 && (h.kind === "pearlBed" || h.kind === "fishPen" || h.kind === "sharkPen")).map((h) => (h.kind === "pearlBed" ? "🦪 pearls" : h.kind === "fishPen" ? "🐟 fish" : "🦈 sharks")),
            pearls: Math.floor(t.pearls ?? 0),
            huts: t.huts.length, hutsUp: t.huts.filter((h) => h.hp > 0).length,
            raiding: w.seaFolk.bands.some((b) => b.tribe === t.id && b.mode === "raid"),
          };
        }),
      },
      orderFor: this.orderFor,
      rallied: this.rallyRoles !== null,
      yetiDemand: yetiDemand(w),
      evolution: { leaps: w.evoLeaps, auto: w.evoAuto, species: speciesStats(w) },
      selection: this.selectionHumans().map((h) => {
        const task = w.tasks.get(h.taskId);
        return { id: h.id, name: h.name, child: h.child, hp: h.hp, condition: condition(h), icon: h.child ? "🧒" : task ? task.icon : h.riding ? "🏇" : (ROLE_ICON[w.tribe.roleOf(h)] ?? "🧔"), activity: task ? task.label : ACTIVITY[h.state] ?? "Busy" };
      }),
      command: this.commandInfo(),
      inspect: this.inspectInfo(),
      inspectPrio: this.inspectPrio(),
      buildQueue: this.buildQueue(),
      needs: supplyNeeds(w),
      forge: this.forgeInfo(),
      colony: {
        buildings: w.colony.buildings.filter((b) => b.built >= 1).length,
        scorpions: w.colony.scorpions.filter((s) => s.built >= 1).length,
        deposits: w.colony.nodes.length,
        found: w.colony.nodes.filter((n) => n.found).length,
        homes: w.shelters.filter((s) => shelterDone(s)).length,
        dragons: w.dragons.list.length,
        strangers: w.humans.filter((h) => h.stranger).length,
        snow: w.snow.total,
        mega: w.fireMountain.megaOn,
      },
      civ: this.civInfo(),
      view: this.view,
      deep: this.view === "deep" ? this.deep.info(w) : null,
      crew: w.mine.crew.length + w.mine.pending.size,
      extinction: {
        phase: w.extinction.phase,
        cause: w.extinction.cause,
        countdown: Math.max(0, w.extinction.countdown()),
        stats: w.extinction.stats,
        shelter: w.colony.finished("shelterDeep"),
        shield: w.colony.finished("resShield"),
        shieldReady: w.colony.finished("resShield") && w.civ.energy >= SHIELD_HOLD,
      },
    };
  }

  private commandInfo(): CommandInfo | null {
    const lc = this.lastCmd;
    if (!lc || performance.now() - lc.at > 7000) return null;
    return {
      icon: lc.cmd.icon,
      label: lc.cmd.label,
      alts: (lc.cmd.alts ?? []).map((a, i) => ({ icon: a.icon, label: a.label, i })),
      weapons: lc.cmd.weapons && lc.cmd.weapons.length > 1 ? lc.cmd.weapons : [],
      weapon: lc.weapon,
      at: lc.at,
    };
  }

  /** The priority control for the structure being inspected: only while it's a building / repair / upgrade site. */
  private inspectPrio(): Snapshot["inspectPrio"] {
    const r = this.inspectRef;
    if (!r) return null;
    const kind = r.kind === "gate" ? "wall" : r.kind;
    const site = this.world.buildSites().find((s) => s.id === r.id && (s.kind === kind || (kind === "shelter" && s.kind === "upgrade")));
    if (!site) return null;
    const key = siteKey(site);
    const matches = this.samePrioritySites(site);
    const sameName = site.kind === "chariot" ? "war chariots" : site.kind === "scorpion" ? "Scorpions" : site.kind === "tower" ? "towers" : site.kind === "wall" ? "walls" : site.kind === "building" ? "buildings of this type" : "homes";
    return { key, p: this.world.priority.get(key), what: site.repair ? "repair" : site.kind === "upgrade" ? "upgrade" : "build", sameCount: matches.length, sameName };
  }

  /** Other queued jobs for the same kind of structure. Building variants stay separate. */
  private samePrioritySites(site: Site): Site[] {
    const buildings = this.world.colony.buildings;
    const buildingKind = site.kind === "building" ? buildings.find((b) => b.id === site.id)?.kind : null;
    return this.world.buildSites().filter((s) => s.kind === site.kind && (s.kind !== "building" || buildings.find((b) => b.id === s.id)?.kind === buildingKind));
  }

  /** Every site waiting on work, most urgent first (then the old order). */
  private buildQueue(): Snapshot["buildQueue"] {
    const w = this.world;
    const name = (s: Site) => {
      if (s.kind === "building") {
        const b = w.colony.buildings.find((x) => x.id === s.id);
        return b ? { icon: BUILDINGS[b.kind].icon, name: BUILDINGS[b.kind].name } : { icon: "🏗️", name: "Building" };
      }
      if (s.kind === "scorpion") return { icon: "🎯", name: "Scorpion (war machine)" };
      if (s.kind === "chariot") return { icon: "🛡️", name: s.repair ? "War chariot repair" : "War chariot upgrade" };
      if (s.kind === "tower") return { icon: "🗼", name: "Watchtower" };
      if (s.kind === "wall") return { icon: "🧱", name: "Wall" };
      return { icon: "🛖", name: s.kind === "upgrade" ? "Home upgrade" : "Home" };
    };
    // walls come in long runs: one row per kind of wall work, the rest are one row each
    const out: Snapshot["buildQueue"] = [];
    let walls = 0;
    for (const s of w.buildSites()) {
      if (s.locked) continue;
      if (s.kind === "wall" && w.priority.get(siteKey(s)) === 1 && walls++ > 0) continue;
      out.push({ key: siteKey(s), ...name(s), need: s.need, repair: s.repair, p: w.priority.get(siteKey(s)) });
    }
    return out.sort((a, b) => b.p - a.p).slice(0, 24);
  }

  /** Set a priority (a wall piece sets the whole run of wall it's part of). */
  setPriority(key: string, p: Prio, scope: "one" | "all" = "one") {
    const w = this.world;
    const site = w.buildSites().find((s) => siteKey(s) === key);
    if (!site) return;
    const matching = scope === "all" ? this.samePrioritySites(site) : [];
    if (scope === "all") {
      for (const item of matching) w.priority.set(siteKey(item), p);
    } else {
      const [kind, id] = key.split(":");
      const wall = kind === "wall" ? w.tribe.walls.find((x) => x.id === Number(id)) : null;
      if (wall) for (const wid of Array.from(wallStretch(w, wall))) w.priority.set(`wall:${wid}`, p);
      else w.priority.set(key, p);
    }
    // everyone has a fresh think straight away, so builders switch to an Urgent job now, not when they're done
    if (p === 3) for (const h of w.humans) h.think = Math.min(h.think, 0.05);
    const info = PRIOS[p];
    if (p >= 2) w.toast(info.icon, scope === "all" && matching.length > 1
      ? `${matching.length} matching jobs set to ${info.name.toLowerCase()} priority.`
      : p === 3 ? "Urgent! Everyone free drops their usual work to gather, haul and build this first." : "High priority: builders + gatherers do this before the rest.");
    this.savePriorityChange();
    this.audio.play("click", 0, 0, 0.35);
    this.emit({ type: "inspect" });
  }

  /** The Deep: the priority newly painted orders get. */
  deepBrush(p: Prio) {
    this.deep.brush = p;
    this.emit({ type: "select" });
  }

  /** The Deep: change the selected cell's order priority. */
  deepOrderPrio(p: Prio) {
    const s = this.deep.sel;
    if (s === null || !this.world.mine.orders.has(s)) return;
    this.world.priority.set(mineKey(s), p);
    this.savePriorityChange();
    this.audio.play("click", 0, 0, 0.3);
    this.emit({ type: "select" });
  }

  /** The Mountain Monks begin their yearly offering now (the 🔔 button). */
  startMonkRite() {
    const why = this.world.monks.startRite(this.world);
    if (why) this.world.toast("🏔️", why);
    else this.flyTo(this.world.monks.home.x, this.world.monks.home.y, Math.max(0.55, Math.min(this.cam.zoom, 0.8)));
    this.emit({ type: "inspect" });
  }

  /* ----------------------------- the minimap ----------------------------- */

  private miniFog: HTMLCanvasElement | null = null;
  private miniFogV = -1;

  /**
   * Draw the minimap: the painted terrain, the fog over land nobody has seen yet, known places,
   * camps (once found), our people + dragons, and the box the main view shows.
   */
  drawMinimap(canvas: HTMLCanvasElement) {
    const w = this.world;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    const sx = W / WORLD_W;
    const sy = H / WORLD_H;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.renderer.mapImage, 0, 0, W, H);
    if (!this.miniFog || this.miniFogV !== w.atlas.version) {
      const f = this.miniFog ?? document.createElement("canvas");
      f.width = ATLAS_W;
      f.height = ATLAS_H;
      const fc = f.getContext("2d")!;
      const img = fc.createImageData(ATLAS_W, ATLAS_H);
      for (let i = 0; i < w.atlas.seen.length; i++) {
        img.data[i * 4] = 22;
        img.data[i * 4 + 1] = 16;
        img.data[i * 4 + 2] = 12;
        img.data[i * 4 + 3] = w.atlas.seen[i] ? 0 : 228;
      }
      fc.putImageData(img, 0, 0);
      this.miniFog = f;
      this.miniFogV = w.atlas.version;
    }
    ctx.drawImage(this.miniFog, 0, 0, W, H);
    const dot = (x: number, y: number, r: number, color: string, ring = "rgba(20,12,6,0.85)") => {
      ctx.fillStyle = ring;
      ctx.beginPath();
      ctx.arc(x * sx, y * sy, r + 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x * sx, y * sy, r, 0, Math.PI * 2);
      ctx.fill();
    };
    // known places (emoji, tiny)
    ctx.font = `${Math.max(9, Math.round(W / 22))}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const p of ATLAS_PLACES) if (p.id !== "camp" && w.atlas.places.has(p.id)) ctx.fillText(p.icon, p.x * TILE * sx, p.y * TILE * sy);
    // the other peoples' camps (only once found)
    for (const t of w.sandFolk.tribes) if (t.found) dot(t.x, t.y, 3, t.color);
    for (const t of w.snowFolk.tribes) if (t.found) dot(t.x, t.y, 3, t.color);
    for (const t of w.forest.tribes) if (t.found) dot(t.x, t.y, 3, t.color);
    for (const t of w.seaFolk.tribes) if (t.found) dot(t.x, t.y, 3, t.color);
    for (const c of w.rivals.clans) if (w.atlas.isSeen(c.x, c.y)) dot(c.x, c.y, 3, c.color ?? "#c0392b");
    for (const n of w.dragons.nests) if (n.found) dot(n.x, n.y, 2.4, n.breed === "ice" ? "#bfe3f7" : "#ff7a3a");
    if (w.monks.found) dot(w.monks.home.x, w.monks.home.y, 3, "#f2b33d");
    // discoveries (sim/discovery.ts): a legend's rumour/tracks (a circle) or the legend, rare finds, caves, wars, mysteries
    const marks = discoveryMarks(w);
    if (marks.length) {
      const small = `${Math.max(8, Math.round(W / 30))}px system-ui, sans-serif`;
      const big = `${Math.max(10, Math.round(W / 19))}px system-ui, sans-serif`;
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 300);
      for (const m of marks) {
        const mx = m.x * sx;
        const my = m.y * sy;
        if (m.r) {
          ctx.save();
          ctx.fillStyle = "rgba(253,230,138,0.16)";
          ctx.beginPath();
          ctx.ellipse(mx, my, Math.max(6, m.r * sx), Math.max(6, m.r * sy), 0, 0, Math.PI * 2);
          ctx.fill();
          // a dark rim under the dashes: it reads on snow and sand as well as on the fog
          ctx.lineWidth = 3;
          ctx.strokeStyle = "rgba(20,12,6,0.55)";
          ctx.stroke();
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = m.color ?? "#fde68a";
          ctx.stroke();
          ctx.restore();
        } else if (m.kind === "legend" || m.kind === "war") {
          ctx.fillStyle = m.kind === "legend" ? `rgba(250,204,21,${0.25 + pulse * 0.35})` : `rgba(248,113,113,${0.2 + pulse * 0.3})`;
          ctx.beginPath();
          ctx.arc(mx, my, 6 + pulse * 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.font = m.kind === "find" || m.kind === "cave" ? small : big;
        // (an emoji takes the fill's alpha in some browsers: draw it opaque)
        ctx.fillStyle = "#000";
        ctx.fillText(m.icon, mx, my);
      }
    }
    // home, our people, our dragons
    dot(w.camp.x, w.camp.y, 4, "#fde68a");
    for (const h of w.humans) if (!h.under && !h.captive && !h.stranger && Math.hypot(h.x - w.camp.x, h.y - w.camp.y) > 500) dot(h.x, h.y, 1.4, "#ffffff", "rgba(20,12,6,0.6)");
    for (const d of w.dragons.owned) dot(d.x, d.y, 2, "#f97316");
    // what the main view shows
    const v = this.renderer.viewRect(this.cam);
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(Math.max(0, v.x0 * sx), Math.max(0, v.y0 * sy), Math.min(W, (v.x1 - v.x0) * sx), Math.min(H, (v.y1 - v.y0) * sy));
  }

  /** Legends worn down with nets + a free enclosure: take them alive (true) or finish them (sim/legends.ts). */
  setLegendCapture(on: boolean) {
    this.world.discovery.legends.capture = on;
  }

  /** The Sky Stone's choices (sim/skyStone.ts): begin preparing, let it pass, call the allies. Returns what happened. */
  skyStone(action: "begin" | "callOff" | "allies"): string {
    const w = this.world;
    const S = w.discovery.skyStone;
    return action === "begin" ? S.begin(w) : action === "callOff" ? S.callOff(w) : S.callAllies(w);
  }

  /** Tapped the minimap (fx, fy: 0..1 across it): the camera glides there. */
  minimapJump(fx: number, fy: number) {
    this.flyTo(Math.max(0, Math.min(1, fx)) * WORLD_W, Math.max(0, Math.min(1, fy)) * WORLD_H);
  }

  private inspectInfo(): InspectInfo | null {
    const w = this.world;
    const r = this.inspectRef;
    if (!r) return null;
    switch (r.kind) {
      case "monks": {
        const mk = w.monks;
        const settled = mk.list.filter((m) => !m.pilgrim);
        const dayInYear = (w.day - 1) % YEAR_DAYS;
        const ACT: Record<string, string> = { rest: "Resting by the huts", meditate: "Meditating round the shrine", walk: "Walking the mountain paths", gaze: "Watching the sky", sleep: "Asleep in their huts", rite: "The offering" };
        const RITE: Record<string, string> = { gather: "Gathering at the shrine", climb: "Walking up to the high ledge", call: "Calling the dragon down", offer: "Walking into the light", depart: "The dragon is leaving", return: "Walking home" };
        return { kind: "monks", id: 0, n: settled.length, pilgrims: mk.list.length - settled.length, activity: ACT[mk.activity] ?? mk.activity, rite: mk.rite ? RITE[mk.rite.phase] ?? mk.rite.phase : null, daysToRite: YEAR_DAYS - 1 - dayInYear, names: settled.map((m) => m.name), found: mk.found };
      }
      case "smokeSpring":
        return { kind: "smokeSpring", id: 0, ...smokeSpringInfo(w) };
      case "orcCamp": {
        const i = r.id;
        const all = w.rivals.brutes.filter((o) => o.orc && o.hp > 0);
        const at = (c: number) => orcCamp(w, c);
        const isHome = (o: Brute) => Math.hypot(o.x - at(o.orcCamp ?? 0).x, o.y - at(o.orcCamp ?? 0).y) < 420;
        const mine = all.filter((o) => (o.orcCamp ?? 0) === i);
        const home = mine.filter(isHome).length;
        // the little map: the burnt lands, east of the ash line
        const x0 = 285 * TILE, w0 = WORLD_W - x0;
        const nx = (x: number) => Math.max(0, Math.min(1, (x - x0) / w0));
        const ny = (y: number) => Math.max(0, Math.min(1, y / WORLD_H));
        const st = campOf(w, i);
        return {
          kind: "orcCamp", id: i, name: ORC_CAMP_NAMES[i] ?? `Orc Camp ${i + 1}`, n: mine.length, home, out: mine.length - home,
          green: mine.filter((o) => o.orc === "green").length, burnt: mine.filter((o) => o.orc === "burnt").length,
          captives: w.rivals.brutes.filter((b) => b.orcPrison && b.orcCaptor && Math.hypot(b.x - at(i).x, b.y - at(i).y) < 500).length,
          built: st.done, of: ORC_PLAN.length,
          camps: ORC_CAMPS.map((_, c) => ({ i: c, name: ORC_CAMP_NAMES[c] ?? `Camp ${c + 1}`, x: nx(at(c).x), y: ny(at(c).y), n: all.filter((o) => (o.orcCamp ?? 0) === c).length })),
          dots: all.map((o) => ({ x: nx(o.x), y: ny(o.y), camp: o.orcCamp ?? 0, home: isHome(o) })),
        };
      }
      case "sandCamp": {
        const t = w.sandFolk.tribe(r.id);
        if (!t) return null;
        const folk = w.sandFolk.members(t.id);
        const young = folk.filter((b) => (b.age ?? 200) < 110).length;
        const counts = new Map<string, number>();
        for (const b of folk) if ((b.age ?? 200) >= 110) counts.set(b.sandRole ?? "fighter", (counts.get(b.sandRole ?? "fighter") ?? 0) + 1);
        const ICON: Record<string, string> = { camel: "🐪", archer: "🏹", fighter: "🗡️", scout: "👁️", dragon: "🐉" };
        return {
          kind: "sandCamp", id: t.id, name: t.name, color: t.color, folk: folk.length - young, young, tier: t.tier,
          roles: Array.from(counts.entries()).map(([k, n]) => ({ icon: ICON[k] ?? "🗡️", name: SAND_ROLE_NAMES[k as keyof typeof SAND_ROLE_NAMES] ?? k, n })),
          camels: w.dinos.filter((d) => d.sandTribe === t.id).length,
          dragons: w.dragons.list.filter((d) => d.sandTribe === t.id).map((d) => d.name),
          raiding: w.sandFolk.bands.some((b) => b.tribe === t.id && b.mode === "raid"),
        };
      }
      case "shelter": {
        const s = w.shelters.find((x) => x.id === r.id);
        if (!s) return null;
        const done = shelterDone(s);
        const units = done ? wingUnits(w, s) : [s];
        const unitIds = new Set(units.map((u) => u.id));
        const t = HOUSING[s.tier];
        const next = HOUSING[s.tier + 1];
        const stages = stagesOf(s);
        const st = stages[s.stage];
        return {
          kind: "shelter",
          id: s.id,
          icon: compoundOf(w, s.id)?.layout === "keep" ? "🏰" : t.icon,
          name: done ? compoundOf(w, s.id)?.layout === "keep" ? "Castle" : s.tier >= 4 ? "Castle wing" : t.name : `${compoundOf(w, s.id)?.layout === "keep" ? "Castle rooms" : s.plan === "castle" ? "Castle wing" : s.plan === "tent" ? "Tent" : "Hut"} (building)`,
          tier: s.tier,
          cap: units.reduce((n, u) => n + HOUSING[u.tier].cap + (w.civ.has("greatHalls") ? 2 : 0), 0),
          addBeds: HOUSING[4].cap + (w.civ.has("greatHalls") ? 2 : 0),
          built: done,
          progress: done ? "" : `${st.label}: ${s.have}/${st.n} ${st.need}`,
          hp: s.hp,
          hearth: t.hearth,
          warmth: t.warmth,
          residents: w.humans.filter((h) => unitIds.has(h.home)).map((h) => ({ id: h.id, name: h.name, child: h.child, inside: (h.state === "hide" || h.state === "sleep" || h.state === "rest") && Math.hypot(h.x - s.x, h.y - s.y - 6) < 30, state: ACTIVITY[h.state] ?? h.state })),
          upgrade: done && next ? { icon: next.icon, name: next.name, cost: next.cost, have: s.upHave, started: s.up } : null,
        };
      }
      case "building": {
        const b = w.colony.buildings.find((x) => x.id === r.id);
        if (!b) return null;
        const d = BUILDINGS[b.kind];
          const stage = b.kind === "pyramid" ? { n: (b.stage ?? 0) + (b.built >= 1 ? 1 : 0), of: PYRAMID_STAGES.length, name: PYRAMID_STAGES[Math.min(b.stage ?? 0, PYRAMID_STAGES.length - 1)].name, next: PYRAMID_STAGES[(b.stage ?? 0) + 1]?.name ?? null } : undefined;
        const gen = buildingGen(b);
        const note = b.built < 1 && d.civ && !w.civ.has(d.civ) ? `🔒 Needs research: ${CIV_TECH[d.civ].icon} ${CIV_TECH[d.civ].name}` : gen && b.built >= 1 ? `⚡ Makes ${gen.toFixed(1)} energy/s${w.weather.storm > 0.3 ? " (storm boost!)" : ""}` : b.kind === "beamTower" && b.built >= 1 ? ((b.cd ?? 0) > 0 ? `Recharging… ${(b.cd ?? 0).toFixed(1)}s` : "Charged and watching") : undefined;
        if (b.kind === "dragonBones") {
          return { kind: "building", id: b.id, bkind: b.kind, icon: d.icon, name: `${b.label ?? "A dragon"}'s bones`, tip: d.tip, built: b.built, hp: b.hp, maxHp: d.hp, cost: buildingCost(b), have: b.have, stage,
            note: b.ours ? `🕊️ ${b.label}, a ${b.breed ?? "fire"} dragon of ours. Remembered here.` : `🏆 ${b.label}, a wild ${b.breed ?? "fire"} dragon brought down by the tribe.` };
        }
        if (b.kind === "dragonShield" && b.built >= 1) {
          const sv = shieldView(w);
          const lv = b.shield ?? { radius: 0, force: 0, eff: 0, speed: 0, link: 0 };
          const shield = {
            r: Math.round(shieldRadius(b)),
            charge: sv.charge.get(b.id) ?? 0,
            powered: sv.powered,
            pushing: Array.from(sv.pushing.values()).includes(b.id),
            linked: shieldLinks(w).filter(([a, c]) => a === b || c === b).length,
            ups: SHIELD_UP_ORDER.map((key) => {
              const cost = SHIELD_UPS[key].cost(lv[key]);
              return { key, icon: SHIELD_UPS[key].icon, name: SHIELD_UPS[key].name, tip: SHIELD_UPS[key].tip, lvl: lv[key], max: SHIELD.max, cost, ok: lv[key] < SHIELD.max && w.colony.affordable(w, cost) };
            }),
          };
          const shNote = !sv.powered ? "🔌 No energy: the field is down. Dragons fly straight through until the grid recharges." : shield.pushing ? "〰️ Humming hard: pushing a dragon away." : shield.charge > 0 ? "⚡ Charging: a dragon is coming in." : "🛡️ On watch: the field wakes when a dragon comes near.";
          return { kind: "building", id: b.id, bkind: b.kind, icon: d.icon, name: d.name, tip: d.tip, built: b.built, hp: b.hp, maxHp: d.hp, cost: buildingCost(b), have: b.have, stage, note: shNote, shield };
        }
        if (b.kind === "zoo" && b.built >= 1) {
          const zoo = { ...zooView(w, b), dread: dreadLabel(dreadOf(w)) };
          return { kind: "building", id: b.id, bkind: b.kind, icon: d.icon, name: zoo.beast ? `Zoo: the ${zoo.beast.name}` : d.name, tip: d.tip, built: b.built, hp: b.hp, maxHp: d.hp, cost: buildingCost(b), have: b.have, stage,
            note: zoo.beast?.hungry ? "🍖 It's hungry and there's no meat or fish in the stores. A starving beast breaks out." : undefined, zoo };
        }
        if (b.kind === "museum" && b.built >= 1) {
          const m = w.discovery.museum;
          return { kind: "building", id: b.id, bkind: b.kind, icon: d.icon, name: d.name, tip: d.tip, built: b.built, hp: b.hp, maxHp: d.hp, cost: buildingCost(b), have: b.have, stage,
            note: `🏛️ ${m.pieces.size} finds on show, worth ${m.value(w)}. Tap 🏛️ in the top bar to walk round it.` };
        }
        if ((b.kind === "observatory" || b.kind === "wonderHall") && b.built >= 1) {
          const next = w.discovery.skyLore.next;
          const note = b.kind === "observatory"
            ? `🔭 A Great Work. The sky watchers learn twice as fast here.${next?.told && !next.done ? ` Foretold: ${SKY_EVENTS[next.kind].name.toLowerCase()}.` : ""} (Trophy Hall → Sky)`
            : `✨ A Great Work. The collection is worth ${w.discovery.museum.value(w)} with this wing.`;
          return { kind: "building", id: b.id, bkind: b.kind, icon: d.icon, name: d.name, tip: d.tip, built: b.built, hp: b.hp, maxHp: d.hp, cost: buildingCost(b), have: b.have, stage, note };
        }
        if (b.kind === "healer" && b.built >= 1) {
          const ward = wardView(w, b);
          const full = ward.patients.length >= ward.beds;
          return { kind: "building", id: b.id, bkind: b.kind, icon: ward.icon, name: ward.name, tip: `Hurt people take a bed here for a short stay (about ${ward.stay}s from badly hurt) and walk out mended. ${HEALER_TIERS[ward.level - 1].tip}`, built: b.built, hp: b.hp, maxHp: d.hp, cost: buildingCost(b), have: b.have, stage,
            note: full && ward.waiting ? `🛏️ Full: ${ward.waiting} more waiting at home. Make it bigger or build another.` : undefined, ward };
        }
        return { kind: "building", id: b.id, bkind: b.kind, icon: d.icon, name: d.name, tip: d.tip, built: b.built, hp: b.hp, maxHp: d.hp, cost: buildingCost(b), have: b.have, stage, note };
      }
      case "scorpion": {
        const s = w.colony.scorpions.find((x) => x.id === r.id);
        if (!s) return null;
        const t = SCORPION_TIERS[s.tier - 1];
        const next = SCORPION_TIERS[s.tier];
        const crew = s.crew ? w.humans.find((h) => h.id === s.crew) : null;
        const cond = scorpionCondition(s);
        const obsBlock = obsidianProblem(w, s);
        return {
          kind: "scorpion",
          condition: CONDITION_LABEL[cond],
          conditionTone: cond === "healthy" ? "good" : cond === "damaged" ? "warn" : cond === "blueprint" ? "info" : "bad",
          working: scorpionWorks(w, s),
          obsidian: !!s.obsidian,
          obsidianOffer: s.obsidian ? null : { cost: OBSIDIAN_SHIELD.cost, fitting: !!s.obsidianUp, blocked: s.obsidianUp ? null : s.up ? "Finish the upgrade first" : obsBlock },
          id: s.id,
          drone: !!s.drone,
          name: t.name,
          tier: s.tier,
          built: s.built,
          hp: s.hp,
          maxHp: scorpionMaxHp(s),
          crew: crew ? crew.name : null,
          mount: s.mount,
          cost: scorpionCost(s),
          have: s.have,
          next: next && !s.obsidianUp ? { name: next.name, cost: next.cost, locked: next.at === "blacksmith" && !w.colony.finished("blacksmith") } : null,
          upgrading: s.up,
        };
      }
      case "gate": {
        const g = w.tribe.walls.find((x) => x.id === r.id);
        if (!g) return null;
        return { kind: "gate", id: g.id, open: g.open, auto: g.auto, mega: !!g.mega, hp: g.hp, maxHp: wallMaxHp(g), material: g.mega ? "Megalodon" : g.bone ? "Bone" : g.kind === "lava" ? "Lava-stone" : g.kind === "polygon" ? "Polygon" : g.kind === "stone" ? "Stone" : "Wooden" };
      }
      case "wall": {
        const wl = w.tribe.walls.find((v) => v.id === r.id);
        return wl ? { kind: "wall", id: wl.id, material: wl.kind === "lava" ? "Lava-stone" : wl.kind, part: wl.part, built: wl.built, hp: wl.hp, maxHp: wallMaxHp(wl) } : null;
      }
      case "farm": {
        const f = w.tribe.farms.find((v) => v.id === r.id);
        return f ? { kind: "farm", id: f.id, crop: BERRIES.find((b) => b.crop === f.crop)?.name ?? f.crop ?? "wheat", growth: f.growth, planted: f.planted } : null;
      }
      case "carcass": {
        const it = w.items.find((x) => x.id === r.id);
        if (!it?.carcass || !it.species) return null;
        const cc = it.carcass;
        const left = (["meat", "hide", "bone", "tooth"] as const).filter((k) => cc.max[k] > 0).map((k) => ({ r: k, n: Math.round(cc[k]), max: cc.max[k] }));
        return { kind: "carcass", id: it.id, name: sp(it.species).nick, stage: STAGE_LABEL[carcassStage(cc)], left, working: w.humans.filter((h) => h.targetId === -it.id).length, burnt: cc.burnt, fresh: Math.max(0, Math.round(120 - it.t)) };
      }
      case "wagon": {
        const g = w.colony.wagons.find((x) => x.id === r.id);
        if (!g) return null;
        const foe = g.target ? w.dinoById(g.target) : null;
        return {
          kind: "wagon", id: g.id, hp: Math.round((g.hp / g.maxHp) * 100), tank: Math.round(g.tank), tankMax: g.tankMax, mode: WAGON_MODE_LABEL[g.mode], auto: g.auto,
          crew: g.crew.map((id) => w.humans.find((h) => h.id === id)?.name).filter((n): n is string => !!n), crewNeed: WAGON_CREW, stoned: g.stoned,
          lava: lavaInReach(w, g), water: Math.floor(w.camp.stock.water), target: foe ? foe.name : null,
        };
      }
      case "nest": {
        const n = w.dragons.nests.find((x) => x.id === r.id);
        if (!n) return null;
        const pool = raidPool(w);
        const parent = parentOf(w, n);
        const hunt = w.colony.hunt;
        const here = !!hunt && hunt.nest === n.id;
        return {
          kind: "nest", id: n.id, breed: n.breed ?? "fire", eggs: nestEggs(w, n).length, young: w.dragons.list.filter((d) => d.young && d.nest === n.id).length,
          parent: parent?.name ?? null, home: !!parent && parent.state === "perch",
          cars: pool.cars.length, seats: pool.seats, dragonRiders: pool.dragonRiders.length, dinoRiders: pool.dinoRiders.length, fillers: Math.min(pool.fillers.length, pool.seats),
          busy: !!hunt, here,
          why: here ? "The unit is on its way to this nest." : hunt && hunt.phase !== "muster" && hunt.phase !== "march" ? "A unit is already fighting elsewhere." : !hunt && !pool.cars.length ? (w.colony.chariots.length ? "The war chariots need a tamed Triceratops to pull them (or repairs)." : "Build a war chariot first (Build → Defense).") : null,
        };
      }
      case "chariot": {
        const c = w.colony.chariots.find((x) => x.id === r.id);
        if (!c) return null;
        const pool = raidPool(w);
        return {
          kind: "chariot", id: c.id, hp: Math.round((c.hp / c.maxHp) * 100), trike: !!c.trike, warTrikes: !w.flags.has("warTrikes"), driver: driverOf(w, c)?.name ?? null, crew: w.humans.filter((h) => h.chariot === c.id).length,
          duty: w.colony.hunt ? null : DUTY_LABEL[chariotDuty(c)],
          name: chariotTier(c).name, icon: chariotTier(c).icon, parked: chariotParked(w, c), repairKey: `chariot:${c.id}`,
          why: !c.trike ? "No Triceratops to pull it: tame one and it's harnessed by itself." : c.hp <= c.maxHp * 0.3 ? "Too badly damaged to ride out (it needs over 30%): repair it first." : null,
          next: (() => {
            const n = nextChariotTier(c);
            return n ? { name: n.name, icon: n.icon, tip: n.tip, cost: n.cost, hp: n.hp } : null;
          })(),
          up: !!c.up, have: c.have ?? {}, upProblem: chariotUpgradeProblem(w, c),
          cars: pool.cars.length, seats: pool.seats, dragonRiders: pool.dragonRiders.length, dinoRiders: pool.dinoRiders.length, fillers: pool.fillers.length,
          targets: raidTargets(w).map((t) => ({ ...t, dist: Math.round(t.dist) })), busy: !!w.colony.hunt,
        };
      }
      case "tower": {
        const t = w.tribe.towers.find((x) => x.id === r.id);
        if (!t) return null;
        const guards = w.humans.filter((h) => h.level === 1 && w.nav.isTower(Math.floor(h.y / TILE) * 160 + Math.floor(h.x / TILE)) && Math.abs(h.x - t.x) < 40).length;
        const upTo = nextTowerTier(w, t);
        const done = t.stage >= 3;
        return {
          kind: "tower", id: t.id, stage: t.stage, hp: t.hp, maxHp: towerMaxHp(t), guards, stone: !!t.stone, lava: !!t.lava, up: !!t.up, watch: !!t.watch, lookout: lookoutOf(w, t)?.name ?? null,
          canUpgrade: !t.up && !!upTo, upCost: towerUpCost(t).n, upTo: t.up ? (t.stone ? "lava" : "stone") : upTo, upNeed: towerUpCost(t).need,
          locked: !t.lava && done && !t.up && !w.camp.learned.has("stonewall") ? "Invent Stone walls to rebuild towers in stone (then lava stone)." : null,
        };
      }
    }
  }

  private forgeInfo(): Snapshot["forge"] {
    const w = this.world;
    const c = w.colony;
    const nameOf = (id: string) => FORGE_ITEMS.find((f) => f.id === id);
    return {
      queue: c.queue.map((id) => ({ id, name: nameOf(id)?.name ?? id, icon: nameOf(id)?.icon ?? "⚒️", ok: c.canCraft(w, id) })),
      armory: Object.entries(c.armory)
        .filter(([, n]) => n > 0)
        .map(([id, n]) => ({ id, name: nameOf(id)?.name ?? id, icon: nameOf(id)?.icon ?? "⚒️", n })),
      items: FORGE_ITEMS.map((f) => {
        const done = f.cat === "kits" && c.kits.has(f.id);
        const can = c.canCraft(w, f.id);
        const why = done ? "Done ✓" : can ? null : f.tech && !w.camp.learned.has(f.tech) ? `Invent ${f.tech}` : f.civ && !w.civ.has(f.civ) ? `Research ${CIV_TECH[f.civ].name}` : f.at === "blacksmith" ? "Needs a Blacksmith" : f.at === "workshop" ? "Needs a Workshop" : f.at === "tannery" ? "Needs a Hide rack" : null;
        return { id: f.id, name: f.name, icon: f.icon, tier: f.tier, cost: f.cost, at: f.at, can, why, cat: f.cat, tip: f.tip, fresh: c.fresh.has(f.id), done };
      }),
      hasTannery: c.finished("tannery"),
      hasWorkshop: c.finished("workshop"),
      hasSmith: c.finished("blacksmith"),
    };
  }

  private tribeSnapshot(): Snapshot["tribe"] {
    const w = this.world;
    const t = w.tribe;
    const lv = CAMP_LEVELS[t.level];
    const raid = t.raid;
    let left = 0;
    let rx = w.camp.x;
    let ry = w.camp.y;
    if (raid) {
      for (const id of raid.ids) {
        const d = raid.by === "brute" ? w.rivals.byId(id) : w.dinoById(id);
        if (d && (d.kind === "brute" ? d.raid || d.captive > 0 : d.raider)) {
          left++;
          rx = d.x;
          ry = d.y;
        }
      }
    }
    return {
      level: t.level,
      levelName: lv.name,
      levelIcon: lv.icon,
      next: t.nextLevel(w),
      capacity: t.capacity(w),
      danger: t.danger,
      jobGuard: t.jobGuard,
      evolution: t.evolution,
      raidsWon: t.raidsWon,
      raid: raid ? { phase: raid.phase, label: raid.label, left, x: rx, y: ry, t: raid.t, brutes: raid.by === "brute" } : null,
      people: w.humans.map((h) => ({ id: h.id, name: h.name, child: h.child, role: h.role, autoRole: h.autoRole, state: h.state, hp: h.hp, condition: condition(h), task: w.tasks.get(h.taskId)?.label ?? null, stranger: h.stranger, availableForJob: this.availableForJob(h), protectedAs: h.child ? null : protectedRole(w, h), guarded: !h.child && !!bulkProtected(w, h), title: w.purpose.heroes.titleOf(h.id)?.title ?? null })),
      walls: {
        built: t.walls.filter((x) => x.built >= 1 && x.hp > 0).length,
        planned: t.walls.length,
        damaged: t.walls.filter((x) => x.built >= 1 && x.hp < (x.kind === "stone" ? 300 : 110)).length,
      },
      farms: t.farms.length,
      towers: t.towers.filter((x) => x.stage >= 3).length,
    };
  }

  /** Where landmarks are, for the places menu. */
  static places() {
    return [
      { id: "camp", icon: "🏕️", label: "Cave camp", x: LM.camp.x, y: LM.camp.y + 2, zoom: 1 },
      { id: "lake", icon: "🏞️", label: "Lake", x: LM.lake.x, y: LM.lake.y, zoom: 0.7 },
      { id: "waterfall", icon: "💦", label: "Waterfall", x: LM.waterfall.x, y: LM.waterfall.y + 2, zoom: 1.1 },
      { id: "volcano", icon: "🌋", label: "Volcano", x: LM.volcano.x, y: LM.volcano.y + 6, zoom: 0.55 },
      { id: "nest", icon: "🥚", label: "Nests", x: LM.nest.x, y: LM.nest.y, zoom: 1 },
      { id: "feeding", icon: "🌿", label: "Feeding grounds", x: LM.feeding.x, y: LM.feeding.y, zoom: 0.8 },
      { id: "swamp", icon: "🐊", label: "Swamp", x: LM.swamp.x, y: LM.swamp.y, zoom: 0.7 },
      { id: "beach", icon: "🏖️", label: "Beach", x: LM.beach.x, y: LM.beach.y + 8, zoom: 0.7 },
      { id: "jungle", icon: "🌴", label: "Jungle", x: LM.jungle.x, y: LM.jungle.y, zoom: 0.7 },
      { id: "forest", icon: "🌲", label: "Dark forest", x: LM.forest.x, y: LM.forest.y, zoom: 0.8 },
      { id: "grass", icon: "🌾", label: "Grasslands", x: LM.grass.x, y: LM.grass.y, zoom: 0.65 },
      { id: "lava", icon: "🪨", label: "Lava fields", x: LM.lavaField.x, y: LM.lavaField.y, zoom: 0.7 },
    ].map((p) => ({ ...p, x: p.x * TILE, y: p.y * TILE }));
  }
}
