/* ------------------------------------------------------------------ */
/*  The orcs' settlements: stone from the Stone People.                */
/*                                                                     */
/*   • The orcs hunt the STONE PEOPLE (walking rock) round their camps */
/*     (orcHunt.ts): smash one apart and it's a pile of rocks, which   */
/*     they HAUL home over their heads to the camp's stone pile (and   */
/*     from the stone + obsidian deposits near camp too).              */
/*   • With the stone they BUILD UP THEIR CAMP (PLAN): a stone idol,   */
/*     stone huts, a ring of stone wall with a gap for a gate, a stone */
/*     forge and lookout posts, a piece at a time, round the camp.     */
/*   • The forge up, they make STONE TOOLS: their axes + spears get    */
/*     stone heads (they hit harder: TOOL_HIT).                        */
/*   • And they play with it: the stone toss (orcGames.ts).            */
/*   • Not all of them ever go out: one in three (HOME_GUARD) stays    */
/*     home building + minding the camp (orcCampLife.atLeisure).       */
/*  Saved: each camp's stone + how far its building's got (a flag).    */
/*  No dice.                                                           */
/* ------------------------------------------------------------------ */
import { sp } from "../data/species";
import { isLavaBeast } from "./lavaBeastKinds";
import { P } from "./particles";
import { moveBrute, say, setB } from "./rivals";
import type { Brute } from "./types";
import type { World } from "./world";

export type OrcPieceKind = "idol" | "hut" | "wall" | "forge" | "post";
export interface OrcPiece {
  kind: OrcPieceKind;
  /** offset from the camp's middle (px) */
  dx: number;
  dy: number;
  /** a wall stretch: half its run along the ring (px), so the stretches join up */
  hx?: number;
  hy?: number;
}
/** Stone each takes, and seconds of one orc's work. */
export const COST: Record<OrcPieceKind, number> = { idol: 2, hut: 3, wall: 1, forge: 3, post: 3 };
const WORK: Record<OrcPieceKind, number> = { idol: 10, hut: 14, wall: 5, forge: 16, post: 12 };
/** One in this many of a camp's orcs stays home (never goes hunting) unless the camp's starving. */
export const HOME_GUARD = 3;
/** Stone tools: × the damage of a blow. */
export const TOOL_HIT = 1.3;
/** How far from camp they'll haul stone from (px). */
export const HAUL_R = 1100;
/** A pile with a fighting animal this close to it is left alone (px): hauling, they don't stop to fight. */
const PILE_SAFE = 320;
/** No pile to haul from: they hack a rock out of the black rock round camp instead, this many seconds a rock. */
export const QUARRY_S = 7;
const quarrying = new WeakMap<Brute, number>();

/** The camp's buildings, in the order they go up, round its middle. */
export const PLAN: OrcPiece[] = (() => {
  const out: OrcPiece[] = [{ kind: "idol", dx: 0, dy: 95 }, { kind: "hut", dx: -215, dy: 35 }];
  // the wall: a ring round it all, with a gap at the front for the gate
  const wall: OrcPiece[] = [];
  const N = 26;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.36) continue;
    const step = (Math.PI * 2) / N / 2;
    wall.push({ kind: "wall", dx: Math.cos(a) * 320, dy: 20 + Math.sin(a) * 210, hx: -Math.sin(a) * 320 * step, hy: Math.cos(a) * 210 * step });
  }
  out.push(...wall.slice(0, 6), { kind: "forge", dx: 175, dy: -75 }, ...wall.slice(6, 11), { kind: "hut", dx: 210, dy: 50 }, ...wall.slice(11));
  out.push({ kind: "post", dx: -290, dy: -60 }, { kind: "post", dx: 290, dy: -55 }, { kind: "hut", dx: -70, dy: -115 });
  return out;
})();

interface Camp {
  stone: number;
  done: number;
  prog: number;
  flag: string;
}
const camps = new WeakMap<World, Map<number, Camp>>();
const pre = (i: number) => `orcCampStone:${i}:`;

