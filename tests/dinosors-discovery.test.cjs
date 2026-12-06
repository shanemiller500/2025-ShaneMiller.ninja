// Phase 2 of the fun roadmap: legendary beasts, the Trophy Hall, fossil sets, artifacts, discovery marks on the minimap.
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
const { dinoMaxHp } = require(path.join(root, 'sim', 'dinos.ts'));
const { LEGEND, LEGENDS } = require(path.join(root, 'sim', 'legends.ts'));
const museum = require(path.join(root, 'sim', 'museum.ts'));
const { discoveryMarks, FINDS_EACH } = require(path.join(root, 'sim', 'discovery.ts'));
const zoo = require(path.join(root, 'sim', 'zoo.ts'));
const { steadyFactors } = require(path.join(root, 'sim', 'morale.ts'));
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
function people(w, n) {
  const hs = [];
  for (let i = 0; i < n; i++) hs.push(addHuman(w, w.camp.x + (i % 6) * 14, w.camp.y + 40 + Math.floor(i / 6) * 14));
  return hs;
}
/** run the discovery systems only */
function discoveryFor(w, secs, dt = 0.5) {
  for (let t = 0; t < secs; t += dt) {
    w.elapsed += dt;
    w.discovery.update(w, dt);
  }
}
const toasts = (w) => w.events.filter((e) => e.type === 'toast');
const majors = (w) => toasts(w).filter((e) => e.major);
function building(w, kind, dx, dy, w_ = 4, h_ = 3) {
  const tx = Math.floor((w.camp.x + dx) / TILE), ty = Math.floor((w.camp.y + dy) / TILE);
  const b = { id: w.nextId(), kind, tx, ty, x: (tx + w_ / 2) * TILE, y: (ty + h_) * TILE - TILE / 2, built: 1, hp: 600, have: {} };
  w.colony.buildings.push(b);
  w.colony.version++;
  return b;
}
/** a legend under way: that one, and its animal */
function legend(w, id) {
  assert.ok(w.discovery.legends.begin(w, id), `${id} began`);
  return w.discovery.legends.beast(w);
}

/* ------------------------------ legends ------------------------------ */

test('a rumour comes from day 3 with 6 people: one legend at a time, an alpha with a name, made on its own dice', () => {
  const a = world(7301);
  const b = world(7301);
  people(a, 6);
  people(b, 6);
  a.day = b.day = 2;
  // (a new world settles in before the first rumour)
  discoveryFor(a, 5);
  assert.equal(a.discovery.legends.hunt, null, 'not in the first minutes');
  a.elapsed = LEGEND.settle;
  discoveryFor(a, 5);
  assert.equal(a.discovery.legends.hunt, null, 'not before day 3');
  a.day = 3;
  a.events.length = 0;
  discoveryFor(a, 5);
  const h = a.discovery.legends.hunt;
  assert.ok(h, 'a rumour');
  assert.equal(h.phase, 'rumour');
  assert.ok(majors(a).some((e) => /legend stirs/i.test(e.text)), 'a big-event headline');
  const d = a.discovery.legends.beast(a);
  assert.equal(d.tier, 2, 'an alpha');
  assert.equal(d.name, LEGENDS.find((l) => l.id === h.id).name);
  assert.ok(d.genes.size >= LEGEND.size - 1e-9 && d.genes.tough >= LEGEND.tough - 1e-9, 'bigger + tougher than its kind');
  // the world's own dice are untouched: both worlds roll the same next number
  assert.equal(a.rng(), b.rng(), 'w.rng not used');
  // only one at a time
  assert.equal(a.discovery.legends.begin(a), false);
  // a world without 6 people hears nothing
  const c = world(7301);
  c.elapsed = LEGEND.settle;
  people(c, 3);
  discoveryFor(c, 5);
  assert.equal(c.discovery.legends.hunt, null);
});

