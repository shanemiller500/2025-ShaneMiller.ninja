// Phase 3 of the fun roadmap: world mysteries, master sky watchers, Great Works, the Sky Stone.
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
const { addHuman } = require(path.join(root, 'sim', 'humans.ts'));
const { MYSTERY } = require(path.join(root, 'sim', 'mysteries.ts'));
const { SKY_LORE } = require(path.join(root, 'sim', 'skyLore.ts'));
const { SKY_STONE } = require(path.join(root, 'sim', 'skyStone.ts'));
const { GREAT_WORK, greatWorkBlock } = require(path.join(root, 'sim', 'greatWorks.ts'));
const { SKY_LEVELS } = require(path.join(root, 'sim', 'sky.ts'));
const { discoveryMarks } = require(path.join(root, 'sim', 'discovery.ts'));
const { museumTip } = require(path.join(root, 'sim', 'museum.ts'));
const { TILE } = require(path.join(root, 'sim', 'types.ts'));

function world(seed) {
  const w = new World(seed, false);
  w.dinos.length = 0;
  w.randomEvents.enabled = false;
  w.weather.auto = false;
  w.timePaused = true;
  w.time = 12;
  w.day = 4;
  w.tribe.planT = Infinity;
  w.dragons.timer = Infinity;
  return w;
}
function people(w, n, x = w.camp.x, y = w.camp.y + 40) {
  const hs = [];
  for (let i = 0; i < n; i++) hs.push(addHuman(w, x + (i % 6) * 14, y + Math.floor(i / 6) * 14));
  return hs;
}
/** run the discovery systems only, one second at a time (they tick once a second) */
function discoveryFor(w, secs, dt = 1) {
  for (let t = 0; t < secs; t += dt) {
    w.elapsed += dt;
    w.discovery.update(w, dt);
  }
}
function building(w, kind, dx, dy, w_ = 3, h_ = 3) {
  const tx = Math.floor((w.camp.x + dx) / TILE), ty = Math.floor((w.camp.y + dy) / TILE);
  const b = { id: w.nextId(), kind, tx, ty, x: (tx + w_ / 2) * TILE, y: (ty + h_) * TILE - TILE / 2, built: 1, hp: 900, have: {} };
  w.colony.buildings.push(b);
  w.colony.version++;
  return b;
}
const heads = (w) => w.events.filter((e) => e.type === 'toast' && e.major).map((e) => e.text);
const master = (w) => { w.sky.knowledge = SKY_LEVELS[SKY_LEVELS.length - 1].at + 1; };
/** step the sky lore to a game day + hour */
function at(w, day, hour) {
  w.day = day;
  w.time = hour;
  discoveryFor(w, 1);
}
/** the world dice, untouched? (the next few rolls match a twin world's) */
function sameDice(a, b) {
  for (let i = 0; i < 5; i++) assert.equal(a.rng(), b.rng());
}

/* ------------------------------ sky lore ------------------------------ */

test('master sky watchers foretell an eclipse a day ahead; at noon the daylight dims, and it is on its own dice', () => {
  const w = world(9101);
  const twin = world(9101);
  discoveryFor(w, 2);
  assert.equal(w.discovery.skyLore.next, null, 'nothing below the top level');
  master(w);
  discoveryFor(w, 2);
  const e = w.discovery.skyLore.next;
  assert.equal(e.kind, 'eclipse', 'the first sky event is always an eclipse');
  assert.equal(e.day, w.day + 2);
  at(w, e.day - 1, 9);
  assert.ok(heads(w).some((t) => /ECLIPSE tomorrow/.test(t)), 'told a day ahead');
  at(w, e.day, 12);
  assert.ok(w.discovery.skyLore.eclipse(w) > SKY_LORE.eclipseDepth * 0.9, 'dark at noon');
  sameDice(w, twin);
  w.timePaused = false;
  w.timeSpeed = 0;
  w.update(0.01);
  assert.ok(w.daylight < 0.6, `the day is dim (${w.daylight})`);
  assert.ok(heads(w).some((t) => /^ECLIPSE!/.test(t)));
  assert.ok(w.discoveries.has('eclipse'));
  assert.equal(w.discovery.skyLore.seen.eclipse, 1);
  // it stays dark through the eclipse (the next sky isn't planned till it has passed)
  w.timePaused = true;
  at(w, e.day, 12.2);
  assert.ok(w.discovery.skyLore.eclipse(w) > 0.3, 'still dark a little after noon');
  at(w, e.day, 13);
  assert.equal(w.discovery.skyLore.eclipse(w), 0);
  assert.notEqual(w.discovery.skyLore.next, e, 'then the next sky is planned');
});

