/* ------------------------------------------------------------------ */
/*  Stone People.                                                      */
/*                                                                     */
/*   • A Lava Monster that sets solid stands frozen as a statue        */
/*     (lavaFolk.ts) for a few minutes (AWAKEN)… then it cracks, and   */
/*     steps out of its statue as a STONE PERSON: walking grey rock    */
/*     with pale glowing eyes. (Dig the statue away before then and    */
/*     it never wakes.)                                                */
/*   • It's rock all through: water and ice can't freeze it.          */
/*     Fire cracks it, and sustained heat can kill it.               */
/*   • It wanders the land and attacks anything that moves (people,   */
/*     Neanderthals, animals, Yetis, Lava Monsters, other peoples)     */
/*     with its great rock fists: hard enough to kill.                 */
/*   • Every hit knocks a chunk off it: after STONE_HITS it falls       */
/*     apart into a PILE OF ROCKS, a stone deposit to collect.          */
/*  Not saved: its hits left (a load brings it back whole).            */
/* ------------------------------------------------------------------ */
import { sp } from "../data/species";
import { dies } from "./death";
import { addDino, emote, setState, sizeOf, walkable } from "./dinos";
import { say } from "./humans";
import { hurtHuman } from "./injury";
import { P } from "./particles";
import { makeRng, pick, type Rng } from "./rng";
import { hitDino } from "./tribe";
import { TILE, type Brute, type Dino, type Human } from "./types";
import type { World } from "./world";
import { woodsSpeed } from "./deepWoods";

export const STONE_FOLK = "stoneFolk" as const;
export const isStoneFolk = (d: Pick<Dino, "species">) => d.species === STONE_FOLK;

/** A statue stands frozen this long before it wakes as a Stone Person (s). */
export const AWAKEN = 180;
/** How many hits one takes before it falls apart. */
export const STONE_HITS = 6;
/** It goes for anything that moves this close (px), and gives up past this. */
export const STONE_SENSE = 360;
const GIVE_UP = 620;
/** Its fists: reach beyond its bulk (px), seconds between blows, what a blow does (to one of ours / a Neanderthal: a
 *  fraction of their health; to an animal: hp), and how fast it lumbers at a foe (px/s). */
export const FIST = { reach: 16, cd: 1.7, human: 0.34, brute: 0.3, dino: 46, speed: 34 };
/** The pile of rocks it leaves (stone to collect). */
const ROCKS = 6;

type Foe = { kind: "human"; h: Human } | { kind: "brute"; b: Brute } | { kind: "dino"; d: Dino };
const posOf = (f: Foe) => (f.kind === "human" ? f.h : f.kind === "brute" ? f.b : f.d);

interface Life {
  rng: Rng;
}
const lives = new WeakMap<World, Life>();
function lifeOf(w: World): Life {
  let l = lives.get(w);
  if (!l) lives.set(w, (l = { rng: makeRng(w.seed * 571 + 29) }));
  return l;
}
/** seconds till its next blow */
const fists = new WeakMap<Dino, number>();
/** Each defender gets one counterblow per fist interval, even against a crowd of Stone People. */
const counters = new WeakMap<Human | Brute | Dino, number>();

/* ------------------------------ waking ------------------------------ */

/** A statue's time is up: it cracks open and steps out as a Stone Person (from lavaFolk's statues tick). */
export function awaken(w: World, at: { x: number; y: number; dir: 1 | -1 }, source: "statue" | "placed" = "statue"): Dino {
  const l = lifeOf(w);
  // (made with its own dice, not the world's: the rest of the world plays out the same)
  const shared = w.rng;
  w.rng = l.rng;
  let d: Dino;
  try {
    d = addDino(w, STONE_FOLK, at.x, at.y, { growth: 1, homeX: at.x, homeY: at.y, hunger: 0, thirst: 0 });
  } finally {
    w.rng = shared;
  }
  d.dir = at.dir;
  d.layT = 1e9;
  d.stoneHits = STONE_HITS;
  emote(d, "❗", 2);
  w.particles.burst(P.Rock, at.x, at.y, 16, 90, { z: 30, vz: 90, g: 220, size: 4, max: 1, color: "#8f8a83" });
  w.particles.burst(P.Dust, at.x, at.y, 10, 60, { size: 14, max: 1.2, color: "rgba(150,145,135,0.6)" });
  w.sfx("crack", at.x, at.y, 1, 0.6);
  if (!w.flags.has("stoneFolkSeen")) {
    w.flags.add("stoneFolkSeen");
    w.toast("🗿", `${source === "placed" ? "A STONE PERSON rises as living rock!" : "A STONE PERSON! A Lava Monster's statue has cracked open and walked out as living rock."} It can't be frozen, but fire cracks it. Everyone nearby fights back against its rock fists. Hit it again and again: it falls apart into a pile of rocks you can collect.`, at.x, at.y);
    w.discover(STONE_FOLK, at.x, at.y);
  }
  return d;
}

