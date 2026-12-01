// The fire-and-ice war evens out (armsRace.ts) and the Yetis make their weapons (yetiArmoury.ts): the clan builds
// icicle lances in its armoury, the Lava Monsters burn the weapons they win, and whoever's behind learns faster.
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
const root = path.join(__dirname, '..', 'app', 'dinosors', 'sim');
const { World: BaseWorld } = require(path.join(root, 'world.ts'));
// (these tests keep their Lava Monsters on the first volcano, by the camp: in the game it's long extinct
// (extinctVolcano.ts), so here it's woken for them; the far east's volcano has its kingdom out at its own seat)
class World extends BaseWorld {
  constructor(...a) {
    super(...a);
    this.volcano.extinct = false;
  }
}
const clan = require(path.join(root, 'yetiClan.ts'));
const lava = require(path.join(root, 'lavaFolk.ts'));
const kingdom = require(path.join(root, 'lavaKingdom.ts'));
const race = require(path.join(root, 'armsRace.ts'));
const siege = require(path.join(root, 'iceSiege.ts'));
const armoury = require(path.join(root, 'yetiArmoury.ts'));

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
function war(n = 7) {
  const w = quiet();
  for (let i = 0; i < n; i++) w.snowLife.arrive(w, 'yeti', 1);
  for (let k = 0; k < 2; k++) { w.elapsed += 0.5; clan.clanTick(w, 0.5); }
  assert.ok(clan.clanInfo(w).formed, 'a clan');
  const v = w.volcano;
  const folk = [];
  for (let k = 0; k < 8; k++) folk.push(lava.spawnLavaFolk(w, v.x - 160 + (k % 4) * 80, v.y + 230 + Math.floor(k / 4) * 50));
  w.update(1 / 60);
  kingdom.lavaKingdomTick(w);
  assert.ok(kingdom.kingdomAt(w, 0), 'a kingdom');
  return { w, v, folk };
}
function run(w, s) {
  for (let i = 0; i < Math.round(s * 30); i++) {
    w.elapsed += 1 / 30;
    siege.iceSiegeTick(w, 1 / 30);
  }
}
function deployed(w) {
  siege.siegeNow(w);
  run(w, 1.1);
  const sg = siege.iceSiege(w);
  assert.ok(sg, 'a siege');
  for (const l of sg.lances) {
    l.x = l.sx;
    l.y = l.sy;
    l.crew.forEach((id, k) => { const d = w.dinoById(id); d.x = k ? l.x - 40 : l.sx; d.y = k ? l.y + 26 : l.sy; });
  }
  run(w, 1.1);
  assert.equal(sg.phase, 'bombard');
  return sg;
}
const toasts = (w) => w.events.filter((e) => e.type === 'toast').map((e) => e.text);

test('the Yetis build icicle lances in their armoury (more room with more ice lore), and it is saved', () => {
  const { w } = war();
  armoury.setArmoury(w, 0);
  assert.equal(armoury.armouryCap(w), 2);
  for (let s = 0; s < 400; s++) armoury.armouryTick(w);
  assert.ok(armoury.lancesReady(w) >= 2, `lances built (${armoury.armouryStock(w).toFixed(2)})`);
  assert.ok(armoury.armouryStock(w) <= 2 + 1e-9, 'never over the cap');
  race.learn(w, 'yeti', 3);
  assert.equal(armoury.armouryCap(w), 5, 'a bigger armoury with ice lore');
  for (let s = 0; s < 1200; s++) armoury.armouryTick(w);
  assert.ok(armoury.lancesReady(w) > 2, 'and they fill it');
  // saved
  const w2 = quiet();
  w.flags.forEach((f) => { if (f.startsWith('yetiArmoury:')) w2.flags.add(f); });
  assert.ok(Math.abs(armoury.armouryStock(w2) - armoury.armouryStock(w)) < 0.01);
});

test('a siege only hauls out the lances in the armoury: an empty armoury, no siege', () => {
  const { w } = war(9);
  armoury.setArmoury(w, 0);
  siege.siegeNow(w);
  w.elapsed += 1; siege.iceSiegeTick(w, 1);
  assert.equal(siege.iceSiege(w), null, 'nothing to haul');
  race.learn(w, 'yeti', 2);
  armoury.setArmoury(w, 1);
  siege.siegeNow(w);
  w.elapsed += 1; siege.iceSiegeTick(w, 1);
  const sg = siege.iceSiege(w);
  assert.ok(sg, 'a siege once a lance is built');
  assert.equal(sg.lances.length, 1, 'just the one in the armoury');
  assert.ok(armoury.armouryStock(w) < 0.5, 'taken out of it');
});

