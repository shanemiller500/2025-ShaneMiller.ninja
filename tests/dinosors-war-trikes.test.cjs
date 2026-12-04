// War trikes (warTrikes.ts): six full-grown, fully trained Triceratops, harnessed to the war chariots, each with a
// driver who's first aboard whenever their chariot rolls out (and who never rides the trike off out of the traces).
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


const wt = require(path.join(root, 'sim', 'warTrikes.ts'));
const riders = require(path.join(root, 'sim', 'riders.ts'));

function bare(w, x, y) {
  const b = w.colony.addBuilding(w, 'warChariot', x, y);
  assert.ok(b && typeof b === 'object', 'placed');
  b.built = 1;
  run(w, 0.1);
  return w.colony.chariots[w.colony.chariots.length - 1];
}

test('six war trikes: grown, fully trained, one in each chariot, each with a driver; they stay in the traces', () => {
  const w = world(9301, 14);
  const cars = [];
  for (let k = 0; k < 6; k++) cars.push(bare(w, w.camp.x - 300 + (k % 3) * 260, w.camp.y + 200 + Math.floor(k / 3) * 160));
  assert.ok(cars.every((c) => !c.trike), 'nothing pulling them yet');
  const msg = wt.bringWarTrikes(w);
  assert.match(msg, /6 harnessed/);
  const trikes = w.dinos.filter((d) => d.species === 'trike');
  assert.equal(trikes.length, 6);
  for (const d of trikes) {
    assert.ok(d.owner && d.growth >= 1, 'ours, full-grown');
    assert.equal(riders.nextLesson(d), null, `${d.name} fully trained`);
    assert.equal(d.warTraining, 1, 'battle-trained');
  }
  const drivers = new Set();
  for (const c of cars) {
    assert.ok(c.trike, 'harnessed');
    const h = wt.driverOf(w, c);
    assert.ok(h && !h.child, 'a grown-up driver');
    drivers.add(h.id);
  }
  assert.equal(drivers.size, 6, 'six different people');
  run(w, 40);
  for (const c of cars) {
    assert.ok(c.trike && w.dinos.find((d) => d.id === c.trike)?.chariot === c.id, 'still in the traces');
    const d = w.dinos.find((x) => x.id === c.trike);
    assert.ok(!d.rider, 'nobody has ridden it off');
    assert.ok(wt.driverOf(w, c), 'still has its driver');
  }
  // the ones out on patrol have their own driver aboard
  const out = cars.filter((c) => aboard(w, c).length);
  assert.ok(out.length >= 1, 'some are out on duty');
  for (const c of out) assert.ok(aboard(w, c).some((h) => h.id === wt.driverOf(w, c).id) || aboard(w, c).length === 0, 'the driver is aboard their own chariot');
});

test('fewer chariots than trikes: the rest wait at the camp and are harnessed when the next chariot rolls out', () => {
  const w = world(9302, 12);
  const c = bare(w, w.camp.x + 150, w.camp.y + 150);
  wt.bringWarTrikes(w);
  assert.ok(c.trike, 'the one chariot harnessed');
  assert.equal(w.dinos.filter((d) => d.species === 'trike' && !d.chariot).length, 5, 'five waiting');
  const c2 = bare(w, w.camp.x - 150, w.camp.y + 150);
  run(w, 1.5);
  assert.ok(c2.trike, 'the next one gets one');
});

test('a spare harnessed later gets a driver of its own too', () => {
  const w = world(9303, 12);
  bare(w, w.camp.x + 150, w.camp.y + 150);
  wt.bringWarTrikes(w);
  const c2 = bare(w, w.camp.x - 150, w.camp.y + 150);
  run(w, 1.5);
  assert.ok(c2.trike, 'harnessed');
  wt.warTrikesTick(w, 5);
  const h = wt.driverOf(w, c2);
  assert.ok(h && !h.child, 'and has a driver');
});

const { hitDino } = require(path.join(root, 'sim', 'tribe.ts'));
const { IRONHIDE, dinoMaxHp } = require(path.join(root, 'sim', 'dinos.ts'));

