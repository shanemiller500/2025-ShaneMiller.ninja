const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { addHuman, updateHuman } = require('./humans.ts');
const { addDino } = require('./dinos.ts');
const { hitDino } = require('./tribe.ts');
const { hurtHuman } = require('./injury.ts');
const { rememberAttack, combatStep, nearbyDefenseTick } = require('./combatResponse.ts');
const { seedOrcs, orcFolk, orcStep, orcCamp, placeOrcPack } = require('./lavaOrcs.ts');
const { orcPack, orcPackId, razeByOrc } = require('./orcHunt.ts');
const { EASTERN_REALMS_FLAG } = require('./easternRegions.ts');
const { T, TILE } = require('./types.ts');
const { isProtected } = require('./monks.ts');

function fixture() {
  const w = new World(93, false, 6);
  w.flags.add(EASTERN_REALMS_FLAG);
  w.nav.sync(w); seedOrcs(w);
  w.rivals.brutes = orcFolk(w).slice(0, 3);
  w.rivals.started = true;
  w.randomEvents.enabled = false; w.weather.auto = false; w.time = 12; w.timePaused = true;
  const b = w.rivals.brutes[0], at = orcCamp(w, 0);
  for (const o of w.rivals.brutes) { o.x = at.x + (o.id % 3) * 12; o.y = at.y; }
  return { w, b, at };
}
function tick(w, seconds = 1) {
  for (let k = 0; k < seconds * 30; k++) { w.elapsed += 1 / 30; w.rivals.update(w, 1 / 30); }
}

test('nearby idle orcs provoke people, herbivores, predators, young animals and Yetis in the live world loop', () => {
  for (const kind of ['person', 'child', 'stranger', 'trike', 'trex', 'yeti', 'young', 'ptera', 'mosa', 'stoneFolk']) {
    const { w, b } = fixture(); w.rivals.brutes = [b];
    const x = w.camp.x, y = w.camp.y + 100;
    for (let ty = Math.floor(y / TILE) - 4; ty <= Math.floor(y / TILE) + 4; ty++) for (let tx = Math.floor(x / TILE) - 5; tx <= Math.floor(x / TILE) + 5; tx++) w.terrain.setTile(tx, ty, T.Dirt);
    b.x = x + 20; b.y = y; b.targetId = 0; b.cd = 100;
    const u = ['person', 'child', 'stranger'].includes(kind)
      ? addHuman(w, x, y, kind === 'child', { stranger: kind === 'stranger', cd: 0 })
      : addDino(w, kind === 'young' ? 'trike' : kind, x, y, { growth: kind === 'young' ? 0.2 : 1, health: 1, homeX: x, homeY: y });
    if (kind === 'ptera') u.z = 80;
    if (kind === 'mosa') w.terrain.setTile(Math.floor(x / TILE), Math.floor(y / TILE), T.Deep);
    nearbyDefenseTick(w);
    assert.equal(u.combatMemory?.enemy, b.id, `${kind} notices the orc before its first attack`);
    const hp = b.hp;
    for (let k = 0; k < (kind === 'ptera' ? 14 : 2); k++) w.update(0.1);
    assert.ok(b.hp < hp, `${kind} actually damages the orc in World.update`);
    if (kind === 'mosa') assert.equal(w.terrain.tileAt(u.x, u.y), T.Deep, 'swimmers defend from the water');
  }
});

test('orc awareness respects walls and the Lava Kingdom alliance', () => {
  const { w, b, at } = fixture(); w.rivals.brutes = [b];
  b.targetId = 0;
  const h = addHuman(w, at.x + 100, at.y);
  const lava = addDino(w, 'lavaFolk', at.x + 20, at.y, { growth: 1 });
  const wallBetween = w.nav.wallBetween;
  w.nav.wallBetween = () => true;
  nearbyDefenseTick(w); assert.equal(h.combatMemory, undefined);
  w.nav.wallBetween = wallBetween;
  nearbyDefenseTick(w);
  assert.equal(h.combatMemory?.enemy, b.id);
  assert.equal(lava.combatMemory, undefined, 'lava people remain friendly with their orcs');
});

