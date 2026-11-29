/* ------------------------------------------------------------------ */
/*  Lookouts. A tower set as a lookout post (Tower.watch) gets a       */
/*  crow's nest on top, and the first guard sent to it keeps watch     */
/*  from up there. A lookout sees much further than anyone on the      */
/*  ground: raiders, Neanderthals and dragons a long way out, big      */
/*  predators closer in. When one shows, the lookout blows the horn:   */
/*  the wall guards turn to face it, guards asleep off-shift wake,     */
/*  and everyone in its path heads for cover before it's on them.      */
/*                                                                     */
/*  Nothing here is saved (only the tower's watch flag is). No dice:   */
/*  the world's rng is untouched, so seeded games play out the same.   */
/* ------------------------------------------------------------------ */
import { sp } from "../data/species";
import { sizeOf } from "./dinos";
import { say } from "./humans";
import { TOWER_STAGES } from "./build";
import type { Human, Tower } from "./types";
import type { World } from "./world";

/** How far a lookout sees raiders, Neanderthals and dragons (px); big predators only this close. */
export const LOOKOUT_R = 1100;
const PREDATOR_R = 650;
/** An alarm lasts this long after the last sighting (s); the horn sounds again for the same foe after this. */
const ALARM_FOR = 14;
const HORN_AGAIN = 45;

export type AlarmKind = "raid" | "dragon" | "predator";
export interface LookoutAlarm {
  x: number;
  y: number;
  /** how far round it people head for cover (px) */
  r: number;
  kind: AlarmKind;
  until: number;
  /** the tower that sounded it */
  tower: number;
}

interface State {
  acc: number;
  /** tower id → its lookout (a human id) */
  watchers: Map<number, number>;
  alarm: LookoutAlarm | null;
  /** foe id → when the horn last went for it */
  horned: Map<number, number>;
  toastAt: number;
}
const states = new WeakMap<World, State>();
function stateOf(w: World): State {
  let s = states.get(w);
  if (!s) states.set(w, (s = { acc: 0, watchers: new Map(), alarm: null, horned: new Map(), toastAt: -1e9 }));
  return s;
}

/** A finished tower that's a lookout post. */
export const isLookoutTower = (t: Tower) => !!t.watch && t.stage >= TOWER_STAGES.length && t.hp > 0;

/** This person is a tower's lookout, up in its crow's nest (they stand higher: humans.ts). */
export function isLookout(w: World, h: Human) {
  const s = states.get(w);
  if (!s || !s.watchers.size || h.level !== 1) return false;
  for (const [tid, hid] of Array.from(s.watchers)) {
    if (hid !== h.id) continue;
    const t = w.tribe.towers.find((x) => x.id === tid);
    return !!t && Math.abs(h.x - t.x) < 30 && Math.abs(h.y - (t.y - 18)) < 30;
  }
  return false;
}

/** The lookout keeping watch on this tower right now (null = nobody up there). */
export function lookoutOf(w: World, t: Tower): Human | null {
  const id = states.get(w)?.watchers.get(t.id);
  return id ? w.humans.find((h) => h.id === id) ?? null : null;
}

/** The horn has gone: where the danger is, and how far round people take cover (null = all quiet). */
export function lookoutAlert(w: World): LookoutAlarm | null {
  const a = states.get(w)?.alarm;
  return a && a.until > w.elapsed ? a : null;
}

