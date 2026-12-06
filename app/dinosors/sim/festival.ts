/* ------------------------------------------------------------------ */
/*  Festivals: the tribe throws a party after something big.           */
/*                                                                     */
/*  A big moment (a raid beaten, the camp growing, a new Age, a stage  */
/*  of the pyramid, an alliance, a dragon brought down…) asks for a    */
/*  festival. It's held at the next safe evening: no raid, no dragon   */
/*  overhead, no storm. Everyone free gathers round the feast table by */
/*  the campfire and dances; roast from the stores goes on the table;  */
/*  the wine comes out; if there's a dragon pit, there's a show. It    */
/*  lifts morale a lot, for a long while. One a day at most: more big  */
/*  moments that day are toasted at the same party. (And one every     */
/*  other day at most: a busy world shouldn't party every night.)      */
/*                                                                     */
/*  Uses the pieces that are already there: the feast table + its      */
/*  queue (feast.ts), the celebrate dance, the dragon show (shows.ts), */
/*  an evening cup of wine (vineyard.ts). No world dice are rolled:    */
/*  who dances where comes from hashes of ids + time.                  */
/* ------------------------------------------------------------------ */
import { TABLE_MAX, feastTable } from "./feast";
import { headline } from "./headlines";
import { go, say } from "./humans";
import { P } from "./particles";
import { hash2 } from "./rng";
import { showReady, startShow } from "./shows";
import type { Human } from "./types";
import type { World } from "./world";

export const FESTIVAL = {
  /** seconds a festival lasts (about two game hours at normal speed)… */
  seconds: 60,
  /** …but it's over by bedtime (game hour), once it's had this many seconds (the clock can run fast: speed 4×) */
  bedtime: 23.5,
  minSeconds: 20,
  /** game days from one festival to the next, at least */
  everyDays: 2,
  /** the evening window it can start in (game hours) */
  from: 17.5,
  to: 21.5,
  /** most roast taken from the stores for the table */
  roast: 14,
  /** morale while it's on, and the glow after */
  during: 12,
  after: 10,
  afterFor: 900,
  /** reasons kept for one party */
  maxReasons: 4,
} as const;

export interface FestivalReason {
  why: string;
  icon: string;
}
export interface FestivalOn {
  reasons: FestivalReason[];
  t: number;
  x: number;
  y: number;
}
export interface FestivalSave {
  pending: FestivalReason[];
  on: FestivalOn | null;
  lastDay: number;
  held: number;
}

/** Things people drop to come to a festival (their brains otherwise let these run out first). */
const LEISURE = new Set<Human["state"]>(["stargaze", "relax", "sitFire", "rest"]);

const LINES = ["Hooray!", "To the tribe!", "Dance! Dance!", "What a day!", "Best party ever!", "Yay!", "Sing with me!", "Hey, hey, hey!"];

export class Festivals {
  pending: FestivalReason[] = [];
  on: FestivalOn | null = null;
  lastDay = -99;
  held = 0;
  private toldDay = -99;
  /** seconds to the next look at whether it can start (or must stop): twice a second is plenty */
  private lookT = 0;

  /** A big moment: plan a festival for it (or toast it at the one that's on). */
  request(w: World, why: string, icon: string) {
    if (this.on) {
      if (!this.on.reasons.some((r) => r.why === why) && this.on.reasons.length < FESTIVAL.maxReasons) this.on.reasons.push({ why, icon });
      return;
    }
    if (this.pending.some((r) => r.why === why)) return;
    this.pending.push({ why, icon });
    if (this.pending.length > FESTIVAL.maxReasons) this.pending.shift();
    if (this.toldDay !== w.day) {
      this.toldDay = w.day;
      w.toast("🎉", `${why}! The tribe wants to celebrate: a festival is planned for the next calm evening.`, w.camp.x, w.camp.y);
    }
  }

