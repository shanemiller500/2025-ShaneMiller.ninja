/* ------------------------------------------------------------------ */
/*  A Yeti clan lookout tower (sim/yetiTowers.ts), standing on its     */
/*  foot at (0, 0): a tall tapering tower of grey stone, snow on every */
/*  ledge, buttresses of blue ice, a battlemented platform on top      */
/*  (TOWER_TOP up, where its lookout stands: drawn by the renderer),   */
/*  the clan's blue banner, and the great war horn on its stand. When  */
/*  the lookout blows it, rings of sound roll out from it.             */
/*  Going up it rises course by course; knocked about it cracks,       */
/*  leans and shakes when it's hit.                                    */
/* ------------------------------------------------------------------ */
type Ctx = CanvasRenderingContext2D;

const STONE = "#8d9298";
const STONE_D = "#6c7178";
const STONE_L = "#a9aeb4";
const SNOW = "#f4f8fc";
const SNOW_S = "#d6e2ee";
const ICE = "rgba(190,230,255,0.92)";
const ICE_D = "rgba(120,180,225,0.95)";
const BANNER = "#1f3f7a";
const HORN = "#efe6cf";

/** Its platform's height (as sim/yetiTowers.TOWER_TOP). */
const TOP = 214;
const W0 = 46;
const W1 = 32;

function courses(c: Ctx, x0: number, y0: number, x1: number, y1: number) {
  c.strokeStyle = "rgba(40,46,56,0.35)";
  c.lineWidth = 1;
  c.beginPath();
  let row = 0;
  for (let y = y1; y > y0; y -= 11, row++) {
    c.moveTo(x0, y);
    c.lineTo(x1, y);
    for (let x = x0 + (row % 2 ? 9 : 0); x < x1; x += 18) {
      c.moveTo(x, y);
      c.lineTo(x, y - 11);
    }
  }
  c.stroke();
}

