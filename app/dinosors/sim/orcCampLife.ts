/* ------------------------------------------------------------------ */
/*  Orc camp life: the orcs at home.                                   */
/*                                                                     */
/*  Out on the hunt the orcs are as wild as ever (orcHunt.ts). But     */
/*  when they're home (well fed after a good meal, or at night round  */
/*  the fire, unless they're starving) the camp is a party, and both   */
/*  kinds, green orcs and burnt orcs, mingle and get on:               */
/*   • PARTY: they dance in a ring round the captives' cage, hopping   */
/*     and chanting; the captives can't help joining in.              */
/*   • PLAY-FIGHT: two of them (a green and a burnt one if they can)   */
/*     square up in the middle and brawl, all swings and tumbles; the  */
/*     rest stand round chanting "FIGHT! FIGHT!" and roaring with      */
/*     laughter every time one goes down. Nobody is ever hurt: it's    */
/*     all for fun, and at the end they clap each other on the back.  */
/*   • CHAT: green + burnt pair off and swap compliments + bad jokes.  */
/*   • CAPTIVE FUN: they fuss over their captives: juggling, tickling, */
/*     a hat, a snack, and the captives end up laughing along.         */
/*   • BUILD: by day they lend the Lava Monsters a hand with whatever   */
/*     they're putting up out over the lava lands (the river wall,     */
/*     their villages: lavaLands.ts): two peoples, one land.           */
/*   • THEIR OWN CAMP: with the Stone People's stone they build their */
/*     camp up (orcSettlement.ts): idol, huts, a wall, a forge, posts. */
/*     The home guard (one in three) is at it all day, never out on    */
/*     the hunt; on "build" days the whole camp joins in first.        */
/*   • STONE TOSS (orcGames.ts): rocks at a stack, mostly not.         */
/*   • The camp grows: well fed, now and then a new orc joins it, up   */
/*     to CAMP_MAX. And Lava Monsters drop by for the party.           */
/*  The camp's activity changes every ACT_S seconds (on its own        */
/*  clock). Nothing saved; no world dice (who + what from ids + time). */
/* ------------------------------------------------------------------ */
import { GAMES, playGame, type GameAct } from "./orcGames";
import { orcWorkSpot } from "./lavaLands";
import { moveBrute, setB, say } from "./rivals";
import { ORC_CAMPS, orcCamp } from "./lavaOrcs";
import type { Brute, Dino } from "./types";
import { setState } from "./dinos";
import { campAttacked, campHasWork, campThreatened, homeGuard, settlementWork } from "./orcSettlement";
import type { World } from "./world";

/** Below this hunger an orc near home is content to stay there (after a meal it rests a while). */
export const REST_HUNGER = 0.45;
/** At night they go home to party unless hungrier than this. */
export const NIGHT_HUNGER = 0.9;
/** How near home it has to be to join in (px): further, and it heads home first. */
const HOME_R = 900;
/** Seconds each activity lasts. */
export const ACT_S = 24;
export type CampAct = "party" | "brawl" | "chat" | "captives" | "build" | GameAct;
/** The camp's round of activities (the games, orcGames.ts, come round often: they're the most fun). */
const ACTS: CampAct[] = ["party", "build", "race", "brawl", "piggy", "chat", "build", "highfive", "captives", "race", "piggy", "highfive", "toss", "build"];
/** How far from camp they'll go to help build (px). */
const BUILD_REACH = 2600;
/** A new orc joins a camp every so often (s) when they're fed and home, up to this many to a camp. */
export const ORC_BIRTH = 240;
export const CAMP_MAX = 10;
/** A camp never dies out: down to fewer than this, a new orc turns up every ORC_RECRUIT s whatever's going on. */
export const CAMP_FLOOR = 3;
export const ORC_RECRUIT = 90;
const NEW_NAMES = ["Grub", "Skarr", "Ashbelly", "Moggo", "Krunk", "Tusky", "Emberjaw", "Gorb", "Sootfoot", "Blaze"];

