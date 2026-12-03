/* ------------------------------------------------------------------ */
/*  The hidden volcano under the great Eye tower (sim/eyeVolcano.ts):  */
/*  flat on the ground round the tower's foot. Nothing at all when it's */
/*  quiet; tapped, cracks split open + glow round the foot; erupting,  */
/*  the vents gape, molten and bright. Drawn from the seat (0, 0).     */
/* ------------------------------------------------------------------ */
type Ctx = CanvasRenderingContext2D;

/** The vents (from the seat): matches sim/eyeVolcano.ts VENTS. */
const VENTS = [
  { x: -560, y: 230 },
  { x: 560, y: 230 },
  { x: -380, y: 330 },
  { x: 380, y: 330 },
  { x: 0, y: 380 },
];

/** A little hash (the same crack shapes every frame). */
const hs = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export function drawHiddenVolcano(c: Ctx, rumble: number, erupt: number, t: number) {
  const k = Math.max(rumble, erupt > 0 ? 0.6 + erupt * 0.4 : 0);
  if (k <= 0.01) return;
  const prev = c.globalCompositeOperation;
  VENTS.forEach((v, vi) => {
    c.save();
    c.translate(v.x, v.y);
    // the cracks running out from it, opening up as it nears blowing
    const n = 5;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2 + hs(vi * 9 + j) * 0.9;
      const len = (50 + hs(vi * 13 + j) * 70) * (0.4 + k * 0.6);
      c.beginPath();
      c.moveTo(0, 0);
      let px = 0;
      let py = 0;
      for (let s = 1; s <= 4; s++) {
        const f = s / 4;
        const jig = (hs(vi * 31 + j * 7 + s) - 0.5) * 22;
        px = Math.cos(a) * len * f - Math.sin(a) * jig;
        py = (Math.sin(a) * len * f + Math.cos(a) * jig) * 0.5;
        c.lineTo(px, py);
      }
      c.strokeStyle = "rgba(20,10,10,0.9)";
      c.lineWidth = 5 * k + 1;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.stroke();
      c.globalCompositeOperation = "lighter";
      c.strokeStyle = `rgba(255,${Math.round(110 + 60 * Math.sin(t * 6 + j + vi))},30,${(0.5 * k + 0.3 * k * Math.sin(t * 9 + j)).toFixed(3)})`;
      c.lineWidth = 2.4 * k + 0.6;
      c.stroke();
      c.globalCompositeOperation = prev;
    }
    // the mouth: a dark pit, molten inside once it's going
    const r = 10 + k * 22;
    c.fillStyle = "rgba(22,12,12,0.92)";
    c.beginPath();
    c.ellipse(0, 0, r * 1.2, r * 0.55, 0, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = "lighter";
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 3);
    g.addColorStop(0, `rgba(255,200,90,${(0.85 * k).toFixed(3)})`);
    g.addColorStop(0.35, `rgba(255,110,30,${(0.5 * k).toFixed(3)})`);
    g.addColorStop(1, "rgba(255,60,10,0)");
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(0, 0, r * 3, r * 1.5, 0, 0, Math.PI * 2);
    c.fill();
    if (erupt > 0) {
      c.fillStyle = `rgba(255,236,170,${(0.6 + 0.3 * Math.sin(t * 14 + vi)).toFixed(3)})`;
      c.beginPath();
      c.ellipse(0, 0, r * 0.8, r * 0.34, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.globalCompositeOperation = prev;
    c.restore();
  });
}
