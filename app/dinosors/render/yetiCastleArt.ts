/* ------------------------------------------------------------------ */
/*  The Yeti clan's castle (sim/yetiClan.ts): a great fortress of grey */
/*  mountain stone, capped and drifted with snow, hung with icicles,   */
/*  its windows glowing frost-blue and its banners the clan's colours. */
/*  It rises with the blocks the Yetis set: footings, curtain walls,   */
/*  four corner towers, then the great keep with its spires.           */
/*  Origin: the middle of the front wall's foot (the gate).            */
/* ------------------------------------------------------------------ */
import { CASTLE_SCALE } from "../sim/yetiClan";
import { BALLISTA_X, BALLISTA_Z } from "../sim/yetiArms";

type Ctx = CanvasRenderingContext2D;

const STONE = "#8d9298";
const STONE_D = "#6c7178";
const STONE_L = "#a9aeb4";
const SNOW = "#f4f8fc";
const SNOW_S = "#d6e2ee";
const ICE = "rgba(190,230,255,0.9)";
const INK = "rgba(30,36,48,0.8)";
const BANNER = "#1f3f7a";
const GLOW = "rgba(150,220,255,0.95)";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Block courses across a face (clipped to it by the caller). */
function courses(c: Ctx, x0: number, y0: number, x1: number, y1: number, h = 9, w = 17) {
  c.strokeStyle = "rgba(40,46,56,0.35)";
  c.lineWidth = 1;
  c.beginPath();
  let row = 0;
  for (let y = y1; y > y0; y -= h, row++) {
    c.moveTo(x0, y);
    c.lineTo(x1, y);
    for (let x = x0 + (row % 2 ? w / 2 : 0); x < x1; x += w) {
      c.moveTo(x, y);
      c.lineTo(x, Math.max(y0, y - h));
    }
  }
  c.stroke();
}

/** A snow cap along a top edge, drooping a little, with icicles hanging off it. */
function snowCap(c: Ctx, x0: number, x1: number, y: number, t: number, icicles = true) {
  c.fillStyle = SNOW;
  c.beginPath();
  c.moveTo(x0 - 3, y + 2);
  const n = Math.max(2, Math.round((x1 - x0) / 14));
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    c.quadraticCurveTo(x - 4, y - 7 - (i % 2) * 2, x, y - 4);
  }
  c.lineTo(x1 + 3, y + 2);
  for (let i = n; i >= 0; i--) c.lineTo(x0 + ((x1 - x0) * i) / n, y + 3 + ((i * 7) % 3));
  c.closePath();
  c.fill();
  if (!icicles) return;
  c.fillStyle = ICE;
  c.beginPath();
  for (let x = x0 + 5; x < x1 - 3; x += 9) {
    const l = 4 + ((x * 13) % 7);
    c.moveTo(x - 1.6, y + 3);
    c.lineTo(x, y + 3 + l);
    c.lineTo(x + 1.6, y + 3);
  }
  c.fill();
  // a glint that runs along them
  const g = (t * 0.4) % 1;
  c.fillStyle = "rgba(255,255,255,0.8)";
  c.fillRect(x0 + (x1 - x0) * g, y + 3, 1.5, 4);
}

/** A stretch of curtain wall with battlements. Bottom at y, height h. */
function wall(c: Ctx, x0: number, x1: number, y: number, h: number, t: number, done: boolean, shade = 0) {
  if (h <= 1) return;
  c.fillStyle = shade ? STONE_D : STONE;
  c.fillRect(x0, y - h, x1 - x0, h);
  c.save();
  c.beginPath();
  c.rect(x0, y - h, x1 - x0, h);
  c.clip();
  courses(c, x0, y - h, x1, y);
  // drifts banked against the foot
  c.fillStyle = SNOW_S;
  c.beginPath();
  c.moveTo(x0, y);
  for (let x = x0; x <= x1; x += 18) c.quadraticCurveTo(x + 9, y - 10 - ((x * 7) % 5), x + 18, y);
  c.lineTo(x1, y);
  c.fill();
  c.restore();
  c.strokeStyle = INK;
  c.lineWidth = 1.2;
  c.strokeRect(x0, y - h, x1 - x0, h);
  if (!done) {
    // the top course still going in: a ragged edge of blocks
    c.fillStyle = STONE_L;
    for (let x = x0; x < x1; x += 17) if ((x * 31) % 3) c.fillRect(x, y - h - 6, 15, 6);
    return;
  }
  // battlements
  c.fillStyle = shade ? STONE_D : STONE_L;
  for (let x = x0; x < x1 - 6; x += 16) {
    c.fillRect(x, y - h - 10, 9, 10);
    c.strokeRect(x, y - h - 10, 9, 10);
  }
  snowCap(c, x0, x1, y - h, t);
  goldTrim(c, x0, x1, y - h + 4, t);
}

