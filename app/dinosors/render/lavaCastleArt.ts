/* ------------------------------------------------------------------ */
/*  The Lava Castle (sim/lavaKingdom.ts): a ring of lava-stone towers  */
/*  joined by walls round the volcano, a lava thrower on every tower.  */
/*  Black basalt blocks with molten mortar glowing between them; cold  */
/*  (the kingdom has fallen) the glow is gone and the throwers are out.*/
/*  Each piece is drawn standing on the ground at (0, 0).              */
/* ------------------------------------------------------------------ */
type Ctx = CanvasRenderingContext2D;

const STONE = "#2b2126";
const STONE_HI = "#45363a";
const STONE_LO = "#1b1418";

/** The glowing mortar between the blocks (none when cold). */
function mortar(lit: boolean, t: number, k = 0) {
  if (!lit) return "rgba(70,56,58,0.9)";
  const a = 0.65 + Math.sin(t * 2 + k) * 0.18;
  return `rgba(255,${120 + Math.round(Math.sin(t * 1.3 + k) * 20)},40,${a.toFixed(3)})`;
}

/** Rows of basalt blocks with glowing seams, in the box (x, y, w, h); y is the top. */
function blocks(c: Ctx, x: number, y: number, w: number, h: number, lit: boolean, t: number, seed: number) {
  c.fillStyle = STONE;
  c.fillRect(x, y, w, h);
  const rowH = 11;
  c.strokeStyle = mortar(lit, t, seed);
  c.lineWidth = lit ? 1.6 : 1;
  c.beginPath();
  for (let r = 0, yy = y + h; yy > y; r++, yy -= rowH) {
    c.moveTo(x, yy);
    c.lineTo(x + w, yy);
    const off = (r + seed) % 2 ? 0 : 9;
    for (let xx = x + off; xx < x + w; xx += 18) {
      c.moveTo(xx, yy);
      c.lineTo(xx, Math.max(y, yy - rowH));
    }
  }
  c.stroke();
  // a lighter face on the left of each block row (the light comes from the upper left)
  c.fillStyle = "rgba(255,255,255,0.05)";
  c.fillRect(x, y, w * 0.35, h);
}

/** A flickering flame on (x, y). */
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

/** Glowing bits being set in place on a piece going up. */
function working(c: Ctx, w: number, top: number, t: number) {
  const prev = c.globalCompositeOperation;
  c.globalCompositeOperation = "lighter";
  for (let k = 0; k < 3; k++) {
    const ph = (t * 1.5 + k * 0.33) % 1;
    c.fillStyle = `rgba(255,170,60,${(0.8 * (1 - ph)).toFixed(3)})`;
    c.beginPath();
    c.arc(-w * 0.35 + k * w * 0.35, top - ph * 14, 2.2, 0, Math.PI * 2);
    c.fill();
  }
  c.globalCompositeOperation = prev;
}

/**
 * A wall block of the castle: a stretch of basalt wall with crenellations. `built` 0..1 raises it from the
 * ground; `lit` = the kingdom holds it.
 */
export function drawLavaWall(c: Ctx, built: number, lit: boolean, t: number, seed: number) {
  if (built <= 0) return;
  const W = 40;
  const H = 46 * built;
  // shadow on the ground
  c.fillStyle = "rgba(20,10,8,0.35)";
  c.beginPath();
  c.ellipse(0, 2, W * 0.62, 7, 0, 0, Math.PI * 2);
  c.fill();
  blocks(c, -W / 2, -H, W, H, lit, t, seed);
  c.fillStyle = STONE_LO;
  c.fillRect(-W / 2, -H, W, 3);
  if (built >= 1) {
    // the battlements along the top
    c.fillStyle = STONE_HI;
    for (let k = 0; k < 3; k++) c.fillRect(-W / 2 + k * 15, -H - 8, 10, 8);
    c.fillStyle = STONE_LO;
    c.fillRect(-W / 2, -H - 1, W, 2);
  } else working(c, W, -H, t + seed);
}

/**
 * A tower of the castle with a lava thrower on top: a squat round basalt tower, glowing slit windows, a
 * crenellated top, and on it a great iron-black cradle of molten lava with a throwing arm. `since` = seconds
 * since it last threw (the arm whips over, then winds back and a new ball wells up).
 */
