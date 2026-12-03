// Orc antics (orcAntics.ts): tap an orc and it gets up to something daft, every orc close by joining in; mean tricks
// on their captives (a fake escape, flaming arrows in front of them), pranks on Yetis + Lava Monsters. Nobody's hurt.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }, fileName: filename });
  module._compile(outputText, filename);
};
const { World } = require('./world.ts');
const { prepareEasternRealms } = require('./easternRealms.ts');
const orcs = require('./lavaOrcs.ts');
const fun = require('./orcAntics.ts');
const { cageOf } = require('./orcCampLife.ts');
const { addDino } = require('./dinos.ts');

/** One orc camp, everyone at home and fed, a Snow Person locked in their cage. */
function camp({ captive = true } = {}) {
  const w = new World(93, false, 6);
  w.snowFolk.enabled = true;
  w.randomEvents.enabled = false; w.weather.auto = false; w.timePaused = true; w.time = 12;
  prepareEasternRealms(w);
  w.nav.sync(w);
  w.rivals.started = true;
  const at = orcs.orcCamp(w, 0);
  const mine = orcs.orcFolk(w).filter((o) => (o.orcCamp ?? 0) === 0);
  mine.forEach((o, k) => { o.orcHunger = 0.1; o.x = at.x + (k % 3) * 24; o.y = at.y + 20 + Math.floor(k / 3) * 22; });
  const snow = w.rivals.brutes.find((b) => b.snow && !b.mount && b.age >= 120);
  w.rivals.brutes = [...mine, ...(captive ? [snow] : [])];
  w.dinos = [];
  if (captive) {
    const cage = cageOf(at);
    snow.orcCaptor = mine[0].id; snow.orcPrison = true; snow.x = cage.x; snow.y = cage.y; snow.hp = 0.6;
  }
  for (const e of [...w.dinos, ...w.rivals.brutes]) w.byId.set(e.id, e);
  return { w, at, mine, snow: captive ? snow : null };
}
function tick(w, seconds, each) {
  for (let k = 0; k < seconds * 30; k++) {
    w.elapsed += 1 / 30;
    w.rivals.update(w, 1 / 30);
    for (const o of w.rivals.brutes) if (o.orc) o.orcHunger = Math.min(o.orcHunger ?? 0, 0.2);
    each?.();
  }
}
/** Tap until it comes up with `kind` (each tap runs to the end first). */
function tapFor(w, b, kind, tries = 40) {
  for (let i = 0; i < tries; i++) {
    const got = fun.orcAntic(w, b);
    if (got?.kind === kind) return got;
    tick(w, 26);
  }
  return null;
}

test('a tap sets the orc off, and every orc close by joins in (the ones further off do not)', () => {
  const { w, mine } = camp({ captive: false });
  const far = mine[mine.length - 1];
  far.x += 600;
  const got = fun.orcAntic(w, mine[0]);
  assert.ok(got, 'it starts something');
  const cast = fun.antics(w)[0].cast;
  assert.equal(cast[0], mine[0].id, 'the tapped one leads');
  for (const o of mine) {
    const near = Math.hypot(o.x - mine[0].x, o.y - mine[0].y) <= fun.ANTIC_R;
    assert.equal(cast.includes(o.id), near, `${o.name} ${near ? 'joins in' : 'stays out of it'}`);
  }
  assert.equal(got.n, cast.length);
  assert.ok(got.n >= 3, 'a crowd of them');
  // tapped again while it's on: the same antic
  assert.equal(fun.orcAntic(w, mine[0]).kind, got.kind);
  tick(w, 26);
  assert.equal(fun.antics(w).length, 0, 'over by itself');
});

test('tap after tap: all sorts of things, and nobody is ever hurt', () => {
  const { w, mine, snow } = camp();
  const kinds = new Set();
  const said = new Set();
  for (let i = 0; i < 16; i++) {
    const got = fun.orcAntic(w, mine[i % mine.length]);
    if (got) kinds.add(got.kind);
    tick(w, 26, () => { for (const o of [...mine, snow]) if (o.bubble) said.add(o.bubble.text); });
  }
  for (const k of ['falseHope', 'fireArrows', 'dogpile', 'tower']) assert.ok(kinds.has(k), `${k} came up (${[...kinds].join(', ')})`);
  assert.ok(kinds.size >= 7, `plenty of variety (${[...kinds].join(', ')})`);
  for (const o of mine) assert.ok(o.hp >= 1 - 1e-9, `${o.name} unhurt`);
  assert.ok(snow.hp >= 0.6 - 1e-9, 'the captive unhurt');
  assert.ok(snow.orcCaptor && snow.orcPrison, 'and still locked up');
  const cage = cageOf(orcs.orcCamp(w, 0));
  assert.ok(Math.hypot(snow.x - cage.x, snow.y - cage.y) < 30, 'back in the cage');
  assert.ok([...said].some((t) => /HA/.test(t)), 'they laugh');
});

