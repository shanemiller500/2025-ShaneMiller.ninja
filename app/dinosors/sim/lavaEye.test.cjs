// The Eye of the Volcano (lavaEye.ts): a Lava Kingdom raises a burning eye on its volcano; it looks about, and
// eruptions shoot straight up through it and rain lava down (the Lava Monsters love it).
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
const { addHuman } = require('./humans.ts');
const { T, TILE } = require('./types.ts');
const lava = require('./lavaFolk.ts');
const king = require('./lavaKingdom.ts');
const eyeMod = require('./lavaEye.ts');

function kingdom(n = 10) {
  const w = new World(4411, false);
  w.dinos.length = 0;
  w.weather.auto = false;
  w.weather.rain = 0;
  w.time = 12;
  w.timePaused = true;
  const v = w.volcano;
  const cx = Math.floor(v.x / TILE), cy = Math.floor(v.y / TILE) + 6;
  for (let y = cy - 3; y <= cy + 6; y++) for (let x = cx - 8; x <= cx + 8; x++) if (w.terrain.inBounds(x, y)) w.terrain.setTile(x, y, T.Dirt);
  w.nav.sync(w);
  const folk = [];
  for (let k = 0; k < n; k++) folk.push(lava.spawnLavaFolk(w, v.x - 160 + (k % 5) * 70, v.y + 200 + Math.floor(k / 5) * 40));
  w.update(1 / 30);
  king.lavaKingdomTick(w);
  const eye = eyeMod.lavaEyes(w).find((e) => e.vi === 0);
  return { w, v, folk, eye };
}
const finish = (w, eye) => { eye.built = 1; king.lavaKingdomTick(w); };

test('a kingdom raises the Eye, two builders at a time (never the whole kingdom), and it\'s saved', () => {
  const { w, folk, eye } = kingdom();
  assert.ok(eye, 'an Eye for the kingdom');
  assert.equal(eye.built, 0);
  const subs = folk.filter((d) => !d.lavaKing);
  const builders = subs.filter((d) => eyeMod.eyeThink(w, d));
  assert.equal(builders.length, eyeMod.EYE_CREW, `${builders.length} on it`);
  assert.notEqual(`${builders[0].tx},${builders[0].ty}`, `${builders[1].tx},${builders[1].ty}`, 'each its own spot');
  const k = folk.find((d) => d.lavaKing);
  assert.equal(eyeMod.eyeThink(w, k), false, 'not the king');
  for (const d of builders) {
    d.x = d.tx;
    d.y = d.ty;
  }
  king.lavaKingdomTick(w);
  assert.ok(Math.abs(eye.built - eyeMod.EYE_RATE * 2) < 1e-9, `built ${eye.built}`);
  assert.ok([...w.flags].some((f) => f.startsWith('lavaEye:0:')), 'saved');
});

test('the finished Eye looks round, stares at what it sees and sends a few subjects after it', () => {
  const { w, v, eye } = kingdom();
  finish(w, eye);
  // nothing about: it sweeps
  const a0 = eye.look;
  w.elapsed += 3;
  king.lavaKingdomTick(w);
  assert.notEqual(eye.look, a0, 'it looks about');
  // one of ours, off to the east: it looks right at them
  const h = addHuman(w, v.x + 700, v.y + 60, false, { role: 'guard' });
  w.elapsed += 10;
  king.lavaKingdomTick(w);
  assert.ok(Math.abs(eye.look - Math.atan2(h.y - v.y, h.x - v.x)) < 1e-9, 'staring at them');
  const sent = w.dinos.filter((d) => lava.isLavaFolk(d) && d.targetId === h.id);
  assert.ok(sent.length >= 1 && sent.length <= eyeMod.EYE_SENDS, `${sent.length} sent (a few, not all)`);
});

test('erupting: straight up through the Eye, lava rains down all round, and they love it', () => {
  const { w, v, folk, eye } = kingdom();
  finish(w, eye);
  for (const d of folk) {
    d.lavaJoy = 0;
    d.lavaHeat = 0.6;
  }
  const before = lava.lavaBalls(w).length;
  v.phase = 'erupt';
  king.lavaKingdomTick(w);
  assert.equal(eye.erupting, true);
  const rain = lava.lavaBalls(w).slice(before);
  assert.equal(rain.length, eyeMod.RAIN_RATE, 'lava drops');
  for (const b of rain) {
    assert.ok(b.z > 300, 'falling from high up');
    assert.ok(Math.hypot(b.x - v.x, b.y - v.y - 120) < eyeMod.RAIN_R + 5, 'round the volcano');
  }
  assert.ok(folk.every((d) => d.lavaJoy > 0 && d.lavaHeat > 0.6), 'dancing in it, and it warms them');
  // it comes down
  for (let i = 0; i < 90; i++) lava.lavaBallsTick(w, 1 / 30);
  assert.ok(lava.lavaBalls(w).length < before + rain.length, 'landed');
});

test('no kingdom, no Eye: it goes dark and there\'s no lava rain', () => {
  const { w, v, folk, eye } = kingdom(7);
  finish(w, eye);
  for (const d of folk.slice(0, 4)) lava.coolLava(w, d, 5);
  king.lavaKingdomTick(w);
  assert.equal(eye.lit, false);
  assert.equal(eyeMod.eyeOn(w, 0), null);
  const before = lava.lavaBalls(w).length;
  v.phase = 'erupt';
  king.lavaKingdomTick(w);
  assert.equal(lava.lavaBalls(w).length, before);
});

test('a kingdom out at its own seat raises its great tower THERE: the builders are counted where they stand, the gate + throne at its foot', () => {
  const seatMod = require('./kingdomSeat.ts');
  const home = require('./lavaHome.ts');
  const w = new BaseWorld(4411, false);
  w.dinos.length = 0;
  w.weather.auto = false; w.time = 12; w.timePaused = true;
  const s = seatMod.kingdomSeat(w, 1);
  assert.ok(seatMod.kingdomMoved(w, 1), 'the far east kingdom stands away from its volcano');
  const folk = [];
  for (let k = 0; k < 10; k++) folk.push(lava.spawnLavaFolk(w, s.x - 160 + (k % 5) * 70, s.y + 200 + Math.floor(k / 5) * 40));
  w.update(1 / 30);
  king.lavaKingdomTick(w);
  const eye = eyeMod.lavaEyes(w).find((e) => e.vi === 1);
  assert.ok(eye && eye.lit, 'an Eye for the kingdom');
  const builders = folk.filter((d) => !d.lavaKing && eyeMod.eyeThink(w, d));
  assert.equal(builders.length, eyeMod.EYE_CREW);
  for (const d of builders) {
    assert.ok(Math.hypot(d.tx - s.x, d.ty - s.y) < 300, 'sent to work at the seat, not the volcano');
    d.x = d.tx; d.y = d.ty;
  }
  const was = eye.built;
  for (let k = 0; k < 5; k++) { w.elapsed += 1; for (const d of builders) eyeMod.eyeThink(w, d); king.lavaKingdomTick(w); }
  assert.ok(eye.built > was, `it rises (${was} -> ${eye.built.toFixed(3)})`);
  eye.built = 1;
  const gate = home.fortressGate(w, 1);
  assert.ok(gate && Math.hypot(gate.x - s.x, gate.y - s.y) < 300, 'the fortress gate (their home) is at the tower\'s foot');
});
