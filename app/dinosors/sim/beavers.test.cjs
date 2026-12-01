const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { makePlant } = require('./plants.ts');
const { T, TILE, MAP_W } = require('./types.ts');
const { TERRAIN_GEN } = require('./terrain.ts');
const bv = require('./beavers.ts');

function quiet(seed = 5151, gen = TERRAIN_GEN) {
  const w = new World(seed, false, gen);
  w.dinos.length = 0;
  w.weather.auto = false;
  w.weather.rain = 0;
  w.time = 12;
  w.timePaused = true;
  w.randomEvents.enabled = false;
  w.wildlife.enabled = true;
  // (the camera somewhere out of the way)
  w.view = { x0: -9000, x1: -8000, y0: -9000, y1: -8000 };
  return w;
}
const damMid = (s) => ({ x: ((s.tx0 + s.tx1 + 1) / 2) * TILE, y: s.ty * TILE + TILE / 2 });
/** A few trees by the stream for them to gnaw. */
function grove(w, s) {
  const m = damMid(s);
  // (enough wood for a whole dam wherever it is: a few spots may land where a beaver can't get at them)
  for (const [dx, dy] of [[-110, -40], [110, -30], [-130, 50], [140, 60], [-90, 120], [100, 130], [-150, 0], [150, 10], [0, 160]]) {
    const p = makePlant(w, 'broadleaf', m.x + dx, m.y + dy, 1);
    w.plants.push(p);
  }
}

test('the small streams have beaver dam sites: across the water, bank to bank, away from the camp and the volcanoes', () => {
  const w = quiet();
  const sites = bv.damSites(w);
  assert.ok(sites.length >= 3, `sites: ${sites.length}`);
  for (const s of sites) {
    for (let x = s.tx0; x <= s.tx1; x++) assert.equal(w.terrain.tiles[s.ty * MAP_W + x], T.River, 'the dam goes across stream water');
    assert.notEqual(w.terrain.tiles[s.ty * MAP_W + s.tx0 - 1], T.River, 'a bank on the west');
    assert.notEqual(w.terrain.tiles[s.ty * MAP_W + s.tx1 + 1], T.River, 'and on the east');
    assert.ok(Math.hypot(s.px - w.camp.x, s.py - w.camp.y) > 1000, 'away from camp');
    for (const v of w.volcanoes) assert.ok(Math.hypot(s.px - v.x, s.py - v.y) > 900, 'off the volcanoes');
    assert.ok(s.py < s.ty * TILE, 'the pond backs up upstream');
  }
  // the same every time
  assert.deepEqual(bv.damSites(quiet()).map((s) => [s.tx0, s.ty]), sites.map((s) => [s.tx0, s.ty]));
});

test('a pair of beavers lives at each dam, and they never lay (the land keeps their number)', () => {
  const w = quiet();
  for (let k = 0; k < 3; k++) { w.elapsed += 1; bv.beaverTick(w, 1.1); }
  const sites = bv.damSites(w);
  // (family homes past the first five wait empty for a pair to move in)
  const mains = sites.filter((s) => s.colony === s.id && !s.vacant);
  const beavers = w.dinos.filter((d) => d.species === 'beaver');
  // a pair for each family, and a grown kit for each extra dam of the first three in its complex
  assert.equal(beavers.length, mains.reduce((n, m) => n + 2 + Math.min(3, bv.colonyDams(w, m).length) - 1, 0));
  for (const d of beavers) assert.ok(mains.some((m) => Math.hypot(d.homeX - m.px, d.homeY - m.py) < 40), 'home is the main pond');
  for (const d of beavers) assert.ok(d.layT > 1e8);
});

test('like real beavers, each family builds more than one dam along its stream: a complex of ponds, each in its own section', () => {
  const w = quiet();
  const sites = bv.damSites(w);
  const mains = sites.filter((s) => s.colony === s.id);
  assert.ok(mains.length >= 3, `families: ${mains.length}`);
  assert.ok(mains.filter((m) => bv.colonyDams(w, m).length > 1).length >= 3, 'most families have several dams');
  for (const m of mains) {
    const fam = bv.colonyDams(w, m);
    assert.equal(fam[0], m, 'the main dam first');
    assert.ok(fam.length <= bv.DAMS_PER_COLONY);
    for (const a of fam) for (const b of fam) {
      if (a === b) continue;
      assert.ok(Math.abs(a.ty - b.ty) >= 7, 'each dam has its own stretch of stream');
      assert.ok(Math.hypot(a.px - m.px, a.py - m.py) < 900, 'all in the one area');
    }
  }
  // build the whole complex: every pond floods its own section, and no dam ends up under another's pond
  for (const s of sites) bv.finishDam(w, s);
  for (const s of sites) {
    for (let x = s.tx0; x <= s.tx1; x++) assert.equal(w.terrain.tiles[s.ty * MAP_W + x], T.River, 'the dam row stays stream');
    const mid = Math.floor(s.py / TILE) * MAP_W + Math.floor(s.px / TILE);
    assert.equal(w.terrain.tiles[mid], T.Shallow, 'its pond');
    assert.equal(!!bv.lodgeOf(s), s.colony === s.id, 'only the main pond has the lodge');
  }
});

