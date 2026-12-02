/* ------------------------------------------------------------------ */
/*  The Lava Kingdom takes the whole lava lands (the far east's burnt  */
/*  country), and the orcs who share it help.                          */
/*                                                                     */
/*   • THE RIVER WALL: along the river that bounds the lava lands to   */
/*     the west (the Yetis' side), a wall of basalt blocks up the east */
/*     bank, a tower every so often, and a GATEHOUSE every GATE_EVERY  */
/*     rows and wherever the fire road's bridges come over.            */
/*   • VILLAGES: out over the open burnt land, VILLAGES of them, each  */
/*     a forge, a fire fountain, an ember garden and a pair of fire    */
/*     pillars (the realm's own buildings: lavaRealm.ts art), so the   */
/*     kingdom lives all over its land, not just round the castle.     */
/*     As each village's forge goes up, some of the subjects make it   */
/*     their home, and the kingdom keeps more of them (keepBonus).     */
/*   • It all goes up a piece at a time, wall and villages taking      */
/*     turns, built by a crew of subjects (CREW at a time) and by the  */
/*     orcs at leisure (orcCampLife.ts "build"): two peoples sharing   */
/*     one land, building it up together.                             */
/*                                                                     */
/*  The wall's for show and for pride, not a barrier: nothing's        */
/*  pathing changes (the river's the real line; the bridges + their    */
/*  gates are the way over).                                          */
/*  Saved: how many pieces are done (a world flag per volcano). The    */
/*  layout comes from the land, the same every time. No world dice.    */
/* ------------------------------------------------------------------ */
import { emote, setState } from "./dinos";
import { KINGDOM_SEAT, kingdomSeat } from "./kingdomSeat";
import { isLavaFolk } from "./lavaFolk";
import { kingdomAt, lavaCastles, realmOf } from "./lavaKingdom";
import { clearOfBuildings } from "./lavaHome";
import { lavaWorks } from "./lavaRoads";
import { P } from "./particles";
import { isWaterTile } from "./terrain";
import type { RealmKind } from "./lavaRealm";
import { MAP_H, MAP_W, T, TILE, type Brute, type Dino } from "./types";
import type { World } from "./world";
import { greatRivers, onFieldCone } from "./volcanoField";

/** The lava lands start here (tiles: the far east's ash country). */
export const LANDS_X = 294;
/** A gatehouse every this many rows up the river wall, and a tower every this many. */
export const GATE_EVERY = 18;
const TOWER_EVERY = 6;
/** How many villages out over the lava lands. */
export const VILLAGES = 4;
/** Seconds of one builder's work each piece takes. */
const WORK: Record<string, number> = { wall: 5, tower: 12, gate: 18, forge: 20, fountain: 16, garden: 12, pillar: 8 };
/** Builders at a time (Lava Monsters; the orcs come on top). */
export const CREW = 4;
/** Each village built keeps this many more Lava Monsters in the kingdom. */
const PER_VILLAGE = 2;

export type LandKind = "wall" | "tower" | "gate" | RealmKind;
export interface LandPiece {
  kind: LandKind;
  x: number;
  y: number;
  /** which village it belongs to (-1 = the river wall) */
  village: number;
}
interface Lands {
  vi: number;
  pieces: LandPiece[];
  /** how many are done (in order; saved) */
  done: number;
  /** the one going up: how far (0..1) */
  prog: number;
  flag: string;
  villages: { x: number; y: number }[];
}
const lands = new WeakMap<World, Lands[]>();
const crews = new WeakMap<Lands, Map<number, number>>();

const flagPre = (vi: number) => `lavaLands:${vi}:`;

/** Every kingdom's lava lands works (for the art + the brains). */
export function lavaLandsOf(w: World): readonly Lands[] {
  return lands.get(w) ?? [];
}
/** How far a piece is built (0..1). */
export function landBuilt(l: Lands, i: number) {
  return i < l.done ? 1 : i === l.done ? l.prog : 0;
}
/** The piece going up right now (or null: all done). */
export function landSite(l: Lands): { piece: LandPiece; i: number } | null {
  return l.done < l.pieces.length ? { piece: l.pieces[l.done], i: l.done } : null;
}
/** How many more Lava Monsters a kingdom keeps for its villages (lavaFolk's births). */
export function keepBonus(w: World, vi: number) {
  const l = lavaLandsOf(w).find((o) => o.vi === vi);
  if (!l) return 0;
  return l.villages.filter((_, k) => villageUp(l, k)).length * PER_VILLAGE;
}
/** Has village k's forge gone up (folk can live there)? */
function villageUp(l: Lands, k: number) {
  const i = l.pieces.findIndex((p) => p.village === k && p.kind === "forge");
  return i >= 0 && i < l.done;
}

