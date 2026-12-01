// The Yeti clan (Nov 2026): five or more Yetis band together under a warlord, build a stone-and-snow castle
// on the high snowfield, and go to war in formation (muster, march in a wedge, ambush, attack together).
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

test('four Yetis stay apart; a fifth makes them a clan under a warlord, with a castle site on the high snow', () => {
  const w = quiet();
  const four = yetis(w, 4);
  assert.equal(four.length, 4);
  tick(w);
  assert.equal(clan.clanInfo(w).formed, false, 'four is not a clan');
  const all = four.concat(yetis(w, 1));
  assert.equal(all.length, 5, 'a fifth Yeti');
  tick(w);
  assert.equal(clan.clanInfo(w).formed, true, 'five is a clan');
  for (const d of all) {
    assert.equal(d.yetiPack, clan.CLAN_PACK, 'all in the clan');
    assert.ok(clan.inClan(w, d));
  }
  assert.equal(clan.warlord(w), all.reduce((a, b) => (a.id < b.id ? a : b)), 'the eldest leads');
  const site = clan.castleSite(w);
  assert.ok(site && snowGround(w, site.x, site.y - 40), 'the castle goes on the snowfield');
});

test('the clan quarries blocks, carries them over their heads and raises the castle; it is saved', () => {
  const w = quiet();
  yetis(w, 5);
  tick(w);
  let carried = false;
  run(w, 150, () => { if (w.dinos.some((d) => clan.carryingBlock(d))) carried = true; });
  assert.ok(carried, 'a block carried overhead');
  const built = clan.clanInfo(w).built;
  assert.ok(built >= 3 / clan.CASTLE_BLOCKS, `blocks set in the castle (${Math.round(built * clan.CASTLE_BLOCKS)})`);
  assert.ok(clan.yetiCastle(w), 'the castle shows');
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.ok(Math.abs(clan.clanInfo(loaded).built - built) < 0.002, 'the castle is saved');
});

test('a war party musters, marches out in a wedge behind the warlord, lies in ambush and cools the Lava Monsters solid', () => {
  const w = quiet();
  const ys = yetis(w, 5);
  tick(w);
  const site = clan.castleSite(w);
  // a Lava Monster on bare ground below the snow, in reach
  let spot = null;
  for (let r = 1100; r < 2600 && !spot; r += 40) {
    for (let a = 0; a < Math.PI * 2 && !spot; a += 0.2) {
      const x = site.x + Math.cos(a) * r, y = site.y + 80 + Math.sin(a) * r;
      if (!snowGround(w, x, y) && w.nav.passable('dino', x, y) && w.nav.passable('dino', x + 60, y) && w.nav.passable('dino', x - 60, y)) spot = { x, y };
    }
  }
  assert.ok(spot, 'somewhere for it');
  const lava = addDino(w, 'lavaFolk', spot.x, spot.y, { growth: 1, homeX: spot.x, homeY: spot.y });
  // (winter: the snow lies everywhere, and Yetis only make war where there's snow)
  w.day = 10;
  for (let i = 0; i < w.snow.depth.length; i++) w.snow.depth[i] = 0.6;
  clan.loadClan(w, { demand: 99999 });
  clan.warNow(w);
  tick(w);
  let info = clan.clanInfo(w);
  assert.ok(info.war, 'a war');
  assert.equal(info.war.kind, 'lava', 'on the Lava Monsters');
  assert.equal(info.war.phase, 'muster');
  // (only a war party goes: whoever stays home is kept home here, so this is all the war party's doing)
  const home = ys.filter((d) => !clan.inWarParty(w, d));
  const party = ys.filter((d) => clan.inWarParty(w, d));
  const phases = new Set();
  let wedge = false;
  const cooled = run(w, 400, () => {
    for (const d of home) { d.x = site.x; d.y = site.y + 90; d.vx = d.vy = 0; d.think = 99; }
    // (its heat melts the snow it stands on)
    const tx = Math.floor(lava.x / 32), ty = Math.floor(lava.y / 32);
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const j = (ty + dy) * MAP_W + tx + dx; if (j >= 0 && j < w.snow.depth.length) w.snow.depth[j] = 0; }
    const i = clan.clanInfo(w);
    if (i.war) phases.add(i.war.phase);
    if (i.war?.phase === 'march') {
      const lord = clan.warlord(w);
      const behind = party.filter((d) => d !== lord && d.health > 0);
      // the rest follow behind the warlord, spread out to the sides
      // (most of them: one may be held up behind a ridge)
      if (behind.filter((d) => Math.hypot(d.x - lord.x, d.y - lord.y) < 260).length >= Math.max(2, behind.length - 1)) wedge = true;
    }
    return !w.dinos.includes(lava) || lava.health <= 0;
  });
  assert.ok(phases.has('march'), `marched (${[...phases]})`);
  assert.ok(wedge, 'in formation behind the warlord');
  assert.ok(phases.has('attack'), `attacked (${[...phases]})`);
  assert.ok(cooled >= 0, 'the Lava Monster was beaten');
});

test('kill one of the clan and they hold a grudge: their next war comes for our town', () => {
  const w = quiet();
  const ys = yetis(w, 6);
  tick(w);
  const victim = ys[ys.length - 1];
  addHuman(w, victim.x + 40, victim.y);
  w.dinos.splice(w.dinos.indexOf(victim), 1);
  tick(w);
  assert.equal(clan.clanInfo(w).grudge, true, 'a grudge');
  // (they come for us where there's snow: winter)
  w.day = 10;
  for (let i = 0; i < w.snow.depth.length; i++) w.snow.depth[i] = 0.6;
  clan.warNow(w);
  tick(w);
  assert.equal(clan.clanInfo(w).war?.kind, 'town', 'they come for us');
});

