/* ------------------------------------------------------------------ */
/*  Dinosaur hide: scales, scutes, armour and skin material, mapped    */
/*  onto the real body parts each painter draws (drawDino.ts).          */
/*                                                                      */
/*  The torso is treated as a cylinder seen from the side: scale rows   */
/*  are spaced evenly round its girth, so they crowd together (and get  */
/*  thin) toward the back line and the belly, and shrink toward the     */
/*  chest and hips where the body turns away. That is what makes them   */
/*  wrap the form instead of sitting on it like a sticker. Tails and    */
/*  necks get rings across their own axis; limbs get bands across the   */
/*  bone. Scale size is set in world units per species and body zone,   */
/*  never smaller than a few device pixels: zoomed out you get fewer,   */
/*  crisper scales, never a smear.                                      */
/*                                                                      */
/*  Every scale of one kind goes in ONE path (one stroke / fill), so a  */
/*  hide costs a handful of draw calls, not hundreds.                   */
/* ------------------------------------------------------------------ */
import type { BodyPlan, SpeciesDef, SpeciesId } from "../sim/types";

export type SkinKind =
  /** big predators: medium pebbly scales, a keeled row down the back, old scars */
  | "rugged"
  /** quick hunters: small tight scales, smooth sheen, flex creases */
  | "sleek"
  /** the long-necked giants: broad pebble scales, mottling, heavy folds, a pale belly */
  | "pebble"
  /** horned + plated herbivores: thick shield scales over the back and shoulders */
  | "plated"
  /** ankylosaurs: bony osteoderm bosses in rows, studs between */
  | "armor"
  /** duck-bills + dome-heads: soft pebbled hide with folds */
  | "duck"
  /** pterosaurs: fine leathery skin */
  | "leather"
  /** sea reptiles: tiny smooth diamond scales, wet gloss, strong countershading */
  | "marine";

export interface SkinSpec {
  kind: SkinKind;
  /** flank scale size, as a fraction of body length */
  scale: number;
  /** a row of raised scutes along the spine: 0 none · 1 keeled scales · 2 bony bosses */
  dorsal: 0 | 1 | 2;
  /** 0 matte … 1 glossy (scale highlights) */
  gloss: number;
  /** skin folds at the shoulder, hip and throat */
  folds: number;
  /** how strongly the colour breaks up into soft patches */
  mottle: number;
}

const PLAN_SKIN: Partial<Record<BodyPlan, SkinSpec>> = {
  theropod: { kind: "rugged", scale: 0.036, dorsal: 1, gloss: 0.35, folds: 0.45, mottle: 0.5 },
  sauropod: { kind: "pebble", scale: 0.05, dorsal: 0, gloss: 0.14, folds: 0.95, mottle: 0.85 },
  ceratopsian: { kind: "plated", scale: 0.05, dorsal: 2, gloss: 0.22, folds: 0.6, mottle: 0.5 },
  stegosaur: { kind: "plated", scale: 0.045, dorsal: 1, gloss: 0.2, folds: 0.55, mottle: 0.55 },
  ankylosaur: { kind: "armor", scale: 0.072, dorsal: 2, gloss: 0.16, folds: 0.25, mottle: 0.4 },
  hadrosaur: { kind: "duck", scale: 0.034, dorsal: 1, gloss: 0.28, folds: 0.65, mottle: 0.5 },
  pachy: { kind: "duck", scale: 0.032, dorsal: 1, gloss: 0.3, folds: 0.5, mottle: 0.45 },
  pterosaur: { kind: "leather", scale: 0.022, dorsal: 0, gloss: 0.2, folds: 0.3, mottle: 0.3 },
  mosasaur: { kind: "marine", scale: 0.022, dorsal: 0, gloss: 0.9, folds: 0.15, mottle: 0.3 },
  plesiosaur: { kind: "marine", scale: 0.024, dorsal: 0, gloss: 0.85, folds: 0.2, mottle: 0.35 },
};

