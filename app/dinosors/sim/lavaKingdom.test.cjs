const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World: BaseWorld } = require('./world.ts');
// (these tests keep their Lava Monsters on the first volcano, by the camp: in the game it's long extinct
// (extinctVolcano.ts), so here it's woken for them; the far east's volcano has its kingdom out at its own seat)
class World extends BaseWorld {
  constructor(...a) {
    super(...a);
    this.volcano.extinct = false;
  }
}
const { addHuman } = require('./humans.ts');
const { sizeOf } = require('./dinos.ts');
const { T, TILE } = require('./types.ts');
const { hitDino } = require('./tribe.ts');
const lava = require('./lavaFolk.ts');
const king = require('./lavaKingdom.ts');

/** A clear patch of ground on the first volcano's slopes, and n Lava Monsters on it (all calling it home). */
function court(n) {
  const w = new World(4411, false);
  w.dinos.length = 0;
  w.weather.auto = false;
  w.weather.rain = 0;
  w.time = 12;
  w.timePaused = true;
  const cx = Math.floor(w.volcano.x / TILE) + 12, cy = Math.floor(w.volcano.y / TILE) + 4;
  for (let y = cy - 10; y <= cy + 10; y++) for (let x = cx - 10; x <= cx + 10; x++) if (w.terrain.inBounds(x, y)) w.terrain.setTile(x, y, T.Dirt);
  w.nav.sync(w);
  const folk = [];
  for (let k = 0; k < n; k++) folk.push(lava.spawnLavaFolk(w, cx * TILE + 16 + (k % 4) * 40 - 60, cy * TILE + 16 + Math.floor(k / 4) * 40));
  w.update(1 / 30);
  return { w, folk };
}
const crowned = (w) => w.dinos.filter((d) => d.lavaKing);

test('six Lava Monsters are a mob; a seventh makes them a kingdom with one king (the oldest), bigger, in a fire crown', () => {
  const { w, folk } = court(6);
  king.lavaKingdomTick(w);
  assert.equal(king.kingdomAt(w, 0), false, 'six is not enough');
  assert.equal(crowned(w).length, 0);
  const small = sizeOf(folk[0]);
  folk.push(lava.spawnLavaFolk(w, folk[0].x + 30, folk[0].y + 60));
  king.lavaKingdomTick(w);
  assert.ok(king.kingdomAt(w, 0), 'more than six: a kingdom (saved as a world flag)');
  assert.equal(crowned(w).length, 1, 'exactly one king');
  const k = crowned(w)[0];
  assert.equal(k.id, Math.min(...folk.map((d) => d.id)), 'the oldest is crowned');
  assert.ok(sizeOf(k) > small * 1.3, 'the king stands over his subjects');
  const r = king.lavaKingdoms(w)[0];
  assert.equal(r.king, k.id);
  assert.equal(r.folk, 7);
  assert.ok(Number.isFinite(r.throne.x) && Number.isFinite(r.throne.y), 'he has a throne');
});

test('the king holds court at his throne when nothing is about', () => {
  const { w } = court(7);
  king.lavaKingdomTick(w);
  const k = crowned(w)[0];
  const r = king.lavaKingdoms(w)[0];
  k.think = 0;
  lava.lavaThink(w, k);
  assert.equal(k.state, 'wander');
  assert.ok(Math.hypot(k.tx - r.throne.x, k.ty - r.throne.y - 14) < 5, 'off to his throne');
  // standing at it, he stays put
  k.x = r.throne.x;
  k.y = r.throne.y + 14;
  lava.lavaThink(w, k);
  assert.equal(k.state, 'idle');
});

test('the cold takes twice as long to set the king solid', () => {
  const { w } = court(7);
  king.lavaKingdomTick(w);
  const k = crowned(w)[0];
  const sub = w.dinos.find((d) => lava.isLavaFolk(d) && !d.lavaKing);
  lava.coolLava(w, k, 0.3);
  lava.coolLava(w, sub, 0.3);
  assert.ok(Math.abs((1 - k.lavaHeat) - (1 - sub.lavaHeat) * king.KING_COLD) < 1e-9, `${k.lavaHeat} vs ${sub.lavaHeat}`);
});

