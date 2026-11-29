/* ------------------------------------------------------------------ */
/*  Yeti ambush posts: the clan's land spreads, and they hide in trees.*/
/*                                                                     */
/*   • While the clan holds together, every so often it claims another */
/*     AMBUSH POST: a tree a little further out from its castle than   */
/*     the last (frost round its foot marks it as theirs).             */
/*   • A few clan Yetis (POST_GUARDS) climb up into the post trees and */
/*     hide there, out of sight. A Lava Monster, or one of ours, that  */
/*     walks under one gets an AMBUSH: the Yeti drops out of the tree  */
/*     with a roar and goes for it.                                    */
/*                                                                     */
/*  Saved: how many posts the clan has claimed (a world flag).         */
/* ------------------------------------------------------------------ */
import { emote, setState } from "./dinos";
import { isTucked, tuck, tucked, untuck } from "./hideouts";
import { isLavaFolk } from "./lavaFolk";
import { P } from "./particles";
import type { Dino, Plant } from "./types";
import type { World } from "./world";
import { castleSite, clanInfo, inClan } from "./yetiClan";

/** One more post every this many seconds while the clan stands, up to POST_MAX. */
export const POST_EVERY = 75;
export const POST_MAX = 7;
/** At most this many hidden up in the trees at once. */
export const POST_GUARDS = 3;
/** They drop on anything this close to the tree (px). */
export const TREE_AMBUSH_R = 170;
/** A post that's just been sprung waits this long for a new guard (s). */
const SPRUNG_REST = 25;
const POST_FLAG = "yetiPosts:";
const TREES = new Set(["conifer", "broadleaf", "palm", "fruit"]);

export interface Post {
  x: number;
  y: number;
  i: number;
  tree: Plant;
}

/** How many posts the clan has claimed (saved). */
export function postCount(w: World) {
  let n = 0;
  w.flags.forEach((f) => {
    if (f.startsWith(POST_FLAG)) n = Math.max(n, Number(f.slice(POST_FLAG.length)) || 0);
  });
  return n;
}
function setPostCount(w: World, n: number) {
  const old: string[] = [];
  w.flags.forEach((f) => {
    if (f.startsWith(POST_FLAG)) old.push(f);
  });
  for (const f of old) w.flags.delete(f);
  w.flags.add(POST_FLAG + n);
}

/** Post i: the big tree nearest a spot that goes round the castle, further out each time (null = no tree there). */
function postSpot(w: World, i: number, taken: Post[]): Post | null {
  const c = castleSite(w);
  if (!c) return null;
  const r = 380 + i * 110;
  // (trees are few up on the snow: if there's none near the spot, try a little further round)
  for (let k = 0; k < 8; k++) {
    const a = 0.7 + i * 2.39996 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.45;
    const want = { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r * 0.75 };
    let best: Plant | null = null;
    let bd = 340;
    for (const p of w.plants) {
      if (!TREES.has(p.kind) || p.stump || p.size < 0.45 || Math.abs(p.x - want.x) > bd) continue;
      if (taken.some((t) => t.tree === p || Math.hypot(t.x - p.x, t.y - p.y) < 120)) continue;
      const dist = Math.hypot(p.x - want.x, p.y - want.y);
      if (dist < bd) {
        bd = dist;
        best = p;
      }
    }
    if (best) return { x: best.x, y: best.y + 4, i, tree: best };
  }
  return null;
}

const postCache = new WeakMap<World, { n: number; plants: number; at: number; posts: Post[] }>();
/** Every post the clan holds (for the art + the brains). Worked out again every couple of seconds at most. */
export function yetiPosts(w: World): Post[] {
  const n = postCount(w);
  const hit = postCache.get(w);
  if (hit && hit.n === n && hit.plants === w.plants.length && w.elapsed - hit.at < 2 && w.elapsed >= hit.at) return hit.posts;
  const posts = findPosts(w, n);
  postCache.set(w, { n, plants: w.plants.length, at: w.elapsed, posts });
  return posts;
}
function findPosts(w: World, n: number): Post[] {
  const out: Post[] = [];
  for (let i = 0; i < n; i++) {
    const p = postSpot(w, i, out);
    if (p) out.push(p);
  }
  return out;
}

/** For the art: a Yeti hiding up this post's tree (a pair of eyes among the branches). */
export const postLurker = (w: World, p: Post) => tucked(w).some(([, h]) => h.kind === "tree" && h.at === p.i);

interface Posts {
  guards: Map<number, number>;
  sprung: Map<number, number>;
  grewAt: number;
}
const states = new WeakMap<World, Posts>();
function stateOf(w: World): Posts {
  let s = states.get(w);
  if (!s) states.set(w, (s = { guards: new Map(), sprung: new Map(), grewAt: -1 }));
  return s;
}

