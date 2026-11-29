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
const build = require(path.join(root, 'sim', 'build.ts'));
const { T, TILE } = require(path.join(root, 'sim', 'types.ts'));

function world() {
  const w = new World(4242, false);
  w.weather.auto = false;
  w.weather.rain = 0;
  w.timePaused = true;
  const cx = Math.floor(w.camp.x / TILE) + 20, cy = Math.floor(w.camp.y / TILE) + 12;
  for (let y = cy - 4; y <= cy + 4; y++) for (let x = cx - 6; x <= cx + 6; x++) w.terrain.setTile(x, y, T.Rock);
  return { w, cx, cy };
}
const mid = (t) => t * TILE + TILE / 2;

test('nothing made of stone stays in lava: deposits, boulders and stone walls in it melt away', () => {
  const { w, cx, cy } = world();
  const kinds = ['stone', 'iron', 'lavaStone', 'obsidian'];
  const nodes = kinds.map((kind, i) => ({ id: w.nextId(), kind, x: mid(cx - 3 + i * 2), y: mid(cy), amount: 20, max: 20, found: true, variant: 0 }));
  w.colony.nodes.push(...nodes);
  const boulder = w.addProp('boulder', mid(cx), mid(cy + 2), 1);
  const walls = ['stone', 'polygon', 'lava'].map((kind, i) => {
    const wl = w.tribe.addWall(w, cx - 2 + i * 2, cy - 2, kind, 'wall');
    wl.built = 1;
    wl.hp = build.wallMaxHp(wl);
    return wl;
  });
  // a stone deposit beside the flow (on cold ground) stays
  const dry = { id: w.nextId(), kind: 'stone', x: mid(cx + 6), y: mid(cy + 4), amount: 20, max: 20, found: true, variant: 0 };
  w.colony.nodes.push(dry);
  for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 5; x <= cx + 5; x++) w.lava.warm(w, x, y, 1, true);
  for (let k = 0; k < 10 * 40; k++) {
    for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 5; x <= cx + 5; x++) if (w.lava.heatAt(x, y) < 0.8) w.lava.warm(w, x, y, 0.3, true);
    w.lava.update(w, 0.1);
  }
  for (const n of nodes) assert.ok(!w.colony.nodes.includes(n), `the ${n.kind} melted`);
  assert.ok(!w.props.includes(boulder), 'the boulder melted');
  for (const wl of walls) assert.ok(!w.tribe.walls.includes(wl), `the ${wl.kind} wall melted`);
  assert.ok(w.colony.nodes.includes(dry), 'stone on cold ground is left alone');
});
