// Lava armour (lavaArmor.ts): a Lava Kingdom's people have lava suits + helmets made; they soak up a lot of blows
// before they break, and keep the heat in so the Lava Monsters can stay out in the cold far longer.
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
const { T, TILE } = require('./types.ts');
const lava = require('./lavaFolk.ts');
const kingdom = require('./lavaKingdom.ts');
const shield = require('./lavaShield.ts');
const armor = require('./lavaArmor.ts');

const DT = 1 / 30;
function court() {
  const w = new World(4411, false);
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
const subjects = (w) => w.dinos.filter((d) => lava.isLavaFolk(d) && !d.lavaKing);

test('a kingdom\'s people go and have lava suits + helmets made (the king a suit)', () => {
  const w = court();
  let fitted = null;
  for (let i = 0; i < 90 * 30 && !fitted; i++) {
    w.update(DT);
    w.events.length = 0;
    if (i % 30 === 29) kingdom.lavaKingdomTick(w);
    fitted = subjects(w).find((d) => armor.hasSuit(d) && armor.hasHelm(d)) ?? null;
  }
  assert.ok(fitted, 'one of them is armoured');
  assert.equal(fitted.lavaSuit, armor.SUIT_HP);
  assert.equal(fitted.lavaHelm, armor.HELM_HP);
  const king = w.dinos.find((d) => d.lavaKing);
  assert.ok(armor.hasSuit(king), 'the king wears a suit');
});

test('the armour takes a lot of blows before it breaks: the helmet what comes from above, the suit the rest', () => {
  const w = court();
  const d = subjects(w)[0];
  d.lavaShield = 0;
  d.lavaSuit = armor.SUIT_HP;
  d.lavaHelm = armor.HELM_HP;
  assert.equal(shield.shieldBlock(w, d, 'spear', d.x + 50, d.y), true, 'a spear: stopped');
  assert.equal(d.lavaSuit, armor.SUIT_HP - 1, 'by the suit');
  assert.equal(shield.shieldBlock(w, d, 'arrow', d.x + 50, d.y), true, 'an arrow: stopped');
  assert.equal(d.lavaHelm, armor.HELM_HP - 1, 'by the helmet');
  let blows = 2;
  while (shield.shieldBlock(w, d, 'spear', d.x + 50, d.y)) blows++;
  assert.ok(blows >= armor.SUIT_HP + 3, `it took ${blows} blows before they got through`);
  assert.ok(!armor.hasSuit(d) && !armor.hasHelm(d), 'both broken in the end');
  // a shield still comes first
  d.lavaShield = 2;
  d.lavaSuit = 5;
  shield.shieldBlock(w, d, 'spear', d.x + 50, d.y);
  assert.equal(d.lavaSuit, 5, 'the shield took that one');
});

test('armoured, water, snow + ice cool it less (though a soaking wears the suit)', () => {
  const w = court();
  const [a, b] = subjects(w);
  a.lavaHeat = b.lavaHeat = 1;
  a.lavaSuit = armor.SUIT_HP;
  a.lavaHelm = armor.HELM_HP;
  b.lavaSuit = b.lavaHelm = 0;
  lava.coolLava(w, a, 0.3);
  lava.coolLava(w, b, 0.3);
  assert.ok(1 - a.lavaHeat < (1 - b.lavaHeat) * 0.6, `armoured lost ${(1 - a.lavaHeat).toFixed(2)}, bare ${(1 - b.lavaHeat).toFixed(2)}`);
  assert.ok(a.lavaSuit < armor.SUIT_HP, 'the suit wore a little');
});

test('armoured, it stays out in the snow far longer before it cools', () => {
  const heatAfter = (armoured) => {
    const w = court();
    const m = subjects(w)[0];
    const x = w.volcano.x - 1600;
    const y = w.volcano.y + 900;
    w.terrain.setTile(Math.floor(x / TILE), Math.floor(y / TILE), T.Snow);
    w.nav.sync(w);
    m.lavaHeat = 1;
    m.lavaSuit = armoured ? 1e6 : 0;
    m.lavaHelm = armoured ? 1e6 : 0;
    for (let k = 0; k < 10 * 30; k++) {
      m.x = x;
      m.y = y;
      m.vx = m.vy = 0;
      w.update(DT);
      w.events.length = 0;
    }
    return m.lavaHeat;
  };
  const on = heatAfter(true);
  const off = heatAfter(false);
  assert.ok(1 - on < (1 - off) * 0.5, `armoured lost ${(1 - on).toFixed(3)}, bare ${(1 - off).toFixed(3)}`);
});
