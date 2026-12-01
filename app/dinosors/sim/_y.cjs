const fs = require('node:fs'); const ts = require('typescript');
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: 1, target: 7, esModuleInterop: true }, fileName: f }).outputText, f);
const { World } = require('./world.ts'); const tg = require('./terrain.ts'); const yc = require('./yetiClan.ts'); const { TILE } = require('./types.ts');
const siege = require('./iceSiege.ts');
const w = new World(Number(process.argv[2] || 415335410), true, tg.TERRAIN_GEN);
w.flags.add('easternRealms:1');
const seen = new Map(); const causes = {}; let born = 0; const t0 = Date.now();
const DT = 0.1;
for (let s = 0; s < 1800 / DT; s++) {
  w.update(DT); w.events.length = 0;
  if (s % 10) continue;
  const now = new Set();
  for (const d of w.dinos) if (d.species === 'yeti' && !d.owner) { now.add(d.id); if (!seen.has(d.id)) { seen.set(d.id, d); born++; } }
  for (const [id, d] of seen) if (!now.has(id)) {
    const near = (r) => [...w.dinos.filter(o => o !== d && Math.hypot(o.x - d.x, o.y - d.y) < r).map(o => o.species), ...w.rivals.brutes.filter(b => Math.hypot(b.x - d.x, b.y - d.y) < r).map(b => b.orc ? 'orc' : b.snow ? 'snowFolk' : b.sand ? 'sandFolk' : 'brute'), ...w.humans.filter(h => Math.hypot(h.x - d.x, h.y - d.y) < r).map(() => 'human')];
    const n = near(250); const key = (n.includes('lavaFolk') ? 'lava' : n.includes('orc') ? 'orc' : n.includes('human') ? 'human' : n.length ? n[0] : 'none') + (d.health <= 0 ? '' : '(gone)');
    causes[key] = (causes[key] || 0) + 1; seen.delete(id);
  }
  if (s % 3000 === 0) { const ci = yc.clanInfo ? yc.clanInfo(w) : {}; console.log(Math.round(w.elapsed), 'yetis', now.size, 'clan', ci.formed, 'built', ci.built && ci.built.toFixed ? ci.built.toFixed(2) : ci.built, 'siege', !!siege.iceSiege(w), 'war', JSON.stringify((yc.warRoute(w) || {}).phase || null)); }
}
console.log('arrived', born, 'deaths', JSON.stringify(causes), 'ms', Date.now() - t0);
