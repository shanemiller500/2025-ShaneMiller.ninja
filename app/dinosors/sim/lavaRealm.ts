/* ------------------------------------------------------------------ */
/*  Inside the Lava Kingdom (the kingdom: lavaKingdom.ts; its king:    */
/*  lavaKing.ts). Within the castle ring the subjects build their      */
/*  realm, all lava and fire, one piece after another:                 */
/*   • the LAVA FORGE: a basalt furnace roaring at the mouth, molten   */
/*     rock poured from a crucible into moulds, a smith at the anvil;  */
/*   • the FIRE FOUNTAIN: lava leaping in arcs from a tiered spout     */
/*     into a glowing basin (a Lava Monster that stands by it warms    */
/*     right up and heals);                                           */
/*   • the ROYAL WAY: an avenue of obsidian pillars crowned with fire  */
/*     from the castle gate to the throne (anything they hate that     */
/*     walks between them catches fire);                               */
/*   • the EMBER GARDEN: fire flowers swaying in black ash, a little   */
/*     lava pond, obsidian crystals (they stroll in it);              */
/*   • the TEMPLE OF THE VOLCANO: a stepped obsidian pyramid, lava     */
/*     falls pouring down its stairs, an eternal flame on top (when    */
/*     the volcano erupts they go and worship at it);                 */
/*   • the KING'S STATUE: the Lava King in obsidian, sword raised,     */
/*     his crown and blade real fire.                                  */
/*  A few of the subjects build it (REALM_CREW at a time, each keeping */
/*  its job; the rest go about their business). If it falls it stands, */
/*  but cold: the fires go out.                                        */
/*                                                                     */
/*  Saved: how far it's got (a world flag, like the castle's). No dice */
/*  are rolled: where everything goes comes from the terrain, who does */
/*  what from ids + the clock.                                         */
/* ------------------------------------------------------------------ */
import { kingdomSeat } from "./kingdomSeat";
import { emote, setState, sizeOf } from "./dinos";
import { heatOf, inTub, isLavaFolk, lavaTub, lavaWalkable, okBrute, okDino, okHuman, onCone, setAflame } from "./lavaFolk";
import { CASTLE_RX, CASTLE_RY, kingdomAt, lavaCastles, lavaKingdoms, realmOf } from "./lavaKingdom";
import { P } from "./particles";
import type { Dino } from "./types";
import type { World } from "./world";

export type RealmKind = "forge" | "fountain" | "pillar" | "garden" | "temple" | "statue"
  // …and once those stand they keep going: more wonders wherever there's room, then making it all grander
  | "lavafall" | "spire" | "firewheel" | "cauldron" | "trophy" | "upgrade";
export interface RealmPiece {
  kind: RealmKind;
  x: number;
  y: number;
  /** work it takes (worker-seconds × BUILD) */
  work: number;
  /** work done before this piece starts */
  start: number;
  /** an upgrade: the piece it makes grander */
  of?: number;
}
export interface LavaRealm {
  vi: number;
  pieces: RealmPiece[];
  /** work done so far (saved) */
  done: number;
  total: number;
  lit: boolean;
  flag: string;
}

