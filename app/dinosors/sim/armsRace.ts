/* ------------------------------------------------------------------ */
/*  Fire and Ice: the arms race between the Yetis and the Lava         */
/*  Monsters. Neither side ever stops getting better.                  */
/*                                                                     */
/*  Each side has its LORE (🧊 the Yetis' ice lore, 🔥 the Lava        */
/*  Monsters' fire lore). It grows all the time while both are about   */
/*  (they watch each other), and faster from every fight: a burn       */
/*  teaches a Yeti about fire, an ice arrow teaches a Lava Monster     */
/*  about cold, and a loss teaches as much as a win.                   */
/*  Every bit of lore makes their weapons better (`might`: it keeps    */
/*  climbing, a little slower each level, and never stops), and at     */
/*  each of the first levels they learn something new:                 */
/*                                                                     */
/*   🧊 1  ICE ARROWS: Yeti archers shoot ice-tipped arrows at Lava    */
/*         Monsters (they used to hold off: arrows just burnt up), and */
/*         they march on the Lava Kingdom even where there's no snow.  */
/*   🧊 2  SIEGE: they storm the Lava Castle: smash its walls + towers */
/*         and shoot ice at the towers, freezing the lava throwers.    */
/*   🧊 3  FROST ARMOUR: fire hurts them less.                         */
/*   🔥 1  FIRE BOWS: their lava bows burn hotter (same range: ranges.ts) */
/*   🔥 2  FIRE-HARDENED: the Yetis' ice cools them less.              */
/*   🔥 3  ROCKET THROWERS: the castle's lava throwers throw faster    */
/*         (never further: the same standard range, ranges.ts).       */
/*                                                                     */
/*                                                                     */
/*  EVEN FIGHTS: every battle (an ice siege) has a winner, and the     */
/*  war record is kept. Whoever is behind learns faster (behind on     */
/*  lore, or on a losing streak), so the lead keeps changing hands:    */
/*  sometimes the Yetis win, sometimes the Lava Monsters, and both     */
/*  keep evolving. (The Yetis' armoury of lances: yetiArmoury.ts.)     */
/*                                                                     */
/*  Saved (world flags). No dice.                                      */
/* ------------------------------------------------------------------ */
import { emote, sizeOf } from "./dinos";
import { coolLava, isLavaFolk } from "./lavaFolk";
import { shieldBlock } from "./lavaShield";
import { frostCastle, lavaCastles, pieceBuilt } from "./lavaKingdom";
import { P } from "./particles";
import type { Dino } from "./types";
import type { World } from "./world";
import { BOW, clanArcher, practice } from "./yetiArms";
import { clanYetis } from "./yetiClan";

export type Side = "yeti" | "lava";

/** Lore a second each side picks up just from the other being there (level 1 in ~11 minutes). */
export const WATCH = 0.0015;
/** What a fight teaches. */
export const LESSON = {
  /** a Yeti burnt by fire / a Lava Monster hit by ice */
  hurt: 0.02,
  /** one of theirs killed by the other side (the winners learn, the losers learn more) */
  win: 0.15,
  loss: 0.25,
};
/** An ice arrow's cooling on a Lava Monster (before lore). */
export const ICE_ARROW = 0.07;
/** A Yeti at the Lava Castle smashes this much of a piece a second (before lore). */
export const SMASH = 0.05;
/** An ice arrow that hits a castle tower freezes its thrower for this long (s), and knocks off this much. */
export const FREEZE = 6;
export const ICE_CHIP = 0.03;

interface Race {
  yeti: number;
  lava: number;
  flag: { yeti: string; lava: string };
  /** battles won by each side, and the streak (+ = the Lava Monsters' wins in a row, - = the Yetis') */
  wins: { yeti: number; lava: number };
  streak: number;
  recFlag: string;
  /** ice arrows on their way to the castle (land at `at`) */
  volleys: { at: number; x: number; y: number }[];
}
const races = new WeakMap<World, Race>();

