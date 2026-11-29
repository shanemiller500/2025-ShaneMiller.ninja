const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename,
  });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { Terrain, REGION, isWaterTile, isWalkTile } = require('./terrain.ts');
const { prepareEasternRealms } = require('./easternRealms.ts');
const { realmMonuments } = require('./realmMonuments.ts');
const { EASTERN_REALMS_FLAG } = require('./easternRegions.ts');
const orcs = require('./lavaOrcs.ts');
const lava = require('./lavaFolk.ts');
const war = require('./lavaWar.ts');
const clan = require('./yetiClan.ts');
const { addDino } = require('./dinos.ts');
const { addHuman } = require('./humans.ts');
const { plantHabitat } = require('./plants.ts');
const { MAP_W, MAP_H, TILE, T } = require('./types.ts');
const index = (x, y) => y * MAP_W + x;
function realm(seed = 93) {
  const w = new World(seed, false, 6);
  w.snowFolk.enabled = true;
  w.monks.enabled = true;
  w.snowLife.enabled = true;
  w.randomEvents.enabled = false;
  w.weather.auto = false;
  w.timePaused = true;
  w.time = 12;
  prepareEasternRealms(w);
  w.nav.sync(w);
  for (const e of [...w.dinos, ...w.rivals.brutes]) w.byId.set(e.id, e);
  return w;
}

test('the eastern plateau rises above the lowlands and the snow country has the highest peaks', () => {
  const t = new Terrain(93, 6);
  assert.ok(t.height[index(300, 80)] > t.height[index(110, 55)] + 0.4);
  assert.ok(t.height[index(260, 80)] > t.height[index(300, 80)] + 0.7);
  assert.ok(t.elev[index(260, 80)] > 0.7);
  assert.equal(t.region[index(260, 80)], REGION.peaks);
  for (const [x, y] of [[226, 55], [263, 75], [270, 89]]) {
    assert.ok([T.Snow, T.Ice, T.Mountain, T.Cliff].includes(t.tiles[index(x, y)]), 'snow across the entire marked country');
  }
  const before = new Terrain(93, 5);
  for (let y = 0; y < MAP_H; y++) for (let x = 208; x < MAP_W; x++) {
    const i = index(x, y);
    if (isWaterTile(before.tiles[i])) assert.equal(t.tiles[i], before.tiles[i], 'rivers and lakes survive the rise');
  }
});

test('the ash kingdom has no natural greenery or winter snow', () => {
  const w = realm();
  let land = 0;
  for (let y = 8; y < 100; y++) for (let x = 305; x < MAP_W - 1; x++) {
    const i = index(x, y);
    if (isWaterTile(w.terrain.tiles[i])) continue;
    land++;
    assert.equal(w.terrain.region[i], REGION.ash);
    assert.ok(![T.Grass, T.Forest, T.Jungle].includes(w.terrain.tiles[i]));
    assert.equal(plantHabitat(w, x, y), null);
  }
  assert.ok(land > 1000);
  w.day = 10;
  w.snow.applySeason(w, true);
  for (let i = 0; i < w.terrain.tiles.length; i++) if (w.terrain.region[i] === REGION.ash) assert.equal(w.snow.depth[i], 0);
  assert.ok(w.snow.depth[index(260, 80)] >= 0.75, 'the high snow never thaws');
});

test('snow settlements, distant Yetis, hermitages, orc camps and monuments populate the whole region', () => {
  const w = realm();
  assert.equal(w.snowFolk.tribes.length, 4);
  assert.ok(w.snowFolk.tribes.some(t => t.y > 75 * TILE));
  assert.equal(w.monks.list.filter(m => m.hermitage).length, 6);
  const yetis = w.dinos.filter(d => d.species === 'yeti');
  assert.ok(yetis.length >= 7);
  assert.ok(yetis.some(d => d.homeY > 60 * TILE));
  const wardens = yetis.filter(d => d.yetiWarden);
  assert.ok(wardens.length >= 2, 'remote den guardians keep the southern highlands inhabited');
  clan.clanTick(w, 2);
  assert.ok(wardens.every(d => !clan.inClan(w, d)), 'remote guardians stay out of the central castle workforce');
  w.elapsed = 201; w.wildlife.enabled = true;
  w.snowLife.update(w, 1 / 30);
  assert.equal(w.dinos.filter(d => d.species === 'yeti').length, yetis.length, 'the later wildlife seed does not duplicate the existing Yetis');
  assert.equal(orcs.orcFolk(w).length, 18);
  assert.equal(orcs.orcFolk(w).filter(b => b.orc === 'green').length, 9);
  assert.equal(orcs.orcFolk(w).filter(b => b.orc === 'burnt').length, 9);
  for (let i = 0; i < orcs.ORC_CAMPS.length; i++) {
    const camp = orcs.orcCamp(w, i);
    assert.ok(camp.x >= 0 && camp.x + 140 < MAP_W * TILE, 'the entire camp is within the map');
    for (const [dx, dy] of [[0, 0], [-110, -65], [110, 65]]) assert.equal(w.terrain.tileAt(camp.x + dx, camp.y + dy), T.Basalt, 'camp buildings stand on dry basalt');
  }
  const monuments = realmMonuments(w);
  assert.ok(monuments.filter(m => m.side === 'yeti').length >= 12);
  assert.ok(monuments.filter(m => m.side === 'lava').length >= 10);
  for (const m of monuments) {
    assert.ok(m.x > 0 && m.x < MAP_W * TILE && m.y < MAP_H * TILE);
    assert.ok(isWalkTile(w.terrain.tileAt(m.x, m.y)));
  }
});

