/* ------------------------------------------------------------------ */
/*  The Eye of the Volcano (sim/lavaEye.ts). The Lava Kingdom swallows */
/*  its volcano whole: a vast fortress of black volcanic glass is      */
/*  raised right round the cone, tier on tier, molten light in every   */
/*  seam, lava falls pouring down its tiers, and out of it a short     */
/*  shaft rises (not too tall: the castle is the heart of it). At the  */
/*  top a crown of curved obsidian claws holds a huge burning EYE: a   */
/*  wide almond of fire, its iris streaked like a furnace, a black     */
/*  slit pupil that turns to look about, a corona of flame round it.   */
/*  Erupting, a column of lava roars straight up out of the eye.       */
/*  Drawn with (0, 0) at the volcano's centre (the cone's foot is at   */
/*  y +150, its crater at y -150, as sprites.drawVolcano draws it).    */
/* ------------------------------------------------------------------ */
type Ctx = CanvasRenderingContext2D;

/** The foot of it all (the cone's foot) and the top of the shaft (px, up is negative). */
const FOOT = 150;
const SHAFT_TOP = -470;
/** Where the eye sits, and its size. */
export const EYE_Y = -560;
const EYE_RX = 130;
const EYE_RY = 54;
/** The whole height, foot to the claws' tips. */
const HEIGHT = FOOT - (EYE_Y - 150);

/** The fortress tiers round the cone: [bottom y, top y, half-width at the bottom, half-width at the top]. */
const TIERS: [number, number, number, number][] = [
  [FOOT, 60, 450, 380],
  [60, -30, 350, 285],
  [-30, -115, 255, 195],
  [-115, -200, 165, 120],
];
/** The shaft: half-width at its foot and at its top. */
const SHAFT_W0 = 86;
const SHAFT_W1 = 46;

const STONE = ["#2c2430", "#17121c", "#09070c"];

/** True once the fortress has risen past the crater (the cone is hidden inside it: don't draw the volcano). */
export const coversVolcano = (built: number) => revealTop(built) <= TIERS[2][1];
/** How high it's got (the y of the top of what's built). */
const revealTop = (built: number) => FOOT - HEIGHT * Math.min(1, built / 0.9);

/**
 * built 0..1 (it rises from the foot; the eye opens at the end), lit (the kingdom holds it), look = the angle
 * it's looking along the ground, erupting = lava roaring up out of the eye.
 */
export function drawEyeTower(c: Ctx, built: number, lit: boolean, look: number, t: number, erupting: boolean) {
  if (built <= 0) return;
  const prev = c.globalCompositeOperation;
  const top = revealTop(built);
  c.save();
  // (only what's been built so far: it rises from the ground up)
  c.beginPath();
  c.rect(-600, top, 1200, FOOT - top + 20);
  c.clip();
  // the scorched ground round its foot
  c.fillStyle = "rgba(20,12,10,0.45)";
  c.beginPath();
  c.ellipse(0, FOOT + 4, 500, 46, 0, 0, Math.PI * 2);
  c.fill();
  // the shaft first (the tiers stand in front of its foot)
  shaft(c, lit, t);
  for (let i = TIERS.length - 1; i >= 0; i--) tier(c, TIERS[i], i, lit, t);
  // lava falls pouring down the castle's tiers into glowing pools at the foot
  if (lit) lavaFalls(c, t);
  c.restore();
  if (built < 0.9) {
    // the top of what's going up: glowing slag
    c.fillStyle = "rgba(255,140,40,0.85)";
    c.beginPath();
    c.ellipse(0, top, widthAt(top), 6, 0, 0, Math.PI * 2);
    c.fill();
    return;
  }
  const grow = Math.min(1, (built - 0.9) / 0.1);
  // the eye's light thrown down over the top of the tower (a soft round glow)
  if (lit) {
    c.globalCompositeOperation = "lighter";
    const g = c.createRadialGradient(0, EYE_Y, 20, 0, EYE_Y, 380);
    g.addColorStop(0, `rgba(255,140,40,${(0.3 * grow).toFixed(3)})`);
    g.addColorStop(0.6, `rgba(255,80,20,${(0.08 * grow).toFixed(3)})`);
    g.addColorStop(1, "rgba(255,60,10,0)");
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, EYE_Y, 380, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = prev;
  }
  crown(c, grow, false);
  eye(c, grow, lit, look, t);
  crown(c, grow, true);
  if (erupting && lit) column(c, EYE_Y - EYE_RY - 40, t);
}

