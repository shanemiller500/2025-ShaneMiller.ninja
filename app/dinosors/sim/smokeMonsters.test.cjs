// The Smoke Monsters (smokeMonsters.ts): tap the lava lands' hot spring, six robed Lava Monsters come, one steams
// into a swarm of Smoke Monsters that haunt the hot lands, scare people now and then, and turn to clouds in the cold.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { TERRAIN_GEN } = require('./terrain.ts');
const { TILE } = require('./types.ts');
const lava = require('./lavaFolk.ts');
const smoke = require('./smokeMonsters.ts');
const springs = require('./hotSprings.ts');

function world() {
  const w = new World(4411, true, TERRAIN_GEN);
  w.weather.auto = false; w.weather.rain = 0; w.time = 12; w.timePaused = true;
  w.randomEvents.enabled = false;
  const sp = smoke.lavaSpring(w);
  return { w, sp };
}
function six(w, sp, n = 6) {
  const out = [];
  for (let k = 0; k < n; k++) out.push(lava.spawnLavaFolk(w, sp.x - 300 + k * 60, sp.y + 220));
  w.update(1 / 30);
  return out;
}

test('there is a hot spring out in the lava lands, and only a tap on it starts the ritual', () => {
  const { w, sp } = world();
  assert.ok(sp, 'a lava lands spring');
  assert.ok(sp.x / TILE >= 294, 'out in the lava lands');
  six(w, sp);
  assert.equal(smoke.tapSmokeSpring(w, sp.x + 900, sp.y), false, 'a tap elsewhere does nothing');
  assert.equal(smoke.tapSmokeSpring(w, sp.x, sp.y), true, 'a tap on it (opens its card)');
  assert.equal(smoke.smokeMonsters(w).length, 0, 'the tap alone starts nothing: the card asks first');
  assert.equal(smoke.smokeSpringInfo(w).why, null, 'the card can offer it');
});

test('six robed, charged-up Lava Monsters come; one walks into the pool and steams into 50 Smoke Monsters; another ritual adds 50 more', () => {
  const { w, sp } = world();
  const folk = six(w, sp);
  const near = w.dinos.filter((d) => d.species === 'lavaFolk');
  assert.equal(smoke.startRitual(w, sp), null, 'it begins');
  const robed = near.filter((d) => smoke.inRobe(w, d));
  assert.equal(robed.length, 6, 'six in robes');
  assert.ok(robed.every((d) => d.lavaCharge === 1), 'charged full');
  const before = w.dinos.filter((d) => d.species === 'lavaFolk').length;
  for (let k = 0; k < 30 * 120 && smoke.smokeMonsters(w).length < smoke.SWARM; k++) w.update(1 / 30);
  assert.equal(smoke.smokeMonsters(w).length, smoke.SWARM, `50 Smoke Monsters (${smoke.smokeMonsters(w).length})`);
  assert.equal(w.dinos.filter((d) => d.species === 'lavaFolk').length, before - 1, 'the one in the pool is gone into steam');
  // a second one goes in: 50 more
  for (let k = 0; k < 30 * 20; k++) w.update(1 / 30);
  six(w, sp);
  assert.equal(smoke.startRitual(w, sp), null, 'room for more');
  for (let k = 0; k < 30 * 120 && smoke.smokeMonsters(w).filter((m) => m.mode !== 'cloud').length < smoke.SWARM * 2 - 2; k++) w.update(1 / 30);
  assert.ok(smoke.smokeMonsters(w).filter((m) => m.mode !== 'cloud').length >= smoke.SWARM * 2 - 2, 'about 100 out now');
});

test('the Yetis get chased + frightened too', () => {
  const { w, sp } = world();
  const { addDino } = require('./dinos.ts');
  const y = addDino(w, 'yeti', sp.x + 400, sp.y);
  w.update(1 / 30);
  six(w, sp);
  smoke.startRitual(w, sp);
  for (let k = 0; k < 30 * 120 && smoke.smokeMonsters(w).length < smoke.SWARM; k++) w.update(1 / 30);
  const m = smoke.smokeMonsters(w).find((o) => o.mode !== 'cloud');
  m.mode = 'scare'; m.prey = { x: y.x, y: y.y }; m.tx = y.x; m.ty = y.y; m.x = y.x + 20; m.y = y.y; m.t = 0;
  let ran = false;
  for (let k = 0; k < 30 * 3 && !ran; k++) { w.update(1 / 30); m.cold = 0; if (y.state === 'flee') ran = true; }
  assert.ok(ran, 'the Yeti runs');
});

