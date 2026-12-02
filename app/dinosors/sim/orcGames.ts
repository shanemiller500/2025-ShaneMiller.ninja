/* ------------------------------------------------------------------ */
/*  Orc camp games (orcCampLife.ts): the silly stuff.                  */
/*                                                                     */
/*   • RACE: a few line up, "Ready... GO!", and leg it across the      */
/*     camp while the rest cheer at the finish. How it ends changes    */
/*     every time (RACE_ENDS): a clear winner; everybody trips and     */
/*     nobody wins; the leader faceplants right at the line and the    */
/*     other strolls past; a dead heat and a high five; or the sore    */
/*     loser shoves the winner over after.                            */
/*   • PIGGYBACK: they pair off, one hops up on the other's shoulders, */
/*     and they parade round the camp ("Giddy-up!" "You're HEAVY!").   */
/*     Some pairs wobble and topple over in a heap, some swap over,    */
/*     some keep going; everyone laughs at the ones who fall.          */
/*   • HIGH FIVE: pairs high-five, then shove each other over, get     */
/*     up, shove back, and fall about laughing. Now and then the high  */
/*     five misses completely and they both go flying.                 */
/*  Nobody is ever hurt. Everything here runs to the camp's clock: no   */
/*  dice (who + how it ends come from ids + the round).                */
/* ------------------------------------------------------------------ */
import { P } from "./particles";
import { moveBrute, say, setB } from "./rivals";
import type { Brute } from "./types";
import type { World } from "./world";

export type GameAct = "race" | "piggy" | "highfive" | "toss";
export const GAMES: readonly GameAct[] = ["race", "piggy", "highfive", "toss"];
/** How a stone toss goes (by the turn): a bullseye, short, on a watcher's head, straight up + down on its own. */
export const TOSS_ENDS = ["bullseye", "short", "bonk", "ownHead"] as const;
export type TossEnd = (typeof TOSS_ENDS)[number];
export const tossEnd = (turn: number, round: number, camp: number): TossEnd => TOSS_ENDS[(turn + round * 3 + camp) % TOSS_ENDS.length];
/** A rock in the air (drawn: render/orcSettlementArt.ts). */
export interface TossedRock { x0: number; y0: number; x1: number; y1: number; at: number; dur: number; h: number }
const tossed = new WeakMap<World, TossedRock[]>();
/** The rocks flying about the orc camps right now. */
export function tossedRocks(w: World): TossedRock[] {
  const l = tossed.get(w) ?? [];
  const live = l.filter((r) => w.elapsed < r.at + r.dur + 0.2 && w.elapsed >= r.at - 1);
  tossed.set(w, live);
  return live;
}
function throwRock(w: World, r: Omit<TossedRock, "at">) {
  const l = tossedRocks(w);
  l.push({ ...r, at: w.elapsed });
}
/** How a race ends (by the round). */
export const RACE_ENDS = ["winner", "allTrip", "faceplant", "tie", "soreLoser"] as const;
export type RaceEnd = (typeof RACE_ENDS)[number];
export const raceEnd = (round: number, camp: number): RaceEnd => RACE_ENDS[(round * 3 + camp) % RACE_ENDS.length];

const LAUGHS = ["HAHAHA!", "HAR HAR HAR!", "BWAHAHA!", "Hehehe!", "HAHA! Look at 'im!"];
const CHEER = ["GO GO GO!", "Run, you lump!", "Faster!", "My money's on the green one!", "Pick up your feet!"];

export interface GameCtx {
  w: World;
  b: Brute;
  dt: number;
  list: Brute[];
  round: number;
  camp: number;
  /** seconds into this round's game */
  t: number;
  home: { x: number; y: number };
}

