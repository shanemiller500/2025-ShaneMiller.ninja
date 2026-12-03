/* ------------------------------------------------------------------ */
/*  Orc ANTICS: tap an orc and it gets up to something daft, and every */
/*  orc close by (ANTIC_R) joins in: the more of them, the sillier.     */
/*                                                                     */
/*  With captives at home (the cage at their camp) they're mean:       */
/*   • FALSE HOPE: "oops, the cage is open", backs turned, whistling;  */
/*     the captive legs it... then "GET IT!" and the lot chase it down  */
/*     and carry it back.                                              */
/*   • FIRE ARROWS: the same, but the burnt ones loose flaming arrows  */
/*     into the ground just in front of it until it turns round and     */
/*     runs back into the cage by itself. (The arrows only scare: they  */
/*     land in front, never on it, and set nothing alight.)            */
/*   • PASS THE CAPTIVE: it's tossed from orc to orc like a ball.      */
/*  Out and about they prank the neighbours:                           */
/*   • a YETI: they creep up behind it ("shhh!"), one gives it a hot   */
/*     coal / a tail pull / a face paint, it roars and chases, they    */
/*     scatter, cackling.                                              */
/*   • a LAVA MONSTER: toasting snacks on it (one catches fire), or a  */
/*     snowball down its back (HSSSS!) and run.                        */
/*  And each other, anywhere:                                           */
/*   • DOGPILE: "PILE ON!", a cartoon brawl cloud, all fly out dizzy.  */
/*   • ORC TOWER: they climb on each other's shoulders, wobble, topple. */
/*   • TAG, a CONGA line, a SNEEZE that knocks the lot over, SHOW-OFF  */
/*     (a backflip, onto its head).                                    */
/*  Nobody is ever hurt. Nothing saved. No world dice: what they do    */
/*  comes from a count of taps + the orc's id.                         */
/* ------------------------------------------------------------------ */
import { P } from "./particles";
import { moveBrute, say, setB } from "./rivals";
import { orcCamp } from "./lavaOrcs";
import { cageOf } from "./orcCampLife";
import { setState } from "./dinos";
import type { Brute, Dino } from "./types";
import type { World } from "./world";

/** Orcs this close to the tapped one join in (px). */
export const ANTIC_R = 200;
/** The most that can join one antic. */
const MAX_CAST = 12;
/** How near a Yeti / Lava Monster has to be to get pranked (px). */
const PRANK_R = 700;

export type AnticKind =
  | "falseHope" | "fireArrows" | "passCaptive"
  | "yetiPrank" | "lavaPrank"
  | "dogpile" | "tower" | "tag" | "conga" | "sneeze" | "showoff";

/** What each one's called (for the toast). */
export const ANTIC_TITLE: Record<AnticKind, string> = {
  falseHope: "\"Oops, the cage is open!\" They let a captive think it's escaped... then chase it down",
  fireArrows: "They let a captive run for it, then shoot flaming arrows in front of it until it gives up",
  passCaptive: "Pass the captive! They toss it from orc to orc",
  yetiPrank: "They sneak up on a Yeti to prank it",
  lavaPrank: "They prank a Lava Monster",
  dogpile: "DOGPILE! Everyone jumps on it",
  tower: "An orc tower! Up on each other's shoulders...",
  tag: "A game of tag",
  conga: "A conga line!",
  sneeze: "A sneeze so big it knocks everyone over",
  showoff: "Showing off its muscles (and a backflip)",
};
const DUR: Record<AnticKind, number> = {
  falseHope: 24, fireArrows: 24, passCaptive: 13, yetiPrank: 17, lavaPrank: 15,
  dogpile: 9, tower: 12, tag: 13, conga: 13, sneeze: 7.5, showoff: 7.5,
};

interface Antic {
  kind: AnticKind;
  /** the orc that was tapped */
  lead: number;
  /** everyone in it (by distance from the tapped one: the tapped one first) */
  cast: number[];
  at: number;
  dur: number;
  /** where it's happening */
  x: number;
  y: number;
  /** each one's health at the start: anyone hurt, it's over (they fight) */
  hp: Map<number, number>;
  /** the captive in it, or the Yeti / Lava Monster being pranked */
  cap?: number;
  dino?: number;
  /** which way it goes (from the tap count) */
  variant: number;
  /** the captive's run: where it's heading, whether it's been caught (by whom), back in */
  run?: { x: number; y: number };
  caught?: number;
  back?: boolean;
  /** flaming arrows landed in front of it so far; when the next goes */
  shots: number;
  nextShot: number;
  /** the prank's been done (when) */
  sprung?: number;
  /** lines already said */
  said: Set<string>;
}

interface Arrow { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; land: number }

interface State { list: Antic[]; taps: number; last?: AnticKind; arrows: Arrow[] }
const states = new WeakMap<World, State>();
function stateOf(w: World): State {
  let s = states.get(w);
  if (!s) states.set(w, (s = { list: [], taps: 0, arrows: [] }));
  return s;
}

const G = 420;
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const LAUGHS = ["HAHAHA!", "HAR HAR HAR!", "BWAHAHA!", "Hehehe!", "HAHA! Look at 'im!", "I can't breathe! HAHA!"];
const laugh = (b: Brute, k = 0) => LAUGHS[(b.id + k) % LAUGHS.length];