test('with the main dam up, the family moves on to the next dam of their complex', () => {
  const w = quiet();
  const main = bv.damSites(w).find((m) => bv.colonyDams(w, m).length > 1);
  bv.finishDam(w, main);
  const next = bv.workSite(w, main);
  assert.ok(next && next !== main && next.colony === main.id, 'the next dam');
  grove(w, next);
  w.nav.sync(w);
  for (let k = 0; k < 10 * 240 && next.sticks < 3; k++) w.update(0.1);
  assert.ok(next.sticks >= 3, `sticks going into the second dam (${next.sticks})`);
});

test('they gnaw sticks off trees by the stream, carry them back and build the dam up, stick by stick', () => {
  const w = quiet();
  const s = bv.damSites(w)[0];
  grove(w, s);
  w.nav.sync(w);
  let carried = false;
  for (let k = 0; k < 10 * 240 && !s.done; k++) {
    w.update(0.1);
    if (w.dinos.some((d) => bv.beaverHolding(d) === 'stick')) carried = true;
  }
  assert.ok(carried, 'a stick in its teeth');
  assert.ok(s.done, `the dam got built (${s.sticks}/${bv.DAM_STICKS} sticks)`);
});

test('a finished dam backs the stream up into a pond, with fish in it', () => {
  const w = quiet();
  const s = bv.damSites(w)[0];
  const mid = Math.floor(s.py / TILE) * MAP_W + Math.floor(s.px / TILE);
  const before = w.terrain.tiles[mid];
  assert.notEqual(before, T.Shallow);
  bv.finishDam(w, s);
  assert.equal(w.terrain.tiles[mid], T.Shallow, 'the land behind the dam is under water');
  let pond = 0;
  for (let y = s.ty - 6; y < s.ty; y++) for (let x = s.tx0 - 5; x <= s.tx1 + 5; x++) if (w.terrain.tiles[y * MAP_W + x] === T.Shallow && w.terrain.base[y * MAP_W + x] !== T.Shallow) pond++;
  assert.ok(pond >= 8, `a pond (${pond} tiles)`);
  assert.ok(w.terrain.tiles[s.ty * MAP_W + s.tx0] === T.River, 'the dam row itself stays the stream');
  const fish = w.schools.find((f) => f.pond === s.id);
  assert.ok(fish && fish.n > 0, 'fish move in');
  // they swim about in it and stay in it
  for (let k = 0; k < 600; k++) w.update(0.1);
  assert.ok(bv.inPond(s, fish.x, fish.y) || Math.hypot(fish.x - s.px, fish.y - s.py) < s.rx * 1.4, 'still in the pond');
  assert.ok(bv.lodgeOf(s), 'and the beavers have a lodge in it');
});

test('the beavers dive for the pond\'s fish, catch them and sit and eat them; the fish come back', () => {
  const w = quiet();
  const s = bv.damSites(w)[0];
  bv.finishDam(w, s);
  for (let k = 0; k < 3; k++) { w.elapsed += 1; bv.beaverTick(w, 1.1); }
  const fish = w.schools.find((f) => f.pond === s.id);
  const n0 = fish.n;
  let dived = false, ate = false, low = n0;
  for (let k = 0; k < 10 * 120 && !ate; k++) {
    w.update(0.1);
    for (const d of w.dinos) {
      if (bv.beaverDiving(d)) dived = true;
      if (bv.beaverHolding(d) === 'fish') ate = true;
    }
    low = Math.min(low, fish.n);
  }
  assert.ok(dived, 'dived');
  assert.ok(ate, 'caught one and is eating it');
  assert.ok(low < n0, 'one fewer fish');
  const after = fish.n;
  fish.n = 0;
  let back = 0;
  for (let k = 0; k < 10 * 70; k++) { w.update(0.1); back = Math.max(back, fish.n); }
  assert.ok(back > 0, `the fish come back (${after} → 0 → ${back})`);
});