/** A clan Yeti's part (from yetiThink, at peace): a post guard goes to its tree and climbs up to hide. True = busy. */
export function yetiAmbushThink(w: World, d: Dino): boolean {
  if (isTucked(w, d) || !inClan(w, d) || d.id % 4 !== 2 || d.holding || clanInfo(w).war) return false;
  const s = stateOf(w);
  const posts = yetiPosts(w);
  let mine: Post | null = null;
  s.guards.forEach((id, i) => {
    if (id === d.id) mine = posts.find((p) => p.i === i) ?? null;
  });
  if (!mine) {
    let n = 0;
    s.guards.forEach((id, i) => {
      const g = w.dinoById(id);
      if (!g || g.health <= 0 || !inClan(w, g)) s.guards.delete(i);
      else n++;
    });
    if (n >= POST_GUARDS) return false;
    let bd = Infinity;
    for (const p of posts) {
      if (s.guards.has(p.i) || w.elapsed - (s.sprung.get(p.i) ?? -1e9) < SPRUNG_REST) continue;
      const dist = Math.hypot(p.x - d.x, p.y - d.y);
      if (dist < bd) {
        bd = dist;
        mine = p;
      }
    }
    if (!mine) return false;
    s.guards.set((mine as Post).i, d.id);
  }
  const p = mine as Post;
  if (Math.hypot(d.x - p.x, d.y - p.y) > 20) {
    if (d.state !== "wander" || Math.hypot(d.tx - p.x, d.ty - p.y) > 8) setState(d, "wander", p.x, p.y);
    return true;
  }
  tuck(w, d, "tree", p.x, p.y, p.i);
  // (snow shaken off the branches as it climbs up)
  w.particles.burst(P.Poof, p.x, p.y, 10, 40, { z: 60, vz: 20, size: 5, max: 1, color: "rgba(255,255,255,0.9)" });
  return true;
}

/** Once a second (from clanTick): the clan claims more posts; Yetis in the trees drop on whatever walks under. */
export function yetiAmbushTick(w: World) {
  const s = stateOf(w);
  const formed = clanInfo(w).formed;
  if (formed) {
    if (s.grewAt < 0) s.grewAt = w.elapsed;
    const n = postCount(w);
    if (n < POST_MAX && w.elapsed - s.grewAt >= POST_EVERY - 0.05) {
      s.grewAt = w.elapsed;
      setPostCount(w, n + 1);
      const p = yetiPosts(w).find((x) => x.i === n);
      if (p && !w.flags.has("yetiPostSeen")) {
        w.flags.add("yetiPostSeen");
        w.toast("🌲", "The Yeti clan is SPREADING out over the snow: it's claimed a tree as an ambush post (frost round its foot). Yetis climb up and hide in those trees, and drop on anything that walks underneath!", p.x, p.y);
      }
    }
  }
  const posts = yetiPosts(w);
  // (the clan going to war: everyone comes down out of the trees to march with it)
  const war = !!clanInfo(w).war;
  for (const [d, h] of tucked(w)) {
    if (h.kind !== "tree") continue;
    const p = posts.find((x) => x.i === h.at);
    if (!formed || war || !p || p.tree.stump) {
      untuck(w, d);
      s.guards.delete(h.at);
      continue;
    }
    const foe = foeUnder(w, p);
    if (!foe) continue;
    untuck(w, d, 0, 6);
    s.guards.delete(p.i);
    s.sprung.set(p.i, w.elapsed);
    d.targetId = foe.id;
    setState(d, "chase", foe.x, foe.y);
    d.dir = foe.x > d.x ? 1 : -1;
    emote(d, "❗", 1.6);
    w.particles.burst(P.Poof, p.x, p.y, 24, 90, { z: 70, vz: -20, size: 6, max: 1.2, color: "rgba(255,255,255,0.9)" });
    w.sfx("roar", p.x, p.y, 0.8, 0.8);
    if (!w.flags.has("yetiAmbush") && w.inView(p.x, p.y, 300)) {
      w.flags.add("yetiAmbush");
      w.toast("❗", "AMBUSH! A Yeti was hiding up in a tree and dropped out of it with a roar. Watch the frosted trees round the Yeti castle.", p.x, p.y);
    }
  }
}

/** A Lava Monster, or one of ours, walking under the tree. */
function foeUnder(w: World, p: Post): { id: number; x: number; y: number } | null {
  let best: { id: number; x: number; y: number } | null = null;
  let bd = TREE_AMBUSH_R;
  for (const d of w.dinos) {
    if (!isLavaFolk(d) || d.under || d.health <= 0 || Math.abs(d.x - p.x) > bd) continue;
    const dist = Math.hypot(d.x - p.x, d.y - p.y);
    if (dist < bd) {
      bd = dist;
      best = d;
    }
  }
  for (const h of w.humans) {
    if (h.under || h.stranger || h.captive || h.aloft || h.yetiHeld || h.hung || h.state === "down" || Math.abs(h.x - p.x) > bd) continue;
    const dist = Math.hypot(h.x - p.x, h.y - p.y);
    if (dist < bd) {
      bd = dist;
      best = h;
    }
  }
  return best;
}

/** Up in a post tree (it still belongs to the clan). */
export const yetiTucked = (w: World, d: Dino) => d.species === "yeti" && isTucked(w, d);
