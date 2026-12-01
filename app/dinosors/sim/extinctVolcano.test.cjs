// The extinct volcano (extinctVolcano.ts): the first volcano, by the camp, is cold for good and the land round it
// has grown back green; everything that needs a live volcano uses the far east's.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { MAP_W, T, TILE } = require('./types.ts');
const { LM } = require('./terrain.ts');
const ev = require('./extinctVolcano.ts');
const lava = require('./lavaFolk.ts');

const run = (w, s) => { for (let k = 0; k < s * 10; k++) w.update(0.1); };

test('it never erupts, even struck by an asteroid; the far-east one is the live volcano', () => {
  const w = new World(4411);
  assert.ok(w.volcano.extinct);
  assert.equal(w.fireMountain, w.volcano2);
  assert.equal(w.volcano.trigger(w), false);
  assert.equal(w.volcano.mega(w, true), false);
  run(w, 3);
  assert.equal(w.volcano.phase, 'idle');
  assert.equal(w.volcano.glow, 0);
});

test('the land round it grows back green: no lava rock or ash slope left, plants on it, no lava', () => {
  const w = new World(4411);
  // a save from when it was alive: lava rock + molten lava next to it
  const tx = LM.volcano.x + 6, ty = LM.volcano.y + 12;
  w.terrain.setTile(tx, ty, T.Basalt);
  w.lava.warm(w, tx + 1, ty, 0.9, true);
  run(w, 2);
  let burnt = 0;
  for (let y = 0; y < 200; y++) for (let x = 0; x < MAP_W; x++) {
    if (!ev.inGreenLand(x, y) || y * MAP_W + x >= w.terrain.tiles.length) continue;
    const t = w.terrain.tiles[y * MAP_W + x];
    if (t === T.Basalt || t === T.Volcano) burnt++;
  }
  assert.equal(burnt, 0, 'all grown over');
  assert.equal(w.lava.heat[ty * MAP_W + tx + 1], 0, 'its lava cooled');
  const near = w.plants.filter((p) => Math.hypot(p.x / TILE - LM.volcano.x, p.y / TILE - LM.volcano.y) < 20).length;
  assert.ok(near > 20, `plants all round it (${near})`);
  // its old summit is still a mountain
  assert.equal(w.terrain.tiles[LM.volcano.y * MAP_W + LM.volcano.x], T.Mountain);
});

test('no Lava Monsters or Lava Kingdom left there: they live at the far-east volcano, hot tub and all', () => {
  const w = new World(4411);
  w.flags.add('lavaKingdom:0');
  w.flags.add('lavaCastle:0:500');
  run(w, 5);
  assert.ok(!w.flags.has('lavaKingdom:0') && !w.flags.has('lavaCastle:0:500'), 'old kingdom records gone');
  const folk = w.dinos.filter((d) => d.species === 'lavaFolk');
  assert.ok(folk.length > 0, 'still Lava Monsters');
  for (const d of folk) assert.ok(Math.hypot(d.homeX - w.volcano.x, d.homeY - w.volcano.y) > 900, 'none at home on the dead volcano');
  const tub = lava.lavaTub(w);
  if (tub) assert.ok(Math.hypot(tub.x - w.volcano2.x, tub.y - w.volcano2.y) < 900, 'the hot tub is by the live volcano');
});