/** How much each building takes (a pillar is quick, the temple is big). */
const WORK: Record<RealmKind, number> = {
  forge: 1, fountain: 1, pillar: 0.25, garden: 0.6, temple: 2, statue: 1.2,
  lavafall: 1.2, spire: 0.9, firewheel: 1.1, cauldron: 0.8, trophy: 0.7, upgrade: 0.6,
};
/** The wonders they go on to build (in turn, round and round, wherever there's room). */
const EXTRAS: RealmKind[] = ["lavafall", "spire", "firewheel", "cauldron", "trophy"];
/** Their size (px radius) for finding room. */
const ROOM: Partial<Record<RealmKind, number>> = { lavafall: 52, spire: 30, firewheel: 50, cauldron: 40, trophy: 36 };
/** How many times over they make each building grander (each round a little bigger, more fire). */
export const UPGRADES = 3;
/** Pools of lava a Lava Monster warms + heals in: the fountain, the lava fall, the cauldron. */
const WARMS: RealmKind[] = ["fountain", "lavafall", "cauldron"];
/** The Yeti trophy: Yetis this close are terrified of it (px). */
const TROPHY_R = 280;
/** Work one subject does a second (with CREW at it, the whole realm takes ~6 minutes). */
export const BUILD = 0.006;
const CREW = 4;
/** Not the whole kingdom at once: at most this many on the piece going up (each keeps its job till it's done). */
export const REALM_CREW = 3;
/** A builder that hasn't been back at its job this long (s) gives up its place. */
const CREW_STALE = 12;
const crews = new WeakMap<LavaRealm, Map<number, number>>();

/** Is it one of the few on the realm's building crew (taking a free place if there is one)? */
function onCrew(w: World, r: LavaRealm, d: Dino) {
  let crew = crews.get(r);
  if (!crew) crews.set(r, (crew = new Map()));
  crew.forEach((at, id) => {
    const o = w.dinoById(id);
    if (!o || !isLavaFolk(o) || o.lavaKing || w.elapsed - at > CREW_STALE) crew!.delete(id);
  });
  if (!crew.has(d.id) && crew.size >= REALM_CREW) return false;
  crew.set(d.id, w.elapsed);
  return true;
}
/** The castle's middle sits this far below the crater (as in lavaKingdom.ts). */
const RING_DY = 30;
/** The fountain warms (heat a second) + heals Lava Monsters this close (px). */
const FOUNTAIN_R = 170;
/** The Royal Way's pillars set what they hate alight this close (px), at most this often each. */
const PILLAR_R = 38;
const PILLAR_CD = 3;

const realms = new WeakMap<World, LavaRealm[]>();
const burnt = new WeakMap<object, number>();

/** The realms there are (for the art + tests). */
export const lavaRealms = (w: World): readonly LavaRealm[] => realms.get(w) ?? [];

/** How far this piece is built (0..1). */
export function realmBuilt(r: LavaRealm, i: number) {
  const p = r.pieces[i];
  return Math.max(0, Math.min(1, (r.done - p.start) / p.work));
}

/** The piece going up right now (or null: all done). */
export function realmSite(r: LavaRealm): { piece: RealmPiece; i: number } | null {
  for (let i = 0; i < r.pieces.length; i++) if (realmBuilt(r, i) < 1) return { piece: r.pieces[i], i };
  return null;
}

/** How grand a piece is: 1 + the upgrades on it that are done. */
export function realmLevel(r: LavaRealm, i: number) {
  let n = 1;
  for (let j = i + 1; j < r.pieces.length; j++) if (r.pieces[j].of === i && realmBuilt(r, j) >= 1) n++;
  return n;
}
/** Finished pieces of these kinds (with their index). */
const finishedAll = (r: LavaRealm, kinds: RealmKind[]) => r.pieces.map((p, i) => ({ p, i })).filter(({ p, i }) => kinds.includes(p.kind) && realmBuilt(r, i) >= 1);

/** A finished piece of this kind (the first). */
const finished = (r: LavaRealm, kind: RealmKind) => r.pieces.find((p, i) => p.kind === kind && realmBuilt(r, i) >= 1) ?? null;