  /** Why it can't start right now (null = it can). */
  blocked(w: World): string | null {
    if (w.time < FESTIVAL.from || w.time > FESTIVAL.to) return "Waiting for the evening";
    if (w.day - this.lastDay < FESTIVAL.everyDays) return w.day === this.lastDay ? "One festival a day" : "There was a festival only yesterday";
    if (w.tribe.raid) return "Not during a raid";
    const ext = w.extinction.phase;
    if (ext !== "idle" && ext !== "ruins") return "Not now!";
    if (w.weather.storm > 0.4 || w.weather.snow > 0.6 || w.weather.rain > 0.6) return "Waiting for better weather";
    if (w.dragons.menacing(w)) return "A dragon is about";
    return null;
  }

  update(w: World, dt: number) {
    const f = this.on;
    this.lookT -= dt;
    const look = this.lookT <= 0;
    if (look) this.lookT = 0.5;
    if (f) {
      f.t += dt;
      const bedtime = f.t >= FESTIVAL.minSeconds && (w.time >= FESTIVAL.bedtime || w.time < 12);
      if (f.t >= FESTIVAL.seconds || bedtime || (look && (w.tribe.raid || w.dragons.menacing(w)))) {
        this.end(w, f.t >= FESTIVAL.seconds || bedtime);
        return;
      }
      // lanterns + sparks over the dancing (cheap: a few particles a second)
      if (hash2(w.frame, 7, 911) < dt * 3) {
        const a = hash2(w.frame, 3, 912) * Math.PI * 2;
        const r = 40 + hash2(w.frame, 5, 913) * 90;
        w.particles.spawn(P.Star, f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.5, { z: 30 + hash2(w.frame, 9, 914) * 40, vz: 30, size: 5, max: 1.2 });
      }
      if (hash2(w.frame, 11, 915) < dt * 0.4) w.sfx("cheer", f.x, f.y, 0.45);
      return;
    }
    if (look && this.pending.length && !this.blocked(w)) this.start(w);
  }

  start(w: World) {
    const t = feastTable(w);
    this.on = { reasons: this.pending.slice(0, FESTIVAL.maxReasons), t: 0, x: t.x, y: t.y };
    this.pending = [];
    this.lastDay = w.day;
    this.held++;
    // roast from the stores goes on the feast table
    const feast = w.colony.feast;
    const room = Math.max(0, TABLE_MAX - feast.food);
    const roast = Math.min(FESTIVAL.roast, room, Math.floor(w.camp.stock.cooked ?? 0));
    if (roast > 0) {
      w.camp.stock.cooked -= roast;
      feast.food += roast;
    }
    // the dragons perform, if there's a pit and a dragon to show off
    if (!showReady(w)) startShow(w, true);
    w.purpose.morale.bump("Festival!", "🎉", FESTIVAL.during, FESTIVAL.seconds + 30);
    for (const h of w.humans) {
      if (!festivalGuest(w, h, !!h.taskId)) continue;
      // stargazing, lazing about, sitting at a fire: leave it and come to the party
      if (LEISURE.has(h.state)) go(h, "idle", h.x, h.y);
      h.think = Math.min(h.think, 0.3 + hash2(h.id, 1, 916));
    }
    w.sfx("drums", t.x, t.y, 1);
    headline(w, "🎉", `Festival! The tribe celebrates: ${this.on.reasons.map((r) => `${r.icon} ${r.why}`).join(", ")}.`, t.x, t.y, undefined, "festival");
  }

  end(w: World, finished: boolean) {
    const f = this.on;
    this.on = null;
    if (!f) return;
    if (finished) {
      w.purpose.morale.bump("A great festival", "🎊", FESTIVAL.after, FESTIVAL.afterFor);
      w.toast("🎊", "What a festival! Everyone's in high spirits.", f.x, f.y);
    } else {
      w.purpose.morale.bump("A great festival", "🎊", FESTIVAL.after / 2, FESTIVAL.afterFor / 2);
      w.toast("🎉", "The festival broke up early: danger!", f.x, f.y);
    }
    for (const h of w.humans) if (h.state === "celebrate") h.think = 0;
  }