export function drawYetiTower(c: Ctx, built: number, hp: number, t: number, horn: number, hitAgo: number, seed: number) {
  const k = Math.max(0, Math.min(1, built));
  if (k <= 0) return;
  // shadow + the trodden snow round its foot
  c.fillStyle = "rgba(40,60,80,0.22)";
  c.beginPath();
  c.ellipse(4, 3, W0 + 26, 14, 0, 0, Math.PI * 2);
  c.fill();
  c.save();
  const shake = hitAgo < 0.5 ? Math.sin(hitAgo * 55) * (0.5 - hitAgo) * 10 : 0;
  c.translate(shake, 0);
  c.rotate((1 - hp) * 0.06 * (seed % 2 ? 1 : -1));
  if (k < 1) {
    // going up: only so much of it yet, a heap of blocks + a timber scaffold
    c.save();
    c.beginPath();
    c.rect(-120, -(TOP + 120) * k - 2, 240, (TOP + 120) * k + 30);
    c.clip();
  }
  // the body: a tapering tower, stone courses, a shaded side
  const wAt = (y: number) => W0 + (W1 - W0) * (-y / TOP);
  c.fillStyle = STONE;
  c.beginPath();
  c.moveTo(-W0, 0);
  c.lineTo(-W1, -TOP);
  c.lineTo(W1, -TOP);
  c.lineTo(W0, 0);
  c.closePath();
  c.fill();
  c.save();
  c.clip();
  courses(c, -W0, -TOP, W0, 0);
  c.fillStyle = "rgba(40,50,64,0.22)";
  c.fillRect(W1 * 0.35, -TOP, W0, TOP);
  // narrow arrow-slit windows, glowing faintly blue
  c.fillStyle = "#26313f";
  for (const y of [-60, -120, -170]) {
    c.fillRect(-4, y - 16, 8, 18);
    c.fillStyle = "rgba(150,220,255,0.35)";
    c.fillRect(-2, y - 13, 4, 12);
    c.fillStyle = "#26313f";
  }
  c.restore();
  // snow on the ledges (a band every so often)
  for (const y of [-72, -144]) {
    const w = wAt(y) + 6;
    c.fillStyle = STONE_D;
    c.fillRect(-w, y, w * 2, 7);
    c.fillStyle = SNOW;
    c.beginPath();
    c.moveTo(-w - 2, y + 1);
    c.quadraticCurveTo(0, y - 7, w + 2, y + 1);
    c.lineTo(w + 2, y + 3);
    c.lineTo(-w - 2, y + 3);
    c.closePath();
    c.fill();
  }
  // buttresses of blue ice up the corners
  for (const side of [-1, 1]) {
    c.fillStyle = side < 0 ? ICE : ICE_D;
    c.beginPath();
    c.moveTo(side * (W0 + 14), 0);
    c.lineTo(side * (W0 - 2), 0);
    c.lineTo(side * (W1 + 2), -TOP * 0.62);
    c.lineTo(side * (W1 + 8), -TOP * 0.55);
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(255,255,255,0.6)";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(side * (W0 + 8), -4);
    c.lineTo(side * (W1 + 6), -TOP * 0.57);
    c.stroke();
  }
  // the platform: wider than the tower, battlements, snow on top, icicles hanging off it
  const pw = W1 + 22;
  c.fillStyle = STONE_D;
  c.fillRect(-pw, -TOP - 6, pw * 2, 12);
  c.fillStyle = STONE_L;
  c.fillRect(-pw, -TOP - 8, pw * 2, 4);
  c.fillStyle = ICE;
  for (let x = -pw + 4; x < pw - 2; x += 9) {
    const h = 6 + ((x * 7 + seed * 13) % 9 + 9) % 9;
    c.beginPath();
    c.moveTo(x - 2.5, -TOP + 6);
    c.lineTo(x, -TOP + 6 + h);
    c.lineTo(x + 2.5, -TOP + 6);
    c.fill();
  }
  // the back battlements (the lookout stands in front of these)
  c.fillStyle = STONE;
  for (let x = -pw; x < pw; x += 16) {
    c.fillRect(x, -TOP - 26, 10, 18);
    c.fillStyle = SNOW;
    c.fillRect(x - 1, -TOP - 28, 12, 4);
    c.fillStyle = STONE;
  }
  // the banner on its pole
  c.strokeStyle = "#4b3a2a";
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(-pw + 6, -TOP - 8);
  c.lineTo(-pw + 6, -TOP - 78);
  c.stroke();
  const flap = Math.sin(t * 3 + seed) * 4;
  c.fillStyle = BANNER;
  c.beginPath();
  c.moveTo(-pw + 7, -TOP - 76);
  c.quadraticCurveTo(-pw + 22, -TOP - 74 + flap, -pw + 36, -TOP - 70 + flap);
  c.lineTo(-pw + 30, -TOP - 60 + flap * 0.5);
  c.lineTo(-pw + 36, -TOP - 50 + flap);
  c.quadraticCurveTo(-pw + 22, -TOP - 54 + flap, -pw + 7, -TOP - 52);
  c.closePath();
  c.fill();
  // (a white claw mark on it)
  c.strokeStyle = SNOW_S;
  c.lineWidth = 1.5;
  c.beginPath();
  for (let i = 0; i < 3; i++) {
    c.moveTo(-pw + 15 + i * 5, -TOP - 70 + flap * 0.6);
    c.lineTo(-pw + 18 + i * 5, -TOP - 58 + flap * 0.6);
  }
  c.stroke();
  // the war horn on its stand, at the platform's front edge: raised to the lookout's mouth when it blows
  const hx = pw - 12;
  const hy = -TOP - 34 - horn * 26;
  c.strokeStyle = "#4b3a2a";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(hx - 6, -TOP - 6);
  c.lineTo(hx - 4, hy + 6);
  c.stroke();
  c.fillStyle = HORN;
  c.beginPath();
  c.moveTo(hx - 12, hy + 3);
  c.quadraticCurveTo(hx + 10, hy + 12, hx + 28, hy - 6);
  c.lineTo(hx + 34, hy - 18);
  c.lineTo(hx + 22, hy - 10);
  c.quadraticCurveTo(hx + 6, hy + 2, hx - 12, hy - 2);
  c.closePath();
  c.fill();
  c.strokeStyle = "#b08a3a";
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(hx + 4, hy + 7);
  c.lineTo(hx + 6, hy - 1);
  c.moveTo(hx + 16, hy + 4);
  c.lineTo(hx + 17, hy - 5);
  c.stroke();
  if (horn > 0) {
    // rings of sound rolling out from its bell
    c.strokeStyle = `rgba(215,235,255,${(horn * 0.8).toFixed(3)})`;
    c.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const r = 10 + (((1 - horn) * 3 + i * 0.33) % 1) * 60;
      c.beginPath();
      c.arc(hx + 34, hy - 18, r, -1.2, 0.5);
      c.stroke();
    }
  }
  // cracks where the lava's hit it
  if (hp < 0.75) {
    c.strokeStyle = "rgba(30,34,44,0.75)";
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-20, -TOP * 0.8);
    c.lineTo(-8, -TOP * 0.66);
    c.lineTo(-18, -TOP * 0.52);
    if (hp < 0.45) {
      c.moveTo(18, -TOP * 0.4);
      c.lineTo(6, -TOP * 0.3);
      c.lineTo(16, -TOP * 0.18);
      c.moveTo(-30, -40);
      c.lineTo(-20, -24);
    }
    c.stroke();
    // scorch marks
    c.fillStyle = "rgba(40,28,24,0.35)";
    c.beginPath();
    c.ellipse(-10, -TOP * 0.62, 14, 10, 0.4, 0, Math.PI * 2);
    c.fill();
  }
  if (k < 1) {
    c.restore();
    // the scaffold + a heap of blocks at its foot
    c.strokeStyle = "#7a5a3a";
    c.lineWidth = 2;
    c.beginPath();
    const top = -(TOP + 20) * k;
    for (const x of [-W0 - 10, W0 + 10]) {
      c.moveTo(x, 0);
      c.lineTo(x * 0.8, top);
    }
    for (let y = -30; y > top; y -= 34) {
      c.moveTo(-W0 - 8, y);
      c.lineTo(W0 + 8, y);
    }
    c.stroke();
    c.fillStyle = STONE_D;
    for (let i = 0; i < 5; i++) c.fillRect(-W0 - 24 + i * 9, -8 - (i % 2) * 8, 14, 8);
  }
  c.restore();
}