test('a save keeps the pond: the dam is finished on loading, and its fish are back', () => {
  const w = quiet();
  const s = bv.damSites(w)[0];
  bv.finishDam(w, s);
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  loaded.view = { x0: -9000, x1: -8000, y0: -9000, y1: -8000 };
  const s2 = bv.damSites(loaded).find((x) => x.tx0 === s.tx0 && x.ty === s.ty);
  assert.ok(s2, 'the same dam site');
  assert.ok(s2.done, 'finished');
  loaded.elapsed += 2;
  bv.beaverTick(loaded, 1.1);
  assert.ok(loaded.schools.some((f) => f.pond === s2.id), 'with its fish');
});

test('the Dinos tool puts down any animal by hand (even past the wild cap); a hand-placed beaver joins the nearest dam; and a wild one can be attacked', () => {
  const { DEFAULT_TOOL, applyTool } = require('../game/tools.ts');
  const { addHuman } = require('./humans.ts');
  const { inferCommand } = require('./tasks.ts');
  const w = quiet();
  const s = bv.damSites(w)[0];
  assert.ok(s, 'a dam site');
  assert.ok(!w.unlocked.has('beaver'), 'not met in the wild yet');
  // fill the world past the wild cap first
  for (let i = 0; i < 400 && w.dinos.length < 140; i++) w.spawnDino('compy', w.camp.x + (i % 20) * 30, w.camp.y + 600 + Math.floor(i / 20) * 30, true);
  assert.ok(w.dinos.length >= 140, `past the wild cap (${w.dinos.length})`);
  const n0 = w.dinos.length;
  const x = s.px + 4 * TILE, y = s.py + 3 * TILE;
  assert.ok(applyTool(w, { ...DEFAULT_TOOL, id: 'dino', species: 'beaver' }, x, y, false), 'placed');
  assert.equal(w.dinos.length, n0 + 1);
  const b = w.dinos[w.dinos.length - 1];
  assert.equal(b.species, 'beaver');
  assert.ok(w.unlocked.has('beaver'), 'placing it counts as finding it');
  assert.ok(Math.hypot(b.homeX - s.px, b.homeY - s.py) < 40, 'it took the dam as home');
  // a wild animal: people can be sent at it
  const people = [0, 1, 2].map((i) => addHuman(w, b.x + 80 + i * 10, b.y));
  const cmd = inferCommand(w, people, b.x, b.y - b.z, { dino: b, human: null, dragon: null });
  assert.ok(cmd, 'an order against it');
});

test('a Lava Monster standing by a beaver dam burns it down: the pond drains, the fish go, and the beavers start again', () => {
  const lava = require('./lavaFolk.ts');
  const w = quiet(5152);
  const s = bv.damSites(w)[0];
  assert.ok(s);
  bv.finishDam(w, s);
  const mid = Math.floor(s.py / TILE) * MAP_W + Math.floor(s.px / TILE);
  assert.equal(w.terrain.tiles[mid], T.Shallow, 'the pond is up');
  assert.ok(w.schools.some((f) => f.pond === s.id), 'fish in it');
  // one stands on the bank right beside the dam
  const bank = (s.tx1 + 1) * TILE + 14;
  const d = lava.spawnLavaFolk(w, bank, s.ty * TILE + TILE / 2);
  d.think = 1e9;
  for (let i = 0; i < 20 && s.sticks > 0; i++) {
    d.x = bank; d.y = s.ty * TILE + TILE / 2;
    bv.burnTick(w, s, 1);
  }
  assert.equal(s.sticks, 0, 'burnt away');
  assert.equal(s.done, false, 'no dam any more');
  assert.notEqual(w.terrain.tiles[mid], T.Shallow, 'the pond drained');
  assert.equal(w.terrain.tiles[mid], w.terrain.base[mid], 'back to how the land was');
  assert.ok(!w.schools.some((f) => f.pond === s.id), 'the fish went with the water');
  // far off, it does nothing to another dam
  const s2 = bv.damSites(w).find((o) => o !== s);
  if (s2) {
    bv.finishDam(w, s2);
    bv.burnTick(w, s2, 1);
    assert.ok(s2.done, 'a dam with no Lava Monster by it stands');
  }
});


