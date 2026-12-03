/* ------------------------------------------------------------------ */
/*  The hidden volcano under the great Eye tower (a kingdom out at its  */
/*  own seat: kingdomSeat.ts). Nothing to see most of the time: the    */
/*  tower stands right on top of it.                                   */
/*                                                                     */
/*   • Tap the tower: the ground round its foot rumbles + cracks glow   */
/*     (each tap a little more), and on the CLICKS-th tap it ERUPTS:   */
/*     lava blasts up out of the tower's crown and from vents round its */
/*     foot, high into the sky, and rains down all round.              */
/*   • It's a show: the lava rain is only fire + light (particles),     */
/*     nothing is hurt or burnt by it.                                 */
/*   • The Lava Monsters LOVE it: those round about come to the tower,  */
/*     dance round its foot and charge up full while it lasts.         */
/*                                                                     */
/*  Nothing saved: it's only the taps + a clock.                       */
/* ------------------------------------------------------------------ */
import { emote, setState } from "./dinos";
import { kingdomMoved, kingdomSeat } from "./kingdomSeat";
import { lavaEyes } from "./lavaEye";
import { P } from "./particles";
import type { Dino } from "./types";
import type { World } from "./world";

/** Taps it takes to set it off, and how long between taps before the rumbling dies down again (s). */
export const CLICKS = 3;
export const TAP_WAIT = 6;
/** How long it blows for, and how long the party round the tower goes on (from when it blew) (s). */
export const ERUPT_S = 14;
export const PARTY_S = 45;
/** Lava Monsters this close to the tower come to the party (px). */
export const PARTY_R = 1700;
/** Close enough to the party (px from its spot) to be charging up in the falling lava. */
const CHARGE_NEAR = 320;
/** Where the party is: a ring round the tower's foot (px, from the seat). */
const RING = { rx: 720, ry: 330, dy: 170 };
/** Where you can tap the tower (px, from the seat): its body, up to the crown. */
const HIT = { dx: 300, top: -820, bottom: 190 };
/** The tower's crown, as high as lava blasts out of it (z, px above the foot) and its foot (y, from the seat). */
const CROWN_Z = 930;
const FOOT_DY = 150;
/** The vents round the foot (from the seat). */
const VENTS = [
  { x: -560, y: 230 },
  { x: 560, y: 230 },
  { x: -380, y: 330 },
  { x: 380, y: 330 },
  { x: 0, y: 380 },
];
/** Lava blobs per second up out of the crown, and up out of each vent. */
const CROWN_RATE = 140;
const VENT_RATE = 16;

const LINES = ["LAVA… PARTY…", "BURN… BRIGHT…", "HOT… HOT… HOT…", "FIRE… RAIN…", "MORE… LAVA…", "DANCE… IN… FIRE…"];

interface Hidden {
  vi: number;
  taps: number;
  lastTap: number;
  /** when it last blew (w.elapsed), or -1 */
  blewAt: number;
  /** blobs owed to the sky (fractions carried frame to frame) */
  owe: number;
}
const states = new WeakMap<World, Map<number, Hidden>>();

function stateOf(w: World, vi: number): Hidden {
  let m = states.get(w);
  if (!m) states.set(w, (m = new Map()));
  let s = m.get(vi);
  if (!s) m.set(vi, (s = { vi, taps: 0, lastTap: -99, blewAt: -1, owe: 0 }));
  return s;
}

/** The great towers standing at a kingdom's seat (the only ones with a volcano hidden under them). */
function towers(w: World): { vi: number; x: number; y: number }[] {
  const out: { vi: number; x: number; y: number }[] = [];
  for (const e of lavaEyes(w)) {
    if (e.built <= 0 || !kingdomMoved(w, e.vi)) continue;
    const st = kingdomSeat(w, e.vi);
    out.push({ vi: e.vi, ...st });
  }
  return out;
}

const blowing = (w: World, s: Hidden) => s.blewAt >= 0 && w.elapsed - s.blewAt >= 0 && w.elapsed - s.blewAt < ERUPT_S;
const partying = (w: World, s: Hidden) => s.blewAt >= 0 && w.elapsed - s.blewAt >= 0 && w.elapsed - s.blewAt < PARTY_S;

/**
 * For the art: `rumble` 0..1 (the taps so far, dying down if you stop), `erupt` 1 → 0 through the blast
 * (0 when it isn't), `party` true while the Lava Monsters are dancing round it.
 */
