const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { addDino, walkable } = require('./dinos.ts');
const { T, TILE, MAP_W } = require('./types.ts');
const ib = require('./iceBridges.ts');
const pr = require('./passRoutes.ts');

/** Open dry ground with a river of lava (5 tiles wide) running down through it, well away from camp. */
function lavaRiver() {
  const w = new World(93, false, 6);
  const cx = Math.floor(w.camp.x / TILE) + 60, cy = Math.floor(w.camp.y / TILE) + 20;
  for (let y = cy - 10; y <= cy + 10; y++) for (let x = cx - 12; x <= cx + 12; x++) w.terrain.setTile(x, y, T.Dirt);
  w.nav.sync(w);
  for (let y = cy - 10; y <= cy + 10; y++) for (let x = cx - 2; x <= cx + 2; x++) w.lava.heat[y * MAP_W + x] = 0.5;
  return { w, cx, cy, west: { x: (cx - 7) * TILE, y: cy * TILE + 16 }, east: { x: (cx + 7) * TILE, y: cy * TILE + 16 } };
}

test('a river of lava across the way is spotted, bridged with ice by the crew at the bank, and saved', () => {
  const { w, cx, cy } = lavaRiver();
  const from = { x: (cx - 4) * TILE + 16, y: cy * TILE + 16 };
  const across = ib.lavaAcross(w, from.x, from.y, (cx + 8) * TILE, from.y);
  assert.ok(across, 'lava ahead');
  assert.ok(across.a.tx < cx - 2 && across.b.tx > cx + 2, `bank to bank (${across.a.tx} → ${across.b.tx})`);
  const yeti = addDino(w, 'yeti', from.x, from.y, { growth: 1 });
  const mid = cy * MAP_W + cx;
  assert.equal(walkable(w, yeti, cx * TILE + 16, cy * TILE + 16), false, 'no walking into lava');
  const br = ib.startBridge(w, across.a, across.b);
  assert.equal(ib.startBridge(w, across.a, across.b), br, 'one bridge for one crossing');
  let t = 0;
  while (!ib.layIce(w, br, 4, 0.5) && t < 100) t += 0.5;
  assert.ok(t < 30, `four Yetis lay it in a few seconds (${t}s)`);
  assert.ok(ib.onIceBridge(w, mid), 'deck over the middle of the lava');
  assert.ok(walkable(w, yeti, cx * TILE + 16, cy * TILE + 16), 'and they can walk on it');
  assert.equal(ib.lavaAcross(w, from.x, from.y, (cx + 8) * TILE, from.y), null, 'bridged: nothing to stop for now');
  // a reload: the flag brings it back
  const flags = [...w.flags].filter((f) => f.startsWith('iceBridge:'));
  assert.equal(flags.length, 1);
  const w2 = new World(93, false, 6);
  w2.flags.add(flags[0]);
  assert.ok(ib.iceBridges(w2).length === 1 && ib.onIceBridge(w2, mid), 'back after a reload');
});

test('too wide a river of lava is not bridged; no lava, nothing to do', () => {
  const { w, cx, cy } = lavaRiver();
  assert.equal(ib.lavaAcross(w, (cx - 8) * TILE, cy * TILE, (cx - 8) * TILE, (cy + 8) * TILE), null, 'none ahead');
  for (let y = cy - 10; y <= cy + 10; y++) for (let x = cx - 2; x <= cx + ib.MAX_SPAN + 4; x++) w.lava.heat[y * MAP_W + x] = 0.5;
  assert.equal(ib.lavaAcross(w, (cx - 4) * TILE, cy * TILE + 16, (cx + 40) * TILE, cy * TILE + 16), null, 'too wide');
});

test('a Yeti war route over to the burnt lands goes through a pass, not into the mountain', () => {
  const w = new World(93, false, 6);
  const from = { x: 250 * TILE, y: 40 * TILE };
  const to = { x: 330 * TILE, y: 60 * TILE };
  const via = pr.routeThrough(w, 'yetis', from, to);
  if (pr.mountainsBetween(w, from.x, from.y, to.x, to.y)) {
    assert.ok(via.length >= 2, 'through a way');
    for (const p of via) assert.ok(w.nav.passable('bigDino', p.x, p.y), 'every waypoint on open ground');
  } else assert.equal(via.length, 0);
});

