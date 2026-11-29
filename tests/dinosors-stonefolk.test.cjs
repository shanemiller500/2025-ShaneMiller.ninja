// Stone People (stoneFolk.ts): a Lava Monster's statue wakes after a few minutes as walking rock that
// can't freeze, can burn, attacks anything that moves, and breaks into a pile of rocks after several hits.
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
const root = path.join(__dirname, '..', 'app', 'dinosors', 'sim');
const { World } = require(path.join(root, 'world.ts'));
const clan = require(path.join(root, 'yetiClan.ts'));
const lava = require(path.join(root, 'lavaFolk.ts'));
const kingdom = require(path.join(root, 'lavaKingdom.ts'));
const race = require(path.join(root, 'armsRace.ts'));
const stone = require(path.join(root, 'stoneFolk.ts'));
const { addDino } = require(path.join(root, 'dinos.ts'));
const { addHuman } = require(path.join(root, 'humans.ts'));
const { downDino, hitDino } = require(path.join(root, 'tribe.ts'));
const { TILE, MAP_W } = require(path.join(root, 'types.ts'));

function quiet(seed = 21) {
  const w = new World(seed);
  w.randomEvents.enabled = false;
  w.weather.auto = false;
  w.weather.rain = 0;
  w.weather.storm = 0;
  w.timePaused = true;
  w.time = 12;
  w.tribe.planT = Infinity;
  w.dragons.timer = Infinity;
  w.rivals.started = true;
  w.rivals['arriveT'] = Infinity;
  w.rivals.clans.length = 0;
  w.rivals.brutes.length = 0;
  w.forest.enabled = false;
  w.seaFolk.enabled = false;
  w.sandFolk.enabled = false;
  w.snowFolk.enabled = false;
  w.snowLife.enabled = false;
  w.wildlife.enabled = false;
  w.dinos.length = 0;
  w.view = { x0: -9000, x1: -8000, y0: -9000, y1: -8000 };
  return w;
}

/** A Lava Monster on open ground away from camp and the volcano, set solid into a statue. */
function statue(w) {
  const x = w.camp.x + 700, y = w.camp.y + 200;
  const d = lava.spawnLavaFolk(w, x, y);
  w.update(1 / 60);
  downDino(w, d);
  assert.ok(!w.dinos.includes(d), 'set solid');
  const st = lava.lavaStatues(w).find((s) => s.id === d.id);
  assert.ok(st, 'a statue');
  return { st, x, y };
}
const stoneFolk = (w) => w.dinos.filter((d) => d.species === 'stoneFolk');

test('a statue stands frozen a few minutes, then cracks open and walks as a Stone Person', () => {
  const w = quiet();
  const { st } = statue(w);
  w.elapsed += stone.AWAKEN - 10;
  lava.statuesWake(w);
  assert.equal(stoneFolk(w).length, 0, 'still a statue');
  w.elapsed += 11;
  lava.statuesWake(w);
  const [s] = stoneFolk(w);
  assert.ok(s, 'a Stone Person');
  assert.ok(Math.hypot(s.x - st.x, s.y - st.y) < 2, 'where the statue stood');
  assert.ok(!w.colony.nodes.some((n) => n.id === st.node), 'the statue is gone (it walked off)');
  assert.ok(!lava.lavaStatues(w).length);
});

test('a statue dug away before then never wakes', () => {
  const w = quiet();
  const { st } = statue(w);
  w.colony.nodes.find((n) => n.id === st.node).amount = 0;
  w.elapsed += stone.AWAKEN + 5;
  lava.statuesWake(w);
  assert.equal(stoneFolk(w).length, 0);
});

test('it cannot freeze, but fire hurts; several hits break it into a pile of rocks to collect', () => {
  const w = quiet();
  const s = stone.awaken(w, { x: w.camp.x + 700, y: w.camp.y + 200, dir: 1 });
  lava.setAflame(w, s, 'dino');
  assert.ok(s.aflame > 0, 'can catch fire');
  lava.coolLava(w, s, 1);
  assert.ok(w.dinos.includes(s), 'won\'t freeze');
  // standing in fire steadily cracks it
  const i = Math.floor(s.y / TILE) * MAP_W + Math.floor(s.x / TILE);
  w.fire.heat[i] = 1;
  const hp = s.health;
  for (let k = 0; k < 30; k++) { w.elapsed += 1 / 30; stone.stoneAct(w, s, 1 / 30); }
  w.update(1 / 30);
  assert.ok(s.health < hp, 'fire hurts');
  w.fire.heat[i] = 0;
  const nodes = w.colony.nodes.length;
  for (let k = 0; k < stone.STONE_HITS - 1; k++) {
    hitDino(w, s, 5, s.x + 40, s.y);
    assert.ok(w.dinos.includes(s), `still standing after ${k + 1}`);
  }
  hitDino(w, s, 5, s.x + 40, s.y);
  assert.ok(!w.dinos.includes(s), 'fallen apart');
  const pile = w.colony.nodes.slice(nodes).find((n) => n.kind === 'stone');
  assert.ok(pile && pile.amount > 0, 'a pile of rocks to collect');
});

