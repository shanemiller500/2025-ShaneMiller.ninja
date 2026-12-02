// The orcs' stone camps (orcSettlement.ts): they smash the Stone People for their stone, haul it home, build their
// camp up with it (idol, huts, wall, forge, posts), get stone tools from the forge, and toss rocks for fun. Not all
// of them go out: the home guard stays.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { seedOrcs, orcFolk, orcCamp } = require('./lavaOrcs.ts');
const { EASTERN_REALMS_FLAG } = require('./easternRegions.ts');
const S = require('./orcSettlement.ts');
const life = require('./orcCampLife.ts');
const games = require('./orcGames.ts');

function camp(hunger = 0.1) {
  const w = new World(93, false, 6);
  w.flags.add(EASTERN_REALMS_FLAG);
  w.nav.sync(w);
  seedOrcs(w);
  w.rivals.started = true;
  w.randomEvents.enabled = false; w.weather.auto = false; w.time = 12; w.timePaused = true;
  const at = orcCamp(w, 0);
  const orcs = orcFolk(w).filter((o) => (o.orcCamp ?? 0) === 0);
  w.rivals.brutes = [...orcs];
  // (no other deposits about: just what the test puts down)
  w.colony.nodes = w.colony.nodes.filter((n) => Math.hypot(n.x - at.x, n.y - at.y) > S.HAUL_R + 50);
  for (const o of orcs) { o.orcHunger = hunger; o.x = at.x + (o.id % 3) * 20; o.y = at.y + 20; }
  return { w, at, orcs };
}
function tick(w, seconds, fed = true) {
  for (let k = 0; k < seconds * 30; k++) {
    w.elapsed += 1 / 30;
    w.rivals.update(w, 1 / 30);
    if (fed) for (const o of w.rivals.brutes) if (o.orc) o.orcHunger = Math.min(o.orcHunger ?? 0, 0.2);
  }
}

test('the camp plan: an idol, stone huts, a wall ring with a gate gap at the front, a forge and lookout posts', () => {
  const kinds = S.PLAN.map((p) => p.kind);
  for (const k of ['idol', 'hut', 'wall', 'forge', 'post']) assert.ok(kinds.includes(k), k);
  const wall = S.PLAN.filter((p) => p.kind === 'wall');
  assert.ok(wall.length >= 12, `a ring of wall (${wall.length})`);
  // the gap: nothing of the wall straight out the front
  assert.ok(!wall.some((p) => Math.abs(p.dx) < 60 && p.dy > 150), 'a gate gap at the front');
  // the idol goes up first, the forge early
  assert.equal(kinds[0], 'idol');
  assert.ok(kinds.indexOf('forge') < 12, 'the forge comes early');
});

test('the home guard stays home building by day: hauls stone in, the camp goes up a piece at a time (saved)', () => {
  const { w, at, orcs } = camp();
  const guards = orcs.filter(S.homeGuard);
  assert.ok(guards.length >= 1 && guards.length < orcs.length, `some stay, some go (${guards.length}/${orcs.length})`);
  // a pile of rocks a little way off (as a smashed Stone Person leaves)
  w.colony.nodes.push({ id: w.nextId(), kind: 'stone', x: at.x + 500, y: at.y + 150, amount: 30, max: 30, found: true, variant: 0 });
  let hauled = false;
  for (let s = 0; s < 400; s++) {
    tick(w, 1);
    if (guards.some((o) => o.orcRock)) hauled = true;
  }
  const c = S.campOf(w, 0);
  assert.ok(hauled, 'they carry rocks home over their heads');
  assert.ok(c.done >= 3, `pieces built (${c.done})`);
  assert.ok([...w.flags].some((f) => f.startsWith('orcCampStone:0:') && f.endsWith(`:${c.done}`)), 'saved');
  // a load: it comes back from the flag
  const w2 = new World(93, false, 6);
  w.flags.forEach((f) => w2.flags.add(f));
  assert.equal(S.campOf(w2, 0).done, c.done, 'the building comes back on load');
  assert.equal(S.campOf(w2, 0).stone, c.stone, 'and the stone pile');
});

