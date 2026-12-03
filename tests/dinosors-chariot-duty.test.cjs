// War chariots on duty between expeditions (chariotDuty.ts): a small security team patrols outside the walls,
// rides out to fight anything threatening our people, rescues ours from whoever took them, and guards people
// working out in dangerous country. Bystanders jump aboard to help in a fight.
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
const { addDino } = require(path.join(root, 'sim', 'dinos.ts'));
const { T, TILE } = require(path.join(root, 'sim', 'types.ts'));
const duty = require(path.join(root, 'sim', 'chariotDuty.ts'));

const DT = 1 / 30;
function world(seed, people = 12) {
  const w = new World(seed, false);
  w.dinos.length = 0;
  w.randomEvents.enabled = false;
  w.weather.auto = false;
  w.weather.rain = 0;
  w.weather.storm = 0;
  w.timePaused = true;
  w.time = 12;
  w.tribe.planT = Infinity;
  w.dragons.timer = Infinity;
  w.rivals['arriveT'] = Infinity;
  w.rivals.started = false;
  for (const t of ['tools', 'spear', 'bow', 'taming']) w.camp.learned.add(t);
  const cx = Math.floor(w.camp.x / TILE), cy = Math.floor(w.camp.y / TILE);
  for (let y = cy - 40; y <= cy + 40; y++) for (let x = cx - 45; x <= cx + 60; x++) if (w.terrain.inBounds(x, y)) w.terrain.setTile(x, y, T.Grass);
  w.nav.sync(w);
  while (w.humans.filter((h) => !h.child).length < people) addHuman(w, w.camp.x + (w.humans.length % 6) * 18, w.camp.y + 30 + Math.floor(w.humans.length / 6) * 18);
  w.humans.forEach((h, i) => { h.role = i < 3 ? 'guard' : 'gatherer'; h.hunger = 0; h.energy = 1; });
  return w;
}
function run(w, seconds, each) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    w.update(DT);
    w.events.length = 0;
    w.rivals.brutes.length = 0;
    if (each && each(w) === true) return true;
  }
  return false;
}
function chariot(w, x, y) {
  const b = w.colony.addBuilding(w, 'warChariot', x, y);
  assert.ok(b && typeof b === 'object', 'placed');
  b.built = 1;
  run(w, 0.1);
  const c = w.colony.chariots[w.colony.chariots.length - 1];
  addDino(w, 'trike', c.x + 80, c.y, { owner: true, tame: 1, age: 9999, hunger: 0, thirst: 0 });
  run(w, 1.2);
  assert.ok(c.trike, 'harnessed');
  return c;
}
const aboard = (w, c) => w.humans.filter((h) => h.chariot === c.id);
const dino = addDino;
const ch = require(path.join(root, 'sim', 'chariots.ts'));

test('a small security team (guards first) patrols outside the walls; the rest of the tribe keeps working', () => {
  const w = world(9301, 12);
  const c = chariot(w, w.camp.x + 150, w.camp.y + 150);
  const spots = [];
  run(w, 50, () => { if (duty.chariotDuty(c) === 'patrol') spots.push(Math.hypot(c.x - w.camp.x, c.y - w.camp.y)); });
  const crew = aboard(w, c);
  assert.equal(crew.length, duty.PATROL_CREW, 'just enough people, not everyone');
  assert.ok(crew.every((h) => w.tribe.roleOf(h) === 'guard'), 'guards first');
  assert.equal(duty.chariotDuty(c), 'patrol');
  assert.ok(spots.length > 300 && Math.max(...spots) > 380, `out round the camp (${Math.round(Math.max(...spots))})`);
  // round the loop, not parked at one spot
  const loop = duty.patrolLoop(w);
  assert.ok(loop.length >= 6, 'a loop of waypoints');
});

test('a threat near our people: the chariot rides out and fights it; a bystander jumps aboard to help, then hops off', () => {
  const w = world(9302, 12);
  const c = chariot(w, w.camp.x + 150, w.camp.y + 150);
  run(w, 8);
  const gatherers = w.humans.filter((h) => w.tribe.roleOf(h) === 'gatherer' && !h.chariot);
  const worker = gatherers[0];
  const by = gatherers[1];
  worker.x = w.camp.x + 900; worker.y = w.camp.y + 100;
  by.x = w.camp.x + 760; by.y = w.camp.y + 130;
  const allo = addDino(w, 'allo', w.camp.x + 1150, w.camp.y + 100, { age: 9999, hunger: 0 });
  let rode = false;
  let jumped = false;
  run(w, 30, () => {
    worker.x = w.camp.x + 900; worker.y = w.camp.y + 100;
    if (duty.chariotDuty(c) === 'defend') rode = true;
    if (by.chariot === c.id) jumped = true;
    return !w.dinos.includes(allo) && jumped;
  });
  assert.ok(rode, 'it rode out to defend');
  assert.ok(!w.dinos.includes(allo) || allo.health <= 0, 'the Allosaurus is beaten');
  assert.ok(jumped, 'a bystander jumped aboard');
  run(w, 15);
  assert.ok(!by.chariot, 'and hopped off once it was over');
  assert.ok(aboard(w, c).length <= duty.BATTLE_CREW, 'the extras went back to work');
});

