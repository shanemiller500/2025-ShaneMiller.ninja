/* ------------------------------------------------------------------ */
/*  The Eye of the Volcano: a Lava Kingdom makes its volcano its own.  */
/*                                                                     */
/*   • A couple of subjects at a time (never the whole kingdom) work   */
/*     at the foot of the cone, and out of the crater grows a great    */
/*     spire of black glass, crowned with a ring of curved obsidian    */
/*     claws holding a huge burning EYE.                               */
/*   • The Eye looks around. It sweeps the land slowly, and anything   */
/*     the Lava Monsters hate that comes within its sight (people, the */
/*     other peoples, Yetis, predators, dragons flying over), it stares */
/*     straight at, and sends a few of the nearest subjects after it.  */
/*   • When the volcano erupts, the fire goes straight UP out of the    */
/*     Eye: a column of lava into the sky, and lava rains down all      */
/*     round the volcano. The Lava Monsters LOVE it: they dance in the */
/*     lava rain, arms up, and it heats them right through.            */
/*   • If the kingdom falls the Eye goes dark (and the eruptions go     */
/*     back to flowing down the slopes as before).                     */
/*                                                                     */
/*  Saved: how far it's built (a world flag). The lava rain uses the   */
/*  Lava Monsters' own dice; the rest none.                            */
/* ------------------------------------------------------------------ */
import { inKingdomLand, kingdomSeat } from "./kingdomSeat";
import { emote, setState } from "./dinos";
import { isLavaFolk, lavaRain, okBrute, okHuman } from "./lavaFolk";
import { kingdomAt, realmOf } from "./lavaKingdom";
import { P } from "./particles";
import type { Dino } from "./types";
import type { World } from "./world";

/** Work it takes: one subject at it a second does this much of the Eye. */
export const EYE_RATE = 0.004;
/** At most this many at work on it at once. */
export const EYE_CREW = 2;
/** It sees this far (px)… */
export const EYE_SIGHT = 1000;
/** …and sends this many subjects at what it sees, at most this often (s). */
export const EYE_SENDS = 3;
const EYE_EVERY = 8;
/** Lava rain: drops a second while it erupts, and how far round the volcano they fall (px). */
export const RAIN_RATE = 3;
export const RAIN_R = 700;
const CREW_STALE = 12;

export interface Eye {
  vi: number;
  /** 0..1 built (saved) */
  built: number;
  /** the kingdom holds it: lit, looking, erupting upward */
  lit: boolean;
  /** which way it's looking (radians, along the ground) and at what (0 = sweeping) */
  look: number;
  seen: number;
  /** when it last sent subjects after something */
  sentAt: number;
  /** erupting up through it right now */
  erupting: boolean;
  crew: Map<number, number>;
  flag: string;
}

const eyes = new WeakMap<World, Eye[]>();

/** The Eyes there are (for the art + tests). */
export const lavaEyes = (w: World): readonly Eye[] => eyes.get(w) ?? [];
/** The finished, lit Eye on this volcano (or null). */
export function eyeOn(w: World, vi: number) {
  const e = lavaEyes(w).find((x) => x.vi === vi);
  return e && e.lit && e.built >= 1 ? e : null;
}

function savedBuilt(w: World, vi: number) {
  const pre = `lavaEye:${vi}:`;
  let out: { built: number; flag: string } | null = null;
  w.flags.forEach((f) => {
    if (!out && f.startsWith(pre)) out = { built: Math.min(1, Number(f.slice(pre.length)) / 1000 || 0), flag: f };
  });
  return out as { built: number; flag: string } | null;
}

/**
 * A Yeti icicle smashes into the Eye's tower (iceSiege.ts): it cracks (its builders will make it good), and
 * knocked below 0.9 the Eye is shut till it's mended. It never comes all the way down (it stays round the
 * volcano). Returns true if there was an Eye there to hit.
 */
export function strikeEye(w: World, vi: number, amt: number) {
  const e = lavaEyes(w).find((x) => x.vi === vi);
  if (!e || e.built <= 0.5) return false;
  const was = e.built;
  e.built = Math.max(0.5, e.built - amt);
  save(w, e);
  const v = w.volcanoes[vi];
  if (was >= 0.9 && e.built < 0.9) w.toast("🧊", "The Yetis' icicles have SHATTERED the top of the Eye's tower! The Eye is shut, until the Lava Monsters build it back.", v.x, v.y);
  return true;
}

