// The Lava Kingdom at home (lavaHome.ts) + the Yetis' ambush trees (yetiAmbush.ts): the fortress is home, they
// sleep in it at night, spouts spread their land, and both sides lie in wait to ambush.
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
const { World: BaseWorld } = require(path.join(root, 'world.ts'));
// (these tests keep their Lava Monsters on the first volcano, by the camp: in the game it's long extinct
// (extinctVolcano.ts), so here it's woken for them; the far east's volcano has its kingdom out at its own seat)
class World extends BaseWorld {
  constructor(...a) {
    super(...a);
    this.volcano.extinct = false;
  }
}
const clan = require(path.join(root, 'yetiClan.ts'));
const lava = require(path.join(root, 'lavaFolk.ts'));
const kingdom = require(path.join(root, 'lavaKingdom.ts'));
const race = require(path.join(root, 'armsRace.ts'));
const siege = require(path.join(root, 'iceSiege.ts'));
const home = require(path.join(root, 'lavaHome.ts'));
const amb = require(path.join(root, 'yetiAmbush.ts'));
const hide = require(path.join(root, 'hideouts.ts'));
const eye = require(path.join(root, 'lavaEye.ts'));
const { SHOOT_R } = require(path.join(root, 'ranges.ts'));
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
/** A Yeti clan of n, and a Lava Kingdom of 8 on the first volcano. */
function war(n = 7) {
  const w = quiet();
  for (let i = 0; i < n; i++) w.snowLife.arrive(w, 'yeti', 1);
  for (let k = 0; k < 2; k++) { w.elapsed += 0.5; clan.clanTick(w, 0.5); }
  assert.ok(clan.clanInfo(w).formed, 'a clan');
  const v = w.volcano;
  const folk = [];
  for (let k = 0; k < 8; k++) folk.push(lava.spawnLavaFolk(w, v.x - 160 + (k % 4) * 80, v.y + 230 + Math.floor(k / 4) * 50));
  w.update(1 / 60);
  kingdom.lavaKingdomTick(w);
  assert.ok(kingdom.kingdomAt(w, 0), 'a kingdom');
  return { w, v, folk };
}

/** The kingdom with its fortress (the Eye's tower) standing. */
function fortress() {
  const r = war();
  kingdom.lavaKingdomTick(r.w);
  eye.lavaEyes(r.w).find((e) => e.vi === 0).built = 1;
  kingdom.lavaKingdomTick(r.w);
  assert.ok(home.fortressGate(r.w, 0), 'the fortress stands');
  return r;
}
const subjects = (folk) => folk.filter((d) => !d.lavaKing);

test('the fortress is home: the king\'s throne at its gate, they sleep inside at night and come out at dawn', () => {
  const { w, v, folk } = fortress();
  const gate = home.fortressGate(w, 0);
  const realm = kingdom.lavaKingdoms(w)[0];
  assert.ok(Math.hypot(realm.throne.x - gate.x, realm.throne.y - gate.y) < 140, 'the throne at the gate');
  // nightfall
  w.daylight = 0.1;
  const d = subjects(folk).find((x) => x.id % 4 !== 1);
  assert.equal(home.lavaHomeThink(w, d), true, 'off home to sleep');
  d.x = d.tx; d.y = d.ty;
  home.lavaHomeThink(w, d);
  assert.ok(d.under && hide.isTucked(w, d), 'asleep inside');
  // (still one of the kingdom while it sleeps)
  for (const o of subjects(folk)) { if (o.id % 4 !== 1) { o.x = gate.x; o.y = gate.y; home.lavaHomeThink(w, o); } }
  kingdom.lavaKingdomTick(w);
  assert.ok(kingdom.kingdomAt(w, 0), 'the kingdom stands through the night');
  // morning
  w.daylight = 1;
  home.lavaHomeTick(w);
  assert.ok(!d.under && !hide.isTucked(w, d), 'out again at dawn');
  assert.ok(Math.hypot(d.x - gate.x, d.y - gate.y) < 80, 'out of the gate');
  void v;
});

test('their land spreads: a new lava spout every so often, each further out, never toward the Yetis; burnt ground round them', () => {
  const { w, v } = fortress();
  home.lavaHomeTick(w);
  for (let k = 0; k < 3; k++) { w.elapsed += home.SPOUT_EVERY; home.lavaHomeTick(w); }
  const spouts = home.lavaSpouts(w);
  assert.ok(spouts.length >= 2, `spouts (${spouts.length})`);
  assert.equal(home.spoutCount(w, 0), 3);
  const far = spouts.map((s) => Math.hypot(s.x - v.x, (s.y - v.y - 120) / 0.72));
  assert.ok(far[far.length - 1] > far[0], 'further out each time');
  const castle = clan.castleSite(w);
  const away = Math.atan2(castle.y - v.y, castle.x - v.x);
  for (const s of spouts) {
    const a = Math.atan2(s.y - v.y, s.x - v.x);
    assert.ok(Math.abs(Math.atan2(Math.sin(a - away), Math.cos(a - away))) > 0.8, 'not on the Yetis\' side');
    const i = Math.floor(s.y / TILE) * MAP_W + Math.floor(s.x / TILE);
    assert.ok(w.fire.burnt[i] > 0.5, 'the ground round it is burnt');
  }
});

