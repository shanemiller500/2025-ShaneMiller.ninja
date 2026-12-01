// Lava Monsters dip in the lava rivers to CHARGE UP (lavaFolk.ts): stored-up heat the cold takes first, so a charged
// one lasts far longer out on the snow, and glows white-hot.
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
const { TERRAIN_GEN } = require('./terrain.ts');
const lava = require('./lavaFolk.ts');
const field = require('./volcanoField.ts');

const DT = 1 / 30;
function riverWorld() {
  const w = new World(4411, false, TERRAIN_GEN);
  w.weather.auto = false;
  w.weather.rain = 0;
  w.timePaused = true;
  w.time = 12;
  const [gr] = field.greatRivers(w);
  for (let s = 0; s < 2; s++) { w.elapsed += 1; field.volcanoFieldTick(w, 1); }
  const i = gr.center.find((j, k) => !gr.fords.has(j) && k > 5);
  return { w, x: ((i % MAP_W) + 0.5) * TILE, y: (Math.floor(i / MAP_W) + 0.5) * TILE };
}
const keepRiver = (w) => { if (Math.floor(w.elapsed) !== Math.floor(w.elapsed - DT)) field.volcanoFieldTick(w, 1); };

test('full-hot and sitting in a lava river, a Lava Monster charges up', () => {
  const { w, x, y } = riverWorld();
  const d = lava.spawnLavaFolk(w, x, y);
  d.lavaHeat = 1;
  for (let k = 0; k < 30 * 10; k++) { d.x = x; d.y = y; d.vx = d.vy = 0; w.update(DT); keepRiver(w); }
  assert.ok((d.lavaCharge ?? 0) > 0.9, `charged (${(d.lavaCharge ?? 0).toFixed(2)})`);
});

test('charged up, it lasts far longer out on the snow', () => {
  const { w, x, y } = riverWorld();
  // a patch of snow well away from the lava
  const sx = Math.floor(x / TILE) - 40, sy = Math.floor(y / TILE) + 20;
  for (let yy = sy - 3; yy <= sy + 3; yy++) for (let xx = sx - 3; xx <= sx + 3; xx++) w.terrain.setTile(xx, yy, T.Snow);
  w.nav.sync(w);
  const px = (sx + 0.5) * TILE, py = (sy + 0.5) * TILE;
  const a = lava.spawnLavaFolk(w, px, py);
  const b = lava.spawnLavaFolk(w, px + 20, py);
  a.lavaHeat = b.lavaHeat = 1;
  a.lavaCharge = 1;
  for (let k = 0; k < 30 * 6; k++) {
    for (const d of [a, b]) { d.x = d === a ? px : px + 20; d.y = py; d.vx = d.vy = 0; d.think = 99; }
    w.update(DT);
  }
  assert.ok(lava.heatOf(a) > lava.heatOf(b) + 0.2, `the charged one keeps its heat (${lava.heatOf(a).toFixed(2)} vs ${lava.heatOf(b).toFixed(2)})`);
  assert.ok((a.lavaCharge ?? 0) < 1, 'its charge spent first');
});

test('with nothing doing and a lava river near, they go and dip in it', () => {
  const { w, x, y } = riverWorld();
  const d = lava.spawnLavaFolk(w, x + 300, y);
  d.lavaHeat = 1;
  // (it lives right here: nothing else for it to do)
  d.homeX = d.x;
  d.homeY = d.y;
  let dipped = false;
  for (let k = 0; k < 30 * 200 && !dipped; k++) {
    // (not charged up by wandering through a river on its own: this is about going on purpose)
    if (!lava.dipping(d)) d.lavaCharge = undefined;
    w.update(DT);
    keepRiver(w);
    if (lava.dipping(d)) dipped = true;
  }
  assert.ok(dipped, 'it goes for a dip');
});