/** Which way something is from a point, as a lookout would call it. */
function compass(dx: number, dy: number) {
  const a = Math.atan2(dy, dx);
  const names = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];
  return names[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

/** Every half second: each lookout post's guard looks out, and sounds the horn for anything coming. */
export function lookoutTick(w: World, dt: number) {
  const s = stateOf(w);
  s.acc += dt;
  if (s.acc < 0.5) return;
  s.acc = 0;
  const posts = w.tribe.towers.filter(isLookoutTower);
  s.watchers.clear();
  if (!posts.length) {
    if (s.alarm && s.alarm.until <= w.elapsed) s.alarm = null;
    return;
  }
  const taken = new Set<number>();
  for (const t of posts) {
    // the lookout: a guard (or someone ordered to guard) standing up on this tower
    const up = w.humans.filter((h) => h.level === 1 && h.state !== "down" && !h.child && !taken.has(h.id)
      && Math.abs(h.x - t.x) < 40 && Math.abs(h.y - (t.y - 18)) < 40
      && (w.tribe.roleOf(h) === "guard" || h.order?.kind === "guard"))
      .sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y + 18) - Math.hypot(b.x - t.x, b.y - t.y + 18) || a.id - b.id);
    const h = up[0];
    if (!h) continue;
    taken.add(h.id);
    s.watchers.set(t.id, h.id);
    // they see less in the dark
    const sight = w.daylight < 0.25 ? 0.7 : 1;
    const ox = t.x;
    const oy = t.y - 18;
    let foe: { id: number; x: number; y: number; kind: AlarmKind; name: string } | null = null;
    let bd = Infinity;
    const offer = (id: number, x: number, y: number, r: number, kind: AlarmKind, name: string) => {
      const d = Math.hypot(x - ox, y - oy);
      if (d < r * sight && d < bd) {
        bd = d;
        foe = { id, x, y, kind, name };
      }
    };
    for (const d of w.dinos) {
      if (d.owner || d.health <= 0 || d.state === "carried" || w.diplomacy.protectedDino(d)) continue;
      if (d.raider) {
        offer(d.id, d.x, d.y, LOOKOUT_R, "raid", `raiding ${sp(d.species).name}s`);
        continue;
      }
      const def = sp(d.species);
      if (def.diet === "herbivore" || def.move !== "walk" || d.state === "sleep" || sizeOf(d) <= 30) continue;
      offer(d.id, d.x, d.y, PREDATOR_R, "predator", `a ${def.name}`);
    }
    for (const b of w.rivals.brutes) if (b.hp > 0 && w.rivals.hostile(w, b) && b.state !== "flee" && b.state !== "home") offer(b.id, b.x, b.y, LOOKOUT_R, "raid", "Neanderthals");
    for (const dr of w.dragons.list) if (w.diplomacy.hostileDragon(dr) && dr.state !== "leave" && dr.state !== "flee") offer(dr.id, dr.x, dr.y, LOOKOUT_R * 1.2, "dragon", "a dragon");
    const f = foe as { id: number; x: number; y: number; kind: AlarmKind; name: string } | null;
    if (!f) continue;
    // keep the alarm up while it's in sight (the nearest sighting wins)
    const r = f.kind === "predator" ? 520 : 900;
    if (!s.alarm || s.alarm.until <= w.elapsed || s.alarm.tower === t.id || Math.hypot(f.x - ox, f.y - oy) < Math.hypot(s.alarm.x - ox, s.alarm.y - oy)) {
      s.alarm = { x: f.x, y: f.y, r, kind: f.kind, until: w.elapsed + ALARM_FOR, tower: t.id };
    }
    h.dir = f.x > h.x ? 1 : -1;
    if (w.elapsed - (s.horned.get(f.id) ?? -1e9) < HORN_AGAIN) continue;
    s.horned.set(f.id, w.elapsed);
    // the horn
    const where = compass(f.x - ox, f.y - oy);
    say(h, f.kind === "dragon" ? `DRAGON! ${where}!` : f.kind === "raid" ? `To arms! ${where}!` : `Beast, ${where}!`, 3);
    w.sfx("honk", t.x, t.y - 120, 1, 0.5);
    w.sfx("drums", t.x, t.y, 0.5);
    // guards asleep off-shift wake up; everyone near the danger thinks again right now
    for (const o of w.humans) {
      if (o.stranger) continue;
      if (w.tribe.roleOf(o) === "guard" && o.state === "sleep") o.think = 0;
      else if (Math.hypot(o.x - f.x, o.y - f.y) < r + 200) o.think = 0;
    }
    if (w.elapsed - s.toastAt > 30 || !w.flags.has("lookoutHorn")) {
      s.toastAt = w.elapsed;
      const first = !w.flags.has("lookoutHorn");
      w.flags.add("lookoutHorn");
      w.toast("📯", `${h.name} on the lookout tower spotted ${f.name} to the ${where} and blew the horn!${first ? " The guards on the wall turn to face it and everyone in its path heads for cover early." : ""}`, f.x, f.y);
    }
  }
  if (s.alarm && s.alarm.until <= w.elapsed) s.alarm = null;
  // forget old horn calls
  if (s.horned.size > 64) for (const [id, at] of Array.from(s.horned)) if (w.elapsed - at > HORN_AGAIN) s.horned.delete(id);
}
