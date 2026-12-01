// The Fire Road (lavaRoads.ts): a Lava Kingdom builds lava bridges over the water and fire beacons through the
// snow, marches out along them, and the Yetis (and their giant icicles) wreck them.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World: BaseWorld } = require('./world.ts');
// (these tests keep their Lava Monsters on the first volcano, by the camp: in the game it's long extinct
// (extinctVolcano.ts), so here it's woken for them; the far east's volcano has its kingdom out at its own seat)
class World extends BaseWorld {
  constructor(...a) {
    super(...a);
    this.volcano.extinct = false;
  }
}
const { addDino } = require('./dinos.ts');
const { T, TILE, MAP_W } = require('./types.ts');
const { TERRAIN_GEN, isWaterTile } = require('./terrain.ts');
const { widenWaters } = require('./widenWaters.ts');
const lava = require('./lavaFolk.ts');
const kingdom = require('./lavaKingdom.ts');
const roads = require('./lavaRoads.ts');
const armor = require('./lavaArmor.ts');
/** Everyone into a lava suit (nobody goes out on the road without one). */
const suitUp = (w) => { for (const d of w.dinos) if (lava.isLavaFolk(d)) { d.lavaSuit = armor.SUIT_HP; d.lavaHelm = armor.HELM_HP; } };

const DT = 1 / 30;
const cx = (i) => (i % MAP_W) * TILE + TILE / 2;
const cy = (i) => Math.floor(i / MAP_W) * TILE + TILE / 2;

/** A real map (wide rivers and all) and a Lava Kingdom on the volcano. */
function realm(seed = 4411) {
  const w = new World(seed, false, TERRAIN_GEN);
  widenWaters(w);
  w.dinos.length = 0;
  w.weather.auto = false;
  w.weather.rain = 0;
  w.time = 12;
  w.timePaused = true;
  const v = w.volcano;
  for (let k = 0; k < 8; k++) lava.spawnLavaFolk(w, v.x + 200 + (k % 4) * 40, v.y + 300 + Math.floor(k / 4) * 40);
  w.update(DT);
  kingdom.lavaKingdomTick(w);
  return w;
}
/** s seconds of the world, the kingdom ticking once a second (a bare world doesn't run it itself). */
function run(w, s, each) {
  for (let i = 0; i < Math.round(s / DT); i++) {
    w.update(DT);
    w.events.length = 0;
    if (i % 30 === 29) kingdom.lavaKingdomTick(w);
    if (each && each() === true) return true;
  }
  return false;
}
const bridgeOf = (w) => roads.lavaWorks(w).find((x) => x.kind === 'bridge');
const settle = (w) => {
  kingdom.lavaKingdomTick(w);
  w.nav.sync(w);
};

test('a kingdom plans fire roads: to the Yeti castle, and over the river toward our camp on a lava bridge', () => {
  const w = realm();
  const r = roads.lavaRoad(w, 0);
  assert.ok(r, 'it has roads');
  assert.ok(r.spokes.some((s) => s.to === 'yeti'), 'one goes to the Yetis');
  assert.ok(r.spokes.some((s) => s.to === 'camp'), 'one comes our way');
  const b = bridgeOf(w);
  assert.ok(b, 'a lava bridge');
  assert.ok(b.steps.length >= 3, `it spans the river (${b.steps.length} steps)`);
  assert.ok(b.key.slice(1, -1).every((i) => isWaterTile(w.terrain.tiles[i])), 'over the water');
  assert.ok(!isWaterTile(w.terrain.tiles[b.key[0]]) && !isWaterTile(w.terrain.tiles[b.key[b.key.length - 1]]), 'bank to bank');
  assert.ok(roads.lavaWorks(w).some((x) => x.kind === 'beacon'), 'fire beacons on the way to the Yetis');
});

test('a finished deck is ground: a Lava Monster can walk out over the water at last', () => {
  const w = realm();
  const b = bridgeOf(w);
  const i = b.steps[1][0];
  assert.equal(lava.lavaWalkable(w, cx(i), cy(i)), false, 'water, before');
  b.built = 1;
  settle(w);
  assert.equal(w.nav.onLavaBridge(i), true, 'a deck tile');
  assert.equal(lava.lavaWalkable(w, cx(i), cy(i)), true, 'walkable');
  assert.ok(b.steps.every((st) => st.every((j) => w.nav.ok('lavaDino', j))), 'all the way across, two tiles wide');
});