/** A round tower: bottom-centre (x, y), radius r, height h; a snowy cone roof + banner when done. */
function tower(c: Ctx, x: number, y: number, r: number, h: number, t: number, done: boolean, k: number) {
  if (h <= 1) return;
  const body = c.createLinearGradient(x - r, 0, x + r, 0);
  body.addColorStop(0, STONE_L);
  body.addColorStop(0.55, STONE);
  body.addColorStop(1, STONE_D);
  c.fillStyle = body;
  c.beginPath();
  c.moveTo(x - r, y);
  c.lineTo(x - r, y - h);
  c.ellipse(x, y - h, r, r * 0.32, 0, Math.PI, 0);
  c.lineTo(x + r, y);
  c.ellipse(x, y, r, r * 0.32, 0, 0, Math.PI);
  c.closePath();
  c.fill();
  c.save();
  c.clip();
  courses(c, x - r, y - h - r, x + r, y + r * 0.3, 9, 13);
  c.restore();
  c.strokeStyle = INK;
  c.lineWidth = 1.2;
  c.stroke();
  // arrow slits that glow
  c.fillStyle = GLOW;
  for (let i = 1; i < 3; i++) if (h > 40 * i) c.fillRect(x - 1.5, y - h + 18 + (i - 1) * 34, 3, 11);
  if (!done) return;
  // battlemented top + a cone roof thick with snow
  c.fillStyle = STONE_L;
  for (let i = -2; i <= 2; i++) c.fillRect(x + i * r * 0.38 - 3.5, y - h - 9, 7, 9);
  c.fillStyle = roofColor(k);
  c.beginPath();
  c.moveTo(x - r - 5, y - h - 6);
  c.lineTo(x, y - h - r * 2.6);
  c.lineTo(x + r + 5, y - h - 6);
  c.closePath();
  c.fill();
  c.strokeStyle = INK;
  c.stroke();
  c.fillStyle = SNOW;
  c.beginPath();
  c.moveTo(x - r * 0.55, y - h - r * 1.45);
  c.lineTo(x, y - h - r * 2.6);
  c.lineTo(x + r * 0.55, y - h - r * 1.45);
  c.quadraticCurveTo(x, y - h - r * 1.25, x - r * 0.55, y - h - r * 1.45);
  c.fill();
  c.beginPath();
  c.moveTo(x - r - 5, y - h - 6);
  c.quadraticCurveTo(x - r * 0.4, y - h - 14, x, y - h - 9);
  c.quadraticCurveTo(x + r * 0.4, y - h - 14, x + r + 5, y - h - 6);
  c.lineTo(x + r + 5, y - h - 2);
  c.lineTo(x - r - 5, y - h - 2);
  c.fill();
  banner(c, x, y - h - r * 2.6, t, k, 0.8);
}

/** The clan's frost-blue banner on a pole, a white snowflake-claw on it. */
function banner(c: Ctx, x: number, y: number, t: number, k: number, s = 1) {
  if (!flagsUp) {
    // (the clan's gone: a bare pole)
    c.strokeStyle = "#3a3026";
    c.lineWidth = 1.6 * s;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, y - 30 * s);
    c.stroke();
    return;
  }
  c.strokeStyle = "#3a3026";
  c.lineWidth = 1.6 * s;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x, y - 30 * s);
  c.stroke();
  const wave = Math.sin(t * 3 + k) * 2.5 * s;
  c.fillStyle = BANNER;
  c.beginPath();
  c.moveTo(x, y - 30 * s);
  c.quadraticCurveTo(x + 12 * s, y - 32 * s + wave, x + 24 * s, y - 28 * s + wave);
  c.lineTo(x + 20 * s, y - 22 * s + wave * 0.6);
  c.lineTo(x + 24 * s, y - 16 * s + wave);
  c.quadraticCurveTo(x + 12 * s, y - 19 * s + wave, x, y - 16 * s);
  c.closePath();
  c.fill();
  c.strokeStyle = "rgba(235,245,255,0.95)";
  c.lineWidth = 1.1 * s;
  c.beginPath();
  const cx = x + 10 * s;
  const cy = y - 23.5 * s + wave * 0.5;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    c.moveTo(cx - Math.cos(a) * 4 * s, cy - Math.sin(a) * 4 * s);
    c.lineTo(cx + Math.cos(a) * 4 * s, cy + Math.sin(a) * 4 * s);
  }
  c.stroke();
}