export function eyeVolcanoPhase(w: World, vi: number): { rumble: number; erupt: number; party: boolean } {
  const s = states.get(w)?.get(vi);
  if (!s) return { rumble: 0, erupt: 0, party: false };
  const since = w.elapsed - s.lastTap;
  const rumble = s.taps > 0 && since < TAP_WAIT ? (s.taps / CLICKS) * (1 - since / TAP_WAIT) : 0;
  return { rumble, erupt: blowing(w, s) ? 1 - (w.elapsed - s.blewAt) / ERUPT_S : 0, party: partying(w, s) };
}

/** A tap at (x, y) (px): on a great tower? Then it rumbles, and blows on the CLICKS-th. True = it was the tower. */
export function tapEyeVolcano(w: World, x: number, y: number): boolean {
  for (const tw of towers(w)) {
    const dx = x - tw.x;
    const dy = y - tw.y;
    if (Math.abs(dx) > HIT.dx || dy < HIT.top || dy > HIT.bottom) continue;
    const s = stateOf(w, tw.vi);
    // (already going: a tap just stirs it up some more)
    if (blowing(w, s)) {
      puff(w, tw, 1);
      return true;
    }
    if (w.elapsed - s.lastTap > TAP_WAIT) s.taps = 0;
    s.taps++;
    s.lastTap = w.elapsed;
    if (s.taps >= CLICKS) {
      s.taps = 0;
      blow(w, s, tw);
      return true;
    }
    // a rumble deep down, a little more each tap
    puff(w, tw, s.taps / CLICKS);
    w.sfx("rumble", tw.x, tw.y + FOOT_DY, 0.6 + 0.4 * (s.taps / CLICKS), 0.7);
    w.shake(3 + 4 * s.taps, 0.5);
    if (s.taps === 1 && !w.flags.has("eyeVolcanoHint")) {
      w.flags.add("eyeVolcanoHint");
      w.toast("🌋", "Something rumbles deep under the great tower… there's a volcano down there. Keep tapping!", tw.x, tw.y);
    }
    return true;
  }
  return false;
}

/** Smoke + sparks out of the cracks round the foot (stronger the closer it is to blowing). */
function puff(w: World, tw: { x: number; y: number }, k: number) {
  for (const v of VENTS) {
    w.particles.burst(P.Smoke, tw.x + v.x, tw.y + v.y, 2 + Math.round(k * 3), 40, { vz: 60 + k * 60, size: 22 + k * 14, max: 2.2, color: "rgba(46,36,34,0.6)" });
    w.particles.burst(P.Ember, tw.x + v.x, tw.y + v.y, 3 + Math.round(k * 8), 60, { vz: 160 + k * 220, g: 380, size: 3 + k * 2, max: 1.4, color: "#ff8a2a" });
  }
}

function blow(w: World, s: Hidden, tw: { x: number; y: number }) {
  s.blewAt = w.elapsed;
  s.owe = 0;
  const fy = tw.y + FOOT_DY;
  w.shake(22, 1.6);
  w.sfx("boom", tw.x, fy, 1.4, 0.5);
  w.sfx("rumble", tw.x, fy, 1.2, 0.45);
  w.particles.burst(P.Smoke, tw.x, fy, 26, 160, { z: CROWN_Z, vz: 140, size: 46, max: 4.5, color: "rgba(38,30,28,0.7)" });
  w.particles.burst(P.Ember, tw.x, fy, 90, 380, { z: CROWN_Z, vz: 700, g: 520, size: 7, max: 4, color: "#ffb03a" });
  for (const v of VENTS) w.particles.burst(P.Ember, tw.x + v.x, tw.y + v.y, 18, 120, { vz: 620, g: 520, size: 6, max: 2.8, color: "#ff7a22" });
  if (!w.flags.has("eyeVolcanoBlew")) {
    w.flags.add("eyeVolcanoBlew");
    w.toast("🌋", "The HIDDEN VOLCANO under the great tower ERUPTS! Lava blasts up into the sky and rains down all round… and the Lava Monsters come running to PARTY in it!", tw.x, tw.y);
  }
}

