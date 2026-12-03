import { huntOrcStep } from "./orcHunt";
import { captiveDances, orcBirthTick } from "./orcCampLife";
import { captiveInAntic, orcAnticsTick } from "./orcAntics";
import { EASTERN_REALMS_FLAG } from "./easternRegions";
import { warPose } from "./lavaWar";
import { warRoute } from "./yetiClan";
import { say, setB } from "./rivals";
import { MAP_W, MAP_H, T, TILE, type Brute, type Dino } from "./types";
import type { World } from "./world";
import { isWaterTile } from "./terrain";

export const ORC_CAMPS = [[306, 24], [327, 73], [311, 91]] as const;
const NAMES = ["Gruk", "Morg", "Ashfang", "Cinder", "Thrak", "Gorza", "Urza", "Blacktusk", "Ember", "Ruk", "Scorch", "Brakka"];
const ORC_FLAG = "lavaOrcs:1";
const DIST = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
export const orcFolk = (w: World) => w.rivals.brutes.filter((b) => !!b.orc);
const camps = new WeakMap<World, Map<number, { x: number; y: number }>>();

export function orcCamp(w: World, index: number) {
  let sites = camps.get(w);
  if (!sites) camps.set(w, (sites = new Map()));
  const existing = sites.get(index);
  if (existing) return existing;
  const [x, y] = ORC_CAMPS[Math.max(0, Math.min(ORC_CAMPS.length - 1, index))];
  for (let r = 0; r < 16; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    if (x + dx < 298 || x + dx >= MAP_W - 4 || y + dy < 4 || y + dy >= MAP_H - 5) continue;
    const px = (x + dx + 0.5) * TILE, py = (y + dy + 0.5) * TILE;
    if (w.lava.heatAt(x + dx, y + dy) >= 0.15 || w.tribe.enclosed(w, px, py)) continue;
    const open = [[0, 0], [-110, -65], [110, -65], [-110, 65], [110, 65]].every(([ox, oy]) =>
      w.nav.passable("dino", px + ox, py + oy) && w.terrain.tileAt(px + ox, py + oy) === T.Basalt);
    if (open && !w.colony.buildings.some((b) => DIST(b, { x: px, y: py }) < 200)) {
      const site = { x: px, y: py }; sites.set(index, site); return site;
    }
  }
  // The fixed homelands are all inside the map; never draw or spawn beyond its edge.
  const site = { x: (Math.min(MAP_W - 5, x) + 0.5) * TILE, y: (y + 0.5) * TILE };
  sites.set(index, site);
  return site;
}

/** A separate id range and no world random draws; they share the existing Brute combat/indexing. */
export function seedOrcs(w: World) {
  if (!w.flags.has(EASTERN_REALMS_FLAG) || w.flags.has(ORC_FLAG)) return;
  w.flags.add(ORC_FLAG);
  for (let camp = 0; camp < ORC_CAMPS.length; camp++) {
    const at = orcCamp(w, camp);
    for (let i = 0; i < 6; i++) {
      const id = 900000000 + camp * 100 + i;
      const x = at.x + (i % 3 - 1) * 20, y = at.y + Math.floor(i / 3) * 24;
      w.rivals.brutes.push({ id, kind: "brute", name: NAMES[(camp * 6 + i) % NAMES.length], clan: -2,
        orc: i % 2 ? "burnt" : "green", orcCamp: camp, x, y, z: 0, vx: 0, vy: 0, dir: -1,
        hp: 1, age: 240, weapon: i % 3 ? "spear" : "axe", state: "idle", stateT: 0, think: 0,
        tx: x, ty: y, targetId: 0, cd: 0, anim: i, path: null, pathI: 0, pathKey: 0, stuckT: 0,
        raid: false, war: 0, captive: 0, loot: 0, bubble: null, tint: "#e06c27" });
    }
  }
  // They belong to the Lava Kingdom, not an independent Neanderthal clan.
}