test('raising an existing world preserves buildings and residents and does not reseed on reload', () => {
  const w = new World(93, false, 5);
  w.monks.enabled = true;
  const h = addHuman(w, 260 * TILE, 80 * TILE, false, { name: 'Keep Me' });
  w.terrain.setTile(260, 80, T.Dirt);
  for (let y = 77; y <= 83; y++) for (let x = 261; x <= 267; x++) w.terrain.setTile(x, y, T.Dirt);
  w.nav.sync(w);
  const build = w.colony.addBuilding(w, 'storage', 264 * TILE, 80 * TILE);
  assert.ok(build, 'existing storage building');
  prepareEasternRealms(w);
  assert.equal(w.terrain.tileAt(h.x, h.y), T.Dirt);
  assert.equal(h.name, 'Keep Me');
  assert.ok(w.colony.buildings.includes(build));
  const count = [w.monks.list.length, w.snowFolk.tribes.length, orcs.orcFolk(w).length];
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(prepareEasternRealms(loaded), false);
  assert.deepEqual([loaded.monks.list.length, loaded.snowFolk.tribes.length, orcs.orcFolk(loaded).length], count);
  assert.equal(loaded.terrain.height[index(260, 80)], w.terrain.height[index(260, 80)]);
  assert.equal(loaded.humans.find(x => x.name === 'Keep Me').x, h.x);
});

test('orcs are allies of lava: ignored by targeting, immune to its flames and not independent clan members', () => {
  const w = realm();
  const b = orcs.orcFolk(w)[0];
  assert.equal(lava.okBrute(b), false);
  lava.setAflame(w, b, 'brute');
  assert.ok(!b.aflame);
  w.rivals.hit(w, b, 1, b.x, b.y, true, 'fire');
  assert.equal(b.hp, 1);
  assert.ok(!w.rivals.serialize().brutes.some(o => o.clan === -2));
});

test('orcs join the existing Lava-Yeti battle signal and actually damage the snow side', () => {
  const w = realm();
  const b = orcs.orcFolk(w)[0];
  w.dinos.length = 0;
  const y = addDino(w, 'yeti', b.x - 650, b.y, { growth: 1, homeX: b.x - 650, homeY: b.y });
  const d = lava.spawnLavaFolk(w, y.x + 80, y.y);
  for (const e of [d, y]) w.byId.set(e.id, e);
  assert.equal(orcs.lavaWarActive(w), false);
  w.monks.list.length = 0;
  w.rivals.brutes = w.rivals.brutes.filter(o => o.orc);
  assert.equal(war.lavaWarThink(w, d), true);
  assert.equal(orcs.lavaWarActive(w), true);
  b.think = 0;
  orcs.orcStep(w, b, 1 / 30);
  assert.equal(b.targetId, y.id);
  for (const member of orcs.orcFolk(w).filter(o => o.orcCamp === b.orcCamp)) { member.x = y.x + 20; member.y = y.y; }
  b.cd = 0;
  const health = y.health;
  orcs.orcStep(w, b, 1 / 30);
  assert.ok(y.health < health, 'the orc fights on the lava side');
});

test('Snow People hostages are transported, saved with their carrier, and freed when it falls', () => {
  const w = realm();
  const b = orcs.orcFolk(w)[0];
  const snow = w.rivals.brutes.find(o => o.snow && !o.mount && o.age >= 120);
  snow.x = b.x + 10; snow.y = b.y; snow.hp = 0.25;
  assert.ok(orcs.captureSnow(w, b, snow));
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  const prisoner = loaded.rivals.byId(snow.id), carrier = loaded.rivals.byId(b.id);
  assert.ok(prisoner && carrier);
  assert.equal(prisoner.orcCaptor, carrier.id);
  orcs.orcStep(loaded, carrier, 1 / 30);
  assert.ok(Math.hypot(prisoner.x - carrier.x, prisoner.y - carrier.y) < 100);
  prisoner.orcPrison = false;
  loaded.rivals.kill(loaded, carrier);
  orcs.orcHostageTick(loaded);
  assert.equal(prisoner.orcCaptor, undefined);
  assert.equal(prisoner.state, 'home');
});

test('prison guards hold hostages until the camp is cleared', () => {
  const w = realm();
  const orc = orcs.orcFolk(w)[0];
  const snow = w.rivals.brutes.find(b => b.snow && !b.mount && b.age >= 120);
  snow.x = orc.x; snow.y = orc.y; snow.hp = 0.25;
  assert.ok(orcs.captureSnow(w, orc, snow));
  orcs.orcStep(w, orc, 1 / 30);
  assert.ok(snow.orcPrison, 'delivered to the prison');
  w.rivals.kill(w, orc);
  orcs.orcHostageTick(w);
  assert.ok(snow.orcCaptor, 'other guards still hold the prison');
  for (const guard of [...orcs.orcFolk(w)]) if (Math.hypot(guard.x - snow.x, guard.y - snow.y) < 250) w.rivals.kill(w, guard);
  orcs.orcHostageTick(w);
  assert.equal(snow.orcCaptor, undefined, 'clearing the guards frees the hostage');
});

test('the full simulation runs with the new factions and persists all remote monks and den guardians', () => {
  const w = new World(93, true, 6);
  w.randomEvents.enabled = false;
  w.weather.auto = false;
  for (let i = 0; i < 90; i++) w.update(1 / 30);
  assert.ok(w.flags.has(EASTERN_REALMS_FLAG));
  for (const e of [...w.dinos, ...w.rivals.brutes, ...w.monks.list]) assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y));
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(loaded.monks.list.filter(m => m.hermitage).length, 6);
  assert.equal(loaded.dinos.filter(d => d.yetiWarden).length, w.dinos.filter(d => d.yetiWarden).length);
  assert.equal(orcs.orcFolk(loaded).length, orcs.orcFolk(w).length);
});
