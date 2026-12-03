import { paintCroc, paintHippo, paintSnake } from "./riverArt";
import { paintLava } from "./lavaArt";
import { paintBeaver } from "./beaverArt";
/* ------------------------------------------------------------------ */
/*  Procedural dinosaur sprites. One painter per body plan; species    */
/*  only supply proportions, colors and feature flags (crests, horns,  */
/*  plates, sails…). Local space: facing +x, feet at y=0, up is -y.    */
/*                                                                      */
/*  Anatomy: necks + tails are real tapering tubes; legs have a thigh, */
/*  a shin and a foot with toes + claws (bird-like hind legs bend      */
/*  backward, pillar legs end in padded feet with nails); heads have   */
/*  a jaw that opens, rows of teeth, nostrils, a brow and a reptile    */
/*  eye. The hide (dinoHide.ts) is mapped onto each part as it is      */
/*  drawn, so scales wrap the body instead of floating over it.        */
/*                                                                      */
/*  Motion (dinoMotion.ts) feeds the optional pose fields: bob, pitch, */
/*  tail lift, turning, breathing; the painters apply them so feet     */
/*  stay planted while the body moves over them.                       */
/* ------------------------------------------------------------------ */
import type { BodyPlan, SpeciesDef, SpeciesId } from "../sim/types";
import { Q } from "./quality";
import { hideFrame, hideLimb, hideTorso, hideTube, skinOf, tubePts, type HideCtx, type TubePt } from "./dinoHide";

export interface DinoPose {
  /** walk cycle phase (radians) */
  walk: number;
  /** 0..1 leg swing amount */
  stride: number;
  headDown: number;
  headUp: number;
  mouth: number;
  /** 0..1 lying down (sleep / wallow) */
  lie: number;
  /** 0..1 knocked onto its side */
  flip: number;
  eyesClosed: boolean;
  dangle: boolean;
  /** seconds, for idle motion */
  t: number;
  /** pterosaurs */
  flying: boolean;
  wing: number;
  /** mosasaur: 0 = leaping clear, 1 = cruising underwater */
  submerged: number;
  baby: number;
  muddy: number;
  tailSwing: number;
  /** a Lava Monster (lavaArt.ts): how hot it is, how deep it sits in a lava pool, how far it's wound up to throw */
  heat?: number;
  sink?: number;
  wind?: number;
  /** cheering / sliding down a lava flow (arms up, bouncing) */
  joy?: number;
  /** set solid: a stone statue of itself */
  stone?: boolean;
  /** a Stone Person (sim/stoneFolk.ts): living rock. How broken it is (0 whole … 1 about to fall apart); undefined = not one */
  golem?: number;
  /** a Stone Person's rock fist driven forward (1 = the blow lands) */
  punch?: number;
  /** the Lava King's crown of fire (lavaArt.ts; 1 = worn) */
  crown?: number;
  /** the Lava King's arms (sim/lavaKing.ts): flame sword + obsidian bow; seat = how high his throne lifts him (px) */
  sword?: boolean;
  seat?: number;
  swing?: number;
  point?: number;
  draw?: number;
  /** the Lava King heaving a big lava spear back over his head (0..1) */
  heave?: number;
  raise?: number;
  /** a Lava Monster's war arms against the Yetis (sim/lavaWar.ts): lava bow (uses `draw`) or lava spear (`thrust` 0..1) */
  arms?: "bow" | "spear";
  thrust?: number;
  /** a Lava Monster's lava-stone shield (sim/lavaShield.ts): how much is left (0..1) and a flash when struck (1 → 0) */
  shield?: number;
  shieldHit?: number;
  /** a Lava Monster's lava suit + helmet (sim/lavaArmor.ts): how much of each is left (0..1) and a flash when struck */
  suit?: number;
  helm?: number;
  armorHit?: number;
  /** a Lava Monster down on one knee before its king (0..1) */
  kneel?: number;
  /** a Lava Monster charged up from a dip in a lava river (0..1): a white-hot glow round it */
  charge?: number;
  /** a Lava Monster in a dark hooded ritual robe (sim/smokeMonsters.ts; 1 = wearing it) */
  robe?: number;
  /** a beaver (beaverArt.ts): a stick in its teeth, or a fish in its paws */
  hold?: "stick" | "fish";
  /* ---- motion (dinoMotion.ts): all optional, neutral when missing ---- */
  /** body bounce on the footfalls, px (+ = down); the feet stay planted */
  bob?: number;
  /** body lean, radians (+ = nose down: into a sprint or a charge) */
  pitch?: number;
  /** -1..1 the tail's spring (+ = lifted) */
  tailLift?: number;
  /** idle-motion speed (slow on the giants) */
  tempo?: number;
  breathRate?: number;
  breathAmp?: number;
  /** 0.28..1 how wide the body reads (narrows as it turns round) */
  face?: number;
  /** px the whole animal is thrown forward (a bite, a horn thrust) or back (a flinch) */
  lunge?: number;
  /** 0..1 how much the head ignores the bob (head stabilisation) */
  steady?: number;
  /** -1..1 a glance up / down (pupils) */
  look?: number;
  /* ---- the individual's hide (renderer.ts) ---- */
  seed?: number;
  scars?: number;
  wound?: number;
  wet?: number;
  dust?: number;
  snowy?: number;
}

export const restPose = (): DinoPose => ({
  walk: 0,
  stride: 0,
  headDown: 0,
  headUp: 0,
  mouth: 0,
  lie: 0,
  flip: 0,
  eyesClosed: false,
  dangle: false,
  t: 0,
  flying: false,
  wing: 0,
  submerged: 1,
  baby: 0,
  muddy: 0,
  tailSwing: 0,
});

/** Where things sit on the animal after it's drawn (feet at 0,0, in the caller's space: facing + turn applied). */
export interface DinoFrame {
  /** false when it's knocked over / dangling (nothing should be strapped to it right now) */
  ok: boolean;
  /** the top of the back where a saddle / load sits */
  saddleX: number;
  saddleY: number;
  /** horizontal scale the body was drawn with (facing × turn) */
  sx: number;
  /** torso half-length + half-depth (sizes harnesses + loads to the body) */
  rx: number;
  ry: number;
  /** the head (bite impacts, breath) */
  headX: number;
  headY: number;
  /** lean, for a rider */
  pitch: number;
}

