/* ------------------------------------------------------------------ */
/*  The volcano field's art (sim/volcanoField.ts):                     */
/*   • drawFieldCone: a tall, steep, jagged volcano of black basalt,   */
/*     lit from the left, cut by gullies, glowing lava running down    */
/*     its flanks (one channel right down the front to where its river */
/*     starts), a burning crater, and a plume of smoke. It shakes and   */
/*     smokes harder as it's about to blow, then throws a fountain of  */
/*     fire. Drawn at its foot (0, 0), pointing up.                    */
/*   • drawLavaRivers: the whole river network flat on the ground,     */
/*     winding like a real river: scorched banks of cooled rock, an    */
/*     uneven molten channel (thin at a volcano, wider downstream),    */
/*     a hot bright core, crust plates drifting down it; the fords are */
/*     rows of black stepping stones. Drawn in layers over all of the  */
/*     rivers at once, so where a stream joins it simply flows in.     */
/* ------------------------------------------------------------------ */
type Ctx = CanvasRenderingContext2D;

const rnd = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * A tall volcano of the field. H = height (px), W = half its foot's width; `seed` makes each one its own shape;
 * `rumble` 0..1 about to blow, `blast` 1 → 0 just blown.
 */
export function drawFieldCone(c: Ctx, t: number, H: number, W: number, seed: number, rumble: number, blast: number) {
  const prev = c.globalCompositeOperation;
  const shake = rumble > 0 ? Math.sin(t * 55 + seed) * 2.2 * rumble : 0;
  const hot = 0.55 + rumble * 0.35 + blast * 0.6;
  // the burnt ground at its foot (soft-edged), and the glow off it
  c.save();
  c.scale(1, 0.34);
  const bg = c.createRadialGradient(0, 8, W * 0.3, 0, 8, W * 1.7);
  bg.addColorStop(0, "rgba(14,8,8,0.75)");
  bg.addColorStop(0.6, "rgba(20,12,12,0.45)");
  bg.addColorStop(1, "rgba(20,12,12,0)");
  c.fillStyle = bg;
  c.beginPath();
  c.arc(0, 8, W * 1.7, 0, Math.PI * 2);
  c.fill();
  c.globalCompositeOperation = "lighter";
  const gg = c.createRadialGradient(0, 0, W * 0.3, 0, 0, W * 1.6);
  gg.addColorStop(0, `rgba(255,110,30,${(0.2 * hot).toFixed(3)})`);
  gg.addColorStop(1, "rgba(255,60,20,0)");
  c.fillStyle = gg;
  c.beginPath();
  c.arc(0, 0, W * 1.6, 0, Math.PI * 2);
  c.fill();
  c.globalCompositeOperation = prev;
  c.restore();

  c.save();
  c.translate(shake, 0);
  // the outline: a steep, concave cone with craggy, jagged flanks and a broken crater rim
  const rimW = W * 0.19;
  const N = 15;
  const flank = (side: number, s0: number) => {
    const pts: [number, number][] = [];
    for (let k = 0; k <= N; k++) {
      const q = k / N;
      const xq = W - (W - rimW) * Math.pow(q, 0.55);
      // crags: every other point juts out, more low down
      const crag = k && k < N ? (k % 2 ? 1 : -0.4) * rnd(s0, k) * W * 0.13 * (1 - q * 0.45) : 0;
      const y = -H * q + (k && k < N ? (rnd(s0 + 7, k) - 0.5) * H * 0.035 : 0);
      pts.push([side * (xq + crag), y]);
    }
    return pts;
  };
  const left = flank(-1, seed);
  const right = flank(1, seed + 3);
  const rim: [number, number][] = [];
  for (let k = 1; k < 6; k++) rim.push([-rimW + (k / 6) * rimW * 2, -H - (k % 2 ? 1 : -0.5) * H * 0.035 * (0.5 + rnd(seed, k + 20))]);
  const outline = () => {
    c.beginPath();
    c.moveTo(left[0][0], left[0][1]);
    for (const [x, y] of left) c.lineTo(x, y);
    for (const [x, y] of rim) c.lineTo(x, y);
    for (let k = right.length - 1; k >= 0; k--) c.lineTo(right[k][0], right[k][1]);
    c.closePath();
  };
  // the body: lit from the left, falling into shadow on the right, darker toward the foot
  const body = c.createLinearGradient(-W, 0, W, 0);
  body.addColorStop(0, "#5a474c");
  body.addColorStop(0.4, "#3a2d32");
  body.addColorStop(0.75, "#241b1f");
  body.addColorStop(1, "#130d10");
  c.fillStyle = body;
  outline();
  c.fill();

  c.save();
  outline();
  c.clip();
  // rock facets: lighter + darker slabs scattered over it
  for (let k = 0; k < 26; k++) {
    const q = rnd(seed + 11, k);
    const fy = -H * q * 0.95;
    const half = W - (W - rimW) * Math.pow(q, 0.55);
    const fx = (rnd(seed + 13, k) * 2 - 1) * half * 0.9;
    const fs = W * (0.07 + rnd(seed + 17, k) * 0.1) * (1 - q * 0.6);
    const lit = fx < 0 ? 0.13 : 0.05;
    c.fillStyle = k % 3 ? `rgba(0,0,0,${(0.18 + rnd(seed, k + 90) * 0.15).toFixed(3)})` : `rgba(150,130,136,${lit.toFixed(3)})`;
    c.beginPath();
    c.moveTo(fx - fs, fy + fs * 0.3);
    c.lineTo(fx - fs * 0.2, fy - fs * 0.5);
    c.lineTo(fx + fs, fy - fs * 0.1);
    c.lineTo(fx + fs * 0.4, fy + fs * 0.5);
    c.closePath();
    c.fill();
  }
  // ledges: jagged bands of rock round it, a dark crack with a lit lip above
  for (let b = 0; b < 4; b++) {
    const q = 0.18 + b * 0.19 + (rnd(seed, b + 70) - 0.5) * 0.05;
    const half = W - (W - rimW) * Math.pow(q, 0.55);
    const y0 = -H * q;
    c.beginPath();
    for (let k = 0; k <= 8; k++) {
      const x = -half + (k / 8) * half * 2;
      const y = y0 + (rnd(seed + b, k) - 0.5) * H * 0.03 + Math.abs(x / half) * H * 0.02;
      if (k) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    c.strokeStyle = "rgba(6,3,5,0.55)";
    c.lineWidth = 2.2;
    c.stroke();
    c.translate(0, -2);
    c.strokeStyle = "rgba(140,118,124,0.14)";
    c.lineWidth = 1.2;
    c.stroke();
    c.translate(0, 2);
  }
  // gullies running down from the rim
  for (let k = 0; k < 7; k++) {
    const sx = -rimW + (k / 6) * rimW * 2;
    const ex = sx * (W / rimW) * (0.85 + rnd(seed, k + 40) * 0.25);
    const wob = (rnd(seed, k + 50) - 0.5) * W * 0.3;
    c.strokeStyle = "rgba(8,4,6,0.5)";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(sx, -H);
    c.bezierCurveTo(sx + wob, -H * 0.7, ex - wob, -H * 0.3, ex, 2);
    c.stroke();
  }
  // glowing lava running down the flanks: one right down the front (to the river), the rest partway down
  c.globalCompositeOperation = "lighter";
  const streams: [number, number, number][] = [
    [0.05, 1, 1],
    [-0.6, 0.55 + rnd(seed, 61) * 0.2, 0.75],
    [0.65, 0.4 + rnd(seed, 62) * 0.25, 0.65],
    [-0.25, 0.3 + rnd(seed, 63) * 0.2, 0.5],
  ];
  streams.forEach(([side, reach, wid], k) => {
    const sx = side * rimW * 0.7;
    const ey = -H + H * reach;
    const half = W - (W - rimW) * Math.pow(1 - reach, 0.55);
    const ex = side * half * 0.75;
    const w1 = (rnd(seed, k + 60) - 0.5) * W * 0.3;
    const w2 = (rnd(seed, k + 64) - 0.5) * W * 0.3;
    const path = () => {
      c.beginPath();
      c.moveTo(sx, -H + 4);
      c.bezierCurveTo(sx + w1, -H + H * reach * 0.33, ex + w2, -H + H * reach * 0.66, ex, ey);
    };
    const lg = c.createLinearGradient(0, -H, 0, ey);
    lg.addColorStop(0, `rgba(255,235,150,${Math.min(1, 0.95 * hot).toFixed(3)})`);
    lg.addColorStop(0.5, `rgba(255,140,40,${Math.min(1, 0.85 * hot).toFixed(3)})`);
    lg.addColorStop(1, `rgba(220,60,20,${(0.5 * hot).toFixed(3)})`);
    c.lineCap = "round";
    c.strokeStyle = `rgba(255,90,20,${(0.22 * hot).toFixed(3)})`;
    c.lineWidth = W * 0.17 * wid;
    path();
    c.stroke();
    c.strokeStyle = lg;
    c.lineWidth = W * 0.06 * wid;
    path();
    c.stroke();
    // bright pulses running down it
    c.setLineDash([W * 0.05, W * 0.22]);
    c.lineDashOffset = -t * W * 0.35 - k * 9;
    c.strokeStyle = `rgba(255,248,200,${Math.min(1, 0.75 * hot).toFixed(3)})`;
    c.lineWidth = W * 0.022 * wid;
    path();
    c.stroke();
    c.setLineDash([]);
  });
  c.globalCompositeOperation = prev;
  c.restore();

  // the lava's glow on its left edge (rim light) and a dark edge on the right
  c.lineJoin = "round";
  c.beginPath();
  for (const [x, y] of left) c.lineTo(x, y);
  c.strokeStyle = `rgba(255,150,80,${(0.18 * hot).toFixed(3)})`;
  c.lineWidth = 2;
  c.stroke();
  c.beginPath();
  for (const [x, y] of right) c.lineTo(x, y);
  c.strokeStyle = "rgba(8,4,6,0.6)";
  c.lineWidth = 2;
  c.stroke();

  // the crater: a burning mouth at the top
  c.globalCompositeOperation = "lighter";
  const cg = c.createRadialGradient(0, -H, 1, 0, -H, rimW * 2.4);
  cg.addColorStop(0, `rgba(255,246,190,${Math.min(1, 0.95 * hot).toFixed(3)})`);
  cg.addColorStop(0.35, `rgba(255,150,40,${Math.min(1, 0.7 * hot).toFixed(3)})`);
  cg.addColorStop(1, "rgba(255,70,20,0)");
  c.fillStyle = cg;
  c.beginPath();
  c.ellipse(0, -H, rimW * 2.4, rimW * 1.4, 0, 0, Math.PI * 2);
  c.fill();
  c.globalCompositeOperation = prev;
  c.fillStyle = "#ffb03a";
  c.beginPath();
  c.ellipse(0, -H + 1, rimW * 0.8, rimW * 0.22, 0, 0, Math.PI * 2);
  c.fill();

  // when it blows: jets of fire spraying up and out, and blobs of lava flying in arcs
  if (blast > 0) {
    c.globalCompositeOperation = "lighter";
    const fh = H * (0.45 + 0.85 * blast);
    for (let j = 0; j < 5; j++) {
      const lean = (j - 2) * 0.32 + Math.sin(t * 7 + j) * 0.05;
      const tipX = Math.sin(lean) * fh * 0.8;
      const tipY = -H - Math.cos(lean) * fh * (j === 2 ? 1 : 0.75);
      const fg = c.createLinearGradient(0, -H, tipX, tipY);
      fg.addColorStop(0, `rgba(255,240,170,${(0.9 * blast).toFixed(3)})`);
      fg.addColorStop(0.5, `rgba(255,140,40,${(0.7 * blast).toFixed(3)})`);
      fg.addColorStop(1, "rgba(200,40,10,0)");
      c.strokeStyle = fg;
      c.lineCap = "round";
      c.lineWidth = rimW * (j === 2 ? 1.1 : 0.6);
      c.beginPath();
      c.moveTo(0, -H);
      c.quadraticCurveTo(tipX * 0.4, -H - fh * 0.5, tipX, tipY);
      c.stroke();
    }
    for (let k = 0; k < 14; k++) {
      // (each blob on its own arc, out and falling)
      const q = ((1 - blast) * 1.4 + rnd(seed, k + 100) * 0.5) % 1;
      const vx = (rnd(seed, k + 110) - 0.5) * W * 2.4;
      const up = H * (0.5 + rnd(seed, k + 120) * 0.6);
      const bx = vx * q;
      const by = -H - up * 4 * q * (1 - q);
      const r = 2 + rnd(seed, k + 130) * 3.5;
      c.fillStyle = `rgba(255,${150 + Math.floor(rnd(seed, k) * 80)},60,${(0.9 * blast).toFixed(3)})`;
      c.beginPath();
      c.arc(bx, by, r, 0, Math.PI * 2);
      c.fill();
    }
    c.globalCompositeOperation = prev;
  }

  // the smoke plume: grey puffs rising off the crater, leaning with the wind, lit orange from below,
  // thicker as it's about to go
  const puffs = 8;
  const thick = 0.45 + rumble * 0.35 + blast * 0.4;
  for (let k = 0; k < puffs; k++) {
    const q = ((t * 0.06 + k / puffs + rnd(seed, k) * 0.1) % 1 + 1) % 1;
    const py = -H - 12 - q * H * 0.95;
    const px = q * q * W * 1.1 + Math.sin(t * 0.6 + k * 2 + seed) * 6;
    const r = rimW * (0.9 + q * 2.8);
    const a = thick * (1 - q) * (q < 0.08 ? q / 0.08 : 1);
    c.fillStyle = `rgba(104,94,96,${(a * 0.5).toFixed(3)})`;
    c.beginPath();
    c.arc(px, py, r, 0, Math.PI * 2);
    c.fill();
    if (q < 0.3) {
      c.globalCompositeOperation = "lighter";
      c.fillStyle = `rgba(255,120,40,${(a * 0.18 * (1 - q / 0.3) * hot).toFixed(3)})`;
      c.beginPath();
      c.arc(px, py + r * 0.3, r * 0.8, 0, Math.PI * 2);
      c.fill();
      c.globalCompositeOperation = prev;
    }
  }
  c.restore();
}

/** One river of the network: its points (px, downstream), the points that are fords, and how wide (× a stream). */
export interface LavaRiverLine {
  pts: { x: number; y: number }[];
  fords: number[];
  wide?: number;
}

interface Shape {
  /** samples along it, every STEP px: where, which way across (unit normal), half-width, distance down it */
  x: Float32Array;
  y: Float32Array;
  nx: Float32Array;
  ny: Float32Array;
  hw: Float32Array;
  /** each bank's own ragged edge (× the half-width, + or -) */
  eL: Float32Array;
  eR: Float32Array;
  s: Float32Array;
  n: number;
  len: number;
  wide: number;
  seed: number;
  /** the fords, as sample indices */
  fords: number[];
}

const STEP = 7;
/** Shapes worked out once per river (by its ends + length), reused frame to frame. */
const shapes = new Map<string, Shape>();

/** Round off the tile-by-tile corners (Chaikin), keeping its two ends. */
function smooth(pts: { x: number; y: number }[], times: number) {
  let p = pts;
  for (let k = 0; k < times; k++) {
    if (p.length < 3) return p;
    const q: { x: number; y: number }[] = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i];
      const b = p[i + 1];
      q.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    q.push(p[p.length - 1]);
    p = q;
  }
  return p;
}