test('later skies: auroras + lines of falling stars come every few days; the stars leave star-iron, away from people', () => {
  const w = world(9102);
  master(w);
  people(w, 4);
  const kinds = new Set();
  for (let i = 0; i < 12; i++) {
    discoveryFor(w, 1);
    const e = w.discovery.skyLore.next;
    kinds.add(e.kind);
    at(w, e.day, 23.5);
    if (e.kind === 'aurora') assert.ok(w.discovery.skyLore.aurora(w) > 0.5, 'the aurora glows at night');
    at(w, e.day + 2, 6);
  }
  assert.ok(kinds.size >= 2, [...kinds].join());
  if (w.discovery.skyLore.seen.meteorLine) {
    const line = w.discovery.skyLore.line;
    assert.ok(line);
    assert.ok(w.discovery.museum.has('wonder:starIron'));
    for (const h of w.humans) assert.ok(Math.hypot(h.x - line.x, h.y - line.y) > 300);
  }
});

/* ------------------------------ Great Works ------------------------------ */

test('Great Works: the observatory waits for Season reckoning, one of each; built, the watchers learn twice as fast and read the deep sky a level sooner', () => {
  const w = world(9103);
  assert.match(greatWorkBlock(w, 'observatory'), /Season reckoning/);
  w.sky.knowledge = SKY_LEVELS[GREAT_WORK.observatorySky].at;
  assert.equal(greatWorkBlock(w, 'observatory'), null);
  assert.equal(w.discovery.skyLore.ready(w), false);
  building(w, 'observatory', 300, -300);
  assert.match(greatWorkBlock(w, 'observatory'), /one of a kind/);
  assert.equal(w.discovery.skyLore.ready(w), true, 'one level sooner with the observatory');
  discoveryFor(w, 4);
  assert.ok(w.discoveries.has('observatory') === false, 'one already standing on load is not news');
  assert.equal(w.discovery.greatWorks.view(w).find((g) => g.id === 'observatory').built, true);
});

test('a Great Work finished in play is news: a headline, a sticker, a festival asked for', () => {
  const w = world(9104);
  discoveryFor(w, 4);
  w.sky.knowledge = SKY_LEVELS[GREAT_WORK.observatorySky].at;
  building(w, 'observatory', 300, -300);
  discoveryFor(w, 4);
  assert.ok(w.discoveries.has('observatory'));
  assert.ok(heads(w).some((t) => /GREAT WORK: the Grand Observatory/.test(t)));
});

test('the Hall of Wonders: needs a Trophy Hall worth 100; then the collection is worth a quarter more and tips can double', () => {
  const w = world(9105);
  assert.match(greatWorkBlock(w, 'wonderHall'), /Trophy Hall first/);
  building(w, 'museum', -300, -300, 4, 3);
  const m = w.discovery.museum;
  for (let i = 0; i < 12; i++) m.add(w, `artifact:thing${i}`, 'artifact', `Thing ${i}`, '🏺');
  const before = m.value(w);
  if (before < GREAT_WORK.wonderValue) assert.match(greatWorkBlock(w, 'wonderHall'), /worth 100/);
  for (let i = 0; i < 20; i++) m.add(w, `alpha:x${i}`, 'alpha', `Skull ${i}`, '💀');
  const v = m.value(w);
  assert.ok(v >= GREAT_WORK.wonderValue);
  assert.equal(greatWorkBlock(w, 'wonderHall'), null);
  const tip = museumTip(w);
  building(w, 'wonderHall', 300, 300, 6, 4);
  assert.equal(m.value(w), Math.round(v * GREAT_WORK.wonderMul));
  assert.ok(museumTip(w) >= tip);
});

/* ------------------------------ the Humming Stones ------------------------------ */