test('rumour → tracks → sighted as our people close in; the minimap shows a circle, then the beast', () => {
  const w = world(7302);
  const [p] = people(w, 6);
  const d = legend(w, 'blackfang');
  let m = discoveryMarks(w).find((x) => x.kind === 'legend');
  assert.ok(m && m.r === LEGEND.rumourR, 'a wide circle for the rumour');
  p.x = d.x + 1000;
  p.y = d.y;
  discoveryFor(w, 2);
  assert.equal(w.discovery.legends.hunt.phase, 'tracks');
  m = discoveryMarks(w).find((x) => x.kind === 'legend');
  assert.equal(m.r, LEGEND.tracksR, 'a smaller circle for the tracks');
  assert.ok(Math.hypot(m.x - d.x, m.y - d.y) <= LEGEND.tracksR, 'and the beast is inside it');
  p.x = d.x + 300;
  w.events.length = 0;
  discoveryFor(w, 2);
  assert.equal(w.discovery.legends.hunt.phase, 'sighted');
  assert.ok(majors(w).some((e) => /sighted/i.test(e.text)));
  m = discoveryMarks(w).find((x) => x.kind === 'legend');
  assert.equal(m.r, undefined, 'a spot now');
  assert.deepEqual([m.x, m.y], [d.x, d.y]);
});

test('slain by our people: trophy, the Legendary title, its gift (Blackfang: +8% damage), word spreads, a festival', () => {
  const w = world(7303);
  const [p] = people(w, 6);
  const d = legend(w, 'blackfang');
  const dmg0 = w.civ.dmgMul(w, p, 1);
  w.events.length = 0;
  for (let k = 0; k < 400 && w.dinos.includes(d); k++) hitDino(w, d, dinoMaxHp(d) * 0.2, d.x - 20, d.y, p);
  assert.ok(!w.dinos.includes(d), 'down');
  const L = w.discovery.legends;
  assert.equal(L.hunt, null);
  assert.equal(L.done.blackfang.how, 'slain');
  assert.ok(w.discovery.museum.has('legend:blackfang'), 'its fang in the hall');
  assert.ok(w.discovery.museum.has('alpha:allo'), 'and an alpha skull');
  assert.equal(w.purpose.heroes.titleOf(p.id).id, 'legendary');
  assert.ok(Math.abs(w.civ.dmgMul(w, p, 1) / dmg0 - 1.08) < 1e-9, 'Blackfang\'s teeth: +8%');
  assert.ok(w.purpose.festival.pending.some((r) => /Blackfang/.test(r.why)), 'a festival is planned');
  assert.ok(w.purpose.morale.bumps.some((b) => b.why === 'A legend overcome'));
  assert.ok(w.events.some((e) => e.type === 'discover' && e.id === 'legend'));
  assert.ok(L.nextAt > w.elapsed, 'a gap before the next rumour');
});

test('taken alive: worn down with nets + a free zoo enclosure, it is netted, dragged home and caged', () => {
  const w = world(7304);
  const [p] = people(w, 6);
  const d = legend(w, 'deepjaw');
  const b = building(w, 'zoo', 240, 160, 8, 5);
  w.colony.kits.add(zoo.NETS_KIT);
  // capture off: it would be finished; capture on (the default): netted at CAPTURE_AT
  assert.equal(w.discovery.legends.capture, true);
  for (let k = 0; k < 400 && !d.netted && w.dinos.includes(d); k++) hitDino(w, d, dinoMaxHp(d) * 0.05, d.x - 20, d.y, p);
  assert.ok(d.netted, 'netted, not killed');
  assert.ok(d.health > 0);
  assert.ok(w.discovery.legends.hunt.haul);
  // somebody walks along with it
  const pn = zoo.pen(b);
  for (let i = 0; i < 4000 && !d.caged; i++) {
    p.x = d.x + 20;
    p.y = d.y;
    w.elapsed += 0.1;
    w.discovery.update(w, 0.1);
  }
  assert.equal(d.caged, b.id, 'in the enclosure');
  assert.ok(Math.hypot(d.x - pn.cx, d.y - pn.cy) < 5);
  discoveryFor(w, 2);
  assert.equal(w.discovery.legends.done.deepjaw.how, 'captured');
  assert.ok(w.discovery.legends.has('deepjaw'), 'its gift');
  assert.equal(zoo.zooView(w, b).beast.name, 'Deepjaw', 'the zoo card calls it by its name');
});

