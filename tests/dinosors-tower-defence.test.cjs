// Watchtowers (towerDefence.ts): every finished tower shoots threats by itself through its arrow slits, out on the far
// walls too, dinosaurs included; and anyone of ours who can't defend shelters inside the closest one (fighters defend).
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
const { hurtHuman } = require(path.join(root, 'sim', 'injury.ts'));
const { TOWER_STAGES } = require(path.join(root, 'sim', 'build.ts'));
const { T, TILE } = require(path.join(root, 'sim', 'types.ts'));
const TD = require(path.join(root, 'sim', 'towerDefence.ts'));

const DT = 1 / 30;
function world(seed, towerAt = { dx: 900, dy: 60 }) {
  const w = new World(seed, false);
  w.weather.auto = false;
  w.weather.rain = 0;
  w.weather.storm = 0;
  w.timePaused = true;
  w.time = 12;
  w.randomEvents.enabled = false;
  w.tribe.planT = Infinity;
  w.dragons.timer = Infinity;
  w.rivals['arriveT'] = Infinity;
  w.rivals.started = false;
  w.dinos.length = 0;
  w.humans.length = 0;
  const cx = Math.floor(w.camp.x / TILE), cy = Math.floor(w.camp.y / TILE);
  for (let y = cy - 20; y <= cy + 20; y++) for (let x = cx - 10; x <= cx + 50; x++) if (w.terrain.inBounds(x, y)) w.terrain.setTile(x, y, T.Grass);
  const tw = w.tribe.addTower(w, w.camp.x + towerAt.dx, w.camp.y + towerAt.dy);
  tw.stage = TOWER_STAGES.length;
  tw.hp = 400;
  w.nav.sync(w);
  return { w, tw };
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

test('a tower out past the camp, nobody on it, shoots a big hunter prowling near it', () => {
  const { w, tw } = world(9501);
  assert.ok(Math.hypot(tw.x - w.camp.x, tw.y - w.camp.y) > 700, 'well outside the camp');
  const allo = addDino(w, 'allo', tw.x + 260, tw.y + 20, { growth: 1, age: 9999, hunger: 0.2, thirst: 0.1 });
  assert.ok(w.tribe.hostile(w, allo), 'a threat to the tower');
  const hp0 = allo.health;
  run(w, 12, () => { allo.x = tw.x + 260; allo.y = tw.y + 20; return !w.dinos.includes(allo); });
  assert.ok(!w.dinos.includes(allo) || allo.health < hp0 * 0.7, `shot at (${allo.health.toFixed(2)})`);
  // a plant-eater wandering by is left alone
  const trike = addDino(w, 'trike', tw.x + 200, tw.y, { growth: 1, age: 9999 });
  assert.ok(!w.tribe.hostile(w, trike));
});

test('every kind of tower shoots: stone further + harder, lava stone most of all', () => {
  assert.ok(TD.SLIT.stone.range > TD.SLIT.wood.range && TD.SLIT.stone.dmg > TD.SLIT.wood.dmg);
  assert.ok(TD.SLIT.lava.range > TD.SLIT.stone.range && TD.SLIT.lava.dmg > TD.SLIT.stone.dmg);
});

test('someone who cannot fight runs into the closest tower and is safe inside; a fighter stays out and defends', () => {
  const { w, tw } = world(9502, { dx: 260, dy: 60 });
  const door = TD.towerDoor(tw);
  const kid = addHuman(w, door.x + 90, door.y + 10, true, {});
  const fighter = addHuman(w, door.x - 70, door.y + 10, false, { role: 'guard' });
  fighter.gear.weapon = 'spear1';
  w.camp.learned.add('spear');
  const raptor = addDino(w, 'raptor', door.x + 280, door.y + 10, { growth: 1, age: 9999, hunger: 0.9 });
  raptor.raider = true;
  let inside = false;
  let fought = false;
  run(w, 15, () => {
    if (kid.inTower === tw.id) inside = true;
    if (['aim', 'guard', 'hunt'].includes(fighter.state) || fighter.targetId === raptor.id) fought = true;
    return inside && fought;
  });
  assert.ok(inside, `the child sheltered in the tower (${kid.state} ${Math.round(kid.x - door.x)},${Math.round(kid.y - door.y)})`);
  assert.ok(fought, `the fighter defended (${fighter.state}, raptor ${w.dinos.includes(raptor) ? raptor.health.toFixed(2) : 'gone'})`);
  assert.ok(!fighter.inTower, 'the fighter is not hiding');
  // inside: nothing gets at them
  const hp = kid.hp;
  assert.equal(hurtHuman(w, kid, 0.5, raptor.x, raptor.y, 'bite', raptor), false);
  assert.equal(kid.hp, hp, 'not a scratch');
  // the tower falls: they're out in the open again
  tw.hp = 0;
  assert.equal(TD.shelterTower(w, kid), null);
});

test('a tower holds a handful, no more', () => {
  const { w, tw } = world(9503, { dx: 260, dy: 60 });
  const door = TD.towerDoor(tw);
  const people = [];
  for (let k = 0; k < TD.TOWER_ROOM + 2; k++) {
    const h = addHuman(w, door.x + (k % 3) * 6, door.y + Math.floor(k / 3) * 6, false, {});
    h.state = 'hide';
    people.push(h);
  }
  for (const h of people) TD.towerShelterTick(w, h);
  assert.equal(people.filter((h) => h.inTower === tw.id).length, TD.TOWER_ROOM);
  // out of hiding: out of the tower
  people[0].state = 'idle';
  TD.towerShelterTick(w, people[0]);
  assert.equal(people[0].inTower, undefined);
});