test('other peoples defend against orcs even when ordinary clan diplomacy is neutral', () => {
  const { w, b, at } = fixture();
  const defender = { ...w.rivals.brutes[1], id: w.nextId(), name: 'Defender', orc: undefined, clan: 1, x: b.x + 20, y: b.y, targetId: 0 };
  w.rivals.brutes = [b, defender]; b.targetId = 0;
  assert.equal(w.diplomacy.hostile('clan:1', 'clan:-2'), false);
  nearbyDefenseTick(w);
  assert.equal(defender.combatMemory?.enemy, b.id);
  const hp = b.hp; combatStep(w, defender, 0.1);
  assert.ok(b.hp < hp, 'the defender strikes the hunting orc');
});

test('orcs hunt in fast, cohesive packs without waiting for a Lava-Yeti war', () => {
  const { w, b, at } = fixture();
  const h = addHuman(w, at.x - 300, at.y, false, { name: 'Quarry' });
  const start = b.x;
  tick(w, 1);
  assert.ok(b.x < start - 40, 'the pack moves quickly toward its quarry');
  assert.ok(w.rivals.brutes.every(o => o.targetId === h.id));
  assert.equal(new Set(w.rivals.brutes.map(orcPackId)).size, 1);
  assert.ok(w.rivals.brutes.every(o => Math.hypot(o.x - b.x, o.y - b.y) < 260));
  assert.equal(orcPack(w, b).target, h.id);
});

test('People tool creates green and burnt hunting packs with separate identities that survive saving', () => {
  const { w, b, at } = fixture();
  const green = placeOrcPack(w, at.x + 60, at.y + 60, 'green');
  const burnt = placeOrcPack(w, at.x + 60, at.y + 110, 'burnt');
  assert.ok(Array.isArray(green) && green.length === 3);
  assert.ok(Array.isArray(burnt) && burnt.length === 3);
  assert.ok(green.every(o => o.orc === 'green'));
  assert.ok(burnt.every(o => o.orc === 'burnt'));
  assert.equal(new Set(green.map(orcPackId)).size, 1);
  assert.notEqual(orcPackId(green[0]), orcPackId(burnt[0]));
  assert.notEqual(orcPackId(green[0]), orcPackId(b));
  assert.equal(new Set(orcFolk(w).map(o => o.id)).size, orcFolk(w).length);
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  for (const pack of [green, burnt]) {
    const saved = orcFolk(loaded).filter(o => o.orcPack === pack[0].orcPack);
    assert.equal(saved.length, 3);
    assert.ok(saved.every(o => o.orc === pack[0].orc));
  }
});

test('People tool refuses water and outside-map placement without creating partial packs', () => {
  const { w, at } = fixture();
  const before = orcFolk(w).length;
  w.terrain.setTile(Math.floor(at.x / TILE), Math.floor(at.y / TILE), T.Deep);
  assert.equal(typeof placeOrcPack(w, at.x, at.y, 'green'), 'string');
  assert.equal(typeof placeOrcPack(w, -100, at.y, 'burnt'), 'string');
  assert.equal(orcFolk(w).length, before);
});

test('packs kill and eat people, recording a meal rather than an immortal downed victim', () => {
  const { w, b, at } = fixture();
  const h = addHuman(w, at.x + 20, at.y, false, { name: 'Quarry', hp: 0.15 });
  tick(w, 2);
  assert.ok(!w.humans.includes(h));
  assert.ok(orcFolk(w).some(o => o.orcMeals > 0));
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(loaded.humans.length, 0, 'the death persists');
  assert.ok(orcFolk(loaded).some(o => o.orcMeals > 0), 'the meal count persists');
});

test('monks answer orcs with kung fu, but a pack can overwhelm and eat them', () => {
  const { w, b, at } = fixture();
  w.monks.enabled = true; w.monks.seed(w);
  const m = w.monks.list[0]; w.monks.list = [m];
  m.x = at.x + 15; m.y = at.y; m.hp = 0.55;
  assert.equal(isProtected(m), true, 'other peoples still respect the monks');
  assert.equal(isProtected(m, b), false, 'orcs can hunt them');
  orcStep(w, b, 1 / 30);
  assert.ok(b.hp < 1, 'kung fu hurts the orc');
  assert.ok(m.strike > 0, 'the kick has a visible pose');
  tick(w, 3);
  assert.ok(!w.monks.list.includes(m));
  assert.ok(orcFolk(w).some(o => o.orcMeals > 0));
});

