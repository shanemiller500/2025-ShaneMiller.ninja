/* ------------------------------------------------------------------ */
/*  Injuries. People have health (0..1) and a condition:               */
/*    healthy → injured → badly injured → knocked out → (rarely) gone  */
/*  Shields block part of a hit. Knocked-out people lie still until a  */
/*  friend helps them up (or they slowly come round). Only a raider    */
/*  biting someone who's already down ends in the cartoon "gobble".    */
/* ------------------------------------------------------------------ */
import { shelterTower } from "./towerDefence";
import { peaceAt } from "./hotSprings";
import { HELMET_BY_ID } from "../data/colony";
import { OUTFIT_BY_ID, SHIELDS } from "../data/colony";
import { P } from "./particles";
import { pick } from "./rng";
import { sp } from "../data/species";
import { sizeOf } from "./dinos";
import type { Human } from "./types";
import type { World } from "./world";
import { burnGuard, rollsClear } from "./dragonRaid";
import { DOWN_FOR, dies, downTick, upAgain } from "./death";
import { armorGuard, MIN_HARM } from "./gear";
import { bedRate, claimBedAtDoor, inBed } from "./hospital";
import { rememberAttack, type CombatUnit } from "./combatResponse";

export type Condition = "healthy" | "injured" | "badly" | "down";

export function condition(h: Human): Condition {
  if (h.state === "down" || h.hp <= 0) return "down";
  if (h.hp < 0.4) return "badly";
  if (h.hp < 0.75) return "injured";
  return "healthy";
}

export const CONDITION_LABEL: Record<Condition, { icon: string; label: string; color: string }> = {
  healthy: { icon: "💚", label: "Healthy", color: "#4ade80" },
  injured: { icon: "🩹", label: "Injured", color: "#facc15" },
  badly: { icon: "🤕", label: "Badly hurt", color: "#fb923c" },
  down: { icon: "😵", label: "Knocked out", color: "#f87171" },
};

export type HurtCause = "bite" | "burn" | "rock" | "cold" | "kick" | "club";

/** Damage a person. Returns true if it knocked them out. */
export function hurtHuman(w: World, h: Human, dmg: number, fx: number, fy: number, cause: HurtCause, attacker?: CombatUnit): boolean {
  // sheltering inside a watchtower: nothing gets at them while it stands (towerDefence.ts)
  if (h.inTower && cause !== "cold" && shelterTower(w, h)) return false;
  // a hot spring's peace: nobody's hurt there by anyone (hotSprings.ts; the cold + a fire are no one's doing)
  if (cause !== "cold" && cause !== "burn" && (peaceAt(w, h.x, h.y) || (attacker && peaceAt(w, attacker.x, attacker.y)))) return false;
  if (attacker || (cause !== "burn" && cause !== "cold")) rememberAttack(w, h, fx, fy, attacker);
  if (h.stranger && cause === "cold") return false;
  const raw = dmg;
  const shield = h.gear.shield ? SHIELDS[h.gear.shield - 1] : null;
  if (shield && cause !== "cold") dmg *= 1 - shield.block * (cause === "burn" ? 0.5 : 1);
  // hide tunics + furs soften bites
  const coat = h.gear.outfit ? OUTFIT_BY_ID[h.gear.outfit] : null;
  if (coat && (cause === "bite" || cause === "kick" || cause === "club")) dmg *= 1 - coat.armor;
  const helm = h.gear.helmet ? HELMET_BY_ID[h.gear.helmet] : null;
  if (helm && cause !== "cold") dmg *= 1 - helm.armor;
  // body armour (breastplate, arm guards, greaves) + a rider's steel saddle (gear.ts)
  dmg *= armorGuard(w, h, cause);
  // all of it together never makes anyone untouchable
  if (cause !== "cold") dmg = Math.max(dmg, raw * MIN_HARM);
  if (h.child) dmg *= 0.8;
  if (cause === "burn") {
    if (rollsClear(w, h)) {
      if (w.rng() < 0.3) h.bubble = { text: "Rolled clear!", t: 1.2 };
      return false;
    }
    dmg *= burnGuard(h);
  }
  // hurt again while they lie there: every hit takes time off what they have left (not in Calm, not the cold)
  if (h.state === "down") {
    if (cause !== "cold" && w.tribe.danger !== "calm") {
      h.downT = (h.downT ?? 0) + dmg * 40;
      if (h.downT >= DOWN_FOR) {
        dies(w, h, `${h.name} was ${cause === "burn" ? "caught in the flames" : cause === "bite" ? "attacked" : "struck"} again while they lay hurt, and didn't survive.`);
        return true;
      }
    }
    return false;
  }
  // up on a war-trained dinosaur: hard to reach, and the saddle + bone armour take a lot of it
  const mount = h.riding ? w.dinoById(h.riding) : null;
  if (mount && mount.owner && (mount.warTraining ?? 0) >= 0.35 && cause !== "cold") {
    if (w.rng() < 0.3 + (mount.warArmor ?? 0) * 0.1) {
      w.particles.spawn(P.Star, h.x, h.y, { z: 22 + h.z, size: 4, max: 0.5, color: "#ffffff" });
      if (w.rng() < 0.4) h.bubble = { text: pick(w.rng, ["Missed me!", "Ha!", "Too slow!"]), t: 1.2 };
      return false;
    }
    dmg *= 0.5 - (mount.warArmor ?? 0) * 0.08;
  }
  h.hp = Math.max(0, h.hp - dmg);
  if (h.hp > 0 && h.hp < 0.5 && !h.stranger) { h.selfHealing = true; h.think = 0; }
  h.fear = 1;
  if (cause !== "cold") {
    w.particles.spawn(P.Star, h.x, h.y, { z: 22 + h.z, size: 6, max: 0.9 });
    w.particles.burst(P.Dust, h.x, h.y, 3, 30, { size: 5, max: 0.5, color: "rgba(200,180,150,0.6)" });
    h.bubble = { text: cause === "burn" ? "Hot hot hot!" : pick(w.rng, ["Ow!", "Ouch!", "Oof!"]), t: 1.6 };
    w.sfx("yelp", h.x, h.y, 0.7);
    // knocked back a little
    const a = Math.atan2(h.y - fy, h.x - fx);
    const nx = h.x + Math.cos(a) * 14;
    const ny = h.y + Math.sin(a) * 10;
    if (w.nav.passable("human", nx, ny)) {
      h.x = nx;
      h.y = ny;
    }
  }
  if (h.hp > 0) return false;
  knockOut(w, h);
  return true;
}