test('a rescue: one of ours hung from a tree far out: the chariot races there, cuts them down and brings them home', () => {
  const w = world(9303, 12);
  const c = chariot(w, w.camp.x + 150, w.camp.y + 150);
  run(w, 6);
  const v = w.humans.find((h) => !h.chariot && w.tribe.roleOf(h) === 'gatherer');
  v.x = w.camp.x - 1100; v.y = w.camp.y + 200; v.hung = { by: 0, x: v.x, y: v.y, t: 0 };
  let picked = false;
  const home = run(w, 60, () => {
    if (v.chariot === c.id) picked = true;
    return picked && !v.chariot;
  });
  assert.ok(picked, 'picked up');
  assert.ok(home, 'and set down');
  assert.ok(!v.hung);
  assert.ok(Math.hypot(v.x - c.homeX, v.y - c.homeY) < 140, 'at home');
});

test('a Yeti carrying one of ours off: the chariot goes after it and shoots it first', () => {
  const w = world(9304, 12);
  const c = chariot(w, w.camp.x + 150, w.camp.y + 150);
  run(w, 6);
  const v = w.humans.find((h) => !h.chariot && w.tribe.roleOf(h) === 'gatherer');
  const yeti = addDino(w, 'yeti', w.camp.x - 900, w.camp.y + 150, { age: 9999 });
  v.x = yeti.x; v.y = yeti.y; v.yetiHeld = yeti.id; yeti.holding = v.id;
  const hp0 = yeti.health;
  run(w, 2);
  assert.equal(duty.chariotDuty(c), 'rescue');
  assert.equal(c.focus, yeti.id, 'the Yeti is its target');
  run(w, 25, () => yeti.health < hp0 * 0.6 || !w.dinos.includes(yeti));
  assert.ok(yeti.health < hp0 || !w.dinos.includes(yeti), 'the Yeti is hurt');
});

test('people gathering out in dangerous country get an escort', () => {
  const w = world(9305, 12);
  const c = chariot(w, w.camp.x + 150, w.camp.y + 150);
  run(w, 8);
  const out = w.humans.filter((h) => w.tribe.roleOf(h) === 'gatherer' && !h.chariot).slice(0, 2);
  const at = { x: w.camp.x - 1200, y: w.camp.y - 150 };
  // a big hunter asleep nearby: not attacking, but this is no safe place
  const rex = addDino(w, 'allo', at.x - 650, at.y, { age: 9999 });
  rex.state = 'sleep';
  let escorted = false;
  run(w, 40, () => {
    out.forEach((h, k) => { h.x = at.x + k * 30; h.y = at.y; });
    rex.state = 'sleep';
    if (duty.chariotDuty(c) === 'escort' && Math.hypot(c.x - at.x, c.y - at.y) < 160) escorted = true;
    return escorted;
  });
  assert.ok(escorted, `parked beside them (${duty.chariotDuty(c)} ${Math.round(c.x - at.x)},${Math.round(c.y - at.y)})`);
});

test('an expedition takes over: the security team stands down and can go; a tiny tribe has no patrol', () => {
  const w = world(9306, 12);
  const c = chariot(w, w.camp.x + 150, w.camp.y + 150);
  run(w, 10);
  assert.ok(aboard(w, c).length, 'a team aboard');
  duty.releaseDuty(w);
  assert.equal(aboard(w, c).length, 0, 'off');
  assert.ok(w.humans.every((h) => duty.dutySeat(w, h) === undefined));
  const small = world(9307, 3);
  const c2 = chariot(small, small.camp.x + 150, small.camp.y + 150);
  run(small, 20);
  assert.equal(aboard(small, c2).length, 0, 'three people cannot spare a patrol');
  assert.notEqual(duty.chariotDuty(c2), 'patrol');
  void ch; void dino;
});
