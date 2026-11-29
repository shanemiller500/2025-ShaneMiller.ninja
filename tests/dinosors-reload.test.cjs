// Through a save + load (a page refresh) everything carries on with what it was doing (persist.ts): our people's
// orders + chariot hunts, the Lava Monsters' armour + missions, the Yetis' fights, the clan + its war.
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
const { addHuman } = require(path.join(root, 'sim', 'humans.ts'));
const { addDino } = require(path.join(root, 'sim', 'dinos.ts'));
const lava = require(path.join(root, 'sim', 'lavaFolk.ts'));
const clan = require(path.join(root, 'sim', 'yetiClan.ts'));
const armor = require(path.join(root, 'sim', 'lavaArmor.ts'));

const reload = (w) => World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
function quiet(seed = 21) {
  const w = new World(seed);
  w.randomEvents.enabled = false;
  w.weather.auto = false;
  w.timePaused = true;
  w.time = 12;
  w.dragons.timer = Infinity;
  w.snowLife.enabled = false;
  w.wildlife.enabled = false;
  return w;
}

test('our people keep the orders they were given: the task board and who is on what', () => {
  const w = quiet();
  const people = w.humans.filter((h) => !h.child && !h.stranger).slice(0, 3);
  assert.ok(people.length >= 2, 'people to give the order to');
  const t = w.tasks.add(w, { kind: 'chop', icon: '🪓', label: 'Chop that tree', x: w.camp.x + 200, y: w.camp.y, target: 0 }, people);
  for (const h of people) h.taskId = t.id;
  const w2 = reload(w);
  const t2 = w2.tasks.get(t.id);
  assert.ok(t2, 'the order is still on the board');
  assert.equal(t2.kind, 'chop');
  assert.deepEqual(t2.people.sort(), people.map((h) => h.id).sort(), 'the same people on it');
  for (const h of people) assert.equal(w2.humans.find((x) => x.id === h.id).taskId, t.id, `${h.name} still on it`);
});

test('a chariot hunt under way carries on (not called off), its crew still in it', () => {
  const w = quiet();
  const crew = w.humans.filter((h) => !h.stranger).slice(0, 4);
  w.colony.hunt = { nest: 12345, formation: 'wedge', phase: 'march', t: 30, crew: crew.map((h, i) => ({ id: h.id, chariot: 0, seat: i, runner: i === 3 })), start: 4, eggs: 0 };
  const w2 = reload(w);
  assert.ok(w2.colony.hunt, 'the hunt goes on');
  assert.equal(w2.colony.hunt.phase, 'march', 'where it had got to');
  assert.deepEqual(w2.colony.hunt.crew.map((m) => m.id), crew.map((h) => h.id), 'the same crew');
});

test('Lava Monsters keep their armour, shields and heat; a Yeti fighting one goes straight back at it', () => {
  const w = quiet();
  const v = w.volcano;
  const m = lava.spawnLavaFolk(w, v.x + 300, v.y + 400);
  m.lavaSuit = 9;
  m.lavaHelm = armor.HELM_HP;
  m.lavaShield = 3;
  m.lavaHeat = 0.62;
  const y = addDino(w, 'yeti', m.x + 200, m.y, { growth: 1, homeX: m.x + 200, homeY: m.y });
  y.targetId = m.id;
  m.targetId = y.id;
  const w2 = reload(w);
  const m2 = w2.dinos.find((d) => d.id === m.id);
  const y2 = w2.dinos.find((d) => d.id === y.id);
  assert.equal(m2.lavaSuit, 9, 'its suit (as worn as it was)');
  assert.equal(m2.lavaHelm, armor.HELM_HP, 'its helmet');
  assert.equal(m2.lavaShield, 3, 'its shield');
  assert.ok(Math.abs(m2.lavaHeat - 0.62) < 0.01, 'as hot as it was');
  assert.equal(m2.targetId, y.id, 'still after the Yeti');
  assert.equal(y2.targetId, m.id, 'the Yeti still after it');
  assert.equal(y2.state, 'chase', 'and straight back into the fight');
});

test('the Yeti clan is still a clan after a load (no banding together again), its weapons with it', () => {
  const w = quiet();
  w.dinos.length = 0;
  for (let i = 0; i < 6; i++) w.snowLife.arrive(w, 'yeti', 1);
  w.update(1 / 30);
  for (let k = 0; k < 4; k++) { w.elapsed += 0.5; clan.clanTick(w, 0.5); }
  assert.equal(clan.clanInfo(w).formed, true, 'a clan');
  const w2 = reload(w);
  assert.equal(clan.clanInfo(w2).formed, true, 'still a clan the moment it loads');
  const arms = require(path.join(root, 'sim', 'yetiArms.ts'));
  assert.ok(clan.clanYetis(w2).some((d) => arms.clanArcher(w2, d)), 'its archers have their bows');
});

test('a water wagon out on a job keeps its crew, its target and where it had got to', () => {
  const w = quiet();
  const crew = w.humans.filter((h) => !h.stranger).slice(0, 2);
  const g = { id: w.nextId(), x: w.camp.x + 300, y: w.camp.y, dir: 1, hp: 100, maxHp: 100, tank: 10, tankMax: 10, homeX: w.camp.x, homeY: w.camp.y, mode: 'out', target: 777, crew: crew.map((h) => h.id), auto: true, to: null, path: null, pathI: 0, pathKey: 0, aim: 0, cd: 0, spray: 0, anim: 0, hit: 0, modeT: 0, stoned: 0 };
  w.colony.wagons.push(g);
  for (const h of crew) h.wagon = g.id;
  const w2 = reload(w);
  const g2 = w2.colony.wagons[0];
  assert.equal(g2.id, g.id, 'the same wagon');
  assert.equal(g2.mode, 'out', 'still out on the job');
  assert.equal(g2.target, 777, 'after the same target');
  assert.ok(Math.abs(g2.x - g.x) < 1, 'where it had got to');
  assert.deepEqual(g2.crew, g.crew, 'the same crew');
  for (const h of crew) assert.equal(w2.humans.find((x) => x.id === h.id).wagon, g.id, 'crew still at it');
});