/* ------------------------------ the brain ------------------------------ */

function okHuman(h: Human) {
  return !h.under && !h.aloft && !h.hung && !h.yetiHeld && !h.captive && h.level === 0 && h.state !== "down" && !h.chariot;
}
function okBrute(b: Brute) {
  return b.hp > 0 && !b.snatched && !b.falling && !b.captive && b.z <= 20 && !b.boat && !b.onDragon;
}
/** Anything that moves: every animal that walks the ground (not another Stone Person, not an egg). */
function okDino(me: Dino, d: Dino) {
  return d !== me && !isStoneFolk(d) && !d.under && !d.caged && !d.netted && d.health > 0 && d.state !== "faint" && d.state !== "carried" && d.z < 8 && sp(d.species).move !== "fly" && sp(d.species).move !== "swim";
}

function foeById(w: World, me: Dino, id: number): Foe | null {
  if (!id) return null;
  const h = w.humans.find((x) => x.id === id);
  if (h) return okHuman(h) ? { kind: "human", h } : null;
  const b = w.rivals.byId(id);
  if (b) return okBrute(b) ? { kind: "brute", b } : null;
  const d = w.dinoById(id);
  return d && okDino(me, d) ? { kind: "dino", d } : null;
}

/** The nearest thing that moves within r. */
function nearestFoe(w: World, me: Dino, r: number): Foe | null {
  let best: Foe | null = null;
  let bd = r;
  for (const h of w.humans) {
    if (Math.abs(h.x - me.x) > bd || !okHuman(h)) continue;
    const dist = Math.hypot(h.x - me.x, h.y - me.y);
    if (dist < bd) {
      bd = dist;
      best = { kind: "human", h };
    }
  }
  for (const b of w.rivals.brutes) {
    if (Math.abs(b.x - me.x) > bd || !okBrute(b)) continue;
    const dist = Math.hypot(b.x - me.x, b.y - me.y);
    if (dist < bd) {
      bd = dist;
      best = { kind: "brute", b };
    }
  }
  for (const d of w.dinos) {
    if (Math.abs(d.x - me.x) > bd || !okDino(me, d)) continue;
    const dist = Math.hypot(d.x - me.x, d.y - me.y);
    if (dist < bd) {
      bd = dist;
      best = { kind: "dino", d };
    }
  }
  return best;
}