test('a Yeti war party that meets a river of lava on the march halts, bridges it with ice, and marches on over it', () => {
  const clan = require('./yetiClan.ts');
  const { snowGround } = require('./snowBeasts.ts');
  const w = new World(21);
  Object.assign(w.randomEvents, { enabled: false });
  w.weather.auto = false; w.weather.rain = 0; w.weather.storm = 0; w.timePaused = true; w.time = 12;
  w.tribe.planT = Infinity; w.dragons.timer = Infinity; w.rivals.started = true; w.rivals['arriveT'] = Infinity;
  w.rivals.clans.length = 0; w.rivals.brutes.length = 0;
  for (const k of ['forest', 'seaFolk', 'sandFolk', 'snowFolk', 'snowLife', 'wildlife']) w[k].enabled = false;
  w.dinos.length = 0;
  w.view = { x0: -9000, x1: -8000, y0: -9000, y1: -8000 };
  const ys = [];
  for (let i = 0; i < 5; i++) ys.push(...w.snowLife.arrive(w, 'yeti', 1));
  for (let k = 0; k < 2; k++) { w.elapsed += 0.5; clan.clanTick(w, 0.5); }
  const site = clan.castleSite(w);
  let spot = null;
  for (let r = 1300; r < 2600 && !spot; r += 40) for (let a = 0; a < Math.PI * 2 && !spot; a += 0.2) {
    const x = site.x + Math.cos(a) * r, y = site.y + 80 + Math.sin(a) * r;
    if (!snowGround(w, x, y) && w.nav.passable('dino', x, y) && w.nav.passable('dino', x + 60, y) && w.nav.passable('dino', x - 60, y)) spot = { x, y };
  }
  assert.ok(spot);
  const lava = addDino(w, 'lavaFolk', spot.x, spot.y, { growth: 1, homeX: spot.x, homeY: spot.y });
  w.day = 10;
  for (let i = 0; i < w.snow.depth.length; i++) w.snow.depth[i] = 0.6;
  clan.loadClan(w, { demand: 99999 });
  clan.warNow(w);
  for (let k = 0; k < 2; k++) { w.elapsed += 0.5; clan.clanTick(w, 0.5); }
  assert.ok(clan.clanInfo(w).war, 'a war');
  // a river of lava across the way, two-thirds of the way there (4 tiles wide, square across the line)
  const gate = { x: site.x, y: site.y + 80 };
  const mx = gate.x + (spot.x - gate.x) * 0.62, my = gate.y + (spot.y - gate.y) * 0.62;
  const len = Math.hypot(spot.x - gate.x, spot.y - gate.y), ux = (spot.x - gate.x) / len, uy = (spot.y - gate.y) / len;
  const river = new Set();
  for (let s = -700; s <= 700; s += 8) for (let q = -2; q <= 2; q += 0.5) {
    const x = mx - uy * s + ux * q * TILE, y = my + ux * s + uy * q * TILE;
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (tx > 0 && ty > 0 && tx < MAP_W && ty < 120) river.add(ty * MAP_W + tx);
  }
  // (open ground either side of it: the river is what's in the way here, not a mountain)
  for (let s = -700; s <= 700; s += 8) for (let q = -8; q <= 8; q += 0.5) {
    const x = mx - uy * s + ux * q * TILE, y = my + ux * s + uy * q * TILE;
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (tx > 0 && ty > 0 && tx < MAP_W && ty < 120 && w.terrain.tileAt(x, y) !== T.Snow) w.terrain.setTile(tx, ty, T.Dirt);
  }
  w.nav.sync(w);
  const home = ys.filter((d) => !clan.inWarParty(w, d));
  const party = ys.filter((d) => clan.inWarParty(w, d));
  let built = false, crossed = false;
  for (let i = 0; i < 30 * 400 && !crossed; i++) {
    for (const j of river) w.lava.heat[j] = 0.5;
    for (const d of home) { d.x = site.x; d.y = site.y + 90; d.vx = d.vy = 0; d.think = 99; }
    // (the Lava Monster stays put where it is: this is about the march)
    if (w.dinos.includes(lava)) { lava.x = spot.x; lava.y = spot.y; lava.vx = lava.vy = 0; lava.think = 99; }
    w.update(1 / 30); w.events.length = 0;
    if (ib.iceBridges(w).some((b) => b.built >= 1)) built = true;
    // over: the warlord is on the far side of the lava from the castle
    const lord = clan.warlord(w);
    if (built && lord && ((lord.x - mx) * ux + (lord.y - my) * uy) > 3 * TILE) crossed = true;
  }
  assert.ok(built, 'an ice bridge over the lava');
  assert.ok(crossed, 'and the warlord marched over it');
  for (const d of party) if (w.dinos.includes(d)) assert.ok(d.health > 0.3, 'nobody burnt crossing');
});