test('left alone in the nets (nobody with it), it tears free', () => {
  const w = world(7305);
  const [p] = people(w, 6);
  const d = legend(w, 'blackfang');
  building(w, 'zoo', 240, 160, 8, 5);
  w.colony.kits.add(zoo.NETS_KIT);
  for (let k = 0; k < 400 && !d.netted; k++) hitDino(w, d, dinoMaxHp(d) * 0.05, d.x - 20, d.y, p);
  assert.ok(d.netted);
  p.x = d.x + 3000;
  discoveryFor(w, LEGEND.alone + 2, 0.25);
  assert.equal(d.netted, false, 'loose again');
  assert.ok(w.discovery.legends.hunt && !w.discovery.legends.hunt.haul);
});

test('Old Scarhorn can be won over (slowly): a living legend, and the tale lifts morale for good', () => {
  const w = world(7306);
  const [p] = people(w, 6);
  const d = legend(w, 'oldScarhorn');
  assert.equal(d.species, 'trike');
  const { tameMul } = require(path.join(root, 'sim', 'legends.ts'));
  assert.equal(tameMul(w, d), LEGEND.tameMul, 'it takes much longer');
  d.owner = true;
  w.discovery.legends.tamed(w, d, p);
  assert.equal(w.discovery.legends.done.oldScarhorn.how, 'tamed');
  assert.equal(w.discovery.museum.pieces.get('legend:oldScarhorn').note, 'alive');
  assert.ok(steadyFactors(w).some((f) => /Old Scarhorn/.test(f.why) && f.amt === 3));
});

test('the White Tyrant is the peaks\' own Snow Rex, made a legend (none there: it can\'t come yet)', () => {
  const w = world(7307);
  people(w, 6);
  assert.equal(w.discovery.legends.begin(w, 'whiteTyrant'), false, 'no Snow Rex, no White Tyrant');
  const { addDino } = require(path.join(root, 'sim', 'dinos.ts'));
  const rex = addDino(w, 'snowRex', w.camp.x + 2000, w.camp.y);
  assert.ok(w.discovery.legends.begin(w, 'whiteTyrant'));
  assert.equal(w.discovery.legends.beast(w), rex, 'the same animal');
  assert.equal(rex.name, 'The White Tyrant');
  assert.equal(rex.tier, 2);
});

test('a legend not dealt with slips away (it may come back); one that came for the hunt leaves the land', () => {
  const w = world(7308);
  people(w, 6);
  const d = legend(w, 'blackfang');
  w.events.length = 0;
  discoveryFor(w, LEGEND.stays + 5, 1);
  assert.equal(w.discovery.legends.hunt, null);
  assert.equal(w.discovery.legends.escaped.blackfang, 1);
  assert.ok(!w.dinos.includes(d), 'gone from the land');
  assert.ok(toasts(w).some((e) => /slipped away/.test(e.text)));
  assert.ok(!w.discovery.legends.has('blackfang'), 'no gift');
});

test('legends: a hunt, the done list and the capture choice survive save + load', () => {
  const w = world(7309);
  const [p] = people(w, 6);
  legend(w, 'oldScarhorn');
  w.discovery.legends.done.deepjaw = { how: 'slain', day: 3, by: 'Ugg' };
  w.discovery.legends.capture = false;
  const d = w.discovery.legends.beast(w);
  p.x = d.x + 1000;
  p.y = d.y;
  discoveryFor(w, 2);
  const l = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  const L = l.discovery.legends;
  assert.equal(L.hunt.id, 'oldScarhorn');
  assert.equal(L.hunt.phase, 'tracks');
  assert.equal(L.beast(l).name, 'Old Scarhorn');
  assert.equal(L.beast(l).tier, 2);
  assert.equal(L.done.deepjaw.how, 'slain');
  assert.equal(L.capture, false);
  assert.ok(L.has('deepjaw'));
});