export function drawLavaTower(c: Ctx, built: number, lit: boolean, t: number, seed: number, since: number) {
  if (built <= 0) return;
  const W = 60;
  const H = 96 * built;
  const prev = c.globalCompositeOperation;
  // a glow at its foot + its shadow
  c.fillStyle = "rgba(20,10,8,0.4)";
  c.beginPath();
  c.ellipse(0, 3, W * 0.75, 12, 0, 0, Math.PI * 2);
  c.fill();
  // the round body (a little wider at the foot)
  c.save();
  c.beginPath();
  c.moveTo(-W / 2 - 5, 0);
  c.lineTo(-W / 2, -H);
  c.lineTo(W / 2, -H);
  c.lineTo(W / 2 + 5, 0);
  c.closePath();
  c.clip();
  blocks(c, -W / 2 - 5, -H, W + 10, H, lit, t, seed);
  // round shading: dark on the right
  const sh = c.createLinearGradient(-W / 2, 0, W / 2, 0);
  sh.addColorStop(0, "rgba(255,255,255,0.06)");
  sh.addColorStop(0.6, "rgba(0,0,0,0)");
  sh.addColorStop(1, "rgba(0,0,0,0.35)");
  c.fillStyle = sh;
  c.fillRect(-W, -H, W * 2, H);
  c.restore();
  // a door at the foot and slit windows, glowing
  c.fillStyle = lit ? "#ff9a3a" : "#120c0e";
  c.beginPath();
  c.moveTo(-9, 0);
  c.lineTo(-9, -Math.min(H, 20));
  c.quadraticCurveTo(0, -Math.min(H, 30), 9, -Math.min(H, 20));
  c.lineTo(9, 0);
  c.closePath();
  c.fill();
  if (H > 60) {
    c.fillRect(-14, -58, 4, 12);
    c.fillRect(10, -58, 4, 12);
  }
  if (built < 1) {
    working(c, W, -H, t + seed);
    return;
  }
  // the crenellated top
  c.fillStyle = STONE_HI;
  c.fillRect(-W / 2 - 4, -H - 6, W + 8, 7);
  c.fillStyle = STONE;
  for (let k = 0; k < 5; k++) c.fillRect(-W / 2 - 4 + k * 14, -H - 15, 9, 10);
  // the lava thrower: a cradle on a post, a throwing arm, and lava welling up in its cup
  const top = -H - 6;
  c.fillStyle = STONE_LO;
  c.fillRect(-5, top - 18, 10, 18);
  // the arm: just after a throw it's whipped over forward; it winds back over ~1.5 s
  const swing = lit ? Math.max(0, 1 - since / 0.35) : 0;
  const back = lit ? Math.min(1, Math.max(0, (since - 0.35) / 1.2)) : 1;
  const ang = -0.5 - (1 - back) * 1.4 + swing * 1.9;
  const ax = Math.cos(ang - Math.PI / 2) * 34;
  const ay = Math.sin(ang - Math.PI / 2) * 34;
  c.strokeStyle = "#1a1214";
  c.lineWidth = 5;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(-ax * 0.35, top - 16 - ay * 0.35);
  c.lineTo(ax, top - 16 + ay);
  c.stroke();
  // the cup at the end of the arm
  const cx = ax;
  const cy = top - 16 + ay;
  c.fillStyle = "#151012";
  c.beginPath();
  c.ellipse(cx, cy, 9, 5, ang, 0, Math.PI * 2);
  c.fill();
  // lava in the cup (a ball wells up as it winds back)
  const full = lit ? back : 0;
  if (full > 0.05) {
    c.globalCompositeOperation = "lighter";
    const r = 3 + full * 5;
    const g = c.createRadialGradient(cx - 1, cy - 2, 0.5, cx, cy - 1, r);
    g.addColorStop(0, "#fff4b8");
    g.addColorStop(0.5, "#ffb238");
    g.addColorStop(1, "#d8380f");
    c.fillStyle = g;
    c.beginPath();
    c.arc(cx, cy - 1, r, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = prev;
  }
  // braziers on the corners of the top
  if (lit) {
    flame(c, -W / 2 + 1, -H - 15, 4.5, 15, t + seed);
    flame(c, W / 2 - 1, -H - 15, 4.5, 15, t * 1.1 + seed + 2);
  }
}

/**
 * A gatehouse of the river wall (sim/lavaLands.ts): two squat basalt towers either side of a great arch of
 * black glass, a glowing grille in it, a lava-fire burning over the keystone. `built` 0..1 raises it.
 */
export function drawLavaGate(c: Ctx, built: number, lit: boolean, t: number, seed: number) {
  if (built <= 0) return;
  const prev = c.globalCompositeOperation;
  const H = 70 * built;
  c.fillStyle = "rgba(20,10,8,0.4)";
  c.beginPath();
  c.ellipse(0, 3, 70, 12, 0, 0, Math.PI * 2);
  c.fill();
  // the arch between: black glass, a glowing grille across the opening
  c.fillStyle = STONE_LO;
  c.beginPath();
  c.moveTo(-26, 0);
  c.lineTo(-26, -H * 0.62);
  c.quadraticCurveTo(0, -H * 1.05, 26, -H * 0.62);
  c.lineTo(26, 0);
  c.closePath();
  c.fill();
  if (built >= 1) {
    c.fillStyle = lit ? "rgba(255,120,40,0.55)" : "rgba(60,40,40,0.8)";
    c.beginPath();
    c.moveTo(-17, 0);
    c.lineTo(-17, -H * 0.55);
    c.quadraticCurveTo(0, -H * 0.88, 17, -H * 0.55);
    c.lineTo(17, 0);
    c.closePath();
    c.fill();
    c.strokeStyle = STONE_LO;
    c.lineWidth = 3;
    c.beginPath();
    for (let x = -12; x <= 12; x += 8) {
      c.moveTo(x, 0);
      c.lineTo(x, -H * 0.7);
    }
    for (let y = -10; y > -H * 0.6; y -= 12) {
      c.moveTo(-17, y);
      c.lineTo(17, y);
    }
    c.stroke();
  }
  // the two towers either side
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side * 40, 0);
    blocks(c, -16, -H, 32, H, lit, t, seed + side * 7);
    c.fillStyle = STONE_HI;
    if (built >= 1) for (let k = 0; k < 2; k++) c.fillRect(-16 + k * 20, -H - 8, 12, 8);
    c.restore();
  }
  // a lava-fire burning over the keystone
  if (built >= 1 && lit) {
    c.globalCompositeOperation = "lighter";
    const fl = 0.85 + Math.sin(t * 9 + seed) * 0.15;
    const g = c.createRadialGradient(0, -H * 0.95, 1, 0, -H * 0.95, 22 * fl);
    g.addColorStop(0, "rgba(255,240,170,0.95)");
    g.addColorStop(0.5, "rgba(255,140,40,0.6)");
    g.addColorStop(1, "rgba(255,60,20,0)");
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, -H * 0.95, 22 * fl, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = prev;
  }
}