/** Where it all goes, inside the castle ring: off the cone, out of the hot tub, clear of the walls + the throne + each other. */
function plan(w: World, v: { x: number; y: number }, throne: { x: number; y: number }, vi: number): RealmPiece[] {
  // (inside the castle ring, round the kingdom's seat: kingdomSeat.ts)
  const seat = kingdomSeat(w, vi);
  const C = { x: seat.x, y: seat.y + RING_DY };
  const tub = vi === 0 ? lavaTub(w) : null;
  const walls = lavaCastles(w).find((c) => c.vi === vi)?.pieces ?? [];
  const taken: { x: number; y: number; r: number }[] = [{ x: throne.x, y: throne.y, r: 150 }];
  if (tub) taken.push({ x: tub.x, y: tub.y, r: Math.max(tub.rx, tub.ry) + 60 });
  const ok = (x: number, y: number, r: number) =>
    lavaWalkable(w, x, y) && lavaWalkable(w, x - r * 0.5, y) && lavaWalkable(w, x + r * 0.5, y) && !onCone(w, x, y) && !onCone(w, x, y - r * 0.4) && !inTub(w, x, y) &&
    walls.every((p) => Math.hypot(p.x - x, p.y - y) > 70) && taken.every((t) => Math.hypot(t.x - x, t.y - y) > t.r + r);
  const out: RealmPiece[] = [];
  const put = (kind: RealmKind, x: number, y: number, r: number) => {
    out.push({ kind, x, y, work: WORK[kind], start: 0 });
    taken.push({ x, y, r });
  };
  /** The best free spot for a building of radius r: round the ring, from the south (near the gate) round. */
  const spot = (r: number) => {
    for (const f of [0.6, 0.48, 0.72, 0.84, 0.95]) {
      for (let k = 0; k < 28; k++) {
        const a = Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * ((Math.PI * 2) / 28);
        const x = C.x + Math.cos(a) * CASTLE_RX * f;
        const y = C.y + Math.sin(a) * CASTLE_RY * f;
        if (ok(x, y, r)) return { x, y };
      }
    }
    return null;
  };
  const forge = spot(80);
  if (forge) put("forge", forge.x, forge.y, 80);
  const fountain = spot(70);
  if (fountain) put("fountain", fountain.x, fountain.y, 70);
  // the Royal Way: pairs of fire pillars leading up to the throne, along whichever way across the
  // courtyard has room for the longest avenue (inside the walls)
  const inRing = (x: number, y: number) => ((x - C.x) / CASTLE_RX) ** 2 + ((y - C.y) / CASTLE_RY) ** 2 < 0.95;
  const pillarOk = (x: number, y: number) =>
    inRing(x, y) && lavaWalkable(w, x, y) && !onCone(w, x, y) && !inTub(w, x, y) && (!tub || Math.hypot(x - tub.x, y - tub.y) > Math.max(tub.rx, tub.ry) + 24) && walls.every((p) => Math.hypot(p.x - x, p.y - y) > 40) && out.every((p) => Math.hypot(p.x - x, p.y - y) > 70);
  const avenue = (a: number) => {
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const got: { x: number; y: number }[] = [];
    let gap = 0;
    for (let s = 80; s <= 560 && gap < 2; s += 80) {
      const pair = [-1, 1].map((side) => ({ x: throne.x + ux * s - uy * 46 * side, y: throne.y + 30 + uy * s + ux * 46 * side }));
      // (a pair at a time; the avenue ends where two in a row are blocked)
      if (!pair.every((p) => pillarOk(p.x, p.y) && got.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 60))) {
        gap++;
        continue;
      }
      gap = 0;
      got.push(...pair);
    }
    return got;
  };
  let way: { x: number; y: number }[] = [];
  for (let k = 0; k < 16; k++) {
    const got = avenue(Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8));
    if (got.length > way.length) way = got;
  }
  for (const p of way) {
    out.push({ kind: "pillar", x: p.x, y: p.y, work: WORK.pillar, start: 0 });
    taken.push({ x: p.x, y: p.y, r: 26 });
  }
  const garden = spot(75);
  if (garden) put("garden", garden.x, garden.y, 75);
  const temple = spot(115);
  if (temple) put("temple", temple.x, temple.y, 115);
  const statue = spot(55);
  if (statue) put("statue", statue.x, statue.y, 55);
  // then wonder after wonder, wherever there's still room (a finer search than for the big ones)
  for (let n = 0, miss = 0; n < 40 && miss < EXTRAS.length; n++) {
    const kind = EXTRAS[n % EXTRAS.length];
    const r = ROOM[kind] ?? 50;
    let at: { x: number; y: number } | null = null;
    for (let f = 0.46; f <= 0.94 && !at; f += 0.06) {
      for (let k = 0; k < 40 && !at; k++) {
        const a = Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * ((Math.PI * 2) / 40);
        const x = C.x + Math.cos(a) * CASTLE_RX * f;
        const y = C.y + Math.sin(a) * CASTLE_RY * f;
        if (ok(x, y, r)) at = { x, y };
      }
    }
    if (!at) {
      miss++;
      continue;
    }
    miss = 0;
    put(kind, at.x, at.y, r);
  }
  // …and fire pillars all the way round the volcano, between its cone and the walls: a ring of fire
  for (const f of [0.8, 0.66]) {
    let last: { x: number; y: number } | null = null;
    for (let k = 0; k < 64; k++) {
      const a = Math.PI / 2 + (k / 64) * Math.PI * 2;
      const x = C.x + Math.cos(a) * CASTLE_RX * f;
      const y = C.y + Math.sin(a) * CASTLE_RY * f;
      if (last && Math.hypot(last.x - x, last.y - y) < 120) continue;
      if (!pillarOk(x, y) || !taken.every((t) => Math.hypot(t.x - x, t.y - y) > t.r + 30)) continue;
      out.push({ kind: "pillar", x, y, work: WORK.pillar, start: 0 });
      taken.push({ x, y, r: 26 });
      last = { x, y };
    }
  }
  // and then, round after round, making every building grander (bigger, more gold, more fire)
  const base = out.length;
  for (let round = 0; round < UPGRADES; round++) {
    for (let i = 0; i < base; i++) {
      const p = out[i];
      if (p.kind === "pillar") continue;
      out.push({ kind: "upgrade", x: p.x, y: p.y, work: WORK.upgrade * (1 + round * 0.5) * Math.max(0.6, WORK[p.kind]), start: 0, of: i });
    }
  }
  let acc = 0;
  for (const p of out) {
    p.start = acc;
    acc += p.work;
  }
  return out;
}

