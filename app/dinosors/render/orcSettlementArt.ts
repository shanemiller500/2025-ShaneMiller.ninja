/* ------------------------------------------------------------------ */
/*  The orcs' stone camp (sim/orcSettlement.ts): idol, huts, wall,     */
/*  forge, lookout posts, the camp's rock pile, and the rocks flying   */
/*  about in the stone toss (sim/orcGames.ts). Drawn at the piece's    */
/*  foot; `built` 0..1 raises it from a heap of stones.                */
/* ------------------------------------------------------------------ */
import type { OrcPieceKind } from "../sim/orcSettlement";
import type { TossedRock } from "../sim/orcGames";

const INK = "#1b1a18";
const STONE = ["#7f7a72", "#8f8a83", "#6f6a63", "#9a948a"];

/** A rough stone block (knapped corners), its top lit. */
function block(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, k: number) {
  c.fillStyle = STONE[k % STONE.length];
  c.strokeStyle = INK;
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(x + 2, y);
  c.lineTo(x + w - 3, y + 1);
  c.lineTo(x + w, y + h - 2);
  c.lineTo(x + w - 2, y + h);
  c.lineTo(x + 1, y + h - 1);
  c.lineTo(x, y + 3);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = "rgba(255,255,255,0.13)";
  c.fillRect(x + 2, y + 1, w - 5, 2);
}

