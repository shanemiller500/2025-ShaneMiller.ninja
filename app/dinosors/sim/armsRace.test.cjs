// Fire and Ice (armsRace.ts): the Yetis and the Lava Monsters keep learning from each other, forever.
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
const { T, TILE } = require('./types.ts');
const lava = require('./lavaFolk.ts');
const king = require('./lavaKingdom.ts');
const war = require('./lavaWar.ts');
const race = require('./armsRace.ts');

function quiet() {
  const w = new World(4411, false);
  w.dinos.length = 0;
  w.weather.auto = false;
  w.weather.rain = 0;
  w.time = 12;
  w.timePaused = true;
  const cx = Math.floor(w.volcano.x / TILE) + 12, cy = Math.floor(w.volcano.y / TILE) + 4;
  for (let y = cy - 10; y <= cy + 10; y++) for (let x = cx - 14; x <= cx + 14; x++) if (w.terrain.inBounds(x, y)) w.terrain.setTile(x, y, T.Dirt);
  w.nav.sync(w);
  return { w, cx, cy };
}

test('both sides learn just from the other being about, and the lore is saved', () => {
  const { w, cx, cy } = quiet();
  lava.spawnLavaFolk(w, cx * TILE, cy * TILE);
  addDino(w, 'yeti', cx * TILE + 600, cy * TILE, { growth: 1 });
  assert.equal(race.lore(w, 'yeti'), 0);
  for (let s = 0; s < 100; s++) race.armsRaceTick(w);
  assert.ok(Math.abs(race.lore(w, 'yeti') - race.WATCH * 100) < 1e-9);
  assert.ok(Math.abs(race.lore(w, 'lava') - race.WATCH * 100) < 1e-9);
  // nobody to learn from: no lore
  const { w: w2 } = quiet();
  lava.spawnLavaFolk(w2, 100, 100);
  for (let s = 0; s < 10; s++) race.armsRaceTick(w2);
  assert.equal(race.lore(w2, 'yeti'), 0);
  // saved: a world with the flags has it back
  race.learn(w, 'yeti', 2.5);
  const { w: w3 } = quiet();
  w.flags.forEach((f) => { if (f.startsWith('armsRace:')) w3.flags.add(f); });
  assert.ok(Math.abs(race.lore(w3, 'yeti') - race.lore(w, 'yeti')) < 0.002);
  assert.equal(race.level(w3, 'yeti'), 2);
});

test('everyone evolves non-stop: weapons keep getting better at every level (a little slower each time)', () => {
  const { w } = quiet();
  const at = (n) => { const { w: x } = quiet(); race.learn(x, 'lava', n); return race.might(x, 'lava'); };
  assert.equal(race.might(w, 'lava'), 1);
  const m = [0, 1, 2, 3, 10, 50, 200].map(at);
  for (let i = 1; i < m.length; i++) assert.ok(m[i] > m[i - 1], `level up = better (${m.join(', ')})`);
  assert.ok(m[2] - m[1] < m[1] - m[0], 'a little slower each level');
});

test('each level teaches them something: ice arrows, the heat-march, siege; fire bows, hardening, rocket throwers', () => {
  const { w } = quiet();
  assert.equal(race.iceArrows(w), false);
  assert.equal(race.heatMarch(w), false);
  assert.equal(race.siege(w), false);
  race.learn(w, 'yeti', 1);
  assert.equal(race.iceArrows(w), true);
  assert.equal(race.heatMarch(w), true);
  assert.equal(race.siege(w), false);
  race.learn(w, 'yeti', 1);
  assert.equal(race.siege(w), true);
  assert.equal(race.bowReach(w), 1);
  race.learn(w, 'lava', 1);
  // (never further: everyone shoots the same standard range, ranges.ts)
  assert.equal(race.bowReach(w), 1, 'fire bows: hotter, not further');
  assert.equal(race.throwerReload(w), 1);
  race.learn(w, 'lava', 2);
  assert.ok(race.throwerReload(w) < 1 && race.throwerReach(w) === 1, 'rocket throwers: faster, not further');
  // a toast for each new level
  const said = w.events.filter((e) => e.type === 'toast').map((e) => e.text);
  for (const what of ['ICE ARROWS', 'SIEGE', 'FIRE BOWS', 'FIRE-HARDENED', 'ROCKET THROWERS']) assert.ok(said.some((t) => t.includes(what)), what);
});

