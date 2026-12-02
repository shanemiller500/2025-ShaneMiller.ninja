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
const { TILE } = require('./types.ts');
const pr = require('./passRoutes.ts');
const { addHuman, moveHuman } = require('./humans.ts');

const DT = 1 / 30;
let base = null;
function world() {
  if (!base) { base = new World(93, false, 6); base.flags.add(EASTERN_REALMS_FLAG); base.nav.sync(base); }
  const w = new World(93, false, 6);
  w.flags.add(EASTERN_REALMS_FLAG);
  w.nav.sync(w);
  seedOrcs(w);
  w.rivals.started = true;
  w.randomEvents.enabled = false; w.weather.auto = false; w.time = 12; w.timePaused = true;
  return w;
}
/** A busy world: the pathfinder gives up on anything long (it runs out of nodes), so only short hops get a path. */
function busy(w) {
  const find = w.nav.find.bind(w.nav);
  w.nav.find = (wd, cls, sx, sy, sl, gx, gy, gl, max) => (Math.hypot(gx - sx, gy - sy) > 30 * TILE ? null : find(wd, cls, sx, sy, sl, gx, gy, gl, max));
}
/** One orc carrying a Snow Person home from (tx, ty). Seconds till they're in the camp's cage (or null). */
function carryHome(w, b, tx, ty, secs = 300) {
  b.x = tx * TILE; b.y = ty * TILE; b.orcRecovering = false; b.hp = 1; b.orcFeast = 0;
  b.path = null; b.pathKey = 0;
  const snow = { ...b, id: 777000 + Math.floor(tx * 100 + ty), orc: undefined, snow: 1, orcCaptor: b.id, orcPrison: false, name: 'Snowy', path: null };
  w.rivals.brutes.push(snow);
  for (let t = 0; t < secs * 30; t++) {
    w.nav.budget = 24000; w.elapsed += DT; w.rivals.update(w, DT);
    if (snow.orcPrison) return t / 30;
  }
  return null;
}
function oneOrc(w) {
  w.rivals.brutes = orcFolk(w).slice(0, 1);
  return w.rivals.brutes[0];
}

test('the ways through: every range pass + the Great Peaks valleys, each end clear of the rock', () => {
  const ways = pr.waysThrough();
  assert.ok(ways.length >= 13, `${ways.length}`);
  const w = world();
  for (const wt of pr.waysFor(w)) for (const p of [wt.pts[0], wt.pts[wt.pts.length - 1]]) assert.ok(w.nav.passable('dino', p.x, p.y), `${wt.name} end is walkable`);
  // the Icefang Range stands between the Great Peaks and the orc camps
  assert.ok(pr.mountainsBetween(w, 262 * TILE, 30 * TILE, orcCamp(w, 0).x, orcCamp(w, 0).y));
});

test('blocked by the mountains, an orc looks for a way through, finds it, and gets its prisoner home', () => {
  const w = world(); busy(w);
  const b = oneOrc(w);
  assert.ok(!pr.waysThrough().some((wt) => pr.knowsWay(w, 'orcs', wt.id)), 'knows none to start with');
  let searched = false;
  const step = w.rivals.update.bind(w.rivals);
  w.rivals.update = (wd, dt) => { step(wd, dt); const t = pr.tripOf(b); if (t && t.searching) searched = true; };
  const took = carryHome(w, b, 266, 46);
  assert.ok(took !== null, 'home with the prisoner');
  assert.ok(searched, 'it went looking for a way through');
  const known = pr.waysThrough().filter((wt) => pr.knowsWay(w, 'orcs', wt.id));
  assert.ok(known.some((wt) => wt.id.startsWith('icefang:')), `learnt an Icefang pass (${known.map((k) => k.name)})`);
  assert.ok(!pr.knowsWay(w, 'tribe', known[0].id), 'only the orcs know it: our people still have to find it');
});

test('a way they know is remembered: the next trip goes straight for it, and it survives a save', () => {
  const w = world(); busy(w);
  const b = oneOrc(w);
  const first = carryHome(w, b, 266, 46);
  assert.ok(first !== null);
  const step = w.rivals.update.bind(w.rivals);
  let searched = false, used = null;
  w.rivals.update = (wd, dt) => { step(wd, dt); const t = pr.tripOf(b); if (t) { used = t.way.id; if (t.searching) searched = true; } };
  const again = carryHome(w, b, 264, 50);
  assert.ok(again !== null, 'home again');
  assert.ok(used, 'went by a way through');
  assert.ok(!searched, 'no searching this time: it remembered');
  assert.ok(again <= first + 5, `no slower (${first.toFixed(0)}s then ${again.toFixed(0)}s)`);
  // (it's a world flag: in every save)
  assert.ok([...w.flags].some((f) => f.startsWith('passKnown:orcs:')));
});

test('knowing two ways through, they use whichever suits the trip', () => {
  const w = world();
  for (const wt of pr.waysThrough()) if (wt.id.startsWith('icefang:')) w.flags.add(`passKnown:orcs:${wt.id}`);
  const north = pr.planTrip(w, 'orcs', 266 * TILE, 50 * TILE, 300 * TILE, 52 * TILE);
  const south = pr.planTrip(w, 'orcs', 262 * TILE, 92 * TILE, 300 * TILE, 90 * TILE);
  assert.ok(north && south && !north.searching && !south.searching);
  assert.notEqual(north.way.id, south.way.id, `${north.way.name} / ${south.way.name}`);
  assert.match(north.way.id, /Pilgrim/);
  assert.match(south.way.id, /Southwind/);
});

test('our people find their own way over the mountains too, and remember it', () => {
  const w = world(); busy(w);
  w.rivals.brutes = [];
  const h = addHuman(w, 266 * TILE, 50 * TILE, false, { role: 'gatherer' });
  h.tx = 300 * TILE; h.ty = 56 * TILE;
  let there = false;
  for (let t = 0; t < 30 * 300 && !there; t++) {
    w.nav.budget = 24000; w.elapsed += DT;
    there = moveHuman(w, h, DT) || Math.hypot(h.x - h.tx, h.y - h.ty) < 40;
  }
  assert.ok(there, `got over (${Math.round(h.x / TILE)},${Math.round(h.y / TILE)})`);
  assert.ok(pr.waysThrough().some((wt) => pr.knowsWay(w, 'tribe', wt.id)), 'and learnt the way');
});

test('a pack of several orcs can carry off several Snow People: one each', () => {
  const src = fs.readFileSync(require.resolve('./orcHunt.ts'), 'utf8');
  assert.ok(!/b\.id % 5 === 0/.test(src), 'any orc may take a prisoner');
  assert.ok(/o\.orcCaptor === b\.id/.test(src), 'but only one each');
});