test('the road crew pour the bridge out from the bank, a step at a time', () => {
  const w = realm();
  const b = bridgeOf(w);
  // (everyone to the bank: the crew stay to work, the rest drift off)
  for (const d of w.dinos) if (lava.isLavaFolk(d) && !d.lavaKing) {
    d.x = b.x + (d.id % 3) * 8;
    d.y = b.y + 6;
    d.homeX = w.volcano.x;
    d.homeY = w.volcano.y + 300;
  }
  suitUp(w);
  // (nothing ahead of the bridge on the road)
  for (const o of roads.lavaWorks(w)) if (o !== b && o.order < b.order) o.built = 1;
  let steps = 0;
  run(w, 60, () => {
    steps = roads.stepsDone(b);
    return steps >= 2;
  });
  assert.ok(b.built > 0, `it's going up (${b.built.toFixed(3)})`);
  assert.ok(steps >= 2, `steps of deck set (${steps})`);
  w.nav.sync(w);
  assert.equal(w.nav.onLavaBridge(b.steps[0][0]), true, 'the first step is walkable already');
});

test('a fire beacon keeps a Lava Monster warm on the snow; out of its warmth it cools', () => {
  const heatAfter = (lit) => {
    const w = realm();
    const bc = roads.lavaWorks(w).find((x) => x.kind === 'beacon');
    bc.built = lit ? 1 : 0;
    settle(w);
    const x = bc.x + 40;
    const y = bc.y + 20;
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    w.terrain.setTile(tx, ty, T.Snow);
    w.nav.sync(w);
    const m = w.dinos.find((d) => lava.isLavaFolk(d) && !d.lavaKing);
    m.lavaHeat = 0.8;
    for (let k = 0; k < 15 * 30; k++) {
      m.x = x;
      m.y = y;
      m.vx = m.vy = 0;
      w.update(DT);
      w.events.length = 0;
    }
    return m.lavaHeat;
  };
  const warm = heatAfter(true);
  const cold = heatAfter(false);
  assert.ok(warm >= 0.8, `by a lit beacon it stays hot (${warm.toFixed(2)})`);
  assert.ok(cold < 0.75, `with no beacon the snow cools it (${cold.toFixed(2)})`);
});

test('a Yeti clubs a fire beacon to rubble', () => {
  const w = realm();
  const bc = roads.lavaWorks(w).find((x) => x.kind === 'beacon');
  bc.built = 1;
  settle(w);
  const y = addDino(w, 'yeti', bc.x + 120, bc.y + 30, { growth: 1, homeX: bc.x + 120, homeY: bc.y + 30 });
  y.hunger = 0;
  let wrecked = false;
  run(w, 40, () => {
    wrecked = bc.built === 0;
    return wrecked;
  });
  assert.ok(wrecked, `the beacon went over (hp ${bc.hp.toFixed(2)})`);
  assert.ok(bc.waitUntil > w.elapsed - 40, 'the crew must let it cool before they build it again');
});

test('giant icicles wreck the works far faster: two bring a bridge down, dropping a Lava Monster on it into the river', () => {
  assert.ok(roads.ICICLE_SMASH.bridge > roads.SMASH.bridge * 10, 'an icicle is worth many Yeti blows');
  const w = realm();
  const b = bridgeOf(w);
  b.built = 1;
  settle(w);
  const mid = b.steps[Math.floor(b.steps.length / 2)][0];
  const m = w.dinos.find((d) => lava.isLavaFolk(d) && !d.lavaKing);
  m.x = cx(mid);
  m.y = cy(mid);
  assert.equal(roads.icicleSmash(w, cx(mid), cy(mid)), true, 'hit');
  assert.ok(b.hp > 0 && b.built === 1, 'one icicle: cracked, still standing');
  roads.icicleSmash(w, cx(mid), cy(mid));
  assert.equal(b.built, 0, 'two: it falls');
  assert.equal(w.nav.onLavaBridge(mid), false, 'the deck is gone');
  assert.ok(!w.dinos.includes(m), 'the Lava Monster on it went into the river');
  // a beacon: one icicle shatters it
  const bc = roads.lavaWorks(w).find((x) => x.kind === 'beacon');
  bc.built = 1;
  roads.icicleSmash(w, bc.x, bc.y);
  assert.equal(bc.built, 0, 'one icicle shatters a beacon');
});

