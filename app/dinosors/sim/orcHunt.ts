import { sp } from "../data/species";
import { isLavaBeast } from "./lavaBeastKinds";
import { atLeisure, NIGHT_HUNGER, orcCampLife } from "./orcCampLife";
import { addStone, GUARD_R, hasTools, homeGuard, settlementWork, TOOL_HIT } from "./orcSettlement";
import { dies } from "./death";
import { sizeOf } from "./dinos";
import { hurtHuman } from "./injury";
import { orcCamp, lavaWarActive, captureSnow } from "./lavaOrcs";
import { orcAnticStep } from "./orcAntics";
import { peaceAt } from "./hotSprings";
import { type Monk } from "./monks";
import { P } from "./particles";
import { moveBrute, setB, say } from "./rivals";
import { hitDino } from "./tribe";
import { rememberAttack } from "./combatResponse";
import { MAP_W, MAP_H, T, TILE, type Brute, type Dino, type Human } from "./types";
import type { World } from "./world";

type Prey = Human | Brute | Dino | Monk;
interface Pack { id: number; target: number; kind: Prey["kind"]; thinkAt: number; x: number; y: number; banned?: Map<number, number>; rallySince?: number }

/** When each orc last landed a blow (it's only "fighting", stood still at its prey, if it really is hitting it). */
const hitAt = new WeakMap<Brute, number>();
const FIGHTING_S = 3;
/** The pack's leader waits this long at most for a straggler (one wedged in the rocks would keep it stood forever). */
const RALLY_MAX = 6;
/** Within this of its camp, an orc at leisure is at the games (stood about on purpose: not stuck). */
const CAMP_STILL_R = 260;
/** When each orc was last got out of the rocks; stuck again within AGAIN_S, it's put back at its camp. */
const unstuckAt = new WeakMap<Brute, number>();
const AGAIN_S = 60;

/**
 * Not getting stuck in the mountains: an orc that's barely moved in STUCK_S while it's meant to be going somewhere
 * makes its pack give up on what it was after (that one's out of reach: BAN_S) and go for something else; stuck for
 * UNSTICK_S it steps out onto the nearest open ground and heads home.
 */
export const STUCK_S = 5;
const UNSTICK_S = 9;
const BAN_S = 90;
/** It counts as getting somewhere if it's moved this far (px). */
const PROGRESS = 40;
const progress = new WeakMap<Brute, { x: number; y: number; at: number }>();

/** How long this orc's been getting nowhere (s), while it's meant to be on the move. */
export function stuckFor(w: World, b: Brute) {
  const p = progress.get(b);
  if (!p || w.elapsed < p.at) {
    progress.set(b, { x: b.x, y: b.y, at: w.elapsed });
    return 0;
  }
  if (Math.hypot(b.x - p.x, b.y - p.y) > PROGRESS) {
    p.x = b.x;
    p.y = b.y;
    p.at = w.elapsed;
    return 0;
  }
  return w.elapsed - p.at;
}

/** The nearest open ground a pack can walk on (px), from (x, y), or null. */
function openGround(w: World, x: number, y: number, r = 6) {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  for (let d = 1; d <= r; d++) for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const px = (tx + Math.round(Math.cos(a) * d) + 0.5) * TILE;
    const py = (ty + Math.round(Math.sin(a) * d) + 0.5) * TILE;
    if (w.nav.passable("dino", px, py) && w.nav.passable("dino", px + TILE, py) && w.nav.passable("dino", px - TILE, py) && w.nav.passable("dino", px, py + TILE) && w.nav.passable("dino", px, py - TILE)) return { x: px, y: py };
  }
  return null;
}
/** Has this orc's progress been reset (it's got out, or it's been given a new start)? */
function resetProgress(w: World, b: Brute) {
  progress.set(b, { x: b.x, y: b.y, at: w.elapsed });
}
const packs = new WeakMap<World, Map<number, Pack>>();
const burnAt = new WeakMap<Brute, number>();
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
export const orcPackId = (b: Brute) => b.orcPack ?? (b.orcCamp ?? 0) * 10 + Math.floor((b.id % 100) / 3);
const preyById = (w: World, id: number, kind: Prey["kind"]) => kind === "monk" ? w.monks.byId(id) : kind === "human" ? w.humans.find((h) => h.id === id) : kind === "brute" ? w.rivals.byId(id) : w.dinos.find((d) => d.id === id);

