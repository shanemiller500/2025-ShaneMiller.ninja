// The hidden volcano under the great Eye tower (eyeVolcano.ts) + the lava river network (volcanoField.ts): tap the
// tower three times and it erupts (a show: nothing is hurt), the Lava Monsters party round it; the lone
// volcanoes' streams wind down to join the great river; dippers spread out along the rivers.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { TERRAIN_GEN } = require('./terrain.ts');
const lava = require('./lavaFolk.ts');
const king = require('./lavaKingdom.ts');
const eyeMod = require('./lavaEye.ts');
const seatMod = require('./kingdomSeat.ts');
const hidden = require('./eyeVolcano.ts');
const field = require('./volcanoField.ts');

function seatKingdom() {
  const w = new World(4411, false);
  w.dinos.length = 0;
  w.weather.auto = false; w.time = 12; w.timePaused = true;
  const s = seatMod.kingdomSeat(w, 1);
  const folk = [];
  for (let k = 0; k < 10; k++) folk.push(lava.spawnLavaFolk(w, s.x - 160 + (k % 5) * 70, s.y + 600 + Math.floor(k / 5) * 40));
  w.update(1 / 30);
  king.lavaKingdomTick(w);
  const eye = eyeMod.lavaEyes(w).find((e) => e.vi === 1);
  eye.built = 1;
  return { w, s, folk, eye };
}

test('the hidden volcano: two taps rumble, the third sets it off; only the tower answers a tap', () => {
  const { w, s } = seatKingdom();
  assert.equal(hidden.tapEyeVolcano(w, s.x + 2000, s.y), false, 'a tap far off is not the tower');
  assert.equal(hidden.eyeVolcanoPhase(w, 1).erupt, 0, 'quiet to begin with: nothing to see');
  assert.equal(hidden.tapEyeVolcano(w, s.x, s.y - 300), true);
  assert.ok(hidden.eyeVolcanoPhase(w, 1).rumble > 0, 'it rumbles');
  assert.equal(hidden.eyeVolcanoPhase(w, 1).erupt, 0);
  w.elapsed += 1;
  hidden.tapEyeVolcano(w, s.x, s.y - 300);
  assert.equal(hidden.eyeVolcanoPhase(w, 1).erupt, 0, 'not yet after two');
  w.elapsed += 1;
  hidden.tapEyeVolcano(w, s.x, s.y - 300);
  assert.ok(hidden.eyeVolcanoPhase(w, 1).erupt > 0.9, 'the third tap: it blows');
  w.elapsed += hidden.ERUPT_S + 1;
  assert.equal(hidden.eyeVolcanoPhase(w, 1).erupt, 0, 'and dies down again');
});

test('taps too far apart start over', () => {
  const { w, s } = seatKingdom();
  for (let k = 0; k < 3; k++) {
    hidden.tapEyeVolcano(w, s.x, s.y - 200);
    w.elapsed += hidden.TAP_WAIT + 1;
  }
  assert.equal(hidden.eyeVolcanoPhase(w, 1).erupt, 0);
});

test('it is only a show: the lava rain hurts nobody, and the Lava Monsters come to party + charge up', () => {
  const { w, s, folk } = seatKingdom();
  const heat = Array.from(w.lava.heat).reduce((a, b) => a + b, 0);
  for (const d of folk) d.lavaCharge = 0;
  for (let k = 0; k < 3; k++) hidden.tapEyeVolcano(w, s.x, s.y - 300);
  assert.ok(hidden.eyeVolcanoPhase(w, 1).party);
  // walk them over (they're slow): put them near, then let them find their spots + dance
  for (const d of folk) { d.x = s.x + (d.id % 2 ? -700 : 700); d.y = s.y + 200; }
  for (let k = 0; k < 30 * 25; k++) w.update(1 / 30);
  const dancing = folk.filter((d) => !d.lavaKing && d.lavaJoy > 0);
  assert.ok(dancing.length >= 5, `they dance (${dancing.length})`);
  assert.ok(folk.some((d) => (d.lavaCharge ?? 0) > 0.5), 'and charge up');
  const lavaBalls = Array.from(w.lava.heat).reduce((a, b) => a + b, 0);
  assert.ok(lavaBalls <= heat + 40, 'no lava laid on the ground by the show');
});

test('the lone volcanoes\' streams wind down to join the great river (one network)', () => {
  let joined = 0, lones = 0;
  for (const seed of [4411, 21, 7]) {
    const w = new World(seed, true, TERRAIN_GEN);
    const net = new Set();
    for (const r of field.greatRivers(w)) r.tiles.forEach((i) => net.add(i));
    const ls = field.fieldCones(w).filter((c) => c.lone);
    const mine = new Map();
    for (const c of ls) c.river.slice(0, -1).forEach((i) => mine.set(i, c));
    for (const c of ls) {
      lones++;
      const end = c.river[c.river.length - 1];
      if (net.has(end) || (mine.has(end) && mine.get(end) !== c)) joined++;
    }
  }
  assert.ok(joined >= lones * 0.75, `most streams join (${joined}/${lones})`);
});

test('dippers spread out along the rivers rather than all crowding one bend', () => {
  const w = new World(4411, true, TERRAIN_GEN);
  const [gr] = field.greatRivers(w);
  const mid = gr.center[gr.center.length >> 1];
  const { MAP_W, TILE } = require('./types.ts');
  const x = ((mid % MAP_W) + 0.5) * TILE, y = (Math.floor(mid / MAP_W) + 0.5) * TILE;
  field.volcanoFieldTick(w, 1);
  const taken = [];
  for (let id = 1; id <= 8; id++) {
    const at = field.riverSpotFor(w, x, y, 1100, id, taken);
    assert.ok(at, 'a spot');
    taken.push(at);
  }
  const keys = new Set(taken.map((p) => `${p.x},${p.y}`));
  assert.equal(keys.size, 8, 'each its own spot');
});