function race(w: World): Race {
  let r = races.get(w);
  if (r) return r;
  r = { yeti: 0, lava: 0, flag: { yeti: "", lava: "" }, wins: { yeti: 0, lava: 0 }, streak: 0, recFlag: "", volleys: [] };
  const rr = r;
  w.flags.forEach((f) => {
    const rec = /^armsRace:rec:(\d+):(\d+):(-?\d+)$/.exec(f);
    if (rec) {
      rr.wins = { yeti: Number(rec[1]), lava: Number(rec[2]) };
      rr.streak = Number(rec[3]);
      rr.recFlag = f;
      return;
    }
    const m = /^armsRace:(yeti|lava):(\d+)$/.exec(f);
    if (!m) return;
    const side = m[1] as Side;
    rr[side] = Number(m[2]) / 1000;
    rr.flag[side] = f;
  });
  races.set(w, r);
  return r;
}

/** How much a side has learnt (0 up, forever). */
export const lore = (w: World, side: Side) => race(w)[side];
/** Its level: the whole levels of lore. */
export const level = (w: World, side: Side) => Math.floor(lore(w, side));
/** How much better its weapons are for it (1 at the start; keeps climbing, a little slower each level). */
export const might = (w: World, side: Side) => 1 + 0.35 * Math.log2(1 + lore(w, side));

/* ------------------------------ what each side knows ------------------------------ */

/** 🧊1: Yeti archers shoot ice arrows at Lava Monsters. */
export const iceArrows = (w: World) => level(w, "yeti") >= 1;
/** 🧊1: they'll march on the Lava Monsters where there's no snow. */
export const heatMarch = (w: World) => level(w, "yeti") >= 1;
/** 🧊2: they storm the Lava Castle. */
export const siege = (w: World) => level(w, "yeti") >= 2;
/** How much a Yeti's ice cools a Lava Monster (× the usual): their ice lore against the Lava Monsters' hardening (🔥2). */
export function iceVsLava(w: World) {
  const harden = level(w, "lava") >= 2 ? Math.sqrt(might(w, "lava")) : 1;
  return might(w, "yeti") / harden;
}
/** How much the Lava Monsters' fire hurts a Yeti (× the usual): their fire lore against the Yetis' frost armour (🧊3). */
export function fireVsYeti(w: World) {
  const armour = level(w, "yeti") >= 3 ? Math.sqrt(might(w, "yeti")) : 1;
  return might(w, "lava") / armour;
}
/** 🔥1: how far a lava bow reaches (× the usual): always 1. */
/** (everyone shoots the same standard range, ranges.ts: lore never stretches it) */
export const bowReach = (_w: World) => 1;
/** 🔥3: the castle throwers' reload (× the usual: smaller is faster) and reach. */
export const throwerReload = (w: World) => (level(w, "lava") >= 3 ? 1 / might(w, "lava") : 1);
export const throwerReach = (_w: World) => 1;

const UNLOCK: Record<Side, string[]> = {
  yeti: [
    "",
    "The Yetis have learnt ICE ARROWS! Their archers now shoot ice-tipped arrows that cool Lava Monsters down, and they'll march on the Lava Kingdom even where there's no snow.",
    "The Yetis have learnt SIEGE! They storm the Lava Castle: smashing its walls and towers, and shooting ice at the towers to freeze its lava throwers.",
    "The Yetis have learnt FROST ARMOUR! Fire hurts them less now.",
  ],
  lava: [
    "",
    "The Lava Monsters have learnt FIRE BOWS! Their lava bows burn hotter.",
    "The Lava Monsters are FIRE-HARDENED! The Yetis' ice cools them less now.",
    "The Lava Monsters have learnt ROCKET THROWERS! Their castle's lava throwers throw faster.",
  ],
};

/** A side learns (from a fight, or just watching). Announces each new level. */
export function learn(w: World, side: Side, amt: number, at?: { x: number; y: number }) {
  if (amt <= 0) return;
  const r = race(w);
  const before = Math.floor(r[side]);
  r[side] += amt;
  const now = Math.floor(r[side]);
  save(w, r, side);
  if (now <= before) return;
  const icon = side === "yeti" ? "🧊" : "🔥";
  const p = at ?? posOf(w, side);
  // (every level it's passed, so a big lesson never skips one's news)
  for (let lv = before + 1; lv <= now; lv++) {
    const text = UNLOCK[side][lv] ?? (side === "yeti" ? `The Yetis keep learning: ice lore ${lv}. Their arrows, ice and armour are better than ever against the Lava Monsters.` : `The Lava Monsters keep learning: fire lore ${lv}. Their bows, spears and throwers are deadlier than ever against the Yetis.`);
    w.toast(icon, text, p?.x, p?.y);
  }
  for (const d of side === "yeti" ? clanYetis(w) : w.dinos.filter(isLavaFolk)) emote(d, icon, 2);
}