/** Where the falls come over: [tier, x as a fraction of that tier's top half-width]. Clear of the gate. */
const FALLS: [number, number][] = [
  [0, -0.62], [0, 0.55], [1, -0.4], [1, 0.72], [2, 0.3], [2, -0.75], [3, -0.25],
];

/** Molten rock spilling over the parapets and down each tier's face: bright streaks flowing down, a pool below. */
function lavaFalls(c: Ctx, t: number) {
  const prev = c.globalCompositeOperation;
  FALLS.forEach(([i, f], k) => {
    const [y0, y1, w0, w1] = TIERS[i];
    const xTop = f * w1;
    const xBot = f * w0;
    const wTop = 9;
    const wBot = 15;
    // the fall itself: a ribbon of lava down the sloping face
    const g = c.createLinearGradient(0, y1, 0, y0);
    g.addColorStop(0, "#ffd46a");
    g.addColorStop(0.35, "#ff8a26");
    g.addColorStop(1, "#d8401a");
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(xTop - wTop, y1 - 6);
    c.quadraticCurveTo(xTop - wTop - 3, (y0 + y1) / 2, xBot - wBot, y0);
    c.lineTo(xBot + wBot, y0);
    c.quadraticCurveTo(xTop + wTop + 3, (y0 + y1) / 2, xTop + wTop, y1 - 6);
    c.closePath();
    c.fill();
    c.globalCompositeOperation = "lighter";
    // bright streaks running down it
    c.strokeStyle = "rgba(255,236,160,0.75)";
    c.lineWidth = 2;
    c.beginPath();
    const H = y0 - y1;
    for (let j = 0; j < 3; j++) {
      const p = ((t * 0.9 + j / 3 + k * 0.17) % 1);
      const y = y1 + p * H;
      const x = xTop + (xBot - xTop) * p + (j - 1) * 4;
      c.moveTo(x, y);
      c.lineTo(x + (xBot - xTop) * 0.08, Math.min(y0, y + 16));
    }
    c.stroke();
    // the glow round it, and the pool it falls into
    const pg = c.createRadialGradient(xBot, y0, 2, xBot, y0, 46);
    pg.addColorStop(0, "rgba(255,150,50,0.55)");
    pg.addColorStop(1, "rgba(255,80,20,0)");
    c.fillStyle = pg;
    c.beginPath();
    c.arc(xBot, y0, 46, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = prev;
    c.fillStyle = "#ff7a24";
    c.beginPath();
    c.ellipse(xBot, y0 + 2, wBot + 12, 5, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgba(255,220,120,0.8)";
    c.beginPath();
    c.ellipse(xBot + Math.sin(t * 3 + k) * 4, y0 + 1, 6, 2, 0, 0, Math.PI * 2);
    c.fill();
  });
}

/** Half-width of the tower at height y (for the slag on top of a half-built one). */
function widthAt(y: number) {
  for (const [y0, y1, w0, w1] of TIERS) if (y <= y0 && y >= y1) return w0 + ((y0 - y) / (y0 - y1)) * (w1 - w0);
  const k = (TIERS[3][1] - y) / (TIERS[3][1] - SHAFT_TOP);
  return SHAFT_W0 + Math.min(1, k) * (SHAFT_W1 - SHAFT_W0);
}

/** One tier of the fortress round the cone: a sloped wall of black glass with a parapet, windows of fire, spikes at its ends. */
function tier(c: Ctx, [y0, y1, w0, w1]: [number, number, number, number], i: number, lit: boolean, t: number) {
  const prev = c.globalCompositeOperation;
  const g = c.createLinearGradient(-w0, 0, w0, 0);
  g.addColorStop(0, STONE[0]);
  g.addColorStop(0.5, STONE[1]);
  g.addColorStop(1, STONE[2]);
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-w0, y0);
  c.lineTo(-w1, y1);
  c.lineTo(w1, y1);
  c.lineTo(w0, y0);
  c.closePath();
  c.fill();
  // courses of masonry
  c.strokeStyle = "rgba(80,66,90,0.45)";
  c.lineWidth = 1.2;
  c.beginPath();
  for (let y = y0 - 14; y > y1 + 4; y -= 14) {
    const k = (y0 - y) / (y0 - y1);
    const hw = w0 + (w1 - w0) * k;
    c.moveTo(-hw, y);
    c.lineTo(hw, y);
  }
  c.stroke();
  // buttresses: dark ribs running up the face
  c.fillStyle = "rgba(0,0,0,0.35)";
  for (const s of [-0.7, -0.35, 0.35, 0.7]) {
    c.beginPath();
    c.moveTo(s * w0 - 10, y0);
    c.lineTo(s * w1 - 6, y1);
    c.lineTo(s * w1 + 6, y1);
    c.lineTo(s * w0 + 10, y0);
    c.closePath();
    c.fill();
  }
  // windows + seams of fire
  if (lit) {
    c.globalCompositeOperation = "lighter";
    const a = 0.6 + Math.sin(t * 2 + i) * 0.15;
    c.fillStyle = `rgba(255,150,45,${a.toFixed(3)})`;
    const yy = (y0 + y1) / 2;
    const k = 0.5;
    const hw = w0 + (w1 - w0) * k;
    for (let x = -hw + 40; x < hw - 30; x += 52) {
      if (Math.abs(x) < 30 && i < 3) continue;
      c.fillRect(x - 3, yy - 10, 6, 14);
    }
    c.strokeStyle = `rgba(255,110,30,${(a * 0.7).toFixed(3)})`;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(-w1 * 0.9, y1 + 4);
    c.lineTo(w1 * 0.9, y1 + 4);
    c.stroke();
    c.globalCompositeOperation = prev;
  }
  // the gate at the foot of the lowest tier
  if (i === 0) {
    c.fillStyle = lit ? "#ff8a2a" : "#120c0e";
    c.beginPath();
    c.moveTo(-34, y0);
    c.lineTo(-34, y0 - 46);
    c.quadraticCurveTo(0, y0 - 80, 34, y0 - 46);
    c.lineTo(34, y0);
    c.closePath();
    c.fill();
    c.strokeStyle = "#0a0709";
    c.lineWidth = 3;
    c.beginPath();
    for (const x of [-20, -7, 7, 20]) {
      c.moveTo(x, y0);
      c.lineTo(x, y0 - 60 + Math.abs(x) * 0.6);
    }
    c.stroke();
  }
  // the parapet along the top, and a spike at each end
  c.fillStyle = "#3a3040";
  c.fillRect(-w1 - 8, y1 - 6, (w1 + 8) * 2, 8);
  c.fillStyle = STONE[1];
  for (let x = -w1 - 8; x < w1 + 4; x += 20) c.fillRect(x, y1 - 16, 11, 10);
  for (const s of [-1, 1]) {
    c.fillStyle = "#120e16";
    c.beginPath();
    c.moveTo(s * (w1 - 4), y1 - 4);
    c.lineTo(s * (w1 + 14), y1 - 4);
    c.lineTo(s * (w1 + 22), y1 - 70);
    c.closePath();
    c.fill();
    if (lit) {
      c.globalCompositeOperation = "lighter";
      flame(c, s * (w1 + 21), y1 - 68, 6, 22, t + i + s);
      c.globalCompositeOperation = prev;
    }
  }
}

/** The shaft towering up out of the fortress: ribbed black glass, narrowing, fins of obsidian, molten seams. */
function shaft(c: Ctx, lit: boolean, t: number) {
  const prev = c.globalCompositeOperation;
  const y0 = TIERS[3][1] + 10;
  const y1 = SHAFT_TOP;
  const g = c.createLinearGradient(-SHAFT_W0, 0, SHAFT_W0, 0);
  g.addColorStop(0, STONE[0]);
  g.addColorStop(0.45, STONE[1]);
  g.addColorStop(1, STONE[2]);
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-SHAFT_W0, y0);
  // (jagged edges: plates of glass stepping in)
  for (let y = y0; y >= y1; y -= 36) {
    const k = (y0 - y) / (y0 - y1);
    const hw = SHAFT_W0 + (SHAFT_W1 - SHAFT_W0) * k;
    c.lineTo(-hw, y);
    c.lineTo(-hw + 6, y - 18);
  }
  // the flare under the claws
  c.lineTo(-SHAFT_W1 - 34, y1 - 40);
  c.lineTo(SHAFT_W1 + 34, y1 - 40);
  for (let y = y1; y <= y0; y += 36) {
    const k = (y0 - y) / (y0 - y1);
    const hw = SHAFT_W0 + (SHAFT_W1 - SHAFT_W0) * k;
    c.lineTo(hw - 6, y - 18);
    c.lineTo(hw, y);
  }
  c.lineTo(SHAFT_W0, y0);
  c.closePath();
  c.fill();
  // ribs
  c.strokeStyle = "rgba(90,76,104,0.55)";
  c.lineWidth = 1.5;
  c.beginPath();
  for (const s of [-0.6, -0.2, 0.2, 0.6]) {
    c.moveTo(s * SHAFT_W0, y0);
    c.lineTo(s * SHAFT_W1, y1);
  }
  c.stroke();
  // fins jutting out every so often
  c.fillStyle = "#100c14";
  for (let y = y0 - 120; y > y1 + 60; y -= 170) {
    const k = (y0 - y) / (y0 - y1);
    const hw = SHAFT_W0 + (SHAFT_W1 - SHAFT_W0) * k;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * hw, y + 20);
      c.lineTo(s * (hw + 40), y - 30);
      c.lineTo(s * hw, y - 14);
      c.closePath();
      c.fill();
    }
  }
  if (lit) {
    c.globalCompositeOperation = "lighter";
    // a molten seam up the middle, throbbing, and windows of fire
    const a = 0.55 + Math.sin(t * 2.2) * 0.2;
    c.strokeStyle = `rgba(255,120,35,${a.toFixed(3)})`;
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(0, y0);
    for (let y = y0; y > y1; y -= 40) c.lineTo(((y / 40) % 2 ? 1 : -1) * 6, y - 20);
    c.stroke();
    c.fillStyle = `rgba(255,160,50,${(a + 0.15).toFixed(3)})`;
    for (let y = y0 - 70; y > y1 + 40; y -= 95) {
      c.fillRect(-26, y, 5, 12);
      c.fillRect(21, y - 30, 5, 12);
    }
    c.globalCompositeOperation = prev;
  }
}

