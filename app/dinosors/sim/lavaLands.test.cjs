// The Lava Kingdom takes the whole lava lands (lavaLands.ts): a river wall with gatehouses + towers, villages out
// over the burnt land, built by its subjects and the orcs who share the land in peace (orcCampLife.ts).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { TERRAIN_GEN, isWaterTile } = require('./terrain.ts');
const { TILE, MAP_W } = require('./types.ts');
const { addDino } = require('./dinos.ts');
const L = require('./lavaLands.ts');
const lava = require('./lavaFolk.ts');
const { seedOrcs, orcFolk, orcCamp } = require('./lavaOrcs.ts');
const life = require('./orcCampLife.ts');
const { inKingdomLand } = require('./kingdomSeat.ts');

function lands(seed = 4411, done = 1) {
  const w = new World(seed, false, TERRAIN_GEN);
  w.flags.add('easternRealms:1');
  w.flags.add('lavaKingdom:1');
  w.flags.add(`lavaLands:1:${done}`);
  L.landsTick(w);
  return { w, l: L.lavaLandsOf(w)[0] };
}

test('the kingdom plans a river wall up the bank, with gatehouses + towers, and villages out over the lava lands', () => {
  const { w, l } = lands();
  const wall = l.pieces.filter((p) => p.village < 0);
  assert.ok(wall.length > 40, `a long wall (${wall.length})`);
  assert.ok(wall.filter((p) => p.kind === 'gate').length >= 4, 'gatehouses');
  assert.ok(wall.filter((p) => p.kind === 'tower').length >= 4, 'towers');
  // every piece on the lava lands' bank of the river: water just to its west
  for (const p of wall) {
    const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE);
    let water = false;
    for (let dx = 1; dx <= 4; dx++) if (isWaterTile(w.terrain.tiles[ty * MAP_W + tx - dx])) water = true;
    assert.ok(water, `on the bank (${tx},${ty})`);
  }
  assert.ok(l.villages.length >= 3, `villages (${l.villages.length})`);
  for (const v of l.villages) assert.ok(v.x > L.LANDS_X * TILE, 'out on the lava lands');
  for (const a of l.villages) for (const b of l.villages) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 700, 'spread out');
  // the whole lava lands are the kingdom's
  assert.ok(l.villages.every((v) => inKingdomLand(w, 1, v.x, v.y)), 'its villages are its land');
});

test('the builders put it up a piece at a time (saved); a village\'s forge up, some subjects move in and the kingdom keeps more', () => {
  const { w, l } = lands();
  const site = L.landSite(l);
  assert.ok(site, 'something to build');
  const before = l.done;
  // a crew standing at it (on the crew: their thinking puts them there)
  const crew = [];
  for (let k = 0; k < 12; k++) {
    const d = lava.spawnLavaFolk(w, site.piece.x + 40, site.piece.y);
    d.homeX = site.piece.x; d.homeY = site.piece.y;
    crew.push(d);
  }
  // (they're a kingdom: crowned, its subjects counted)
  require('./lavaKingdom.ts').lavaKingdomTick(w);
  for (let s = 0; s < 120 && l.done === before; s++) {
    for (const d of crew) { L.landsThink(w, d); d.x = d.tx; d.y = d.ty; }
    w.elapsed += 1;
    L.landsTick(w);
  }
  assert.ok(l.done > before, 'a piece went up');
  assert.ok([...w.flags].some((f) => f === `lavaLands:1:${l.done}`), 'saved');
  // an orc nearby at leisure gets a spot at the works to help
  const next = L.landSite(l);
  const spot = L.orcWorkSpot(w, { id: 7, x: next.piece.x + 600, y: next.piece.y }, 2600);
  assert.ok(spot && Math.hypot(spot.x - next.piece.x, spot.y - next.piece.y) < 80, 'the orcs come and help build');
  // the first village's forge: done
  const fi = l.pieces.findIndex((p) => p.kind === 'forge');
  const { w: w2, l: l2 } = lands(4411, fi + 1);
  assert.equal(L.keepBonus(w2, 1), 2, 'a village keeps two more of them');
  void l2;
});

test('the orcs share the lava lands in peace: they help build by day, their camps grow, and Lava Monsters join their parties', () => {
  const w = new World(93, false, 6);
  w.flags.add('easternRealms:1');
  w.nav.sync(w);
  seedOrcs(w);
  w.rivals.started = true;
  // never at each other's throats
  const lavaD = lava.spawnLavaFolk(w, orcCamp(w, 0).x + 200, orcCamp(w, 0).y);
  const orc = orcFolk(w)[0];
  assert.equal(lava.okBrute(orc), false, 'the Lava Monsters leave orcs be');
  const rex = addDino(w, 'magmaRex', orc.x + 300, orc.y, { growth: 1 });
  const { isLavaBeast } = require('./lavaBeastKinds.ts');
  assert.ok(isLavaBeast(rex));
  // a camp that's fed and home grows
  const at = orcCamp(w, 0);
  const camp0 = orcFolk(w).filter((o) => (o.orcCamp ?? 0) === 0);
  for (const o of camp0) { o.orcHunger = 0.1; o.x = at.x; o.y = at.y + 20; }
  const n0 = camp0.length;
  w.elapsed = 10;
  life.orcBirthTick(w);
  w.elapsed += life.ORC_BIRTH + 1;
  life.orcBirthTick(w);
  assert.ok(orcFolk(w).filter((o) => (o.orcCamp ?? 0) === 0).length > n0, 'a new orc joins the camp');
  // a party on: a Lava Monster nearby (one of the guests) goes over to join in
  w.daylight = 0.1;
  let guest = null;
  for (let k = 0; k < 40 && !guest; k++) {
    const d = lava.spawnLavaFolk(w, at.x + 300 + k, at.y);
    if (d.id % 4 === 1) guest = d;
  }
  let joined = false;
  for (let s = 0; s < life.ACT_S * 6 && !joined; s++) {
    w.elapsed += 1;
    if (life.orcGuestThink(w, guest)) joined = true;
  }
  assert.ok(joined, 'a Lava Monster joins the orcs\' party');
  void lavaD;
});
