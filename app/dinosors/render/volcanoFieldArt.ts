/* ------------------------------------------------------------------ */
/*  The volcano field's art (sim/volcanoField.ts):                     */
/*   • drawFieldCone: a tall, steep, jagged volcano of black basalt,   */
/*     lit from the left, cut by gullies, glowing lava running down    */
/*     its flanks (one channel right down the front to where its river */
/*     starts), a burning crater, and a plume of smoke. It shakes and   */
/*     smokes harder as it's about to blow, then throws a fountain of  */
/*     fire. Drawn at its foot (0, 0), pointing up.                    */
/*   • drawLavaRiver: the river flat on the ground, a smooth line      */
/*     through its tiles: dark crusted banks, a glowing molten middle  */
/*     and bright ripples flowing downstream; its fords crusted black. */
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

/**
 * A lava river through these points (px, from its source down), with fords at `fords` (indices into pts),
 * `wide` times as wide as a stream (the great river is about 2.6). Drawn flat on the ground.
 */
export function drawLavaRiver(c: Ctx, pts: { x: number; y: number }[], fords: number[], t: number, wide = 1) {
  if (pts.length < 2) return;
  const prev = c.globalCompositeOperation;
  const path = () => {
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let k = 1; k < pts.length - 1; k++) {
      const mx = (pts[k].x + pts[k + 1].x) / 2;
      const my = (pts[k].y + pts[k + 1].y) / 2;
      c.quadraticCurveTo(pts[k].x, pts[k].y, mx, my);
    }
    c.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  };
  c.lineCap = "round";
  c.lineJoin = "round";
  // scorched, crusted banks
  c.strokeStyle = "rgba(26,14,12,0.85)";
  c.lineWidth = 30 * wide;
  path();
  c.stroke();
  c.strokeStyle = "rgba(60,30,22,0.9)";
  c.lineWidth = 22 * wide;
  path();
  c.stroke();
  // the molten middle, glowing
  c.globalCompositeOperation = "lighter";
  c.strokeStyle = "rgba(255,90,20,0.35)";
  c.lineWidth = 34 * wide;
  path();
  c.stroke();
  c.globalCompositeOperation = prev;
  c.strokeStyle = "#e8531a";
  c.lineWidth = 15 * wide;
  path();
  c.stroke();
  c.strokeStyle = "#ff9a2e";
  c.lineWidth = 9 * wide;
  path();
  c.stroke();
  // bright ripples flowing downstream, and darker crust floating on it
  c.globalCompositeOperation = "lighter";
  c.setLineDash([6 * wide, 22 * wide]);
  c.lineDashOffset = -t * 26;
  c.strokeStyle = "rgba(255,240,170,0.85)";
  c.lineWidth = 4 * wide;
  path();
  c.stroke();
  c.globalCompositeOperation = prev;
  c.setLineDash([3 * wide, 41 * wide]);
  c.lineDashOffset = -t * 18 + 11;
  c.strokeStyle = "rgba(40,18,12,0.55)";
  c.lineWidth = 7 * wide;
  path();
  c.stroke();
  c.setLineDash([]);
  // the fords: crusted over black, a few cracks glowing
  for (const k of fords) {
    const p = pts[k];
    if (!p) continue;
    const q = pts[Math.min(pts.length - 1, k + 1)];
    const o = pts[Math.max(0, k - 1)];
    const ang = Math.atan2(q.y - o.y, q.x - o.x);
    c.save();
    c.translate(p.x, p.y);
    c.rotate(ang);
    c.scale(wide, wide);
    c.fillStyle = "#231719";
    c.beginPath();
    c.ellipse(0, 0, 15, 17, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgba(80,62,66,0.7)";
    c.beginPath();
    c.ellipse(-3, -3, 9, 10, 0, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = "lighter";
    c.strokeStyle = `rgba(255,120,40,${(0.45 + Math.sin(t * 3 + k) * 0.15).toFixed(3)})`;
    c.lineWidth = 1.2 * wide;
    c.beginPath();
    c.moveTo(-10, -4);
    c.lineTo(-2, 1);
    c.lineTo(6, -3);
    c.moveTo(-2, 1);
    c.lineTo(1, 9);
    c.stroke();
    c.globalCompositeOperation = prev;
    c.restore();
  }
}