/** Pairs, a green with a burnt where they can be (so the two kinds mix). */
export function pairsOf(list: Brute[]): [Brute, Brute][] {
  const green = list.filter((o) => o.orc === "green");
  const burnt = list.filter((o) => o.orc === "burnt");
  const mixed: Brute[] = [];
  while (green.length || burnt.length) {
    if (green.length) mixed.push(green.shift()!);
    if (burnt.length) mixed.push(burnt.shift()!);
  }
  const out: [Brute, Brute][] = [];
  for (let i = 0; i + 1 < mixed.length; i += 2) out.push([mixed[i], mixed[i + 1]]);
  return out;
}

const laugh = (o: Brute, k: number) => {
  if (!o.bubble) say(o, LAUGHS[(o.id + k) % LAUGHS.length], 1.6);
};
/** Say it once, as the clock passes `at` (within this frame). */
const at = (c: GameCtx, when: number) => c.t >= when && c.t - c.dt < when;

/** Walk somewhere (true once there). */
function go(c: GameCtx, x: number, y: number, speed = 80) {
  const b = c.b;
  if (Math.hypot(x - b.x, y - b.y) > 8) {
    setB(b, "walk", x, y);
    moveBrute(c.w, b, c.dt, speed);
    return false;
  }
  b.vx = b.vy = 0;
  return true;
}
/** Put it at (x, y) running (the legs go) toward dir. */
function runAt(b: Brute, x: number, y: number, dir: 1 | -1, speed: number) {
  b.x = x;
  b.y = y;
  b.vx = dir * speed;
  b.vy = 0;
  b.dir = dir;
  b.state = "walk";
}
/** Knocked over: lying there, a little bounce as it lands (s = seconds since it went down). */
function tumble(b: Brute, s: number) {
  b.orcFun = "tumble";
  b.vx = b.vy = 0;
  b.z = s < 0.4 ? Math.sin((s / 0.4) * Math.PI) * 12 : 0;
}

/** This orc's part in this round's game. True = handled. */
export function playGame(c: GameCtx, act: GameAct): boolean {
  if (act === "race") return race(c);
  if (act === "piggy") return piggy(c);
  if (act === "toss") return toss(c);
  return highFive(c);
}

/* ------------------------------ the race ------------------------------ */