/** Loose quarried blocks + a ramp of packed snow, while it's being built. */
function workings(c: Ctx, b: number) {
  c.fillStyle = STONE_L;
  c.strokeStyle = INK;
  c.lineWidth = 1;
  const piles: [number, number][] = [[-170, 6], [-150, 14], [158, 8], [176, 16], [140, 18]];
  piles.forEach(([x, y], i) => {
    if ((i + Math.floor(b * 10)) % 5 === 4) return;
    c.fillRect(x - 9, y - 9, 18, 10);
    c.strokeRect(x - 9, y - 9, 18, 10);
    if (i % 2) {
      c.fillRect(x - 4, y - 17, 15, 8);
      c.strokeRect(x - 4, y - 17, 15, 8);
    }
    c.fillStyle = SNOW;
    c.fillRect(x - 9, y - 11, 18, 3);
    c.fillStyle = STONE_L;
  });
}

/** The castle, built `built` of the way (0..1). */
export function drawYetiCastle(c: Ctx, built: number, t: number, empty = false, gold = 0, training = false) {
  c.save();
  // a huge fortress: drawn well over its footprint, like the pyramid
  c.scale(SCALE, SCALE);
  flagsUp = !empty;
  gilt = Math.max(0, Math.min(1, gold));
  paint(c, built, t);
  // the dragon-killer ballistae on the front towers, once they stand (sim/yetiArms.ts) — gone with the clan
  if (!empty && built >= 0.8) for (const s of [-1, 1]) ballista(c, s * BALLISTA_X, -BALLISTA_Z, s, t);
  // the clan's fires: braziers burning on the gatehouse + by the towers, once there's tribute gold on the walls
  if (!empty && gilt > 0.05 && built >= 0.55) {
    const top = -14 - 78;
    for (const [bx, by] of [[-30, top - 34], [30, top - 34], [-118, top - 6], [118, top - 6]] as const) brazier(c, bx, by, t + bx);
  }
  // summer drill: straw archery butts on the snowfield out in front (sim/yetiClan.ts practice)
  if (training) for (const k of [0, 1]) butt(c, 260 / SCALE, (70 + 120 + k * 30) / SCALE);
  c.restore();
}

/** Banners fly while the clan holds the castle; an empty castle has none. */
let flagsUp = true;
/** How much of the castle is covered in tribute gold (0..1). */
let gilt = 0;

/** A roof or spire: slate-blue, or gold once the tribute gold has reached it (the keep's spires first, then the
 *  front towers, then the back ones: `k` = its banner index). */
const GILD_ORDER = [4, 3, 5, 6, 7, 1, 2];
function roofColor(k = 4) {
  const place = GILD_ORDER.indexOf(k);
  return gilt > 0.02 && place >= 0 && place < Math.ceil(gilt * GILD_ORDER.length) ? "#d9a92e" : "#4a5f7a";
}

/** A gold band along a wall's top, as thick as the gold the clan has (and a glint that runs along it). */
function goldTrim(c: Ctx, x0: number, x1: number, y: number, t: number) {
  if (gilt <= 0.02) return;
  c.fillStyle = `rgba(226,178,52,${(0.55 + gilt * 0.45).toFixed(3)})`;
  c.fillRect(x0, y + 1, x1 - x0, 2 + gilt * 3);
  const g = (t * 0.3) % 1;
  c.fillStyle = "rgba(255,246,200,0.9)";
  c.fillRect(x0 + (x1 - x0) * g, y + 1, 6, 2 + gilt * 3);
}