/** Its saved progress (a "lavaRealm:<vi>:<work done × 1000>" flag). */
function saved(w: World, vi: number) {
  const pre = `lavaRealm:${vi}:`;
  for (const f of Array.from(w.flags)) if (f.startsWith(pre)) return { done: Number(f.slice(pre.length)) / 1000 || 0, flag: f };
  return null;
}
function save(w: World, r: LavaRealm) {
  const flag = `lavaRealm:${r.vi}:${Math.floor(r.done * 1000)}`;
  if (flag === r.flag) return;
  if (r.flag) w.flags.delete(r.flag);
  w.flags.add(flag);
  r.flag = flag;
}

const NAMES: Record<RealmKind, [string, string]> = {
  forge: ["⚒️", "The Lava Kingdom has built a LAVA FORGE: a basalt furnace roaring with fire, molten rock poured into moulds, and a smith at the anvil hammering out obsidian."],
  fountain: ["⛲", "A FIRE FOUNTAIN in the Lava Kingdom: lava leaps in arcs into a glowing basin. Any Lava Monster that stands by it warms right up and heals."],
  pillar: ["🔥", "The ROYAL WAY is lit: an avenue of fire pillars from the castle gate to the Lava King's throne. Anything they hate that walks between them catches fire!"],
  garden: ["🌺", "The Lava Kingdom has planted an EMBER GARDEN: fire flowers swaying in black ash round a little lava pond."],
  temple: ["🛕", "The TEMPLE OF THE VOLCANO is finished: a stepped obsidian pyramid with lava falls pouring down its stairs and an eternal flame on top. When the volcano erupts, they'll all go and worship at it."],
  statue: ["🗿", "A great obsidian STATUE OF THE LAVA KING now stands in his kingdom, sword raised, his crown and blade real fire."],
  lavafall: ["🌋", "The Lava Kingdom has built a LAVA FALL: lava pouring off a basalt arch into a steaming pool. They bathe in it to warm up and heal."],
  spire: ["🗼", "An OBSIDIAN SPIRE in the Lava Kingdom: a tower of black glass crystal, molten light pulsing up through it, fire on its tip."],
  firewheel: ["🎡", "The Lava Monsters have built a FIRE WHEEL: a great wheel of obsidian spokes with fire on every rim, turning and roaring. They gather to cheer at it."],
  cauldron: ["🍲", "A GREAT CAULDRON of bubbling lava in the Lava Kingdom: they gather round it for a hot soak and a feast of molten rock."],
  trophy: ["💀", "The Lava Kingdom has raised a YETI TROPHY: broken ice spears, a Yeti war banner and a great horned skull on a rack of obsidian. Yetis are terrified of it!"],
  upgrade: ["✨", "The Lava Kingdom never stops building: now they're making everything GRANDER, bigger, more gold and more fire, round after round."],
};

