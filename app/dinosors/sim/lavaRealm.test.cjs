// Inside the Lava Kingdom (lavaRealm.ts): the subjects build a realm of lava + fire inside the castle ring,
// and it does things: the fire fountain warms + heals them, the Royal Way's pillars set foes alight.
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
const lava = require('./lavaFolk.ts');
const kingdom = require('./lavaKingdom.ts');
const realm = require('./lavaRealm.ts');

const DT = 1 / 30;
/** A kingdom of 8 round the first volcano. */
function realmWorld() {
  const w = new World(4411, false);
  w.dinos.length = 0;
  w.weather.auto = false;
  w.weather.rain = 0;
  w.time = 12;
  w.timePaused = true;
  const v = w.volcano;
  for (let k = 0; k < 8; k++) lava.spawnLavaFolk(w, v.x - 160 + (k % 4) * 80, v.y + 260 + Math.floor(k / 4) * 50);
  w.update(DT);
  kingdom.lavaKingdomTick(w);
  return w;
}
// (a bare test world doesn't run the volcano's once-a-second tick: the kingdom's is ticked here)
const run = (w, s) => { for (let i = 0; i < Math.round(s / DT); i++) { w.update(DT); w.events.length = 0; if (i % 30 === 0) kingdom.lavaKingdomTick(w); } };

test('a kingdom plans its realm inside the walls: a forge, a fire fountain, fire pillars, a garden, a temple, a statue', () => {
  const w = realmWorld();
  const r = realm.lavaRealms(w)[0];
  assert.ok(r, 'a realm');
  const kinds = new Set(r.pieces.map((p) => p.kind));
  for (const k of ['forge', 'fountain', 'pillar', 'garden', 'temple', 'statue']) assert.ok(kinds.has(k), `a ${k} (${[...kinds]})`);
  for (const p of r.pieces) assert.ok(!lava.onCone(w, p.x, p.y), `${p.kind} off the cone`);
});

test('the subjects build it, and the progress is saved', () => {
  const w = realmWorld();
  const r = realm.lavaRealms(w)[0];
  run(w, 90);
  assert.ok(r.done > 0, `building (${r.done.toFixed(3)})`);
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  kingdom.lavaKingdomTick(loaded);
  const r2 = realm.lavaRealms(loaded)[0];
  // (the tick after loading builds a little more)
  assert.ok(r2 && r2.done >= r.done - 0.002 && r2.done < r.done + 0.05, `saved (${r2 && r2.done} vs ${r.done})`);
});

test('finished: the fire fountain warms + heals them, and the Royal Way sets foes alight', () => {
  const w = realmWorld();
  const r = realm.lavaRealms(w)[0];
  r.done = r.total;
  const f = r.pieces.find((p) => p.kind === 'fountain');
  const d = w.dinos.find((x) => lava.isLavaFolk(x) && !x.lavaKing);
  d.x = f.x + 40;
  d.y = f.y + 20;
  d.lavaHeat = 0.45;
  d.health = 0.5;
  kingdom.lavaKingdomTick(w);
  assert.ok(d.lavaHeat > 0.45 && d.health > 0.5, 'warmed + healed');
  const p = r.pieces.find((x) => x.kind === 'pillar');
  const h = addHuman(w, p.x + 10, p.y + 6, false);
  kingdom.lavaKingdomTick(w);
  assert.ok((h.aflame ?? 0) > 0, 'set alight');
});

test('they keep building: more wonders wherever there is room, then round after round making it all grander', () => {
  const w = realmWorld();
  const r = realm.lavaRealms(w)[0];
  const kinds = new Set(r.pieces.map((p) => p.kind));
  for (const k of ['lavafall', 'spire', 'firewheel', 'cauldron', 'trophy']) assert.ok(kinds.has(k), `a ${k} too`);
  const ups = r.pieces.filter((p) => p.kind === 'upgrade');
  assert.ok(ups.length >= 10, `upgrades queued (${ups.length})`);
  const fi = r.pieces.findIndex((p) => p.kind === 'forge');
  r.done = ups[0].start;
  assert.equal(realm.realmLevel(r, fi), 1);
  r.done = r.total;
  assert.equal(realm.realmLevel(r, fi), 1 + realm.UPGRADES, 'grandest at the end');
});

test('the Yeti trophy terrifies Yetis', () => {
  const w = realmWorld();
  const r = realm.lavaRealms(w)[0];
  r.done = r.total;
  const tr = r.pieces.find((p) => p.kind === 'trophy');
  const { addDino } = require('./dinos.ts');
  const y = addDino(w, 'yeti', tr.x + 120, tr.y + 20, { growth: 1 });
  y.fear = 0;
  kingdom.lavaKingdomTick(w);
  assert.equal(y.fear, 1);
});

test('give the Yetis a chance: the castle throwers only lob at a Yeti truly in range (no far shots)', () => {
  const w = realmWorld();
  const { addDino } = require('./dinos.ts');
  const x = w.volcano.x + 300, y = w.volcano.y + 300;
  for (const d of w.dinos) d.x += 5000;
  const yeti = addDino(w, 'yeti', x + kingdom.THROWER_R * 1.3, y, { growth: 1 });
  assert.equal(lava.lavaLob(w, x, y, kingdom.THROWER_Z, kingdom.THROWER_R), null, 'out of range: no shot');
  yeti.x = x + kingdom.THROWER_R * 0.8;
  assert.ok(lava.lavaLob(w, x, y, kingdom.THROWER_Z, kingdom.THROWER_R), 'in range: a shot');
});
