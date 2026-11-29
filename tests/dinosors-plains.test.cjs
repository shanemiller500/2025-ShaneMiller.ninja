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
const root = path.join(__dirname, '..', 'app', 'dinosors');
const { World } = require(path.join(root, 'sim', 'world.ts'));
const ter = require(path.join(root, 'sim', 'terrain.ts'));
const ml = require(path.join(root, 'sim', 'mountainLife.ts'));
const ph = require(path.join(root, 'sim', 'plainsHerds.ts'));
const { addDino } = require(path.join(root, 'sim', 'dinos.ts'));
const { MAP_W, TILE } = require(path.join(root, 'sim', 'types.ts'));

const DT = 1 / 30;
const far = (w, p) => Math.hypot(p.x - w.camp.x, p.y - w.camp.y);
const herdOf = (w, h) => w.dinos.filter((d) => d.herd === h.id && d.species === h.kind);

test('buffalo + deer have migration routes spread across the lands, clear of camp and of the wolf dens', () => {
  for (const seed of [12345, 777]) {
    const w = new World(seed, false, 5);
    w.nav.sync(w);
    const dens = ter.RANGES.map((_, k) => ml.wolfDen(w, k)).filter(Boolean);
    for (const kind of ['buffalo', 'deer']) {
      const { stops } = ph.routeOf(w, kind);
      assert.ok(stops.length >= 4, `${seed} ${kind}: ${stops.length} stops`);
      const xs = stops.map((s) => s.x);
      assert.ok(Math.max(...xs) - Math.min(...xs) > 150 * TILE, `${kind}: the route spans the lands`);
      for (const s of stops) {
        assert.ok(far(w, s) >= 1100, `${kind}: a stop by the camp`);
        assert.ok(dens.every((d) => Math.hypot(d.x - s.x, d.y - s.y) >= 750), `${kind}: a stop by a wolf den`);
        assert.equal(w.terrain.range[Math.floor(s.y / TILE) * MAP_W + Math.floor(s.x / TILE)], 0, `${kind}: a stop up on a range`);
      }
      assert.deepEqual(ph.routeOf(w, kind), ph.routeOf(new World(seed, false, 5), kind), 'always the same for a world');
    }
  }
});

test('a herd grazes at its stop, then the whole herd sets off for the next and walks there', () => {
  const w = new World(12345, false, 5);
  w.nav.sync(w);
  const kids = w.plains.arrive(w, 'buffalo', 1);
  assert.ok(kids.length >= 6, `a herd turned up (${kids.length})`);
  const h = w.plains.herds[0];
  assert.equal(h.kind, 'buffalo');
  assert.ok(kids.every((d) => d.herd === h.id), 'one herd');
  const before = h.idx;
  // grazing time's up
  h.stay = 1;
  w.plains['tickHerd'](w, h);
  assert.notEqual(h.idx, before, 'on to the next stop');
  assert.equal(h.stay, 0, 'walking');
  const stop = ph.routeOf(w, 'buffalo').stops[h.idx];
  w.plains['tickHerd'](w, h);
  assert.ok(herdOf(w, h).every((d) => d.homeX === stop.x && d.homeY === stop.y), 'the new stop is home');
  const moving = herdOf(w, h).filter((d) => d.state === 'wander');
  assert.ok(moving.length >= kids.length - 2, 'the herd turned to go');
  const d0 = Math.hypot(moving[0].x - stop.x, moving[0].y - stop.y);
  assert.ok(moving.every((d) => Math.hypot(d.tx - stop.x, d.ty - stop.y) < Math.hypot(d.x - stop.x, d.y - stop.y) + 4 * TILE), 'each heads down the way');
  // walk it for a while: it gets closer, and the usual brain keeps it going
  for (let t = 0; t < 90; t += DT) { w.update(DT); w.events.length = 0; if (Math.round(t * 30) % 150 === 0) w.plains['tickHerd'](w, h); }
  const m = herdOf(w, h);
  const cx = m.reduce((a, d) => a + d.x, 0) / m.length, cy = m.reduce((a, d) => a + d.y, 0) / m.length;
  assert.ok(Math.hypot(cx - stop.x, cy - stop.y) < d0 - 400, `the herd moved on toward the stop (${Math.round(d0)} -> ${Math.round(Math.hypot(cx - stop.x, cy - stop.y))})`);
  // it turns back at the end of the route
  h.idx = ph.routeOf(w, 'buffalo').stops.length - 1; h.dir = 1; h.stay = 1;
  w.plains['tickHerd'](w, h);
  assert.equal(h.dir, -1);
  assert.equal(h.idx, ph.routeOf(w, 'buffalo').stops.length - 2);
});

test('the herds come in by themselves in a real game, and are saved + loaded', () => {
  const w = new World(777, true, 5);
  for (let t = 0; t < 100; t += DT) { w.update(DT); w.events.length = 0; }
  assert.ok(w.plains.seeded);
  for (const kind of ['buffalo', 'deer']) assert.ok(w.plains.herds.some((h) => h.kind === kind && herdOf(w, h).length >= 3), `${kind} herds`);
  const back = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(back.plains.herds.length, w.plains.herds.length);
  for (const h of back.plains.herds) {
    const was = w.plains.herds.find((o) => o.id === h.id);
    assert.ok(was && was.idx === h.idx && was.kind === h.kind);
    assert.ok(back.dinos.some((d) => back.plains.herdOf(d) === h), 'its animals still know their herd');
  }
  // a bare test world gets none
  const bare = new World(777, false, 5);
  for (let t = 0; t < 100; t += DT) bare.update(DT);
  assert.equal(bare.dinos.filter(ph.isPlainsHerd).length, 0);
});

