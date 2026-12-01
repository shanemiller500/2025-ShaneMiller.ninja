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
const { addDino } = require('./dinos.ts');
const { T, TILE } = require('./types.ts');
const lava = require('./lavaFolk.ts');
const war = require('./lavaWar.ts');

/** Clear ground on the volcano's slopes; a Lava Monster with the arm asked for, and a wild Yeti `gap` px east of it. */
function field(arm, gap) {
  const w = new World(4411, false);
  w.dinos.length = 0;
  w.weather.auto = false;
  w.weather.rain = 0;
  w.time = 12;
  w.timePaused = true;
  const cx = Math.floor(w.volcano.x / TILE) + 12, cy = Math.floor(w.volcano.y / TILE) + 4;
  for (let y = cy - 10; y <= cy + 10; y++) for (let x = cx - 14; x <= cx + 14; x++) if (w.terrain.inBounds(x, y)) w.terrain.setTile(x, y, T.Dirt);
  w.nav.sync(w);
  let d = lava.spawnLavaFolk(w, cx * TILE - 120, cy * TILE + 16);
  // (odd ids carry bows, even ones spears)
  while (war.armOf(d) !== arm) d = lava.spawnLavaFolk(w, cx * TILE - 120, cy * TILE + 16);
  for (const o of [...w.dinos]) if (o !== d) w.dinos.splice(w.dinos.indexOf(o), 1);
  const y = addDino(w, 'yeti', d.x + gap, d.y, { growth: 1 });
  // (one step, so the world knows the newcomers by id), then back where they were
  const at = { x: d.x, y: d.y };
  w.update(1 / 30);
  d.x = at.x;
  d.y = at.y;
  y.x = d.x + gap;
  y.y = d.y;
  y.health = 1;
  return { w, d, y };
}

test('half carry lava bows, half lava spears (by id); the king has his own arms', () => {
  assert.equal(war.armOf({ id: 3 }), 'bow');
  assert.equal(war.armOf({ id: 4 }), 'spear');
  assert.equal(war.armOf({ id: 5, lavaKing: true }), null);
});

test('a Yeti in sight: they take up arms (and it\'s only the Yetis they use them on)', () => {
  const { w, d, y } = field('spear', 300);
  d.think = 0;
  assert.equal(war.lavaWarThink(w, d), true);
  assert.equal(d.targetId, y.id);
  assert.ok(war.warPose(d), 'armed');
  assert.equal(d.state, 'wander', 'the spearman goes in');
  // no Yeti, just a raptor: no war, the old ways (lava balls + the touch)
  const { w: w2, d: d2, y: y2 } = field('spear', 300);
  w2.dinos.splice(w2.dinos.indexOf(y2), 1);
  addDino(w2, 'raptor', d2.x + 200, d2.y, { growth: 1 });
  assert.equal(war.lavaWarThink(w2, d2), false);
  assert.equal(war.warPose(d2), null);
});

test('an archer keeps its distance and shoots lava arrows that set the Yeti alight', () => {
  const { w, d, y } = field('bow', 240);
  assert.equal(war.lavaWarThink(w, d), true);
  assert.notEqual(d.state, 'wander', 'in range: it stands and shoots');
  const hp = y.health;
  let shot = false;
  for (let i = 0; i < 120; i++) {
    y.x = d.x + 240;
    y.y = d.y;
    y.vx = y.vy = 0;
    war.lavaWarAct(w, d, 1 / 30);
    if (war.warArrows(w).length) shot = true;
    war.warArrowsTick(w, 1 / 30);
  }
  assert.ok(shot, 'arrows in the air');
  assert.ok(y.health < hp - 0.04, `hit (${hp} → ${y.health})`);
  assert.ok(lava.aflameNow(w).has(y), 'burning');
  // too close: it backs off
  y.x = d.x + 60;
  d.state = 'idle';
  war.lavaWarThink(w, d);
  assert.equal(d.state, 'wander');
  assert.ok(d.tx < d.x, 'away from it');
});

test('a spearman runs it through with its burning spear', () => {
  const { w, d, y } = field('spear', 40);
  war.lavaWarThink(w, d);
  const hp = y.health;
  war.lavaWarAct(w, d, 1 / 30);
  assert.ok(Math.abs(hp - y.health - war.LAVA_SPEAR.hurt) < 1e-9, 'one thrust');
  assert.ok(war.warPose(d).thrust > 0.9, 'the thrust shows');
  war.lavaWarAct(w, d, 1 / 30);
  assert.ok(Math.abs(hp - y.health - war.LAVA_SPEAR.hurt) < 1e-9, 'then a moment to draw back');
});

test('enough of it and the Yeti goes down', () => {
  const { w, d, y } = field('spear', 40);
  war.lavaWarThink(w, d);
  for (let i = 0; i < 30 * 30 && y.health > 0; i++) {
    y.x = d.x + 40;
    y.y = d.y;
    war.lavaWarAct(w, d, 1 / 30);
  }
  assert.ok(y.health <= 0);
});