function edible(e: Prey) {
  if (e.kind === "monk") return (e.hp ?? 1) > 0 && e.glow <= 0 && e.z < 8;
  if (e.kind === "human") return !e.under && !e.aloft && !e.chariot && !e.riding && !e.captive && !e.hung && !e.yetiHeld && !e.snatched && e.level === 0;
  if (e.kind === "brute") return !e.orc && !e.orcCaptor && e.hp > 0 && !e.snatched && !e.falling && !e.boat && !e.onDragon && e.z < 12;
  // (never the Lava Monsters nor the lava lands' beasts: the orcs share the lava lands with them in peace. The Stone
  //  People though: smashed up for their stone, orcSettlement.ts)
  return e.species !== "lavaFolk" && !isLavaBeast(e) && !e.under && !e.caged && !e.netted && e.health > 0 && e.state !== "carried" && e.state !== "faint" && e.z < 12 && sp(e.species).move !== "swim";
}

/** Three-orc hunting packs share a quarry and travel as a group instead of milling separately at camp. */
export function orcPack(w: World, b: Brute): Pack {
  let all = packs.get(w); if (!all) packs.set(w, (all = new Map()));
  const id = orcPackId(b);
  let pack = all.get(id);
  if (!pack) all.set(id, (pack = { id, target: 0, kind: "human", thinkAt: 0, x: b.x, y: b.y }));
  const old = preyById(w, pack.target, pack.kind);
  if (old && edible(old) && w.elapsed < pack.thinkAt) return pack;
  pack.thinkAt = w.elapsed + 2;
  const war = lavaWarActive(w);
  let best = Infinity, prey: Prey | null = null;
  const banned = pack.banned;
  const consider = (e: Prey) => {
    if (!edible(e)) return;
    // (one they couldn't get at, up in the mountains: left alone a while)
    if (banned && (banned.get(e.id) ?? 0) > w.elapsed) return;
    // (nor one soaking at a hot spring: no harm can be done there, they'd only stand there swinging at it)
    if (peaceAt(w, e.x, e.y)) return;
    const snow = e.kind === "brute" && e.snow || e.kind === "dino" && e.species === "yeti";
    // (the Stone People: the orcs go for them first, they want the stone)
    const rock = e.kind === "dino" && e.species === "stoneFolk";
    const score = dist(b, e) * (war && snow ? 0.45 : rock ? 0.5 : 1) + (e.kind === "dino" && sizeOf(e) > 110 && !rock ? 180 : 0);
    if (score < best) { best = score; prey = e; }
  };
  for (const h of w.humans) consider(h);
  for (const m of w.monks.list) consider(m);
  for (const o of w.rivals.brutes) consider(o);
  for (const d of w.dinos) consider(d);
  const found = prey as Prey | null;
  const assets = [
    ...w.colony.buildings, ...w.shelters, ...w.tribe.farms, ...w.tribe.towers,
    ...w.snowFolk.tribes.flatMap((t) => t.lodges.filter((l) => l.hp > 0)),
    ...w.sandFolk.tribes.flatMap((t) => t.tents.filter((l) => l.hp > 0)),
    ...w.forest.tribes.flatMap((t) => t.pods.filter((l) => l.hp > 0)), ...w.monks.places,
    ...w.rivals.clans,
    ...(Object.values(w.camp.stock).some((n) => n > 0) ? [{ x: w.camp.pileX, y: w.camp.pileY }] : []),
  ];
  const site = assets.sort((a, z) => dist(a, b) - dist(z, b))[0];
  if (site && (!found || dist(b, site) < 250 && dist(b, found) > 500)) { pack.target = 0; pack.x = site.x; pack.y = site.y; }
  else if (found) { pack.target = found.id; pack.kind = found.kind; pack.x = found.x; pack.y = found.y; }
  else {
    pack.target = 0;
    const home = orcCamp(w, b.orcCamp ?? 0);
    // roaming: somewhere round home they can actually get to (open ground, a clear walk from home), never up in the peaks
    pack.x = home.x;
    pack.y = home.y;
    for (let k = 0; k < 8; k++) {
      const a = id * 2.3 + Math.floor(w.elapsed / 15) * 1.7 + k * 0.8;
      const r = 900 - k * 80;
      const x = Math.max(2 * TILE, Math.min((MAP_W - 3) * TILE, home.x + Math.cos(a) * r));
      const y = Math.max(3 * TILE, Math.min((MAP_H - 6) * TILE, home.y + Math.sin(a) * r * 0.72));
      if (openGround(w, x, y, 0) || (w.nav.passable("dino", x, y) && w.nav.lineClear("dino", home.x, home.y, x, y))) {
        pack.x = x;
        pack.y = y;
        break;
      }
    }
  }
  return pack;
}

