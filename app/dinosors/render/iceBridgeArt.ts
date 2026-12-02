/* ------------------------------------------------------------------ */
/*  A Yeti ice bridge's deck (sim/iceBridges.ts): one tile of it.      */
/*  Thick slabs of blue-white ice laid over the lava, the lava's glow  */
/*  showing orange through the cracks at the edges, frost posts along  */
/*  the sides. `fresh` 0..1: just laid, it steams. Drawn with (0, 0)   */
/*  at the tile's top-left corner.                                     */
/* ------------------------------------------------------------------ */
type Ctx = CanvasRenderingContext2D;

export function drawIceDeck(c: Ctx, s: number, seed: number, t: number, fresh: number, post: boolean) {
  const prev = c.globalCompositeOperation;
  // the lava's glow round the slab's edges
  c.globalCompositeOperation = "lighter";
  c.fillStyle = "rgba(255,120,40,0.35)";
  c.fillRect(-2, s - 6, s + 4, 6);
  c.globalCompositeOperation = prev;
  // the slab: thick ice, a lit top and a shadowed front face
  const g = c.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0, "#eef7ff");
  g.addColorStop(0.6, "#bfe0f5");
  g.addColorStop(1, "#8fbcdc");
  c.fillStyle = g;
  c.fillRect(-1, 2, s + 2, s - 6);
  c.fillStyle = "#6f9cc0";
  c.fillRect(-1, s - 6, s + 2, 4);
  // cracks in the ice
  c.strokeStyle = "rgba(90,140,185,0.7)";
  c.lineWidth = 1;
  c.beginPath();
  const r = (k: number) => ((seed * 9301 + k * 49297) % 233) / 233;
  c.moveTo(s * r(1), 3);
  c.lineTo(s * (0.3 + r(2) * 0.4), s * 0.5);
  c.lineTo(s * r(3), s - 7);
  c.moveTo(s * (0.3 + r(2) * 0.4), s * 0.5);
  c.lineTo(s - 2, s * (0.3 + r(4) * 0.4));
  c.stroke();
  // a shine across it
  c.strokeStyle = "rgba(255,255,255,0.75)";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(s * 0.15, s * 0.25);
  c.lineTo(s * 0.45, s * 0.18);
  c.stroke();
  // a post of frosted ice at the side, every few tiles
  if (post) {
    c.fillStyle = "#d8ecfa";
    c.fillRect(1, -10, 5, 14);
    c.fillRect(s - 6, -10, 5, 14);
    c.fillStyle = "#ffffff";
    c.fillRect(1, -12, 5, 3);
    c.fillRect(s - 6, -12, 5, 3);
  }
  // just laid: steam off it as the lava under it hisses
  if (fresh > 0) {
    c.fillStyle = `rgba(240,245,250,${(0.35 * fresh).toFixed(3)})`;
    const k = (t * 0.8 + seed * 0.13) % 1;
    c.beginPath();
    c.ellipse(s * 0.5, -k * 18, 8 + k * 8, 5 + k * 4, 0, 0, Math.PI * 2);
    c.fill();
  }
}