function race(c: GameCtx): boolean {
  const { b, list, round, t, home, w } = c;
  const n = list.length;
  const racers = [list[round % n], list[(round + 1) % n], ...(n >= 5 ? [list[(round + 2) % n]] : [])].filter((o, i, a) => a.indexOf(o) === i);
  const start = { x: home.x - 210, y: home.y + 100 };
  const finish = { x: home.x + 190, y: home.y + 100 };
  const k = racers.indexOf(b);
  const end = raceEnd(round, c.camp);
  b.z = 0;
  if (k < 0) {
    // the crowd: along the finish line, cheering them in
    const s = list.filter((o) => !racers.includes(o)).indexOf(b);
    go(c, finish.x + 30 + (s % 2) * 24, finish.y - 60 + s * 26, 85);
    b.dir = -1;
    b.orcFun = "cheer";
    b.state = "rally";
    if (s === 0 && at(c, 3)) say(b, "Ready... GO!", 1.5);
    else if (t > 3.5 && t < 12 && !b.bubble && (Math.floor(t * 2) + b.id) % 7 === 0) say(b, CHEER[(b.id + round) % CHEER.length], 1.4);
    if (at(c, 13.5)) laugh(b, round);
    return true;
  }
  const lane = start.y + (k - (racers.length - 1) / 2) * 30;
  if (t < 3) {
    // lining up at the start
    b.orcFun = undefined;
    if (go(c, start.x, lane, 95)) b.dir = 1;
    if (k === 0 && at(c, 1.5)) say(b, "I'm gonna win!", 1.4);
    return true;
  }
  // how fast each goes (the winner is racer 0; a tie: both the same)
  const speed = end === "tie" ? (k < 2 ? 1 : 0.82) : k === 0 ? 1 : 0.84 - k * 0.04;
  const run = (t - 3) / 8;
  let p = Math.min(1, run * speed);
  const D = finish.x - start.x;
  // how it ends
  if (end === "allTrip" && p > 0.48) {
    // half way: down they all go
    const s = t - (3 + 0.48 / speed * 8);
    if (s < 3) {
      tumble(b, s);
      b.x = start.x + D * 0.48;
      b.y = lane;
      if (at(c, 3 + (0.48 / speed) * 8 + 0.5)) say(b, k === 0 ? "WHOA—" : "OOF!", 1.2);
      if (s > 1.6 && s - c.dt <= 1.6) laugh(b, k);
      return true;
    }
    b.orcFun = undefined;
    if (at(c, 13)) say(b, k === 0 ? "Nobody wins! HAHAHA!" : "Again! AGAIN!", 2);
    return go(c, start.x + D * 0.5, lane, 60), true;
  }
  if (end === "faceplant" && k === 0 && p > 0.9) {
    // the leader goes flat on its face right at the line…
    const s = t - (3 + 0.9 * 8);
    tumble(b, s);
    b.x = start.x + D * 0.9;
    b.y = lane;
    if (s < c.dt * 1.5) say(b, "NOOOO—", 1.2);
    if (at(c, 14)) say(b, "...best of three?", 2);
    return true;
  }
  if (end === "faceplant" && k === 1) {
    // …and the other strolls past it to win
    p = Math.min(1, run * 0.9);
  }
  if (p < 1) {
    b.orcFun = undefined;
    runAt(b, start.x + D * p, lane, 1, 120);
    return true;
  }
  // over the line
  b.vx = 0;
  b.state = "idle";
  b.x = finish.x;
  b.y = lane;
  const won = end === "tie" ? k < 2 : end === "faceplant" ? k === 1 : k === 0;
  b.orcFun = won ? "cheer" : undefined;
  // (each says its piece as it crosses the line)
  const crossed = 3 + 8 / (end === "faceplant" && k === 1 ? 0.9 : speed);
  if (at(c, crossed + 0.2)) {
    if (end === "tie" && k < 2) say(b, "TIE! HIGH FIVE!", 2);
    else if (won) say(b, end === "faceplant" ? "HAHA! I WIN! Watch your feet!" : "I WIN! I'M THE FASTEST!", 2);
    else say(b, "Aww! You cheated!", 1.6);
  }
  // the sore loser: a shove for the winner (who goes over)
  if (end === "soreLoser") {
    // (once the loser's in: a shove for the winner)
    const lost = 3 + 8 / (0.84 - 0.04) + 0.6;
    if (k === 0 && t > lost && t < lost + 3) tumble(b, t - lost);
    if (k === 1 && at(c, lost - 0.3)) say(b, "Winner, eh? SHOVE!", 1.4);
    if (k === 0 && at(c, lost + 0.2)) say(b, "HEY!", 1.2);
    if (at(c, lost + 2)) laugh(b, k);
  }
  if (end === "tie" && k < 2 && t > 11.2 && t < 12.5) {
    b.orcFun = "cheer";
    if (k === 0 && at(c, 11.6) && w.inView(b.x, b.y, 80)) w.particles.burst(P.Spark, b.x, b.y - 60, 10, 50, { z: 10, vz: 40, size: 3, max: 0.6, color: "#ffe28a" });
  }
  return true;
}

/* ------------------------------ piggyback ------------------------------ */

