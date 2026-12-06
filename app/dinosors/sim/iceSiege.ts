/* ------------------------------------------------------------------ */
/*  The Ice Siege: the Yetis up their game against the Lava Kingdom.  */
/*                                                                     */
/*  Every few minutes, while there's a Yeti clan and a Lava Kingdom,   */
/*  the clan sends a SIEGE TRAIN: crews of two Yetis haul ICICLE       */
/*  LANCES (giant crossbows of timber and blue ice on sleds) out to a  */
/*  camp well back from the volcano, set them up, and open fire.       */
/*   • An icicle lance shoots a GIANT ICICLE a very long way. It       */
/*     spears straight through a Lava Monster and on through anything  */
/*     behind it: one hit cools most of them solid on the spot.         */
/*   • Out of Lava Monsters in reach, it shoots the Lava Castle: an     */
/*     icicle smashes towers + walls and freezes the lava throwers.     */
/*     And it cracks the Eye's tower (enough of it, the Eye is shut).   */
/*   • The Lava Monsters fight back: the Eye sees the camp, they come   */
/*     charging out, and anything they reach (a lance included) burns;  */
/*     the castle's throwers lob lava at the crews.                     */
/*   • A siege ends when its time's up, every lance is burnt, or the    */
/*     Lava Kingdom falls; then they haul the lances home.             */
/*   • Every siege is a BATTLE with a winner (armsRace.battleWon):      */
/*     the Yetis win if the kingdom falls, or if they did real damage  */
/*     and held the field; the Lava Monsters win if every lance is     */
/*     burnt or left without a crew, and then they BURN every lance    */
/*     left on the field. No damage either way: a draw.                */
/*   • The lances come out of the clan's armoury (yetiArmoury.ts) and  */
/*     the ones hauled home go back in.                                */
/*   • The Yetis' ice lore (armsRace.ts) gives them more lances, more   */
/*     often, further and harder; the Lava Monsters' fire-hardening      */
/*     takes some of the sting out.                                     */
/*  Nothing here is saved (a siege in progress just ends with a        */
/*  reload). No dice.                                                  */
/* ------------------------------------------------------------------ */
import { setState, emote, sizeOf } from "./dinos";
import { coolLava, isLavaFolk, onCone } from "./lavaFolk";
import { shieldBlock } from "./lavaShield";
import { frostCastle, kingdomAt, lavaCastles, pieceBuilt } from "./lavaKingdom";
import { lavaEyes, strikeEye } from "./lavaEye";
import { icicleSmash, workTarget } from "./lavaRoads";
import { battleWon, iceVsLava, lavaIced, LESSON, lesson, level, losingStreak, might } from "./armsRace";
import { armouryTick, lancesReady, returnLances, takeLances } from "./yetiArmoury";
import { P } from "./particles";
import { isWaterTile } from "./terrain";
import { MAP_H, MAP_W, TILE, type Dino, type T } from "./types";
import type { World } from "./world";
import { castleSite as yetiCastleSite, clanYetis } from "./yetiClan";
import { SHOOT_R } from "./ranges";

/** How long between sieges (s, shorter with ice lore), and how long one lasts once the lances are up. */
export const SIEGE_GAP = 600;
/** A siege never takes every Yeti: this many stay home at the castle. */
const SIEGE_HOME = 3;
export const SIEGE_LEN = 120;
/** How long they'll spend hauling the lances out before they set up wherever they've got to. */
const MARCH_MAX = 180;
/** How far back from the volcano they set up camp (px): just outside the castle's ring of towers, in reach of its throwers. */
export const STANDOFF = 720;
/**
 * An icicle lance: reach + the closest it can shoot (px), reload (s), speed (px/s). It's SHORT range: a giant
 * icicle can't be tossed from far off, so the Yetis have to drag their lances right up to the castle (ice lore
 * makes them reload faster, never shoot further).
 */
export const LANCE = { r: SHOOT_R, min: 120, cd: 5, speed: 700 };
/** Nothing in reach: the crew push the lance this much closer a second (px), but no nearer the volcano than ADVANCE_MIN. */
const ADVANCE = 30;
const ADVANCE_MIN = 260;
/** An icicle: how much it cools each Lava Monster it spears (before lore: most die of one), how much castle it breaks, how much Eye it cracks. */
export const ICICLE = { cool: 1, pierce: 160, width: 30, castle: 0.5, eye: 0.04 };
/** A lance burns this much a second for each Lava Monster up against it (1 = gone). */
const BURN = 0.12;
const CREW = 2;