test('ice arrows cool a Lava Monster (more with ice lore, less once they\'re fire-hardened)', () => {
  const { w, cx, cy } = quiet();
  const d = lava.spawnLavaFolk(w, cx * TILE, cy * TILE);
  w.update(1 / 30);
  d.lavaHeat = 1;
  assert.equal(race.iceArrowHit(w, d), true);
  const base = 1 - d.lavaHeat;
  assert.ok(Math.abs(base - race.ICE_ARROW) < 1e-9);
  assert.ok(race.lore(w, 'lava') > 0, 'and they learn from it');
  race.learn(w, 'yeti', 3);
  d.lavaHeat = 1;
  race.iceArrowHit(w, d);
  const strong = 1 - d.lavaHeat;
  assert.ok(strong > base * 1.4, `ice lore: ${base} → ${strong}`);
  race.learn(w, 'lava', 3);
  d.lavaHeat = 1;
  race.iceArrowHit(w, d);
  assert.ok(1 - d.lavaHeat < strong, 'fire-hardened');
  // something else entirely: not handled
  const t = addDino(w, 'trike', d.x + 100, d.y, { growth: 1 });
  assert.equal(race.iceArrowHit(w, t), false);
});

test('the Lava Monsters\' fire burns a Yeti harder with fire lore, and less once it has frost armour; each burn teaches the Yetis', () => {
  const hurtAt = (lavaLore, yetiLore) => {
    const { w, cx, cy } = quiet();
    let d = lava.spawnLavaFolk(w, cx * TILE, cy * TILE);
    while (war.armOf(d) !== 'spear') d = lava.spawnLavaFolk(w, cx * TILE, cy * TILE);
    const y = addDino(w, 'yeti', d.x + 40, d.y, { growth: 1 });
    w.update(1 / 30);
    d.x = cx * TILE; d.y = cy * TILE; y.x = d.x + 40; y.y = d.y; y.health = 1;
    race.learn(w, 'lava', lavaLore);
    race.learn(w, 'yeti', yetiLore);
    const before = race.lore(w, 'yeti');
    war.lavaWarThink(w, d);
    war.lavaWarAct(w, d, 1 / 30);
    assert.ok(race.lore(w, 'yeti') > before, 'the Yetis learn from the burn');
    return 1 - y.health;
  };
  const base = hurtAt(0, 0);
  assert.ok(Math.abs(base - war.LAVA_SPEAR.hurt) < 1e-9);
  const hot = hurtAt(4, 0);
  assert.ok(hot > base * 1.4, `fire lore: ${base} → ${hot}`);
  assert.ok(hurtAt(4, 4) < hot, 'frost armour');
});

test('a fall teaches both sides (the losers more)', () => {
  const { w, cx, cy } = quiet();
  const d = lava.spawnLavaFolk(w, cx * TILE, cy * TILE);
  addDino(w, 'yeti', d.x + 200, d.y, { growth: 1 });
  w.update(1 / 30);
  lava.coolLava(w, d, 5);
  assert.ok(Math.abs(race.lore(w, 'yeti') - race.LESSON.win) < 0.05);
  assert.ok(race.lore(w, 'lava') >= race.LESSON.loss);
  assert.ok(race.lore(w, 'lava') > race.lore(w, 'yeti') - 0.05, 'losing teaches more');
});

test('siege: Yeti ice knocks the Lava Castle down and freezes its throwers; the builders put it back up', () => {
  const { w, cx, cy } = quiet();
  const folk = [];
  for (let k = 0; k < 9; k++) folk.push(lava.spawnLavaFolk(w, cx * TILE - 60 + (k % 4) * 40, cy * TILE + Math.floor(k / 4) * 40));
  w.update(1 / 30);
  king.lavaKingdomTick(w);
  const c = king.lavaCastles(w)[0];
  c.prog.fill(1);
  c.built = 1;
  const i = c.pieces.findIndex((p) => p.kind === 'tower');
  const t = c.pieces[i];
  assert.ok(king.frostCastle(w, t.x, t.y, 40, 0.3, race.FREEZE) >= 1);
  assert.ok(c.prog[i] < 1 && c.built < 1, 'knocked down a bit');
  assert.ok(c.cd.get(i) >= race.FREEZE - 1, 'its thrower is frozen');
  // its lava thrower won't throw while it's not whole
  assert.ok(king.pieceBuilt(c, i) < 1);
  // and it's back on the builders' list
  assert.ok(king.openSites(c).includes(i), 'to be rebuilt');
});