test('too few left and the clan breaks up (the castle stays)', () => {
  const w = quiet();
  const ys = yetis(w, 5);
  tick(w);
  for (const d of ys.slice(0, 3)) w.dinos.splice(w.dinos.indexOf(d), 1);
  tick(w);
  assert.equal(clan.clanInfo(w).formed, false);
  for (const d of ys.slice(3)) assert.notEqual(d.yetiPack, clan.CLAN_PACK);
});

const arms = require(path.join(root, 'sim', 'yetiArms.ts'));
const { hitDino } = require(path.join(root, 'sim', 'tribe.ts'));

test('clan Yetis are soldiers: spears + bows, armour that halves a hit, and hurting one means war with us', () => {
  const w = quiet();
  const ys = yetis(w, 5);
  tick(w);
  const archers = ys.filter((d) => arms.clanArcher(w, d));
  assert.ok(archers.length >= 1 && archers.length < ys.length, `archers + spearmen (${archers.length} archers)`);
  assert.equal(arms.clanArcher(w, clan.warlord(w)), false, 'the warlord carries a spear');
  const y = ys[2];
  const h = addHuman(w, y.x + 30, y.y);
  const before = y.health;
  hitDino(w, y, 40, h.x, h.y);
  const armoured = before - y.health;
  // a lone Yeti (outside the clan) takes the full hit
  const lone = w.snowLife.arrive(w, 'yeti', 1)[0] ?? addDino(w, 'yeti', y.x + 2000, y.y, { growth: 1 });
  lone.yetiPack = undefined;
  const b2 = lone.health;
  hitDino(w, lone, 40, lone.x + 30, lone.y);
  assert.ok(armoured < (b2 - lone.health) * 0.6, `armour halves it (${armoured.toFixed(3)} vs ${(b2 - lone.health).toFixed(3)})`);
  assert.equal(clan.clanInfo(w).grudge, true, 'and the clan is at war with us');
});

test('archers shoot a dragon out of the sky, and the castle ballistae shoot bolts up at it', () => {
  const w = quiet();
  yetis(w, 5);
  clan.loadClan(w, { built: 1 });
  tick(w);
  const site = clan.castleSite(w);
  assert.equal(arms.ballistae(w).length, 2, 'two ballistae on the finished castle');
  const dr = w.dragons.summon(w, { x: site.x, y: site.y - 300 });
  assert.ok(dr, 'a wild dragon');
  let bolts = 0, arrows = 0;
  const hp0 = dr.hp;
  for (let k = 0; k < 30 * 12; k++) {
    // (hold it over the castle, high up)
    // (in bow range: everyone shoots the same standard range, ranges.ts)
    dr.x = site.x + 60; dr.y = site.y - 150; dr.z = 300; dr.vx = dr.vy = 0;
    w.update(1 / 30);
    w.events.length = 0;
    for (const m of arms.clanMissiles(w)) { if (m.kind === 'bolt') bolts++; else arrows++; }
    if (dr.hp <= 0) break;
  }
  assert.ok(bolts > 0, 'ballista bolts flew');
  assert.ok(arrows > 0, 'arrows flew');
  assert.ok(dr.hp < hp0, `the dragon was hit (${Math.round(hp0)} -> ${Math.round(dr.hp)})`);
});

test('two sentries march their beat in front of the castle, day and night', () => {
  const w = quiet();
  const ys = yetis(w, 6);
  clan.loadClan(w, { built: 0.6 });
  tick(w);
  w.time = 1; // night: the rest sleep, the sentries stay on watch
  const site = clan.castleSite(w);
  const span = new Map();
  run(w, 180, () => {
    for (const d of ys) {
      if (!clan.isSentry(w, d) || Math.abs(d.y - (site.y + 100)) > 50) continue;
      const off = Math.abs(d.x - site.x);
      const r = span.get(d.id) ?? { lo: Infinity, hi: -Infinity };
      span.set(d.id, { lo: Math.min(r.lo, off), hi: Math.max(r.hi, off) });
    }
  });
  const marching = Array.from(span.values()).filter((r) => r.hi - r.lo >= 30);
  assert.ok(marching.length >= 2, `two sentries walked their beat end to end (${JSON.stringify(Array.from(span.values()))})`);
  assert.ok(ys.some((d) => d.state === 'sleep'), 'while the rest sleep');
});

test('we can wipe them out: break the clan and the peaks stay clear of Yetis for days', () => {
  const w = quiet();
  const ys = yetis(w, 5);
  tick(w);
  for (const d of ys.slice(0, 3)) {
    addHuman(w, d.x + 30, d.y);
    w.dinos.splice(w.dinos.indexOf(d), 1);
    tick(w);
  }
  const info = clan.clanInfo(w);
  assert.equal(info.formed, false, 'the clan is broken');
  assert.equal(info.fallen, true, 'by us');
  const keep = clan.yetiKeep(w, 3, true);
  assert.ok(keep > 0 && keep < clan.CLAN_MIN, `only a few come back for now, never none, not a clan's worth (${keep})`);
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(clan.clanInfo(loaded).fallen, true, 'saved');
});
