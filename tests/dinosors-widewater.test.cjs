// Wider rivers + streams (Nov 2026), and Lava Monsters can't get over them.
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
const { addDino, setState } = require(path.join(root, 'sim', 'dinos.ts'));
const { T, TILE, MAP_W } = require(path.join(root, 'sim', 'types.ts'));
const { STREAMS, TERRAIN_GEN, isWaterTile } = require(path.join(root, 'sim', 'terrain.ts'));
const { widenWaters } = require(path.join(root, 'sim', 'widenWaters.ts'));
const bv = require(path.join(root, 'sim', 'beavers.ts'));

function world(seed = 31) {
  const w = new World(seed, false, TERRAIN_GEN);
  w.weather.auto = false;
  w.weather.rain = 0;
  w.timePaused = true;
  w.time = 12;
  w.randomEvents.enabled = false;
  w.dragons.timer = Infinity;
  w.dinos.length = 0;
  w.view = { x0: -9000, x1: -8000, y0: -9000, y1: -8000 };
  return w;
}
/** Water tiles across a row, through the stream at (x, y) tiles. */
function across(w, x, y) {
  let n = 0;
  for (let dx = -8; dx <= 8; dx++) if (w.terrain.tiles[y * MAP_W + x + dx] === T.River) n++;
  return n;
}

test('the rivers + streams get a lot wider, once, and it is saved with the world', () => {
  const w = world();
  const st = STREAMS[2];
  const [x, y] = st.pts[2];
  const before = across(w, x, y);
  const rivers0 = w.terrain.tiles.filter((t) => t === T.River).length;
  const n = widenWaters(w);
  assert.ok(n > 0, 'water spread');
  assert.ok(across(w, x, y) >= before + 2, `a stream is wider (${before} -> ${across(w, x, y)} tiles)`);
  assert.ok(w.terrain.tiles.filter((t) => t === T.River).length > rivers0 * 1.5, 'much more river overall');
  assert.equal(widenWaters(w), 0, 'only once');
  // nothing near the camp floods
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
    const i = (Math.floor(w.camp.y / TILE) + dy) * MAP_W + Math.floor(w.camp.x / TILE) + dx;
    if (w.terrain.tiles[i] === T.River) assert.equal(w.terrain.base[i], T.River, 'the camp is left as it was');
  }
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(across(loaded, x, y), across(w, x, y), 'the wider stream is saved');
  assert.equal(widenWaters(loaded), 0, 'and not widened again');
});

test('a Lava Monster cannot get across a stream: no path, no wading, not even when sent', () => {
  const w = world();
  widenWaters(w);
  w.nav.sync(w);
  // a stretch of stream with dry land both sides
  const st = STREAMS[3];
  const [sx, sy] = st.pts[2];
  let west = null, east = null;
  for (let dx = 1; dx < 12 && !(west && east); dx++) {
    const wx = (sx - dx) * TILE + 16, ex = (sx + dx) * TILE + 16, yy = sy * TILE + 16;
    if (!west && !isWaterTile(w.terrain.tileAt(wx, yy)) && w.nav.passable('lavaDino', wx, yy) && isWaterTile(w.terrain.tileAt(wx + TILE, yy))) west = { x: wx - TILE * 2, y: yy };
    if (!east && !isWaterTile(w.terrain.tileAt(ex, yy)) && w.nav.passable('lavaDino', ex, yy) && isWaterTile(w.terrain.tileAt(ex - TILE, yy))) east = { x: ex + TILE * 2, y: yy };
  }
  assert.ok(west && east, 'banks both sides');
  assert.equal(w.nav.passable('lavaDino', sx * TILE + 16, sy * TILE + 16), false, 'the water is a wall to it');
  assert.ok(w.nav.passable('sealedBig', sx * TILE + 16, sy * TILE + 16), 'other big animals still wade');
  const d = addDino(w, 'lavaFolk', west.x, west.y, { growth: 1, homeX: east.x, homeY: east.y });
  const side = Math.sign(d.x - sx * TILE);
  let crossed = false;
  for (let k = 0; k < 30 * 60; k++) {
    if (k % 30 === 0) { setState(d, 'wander', east.x, east.y); d.think = 5; }
    w.update(1 / 30);
    w.events.length = 0;
    if (isWaterTile(w.terrain.tileAt(d.x, d.y))) crossed = true;
    if (Math.sign(d.x - sx * TILE) !== side && Math.abs(d.x - sx * TILE) > TILE * 3) crossed = true;
  }
  assert.equal(crossed, false, 'it never set foot in the water or got over');
});

test('lava running into a stream just hisses away: it never dams a crossing', () => {
  const w = world();
  const [x, y] = STREAMS[3].pts[1];
  let tx = -1;
  for (let dx = -4; dx <= 4; dx++) if (w.terrain.tiles[y * MAP_W + x + dx] === T.River) { tx = x + dx; break; }
  assert.ok(tx >= 0);
  w.lava.warm(w, tx, y, 1);
  assert.equal(w.terrain.tiles[y * MAP_W + tx], T.River, 'still a stream');
});

test('the beavers still find their dam sites on the wider streams', () => {
  const w = world();
  widenWaters(w);
  const sites = bv.damSites(w);
  assert.ok(sites.length >= 3, `sites: ${sites.length}`);
  for (const s of sites) for (let x = s.tx0; x <= s.tx1; x++) assert.equal(w.terrain.tiles[s.ty * MAP_W + x], T.River);
});
