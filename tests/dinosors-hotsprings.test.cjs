// Hot springs (sim/hotSprings.ts): placed where the ground runs hot (volcano foothills, mountain flanks, the snowy
// peaks), steaming in the cold; anyone who needs warming goes there, people and animals alike; and nobody hurts
// anybody at one.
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
const { addHuman, updateHuman } = require(path.join(root, 'sim', 'humans.ts'));
const { addDino } = require(path.join(root, 'sim', 'dinos.ts'));
const { hurtHuman } = require(path.join(root, 'sim', 'injury.ts'));
const { hitDino } = require(path.join(root, 'sim', 'tribe.ts'));
const { T, TILE, MAP_W } = require(path.join(root, 'sim', 'types.ts'));
const { TERRAIN_GEN, isWalkTile, isWaterTile } = require(path.join(root, 'sim', 'terrain.ts'));
const HS = require(path.join(root, 'sim', 'hotSprings.ts'));

const DT = 1 / 30;
function world(seed) {
  const w = new World(seed, false);
  w.dinos.length = 0;
  w.randomEvents.enabled = false;
  w.weather.auto = false;
  w.timePaused = true;
  w.time = 12;
  w.tribe.planT = Infinity;
  w.dragons.timer = Infinity;
  w.rivals['arriveT'] = Infinity;
  w.rivals.started = false;
  // (just the spring this test puts down)
  w.flags.add('hotSprings:1');
  [...w.flags].filter((f) => f.startsWith('hotSpring:')).forEach((f) => w.flags.delete(f));
  HS.resetHotSprings(w);
  const cx = Math.floor(w.camp.x / TILE), cy = Math.floor(w.camp.y / TILE);
  for (let y = cy - 30; y <= cy + 30; y++) for (let x = cx - 20; x <= cx + 70; x++) if (w.terrain.inBounds(x, y)) w.terrain.setTile(x, y, T.Grass);
  w.nav.sync(w);
  return w;
}
const { dayForSeason } = require(path.join(root, 'sim', 'seasons.ts'));
const cold = (w) => { w.day = dayForSeason(w.day, 'winter'); w.weather.temp = -0.2; w.weather.snow = 0.8; w.weather.rain = 0; w.weather.storm = 0; };
function run(w, seconds, each) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    w.update(DT);
    w.events.length = 0;
    w.rivals.brutes.length = 0;
    if (each && each(w) === true) return true;
  }
  return false;
}

test('hot springs bubble up where the ground runs hot, spread across the land, the same every time (and saved)', () => {
  const w = new World(777, true, TERRAIN_GEN);
  const list = HS.hotSprings(w);
  assert.ok(list.length >= 6, `springs about (${list.length})`);
  for (const s of list) {
    const i = Math.floor(s.y / TILE) * MAP_W + Math.floor(s.x / TILE);
    const t = w.terrain.tiles[i];
    assert.ok(isWalkTile(t) && !isWaterTile(t) && t !== T.Tar, 'on dry open ground');
    for (const o of list) if (o !== s) assert.ok(Math.hypot(o.x - s.x, o.y - s.y) > 30 * TILE, 'spread out');
  }
  // east and west: not all in one corner
  const xs = list.map((s) => s.x / TILE);
  assert.ok(Math.min(...xs) < 120 && Math.max(...xs) > 200, 'all across the map');
  const again = HS.hotSprings(new World(777, true, TERRAIN_GEN));
  assert.deepEqual(again.map((s) => [s.x, s.y]), list.map((s) => [s.x, s.y]), 'the same each time');
  const back = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.deepEqual(HS.hotSprings(back).map((s) => [s.x, s.y, s.r]), list.map((s) => [s.x, s.y, s.r]), 'kept through a save');
});

