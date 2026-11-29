/* ------------------------------------------------------------------ */
/*  The Yeti armoury: where the clan makes its war weapons.            */
/*                                                                     */
/*  The icicle lances for the ice siege (iceSiege.ts) don't come from  */
/*  nowhere: the clan builds them at its castle, one at a time, and a  */
/*  siege can only haul out the lances that are in the armoury.        */
/*   • They build faster with more Yetis, with more ice lore, and on   */
/*     a losing streak (they throw everything into it).                */
/*   • The armoury holds more lances as their ice lore grows (2 + a    */
/*     lance a level, up to 6): their sieges get bigger over time.     */
/*   • Lances hauled home after a siege go back into the armoury.      */
/*   • When the Lava Monsters win, they BURN the Yetis' weapons: every */
/*     lance left on the field, and the bow or spear of every Yeti     */
/*     they bring down (which the clan then has to make again).        */
/*                                                                     */
/*  Saved (one world flag: the stock, to a hundredth). No dice.        */
/* ------------------------------------------------------------------ */
import { level, losingStreak } from "./armsRace";
import { P } from "./particles";
import { scorch } from "./lavaFolk";
import type { World } from "./world";
import { castleSite, clanYetis } from "./yetiClan";

/** Lances in a new armoury, the most it ever holds, and seconds to build one (a clan of 8, no lore). */
export const ARMOURY = { start: 2, base: 2, max: 6, build: 150 };
/** What a fallen Yeti's burnt bow or spear costs the armoury to make again (of a lance). */
export const KIT_COST = 0.15;

interface Armoury {
  stock: number;
  flag: string;
}
const armouries = new WeakMap<World, Armoury>();

function armoury(w: World): Armoury {
  let a = armouries.get(w);
  if (a) return a;
  a = { stock: ARMOURY.start, flag: "" };
  const aa = a;
  w.flags.forEach((f) => {
    const m = /^yetiArmoury:(\d+)$/.exec(f);
    if (!m) return;
    aa.stock = Number(m[1]) / 100;
    aa.flag = f;
  });
  armouries.set(w, a);
  return a;
}

function save(w: World, a: Armoury) {
  const flag = `yetiArmoury:${Math.round(a.stock * 100)}`;
  if (flag === a.flag) return;
  if (a.flag) w.flags.delete(a.flag);
  w.flags.add(flag);
  a.flag = flag;
}

/** Lances (and part-made ones) in the armoury now. */
export const armouryStock = (w: World) => armoury(w).stock;
/** Ready lances: the whole ones. */
export const lancesReady = (w: World) => Math.floor(armoury(w).stock + 1e-6);
/** How many lances the armoury holds (grows with ice lore). */
export const armouryCap = (w: World) => Math.min(ARMOURY.max, ARMOURY.base + level(w, "yeti"));
/** Lances built a second. */
export function buildRate(w: World) {
  const n = clanYetis(w).filter((d) => d.health > 0.3).length;
  if (!n) return 0;
  return (Math.min(16, n) / 8) * (1 + level(w, "yeti") * 0.15) * (1 + Math.min(3, losingStreak(w, "yeti")) * 0.4) / ARMOURY.build;
}

/** Tests / set-up: put the stock at n. */
export function setArmoury(w: World, n: number) {
  const a = armoury(w);
  a.stock = Math.max(0, n);
  save(w, a);
}

/** Once a second (from iceSiegeTick): the clan works at its armoury. */
export function armouryTick(w: World) {
  const a = armoury(w);
  const cap = armouryCap(w);
  if (a.stock >= cap) return;
  const rate = buildRate(w);
  if (!rate) return;
  const before = Math.floor(a.stock + 1e-6);
  a.stock = Math.min(cap, a.stock + rate);
  save(w, a);
  const now = Math.floor(a.stock + 1e-6);
  if (now <= before) return;
  const at = castleSite(w);
  if (at) w.particles.burst(P.Spark, at.x, at.y, 14, 70, { z: 30, vz: 70, g: 200, size: 3, max: 0.8, color: "#bfe8ff" });
  if (!w.flags.has("yetiArmoury") || (at && w.inView(at.x, at.y, 200))) {
    w.flags.add("yetiArmoury");
    w.toast("🧊", `The Yetis have built a new ICICLE LANCE in their armoury (${now} ready for the next siege). The more ice lore they learn, the more lances they can keep.`, at?.x, at?.y);
  }
}

/** A siege hauls out up to n lances: how many it gets. */
export function takeLances(w: World, n: number) {
  const a = armoury(w);
  const got = Math.max(0, Math.min(n, lancesReady(w)));
  a.stock -= got;
  save(w, a);
  return got;
}

/** Lances hauled home go back in (never over the cap). */
export function returnLances(w: World, n: number) {
  if (n <= 0) return;
  const a = armoury(w);
  a.stock = Math.min(Math.max(armouryCap(w), a.stock), a.stock + n);
  save(w, a);
}

/** The Lava Monsters burn a fallen Yeti's bow or spear where it fell: the clan has to make it again. */
export function burnKit(w: World, at: { x: number; y: number }) {
  const a = armoury(w);
  a.stock = Math.max(0, a.stock - KIT_COST);
  save(w, a);
  scorch(w, at.x, at.y);
  w.particles.burst(P.Ember, at.x, at.y, 16, 80, { z: 10, vz: 80, g: 160, size: 3, max: 1, color: "#ffb03a" });
  w.particles.spawn(P.Smoke, at.x, at.y, { z: 20, vz: 25, size: 18, max: 1.8, color: "rgba(60,50,46,0.55)" });
  if (!w.flags.has("burnKit") && w.inView(at.x, at.y, 300)) {
    w.flags.add("burnKit");
    w.toast("🔥", "The Lava Monsters BURN the fallen Yeti's weapon! The clan will have to make it again in their armoury.", at.x, at.y);
  }
}
