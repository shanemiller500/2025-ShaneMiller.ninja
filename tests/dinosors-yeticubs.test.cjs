// Yeti families + peace (yetiClan.ts): in peacetime the clan has cubs who grow into clan Yetis; wars come less
// often, and only part of the clan goes (the rest stay home building; cubs never go).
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
const { snowGround } = require(path.join(root, 'sim', 'snowBeasts.ts'));
const clan = require(path.join(root, 'sim', 'yetiClan.ts'));
const { MAP_W } = require(path.join(root, 'sim', 'types.ts'));

const DT = 1 / 30;
function run(w, seconds, each) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    w.update(DT);
    w.events.length = 0;
    if (each && each(w, i * DT) === true) return i * DT;
  }
  return -1;
}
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
function yetis(w, n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(...w.snowLife.arrive(w, 'yeti', 1));
  return out;
}
const tick = (w, s = 1) => { for (let k = 0; k < s * 2; k++) { w.elapsed += 0.5; clan.clanTick(w, 0.5); } };

function clanAtHome(n = 6) {
  const w = quiet();
  const all = yetis(w, n);
  tick(w);
  assert.equal(clan.clanInfo(w).formed, true, 'a clan');
  clan.loadClan(w, { built: 0.5, formed: true, nextWar: 99999 });
  const site = clan.castleSite(w);
  for (const d of all) { d.x = site.x + ((d.id % 5) - 2) * 40; d.y = site.y + 120; }
  return { w, all, site };
}

/** Something to go to war on (as the clan tests do): a Lava Monster in reach, and winter snow everywhere. */
function enemy(w) {
  const site = clan.castleSite(w);
  let spot = null;
  for (let r = 1100; r < 2600 && !spot; r += 40) {
    for (let a = 0; a < Math.PI * 2 && !spot; a += 0.2) {
      const x = site.x + Math.cos(a) * r, y = site.y + 80 + Math.sin(a) * r;
      if (!snowGround(w, x, y) && w.nav.passable('dino', x, y) && w.nav.passable('dino', x + 60, y) && w.nav.passable('dino', x - 60, y)) spot = { x, y };
    }
  }
  assert.ok(spot, 'somewhere for it');
  addDino(w, 'lavaFolk', spot.x, spot.y, { growth: 1, homeX: spot.x, homeY: spot.y });
  w.day = 10;
  for (let i = 0; i < w.snow.depth.length; i++) w.snow.depth[i] = 0.6;
  clan.loadClan(w, { built: 0.5, demand: 99999 });
}

test('in peacetime the clan has cubs at its castle, and they grow up into clan Yetis', () => {
  const { w, site } = clanAtHome(6);
  const n0 = w.dinos.filter((d) => d.species === 'yeti').length;
  tick(w, clan.CUB_EVERY * 3 + 5);
  const cubs = w.dinos.filter((d) => d.species === 'yeti' && d.growth < 1);
  assert.ok(cubs.length >= 2, `cubs born (${cubs.length})`);
  assert.ok(w.dinos.filter((d) => d.species === 'yeti').length > n0, 'the clan grows');
  for (const c of cubs) {
    assert.equal(c.yetiPack, clan.CLAN_PACK, 'one of the clan');
    assert.ok(Math.hypot(c.x - site.x, c.y - site.y) < 300, 'born at the castle');
  }
  assert.ok(clan.clanYetis(w).some((d) => d.growth < 1), 'counted in the clan');
});

test('no cubs in wartime, and the family stops growing once the castle is full', () => {
  const { w } = clanAtHome(6);
  enemy(w);
  clan.warNow(w);
  tick(w, 3);
  assert.ok(clan.clanInfo(w).war, 'a war on');
  const n0 = w.dinos.filter((d) => d.species === 'yeti').length;
  tick(w, clan.CUB_EVERY + 5);
  if (clan.clanInfo(w).war && clan.clanInfo(w).war.phase !== 'muster') assert.equal(w.dinos.filter((d) => d.species === 'yeti' && d.growth < 1).length, 0, 'none born mid-war');
  // a full house: no more
  const { w: w2 } = clanAtHome(6);
  for (let k = 0; k < 14; k++) yetis(w2, 1);
  const before = w2.dinos.filter((d) => d.species === 'yeti').length;
  tick(w2, clan.CUB_EVERY * 2 + 5);
  assert.equal(w2.dinos.filter((d) => d.species === 'yeti').length, before, 'room for no more');
  void n0;
});

test('only part of the clan goes to war: the rest stay home, and the cubs never go', () => {
  const { w, all } = clanAtHome(8);
  const site = clan.castleSite(w);
  const cub = addDino(w, 'yeti', site.x + 20, site.y + 90, { growth: 0.3 });
  cub.yetiPack = clan.CLAN_PACK;
  enemy(w);
  clan.warNow(w);
  tick(w, 2);
  const war = clan.clanInfo(w).war;
  assert.ok(war, 'a war party musters');
  assert.ok(war.n < all.length, `not all of them (${war.n} of ${all.length})`);
  assert.ok(war.n >= 4, 'but a real war party');
  assert.ok(!clan.atWar(w, cub), 'the cub stays home');
});
