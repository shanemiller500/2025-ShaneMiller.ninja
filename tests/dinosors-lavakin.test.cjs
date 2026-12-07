// The magma beasts (Magma Rex, Magma Wyrm) and the lava snakes get along: they never hunt, bite, fight or eat each other.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename,
  });
  module._compile(outputText, filename);
};
const root = path.join(__dirname, '..', 'app', 'dinosors');
const { World } = require(path.join(root, 'sim', 'world.ts'));
const { addDino } = require(path.join(root, 'sim', 'dinos.ts'));
const { lavaKin } = require(path.join(root, 'sim', 'lavaBeastKinds.ts'));
const { T, TILE } = require(path.join(root, 'sim', 'types.ts'));

const DT = 1 / 30;
function world(seed) {
  const w = new World(seed, false);
  w.weather.auto = false;
  w.timePaused = true;
  w.time = 12;
  w.randomEvents.enabled = false;
  w.tribe.planT = Infinity;
  w.dragons.timer = Infinity;
  w.rivals['arriveT'] = Infinity;
  w.rivals.started = false;
  w.dinos.length = 0;
  w.humans.length = 0;
  // open ground well away from the camp
  const cx = Math.floor(w.camp.x / TILE) + 40, cy = Math.floor(w.camp.y / TILE);
  for (let y = cy - 12; y <= cy + 12; y++) for (let x = cx - 12; x <= cx + 12; x++) if (w.terrain.inBounds(x, y)) w.terrain.setTile(x, y, T.Grass);
  w.nav.sync(w);
  return { w, x: (cx + 0.5) * TILE, y: (cy + 0.5) * TILE };
}
const grown = { growth: 1, age: 9999, thirst: 0, energy: 1 };
function run(w, seconds, each) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    w.update(DT);
    w.events.length = 0;
    if (each) each(w);
  }
}

test('magma beasts + lava snakes are kin; others are not', () => {
  assert.ok(lavaKin({ species: 'magmaRex' }, { species: 'lavaSnake' }));
  assert.ok(lavaKin({ species: 'lavaSnake' }, { species: 'magmaWyrm' }));
  assert.ok(lavaKin({ species: 'magmaWyrm' }, { species: 'magmaRex' }));
  assert.ok(!lavaKin({ species: 'magmaRex' }, { species: 'trike' }));
  assert.ok(!lavaKin({ species: 'lavaSnake' }, { species: 'allo' }));
});

test('a very hungry Magma Rex and Magma Wyrm leave a lava snake right beside them alone, and it never bites them', () => {
  const { w, x, y } = world(7710);
  const rex = addDino(w, 'magmaRex', x, y, { ...grown, hunger: 0.9 });
  const wyrm = addDino(w, 'magmaWyrm', x - 90, y + 30, { ...grown, hunger: 0.9 });
  const snake = addDino(w, 'lavaSnake', x + 70, y + 10, { ...grown, hunger: 0 });
  const hp = { rex: rex.health, wyrm: wyrm.health, snake: snake.health };
  let went = false;
  run(w, 40, () => {
    for (const d of [rex, wyrm]) if (d.targetId === snake.id && ['stalk', 'chase', 'tussle'].includes(d.state)) went = true;
    if ([rex, wyrm].some((d) => snake.targetId === d.id)) went = true;
    // keep the magma beasts hungry (not starving: that hurts by itself), the snake fed, all close together
    rex.hunger = wyrm.hunger = 0.9;
    snake.hunger = 0;
    snake.x = x + 70; snake.y = y + 10;
  });
  assert.equal(went, false, 'nobody went for anybody');
  assert.ok(w.dinos.includes(snake), 'the snake is alive');
  assert.ok(snake.health >= hp.snake - 1e-9, `the snake unhurt (${snake.health})`);
  assert.ok(rex.health >= hp.rex - 1e-9 && wyrm.health >= hp.wyrm - 1e-9, 'the magma beasts unhurt');
});

test('a starving Allosaurus (not kin) will still go for a lava snake', () => {
  const { w, x, y } = world(7711);
  const allo = addDino(w, 'allo', x, y, { ...grown, hunger: 1 });
  const snake = addDino(w, 'lavaSnake', x + 70, y + 10, { ...grown, hunger: 0 });
  let went = false;
  run(w, 30, () => {
    if (allo.targetId === snake.id || snake.targetId === allo.id) went = true;
    allo.hunger = 1;
    snake.x = x + 70; snake.y = y + 10;
  });
  assert.ok(went, 'a fight between strangers still happens');
});