/** The crown: six great curved claws of obsidian closing round the eye (the far ones, or the near ones). */
function crown(c: Ctx, grow: number, near: boolean) {
  const n = 6;
  const base = SHAFT_TOP - 40;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + Math.PI / 2 + Math.PI / n;
    const front = Math.sin(a) > 0;
    if (front !== near) continue;
    const bx = Math.cos(a) * 70;
    const by = base + Math.sin(a) * 16;
    const h = (210 + (front ? 0 : 30)) * grow;
    const side = bx >= 0 ? 1 : -1;
    // a great horn: thick at the root, sweeping out round the eye, then hooking back in to a point
    const midX = side * (Math.abs(bx) * 1.4 + 120);
    const tipX = side * (Math.abs(bx) * 0.7 + 50);
    const tipY = by - h;
    c.fillStyle = front ? "#1b1522" : "#0e0a12";
    c.beginPath();
    c.moveTo(bx - 30 * side, by + 6);
    c.bezierCurveTo(midX + 40 * side, by - h * 0.25, midX + 30 * side, by - h * 0.8, tipX, tipY);
    c.bezierCurveTo(midX - 6 * side, by - h * 0.72, midX - 20 * side, by - h * 0.3, bx + 26 * side, by + 6);
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(110,90,124,0.7)";
    c.lineWidth = 1.5;
    c.stroke();
  }
}

