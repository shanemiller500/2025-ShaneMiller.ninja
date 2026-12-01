// The Lava King rules from his throne (lavaKing.ts): sits on it, orders his subjects at what he sees,
// goes to war with them hurling big lava spears, cuts down what comes close with his flame sword, and holds court.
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
const { T, TILE } = require('./types.ts');
const lava = require('./lavaFolk.ts');
const kingdom = require('./lavaKingdom.ts');
const king = require('./lavaKing.ts');

const DT = 1 / 30;
/** A clear patch round the first volcano's throne site, and n Lava Monsters (a kingdom from 7). */
function court(n = 7) {
  const w = new World(4411, false);
  w.dinos.length = 0;
  w.weather.auto = false;
  w.weather.rain = 0;
  w.time = 12;
  w.timePaused = true;
  const cx = Math.floor(w.volcano.x / TILE) + 12, cy = Math.floor(w.volcano.y / TILE) + 4;
  for (let y = cy - 14; y <= cy + 14; y++) for (let x = cx - 18; x <= cx + 18; x++) if (w.terrain.inBounds(x, y)) w.terrain.setTile(x, y, T.Dirt);
  w.nav.sync(w);
  const folk = [];
  for (let k = 0; k < n; k++) folk.push(lava.spawnLavaFolk(w, cx * TILE + 16 + (k % 4) * 40 - 60, cy * TILE + 16 + Math.floor(k / 4) * 40));
  w.update(DT);
  kingdom.lavaKingdomTick(w);
  const k = w.dinos.find((d) => d.lavaKing);
  const r = kingdom.lavaKingdoms(w)[0];
  return { w, folk, k, r };
}
/** Put him on his throne. */
function seat(w, k, r) {
  const s = king.seatOf(r);
  k.x = s.x;
  k.y = s.y;
  k.think = 0;
  lava.lavaThink(w, k);
}
function run(w, s, each) {
  for (let i = 0; i < Math.round(s / DT); i++) {
    w.update(DT);
    w.events.length = 0;
    if (each && each() === true) return true;
  }
  return false;
}

test('he sits on his throne (no jumping about)', () => {
  const { w, k, r } = court();
  seat(w, k, r);
  assert.equal(king.kingSeated(w, k), true, 'seated');
  run(w, 30);
  assert.equal(king.kingSeated(w, k), true, 'still on his throne half a minute later');
  assert.ok(!(k.lavaJoy > 0), 'no cheering hops');
});

test('trouble in sight: he points his flame sword, orders his subjects at it, and goes to war with them hurling big lava spears', () => {
  const { w, k, r } = court();
  seat(w, k, r);
  const s = king.seatOf(r);
  const h = addHuman(w, s.x + 420, s.y + 40, false, { role: 'guard' });
  let spears = 0;
  let ordered = false;
  let left = false;
  run(w, 10, () => {
    h.x = s.x + 420;
    h.y = s.y + 40;
    h.hp = Math.max(h.hp, 0.9);
    spears = Math.max(spears, king.lavaArrows(w).filter((a) => a.big).length);
    if (king.kingPose(k).point > 0) ordered = true;
    if (!king.kingSeated(w, k)) left = true;
    return spears > 0 && ordered && left;
  });
  assert.ok(ordered, 'he points his sword at them');
  assert.ok(left, 'he gets up off his throne to fight');
  assert.ok(spears > 0, 'big lava spears fly');
  const subs = w.dinos.filter((d) => lava.isLavaFolk(d) && !d.lavaKing);
  assert.ok(subs.filter((d) => d.targetId === h.id).length >= 4, 'his subjects are sent at them');
});

test('a big lava spear burns what it hits', () => {
  const { w, k, r } = court();
  seat(w, k, r);
  const s = king.seatOf(r);
  // (the mob kept away: this is the king's own throwing)
  for (const d of w.dinos) if (d !== k) d.x += 3000;
  const h = addHuman(w, s.x + 380, s.y, false, { role: 'guard' });
  const hp0 = h.hp;
  let hit = false;
  run(w, 10, () => {
    if (w.humans.includes(h)) {
      h.x = Math.max(h.x, k.x + 300);
      if (h.hp < hp0) hit = true;
    } else hit = true;
    return hit;
  });
  assert.ok(hit, 'run through');
});

test('he joins a fight his warriors are in, out past his own sight, then goes back to his throne', () => {
  const { w, folk, k, r } = court();
  seat(w, k, r);
  const s = king.seatOf(r);
  const h = addHuman(w, s.x + 860, s.y, false, { role: 'guard' });
  for (const o of folk) if (o !== k) { o.x = s.x + 760; o.y = s.y + ((o.id % 3) - 1) * 30; o.targetId = h.id; }
  let far = 0;
  run(w, 8, () => {
    h.x = s.x + 860;
    h.y = s.y;
    h.hp = Math.max(h.hp, 0.9);
    for (const o of folk) if (o !== k && o.health > 0) o.targetId = h.id;
    far = Math.max(far, k.x - s.x);
    return far > 120;
  });
  assert.ok(far > 120, `he marches out to the battle (got ${Math.round(far)}px)`);
  w.humans.splice(w.humans.indexOf(h), 1);
  for (const o of folk) o.targetId = 0;
  run(w, 40, () => king.kingSeated(w, k));
  assert.equal(king.kingSeated(w, k), true, 'back on his throne after');
});

test('come right up to him and he gets off the throne and cuts you down with his flame sword', () => {
  const { w, k, r } = court();
  seat(w, k, r);
  for (const d of w.dinos) if (d !== k) d.x += 3000;
  const s = king.seatOf(r);
  const h = addHuman(w, s.x + 70, s.y + 10, false, { role: 'guard' });
  const hp0 = h.hp;
  let swung = false;
  run(w, 6, () => {
    if (king.kingPose(k).swing > 0) swung = true;
    return swung && (h.hp < hp0 || !w.humans.includes(h));
  });
  assert.ok(swung, 'the sword swings');
  assert.ok(h.hp < hp0 || !w.humans.includes(h), 'it hurts');
  // and once they're gone, back to the throne
  if (w.humans.includes(h)) h.x += 5000;
  run(w, 20, () => king.kingSeated(w, k));
  assert.equal(king.kingSeated(w, k), true, 'back on his throne');
});

test('in peace he holds court: a subject comes and kneels before him', () => {
  const { w, k, r } = court();
  seat(w, k, r);
  let knelt = null;
  run(w, 70, () => {
    knelt = w.dinos.find((d) => d !== k && lava.isLavaFolk(d) && king.kneelOf(w, d) > 0.5) ?? null;
    return !!knelt;
  });
  assert.ok(knelt, 'one of them kneels');
  assert.ok(Math.hypot(knelt.x - k.x, knelt.y - k.y) < 140, 'at the foot of the throne');
});
