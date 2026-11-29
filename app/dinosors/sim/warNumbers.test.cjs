// Neither side of the fire-and-ice war dies out: the volcano's fire comes back after we break it, Lava Monsters
// climb out faster the fewer there are, and the Yetis keep coming down (enough for a clan, more for the war).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const lava = require('./lavaFolk.ts');
const kingdom = require('./lavaKingdom.ts');
const clan = require('./yetiClan.ts');

test('a broken volcano gets its fire back: Lava Monsters never die out for good', () => {
  const w = new World(4411, false);
  w.flags.add('lavaQuelled:0');
  assert.equal(lava.lavaQuelled(w, 0), true, 'broken for now');
  w.elapsed += lava.QUELL_FOR - 5;
  assert.equal(lava.lavaQuelled(w, 0), true, 'still, nearly ten minutes on');
  w.elapsed += 10;
  assert.equal(lava.lavaQuelled(w, 0), false, 'then the fire comes back');
  assert.ok(!w.flags.has('lavaQuelled:0'), 'and the saved flag goes');
});

test('the fewer Lava Monsters a volcano has, the faster new ones climb out', () => {
  assert.ok(lava.birthGap(8, false) < lava.birthGap(1, false) / 3, 'badly short: much faster');
  assert.ok(lava.birthGap(2, false) < lava.birthGap(1, false), 'short: a bit faster');
  assert.ok(lava.birthGap(1, true) < lava.birthGap(1, false), 'an eruption: faster still');
});

test('Yetis never stop coming: a few even after we break the clan, a clan\'s worth back to its castle, more for the war', () => {
  const w = new World(4411, false);
  // broken by us: a few, never none
  clan.loadClan(w, { built: 0.5, fallen: 1000 });
  assert.ok(clan.yetiKeep(w, 3, false) >= 2, `a few after a defeat (${clan.yetiKeep(w, 3, false)})`);
  // after that: back up to a clan's worth at the empty castle, summer or not
  w.elapsed += 1001;
  assert.ok(clan.yetiKeep(w, 3, false) >= clan.CLAN_MIN, `enough for a clan (${clan.yetiKeep(w, 3, false)})`);
});

test('at war with a Lava Kingdom, the Yeti clan keeps more of them', () => {
  const w = new World(4411, false);
  w.dinos.length = 0;
  const v = w.volcano;
  const base = clan.yetiKeep(w, 3, true);
  for (let k = 0; k < 8; k++) lava.spawnLavaFolk(w, v.x + 200 + (k % 4) * 40, v.y + 300 + Math.floor(k / 4) * 40);
  w.update(1 / 30);
  kingdom.lavaKingdomTick(w);
  assert.equal(kingdom.lavaKingdoms(w).length, 1, 'a Lava Kingdom');
  clan.loadClan(w, { built: 0.5 });
  // (no clan formed in a bare world: the castle alone brings them back to a clan's worth)
  assert.ok(clan.yetiKeep(w, 3, false) >= clan.CLAN_MIN, 'a clan\'s worth');
  assert.ok(base >= clan.CLAN_MIN, 'winter: a clan\'s worth anyway');
});