/** An iron fire-bowl on a stand, burning. */
function brazier(c: Ctx, x: number, y: number, t: number) {
  c.fillStyle = "#2e2a28";
  c.fillRect(x - 1.5, y, 3, 10);
  c.beginPath();
  c.moveTo(x - 7, y);
  c.lineTo(x + 7, y);
  c.lineTo(x + 4, y + 4);
  c.lineTo(x - 4, y + 4);
  c.closePath();
  c.fill();
  const f = Math.sin(t * 9) * 1.5;
  const g = c.createRadialGradient(x, y - 4, 1, x, y - 4, 16);
  g.addColorStop(0, "rgba(255,190,80,0.55)");
  g.addColorStop(1, "rgba(255,120,40,0)");
  c.fillStyle = g;
  c.fillRect(x - 16, y - 20, 32, 26);
  c.fillStyle = "#ff8a2a";
  c.beginPath();
  c.moveTo(x - 6, y);
  c.quadraticCurveTo(x - 4, y - 9 - f, x, y - 14 + f);
  c.quadraticCurveTo(x + 4, y - 9 + f, x + 6, y);
  c.closePath();
  c.fill();
  c.fillStyle = "#ffe08a";
  c.beginPath();
  c.moveTo(x - 3, y);
  c.quadraticCurveTo(x - 1, y - 6, x, y - 8 - f);
  c.quadraticCurveTo(x + 1, y - 6, x + 3, y);
  c.closePath();
  c.fill();
}