/* ------------------------------ the plan ------------------------------ */

/** The river wall: up the east bank of the river bounding the lava lands. */
function riverWall(w: World): LandPiece[] {
  const out: LandPiece[] = [];
  const bridges = lavaWorks(w).filter((wk) => wk.kind === "bridge").map((wk) => Math.floor(wk.y / TILE));
  let lastGate = -99;
  let lastTower = -99;
  // (down to just short of the south coast: it's the river they wall, not the sea)
  for (let ty = 6; ty < MAP_H - 18; ty++) {
    // the river: the first water coming from the snow side, with the lava lands' ground right after it
    let bank = -1;
    for (let tx = LANDS_X - 8; tx < LANDS_X + 10 && bank < 0; tx++) {
      const here = w.terrain.tiles[ty * MAP_W + tx] as T;
      const next = w.terrain.tiles[ty * MAP_W + tx + 1] as T;
      if (isWaterTile(here) && !isWaterTile(next) && next !== T.Mountain && next !== T.Cliff) bank = tx + 1;
    }
    if (bank < 0) continue;
    const x = (bank + 1.5) * TILE;
    const y = (ty + 0.5) * TILE;
    if (!clearOfBuildings(w, x, y, 10) || onFieldCone(w, x, y, 20)) continue;
    const atBridge = bridges.some((by) => Math.abs(by - ty) <= 1);
    let kind: LandKind = "wall";
    if ((ty - lastGate >= GATE_EVERY || atBridge) && ty - lastGate >= 6) {
      kind = "gate";
      lastGate = ty;
      lastTower = ty;
    } else if (ty - lastTower >= TOWER_EVERY) {
      kind = "tower";
      lastTower = ty;
    }
    out.push({ kind, x, y, village: -1 });
  }
  return out;
}

/** Where the villages go: spread over the open lava lands, clear of the castle, the volcanoes, the rivers + each other. */
function villageSites(w: World, vi: number): { x: number; y: number }[] {
  const seat = kingdomSeat(w, vi);
  const v = w.volcanoes[vi];
  const hot = new Set<number>();
  for (const r of greatRivers(w)) for (const i of r.tiles) hot.add(i);
  const out: { x: number; y: number }[] = [];
  const cands: { x: number; y: number; s: number }[] = [];
  // (out on the open land: not hard up against the mountains, the coast or the river)
  for (let ty = 18; ty < MAP_H - 22; ty += 3) for (let tx = LANDS_X + 12; tx < MAP_W - 14; tx += 3) {
    const x = (tx + 0.5) * TILE;
    const y = (ty + 0.5) * TILE;
    let ok = true;
    for (let dy = -3; dy <= 3 && ok; dy++) for (let dx = -4; dx <= 4 && ok; dx++) {
      const i = (ty + dy) * MAP_W + tx + dx;
      const t = w.terrain.tiles[i] as T;
      if (isWaterTile(t) || t === T.Mountain || t === T.Cliff || t === T.Volcano || hot.has(i)) ok = false;
    }
    if (!ok) continue;
    if (Math.hypot(x - seat.x, y - seat.y) < 900 || Math.hypot(x - v.x, y - v.y) < 700) continue;
    if (!clearOfBuildings(w, x, y, 120) || onFieldCone(w, x, y, 200)) continue;
    // (spread out: nearer the middle of the lands, a little, but mostly just apart)
    cands.push({ x, y, s: Math.hypot(x - seat.x, y - seat.y) });
  }
  // pick them far apart: the furthest from what's picked so far each time
  const taken = [seat];
  for (let k = 0; k < VILLAGES && cands.length; k++) {
    let best = cands[0];
    let bd = -1;
    for (const c of cands) {
      const d = Math.min(...taken.map((p) => Math.hypot(p.x - c.x, p.y - c.y)));
      if (d > bd) {
        bd = d;
        best = c;
      }
    }
    if (bd < 700) break;
    out.push({ x: best.x, y: best.y });
    taken.push(best);
  }
  return out;
}

