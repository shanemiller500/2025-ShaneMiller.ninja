/* ------------------------------------------------------------------ */
/*  The Yeti clan's giant lookout towers.                              */
/*                                                                     */
/*   • Once their castle is well up (a third built), the clan raises   */
/*     LOOKOUT TOWERS out in front of it, facing the Lava Kingdom: tall */
/*     towers of stone and blue ice, one after another (TOWERS).        */
/*   • A Yeti of the clan keeps watch on top of each one. It sees a     */
/*     long way (LOOK_R): Lava Monsters coming (a fire march, a road    */
/*     crew), or their siege engines going up. Then it BLOWS THE WAR    */
/*     HORN: the whole clan wakes, and goes for them.                   */
/*   • The Lava Monsters' giant lava spears + lava boulders knock the   */
/*     towers about (hitYetiTower): too much, and one comes down, its   */
/*     lookout with it. The clan raises it again, and mends the rest.   */
/*  Saved: how far each tower's built (a "yetiTowers:…" flag). The      */
/*  lookouts are picked again on a load. No world dice.                */
/* ------------------------------------------------------------------ */
import { emote, setState } from "./dinos";
import { isLavaFolk } from "./lavaFolk";
import { P } from "./particles";
import { snowGround } from "./snowBeasts";
import type { Dino } from "./types";
import type { World } from "./world";
import { castleSite, clanInfo, clanYetis, inClan, isSentry } from "./yetiClan";

/** How many towers the clan raises, how far out from the castle (px), and how long each takes to build (s). */
export const TOWERS = 3;
export const TOWER_OUT = 380;
export const TOWER_BUILD = 150;
/** The lookout's platform stands this high (px): the lookout is drawn up there. */
export const TOWER_TOP = 214;
/** How far a lookout sees (px), and how long before it blows again for the same danger (s). */
export const LOOK_R = 1250;
export const HORN_AGAIN = 30;
/** The castle must be this far up before the towers start. */
export const TOWERS_AFTER = 0.3;
/** Mending a second (of its strength) while the clan holds it. */
const MEND = 0.006;
/** The clan answers the horn this far round the castle (px). */
const RALLY_R = 1700;

export interface YetiTower {
  x: number;
  y: number;
  built: number;
  hp: number;
  hitT: number;
  /** its lookout (dino id, 0 = none) */
  lookout: number;
  /** when the horn last blew */
  hornT: number;
}
interface State {
  towers: YetiTower[] | null;
  acc: number;
  flag: string;
  toastT: number;
}
const states = new WeakMap<World, State>();
const stateOf = (w: World) => {
  let s = states.get(w);
  if (!s) states.set(w, (s = { towers: null, acc: 0, flag: "", toastT: -1e9 }));
  return s;
};

/** The towers there are (for the art + the tests). */
export const yetiTowers = (w: World): readonly YetiTower[] => states.get(w)?.towers ?? [];

/** Where they go: out in front of the castle, toward the volcano, on snow the Yetis can stand on. */
function plan(w: World): YetiTower[] {
  const s = castleSite(w);
  if (!s) return [];
  const v = w.fireMountain;
  const a0 = Math.atan2(v.y - s.y, v.x - s.x);
  const out: YetiTower[] = [];
  for (const da of [0, -0.75, 0.75, -1.3, 1.3]) {
    if (out.length >= TOWERS) break;
    for (let r = TOWER_OUT; r <= TOWER_OUT + 240; r += 20) {
      const x = s.x + Math.cos(a0 + da) * r;
      const y = s.y + 40 + Math.sin(a0 + da) * r * 0.8;
      if (!snowGround(w, x, y) || !w.nav.passable("dino", x, y) || !w.nav.passable("dino", x, y + 16)) continue;
      if (out.some((t) => Math.hypot(t.x - x, t.y - y) < 220)) continue;
      out.push({ x, y, built: 0, hp: 1, hitT: -99, lookout: 0, hornT: -1e9 });
      break;
    }
  }
  return out;
}

function load(w: World, s: State) {
  s.towers = plan(w);
  for (const f of Array.from(w.flags)) {
    if (!f.startsWith("yetiTowers:")) continue;
    s.flag = f;
    f.slice(11).split(":").forEach((b, i) => {
      const t = s.towers![i];
      if (t) t.built = Math.max(0, Math.min(1, Number(b) / 1000 || 0));
    });
  }
}
function save(w: World, s: State) {
  const f = `yetiTowers:${s.towers!.map((t) => Math.round(t.built * 1000)).join(":")}`;
  if (f === s.flag) return;
  if (s.flag) w.flags.delete(s.flag);
  w.flags.add(f);
  s.flag = f;
}

