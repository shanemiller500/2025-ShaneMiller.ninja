import type { RealmMonument } from "../sim/realmMonuments";
import { drawFlame } from "./sprites";

/** Broad stepped plinths, carved giants and luminous runes, in each realm's own stone. */
export function drawRealmMonument(c: CanvasRenderingContext2D, m: RealmMonument, t: number) {
  c.save(); c.translate(m.x, m.y); c.scale(m.scale, m.scale);
  const fire = m.side === "lava";
  const stone = fire ? "#353039" : "#b9cedc";
  const edge = fire ? "#17151f" : "#526c89";
  const light = fire ? "#6a5050" : "#edf8ff";
  const rune = fire ? "#ffa041" : "#80daff";
  c.fillStyle = "rgba(14,19,32,0.25)"; c.beginPath(); c.ellipse(12, 9, 65, 18, -0.1, 0, Math.PI * 2); c.fill();
  for (let k = 0; k < 3; k++) {
    const w = 108 - k * 18, y = -k * 11;
    c.fillStyle = edge; c.fillRect(-w / 2, y - 12, w, 16);
    c.fillStyle = stone; c.fillRect(-w / 2 + 2, y - 14, w - 4, 6);
    c.fillStyle = light; c.fillRect(-w / 2 + 3, y - 14, w - 6, 1.5);
  }
  c.strokeStyle = edge; c.lineWidth = 3; c.lineJoin = "round";
  if (m.kind === "obelisk") {
    c.fillStyle = stone; c.beginPath(); c.moveTo(-21, -30); c.lineTo(-16, -131); c.lineTo(0, -159); c.lineTo(18, -131); c.lineTo(23, -30); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = light; c.beginPath(); c.moveTo(0, -153); c.lineTo(-12, -127); c.lineTo(-14, -38); c.lineTo(0, -38); c.closePath(); c.fill();
    c.strokeStyle = rune; c.lineWidth = 2;
    for (let k = 0; k < 5; k++) { const y = -52 - k * 15; c.beginPath(); c.moveTo(-6, y - 6); c.lineTo(5, y); c.lineTo(-6, y + 6); c.stroke(); }
  } else {
    const body = (x: number, y: number, rx: number, ry: number) => {
      c.fillStyle = stone; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); c.strokeStyle = edge; c.stroke();
      c.strokeStyle = light; c.lineWidth = 2; c.beginPath(); c.ellipse(x - 3, y - 3, rx * 0.72, ry * 0.85, 0, Math.PI * 1.05, Math.PI * 1.5); c.stroke(); c.lineWidth = 3;
    };
    body(-17, -48, 13, 29); body(17, -48, 13, 29);
    body(-42, -89, 14, 36); body(42, -89, 14, 36);
    body(0, -90, 34, 44); body(0, -135, 23, 24);
    c.fillStyle = edge; c.beginPath(); c.ellipse(0, -131, 16, 11, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = rune; c.fillRect(-10, -137, 6, 3); c.fillRect(4, -137, 6, 3);
    c.strokeStyle = rune; c.lineWidth = 3; c.beginPath(); c.moveTo(-17, -110); c.lineTo(1, -91); c.lineTo(-9, -78); c.lineTo(12, -57); c.stroke();
    c.fillStyle = light;
    for (const x of [-8, 7]) { c.beginPath(); c.moveTo(x - 3, -121); c.lineTo(x, -131); c.lineTo(x + 4, -121); c.fill(); }
    if (fire) {
      c.fillStyle = "#a16d37"; c.beginPath(); c.moveTo(-25, -149); c.lineTo(-29, -175); c.lineTo(-12, -160); c.lineTo(0, -183); c.lineTo(13, -160); c.lineTo(30, -175); c.lineTo(25, -149); c.closePath(); c.fill();
      drawFlame(c, -39, -116, 0.8, t + m.x);
      drawFlame(c, 39, -116, 0.8, t + m.y);
    } else {
      c.fillStyle = "#eff9ff"; c.beginPath(); c.ellipse(0, -153, 23, 7, 0, Math.PI, Math.PI * 2); c.fill();
      c.strokeStyle = "#477aab"; c.lineWidth = 10; c.beginPath(); c.moveTo(-25, -115); c.lineTo(25, -115); c.lineTo(19, -89); c.stroke();
    }
  }
  c.fillStyle = rune;
  for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(k * 12, -23); c.lineTo(k * 12 + 3, -18); c.lineTo(k * 12, -13); c.lineTo(k * 12 - 3, -18); c.fill(); }
  c.restore();
}

/** Small fortified orc hamlets and their visible prison pens, spread through the ash wastes. */
export function drawOrcCamp(c: CanvasRenderingContext2D, x: number, y: number, t: number, prisoners: number) {
  c.save(); c.translate(x, y);
  for (const dx of [-95, 85]) {
    c.fillStyle = "#332c2c"; c.strokeStyle = "#17151c"; c.lineWidth = 3;
    c.beginPath(); c.moveTo(dx - 38, -8); c.lineTo(dx - 27, -58); c.lineTo(dx, -82); c.lineTo(dx + 30, -56); c.lineTo(dx + 39, -8); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = "#0f1015"; c.fillRect(dx - 11, -35, 22, 28);
    c.strokeStyle = "#ab7951"; c.beginPath(); c.moveTo(dx - 24, -58); c.lineTo(dx + 24, -58); c.stroke();
    c.fillStyle = "#d58d40"; c.beginPath(); c.moveTo(dx - 9, -82); c.lineTo(dx, -101); c.lineTo(dx + 9, -82); c.fill();
  }
  // A cage at the front, so prisoners can be seen between the bars.
  c.strokeStyle = "#796b61"; c.lineWidth = 3;
  c.strokeRect(28, -17, 68, 51);
  for (let dx = 28; dx <= 96; dx += 11) { c.beginPath(); c.moveTo(dx, -17); c.lineTo(dx, 34); c.stroke(); }
  c.strokeStyle = "#d8b284"; c.lineWidth = 1; c.strokeRect(27, -18, 70, 53);
  if (prisoners) { c.fillStyle = "#aee1f6"; c.font = "bold 10px sans-serif"; c.textAlign = "center"; c.fillText(prisoners + " captive" + (prisoners === 1 ? "" : "s"), 62, 49); }
  c.fillStyle = "#18151c"; c.beginPath(); c.ellipse(-20, 15, 24, 10, 0, 0, Math.PI * 2); c.fill();
  drawFlame(c, -20, 12, 1.4, t + x);
  c.restore();
}
