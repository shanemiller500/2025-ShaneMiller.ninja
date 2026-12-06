// Phase 1 of the fun roadmap: headlines, hero titles, tribe morale, festivals, the Ages, the chief's requests.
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
const { hitDino } = require(path.join(root, 'sim', 'tribe.ts'));
const heroes = require(path.join(root, 'sim', 'heroes.ts'));
const ages = require(path.join(root, 'sim', 'ages.ts'));
const { FESTIVAL, festivalThink, danceSpot } = require(path.join(root, 'sim', 'festival.ts'));
const { HEADLINE_GAP } = require(path.join(root, 'sim', 'headlines.ts'));
const { MORALE } = require(path.join(root, 'sim', 'morale.ts'));
const { REQUESTS } = require(path.join(root, 'sim', 'requests.ts'));

function world(seed) {
  const w = new World(seed, false);
  w.dinos.length = 0;
  w.randomEvents.enabled = false;
  w.weather.auto = false;
  w.timePaused = true;
  w.time = 12;
  w.tribe.planT = Infinity;
  w.dragons.timer = Infinity;
  return w;
}
function people(w, n) {
  const hs = [];
  for (let i = 0; i < n; i++) hs.push(addHuman(w, w.camp.x + (i % 6) * 14, w.camp.y + 40 + Math.floor(i / 6) * 14));
  return hs;
}
const toasts = (w) => w.events.filter((e) => e.type === 'toast');
const majors = (w) => toasts(w).filter((e) => e.major);
/** run the purpose systems only, `secs` seconds in 0.5 s steps */
function purposeFor(w, secs) {
  for (let t = 0; t < secs; t += 0.5) {
    w.elapsed += 0.5;
    w.purpose.update(w, 0.5);
  }
}

/* ------------------------------ headlines ------------------------------ */

test('a headline is a big-event message; the same one again soon after goes out as an ordinary message', () => {
  const w = world(9101);
  w.events.length = 0;
  w.headline('🌋', 'ERUPTION! Everybody run!', 100, 200);
  assert.equal(majors(w).length, 1);
  assert.deepEqual({ x: majors(w)[0].x, y: majors(w)[0].y }, { x: 100, y: 200 }, 'it keeps its place, for the 📍');
  w.headline('🌋', 'ERUPTION! Everybody run!', 100, 200);
  assert.equal(majors(w).length, 1, 'a repeat inside the gap is not a second banner');
  assert.equal(toasts(w).length, 2, '…but it still reaches the message list');
  w.elapsed += HEADLINE_GAP + 1;
  w.headline('🌋', 'ERUPTION! Everybody run!', 100, 200);
  assert.equal(majors(w).length, 2, 'after the gap it is big news again');
});

test('big existing events now arrive as headlines: an alpha falling', () => {
  const w = world(9102);
  const [h] = people(w, 1);
  const d = w.spawnDino('raptor', h.x + 40, h.y);
  d.tier = 2;
  w.update(0.05);
  w.events.length = 0;
  hitDino(w, d, 1e6, h.x, h.y, h);
  assert.ok(majors(w).some((e) => e.text.includes('ALPHA')), 'the alpha going down is a big event');
});

/* -------------------------------- heroes -------------------------------- */

test('three predator kills earn a name; a greater deed replaces it; a lesser one never does', () => {
  const w = world(9103);
  const [h] = people(w, 1);
  w.events.length = 0;
  heroes.creditDeed(w, h, 'predator');
  heroes.creditDeed(w, h, 'predator');
  assert.equal(w.purpose.heroes.titleOf(h.id), null, 'two is not enough');
  heroes.creditDeed(w, h, 'predator');
  assert.equal(w.purpose.heroes.titleOf(h.id).title, 'Raptorbane');
  assert.equal(heroes.heroName(w, h), `${h.name} Raptorbane`);
  assert.ok(majors(w).some((e) => e.text.includes('Raptorbane')), 'a headline names the new hero');
  heroes.creditDeed(w, h, 'dragon');
  assert.equal(w.purpose.heroes.titleOf(h.id).title, 'Dragonslayer', 'a greater title replaces it');
  for (let i = 0; i < 10; i++) heroes.creditDeed(w, h, 'tame');
  assert.equal(w.purpose.heroes.titleOf(h.id).title, 'Dragonslayer', 'a lesser one never does');
});