/** Its brain (thinkDino hands it over). Always decides. */
export function stoneThink(w: World, d: Dino): boolean {
  if (d.state === "knocked" || d.state === "carried") return false;
  const l = lifeOf(w);
  d.hunger = 0;
  d.thirst = 0;
  d.fear = 0;
  d.layT = 1e9;
  // after something: keep at it while it's in reach
  const cur = foeById(w, d, d.targetId);
  if (cur) {
    const p = posOf(cur);
    if (Math.hypot(p.x - d.x, p.y - d.y) < GIVE_UP && d.stateT < 20) {
      if (d.state !== "chase") setState(d, "chase", p.x, p.y);
      return true;
    }
    d.targetId = 0;
  }
  const foe = nearestFoe(w, d, STONE_SENSE);
  if (foe) {
    const p = posOf(foe);
    d.targetId = p.id;
    setState(d, "chase", p.x, p.y);
    emote(d, "😠", 1.2);
    w.sfx("rumble", d.x, d.y, 0.5, 1.3);
    return true;
  }
  d.targetId = 0;
  // it wanders: a long slow trudge somewhere, a stand, another trudge
  if (d.state === "wander" && Math.hypot(d.tx - d.x, d.ty - d.y) > 12 && d.stateT < 30) return true;
  if (d.state === "idle" && d.stateT < 4 + (d.id % 4)) return true;
  if (l.rng() < 0.3) {
    setState(d, "idle", d.x, d.y);
    return true;
  }
  for (let t = 0; t < 10; t++) {
    const a = l.rng() * Math.PI * 2;
    const r = 160 + l.rng() * 360;
    const x = d.x + Math.cos(a) * r;
    const y = d.y + Math.sin(a) * r * 0.75;
    if (walkable(w, d, x, y)) {
      setState(d, "wander", x, y);
      return true;
    }
  }
  setState(d, "idle", d.x, d.y);
  return true;
}

/** Per frame (actDino hands it over): the lumbering charge + the rock fists. True = it moved itself this frame. */
export function stoneAct(w: World, d: Dino, dt: number): boolean {
  d.strike = Math.max(0, (d.strike ?? 0) - dt * 1.4);
  // Its own brain bypasses ordinary animal movement and its hot-foot checks.
  if (d.z < 4 && w.fire.at(Math.floor(d.x / TILE), Math.floor(d.y / TILE)) > 0.3) {
    d.health -= dt * 0.25;
  }
  if (d.health <= 0) {
    crumble(w, d);
    return true;
  }
  fists.set(d, Math.max(0, (fists.get(d) ?? 0) - dt));
  if (d.state !== "chase") return false;
  const foe = foeById(w, d, d.targetId);
  if (!foe) {
    d.targetId = 0;
    setState(d, "idle", d.x, d.y);
    return false;
  }
  const p = posOf(foe);
  // Close, able-bodied people and animals defend themselves and their neighbours.
  // Keep their native jobs/brains intact; this is a local counterblow, not a new hunt.
  defendAgainstStone(w, d);
  if (!w.dinos.includes(d)) return true;
  const dist = Math.hypot(p.x - d.x, p.y - d.y);
  const reach = sizeOf(d) * 0.4 + FIST.reach + (foe.kind === "dino" ? sizeOf(foe.d) * 0.3 : 8);
  d.dir = p.x > d.x ? 1 : -1;
  d.tx = p.x;
  d.ty = p.y;
  if (dist > reach) {
    const v = FIST.speed * (d.slowT ? 0.5 : 1) * woodsSpeed(w, d);
    const nx = d.x + ((p.x - d.x) / dist) * v * dt;
    const ny = d.y + ((p.y - d.y) / dist) * v * dt;
    if (walkable(w, d, nx, ny)) {
      d.x = nx;
      d.y = ny;
    } else d.stuckT += dt;
    d.vx = ((p.x - d.x) / dist) * v;
    d.vy = ((p.y - d.y) / dist) * v;
    d.anim += dt * 4;
    return true;
  }
  d.vx = d.vy = 0;
  if (!fists.get(d)) {
    fists.set(d, FIST.cd);
    d.strike = 1;
    punch(w, d, foe);
  }
  return true;
}

function defendAgainstStone(w: World, stone: Dino) {
  const strike = (e: Human | Brute | Dino, reach: number) => {
    if (Math.hypot(e.x - stone.x, e.y - stone.y) > reach || w.nav.wallBetween(e.x, e.y, stone.x, stone.y)) return;
    if ((counters.get(e) ?? -Infinity) > w.elapsed) return;
    counters.set(e, w.elapsed + FIST.cd);
    e.dir = stone.x > e.x ? 1 : -1;
    if (e.kind === "dino") e.strike = 1;
    if (e.kind === "human") say(e, "Fight back! Stone Person!", 1.5);
    hitDino(w, stone, 5, e.x, e.y);
  };
  const reach = sizeOf(stone) * 0.4 + FIST.reach;
  for (const h of w.humans) {
    if ((stone.stoneHits ?? STONE_HITS) <= 0) return;
    if (okHuman(h) && !h.child && h.hp >= 0.45 && !h.riding) strike(h, reach + 12);
  }
  for (const b of w.rivals.brutes) {
    if ((stone.stoneHits ?? STONE_HITS) <= 0) return;
    if (okBrute(b) && !b.hidden && !(b.up && b.up > 8)) strike(b, reach + 12);
  }
  for (const d of w.dinos) {
    if ((stone.stoneHits ?? STONE_HITS) <= 0) return;
    if (okDino(stone, d) && d.growth >= 0.5 && !d.rider && !d.chariot && d.state !== "knocked" && d.state !== "ridden") strike(d, reach + sizeOf(d) * 0.3);
  }
}