function save(w: World, e: Eye) {
  const flag = `lavaEye:${e.vi}:${Math.floor(e.built * 1000)}`;
  if (flag === e.flag) return;
  if (e.flag) w.flags.delete(e.flag);
  w.flags.add(flag);
  e.flag = flag;
}

/** Where its builders stand: at the front foot of the cone, either side. */
function workSpot(v: { x: number; y: number }, slot: number) {
  return { x: v.x + (slot ? 46 : -46), y: v.y + 168 };
}

const erupting = (v: World["volcano"]) => v.phase === "erupt" || !!v.megaOn;

/** What the Eye can see near (x, y): the nearest thing the Lava Monsters hate (and dragons in the air). */
function spot(w: World, x: number, y: number): { id: number; x: number; y: number } | null {
  let best: { id: number; x: number; y: number } | null = null;
  let bd = EYE_SIGHT;
  const consider = (o: { id: number; x: number; y: number }) => {
    if (Math.abs(o.x - x) > bd) return;
    const dist = Math.hypot(o.x - x, o.y - y);
    if (dist < bd) {
      bd = dist;
      best = o;
    }
  };
  for (const h of w.humans) if (okHuman(h) && !h.yetiThrall) consider(h);
  for (const b of w.rivals.brutes) if (okBrute(b)) consider(b);
  for (const d of w.dinos) if (d.species === "yeti" && !d.owner && d.health > 0 && !d.under) consider(d);
  for (const dr of w.dragons.all()) if (dr.hp > 0 && dr.z > 20) consider(dr);
  return best;
}