test('children, strangers and captives earn no titles', () => {
  const w = world(9104);
  const [a, b] = people(w, 2);
  a.child = true;
  b.stranger = true;
  for (let i = 0; i < 5; i++) {
    heroes.creditDeed(w, a, 'predator');
    heroes.creditDeed(w, b, 'predator');
  }
  assert.equal(w.purpose.heroes.recs.size, 0);
});

test('the killing blow on a predator counts toward a name (hitDino credits the attacker)', () => {
  const w = world(9105);
  const [h] = people(w, 1);
  for (let i = 0; i < 3; i++) {
    const d = w.spawnDino('raptor', h.x + 40, h.y);
    w.update(0.05);
    hitDino(w, d, 1e6, h.x, h.y, h);
  }
  assert.equal(w.purpose.heroes.rec(h.id).deeds.predator, 3);
  assert.equal(w.purpose.heroes.titleOf(h.id).title, 'Raptorbane');
});

test('a fallen hero is mourned by name and remembered', () => {
  const w = world(9106);
  const [h] = people(w, 1);
  heroes.creditDeed(w, h, 'alpha');
  w.events.length = 0;
  const { dies } = require(path.join(root, 'sim', 'death.ts'));
  dies(w, h, `${h.name} didn't make it.`);
  assert.ok(majors(w).some((e) => e.text.includes('Alphabane') && e.text.includes('fallen')));
  assert.equal(w.purpose.heroes.fallen[0].title, 'Alphabane');
  assert.equal(w.purpose.heroes.recs.has(h.id), false);
});

/* -------------------------------- morale -------------------------------- */

test('morale: steady band changes nothing; joyful works faster + braver, miserable slower', () => {
  const w = world(9107);
  const m = w.purpose.morale;
  for (const v of [40, 50, 60]) {
    m.value = v;
    assert.equal(m.workMul(), 1, `${v}: normal pace`);
    assert.equal(m.courage(), 0);
  }
  m.value = 100;
  assert.ok(Math.abs(m.workMul() - MORALE.workHigh) < 1e-9);
  assert.equal(m.courage(), MORALE.courage);
  m.value = 0;
  assert.ok(Math.abs(m.workMul() - MORALE.workLow) < 1e-9);
  assert.equal(m.courage(), -MORALE.courage);
});

test('morale follows the tribe: empty stores pull it down, a feast and a victory lift it, a death weighs on it', () => {
  const w = world(9108);
  people(w, 6);
  for (const k of Object.keys(w.camp.stock)) w.camp.stock[k] = 0;
  purposeFor(w, 6);
  const m = w.purpose.morale;
  assert.ok(m.factors.some((f) => f.why.startsWith('Hungry')), 'the empty stores are noticed');
  purposeFor(w, 120);
  const hungry = m.value;
  assert.ok(hungry < 45, `hungry tribe: ${hungry}`);
  // stores full + varied
  Object.assign(w.camp.stock, { cooked: 40, fish: 20, berries: 20, crop: 20 });
  w.tribe.raidsWon++;
  purposeFor(w, 160);
  assert.ok(m.value > hungry + 15, `fed + victorious: ${m.value}`);
  assert.ok(m.bumps.some((b) => b.why === 'Victory!'));
  const before = m.target;
  w.tribe.lost = (w.tribe.lost ?? 0) + 1;
  purposeFor(w, 4);
  assert.ok(m.target < before - 5, 'mourning a death');
});

