/* ------------------------------------------------------------------ */
/*  What carries on through a save + load (a page refresh): the        */
/*  missions, orders and kit that would otherwise start over.          */
/*                                                                     */
/*   • Our people: the task board (every order the player gave: chop,  */
/*     build, hunt, raid a nest…) and who's on which task, so nobody    */
/*     has to be told again; who's riding in which war chariot.         */
/*   • A chariot hunt under way (a nest, a camp, a dragon, a beast):   */
/*     the hunt itself, and the chariots where they were (by id).       */
/*   • The Lava Monsters: their lava suits, helmets + shields and how   */
/*     hot they are; the Yetis + Lava Monsters: who they're after (a    */
/*     Yeti that was fighting goes straight back at it).               */
/*   • The Lava Kingdom's fire march (lavaRoads.ts), the Yeti clan's    */
/*     war (yetiClan.ts) and an ice siege (iceSiege.ts) save their own. */
/* ------------------------------------------------------------------ */
import { setState } from "./dinos";
import { isLavaFolk } from "./lavaFolk";
import { loadRoads, saveRoads } from "./lavaRoads";
import { loadSiege, saveSiege } from "./iceSiege";
import type { Task } from "./tasks";
import type { DragonHunt } from "./types";
import type { World } from "./world";

interface DinoBits {
  id: number;
  /** lava heat, shield, suit, helmet */
  h?: number;
  sh?: number;
  su?: number;
  he?: number;
  /** who it's after */
  tg?: number;
}
interface HumanBits {
  id: number;
  task?: number;
  ch?: number;
}
export interface Extras {
  dinos: DinoBits[];
  humans: HumanBits[];
  tasks: Task[];
  hunt: DragonHunt | null;
  chariots: { id: number; x: number; y: number }[];
  /** water wagons out on a job: where, doing what, at whom, with which crew */
  wagons?: { id: number; x: number; y: number; mode: "home" | "muster" | "out" | "back"; target: number; crew: number[] }[];
  roads?: ReturnType<typeof saveRoads>;
  siege?: ReturnType<typeof saveSiege>;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function saveExtras(w: World): Extras {
  const dinos: DinoBits[] = [];
  for (const d of w.dinos) {
    const lava = isLavaFolk(d);
    const yeti = d.species === "yeti";
    if (!lava && !yeti) continue;
    const b: DinoBits = { id: d.id };
    if (lava) {
      if (d.lavaHeat !== undefined) b.h = r2(d.lavaHeat);
      if (d.lavaShield) b.sh = r2(d.lavaShield);
      if (d.lavaSuit) b.su = r2(d.lavaSuit);
      if (d.lavaHelm) b.he = r2(d.lavaHelm);
    }
    if (d.targetId) b.tg = d.targetId;
    if (Object.keys(b).length > 1) dinos.push(b);
  }
  const humans: HumanBits[] = [];
  for (const h of w.humans) {
    const b: HumanBits = { id: h.id };
    if (h.taskId && w.tasks.get(h.taskId)) b.task = h.taskId;
    if (h.chariot) b.ch = h.chariot;
    if (b.task || b.ch) humans.push(b);
  }
  return {
    dinos,
    humans,
    tasks: w.tasks.list.map((t) => JSON.parse(JSON.stringify(t)) as Task),
    hunt: w.colony.hunt ? (JSON.parse(JSON.stringify(w.colony.hunt)) as DragonHunt) : null,
    chariots: w.colony.chariots.map((c) => ({ id: c.id, x: r2(c.x), y: r2(c.y) })),
    wagons: w.colony.wagons.map((g) => ({ id: g.id, x: r2(g.x), y: r2(g.y), mode: g.mode, target: g.target, crew: [...g.crew] })),
    roads: saveRoads(w),
    siege: saveSiege(w),
  };
}

/** After everything else is loaded (World.deserialize): put the missions + kit back. */
export function loadExtras(w: World, x: Extras | undefined) {
  if (!x) return;
  const dinoById = new Map(w.dinos.map((d) => [d.id, d]));
  const humanById = new Map(w.humans.map((h) => [h.id, h]));
  for (const b of x.dinos ?? []) {
    const d = dinoById.get(b.id);
    if (!d) continue;
    if (b.h !== undefined) d.lavaHeat = b.h;
    if (b.sh) d.lavaShield = b.sh;
    if (b.su) d.lavaSuit = b.su;
    if (b.he) d.lavaHelm = b.he;
    if (b.tg && (dinoById.has(b.tg) || humanById.has(b.tg) || w.rivals.brutes.some((o) => o.id === b.tg))) {
      d.targetId = b.tg;
      // (a Yeti in a fight goes straight back at it)
      const o = dinoById.get(b.tg) ?? humanById.get(b.tg);
      if (d.species === "yeti" && o) setState(d, "chase", o.x, o.y);
    }
  }
  // the chariots keep their ids (the hunt's crew know them by id); in a hunt they're where they were
  (x.chariots ?? []).forEach((s, i) => {
    const c = w.colony.chariots[i];
    if (!c) return;
    c.id = s.id;
    w.reserveIds(s.id);
    if (x.hunt) {
      c.x = s.x;
      c.y = s.y;
    }
  });
  // water wagons carry on with their job (crew, target, where they'd got to)
  (x.wagons ?? []).forEach((s, i) => {
    const g = w.colony.wagons[i];
    if (!g) return;
    g.id = s.id;
    w.reserveIds(s.id);
    if (s.mode === "home") return;
    g.x = s.x;
    g.y = s.y;
    g.mode = s.mode;
    g.target = s.target;
    g.crew = s.crew.filter((id) => humanById.has(id));
    for (const id of g.crew) humanById.get(id)!.wagon = g.id;
  });
  // the hunt under way, if its people are still here
  if (x.hunt && x.hunt.crew?.some((m) => humanById.has(m.id))) {
    x.hunt.crew = x.hunt.crew.filter((m) => humanById.has(m.id));
    w.colony.hunt = x.hunt;
  }
  // the task board + who's on what
  for (const t of x.tasks ?? []) {
    w.reserveIds(t.id);
    t.people = t.people.filter((id) => humanById.has(id));
    w.tasks.list.push(t);
  }
  for (const b of x.humans ?? []) {
    const h = humanById.get(b.id);
    if (!h) continue;
    if (b.task && w.tasks.get(b.task)) h.taskId = b.task;
    if (b.ch && w.colony.chariots.some((c) => c.id === b.ch)) h.chariot = b.ch;
  }
  loadRoads(w, x.roads);
  loadSiege(w, x.siege);
}