/** The antic this orc is in (or null). */
const anticOf = (w: World, b: Brute) => states.get(w)?.list.find((a) => a.cast.includes(b.id)) ?? null;
/** Is this orc up to something right now? */
export const inAntic = (w: World, b: Brute) => !!anticOf(w, b);
/** Is this captive being played with (its normal hold at the cage is off)? */
export const captiveInAntic = (w: World, cap: Brute) => !!states.get(w)?.list.some((a) => a.cap === cap.id);
/** The flaming arrows in the air (for the art: drawn like the lava arrows). */
export const prankArrows = (w: World): readonly Arrow[] => states.get(w)?.arrows ?? [];
/** What's going on (for tests + the inspect toast). */
export const antics = (w: World): readonly { kind: AnticKind; cast: readonly number[]; cap?: number; dino?: number }[] => states.get(w)?.list ?? [];

/** Free to join in: alive, not hurt-and-healing, not carrying a captive or a rock, not in another antic. */
function free(w: World, o: Brute) {
  if (!o.orc || o.hp <= 0 || o.orcRecovering || o.orcRock || o.orcCaptor) return false;
  if (w.rivals.brutes.some((p) => p.orcCaptor === o.id && !p.orcPrison)) return false;
  return !anticOf(w, o);
}

/**
 * Tapped an orc: it starts something daft and every orc within ANTIC_R joins in. Returns what they're up to
 * (and how many), or null if it can't (dead, carrying someone off). Tapped again while at it: the same one.
 */
export function orcAntic(w: World, lead: Brute): { kind: AnticKind; title: string; n: number } | null {
  const s = stateOf(w);
  const now = anticOf(w, lead);
  if (now) return { kind: now.kind, title: ANTIC_TITLE[now.kind], n: now.cast.length };
  if (!free(w, lead)) return null;
  const cast = w.rivals.brutes
    .filter((o) => o === lead || (dist(o, lead) <= ANTIC_R && free(w, o)))
    .sort((a, z) => (a === lead ? -1 : z === lead ? 1 : dist(a, lead) - dist(z, lead)))
    .slice(0, MAX_CAST);
  const n = cast.length;
  const camp = lead.orcCamp ?? 0;
  const home = orcCamp(w, camp);
  const cage = cageOf(home);
  // (captives at their own cage, close by, nobody else playing with them)
  const cap = dist(lead, home) < 320
    ? w.rivals.brutes.filter((o) => o.orcPrison && o.orcCaptor && o.hp > 0 && w.rivals.byId(o.orcCaptor)?.orcCamp === camp && dist(o, cage) < 140 && !captiveInAntic(w, o))
      .sort((a, z) => a.id - z.id)[0] ?? null
    : null;
  const near = (sp: string) => w.dinos
    .filter((d) => d.species === sp && d.health > 0 && !d.owner && !d.caged && !d.netted && !d.under && dist(d, lead) < PRANK_R && !s.list.some((a) => a.dino === d.id))
    .sort((a, z) => dist(a, lead) - dist(z, lead))[0] ?? null;
  const yeti = near("yeti");
  const lava = near("lavaFolk");
  // what's on offer here (the mean stuff with the captives + the pranks come up twice as often)
  const opts: AnticKind[] = [];
  if (cap) opts.push("falseHope", "fireArrows", "falseHope", "fireArrows");
  if (cap && n >= 2) opts.push("passCaptive", "passCaptive");
  if (yeti) opts.push("yetiPrank", "yetiPrank");
  if (lava) opts.push("lavaPrank", "lavaPrank");
  opts.push("sneeze", "showoff");
  if (n >= 2) opts.push("dogpile", "tower", "tag", "conga", "dogpile");
  let kind = opts[(s.taps + lead.id) % opts.length];
  if (kind === s.last && opts.some((k) => k !== kind)) kind = opts.find((k, i) => k !== s.last && i >= (s.taps + lead.id) % opts.length) ?? opts.find((k) => k !== s.last)!;
  s.taps++;
  s.last = kind;
  const a: Antic = {
    kind, lead: lead.id, cast: cast.map((o) => o.id), at: w.elapsed, dur: DUR[kind], x: lead.x, y: lead.y,
    hp: new Map(cast.map((o) => [o.id, o.hp])), variant: s.taps, shots: 0, nextShot: 0, said: new Set(),
  };
  if (kind === "falseHope" || kind === "fireArrows" || kind === "passCaptive") {
    a.cap = cap!.id;
    a.x = cage.x;
    a.y = cage.y;
  }
  if (kind === "yetiPrank") a.dino = yeti!.id;
  if (kind === "lavaPrank") a.dino = lava!.id;
  for (const o of cast) {
    o.path = null;
    o.pathKey = 0;
    o.targetId = 0;
  }
  s.list.push(a);
  if (w.inView(lead.x, lead.y, 200)) w.sfx("cheer", lead.x, lead.y, 0.35, 1.5);
  return { kind, title: ANTIC_TITLE[kind], n };
}

/** It's over: everyone back to normal (the captive back in the cage). */
function finish(w: World, a: Antic) {
  const s = stateOf(w);
  s.list = s.list.filter((o) => o !== a);
  for (const id of a.cast) {
    const o = w.rivals.byId(id);
    if (!o) continue;
    o.orcFun = undefined;
    o.z = 0;
    o.think = 0;
    o.path = null;
    o.pathKey = 0;
    if (o.state === "fight" || o.state === "rally") o.state = "idle";
  }
  const cap = a.cap ? w.rivals.byId(a.cap) : null;
  if (cap && cap.orcCaptor) {
    const captor = w.rivals.byId(cap.orcCaptor);
    const cage = cageOf(orcCamp(w, captor?.orcCamp ?? 0));
    cap.x = cage.x;
    cap.y = cage.y;
    cap.z = 0;
    cap.vx = cap.vy = 0;
    cap.state = "idle";
  }
}

