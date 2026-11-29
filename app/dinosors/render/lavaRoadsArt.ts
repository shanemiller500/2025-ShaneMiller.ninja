/* ------------------------------------------------------------------ */
/*  The Fire Road (sim/lavaRoads.ts): a lava bridge's deck, tile by    */
/*  tile (obsidian slabs with molten seams, basalt curbs, fire posts,  */
/*  the glowing head where the lava is still being poured), the fire   */
/*  beacons on the snow, and the hearth a fire march carries.          */
/*  Black obsidian + basalt + gold trim, like the rest of the Lava     */
/*  Kingdom. Glows kept soft (one additive gradient each).             */
/* ------------------------------------------------------------------ */
type Ctx = CanvasRenderingContext2D;

const OBS = "#1e1620";
const OBS_HI = "#3a2c34";
const BASALT = "#2b2126";
const BASALT_HI = "#43343a";
const GOLD = "#e0a42a";

/** A deck tile's sides that face open water (they get a railing; the south one shows the slab's edge). */
export const DECK_N = 1;
export const DECK_E = 2;
export const DECK_S = 4;
export const DECK_W = 8;

const hash = (n: number) => {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};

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

function lavaFill(c: Ctx, x: number, y: number, r: number, t: number) {
  const g = c.createRadialGradient(x, y, r * 0.1, x, y, r);
  const a = Math.sin(t * 2) * 0.06;
  g.addColorStop(0, "#fff0a0");
  g.addColorStop(0.35 + a, "#ffa030");
  g.addColorStop(1, "#c3300e");
  return g;
}

/**
 * One tile of a lava bridge's deck, drawn from its top-left corner (s px square). `rail`: which sides face open
 * water (a basalt railing; the south one shows the slab's glowing edge; sides onto more deck or onto the bank stay
 * open). `heat`: 0 set hard … 1 just poured (molten, crusting over). `dmg`: 0 sound … 1 about to go. `post`: a fire
 * post on its railing.
 */