/** The Eye: a wide almond of fire with a furnace-streaked iris, a black slit pupil looking about, flames round it. */
function eye(c: Ctx, grow: number, lit: boolean, look: number, t: number) {
  const prev = c.globalCompositeOperation;
  const open = Math.min(1, grow * 1.4) * (lit ? 1 : 0.18);
  const rx = EYE_RX * (0.6 + 0.4 * grow);
  const ry = EYE_RY * open;
  const y = EYE_Y;
  // a halo of fire round it
  if (lit) {
    c.globalCompositeOperation = "lighter";
    const hg = c.createRadialGradient(0, y, rx * 0.3, 0, y, rx * 2.1);
    hg.addColorStop(0, `rgba(255,170,60,${(0.55 * grow).toFixed(3)})`);
    hg.addColorStop(0.5, `rgba(255,90,20,${(0.22 * grow).toFixed(3)})`);
    hg.addColorStop(1, "rgba(255,50,10,0)");
    c.fillStyle = hg;
    c.fillRect(-rx * 2.2, y - rx * 2.2, rx * 4.4, rx * 4.4);
    // the corona: tongues of flame all round the lids
    for (let k = 0; k < 22; k++) {
      const a = (k / 22) * Math.PI * 2;
      const ex = Math.cos(a) * rx * 0.98;
      const ey = y + Math.sin(a) * (ry + 6) * 1.05;
      const len = (22 + Math.abs(Math.cos(a)) * 12 + Math.sin(t * 7 + k * 1.3) * 8) * grow;
      const ox = Math.cos(a) * 0.55;
      const oy = Math.sin(a) * 1.2 - 0.25;
      const g = c.createLinearGradient(ex, ey, ex + ox * len, ey + oy * len);
      g.addColorStop(0, "rgba(255,210,100,0.85)");
      g.addColorStop(1, "rgba(230,60,10,0)");
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(ex - oy * 7, ey + ox * 7);
      c.quadraticCurveTo(ex + ox * len * 0.6 + Math.sin(t * 6 + k) * 4, ey + oy * len * 0.6, ex + ox * len, ey + oy * len);
      c.quadraticCurveTo(ex + ox * len * 0.4, ey + oy * len * 0.4, ex + oy * 7, ey - ox * 7);
      c.closePath();
      c.fill();
    }
    c.globalCompositeOperation = prev;
  }
  // the almond: sharp corners, full in the middle
  const almond = () => {
    c.beginPath();
    c.moveTo(-rx, y);
    c.bezierCurveTo(-rx * 0.5, y - ry * 1.35, rx * 0.5, y - ry * 1.35, rx, y);
    c.bezierCurveTo(rx * 0.5, y + ry * 1.35, -rx * 0.5, y + ry * 1.35, -rx, y);
    c.closePath();
  };
  c.save();
  almond();
  c.clip();
  // the iris fills it: white-hot at the heart, orange, blood red at the rim
  const ig = c.createRadialGradient(0, y, 3, 0, y, rx);
  ig.addColorStop(0, lit ? "#fffbe0" : "#5a3c30");
  ig.addColorStop(0.18, lit ? "#ffd25a" : "#4a2e24");
  ig.addColorStop(0.5, lit ? "#ff7a1c" : "#33201a");
  ig.addColorStop(0.85, lit ? "#b8260a" : "#1e1210");
  ig.addColorStop(1, lit ? "#4a0a04" : "#100a08");
  c.fillStyle = ig;
  c.fillRect(-rx, y - ry * 1.4, rx * 2, ry * 2.8);
  // furnace streaks radiating out from the pupil, slowly turning
  const px = Math.cos(look) * rx * 0.33;
  const py = Math.sin(look) * ry * 0.3;
  if (lit) {
    c.globalCompositeOperation = "lighter";
    c.lineCap = "round";
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2 + Math.sin(t * 0.4) * 0.1;
      const r0 = 14 + (k % 3) * 4;
      const r1 = rx * (0.55 + ((k * 7) % 5) * 0.08);
      c.strokeStyle = k % 2 ? "rgba(255,230,140,0.35)" : "rgba(255,120,30,0.4)";
      c.lineWidth = k % 2 ? 1.2 : 2;
      c.beginPath();
      c.moveTo(px + Math.cos(a) * r0, y + py + Math.sin(a) * r0 * 0.5);
      c.lineTo(px + Math.cos(a) * r1, y + py + Math.sin(a) * r1 * 0.5);
      c.stroke();
    }
    c.globalCompositeOperation = prev;
  }
  // the pupil: a tall black slit (it flares a little wider now and then), a hot rim round it
  const wide = 7 + Math.max(0, Math.sin(t * 0.7)) * 5;
  c.fillStyle = lit ? "rgba(255,240,170,0.6)" : "rgba(80,60,50,0.5)";
  c.beginPath();
  c.ellipse(px, y + py, wide + 4, ry * 1.35 + 6, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#050203";
  c.beginPath();
  c.moveTo(px, y + py - ry * 1.4 - 4);
  c.quadraticCurveTo(px + wide * 1.6, y + py, px, y + py + ry * 1.4 + 4);
  c.quadraticCurveTo(px - wide * 1.6, y + py, px, y + py - ry * 1.4 - 4);
  c.closePath();
  c.fill();
  c.restore();
  // the lids' burning edge
  almond();
  c.strokeStyle = lit ? "rgba(255,226,140,0.95)" : "rgba(90,60,50,0.8)";
  c.lineWidth = 3;
  c.stroke();
}