const once = (a: Antic, key: string) => (a.said.has(key) ? false : (a.said.add(key), true));
/** Walk it to (x, y) (true = there). */
function go(w: World, b: Brute, x: number, y: number, dt: number, speed = 90) {
  if (Math.hypot(x - b.x, y - b.y) > 8) {
    setB(b, "walk", x, y);
    moveBrute(w, b, dt, speed);
    return false;
  }
  b.vx = b.vy = 0;
  return true;
}
/** Put it there directly (stacked up on someone, flying through the air). */
function place(b: Brute, x: number, y: number, z: number) {
  b.x = x;
  b.y = y;
  b.z = z;
  b.vx = b.vy = 0;
}

/**
 * An orc's step while it's in an antic (from huntOrcStep, ahead of everything else). True = handled. Ends the
 * antic once its time's up, or the moment any of them is hurt (they've a fight on).
 */
export function orcAnticStep(w: World, b: Brute, dt: number): boolean {
  const a = anticOf(w, b);
  if (!a) return false;
  if (!live(w, a)) {
    finish(w, a);
    return false;
  }
  const t = w.elapsed - a.at;
  const k = a.cast.indexOf(b.id);
  const lead = w.rivals.byId(a.lead)!;
  b.targetId = 0;
  switch (a.kind) {
    case "dogpile": return dogpile(w, a, b, k, lead, t, dt);
    case "tower": return tower(w, a, b, k, lead, t, dt);
    case "tag": return tag(w, a, b, k, t, dt);
    case "conga": return conga(w, a, b, k, t, dt);
    case "sneeze": return sneeze(w, a, b, k, lead, t);
    case "showoff": return showoff(w, a, b, k, lead, t, dt);
    case "falseHope":
    case "fireArrows": return captiveRun(w, a, b, k, t, dt);
    case "passCaptive": return passCaptive(w, a, b, k, t, dt);
    case "yetiPrank":
    case "lavaPrank": return prank(w, a, b, k, t, dt);
  }
  return false;
}

/** Still going: in time, the tapped one about, nobody hurt, the captive / prank target still there. */
function live(w: World, a: Antic) {
  if (w.elapsed - a.at > a.dur) return false;
  const lead = w.rivals.byId(a.lead);
  if (!lead || lead.hp <= 0) return false;
  for (const id of a.cast) {
    const o = w.rivals.byId(id);
    if (o && o.hp < (a.hp.get(id) ?? 1) - 0.02) return false;
  }
  if (a.cap) {
    const cap = w.rivals.byId(a.cap);
    if (!cap || !cap.orcCaptor || cap.hp <= 0) return false;
  }
  if (a.dino) {
    const d = w.dinoById(a.dino);
    if (!d || d.health <= 0) return false;
  }
  return true;
}

/* -------------------------------- with each other -------------------------------- */

function dogpile(w: World, a: Antic, b: Brute, k: number, lead: Brute, t: number, dt: number) {
  const end = a.dur - 2.5;
  if (k === 0) {
    b.vx = b.vy = 0;
    b.orcFun = t > 1.2 && t < end ? "tumble" : undefined;
    if (t < 1 && once(a, "who")) say(b, a.cast.length > 1 ? "What? What are you all looking at?" : "...a dogpile of one. Hm.", 1.6);
    if (t > end && once(a, "lead-up")) say(b, "...who STARTED that?!", 2);
    return true;
  }
  if (t < 1.2) {
    if (k === 1 && once(a, "pile")) say(b, "PILE ON!!", 1.4);
    b.orcFun = "cheer";
    go(w, b, lead.x, lead.y, dt, 150);
    return true;
  }
  if (t < end) {
    // in a heap on top of it, all fists and feet, bouncing
    const ang = k * 2.4;
    place(b, lead.x + Math.cos(ang) * 10, lead.y + Math.sin(ang) * 6, 8 + (k % 4) * 9 + Math.abs(Math.sin(w.elapsed * 9 + k)) * 6);
    b.dir = Math.sin(w.elapsed * 5 + k) > 0 ? 1 : -1;
    b.state = "fight";
    b.orcFun = "brawl";
    b.anim += dt * 6;
    if (k === 1 && w.inView(lead.x, lead.y, 120)) {
      if (Math.floor(w.elapsed * 4) !== Math.floor((w.elapsed - dt) * 4)) {
        w.particles.burst(P.Dust, lead.x, lead.y, 6, 70, { z: 18, vz: 30, size: 9, max: 0.9, color: "rgba(190,170,140,0.75)" });
        w.particles.burst(P.Star, lead.x, lead.y, 1, 60, { z: 40, vz: 50, g: 80, size: 4, max: 0.8, color: "#ffe066" });
        w.sfx(Math.floor(w.elapsed * 4) % 2 ? "thunk" : "bonk", lead.x, lead.y, 0.35, 1.2 + (k % 3) * 0.1);
      }
    }
    if (!b.bubble && (Math.floor(w.elapsed * 1.5) + k) % 5 === 0) say(b, ["OOF!", "Get off my TUSK!", "Who bit me?!", "My EAR!", "BONK!"][(k + Math.floor(w.elapsed)) % 5], 0.9);
    return true;
  }
  // flung out every which way, flat on their backs, dizzy
  const ang = k * 2.4;
  const f = Math.min(1, (t - end) * 3);
  place(b, lead.x + Math.cos(ang) * (10 + f * 55), lead.y + Math.sin(ang) * (6 + f * 30), Math.max(0, Math.sin(f * Math.PI) * 30));
  b.orcFun = "tumble";
  if (once(a, `out${k}`)) say(b, laugh(b), 1.8);
  return true;
}