test('false hope: the captive is let out, runs for it, and gets chased down and carried back', () => {
  const { w, mine, snow } = camp();
  assert.ok(tapFor(w, mine[0], 'falseHope'));
  const cage = { x: snow.x, y: snow.y };
  let far = 0;
  let carried = false;
  tick(w, 26, () => {
    far = Math.max(far, Math.hypot(snow.x - cage.x, snow.y - cage.y));
    if (snow.z >= 14 && Math.hypot(snow.x - cage.x, snow.y - cage.y) > 30) carried = true;
  });
  assert.ok(far > 80, `it got a way off (${far | 0}px)`);
  assert.ok(carried, 'carried back over a shoulder');
  assert.ok(Math.hypot(snow.x - cage.x, snow.y - cage.y) < 30 && snow.orcPrison, 'locked up again');
});

test('fire arrows land in front of the runaway (never on it) until it turns round and goes back in', () => {
  const { w, mine, snow } = camp();
  assert.ok(tapFor(w, mine[0], 'fireArrows'));
  const cage = { x: snow.x, y: snow.y };
  let arrows = 0;
  let gaveUp = false;
  tick(w, 26, () => {
    arrows = Math.max(arrows, fun.prankArrows(w).length);
    if (snow.bubble && /GIVE UP|I'm IN/.test(snow.bubble.text)) gaveUp = true;
  });
  assert.ok(arrows >= 1, 'flaming arrows flew');
  assert.ok(gaveUp, 'it gave up');
  assert.ok(snow.hp >= 0.6 - 1e-9 && !snow.aflame, 'not hit, not alight');
  assert.ok(Math.hypot(snow.x - cage.x, snow.y - cage.y) < 30 && snow.orcPrison, 'back in the cage');
});

test('a Yeti close by gets pranked: they creep up, it jumps out of its skin, they scatter', () => {
  const { w, mine } = camp({ captive: false });
  const y = addDino(w, 'yeti', mine[0].x + 300, mine[0].y, { dir: 1 });
  w.byId.set(y.id, y);
  let got = null;
  for (let i = 0; i < 20 && !got; i++) {
    const g = fun.orcAntic(w, mine[0]);
    if (g?.kind === 'yetiPrank') got = g;
    else {
      // (just the antics, not a fight with the Yeti in between)
      for (let k = 0; k < 26 * 30; k++) { w.elapsed += 1 / 30; for (const o of mine) fun.orcAnticStep(w, o, 1 / 30); fun.orcAnticsTick(w, 1 / 30); }
      y.x = mine[0].x + 300; y.y = mine[0].y; y.speech = null;
    }
  }
  assert.ok(got, 'a Yeti prank came up');
  let spoke = null;
  for (let k = 0; k < 17 * 30 && !spoke; k++) {
    w.elapsed += 1 / 30;
    for (const o of mine) fun.orcAnticStep(w, o, 1 / 30);
    y.vx = y.vy = 0;
    if (y.speech) spoke = y.speech.text;
  }
  assert.ok(spoke, 'the Yeti yelled');
});

test('a Lava Monster close by gets pranked too (toasting snacks on it, a snowball down its back)', () => {
  const { w, mine } = camp({ captive: false });
  const y = addDino(w, 'lavaFolk', mine[0].x + 300, mine[0].y, { dir: 1 });
  w.byId.set(y.id, y);
  let got = null;
  for (let i = 0; i < 20 && !got; i++) {
    const g = fun.orcAntic(w, mine[0]);
    if (g?.kind === 'lavaPrank') got = g;
    else {
      // (just the antics, not a fight in between)
      for (let k = 0; k < 26 * 30; k++) { w.elapsed += 1 / 30; for (const o of mine) fun.orcAnticStep(w, o, 1 / 30); fun.orcAnticsTick(w, 1 / 30); }
      y.x = mine[0].x + 300; y.y = mine[0].y; y.speech = null;
    }
  }
  assert.ok(got, 'a Lava Monster prank came up');
  let spoke = null;
  for (let k = 0; k < 17 * 30 && !spoke; k++) {
    w.elapsed += 1 / 30;
    for (const o of mine) fun.orcAnticStep(w, o, 1 / 30);
    y.vx = y.vy = 0;
    if (y.speech) spoke = y.speech.text;
  }
  assert.ok(spoke, 'the Lava Monster complained');
});