export function drawDeckTile(c: Ctx, s: number, rail: number, heat: number, dmg: number, t: number, seed: number, post: boolean) {
  const r = (k: number) => hash(seed * 31 + k);
  // the slab's edge over the water, on the near (south) side: thick obsidian, molten seam glowing out of it
  if (rail & DECK_S) {
    c.fillStyle = "#120c10";
    c.fillRect(0, s - 1, s, 7);
    c.fillStyle = `rgba(255,120,30,${(0.35 + heat * 0.5 + Math.sin(t * 2.4 + seed) * 0.08).toFixed(3)})`;
    c.fillRect(0, s + 2, s, 1.5);
    // a drip of lava down into the river, steaming
    if (r(9) < 0.45) {
      const dx = 4 + r(10) * (s - 8);
      const dl = 3 + ((t * 3 + r(11) * 7) % 6);
      c.fillStyle = "rgba(255,150,50,0.75)";
      c.fillRect(dx, s + 4, 1.6, dl);
    }
  }
  // the deck: obsidian slab, faceted
  c.fillStyle = OBS;
  c.fillRect(0, 0, s, s);
  c.fillStyle = OBS_HI;
  c.beginPath();
  c.moveTo(r(1) * s * 0.4, 0);
  c.lineTo(s * (0.5 + r(2) * 0.3), 0);
  c.lineTo(s * (0.3 + r(3) * 0.3), s * (0.35 + r(4) * 0.3));
  c.closePath();
  c.globalAlpha = 0.5;
  c.fill();
  c.globalAlpha = 1;
  // molten seams between the slabs (they throb, softly)
  const pulse = 0.4 + Math.sin(t * 2 + seed * 0.7) * 0.12 + heat * 0.4;
  const seams = () => {
    c.beginPath();
    const y0 = s * (0.25 + r(5) * 0.5);
    c.moveTo(0, y0);
    c.lineTo(s * 0.35, y0 + (r(6) - 0.5) * 8);
    c.lineTo(s * 0.7, y0 + (r(7) - 0.5) * 10);
    c.lineTo(s, y0 + (r(8) - 0.5) * 6);
    const x0 = s * (0.3 + r(12) * 0.4);
    c.moveTo(x0, 0);
    c.lineTo(x0 + (r(13) - 0.5) * 8, s * 0.5);
    c.lineTo(x0 + (r(14) - 0.5) * 10, s);
  };
  seams();
  c.strokeStyle = `rgba(255,110,20,${Math.min(1, pulse).toFixed(3)})`;
  c.lineWidth = 1.6;
  c.stroke();
  const prev = c.globalCompositeOperation;
  c.globalCompositeOperation = "lighter";
  seams();
  c.strokeStyle = `rgba(255,170,60,${(pulse * 0.25).toFixed(3)})`;
  c.lineWidth = 4;
  c.stroke();
  c.globalCompositeOperation = prev;
  // just poured: molten, a dark crust closing over it
  if (heat > 0.02) {
    c.globalAlpha = Math.min(1, heat);
    c.fillStyle = lavaFill(c, s / 2, s / 2, s * 0.8, t + seed);
    c.fillRect(0, 0, s, s);
    c.globalAlpha = Math.min(1, heat) * 0.85;
    c.fillStyle = "#3a1a12";
    for (let k = 0; k < 4; k++) {
      const px = r(20 + k) * s;
      const py = r(30 + k) * s;
      const pr = (3 + r(40 + k) * 5) * (1.2 - heat * 0.6);
      c.beginPath();
      c.ellipse(px, py, pr * 1.3, pr, r(50 + k) * 3, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    // bubbling
    const bk = (t * 1.3 + r(60)) % 1;
    if (heat > 0.5) {
      c.strokeStyle = `rgba(255,230,150,${(0.6 * (1 - bk)).toFixed(3)})`;
      c.lineWidth = 1;
      c.beginPath();
      c.arc(s * (0.3 + r(61) * 0.4), s * (0.3 + r(62) * 0.4), 1 + bk * 4, 0, Math.PI * 2);
      c.stroke();
    }
  }
  // knocked about: cracks; badly, a chunk gone (the river showing through, steaming)
  if (dmg > 0.15) {
    c.strokeStyle = "#07050a";
    c.lineWidth = 1.3;
    const n = Math.ceil(dmg * 4);
    for (let k = 0; k < n; k++) {
      const x = r(70 + k) * s;
      const y = r(80 + k) * s;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(Math.max(1, Math.min(s - 1, x + (r(90 + k) - 0.5) * 12)), Math.max(1, Math.min(s - 1, y + (r(100 + k) - 0.5) * 12)));
      c.lineTo(Math.max(1, Math.min(s - 1, x + (r(110 + k) - 0.5) * 18)), Math.max(1, Math.min(s - 1, y + (r(120 + k) - 0.5) * 18)));
      c.stroke();
    }
    if (dmg > 0.55 && r(130) < (dmg - 0.45) * 0.8) {
      const hx = s * (0.25 + r(131) * 0.5);
      const hy = s * (0.25 + r(132) * 0.5);
      c.fillStyle = "#2c4c5c";
      c.beginPath();
      c.ellipse(hx, hy, 6, 4, r(133) * 3, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "rgba(255,120,30,0.6)";
      c.lineWidth = 1;
      c.stroke();
    }
  }
  // curbs along the open sides: a row of basalt blocks, gold-capped now and then
  const curb = (x: number, y: number, w: number, h: number, along: boolean) => {
    c.fillStyle = BASALT;
    c.fillRect(x, y, w, h);
    c.fillStyle = BASALT_HI;
    if (along) c.fillRect(x, y, w, 2);
    else c.fillRect(x, y, 2, h);
    c.fillStyle = "#120c10";
    const n = 3;
    for (let k = 1; k < n; k++) {
      if (along) c.fillRect(x + (w * k) / n, y, 1, h);
      else c.fillRect(x, y + (h * k) / n, w, 1);
    }
  };
  if (rail & DECK_N) curb(0, -4, s, 6, true);
  if (rail & DECK_S) curb(0, s - 5, s, 5, true);
  if (rail & DECK_W) curb(-1, 0, 5, s, false);
  if (rail & DECK_E) curb(s - 4, 0, 5, s, false);
  // a fire post on the railing: a squat obsidian pillar, gold band, a flame on top
  if (post && rail) {
    const px = rail & DECK_W ? 2 : rail & DECK_E ? s - 2 : s * 0.5;
    const py = rail & (DECK_W | DECK_E) ? s * 0.6 : rail & DECK_N ? -2 : s - 3;
    c.fillStyle = "rgba(20,10,10,0.35)";
    c.beginPath();
    c.ellipse(px, py + 2, 7, 2.5, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = OBS;
    c.fillRect(px - 4, py - 16, 8, 16);
    c.fillStyle = OBS_HI;
    c.fillRect(px - 4, py - 16, 2, 16);
    c.fillStyle = GOLD;
    c.fillRect(px - 5, py - 17, 10, 2);
    c.fillRect(px - 4.5, py - 6, 9, 1.5);
    c.fillStyle = lavaFill(c, px, py - 18, 5, t + seed);
    c.beginPath();
    c.ellipse(px, py - 18, 4, 1.6, 0, 0, Math.PI * 2);
    c.fill();
    if (dmg < 0.8) {
      flame(c, px, py - 18, 3.2, 13, t + seed * 1.3);
      glow(c, px, py - 20, 22, 0.16);
    }
  }
}

/**
 * A fire beacon, standing on its foot at (0, 0): three obsidian legs bound in gold holding up a basalt bowl of
 * lava, roaring flames, and the patch of thawed ground round it. Going up it rises leg by leg (no fire till it's
 * done); knocked about it leans and cracks, and shakes for a moment when it's hit.
 */
export function drawBeacon(c: Ctx, built: number, hp: number, t: number, seed: number, hitAgo: number) {
  const k = Math.max(0, Math.min(1, built));
  const lit = k >= 1;
  // the ground it's thawed: dark wet earth, a faint warm sheen
  if (lit) {
    c.fillStyle = "rgba(58,44,38,0.42)";
    c.beginPath();
    c.ellipse(0, 2, 54, 18, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgba(255,120,40,0.07)";
    c.beginPath();
    c.ellipse(0, 2, 40, 13, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = "rgba(20,10,10,0.35)";
  c.beginPath();
  c.ellipse(0, 2, 22, 6, 0, 0, Math.PI * 2);
  c.fill();
  c.save();
  // hit: a shake; damaged: a lean
  const shake = hitAgo < 0.4 ? Math.sin(hitAgo * 60) * (0.4 - hitAgo) * 8 : 0;
  c.translate(shake, 0);
  c.rotate((1 - hp) * 0.2 * (seed % 2 ? 1 : -1));
  const top = -46;
  if (!lit) {
    c.beginPath();
    c.rect(-60, (top - 20) * k - 2, 120, -(top - 20) * k + 30);
    c.clip();
  }
  // the legs
  const leg = (x0: number, y0: number, x1: number, w0: number) => {
    c.fillStyle = OBS;
    c.beginPath();
    c.moveTo(x0 - w0, y0);
    c.lineTo(x1 - 2, top + 6);
    c.lineTo(x1 + 2, top + 6);
    c.lineTo(x0 + w0, y0);
    c.closePath();
    c.fill();
    c.fillStyle = GOLD;
    const mx = x0 + (x1 - x0) * 0.45;
    c.fillRect(mx - 3, y0 + (top + 6 - y0) * 0.45, 6, 2);
  };
  leg(-17, 0, -7, 3.5);
  leg(17, 0, 7, 3.5);
  leg(0, 5, 0, 3);
  c.fillStyle = OBS_HI;
  c.fillRect(-16, -1, 2, 1.5);
  // the bowl
  c.fillStyle = BASALT;
  c.beginPath();
  c.moveTo(-17, top);
  c.quadraticCurveTo(-15, top + 14, 0, top + 15);
  c.quadraticCurveTo(15, top + 14, 17, top);
  c.closePath();
  c.fill();
  c.fillStyle = GOLD;
  c.fillRect(-17, top - 1, 34, 2.2);
  c.fillStyle = BASALT_HI;
  c.beginPath();
  c.ellipse(0, top, 17, 4.5, 0, 0, Math.PI * 2);
  c.fill();
  // spikes round the rim
  c.fillStyle = OBS;
  for (let i = -2; i <= 2; i++) {
    const x = i * 7.5;
    c.beginPath();
    c.moveTo(x - 2, top - 1);
    c.lineTo(x, top - 7 - Math.abs(i));
    c.lineTo(x + 2, top - 1);
    c.fill();
  }
  if (lit) {
    c.fillStyle = lavaFill(c, 0, top, 14, t + seed);
    c.beginPath();
    c.ellipse(0, top, 14, 3.5, 0, 0, Math.PI * 2);
    c.fill();
    const f = 0.55 + hp * 0.45;
    flame(c, -6, top, 5 * f, 24 * f, t + seed);
    flame(c, 5, top, 5.5 * f, 30 * f, t * 1.1 + seed + 2);
    flame(c, 0, top, 4 * f, 20 * f, t * 0.9 + seed + 4);
    glow(c, 0, top - 10, 62, 0.12);
    // embers drifting up
    const prev = c.globalCompositeOperation;
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 4; i++) {
      const a = (t * 0.6 + i / 4 + hash(seed + i) * 0.3) % 1;
      c.fillStyle = `rgba(255,190,90,${(0.8 * (1 - a)).toFixed(3)})`;
      c.fillRect(Math.sin(t * 2 + i * 2) * 8 + (hash(seed * 7 + i) - 0.5) * 14, top - 18 - a * 50, 1.8, 1.8);
    }
    c.globalCompositeOperation = prev;
  }
  // cracks where it's been clubbed
  if (hp < 0.85) {
    c.strokeStyle = "rgba(255,110,30,0.7)";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-8, top + 4);
    c.lineTo(-3, top + 9);
    c.lineTo(-6, top + 13);
    if (hp < 0.5) {
      c.moveTo(6, top + 3);
      c.lineTo(2, top + 10);
      c.moveTo(-12, -14);
      c.lineTo(-9, -22);
    }
    c.stroke();
  }
  c.restore();
}

/**
 * The fire march's hearth, at (0, 0) on the ground between its two bearers: a basalt cauldron of lava slung under
 * two poles they carry on their shoulders (`carried`), or set down on the ground, poles lying beside it.
 */
export function drawHearth(c: Ctx, t: number, carried: boolean, hp: number, dir: number) {
  c.fillStyle = "rgba(20,10,10,0.3)";
  c.beginPath();
  c.ellipse(0, 2, 26, 7, 0, 0, Math.PI * 2);
  c.fill();
  const z = carried ? 34 + Math.sin(t * 6) * 1.5 : 0;
  c.save();
  c.translate(0, -z);
  if (carried) {
    // the poles, shoulder to shoulder
    c.strokeStyle = "#2a1a16";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-34, -16);
    c.lineTo(34, -16);
    c.moveTo(-34, -11);
    c.lineTo(34, -11);
    c.stroke();
    c.strokeStyle = GOLD;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-10, -16);
    c.lineTo(-6, -6);
    c.moveTo(10, -16);
    c.lineTo(6, -6);
    c.stroke();
  } else {
    c.strokeStyle = "#2a1a16";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-30 * dir, 3);
    c.lineTo(30 * dir, 0);
    c.moveTo(-28 * dir, 7);
    c.lineTo(32 * dir, 5);
    c.stroke();
  }
  // the cauldron
  c.fillStyle = BASALT;
  c.beginPath();
  c.moveTo(-12, -8);
  c.quadraticCurveTo(-13, 6, 0, 7);
  c.quadraticCurveTo(13, 6, 12, -8);
  c.closePath();
  c.fill();
  c.fillStyle = GOLD;
  c.fillRect(-12.5, -9, 25, 2);
  c.fillStyle = lavaFill(c, 0, -8, 10, t);
  c.beginPath();
  c.ellipse(0, -8, 10, 3, 0, 0, Math.PI * 2);
  c.fill();
  if (hp > 0) {
    flame(c, -3, -8, 4, 16 * (0.6 + hp * 0.4), t);
    flame(c, 4, -8, 3.5, 13 * (0.6 + hp * 0.4), t * 1.2 + 3);
    glow(c, 0, -14, 46, 0.15);
  }
  c.restore();
}

/**
 * A lava catapult on its foot at (0, 0), facing `dir` (1 = right): a great basalt frame bound in gold, its throwing
 * arm with a bucket of molten rock (empty for a moment after a shot, the arm flung up), a counterweight of black
 * glass. Going up it rises out of the ground; knocked about it cracks and shakes when hit.
 */
export function drawCatapult(c: Ctx, built: number, hp: number, t: number, shotAgo: number, hitAgo: number, dir: number) {
  const k = Math.max(0, Math.min(1, built));
  if (k <= 0) return;
  c.fillStyle = "rgba(20,10,10,0.35)";
  c.beginPath();
  c.ellipse(0, 3, 62, 13, 0, 0, Math.PI * 2);
  c.fill();
  c.save();
  const shake = hitAgo < 0.4 ? Math.sin(hitAgo * 60) * (0.4 - hitAgo) * 8 : 0;
  c.translate(shake, 0);
  c.scale(dir, 1);
  if (k < 1) {
    c.beginPath();
    c.rect(-90, -150 * k - 2, 180, 150 * k + 20);
    c.clip();
  }
  // the base: a sled of basalt beams
  c.fillStyle = BASALT;
  c.fillRect(-56, -12, 112, 12);
  c.fillStyle = BASALT_HI;
  c.fillRect(-56, -12, 112, 3);
  c.fillStyle = GOLD;
  for (const x of [-46, 0, 42]) c.fillRect(x, -11, 4, 10);
  // the A-frame uprights
  c.fillStyle = OBS;
  c.beginPath();
  c.moveTo(-30, -10);
  c.lineTo(-6, -74);
  c.lineTo(4, -74);
  c.lineTo(-18, -10);
  c.closePath();
  c.moveTo(26, -10);
  c.lineTo(4, -74);
  c.lineTo(-6, -74);
  c.lineTo(14, -10);
  c.closePath();
  c.fill();
  c.fillStyle = GOLD;
  c.beginPath();
  c.arc(-1, -72, 5, 0, Math.PI * 2);
  c.fill();
  // the arm: cocked back (bucket low behind), flung up just after a shot, winding back down after
  const fling = shotAgo < 0.35 ? shotAgo / 0.35 : shotAgo < 2.5 ? 1 - (shotAgo - 0.35) / 2.15 : 0;
  const ang = -0.45 - fling * 1.75;
  c.save();
  c.translate(-1, -72);
  c.rotate(ang);
  // (the long end toward the back: the bucket; the short end: the counterweight)
  c.fillStyle = "#2a1a16";
  c.fillRect(-84, -3.5, 112, 7);
  c.strokeStyle = GOLD;
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(-60, -3.5);
  c.lineTo(-60, 3.5);
  c.moveTo(-30, -3.5);
  c.lineTo(-30, 3.5);
  c.stroke();
  // counterweight: a block of black glass hanging off the short end
  c.fillStyle = OBS;
  c.fillRect(18, 0, 22, 26);
  c.fillStyle = OBS_HI;
  c.fillRect(18, 0, 5, 26);
  c.fillStyle = `rgba(255,110,30,${(0.5 + Math.sin(t * 2) * 0.1).toFixed(3)})`;
  c.fillRect(22, 10, 14, 2);
  // the bucket
  c.fillStyle = BASALT;
  c.beginPath();
  c.moveTo(-94, -10);
  c.quadraticCurveTo(-92, 6, -80, 6);
  c.quadraticCurveTo(-70, 4, -70, -10);
  c.closePath();
  c.fill();
  const loaded = shotAgo > 2.5 && k >= 1;
  if (loaded) {
    c.fillStyle = lavaFill(c, -82, -12, 12, t);
    c.beginPath();
    c.arc(-82, -12, 10, 0, Math.PI * 2);
    c.fill();
    flame(c, -82, -18, 5, 16, t);
    glow(c, -82, -14, 40, 0.14);
  }
  c.restore();
  // cracks + a lean when it's been clubbed
  if (hp < 0.7) {
    c.strokeStyle = "rgba(255,110,30,0.7)";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-20, -40);
    c.lineTo(-14, -30);
    c.lineTo(-20, -20);
    if (hp < 0.4) {
      c.moveTo(-40, -10);
      c.lineTo(-30, -4);
    }
    c.stroke();
  }
  c.restore();
}

/**
 * A giant lava spear launcher on its foot at (0, 0), facing `dir`: a huge obsidian crossbow on a basalt pedestal,
 * gold-bound, its bow drawn back with a flaming lava spear as long as a tree laid in it (gone for a moment after it
 * shoots, the string slack).
 */
export function drawLavaLance(c: Ctx, built: number, hp: number, t: number, shotAgo: number, hitAgo: number, dir: number) {
  const k = Math.max(0, Math.min(1, built));
  if (k <= 0) return;
  c.fillStyle = "rgba(20,10,10,0.35)";
  c.beginPath();
  c.ellipse(0, 3, 56, 12, 0, 0, Math.PI * 2);
  c.fill();
  c.save();
  const shake = hitAgo < 0.4 ? Math.sin(hitAgo * 60) * (0.4 - hitAgo) * 8 : 0;
  const recoil = shotAgo < 0.3 ? (0.3 - shotAgo) * 20 : 0;
  c.translate(shake - recoil * dir, 0);
  c.scale(dir, 1);
  if (k < 1) {
    c.beginPath();
    c.rect(-90, -110 * k - 2, 180, 110 * k + 20);
    c.clip();
  }
  // the pedestal
  c.fillStyle = BASALT;
  c.beginPath();
  c.moveTo(-22, 0);
  c.lineTo(-14, -30);
  c.lineTo(14, -30);
  c.lineTo(22, 0);
  c.closePath();
  c.fill();
  c.fillStyle = GOLD;
  c.fillRect(-16, -31, 32, 3);
  // the stock: a long beam of obsidian
  c.fillStyle = OBS;
  c.fillRect(-52, -40, 104, 9);
  c.fillStyle = OBS_HI;
  c.fillRect(-52, -40, 104, 2);
  // the bow: two great curved limbs of black glass, gold tips (drawn back when loaded)
  const loaded = shotAgo > 1.5 && k >= 1;
  const pull = loaded ? 1 : Math.min(1, shotAgo / 1.5) * 0.6;
  const bx = 36;
  c.strokeStyle = OBS;
  c.lineWidth = 6;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(bx - 14 * pull, -82);
  c.quadraticCurveTo(bx + 14, -60, bx + 6, -36);
  c.quadraticCurveTo(bx + 14, -12, bx - 14 * pull, 10);
  c.stroke();
  c.fillStyle = GOLD;
  c.beginPath();
  c.arc(bx - 14 * pull, -82, 3.5, 0, Math.PI * 2);
  c.arc(bx - 14 * pull, 10, 3.5, 0, Math.PI * 2);
  c.fill();
  // the string, back to the catch
  const sx = loaded ? -30 : bx - 14 * pull - 4;
  c.strokeStyle = "#e9d6a0";
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(bx - 14 * pull, -82);
  c.lineTo(sx, -36);
  c.lineTo(bx - 14 * pull, 10);
  c.stroke();
  // the giant lava spear laid in it
  if (loaded) {
    c.strokeStyle = "#2a1a16";
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(-34, -42);
    c.lineTo(60, -42);
    c.stroke();
    c.fillStyle = OBS;
    c.beginPath();
    c.moveTo(60, -48);
    c.lineTo(80, -42);
    c.lineTo(60, -36);
    c.closePath();
    c.fill();
    c.fillStyle = `rgba(255,140,40,${(0.7 + Math.sin(t * 6) * 0.15).toFixed(3)})`;
    c.fillRect(62, -43, 12, 2);
    flame(c, 70, -44, 5, 14, t * 1.2);
    glow(c, 70, -44, 34, 0.14);
  }
  if (hp < 0.7) {
    c.strokeStyle = "rgba(255,110,30,0.7)";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-6, -28);
    c.lineTo(2, -18);
    c.lineTo(-4, -8);
    c.stroke();
  }
  c.restore();
}

/** A lava boulder in flight, at (0, 0): a lump of molten rock wrapped in flame, its crust cracking. */
export function drawLavaBoulder(c: Ctx, r: number, t: number) {
  glow(c, 0, 0, r * 3, 0.22);
  c.fillStyle = lavaFill(c, -r * 0.3, -r * 0.3, r * 1.2, t);
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#3a1a12";
  // (crust plates tumbling round it as it spins)
  for (let i = 0; i < 6; i++) {
    const a = i * 2.39 + t * 3;
    const d = r * (0.35 + (i % 3) * 0.2);
    c.beginPath();
    c.moveTo(Math.cos(a) * d, Math.sin(a) * d);
    c.lineTo(Math.cos(a + 0.5) * d * 1.15, Math.sin(a + 0.5) * d * 1.15);
    c.lineTo(Math.cos(a + 0.3) * d * 0.7, Math.sin(a + 0.3) * d * 0.7);
    c.closePath();
    c.fill();
  }
  flame(c, 0, -r * 0.4, r * 0.7, r * 1.8, t * 1.4);
}
