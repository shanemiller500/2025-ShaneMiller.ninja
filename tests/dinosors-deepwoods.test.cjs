// The Deep Woods (deepWoods.ts): the pine forest between the eastern plateau and the Yetis' snow country, grown
// thick + tall. Big animals, Yetis + Lava Monsters can barely push through; people + small animals slip through slowly.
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
const root = path.join(__dirname, '..', 'app', 'dinosors', 'sim');
const { World } = require(path.join(root, 'world.ts'));
const woods = require(path.join(root, 'deepWoods.ts'));
const { addDino } = require(path.join(root, 'dinos.ts'));
const { TERRAIN_GEN } = require(path.join(root, 'terrain.ts'));
const { TILE, MAP_W, T } = require(path.join(root, 'types.ts'));

function grown(seed = 31) {
  const w = new World(seed, true, TERRAIN_GEN);
  w.randomEvents.enabled = false;
  for (let k = 0; k < 90 && !w.flags.has(woods.DEEP_WOODS_FLAG); k++) w.update(1 / 30);
  assert.ok(w.flags.has(woods.DEEP_WOODS_FLAG), 'the woods have grown');
  return w;
}
const tilesOf = (w) => { const m = woods.deepWoodsMask(w); const out = []; for (let i = 0; i < m.length; i++) if (m[i]) out.push(i); return out; };

test('the Deep Woods grow thick and tall: a big tree on nearly every tile', () => {
  const w = grown();
  const tiles = tilesOf(w);
  assert.ok(tiles.length > 300, `a long band of woods (${tiles.length} tiles)`);
  const trees = w.plants.filter((p) => (p.kind === 'conifer' || p.kind === 'broadleaf') && !p.stump && woods.inDeepWoods(w, p.x, p.y));
  assert.ok(trees.length >= tiles.length * 0.75, `dense (${trees.length} trees on ${tiles.length} tiles)`);
  assert.ok(trees.every((p) => p.size >= 1.1), 'and big');
  assert.ok(tiles.every((i) => w.terrain.tiles[i] !== T.Grass), 'forest floor underfoot');
  // nature's thinning leaves them alone
  const n = trees.length;
  for (let k = 0; k < 60; k++) w.update(1 / 10);
  assert.ok(w.plants.filter((p) => !p.stump && woods.inDeepWoods(w, p.x, p.y)).length >= n * 0.98, 'still there');
});

test('big animals, Yetis + Lava Monsters can barely get through; small ones (and people) slip through slowly', () => {
  const w = grown();
  const i = tilesOf(w)[200];
  const x = (i % MAP_W + 0.5) * TILE, y = (Math.floor(i / MAP_W) + 0.5) * TILE;
  for (const s of ['yeti', 'lavaFolk', 'trex', 'stoneFolk']) {
    const d = addDino(w, s, x, y, { growth: 1 });
    assert.equal(woods.woodsSpeed(w, d), woods.BIG_SLOW, s);
  }
  for (const s of ['compy', 'raptor', 'wolf']) {
    const d = addDino(w, s, x, y, { growth: 1 });
    assert.equal(woods.woodsSpeed(w, d), woods.SMALL_SLOW, s);
  }
  const out = addDino(w, 'yeti', w.camp.x, w.camp.y, { growth: 1 });
  assert.equal(woods.woodsSpeed(w, out), 1, 'full speed outside');
  // route planners go round it if they can
  w.nav.sync(w);
  assert.ok(w.nav.cost[i] >= woods.WOODS_COST, 'costly to path through');
});

test('the slowdown is only inside the woods', () => {
  const w = grown();
  const i = tilesOf(w).find((k) => { const x = k % MAP_W; return x > 206 && x < 211; });
  const x = (i % MAP_W + 0.5) * TILE, y = (Math.floor(i / MAP_W) + 0.5) * TILE;
  const speedAt = (sx, sy) => {
    const d = addDino(w, 'compy', sx, sy, { growth: 1, hunger: 0, thirst: 0 });
    return woods.woodsSpeed(w, d);
  };
  assert.ok(speedAt(x, y) < 1 && speedAt(w.camp.x, w.camp.y) === 1);
});
