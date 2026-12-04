/* ------------------------------------------------------------------ */
/*  Navigation: a per-tile grid of what blocks whom, plus a budgeted   */
/*  A* that works on two layers — the ground, and the walkway on top   */
/*  of walls + towers (reached by stairs or a tower ladder).           */
/*                                                                     */
/*   • people: walk through gates (there's a side door), climb stairs, */
/*     never wade into tar, avoid fire.                                */
/*   • ground dinos: stopped by walls, closed gates, stairs, towers +  */
/*     buildings; tar and fire are very expensive.                     */
/*   • flyers: don't use this at all.                                  */
/*                                                                     */
/*  The grid is rebuilt only when terrain / structures change; fire +  */
/*  lava are read live during the search. Searches share a per-frame   */
/*  node budget, so a crowd asking for paths at once can't stall a     */
/*  frame — whoever runs out simply asks again next frame.             */
/* ------------------------------------------------------------------ */
import { BUILDINGS } from "../data/colony";
import { isWalkTile, isWaterTile } from "./terrain";
import { Trails } from "./trails";
import { MAP_H, MAP_W, T, TILE } from "./types";
import type { World } from "./world";
import { hallKey, hallTiles } from "./riderHall";
import { castleBodyTiles } from "./castleCompound";
import { lavaDeckKey, lavaDeckTiles } from "./lavaDeck";
import { deepWoodsMask, WOODS_COST } from "./deepWoods";

export const NT = MAP_W * MAP_H;
/** Wild large dinosaurs avoid narrow bridges; trained mounts can use them. */
export type NavClass = "human" | "dino" | "bigDino" | "hugeDino" | "trainedHugeDino" | "rider" | "sealedDino" | "sealedBig" | "sealedHuge" | "lavaDino";

/**
 * Wild dinosaurs bigger than a Compy: like "dino" / "bigDino" / "hugeDino", but our gates (open or shut)
 * and ladder openings are wall to them too. Only the really small ones slip through a wall line.
 * (Our own animals, riders, chariots + water wagons keep the plain classes so they can use the gates.)
 */
const SEALED_BASE: Partial<Record<NavClass, NavClass>> = { sealedDino: "dino", sealedBig: "bigDino", sealedHuge: "hugeDino" };

const F_TERRAIN = 1; // deep water, mountain, cliff
const F_SOLID = 2; // walls, buildings, huts: nobody walks through
const F_GATE = 4;
const F_OPEN = 8; // gate is open
const F_TAR = 16;
const F_STAIRS = 32; // humans climb the ladder; ground dinosaurs can cross its opening
const F_TOWER = 64; // people climb the ladder; dinos can't pass
const F_BRIDGE = 128;
const F_PULLEY = 256; // short, preferred route for a carrier at a ladder
/** a Lava Kingdom's lava bridge (lavaRoads.ts): set obsidian over the water, walkable by anyone (a Lava Monster too) */
const F_LBRIDGE = 1024;
const F_WATER = 512; // any water (a river, a stream, the shallows; bridges + the Megalodon gate over it too): a Lava Monster's wall

/** how high people stand on walls / towers (px) */
export const WALK_Z = 28;
/** A lava-stone wall stands taller (render: WALL_H.lava): its walkway is this much higher. */
export const LAVA_WALK_LIFT = 12;
/** how high people stand on a tower's platform (px): towers stand well above the walls */
export const TOWER_Z = 78;
/** a lookout tower's crow's nest stands this much higher again (the lookout stands in it) */
export const NEST_Z = 40;

const SQ2 = Math.SQRT2;
const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];

export const tileOf = (x: number, y: number) => {
  const tx = Math.max(0, Math.min(MAP_W - 1, Math.floor(x / TILE)));
  const ty = Math.max(0, Math.min(MAP_H - 1, Math.floor(y / TILE)));
  return ty * MAP_W + tx;
};

export const goalKey = (x: number, y: number, level = 0) => tileOf(x, y) + level * NT + 1;

/** Shelter footprint: the tile row just above the door, about as wide as the hut. */
export function shelterTiles(x: number, y: number): number[] {
  const row = Math.floor((y + 6) / TILE) - 1;
  const out: number[] = [];
  for (let tx = Math.floor((x - 18) / TILE); tx <= Math.floor((x + 18) / TILE); tx++) out.push(row * MAP_W + tx);
  return out;
}