const CHANTS = ["HOO! HAA!", "FIRE KING! FIRE KING!", "Orcs! Orcs! ORCS!", "Stomp! Stomp!", "La la LAAA!"];
const FIGHT_CHANT = ["FIGHT! FIGHT! FIGHT!", "Hit 'im!", "Get 'im, Gruk!", "Ooooh!", "Go green! Go burnt!"];
const LAUGHS = ["HAHAHA!", "HAR HAR HAR!", "Hehehe!", "BWAHAHA!", "He fell over! HAHA!"];
const CHAT: [string, string][] = [
  ["Your burns look great today!", "Thanks! Your green is SO green!"],
  ["Why did the orc cross the lava?", "...to get to the other SIZZLE! HAR!"],
  ["You smell like smoke.", "Aww, thank you!"],
  ["Nice tusks.", "I polished them! With rocks!"],
  ["Best camp ever.", "Best camp EVER!"],
];
const TEASE: [string, string][] = [
  ["Look! I juggle rocks!", "...that's actually quite good."],
  ["Tickle tickle!", "Hee hee! Stop it!"],
  ["A hat for you! A pot hat!", "...I do look rather dashing."],
  ["Have a snack, little snow-person!", "Mmm... it's burnt. Thanks anyway!"],
  ["Sing with us!", "Fire King, fire kiiing!"],
];

const campAct = (w: World, camp: number): CampAct => ACTS[Math.floor((w.elapsed + camp * 11) / ACT_S) % ACTS.length];
/** What camp `camp` is up to right now. */
export const campActNow = (w: World, camp: number): CampAct => campAct(w, camp);
const actRound = (w: World, camp: number) => Math.floor((w.elapsed + camp * 11) / ACT_S);
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** Where the captives' cage stands at a camp (as orcHunt locks a prisoner up). */
export const cageOf = (home: { x: number; y: number }) => ({ x: home.x + 55, y: home.y + 28 });

/** Seconds an orc that's been hit stops playing and fights (whatever's going for it: the hunt picks it up). */
const HURT_S = 8;
const hurt = new WeakMap<Brute, { hp: number; at: number }>();
/** Track its health (once a frame, from orcCampLife): been hit lately? */
function noteHurt(w: World, b: Brute) {
  const h = hurt.get(b);
  if (!h) hurt.set(b, { hp: b.hp, at: -1e9 });
  else {
    if (b.hp < h.hp - 1e-6) h.at = w.elapsed;
    h.hp = b.hp;
  }
}
const hitLately = (w: World, b: Brute) => w.elapsed - (hurt.get(b)?.at ?? -1e9) < HURT_S;

/** Is this orc at home with nothing better to do (resting after a meal, or the night's party)? */
export function atLeisure(w: World, b: Brute) {
  if (!b.orc || b.hp <= 0 || b.orcRecovering) return false;
  // (hit, or the camp's under attack: no games, they fight)
  if (hitLately(w, b) || campAttacked(w, b.orcCamp ?? 0, orcCamp(w, b.orcCamp ?? 0))) return false;
  const hunger = b.orcHunger ?? 0.6;
  const night = w.daylight < 0.25;
  // (the home guard: never out hunting unless it's starving, or something's at the camp's door: it sees it off)
  if (homeGuard(b)) return hunger < NIGHT_HUNGER && !campThreatened(w, b.orcCamp ?? 0, orcCamp(w, b.orcCamp ?? 0));
  return hunger < REST_HUNGER || (night && hunger < NIGHT_HUNGER);
}

/** The orcs at home at camp `camp` right now, by id (who does what comes from this order). */
function campers(w: World, camp: number, home: { x: number; y: number }) {
  return w.rivals.brutes.filter((o) => o.orc && (o.orcCamp ?? 0) === camp && o.hp > 0 && atLeisure(w, o) && dist(o, home) < 260 && !settling(w, o, camp, home)).sort((a, z) => a.id - z.id);
}
/** Busy building up its own camp (or hauling stone for it): out of the games. */
function settling(w: World, b: Brute, camp: number, home: { x: number; y: number }) {
  if (b.orcRock || b.orcFun === "haul") return true;
  if (w.daylight <= 0.3 || !campHasWork(w, camp, home)) return false;
  return homeGuard(b) || campAct(w, camp) === "build";
}

/** This camp's captives (locked up at the cage). */
const captivesOf = (w: World, b: Brute) => w.rivals.brutes.filter((o) => o.orcPrison && o.orcCaptor && w.rivals.byId(o.orcCaptor)?.orcCamp === b.orcCamp);

