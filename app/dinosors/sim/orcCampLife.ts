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
/*  The camp's activity changes every ACT_S seconds (on its own        */
/*  clock). Nothing saved; no world dice (who + what from ids + time). */
/* ------------------------------------------------------------------ */
import { moveBrute, setB, say } from "./rivals";
import { orcCamp } from "./lavaOrcs";
import type { Brute } from "./types";
import type { World } from "./world";

/** Below this hunger an orc near home is content to stay there (after a meal it rests a while). */
export const REST_HUNGER = 0.45;
/** At night they go home to party unless hungrier than this. */
export const NIGHT_HUNGER = 0.9;
/** How near home it has to be to join in (px): further, and it heads home first. */
const HOME_R = 900;
/** Seconds each activity lasts. */
export const ACT_S = 24;
export type CampAct = "party" | "brawl" | "chat" | "captives";
const ACTS: CampAct[] = ["party", "brawl", "chat", "captives"];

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
const actRound = (w: World, camp: number) => Math.floor((w.elapsed + camp * 11) / ACT_S);
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** Where the captives' cage stands at a camp (as orcHunt locks a prisoner up). */
export const cageOf = (home: { x: number; y: number }) => ({ x: home.x + 55, y: home.y + 28 });

/** Is this orc at home with nothing better to do (resting after a meal, or the night's party)? */
export function atLeisure(w: World, b: Brute) {
  if (!b.orc || b.hp <= 0 || b.orcRecovering) return false;
  const hunger = b.orcHunger ?? 0.6;
  const night = w.daylight < 0.25;
  return hunger < REST_HUNGER || (night && hunger < NIGHT_HUNGER);
}

/** The orcs at home at camp `camp` right now, by id (who does what comes from this order). */
function campers(w: World, camp: number, home: { x: number; y: number }) {
  return w.rivals.brutes.filter((o) => o.orc && (o.orcCamp ?? 0) === camp && o.hp > 0 && atLeisure(w, o) && dist(o, home) < 260).sort((a, z) => a.id - z.id);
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
  if (!atLeisure(w, b)) {
    b.orcFun = undefined;
    return false;
  }
  const camp = b.orcCamp ?? 0;
  const home = orcCamp(w, camp);
  const d = dist(b, home);
  // (too far off to bother: it carries on with whatever it was doing)
  if (d > HOME_R) {
    b.orcFun = undefined;
    return false;
  }
  if (d > 230) {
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
  if (act === "captives" && !caps.length) act = "party";
  if (act === "brawl" && list.length < 3) act = "chat";
  if (act === "chat" && list.length < 2) act = "party";
  b.targetId = 0;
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
