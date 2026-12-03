/* ------------------------------------------------------------------ */
/*  A Lava Monster (sim/lavaFolk.ts): a hunched, walking lump of lava.  */
/*  The body IS molten rock (yellow-white at the core, orange, deep    */
/*  red at the edges) with plates of dark cooled crust floating on it; */
/*  glowing seams between the plates, bubbles popping on its head,     */
/*  drips running off it and a glowing puddle where it stands.         */
/*                                                                     */
/*  Pose extras (set by the renderer): `heat` 0..1 (cooling: the crust */
/*  spreads + greys, the glow dies down), `sink` 0..1 (swimming in the */
/*  lava pool: it sits low in it), `wind` 0..1 (balling up lava to     */
/*  throw: the near arm goes up with a glowing ball in its fist).      */
/*  Feet at (0, 0), facing +x, L = its size (px). No canvas filters:   */
/*  the glow is one additive gradient.                                 */
/* ------------------------------------------------------------------ */
import { drawLavaHood, drawLavaRobe } from "./smokeArt";
import type { DinoPose } from "./drawDino";

type Ctx = CanvasRenderingContext2D;
type RGB = [number, number, number];

const mix = (a: RGB, b: RGB, k: number) => `rgb(${Math.round(a[0] + (b[0] - a[0]) * k)},${Math.round(a[1] + (b[1] - a[1]) * k)},${Math.round(a[2] + (b[2] - a[2]) * k)})`;

// hot … cold
const CORE: [RGB, RGB] = [[255, 236, 140], [150, 46, 16]];
const MOLTEN: [RGB, RGB] = [[255, 128, 30], [112, 30, 12]];
const EDGE: [RGB, RGB] = [[196, 40, 14], [64, 22, 14]];
const CRUST: [RGB, RGB] = [[52, 28, 22], [92, 88, 84]];
const CRUST_HI: [RGB, RGB] = [[104, 58, 40], [138, 133, 126]];

/**
 * Crust plates floating on the body: centre (fractions of W across, H up) + size (fractions of L), in the
 * order the crust spreads as it cools. Each is an irregular rounded lump (see plateShape).
 */
const PLATES: [number, number, number, number][] = [
  [-0.7, 0.5, 0.13, 0.09],
  [0.35, 0.47, 0.14, 0.08],
  [-0.25, 0.8, 0.12, 0.075],
  [0.62, 0.76, 0.11, 0.07],
  [-0.15, 0.48, 0.1, 0.07],
  [-0.78, 0.76, 0.1, 0.075],
  [0.9, 0.55, 0.08, 0.08],
  [0.15, 0.68, 0.11, 0.06],
  [-0.05, 0.94, 0.12, 0.045],
  [-0.48, 0.64, 0.08, 0.06],
  [0.5, 0.34, 0.09, 0.05],
  [-0.55, 0.34, 0.1, 0.05],
];
/** Fixed lumpy outlines for the plates (unit circle, six wobbled points each). */
const PLATE_PTS = PLATES.map((_, k) => Array.from({ length: 6 }, (_, j) => {
  const a = (j / 6) * Math.PI * 2 + k * 0.7;
  const r = 0.72 + (((k * 7 + j * 13) % 10) / 10) * 0.45;
  return [Math.cos(a) * r, Math.sin(a) * r] as [number, number];
}));

