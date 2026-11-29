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
const dinos = require(path.join(root, 'sim', 'dinos.ts'));
const build = require(path.join(root, 'sim', 'build.ts'));
const { T, TILE, MAP_W } = require(path.join(root, 'sim', 'types.ts'));

/** Open grass with a straight wall line across it: an OPEN gate in the middle and a ladder further along. */
function setup(seed) {
  const w = new World(seed, false);
  w.dinos.length = 0;
  w.randomEvents.enabled = false;
  w.weather.auto = false;
  w.timePaused = true;
  w.time = 12;
  const cx = Math.floor(w.camp.x / TILE), cy = Math.floor(w.camp.y / TILE);
  for (let y = cy - 16; y <= cy + 16; y++) for (let x = cx - 16; x <= cx + 16; x++) if (w.terrain.inBounds(x, y)) w.terrain.setTile(x, y, T.Grass);
  const line = cy + 4;
  for (let x = cx - 12; x <= cx + 12; x++) {
    const part = x === cx ? 'gate' : x === cx + 6 ? 'stairs' : 'wall';
    const wl = w.tribe.addWall(w, x, line, 'stone', part);
    wl.built = 1;
    wl.hp = build.wallMaxHp(wl);
    if (part === 'gate') wl.open = true;
  }
  w.tribe.version++;
  w.nav.sync(w);
  return { w, cx, cy, line };
}

const centre = (tx, ty) => ({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 });

test('a big wild dinosaur cannot step through an open gate or a ladder opening; a Compy can', () => {
  const { w, cx, line } = setup(8801);
  const gate = centre(cx, line);
  const ladder = centre(cx + 6, line);
  const rex = dinos.addDino(w, 'trex', gate.x, gate.y + 80);
  const raptor = dinos.addDino(w, 'raptor', gate.x, gate.y + 80);
  const compy = dinos.addDino(w, 'compy', gate.x, gate.y + 80);
  for (const d of [rex, raptor]) {
    assert.equal(dinos.walkable(w, d, gate.x, gate.y), false, `${d.species} is stopped by the open gate`);
    assert.equal(dinos.walkable(w, d, ladder.x, ladder.y), false, `${d.species} is stopped by the ladder`);
  }
  assert.equal(dinos.walkable(w, compy, gate.x, gate.y), true, 'a Compy slips through the gate');
  assert.equal(dinos.walkable(w, compy, ladder.x, ladder.y), true, 'and the ladder opening');
  // chariots + water wagons still drive out through an open gate
  assert.equal(w.nav.ok('bigDino', line * MAP_W + cx), true, 'carts still use the open gate');
});

test('driven at the open gate for a while, a T. rex never gets past the wall line', () => {
  const { w, cx, line } = setup(8802);
  const gate = centre(cx, line);
  const rex = dinos.addDino(w, 'trex', gate.x, gate.y + 120);
  const goal = { x: gate.x, y: gate.y - 200 };
  // (the line has open ends: walking round the end is fine, going through the wall line is not)
  let crossedAt = null;
  let prevY = rex.y;
  for (let i = 0; i < 30 * 25; i++) {
    if (!w.dinos.includes(rex)) break;
    dinos.setState(rex, 'wander', goal.x, goal.y);
    rex.hunger = 0; rex.thirst = 0; rex.energy = 1;
    w.update(1 / 30);
    w.events.length = 0;
    if (crossedAt === null && prevY >= line * TILE && rex.y < line * TILE) crossedAt = rex.x;
    prevY = rex.y;
  }
  if (crossedAt !== null) {
    const tilesFromGate = Math.abs(Math.floor(crossedAt / TILE) - cx);
    assert.ok(tilesFromGate > 12, `it only got past by going round the end of the wall (crossed ${tilesFromGate} tiles from the gate)`);
  }
});
