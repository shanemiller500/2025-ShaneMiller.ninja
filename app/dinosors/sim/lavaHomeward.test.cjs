// Once a Lava Monster sets off home (gone cold, wandered too far, nightfall), it sticks to it: no stopping
// to fight on the way (lavaFolk.homewardThink).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World: BaseWorld } = require('./world.ts');
// (these tests keep their Lava Monsters on the first volcano, by the camp: in the game it's long extinct
// (extinctVolcano.ts), so here it's woken for them; the far east's volcano has its kingdom out at its own seat)
class World extends BaseWorld {
  constructor(...a) {
    super(...a);
    this.volcano.extinct = false;
  }
}
const { addHuman } = require('./humans.ts');
const { T, TILE } = require('./types.ts');
const lava = require('./lavaFolk.ts');

const DT = 1 / 30;
function arena() {
  const w = new World(4411, false);
  w.dinos.length = 0;
  w.weather.auto = false;
  w.weather.rain = 0;
  w.time = 12;
  w.timePaused = true;
  const cx = Math.floor(w.volcano.x / TILE) + 12, cy = Math.floor(w.volcano.y / TILE) + 4;
  for (let y = cy - 10; y <= cy + 10; y++) for (let x = cx - 10; x <= cx + 10; x++) if (w.terrain.inBounds(x, y)) w.terrain.setTile(x, y, T.Dirt);
  w.nav.sync(w);
  const d = lava.spawnLavaFolk(w, cx * TILE + 16, cy * TILE + 16);
  w.update(DT);
  return { w, d };
}
/** Run, with a guard kept right beside it the whole time (something it would normally go for). */
function tempt(w, d, h, s, each) {
  for (let i = 0; i < Math.round(s / DT); i++) {
    h.x = d.x + 60;
    h.y = d.y;
    h.hp = Math.max(h.hp, 0.9);
    w.update(DT);
    w.events.length = 0;
    if (each && each() === true) return true;
  }
  return false;
}

test('gone cold, it heads home to warm up and does not stop to fight on the way', () => {
  const { w, d } = arena();
  const h = addHuman(w, d.x + 60, d.y, false, { role: 'guard' });
  d.lavaHeat = 0.3;
  d.think = 0;
  lava.lavaThink(w, d);
  assert.equal(lava.goingHome(d), 'cold', 'it sets off home');
  const tx = d.tx, ty = d.ty;
  let fought = false;
  tempt(w, d, h, 6, () => {
    if (Math.hypot(d.tx - tx, d.ty - ty) > 1 || d.targetId === h.id) fought = true;
    // (keep it cold, so it's still on its way)
    d.lavaHeat = Math.min(d.lavaHeat, 0.45);
  });
  assert.equal(fought, false, 'it never turned on the guard');
  assert.equal(lava.goingHome(d), 'cold', 'still heading home');
  // warm again: the trip's over, and it's itself again
  d.lavaHeat = 1;
  d.think = 0;
  lava.lavaThink(w, d);
  assert.equal(lava.goingHome(d), null, 'warm: done');
});

test('a warm-ish one does not flip back to fighting the moment it is just over the cold line', () => {
  const { w, d } = arena();
  const h = addHuman(w, d.x + 60, d.y, false, { role: 'guard' });
  d.lavaHeat = 0.3;
  d.think = 0;
  lava.lavaThink(w, d);
  d.lavaHeat = lava.HEAT.cold + 0.1;
  tempt(w, d, h, 3, () => { d.lavaHeat = Math.min(d.lavaHeat, lava.HEAT.cold + 0.1); });
  assert.notEqual(d.targetId, h.id);
  assert.equal(lava.goingHome(d), 'cold', 'it keeps going till it is properly warm (' + lava.WARM_AGAIN + ')');
});

test('wandered too far: it picks one spot back home and heads straight there, ignoring what it passes', () => {
  const { w, d } = arena();
  d.x = d.homeX + lava.LAVA_HOME_R + 400;
  d.y = d.homeY;
  d.lavaHeat = 1;
  d.think = 0;
  lava.lavaThink(w, d);
  assert.equal(lava.goingHome(d), 'far');
  // set off: now a guard turns up right beside it
  const h = addHuman(w, d.x + 60, d.y, false, { role: 'guard' });
  const tx = d.tx, ty = d.ty;
  let moved = false;
  tempt(w, d, h, 4, () => {
    d.lavaHeat = 1;
    if (Math.hypot(d.tx - tx, d.ty - ty) > 1) moved = true;
  });
  assert.equal(moved, false, 'the same spot all the way (no zig-zag)');
  assert.notEqual(d.targetId, h.id);
  assert.ok(Math.hypot(d.x - d.homeX, d.y - d.homeY) < lava.LAVA_HOME_R + 400, 'and it is getting closer');
});