type Phase = "march" | "bombard" | "home";
export interface Lance {
  id: number;
  x: number;
  y: number;
  hp: number;
  dir: 1 | -1;
  cd: number;
  /** when it last fired (for the art's recoil) */
  shot: number;
  crew: number[];
  /** where it sets up */
  sx: number;
  sy: number;
}
export interface Icicle {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  t: number;
  dur: number;
  arc: number;
  /** what it was shot at */
  kind: "lava" | "castle" | "eye" | "works";
  vi: number;
}
export interface Stuck {
  x: number;
  y: number;
  ang: number;
  t: number;
  life: number;
}
interface Siege {
  phase: Phase;
  vi: number;
  since: number;
  lances: Lance[];
  /** the damage the Yetis have done (Lava Monsters frozen solid, castle smashed): 1 or more and they win at time-up */
  score: number;
}
interface State {
  next: number;
  siege: Siege | null;
  flights: Icicle[];
  stuck: Stuck[];
  acc: number;
}
const states = new WeakMap<World, State>();
function stateOf(w: World): State {
  let s = states.get(w);
  if (!s) states.set(w, (s = { next: w.elapsed + 60, siege: null, flights: [], stuck: [], acc: 0 }));
  return s;
}

/** For the art + tests. */
export const iceSiege = (w: World) => states.get(w)?.siege ?? null;
export const icicles = (w: World): readonly Icicle[] => states.get(w)?.flights ?? [];
export const stuckIcicles = (w: World): readonly Stuck[] => states.get(w)?.stuck ?? [];
/** Tests: start the next siege now. */
export function siegeNow(w: World) {
  stateOf(w).next = w.elapsed;
}

/** Where an icicle is now, and its heading on screen (for the art). */
export function icicleAt(f: Icicle) {
  const k = Math.min(1, f.t / f.dur);
  const pos = (q: number) => ({
    x: f.x0 + (f.x1 - f.x0) * q,
    y: f.y0 + (f.y1 - f.y0) * q,
    z: f.z0 + (f.z1 - f.z0) * q + Math.sin(q * Math.PI) * f.arc,
  });
  const a = pos(k);
  const b = pos(Math.min(1, k + 0.02));
  return { ...a, ang: Math.atan2(b.y - b.z - (a.y - a.z), b.x - a.x) };
}

/** The most lances one siege can coordinate (the armoury has to have them too: yetiArmoury.ts). */
const lanceCount = (w: World) => Math.min(6, 1 + Math.floor(level(w, "yeti") / 2));
/** How fast a lance burns: the Lava Monsters' fire lore against the Yetis' frost-hardened timber (ice lore). */
const burnRate = (w: World) => (BURN * Math.sqrt(might(w, "lava"))) / (1 + level(w, "yeti") * 0.2);
/** (fixed: lore never stretches it) */
const reach = (_w: World) => LANCE.r;

/** Dry, open ground for the camp (no water, not up on a cone). */
function campOk(w: World, x: number, y: number) {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  if (tx < 2 || ty < 2 || tx >= MAP_W - 2 || ty >= MAP_H - 2) return false;
  return !isWaterTile(w.terrain.tiles[ty * MAP_W + tx] as T) && !onCone(w, x, y) && w.nav.passable("dino", x, y);
}

/** Where they set up: STANDOFF back from the volcano, on the side they come from (turning round till it's dry ground). */
function campFor(w: World, v: { x: number; y: number }, from: { x: number; y: number }) {
  const a0 = Math.atan2(from.y - v.y, from.x - v.x);
  for (let k = 0; k < 24; k++) {
    const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.13;
    for (const r of [STANDOFF, STANDOFF * 0.9, STANDOFF * 1.1]) {
      const x = v.x + Math.cos(a) * r;
      const y = v.y + 120 + Math.sin(a) * r * 0.75;
      if (campOk(w, x, y)) return { x, y, a };
    }
  }
  return null;
}