function posOf(w: World, side: Side) {
  const d = side === "yeti" ? clanYetis(w)[0] : w.dinos.find(isLavaFolk);
  return d ? { x: d.x, y: d.y } : null;
}

/** Keep the lore in a world flag (to a thousandth). */
function save(w: World, r: Race, side: Side) {
  const flag = `armsRace:${side}:${Math.floor(r[side] * 1000)}`;
  if (flag === r.flag[side]) return;
  if (r.flag[side]) w.flags.delete(r.flag[side]);
  w.flags.add(flag);
  r.flag[side] = flag;
}

/* ------------------------------ even fights: the war record + catching up ------------------------------ */

const other = (side: Side): Side => (side === "yeti" ? "lava" : "yeti");
/** The war so far: battles won each, and the streak (+ lava, - yeti). */
export function warRecord(w: World) {
  const r = race(w);
  return { yeti: r.wins.yeti, lava: r.wins.lava, streak: r.streak };
}
/** How many battles in a row this side has lost (0 if it won the last one). */
export function losingStreak(w: World, side: Side) {
  const st = race(w).streak;
  return Math.max(0, side === "yeti" ? st : -st);
}
/**
 * How fast this side learns from a fight (× the lesson): faster the further behind on lore it is, and on a
 * losing streak; a little slower when it's well ahead. This is what keeps the war even: the lead changes hands.
 */
export function catchUp(w: World, side: Side) {
  const r = race(w);
  const gap = r[other(side)] - r[side];
  const g = gap > 0 ? 1 + Math.min(2, gap * 0.6) : 1 / (1 + Math.min(1, -gap * 0.4));
  return g * (1 + Math.min(3, losingStreak(w, side)) * 0.25);
}
/** A fight's lesson (scaled by catchUp). */
export const lesson = (w: World, side: Side, amt: number, at?: { x: number; y: number }) => learn(w, side, amt * catchUp(w, side), at);

/**
 * A battle is over and `winner` won it: the record, the streak, and the lessons (the losers learn more, and
 * more still on a losing streak). Announces the score.
 */
export function battleWon(w: World, winner: Side, at?: { x: number; y: number }, why = "") {
  const r = race(w);
  r.wins[winner]++;
  r.streak = winner === "lava" ? Math.max(0, r.streak) + 1 : Math.min(0, r.streak) - 1;
  const recFlag = `armsRace:rec:${r.wins.yeti}:${r.wins.lava}:${r.streak}`;
  if (r.recFlag) w.flags.delete(r.recFlag);
  w.flags.add(recFlag);
  r.recFlag = recFlag;
  lesson(w, winner, LESSON.win * 2, at);
  lesson(w, other(winner), LESSON.loss * 2, at);
  const n = Math.abs(r.streak);
  const run = n >= 2 ? ` That's ${n} in a row: the ${winner === "lava" ? "Yetis" : "Lava Monsters"} are learning fast from their losses.` : "";
  w.headline(winner === "lava" ? "🔥" : "🧊", `${why ? why + " " : ""}Fire and Ice war: 🔥 Lava Monsters ${r.wins.lava}, Yetis ${r.wins.yeti} 🧊.${run}`, at?.x, at?.y);
}

/* ------------------------------ the lessons (hooked in where the blows land) ------------------------------ */

/** A Yeti was burnt by the Lava Monsters (lavaWar.ts). */
export const yetiBurnt = (w: World) => lesson(w, "yeti", LESSON.hurt);
/** A Lava Monster was hit by Yeti ice. */
export const lavaIced = (w: World) => lesson(w, "lava", LESSON.hurt);

/** A Yeti fell to the Lava Monsters (lavaWar.ts). */
export function yetiFell(w: World, at: { x: number; y: number }) {
  lesson(w, "lava", LESSON.win, at);
  lesson(w, "yeti", LESSON.loss, at);
}

/** A Lava Monster turned to stone (lavaFolk.coolDown): if Yetis were in the fight, both sides learn. */
export function lavaFell(w: World, d: Dino) {
  const yetiThere = w.dinos.some((o) => o.species === "yeti" && !o.owner && o.health > 0 && Math.hypot(o.x - d.x, o.y - d.y) < 500);
  if (!yetiThere) return;
  lesson(w, "yeti", LESSON.win, d);
  lesson(w, "lava", LESSON.loss, d);
}