/** Once a second (from lavaKingdomTick): the realm goes up, lights up or goes cold, and does what it does. */
export function realmTick(w: World) {
  const list = realms.get(w) ?? [];
  realms.set(w, list);
  w.volcanoes.forEach((v, vi) => {
    const lit = kingdomAt(w, vi);
    let r = list.find((x) => x.vi === vi);
    if (!r) {
      const kingdom = lavaKingdoms(w).find((k) => k.vi === vi);
      const was = saved(w, vi);
      if (!kingdom || (!lit && !was)) return;
      const pieces = plan(w, v, kingdom.throne, vi);
      if (!pieces.length) return;
      r = { vi, pieces, done: was?.done ?? 0, total: pieces.reduce((a, p) => a + p.work, 0), lit, flag: was?.flag ?? "" };
      list.push(r);
    }
    const realm = r;
    realm.lit = lit;
    if (!lit) return;
    // the builders at work on the piece going up
    const site = realmSite(realm);
    if (site) {
      if (realm.done === 0 && !w.flags.has("lavaRealmSeen")) {
        w.flags.add("lavaRealmSeen");
        w.toast("🌋", "Inside its walls the Lava Kingdom is building its realm, all lava and fire: a forge, a fire fountain, a royal way of fire pillars, a garden of fire flowers, a temple and a statue of their king. Go and look!", site.piece.x, site.piece.y);
      }
      let crew = 0;
      for (const d of w.dinos) if (isLavaFolk(d) && !d.lavaKing && Math.hypot(d.x - site.piece.x, d.y - site.piece.y) < 90) crew++;
      const before = realmBuilt(realm, site.i);
      realm.done = Math.min(realm.total, realm.done + BUILD * Math.min(CREW, crew));
      if (before < 1 && realmBuilt(realm, site.i) >= 1) {
        const k = site.piece.kind;
        // (one toast per kind of building: the Royal Way's when its first pillar's lit)
        if (!w.flags.has(`lavaRealmDone:${k}`)) {
          w.flags.add(`lavaRealmDone:${k}`);
          w.toast(NAMES[k][0], NAMES[k][1], site.piece.x, site.piece.y);
        }
        w.particles.burst(P.Ember, site.piece.x, site.piece.y, 20, 100, { z: 30, vz: 120, g: 150, size: 3, max: 1.2, color: "#ffc23a" });
        w.sfx("lava2", site.piece.x, site.piece.y, 0.6, 1.2);
      }
      save(w, realm);
    }
    // the fire fountain, the lava fall, the cauldron: a Lava Monster beside one warms up + heals (further, the grander it is)
    for (const { p: pool, i } of finishedAll(realm, WARMS)) {
      const lvl = realmLevel(realm, i);
      for (const d of w.dinos) {
        if (!isLavaFolk(d) || Math.hypot(d.x - pool.x, d.y - pool.y) > FOUNTAIN_R * (1 + (lvl - 1) * 0.2)) continue;
        d.lavaHeat = Math.min(1, heatOf(d) + 0.08);
        d.health = Math.min(1, d.health + 0.01 * lvl);
      }
    }
    // the Yeti trophy: Yetis that come near it are terrified
    for (const { p: tr } of finishedAll(realm, ["trophy"])) {
      for (const d of w.dinos) {
        if (d.species !== "yeti" || d.owner || Math.hypot(d.x - tr.x, d.y - tr.y) > TROPHY_R) continue;
        if (d.fear < 0.5) emote(d, "😱", 1.4);
        d.fear = 1;
      }
    }
    // the Royal Way's fire pillars: anything they hate walking between them catches fire
    realm.pieces.forEach((p, i) => {
      if (p.kind !== "pillar" || realmBuilt(realm, i) < 1) return;
      for (const h of w.humans) if (Math.abs(h.x - p.x) < PILLAR_R && okHuman(h) && !h.yetiThrall && Math.hypot(h.x - p.x, h.y - p.y) < PILLAR_R) ignite(w, h, "human", p);
      for (const b of w.rivals.brutes) if (Math.abs(b.x - p.x) < PILLAR_R && okBrute(b) && Math.hypot(b.x - p.x, b.y - p.y) < PILLAR_R) ignite(w, b, "brute", p);
      for (const d of w.dinos) if (Math.abs(d.x - p.x) < PILLAR_R + 20 && !isLavaFolk(d) && okDino(d) && Math.hypot(d.x - p.x, d.y - p.y) < PILLAR_R + sizeOf(d) * 0.3) ignite(w, d, "dino", p);
    });
  });
}