function tower(w: World, a: Antic, b: Brute, k: number, lead: Brute, t: number, dt: number) {
  const top = a.cast.length - 1;
  const fall = a.dur - 3.2;
  const climb = 1.2 + k * 1.1;
  const wob = Math.sin(w.elapsed * 3) * Math.min(1, t / (fall + 0.01)) * 2.2;
  if (k === 0) {
    b.vx = b.vy = 0;
    b.dir = 1;
    if (once(a, "base")) say(b, a.cast.length > 1 ? "Orc tower! Climb up!" : "Orc tower! ...anybody?", 1.8);
    if (t > fall) {
      b.orcFun = "tumble";
      if (once(a, "base-down")) say(b, "MY BACK!", 1.6);
    } else b.orcFun = "ride";
    return true;
  }
  if (t < climb) {
    // over to the bottom of it, and wait a turn
    b.orcFun = "cheer";
    go(w, b, lead.x + 16 + k * 4, lead.y + 4, dt, 120);
    return true;
  }
  if (t < fall) {
    // up on the one below's shoulders, the whole tower swaying more the higher it goes
    place(b, lead.x + wob * k * 3, lead.y + 0.1 * k, k * 34);
    b.dir = 1;
    b.orcFun = "ride";
    if (k === top && t > climb + 0.5 && once(a, "top")) say(b, ["I can see my HOUSE from here!", "I'm the KING of the orcs!", "Hello, birds!"][a.variant % 3], 2.2);
    if (k === top && t > fall - 1.5 && once(a, "uhoh")) say(b, "Uh oh...", 1.4);
    return true;
  }
  // timber! they come down in a line, each landing further out
  const f = Math.min(1, (t - fall) * 2.2);
  const dir = a.variant % 2 ? 1 : -1;
  place(b, lead.x + dir * k * 32 * f, lead.y + k * 3, Math.max(0, k * 34 * (1 - f)));
  b.dir = dir as 1 | -1;
  b.orcFun = f < 1 ? "ride" : "tumble";
  if (f >= 1 && once(a, `thud${k}`)) {
    if (w.inView(b.x, b.y, 80)) w.particles.burst(P.Dust, b.x, b.y, 5, 50, { size: 7, max: 0.7, color: "rgba(190,170,140,0.7)" });
    if (k === top) w.sfx("thud", b.x, b.y, 0.6, 0.8);
  }
  if (t > fall + 1.4 && once(a, `l${k}`)) say(b, k === top ? "AGAIN! AGAIN!" : laugh(b), 1.6);
  return true;
}

function tag(w: World, a: Antic, b: Brute, k: number, t: number, dt: number) {
  const n = a.cast.length;
  const it = Math.floor(t / 3) % n;
  const before = Math.floor(Math.max(0, t - dt) / 3) % n;
  // round and round in a ring, whoever's "it" right on the tail of the one in front
  const ang = t * 1.5 + (k / n) * Math.PI * 2 - (k === it ? 0.35 : 0);
  b.orcFun = k === it ? undefined : "cheer";
  go(w, b, a.x + Math.cos(ang) * 75, a.y + Math.sin(ang) * 42, dt, k === it ? 165 : 140);
  if (k === before && it !== before && once(a, `tag${Math.floor(t / 3)}`)) say(b, "TAG! You're IT!", 1.4);
  if (k === it && it !== before && once(a, `it${Math.floor(t / 3)}`)) say(b, "NOOOO! Come back here!", 1.6);
  if (k !== it && !b.bubble && (Math.floor(w.elapsed) + k) % 6 === 0 && w.elapsed % 1 < dt) say(b, ["Can't catch ME!", "Nyah nyah!", laugh(b)][k % 3], 1.2);
  return true;
}

function conga(w: World, a: Antic, b: Brute, k: number, t: number, dt: number) {
  // the front one leads a figure of eight; everyone else is on the one in front's hips, a beat behind
  const lag = t - k * 0.55;
  const px = a.x + Math.sin(lag * 0.7) * 95;
  const py = a.y + Math.sin(lag * 1.4) * 38;
  b.orcFun = "dance";
  if (lag < 0) go(w, b, a.x - k * 16, a.y, dt, 100);
  else {
    const q = { x: b.x, y: b.y };
    place(b, b.x + (px - b.x) * Math.min(1, dt * 6), b.y + (py - b.y) * Math.min(1, dt * 6), Math.floor(w.elapsed * 2.5) % 4 === 3 ? 7 : 0);
    if (Math.abs(b.x - q.x) > 0.2) b.dir = b.x > q.x ? 1 : -1;
    b.anim += dt * 4;
  }
  const beat = Math.floor(w.elapsed * 2.5);
  if (k === 0 && beat % 4 === 3 && once(a, `hey${beat}`)) say(b, "...HEY!", 0.6);
  if (k === 0 && beat % 4 === 0 && once(a, `da${beat}`)) say(b, "Da-da-da-da-da", 0.9);
  if (k === a.cast.length - 1 && k > 0 && t > 6 && once(a, "last")) say(b, "Wait for meee!", 1.4);
  return true;
}