const up = (t: YetiTower) => t.built >= 1 && t.hp > 0;
/** The tower this Yeti keeps watch on (or null). */
export function towerOf(w: World, d: Dino): YetiTower | null {
  return yetiTowers(w).find((t) => t.lookout === d.id && up(t)) ?? null;
}
/** For the art: how high to draw a lookout standing at its post (0 = it isn't up there). */
export function lookoutLift(w: World, d: Dino): number {
  const t = d.species === "yeti" ? towerOf(w, d) : null;
  return t && Math.hypot(d.x - t.x, d.y - (t.y + 6)) < 14 ? TOWER_TOP : 0;
}
/** For the art: how far through blowing the horn this tower's lookout is (1 just now … 0). */
export const hornOf = (w: World, t: YetiTower) => Math.max(0, 1 - (w.elapsed - t.hornT) / 3);

/** Twice a second (from clanTick): the towers rise + mend, lookouts are posted, they watch and blow the horn. */
export function yetiTowersTick(w: World, dt: number) {
  const s = stateOf(w);
  s.acc += dt;
  if (s.acc < 0.5) return;
  const step = s.acc;
  s.acc = 0;
  const info = clanInfo(w);
  if (!s.towers) {
    if (!castleSite(w)) return;
    load(w, s);
  }
  const towers = s.towers!;
  if (!towers.length) return;
  // the clan raises them, one at a time, once its castle is well up; and mends them
  if (info.formed && info.built >= TOWERS_AFTER) {
    const next = towers.find((t) => t.built < 1);
    if (next) {
      const was = next.built;
      next.built = Math.min(1, next.built + step / TOWER_BUILD);
      if (w.inView(next.x, next.y, 200) && Math.floor(w.elapsed) % 2 === 0) w.particles.burst(P.Poof, next.x, next.y - TOWER_TOP * next.built, 4, 40, { size: 10, max: 0.8, color: "rgba(240,248,255,0.85)" });
      if (was < 1 && next.built >= 1) {
        next.hp = 1;
        if (!w.flags.has("yetiTower")) {
          w.flags.add("yetiTower");
          w.toast("🗼", "The Yeti clan has raised a giant LOOKOUT TOWER of stone and ice! A Yeti keeps watch on top: when it sees Lava Monsters coming it blows the WAR HORN, and the whole clan comes out to fight.", next.x, next.y);
        }
      }
    }
    for (const t of towers) if (t.built >= 1) t.hp = Math.min(1, t.hp + step * MEND);
  }
  save(w, s);
  // lookouts: a clan Yeti up each tower that stands (not a sentry; it keeps its post till it's gone)
  const clan = clanYetis(w);
  for (const t of towers) {
    const cur = t.lookout ? w.dinoById(t.lookout) : null;
    if (!up(t) || !cur || !inClan(w, cur)) t.lookout = 0;
  }
  for (const t of towers) {
    if (!up(t) || t.lookout) continue;
    const pick = clan.filter((d) => !isSentry(w, d) && !towers.some((o) => o.lookout === d.id)).sort((a, b) => b.id - a.id)[0];
    if (pick) t.lookout = pick.id;
  }
  // the watch
  for (const t of towers) {
    const d = t.lookout ? w.dinoById(t.lookout) : null;
    if (!d || lookoutLift(w, d) <= 0) continue;
    if (w.elapsed - t.hornT < HORN_AGAIN) continue;
    const foe = dangerNear(w, t.x, t.y);
    if (foe) horn(w, s, t, d, foe);
  }
}

/** The nearest danger a lookout on this tower can see: a Lava Monster, or a lava siege engine going up. */
function dangerNear(w: World, x: number, y: number): { x: number; y: number; id: number } | null {
  let best: { x: number; y: number; id: number } | null = null;
  let bd = LOOK_R;
  for (const o of w.dinos) {
    if (!isLavaFolk(o) || o.health <= 0 || o.under || Math.abs(o.x - x) > bd) continue;
    const d = Math.hypot(o.x - x, o.y - y);
    if (d < bd) {
      bd = d;
      best = { x: o.x, y: o.y, id: o.id };
    }
  }
  return best;
}

