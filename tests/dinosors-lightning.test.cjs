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
const { KILL_R, SHOCK_R } = require(path.join(root, 'sim', 'lightningStrike.ts'));

function world(seed) {
  const w = new World(seed, false);
  w.dinos.length = 0;
  w.randomEvents.enabled = false;
  w.weather.auto = false;
  w.weather.rain = 1; // no fires to muddy things
  w.dragons.timer = Infinity;
  if (w.snowFolk) w.snowFolk.enabled = false;
  return w;
}

test('a lightning bolt kills people + animals where it lands and burns up the weapons people hold', () => {
  const w = world(7701);
  const x = w.camp.x + 300;
  const y = w.camp.y + 260;
  // open ground: no tree for the bolt to jump to
  w.plants = w.plants.filter((p) => Math.hypot(p.x - x, p.y - y) > 400);
  const hit = addHuman(w, x + 4, y, false, {});
  hit.gear.weapon = 'spear1';
  const near = addHuman(w, x + (KILL_R + SHOCK_R) / 2, y, false, {});
  near.gear.weapon = 'axe1';
  near.gear.shield = 1;
  const far = addHuman(w, x + 400, y, false, {});
  far.gear.weapon = 'spear1';
  const hiding = addHuman(w, x - 6, y, false, {});
  hiding.state = 'hide';
  hiding.gear.weapon = 'spear1';
  const dino = addDino(w, 'trike', x, y + 10);
  w.lightning(x, y, true);
  assert.ok(!w.humans.includes(hit), 'a direct hit kills');
  assert.ok(!w.dinos.includes(dino), 'animals too');
  assert.ok(w.items.some((it) => it.kind === 'carcass' && it.carcass?.burnt), 'leaving a burnt body');
  assert.ok(w.humans.includes(near), 'close by survives…');
  assert.equal(near.gear.weapon, null, '…but their weapon is burnt up');
  assert.equal(near.gear.shield, 0, 'and their shield');
  assert.ok(near.hp < 1, 'and they are hurt');
  assert.equal(far.gear.weapon, 'spear1', 'far away: nothing happens');
  assert.ok(w.humans.includes(hiding) && hiding.gear.weapon === 'spear1', 'hiding indoors is safe');
});

const { METEOR_KILL_R } = require(path.join(root, 'sim', 'world.ts'));
const { seedOrcs, orcFolk } = require(path.join(root, 'sim', 'lavaOrcs.ts'));
const { EASTERN_REALMS_FLAG } = require(path.join(root, 'sim', 'easternRegions.ts'));

/** Somewhere open (no tree for the bolt to jump to), with an orc, a Lava Monster, a person + an animal stood on it. */
function crowd(seed) {
  const w = world(seed);
  w.flags.add(EASTERN_REALMS_FLAG);
  w.nav.sync(w);
  seedOrcs(w);
  const x = w.camp.x + 300;
  const y = w.camp.y + 260;
  w.plants = w.plants.filter((p) => Math.hypot(p.x - x, p.y - y) > 400);
  const orc = orcFolk(w)[0];
  orc.x = x + 20; orc.y = y - 10;
  const lava = addDino(w, 'lavaFolk', x - 25, y + 6, { growth: 1 });
  const person = addHuman(w, x - 8, y + 30, false, {});
  const dino = addDino(w, 'raptor', x + 30, y + 20, { growth: 1 });
  return { w, x, y, orc, lava, person, dino };
}

test('lightning kills anyone it hits: our people, the other peoples (an orc), animals; not a Lava Monster', () => {
  const { w, x, y, orc, lava, person, dino } = crowd(7702);
  w.lightning(x, y, true);
  assert.ok(!w.humans.includes(person), 'our person');
  assert.ok(!w.dinos.includes(dino), 'the animal');
  assert.ok(!w.rivals.brutes.includes(orc) || orc.hp <= 0, 'the orc');
  assert.ok(w.dinos.includes(lava) && lava.health > 0, 'the Lava Monster shrugs it off');
  assert.ok(KILL_R >= 50, 'a hit is a hit, not a pin-point');
});

test('a meteor kills everything in its crater (not a Lava Monster); further out it only knocks them flying', () => {
  const { w, x, y, orc, lava, person, dino } = crowd(7703);
  const out = addHuman(w, x + METEOR_KILL_R + 60, y, false, {});
  w.meteor(x, y, 1);
  // (held where they stand while it falls: this is about the crater, not running from it)
  const spots = [orc, person, dino, out].map((u) => [u, u.x, u.y]);
  for (let i = 0; i < 30 * 6 && w.meteors.length; i++) {
    for (const [u, sx, sy] of spots) { u.x = sx; u.y = sy; }
    w.update(1 / 30);
  }
  assert.equal(w.meteors.length, 0, 'it landed');
  assert.ok(!w.humans.includes(person), 'our person');
  assert.ok(!w.dinos.includes(dino), 'the animal');
  assert.ok(!w.rivals.brutes.includes(orc) || orc.hp <= 0, 'the orc');
  assert.ok(w.dinos.includes(lava), 'the Lava Monster lives');
  assert.ok(w.humans.includes(out), 'outside the crater: alive');
});
