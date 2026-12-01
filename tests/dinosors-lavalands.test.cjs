// The lava lands (types.ts FAR_EAST_W → MAP_W): the map grew east of the far east's volcano, out to an east coast.
// New worlds have them; a world saved at the old 336-tile width gets them on load, with everything it had kept
// in place (terrain edits, the explored map, the fire road), and the volcano range stands out there.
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
const { World } = require(path.join(root, 'world.ts'));
const { T, TILE, MAP_W, MAP_H, FAR_EAST_W } = require(path.join(root, 'types.ts'));
const { TERRAIN_GEN, isWaterTile } = require(path.join(root, 'terrain.ts'));
const { ATLAS_W, ATLAS_CELL } = require(path.join(root, 'atlas.ts'));
const field = require(path.join(root, 'volcanoField.ts'));

const OLD = FAR_EAST_W;
const OLD_ATLAS_W = Math.ceil(OLD / ATLAS_CELL);

test('the map has grown east: lava lands of black rock out past the far east, falling away to an east coast and the sea', () => {
  assert.ok(MAP_W > FAR_EAST_W + 40, 'a wide new strip');
  const w = new World(4411, false, TERRAIN_GEN);
  let basalt = 0, land = 0;
  for (let y = 8; y < 100; y++) for (let x = FAR_EAST_W; x < MAP_W - 12; x++) {
    const t = w.terrain.tiles[y * MAP_W + x];
    if (!isWaterTile(t)) land++;
    if (t === T.Basalt) basalt++;
  }
  assert.ok(basalt > land * 0.8, `lava lands (${basalt}/${land})`);
  // the east coast: the sea along the map's new east edge
  let sea = 0;
  for (let y = 8; y < 100; y++) if (isWaterTile(w.terrain.tiles[y * MAP_W + MAP_W - 2])) sea++;
  assert.ok(sea > 80, `an east coast (${sea})`);
  // and it falls away east: lava runs toward the sea
  const H = (x) => { let s = 0; for (let y = 20; y < 90; y++) s += w.terrain.height[y * MAP_W + x]; return s; };
  assert.ok(H(FAR_EAST_W + 40) < H(FAR_EAST_W + 2), 'downhill to the east');
});

test('the volcano range stands out in the lava lands, its great river running down to the sea', () => {
  for (const seed of [4411, 21, 99]) {
    const w = new World(seed, true, TERRAIN_GEN);
    const cones = field.fieldCones(w);
    assert.ok(cones.length >= 4, `seed ${seed}: a range (${cones.length})`);
    const mid = cones.reduce((s, c) => s + c.x, 0) / cones.length;
    assert.ok(mid > (FAR_EAST_W - 12) * TILE, `out east (${Math.round(mid / TILE)})`);
    const [gr] = field.greatRivers(w);
    assert.ok(gr && gr.center.length >= 30, `a long river (${gr && gr.center.length})`);
    const end = gr.center[gr.center.length - 1];
    assert.ok(end % MAP_W > MAP_W - 16, `to the east coast (${end % MAP_W})`);
  }
});

/** A save from before: written at the old width (tile indexes, the explored map). */
function oldSave(w) {
  const data = JSON.parse(JSON.stringify(w.serialize()));
  data.mapW = OLD;
  const toOld = (i) => ((i % MAP_W) < OLD ? (i % MAP_W) + Math.floor(i / MAP_W) * OLD : -1);
  data.edits = data.edits.map(([i, t]) => [toOld(i), t]).filter(([i]) => i >= 0);
  data.cleared = (data.cleared ?? []).map(([i, at]) => [toOld(i), at]).filter(([i]) => i >= 0);
  // the explored map at the old width
  const seen = [];
  for (let cy = 0; cy < Math.ceil(MAP_H / ATLAS_CELL); cy++) for (let cx = 0; cx < OLD_ATLAS_W; cx++) seen.push(w.atlas.seen[cy * ATLAS_W + cx]);
  const runs = [];
  let v = seen[0], n = 0;
  for (const s of seen) { if (s === v) n++; else { runs.push(v, n); v = s; n = 1; } }
  runs.push(v, n);
  data.atlas = { ...data.atlas, w: OLD_ATLAS_W, runs };
  // no lava lands back then: nothing out there
  data.plants = data.plants.filter((p) => p[1] < OLD * TILE);
  return data;
}

test('a world saved at the old width loads with the lava lands added, and everything it had kept in place', () => {
  const w = new World(4411, true, TERRAIN_GEN);
  // something of ours: a terrain edit + some of the map explored, both in the old lands
  const ex = 150, ey = 60;
  w.terrain.setTile(ex, ey, T.Dirt);
  w.terrain.setTile(FAR_EAST_W - 3, 40, T.Dirt);
  w.atlas.reveal?.(ex * TILE, ey * TILE, 400);
  const seenBefore = [];
  for (let cy = 0; cy < Math.ceil(MAP_H / ATLAS_CELL); cy++) for (let cx = 0; cx < OLD_ATLAS_W; cx++) seenBefore.push(w.atlas.seen[cy * ATLAS_W + cx]);
  assert.ok(seenBefore.some((s) => s), 'some of it explored');
  const back = World.deserialize(oldSave(w));
  assert.equal(back.terrain.tiles[ey * MAP_W + ex], T.Dirt, 'its edits in the same places');
  assert.equal(back.terrain.tiles[40 * MAP_W + FAR_EAST_W - 3], T.Dirt, 'right up to the old edge');
  // the explored map kept (not reset to the old valley)
  let k = 0;
  for (let cy = 0; cy < Math.ceil(MAP_H / ATLAS_CELL); cy++) for (let cx = 0; cx < OLD_ATLAS_W; cx++) assert.equal(back.atlas.seen[cy * ATLAS_W + cx], seenBefore[k++], 'the explored map in place');
  // the new lands are filled in: plants + deposits
  // (bare black rock grows little: as much out there as in a world made with the lava lands from the start)
  const east = (ww) => ww.plants.filter((p) => p.x >= FAR_EAST_W * TILE).length;
  assert.ok(east(back) >= east(w) * 0.5, `plants out there as in a new world (${east(back)} vs ${east(w)})`);
  assert.ok(back.colony.nodes.some((n) => n.x >= FAR_EAST_W * TILE), 'deposits out there');
  // and the volcano range stands out there
  assert.ok(field.fieldCones(back).length >= 4, 'the range');
});

test('the fire road\'s works keep their tiles when an old save is widened', () => {
  const roads = require(path.join(root, 'lavaRoads.ts'));
  const w = new World(4411, false, TERRAIN_GEN);
  const oldI = 50 * OLD + 300;
  w.flags.add(`lavaWork:1:b:${oldI.toString(36)}.${(oldI + 1).toString(36)}.${(oldI + 2).toString(36)}:500:1000`);
  roads.remapRoadFlags(w, (i) => (i % OLD) + Math.floor(i / OLD) * MAP_W);
  const f = [...w.flags].find((x) => x.startsWith('lavaWork:'));
  const key = f.split(':')[3].split('.').map((x) => parseInt(x, 36));
  assert.deepEqual(key, [50 * MAP_W + 300, 50 * MAP_W + 301, 50 * MAP_W + 302]);
});
