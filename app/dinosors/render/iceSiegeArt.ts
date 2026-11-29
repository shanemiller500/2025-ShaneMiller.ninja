/* ------------------------------------------------------------------ */
/*  The Yetis' ice siege (sim/iceSiege.ts): the ICICLE LANCE, a giant  */
/*  crossbow on a sled: runners of blue ice, a frame of dark timber,   */
/*  bow arms of clear ice as long as a Yeti is tall, a winch, and a    */
/*  huge icicle laid on the rail. And the icicles themselves: long,    */
/*  clear, glinting spikes of ice, in flight and stuck in the ground.  */
/* ------------------------------------------------------------------ */
type Ctx = CanvasRenderingContext2D;

const WOOD = "#4a3626";
const WOOD_HI = "#6d5038";
const ICE = "rgba(200,236,255,0.92)";
const ICE_DEEP = "rgba(120,190,235,0.95)";

/**
 * A giant icicle lying along +x from (0, 0), its point at (len, 0). `glint` = a little sparkle that runs along it.
 */
export function drawIcicle(c: Ctx, len: number, t: number) {
  const w = len * 0.09;
  const g = c.createLinearGradient(0, -w, 0, w);
  g.addColorStop(0, "rgba(250,254,255,0.98)");
  g.addColorStop(0.45, "rgba(190,230,255,0.95)");
  g.addColorStop(1, "rgba(110,170,220,0.95)");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, -w);
  // (a craggy, frozen-drip outline down to the point)
  c.lineTo(len * 0.2, -w * 1.05);
  c.lineTo(len * 0.35, -w * 0.8);
  c.lineTo(len * 0.55, -w * 0.62);
  c.lineTo(len, 0);
  c.lineTo(len * 0.5, w * 0.6);
  c.lineTo(len * 0.3, w * 0.85);
  c.lineTo(0, w);
  c.quadraticCurveTo(-w * 0.8, 0, 0, -w);
  c.closePath();
  c.fill();
  c.strokeStyle = "rgba(70,130,190,0.8)";
  c.lineWidth = Math.max(1, len * 0.012);
  c.stroke();
  // a bright core line + a glint running down it
  c.strokeStyle = "rgba(255,255,255,0.85)";
  c.lineWidth = Math.max(1, len * 0.016);
  c.beginPath();
  c.moveTo(len * 0.05, -w * 0.3);
  c.lineTo(len * 0.85, -w * 0.05);
  c.stroke();
  const gx = ((t * 1.3) % 1) * len * 0.9;
  c.fillStyle = "rgba(255,255,255,0.95)";
  c.beginPath();
  c.arc(gx, -w * 0.25, Math.max(1.5, w * 0.35), 0, Math.PI * 2);
  c.fill();
}

/**
 * An icicle lance standing at (0, 0), facing `dir`. `since` = seconds since it last fired (the arms snap
 * forward + the rail kicks back, then it winds back and a new icicle is laid on); `hp` 0..1 (scorched as it
 * burns).
 */
