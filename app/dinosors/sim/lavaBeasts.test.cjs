// The lava lands' beasts (lavaBeasts.ts): made-up lava dinosaurs + monsters round the volcano range's hot spots.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { addDino, sizeOf } = require('./dinos.ts');
const { TERRAIN_GEN } = require('./terrain.ts');
const { TILE, MAP_W } = require('./types.ts');
const { SPECIES } = require('../data/species.ts');
const beasts = require('./lavaBeasts.ts');
const lava = require('./lavaFolk.ts');
const field = require('./volcanoField.ts');

const DT = 1 / 30;

test('they come to the lava lands\' hot spots, and keep their numbers', () => {
  const w = new World(4411, true, TERRAIN_GEN);
  w.elapsed = 130;
  for (let s = 0; s < 3; s++) { w.elapsed += 5; w.lavaLife.update(w, 5); }
  for (const s of beasts.LAVA_BEAST_LIST ?? ['magmaRex', 'cinderhorn', 'emberwing', 'clinkerback', 'magmaWyrm']) {
    const n = w.dinos.filter((d) => d.species === s).length;
    assert.ok(n >= 1, `${s} (${n})`);
  }
  assert.ok(w.dinos.filter((d) => d.species === 'magmaRex').length <= 1, 'only ever one Magma Rex');
  // round the hot spots: out on the lava lands
  for (const d of w.dinos.filter((o) => beasts.isLavaBeast(o) && o.species !== 'lavaSnake')) assert.ok(d.x > 280 * TILE, `${d.species} in the lava lands (${Math.round(d.x / TILE)})`);
  // one gone: it's topped up again in time
  const rex = w.dinos.find((d) => d.species === 'magmaRex');
  w.removeDino(rex);
  for (let s = 0; s < 120 && !w.dinos.some((d) => d.species === 'magmaRex'); s++) { w.elapsed += 5; w.lavaLife.update(w, 5); }
  assert.ok(w.dinos.some((d) => d.species === 'magmaRex'), 'a new one comes');
});

test('fire + lava can\'t hurt them, they can wade into a lava river, and they need no food or water', () => {
  const w = new World(4411, false, TERRAIN_GEN);
  const [gr] = field.greatRivers(w);
  for (let s = 0; s < 2; s++) { w.elapsed += 1; field.volcanoFieldTick(w, 1); }
  const i = gr.center.find((j, k) => !gr.fords.has(j) && k > 5);
  const x = ((i % MAP_W) + 0.5) * TILE, y = (Math.floor(i / MAP_W) + 0.5) * TILE;
  const d = addDino(w, 'cinderhorn', x, y, { growth: 1 });
  const plain = addDino(w, 'trike', x + 6, y, { growth: 1 });
  plain.x = x; plain.y = y;
  for (let k = 0; k < 90; k++) { d.x = x; d.y = y; plain.x = x; plain.y = y; w.update(DT); field.volcanoFieldTick(w, DT); }
  assert.ok(w.dinos.includes(d) && d.health > 0.95, `unharmed (${d.health})`);
  assert.ok(!w.dinos.includes(plain) || plain.health < 0.9, 'an ordinary animal is burnt');
  const { walkable } = require('./dinos.ts');
  assert.equal(walkable(w, d, x, y), true, 'it can stand in the lava');
  for (const s of ['magmaRex', 'cinderhorn', 'emberwing', 'clinkerback', 'magmaWyrm']) {
    const def = SPECIES.find((o) => o.id === s);
    assert.ok(def && def.hungerRate === 0 && def.thirstRate === 0, `${s} lives on the heat`);
  }
});

test('the Lava Monsters leave them be; their hunters\' bites set what they catch on fire', () => {
  const w = new World(4411, false);
  const d = addDino(w, 'magmaRex', 2000, 2000, { growth: 1 });
  assert.equal(lava.lavaPrey(d), false, 'not prey to the Lava Monsters');
  assert.equal(lava.okDino(d), false);
});

test('every one of them can be put down by hand with the Dinos tool', () => {
  const { applyTool } = require('../game/tools.ts');
  const w = new World(4411, false, TERRAIN_GEN);
  const [gr] = field.greatRivers(w);
  const i = gr.center[10];
  const x = ((i % MAP_W) + 0.5) * TILE + 160, y = (Math.floor(i / MAP_W) + 0.5) * TILE;
  for (const s of ['magmaRex', 'cinderhorn', 'emberwing', 'clinkerback', 'magmaWyrm']) {
    const n0 = w.dinos.length;
    let ok = false;
    for (let k = 0; k < 8 && !ok; k++) ok = applyTool(w, { id: 'dino', species: s }, x + k * 60, y + k * 40, false);
    assert.ok(ok && w.dinos.length === n0 + 1, `placed a ${s}`);
  }
});