class Heap {
  ids = new Int32Array(1024);
  fs = new Float32Array(1024);
  n = 0;
  push(id: number, f: number) {
    if (this.n >= this.ids.length) {
      const ids = new Int32Array(this.ids.length * 2);
      ids.set(this.ids);
      const fs = new Float32Array(this.fs.length * 2);
      fs.set(this.fs);
      this.ids = ids;
      this.fs = fs;
    }
    let i = this.n++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.fs[p] <= f) break;
      this.ids[i] = this.ids[p];
      this.fs[i] = this.fs[p];
      i = p;
    }
    this.ids[i] = id;
    this.fs[i] = f;
  }
  pop() {
    const top = this.ids[0];
    const id = this.ids[--this.n];
    const f = this.fs[this.n];
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= this.n) break;
      if (c + 1 < this.n && this.fs[c + 1] < this.fs[c]) c++;
      if (this.fs[c] >= f) break;
      this.ids[i] = this.ids[c];
      this.fs[i] = this.fs[c];
      i = c;
    }
    this.ids[i] = id;
    this.fs[i] = f;
    return top;
  }
}

export class Nav {
  flags = new Uint16Array(NT);
  /** base movement cost (terrain, paths, snow) */
  cost = new Float32Array(NT).fill(1);
  /** walkway on top (built wall / gate / tower) */
  top = new Uint8Array(NT);
  version = 0;
  /** node expansions left this frame (shared by every search) */
  budget = 0;
  private stamp = 0;
  private seen = new Uint32Array(NT * 2);
  private closedAt = new Uint32Array(NT * 2);
  private g = new Float32Array(NT * 2);
  private from = new Int32Array(NT * 2);
  private heap = new Heap();
  private key = "";

  /** Rebuild the grid if terrain or any structure changed. Cheap otherwise. */
  sync(w: World) {
    const tr = w.tribe;
    const key = `${w.terrain.version}|${tr.version}|${w.colony.version}|${w.shelters.length}:${w.shelterVersion}|${w.snow.navVersion}|${w.trails.version}|${w.trails.wornVersion}|${hallKey(w)}|${lavaDeckKey(w)}`;
    if (key === this.key) return;
    this.key = key;
    this.rebuild(w);
  }