function ignite(w: World, e: Parameters<typeof setAflame>[1], kind: Parameters<typeof setAflame>[2], p: RealmPiece) {
  if ((burnt.get(e) ?? -99) > w.elapsed) return;
  burnt.set(e, w.elapsed + PILLAR_CD);
  setAflame(w, e, kind);
  w.particles.burst(P.Ember, p.x, p.y, 10, 70, { z: 70, vz: -20, g: 160, size: 3, max: 0.8, color: "#ffb03a" });
  w.sfx("whoosh", p.x, p.y, 0.6, 0.9);
}

/* ------------------------------ life inside ------------------------------ */

/** The realm this subject belongs to (lit), or null. */
function realmFor(w: World, d: Dino): LavaRealm | null {
  const k = realmOf(w, d);
  if (!k) return null;
  const r = lavaRealms(w).find((x) => x.vi === k.vi);
  return r && r.lit ? r : null;
}

/** Walk to (x, y) and stand there (true while it's getting there or standing). */
function stand(d: Dino, x: number, y: number) {
  if (Math.hypot(x - d.x, y - d.y) > 14) {
    if (d.state !== "wander" || Math.hypot(d.tx - x, d.ty - y) > 6) setState(d, "wander", x, y);
    return false;
  }
  if (d.state !== "idle") setState(d, "idle", d.x, d.y);
  return true;
}

/** Lava Monsters with jobs in the realm: the smith at the forge (the first of the builders). */
function isSmith(w: World, r: LavaRealm, d: Dino) {
  const subs = w.dinos.filter((o) => isLavaFolk(o) && !o.lavaKing && o.id % 3 === 0 && realmOf(w, o)?.vi === r.vi);
  return subs.length > 1 && subs.reduce((a, b) => (a.id < b.id ? a : b)) === d;
}