/** The two in the ring for this round's play-fight (a green against a burnt if there are both). */
function fighters(w: World, list: Brute[], round: number): [Brute, Brute] | null {
  if (list.length < 2) return null;
  const green = list.filter((o) => o.orc === "green");
  const burnt = list.filter((o) => o.orc === "burnt");
  if (green.length && burnt.length) return [green[round % green.length], burnt[(round + 1) % burnt.length]];
  const a = list[round % list.length];
  const b = list[(round + 1) % list.length];
  return a === b ? null : [a, b];
}

/**
 * The orc's camp life (from orcHunt, ahead of the hunt). True = handled. Takes it home first if it's resting but
 * still out; at home, does whatever the camp's doing.
 */
export function orcCampLife(w: World, b: Brute, dt: number): boolean {
  noteHurt(w, b);
  if (!atLeisure(w, b)) {
    // (off out: down off anyone's shoulders, up off the ground)
    if (b.orcFun === "ride" || b.orcFun === "tumble") b.z = 0;
    b.orcFun = undefined;
    return false;
  }
  const camp = b.orcCamp ?? 0;
  const home = orcCamp(w, camp);
  // building up their own camp with stone (the home guard all day; everyone on a "build" day), hauling it home
  if (settling(w, b, camp, home)) {
    b.z = 0;
    if (settlementWork(w, b, home, dt)) {
      const t = (w.elapsed + camp * 11) % ACT_S;
      if (b.orcFun === "build" && !b.bubble && (Math.floor(t) + b.id) % 9 === 0 && t % 1 < 0.04) say(b, ["Stone on stone!", "Orc-made! Orc-strong!", "Hold it STILL!", "Ow, my thumb!", "Biggest camp in the land!"][(b.id + Math.floor(w.elapsed / 9)) % 5], 1.6);
      return true;
    }
    b.orcFun = undefined;
  }
  const d = dist(b, home);
  // (too far off to bother: it carries on with whatever it was doing)
  if (d > HOME_R) {
    b.orcFun = undefined;
    return false;
  }
  // (out building for the day: it stays out at the works)
  const building = campAct(w, camp) === "build" && w.daylight > 0.3 && !!orcWorkSpot(w, b, BUILD_REACH);
  if (d > 230 && !building) {
    b.orcFun = undefined;
    setB(b, "home", home.x, home.y);
    moveBrute(w, b, dt, 95);
    return true;
  }
  const list = campers(w, camp, home);
  const me = Math.max(0, list.indexOf(b));
  const round = actRound(w, camp);
  const cage = cageOf(home);
  let act = campAct(w, camp);
  const caps = captivesOf(w, b);
  // (building is a daytime job, and only if something's going up in reach: else they party)
  const work = act === "build" && w.daylight > 0.3 ? orcWorkSpot(w, b, BUILD_REACH) : null;
  if (act === "build" && !work) act = "party";
  if (act === "captives" && !caps.length) act = "party";
  if (act === "brawl" && list.length < 3) act = "chat";
  if (act === "chat" && list.length < 2) act = "party";
  b.targetId = 0;
  // the games: races, piggybacks, high fives + shoves (orcGames.ts)
  if ((GAMES as readonly string[]).includes(act)) {
    if (list.length >= 2) return playGame({ w, b, dt, list, round, camp, t: (w.elapsed + camp * 11) % ACT_S, home }, act as GameAct);
    act = "party";
  }
  const go = (x: number, y: number, speed = 70) => {
    if (Math.hypot(x - b.x, y - b.y) > 8) {
      setB(b, "walk", x, y);
      moveBrute(w, b, dt, speed);
      return false;
    }
    b.vx = b.vy = 0;
    return true;
  };
  const talk = (text: string, every: number, offset = 0) => {
    if (!b.bubble && (Math.floor(w.elapsed / every) + b.id + offset) % 3 === 0 && (Math.floor(w.elapsed * 2) % 7) === b.id % 7) say(b, text, 2.2);
  };
  switch (act) {
    case "build": {
      // out to the works, hammering alongside the Lava Monsters
      b.orcFun = "build";
      b.z = 0;
      if (!go(work!.x, work!.y, 95)) return true;
      b.dir = work!.piece.x > b.x ? 1 : -1;
      b.state = "fight";
      b.cd = Math.max(0, b.cd - dt);
      if (b.cd <= 0) {
        b.cd = 1.1 + (b.id % 3) * 0.2;
        b.anim += 1;
        if (w.inView(b.x, b.y, 80)) w.sfx("thunk", work!.piece.x, work!.piece.y, 0.3, 1.4);
      }
      talk(["Heave!", "Build! Build!", "For the Fire King!", "Wall goes UP!", "Hot rocks! Hot rocks!"][(round + me) % 5], 4);
      return true;
    }
    case "party": {
      // round and round the cage, hopping and chanting
      const n = Math.max(1, list.length);
      const a = w.elapsed * 0.6 + (me / n) * Math.PI * 2;
      const r = 70 + (me % 2) * 18;
      go(cage.x + Math.cos(a) * r, cage.y + Math.sin(a) * r * 0.55, 90);
      b.z = Math.abs(Math.sin(w.elapsed * 6 + b.id)) * 9;
      b.orcFun = "dance";
      b.state = "rally";
      talk(CHANTS[(round + me) % CHANTS.length], 3);
      return true;
    }
    case "brawl": {
      const pair = fighters(w, list, round);
      const mid = { x: home.x - 10, y: home.y + 70 };
      if (pair && (pair[0] === b || pair[1] === b)) {
        const other = pair[0] === b ? pair[1] : pair[0];
        const side = pair[0] === b ? -1 : 1;
        b.z = 0;
        b.orcFun = "brawl";
        if (!go(mid.x + side * 22, mid.y, 80)) return true;
        b.dir = other.x > b.x ? 1 : -1;
        b.state = "fight";
        // a swing every so often (no harm in it: it's play), and now and then a tumble
        b.cd = Math.max(0, b.cd - dt);
        if (b.cd <= 0) {
          b.cd = 0.9 + (b.id % 3) * 0.2;
          b.anim += 1;
          w.sfx("thunk", mid.x, mid.y, 0.35, 1.3);
          const tumble = (Math.floor(w.elapsed) + b.id) % 4 === 0;
          if (tumble) {
            other.z = 14;
            say(other, other.id % 2 ? "Oof!" : "Ow! My tusk!", 1.4);
            for (const o of list) if (o !== b && o !== other && !o.bubble) say(o, LAUGHS[(o.id + round) % LAUGHS.length], 1.6);
          }
        }
        if (b.z > 0) b.z = Math.max(0, b.z - dt * 40);
        // the bell: the winner crows, the loser laughs it off
        const left = ACT_S - ((w.elapsed + camp * 11) % ACT_S);
        if (left < 1.2 && !b.bubble) say(b, pair[0] === b ? "I WIN! HAHA!" : "Best of three? HAR!", 2);
        return true;
      }
      // everyone else: a ring round them, chanting and laughing
      const n = Math.max(1, list.length - 2);
      const k = list.filter((o) => !pair || (o !== pair[0] && o !== pair[1])).indexOf(b);
      const a = (k / n) * Math.PI * 2;
      go(mid.x + Math.cos(a) * 85, mid.y + Math.sin(a) * 45, 80);
      b.dir = mid.x > b.x ? 1 : -1;
      b.state = "rally";
      b.orcFun = "cheer";
      b.z = Math.abs(Math.sin(w.elapsed * 4 + b.id)) * 4;
      // (the first in the ring always leads the chant)
      talk(FIGHT_CHANT[k === 0 ? 0 : (round + k) % FIGHT_CHANT.length], 2);
      return true;
    }
    case "chat": {
      // green + burnt pair off and chat
      const greens = list.filter((o) => o.orc === "green");
      const burnts = list.filter((o) => o.orc === "burnt");
      const mine = b.orc === "green" ? greens : burnts;
      const theirs = b.orc === "green" ? burnts : greens;
      const k = mine.indexOf(b);
      const pal = theirs.length ? theirs[k % theirs.length] : list[(me + 1) % list.length];
      if (!pal || pal === b) return false;
      const spot = { x: home.x - 90 + (k % 3) * 70, y: home.y + 40 + Math.floor(k / 3) * 40 };
      const first = b.orc === "green" || (b.orc === pal.orc && b.id < pal.id);
      b.z = 0;
      b.orcFun = "chat";
      if (!go(spot.x + (first ? -16 : 16), spot.y, 70)) return true;
      b.dir = first ? 1 : -1;
      b.state = "idle";
      const [a, z] = CHAT[(round + k) % CHAT.length];
      const t = (w.elapsed + camp * 11) % ACT_S;
      if (first && t > 3 && t < 3.2 && !b.bubble) say(b, a, 3);
      if (!first && t > 6.5 && t < 6.7 && !b.bubble) say(b, z, 3);
      if (t > 10 && t < 10.2) say(b, LAUGHS[(b.id + round) % LAUGHS.length], 1.6);
      return true;
    }
    case "captives": {
      // fussing over the captives (each takes a turn at one)
      const cap = caps[me % caps.length];
      b.orcFun = "tease";
      b.z = 0;
      if (!go(cap.x + ((me % 2) ? 26 : -26), cap.y + ((me >> 1) % 2) * 14, 70)) return true;
      b.dir = cap.x > b.x ? 1 : -1;
      b.state = me % 2 ? "rally" : "idle";
      const [a, z] = TEASE[(round + me) % TEASE.length];
      const t = (w.elapsed + camp * 11 + me * 5) % ACT_S;
      if (t > 2 && t < 2.2 && !b.bubble) say(b, a, 2.6);
      if (t > 5 && t < 5.2 && !cap.bubble) say(cap, z, 2.6);
      if (t > 8 && t < 8.2) say(b, LAUGHS[(b.id + round) % LAUGHS.length], 1.6);
      return true;
    }
  }
  return false;
}