/** Per frame (from lavaBallsTick): the siege's lances + icicles; once a second, the siege itself. */
export function iceSiegeTick(w: World, dt: number) {
  const s = stateOf(w);
  if (s.flights.length) flyTick(w, s, dt);
  if (s.stuck.length) {
    for (const st of s.stuck) st.t += dt;
    s.stuck = s.stuck.filter((st) => st.t < st.life);
  }
  if (s.siege) haulTick(w, s.siege, dt);
  s.acc += dt;
  if (s.acc < 1) return;
  s.acc = 0;
  armouryTick(w);
  if (!s.siege) {
    if (w.elapsed >= s.next) start(w, s);
    return;
  }
  siegeTick(w, s, s.siege);
}

/** Send a siege train, if there's a clan to send it and a Lava Kingdom to send it at. */
function start(w: World, s: State) {
  // (on a losing streak they're back sooner: they want revenge)
  s.next = w.elapsed + SIEGE_GAP / might(w, "yeti") / (1 + Math.min(3, losingStreak(w, "yeti")) * 0.2);
  const vi = w.volcanoes.findIndex((_, i) => kingdomAt(w, i));
  if (vi < 0) return;
  const free = clanYetis(w).filter((d) => d.health > 0.5 && !d.holding && d.state !== "faint");
  if (free.length < CREW) return;
  // nothing in the armoury: they wait till a lance is built
  if (lancesReady(w) < 1) {
    s.next = w.elapsed + 30;
    return;
  }
  // (a few always stay home: no siege unless there's enough of them to spare)
  if (free.length < CREW + SIEGE_HOME) {
    s.next = w.elapsed + 60;
    return;
  }
  const n = Math.max(1, Math.min(lanceCount(w), lancesReady(w), Math.floor((free.length - SIEGE_HOME) / CREW)));
  const v = w.volcanoes[vi];
  const home = yetiCastleSite(w) ?? { x: free[0].x, y: free[0].y };
  const camp = campFor(w, v, home);
  if (!camp) return;
  // nearest the volcano first
  free.sort((a, b) => Math.hypot(a.x - v.x, a.y - v.y) - Math.hypot(b.x - v.x, b.y - v.y));
  const lances: Lance[] = [];
  for (let k = 0; k < n; k++) {
    const crew = free.slice(k * CREW, k * CREW + CREW);
    if (crew.length < CREW) break;
    // the lances line up across the line of fire, 90 px apart
    const off = (k - (n - 1) / 2) * 90;
    const sx = camp.x - Math.sin(camp.a) * off;
    const sy = camp.y + Math.cos(camp.a) * off * 0.75;
    lances.push({ id: w.nextId(), x: crew[0].x, y: crew[0].y + 20, hp: 1, dir: v.x > crew[0].x ? 1 : -1, cd: 2 + k, shot: -99, crew: crew.map((d) => d.id), sx: campOk(w, sx, sy) ? sx : camp.x, sy: campOk(w, sx, sy) ? sy : camp.y });
  }
  if (!lances.length) return;
  takeLances(w, lances.length);
  s.siege = { phase: "march", vi, since: w.elapsed, lances, score: 0 };
  for (const l of lances) for (const id of l.crew) {
    const d = w.dinoById(id);
    if (d) emote(d, "🧊", 2);
  }
  w.headline("🧊", `ICE SIEGE! The Yeti clan is hauling ${lances.length > 1 ? `${lances.length} ICICLE LANCES` : "an ICICLE LANCE"} toward the Lava Kingdom: giant crossbows that shoot huge icicles clean through Lava Monsters, and smash their castle. The fire and ice war is on!`, lances[0].x, lances[0].y);
}

/** The crew drag each lance along with them (it goes where its first crewman goes, just ahead of it). */
function haulTick(w: World, sg: Siege, dt: number) {
  if (sg.phase === "bombard") return;
  for (const l of sg.lances) {
    const lead = crewOf(w, l)[0];
    if (!lead) continue;
    const tx = lead.x + lead.dir * 30;
    const ty = lead.y + 4;
    const k = Math.min(1, dt * 3);
    if (Math.abs(tx - l.x) > 0.5) l.dir = tx > l.x ? 1 : -1;
    l.x += (tx - l.x) * k;
    l.y += (ty - l.y) * k;
  }
}

