// Our people never walk in water (sim/nav.ts "human"): not the shallows, not a river. They cross on a bridge, or go round.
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
const { addHuman, updateHuman, go } = require(path.join(root, 'sim', 'humans.ts'));
const { T, TILE, MAP_W } = require(path.join(root, 'sim', 'types.ts'));
const { isWaterTile } = require(path.join(root, 'sim', 'terrain.ts'));

function world() {
  const w = new World(9601, false);
  w.dinos.length = 0;
  w.randomEvents.enabled = false;
  w.weather.auto = false;
  w.timePaused = true;
  w.time = 12;
  w.humans.length = 0;
  const cx = Math.floor(w.camp.x / TILE) + 10, cy = Math.floor(w.camp.y / TILE);
  // dry ground, with a river running north-south through it (x = cx + 6..7)
  for (let y = cy - 12; y <= cy + 12; y++) for (let x = cx - 4; x <= cx + 18; x++) w.terrain.setTile(x, y, x === cx + 6 || x === cx + 7 ? T.River : T.Grass);
  w.nav.sync(w);
  return { w, cx, cy };
}
const wetAt = (w, h) => {
  const i = Math.floor(h.y / TILE) * MAP_W + Math.floor(h.x / TILE);
  return isWaterTile(w.terrain.tiles[i]) && !w.nav.isBridge(i) && !w.nav.isGate(i);
};

test('our people cannot walk in water: shallows + rivers are off limits; deep water too', () => {
  const { w, cx, cy } = world();
  assert.equal(w.nav.passable('human', (cx + 6.5) * TILE, (cy + 0.5) * TILE), false, 'a river');
  w.terrain.setTile(cx, cy, T.Shallow);
  w.nav.sync(w);
  assert.equal(w.nav.passable('human', (cx + 0.5) * TILE, (cy + 0.5) * TILE), false, 'the shallows');
  // animals still wade
  assert.equal(w.nav.passable('dino', (cx + 6.5) * TILE, (cy + 0.5) * TILE), true, 'an animal wades');
});

test('sent across a river with no bridge, they walk to the bank and never step in', () => {
  const { w, cx, cy } = world();
  const h = addHuman(w, (cx + 2) * TILE, (cy + 0.5) * TILE, false, {});
  go(h, 'walk', (cx + 12) * TILE, (cy + 0.5) * TILE);
  let wet = false;
  for (let i = 0; i < 30 * 20; i++) {
    w.nav.budget = 50000;
    updateHuman(w, h, 1 / 30);
    if (h.state !== 'walk') go(h, 'walk', (cx + 12) * TILE, (cy + 0.5) * TILE);
    if (wetAt(w, h)) wet = true;
  }
  assert.ok(!wet, 'never in the water');
  assert.ok(h.x < (cx + 6) * TILE, 'still on this side');
});

test('with a bridge they cross on it, dry-shod', () => {
  const { w, cx, cy } = world();
  // (one tile a piece, laid across the river)
  for (const x of [cx + 6, cx + 7]) {
    const b = w.colony.addBuilding(w, 'bridge', (x + 0.5) * TILE, (cy + 3.5) * TILE);
    assert.ok(b && typeof b === 'object', 'bridge placed');
    b.built = 1;
  }
  w.colony.version++;
  w.nav.sync(w);
  const h = addHuman(w, (cx + 2) * TILE, (cy + 0.5) * TILE, false, {});
  const goal = { x: (cx + 12) * TILE, y: (cy + 0.5) * TILE };
  go(h, 'walk', goal.x, goal.y);
  let wet = false;
  for (let i = 0; i < 30 * 40 && Math.hypot(h.x - goal.x, h.y - goal.y) > 10; i++) {
    w.nav.budget = 50000;
    updateHuman(w, h, 1 / 30);
    if (h.state !== 'walk') go(h, 'walk', goal.x, goal.y);
    if (wetAt(w, h)) wet = true;
  }
  assert.ok(Math.hypot(h.x - goal.x, h.y - goal.y) <= 10, `got across (${Math.round(h.x / TILE - cx)}, ${Math.round(h.y / TILE - cy)})`);
  assert.ok(!wet, 'only ever on the bridge');
});

test('someone already standing in water (an old save, a tumble) walks straight out', () => {
  const { w, cx, cy } = world();
  const h = addHuman(w, (cx + 6.5) * TILE, (cy + 0.5) * TILE, false, {});
  go(h, 'walk', (cx + 2) * TILE, (cy + 0.5) * TILE);
  for (let i = 0; i < 30 * 6; i++) updateHuman(w, h, 1 / 30);
  assert.ok(!wetAt(w, h), 'out on dry land');
});

test('blocked by water with no bridge: Auto lays one across (the builders put it up) — never wider than it should be', () => {
  const { w, cx, cy } = world();
  w.camp.learned.add('axe');
  const { bridgeTheWay, MAX_SPAN } = require(path.join(root, 'sim', 'autoBridge.ts'));
  const h = addHuman(w, (cx + 2) * TILE, (cy + 0.5) * TILE, false, {});
  h.role = 'auto';
  w.elapsed = 100;
  w.nav.budget = 50000;
  const laid = bridgeTheWay(w, h, (cx + 12) * TILE, (cy + 0.5) * TILE);
  assert.equal(laid, 2, 'one tile per tile of river');
  const bridges = w.colony.buildings.filter((b) => b.kind === 'bridge');
  assert.ok(bridges.every((b) => b.tx === cx + 6 || b.tx === cx + 7), 'right across the river');
  // asked again straight away: it doesn't lay a second one beside it
  w.elapsed = 200;
  assert.equal(bridgeTheWay(w, h, (cx + 12) * TILE, (cy + 4.5) * TILE), 0, 'one crossing at a time');
  // too wide a stretch: not bridged
  assert.ok(MAX_SPAN >= 4 && MAX_SPAN <= 12);
});