/** A village's buildings round its middle. */
function villagePieces(k: number, at: { x: number; y: number }): LandPiece[] {
  return [
    { kind: "forge", x: at.x - 60, y: at.y - 20, village: k },
    { kind: "fountain", x: at.x + 70, y: at.y + 10, village: k },
    { kind: "garden", x: at.x - 10, y: at.y + 80, village: k },
    { kind: "pillar", x: at.x - 110, y: at.y + 70, village: k },
    { kind: "pillar", x: at.x + 120, y: at.y + 80, village: k },
  ];
}

/** Everything in the order it goes up: the gatehouses first, then wall + villages taking turns. */
function planLands(w: World, vi: number): { pieces: LandPiece[]; villages: { x: number; y: number }[] } {
  const wall = riverWall(w);
  const gates = wall.filter((p) => p.kind === "gate");
  const rest = wall.filter((p) => p.kind !== "gate");
  // (out from each gate along the wall)
  rest.sort((a, b) => Math.min(...gates.map((g) => Math.abs(g.y - a.y))) - Math.min(...gates.map((g) => Math.abs(g.y - b.y))));
  const villages = villageSites(w, vi);
  const vp = villages.map((at, k) => villagePieces(k, at));
  const out: LandPiece[] = [...gates];
  let vk = 0;
  for (let i = 0; i < rest.length; i++) {
    out.push(rest[i]);
    // every so often, a piece of a village (each village in turn)
    if (i % 6 === 5 && vp.length) {
      const list = vp[vk % vp.length];
      if (list.length) out.push(list.shift()!);
      vk++;
    }
  }
  for (const list of vp) out.push(...list);
  return { pieces: out, villages };
}

function savedDone(w: World, vi: number) {
  let n = 0;
  let flag = "";
  w.flags.forEach((f) => {
    if (f.startsWith(flagPre(vi))) {
      n = Number(f.slice(flagPre(vi).length)) || 0;
      flag = f;
    }
  });
  return { n, flag };
}
function save(w: World, l: Lands) {
  const f = flagPre(l.vi) + l.done;
  if (f === l.flag) return;
  if (l.flag) w.flags.delete(l.flag);
  w.flags.add(f);
  l.flag = f;
}

/* ------------------------------ every second ------------------------------ */

/** Once a second (from lavaKingdomTick): the lands' works go up as their builders work at them. */
export function landsTick(w: World) {
  const list = lands.get(w) ?? [];
  lands.set(w, list);
  for (const vi of Object.keys(KINGDOM_SEAT).map(Number)) {
    const v = w.volcanoes[vi];
    if (!v || v.extinct) continue;
    const lit = kingdomAt(w, vi);
    let l = list.find((o) => o.vi === vi);
    const saved = savedDone(w, vi);
    if (!l) {
      // (only once the kingdom's castle has started: they build out from home)
      const castle = lavaCastles(w).find((c) => c.vi === vi);
      if (!lit && !saved.n) continue;
      if (!castle || castle.built < 0.2) {
        if (!saved.n) continue;
      }
      const p = planLands(w, vi);
      l = { vi, pieces: p.pieces, villages: p.villages, done: Math.min(saved.n, p.pieces.length), prog: 0, flag: saved.flag };
      list.push(l);
    }
    if (!lit) continue;
    const site = landSite(l);
    if (!site) continue;
    // the builders standing at it
    const n = builders(w, l, site.piece).length;
    if (!n) continue;
    l.prog += n / (WORK[site.piece.kind] ?? 10);
    if (w.inView(site.piece.x, site.piece.y, 100)) w.particles.burst(P.Ember, site.piece.x, site.piece.y, 3 * n, 40, { z: 20, vz: 60, g: 170, size: 2.5, max: 0.6, color: "#ff8a2a" });
    if (l.prog < 1) continue;
    l.prog = 0;
    l.done++;
    save(w, l);
    announce(w, l, site.piece);
    // a village's forge up: some of the kingdom move out to live there
    if (site.piece.kind === "forge" && site.piece.village >= 0) settle(w, l, site.piece.village);
  }
}

function announce(w: World, l: Lands, p: LandPiece) {
  if (p.kind === "gate" && !w.flags.has("lavaRiverWall")) {
    w.flags.add("lavaRiverWall");
    w.toast("🏰", "The Lava Kingdom is walling its river! A wall of basalt up the river bank, towers along it, and great gatehouses where the bridges come over. The orcs who share the lava lands are helping them build it.", p.x, p.y);
  }
  if (p.kind === "forge" && !w.flags.has("lavaVillage")) {
    w.flags.add("lavaVillage");
    w.toast("🔥", "A Lava Kingdom VILLAGE! The kingdom is spreading out over the whole of the lava lands: villages with their own forge, fire fountain and ember garden, and some of the Lava Monsters move out to live in them.", p.x, p.y);
  }
  void l;
}