const crewOf = (w: World, l: Lance) => l.crew.map((id) => w.dinoById(id)).filter((d): d is Dino => !!d && d.health > 0 && d.state !== "faint");

function siegeTick(w: World, s: State, sg: Siege) {
  const v = w.volcanoes[sg.vi];
  // lances the Lava Monsters reach burn
  for (const l of sg.lances) {
    let near = 0;
    for (const d of w.dinos) if (isLavaFolk(d) && d.health > 0 && Math.hypot(d.x - l.x, d.y - l.y) < 50) near++;
    if (!near) continue;
    l.hp -= burnRate(w) * near;
    w.particles.burst(P.Smoke, l.x, l.y, 3, 30, { z: 30, vz: 30, size: 14, max: 1.2, color: "rgba(60,50,46,0.6)" });
    if (l.hp <= 0) {
      w.particles.burst(P.Spark, l.x, l.y, 20, 100, { z: 30, vz: 80, g: 200, size: 4, max: 0.9, color: "#bfe8ff" });
      w.sfx("hiss", l.x, l.y, 1, 0.6);
      w.toast("🔥", "The Lava Monsters burnt an icicle lance to slush!", l.x, l.y);
      lesson(w, "lava", LESSON.win * 0.5, l);
    }
  }
  sg.lances = sg.lances.filter((l) => l.hp > 0);
  const manned = sg.lances.filter((l) => crewOf(w, l).length);
  const over = !sg.lances.length || !manned.length;
  switch (sg.phase) {
    case "march": {
      // (there when each lance's lead hauler has got it to its spot)
      const there = sg.lances.every((l) => {
        const lead = crewOf(w, l)[0];
        return Math.hypot(l.x - l.sx, l.y - l.sy) < 60 || (!!lead && Math.hypot(lead.x - l.sx, lead.y - l.sy) < 40);
      });
      if (there || w.elapsed - sg.since > MARCH_MAX) {
        sg.phase = "bombard";
        sg.since = w.elapsed;
        w.toast("🧊", "The icicle lances are set up and aimed at the Lava Kingdom. FIRE!", sg.lances[0]?.x, sg.lances[0]?.y);
      }
      if (over) lavaWins(w, sg, "The Lava Monsters stopped the ice siege before it even got going!");
      else if (!kingdomAt(w, sg.vi)) home(w, sg);
      return;
    }
    case "bombard": {
      if (!kingdomAt(w, sg.vi)) {
        battleWon(w, "yeti", v, "🏆 The Lava Kingdom has fallen to the Yetis' ice siege! The clan hauls its icicle lances home in triumph.");
        lesson(w, "yeti", LESSON.win * 2, v);
        lesson(w, "lava", LESSON.loss * 2, v);
        home(w, sg);
        return;
      }
      if (over) {
        lavaWins(w, sg, "The Lava Kingdom has beaten off the Yetis' ice siege!");
        return;
      }
      if (w.elapsed - sg.since > SIEGE_LEN) {
        if (sg.score >= 1) battleWon(w, "yeti", v, "The Yetis' ice siege did terrible damage to the Lava Kingdom, and they haul their lances home: a Yeti victory!");
        else w.headline("⚖️", "The Yetis' ice siege is over: neither side could break the other. A draw. They haul their icicle lances home, and they'll be back.", v.x, v.y);
        home(w, sg);
        return;
      }
      for (const l of manned) fire(w, s, l, sg);
      return;
    }
    case "home": {
      const back = sg.lances.every((l) => crewOf(w, l).every((d) => Math.hypot(d.x - d.homeX, d.y - d.homeY) < 200));
      if (back || !manned.length || w.elapsed - sg.since > MARCH_MAX) {
        // the ones with a crew still get home, into the armoury; any left without one, the Lava Monsters burn
        returnLances(w, manned.length);
        burnLances(w, sg.lances.filter((l) => !manned.includes(l)));
        s.siege = null;
      }
      return;
    }
  }
}

function home(w: World, sg: Siege) {
  sg.phase = "home";
  sg.since = w.elapsed;
}