/** Once a second-ish (from orcHostageTick): a camp that's fed and home now and then gains a new orc. */
const births = new WeakMap<World, Map<number, number>>();
export function orcBirthTick(w: World) {
  let m = births.get(w);
  if (!m) births.set(w, (m = new Map()));
  const camps = new Set(w.rivals.brutes.filter((o) => o.orc).map((o) => o.orcCamp ?? 0));
  // (the native camps count even when there's nobody left at one: it gets topped up)
  if (w.flags.has("lavaOrcs:1")) ORC_CAMPS.forEach((_, i) => camps.add(i));
  camps.forEach((camp) => {
    const home = orcCamp(w, camp);
    const all = w.rivals.brutes.filter((o) => o.orc && (o.orcCamp ?? 0) === camp && o.hp > 0);
    // (nearly wiped out: topped up sooner, ORC_RECRUIT, whatever's going on: a camp never dies out)
    const low = all.length < CAMP_FLOOR;
    if (!m!.has(camp)) m!.set(camp, w.elapsed + (low ? ORC_RECRUIT : ORC_BIRTH));
    if (low) m!.set(camp, Math.min(m!.get(camp)!, w.elapsed + ORC_RECRUIT));
    if (w.elapsed < m!.get(camp)!) return;
    m!.set(camp, w.elapsed + (low ? ORC_RECRUIT : ORC_BIRTH));
    const here = campers(w, camp, home);
    if (all.length >= CAMP_MAX || (here.length < 2 && !low)) return;
    const kind = all.filter((o) => o.orc === "green").length <= all.length / 2 ? "green" : "burnt";
    const id = w.nextId();
    const x = home.x + ((id % 5) - 2) * 18;
    const y = home.y + 30;
    const pack = (here[0] ?? all[0])?.orcPack;
    w.rivals.brutes.push({
      id, kind: "brute", name: NEW_NAMES[id % NEW_NAMES.length], clan: -2, orc: kind, orcCamp: camp, ...(pack !== undefined ? { orcPack: pack } : {}),
      x, y, z: 0, vx: 0, vy: 0, dir: -1, hp: 1, age: 240, weapon: id % 3 ? "spear" : "axe",
      state: "idle", stateT: 0, think: 0, tx: x, ty: y, targetId: 0, cd: 0, anim: 0,
      path: null, pathI: 0, pathKey: 0, stuckT: 0, raid: false, war: 0, captive: 0, loot: 0, bubble: null, tint: "#e06c27",
      orcHunger: 0.2,
    } as Brute);
    for (const o of here) if (!o.bubble) say(o, "A new one for the camp! HOORAY!", 2);
    if (low && !w.flags.has("orcRecruit")) {
      w.flags.add("orcRecruit");
      w.toast("🔥", "An orc camp nearly wiped out gets new orcs coming in from the burnt lands: the orc camps never die out.", x, y);
    }
    if (!w.flags.has("orcBorn") || w.inView(x, y, 200)) {
      w.flags.add("orcBorn");
      w.toast("🎉", `A new orc has joined the camp: ${NEW_NAMES[id % NEW_NAMES.length]}! Well fed and at home, the orc camps grow.`, x, y);
    }
  });
}