function meal(w: World, b: Brute, prey: Prey) {
  b.orcMeals = (b.orcMeals ?? 0) + 1;
  b.orcHunger = Math.max(0, (b.orcHunger ?? 0.6) - 0.7);
  b.orcFeast = 3;
  b.hp = Math.min(1, b.hp + 0.12);
  say(b, "Food for the pack!", 2);
  w.particles.burst(P.Poof, prey.x, prey.y, 8, 35, { size: 9, max: 0.8, color: "#ae9976" });
  if (prey.kind === "human") dies(w, prey, `${prey.name} was eaten by an orc hunting pack.`);
  else if (prey.kind === "dino") {
    // A pack consumes the carcass rather than leaving an untouched duplicate meal.
    const corpses = w.items.filter((i) => i.carcass && dist(i, prey) < 40);
    for (const corpse of corpses) w.items.splice(w.items.indexOf(corpse), 1);
  }
}

/** A Stone Person smashed apart: no meal in it, but rocks: some carried home now, the pile left to haul. */
function rocks(w: World, b: Brute) {
  addStone(w, b.orcCamp ?? 0, 1);
  b.orcRock = true;
  say(b, ["Rocks for the camp!", "SMASHED! Mine now!", "Good rocks! Big rocks!"][b.id % 3], 2);
  if (!w.flags.has("orcStoneHunt")) {
    w.flags.add("orcStoneHunt");
    w.toast("🪨", "The orcs smash the Stone People apart for their stone: tools, buildings and games back at their camps!", b.x, b.y);
  }
}