test('topped up to six ironhide war trikes in an old save: the ones there stay, new ones come, each in the traces with a person', () => {
  const w = world(9311, 14);
  const cars = [];
  for (let k = 0; k < 6; k++) cars.push(bare(w, w.camp.x - 300 + (k % 3) * 260, w.camp.y + 200 + Math.floor(k / 3) * 160));
  // an old save: two war trikes left, wandering loose, no ironhide
  wt.bringWarTrikes(w, 2);
  for (const d of w.dinos) { d.ironhide = false; d.chariot = undefined; }
  for (const c of cars) c.trike = 0;
  const old = w.dinos.map((d) => d.id);
  const msg = wt.topUpWarTrikes(w);
  assert.match(msg, /6 in the chariots' traces/);
  const team = wt.warTrikes(w);
  assert.equal(team.length, 6, 'six');
  assert.ok(old.every((id) => team.some((d) => d.id === id)), 'the old ones kept');
  const people = new Set();
  for (const d of team) {
    assert.ok(d.ironhide && d.warArmor === 2 && d.warTraining === 1, 'ironhide, armoured, trained');
    assert.equal(riders.nextLesson(d), null, 'fully trained');
    assert.ok(cars.some((c) => c.trike === d.id && d.chariot === c.id), 'in a chariot');
    const h = w.humans.find((x) => x.partner === d.id && d.work?.partner === x.id);
    assert.ok(h && !h.child, 'a person of its own');
    people.add(h.id);
  }
  assert.equal(people.size, 6, 'six different people');
  // kept through a save
  const back = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(back.dinos.filter((d) => d.ironhide).length, 6, 'ironhide saved');
});

test('an ironhide war trike is really hard to kill: blows do an eighth, anything else that chips at it too, and it mends', () => {
  const w = world(9312, 6);
  wt.topUpWarTrikes(w, 1);
  const d = wt.warTrikes(w)[0];
  const plain = addDino(w, 'trike', d.x + 200, d.y, { owner: true, tame: 1, growth: 1, age: 600, health: 1 });
  // a blow that would fell an ordinary trike
  const blow = dinoMaxHp(plain) * 1.3;
  hitDino(w, plain, blow, plain.x - 10, plain.y);
  hitDino(w, d, blow, d.x - 10, d.y);
  assert.ok(!w.dinos.includes(plain) || plain.health <= 0, 'an ordinary trike goes down');
  assert.ok(w.dinos.includes(d) && d.health > 0.6, `the war trike shrugs it off (${d.health.toFixed(2)})`);
  // a bite in a tussle, fire, anything that takes health off directly: an eighth of it
  run(w, 0.1);
  const before = d.health;
  d.health -= 0.8;
  run(w, DT);
  assert.ok(d.health > before - 0.8 / IRONHIDE - 0.01, `only an eighth (${(before - d.health).toFixed(3)})`);
  const low = d.health;
  run(w, 10);
  assert.ok(d.health > low, 'and it mends');
});

test('a war trike takes over from an ordinary trike in the traces, even one its person is riding about on', () => {
  const w = world(9313, 10);
  const c = chariot(w, w.camp.x + 150, w.camp.y + 150);
  const plain = w.dinos.find((d) => d.id === c.trike);
  assert.ok(plain && !plain.ironhide, 'an ordinary trike pulling it');
  wt.topUpWarTrikes(w, 2);
  assert.ok(w.dinos.find((d) => d.id === c.trike)?.ironhide, 'a war trike in the traces now');
  assert.ok(!plain.chariot, 'the ordinary one stepped out');
  // the spare: its person rides off on it; a new chariot rolls out: the war trike goes in (they climb down)
  const spare = wt.warTrikes(w).find((d) => !d.chariot);
  const h = w.humans.find((x) => x.partner === spare.id);
  assert.ok(h, 'the spare has its person');
  spare.rider = h.id; h.riding = spare.id;
  const c2 = bare(w, w.camp.x - 150, w.camp.y + 150);
  wt.warTrikesTick(w, 5);
  assert.equal(c2.trike, spare.id, 'harnessed');
  assert.ok(!spare.rider && !h.riding, 'they climbed down');
});