test('the Humming Stones: a found crystal hums → listening (researchers twice as fast) → the chamber → Resonance notes + the Singing Crystal', () => {
  const w = world(9106);
  discoveryFor(w, 2);
  assert.equal(w.discovery.mysteries.stage('humming'), 0, 'no crystal found, no mystery');
  const n = { id: w.nextId(), kind: 'crystal', x: w.camp.x + 900, y: w.camp.y + 200, amount: 5, max: 5, found: true, variant: 0 };
  w.colony.nodes.push(n);
  discoveryFor(w, 2);
  assert.equal(w.discovery.mysteries.stage('humming'), 1);
  assert.ok(discoveryMarks(w).some((m) => m.kind === 'mystery' && Math.abs(m.x - n.x) < 1), 'a "?" on the map');
  const [h] = people(w, 1, n.x, n.y);
  h.role = 'researcher';
  discoveryFor(w, MYSTERY.listen / 2 + 2);
  assert.equal(w.discovery.mysteries.stage('humming'), 2, 'a researcher hears it in half the time');
  // the chamber surfaces, the Resonance is chosen; someone takes the song there
  w.civ.chamberX = w.camp.x - 600;
  w.civ.chamberY = w.camp.y;
  w.civ.path = 'resonance';
  discoveryFor(w, 2);
  assert.equal(w.discovery.mysteries.stage('humming'), 2);
  h.x = w.civ.chamberX + 20;
  h.y = w.civ.chamberY;
  discoveryFor(w, 2);
  assert.ok(w.discovery.mysteries.solved('humming'));
  assert.ok(w.civ.tuned.has('crystal') && w.civ.tuned.has('quartz'));
  assert.ok(w.discovery.museum.has('wonder:singingCrystal'));
  assert.ok(w.discoveries.has('mysteryHumming') && w.discoveries.has('mystery'));
});

/* ------------------------------ the Giant Bones ------------------------------ */

test('the Giant Bones: three fossil sets draw a map → a hidden bone bed → five digs → the giant skeleton', () => {
  const w = world(9107);
  const m = w.discovery.museum;
  m.sets.add('a');
  discoveryFor(w, 2);
  assert.equal(w.discovery.mysteries.stage('giantBones'), 1);
  m.sets.add('b');
  m.sets.add('c');
  discoveryFor(w, 2);
  const s = w.discovery.mysteries.state.giantBones;
  assert.equal(s.stage, 2);
  const bed = w.discovery.mysteries.bed(w);
  assert.ok(bed && bed.kind === 'fossil' && bed.found, 'the hidden bed is on the map');
  assert.ok(w.nav.passable('human', bed.x, bed.y));
  const pieces = m.pieces.size;
  for (let i = 0; i < MYSTERY.digs * 2 && s.digs !== MYSTERY.digs; i++) {
    const n = w.discovery.mysteries.bed(w);
    if (n) w.colony.mine(w, n);
    else discoveryFor(w, 1);
  }
  assert.equal(s.digs, MYSTERY.digs);
  assert.equal(m.pieces.size, pieces, 'the giant bones are not ordinary fossils');
  discoveryFor(w, 2);
  assert.ok(w.discovery.mysteries.solved('giantBones'));
  assert.ok(m.has('wonder:giantSkeleton'));
  assert.ok(w.discoveries.has('mysteryBones'));
});

test('the hidden bone bed comes back if its deposit goes missing before it is dug out', () => {
  const w = world(9108);
  ['a', 'b', 'c'].forEach((k) => w.discovery.museum.sets.add(k));
  discoveryFor(w, 4);
  const s = w.discovery.mysteries.state.giantBones;
  const bed = w.discovery.mysteries.bed(w);
  assert.ok(bed);
  w.colony.nodes = w.colony.nodes.filter((n) => n !== bed);
  assert.equal(w.discovery.mysteries.bed(w), null);
  discoveryFor(w, 2);
  assert.equal(s.stage, 2);
  assert.ok(w.discovery.mysteries.bed(w), 'placed again');
});

/* ------------------------------ the Sky Eye + the Sky Stone ------------------------------ */

function skyEyeReady(seed) {
  const w = world(seed);
  master(w);
  discoveryFor(w, 2);
  const e = w.discovery.skyLore.next;
  at(w, e.day, 12);
  return w;
}

test('the Sky Eye: the eclipse points at the Eye or the fire mountain → keep watch there by night → the Sky Stone is seen', () => {
  const w = skyEyeReady(9109);
  const s = w.discovery.mysteries.state.skyEye;
  assert.equal(s.stage, 2);
  assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y));
  assert.ok(heads(w).some((t) => /burning EYE/.test(t)));
  // a watcher there by day does nothing; by night, the stone is seen
  const [h] = people(w, 1, s.x, s.y);
  discoveryFor(w, 2);
  assert.equal(s.stage, 2);
  w.time = 1;
  w.daylight = 0.05;
  discoveryFor(w, 2);
  assert.ok(w.discovery.mysteries.solved('skyEye'));
  assert.equal(w.discovery.skyStone.phase, 'seen');
  assert.ok(w.discoveries.has('skyStoneSeen'));
  assert.ok(h);
});

