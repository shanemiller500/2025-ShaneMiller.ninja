// The volcano range (volcanoField.ts): a small mountain range of tall volcanoes out on the far east's lava lands,
// their streams meeting in one great lava river as wide as a water river, erupting one after another.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { MAP_W, TILE } = require('./types.ts');
const { isWaterTile } = require('./terrain.ts');
const field = require('./volcanoField.ts');

const tx = (i) => i % MAP_W;
const ty = (i) => Math.floor(i / MAP_W);

test('a range of tall volcanoes stands shoulder to shoulder, the middle one tallest, and where it stands is saved', () => {
  for (const seed of [4411, 21, 7, 99]) {
    const w = new World(seed);
    const cones = field.fieldCones(w).filter((c) => !c.lone);
    assert.ok(cones.length >= 4, `seed ${seed}: a range (${cones.length})`);
    assert.ok(cones.every((c) => field.FIELD_VOLCANOES.includes(c.vi)), 'only the far east');
    // close together: each one's nearest neighbour is within a cone's width or so
    for (const c of cones) {
      const near = Math.min(...cones.filter((o) => o !== c).map((o) => Math.hypot(o.x - c.x, o.y - c.y)));
      assert.ok(near < field.CONE.w * 2.4, `side by side (${Math.round(near)})`);
      assert.ok(Math.hypot(c.x - w.volcanoes[c.vi].x, c.y - w.volcanoes[c.vi].y) > 600, 'clear of the great volcano');
    }
    const mid = cones.find((c) => c.i === (field.RANGE_CONES - 1) >> 1);
    assert.ok(mid && cones.every((c) => c.s <= mid.s + 1e-9), 'the middle one tallest');
  }
  // saved: another world with the flag has it in the same place
  const w = new World(4411);
  const cones = field.fieldCones(w).filter((c) => !c.lone);
  const w2 = new World(4411);
  w.flags.forEach((f) => { if (f.startsWith('volcanoRange:')) w2.flags.add(f); });
  const again = field.fieldCones(w2).filter((c) => !c.lone);
  assert.equal(again.length, cones.length);
  for (const c of cones) assert.ok(again.some((o) => o.i === c.i && Math.abs(o.x - c.x) < 1 && Math.abs(o.y - c.y) < 1));
});

test('their streams meet in one great lava river, as wide as a water river, running downhill to the water', () => {
  for (const seed of [4411, 21, 99]) {
    const w = new World(seed);
    const [gr] = field.greatRivers(w);
    assert.ok(gr && gr.center.length >= 20, `seed ${seed}: a long river (${gr?.center.length})`);
    const H = w.terrain.height;
    assert.ok(H[gr.center[gr.center.length - 1]] <= H[gr.center[0]] + 0.02, 'it runs downhill');
    for (let k = 1; k < gr.center.length; k++) {
      const a = gr.center[k - 1], b = gr.center[k];
      assert.ok(Math.abs(tx(a) - tx(b)) <= 1 && Math.abs(ty(a) - ty(b)) <= 1, 'one continuous river');
      assert.ok(!isWaterTile(w.terrain.tiles[b]), 'not through water');
    }
    // wide: about RIVER_W tiles of it for each step down its middle
    assert.ok(gr.tiles.length >= gr.center.length * 2.2, `wide (${gr.tiles.length} tiles for ${gr.center.length})`);
    // every volcano's stream runs to where the river starts
    const start = gr.center[0];
    for (const c of field.fieldCones(w).filter((c) => !c.lone)) {
      if (!c.river.length) continue;
      const end = c.river[c.river.length - 1];
      assert.ok(Math.abs(tx(end) - tx(start)) <= 1 && Math.abs(ty(end) - ty(start)) <= 1, 'its stream meets the river');
    }
  }
});