/** Village k's forge is up: some of the kingdom's subjects make it home (one in every so many). */
function settle(w: World, l: Lands, k: number) {
  const at = l.villages[k];
  if (!at) return;
  const subs = w.dinos.filter((d) => isLavaFolk(d) && !d.lavaKing && realmOf(w, d)?.vi === l.vi).sort((a, b) => a.id - b.id);
  const n = l.villages.length + 1;
  for (const d of subs) {
    if (d.id % n !== k + 1) continue;
    d.homeX = at.x + ((d.id % 5) - 2) * 40;
    d.homeY = at.y + 40;
    emote(d, "🏠", 1.6);
  }
}

/** Who's building it now (Lava Monsters on the crew + orcs helping), standing at the piece. */
function builders(w: World, l: Lands, p: LandPiece): (Dino | Brute)[] {
  const out: (Dino | Brute)[] = [];
  for (const d of w.dinos) if (isLavaFolk(d) && Math.abs(d.x - p.x) < 90 && Math.hypot(d.x - p.x, d.y - p.y) < 90 && crews.get(l)?.has(d.id)) out.push(d);
  for (const b of w.rivals.brutes) if (b.orc && b.orcFun === "build" && Math.abs(b.x - p.x) < 90 && Math.hypot(b.x - p.x, b.y - p.y) < 90) out.push(b);
  return out;
}

/* ------------------------------ the builders ------------------------------ */

/**
 * A subject's part (from lavaThink, after the castle + the realm): CREW at a time, each keeping its job, go to
 * whatever's going up next out over the lands and build it. True = handled.
 */
export function landsThink(w: World, d: Dino): boolean {
  if (d.lavaKing) return false;
  const k = realmOf(w, d);
  if (!k) return false;
  const l = lavaLandsOf(w).find((o) => o.vi === k.vi);
  if (!l || !kingdomAt(w, l.vi)) return false;
  const site = landSite(l);
  let crew = crews.get(l);
  if (!crew) crews.set(l, (crew = new Map()));
  if (!site) {
    crew.clear();
    return false;
  }
  // (on the crew, or room on it: the ones whose id says they're builders for the lands)
  crew.forEach((at, id) => {
    // (one that's stopped coming, gone or busy elsewhere, drops off the crew)
    if (w.elapsed - at > 15) crew!.delete(id);
  });
  if (!crew.has(d.id)) {
    if (crew.size >= CREW || d.id % 3 !== 2) return false;
  }
  crew.set(d.id, w.elapsed);
  const p = site.piece;
  const a = d.id * 2.39996;
  const r = p.village >= 0 ? 60 : 30;
  const x = p.x + (p.village >= 0 ? Math.cos(a) * r : 34);
  const y = p.y + Math.sin(a) * r * 0.5;
  if (Math.hypot(d.x - x, d.y - y) > 16) {
    if (d.state !== "wander" || Math.hypot(d.tx - x, d.ty - y) > 6) setState(d, "wander", x, y);
    return true;
  }
  if (d.state !== "idle") setState(d, "idle", d.x, d.y);
  d.dir = p.x > d.x ? 1 : -1;
  if (d.stateT > 2 + (d.id % 3)) {
    emote(d, "🔨", 1.1);
    setState(d, "idle", d.x, d.y);
  }
  return true;
}

/** Where an orc helping out goes to work (orcCampLife "build"), or null (nothing going up near its camp). */
export function orcWorkSpot(w: World, b: Brute, reach: number): { x: number; y: number; piece: LandPiece } | null {
  for (const l of lavaLandsOf(w)) {
    if (!kingdomAt(w, l.vi)) continue;
    const site = landSite(l);
    if (!site) continue;
    const p = site.piece;
    if (Math.hypot(p.x - b.x, p.y - b.y) > reach) continue;
    const a = b.id * 1.9;
    return { x: p.x + Math.cos(a) * 50, y: p.y + 20 + Math.sin(a) * 20, piece: p };
  }
  return null;
}

/** Is (x, y) out in the lava lands (px)? (A kingdom with its own seat counts all of them as its land.) */
export const inLavaLands = (x: number, y: number) => x >= LANDS_X * TILE && x < MAP_W * TILE && y > 0;
