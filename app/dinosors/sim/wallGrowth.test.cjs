// The walls grow with the tribe (wallGrowth.ts): a crowded camp lays out a bigger ring further out (with towers),
// and once it's up the old ring comes down.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { addHuman } = require('./humans.ts');
const grow = require('./wallGrowth.ts');

function walledCamp(people) {
  const w = new World(21);
  w.randomEvents.enabled = false;
  w.wildlife.enabled = false;
  w.tribe.planT = Infinity;
  w.camp.learned.add('palisade');
  w.camp.learned.add('tower');
  w.tribe.planRing(w, 'palisade');
  for (const wl of w.tribe.walls) { wl.built = 1; wl.hp = 100; }
  for (let i = 0; i < people; i++) addHuman(w, w.camp.x + (i % 6) * 12, w.camp.y + 40 + Math.floor(i / 6) * 12, false);
  w.elapsed = 1000;
  return w;
}

test('a roomy camp keeps its walls as they are', () => {
  const w = walledCamp(0);
  w.humans.length = 2;
  const ring = grow.campRing(w);
  assert.ok(ring, 'the camp has a ring');
  assert.equal(grow.crowded(w, ring), false);
  assert.equal(grow.growWalls(w), false);
});

test('a crowded camp plans a bigger ring further out, with towers; the old one comes down once it stands', () => {
  const w = walledCamp(60);
  const ring = grow.campRing(w);
  assert.ok(grow.crowded(w, ring), 'too many people for the room inside');
  const towers0 = w.tribe.towers.length;
  assert.equal(grow.growWalls(w), true, 'it plans the next ring');
  const g = grow.wallGrowth(w);
  assert.ok(g, 'a growth step under way (saved)');
  assert.ok(g.ring.x0 < ring.x0 && g.ring.x1 > ring.x1 && g.ring.y1 > ring.y1, 'further out');
  assert.equal(g.kind, 'palisade', 'in the same stuff as before');
  assert.ok(w.tribe.towers.length > towers0, `towers planned along it (${w.tribe.towers.length - towers0})`);
  const newWalls = w.tribe.walls.filter((wl) => wl.built < 1);
  assert.ok(newWalls.length > 20, 'a whole new ring of walls to build');
  assert.ok(newWalls.some((wl) => wl.part === 'gate'), 'with its gates');
  const old = w.tribe.walls.filter((wl) => wl.built >= 1).length;
  // not finished yet: the old walls stay
  assert.equal(grow.growWalls(w), false);
  assert.equal(w.tribe.walls.filter((wl) => wl.built >= 1).length, old, 'the old ring stands till the new one is up');
  // the builders finish it: down come the old walls
  for (const wl of w.tribe.walls) wl.built = 1;
  assert.equal(grow.growWalls(w), true, 'the old ring comes down');
  assert.equal(grow.wallGrowth(w), null, 'the step is done');
  const now = grow.campRing(w);
  assert.ok(now.x0 <= g.ring.x0 + 1 && now.x1 >= g.ring.x1 - 1, 'the camp\'s ring is the new one');
  const inside = w.tribe.walls.filter((wl) => wl.tx > g.ring.x0 + 1 && wl.tx < g.ring.x1 - 1 && wl.ty > g.ring.y0 + 1 && wl.ty < g.ring.y1 - 1 && wl.part !== 'stairs');
  assert.ok(inside.length < 4, `the old walls are gone (${inside.length} left inside)`);
  // and not straight away again: it takes its time
  assert.equal(grow.growWalls(w), false, 'a pause before the next step');
});

test('a growth step under way carries on after a reload', () => {
  const w = walledCamp(60);
  grow.growWalls(w);
  const g = grow.wallGrowth(w);
  const back = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.deepEqual(grow.wallGrowth(back), g);
});

test('stopped by the player, a crowded camp lays out no new ring; it can only be started again after 100 days (saved)', () => {
  const w = walledCamp(60);
  w.day = 12;
  grow.stopWallGrowth(w);
  assert.equal(grow.growthStoppedOn(w), 12);
  assert.equal(grow.growWalls(w), false, 'no new ring while stopped');
  assert.equal(grow.wallGrowth(w), null);
  // kept through a save
  const back = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(grow.growthStoppedOn(back), 12, 'still stopped after a reload');
  w.day = 12 + grow.STOP_DAYS - 1;
  assert.equal(grow.daysTillRestart(w), 1);
  assert.equal(grow.restartWallGrowth(w), false, 'not before the 100 days are up');
  assert.equal(grow.growWalls(w), false);
  w.day = 12 + grow.STOP_DAYS;
  assert.equal(grow.restartWallGrowth(w), true, 'after 100 days it can be started again');
  assert.equal(grow.growthStoppedOn(w), null);
  w.elapsed += grow.GROW_GAP + 1;
  assert.equal(grow.growWalls(w), true, 'and the walls grow again');
});