function sneeze(w: World, a: Antic, b: Brute, k: number, lead: Brute, t: number) {
  b.vx = b.vy = 0;
  const blow = 1.8;
  if (k === 0) {
    if (t < blow) {
      b.dir = 1;
      b.z = 0;
      if (once(a, "ah")) say(b, "Ah... ahh... AHHH...", 1.8);
    } else {
      if (once(a, "choo")) {
        say(b, "AAH-CHOOOOOO!!", 1.6);
        w.sfx("boom", b.x, b.y, 0.4, 1.8);
        if (w.inView(b.x, b.y, 200)) w.particles.burst(P.Dust, b.x + 20, b.y, 22, 150, { z: 30, vz: 20, size: 10, max: 1.1, color: "rgba(210,205,190,0.7)" });
      }
      b.orcFun = t < blow + 2.5 ? "tumble" : undefined;
      if (t > a.dur - 1.6 && once(a, "sorry")) say(b, "...'scuse me.", 1.6);
    }
    return true;
  }
  // knocked flat one after the other, the closest first
  const hit = blow + dist(b, lead) / 260;
  if (t < hit) {
    b.dir = lead.x > b.x ? 1 : -1;
    if (k === 1 && t > 0.6 && once(a, "uhoh")) say(b, "Oh no. Take cover!", 1.2);
    return true;
  }
  if (once(a, `fly${k}`)) {
    const ux = (b.x - lead.x) / (dist(b, lead) || 1);
    b.x += ux * 26;
  }
  b.orcFun = t < hit + 3 ? "tumble" : undefined;
  if (t > hit + 3 && once(a, `bless${k}`)) say(b, ["Bless you!", "EWWW!", "Gross! HAHA!", "My HAIR!"][(k + a.variant) % 4], 1.8);
  return true;
}

function showoff(w: World, a: Antic, b: Brute, k: number, lead: Brute, t: number, dt: number) {
  if (k === 0) {
    b.vx = b.vy = 0;
    if (t < 2.6) {
      b.orcFun = "cheer";
      if (once(a, "flex")) say(b, ["Look at THESE muscles!", "Strongest orc in the land, me!", "Watch THIS!"][a.variant % 3], 2.2);
    } else if (t < 3.4) {
      // the backflip... most of one
      const f = (t - 2.6) / 0.8;
      b.z = Math.sin(f * Math.PI) * 40;
      b.orcFun = f > 0.5 ? "tumble" : "ride";
    } else {
      b.z = 0;
      b.orcFun = t < 6 ? "tumble" : undefined;
      if (once(a, "land")) {
        say(b, "OW. My HEAD.", 1.6);
        w.sfx("bonk", b.x, b.y, 0.6, 0.9);
        if (w.inView(b.x, b.y, 80)) w.particles.burst(P.Star, b.x, b.y - 10, 4, 40, { z: 30, vz: 30, g: 40, size: 4, max: 1.2, color: "#ffe066" });
      }
      if (t > 6.2 && once(a, "meant")) say(b, "...I meant to do that.", 1.8);
    }
    return true;
  }
  // a ring round it to watch
  const ang = (k / Math.max(1, a.cast.length - 1)) * Math.PI * 2;
  if (go(w, b, lead.x + Math.cos(ang) * 60, lead.y + Math.sin(ang) * 32, dt, 110)) b.dir = lead.x > b.x ? 1 : -1;
  b.orcFun = t < 3.4 ? "cheer" : undefined;
  if (t > 3.6 && once(a, `ha${k}`)) say(b, laugh(b), 1.8);
  return true;
}

/* -------------------------------- the captives -------------------------------- */

/** The captive's way out: back toward the snow (west, off the burnt lands), a good run from the cage. */
function runTo(w: World, cap: Brute, from: { x: number; y: number }) {
  const home = cap.snow != null ? w.snowFolk.tribe(cap.snow) : null;
  const dx = (home?.x ?? from.x - 1000) - from.x;
  const dy = (home?.y ?? from.y) - from.y;
  const d = Math.hypot(dx, dy) || 1;
  return { x: from.x + (dx / d) * 220, y: from.y + (dy / d) * 220 };
}