export function huntOrcStep(w: World, b: Brute, dt: number) {
  if (!b.orc || b.hp <= 0) return;
  b.orcHunger = Math.min(1, (b.orcHunger ?? 0.6) + dt * 0.004);
  // tapped: up to something daft with the orcs round it (orcAntics.ts)
  if (orcAnticStep(w, b, dt)) return;
  razeByOrc(w, b);
  const home = orcCamp(w, b.orcCamp ?? 0);
  // stuck (wedged against the mountains, or no way through): give up what it was after; stuck long, out + home
  // (only out hunting or heading home: at camp they stand about on purpose; and stood at its prey, it's fighting)
  const atPrey = (() => {
    const pk = packs.get(w)?.get(orcPackId(b));
    const prey = pk ? preyById(w, pk.target, pk.kind) : null;
    // (only if it's really landing blows: prey just the other side of a rock face doesn't count)
    return !!prey && dist(b, prey) < 90 + (prey.kind === "dino" ? sizeOf(prey) * 0.4 : 0) && w.elapsed - (hitAt.get(b) ?? -99) < FIGHTING_S;
  })();
  // (at leisure means the camp's games, where they stand about on purpose: but only AT camp. One at leisure out in
  //  the hills, heading home for the night or hauling stone, can be wedged in the rocks like any other)
  const atCamp = atLeisure(w, b) && dist(b, home) < CAMP_STILL_R;
  const moving = !atCamp && !atPrey && (b.state === "walk" || b.state === "wander" || b.state === "fight" || b.state === "home" || b.state === "carry");
  const stuck = moving ? stuckFor(w, b) : (resetProgress(w, b), 0);
  if (stuck > STUCK_S) {
    const pack = orcPack(w, b);
    if (pack.target) {
      if (!pack.banned) pack.banned = new Map();
      pack.banned.set(pack.target, w.elapsed + BAN_S);
      pack.target = 0;
      pack.thinkAt = 0;
    }
    b.path = null;
    b.pathKey = 0;
    if (stuck > UNSTICK_S) {
      // (out onto open ground; wedged AGAIN soon after, or no open ground near: back to its camp, it never stays stuck)
      const again = w.elapsed - (unstuckAt.get(b) ?? -999) < AGAIN_S;
      const out = again ? null : openGround(w, b.x, b.y, 8);
      if (out) {
        b.x = out.x;
        b.y = out.y;
      } else {
        b.x = home.x + ((b.id % 5) - 2) * 26;
        b.y = home.y + 40 + (b.id % 3) * 14;
        b.vx = b.vy = 0;
        w.particles.burst(P.Dust, b.x, b.y, 6, 30, { size: 7, max: 0.7, color: "rgba(200,200,210,0.6)" });
      }
      unstuckAt.set(b, w.elapsed);
      resetProgress(w, b);
      b.orcRecovering = false;
      setB(b, "home", home.x, home.y);
      if (!b.bubble) say(b, "Bah! Too many rocks. Home!", 1.6);
      return;
    }
  }
  // orcs are hardy: cuts close up on their own as they go about (and fast once they're home sleeping it off)
  if (b.hp < 1) b.hp = Math.min(1, b.hp + dt * 0.004);
  if (b.hp < 0.3) b.orcRecovering = true;
  if (b.orcRecovering) {
    setB(b, "home", home.x, home.y);
    if (dist(b, home) > 90) moveBrute(w, b, dt, 95);
    else { b.state = "sleep"; b.vx = b.vy = 0; b.hp = Math.min(1, b.hp + dt * 0.04); }
    if (b.hp >= 0.9) { b.orcRecovering = false; b.think = 0; }
    return;
  }
  if ((b.orcFeast ?? 0) > 0) { b.orcFeast = Math.max(0, b.orcFeast! - dt); b.state = "gather"; b.vx = b.vy = 0; b.anim += dt * 2; return; }
  const prisoner = w.rivals.brutes.find((o) => o.orcCaptor === b.id && !o.orcPrison);
  if (prisoner) {
    setB(b, "carry", home.x, home.y); moveBrute(w, b, dt, 65);
    prisoner.x = b.x - b.dir * 10; prisoner.y = b.y + 4; prisoner.z = 15;
    if (dist(b, home) < 45) { prisoner.orcPrison = true; prisoner.z = 0; prisoner.x = home.x + 55; prisoner.y = home.y + 28; say(b, "A prisoner for the Fire King!", 2); }
    return;
  }
  // a rock from a smashed Stone Person: carried home first (orcSettlement.ts)
  if (b.orcRock && settlementWork(w, b, home, dt)) return;
  // at home (fed, or the night's party): camp life, the dancing + play-fights + jokes (orcCampLife.ts)
  if (orcCampLife(w, b, dt)) return;
  // the home guard sees things off round the camp but doesn't go chasing far (unless it's starving)
  if (homeGuard(b) && (b.orcHunger ?? 0) < NIGHT_HUNGER && dist(b, home) > GUARD_R * 1.6) {
    setB(b, "home", home.x, home.y);
    moveBrute(w, b, dt, 100);
    return;
  }
  const pack = orcPack(w, b);
  const prey = preyById(w, pack.target, pack.kind);
  // (one carrying a prisoner home is off on its own: the rest don't wait for it)
  const carrying = (o: Brute) => w.rivals.brutes.some((p) => p.orcCaptor === o.id && !p.orcPrison);
  const members = w.rivals.brutes.filter((o) => o.orc && o.hp > 0 && !o.orcRecovering && orcPackId(o) === pack.id && !carrying(o)).sort((a, z) => a.id - z.id);
  const leader = members[0] ?? b;
  b.targetId = prey?.id ?? 0; b.orcTargetKind = prey?.kind;
  const straggler = members.some((o) => o !== leader && dist(o, leader) > 260);
  if (b !== leader && dist(b, leader) > 160) {
    setB(b, "walk", leader.x - (b.id % 3) * 18, leader.y + (b.id % 2 ? 18 : -18)); moveBrute(w, b, dt, 115); return;
  }
  // (the leader waits for a straggler, but not forever: after RALLY_MAX it carries on, till they're together again)
  if (b === leader) {
    if (!straggler) pack.rallySince = undefined;
    else if (pack.rallySince === undefined || w.elapsed < pack.rallySince) pack.rallySince = w.elapsed;
  }
  if (b === leader && straggler && w.elapsed - (pack.rallySince ?? w.elapsed) < RALLY_MAX) { b.vx = b.vy = 0; b.state = "rally"; return; }
  if (!prey || !edible(prey)) { setB(b, "wander", pack.x, pack.y); moveBrute(w, b, dt, 80); return; }
  // gone to a hot spring (or they've wandered into one's peace): no fighting there, so off after something else
  if (peaceAt(w, prey.x, prey.y) || peaceAt(w, b.x, b.y)) {
    if (!pack.banned) pack.banned = new Map();
    pack.banned.set(pack.target, w.elapsed + 30);
    pack.target = 0;
    pack.thinkAt = 0;
    setB(b, "wander", pack.x, pack.y);
    moveBrute(w, b, dt, 80);
    return;
  }
  pack.x = prey.x; pack.y = prey.y;
  const reach = 35 + (prey.kind === "dino" ? sizeOf(prey) * 0.3 : 0);
  setB(b, "fight", prey.x, prey.y);
  if (dist(b, prey) > reach || w.nav.wallBetween(b.x, b.y, prey.x, prey.y)) { moveBrute(w, b, dt, 100); return; }
  b.vx = b.vy = 0; b.dir = prey.x > b.x ? 1 : -1;
  if (b.cd > 0) return;
  b.cd = 1.15; b.anim += 1;
  hitAt.set(b, w.elapsed);
  w.sfx("thunk", prey.x, prey.y, 0.65, 0.7);
  // (stone tools, once the camp's forge is up: they hit harder)
  const tool = hasTools(w, b.orcCamp ?? 0) ? TOOL_HIT : 1;
  if (prey.kind === "monk") {
    if (w.monks.hitByOrc(w, prey, b, 0.2 * tool)) meal(w, b, prey);
  } else if (prey.kind === "human") {
    rememberAttack(w, prey, b.x, b.y, b);
    hurtHuman(w, prey, 0.19 * tool, b.x, b.y, "bite", b);
    if (prey.state === "down" && w.humans.includes(prey)) meal(w, b, prey);
  } else if (prey.kind === "brute") {
    rememberAttack(w, prey, b.x, b.y, b);
    // (any orc can carry one off: one each, so a pack of several can take several at once)
    if (prey.snow && prey.hp <= 0.3 && !prey.mount && !w.rivals.brutes.some((o) => o.orcCaptor === b.id)) captureSnow(w, b, prey);
    else { w.rivals.hit(w, prey, 0.17 * tool, b.x, b.y, true, "melee", b); if (!w.rivals.brutes.includes(prey)) meal(w, b, prey); }
  } else {
    const stone = prey.species === "stoneFolk";
    hitDino(w, prey, 27 * tool, b.x, b.y, b);
    if (!w.dinos.includes(prey) || prey.health <= 0) {
      if (stone) rocks(w, b);
      else meal(w, b, prey);
    }
  }
}

