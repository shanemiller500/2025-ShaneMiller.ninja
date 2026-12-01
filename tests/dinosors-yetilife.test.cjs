// Yetis eat + drink (Nov 2026: they used to starve to death within a few game days, so they seemed to vanish),
// and Yetis + Lava Monsters are each other's sworn enemies: each goes for the other first, from further off.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const Module = require('node:module');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  return resolve.call(this, request.startsWith('@/') ? path.join(__dirname, '..', request.slice(2)) : request, parent, ...rest);
};
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename,
  });
  module._compile(outputText, filename);
};
const root = path.join(__dirname, '..', 'app', 'dinosors');
const { World: BaseWorld } = require(path.join(root, 'sim', 'world.ts'));
// (these tests keep their Lava Monsters on the first volcano, by the camp: in the game it's long extinct
// (extinctVolcano.ts), so here it's woken for them; the far east's volcano has its kingdom out at its own seat)
class World extends BaseWorld {
  constructor(...a) {
    super(...a);
    this.volcano.extinct = false;
  }
}
const { addDino } = require(path.join(root, 'sim', 'dinos.ts'));
const { T, TILE } = require(path.join(root, 'sim', 'types.ts'));
const lava = require(path.join(root, 'sim', 'lavaFolk.ts'));

const DT = 1 / 30;
function run(w, seconds) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    w.update(DT);
    w.events.length = 0;
  }
}
function quiet(seed = 21) {
  const w = new World(seed);
  w.randomEvents.enabled = false;
  w.weather.auto = false;
  w.weather.rain = 0;
  w.weather.storm = 0;
  w.timePaused = true;
  w.time = 12;
  w.day = 1;
  w.tribe.planT = Infinity;
  w.dragons.timer = Infinity;
  w.rivals.started = true;
  w.rivals['arriveT'] = Infinity;
  w.rivals.clans.length = 0;
  w.rivals.brutes.length = 0;
  w.forest.enabled = false;
  w.seaFolk.enabled = false;
  w.sandFolk.enabled = false;
  w.snowFolk.enabled = false;
  w.snowLife.enabled = false;
  w.wildlife.enabled = false;
  w.dinos.length = 0;
  w.view = { x0: -9000, x1: -8000, y0: -9000, y1: -8000 };
  return w;
}

test('a Yeti at its den eats (its frozen cache) and drinks (snow): it never starves, through a reload too', () => {
  const w = quiet();
  const [y] = w.snowLife.arrive(w, 'yeti', 1);
  assert.ok(y, 'a Yeti');
  y.hunger = 1;
  y.thirst = 1;
  y.health = 0.5;
  run(w, 90);
  assert.ok(w.dinos.includes(y), 'still alive');
  assert.ok(y.hunger < 0.6, `fed (hunger ${y.hunger.toFixed(2)})`);
  assert.ok(y.thirst < 0.6, `watered (thirst ${y.thirst.toFixed(2)})`);
  // days on end, saved + loaded halfway: still there, healthy
  run(w, 600);
  const l = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  l.view = w.view;
  run(l, 600);
  const back = l.dinos.find((d) => d.id === y.id);
  assert.ok(back, 'the Yeti is still there after a reload');
  assert.ok(back.health > 0.6, `healthy (${back.health.toFixed(2)})`);
});

test('Yetis + Lava Monsters are sworn enemies: each picks the other out first, from further off than anything else', () => {
  const w = quiet();
  const cx = Math.floor(w.volcano.x / TILE) + 12, cy = Math.floor(w.volcano.y / TILE) + 4;
  for (let yy = cy - 14; yy <= cy + 14; yy++) for (let xx = cx - 22; xx <= cx + 22; xx++) if (w.terrain.inBounds(xx, yy)) w.terrain.setTile(xx, yy, T.Dirt);
  w.nav.sync(w);
  const m = lava.spawnLavaFolk(w, cx * TILE + 16, cy * TILE + 16);
  // a raptor close by, a Yeti further off (beyond the range it'd go for anything else)
  const raptor = addDino(w, 'raptor', m.x + 200, m.y, { growth: 1 });
  const yeti = addDino(w, 'yeti', m.x - lava.LAVA_SENSE * 1.4, m.y, { growth: 1, homeX: m.x - lava.LAVA_SENSE * 1.4, homeY: m.y });
  let lavaOnYeti = false;
  let yetiOnLava = false;
  for (let i = 0; i < 90 && !(lavaOnYeti && yetiOnLava); i++) {
    w.update(DT);
    w.events.length = 0;
    if (m.targetId === yeti.id) lavaOnYeti = true;
    if (yeti.targetId === m.id) yetiOnLava = true;
    // (keep them in place: this is about who they pick)
    raptor.x = m.x + 200;
  }
  assert.ok(lavaOnYeti, `the Lava Monster goes for the Yeti over the nearer raptor (target ${m.targetId}, raptor ${raptor.id})`);
  assert.ok(yetiOnLava, `the Yeti goes for the Lava Monster, off the snow (target ${yeti.targetId})`);
});

test('a hungry Yeti goes to meat lying on its snow and eats it', () => {
  const w = quiet();
  const [y] = w.snowLife.arrive(w, 'yeti', 1);
  y.hunger = 0.9;
  let spot = null;
  for (let a = 0; a < 6.28 && !spot; a += 0.3) {
    const x = y.x + Math.cos(a) * 160, yy = y.y + Math.sin(a) * 120;
    if (require(path.join(root, 'sim', 'snowBeasts.ts')).snowGround(w, x, yy) && w.nav.passable('dino', x, yy)) spot = { x, y: yy };
  }
  assert.ok(spot, 'snow by the den');
  const meat = w.addItem('meat', spot.x, spot.y, { amount: 2 });
  let ate = false;
  for (let i = 0; i < 40 * 30 && !ate; i++) {
    w.update(DT);
    w.events.length = 0;
    if (y.state === 'eat' && y.targetId === meat.id) ate = true;
  }
  assert.ok(ate, `it ate the meat (state ${y.state}, hunger ${y.hunger.toFixed(2)})`);
});

test('a hungry Yeti eats people: one of ours caught on its snow is killed and eaten', () => {
  const w = quiet();
  const { addHuman } = require(path.join(root, 'sim', 'humans.ts'));
  const [y] = w.snowLife.arrive(w, 'yeti', 1);
  y.hunger = 0.9;
  const h = addHuman(w, y.x + 60, y.y);
  h.hp = 0.2;
  let gone = -1;
  for (let i = 0; i < 90 * 30 && gone < 0; i++) {
    w.update(DT);
    w.events.length = 0;
    if (!w.humans.includes(h)) gone = i;
  }
  assert.ok(gone >= 0, 'the person was taken');
  assert.ok(y.hunger < 0.3, `and eaten (hunger ${y.hunger.toFixed(2)})`);
});