test('the works are saved: a reload brings back the bridge as far as it got', () => {
  const w = realm();
  const b = bridgeOf(w);
  b.built = 0.5;
  kingdom.lavaKingdomTick(w);
  const flags = Array.from(w.flags).filter((f) => f.startsWith('lavaWork:'));
  assert.ok(flags.length >= 2, 'one flag a work');
  // a fresh world with those flags (as a load gives it)
  const w2 = new World(4411, false, TERRAIN_GEN);
  widenWaters(w2);
  w2.dinos.length = 0;
  for (const f of w.flags) w2.flags.add(f);
  const v = w2.volcano;
  for (let k = 0; k < 8; k++) lava.spawnLavaFolk(w2, v.x + 200 + (k % 4) * 40, v.y + 300 + Math.floor(k / 4) * 40);
  w2.update(DT);
  kingdom.lavaKingdomTick(w2);
  const b2 = bridgeOf(w2);
  assert.ok(b2, 'the bridge is back');
  assert.deepEqual(b2.key, b.key, 'the same one');
  assert.ok(Math.abs(b2.built - 0.5) < 0.05, `as far built (${b2.built})`);
  w2.nav.sync(w2);
  assert.equal(w2.nav.onLavaBridge(b2.steps[0][0]), true, 'its finished steps walkable again');
});

test('roads done: a fire march sets out, two of them carrying a hearth, and walks the road away from home', () => {
  const w = realm();
  for (const o of roads.lavaWorks(w)) o.built = 1;
  suitUp(w);
  settle(w);
  roads.marchNow(w);
  kingdom.lavaKingdomTick(w);
  const r = roads.lavaRoad(w, 0);
  // (no Yeti clan in this world: the march comes our way)
  assert.equal(r.marching, 'camp', 'a march sets out');
  assert.equal(r.band.length, roads.CAMP_BAND, 'a small band');
  assert.equal(roads.lavaHearths(w).length, 1, 'with its hearth');
  const path = r.spokes.find((s) => s.to === 'camp').path;
  const end = { x: cx(path[path.length - 1]), y: cy(path[path.length - 1]) };
  const left = (ids) => Math.min(...ids.map((id) => w.dinoById(id)).filter(Boolean).map((d) => Math.hypot(d.x - end.x, d.y - end.y)));
  const left0 = left(r.band);
  run(w, 45);
  const band = roads.lavaRoad(w, 0).band.map((id) => w.dinoById(id)).filter(Boolean);
  const left1 = left(roads.lavaRoad(w, 0).band);
  assert.ok(left1 < left0 - 400, `along the road (${Math.round(left0)} -> ${Math.round(left1)} px to go)`);
  const h = roads.lavaHearths(w)[0];
  assert.ok(h && band.some((d) => Math.hypot(d.x - h.x, d.y - h.y) < 60), 'the hearth goes with them');
  assert.equal(roads.roadWarm(w, h.x, h.y), true, 'and warms them');
});

test('nobody goes out without a lava suit: no suits, no march; a marcher whose suit breaks drops out and goes home', () => {
  const w = realm();
  for (const o of roads.lavaWorks(w)) o.built = 1;
  for (const d of w.dinos) if (lava.isLavaFolk(d)) d.lavaSuit = d.lavaHelm = 0;
  settle(w);
  roads.marchNow(w);
  kingdom.lavaKingdomTick(w);
  assert.equal(roads.lavaRoad(w, 0).marching, null, 'no suits: nobody marches');
  suitUp(w);
  roads.marchNow(w);
  kingdom.lavaKingdomTick(w);
  const band = roads.lavaRoad(w, 0).band;
  assert.ok(band.length > 0, 'suited: off they go');
  assert.ok(band.every((id) => armor.hasSuit(w.dinoById(id))), 'every one of them in a suit');
  const m = w.dinoById(band[band.length - 1]);
  m.lavaSuit = 0;
  kingdom.lavaKingdomTick(w);
  assert.ok(!roads.lavaRoad(w, 0).band.includes(m.id), 'its suit broke: out of the march');
});