test('a moment fades away on its own', () => {
  const w = world(9109);
  people(w, 3);
  const m = w.purpose.morale;
  m.bump('A dragon show', '🎪', 5, 100);
  purposeFor(w, 6);
  assert.ok(m.bumps.length === 1);
  purposeFor(w, 120);
  assert.equal(m.bumps.length, 0);
});

/* ------------------------------- festivals ------------------------------- */

test('a festival waits for a calm evening, everyone free comes to dance, and it lifts morale after', () => {
  const w = world(9110);
  const hs = people(w, 6);
  w.camp.stock.cooked = 30;
  const f = w.purpose.festival;
  f.request(w, 'A raid beaten off', '🛡️');
  purposeFor(w, 4);
  assert.equal(f.on, null, 'midday: it waits for the evening');
  assert.equal(f.blocked(w), 'Waiting for the evening');
  w.time = 18;
  purposeFor(w, 1);
  assert.ok(f.on, 'evening: the festival starts');
  assert.ok(w.colony.feast.food > 0, 'roast from the stores goes on the feast table');
  assert.ok(w.camp.stock.cooked < 30);
  assert.ok(majors(w).some((e) => e.text.startsWith('Festival!')));
  // a free person heads for their place in the ring, then dances
  const h = hs[0];
  h.taskId = 0;
  assert.equal(festivalThink(w, h, false), true);
  const spot = danceSpot(f.on, h.id);
  h.x = spot.x;
  h.y = spot.y;
  festivalThink(w, h, false);
  assert.ok(['celebrate', 'idle'].includes(h.state), `at the fire: ${h.state}`);
  assert.equal(festivalThink(w, hs[1], true), false, 'someone on a job carries on');
  purposeFor(w, FESTIVAL.seconds + 1);
  assert.equal(f.on, null, 'it ends');
  assert.ok(w.purpose.morale.bumps.some((b) => b.why === 'A great festival'));
  // one a day: a new reason waits for tomorrow
  f.request(w, 'A new alliance', '🤝');
  purposeFor(w, 2);
  assert.equal(f.on, null);
  assert.equal(f.blocked(w), 'One festival a day');
});

test('no festival during a raid; one that is on breaks up if danger comes', () => {
  const w = world(9111);
  people(w, 3);
  w.time = 18;
  const f = w.purpose.festival;
  w.tribe.raid = { phase: 'attack', label: 'Raptors', ids: [], by: 'dino', t: 0 };
  f.request(w, 'A raid beaten off', '🛡️');
  purposeFor(w, 2);
  assert.equal(f.on, null);
  w.tribe.raid = null;
  purposeFor(w, 1);
  assert.ok(f.on);
  w.tribe.raid = { phase: 'attack', label: 'Raptors', ids: [], by: 'dino', t: 0 };
  purposeFor(w, 1);
  assert.equal(f.on, null, 'broke up early');
});

test('big moments the world already counts ask for a festival (no hooks needed)', () => {
  const w = world(9112);
  people(w, 3);
  purposeFor(w, 3); // first look only takes note
  w.tribe.level = 1;
  purposeFor(w, 3);
  assert.ok(w.purpose.festival.pending.some((r) => r.why.includes('grew')), 'the camp growing');
  w.tribe.raidsWon = 4;
  purposeFor(w, 3);
  assert.ok(!w.purpose.festival.pending.some((r) => r.why.includes('raid')), 'routine raids: a morale lift, no party');
  w.tribe.raidsWon = 5;
  purposeFor(w, 3);
  assert.ok(w.purpose.festival.pending.some((r) => r.why.includes('5th raid')), 'every 5th raid beaten is worth a party');
});

