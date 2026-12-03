// A clan stands together (combatResponse.ts nearbyDefenseTick): when a hippo (or any animal) sets on one of them,
// every one of theirs close by piles in and fights it, not just the one being bitten. Another people's folk stay out.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { addDino, setState } = require('./dinos.ts');
const { combatStep, nearbyDefenseTick, KIN_R } = require('./combatResponse.ts');
const { seedOrcs, orcFolk } = require('./lavaOrcs.ts');
const { EASTERN_REALMS_FLAG } = require('./easternRegions.ts');
const { T, TILE } = require('./types.ts');

/** A clan's camp on open ground: five of clan 1, one of clan 2 standing by, and a hippo charging the first. */
function fixture(species = 'hippo') {
  const w = new World(93, false, 6);
  w.flags.add(EASTERN_REALMS_FLAG);
  w.nav.sync(w); seedOrcs(w);
  w.randomEvents.enabled = false; w.weather.auto = false; w.time = 12; w.timePaused = true;
  const x = w.camp.x, y = w.camp.y + 300;
  for (let ty = Math.floor(y / TILE) - 10; ty <= Math.floor(y / TILE) + 10; ty++) for (let tx = Math.floor(x / TILE) - 12; tx <= Math.floor(x / TILE) + 12; tx++) w.terrain.setTile(tx, ty, T.Dirt);
  w.nav.sync(w);
  const proto = orcFolk(w)[0];
  const brute = (clan, dx, dy, name) => ({ ...proto, id: w.nextId(), name, orc: undefined, orcCamp: undefined, clan, x: x + dx, y: y + dy, hp: 1, age: 240, targetId: 0, state: 'idle', combatMemory: undefined, weapon: 'club' });
  const clan = [brute(1, 0, 0, 'Thud'), brute(1, 60, 20, 'Krag'), brute(1, -80, 30, 'Grak'), brute(1, 120, -40, 'Hrum'), brute(1, -40, -90, 'Drak')];
  const stranger = brute(2, 90, 60, 'Outsider');
  const far = brute(1, KIN_R + 400, 0, 'Faraway');
  w.rivals.brutes = [...clan, stranger, far];
  w.dinos = [];
  const beast = addDino(w, species, x + 40, y, { health: 1 });
  beast.targetId = clan[0].id;
  setState(beast, 'chase', clan[0].x, clan[0].y);
  return { w, clan, stranger, far, beast };
}

test('a hippo sets on one of a clan: every one of theirs close by fights it', () => {
  const { w, clan, stranger, far, beast } = fixture();
  nearbyDefenseTick(w);
  for (const b of clan) assert.equal(b.combatMemory?.enemy, beast.id, `${b.name} turns on the hippo`);
  assert.equal(stranger.combatMemory, undefined, "another clan's man stays out of it");
  assert.equal(far.combatMemory, undefined, 'one of theirs far off does not come running');
  // and they really fight it (the hippo held where it is for the test)
  const hp = beast.health;
  for (let k = 0; k < 30 * 8; k++) {
    w.elapsed += 1 / 30;
    for (const b of clan) combatStep(w, b, 1 / 30);
    beast.x = clan[0].x + 40; beast.y = clan[0].y; beast.vx = beast.vy = 0;
    if (beast.health <= 0 || !w.dinos.includes(beast)) break;
  }
  assert.ok(!w.dinos.includes(beast) || beast.health < hp - 0.2, `the hippo takes a beating (${hp} → ${beast.health})`);
  const struck = clan.filter((b) => Math.hypot(b.x - beast.x, b.y - beast.y) < 90).length;
  assert.ok(struck >= 4, `they all closed in on it (${struck})`);
});

test('the same for any animal: a croc, a raptor', () => {
  for (const sp of ['croc', 'raptor']) {
    const { w, clan, beast } = fixture(sp);
    nearbyDefenseTick(w);
    assert.ok(clan.every((b) => b.combatMemory?.enemy === beast.id), `all of them against the ${sp}`);
  }
});
