// The Yeti clan, part 3 (Nov 2026): tribute demands (gold gilds the castle, workers become thralls in white fur),
// wars only where there's snow (everywhere in winter), routes over the mountains, summer drill that steps up
// their arms + armour, stealth on the snow, and fire (only fire) that kills them + melts their castle.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const Module = require('node:module');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  return resolve.call(this, request.startsWith('@/') ? path.join(__dirname, '..', request.slice(2)) : request, parent, ...rest);
};
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename,
  });
  module._compile(outputText, filename);
};
const root = path.join(__dirname, '..', 'app', 'dinosors');
const { World } = require(path.join(root, 'sim', 'world.ts'));
const { addHuman } = require(path.join(root, 'sim', 'humans.ts'));
const { addDino } = require(path.join(root, 'sim', 'dinos.ts'));
const { TILE, MAP_W } = require(path.join(root, 'sim', 'types.ts'));
const clan = require(path.join(root, 'sim', 'yetiClan.ts'));
const arms = require(path.join(root, 'sim', 'yetiArms.ts'));
const { THRALL_FUR } = require(path.join(root, 'sim', 'yetiTribute.ts'));
const { breathBlast } = require(path.join(root, 'sim', 'breath.ts'));

const DT = 1 / 30;
function run(w, seconds, each) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    w.update(DT);
    w.events.length = 0;
    if (each && each(w, i * DT) === true) return i * DT;
  }
  return -1;
}
/** day 1 = spring, 4 = summer, 7 = autumn, 10 = winter */
function quiet(day = 1, seed = 21) {
  const w = new World(seed);
  w.randomEvents.enabled = false;
  w.weather.auto = false;
  w.weather.rain = 0;
  w.weather.storm = 0;
  w.timePaused = true;
  w.time = 12;
  w.day = day;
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
function yetis(w, n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(...w.snowLife.arrive(w, 'yeti', 1));
  return out;
}
const tick = (w, s = 1) => { for (let k = 0; k < s * 2; k++) { w.elapsed += 0.5; clan.clanTick(w, 0.5); } };
/** A clan with a castle half up, and a few of our people at home. */
function setup(day = 1) {
  const w = quiet(day);
  const ys = yetis(w, 5);
  clan.loadClan(w, { built: 0.5 });
  tick(w);
  for (let k = 0; k < 6; k++) addHuman(w, w.camp.x + k * 20, w.camp.y + 30);
  return { w, ys };
}
/** Bring the envoy to our gates (skip the long walk). */
function envoyAtGates(w, ys) {
  clan.demandNow(w);
  tick(w);
  const r = clan.warRoute(w);
  assert.ok(r && r.kind === 'envoy', `an envoy sets out (${JSON.stringify(r && { kind: r.kind, phase: r.phase })})`);
  // past the muster; then the party is put just short of our town
  for (let k = 0; k < 140 && clan.warRoute(w).phase === 'muster'; k++) tick(w);
  r.route.length = 0;
  const site = clan.castleSite(w);
  const a = Math.atan2(site.y - w.camp.y, site.x - w.camp.x);
  for (const d of ys) { d.x = w.camp.x + Math.cos(a) * 300; d.y = w.camp.y + Math.sin(a) * 300; }
  for (let k = 0; k < 20 && !clan.yetiDemand(w); k++) tick(w);
  const demand = clan.yetiDemand(w);
  assert.ok(demand, `the warlord demands tribute at our gates (${clan.warRoute(w)?.phase})`);
  return demand;
}

test('the warlord demands tribute: we bow and pay gold, it goes on their castle, and they leave us alone', () => {
  const { w, ys } = setup();
  const d = envoyAtGates(w, ys);
  assert.equal(d.workers, 2);
  w.camp.stock.gold = 3;
  assert.match(clan.answerDemand(w, 'gold'), /gold/, 'not enough gold');
  w.camp.stock.gold = 100;
  assert.equal(clan.answerDemand(w, 'gold'), null);
  assert.equal(w.camp.stock.gold, 100 - d.gold, 'paid');
  const info = clan.clanInfo(w);
  assert.equal(info.gold, d.gold, 'the clan has the gold');
  assert.equal(info.submitted, true, 'we have bowed');
  assert.ok(clan.yetiCastle(w).gold > 0, 'the castle is gilded with it');
  assert.equal(clan.yetiDemand(w), null, 'the envoy goes home');
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(clan.clanInfo(loaded).gold, d.gold, 'the gold is saved');
});

test('we hand over workers: they go up to the castle in white yeti fur and labour for the clan', () => {
  const { w, ys } = setup();
  envoyAtGates(w, ys);
  const ours = w.humans.filter((h) => !h.stranger).length;
  assert.equal(clan.answerDemand(w, 'workers'), null);
  const thralls = w.humans.filter((h) => h.yetiThrall);
  assert.equal(thralls.length, 2, 'two handed over');
  for (const h of thralls) {
    assert.equal(h.fur, THRALL_FUR, 'white yeti fur');
    assert.equal(h.stranger, true, 'not ours any more');
  }
  assert.equal(w.humans.filter((h) => !h.stranger).length, ours - 2);
  const site = clan.castleSite(w);
  const d0 = Math.hypot(thralls[0].x - site.x, thralls[0].y - site.y);
  run(w, 40);
  assert.ok(Math.hypot(thralls[0].x - site.x, thralls[0].y - site.y) < d0, 'heading up to the castle');
  for (const y of w.dinos.filter((d) => d.species === 'yeti')) assert.ok(!thralls.some((h) => h.id === y.targetId), 'never a Yeti target');
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(loaded.humans.filter((h) => h.yetiThrall).length, 2, 'saved');
});

test('refuse (or give no answer) and the escort attacks: the clan is at war with us', () => {
  const a = setup();
  envoyAtGates(a.w, a.ys);
  assert.equal(clan.answerDemand(a.w, 'refuse'), null);
  assert.equal(clan.clanInfo(a.w).grudge, true, 'war with us');
  assert.equal(clan.warRoute(a.w).phase, 'attack', 'they attack there and then');
  const b = setup();
  envoyAtGates(b.w, b.ys);
  b.w.elapsed += clan.DEMAND_WAIT + 1;
  tick(b.w);
  assert.equal(clan.clanInfo(b.w).grudge, true, 'no answer is an answer');
});

test('they only make war where there is snow: not on Lava Monsters on bare ground in spring, but in winter, when snow lies everywhere', () => {
  const { w } = setup(1);
  const site = clan.castleSite(w);
  let spot = null;
  for (let r = 1100; r < 4400 && !spot; r += 40) for (let a = 0; a < 6.28 && !spot; a += 0.2) {
    const x = site.x + Math.cos(a) * r, y = site.y + 80 + Math.sin(a) * r;
    if (!clan.snowNear(w, x, y) && w.nav.passable('dino', x, y)) spot = { x, y };
  }
  addDino(w, 'lavaFolk', spot.x, spot.y, { growth: 1, homeX: spot.x, homeY: spot.y });
  clan.loadClan(w, { built: 0.5, demand: 99999 });
  clan.warNow(w);
  tick(w);
  assert.equal(clan.clanInfo(w).war, null, 'no snow there in spring: no war');
  w.day = 10;
  for (let i = 0; i < w.snow.depth.length; i++) w.snow.depth[i] = 0.6;
  clan.warNow(w);
  tick(w);
  const war = clan.clanInfo(w).war;
  assert.ok(war, 'a war in winter');
  assert.ok(war.kind === 'lava' || war.kind === 'town', `on the snowbound land (${war.kind})`);
});

test('war parties travel by the mountains: waypoints on the high ground; and from arms tier 1 they move unseen in the snow', () => {
  const { w } = setup(10);
  for (let i = 0; i < w.snow.depth.length; i++) w.snow.depth[i] = 0.6;
  clan.loadClan(w, { built: 0.5, tier: 1, demand: 99999 });
  clan.warNow(w);
  tick(w);
  const r = clan.warRoute(w);
  assert.ok(r, 'a war');
  assert.ok(r.route.length >= 2, `waypoints (${r.route.length})`);
  const t = w.terrain;
  const elevOf = (p) => t.elev[Math.floor(p.y / TILE) * MAP_W + Math.floor(p.x / TILE)];
  const site = clan.castleSite(w);
  let higher = 0;
  const n = r.route.length + 1;
  r.route.forEach((p, k) => {
    const lx = site.x + ((w.camp.x - site.x) * (k + 1)) / n;
    const ly = site.y + ((w.camp.y - site.y) * (k + 1)) / n;
    if (elevOf(p) >= elevOf({ x: lx, y: ly }) - 0.01) higher++;
  });
  assert.ok(higher >= r.route.length * 0.7, `over the high ground (${higher}/${r.route.length})`);
  assert.equal(r.stealth, true, 'stealthy');
});

test('summer: no wars; they drill in ranks at the castle, and the drill steps their arms + armour up', () => {
  const { w } = setup(4);
  clan.warNow(w);
  tick(w);
  assert.equal(clan.clanInfo(w).war, null, 'no war in summer');
  const armour0 = arms.clanArmor(w);
  let practiced = false;
  run(w, 330, () => { if (arms.clanMissiles(w).length) practiced = true; });
  assert.ok(practiced, 'archers shot at the butts');
  assert.ok(clan.clanInfo(w).tier >= 1, `stepped up (tier ${clan.clanInfo(w).tier})`);
  assert.ok(arms.clanArmor(w) < armour0, 'tougher armour');
  const loaded = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(clan.clanInfo(loaded).tier, clan.clanInfo(w).tier, 'saved');
});

test('fire kills Yetis (frost barely touches one), and dragon fire melts their castle', () => {
  const { w, ys } = setup();
  const y = ys[1];
  const h0 = y.health;
  const dr = w.dragons.summon(w, { x: y.x, y: y.y - 200 });
  dr.breed = 'ice';
  breathBlast(w, dr, y.x, y.y, 'frost', 1);
  const frost = h0 - y.health;
  const h1 = y.health;
  clan.dragonFireAt(w, y.x, y.y, 70, 1, false);
  const fire = h1 - y.health;
  assert.ok(fire > frost * 5, `fire ${fire.toFixed(3)} vs frost ${frost.toFixed(3)}`);
  const site = clan.castleSite(w);
  const b0 = clan.clanInfo(w).built;
  for (let k = 0; k < 10; k++) clan.dragonFireAt(w, site.x, site.y - 60, 70, 1, true);
  assert.ok(clan.clanInfo(w).built < b0, 'the castle melts');
  assert.equal(clan.clanInfo(w).grudge, true, 'and our dragon burning it means war');
});
