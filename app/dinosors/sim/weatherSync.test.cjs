const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { dayForSeason, season } = require('./seasons.ts');

test('after the player holds the weather, re-sync turns surprise weather back on with weather that fits the season', () => {
  for (const id of ['spring', 'summer', 'autumn', 'winter']) {
    const counts = {};
    for (let seed = 1; seed <= 60; seed++) {
      const w = new World(seed, false);
      w.day = dayForSeason(w.day, id);
      // the player picked a downpour with the weather toy (auto goes off)
      w.weather.auto = false;
      w.weather.set(w, id === 'summer' ? 'blizzard' : 'heavyRain');
      const k = w.weather.syncToSeason(w);
      assert.equal(w.weather.auto, true);
      assert.equal(w.weather.kind, k);
      assert.ok(!['storm', 'blizzard', 'heavyRain'].includes(k), `${id}: re-sync jumped straight to ${k}`);
      assert.notEqual(season(w).weather[k], 0, `${id}: ${k} never happens in this season`);
      assert.ok(w.weather.upcoming, 'next change already rolled');
      counts[k] = (counts[k] ?? 0) + 1;
    }
    if (id === 'winter') assert.ok((counts.snow ?? 0) >= 15, `winter mostly snows: ${JSON.stringify(counts)}`);
    if (id === 'summer') assert.ok((counts.hot ?? 0) + (counts.clear ?? 0) >= 20, `summer mostly sunny/hot: ${JSON.stringify(counts)}`);
    if (id === 'summer') assert.ok(!counts.snow, 'no snow in summer');
  }
});

test('after a re-sync the weather keeps changing by itself', () => {
  const w = new World(5, false);
  w.weather.auto = false;
  w.weather.set(w, 'heavyRain');
  w.weather.syncToSeason(w);
  const before = w.weather.changes;
  for (let i = 0; i < 400; i++) w.weather.update(w, 1);
  assert.ok(w.weather.changes > before, 'weather drifted on its own again');
});
