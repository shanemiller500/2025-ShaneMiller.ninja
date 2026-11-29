// The Yeti clan's giant lookout towers (yetiTowers.ts): raised in front of the castle, a lookout on top who blows
// the war horn when Lava Monsters come, sending the clan out at them; the Lava Kingdom's fire can bring them down.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const Module = require('node:module');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  return resolve.call(this, request.startsWith('@/') ? path.join(__dirname, '..', request.slice(2)) : request, parent, ...rest);
};
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename,
  });
  module._compile(outputText, filename);
};
const root = path.join(__dirname, '..', 'app', 'dinosors');
const { World } = require(path.join(root, 'sim', 'world.ts'));
const { snowGround } = require(path.join(root, 'sim', 'snowBeasts.ts'));
const clan = require(path.join(root, 'sim', 'yetiClan.ts'));
const towers = require(path.join(root, 'sim', 'yetiTowers.ts'));
const lava = require(path.join(root, 'sim', 'lavaFolk.ts'));

function quiet(seed = 21) {
  const w = new World(seed);
  w.randomEvents.enabled = false;
  w.weather.auto = false;
  w.weather.rain = 0;
  w.weather.storm = 0;
  w.timePaused = true;
  w.time = 12;
  w.tribe.planT = Infinity;
  w.dragons.timer = Infinity;
  w.rivals.started = true;
  w.rivals['arriveT'] = Infinity;
  w.rivals.clans.length = 0;
  w.rivals.brutes.length = 0;
  w.forest.enabled = false;
  w.seaFolk.enabled = false;
  w.sandFolk.enabled = false;
  w.snowFolk.enabled = false;
  w.snowLife.enabled = false;
  w.wildlife.enabled = false;
  w.dinos.length = 0;
  w.view = { x0: -9000, x1: -8000, y0: -9000, y1: -8000 };
  return w;
}
const tick = (w, s = 1) => { for (let k = 0; k < s * 2; k++) { w.elapsed += 0.5; clan.clanTick(w, 0.5); } };
/** A clan of six with its castle half built. */
function clanWorld() {
  const w = quiet();
  const ys = [];
  for (let i = 0; i < 6; i++) ys.push(...w.snowLife.arrive(w, 'yeti', 1));
  // (one frame: the world's index of who's who)
  w.update(1 / 30);
  tick(w);
  clan.loadClan(w, { built: 0.5 });
  tick(w);
  assert.equal(clan.clanInfo(w).formed, true, 'a clan');
  return { w, ys };
}

test('once the castle is well up, the clan raises giant lookout towers in front of it, on the snow (saved)', () => {
  const { w } = clanWorld();
  const list = towers.yetiTowers(w);
  assert.ok(list.length >= 2, `towers planned (${list.length})`);
  for (const t of list) assert.ok(snowGround(w, t.x, t.y), 'on the snow');
  tick(w, towers.TOWER_BUILD + 5);
  assert.equal(list[0].built, 1, 'the first one is up');
  assert.ok(Array.from(w.flags).some((f) => f.startsWith('yetiTowers:1000')), 'saved');
});

test('a lookout goes up each tower and blows the war horn when Lava Monsters come: the clan goes for them', () => {
  const { w, ys } = clanWorld();
  towers.towersNow(w);
  tick(w);
  const t = towers.yetiTowers(w)[0];
  const look = w.dinoById(t.lookout);
  assert.ok(look, 'a lookout posted');
  // (it climbs up)
  towers.lookoutThink(w, look);
  look.x = t.x;
  look.y = t.y + 6;
  assert.equal(towers.lookoutThink(w, look), true, 'it keeps its post');
  assert.equal(towers.lookoutLift(w, look), towers.TOWER_TOP, 'up on the platform');
  tick(w);
  assert.ok(w.elapsed - t.hornT > 1, 'all quiet: no horn');
  // Lava Monsters, a long way off (further than a Yeti on the ground would notice them)
  const m = lava.spawnLavaFolk(w, t.x - 900, t.y + 100);
  w.update(1 / 30);
  look.x = t.x;
  look.y = t.y + 6;
  tick(w);
  assert.ok(w.elapsed - t.hornT < 1.5, 'the horn blows');
  const answering = ys.filter((d) => d !== look && d.targetId === m.id);
  assert.ok(answering.length >= 3, `the clan goes for it (${answering.length})`);
  tick(w, 5);
  assert.ok(w.elapsed - t.hornT > 4, 'not again right away');
});

test('the Lava Kingdom\'s fire batters a tower down, and its lookout with it; the clan raises it again', () => {
  const { w } = clanWorld();
  towers.towersNow(w);
  tick(w);
  const t = towers.yetiTowers(w)[0];
  const look = w.dinoById(t.lookout);
  const hp0 = look.health;
  assert.equal(towers.hitYetiTower(w, t.x, t.y, 60, 0.5), true, 'hit');
  assert.ok(t.built === 1 && t.hp > 0, 'cracked, still standing');
  towers.hitYetiTower(w, t.x, t.y, 60, 0.6);
  assert.equal(t.built, 0, 'down it comes');
  assert.ok(look.health < hp0, 'its lookout hurt in the fall');
  assert.equal(t.lookout, 0, 'no lookout now');
  tick(w, 20);
  assert.ok(t.built > 0, 'they start raising it again');
});