/** A heap of loose rocks (the start of anything, and the camp's pile). */
export function drawRockHeap(c: CanvasRenderingContext2D, x: number, y: number, n: number) {
  const m = Math.min(14, Math.max(1, n));
  c.save();
  c.translate(x, y);
  c.fillStyle = "rgba(0,0,0,0.25)";
  c.beginPath();
  c.ellipse(0, 2, 12 + m * 2.2, 5 + m * 0.5, 0, 0, Math.PI * 2);
  c.fill();
  for (let k = 0; k < m; k++) {
    const row = Math.floor(Math.sqrt(k));
    const col = k - row * row;
    const rx = (col - row) * 9 + ((k * 7) % 5) - 2;
    const ry = -row * 7 - ((k * 3) % 3);
    c.fillStyle = STONE[k % STONE.length];
    c.strokeStyle = INK;
    c.lineWidth = 1.2;
    c.beginPath();
    c.ellipse(rx, ry, 7 + (k % 3), 5 + (k % 2), (k % 4) * 0.4, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  c.restore();
}

/** One of the camp's stone pieces at its foot (x, y). */
export function drawOrcPiece(c: CanvasRenderingContext2D, kind: OrcPieceKind, x: number, y: number, built: number, t: number, seed: number, hx = 20, hy = 0) {
  if (built <= 0) return;
  c.save();
  c.translate(x, y);
  if (built < 1) {
    // going up: a heap of stones, the piece rising out of it
    drawRockHeap(c, 0, 4, 3 + Math.round(built * 5));
    c.globalAlpha = 0.55 + built * 0.45;
    c.beginPath();
    c.rect(-90, -160 * built - Math.abs(hy), 180, 170 + Math.abs(hy) * 2);
    c.clip();
  }
  if (kind !== "wall") {
    c.fillStyle = "rgba(0,0,0,0.28)";
    c.beginPath();
    c.ellipse(0, 2, kind === "hut" ? 40 : 30, 7, 0, 0, Math.PI * 2);
    c.fill();
  }
  switch (kind) {
    case "wall": {
      // a stretch of dry-stone wall along the ring (from -h to +h, a little over so they join), stakes on top
      const len = Math.hypot(hx, hy) * 2 + 8;
      const n = Math.max(2, Math.ceil(len / 11));
      const ux = (hx * 2 + Math.sign(hx || 1) * 8) / (n - 1);
      const uy = (hy * 2) / (n - 1);
      const sx0 = -hx - Math.sign(hx || 1) * 4;
      // (back to front, so the nearer blocks overlap)
      const cols = Array.from({ length: n }, (_, k) => k).sort((a, z) => (uy >= 0 ? a - z : z - a));
      c.fillStyle = "rgba(0,0,0,0.25)";
      c.beginPath();
      for (const k of cols) c.ellipse(sx0 + ux * k, -hy + uy * k + 2, 10, 4, 0, 0, Math.PI * 2);
      c.fill();
      for (const k of cols) {
        const px = sx0 + ux * k;
        const py = -hy + uy * k;
        for (let r = 0; r < 3; r++) block(c, px - 8 + (r % 2) * 2, py - 9 - r * 9, 16, 9, k * 2 + r + seed);
        if ((k + seed) % 2 === 0) {
          c.strokeStyle = "#4c3826";
          c.lineWidth = 3;
          c.beginPath();
          c.moveTo(px, py - 27);
          c.lineTo(px + 1, py - 39 - ((k + seed) % 3) * 2);
          c.stroke();
        }
      }
      break;
    }
    case "hut": {
      // round dry-stone wall, a hide roof, a dark door, a skull over it
      for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) block(c, -36 + k * 15 - (r % 2) * 5, -10 - r * 10, 15, 10, k * 3 + r + seed);
      c.fillStyle = "#5a4330";
      c.strokeStyle = INK;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-42, -30);
      c.quadraticCurveTo(-10, -78, 4, -84);
      c.quadraticCurveTo(14, -78, 44, -30);
      c.closePath();
      c.fill();
      c.stroke();
      c.strokeStyle = "#3a2b1f";
      c.lineWidth = 1.5;
      for (const sx of [-24, -8, 10, 26]) {
        c.beginPath();
        c.moveTo(sx, -32);
        c.lineTo(sx * 0.2 + 3, -78);
        c.stroke();
      }
      c.strokeStyle = "#4c3826";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(0, -82);
      c.lineTo(-6, -96);
      c.moveTo(6, -82);
      c.lineTo(12, -95);
      c.stroke();
      c.fillStyle = "#14110f";
      c.beginPath();
      c.moveTo(-9, 0);
      c.lineTo(-9, -18);
      c.quadraticCurveTo(0, -26, 9, -18);
      c.lineTo(9, 0);
      c.closePath();
      c.fill();
      c.fillStyle = "#d9cf9d";
      c.beginPath();
      c.arc(0, -30, 4, 0, Math.PI * 2);
      c.fill();
      break;
    }
    case "idol": {
      // a stack of great stones carved into an orc's head: tusks, glowing red eyes
      block(c, -20, -18, 40, 18, seed);
      block(c, -16, -40, 32, 22, seed + 1);
      c.fillStyle = "#7a756c";
      c.strokeStyle = INK;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-18, -40);
      c.lineTo(-22, -70);
      c.lineTo(-12, -80);
      c.lineTo(12, -80);
      c.lineTo(22, -70);
      c.lineTo(18, -40);
      c.closePath();
      c.fill();
      c.stroke();
      // ears
      for (const sd of [-1, 1]) {
        c.beginPath();
        c.moveTo(sd * 20, -70);
        c.lineTo(sd * 34, -80);
        c.lineTo(sd * 21, -58);
        c.closePath();
        c.fill();
        c.stroke();
      }
      const glow = 0.6 + Math.sin(t * 2.5 + seed) * 0.3;
      c.fillStyle = `rgba(255,70,40,${glow})`;
      c.fillRect(-11, -66, 7, 4);
      c.fillRect(4, -66, 7, 4);
      c.strokeStyle = INK;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-14, -72);
      c.lineTo(-3, -68);
      c.moveTo(3, -68);
      c.lineTo(14, -72);
      c.stroke();
      c.fillStyle = "#dcd2a0";
      for (const sx of [-10, 10]) {
        c.beginPath();
        c.moveTo(sx - 3, -47);
        c.quadraticCurveTo(sx - 4, -58, sx, -61);
        c.lineTo(sx + 3, -47);
        c.closePath();
        c.fill();
      }
      // offerings: bones + a burning bowl
      c.fillStyle = "#3a2e24";
      c.fillRect(22, -8, 12, 6);
      c.fillStyle = `rgba(255,${150 + Math.round(Math.sin(t * 9) * 40)},60,0.9)`;
      c.beginPath();
      c.ellipse(28, -11, 5, 4 + Math.sin(t * 11) * 1.5, 0, Math.PI, 0);
      c.fill();
      break;
    }
    case "forge": {
      // a stone kiln, its mouth glowing; a rock anvil; a rack of stone axes
      for (let r = 0; r < 4; r++) for (let k = 0; k < 3 - (r > 2 ? 1 : 0); k++) block(c, -24 + k * 16 + (r > 2 ? 8 : 0), -12 - r * 11, 16, 11, k + r * 2 + seed);
      c.fillStyle = "#2a1a12";
      c.beginPath();
      c.arc(-2, -12, 10, Math.PI, 0);
      c.fill();
      const g = 0.6 + Math.sin(t * 7 + seed) * 0.25;
      c.fillStyle = `rgba(255,${120 + Math.round(g * 60)},40,${g})`;
      c.beginPath();
      c.arc(-2, -10, 7, Math.PI, 0);
      c.fill();
      // chimney smoke
      c.fillStyle = "rgba(90,86,80,0.35)";
      for (let k = 0; k < 3; k++) {
        const s = (t * 0.5 + k / 3) % 1;
        c.beginPath();
        c.arc(4 + s * 8, -56 - s * 40, 5 + s * 8, 0, Math.PI * 2);
        c.fill();
      }
      block(c, 28, -12, 18, 12, seed + 3);
      c.strokeStyle = "#4c3826";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-34, 0);
      c.lineTo(-34, -32);
      c.moveTo(-48, 0);
      c.lineTo(-48, -32);
      c.moveTo(-52, -28);
      c.lineTo(-30, -28);
      c.stroke();
      c.fillStyle = "#77736a";
      c.strokeStyle = INK;
      c.lineWidth = 1;
      for (const ax of [-50, -41]) {
        c.beginPath();
        c.moveTo(ax, -26);
        c.lineTo(ax + 8, -22);
        c.lineTo(ax + 7, -14);
        c.lineTo(ax, -17);
        c.closePath();
        c.fill();
        c.stroke();
      }
      break;
    }
    case "post": {
      // a stone pillar, a stake platform on top, a war-horn banner
      for (let r = 0; r < 6; r++) block(c, -11 + (r % 2) * 2, -11 - r * 11, 20, 11, r + seed);
      c.fillStyle = "#4c3826";
      c.strokeStyle = INK;
      c.lineWidth = 1.5;
      c.fillRect(-20, -74, 40, 6);
      c.strokeRect(-20, -74, 40, 6);
      c.strokeStyle = "#4c3826";
      c.lineWidth = 3;
      for (const sx of [-18, -6, 6, 18]) {
        c.beginPath();
        c.moveTo(sx, -74);
        c.lineTo(sx, -88);
        c.stroke();
      }
      c.beginPath();
      c.moveTo(14, -74);
      c.lineTo(14, -116);
      c.stroke();
      const wave = Math.sin(t * 3 + seed) * 4;
      c.fillStyle = "#8c2a1c";
      c.beginPath();
      c.moveTo(14, -116);
      c.quadraticCurveTo(28, -112 + wave, 40, -114);
      c.lineTo(36, -104);
      c.quadraticCurveTo(26, -100 + wave, 14, -102);
      c.closePath();
      c.fill();
      c.fillStyle = "#dcd2a0";
      c.beginPath();
      c.arc(26, -108, 2.5, 0, Math.PI * 2);
      c.fill();
      break;
    }
  }
  c.restore();
}

/** A rock in the air in the stone toss, at time `now` (world seconds). */
export function drawTossedRock(c: CanvasRenderingContext2D, r: TossedRock, now: number) {
  const s = (now - r.at) / r.dur;
  if (s < 0 || s > 1) return;
  const x = r.x0 + (r.x1 - r.x0) * s;
  const y = r.y0 + (r.y1 - r.y0) * s;
  const z = Math.sin(s * Math.PI) * r.h + 30 * (1 - s);
  c.save();
  c.fillStyle = "rgba(0,0,0,0.22)";
  c.beginPath();
  c.ellipse(x, y + 2, 6, 2.5, 0, 0, Math.PI * 2);
  c.fill();
  c.translate(x, y - z);
  c.rotate(s * 9);
  c.fillStyle = STONE[1];
  c.strokeStyle = INK;
  c.lineWidth = 1.3;
  c.beginPath();
  c.ellipse(0, 0, 7, 5.5, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.restore();
}
