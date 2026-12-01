// The Ice Siege (iceSiege.ts): the Yeti clan hauls icicle lances out against the Lava Kingdom. Giant icicles
// spear through Lava Monsters and smash their castle; the Lava Monsters burn the lances.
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
/** A Yeti clan of n, and a Lava Kingdom of 8 on the first volcano. */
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
/** Run just the siege for s seconds. */
function run(w, s) {
  for (let i = 0; i < Math.round(s * 30); i++) {
    w.elapsed += 1 / 30;
    siege.iceSiegeTick(w, 1 / 30);
  }
}
/** Start a siege and set its lances (and crews) up at the camp, ready to fire. */
function deployed(w) {
  siege.siegeNow(w);
  run(w, 1.1);
  const sg = siege.iceSiege(w);
  assert.ok(sg, 'a siege');
  for (const l of sg.lances) {
    l.x = l.sx;
    l.y = l.sy;
    // (the lead hauler at the spot, the other behind)
    l.crew.forEach((id, k) => { const d = w.dinoById(id); d.x = k ? l.x - 40 : l.sx; d.y = k ? l.y + 26 : l.sy; });
  }
  run(w, 1.1);
  assert.equal(sg.phase, 'bombard');
  return sg;
}

test('the clan sends a siege train: icicle lances hauled by crews of two, more lances with more ice lore', () => {
  const { w, v } = war(9);
  siege.siegeNow(w);
  run(w, 1.1);
  const sg = siege.iceSiege(w);
  assert.ok(sg && sg.phase === 'march');
  assert.equal(sg.lances.length, 1, 'one lance to start with');
  for (const l of sg.lances) {
    assert.equal(l.crew.length, 2);
    for (const id of l.crew) assert.ok(clan.inClan(w, w.dinoById(id)), 'crewed by the clan');
    const dist = Math.hypot(l.sx - v.x, l.sy - v.y);
    assert.ok(dist > siege.STANDOFF * 0.7 && dist < siege.STANDOFF * 1.4, `camp well back from the volcano (${Math.round(dist)})`);
  }
  // the crew haul it: they head for the camp, and the lance comes with them
  const l = sg.lances[0];
  const lead = w.dinoById(l.crew[0]);
  lead.think = 0;
  assert.equal(siege.siegeThink(w, lead), true);
  assert.ok(Math.hypot(lead.tx - l.sx, lead.ty - l.sy) < 5, 'off to the camp');
  // with ice lore 2, two lances
  const { w: w2 } = war(9);
  race.learn(w2, 'yeti', 2);
  siege.siegeNow(w2);
  run(w2, 1.1);
  assert.equal(siege.iceSiege(w2).lances.length, 2);
});

test('a giant icicle spears through the Lava Monsters in its line and freezes them solid', () => {
  const { w, folk } = war();
  const sg = deployed(w);
  const l = sg.lances[0];
  // two of them in a line out from the lance, the rest well away
  const a = Math.atan2(w.volcano.y - l.y, w.volcano.x - l.x);
  const [d1, d2] = folk.filter((d) => !d.lavaKing);
  for (const d of folk) if (d !== d1 && d !== d2) { d.x += 5000; d.y += 3000; }
  d1.x = l.x + Math.cos(a) * 250; d1.y = l.y + Math.sin(a) * 250;
  d2.x = l.x + Math.cos(a) * 330; d2.y = l.y + Math.sin(a) * 330;
  d1.vx = d1.vy = d2.vx = d2.vy = 0;
  const yetiLore = race.lore(w, 'yeti');
  run(w, 6);
  assert.ok(!w.dinos.includes(d1), 'the first speared through: frozen solid');
  assert.ok(!w.dinos.includes(d2), 'and the one behind it');
  assert.ok(race.lore(w, 'yeti') > yetiLore, 'the Yetis learn from it');
  assert.ok(siege.stuckIcicles(w).length >= 1, 'the icicle sticks in the ground');
});

test('fire-hardened Lava Monsters can take an icicle (the arms race goes both ways)', () => {
  const { w, folk } = war();
  race.learn(w, 'lava', 6);
  const sg = deployed(w);
  const l = sg.lances[0];
  const d = folk.find((x) => !x.lavaKing);
  for (const o of folk) if (o !== d) { o.x += 5000; o.y += 3000; }
  d.x = l.x + 250; d.y = l.y; d.vx = d.vy = 0;
  run(w, 3.5);
  assert.ok(w.dinos.includes(d), 'it lives through one');
  assert.ok(d.lavaHeat < 0.7, 'but it\'s badly chilled');
});

test('out of Lava Monsters in reach, the icicles smash the Lava Castle and freeze its throwers', () => {
  const { w, folk } = war();
  const c = kingdom.lavaCastles(w)[0];
  c.prog.fill(1);
  c.built = 1;
  // (all of them off underground: nothing to shoot at but the castle)
  for (const d of folk) d.under = true;
  const sg = deployed(w);
  run(w, 8);
  assert.ok(c.built < 1, `the castle is broken (${c.built.toFixed(3)})`);
  assert.ok([...c.cd.values()].some((v) => v >= 5), 'a thrower frozen');
  assert.ok(sg.lances.length >= 1);
});

test('the Lava Monsters burn a lance they reach; the siege ends and they haul the rest home', () => {
  const { w, folk } = war();
  const sg = deployed(w);
  const l = sg.lances[0];
  for (const d of folk.slice(0, 3)) { d.x = l.x + 20; d.y = l.y; d.under = true; }
  // (they're underground for the shooting, but right up against it)
  for (const d of folk.slice(0, 3)) d.under = false;
  for (const d of folk.slice(3)) { d.x += 5000; d.y += 3000; }
  const hp = l.hp;
  w.elapsed += 1; siege.iceSiegeTick(w, 1);
  assert.ok(l.hp < hp, 'burning');
  run(w, 4);
  assert.ok(!sg.lances.includes(l), 'burnt to slush');
  assert.equal(sg.phase, 'home', 'the siege is beaten off');
});

test('icicles are short range: nothing far off gets shot, so the lances are dragged up close', () => {
  const { w, folk } = war();
  const c = kingdom.lavaCastles(w)[0];
  c.prog.fill(0);
  c.built = 0;
  const sg = deployed(w);
  const l = sg.lances[0];
  // one Lava Monster well out of reach, the rest gone
  const [d] = folk.filter((x) => !x.lavaKing);
  for (const o of folk) if (o !== d) o.under = true;
  const a = Math.atan2(w.volcano.y - l.y, w.volcano.x - l.x);
  d.x = l.x + Math.cos(a) * 650; d.y = l.y + Math.sin(a) * 650; d.vx = d.vy = 0;
  race.learn(w, 'yeti', 6);
  const x0 = l.x, y0 = l.y;
  run(w, 3);
  assert.equal(siege.icicles(w).length, 0, 'no icicle tossed from that far, ice lore or not');
  assert.ok(Math.hypot(l.x - x0, l.y - y0) > 40, 'the crew heave the lance closer');
  assert.ok(siege.LANCE.r <= 400);
});
