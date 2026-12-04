/* ------------------------------------------------------------------ */
/*  A lightning bolt hitting the ground: anyone it hits is killed —    */
/*  our people, the other peoples (Neanderthals, orcs, Snow, Sand,     */
/*  Tree + Sea People) and animals alike; only a Lava Monster shrugs   */
/*  it off. (A meteor's crater kills the same way: world.ts impact.)   */
/*  The weapons people are holding are burnt to cinders. Close by, it  */
/*  still hurts and fries what they're carrying. Indoors, in hiding or */
/*  down in the deep you're safe. (Dragons up in the sky:              */
/*  dragonPeril.ts.) A lightning bolt hitting the ground, earlier:     */
/*  people are holding are burnt to cinders. Close by, it still hurts  */
/*  and fries what they're carrying. Indoors, in hiding or down in the */
/*  deep you're safe. (Dragons up in the sky: dragonPeril.ts.)          */
/* ------------------------------------------------------------------ */
import { WEAPON_BY_ID } from "../data/colony";
import { sp } from "../data/species";
import { makeCarcass } from "./carcass";
import { dies } from "./death";
import { sizeOf } from "./dinos";
import { crumble, isStoneFolk } from "./stoneFolk";
import { hurtHuman } from "./injury";
import { P } from "./particles";
import type { Brute, Dino, Human } from "./types";
import type { World } from "./world";

/** A direct hit: killed outright (px). */
export const KILL_R = 60;
/** Close by: hurt, and the weapon in their hands is destroyed (px). */
export const SHOCK_R = 100;

/** Safe from the bolt: indoors, hiding, underground or up on a dragon's back (that's dragonPeril's job). */
const sheltered = (h: Human) => !!h.under || !!h.aloft || h.state === "hide" || h.state === "sleep";

/** Burn up whatever weapons + shield this person has on them. Returns what was lost (for the toast). */
function fryGear(w: World, h: Human): string | null {
  const lost: string[] = [];
  for (const id of [h.gear.weapon, h.gear.sidearm]) if (id && WEAPON_BY_ID[id]) lost.push(WEAPON_BY_ID[id].name.toLowerCase());
  if (h.gear.shield) lost.push("shield");
  h.gear.weapon = null;
  h.gear.sidearm = null;
  h.gear.shield = 0;
  if (!lost.length) return null;
  w.particles.burst(P.Smoke, h.x, h.y, 5, 25, { z: 20, vz: 30, size: 7, max: 1, color: "rgba(60,55,50,0.6)" });
  return lost.join(" + ");
}

/** Killed outright by lightning or a meteor: the body left behind (a Stone Person just falls apart into rocks). */
export function natureKills(w: World, d: Dino, burnt = true) {
  if (isStoneFolk(d)) return crumble(w, d);
  makeCarcass(w, d, { burnt });
  w.particles.burst(P.Smoke, d.x, d.y, 8, 30, { vz: 30, size: 10, max: 1.4, color: "rgba(60,55,50,0.6)" });
  w.removeDino(d);
}

/** One of the other peoples (or a Neanderthal, an orc) killed outright by lightning or a meteor. */
export function natureKillsBrute(w: World, b: Brute, what: string) {
  if (b.hp <= 0) return;
  b.hp = 0;
  w.particles.burst(P.Smoke, b.x, b.y, 6, 25, { z: 16, vz: 30, size: 8, max: 1.2, color: "rgba(60,55,50,0.6)" });
  if (w.inView(b.x, b.y)) w.toast(what === "lightning" ? "⚡" : "☄️", `${b.name} was killed by ${what === "lightning" ? "a lightning strike" : "a meteor"}.`, b.x, b.y);
  w.rivals.kill(w, b);
}

export function strikeGround(w: World, x: number, y: number) {
  for (const h of w.humans.slice()) {
    if (sheltered(h)) continue;
    const d = Math.hypot(h.x - x, h.y - y);
    if (d > SHOCK_R) continue;
    const lost = fryGear(w, h);
    if (d <= KILL_R) {
      dies(w, h, `${h.name} was struck by lightning${lost ? ` (their ${lost} burnt up with them)` : ""}.`);
      continue;
    }
    hurtHuman(w, h, 0.45 * (1 - d / SHOCK_R) + 0.15, x, y, "rock");
    if (lost && w.humans.includes(h)) {
      h.bubble = { text: "My weapon!", t: 1.8 };
      w.toast("⚡", `Lightning struck beside ${h.name}: their ${lost} burnt to cinders!`, h.x, h.y);
    }
  }
  for (const d of w.dinos.slice()) {
    // (a Lava Monster is molten rock: lightning just crackles off it)
    if (d.state === "carried" || sp(d.species).move === "swim" || d.species === "lavaFolk") continue;
    const dist = Math.hypot(d.x - x, d.y - y);
    // bigger animals stand taller: the bolt reaches them from further off
    if (dist <= KILL_R + sizeOf(d) * 0.3) {
      if (d.owner || w.inView(d.x, d.y)) w.toast("⚡", `${d.name} the ${sp(d.species).nick} was struck by lightning.`, d.x, d.y);
      natureKills(w, d);
    } else if (dist <= SHOCK_R) d.health = Math.max(0.05, d.health - 0.35 * (1 - dist / SHOCK_R));
  }
  // the other peoples (Neanderthals, orcs, Snow / Sand / Tree / Sea People) die of it just the same
  for (const b of w.rivals.brutes.slice()) {
    if (b.hp <= 0 || b.captive || b.snatched) continue;
    if (Math.hypot(b.x - x, b.y - y) <= KILL_R) natureKillsBrute(w, b, "lightning");
  }
}