test('siege engines go up near the end of the road to the Yetis: a lava catapult and a giant lava spear launcher', () => {
  const w = realm();
  const goal = roads.lavaRoad(w, 0).spokes.find((s) => s.to === 'yeti').goal;
  const cat = roads.lavaWorks(w).find((x) => x.kind === 'catapult');
  const lance = roads.lavaWorks(w).find((x) => x.kind === 'lance');
  assert.ok(cat && lance, 'both planned');
  for (const e of [cat, lance]) {
    const d = Math.hypot(e.x - goal.x, e.y - goal.y);
    assert.ok(d > roads.ENGINE_D - 200 && d < roads.ENGINE_D + 200, `in reach of the castle (${Math.round(d)} px)`);
  }
});

test('manned, they shoot at the Yeti kingdom: burning boulders onto the castle, giant lava spears at the Yetis', () => {
  const clan = require('./yetiClan.ts');
  const w = realm();
  // a Yeti clan with its castle half up
  const ys = [];
  for (let i = 0; i < 6; i++) ys.push(...w.snowLife.arrive(w, 'yeti', 1));
  w.update(DT);
  for (let k = 0; k < 4; k++) { w.elapsed += 0.5; clan.clanTick(w, 0.5); }
  clan.loadClan(w, { built: 0.5 });
  for (let k = 0; k < 2; k++) { w.elapsed += 0.5; clan.clanTick(w, 0.5); }
  assert.ok(clan.clanYetis(w).length >= 5, 'a clan');
  for (const o of roads.lavaWorks(w)) o.built = 1;
  suitUp(w);
  settle(w);
  const crew = roads.lavaRoad(w, 0).crew.map((id) => w.dinoById(id));
  assert.ok(crew.length >= 2, 'gunners on duty');
  const cat = roads.lavaWorks(w).find((x) => x.kind === 'catapult');
  const lance = roads.lavaWorks(w).find((x) => x.kind === 'lance');
  // (at their posts)
  const post = (d, e) => { d.x = e.x - 26; d.y = e.y + 18; };
  post(crew[0], cat);
  post(crew[1], lance);
  const built0 = clan.clanInfo(w).built;
  let boulders = 0;
  let spears = 0;
  for (let i = 0; i < 20 * 30; i++) {
    post(crew[0], cat);
    post(crew[1], lance);
    w.update(DT);
    w.events.length = 0;
    roads.engineShotsTick(w);
    if (i % 30 === 29) kingdom.lavaKingdomTick(w);
    for (const f of roads.lavaShots(w)) if (f.at > w.elapsed - DT * 1.5) f.kind === 'boulder' ? boulders++ : spears++;
  }
  assert.ok(boulders >= 2, `the catapult threw (${boulders})`);
  assert.ok(clan.clanInfo(w).built < built0, `the castle's been hit (${built0} -> ${clan.clanInfo(w).built})`);
  assert.ok(spears >= 1, `the spear launcher shot (${spears})`);
});

test('a fire march under way carries on through a reload: the same band, where it had got to, hearth and all', () => {
  const w = realm();
  for (const o of roads.lavaWorks(w)) o.built = 1;
  suitUp(w);
  settle(w);
  roads.marchNow(w);
  kingdom.lavaKingdomTick(w);
  run(w, 20);
  const r = roads.lavaRoad(w, 0);
  assert.ok(r.marching, 'marching');
  const w2 = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  // (woken again after the reload, as the World above does: see the top of this file)
  w2.volcano.extinct = false;
  w2.update(DT);
  kingdom.lavaKingdomTick(w2);
  const r2 = roads.lavaRoad(w2, 0);
  assert.equal(r2.marching, r.marching, 'the march goes on');
  assert.deepEqual(r2.band, r.band, 'the same band');
  assert.equal(r2.phase, r.phase, 'where it had got to');
  assert.equal(roads.lavaHearths(w2).length, roads.lavaHearths(w).length, 'with its hearth');
  for (const id of r2.band) assert.ok(armor.hasSuit(w2.dinos.find((d) => d.id === id)), 'still in their lava suits');
});
