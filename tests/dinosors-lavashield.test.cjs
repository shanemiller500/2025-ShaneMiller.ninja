// Lava-stone shields (lavaShield.ts): the Lava Kingdom's spearmen forge shields that turn aside several
// spears, arrows, blocks of ice and icicles before they break.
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
const shield = require(path.join(root, 'lavaShield.ts'));
const war2 = require(path.join(root, 'lavaWar.ts'));
const { hitDino } = require(path.join(root, 'tribe.ts'));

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

const spearmen = (folk) => folk.filter((d) => !d.lavaKing && war2.armOf(d) === 'spear');

test('the kingdom\'s spearmen go to have lava-stone shields made, a couple at a time', () => {
  const { w, folk } = war();
  const sp = spearmen(folk);
  assert.ok(sp.length >= 3, 'enough spearmen');
  const going = sp.filter((d) => shield.shieldThink(w, d));
  assert.equal(going.length, shield.SMITHS, 'only a couple at once');
  // archers + the king don't
  for (const d of folk.filter((x) => !sp.includes(x))) assert.equal(shield.shieldThink(w, d), false);
  // one gets there and works the forge (the lava) a few seconds: a shield
  const d = going[0];
  d.x = d.tx; d.y = d.ty;
  for (let t = 0; t <= shield.FORGE_TIME + 1; t += 0.5) { w.elapsed += 0.5; shield.shieldThink(w, d); d.x = d.tx; d.y = d.ty; }
  assert.equal(d.lavaShield, shield.SHIELD_HITS, 'shielded');
  assert.equal(shield.shieldThink(w, d), false, 'and back to the rest of its day');
  // its place goes to the next one waiting
  const next = sp.find((x) => !going.includes(x));
  assert.equal(shield.shieldThink(w, next), true);
});

test('a shield turns aside several spears and arrows, then breaks; heavy ice costs more', () => {
  const { w, folk } = war();
  const d = spearmen(folk)[0];
  d.lavaShield = shield.SHIELD_HITS;
  const hp = d.health;
  // spears (a blow from one of ours)
  for (let k = 0; k < shield.SHIELD_HITS; k++) {
    hitDino(w, d, 40, d.x + 60, d.y);
    assert.equal(d.health, hp, `spear ${k + 1} turned aside`);
  }
  assert.equal(d.lavaShield, 0, 'broken');
  hitDino(w, d, 40, d.x + 60, d.y);
  assert.ok(d.health < hp, 'the next one gets through');
  // ice arrows
  d.lavaShield = shield.SHIELD_HITS;
  const heat = d.lavaHeat;
  assert.equal(race.iceArrowHit(w, d), true);
  assert.equal(d.lavaHeat, heat, 'the arrow didn\'t cool it');
  assert.equal(d.lavaShield, shield.SHIELD_HITS - 1);
  // a block of ice takes two
  assert.equal(shield.shieldBlock(w, d, 'ice', d.x - 100, d.y), true);
  assert.equal(d.lavaShield, shield.SHIELD_HITS - 3);
  // no shield, no block
  const bare = folk.find((x) => !x.lavaShield && x !== d);
  assert.equal(shield.shieldBlock(w, bare, 'spear', 0, 0), false);
});

test('a giant icicle stops at a shield: the shield-bearer and the one behind it are spared', () => {
  const { w, folk } = war();
  const sg = deployed(w);
  const l = sg.lances[0];
  const a = Math.atan2(w.volcano.y - l.y, w.volcano.x - l.x);
  const front = spearmen(folk)[0];
  const back = folk.find((x) => !x.lavaKing && x !== front);
  for (const d of folk) if (d !== front && d !== back) { d.x += 5000; d.y += 3000; }
  front.x = l.x + Math.cos(a) * 250; front.y = l.y + Math.sin(a) * 250;
  back.x = l.x + Math.cos(a) * 330; back.y = l.y + Math.sin(a) * 330;
  front.vx = front.vy = back.vx = back.vy = 0;
  front.lavaShield = shield.SHIELD_HITS;
  run(w, 6);
  assert.ok(w.dinos.includes(front), 'the shield-bearer stands');
  assert.ok(w.dinos.includes(back), 'and the one behind it');
  assert.ok(front.lavaShield < shield.SHIELD_HITS, 'the shield took it');
  // a second icicle breaks the shield: the next one after that spears through
  run(w, 12);
  assert.equal(front.lavaShield ?? 0, 0, 'shattered');
  assert.ok(!w.dinos.includes(front) || !w.dinos.includes(back), 'then the icicles get through');
});
