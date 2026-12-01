/* ------------------------------------------------------------------ */
/*  Everything that isn't a dinosaur: plants, cave people, food,       */
/*  eggs, props, huts, campfires, the stockpile and the volcano.       */
/*  All drawn with their base at (0,0) of the current transform.       */
/* ------------------------------------------------------------------ */
import { sp } from "../data/species";
import { FEMALE_NAMES, SHELTER_STAGES } from "../data/facts";
import type { Stock } from "../sim/camp";
import { PLANT_H } from "../sim/plants";
import type { Egg, FarmCrop, Human, Item, Plant, Prop, Shelter } from "../sim/types";
import { shade } from "./drawDino";
import { Q } from "./quality";
import { grain as materialGrain } from "./litSprites";
import type { SeasonId } from "../sim/seasons";
import { seasonalLeaves } from "./seasonStyle";
import { BERRIES, berryCropVariant } from "../data/berries";

let plantSeason: SeasonId = "spring";
export function setPlantSeason(season: SeasonId) { plantSeason = season; }

const OUT = "rgba(35,28,22,0.5)";
/** People get the storybook look: a dark ink outline round limbs, head + clothes. */
const INK = "rgba(43,28,18,0.85)";

function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

const blendCache = new Map<string, string>();
/** Mix two #rrggbb colours (t = how much of b), as #rrggbb again so it can be shaded further. */
function blendHex(a: string, b: string, t: number) {
  if (a.charCodeAt(0) !== 35 || a.length !== 7) return a;
  const key = a + b + t;
  let out = blendCache.get(key);
  if (out) return out;
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  out = "#" + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
  if (blendCache.size > 2000) blendCache.clear();
  blendCache.set(key, out);
  return out;
}
/** A person's own colours, pulled toward the cave-people artwork: warm peachy skin, a golden leopard hide. */
const artSkin = (c: string) => blendHex(c, "#f6b078", 0.52);
const artFur = (c: string) => blendHex(c, "#eda02c", 0.5);
/** …and rich brown hair that stands out against the skin (fair hair goes chestnut rather than sandy) */
const artHair = (c: string) => blendHex(c, "#55311a", 0.42);
const ROPE = "#d3ae74";
const ROPE_DARK = "#7d5b31";

/** Steps in a precomputed colour ramp (finer than the eye can tell on a plant). */
const RAMP_STEPS = 32;
const ramps = new Map<string, string[]>();
/** mix(a, b, t) from a table: plants ask for their colours every frame, so no strings are built per draw. */
function ramp(a: string, b: string, t: number) {
  const key = a + b;
  let r = ramps.get(key);
  if (!r) {
    r = Array.from({ length: RAMP_STEPS + 1 }, (_, i) => mix(a, b, i / RAMP_STEPS));
    ramps.set(key, r);
  }
  return r[Math.round(Math.max(0, Math.min(1, t)) * RAMP_STEPS)];
}

const LEAF = ["#3f7a34", "#4b8a3a", "#5a9a42", "#356b2e"];
const LEAF_LIGHT = ["#5a9a4a", "#68aa52", "#78ba5a", "#4c8a42"];
/** the shaded underside of a canopy, and the sunlit tips */
const LEAF_DARK = ["#2a5628", "#31652c", "#3b7231", "#234a22"];
const LEAF_HI = ["#86c868", "#96d672", "#a8e07c", "#74b65e"];

/* ------------------------------- plants ------------------------------- */

/**
 * The zoomed-out plant: one blob or cone at (x, y), no transform. Stumps still
 * go through drawPlant. Many hundreds of these are drawn when the whole map is in view.
 */
export function drawPlantLod(c: CanvasRenderingContext2D, p: Plant, x: number, y: number) {
  const H = PLANT_H[p.kind] * (0.35 + p.size * 0.65);
  c.fillStyle = ramp(seasonalLeaves(p.kind, p.variant, plantSeason)?.[1] ?? LEAF[p.variant % 4], "#2f2a27", p.burnt);
  c.beginPath();
  if (p.kind === "conifer") {
    c.moveTo(x - H * 0.25, y - H * 0.15);
    c.lineTo(x, y - H);
    c.lineTo(x + H * 0.25, y - H * 0.15);
  } else c.arc(x, y - H * 0.6, H * 0.3 * (0.65 + 0.35 * p.food), 0, Math.PI * 2);
  c.fill();
  if (p.kind === "bush" && p.food > .5 && p.burnt < .3) {
    c.fillStyle = BERRIES[p.variant % 4].color;
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(x + (i - 1) * H * .14, y - H * .6 - (i % 2) * H * .12, Math.max(.8, H * .07), 0, Math.PI * 2); c.fill(); }
  }
}

/* A plant is many strokes and fills; a forest is hundreds of plants. So each look a plant can have
   (kind, colours, size, how full, how burnt) is painted once into a texture atlas and stamped from then on:
   one image draw per plant, swaying as a whole. Sharing a few big atlas pages (rather than an image each)
   lets the browser batch the whole forest. Only the handful of plants in a close-up are painted live. */
interface AtlasSprite {
  page: HTMLCanvasElement;
  /** the cell in the atlas page (page pixels) */
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** where the sprite's foot sits inside the cell, and the cell's size (world px) */
  ox: number;
  oy: number;
  w: number;
  h: number;
}
interface AtlasPage {
  cv: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** shelf packing: the next free spot on the current row, and that row's height */
  x: number;
  y: number;
  rowH: number;
  /** the sprites painted on this page (forgotten together when the page is reused) */
  keys: string[];
}

/**
 * A few big shared pictures ("pages") that sprites are painted into once and stamped from ever after.
 * When every page is full, only the OLDEST page starts over: the sprites on it that are still in use are
 * painted again (onto the newest page) as they're next drawn, a few a frame; everything else stays put.
 * So filling up costs a handful of re-paints, never a wipe of the whole forest.
 */
class Atlas {
  private pages: AtlasPage[] = [];
  private map = new Map<string, AtlasSprite>();
  /** sprites painted so far, and pages started over to make room (for tuning) */
  private baked = 0;
  private recycled = 0;
  /** milliseconds this frame has spent painting new sprites, and how many it may */
  spent = 0;
  allow = 4;

  constructor(private readonly size: number, private readonly maxPages: number) {}

  get(key: string) {
    return this.map.get(key);
  }

  /** May another sprite be painted this frame? */
  get open() {
    return this.spent <= this.allow;
  }

  stats() {
    return { sprites: this.map.size, pages: this.pages.length, baked: this.baked, recycled: this.recycled };
  }

  /** Forget everything (the look of things changed: a new graphics quality). */
  clear() {
    this.map.clear();
    this.pages.length = 0;
  }

  /** A free cell of w x h pixels (on a new row, a new page, or the oldest page started over, as needed). */
  private cell(w: number, h: number) {
    const pad = 2;
    let pg = this.pages[this.pages.length - 1];
    if (pg && pg.x + w + pad > this.size) {
      pg.x = 0;
      pg.y += pg.rowH + pad;
      pg.rowH = 0;
    }
    if (!pg || pg.y + h + pad > this.size) {
      if (this.pages.length >= this.maxPages) {
        pg = this.pages.shift()!;
        for (const k of pg.keys) this.map.delete(k);
        pg.keys.length = 0;
        pg.ctx.setTransform(1, 0, 0, 1, 0, 0);
        pg.ctx.clearRect(0, 0, this.size, this.size);
        this.recycled++;
      } else {
        const cv = document.createElement("canvas");
        cv.width = cv.height = this.size;
        pg = { cv, ctx: cv.getContext("2d")!, x: 0, y: 0, rowH: 0, keys: [] };
      }
      this.pages.push(pg);
      pg.x = 0;
      pg.y = 0;
      pg.rowH = 0;
    }
    const cell = { pg, x: pg.x, y: pg.y };
    pg.x += w + pad;
    pg.rowH = Math.max(pg.rowH, h);
    return cell;
  }

  /**
   * Paint a new sprite and remember it under `key`. `paint` draws it with its foot at the origin, inside a box
   * halfW either side, `top` up and `bottom` down (world px), at `res` page pixels per world pixel.
   */
  bake(key: string, res: number, halfW: number, top: number, bottom: number, paint: (x: CanvasRenderingContext2D) => void, grainy = false) {
    const t0 = performance.now();
    const sw = Math.min(this.size - 4, Math.max(2, Math.ceil(halfW * 2 * res)));
    const sh = Math.min(this.size - 4, Math.max(2, Math.ceil((top + bottom) * res)));
    const cell = this.cell(sw, sh);
    const a = cell.pg.ctx;
    a.save();
    a.setTransform(1, 0, 0, 1, 0, 0);
    a.beginPath();
    a.rect(cell.x, cell.y, sw, sh);
    a.clip();
    a.clearRect(cell.x, cell.y, sw, sh);
    a.setTransform(res, 0, 0, res, cell.x + halfW * res, cell.y + top * res);
    paint(a);
    if (grainy && res >= 1 && Q.shading) {
      // a fine material grain over whatever was just painted (wood, stone, rock)
      const pat = a.createPattern(materialGrain(), "repeat");
      if (pat) {
        a.setTransform(1, 0, 0, 1, 0, 0);
        a.globalAlpha = 1;
        a.globalCompositeOperation = "source-atop";
        a.fillStyle = pat;
        a.fillRect(cell.x, cell.y, sw, sh);
        a.globalCompositeOperation = "source-over";
      }
    }
    a.restore();
    const sp: AtlasSprite = { page: cell.pg.cv, sx: cell.x, sy: cell.y, sw, sh, ox: halfW, oy: top, w: sw / res, h: sh / res };
    cell.pg.keys.push(key);
    this.map.set(key, sp);
    this.baked++;
    this.spent += performance.now() - t0;
    return sp;
  }
}

/**
 * The scenery: plants, peaks, wall pieces, carcasses. About 100 MB at the very most. (Only things that hold
 * still belong here. Animals were tried, pose by pose: a herd on the move asks for hundreds of new poses a
 * second, which costs more than simply painting them.)
 */
const scenery = new Atlas(2048, 6);

/**
 * Once per frame: how long this frame may spend painting new atlas sprites. Past that, callers fall back to
 * something cheap for the moment (a plain blob for a plant, live painting for a wall) and try again
 * next frame, so a freshly loaded world fills in over a few frames instead of stalling on one.
 */
export function atlasBeginFrame(ms = 4) {
  scenery.spent = 0;
  scenery.allow = ms;
}

/** Throw every cached sprite away (after a change of graphics quality: they'd keep the old look). */
export function atlasClear() {
  scenery.clear();
}

/** How full the atlases are (for tuning and tests). */
export function atlasStats() {
  return scenery.stats();
}

/**
 * Anything that never changes (a mountain peak, say): painted once into the shared atlas, stamped ever after.
 * `paint` draws it with its foot at the origin, inside a box halfW either side, `top` up and `bottom` down.
 * Returns false if it isn't painted yet and this frame's painting budget is spent (draw it some other way).
 */
export function atlasStamp(c: CanvasRenderingContext2D, key: string, res: number, halfW: number, top: number, bottom: number, x: number, y: number, paint: (x: CanvasRenderingContext2D) => void, grainy = false): boolean {
  const k = key + "|" + res;
  let sp = scenery.get(k);
  if (!sp) {
    if (!scenery.open) return false;
    sp = scenery.bake(k, res, halfW, top, bottom, paint, grainy);
  }
  c.drawImage(sp.page, sp.sx, sp.sy, sp.sw, sp.sh, x - sp.ox, y - sp.oy, sp.w, sp.h);
  return true;
}

/** The pixel scale to bake plants at for this many device pixels per world pixel. */
export function plantSpriteRes(density: number, cap: number) {
  return Math.min(cap, density < 0.7 ? 0.5 : density < 1.3 ? 1 : density < 2.5 ? 2 : 3);
}

/**
 * Draw a plant from its cached image at (p.x, p.y), swaying in the wind. `res` from plantSpriteRes.
 * `still`: no sway (small on screen, where it can't be seen): a single image draw.
 * Returns false if its image isn't painted yet and this frame's atlas budget is spent.
 */
export function drawPlantFast(c: CanvasRenderingContext2D, p: Plant, t: number, wind: number, res: number, still = false): boolean {
  const base = PLANT_H[p.kind];
  const Hq = Math.max(6, Math.round((base * (0.35 + p.size * 0.65)) / 3) * 3);
  const fullq = Math.round(p.food * 3);
  const burntq = Math.round(p.burnt * 4);
  const jit = ((Math.floor(p.x * 0.37 + p.y * 0.23) % 3) + 3) % 3;
  const fruit = p.kind === "fruit" ? p.fruit : 0;
  const key = plantSeason + "|" + p.kind + "|" + (p.variant % 4) + "|" + Hq + "|" + fullq + "|" + burntq + "|" + fruit + "|" + jit + "|" + res;
  let sp = scenery.get(key);
  if (!sp) {
    if (!scenery.open) return false;
    const halfW = Hq * (p.kind === "fern" ? 1.3 : p.kind === "cycad" ? 0.8 : p.kind === "palm" ? 0.78 : 0.64) + 4;
    const top = Hq * (p.kind === "palm" ? 1.36 : 1.14) + 4;
    // the same plant, at this bucket's size / fullness / scorch, standing still
    const fake: Plant = { ...p, size: (Hq / base - 0.35) / 0.65, food: fullq / 3, burnt: burntq / 4, x: jit * 1.13, y: jit * 2.31, shake: 0, stump: false };
    sp = scenery.bake(key, res, halfW, top, 8, (x) => drawPlant(x, fake, 0, 0, false, true));
  }
  if (still && p.shake <= 0) {
    c.drawImage(sp.page, sp.sx, sp.sy, sp.sw, sp.sh, p.x - sp.ox, p.y - sp.oy, sp.w, sp.h);
    return true;
  }
  const sway = Math.sin(t * 1.6 + p.x * 0.013 + p.variant) * (0.02 + wind * 0.06) + Math.sin(t * 28) * p.shake * 0.1;
  // rotate about the foot, then put the transform back by hand (cheaper than save / restore, hundreds of times a frame)
  const ca = Math.cos(sway);
  const sa = Math.sin(sway);
  c.transform(ca, sa, -sa, ca, p.x, p.y);
  c.drawImage(sp.page, sp.sx, sp.sy, sp.sw, sp.sh, -sp.ox, -sp.oy, sp.w, sp.h);
  c.transform(ca, -sa, sa, ca, 0, 0);
  c.translate(-p.x, -p.y);
  return true;
}