/** Add every plate up to n to the current path (one path, smooth lumps). */
function platePath(c: Ctx, n: number, W: number, H: number, L: number, grow: number, t: number) {
  for (let k = 0; k < n; k++) {
    const [px, py, rx, ry] = PLATES[k];
    const cx = px * W + Math.sin(t * 0.7 + k) * L * 0.006;
    const cy = -py * H;
    const pts = PLATE_PTS[k].map(([x, y]) => [cx + x * rx * L * grow, cy + y * ry * L * grow] as [number, number]);
    const m = (a: [number, number], b: [number, number]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
    const m0 = m(pts[pts.length - 1], pts[0]);
    c.moveTo(m0[0], m0[1]);
    for (let i = 0; i < pts.length; i++) {
      const q = m(pts[i], pts[(i + 1) % pts.length]);
      c.quadraticCurveTo(pts[i][0], pts[i][1], q[0], q[1]);
    }
    c.closePath();
  }
}

/** A wobbly blob through these points (closed). */
function blob(c: Ctx, pts: [number, number][]) {
  const n = pts.length;
  c.beginPath();
  const mid = (a: [number, number], b: [number, number]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
  const m0 = mid(pts[n - 1], pts[0]);
  c.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const m = mid(p, pts[(i + 1) % n]);
    c.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  c.closePath();
}

export function paintLava(c: Ctx, L: number, p: DinoPose, fine: boolean) {
  const t = p.t;
  const stone = !!p.stone;
  const golem = stone ? p.golem : undefined;
  const punch = Math.max(0, Math.min(1, p.punch ?? 0));
  const heat = stone ? 0 : Math.max(0, Math.min(1, p.heat ?? 1));
  const cold = 1 - heat;
  const joy = stone ? 0 : Math.max(0, Math.min(1, p.joy ?? 0));
  const sink = Math.max(0, Math.min(1, p.sink ?? 0));
  const wind = Math.max(0, Math.min(1, p.wind ?? 0));
  // the Lava King's arms + his throne (sim/lavaKing.ts); a subject kneeling to him
  const king = !!p.sword && !stone;
  // a soldier at war with the Yetis (sim/lavaWar.ts): a lava bow, or a lava spear on fire
  const archer = !king && !stone && p.arms === "bow";
  const spearman = !king && !stone && p.arms === "spear";
  const thrust = Math.max(0, Math.min(1, p.thrust ?? 0));
  const seat = Math.max(0, p.seat ?? 0);
  const swing = Math.max(0, Math.min(1, p.swing ?? 0));
  const point = Math.max(0, Math.min(1, p.point ?? 0));
  const draw = Math.max(0, Math.min(1, p.draw ?? 0));
  const heave = king ? Math.max(0, Math.min(1, p.heave ?? 0)) : 0;
  const raise = Math.max(0, Math.min(1, p.raise ?? 0));
  const kneel = Math.max(0, Math.min(1, p.kneel ?? 0));
  const H = L * 1.05;
  // charged up from a dip in a lava river (sim/lavaFolk.ts): a white-hot aura round it, throbbing
  const charge = stone ? 0 : Math.max(0, Math.min(1, p.charge ?? 0));
  if (charge > 0) {
    const prevOp = c.globalCompositeOperation;
    c.globalCompositeOperation = "lighter";
    const throb = 0.85 + Math.sin(t * 7) * 0.15;
    const ag = c.createRadialGradient(0, -H * 0.55, L * 0.1, 0, -H * 0.55, L * (0.75 + charge * 0.35));
    ag.addColorStop(0, `rgba(255,250,215,${(0.55 * charge * throb).toFixed(3)})`);
    ag.addColorStop(0.45, `rgba(255,190,80,${(0.35 * charge * throb).toFixed(3)})`);
    ag.addColorStop(1, "rgba(255,110,30,0)");
    c.fillStyle = ag;
    c.beginPath();
    c.ellipse(0, -H * 0.55, L * (0.75 + charge * 0.35), L * (0.95 + charge * 0.35), 0, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = prevOp;
  }
  const W = L * 0.38;
  // how hot it's burning right now (a slow throb, faster with its mouth open)
  const pulse = (0.8 + Math.sin(t * 2.3) * 0.15 + p.mouth * 0.15) * (0.25 + heat * 0.75);
  const step = Math.sin(p.walk) * (1 - sink);
  // cheering: it bounces on the spot
  const bob = Math.abs(Math.cos(p.walk)) * L * 0.025 * p.stride * (1 - sink) + Math.abs(Math.sin(t * 9)) * L * 0.07 * joy * (1 - sink * 0.6);
  // a statue is all stone (grey, with dark seams where the lava was)
  const core = stone ? "#9a958d" : mix(CORE[0], CORE[1], cold);
  const molten = stone ? "#86817a" : mix(MOLTEN[0], MOLTEN[1], cold);
  const edge = stone ? "#6a655f" : mix(EDGE[0], EDGE[1], cold);
  const crust = stone ? "#7d7871" : mix(CRUST[0], CRUST[1], cold);
  const crustHi = stone ? "#aaa59c" : mix(CRUST_HI[0], CRUST_HI[1], cold);

  // heat glow round it, on the ground and in the air (none for a statue)
  const prev = c.globalCompositeOperation;
  c.globalCompositeOperation = stone ? prev : "lighter";
  const g = c.createRadialGradient(0, -H * 0.4, L * 0.05, 0, -H * 0.35, L * (0.9 + sink * 0.3));
  g.addColorStop(0, `rgba(255,120,40,${(0.36 * pulse).toFixed(3)})`);
  g.addColorStop(0.55, `rgba(255,80,20,${(0.13 * pulse).toFixed(3)})`);
  g.addColorStop(1, "rgba(255,60,10,0)");
  if (!stone) {
    c.fillStyle = g;
    c.fillRect(-L, -H * 1.4, L * 2, H * 1.6);
  }
  c.globalCompositeOperation = prev;

  // the glowing puddle it leaves where it stands (not while it swims: the pool is all round it)
  if (!sink && heat > 0.2 && !stone) {
    c.fillStyle = `rgba(255,110,30,${(0.45 * heat).toFixed(3)})`;
    c.beginPath();
    c.ellipse(L * 0.02, 0, L * 0.3, L * 0.07, 0, 0, Math.PI * 2);
    c.fill();
  }

  c.save();
  if (p.lie > 0) {
    // slumped flat
    c.translate(0, -L * 0.02);
    c.scale(1 + p.lie * 0.35, 1 - p.lie * 0.55);
  }
  // swimming: it sits low in the lava (everything under the surface is cut off)
  if (sink > 0) {
    c.save();
    c.beginPath();
    c.rect(-L * 2, -H * 2, L * 4, H * 2);
    c.clip();
    c.translate(0, sink * H * 0.42 + Math.sin(t * 1.6) * L * 0.015);
  }
  c.translate(0, -bob);
  // down on one knee before the king: low, leaning in (what's below the ground is cut off)
  if (kneel > 0) {
    c.save();
    c.beginPath();
    c.rect(-L * 2, -H * 2, L * 4, H * 2 + L * 0.03);
    c.clip();
    c.translate(0, H * 0.2 * kneel);
    c.rotate(0.24 * kneel);
  }
  // on his throne: up on the seat, his legs over its edge
  if (seat > 0) c.translate(0, -seat);

  // legs: two stumpy columns of lava with crust on the shins
  const leg = (x: number, swing: number) => {
    if (seat > 0) {
      // seated: a thick thigh out along the seat, the shin down over its edge to a broad foot on the step
      const kx = x + L * 0.2;
      const ky = -H * 0.26;
      blob(c, [[x - L * 0.11, -H * 0.4], [kx + L * 0.1, ky - L * 0.1], [kx + L * 0.13, ky + L * 0.05], [kx + L * 0.1, seat - L * 0.06], [kx + L * 0.2, seat - L * 0.02], [kx + L * 0.18, seat + L * 0.02], [kx - L * 0.12, seat + L * 0.01], [kx - L * 0.11, ky + L * 0.12], [x - L * 0.09, -H * 0.16]]);
      c.fillStyle = x > 0 ? molten : edge;
      c.fill();
      // crust on the knee + down the shin, a glowing seam round it
      blob(c, [[kx - L * 0.08, ky - L * 0.02], [kx + L * 0.09, ky - L * 0.05], [kx + L * 0.08, ky + L * 0.2], [kx - L * 0.07, ky + L * 0.24]]);
      c.fillStyle = crust;
      c.fill();
      if (heat > 0.15) {
        c.strokeStyle = core;
        c.lineWidth = Math.max(1, L * 0.02);
        c.stroke();
      }
      return;
    }
    const fx = x + swing * L * 0.09;
    blob(c, [[x - L * 0.08, -H * 0.3], [x + L * 0.08, -H * 0.3], [fx + L * 0.1, -L * 0.01], [fx + L * 0.02, L * 0.02], [fx - L * 0.1, -L * 0.005]]);
    c.fillStyle = edge;
    c.fill();
    blob(c, [[x - L * 0.07, -H * 0.24], [x + L * 0.05, -H * 0.27], [fx + L * 0.08, -L * 0.05], [fx - L * 0.08, -L * 0.04]]);
    c.fillStyle = crust;
    c.fill();
  };
  leg(-L * 0.12, -step * p.stride);
  leg(L * 0.12, step * p.stride);

  // an arm: a molten club with a crust plate on the shoulder; the near one goes up to throw
  const arm = (side: number, swing: number, near: boolean, to?: { x: number; y: number }) => {
    const sx = side * W * 0.85;
    const sy = -H * 0.64;
    let hx = sx + side * L * 0.1 + swing * L * 0.12;
    let hy = -H * 0.26;
    if (to) {
      hx = to.x;
      hy = to.y;
    }
    if (joy > 0 && !(near && wind > 0) && !to) {
      // cheering: both fists up in the air, waving
      const up = joy * (0.85 + Math.sin(t * 9 + side) * 0.15);
      hx += (sx + side * L * 0.16 - hx) * up;
      hy += (-H * 1.25 - hy) * up;
    }
    if (near && wind > 0) {
      // the wind-up: back and up over its head
      hx += (-L * 0.32 - hx + sx) * wind;
      hy += (-H * 1.22 - hy) * wind;
    }
    blob(c, [[sx - L * 0.07, sy - L * 0.04], [sx + L * 0.07, sy - L * 0.02], [hx + L * 0.1, hy], [hx + L * 0.03, hy + L * 0.11], [hx - L * 0.09, hy + L * 0.04]]);
    c.fillStyle = near ? molten : edge;
    c.fill();
    blob(c, [[sx - L * 0.07, sy - L * 0.05], [sx + L * 0.08, sy - L * 0.03], [sx + L * 0.05, sy + L * 0.08], [sx - L * 0.06, sy + L * 0.07]]);
    c.fillStyle = near ? crustHi : crust;
    c.fill();
    // molten fist (with the ball it's packing, when throwing)
    c.fillStyle = core;
    c.beginPath();
    c.ellipse(hx, hy + L * 0.06, L * 0.06, L * 0.045, 0, 0, Math.PI * 2);
    c.fill();
    if (near && wind > 0) {
      const r = L * 0.14 * wind;
      const bg = c.createRadialGradient(hx - r * 0.3, hy - r * 0.3, r * 0.1, hx, hy, r);
      bg.addColorStop(0, "#fff6c0");
      bg.addColorStop(0.5, "#ffb238");
      bg.addColorStop(1, "#d8380f");
      c.fillStyle = bg;
      c.beginPath();
      c.arc(hx, hy, r, 0, Math.PI * 2);
      c.fill();
    }
    return { x: hx, y: hy + L * 0.06 };
  };
  // the king's obsidian bow, slung across his back when he isn't shooting
  if ((king || archer) && draw <= 0) obsidianBow(c, -W * 0.7, -H * 0.66, L * (king ? 0.6 : 0.5), 0.75, 0, t);
  // the far arm: his bow arm, out in front holding the bow when he draws
  const bowHand = (king || archer) && draw > 0 ? { x: W * 1.2 + L * 0.16, y: -H * 0.78 } : undefined;
  const far = arm(-1, step * p.stride, false, bowHand);

  // the body: a lumpy hunched torso of molten rock with broad shoulders (its head sits on top, below)
  // (its outline sags and bulges: lumps on the shoulders, molten tongues drooping off the bottom edge)
  const sag = stone ? 0 : Math.sin(t * 1.3) * H * 0.012;
  const body: [number, number][] = [
    [-W * 0.95, -H * 0.3], [-W * 1.14, -H * 0.46], [-W * 1.06, -H * 0.62], [-W * 0.86, -H * 0.74],
    [-W * 0.5, -H * 0.8], [-W * 0.1, -H * 0.79], [W * 0.3, -H * 0.81], [W * 0.72, -H * 0.76],
    [W * 1.04, -H * 0.66], [W * 1.16, -H * 0.5], [W * 1.02, -H * 0.38],
    [W * 0.9, -H * 0.22 + sag], [W * 0.62, -H * 0.3], [W * 0.3, -H * 0.18 - sag], [-W * 0.05, -H * 0.28],
    [-W * 0.4, -H * 0.2 + sag], [-W * 0.7, -H * 0.29],
  ];
  blob(c, body);
  const lava = c.createRadialGradient(W * 0.1, -H * 0.55, L * 0.04, 0, -H * 0.52, L * 0.55);
  lava.addColorStop(0, core);
  lava.addColorStop(0.45, molten);
  lava.addColorStop(1, edge);
  c.fillStyle = lava;
  c.fill();
  // a slow flow across the molten surface (lighter streaks drifting down it)
  if (fine && heat > 0.25 && !stone) {
    c.save();
    blob(c, body);
    c.clip();
    c.strokeStyle = core;
    c.globalAlpha = 0.35 * heat;
    c.lineWidth = Math.max(1, L * 0.02);
    c.lineCap = "round";
    c.beginPath();
    for (let k = 0; k < 4; k++) {
      const y0 = -H + ((t * 0.18 + k * 0.27) % 1) * H * 0.8;
      c.moveTo(-W * 1.1, y0);
      c.quadraticCurveTo(0, y0 + H * 0.06 * Math.sin(t + k), W * 1.1, y0 - H * 0.04);
    }
    c.stroke();
    c.restore();
  }

  // crust plates floating on it: a few when it's hot, almost all over (and bigger) when it's cold.
  // Each has a glowing seam of molten rock round it, like a lava flow cooling over.
  const plates = Math.round(PLATES.length * (0.75 + cold * 0.25));
  const grow = 1.55 + cold * 0.45;
  c.save();
  blob(c, body);
  c.clip();
  c.beginPath();
  platePath(c, plates, W, H, L, grow, t);
  if (heat > 0.15 || stone) {
    c.strokeStyle = stone ? "#4f4b46" : core;
    c.globalAlpha = 0.55 + heat * 0.45;
    c.lineWidth = Math.max(1.4, L * 0.05 * (0.35 + heat * 0.65));
    c.lineJoin = "round";
    c.stroke();
    c.globalAlpha = 1;
  }
  c.fillStyle = crust;
  c.fill();
  if (fine) {
    // a lighter sheen on each plate, and a few dark cracks across the crust as it cools
    c.beginPath();
    for (let k = 0; k < plates; k++) {
      const [px, py, rx, ry] = PLATES[k];
      c.moveTo(px * W - rx * L * 0.5 * grow, -py * H - ry * L * 0.35 * grow);
      c.quadraticCurveTo(px * W, -py * H - ry * L * 0.7 * grow, px * W + rx * L * 0.45 * grow, -py * H - ry * L * 0.3 * grow);
    }
    c.strokeStyle = crustHi;
    c.lineWidth = Math.max(0.8, L * 0.014);
    c.lineCap = "round";
    c.stroke();
    // a Stone Person: cracks right across it, more with every hit it's taken (sim/stoneFolk.ts)
    if (golem !== undefined && golem > 0) {
      c.beginPath();
      const n = Math.ceil(golem * 6);
      for (let k = 0; k < n; k++) {
        const [px, py, rx] = PLATES[(k * 3) % PLATES.length];
        c.moveTo(px * W - rx * L * 0.5, -py * H - L * 0.04);
        c.lineTo(px * W - rx * L * 0.05, -py * H + L * 0.03);
        c.lineTo(px * W + rx * L * 0.25, -py * H - L * 0.02);
        c.lineTo(px * W + rx * L * 0.55, -py * H + L * 0.05);
      }
      c.strokeStyle = "rgba(30,28,26,0.9)";
      c.lineWidth = Math.max(0.9, L * 0.016);
      c.stroke();
    }
    if (cold > 0.4) {
      c.beginPath();
      for (let k = 0; k < plates; k += 2) {
        const [px, py, rx] = PLATES[k];
        c.moveTo(px * W - rx * L * 0.3, -py * H);
        c.lineTo(px * W + rx * L * 0.1, -py * H + L * 0.02);
        c.lineTo(px * W + rx * L * 0.35, -py * H - L * 0.01);
      }
      c.strokeStyle = `rgba(150,40,14,${(0.4 + heat * 0.5).toFixed(3)})`;
      c.lineWidth = Math.max(0.6, L * 0.008);
      c.stroke();
    }
  }
  c.restore();

  // a suit of lava armour over it: obsidian plate, gold rivets, molten seams (sim/lavaArmor.ts)
  const suit = stone ? 0 : Math.max(0, Math.min(1, p.suit ?? 0));
  const armorHit = Math.max(0, Math.min(1, p.armorHit ?? 0));
  if (suit > 0) lavaSuit(c, body, W, H, L, suit, armorHit, heat, t, king);
  // a dark hooded robe for the Smoke Monsters' ritual at the hot spring (sim/smokeMonsters.ts)
  const robe = !stone && (p.robe ?? 0) > 0;
  if (robe) drawLavaRobe(c, W, H, L, t, heat);

  // the head: a lump of lava on its shoulders, a little forward (bobbing as it walks)
  const hr = L * 0.25;
  const hcx = W * 0.38 + Math.sin(p.walk) * L * 0.01;
  // (it sits down into the shoulders: no neck, just a lump of lava on a lump of lava)
  const hcy = -H * 0.8 - hr * 0.5 + (stone ? 0 : Math.sin(t * 1.7) * L * 0.008);
  const head: [number, number][] = [
    [hcx - hr * 0.95, hcy + hr * 0.15], [hcx - hr * 0.8, hcy - hr * 0.55], [hcx - hr * 0.3, hcy - hr * 0.9],
    [hcx + hr * 0.3, hcy - hr * 0.95], [hcx + hr * 0.85, hcy - hr * 0.6], [hcx + hr * 1.05, hcy],
    [hcx + hr * 0.85, hcy + hr * 0.6], [hcx + hr * 0.2, hcy + hr * 0.82], [hcx - hr * 0.55, hcy + hr * 0.7],
  ];
  blob(c, head);
  const hg = c.createRadialGradient(hcx + hr * 0.2, hcy - hr * 0.2, hr * 0.1, hcx, hcy, hr * 1.1);
  hg.addColorStop(0, core);
  hg.addColorStop(0.55, molten);
  hg.addColorStop(1, edge);
  c.fillStyle = hg;
  c.fill();
  // crust on the head too: a cap on the crown + a heavy brow, more of it as it cools
  c.save();
  blob(c, head);
  c.clip();
  c.beginPath();
  c.ellipse(hcx - hr * 0.35, hcy - hr * 0.75, hr * (0.55 + cold * 0.35), hr * (0.32 + cold * 0.25), -0.3, 0, Math.PI * 2);
  c.ellipse(hcx - hr * 0.75, hcy + hr * 0.2, hr * (0.3 + cold * 0.3), hr * (0.35 + cold * 0.2), 0, 0, Math.PI * 2);
  if (cold > 0.35 || stone) c.ellipse(hcx + hr * 0.2, hcy + hr * 0.62, hr * 0.5 * cold, hr * 0.25 * cold, 0, 0, Math.PI * 2);
  if (heat > 0.15) {
    c.strokeStyle = core;
    c.lineWidth = Math.max(1.2, L * 0.03 * (0.35 + heat * 0.65));
    c.stroke();
  }
  c.fillStyle = crust;
  c.fill();
  c.restore();
  if (fine) {
    blob(c, head);
    c.strokeStyle = "rgba(20,8,4,0.7)";
    c.lineWidth = Math.max(0.8, L * 0.013);
    c.stroke();
  }

  // bubbles swelling + popping on its head (only while it's molten)
  if (heat > 0.3 && !stone) {
    for (let k = 0; k < 3; k++) {
      const ph = (t * 0.8 + k * 0.33) % 1;
      const bx = hcx + (k - 1) * hr * 0.45;
      const by = hcy - hr * (0.78 + (k % 2) * 0.1);
      const r = L * 0.035 * Math.sin(ph * Math.PI) * heat;
      if (r < 0.4) continue;
      c.fillStyle = core;
      c.beginPath();
      c.arc(bx, by, r, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = edge;
      c.lineWidth = Math.max(0.6, L * 0.008);
      c.stroke();
    }
  }

  // drips running off it (it leaves a trail of them)
  if (heat > 0.2 && !stone) {
    c.fillStyle = molten;
    for (let i = 0; i < 4; i++) {
      const k = (t * 0.6 + i * 0.29) % 1;
      const dx = [-W * 0.98, W * 1.02, -W * 0.5, W * 0.6][i];
      const y0 = [-H * 0.55, -H * 0.62, -H * 0.3, -H * 0.32][i];
      c.globalAlpha = (1 - k) * heat;
      c.beginPath();
      c.ellipse(dx, y0 + k * H * 0.3, L * 0.022, L * 0.03 + k * L * 0.02, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  // the face, on the front of its head: two white-hot eyes under a heavy crust brow, a glowing mouth
  const fx = hcx + hr * 0.45;
  const fy = hcy - hr * 0.08;
  c.fillStyle = crust;
  c.beginPath();
  c.ellipse(fx - L * 0.02, fy - L * 0.05, L * 0.12, L * 0.035, -0.1, 0, Math.PI * 2);
  c.fill();
  const eye = p.eyesClosed ? 0.25 : 1;
  c.fillStyle = "#1a0d08";
  c.beginPath();
  for (const ex of [fx - L * 0.07, fx + L * 0.04]) {
    c.moveTo(ex + L * 0.045, fy);
    c.ellipse(ex, fy, L * 0.045, L * 0.038 * eye, 0, 0, Math.PI * 2);
  }
  c.fill();
  // (a Stone Person's eyes glow a pale icy blue: something's alive in there)
  c.fillStyle = golem !== undefined ? "#bff2ff" : stone ? "#5c5852" : heat > 0.3 ? "#fff3b0" : mix([255, 200, 120], [160, 60, 30], cold);
  c.beginPath();
  for (const ex of [fx - L * 0.07, fx + L * 0.04]) {
    c.moveTo(ex + L * 0.028, fy);
    c.ellipse(ex + L * 0.004, fy, L * 0.028, L * 0.024 * eye, 0, 0, Math.PI * 2);
  }
  c.fill();
  // (a big grin when it's cheering)
  const open = 0.014 + Math.max(p.mouth, joy * 0.7) * 0.05;
  c.fillStyle = "#1a0d08";
  c.beginPath();
  c.ellipse(fx - L * 0.01, fy + L * 0.085, L * 0.08, L * (open + 0.012), 0.08, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = stone ? "#4f4b46" : core;
  c.beginPath();
  c.ellipse(fx - L * 0.01, fy + L * 0.085, L * 0.062, L * open, 0.08, 0, Math.PI * 2);
  c.fill();

  // a horned lava helmet down to its brow (sim/lavaArmor.ts; the king wears his crown instead)
  const helm = stone || p.crown ? 0 : Math.max(0, Math.min(1, p.helm ?? 0));
  if (helm > 0) lavaHelm(c, hcx, hcy, hr, fx, fy, L, helm, armorHit, heat, t);

  // the Lava King's crown of fire, set down on his crust cap (lavaKingdom.ts)
  // (a great one now: half as big again, flaring when he gives an order or raises his sword)
  if (p.crown && !stone) fireCrown(c, hcx - hr * 0.05, hcy - hr * 0.7, hr * 1.5, t, heat, Math.max(joy, point, raise));
  // (the robe's hood up over its head, its burning face looking out)
  if (robe) drawLavaHood(c, hcx, hcy, hr, t);

  // the near arm, in front: for the king, his sword arm (or drawing the bowstring)
  let swordHand: { x: number; y: number } | undefined;
  let swordAng = 0;
  if (king) {
    const sx = W * 0.85;
    if (heave > 0) {
      // the heave: the near fist goes back and up over his head with the spear
      const e = Math.min(1, heave * 1.4);
      swordHand = { x: sx - L * 0.38 * e, y: -H * (0.7 + 0.55 * e) };
    } else if (draw > 0) swordHand = { x: W * 1.2 + L * 0.16 - L * (0.12 + draw * 0.22), y: -H * 0.76 };
    else if (swing > 0) {
      // the cut: from up over his head, down and through in front
      const s = 1 - swing;
      const e = s < 0.35 ? s / 0.35 : 1;
      swordHand = { x: sx - L * 0.05 + L * 0.45 * e, y: -H * 1.2 + H * 0.78 * e };
      swordAng = -2.1 + 2.7 * e;
    } else if (point > 0.05) {
      swordHand = { x: sx + L * 0.42, y: -H * 0.8 };
      swordAng = -0.12;
    } else if (raise > 0.05) {
      swordHand = { x: sx + L * 0.12, y: -H * 1.3 };
      swordAng = -Math.PI / 2;
    } else if (seat > 0) {
      // at rest on the throne: hand on his knee, the sword held upright
      swordHand = { x: sx + L * 0.22, y: -H * 0.42 };
      swordAng = -1.4;
    } else {
      swordHand = { x: sx + L * 0.16, y: -H * 0.34 };
      swordAng = -0.9;
    }
  }
  if (archer && draw > 0) swordHand = { x: W * 1.2 + L * 0.16 - L * (0.12 + draw * 0.22), y: -H * 0.76 };
  // the spear held level at the hip, driven forward on the thrust
  const lunge = thrust > 0 ? Math.sin(thrust * Math.PI) : 0;
  if (spearman) swordHand = { x: W * 0.85 + L * (0.1 + lunge * 0.3), y: -H * 0.56 };
  // a Stone Person's rock fist, driven out at whatever it's hitting
  if (golem !== undefined && punch > 0.05) swordHand = { x: W * 0.9 + L * (0.12 + punch * 0.32), y: -H * (0.62 - punch * 0.06) };
  // a lava-stone shield on the far arm, held up in front of it (sim/lavaShield.ts)
  const shield = stone ? 0 : Math.max(0, Math.min(1, p.shield ?? 0));
  if (shield > 0) lavaShield(c, W * 0.62, -H * 0.5, L, shield, Math.max(0, Math.min(1, p.shieldHit ?? 0)), heat, t);
  const fist = arm(1, -step * p.stride, true, swordHand);
  if (archer && draw > 0) {
    obsidianBow(c, far.x, far.y, L * 0.6, 0, draw, t);
    lavaArrow(c, fist.x, fist.y, far.x + L * 0.08, far.y, L, t);
  }
  if (spearman) lavaSpear(c, fist.x, fist.y, -0.12 + lunge * 0.08, L * 1.1, t);
  if (king) {
    if (heave > 0) {
      // a big lava spear, cocked back over his shoulder, point up and forward (the sword at his hip)
      flameSword(c, -W * 0.3, -H * 0.32, 2.1, L * 0.45, t, false);
      lavaSpear(c, fist.x, fist.y, -0.35 - heave * 0.15, L * (1.1 + heave * 0.35), t);
    } else if (draw > 0) {
      // drawing: the bow in the far fist, the string back to the near one, a lava arrow on it
      obsidianBow(c, far.x, far.y, L * 0.7, 0, draw, t);
      lavaArrow(c, fist.x, fist.y, far.x + L * 0.08, far.y, L, t);
      // (his sword in its scabbard at his hip meanwhile)
      flameSword(c, -W * 0.3, -H * 0.32, 2.1, L * 0.45, t, false);
    } else flameSword(c, fist.x, fist.y, swordAng, L * 0.62, t, true, swing);
  }

  // a dark inked edge so it reads against bright ground (one stroke)
  if (fine) {
    blob(c, body);
    c.strokeStyle = "rgba(20,8,4,0.7)";
    c.lineWidth = Math.max(0.8, L * 0.013);
    c.stroke();
  }
  if (kneel > 0) c.restore();
  c.restore();

  if (sink > 0) {
    c.restore();
    // the lava closing round it: a bright ring + slow ripples
    c.globalCompositeOperation = "lighter";
    c.fillStyle = "rgba(255,150,50,0.5)";
    c.beginPath();
    c.ellipse(0, 0, L * 0.42, L * 0.1, 0, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = prev;
    c.strokeStyle = "rgba(255,226,140,0.85)";
    c.lineWidth = Math.max(1, L * 0.02);
    for (let k = 0; k < 2; k++) {
      const ph = (t * 0.5 + k * 0.5) % 1;
      c.globalAlpha = 1 - ph;
      c.beginPath();
      c.ellipse(0, 0, L * (0.36 + ph * 0.3), L * (0.08 + ph * 0.06), 0, 0, Math.PI * 2);
      c.stroke();
    }
    c.globalAlpha = 1;
  }
}

/**
 * The Lava Monsters' hot tub (sim/lavaFolk.ts lavaTub): a ring of dark lava rocks round an oval of molten
 * lava, swirling, bubbling and steaming. Drawn flat on the ground at its centre (0, 0); rx, ry = the oval.
 */
export function drawLavaTub(c: Ctx, rx: number, ry: number, t: number) {
  // the dark scorched ground round it
  c.fillStyle = "rgba(40,22,14,0.45)";
  c.beginPath();
  c.ellipse(0, 2, rx * 1.28, ry * 1.32, 0, 0, Math.PI * 2);
  c.fill();
  // the lava: white-hot in the middle, orange, deep red at the rim
  const g = c.createRadialGradient(-rx * 0.15, -ry * 0.1, ry * 0.1, 0, 0, rx);
  g.addColorStop(0, "#fff1a8");
  g.addColorStop(0.35, "#ffb238");
  g.addColorStop(0.75, "#f0601a");
  g.addColorStop(1, "#a8260c");
  c.fillStyle = g;
  c.beginPath();
  c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
  // a slow swirl across the surface + floating crust flakes
  c.save();
  c.beginPath();
  c.ellipse(0, 0, rx * 0.96, ry * 0.94, 0, 0, Math.PI * 2);
  c.clip();
  c.strokeStyle = "rgba(255,240,170,0.55)";
  c.lineWidth = 2;
  c.lineCap = "round";
  c.beginPath();
  for (let k = 0; k < 3; k++) {
    const a = t * 0.35 + k * 2.1;
    const r = rx * (0.35 + k * 0.18);
    c.ellipse(0, 0, r, r * (ry / rx), 0, a, a + 1.4);
  }
  c.stroke();
  // glowing hot spots drifting round (molten, never solid: no stone survives in here)
  c.fillStyle = "rgba(255,236,150,0.5)";
  c.beginPath();
  for (let k = 0; k < 5; k++) {
    const a = t * 0.2 + k * 1.3;
    const r = 0.45 + (k % 3) * 0.17;
    const x = Math.cos(a) * rx * r;
    const y = Math.sin(a) * ry * r;
    c.moveTo(x + 5, y);
    c.ellipse(x, y, 5 + (k % 2) * 3, 2.5, a, 0, Math.PI * 2);
  }
  c.fill();
  // bubbles swelling up and popping
  for (let k = 0; k < 4; k++) {
    const ph = (t * 0.7 + k * 0.27) % 1;
    const bx = Math.cos(k * 2.4 + 1) * rx * 0.5;
    const by = Math.sin(k * 2.4 + 1) * ry * 0.45;
    const r = Math.sin(ph * Math.PI) * 4.5;
    if (r < 0.5) continue;
    c.fillStyle = "#fff6c0";
    c.beginPath();
    c.arc(bx, by - r * 0.4, r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "rgba(200,60,16,0.8)";
    c.lineWidth = 1;
    c.stroke();
  }
  c.restore();
  // the rim: a ring of rounded lava rocks on the bank (outside the molten oval), the near ones bigger
  const n = 16;
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + 0.1;
      const front = Math.sin(a) > 0;
      if ((pass === 0) === front) continue;
      const x = Math.cos(a) * (rx + 9);
      const y = Math.sin(a) * (ry + 7);
      const s = (front ? 9 : 7) + ((k * 7) % 4);
      c.fillStyle = front ? "#3b2a26" : "#2e211e";
      c.beginPath();
      c.ellipse(x, y - s * 0.3, s * 1.15, s * 0.75, a * 0.3, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "rgba(255,150,70,0.35)";
      c.beginPath();
      c.ellipse(x - Math.cos(a) * s * 0.35, y - s * 0.55, s * 0.6, s * 0.25, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  // steam drifting off it
  for (let k = 0; k < 3; k++) {
    const ph = (t * 0.25 + k / 3) % 1;
    c.fillStyle = `rgba(235,230,225,${(0.28 * (1 - ph)).toFixed(3)})`;
    c.beginPath();
    c.ellipse((k - 1) * rx * 0.4 + Math.sin(t + k) * 6, -ph * ry * 3.2, 10 + ph * 16, 6 + ph * 9, 0, 0, Math.PI * 2);
    c.fill();
  }
}

/**
 * The Lava King's flame sword (sim/lavaKing.ts): a hilt of black obsidian with a gold guard and pommel,
 * and a blade of living fire (white-hot by the hilt, licking orange to its point). Held at its hilt (x, y),
 * pointing along `ang`; `lit` = drawn (in its scabbard it's just black + gold); `swing` leaves a trail of
 * fire behind the cut.
 */
function flameSword(c: Ctx, x: number, y: number, ang: number, len: number, t: number, lit: boolean, swing = 0) {
  const prev = c.globalCompositeOperation;
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  if (lit && swing > 0.1) {
    // the fiery arc of the cut, sweeping behind the blade
    c.globalCompositeOperation = "lighter";
    c.fillStyle = `rgba(255,150,40,${(0.45 * swing).toFixed(3)})`;
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, len * 1.02, -1.2 * swing, 0);
    c.closePath();
    c.fill();
    c.globalCompositeOperation = prev;
  }
  const blade = lit ? len : len * 0.7;
  if (lit) {
    // the blade: fire, flickering along its length
    c.globalCompositeOperation = "lighter";
    const g = c.createLinearGradient(0, 0, blade, 0);
    g.addColorStop(0, "rgba(255,250,210,1)");
    g.addColorStop(0.3, "rgba(255,200,70,0.95)");
    g.addColorStop(0.8, "rgba(255,110,30,0.85)");
    g.addColorStop(1, "rgba(220,40,10,0)");
    c.fillStyle = g;
    const wv = blade * 0.075;
    c.beginPath();
    c.moveTo(blade * 0.08, -wv);
    for (let k = 1; k <= 5; k++) {
      const u = k / 5;
      c.lineTo(blade * (0.08 + u * 0.92), -wv * (1 - u * 0.85) - Math.sin(t * 14 + k * 1.7) * wv * 0.5);
    }
    c.lineTo(blade * 1.08, 0);
    for (let k = 5; k >= 1; k--) {
      const u = k / 5;
      c.lineTo(blade * (0.08 + u * 0.92), wv * (1 - u * 0.85) + Math.sin(t * 12 + k * 2.3) * wv * 0.4);
    }
    c.lineTo(blade * 0.08, wv);
    c.closePath();
    c.fill();
    // a white-hot core
    c.strokeStyle = "rgba(255,255,235,0.9)";
    c.lineWidth = Math.max(1, wv * 0.5);
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(blade * 0.1, 0);
    c.lineTo(blade * 0.85, 0);
    c.stroke();
    c.globalCompositeOperation = prev;
  } else {
    // in its scabbard: black, gold-tipped
    c.fillStyle = "#1c1218";
    c.fillRect(blade * 0.08, -blade * 0.05, blade * 0.92, blade * 0.1);
    c.fillStyle = "#e0a42a";
    c.fillRect(blade * 0.92, -blade * 0.055, blade * 0.08, blade * 0.11);
  }
  // the hilt: grip, gold cross-guard, a white-hot stone in the pommel
  const hl = len * 0.13;
  c.fillStyle = "#1c1218";
  c.fillRect(-hl, -hl * 0.22, hl * 1.1, hl * 0.44);
  c.fillStyle = "#e8b030";
  c.fillRect(blade * 0.04, -hl * 0.75, hl * 0.32, hl * 1.5);
  c.beginPath();
  c.arc(-hl, 0, hl * 0.3, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#fff0a0";
  c.beginPath();
  c.arc(-hl, 0, hl * 0.14, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/**
 * The Lava King's bow: a long recurved bow of black obsidian with gold tips and molten veins, held upright
 * at its grip (x, y); `ang` tips it (slung across his back); `pull` 0..1 = how far the string is drawn.
 */
function obsidianBow(c: Ctx, x: number, y: number, len: number, ang: number, pull: number, t: number) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  const h = len * 0.5;
  const bend = len * 0.16;
  // (a gold edge round the black obsidian, so it reads against anything)
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(-bend * 0.3, -h);
  c.quadraticCurveTo(bend * 1.4, -h * 0.5, bend * 0.2, 0);
  c.quadraticCurveTo(bend * 1.4, h * 0.5, -bend * 0.3, h);
  c.strokeStyle = "#e8b030";
  c.lineWidth = Math.max(2.6, len * 0.085);
  c.stroke();
  c.strokeStyle = "#1c1218";
  c.lineWidth = Math.max(1.6, len * 0.05);
  c.stroke();
  // molten veins along the limbs (a slow throb)
  c.strokeStyle = `rgba(255,140,40,${(0.6 + Math.sin(t * 2.6) * 0.2).toFixed(3)})`;
  c.lineWidth = Math.max(0.7, len * 0.02);
  c.beginPath();
  c.moveTo(bend * 0.4, -h * 0.75);
  c.quadraticCurveTo(bend * 1.1, -h * 0.45, bend * 0.35, -h * 0.1);
  c.moveTo(bend * 0.4, h * 0.75);
  c.quadraticCurveTo(bend * 1.1, h * 0.45, bend * 0.35, h * 0.1);
  c.stroke();
  // gold tips
  c.fillStyle = "#e8b030";
  for (const s of [-1, 1]) {
    c.beginPath();
    c.arc(-bend * 0.3, s * h, len * 0.035, 0, Math.PI * 2);
    c.fill();
  }
  // the string (pulled back to his hand)
  c.strokeStyle = "rgba(255,220,160,0.9)";
  c.lineWidth = Math.max(0.6, len * 0.012);
  c.beginPath();
  c.moveTo(-bend * 0.3, -h);
  c.lineTo(-bend * 0.3 - pull * len * 0.55, 0);
  c.lineTo(-bend * 0.3, h);
  c.stroke();
  c.restore();
}

/** A lava arrow nocked on the string: from the drawing hand (x0, y0) to its glowing head at (x1, y1). */
function lavaArrow(c: Ctx, x0: number, y0: number, x1: number, y1: number, L: number, t: number) {
  c.strokeStyle = "#2a1a16";
  c.lineWidth = Math.max(1, L * 0.018);
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
  const prev = c.globalCompositeOperation;
  c.globalCompositeOperation = "lighter";
  const r = L * (0.05 + Math.sin(t * 10) * 0.008);
  const g = c.createRadialGradient(x1, y1, 0, x1, y1, r * 2.2);
  g.addColorStop(0, "rgba(255,240,170,0.95)");
  g.addColorStop(0.4, "rgba(255,150,40,0.7)");
  g.addColorStop(1, "rgba(255,80,20,0)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(x1, y1, r * 2.2, 0, Math.PI * 2);
  c.fill();
  c.globalCompositeOperation = prev;
}

/**
 * The Lava King's crown (lavaKingdom.ts): a band of black obsidian rimmed in gold, set with a white-hot
 * stone, and five tongues of real fire licking up off it (they flare when he raises his fists).
 * Drawn on his head at (x, y) = the bottom of the band; hr = the head's radius.
 */
function fireCrown(c: Ctx, x: number, y: number, hr: number, t: number, heat: number, joy: number) {
  const bw = hr * 1.45;
  const bh = hr * 0.4;
  const prev = c.globalCompositeOperation;
  // the flames, behind the band's front: five tongues, the middle one tallest
  const roar = (0.65 + heat * 0.35 + joy * 0.45) * 1.2;
  c.globalCompositeOperation = "lighter";
  for (let k = 0; k < 5; k++) {
    const fx = x - bw * 0.42 + (k / 4) * bw * 0.84;
    const tall = hr * (k === 2 ? 1.05 : k % 2 ? 0.78 : 0.6) * roar * (0.85 + Math.sin(t * 11 + k * 1.9) * 0.15);
    const lean = Math.sin(t * 6 + k) * hr * 0.08;
    const fw = hr * 0.17;
    const g = c.createLinearGradient(fx, y - bh, fx, y - bh - tall);
    g.addColorStop(0, "rgba(255,246,190,0.95)");
    g.addColorStop(0.35, "rgba(255,176,48,0.9)");
    g.addColorStop(0.75, "rgba(240,72,18,0.65)");
    g.addColorStop(1, "rgba(200,30,10,0)");
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(fx - fw, y - bh * 0.6);
    c.quadraticCurveTo(fx - fw * 1.1, y - bh - tall * 0.45, fx + lean, y - bh - tall);
    c.quadraticCurveTo(fx + fw * 1.1, y - bh - tall * 0.45, fx + fw, y - bh * 0.6);
    c.closePath();
    c.fill();
  }
  // a halo of heat round the whole crown
  const hg = c.createRadialGradient(x, y - bh - hr * 0.35, hr * 0.1, x, y - bh - hr * 0.35, hr * 1.3);
  hg.addColorStop(0, `rgba(255,170,60,${(0.35 * roar).toFixed(3)})`);
  hg.addColorStop(1, "rgba(255,90,20,0)");
  c.fillStyle = hg;
  c.fillRect(x - hr * 1.4, y - bh - hr * 1.7, hr * 2.8, hr * 2.6);
  c.globalCompositeOperation = prev;
  // the band: obsidian, with five points (one under each flame)
  c.beginPath();
  c.moveTo(x - bw * 0.5, y);
  c.lineTo(x - bw * 0.5, y - bh);
  for (let k = 0; k < 5; k++) {
    const px = x - bw * 0.42 + (k / 4) * bw * 0.84;
    c.lineTo(px - bw * 0.07, y - bh);
    c.lineTo(px, y - bh - hr * (k === 2 ? 0.34 : 0.22));
    c.lineTo(px + bw * 0.07, y - bh);
  }
  c.lineTo(x + bw * 0.5, y - bh);
  c.lineTo(x + bw * 0.5, y);
  c.closePath();
  c.fillStyle = "#1c1218";
  c.fill();
  c.strokeStyle = "#f2c040";
  c.lineWidth = Math.max(1, hr * 0.07);
  c.lineJoin = "round";
  c.stroke();
  // a gold rim along the bottom, and a white-hot stone set in the front
  c.fillStyle = "#e0a42a";
  c.fillRect(x - bw * 0.5, y - bh * 0.32, bw, bh * 0.32);
  c.fillStyle = "#fff4b8";
  c.beginPath();
  c.ellipse(x, y - bh * 0.6, hr * 0.1, hr * 0.12, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#ff7a1f";
  c.beginPath();
  c.ellipse(x, y - bh * 0.6, hr * 0.05, hr * 0.07, 0, 0, Math.PI * 2);
  c.fill();
}

/**
 * The Lava King's throne (lavaKingdom.ts): a great seat of black lava stone with a tall jagged back,
 * molten seams glowing in its cracks, a fire basin burning on each arm, and two obsidian spires either side
 * with flames on top: the seat of the Lava Kingdom. Drawn standing on the ground at (0, 0).
 */
export function drawLavaThrone(c: Ctx, t: number) {
  const prev = c.globalCompositeOperation;
  // scorched ground under it all
  c.fillStyle = "rgba(40,20,12,0.5)";
  c.beginPath();
  c.ellipse(0, 4, 120, 30, 0, 0, Math.PI * 2);
  c.fill();
  // an obsidian spire, flames on top
  const spire = (sx: number, h: number) => {
    c.fillStyle = "#1e1620";
    c.beginPath();
    c.moveTo(sx - 13, 0);
    c.lineTo(sx - 8, -h * 0.55);
    c.lineTo(sx - 4, -h);
    c.lineTo(sx + 5, -h * 0.92);
    c.lineTo(sx + 9, -h * 0.5);
    c.lineTo(sx + 14, 0);
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(255,120,40,0.75)";
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(sx - 2, -h * 0.15);
    c.lineTo(sx + 2, -h * 0.4);
    c.lineTo(sx - 1, -h * 0.7);
    c.stroke();
    flame(c, sx, -h + 2, 9, 26, t + sx * 0.1);
  };
  spire(-92, 96);
  spire(92, 104);
  // the seat: a tall jagged back…
  c.fillStyle = "#2a1f24";
  c.beginPath();
  c.moveTo(-40, -20);
  c.lineTo(-44, -88);
  c.lineTo(-30, -112);
  c.lineTo(-16, -98);
  c.lineTo(0, -132);
  c.lineTo(16, -98);
  c.lineTo(30, -112);
  c.lineTo(44, -88);
  c.lineTo(40, -20);
  c.closePath();
  c.fill();
  // …molten seams in the back's cracks (a slow throb)
  const glow = 0.6 + Math.sin(t * 2.2) * 0.2;
  c.globalCompositeOperation = "lighter";
  c.strokeStyle = `rgba(255,130,40,${glow.toFixed(3)})`;
  c.lineWidth = 2.2;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(0, -122);
  c.lineTo(-6, -96);
  c.lineTo(4, -72);
  c.lineTo(-3, -40);
  c.moveTo(-30, -100);
  c.lineTo(-24, -70);
  c.moveTo(30, -100);
  c.lineTo(22, -66);
  c.stroke();
  c.globalCompositeOperation = prev;
  // the arms + the seat block in front
  c.fillStyle = "#3a2c30";
  c.fillRect(-56, -44, 22, 44);
  c.fillRect(34, -44, 22, 44);
  c.fillStyle = "#30242a";
  c.fillRect(-36, -30, 72, 30);
  c.fillStyle = "#4a3a3c";
  c.fillRect(-36, -34, 72, 6);
  c.fillRect(-58, -48, 26, 6);
  c.fillRect(32, -48, 26, 6);
  // a gold-trimmed edge along the seat
  c.fillStyle = "#d29a2a";
  c.fillRect(-36, -29, 72, 2.5);
  // fire basins on the arms
  for (const ax of [-45, 45]) {
    c.fillStyle = "#1a1216";
    c.beginPath();
    c.ellipse(ax, -50, 12, 4.5, 0, 0, Math.PI * 2);
    c.fill();
    flame(c, ax, -51, 8, 22, t * 1.1 + ax);
  }
  // a step of lava stone in front
  c.fillStyle = "#241a1e";
  c.fillRect(-48, -4, 96, 8);
}

/** A flickering tongue of fire standing on (x, y). */
function flame(c: Ctx, x: number, y: number, w: number, h: number, t: number) {
  const prev = c.globalCompositeOperation;
  c.globalCompositeOperation = "lighter";
  const tall = h * (0.85 + Math.sin(t * 9) * 0.15);
  const lean = Math.sin(t * 5) * w * 0.4;
  const g = c.createLinearGradient(x, y, x, y - tall);
  g.addColorStop(0, "rgba(255,240,170,0.95)");
  g.addColorStop(0.4, "rgba(255,160,40,0.85)");
  g.addColorStop(1, "rgba(220,40,10,0)");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(x - w, y);
  c.quadraticCurveTo(x - w * 1.1, y - tall * 0.5, x + lean, y - tall);
  c.quadraticCurveTo(x + w * 1.1, y - tall * 0.5, x + w, y);
  c.closePath();
  c.fill();
  c.globalCompositeOperation = prev;
}

/**
 * A Lava Monster's lava spear (sim/lavaWar.ts): a long black shaft held at (x, y), most of it out in front,
 * an obsidian head with molten edges, and fire streaming back off it.
 */
/**
 * A lava-stone shield, seen edge-on-ish from the side: a tall rounded slab of black basalt with a rim, a boss,
 * glowing lava in its seams, and cracks that spread as it takes blows (left 1 = whole … near 0 = about to go).
 */
const ARMOR = "#1e1620";
const ARMOR_HI = "#4a3a44";
const ARMOR_GOLD = "#e0a42a";

/**
 * A suit of lava armour, clipped to its body: a breastplate of obsidian, banded plates over its belly, gold rivets,
 * molten light in the seams; domed pauldrons with a spike on each shoulder. Worn (left < 1) it cracks, then loses
 * plates; struck, it flashes. The king's is trimmed in more gold.
 */
function lavaSuit(c: Ctx, body: [number, number][], W: number, H: number, L: number, left: number, hit: number, heat: number, t: number, king: boolean) {
  const seam = `rgba(255,${Math.round(110 + heat * 60)},30,${(0.45 + heat * 0.4 + Math.sin(t * 2.3) * 0.08).toFixed(3)})`;
  const lw = Math.max(1, L * 0.018);
  c.save();
  blob(c, body);
  c.clip();
  // the breastplate
  const g = c.createLinearGradient(-W, -H * 0.8, W * 0.8, -H * 0.3);
  g.addColorStop(0, ARMOR_HI);
  g.addColorStop(0.45, ARMOR);
  g.addColorStop(1, "#0d0a10");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-W * 0.9, -H * 0.72);
  c.quadraticCurveTo(W * 0.1, -H * 0.86, W * 1.0, -H * 0.7);
  c.lineTo(W * 0.95, -H * 0.44);
  c.quadraticCurveTo(W * 0.1, -H * 0.36, -W * 0.9, -H * 0.44);
  c.closePath();
  c.fill();
  // a ridge down the middle, catching the light
  c.strokeStyle = ARMOR_HI;
  c.lineWidth = Math.max(1, L * 0.025);
  c.beginPath();
  c.moveTo(W * 0.25, -H * 0.8);
  c.quadraticCurveTo(W * 0.32, -H * 0.6, W * 0.25, -H * 0.4);
  c.stroke();
  // banded plates over the belly (fewer as it's worn away)
  const bands = left > 0.25 ? 3 : 2;
  for (let k = 0; k < bands; k++) {
    const y = -H * (0.42 - k * 0.075);
    c.fillStyle = k % 2 ? "#17121a" : ARMOR;
    c.beginPath();
    c.moveTo(-W * 1.05, y);
    c.quadraticCurveTo(W * 0.1, y + H * 0.05, W * 1.1, y - H * 0.01);
    c.lineTo(W * 1.1, y + H * 0.065);
    c.quadraticCurveTo(W * 0.1, y + H * 0.115, -W * 1.05, y + H * 0.065);
    c.closePath();
    c.fill();
    // the molten seam showing between bands
    c.strokeStyle = seam;
    c.lineWidth = lw;
    c.beginPath();
    c.moveTo(-W * 1.05, y);
    c.quadraticCurveTo(W * 0.1, y + H * 0.05, W * 1.1, y - H * 0.01);
    c.stroke();
  }
  // the seam under the breastplate
  c.beginPath();
  c.moveTo(-W * 0.9, -H * 0.44);
  c.quadraticCurveTo(W * 0.1, -H * 0.36, W * 0.95, -H * 0.44);
  c.stroke();
  // gold trim along its top edge, rivets along it
  c.strokeStyle = ARMOR_GOLD;
  c.lineWidth = Math.max(1, L * (king ? 0.03 : 0.018));
  c.beginPath();
  c.moveTo(-W * 0.9, -H * 0.72);
  c.quadraticCurveTo(W * 0.1, -H * 0.86, W * 1.0, -H * 0.7);
  c.stroke();
  c.fillStyle = ARMOR_GOLD;
  for (let k = 0; k < 5; k++) {
    const u = (k + 0.5) / 5;
    const x = -W * 0.8 + u * W * 1.7;
    const y = -H * (0.52 - Math.sin(u * Math.PI) * 0.03);
    c.beginPath();
    c.arc(x, y, Math.max(0.8, L * 0.014), 0, Math.PI * 2);
    c.fill();
  }
  if (king) {
    // the king's: a gold sunburst on his chest
    c.strokeStyle = ARMOR_GOLD;
    c.lineWidth = Math.max(1, L * 0.012);
    c.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      c.moveTo(W * 0.25 + Math.cos(a) * L * 0.03, -H * 0.62 + Math.sin(a) * L * 0.03);
      c.lineTo(W * 0.25 + Math.cos(a) * L * 0.08, -H * 0.62 + Math.sin(a) * L * 0.08);
    }
    c.stroke();
  }
  // worn: cracks running through it, glowing
  if (left < 0.6) {
    c.strokeStyle = seam;
    c.lineWidth = lw;
    c.beginPath();
    c.moveTo(-W * 0.4, -H * 0.76);
    c.lineTo(-W * 0.2, -H * 0.62);
    c.lineTo(-W * 0.35, -H * 0.5);
    if (left < 0.35) {
      c.moveTo(W * 0.7, -H * 0.72);
      c.lineTo(W * 0.5, -H * 0.58);
      c.lineTo(W * 0.75, -H * 0.47);
    }
    c.stroke();
  }
  // struck: a flash off the plate
  if (hit > 0) {
    c.fillStyle = `rgba(255,230,180,${(hit * 0.45).toFixed(3)})`;
    c.fillRect(-W * 1.3, -H, W * 2.6, H * 0.8);
  }
  c.restore();
  // the pauldrons, domed over each shoulder, a spike on top (the far one goes first, worn right down)
  for (const side of left > 0.2 ? [-1, 1] : [1]) {
    const x = side * W * 0.9;
    const y = -H * 0.68;
    const r = L * 0.14;
    c.fillStyle = side > 0 ? ARMOR : "#141017";
    c.beginPath();
    c.ellipse(x, y, r * 1.1, r * 0.8, side * 0.25, Math.PI, Math.PI * 2);
    c.lineTo(x + r * 1.1, y + r * 0.25);
    c.lineTo(x - r * 1.1, y + r * 0.25);
    c.closePath();
    c.fill();
    c.strokeStyle = ARMOR_GOLD;
    c.lineWidth = Math.max(1, L * 0.014);
    c.beginPath();
    c.moveTo(x - r * 1.1, y + r * 0.22);
    c.lineTo(x + r * 1.1, y + r * 0.22);
    c.stroke();
    c.fillStyle = ARMOR;
    c.beginPath();
    c.moveTo(x - r * 0.22, y - r * 0.7);
    c.lineTo(x + side * r * 0.25, y - r * 1.55);
    c.lineTo(x + r * 0.22, y - r * 0.7);
    c.closePath();
    c.fill();
    c.strokeStyle = seam;
    c.lineWidth = Math.max(0.8, L * 0.01);
    c.beginPath();
    c.ellipse(x, y, r * 0.75, r * 0.5, side * 0.25, Math.PI * 1.15, Math.PI * 1.85);
    c.stroke();
  }
}

/**
 * A horned lava helmet down to its brow: an obsidian dome, a gold band at the brim, a nose guard between its
 * eyes, two great curving horns, a crest of fire along the top. Worn, it cracks; struck, it flashes.
 */
function lavaHelm(c: Ctx, hcx: number, hcy: number, hr: number, fx: number, fy: number, L: number, left: number, hit: number, heat: number, t: number) {
  const brim = fy - L * 0.075;
  // the horns (behind the dome's edge)
  for (const side of [-1, 1]) {
    const bx = side < 0 ? hcx - hr * 0.8 : hcx + hr * 0.75;
    const by = brim - hr * 0.35;
    c.fillStyle = side < 0 ? "#141017" : ARMOR_HI;
    c.beginPath();
    c.moveTo(bx - hr * 0.16, by + hr * 0.1);
    c.quadraticCurveTo(bx + side * hr * 0.75, by - hr * 0.05, bx + side * hr * 0.6, by - hr * 0.95);
    c.quadraticCurveTo(bx + side * hr * 0.45, by - hr * 0.3, bx + hr * 0.14, by - hr * 0.12);
    c.closePath();
    c.fill();
    // a gold tip
    c.fillStyle = ARMOR_GOLD;
    c.beginPath();
    c.arc(bx + side * hr * 0.6, by - hr * 0.93, Math.max(0.8, hr * 0.07), 0, Math.PI * 2);
    c.fill();
  }
  // the dome
  const g = c.createLinearGradient(hcx - hr, hcy - hr, hcx + hr, brim);
  g.addColorStop(0, ARMOR_HI);
  g.addColorStop(0.5, ARMOR);
  g.addColorStop(1, "#0d0a10");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(hcx - hr * 1.0, brim + hr * 0.25);
  c.quadraticCurveTo(hcx - hr * 1.05, hcy - hr * 1.1, hcx + hr * 0.1, hcy - hr * 1.08);
  c.quadraticCurveTo(hcx + hr * 1.1, hcy - hr * 1.0, hcx + hr * 1.08, brim);
  c.lineTo(hcx - hr * 0.4, brim + hr * 0.05);
  c.closePath();
  c.fill();
  // cheek guard at the back, down past the ear
  c.beginPath();
  c.moveTo(hcx - hr * 0.4, brim);
  c.lineTo(hcx - hr * 1.0, brim + hr * 0.25);
  c.lineTo(hcx - hr * 0.85, brim + hr * 0.75);
  c.lineTo(hcx - hr * 0.45, brim + hr * 0.6);
  c.closePath();
  c.fill();
  // the nose guard, down between its eyes
  c.beginPath();
  c.moveTo(fx - L * 0.03, brim);
  c.lineTo(fx - L * 0.005, brim);
  c.lineTo(fx - L * 0.012, fy + L * 0.045);
  c.lineTo(fx - L * 0.022, fy + L * 0.045);
  c.closePath();
  c.fill();
  // gold band round the brim, rivets on it
  c.strokeStyle = ARMOR_GOLD;
  c.lineWidth = Math.max(1, L * 0.02);
  c.beginPath();
  c.moveTo(hcx - hr * 0.95, brim + hr * 0.2);
  c.lineTo(hcx + hr * 1.08, brim);
  c.stroke();
  // a crest of fire along the top (it burns low as the helmet wears)
  const prev = c.globalCompositeOperation;
  c.globalCompositeOperation = "lighter";
  for (let k = 0; k < 4; k++) {
    const x = hcx - hr * 0.6 + k * hr * 0.38;
    const y = hcy - hr * (1.02 + Math.sin((k / 3) * Math.PI) * 0.06);
    const h = hr * (0.35 + Math.sin(t * 9 + k * 1.7) * 0.08) * (0.5 + left * 0.5) * (0.4 + heat * 0.6);
    const fg = c.createLinearGradient(x, y, x, y - h);
    fg.addColorStop(0, "rgba(255,220,140,0.9)");
    fg.addColorStop(1, "rgba(230,60,10,0)");
    c.fillStyle = fg;
    c.beginPath();
    c.moveTo(x - hr * 0.1, y);
    c.quadraticCurveTo(x, y - h * 1.2, x + hr * 0.1, y);
    c.closePath();
    c.fill();
  }
  c.globalCompositeOperation = prev;
  // worn: a glowing crack across the dome
  if (left < 0.6) {
    c.strokeStyle = "rgba(255,140,40,0.75)";
    c.lineWidth = Math.max(0.8, L * 0.012);
    c.beginPath();
    c.moveTo(hcx - hr * 0.2, hcy - hr * 1.0);
    c.lineTo(hcx, hcy - hr * 0.7);
    c.lineTo(hcx - hr * 0.15, brim);
    c.stroke();
  }
  if (hit > 0) {
    c.fillStyle = `rgba(255,230,180,${(hit * 0.45).toFixed(3)})`;
    c.beginPath();
    c.ellipse(hcx, hcy - hr * 0.5, hr * 1.1, hr * 0.7, 0, 0, Math.PI * 2);
    c.fill();
  }
}

function lavaShield(c: Ctx, x: number, y: number, L: number, left: number, hit: number, heat: number, t: number) {
  const w = L * 0.25;
  const h = L * 0.6;
  c.save();
  c.translate(x, y);
  c.rotate(0.06);
  // the slab
  const g = c.createLinearGradient(-w, -h * 0.5, w, h * 0.5);
  g.addColorStop(0, "#4a3c3d");
  g.addColorStop(0.5, "#241b1d");
  g.addColorStop(1, "#140e10");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-w * 0.8, -h * 0.5);
  c.quadraticCurveTo(0, -h * 0.62, w * 0.8, -h * 0.5);
  c.lineTo(w, h * 0.18);
  c.quadraticCurveTo(w * 0.6, h * 0.5, 0, h * 0.6);
  c.quadraticCurveTo(-w * 0.6, h * 0.5, -w, h * 0.18);
  c.closePath();
  c.fill();
  c.lineWidth = Math.max(1, L * 0.022);
  c.strokeStyle = "#0b0708";
  c.stroke();
  // glowing seams: a lava ring inside the rim + a cross (dimmer as it cools)
  const glow = (0.55 + Math.sin(t * 3.1) * 0.12) * (0.35 + heat * 0.65);
  const prev = c.globalCompositeOperation;
  c.globalCompositeOperation = "lighter";
  c.strokeStyle = `rgba(255,130,40,${glow.toFixed(3)})`;
  c.lineWidth = Math.max(0.8, L * 0.014);
  c.beginPath();
  c.moveTo(-w * 0.62, -h * 0.36);
  c.quadraticCurveTo(0, -h * 0.46, w * 0.62, -h * 0.36);
  c.lineTo(w * 0.76, h * 0.14);
  c.quadraticCurveTo(w * 0.45, h * 0.38, 0, h * 0.46);
  c.quadraticCurveTo(-w * 0.45, h * 0.38, -w * 0.76, h * 0.14);
  c.closePath();
  c.moveTo(0, -h * 0.44);
  c.lineTo(0, h * 0.44);
  c.moveTo(-w * 0.74, -h * 0.04);
  c.lineTo(w * 0.74, -h * 0.04);
  c.stroke();
  c.globalCompositeOperation = prev;
  // the boss
  c.fillStyle = "#3a2e30";
  c.beginPath();
  c.arc(0, -h * 0.04, w * 0.3, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = `rgba(255,170,70,${(glow * 0.9).toFixed(3)})`;
  c.beginPath();
  c.arc(0, -h * 0.04, w * 0.12, 0, Math.PI * 2);
  c.fill();
  // cracks: more of them the less is left
  const cracks = Math.round((1 - left) * 4 + (left < 1 ? 1 : 0));
  if (cracks > 0) {
    c.strokeStyle = "rgba(10,6,6,0.95)";
    c.lineWidth = Math.max(0.8, L * 0.012);
    const CR = [
      [0.1, -0.3, -0.35, -0.05, -0.55, 0.12],
      [-0.2, 0.25, 0.25, 0.1, 0.6, 0.3],
      [0.5, -0.4, 0.2, -0.12, 0.35, 0.18],
      [-0.6, -0.25, -0.15, -0.2, 0.05, 0.4],
      [0.05, 0.5, -0.3, 0.32, -0.7, 0.05],
    ];
    c.beginPath();
    for (let k = 0; k < Math.min(cracks, CR.length); k++) {
      const q = CR[k];
      c.moveTo(q[0] * w, q[1] * h);
      c.lineTo(q[2] * w, q[3] * h);
      c.lineTo(q[4] * w, q[5] * h);
    }
    c.stroke();
  }
  // struck: a white-hot flash across it
  if (hit > 0) {
    c.globalCompositeOperation = "lighter";
    c.fillStyle = `rgba(255,235,190,${(hit * 0.6).toFixed(3)})`;
    c.beginPath();
    c.ellipse(0, -h * 0.04, w * 1.1, h * 0.6, 0, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = prev;
  }
  c.restore();
}

export function lavaSpear(c: Ctx, x: number, y: number, ang: number, len: number, t: number) {
  const prev = c.globalCompositeOperation;
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  const back = len * 0.3;
  const tip = len * 0.7;
  // the shaft
  c.strokeStyle = "#2a1a16";
  c.lineWidth = Math.max(1.5, len * 0.035);
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(-back, 0);
  c.lineTo(tip - len * 0.1, 0);
  c.stroke();
  // glowing cracks along it
  c.strokeStyle = "rgba(255,120,40,0.7)";
  c.lineWidth = Math.max(0.6, len * 0.01);
  c.beginPath();
  c.moveTo(tip * 0.3, 0);
  c.lineTo(tip * 0.55, 0);
  c.stroke();
  // the head: a leaf of black glass with a molten edge
  const hl = len * 0.16;
  const hw = len * 0.055;
  c.fillStyle = "#16101a";
  c.beginPath();
  c.moveTo(tip - len * 0.12, 0);
  c.quadraticCurveTo(tip - hl * 0.4, -hw, tip + hl * 0.4, 0);
  c.quadraticCurveTo(tip - hl * 0.4, hw, tip - len * 0.12, 0);
  c.closePath();
  c.fill();
  c.strokeStyle = "#ff9a3a";
  c.lineWidth = Math.max(0.8, len * 0.014);
  c.stroke();
  // on fire: flames streaming back off the head
  c.globalCompositeOperation = "lighter";
  for (let k = 0; k < 3; k++) {
    const fl = len * (0.26 + k * 0.08) * (0.85 + Math.sin(t * 12 + k * 2) * 0.15);
    const g = c.createLinearGradient(tip, 0, tip - fl, 0);
    g.addColorStop(0, "rgba(255,240,170,0.9)");
    g.addColorStop(0.5, "rgba(255,150,40,0.7)");
    g.addColorStop(1, "rgba(220,40,10,0)");
    c.fillStyle = g;
    const off = (k - 1) * hw * 0.5 + Math.sin(t * 9 + k) * hw * 0.3;
    c.beginPath();
    c.moveTo(tip, off * 0.3);
    c.quadraticCurveTo(tip - fl * 0.5, off - hw * 2.6, tip - fl, off - hw * 1.6);
    c.quadraticCurveTo(tip - fl * 0.5, off + hw * 1.2, tip, off * 0.3);
    c.closePath();
    c.fill();
  }
  const hg = c.createRadialGradient(tip, 0, 0, tip, 0, len * 0.14);
  hg.addColorStop(0, "rgba(255,200,90,0.75)");
  hg.addColorStop(1, "rgba(255,90,20,0)");
  c.fillStyle = hg;
  c.fillRect(tip - len * 0.14, -len * 0.14, len * 0.28, len * 0.28);
  c.globalCompositeOperation = prev;
  c.restore();
}