test('strike the king and every subject in reach turns on whoever did it', () => {
  const { w } = court(7);
  king.lavaKingdomTick(w);
  const k = crowned(w)[0];
  const h = addHuman(w, k.x - 320, k.y, false, { role: 'guard' });
  w.update(1 / 30);
  hitDino(w, k, 20, h.x, h.y);
  const subs = w.dinos.filter((d) => lava.isLavaFolk(d) && !d.lavaKing);
  assert.ok(subs.length >= 6);
  assert.ok(subs.every((d) => d.targetId === h.id), 'the whole court comes for them');
});

test('kill the king and the next oldest takes the crown; below 4 the kingdom falls', () => {
  const { w, folk } = court(7);
  king.lavaKingdomTick(w);
  const first = crowned(w)[0];
  lava.coolLava(w, first, 5);
  assert.ok(!w.dinos.includes(first), 'set solid');
  king.lavaKingdomTick(w);
  assert.ok(king.kingdomAt(w, 0), 'six left: still a kingdom (it only falls below 4)');
  const next = crowned(w)[0];
  assert.ok(next && next !== first);
  assert.equal(next.id, Math.min(...w.dinos.filter(lava.isLavaFolk).map((d) => d.id)));
  // cool them down to 3
  for (const d of folk.filter((d) => w.dinos.includes(d)).slice(0, 3)) lava.coolLava(w, d, 5);
  king.lavaKingdomTick(w);
  assert.equal(king.kingdomAt(w, 0), false, 'the kingdom has fallen');
  assert.equal(crowned(w).length, 0, 'no crown');
  assert.equal(king.lavaKingdoms(w).length, 0);
});

test('a saved kingdom crowns its king again on load (only the flag is saved)', () => {
  const { w } = court(5);
  w.flags.add('lavaKingdom:0');
  king.lavaKingdomTick(w);
  assert.equal(crowned(w).length, 1, 'five, but it was a kingdom already: still one');
});

test('he moans like a king when tapped', () => {
  const { w } = court(7);
  king.lavaKingdomTick(w);
  const k = crowned(w)[0];
  lava.lavaSpeak(w, k);
  assert.ok(/KI+NG|KNEEL|I… AM|MY…/.test(k.speech.text), k.speech.text);
});

/* ------------------------------ the Lava Castle ------------------------------ */

test('a kingdom plans a Lava Castle right round its volcano: towers on every side, walls between, a gate to the south', () => {
  const { w } = court(7);
  king.lavaKingdomTick(w);
  const c = king.lavaCastles(w).find((x) => x.vi === 0);
  assert.ok(c, 'a castle for the kingdom');
  const v = w.volcanoes[0];
  const towers = c.pieces.filter((p) => p.kind === 'tower');
  const walls = c.pieces.filter((p) => p.kind === 'wall');
  assert.ok(towers.length >= 6, `${towers.length} towers`);
  assert.ok(walls.length >= 20, `${walls.length} wall blocks`);
  // round the volcano: north, south, east and west of the crater
  assert.ok(towers.some((p) => p.x < v.x - 200) && towers.some((p) => p.x > v.x + 200), 'east + west');
  assert.ok(towers.some((p) => p.y < v.y) && towers.some((p) => p.y > v.y + 150), 'north + south');
  for (const p of c.pieces) {
    assert.ok(lava.lavaWalkable(w, p.x, p.y), 'on dry ground');
    assert.ok(!lava.onCone(w, p.x, p.y), 'never up on the cone');
  }
  // the gate: nothing straight south of the crater
  assert.ok(!walls.some((p) => Math.abs(p.x - v.x) < 40 && p.y > v.y + 150), 'a gap for the gate');
  assert.equal(c.built, 0);
});