function shapeOf(r: LavaRiverLine): Shape | null {
  const pts = r.pts;
  if (pts.length < 2) return null;
  const wide = r.wide ?? 1;
  const a = pts[0];
  const z = pts[pts.length - 1];
  const key = `${pts.length}|${a.x | 0},${a.y | 0}|${z.x | 0},${z.y | 0}|${pts[pts.length >> 1].x | 0}|${wide}|${r.fords.join(",")}`;
  const hit = shapes.get(key);
  if (hit) return hit;
  // where each original point ends up after smoothing (for the fords): track by arc length afterwards
  const sm = smooth(pts, 3);
  // resample evenly along it
  const xs: number[] = [];
  const ys: number[] = [];
  const ss: number[] = [];
  let carry = 0;
  let acc = 0;
  xs.push(sm[0].x);
  ys.push(sm[0].y);
  ss.push(0);
  for (let i = 0; i < sm.length - 1; i++) {
    const p = sm[i];
    const q = sm[i + 1];
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    let u = STEP - carry;
    while (u <= d) {
      const f = u / d;
      xs.push(p.x + (q.x - p.x) * f);
      ys.push(p.y + (q.y - p.y) * f);
      ss.push(acc + u);
      u += STEP;
    }
    carry = d - (u - STEP);
    acc += d;
  }
  if (Math.hypot(xs[xs.length - 1] - z.x, ys[ys.length - 1] - z.y) > 1) {
    xs.push(z.x);
    ys.push(z.y);
    ss.push(acc);
  }
  const n = xs.length;
  const seed = ((a.x * 0.37 + a.y * 0.71) % 997) + wide * 13;
  const sh: Shape = { x: new Float32Array(n), y: new Float32Array(n), nx: new Float32Array(n), ny: new Float32Array(n), hw: new Float32Array(n), eL: new Float32Array(n), eR: new Float32Array(n), s: new Float32Array(n), n, len: acc, wide, seed, fords: [] };
  for (let i = 0; i < n; i++) {
    const p = Math.max(0, i - 2);
    const q = Math.min(n - 1, i + 2);
    let tx = xs[q] - xs[p];
    let ty = ys[q] - ys[p];
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    const nx = -ty;
    const ny = tx;
    const s = ss[i];
    // it wanders a little either side of its tiles, as a river does (never off them: under half a tile)
    const ends = Math.min(1, s / 60, (acc - s) / 60);
    const wob = (Math.sin(s / 61 + seed) * 0.6 + Math.sin(s / 23 + seed * 1.7) * 0.4) * 5 * Math.min(wide, 1.6) * ends;
    sh.x[i] = xs[i] + nx * wob;
    sh.y[i] = ys[i] + ny * wob;
    sh.nx[i] = nx;
    sh.ny[i] = ny;
    sh.s[i] = s;
    // thin where it leaves a volcano, wider on down; never quite the same width twice
    const grow = 0.55 + 0.45 * Math.min(1, s / (220 * wide));
    const vary = 1 + Math.sin(s / 37 + seed * 2.3) * 0.16 + Math.sin(s / 13 + seed) * 0.07;
    sh.hw[i] = 11.5 * wide * grow * vary;
    // ragged banks: each side bites in + bulges out on its own
    sh.eL[i] = Math.sin(s / 19 + seed * 3.1) * 0.1 + Math.sin(s / 7.3 + seed) * 0.06 + (rnd(i, seed) - 0.5) * 0.08;
    sh.eR[i] = Math.sin(s / 17 + seed * 5.3) * 0.1 + Math.sin(s / 6.1 + seed * 2) * 0.06 + (rnd(seed, i) - 0.5) * 0.08;
  }
  // the fords: the original points' arc lengths, matched to the nearest sample
  if (r.fords.length) {
    const cum: number[] = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const scale = acc / (cum[cum.length - 1] || 1);
    for (const k of r.fords) if (k > 0 && k < pts.length - 1) sh.fords.push(Math.max(1, Math.min(n - 2, Math.round((cum[k] * scale) / STEP))));
  }
  if (shapes.size > 120) shapes.clear();
  shapes.set(key, sh);
  return sh;
}