/**
 * A subject's part in the realm (from lavaThink, after the castle work). A few of the ones not on the castle
 * walls (REALM_CREW at a time, each keeping its job) build it; once it stands: the smith works the forge, everyone goes
 * to worship at the temple when the volcano erupts, and the rest take turns warming by the fountain and
 * strolling in the ember garden. True = handled.
 */
export function realmThink(w: World, d: Dino): boolean {
  if (d.lavaKing) return false;
  const r = realmFor(w, d);
  if (!r) return false;
  const castle = lavaCastles(w).find((c) => c.vi === r.vi);
  const free = d.id % 3 === 0 || !castle || castle.built >= 1;
  // the volcano's erupting: to the temple, arms up to it
  const temple = finished(r, "temple");
  if (temple && w.lava.heads.length && d.id % 2 === 0) {
    const a = d.id * 1.7;
    if (stand(d, temple.x + Math.cos(a) * 120, temple.y + 70 + Math.abs(Math.sin(a)) * 30)) {
      d.dir = temple.x > d.x ? 1 : -1;
      d.lavaJoy = Math.max(d.lavaJoy ?? 0, 1);
    }
    return true;
  }
  // building
  const site = realmSite(r);
  if (site && free && onCrew(w, r, d)) {
    const a = d.id * 2.39996;
    const target = site.piece.kind === "upgrade" ? r.pieces[site.piece.of ?? 0]?.kind ?? "forge" : site.piece.kind;
    const rad = target === "temple" ? 90 : target === "pillar" || target === "spire" ? 34 : 55;
    if (stand(d, site.piece.x + Math.cos(a) * rad, site.piece.y + 12 + Math.sin(a) * rad * 0.45)) {
      d.dir = site.piece.x > d.x ? 1 : -1;
      if (d.stateT > 2 + (d.id % 3)) {
        emote(d, "🔨", 1.1);
        if (w.inView(site.piece.x, site.piece.y, 100)) w.particles.burst(P.Ember, site.piece.x, site.piece.y, 5, 50, { z: 24, vz: 70, g: 170, size: 2.5, max: 0.6, color: "#ff8a2a" });
        setState(d, "idle", d.x, d.y);
      }
    }
    return true;
  }
  // the smith at the forge, hammering
  const forge = finished(r, "forge");
  if (forge && isSmith(w, r, d)) {
    if (stand(d, forge.x + 46, forge.y + 26)) {
      d.dir = -1;
      if (d.stateT > 1.4) {
        if (w.inView(forge.x, forge.y, 120)) {
          w.particles.burst(P.Spark, forge.x + 22, forge.y + 20, 8, 80, { z: 22, vz: 60, g: 220, size: 2, max: 0.5, color: "#ffd04a" });
          w.sfx("thunk", forge.x, forge.y, 0.35, 1.5);
        }
        setState(d, "idle", d.x, d.y);
      }
    }
    return true;
  }
  if (site) return false;
  // the rest take turns about the realm: a warm by the fountain or the lava fall, a soak round the cauldron,
  // a stroll in the garden, cheering at the fire wheel, admiring the statue (or their own business)
  const spots = finishedAll(r, ["fountain", "garden", "lavafall", "cauldron", "firewheel", "statue", "spire"]);
  if (!spots.length) return false;
  const slot = (Math.floor((w.elapsed + d.id * 11) / 45) + d.id) % (spots.length + 2);
  if (slot >= spots.length) return false;
  const go = spots[slot].p;
  const a = d.id * 2.1 + Math.floor(w.elapsed / 15);
  const rad = go.kind === "garden" ? 60 : 80;
  if (stand(d, go.x + Math.cos(a) * rad, go.y + 26 + Math.sin(a) * 24)) {
    d.dir = go.x > d.x ? 1 : -1;
    // (the fire wheel gets a cheer now and then)
    if (go.kind === "firewheel" && d.stateT > 6 + (d.id % 4)) {
      d.lavaJoy = 1.2;
      setState(d, "idle", d.x, d.y);
    }
  }
  return true;
}