/** Once a second (from lavaKingdomTick): the Eyes go up, look about, and (erupting) rain lava. */
export function eyeTick(w: World) {
  const list = eyes.get(w) ?? [];
  eyes.set(w, list);
  w.volcanoes.forEach((v, vi) => {
    const lit = kingdomAt(w, vi);
    let e = list.find((x) => x.vi === vi);
    if (!e) {
      const was = savedBuilt(w, vi);
      if (!lit && !was) return;
      e = { vi, built: was?.built ?? 0, lit, look: Math.PI / 2, seen: 0, sentAt: -99, erupting: false, crew: new Map(), flag: was?.flag ?? "" };
      list.push(e);
    }
    const eye = e;
    eye.lit = lit;
    eye.erupting = false;
    if (!lit) return;
    const folk = w.dinos.filter((d) => isLavaFolk(d) && !d.under && d.health > 0 && inKingdomLand(w, vi, d.homeX, d.homeY));
    // (the Eye's great tower stands at the heart of the kingdom's castle: its seat, kingdomSeat.ts. The fortress
    // home is in its foot and the King's throne at its gate: lavaHome.ts)
    const at = kingdomSeat(w, vi);
    // going up: the builders at the foot of the cone raise it
    if (eye.built < 1) {
      eye.crew.forEach((last, id) => {
        const d = w.dinoById(id);
        if (!d || !isLavaFolk(d) || d.lavaKing || w.elapsed - last > CREW_STALE) eye.crew.delete(id);
      });
      let n = 0;
      let slot = 0;
      eye.crew.forEach((_, id) => {
        const d = w.dinoById(id)!;
        const s = workSpot(at, slot++);
        if (Math.hypot(d.x - s.x, d.y - s.y) < 40) n++;
      });
      if (n) {
        if (eye.built === 0 && !w.flags.has("lavaEyeSeen")) {
          w.flags.add("lavaEyeSeen");
          w.toast("👁️", "The Lava Kingdom has begun its GREAT TOWER, at the heart of its castle: a fortress of black glass, tier on tier with lava falls, their home inside it, the King's throne at its gate, and a spire rising out of it to hold a great burning EYE...", at.x, at.y);
        }
        eye.built = Math.min(1, eye.built + EYE_RATE * n);
        save(w, eye);
        if (eye.built >= 1) {
          w.toast("👁️", "The great tower is finished, and THE EYE opens! It sweeps the land with its fiery gaze, and whatever it sees, the Lava Monsters come for. The King sits at the tower's gate, his people sleep in the fortress beneath it, and when the volcano erupts the fire shoots straight up out of the Eye and lava rains down all round: the Lava Monsters LOVE it.", at.x, at.y);
          w.particles.burst(P.Ember, at.x, at.y - 560, 40, 160, { z: 300, vz: 160, g: 140, size: 4, max: 1.6, color: "#ffc23a" });
          w.sfx("roar", at.x, at.y, 1, 0.4);
        }
      }
      return;
    }
    // it looks round: at whatever it can see, else a slow sweep
    const seen = spot(w, at.x, at.y);
    if (seen) {
      eye.look = Math.atan2(seen.y - at.y, seen.x - at.x);
      if (eye.seen !== seen.id || w.elapsed - eye.sentAt > EYE_EVERY) {
        if (w.elapsed - eye.sentAt > EYE_EVERY) {
          eye.sentAt = w.elapsed;
          // a few of the nearest subjects go (never the whole kingdom)
          const near = folk.filter((d) => !d.lavaKing).sort((a, b) => Math.hypot(a.x - seen.x, a.y - seen.y) - Math.hypot(b.x - seen.x, b.y - seen.y)).slice(0, EYE_SENDS);
          for (const d of near) {
            d.targetId = seen.id;
            if (d.state !== "wander") setState(d, "wander", seen.x, seen.y);
            else {
              d.tx = seen.x;
              d.ty = seen.y;
            }
            emote(d, "👁️", 1.4);
          }
          if (!w.flags.has("lavaEyeSaw") && w.inView(seen.x, seen.y, 300)) {
            w.flags.add("lavaEyeSaw");
            w.toast("👁️", "The Eye of the Volcano has seen you! It sends Lava Monsters after whatever it sets its gaze on. Keep out of its sight.", seen.x, seen.y);
          }
        }
        eye.seen = seen.id;
      }
    } else {
      eye.seen = 0;
      eye.look = w.elapsed * 0.35 + vi * 2;
    }
    // the volcano erupts straight up out of it: lava rains down all round, and they love it
    if (erupting(v)) {
      eye.erupting = true;
      for (let k = 0; k < RAIN_RATE; k++) lavaRain(w, at.x, at.y + 120, RAIN_R);
      for (const d of folk) {
        d.lavaJoy = Math.max(d.lavaJoy ?? 0, 1.5);
        d.lavaHeat = Math.min(1, (d.lavaHeat ?? 1) + 0.05);
        if ((Math.floor(w.elapsed) + d.id) % 5 === 0) emote(d, d.id % 2 ? "😍" : "🔥", 1.2);
      }
      if (!w.flags.has("lavaEyeRain")) {
        w.flags.add("lavaEyeRain");
        w.toast("🌋", "The volcano erupts straight up through the Eye! A column of fire into the sky, and LAVA RAINS DOWN all round the volcano. The Lava Monsters are dancing in it: they LOVE it. Everyone else, take cover!", v.x, v.y);
      }
    }
  });
}

/**
 * Its builders (from lavaThink, ahead of the castle work): EYE_CREW subjects at a time, each with its own
 * spot at the foot of the cone, keeping the job till it's done. True = handled.
 */
export function eyeThink(w: World, d: Dino): boolean {
  if (d.lavaKing) return false;
  const r = realmOf(w, d);
  if (!r) return false;
  const e = lavaEyes(w).find((x) => x.vi === r.vi);
  if (!e || !e.lit || e.built >= 1) return false;
  if (!e.crew.has(d.id) && e.crew.size >= EYE_CREW) return false;
  e.crew.set(d.id, w.elapsed);
  const slot = Array.from(e.crew.keys()).indexOf(d.id);
  const v = kingdomSeat(w, r.vi);
  const s = workSpot(v, slot);
  if (Math.hypot(s.x - d.x, s.y - d.y) > 16) {
    if (d.state !== "wander" || Math.hypot(d.tx - s.x, d.ty - s.y) > 4) setState(d, "wander", s.x, s.y);
    return true;
  }
  if (d.state !== "idle") setState(d, "idle", d.x, d.y);
  d.dir = v.x > d.x ? 1 : -1;
  if (d.stateT > 2.4 + (d.id % 3)) {
    emote(d, "🔨", 1.1);
    w.particles.burst(P.Ember, d.x + d.dir * 14, d.y, 5, 50, { z: 30, vz: 120, g: 160, size: 2.5, max: 0.8, color: "#ff8a2a" });
    setState(d, "idle", d.x, d.y);
  }
  return true;
}