export function campOf(w: World, i: number): Camp {
  let m = camps.get(w);
  if (!m) camps.set(w, (m = new Map()));
  let c = m.get(i);
  if (c) return c;
  c = { stone: 0, done: 0, prog: 0, flag: "" };
  const cc = c;
  w.flags.forEach((f) => {
    if (!f.startsWith(pre(i))) return;
    const [s, d] = f.slice(pre(i).length).split(":").map(Number);
    cc.stone = s || 0;
    cc.done = Math.min(PLAN.length, d || 0);
    cc.flag = f;
  });
  m.set(i, c);
  return c;
}
function save(w: World, i: number, c: Camp) {
  const f = `${pre(i)}${c.stone}:${c.done}`;
  if (f === c.flag) return;
  if (c.flag) w.flags.delete(c.flag);
  w.flags.add(f);
  c.flag = f;
}

/** How far piece k of camp i is built (0..1). */
export function pieceBuilt(w: World, i: number, k: number) {
  const c = campOf(w, i);
  return k < c.done ? 1 : k === c.done ? c.prog : 0;
}
/** Can piece k of a camp stand where it's meant to (not in the river, not up a cliff)? Those that can't are skipped. */
export function pieceFits(w: World, home: { x: number; y: number }, k: number) {
  const p = PLAN[k];
  return !!p && w.nav.passable("dino", home.x + p.dx, home.y + p.dy) && w.nav.passable("dino", home.x + p.dx + (p.hx ?? 0), home.y + p.dy + (p.hy ?? 0)) && w.nav.passable("dino", home.x + p.dx - (p.hx ?? 0), home.y + p.dy - (p.hy ?? 0));
}
/** The camp's forge is up: stone tools. */
export function hasTools(w: World, i: number) {
  const f = PLAN.findIndex((p) => p.kind === "forge");
  return campOf(w, i).done > f;
}
/** Stays home: one in HOME_GUARD of them (never the whole pack out). */
export const homeGuard = (b: Brute) => !!b.orc && b.id % HOME_GUARD === 0;

/** Is there building to do at camp i (stone for the next piece, or stone in reach to fetch)? (cached a second) */
const workCache = new WeakMap<World, Map<number, { at: number; yes: boolean }>>();
export function campHasWork(w: World, i: number, home: { x: number; y: number }) {
  let m = workCache.get(w);
  if (!m) workCache.set(w, (m = new Map()));
  const hit = m.get(i);
  if (hit && Math.abs(w.elapsed - hit.at) < 1) return hit.yes;
  const c = campOf(w, i);
  const next = c.done < PLAN.length ? PLAN[c.done] : null;
  // (there's always the black rock round camp to quarry)
  const yes = !!next;
  m.set(i, { at: w.elapsed, yes });
  return yes;
}

/** An animal that'd go for an orc going by (a grown walking one that fights; not the lava lands' own). */
const fighter = (d: { species: import("./types").SpeciesId; growth: number; health: number; owner?: unknown }) =>
  d.health > 0 && d.growth >= 0.5 && d.species !== "lavaFolk" && !isLavaBeast(d) && sp(d.species).attack > 0 && sp(d.species).move === "walk";
const pileCache = new WeakMap<World, Map<number, { at: number; id: number }>>();
/** The pile of stone the camp hauls from: the nearest in reach to home with nothing dangerous by it. (cached 2 s) */
function safePile(w: World, i: number, home: { x: number; y: number }) {
  let m = pileCache.get(w);
  if (!m) pileCache.set(w, (m = new Map()));
  const hit = m.get(i);
  if (hit && Math.abs(w.elapsed - hit.at) < 2) return hit.id ? w.colony.nodes.find((n) => n.id === hit.id && n.amount > 0) ?? null : null;
  const piles = w.colony.nodes
    .filter((n) => (n.kind === "stone" || n.kind === "obsidian" || n.kind === "lavaStone") && n.amount > 0 && Math.hypot(n.x - home.x, n.y - home.y) < HAUL_R)
    .sort((a, z) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(z.x - home.x, z.y - home.y));
  const pile = piles.find((n) => !w.dinos.some((d) => Math.abs(d.x - n.x) < PILE_SAFE && Math.abs(d.y - n.y) < PILE_SAFE && fighter(d) && Math.hypot(d.x - n.x, d.y - n.y) < PILE_SAFE)) ?? null;
  m.set(i, { at: w.elapsed, id: pile?.id ?? 0 });
  return pile;
}