export function drawIcicleLance(c: Ctx, dir: 1 | -1, since: number, hp: number, t: number) {
  c.save();
  c.scale(dir, 1);
  // its shadow
  c.fillStyle = "rgba(20,30,40,0.3)";
  c.beginPath();
  c.ellipse(0, 4, 62, 11, 0, 0, Math.PI * 2);
  c.fill();
  // the sled's runners: curved blades of blue ice
  c.strokeStyle = ICE_DEEP;
  c.lineWidth = 4;
  c.lineCap = "round";
  for (const y of [-2, 4]) {
    c.beginPath();
    c.moveTo(-58, y);
    c.lineTo(46, y);
    c.quadraticCurveTo(62, y, 60, y - 12);
    c.stroke();
  }
  // the timber bed + uprights
  c.fillStyle = WOOD;
  c.fillRect(-52, -14, 100, 10);
  c.fillStyle = WOOD_HI;
  c.fillRect(-52, -16, 100, 3);
  c.fillStyle = WOOD;
  c.beginPath();
  c.moveTo(-18, -14);
  c.lineTo(-10, -44);
  c.lineTo(4, -44);
  c.lineTo(12, -14);
  c.closePath();
  c.fill();
  // the winch wheel at the back
  const wind = Math.min(1, Math.max(0, (since - 0.3) / 1.6));
  c.save();
  c.translate(-40, -26);
  c.rotate(wind * Math.PI * 3);
  c.strokeStyle = WOOD_HI;
  c.lineWidth = 3;
  c.beginPath();
  c.arc(0, 0, 11, 0, Math.PI * 2);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    c.moveTo(0, 0);
    c.lineTo(Math.cos(a) * 13, Math.sin(a) * 13);
  }
  c.stroke();
  c.restore();
  // the rail (kicks back on a shot)
  const kick = Math.max(0, 1 - since / 0.25) * 8;
  const ry = -48;
  c.fillStyle = "#3a2a1e";
  c.fillRect(-46 - kick, ry - 4, 104, 7);
  // the bow arms: two great curved limbs of clear ice, snapping forward when it fires
  const snap = Math.max(0, 1 - since / 0.2);
  const draw = since > 0.2 ? Math.min(1, (since - 0.2) / 1.6) : 0;
  const pull = 14 * draw * (1 - snap);
  for (const s of [-1, 1]) {
    c.strokeStyle = ICE;
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(40 - kick, ry);
    c.quadraticCurveTo(36 - kick - pull * 0.4, ry + s * 30, 22 - kick - pull, ry + s * 48);
    c.stroke();
    c.strokeStyle = "rgba(255,255,255,0.7)";
    c.lineWidth = 1.5;
    c.stroke();
  }
  // the bowstring, drawn back to the latch
  const latch = 22 - kick - pull - 24 * draw;
  c.strokeStyle = "rgba(230,240,250,0.9)";
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(22 - kick - pull, ry - 48);
  c.lineTo(latch, ry);
  c.lineTo(22 - kick - pull, ry + 48);
  c.stroke();
  // a giant icicle laid on the rail, once it's wound back
  if (since > 1.2) {
    c.save();
    c.translate(latch - 4, ry - 1);
    c.globalAlpha = Math.min(1, (since - 1.2) / 0.5);
    drawIcicle(c, 86, t);
    c.restore();
  }
  // frost crusted on it, and a clan pennant
  c.fillStyle = "rgba(240,250,255,0.85)";
  c.fillRect(-52, -17, 100, 2);
  c.strokeStyle = WOOD;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-50, -16);
  c.lineTo(-50, -70);
  c.stroke();
  c.fillStyle = "#1f3f7a";
  c.beginPath();
  c.moveTo(-50, -70);
  c.lineTo(-50 + 22 + Math.sin(t * 4) * 3, -64);
  c.lineTo(-50, -58);
  c.closePath();
  c.fill();
  // burning: blackened + smoking
  if (hp < 1) {
    c.fillStyle = `rgba(20,10,8,${((1 - hp) * 0.5).toFixed(3)})`;
    c.beginPath();
    for (const [x, y, r] of [[-30, -12, 16], [0, -18, 20], [28, -10, 14], [-6, -40, 12]]) {
      c.moveTo(x + r, y);
      c.ellipse(x, y, r, r * 0.6, 0, 0, Math.PI * 2);
    }
    c.fill();
    if (hp < 0.7) {
      c.globalCompositeOperation = "lighter";
      for (let k = 0; k < 3; k++) {
        const fx = -30 + k * 26;
        const fh = (12 + (1 - hp) * 20) * (0.8 + Math.sin(t * 9 + k) * 0.2);
        const g = c.createLinearGradient(fx, -14, fx, -14 - fh);
        g.addColorStop(0, "rgba(255,200,90,0.9)");
        g.addColorStop(1, "rgba(230,60,10,0)");
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(fx - 6, -14);
        c.quadraticCurveTo(fx, -14 - fh * 1.2, fx + 6, -14);
        c.closePath();
        c.fill();
      }
      c.globalCompositeOperation = "source-over";
    }
  }
  c.restore();
}

/** An icicle that came down and stuck in the ground at an angle (melting: `melt` 0..1). */
export function drawStuckIcicle(c: Ctx, ang: number, melt: number, t: number) {
  c.save();
  // half buried, tilted the way it was flying
  const tilt = Math.cos(ang) >= 0 ? 1 : -1;
  c.scale(tilt, 1);
  // (point down into the ground, leaning the way it flew: the point at (0, 0), the thick end up in the air)
  const len = 60 * (1 - melt * 0.5);
  c.rotate(Math.PI / 2 - 0.55);
  c.translate(-len * 0.8, 0);
  c.globalAlpha = Math.max(0, 1 - melt);
  drawIcicle(c, len, t);
  c.restore();
  // a frost splash round where it went in
  c.fillStyle = `rgba(225,245,255,${(0.5 * (1 - melt)).toFixed(3)})`;
  c.beginPath();
  c.ellipse(0, 2, 18, 5, 0, 0, Math.PI * 2);
  c.fill();
}