function captiveRun(w: World, a: Antic, b: Brute, k: number, t: number, dt: number) {
  const cap = w.rivals.byId(a.cap!)!;
  const cage = { x: a.x, y: a.y };
  const loose = 2.5;
  const chase = 6;
  if (a.back) {
    // back in: they all crowd round the cage and crow
    const ang = (k / a.cast.length) * Math.PI * 2;
    if (go(w, b, cage.x + Math.cos(ang) * 55, cage.y + Math.sin(ang) * 30, dt, 100)) b.dir = cage.x > b.x ? 1 : -1;
    b.orcFun = "cheer";
    if (once(a, `crow${k}`)) say(b, k === 0 ? (a.kind === "fireArrows" ? "BULLSEYE! Every time! HAR!" : "Back you go, little snowball!") : laugh(b, 3), 2);
    return true;
  }
  if (t < chase) {
    // "oops, the door's open": then backs turned, whistling, pretending not to see
    b.orcFun = undefined;
    if (k === 0 && t < loose) {
      go(w, b, cage.x + 18, cage.y + 10, dt, 100);
      if (once(a, "oops")) say(b, ["Oh NO, I left the cage OPEN. Silly me...", "Nobody's watching! Nobody AT ALL...", "Off you go then, we won't look!"][a.variant % 3], 2.4);
      return true;
    }
    b.vx = b.vy = 0;
    b.state = "idle";
    b.dir = (cap.x > b.x ? -1 : 1) as 1 | -1;
    if (t > loose + 0.6 && once(a, `whistle${k}`) && k % 2 === 0) say(b, ["La la la, not looking...", "♪ Whistle whistle ♪", "Lovely weather!", "Hmm hmm hmm..."][(k / 2 + a.variant) % 4], 2.2);
    return true;
  }
  // after it!
  if (a.kind === "fireArrows" && a.caught === undefined) {
    // the burnt ones (any, if there are none) stop and shoot; the rest make a wall back to the cage
    const archers = a.cast.filter((id) => w.rivals.byId(id)?.orc === "burnt");
    const shooting = archers.length ? archers.includes(b.id) : k % 2 === 0;
    if (shooting) {
      b.vx = b.vy = 0;
      b.dir = cap.x > b.x ? 1 : -1;
      b.state = "fight";
      b.orcFun = undefined;
      if (once(a, `ready${k}`)) say(b, ["Ready... AIM...", "Fire arrows! Hehehe!", "Watch its little feet go!"][k % 3], 1.6);
      return true;
    }
    b.orcFun = "cheer";
    go(w, b, (cage.x + cap.x) / 2 + (k % 3) * 20, (cage.y + cap.y) / 2 + (k % 2 ? 18 : -18), dt, 110);
    if (once(a, `go${k}`)) say(b, "Run, run! HAHA!", 1.4);
    return true;
  }
  if (a.caught === undefined) {
    if (once(a, "get")) say(w.rivals.byId(a.cast[0])!, "Wait... where'd it GO? ...GET IT!!", 1.8);
    b.orcFun = undefined;
    go(w, b, cap.x + (k % 3 - 1) * 14, cap.y + (k % 2 ? 10 : -10), dt, 150);
    if (k > 0 && once(a, `yell${k}`)) say(b, ["Get it! GET IT!", "Here, snowy snowy!", "WHEEE, a chase!"][k % 3], 1.4);
    if (dist(b, cap) < 26) {
      a.caught = b.id;
      say(b, "GOTCHA!", 1.4);
      say(cap, "Aww, NO! So close!", 2);
      w.sfx("yelp", cap.x, cap.y, 0.5, 1.4);
    }
    return true;
  }
  if (a.caught === b.id) {
    // carried home over its shoulder
    b.orcFun = undefined;
    setB(b, "carry", cage.x, cage.y);
    if (dist(b, cage) > 20) moveBrute(w, b, dt, 80);
    else {
      a.back = true;
      a.dur = Math.min(a.dur, w.elapsed - a.at + 3.2);
      say(cap, ["...that was MEAN.", "I KNEW it was a trick.", "Next time. NEXT time."][a.variant % 3], 2.6);
    }
    return true;
  }
  // the rest skip along behind, laughing
  b.orcFun = "cheer";
  const c = w.rivals.byId(a.caught);
  if (c) go(w, b, c.x - (k % 3) * 18 - 10, c.y + (k % 2 ? 16 : -16), dt, 90);
  if (once(a, `hah${k}`)) say(b, laugh(b, 1), 1.6);
  return true;
}

function passCaptive(w: World, a: Antic, b: Brute, k: number, t: number, dt: number) {
  // the throwers stand in a ring round the cage (as many as there are, up to five); the rest cheer from outside it
  const throwers = Math.min(5, a.cast.length);
  const ring = k < throwers;
  const ang = ((ring ? k : k - throwers) / (ring ? throwers : Math.max(1, a.cast.length - throwers))) * Math.PI * 2;
  const r = ring ? 62 : 110;
  if (go(w, b, a.x + Math.cos(ang) * r, a.y + Math.sin(ang) * r * 0.55, dt, 110)) b.dir = a.x > b.x ? 1 : -1;
  b.orcFun = ring ? "cheer" : "dance";
  if (k === 0 && once(a, "catch")) say(b, "Catch!", 1.2);
  if (!ring && once(a, `c${k}`)) say(b, "Over here! Over HERE!", 1.6);
  return true;
}

/* -------------------------------- the pranks -------------------------------- */

function prank(w: World, a: Antic, b: Brute, k: number, t: number, dt: number) {
  const d = w.dinoById(a.dino!)!;
  const yeti = a.kind === "yetiPrank";
  if (a.sprung === undefined) {
    // creep up behind it on tiptoe
    const behind = -(d.dir || 1);
    const sx = d.x + behind * (40 + (k % 3) * 22) + (k % 2 ? 0 : behind * 8);
    const sy = d.y + ((k % 3) - 1) * 20;
    go(w, b, sx, sy, dt, 55);
    b.orcFun = undefined;
    if (once(a, `shh${k}`) && k < 3) say(b, ["Shhhh!", "Tee hee hee...", "Quiet! QUIET!"][k], 1.6);
    if (k === 0 && (dist(b, d) < 70 || w.elapsed - a.at > 9)) {
      a.sprung = w.elapsed;
      spring(w, a, b, d);
    }
    return true;
  }
  const since = w.elapsed - a.sprung;
  if (!yeti && a.variant % 2 === 0) {
    // toasting snacks on it: a ring round it, sticks out... and one goes up in flames
    const ang = (k / a.cast.length) * Math.PI * 2;
    if (go(w, b, d.x + Math.cos(ang) * 46, d.y + Math.sin(ang) * 26, dt, 80)) b.dir = d.x > b.x ? 1 : -1;
    b.orcFun = undefined;
    if (k === 0 && since > 4 && since < 7) {
      // its snack on fire: running round in circles blowing on it
      const r = since * 5;
      place(b, d.x + Math.cos(r) * 60, d.y + Math.sin(r) * 34, 0);
      b.dir = Math.sin(r) > 0 ? -1 : 1;
      if (once(a, "onfire")) say(b, "AAAH! It's on FIRE! BLOW ON IT!", 1.8);
      if (w.inView(b.x, b.y, 60)) w.particles.spawn(P.Ember, b.x + b.dir * 16, b.y, { z: 44, vz: 30, size: 3, max: 0.5, color: "#ffb03a" });
    }
    if (since > 7.5 && once(a, `yum${k}`)) say(b, k === 0 ? "...crunchy. I like it crunchy." : laugh(b, 2), 1.8);
    if (k === 1 && since > 1 && once(a, "toasty")) say(b, "Mmm, toasty!", 1.4);
    return true;
  }
  // run for it! scattering, cackling, the beast after them
  const ux = (b.x - d.x) / (dist(b, d) || 1);
  const uy = (b.y - d.y) / (dist(b, d) || 1);
  b.orcFun = undefined;
  go(w, b, b.x + ux * 90 + (k % 2 ? 20 : -20), b.y + uy * 60, dt, 155);
  if (once(a, `run${k}`)) say(b, ["RUN! HAHAHA!", "Worth it!", "Every orc for himself!", laugh(b)][k % 4], 1.6);
  return true;
}