test('beaver clans grow: kits are born while the ponds have room, a bigger clan builds more dams and raises them (bigger ponds), and a crowded one sends a pair off to a new home', () => {
  const w = quiet(5153);
  for (let k = 0; k < 3; k++) { w.elapsed += 1; bv.beaverTick(w, 1.1); }
  const sites = bv.damSites(w);
  const main = sites.find((s) => s.colony === s.id && !s.vacant && bv.colonyDams(w, s).length >= 2);
  assert.ok(main, 'a family');
  // family size decides how many dams and how high
  assert.equal(bv.damsFor(2), 3, 'a pair builds three');
  assert.ok(bv.damsFor(8) > 3, 'a big clan builds more');
  assert.equal(bv.levelFor(2, true), 1);
  assert.equal(bv.levelFor(7, true), bv.MAX_LEVEL, 'a big clan raises its main dam all the way');
  // their ponds (the first three dams): room for kits
  for (const s of bv.colonyDams(w, main).slice(0, 3)) bv.finishDam(w, s);
  const n0 = bv.clanSize(w, main);
  assert.ok(bv.clanRoom(w, main) > n0, 'room to grow');
  for (let t = 0; t < 900; t += 1.1) { w.elapsed += 1.1; bv.beaverTick(w, 1.1); }
  const n1 = bv.clanSize(w, main);
  assert.ok(n1 > n0, `kits were born (${n0} → ${n1})`);
  assert.ok(n1 <= bv.clanRoom(w, main), 'never past what the ponds can feed');
  // raise the main dam: the pond spreads out bigger, and it reloads at that size
  const mid = Math.floor(main.py / TILE) * MAP_W + Math.floor(main.px / TILE);
  const rx0 = main.rx;
  if (bv.canRaise(w, main)) {
    assert.ok(bv.raiseDam(w, main), 'raised');
    assert.equal(main.level, 2);
    assert.ok(main.rx > rx0, 'bigger pond');
    const edge = Math.floor(main.py / TILE) * MAP_W + Math.floor((main.px + rx0 * 1.18) / TILE);
    assert.equal(w.terrain.tiles[edge], T.Shallow, 'the water spread out');
    const { World } = require('./world.ts');
    const back = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    const again = bv.damSites(back).find((s) => s.id === main.id);
    assert.equal(again.level, 2, 'a raised dam is still raised after a save');
  }
  assert.equal(w.terrain.tiles[mid], T.Shallow);
  // a crowded clan: a grown pair moves to an empty home
  const free = sites.find((s) => s.colony === s.id && s.vacant);
  if (free) {
    for (const s of bv.colonyDams(w, main)) bv.finishDam(w, s);
    while (bv.clanSize(w, main) < Math.max(6, bv.clanRoom(w, main))) {
      const d = require('./dinos.ts').addDino(w, 'beaver', main.px, main.py + 60, { growth: 1, homeX: main.px, homeY: main.py });
      d.layT = 1e9;
    }
    for (let t = 0; t < 400 && free.vacant; t += 1.1) { w.elapsed += 1.1; bv.beaverTick(w, 1.1); }
    assert.equal(free.vacant, false, 'someone moved in');
    assert.ok(bv.clanSize(w, free) >= 2, 'a pair lives there now');
  }
});

/** A new little river dug across open grass, well away from camp, the volcanoes and every dam: its middle (tiles). */
function newRiver(w) {
  const sites = bv.damSites(w);
  for (let cy = 20; cy < 100; cy += 3) for (let cx = 20; cx < MAP_W - 20; cx += 3) {
    const x = cx * TILE, y = cy * TILE;
    if (Math.hypot(x - w.camp.x, y - w.camp.y) < 1600 || w.volcanoes.some((v) => Math.hypot(x - v.x, y - v.y) < 1200)) continue;
    if (sites.some((s) => Math.hypot(s.px - x, s.py - y) < 900)) continue;
    let ok = true;
    for (let dy = -8; dy <= 8 && ok; dy++) for (let dx = -7; dx <= 7 && ok; dx++) if (w.terrain.tiles[(cy + dy) * MAP_W + cx + dx] !== T.Grass) ok = false;
    if (!ok) continue;
    for (let dy = -8; dy <= 8; dy++) for (const dx of [0, 1]) w.terrain.setTile(cx + dx, cy + dy, T.River);
    w.nav.sync(w);
    return { cx, cy };
  }
  return null;
}

