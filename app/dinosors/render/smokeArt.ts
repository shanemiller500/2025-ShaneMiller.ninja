/* ------------------------------------------------------------------ */
/*  The Smoke Monsters' art (sim/smokeMonsters.ts), drawn where they   */
/*  hover (0, 0 = the spot in the air; its shadow is drawn apart):     */
/*   • drawSmokeMonster: long + mean: a column of dark churning smoke  */
/*     pouring into a long tail, a dark head like a Lava Monster's     */
/*     with smoky horns and mean slanted ember eyes, long arms ending  */
/*     in three-pronged forks. Chasing: arms reaching, huge jaws open, */
/*     fangs and fire inside. As it gets cold it goes paler + bluer.   */
/*   • drawSmokeCloud: what the cold makes of it: a fat, fluffy white   */
/*     cloud with a sleepy little face, fading away as it drifts.      */
/*   • drawSmokeShadow: its soft shadow on the ground.                 */
/* ------------------------------------------------------------------ */
type Ctx = CanvasRenderingContext2D;

const mix = (a: number, b: number, k: number) => Math.round(a + (b - a) * k);

/**
 * A Smoke Monster: long and mean. dir: -1/1 which way it's going; (vx, vy) streams its tail out behind; chase 0..1
 * (out after someone: its forked arms reach, its jaws gape); boo 0..1 its "WOOOOO!"; cold 0..1.
 */