/** Species that don't follow their body plan's skin. */
const SPECIES_SKIN: Partial<Record<SpeciesId, Partial<SkinSpec>>> = {
  raptor: { kind: "sleek", scale: 0.027, dorsal: 0, gloss: 0.5, folds: 0.55, mottle: 0.35 },
  compy: { kind: "sleek", scale: 0.03, dorsal: 0, gloss: 0.5, folds: 0.4, mottle: 0.3 },
  dilo: { kind: "sleek", scale: 0.03, dorsal: 0, gloss: 0.45, folds: 0.5, mottle: 0.4 },
  rimeclaw: { kind: "sleek", scale: 0.027, dorsal: 0, gloss: 0.4, folds: 0.5, mottle: 0.3 },
  trex: { scale: 0.04, dorsal: 1, mottle: 0.6 },
  snowRex: { scale: 0.04, gloss: 0.18 },
  // Carnotaurus: rows of bony studs down its flanks
  carno: { dorsal: 2, scale: 0.038 },
  // Spinosaurus: a river hunter, always a little wet
  spino: { gloss: 0.55, scale: 0.034 },
  frosthorn: { gloss: 0.12 },
  glacierback: { gloss: 0.4 },
  iguano: { kind: "duck", dorsal: 1, folds: 0.6 },
};

const skinCache = new Map<string, SkinSpec | null>();

/** This species' hide, or null for animals that aren't scaly (fur, chitin, molten rock). */
export function skinOf(def: SpeciesDef): SkinSpec | null {
  const hit = skinCache.get(def.id);
  if (hit !== undefined) return hit;
  const base = PLAN_SKIN[def.plan];
  const out = base ? { ...base, ...SPECIES_SKIN[def.id] } : null;
  skinCache.set(def.id, out);
  return out;
}

/** What a hide painter needs to know about the animal + the frame (drawDino's Ctx2 carries all of it). */
export interface HideCtx {
  c: CanvasRenderingContext2D;
  L: number;
  body: string;
  belly: string;
  accent: string;
  skin: SkinSpec | null;
  /** device pixels per world pixel */
  density: number;
  /** quality: 0 none · 1 torso only · 2 everything */
  detail: number;
  shaded: boolean;
  fine: boolean;
  /** stable per-animal number: where its blotches + scars fall */
  seed: number;
  /** 0..3 old healed scars */
  scars: number;
  /** 0..1 fresh wounds (low health) */
  wound: number;
  /** 0..1 wet sheen (rain, a swim, a river hunter) */
  wet: number;
  /** 0..1 desert dust on the lower body */
  dust: number;
  /** 0..1 snow settled on the back */
  snowy: number;
  /** 0..1 hatchling */
  baby: number;
}

/* ----------------------------- colour helpers ----------------------------- */

const rgbCache = new Map<string, [number, number, number]>();
function rgbOf(col: string): [number, number, number] {
  const hit = rgbCache.get(col);
  if (hit) return hit;
  let out: [number, number, number] = [128, 128, 128];
  if (col.charCodeAt(0) === 35) {
    const n = parseInt(col.slice(1), 16);
    out = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  } else {
    const m = col.match(/[\d.]+/g);
    if (m && m.length >= 3) out = [+m[0], +m[1], +m[2]];
  }
  if (rgbCache.size > 2000) rgbCache.clear();
  rgbCache.set(col, out);
  return out;
}

const mixCache = new Map<string, string>();
/** `col` lightened (+) or darkened (-), at an alpha: cached, since the same few tones repeat every frame. */
function toneA(col: string, amt: number, a: number) {
  const key = col + "|" + amt + "|" + a;
  const hit = mixCache.get(key);
  if (hit) return hit;
  const [r, g, b] = rgbOf(col);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  const out = `rgba(${f(r)},${f(g)},${f(b)},${a.toFixed(3)})`;
  if (mixCache.size > 4000) mixCache.clear();
  mixCache.set(key, out);
  return out;
}