export function drawPlant(c: CanvasRenderingContext2D, p: Plant, t: number, wind: number, lod: boolean, still = false) {
  const H = PLANT_H[p.kind] * (0.35 + p.size * 0.65);
  const burnt = p.burnt;
  const colors = seasonalLeaves(p.kind, p.variant, plantSeason);
  const leaf = ramp(colors?.[1] ?? LEAF[p.variant % 4], "#2f2a27", burnt);
  const leafLight = ramp(colors?.[2] ?? LEAF_LIGHT[p.variant % 4], "#3a3330", burnt);
  const trunk = ramp("#7a5534", "#2a2421", burnt);
  const sway = still ? 0 : Math.sin(t * 1.6 + p.x * 0.013 + p.variant) * (0.02 + wind * 0.06) + Math.sin(t * 28) * p.shake * 0.1;
  const full = 0.65 + 0.35 * p.food;

  if (p.stump) {
    // a stump (charred if it burnt), with roots + a fresh shoot as it recovers
    const charred = burnt > 0.5;
    c.fillStyle = charred ? "#3b3430" : trunk;
    c.beginPath();
    c.moveTo(-6, 0);
    c.quadraticCurveTo(-4, -2, -4, -8);
    c.lineTo(4, -8);
    c.quadraticCurveTo(4, -2, 6, 0);
    c.closePath();
    c.fill();
    c.fillStyle = charred ? "#26201c" : "#c9a06a";
    c.beginPath();
    c.ellipse(0, -8, 4, 1.8, 0, 0, Math.PI * 2);
    c.fill();
    if (!charred) {
      c.strokeStyle = "rgba(120,80,45,0.6)";
      c.lineWidth = 0.6;
      c.beginPath();
      c.ellipse(0, -8, 2, 0.9, 0, 0, Math.PI * 2);
      c.stroke();
    }
    if (burnt < 0.6) {
      c.strokeStyle = "#6faa45";
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(2, -8);
      c.quadraticCurveTo(4, -12, 6, -13);
      c.stroke();
      c.fillStyle = "#7fbb52";
      c.beginPath();
      c.ellipse(6, -13, 2.2, 1.2, -0.4, 0, Math.PI * 2);
      c.fill();
    }
    return;
  }

  if (lod) {
    drawPlantLod(c, p, 0, 0);
    return;
  }

  c.save();
  c.rotate(sway);
  const leafDark = ramp(colors?.[0] ?? LEAF_DARK[p.variant % 4], "#211c1a", burnt);
  const leafHi = ramp(colors?.[3] ?? LEAF_HI[p.variant % 4], "#453c38", burnt);
  const trunkDark = ramp("#553a22", "#1c1715", burnt);
  const trunkLight = ramp("#9a7248", "#3a322d", burnt);
  // every plant differs a little: a stable wobble from where it grows
  const v1 = ((p.x * 0.37 + p.variant * 1.7) % 1 + 1) % 1;
  const v2 = ((p.y * 0.23 + p.variant * 0.9) % 1 + 1) % 1;
  // the canopy breathes in the wind (each lobe a beat apart)
  const breeze = (i: number) => (still ? 0 : Math.sin(t * 1.9 + p.x * 0.02 + i * 1.3) * (0.012 + wind * 0.03));
  switch (p.kind) {
    case "conifer": {
      // trunk
      c.fillStyle = trunkDark;
      c.fillRect(-H * 0.04, -H * 0.3, H * 0.08, H * 0.3);
      c.fillStyle = trunk;
      c.fillRect(-H * 0.04, -H * 0.3, H * 0.045, H * 0.3);
      // four tiers of boughs, drooping at the edges: shaded on the right, sunlit along the left
      const tiers = 4;
      for (let i = 0; i < tiers; i++) {
        const y0 = -H * (0.14 + i * 0.2);
        const w = H * (0.3 - i * 0.06) * full * (0.94 + v1 * 0.12);
        const tip = y0 - H * (0.34 - i * 0.02);
        const droop = H * 0.035;
        const bx = breeze(i) * H;
        c.fillStyle = leafDark;
        c.beginPath();
        c.moveTo(bx, tip);
        c.lineTo(w + bx, y0 + droop);
        c.lineTo(w * 0.6 + bx, y0 - droop * 0.4);
        c.lineTo(w * 0.3 + bx, y0 + droop * 0.7);
        c.lineTo(bx, y0 - droop * 0.2);
        c.lineTo(-w * 0.3 + bx, y0 + droop * 0.7);
        c.lineTo(-w * 0.6 + bx, y0 - droop * 0.4);
        c.lineTo(-w + bx, y0 + droop);
        c.closePath();
        c.fill();
        c.fillStyle = leaf;
        c.beginPath();
        c.moveTo(bx, tip);
        c.lineTo(w * 0.22 + bx, y0 - droop * 0.1);
        c.lineTo(bx, y0 - droop * 0.2);
        c.lineTo(-w * 0.3 + bx, y0 + droop * 0.7);
        c.lineTo(-w * 0.6 + bx, y0 - droop * 0.4);
        c.lineTo(-w + bx, y0 + droop);
        c.closePath();
        c.fill();
        c.fillStyle = i >= 2 ? leafHi : leafLight;
        c.beginPath();
        c.moveTo(bx, tip);
        c.lineTo(-w * 0.34 + bx, y0 - H * 0.1);
        c.lineTo(-w * 0.74 + bx, y0 + droop * 0.1);
        c.lineTo(-w * 0.5 + bx, y0 - H * 0.13);
        c.closePath();
        c.fill();
      }
      break;
    }
    case "palm": {
      const topX = H * 0.08 + (v1 - 0.5) * H * 0.08;
      const bendX = H * (0.14 + v2 * 0.1);
      // trunk: a dark body, a lit strip, ringed scars
      c.lineCap = "round";
      c.strokeStyle = trunkDark;
      c.lineWidth = H * 0.085;
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(bendX, -H * 0.5, topX, -H);
      c.stroke();
      c.strokeStyle = trunk;
      c.lineWidth = H * 0.05;
      c.beginPath();
      c.moveTo(-H * 0.012, 0);
      c.quadraticCurveTo(bendX - H * 0.014, -H * 0.5, topX - H * 0.01, -H);
      c.stroke();
      c.strokeStyle = trunkLight;
      c.lineWidth = Math.max(0.8, H * 0.012);
      c.beginPath();
      c.moveTo(-H * 0.026, -H * 0.05);
      c.quadraticCurveTo(bendX - H * 0.03, -H * 0.5, topX - H * 0.026, -H * 0.96);
      c.stroke();
      c.strokeStyle = trunkDark;
      c.lineWidth = 0.9;
      for (let i = 1; i < 7; i++) {
        const k = i / 7;
        const tx = 2 * (1 - k) * k * bendX + k * k * topX;
        const y = -H * k;
        c.beginPath();
        c.moveTo(tx - H * 0.04, y + 1);
        c.lineTo(tx + H * 0.04, y - 1);
        c.stroke();
      }
      // fronds: the far ones dark, the near ones bright with a pale midrib
      const frond = (a: number, len: number, fill: string, rib: string | null, i: number) => {
        const droop = H * 0.2 + Math.abs(Math.cos(a)) * H * 0.1;
        const sw = breeze(i) * H * 1.6;
        const ex = topX + Math.cos(a) * len + sw;
        const ey = -H + Math.sin(a) * len * 0.45 + droop;
        const mx = topX + Math.cos(a) * len * 0.55 + sw * 0.5;
        const my = -H + Math.sin(a) * len * 0.5 - H * 0.1;
        c.fillStyle = fill;
        c.beginPath();
        c.moveTo(topX, -H);
        c.quadraticCurveTo(mx, my - H * 0.05, ex, ey);
        c.quadraticCurveTo(mx, my + H * 0.11 * full, topX, -H + H * 0.03);
        c.closePath();
        c.fill();
        if (rib) {
          c.strokeStyle = rib;
          c.lineWidth = Math.max(0.7, H * 0.011);
          c.beginPath();
          c.moveTo(topX, -H);
          c.quadraticCurveTo(mx, my + H * 0.02, ex, ey);
          c.stroke();
        }
      };
      const L = H * 0.46 * (0.75 + full * 0.25);
      for (let i = 0; i < 4; i++) frond(-Math.PI / 2 + (i - 1.5) * 0.95 + 0.1, L * 0.92, leafDark, null, i);
      for (let i = 0; i < 5; i++) frond(-Math.PI / 2 + (i - 2) * 0.72, L, i % 2 ? leaf : leafLight, leafHi, i + 4);
      if (burnt < 0.5) {
        c.fillStyle = "#5a3d22";
        c.beginPath();
        c.arc(topX - H * 0.035, -H * 0.955, H * 0.036, 0, Math.PI * 2);
        c.arc(topX + H * 0.04, -H * 0.945, H * 0.036, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "rgba(255,230,190,0.35)";
        c.beginPath();
        c.arc(topX - H * 0.045, -H * 0.965, H * 0.012, 0, Math.PI * 2);
        c.arc(topX + H * 0.03, -H * 0.955, H * 0.012, 0, Math.PI * 2);
        c.fill();
      }
      break;
    }
    case "broadleaf":
    case "fruit": {
      // trunk: flared roots, a shaded side, a couple of boughs into the crown
      c.fillStyle = trunkDark;
      c.beginPath();
      c.moveTo(-H * 0.075, 0);
      c.quadraticCurveTo(-H * 0.035, -H * 0.06, -H * 0.032, -H * 0.62);
      c.lineTo(H * 0.032, -H * 0.62);
      c.quadraticCurveTo(H * 0.035, -H * 0.06, H * 0.08, 0);
      c.closePath();
      c.fill();
      c.fillStyle = trunk;
      c.beginPath();
      c.moveTo(-H * 0.075, 0);
      c.quadraticCurveTo(-H * 0.035, -H * 0.06, -H * 0.032, -H * 0.62);
      c.lineTo(H * 0.004, -H * 0.62);
      c.quadraticCurveTo(H * 0.004, -H * 0.06, H * 0.02, 0);
      c.closePath();
      c.fill();
      c.strokeStyle = trunkLight;
      c.lineWidth = Math.max(0.7, H * 0.008);
      c.beginPath();
      c.moveTo(-H * 0.02, -H * 0.06);
      c.lineTo(-H * 0.018, -H * 0.5);
      c.stroke();
      c.strokeStyle = trunkDark;
      c.lineWidth = H * 0.03;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(0, -H * 0.5);
      c.lineTo(-H * 0.12, -H * 0.66);
      c.moveTo(0, -H * 0.52);
      c.lineTo(H * 0.13, -H * 0.68);
      c.stroke();
      const r = H * 0.25 * full;
      const jx = (v1 - 0.5) * r * 0.3;
      const jy = (v2 - 0.5) * r * 0.2;
      // [x, y, size]: a crown of overlapping lobes
      const blobs: [number, number, number][] = [
        [jx * 0.4, -H * 0.58, 0.8],
        [-r * 0.9 + jx, -H * 0.63 + jy, 0.8],
        [r * 0.9 + jx, -H * 0.63 - jy, 0.8],
        [jx, -H * 0.73, 1],
        [-r * 0.5 - jx, -H * 0.85 + jy, 0.74],
        [r * 0.5 - jx, -H * 0.86 - jy, 0.74],
      ];
      // underside in shade
      c.fillStyle = leafDark;
      c.beginPath();
      for (let i = 0; i < blobs.length; i++) {
        const [x, y, s] = blobs[i];
        const bx = x + breeze(i) * H + r * 0.1;
        c.moveTo(bx + r * s * 1.04, y + r * 0.13);
        c.arc(bx, y + r * 0.13, r * s * 1.04, 0, Math.PI * 2);
      }
      c.fill();
      // the body of the crown
      c.fillStyle = leaf;
      c.beginPath();
      for (let i = 0; i < blobs.length; i++) {
        const [x, y, s] = blobs[i];
        const bx = x + breeze(i) * H;
        c.moveTo(bx + r * s * 0.95, y);
        c.arc(bx, y, r * s * 0.95, 0, Math.PI * 2);
      }
      c.fill();
      // sunlit shoulders
      c.fillStyle = leafLight;
      c.beginPath();
      for (let i = 1; i < blobs.length; i++) {
        const [x, y, s] = blobs[i];
        const bx = x + breeze(i) * H - r * s * 0.2;
        c.moveTo(bx + r * s * 0.66, y - r * s * 0.22);
        c.arc(bx, y - r * s * 0.22, r * s * 0.66, 0, Math.PI * 2);
      }
      c.fill();
      // bright tips where the sun lands
      c.fillStyle = leafHi;
      c.beginPath();
      for (let i = 3; i < blobs.length; i++) {
        const [x, y, s] = blobs[i];
        const bx = x + breeze(i) * H - r * s * 0.34;
        c.moveTo(bx + r * s * 0.3, y - r * s * 0.42);
        c.arc(bx, y - r * s * 0.42, r * s * 0.3, 0, Math.PI * 2);
      }
      c.fill();
      // leafy texture: little scallops of shade across the crown
      if (H > 26) {
        c.strokeStyle = leafDark;
        c.globalAlpha *= 0.45;
        c.lineWidth = Math.max(0.8, r * 0.045);
        c.lineCap = "round";
        c.beginPath();
        for (let i = 0; i < 9; i++) {
          const a = i * 2.4 + v1 * 6;
          const d = r * (0.25 + ((i * 37) % 10) / 10 * 0.75);
          const lx = jx + Math.cos(a) * d * 1.2;
          const ly = -H * 0.72 + Math.sin(a) * d * 0.75;
          c.moveTo(lx - r * 0.1, ly);
          c.quadraticCurveTo(lx, ly + r * 0.11, lx + r * 0.1, ly);
        }
        c.stroke();
        c.globalAlpha /= 0.45;
      }
      if (p.kind === "fruit" && burnt < 0.4) {
        const red = p.variant % 2 === 1;
        for (let i = 0; i < p.fruit; i++) {
          const fx = -r * 0.7 + i * r * 0.5;
          const fy = -H * 0.6 + ((i * 7) % 3) * r * 0.2;
          c.fillStyle = red ? "#b8321f" : "#cf7f22";
          c.beginPath();
          c.arc(fx + 0.4, fy + 0.5, r * 0.14, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = red ? "#e9503a" : "#f6ab45";
          c.beginPath();
          c.arc(fx, fy, r * 0.125, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = "rgba(255,255,255,0.55)";
          c.beginPath();
          c.arc(fx - r * 0.04, fy - r * 0.045, r * 0.035, 0, Math.PI * 2);
          c.fill();
        }
      }
      break;
    }
    case "cycad": {
      c.fillStyle = trunkDark;
      c.beginPath();
      c.roundRect(-H * 0.1, -H * 0.42, H * 0.2, H * 0.42, H * 0.04);
      c.fill();
      c.fillStyle = trunk;
      c.beginPath();
      c.roundRect(-H * 0.1, -H * 0.42, H * 0.12, H * 0.42, H * 0.04);
      c.fill();
      // diamond scars up the stout trunk
      c.strokeStyle = trunkDark;
      c.lineWidth = 0.9;
      c.beginPath();
      for (let i = 1; i < 4; i++) {
        c.moveTo(-H * 0.1, -H * 0.1 * i);
        c.lineTo(H * 0.1, -H * 0.1 * i - H * 0.05);
      }
      c.stroke();
      c.lineCap = "round";
      for (const [col, lw, lift] of [[leafDark, Math.max(1.8, H * 0.075), 0], [leafLight, Math.max(0.9, H * 0.03), H * 0.012]] as const) {
        c.strokeStyle = col;
        c.lineWidth = lw;
        c.beginPath();
        for (let i = 0; i < 7; i++) {
          const a = -Math.PI / 2 + (i - 3) * 0.42 + breeze(i) * 2;
          c.moveTo(0, -H * 0.42);
          c.quadraticCurveTo(Math.cos(a) * H * 0.4, -H * 0.42 + Math.sin(a) * H * 0.5 - lift, Math.cos(a) * H * 0.6 * full, -H * 0.42 + Math.sin(a) * H * 0.45 + H * 0.15 - lift);
        }
        c.stroke();
      }
      break;
    }
    case "fern": {
      c.lineCap = "round";
      for (const [col, lw, lift] of [[leafDark, Math.max(1.6, H * 0.14), 0], [leafLight, Math.max(0.8, H * 0.055), H * 0.03]] as const) {
        c.strokeStyle = col;
        c.lineWidth = lw;
        c.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI / 2 + (i - 2.5) * 0.45 + breeze(i) * 2;
          c.moveTo(0, 0);
          c.quadraticCurveTo(Math.cos(a) * H * 0.6, Math.sin(a) * H * 1.1 - lift, Math.cos(a) * H * 1.1 * full, Math.sin(a) * H * 0.5 - lift);
        }
        c.stroke();
      }
      break;
    }
    case "bush": {
      const r = H * 0.38 * full;
      const lobes: [number, number, number][] = [
        [-r * 0.62, -r * 0.68, 1],
        [r * 0.62, -r * 0.68, 1],
        [0, -r * 1.18, 1],
        [0, -r * 0.6, 0.9],
      ];
      c.fillStyle = leafDark;
      c.beginPath();
      for (const [x, y, s] of lobes) {
        c.moveTo(x + r * 0.08 + r * s * 1.05, y + r * 0.12);
        c.arc(x + r * 0.08, y + r * 0.12, r * s * 1.05, 0, Math.PI * 2);
      }
      c.fill();
      c.fillStyle = leaf;
      c.beginPath();
      for (let i = 0; i < lobes.length; i++) {
        const [x, y, s] = lobes[i];
        const bx = x + breeze(i) * H;
        c.moveTo(bx + r * s * 0.95, y);
        c.arc(bx, y, r * s * 0.95, 0, Math.PI * 2);
      }
      c.fill();
      c.fillStyle = leafLight;
      c.beginPath();
      for (let i = 0; i < 3; i++) {
        const [x, y, s] = lobes[i];
        const bx = x + breeze(i) * H - r * 0.2;
        c.moveTo(bx + r * s * 0.6, y - r * 0.22);
        c.arc(bx, y - r * 0.22, r * s * 0.6, 0, Math.PI * 2);
      }
      c.fill();
      c.fillStyle = leafHi;
      c.beginPath();
      c.arc(-r * 0.22, -r * 1.42, r * 0.3, 0, Math.PI * 2);
      c.fill();
      if (p.food > 0.5 && burnt < 0.3) {
        for (let i = 0; i < 5; i++) {
          const bx = -r + ((i * 37) % 10) / 10 * r * 2;
          const by = -r * 0.5 - ((i * 53) % 10) / 10 * r * 1.1;
          const br = Math.max(1.2, r * 0.13);
          c.fillStyle = BERRIES[p.variant % 4].color;
          c.beginPath();
          c.arc(bx, by, br, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = BERRIES[p.variant % 4].shine;
          c.beginPath();
          c.arc(bx - br * 0.3, by - br * 0.3, br * 0.4, 0, Math.PI * 2);
          c.fill();
        }
      }
      break;
    }
    case "reeds": {
      c.lineCap = "round";
      for (let i = 0; i < 5; i++) {
        const x = (i - 2) * 3;
        c.strokeStyle = i % 2 ? leafDark : leaf;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(x, 0);
        c.quadraticCurveTo(x, -H * 0.4, x + Math.sin(t * 2 + i) * 2, -H * (0.7 + (i % 2) * 0.3));
        c.stroke();
      }
      for (let i = 0; i < 5; i += 2) {
        const x = (i - 2) * 3 + Math.sin(t * 2 + i) * 2;
        const y = -H * (0.7 + (i % 2) * 0.3);
        c.fillStyle = "#553620";
        c.beginPath();
        c.roundRect(x - 1.6, y - 1, 3.2, 6.5, 1.4);
        c.fill();
        c.fillStyle = "#8a5d38";
        c.fillRect(x - 1.4, y - 0.4, 1.1, 5);
      }
      break;
    }
    case "horsetail": {
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 5;
        const top = -H * (0.75 + i * 0.12);
        c.strokeStyle = leafDark;
        c.lineWidth = 2.8;
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, top);
        c.stroke();
        c.strokeStyle = leafLight;
        c.lineWidth = 1.1;
        c.beginPath();
        c.moveTo(x - 0.6, 0);
        c.lineTo(x - 0.6, top);
        c.stroke();
        // whorls of fine branches at each joint
        c.strokeStyle = leaf;
        c.lineWidth = 0.9;
        c.beginPath();
        for (let j = 1; j < 5; j++) {
          const y = top * (j / 5);
          c.moveTo(x - 3.2, y - 1.6);
          c.lineTo(x, y);
          c.lineTo(x + 3.2, y - 1.6);
        }
        c.stroke();
      }
      break;
    }
  }
  c.restore();
}

/* ------------------------------- people ------------------------------- */

export type WeaponLook = "spear" | "bow" | "crossbow" | "sword" | "axe" | "club" | "lance" | "shock" | "ray" | null;

/** A metal helmet drawn over the hair. */
export interface HelmetLook {
  color: string;
  trim: string;
  glow?: boolean;
}

/** Body armour look (from data/colony ARMORS): a breastplate, shoulder plates, arm guards + greaves. */
export interface ArmorLook {
  look: "hide" | "scale" | "mail" | "plate";
  color: string;
  trim: string;
  gilded?: boolean;
}

/** Extra gear drawn on a person: body armour and the colour of their weapon's metal. */
export interface GearLook {
  armor?: ArmorLook | null;
  metal?: string | null;
}

/** Hide clothing look (from data/colony OUTFITS). */
export interface OutfitLook {
  id: string;
  color: string;
  trim: string;
  hood: boolean;
  /** winter gear tier (1–4): fur-topped boots, a fur collar, plated shoulders from tier 3 */
  winter?: number;
}

/** A guard strapped along a limb from (ax, ay) to (bx, by): arm guards + greaves. */
function armorStrip(c: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, w: number, a: ArmorLook) {
  c.save();
  c.lineCap = "butt";
  c.beginPath();
  c.moveTo(ax, ay);
  c.lineTo(bx, by);
  c.strokeStyle = INK;
  c.lineWidth = w + 0.8;
  c.stroke();
  c.strokeStyle = a.color;
  c.lineWidth = w;
  c.stroke();
  // straps / a knee cop at the top
  c.fillStyle = a.gilded ? "#f1c24a" : a.trim;
  c.beginPath();
  c.arc(ax, ay, w * 0.55, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** The breastplate over the tunic (torso coords: y -0.4H shoulders … 0 the hips). */
function drawBreastplate(c: CanvasRenderingContext2D, H: number, a: ArmorLook) {
  c.save();
  c.beginPath();
  c.moveTo(-H * 0.17, -H * 0.39);
  c.quadraticCurveTo(0, -H * 0.43, H * 0.17, -H * 0.39);
  c.lineTo(H * 0.16, -H * 0.06);
  c.quadraticCurveTo(0, -H * 0.02, -H * 0.16, -H * 0.06);
  c.closePath();
  if (a.look === "plate") {
    const g = c.createLinearGradient(-H * 0.17, 0, H * 0.17, 0);
    g.addColorStop(0, shade(a.color, -0.25));
    g.addColorStop(0.45, shade(a.color, 0.18));
    g.addColorStop(1, shade(a.color, -0.3));
    c.fillStyle = g;
  } else c.fillStyle = a.color;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 0.9;
  c.stroke();
  c.clip();
  if (a.look === "scale") {
    // rows of overlapping scales
    c.strokeStyle = a.trim;
    c.lineWidth = 0.7;
    for (let r = 0; r < 5; r++) for (let k = -2; k <= 2; k++) {
      const x = k * H * 0.075 + (r % 2 ? H * 0.037 : 0);
      const y = -H * 0.36 + r * H * 0.065;
      c.beginPath();
      c.arc(x, y, H * 0.04, 0.15 * Math.PI, 0.85 * Math.PI);
      c.stroke();
    }
  } else if (a.look === "mail") {
    // little iron rings
    c.fillStyle = a.trim;
    for (let r = 0; r < 7; r++) for (let k = -4; k <= 4; k++) {
      c.beginPath();
      c.arc(k * H * 0.04 + (r % 2 ? H * 0.02 : 0), -H * 0.37 + r * H * 0.048, H * 0.012, 0, Math.PI * 2);
      c.fill();
    }
  } else if (a.look === "plate") {
    // the centre ridge, a shine and a lower lame
    c.strokeStyle = shade(a.color, -0.4);
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(0, -H * 0.41);
    c.lineTo(0, -H * 0.12);
    c.moveTo(-H * 0.16, -H * 0.13);
    c.quadraticCurveTo(0, -H * 0.09, H * 0.16, -H * 0.13);
    c.stroke();
    c.fillStyle = "rgba(255,255,255,0.4)";
    c.beginPath();
    c.ellipse(-H * 0.07, -H * 0.3, H * 0.035, H * 0.08, 0.2, 0, Math.PI * 2);
    c.fill();
  } else {
    // hardened hide: bone studs
    c.fillStyle = "#efe6cf";
    for (const [x, y] of [[-0.09, -0.32], [0.09, -0.32], [-0.1, -0.2], [0.1, -0.2], [0, -0.26], [0, -0.12]]) {
      c.beginPath();
      c.arc(H * x, H * y, H * 0.018, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();
  // a belt, gold-edged for the elite set
  c.fillStyle = a.gilded ? "#f1c24a" : a.trim;
  c.fillRect(-H * 0.17, -H * 0.08, H * 0.34, H * 0.035);
  if (a.gilded) {
    c.strokeStyle = "#f1c24a";
    c.lineWidth = H * 0.025;
    c.beginPath();
    c.moveTo(-H * 0.17, -H * 0.39);
    c.quadraticCurveTo(0, -H * 0.43, H * 0.17, -H * 0.39);
    c.stroke();
  }
}

/**
 * How well-dressed the tribe is, from what it has learned:
 * 0 a leopard loincloth, 1 rope belts, pouches + wristbands (palisades),
 * 2 a studded leather jerkin + bracers (smelting), 3 a dyed tunic + cape (the polygon age).
 */
export type GarbLevel = 0 | 1 | 2 | 3;

export function drawHuman(c: CanvasRenderingContext2D, h: Human, t: number, weapon: WeaponLook, armed: boolean, shield = 0, tier = 1, outfit: OutfitLook | null = null, wet = 0, helmet: HelmetLook | null = null, garb: GarbLevel = 0, powered = false, gearLook: GearLook = {}) {
  const H = h.child ? 20 : 29;
  const armor = h.child ? null : gearLook.armor ?? null;
  const st = h.state;
  c.save();
  if (st === "tossed") {
    c.translate(0, -H * 0.5);
    c.rotate(t * 12);
    c.translate(0, H * 0.5);
  }
  if (st === "sleep" || st === "down" || st === "rest" || (st === "captive" && h.z > 0)) {
    c.rotate((-Math.PI / 2) * h.dir);
    c.translate(-H * 0.1 * h.dir, -2);
  }
  c.scale(h.dir, 1);
  const moving = st === "walk" || st === "carry" || st === "flee" || st === "explore" || st === "hunt" || st === "haul" || st === "dragonPlay";
  const sw = moving ? Math.sin(h.anim * 2.2) : 0;
  // astride a dinosaur or a dragon: sitting on its back, the near leg hanging down its side
  const ride = (!!h.aloft || !!h.riding) && st !== "tossed" && st !== "down";
  const sit = !ride && (st === "sitFire" || st === "craft" || st === "watch" || (st === "captive" && h.z <= 0));
  const bend = ride ? 0.06 : st === "gather" || st === "farm" ? 0.5 : st === "build" || st === "repair" || st === "heal" ? 0.2 : st === "haul" || st === "loadDino" ? -0.25 : st === "hunt" ? 0.25 : st === "tame" || st === "train" ? 0.15 : 0;
  // a rider bobs with the animal's stride
  const bob = ride ? -Math.abs(Math.sin(h.anim * 2.4)) * H * 0.025 : 0;
  // on foot: the body dips as each foot lands and rises over the standing leg; standing still, it just breathes
  const cw = moving ? Math.cos(h.anim * 2.2) : 0;
  const stepBob = moving ? Math.abs(cw) * H * 0.028 - H * 0.014 : st === "idle" || st === "guard" || st === "talk" ? Math.sin(t * 2.1 + h.id) * H * 0.006 : 0;
  const hipY = ride ? -H * 0.05 + bob : sit ? -H * 0.22 : -H * 0.42 - stepBob;
  // the swinging foot lifts clear of the ground on its way forward
  const liftA = moving ? Math.max(0, cw) * H * 0.07 : 0;
  const liftB = moving ? Math.max(0, -cw) * H * 0.07 : 0;

  // legs: sturdy and thick like the artwork, the far one a shade darker
  const feet: [number, number][] = ride ? [[H * 0.1, hipY + H * 0.3]] : sit ? [[H * 0.22, 0], [H * 0.3, 0]] : [[-H * 0.04 + sw * H * 0.18, -liftA], [H * 0.04 - sw * H * 0.18, -liftB]];
  const skin = artSkin(h.skin);
  const skinDark = shade(skin, -0.2);
  const fur = artFur(h.fur);
  /** hip → knee → ankle for each leg */
  const legs: number[][] = ride
    ? // thigh forward along the back, shin down the flank (the far leg is hidden on the other side)
      [[H * 0.02, hipY, H * 0.17, hipY + H * 0.07, feet[0][0], feet[0][1]]]
    : sit
      ? [[-H * 0.05, hipY, H * 0.2, hipY + H * 0.05, feet[0][0], 0], [H * 0.02, hipY, H * 0.26, hipY + H * 0.02, feet[1][0], 0]]
      : // a knee in each leg: it bends forward as the foot comes off the ground
        [
          [-H * 0.05, hipY, (-H * 0.05 + feet[0][0]) / 2 + liftA * 1.1 + H * 0.012, (hipY + feet[0][1]) / 2, feet[0][0], feet[0][1]],
          [H * 0.05, hipY, (H * 0.05 + feet[1][0]) / 2 + liftB * 1.1 + H * 0.012, (hipY + feet[1][1]) / 2, feet[1][0], feet[1][1]],
        ];
  c.lineCap = "round";
  c.lineJoin = "round";
  const legW = H * 0.15;
  for (let i = 0; i < legs.length; i++) {
    const L = legs[i];
    c.beginPath();
    c.moveTo(L[0], L[1]);
    c.lineTo(L[2], L[3]);
    c.lineTo(L[4], L[5] - H * 0.045);
    c.strokeStyle = INK;
    c.lineWidth = legW + 1.3;
    c.stroke();
    c.strokeStyle = i === 0 && legs.length > 1 ? skinDark : skin;
    c.lineWidth = legW;
    c.stroke();
  }
  // big bare feet on flat sandals, rope wound round the ankles (as in the artwork)
  for (let i = 0; i < feet.length; i++) {
    const [fx, fy] = feet[i];
    const rot = ride ? 0.5 : 0;
    c.fillStyle = "#4a2f1a";
    c.beginPath();
    c.ellipse(fx + H * 0.045, fy - H * 0.006, H * 0.125, H * 0.032, rot, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = i === 0 && feet.length > 1 ? skinDark : skin;
    c.strokeStyle = INK;
    c.lineWidth = 0.7;
    c.beginPath();
    c.ellipse(fx + H * 0.05, fy - H * 0.05, H * 0.1, H * 0.046, rot, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    // the strap over the toes
    c.strokeStyle = "#6b4a2a";
    c.lineWidth = H * 0.03;
    c.beginPath();
    c.moveTo(fx + H * 0.075, fy - H * 0.092);
    c.lineTo(fx + H * 0.1, fy - H * 0.012);
    c.stroke();
    // rope round the ankle: a dark band with two pale turns
    c.lineCap = "butt";
    c.strokeStyle = ROPE_DARK;
    c.lineWidth = H * 0.085;
    c.beginPath();
    c.moveTo(fx - H * 0.088, fy - H * 0.118);
    c.lineTo(fx + H * 0.088, fy - H * 0.128);
    c.stroke();
    c.strokeStyle = ROPE;
    c.lineWidth = H * 0.028;
    c.beginPath();
    c.moveTo(fx - H * 0.085, fy - H * 0.098);
    c.lineTo(fx + H * 0.085, fy - H * 0.108);
    c.moveTo(fx - H * 0.085, fy - H * 0.137);
    c.lineTo(fx + H * 0.085, fy - H * 0.147);
    c.stroke();
    c.lineCap = "round";
  }
  if (outfit?.winter) {
    // winter boots: tall hide boots with a fur cuff (iron-ringed for the elite gear)
    for (const [fx, fy] of feet) {
      c.fillStyle = outfit.winter >= 4 ? "#4a4f57" : "#5a3e26";
      c.beginPath();
      c.roundRect(fx - H * 0.09, fy - H * 0.18, H * 0.18, H * 0.18, H * 0.03);
      c.fill();
      c.beginPath();
      c.ellipse(fx + H * 0.03, fy - H * 0.01, H * 0.1, H * 0.035, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = outfit.trim;
      c.beginPath();
      c.ellipse(fx, fy - H * 0.18, H * 0.105, H * 0.04, 0, 0, Math.PI * 2);
      c.fill();
    }
  }

  // greaves down the shins (body armour)
  if (armor) {
    const shins: [number, number, number, number][] = ride
      ? [[H * 0.17, hipY + H * 0.07, feet[0][0], feet[0][1]]]
      : sit
        ? [[H * 0.2, hipY + H * 0.05, feet[0][0], 0], [H * 0.26, hipY + H * 0.02, feet[1][0], 0]]
        : [[-H * 0.04, hipY, feet[0][0], feet[0][1]], [H * 0.04, hipY, feet[1][0], feet[1][1]]];
    for (const [ax, ay, bx, by] of shins) {
      const k0 = ride || sit ? 0.1 : 0.5;
      const k1 = ride || sit ? 0.85 : 0.86;
      armorStrip(c, ax + (bx - ax) * k0, ay + (by - ay) * k0, ax + (bx - ax) * k1, ay + (by - ay) * k1, H * 0.19, armor);
    }
  }

  c.save();
  c.translate(0, hipY);
  c.rotate(bend + (st === "celebrate" ? Math.sin(t * 10) * 0.1 : 0));
  // the body: a barrel chest in a one-shoulder leopard skin, tied with a rope belt and a tooth (as in the artwork)
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(-H * 0.18, H * 0.03);
  c.quadraticCurveTo(-H * 0.24, -H * 0.2, -H * 0.19, -H * 0.38);
  c.quadraticCurveTo(0, -H * 0.47, H * 0.19, -H * 0.38);
  c.quadraticCurveTo(H * 0.24, -H * 0.2, H * 0.18, H * 0.03);
  c.closePath();
  c.fillStyle = skin;
  c.fill();
  if (Q.shading) {
    // a round chest: light on the front, shade down the back
    const g = c.createLinearGradient(H * 0.2, -H * 0.4, -H * 0.2, 0);
    g.addColorStop(0, "rgba(255,244,222,0.3)");
    g.addColorStop(0.5, "rgba(255,244,222,0)");
    g.addColorStop(1, "rgba(92,36,18,0.26)");
    c.fillStyle = g;
    c.fill();
  }
  c.strokeStyle = INK;
  c.lineWidth = 0.9;
  c.stroke();
  // the hide: up over the back shoulder, sweeping down under the front arm, a ragged hem
  c.beginPath();
  c.moveTo(-H * 0.21, -H * 0.36);
  c.lineTo(-H * 0.07, -H * 0.42);
  c.quadraticCurveTo(0, -H * 0.2, H * 0.21, -H * 0.16);
  c.lineTo(H * 0.22, H * 0.06);
  for (let i = 0; i < 6; i++) c.lineTo(H * (0.22 - (i + 0.5) * 0.073), H * (i % 2 ? 0.045 : 0.125));
  c.lineTo(-H * 0.22, H * 0.06);
  c.closePath();
  c.fillStyle = fur;
  c.fill();
  if (Q.shading) {
    const g = c.createLinearGradient(H * 0.2, -H * 0.4, -H * 0.2, H * 0.1);
    g.addColorStop(0, "rgba(255,246,214,0.26)");
    g.addColorStop(0.45, "rgba(255,246,214,0)");
    g.addColorStop(1, "rgba(70,30,8,0.3)");
    c.fillStyle = g;
    c.fill();
  }
  c.strokeStyle = INK;
  c.lineWidth = 0.9;
  c.stroke();
  // leopard spots: dark brown blotches, a few with a paler middle
  c.fillStyle = "#5b3211";
  c.beginPath();
  for (const [sx, sy, rx, ry, ro] of [[-0.125, -0.27, 0.036, 0.027, 0.4], [-0.03, -0.2, 0.03, 0.022, -0.3], [0.085, -0.105, 0.034, 0.025, 0.5], [-0.13, -0.11, 0.032, 0.025, 0], [0.15, 0.005, 0.026, 0.02, 0.2], [-0.1, 0.03, 0.03, 0.021, -0.4], [0.035, 0.04, 0.028, 0.02, 0.3], [-0.035, -0.1, 0.024, 0.019, 0.8]] as const) {
    c.moveTo(H * sx + H * rx, H * sy);
    c.ellipse(H * sx, H * sy, H * rx, H * ry, ro, 0, Math.PI * 2);
  }
  c.fill();
  c.fillStyle = shade(fur, -0.28);
  c.beginPath();
  c.arc(-H * 0.125, -H * 0.27, H * 0.013, 0, Math.PI * 2);
  c.arc(H * 0.085, -H * 0.105, H * 0.012, 0, Math.PI * 2);
  c.fill();
  // the rope belt, and the tooth that toggles it
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(-H * 0.205, -H * 0.045);
  c.quadraticCurveTo(0, -H * 0.012, H * 0.21, -H * 0.05);
  c.strokeStyle = INK;
  c.lineWidth = H * 0.06 + 0.9;
  c.stroke();
  c.strokeStyle = ROPE;
  c.lineWidth = H * 0.06;
  c.stroke();
  c.strokeStyle = ROPE_DARK;
  c.lineWidth = 0.6;
  c.beginPath();
  for (let k = -3; k <= 3; k++) {
    c.moveTo(k * H * 0.055 - H * 0.012, -H * 0.052);
    c.lineTo(k * H * 0.055 + H * 0.012, -H * 0.006);
  }
  c.stroke();
  c.fillStyle = "#fbf3df";
  c.strokeStyle = INK;
  c.lineWidth = 0.6;
  c.beginPath();
  c.moveTo(H * 0.075, -H * 0.02);
  c.lineTo(H * 0.125, -H * 0.022);
  c.lineTo(H * 0.105, H * 0.075);
  c.closePath();
  c.fill();
  c.stroke();
  if (garb > 0) drawGarb(c, H, garb, h.child);
  if (outfit) drawOutfit(c, H, outfit, t, wet, st === "walk" || st === "carry" || st === "flee");
  if (armor) drawBreastplate(c, H, armor);
  if (outfit?.id.startsWith("night")) {
    // Night suits remain recognizable with the grid down: plated shoulders,
    // belt pockets and a copper chest socket. The socket glows only on power.
    c.fillStyle = "#172536";
    c.fillRect(-H * 0.22, -H * 0.4, H * 0.13, H * 0.09);
    c.fillRect(H * 0.09, -H * 0.4, H * 0.13, H * 0.09);
    c.fillStyle = "#9b7951";
    c.fillRect(-H * 0.21, -H * 0.06, H * 0.42, H * 0.045);
    c.fillRect(-H * 0.17, -H * 0.02, H * 0.1, H * 0.1);
    c.fillStyle = powered ? "#a9faff" : "#547987";
    c.beginPath(); c.arc(0, -H * 0.25, H * 0.055, 0, Math.PI * 2); c.fill();
    c.fillRect(-H * 0.19, -H * 0.39, H * 0.08, H * 0.025);
    c.fillRect(H * 0.11, -H * 0.39, H * 0.08, H * 0.025);
  }

  // arms: sturdy, with rope-wound wrists and round fists (the far arm a shade darker)
  const shY = -H * 0.36;
  const showWeapon = weapon && !h.child && !h.carry && (st === "aim" || (armed && (st === "idle" || st === "walk" || st === "flee" || st === "talk" || st === "guard" || st === "hunt")));
  /** shoulder → hand for the far arm, then the near one */
  let arms: [number, number, number, number][];
  if (st === "celebrate" || st === "lookUp" || st === "tossed" || st === "douse" || st === "lift" || st === "show") {
    arms = [[-H * 0.12, shY, -H * 0.22, shY - H * 0.32], [H * 0.12, shY, H * 0.24, shY - H * 0.3]];
  } else if (st === "aim" || st === "operate" || st === "tame") {
    // both arms forward, holding the weapon level
    arms = [[-H * 0.1, shY, H * 0.32, shY + H * 0.04], [H * 0.1, shY, H * 0.42, shY + H * 0.02]];
  } else if (st === "haul" || st === "loadDino") {
    // leaning forward, pulling a rope behind
    arms = [[-H * 0.1, shY, -H * 0.36, shY + H * 0.22], [H * 0.1, shY, -H * 0.3, shY + H * 0.26]];
  } else if (st === "cook") {
    const a = Math.sin(t * 5) * 0.4;
    arms = [[-H * 0.1, shY, H * 0.1, shY + H * 0.3], [H * 0.1, shY, H * 0.38, shY + H * 0.12 + a * H * 0.1]];
  } else if (st === "build" || st === "craft" || st === "gather" || st === "farm" || st === "repair" || st === "heal" || st === "smith") {
    const a = Math.sin(t * 12) * 0.6;
    arms = [[-H * 0.1, shY, H * 0.05, shY + H * 0.3], [H * 0.1, shY, H * 0.1 + Math.cos(a) * H * 0.3, shY + Math.sin(a) * H * 0.3 + H * 0.1]];
  } else if (h.carry) {
    arms = [[-H * 0.16, shY, -H * 0.15, shY - H * 0.36], [H * 0.16, shY, H * 0.15, shY - H * 0.36]];
  } else {
    // hanging a little out from the body (they swing with the stride); the front hand comes up to grip a weapon
    arms = [
      [-H * 0.17, shY + H * 0.02, -H * 0.215 - sw * H * 0.15, shY + H * 0.3],
      showWeapon ? [H * 0.17, shY + H * 0.02, H * 0.215, shY + H * 0.15] : [H * 0.17, shY + H * 0.02, H * 0.215 + sw * H * 0.15, shY + H * 0.3],
    ];
  }
  const armW = H * 0.125;
  c.lineCap = "round";
  for (let i = 0; i < 2; i++) {
    const [ax, ay, bx, by] = arms[i];
    c.beginPath();
    c.moveTo(ax, ay);
    c.lineTo(bx, by);
    c.strokeStyle = INK;
    c.lineWidth = armW + 1.2;
    c.stroke();
    c.strokeStyle = i === 0 ? skinDark : skin;
    c.lineWidth = armW;
    c.stroke();
  }
  if (armor) {
    // arm guards: the same arm strokes, but only down the forearm (the dash restarts at each shoulder)
    c.save();
    c.beginPath();
    for (const [ax, ay, bx, by] of arms) {
      c.moveTo(ax, ay);
      c.lineTo(bx, by);
    }
    c.lineCap = "butt";
    c.setLineDash([H * 0.22, H * 0.4]);
    c.lineDashOffset = H * 0.48;
    c.strokeStyle = INK;
    c.lineWidth = H * 0.165 + 0.8;
    c.stroke();
    c.strokeStyle = armor.color;
    c.lineWidth = H * 0.165;
    c.stroke();
    c.strokeStyle = armor.gilded ? "#f1c24a" : armor.trim;
    c.lineWidth = H * 0.03;
    c.stroke();
    c.restore();
  } else {
    // rope wound round each wrist
    c.lineCap = "butt";
    for (const [ax, ay, bx, by] of arms) {
      const x0 = ax + (bx - ax) * 0.6;
      const y0 = ay + (by - ay) * 0.6;
      const x1 = ax + (bx - ax) * 0.8;
      const y1 = ay + (by - ay) * 0.8;
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
      c.strokeStyle = ROPE_DARK;
      c.lineWidth = armW + 1;
      c.stroke();
      c.strokeStyle = ROPE;
      c.lineWidth = armW - 0.4;
      c.setLineDash([H * 0.022, H * 0.016]);
      c.stroke();
      c.setLineDash([]);
    }
    c.lineCap = "round";
  }
  // fists
  for (let i = 0; i < 2; i++) {
    c.fillStyle = i === 0 ? skinDark : skin;
    c.strokeStyle = INK;
    c.lineWidth = 0.8;
    c.beginPath();
    c.arc(arms[i][2], arms[i][3], H * 0.07, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  // shoulder pieces over the arms: fur tufts → leather + studs → gold-trimmed cloth
  if (garb > 0 && !h.child) {
    for (const sx of [-H * 0.12, H * 0.12]) {
      c.fillStyle = garb >= 3 ? "#2a8f8a" : garb >= 2 ? "#6b4428" : shade(h.fur, -0.35);
      c.strokeStyle = INK;
      c.lineWidth = 0.8;
      c.beginPath();
      c.ellipse(sx, shY + H * 0.01, H * 0.085, H * 0.06, 0, Math.PI, Math.PI * 2.0001);
      c.lineTo(sx + H * 0.085, shY + H * 0.04);
      c.lineTo(sx - H * 0.085, shY + H * 0.04);
      c.closePath();
      c.fill();
      c.stroke();
      if (garb >= 2) {
        c.fillStyle = garb >= 3 ? "#e8c45a" : "#c9ccd1";
        c.fillRect(sx - H * 0.085, shY + H * 0.025, H * 0.17, H * 0.022);
      }
    }
  }

  // shoulder plates (mail + plate armour)
  if (armor && (armor.look === "plate" || armor.look === "mail" || armor.look === "scale")) {
    for (const sx of [-H * 0.13, H * 0.13]) {
      c.fillStyle = armor.color;
      c.strokeStyle = INK;
      c.lineWidth = 0.8;
      c.beginPath();
      c.ellipse(sx, shY + H * 0.02, H * 0.1, H * 0.075, 0, Math.PI, Math.PI * 2.0001);
      c.lineTo(sx + H * 0.1, shY + H * 0.06);
      c.lineTo(sx - H * 0.1, shY + H * 0.06);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = armor.gilded ? "#f1c24a" : armor.trim;
      c.fillRect(sx - H * 0.1, shY + H * 0.04, H * 0.2, H * 0.022);
      if (armor.look === "plate") {
        c.fillStyle = "rgba(255,255,255,0.45)";
        c.beginPath();
        c.ellipse(sx - H * 0.03, shY - H * 0.015, H * 0.035, H * 0.018, -0.3, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  // weapons, roasting stick, hoe or fishing pole
  // shield on the off-arm
  if (shield >= 4 && !h.child && st !== "sleep" && st !== "down" && st !== "rest") {
    // the steel tower shield: tall, riveted, a gold rim + boss
    const g = c.createLinearGradient(-H * 0.36, 0, -H * 0.04, 0);
    g.addColorStop(0, "#9aa2ac");
    g.addColorStop(0.5, "#e6ebf1");
    g.addColorStop(1, "#a7afb8");
    c.fillStyle = g;
    c.strokeStyle = "#2c3036";
    c.lineWidth = 1.1;
    c.beginPath();
    c.roundRect(-H * 0.36, -H * 0.5, H * 0.32, H * 0.56, [H * 0.04, H * 0.04, H * 0.14, H * 0.14]);
    c.fill();
    c.stroke();
    c.strokeStyle = "#e0b43a";
    c.lineWidth = H * 0.035;
    c.beginPath();
    c.roundRect(-H * 0.34, -H * 0.48, H * 0.28, H * 0.52, [H * 0.03, H * 0.03, H * 0.12, H * 0.12]);
    c.stroke();
    c.fillStyle = "#e0b43a";
    c.beginPath();
    c.arc(-H * 0.2, -H * 0.22, H * 0.055, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#4b525b";
    for (const [rx, ry] of [[-0.3, -0.42], [-0.1, -0.42], [-0.3, -0.02], [-0.1, -0.02]]) {
      c.beginPath();
      c.arc(H * rx, H * ry, H * 0.016, 0, Math.PI * 2);
      c.fill();
    }
  } else if (shield > 0 && !h.child && st !== "sleep" && st !== "down" && st !== "rest") {
    c.fillStyle = shield >= 3 ? "#8a9099" : shield === 2 ? "#7a5230" : "#a07a4a";
    c.beginPath();
    c.ellipse(-H * 0.2, -H * 0.2, H * 0.14, H * 0.2, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = shield >= 2 ? "#3c3a38" : "rgba(60,40,20,0.7)";
    c.lineWidth = 1;
    c.stroke();
    c.fillStyle = shield >= 3 ? "#d0d5db" : "#c9a56a";
    c.beginPath();
    c.arc(-H * 0.2, -H * 0.2, H * 0.04, 0, Math.PI * 2);
    c.fill();
  }
  const metal = gearLook.metal ?? (tier >= 2 ? "#b8c0c8" : "#8f8a82");
  if (showWeapon && weapon === "shock") {
    // a shock stick: a copper-banded rod with a crackling crystal tip
    const swing = st === "aim" ? Math.sin(t * 9) * 0.9 : 0;
    c.save();
    c.translate(H * 0.2, shY + H * 0.1);
    c.rotate(-0.9 + swing);
    c.fillStyle = "#2b3138";
    c.fillRect(-1.6, -H * 0.55, 3.2, H * 0.55);
    c.fillStyle = "#d58a52";
    for (const k of [0.15, 0.3, 0.45]) c.fillRect(-2, -H * k, 4, 1.4);
    c.fillStyle = "#bff6ff";
    c.beginPath();
    c.arc(0, -H * 0.6, H * 0.06, 0, Math.PI * 2);
    c.fill();
    const fl = (Math.sin(t * 23) + 1) / 2;
    c.strokeStyle = `rgba(150,240,255,${0.5 + fl * 0.5})`;
    c.lineWidth = 0.9;
    c.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = t * 11 + k * 2.1;
      c.moveTo(0, -H * 0.6);
      c.lineTo(Math.cos(a) * H * 0.1, -H * 0.6 + Math.sin(a) * H * 0.1);
      c.lineTo(Math.cos(a + 0.6) * H * 0.16, -H * 0.6 + Math.sin(a + 0.6) * H * 0.14);
    }
    c.stroke();
    c.restore();
  } else if (showWeapon && weapon === "ray") {
    // a ray gun: a stubby grip, finned barrel and a glowing emitter (levelled when firing)
    const aiming = st === "aim";
    c.save();
    c.translate(H * (aiming ? 0.38 : 0.22), shY + H * (aiming ? 0.04 : 0.3));
    c.rotate(aiming ? 0 : 0.9);
    c.fillStyle = "#3b434c";
    c.fillRect(-H * 0.03, 0, H * 0.07, H * 0.14);
    c.fillStyle = "#c9d2db";
    c.beginPath();
    c.roundRect(-H * 0.05, -H * 0.06, H * 0.26, H * 0.08, H * 0.03);
    c.fill();
    c.fillStyle = "#d58a52";
    for (const k of [0.03, 0.08]) c.fillRect(H * k, -H * 0.09, H * 0.025, H * 0.14);
    const pulse = (Math.sin(t * 7) + 1) / 2;
    c.fillStyle = `rgba(120,240,255,${0.6 + pulse * 0.4})`;
    c.beginPath();
    c.arc(H * 0.22, -H * 0.02, H * 0.035 + (aiming ? pulse * H * 0.02 : 0), 0, Math.PI * 2);
    c.fill();
    c.restore();
  } else if (showWeapon && weapon === "sword") {
    const swing = st === "aim" ? Math.sin(t * 9) * 0.9 : 0;
    c.save();
    c.translate(H * 0.2, shY + H * 0.1);
    c.rotate(-0.9 + swing);
    c.fillStyle = metal;
    c.fillRect(-1.2, -H * (0.5 + tier * 0.1), 2.4, H * (0.5 + tier * 0.1));
    c.fillStyle = "#5a3d24";
    c.fillRect(-3, -1, 6, 2);
    c.fillRect(-1, 0, 2, H * 0.12);
    c.restore();
  } else if ((showWeapon || (weapon === "lance" && armed && !h.child && !h.carry)) && weapon === "lance") {
    // a crystal-tipped staff, humming with light
    const aiming = st === "aim";
    c.save();
    c.translate(H * 0.2, shY + H * 0.12);
    c.rotate(aiming ? -1.25 : -0.25);
    c.strokeStyle = "#c8743f";
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(0, H * 0.25);
    c.lineTo(0, -H * 0.62);
    c.stroke();
    c.strokeStyle = "#e4e8ee";
    c.lineWidth = 0.8;
    for (let k = 0; k < 3; k++) {
      c.beginPath();
      c.moveTo(-1.5, -H * (0.1 + k * 0.15));
      c.lineTo(1.5, -H * (0.16 + k * 0.15));
      c.stroke();
    }
    const pulse = (Math.sin(t * 6) + 1) / 2;
    c.globalCompositeOperation = "lighter";
    const g = c.createRadialGradient(0, -H * 0.7, 0, 0, -H * 0.7, H * (0.35 + pulse * 0.15 + (aiming ? 0.2 : 0)));
    g.addColorStop(0, "rgba(200,250,255,0.95)");
    g.addColorStop(0.4, "rgba(110,220,255,0.55)");
    g.addColorStop(1, "rgba(110,220,255,0)");
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, -H * 0.7, H * 0.6, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = "source-over";
    c.fillStyle = "#bff6ff";
    c.beginPath();
    c.moveTo(0, -H * 0.86);
    c.lineTo(H * 0.07, -H * 0.7);
    c.lineTo(0, -H * 0.6);
    c.lineTo(-H * 0.07, -H * 0.7);
    c.closePath();
    c.fill();
    // little motes orbiting the crystal
    for (let k = 0; k < 3; k++) {
      const a = t * 4 + (k * Math.PI * 2) / 3;
      c.fillStyle = "rgba(220,250,255,0.9)";
      c.fillRect(Math.cos(a) * H * 0.18 - 0.6, -H * 0.7 + Math.sin(a) * H * 0.1 - 0.6, 1.2, 1.2);
    }
    c.restore();
  } else if (showWeapon && weapon === "club") {
    // a knobbly wooden club, swung overhand when fighting
    const swing = st === "aim" ? Math.sin(t * 8) * 0.9 : 0;
    c.save();
    c.translate(H * 0.2, shY + H * 0.12);
    c.rotate(-0.6 + swing);
    c.strokeStyle = "#3a2616";
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(0, H * 0.1);
    c.lineTo(0, -H * 0.42);
    c.stroke();
    c.strokeStyle = "#8a5d33";
    c.lineWidth = 1.6;
    c.stroke();
    c.fillStyle = "#3a2616";
    c.beginPath();
    c.ellipse(0, -H * 0.5, H * 0.11, H * 0.15, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#8a5d33";
    c.beginPath();
    c.ellipse(0, -H * 0.5, H * 0.085, H * 0.125, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#5e3f24";
    for (const [x, y] of [[-0.03, -0.55], [0.03, -0.47], [-0.02, -0.42]]) c.fillRect(H * x - 0.6, H * y - 0.6, 1.2, 1.2);
    c.restore();
  } else if (showWeapon && weapon === "axe") {
    const swing = st === "aim" ? Math.sin(t * 8) * 0.9 : 0;
    c.save();
    c.translate(H * 0.2, shY + H * 0.12);
    c.rotate(-0.7 + swing);
    c.strokeStyle = "#6b4a2a";
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(0, H * 0.1);
    c.lineTo(0, -H * (0.55 + tier * 0.08));
    c.stroke();
    c.fillStyle = metal;
    c.beginPath();
    c.moveTo(0, -H * (0.55 + tier * 0.08));
    c.quadraticCurveTo(H * (0.22 + tier * 0.04), -H * (0.5 + tier * 0.08), H * 0.04, -H * (0.32 + tier * 0.04));
    c.closePath();
    c.fill();
    c.restore();
  }
  if (st === "fish") {
    c.strokeStyle = "#8a6238";
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(H * 0.1, shY + H * 0.2);
    c.lineTo(H * 0.85, shY - H * 0.15);
    c.stroke();
    c.strokeStyle = "rgba(240,240,240,0.7)";
    c.lineWidth = 0.6;
    c.beginPath();
    c.moveTo(H * 0.85, shY - H * 0.15);
    c.lineTo(H * 0.95, H * 0.42 + Math.sin(t * 3) * 1.5);
    c.stroke();
  } else if (st === "cook") {
    c.strokeStyle = "#6b4a2a";
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(H * 0.3, shY + H * 0.12);
    c.lineTo(H * 0.9, shY + H * 0.3);
    c.stroke();
    c.fillStyle = "#b5523a";
    c.beginPath();
    c.ellipse(H * 0.8, shY + H * 0.28, H * 0.12, H * 0.07, 0.3, 0, Math.PI * 2);
    c.fill();
  } else if (st === "farm") {
    c.strokeStyle = "#7a5534";
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(H * 0.3, shY + H * 0.1);
    c.lineTo(H * 0.55, H * 0.4);
    c.stroke();
    c.fillStyle = "#8f8a82";
    c.fillRect(H * 0.5, H * 0.36, H * 0.16, H * 0.06);
  } else if (showWeapon && weapon === "spear") {
    c.strokeStyle = "#8a6238";
    c.lineWidth = 1.5;
    c.beginPath();
    if (st === "aim") {
      c.moveTo(-H * 0.2, shY);
      c.lineTo(H * 0.85, shY - H * 0.12);
    } else {
      c.moveTo(H * 0.15, H * 0.2);
      c.lineTo(H * 0.3, -H * 0.95);
    }
    c.stroke();
    c.fillStyle = metal;
    c.beginPath();
    if (st === "aim") {
      c.moveTo(H * 0.85, shY - H * 0.17);
      c.lineTo(H * 1.02, shY - H * 0.14);
      c.lineTo(H * 0.85, shY - H * 0.07);
    } else {
      c.moveTo(H * 0.27, -H * 0.95);
      c.lineTo(H * 0.32, -H * 1.12);
      c.lineTo(H * 0.35, -H * 0.93);
    }
    c.fill();
  } else if (showWeapon && weapon === "bow") {
    const x = st === "aim" ? H * 0.42 : H * 0.18;
    c.strokeStyle = "#7a4f2a";
    c.lineWidth = 1.6;
    c.beginPath();
    c.arc(x - H * 0.18, shY + 1, H * 0.34, -1.1, 1.1);
    c.stroke();
    c.strokeStyle = "rgba(240,235,220,0.9)";
    c.lineWidth = 0.6;
    c.beginPath();
    const pull = st === "aim" ? H * 0.12 : 0;
    c.moveTo(x - H * 0.18 + Math.cos(-1.1) * H * 0.34, shY + 1 + Math.sin(-1.1) * H * 0.34);
    c.lineTo(x - H * 0.18 - pull, shY + 1);
    c.lineTo(x - H * 0.18 + Math.cos(1.1) * H * 0.34, shY + 1 + Math.sin(1.1) * H * 0.34);
    c.stroke();
    if (st === "aim") {
      c.strokeStyle = "#5a3d24";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x - H * 0.18 - pull, shY + 1);
      c.lineTo(x + H * 0.3, shY + 1);
      c.stroke();
    }
  } else if (showWeapon && weapon === "crossbow") {
    const x = st === "aim" ? H * 0.3 : H * 0.05;
    const y = st === "aim" ? shY + 2 : shY + H * 0.25;
    c.fillStyle = "#6b4a2a";
    c.fillRect(x - H * 0.15, y - 1.5, H * 0.62, 3);
    c.strokeStyle = "#3d2b1c";
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(x + H * 0.36, y - H * 0.22);
    c.quadraticCurveTo(x + H * 0.28, y, x + H * 0.36, y + H * 0.22);
    c.stroke();
    c.fillStyle = "#9aa3ad";
    c.fillRect(x + H * 0.44, y - 1, H * 0.12, 2);
  }

  // head: big and round like the cave-people artwork, seen three-quarters on. Hair, beard, hood, headband
  // and helmet all scale with it, growing upward from the chin.
  const headY = -H * 0.52 + (st === "lookUp" || st === "stargaze" ? -H * 0.02 : 0);
  const hk = h.child ? 1.14 : 1.22;
  const headXf = () => {
    c.translate(0, headY + H * 0.15);
    c.scale(hk, hk);
    c.translate(0, -(headY + H * 0.15));
  };
  const woman = !h.child && FEMALE_NAMES.has(h.name);
  const man = !h.child && !woman;
  const hooded = !!outfit?.hood;
  const hair = artHair(h.hair);
  const hairDark = shade(hair, -0.3);
  const hairLight = shade(hair, 0.24);
  c.save();
  headXf();
  c.lineJoin = "round";
  c.lineCap = "round";
  if (!hooded) {
    // the hair behind the head: a dark mass down the neck (long down the back for the women)
    c.fillStyle = hairDark;
    c.strokeStyle = INK;
    c.lineWidth = 0.8;
    c.beginPath();
    if (woman) {
      c.ellipse(-H * 0.13, headY + H * 0.14, H * 0.12, H * 0.25, 0.2, 0, Math.PI * 2);
      c.moveTo(-H * 0.1, headY + H * 0.34);
      c.arc(-H * 0.17, headY + H * 0.34, H * 0.07, 0, Math.PI * 2);
    } else c.ellipse(-H * 0.085, headY + H * 0.03, H * 0.15, H * 0.17, 0.2, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  // the face
  c.fillStyle = skin;
  c.beginPath();
  c.ellipse(H * 0.012, headY, H * 0.155, H * 0.15, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 0.9;
  c.stroke();
  if (Q.shading) {
    // shade under the jaw + at the back of the head, a soft light on the brow
    c.fillStyle = "rgba(120,44,20,0.18)";
    c.beginPath();
    c.arc(H * 0.012, headY, H * 0.146, Math.PI * 0.12, Math.PI * 1.02);
    c.quadraticCurveTo(-H * 0.02, headY + H * 0.07, H * 0.15, headY + H * 0.05);
    c.fill();
    c.fillStyle = "rgba(255,240,214,0.22)";
    c.beginPath();
    c.ellipse(H * 0.05, headY - H * 0.07, H * 0.075, H * 0.045, -0.3, 0, Math.PI * 2);
    c.fill();
  }
  if (man) {
    // a great bushy beard right round the jaw, scalloped along the bottom
    c.fillStyle = shade(hair, 0.04);
    c.beginPath();
    c.moveTo(-H * 0.135, headY - H * 0.005);
    c.quadraticCurveTo(-H * 0.17, headY + H * 0.13, -H * 0.085, headY + H * 0.2);
    c.quadraticCurveTo(-H * 0.045, headY + H * 0.255, H * 0.015, headY + H * 0.215);
    c.quadraticCurveTo(H * 0.06, headY + H * 0.265, H * 0.11, headY + H * 0.2);
    c.quadraticCurveTo(H * 0.185, headY + H * 0.16, H * 0.17, headY + H * 0.055);
    c.quadraticCurveTo(H * 0.1, headY + H * 0.09, H * 0.03, headY + H * 0.055);
    c.quadraticCurveTo(-H * 0.06, headY + H * 0.045, -H * 0.135, headY - H * 0.005);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 0.8;
    c.stroke();
    c.strokeStyle = hairLight;
    c.lineWidth = Math.max(0.5, H * 0.015);
    c.beginPath();
    c.moveTo(-H * 0.085, headY + H * 0.09);
    c.quadraticCurveTo(-H * 0.075, headY + H * 0.15, -H * 0.045, headY + H * 0.195);
    c.moveTo(-H * 0.005, headY + H * 0.13);
    c.quadraticCurveTo(H * 0.005, headY + H * 0.17, H * 0.03, headY + H * 0.2);
    c.moveTo(H * 0.115, headY + H * 0.14);
    c.quadraticCurveTo(H * 0.125, headY + H * 0.165, H * 0.105, headY + H * 0.185);
    c.stroke();
  }
  if (outfit?.hood) {
    // hood up: hide over the hair, trimmed edge round the face
    c.fillStyle = outfit.color;
    c.beginPath();
    c.arc(-H * 0.03, headY - H * 0.02, H * 0.19, Math.PI * 0.78, Math.PI * 2.12);
    c.lineTo(-H * 0.2, headY + H * 0.16);
    c.closePath();
    c.fill();
    c.strokeStyle = outfit.trim;
    c.lineWidth = H * 0.05;
    c.beginPath();
    c.arc(H * 0.02, headY + H * 0.01, H * 0.15, Math.PI * 1.15, Math.PI * 1.95);
    c.stroke();
    if (outfit.id === "raincloak") {
      c.strokeStyle = "rgba(255,255,255,0.35)";
      c.lineWidth = 1;
      c.beginPath();
      c.arc(-H * 0.05, headY - H * 0.05, H * 0.13, Math.PI * 1.1, Math.PI * 1.45);
      c.stroke();
    }
  } else {
    c.fillStyle = hair;
    const hx = -H * 0.02;
    const hy = headY - H * 0.03;
    if (h.child || woman) {
      // a big mop of curls (piled high for the women, with a bone to tie it)
      const curls: [number, number, number][] = h.child
        ? [[-0.15, -0.1, 0.075], [-0.07, -0.18, 0.08], [0.03, -0.2, 0.075], [0.11, -0.15, 0.065], [-0.19, 0.0, 0.065], [0.15, -0.09, 0.045]]
        : [[-0.18, -0.06, 0.085], [-0.13, -0.18, 0.09], [-0.02, -0.235, 0.095], [0.09, -0.19, 0.08], [0.155, -0.11, 0.055], [-0.22, 0.06, 0.075], [-0.19, 0.17, 0.07], [-0.07, -0.33, 0.085]];
      c.beginPath();
      c.arc(hx, hy - H * 0.01, H * 0.165, Math.PI * 0.9, Math.PI * 2.05);
      for (const [cx, cy, r] of curls) {
        c.moveTo(H * cx + H * r, headY + H * cy);
        c.arc(H * cx, headY + H * cy, H * r, 0, Math.PI * 2);
      }
      c.fill();
      // each curl catches a little light on top and falls into shade underneath
      c.strokeStyle = "rgba(43,28,18,0.5)";
      c.lineWidth = 0.7;
      c.beginPath();
      for (const [cx, cy, r] of curls) {
        c.moveTo(H * cx + H * r * Math.cos(0.2), headY + H * cy + H * r * Math.sin(0.2));
        c.arc(H * cx, headY + H * cy, H * r, 0.2, Math.PI * 0.95);
      }
      c.stroke();
      c.strokeStyle = hairLight;
      c.lineWidth = Math.max(0.5, H * 0.016);
      c.beginPath();
      for (const [cx, cy, r] of curls) {
        c.moveTo(H * cx + H * r * 0.6 * Math.cos(Math.PI * 1.15), headY + H * cy + H * r * 0.6 * Math.sin(Math.PI * 1.15));
        c.arc(H * cx, headY + H * cy, H * r * 0.6, Math.PI * 1.15, Math.PI * 1.6);
      }
      c.stroke();
    } else {
      // a wild mane: tufts sticking out all the way round, from the nape over the crown to the brow
      const N = 11;
      c.beginPath();
      for (let i = 0; i <= N; i++) {
        const a = ((150 + (195 * i) / N) * Math.PI) / 180;
        const r = (i % 2 ? 0.195 : 0.262 + (((h.id * 7 + i * 13) % 10) / 10) * 0.045) * H;
        const px = hx + Math.cos(a) * r;
        const py = hy + Math.sin(a) * r * 0.95;
        if (i) c.lineTo(px, py);
        else c.moveTo(px, py);
      }
      c.lineTo(H * 0.14, headY - H * 0.075);
      c.quadraticCurveTo(H * 0.02, headY - H * 0.175, -H * 0.09, headY - H * 0.06);
      c.lineTo(-H * 0.135, headY + H * 0.01);
      c.closePath();
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 0.8;
      c.stroke();
      // strands catching the light along the tufts
      c.strokeStyle = hairLight;
      c.lineWidth = Math.max(0.5, H * 0.017);
      c.beginPath();
      for (let i = 2; i < N; i += 2) {
        const a = ((150 + (195 * i) / N) * Math.PI) / 180;
        c.moveTo(hx + Math.cos(a) * H * 0.13, hy + Math.sin(a) * H * 0.125);
        c.lineTo(hx + Math.cos(a - 0.08) * H * 0.215, hy + Math.sin(a - 0.08) * H * 0.205);
      }
      c.stroke();
    }
    // an ear peeping out of the hair
    c.fillStyle = skin;
    c.strokeStyle = INK;
    c.lineWidth = 0.7;
    c.beginPath();
    c.ellipse(-H * 0.105, headY + H * 0.025, H * 0.038, H * 0.048, -0.15, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = skinDark;
    c.beginPath();
    c.ellipse(-H * 0.1, headY + H * 0.03, H * 0.016, H * 0.024, -0.15, 0, Math.PI * 2);
    c.fill();
    if ((woman || h.id % 3 === 0) && !helmet) {
      // a bone tied in the hair
      c.fillStyle = "#f6efe0";
      c.strokeStyle = "rgba(60,40,20,0.6)";
      c.lineWidth = 0.5;
      const bx = woman ? -H * 0.07 : -H * 0.05;
      const by = headY - (woman ? H * 0.255 : H * 0.2);
      c.save();
      c.translate(bx, by);
      c.rotate(-0.25);
      c.beginPath();
      c.roundRect(-H * 0.085, -H * 0.017, H * 0.17, H * 0.034, H * 0.012);
      for (const ex of [-1, 1]) {
        c.moveTo(ex * H * 0.09 + H * 0.026, -H * 0.018);
        c.arc(ex * H * 0.09, -H * 0.018, H * 0.026, 0, Math.PI * 2);
        c.moveTo(ex * H * 0.09 + H * 0.026, H * 0.018);
        c.arc(ex * H * 0.09, H * 0.018, H * 0.026, 0, Math.PI * 2);
      }
      c.fill();
      c.stroke();
      c.restore();
    }
  }
  if (garb > 0 && !helmet && !outfit?.hood) {
    // a headband: plain cloth → studded leather → a gold circlet
    c.strokeStyle = garb >= 3 ? "#e8c45a" : garb >= 2 ? "#6b4428" : "#c0392b";
    c.lineWidth = H * (garb >= 3 ? 0.04 : 0.055);
    c.beginPath();
    c.arc(-H * 0.01, headY + H * 0.02, H * 0.155, Math.PI * 1.08, Math.PI * 1.9);
    c.stroke();
    if (garb >= 2) {
      c.fillStyle = garb >= 3 ? "#7fe0ff" : "#c9ccd1";
      c.beginPath();
      c.arc(H * 0.02, headY - H * 0.135, H * 0.03, 0, Math.PI * 2);
      c.fill();
    }
  }
  {
    // the face: two big bright eyes, heavy brows, a round nose and a wide toothy grin
    const up = st === "lookUp" || st === "stargaze";
    const ey = headY + (up ? -H * 0.05 : -H * 0.012);
    const scared = st === "flee" || st === "tossed";
    const asleep = st === "sleep";
    // they blink now and then (everyone on their own beat)
    const blink = asleep || st === "down" || ((t * 0.9 + h.id * 0.37) % 3.7 < 0.11 && !scared);
    const eyes: [number, number, number][] = [[0.034, 0.036, 0.048], [0.106, 0.04, 0.052]];
    if (blink) {
      c.strokeStyle = "#1d1813";
      c.lineWidth = H * 0.02;
      c.beginPath();
      for (const [ex, rx] of eyes) {
        c.moveTo(H * (ex - rx), ey + H * 0.005);
        c.quadraticCurveTo(H * ex, ey + H * 0.03, H * (ex + rx), ey + H * 0.005);
      }
      c.stroke();
    } else {
      for (const [ex, rx, ry] of eyes) {
        c.fillStyle = "#fffdf6";
        c.strokeStyle = INK;
        c.lineWidth = 0.55;
        c.beginPath();
        c.ellipse(H * ex, ey, H * rx, H * ry, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = "#1d1813";
        c.beginPath();
        c.arc(H * (ex + 0.011), ey + (up ? -H * 0.012 : H * 0.006), H * (scared ? 0.014 : 0.023), 0, Math.PI * 2);
        c.fill();
        // a glint of light in the eye
        c.fillStyle = "#ffffff";
        c.beginPath();
        c.arc(H * (ex + 0.019), ey - H * 0.008, H * 0.008, 0, Math.PI * 2);
        c.fill();
      }
    }
    // brows (shooting up in a fright)
    const lift = scared ? H * 0.025 : 0;
    c.strokeStyle = hairDark;
    c.lineWidth = H * 0.03;
    c.beginPath();
    c.moveTo(H * 0.0, ey - H * 0.068 - lift);
    c.lineTo(H * 0.062, ey - H * 0.082 - lift * 1.4);
    c.moveTo(H * 0.084, ey - H * 0.086 - lift * 1.4);
    c.lineTo(H * 0.148, ey - H * 0.068 - lift);
    c.stroke();
    // the nose: big, round and a little ruddy
    c.fillStyle = blendHex(skin, "#e2733f", 0.32);
    c.strokeStyle = INK;
    c.lineWidth = 0.6;
    c.beginPath();
    c.arc(H * 0.158, headY + H * 0.032, H * 0.046, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = "rgba(255,246,230,0.55)";
    c.beginPath();
    c.arc(H * 0.168, headY + H * 0.018, H * 0.013, 0, Math.PI * 2);
    c.fill();
    if (!man && !hooded) {
      // rosy cheeks
      c.fillStyle = "rgba(226,96,70,0.26)";
      c.beginPath();
      c.ellipse(H * 0.055, headY + H * 0.06, H * 0.035, H * 0.022, 0, 0, Math.PI * 2);
      c.fill();
    }
    if (man) {
      // the moustache, sweeping out from under the nose
      c.fillStyle = shade(hair, 0.04);
      c.strokeStyle = INK;
      c.lineWidth = 0.6;
      c.beginPath();
      c.ellipse(H * 0.082, headY + H * 0.076, H * 0.064, H * 0.03, 0.2, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.beginPath();
      c.ellipse(H * 0.15, headY + H * 0.074, H * 0.04, H * 0.026, -0.25, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    const my = headY + (man ? H * 0.012 : 0);
    if (scared) {
      c.fillStyle = "#4a1d1d";
      c.beginPath();
      c.ellipse(H * 0.1, my + H * 0.115, H * 0.034, H * 0.045, 0, 0, Math.PI * 2);
      c.fill();
    } else if (asleep || st === "down") {
      c.strokeStyle = "#4a1d1d";
      c.lineWidth = H * 0.018;
      c.beginPath();
      c.moveTo(H * 0.07, my + H * 0.105);
      c.lineTo(H * 0.12, my + H * 0.105);
      c.stroke();
    } else {
      // a wide open grin, a row of white teeth along the top
      c.fillStyle = "#5a1c16";
      c.strokeStyle = INK;
      c.lineWidth = 0.55;
      c.beginPath();
      c.moveTo(H * 0.038, my + H * 0.09);
      c.quadraticCurveTo(H * 0.095, my + H * 0.18, H * 0.152, my + H * 0.086);
      c.quadraticCurveTo(H * 0.095, my + H * 0.104, H * 0.038, my + H * 0.09);
      c.fill();
      c.stroke();
      c.fillStyle = "#fffaf0";
      c.beginPath();
      c.moveTo(H * 0.052, my + H * 0.097);
      c.quadraticCurveTo(H * 0.095, my + H * 0.112, H * 0.14, my + H * 0.093);
      c.quadraticCurveTo(H * 0.125, my + H * 0.122, H * 0.095, my + H * 0.127);
      c.quadraticCurveTo(H * 0.068, my + H * 0.124, H * 0.052, my + H * 0.097);
      c.fill();
    }
  }
  c.restore();
  // a tooth necklace for the women (the men wear their tooth on the belt)
  if (woman && st !== "sleep" && st !== "down" && st !== "rest") {
    c.strokeStyle = ROPE_DARK;
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(-H * 0.09, headY + H * 0.16);
    c.quadraticCurveTo(0, headY + H * 0.22, H * 0.1, headY + H * 0.16);
    c.stroke();
    c.fillStyle = "#f4ead2";
    for (let k = -1; k <= 1; k++) {
      c.beginPath();
      c.moveTo(k * H * 0.06 - H * 0.02, headY + H * 0.185);
      c.lineTo(k * H * 0.06 + H * 0.02, headY + H * 0.185);
      c.lineTo(k * H * 0.06, headY + H * 0.245);
      c.closePath();
      c.fill();
    }
  }
  if (helmet && !h.child && st !== "sleep" && st !== "down" && st !== "rest") {
    // a domed metal helmet with a rim + nose guard
    c.save();
    headXf();
    c.fillStyle = helmet.color;
    c.beginPath();
    c.arc(-H * 0.01, headY - H * 0.02, H * 0.165, Math.PI * 1.02, Math.PI * 1.98);
    c.closePath();
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 0.7;
    c.stroke();
    c.fillStyle = helmet.trim;
    c.fillRect(-H * 0.2, headY - H * 0.035, H * 0.38, H * 0.045);
    c.fillRect(H * 0.08, headY - H * 0.03, H * 0.035, H * 0.11);
    c.fillStyle = "rgba(255,255,255,0.45)";
    c.fillRect(-H * 0.09, headY - H * 0.14, H * 0.06, H * 0.03);
    if (helmet.glow) {
      c.globalCompositeOperation = "lighter";
      const g = c.createRadialGradient(0, headY - H * 0.1, 0, 0, headY - H * 0.1, H * 0.4);
      g.addColorStop(0, `rgba(140,235,255,${0.45 + Math.sin(t * 4) * 0.15})`);
      g.addColorStop(1, "rgba(140,235,255,0)");
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, headY - H * 0.1, H * 0.4, 0, Math.PI * 2);
      c.fill();
      c.globalCompositeOperation = "source-over";
      c.fillStyle = "#e9fdff";
      c.beginPath();
      c.moveTo(0, headY - H * 0.3);
      c.lineTo(H * 0.05, headY - H * 0.2);
      c.lineTo(0, headY - H * 0.16);
      c.lineTo(-H * 0.05, headY - H * 0.2);
      c.closePath();
      c.fill();
    }
    c.restore();
  }
  if (h.carry) drawResource(c, h.carry, 0, headY - H * 0.46, H * 0.5);
  c.restore();
  c.restore();
}

/** The tribe's everyday clothes getting better as it learns (torso space, origin at the hip). */
function drawGarb(c: CanvasRenderingContext2D, H: number, garb: GarbLevel, child: boolean) {
  if (garb >= 3) {
    // dyed cloth tunic with a gold-trimmed hem + a cape behind
    c.fillStyle = "#1f6f78";
    c.beginPath();
    c.moveTo(-H * 0.2, -H * 0.42);
    c.lineTo(-H * 0.3, H * 0.12);
    c.lineTo(-H * 0.14, H * 0.1);
    c.lineTo(-H * 0.12, -H * 0.38);
    c.closePath();
    c.fill();
    c.fillStyle = "#2a8f8a";
    c.beginPath();
    c.moveTo(-H * 0.17, -H * 0.41);
    c.lineTo(H * 0.17, -H * 0.41);
    c.lineTo(H * 0.21, H * 0.07);
    c.lineTo(-H * 0.21, H * 0.07);
    c.closePath();
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 0.9;
    c.stroke();
    c.fillStyle = "#e8c45a";
    c.fillRect(-H * 0.21, H * 0.03, H * 0.42, H * 0.045);
    c.beginPath();
    c.moveTo(-H * 0.05, -H * 0.41);
    c.lineTo(0, -H * 0.3);
    c.lineTo(H * 0.05, -H * 0.41);
    c.closePath();
    c.fill();
  } else if (garb >= 2) {
    // a laced leather jerkin with metal studs over the furs
    c.fillStyle = "#7a4f2c";
    c.beginPath();
    c.moveTo(-H * 0.16, -H * 0.4);
    c.lineTo(H * 0.16, -H * 0.4);
    c.lineTo(H * 0.18, -H * 0.06);
    c.lineTo(-H * 0.18, -H * 0.06);
    c.closePath();
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 0.9;
    c.stroke();
    c.fillStyle = "#c9ccd1";
    for (const [sx, sy] of [[-0.1, -0.33], [0.1, -0.33], [-0.1, -0.2], [0.1, -0.2], [0, -0.26]] as [number, number][]) {
      c.beginPath();
      c.arc(H * sx, H * sy, H * 0.022, 0, Math.PI * 2);
      c.fill();
    }
    c.strokeStyle = "#d9b98a";
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(0, -H * 0.39);
    c.lineTo(0, -H * 0.08);
    c.stroke();
  }
  if (garb >= 1) {
    // a rope belt with a pouch, and (grown-ups) a fur strap over the shoulder
    c.strokeStyle = "#b08a5a";
    c.lineWidth = H * 0.045;
    c.beginPath();
    c.moveTo(-H * 0.2, -H * 0.02);
    c.lineTo(H * 0.2, -H * 0.04);
    c.stroke();
    c.fillStyle = garb >= 2 ? "#c79a3b" : "#8a6238";
    c.fillRect(-H * 0.035, -H * 0.06, H * 0.07, H * 0.06);
    c.fillStyle = "#6b4a2a";
    c.beginPath();
    c.ellipse(-H * 0.15, H * 0.03, H * 0.06, H * 0.075, 0, 0, Math.PI * 2);
    c.fill();
    if (!child && garb < 3) {
      c.strokeStyle = shade("#8a6238", -0.1);
      c.lineWidth = H * 0.06;
      c.beginPath();
      c.moveTo(-H * 0.14, -H * 0.4);
      c.lineTo(H * 0.16, -H * 0.06);
      c.stroke();
    }
  }
}

/** Cloaks, tunics + furs drawn over the body (torso space, origin at the hip). */
function drawOutfit(c: CanvasRenderingContext2D, H: number, o: OutfitLook, t: number, wet: number, moving: boolean) {
  const sway = moving ? Math.sin(t * 9) * H * 0.03 : 0;
  if (o.id === "dragonMail") {
    // dragon-slayer armour: overlapping red clay-baked scales, a gold-trimmed belt, bone spikes on the shoulders
    c.fillStyle = o.color;
    c.beginPath();
    c.moveTo(-H * 0.19, -H * 0.42);
    c.lineTo(H * 0.19, -H * 0.42);
    c.lineTo(H * 0.21, H * 0.06);
    c.lineTo(-H * 0.21, H * 0.06);
    c.closePath();
    c.fill();
    c.fillStyle = "rgba(0,0,0,0.18)";
    for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.arc(-H * 0.14 + i * H * 0.095 + (r % 2) * H * 0.045, -H * 0.34 + r * H * 0.1, H * 0.045, 0, Math.PI);
      c.fill();
    }
    c.fillStyle = o.trim;
    c.fillRect(-H * 0.21, -H * 0.02, H * 0.42, H * 0.05);
    c.fillStyle = "#efe6cf";
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * H * 0.12, -H * 0.42);
      c.lineTo(s * H * 0.3, -H * 0.56);
      c.lineTo(s * H * 0.2, -H * 0.36);
      c.closePath();
      c.fill();
    }
    // a short scale cape flaps behind
    c.fillStyle = "#5e1d16";
    c.beginPath();
    c.moveTo(-H * 0.18, -H * 0.4);
    c.quadraticCurveTo(-H * 0.34 - sway, -H * 0.1, -H * 0.28 - sway, H * 0.08);
    c.lineTo(-H * 0.16, H * 0.02);
    c.closePath();
    c.fill();
    return;
  }
  if (o.id === "runnerKit") {
    // light green leathers, a cross strap and a big padded egg satchel on the hip
    c.fillStyle = o.color;
    c.beginPath();
    c.moveTo(-H * 0.15, -H * 0.4);
    c.lineTo(H * 0.15, -H * 0.4);
    c.lineTo(H * 0.17, H * 0.02);
    c.lineTo(-H * 0.17, H * 0.02);
    c.closePath();
    c.fill();
    c.strokeStyle = "#5e3f24";
    c.lineWidth = H * 0.05;
    c.beginPath();
    c.moveTo(H * 0.12, -H * 0.4);
    c.lineTo(-H * 0.14, -H * 0.02);
    c.stroke();
    c.fillStyle = "#8a6238";
    c.beginPath();
    c.ellipse(-H * 0.2 - sway * 0.5, -H * 0.02, H * 0.13, H * 0.1, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = o.trim;
    c.beginPath();
    c.ellipse(-H * 0.2 - sway * 0.5, -H * 0.05, H * 0.1, H * 0.04, 0, 0, Math.PI * 2);
    c.fill();
    // speed stripes on the leggings
    c.strokeStyle = "rgba(255,255,255,0.5)";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-H * 0.1, -H * 0.3);
    c.lineTo(H * 0.08, -H * 0.24);
    c.stroke();
    return;
  }
  if (o.id === "tunic") {
    c.fillStyle = o.color;
    c.beginPath();
    c.moveTo(-H * 0.17, -H * 0.4);
    c.lineTo(H * 0.17, -H * 0.4);
    c.lineTo(H * 0.2, H * 0.04);
    c.lineTo(-H * 0.2, H * 0.04);
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(40,25,15,0.55)";
    c.lineWidth = 0.7;
    c.stroke();
    // stitched seam + bone toggles + a shoulder pad
    c.setLineDash([1.5, 1.5]);
    c.beginPath();
    c.moveTo(0, -H * 0.38);
    c.lineTo(0, H * 0.02);
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = o.trim;
    for (const y of [-0.3, -0.18, -0.06]) {
      c.beginPath();
      c.ellipse(H * 0.04, H * y, H * 0.035, H * 0.015, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = shade(o.color, -0.2);
    c.beginPath();
    c.ellipse(H * 0.12, -H * 0.38, H * 0.09, H * 0.05, 0.3, 0, Math.PI * 2);
    c.fill();
    return;
  }
  // cloaks + furs: hang from the shoulders down the back
  const len = o.winter ? 0.5 : 0.55;
  c.fillStyle = o.color;
  c.beginPath();
  c.moveTo(-H * 0.18, -H * 0.42);
  c.quadraticCurveTo(-H * 0.36 - sway, -H * 0.05, -H * 0.3 - sway, H * len - H * 0.45);
  c.lineTo(H * 0.04 - sway, H * len - H * 0.42);
  c.quadraticCurveTo(-H * 0.02, -H * 0.1, H * 0.1, -H * 0.42);
  c.closePath();
  c.fill();
  c.strokeStyle = "rgba(30,20,12,0.5)";
  c.lineWidth = 0.7;
  c.stroke();
  // ragged hem
  c.fillStyle = shade(o.color, -0.18);
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.moveTo(-H * 0.3 + i * H * 0.085 - sway, H * len - H * 0.45 + (i % 2) * 1.5);
    c.lineTo(-H * 0.26 + i * H * 0.085 - sway, H * len - H * 0.38);
    c.lineTo(-H * 0.22 + i * H * 0.085 - sway, H * len - H * 0.45);
    c.fill();
  }
  if (o.winter) {
    if (o.winter >= 3) {
      // reinforced: bone (or iron) plates on the shoulders
      c.fillStyle = o.winter >= 4 ? "#9aa3ad" : "#e9e0c8";
      for (const x of [-0.14, 0.1]) {
        c.beginPath();
        c.ellipse(H * x, -H * 0.36, H * 0.08, H * 0.045, x < 0 ? -0.3 : 0.3, 0, Math.PI * 2);
        c.fill();
      }
    }
    // fluffy collar + cuffs
    c.fillStyle = o.trim;
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      c.arc(-H * 0.16 + i * H * 0.08, -H * 0.42 + Math.abs(i - 2) * 0.6, H * 0.055, 0, Math.PI * 2);
      c.fill();
    }
    c.beginPath();
    c.ellipse(-H * 0.04, H * 0.04, H * 0.21, H * 0.05, 0, 0, Math.PI * 2);
    c.fill();
  } else {
    // bone clasp at the throat
    c.fillStyle = "#efe6cf";
    c.beginPath();
    c.ellipse(H * 0.06, -H * 0.4, H * 0.045, H * 0.02, -0.4, 0, Math.PI * 2);
    c.fill();
  }
  if (o.id === "raincloak") {
    // tarred hide shines; rain beads roll off
    c.strokeStyle = "rgba(255,255,255,0.32)";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-H * 0.2, -H * 0.36);
    c.quadraticCurveTo(-H * 0.3, -H * 0.1, -H * 0.27, H * 0.02);
    c.stroke();
    if (wet > 0.2) {
      c.fillStyle = "rgba(200,225,255,0.9)";
      for (let i = 0; i < 3; i++) {
        const k = (t * 1.6 + i / 3) % 1;
        c.beginPath();
        c.arc(-H * 0.28 + i * H * 0.1, -H * 0.3 + k * H * 0.4, 1, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
}

export function drawResource(c: CanvasRenderingContext2D, r: string, x: number, y: number, s: number) {
  c.save();
  c.translate(x, y);
  switch (r) {
    case "stick":
      c.strokeStyle = "#7a5534";
      c.lineWidth = s * 0.18;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(-s * 0.7, s * 0.1);
      c.lineTo(s * 0.7, -s * 0.15);
      c.moveTo(-s * 0.6, -s * 0.15);
      c.lineTo(s * 0.6, s * 0.15);
      c.stroke();
      break;
    case "wood":
      c.fillStyle = "#8a5f38";
      c.fillRect(-s * 0.8, -s * 0.25, s * 1.6, s * 0.5);
      c.fillStyle = "#d2a56e";
      c.beginPath();
      c.ellipse(s * 0.8, 0, s * 0.12, s * 0.25, 0, 0, Math.PI * 2);
      c.fill();
      break;
    case "stone":
      c.fillStyle = "#8f8a82";
      c.beginPath();
      c.ellipse(0, 0, s * 0.4, s * 0.3, 0.3, 0, Math.PI * 2);
      c.fill();
      break;
    case "grass":
    case "leaves":
      c.strokeStyle = r === "grass" ? "#b8c46a" : "#4f8a3a";
      c.lineWidth = s * 0.12;
      for (let i = 0; i < 5; i++) {
        c.beginPath();
        c.moveTo((i - 2) * s * 0.12, s * 0.2);
        c.lineTo((i - 2) * s * 0.22, -s * 0.4);
        c.stroke();
      }
      break;
    case "fish":
      drawFish(c, 0, 0, s * 0.9, "#7aa3c4");
      break;
    case "berries":
      c.fillStyle = "#7b3fa0";
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.arc((i - 1.5) * s * 0.18, (i % 2) * s * 0.15, s * 0.14, 0, Math.PI * 2);
        c.fill();
      }
      break;
    case "hide":
      drawHideGlyph(c, s);
      break;
    case "bone":
      drawBoneGlyph(c, s);
      break;
    case "tooth":
      c.fillStyle = "#f3ecd8";
      c.beginPath();
      c.moveTo(-s * 0.18, -s * 0.12);
      c.quadraticCurveTo(0, -s * 0.2, s * 0.18, -s * 0.12);
      c.lineTo(s * 0.04, s * 0.3);
      c.closePath();
      c.fill();
      c.strokeStyle = "rgba(60,50,40,0.5)";
      c.lineWidth = 0.6;
      c.stroke();
      break;
    case "meat":
      c.fillStyle = "#c8584a";
      c.beginPath();
      c.ellipse(0, 0, s * 0.3, s * 0.2, 0.3, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#efe6cf";
      c.beginPath();
      c.arc(s * 0.3, -s * 0.12, s * 0.07, 0, Math.PI * 2);
      c.fill();
      break;
  }
  c.restore();
}

/** A stretched pelt (hide icon). */
export function drawHideGlyph(c: CanvasRenderingContext2D, s: number) {
  c.fillStyle = "#9b6b43";
  c.beginPath();
  c.moveTo(-s * 0.32, -s * 0.22);
  c.quadraticCurveTo(-s * 0.1, -s * 0.12, 0, -s * 0.3);
  c.quadraticCurveTo(s * 0.1, -s * 0.12, s * 0.32, -s * 0.22);
  c.quadraticCurveTo(s * 0.22, 0, s * 0.34, s * 0.24);
  c.quadraticCurveTo(0, s * 0.14, -s * 0.34, s * 0.24);
  c.quadraticCurveTo(-s * 0.22, 0, -s * 0.32, -s * 0.22);
  c.fill();
  c.strokeStyle = "rgba(50,30,15,0.6)";
  c.lineWidth = Math.max(0.6, s * 0.04);
  c.stroke();
  c.fillStyle = "rgba(60,38,20,0.45)";
  c.beginPath();
  c.arc(-s * 0.08, -s * 0.02, s * 0.06, 0, Math.PI * 2);
  c.arc(s * 0.1, s * 0.06, s * 0.05, 0, Math.PI * 2);
  c.fill();
}

/** A cartoon bone. */
export function drawBoneGlyph(c: CanvasRenderingContext2D, s: number) {
  c.strokeStyle = "#efe6cf";
  c.lineWidth = s * 0.14;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(-s * 0.26, s * 0.12);
  c.lineTo(s * 0.26, -s * 0.12);
  c.stroke();
  c.fillStyle = "#efe6cf";
  for (const [x, y] of [
    [-0.3, 0.06],
    [-0.22, 0.2],
    [0.3, -0.06],
    [0.22, -0.2],
  ]) {
    c.beginPath();
    c.arc(s * x, s * y, s * 0.1, 0, Math.PI * 2);
    c.fill();
  }
}

export function drawFish(c: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, s * 0.5, s * 0.22, 0, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.moveTo(x - s * 0.45, y);
  c.lineTo(x - s * 0.75, y - s * 0.2);
  c.lineTo(x - s * 0.75, y + s * 0.2);
  c.closePath();
  c.fill();
  c.fillStyle = "#1d1813";
  c.beginPath();
  c.arc(x + s * 0.3, y - s * 0.04, s * 0.05, 0, Math.PI * 2);
  c.fill();
}

/* ------------------------------- items ------------------------------- */

export function drawItem(c: CanvasRenderingContext2D, it: Item, t: number) {
  const s = it.kind === "meat" ? 10 + Math.min(3, it.amount) * 3 : 9;
  const bob = it.z;
  c.save();
  c.translate(0, -bob);
  switch (it.kind) {
    case "meat":
      c.strokeStyle = "#f3ead2";
      c.lineWidth = s * 0.28;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(s * 0.2, -s * 0.3);
      c.lineTo(s * 0.8, -s * 0.6);
      c.stroke();
      c.fillStyle = "#f3ead2";
      c.beginPath();
      c.arc(s * 0.85, -s * 0.72, s * 0.14, 0, Math.PI * 2);
      c.arc(s * 0.95, -s * 0.55, s * 0.14, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#b5523a";
      c.beginPath();
      c.ellipse(0, -s * 0.25, s * 0.55 * Math.max(0.4, Math.min(1, it.amount)), s * 0.35, -0.4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#d9785a";
      c.beginPath();
      c.ellipse(-s * 0.1, -s * 0.35, s * 0.25, s * 0.12, -0.4, 0, Math.PI * 2);
      c.fill();
      break;
    case "fish":
      drawFish(c, 0, -4, 14, "#7aa3c4");
      break;
    case "fruit":
      c.fillStyle = "#e2462d";
      c.beginPath();
      c.arc(0, -4, 4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#4f8a3a";
      c.beginPath();
      c.ellipse(2, -8.5, 2.5, 1.2, -0.5, 0, Math.PI * 2);
      c.fill();
      break;
    case "berries":
      drawResource(c, "berries", 0, -4, 12);
      break;
    case "poop": {
      const k = Math.min(1.5, it.amount);
      c.fillStyle = "#6b4a2a";
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.ellipse(0, -i * 3 * k, (5 - i * 1.4) * k, 2.4 * k, 0, 0, Math.PI * 2);
        c.fill();
      }
      c.strokeStyle = "rgba(140,170,80,0.6)";
      c.lineWidth = 1;
      for (let i = 0; i < 2; i++) {
        c.beginPath();
        const x = (i - 0.5) * 6;
        c.moveTo(x, -10 * k);
        c.quadraticCurveTo(x + Math.sin(t * 3 + i) * 3, -14 * k, x, -18 * k);
        c.stroke();
      }
      break;
    }
    case "fossil":
      c.strokeStyle = "#efe6cf";
      c.lineWidth = 2.5;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(-14, -3);
      c.lineTo(14, -3);
      for (let i = -10; i <= 8; i += 4) {
        c.moveTo(i, -3);
        c.quadraticCurveTo(i + 1, -10, i + 3, -11);
      }
      c.stroke();
      c.fillStyle = "#efe6cf";
      c.beginPath();
      c.ellipse(17, -5, 5, 3.5, 0.3, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#3a3330";
      c.beginPath();
      c.arc(18, -6, 1.2, 0, Math.PI * 2);
      c.fill();
      break;
    case "stick":
      drawResource(c, "stick", 0, -3, 12);
      break;
    case "stone":
      drawResource(c, "stone", 0, -3, 12);
      break;
  }
  c.restore();
}

export function drawEgg(c: CanvasRenderingContext2D, e: Egg, t: number) {
  const def = sp(e.species);
  const s = 6 + Math.min(10, def.size / 12);
  const left = e.hatchAt - e.t;
  const wob = left < 8 ? Math.sin(t * (left < 3 ? 30 : 14)) * (left < 3 ? 0.3 : 0.15) : 0;
  c.save();
  c.rotate(wob);
  c.fillStyle = "#f3ead2";
  c.strokeStyle = OUT;
  c.lineWidth = 1;
  c.beginPath();
  c.ellipse(0, -s * 0.65, s * 0.5, s * 0.68, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = def.look.accent;
  c.globalAlpha *= 0.55;
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.arc(Math.cos(i * 2.1) * s * 0.25, -s * 0.65 + Math.sin(i * 1.7) * s * 0.35, s * 0.08, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha /= 0.55;
  if (left < 4) {
    c.strokeStyle = "#3a3330";
    c.lineWidth = 0.9;
    c.beginPath();
    c.moveTo(-s * 0.3, -s * 0.8);
    c.lineTo(-s * 0.1, -s * 0.65);
    c.lineTo(s * 0.05, -s * 0.85);
    c.lineTo(s * 0.25, -s * 0.7);
    c.stroke();
  }
  c.restore();
}

/* ------------------------------- props ------------------------------- */

export function drawProp(c: CanvasRenderingContext2D, p: Prop, t: number) {
  switch (p.kind) {
    case "boulder": {
      const s = 16 * p.size;
      c.fillStyle = "#8a8378";
      c.strokeStyle = OUT;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(-s, 0);
      c.lineTo(-s * 0.9, -s * 0.7);
      c.lineTo(-s * 0.3, -s * 1.1);
      c.lineTo(s * 0.5, -s * 0.95);
      c.lineTo(s, -s * 0.4);
      c.lineTo(s * 0.9, 0);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = "rgba(255,255,255,0.22)";
      c.beginPath();
      c.moveTo(-s * 0.7, -s * 0.7);
      c.lineTo(-s * 0.25, -s * 1.0);
      c.lineTo(s * 0.2, -s * 0.85);
      c.lineTo(-s * 0.3, -s * 0.55);
      c.fill();
      break;
    }
    case "fossilDig": {
      c.fillStyle = "#8a6a44";
      c.beginPath();
      c.ellipse(0, 0, 26, 10, 0, 0, Math.PI * 2);
      c.fill();
      if (!p.found) {
        c.strokeStyle = "#efe6cf";
        c.lineWidth = 3;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(-8, -2);
        c.lineTo(6, -12);
        c.stroke();
        c.fillStyle = "#efe6cf";
        c.beginPath();
        c.arc(7, -13, 3, 0, Math.PI * 2);
        c.fill();
        // little survey flag
        c.strokeStyle = "#5a4a3a";
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(18, 2);
        c.lineTo(18, -22);
        c.stroke();
        c.fillStyle = "#e2462d";
        c.beginPath();
        c.moveTo(18, -22);
        c.lineTo(28, -18 + Math.sin(t * 4) * 1.5);
        c.lineTo(18, -14);
        c.fill();
      } else {
        c.fillStyle = "#5a4430";
        c.beginPath();
        c.ellipse(0, -1, 16, 6, 0, 0, Math.PI * 2);
        c.fill();
      }
      break;
    }
    case "painting": {
      if (p.found) {
        c.fillStyle = "rgba(190,80,50,0.85)";
        for (const [x, y] of [[-10, -26], [6, -30], [-2, -36]]) {
          c.beginPath();
          c.ellipse(x, y, 3, 4, 0, 0, Math.PI * 2);
          c.fill();
          for (let f = 0; f < 4; f++) c.fillRect(x - 3 + f * 1.8, y - 8, 1.2, 4);
        }
      }
      // a faint glint hints at the secret
      const a = 0.4 + Math.sin(t * 2) * 0.3;
      c.fillStyle = `rgba(255,240,180,${a})`;
      c.font = "12px serif";
      c.textAlign = "center";
      c.fillText("✦", 12, -16);
      break;
    }
    case "goldEgg": {
      if (p.found) break;
      const g = c.createLinearGradient(-8, -22, 8, 0);
      g.addColorStop(0, "#fff3a8");
      g.addColorStop(0.5, "#f2c230");
      g.addColorStop(1, "#b8860b");
      c.fillStyle = g;
      c.strokeStyle = "rgba(90,60,10,0.6)";
      c.lineWidth = 1;
      c.beginPath();
      c.ellipse(0, -11, 8, 11, Math.sin(t * 2) * 0.05, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      const s = (Math.sin(t * 3) + 1) / 2;
      c.fillStyle = `rgba(255,255,255,${0.5 + s * 0.5})`;
      c.font = `${8 + s * 4}px serif`;
      c.textAlign = "center";
      c.fillText("✦", 7, -18);
      break;
    }
    case "nest": {
      c.strokeStyle = "rgba(110,80,45,0.8)";
      c.lineWidth = 2;
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        c.beginPath();
        c.moveTo(Math.cos(a) * 112, Math.sin(a) * 70);
        c.lineTo(Math.cos(a + 0.3) * 124, Math.sin(a + 0.3) * 78);
        c.stroke();
      }
      break;
    }
    case "spire":
      break;
  }
}

/* ------------------------------- camp ------------------------------- */

export function drawShelter(c: CanvasRenderingContext2D, s: Shelter, night: boolean) {
  const W = 46;
  const H = 40;
  const stage = s.stage;
  if (stage === 0) {
    c.strokeStyle = "rgba(255,255,255,0.75)";
    c.setLineDash([4, 4]);
    c.lineWidth = 1.5;
    c.beginPath();
    c.ellipse(0, 0, W * 0.6, W * 0.25, 0, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = "#7a5534";
    for (const x of [-W * 0.45, 0, W * 0.45]) c.fillRect(x - 1.5, -8, 3, 8);
  }
  if (stage >= 4) {
    c.fillStyle = "#8f8a82";
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (i / 8);
      c.beginPath();
      c.ellipse(Math.cos(a) * W * 0.62, Math.sin(a) * W * 0.12 + 2, 4, 3, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (stage >= 1) {
    c.strokeStyle = "#6b4a2a";
    c.lineWidth = 3;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(-W * 0.5, 0);
    c.lineTo(W * 0.08, -H - 4);
    c.moveTo(W * 0.5, 0);
    c.lineTo(-W * 0.08, -H - 4);
    c.moveTo(0, 2);
    c.lineTo(0, -H);
    c.stroke();
  }
  if (stage >= 2) {
    c.fillStyle = "#8a6238";
    c.beginPath();
    c.moveTo(-W * 0.48, 0);
    c.lineTo(0, -H * 0.92);
    c.lineTo(W * 0.48, 0);
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(60,40,20,0.6)";
    c.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const y = -H * 0.92 * (i / 6);
      const w = W * 0.48 * (1 - i / 6);
      c.beginPath();
      c.moveTo(-w, y);
      c.lineTo(w, y);
      c.stroke();
    }
  }
  if (stage >= 3) {
    c.fillStyle = "#5f8f3a";
    c.beginPath();
    c.moveTo(-W * 0.58, 2);
    c.lineTo(0, -H * 1.02);
    c.lineTo(W * 0.58, 2);
    c.quadraticCurveTo(0, -H * 0.25, -W * 0.58, 2);
    c.fill();
    c.fillStyle = "#4b7a30";
    for (let i = 0; i < 7; i++) {
      c.beginPath();
      c.ellipse(-W * 0.36 + i * W * 0.12, -H * 0.3 - Math.abs(3 - i) * -H * 0.08 - H * 0.1, 6, 3, 0.4, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (stage >= 2) {
    c.fillStyle = night ? "rgba(255,190,90,0.9)" : "#2b1e14";
    c.beginPath();
    c.moveTo(-8, 0);
    c.quadraticCurveTo(0, -24, 8, 0);
    c.fill();
  }
  if (stage < SHELTER_STAGES.length && stage > 0) {
    c.strokeStyle = "rgba(255,255,255,0.6)";
    c.setLineDash([3, 3]);
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-W * 0.58, 2);
    c.lineTo(0, -H * 1.02);
    c.lineTo(W * 0.58, 2);
    c.stroke();
    c.setLineDash([]);
  }
}

export function drawCampfire(c: CanvasRenderingContext2D, lit: boolean, t: number, scale = 1, iron = false) {
  if (iron) {
    drawFireBasket(c, lit, t, scale);
    return;
  }
  c.save();
  c.scale(scale, scale);
  c.fillStyle = "#8f8a82";
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    c.beginPath();
    c.ellipse(Math.cos(a) * 13, Math.sin(a) * 6, 4, 3, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = "#5a3d24";
  c.lineWidth = 3.5;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(-9, 2);
  c.lineTo(8, -4);
  c.moveTo(-8, -4);
  c.lineTo(9, 2);
  c.stroke();
  if (lit) drawFlame(c, 0, -2, 1, t);
  else {
    c.fillStyle = "#4a4440";
    c.beginPath();
    c.ellipse(0, -1, 7, 3, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

/** Once the tribe can smelt iron, fires burn in a cast-iron basket on three legs (safe on wooden decks + bridges). */
function drawFireBasket(c: CanvasRenderingContext2D, lit: boolean, t: number, scale: number) {
  c.save();
  c.scale(scale, scale);
  // shadow
  c.fillStyle = "rgba(0,0,0,0.25)";
  c.beginPath();
  c.ellipse(0, 1, 13, 4, 0, 0, Math.PI * 2);
  c.fill();
  // legs
  c.strokeStyle = "#2f2b29";
  c.lineWidth = 2.2;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(-10, 1);
  c.lineTo(-7, -9);
  c.moveTo(10, 1);
  c.lineTo(7, -9);
  c.moveTo(0, 3);
  c.lineTo(0, -8);
  c.stroke();
  // logs + embers inside the bowl
  c.strokeStyle = "#5a3d24";
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(-7, -14);
  c.lineTo(6, -18);
  c.moveTo(-6, -18);
  c.lineTo(7, -14);
  c.stroke();
  if (lit) {
    c.fillStyle = `rgba(255,${120 + Math.sin(t * 8) * 30},40,0.9)`;
    c.beginPath();
    c.ellipse(0, -14, 8, 2.6, 0, 0, Math.PI * 2);
    c.fill();
  }
  // the basket: a bowl of iron bands
  c.fillStyle = "#3b3633";
  c.beginPath();
  c.moveTo(-11, -15);
  c.quadraticCurveTo(-10, -6, 0, -6);
  c.quadraticCurveTo(10, -6, 11, -15);
  c.closePath();
  c.fill();
  c.strokeStyle = lit ? "#7a4a2a" : "#55504b";
  c.lineWidth = 1;
  c.beginPath();
  for (const x of [-6, 0, 6]) {
    c.moveTo(x, -15);
    c.lineTo(x * 0.8, -7);
  }
  c.stroke();
  // rim
  c.strokeStyle = "#1f1c1a";
  c.lineWidth = 1.8;
  c.beginPath();
  c.ellipse(0, -15, 11, 3, 0, 0, Math.PI * 2);
  c.stroke();
  if (lit) drawFlame(c, 0, -16, 0.9, t);
  c.restore();
}

export function drawFlame(c: CanvasRenderingContext2D, x: number, y: number, s: number, t: number) {
  const f1 = Math.sin(t * 13 + x) * 0.15 + 1;
  const f2 = Math.sin(t * 17 + x * 1.3) * 0.15 + 1;
  c.fillStyle = "#ff7a1f";
  c.beginPath();
  c.moveTo(x - 7 * s, y);
  c.quadraticCurveTo(x - 7 * s, y - 12 * s * f1, x + Math.sin(t * 9) * 2 * s, y - 22 * s * f1);
  c.quadraticCurveTo(x + 7 * s, y - 12 * s * f2, x + 7 * s, y);
  c.closePath();
  c.fill();
  c.fillStyle = "#ffd447";
  c.beginPath();
  c.moveTo(x - 4 * s, y);
  c.quadraticCurveTo(x - 4 * s, y - 7 * s * f2, x + Math.sin(t * 11) * s, y - 13 * s * f2);
  c.quadraticCurveTo(x + 4 * s, y - 7 * s * f1, x + 4 * s, y);
  c.closePath();
  c.fill();
}

export function drawStockpile(c: CanvasRenderingContext2D, stock: Stock) {
  const piles: [keyof Stock, number][] = [
    ["stick", -34],
    ["stone", -14],
    ["grass", 6],
    ["leaves", 24],
    ["wood", 44],
    ["fish", 62],
    ["berries", 78],
  ];
  // stacked hides + a bone heap at the end of the stockpile
  const hides = Math.min(6, stock.hide ?? 0);
  for (let i = 0; i < hides; i++) {
    c.save();
    c.translate(102, -4 - i * 3);
    c.scale(1, 0.55);
    drawHideGlyph(c, 18);
    c.restore();
  }
  const bones = Math.min(9, stock.bone ?? 0);
  for (let i = 0; i < bones; i++) {
    c.save();
    c.translate(122 + (i % 3) * 5 - 5, -2 - Math.floor(i / 3) * 4);
    c.rotate(((i * 37) % 7) * 0.4);
    drawBoneGlyph(c, 12);
    c.restore();
  }
  for (const [r, x] of piles) {
    const n = Math.min(8, stock[r]);
    for (let i = 0; i < n; i++) {
      drawResource(c, r, x + (i % 3) * 3 - 3, -3 - Math.floor(i / 3) * 4, 12);
    }
  }
  // drying rack
  c.strokeStyle = "#6b4a2a";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-46, 0);
  c.lineTo(-46, -20);
  c.moveTo(90, 0);
  c.lineTo(90, -20);
  c.moveTo(-48, -18);
  c.lineTo(92, -18);
  c.stroke();
}

/* ------------------------------- volcano ------------------------------- */

export function drawVolcano(c: CanvasRenderingContext2D, glow: number, lavaOn: boolean, t: number, extinct = false) {
  if (extinct) return drawExtinctVolcano(c);
  // base sits at y = +150 (the cone's foot), crater at y = -150 (z 150 above center)
  const baseY = 150;
  const R = 420;
  const top = -150;
  const g = c.createLinearGradient(0, top, 0, baseY);
  g.addColorStop(0, "#4a3428");
  g.addColorStop(0.55, "#6b4b38");
  g.addColorStop(1, "rgba(110,78,60,0)");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-R, baseY);
  c.quadraticCurveTo(-R * 0.35, baseY - 60, -70, top + 8);
  c.lineTo(70, top + 8);
  c.quadraticCurveTo(R * 0.35, baseY - 60, R, baseY);
  c.closePath();
  c.fill();
  // ridges
  c.strokeStyle = "rgba(40,26,20,0.35)";
  c.lineWidth = 3;
  for (let i = -4; i <= 4; i++) {
    c.beginPath();
    c.moveTo(i * 14, top + 14);
    c.quadraticCurveTo(i * 50, baseY - 120, i * 85, baseY - 30);
    c.stroke();
  }
  // lava streaks during an eruption
  if (lavaOn) {
    c.strokeStyle = `rgba(255,${120 + Math.sin(t * 6) * 30},40,0.9)`;
    c.lineWidth = 6;
    c.lineCap = "round";
    for (const i of [-2, 1, 3]) {
      c.beginPath();
      c.moveTo(i * 12, top + 12);
      c.quadraticCurveTo(i * 40, top + 120, i * 60 + Math.sin(t + i) * 6, top + 210);
      c.stroke();
    }
  }
  // crater
  c.fillStyle = "#2e211b";
  c.beginPath();
  c.ellipse(0, top + 8, 72, 20, 0, 0, Math.PI * 2);
  c.fill();
  const rg = c.createRadialGradient(0, top + 8, 4, 0, top + 8, 70);
  rg.addColorStop(0, `rgba(255,220,120,${0.9 * glow})`);
  rg.addColorStop(0.5, `rgba(255,110,30,${0.75 * glow})`);
  rg.addColorStop(1, "rgba(255,80,20,0)");
  c.fillStyle = rg;
  c.beginPath();
  c.ellipse(0, top + 8, 66, 17, 0, 0, Math.PI * 2);
  c.fill();
}

/** Small fixed jitter (no dice: the same picture every frame). */
const jit = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * The extinct volcano (the old one by the camp): the same cone, long cold and grown over. Green slopes with
 * woods climbing them, a mossy rock summit and a cold crater holding a little rain pool. No glow, no lava.
 */
export function drawExtinctVolcano(c: CanvasRenderingContext2D) {
  const baseY = 150;
  const R = 420;
  const top = -150;
  const g = c.createLinearGradient(0, top, 0, baseY);
  g.addColorStop(0, "#6f7a5c");
  g.addColorStop(0.3, "#5f8a48");
  g.addColorStop(0.7, "#4f8a3c");
  g.addColorStop(1, "rgba(80,140,60,0)");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-R, baseY);
  c.quadraticCurveTo(-R * 0.35, baseY - 60, -70, top + 8);
  c.lineTo(70, top + 8);
  c.quadraticCurveTo(R * 0.35, baseY - 60, R, baseY);
  c.closePath();
  c.fill();
  // the old lava ridges, softened under grass
  c.strokeStyle = "rgba(40,70,32,0.28)";
  c.lineWidth = 3;
  for (let i = -4; i <= 4; i++) {
    c.beginPath();
    c.moveTo(i * 14, top + 14);
    c.quadraticCurveTo(i * 50, baseY - 120, i * 85, baseY - 30);
    c.stroke();
  }
  // woods climbing the slopes: little pines + round trees, thinning out toward the top
  for (let i = 0; i < 70; i++) {
    const v = jit(i, 1);
    const y = top + 40 + Math.pow(v, 0.7) * (baseY - top - 60);
    const half = 70 + ((y - top) / (baseY - top)) * (R * 0.82 - 70);
    const x = (jit(i, 2) * 2 - 1) * half;
    const s = 0.7 + jit(i, 3) * 0.6 + ((y - top) / (baseY - top)) * 0.4;
    if (jit(i, 4) < 0.6) {
      c.fillStyle = jit(i, 5) < 0.5 ? "#2f5e2c" : "#386b30";
      c.beginPath();
      c.moveTo(x, y - 20 * s);
      c.lineTo(x + 7 * s, y);
      c.lineTo(x - 7 * s, y);
      c.closePath();
      c.fill();
    } else {
      c.fillStyle = jit(i, 5) < 0.5 ? "#4b8a36" : "#5a9940";
      c.beginPath();
      c.arc(x, y - 7 * s, 8 * s, 0, Math.PI * 2);
      c.fill();
    }
  }
  // the summit: old grey rock, mossy
  c.fillStyle = "#7c7f70";
  c.beginPath();
  c.ellipse(0, top + 10, 80, 24, 0, 0, Math.PI * 2);
  c.fill();
  // the cold crater, with rainwater in it
  c.fillStyle = "#566052";
  c.beginPath();
  c.ellipse(0, top + 8, 64, 17, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#6f9fb8";
  c.beginPath();
  c.ellipse(0, top + 10, 40, 10, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.25)";
  c.beginPath();
  c.ellipse(-10, top + 8, 16, 3, 0, 0, Math.PI * 2);
  c.fill();
  // moss tufts round the rim
  c.fillStyle = "#5f8f45";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    c.beginPath();
    c.arc(Math.cos(a) * 72, top + 10 + Math.sin(a) * 20, 5 + jit(i, 6) * 4, 0, Math.PI * 2);
    c.fill();
  }
}

/* ------------------------------- tribe structures ------------------------------- */

export function drawFarm(c: CanvasRenderingContext2D, growth: number, planted: boolean, t: number, crop: FarmCrop = "wheat") {
  if (crop === "grape") return drawVineyard(c, growth, planted, t);
  if (berryCropVariant(crop) >= 0) return drawBerryPlot(c, growth, planted, t, berryCropVariant(crop));
  const W = 72;
  const H = 40;
  c.fillStyle = "#7a5a3a";
  c.beginPath();
  c.ellipse(0, 0, W / 2 + 4, H / 2 + 3, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#5f4329";
  c.lineWidth = 2;
  for (let r = 0; r < 4; r++) {
    const y = -H / 2 + 6 + r * 9;
    c.beginPath();
    c.moveTo(-W / 2 + 6, y);
    c.lineTo(W / 2 - 6, y);
    c.stroke();
  }
  if (!planted) return;
  for (let r = 0; r < 4; r++) {
    for (let i = 0; i < 7; i++) {
      const x = -W / 2 + 9 + i * 9;
      const y = -H / 2 + 6 + r * 9;
      const g = growth;
      const hgt = 3 + g * 14;
      const sway = Math.sin(t * 2 + i + r) * g * 1.5;
      c.strokeStyle = crop === "barley" ? (g < 0.8 ? "#789747" : "#c1b66b") : g < 0.8 ? "#6aa83a" : "#a7a33a";
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + sway, y - hgt);
      c.stroke();
      if (g >= 0.7) {
        c.fillStyle = crop === "flower" ? ["#f48fb1", "#fff176", "#ce93d8", "#ffab91"][(i + r) % 4] : crop === "barley" ? (g >= 1 ? "#d6c987" : "#bdb06f") : g >= 1 ? "#f2c94c" : "#c9b14a";
        c.beginPath();
        c.ellipse(x + sway, y - hgt - 2, crop === "flower" ? 2.8 : 1.8, crop === "flower" ? 2.8 : 3.6, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  if (growth >= 1) {
    const a = (Math.sin(t * 3) + 1) / 2;
    c.fillStyle = `rgba(255,250,200,${0.4 + a * 0.5})`;
    c.font = "12px serif";
    c.textAlign = "center";
    c.fillText("✦", W / 2 - 4, -H / 2 - 6);
  }
}

/** Low berry rows, a walking aisle and corner stakes use the same bushes as the wild plants. */
export function drawBerryPlot(c: CanvasRenderingContext2D, growth: number, planted: boolean, t: number, variant: number) {
  c.fillStyle = "#775c42"; c.fillRect(-40, -24, 80, 48);
  c.strokeStyle = "#b39c75"; c.lineWidth = 2; c.strokeRect(-40, -24, 80, 48);
  c.fillStyle = "#ae956b"; c.fillRect(-3, -23, 6, 46);
  for (const y of [-13, 2, 17]) {
    c.strokeStyle = "#584532"; c.lineWidth = 3; c.beginPath(); c.moveTo(-36, y + 3); c.lineTo(36, y + 3); c.stroke();
    if (!planted) continue;
    for (const x of [-29, -12, 12, 29]) {
      const p: Plant = { id: 0, kind: "bush", variant, x, y, size: .32 + growth * .36, food: growth >= .7 ? 1 : .35, burnt: 0, fruit: 0, shake: 0, stump: false };
      if (!drawPlantFast(c, p, t, 0, 1, true)) { c.save(); c.translate(x, y); drawPlant(c, p, t, 0, false, true); c.restore(); }
    }
  }
  c.fillStyle = "#9c7952";
  for (const x of [-40, 38]) for (const y of [-24, 22]) c.fillRect(x, y - 6, 2, 8);
  c.fillStyle = BERRIES[variant].color; c.fillRect(33, 13, 9, 6);
}

/** A vineyard: tilled rows with trellis posts + wires, vines that leaf out as they grow, purple grapes when ripe. */
export function drawVineyard(c: CanvasRenderingContext2D, growth: number, planted: boolean, t: number) {
  const W = 72;
  const H = 40;
  c.fillStyle = "#6e5233";
  c.beginPath();
  c.ellipse(0, 0, W / 2 + 4, H / 2 + 3, 0, 0, Math.PI * 2);
  c.fill();
  const rows = 3;
  for (let r = 0; r < rows; r++) {
    const y = -H / 2 + 9 + r * 12;
    // furrow
    c.strokeStyle = "#5a4128";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-W / 2 + 5, y + 2);
    c.lineTo(W / 2 - 5, y + 2);
    c.stroke();
    if (!planted) continue;
    // trellis: posts + a wire
    c.strokeStyle = "#8a6a44";
    c.lineWidth = 1.6;
    for (const px of [-W / 2 + 8, 0, W / 2 - 8]) {
      c.beginPath();
      c.moveTo(px, y + 2);
      c.lineTo(px, y - 11);
      c.stroke();
    }
    c.strokeStyle = "rgba(70,60,50,0.7)";
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(-W / 2 + 8, y - 10);
    c.lineTo(W / 2 - 8, y - 10);
    c.stroke();
    // the vine along the wire, leafing out as it grows
    const g = Math.max(0.15, growth);
    const leaves = Math.round(4 + g * 8);
    for (let i = 0; i < leaves; i++) {
      const x = -W / 2 + 10 + (i / Math.max(1, leaves - 1)) * (W - 20);
      const sway = Math.sin(t * 1.6 + i + r) * 0.8;
      c.fillStyle = (i + r) % 3 === 0 ? "#4f8a32" : "#5f9e3a";
      c.beginPath();
      c.ellipse(x + sway, y - 9 + (i % 2) * 2, 2.4 + g * 1.6, 2 + g * 1.2, 0.4, 0, Math.PI * 2);
      c.fill();
      // grapes hang under the leaves once it's ripening
      if (growth >= 0.6 && i % 2 === 0) {
        const ripe = growth >= 1;
        c.fillStyle = ripe ? "#6a2c8e" : "#8faa4a";
        for (let k = 0; k < 4; k++) {
          c.beginPath();
          c.arc(x + sway + (k % 2) * 1.6 - 0.8, y - 5 + Math.floor(k / 2) * 1.6, 1.1, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
  }
  if (planted && growth >= 1) {
    const a = (Math.sin(t * 3) + 1) / 2;
    c.fillStyle = `rgba(200,140,255,${0.25 + a * 0.25})`;
    c.beginPath();
    c.ellipse(0, -16, 5, 5, 0, 0, Math.PI * 2);
    c.fill();
  }
}

/** The winery: a timber press-house with a big wooden press out front and a stack of barrels. W: width px. */
export function drawWinery(c: CanvasRenderingContext2D, W: number, built: number, wine: number, t: number) {
  if (built < 1) return;
  const half = W / 2;
  c.fillStyle = "rgba(0,0,0,0.2)";
  c.beginPath();
  c.ellipse(0, 2, half + 4, 10, 0, 0, Math.PI * 2);
  c.fill();
  // the house: timber walls, a thatched roof
  c.fillStyle = "#9b6b3d";
  c.fillRect(-half + 6, -38, W - 12, 38);
  c.strokeStyle = "rgba(60,35,15,0.5)";
  c.lineWidth = 1;
  for (let x = -half + 12; x < half - 6; x += 7) {
    c.beginPath();
    c.moveTo(x, -38);
    c.lineTo(x, 0);
    c.stroke();
  }
  c.fillStyle = "#c9a35a";
  c.beginPath();
  c.moveTo(-half, -36);
  c.lineTo(0, -60);
  c.lineTo(half, -36);
  c.closePath();
  c.fill();
  c.fillStyle = "#4a2c16";
  c.fillRect(-7, -20, 14, 20);
  // a hanging sign: a grape bunch
  c.fillStyle = "#6a2c8e";
  for (let k = 0; k < 6; k++) {
    c.beginPath();
    c.arc(half - 14 + (k % 3) * 3 - 3, -30 + Math.floor(k / 3) * 3, 1.6, 0, Math.PI * 2);
    c.fill();
  }
  // the press: a vat with a big screw beam
  c.fillStyle = "#7a5230";
  c.beginPath();
  c.ellipse(-half + 2, -8, 12, 5, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#5a1f45";
  c.beginPath();
  c.ellipse(-half + 2, -9, 9, 3, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#5e3f24";
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(-half - 8, -22);
  c.lineTo(-half + 12, -22);
  c.moveTo(-half + 2, -22);
  c.lineTo(-half + 2, -10);
  c.stroke();
  // barrels: more of them the more wine is stored
  const n = Math.min(5, Math.ceil(wine / 6));
  for (let i = 0; i < n; i++) {
    const bx = half - 4 - (i % 3) * 11;
    const by = -4 - Math.floor(i / 3) * 9;
    c.fillStyle = "#8b5a2b";
    c.beginPath();
    c.ellipse(bx, by, 5.5, 4.5, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#3e2a16";
    c.lineWidth = 1;
    c.beginPath();
    c.ellipse(bx, by, 5.5, 4.5, 0, 0, Math.PI * 2);
    c.moveTo(bx - 5.5, by);
    c.lineTo(bx + 5.5, by);
    c.stroke();
  }
  void t;
}