const YETI_PRANKS = [
  { orc: "Hot coal for your toes!", yeti: "YOWCH! HOT HOT HOT!" },
  { orc: "*yank* Nice tail!", yeti: "RRRAAAWR?!" },
  { orc: "*scribble* ...now you've got a moustache!", yeti: "...WHAT did you DO?!" },
  { orc: "BOO!", yeti: "EEEK!... I mean... ROAR!" },
];
const LAVA_PRANKS = [
  { orc: "Toasting time! Sticks out, lads!", lava: "...am I a CAMPFIRE to you?" },
  { orc: "SNOWBALL down your back!", lava: "HSSSSSS! COLD! COLD!" },
];

/** The prank itself: the tapped one does it, the beast jumps out of its skin. */
function spring(w: World, a: Antic, b: Brute, d: Dino) {
  if (a.kind === "yetiPrank") {
    const p = YETI_PRANKS[a.variant % YETI_PRANKS.length];
    say(b, p.orc, 1.8);
    d.speech = { text: p.yeti, t: 2.4 };
    w.sfx("roar", d.x, d.y, 0.6, 1.3);
    if (w.inView(d.x, d.y, 150)) {
      if (a.variant % 4 === 0) w.particles.burst(P.Ember, d.x, d.y, 10, 60, { z: 4, vz: 60, g: 200, size: 3, max: 0.7, color: "#ffb03a" });
      w.particles.burst(P.Star, d.x, d.y, 5, 50, { z: 60, vz: 40, g: 60, size: 4, max: 1, color: "#ffffff" });
    }
    // it spins round and comes after them (only a few strides: it's more cross than anything)
    d.dir = b.x > d.x ? 1 : -1;
    setState(d, "wander", d.x + (b.x - d.x) * 2, d.y + (b.y - d.y) * 2);
    return;
  }
  const p = LAVA_PRANKS[a.variant % 2 === 0 ? 0 : 1];
  say(b, p.orc, 1.8);
  d.speech = { text: p.lava, t: 2.4 };
  if (a.variant % 2) {
    w.sfx("hiss", d.x, d.y, 0.7, 1.1);
    if (w.inView(d.x, d.y, 150)) w.particles.burst(P.Steam, d.x, d.y, 16, 60, { z: 30, vz: 50, size: 12, max: 1.3, color: "rgba(240,240,245,0.8)" });
    d.dir = b.x > d.x ? 1 : -1;
    setState(d, "wander", d.x + (b.x - d.x) * 2, d.y + (b.y - d.y) * 2);
  }
}

/* -------------------------------- world-wide, every frame -------------------------------- */

/**
 * Every frame (from orcHostageTick): the captives being played with (they're held still at the cage otherwise),
 * and the flaming arrows in the air.
 */
export function orcAnticsTick(w: World, dt: number) {
  const s = states.get(w);
  if (!s) return;
  for (const a of s.list.slice()) {
    if (!live(w, a)) {
      finish(w, a);
      continue;
    }
    if (a.cap) captiveTick(w, a, dt);
  }
  arrowsTick(w, s, dt);
}