test('orc conquest removes buildings and homes permanently instead of leaving an auto-rebuild blueprint', () => {
  const { w, b, at } = fixture();
  for (let y = Math.floor(at.y / TILE) - 4; y <= Math.floor(at.y / TILE) + 4; y++) for (let x = Math.floor(at.x / TILE) - 4; x <= Math.floor(at.x / TILE) + 4; x++) w.terrain.setTile(x, y, T.Dirt);
  const building = w.colony.addBuilding(w, 'storage', at.x + 55, at.y);
  assert.ok(building); building.built = 1; building.hp = 40;
  const shelter = { id: w.nextId(), x: at.x - 40, y: at.y, hp: 0.2, stage: 3, have: 0, plan: 'hut', tier: 1, up: false, upHave: {} };
  w.shelters.push(shelter);
  razeByOrc(w, b);
  assert.ok(!w.colony.buildings.includes(building));
  assert.ok(!w.shelters.includes(shelter));
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.ok(!loaded.colony.buildings.some(o => o.kind === 'storage'));
  assert.equal(loaded.shelters.length, 0);
});

test('a worker fights back with their equipped weapon and resumes gathering with their cargo intact', () => {
  const { w, b, at } = fixture(); w.rivals.brutes = [b];
  const h = addHuman(w, at.x + 20, at.y, false, { role: 'gatherer', state: 'gather', targetId: 12345, tx: at.x + 250, ty: at.y, task: 'stone', carry: 'stone', carryN: 3, cd: 0 });
  b.hp = 0.001;
  hurtHuman(w, h, 0.05, b.x, b.y, 'bite', b);
  assert.equal(h.combatMemory.state, 'gather');
  h.x = b.x + 10; h.y = b.y;
  combatStep(w, h, 1 / 30);
  assert.ok(!w.rivals.brutes.includes(b), 'the worker killed the attacker');
  combatStep(w, h, 1 / 30);
  assert.equal(h.state, 'gather'); assert.equal(h.targetId, 12345); assert.equal(h.tx, at.x + 250);
  assert.equal(h.task, 'stone'); assert.equal(h.carryN, 3); assert.equal(h.combatMemory, undefined);
});

test('armed workers use arrows against orcs, while water and snow are used against lava', () => {
  const { w, b, at } = fixture();
  const h = addHuman(w, at.x - 100, at.y, false, { role: 'gatherer', cd: 0 });
  w.camp.learned.add('bow');
  rememberAttack(w, h, b.x, b.y, b); combatStep(w, h, 1 / 30);
  assert.ok(w.tribe.projectiles.some(p => p.target === b.id && p.source === h.id));
  const lava = require('./lavaFolk.ts');
  const d = lava.spawnLavaFolk(w, h.x - 130, h.y);
  w.byId.set(d.id, d); w.camp.stock.water = 4;
  h.combatMemory = undefined; h.cd = 0;
  rememberAttack(w, h, d.x, d.y, d); combatStep(w, h, 1 / 30);
  assert.ok(w.camp.stock.water < 4, 'a worker throws water at lava');
  h.cd = 0; w.camp.stock.water = 0;
  w.terrain.setTile(Math.floor(h.x / TILE), Math.floor(h.y / TILE), T.Snow);
  combatStep(w, h, 1 / 30);
  assert.ok(h.cd > 0, 'the snowball attack uses its reload');
});