test('the river is kept molten, but crusted over at its fords so it never cuts the land in two', () => {
  const w = new World(4411);
  const [gr] = field.greatRivers(w);
  for (let s = 0; s < 3; s++) { w.elapsed += 1; field.volcanoFieldTick(w, 1); }
  assert.ok(gr.fords.size > 0, 'it has fords');
  let hot = 0;
  for (const i of gr.tiles) {
    if (gr.fords.has(i)) assert.ok(w.lava.heat[i] < 0.15, 'a ford: cool enough to cross');
    else {
      assert.ok(w.lava.heat[i] > 0.3, 'molten');
      assert.ok(w.lava.heat[i] < 0.5, 'but not hot enough to set the land alight');
      hot++;
    }
  }
  assert.ok(hot > gr.center.length * 2, 'most of it molten');
  // every ford goes right across: its middle and the river's whole width there are cool
  gr.center.forEach((i, k) => {
    if (!field.isFord(k)) return;
    for (const j of [i, i - 1, i + 1, i - MAP_W, i + MAP_W]) if (gr.tiles.includes(j)) assert.ok(gr.fords.has(j), 'all the way across');
  });
  // (and it stays molten: the lava system cools it, the range keeps it topped up)
  for (let s = 0; s < 60; s++) { w.elapsed += 1; w.lava.update(w, 1); field.volcanoFieldTick(w, 1); }
  assert.ok(gr.tiles.filter((i) => !gr.fords.has(i)).every((i) => w.lava.heat[i] > 0.3), 'still molten a minute later');
});

test('the range erupts one volcano after another down the ridge, pouring fresh lava down the river', () => {
  const w = new World(4411);
  const cones = field.fieldCones(w).filter((c) => !c.lone);
  field.volcanoFieldTick(w, 1);
  const order = [];
  const seen = new Set();
  for (let s = 0; s < field.ERUPT_EVERY + 30; s++) {
    w.elapsed += 1;
    field.volcanoFieldTick(w, 1);
    for (const c of cones) if (!seen.has(c.i) && field.conePhase(w, c).blast > 0.5) { seen.add(c.i); order.push({ i: c.i, at: s }); }
    if (seen.size === cones.length) break;
  }
  assert.equal(seen.size, cones.length, 'every one of them blows');
  const span = order[order.length - 1].at - order[0].at;
  assert.ok(span > 0 && span <= field.CASCADE * field.RANGE_CONES + 2, `one after another, close together (${span}s)`);
  assert.ok(w.lava.heads.length >= 2, 'fresh lava pouring down');
});

test('nothing gets put down on a tall volcano: no lava spout on one', () => {
  const w = new World(4411);
  const c = field.fieldCones(w)[0];
  assert.equal(field.onFieldCone(w, c.x, c.y), true);
  assert.equal(field.onFieldCone(w, c.x + 2000, c.y), false);
});

test('an older save\'s scattered volcanoes are replaced by the range', () => {
  const w = new World(4411);
  w.flags.add('volcanoField:0:0:5000:900');
  w.flags.add('volcanoField:1:2:9000:1900');
  const cones = field.fieldCones(w).filter((c) => !c.lone);
  assert.ok(cones.length >= 4 && cones.every((c) => c.vi === 1));
  assert.ok(![...w.flags].some((f) => f.startsWith('volcanoField:')), 'old flags dropped');
});

test('tall skinny lone volcanoes stand out round the lava lands too, each with its own lava stream (and fords)', () => {
  const { TERRAIN_GEN } = require('./terrain.ts');
  const w = new World(4411, true, TERRAIN_GEN);
  const lone = field.fieldCones(w).filter((c) => c.lone);
  assert.ok(lone.length >= 6, `lone volcanoes (${lone.length})`);
  for (const c of lone) {
    assert.ok((c.wd ?? 1) < 1 && (c.hs ?? 1) > 1, 'tall + skinny');
    assert.ok(c.x >= 290 * TILE, 'out on the lava lands');
    for (const o of field.fieldCones(w)) if (o !== c) assert.ok(Math.hypot(o.x - c.x, o.y - c.y) >= 380, 'standing apart');
  }
  assert.ok(lone.filter((c) => c.river.length >= 8).length >= 4, `streams (${lone.map((c) => c.river.length).join(' ')})`);
  // kept molten (but not at the fords), and saved where they stand
  for (let s = 0; s < 3; s++) { w.elapsed += 1; field.volcanoFieldTick(w, 1); }
  const c = lone.find((o) => o.river.length >= 8);
  c.river.forEach((i, k) => assert.ok(field.isLoneFord(k) ? w.lava.heat[i] < 0.15 : w.lava.heat[i] > 0.3));
  const w2 = new World(4411, true, TERRAIN_GEN);
  w.flags.forEach((f) => { if (f.startsWith('volcanoCone:') || f.startsWith('volcanoRange:')) w2.flags.add(f); });
  const again = field.fieldCones(w2).filter((o) => o.lone);
  for (const o of lone) assert.ok(again.some((a) => a.i === o.i && Math.abs(a.x - o.x) < 1), 'in the same places after a reload');
});