test('a few lie in wait in the spouts, and burst out at whatever comes close', () => {
  const { w, folk } = fortress();
  home.lavaHomeTick(w);
  for (let k = 0; k < 4; k++) { w.elapsed += home.SPOUT_EVERY; home.lavaHomeTick(w); }
  const guards = subjects(folk).filter((d) => d.id % 4 === 1);
  assert.ok(guards.length >= 1, 'a guard');
  const g = guards[0];
  assert.equal(home.lavaHomeThink(w, g), true, 'off to a spout');
  g.x = g.tx; g.y = g.ty;
  home.lavaHomeThink(w, g);
  assert.ok(hide.isTucked(w, g) && g.under, 'hidden in the spout');
  // a Yeti walks up to it
  const y = clan.clanYetis(w)[0];
  y.x = g.x + 90; y.y = g.y;
  home.lavaHomeTick(w);
  assert.ok(!g.under, 'AMBUSH: out of the spout');
  assert.equal(g.targetId, y.id, 'at the Yeti');
  assert.equal(g.state, 'chase');
});

test('wherever a Lava Monster walks, the ground is burnt', () => {
  const { w, folk } = war();
  const d = folk[0];
  const i = Math.floor(d.y / TILE) * MAP_W + Math.floor(d.x / TILE);
  w.fire.burnt[i] = 0;
  home.lavaFootprintsTick(w, 0.31);
  assert.ok(w.fire.burnt[i] >= 0.8, 'burnt underfoot');
  assert.ok(w.fire.scorched.has(i), 'and it will grow back (the fire system\'s ash)');
});

test('the Yeti clan claims ambush trees further out, hides up them, and drops on what walks under', () => {
  const { w, folk } = war(9);
  amb.yetiAmbushTick(w);
  for (let k = 0; k < 3; k++) { w.elapsed += amb.POST_EVERY; amb.yetiAmbushTick(w); }
  const posts = amb.yetiPosts(w);
  assert.ok(posts.length >= 2, `posts (${posts.length})`);
  const y = clan.clanYetis(w).find((d) => d.id % 4 === 2);
  assert.ok(y, 'a Yeti for the trees');
  y.think = 0;
  assert.equal(amb.yetiAmbushThink(w, y), true, 'off to its tree');
  y.x = y.tx; y.y = y.ty;
  amb.yetiAmbushThink(w, y);
  assert.ok(y.under && hide.isTucked(w, y), 'hidden up the tree');
  for (let k = 0; k < 2; k++) { w.elapsed += 0.5; clan.clanTick(w, 0.5); }
  assert.ok(clan.clanInfo(w).formed, 'still one of the clan');
  // a Lava Monster walks under it
  const lm = folk[1];
  lm.x = y.x + 60; lm.y = y.y;
  amb.yetiAmbushTick(w);
  assert.ok(!y.under, 'AMBUSH: it drops out of the tree');
  assert.equal(y.targetId, lm.id);
});

test('everyone shoots the same standard range: nobody outranges anybody', () => {
  const lw = require(path.join(root, 'lavaWar.ts'));
  const lk = require(path.join(root, 'lavaKing.ts'));
  const ya = require(path.join(root, 'yetiArms.ts'));
  for (const [name, r] of [['lava bow', lw.LAVA_BOW.r], ['castle thrower', kingdom.THROWER_R], ['king\'s bow', lk.KING_BOW.r], ['king\'s spear', lk.KING_SPEAR.r], ['yeti bow', ya.BOW.r], ['icicle lance', siege.LANCE.r], ['lava ball', lava.THROW.max]]) {
    assert.equal(r, SHOOT_R, name);
  }
  const { w } = war();
  race.learn(w, 'lava', 8);
  assert.equal(race.bowReach(w), 1, 'lore never stretches it');
  assert.equal(race.throwerReach(w), 1);
});

test('a lava spout grows bigger and bigger, blows (raining lava), goes small again, and does it all over again', () => {
  const { w } = fortress();
  home.lavaHomeTick(w);
  w.elapsed += home.SPOUT_EVERY;
  home.lavaHomeTick(w);
  const [s] = home.lavaSpouts(w);
  assert.ok(s, 'a spout');
  // step through two whole cycles a second at a time, watching its size + the lava it throws
  let blows = 0, grew = false, small = false, prev = home.spoutGrowth(w, s).scale;
  for (let k = 0; k < home.SPOUT_CYCLE * 2 + 2; k++) {
    const balls = lava.lavaBalls(w).length;
    w.elapsed += 1;
    home.lavaHomeTick(w);
    const g = home.spoutGrowth(w, s);
    if (g.scale > prev + 0.001) grew = true;
    if (g.scale < prev - 0.5) {
      blows++;
      assert.ok(lava.lavaBalls(w).length > balls, 'it blew: lava raining down');
      assert.ok(g.scale < home.SPOUT_SMALL + 0.1, 'and it is small again');
      small = true;
    }
    prev = g.scale;
  }
  assert.ok(grew && small, 'grows, then small again');
  assert.equal(blows, 2, 'over and over (once a cycle)');
});

