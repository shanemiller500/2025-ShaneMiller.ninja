const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { T, TILE, MAP_W } = require('./types.ts');
const { DEFAULT_TOOL, applyTool, PILE_MAX } = require('../game/tools.ts');

/** An open patch of dry grass well clear of every deposit and building. */
function openSpot(w) {
  for (let ty = 20; ty < 100; ty++) for (let tx = 20; tx < 150; tx++) {
    const x = (tx + 0.5) * TILE, y = (ty + 0.5) * TILE;
    let ok = true;
    for (let dy = -2; dy <= 2 && ok; dy++) for (let dx = -2; dx <= 2 && ok; dx++) if (w.terrain.tiles[(ty + dy) * MAP_W + tx + dx] !== T.Grass) ok = false;
    if (!ok) continue;
    if (w.colony.nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 160) || w.colony.buildings.some((b) => Math.hypot(b.x - x, b.y - y) < 160)) continue;
    return { x, y };
  }
  throw Error('no open grass');
}

test('placing a deposit on one of the same kind heaps it up: more to dig and a bigger pile each time', () => {
  const w = new World(11, false);
  const { x, y } = openSpot(w);
  const tool = { ...DEFAULT_TOOL, id: 'land', land: 'stone' };
  const before = w.colony.nodes.length;
  assert.ok(applyTool(w, tool, x, y, false), 'first placed');
  const n = w.colony.nodes[w.colony.nodes.length - 1];
  assert.equal(w.colony.nodes.length, before + 1);
  let last = n.amount;
  for (let i = 2; i <= 5; i++) {
    assert.ok(applyTool(w, tool, x + 10, y - 8, false), `heap ${i}`);
    assert.equal(w.colony.nodes.length, before + 1, 'still one deposit');
    assert.equal(n.pile, i);
    assert.ok(n.amount > last && n.max === n.amount, 'more stone in it');
    last = n.amount;
  }
  // a different kind on top of it is still turned away
  assert.equal(applyTool(w, { ...tool, land: 'gold' }, x, y, false), false);
  // it stops growing at the cap
  while ((n.pile ?? 1) < PILE_MAX) applyTool(w, tool, x, y, false);
  assert.equal(applyTool(w, tool, x, y, false), false);
  assert.equal(n.pile, PILE_MAX);

  // the heap survives a save + load
  const back = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  const m = back.colony.nodes.find((k) => Math.abs(k.x - n.x) < 2 && Math.abs(k.y - n.y) < 2);
  assert.equal(m.pile, PILE_MAX);
  assert.equal(m.amount, n.amount);
});