test('it steams harder in the cold, and takes the chill off round about', () => {
  const w = world(9401);
  const s = HS.addHotSpring(w, w.camp.x + 800, w.camp.y + 100);
  w.weather.temp = 0.8; w.weather.snow = 0;
  const summer = HS.steamLevel(w, s.x, s.y);
  cold(w);
  const winter = HS.steamLevel(w, s.x, s.y);
  assert.ok(winter > summer + 0.3, `billowing in winter (${summer.toFixed(2)} → ${winter.toFixed(2)})`);
  assert.ok(w.snow.chill(w, s.x + 20, s.y) < w.snow.rawChill(w, s.x + 20, s.y) - 0.5, 'warm by the pool');
  assert.equal(w.snow.chill(w, s.x + 900, s.y), w.snow.rawChill(w, s.x + 900, s.y), 'cold away from it');
});

test('a place of peace: nobody is hurt at a hot spring, by anyone', () => {
  const w = world(9402);
  const s = HS.addHotSpring(w, w.camp.x + 800, w.camp.y + 100);
  const h = addHuman(w, s.x + 60, s.y, false, {});
  const rex = addDino(w, 'trex', s.x - 70, s.y, { age: 9999 });
  const hp = h.hp;
  assert.equal(hurtHuman(w, h, 0.5, rex.x, rex.y, 'bite', rex), false);
  assert.equal(h.hp, hp, 'not a scratch');
  const health = rex.health;
  hitDino(w, rex, 200, h.x, h.y, h);
  assert.equal(rex.health, health, 'nor the other way');
  // out past the peace it's the wild again
  h.x = s.x + HS.PEACE_R + 200;
  hurtHuman(w, h, 0.2, h.x, h.y, 'bite');
  assert.ok(h.hp < hp, 'away from it, it hurts');
  // the cold is nobody's doing: it still bites anywhere (the spring warms them anyway)
  assert.ok(HS.peaceAt(w, s.x + 100, s.y) && !HS.peaceAt(w, s.x + 400, s.y));
});

test('in the cold, predators + prey go and soak side by side; nobody hunts there', () => {
  const w = world(9403);
  cold(w);
  const s = HS.addHotSpring(w, w.camp.x + 900, w.camp.y + 100);
  const trike = addDino(w, 'trike', s.x - 700, s.y + 40, { age: 9999, hunger: 0.1, thirst: 0.1 });
  const raptor = addDino(w, 'raptor', s.x + 650, s.y - 40, { age: 9999, hunger: 0.3, thirst: 0.1 });
  const hp0 = trike.health;
  let both = false;
  run(w, 90, () => {
    cold(w);
    trike.thirst = raptor.thirst = 0.1;
    trike.hunger = 0.1;
    raptor.hunger = Math.min(raptor.hunger, 0.5);
    const at = (d) => Math.hypot(d.x - s.x, d.y - s.y) < HS.WARM_R;
    if (at(trike) && at(raptor)) both = true;
    return both && w.elapsed > 40;
  });
  assert.ok(both, `both came to soak (trike ${Math.round(Math.hypot(trike.x - s.x, trike.y - s.y))}, raptor ${Math.round(Math.hypot(raptor.x - s.x, raptor.y - s.y))})`);
  assert.ok(w.dinos.includes(trike) && trike.health >= hp0 - 0.01, 'the raptor left it alone');
});

test('our people out in the cold warm up at a hot spring when it is nearer than a fire', () => {
  const w = world(9404);
  cold(w);
  w.campfires.length = 0;
  const s = HS.addHotSpring(w, w.camp.x + 900, w.camp.y + 100);
  const h = addHuman(w, s.x - 400, s.y + 30, false, {});
  h.warmth = 0.15;
  h.hunger = 0; h.energy = 1;
  let reached = false;
  for (let i = 0; i < 60 * 30; i++) {
    updateHuman(w, h, DT);
    h.hunger = 0; h.energy = 1;
    if (Math.hypot(h.x - s.x, h.y - s.y) < HS.WARM_R) reached = true;
    if (reached && h.warmth > 0.6) break;
  }
  assert.ok(reached, 'went to the spring');
  assert.ok(h.warmth > 0.6, `warmed up (${h.warmth.toFixed(2)})`);
});