export function knockOut(w: World, h: Human) {
  upAgain(h);
  h.hp = 0;
  h.state = "down";
  h.stateT = 0;
  h.z = 0;
  h.level = 0;
  h.path = null;
  h.carry = null;
  h.carryN = 0;
  h.task = null;
  h.bubble = null;
  if (h.riding) {
    const d = w.dinoById(h.riding);
    if (d) {
      d.rider = 0;
      d.state = "idle";
    }
    h.riding = 0;
  }
  w.particles.spawn(P.Star, h.x, h.y, { z: 14, size: 7, max: 2.2 });
  if (!h.stranger) w.toast("😵", w.tribe.danger === "calm" ? `${h.name} is knocked out! Someone should help them up.` : `${h.name} is knocked out! Get someone to them within two minutes, or they won't make it.`, h.x, h.y);
}

/** One tick of a friend patching someone up. Returns true once they're back on their feet. */
export function healTick(w: World, patient: Human, dt: number) {
  const hut = w.colony.buildings.some((b) => b.kind === "healer" && b.built >= 1 && Math.hypot(b.x - patient.x, b.y - patient.y) < 160);
  const rate = 0.12 * (w.camp.learned.has("medicine") ? 1.6 : 1) * (hut ? 1.6 : 1);
  patient.hp = Math.min(1, patient.hp + rate * dt);
  patient.helpedAt = w.elapsed;
  if (w.rng() < dt * 2) w.particles.spawn(P.Heart, patient.x, patient.y, { z: 16, vz: 20, size: 5, max: 1 });
  if (patient.state === "down" && patient.hp > 0.3) {
    upAgain(patient);
    patient.state = "idle";
    patient.stateT = 0;
    patient.think = 0;
    patient.bubble = { text: "Thank you!", t: 2 };
    w.discover("healer", patient.x, patient.y);
    return true;
  }
  return patient.hp >= 0.95;
}

/** Normal danger: seconds knocked out before they can come round by themselves (if it's safe). */
export const SELF_UP_AFTER = 45;
/** Within this (px) of a hostile animal, Neanderthal, other people's fighter or Lava Monster: not safe to get up. */
const SAFE_R = 400;

/** Anything hostile close to someone lying hurt. */
function threatNear(w: World, h: Human) {
  for (const d of w.dinos) {
    if (d.owner || d.health <= 0 || d.under || d.caged || d.netted) continue;
    if (Math.abs(d.x - h.x) > SAFE_R || Math.abs(d.y - h.y) > SAFE_R) continue;
    const hostile = d.raider || d.species === "lavaFolk" || d.species === "stoneFolk" || (sp(d.species).diet === "carnivore" && sizeOf(d) >= 20);
    if (hostile && Math.hypot(d.x - h.x, d.y - h.y) < SAFE_R) return true;
  }
  for (const b of w.rivals.brutes) {
    if (b.hp <= 0 || b.captive || b.hidden) continue;
    if (Math.hypot(b.x - h.x, b.y - h.y) < SAFE_R && w.diplomacy.canTarget(w, b, h.id)) return true;
  }
  return false;
}

/** Slow natural recovery (faster resting, in houses, in the healing hut). */
export function recover(w: World, h: Human, dt: number, seated = false) {
  if (h.hp >= 1) return;
  const resting = seated || h.state === "sleep" || h.state === "hide" || h.state === "rest" || h.state === "sitFire";
  let rate = resting ? 0.008 : 0.0015;
  if (w.camp.learned.has("medicine")) rate *= 1.4;
  if (w.civ.has("herbalism")) rate *= 2;
  // in a bed at the healing hut / infirmary / hospital: a short stay does it (hospital.ts)
  if (h.state === "rest") {
    const ward = inBed(w, h) ?? claimBedAtDoor(w, h);
    if (ward) rate = Math.max(rate, bedRate(w, ward));
  }
  if (h.state === "down") {
    rate = 0.004;
    // nobody's come: the clock runs out (death.ts). Only in Calm do they come round by themselves.
    if (downTick(w, h, dt)) return;
    // Normal: once the danger has passed (nothing hostile close by), they come round by themselves after a while.
    // Wild keeps the old rule: only a rescuer gets them up.
    const safeUp = w.tribe.danger === "normal" && h.stateT > SELF_UP_AFTER && !h.stranger && !threatNear(w, h);
    if ((w.tribe.danger === "calm" && h.stateT > 50 && h.hp > 0.18) || safeUp) {
      upAgain(h);
      h.state = "idle";
      h.stateT = 0;
      h.think = 0;
      h.bubble = { text: "Ugh… my head.", t: 2 };
    }
  }
  h.hp = Math.min(1, h.hp + rate * dt);
}