function captiveTick(w: World, a: Antic, dt: number) {
  const cap = w.rivals.byId(a.cap!)!;
  const t = w.elapsed - a.at;
  if (a.kind === "passCaptive") {
    // thrown from one to the next round the ring, high in the air
    const ring = a.cast.slice(0, Math.min(5, a.cast.length)).map((id) => w.rivals.byId(id)).filter((o): o is Brute => !!o);
    if (t < 1.5 || ring.length < 2) return hold(cap);
    const hop = 1.15;
    const j = Math.floor((t - 1.5) / hop);
    const f = ((t - 1.5) % hop) / hop;
    const from = ring[j % ring.length];
    const to = ring[(j + 1) % ring.length];
    place(cap, from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f, 22 + Math.sin(f * Math.PI) * 55);
    cap.state = "idle";
    if (once(a, `w${j}`)) {
      if (j % 3 === 0) say(cap, ["WHEEEE- I mean, HELP!", "PUT ME DOWN!", "I'm gonna be SICK!", "...this is actually quite fun."][(j / 3 + a.variant) % 4], 1.6);
      if (j % 2 === 1) say(from, ["Catch!", "Yours!", "Butterfingers!"][j % 3], 1);
      w.sfx("whoosh", cap.x, cap.y, 0.3, 1.5);
    }
    return;
  }
  // its run for "freedom"
  const loose = 2.5;
  if (a.back) return hold(cap);
  if (a.caught !== undefined) {
    const c = w.rivals.byId(a.caught);
    if (c) place(cap, c.x - c.dir * 10, c.y + 4, 15);
    cap.state = "idle";
    return;
  }
  if (t < loose) return hold(cap);
  if (!a.run) {
    a.run = runTo(w, cap, { x: a.x, y: a.y });
    say(cap, ["...? ...FREEDOM!!", "The door's OPEN! Bye, losers!", "I'm OUTTA here!"][a.variant % 3], 2);
  }
  // fire arrows: every so often one lands smack in front of it, it skids, yelps and turns; three, and it gives up
  if (a.kind === "fireArrows" && t > 6 && w.elapsed >= a.nextShot && a.shots < 4) {
    const archers = a.cast.map((id) => w.rivals.byId(id)).filter((o): o is Brute => !!o && (o.orc === "burnt" || !a.cast.some((q) => w.rivals.byId(q)?.orc === "burnt")));
    const by = archers[a.shots % Math.max(1, archers.length)];
    if (by) {
      const vx = cap.vx || (a.run.x - cap.x);
      const vy = cap.vy || (a.run.y - cap.y);
      const v = Math.hypot(vx, vy) || 1;
      loose3(w, by, cap.x + (vx / v) * 42, cap.y + (vy / v) * 26);
    }
    a.nextShot = w.elapsed + 1.3;
  }
  const speed = a.kind === "fireArrows" ? 105 : t < 6 ? 95 : 70;
  setB(cap, "walk", a.run.x, a.run.y);
  if (dist(cap, a.run) > 10) moveBrute(w, cap, dt, speed);
  else {
    cap.vx = cap.vy = 0;
    if (a.kind === "fireArrows" && a.shots >= 3) {
      // gave up and ran itself back into the cage
      a.back = true;
      a.dur = Math.min(a.dur, t + 3.2);
      place(cap, a.x, a.y, 0);
      say(cap, "OK! OK! I'm IN! Happy now?!", 2.4);
    }
  }
}

/** Held still where it is, at the cage. */
function hold(cap: Brute) {
  cap.vx = cap.vy = 0;
  cap.state = "idle";
  if (cap.z > 0) cap.z = Math.max(0, cap.z - 4);
}

/** A flaming arrow loosed at the ground at (x, y) (in front of the runaway, never at it). */
function loose3(w: World, by: Brute, x: number, y: number) {
  const s = stateOf(w);
  const flight = Math.max(0.45, Math.hypot(x - by.x, y - by.y) / 380);
  const z0 = 34;
  s.arrows.push({ x: by.x, y: by.y, z: z0, vx: (x - by.x) / flight, vy: (y - by.y) / flight, vz: (-z0 + 0.5 * G * flight * flight) / flight, t: 0, land: flight });
  by.anim += 1;
  by.cd = 0.4;
  w.sfx("twang", by.x, by.y, 0.5, 1.2);
}

function arrowsTick(w: World, s: State, dt: number) {
  if (!s.arrows.length) return;
  const keep: Arrow[] = [];
  for (const r of s.arrows) {
    r.t += dt;
    r.vz -= G * dt;
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    r.z += r.vz * dt;
    if (w.inView(r.x, r.y, 60) && Math.floor(r.t * 30) % 2 === 0) w.particles.spawn(P.Ember, r.x, r.y, { z: Math.max(0, r.z), vz: 6, size: 2, max: 0.35, color: "#ffb03a" });
    if (r.z > 0 && r.t < r.land + 0.5) {
      keep.push(r);
      continue;
    }
    // thunk, into the ground in a little burst of flame (and nothing caught alight): the runaway skids + turns
    if (w.inView(r.x, r.y, 100)) {
      w.particles.burst(P.Ember, r.x, r.y, 12, 60, { z: 4, vz: 70, g: 220, size: 3, max: 0.8, color: "#ffb03a" });
      w.particles.burst(P.Smoke, r.x, r.y, 3, 20, { z: 10, vz: 20, size: 8, max: 1, color: "rgba(80,70,65,0.5)" });
    }
    w.sfx("thunk", r.x, r.y, 0.45, 1.3);
    const a = s.list.find((o) => o.kind === "fireArrows" && o.cap && o.run);
    const cap = a ? w.rivals.byId(a.cap!) : null;
    if (a && cap && dist(cap, r) < 90) {
      a.shots++;
      say(cap, a.shots >= 3 ? "ENOUGH! I GIVE UP!" : ["EEK! HOT HOT HOT!", "YIKES!", "AAH! My TOES!"][a.shots % 3], 1.5);
      cap.x -= (r.x - cap.x) * 0.3;
      cap.y -= (r.y - cap.y) * 0.3;
      // it turns: off at an angle, or (third time) straight back to the cage
      if (a.shots >= 3) a.run = { x: a.x, y: a.y };
      else {
        const dx = a.run!.x - cap.x;
        const dy = a.run!.y - cap.y;
        const side = a.shots % 2 ? 1 : -1;
        a.run = { x: cap.x - dy * 0.7 * side - dx * 0.2, y: cap.y + dx * 0.7 * side - dy * 0.2 };
      }
    }
  }
  s.arrows = keep;
}