function piggy(c: GameCtx): boolean {
  const { b, list, round, t, home, w } = c;
  const pairs = pairsOf(list);
  const i = pairs.findIndex((p) => p.includes(b));
  if (i < 0) {
    // left over: walks alongside, laughing at them
    b.orcFun = "cheer";
    b.z = 0;
    go(c, home.x + 120, home.y + 160, 70);
    b.state = "rally";
    if (!b.bubble && (Math.floor(t) + b.id) % 9 === 0) laugh(b, round);
    return true;
  }
  const how = (round + i) % 3; // 0: topple, 1: swap over, 2: keep going
  const swapped = how === 1 && t > 12;
  const [first, second] = pairs[i];
  const carrier = swapped !== (round % 2 === 1) ? second : first;
  const rider = carrier === first ? second : first;
  // round and round the camp, a lap each
  const r = 110 + i * 45;
  const a = t * 0.5 + i * 2;
  const x = home.x + Math.cos(a) * r;
  const y = home.y + 80 + Math.sin(a) * r * 0.5;
  const dir: 1 | -1 = -Math.sin(a) >= 0 ? 1 : -1;
  // the climb-up (and the swap): the first couple of seconds
  const climbing = t < 2.5 || (how === 1 && t > 12 && t < 14);
  if (b === carrier) {
    if (t < 2.5) {
      b.orcFun = undefined;
      b.z = 0;
      return go(c, x, y, 80), true;
    }
    b.z = 0;
    if (how === 0 && t > 12 && t < 15) {
      tumble(b, t - 12);
      if (at(c, 12.1)) say(b, "Whoa whoa WHOA—", 1.3);
      if (at(c, 14)) laugh(b, i);
      return true;
    }
    b.orcFun = undefined;
    runAt(b, x, y, dir, 50);
    if (at(c, 5 + i)) say(b, "Ugh! You're HEAVY!", 1.6);
    if (how === 1 && at(c, 12.2)) say(b, "My turn up top!", 1.4);
    return true;
  }
  // the rider: up on its shoulders, wobbling about
  if (climbing && how !== 1) {
    b.orcFun = undefined;
    b.z = 0;
    if (go(c, carrier.x, carrier.y + 1, 90)) b.z = Math.min(48, (t % 2.5) * 30);
    return true;
  }
  if (how === 0 && t > 12 && t < 15) {
    // the topple: off the top, in a heap beside it
    tumble(b, t - 12);
    b.x = carrier.x + 24;
    b.y = carrier.y + 4;
    if (at(c, 12.3)) say(b, "AAAH!", 1.2);
    if (at(c, 14.2)) laugh(b, i + 1);
    // the rest of the camp falls about
    if (at(c, 12.6)) for (const o of list) if (o !== b && o !== carrier) laugh(o, i);
    return true;
  }
  b.orcFun = "ride";
  b.x = carrier.x + Math.sin(t * 5 + b.id) * 4;
  b.y = carrier.y + 1;
  b.z = 48 + Math.abs(Math.sin(t * 6)) * 4;
  b.dir = carrier.dir;
  b.vx = b.vy = 0;
  b.state = "rally";
  if (at(c, 4 + i)) say(b, "Giddy-up! FASTER!", 1.6);
  if (at(c, 9 + i)) say(b, "I'm the KING of the camp!", 1.6);
  if (w.inView(b.x, b.y, 60) && at(c, 15)) w.particles.burst(P.Spark, b.x, b.y - 80, 6, 30, { z: 40, vz: 30, size: 2, max: 0.5, color: "#ffe28a" });
  return true;
}

/* ------------------------------ high fives + shoves ------------------------------ */

