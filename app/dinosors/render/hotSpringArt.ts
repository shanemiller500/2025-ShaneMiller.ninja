/* ------------------------------------------------------------------ */
/*  A hot spring (sim/hotSprings.ts), flat on the ground: a ring of    */
/*  warm bare earth where the snow won't lie, a crust of cream +       */
/*  rust-orange minerals, rim stones, a milky turquoise pool with      */
/*  bubbles, and steam curling off it (thicker in the cold).           */
/*  Drawn at (0, 0): translate to the spring first.                    */
/* ------------------------------------------------------------------ */

/** Cheap repeatable noise from an integer. */
const rnd = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * @param r     the pool's radius (px)
 * @param t     time (s), for the shimmer, bubbles + steam
 * @param steam 0..1 how hard it steams (a little all year, billowing in the cold)
 * @param seed  a number for this spring (its own stones)
 */
export function drawHotSpring(c: CanvasRenderingContext2D, r: number, t: number, steam: number, seed: number) {
  const ry = 0.6;
  // warm ground: the snow melts back from it, grass stays green round about
  const halo = c.createRadialGradient(0, 0, r * 0.9, 0, 0, r * 2.4);
  halo.addColorStop(0, "rgba(108,122,74,0.85)");
  halo.addColorStop(0.55, "rgba(118,128,80,0.5)");
  halo.addColorStop(1, "rgba(118,128,80,0)");
  c.fillStyle = halo;
  c.beginPath();
  c.ellipse(0, 0, r * 2.4, r * 2.4 * ry, 0, 0, Math.PI * 2);
  c.fill();
  // the mineral crust: terraces of cream travertine, stained rust-orange where the water runs over
  c.fillStyle = "#d8c7a2";
  c.beginPath();
  c.ellipse(0, r * 0.06, r * 1.42, r * 1.42 * ry, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#c98a4a";
  c.beginPath();
  c.ellipse(r * 0.05, r * 0.08, r * 1.26, r * 1.26 * ry, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#e6d8b6";
  c.beginPath();
  c.ellipse(0, r * 0.04, r * 1.14, r * 1.14 * ry, 0, 0, Math.PI * 2);
  c.fill();
  // rim stones
  const n = 11;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rnd(seed + k) * 0.35;
    const rr = r * (1.18 + rnd(seed * 3 + k) * 0.12);
    const sx = Math.cos(a) * rr;
    const sy = Math.sin(a) * rr * ry;
    const sz = r * (0.12 + rnd(seed * 7 + k) * 0.1);
    c.fillStyle = "#5f5a55";
    c.beginPath();
    c.ellipse(sx, sy + sz * 0.25, sz, sz * 0.62, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#8e8780";
    c.beginPath();
    c.ellipse(sx - sz * 0.15, sy, sz * 0.8, sz * 0.48, 0, 0, Math.PI * 2);
    c.fill();
  }
  // the water: milky turquoise, deep blue in the middle
  const water = c.createRadialGradient(-r * 0.15, -r * 0.08, r * 0.05, 0, 0, r);
  water.addColorStop(0, "#1d6f93");
  water.addColorStop(0.45, "#2fa3b8");
  water.addColorStop(0.85, "#79d6d2");
  water.addColorStop(1, "#b8ece0");
  c.fillStyle = water;
  c.beginPath();
  c.ellipse(0, 0, r, r * ry, 0, 0, Math.PI * 2);
  c.fill();
  // shimmer
  c.strokeStyle = "rgba(255,255,255,0.35)";
  c.lineWidth = 1.4;
  for (let k = 0; k < 3; k++) {
    const p = (t * 0.25 + k / 3) % 1;
    c.beginPath();
    c.ellipse(0, 0, r * (0.25 + p * 0.65), r * (0.25 + p * 0.65) * ry, 0, Math.PI * 1.1, Math.PI * 1.65);
    c.globalAlpha = 1 - p;
    c.stroke();
  }
  c.globalAlpha = 1;
  // bubbles welling up
  c.fillStyle = "rgba(230,255,255,0.75)";
  for (let k = 0; k < 6; k++) {
    const p = (t * (0.6 + rnd(seed + k * 5) * 0.5) + rnd(seed + k)) % 1;
    const bx = (rnd(seed * 13 + k) - 0.5) * r * 1.1;
    const by = (rnd(seed * 17 + k) - 0.5) * r * 0.55;
    c.beginPath();
    c.arc(bx, by, 1 + p * 2.2, 0, Math.PI * 2);
    c.globalAlpha = 1 - p;
    c.fill();
  }
  c.globalAlpha = 1;
  // steam curling up off the pool
  const wisps = 4 + Math.round(steam * 8);
  for (let k = 0; k < wisps; k++) {
    const p = (t * (0.12 + rnd(seed + k * 3) * 0.08) + rnd(seed * 5 + k)) % 1;
    const wx = (rnd(seed * 11 + k) - 0.5) * r * 1.4 + Math.sin(t * 0.8 + k) * 6 * p;
    const wy = (rnd(seed * 19 + k) - 0.5) * r * 0.5 - p * (26 + steam * 70);
    const ws = r * (0.25 + p * (0.4 + steam * 0.6));
    c.fillStyle = `rgba(248,252,255,${(0.1 + steam * 0.3) * Math.sin(p * Math.PI)})`;
    c.beginPath();
    c.ellipse(wx, wy, ws, ws * 0.55, 0, 0, Math.PI * 2);
    c.fill();
  }
}