test('a herd sticks together: a stray hurries back in, and the hunters go for the one that lagged behind', () => {
  const w = new World(12345, false, 5);
  w.nav.sync(w);
  const herd = w.plains.arrive(w, 'buffalo', 1);
  const h = w.plains.herds[0];
  h.stay = 200;
  const c = { x: herd[0].x, y: herd[0].y };
  herd.forEach((d, i) => { d.growth = 1; d.x = c.x + (i % 3) * 24; d.y = c.y + Math.floor(i / 3) * 20; d.state = 'idle'; d.hunger = 0.3; d.thirst = 0.2; });
  // one has wandered off grazing
  const stray = herd[herd.length - 1];
  stray.x = c.x + 520; stray.y = c.y + 40;
  w.update(DT);
  stray.state = 'idle';
  assert.equal(ph.plainsThink(w, stray), true, 'it noticed');
  assert.equal(stray.state, 'wander');
  const m = w.herdCenters.get(h.id);
  assert.ok(Math.hypot(stray.tx - m.x, stray.ty - m.y) < 80, 'back to the herd');
  assert.ok(stray.hurry, 'in a hurry');
  // its grazing keeps close round the herd
  for (let i = 0; i < 20; i++) {
    const p = ph.plainsWander(w, herd[0]);
    assert.ok(Math.hypot(p.x - m.x, p.y - m.y) < 260, 'grazing in the bunch');
  }
  // a hungry allosaurus between the herd and the stray picks the stray, though the herd is no further off
  stray.state = 'idle'; stray.hurry = false;
  const allo = addDino(w, 'allo', (c.x + stray.x) / 2, c.y + 20, { growth: 1, hunger: 0.9 });
  w.update(DT);
  const { thinkDino } = require(path.join(root, 'sim', 'behavior.ts'));
  let picked = 0;
  for (let i = 0; i < 12 && !picked; i++) {
    allo.state = 'idle'; allo.targetId = 0; allo.think = 0; allo.hunger = 0.9;
    thinkDino(w, allo);
    if (allo.targetId) picked = allo.targetId;
  }
  assert.equal(picked, stray.id, 'the straggler is the one that gets hunted');
});

test('every range has a wolf den by its farthest pass, well away from camp', () => {
  const w = new World(12345, false, 5);
  w.nav.sync(w);
  for (let k = 0; k < ter.RANGES.length; k++) {
    const den = ml.wolfDen(w, k);
    assert.ok(den, `${ter.RANGES[k].name}: a den`);
    assert.ok(far(w, den) >= 1400, 'not by the camp');
    assert.equal(w.terrain.range[Math.floor(den.y / TILE) * MAP_W + Math.floor(den.x / TILE)], k + 1, 'up on its range');
    const nearPass = ter.RANGES[k].passes.some((p) => {
      const [a, b] = [p.pts[0], p.pts[p.pts.length - 1]];
      return Math.hypot(den.x - ((a[0] + b[0]) / 2) * TILE, den.y - ((a[1] + b[1]) / 2) * TILE) < 10 * TILE;
    });
    assert.ok(nearPass, 'by a pass');
    const pack = w.mountainLife.arrive(w, k, 'wolf', 4);
    assert.ok(pack.length >= 3, 'a pack moves in');
    assert.ok(pack.every((d) => d.herd && d.herd === pack[0].herd), 'one pack');
  }
});

test('a wolf pack sees an outsider off its ground together, and is stronger together', () => {
  const w = new World(12345, false, 5);
  w.nav.sync(w);
  const k = 1;
  const den = ml.wolfDen(w, k);
  const pack = w.mountainLife.arrive(w, k, 'wolf', 4);
  for (const d of pack) { d.x = den.x + (d.id % 3) * 20; d.y = den.y; d.state = 'idle'; d.hunger = 0.2; }
  // a trike walks over the pass: too big for one wolf to eat, not too big for the pack to see off
  const trike = addDino(w, 'trike', den.x + 6 * TILE, den.y, { growth: 1 });
  trike.state = 'wander';
  w.update(DT);
  pack[0].state = 'idle';
  pack[0].stateT = 5;
  const decided = ml.mountainThink(w, pack[0]);
  assert.ok(decided, 'the wolf saw it');
  assert.equal(pack[0].state, 'chase');
  assert.equal(pack[0].targetId, trike.id);
  const chasing = pack.filter((d) => d.state === 'chase' && d.targetId === trike.id);
  assert.ok(chasing.length >= 3, `the pack came running (${chasing.length})`);
  // alone a wolf is a wolf; with its pack at its side in the fight it's far stronger
  const alone = addDino(w, 'wolf', den.x + 900, den.y + 900, { growth: 1, herd: w.nextId() });
  assert.equal(ml.packBonus(w, alone), 1);
  for (const d of pack) { d.x = pack[0].x + 10; d.y = pack[0].y; }
  assert.ok(ml.packBonus(w, pack[0]) >= 2, `pack bonus ${ml.packBonus(w, pack[0])}`);
  // nobody goes after one of the ranges' own animals, or a T. rex
  const rex = addDino(w, 'trex', den.x + 5 * TILE, den.y, { growth: 1 });
  for (const d of pack) { d.state = 'idle'; d.targetId = 0; }
  w.removeDino(trike);
  w.update(DT);
  for (const d of pack) { d.state = 'idle'; d.targetId = 0; }
  ml.mountainThink(w, pack[1]);
  assert.notEqual(pack[1].targetId, rex.id, 'a T. rex is let be');
});
