import type { Brute } from "../sim/types";

/** Orcs have their own silhouette and face: long pointed ears, heavy green brows, red eyes and huge tusks. */
export function drawOrc(c: CanvasRenderingContext2D, b: Brute, t: number, stoneTools = false) {
  const burnt = b.orc === "burnt";
  const skin = burnt ? "#53603a" : "#72883f";
  const dark = burnt ? "#283322" : "#3a5026";
  const lit = burnt ? "#8c9154" : "#a3ad62";
  const ink = "#171c15";
  const moving = Math.hypot(b.vx, b.vy) > 3;
  const gait = moving ? Math.sin(b.anim * 1.8) : 0;
  const attack = b.state === "fight" ? Math.max(0, 1 - b.cd / 0.5) : 0;
  const feast = (b.orcFeast ?? 0) > 0;
  c.save();
  c.fillStyle = "rgba(0,0,0,0.3)"; c.beginPath(); c.ellipse(1, 1, 21, 7, 0, 0, Math.PI * 2); c.fill();
  c.scale(b.dir, 1);
  // knocked over in a game (sim/orcGames.ts): flat on its back, legs in the air
  if (b.orcFun === "tumble") {
    c.translate(-6, -8);
    c.rotate(-1.35);
  }
  c.translate(0, -Math.abs(gait) * 2 + (feast ? 7 : 0));
  const limb = (x1: number, y1: number, x2: number, y2: number, width: number, color: string) => {
    c.lineCap = "round"; c.strokeStyle = ink; c.lineWidth = width + 3;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    c.strokeStyle = color; c.lineWidth = width; c.stroke();
  };
  // Thick bent legs, wrapped in burnt leather and iron boots.
  for (const side of [-1, 1]) {
    limb(side * 7, -24, side * 8 + gait * side * 8, -5, 10, dark);
    c.fillStyle = "#302c25"; c.beginPath(); c.ellipse(side * 8 + gait * side * 8 + 3, -3, 9, 4, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "#867856"; c.lineWidth = 2; c.beginPath(); c.moveTo(side * 7 - 3, -13); c.lineTo(side * 7 + 4, -13); c.stroke();
  }
  // Barrel chest with an uneven hide harness; nothing here uses Neanderthal anatomy or clothes.
  const chest = c.createLinearGradient(-20, -60, 18, -20); chest.addColorStop(0, lit); chest.addColorStop(0.45, skin); chest.addColorStop(1, dark);
  c.fillStyle = chest; c.strokeStyle = ink; c.lineWidth = 2;
  c.beginPath(); c.moveTo(-19, -56); c.quadraticCurveTo(-26, -37, -12, -22); c.lineTo(13, -22); c.quadraticCurveTo(26, -42, 20, -58); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = "#342e26"; c.beginPath(); c.moveTo(-19, -58); c.lineTo(-9, -61); c.lineTo(19, -26); c.lineTo(10, -21); c.closePath(); c.fill();
  c.fillStyle = "#746348"; c.fillRect(-15, -29, 32, 7);
  c.fillStyle = "#c5af76"; c.fillRect(1, -30, 8, 9); c.fillStyle = ink; c.fillRect(3, -28, 4, 5);
  // Shoulders and fists are exaggerated; the weapon arm sweeps during a blow.
  // (at home having fun: both fists up, cheering or dancing: sim/orcCampLife.ts)
  // (carrying a rock home over its head, sim/orcSettlement.ts: both arms up, holding it there)
  const up = b.orcRock ? 1 : b.orcFun === "cheer" || b.orcFun === "dance" || b.orcFun === "ride" ? 0.6 + Math.sin(t * 8 + b.id) * 0.4 : 0;
  limb(-16, -52, -23 - gait * 3 - up * 4, -29 - up * 50, 12, dark);
  c.save(); c.translate(18, -53); c.rotate(-0.2 - attack * 1.5 + gait * 0.12 - up * 2.4);
  limb(0, 0, 6, 26, 13, skin);
  c.fillStyle = "#627064"; c.fillRect(-5, 17, 20, 9);
  c.fillStyle = lit; c.beginPath(); c.ellipse(7, 29, 8, 7, 0, 0, Math.PI * 2); c.fill();
  if (b.orcRock) {
    // (no weapon while its hands are full)
  } else if (stoneTools && b.weapon === "spear") {
    // a stone-headed spear from the camp forge: a big knapped flint point, lashed on
    c.strokeStyle = "#543c29"; c.lineWidth = 4; c.beginPath(); c.moveTo(9, 51); c.lineTo(9, -39); c.stroke();
    c.fillStyle = "#7d776d"; c.strokeStyle = ink; c.lineWidth = 1.5; c.beginPath(); c.moveTo(9, -66); c.lineTo(20, -40); c.lineTo(15, -33); c.lineTo(3, -33); c.lineTo(-2, -40); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = "#a99a78"; c.lineWidth = 1; c.beginPath(); c.moveTo(5, -48); c.lineTo(9, -58); c.moveTo(13, -48); c.lineTo(10, -56); c.stroke();
    c.strokeStyle = "#c8b48a"; c.lineWidth = 2; for (const y of [-31, -28]) { c.beginPath(); c.moveTo(5, y); c.lineTo(13, y); c.stroke(); }
  } else if (stoneTools) {
    // a stone axe: a great chunk of rock lashed to the haft
    c.strokeStyle = "#5d4230"; c.lineWidth = 5; c.beginPath(); c.moveTo(9, 37); c.lineTo(9, -14); c.stroke();
    c.fillStyle = "#7d776d"; c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.moveTo(5, -22); c.lineTo(28, -30); c.lineTo(34, -14); c.lineTo(28, 2); c.lineTo(5, -4); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = "rgba(255,255,255,0.15)"; c.fillRect(10, -24, 14, 3);
    c.strokeStyle = "#c8b48a"; c.lineWidth = 2; c.beginPath(); c.moveTo(4, -18); c.lineTo(14, -8); c.moveTo(4, -9); c.lineTo(14, -19); c.stroke();
  } else if (b.weapon === "spear") {
    c.strokeStyle = "#543c29"; c.lineWidth = 4; c.beginPath(); c.moveTo(9, 51); c.lineTo(9, -39); c.stroke();
    c.fillStyle = "#8e9690"; c.strokeStyle = ink; c.lineWidth = 1.5; c.beginPath(); c.moveTo(9, -57); c.lineTo(17, -33); c.lineTo(9, -39); c.lineTo(1, -33); c.closePath(); c.fill(); c.stroke();
  } else {
    c.strokeStyle = "#5d4230"; c.lineWidth = 5; c.beginPath(); c.moveTo(9, 37); c.lineTo(9, -10); c.stroke();
    c.fillStyle = "#73766b"; c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.moveTo(8, -12); c.lineTo(27, -20); c.lineTo(29, -2); c.lineTo(8, 0); c.closePath(); c.fill(); c.stroke();
  }
  c.restore();
  // Swept pointed ears have their own inner cartilage, far outside the head.
  for (const side of [-1, 1]) {
    c.fillStyle = dark; c.strokeStyle = ink; c.lineWidth = 2;
    c.beginPath(); c.moveTo(side * 13, -76); c.quadraticCurveTo(side * 25, -85, side * 34, -81); c.quadraticCurveTo(side * 32, -61, side * 15, -59); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = "#85805a"; c.lineWidth = 2; c.beginPath(); c.moveTo(side * 17, -68); c.lineTo(side * 29, -77); c.stroke();
  }
  const face = c.createLinearGradient(-20, -84, 20, -51); face.addColorStop(0, dark); face.addColorStop(0.45, skin); face.addColorStop(0.8, lit); face.addColorStop(1, dark);
  c.fillStyle = face; c.strokeStyle = ink; c.lineWidth = 2;
  c.beginPath(); c.moveTo(-19, -79); c.quadraticCurveTo(-22, -58, -13, -48); c.quadraticCurveTo(4, -38, 19, -51); c.quadraticCurveTo(27, -66, 18, -83); c.closePath(); c.fill(); c.stroke();
  // Black bristled hair and a jagged beard, like the supplied reference.
  c.fillStyle = "#20251d";
  c.beginPath(); c.moveTo(-19, -71); c.lineTo(-24, -86);
  for (let k = 0; k < 9; k++) c.lineTo(-22 + k * 5, -88 - (k % 2 ? 7 : 0));
  c.lineTo(22, -77); c.lineTo(14, -81); c.lineTo(-12, -81); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(-17, -55); c.lineTo(-21, -44); c.lineTo(-10, -47); c.lineTo(-6, -36); c.lineTo(0, -42); c.lineTo(6, -34); c.lineTo(11, -45); c.lineTo(19, -44); c.lineTo(19, -55); c.quadraticCurveTo(0, -43, -17, -55); c.fill();
  // Deep eye sockets and an angry sloping brow.
  c.fillStyle = "#22271b";
  for (const x of [-8, 10]) { c.beginPath(); c.ellipse(x, -69, 7, 4, 0.15, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = "#d3482e"; c.fillRect(-10, -69, 4, 2.5); c.fillRect(9, -69, 4, 2.5);
  c.strokeStyle = dark; c.lineWidth = 6; c.beginPath(); c.moveTo(-16, -76); c.lineTo(-3, -71); c.moveTo(3, -71); c.lineTo(18, -77); c.stroke();
  c.strokeStyle = lit; c.lineWidth = 1; c.beginPath(); c.moveTo(-14, -78); c.lineTo(-3, -75); c.moveTo(3, -75); c.lineTo(16, -79); c.moveTo(-3, -83); c.lineTo(-1, -76); c.moveTo(2, -84); c.lineTo(3, -77); c.stroke();
  c.fillStyle = dark; c.beginPath(); c.moveTo(0, -72); c.lineTo(-7, -61); c.quadraticCurveTo(2, -57, 9, -62); c.closePath(); c.fill();
  // Broad mouth with four curved ivory tusks, rather than a human face with painted skin.
  c.fillStyle = "#352321"; c.beginPath(); c.ellipse(2, -54 + (feast ? Math.sin(t * 14) : 0), 14, 5, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#d9cf9d"; c.strokeStyle = "#77704a"; c.lineWidth = 1;
  for (const x of [-12, 14]) { c.beginPath(); c.moveTo(x - 3, -50); c.quadraticCurveTo(x - 7, -59, x - 3, -69); c.quadraticCurveTo(x, -57, x + 3, -51); c.closePath(); c.fill(); c.stroke(); }
  for (const x of [-5, 7]) { c.beginPath(); c.moveTo(x - 2, -52); c.lineTo(x, -60); c.lineTo(x + 2, -52); c.fill(); }
  // Scar and staples; burnt orcs retain green skin under glowing, scorched patches.
  c.strokeStyle = burnt ? "#d08546" : "#a58869"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(12, -84); c.lineTo(8, -73); c.lineTo(13, -62); c.stroke();
  c.strokeStyle = "#adb5a2"; c.lineWidth = 1;
  for (const y of [-79, -76]) { c.beginPath(); c.moveTo(7, y); c.lineTo(13, y + 1); c.stroke(); }
  if (b.orcRock) {
    // the rock, held up over its head
    const bob = Math.abs(gait) * 2;
    c.fillStyle = "#8a857d"; c.strokeStyle = ink; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-22, -98 - bob); c.lineTo(-14, -116 - bob); c.lineTo(8, -121 - bob); c.lineTo(24, -110 - bob); c.lineTo(22, -94 - bob); c.lineTo(-4, -90 - bob); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = "rgba(255,255,255,0.14)"; c.beginPath(); c.moveTo(-14, -113 - bob); c.lineTo(8, -118 - bob); c.lineTo(6, -112 - bob); c.lineTo(-12, -108 - bob); c.closePath(); c.fill();
    c.fillStyle = lit; for (const x of [-20, 21]) { c.beginPath(); c.ellipse(x, -95 - bob, 6, 5, 0, 0, Math.PI * 2); c.fill(); }
  }
  c.restore();
}
