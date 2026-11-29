/* ------------------------------------------------------------------ */
/*  Mountain Monk art: robed figures (saffron, ochre, maroon), the     */
/*  leader's lantern + staff, sitting / kneeling / walking poses, the  */
/*  soft column of light at the offering; and their places: stone huts */
/*  with prayer flags, the shrine + bell, a cairn, the high altar.     */
/*  Ceremonial routines and a defensive kung fu kick against orcs.    */
/* ------------------------------------------------------------------ */
import type { Monk, MonkPlace } from "../sim/monks";
import { shadeCurrentPath, storyFace, type Mood } from "./figureArt";

const INK = "rgba(58,36,20,0.8)";

const ROBES = ["#e0902a", "#c8642c", "#8e2b2b"];
const SKIN = "#c99a6c";
const FLAGS = ["#2f6fd6", "#f4f1e8", "#d63b2f", "#2e9b4f", "#f2c230"];

/** A monk; origin at their feet (already raised by z for the offering). */
export function drawMonk(c: CanvasRenderingContext2D, m: Monk, t: number, leader: boolean, night: boolean) {
  const robe = ROBES[m.robe % ROBES.length];
  c.save();
  // walking into the light: a warm glow round them as they rise, fading as they go
  if (m.glow > 0) {
    const g = c.createRadialGradient(0, -16, 2, 0, -16, 40);
    g.addColorStop(0, `rgba(255,236,170,${0.65 * m.glow})`);
    g.addColorStop(1, "rgba(255,236,170,0)");
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, -16, 40, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha *= 1 - m.glow * 0.85;
  }
  c.scale(m.dir, 1);
  if ((m.strike ?? 0) > 0) {
    // A swept robe, straight kicking leg and raised guard make the defensive kung fu readable.
    c.rotate(-0.18 * (m.strike ?? 0));
    c.strokeStyle = SKIN; c.lineWidth = 4; c.lineCap = "round";
    c.beginPath(); c.moveTo(1, -9); c.lineTo(20 * (m.strike ?? 0), -15); c.stroke();
    c.strokeStyle = "#4a3324"; c.lineWidth = 5; c.beginPath(); c.moveTo(17 * (m.strike ?? 0), -15); c.lineTo(23 * (m.strike ?? 0), -15); c.stroke();
    c.strokeStyle = SKIN; c.lineWidth = 3; c.beginPath(); c.moveTo(3, -20); c.lineTo(12, -26); c.stroke();
  }
  const sitting = m.state === "meditate" || m.state === "sit" || m.state === "tea" || m.state === "gaze" || m.state === "sleep" || m.state === "chant";
  const kneel = m.state === "kneel" || m.state === "ascend";
  const step = m.state === "walk" ? Math.sin(m.anim * 2.2) : 0;
  if (sitting || kneel) {
    // cross-legged (or kneeling): a wide robe at the bottom, upright body
    c.fillStyle = robe;
    c.beginPath();
    c.ellipse(0, -3, kneel ? 8 : 10, 4, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.moveTo(-6, -4);
    c.quadraticCurveTo(-6, -18, 0, -20);
    c.quadraticCurveTo(6, -18, 6, -4);
    c.closePath();
    c.fill();
    shadeCurrentPath(c, -6, -20, 6, -3, INK, 0.8);
    // hands together (meditating / praying) or resting on the knees
    c.fillStyle = SKIN;
    c.beginPath();
    c.ellipse(m.state === "gaze" ? 3 : 1.5, m.state === "meditate" || kneel ? -12 : -6, 1.8, 2.4, 0, 0, Math.PI * 2);
    c.fill();
    if (m.state === "tea") {
      c.fillStyle = "#c69b61";
      c.fillRect(2, -10, 7, 5);
      c.strokeStyle = "#ead3a2";
      c.lineWidth = 1;
      c.strokeRect(2, -10, 7, 5);
      c.beginPath(); c.arc(10, -8, 2, -Math.PI / 2, Math.PI / 2); c.stroke();
      c.strokeStyle = "rgba(245,239,221,0.65)";
      c.beginPath(); c.moveTo(5, -12); c.quadraticCurveTo(3, -15 - Math.sin(t * 2 + m.anim), 6, -18); c.stroke();
    }
    if (m.state === "chant") {
      c.fillStyle = "#f7d99a";
      c.beginPath(); c.arc(10, -25 + Math.sin(t * 3 + m.anim) * 2, 2, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "#f7d99a"; c.lineWidth = 1;
      c.beginPath(); c.moveTo(12, -25); c.lineTo(12, -31); c.lineTo(16, -29); c.stroke();
    }
  } else {
    // standing / walking: a long robe that swings with each step, sandalled feet
    c.fillStyle = "#4a3324";
    c.beginPath();
    c.ellipse(-2 - step * 2, 0, 2.6, 1.3, 0, 0, Math.PI * 2);
    c.ellipse(2 + step * 2, 0, 2.6, 1.3, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = robe;
    c.beginPath();
    c.moveTo(-4.5, -24);
    c.quadraticCurveTo(-7, -10, -6 - step * 1.4, -1);
    c.lineTo(6 + step * 1.4, -1);
    c.quadraticCurveTo(7, -10, 4.5, -24);
    c.closePath();
    c.fill();
    shadeCurrentPath(c, -7, -24, 7, -1, INK, 0.8);
    // the draped shoulder cloth (the other colour)
    c.fillStyle = ROBES[(m.robe + 1) % ROBES.length];
    c.beginPath();
    c.moveTo(-4.5, -24);
    c.lineTo(5, -14);
    c.lineTo(5, -19);
    c.lineTo(-1, -25);
    c.closePath();
    c.fill();
    // the leader carries a staff with a lantern (it glows at dusk + night)
    if (leader) {
      c.strokeStyle = "#6b4a28";
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(7, -2);
      c.lineTo(9, -34);
      c.stroke();
      c.fillStyle = "#3a2a1a";
      c.fillRect(7.5, -34, 4, 5);
      c.fillStyle = night ? "#ffd27a" : "#f1d9a0";
      c.fillRect(8.3, -33.2, 2.4, 3.4);
      if (night) {
        const g = c.createRadialGradient(9.5, -31, 0, 9.5, -31, 26);
        g.addColorStop(0, "rgba(255,210,120,0.45)");
        g.addColorStop(1, "rgba(255,210,120,0)");
        c.fillStyle = g;
        c.beginPath();
        c.arc(9.5, -31, 26, 0, Math.PI * 2);
        c.fill();
      }
    } else {
      // prayer beads in hand
      c.fillStyle = "#5b3a22";
      for (let i = 0; i < 4; i++) c.fillRect(4 + (i % 2), -15 + i * 1.6, 1.2, 1.2);
    }
  }
  // the shaved head
  const hy = sitting || kneel ? -24 : -28;
  const bow = m.state === "kneel" || m.state === "meditate" ? 1.5 : m.state === "gaze" ? -1.5 : 0;
  c.fillStyle = SKIN;
  c.strokeStyle = INK;
  c.lineWidth = 0.8;
  c.beginPath();
  c.arc(0.8, hy - 1 + bow, 5.2, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  // an ear, and the light on a shaved crown
  c.beginPath();
  c.ellipse(-2.6, hy + bow, 1.3, 1.7, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = "rgba(255,255,255,0.28)";
  c.beginPath();
  c.ellipse(-0.4, hy - 3.6 + bow, 2.4, 1.5, -0.3, 0, Math.PI * 2);
  c.fill();
  // a calm face: eyes closed in meditation, a small smile otherwise
  {
    const closed = m.state === "meditate" || m.state === "sleep" || m.state === "kneel" || m.state === "ascend" || m.state === "chant";
    const mood: Mood = closed ? "asleep" : m.state === "tea" || m.state === "gaze" ? "happy" : "calm";
    storyFace(c, 1.4, hy - 0.6 + bow - (m.state === "gaze" ? 0.6 : 0), { r: 4.1, skin: SKIN, brow: "#5a3a22", mood, id: m.id, t, nose: 0.9, ink: INK });
  }
  c.restore();
}

/** One of the monks' places (origin = its spot on the ground). */
export function drawMonkPlace(c: CanvasRenderingContext2D, p: MonkPlace, t: number, night: boolean, rite: boolean) {
  c.save();
  c.translate(p.x, p.y);
  switch (p.kind) {
    case "chapel": {
      // A stone chapel built into a snowy shelf: warm windows, a bell tower,
      // roof flags and a small terrace where the order gathers at sunrise.
      ground(c, 94);
      c.fillStyle = "#797a7a";
      c.fillRect(-93, -12, 186, 12);
      c.fillStyle = "#b9b8b0";
      for (let i = 0; i < 5; i++) c.fillRect(-30 + i * 12, -4 + i * 1.2, 60 - i * 12, 3);
      const wall = c.createLinearGradient(-80, -56, 80, 0);
      wall.addColorStop(0, "#d9d7c9");
      wall.addColorStop(0.55, "#aaa9a2");
      wall.addColorStop(1, "#777a7e");
      c.fillStyle = wall;
      c.fillRect(-77, -62, 154, 55);
      c.strokeStyle = "rgba(75,77,80,0.4)";
      c.lineWidth = 1.2;
      for (let row = 0; row < 5; row++) {
        const y = -57 + row * 10;
        c.beginPath(); c.moveTo(-75, y); c.lineTo(75, y); c.stroke();
        for (let col = 0; col < 8; col++) {
          const x = -72 + col * 20 + (row % 2) * 10;
          c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 10); c.stroke();
        }
      }
      c.fillStyle = "#454852";
      c.beginPath();
      c.moveTo(-88, -61); c.lineTo(0, -105); c.lineTo(88, -61); c.closePath(); c.fill();
      c.fillStyle = "#e9f1f0";
      c.beginPath();
      c.moveTo(-87, -65); c.quadraticCurveTo(-36, -105, 0, -109);
      c.quadraticCurveTo(38, -105, 87, -65);
      c.lineTo(83, -61); c.lineTo(0, -100); c.lineTo(-83, -61); c.closePath(); c.fill();
      c.fillStyle = "#d6dbdd";
      c.fillRect(-15, -127, 30, 30);
      c.fillStyle = "#454852";
      c.beginPath(); c.moveTo(-21, -127); c.lineTo(0, -147); c.lineTo(21, -127); c.closePath(); c.fill();
      c.strokeStyle = "#f7f4dd";
      c.lineWidth = 2;
      c.beginPath(); c.moveTo(0, -148); c.lineTo(0, -159); c.moveTo(-6, -153); c.lineTo(6, -153); c.stroke();
      c.fillStyle = "#41372f";
      c.beginPath(); c.arc(0, -114, 8, Math.PI, 0); c.lineTo(8, -103); c.lineTo(-8, -103); c.closePath(); c.fill();
      c.fillStyle = rite ? "#f7c35c" : "#b99148";
      c.beginPath(); c.ellipse(0, -109 + Math.sin(t * (rite ? 7 : 1)) * (rite ? 2 : 0.3), 4, 5, 0, 0, Math.PI * 2); c.fill();
      // Circular coloured glass catches the light above the doorway.
      c.fillStyle = "#3d5d6b";
      c.beginPath(); c.arc(0, -70, 11, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "#e6c875";
      c.lineWidth = 2;
      c.beginPath(); c.arc(0, -70, 11, 0, Math.PI * 2); c.moveTo(-10, -70); c.lineTo(10, -70); c.moveTo(0, -80); c.lineTo(0, -60); c.stroke();
      c.fillStyle = night ? "#ffc874" : "#a0d4d4";
      for (const x of [-51, 51]) {
        c.fillRect(x - 8, -45, 16, 22);
        c.strokeStyle = "#eee1b7"; c.strokeRect(x - 8, -45, 16, 22);
        c.beginPath(); c.moveTo(x, -45); c.lineTo(x, -23); c.stroke();
        if (night) glowAt(c, x, -33, 33);
      }
      c.fillStyle = "#4e3525";
      c.beginPath(); c.moveTo(-14, -7); c.lineTo(-14, -28); c.arc(0, -28, 14, Math.PI, 0); c.lineTo(14, -7); c.closePath(); c.fill();
      c.fillStyle = night ? "#efbd68" : "#8b5d35";
      c.fillRect(-10, -26, 20, 19);
      c.fillStyle = "#d5b772";
      c.beginPath(); c.arc(5, -18, 1.4, 0, Math.PI * 2); c.fill();
      if (night) glowAt(c, 0, -22, 54);
      for (const side of [-1, 1]) {
        const x = side * 98;
        c.strokeStyle = "#69523b"; c.lineWidth = 2;
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x, -68); c.stroke();
        c.fillStyle = "#cfaa50"; c.beginPath(); c.arc(x, -69, 3, 0, Math.PI * 2); c.fill();
        flagLine(c, side * 70, -78, x, -65, t, side < 0 ? 0 : 2);
      }
      break;
    }
    case "hut": {
      ground(c, 34);
      // dry-stone walls, a flat timber roof weighted with stones, a little door
      c.fillStyle = "#8d8478";
      c.fillRect(-30, -34, 60, 34);
      c.fillStyle = "rgba(60,54,48,0.4)";
      for (let r = 0; r < 4; r++) for (let k = 0; k < 5; k++) c.fillRect(-29 + k * 12 + (r % 2) * 6, -32 + r * 8, 10, 1.2);
      c.fillStyle = "#5c3d26";
      c.fillRect(-34, -40, 68, 7);
      c.fillStyle = "#9a9187";
      for (let k = 0; k < 5; k++) {
        c.beginPath();
        c.ellipse(-26 + k * 13, -41, 4, 2.4, 0, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = night ? "#ffcf74" : "#3a2a1c";
      c.fillRect(-6, -18, 12, 18);
      if (night) glowAt(c, 0, -10, 30);
      flagLine(c, -34, -40, 34, -40, t, 0);
      break;
    }
    case "shrine": {
      ground(c, 26);
      // a small white stupa: a stepped base, a dome, a spire, a bell hanging beside it
      c.fillStyle = "#e8e2d4";
      c.fillRect(-20, -10, 40, 10);
      c.fillRect(-15, -16, 30, 6);
      c.beginPath();
      c.arc(0, -16, 12, Math.PI, 0);
      c.fill();
      c.fillStyle = "#d4a838";
      c.beginPath();
      c.moveTo(-3, -28);
      c.lineTo(0, -44);
      c.lineTo(3, -28);
      c.closePath();
      c.fill();
      c.fillStyle = "#8e2b2b";
      c.fillRect(-12, -20, 24, 2);
      // the bell (it swings when they gather for the offering)
      const sw = rite ? Math.sin(t * 6) * 0.4 : Math.sin(t * 0.8) * 0.05;
      c.strokeStyle = "#6b4a28";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(22, 0);
      c.lineTo(22, -30);
      c.lineTo(34, -30);
      c.stroke();
      c.save();
      c.translate(30, -30);
      c.rotate(sw);
      c.fillStyle = "#b8862e";
      c.beginPath();
      c.moveTo(-4, 0);
      c.quadraticCurveTo(-5, 9, -6, 11);
      c.lineTo(6, 11);
      c.quadraticCurveTo(5, 9, 4, 0);
      c.closePath();
      c.fill();
      c.restore();
      if (night) glowAt(c, 0, -14, 34);
      break;
    }
    case "flags": {
      c.strokeStyle = "#6b4a28";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-40, 0);
      c.lineTo(-40, -46);
      c.moveTo(40, 0);
      c.lineTo(40, -38);
      c.stroke();
      flagLine(c, -40, -46, 40, -38, t, 1);
      flagLine(c, -40, -36, 40, -28, t, 2);
      break;
    }
    case "cairn": {
      ground(c, 16);
      c.fillStyle = "#9a948a";
      for (const [x, y, rx, ry] of [[0, -4, 12, 5], [1, -11, 9, 4], [-1, -17, 7, 3.4], [0, -22, 5, 2.8], [1, -26, 3, 2]] as const) {
        c.beginPath();
        c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        c.fill();
      }
      break;
    }
    case "altar": {
      ground(c, 64);
      // the high ledge: a long flat stone on two uprights, banners either side, a carved dragon sign
      c.fillStyle = "#8a8378";
      c.fillRect(-56, -14, 10, 14);
      c.fillRect(46, -14, 10, 14);
      c.fillStyle = "#a69e92";
      c.fillRect(-64, -20, 128, 8);
      c.strokeStyle = "rgba(255,226,140,0.8)";
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(0, -16, 3, 0, Math.PI * 2);
      c.moveTo(-8, -16);
      c.quadraticCurveTo(0, -24, 8, -16);
      c.stroke();
      for (const s of [-1, 1]) {
        c.strokeStyle = "#6b4a28";
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(s * 74, 0);
        c.lineTo(s * 74, -60);
        c.stroke();
        c.fillStyle = s < 0 ? "#e0902a" : "#8e2b2b";
        c.beginPath();
        c.moveTo(s * 74, -58);
        c.lineTo(s * 74 + s * 10 + Math.sin(t * 2 + s) * 2, -40);
        c.lineTo(s * 74, -30);
        c.closePath();
        c.fill();
      }
      // at the offering: a soft column of light from the sky onto the ledge
      if (rite) {
        const a = 0.25 + Math.sin(t * 1.4) * 0.08;
        const g = c.createLinearGradient(0, -400, 0, 0);
        g.addColorStop(0, "rgba(255,240,190,0)");
        g.addColorStop(0.6, `rgba(255,240,190,${a})`);
        g.addColorStop(1, `rgba(255,236,170,${a * 1.4})`);
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(-40, 0);
        c.lineTo(-80, -400);
        c.lineTo(160, -400);
        c.lineTo(120, 0);
        c.closePath();
        c.fill();
      }
      break;
    }
  }
  c.restore();
}

function ground(c: CanvasRenderingContext2D, r: number) {
  c.fillStyle = "rgba(40,34,40,0.18)";
  c.beginPath();
  c.ellipse(0, 1, r, r * 0.28, 0, 0, Math.PI * 2);
  c.fill();
}

function glowAt(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, "rgba(255,200,110,0.35)");
  g.addColorStop(1, "rgba(255,200,110,0)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

/** A line of prayer flags (five colours) sagging between two points, fluttering. */
function flagLine(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, t: number, seed: number) {
  c.strokeStyle = "rgba(240,230,210,0.8)";
  c.lineWidth = 0.8;
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + 8, x1, y1);
  c.stroke();
  const n = 9;
  for (let i = 1; i < n; i++) {
    const k = i / n;
    const x = x0 + (x1 - x0) * k;
    const y = y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * 8;
    c.fillStyle = FLAGS[(i + seed) % FLAGS.length];
    c.save();
    c.translate(x, y);
    c.rotate(Math.sin(t * 3 + i + seed) * 0.15);
    c.fillRect(-2.5, 0, 5, 6);
    c.restore();
  }
}