/** Fill the band k × its width either side of its middle (from sample i0 to i1). */
function band(c: Ctx, sh: Shape, k: number, add = 0) {
  const L = (i: number) => sh.hw[i] * (k + sh.eL[i] * Math.min(1.4, k)) + add;
  const R = (i: number) => sh.hw[i] * (k + sh.eR[i] * Math.min(1.4, k)) + add;
  c.beginPath();
  c.moveTo(sh.x[0] + sh.nx[0] * L(0), sh.y[0] + sh.ny[0] * L(0));
  for (let i = 1; i < sh.n; i++) c.lineTo(sh.x[i] + sh.nx[i] * L(i), sh.y[i] + sh.ny[i] * L(i));
  for (let i = sh.n - 1; i >= 0; i--) c.lineTo(sh.x[i] - sh.nx[i] * R(i), sh.y[i] - sh.ny[i] * R(i));
  c.closePath();
  // (round caps at both ends, so where one runs into another it's one flow)
  for (const i of [0, sh.n - 1]) {
    const r = sh.hw[i] * k + add;
    if (r > 0.5) {
      c.moveTo(sh.x[i] + r, sh.y[i]);
      c.ellipse(sh.x[i], sh.y[i], r, r * 0.8, 0, 0, Math.PI * 2);
    }
  }
}