/* ------------------------------ the Trophy Hall ------------------------------ */

test('a finished fossil set: research +5% for good, a skeleton, and a mystery to look into', () => {
  const w = world(7310);
  people(w, 4);
  const set = museum.FOSSIL_SETS.find((s) => s.id === 'hunters');
  w.events.length = 0;
  for (const m of set.members.slice(0, -1)) museum.addFossil(w, m.slice('fossil:'.length));
  assert.equal(w.discovery.museum.sets.size, 0);
  assert.ok(toasts(w).some((e) => /3 of 4 for the The Great Hunters|3 of 4/.test(e.text)), 'progress is shown');
  museum.addFossil(w, set.members.at(-1).slice('fossil:'.length));
  assert.ok(w.discovery.museum.sets.has('hunters'));
  assert.equal(w.discovery.museum.researchMul(), 1.05);
  assert.ok(majors(w).some((e) => /Fossil set complete/.test(e.text)));
  assert.ok(w.flags.has('mystery:giantBones'), 'a hook for the mysteries');
  assert.ok(discoveryMarks(w).some((m) => m.kind === 'mystery'), 'a ? on the map');
  // research points come in 5% faster
  w.civ.current = Object.keys(require(path.join(root, 'data', 'civ.ts')).CIV_TECH)[0];
  w.civ.ready = () => true;
  w.civ.rp = 0;
  w.civ.addRp(w, 10);
  assert.ok(Math.abs(w.civ.rp - 10.5) < 1e-9 || w.civ.current === null, `rp ${w.civ.rp}`);
  // duplicates add a little, but never finish a set twice
  museum.addFossil(w, 'trex');
  assert.equal(w.discovery.museum.pieces.get('fossil:trex').n, 2);
  assert.equal(w.discovery.museum.sets.size, 1);
});

test('the old bones of an animal that died of age are brought in by whoever walks past', () => {
  const w = world(7311);
  const [p] = people(w, 2);
  const it = w.addItem('fossil', p.x + 500, p.y, { species: 'stego' });
  discoveryFor(w, 4);
  assert.ok(w.items.includes(it), 'nobody near');
  p.x = it.x + 20;
  p.y = it.y;
  discoveryFor(w, 4);
  assert.ok(!w.items.includes(it), 'picked up');
  assert.ok(w.discovery.museum.has('fossil:stego'));
});

test('the Trophy Hall opens: a headline, one of each rare stone into the cases (keeping some back), morale, caravan tips', () => {
  const w = world(7312);
  people(w, 6);
  museum.addArtifact(w, 'a bone flute', '🪈');
  Object.assign(w.camp.stock, { pearl: 3, diamond: 2, crystal: 1, meteorite: 2 });
  assert.equal(museum.museumTip(w), 0, 'no hall, no tips');
  assert.deepEqual(museum.museumFactors(w), []);
  const hall = building(w, 'museum', 200, -120);
  w.events.length = 0;
  discoveryFor(w, 4);
  assert.ok(majors(w).some((e) => /Trophy Hall is open/.test(e.text)));
  assert.ok(w.purpose.festival.pending.some((r) => /Trophy Hall/.test(r.why)));
  assert.equal(w.camp.stock.pearl, 2, 'one pearl in the case');
  assert.equal(w.camp.stock.meteorite, 1);
  assert.equal(w.camp.stock.diamond, 2, 'diamonds kept back (two make a drill)');
  assert.equal(w.camp.stock.crystal, 1, 'the last crystal kept back');
  assert.ok(w.discovery.museum.has('gem:pearl') && !w.discovery.museum.has('gem:diamond'));
  const v = w.discovery.museum.value(w);
  assert.ok(v >= 6 + 4 + 8, `value ${v}`);
  const f = museum.museumFactors(w)[0];
  assert.ok(f && f.amt >= 1 && f.amt <= museum.MUSEUM.moraleMax);
  assert.ok(steadyFactors(w).some((x) => x.icon === '🏛️'), 'in the morale factors');
  w.discovery.museum.add(w, 'legend:x', 'legend', 'X', '🌟');
  assert.ok(museum.museumTip(w) >= 1, 'caravans tip for a grand enough hall');
  assert.equal(hall.kind, 'museum');
});