  private rebuild(w: World) {
    const f = this.flags;
    const cost = this.cost;
    const tiles = w.terrain.tiles;
    const snow = w.snow.depth;
    const woods = deepWoodsMask(w);
    f.fill(0);
    this.top.fill(0);
    for (let i = 0; i < NT; i++) {
      const t = tiles[i] as T;
      if (!isWalkTile(t)) f[i] |= F_TERRAIN;
      if (t === T.Tar) f[i] |= F_TAR;
      if (isWaterTile(t)) f[i] |= F_WATER;
      let c = 1;
      if (t === T.Shallow || t === T.River) c = 2.6;
      else if (t === T.Swamp) c = 1.5;
      else if (t === T.Mud) c = 1.8;
      else if (t === T.Volcano) c = 1.4;
      else if (t === T.Sand) c = 1.1;
      // the Deep Woods: hard going for anything big, so routes go round them if they can (deepWoods.ts)
      if (woods[i]) c = Math.max(c, WOODS_COST);
      // torch routes are the real roads; well-worn footpaths are a little easier too
      const road = w.trails.wear[i] >= 5 ? 0.78 : w.trails.worn[i] >= Trails.footpath ? 0.88 : Infinity;
      cost[i] = Math.min(c, road) + snow[i] * 0.5;
    }
    const tribe = w.tribe;
    for (const wl of tribe.walls) {
      const i = wl.ty * MAP_W + wl.tx;
      if (wl.mega) {
        // a Megalodon gate over water: our people walk the jaw (scaffold while it's going up);
        // shut, nothing else gets past; open, anyone can cross
        f[i] &= ~F_TERRAIN;
        cost[i] = Math.min(cost[i], 1.2);
        if (wl.built < 0.5 || wl.hp <= 0) f[i] |= F_STAIRS;
        else {
          f[i] |= F_GATE | (wl.open ? F_OPEN : 0);
          if (wl.built >= 1) this.top[i] = 1;
        }
        continue;
      }
      if (wl.built < 0.5 || wl.hp <= 0) continue;
      if (wl.part === "gate") {
        f[i] |= F_GATE | (wl.open ? F_OPEN : 0);
        if (wl.built >= 1) this.top[i] = 1;
      } else if (wl.part === "stairs") {
        if (tiles[i] === T.Cliff) f[i] &= ~F_TERRAIN;
        f[i] |= F_STAIRS | (wl.pulley ? F_PULLEY : 0);
        cost[i] = Math.min(cost[i], wl.pulley ? 0.55 : 1);
      }
      else {
        f[i] |= F_SOLID;
        if (wl.built >= 1) this.top[i] = 1;
      }
    }
    for (const tw of tribe.towers) {
      if (tw.stage < 1 || tw.hp <= 0) continue;
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const i = (tw.ty + dy) * MAP_W + tw.tx + dx;
          if (i < 0 || i >= NT) continue;
          f[i] |= F_TOWER;
          if (tw.stage >= 3) this.top[i] = 1;
        }
    }
    for (const b of w.colony.buildings) {
      const def = BUILDINGS[b.kind];
      for (let dy = 0; dy < def.h; dy++)
        for (let dx = 0; dx < def.w; dx++) {
          const i = (b.ty + dy) * MAP_W + b.tx + dx;
          if (i < 0 || i >= NT) continue;
          if (b.kind === "bridge" && b.built >= 1) {
            f[i] = (f[i] & ~F_TERRAIN) | F_BRIDGE;
            cost[i] = 1;
          } else if (b.kind === "path" && b.built >= 1) cost[i] = Math.min(cost[i], 0.75);
          else if (def.solid && b.built >= 0.4) f[i] |= F_SOLID;
        }
    }
    for (const s of w.colony.scorpions) {
      if (s.mount !== "ground" || s.built < 0.4) continue;
      f[s.ty * MAP_W + s.tx] |= F_SOLID;
    }
    for (const s of w.shelters) {
      if (s.stage < 1) continue;
      for (const i of shelterTiles(s.x, s.y)) if (i >= 0 && i < NT) f[i] |= F_SOLID;
    }
    // the Dragon Riders' Colosseum: a ring of walls round the pit, in only through the great gate
    for (const i of castleBodyTiles(w)) if (i >= 0 && i < NT) f[i] |= F_SOLID;
    for (const i of hallTiles(w)) f[i] |= F_SOLID;
    // the Lava Monsters' bridges: dry obsidian ground over the river, for everyone
    for (const i of lavaDeckTiles(w)) {
      if (i < 0 || i >= NT) continue;
      f[i] = (f[i] & ~(F_TERRAIN | F_WATER)) | F_LBRIDGE;
      cost[i] = 1;
    }
    this.version++;
  }

  /** Can this class stand on tile i (ground level)? */
  ok(cls: NavClass, i: number) {
    const f = this.flags[i];
    if (f & (F_TERRAIN | F_SOLID)) return false;
    // a Lava Monster never sets foot in water, nor on a bridge over it: otherwise it walks like a big wild animal
    if (cls === "lavaDino") {
      if (f & F_WATER) return false;
      cls = "sealedBig";
    }
    const base = SEALED_BASE[cls];
    if (base) {
      if (f & (F_GATE | F_STAIRS)) return false;
      cls = base;
    }
    // our people never walk in water (a river, a stream, the shallows): only over a bridge (ours, a lava bridge) or a
    // Megalodon gate's jaw
    if (cls === "human") return !(f & F_TAR) && (!(f & F_WATER) || !!(f & (F_BRIDGE | F_LBRIDGE | F_GATE | F_STAIRS)));
    if (f & F_TOWER) return false;
    if ((cls === "bigDino" || cls === "hugeDino") && f & F_BRIDGE) return false;
    if ((f & F_GATE) && !(f & F_OPEN)) return false;
    if ((cls === "rider" || cls === "hugeDino" || cls === "trainedHugeDino") && f & F_TAR) return false;
    if (cls === "hugeDino" || cls === "trainedHugeDino") {
      const x = i % MAP_W;
      const y = Math.floor(i / MAP_W);
      if (x <= 0 || y <= 0 || x >= MAP_W - 1 || y >= MAP_H - 1) return false;
      // A built ladder is a deliberately narrow crossing in the wall line.
      // Let large haulers use the approach tiles as well as the ramp itself.
      const ladderRoute = !!(f & F_STAIRS) || [-MAP_W, -1, 1, MAP_W].some((o) => this.flags[i + o] & F_STAIRS);
      if (ladderRoute) return true;
      // On a bridge, a trained giant follows the deck's centre instead of
      // demanding three dry tiles across the water.
      const bridgeApproach = cls === "trainedHugeDino" && ((f & F_BRIDGE) || [-MAP_W, -1, 1, MAP_W].some((offset) => this.flags[i + offset] & F_BRIDGE));
      if (bridgeApproach) {
        for (const offset of [-MAP_W - 1, -MAP_W, -MAP_W + 1, -1, 1, MAP_W - 1, MAP_W, MAP_W + 1]) {
          const around = this.flags[i + offset];
          if (around & (F_SOLID | F_TOWER | F_TAR)) return false;
          if ((around & F_GATE) && !(around & F_OPEN)) return false;
        }
        return true;
      }
      // Away from the bridge, a sauropod and its cargo still need full clearance.
      for (const offset of [-MAP_W - 1, -MAP_W, -MAP_W + 1, -1, 1, MAP_W - 1, MAP_W, MAP_W + 1]) {
        const around = this.flags[i + offset];
        if (around & (F_TERRAIN | F_SOLID | F_TOWER | F_BRIDGE | F_TAR)) return false;
        if ((around & F_GATE) && !(around & F_OPEN)) return false;
      }
    }
    return true;
  }

  /** Ground passability at a world point (for collision). */
  passable(cls: NavClass, x: number, y: number) {
    if (x < 0 || y < 0 || x >= MAP_W * TILE || y >= MAP_H * TILE) return false;
    return this.ok(cls, tileOf(x, y));
  }

  isTower(i: number) {
    return (this.flags[i] & F_TOWER) !== 0;
  }
  isGate(i: number) {
    return (this.flags[i] & F_GATE) !== 0;
  }
  isBridge(i: number) {
    return (this.flags[i] & (F_BRIDGE | F_LBRIDGE)) !== 0;
  }
  /** A finished step of a lava bridge (lavaRoads.ts): water underneath, but ground to walk on. */
  onLavaBridge(i: number) {
    return (this.flags[i] & F_LBRIDGE) !== 0;
  }

  /** Extra cost of stepping into tile i right now (live fire / lava). -1 = impassable. */
  private live(w: World, cls: NavClass, i: number) {
    if (w.lava.heat[i] > 0.15) return -1;
    const fire = w.fire.heat[i];
    // a raging blaze is all but a wall for people (firefighters go round it, never through)
    if (fire > 0.6 && cls === "human") return 150;
    if (fire > 0.2) return cls === "human" ? 30 : 18;
    let c = this.cost[i];
    // Haulers choose the fitted winch route when it is available.
    if (this.flags[i] & F_PULLEY) c *= 0.55;
    if (cls !== "human" && this.flags[i] & F_TAR) c += 25;
    if (cls === "human" && this.flags[i] & F_GATE) c += 0.4;
    return c;
  }

  /** Straight walk from a to b stays on cheap, open ground (no path needed). */
  lineClear(cls: NavClass, ax: number, ay: number, bx: number, by: number) {
    const dist = Math.hypot(bx - ax, by - ay);
    const steps = Math.ceil(dist / (TILE * 0.5));
    let last = -1;
    for (let k = 0; k <= steps; k++) {
      const t = k / Math.max(1, steps);
      const i = tileOf(ax + (bx - ax) * t, ay + (by - ay) * t);
      if (i === last) continue;
      if (last >= 0) {
        const lx = last % MAP_W;
        const ly = Math.floor(last / MAP_W);
        const nx = i % MAP_W;
        const ny = Math.floor(i / MAP_W);
        if (nx !== lx && ny !== ly && (!this.ok(cls, ly * MAP_W + nx) || !this.ok(cls, ny * MAP_W + lx))) return false;
      }
      last = i;
      if (!this.ok(cls, i) || this.cost[i] > 1.6) return false;
    }
    return true;
  }

  /** Is there a wall / closed gate / building between two points (for a ground dino)? */
  wallBetween(ax: number, ay: number, bx: number, by: number) {
    const dist = Math.hypot(bx - ax, by - ay);
    const steps = Math.ceil(dist / (TILE * 0.5));
    for (let k = 1; k < steps; k++) {
      const t = k / steps;
      const i = tileOf(ax + (bx - ax) * t, ay + (by - ay) * t);
      const f = this.flags[i];
      if (f & (F_SOLID | F_TOWER)) return true;
      if (f & F_GATE && !(f & F_OPEN)) return true;
    }
    return false;
  }

  /** Nearest ground tile this class can stand on, around tile i. */
  /** Walkable areas for our people (ground + wall tops), numbered: tiles in the same area can reach each other on foot. */
  private areaOf: Int32Array | null = null;
  private areaVersion = -1;
  private areas() {
    if (this.areaOf && this.areaVersion === this.version) return this.areaOf;
    const area = this.areaOf ?? new Int32Array(NT);
    area.fill(0);
    const open = (i: number) => this.ok("human", i) || this.top[i] === 1;
    let id = 0;
    const q: number[] = [];
    for (let s = 0; s < NT; s++) {
      if (area[s] || !open(s)) continue;
      area[s] = ++id;
      q.length = 0;
      q.push(s);
      while (q.length) {
        const i = q.pop()!;
        const x = i % MAP_W;
        const y = (i - x) / MAP_W;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
          const j = ny * MAP_W + nx;
          if (area[j] || !open(j)) continue;
          // (no squeezing diagonally between two blocked corners)
          if (dx && dy && !open(y * MAP_W + nx) && !open(ny * MAP_W + x)) continue;
          area[j] = id;
          q.push(j);
        }
      }
    }
    this.areaOf = area;
    this.areaVersion = this.version;
    return area;
  }

  /**
   * Can our people walk from one point to the other (water, walls, cliffs: no going through)? Points on something
   * solid (a deposit, a doorway) count from the nearest open tile. Cheap: the areas are worked out once per map change.
   */
  sameArea(ax: number, ay: number, bx: number, by: number) {
    const area = this.areas();
    const at = (x: number, y: number) => {
      let i = tileOf(x, y);
      if (!area[i]) i = this.nearestOk("human", i, x, y, 2);
      return i >= 0 ? area[i] : 0;
    };
    const a = at(ax, ay);
    return a !== 0 && a === at(bx, by);
  }

  nearestOk(cls: NavClass, i: number, fromX: number, fromY: number, r = 3) {
    if (this.ok(cls, i)) return i;
    const tx0 = i % MAP_W;
    const ty0 = (i - tx0) / MAP_W;
    let best = -1;
    let bs = Infinity;
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const tx = tx0 + dx;
        const ty = ty0 + dy;
        if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) continue;
        const j = ty * MAP_W + tx;
        if (!this.ok(cls, j)) continue;
        const cx = tx * TILE + TILE / 2;
        const cy = ty * TILE + TILE / 2;
        const s = Math.hypot(dx, dy) * TILE + Math.hypot(cx - fromX, cy - fromY) * 0.35;
        if (s < bs) {
          bs = s;
          best = j;
        }
      }
    return best;
  }

  /**
   * A* from (sx, sy, startLevel) to (gx, gy, goalLevel).
   * Returns node ids (tile + level * NT) excluding the start, null if
   * there's no way, or undefined if this frame's budget ran out.
   */
  find(w: World, cls: NavClass, sx: number, sy: number, sl: number, gx: number, gy: number, gl: number, maxNodes = 9000): number[] | null | undefined {
    if (this.budget <= 200) return undefined;
    const layered = cls === "human";
    if (!layered) {
      sl = 0;
      gl = 0;
    }
    let s = tileOf(sx, sy);
    let gt = tileOf(gx, gy);
    if (gl === 1 && !this.top[gt]) gl = 0;
    if (gl === 0) {
      gt = this.nearestOk(cls, gt, sx, sy);
      if (gt < 0) return null;
    }
    if (sl === 1 && !this.top[s]) sl = 0;
    if (sl === 0 && !this.ok(cls, s)) {
      // standing somewhere odd (on a fresh blueprint, in a doorway): start from the nearest open tile
      const ns = this.nearestOk(cls, s, sx, sy, 2);
      if (ns >= 0) s = ns;
    }
    const start = s + sl * NT;
    const goal = gt + gl * NT;
    if (start === goal) return [];
    const gX = gt % MAP_W;
    const gY = (gt - gX) / MAP_W;
    const stamp = ++this.stamp;
    const heap = this.heap;
    heap.n = 0;
    const g = this.g;
    const seen = this.seen;
    const closed = this.closedAt;
    const from = this.from;
    seen[start] = stamp;
    g[start] = 0;
    from[start] = -1;
    const h = (i: number) => {
      const x = i % MAP_W;
      const y = (i - x) / MAP_W;
      const ax = Math.abs(x - gX);
      const ay = Math.abs(y - gY);
      return (ax + ay + (SQ2 - 2) * Math.min(ax, ay)) * 0.95;
    };
    heap.push(start, h(s));
    const limit = Math.min(maxNodes, this.budget);
    let n = 0;
    let found = false;
    const relax = (node: number, cost: number, cur: number) => {
      const ng = g[cur] + cost;
      if (seen[node] === stamp && ng >= g[node]) return;
      seen[node] = stamp;
      g[node] = ng;
      from[node] = cur;
      heap.push(node, ng + h(node % NT));
    };
    while (heap.n) {
      const cur = heap.pop();
      if (closed[cur] === stamp) continue;
      closed[cur] = stamp;
      if (cur === goal) {
        found = true;
        break;
      }
      if (++n > limit) break;
      const level = cur >= NT ? 1 : 0;
      const i = cur - level * NT;
      const x = i % MAP_W;
      const y = (i - x) / MAP_W;
      for (let k = 0; k < 8; k++) {
        const nx = x + DX[k];
        const ny = y + DY[k];
        if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
        const j = ny * MAP_W + nx;
        const diag = k >= 4;
        if (level === 0) {
          if (!this.ok(cls, j)) continue;
          // no squeezing between two blocked corners
          if (diag && (!this.ok(cls, y * MAP_W + nx) || !this.ok(cls, ny * MAP_W + x))) continue;
          const c = this.live(w, cls, j);
          if (c < 0) continue;
          relax(j, c * (diag ? SQ2 : 1), cur);
        } else {
          if (!this.top[j]) continue;
          if (diag && (!this.top[y * MAP_W + nx] || !this.top[ny * MAP_W + x])) continue;
          relax(j + NT, diag ? SQ2 : 1, cur);
        }
      }
      if (layered) {
        // climbing: towers have a ladder; stairs lead onto the walkway next door
        if (level === 0) {
          if (this.flags[i] & F_TOWER && this.top[i]) relax(i + NT, 2, cur);
          if (this.flags[i] & F_STAIRS) {
            for (let k = 0; k < 4; k++) {
              const nx = x + DX[k];
              const ny = y + DY[k];
              if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
              const j = ny * MAP_W + nx;
              if (this.top[j]) relax(j + NT, 2.2, cur);
            }
          }
        } else {
          if (this.flags[i] & F_TOWER) relax(i, 2, cur);
          for (let k = 0; k < 4; k++) {
            const nx = x + DX[k];
            const ny = y + DY[k];
            if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
            const j = ny * MAP_W + nx;
            if (this.flags[j] & F_STAIRS) relax(j, 2.2, cur);
          }
        }
      }
    }
    this.budget -= n;
    // out of nodes: "try again next frame" if the shared budget was the limit, else it's just too far
    if (!found) return n > limit && limit < maxNodes ? undefined : null;
    const out: number[] = [];
    for (let c = goal; c !== start && c >= 0; c = from[c]) out.push(c);
    out.reverse();
    return this.smooth(cls, sx, sy, out);
  }

  /** String-pull ground runs so walkers cut corners instead of zig-zagging tile to tile. */
  private smooth(cls: NavClass, sx: number, sy: number, path: number[]) {
    if (path.length < 3) return path;
    const out: number[] = [];
    let ax = sx;
    let ay = sy;
    let i = 0;
    while (i < path.length) {
      const node = path[i];
      if (node >= NT) {
        out.push(node);
        const t = node - NT;
        ax = (t % MAP_W) * TILE + TILE / 2;
        ay = Math.floor(t / MAP_W) * TILE + TILE / 2;
        i++;
        continue;
      }
      // furthest ground node we can walk to in a straight line
      let j = i;
      while (j + 1 < path.length && path[j + 1] < NT) {
        const nt = path[j + 1];
        if (!this.lineClear(cls, ax, ay, (nt % MAP_W) * TILE + TILE / 2, Math.floor(nt / MAP_W) * TILE + TILE / 2)) break;
        j++;
      }
      out.push(path[j]);
      ax = (path[j] % MAP_W) * TILE + TILE / 2;
      ay = Math.floor(path[j] / MAP_W) * TILE + TILE / 2;
      i = j + 1;
    }
    return out;
  }
}

/** World-space centre of a path node. */
export function nodePos(node: number) {
  const level = node >= NT ? 1 : 0;
  const t = node - level * NT;
  return { x: (t % MAP_W) * TILE + TILE / 2, y: Math.floor(t / MAP_W) * TILE + TILE / 2, level };
}