test('beavers at a new river (one with no dam) settle it and build a dam across it', () => {
  const w = quiet();
  const r = newRiver(w);
  assert.ok(r, 'somewhere to dig a river');
  const { addDino } = require('./dinos.ts');
  const bank = { x: (r.cx - 1) * TILE, y: r.cy * TILE };
  const a = addDino(w, 'beaver', bank.x, bank.y, { growth: 1, homeX: bank.x, homeY: bank.y, hunger: 0, thirst: 0 });
  const b = addDino(w, 'beaver', bank.x - 30, bank.y + 20, { growth: 1, homeX: bank.x, homeY: bank.y, hunger: 0, thirst: 0 });
  w.update(1 / 30);
  assert.equal(bv.beaverThink(w, a), true, 'it gets to work');
  const site = bv.damSites(w).find((s) => Math.hypot(s.px - a.homeX, s.py - a.homeY) < 4);
  assert.ok(site, 'a dam site on the new river is home now');
  for (let x = site.tx0; x <= site.tx1; x++) assert.equal(w.terrain.tiles[site.ty * MAP_W + x], T.River, 'across the new river');
  assert.ok(Math.hypot(b.homeX - site.px, b.homeY - site.py) < 4, 'its mate settles with it');
  assert.ok([...w.flags].some((f) => f.startsWith('beaverRiver:')), 'remembered in the save');
  // and they build it
  grove(w, site);
  for (let k = 0; k < 30 * 150 && !site.done; k++) w.update(1 / 30);
  assert.ok(site.sticks >= 3 || site.done, `sticks in (${site.sticks})`);
});

test('a beaver put down by hand at a new river builds there, not at a far-off dam', () => {
  const w = quiet();
  const r = newRiver(w);
  assert.ok(r);
  const { addDino } = require('./dinos.ts');
  const d = addDino(w, 'beaver', (r.cx + 3) * TILE, r.cy * TILE, { growth: 1, hunger: 0, thirst: 0 });
  assert.equal(bv.adoptDam(w, d), true);
  assert.ok(Math.hypot(d.homeX - (r.cx + 1) * TILE, d.homeY - (r.cy - 3) * TILE) < 260, 'home is the new river');
});

test('an established pair moved to a new river settles there and completes a dam', () => {
  const w = quiet();
  const old = bv.damSites(w)[0];
  const r = newRiver(w); assert.ok(r);
  const { addDino } = require('./dinos.ts');
  const pair = [0, 1].map(i => addDino(w, 'beaver', old.px + 20 * i, old.py, { growth: 1, homeX: old.px, homeY: old.py, hunger: 0, thirst: 0 }));
  grove(w, old); w.nav.sync(w);
  bv.beaverThink(w, pair[0]); // start a job at the old home before moving
  old.sticks = 4;
  for (const [i, d] of pair.entries()) { d.x = (r.cx - 1) * TILE - i * 25; d.y = r.cy * TILE; d.think = 0; }
  bv.beaverThink(w, pair[0]);
  const site = bv.damSites(w).find(s => Math.hypot(s.px - pair[0].homeX, s.py - pair[0].homeY) < 4);
  assert.ok(site && site.id !== old.id, 'the relocated beaver claims the new river');
  assert.equal(bv.damSites(w).find(s => s === old)?.sticks, 4, 'the old dam keeps its construction progress');
  assert.ok(pair.every(d => Math.hypot(d.homeX - site.px, d.homeY - site.py) < 4), 'the displaced mate settles too');
  grove(w, site); w.nav.sync(w);
  // (time enough to fetch every stick, however far the trees are from the new river)
  for (let k = 0; k < 10 * 450 && !site.done; k++) w.update(0.1);
  assert.ok(site.done, `the pair completes its new dam (${site.sticks}/${bv.DAM_STICKS})`);
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.ok(bv.damSites(loaded).some(s => s.ty === site.ty && s.tx0 === site.tx0 && s.done), 'the new dam survives saving');
});

test('foraging away from the main pond does not abandon the family dam', () => {
  const w = quiet(); const home = bv.damSites(w)[0];
  const { addDino } = require('./dinos.ts');
  const d = addDino(w, 'beaver', home.px + 250, home.py, { growth: 1, homeX: home.px, homeY: home.py });
  grove(w, home); w.nav.sync(w); bv.beaverThink(w, d);
  assert.equal(d.homeX, home.px); assert.equal(d.homeY, home.py);
  assert.equal([...w.flags].filter(f => f.startsWith('beaverRiver:')).length, 0);
});