  serialize(): FestivalSave {
    return { pending: this.pending.slice(), on: this.on ? { ...this.on, reasons: this.on.reasons.slice(), t: Math.round(this.on.t) } : null, lastDay: this.lastDay, held: this.held };
  }
  load(s: FestivalSave | undefined) {
    if (!s) return;
    this.pending = (s.pending ?? []).filter((r) => r && typeof r.why === "string").slice(0, FESTIVAL.maxReasons);
    this.on = s.on && Number.isFinite(s.on.x) && Number.isFinite(s.on.y) ? { reasons: (s.on.reasons ?? []).slice(0, FESTIVAL.maxReasons), t: s.on.t ?? 0, x: s.on.x, y: s.on.y } : null;
    this.lastDay = Number.isFinite(s.lastDay) ? s.lastDay : -99;
    this.held = s.held ?? 0;
  }
}

/** Free to come to the party? (Guards keep watch; anyone on a job or out with a chariot carries on.) */
function festivalGuest(w: World, h: Human, hasTask: boolean) {
  if (h.stranger || h.captive || h.under || h.aloft || h.chariot || h.wagon || h.riding || h.hung || h.yetiHeld || h.yetiThrall) return false;
  if (hasTask || h.order || h.state === "down" || h.state === "operate" || h.state === "heal" || h.level !== 0) return false;
  if (h.hp < 0.5 || h.bed) return false;
  if (!h.child && w.tribe.roleOf(h) === "guard") return false;
  if (w.colony.scorpions.some((s) => s.crew === h.id)) return false;
  return true;
}

/** Their place in the ring round the fire. */
export function danceSpot(f: { x: number; y: number }, id: number) {
  const a = hash2(id, 17, 917) * Math.PI * 2;
  const r = 56 + Math.floor(hash2(id, 23, 918) * 3) * 24;
  return { x: f.x + Math.cos(a) * r, y: f.y + 30 + Math.sin(a) * r * 0.5 };
}

/** A festival is on: come and dance (humans.ts think). True = handled. */
export function festivalThink(w: World, h: Human, hasTask: boolean): boolean {
  const f = w.purpose.festival.on;
  if (!f || !festivalGuest(w, h, hasTask)) return false;
  // the dragon show's audience (shows.ts) and the feast-table queue (feast.ts) have their own places
  if (w.dragons.show?.crowd.includes(h.id) || w.colony.feast.queue.includes(h.id) || w.colony.feast.server === h.id) return false;
  const spot = danceSpot(f, h.id);
  if (Math.hypot(h.x - spot.x, h.y - spot.y) > 16) {
    if (h.state !== "walk" || Math.hypot(h.tx - spot.x, h.ty - spot.y) > 8) go(h, "walk", spot.x, spot.y);
    return true;
  }
  h.dir = f.x >= h.x ? 1 : -1;
  // a cup of wine now and then (like vineyard.ts maybeDrink, but on hashed dice), otherwise dance
  if (!h.child && (w.camp.stock.wine ?? 0) >= 1 && (h.drankAt ?? -999) < w.elapsed - 120 && hash2(h.id, Math.floor(w.elapsed / 4), 921) < 0.2) {
    w.camp.stock.wine -= 1;
    h.drankAt = w.elapsed;
    h.energy = Math.min(1, h.energy + 0.25);
    say(h, "To the tribe! 🍷", 2.4);
    go(h, "idle", h.x, h.y);
    return true;
  }
  go(h, "celebrate", h.x, h.y);
  if (hash2(h.id, Math.floor(w.elapsed), 919) < 0.25) say(h, LINES[Math.floor(hash2(h.id, Math.floor(w.elapsed), 920) * LINES.length)], 2);
  return true;
}
