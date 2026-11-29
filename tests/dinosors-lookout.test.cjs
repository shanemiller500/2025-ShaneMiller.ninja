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
const { addHuman } = require(path.join(root, 'sim', 'humans.ts'));
const lookout = require(path.join(root, 'sim', 'lookout.ts'));
const { TOWER_STAGES } = require(path.join(root, 'sim', 'build.ts'));
const { T, TILE } = require(path.join(root, 'sim', 'types.ts'));

function world() {
  const w = new World(777, false);
  w.weather.auto = false;
  w.weather.rain = 0;
  w.timePaused = true;
  w.time = 12;
  w.randomEvents.enabled = false;
  w.dinos.length = 0;
  const cx = Math.floor(w.camp.x / TILE), cy = Math.floor(w.camp.y / TILE);
  for (let y = cy - 14; y <= cy + 14; y++) for (let x = cx - 14; x <= cx + 14; x++) if (w.terrain.inBounds(x, y)) w.terrain.setTile(x, y, T.Grass);
  const tw = w.tribe.addTower(w, w.camp.x + 260, w.camp.y + 40);
  tw.stage = TOWER_STAGES.length;
  tw.hp = 400;
  w.nav.sync(w);
  const h = addHuman(w, tw.x, tw.y - 18);
  h.role = 'guard';
  h.level = 1;
  return { w, tw, h };
}

test('a lookout post: its guard keeps watch from the crow\'s nest, spots raiders far out and sounds the horn', () => {
  const { w, tw, h } = world();
  // a plain tower: nobody is the lookout, no horn
  const d = w.spawnDino('raptor', tw.x + 950, tw.y);
  d.raider = true;
  lookout.lookoutTick(w, 1);
  assert.equal(lookout.lookoutAlert(w), null, 'no lookout post, no horn');
  assert.ok(!lookout.isLookout(w, h));
  // make it a lookout post
  tw.watch = true;
  lookout.lookoutTick(w, 1);
  assert.equal(lookout.lookoutOf(w, tw), h, 'the guard up top is the lookout');
  assert.ok(lookout.isLookout(w, h), 'standing in the crow\'s nest');
  const a = lookout.lookoutAlert(w);
  assert.ok(a, 'the horn sounded for a raider 950px out');
  assert.equal(a.kind, 'raid');
  assert.ok(Math.hypot(a.x - d.x, a.y - d.y) < 1, 'pointing at it');
  assert.ok(w.flags.has('lookoutHorn'));
  // the alarm wears off once it's gone
  w.dinos.length = 0;
  for (let k = 0; k < 40; k++) { w.elapsed += 0.5; lookout.lookoutTick(w, 0.5); }
  assert.equal(lookout.lookoutAlert(w), null, 'all quiet again');
});

test('nothing out there, or too far: no horn; and a lookout post is remembered in a save', () => {
  const { w, tw } = world();
  tw.watch = true;
  const d = w.spawnDino('raptor', tw.x + 1600, tw.y);
  d.raider = true;
  lookout.lookoutTick(w, 1);
  assert.equal(lookout.lookoutAlert(w), null, 'beyond what the lookout can see');
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  const t2 = loaded.tribe.towers.find((t) => t.tx === tw.tx && t.ty === tw.ty);
  assert.ok(t2 && t2.watch, 'still a lookout post after loading');
});