/**
 * A Lava Monster's part (from lavaThink): when an orc camp near it is partying, a few of them (the idle ones,
 * one in four) wander over and dance in the outer ring. True = handled.
 */
export function orcGuestThink(w: World, d: Dino & { lavaJoy?: number }): boolean {
  if (d.targetId || d.id % 4 !== 1) return false;
  for (const camp of Array.from(new Set(w.rivals.brutes.filter((o) => o.orc).map((o) => o.orcCamp ?? 0)))) {
    if (campAct(w, camp) !== "party") continue;
    const home = orcCamp(w, camp);
    if (Math.hypot(d.x - home.x, d.y - home.y) > 1100) continue;
    if (!campers(w, camp, home).length) continue;
    const cage = cageOf(home);
    const a = w.elapsed * 0.45 + d.id;
    const x = cage.x + Math.cos(a) * 150;
    const y = cage.y + Math.sin(a) * 80;
    if (Math.hypot(d.x - x, d.y - y) > 20) {
      if (d.state !== "wander" || Math.hypot(d.tx - x, d.ty - y) > 10) setState(d, "wander", x, y);
    } else if (d.state !== "idle") setState(d, "idle", d.x, d.y);
    d.lavaJoy = Math.max(d.lavaJoy ?? 0, 1);
    return true;
  }
  return false;
}