export function drawSmokeMonster(c: Ctx, t: number, seed: number, dir: number, vx: number, vy: number, chase: number, cold: number, boo = 0) {
  const prev = c.globalCompositeOperation;
  const sp = Math.min(1, Math.hypot(vx, vy) / 160);
  // (paler + bluer as it cools)
  const body = (k: number) => `rgba(${mix(40, 196, cold)},${mix(32, 204, cold)},${mix(34, 220, cold)},${k.toFixed(3)})`;
  const fire = 1 - cold * 0.8;
  const writhe = Math.sin(t * 2.6 + seed);
  // the long tail: a stream of smoke pouring out behind it, thinning to wisps
  const back = Math.atan2(-vy, -vx || -dir);
  const len = 9 + sp * 9;
  for (let k = 9; k >= 1; k--) {
    const d = 14 + k * len;
    const wave = Math.sin(t * 5 + k * 0.8 + seed) * (2 + k * 1.2);
    const x = Math.cos(back) * d - Math.sin(back) * wave;
    const y = 10 + Math.sin(back) * d * 0.7 + Math.cos(back) * wave + k * 1.5;
    const r = Math.max(1.5, 12 - k * 1.15);
    c.fillStyle = body(0.62 - k * 0.055);
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  c.save();
  // leaning into the way it's flying
  c.rotate(Math.max(-0.45, Math.min(0.45, (vx / 240) * 0.9)) + writhe * 0.04);
  // a pale smoky haze round it, so it stands out on the dark ash
  c.fillStyle = `rgba(${mix(150, 230, cold)},${mix(140, 236, cold)},${mix(140, 245, cold)},0.2)`;
  c.beginPath();
  c.ellipse(0, -8, 22, 38, 0, 0, Math.PI * 2);
  c.fill();
  // the heat glowing in its chest
  c.globalCompositeOperation = "lighter";
  const g = c.createRadialGradient(0, -4, 2, 0, -4, 30);
  g.addColorStop(0, `rgba(255,100,30,${(0.42 * fire).toFixed(3)})`);
  g.addColorStop(1, "rgba(255,60,10,0)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, -4, 30, 0, Math.PI * 2);
  c.fill();
  c.globalCompositeOperation = prev;
  // the long body: a column of churning smoke, narrow at the waist, pouring down into the tail
  c.fillStyle = body(0.94);
  c.beginPath();
  c.moveTo(-13, -22);
  c.quadraticCurveTo(-17 + writhe * 2, -4, -8, 12);
  c.quadraticCurveTo(-3, 24, 2 + writhe * 3, 30);
  c.quadraticCurveTo(6, 18, 9, 10);
  c.quadraticCurveTo(17 - writhe * 2, -4, 13, -22);
  c.closePath();
  c.fill();
  for (let k = 0; k < 9; k++) {
    const yy = -20 + k * 5.5;
    const side = k % 2 ? 1 : -1;
    const w = 12 - Math.abs(k - 3) * 1.6;
    c.fillStyle = body(0.8 - (k % 3) * 0.07);
    c.beginPath();
    c.arc(side * (w * 0.7) + Math.sin(t * 3 + k + seed) * 2, yy, 5.5 - k * 0.3, 0, Math.PI * 2);
    c.fill();
  }
  // the forked arms: long and thin, three-pronged claws; reaching out at whoever it's after
  for (const s of [-1, 1]) {
    const reach = chase * (s === dir ? 1 : 0.7);
    const wave = Math.sin(t * 3.6 + s * 1.3 + seed) * (5 - chase * 3);
    const sx = s * 11;
    const sy = -16;
    const ex = s * (24 + reach * 8) + wave * 0.4;
    const ey = -10 - reach * 10 + wave;
    const hx = s * (36 + reach * 16);
    const hy = -22 - reach * 12 + wave * 1.2;
    c.strokeStyle = body(0.92);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.lineWidth = 4.5;
    c.beginPath();
    c.moveTo(sx, sy);
    c.quadraticCurveTo(ex, ey + 6, hx, hy);
    c.stroke();
    // the fork: three long prongs
    const a = Math.atan2(hy - ey, hx - ex);
    c.lineWidth = 2;
    c.strokeStyle = body(1);
    for (const f of [-0.5, 0, 0.5]) {
      const pa = a + f;
      const pl = f === 0 ? 10 : 8;
      c.beginPath();
      c.moveTo(hx, hy);
      c.lineTo(hx + Math.cos(pa) * pl, hy + Math.sin(pa) * pl);
      c.stroke();
    }
    // (glowing tips)
    c.globalCompositeOperation = "lighter";
    c.fillStyle = `rgba(255,120,40,${(0.7 * fire).toFixed(3)})`;
    for (const f of [-0.5, 0, 0.5]) {
      const pa = a + f;
      const pl = f === 0 ? 10 : 8;
      c.fillRect(hx + Math.cos(pa) * pl - 1, hy + Math.sin(pa) * pl - 1, 2, 2);
    }
    c.globalCompositeOperation = prev;
  }
  // the head: a dark lump like a Lava Monster's, with smoky horns
  c.save();
  c.translate(dir * 2, -32);
  for (const s of [-1, 1]) {
    c.fillStyle = body(0.95);
    c.beginPath();
    c.moveTo(s * 6, -7);
    c.quadraticCurveTo(s * 15, -14 + Math.sin(t * 3 + s) * 1.5, s * 12, -24);
    c.quadraticCurveTo(s * 10, -15, s * 1, -9);
    c.closePath();
    c.fill();
  }
  c.fillStyle = cold > 0.5 ? body(1) : "#221816";
  c.beginPath();
  c.moveTo(-11, -6);
  c.quadraticCurveTo(-12, -11, -6, -11);
  c.lineTo(6, -11);
  c.quadraticCurveTo(12, -11, 11, -6);
  c.lineTo(10, 6);
  c.quadraticCurveTo(0, 11, -10, 6);
  c.closePath();
  c.fill();
  // mean slanted ember eyes (slits, tilted in toward the nose), no smile anywhere
  for (const s of [-1, 1]) {
    c.globalCompositeOperation = "lighter";
    const eg = c.createRadialGradient(s * 5, -3, 0, s * 5, -3, 7);
    eg.addColorStop(0, `rgba(255,170,60,${(0.85 * fire + 0.1).toFixed(3)})`);
    eg.addColorStop(1, "rgba(255,80,10,0)");
    c.fillStyle = eg;
    c.beginPath();
    c.arc(s * 5, -3, 7, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = prev;
    c.fillStyle = cold > 0.6 ? "#e8f2ff" : "#ffb23a";
    c.beginPath();
    c.moveTo(s * 1.8, -1.6);
    c.lineTo(s * 8.6, -5.6);
    c.lineTo(s * 8.2, -2.4);
    c.lineTo(s * 2.4, -0.2);
    c.closePath();
    c.fill();
  }
  // the mouth: a hard jagged line; on the chase, huge jaws gaping open, fangs and fire inside
  if (chase > 0.05) {
    const o = (5 + chase * 5) * (1 + Math.sin(t * 14) * 0.08);
    c.fillStyle = "#120806";
    c.beginPath();
    c.ellipse(0, 5 + o * 0.45, 7 + chase * 2, o, 0, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = "lighter";
    const mg = c.createRadialGradient(0, 6 + o * 0.6, 0, 0, 6 + o * 0.6, o);
    mg.addColorStop(0, `rgba(255,120,40,${(0.85 * fire).toFixed(3)})`);
    mg.addColorStop(1, "rgba(200,40,10,0)");
    c.fillStyle = mg;
    c.beginPath();
    c.ellipse(0, 6 + o * 0.5, 6, o * 0.8, 0, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = prev;
    // fangs, top + bottom
    c.fillStyle = cold > 0.5 ? "#f4f8ff" : "#e9dcc8";
    for (let k = -2; k <= 2; k++) {
      const fx = k * 2.8;
      c.beginPath();
      c.moveTo(fx - 1.3, 5 + o * 0.45 - o + 0.6);
      c.lineTo(fx + 1.3, 5 + o * 0.45 - o + 0.6);
      c.lineTo(fx, 5 + o * 0.45 - o + 4 + (k % 2 ? 0 : 1.5));
      c.closePath();
      c.fill();
      if (k > -2 && k < 2) {
        c.beginPath();
        c.moveTo(fx - 1.2, 5 + o * 1.45 - 0.6);
        c.lineTo(fx + 1.2, 5 + o * 1.45 - 0.6);
        c.lineTo(fx, 5 + o * 1.45 - 3.5);
        c.closePath();
        c.fill();
      }
    }
  } else {
    c.strokeStyle = `rgba(255,110,40,${(0.8 * fire + 0.1).toFixed(3)})`;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-5, 4.5);
    c.lineTo(-2.5, 3.5);
    c.lineTo(0, 4.8);
    c.lineTo(2.5, 3.5);
    c.lineTo(5, 4.5);
    c.stroke();
  }
  c.restore();
  c.restore();
  // sparks streaming off it
  if (fire > 0.3) {
    c.globalCompositeOperation = "lighter";
    for (let k = 0; k < 4; k++) {
      const ph = (t * 0.9 + k / 4 + seed * 0.01) % 1;
      c.fillStyle = `rgba(255,150,60,${(0.8 * (1 - ph) * fire).toFixed(3)})`;
      c.fillRect(Math.sin(seed + k * 2.1) * 12 + Math.cos(back) * ph * 30, -20 - ph * 22, 2, 2);
    }
    c.globalCompositeOperation = prev;
  }
  // "WOOOOO!"
  if (boo > 0.3) {
    c.font = "bold 13px system-ui, sans-serif";
    c.textAlign = "center";
    c.lineWidth = 3;
    c.strokeStyle = "rgba(20,12,10,0.85)";
    c.fillStyle = "#ffb04a";
    const ty = -66 - (1 - boo) * 6;
    c.strokeText("WOOOOO!", 0, ty);
    c.fillText("WOOOOO!", 0, ty);
  }
}

/** A fluffy white cloud (fade 0..1: how far it's faded away). */
export function drawSmokeCloud(c: Ctx, t: number, seed: number, fade: number) {
  const a = Math.max(0, 1 - fade);
  if (a <= 0.01) return;
  const bob = Math.sin(t * 0.8 + seed) * 2;
  c.save();
  c.translate(0, bob);
  // the soft shaded underside, then the fluffy top
  const puffs: [number, number, number][] = [[-26, 4, 15], [-12, -6, 19], [6, -10, 21], [24, -2, 16], [34, 6, 11], [-36, 8, 10], [0, 6, 18]];
  c.fillStyle = `rgba(196,206,226,${(0.85 * a).toFixed(3)})`;
  for (const [x, y, r] of puffs) {
    c.beginPath();
    c.arc(x, y + 4, r, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = `rgba(255,255,255,${(0.95 * a).toFixed(3)})`;
  for (const [x, y, r] of puffs) {
    c.beginPath();
    c.arc(x, y, r * 0.92, 0, Math.PI * 2);
    c.fill();
  }
  // a sleepy little face (it's not cross any more)
  c.strokeStyle = `rgba(110,120,150,${(0.8 * a).toFixed(3)})`;
  c.lineWidth = 1.6;
  c.lineCap = "round";
  for (const s of [-1, 1]) {
    c.beginPath();
    c.arc(s * 7, 0, 3, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();
  }
  c.beginPath();
  c.arc(0, 5, 3, 0.1 * Math.PI, 0.9 * Math.PI);
  c.stroke();
  c.fillStyle = `rgba(255,170,190,${(0.45 * a).toFixed(3)})`;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.ellipse(s * 13, 4, 3.5, 2, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

/** Its soft shadow on the ground (r: how big). */
export function drawSmokeShadow(c: Ctx, r: number, k: number) {
  c.fillStyle = `rgba(0,0,0,${(0.18 * k).toFixed(3)})`;
  c.beginPath();
  c.ellipse(0, 0, r, r * 0.4, 0, 0, Math.PI * 2);
  c.fill();
}

/** A Lava Monster's dark ritual robe, drawn over its body (W half-width, H height, from its feet at 0, 0). */
export function drawLavaRobe(c: Ctx, W: number, H: number, L: number, t: number, heat: number) {
  const sway = Math.sin(t * 1.4) * L * 0.015;
  c.fillStyle = "#17100f";
  c.beginPath();
  c.moveTo(-W * 0.95, -H * 0.86);
  c.quadraticCurveTo(0, -H * 0.98, W * 0.95, -H * 0.86);
  c.lineTo(W * 1.32 + sway, -H * 0.06);
  // a ragged hem
  for (let k = 0; k <= 6; k++) {
    const x = W * 1.32 - (k / 6) * W * 2.64 + sway;
    c.lineTo(x, -H * (k % 2 ? 0.0 : 0.05));
  }
  c.closePath();
  c.fill();
  // folds
  c.strokeStyle = "rgba(60,40,38,0.9)";
  c.lineWidth = Math.max(0.8, L * 0.012);
  for (const f of [-0.45, 0, 0.45]) {
    c.beginPath();
    c.moveTo(W * f * 0.8, -H * 0.8);
    c.lineTo(W * f * 1.2 + sway, -H * 0.06);
    c.stroke();
  }
  // glowing ember trim + a rune down the front
  const prev = c.globalCompositeOperation;
  c.globalCompositeOperation = "lighter";
  const glow = 0.5 + 0.3 * Math.sin(t * 3) * heat;
  c.strokeStyle = `rgba(255,110,30,${glow.toFixed(3)})`;
  c.lineWidth = Math.max(1, L * 0.018);
  c.beginPath();
  c.moveTo(-W * 1.3 + sway, -H * 0.04);
  c.lineTo(W * 1.3 + sway, -H * 0.04);
  c.stroke();
  c.beginPath();
  c.moveTo(W * 0.1, -H * 0.7);
  c.lineTo(W * 0.25, -H * 0.55);
  c.lineTo(W * 0.05, -H * 0.42);
  c.lineTo(W * 0.22, -H * 0.28);
  c.stroke();
  c.globalCompositeOperation = prev;
}

/** The robe's hood up over its head (hcx, hcy, hr: the head), its burning face showing out the front. */
export function drawLavaHood(c: Ctx, hcx: number, hcy: number, hr: number, t: number) {
  c.fillStyle = "#17100f";
  c.beginPath();
  c.moveTo(hcx + hr * 0.75, hcy + hr * 0.55);
  c.quadraticCurveTo(hcx + hr * 1.05, hcy - hr * 0.5, hcx + hr * 0.4, hcy - hr * 1.2);
  // the peak of the hood, flopping back
  c.quadraticCurveTo(hcx - hr * 0.6, hcy - hr * 1.55 + Math.sin(t * 1.3) * hr * 0.05, hcx - hr * 1.35, hcy - hr * 0.9);
  c.quadraticCurveTo(hcx - hr * 1.3, hcy + hr * 0.3, hcx - hr * 0.9, hcy + hr * 0.95);
  c.lineTo(hcx - hr * 0.6, hcy + hr * 0.4);
  c.quadraticCurveTo(hcx - hr * 0.85, hcy - hr * 0.6, hcx + hr * 0.1, hcy - hr * 0.85);
  c.quadraticCurveTo(hcx + hr * 0.7, hcy - hr * 0.5, hcx + hr * 0.55, hcy + hr * 0.55);
  c.closePath();
  c.fill();
  c.strokeStyle = "rgba(255,110,30,0.55)";
  c.lineWidth = Math.max(0.8, hr * 0.06);
  c.beginPath();
  c.moveTo(hcx + hr * 0.55, hcy + hr * 0.55);
  c.quadraticCurveTo(hcx + hr * 0.7, hcy - hr * 0.5, hcx + hr * 0.1, hcy - hr * 0.85);
  c.stroke();
}