/** The eruption going straight up: a roaring column of lava into the sky, blobs flung off its sides. */
function column(c: Ctx, y0: number, t: number) {
  const prev = c.globalCompositeOperation;
  c.globalCompositeOperation = "lighter";
  const H = 1400;
  for (let k = 0; k < 3; k++) {
    const w = 30 - k * 8;
    const sway = Math.sin(t * 3 + k) * 6;
    const g = c.createLinearGradient(0, y0, 0, y0 - H);
    g.addColorStop(0, k === 2 ? "rgba(255,250,210,0.95)" : "rgba(255,170,50,0.85)");
    g.addColorStop(0.5, "rgba(255,110,30,0.6)");
    g.addColorStop(1, "rgba(200,40,10,0)");
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(-w, y0);
    c.quadraticCurveTo(-w * 1.6 + sway, y0 - H * 0.5, -w * 2.6 + sway, y0 - H);
    c.lineTo(w * 2.6 + sway, y0 - H);
    c.quadraticCurveTo(w * 1.6 + sway, y0 - H * 0.5, w, y0);
    c.closePath();
    c.fill();
  }
  c.fillStyle = "rgba(255,170,60,0.9)";
  for (let k = 0; k < 14; k++) {
    const ph = (t * 0.9 + k * 0.113) % 1;
    const side = k % 2 ? 1 : -1;
    const x = side * (24 + ph * 140 * (1 + (k % 3) * 0.4));
    const y = y0 - 100 - ph * 700 + ph * ph * 560;
    c.beginPath();
    c.arc(x, y, 5 + (k % 3), 0, Math.PI * 2);
    c.fill();
  }
  c.globalCompositeOperation = prev;
}

/** A flickering tongue of fire standing on (x, y) (drawn additive by the caller). */
function flame(c: Ctx, x: number, y: number, w: number, h: number, t: number) {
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
}