function highFive(c: GameCtx): boolean {
  const { b, list, round, t, home, w } = c;
  const pairs = pairsOf(list);
  const i = pairs.findIndex((p) => p.includes(b));
  if (i < 0) {
    b.orcFun = "cheer";
    b.z = 0;
    b.state = "rally";
    if (!b.bubble && (Math.floor(t) + b.id) % 8 === 0) laugh(b, round);
    return true;
  }
  const [a, z] = pairs[i];
  const left = b === a;
  const other = left ? z : a;
  const how = (round + i) % 3; // 0: high five + shoves, 1: miss, 2: high five + a wrestle
  const spot = { x: home.x - 120 + (i % 3) * 120, y: home.y + 60 + Math.floor(i / 3) * 70 };
  const sx = spot.x + (left ? -20 : 20);
  b.z = 0;
  if (t < 3) {
    b.orcFun = undefined;
    if (go(c, sx, spot.y, 80)) b.dir = left ? 1 : -1;
    return true;
  }
  b.dir = left ? 1 : -1;
  // the high five (or the miss)
  if (t < 4.5) {
    b.orcFun = "cheer";
    b.state = "rally";
    b.x = sx;
    b.y = spot.y;
    if (at(c, 3.3) && left) say(b, how === 1 ? "HIGH FI—" : "HIGH FIVE!", 1.3);
    if (at(c, 3.6) && left && how !== 1 && w.inView(spot.x, spot.y, 80)) {
      w.particles.burst(P.Spark, spot.x, spot.y - 70, 12, 60, { z: 10, vz: 50, size: 3, max: 0.6, color: "#ffe28a" });
      w.sfx("thunk", spot.x, spot.y, 0.4, 1.6);
    }
    return true;
  }
  if (how === 1) {
    // the miss: both swing right past, and both go flying
    if (t < 8) {
      tumble(b, t - 4.5);
      b.x = sx + (left ? 26 : -26);
      if (at(c, 4.7)) say(b, left ? "...missed." : "OOF!", 1.3);
      if (at(c, 6.5)) laugh(b, i);
      return true;
    }
    b.orcFun = undefined;
    if (at(c, 9) && left) say(b, "Again! Properly this time!", 1.8);
    if (t > 10 && t < 11.5) {
      b.orcFun = "cheer";
      if (at(c, 10.3) && left) say(b, "HIGH FIVE!", 1.2);
    }
    if (at(c, 12)) laugh(b, i + 1);
    return true;
  }
  if (how === 2 && t > 6 && t < 11) {
    // a play wrestle: swings + tumbles, all in fun
    b.orcFun = "brawl";
    b.state = "fight";
    b.cd = Math.max(0, b.cd - c.dt);
    if (b.cd <= 0) {
      b.cd = 0.8 + (b.id % 3) * 0.15;
      b.anim += 1;
    }
    if (at(c, 6.2) && left) say(b, "Wrestle! WRESTLE!", 1.4);
    if (t > 9.5) tumble(b, t - 9.5);
    if (at(c, 10.5)) laugh(b, i);
    return true;
  }
  // the shoves: the left one shoves the right over, it gets up and shoves back
  const shoveA = t > 5.5 && t < 7.5;
  const shoveB = t > 8 && t < 10;
  if (!left && shoveA) {
    tumble(b, t - 5.5);
    b.x = sx + 28;
    if (at(c, 5.6)) say(b, "HEY!", 1.2);
    return true;
  }
  if (left && shoveA) {
    b.orcFun = undefined;
    if (at(c, 5.6)) say(b, "SHOVE!", 1.1);
    return true;
  }
  if (left && shoveB) {
    tumble(b, t - 8);
    b.x = sx - 28;
    if (at(c, 8.1)) say(b, "OOF! Fair enough!", 1.4);
    return true;
  }
  if (!left && shoveB) {
    b.orcFun = undefined;
    b.x = sx;
    if (at(c, 8.1)) say(b, "SHOVE BACK!", 1.1);
    return true;
  }
  b.orcFun = t > 10.5 && t < 12 ? "cheer" : undefined;
  b.x = sx;
  if (at(c, 10.6)) laugh(b, i + (left ? 0 : 2));
  if (at(c, 13) && left) say(b, "Best friends! HAHA!", 1.8);
  void other;
  return true;
}

/* ---------------------------- the stone toss ---------------------------- */

/** Seconds a turn at the toss takes (after TOSS_LINE s lining up). */
export const TOSS_TURN = 4;
const TOSS_LINE = 2;

/**
 * STONE TOSS (with the Stone People's rocks): one at a time they heave a rock at a stack of stones across the camp,
 * the rest crowding behind. A bullseye knocks the stack flying; one goes short and plops; one sails into a watcher's
 * head (BONK: over it goes); one goes straight up and comes down on the thrower's own head. Nobody's hurt.
 */