test('they go for the Stone People: smashed up, no meal in it but rocks for the camp', () => {
  const { w, at, orcs } = camp(0.7);
  const { awaken } = require('./stoneFolk.ts');
  const hunters = orcs.filter((o) => !S.homeGuard(o));
  const h0 = hunters[0];
  const stone = awaken(w, { x: h0.x + 220, y: h0.y + 40, dir: -1 }, 'placed');
  const meals0 = orcs.reduce((n, o) => n + (o.orcMeals ?? 0), 0);
  const said = [];
  let s = 0;
  for (; s < 120 && w.dinos.includes(stone); s++) {
    tick(w, 1, false);
    for (const o of orcs) { o.hp = 1; o.orcHunger = 0.7; if (o.bubble && !said.includes(o.bubble.text)) said.push(o.bubble.text); }
  }
  assert.ok(!w.dinos.includes(stone), 'the Stone Person is smashed apart');
  for (let k = 0; k < 4; k++) { tick(w, 1, false); for (const o of orcs) if (o.bubble && !said.includes(o.bubble.text)) said.push(o.bubble.text); }
  assert.ok(said.some((t) => /Rocks for the camp|SMASHED|Good rocks/.test(t)), `rocks! (${said.join(' | ')})`);
  assert.ok(S.campOf(w, 0).stone >= 1 || orcs.some((o) => o.orcRock), 'stone for the camp');
  assert.equal(orcs.reduce((n, o) => n + (o.orcMeals ?? 0), 0), meals0, 'not a meal');
  void at;
});

test('the forge up: stone tools (they hit harder)', () => {
  const { w } = camp();
  assert.equal(S.hasTools(w, 0), false);
  const f = S.PLAN.findIndex((p) => p.kind === 'forge');
  S.addStone(w, 0, 0);
  S.campOf(w, 0).done = f + 1;
  assert.ok(S.hasTools(w, 0), 'stone tools');
  assert.ok(S.TOOL_HIT > 1);
});

test('the stone toss: rocks fly, bullseyes, bonks on the head, one on its own head, everyone laughs, nobody hurt', () => {
  const { w, orcs } = camp();
  // (nothing to build: all play)
  const hp0 = orcs.map((o) => o.hp);
  const said = [];
  let flying = 0;
  let tumbled = false;
  // round to the toss
  while (life.campActNow(w, 0) !== 'toss') tick(w, 1);
  for (let s = 0; s < life.ACT_S; s += 0.25) {
    tick(w, 0.25);
    flying = Math.max(flying, games.tossedRocks(w).length);
    // (every orc there: a new one may join the camp mid-game)
    for (const o of w.rivals.brutes) {
      if (o.orcFun === 'tumble') tumbled = true;
      if (o.bubble && !said.includes(o.bubble.text)) said.push(o.bubble.text);
    }
  }
  assert.ok(flying > 0, 'rocks in the air');
  assert.ok(tumbled, 'someone gets bonked over');
  assert.ok(said.some((t) => /BULLSEYE/.test(t)), `a bullseye (${said.join(' | ')})`);
  assert.ok(said.some((t) => /BONK|\.\.\.ow/.test(t)), 'a bonk');
  assert.ok(said.some((t) => /HA/.test(t)), 'laughing');
  orcs.forEach((o, k) => assert.ok(o.hp >= hp0[k] - 1e-9, 'nobody hurt'));
  const ends = new Set();
  for (let t = 0; t < 4; t++) ends.add(games.tossEnd(t, 0, 0));
  assert.equal(ends.size, games.TOSS_ENDS.length, 'every way a toss can go');
});

test('a camp never dies out; the home guard turns out when something comes at the camp; lava beasts + orcs at peace', () => {
  const { w, at, orcs } = camp();
  // wiped down to one: new orcs turn up
  w.rivals.brutes = [orcs[1]];
  const n0 = orcFolk(w).filter((o) => (o.orcCamp ?? 0) === 0).length;
  for (let s = 0; s < life.ORC_RECRUIT * 2 + 5; s++) { w.elapsed += 1; life.orcBirthTick(w); }
  assert.ok(orcFolk(w).filter((o) => (o.orcCamp ?? 0) === 0).length >= n0 + 2, 'topped up');
  // a guard: at home... till a Stone Person comes at the camp
  const { w: w2, at: at2, orcs: orcs2 } = camp(0.5);
  const guard = orcs2.find(S.homeGuard);
  assert.ok(life.atLeisure(w2, guard), 'the guard stays home');
  const { awaken } = require('./stoneFolk.ts');
  awaken(w2, { x: at2.x + 200, y: at2.y, dir: -1 }, 'placed');
  w2.elapsed += 1;
  assert.ok(!life.atLeisure(w2, guard), 'and turns out to see it off');
  // lava beasts never fight orcs, nor orcs them
  const { addDino } = require('./dinos.ts');
  const rex = addDino(w, 'magmaRex', at.x + 100, at.y, { growth: 1 });
  const { rememberAttack } = require('./combatResponse.ts');
  rememberAttack(w, rex, orcs[1].x, orcs[1].y, orcs[1]);
  assert.ok(!rex.combatMemory, 'a lava beast won\'t take on an orc');
});
