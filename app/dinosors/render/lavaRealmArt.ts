/* ------------------------------------------------------------------ */
/*  Inside the Lava Kingdom (sim/lavaRealm.ts): the forge, the fire    */
/*  fountain, the Royal Way's fire pillars, the ember garden, the      */
/*  Temple of the Volcano and the King's statue. Black obsidian +      */
/*  basalt, gold trim, molten lava and real fire. Each is drawn        */
/*  standing on the ground at (0, 0). Going up it rises out of a pile  */
/*  of basalt blocks; cold (the kingdom has fallen) the fires are out. */
/*  Glows are kept soft (one additive gradient each).                  */
/* ------------------------------------------------------------------ */
import type { RealmKind } from "../sim/lavaRealm";

type Ctx = CanvasRenderingContext2D;

const OBS = "#1e1620";
const OBS_HI = "#3a2c34";
const BASALT = "#2b2126";
const GOLD = "#e0a42a";

/** Height of each piece (px), for rising out of its scaffold. */
const TALL: Record<RealmKind, number> = {
  forge: 110, fountain: 90, pillar: 84, garden: 40, temple: 190, statue: 190,
  lavafall: 130, spire: 200, firewheel: 170, cauldron: 70, trophy: 120, upgrade: 0,
};

export function drawRealmPiece(c: Ctx, kind: RealmKind, built: number, lit: boolean, t: number, seed: number, level = 1) {
  const k = Math.max(0, Math.min(1, built));
  // grander with every round of upgrades: bigger, a gold crown-ring of fire on top
  if (level > 1 && k >= 1) {
    const s = 1 + (level - 1) * 0.14;
    c.save();
    c.scale(s, s);
    shadow(c, kind);
    paint(c, kind, lit, t, seed);
    c.restore();
    // (not the garden: it has no top; not the statue: it wears its own crown)
    if (kind !== "garden" && kind !== "statue") crownOfFire(c, -TALL[kind] * s - 6, level, lit, t + seed);
    return;
  }
  if (k < 1) {
    // going up: a heap of basalt blocks, the piece rising out of it (no fire till it's done)
    shadow(c, kind);
    c.save();
    const h = TALL[kind] + 40;
    c.beginPath();
    c.rect(-200, -h * k - 4, 400, h * k + 30);
    c.clip();
    paint(c, kind, false, t, seed);
    c.restore();
    blockPile(c, kind === "temple" ? 80 : kind === "garden" ? 50 : 36, seed, k);
    return;
  }
  shadow(c, kind);
  paint(c, kind, lit, t, seed);
}

function shadow(c: Ctx, kind: RealmKind) {
  const r = kind === "temple" ? 120 : kind === "garden" ? 0 : kind === "pillar" ? 18 : 60;
  if (!r) return;
  c.fillStyle = "rgba(30,15,10,0.35)";
  c.beginPath();
  c.ellipse(0, 4, r, r * 0.28, 0, 0, Math.PI * 2);
  c.fill();
}

function paint(c: Ctx, kind: RealmKind, lit: boolean, t: number, seed: number) {
  if (kind === "lavafall") lavafall(c, lit, t);
  else if (kind === "spire") spire(c, lit, t + seed);
  else if (kind === "firewheel") firewheel(c, lit, t);
  else if (kind === "cauldron") cauldron(c, lit, t);
  else if (kind === "trophy") trophy(c, lit, t);
  else if (kind === "forge") forge(c, lit, t);
  else if (kind === "fountain") fountain(c, lit, t);
  else if (kind === "pillar") pillar(c, lit, t + seed * 0.7);
  else if (kind === "garden") garden(c, lit, t);
  else if (kind === "temple") temple(c, lit, t);
  else statue(c, lit, t);
}

/** Basalt blocks heaped where it's going up (fewer as it rises). */
function blockPile(c: Ctx, w: number, seed: number, k: number) {
  const n = Math.max(2, Math.round(7 * (1 - k)) + 2);
  for (let i = 0; i < n; i++) {
    const x = -w + ((i * 37 + seed * 13) % (w * 2));
    const y = 6 + ((i * 11) % 14) - (i > 4 ? 10 : 0);
    c.fillStyle = i % 2 ? BASALT : OBS_HI;
    c.fillRect(x, y - 10, 16, 10);
    c.strokeStyle = "rgba(255,120,40,0.5)";
    c.lineWidth = 1;
    c.strokeRect(x, y - 10, 16, 10);
  }
}