/** The Lava Monsters won the battle: they burn every lance left on the field, and it goes down in the record. */
function lavaWins(w: World, sg: Siege, why: string) {
  const v = w.volcanoes[sg.vi];
  const burnt = burnLances(w, sg.lances);
  sg.lances = [];
  const what = burnt > 1 ? burnt + " icicle lances" : "icicle lance";
  battleWon(w, "lava", v, burnt ? why + " They burn the " + what + " the Yetis left behind." : why);
  home(w, sg);
}

/** Lances burnt to slush where they stand (lost to the armoury). How many. */
function burnLances(w: World, ls: Lance[]) {
  for (const l of ls) {
    w.particles.burst(P.Ember, l.x, l.y, 18, 90, { z: 24, vz: 80, g: 160, size: 3, max: 1, color: "#ffb03a" });
    w.particles.burst(P.Steam, l.x, l.y, 10, 50, { z: 20, vz: 50, size: 16, max: 1.6, color: "rgba(235,240,245,0.8)" });
    w.sfx("hiss", l.x, l.y, 1, 0.6);
    l.hp = 0;
  }
  return ls.length;
}

/** A lance's crew loose a giant icicle: at a Lava Monster in reach, else the castle (towers first), else the Eye's tower. */
function fire(w: World, s: State, l: Lance, sg: Siege) {
  l.cd -= 1;
  if (l.cd > 0) return;
  const R = reach(w);
  let tgt: { x: number; y: number; z: number; kind: Icicle["kind"] } | null = null;
  let bd = R;
  for (const d of w.dinos) {
    if (!isLavaFolk(d) || d.health <= 0 || d.under || Math.abs(d.x - l.x) > bd) continue;
    const dist = Math.hypot(d.x - l.x, d.y - l.y);
    // (a giant crossbow can't hit what's right up against it: the crew fight those off by hand)
    if (dist < bd && dist > LANCE.min) {
      bd = dist;
      tgt = { x: d.x + d.vx * (dist / LANCE.speed), y: d.y + d.vy * (dist / LANCE.speed), z: sizeOf(d) * 0.5, kind: "lava" };
    }
  }
  // out of Lava Monsters: their works out on the fire road (bridges, beacons, a hearth: lavaRoads.ts)
  if (!tgt) {
    const wk = workTarget(w, l.x, l.y, R);
    if (wk) tgt = { x: wk.x, y: wk.y, z: 8, kind: "works" };
  }
  if (!tgt) {
    const c = lavaCastles(w).find((x) => x.vi === sg.vi);
    let best = R;
    c?.pieces.forEach((p, i) => {
      if (pieceBuilt(c, i) <= 0) return;
      // (towers count as nearer: their throwers are what hurt)
      const dist = Math.hypot(p.x - l.x, p.y - l.y) * (p.kind === "tower" ? 0.7 : 1);
      if (dist < best) {
        best = dist;
        tgt = { x: p.x, y: p.y, z: p.kind === "tower" ? 60 : 30, kind: "castle" };
      }
    });
  }
  const eye = lavaEyes(w).find((e) => e.vi === sg.vi);
  if (!tgt && eye && eye.built > 0.5) {
    const v = w.volcanoes[sg.vi];
    if (Math.hypot(v.x - l.x, v.y + 150 - l.y) < R) tgt = { x: v.x, y: v.y + 140, z: 120, kind: "eye" };
  }
  if (!tgt) {
    // nothing in its short reach: the crew heave it forward, toward the volcano
    l.cd = 1;
    const v = w.volcanoes[sg.vi];
    const gx = v.x;
    const gy = v.y + 150;
    const dist = Math.hypot(gx - l.x, gy - l.y);
    if (dist > ADVANCE_MIN) {
      const nx = l.x + ((gx - l.x) / dist) * ADVANCE;
      const ny = l.y + ((gy - l.y) / dist) * ADVANCE;
      if (campOk(w, nx, ny)) {
        l.x = nx;
        l.y = ny;
        l.dir = gx > l.x ? 1 : -1;
      }
    }
    return;
  }
  const t = tgt as { x: number; y: number; z: number; kind: Icicle["kind"] };
  l.cd = LANCE.cd / might(w, "yeti");
  l.shot = w.elapsed;
  l.dir = t.x > l.x ? 1 : -1;
  const dist = Math.hypot(t.x - l.x, t.y - l.y);
  s.flights.push({ x0: l.x + l.dir * 30, y0: l.y, z0: 40, x1: t.x, y1: t.y, z1: t.z, t: 0, dur: Math.max(0.3, dist / LANCE.speed), arc: Math.min(160, dist * 0.14), kind: t.kind, vi: sg.vi });
  w.sfx("thunk", l.x, l.y, 1, 0.45);
  w.particles.burst(P.Poof, l.x + l.dir * 30, l.y, 8, 50, { z: 40, size: 10, max: 0.6, color: "rgba(225,245,255,0.85)" });
  for (const d of crewOf(w, l)) d.strike = 0.6;
}