test('it takes six Lava Monsters', () => {
  const { w, sp } = world();
  w.dinos = w.dinos.filter((d) => d.species !== 'lavaFolk');
  six(w, sp, 4);
  w.dinos = w.dinos.filter((d) => d.species !== 'lavaFolk' || Math.hypot(d.x - sp.x, d.y - sp.y) < 600);
  if (w.dinos.filter((d) => d.species === 'lavaFolk').length < 6) assert.equal(smoke.startRitual(w, sp), 'few');
});

test('they stay in the hot lands, nothing hits smoke, but the cold turns them into clouds; the swarm is saved', () => {
  const { w, sp } = world();
  six(w, sp);
  smoke.startRitual(w, sp);
  for (let k = 0; k < 30 * 120 && smoke.smokeMonsters(w).length < smoke.SWARM; k++) w.update(1 / 30);
  for (let k = 0; k < 30 * 60; k++) w.update(1 / 30);
  const live = smoke.smokeMonsters(w).filter((m) => m.mode !== 'cloud');
  assert.ok(live.length > 10, 'still out in the heat');
  assert.ok(live.filter((m) => m.mode === 'roam').every((m) => m.x / TILE > 200), 'roaming the hot east');
  // saved + back after a reload
  const back = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.ok(smoke.smokeMonsters(back).length >= live.length - 2, 'back after a reload');
  // the cold: one taken out over the snow turns to a cloud
  const m = live[0];
  const snowX = 7600, snowY = 1200;
  w.weather.temp = -0.6;
  for (let k = 0; k < 30 * 40 && m.mode !== 'cloud'; k++) { m.x = snowX; m.y = snowY; m.mode = 'scare'; m.tx = snowX; m.ty = snowY; w.update(1 / 30); }
  assert.equal(m.mode, 'cloud', 'gone to a fluffy cloud');
});

test('now and then a few go and scare people: they run', () => {
  const { w, sp } = world();
  six(w, sp);
  smoke.startRitual(w, sp);
  for (let k = 0; k < 30 * 120 && smoke.smokeMonsters(w).length < smoke.SWARM; k++) w.update(1 / 30);
  const m = smoke.smokeMonsters(w).find((o) => o.mode !== 'cloud');
  const h = w.humans[0];
  assert.ok(h, 'someone to scare');
  m.mode = 'scare'; m.prey = { x: h.x, y: h.y }; m.tx = h.x; m.ty = h.y; m.x = h.x + 20; m.y = h.y; m.t = 0; m.cold = 0;
  let ran = false;
  for (let k = 0; k < 30 * 3 && !ran; k++) { w.update(1 / 30); m.cold = 0; if (h.state === 'flee') ran = true; }
  assert.ok(ran, 'they run from it');
});

test('in the lava lands they never go to cloud or wear away: not in a snowy winter, not in a downpour', () => {
  const { w, sp } = world();
  six(w, sp);
  smoke.startRitual(w, sp);
  for (let k = 0; k < 30 * 120 && smoke.smokeMonsters(w).length < smoke.SWARM; k++) w.update(1 / 30);
  const { dayForSeason } = require('./seasons.ts');
  w.day = dayForSeason(w.day, 'winter');
  w.weather.set(w, 'blizzard'); w.weather.settle(w); w.weather.temp = -0.6; w.weather.rain = 1;
  // hold one over a cold patch inside the lava lands
  const m = smoke.smokeMonsters(w).find((o) => o.mode !== 'cloud');
  const hx = 300 * TILE, hy = sp.y;
  w.snow.chill = () => 1;
  for (let k = 0; k < 30 * 90; k++) { m.x = hx; m.y = hy; m.mode = 'roam'; m.tx = hx; m.ty = hy; w.weather.rain = 1; w.update(1 / 30); }
  assert.notEqual(m.mode, 'cloud', 'still smoke');
  assert.ok(smoke.smokeMonsters(w).includes(m), 'still out');
  assert.equal(m.cold, 0);
});