test('when the Lava Monsters win they burn every lance left on the field; the war record counts it', () => {
  const { w, folk } = war(9);
  race.learn(w, 'yeti', 2);
  armoury.setArmoury(w, 2);
  const sg = deployed(w);
  assert.equal(sg.lances.length, 2);
  // one lance burnt by them up close, the other's crew gone
  const [a, b] = sg.lances;
  for (const d of folk.slice(0, 4)) { d.x = a.x + 20; d.y = a.y; }
  for (const d of folk.slice(4)) { d.x += 5000; d.y += 3000; }
  for (const id of b.crew) { const d = w.dinoById(id); d.health = 0; }
  run(w, 12);
  assert.equal(sg.phase, 'home');
  assert.equal(sg.lances.length, 0, 'every lance burnt');
  assert.equal(race.warRecord(w).lava, 1, 'a Lava win');
  assert.equal(race.warRecord(w).streak, 1);
  assert.ok(toasts(w).some((t) => t.includes('Lava Monsters 1')), 'the score is announced');
  // (till this siege is over: they may well build a new lance and come straight back after it)
  for (let k = 0; k < 200 && siege.iceSiege(w) === sg; k++) run(w, 1);
  assert.notEqual(siege.iceSiege(w), sg, 'the siege is over');
  assert.ok(armoury.armouryStock(w) < 1.5, 'no burnt lance came home');
});

test('lances that come home go back in the armoury; damage done and held the field = a Yeti win', () => {
  const { w, folk } = war(9);
  armoury.setArmoury(w, 1);
  const sg = deployed(w);
  for (const d of folk) { d.x += 5000; d.y += 3000; }
  sg.score = 2;
  run(w, siege.SIEGE_LEN + 2);
  assert.equal(sg.phase, 'home');
  assert.equal(race.warRecord(w).yeti, 1, 'a Yeti win');
  assert.equal(race.warRecord(w).streak, -1);
  // they get home
  for (const l of sg.lances) for (const id of l.crew) { const d = w.dinoById(id); d.x = d.homeX; d.y = d.homeY; }
  const before = armoury.armouryStock(w);
  run(w, 1.1);
  assert.equal(siege.iceSiege(w), null);
  assert.ok(armoury.armouryStock(w) >= before + 1 - 1e-6, 'the lance is back in the armoury');
});

test('a fallen clan Yeti\'s weapon is burnt: the armoury has to make it again', () => {
  const { w } = war();
  armoury.setArmoury(w, 1);
  const y = clan.clanYetis(w)[0];
  armoury.burnKit(w, y);
  assert.ok(Math.abs(armoury.armouryStock(w) - (1 - armoury.KIT_COST)) < 1e-6);
});

test('even fights: whoever is behind, or on a losing streak, learns faster, so the lead keeps changing hands', () => {
  const { w } = war();
  assert.equal(race.catchUp(w, 'yeti'), 1, 'level pegging: no edge');
  race.learn(w, 'lava', 2);
  assert.ok(race.catchUp(w, 'yeti') > 1.5, 'the Yetis are behind: they learn faster');
  assert.ok(race.catchUp(w, 'lava') < 1, 'the Lava Monsters, ahead, a little slower');
  // a losing streak speeds up the losers' lessons and their armoury
  const rate0 = armoury.buildRate(w);
  race.battleWon(w, 'lava');
  race.battleWon(w, 'lava');
  assert.equal(race.losingStreak(w, 'yeti'), 2);
  assert.ok(armoury.buildRate(w) > rate0 * 1.5, 'they build lances faster');
  // the lessons from losing pull them level with (or past) the winners: the next battle could go either way
  for (let k = 0; k < 4; k++) race.battleWon(w, 'lava');
  assert.ok(race.lore(w, 'yeti') > race.lore(w, 'lava') - 0.3, `the losers catch up (${race.lore(w, 'yeti').toFixed(2)} vs ${race.lore(w, 'lava').toFixed(2)})`);
  // and a win flips the streak
  race.battleWon(w, 'yeti');
  assert.equal(race.warRecord(w).streak, -1);
  assert.equal(race.losingStreak(w, 'lava'), 1);
  // the record is saved
  const w2 = quiet();
  w.flags.forEach((f) => { if (f.startsWith('armsRace:')) w2.flags.add(f); });
  assert.deepEqual(race.warRecord(w2), { yeti: 1, lava: 6, streak: -1 });
});