function flyTick(w: World, s: State, dt: number) {
  const keep: Icicle[] = [];
  for (const f of s.flights) {
    f.t += dt;
    if (w.inView(f.x0, f.y0, 2000) && Math.floor(f.t * 30) % 2 === 0) {
      const p = icicleAt(f);
      w.particles.spawn(P.Poof, p.x, p.y, { z: p.z, size: 5, max: 0.5, color: "rgba(220,240,255,0.7)" });
    }
    if (f.t < f.dur) {
      keep.push(f);
      continue;
    }
    land(w, s, f);
  }
  s.flights = keep;
}

/** It comes down: spears through Lava Monsters in its line, smashes the castle or cracks the Eye, and sticks in the ground. */
function land(w: World, s: State, f: Icicle) {
  const len = Math.hypot(f.x1 - f.x0, f.y1 - f.y0) || 1;
  const dx = (f.x1 - f.x0) / len;
  const dy = (f.y1 - f.y0) / len;
  w.sfx("thunk", f.x1, f.y1, 1, 0.55);
  w.particles.burst(P.Spark, f.x1, f.y1, 16, 110, { z: 20, vz: 70, g: 220, size: 4, max: 0.9, color: "#d9f4ff" });
  // anything of theirs along the line, from just before where it lands to well past it: speared through
  let speared = 0;
  let killed = 0;
  let blocked = 0;
  const line: { d: Dino; along: number }[] = [];
  for (const d of w.dinos) {
    if (!isLavaFolk(d) || d.health <= 0) continue;
    const rx = d.x - (f.x1 - dx * 60);
    const ry = d.y - (f.y1 - dy * 60);
    const along = rx * dx + ry * dy;
    if (along < 0 || along > 60 + ICICLE.pierce) continue;
    if (Math.abs(rx * -dy + ry * dx) > ICICLE.width + sizeOf(d) * 0.25) continue;
    line.push({ d, along });
  }
  line.sort((a, b) => a.along - b.along);
  for (const { d } of line) {
    // a lava-stone shield stops it dead: whoever's behind is spared (lavaShield.ts)
    if (shieldBlock(w, d, "icicle", f.x0, f.y0)) {
      blocked++;
      break;
    }
    speared++;
    coolLava(w, d, ICICLE.cool * iceVsLava(w));
    lavaIced(w);
    w.particles.burst(P.Steam, d.x, d.y, 12, 70, { z: sizeOf(d) * 0.6, vz: 60, size: 16, max: 1.5, color: "rgba(235,240,245,0.8)" });
    if (!w.dinos.includes(d)) killed++;
  }
  if (killed) {
    lesson(w, "yeti", LESSON.win * killed, { x: f.x1, y: f.y1 });
    lesson(w, "lava", LESSON.loss * killed, { x: f.x1, y: f.y1 });
    if (s.siege) s.siege.score += killed;
  }
  if (speared && !w.flags.has("icicleSpear")) {
    w.flags.add("icicleSpear");
    w.toast("🧊", `A giant icicle SPEARED THROUGH ${speared > 1 ? `${speared} Lava Monsters` : "a Lava Monster"}!${killed ? " Frozen solid on the spot." : ""}`, f.x1, f.y1);
  }
  // a lava bridge, fire beacon or hearth where it lands takes a terrible blow
  icicleSmash(w, f.x1, f.y1, might(w, "yeti"));
  if (blocked) lesson(w, "lava", LESSON.win * 0.3, { x: f.x1, y: f.y1 });
  if (!blocked && (f.kind === "castle" || !speared)) {
    const smashed = frostCastle(w, f.x1, f.y1, 55, ICICLE.castle * might(w, "yeti"), 8) > 0;
    if (smashed && s.siege) s.siege.score += 0.34;
    if (smashed && !w.flags.has("icicleCastle")) {
      w.flags.add("icicleCastle");
      w.toast("🧊", "An icicle smashed into the Lava Castle! Its stone cracks and shatters, and its lava throwers freeze up. The Lava Monsters will have to build it back.", f.x1, f.y1);
    }
  }
  if (f.kind === "eye") strikeEye(w, f.vi, ICICLE.eye * might(w, "yeti"));
  // it sticks there (melting fast on hot ground)
  const v = w.volcanoes[f.vi];
  const hot = Math.hypot(f.x1 - v.x, f.y1 - v.y) < 600;
  s.stuck.push({ x: f.x1, y: f.y1, ang: Math.atan2(dy, dx), t: 0, life: hot ? 6 : 25 });
  if (s.stuck.length > 40) s.stuck.shift();
}