/** Real persistent destruction: no rebuilt blueprint is left behind after a pack conquers a site. */
export function razeByOrc(w: World, b: Brute) {
  if ((burnAt.get(b) ?? -1) > w.elapsed || b.orcRecovering || (b.orcFeast ?? 0) > 0) return;
  burnAt.set(b, w.elapsed + 1);
  const near = (p: { x: number; y: number }, r = 110) => dist(b, p) < r;
  let burned = false;
  for (const build of [...w.colony.buildings]) if (near(build)) {
    build.hp -= 45; burned = true;
    w.fire.ignite(w, build.tx, build.ty, 0.8);
    if (build.hp <= 0) w.colony.removeBuilding(build);
  }
  for (const shelter of [...w.shelters]) if (near(shelter)) {
    shelter.hp -= 0.3; burned = true;
    if (shelter.hp <= 0) { w.shelters.splice(w.shelters.indexOf(shelter), 1); for (const h of w.humans) if (h.home === shelter.id) h.home = 0; }
  }
  for (const wall of [...w.tribe.walls]) {
    const pos = { x: (wall.tx + 0.5) * TILE, y: (wall.ty + 0.5) * TILE };
    if (near(pos, 65)) { wall.hp -= 40; burned = true; if (wall.hp <= 0) w.tribe.removeWall(wall); }
  }
  for (const tower of [...w.tribe.towers]) if (near(tower)) { tower.hp -= 40; burned = true; if (tower.hp <= 0) { w.tribe.towers.splice(w.tribe.towers.indexOf(tower), 1); w.tribe.version++; } }
  for (const farm of [...w.tribe.farms]) if (near(farm)) { w.tribe.farms.splice(w.tribe.farms.indexOf(farm), 1); w.tribe.version++; burned = true; }
  for (const s of [...w.colony.scorpions]) if (near(s)) { s.hp -= 30; if (s.hp <= 0) { w.colony.scorpions.splice(w.colony.scorpions.indexOf(s), 1); w.colony.version++; } burned = true; }
  for (const t of w.snowFolk.tribes) for (const lodge of t.lodges) if (lodge.hp > 0 && near(lodge)) { lodge.hp = Math.max(0, lodge.hp - 0.3); burned = true; }
  for (const t of w.sandFolk.tribes) for (const tent of t.tents) if (tent.hp > 0 && near(tent)) { tent.hp = Math.max(0, tent.hp - 0.3); burned = true; }
  for (const t of w.forest.tribes) for (const pod of t.pods) if (pod.hp > 0 && near(pod)) { pod.hp = Math.max(0, pod.hp - 0.3); burned = true; }
  for (const t of w.seaFolk.tribes) for (const hut of t.huts) if (hut.hp > 0 && near(hut)) { hut.hp = Math.max(0, hut.hp - 0.3); burned = true; }
  for (const clan of [...w.rivals.clans]) if (near(clan, 90) && !w.rivals.brutes.some((o) => o.clan === clan.id && !o.orc && o.hp > 0)) { w.rivals.clans.splice(w.rivals.clans.indexOf(clan), 1); burned = true; }
  for (const place of [...w.monks.places]) if (near(place, 75)) { w.monks.places.splice(w.monks.places.indexOf(place), 1); burned = true; }
  // Food and materials on the ground are lost when the pack burns the site.
  if (burned) {
    w.items = w.items.filter((i) => !near(i, 95));
    for (const p of w.plants) if (near(p, 90)) { p.burnt = 1; p.food = 0; }
    w.plantsDirty = true;
    w.burnPlantsAt(b.x, b.y, 0.8);
    w.particles.burst(P.Ember, b.x, b.y, 8, 45, { z: 12, vz: 35, size: 3, max: 1, color: "#ffab47" });
    const tx = Math.floor(b.x / TILE), ty = Math.floor(b.y / TILE);
    if (tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H && w.terrain.tileAt(b.x, b.y) !== T.Basalt) w.fire.ignite(w, tx, ty, 0.9);
  }
  if (near({ x: w.camp.pileX, y: w.camp.pileY }, 95)) for (const r of Object.keys(w.camp.stock) as (keyof typeof w.camp.stock)[]) w.camp.stock[r] = Math.max(0, w.camp.stock[r] - 5);
}