test('humans, Yetis, capable animals and Lava Monsters recover at home, then resume the original mission', () => {
  for (const kind of ['human', 'yeti', 'trike', 'lavaFolk']) {
    const { w, b } = fixture(); w.rivals.brutes = [b];
    const home = { x: w.camp.x, y: w.camp.y + 40 };
    const u = kind === 'human' ? addHuman(w, home.x, home.y, false, { state: 'gather', task: 'wood', tx: home.x + 500, ty: home.y, targetId: 123 })
      : addDino(w, kind, home.x, home.y, { state: 'wander', growth: 1, homeX: home.x, homeY: home.y, tx: home.x + 500, ty: home.y, targetId: 123 });
    b.x = u.x + 30; b.y = u.y;
    const enemy = kind === 'lavaFolk' ? addDino(w, 'yeti', u.x + 30, u.y) : b;
    rememberAttack(w, u, enemy.x, enemy.y, enemy);
    if (kind === 'human') u.hp = 0.2; else u.health = 0.2;
    if (enemy.kind === 'dino') w.removeDino(enemy); else w.rivals.kill(w, enemy);
    combatStep(w, u, 0.1);
    assert.equal(u.combatMemory.phase, 'recover', kind);
    for (let i = 0; i < 40 && u.combatMemory; i++) { w.elapsed += 1; combatStep(w, u, 1); }
    assert.equal(u.combatMemory, undefined, kind + ' recovered');
    assert.equal(u.tx, home.x + 500); assert.equal(u.targetId, 123);
    assert.equal(u.state, kind === 'human' ? 'gather' : 'wander');
  }
});

test('interrupted player tasks survive a save during recovery and new player orders take priority', () => {
  const { w, b, at } = fixture();
  const h = addHuman(w, at.x + 20, at.y, false, { role: 'gatherer' });
  const task = w.tasks.add(w, { kind: 'mine', icon: 'pick', label: 'Mine this stone', x: at.x + 200, y: at.y, target: 123 }, [h]);
  h.taskId = task.id; h.state = 'gather'; h.task = 'stone'; h.targetId = 123; h.tx = task.x; h.ty = task.y;
  hurtHuman(w, h, 0.7, b.x, b.y, 'bite', b);
  combatStep(w, h, 1 / 30);
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  const worker = loaded.humans.find(o => o.id === h.id);
  assert.ok(worker.combatMemory); assert.equal(worker.combatMemory.phase, 'recover');
  assert.equal(worker.taskId, task.id); assert.equal(loaded.tasks.get(task.id).label, 'Mine this stone');
  worker.order = { kind: 'guard', x: worker.x, y: worker.y + 200 };
  assert.equal(combatStep(loaded, worker, 1 / 30), false);
  assert.equal(worker.combatMemory, undefined, 'the new command overrides the interrupt');
});

test('a Yeti attacked on a mission fights the actual attacker instead of abandoning the job', () => {
  const { w, b, at } = fixture();
  const y = addDino(w, 'yeti', at.x + 20, at.y, { state: 'wander', tx: at.x - 500, ty: at.y, homeX: at.x, homeY: at.y });
  hitDino(w, y, 3, b.x, b.y, b);
  assert.equal(y.combatMemory.enemy, b.id);
  const hp = b.hp; combatStep(w, y, 0.1);
  assert.ok(b.hp < hp, 'the Yeti counterattacks');
});

test('the world ticks an interrupted animal body once per frame and lava still cools during combat', () => {
  const { w, b } = fixture();
  const x = w.camp.x, y = w.camp.y + 100;
  for (let ty = Math.floor(y / TILE) - 4; ty <= Math.floor(y / TILE) + 4; ty++) for (let tx = Math.floor(x / TILE) - 5; tx <= Math.floor(x / TILE) + 10; tx++) w.terrain.setTile(tx, ty, T.Dirt);
  const d = addDino(w, 'trike', x, y, { growth: 1, homeX: x, homeY: y });
  b.x = x + 180; b.y = y;
  rememberAttack(w, d, b.x, b.y, b);
  const age = d.age; w.update(0.1);
  assert.ok(d.age - age > 0.09 && d.age - age < 0.11, 'one body update, not two');
  const lava = addDino(w, 'lavaFolk', x, y + 50, { growth: 1, homeX: x, homeY: y + 50, lavaHeat: 0.001, health: 0.001 });
  const yeti = addDino(w, 'yeti', x + 100, y + 50);
  rememberAttack(w, lava, yeti.x, yeti.y, yeti);
  w.update(0.1);
  assert.ok(!w.dinos.includes(lava), 'an interrupted Lava Monster can still freeze solid');
});