/**
 * A siege crewman's part (from yetiThink, ahead of the rest): haul the lance to the camp, crew it, then haul it
 * home. Anything of theirs right on top of it, it fights like any Yeti (false). True = handled.
 */
export function siegeThink(w: World, d: Dino): boolean {
  const sg = states.get(w)?.siege;
  if (!sg) return false;
  const l = sg.lances.find((x) => x.crew.includes(d.id));
  if (!l) return false;
  d.fear = 0;
  // a Lava Monster right on top of it: it fights (the normal way)
  for (const o of w.dinos) if (isLavaFolk(o) && o.health > 0 && Math.hypot(o.x - d.x, o.y - d.y) < 110) return false;
  const k = l.crew.indexOf(d.id);
  const lead = k === 0;
  d.hurry = sg.phase !== "bombard";
  if (sg.phase === "march") {
    const to = lead ? { x: l.sx, y: l.sy } : { x: l.x - l.dir * 34, y: l.y + 22 };
    if (Math.hypot(d.x - to.x, d.y - to.y) > (lead ? 20 : 26)) {
      if (d.state !== "wander" || Math.hypot(d.tx - to.x, d.ty - to.y) > 8) setState(d, "wander", to.x, to.y);
    } else if (d.state !== "idle") setState(d, "idle", d.x, d.y);
    return true;
  }
  if (sg.phase === "bombard") {
    // one either side behind it, working the winch
    const to = { x: l.x - l.dir * 40, y: l.y + (k ? 26 : -18) };
    if (Math.hypot(d.x - to.x, d.y - to.y) > 16) {
      if (d.state !== "wander" || Math.hypot(d.tx - to.x, d.ty - to.y) > 6) setState(d, "wander", to.x, to.y);
    } else {
      if (d.state !== "idle") setState(d, "idle", d.x, d.y);
      d.dir = l.dir;
    }
    return true;
  }
  // home: the lance comes too (the lead hauls it)
  const to = { x: d.homeX, y: d.homeY };
  if (Math.hypot(d.x - to.x, d.y - to.y) > 60) {
    if (d.state !== "wander" || Math.hypot(d.tx - to.x, d.ty - to.y) > 20) setState(d, "wander", to.x, to.y);
    return true;
  }
  return false;
}

/** A siege under way + when the next is due (World.serialize via persist.ts): the lances, their crews, the score. */
export function saveSiege(w: World): { next: number; siege: Siege | null } | undefined {
  const s = states.get(w);
  if (!s) return undefined;
  return { next: Math.round(s.next - w.elapsed), siege: s.siege ? (JSON.parse(JSON.stringify(s.siege)) as Siege) : null };
}
export function loadSiege(w: World, d: ReturnType<typeof saveSiege> | undefined) {
  if (!d) return;
  const s = stateOf(w);
  s.next = w.elapsed + Math.max(0, d.next ?? 0);
  if (d.siege) {
    for (const l of d.siege.lances) w.reserveIds(l.id);
    s.siege = d.siege;
  }
}