/** People tool: a real, independent three-orc hunting pack where the player taps. */
export function placeOrcPack(w: World, x: number, y: number, kind: "green" | "burnt"): Brute[] | string {
  w.nav.sync(w);
  const safe = (px: number, py: number) => px >= TILE && py >= TILE && px < (MAP_W - 1) * TILE && py < (MAP_H - 1) * TILE
    && !isWaterTile(w.terrain.tileAt(px, py)) && w.nav.passable("dino", px, py)
    && w.lava.heatAt(Math.floor(px / TILE), Math.floor(py / TILE)) < 0.15;
  if (!safe(x, y)) return "Orcs need open, dry ground. Tap away from water, cliffs and buildings.";
  const spots: { x: number; y: number }[] = [];
  for (let r = 0; r <= 100 && spots.length < 3; r += 24) for (let k = 0; k < (r ? 12 : 1) && spots.length < 3; k++) {
    const px = x + Math.cos(k * Math.PI / 6) * r, py = y + Math.sin(k * Math.PI / 6) * r;
    if (safe(px, py) && spots.every((p) => Math.hypot(p.x - px, p.y - py) >= 20)) spots.push({ x: px, y: py });
  }
  if (spots.length < 3) return "There isn't room for an orc pack here. Try a more open patch of ground.";
  const camp = ORC_CAMPS.map((_, i) => ({ i, p: orcCamp(w, i) })).sort((a, b) => DIST(a.p, { x, y }) - DIST(b.p, { x, y }))[0].i;
  const first = w.nextId();
  const out = spots.map((p, i): Brute => {
    const id = i ? w.nextId() : first;
    return { id, kind: "brute", name: NAMES[id % NAMES.length], clan: -2, orc: kind, orcCamp: camp, orcPack: -first,
      x: p.x, y: p.y, z: 0, vx: 0, vy: 0, dir: -1, hp: 1, age: 240, weapon: i === 0 ? "axe" : "spear",
      state: "idle", stateT: 0, think: 0, tx: p.x, ty: p.y, targetId: 0, cd: 0, anim: i,
      path: null, pathI: 0, pathKey: 0, stuckT: 0, raid: false, war: 0, captive: 0, loot: 0, bubble: null, tint: "#e06c27" };
  });
  w.rivals.brutes.push(...out);
  return out;
}

/** The same live battle signal used by the lava troops; no unrelated raid timer. */
export function lavaWarActive(w: World) {
  const route = warRoute(w);
  return (!!route && route.kind === "lava" && route.phase !== "home") || w.dinos.some((d) => d.species === "lavaFolk" && !!warPose(d));
}

const snowTarget = (b: Brute) => !!b.snow && b.hp > 0 && !b.orcCaptor && !b.snatched && !b.falling && !b.boat && !b.onDragon && b.z < 20;

export function orcStep(w: World, b: Brute, dt: number) {
  huntOrcStep(w, b, dt);
}

export function captureSnow(w: World, orc: Brute, snow: Brute) {
  if (!orc.orc || !snowTarget(snow) || snow.mount || (snow.age ?? 120) < 120) return false;
  snow.orcCaptor = orc.id; snow.orcPrison = false; snow.band = undefined;
  snow.targetId = 0; snow.path = null; snow.hp = Math.max(0.2, snow.hp);
  setB(snow, "idle", snow.x, snow.y);
  say(snow, "Help! The orcs have me!", 3);
  w.toast("⛓️", `${orc.name} has captured ${snow.name} of the Snow People. Defeat the carrier or clear the prison guards to free them.`, snow.x, snow.y);
  return true;
}

export function freeOrcHostage(w: World, b: Brute) {
  b.orcCaptor = undefined; b.orcPrison = undefined; b.z = 0; b.targetId = 0;
  b.path = null; b.pathKey = 0; b.think = 0;
  const home = w.snowFolk.tribe(b.snow);
  setB(b, "home", home?.x ?? b.x, home?.y ?? b.y);
  say(b, "Free! Back to the snow!", 3);
  w.toast("❄️", `${b.name} is free and heading home to the Snow People.`, b.x, b.y);
}

export function orcHostageTick(w: World, dt = 0) {
  // the camps grow: now and then a new orc (orcCampLife.ts)
  orcBirthTick(w);
  // the tapped orcs' antics: captives let out to "escape", flaming arrows (orcAntics.ts)
  orcAnticsTick(w, dt);
  for (const b of w.rivals.brutes) {
    if (!b.orcCaptor) continue;
    const captor = w.rivals.byId(b.orcCaptor);
    const guarded = b.orcPrison && w.rivals.brutes.some((o) => o.orc && o.hp > 0 && DIST(o, b) < 240);
    if ((!captor || captor.hp <= 0) && !guarded) { freeOrcHostage(w, b); continue; }
    // (being played with: let out to run for it, tossed about; orcAntics.ts moves it)
    if (captiveInAntic(w, b)) continue;
    // The prisoner rests at the cage; native Snow People AI cannot move it away.
    b.vx = b.vy = 0; b.state = "idle";
    // (at the camp's party they can't help dancing too: orcCampLife.ts)
    if (b.orcPrison) { if (!captiveDances(w, b)) b.z = 0; b.hp = Math.min(0.6, b.hp + 0.0002); }
  }
}

export function saveOrcs(w: World) {
  return orcFolk(w).map((b) => ({ ...b, path: null, pathKey: 0, bubble: null, aflame: undefined }));
}
export function loadOrcs(w: World, data: ReturnType<typeof saveOrcs> | undefined) {
  w.rivals.brutes = w.rivals.brutes.filter((b) => !b.orc);
  for (const b of data ?? []) if (b.orc && b.hp > 0) w.rivals.brutes.push({ ...b, path: null, pathKey: 0, think: 0 });
}