/** A straw archery butt on legs, a painted ring on it, a few arrows stuck in. */
function butt(c: Ctx, x: number, y: number) {
  c.strokeStyle = "#5a3d24";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x - 6, y);
  c.lineTo(x - 3, y - 16);
  c.moveTo(x + 6, y);
  c.lineTo(x + 3, y - 16);
  c.stroke();
  c.fillStyle = "#d8bf7a";
  c.beginPath();
  c.ellipse(x, y - 20, 10, 11, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 1;
  c.stroke();
  c.strokeStyle = "#1f3f7a";
  c.lineWidth = 2;
  c.beginPath();
  c.ellipse(x, y - 20, 5.5, 6, 0, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = "#c43d4b";
  c.beginPath();
  c.arc(x, y - 20, 2, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#7a5a36";
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(x - 2, y - 22);
  c.lineTo(x - 9, y - 26);
  c.moveTo(x + 3, y - 18);
  c.lineTo(x - 4, y - 15);
  c.stroke();
}

/** A giant crossbow on its turntable, aimed up and out at the sky. */
function ballista(c: Ctx, x: number, y: number, side: number, t: number) {
  c.save();
  c.translate(x, y);
  // the turntable
  c.fillStyle = "#4a3a2c";
  c.strokeStyle = INK;
  c.lineWidth = 1;
  c.beginPath();
  c.ellipse(0, 0, 13, 4.5, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillRect(-3, -9, 6, 9);
  // the stock, tilted up at the sky, swinging slowly as it tracks
  c.rotate(-0.85 * side + Math.sin(t * 0.4 + side) * 0.12);
  c.fillStyle = "#6b4c33";
  c.fillRect(-4, -34, 8, 34);
  c.strokeRect(-4, -34, 8, 34);
  // the bow arms (iron-shod) + the string
  c.strokeStyle = "#3b3f46";
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(-17, -22);
  c.quadraticCurveTo(0, -36, 17, -22);
  c.stroke();
  c.strokeStyle = "rgba(235,235,225,0.9)";
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(-17, -22);
  c.lineTo(0, -12);
  c.lineTo(17, -22);
  c.stroke();
  // a bolt laid ready
  c.strokeStyle = "#2e2620";
  c.lineWidth = 2.2;
  c.beginPath();
  c.moveTo(0, -12);
  c.lineTo(0, -44);
  c.stroke();
  c.fillStyle = "#c9d4de";
  c.beginPath();
  c.moveTo(0, -50);
  c.lineTo(-3.5, -42);
  c.lineTo(3.5, -42);
  c.closePath();
  c.fill();
  c.restore();
}

/** How much bigger than its footprint the castle is drawn (sim/yetiClan.ts: the ballistae sit on it). */
export const SCALE = CASTLE_SCALE;

function paint(c: Ctx, built: number, t: number) {
  const b = clamp01(built);
  // (a hair over, so a finished stage really is finished: 0.2 / 0.2 isn't quite 1 in floating point)
  const stage = (from: number, span: number) => clamp01((b - from) / span + 1e-6);
  const found = stage(0, 0.3);
  const walls = stage(0.3, 0.25);
  const towers = stage(0.55, 0.25);
  const keep = stage(0.8, 0.2);
  const HW = 150; // half the front
  const D = 92; // how far back the rear wall stands (drawn up the screen)
  // shadow + a trampled snowy yard
  c.fillStyle = "rgba(40,60,90,0.18)";
  c.beginPath();
  c.ellipse(10, -D / 2 + 8, HW + 40, D / 2 + 30, 0, 0, Math.PI * 2);
  c.fill();
  // the footings: a raised platform of blocks, snow on top
  const fh = 14 * found;
  const fw = HW * (0.35 + found * 0.65);
  c.fillStyle = STONE_D;
  c.fillRect(-fw - 6, -fh, fw * 2 + 12, fh);
  c.fillStyle = SNOW_S;
  c.beginPath();
  c.moveTo(-fw - 6, -fh);
  c.lineTo(-fw + 14, -fh - D * found);
  c.lineTo(fw - 14, -fh - D * found);
  c.lineTo(fw + 6, -fh);
  c.closePath();
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 1.2;
  c.stroke();
  c.save();
  c.beginPath();
  c.rect(-fw - 6, -fh, fw * 2 + 12, fh);
  c.clip();
  courses(c, -fw - 6, -fh, fw + 6, 0, 7, 15);
  c.restore();
  if (b < 1) workings(c, b);
  if (found < 1) return;
  const top = -fh;
  const back = top - D;
  const wallH = 78 * walls;
  const towerH = 128 * towers;
  const done = walls >= 1;
  // the back towers, then the back wall
  tower(c, -HW + 6, back + 8, 24, Math.max(towerH, walls > 0 ? wallH + 6 : 0), t, towers >= 1, 1);
  tower(c, HW - 6, back + 8, 24, Math.max(towerH, walls > 0 ? wallH + 6 : 0), t, towers >= 1, 2);
  wall(c, -HW + 24, HW - 24, back + 6, wallH * 1.05, t, done, 1);
  // the great keep, rising behind the front wall
  if (keep > 0) {
    const kh = 190 * keep;
    const kw = 64;
    const ky = top - D * 0.45;
    c.fillStyle = STONE;
    c.fillRect(-kw, ky - kh, kw * 2, kh);
    c.save();
    c.beginPath();
    c.rect(-kw, ky - kh, kw * 2, kh);
    c.clip();
    courses(c, -kw, ky - kh, kw, ky, 10, 19);
    // a long icy shadow down one side
    c.fillStyle = "rgba(40,50,70,0.22)";
    c.fillRect(kw * 0.35, ky - kh, kw * 0.65, kh);
    c.restore();
    c.strokeStyle = INK;
    c.lineWidth = 1.4;
    c.strokeRect(-kw, ky - kh, kw * 2, kh);
    // tall glowing windows, flickering a little
    const pulse = 0.75 + Math.sin(t * 1.7) * 0.15;
    c.fillStyle = `rgba(150,220,255,${pulse})`;
    for (let row = 0; row < 3; row++) {
      const wy = ky - kh + 34 + row * 46;
      if (wy > ky - 70) continue;
      for (const wx of [-36, -8, 20]) {
        c.beginPath();
        c.moveTo(wx, wy + 18);
        c.lineTo(wx, wy + 5);
        c.arc(wx + 6, wy + 5, 6, Math.PI, 0);
        c.lineTo(wx + 12, wy + 18);
        c.closePath();
        c.fill();
      }
    }
    if (keep >= 1) {
      // battlements, a snow cap, and three spires with banners
      c.fillStyle = STONE_L;
      for (let x = -kw; x < kw - 6; x += 15) {
        c.fillRect(x, ky - kh - 11, 9, 11);
        c.strokeRect(x, ky - kh - 11, 9, 11);
      }
      snowCap(c, -kw, kw, ky - kh, t);
      for (const [sx, sh, k] of [[-kw + 14, 62, 3], [0, 92, 4], [kw - 14, 62, 5]] as const) {
        const base = ky - kh - 8;
        c.fillStyle = roofColor(k);
        c.beginPath();
        c.moveTo(sx - 13, base);
        c.lineTo(sx, base - sh);
        c.lineTo(sx + 13, base);
        c.closePath();
        c.fill();
        c.strokeStyle = INK;
        c.stroke();
        c.fillStyle = SNOW;
        c.beginPath();
        c.moveTo(sx - 6, base - sh * 0.5);
        c.lineTo(sx, base - sh);
        c.lineTo(sx + 6, base - sh * 0.5);
        c.closePath();
        c.fill();
        banner(c, sx, base - sh, t, k, sx === 0 ? 1.2 : 0.9);
      }
    }
  }
  // the side walls (drawn as thick ends running back)
  for (const side of [-1, 1]) {
    const x = side * (HW - 4);
    c.fillStyle = STONE_D;
    c.beginPath();
    c.moveTo(x - 10, top);
    c.lineTo(x - 10, top - wallH);
    c.lineTo(x - 10 + side * -2, back + 6 - wallH * 1.05);
    c.lineTo(x + 10 + side * -2, back + 6 - wallH * 1.05);
    c.lineTo(x + 10, top - wallH);
    c.lineTo(x + 10, top);
    c.closePath();
    if (wallH > 1) {
      c.fill();
      c.strokeStyle = INK;
      c.stroke();
    }
  }
  // the front: towers at the corners, the curtain wall between, the great gate in the middle
  wall(c, -HW + 24, -36, top, wallH, t, done);
  wall(c, 36, HW - 24, top, wallH, t, done);
  if (wallH > 1) {
    // the gatehouse: a little taller than the wall, an arch with an ice portcullis
    const gh = wallH + (done ? 22 : 0);
    c.fillStyle = STONE;
    c.fillRect(-36, top - gh, 72, gh);
    c.save();
    c.beginPath();
    c.rect(-36, top - gh, 72, gh);
    c.clip();
    courses(c, -36, top - gh, 36, top);
    c.restore();
    c.strokeStyle = INK;
    c.lineWidth = 1.3;
    c.strokeRect(-36, top - gh, 72, gh);
    const ah = Math.min(gh - 10, 52);
    c.fillStyle = "#1d2430";
    c.beginPath();
    c.moveTo(-20, top);
    c.lineTo(-20, top - ah + 20);
    c.arc(0, top - ah + 20, 20, Math.PI, 0);
    c.lineTo(20, top);
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(180,230,255,0.75)";
    c.lineWidth = 1.6;
    c.beginPath();
    for (let x = -14; x <= 14; x += 7) {
      c.moveTo(x, top - 2);
      c.lineTo(x, top - ah + 8 + Math.abs(x) * 0.6);
    }
    for (let y = top - 10; y > top - ah + 14; y -= 10) {
      c.moveTo(-18, y);
      c.lineTo(18, y);
    }
    c.stroke();
    if (done) {
      c.fillStyle = STONE_L;
      for (let x = -36; x < 30; x += 14) {
        c.fillRect(x, top - gh - 10, 9, 10);
        c.strokeStyle = INK;
        c.lineWidth = 1;
        c.strokeRect(x, top - gh - 10, 9, 10);
      }
      snowCap(c, -36, 36, top - gh, t);
      goldTrim(c, -36, 36, top - gh + 4, t);
      // the clan's banners hung either side of the gate
      for (const side of flagsUp ? [-1, 1] : []) {
        const bx = side * 28;
        c.fillStyle = BANNER;
        c.beginPath();
        c.moveTo(bx - 7, top - gh + 6);
        c.lineTo(bx + 7, top - gh + 6);
        c.lineTo(bx + 7, top - gh + 36);
        c.lineTo(bx, top - gh + 30);
        c.lineTo(bx - 7, top - gh + 36);
        c.closePath();
        c.fill();
        c.strokeStyle = "rgba(235,245,255,0.9)";
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(bx - 4, top - gh + 16);
        c.lineTo(bx + 4, top - gh + 22);
        c.moveTo(bx + 4, top - gh + 16);
        c.lineTo(bx - 4, top - gh + 22);
        c.stroke();
      }
    }
  }
  tower(c, -HW + 2, top + 4, 28, Math.max(towerH, walls > 0 ? wallH + 8 : 0), t, towers >= 1, 6);
  tower(c, HW - 2, top + 4, 28, Math.max(towerH, walls > 0 ? wallH + 8 : 0), t, towers >= 1, 7);
}