/** The home guard turns out if anything comes this close to camp (px). */
export const GUARD_R = 420;
const threatCache = new WeakMap<World, Map<number, { at: number; yes: boolean }>>();
/** Is something at the camp's door (a person, a monk, a Neanderthal, a Stone Person, a Yeti)? (cached ½ s) */
export function campThreatened(w: World, i: number, home: { x: number; y: number }) {
  let m = threatCache.get(w);
  if (!m) threatCache.set(w, (m = new Map()));
  const hit = m.get(i);
  if (hit && Math.abs(w.elapsed - hit.at) < 0.5) return hit.yes;
  const near = (p: { x: number; y: number }) => Math.abs(p.x - home.x) < GUARD_R && Math.abs(p.y - home.y) < GUARD_R && Math.hypot(p.x - home.x, p.y - home.y) < GUARD_R;
  const yes =
    w.humans.some((h) => !h.captive && !h.under && h.level === 0 && near(h)) ||
    w.monks.list.some((o) => (o.hp ?? 1) > 0 && near(o)) ||
    w.rivals.brutes.some((o) => !o.orc && !o.orcCaptor && !o.orcPrison && o.hp > 0 && near(o)) ||
    w.dinos.some((d) => (d.species === "stoneFolk" || d.species === "yeti") && d.health > 0 && near(d)) ||
    campAttacked(w, i, home);
  m.set(i, { at: w.elapsed, yes });
  return yes;
}
const attackCache = new WeakMap<World, Map<number, { at: number; yes: boolean }>>();
/** Is the camp under attack (something round it fighting one of its orcs)? Then they ALL turn out. (cached ½ s) */
export function campAttacked(w: World, i: number, home: { x: number; y: number }) {
  let m = attackCache.get(w);
  if (!m) attackCache.set(w, (m = new Map()));
  const hit = m.get(i);
  if (hit && Math.abs(w.elapsed - hit.at) < 0.5) return hit.yes;
  const ours = (id: number) => {
    const o = w.rivals.byId(id);
    return !!o && !!o.orc && (o.orcCamp ?? 0) === i;
  };
  const near = (p: { x: number; y: number }) => Math.abs(p.x - home.x) < GUARD_R && Math.abs(p.y - home.y) < GUARD_R && Math.hypot(p.x - home.x, p.y - home.y) < GUARD_R;
  const fighting = (u: { combatMemory?: { enemy: number; enemyKind: string; phase: string }; x: number; y: number }) =>
    !!u.combatMemory && u.combatMemory.phase === "fight" && u.combatMemory.enemyKind === "brute" && near(u) && ours(u.combatMemory.enemy);
  const yes = w.dinos.some((d) => d.health > 0 && fighting(d)) || w.humans.some(fighting) || w.rivals.brutes.some((o) => !o.orc && o.hp > 0 && fighting(o));
  m.set(i, { at: w.elapsed, yes });
  return yes;
}

/** Add stone to a camp's pile (hauled home). */
export function addStone(w: World, i: number, n = 1) {
  const c = campOf(w, i);
  c.stone += n;
  save(w, i, c);
}

/**
 * An orc's job at camp (from orcCampLife's "build"): build the next piece if there's the stone for it, else haul
 * stone home from the nearest pile in reach. True = it has a job here (false: nothing to do at home).
 */