test('a fast clock (speed 4x) still sends everyone to bed: the festival is over by bedtime, and not every night', () => {
  const w = world(9120);
  people(w, 4);
  w.timePaused = false;
  w.timeSpeed = 4;
  w.time = 17;
  const f = w.purpose.festival;
  f.request(w, 'A new alliance', '🤝');
  const log = [];
  for (let s = 0; s < 700; s += 0.25) {
    const was = !!f.on;
    if (s % 60 === 0) f.request(w, `Something big ${s}`, '⭐');
    w.update(0.25);
    if (was !== !!f.on) log.push([was ? 'end' : 'start', w.day, +w.time.toFixed(1)]);
  }
  const ends = log.filter((e) => e[0] === 'end');
  assert.ok(ends.length >= 1, JSON.stringify(log));
  for (const e of ends) assert.ok(e[2] <= FESTIVAL.bedtime + 0.6 && e[2] >= 17, `ended at ${e[2]}: ${JSON.stringify(log)}`);
  const days = log.filter((e) => e[0] === 'start').map((e) => e[1]);
  for (let i = 1; i < days.length; i++) assert.ok(days[i] - days[i - 1] >= FESTIVAL.everyDays, `not every night: ${days}`);
});

/* --------------------------------- ages --------------------------------- */

test('the Ages: milestones are read from the world; meeting them all enters the next Age with fanfare', () => {
  const w = world(9113);
  people(w, 3);
  const a = w.purpose.ages;
  assert.equal(a.def().id, 'camp');
  const ms = a.progress(w);
  assert.ok(ms.length >= 4 && ms.every((m) => !m.done), 'a fresh camp has everything ahead of it');
  // a save from this Age, loaded: anything met from now on is news
  a.load({ age: 0 });
  const saved = ages.MILESTONES[1];
  ages.MILESTONES[1] = [{ id: 'x', icon: '✅', text: 'test', check: () => ({ have: 1, need: 1 }) }];
  try {
    w.events.length = 0;
    purposeFor(w, 4);
    assert.equal(a.def().id, 'village');
    assert.ok(majors(w).some((e) => e.text.includes('Age of the Village')));
    assert.ok(w.events.some((e) => e.type === 'discover' && e.id === 'age-village'));
    assert.ok(w.purpose.festival.pending.some((r) => r.why.includes('Village')), 'a festival for it');
  } finally {
    ages.MILESTONES[1] = saved;
  }
});

test('an old save that already earned Ages catches up quietly (no pile of festivals)', () => {
  const w = world(9114);
  people(w, 3);
  const saved = [ages.MILESTONES[1], ages.MILESTONES[2]];
  const done = [{ id: 'x', icon: '✅', text: 'test', check: () => ({ have: 1, need: 1 }) }];
  ages.MILESTONES[1] = done;
  ages.MILESTONES[2] = done;
  try {
    w.events.length = 0;
    purposeFor(w, 4);
    assert.equal(w.purpose.ages.def().id, 'town', 'straight to where it belongs');
    assert.equal(majors(w).length, 0, 'quietly');
    assert.equal(w.purpose.festival.pending.length, 0);
  } finally {
    [ages.MILESTONES[1], ages.MILESTONES[2]] = saved;
  }
});

/* ------------------------------- requests ------------------------------- */

test('the chief asks for food before winter; doing it pays a little gold and lifts spirits', () => {
  const w = world(9115);
  people(w, 5);
  w.day = 8; // autumn (3 days a season)
  for (const k of Object.keys(w.camp.stock)) w.camp.stock[k] = 0;
  const r = w.purpose.requests;
  purposeFor(w, REQUESTS.first + 2);
  assert.equal(r.list.length, 1, 'one at a time in the Age of the Camp');
  const req = r.list[0];
  assert.ok(['food', 'wood', 'hides'].includes(req.kind), `a cold-weather request: ${req.kind}`);
  const gold = w.camp.stock.gold;
  const good = req.kind === 'food' ? 'cooked' : req.good;
  w.camp.stock[good] += req.need + 5;
  purposeFor(w, 3);
  assert.equal(r.list.length, 0);
  assert.equal(r.done, 1);
  assert.equal(w.camp.stock.gold, gold + req.gold);
  assert.ok(w.purpose.morale.bumps.some((b) => b.why.startsWith('Doing what the chief asked')));
});