/** The middle line, smoothly (for strokes along it). */
function mid(c: Ctx, sh: Shape, off = 0) {
  c.beginPath();
  c.moveTo(sh.x[0] + sh.nx[0] * off, sh.y[0] + sh.ny[0] * off);
  for (let i = 1; i < sh.n; i++) c.lineTo(sh.x[i] + sh.nx[i] * off * (sh.hw[i] / (11.5 * sh.wide)), sh.y[i] + sh.ny[i] * off * (sh.hw[i] / (11.5 * sh.wide)));
}

/**
 * The whole lava river network, flat on the ground, in layers over every river at once (banks under all of them,
 * then the molten channels, then the shine), so a stream running into another just flows into it.
 */
export function drawLavaRivers(c: Ctx, rivers: LavaRiverLine[], t: number) {
  const list = rivers.map(shapeOf).filter((s): s is Shape => !!s);
  if (!list.length) return;
  const prev = c.globalCompositeOperation;
  c.lineCap = "round";
  c.lineJoin = "round";
  // 1. scorched ground either side, soft at its edge
  c.fillStyle = "rgba(18,10,9,0.32)";
  for (const sh of list) {
    band(c, sh, 2.3, 4);
    c.fill();
  }
  c.fillStyle = "rgba(24,13,11,0.55)";
  for (const sh of list) {
    band(c, sh, 1.7, 2);
    c.fill();
  }
  // 2. the banks: cooled black rock, lumpy
  for (const sh of list) {
    c.fillStyle = "#24140f";
    band(c, sh, 1.3, 1);
    c.fill();
    c.fillStyle = "#3a2018";
    for (let i = 3; i < sh.n - 2; i += 3) {
      const h = rnd(sh.seed + i, 3.1);
      if (h > 0.55) continue;
      const side = h < 0.27 ? 1 : -1;
      const r = sh.hw[i] * (0.22 + h * 0.4);
      const d = sh.hw[i] * 1.18 * side;
      c.beginPath();
      c.ellipse(sh.x[i] + sh.nx[i] * d, sh.y[i] + sh.ny[i] * d, r, r * 0.62, Math.atan2(sh.ny[i], sh.nx[i]), 0, Math.PI * 2);
      c.fill();
    }
  }
  // 3. the glow off it onto the banks
  c.globalCompositeOperation = "lighter";
  c.fillStyle = "rgba(255,80,20,0.16)";
  for (const sh of list) {
    band(c, sh, 1.9, 3);
    c.fill();
  }
  c.globalCompositeOperation = prev;
  // 4. the molten channel: a crusting edge, deep orange, then hot and bright toward the middle
  c.fillStyle = "#7a2410";
  for (const sh of list) {
    band(c, sh, 1.0);
    c.fill();
  }
  c.fillStyle = "#d8461a";
  for (const sh of list) {
    band(c, sh, 0.84);
    c.fill();
  }
  c.fillStyle = "#ff7d22";
  for (const sh of list) {
    band(c, sh, 0.58);
    c.fill();
  }
  c.globalCompositeOperation = "lighter";
  for (const sh of list) {
    c.fillStyle = `rgba(255,205,110,${(0.42 + Math.sin(t * 1.7 + sh.seed) * 0.08).toFixed(3)})`;
    band(c, sh, 0.26);
    c.fill();
  }
  // 5. the flow: bright glints sliding downstream, here and there across the channel
  c.strokeStyle = "rgba(255,238,175,0.5)";
  for (const sh of list) {
    const gap = 26 * Math.max(1, sh.wide * 0.6);
    const n = Math.floor(sh.len / gap);
    c.lineWidth = 1.6 * Math.min(sh.wide, 1.6);
    c.beginPath();
    for (let k = 0; k < n; k++) {
      const s = (k * gap + rnd(k, sh.seed + 4) * gap + t * 30 * (0.75 + rnd(sh.seed + 2, k) * 0.5)) % sh.len;
      const i = Math.floor(s / STEP);
      if (i < 2 || i > sh.n - 4) continue;
      const lat = (rnd(k + 3, sh.seed) - 0.5) * sh.hw[i] * 0.8;
      const ln = 1 + Math.floor(rnd(k, 7) * 2);
      c.moveTo(sh.x[i] + sh.nx[i] * lat, sh.y[i] + sh.ny[i] * lat);
      for (let q = 1; q <= ln; q++) c.lineTo(sh.x[i + q] + sh.nx[i + q] * lat, sh.y[i + q] + sh.ny[i + q] * lat);
    }
    c.stroke();
  }
  c.globalCompositeOperation = prev;
  // 6. dark crust plates floating down it
  for (const sh of list) {
    const gap = 46 * Math.max(1, sh.wide * 0.7);
    const n = Math.floor(sh.len / gap);
    for (let k = 0; k < n; k++) {
      const s = (k * gap + t * 22 * (0.8 + rnd(sh.seed, k) * 0.4)) % sh.len;
      const i = Math.min(sh.n - 1, Math.floor(s / STEP));
      if (i < 3 || i > sh.n - 3) continue;
      const lat = (rnd(k, sh.seed) - 0.5) * sh.hw[i] * 0.9;
      const r = sh.hw[i] * (0.16 + rnd(k + 9, sh.seed) * 0.16);
      const x = sh.x[i] + sh.nx[i] * lat;
      const y = sh.y[i] + sh.ny[i] * lat;
      c.fillStyle = "rgba(48,22,14,0.75)";
      c.beginPath();
      c.ellipse(x, y, r * 1.3, r * 0.75, Math.atan2(-sh.nx[i], sh.ny[i]) + rnd(k, 2) * 0.8, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "rgba(255,150,60,0.55)";
      c.lineWidth = 0.9;
      c.stroke();
    }
  }
  // 7. the fords: a row of black stepping stones across, lava glowing round them
  for (const sh of list) {
    for (const i of sh.fords) {
      const hw = sh.hw[i];
      const stones = sh.wide > 1.5 ? 4 : 3;
      for (let k = 0; k < stones; k++) {
        // (not a neat row: each one a bit up or downstream, and spaced unevenly)
        const f = ((k + 0.5) / stones - 0.5) * 2 + (rnd(i * 3 + k, sh.seed) - 0.5) * (0.5 / stones);
        const along = (rnd(i + k, sh.seed) - 0.5) * hw * 0.7;
        const d = f * hw * 0.95;
        const x = sh.x[i] + sh.nx[i] * d - sh.ny[i] * along;
        const y = sh.y[i] + sh.ny[i] * d + sh.nx[i] * along;
        const r = (5 + rnd(k, i) * 4.5) * Math.min(1.7, Math.max(1, sh.wide * 0.65));
        c.globalCompositeOperation = "lighter";
        c.fillStyle = "rgba(255,120,40,0.35)";
        c.beginPath();
        c.ellipse(x, y + 1, r * 1.45, r * 1.05, 0, 0, Math.PI * 2);
        c.fill();
        c.globalCompositeOperation = prev;
        c.fillStyle = "#1c1214";
        c.beginPath();
        c.ellipse(x, y + 1.5, r * 1.1, r * 0.78, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#3d3134";
        c.beginPath();
        c.ellipse(x - r * 0.2, y - r * 0.12, r * 0.78, r * 0.5, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "rgba(140,120,124,0.45)";
        c.beginPath();
        c.ellipse(x - r * 0.38, y - r * 0.3, r * 0.3, r * 0.17, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
}

/** One river on its own (older callers). */
export function drawLavaRiver(c: Ctx, pts: { x: number; y: number }[], fords: number[], t: number, wide = 1) {
  drawLavaRivers(c, [{ pts, fords, wide }], t);
}