/** A cheap stable hash → 0..1 (no rng: the look must never touch the sim's dice). */
function hash(a: number, b: number, c: number) {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** World-space scale size, never under ~4 device px (so zoomed out the hide coarsens instead of smearing). */
function scaleSize(h: HideCtx, frac: number) {
  const s = h.L * frac * (1 - h.baby * 0.25);
  const min = 4 / Math.max(0.05, h.density);
  return Math.max(s, min);
}

/* --------------------------------- torso --------------------------------- */

const sheenCache = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasGradient>>();

/** Light rolling over the back, a core shadow under the flank, a little bounce light on the belly. */
function formSheen(h: HideCtx, ry: number, gloss: number) {
  let m = sheenCache.get(h.c);
  if (!m) {
    m = new Map();
    sheenCache.set(h.c, m);
  }
  const rq = Math.max(2, Math.round(ry / 2) * 2);
  const gq = Math.round(gloss * 4);
  const key = rq + "|" + gq;
  let g = m.get(key);
  if (!g) {
    if (m.size > 300) m.clear();
    g = h.c.createLinearGradient(0, -rq, 0, rq);
    g.addColorStop(0, `rgba(255,252,240,${(0.2 + gq * 0.035).toFixed(3)})`);
    g.addColorStop(0.18, `rgba(255,252,240,${(0.07 + gq * 0.012).toFixed(3)})`);
    g.addColorStop(0.45, "rgba(0,0,0,0)");
    g.addColorStop(0.78, "rgba(12,8,18,0.2)");
    g.addColorStop(0.92, "rgba(12,8,18,0.12)");
    g.addColorStop(1, "rgba(255,240,210,0.08)");
    m.set(key, g);
  }
  return g;
}

/**
 * The hide over the torso ellipse (centre, radii, tilt in the painter's local space). Call it right after the
 * body + belly are filled and before the near legs: the legs then overlap the scales, as they should.
 */
export function hideTorso(h: HideCtx, cx: number, cy: number, rx: number, ry: number, tilt: number, live = false) {
  const sk = h.skin;
  if (!sk || h.detail < 1 || !h.fine) return;
  if (h.L * h.density < 30) return;
  const c = h.c;
  // the hide is painted once into a small picture for this animal at this size + zoom step, then stamped onto
  // the torso every frame (turned with its lean): hundreds of scale curves cost one image draw
  const art = live ? null : hideArt(h, rx, ry);
  c.save();
  c.translate(cx, cy);
  c.rotate(tilt);
  if (art) {
    c.drawImage(art, -rx - PAD, -ry - PAD, (rx + PAD) * 2, (ry + PAD) * 2);
    c.restore();
    return;
  }
  c.beginPath();
  c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  c.clip();
  paintTorso(h, rx, ry);
  c.restore();
}

/** Picture margin round the torso (world px). */
const PAD = 1.5;
/** Hide pictures by animal + size + zoom step + weather on its back (least recently used dropped first). */
const artCache = new Map<string, HTMLCanvasElement | OffscreenCanvas>();
const ART_MAX = 360;
/** New pictures painted this frame: a zoom change spreads the repaint over a few frames (live drawing meanwhile). */
let bakedThisFrame = 0;
const BAKE_PER_FRAME = 10;
/** The world renderer calls this at the start of every frame. */
export function hideFrame() {
  bakedThisFrame = 0;
}

function hideArt(h: HideCtx, rx: number, ry: number) {
  // (pictures are painted at a zoom step of ~19%: close enough to stay crisp, few enough to reuse)
  const dq = Math.pow(2, Math.round(Math.log2(Math.max(0.05, h.density)) * 4) / 4);
  const rq = (v: number) => Math.round(v * 2) / 2;
  const key = `${h.seed}|${h.body}|${h.belly}|${h.accent}|${rq(rx)}|${rq(ry)}|${dq}|${h.scars}|${Math.round(h.wound * 4)}|${Math.round(h.wet * 4)}|${Math.round(h.dust * 2)}|${Math.round(h.snowy * 4)}|${Math.round(h.baby * 4)}|${h.shaded ? 1 : 0}|${h.detail}|${h.skin!.kind}`;
  const hit = artCache.get(key);
  if (hit) {
    artCache.delete(key);
    artCache.set(key, hit);
    return hit;
  }
  if (bakedThisFrame >= BAKE_PER_FRAME || typeof document === "undefined") return null;
  bakedThisFrame++;
  const W = Math.max(2, Math.ceil((rx + PAD) * 2 * dq));
  const H = Math.max(2, Math.ceil((ry + PAD) * 2 * dq));
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const g = cv.getContext("2d");
  if (!g) return null;
  g.scale(W / ((rx + PAD) * 2), H / ((ry + PAD) * 2));
  g.translate(rx + PAD, ry + PAD);
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  g.clip();
  paintTorso({ ...h, c: g, density: dq }, rx, ry);
  artCache.set(key, cv);
  if (artCache.size > ART_MAX) artCache.delete(artCache.keys().next().value!);
  return cv;
}

/** Everything on the torso, in its own space (centre at 0,0, unrotated, already clipped to the ellipse). */
function paintTorso(h: HideCtx, rx: number, ry: number) {
  const sk = h.skin!;
  const px = h.L * h.density;
  const c = h.c;

  // 1. material breakup: big soft blotches (darker + lighter), placed by the animal's own seed
  if (h.shaded && sk.mottle > 0) {
    c.fillStyle = toneA(h.body, -0.3, 0.13 * sk.mottle);
    c.beginPath();
    for (let i = 0; i < 5; i++) {
      const u = hash(h.seed, i, 1) * 1.8 - 0.9;
      const v = hash(h.seed, i, 2) * 1.2 - 0.85;
      const r = ry * (0.25 + hash(h.seed, i, 3) * 0.35);
      c.moveTo(u * rx + r * 1.4, v * ry);
      c.ellipse(u * rx, v * ry, r * 1.4, r, hash(h.seed, i, 4) - 0.5, 0, Math.PI * 2);
    }
    c.fill();
    c.fillStyle = toneA(h.body, 0.25, 0.1 * sk.mottle);
    c.beginPath();
    for (let i = 0; i < 3; i++) {
      const u = hash(h.seed, i, 5) * 1.6 - 0.8;
      const v = hash(h.seed, i, 6) * 0.8 - 0.3;
      const r = ry * (0.18 + hash(h.seed, i, 7) * 0.25);
      c.moveTo(u * rx + r * 1.6, v * ry);
      c.ellipse(u * rx, v * ry, r * 1.6, r, 0, 0, Math.PI * 2);
    }
    c.fill();
  }

  // 2. the form: light over the top, the core shadow, bounce light under the belly
  if (h.shaded) {
    c.fillStyle = formSheen(h, ry, sk.gloss);
    c.fillRect(-rx, -ry, rx * 2, ry * 2);
  }

  // 3. scales, row by row round the body's girth
  // (never more than ~170 scales on one body: past that the eye reads texture, and every curve costs)
  const s = Math.max(scaleSize(h, sk.scale), Math.sqrt((rx * 2 * Math.PI * ry) / 0.85 / 170));
  if (s < ry * 0.9) {
    const cols = Math.max(4, Math.min(26, Math.round((rx * 2) / s)));
    const rows = Math.max(3, Math.min(14, Math.round((Math.PI * ry) / (s * 0.85))));
    const dθ = Math.PI / rows;
    const lw = Math.max(0.7 / h.density, s * 0.085);
    const shadow = new Path2D();
    const light = new Path2D();
    const scutes = new Path2D();
    const belly = new Path2D();
    const bellyTop = sk.kind === "marine" ? 0.25 : 0.42;
    for (let j = 0; j < rows; j++) {
      const θ = -Math.PI / 2 + (j + 0.5) * dθ;
      const v = Math.sin(θ);
      const cv = Math.cos(θ);
      if (v > bellyTop) {
        // the belly: broad transverse scutes running round the underside (a line per row, following the curve)
        if (j % 2 === 0 || sk.kind === "pebble") continue;
        for (let i = 0; i <= 16; i++) {
          const u = -0.92 + (i / 16) * 1.84;
          const y = v * ry * Math.sqrt(1 - u * u);
          if (i === 0) belly.moveTo(u * rx, y);
          else belly.lineTo(u * rx, y);
        }
        continue;
      }
      const dorsal = θ < -1.08 && sk.dorsal > 0;
      for (let i = 0; i < cols; i++) {
        const u = -1 + ((i + 0.5 + (j % 2) * 0.5) / cols) * 2;
        if (u <= -0.985 || u >= 0.985) continue;
        const hu = Math.sqrt(1 - u * u);
        const jit = 0.82 + hash(h.seed + j, i, 9) * 0.36;
        const x = u * rx + (hash(i, j, h.seed) - 0.5) * s * 0.22;
        const y = v * ry * hu;
        const sw = ((rx * 2) / cols) * (0.5 + 0.5 * hu) * jit;
        const sh = ry * hu * cv * dθ * jit;
        if (sh * h.density < 1.1) continue;
        if (dorsal) {
          // raised scutes / bony bosses along the spine: a lit cap with a shaded underside
          const big = sk.dorsal === 2 ? 0.55 : 0.4;
          scutes.moveTo(x + sw * big, y);
          scutes.ellipse(x, y, sw * big, sh * 0.62, 0, 0, Math.PI * 2);
          shadow.moveTo(x - sw * big, y + sh * 0.1);
          shadow.quadraticCurveTo(x, y + sh * 0.85, x + sw * big, y + sh * 0.1);
          continue;
        }
        // an overlapping scale: its shaded lower rim, and a glint on the top edge (lit side only)
        shadow.moveTo(x - sw * 0.5, y - sh * 0.08);
        shadow.quadraticCurveTo(x, y + sh * 0.62, x + sw * 0.5, y - sh * 0.08);
        if (v < 0.2 && px > 70) {
          light.moveTo(x - sw * 0.3, y - sh * 0.3);
          light.quadraticCurveTo(x, y - sh * 0.56, x + sw * 0.3, y - sh * 0.3);
        }
        // ankylosaur armour: a stud between the bosses
        if (sk.kind === "armor" && (i + j) % 3 === 0) {
          scutes.moveTo(x + sw * 0.22, y);
          scutes.arc(x, y, sw * 0.22, 0, Math.PI * 2);
        }
      }
    }
    if (sk.dorsal > 0 || sk.kind === "armor") {
      c.fillStyle = toneA(h.body, sk.kind === "armor" ? 0.16 : 0.1, 0.85);
      c.fill(scutes);
    }
    c.lineCap = "round";
    c.strokeStyle = toneA(h.body, -0.45, sk.kind === "marine" ? 0.28 : 0.46);
    c.lineWidth = lw;
    c.stroke(shadow);
    if (h.shaded) {
      c.strokeStyle = `rgba(255,250,232,${(0.1 + sk.gloss * 0.26 + h.wet * 0.2).toFixed(3)})`;
      c.lineWidth = lw * 0.9;
      c.stroke(light);
    }
    c.strokeStyle = toneA(h.belly, -0.32, 0.5);
    c.lineWidth = lw * 1.1;
    c.stroke(belly);
  }

  // 4. folds where the skin bunches: in front of the hip and behind the shoulder
  if (sk.folds > 0 && px > 60) {
    c.strokeStyle = toneA(h.body, -0.5, 0.3 * sk.folds);
    c.lineWidth = Math.max(0.8 / h.density, h.L * 0.006);
    c.beginPath();
    for (const [u0, bend] of [[0.7, 1], [-0.66, -1]] as const) {
      for (let f = 0; f < 3; f++) {
        const u = u0 + f * 0.06 * bend;
        const x = u * rx;
        c.moveTo(x, -ry * 0.15);
        c.quadraticCurveTo(x + bend * rx * 0.06, ry * 0.35, x - bend * rx * 0.02, ry * 0.78);
      }
    }
    c.stroke();
  }

  // 5. old scars: pale raised lines with a dark seam beside them
  if (h.scars > 0 && px > 50) {
    const lw = Math.max(0.9 / h.density, h.L * 0.008);
    const pale = new Path2D();
    const seam = new Path2D();
    for (let i = 0; i < h.scars; i++) {
      const u = hash(h.seed, i, 11) * 1.1 - 0.6;
      const v = hash(h.seed, i, 12) * 0.7 - 0.55;
      const a = hash(h.seed, i, 13) * 0.9 - 0.45 + 0.9;
      const len = rx * (0.22 + hash(h.seed, i, 14) * 0.2);
      const x = u * rx;
      const y = v * ry;
      for (let k = 0; k < 2; k++) {
        const ox = k * Math.cos(a + Math.PI / 2) * lw * 2.4;
        const oy = k * Math.sin(a + Math.PI / 2) * lw * 2.4;
        pale.moveTo(x - Math.cos(a) * len * 0.5 + ox, y - Math.sin(a) * len * 0.5 + oy);
        pale.lineTo(x + Math.cos(a) * len * 0.5 + ox, y + Math.sin(a) * len * 0.5 + oy);
      }
      seam.moveTo(x - Math.cos(a) * len * 0.45 + lw, y - Math.sin(a) * len * 0.45 + lw);
      seam.lineTo(x + Math.cos(a) * len * 0.45 + lw, y + Math.sin(a) * len * 0.45 + lw);
    }
    c.lineCap = "round";
    c.strokeStyle = toneA(h.body, 0.38, 0.6);
    c.lineWidth = lw;
    c.stroke(pale);
    c.strokeStyle = toneA(h.body, -0.55, 0.4);
    c.lineWidth = lw * 0.6;
    c.stroke(seam);
  }

  // 6. fresh wounds (badly hurt): dark red gashes
  if (h.wound > 0.05) {
    c.strokeStyle = `rgba(110,18,14,${(0.25 + h.wound * 0.45).toFixed(3)})`;
    c.lineWidth = Math.max(1 / h.density, h.L * 0.01);
    c.lineCap = "round";
    c.beginPath();
    const n = h.wound > 0.6 ? 3 : h.wound > 0.3 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const x = (hash(h.seed, i, 21) * 1.2 - 0.6) * rx;
      const y = (hash(h.seed, i, 22) * 0.6 - 0.4) * ry;
      c.moveTo(x, y);
      c.lineTo(x + rx * 0.16, y + ry * 0.22);
      c.moveTo(x + rx * 0.05, y - ry * 0.04);
      c.lineTo(x + rx * 0.2, y + ry * 0.14);
    }
    c.stroke();
  }

  // 7. the weather + ground on the hide: a wet sheen, desert dust, snow on the back
  if (h.wet > 0.05) {
    c.fillStyle = `rgba(8,14,24,${(0.12 * h.wet).toFixed(3)})`;
    c.fillRect(-rx, -ry, rx * 2, ry * 2);
    c.strokeStyle = `rgba(235,248,255,${(0.32 * h.wet).toFixed(3)})`;
    c.lineWidth = Math.max(1 / h.density, ry * 0.08);
    c.beginPath();
    c.ellipse(0, ry * 0.05, rx * 0.82, ry * 0.78, 0, Math.PI * 1.18, Math.PI * 1.7);
    c.stroke();
  }
  if (h.dust > 0.05) {
    c.fillStyle = `rgba(206,178,128,${(0.24 * h.dust).toFixed(3)})`;
    c.fillRect(-rx, ry * 0.15, rx * 2, ry);
    c.fillStyle = `rgba(206,178,128,${(0.12 * h.dust).toFixed(3)})`;
    c.fillRect(-rx, -ry, rx * 2, ry * 1.2);
  }
  if (h.snowy > 0.05) {
    c.fillStyle = `rgba(250,252,255,${(0.85 * h.snowy).toFixed(3)})`;
    c.beginPath();
    for (let i = 0; i < 5; i++) {
      const u = -0.7 + i * 0.35 + (hash(h.seed, i, 31) - 0.5) * 0.15;
      const hu = Math.sqrt(1 - u * u);
      const x = u * rx;
      const y = -ry * hu;
      c.moveTo(x + rx * 0.16, y + ry * 0.05);
      c.ellipse(x, y + ry * 0.05, rx * 0.16, ry * 0.12, 0, 0, Math.PI * 2);
    }
    c.fill();
  }
}