const OUCH = ["It's made of rock!", "Ow! Rock fists!", "Run, it's a Stone Person!", "It hits like a boulder!"];

/** A blow of its rock fist. */
function punch(w: World, d: Dino, foe: Foe) {
  const l = lifeOf(w);
  const p = posOf(foe);
  w.sfx("thud", p.x, p.y, 1, 0.55);
  w.particles.burst(P.Dust, p.x, p.y, 6, 50, { size: 8, max: 0.6, color: "rgba(150,145,135,0.7)" });
  if (foe.kind === "human") {
    const h = foe.h;
    say(h, pick(l.rng, OUCH), 1.6);
    const down = hurtHuman(w, h, FIST.human, d.x, d.y, "club");
    if (down && w.tribe.danger !== "calm") {
      dies(w, h, `${h.name} was crushed by a Stone Person.`);
      d.targetId = 0;
    }
  } else if (foe.kind === "brute") {
    w.rivals.hit(w, foe.b, FIST.brute, d.x, d.y, true);
  } else {
    hitDino(w, foe.d, FIST.dino, d.x, d.y);
  }
}

/* ------------------------------ breaking it ------------------------------ */

/**
 * A blow on a Stone Person (from tribe.hitDino, for everything that hits it): a chunk knocked off, and after
 * STONE_HITS it falls apart into a pile of rocks. Fire can also wear it down.
 */
export function stoneStruck(w: World, d: Dino, fx: number, fy: number) {
  d.stoneHits = (d.stoneHits ?? STONE_HITS) - 1;
  d.health = Math.min(d.health, Math.max(0.01, d.stoneHits / STONE_HITS));
  w.particles.burst(P.Rock, d.x, d.y, 6, 60, { z: sizeOf(d) * 0.5, vz: 50, g: 220, size: 3, max: 0.7, color: "#8f8a83" });
  w.sfx("crack", d.x, d.y, 0.7, 1.2);
  if (d.stoneHits <= 0) {
    crumble(w, d);
    return;
  }
  // it turns on whatever hit it
  if (!d.targetId) {
    const h = w.humans.find((x) => Math.hypot(x.x - fx, x.y - fy) < 40);
    if (h) {
      d.targetId = h.id;
      setState(d, "chase", h.x, h.y);
    }
  }
}

/** Beaten: it falls apart into a pile of rocks (a stone deposit to collect). */
export function crumble(w: World, d: Dino) {
  w.particles.burst(P.Rock, d.x, d.y, 22, 110, { z: sizeOf(d) * 0.6, vz: 90, g: 240, size: 5, max: 1.1, color: "#8f8a83" });
  w.particles.burst(P.Dust, d.x, d.y, 12, 70, { size: 18, max: 1.4, color: "rgba(150,145,135,0.6)" });
  w.sfx("crack", d.x, d.y, 1.1, 0.5);
  const node = { id: w.nextId(), kind: "stone" as const, x: d.x, y: d.y + 6, amount: ROCKS, max: ROCKS, found: true, variant: d.id % 4 };
  w.colony.nodes.push(node);
  w.colony.version++;
  w.discover("hunted", d.x, d.y);
  if (!w.flags.has("stoneFolkBroken")) {
    w.flags.add("stoneFolkBroken");
    w.toast("🪨", "The Stone Person has fallen apart into a pile of rocks! Send people to collect the stone.", d.x, d.y);
  }
  w.removeDino(d);
}