test('an ignored request just lapses: no punishment', () => {
  const w = world(9116);
  people(w, 5);
  w.day = 8;
  for (const k of Object.keys(w.camp.stock)) w.camp.stock[k] = 0;
  purposeFor(w, REQUESTS.first + 2);
  const r = w.purpose.requests;
  assert.equal(r.list.length, 1);
  const morale = w.purpose.morale.target;
  const stock = JSON.stringify(w.camp.stock);
  purposeFor(w, REQUESTS.lasts + 4);
  assert.ok(!r.list.some((x) => x.id === 1), 'the first one is gone');
  assert.equal(r.done, 0);
  assert.ok(!w.purpose.morale.bumps.some((b) => b.amt < 0), 'no morale penalty');
  assert.equal(JSON.stringify(w.camp.stock), stock, 'nothing taken');
  void morale;
});

test('requests roll their own dice: the world\'s random numbers are untouched', () => {
  const a = world(9117);
  const b = world(9117);
  people(a, 5);
  people(b, 5);
  a.day = b.day = 8;
  for (let i = 0; i < 6; i++) a.purpose.requests.make(a);
  assert.equal(a.rng(), b.rng());
});

test('a neighbour\'s request sends the goods and earns their goodwill', () => {
  const w = world(9118);
  people(w, 5);
  const id = 'sea:1';
  w.diplomacy.known.add(id);
  w.diplomacy.relation('us', id).score = 10;
  const want = w.diplomacy.market(w, id).want;
  if (want.startsWith('gear:')) return; // (not a stock good today: nothing to test on this seed)
  const before = w.diplomacy.relation('us', id).score;
  w.purpose.requests.list.push({ id: 99, kind: 'want', icon: '🤝', text: 'test', need: 5, base: 0, good: want, faction: id, until: w.elapsed + 500, gold: 5 });
  w.camp.stock[want] = 5;
  purposeFor(w, 3);
  assert.equal(w.camp.stock[want], 0, 'the goods went out');
  assert.equal(w.diplomacy.relation('us', id).score, before + 8);
});

/* ------------------------------ save + load ------------------------------ */

test('morale, festivals, the Age, requests and heroes survive a save + load; an old save loads with fresh ones', () => {
  const w = world(9119);
  const [h] = people(w, 5);
  heroes.creditDeed(w, h, 'dragon');
  w.purpose.morale.value = 72;
  w.purpose.morale.bump('Victory!', '🛡️', 8, 300);
  w.purpose.festival.request(w, 'A new alliance', '🤝');
  w.purpose.ages.age = 2;
  w.purpose.requests.list.push({ id: 7, kind: 'wood', icon: '🪵', text: 'Pile up 30 wood', need: 30, base: 10, good: 'wood', until: w.elapsed + 600, gold: 2 });
  const data = JSON.parse(JSON.stringify(w.serialize()));
  const v = World.deserialize(data);
  assert.equal(v.purpose.morale.value, 72);
  assert.ok(v.purpose.morale.bumps.some((b) => b.why === 'Victory!'));
  assert.deepEqual(v.purpose.festival.pending.map((r) => r.why), ['A new alliance']);
  assert.equal(v.purpose.ages.age, 2);
  assert.equal(v.purpose.requests.list[0].text, 'Pile up 30 wood');
  assert.equal(v.purpose.heroes.titleOf(h.id).title, 'Dragonslayer');
  // a save from before any of this
  delete data.purpose;
  const old = World.deserialize(data);
  assert.equal(old.purpose.morale.value, MORALE.base);
  assert.equal(old.purpose.ages.age, 0);
  assert.equal(old.purpose.requests.list.length, 0);
  assert.equal(old.purpose.heroes.recs.size, 0);
  old.update(0.1);
});