export function settlementWork(w: World, b: Brute, home: { x: number; y: number }, dt: number): boolean {
  const i = b.orcCamp ?? 0;
  const c = campOf(w, i);
  // carrying a rock home: drop it on the pile
  if (b.orcRock) {
    if (Math.hypot(b.x - home.x, b.y - home.y) > 60) {
      setB(b, "walk", home.x, home.y);
      moveBrute(w, b, dt, 70);
      b.orcFun = "haul";
      return true;
    }
    b.orcRock = false;
    b.orcFun = undefined;
    addStone(w, i);
    if (!b.bubble) say(b, "Rock for the camp!", 1.2);
    return true;
  }
  // (a piece that won't fit here, in the river or up a cliff: skipped)
  while (c.done < PLAN.length && c.prog === 0 && !pieceFits(w, home, c.done)) {
    c.done++;
    save(w, i, c);
  }
  const next = c.done < PLAN.length ? PLAN[c.done] : null;
  if (next && (c.stone >= COST[next.kind] || c.prog > 0)) {
    const x = home.x + next.dx + ((b.id % 3) - 1) * 26;
    const y = home.y + next.dy + 20;
    b.orcFun = "build";
    if (Math.hypot(b.x - x, b.y - y) > 10) {
      setB(b, "walk", x, y);
      moveBrute(w, b, dt, 80);
      return true;
    }
    b.vx = b.vy = 0;
    b.state = "fight";
    b.dir = home.x + next.dx > b.x ? 1 : -1;
    b.cd = Math.max(0, b.cd - dt);
    if (b.cd <= 0) {
      b.cd = 1;
      b.anim += 1;
      // (the stone goes on as it starts)
      if (c.prog === 0) c.stone -= COST[next.kind];
      c.prog += 1 / WORK[next.kind];
      if (w.inView(x, y, 80)) w.particles.burst(P.Rock, home.x + next.dx, home.y + next.dy, 4, 40, { z: 16, vz: 50, g: 200, size: 3, max: 0.5, color: "#8f8a83" });
      if (c.prog >= 1) {
        c.prog = 0;
        c.done++;
        if (!b.bubble) say(b, next.kind === "forge" ? "A FORGE! Stone axes for everyone!" : next.kind === "idol" ? "Look at our idol! Handsome!" : "Built it! Orc-made!", 2);
        announce(w, next, home);
      }
      save(w, i, c);
    }
    return true;
  }
  // stone to fetch: the nearest safe pile in reach (a smashed Stone Person, a stone or obsidian deposit)
  if (next) {
    const pile = safePile(w, i, home);
    if (pile) {
      b.orcFun = "haul";
      if (Math.hypot(b.x - pile.x, b.y - pile.y) > 30) {
        setB(b, "walk", pile.x, pile.y);
        moveBrute(w, b, dt, 85);
        return true;
      }
      pile.amount -= 1;
      if (pile.amount <= 0) {
        w.colony.nodes.splice(w.colony.nodes.indexOf(pile), 1);
        w.colony.version++;
      }
      b.orcRock = true;
      if (!b.bubble) say(b, "Got a big one!", 1.2);
      return true;
    }
    // nothing to pick up: hack a rock out of the black rock round camp (slower)
    const spot = quarrySpot(w, b, home);
    if (spot) {
      b.orcFun = "haul";
      if (Math.hypot(b.x - spot.x, b.y - spot.y) > 12) {
        setB(b, "walk", spot.x, spot.y);
        moveBrute(w, b, dt, 80);
        quarrying.delete(b);
        return true;
      }
      b.vx = b.vy = 0;
      b.state = "fight";
      b.dir = b.id % 2 ? 1 : -1;
      const t = (quarrying.get(b) ?? 0) + dt;
      quarrying.set(b, t);
      b.cd = Math.max(0, b.cd - dt);
      if (b.cd <= 0) {
        b.cd = 0.9;
        b.anim += 1;
        if (w.inView(spot.x, spot.y, 80)) {
          w.particles.burst(P.Rock, spot.x + b.dir * 18, spot.y, 3, 40, { z: 6, vz: 50, g: 220, size: 2.5, max: 0.5, color: "#3b3735" });
          w.sfx("crack", spot.x, spot.y, 0.25, 1.5);
        }
      }
      if (t >= QUARRY_S) {
        quarrying.delete(b);
        b.orcRock = true;
        if (!b.bubble) say(b, ["Got one out!", "Black rock! Good rock!", "Phew! Heavy!"][(b.id + Math.floor(w.elapsed)) % 3], 1.2);
      }
      return true;
    }
  }
  return false;
}

/** Where this orc quarries: a spot of open ground just outside camp (its own, by id). */
function quarrySpot(w: World, b: Brute, home: { x: number; y: number }) {
  for (let k = 0; k < 6; k++) {
    const a = b.id * 1.7 + k * 1.05;
    const r = 380 + (b.id % 3) * 40;
    const x = home.x + Math.cos(a) * r;
    const y = home.y + Math.sin(a) * r * 0.75;
    if (w.nav.passable("dino", x, y)) return { x, y };
  }
  return null;
}

function announce(w: World, p: OrcPiece, home: { x: number; y: number }) {
  const key = `orcBuilt:${p.kind}`;
  if (w.flags.has(key)) return;
  w.flags.add(key);
  const what = p.kind === "forge"
    ? "a STONE FORGE: now they make stone tools, stone-headed axes + spears that hit harder"
    : p.kind === "idol" ? "a great stone IDOL in the middle of their camp" : p.kind === "hut" ? "STONE HUTS" : p.kind === "wall" ? "a STONE WALL round their camp" : "stone LOOKOUT POSTS";
  w.toast("🪨", `The orcs are building up their camp with the stone they smash out of the Stone People: ${what}!`, home.x, home.y);
}