test('a few of the spouts are giants: they grow as big as a volcano, then erupt far and wide, and do it again', () => {
  const { w } = fortress();
  home.lavaHomeTick(w);
  for (let k = 0; k < home.SPOUT_MAX; k++) { w.elapsed += home.SPOUT_EVERY; home.lavaHomeTick(w); }
  const spouts = home.lavaSpouts(w);
  const giants = spouts.filter((s) => home.isGiantSpout(w, s));
  assert.ok(giants.length >= 1 && giants.length < spouts.length, `a few giants (${giants.length} of ${spouts.length})`);
  const g = giants[0];
  const small = spouts.find((s) => !home.isGiantSpout(w, s));
  let biggest = 0, smallest = 99, erupted = 0, mostBalls = 0;
  for (let k = 0; k < (home.GIANT_CYCLE + home.GIANT_HOLD) * 2 + 2; k++) {
    const balls = lava.lavaBalls(w).length;
    w.elapsed += 1;
    home.lavaHomeTick(w);
    const gr = home.spoutGrowth(w, g);
    biggest = Math.max(biggest, gr.scale);
    smallest = Math.min(smallest, gr.scale);
    if (gr.blown > 0.8) { erupted++; mostBalls = Math.max(mostBalls, lava.lavaBalls(w).length - balls); }
  }
  assert.ok(biggest > home.SPOUT_BIG * 2.5, `as big as a volcano (${biggest.toFixed(2)})`);
  assert.ok(smallest < home.SPOUT_SMALL + 0.1, 'and small again after');
  assert.ok(erupted >= 2, 'erupts over and over');
  assert.ok(mostBalls >= 30, `lava far and wide (${mostBalls})`);
  assert.ok(home.spoutGrowth(w, small).scale <= home.SPOUT_BIG + 0.01, 'the ordinary ones stay small');
});

test('no spout grows over the kingdom: outside the castle ring, clear of its buildings, even a giant at full size', () => {
  const { w, v } = fortress();
  home.lavaHomeTick(w);
  for (let k = 0; k < home.SPOUT_MAX; k++) { w.elapsed += home.SPOUT_EVERY; home.lavaHomeTick(w); }
  const spouts = home.lavaSpouts(w);
  assert.ok(spouts.length >= 2, `spouts (${spouts.length})`);
  const castle = kingdom.lavaCastles(w)[0];
  const realm = kingdom.lavaKingdoms(w)[0];
  for (const s of spouts) {
    // (the cone at its biggest: about 38 px across per unit of size, each side)
    const reach = 38 * (home.isGiantSpout(w, s) ? home.GIANT_BIG : home.SPOUT_BIG);
    for (const pc of castle.pieces) assert.ok(Math.hypot(pc.x - s.x, pc.y - s.y) > reach + 30, `clear of the castle (${Math.round(Math.hypot(pc.x - s.x, pc.y - s.y))} vs ${Math.round(reach)})`);
    assert.ok(Math.hypot(realm.throne.x - s.x, realm.throne.y - s.y) > reach + 60, 'clear of the throne');
    assert.ok(Math.hypot(v.x - s.x, v.y + 80 - s.y) > 470 + reach, 'clear of the fortress');
  }
});

test('some giants stand huge for a good while before they blow', () => {
  const { w } = fortress();
  home.lavaHomeTick(w);
  for (let k = 0; k < home.SPOUT_MAX; k++) { w.elapsed += home.SPOUT_EVERY; home.lavaHomeTick(w); }
  const holder = home.lavaSpouts(w).find((s) => home.holdsHuge(w, s));
  assert.ok(holder, 'a giant that stands huge');
  // watch it for a whole cycle: how long it stays at full size, and whether it blows while it does
  let atFull = 0, longest = 0;
  for (let k = 0; k < home.GIANT_CYCLE + home.GIANT_HOLD + 5; k++) {
    w.elapsed += 1;
    home.lavaHomeTick(w);
    const g = home.spoutGrowth(w, holder);
    if (g.scale >= home.GIANT_BIG - 0.01) { atFull++; longest = Math.max(longest, atFull); } else atFull = 0;
  }
  assert.ok(longest >= home.GIANT_HOLD - 2, `huge for ${longest}s`);
  assert.ok(home.GIANT_BIG >= 9 && home.SPOUT_BIG > 2, 'and they all grow larger than before');
});