/** The war horn: the clan wakes and goes for the Lava Monsters it sighted. */
function horn(w: World, s: State, t: YetiTower, d: Dino, foe: { x: number; y: number; id: number }) {
  t.hornT = w.elapsed;
  d.dir = foe.x > d.x ? 1 : -1;
  emote(d, "📯", 3);
  w.sfx("honk", t.x, t.y - TOWER_TOP, 1.3, 0.35);
  w.sfx("drums", t.x, t.y, 0.6, 0.8);
  w.particles.burst(P.Ring, t.x, t.y, 3, 30, { z: TOWER_TOP + 40, size: 30, max: 1.2, color: "rgba(200,230,255,0.7)" });
  const site = castleSite(w);
  for (const y of clanYetis(w)) {
    if (y === d || yetiTowers(w).some((o) => o.lookout === y.id)) continue;
    if (site && Math.hypot(y.x - site.x, y.y - site.y) > RALLY_R) continue;
    // (up out of its sleep, and at them)
    const target = nearestLava(w, y.x, y.y) ?? w.dinoById(foe.id);
    if (!target) continue;
    y.targetId = target.id;
    y.think = 0;
    if (y.state !== "chase" && y.state !== "roar") setState(y, "roar", y.x, y.y);
    y.dir = target.x > y.x ? 1 : -1;
  }
  if (!w.flags.has("yetiHorn") || w.elapsed - s.toastT > 90) {
    s.toastT = w.elapsed;
    const first = !w.flags.has("yetiHorn");
    w.flags.add("yetiHorn");
    w.toast("📯", first ? "A Yeti lookout has blown the WAR HORN from its tower: Lava Monsters are coming! The whole Yeti clan is pouring out of the castle to meet them." : "The Yeti war horn! Lava Monsters sighted: the clan goes out to fight.", t.x, t.y);
  }
}

function nearestLava(w: World, x: number, y: number): Dino | null {
  let best: Dino | null = null;
  let bd = 1500;
  for (const o of w.dinos) {
    if (!isLavaFolk(o) || o.health <= 0 || o.under || Math.abs(o.x - x) > bd) continue;
    const d = Math.hypot(o.x - x, o.y - y);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

/**
 * A lookout's part (from yetiThink, after eating + fighting): up its tower and keep watch. True = handled.
 */
export function lookoutThink(w: World, d: Dino): boolean {
  const t = towerOf(w, d);
  if (!t) return false;
  const x = t.x;
  const y = t.y + 6;
  if (Math.hypot(d.x - x, d.y - y) > 4) {
    if (Math.hypot(d.x - x, d.y - y) < 14) {
      // (the last step up the ladder)
      d.x = x;
      d.y = y;
    } else {
      if (d.state !== "wander" || Math.hypot(d.tx - x, d.ty - y) > 4) setState(d, "wander", x, y);
      return true;
    }
  }
  if (d.state !== "idle") setState(d, "idle", d.x, d.y);
  // it looks out toward the volcano
  d.dir = w.fireMountain.x > d.x ? 1 : -1;
  return true;
}

/** Lava spears + lava boulders hit the towers (lavaRoads.ts): every tower within r of (x, y) takes amt. */
export function hitYetiTower(w: World, x: number, y: number, r: number, amt: number): boolean {
  let any = false;
  for (const t of yetiTowers(w)) {
    if (t.built <= 0 || t.hp <= 0 || Math.hypot(t.x - x, t.y - y) > r) continue;
    any = true;
    t.hp = Math.max(0, t.hp - amt);
    t.hitT = w.elapsed;
    w.particles.burst(P.Rock, t.x, t.y, 8, 80, { z: TOWER_TOP * 0.6, vz: 60, g: 240, size: 4, max: 0.9, color: "#8d9298" });
    w.particles.burst(P.Steam, t.x, t.y, 6, 50, { z: TOWER_TOP * 0.6, vz: 40, size: 14, max: 1.2, color: "rgba(235,240,245,0.75)" });
    if (t.hp > 0) continue;
    // it comes down, its lookout with it
    const d = t.lookout ? w.dinoById(t.lookout) : null;
    if (d) {
      d.health = Math.max(0.05, d.health - 0.35);
      emote(d, "😵", 2);
    }
    t.lookout = 0;
    t.built = 0;
    t.hp = 1;
    w.sfx("timber", t.x, t.y, 1.2, 0.6);
    w.sfx("crack", t.x, t.y, 1, 0.5);
    w.particles.burst(P.Rock, t.x, t.y, 24, 140, { z: 60, vz: 80, g: 260, size: 5, max: 1.2, color: "#6c7178" });
    w.particles.burst(P.Poof, t.x, t.y, 16, 90, { size: 18, max: 1.6, color: "rgba(240,248,255,0.85)" });
    if (!w.flags.has("yetiTowerFell")) {
      w.flags.add("yetiTowerFell");
      w.toast("💥", "A Yeti lookout tower has come crashing down under the Lava Kingdom's fire, its lookout with it! The clan will raise it again.", t.x, t.y);
    }
  }
  return any;
}

/** Tests: every tower up now. */
export function towersNow(w: World) {
  const s = stateOf(w);
  if (!s.towers) load(w, s);
  for (const t of s.towers!) {
    t.built = 1;
    t.hp = 1;
  }
}
