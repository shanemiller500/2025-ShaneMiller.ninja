// Orc camp panel (engine "orcCamp" inspect): add orcs to a camp (orcCampLife.ts addCampOrcs). They belong to it and stay.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { prepareEasternRealms } = require('./easternRealms.ts');
const orcs = require('./lavaOrcs.ts');
const { addCampOrcs, CAMP_MAX } = require('./orcCampLife.ts');

test('add orcs to a camp: they are its own, at home, and can go past the usual cap', () => {
  const w = new World(93, false, 6);
  w.randomEvents.enabled = false; w.weather.auto = false; w.timePaused = true; w.time = 12;
  prepareEasternRealms(w);
  w.nav.sync(w);
  const count = (c) => orcs.orcFolk(w).filter((o) => (o.orcCamp ?? 0) === c && o.hp > 0).length;
  const before = count(1);
  const made = addCampOrcs(w, 1, 3);
  assert.equal(made.length, 3);
  assert.equal(count(1), before + 3);
  const home = orcs.orcCamp(w, 1);
  for (const o of made) assert.ok(Math.hypot(o.x - home.x, o.y - home.y) < 120, `${o.name} at the camp`);
  assert.equal(new Set(made.map((o) => o.id)).size, 3, 'own ids');
  while (count(1) <= CAMP_MAX) addCampOrcs(w, 1, 3);
  assert.ok(count(1) > CAMP_MAX, 'the player can grow it past the natural cap');
  for (let k = 0; k < 30 * 5; k++) { w.elapsed += 1 / 30; w.rivals.update(w, 1 / 30); }
  assert.ok(made.every((o) => w.rivals.brutes.includes(o)), 'still there after a few seconds');
});