test('a bone bed artifact goes to the hall (no more "1 gold"), on the same one roll as before', () => {
  const a = world(7313);
  const b = world(7313);
  const node = (w, kind) => {
    const n = { id: w.nextId(), kind, x: w.camp.x + 300, y: w.camp.y, amount: 9, max: 9, found: true, variant: 0 };
    w.colony.nodes.push(n);
    return n;
  };
  const gold = a.camp.stock.gold;
  a.colony.mine(a, node(a, 'artifact'));
  assert.equal(a.camp.stock.gold, gold, 'no gold any more');
  assert.equal(Array.from(a.discovery.museum.pieces.values()).filter((p) => p.cat === 'artifact').length, 1);
  a.colony.mine(a, node(a, 'fossil'));
  assert.equal(Array.from(a.discovery.museum.pieces.values()).filter((p) => p.cat === 'fossil').length, 1);
  b.rng();
  b.rng();
  assert.equal(a.rng(), b.rng(), 'one world roll each, as before');
});

test('the minimap marks rare finds once spotted (not before), and the caves looked into', () => {
  const w = world(7314);
  const n = { id: w.nextId(), kind: 'diamond', x: 900, y: 900, amount: 3, max: 3, found: false, variant: 0 };
  w.colony.nodes.push(n);
  assert.ok(!discoveryMarks(w).some((m) => m.kind === 'find' && m.x === 900));
  n.found = true;
  assert.ok(discoveryMarks(w).some((m) => m.kind === 'find' && m.icon === '💎'));
  w.atlas.caves.add(0);
  assert.ok(discoveryMarks(w).some((m) => m.kind === 'cave'));
  // a late game's sky drops meteorites everywhere: only the few nearest home of each kind are marked
  for (let i = 0; i < 30; i++) w.colony.nodes.push({ id: w.nextId(), kind: 'meteorite', x: w.camp.x + 200 + i * 90, y: w.camp.y, amount: 1, max: 1, found: true, variant: 0 });
  const met = discoveryMarks(w).filter((m) => m.icon === '☄️');
  assert.equal(met.length, FINDS_EACH);
  assert.ok(met.every((m) => m.x <= w.camp.x + 200 + (FINDS_EACH - 1) * 90), 'the nearest ones');
});

test('an alpha brought down leaves its skull for the hall; dragon remains + Deep finds go in too', () => {
  const w = world(7315);
  const [p] = people(w, 3);
  const { addDino } = require(path.join(root, 'sim', 'dinos.ts'));
  const d = addDino(w, 'raptor', w.camp.x + 300, w.camp.y, { tier: 2 });
  for (let k = 0; k < 400 && w.dinos.includes(d); k++) hitDino(w, d, dinoMaxHp(d) * 0.3, d.x - 20, d.y, p);
  assert.ok(w.discovery.museum.has('alpha:raptor'));
  museum.addDeepFind(w, 'skull fragment', true);
  assert.equal(w.discovery.museum.pieces.get('deep:skull fragment').note, 'cracked');
});

test('the Trophy Hall and its finds survive save + load; a save from before Phase 2 loads with nothing found', () => {
  const w = world(7316);
  people(w, 3);
  museum.addFossil(w, 'trex');
  museum.addArtifact(w, 'a shell necklace', '🐚');
  w.discovery.museum.opened = true;
  const data = JSON.parse(JSON.stringify(w.serialize()));
  const l = World.deserialize(data);
  assert.ok(l.discovery.museum.has('fossil:trex') && l.discovery.museum.has('artifact:shell necklace'));
  assert.equal(l.discovery.museum.opened, true);
  delete data.discovery;
  const old = World.deserialize(data);
  assert.equal(old.discovery.museum.pieces.size, 0);
  assert.equal(old.discovery.legends.hunt, null);
  assert.equal(old.discovery.legends.capture, true);
});