function toss(c: GameCtx): boolean {
  const { b, list, round, t, home, w } = c;
  const n = list.length;
  // (all well inside the camp: past HOME_R's 230 px, orcCampLife sends them home)
  const line = { x: home.x - 120, y: home.y + 130 };
  const target = { x: home.x + 160, y: home.y + 130 };
  const turn = Math.floor((t - TOSS_LINE) / TOSS_TURN);
  const tt = t - TOSS_LINE - turn * TOSS_TURN;
  const thrower = t < TOSS_LINE ? null : list[(turn + round) % n];
  const crowd = list.filter((o) => o !== thrower);
  const end = tossEnd(turn, round, c.camp);
  // the one it bonks: the nearest of the crowd to the line
  const victim = crowd[0];
  b.z = 0;
  if (b === thrower) {
    // (up to the line: it throws from wherever it's got to)
    const there = go(c, line.x, line.y, 100);
    b.dir = 1;
    if (there) b.state = "fight";
    b.orcFun = tt < 1 ? "toss" : undefined;
    if (at(c, TOSS_LINE + turn * TOSS_TURN + 0.1)) say(b, ["Watch THIS!", "Easy!", "Stand back!", "For the idol!"][(turn + b.id) % 4], 1.2);
    if (at(c, TOSS_LINE + turn * TOSS_TURN + 1)) {
      b.anim += 1;
      b.cd = 0.5;
      const lands = end === "bullseye" ? target : end === "short" ? { x: line.x + 110, y: line.y + 6 } : end === "bonk" ? { x: victim?.x ?? line.x, y: victim?.y ?? line.y } : { x: b.x + 4, y: b.y };
      throwRock(w, { x0: b.x + 12, y0: b.y, x1: lands.x, y1: lands.y, dur: end === "ownHead" ? 1.4 : 1, h: end === "ownHead" ? 150 : 70 });
    }
    const land = TOSS_LINE + turn * TOSS_TURN + (end === "ownHead" ? 2.4 : 2);
    if (at(c, land)) {
      if (end === "bullseye") {
        say(b, "BULLSEYE! I'm the BEST!", 1.6);
        if (w.inView(target.x, target.y, 80)) w.particles.burst(P.Rock, target.x, target.y, 10, 80, { z: 12, vz: 70, g: 220, size: 4, max: 0.7, color: "#8f8a83" });
        w.sfx("thunk", target.x, target.y, 0.4, 1.1);
      } else if (end === "short") say(b, "...it slipped.", 1.4);
      else if (end === "bonk") say(b, "Oops! HAHA!", 1.4);
      else say(b, "...ow.", 1.4);
    }
    if (end === "ownHead" && tt > 2.4 && tt < 3.9) tumble(b, tt - 2.4);
    return true;
  }
  // the crowd: bunched up by the line, watching
  const s = crowd.indexOf(b);
  go(c, line.x + 6 + (s % 3) * 26, line.y - 48 - Math.floor(s / 3) * 26, 85);
  b.dir = 1;
  b.state = "rally";
  b.orcFun = "cheer";
  if (!thrower) {
    b.orcFun = undefined;
    if (s === 0 && at(c, 0.5)) say(b, "Rock toss! Who's first?", 1.4);
    return true;
  }
  const land = TOSS_LINE + turn * TOSS_TURN + (end === "ownHead" ? 2.4 : 2);
  if (end === "bonk" && b === victim && tt > 2 && tt < 3.6) {
    tumble(b, tt - 2);
    if (at(c, land + 0.05)) say(b, "BONK! ...my head!", 1.4);
    return true;
  }
  if (at(c, land + 0.4)) {
    if (end === "bullseye") say(b, ["WOOO!", "Lucky shot!", "Again! Again!"][(b.id + turn) % 3], 1.3);
    else laugh(b, turn + s);
  }
  return true;
}