/**
 * The captives' part (from orcHostageTick, every frame): at the party they can't help dancing too, hopping on the
 * spot in their cage. True = it's party time at this one's camp.
 */
export function captiveDances(w: World, cap: Brute): boolean {
  const captor = cap.orcCaptor ? w.rivals.byId(cap.orcCaptor) : null;
  if (!captor || !cap.orcPrison) return false;
  const camp = captor.orcCamp ?? 0;
  const act = campAct(w, camp);
  if (act !== "party") return false;
  const home = orcCamp(w, camp);
  if (!campers(w, camp, home).length) return false;
  cap.z = Math.abs(Math.sin(w.elapsed * 5 + cap.id)) * 6;
  if (!cap.bubble && (Math.floor(w.elapsed * 2) + cap.id) % 23 === 0) say(cap, cap.id % 2 ? "Hee hee! This is fun!" : "Fire King! ...wait, what am I saying?", 2.2);
  return true;
}

/** Camp panel: n new grown orcs for camp `camp`, standing at its middle (beyond CAMP_MAX if the player wants). */
export function addCampOrcs(w: World, camp: number, n = 3): Brute[] {
  const home = orcCamp(w, camp);
  const all = w.rivals.brutes.filter((o) => o.orc && (o.orcCamp ?? 0) === camp && o.hp > 0);
  const pack = all.find((o) => o.orcPack !== undefined)?.orcPack;
  let green = all.filter((o) => o.orc === "green").length;
  const out: Brute[] = [];
  for (let k = 0; k < n; k++) {
    const id = w.nextId();
    const kind = green <= (all.length + out.length) / 2 ? "green" : "burnt";
    if (kind === "green") green++;
    const x = home.x + ((k % 5) - 2) * 22;
    const y = home.y + 30 + Math.floor(k / 5) * 22;
    out.push({
      id, kind: "brute", name: NEW_NAMES[id % NEW_NAMES.length], clan: -2, orc: kind, orcCamp: camp, ...(pack !== undefined ? { orcPack: pack } : {}),
      x, y, z: 0, vx: 0, vy: 0, dir: -1, hp: 1, age: 240, weapon: id % 3 ? "spear" : "axe",
      state: "idle", stateT: 0, think: 0, tx: x, ty: y, targetId: 0, cd: 0, anim: k,
      path: null, pathI: 0, pathKey: 0, stuckT: 0, raid: false, war: 0, captive: 0, loot: 0, bubble: null, tint: "#e06c27",
      orcHunger: 0.2,
    } as Brute);
  }
  w.rivals.brutes.push(...out);
  if (out[0]) say(out[0], "NEW HERE! WHERE'S THE FOOD?", 2.5);
  for (const o of campers(w, camp, home)) if (!o.bubble && !out.includes(o)) say(o, "More of us! HOORAY!", 2);
  return out;
}
