// Orc camp life (orcCampLife.ts): at home the orcs party, play-fight (never hurting anyone), chat and fuss over their
// captives; green + burnt orcs mingle. Out hunting they're as wild as ever.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { seedOrcs, orcFolk, orcCamp } = require('./lavaOrcs.ts');
const { EASTERN_REALMS_FLAG } = require('./easternRegions.ts');
const life = require('./orcCampLife.ts');

function camp() {
  const w = new World(93, false, 6);
  w.flags.add(EASTERN_REALMS_FLAG);
  w.nav.sync(w);
  seedOrcs(w);
  w.rivals.started = true;
  w.randomEvents.enabled = false; w.weather.auto = false; w.time = 12; w.timePaused = true;
  const at = orcCamp(w, 0);
  const orcs = orcFolk(w).filter((o) => (o.orcCamp ?? 0) === 0);
  // (just this camp, all well fed, all home)
  w.rivals.brutes = [...orcs];
  for (const o of orcs) { o.orcHunger = 0.1; o.x = at.x + (o.id % 3) * 20; o.y = at.y + 20; }
  return { w, at, orcs };
}
function tick(w, seconds) {
  for (let k = 0; k < seconds * 30; k++) {
    w.elapsed += 1 / 30;
    w.rivals.update(w, 1 / 30);
    // (kept fed: this is about the camp)
    for (const o of w.rivals.brutes) if (o.orc) o.orcHunger = Math.min(o.orcHunger ?? 0, 0.2);
  }
}

test('well fed, they stay home and the camp goes through its fun: party, play-fight, chat, captives', () => {
  const { w, at, orcs } = camp();
  const seen = new Set();
  const said = [];
  tick(w, 1);
  for (let s = 0; s < life.ACT_S * 12 + 4; s++) {
    tick(w, 1);
    for (const o of orcs) {
      if (o.orcFun) seen.add(o.orcFun);
      if (o.bubble && !said.includes(o.bubble.text)) said.push(o.bubble.text);
      // (bar fetching stone for the camp: orcSettlement.ts)
      if (o.orcFun !== 'haul' && !o.orcRock) assert.ok(Math.hypot(o.x - at.x, o.y - at.y) < 400, 'they stay home');
    }
  }
  for (const f of ['dance', 'brawl', 'cheer', 'chat']) assert.ok(seen.has(f), `${f} (${[...seen].join(',')})`);
  assert.ok(said.some((t) => /FIGHT/.test(t)), `they chant FIGHT (${said.join(' | ')})`);
  assert.ok(said.some((t) => /HA|He/i.test(t)), 'and laugh');
});

test('a play-fight never hurts anybody', () => {
  const { w, orcs } = camp();
  const hp0 = orcs.map((o) => o.hp);
  // through every activity twice over
  tick(w, life.ACT_S * 8);
  orcs.forEach((o, k) => assert.ok(o.hp >= hp0[k] - 1e-9, `${o.name} unhurt (${o.hp} vs ${hp0[k]})`));
  assert.equal(orcFolk(w).filter((o) => (o.orcCamp ?? 0) === 0).length, orcs.length, 'nobody killed');
});

test('both kinds mingle: green and burnt orcs pair off to chat, and fight each other for fun', () => {
  const { w, orcs } = camp();
  const greens = orcs.filter((o) => o.orc === 'green');
  const burnts = orcs.filter((o) => o.orc === 'burnt');
  assert.ok(greens.length && burnts.length, 'both kinds at the camp');
  let mixedBrawl = false;
  let mixedChat = false;
  for (let s = 0; s < life.ACT_S * 12 + 4; s++) {
    tick(w, 1);
    const brawlers = orcs.filter((o) => o.orcFun === 'brawl');
    if (brawlers.length === 2 && brawlers[0].orc !== brawlers[1].orc) mixedBrawl = true;
    const chatting = orcs.filter((o) => o.orcFun === 'chat' && !Math.hypot(o.vx, o.vy));
    for (const a of chatting) for (const b of chatting) if (a !== b && a.orc !== b.orc && Math.hypot(a.x - b.x, a.y - b.y) < 45) mixedChat = true;
  }
  assert.ok(mixedBrawl, 'a green against a burnt in the ring');
  assert.ok(mixedChat, 'a green and a burnt chatting together');
});

test('hungry, they go back to the hunt (wild as ever)', () => {
  const { w, orcs } = camp();
  const { homeGuard } = require('./orcSettlement.ts');
  for (const o of orcs) o.orcHunger = 0.8;
  w.time = 12;
  assert.ok(orcs.some((o) => homeGuard(o)) && orcs.some((o) => !homeGuard(o)), 'a home guard + hunters');
  assert.ok(orcs.filter((o) => !homeGuard(o)).every((o) => !life.atLeisure(w, o)), 'no partying when hungry in the day');
  assert.ok(orcs.filter((o) => homeGuard(o)).every((o) => life.atLeisure(w, o)), 'but the home guard stays home: not all of them go out');
  w.daylight = 0.1;
  for (const o of orcs) o.orcHunger = 0.8;
  assert.ok(orcs.every((o) => life.atLeisure(w, o)), 'but at night they go home for the party (unless starving)');
  for (const o of orcs) o.orcHunger = 0.95;
  assert.ok(orcs.every((o) => !life.atLeisure(w, o)), 'starving: back out hunting even at night');
});

test('the games: races (all sorts of endings), piggybacks (some topple), high fives + shoves, and everybody laughs, nobody hurt', () => {
  const games = require('./orcGames.ts');
  const { w, orcs } = camp();
  const hp0 = orcs.map((o) => o.hp);
  const seen = new Set();
  const said = [];
  let rode = false;
  // through two full rounds of everything
  for (let s = 0; s < life.ACT_S * 24; s += 0.5) {
    tick(w, 0.5);
    for (const o of orcs) {
      if (o.orcFun) seen.add(o.orcFun);
      if (o.orcFun === 'ride' && o.z > 30) rode = true;
      if (o.bubble && !said.includes(o.bubble.text)) said.push(o.bubble.text);
    }
  }
  assert.ok(seen.has('tumble'), `someone falls over (${[...seen].join(',')})`);
  assert.ok(rode, 'one up on another\'s shoulders');
  assert.ok(said.some((t) => /GO!/.test(t)), 'a race starts');
  assert.ok(said.some((t) => /WIN|TIE|Nobody wins/.test(t)), 'and someone wins (or nobody does)');
  assert.ok(said.some((t) => /HIGH FI/.test(t)), 'high fives');
  assert.ok(said.some((t) => /SHOVE/.test(t)), 'shoves');
  assert.ok(said.some((t) => /Giddy-up|HEAVY/.test(t)), 'piggybacks');
  assert.ok(said.some((t) => /HA/.test(t)), 'laughing');
  orcs.forEach((o, k) => assert.ok(o.hp >= hp0[k] - 1e-9, 'nobody hurt'));
  // races end all sorts of ways
  const ends = new Set();
  for (let r = 0; r < 10; r++) ends.add(games.raceEnd(r, 0));
  assert.equal(ends.size, games.RACE_ENDS.length, 'every kind of ending comes round');
});