test('orcs never get stuck in the mountains: prey they can\'t reach is given up, and a wedged orc gets out and goes home', () => {
  const hunt = require('./orcHunt.ts');
  const { w, b, at } = fixture();
  w.rivals.brutes = [b];
  b.orcHunger = 0.9;
  // a person shut in by a ring of mountains, out where the orc will see it
  const px = at.x + 700, py = at.y;
  const ptx = Math.floor(px / TILE), pty = Math.floor(py / TILE);
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
    const r = Math.max(Math.abs(dx), Math.abs(dy));
    w.terrain.setTile(ptx + dx, pty + dy, r >= 4 ? T.Mountain : T.Dirt);
  }
  w.nav.sync(w);
  const h = addHuman(w, px, py, false);
  b.x = at.x + 300; b.y = at.y; b.think = 0;
  let wasAfter = false;
  let gaveUp = false;
  let stuckMax = 0;
  for (let k = 0; k < 40 * 30; k++) {
    w.elapsed += 1 / 30;
    w.rivals.update(w, 1 / 30);
    h.x = px; h.y = py;
    const pack = orcPack(w, b);
    if (pack.target === h.id) wasAfter = true;
    else if (wasAfter) gaveUp = true;
    stuckMax = Math.max(stuckMax, hunt.stuckFor(w, b));
  }
  if (wasAfter) assert.ok(gaveUp, 'it gives up on prey it can\'t reach');
  assert.ok(stuckMax < 11, `never wedged for long (${stuckMax.toFixed(1)}s)`);
});

test('a pack with its prey just the other side of a rock face (close, but no way at it) doesn\'t stand there for ever', () => {
  const { w, b, at } = fixture();
  const hunt = require('./orcHunt.ts');
  for (const o of w.rivals.brutes) o.orcHunger = 0.95;
  // a rock wall right between them and a person barely 70 px off
  const px = at.x + 400, py = at.y;
  const wtx = Math.floor((px - 36) / TILE), pty = Math.floor(py / TILE);
  for (let dy = -8; dy <= 8; dy++) for (const dx of [0, 1]) w.terrain.setTile(wtx + dx, pty + dy, T.Mountain);
  w.nav.sync(w);
  const h = addHuman(w, px, py, false);
  for (const o of w.rivals.brutes) { o.x = px - 75 - (o.id % 3) * 6; o.y = py + (o.id % 2) * 8; o.think = 0; }
  let stuckMax = 0, gaveUp = false;
  for (let k = 0; k < 30 * 30; k++) {
    w.elapsed += 1 / 30;
    w.rivals.update(w, 1 / 30);
    h.x = px; h.y = py; h.hp = 1;
    stuckMax = Math.max(stuckMax, hunt.stuckFor(w, b));
    if (orcPack(w, b).target !== h.id) gaveUp = true;
  }
  assert.ok(gaveUp, 'it gives up on the one it can\'t get at');
  assert.ok(stuckMax < 11, `never stood stuck for long (${stuckMax.toFixed(1)}s)`);
});

test('orcs are hard to kill: a blow that floors a Neanderthal only dents an orc, and they heal on their own', () => {
  const { ORC_TAKES } = require('./rivals.ts');
  assert.ok(ORC_TAKES <= 0.5);
  const { w } = fixture();
  const [a, b] = w.rivals.brutes;
  assert.ok(a && b && b.orc, 'two orcs');
  // the same blow on an orc and (with its orc-ness taken away) on an ordinary Neanderthal
  a.orc = undefined;
  a.hp = b.hp = 1;
  w.rivals.hit(w, a, 0.5, a.x + 10, a.y, true);
  w.rivals.hit(w, b, 0.5, b.x + 10, b.y, true);
  assert.ok(1 - b.hp < (1 - a.hp) * 0.5, `orc lost ${1 - b.hp}, other lost ${1 - a.hp}`);
  // left to itself out on the hunt, a hurt orc's cuts close up
  b.hp = 0.6;
  const before = b.hp;
  tick(w, 20);
  assert.ok(b.hp > before, 'healed a little');
});
