const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { T } = require('./types.ts');
const { addHuman } = require('./humans.ts');
const { stagesOf } = require('./build.ts');

function fixture(adults = 4) {
  const w = new World(4242, false);
  w.humans.length = 0; w.dinos.length = 0; w.shelters.length = 0;
  w.camp.learned.add('shelter');
  for (let y = 24; y < 60; y++) for (let x = 40; x < 85; x++) w.terrain.setTile(x, y, T.Grass);
  for (let i = 0; i < 3; i++) { const s = w.camp.addShelter(w, w.camp.x + i * 90, w.camp.y + 120); s.tier = 4; s.stage = stagesOf(s).length; }
  const a = [];
  for (let i = 0; i < adults; i++) a.push(addHuman(w, w.camp.x + i * 4, w.camp.y + 30, false, { family: 1000 + Math.floor(i / 2), age: 400 }));
  w.population.assignHomes(w);
  return { w, a };
}
const birth = (w) => { w.tribe.birthT = 0; w.tribe.updateGrowth(w, 0.1); };

test('a fed tribe with room keeps having babies', () => {
  const { w } = fixture(4);
  const start = w.humans.length;
  for (let i = 0; i < 6; i++) { w.camp.stock.cooked = 20; birth(w); }
  assert.equal(w.humans.length, start + 6);
  assert.ok(w.humans.slice(start).every((h) => h.child));
});

test('a big tribe is not blocked by needing food for nearly every mouth', () => {
  const { w } = fixture(40);
  w.camp.stock.cooked = 0; w.camp.stock.fish = 0; w.camp.stock.crop = 0; w.camp.stock.berries = 0;
  w.camp.stock.cooked = 20; // under the old 40 × 0.8 = 32, over the new 10 + 40 × 0.2 = 18
  const start = w.humans.length;
  if (start >= w.population.capacity(w)) for (let i = 0; i < 6; i++) { const s = w.camp.addShelter(w, w.camp.x - 200 - i * 90, w.camp.y + 200); s.tier = 4; s.stage = stagesOf(s).length; }
  birth(w);
  assert.equal(w.humans.length, start + 1);
});

test('births spread round the families, and a bigger tribe waits less between them', () => {
  const { w } = fixture(4);
  for (let i = 0; i < 4; i++) { w.camp.stock.cooked = 20; birth(w); }
  const babies = w.humans.filter((h) => h.child);
  assert.deepEqual(new Set(babies.map((b) => b.family)), new Set([1000, 1001]), 'both couples get babies');
  const small = w.tribe.birthT;
  assert.ok(small >= 75, `a small tribe waits the plain 75-115 s (${small})`);
  const big = fixture(20).w;
  big.camp.stock.cooked = 20; birth(big);
  assert.ok(big.tribe.birthT < 75, `a big tribe's next baby comes sooner (${big.tribe.birthT}s)`);
  const hungry = fixture(20).w;
  for (const r of ['cooked', 'fish', 'crop', 'berries']) hungry.camp.stock[r] = 0;
  birth(hungry);
  assert.ok(hungry.tribe.birthT >= 75, 'no birth, no hurry: it keeps checking at the plain pace');
});

test('no births with no beds left or no grown-ups', () => {
  const { w } = fixture(2);
  w.camp.stock.cooked = 50;
  while (w.humans.length < w.population.capacity(w)) addHuman(w, w.camp.x, w.camp.y + 30, false);
  const n = w.humans.length;
  birth(w);
  assert.equal(w.humans.length, n);
  const lone = fixture(1).w;
  lone.camp.stock.cooked = 50; birth(lone);
  assert.equal(lone.humans.length, 1);
});