const shadeCache = new Map<string, string>();
/** Lighten (+) or darken (-) a hex color. */
export function shade(hex: string, amt: number) {
  const key = hex + amt;
  const hit = shadeCache.get(key);
  if (hit) return hit;
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
  const out = `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
  shadeCache.set(key, out);
  return out;
}

const OUTLINE = "rgba(35,28,22,0.55)";
/** the softer contour used when bodies are shaded (the form does the work, not the line) */
const OUTLINE_SOFT = "rgba(30,22,18,0.42)";
const BONE = "#efe6cf";
const BONE_DARK = "#b9a888";
const KERATIN = "#3a2f27";

const toneCache = new Map<string, string>();
/** Lighten (+) or darken (-) a colour given as #hex or rgb(). */
function tone(col: string, amt: number) {
  const key = col + "|" + amt;
  const hit = toneCache.get(key);
  if (hit) return hit;
  let r = 0;
  let g = 0;
  let b = 0;
  if (col.charCodeAt(0) === 35) {
    const n = parseInt(col.slice(1), 16);
    r = (n >> 16) & 255;
    g = (n >> 8) & 255;
    b = n & 255;
  } else {
    const m = col.match(/[\d.]+/g);
    if (!m || m.length < 3) return col;
    r = +m[0];
    g = +m[1];
    b = +m[2];
  }
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
  const out = `rgb(${f(r)},${f(g)},${f(b)})`;
  if (toneCache.size > 4000) toneCache.clear();
  toneCache.set(key, out);
  return out;
}

/** Device pixels per world pixel in the main view right now (1 for portraits and films). */
let viewDensity = 1;
/**
 * The world renderer says how big things are on screen while it draws a frame (and puts it back to 1 after):
 * a dinosaur a few pixels tall skips the gradient shading and scale texture nobody could see.
 */
export function setDinoView(density: number) {
  viewDensity = density;
  hideFrame();
}

/** Top-lit body gradients, per canvas (a gradient belongs to the context that made it), keyed by colour + size. */
const gradCache = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasGradient>>();

/**
 * The fill for a body part of this colour: lit from above, falling into shade toward the ground.
 * It spans the whole animal (feet at 0, back at -top), so the back, flanks and legs shade as one form.
 */
function lit(k: Ctx2, color: string): string | CanvasGradient {
  if (!k.shaded || color.charCodeAt(0) !== 35 && color.charCodeAt(0) !== 114) return color;
  let m = gradCache.get(k.c);
  if (!m) {
    m = new Map();
    gradCache.set(k.c, m);
  }
  const Lq = Math.max(4, Math.round(k.L / 3) * 3);
  const key = color + "|" + Lq + "|" + k.top;
  let g = m.get(key);
  if (!g) {
    if (m.size > 600) m.clear();
    g = k.c.createLinearGradient(0, -Lq * k.top, 0, Lq * 0.02);
    g.addColorStop(0, tone(color, 0.22));
    g.addColorStop(0.36, tone(color, 0.05));
    g.addColorStop(0.7, tone(color, -0.1));
    g.addColorStop(1, tone(color, -0.32));
    m.set(key, g);
  }
  return g;
}

interface Ctx2 extends HideCtx {
  def: SpeciesDef;
  p: DinoPose;
  dark: string;
  lw: number;
  /** how tall the animal stands, as a fraction of its length (where the light falls off from) */
  top: number;
  /** a big, heavy-built animal (thicker neck + legs, bigger teeth) */
  heavy: boolean;
  /** dromaeosaur sickle claw on the second toe */
  sickle: boolean;
  /** iris colour */
  iris: string;
  /** recorded by the painter: the torso + the head (for the frame) */
  tor: { cx: number; cy: number; rx: number; ry: number; tilt: number } | null;
  head: { x: number; y: number } | null;
}

function fillStroke(k: Ctx2, fill: string) {
  k.c.fillStyle = lit(k, fill);
  k.c.fill();
  if (!k.fine) return;
  k.c.strokeStyle = k.shaded ? OUTLINE_SOFT : OUTLINE;
  k.c.lineWidth = k.lw;
  k.c.stroke();
}

function limb(k: Ctx2, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, w0: number, w1: number, color: string) {
  const c = k.c;
  c.lineCap = "round";
  c.lineJoin = "round";
  if (!k.fine) {
    // small on screen: the whole limb in one stroke
    c.strokeStyle = lit(k, color);
    c.lineWidth = (w0 + w1) * 0.5;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
    return;
  }
  c.strokeStyle = k.shaded ? OUTLINE_SOFT : OUTLINE;
  c.lineWidth = w0 + k.lw * 2;
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
  c.lineWidth = w1 + k.lw * 2;
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
  c.strokeStyle = lit(k, color);
  c.lineWidth = w0;
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
  c.lineWidth = w1;
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
  // scale bands across the near legs
  if (color === k.body) {
    hideLimb(k, x0, y0, x1, y1, w0);
    hideLimb(k, x1, y1, x2, y2, w1);
  }
}

/** The thigh: a tapering mass of muscle, broad where it joins the hip and narrowing down to the knee. */
function thigh(k: Ctx2, hx: number, hy: number, kx: number, ky: number, thick: number, color: string) {
  const len = Math.hypot(kx - hx, ky - hy) || 1;
  const c = k.c;
  const ux = (kx - hx) / len;
  const uy = (ky - hy) / len;
  const nx = -uy;
  const ny = ux;
  const r0 = thick * (k.heavy ? 0.7 : 0.62);
  const r1 = thick * 0.36;
  // (the muscle bellies out a little in front, toward the knee: a drumstick, not a tube)
  c.beginPath();
  c.moveTo(hx + nx * r0, hy + ny * r0);
  c.quadraticCurveTo(hx + ux * len * 0.55 + nx * r0 * 1.15, hy + uy * len * 0.55 + ny * r0 * 1.15, kx + nx * r1, ky + ny * r1);
  // (both end caps wrap round the outside: past the knee, and up over the hip)
  c.arc(kx, ky, r1, Math.atan2(ny, nx), Math.atan2(-ny, -nx), true);
  c.quadraticCurveTo(hx + ux * len * 0.45 - nx * r0 * 0.9, hy + uy * len * 0.45 - ny * r0 * 0.9, hx - nx * r0, hy - ny * r0);
  c.arc(hx, hy, r0, Math.atan2(-ny, -nx), Math.atan2(ny, nx), true);
  c.closePath();
  fillStroke(k, color);
  if (k.shaded && k.fine && color === k.body && k.L * viewDensity > 140) {
    // the muscle's sheen along its front
    c.strokeStyle = "rgba(255,250,235,0.16)";
    c.lineWidth = Math.max(0.7 / viewDensity, thick * 0.1);
    c.beginPath();
    c.moveTo(hx + ux * len * 0.15 + nx * r0 * 0.6, hy + uy * len * 0.15 + ny * r0 * 0.6);
    c.quadraticCurveTo(hx + ux * len * 0.5 + nx * r0 * 0.85, hy + uy * len * 0.5 + ny * r0 * 0.85, hx + ux * len * 0.8 + nx * r1 * 0.7, hy + uy * len * 0.8 + ny * r1 * 0.7);
    c.stroke();
  }
}

/** Three forward toes ending in claws (a dromaeosaur's big sickle claw held up off the ground). */
function toes(k: Ctx2, fx: number, fy: number, legH: number, thick: number, color: string, near: boolean) {
  const c = k.c;
  const tl = legH * 0.17;
  if (!k.fine || thick * viewDensity < (near ? 5.5 : 9)) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(fx + legH * 0.06, fy - legH * 0.03, legH * 0.13, legH * 0.05, 0, 0, Math.PI * 2);
    c.fill();
    return;
  }
  const w = Math.max(0.8 / viewDensity, thick * 0.3);
  const lens = [0.75, 1, 0.86];
  c.lineCap = "round";
  c.strokeStyle = k.shaded ? OUTLINE_SOFT : OUTLINE;
  c.lineWidth = w + k.lw * 2;
  c.beginPath();
  for (let i = 0; i < 3; i++) {
    c.moveTo(fx - tl * 0.15, fy - legH * 0.035);
    c.lineTo(fx + tl * lens[i], fy - legH * (0.012 + i * 0.006));
  }
  c.stroke();
  c.strokeStyle = lit(k, color);
  c.lineWidth = w;
  c.stroke();
  // claws: dark hooked keratin on a predator, blunt hooves on a plant-eater
  const carn = k.def.diet !== "herbivore";
  c.fillStyle = carn ? KERATIN : tone(k.def.look.body, -0.5);
  c.beginPath();
  for (let i = 0; i < 3; i++) {
    const x = fx + tl * lens[i];
    const y = fy - legH * (0.012 + i * 0.006);
    const cw = w * (carn ? 0.9 : 0.75);
    c.moveTo(x - cw * 0.2, y - cw * 0.55);
    c.quadraticCurveTo(x + cw * (carn ? 1.5 : 0.9), y - cw * 0.45, x + cw * (carn ? 1.25 : 0.8), y + cw * 0.5);
    c.lineTo(x - cw * 0.2, y + cw * 0.45);
    c.closePath();
  }
  c.fill();
  if (k.sickle && near) {
    // the killing claw, held up and back
    const x = fx + tl * 0.22;
    const y = fy - legH * 0.06;
    c.fillStyle = KERATIN;
    c.beginPath();
    c.moveTo(x - w * 0.4, y + w * 0.2);
    c.quadraticCurveTo(x + w * 0.4, y - w * 2.8, x + w * 2.2, y - w * 2.2);
    c.quadraticCurveTo(x + w * 0.8, y - w * 1.4, x + w * 0.6, y + w * 0.3);
    c.closePath();
    c.fill();
  }
}

/**
 * Bird-like hind leg: a muscular thigh forward to the knee, the shin back to a raised ankle, the long foot bones
 * down to toes on the ground. The foot is planted on the ground line; the hip can bob above it.
 */
function bipedLeg(k: Ctx2, hx: number, hy: number, legH: number, phase: number, color: string, thick: number) {
  const { p } = k;
  const near = color === k.body;
  const sw = Math.sin(phase) * p.stride;
  const lift = Math.max(0, Math.cos(phase)) * p.stride * legH * 0.22;
  const footX = hx + sw * legH * 0.55;
  const footY = -lift;
  const kneeX = hx + legH * 0.17 + sw * legH * 0.3;
  const kneeY = hy + legH * 0.44 - lift * 0.3;
  const ankX = footX - legH * 0.13 + lift * 0.3;
  const ankY = footY - legH * 0.27;
  limb(k, kneeX, kneeY, ankX, ankY, footX, footY - legH * 0.03, thick * 0.62, thick * 0.42, color);
  toes(k, footX, footY, legH, thick, color, near);
  thigh(k, hx, hy, kneeX, kneeY, thick, color);
}

/** Pillar leg for quadrupeds: a heavy column with a joint, ending in a broad padded foot with nails. */
function pillarLeg(k: Ctx2, hx: number, hy: number, legH: number, phase: number, color: string, thick: number) {
  const { p } = k;
  const sw = Math.sin(phase) * p.stride;
  const lift = Math.max(0, Math.cos(phase)) * p.stride * legH * 0.18;
  const footX = hx + sw * legH * 0.35;
  limb(k, hx, hy, hx + sw * legH * 0.15, hy + (0 - lift - hy) * 0.5, footX, -lift, thick, thick * 0.85, color);
  // the shoulder / haunch where the leg joins the body (mostly tucked inside the torso: it thickens the join)
  if (k.fine && color === k.body && thick * viewDensity > 9) {
    k.c.beginPath();
    k.c.ellipse(hx + sw * legH * 0.04, hy + thick * 0.2, thick * 0.66, thick * 0.85, 0, 0, Math.PI * 2);
    k.c.fillStyle = lit(k, color);
    k.c.fill();
  }
  k.c.fillStyle = shade(k.def.look.body, -0.35);
  k.c.beginPath();
  k.c.ellipse(footX + thick * 0.1, -lift - thick * 0.1, thick * 0.58, thick * 0.23, 0, 0, Math.PI * 2);
  k.c.fill();
  // (toes are a tenth of the leg's width: on a small animal there's nothing to see)
  if (thick * viewDensity < 7) return;
  // Separate toes and short pale claws make the foot read as a heavy planted limb.
  k.c.strokeStyle = shade(k.def.look.body, -0.48);
  k.c.lineWidth = Math.max(0.8, thick * 0.07);
  k.c.beginPath();
  for (const toe of TOES) {
    k.c.moveTo(footX + thick * toe, -lift - thick * 0.08);
    k.c.lineTo(footX + thick * (toe + 0.12), -lift - thick * 0.015);
  }
  k.c.stroke();
  k.c.fillStyle = "#e5d9b9";
  k.c.beginPath();
  for (const toe of TOES) {
    k.c.moveTo(footX + thick * (toe + 0.11), -lift - thick * 0.02);
    k.c.lineTo(footX + thick * (toe + 0.24), -lift + thick * 0.015);
    k.c.lineTo(footX + thick * (toe + 0.1), -lift + thick * 0.01);
    k.c.closePath();
  }
  k.c.fill();
}
const TOES = [-0.25, 0.05, 0.32];

/**
 * How far a planted foot travels back per half stride at full stride (body lengths × L): the motion layer
 * advances the walk phase by distance over this, so feet don't skate.
 */
const LEG_FRAC: Partial<Record<BodyPlan, [number, number]>> = {
  // [leg length as a fraction of L, swing amplitude as a fraction of leg length]
  theropod: [0.29, 0.55],
  hadrosaur: [0.29, 0.55],
  pachy: [0.32, 0.55],
  pterosaur: [0.18, 0.55],
  sauropod: [0.29, 0.35],
  ceratopsian: [0.2, 0.35],
  stegosaur: [0.23, 0.35],
  ankylosaur: [0.16, 0.35],
  camel: [0.37, 0.35],
  cat: [0.25, 0.35],
  goat: [0.3, 0.35],
  canine: [0.27, 0.38],
  scorpion: [0.17, 0.35],
  yeti: [0.32, 0.38],
};
export function footSweep(def: SpeciesDef, L: number) {
  const f = LEG_FRAC[def.plan] ?? [0.25, 0.4];
  return L * f[0] * (def.shape.legs ?? 1) * f[1];
}

/** Fill (and line) a tapering tube along its sampled centre line, with a rounded tip. */
function tube(k: Ctx2, pts: TubePt[], color: string) {
  const c = k.c;
  const n = pts.length;
  const lx: number[] = TMP_LX;
  const ly: number[] = TMP_LY;
  const rx: number[] = TMP_RX;
  const ry: number[] = TMP_RY;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    lx[i] = pts[i].x + nx * pts[i].r;
    ly[i] = pts[i].y + ny * pts[i].r;
    rx[i] = pts[i].x - nx * pts[i].r;
    ry[i] = pts[i].y - ny * pts[i].r;
  }
  c.beginPath();
  c.moveTo(lx[0], ly[0]);
  for (let i = 1; i < n - 1; i++) c.quadraticCurveTo(lx[i], ly[i], (lx[i] + lx[i + 1]) / 2, (ly[i] + ly[i + 1]) / 2);
  c.lineTo(lx[n - 1], ly[n - 1]);
  // round the tip
  const e = pts[n - 1];
  const p = pts[n - 2];
  const el = Math.hypot(e.x - p.x, e.y - p.y) || 1;
  c.quadraticCurveTo(e.x + ((e.x - p.x) / el) * e.r * 1.8, e.y + ((e.y - p.y) / el) * e.r * 1.8, rx[n - 1], ry[n - 1]);
  for (let i = n - 2; i > 0; i--) c.quadraticCurveTo(rx[i], ry[i], (rx[i] + rx[i - 1]) / 2, (ry[i] + ry[i - 1]) / 2);
  c.lineTo(rx[0], ry[0]);
  c.closePath();
  fillStroke(k, color);
}
const TMP_LX: number[] = [];
const TMP_LY: number[] = [];
const TMP_RX: number[] = [];
const TMP_RY: number[] = [];
const TUBE: TubePt[] = [];

/** The colour pattern, the hide and the mud over a torso (and the torso remembered for the frame). */
function skin(k: Ctx2, cx: number, cy: number, rx: number, ry: number, tilt: number, clip?: () => void) {
  if (!k.tor) k.tor = { cx, cy, rx, ry, tilt };
  pattern(k, cx, cy - ry * 0.2, rx, ry * 0.8, tilt);
  if (clip) {
    // a body that isn't an ellipse (the ankylosaur's dome): cut the hide to its real outline
    k.c.save();
    clip();
    k.c.clip();
    hideTorso(k, cx, cy, rx, ry, tilt, true);
    k.c.restore();
  } else hideTorso(k, cx, cy, rx, ry, tilt);
  mud(k, cx, cy, rx, ry);
}

/** Pattern + mud only (fur and hair: no scales). */
function coat(k: Ctx2, cx: number, cy: number, rx: number, ry: number, tilt: number) {
  if (!k.tor) k.tor = { cx, cy, rx, ry, tilt };
  pattern(k, cx, cy - ry * 0.2, rx, ry * 0.8, tilt);
  mud(k, cx, cy, rx, ry);
}

/**
 * A reptile eye: a dark socket, a coloured iris with a slit (hunters) or round pupil, a glint, and an upper lid
 * that sits low and level when it's calm and drops into a scowl when it's angry.
 */
function eye(k: Ctx2, x: number, y: number, r: number, angry: boolean) {
  const c = k.c;
  const big = r * (1 + k.p.baby * 0.6);
  if (big * viewDensity < 1.2) {
    // a pixel or two across: one dark dot says "eye"
    if (k.p.eyesClosed) return;
    c.fillStyle = "#1d1813";
    c.beginPath();
    c.arc(x + big * 0.15, y, big * 0.8, 0, Math.PI * 2);
    c.fill();
    return;
  }
  // the socket
  c.fillStyle = tone(k.def.look.body, -0.4);
  c.beginPath();
  c.ellipse(x, y, big * 1.3, big * 1.12, 0, 0, Math.PI * 2);
  c.fill();
  if (k.p.eyesClosed) {
    c.strokeStyle = "#1d1813";
    c.lineWidth = Math.max(1 / viewDensity, big * 0.42);
    c.beginPath();
    c.arc(x, y, big * 0.8, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();
    return;
  }
  const fine = big * viewDensity > 2.6;
  c.fillStyle = fine ? k.iris : "#fffdf4";
  c.beginPath();
  c.arc(x, y, big, 0, Math.PI * 2);
  c.fill();
  const look = (k.p.look ?? 0) * -0.25 + (k.p.headUp > 0.5 ? -0.25 : 0.05);
  c.fillStyle = "#14100c";
  c.beginPath();
  if (fine && k.def.diet !== "herbivore") c.ellipse(x + big * 0.18, y + big * look, big * 0.22, big * 0.78, 0, 0, Math.PI * 2);
  else c.arc(x + big * 0.22, y + big * look, big * (fine ? 0.5 : 0.55), 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.92)";
  c.beginPath();
  c.arc(x + big * 0.42, y - big * 0.34, big * 0.2, 0, Math.PI * 2);
  c.fill();
  if (!fine) return;
  // the upper lid (and the brow over it): level when calm, a hard slant when angry
  c.fillStyle = tone(k.def.look.body, -0.12);
  c.beginPath();
  if (angry) {
    c.moveTo(x - big * 1.25, y - big * 1.2);
    c.lineTo(x + big * 1.25, y - big * 1.2);
    c.lineTo(x + big * 1.2, y - big * 0.05);
    c.lineTo(x - big * 1.2, y - big * 0.75);
  } else {
    c.moveTo(x - big * 1.2, y - big * 1.2);
    c.lineTo(x + big * 1.2, y - big * 1.2);
    c.lineTo(x + big * 1.15, y - big * 0.62);
    c.quadraticCurveTo(x, y - big * 0.9, x - big * 1.15, y - big * 0.62);
  }
  c.closePath();
  c.fill();
}

function pattern(k: Ctx2, cx: number, cy: number, rx: number, ry: number, rot: number) {
  const { c, def } = k;
  if (def.look.pattern === "none") return;
  c.save();
  c.beginPath();
  c.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
  c.clip();
  c.fillStyle = def.look.accent;
  c.globalAlpha *= 0.32;
  // (all the stripes / spots in one path: one fill for the lot)
  c.beginPath();
  if (def.look.pattern === "stripes" || def.look.pattern === "bands") {
    const n = def.look.pattern === "stripes" ? 6 : 4;
    const w = def.look.pattern === "stripes" ? rx * 0.12 : rx * 0.2;
    for (let i = 0; i < n; i++) {
      const x = cx - rx + ((i + 0.6) / n) * rx * 2;
      // stripes wrap the body: wide over the back, tapering down the flank
      c.moveTo(x - w, cy - ry * 1.1);
      c.quadraticCurveTo(x, cy - ry * 1.25, x + w, cy - ry * 1.1);
      c.quadraticCurveTo(x + w * 0.5, cy - ry * 0.3, x + w * 0.2, cy + ry * 0.3);
      c.lineTo(x - w * 0.4, cy + ry * 0.3);
      c.quadraticCurveTo(x - w * 0.6, cy - ry * 0.3, x - w, cy - ry * 1.1);
      c.closePath();
    }
  } else {
    for (let i = 0; i < 7; i++) {
      const sx = cx - rx * 0.7 + ((i * 37) % 10) / 10 * rx * 1.4;
      const sy = cy - ry * 0.6 + ((i * 53) % 10) / 10 * ry * 0.8;
      const sr = ry * (0.12 + ((i * 7) % 3) * 0.05);
      // spots foreshorten toward the edge of the body
      const squash = 0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - ((sx - cx) / rx) ** 2));
      c.moveTo(sx + sr * squash, sy);
      c.ellipse(sx, sy, sr * squash, sr * (0.75 + squash * 0.25), 0, 0, Math.PI * 2);
    }
  }
  c.fill();
  c.restore();
}

function mud(k: Ctx2, cx: number, cy: number, rx: number, ry: number) {
  if (k.p.muddy < 0.15) return;
  const c = k.c;
  c.fillStyle = `rgba(100,70,40,${0.55 * k.p.muddy})`;
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const mx = cx + (((i * 41) % 13) / 13 - 0.5) * rx * 1.6;
    c.moveTo(mx + rx * 0.16, cy + (((i * 29) % 7) / 7 - 0.3) * ry);
    c.ellipse(mx, cy + (((i * 29) % 7) / 7 - 0.3) * ry, rx * 0.16, ry * 0.2, 0, 0, Math.PI * 2);
  }
  c.fill();
}

/**
 * A tapering tail from the body's rear (x0, between yTop and yBot) to the tip. It sways slowly (slower on the
 * heavy ones), lifts and drops on its spring (pose.tailLift) and swings when it's used as a weapon.
 */
function tail(k: Ctx2, x0: number, yTop: number, yBot: number, tipX: number, tipY: number) {
  const { L, p } = k;
  const tempo = p.tempo ?? 1;
  const sway = Math.sin(p.t * 2.2 * tempo + p.walk * 0.5) * L * 0.018 + p.tailSwing * L * 0.12;
  const lift = (p.tailLift ?? 0) * L * 0.07;
  const y0 = (yTop + yBot) / 2;
  const r0 = Math.abs(yBot - yTop) / 2;
  const ty = tipY + sway - lift;
  // the middle of the tail carries the lift less than the tip does (it bends, not pivots)
  const cy = y0 + (ty - y0) * 0.3 + L * 0.012 - lift * 0.35 + sway * 0.4;
  const pts = tubePts(x0, y0, (x0 + tipX) / 2, cy, tipX, ty, r0, Math.max(0.6, r0 * 0.07), k.fine ? 10 : 5, TUBE);
  tube(k, pts, k.body);
  hideTube(k, pts, "tail");
  return { tipX, tipY: ty };
}

/** A neck from its base in the chest to the back of the head: a tapering tube with scale rings + throat folds. */
function neck(k: Ctx2, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, r0: number, r1: number) {
  const pts = tubePts(x0, y0, cx, cy, x1, y1, r0, r1, k.fine ? 8 : 4, TUBE);
  tube(k, pts, k.body);
  hideTube(k, pts, "neck");
}

/* ---------------------------- body plans ---------------------------- */

function theropod(k: Ctx2) {
  const { c, L, def, p } = k;
  const s = def.shape;
  const lie = p.lie;
  const bob = (p.bob ?? 0) * (1 - lie);
  const legH = L * 0.27 * (s.legs ?? 1) * (1 - lie * 0.8);
  const hipX = -L * 0.06;
  const hipY = -legH - L * 0.02 + bob;
  const bodyCx = L * 0.04;
  const bodyCy = hipY - L * (k.heavy ? 0.055 : 0.05);
  const rx = L * (k.heavy ? 0.21 : 0.2);
  const ry = L * (k.heavy ? 0.122 : 0.102);
  const tilt = -0.12 + p.headDown * 0.25 - p.headUp * 0.25 + (p.pitch ?? 0);
  const thick = L * 0.075 * (k.heavy ? 1.12 : 1);

  // far leg
  if (lie < 0.9) bipedLeg(k, hipX, hipY, -hipY, p.walk + Math.PI, k.dark, thick);

  // sail sits behind the body
  if (s.sail) {
    c.beginPath();
    c.moveTo(bodyCx - rx * 0.9, bodyCy - ry * 0.6);
    c.bezierCurveTo(bodyCx - rx * 0.6, bodyCy - ry * 4.2, bodyCx + rx * 0.6, bodyCy - ry * 4.2, bodyCx + rx * 0.95, bodyCy - ry * 0.6);
    c.closePath();
    fillStroke(k, shade(def.look.accent, -0.05));
    // the long spines that hold it up, and the skin between them
    c.strokeStyle = shade(def.look.accent, -0.35);
    c.lineWidth = k.lw;
    c.beginPath();
    for (let i = 1; i < 7; i++) {
      const x = bodyCx - rx * 0.9 + (i / 7) * rx * 1.85;
      c.moveTo(x, bodyCy - ry * 0.5);
      c.lineTo(x + (i - 3.5) * L * 0.004, bodyCy - ry * (1.2 + Math.sin((i / 7) * Math.PI) * 2.6));
    }
    c.stroke();
    if (k.shaded) {
      c.strokeStyle = "rgba(255,240,220,0.2)";
      c.lineWidth = Math.max(1 / viewDensity, L * 0.01);
      c.beginPath();
      c.moveTo(bodyCx - rx * 0.75, bodyCy - ry * 1.6);
      c.bezierCurveTo(bodyCx - rx * 0.5, bodyCy - ry * 3.9, bodyCx + rx * 0.5, bodyCy - ry * 3.9, bodyCx + rx * 0.8, bodyCy - ry * 1.6);
      c.stroke();
    }
  }

  // tail
  const tailLen = L * 0.52 * (s.tail ?? 1);
  const t = tail(k, bodyCx - rx * 0.7, bodyCy - ry * 0.78, bodyCy + ry * 0.58, bodyCx - rx - tailLen, bodyCy - L * 0.02 + lie * L * 0.08);
  if (s.feathers) {
    c.strokeStyle = def.look.accent;
    c.lineWidth = k.lw * 1.6;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      c.moveTo(t.tipX + i * L * 0.03, t.tipY);
      c.lineTo(t.tipX + i * L * 0.03 - L * 0.04, t.tipY - L * 0.04 + i * L * 0.025);
    }
    c.stroke();
  }

  // neck + head (the neck goes in before the body, so it grows out of the chest)
  const neckBaseX = bodyCx + rx * 0.72;
  const neckBaseY = bodyCy - ry * 0.35;
  const headSize = L * 0.1 * (s.head ?? 1) * (1 + p.baby * 0.35);
  const ang = -0.6 + p.headDown * 1.2 - p.headUp * 0.9 + (p.pitch ?? 0) * 0.6;
  const neckLen = L * 0.13;
  const steady = (p.steady ?? 0) * bob;
  const hx = neckBaseX + Math.cos(ang) * neckLen + lie * L * 0.05;
  const hy = neckBaseY + Math.sin(ang) * neckLen + lie * L * 0.08 - steady;
  const nr = L * (k.heavy ? 0.058 : 0.045);
  neck(k, neckBaseX - L * 0.05, neckBaseY + L * 0.025, neckBaseX + Math.cos(ang) * neckLen * 0.35, neckBaseY + Math.sin(ang) * neckLen * 0.6 - L * 0.02, hx - headSize * 0.25, hy + headSize * 0.05, nr, headSize * 0.38);

  // body
  c.beginPath();
  c.ellipse(bodyCx, bodyCy, rx, ry, tilt, 0, Math.PI * 2);
  fillStroke(k, k.body);
  c.beginPath();
  c.ellipse(bodyCx + rx * 0.15, bodyCy + ry * 0.45, rx * 0.7, ry * 0.45, tilt, 0, Math.PI * 2);
  c.fillStyle = k.belly;
  c.fill();
  skin(k, bodyCx, bodyCy, rx, ry, tilt);

  // near leg
  if (lie < 0.9) bipedLeg(k, hipX + L * 0.02, hipY, -hipY, p.walk, k.body, thick * 1.1);
  else {
    c.beginPath();
    c.ellipse(hipX, -L * 0.03, L * 0.1, L * 0.05, 0, 0, Math.PI * 2);
    fillStroke(k, k.body);
  }

  // arm: shoulder, elbow, a clawed hand (two stubby fingers on the giants)
  const armLen = L * 0.12 * (s.arms ?? 0.5);
  const ax = bodyCx + rx * 0.6;
  const ay = bodyCy + ry * 0.2;
  const armSw = Math.sin(p.walk * 0.5 + p.t * 2 * (p.tempo ?? 1)) * 0.2;
  const handX = ax + armLen * (1 + armSw);
  const handY = ay + armLen * 0.4;
  limb(k, ax, ay, ax + armLen * 0.5, ay + armLen * (0.6 + armSw), handX, handY, L * 0.03, L * 0.022, k.body);
  if (k.fine && armLen * viewDensity > 8) {
    c.strokeStyle = KERATIN;
    c.lineWidth = Math.max(0.7 / viewDensity, L * 0.007);
    c.lineCap = "round";
    c.beginPath();
    const fingers = (s.arms ?? 0.5) < 0.45 ? 2 : 3;
    for (let i = 0; i < fingers; i++) {
      const fx = handX + L * 0.004 * i;
      const fy = handY + L * 0.006 * i;
      c.moveTo(fx, fy);
      c.quadraticCurveTo(fx + L * 0.02, fy + L * 0.003, fx + L * 0.018, fy + L * 0.02);
    }
    c.stroke();
  }
  if (s.feathers) {
    c.strokeStyle = def.look.accent;
    c.lineWidth = k.lw * 1.5;
    c.beginPath();
    for (let i = 0; i < 3; i++) {
      c.moveTo(ax + armLen * (0.3 + i * 0.25), ay + armLen * 0.5);
      c.lineTo(ax + armLen * (0.1 + i * 0.25), ay + armLen * 1.1);
    }
    c.stroke();
  }
  if (s.thumb) {
    c.fillStyle = BONE;
    c.beginPath();
    c.moveTo(ax + armLen, ay + armLen * 0.35);
    c.lineTo(ax + armLen * 1.3, ay + armLen * 0.1);
    c.lineTo(ax + armLen * 1.05, ay + armLen * 0.55);
    c.fill();
  }

  // head
  drawTheropodHead(k, hx, hy, headSize, ang * 0.5);
}

function drawTheropodHead(k: Ctx2, hx: number, hy: number, hs: number, rot: number) {
  const { c, def, p } = k;
  const s = def.shape;
  const snout = hs * 1.25 * (s.snout ?? 1);
  const carn = def.diet !== "herbivore";
  k.head = { x: hx + Math.cos(rot) * snout * 0.6, y: hy + Math.sin(rot) * snout * 0.6 };
  c.save();
  c.translate(hx, hy);
  c.rotate(rot);
  const jawOpen = p.mouth * 0.5;
  const detail = k.fine && hs * viewDensity > 10;

  // crests behind the skull
  if (s.crest === "double") {
    c.fillStyle = def.look.accent;
    for (const off of [0, hs * 0.18]) {
      c.beginPath();
      c.moveTo(-hs * 0.3 + off, -hs * 0.45);
      c.quadraticCurveTo(hs * 0.2 + off, -hs * 1.6, hs * 1.0 + off * 0.3, -hs * 0.4);
      c.closePath();
      c.fill();
      c.strokeStyle = OUTLINE;
      c.lineWidth = k.lw;
      c.stroke();
    }
  }
  // lower jaw: hinged at the back of the skull, opening down
  c.save();
  c.translate(-hs * 0.1, hs * 0.15);
  c.rotate(jawOpen);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(snout * 0.95, hs * 0.05);
  c.quadraticCurveTo(snout, hs * 0.35, snout * 0.7, hs * 0.38);
  c.quadraticCurveTo(snout * 0.3, hs * (k.heavy ? 0.5 : 0.42), 0, hs * 0.4);
  c.closePath();
  fillStroke(k, k.belly);
  if (carn && p.mouth > 0.1) {
    // the lower teeth, standing up from the jaw
    c.fillStyle = "#fffaf0";
    c.beginPath();
    const n = k.heavy ? 6 : 5;
    for (let i = 0; i < n; i++) {
      const x = snout * (0.16 + i * (0.78 / n));
      const th = hs * (k.heavy ? 0.16 : 0.12) * (0.75 + ((i * 7) % 3) * 0.15);
      c.moveTo(x, hs * 0.05);
      c.lineTo(x + th * 0.35, -th);
      c.lineTo(x + th * 0.7, hs * 0.05);
    }
    c.fill();
  }
  c.restore();
  if (p.mouth > 0.1) {
    // the inside of the mouth + a tongue
    c.fillStyle = "#6a2226";
    c.beginPath();
    c.moveTo(-hs * 0.1, hs * 0.12);
    c.lineTo(snout * 0.92, hs * 0.1);
    c.lineTo(snout * 0.62, hs * 0.1 + jawOpen * snout * 0.7);
    c.lineTo(-hs * 0.05, hs * 0.2);
    c.closePath();
    c.fill();
    if (detail) {
      c.fillStyle = "#b24a4e";
      c.beginPath();
      c.ellipse(snout * 0.35, hs * 0.16 + jawOpen * snout * 0.32, snout * 0.28, hs * 0.07, jawOpen * 0.6, 0, Math.PI * 2);
      c.fill();
    }
  }
  // skull
  c.beginPath();
  c.moveTo(-hs * 0.45, -hs * 0.25);
  c.quadraticCurveTo(-hs * 0.3, -hs * 0.62, hs * 0.2, -hs * 0.55);
  c.quadraticCurveTo(snout * 0.9, -hs * 0.35, snout * 1.05, -hs * 0.02);
  c.quadraticCurveTo(snout * 1.02, hs * 0.2, snout * 0.85, hs * 0.18);
  c.lineTo(-hs * 0.2, hs * 0.22);
  c.quadraticCurveTo(-hs * 0.55, hs * 0.1, -hs * 0.45, -hs * 0.25);
  c.closePath();
  fillStroke(k, k.body);
  if (detail) {
    // jaw muscle bulging behind the eye, the hollow in front of it, and small scales over the snout
    c.fillStyle = tone(def.look.body, -0.1);
    c.beginPath();
    c.ellipse(-hs * 0.18, hs * 0.02, hs * 0.26, hs * 0.18, 0.2, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = tone(def.look.body, -0.22);
    c.beginPath();
    c.ellipse(snout * 0.48, -hs * 0.18, snout * 0.16, hs * 0.08, -0.15, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = tone(def.look.body, -0.35);
    c.lineWidth = Math.max(0.6 / viewDensity, hs * 0.03);
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const x = snout * (0.3 + i * 0.16);
      c.moveTo(x, hs * 0.08);
      c.quadraticCurveTo(x + snout * 0.06, hs * 0.14, x + snout * 0.12, hs * 0.08);
    }
    c.stroke();
  }
  if (carn) {
    // the upper teeth: a row along the closed jaw, longer toward the middle (big ones on the giants)
    c.fillStyle = "#fffaf0";
    c.beginPath();
    const n = p.mouth > 0.1 ? (k.heavy ? 7 : 5) : k.heavy ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const x = snout * (0.22 + i * (0.72 / n));
      const mid = 1 - Math.abs(i / Math.max(1, n - 1) - 0.4);
      const th = hs * (k.heavy ? 0.17 : 0.12) * (0.6 + mid * 0.5);
      c.moveTo(x, hs * 0.16);
      c.lineTo(x + th * 0.3, hs * 0.16 + th);
      c.lineTo(x + th * 0.65, hs * 0.16);
    }
    c.fill();
  }
  // nostril
  c.fillStyle = shade(def.look.body, -0.5);
  c.beginPath();
  c.ellipse(snout * 0.9, -hs * 0.12, hs * 0.065, hs * 0.04, -0.3, 0, Math.PI * 2);
  c.fill();
  // the brow ridge (a hunter's scowl), then the eye under it
  if (carn && detail) {
    c.fillStyle = tone(def.look.body, -0.18);
    c.beginPath();
    c.ellipse(hs * 0.08, -hs * 0.38, hs * 0.26, hs * 0.09, -0.12, 0, Math.PI * 2);
    c.fill();
  }
  eye(k, hs * 0.05, -hs * 0.22, hs * 0.13, carn && def.aggression > 0.5);

  if (s.crest === "small") {
    c.fillStyle = def.look.accent;
    c.beginPath();
    c.moveTo(-hs * 0.05, -hs * 0.45);
    c.lineTo(hs * 0.12, -hs * 0.75);
    c.lineTo(hs * 0.25, -hs * 0.45);
    c.fill();
  }
  if (s.horns === "carno") {
    c.fillStyle = shade(def.look.accent, 0.2);
    c.beginPath();
    c.moveTo(-hs * 0.15, -hs * 0.45);
    c.quadraticCurveTo(-hs * 0.35, -hs * 0.95, -hs * 0.05, -hs * 1.0);
    c.lineTo(hs * 0.1, -hs * 0.5);
    c.closePath();
    c.fill();
    c.strokeStyle = OUTLINE;
    c.lineWidth = k.lw;
    c.stroke();
  }
  if (s.feathers) {
    c.strokeStyle = def.look.accent;
    c.lineWidth = k.lw * 1.4;
    c.beginPath();
    for (let i = 0; i < 3; i++) {
      c.moveTo(-hs * 0.3 + i * hs * 0.1, -hs * 0.5);
      c.lineTo(-hs * 0.55 + i * hs * 0.1, -hs * 0.85);
    }
    c.stroke();
  }
  c.restore();
}

function sauropod(k: Ctx2) {
  const { c, L, def, p } = k;
  const s = def.shape;
  const lie = p.lie;
  const bob = (p.bob ?? 0) * (1 - lie);
  const legH = L * 0.26 * (s.legs ?? 1) * (1 - lie * 0.75);
  const isBrachio = (s.neckUp ?? 0) > 0.6;
  const tilt = (isBrachio ? -0.12 : 0) + (p.pitch ?? 0) * 0.6;
  const bodyCx = 0;
  const bodyCy = -legH - L * 0.09 + bob;
  const rx = L * 0.24;
  const ry = L * 0.13;
  const thick = L * 0.078;
  const frontH = legH * (isBrachio ? 1.18 : 1);
  const tempo = p.tempo ?? 1;

  // far legs
  pillarLeg(k, bodyCx - rx * 0.55, bodyCy + ry * 0.4, legH + L * 0.03 + bob, p.walk + Math.PI, k.dark, thick);
  pillarLeg(k, bodyCx + rx * 0.55, bodyCy + ry * 0.2 - (frontH - legH), frontH + L * 0.03 + bob, p.walk, k.dark, thick);

  // a long whip of a tail (it hangs lower when it sleeps)
  tail(k, bodyCx - rx * 0.8, bodyCy - ry * 0.55, bodyCy + ry * 0.5, bodyCx - rx - L * 0.55 * (s.tail ?? 1), bodyCy + L * 0.1 + lie * L * 0.05);

  // neck: a great tapering column, swaying slowly; the head held steady at the end of it
  const ang = -(0.25 + (s.neckUp ?? 0.3) * 1.0) + p.headDown * (isBrachio ? 0.7 : 1.4) - p.headUp * 0.3 + (p.pitch ?? 0) * 0.5;
  const nl = L * 0.5 * (s.neck ?? 1);
  const nx0 = bodyCx + rx * 0.7;
  const ny0 = bodyCy - ry * 0.35;
  const sway = Math.sin(p.t * 0.9 * tempo) * L * 0.015;
  const hx = nx0 + Math.cos(ang) * nl + sway;
  const hy = ny0 + Math.sin(ang) * nl - bob * 0.8;
  const cx1 = nx0 + Math.cos(ang - 0.3) * nl * 0.5;
  const cy1 = ny0 + Math.sin(ang - 0.3) * nl * 0.5;
  neck(k, nx0 - L * 0.05, ny0 + L * 0.035, cx1, cy1, hx, hy, L * 0.058, L * 0.026);
  // the pale throat running up the underside
  c.strokeStyle = k.belly;
  c.lineWidth = L * 0.024;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(nx0, ny0 + L * 0.045);
  c.quadraticCurveTo(cx1 + L * 0.025, cy1 + L * 0.04, hx + L * 0.004, hy + L * 0.016);
  c.stroke();

  // body: a huge barrel (a shoulder hump on the tall browsers)
  c.beginPath();
  c.ellipse(bodyCx, bodyCy, rx, ry, tilt, 0, Math.PI * 2);
  fillStroke(k, k.body);
  if (isBrachio) {
    c.beginPath();
    c.ellipse(bodyCx + rx * 0.45, bodyCy - ry * 0.5, rx * 0.42, ry * 0.55, tilt - 0.2, Math.PI * 0.95, Math.PI * 2.05);
    c.closePath();
    c.fillStyle = lit(k, k.body);
    c.fill();
  }
  c.beginPath();
  c.ellipse(bodyCx, bodyCy + ry * 0.5, rx * 0.75, ry * 0.4, tilt, 0, Math.PI * 2);
  c.fillStyle = k.belly;
  c.fill();
  skin(k, bodyCx, bodyCy, rx, ry, tilt);

  // near legs
  pillarLeg(k, bodyCx - rx * 0.45, bodyCy + ry * 0.45, legH + L * 0.03 + bob, p.walk, k.body, thick * 1.1);
  pillarLeg(k, bodyCx + rx * 0.62, bodyCy + ry * 0.25 - (frontH - legH), frontH + L * 0.03 + bob, p.walk + Math.PI, k.body, thick * 1.1);

  // head: a small blunt skull (a domed nose on Brachiosaurus), peg teeth, the eye set high
  const hs = L * 0.05 * (s.head ?? 0.6) * 1.6 * (1 + p.baby * 0.4);
  k.head = { x: hx, y: hy };
  c.save();
  c.translate(hx, hy);
  c.rotate(ang * 0.25 + 0.2);
  c.beginPath();
  c.moveTo(-hs * 0.75, -hs * 0.2);
  c.quadraticCurveTo(-hs * 0.5, -hs * 0.75, hs * 0.35, -hs * 0.6);
  c.quadraticCurveTo(hs * 1.35, -hs * 0.45, hs * 1.45, hs * 0.08);
  c.quadraticCurveTo(hs * 1.4, hs * 0.5, hs * 0.85, hs * 0.55);
  c.quadraticCurveTo(hs * 0.1, hs * 0.65, -hs * 0.6, hs * 0.38);
  c.closePath();
  fillStroke(k, k.body);
  if (isBrachio) {
    c.beginPath();
    c.ellipse(-hs * 0.05, -hs * 0.62, hs * 0.48, hs * 0.34, 0, 0, Math.PI * 2);
    fillStroke(k, k.body);
    c.fillStyle = shade(def.look.body, -0.45);
    c.beginPath();
    c.ellipse(hs * 0.05, -hs * 0.72, hs * 0.12, hs * 0.07, 0, 0, Math.PI * 2);
    c.fill();
  }
  // the mouth line (it opens to crop leaves), and a row of peg teeth when it does
  c.strokeStyle = shade(def.look.body, -0.5);
  c.lineWidth = k.lw;
  c.beginPath();
  c.moveTo(hs * 0.4, hs * 0.3 + p.mouth * hs * 0.2);
  c.quadraticCurveTo(hs * 0.95, hs * 0.3 + p.mouth * hs * 0.15, hs * 1.4, hs * 0.14);
  c.stroke();
  if (p.mouth > 0.2 && k.fine) {
    c.fillStyle = "#fffaf0";
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const x = hs * (0.85 + i * 0.13);
      c.rect(x, hs * 0.16, hs * 0.06, hs * 0.12);
    }
    c.fill();
  }
  eye(k, hs * 0.2, -hs * 0.18, hs * 0.2, false);
  c.restore();
}

function quadBase(k: Ctx2, legH: number, rx: number, ry: number, tilt: number, frontScale = 1) {
  const { c, L, p } = k;
  const bob = (p.bob ?? 0) * (1 - p.lie);
  const bodyCx = -L * 0.03;
  const bodyCy = -legH - ry * 0.6 + bob;
  const thick = L * 0.08;
  const tl = tilt + (p.pitch ?? 0) * 0.5;
  pillarLeg(k, bodyCx - rx * 0.55, bodyCy + ry * 0.4, legH + ry * 0.2 + bob, p.walk + Math.PI, k.dark, thick);
  pillarLeg(k, bodyCx + rx * 0.55, bodyCy + ry * 0.4, (legH + ry * 0.2) * frontScale + bob, p.walk, k.dark, thick * 0.9);
  return { bodyCx, bodyCy, thick, bob, draw: () => {
    c.beginPath();
    c.ellipse(bodyCx, bodyCy, rx, ry, tl, 0, Math.PI * 2);
    fillStroke(k, k.body);
    c.beginPath();
    c.ellipse(bodyCx, bodyCy + ry * 0.5, rx * 0.8, ry * 0.42, tl, 0, Math.PI * 2);
    c.fillStyle = k.belly;
    c.fill();
    skin(k, bodyCx, bodyCy, rx, ry, tl);
  }, near: () => {
    pillarLeg(k, bodyCx - rx * 0.45, bodyCy + ry * 0.5, legH + ry * 0.1 + bob, p.walk, k.body, thick * 1.1);
    pillarLeg(k, bodyCx + rx * 0.62, bodyCy + ry * 0.5, (legH + ry * 0.1) * frontScale + bob, p.walk + Math.PI, k.body, thick);
  } };
}

/** A horn: a dark bony base fading to a pale polished tip, with growth rings. Points from (x0,y0) to the tip. */
function horn(k: Ctx2, x0: number, y0: number, cx: number, cy: number, tx: number, ty: number, w: number) {
  const c = k.c;
  const len = Math.hypot(tx - x0, ty - y0) || 1;
  const nx = -(ty - y0) / len;
  const ny = (tx - x0) / len;
  c.beginPath();
  c.moveTo(x0 + nx * w, y0 + ny * w);
  c.quadraticCurveTo(cx + nx * w * 0.4, cy + ny * w * 0.4, tx, ty);
  c.quadraticCurveTo(cx - nx * w * 0.4, cy - ny * w * 0.4, x0 - nx * w, y0 - ny * w);
  c.closePath();
  c.fillStyle = BONE_DARK;
  c.fill();
  if (k.fine) {
    c.strokeStyle = OUTLINE;
    c.lineWidth = k.lw;
    c.stroke();
  }
  // the pale tip (the outer two thirds) + growth rings near the base
  c.beginPath();
  const mx = x0 + (cx - x0) * 0.55;
  const my = y0 + (cy - y0) * 0.55;
  c.moveTo(mx + nx * w * 0.6, my + ny * w * 0.6);
  c.quadraticCurveTo(cx + nx * w * 0.3, cy + ny * w * 0.3, tx, ty);
  c.quadraticCurveTo(cx - nx * w * 0.3, cy - ny * w * 0.3, mx - nx * w * 0.6, my - ny * w * 0.6);
  c.closePath();
  c.fillStyle = BONE;
  c.fill();
  if (k.fine && w * viewDensity > 3) {
    c.strokeStyle = "rgba(90,70,50,0.45)";
    c.lineWidth = Math.max(0.6 / viewDensity, w * 0.12);
    c.beginPath();
    for (let i = 1; i <= 2; i++) {
      const f = i * 0.14;
      const x = x0 + (cx - x0) * f * 2;
      const y = y0 + (cy - y0) * f * 2;
      c.moveTo(x + nx * w * (1 - f), y + ny * w * (1 - f));
      c.lineTo(x - nx * w * (1 - f), y - ny * w * (1 - f));
    }
    c.stroke();
  }
}

function ceratopsian(k: Ctx2) {
  const { c, L, def, p } = k;
  const s = def.shape;
  const legH = L * 0.17 * (s.legs ?? 1) * (1 - p.lie * 0.8);
  const rx = L * 0.27;
  const ry = L * 0.15;
  const q = quadBase(k, legH, rx, ry, 0.04);
  tail(k, q.bodyCx - rx * 0.85, q.bodyCy - ry * 0.4, q.bodyCy + ry * 0.4, q.bodyCx - rx - L * 0.22 * (s.tail ?? 1), q.bodyCy + L * 0.05);
  q.draw();
  q.near();
  // head + frill: the head nods with each heavy step
  const hs = L * 0.13 * (s.head ?? 1) * (1 + p.baby * 0.3);
  const nod = Math.sin(p.walk * 2) * p.stride * L * 0.006;
  const hx = q.bodyCx + rx * 0.95;
  const hy = q.bodyCy + ry * 0.1 + p.headDown * L * 0.08 - p.headUp * L * 0.05 + nod - q.bob * 0.4;
  k.head = { x: hx + hs, y: hy };
  c.save();
  c.translate(hx, hy);
  c.rotate(-0.15 + p.headDown * 0.35 - p.headUp * 0.4);
  // frill: a great shield with a bony scalloped rim
  const frillA = -0.5;
  c.beginPath();
  c.ellipse(-hs * 0.35, -hs * 0.45, hs * 0.95, hs * 1.05, frillA, 0, Math.PI * 2);
  fillStroke(k, def.look.accent);
  c.beginPath();
  c.ellipse(-hs * 0.3, -hs * 0.4, hs * 0.72, hs * 0.82, frillA, 0, Math.PI * 2);
  c.fillStyle = shade(def.look.body, 0.1);
  c.fill();
  if (k.fine && hs * viewDensity > 6) {
    // blood vessels fanning out across the frill
    c.strokeStyle = shade(def.look.accent, -0.15);
    c.lineWidth = Math.max(0.6 / viewDensity, hs * 0.035);
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -2.5 + i * 0.42;
      c.moveTo(-hs * 0.15, -hs * 0.25);
      c.quadraticCurveTo(-hs * 0.3 + Math.cos(a + 0.2) * hs * 0.4, -hs * 0.4 + Math.sin(a + 0.2) * hs * 0.45, -hs * 0.33 + Math.cos(a) * hs * 0.68, -hs * 0.42 + Math.sin(a) * hs * 0.78);
    }
    c.stroke();
  }
  // the rim's bony points (epoccipitals)
  c.fillStyle = BONE_DARK;
  c.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = -2.75 + i * 0.36;
    const ex = -hs * 0.35 + Math.cos(a) * hs * 0.95;
    const ey = -hs * 0.45 + Math.sin(a) * hs * 1.05;
    const ox = Math.cos(a) * hs * 0.17;
    const oy = Math.sin(a) * hs * 0.17;
    c.moveTo(ex - oy * 0.5, ey + ox * 0.5);
    c.lineTo(ex + ox, ey + oy);
    c.lineTo(ex + oy * 0.5, ey - ox * 0.5);
  }
  c.fill();
  // face
  c.beginPath();
  c.moveTo(-hs * 0.3, -hs * 0.3);
  c.quadraticCurveTo(hs * 0.6, -hs * 0.55, hs * 1.15, hs * 0.05);
  c.lineTo(hs * 0.95, hs * 0.45);
  c.quadraticCurveTo(hs * 0.2, hs * 0.6, -hs * 0.3, hs * 0.35);
  c.closePath();
  fillStroke(k, k.body);
  // cheek horn
  c.fillStyle = BONE_DARK;
  c.beginPath();
  c.moveTo(-hs * 0.05, hs * 0.2);
  c.lineTo(-hs * 0.28, hs * 0.48);
  c.lineTo(hs * 0.12, hs * 0.32);
  c.closePath();
  c.fill();
  // a parrot's hooked beak
  c.beginPath();
  c.moveTo(hs * 0.92, -hs * 0.02);
  c.quadraticCurveTo(hs * 1.35, hs * 0.02, hs * 1.4, hs * 0.32);
  c.lineTo(hs * 1.22, hs * 0.3);
  c.lineTo(hs * 0.95, hs * 0.5);
  c.closePath();
  fillStroke(k, KERATIN);
  // horns: two long brow horns and a short nose horn
  if (s.horns === "trike") {
    const reach = 1 + p.headDown * 0.1;
    horn(k, hs * 0.2, -hs * 0.32, hs * 0.75, -hs * 0.78, hs * 1.4 * reach, -hs * 1.05, hs * 0.13);
    horn(k, hs * 0.34, -hs * 0.27, hs * 0.85, -hs * 0.7, hs * 1.48 * reach, -hs * 0.92, hs * 0.12);
    horn(k, hs * 0.9, -hs * 0.05, hs * 1.0, -hs * 0.3, hs * 1.06, -hs * 0.48, hs * 0.1);
  }
  eye(k, hs * 0.2, -hs * 0.1, hs * 0.12, p.headDown > 0.6);
  c.restore();
}

function stegosaur(k: Ctx2) {
  const { c, L, def, p } = k;
  const s = def.shape;
  const legH = L * 0.2 * (s.legs ?? 1) * (1 - p.lie * 0.8);
  const rx = L * 0.25;
  const ry = L * 0.15;
  const q = quadBase(k, legH, rx, ry, 0.14, 0.72);
  // plates sit behind the body: two staggered rows (the far row darker), each with grooves + a dark rim
  if (s.plates) {
    for (let row = 1; row >= 0; row--) {
      const grooves: number[][] = [];
      for (let i = 0; i < 9; i++) {
        if ((i + row) % 2 === 1 && row === 1) continue;
        const tt = i / 8;
        const a = Math.PI + tt * Math.PI;
        const bx = q.bodyCx + Math.cos(a) * rx * 0.92 * -1 + row * L * 0.02;
        const by = q.bodyCy + Math.sin(a) * ry * 0.92 - L * 0.01 + tt * L * 0.02;
        const ph = L * (0.06 + Math.sin(tt * Math.PI) * 0.09) * (i % 2 ? 0.8 : 1) * (row ? 0.85 : 1);
        c.beginPath();
        c.moveTo(bx - ph * 0.42, by + ph * 0.1);
        c.quadraticCurveTo(bx - ph * 0.45, by - ph * 0.7, bx - ph * 0.08, by - ph);
        c.quadraticCurveTo(bx + ph * 0.42, by - ph * 0.6, bx + ph * 0.42, by + ph * 0.1);
        c.closePath();
        fillStroke(k, row ? shade(def.look.accent, -0.3) : i % 2 ? shade(def.look.accent, -0.12) : def.look.accent);
        grooves.push([bx, by, ph]);
      }
      if (k.fine && L * viewDensity > 50 && row === 0) {
        c.strokeStyle = shade(def.look.accent, -0.38);
        c.lineWidth = Math.max(0.6 / viewDensity, L * 0.004);
        c.beginPath();
        for (const [bx, by, ph] of grooves) {
          for (let g = -1; g <= 1; g++) {
            c.moveTo(bx + g * ph * 0.12, by);
            c.quadraticCurveTo(bx + g * ph * 0.2, by - ph * 0.45, bx - ph * 0.08 + g * ph * 0.14, by - ph * 0.78);
          }
        }
        c.stroke();
      }
    }
  }
  const tl = tail(k, q.bodyCx - rx * 0.85, q.bodyCy - ry * 0.5, q.bodyCy + ry * 0.35, q.bodyCx - rx - L * 0.38 * (s.tail ?? 1), q.bodyCy - L * 0.06);
  if (s.spikes) {
    // the thagomizer: four long spikes splayed out from the tail tip
    for (let i = 0; i < 4; i++) {
      const x = tl.tipX + L * 0.03 + (i >> 1) * L * 0.055;
      const up = i % 2 ? -1 : -0.55;
      const back = (i >> 1) ? 0.02 : -0.02;
      horn(k, x, tl.tipY, x - L * (0.025 - back), tl.tipY + up * L * 0.05, x - L * (0.06 - back * 2), tl.tipY + up * L * 0.105, L * 0.013);
    }
  }
  q.draw();
  q.near();
  // tiny head, low to the ground, on a short thick neck; a horny beak
  const hs = L * 0.07 * (s.head ?? 0.6) * 1.4 * (1 + p.baby * 0.4);
  const hx = q.bodyCx + rx * 1.1;
  const hy = q.bodyCy + ry * 0.45 + p.headDown * L * 0.06 - q.bob * 0.5;
  k.head = { x: hx + hs, y: hy };
  neck(k, q.bodyCx + rx * 0.72, q.bodyCy + ry * 0.05, q.bodyCx + rx * 0.95, q.bodyCy + ry * 0.2, hx - hs * 0.3, hy, L * 0.045, hs * 0.5);
  c.beginPath();
  c.ellipse(hx + hs * 0.3, hy, hs * 1.1, hs * 0.6, 0.2, 0, Math.PI * 2);
  fillStroke(k, k.body);
  c.beginPath();
  c.moveTo(hx + hs * 1.05, hy - hs * 0.05);
  c.quadraticCurveTo(hx + hs * 1.6, hy + hs * 0.1, hx + hs * 1.45, hy + hs * 0.45);
  c.lineTo(hx + hs * 1.05, hy + hs * 0.4);
  c.closePath();
  c.fillStyle = KERATIN;
  c.fill();
  eye(k, hx + hs * 0.2, hy - hs * 0.15, hs * 0.2, false);
}

function ankylosaur(k: Ctx2) {
  const { c, L, def, p } = k;
  const s = def.shape;
  const bob = (p.bob ?? 0) * (1 - p.lie);
  const legH = L * 0.11 * (s.legs ?? 1) * (1 - p.lie * 0.7);
  const rx = L * 0.3;
  const ry = L * 0.15;
  const bodyCx = -L * 0.02;
  const bodyCy = -legH - ry * 0.35 + bob;
  const thick = L * 0.085;
  pillarLeg(k, bodyCx - rx * 0.5, bodyCy, legH + ry * 0.35 + bob, p.walk + Math.PI, k.dark, thick);
  pillarLeg(k, bodyCx + rx * 0.5, bodyCy, legH + ry * 0.35 + bob, p.walk, k.dark, thick);
  // tail + club (the club swings when it fights)
  const tl = tail(k, bodyCx - rx * 0.8, bodyCy - ry * 0.4, bodyCy + ry * 0.3, bodyCx - rx - L * 0.32 * (s.tail ?? 1), bodyCy - L * 0.01);
  if (s.club) {
    // a knot of bone: three lobes
    for (const [ox, oy, r] of [[0, 0, 1], [-0.035, -0.012, 0.75], [-0.03, 0.018, 0.7]] as const) {
      c.beginPath();
      c.ellipse(tl.tipX + ox * L, tl.tipY + oy * L, L * 0.06 * r, L * 0.042 * r, 0, 0, Math.PI * 2);
      fillStroke(k, shade(def.look.body, -0.2 + r * 0.06));
    }
  }
  // armored dome
  const dome = () => {
    c.beginPath();
    c.ellipse(bodyCx, bodyCy, rx, ry * 1.25, 0, Math.PI, 0);
    c.lineTo(bodyCx + rx, bodyCy + ry * 0.35);
    c.quadraticCurveTo(bodyCx, bodyCy + ry * 0.7, bodyCx - rx, bodyCy + ry * 0.35);
    c.closePath();
  };
  dome();
  fillStroke(k, k.body);
  // the hide (osteoderm bosses in rows), cut to the dome's real outline
  skin(k, bodyCx, bodyCy - ry * 0.25, rx, ry * 1.05, 0, dome);
  // spikes along the flank, pointing out + down, and a row of cones along the top
  c.fillStyle = BONE;
  c.beginPath();
  for (let i = 0; i < 5; i++) {
    const x = bodyCx - rx * 0.85 + i * rx * 0.42;
    c.moveTo(x - L * 0.022, bodyCy + ry * 0.3);
    c.lineTo(x + L * 0.006, bodyCy + ry * 0.68);
    c.lineTo(x + L * 0.022, bodyCy + ry * 0.3);
  }
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (1.12 + i * 0.152);
    const x = bodyCx + Math.cos(a) * rx * 0.98;
    const y = bodyCy + Math.sin(a) * ry * 1.22;
    const ox = Math.cos(a) * L * 0.045;
    const oy = Math.sin(a) * L * 0.045;
    c.moveTo(x - oy * 0.35, y + ox * 0.35);
    c.lineTo(x + ox, y + oy);
    c.lineTo(x + oy * 0.35, y - ox * 0.35);
  }
  c.fill();
  if (k.fine) {
    c.strokeStyle = OUTLINE_SOFT;
    c.lineWidth = k.lw * 0.8;
    c.stroke();
  }
  pillarLeg(k, bodyCx - rx * 0.4, bodyCy + ry * 0.3, legH + ry * 0.05 + bob, p.walk, k.body, thick * 1.1);
  pillarLeg(k, bodyCx + rx * 0.6, bodyCy + ry * 0.3, legH + ry * 0.05 + bob, p.walk + Math.PI, k.body, thick * 1.1);
  // wedge head with horn corners and a horny beak
  const hs = L * 0.08 * (s.head ?? 0.7) * 1.3 * (1 + p.baby * 0.4);
  const hx = bodyCx + rx * 1.02;
  const hy = bodyCy + ry * 0.2 + p.headDown * L * 0.04 - bob * 0.5;
  k.head = { x: hx + hs * 0.6, y: hy };
  c.beginPath();
  c.moveTo(hx - hs * 0.4, hy - hs * 0.55);
  c.lineTo(hx + hs * 0.9, hy - hs * 0.2);
  c.lineTo(hx + hs * 1.0, hy + hs * 0.35);
  c.lineTo(hx - hs * 0.3, hy + hs * 0.5);
  c.closePath();
  fillStroke(k, k.body);
  c.fillStyle = KERATIN;
  c.beginPath();
  c.moveTo(hx + hs * 0.88, hy - hs * 0.08);
  c.lineTo(hx + hs * 1.12, hy + hs * 0.18);
  c.lineTo(hx + hs * 0.98, hy + hs * 0.38);
  c.closePath();
  c.fill();
  c.fillStyle = BONE;
  c.beginPath();
  c.moveTo(hx - hs * 0.35, hy - hs * 0.5);
  c.lineTo(hx - hs * 0.7, hy - hs * 0.75);
  c.lineTo(hx - hs * 0.15, hy - hs * 0.4);
  c.moveTo(hx - hs * 0.28, hy + hs * 0.45);
  c.lineTo(hx - hs * 0.6, hy + hs * 0.7);
  c.lineTo(hx - hs * 0.08, hy + hs * 0.5);
  c.fill();
  eye(k, hx + hs * 0.2, hy - hs * 0.1, hs * 0.16, false);
}

function hadrosaur(k: Ctx2) {
  const { c, L, def, p } = k;
  const s = def.shape;
  const lie = p.lie;
  const bob = (p.bob ?? 0) * (1 - lie);
  const legH = L * 0.27 * (s.legs ?? 1) * (1 - lie * 0.8);
  const hipX = -L * 0.08;
  const hipY = -legH - L * 0.02 + bob;
  const lean = Math.min(1, p.headDown + p.stride * 0.3);
  const bodyCx = L * 0.02;
  const bodyCy = hipY - L * 0.04 + lean * L * 0.04;
  const rx = L * 0.22;
  const ry = L * 0.12;
  const tilt = -0.05 + lean * 0.3 + (p.pitch ?? 0);
  const thick = L * 0.085;
  bipedLeg(k, hipX, hipY, -hipY, p.walk + Math.PI, k.dark, thick);
  // front legs reach the ground when leaning
  const fx = bodyCx + rx * 0.7;
  const fy = bodyCy + ry * 0.4;
  const armReach = -fy * (0.55 + lean * 0.45);
  const sw = Math.sin(p.walk + Math.PI / 2) * p.stride * L * 0.05;
  limb(k, fx, fy, fx + L * 0.03 + sw * 0.5, fy + armReach * 0.5, fx + sw + L * 0.02, fy + armReach, L * 0.035, L * 0.03, k.dark);
  tail(k, bodyCx - rx * 0.7, bodyCy - ry * 0.7, bodyCy + ry * 0.5, bodyCx - rx - L * 0.45 * (s.tail ?? 1), bodyCy - L * 0.06 + lean * L * 0.02);
  // neck (before the body, out of the chest)
  const ang = -0.9 + lean * 1.1 - p.headUp * 0.5;
  const nl = L * 0.18;
  const nx0 = bodyCx + rx * 0.8;
  const ny0 = bodyCy - ry * 0.3;
  const hx = nx0 + Math.cos(ang) * nl;
  const hy = ny0 + Math.sin(ang) * nl - (p.steady ?? 0) * bob;
  neck(k, nx0 - L * 0.04, ny0 + L * 0.035, nx0 + Math.cos(ang) * nl * 0.4, ny0 + Math.sin(ang) * nl * 0.55, hx, hy, L * 0.042, L * 0.03);
  c.beginPath();
  c.ellipse(bodyCx, bodyCy, rx, ry, tilt, 0, Math.PI * 2);
  fillStroke(k, k.body);
  c.beginPath();
  c.ellipse(bodyCx + rx * 0.1, bodyCy + ry * 0.45, rx * 0.75, ry * 0.42, tilt, 0, Math.PI * 2);
  c.fillStyle = k.belly;
  c.fill();
  skin(k, bodyCx, bodyCy, rx, ry, tilt);
  bipedLeg(k, hipX + L * 0.02, hipY, -hipY, p.walk, k.body, thick * 1.1);
  limb(k, fx + L * 0.02, fy, fx + L * 0.05 - sw * 0.5, fy + armReach * 0.5, fx - sw + L * 0.04, fy + armReach, L * 0.035, L * 0.03, k.body);
  if (s.thumb) {
    c.fillStyle = BONE;
    c.beginPath();
    c.moveTo(fx - sw + L * 0.04, fy + armReach * 0.85);
    c.lineTo(fx - sw + L * 0.09, fy + armReach * 0.7);
    c.lineTo(fx - sw + L * 0.06, fy + armReach * 0.95);
    c.fill();
  }
  const hs = L * 0.085 * (s.head ?? 0.85) * (1 + p.baby * 0.4);
  k.head = { x: hx + hs, y: hy };
  c.save();
  c.translate(hx, hy);
  c.rotate(ang * 0.4 + 0.35);
  if (s.crest === "tube") {
    c.strokeStyle = OUTLINE;
    c.lineWidth = hs * 0.45 + k.lw * 2;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(0, -hs * 0.3);
    c.quadraticCurveTo(-hs * 1.2, -hs * 0.9, -hs * 2.4, -hs * 0.6);
    c.stroke();
    c.strokeStyle = def.look.accent;
    c.lineWidth = hs * 0.45;
    c.stroke();
    if (k.shaded) {
      c.strokeStyle = "rgba(255,245,225,0.25)";
      c.lineWidth = hs * 0.1;
      c.beginPath();
      c.moveTo(-hs * 0.1, -hs * 0.42);
      c.quadraticCurveTo(-hs * 1.2, -hs * 1.02, -hs * 2.3, -hs * 0.72);
      c.stroke();
    }
  }
  c.beginPath();
  c.moveTo(-hs * 0.5, -hs * 0.35);
  c.quadraticCurveTo(hs * 0.3, -hs * 0.65, hs * 1.3, -hs * 0.12);
  c.quadraticCurveTo(hs * 1.5, hs * 0.1, hs * 1.3, hs * 0.32);
  c.quadraticCurveTo(hs * 0.3, hs * 0.5 + p.mouth * hs * 0.3, -hs * 0.4, hs * 0.35);
  c.closePath();
  fillStroke(k, k.body);
  // the broad flat duck bill (horn over the front of the jaws)
  c.beginPath();
  c.moveTo(hs * 1.05, -hs * 0.18);
  c.quadraticCurveTo(hs * 1.75, -hs * 0.12, hs * 1.78, hs * 0.12);
  c.quadraticCurveTo(hs * 1.72, hs * 0.38 + p.mouth * hs * 0.15, hs * 1.1, hs * 0.36 + p.mouth * hs * 0.2);
  c.closePath();
  fillStroke(k, tone(def.look.body, -0.38));
  // cheek pouch + nostril
  c.fillStyle = tone(def.look.body, -0.08);
  c.beginPath();
  c.ellipse(hs * 0.45, hs * 0.18, hs * 0.32, hs * 0.18, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = shade(def.look.body, -0.5);
  c.beginPath();
  c.ellipse(hs * 1.28, -hs * 0.04, hs * 0.14, hs * 0.07, 0, 0, Math.PI * 2);
  c.fill();
  eye(k, hs * 0.1, -hs * 0.15, hs * 0.16, false);
  c.restore();
}

function pachy(k: Ctx2) {
  const { c, L, def, p } = k;
  const s = def.shape;
  const lie = p.lie;
  const bob = (p.bob ?? 0) * (1 - lie);
  const legH = L * 0.3 * (s.legs ?? 1) * (1 - lie * 0.8);
  const hipX = -L * 0.06;
  const hipY = -legH - L * 0.02 + bob;
  const bodyCx = L * 0.02;
  const bodyCy = hipY - L * 0.05;
  const rx = L * 0.2;
  const ry = L * 0.13;
  const tilt = -0.1 + p.headDown * 0.25 + (p.pitch ?? 0);
  const thick = L * 0.08;
  bipedLeg(k, hipX, hipY, -hipY, p.walk + Math.PI, k.dark, thick);
  tail(k, bodyCx - rx * 0.7, bodyCy - ry * 0.6, bodyCy + ry * 0.5, bodyCx - rx - L * 0.45 * (s.tail ?? 1), bodyCy - L * 0.04);
  // dome head on a short thick neck (out of the chest)
  const hs = L * 0.12 * (s.head ?? 1) * (1 + p.baby * 0.35);
  const ang = -0.4 + p.headDown * 1.0 - p.headUp * 0.6;
  const hx = bodyCx + rx * 0.9 + Math.cos(ang) * L * 0.1;
  const hy = bodyCy - ry * 0.4 + Math.sin(ang) * L * 0.1 - (p.steady ?? 0) * bob;
  neck(k, bodyCx + rx * 0.62, bodyCy - ry * 0.2, bodyCx + rx * 0.85, bodyCy - ry * 0.45, hx - hs * 0.2, hy + hs * 0.25, L * 0.05, hs * 0.42);
  c.beginPath();
  c.ellipse(bodyCx, bodyCy, rx, ry, tilt, 0, Math.PI * 2);
  fillStroke(k, k.body);
  c.beginPath();
  c.ellipse(bodyCx + rx * 0.1, bodyCy + ry * 0.45, rx * 0.7, ry * 0.42, tilt, 0, Math.PI * 2);
  c.fillStyle = k.belly;
  c.fill();
  skin(k, bodyCx, bodyCy, rx, ry, tilt);
  bipedLeg(k, hipX + L * 0.02, hipY, -hipY, p.walk, k.body, thick * 1.1);
  const ax = bodyCx + rx * 0.6;
  const ay = bodyCy + ry * 0.2;
  limb(k, ax, ay, ax + L * 0.05, ay + L * 0.06, ax + L * 0.09, ay + L * 0.04, L * 0.03, L * 0.025, k.body);
  k.head = { x: hx + hs * 0.5, y: hy };
  c.save();
  c.translate(hx, hy);
  c.rotate(ang * 0.5);
  c.beginPath();
  c.moveTo(-hs * 0.4, hs * 0.1);
  c.lineTo(hs * 0.95, hs * 0.25);
  c.quadraticCurveTo(hs * 1.1, hs * 0.5, hs * 0.6, hs * 0.55);
  c.lineTo(-hs * 0.3, hs * 0.5);
  c.closePath();
  fillStroke(k, k.body);
  c.beginPath();
  c.ellipse(hs * 0.15, -hs * 0.05, hs * 0.7, hs * 0.6, 0, Math.PI, 0);
  c.closePath();
  fillStroke(k, def.look.accent);
  if (k.shaded) {
    // the polished crown of the dome
    c.fillStyle = "rgba(255,250,236,0.22)";
    c.beginPath();
    c.ellipse(hs * 0.25, -hs * 0.35, hs * 0.32, hs * 0.16, -0.2, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = shade(def.look.accent, -0.25);
  c.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = Math.PI + (i + 0.5) * (Math.PI / 5);
    c.moveTo(hs * 0.15 + Math.cos(a) * hs * 0.72 + hs * 0.08, -hs * 0.05 + Math.sin(a) * hs * 0.62);
    c.arc(hs * 0.15 + Math.cos(a) * hs * 0.72, -hs * 0.05 + Math.sin(a) * hs * 0.62, hs * 0.08, 0, Math.PI * 2);
  }
  c.fill();
  eye(k, hs * 0.35, hs * 0.18, hs * 0.13, p.headDown > 0.6);
  c.restore();
}

function pterosaur(k: Ctx2) {
  const { c, L, def, p } = k;
  const s = def.shape;
  const span = L * 1.25 * (s.wings ?? 1);
  const isPtera = s.crest === "ptera";
  const hs = L * 0.12 * (s.head ?? 1) * (1 + p.baby * 0.3);
  if (p.flying) {
    // side view, wings sweeping up and down together (far wing a beat ahead)
    const flap = Math.sin(p.wing);
    const wingPath = (lift: number, color: string, near: boolean) => {
      const tipY = -span * 0.62 * lift;
      const elbY = -span * 0.32 * lift;
      c.beginPath();
      c.moveTo(L * 0.1, -L * 0.03);
      c.quadraticCurveTo(L * 0.02, elbY - L * 0.04, -L * 0.06, elbY);
      c.lineTo(-L * 0.38, tipY);
      c.quadraticCurveTo(-L * 0.3, tipY * 0.45 + L * 0.06, -L * 0.2, L * 0.02);
      c.closePath();
      fillStroke(k, color);
      // the stiffening fibres fanning through the membrane
      if (near && k.fine && L * viewDensity > 40) {
        c.strokeStyle = shade(def.look.body, -0.3);
        c.globalAlpha *= 0.45;
        c.lineWidth = Math.max(0.6 / viewDensity, L * 0.004);
        c.beginPath();
        for (let i = 1; i <= 4; i++) {
          const f = i / 5;
          c.moveTo(-L * 0.06 + (-L * 0.32) * f, elbY + (tipY - elbY) * f);
          c.quadraticCurveTo(-L * 0.16 - f * L * 0.1, elbY * 0.4 + L * 0.03, -L * 0.18 + f * L * 0.04, L * 0.015);
        }
        c.stroke();
        c.globalAlpha /= 0.45;
      }
      // wing finger along the leading edge
      c.strokeStyle = shade(def.look.body, near ? -0.35 : -0.45);
      c.lineWidth = k.lw * 1.3;
      c.beginPath();
      c.moveTo(L * 0.08, -L * 0.03);
      c.quadraticCurveTo(L * 0.02, elbY - L * 0.04, -L * 0.06, elbY);
      c.lineTo(-L * 0.38, tipY);
      c.stroke();
    };
    wingPath(flap * 0.95 + 0.15, shade(def.look.body, -0.18), false);
    if (s.tail) {
      const tw = Math.sin(p.t * 6) * L * 0.03;
      c.strokeStyle = k.body;
      c.lineWidth = k.lw * 1.6;
      c.beginPath();
      c.moveTo(-L * 0.15, 0);
      c.quadraticCurveTo(-L * 0.35, tw, -L * 0.55, tw * 1.5);
      c.stroke();
      c.fillStyle = def.look.accent;
      c.beginPath();
      c.moveTo(-L * 0.55, tw * 1.5);
      c.lineTo(-L * 0.6, tw * 1.5 - L * 0.04);
      c.lineTo(-L * 0.65, tw * 1.5);
      c.lineTo(-L * 0.6, tw * 1.5 + L * 0.04);
      c.closePath();
      c.fill();
    }
    // body + little tucked legs
    c.strokeStyle = k.dark;
    c.lineWidth = k.lw * 1.4;
    c.beginPath();
    c.moveTo(-L * 0.1, L * 0.03);
    c.lineTo(-L * 0.2, L * 0.07);
    c.stroke();
    c.beginPath();
    c.ellipse(0, 0, L * 0.17, L * 0.065, -0.08, 0, Math.PI * 2);
    fillStroke(k, k.body);
    c.beginPath();
    c.ellipse(L * 0.02, L * 0.025, L * 0.12, L * 0.03, -0.08, 0, Math.PI * 2);
    c.fillStyle = k.belly;
    c.fill();
    skin(k, 0, 0, L * 0.17, L * 0.065, -0.08);
    k.head = { x: L * 0.2 + hs, y: -L * 0.04 };
    c.save();
    c.translate(L * 0.2, -L * 0.04);
    c.rotate(0.1);
    ptHead(k, hs, isPtera);
    c.restore();
    wingPath(flap * 0.95 - 0.1, k.body, true);
    return;
  }
  // perched / walking on folded wings
  const legH = L * 0.18 * (1 - p.lie * 0.6);
  bipedLeg(k, -L * 0.05, -legH, legH, p.walk + Math.PI, k.dark, L * 0.035);
  c.beginPath();
  c.ellipse(0, -legH - L * 0.08, L * 0.13, L * 0.12, -0.6, 0, Math.PI * 2);
  fillStroke(k, k.body);
  skin(k, 0, -legH - L * 0.08, L * 0.13, L * 0.12, -0.6);
  // folded wing
  c.beginPath();
  c.moveTo(L * 0.05, -legH - L * 0.15);
  c.lineTo(L * 0.18, -L * 0.02);
  c.lineTo(-L * 0.12, -legH - L * 0.02);
  c.closePath();
  fillStroke(k, shade(def.look.body, -0.15));
  bipedLeg(k, -L * 0.02, -legH, legH, p.walk, k.body, L * 0.04);
  k.head = { x: L * 0.1 + hs, y: -legH - L * 0.2 };
  c.save();
  c.translate(L * 0.1, -legH - L * 0.2 + p.headDown * L * 0.1);
  c.rotate(-0.2 + p.headDown * 0.6 - p.headUp * 0.5);
  ptHead(k, hs, isPtera);
  c.restore();
}

function ptHead(k: Ctx2, hs: number, isPtera: boolean) {
  const { c, def, p } = k;
  if (isPtera) {
    c.beginPath();
    c.moveTo(-hs * 0.3, -hs * 0.2);
    c.lineTo(-hs * 1.7, -hs * 0.9);
    c.lineTo(-hs * 0.1, -hs * 0.45);
    c.closePath();
    fillStroke(k, def.look.accent);
  }
  c.beginPath();
  c.ellipse(0, -hs * 0.1, hs * 0.45, hs * 0.38, 0, 0, Math.PI * 2);
  fillStroke(k, k.body);
  // beak
  const beak = isPtera ? hs * 2.2 : hs * 1.1;
  c.beginPath();
  c.moveTo(hs * 0.25, -hs * 0.25);
  c.lineTo(beak, hs * 0.05 - p.mouth * hs * 0.1);
  c.lineTo(hs * 0.25, hs * 0.15 + p.mouth * hs * 0.25);
  c.closePath();
  fillStroke(k, isPtera ? shade(def.look.accent, 0.35) : shade(def.look.body, 0.25));
  if (!isPtera) {
    c.fillStyle = "#fffaf0";
    c.beginPath();
    for (let i = 0; i < 3; i++) {
      c.moveTo(hs * 0.45 + i * hs * 0.18 + hs * 0.05, hs * 0.05);
      c.arc(hs * 0.45 + i * hs * 0.18, hs * 0.05, hs * 0.05, 0, Math.PI * 2);
    }
    c.fill();
  }
  eye(k, hs * 0.05, -hs * 0.18, hs * 0.13, false);
}

function mosasaur(k: Ctx2) {
  const { c, L, p } = k;
  const under = p.submerged;
  c.save();
  c.globalAlpha *= 1 - under * 0.45;
  const arch = under <= 0 ? 0.5 : 0;
  c.rotate(-arch * 0.6);
  // flippers
  const fl = Math.sin(p.t * 3) * 0.3;
  c.beginPath();
  c.ellipse(L * 0.12, L * 0.06, L * 0.1, L * 0.03, 0.6 + fl, 0, Math.PI * 2);
  fillStroke(k, k.dark);
  c.beginPath();
  c.ellipse(-L * 0.12, L * 0.06, L * 0.08, L * 0.025, 0.6 - fl, 0, Math.PI * 2);
  fillStroke(k, k.dark);
  // tail with fin
  const sw = Math.sin(p.t * 2.5) * L * 0.04;
  c.beginPath();
  c.moveTo(-L * 0.15, -L * 0.05);
  c.quadraticCurveTo(-L * 0.35, -L * 0.02 + sw, -L * 0.5, sw);
  c.quadraticCurveTo(-L * 0.35, L * 0.04 + sw, -L * 0.15, L * 0.05);
  c.closePath();
  fillStroke(k, k.body);
  c.beginPath();
  c.moveTo(-L * 0.47, sw);
  c.lineTo(-L * 0.58, sw - L * 0.09);
  c.lineTo(-L * 0.56, sw + L * 0.05);
  c.closePath();
  fillStroke(k, k.dark);
  // body
  c.beginPath();
  c.ellipse(0, 0, L * 0.22, L * 0.075, 0, 0, Math.PI * 2);
  fillStroke(k, k.body);
  c.beginPath();
  c.ellipse(L * 0.02, L * 0.035, L * 0.17, L * 0.035, 0, 0, Math.PI * 2);
  c.fillStyle = k.belly;
  c.fill();
  skin(k, 0, 0, L * 0.22, L * 0.075, 0);
  // head
  c.beginPath();
  c.moveTo(L * 0.18, -L * 0.05);
  c.quadraticCurveTo(L * 0.35, -L * 0.06, L * 0.42, -L * 0.005);
  c.lineTo(L * 0.2, L * 0.045 + p.mouth * L * 0.05);
  c.closePath();
  fillStroke(k, k.body);
  k.head = { x: L * 0.36, y: 0 };
  c.fillStyle = "#fffaf0";
  c.beginPath();
  for (let i = 0; i < 5; i++) {
    c.moveTo(L * (0.23 + i * 0.035), L * 0.0);
    c.lineTo(L * (0.24 + i * 0.035), L * 0.02);
    c.lineTo(L * (0.25 + i * 0.035), L * 0.0);
  }
  c.fill();
  eye(k, L * 0.27, -L * 0.03, L * 0.014, true);
  c.restore();
}

/** Plesiosaurs + pliosaurs: a broad body on four big flippers; neck + head from shape (long + small, or short + huge). */
function plesiosaur(k: Ctx2) {
  const { c, L, def, p } = k;
  const under = p.submerged;
  const neckF = def.shape.neck ?? 1;
  const head = def.shape.head ?? 1;
  c.save();
  c.globalAlpha *= 1 - under * 0.45;
  c.rotate(under <= 0 ? -0.25 : 0);
  // four flippers, rowing in turn
  const f1 = Math.sin(p.t * 2.6) * 0.45;
  const f2 = Math.sin(p.t * 2.6 + Math.PI) * 0.45;
  for (const [x, a, s] of [[L * 0.08, 0.5 + f1, 1], [-L * 0.1, 0.5 + f2, 0.85]] as const) {
    c.beginPath();
    c.ellipse(x, L * 0.05, L * 0.13 * s, L * 0.032 * s, a, 0, Math.PI * 2);
    fillStroke(k, k.dark);
  }
  // stubby tail
  const sw = Math.sin(p.t * 2) * L * 0.02;
  c.beginPath();
  c.moveTo(-L * 0.14, -L * 0.03);
  c.quadraticCurveTo(-L * 0.26, sw, -L * (0.22 + 0.1 * (def.shape.tail ?? 1)), sw);
  c.quadraticCurveTo(-L * 0.24, L * 0.03 + sw, -L * 0.14, L * 0.04);
  c.closePath();
  fillStroke(k, k.body);
  // broad barrel body
  c.beginPath();
  c.ellipse(0, 0, L * 0.17, L * 0.085, 0, 0, Math.PI * 2);
  fillStroke(k, k.body);
  c.beginPath();
  c.ellipse(L * 0.01, L * 0.04, L * 0.13, L * 0.035, 0, 0, Math.PI * 2);
  c.fillStyle = k.belly;
  c.fill();
  if (def.look.pattern === "spots") {
    c.fillStyle = k.accent;
    c.beginPath();
    for (let i = 0; i < 5; i++) {
      c.moveTo(-L * 0.1 + i * L * 0.045 + L * 0.01, -L * 0.035 + (i % 2) * L * 0.012);
      c.arc(-L * 0.1 + i * L * 0.045, -L * 0.035 + (i % 2) * L * 0.012, L * 0.01, 0, Math.PI * 2);
    }
    c.fill();
  }
  if (!k.tor) k.tor = { cx: 0, cy: 0, rx: L * 0.17, ry: L * 0.085, tilt: 0 };
  hideTorso(k, 0, 0, L * 0.17, L * 0.085, 0);
  // the neck: a long swan curve rising (or a thick stub)
  const nl = L * 0.2 * neckF;
  const lift = (1 - under) * 0.6 + 0.25 + Math.sin(p.t * 1.3) * 0.05;
  const hx = L * 0.14 + nl * Math.cos(lift);
  const hy = -L * 0.03 - nl * Math.sin(lift);
  const nw = L * 0.025 * (neckF < 0.6 ? 2 : 1);
  neck(k, L * 0.1, -L * 0.015, L * 0.14 + nl * 0.6, -L * 0.02, hx, hy, nw * 1.25, nw * 0.85);
  // head: small + slim (plesiosaur) or huge crocodile jaws (pliosaur)
  const hl = L * 0.07 * head;
  const open = p.mouth * hl * 0.5;
  k.head = { x: hx + hl * 0.5, y: hy };
  c.beginPath();
  c.moveTo(hx - hl * 0.3, hy - hl * 0.32);
  c.quadraticCurveTo(hx + hl * 0.6, hy - hl * 0.36, hx + hl, hy - hl * 0.05);
  c.lineTo(hx - hl * 0.2, hy + hl * 0.18);
  c.closePath();
  fillStroke(k, k.body);
  c.beginPath();
  c.moveTo(hx - hl * 0.2, hy + hl * 0.12);
  c.lineTo(hx + hl * 0.9, hy + open * 0.6);
  c.lineTo(hx - hl * 0.25, hy + hl * 0.3 + open);
  c.closePath();
  fillStroke(k, k.body);
  c.fillStyle = "#fffaf0";
  c.beginPath();
  for (let i = 0; i < 3 + Math.round(head * 2); i++) {
    const tx = hx + hl * (0.05 + i * (0.8 / (3 + head * 2)));
    c.moveTo(tx, hy + hl * 0.02);
    c.lineTo(tx + hl * 0.05, hy + hl * 0.14);
    c.lineTo(tx + hl * 0.1, hy + hl * 0.02);
  }
  c.fill();
  eye(k, hx + hl * 0.1, hy - hl * 0.15, Math.max(1.5, L * 0.011), true);
  c.restore();
}

/** A camel: long thin legs, a big hump, a swan neck carrying a droopy-lipped head. */
function camel(k: Ctx2) {
  const { c, L, def, p } = k;
  const s = def.shape;
  const bob = (p.bob ?? 0) * (1 - p.lie);
  const legH = L * 0.34 * (s.legs ?? 1) * (1 - p.lie * 0.78);
  const rx = L * 0.28;
  const ry = L * 0.13;
  const bodyCy = -legH - ry * 0.4 + bob;
  const thick = L * 0.065;
  // far legs
  pillarLeg(k, -rx * 0.62, bodyCy + ry * 0.2, legH + ry * 0.2 + bob, p.walk + Math.PI, k.dark, thick);
  pillarLeg(k, rx * 0.55, bodyCy + ry * 0.2, legH + ry * 0.2 + bob, p.walk, k.dark, thick);
  // tail: a short tuft
  c.strokeStyle = k.accent;
  c.lineWidth = L * 0.018;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(-rx * 0.95, bodyCy - ry * 0.1);
  c.quadraticCurveTo(-rx * 1.12, bodyCy + ry * 0.4 + Math.sin(p.t * 3) * L * 0.01, -rx * 1.05, bodyCy + ry * 1.1);
  c.stroke();
  // body + hump
  c.beginPath();
  c.moveTo(-rx, bodyCy);
  c.quadraticCurveTo(-rx * 0.9, bodyCy - ry * 1.1, -rx * 0.35, bodyCy - ry * 1.15);
  c.quadraticCurveTo(-rx * 0.05, bodyCy - ry * 2.9, rx * 0.35, bodyCy - ry * 1.2);
  c.quadraticCurveTo(rx * 1.0, bodyCy - ry * 1.05, rx, bodyCy - ry * 0.1);
  c.quadraticCurveTo(rx * 0.9, bodyCy + ry * 0.95, 0, bodyCy + ry * 0.9);
  c.quadraticCurveTo(-rx * 0.9, bodyCy + ry * 0.95, -rx, bodyCy);
  c.closePath();
  fillStroke(k, k.body);
  // a soft lighter belly + a shaggy hump top
  c.fillStyle = k.belly;
  c.beginPath();
  c.ellipse(0, bodyCy + ry * 0.45, rx * 0.7, ry * 0.35, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = shade(def.look.body, -0.12);
  c.beginPath();
  c.ellipse(-rx * 0.02, bodyCy - ry * 1.85, rx * 0.28, ry * 0.32, 0, 0, Math.PI * 2);
  c.fill();
  // (the saddle sits just behind the hump)
  if (!k.tor) k.tor = { cx: -rx * 0.45, cy: bodyCy - ry * 0.15, rx: rx * 0.6, ry, tilt: 0 };
  mud(k, 0, bodyCy, rx, ry);
  // near legs (knobbly knees)
  pillarLeg(k, -rx * 0.5, bodyCy + ry * 0.4, legH + bob, p.walk, k.body, thick * 1.05);
  pillarLeg(k, rx * 0.68, bodyCy + ry * 0.4, legH + bob, p.walk + Math.PI, k.body, thick * 1.05);
  // neck: dips forward, then up
  const sway = Math.sin(p.t * 1.6) * L * 0.012;
  const graze = p.headDown;
  const nx0 = rx * 0.85;
  const ny0 = bodyCy - ry * 0.3;
  const hx = rx * 1.55 + sway;
  const hy = bodyCy - ry * 2.6 + graze * (legH + ry * 2.4) - p.headUp * L * 0.04 - bob * 0.6;
  c.lineCap = "round";
  c.strokeStyle = OUTLINE;
  c.lineWidth = L * 0.075 + k.lw * 2;
  c.beginPath();
  c.moveTo(nx0, ny0);
  c.quadraticCurveTo(rx * 1.5, bodyCy + ry * 0.3 + graze * L * 0.1, hx - L * 0.02, hy + L * 0.03);
  c.stroke();
  c.strokeStyle = k.body;
  c.lineWidth = L * 0.075;
  c.stroke();
  // head + droopy lips
  const hs = L * 0.07 * (s.head ?? 1) * (1 + p.baby * 0.4);
  k.head = { x: hx + hs, y: hy };
  c.beginPath();
  c.ellipse(hx, hy, hs * 1.05, hs * 0.6, 0.15 + graze * 0.5, 0, Math.PI * 2);
  fillStroke(k, k.body);
  c.beginPath();
  c.ellipse(hx + hs * 0.85, hy + hs * 0.25 + p.mouth * hs * 0.2, hs * 0.38, hs * 0.3, 0.3, 0, Math.PI * 2);
  fillStroke(k, shade(def.look.body, 0.08));
  // ears
  c.fillStyle = k.dark;
  c.beginPath();
  c.ellipse(hx - hs * 0.6, hy - hs * 0.55, hs * 0.14, hs * 0.26, -0.4, 0, Math.PI * 2);
  c.fill();
  eye(k, hx + hs * 0.05, hy - hs * 0.15, hs * 0.16, false);
}

/**
 * The Dinosaur Scorpion: a fantasy giant. Plated segments over a dinosaur's heavy legs, two
 * great pincers and a segmented tail arching over its back to a glowing venom stinger.
 * `mouth` drives the attack: the claws snap and the tail whips forward over the head.
 */
function scorpion(k: Ctx2) {
  const { c, L, def, p } = k;
  const legH = L * 0.13 * (def.shape.legs ?? 1) * (1 - p.lie * 0.75);
  const rx = L * 0.3;
  const ry = L * 0.11;
  const cy = -legH - ry * 0.4;
  const strike = p.mouth;
  const plate = shade(def.look.body, 0.14);
  const glow = def.look.accent;
  // six heavy legs, three a side, scuttling in turn (the far side darker)
  for (let i = 0; i < 3; i++) {
    const x = -rx * 0.55 + i * rx * 0.55;
    pillarLeg(k, x + rx * 0.08, cy + ry * 0.1, legH + ry * 0.35, p.walk * 1.4 + i * 2.1 + Math.PI, k.dark, L * 0.045);
  }
  // the tail: a thick segmented arch rising from the back, curling over to the stinger
  const segs = 12;
  const pts: { x: number; y: number; r: number }[] = [];
  // (an arc round a point above its back: it starts low at the rear, climbs, and curls forward;
  // at rest a tall question mark, striking it whips on over the head)
  const R = L * 0.22 * (def.shape.tail ?? 1) * (1 + strike * 0.15);
  // striking: the whole arch leans forward + down, so the stinger stabs out past the head
  const ax = -rx * 0.3 + strike * rx * 0.85;
  const ay = cy - ry * 0.4 - R * 0.9 + strike * R * 0.25;
  const end = 0.1 - strike * 0.18;
  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    const a = Math.PI * (1.15 - f * (1.15 - end)) + Math.sin(p.t * 1.7 + f * 2) * 0.04 * (1 - strike);
    pts.push({ x: ax + Math.cos(a) * R, y: ay - Math.sin(a) * R * 1.1, r: L * (0.06 - f * 0.028) });
  }
  // the tail's core (so the plates read as one curling tail, not beads)
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const [w2, col] of [[L * 0.09 + k.lw * 2, OUTLINE], [L * 0.085, k.dark]] as const) {
    c.strokeStyle = col;
    c.lineWidth = w2;
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
    c.stroke();
  }
  for (let i = 0; i < pts.length; i++) {
    const q = pts[i];
    const n = pts[Math.min(pts.length - 1, i + 1)];
    c.beginPath();
    c.ellipse(q.x, q.y, q.r * 1.2, q.r, Math.atan2(n.y - q.y, n.x - q.x), 0, Math.PI * 2);
    fillStroke(k, i % 2 ? k.body : plate);
  }
  // stinger: a curved barb with a glowing drop of venom
  const tip = pts[pts.length - 1];
  const pre = pts[pts.length - 2];
  const ang = Math.atan2(tip.y - pre.y, tip.x - pre.x);
  c.save();
  c.translate(tip.x, tip.y);
  c.rotate(ang);
  c.beginPath();
  c.moveTo(0, -L * 0.03);
  c.quadraticCurveTo(L * 0.09, -L * 0.03, L * 0.11, L * 0.04);
  c.quadraticCurveTo(L * 0.05, 0, 0, L * 0.03);
  c.closePath();
  fillStroke(k, "#2a1a12");
  c.globalAlpha = Math.min(1, 0.55 + Math.sin(p.t * 4) * 0.2 + strike * 0.3);
  c.fillStyle = glow;
  c.beginPath();
  c.arc(L * 0.11, L * 0.045, L * (0.014 + strike * 0.01), 0, Math.PI * 2);
  c.fill();
  c.globalAlpha = 1;
  c.restore();
  // the armoured body: overlapping plates and a ridge of spikes
  c.beginPath();
  c.ellipse(0, cy, rx, ry * 1.25, 0, 0, Math.PI * 2);
  fillStroke(k, k.body);
  for (let i = 0; i < 5; i++) {
    const x = -rx * 0.8 + i * rx * 0.4;
    c.beginPath();
    c.ellipse(x, cy - ry * 0.35, rx * 0.24, ry * 0.85, 0, Math.PI, 0);
    fillStroke(k, i % 2 ? plate : shade(def.look.body, 0.05));
    c.fillStyle = "#e9dcc0";
    c.beginPath();
    c.moveTo(x - L * 0.018, cy - ry * 1.05);
    c.lineTo(x, cy - ry * 1.55);
    c.lineTo(x + L * 0.018, cy - ry * 1.05);
    c.fill();
  }
  // a glint along the chitin
  if (k.shaded) {
    c.strokeStyle = "rgba(255,240,210,0.22)";
    c.lineWidth = Math.max(1 / viewDensity, ry * 0.14);
    c.beginPath();
    c.ellipse(0, cy, rx * 0.86, ry * 1.02, 0, Math.PI * 1.15, Math.PI * 1.85);
    c.stroke();
  }
  c.fillStyle = k.belly;
  c.beginPath();
  c.ellipse(rx * 0.1, cy + ry * 0.7, rx * 0.75, ry * 0.32, 0, 0, Math.PI * 2);
  c.fill();
  if (!k.tor) k.tor = { cx: 0, cy, rx, ry: ry * 1.25, tilt: 0 };
  mud(k, 0, cy, rx, ry);
  // near legs
  for (let i = 0; i < 3; i++) {
    const x = -rx * 0.6 + i * rx * 0.55;
    pillarLeg(k, x, cy + ry * 0.5, legH + ry * 0.1, p.walk * 1.4 + i * 2.1, k.body, L * 0.05);
  }
  // head + the two great pincers out in front
  const hx = rx * 1.02;
  const hy = cy + ry * 0.15 + p.headDown * L * 0.03;
  k.head = { x: hx + L * 0.25, y: hy };
  c.beginPath();
  c.ellipse(hx, hy, L * 0.07, L * 0.055, 0, 0, Math.PI * 2);
  fillStroke(k, plate);
  const snap = strike > 0.05 ? (Math.sin(p.t * 14) * 0.5 + 0.5) * strike : 0.12 + Math.sin(p.t * 1.3) * 0.05;
  for (const side of [-1, 1]) {
    const far = side < 0;
    const ax = hx + L * 0.03;
    const ay = hy + side * L * 0.02;
    const ex = hx + L * 0.16;
    const ey = hy - L * 0.07 + side * L * 0.02 + strike * L * 0.04;
    const cx2 = hx + L * 0.3 + strike * L * 0.05;
    const cy2 = hy - L * 0.04 + side * L * 0.015;
    limb(k, ax, ay, ex, ey, cx2 - L * 0.06, cy2, L * 0.045, L * 0.04, far ? k.dark : k.body);
    // the claw: a fat pincer that opens + snaps shut
    c.save();
    c.translate(cx2 - L * 0.04, cy2);
    c.beginPath();
    c.ellipse(0, 0, L * 0.08, L * 0.055, 0, 0, Math.PI * 2);
    fillStroke(k, far ? k.dark : plate);
    for (const jaw of [-1, 1]) {
      c.save();
      c.rotate(jaw * (0.12 + snap * 0.55));
      c.beginPath();
      c.moveTo(L * 0.05, -L * 0.016 * jaw);
      c.quadraticCurveTo(L * 0.14, -L * 0.04 * jaw, L * 0.17, L * 0.004 * jaw);
      c.lineTo(L * 0.06, L * 0.016 * jaw);
      c.closePath();
      fillStroke(k, far ? k.dark : shade(def.look.body, 0.2));
      c.restore();
    }
    c.restore();
  }
  // a cluster of small eyes that glow when it means business
  c.fillStyle = strike > 0.1 ? "#ffcf4a" : "#1a120c";
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.arc(hx + L * 0.015 + i * L * 0.016, hy - L * 0.035 + (i % 2) * L * 0.006, Math.max(1, L * 0.008), 0, Math.PI * 2);
    c.fill();
  }
}

/**
 * A big cat (the snow leopard): low and long, a thick furry tail as long as its body, wide snowshoe
 * paws, a small round head with rounded ears. It slinks low when stalking (headDown), and the mouth
 * opens in a snarl when it pounces.
 */
function cat(k: Ctx2) {
  const { c, L, def, p } = k;
  const s = def.shape;
  const crouch = Math.max(p.headDown * 0.5, 0);
  const bob = (p.bob ?? 0) * (1 - p.lie);
  const legH = L * 0.2 * (s.legs ?? 1) * (1 - p.lie * 0.75) * (1 - crouch * 0.35);
  const rx = L * 0.27;
  const ry = L * 0.1;
  const cx = -L * 0.02;
  const cy = -legH - ry * 0.55 + bob;
  const thick = L * 0.06;
  // far legs
  pillarLeg(k, cx - rx * 0.6, cy + ry * 0.2, legH + ry * 0.3 + bob, p.walk + Math.PI, k.dark, thick);
  pillarLeg(k, cx + rx * 0.62, cy + ry * 0.2, legH + ry * 0.3 + bob, p.walk, k.dark, thick * 0.95);
  // the great furry tail: a thick curve trailing low then up (it swishes when it's about to pounce)
  const sw = Math.sin(p.t * 1.8) * L * 0.03 + p.tailSwing * L * 0.1 - (p.tailLift ?? 0) * L * 0.05;
  const tl = L * 0.55 * (s.tail ?? 1);
  c.lineCap = "round";
  for (const [wid, col] of [[L * 0.085 + k.lw * 2, OUTLINE], [L * 0.085, k.body]] as const) {
    c.strokeStyle = col;
    c.lineWidth = wid;
    c.beginPath();
    c.moveTo(cx - rx * 0.85, cy - ry * 0.2);
    c.quadraticCurveTo(cx - rx - tl * 0.55, cy + ry * 1.4 + sw * 0.4, cx - rx - tl * 0.95, cy - ry * 0.4 + sw);
    c.stroke();
  }
  // dark rings on a spotted cat's tail; a plain one (the mountain lion) has a dark tip
  const spotted = def.look.pattern === "spots";
  if (!spotted) {
    c.fillStyle = k.accent;
    c.beginPath();
    c.arc(cx - rx - tl * 0.95, cy - ry * 0.4 + sw, L * 0.045, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = k.accent;
  c.lineWidth = L * 0.014;
  for (let i = 1; i <= (spotted ? 4 : 0); i++) {
    const f = i / 5;
    const x = cx - rx - tl * 0.95 * f;
    const y = cy + ry * (1.1 * Math.sin(f * Math.PI)) + sw * f;
    c.beginPath();
    c.arc(x, y, L * 0.034, 0, Math.PI * 2);
    c.stroke();
  }
  // long low body
  c.beginPath();
  c.ellipse(cx, cy, rx, ry * (1 + p.lie * 0.15), crouch * 0.12, 0, Math.PI * 2);
  fillStroke(k, k.body);
  c.fillStyle = k.belly;
  c.beginPath();
  c.ellipse(cx + rx * 0.1, cy + ry * 0.45, rx * 0.78, ry * 0.45, 0, 0, Math.PI * 2);
  c.fill();
  // rosettes: open dark rings, the snow leopard's smoky spots
  c.strokeStyle = shade(def.look.accent, 0.1);
  c.lineWidth = Math.max(0.8, L * 0.01);
  for (let i = 0; i < (spotted ? 9 : 0); i++) {
    const x = cx - rx * 0.75 + ((i * 37) % 10) / 10 * rx * 1.5;
    const y = cy - ry * 0.55 + ((i * 53) % 10) / 10 * ry * 0.85;
    c.beginPath();
    c.arc(x, y, L * 0.016 + (i % 3) * L * 0.003, 0.3, Math.PI * 1.7);
    c.stroke();
  }
  if (!k.tor) k.tor = { cx, cy, rx, ry, tilt: 0 };
  mud(k, cx, cy, rx, ry);
  // near legs + big furry paws
  pillarLeg(k, cx - rx * 0.5, cy + ry * 0.4, legH + ry * 0.1 + bob, p.walk, k.body, thick * 1.05);
  pillarLeg(k, cx + rx * 0.72, cy + ry * 0.4, legH + ry * 0.1 + bob, p.walk + Math.PI, k.body, thick);
  // head: low and forward, small rounded ears
  const hs = L * 0.085 * (s.head ?? 1) * (1 + p.baby * 0.45);
  const hx = cx + rx * 1.08;
  const hy = cy - ry * 0.35 + p.headDown * L * 0.06 - p.headUp * L * 0.04 - bob * 0.7;
  k.head = { x: hx + hs * 0.7, y: hy };
  c.beginPath();
  c.ellipse(hx, hy, hs, hs * 0.85, 0, 0, Math.PI * 2);
  fillStroke(k, k.body);
  for (const ex of [-0.55, 0.15]) {
    c.beginPath();
    c.ellipse(hx + hs * ex, hy - hs * 0.8, hs * 0.26, hs * 0.22, 0, 0, Math.PI * 2);
    fillStroke(k, shade(def.look.body, -0.06));
  }
  // muzzle + nose + a snarl
  c.beginPath();
  c.ellipse(hx + hs * 0.7, hy + hs * 0.2, hs * 0.42, hs * 0.32, 0, 0, Math.PI * 2);
  fillStroke(k, k.belly);
  c.fillStyle = "#c98f86";
  c.beginPath();
  c.ellipse(hx + hs * 1.02, hy + hs * 0.05, hs * 0.11, hs * 0.08, 0, 0, Math.PI * 2);
  c.fill();
  if (p.mouth > 0.1) {
    c.fillStyle = "#5a2626";
    c.beginPath();
    c.ellipse(hx + hs * 0.78, hy + hs * 0.42, hs * 0.26, hs * 0.12 * p.mouth, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#fff";
    c.fillRect(hx + hs * 0.62, hy + hs * 0.33, hs * 0.07, hs * 0.14);
    c.fillRect(hx + hs * 0.88, hy + hs * 0.33, hs * 0.07, hs * 0.14);
  }
  // pale green-grey eyes
  eye(k, hx + hs * 0.35, hy - hs * 0.15, hs * 0.17, p.mouth > 0.3);
}

/**
 * A mountain goat / bighorn sheep (the mountain ranges, mountainLife.ts): a stocky climber on short sturdy
 * legs with a deep chest, a flick of a tail, a beard + shaggy woolly skirt (`fur`), a white rump patch
 * (pattern "bands") and horns: short black daggers swept back (`goat`) or great curling coils (`ram`).
 */
function goat(k: Ctx2) {
  const { c, L, def, p } = k;
  const s = def.shape;
  const bob = (p.bob ?? 0) * (1 - p.lie);
  const legH = L * 0.26 * (s.legs ?? 1) * (1 - p.lie * 0.78);
  const rx = L * 0.25;
  const ry = L * 0.14 * (s.slim ?? 1) * (s.hump ? 1.12 : 1);
  const cy = -legH - ry * 0.5 + bob;
  const thick = L * 0.055 * (s.slim ? 0.82 : 1) * (s.hump ? 1.25 : 1);
  // far legs
  pillarLeg(k, -rx * 0.6, cy + ry * 0.2, legH + ry * 0.3 + bob, p.walk + Math.PI, k.dark, thick);
  pillarLeg(k, rx * 0.55, cy + ry * 0.2, legH + ry * 0.3 + bob, p.walk, k.dark, thick);
  // a short tail, flicking
  c.beginPath();
  c.ellipse(-rx * 1.0, cy - ry * 0.55 + Math.sin(p.t * 4) * L * 0.006, L * 0.03, L * 0.045, -0.5, 0, Math.PI * 2);
  fillStroke(k, k.body);
  // body: a deep chest, higher at the shoulders
  c.beginPath();
  c.moveTo(-rx, cy);
  c.quadraticCurveTo(-rx * 0.9, cy - ry * 1.05, 0, cy - ry * 1.05);
  c.quadraticCurveTo(rx * 0.85, cy - ry * 1.4, rx * 1.02, cy - ry * 0.2);
  c.quadraticCurveTo(rx * 0.95, cy + ry * 1.05, 0, cy + ry * 0.95);
  c.quadraticCurveTo(-rx * 0.95, cy + ry * 0.95, -rx, cy);
  c.closePath();
  fillStroke(k, k.body);
  c.fillStyle = k.belly;
  c.beginPath();
  c.ellipse(rx * 0.05, cy + ry * 0.5, rx * 0.62, ry * 0.35, 0, 0, Math.PI * 2);
  c.fill();
  // a bighorn's white rump patch
  if (def.look.pattern === "bands") {
    c.beginPath();
    c.ellipse(-rx * 0.82, cy - ry * 0.05, rx * 0.22, ry * 0.6, 0.15, 0, Math.PI * 2);
    c.fill();
  }
  // a buffalo's great hump + the dark shaggy cape over its shoulders and forelegs
  if (s.hump) {
    const cape = shade(def.look.body, -0.22);
    c.beginPath();
    c.moveTo(-rx * 0.05, cy - ry * 0.9);
    c.quadraticCurveTo(rx * 0.25, cy - ry * 2.05, rx * 0.78, cy - ry * 1.35);
    c.quadraticCurveTo(rx * 1.15, cy - ry * 0.6, rx * 1.05, cy + ry * 0.35);
    c.lineTo(rx * 0.95, cy + ry * 1.25);
    // the ragged lower edge of the cape
    for (let i = 0; i < 6; i++) c.lineTo(rx * (0.82 - i * 0.16), cy + ry * (i % 2 ? 0.95 : 1.3));
    c.quadraticCurveTo(-rx * 0.2, cy + ry * 0.2, -rx * 0.05, cy - ry * 0.9);
    c.closePath();
    fillStroke(k, cape);
    if (k.fine) {
      // tufts of wool on the hump
      c.strokeStyle = shade(def.look.body, -0.35);
      c.lineWidth = Math.max(0.7, L * 0.008);
      c.beginPath();
      for (let i = 0; i < 7; i++) {
        const x = rx * (0.05 + i * 0.13);
        const y = cy - ry * (1.2 + Math.sin((i / 6) * Math.PI) * 0.55);
        c.moveTo(x, y + ry * 0.25);
        c.quadraticCurveTo(x + L * 0.01, y + ry * 0.05, x - L * 0.005, y - ry * 0.12);
      }
      c.stroke();
    }
  } else if (s.fur) {
    // a mountain goat's shaggy woolly skirt + a hump of wool on the shoulders
    c.fillStyle = shade(def.look.body, -0.08);
    c.beginPath();
    for (let i = 0; i < 7; i++) {
      const x = -rx * 0.75 + (i / 6) * rx * 1.45;
      c.moveTo(x, cy + ry * 0.7);
      c.lineTo(x + L * 0.018, cy + ry * 1.25 + (i % 2) * L * 0.012);
      c.lineTo(x + L * 0.036, cy + ry * 0.7);
    }
    c.fill();
    c.beginPath();
    c.ellipse(rx * 0.5, cy - ry * 1.05, rx * 0.36, ry * 0.42, -0.15, 0, Math.PI * 2);
    fillStroke(k, shade(def.look.body, 0.04));
  }
  if (!k.tor) k.tor = { cx: 0, cy, rx, ry, tilt: 0 };
  mud(k, 0, cy, rx, ry);
  // near legs
  pillarLeg(k, -rx * 0.48, cy + ry * 0.45, legH + bob, p.walk, k.body, thick * 1.05);
  pillarLeg(k, rx * 0.62, cy + ry * 0.45, legH + bob, p.walk + Math.PI, k.body, thick * 1.05);
  // neck + head (down to graze, up to look round)
  // (a buffalo carries its great head low, out in front of the hump; a deer holds its high on a long neck)
  const graze = s.hump ? Math.max(0.45, p.headDown) : p.headDown;
  const hs = L * 0.075 * (s.head ?? 1) * (1 + p.baby * 0.4);
  const hx = rx * (s.hump ? 1.18 : 1.25) + graze * L * 0.05;
  const hy = cy - ry * (s.slim ? 1.9 : 1.35) + graze * (legH + ry * (s.slim ? 1.8 : 1.2)) - p.headUp * L * 0.05 - bob * 0.6;
  k.head = { x: hx + hs * 0.8, y: hy };
  c.lineCap = "round";
  c.strokeStyle = OUTLINE;
  c.lineWidth = L * (s.slim ? 0.065 : 0.09) + k.lw * 2;
  c.beginPath();
  c.moveTo(rx * 0.72, cy - ry * 0.55);
  c.lineTo(hx - hs * 0.3, hy + hs * 0.2);
  c.stroke();
  c.strokeStyle = s.hump ? shade(def.look.body, -0.22) : k.body;
  c.lineWidth = L * (s.slim ? 0.065 : 0.09);
  c.stroke();
  // horns, behind the head
  const hornA = def.look.accent;
  let bisonHorns: (() => void) | null = null;
  if (s.horns === "antler") {
    // a stag's branching antlers (none on a young one): a main beam sweeping up + back, tines off it
    const grow = Math.max(0, 1 - p.baby * 1.6);
    if (grow > 0.05) {
      const bx = hx - hs * 0.15;
      const by = hy - hs * 0.55;
      const len = hs * 2.3 * grow;
      for (const side of [0, 1]) {
        const ox = side * hs * 0.22;
        const col = side ? shade(hornA, -0.15) : hornA;
        // main beam
        const ex = bx + ox - len * 0.45;
        const ey = by - len;
        for (const [wid, cl] of [[Math.max(1.2, hs * 0.14) + k.lw * 2, OUTLINE], [Math.max(1.2, hs * 0.14), col]] as const) {
          c.strokeStyle = cl;
          c.lineWidth = wid;
          c.beginPath();
          c.moveTo(bx + ox, by);
          c.quadraticCurveTo(bx + ox - len * 0.05, by - len * 0.6, ex, ey);
          // the tines: forward + up off the beam
          for (const f of [0.3, 0.58, 0.82]) {
            const tx = bx + ox - len * 0.45 * f * f - len * 0.03;
            const ty = by - len * f;
            c.moveTo(tx, ty);
            c.lineTo(tx + len * 0.22, ty - len * 0.16);
          }
          c.stroke();
        }
      }
    }
  } else if (s.horns === "bison") {
    // short horns hooking out + up from either side of the shaggy brow (drawn over it, below)
    bisonHorns = () => {
      for (const off of [0, 0.42]) {
        for (const [wid, col] of [[hs * 0.22 + k.lw * 2, OUTLINE], [hs * 0.22, off ? hornA : shade(hornA, 0.2)]] as const) {
          c.strokeStyle = col;
          c.lineWidth = wid;
          c.beginPath();
          c.moveTo(hx - hs * 0.3 + off * hs, hy - hs * 0.45);
          c.quadraticCurveTo(hx - hs * 0.85 + off * hs, hy - hs * 0.7, hx - hs * 0.7 + off * hs, hy - hs * 1.3);
          c.stroke();
        }
      }
    };
  } else if (s.horns === "ram") {
    // great curling coils round the ear
    for (const [wid, col] of [[hs * 0.5 + k.lw * 2, OUTLINE], [hs * 0.5, hornA]] as const) {
      c.strokeStyle = col;
      c.lineWidth = wid;
      c.beginPath();
      c.moveTo(hx - hs * 0.1, hy - hs * 0.5);
      c.bezierCurveTo(hx - hs * 1.3, hy - hs * 1.55, hx - hs * 1.95, hy + hs * 0.15, hx - hs * 0.95, hy + hs * 0.75);
      c.quadraticCurveTo(hx - hs * 0.35, hy + hs * 0.95, hx - hs * 0.25, hy + hs * 0.4);
      c.stroke();
    }
    // ridges across the horn
    c.strokeStyle = shade(hornA, -0.25);
    c.lineWidth = Math.max(0.6, hs * 0.06);
    for (let i = 1; i < 6; i++) {
      const a = 2.4 + i * 0.55;
      const cxr = hx - hs * 0.95;
      const cyr = hy - hs * 0.15;
      c.beginPath();
      c.moveTo(cxr + Math.cos(a) * hs * 0.55, cyr + Math.sin(a) * hs * 0.55);
      c.lineTo(cxr + Math.cos(a) * hs * 0.95, cyr + Math.sin(a) * hs * 0.95);
      c.stroke();
    }
  } else if (s.horns === "goat") {
    // short black daggers, swept back
    for (const off of [0, 0.16]) {
      for (const [wid, col] of [[hs * 0.2 + k.lw * 2, OUTLINE], [hs * 0.2, hornA]] as const) {
        c.strokeStyle = col;
        c.lineWidth = wid;
        c.beginPath();
        c.moveTo(hx - hs * 0.05 + off * hs, hy - hs * 0.45);
        c.quadraticCurveTo(hx - hs * 0.45 + off * hs, hy - hs * 1.45, hx - hs * 0.95 + off * hs, hy - hs * 1.3);
        c.stroke();
      }
    }
  }
  // the head: long + narrow, a soft muzzle
  c.beginPath();
  c.ellipse(hx, hy, hs, hs * 0.62, 0.35 + graze * 0.6, 0, Math.PI * 2);
  fillStroke(k, k.body);
  c.beginPath();
  c.ellipse(hx + hs * 0.75, hy + hs * 0.38 + graze * hs * 0.2, hs * 0.38, hs * 0.3, 0.4, 0, Math.PI * 2);
  fillStroke(k, shade(def.look.body, 0.05));
  c.fillStyle = "#3b302a";
  c.beginPath();
  c.ellipse(hx + hs * 1.02, hy + hs * 0.35 + graze * hs * 0.2, hs * 0.09, hs * 0.07, 0, 0, Math.PI * 2);
  c.fill();
  // a buffalo's shaggy brow + forelock over the face
  if (s.hump) {
    c.beginPath();
    c.ellipse(hx - hs * 0.2, hy - hs * 0.25, hs * 0.65, hs * 0.5, 0.2, 0, Math.PI * 2);
    fillStroke(k, shade(def.look.body, -0.28));
  }
  bisonHorns?.();
  // a goat's (or a buffalo's) beard
  if (s.fur) {
    c.beginPath();
    c.moveTo(hx + hs * 0.4, hy + hs * 0.5);
    c.lineTo(hx + hs * 0.55, hy + hs * 1.4);
    c.lineTo(hx + hs * 0.82, hy + hs * 0.6);
    c.closePath();
    fillStroke(k, shade(def.look.body, -0.06));
  }
  // ear
  c.beginPath();
  c.ellipse(hx - hs * 0.45, hy - hs * 0.3, hs * 0.32, hs * 0.13, -0.5, 0, Math.PI * 2);
  fillStroke(k, k.body);
  eye(k, hx + hs * 0.12, hy - hs * 0.12, hs * 0.16, false);
}

/**
 * A wolf (the ranges' packs, mountainLife.ts): lean and long-legged, a deep chest and a tucked waist, a
 * dark saddle along the back, a bushy tail carried low (up when it means business), a long muzzle and
 * tall pointed ears. It points its nose at the sky to howl (headUp), and snarls with its teeth bared.
 */
function canine(k: Ctx2) {
  const { c, L, def, p } = k;
  const s = def.shape;
  const crouch = Math.max(p.headDown * 0.4, 0);
  const bob = (p.bob ?? 0) * (1 - p.lie);
  const legH = L * 0.25 * (s.legs ?? 1) * (1 - p.lie * 0.78) * (1 - crouch * 0.25);
  const rx = L * 0.26;
  const ry = L * 0.105;
  const cx = -L * 0.02;
  const cy = -legH - ry * 0.5 + bob;
  const thick = L * 0.045;
  const dark = shade(def.look.body, -0.3);
  // far legs
  pillarLeg(k, cx - rx * 0.6, cy + ry * 0.2, legH + ry * 0.3 + bob, p.walk + Math.PI, k.dark, thick);
  pillarLeg(k, cx + rx * 0.62, cy + ry * 0.2, legH + ry * 0.3 + bob, p.walk, k.dark, thick * 0.95);
  // the bushy tail: carried low + a little out; up level when it's hunting or squaring up
  const alert = p.mouth > 0.2 || p.lunge ? 1 : 0;
  const sw = Math.sin(p.t * 2.2) * L * 0.02 + p.tailSwing * L * 0.08 - (p.tailLift ?? 0) * L * 0.04;
  const tl = L * 0.36 * (s.tail ?? 1);
  const tx0 = cx - rx * 0.9;
  const ty0 = cy - ry * 0.45;
  const tex = tx0 - tl * 0.9;
  const tey = ty0 + tl * (0.75 - alert * 0.65) + sw;
  c.beginPath();
  c.moveTo(tx0, ty0 - L * 0.02);
  c.quadraticCurveTo(tx0 - tl * 0.5, ty0 - L * 0.05 + sw * 0.4, tex, tey);
  c.quadraticCurveTo(tx0 - tl * 0.45, ty0 + L * 0.07 + sw * 0.4, tx0, ty0 + L * 0.035);
  c.closePath();
  fillStroke(k, k.body);
  // its dark tip
  c.fillStyle = k.accent;
  c.beginPath();
  c.ellipse(tex + tl * 0.06, tey - L * 0.004, L * 0.03, L * 0.02, Math.atan2(tey - ty0, tex - tx0), 0, Math.PI * 2);
  c.fill();
  // body: a deep chest, tucked up at the waist
  c.beginPath();
  c.moveTo(cx - rx, cy - ry * 0.25);
  c.quadraticCurveTo(cx - rx * 0.6, cy - ry * 1.15, cx + rx * 0.2, cy - ry * 1.1);
  c.quadraticCurveTo(cx + rx * 0.95, cy - ry * 1.25, cx + rx * 1.05, cy - ry * 0.15);
  c.quadraticCurveTo(cx + rx * 1.0, cy + ry * 1.25, cx + rx * 0.35, cy + ry * 1.05);
  c.quadraticCurveTo(cx - rx * 0.2, cy + ry * 0.55, cx - rx * 0.75, cy + ry * 0.6);
  c.quadraticCurveTo(cx - rx * 1.05, cy + ry * 0.4, cx - rx, cy - ry * 0.25);
  c.closePath();
  fillStroke(k, k.body);
  // pale chest + belly
  c.fillStyle = k.belly;
  c.beginPath();
  c.ellipse(cx + rx * 0.55, cy + ry * 0.45, rx * 0.42, ry * 0.5, -0.2, 0, Math.PI * 2);
  c.fill();
  // the dark saddle along the back
  c.fillStyle = dark;
  c.beginPath();
  c.moveTo(cx - rx * 0.85, cy - ry * 0.55);
  c.quadraticCurveTo(cx - rx * 0.3, cy - ry * 1.2, cx + rx * 0.45, cy - ry * 1.12);
  c.quadraticCurveTo(cx + rx * 0.1, cy - ry * 0.45, cx - rx * 0.85, cy - ry * 0.55);
  c.fill();
  // a ruff of fur at the neck
  if (k.fine) {
    c.strokeStyle = shade(def.look.body, -0.15);
    c.lineWidth = Math.max(0.7, L * 0.008);
    c.beginPath();
    for (let i = 0; i < 5; i++) {
      const y = cy - ry * 0.8 + i * ry * 0.38;
      c.moveTo(cx + rx * 0.72, y);
      c.lineTo(cx + rx * 0.86, y + ry * 0.2);
    }
    c.stroke();
  }
  if (!k.tor) k.tor = { cx, cy, rx, ry, tilt: 0 };
  mud(k, cx, cy, rx, ry);
  // near legs
  pillarLeg(k, cx - rx * 0.5, cy + ry * 0.4, legH + ry * 0.1 + bob, p.walk, k.body, thick * 1.05);
  pillarLeg(k, cx + rx * 0.72, cy + ry * 0.45, legH + bob, p.walk + Math.PI, k.body, thick);
  // the head: forward on a strong neck; nose to the sky to howl
  const howl = Math.min(1, p.headUp * 1.4);
  const hs = L * 0.088 * (s.head ?? 1) * (1 + p.baby * 0.45);
  const hx = cx + rx * 1.12 - howl * L * 0.03;
  const hy = cy - ry * 0.95 + p.headDown * L * 0.07 - howl * L * 0.08 - bob * 0.7;
  k.head = { x: hx + hs * 1.1, y: hy };
  c.lineCap = "round";
  for (const [wid, col] of [[L * 0.075 + k.lw * 2, OUTLINE], [L * 0.075, k.body]] as const) {
    c.strokeStyle = col;
    c.lineWidth = wid;
    c.beginPath();
    c.moveTo(cx + rx * 0.75, cy - ry * 0.35);
    c.lineTo(hx - hs * 0.2, hy + hs * 0.2);
    c.stroke();
  }
  c.save();
  c.translate(hx, hy);
  c.rotate(-howl * 0.85 + p.headDown * 0.25);
  // tall pointed ears (laid back flat in a snarl)
  const flat = p.mouth > 0.3 ? 0.6 : 0;
  for (const [ex, col] of [[-0.45, shade(def.look.body, -0.12)], [-0.15, k.body]] as const) {
    c.beginPath();
    c.moveTo(hs * ex - hs * 0.22, -hs * 0.45);
    c.lineTo(hs * ex - hs * (0.1 + flat * 0.6), -hs * (1.35 - flat * 0.7));
    c.lineTo(hs * ex + hs * 0.22, -hs * 0.5);
    c.closePath();
    fillStroke(k, col);
  }
  // skull
  c.beginPath();
  c.ellipse(0, 0, hs * 0.72, hs * 0.6, 0, 0, Math.PI * 2);
  fillStroke(k, k.body);
  // long muzzle (the jaw drops to snarl or howl)
  const jaw = Math.max(p.mouth, howl * 0.55);
  c.beginPath();
  c.moveTo(hs * 0.3, -hs * 0.32);
  c.lineTo(hs * 1.35, -hs * 0.12);
  c.quadraticCurveTo(hs * 1.5, hs * 0.02, hs * 1.32, hs * 0.12);
  c.lineTo(hs * 0.35, hs * 0.3);
  c.closePath();
  fillStroke(k, shade(def.look.body, 0.08));
  // lower jaw
  c.save();
  c.translate(hs * 0.4, hs * 0.22);
  c.rotate(jaw * 0.45);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(hs * 0.85, -hs * 0.02);
  c.lineTo(hs * 0.8, hs * 0.14);
  c.lineTo(0, hs * 0.2);
  c.closePath();
  fillStroke(k, k.belly);
  c.restore();
  if (jaw > 0.15) {
    c.fillStyle = "#5a2626";
    c.beginPath();
    c.moveTo(hs * 0.45, hs * 0.24);
    c.lineTo(hs * 1.25, hs * 0.14);
    c.lineTo(hs * 1.2, hs * 0.14 + jaw * hs * 0.35);
    c.closePath();
    c.fill();
    if (p.mouth > 0.2) {
      // bared fangs
      c.fillStyle = "#fff";
      c.beginPath();
      c.moveTo(hs * 1.12, hs * 0.13);
      c.lineTo(hs * 1.16, hs * 0.3);
      c.lineTo(hs * 1.2, hs * 0.13);
      c.moveTo(hs * 0.8, hs * 0.18);
      c.lineTo(hs * 0.84, hs * 0.32);
      c.lineTo(hs * 0.88, hs * 0.17);
      c.fill();
    }
  }
  // pale cheek mask + black nose
  c.fillStyle = k.belly;
  c.beginPath();
  c.ellipse(hs * 0.3, hs * 0.2, hs * 0.38, hs * 0.22, 0.15, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#1c1816";
  c.beginPath();
  c.ellipse(hs * 1.4, -hs * 0.06, hs * 0.12, hs * 0.1, 0, 0, Math.PI * 2);
  c.fill();
  // amber eyes, narrowed in a snarl
  eye(k, hs * 0.35, -hs * 0.2, hs * 0.15, p.mouth > 0.3);
  c.restore();
}

/**
 * The Yeti: a towering shaggy ape-like giant on two legs. Long white fur hangs in layers, a dark
 * leathery face, long arms that swing as it walks; it rears up and beats its chest to roar
 * (headUp), and swings its arms overhead to hurl ice (mouth).
 */
function yeti(k: Ctx2) {
  const { c, L, def, p } = k;
  const s = def.shape;
  const tall = 1 - p.lie * 0.7;
  const bob = (p.bob ?? 0) * (1 - p.lie);
  const legH = L * 0.32 * (s.legs ?? 1) * tall;
  const hipY = -legH + bob;
  const torsoH = L * 0.42 * tall;
  const cx = 0;
  const sway = Math.sin(p.walk) * p.stride * L * 0.02;
  const fur = k.body;
  const furD = shade(def.look.body, -0.14);
  const skinC = def.look.accent;
  // legs: thick and furry, big flat feet
  for (const [ph, col, off] of [[p.walk + Math.PI, furD, -0.06], [p.walk, fur, 0.07]] as const) {
    const sw = Math.sin(ph) * p.stride;
    const fx = cx + off * L + sw * L * 0.12;
    limb(k, cx + off * L, hipY, fx + L * 0.01, hipY * 0.45, fx, -Math.max(0, Math.cos(ph)) * p.stride * L * 0.05, L * 0.12, L * 0.1, col);
    c.fillStyle = shade(skinC, 0.15);
    c.beginPath();
    c.ellipse(fx + L * 0.04, -Math.max(0, Math.cos(ph)) * p.stride * L * 0.05, L * 0.09, L * 0.03, 0, 0, Math.PI * 2);
    c.fill();
  }
  // far arm (swings opposite the near one; raised overhead to throw)
  const lift = Math.max(p.mouth, p.headUp * 0.6);
  const shoulderY = hipY - torsoH * 0.82 + sway;
  const armSwing = Math.sin(p.walk) * p.stride * 0.5;
  limb(k, cx - L * 0.08, shoulderY, cx - L * 0.12 - armSwing * L * 0.1, shoulderY + L * 0.2 - lift * L * 0.42, cx - L * 0.1 - armSwing * L * 0.16, shoulderY + L * 0.38 - lift * L * 0.75, L * 0.1, L * 0.085, furD);
  // the shaggy torso: a big rounded mass with layered fur hanging down
  c.beginPath();
  c.moveTo(cx - L * 0.15, hipY + L * 0.02);
  c.quadraticCurveTo(cx - L * 0.2, hipY - torsoH * 0.6, cx - L * 0.1, hipY - torsoH + sway);
  c.quadraticCurveTo(cx + L * 0.02, hipY - torsoH * 1.08 + sway, cx + L * 0.14, hipY - torsoH * 0.9 + sway);
  c.quadraticCurveTo(cx + L * 0.2, hipY - torsoH * 0.45, cx + L * 0.15, hipY + L * 0.02);
  c.closePath();
  fillStroke(k, fur);
  if (!k.tor) k.tor = { cx, cy: hipY - torsoH * 0.55, rx: L * 0.16, ry: torsoH * 0.5, tilt: 0 };
  c.strokeStyle = furD;
  c.lineWidth = Math.max(0.8, L * 0.008);
  c.beginPath();
  for (let row = 0; row < 4; row++) {
    const y = hipY - torsoH * (0.15 + row * 0.2) + sway;
    for (let i = -3; i <= 3; i++) {
      const x = cx + i * L * 0.04;
      c.moveTo(x, y - L * 0.02);
      c.quadraticCurveTo(x + L * 0.008, y + L * 0.02, x - L * 0.004, y + L * 0.05);
    }
  }
  c.stroke();
  // a ragged fringe hanging over the hips
  c.fillStyle = fur;
  c.beginPath();
  for (let i = 0; i <= 8; i++) {
    const x = cx - L * 0.15 + (i / 8) * L * 0.3;
    const y = hipY + L * (i % 2 ? 0.06 : 0.02);
    if (i) c.lineTo(x, y);
    else c.moveTo(x, y - L * 0.04);
  }
  c.lineTo(cx + L * 0.15, hipY - L * 0.04);
  c.closePath();
  c.fill();
  // head: furry dome over a dark leathery face
  const hs = L * 0.1 * (s.head ?? 1) * (1 + p.baby * 0.4);
  const hx = cx + L * 0.05;
  const hy = hipY - torsoH - hs * 0.55 + sway - p.headUp * L * 0.03;
  k.head = { x: hx + hs * 0.3, y: hy + hs * 0.3 };
  c.beginPath();
  c.ellipse(hx, hy, hs, hs * 1.05, 0, 0, Math.PI * 2);
  fillStroke(k, fur);
  c.beginPath();
  c.ellipse(hx + hs * 0.3, hy + hs * 0.2, hs * 0.6, hs * 0.55, 0, 0, Math.PI * 2);
  fillStroke(k, skinC);
  // brow, eyes that glint icy blue, and a mouth that roars
  c.fillStyle = fur;
  c.beginPath();
  c.ellipse(hx + hs * 0.3, hy - hs * 0.15, hs * 0.66, hs * 0.18, 0, Math.PI, 0);
  c.fill();
  c.fillStyle = p.mouth > 0.3 || p.headUp > 0.3 ? "#9fe4ff" : "#151a20";
  for (const ex of [0.08, 0.5]) {
    c.beginPath();
    c.arc(hx + hs * ex, hy + hs * 0.02, Math.max(1, hs * 0.08), 0, Math.PI * 2);
    c.fill();
  }
  const roar = Math.max(p.mouth, p.headUp);
  c.fillStyle = "#3a1d1d";
  c.beginPath();
  c.ellipse(hx + hs * 0.32, hy + hs * 0.45, hs * 0.26, hs * (0.06 + roar * 0.2), 0, 0, Math.PI * 2);
  c.fill();
  if (roar > 0.3) {
    c.fillStyle = "#f4f1e8";
    c.fillRect(hx + hs * 0.14, hy + hs * 0.36, hs * 0.08, hs * 0.1);
    c.fillRect(hx + hs * 0.44, hy + hs * 0.36, hs * 0.08, hs * 0.1);
  }
  // near arm: long, swinging, a big dark hand (overhead with a block of ice when it throws)
  const handX = cx + L * 0.16 + armSwing * L * 0.16;
  const handY = shoulderY + L * 0.4 - lift * L * 0.78;
  limb(k, cx + L * 0.1, shoulderY, cx + L * 0.2 + armSwing * L * 0.1, shoulderY + L * 0.2 - lift * L * 0.42, handX, handY, L * 0.11, L * 0.09, fur);
  c.fillStyle = skinC;
  c.beginPath();
  c.ellipse(handX, handY + L * 0.02, L * 0.045, L * 0.04, 0, 0, Math.PI * 2);
  c.fill();
  if (p.mouth > 0.5) {
    c.fillStyle = "rgba(200,240,255,0.92)";
    c.strokeStyle = "rgba(90,150,200,0.8)";
    c.lineWidth = k.lw;
    c.beginPath();
    c.moveTo(handX - L * 0.07, handY - L * 0.03);
    c.lineTo(handX + L * 0.01, handY - L * 0.12);
    c.lineTo(handX + L * 0.09, handY - L * 0.05);
    c.lineTo(handX + L * 0.03, handY + L * 0.02);
    c.closePath();
    c.fill();
    c.stroke();
  }
}

/** A shaggy winter coat (fur) + frost (pale ice tips, a sparkle) over the body, for the snowy peaks' animals. */
function winterCoat(k: Ctx2) {
  const { c, L, def, p } = k;
  const s = def.shape;
  if (!s.fur && !s.frost) return;
  // (it follows the torso the painter actually drew: bob, lean and lying down included)
  const t = k.tor;
  const cx = t ? t.cx : -L * 0.03;
  const cy = t ? t.cy : -L * 0.36;
  const rx = t ? t.rx : L * 0.28;
  const ry = t ? t.ry : L * 0.14;
  if (s.fur) {
    // long hair hanging off the back and the belly, swaying a little as it walks
    const sw = Math.sin(p.walk) * p.stride * L * 0.008;
    const n = L > 70 ? 15 : 9;
    c.lineCap = "round";
    for (const [col, wid] of [[shade(def.look.body, -0.22), L * 0.022], [shade(def.look.body, 0.08), L * 0.012]] as const) {
      c.strokeStyle = col;
      c.lineWidth = wid;
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (1.08 + (i / (n - 1)) * 0.84);
        const x = cx + Math.cos(a) * rx * 0.98;
        const y = cy + Math.sin(a) * ry * 0.98;
        c.moveTo(x, y);
        c.lineTo(x + sw - Math.cos(a) * L * 0.004, y + L * 0.035);
        // and the belly fringe below
        const bx = cx + Math.cos(a) * rx * 0.9;
        const by = cy + ry * 0.85;
        c.moveTo(bx, by);
        c.lineTo(bx + sw * 1.5, by + L * (0.045 + ((i * 7) % 3) * 0.01));
      }
      c.stroke();
    }
  }
  if (s.frost) {
    // ice-blue frost along the top line, and a glint or two
    c.strokeStyle = "rgba(220,245,255,0.85)";
    c.lineWidth = Math.max(0.8, L * 0.012);
    c.beginPath();
    c.ellipse(cx, cy, rx * 0.92, ry * 0.9, t ? t.tilt : 0, Math.PI * 1.15, Math.PI * 1.85);
    c.stroke();
    c.fillStyle = "#ffffff";
    const g = (Math.sin(p.t * 2.3 + L) + 1) / 2;
    c.beginPath();
    for (let i = 0; i < 3; i++) {
      const x = cx + (i - 1) * rx * 0.5;
      const y = cy - ry * 0.85;
      const r = Math.max(0.8, L * 0.008) * (0.6 + g * 0.6);
      c.moveTo(x, y - r * 2);
      c.lineTo(x + r * 0.5, y);
      c.lineTo(x, y + r * 2);
      c.lineTo(x - r * 0.5, y);
      c.closePath();
    }
    c.fill();
  }
}

/** The lava lands' beasts (lavaBeasts.ts): lava glowing through cracks in a crust of black rock, throbbing. */
function emberCrust(k: Ctx2) {
  const { c, L, def, p } = k;
  if (!def.shape.ember) return;
  const t = k.tor;
  const cx = t ? t.cx : -L * 0.03;
  const cy = t ? t.cy : -L * 0.36;
  const rx = t ? t.rx : L * 0.28;
  const ry = t ? t.ry : L * 0.14;
  const tilt = t ? t.tilt : 0;
  const prev = c.globalCompositeOperation;
  const glow = 0.7 + Math.sin(p.t * 3 + L) * 0.2;
  c.save();
  c.translate(cx, cy);
  c.rotate(tilt);
  c.lineCap = "round";
  c.lineJoin = "round";
  // the cracks: a few jagged lines across the hide, a soft glow under each
  const cracks = L > 80 ? 6 : 4;
  for (let pass = 0; pass < 2; pass++) {
    c.globalCompositeOperation = pass ? prev : "lighter";
    c.strokeStyle = pass ? `rgba(255,214,120,${(0.85 * glow).toFixed(3)})` : `rgba(255,110,30,${(0.35 * glow).toFixed(3)})`;
    c.lineWidth = pass ? Math.max(0.8, L * 0.011) : Math.max(2, L * 0.035);
    c.beginPath();
    for (let i = 0; i < cracks; i++) {
      const a0 = (i / cracks) * Math.PI * 2 + 0.4;
      let x = Math.cos(a0) * rx * 0.25;
      let y = Math.sin(a0) * ry * 0.25;
      c.moveTo(x, y);
      for (let s = 1; s <= 3; s++) {
        const a = a0 + (((i * 7 + s * 3) % 5) - 2) * 0.22;
        x = Math.cos(a) * rx * (0.25 + s * 0.24);
        y = Math.sin(a) * ry * (0.25 + s * 0.24);
        c.lineTo(x, y);
      }
    }
    c.stroke();
  }
  c.restore();
  c.globalCompositeOperation = prev;
}

const PAINTERS: Record<BodyPlan, (k: Ctx2) => void> = {
  lava: (k) => paintLava(k.c, k.L, k.p, k.fine),
  croc: (k) => paintCroc(k.c, k.L, k.p, k, k.fine),
  hippo: (k) => paintHippo(k.c, k.L, k.p, k, k.fine),
  snake: (k) => paintSnake(k.c, k.L, k.p, k, k.fine),
  beaver: (k) => paintBeaver(k.c, k.L, k.p, k, k.fine),
  theropod,
  camel,
  scorpion,
  cat,
  goat,
  canine,
  yeti,
  sauropod,
  ceratopsian,
  stegosaur,
  ankylosaur,
  hadrosaur,
  pachy,
  pterosaur,
  mosasaur,
  plesiosaur,
};

/** Eye colours: amber and gold for the hunters, ice for the cold ones, deep brown for the plant-eaters. */
const IRIS: Partial<Record<SpeciesId, string>> = {
  trex: "#d68a26",
  raptor: "#e6c13a",
  spino: "#c9a042",
  allo: "#d27a2a",
  carno: "#c8452c",
  dilo: "#e0b030",
  compy: "#d8b040",
  snowRex: "#8fd0f0",
  rimeclaw: "#a3dcf5",
  mosa: "#c9b04a",
  plio: "#c9a04a",
  ptera: "#d0902a",
  dimorpho: "#e0a12a",
  wolf: "#e0a830",
  mountainLion: "#c9a03a",
};
const SICKLE = new Set<SpeciesId>(["raptor", "rimeclaw"]);

/** The animals not drawn with a scaly hide or a winter coat over it here (their own painters do their surface). */
const OWN_SURFACE = new Set<BodyPlan>(["cat", "canine", "yeti", "lava", "croc", "hippo", "snake", "beaver"]);

const frame: DinoFrame = { ok: false, saddleX: 0, saddleY: 0, sx: 1, rx: 0, ry: 0, headX: 0, headY: 0, pitch: 0 };

/**
 * Draw a dinosaur with its feet at (0,0) of the current transform.
 * `L` = body length in px, `dir` = facing. Returns where its back + head ended up (the same object every call:
 * read it straight away, don't keep it).
 */
export function drawDino(c: CanvasRenderingContext2D, def: SpeciesDef, L: number, dir: 1 | -1, p: DinoPose): DinoFrame {
  const shaded = Q.shading && L * viewDensity > 26;
  const k: Ctx2 = {
    c,
    L,
    def,
    p,
    body: def.look.body,
    dark: shade(def.look.body, -0.22),
    belly: def.look.belly,
    accent: def.look.accent,
    lw: Q.shading ? Math.max(0.7, L * 0.009) : Math.max(0.8, L * 0.012),
    shaded,
    fine: true,
    top: def.plan === "sauropod" ? 0.95 : def.plan === "pterosaur" ? 0.5 : 0.72,
    skin: skinOf(def),
    density: viewDensity,
    detail: Q.dinoDetail,
    seed: p.seed ?? 0,
    scars: p.scars ?? 0,
    wound: p.wound ?? 0,
    wet: p.wet ?? 0,
    dust: p.dust ?? 0,
    snowy: p.snowy ?? 0,
    baby: p.baby,
    heavy: def.size >= 100,
    sickle: SICKLE.has(def.id),
    iris: IRIS[def.id] ?? (def.diet === "herbivore" ? "#5a3a22" : "#c99a3a"),
    tor: null,
    head: null,
  };
  k.fine = k.lw * viewDensity >= 0.5;
  const face = p.face ?? 1;
  const sx = dir * face;
  const lunge = p.lunge ?? 0;
  c.save();
  c.scale(sx, 1);
  if (lunge) c.translate(lunge, 0);
  let tipped = false;
  if (p.flip > 0) {
    // cartoon knock-over: tip onto its side around the belly
    c.translate(0, -L * 0.12);
    c.rotate(-p.flip * 1.4);
    c.translate(0, L * 0.12 * (1 - p.flip * 0.6));
    tipped = p.flip > 0.05;
  }
  if (p.dangle) {
    c.rotate(Math.sin(p.t * 5) * 0.12);
    tipped = true;
  }
  // mid-turn the body swings toward the viewer: it reads a touch deeper as it narrows, so it keeps its bulk
  const breathe = (1 + Math.sin(p.t * (p.breathRate ?? 2.4)) * (p.breathAmp ?? 0.012)) * (1 + (1 - face) * 0.2);
  c.scale(1, breathe);
  PAINTERS[def.plan](k);
  if (!OWN_SURFACE.has(def.plan)) winterCoat(k);
  if (!OWN_SURFACE.has(def.plan)) emberCrust(k);
  c.restore();
  // where the saddle (and the head) ended up, in the caller's space
  const t = k.tor;
  frame.ok = !!t && !tipped;
  frame.sx = sx;
  frame.pitch = p.pitch ?? 0;
  if (t) {
    // the top of the torso ellipse (a little forward of the middle: over the shoulders on the long-necked giants)
    const phi = -Math.PI / 2 + (def.plan === "sauropod" ? 0.22 : 0.05);
    const ox = t.rx * Math.cos(phi) * Math.cos(t.tilt) - t.ry * Math.sin(phi) * Math.sin(t.tilt);
    const oy = t.rx * Math.cos(phi) * Math.sin(t.tilt) + t.ry * Math.sin(phi) * Math.cos(t.tilt);
    frame.saddleX = (t.cx + ox + lunge) * sx;
    frame.saddleY = (t.cy + oy) * breathe;
    frame.rx = t.rx;
    frame.ry = t.ry;
  } else {
    frame.saddleX = 0;
    frame.saddleY = -L * 0.42;
    frame.rx = L * 0.25;
    frame.ry = L * 0.13;
  }
  const hd = k.head;
  frame.headX = hd ? (hd.x + lunge) * sx : sx * L * 0.4;
  frame.headY = hd ? hd.y * breathe : -L * 0.4;
  return frame;
}
