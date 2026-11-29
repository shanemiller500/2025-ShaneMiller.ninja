/* ------------------------------------------------------------------ */
/*  Hideouts (sim/lavaHome.ts, sim/yetiAmbush.ts): the Lava Kingdom's  */
/*  LAVA SPOUTS, and the frost at the foot of a Yeti ambush tree. A    */
/*  creature lying in wait shows only as a pair of eyes.               */
/*  Each is drawn with (0, 0) on the ground at its centre.             */
/* ------------------------------------------------------------------ */
type Ctx = CanvasRenderingContext2D;

/**
 * A lava spout: a squat cone of black rock with a molten mouth, lava welling up and spurting now and then,
 * the ground round it burnt. `lurker`: a Lava Monster lying in wait inside (its eyes glow in the lava).
 */
export function drawLavaSpout(c: Ctx, t: number, seed: number, lurker: boolean, swell = 0, blown = 0, power = 1) {
  const prev = c.globalCompositeOperation;
  // the burnt ground + glow round it
  c.fillStyle = "rgba(24,14,12,0.55)";
  c.beginPath();
  c.ellipse(0, 4, 58, 20, 0, 0, Math.PI * 2);
  c.fill();
  c.globalCompositeOperation = "lighter";
  // (about to blow: it glows hotter and hotter)
  const gr = 70 + swell * 50;
  const g = c.createRadialGradient(0, -10, 4, 0, -10, gr);
  g.addColorStop(0, `rgba(255,130,40,${(0.4 + swell * 0.45).toFixed(3)})`);
  g.addColorStop(1, "rgba(255,70,20,0)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, -10, gr, 0, Math.PI * 2);
  c.fill();
  c.globalCompositeOperation = prev;
  // the cone of rock
  const rg = c.createLinearGradient(-36, 0, 36, 0);
  rg.addColorStop(0, "#3d3236");
  rg.addColorStop(0.55, "#211a1e");
  rg.addColorStop(1, "#120d10");
  c.fillStyle = rg;
  c.beginPath();
  c.moveTo(-38, 6);
  c.quadraticCurveTo(-30, -6, -16, -24);
  c.lineTo(16, -24);
  c.quadraticCurveTo(30, -6, 38, 6);
  c.quadraticCurveTo(0, 14, -38, 6);
  c.closePath();
  c.fill();
  // lava runs down its sides
  c.strokeStyle = "#ff7a24";
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(-10, -22);
  c.quadraticCurveTo(-16, -8, -22, 6);
  c.moveTo(9, -22);
  c.quadraticCurveTo(15, -10, 18, 7);
  c.stroke();
  // the molten mouth
  const pulse = 0.75 + Math.sin(t * 2.6 + seed) * 0.2;
  c.fillStyle = "#ff8a2a";
  c.beginPath();
  c.ellipse(0, -24, 16, 5, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = `rgba(255,230,140,${pulse.toFixed(3)})`;
  c.beginPath();
  c.ellipse(Math.sin(t * 1.7 + seed) * 3, -24, 9, 2.6, 0, 0, Math.PI * 2);
  c.fill();
  if (lurker) {
    // something in there, watching
    c.fillStyle = "#1a0a06";
    c.beginPath();
    c.ellipse(0, -26, 12, 5, 0, Math.PI, 0);
    c.fill();
    c.fillStyle = "#ffe36a";
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(s * 5, -27, 2.4, 1.6 * (0.3 + 0.7 * Math.abs(Math.sin(t * 0.7 + seed))), 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  // just blown: a great column of fire roaring straight up out of it, dying down
  if (blown > 0) {
    c.globalCompositeOperation = "lighter";
    // (a giant's eruption: a column of fire many times taller, and wider)
    const h = 220 * blown * power;
    const wd = 14 * Math.sqrt(power);
    const bg = c.createLinearGradient(0, -24, 0, -24 - h);
    bg.addColorStop(0, `rgba(255,170,60,${(0.95 * blown).toFixed(3)})`);
    bg.addColorStop(1, "rgba(255,240,160,0)");
    c.fillStyle = bg;
    c.beginPath();
    c.moveTo(-wd, -24);
    c.quadraticCurveTo(-wd * 1.6, -24 - h * 0.6, 0, -24 - h);
    c.quadraticCurveTo(wd * 1.6, -24 - h * 0.6, wd, -24);
    c.closePath();
    c.fill();
    c.globalCompositeOperation = prev;
  }
  // now and then: a spurt of lava up out of it
  const cyc = (t * 0.35 + seed * 0.13) % 1;
  if (cyc < 0.18) {
    const k = cyc / 0.18;
    const h = Math.sin(k * Math.PI) * 70;
    c.globalCompositeOperation = "lighter";
    const sg = c.createLinearGradient(0, -24, 0, -24 - h);
    sg.addColorStop(0, "rgba(255,150,40,0.95)");
    sg.addColorStop(1, "rgba(255,230,120,0.2)");
    c.fillStyle = sg;
    c.beginPath();
    c.moveTo(-7, -24);
    c.quadraticCurveTo(-3, -24 - h * 0.7, 0, -24 - h);
    c.quadraticCurveTo(3, -24 - h * 0.7, 7, -24);
    c.closePath();
    c.fill();
    c.globalCompositeOperation = prev;
    c.fillStyle = "#ffb03a";
    for (let j = 0; j < 4; j++) {
      const a = (j / 4) * Math.PI + seed;
      c.beginPath();
      c.arc(Math.cos(a) * 12 * k, -24 - h * 0.8 - Math.sin(a) * 8, 2.2, 0, Math.PI * 2);
      c.fill();
    }
  }
}

/** Frost round the foot of a Yeti ambush tree (theirs: keep away). */
export function drawPostFrost(c: Ctx, t: number, seed: number) {
  c.fillStyle = "rgba(225,242,255,0.55)";
  c.beginPath();
  c.ellipse(0, 2, 40, 13, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.75)";
  for (let j = 0; j < 6; j++) {
    const a = j * 1.05 + seed;
    c.beginPath();
    c.ellipse(Math.cos(a) * 26, 2 + Math.sin(a) * 8, 6, 2, 0, 0, Math.PI * 2);
    c.fill();
  }
  // a few icy claw marks on the ground: the clan's sign
  c.strokeStyle = "rgba(150,190,220,0.8)";
  c.lineWidth = 1.5;
  c.beginPath();
  for (let j = 0; j < 3; j++) {
    c.moveTo(18 + j * 4, -2);
    c.lineTo(24 + j * 4, 8);
  }
  c.stroke();
  void t;
}

/** A Yeti hiding up in the tree: a pair of eyes and a tuft of white fur among the branches. */
export function drawTreeLurker(c: Ctx, t: number, seed: number) {
  const blink = Math.abs(Math.sin(t * 0.5 + seed)) > 0.08 ? 1 : 0.15;
  c.fillStyle = "rgba(240,246,250,0.95)";
  c.beginPath();
  c.ellipse(0, 2, 13, 9, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#121a22";
  c.beginPath();
  c.ellipse(0, 0, 10, 4.5, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#8fe0ff";
  for (const s of [-1, 1]) {
    c.beginPath();
    c.ellipse(s * 4.5, 0, 2.2, 1.8 * blink, 0, 0, Math.PI * 2);
    c.fill();
  }
}