/* ------------------------------ tails + necks ------------------------------ */

export interface TubePt {
  x: number;
  y: number;
  /** half thickness here */
  r: number;
}

/** Sample a tapering tube along a quadratic centreline (base → tip). */
export function tubePts(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, r0: number, r1: number, n: number, out: TubePt[] = []): TubePt[] {
  out.length = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = (1 - t) * (1 - t);
    const b = 2 * (1 - t) * t;
    const d = t * t;
    out.push({ x: a * x0 + b * cx + d * x1, y: a * y0 + b * cy + d * y1, r: r0 + (r1 - r0) * Math.pow(t, 0.85) });
  }
  return out;
}

/**
 * Scale rings across a tail or neck (they wrap its girth, bulging toward the tip like overlapping scales), a row
 * of keeled scutes or spikes along its top, and (necks) throat folds underneath. `pts` run base → tip.
 */
export function hideTube(h: HideCtx, pts: TubePt[], part: "tail" | "neck") {
  const sk = h.skin;
  if (!sk || h.detail < 2 || !h.fine || pts.length < 3) return;
  if (h.L * h.density < 125) return;
  const c = h.c;
  const s = scaleSize(h, sk.scale * (part === "tail" ? 0.95 : 0.8));
  const rings = new Path2D();
  const scutes = new Path2D();
  const throat = new Path2D();
  // walk the centreline in steps of about one scale
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const seg = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    if (seg < 1e-3) continue;
    const tx = (p1.x - p0.x) / seg;
    const ty = (p1.y - p0.y) / seg;
    // the normal that points up (toward the back line)
    let nx = -ty;
    let ny = tx;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    let d = carry;
    while (d < seg) {
      const f = d / seg;
      const x = p0.x + (p1.x - p0.x) * f;
      const y = p0.y + (p1.y - p0.y) * f;
      const r = p0.r + (p1.r - p0.r) * f;
      const step = Math.max(s * 0.9, r * 0.55);
      if (r * h.density > 1.6) {
        const rr = r * 0.86;
        rings.moveTo(x + nx * rr, y + ny * rr);
        rings.quadraticCurveTo(x + tx * r * 0.45, y + ty * r * 0.45, x - nx * rr, y - ny * rr);
        if (sk.dorsal > 0 || sk.kind === "armor" || sk.kind === "plated") {
          // keeled scutes (or bony spikes on armour) standing up from the top line
          const tall = sk.kind === "armor" ? 0.7 : sk.dorsal === 2 ? 0.45 : 0.3;
          scutes.moveTo(x + nx * r * 0.92 - tx * r * 0.3, y + ny * r * 0.92 - ty * r * 0.3);
          scutes.lineTo(x + nx * r * (1 + tall) + tx * r * 0.05, y + ny * r * (1 + tall) + ty * r * 0.05);
          scutes.lineTo(x + nx * r * 0.92 + tx * r * 0.3, y + ny * r * 0.92 + ty * r * 0.3);
          scutes.closePath();
        }
        if (part === "neck" && sk.folds > 0.3) {
          throat.moveTo(x - nx * r * 0.55 - tx * r * 0.25, y - ny * r * 0.55 - ty * r * 0.25);
          throat.quadraticCurveTo(x - nx * r * 0.85, y - ny * r * 0.85, x - nx * r * 0.55 + tx * r * 0.25, y - ny * r * 0.55 + ty * r * 0.25);
        }
      }
      d += step;
    }
    carry = d - seg;
  }
  c.lineCap = "round";
  c.strokeStyle = toneA(h.body, -0.45, 0.42);
  c.lineWidth = Math.max(0.7 / h.density, s * 0.08);
  c.stroke(rings);
  if (sk.dorsal > 0 || sk.kind === "armor" || sk.kind === "plated") {
    c.fillStyle = toneA(h.body, sk.kind === "armor" ? 0.3 : -0.12, 0.95);
    c.fill(scutes);
  }
  if (part === "neck" && sk.folds > 0.3) {
    c.strokeStyle = toneA(h.belly, -0.4, 0.45);
    c.stroke(throat);
  }
}