/** A soft additive glow. */
function glow(c: Ctx, x: number, y: number, r: number, a: number) {
  const prev = c.globalCompositeOperation;
  c.globalCompositeOperation = "lighter";
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(255,140,50,${a.toFixed(3)})`);
  g.addColorStop(1, "rgba(255,80,20,0)");
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.globalCompositeOperation = prev;
}

/** A flickering tongue of fire standing on (x, y). */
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

/** Molten lava fill for a path (bright core, darker edge, a slow throb). */
function lavaFill(c: Ctx, x: number, y: number, r: number, t: number) {
  const g = c.createRadialGradient(x, y, r * 0.1, x, y, r);
  const a = Math.sin(t * 2) * 0.06;
  g.addColorStop(0, "#fff0a0");
  g.addColorStop(0.35 + a, "#ffa030");
  g.addColorStop(1, "#c3300e");
  return g;
}

/** A gold-banded block of obsidian (x, y = top-left). */
function slab(c: Ctx, x: number, y: number, w: number, h: number, band = true) {
  c.fillStyle = OBS;
  c.fillRect(x, y, w, h);
  c.fillStyle = "rgba(255,255,255,0.06)";
  c.fillRect(x, y, w * 0.3, h);
  if (band) {
    c.fillStyle = GOLD;
    c.fillRect(x, y, w, 2.5);
  }
}

/** An upgraded building's crown: a gold ring with tongues of fire (more of them each level). */
function crownOfFire(c: Ctx, y: number, level: number, lit: boolean, t: number) {
  const n = 1 + level;
  const w = 10 + level * 6;
  c.fillStyle = GOLD;
  c.fillRect(-w, y, w * 2, 4);
  for (let k = 0; k < n; k++) {
    const x = -w + ((k + 0.5) / n) * w * 2;
    c.beginPath();
    c.moveTo(x - 3, y);
    c.lineTo(x, y - 6);
    c.lineTo(x + 3, y);
    c.fill();
    if (lit) flame(c, x, y - 4, 4, 12 + (k % 2) * 6, t * 1.3 + k);
  }
}

/* ------------------------------ the lava fall ------------------------------ */

function lavafall(c: Ctx, lit: boolean, t: number) {
  // a pool at the foot
  c.fillStyle = OBS;
  c.beginPath();
  c.ellipse(0, -2, 62, 18, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = lit ? lavaFill(c, 0, -4, 54, t) : "#2a2024";
  c.beginPath();
  c.ellipse(0, -4, 54, 13, 0, 0, Math.PI * 2);
  c.fill();
  // the basalt arch it pours off
  c.fillStyle = BASALT;
  c.beginPath();
  c.moveTo(-58, -4);
  c.lineTo(-52, -110);
  c.quadraticCurveTo(0, -140, 52, -110);
  c.lineTo(58, -4);
  c.lineTo(36, -4);
  c.lineTo(32, -84);
  c.quadraticCurveTo(0, -100, -32, -84);
  c.lineTo(-36, -4);
  c.closePath();
  c.fill();
  c.fillStyle = GOLD;
  c.fillRect(-54, -112, 108, 3);
  if (!lit) return;
  // the fall: a sheet of lava off the top of the arch, bands sliding down it, steam where it lands
  const g = c.createLinearGradient(0, -118, 0, -6);
  g.addColorStop(0, "#fff0a0");
  g.addColorStop(0.5, "#ffa030");
  g.addColorStop(1, "#d2380f");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-14, -118);
  c.quadraticCurveTo(-20, -60, -24, -6);
  c.lineTo(24, -6);
  c.quadraticCurveTo(20, -60, 14, -118);
  c.closePath();
  c.fill();
  c.fillStyle = "rgba(255,250,210,0.55)";
  for (let k = 0; k < 4; k++) {
    const ph = (t * 0.7 + k / 4) % 1;
    const half = 14 + ph * 9;
    c.fillRect(-half, -118 + ph * 112, half * 2, 3);
  }
  for (let k = 0; k < 3; k++) {
    const ph = (t * 0.4 + k / 3) % 1;
    c.fillStyle = `rgba(235,225,215,${(0.35 * (1 - ph)).toFixed(3)})`;
    c.beginPath();
    c.arc(-20 + k * 20, -10 - ph * 50, 8 + ph * 12, 0, Math.PI * 2);
    c.fill();
  }
  flame(c, -40, -112, 6, 18, t);
  flame(c, 40, -112, 6, 18, t + 1.3);
  glow(c, 0, -50, 90, 0.2);
}

/* ------------------------------ the obsidian spire ------------------------------ */

function spire(c: Ctx, lit: boolean, t: number) {
  // a cluster of black glass crystals, the middle one a tall spire
  const shard = (x: number, h: number, w: number, lean: number) => {
    c.fillStyle = OBS;
    c.beginPath();
    c.moveTo(x - w, 0);
    c.lineTo(x - w * 0.6 + lean, -h * 0.8);
    c.lineTo(x + lean, -h);
    c.lineTo(x + w * 0.6 + lean, -h * 0.82);
    c.lineTo(x + w, 0);
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(210,170,255,0.3)";
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(x + lean, -h);
    c.lineTo(x - w * 0.15, -4);
    c.stroke();
  };
  shard(-24, 70, 12, -8);
  shard(22, 90, 13, 8);
  shard(0, 190, 18, 0);
  if (!lit) return;
  // molten light pulsing up through the spire
  const ph = (t * 0.5) % 1;
  const prev = c.globalCompositeOperation;
  c.globalCompositeOperation = "lighter";
  const g = c.createLinearGradient(0, 0, 0, -190);
  g.addColorStop(Math.max(0, ph - 0.15), "rgba(255,120,40,0)");
  g.addColorStop(ph, "rgba(255,190,80,0.85)");
  g.addColorStop(Math.min(1, ph + 0.15), "rgba(255,120,40,0)");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-6, 0);
  c.lineTo(0, -186);
  c.lineTo(6, 0);
  c.closePath();
  c.fill();
  c.globalCompositeOperation = prev;
  flame(c, 0, -188, 7, 26, t);
  glow(c, 0, -190, 50, 0.2);
}

/* ------------------------------ the fire wheel ------------------------------ */

function firewheel(c: Ctx, lit: boolean, t: number) {
  const R = 62;
  const cy = -R - 34;
  // the A-frame legs
  c.strokeStyle = OBS;
  c.lineWidth = 7;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(-40, 0);
  c.lineTo(0, cy);
  c.lineTo(40, 0);
  c.stroke();
  // the wheel: a rim, spokes, turning; a bowl of fire on each spoke's end
  const spin = lit ? t * 0.5 : 0.3;
  c.strokeStyle = OBS_HI;
  c.lineWidth = 4;
  c.beginPath();
  c.arc(0, cy, R, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = GOLD;
  c.lineWidth = 1.6;
  c.beginPath();
  c.arc(0, cy, R - 5, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = OBS;
  c.lineWidth = 3;
  c.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = spin + (k / 8) * Math.PI * 2;
    c.moveTo(0, cy);
    c.lineTo(Math.cos(a) * R, cy + Math.sin(a) * R);
  }
  c.stroke();
  for (let k = 0; k < 8; k++) {
    const a = spin + (k / 8) * Math.PI * 2;
    const x = Math.cos(a) * R;
    const y = cy + Math.sin(a) * R;
    c.fillStyle = GOLD;
    c.fillRect(x - 5, y - 2, 10, 4);
    if (lit) flame(c, x, y - 2, 5, 16, t * 1.4 + k);
  }
  // the hub: a white-hot core
  c.fillStyle = lit ? lavaFill(c, 0, cy, 12, t) : OBS_HI;
  c.beginPath();
  c.arc(0, cy, 11, 0, Math.PI * 2);
  c.fill();
  if (lit) glow(c, 0, cy, R + 30, 0.18);
}

/* ------------------------------ the great cauldron ------------------------------ */

function cauldron(c: Ctx, lit: boolean, t: number) {
  // the fire under it
  if (lit) for (let k = 0; k < 4; k++) flame(c, -24 + k * 16, 0, 8, 26, t * 1.2 + k);
  // three legs + the pot
  c.strokeStyle = OBS;
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(-36, 0);
  c.lineTo(-28, -22);
  c.moveTo(36, 0);
  c.lineTo(28, -22);
  c.moveTo(0, 2);
  c.lineTo(0, -18);
  c.stroke();
  c.fillStyle = "#2e2628";
  c.beginPath();
  c.moveTo(-48, -56);
  c.quadraticCurveTo(-54, -14, 0, -12);
  c.quadraticCurveTo(54, -14, 48, -56);
  c.closePath();
  c.fill();
  c.fillStyle = GOLD;
  c.fillRect(-50, -58, 100, 4);
  // the lava in it, bubbling over the rim
  c.fillStyle = lit ? lavaFill(c, 0, -58, 46, t) : "#2a2024";
  c.beginPath();
  c.ellipse(0, -58, 46, 9, 0, 0, Math.PI * 2);
  c.fill();
  if (!lit) return;
  for (let k = 0; k < 5; k++) {
    const ph = (t * 0.9 + k * 0.21) % 1;
    const r = 5 * Math.sin(ph * Math.PI);
    if (r < 0.5) continue;
    c.fillStyle = "#ffe08a";
    c.beginPath();
    c.arc(-30 + k * 15, -60 - ph * 6, r, 0, Math.PI * 2);
    c.fill();
  }
  // a drip over the side
  const ph = (t * 0.5) % 1;
  c.fillStyle = "#ffa030";
  c.beginPath();
  c.ellipse(40, -54 + ph * 30, 3, 4 + ph * 3, 0, 0, Math.PI * 2);
  c.fill();
  glow(c, 0, -50, 70, 0.2);
}

/* ------------------------------ the Yeti trophy ------------------------------ */

function trophy(c: Ctx, lit: boolean, t: number) {
  // a rack of obsidian, fire bowls on its posts
  slab(c, -46, -100, 10, 100);
  slab(c, 36, -100, 10, 100);
  c.fillStyle = OBS;
  c.fillRect(-50, -104, 100, 8);
  // a torn Yeti war banner (white fur, the clan's frost blue) hanging off the bar
  const sway = Math.sin(t * 1.5) * 2;
  c.fillStyle = "#e8eef4";
  c.beginPath();
  c.moveTo(-34, -96);
  c.lineTo(-6, -96);
  c.lineTo(-8 + sway, -40);
  c.lineTo(-18 + sway, -50);
  c.lineTo(-30 + sway, -38);
  c.closePath();
  c.fill();
  c.fillStyle = "#1f3f7a";
  c.fillRect(-28 + sway * 0.5, -84, 16, 16);
  // broken ice spears crossed behind
  c.strokeStyle = "#5a4a3a";
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(8, -20);
  c.lineTo(32, -88);
  c.moveTo(32, -18);
  c.lineTo(10, -80);
  c.stroke();
  c.fillStyle = "#cfefff";
  for (const [x, y, a] of [[32, -88, -1.2], [10, -80, -1.9]] as const) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.beginPath();
    c.moveTo(0, -4);
    c.lineTo(14, 0);
    c.lineTo(0, 4);
    c.closePath();
    c.fill();
    c.restore();
  }
  // the great horned Yeti skull in the middle
  c.fillStyle = "#e6e0d4";
  c.beginPath();
  c.ellipse(20, -56, 15, 13, 0, 0, Math.PI * 2);
  c.fill();
  c.fillRect(12, -48, 16, 10);
  c.strokeStyle = "#d8d0c0";
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(8, -62);
  c.quadraticCurveTo(-4, -70, -2, -84);
  c.moveTo(32, -62);
  c.quadraticCurveTo(44, -70, 42, -84);
  c.stroke();
  c.fillStyle = lit ? "#ffb03a" : "#2a2024";
  c.beginPath();
  c.arc(14, -57, 3.4, 0, Math.PI * 2);
  c.arc(26, -57, 3.4, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = GOLD;
  for (const x of [-41, 41]) {
    c.fillRect(x - 8, -112, 16, 6);
    if (lit) flame(c, x, -112, 7, 22, t + x);
  }
}

/* ------------------------------ the forge ------------------------------ */

function forge(c: Ctx, lit: boolean, t: number) {
  // the chimney (smoke + fire out of the top)
  slab(c, 18, -110, 20, 70, false);
  if (lit) {
    flame(c, 28, -110, 9, 26, t * 1.3);
    for (let k = 0; k < 3; k++) {
      const ph = (t * 0.35 + k / 3) % 1;
      c.fillStyle = `rgba(60,50,50,${(0.4 * (1 - ph)).toFixed(3)})`;
      c.beginPath();
      c.arc(28 + Math.sin(ph * 6 + k) * 8, -120 - ph * 60, 8 + ph * 14, 0, Math.PI * 2);
      c.fill();
    }
  }
  // the furnace: a basalt dome, its mouth roaring
  c.fillStyle = BASALT;
  c.beginPath();
  c.moveTo(-56, 0);
  c.lineTo(-56, -40);
  c.quadraticCurveTo(-56, -84, -6, -86);
  c.quadraticCurveTo(44, -84, 44, -40);
  c.lineTo(44, 0);
  c.closePath();
  c.fill();
  c.strokeStyle = lit ? "rgba(255,120,40,0.7)" : "rgba(80,64,64,0.8)";
  c.lineWidth = 1.4;
  c.beginPath();
  for (let r = 1; r < 4; r++) {
    c.moveTo(-56, -r * 20);
    c.lineTo(44, -r * 20);
  }
  c.stroke();
  c.fillStyle = GOLD;
  c.fillRect(-58, -44, 104, 3);
  // the mouth
  c.fillStyle = lit ? lavaFill(c, -6, -14, 26, t) : "#140e10";
  c.beginPath();
  c.moveTo(-28, 0);
  c.lineTo(-28, -22);
  c.quadraticCurveTo(-6, -46, 16, -22);
  c.lineTo(16, 0);
  c.closePath();
  c.fill();
  if (lit) {
    flame(c, -14, 0, 7, 20, t * 1.6);
    flame(c, 2, 0, 7, 24, t * 1.4 + 2);
    glow(c, -6, -16, 60, 0.28);
  }
  // the crucible on its frame, tipping a stream of molten rock into the mould trough
  c.strokeStyle = OBS_HI;
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(-74, 0);
  c.lineTo(-74, -50);
  c.lineTo(-96, -50);
  c.stroke();
  c.save();
  c.translate(-84, -46);
  c.rotate(0.5 + Math.sin(t * 0.6) * 0.08);
  c.fillStyle = OBS_HI;
  c.beginPath();
  c.moveTo(-12, -10);
  c.lineTo(12, -10);
  c.lineTo(9, 10);
  c.lineTo(-9, 10);
  c.closePath();
  c.fill();
  if (lit) {
    c.fillStyle = "#ffb03a";
    c.fillRect(-11, -11, 22, 3);
  }
  c.restore();
  c.fillStyle = OBS;
  c.fillRect(-100, -10, 40, 10);
  if (lit) {
    // the pour + the glowing moulds
    c.strokeStyle = "#ffb03a";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-74, -54);
    c.quadraticCurveTo(-72, -30 + Math.sin(t * 8) * 2, -78, -10);
    c.stroke();
    c.fillStyle = lavaFill(c, -80, -6, 22, t);
    c.fillRect(-98, -9, 36, 5);
  }
  // the anvil, a glowing ingot on it
  c.fillStyle = "#3d3438";
  c.beginPath();
  c.moveTo(54, 0);
  c.lineTo(58, -10);
  c.lineTo(52, -16);
  c.lineTo(84, -16);
  c.lineTo(78, -10);
  c.lineTo(80, 0);
  c.closePath();
  c.fill();
  c.fillStyle = lit ? "#ffd070" : "#6a5a5a";
  c.fillRect(60, -21, 18, 5);
  if (lit && Math.sin(t * 4.4) > 0.85) {
    // sparks off the hammer blow
    c.fillStyle = "#ffe08a";
    for (let k = 0; k < 6; k++) c.fillRect(69 + Math.cos(k * 1.1) * (6 + k * 3), -24 - Math.abs(Math.sin(k * 1.1)) * (6 + k * 2), 2, 2);
  }
}

/* ------------------------------ the fire fountain ------------------------------ */

function fountain(c: Ctx, lit: boolean, t: number) {
  // the basin: a ring of obsidian, molten lava in it
  c.fillStyle = OBS;
  c.beginPath();
  c.ellipse(0, -6, 64, 22, 0, 0, Math.PI * 2);
  c.fill();
  c.fillRect(-64, -6, 128, 10);
  c.beginPath();
  c.ellipse(0, 4, 64, 22, 0, 0, Math.PI);
  c.fill();
  c.fillStyle = lit ? lavaFill(c, 0, -8, 56, t) : "#2a2024";
  c.beginPath();
  c.ellipse(0, -8, 54, 16, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = GOLD;
  c.lineWidth = 2;
  c.beginPath();
  c.ellipse(0, -6, 64, 22, 0, Math.PI, Math.PI * 2);
  c.stroke();
  if (lit) {
    // ripples on the lava
    c.strokeStyle = "rgba(255,240,170,0.6)";
    c.lineWidth = 1.2;
    for (let k = 0; k < 2; k++) {
      const ph = (t * 0.6 + k * 0.5) % 1;
      c.globalAlpha = 1 - ph;
      c.beginPath();
      c.ellipse(0, -8, 10 + ph * 40, 3 + ph * 12, 0, 0, Math.PI * 2);
      c.stroke();
    }
    c.globalAlpha = 1;
  }
  // the spout: tiers of obsidian
  slab(c, -10, -60, 20, 52);
  slab(c, -18, -40, 36, 8);
  c.fillStyle = OBS_HI;
  c.beginPath();
  c.ellipse(0, -62, 18, 6, 0, 0, Math.PI * 2);
  c.fill();
  if (!lit) return;
  // the jets: lava leaping in arcs out of the top, falling back into the basin as glowing drops
  c.strokeStyle = "#ffb03a";
  c.lineCap = "round";
  for (let j = 0; j < 4; j++) {
    const dir = j < 2 ? -1 : 1;
    const reach = j % 2 ? 46 : 30;
    const up = j % 2 ? 40 : 56;
    c.lineWidth = 3.2;
    c.beginPath();
    c.moveTo(0, -64);
    c.quadraticCurveTo(dir * reach * 0.5, -64 - up, dir * reach, -14);
    c.stroke();
    for (let k = 0; k < 3; k++) {
      const ph = (t * 1.2 + k / 3 + j * 0.25) % 1;
      // (along the jet's curve)
      const x = 2 * (1 - ph) * ph * dir * reach * 0.5 + ph * ph * dir * reach;
      const y = (1 - ph) * (1 - ph) * -64 + 2 * (1 - ph) * ph * (-64 - up) + ph * ph * -14;
      c.fillStyle = "#ffe08a";
      c.beginPath();
      c.arc(x, y, 2.4, 0, Math.PI * 2);
      c.fill();
    }
  }
  flame(c, 0, -64, 6, 22, t * 1.5);
  glow(c, 0, -40, 80, 0.22);
}

/* ------------------------------ the Royal Way ------------------------------ */

function pillar(c: Ctx, lit: boolean, t: number) {
  slab(c, -9, -74, 18, 74);
  // molten veins up it
  c.strokeStyle = lit ? `rgba(255,130,40,${(0.6 + Math.sin(t * 2) * 0.2).toFixed(3)})` : "rgba(80,64,64,0.8)";
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(-2, -6);
  c.lineTo(2, -30);
  c.lineTo(-3, -54);
  c.lineTo(1, -70);
  c.stroke();
  // a gold fire bowl on top
  c.fillStyle = GOLD;
  c.beginPath();
  c.moveTo(-15, -80);
  c.lineTo(15, -80);
  c.lineTo(9, -72);
  c.lineTo(-9, -72);
  c.closePath();
  c.fill();
  if (lit) {
    flame(c, 0, -80, 10, 30, t);
    glow(c, 0, -90, 40, 0.18);
  }
}

/* ------------------------------ the ember garden ------------------------------ */

function garden(c: Ctx, lit: boolean, t: number) {
  // black ash ground, a little lava pond in it
  c.fillStyle = "rgba(28,20,22,0.85)";
  c.beginPath();
  c.ellipse(0, 0, 80, 30, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = lit ? lavaFill(c, 22, 2, 22, t) : "#2a2024";
  c.beginPath();
  c.ellipse(22, 2, 22, 8, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = OBS_HI;
  c.lineWidth = 2;
  c.stroke();
  // obsidian crystals
  for (const [x, y, h] of [[-60, -2, 26], [-52, 6, 16], [58, -6, 22]] as const) {
    c.fillStyle = OBS;
    c.beginPath();
    c.moveTo(x - 6, y);
    c.lineTo(x - 2, y - h);
    c.lineTo(x + 5, y - h * 0.7);
    c.lineTo(x + 7, y);
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(200,160,255,0.35)";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x - 2, y - h);
    c.lineTo(x, y - 2);
    c.stroke();
  }
  // fire flowers: dark stems, petals of flame, swaying
  const flowers: [number, number][] = [[-38, -4], [-24, 8], [-10, -10], [-30, -16], [2, 10], [44, 14], [52, 4], [-46, 12], [8, -18], [36, -14]];
  flowers.forEach(([x, y], i) => {
    const sway = Math.sin(t * 1.6 + i) * 2.5;
    c.strokeStyle = "#3a2a24";
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + sway * 0.5, y - 8, x + sway, y - 15);
    c.stroke();
    if (lit) flame(c, x + sway, y - 13, 4, 11 + (i % 3) * 3, t * 1.2 + i);
    else {
      c.fillStyle = "#4a3a3a";
      c.beginPath();
      c.arc(x + sway, y - 16, 3, 0, Math.PI * 2);
      c.fill();
    }
  });
}

/* ------------------------------ the Temple of the Volcano ------------------------------ */

function temple(c: Ctx, lit: boolean, t: number) {
  // three tiers of obsidian, gold-edged
  const tiers: [number, number, number][] = [[-110, -46, 220], [-80, -94, 160], [-52, -136, 104]];
  for (const [x, y, w] of tiers) slab(c, x, y, w, (y === -46 ? 46 : 48));
  // the stair up the front: a lava fall pouring down it
  c.fillStyle = lit ? "#2a1a1a" : BASALT;
  c.beginPath();
  c.moveTo(-18, 0);
  c.lineTo(-12, -136);
  c.lineTo(12, -136);
  c.lineTo(18, 0);
  c.closePath();
  c.fill();
  if (lit) {
    const g = c.createLinearGradient(0, -136, 0, 0);
    g.addColorStop(0, "#fff0a0");
    g.addColorStop(0.4, "#ffa030");
    g.addColorStop(1, "#d2380f");
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(-12, 0);
    c.lineTo(-7, -136);
    c.lineTo(7, -136);
    c.lineTo(12, 0);
    c.closePath();
    c.fill();
    // the flow running down (light bands sliding down it)
    c.fillStyle = "rgba(255,250,210,0.55)";
    for (let k = 0; k < 4; k++) {
      const ph = (t * 0.5 + k / 4) % 1;
      const y = -136 + ph * 136;
      const half = 7 + ph * 5;
      c.fillRect(-half, y, half * 2, 3);
    }
    // a pool of it at the foot
    c.fillStyle = lavaFill(c, 0, 4, 26, t);
    c.beginPath();
    c.ellipse(0, 4, 26, 7, 0, 0, Math.PI * 2);
    c.fill();
  }
  // step lines across each tier
  c.strokeStyle = lit ? "rgba(255,120,40,0.45)" : "rgba(80,64,64,0.7)";
  c.lineWidth = 1;
  c.beginPath();
  for (const [x, y, w] of tiers) {
    c.moveTo(x, y + 16);
    c.lineTo(x + w, y + 16);
    c.moveTo(x, y + 32);
    c.lineTo(x + w, y + 32);
  }
  c.stroke();
  // fire pillars at the front corners
  for (const s of [-1, 1]) {
    c.save();
    c.translate(s * 98, 0);
    c.scale(0.8, 0.8);
    pillar(c, lit, t + s);
    c.restore();
  }
  // the eternal flame on top, in a great gold bowl
  c.fillStyle = GOLD;
  c.beginPath();
  c.moveTo(-30, -150);
  c.lineTo(30, -150);
  c.lineTo(20, -136);
  c.lineTo(-20, -136);
  c.closePath();
  c.fill();
  if (lit) {
    flame(c, -12, -150, 12, 40, t * 1.1);
    flame(c, 12, -150, 12, 44, t * 1.3 + 1);
    flame(c, 0, -150, 18, 64, t);
    glow(c, 0, -170, 90, 0.24);
  }
}

/* ------------------------------ the King's statue ------------------------------ */

function statue(c: Ctx, lit: boolean, t: number) {
  // the plinth
  slab(c, -40, -36, 80, 36);
  c.fillStyle = GOLD;
  c.fillRect(-40, -8, 80, 3);
  // the King in obsidian: a great hunched body, head, one arm up with the sword
  c.fillStyle = OBS;
  c.beginPath();
  c.moveTo(-34, -36);
  c.quadraticCurveTo(-46, -96, -20, -116);
  c.quadraticCurveTo(10, -126, 30, -108);
  c.quadraticCurveTo(44, -80, 34, -36);
  c.closePath();
  c.fill();
  c.beginPath();
  c.ellipse(8, -130, 22, 20, 0, 0, Math.PI * 2);
  c.fill();
  // the sword arm, raised
  c.lineWidth = 12;
  c.lineCap = "round";
  c.strokeStyle = OBS;
  c.beginPath();
  c.moveTo(26, -104);
  c.lineTo(44, -150);
  c.stroke();
  // a sheen on the obsidian
  c.strokeStyle = "rgba(255,255,255,0.12)";
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(-30, -60);
  c.quadraticCurveTo(-34, -96, -14, -110);
  c.stroke();
  // eyes: embers
  c.fillStyle = lit ? "#ffd070" : "#4a3a3a";
  c.fillRect(10, -134, 5, 3);
  c.fillRect(20, -134, 5, 3);
  // the gold crown + its real fire
  c.fillStyle = GOLD;
  c.beginPath();
  c.moveTo(-10, -146);
  c.lineTo(-10, -156);
  c.lineTo(-4, -150);
  c.lineTo(2, -162);
  c.lineTo(8, -150);
  c.lineTo(14, -164);
  c.lineTo(20, -150);
  c.lineTo(26, -156);
  c.lineTo(26, -146);
  c.closePath();
  c.fill();
  // the sword: an obsidian hilt, a blade of real fire
  c.fillStyle = GOLD;
  c.fillRect(38, -158, 14, 4);
  if (lit) {
    const prev = c.globalCompositeOperation;
    c.globalCompositeOperation = "lighter";
    const g = c.createLinearGradient(45, -158, 45, -214);
    g.addColorStop(0, "rgba(255,250,210,1)");
    g.addColorStop(0.5, "rgba(255,170,50,0.9)");
    g.addColorStop(1, "rgba(220,40,10,0)");
    c.fillStyle = g;
    const f = Math.sin(t * 12) * 1.5;
    c.beginPath();
    c.moveTo(41, -158);
    c.lineTo(43 + f, -190);
    c.lineTo(45, -216);
    c.lineTo(47 - f, -190);
    c.lineTo(49, -158);
    c.closePath();
    c.fill();
    c.globalCompositeOperation = prev;
    for (let k = 0; k < 4; k++) flame(c, -6 + k * 10, -150, 4, 14 + (k % 2) * 6, t * 1.2 + k);
    glow(c, 20, -170, 60, 0.2);
  } else {
    c.fillStyle = "#3a3034";
    c.fillRect(43, -200, 4, 42);
  }
}