test('it attacks anything that moves: one of ours, an animal', () => {
  const w = quiet();
  const x = w.camp.x + 700, y = w.camp.y + 200;
  const s = stone.awaken(w, { x, y, dir: 1 });
  const h = addHuman(w, x + 120, y, false, { role: 'gatherer' });
  const hp = h.hp;
  for (let k = 0; k < 30 * 8 && h.hp >= hp; k++) { w.update(1 / 30); h.x = x + 120; h.y = y; }
  assert.ok(h.hp < hp || !w.humans.includes(h), 'punched one of ours');
  // an animal (a plant-eater too: anything that moves)
  h.x = x + 5000;
  const t = addDino(w, 'trike', s.x + 110, s.y, { growth: 1, hunger: 0, thirst: 0 });
  const thp = t.health;
  for (let k = 0; k < 30 * 10 && w.dinos.includes(t) && t.health >= thp; k++) { w.update(1 / 30); h.x = x + 5000; if (w.dinos.includes(t)) { t.x = s.x + 60; t.y = s.y; t.vx = t.vy = 0; } }
  assert.ok(!w.dinos.includes(t) || t.health < thp, 'punched the animal');
});


test('sustained ground fire kills Stone People and leaves one stone deposit', () => {
  const w = quiet();
  const s = stone.awaken(w, { x: w.camp.x + 700, y: w.camp.y + 200, dir: 1 });
  const i = Math.floor(s.y / TILE) * MAP_W + Math.floor(s.x / TILE);
  w.fire.heat[i] = 1;
  const nodes = w.colony.nodes.length;
  for (let k = 0; k < 150 && w.dinos.includes(s); k++) {
    w.elapsed += 1 / 30;
    stone.stoneAct(w, s, 1 / 30);
  }
  assert.ok(!w.dinos.includes(s), 'fire killed it');
  assert.equal(w.colony.nodes.slice(nodes).filter(n => n.kind === 'stone').length, 1);
});

test('a blow never heals a fire-damaged Stone Person', () => {
  const w = quiet();
  const s = stone.awaken(w, { x: w.camp.x + 700, y: w.camp.y + 200, dir: 1 });
  s.health = 0.2;
  hitDino(w, s, 5, s.x + 40, s.y);
  assert.ok(s.health <= 0.2);
});

test('adults, animals, Yetis, Lava Monsters and all ground factions counterattack with a cooldown', () => {
  for (const kind of ['human', 'trike', 'raptor', 'yeti', 'lavaFolk', 'brute', 'tree', 'sea', 'sand', 'snow']) {
    const w = quiet();
    w.humans.length = 0;
    const x = w.camp.x + 700, y = w.camp.y + 200;
    const s = stone.awaken(w, { x, y, dir: 1 });
    if (kind === 'human') addHuman(w, x + 20, y, false, { role: 'gatherer' });
    else if (['brute', 'tree', 'sea', 'sand', 'snow'].includes(kind)) {
      w.rivals.brutes.push({ id: w.nextId(), kind: 'brute', x: x + 20, y, z: 0, hp: 1, dir: -1, ...(kind !== 'brute' ? { [kind]: 1 } : {}) });
    } else addDino(w, kind, x + 20, y, { growth: 1, hunger: 0, thirst: 0 });
    for (const d of w.dinos) w.byId.set(d.id, d);
    stone.stoneThink(w, s);
    stone.stoneAct(w, s, 1 / 30);
    assert.equal(s.stoneHits, stone.STONE_HITS - 1, kind + ' counterattacks');
    stone.stoneAct(w, s, 1 / 30);
    assert.equal(s.stoneHits, stone.STONE_HITS - 1, kind + ' respects cooldown');
  }
});

test('children do not counterattack and defenders cannot strike through walls', () => {
  for (const blocked of [false, true]) {
    const w = quiet();
    w.humans.length = 0;
    const x = w.camp.x + 700, y = w.camp.y + 200;
    const s = stone.awaken(w, { x, y, dir: 1 });
    addHuman(w, x + 20, y, false, { child: !blocked });
    if (blocked) w.nav.wallBetween = () => true;
    stone.stoneThink(w, s);
    stone.stoneAct(w, s, 1 / 30);
    assert.equal(s.stoneHits, stone.STONE_HITS);
  }
});


test('a worker joins the defense of a comrade against a Stone Person from beyond melee range', () => {
  const { updateHuman } = require(path.join(root, 'humans.ts'));
  const w = quiet();
  w.humans.length = 0;
  const h = addHuman(w, w.camp.x, w.camp.y, false, { role: 'gatherer', think: 0, cd: 0 });
  const s = stone.awaken(w, { x: h.x + 180, y: h.y, dir: -1 });
  s.state = 'chase';
  s.targetId = h.id;
  const helper = addHuman(w, h.x - 40, h.y, false, { role: 'builder', think: 0 });
  for (const e of [s, h, helper]) { w.byId.set(e.id, e); w.creatureHash.insert(e); }
  updateHuman(w, helper, 1 / 30);
  assert.equal(helper.targetId, s.id);
  assert.ok(['hunt', 'aim'].includes(helper.state));
});