/** An ice arrow from a Yeti archer lands on a Lava Monster (yetiArms.land). True = handled. */
export function iceArrowHit(w: World, d: Dino, fx = d.x - d.dir * 50, fy = d.y) {
  if (!isLavaFolk(d)) return false;
  // (a lava-stone shield turns it aside: lavaShield.ts)
  if (shieldBlock(w, d, "arrow", fx, fy)) return true;
  coolLava(w, d, ICE_ARROW * iceVsLava(w));
  w.particles.burst(P.Spark, d.x, d.y, 8, 60, { z: sizeOf(d) * 0.6, vz: 40, g: 200, size: 3, max: 0.6, color: "#d9f4ff" });
  lavaIced(w);
  if (!w.flags.has("iceArrows") && w.inView(d.x, d.y, 300)) {
    w.flags.add("iceArrows");
    w.toast("🏹", "Ice arrows! The Yeti archers shoot back at the Lava Monsters: every arrow that hits hisses and cools one down.", d.x, d.y);
  }
  return true;
}

/* ------------------------------ once a second ------------------------------ */

/** From lavaKingdomTick: both sides watch + learn, and (🧊2) the Yetis besiege the Lava Castle. */
export function armsRaceTick(w: World) {
  const r = race(w);
  const yetis = clanYetis(w);
  const lavaFolk = w.dinos.some((d) => isLavaFolk(d) && d.health > 0 && !d.under);
  const wildYeti = yetis.length > 0 || w.dinos.some((d) => d.species === "yeti" && !d.owner && d.health > 0);
  if (lavaFolk && wildYeti) {
    learn(w, "yeti", WATCH);
    learn(w, "lava", WATCH);
  }
  // ice arrows landing on the castle's towers
  if (r.volleys.length) {
    const keep: Race["volleys"] = [];
    for (const v of r.volleys) {
      if (v.at > w.elapsed) keep.push(v);
      else if (frostCastle(w, v.x, v.y, 40, ICE_CHIP * might(w, "yeti"), FREEZE) > 0) lavaIced(w);
    }
    r.volleys = keep;
  }
  if (!siege(w) || !yetis.length) return;
  const castles = lavaCastles(w).filter((c) => c.lit && c.built > 0);
  if (!castles.length) return;
  for (const d of yetis) {
    if (d.state === "sleep" || d.state === "faint" || d.health <= 0) continue;
    // the nearest standing piece of a Lava Castle
    let best: { x: number; y: number; kind: string } | null = null;
    let bd = BOW.r;
    for (const c of castles) {
      c.pieces.forEach((p, i) => {
        if (pieceBuilt(c, i) <= 0) return;
        const dist = Math.hypot(p.x - d.x, p.y - d.y);
        if (dist < bd) {
          bd = dist;
          best = p;
        }
      });
    }
    const piece = best as { x: number; y: number; kind: string } | null;
    if (!piece) continue;
    // right up against it: smash it
    if (bd < 60) {
      if (frostCastle(w, piece.x, piece.y, 50, SMASH * might(w, "yeti"), FREEZE * 0.5) > 0) {
        d.strike = 1;
        d.dir = piece.x > d.x ? 1 : -1;
        w.particles.burst(P.Rock, piece.x, piece.y, 6, 60, { z: 20, vz: 70, g: 200, size: 4, max: 0.7, color: "#2b2126" });
        siegeToast(w, piece);
      }
      continue;
    }
    // an archer in range of a tower: an ice arrow at it (every few seconds)
    if (piece.kind === "tower" && clanArcher(w, d) && !d.hurlCd && practice(w, d, piece.x, piece.y - 40)) {
      d.hurlCd = BOW.cd * 2;
      r.volleys.push({ at: w.elapsed + Math.max(0.15, bd / 560), x: piece.x, y: piece.y });
      siegeToast(w, piece);
    }
  }
}

function siegeToast(w: World, at: { x: number; y: number }) {
  if (w.flags.has("lavaSiege")) return;
  w.flags.add("lavaSiege");
  w.toast("🧊", "The Yetis are besieging the Lava Castle! They smash its walls and towers and shoot ice at the towers to freeze its lava throwers. The Lava Monsters will rebuild what falls...", at.x, at.y);
}