test('the Sky Stone: letting it pass ends it quietly, and nothing ever falls on its own', () => {
  const w = world(9110);
  w.discovery.skyStone.reveal(w);
  for (let d = 0; d < 20; d++) at(w, w.day + 1, 13);
  assert.equal(w.extinction.phase, 'idle', 'never forced');
  w.discovery.skyStone.callOff(w);
  assert.equal(w.discovery.skyStone.phase, 'passed');
});

test('the Sky Stone: prepare → daily countdown → allies → at noon the existing asteroid strikes (own dice) → a new age', () => {
  const w = world(9111);
  const twin = world(9111);
  people(w, 5);
  people(twin, 5);
  const S = w.discovery.skyStone;
  S.reveal(w);
  assert.match(S.callAllies(w), /Begin preparing/);
  S.begin(w);
  assert.equal(S.impactDay, w.day + SKY_STONE.days);
  // a friendly neighbour
  const friend = w.diplomacy.settlements(w)[0];
  let allies = 0;
  if (friend) {
    w.diplomacy.known.add(friend.id);
    w.diplomacy.relation('us', friend.id).score = 50;
    const food = w.camp.stock.cooked;
    assert.match(S.callAllies(w), /sent help/);
    assert.equal(w.camp.stock.cooked, food + SKY_STONE.allyFood);
    assert.match(S.callAllies(w), /already/);
    allies = 1;
  }
  assert.equal(S.readiness(w).find((r) => r.id === 'allies').ok, !!allies);
  at(w, w.day + 1, 8);
  assert.ok(heads(w).some((t) => /Sky Stone is \d+ days away/.test(t)));
  at(w, S.impactDay, 11);
  assert.equal(w.extinction.phase, 'idle');
  at(w, S.impactDay, 12);
  assert.equal(w.extinction.phase, 'omen', 'the existing asteroid strike runs');
  assert.equal(S.phase, 'falling');
  // the strike's own dice: the world's dice untouched
  for (let i = 0; i < 5; i++) assert.equal(w.rng(), twin.rng());
  // when it's over
  w.extinction.phase = 'ended';
  w.extinction.stats.peopleLost = 2;
  discoveryFor(w, 2);
  assert.equal(S.phase, 'after');
  assert.equal(S.result.peopleBefore - S.result.peopleLost, w.extinction.stats.peopleBefore - 2);
  assert.ok(w.discovery.museum.has('wonder:skyStoneShard'));
  assert.ok(w.discoveries.has('skyStoneSurvived'));
  assert.ok(heads(w).some((t) => /A NEW AGE/.test(t)));
});

test('with the Grand Observatory the Sky Stone is seen 3 days sooner (more days to prepare)', () => {
  const w = world(9112);
  w.sky.knowledge = SKY_LEVELS[GREAT_WORK.observatorySky].at;
  building(w, 'observatory', 300, -300);
  w.discovery.skyStone.reveal(w);
  w.discovery.skyStone.begin(w);
  assert.equal(w.discovery.skyStone.impactDay, w.day + SKY_STONE.days + GREAT_WORK.stoneDays);
});

/* ------------------------------ saves ------------------------------ */

test('mysteries, sky lore and the Sky Stone survive save + load; a save from before Phase 3 loads with none started', () => {
  const w = skyEyeReady(9113);
  ['a', 'b', 'c'].forEach((k) => w.discovery.museum.sets.add(k));
  discoveryFor(w, 3);
  w.discovery.skyStone.reveal(w);
  w.discovery.skyStone.begin(w);
  const data = JSON.parse(JSON.stringify(w.serialize()));
  const l = World.deserialize(data);
  assert.equal(l.discovery.mysteries.stage('skyEye'), w.discovery.mysteries.stage('skyEye'));
  assert.equal(l.discovery.mysteries.stage('giantBones'), 2);
  assert.ok(l.discovery.mysteries.bed(l), 'the bone bed is found again after loading');
  assert.equal(l.discovery.skyStone.phase, 'countdown');
  assert.equal(l.discovery.skyStone.impactDay, w.discovery.skyStone.impactDay);
  assert.equal(l.discovery.skyLore.made, w.discovery.skyLore.made);
  delete data.discovery.mysteries;
  delete data.discovery.skyLore;
  delete data.discovery.skyStone;
  const old = World.deserialize(data);
  assert.equal(old.discovery.mysteries.stage('humming'), 0);
  assert.equal(old.discovery.skyStone.phase, 'none');
  assert.equal(old.discovery.skyLore.next, null);
  delete data.discovery;
  const older = World.deserialize(data);
  assert.equal(older.discovery.skyStone.phase, 'none');
});