/** Every frame (from lavaBallsTick): while it blows, lava up out of the crown + the vents, raining down all round. */
export function eyeVolcanoTick(w: World, dt: number) {
  const m = states.get(w);
  if (!m) return;
  for (const tw of towers(w)) {
    const s = m.get(tw.vi);
    if (!s) continue;
    // the party: everyone dancing round the foot charges up full
    if (partying(w, s)) {
      for (const d of w.dinos) {
        if (d.species !== "lavaFolk" || d.health <= 0 || !partyOn.get(d)) continue;
        d.lavaCharge = Math.min(1, (d.lavaCharge ?? 0) + dt / 6);
        d.lavaHeat = Math.min(1, (d.lavaHeat ?? 1) + dt * 0.1);
      }
    }
    if (!blowing(w, s) || !w.inView(tw.x, tw.y, 1600)) continue;
    const k = 1 - (w.elapsed - s.blewAt) / ERUPT_S;
    // (strongest at first, dying down at the end)
    const power = Math.min(1, k * 1.6);
    s.owe += (CROWN_RATE + VENT_RATE * VENTS.length) * power * dt;
    const fy = tw.y + FOOT_DY;
    while (s.owe >= 1) {
      s.owe--;
      const a = Math.random() * Math.PI * 2;
      if (Math.random() < CROWN_RATE / (CROWN_RATE + VENT_RATE * VENTS.length)) {
        // up out of the crown, arcing out and down all round the tower
        const sp = 60 + Math.random() * 260;
        w.particles.spawn(P.Ember, tw.x + (Math.random() - 0.5) * 40, fy, {
          z: CROWN_Z, vz: 420 + Math.random() * 520 * power, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.55,
          // (big glowing blobs, some huge; they last long enough to still glow as they land, then cool on the ground)
          g: 560, size: Math.random() < 0.12 ? 13 + Math.random() * 6 : 6 + Math.random() * 6, max: 6.5 + Math.random() * 1.5, color: Math.random() < 0.3 ? "#ffd36a" : "#ff8a26",
        });
      } else {
        // a fountain from one of the vents round the foot
        const v = VENTS[Math.floor(Math.random() * VENTS.length)];
        w.particles.spawn(P.Ember, tw.x + v.x + (Math.random() - 0.5) * 20, tw.y + v.y, {
          vz: 520 + Math.random() * 360 * power, vx: Math.cos(a) * 50, vy: Math.sin(a) * 30,
          g: 600, size: 4 + Math.random() * 4, max: 2.6, color: Math.random() < 0.4 ? "#ffcf5a" : "#ff6a1c",
        });
      }
    }
    // smoke rolling off the top
    if (Math.random() < dt * 6 * power) w.particles.spawn(P.Smoke, tw.x + (Math.random() - 0.5) * 80, fy, { z: CROWN_Z + 40, vz: 90, vx: (Math.random() - 0.5) * 40, size: 40, max: 4, color: "rgba(40,30,28,0.6)" });
    if (Math.random() < dt * 0.8) w.sfx("rumble", tw.x, fy, 0.7, 0.5);
  }
}

/** Who's at the party right now (for eyeVolcanoTick's charging). */
const partyOn = new WeakMap<Dino, boolean>();

/**
 * A Lava Monster's part (from lavaThink, before its kingdom chores): while the hidden volcano is going, those
 * round about go to the tower and dance round its foot. True = it's at the party.
 */
export function eyePartyThink(w: World, d: Dino): boolean {
  partyOn.delete(d);
  const m = states.get(w);
  if (!m || d.lavaKing) return false;
  for (const tw of towers(w)) {
    const s = m.get(tw.vi);
    if (!s || !partying(w, s)) continue;
    if (Math.hypot(d.x - tw.x, d.y - tw.y) > PARTY_R) continue;
    // its own spot round the ring, shuffling round as they dance
    const a = (d.id * 2.39996) % (Math.PI * 2) + Math.sin(w.elapsed * 0.6 + d.id) * 0.25;
    const x = tw.x + Math.cos(a) * RING.rx;
    const y = tw.y + RING.dy + Math.sin(a) * RING.ry;
    d.targetId = 0;
    const far = Math.hypot(d.x - x, d.y - y);
    if (far > 26) {
      if (d.state !== "wander" || Math.hypot(d.tx - x, d.ty - y) > 12) setState(d, "wander", x, y);
    } else if (d.state !== "idle") setState(d, "idle", d.x, d.y);
    // (in among the lava rain round the tower: soaking it up)
    if (far < CHARGE_NEAR) partyOn.set(d, true);
    d.lavaJoy = Math.max(d.lavaJoy ?? 0, 1.5);
    if (!d.speech && (Math.floor(w.elapsed) + d.id) % 9 === 0) d.speech = { text: LINES[(d.id + Math.floor(w.elapsed / 9)) % LINES.length], t: 2.2 };
    else if ((Math.floor(w.elapsed) + d.id) % 7 === 0) emote(d, d.id % 2 ? "🔥" : "😍", 1.1);
    return true;
  }
  return false;
}