/* ---------------------------------- limbs ---------------------------------- */

/** Scale bands across a limb segment (perpendicular to the bone), for the near legs of a close-up animal. */
export function hideLimb(h: HideCtx, x0: number, y0: number, x1: number, y1: number, w: number) {
  const sk = h.skin;
  if (!sk || h.detail < 2 || w * h.density < 8 || h.L * h.density < 130) return;
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 1e-3) return;
  const s = Math.max(scaleSize(h, sk.scale * 0.8), w * 0.42);
  const n = Math.min(6, Math.floor(len / s));
  if (n < 2) return;
  const tx = (x1 - x0) / len;
  const ty = (y1 - y0) / len;
  const nx = -ty;
  const ny = tx;
  const c = h.c;
  c.beginPath();
  for (let i = 1; i < n; i++) {
    const x = x0 + tx * len * (i / n);
    const y = y0 + ty * len * (i / n);
    c.moveTo(x + nx * w * 0.38, y + ny * w * 0.38);
    c.quadraticCurveTo(x + tx * w * 0.22, y + ty * w * 0.22, x - nx * w * 0.38, y - ny * w * 0.38);
  }
  c.strokeStyle = toneA(h.body, -0.42, 0.36);
  c.lineWidth = Math.max(0.7 / h.density, w * 0.07);
  c.stroke();
}