test('a few at a time, each on its own job: two to a piece, three pieces at once; the rest go about their business', () => {
  const { w } = court(13);
  king.lavaKingdomTick(w);
  const c = king.lavaCastles(w)[0];
  const subs = w.dinos.filter((d) => lava.isLavaFolk(d) && !d.lavaKing);
  assert.ok(subs.length >= 10);
  const k = w.dinos.find((x) => x.lavaKing);
  assert.equal(king.castleThink(w, k), false, 'the king leaves the building to them');
  const working = subs.filter((d) => king.castleThink(w, d));
  assert.equal(working.length, king.SITES * king.PER_SITE, `${working.length} at work, not all ${subs.length}`);
  const per = new Map();
  c.crew.forEach((j) => per.set(j.i, (per.get(j.i) ?? 0) + 1));
  assert.equal(per.size, king.SITES, 'spread over separate pieces');
  for (const n of per.values()) assert.ok(n <= king.PER_SITE, 'never more than two on a piece');
  // each one heads for its own place at its own piece (none on the same spot)
  const spots = working.map((d) => `${Math.round(d.tx)},${Math.round(d.ty)}`);
  assert.equal(new Set(spots).size, spots.length, 'their own places');
  // the same ones keep their jobs
  const ids = working.map((d) => d.id).sort();
  assert.deepEqual(subs.filter((d) => king.castleThink(w, d)).map((d) => d.id).sort(), ids);
  // at their places: each piece goes up (separately), and it's saved
  for (const d of working) {
    d.x = d.tx;
    d.y = d.ty;
  }
  king.lavaKingdomTick(w);
  const n = c.pieces.length;
  for (const i of per.keys()) assert.ok(Math.abs(c.prog[i] - king.BUILD_RATE * n * per.get(i)) < 1e-9, `piece ${i}: ${c.prog[i]}`);
  assert.ok(Math.abs(c.built - king.BUILD_RATE * working.length) < 1e-9, `built ${c.built}`);
  for (let i = 0; i < 20; i++) king.lavaKingdomTick(w);
  assert.ok([...w.flags].some((f) => f.startsWith('lavaCastle:0:')), 'saved as a world flag');
  // nobody at work: it doesn't build itself
  for (const d of subs) d.x += 2000;
  const was = c.built;
  king.lavaKingdomTick(w);
  assert.equal(c.built, was);
});

test('every finished tower has a lava thrower that lobs lava at people in reach', () => {
  const { w } = court(7);
  king.lavaKingdomTick(w);
  const c = king.lavaCastles(w)[0];
  c.built = 1;
  c.prog.fill(1);
  const i = c.pieces.findIndex((p) => p.kind === 'tower');
  const t = c.pieces[i];
  const h = addHuman(w, t.x + 220, t.y + 40, false, { role: 'guard' });
  const before = lava.lavaBalls(w).length;
  for (let s = 0; s < 6; s++) king.lavaKingdomTick(w);
  assert.ok(lava.lavaBalls(w).length > before, 'lava in the air');
  assert.ok(c.shot.has(i) || [...c.shot.keys()].length > 0, 'a tower threw');
  const b = lava.lavaBalls(w)[lava.lavaBalls(w).length - 1];
  assert.ok(b.z > 60, 'thrown from up on the tower');
  assert.ok(Math.hypot(b.x + b.vx - h.x, b.y + b.vy - h.y) < Math.hypot(b.x - h.x, b.y - h.y), 'at the person');
});

test('the throwers leave plant-eaters alone and never reach past their range', () => {
  const { w } = court(7);
  king.lavaKingdomTick(w);
  const c = king.lavaCastles(w)[0];
  c.built = 1;
  c.prog.fill(1);
  const t = c.pieces.find((p) => p.kind === 'tower');
  const { addDino } = require('./dinos.ts');
  addDino(w, 'trike', t.x + 150, t.y + 30, { growth: 1 });
  // (move everyone else's targets well away)
  for (const h of [...w.humans]) h.x += 1e5;
  const before = lava.lavaBalls(w).length;
  for (let s = 0; s < 6; s++) king.lavaKingdomTick(w);
  assert.equal(lava.lavaBalls(w).length, before);
});

test('the kingdom falls: the castle stands on, cold, and its throwers are out; it comes back with a saved game', () => {
  const { w, folk } = court(7);
  king.lavaKingdomTick(w);
  const c = king.lavaCastles(w)[0];
  c.built = 0.5;
  for (const d of folk.slice(0, 4)) lava.coolLava(w, d, 5);
  king.lavaKingdomTick(w);
  assert.equal(c.lit, false, 'cold');
  assert.equal(c.built, 0.5, 'still standing');
  // a saved game: a fresh world with the flags
  const { w: w2 } = court(2);
  w2.flags.add('lavaCastle:0:640');
  king.lavaKingdomTick(w2);
  const c2 = king.lavaCastles(w2)[0];
  assert.ok(c2 && Math.abs(c2.built - 0.64) < 1e-9, 'its progress came back');
  assert.equal(c2.lit, false, 'no kingdom: cold ruins');
});
