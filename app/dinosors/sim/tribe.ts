/* ------------------------------------------------------------------ */
/*  The tribe layer: jobs + direct orders, hunting with spears/bows/   */
/*  crossbows, hauling carcasses home, cooking, farming, walls,        */
/*  watchtowers, camp growth, and raids by (ever-evolving) dinosaurs.  */
/*  Kid-safe cartoon rules: downed dinos poof into drumsticks, and     */
/*  "gobbled" cave people vanish in a dust cloud.                      */
/* ------------------------------------------------------------------ */
import { blowFrom, creditKill } from "./heroes";
import { nearTower, towerFireTick } from "./towerDefence";
import { peaceAt } from "./hotSprings";
import { closeGaps } from "./wallLinks";
import { growWalls } from "./wallGrowth";
import { lookoutAlert } from "./lookout";
import { clanStruck, inClan } from "./yetiClan";
import { clanArmor } from "./yetiArms";
import { tendVines, vinesReady, wineThink } from "./vineyard";
import { berryCropVariant } from "../data/berries";
import { peopleCap } from "./population";
import { bucketBrigade, crewWanted, fireThreats, PRI_LABEL } from "./firefight";
import { mountedDamage, wearArmor, coldMonths, winterShort } from "./gear";
import { carrySidearm, repelHit, repelsHere } from "./territory";
import { removeHuman } from "./death";
import { occupy } from "./clanHolds";
import { hasVault } from "./deepBuild";
import { CAMP_LEVELS, FACTS } from "../data/facts";
import { BUILDINGS, HOUSING, OUTFITS, OUTFIT_BY_ID, SCORPION_TIERS, WEAPON_BY_ID, type WeaponDef } from "../data/colony";
import { sonicDispatch } from "./sonic";
import { moveAnimalBuildingsOut } from "./dinoBounds";
import { eggCourierThink, keeperThink } from "./keepers";
import { slayerDamage, slayerDrillThink } from "./dragonRaid";
import { saddleVolley, trainerThink, trainerWork } from "./riders";
import { SHADE, shadeNear } from "./shade";
import { sp } from "../data/species";
import { addDino, dinoMaxHp, emote, isBaby, navClassOf, setState, sizeOf } from "./dinos";
import { addHuman, go, homeArea, moveHuman, say, sourceFor } from "./humans";
import { P } from "./particles";
import { pick } from "./rng";
import { isWalkTile, isWaterTile } from "./terrain";
import { TOWER_STAGES, WALL_HP, lavaUpgradable, nextTowerTier, queueUpgrades, towerMaxHp, upgradeStatus, wallMaxHp, shelterDone } from "./build";
import { buildAct, buildThink } from "./tasks";
import type { Target } from "./colony";
import type { Brute } from "./types";
import { hurtHuman } from "./injury";
import { makeCarcass } from "./carcass";
import { autoButcher } from "./tasks";
import {
  MAP_H,
  MAX_PEOPLE,
  MAP_W,
  T,
  TILE,
  type BuildingKind,
  type Danger,
  type Dino,
  type Dragon,
  type Farm,
  type Human,
  type Item,
  type Projectile,
  type Resource,
  type Role,
  type SpeciesId,
  type Tower,
  type Wall,
  type WallKind,
  type WallPart,
} from "./types";
import type { World } from "./world";
import { beastDown } from "./beasts";
import { captureHit } from "./zoo";
import { coolDown, isLavaFolk, lavaFightAct, lavaHit, scorpionWaterJet } from "./lavaFolk";
import { shieldBlock } from "./lavaShield";
import { updateZones, type Zone } from "./zones";
import { raidGathering, raidPackSpots } from "./settlement";
import { scorpionMaxHp, scorpionWorks } from "./scorpionArmor";
import { season } from "./seasons";
import { DEFAULT_JOB_GUARD, bulkProtected, type JobGuard } from "./duties";
import { crumble, isStoneFolk, stoneStruck } from "./stoneFolk";
import { rememberAttack, combatUnit, type CombatUnit } from "./combatResponse";

/** Seconds between the projects Auto plans by itself (it used to be one a day). */
const IMPROVE_EVERY = 75;
/** widest stretch of water (tiles) one Megalodon gate spans */
const MEGA_SPAN = 16;

export { TOWER_STAGES, WALL_HP };

/** What a person fights with right now. */
export type Weapon = WeaponDef;
const LEGACY: Record<string, string> = { crossbow: "bow3", bow: "bow1", spear: "spear1" };

export interface RaidState {
  phase: "warn" | "attack";
  t: number;
  ids: number[];
  fromX: number;
  fromY: number;
  breached: boolean;
  label: string;
  /** a Neanderthal raid (ids are brutes, not dinos) */
  by?: "brute";
  /** people they killed or carried off */
  took?: number;
  /** (Neanderthals) already weighed up digging in */
  held?: boolean;
}

const isFood = (r: Resource) => r === "cooked" || r === "fish" || r === "crop" || r === "berries";

export class Tribe {
  walls: Wall[] = [];
  private wallMap = new Map<number, Wall>();
  farms: Farm[] = [];
  towers: Tower[] = [];
  projectiles: Projectile[] = [];
  level = 0;
  /** people we've lost for good (death.ts) */
  lost = 0;
  danger: Danger = "normal";
  /** which protected roles the bulk job tools leave alone (duties.ts; Dragon Riders always) */
  jobGuard: JobGuard = { ...DEFAULT_JOB_GUARD };
  /** how evolved raiders have become */
  evolution = 0;
  raidsWon = 0;
  raid: RaidState | null = null;
  raidTimer = 360;
  private birthT = 80;
  private hungryToldAt = -Infinity;
  private assignT = 0;
  private levelT = 0;
  /** bumps when walls change (renderer) */
  version = 0;
  /** seconds of "we won!" after a raid (people come out cheering) */
  wonCheer = 0;
  /** flames near camp the bucket brigade should put out */
  fireAlarm: { x: number; y: number } | null = null;
  private alarmT = 0;
  private gateT = 0;

  /* ------------------------------ walls ------------------------------ */

  wallAt(tx: number, ty: number) {
    return this.wallMap.get(ty * MAP_W + tx);
  }

  /** Do finished walls stop a ground dinosaur here? Ladder openings stay passable. */
  blocks(tx: number, ty: number) {
    const wl = this.wallMap.get(ty * MAP_W + tx);
    return !!wl && wl.built >= 0.5 && wl.hp > 0 && wl.part !== "stairs" && !(wl.part === "gate" && wl.open);
  }

  addWall(w: World, tx: number, ty: number, kind: WallKind, part: WallPart = "wall") {
    if (tx < 1 || ty < 1 || tx >= MAP_W - 1 || ty >= MAP_H - 1) return null;
    if (!this.wallAt(tx, ty) && this.vetoed("wall", tx * TILE + TILE / 2, ty * TILE + TILE / 2)) return null;
    const cliffLadder = part === "stairs" && w.terrain.tiles[ty * MAP_W + tx] === T.Cliff;
    if (!w.colony.footing(w, tx, ty) && !cliffLadder) return null;
    const ex = this.wallAt(tx, ty);
    if (ex) {
      // the Megalodon gate's jaws stay as they are
      if (ex.mega) return null;
      // drawing a stronger kind over a piece upgrades it (the old materials come back when it's swapped)
      const rank = { palisade: 0, stone: 1, polygon: 2, lava: 3 } as const;
      const goal = ex.upgrade ? ex.upTo ?? "stone" : ex.kind;
      if (rank[kind] > rank[goal] && (part === "wall" || part === ex.part)) {
        ex.upgrade = true;
        ex.upTo = kind;
        ex.have = 0;
        this.version++;
        return ex;
      }
      // turn a wall piece into a gate / stairs
      if (part !== ex.part && part !== "wall") {
        ex.part = part;
        ex.built = 0;
        ex.have = 0;
        ex.hp = 0;
        ex.open = part === "gate";
        this.version++;
        return ex;
      }
      return null;
    }
    if (!this.wallSpotOk(w, tx, ty, part === "stairs")) return null;
    const wl: Wall = { id: w.nextId(), tx, ty, kind, part, open: part === "gate", auto: true, hp: 0, built: 0, have: 0 };
    this.walls.push(wl);
    this.wallMap.set(ty * MAP_W + tx, wl);
    this.version++;
    return wl;
  }

  /** A tower or a Dragon Shield pylon on this tile: walls join onto both (drawn + auto-connected). */
  wallAnchorAt(w: World, tx: number, ty: number): "tower" | "shield" | null {
    if (this.towers.some((t) => tx >= t.tx && tx <= t.tx + 1 && ty >= t.ty && ty <= t.ty + 1 && t.hp > 0)) return "tower";
    return w.colony.buildings.some((b) => b.kind === "dragonShield" && !b.lift && b.tx === tx && b.ty === ty) ? "shield" : null;
  }

  /**
   * Can a new wall piece stand on this empty tile? Solid footing, not vetoed, and never over the cave
   * mouth, the fire, the stockpile, a tower or another building.
   */
  wallSpotOk(w: World, tx: number, ty: number, allowCliffLadder = false) {
    if (tx < 1 || ty < 1 || tx >= MAP_W - 1 || ty >= MAP_H - 1 || this.wallAt(tx, ty)) return false;
    const cliffLadder = allowCliffLadder && w.terrain.tiles[ty * MAP_W + tx] === T.Cliff;
    if (!w.colony.footing(w, tx, ty) && !cliffLadder) return false;
    const x = (tx + 0.5) * TILE;
    const y = (ty + 0.5) * TILE;
    const c = w.camp;
    if (this.vetoed("wall", x, y) || Math.hypot(x - c.caveX, y - c.caveY) < 50 || Math.hypot(x - c.pileX, y - c.pileY) < 70 || Math.hypot(x - c.x, y - c.y) < 60) return false;
    return !this.towers.some((o) => tx >= o.tx && tx <= o.tx + 1 && ty >= o.ty && ty <= o.ty + 1) && !w.colony.occupied(w).has(ty * MAP_W + tx);
  }

  removeWall(wl: Wall) {
    this.walls.splice(this.walls.indexOf(wl), 1);
    this.wallMap.delete(wl.ty * MAP_W + wl.tx);
    this.version++;
  }

  /** Move one existing piece without changing its material or build progress. */
  relocateWall(w: World, wl: Wall, tx: number, ty: number, checkOnly = false) {
    if (tx === wl.tx && ty === wl.ty) return true;
    if (!this.wallSpotOk(w, tx, ty)) return false;
    if (checkOnly) return true;
    for (const h of w.humans) if (h.level === 1 && Math.floor(h.x / TILE) === wl.tx && Math.floor(h.y / TILE) === wl.ty) { h.level = 0; h.wantTop = false; h.think = 0; }
    this.wallMap.delete(wl.ty * MAP_W + wl.tx);
    wl.tx = tx;
    wl.ty = ty;
    this.wallMap.set(ty * MAP_W + tx, wl);
    this.version++;
    w.nav.sync(w);
    return true;
  }

  /**
   * Can these wall pieces all shift by (dtx, dty) tiles together? Each target tile is checked as
   * if the picked pieces had already left their own tiles, so a group can slide over itself.
   * Returns one flag per piece (true = that piece's new tile is fine).
   */
  wallMoveFits(w: World, pieces: Wall[], dtx: number, dty: number): boolean[] {
    return this.wallPlaceFits(w, pieces, pieces.map((wl) => ({ tx: wl.tx + dtx, ty: wl.ty + dty })));
  }

  /**
   * Snap a dragged group: if shifting it one tile more (any way) joins it onto walls or towers that
   * aren't moving, without breaking the fit, take that spot instead. Returns the offset to use.
   */
  snapWallMove(w: World, pieces: Wall[], dtx: number, dty: number) {
    const moving = new Set(pieces);
    const touches = (ox: number, oy: number) => {
      let n = 0;
      for (const wl of pieces) for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = wl.tx + ox + ax;
        const ny = wl.ty + oy + ay;
        const o = this.wallAt(nx, ny);
        if ((o && !moving.has(o)) || this.wallAnchorAt(w, nx, ny)) n++;
      }
      return n;
    };
    let best = { dtx, dty };
    let bs = this.wallMoveFits(w, pieces, dtx, dty).every(Boolean) ? touches(dtx, dty) : -1;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const fit = this.wallMoveFits(w, pieces, dtx + ox, dty + oy).every(Boolean);
      const s = fit ? touches(dtx + ox, dty + oy) : -1;
      // only snap when it actually joins up with more than where it was dropped
      if (s > bs && s > 0) {
        bs = s;
        best = { dtx: dtx + ox, dty: dty + oy };
      }
    }
    return best;
  }

  /**
   * Move a group of wall pieces by (dtx, dty) tiles at once, keeping their arrangement (the Edit
   * walls tool). All or nothing. Scorpions mounted on a piece ride along with it; anyone up on the
   * walkway of a moved piece steps down. Returns where they were (for undo), or why not.
   */
  moveWalls(w: World, pieces: Wall[], dtx: number, dty: number): { from: { id: number; tx: number; ty: number }[] } | string {
    if (!pieces.length) return "Pick some wall pieces first.";
    if (!dtx && !dty) return { from: [] };
    return this.placeWalls(w, pieces, pieces.map((wl) => ({ tx: wl.tx + dtx, ty: wl.ty + dty })));
  }

  /**
   * Can each piece go to its target tile? (checked as if the picked pieces had already left their own
   * tiles, so a group can slide or turn over itself). One flag per piece.
   */
  wallPlaceFits(w: World, pieces: Wall[], to: { tx: number; ty: number }[]): boolean[] {
    const moving = new Set(pieces);
    const taken = new Set<number>();
    const c = w.camp;
    const occ = w.colony.occupied(w);
    return pieces.map((_, k) => {
      const { tx, ty } = to[k];
      const i = ty * MAP_W + tx;
      if (tx < 1 || ty < 1 || tx >= MAP_W - 1 || ty >= MAP_H - 1 || taken.has(i)) return false;
      taken.add(i);
      const other = this.wallAt(tx, ty);
      if (other && !moving.has(other)) return false;
      if (!w.colony.footing(w, tx, ty)) return false;
      const x = (tx + 0.5) * TILE;
      const y = (ty + 0.5) * TILE;
      if (Math.hypot(x - c.caveX, y - c.caveY) < 50 || Math.hypot(x - c.pileX, y - c.pileY) < 70 || Math.hypot(x - c.x, y - c.y) < 60) return false;
      // (occupied counts every wall tile: one of the moving pieces' own tiles is fine to land on)
      if (this.towers.some((o) => tx >= o.tx && tx <= o.tx + 1 && ty >= o.ty && ty <= o.ty + 1) || (occ.has(i) && !other)) return false;
      return true;
    });
  }

  /**
   * Put each picked piece on its own target tile at once (a slide or a turn). All or nothing.
   * Scorpions mounted on a piece ride along with it; anyone up on a moved walkway steps down.
   * Returns where they were (for undo), or why not.
   */
  placeWalls(w: World, pieces: Wall[], to: { tx: number; ty: number }[]): { from: { id: number; tx: number; ty: number }[] } | string {
    const bad = this.wallPlaceFits(w, pieces, to).filter((f) => !f).length;
    if (bad) return `${bad} of the ${pieces.length} piece${pieces.length === 1 ? "" : "s"} would land on blocked ground (another wall, a building, water or a cliff).`;
    const from = pieces.map((wl) => ({ id: wl.id, tx: wl.tx, ty: wl.ty }));
    const moved = new Set(pieces.map((wl) => wl.ty * MAP_W + wl.tx));
    for (const h of w.humans) if (h.level === 1 && moved.has(Math.floor(h.y / TILE) * MAP_W + Math.floor(h.x / TILE))) {
      h.level = 0;
      h.wantTop = false;
      h.think = 0;
    }
    pieces.forEach((wl, k) => {
      const s = w.colony.scorpions.find((sc) => sc.mount === "wall" && sc.tx === wl.tx && sc.ty === wl.ty);
      if (!s) return;
      s.x += (to[k].tx - s.tx) * TILE;
      s.y += (to[k].ty - s.ty) * TILE;
      s.tx = to[k].tx;
      s.ty = to[k].ty;
    });
    for (const wl of pieces) this.wallMap.delete(wl.ty * MAP_W + wl.tx);
    pieces.forEach((wl, k) => {
      wl.tx = to[k].tx;
      wl.ty = to[k].ty;
      this.wallMap.set(wl.ty * MAP_W + wl.tx, wl);
    });
    this.version++;
    w.colony.version++;
    w.nav.sync(w);
    return { from };
  }

  /**
   * Turn a group of pieces a quarter turn (clockwise, or back) round its middle, then snap it a tile
   * any way if that joins it onto more walls / towers / shields. Returns where they were, or why not.
   */
  rotateWalls(w: World, pieces: Wall[], clockwise = true): { from: { id: number; tx: number; ty: number }[] } | string {
    if (!pieces.length) return "Pick some wall pieces first.";
    const cx = Math.round(pieces.reduce((n, wl) => n + wl.tx, 0) / pieces.length);
    const cy = Math.round(pieces.reduce((n, wl) => n + wl.ty, 0) / pieces.length);
    const turned = pieces.map((wl) => {
      const dx = wl.tx - cx;
      const dy = wl.ty - cy;
      return clockwise ? { tx: cx - dy, ty: cy + dx } : { tx: cx + dy, ty: cy - dx };
    });
    const moving = new Set(pieces);
    const joins = (ox: number, oy: number) => {
      let n = 0;
      for (const p of turned) for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = p.tx + ox + ax;
        const ny = p.ty + oy + ay;
        const o = this.wallAt(nx, ny);
        if ((o && !moving.has(o)) || this.wallAnchorAt(w, nx, ny)) n++;
      }
      return n;
    };
    let best: { tx: number; ty: number }[] | null = null;
    let bs = -1;
    for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const to = turned.map((p) => ({ tx: p.tx + ox, ty: p.ty + oy }));
      if (!this.wallPlaceFits(w, pieces, to).every(Boolean)) continue;
      // turned in place unless a nudge joins it onto more
      const s = joins(ox, oy) + (ox || oy ? 0 : 0.5);
      if (s > bs) {
        bs = s;
        best = to;
      }
    }
    if (!best) return "There's no room to turn it there (another wall, a building, water or a cliff is in the way).";
    return this.placeWalls(w, pieces, best);
  }

  /** Put moved pieces back where they were (undo: a slide or a turn). All or nothing. */
  restoreWalls(w: World, from: { id: number; tx: number; ty: number }[]): string | null {
    const back = from.map((f) => ({ wl: this.walls.find((wl) => wl.id === f.id), tx: f.tx, ty: f.ty })).filter((p): p is { wl: Wall; tx: number; ty: number } => !!p.wl);
    if (!back.length) return "Those wall pieces are gone.";
    const r = this.placeWalls(w, back.map((p) => p.wl), back.map((p) => ({ tx: p.tx, ty: p.ty })));
    return typeof r === "string" ? `Can't undo: ${r}` : null;
  }

  /**
   * Plan a grand bone gate here: a fresh one in a gap, a blueprint turned into one,
   * or a finished gate / wall piece queued to be rebuilt (it keeps working meanwhile).
   */
  planBoneGate(w: World, tx: number, ty: number, kind: WallKind) {
    const ex = this.wallAt(tx, ty);
    if (ex) {
      if (ex.bone || ex.boneUp || ex.mega || ex.part === "stairs") return null;
      if (ex.built < 1) {
        ex.part = "gate";
        ex.bone = true;
        ex.open = true;
        ex.have = 0;
      } else ex.boneUp = true;
      this.version++;
      return ex;
    }
    const wl = this.addWall(w, tx, ty, kind, "gate");
    if (wl) wl.bone = true;
    return wl;
  }

  /**
   * Plan a Megalodon water gate: the whole stretch of water through the tapped tile, bank to bank
   * (east-west, or north-south when that's the narrower way over), becomes one giant shark mouth.
   * Shut by default: only our people cross (along the jaw); dinos + everyone else stay out.
   */
  planMegaGate(w: World, tx: number, ty: number, kind: WallKind): Wall[] | string {
    const wet = (x: number, y: number) => x >= 1 && y >= 1 && x < MAP_W - 1 && y < MAP_H - 1 && isWaterTile(w.terrain.tiles[y * MAP_W + x] as T);
    if (!wet(tx, ty)) return "Tap the water between your walls: the shark mouth spans it bank to bank.";
    const span = (dx: number, dy: number) => {
      const out: [number, number][] = [[tx, ty]];
      for (const s of [-1, 1]) {
        let x = tx + dx * s;
        let y = ty + dy * s;
        while (wet(x, y)) {
          out.push([x, y]);
          if (out.length > MEGA_SPAN) return null;
          x += dx * s;
          y += dy * s;
        }
        // it has to end on a bank, not the map edge
        if (x < 1 || y < 1 || x >= MAP_W - 1 || y >= MAP_H - 1) return null;
      }
      return out;
    };
    const opts = [span(1, 0), span(0, 1)].filter((s): s is [number, number][] => !!s);
    if (!opts.length) return `Too wide: a Megalodon gate spans up to ${MEGA_SPAN} tiles of water.`;
    const tiles = opts.sort((a, b) => a.length - b.length)[0];
    const c = w.camp;
    const out: Wall[] = [];
    for (const [x, y] of tiles) {
      if (this.towers.some((o) => x >= o.tx && x <= o.tx + 1 && y >= o.ty && y <= o.ty + 1)) return "A tower stands in the way of the jaws.";
      if (Math.hypot((x + 0.5) * TILE - c.x, (y + 0.5) * TILE - c.y) > 1600) return "Build closer to camp so the tribe can reach it.";
    }
    for (const [x, y] of tiles) {
      const ex = this.wallAt(x, y);
      if (ex) {
        if (ex.mega) continue;
        Object.assign(ex, { part: "gate", mega: true, bone: false, boneUp: false, upgrade: false, built: 0, hp: 0, have: 0, open: false, auto: false });
        out.push(ex);
        continue;
      }
      const wl: Wall = { id: w.nextId(), tx: x, ty: y, kind, part: "gate", open: false, auto: false, hp: 0, built: 0, have: 0, mega: true };
      this.walls.push(wl);
      this.wallMap.set(y * MAP_W + x, wl);
      out.push(wl);
    }
    if (!out.length) return "That's already a Megalodon gate.";
    this.version++;
    return out;
  }

  /** Every tile of the Megalodon gate this piece belongs to (the straight run of mega gate tiles through it). */
  megaSpan(wl: Wall): Wall[] {
    const out = [wl];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let o = this.wallAt(wl.tx + dx, wl.ty + dy);
      for (let k = 2; o?.mega; k++) {
        out.push(o);
        o = this.wallAt(wl.tx + dx * k, wl.ty + dy * k);
      }
    }
    return out;
  }

  /** Every wall ring gets one grand entrance: its front gate (or a straight stretch) becomes a bone gate. */
  planEntrances(w: World) {
    const seen = new Set<Wall>();
    let n = 0;
    const flat = (g: Wall) => !!this.wallAt(g.tx - 1, g.ty) && !!this.wallAt(g.tx + 1, g.ty) && !this.wallAt(g.tx, g.ty - 1) && !this.wallAt(g.tx, g.ty + 1);
    for (const start of this.walls) {
      if (seen.has(start) || start.part === "stairs") continue;
      const group: Wall[] = [];
      const q = [start];
      seen.add(start);
      while (q.length) {
        const a = q.pop()!;
        group.push(a);
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const b = this.wallAt(a.tx + dx, a.ty + dy);
            if (b && !seen.has(b) && b.part !== "stairs") {
              seen.add(b);
              q.push(b);
            }
          }
      }
      // (a lava-stone wall ring has its own great black gates: no bone entrance)
      if (group.length < 10 || group.some((g) => g.bone || g.boneUp || g.kind === "lava" || g.upTo === "lava")) continue;
      // the front (south-most) gate, best in a straight east-west stretch; else a straight bit of wall
      let best: Wall | null = null;
      let bs = -Infinity;
      for (const g of group) {
        const f = flat(g);
        if (g.mega || (g.part !== "gate" && !f)) continue;
        const s = (g.part === "gate" ? 10000 : 0) + (f ? 1000 : 0) + g.ty;
        if (s > bs) {
          bs = s;
          best = g;
        }
      }
      if (best && this.planBoneGate(w, best.tx, best.ty, best.kind)) n++;
    }
    if (n && !w.flags.has("boneGateTip")) {
      w.flags.add("boneGateTip");
      const g = this.walls.find((x) => x.bone || x.boneUp)!;
      w.toast("🦴", "The tribe is raising a grand bone gate as the way in! Builders need 🦴 bones.", g.tx * TILE, g.ty * TILE);
    }
    return n;
  }

  /** Open / close a gate (manual = the player decided; the tribe stops auto-managing it for a while). */
  setGate(wl: Wall, open: boolean, manual = false) {
    if (wl.part !== "gate" || wl.open === open) return;
    wl.open = open;
    if (manual) wl.auto = false;
    this.version++;
  }

  /** Plan a row of bone spikes just outside the finished walls (gates stay clear, flanked by spikes). */
  planSpikes(w: World) {
    const c = w.camp;
    let n = 0;
    const gates = this.walls.filter((x) => x.part === "gate");
    const placed: { x: number; y: number }[] = w.colony.buildings.filter((b) => b.kind === "spikes").map((b) => ({ x: b.x, y: b.y }));
    for (const wl of this.walls) {
      if (wl.part !== "wall" || (wl.tx + wl.ty) % 2) continue;
      const wx = wl.tx * TILE + TILE / 2;
      const wy = wl.ty * TILE + TILE / 2;
      if (wy < c.caveY + 20) continue;
      const a = Math.atan2(wy - (c.y + 30), wx - c.x);
      const x = wx + Math.cos(a) * TILE * 1.7;
      const y = wy + Math.sin(a) * TILE * 1.7 + TILE / 2;
      // keep the gate mouth itself open (people + carts use it)
      if (gates.some((g) => Math.hypot(g.tx * TILE + 16 - x, g.ty * TILE + 16 - y + 16) < 40)) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < 40)) continue;
      if (w.colony.addBuilding(w, "spikes", x, y)) {
        placed.push({ x, y });
        n++;
      }
    }
    return n;
  }

  /** How scary the settlement looks to big predators + dragons. */
  defense(w: World) {
    let s = 0;
    s += this.walls.filter((x) => x.built >= 1 && x.hp > 0).length * (0.05);
    s += this.towers.filter((t) => t.stage >= TOWER_STAGES.length).length * 1.5;
    s += w.colony.scorpions.filter((x) => x.built >= 1).length * 2 + w.colony.scorpions.filter((x) => x.crew).length * 2;
    // skull totems + a ring of bone spikes look scary
    s += Math.min(3, w.colony.buildings.filter((b) => b.kind === "totem" && b.built >= 1).length) * 1.5;
    s += Math.min(2, w.colony.buildings.filter((b) => b.kind === "spikes" && b.built >= 1).length * 0.15);
    for (const h of w.humans) if (!h.child && this.weaponFor(w, h)) s += 0.6;
    return s;
  }

  /** Lay out a ring of wall plans around the camp (skips water + cliffs). */
  planRing(w: World, kind: WallKind) {
    const c = w.camp;
    const R = CAMP_LEVELS[this.level].radius * 0.85;
    const seen = new Set<number>();
    let n = 0;
    const ring: { tx: number; ty: number; a: number }[] = [];
    for (let a = 0; a < Math.PI * 2; a += 0.012) {
      const x = c.x + Math.cos(a) * R;
      const y = c.y + 30 + Math.sin(a) * R * 0.78;
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      const k = ty * MAP_W + tx;
      if (seen.has(k)) continue;
      seen.add(k);
      // the cliff behind the cave is a wall already
      if (y < c.caveY + 10) continue;
      ring.push({ tx, ty, a });
    }
    // a gate facing south (toward the lake) and one facing east, stairs just inside each
    const gateAt = (want: number) => ring.reduce((b, r) => (Math.abs(Math.atan2(Math.sin(r.a - want), Math.cos(r.a - want))) < Math.abs(Math.atan2(Math.sin(b.a - want), Math.cos(b.a - want))) ? r : b), ring[0]);
    const gates = ring.length > 8 ? [gateAt(Math.PI / 2), gateAt(0.15)] : [];
    for (const r of ring) {
      const part: WallPart = gates.includes(r) ? "gate" : "wall";
      if (this.addWall(w, r.tx, r.ty, kind, part)) n++;
    }
    for (const g of gates) {
      // stairs one tile inside, next to the gate
      const sx = g.tx + (Math.cos(g.a) > 0.5 ? -1 : Math.cos(g.a) < -0.5 ? 1 : 1);
      const sy = g.ty + (Math.sin(g.a) > 0.5 ? -1 : Math.sin(g.a) < -0.5 ? 1 : 0);
      if (!this.wallAt(sx, sy)) this.addWall(w, sx, sy, kind, "stairs");
    }
    return n;
  }

  /* ------------------------------ helpers ------------------------------ */

  adults(w: World) {
    return w.humans.filter((h) => !h.child);
  }

  capacity(w: World) {
    return w.population.capacity(w);
  }

  /**
   * Whose family the next baby is born into: a well grown-up adult (not hurt, not away riding a dragon)
   * from the family with the fewest little ones per grown-up, so births spread round the tribe instead of
   * always landing on the same household. Couples (two or more adults in a family) come first.
   */
  private parentFor(w: World, adults: Human[]) {
    const kids = new Map<number, number>();
    const grown = new Map<number, number>();
    for (const h of w.humans) {
      if (h.stranger || h.captive || !h.family) continue;
      if (h.child) kids.set(h.family, (kids.get(h.family) ?? 0) + 1);
      else grown.set(h.family, (grown.get(h.family) ?? 0) + 1);
    }
    let best: Human | undefined;
    let bestScore = Infinity;
    for (const h of adults) {
      if (h.state === "down" || h.hp < 0.3) continue;
      const fam = h.family || 0;
      const g = fam ? grown.get(fam) ?? 1 : 1;
      const score = (fam ? kids.get(fam) ?? 0 : 0) / g + (g >= 2 ? 0 : 1.5) + (h.home ? 0 : 0.5);
      if (score < bestScore - 1e-9 || (Math.abs(score - bestScore) < 1e-9 && best && h.id < best.id)) {
        best = h;
        bestScore = score;
      }
    }
    return best ?? adults[0];
  }

  foodTotal(w: World) {
    const s = w.camp.stock;
    return s.cooked + s.fish + s.crop + s.berries;
  }

  weaponFor(w: World, h: Human): Weapon | null {
    if (h.child || h.stranger) return null;
    if (h.gear.weapon && WEAPON_BY_ID[h.gear.weapon]) {
      const equipped = WEAPON_BY_ID[h.gear.weapon];
      if (equipped.proj !== "beam" || equipped.battery || (w.civ.energy >= 1 && (equipped.id !== "nightSidearm" || w.shifts.pyramid(w)))) return equipped;
    }
    // everyone's sidearm (a shock stick or a ray gun: its own cell, no grid power)
    if (h.gear.sidearm && WEAPON_BY_ID[h.gear.sidearm]) return WEAPON_BY_ID[h.gear.sidearm];
    // everyone can make the basic version of what the tribe has invented
    const l = w.camp.learned;
    if (l.has("crossbow")) return WEAPON_BY_ID[LEGACY.crossbow];
    if (l.has("bow")) return WEAPON_BY_ID[LEGACY.bow];
    if (l.has("spear")) return WEAPON_BY_ID[LEGACY.spear];
    // before any weapon is invented, everyone still has a wooden club to defend themselves
    return WEAPON_BY_ID.club;
  }

  /* ------------------------------ inside the walls ------------------------------ */

  private enclosedCache: { v: string; inside: Uint8Array } | null = null;

  private enclosureKey(w: World) {
    return `${w.terrain.version}|${this.version}|${w.colony.version}|${w.shelters.length}:${w.shelterVersion}`;
  }

  /**
   * Is this spot sealed off by the walls? Flood from the edge of the map over
   * open ground (walls + gates count as closed); whatever it can't reach is inside.
   */
  enclosed(w: World, x: number, y: number) {
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
    const key = this.enclosureKey(w);
    if (!this.enclosedCache || this.enclosedCache.v !== key) {
      const N = MAP_W * MAP_H;
      const blocked = (i: number) => {
        const wl = this.wallMap.get(i);
        if (wl && wl.built >= 0.5 && wl.hp > 0 && !(wl.part === "gate" && wl.open)) return true;
        return !w.nav.passable("dino", (i % MAP_W) * TILE + TILE / 2, Math.floor(i / MAP_W) * TILE + TILE / 2) && !(wl && wl.part === "gate");
      };
      const out = new Uint8Array(N);
      const q: number[] = [];
      for (let x2 = 0; x2 < MAP_W; x2++) for (const y2 of [0, MAP_H - 1]) q.push(y2 * MAP_W + x2);
      for (let y2 = 0; y2 < MAP_H; y2++) for (const x2 of [0, MAP_W - 1]) q.push(y2 * MAP_W + x2);
      for (const i of q) out[i] = 1;
      while (q.length) {
        const i = q.pop()!;
        if (blocked(i)) continue;
        const cx = i % MAP_W;
        for (const j of [i - 1, i + 1, i - MAP_W, i + MAP_W]) {
          if (j < 0 || j >= N || out[j]) continue;
          if (Math.abs((j % MAP_W) - cx) > 1) continue;
          out[j] = 1;
          q.push(j);
        }
      }
      // inside = not reachable from outside (and not a wall itself)
      const inside = new Uint8Array(N);
      for (let i = 0; i < N; i++) inside[i] = out[i] || this.wallMap.has(i) ? 0 : 1;
      this.enclosedCache = { v: key, inside };
    }
    return this.enclosedCache.inside[ty * MAP_W + tx] === 1;
  }

  private walledCache: { v: string; inside: Uint8Array } | null = null;

  /**
   * Inside the settlement's walls, for the "no grown dinosaurs inside" rule: like enclosed(), but
   * every gate counts as shut (open or not) and walls still going up count once they're a quarter
   * built, so an open gate doesn't let the whole camp count as "outside".
   */
  walledIn(w: World, x: number, y: number) {
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H || !this.walls.length) return false;
    const key = this.enclosureKey(w);
    if (!this.walledCache || this.walledCache.v !== key) {
      const N = MAP_W * MAP_H;
      const blocked = (i: number) => {
        const wl = this.wallMap.get(i);
        if (wl && (wl.part === "gate" || (wl.built >= 0.25 && wl.hp > 0))) return true;
        return !w.nav.passable("dino", (i % MAP_W) * TILE + TILE / 2, Math.floor(i / MAP_W) * TILE + TILE / 2) && !wl;
      };
      const out = new Uint8Array(N);
      const q: number[] = [];
      for (let x2 = 0; x2 < MAP_W; x2++) for (const y2 of [0, MAP_H - 1]) q.push(y2 * MAP_W + x2);
      for (let y2 = 0; y2 < MAP_H; y2++) for (const x2 of [0, MAP_W - 1]) q.push(y2 * MAP_W + x2);
      for (const i of q) out[i] = 1;
      while (q.length) {
        const i = q.pop()!;
        if (blocked(i)) continue;
        const cx = i % MAP_W;
        for (const j of [i - 1, i + 1, i - MAP_W, i + MAP_W]) {
          if (j < 0 || j >= N || out[j]) continue;
          if (Math.abs((j % MAP_W) - cx) > 1) continue;
          out[j] = 1;
          q.push(j);
        }
      }
      const inside = new Uint8Array(N);
      for (let i = 0; i < N; i++) inside[i] = out[i] || this.wallMap.has(i) ? 0 : 1;
      this.walledCache = { v: key, inside };
    }
    return this.walledCache.inside[ty * MAP_W + tx] === 1;
  }

  /** Automatic weapons that defend the walls with nobody manning them. */
  autoDefense(w: World) {
    return w.colony.drones(w) + w.colony.buildings.filter((b) => b.kind === "beamTower" && b.built >= 1).length;
  }

  /** Raids don't send people inside the walls running for cover when the auto-defenses are up. */
  safeInside(w: World, h: Human) {
    return this.autoDefense(w) > 0 && this.enclosed(w, h.x, h.y) && !w.dinos.some((d) => d.raider && this.enclosed(w, d.x, d.y));
  }

  private refugeCache: { version: string; spots: { x: number; y: number }[] } | null = null;

  /** Finished wall enclosures can shelter people even when they have no home there. */
  walledRefuge(w: World, h: Human): { x: number; y: number } | null {
    if (!this.walls.some((wall) => wall.built >= 1 && wall.hp > 0)) return null;
    const key = this.enclosureKey(w);
    if (!this.refugeCache || this.refugeCache.version !== key) {
      const spots: { x: number; y: number }[] = [];
      const built = this.walls.filter((wall) => wall.built >= 1 && wall.hp > 0);
      const x0 = Math.max(1, Math.min(...built.map((wall) => wall.tx)) - 12);
      const x1 = Math.min(MAP_W - 2, Math.max(...built.map((wall) => wall.tx)) + 12);
      const y0 = Math.max(1, Math.min(...built.map((wall) => wall.ty)) - 12);
      const y1 = Math.min(MAP_H - 2, Math.max(...built.map((wall) => wall.ty)) + 12);
      for (let ty = y0; ty <= y1; ty += 2) for (let tx = x0; tx <= x1; tx += 2) {
        const i = ty * MAP_W + tx;
        const x = tx * TILE + TILE / 2;
        const y = ty * TILE + TILE / 2;
        if (w.nav.ok("human", i) && this.enclosed(w, x, y)) spots.push({ x, y });
      }
      this.refugeCache = { version: key, spots };
    }
    const candidates = this.refugeCache.spots
      .filter((spot) => !w.dinos.some((d) => d.raider && Math.hypot(d.x - spot.x, d.y - spot.y) < 190)
        && !w.rivals.brutes.some((b) => w.rivals.hostile(w, b) && Math.hypot(b.x - spot.x, b.y - spot.y) < 190))
      .map((spot) => ({ spot, score: Math.hypot(h.x - spot.x, h.y - spot.y) +
        w.humans.filter((other) => other !== h && other.state === "hide" && Math.hypot(other.x - spot.x, other.y - spot.y) < 42).length * 110 +
        (Math.abs(spot.x * 3 + spot.y * 7 + h.id * 79) % 83) }))
      .sort((a, b) => a.score - b.score);
    for (const { spot } of candidates.slice(0, 12)) {
      if (Math.hypot(h.x - spot.x, h.y - spot.y) < 45 && this.enclosed(w, h.x, h.y)) return spot;
      const route = w.nav.find(w, "human", h.x, h.y, h.level, spot.x, spot.y, 0);
      if (route && route.length) return spot;
    }
    return null;
  }

  /** A bridge under fire from an occupied or powered weapon on a finished tower. */
  coveredBridge(w: World, h: Human): { x: number; y: number } | null {
    if (!this.raid) return null;
    let best: { x: number; y: number } | null = null;
    let distance = Infinity;
    for (const b of w.colony.buildings) {
      if (b.kind !== "bridge" || b.built < 1 || b.hp <= 0) continue;
      const x = b.tx * TILE + TILE / 2;
      const y = b.ty * TILE + TILE / 2;
      if (!isWaterTile(w.terrain.tiles[b.ty * MAP_W + b.tx] as T) || !w.nav.passable("human", x, y)) continue;
      if (w.dinos.some((d) => d.raider && Math.hypot(d.x - x, d.y - y) < 85) || w.rivals.brutes.some((r) => w.rivals.hostile(w, r) && Math.hypot(r.x - x, r.y - y) < 85)) continue;
      const covered = this.towers.some((t) => {
        if (t.stage < TOWER_STAGES.length || t.hp <= 0) return false;
        return w.colony.scorpions.some((s) => {
          if (s.mount !== "tower" || s.built < 1 || s.hp <= 0 || s.tx !== t.tx || s.ty !== t.ty) return false;
          const crew = w.humans.find((o) => o.id === s.crew);
          const armed = w.colony.dronesPowered(w) || !!crew && crew.state === "operate" && crew.level === 1 && Math.hypot(crew.x - s.x, crew.y - s.y) < 26;
          return armed && Math.hypot(s.x - x, s.y - y) < SCORPION_TIERS[s.tier - 1].range + 60;
        }) || w.humans.some((o) => {
          if (o.level !== 1 || o.state === "down" || (this.roleOf(o) !== "guard" && o.order?.kind !== "guard") || Math.hypot(o.x - t.x, o.y - (t.y - 18)) >= 45) return false;
          const weapon = this.weaponFor(w, o);
          return !!weapon && !weapon.melee && Math.hypot(o.x - x, o.y - y) < weapon.range + 140;
        });
      });
      const d = Math.hypot(h.x - x, h.y - y);
      if (covered && d < distance) {
        best = { x, y };
        distance = d;
      }
    }
    return best;
  }

  roleOf(h: Human): Role {
    return h.role === "auto" ? h.autoRole : h.role;
  }

  /** Is there anything for builders to do? */
  nextJob(w: World) {
    return w.buildSites().find((s) => !s.locked) ?? null;
  }

  /* ------------------------------ jobs ------------------------------ */

  private assignJobs(w: World) {
    const c = w.camp;
    // builders with nothing left to build go back to Auto (they're on the list below straight away)
    const work = w.buildSites().some((s) => !s.locked) || !!c.activeShelter(w);
    for (const h of w.humans) if (h.role === "builder") builderDone(w, h, work);
    // people down the mine don't fill surface jobs
    // protected people on Auto (Dino Riders) keep their current pick first: the balancer reshuffles everyone else (duties.ts)
    const autos = w.humans.filter((h) => !h.child && !h.under && h.role === "auto").sort((a, b) => (bulkProtected(w, b) ? 1 : 0) - (bulkProtected(w, a) ? 1 : 0) || a.id - b.id);
    const adults = this.adults(w).filter((h) => !h.under).length;
    const armed = c.learned.has("spear");
    const quota: [Role, number][] = [];
    const threat = this.raid || w.dragons.menacing(w);
    // powered Scorpions defend by themselves: plenty of them = nobody has to stand guard
    const drones = w.colony.drones(w);
    // Put more Auto workers on construction while the settlement has exposed defenses.
    const sites = w.buildSites().filter((s) => !s.locked);
    const defenses = sites.filter((s) => s.kind === "wall" || s.kind === "tower").length;
    const pending = sites.length + (c.activeShelter(w) ? 2 : 0);
    const guardGoal = armed && drones < 4 ? Math.max(drones ? 0 : 1, Math.round(adults * 0.18) - drones) : 0;
    const guards = Math.min(guardGoal, defenses ? Math.max(0, autos.length - 1) : autos.length);
    if (guards) quota.push(["guard", guards]);
    if (pending) {
      const target = defenses ? Math.max(Math.round(adults * 0.42), Math.ceil(defenses / 4)) : Math.max(Math.round(adults * 0.28), Math.ceil(pending / 6));
      const foodReserve = defenses && autos.length >= 5 ? Math.ceil(autos.length * 0.2) : 0;
      const builders = Math.min(Math.max(1, Math.floor(adults * (defenses ? 0.6 : 0.55))), Math.max(1, target), defenses ? Math.max(1, autos.length - guards - foodReserve) : autos.length);
      if (builders) quota.push(["builder", builders]);
    }
    if (armed && c.stock.meat + c.stock.cooked < adults * 1.5) quota.push(["hunter", adults >= 6 ? 2 : 1]);
    if (c.learned.has("fire") && (c.stock.meat > 0 || c.stock.fish > 3)) quota.push(["cook", 1]);
    if (this.farms.length) quota.push(["farmer", Math.min(2, this.farms.length)]);
    const trainers = adults >= 4 ? trainerWork(w) : 0;
    if (trainers) quota.push(["trainer", trainers]);
    if (w.colony.current(w)) quota.push(["smith", 1]);
    // firefighters: one on standby once the tribe knows how (a gatherer between fires), more while something burns
    if (c.learned.has("firefighting") && adults >= 5) {
      const fires = fireThreats(w);
      const want = fires.length ? Math.max(1, Math.min(4, crewWanted(w, fires))) : adults >= 10 ? 1 : 0;
      if (want) quota[fires.length ? "unshift" : "push"](["firefighter", Math.min(want, Math.max(1, autos.length - 2))]);
    }
    quota.push(...w.civ.quotas(w, adults));
    const free: Human[] = [];
    const counts = new Map<Role, number>();
    for (const h of autos) {
      const q = quota.find(([r]) => r === h.autoRole);
      const n = counts.get(h.autoRole) ?? 0;
      if (q && n < q[1]) counts.set(h.autoRole, n + 1);
      else free.push(h);
    }
    for (const [r, n] of quota) {
      let have = counts.get(r) ?? 0;
      while (have < n && free.length) {
        const h = free.shift()!;
        h.autoRole = r;
        have++;
      }
    }
    for (const h of free) h.autoRole = "gatherer";
    // everyone pulls on hide clothes that suit the weather
    for (const h of w.humans) if (!h.stranger) {
      w.colony.dress(w, h);
      w.colony.helm(w, h);
      wearArmor(w, h);
      carrySidearm(w, h);
    }
    // fighters grab the best gear in the armory (hunters like bows, guards like spears + shields)
    for (const h of w.humans) {
      if (h.child || h.stranger) continue;
      const r = this.roleOf(h);
      if (r === "guard" || r === "hunter" || h.order) {
        if (r === "guard" && h.riding && w.flags.has("rallyDinos")) {
          if (!w.colony.equipKind(h, "bow") && !w.colony.equipKind(h, "spear")) {
            const old = h.gear.weapon ? WEAPON_BY_ID[h.gear.weapon] : null;
            if (old?.melee && (w.camp.learned.has("bow") || w.camp.learned.has("spear") || w.camp.learned.has("crossbow"))) {
              w.colony.armory[old.id] = (w.colony.armory[old.id] ?? 0) + 1;
              h.gear.weapon = null;
            }
          }
        } else w.colony.equip(w, h, r === "hunter" ? "bow" : undefined);
      }
    }
    // scorpions need crews when danger is near: the closest guards take them (powered ones don't)
    // a Lava Monster near any Scorpion counts too (they're met out on the walls, not just at camp)
    const lavaNear = (s: { x: number; y: number }, r: number) => w.dinos.some((d) => isLavaFolk(d) && d.health > 0 && Math.hypot(d.x - s.x, d.y - s.y) < r);
    const lavaAny = w.colony.scorpions.some((s) => s.built >= 1 && lavaNear(s, 700));
    if (!w.colony.dronesPowered(w) && (threat || lavaAny || w.dinos.some((d) => this.hostile(w, d)) || w.rivals.threatNear(w, w.camp.x, w.camp.y, 900))) {
      for (const s of w.colony.scorpions) {
        // (a knocked-out one needs builders, not a crew)
        if (s.built < 1 || s.crew || !scorpionWorks(w, s)) continue;
        const lavaHere = lavaNear(s, 700);
        if (!lavaHere && !w.dinos.some((d) => this.hostile(w, d) && Math.hypot(d.x - s.x, d.y - s.y) < 700)
          && !w.rivals.threatNear(w, s.x, s.y, 700)
          && !w.dragons.list.some((d) => d.state !== "leave" && Math.hypot(d.x - s.x, d.y - s.y) < 850)) continue;
        let best: Human | null = null;
        let bd = 1600;
        for (const h of w.humans) {
          if (h.child || h.stranger || h.taskId || h.state === "operate" || h.state === "down") continue;
          if (this.roleOf(h) !== "guard" && !(this.raid && h.role === "auto")) continue;
          if (w.colony.scorpions.some((o) => o.crew === h.id)) continue;
          const d = Math.hypot(h.x - s.x, h.y - s.y);
          if (d < bd) {
            bd = d;
            best = h;
          }
        }
        // against a Lava Monster with no guard free: any free hand mans the water cannon
        if (!best && lavaHere) {
          for (const h of w.humans) {
            if (h.child || h.stranger || h.taskId || h.state === "operate" || h.state === "down" || h.wagon || h.chariot || h.riding || h.aloft || h.hp < 0.5) continue;
            if (w.colony.scorpions.some((o) => o.crew === h.id)) continue;
            const d = Math.hypot(h.x - s.x, h.y - s.y);
            if (d < bd) {
              bd = d;
              best = h;
            }
          }
        }
        if (best) {
          s.crew = best.id;
          say(best, lavaHere ? "Water cannon! To the Scorpion!" : "To the Scorpion!");
          best.think = 0;
        }
      }
    }
  }

  /**
   * Every Scorpion on a finished lava-stone wall (or right beside one: a tower in the wall line) is
   * fully upgraded for free: the top tier, the Obsidian Fire Shield, and mended to full.
   */
  private lavaScorpions(w: World) {
    const top = SCORPION_TIERS.length;
    for (const s of w.colony.scorpions) {
      if (s.built < 1 || (s.tier >= top && s.obsidian && !s.up && !s.obsidianUp)) continue;
      let lava = false;
      for (let dy = -2; dy <= 2 && !lava; dy++) for (let dx = -2; dx <= 2 && !lava; dx++) {
        const wl = this.wallAt(s.tx + dx, s.ty + dy);
        if (wl && wl.kind === "lava" && wl.built >= 1) lava = true;
      }
      if (!lava) continue;
      s.tier = top;
      s.obsidian = true;
      s.up = false;
      s.obsidianUp = false;
      s.have = {};
      s.hp = scorpionMaxHp(s);
      s.glint = 1;
      w.colony.version++;
      w.particles.burst(P.Spark, s.x, s.y, 16, 80, { z: 30, vz: 90, g: 160, size: 2.6, max: 0.9, color: "#ffb25a" });
      w.sfx("build", s.x, s.y, 0.6, 0.8);
      if (!w.flags.has("lavaScorpion")) {
        w.flags.add("lavaScorpion");
        w.toast("🎯", "A Scorpion on the lava-stone wall was fully upgraded for free: heavy siege bolts and the Obsidian Fire Shield!", s.x, s.y);
      }
    }
  }

  /** Gates close when danger comes near and open again when it's gone. */
  private updateGates(w: World) {
    for (const g of this.walls) {
      if (g.part !== "gate" || g.built < 1) continue;
      if (!g.auto) continue;
      const gx = g.tx * TILE + 16;
      const gy = g.ty * TILE + 16;
      const danger = !!this.raid || w.dinos.some((d) => this.hostile(w, d) && Math.hypot(d.x - gx, d.y - gy) < 520) || w.rivals.threatNear(w, gx, gy, 520);
      if (danger && g.open) {
        this.setGate(g, false);
        w.sfx("thud", gx, gy, 0.6);
        if (!w.flags.has("gateShut")) {
          w.flags.add("gateShut");
          w.toast("🚪", "Danger! The tribe slammed the gates shut.", gx, gy);
        }
      } else if (!danger && !g.open) this.setGate(g, true);
    }
    // the player's manual choice lasts until the next raid ends
    if (!this.raid) for (const g of this.walls) if (g.part === "gate" && !g.auto && !g.mega && w.elapsed % 120 < 0.1) g.auto = true;
  }

  private updateFireAlarm(w: World) {
    // the worst fire anywhere in the settlement's protection area (firefight.ts), not just by the cave
    const top = fireThreats(w)[0];
    const best = top ? { x: top.x, y: top.y } : null;
    if (top && !this.fireAlarm) {
      const b = top;
      if (bucketBrigade(w)) w.toast("🪣", "Fire near camp and no fire station! Everyone grab a bucket: the bucket brigade is on its way.", b.x, b.y);
      else if (w.camp.learned.has("firefighting")) w.toast("🧑‍🚒", `Fire in the camp (${PRI_LABEL[top.pri]})! Firefighters are on their way${top.pri <= 3 ? ", everyone nearby grab water" : ""}.`, b.x, b.y);
      else w.toast("🔥", "Fire near camp and nobody knows how to fight it! Invent 🪣 Fire fighting in the camp's 💡 Invent tab.", b.x, b.y);
      w.sfx("yelp", b.x, b.y, 0.6);
    }
    this.fireAlarm = best;
  }

  /* ------------------------------ combat ------------------------------ */

  /** Is this dino a threat the guards should shoot at? */
  hostile(w: World, d: Dino) {
    if (w.diplomacy.protectedDino(d)) return false;
    // soaking at a hot spring: left in peace
    if (peaceAt(w, d.x, d.y)) return false;
    if (d.raider) return true;
    if (d.owner) return false;
    // carrying one of ours off, or fighting one of ours right now: a threat wherever it is
    if (d.holding && w.humans.some((h) => h.id === d.holding && !h.stranger)) return true;
    const m = d.combatMemory;
    if (m && m.phase === "fight" && m.enemyKind === "human" && w.humans.some((h) => h.id === m.enemy && !h.stranger)) return true;
    const def = sp(d.species);
    if (def.diet === "herbivore" || def.move !== "walk" || d.state === "sleep") return false;
    // a big hunter near the camp, or prowling near any of our towers (out on the far walls too: towerDefence.ts)
    return sizeOf(d) > 30 && (Math.hypot(d.x - w.camp.x, d.y - w.camp.y) < CAMP_LEVELS[this.level].radius + 200 || nearTower(w, d.x, d.y));
  }

  /** Throw / shoot at a dino or a dragon. */
  shoot(w: World, h: Human, d: Dino | Dragon | Brute, wp: Weapon, bonus = 0) {
    if (d.kind === "dino" && w.diplomacy.protectedDino(d)) return;
    if (d.kind === "brute" && !w.diplomacy.hostileUnit(d)) return;
    if (d.kind === "dragon" && !w.diplomacy.hostileDragon(d)) return;
    if (wp.proj === "beam" && !wp.battery && !w.civ.spend(wp.id === "nightSidearm" ? 1.5 : 2)) return;
    // a sidearm shot at a stray animal inside the settlement drives it out (territory.ts)
    const repel = d.kind === "dino" && repelsHere(w, h, d, !!wp.sidearm);
    h.dir = d.x > h.x ? 1 : -1;
    h.cd = wp.cd * (0.85 + w.rng() * 0.3);
    if (wp.melee) {
      // a swing: hits whatever is in reach
      w.sfx("whoosh", h.x, h.y, 0.5, 1.3);
      const mul = w.civ.dmgMul(w, h, wp.tier, wp.proj) * mountedDamage(w, h);
      if (d.kind === "dino" && repel) repelHit(w, d, h.x, h.y);
      else if (d.kind === "dino") hitDino(w, d, wp.dmg * mul, h.x, h.y, h);
      else if (d.kind === "brute") w.rivals.hit(w, d, wp.dmg * mul, h.x, h.y, false, "melee", h);
      else w.dragons.hit(w, d, wp.dmg * 0.5 * mul * slayerDamage(h));
      return;
    }
    const dist = Math.hypot(d.x - h.x, d.y - h.y);
    const flight = Math.max(0.12, dist / wp.speed);
    // lead the target, with a bit of wobble (better shots in towers / with heavy bows)
    const acc = Math.min(0.95, 0.62 + bonus + wp.tier * 0.05);
    const miss = (1 - acc) * 70;
    const tx = d.x + d.vx * flight + (w.rng() - 0.5) * miss;
    const ty = d.y + d.vy * flight + (w.rng() - 0.5) * miss * 0.6;
    const sz = h.z + 14;
    const tz = d.z + (d.kind === "dino" ? sizeOf(d) * 0.2 : d.kind === "brute" ? 18 : 10);
    this.projectiles.push({
      source: h.id,
      x: h.x + h.dir * 6,
      y: h.y,
      z: sz,
      vx: (tx - h.x) / flight,
      vy: (ty - h.y) / flight,
      vz: (tz - sz) / flight + 0.5 * 260 * flight,
      t: 0,
      dur: flight,
      kind: wp.proj ?? "spear",
      target: d.id,
      dmg: wp.dmg * w.civ.dmgMul(w, h, wp.tier, wp.proj) * mountedDamage(w, h) * (d.kind === "dragon" ? slayerDamage(h) : 1),
      hit: false,
      ...(repel ? { repel: true } : {}),
    });
    w.sfx(wp.kind === "spear" ? "whoosh" : "twang", h.x, h.y, 0.5);
  }

  /** A Scorpion bolt: heavy, fast, extra nasty to dragons. */
  fireBolt(w: World, x: number, y: number, z: number, t: Target, dmg: number, speed: number, big: number, glow = false) {
    // a bolt just melts in a Lava Monster: the Scorpion turns water cannon and soaks it instead (lavaFolk.ts)
    const lava = t.dragon ? null : w.dinoById(t.id);
    if (lava && isLavaFolk(lava)) {
      scorpionWaterJet(w, x, y, z, lava, glow ? 1.25 : 1);
      return;
    }
    const dist = Math.hypot(t.x - x, t.y - y);
    const flight = Math.max(0.15, dist / speed);
    const tx = t.x + t.vx * flight;
    const ty = t.y + t.vy * flight;
    this.projectiles.push({ x, y, z, vx: (tx - x) / flight, vy: (ty - y) / flight, vz: (t.z - z) / flight + 0.5 * 260 * flight, t: 0, dur: flight, kind: "scorpion", target: t.id, dmg, hit: false, big, ...(glow ? { glow: true } : {}) });
  }

  private updateProjectiles(w: World, dt: number) {
    for (const p of this.projectiles) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= 260 * dt;
      if (p.t >= p.dur && !p.hit) {
        p.hit = true;
        const d = w.dinoById(p.target);
        const dr = d ? null : w.dragons.byId(p.target);
        if (d && Math.hypot(d.x - p.x, d.y - p.y) < sizeOf(d) * 0.45 + (p.kind === "scorpion" ? 24 : 14)) {
          if (p.repel) repelHit(w, d, p.x - p.vx * 0.1, p.y - p.vy * 0.1);
          else hitDino(w, d, p.dmg, p.x - p.vx * 0.1, p.y - p.vy * 0.1, p.source ? combatUnit(w, p.source) ?? undefined : undefined);
          if (p.kind === "scorpion") w.particles.spawn(P.Ring, d.x, d.y, { z: sizeOf(d) * 0.4, size: 12, max: 0.5, color: "rgba(255,230,180,0.9)" });
          if (p.kind === "beam") {
            // a burst of light where the bolt lands
            w.particles.spawn(P.Ring, d.x, d.y, { z: sizeOf(d) * 0.4, size: 16, max: 0.5, color: "rgba(150,240,255,0.95)" });
            w.particles.burst(P.Spark, d.x, d.y, 12, 110, { z: sizeOf(d) * 0.4, vz: 80, g: 120, size: 2, max: 0.6, color: "#c9f7ff" });
            w.sfx("zap", d.x, d.y, 0.6, 1.3);
          }
        } else if (!d && !dr && w.rivals.byId(p.target) && Math.hypot(w.rivals.byId(p.target)!.x - p.x, w.rivals.byId(p.target)!.y - p.y) < (p.kind === "scorpion" ? 30 : 20)) {
          const b = w.rivals.byId(p.target)!;
          w.rivals.hit(w, b, p.dmg, p.x - p.vx * 0.1, p.y - p.vy * 0.1, false, p.kind, p.source ? combatUnit(w, p.source) ?? undefined : undefined);
          if (p.kind === "beam") w.particles.burst(P.Spark, b.x, b.y, 8, 75, { z: 18, vz: 45, g: 120, size: 1.6, max: 0.45, color: "#b9f8ff" });
          if (p.kind === "scorpion") w.particles.spawn(P.Ring, b.x, b.y, { z: 18, size: 12, max: 0.5, color: p.glow ? "rgba(150,240,255,0.95)" : "rgba(255,230,180,0.9)" });
        } else if (dr && Math.hypot(dr.x - p.x, dr.y - p.y) < 70) {
          // arrows mostly bounce off dragon scales; Scorpion bolts punch through
          const rescued = dr.prey ? w.rivals.byId(dr.prey) : null;
          w.dragons.hit(w, dr, p.dmg * (p.big ?? 0.5));
          if (rescued && dr.hp <= 0 && rescued.hp > 0) w.diplomacy.rescued(w, rescued);
          if (p.kind === "beam") w.particles.burst(P.Spark, dr.x, dr.y, 10, 100, { z: dr.z * 0.5, vz: 60, g: 120, size: 2, max: 0.5, color: "#b9f8ff" });
        } else {
          w.particles.burst(P.Dust, p.x, p.y, 3, 20, { size: 3, max: 0.4, color: "rgba(160,140,110,0.6)" });
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.t < p.dur + 0.05);
  }

  /* ------------------------------ raids ------------------------------ */

  startRaid(w: World) {
    if (this.raid || this.danger === "calm") return false;
    const c = w.camp;
    const power = this.raidsWon + this.level * 1.5 + (w.camp.learned.has("crossbow") ? 2 : 0);
    let pack: SpeciesId[];
    let label: string;
    if (power < 1.5) {
      pack = ["raptor", "raptor", "raptor"];
      label = "A raptor pack";
    } else if (power < 3.5) {
      pack = ["raptor", "raptor", "raptor", "dilo"];
      label = "Raptors and a Dilophosaurus";
    } else if (power < 5.5) {
      pack = ["allo", "raptor", "raptor", "raptor"];
      label = "An Allosaurus and raptors";
    } else if (power < 7.5) {
      pack = ["carno", "carno", "raptor", "raptor"];
      label = "Two Carnotaurus";
    } else {
      pack = ["trex", "raptor", "raptor", "raptor", "allo"];
      label = "A T. rex war party";
    }
    if (this.danger === "wild") pack.push("raptor", "raptor");
    // a small tribe faces a smaller pack: roughly one raider for every two grown-ups who could fight
    // (the leader always comes; a big tribe gets the whole party)
    const adults = w.humans.filter((h) => !h.child && !h.stranger && !h.captive && h.state !== "down").length;
    const cap = Math.max(2, Math.ceil(adults / 2));
    if (pack.length > cap) pack = pack.slice(0, cap);
    // they gather well outside the whole settlement (every zone, wall + building, not just the cave),
    // on open walkable ground away from people, lava, water + other peoples' camps (settlement.ts)
    const from = raidGathering(w, pack[0]);
    if (!from) return false;
    const ids: number[] = [];
    const spots = raidPackSpots(w, pack, from);
    for (let i = 0; i < pack.length; i++) {
      const spot = spots[i];
      if (!Number.isFinite(spot.x)) continue;
      const tier = this.rollTier(w, i === 0);
      const d = addDino(w, pack[i], spot.x, spot.y, { raider: true, tier, hunger: 0.8, thirst: 0, homeX: spot.x, homeY: spot.y });
      setState(d, "idle", d.x, d.y);
      // facing the camp, as a pack
      d.dir = c.x > d.x ? 1 : -1;
      d.think = 10;
      ids.push(d.id);
    }
    if (!ids.length) return false;
    const alpha = ids.some((id) => (w.dinoById(id)?.tier ?? 0) >= 2);
    this.raid = { phase: "warn", t: 0, ids, fromX: from.x, fromY: from.y, breached: false, label };
    w.sfx("drums", c.x, c.y, 1.2);
    w.headline("🥁", `${label} is coming to raid the camp!${alpha ? " 👑 An ALPHA leads them!" : ""}`, from.x, from.y);
    this.assignT = 0;
    return true;
  }

  private rollTier(w: World, leader: boolean) {
    const e = this.evolution;
    const r = w.rng();
    if (leader && e >= 3) return 2;
    if (e >= 2 && r < 0.15 + (e - 2) * 0.1) return 2;
    if (e >= 1 && r < 0.3 + e * 0.12) return 1;
    return 0;
  }

  private updateRaid(w: World, dt: number) {
    const r = this.raid;
    if (!r) {
      if (this.danger === "calm") return;
      // raids only start once the tribe can fight back (or has grown)
      const ready = w.camp.learned.has("spear") || this.level >= 1 || w.elapsed > 900;
      if (!ready) return;
      this.raidTimer -= dt * (this.danger === "wild" ? 1.7 : 1);
      if (this.raidTimer <= 0) {
        this.raidTimer = 220 + w.rng() * 140;
        this.startRaid(w);
      }
      return;
    }
    r.t += dt;
    if (r.by === "brute") return this.updateBruteRaid(w, r);
    const alive = r.ids.map((id) => w.dinoById(id)).filter((d): d is Dino => !!d && d.raider);
    if (r.phase === "warn") {
      // the pack closes in together (seen coming, still well outside), the leader in front
      const lead = alive[0];
      if (lead && r.t > 1.5) {
        const a = Math.atan2(w.camp.y - r.fromY, w.camp.x - r.fromX);
        const adv = Math.min(1, (r.t - 1.5) / 7.5) * 260;
        alive.forEach((d, i) => {
          if (d.state !== "idle" && d.state !== "wander") return;
          const side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 34;
          const gx = r.fromX + Math.cos(a) * (adv - (i ? 40 : 0)) - Math.sin(a) * side;
          const gy = r.fromY + Math.sin(a) * (adv - (i ? 40 : 0)) + Math.cos(a) * side;
          if (Math.hypot(d.tx - gx, d.ty - gy) > 30) setState(d, "wander", gx, gy);
          d.dir = Math.cos(a) >= 0 ? 1 : -1;
        });
      }
      if (r.t > 9) {
        r.phase = "attack";
        r.t = 0;
        for (const d of alive) {
          d.think = 0;
          setState(d, "raid", w.camp.x, w.camp.y);
        }
        w.alarm(w.camp.x, w.camp.y, 600, 0.6, "❗");
        for (const h of w.humans) if (h.child) h.think = 0;
      }
      return;
    }
    if (!alive.length || r.t > 150) {
      this.raid = null;
      const won = r.t <= 150;
      for (const d of alive) d.raider = false;
      if (won) {
        this.wonCheer = 10;
        this.raidsWon++;
        this.evolution = Math.floor(this.raidsWon / 2);
        w.discover("defended", w.camp.x, w.camp.y);
        w.celebrate("We did it!");
        w.headline("🛡️", `Raid defeated! (${this.raidsWon} won) The dinos are evolving…`, w.camp.x, w.camp.y);
      }
      return;
    }
  }

  /** Neanderthals: rally at their camp, march, smash, grab, go home. */
  private updateBruteRaid(w: World, r: RaidState) {
    const party = r.ids.map((id) => w.rivals.byId(id)).filter((b): b is Brute => !!b);
    if (r.phase === "warn") {
      if (r.t > 9) {
        r.phase = "attack";
        r.t = 0;
        for (const b of party) b.think = 0;
        w.alarm(w.camp.x, w.camp.y, 600, 0.6, "❗");
        for (const h of w.humans) if (h.child) h.think = 0;
      }
      return;
    }
    const marching = party.filter((b) => b.raid);
    // through the walls and still standing inside: they may dig in and hold that part of the town
    const inside = marching.filter((b) => Math.hypot(b.x - w.camp.x, b.y - w.camp.y) < (CAMP_LEVELS[this.level]?.radius ?? 300) + 80);
    if (r.breached && inside.length >= 2 && ((!r.held && r.t > 100 && inside.length >= 3) || r.t > 240)) {
      const roll = r.t > 240 || w.rng() < 0.5;
      r.held = true;
      if (roll && occupy(w, w.rivals, inside)) {
        this.raid = null;
        for (const b of marching) b.raid = false;
        return;
      }
    }
    if (marching.length && r.t <= 240) return;
    this.raid = null;
    for (const b of marching) b.raid = false;
    if (!r.took && r.t <= 240) {
      this.wonCheer = 10;
      this.raidsWon++;
      w.discover("defended", w.camp.x, w.camp.y);
      w.celebrate("We did it!");
      w.headline("🛡️", `We drove off the Neanderthals! (${this.raidsWon} raids won)`, w.camp.x, w.camp.y);
    } else if (r.took) w.toast("😞", `The Neanderthals are heading home… we lost ${r.took} of our people to them.`, w.camp.x, w.camp.y);
  }

  /* ------------------------------ growth ------------------------------ */

  private updateGrowth(w: World, dt: number) {
    for (const h of w.humans) {
      h.age += dt;
      if (h.child && h.age > 320) {
        h.child = false;
        say(h, "I'm grown up!");
        w.toast("🧑", `${h.name} grew up and can help the tribe!`, h.x, h.y);
      }
    }
    this.birthT -= dt;
    if (this.birthT <= 0) {
      // the tribe's own grown-ups (not visitors waiting at the edge, not captives held by a clan)
      const residents = w.humans.filter((h) => !h.stranger && !h.captive);
      const adults = residents.filter((h) => !h.child);
      this.birthT = 75 + w.rng() * 40;
      const people = residents.length;
      const room = this.capacity(w);
      // fed enough: a few meals' worth in the stores (not one for nearly every mouth, which a
      // working tribe eating as it goes almost never has banked)
      const fed = this.foodTotal(w) >= Math.max(4, Math.min(people * 0.8, 10 + people * 0.2));
      if (adults.length >= 2 && people < room && fed && people < peopleCap(w)) {
        // the feast feeds the new arrival
        let pay = 3;
        for (const r of ["cooked", "crop", "fish", "berries"] as Resource[]) {
          const n = Math.min(pay, w.camp.stock[r]);
          w.camp.stock[r] -= n;
          pay -= n;
        }
        // more families, more babies: after a birth the next comes sooner the bigger the tribe (a big tribe
        // isn't stuck at one every couple of minutes, which barely outpaced the losses). A camp that can't
        // have one (full, hungry) keeps checking at the plain pace.
        this.birthT /= Math.max(1, Math.min(4, Math.sqrt(adults.length / 6)));
        const parent = this.parentFor(w, adults);
        const home = parent?.home ? w.shelters.find((s) => s.id === parent.home && shelterDone(s) && s.hp > 0) : undefined;
        const at = home ?? { x: w.camp.caveX, y: w.camp.caveY };
        const baby = addHuman(w, at.x + (w.rng() - 0.5) * 40, at.y + 30, true, { family: parent?.family || parent?.id || 0 });
        if (parent && !parent.family) parent.family = parent.id;
        w.population.assignHomes(w);
        say(baby, "Waaah!", 3);
        if (parent) say(parent, "Our baby!", 3);
        w.celebrate("A baby!");
        w.discover("baby", baby.x, baby.y);
        w.toast("👶", `${baby.name} was born${parent ? ` to ${parent.name}'s family` : ""}! Well-fed tribes grow.`, baby.x, baby.y);
      } else if (adults.length >= 2 && people >= room) {
        // out of beds: say so (again every few minutes while it lasts, not once ever)
        w.population.needHomes(w, people);
      } else if (adults.length >= 2 && !fed && people < room && w.elapsed - this.hungryToldAt > 300) {
        this.hungryToldAt = w.elapsed;
        w.toast("🍖", "No babies while food is short: stock up cooked meat, fish, crops or berries so families can grow.", w.camp.x, w.camp.y);
      }
    }
    this.levelT -= dt;
    if (this.levelT <= 0) {
      this.levelT = 2;
      const next = CAMP_LEVELS[this.level + 1];
      if (!next) return;
      const huts = w.shelters.filter((s) => shelterDone(s)).length;
      const tech = !next.need || w.camp.learned.has(next.need as never);
      if (w.humans.length >= next.people && huts >= next.huts && tech) {
        this.level++;
        w.celebrate(`${next.name}!`);
        w.discover("village", w.camp.x, w.camp.y);
        w.toast(next.icon, `Your camp grew into a ${next.name}!`, w.camp.x, w.camp.y);
        w.sfx("cheer", w.camp.x, w.camp.y, 1);
      }
    }
  }

  /** Requirements for the next camp level (for the UI). */
  nextLevel(w: World) {
    const next = CAMP_LEVELS[this.level + 1];
    if (!next) return null;
    const huts = w.shelters.filter((s) => shelterDone(s)).length;
    return { ...next, havePeople: w.humans.length, haveHuts: huts, haveTech: !next.need || w.camp.learned.has(next.need as never) };
  }

  /* ------------------------------ farms ------------------------------ */

  addFarm(w: World, x: number, y: number, crop: Farm["crop"] = "wheat") {
    if (this.vetoed("farm", x, y)) return null;
    const t = w.terrain.tileAt(x, y);
    if (!isWalkTile(t) || isWaterTile(t) || t === T.Tar || t === T.Rock || t === T.Basalt) return null;
    if (w.colony.occupied(w).has(Math.floor(y / TILE) * MAP_W + Math.floor(x / TILE))) return null;
    if (this.farms.some((f) => Math.hypot(f.x - x, f.y - y) < 70)) return null;
    const f: Farm = { id: w.nextId(), x, y, growth: 0, planted: false, crop };
    this.farms.push(f);
    return f;
  }


  relocateFarm(w: World, farm: Farm, x: number, y: number, checkOnly = false) {
    if (Math.hypot(farm.x - x, farm.y - y) < 8) return true;
    if (x < TILE || y < TILE || x >= (MAP_W - 1) * TILE || y >= (MAP_H - 1) * TILE) return false;
    const t = w.terrain.tileAt(x, y);
    if (this.vetoed("farm", x, y) || !isWalkTile(t) || isWaterTile(t) || t === T.Tar || t === T.Rock || t === T.Basalt) return false;
    if (w.colony.occupied(w).has(Math.floor(y / TILE) * MAP_W + Math.floor(x / TILE))) return false;
    if (this.farms.some((f) => f !== farm && Math.hypot(f.x - x, f.y - y) < 70)) return false;
    if (checkOnly) return true;
    farm.x = x;
    farm.y = y;
    this.version++;
    return true;
  }

  /** Can one footprint tile of a tower go here? (solid ground or a finished bridge deck, nothing in the way but walls) */
  towerTileOk(w: World, tx: number, ty: number, occupied = w.colony.occupied(w)) {
    if (tx < 1 || ty < 1 || tx >= MAP_W - 1 || ty >= MAP_H - 1) return false;
    if (!w.colony.footing(w, tx, ty)) return false;
    // a wall piece where the tower goes gets replaced by the tower
    return !!this.wallAt(tx, ty) || !occupied.has(ty * MAP_W + tx);
  }

  /**
   * Where a tower tapped at (x, y) would stand: the 2x2 centred under the
   * pointer, or else any other 2x2 that still covers the tapped tile (so a
   * tower snaps onto a deck that's just big enough). Null if none fits.
   */
  towerSpot(w: World, x: number, y: number): { tx: number; ty: number } | null {
    const occupied = w.colony.occupied(w);
    const fits = (tx: number, ty: number) => this.towerTileOk(w, tx, ty, occupied) && this.towerTileOk(w, tx + 1, ty, occupied) && this.towerTileOk(w, tx, ty + 1, occupied) && this.towerTileOk(w, tx + 1, ty + 1, occupied);
    const cx = Math.floor(x / TILE - 0.5);
    const cy = Math.floor(y / TILE) - 1;
    const px = Math.floor(x / TILE);
    const py = Math.floor(y / TILE);
    for (const [tx, ty] of [[cx, cy], [px - 1, py - 1], [px, py - 1], [px - 1, py], [px, py]]) if (fits(tx, ty)) return { tx, ty };
    return null;
  }

  /** Towers stand on a 2x2 tile footprint so walls can butt right up against them. */
  addTower(w: World, x: number, y: number) {
    if (this.vetoed("tower", x, y)) return null;
    const spot = this.towerSpot(w, x, y);
    if (!spot) return null;
    const { tx, ty } = spot;
    for (let dy = 0; dy < 2; dy++)
      for (let dx = 0; dx < 2; dx++) {
        const wl = this.wallAt(tx + dx, ty + dy);
        if (wl) this.removeWall(wl);
      }
    // once the tribe knows stonework, new towers go straight up in stone
    const stone = w.camp.learned.has("stonewall");
    const tw: Tower = { id: w.nextId(), x: (tx + 1) * TILE, y: (ty + 2) * TILE - 4, tx, ty, stage: 0, have: 0, hp: stone ? 900 : 400, ...(stone ? { stone } : {}) };
    this.towers.push(tw);
    this.version++;
    return tw;
  }

  /** Where this tower would stand if moved to (x, y): checked as if it had already left its own tiles. */
  towerMoveSpot(w: World, t: Tower, x: number, y: number) {
    const i = this.towers.indexOf(t);
    if (i >= 0) this.towers.splice(i, 1);
    const spot = this.vetoed("tower", x, y) ? null : this.towerSpot(w, x, y);
    if (i >= 0) this.towers.splice(i, 0, t);
    return spot;
  }

  /**
   * Move a tower (built or not) to (x, y), with whatever is on it: its Scorpion rides along on top
   * (its crew climbs down first), anyone up on the platform steps down, wall pieces where it lands
   * give way to it. Returns false when it doesn't fit there.
   */
  relocateTower(w: World, t: Tower, x: number, y: number, checkOnly = false) {
    const spot = this.towerMoveSpot(w, t, x, y);
    if (!spot) return false;
    if (spot.tx === t.tx && spot.ty === t.ty) return true;
    if (checkOnly) return true;
    const dtx = spot.tx - t.tx;
    const dty = spot.ty - t.ty;
    const on = (tx: number, ty: number) => tx >= t.tx && tx <= t.tx + 1 && ty >= t.ty && ty <= t.ty + 1;
    for (const h of w.humans) if (h.level === 1 && on(Math.floor(h.x / TILE), Math.floor(h.y / TILE))) {
      h.level = 0;
      h.wantTop = false;
      h.think = 0;
    }
    for (const s of w.colony.scorpions) {
      if (s.mount !== "tower" || !on(s.tx, s.ty)) continue;
      if (s.crew) {
        const h = w.humans.find((o) => o.id === s.crew);
        if (h && h.state === "operate") h.state = "idle";
        s.crew = 0;
      }
      s.tx += dtx;
      s.ty += dty;
      s.x += dtx * TILE;
      s.y += dty * TILE;
    }
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const wl = this.wallAt(spot.tx + dx, spot.ty + dy);
      if (wl) this.removeWall(wl);
    }
    t.tx = spot.tx;
    t.ty = spot.ty;
    t.x = (spot.tx + 1) * TILE;
    t.y = (spot.ty + 2) * TILE - 4;
    this.version++;
    w.colony.version++;
    w.nav.sync(w);
    return true;
  }

  /** Queue a finished tower's next rebuild (wood → stone → lava stone). Returns false if it can't be. */
  upgradeTower(w: World, t: Tower) {
    if (t.up || !nextTowerTier(w, t)) return false;
    t.up = true;
    t.have = 0;
    this.version++;
    return true;
  }

  /* ------------------------------ update ------------------------------ */

  private planT = 20;
  private improvementDay = 1;
  /** elapsed time of the last project Auto planned */
  private improvedAt = -Infinity;
  /** the settlement's neighbourhoods (see zones.ts), refreshed every few seconds */
  zones: Zone[] = [];
  zoneT = 0;
  /** wall version the entrances were last checked at */
  private entranceV = -1;

  /**
   * Things the player erased: Auto never plans the same kind of thing back near them
   * (buildings anywhere around that part of camp, towers/walls/homes/farms/Scorpions on that spot).
   * The player can still build them by hand.
   */
  erased: { kind: string; x: number; y: number }[] = [];
  /** true while Auto's planners are running (so the player's own building is never blocked) */
  planning = false;

  /** The player erased this: remember it so Auto leaves the spot alone. */
  noteErased(kind: string, x: number, y: number) {
    if (this.erased.some((e) => e.kind === kind && Math.hypot(e.x - x, e.y - y) < 20)) return;
    this.erased.push({ kind, x: Math.round(x), y: Math.round(y) });
    if (this.erased.length > 300) this.erased.shift();
  }

  /** Would Auto be putting back something the player erased? */
  vetoed(kind: string, x: number, y: number) {
    if (!this.planning || !this.erased.length) return false;
    const r = kind === "wall" ? TILE * 2 : kind === "tower" ? 600 : kind === "shelter" || kind === "farm" ? 90 : kind === "scorpion" ? 120 : 650;
    return this.erased.some((e) => e.kind === kind && Math.hypot(e.x - x, e.y - y) < r);
  }

  /** What an un-bossed tribe decides to build next (each plan happens once; kids can erase/redo). */
  private autoPlan(w: World) {
    const c = w.camp;
    const f = w.flags;
    // animal pens, stables + perches belong outside the walls
    moveAnimalBuildingsOut(w);
    // Housing expansion is a player decision: builders finish requested rooms.
    if (c.learned.has("farming") && !f.has("planFarms")) {
      const a = this.addFarm(w, c.x - 120, c.y + 150);
      const b = this.addFarm(w, c.x - 30, c.y + 165);
      if (a || b) {
        f.add("planFarms");
        w.toast("🌾", "Farm fields planned! Farmers will plant crops.", c.x, c.y + 150);
      }
    }
    if (c.learned.has("palisade") && (!f.has("planRing") || !this.walls.length)) {
      const n = this.planRing(w, "palisade");
      if (n) {
        f.add("planRing");
        w.toast("🪵", "The tribe planned a protective palisade around the camp.", c.x, c.y);
      }
    }
    // as the camp fills up, the walls grow outward a ring at a time, with new towers (wallGrowth.ts)
    if (f.has("planRing") || this.walls.length) growWalls(w);
    if (c.learned.has("tower") && this.towers.filter((t) => Math.hypot(t.x - c.x, t.y - c.y) < 420).length < 2) {
      // Two spaced watchtowers cover the approaches; older saves with one tower get a second.
      const spots = [[150, 130], [-150, 130], [190, 35], [-190, 35], [0, 185]];
      for (const [dx, dy] of spots) {
        const x = c.x + dx, y = c.y + dy;
        if (this.towers.some((t) => Math.hypot(t.x - x, t.y - y) < 150)) continue;
        if (this.addTower(w, x, y)) { f.add("planTower"); break; }
      }
    }
    if (c.learned.has("scorpion") && !f.has("planScorpion")) {
      const tower = this.towers.find((t) => t.stage >= TOWER_STAGES.length);
      if (tower) {
        const s = w.colony.addScorpion(w, tower.x, tower.y - 10);
        if (typeof s !== "string") {
          f.add("planScorpion");
          w.toast("🎯", "The tribe planned a Scorpion on top of the watchtower!", tower.x, tower.y);
        }
      }
    }
    if (c.learned.has("medicine") && !f.has("planHealer") && w.humans.length >= 8) {
      if (w.colony.addBuilding(w, "healer", c.x - 190, c.y + 120)) {
        f.add("planHealer");
        w.toast("🌿", "The tribe planned a healing hut.", c.x - 190, c.y + 120);
      }
    }
    if (c.learned.has("fire") && !f.has("planWater") && w.camp.stock.clay >= 2) {
      if (w.colony.addBuilding(w, "waterStore", c.x + 120, c.y + 70)) f.add("planWater");
    }
    // every wall ring gets a grand bone entrance
    if (c.learned.has("palisade") && this.entranceV !== this.version) {
      this.planEntrances(w);
      this.entranceV = this.version;
    }
    // polygon age: every wall is rebuilt in shaped polygon stone
    if (w.civ.polygonAge) {
      let n = 0;
      for (const wl of this.walls) {
        // (lava-stone walls are better still: they stay as they are)
        if (wl.kind === "polygon" || wl.upTo === "polygon" || wl.kind === "lava" || wl.upTo === "lava") continue;
        if (wl.built < 1 && wl.hp <= 0) wl.kind = "polygon";
        else {
          wl.upgrade = true;
          wl.upTo = "polygon";
        }
        wl.have = 0;
        n++;
      }
      if (n) {
        this.version++;
        if (!f.has("planPolyWalls")) {
          f.add("planPolyWalls");
          w.toast("🔷", "Polygon age! Builders will rebuild every wall in shaped polygon stone (fire can't touch it).", c.x, c.y);
        }
      }
    }
    // lava stone: once there's some to build with, every wall goes up in it, the next step past polygon stone
    // (builders swap each piece over as the lava stone comes in; the old stone goes back on the stockpile)
    if (!f.has("lavaWalls") && c.stock.lavaStone >= 1) {
      f.add("lavaWalls");
      w.toast("🌋", "Lava stone! Builders will rebuild every wall in it: taller black walls with glowing seams, a paved walkway for the guards on top and lanterns that burn all night. Every Scorpion on a lava-stone wall is fully upgraded for free. Keep the lava stone coming: send miners to the Lava Monster statues.", c.x, c.y);
    }
    if (f.has("lavaWalls")) {
      let n = 0;
      for (const wl of this.walls) {
        if (!lavaUpgradable(wl)) continue;
        // a half-delivered polygon upgrade: its shaped stone goes back on the stockpile
        if (wl.upgrade && wl.upTo === "polygon" && wl.have > 0) c.stock.shaped += wl.have;
        if (wl.built < 1 && wl.hp <= 0) {
          wl.kind = "lava";
          wl.bone = false;
          wl.boneUp = false;
        } else {
          wl.upgrade = true;
          wl.upTo = "lava";
          wl.boneUp = false;
        }
        wl.have = 0;
        n++;
      }
      if (n) this.version++;
      this.lavaScorpions(w);
    }
    if (w.civ.polygonAge && !w.colony.buildings.some((b) => b.kind === "shapingYard")) {
      for (const radius of [160, 210, 260]) {
        let planned = false;
        for (let i = 0; i < 16; i++) {
          const a = i * Math.PI / 8;
          const yard = w.colony.addBuilding(w, "shapingYard", c.x + Math.cos(a) * radius, c.y + 35 + Math.sin(a) * radius * 0.7);
          if (!yard) continue;
          w.toast("🔷", "A shaping yard is planned so builders can make polygon walls.", yard.x, yard.y);
          planned = true;
          break;
        }
        if (planned) break;
      }
    }
    if (c.learned.has("stonewall") && !w.civ.polygonAge) {
      let n = 0;
      for (const wl of this.walls) {
        if (wl.kind !== "palisade" || wl.upgrade || wl.built < 1 || wl.hp <= 0) continue;
        wl.upgrade = true;
        wl.upTo = "stone";
        wl.have = 0;
        n++;
      }
      if (n) {
        this.version++;
        if (!f.has("planStone")) {
          f.add("planStone");
          w.toast("🧱", "Builders will upgrade the wooden walls to stone.", c.x, c.y);
        }
      }
    }
  }

  /**
   * Auto workers plan the next useful project, in order of need: homes when full, food,
   * a fire + a store for every neighbourhood that has none, storage, healing, then upgrades.
   * One project at a time (at most one other build still open), and a pause between them.
   */
  /**
   * A neighbourhood with homes but no campfire gets one (lit straight away, two sticks);
   * one with no store gets a storage hut (or a gathering post before the axe), so the
   * people living there gather, unload and sit by the fire near home.
   */
  /**
   * Winter gear: in autumn + winter (or whenever it snows) the forge queue gets the best
   * winter outfit the camp can make, one at a time, until every grown-up has one.
   * dress() then pulls it on whenever the weather calls for it.
   */
  private planWinterGear(w: World) {
    const c = w.colony;
    if (!coldMonths(w)) return;
    const winterIds = OUTFITS.filter((o) => o.winter).map((o) => o.id);
    if (c.queue.some((id) => winterIds.includes(id))) return;
    // everyone of ours, the children too
    const need = winterShort(w, c.armory);
    if (need <= 0) {
      // everyone has something: with hides to spare, the next warmer tier, one at a time (dress() swaps it on and
      // the old set goes back on the rack for whoever turns up next)
      const tierOf = (h: Human) => (h.gear.outfit ? OUTFIT_BY_ID[h.gear.outfit]?.winter ?? 0 : 0);
      const ours = w.humans.filter((h) => !h.stranger && !h.under && tierOf(h) > 0);
      const best = OUTFITS.filter((o) => o.winter && c.canCraft(w, o.id) && (o.cost.hide ?? 0) * 2 <= w.camp.stock.hide && c.affordable(w, o.cost)).sort((a, b) => b.winter! - a.winter!)[0];
      if (!best || !ours.some((h) => tierOf(h) < best.winter!)) return;
      if (winterIds.reduce((n, id) => n + (OUTFIT_BY_ID[id].winter! >= best.winter! ? c.armory[id] ?? 0 : 0), 0) > 0) return;
      c.queue.push(best.id);
      return;
    }
    // the best tier the camp can make and afford; else (with a hide rack) the best it can make at all, and the
    // gatherers fetch the rest. Before the rack: basic hide gear sewn at the camp fire, once there are hides.
    const makeable = OUTFITS.filter((o) => o.winter && c.canCraft(w, o.id)).sort((a, b) => b.winter! - a.winter!);
    // (when the hides won't stretch to the best for everyone still cold, a cheaper tier, so nobody goes without)
    const affordable = makeable.filter((o) => c.affordable(w, o.cost));
    const pickO = affordable.find((o) => (o.cost.hide ?? 0) * need <= w.camp.stock.hide) ?? affordable[affordable.length - 1]
      ?? (c.finished("tannery") ? makeable[makeable.length - 1] : undefined);
    if (!pickO) return;
    c.queue.push(pickO.id);
    if (!this.winterToast || w.day - this.winterToast > 6) {
      this.winterToast = w.day;
      w.toast(pickO.icon, `Auto started making ${pickO.name.toLowerCase()} for the cold months.`);
    }
  }

  /**
   * The defences keep evolving by themselves: towers to stone, Scorpions + war chariots up a tier, as soon as
   * the research / blacksmith allows it. One kind at a time, and only once the last batch of that kind is done,
   * so the builders aren't buried. (Walls already upgrade in autoPlan; homes stay the player's call.)
   */
  private planDefenceUpgrades(w: World) {
    for (const [kind, label] of [["towers", "watchtower → stone"], ["scorpions", "Scorpion → next tier"], ["chariots", "war chariot → next tier"]] as const) {
      const { available, queued } = upgradeStatus(w, kind);
      if (!available || queued) continue;
      const n = queueUpgrades(w, kind)[kind];
      if (!n) continue;
      w.toast("⬆️", `Auto upgrade queued: ${label} (×${n}). Builders fetch the materials.`, w.camp.x, w.camp.y);
      return true;
    }
    return false;
  }

  /** day of the last "making winter gear" toast (so it doesn't nag) */
  private winterToast = 0;

  /** Put a building down in a ring round (x, y). */
  private placeNear(w: World, kind: BuildingKind, x: number, y: number, radii: number[]) {
    for (const r of radii) for (let k = 0; k < 12; k++) {
      const a = (k + w.day) * (Math.PI / 6);
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r * 0.7;
      if (!w.nav.passable("human", px, py)) continue;
      const b = w.colony.addBuilding(w, kind, px, py);
      if (b) return b;
    }
    return null;
  }

  /**
   * Shade + seating, spread out: a seating ring by the main fire, then one shade structure
   * per neighbourhood (an awning early on, a covered rest area once there's an axe and a crowd).
   */
  private planShade(w: World, adults: number) {
    const c = w.camp;
    if (adults < 5 || w.colony.buildings.some((b) => SHADE[b.kind] && b.built < 1)) return false;
    const fire = w.campfires.find((f) => f.lit && Math.hypot(f.x - c.x, f.y - c.y) < 260);
    if (fire && c.learned.has("axe") && adults >= 8 && !w.colony.buildings.some((b) => b.kind === "seatRing" && Math.hypot(b.x - fire.x, b.y - fire.y) < 170)) {
      const b = w.colony.addBuilding(w, "seatRing", fire.x, fire.y + TILE / 2) ?? this.placeNear(w, "seatRing", fire.x, fire.y, [24, 48]);
      if (b) {
        w.toast("🪵", "Auto planned a seating ring by the fire, so the evening crowd has somewhere to sit.", b.x, b.y);
        return true;
      }
    }
    for (const z of this.zones) {
      if (z.homes.length < (z.id === 0 ? 3 : 2)) continue;
      const want = z.id === 0 ? (adults >= 20 ? 3 : 2) : 1;
      if (shadeNear(w, z.x, z.y, 260) >= want) continue;
      const kind: BuildingKind = c.learned.has("axe") && adults >= 12 ? "pavilion" : "canopy";
      if (kind === "canopy" && c.stock.hide < 2) continue;
      const b = this.placeNear(w, kind, z.x, z.y + 20, [90, 130, 170]);
      if (!b) continue;
      w.toast(BUILDINGS[kind].icon, `Auto planned ${kind === "pavilion" ? "a covered rest area" : "a hide awning"} so people have shade to rest in.`, b.x, b.y);
      return true;
    }
    return false;
  }

  /** Sonic firefighting: a fire station near camp, then emitters for its rack (three in all). */
  private planSonic(w: World) {
    const c = w.camp;
    if (!c.learned.has("sonicFire")) return false;
    if (!w.colony.buildings.some((b) => b.kind === "fireStation")) {
      const b = this.placeNear(w, "fireStation", c.x, c.y + 40, [170, 220, 270]);
      if (b) {
        w.toast("🚒", "Auto planned a sonic fire station. It'll store the ultrasonic fire emitters and send a crew to every fire.", b.x, b.y);
        return true;
      }
      return false;
    }
    if (w.colony.finished("fireStation")) {
      const have = (w.colony.armory.sonicEmitter ?? 0) + w.humans.filter((h) => h.sonic).length + w.colony.queue.filter((q) => q === "sonicEmitter").length;
      if (have < 3) w.colony.queue.push("sonicEmitter");
    }
    return false;
  }

  /** Dragon keeping: an incubation shelter once there's an egg, then a roost, feeding area + training area. */
  private planDragons(w: World) {
    const c = w.camp;
    if (!c.learned.has("taming")) return false;
    const ds = w.dragons;
    const eggs = ds.eggs.some((e) => e.at === "camp" || e.at === "carried");
    const has = (k: BuildingKind) => w.colony.buildings.some((b) => b.kind === k);
    const want: [BuildingKind, boolean, string][] = [
      ["hatchery", eggs || ds.owned.length > 0, "an incubation shelter to keep the dragon egg warm"],
      ["dragonPit", eggs || ds.owned.length > 0, "a dragon pit (where the dragons live and put on shows)"],
      ["feedPit", ds.owned.length > 0, "a dragon feeding area"],
      ["roost", ds.owned.some((d) => (d.growth ?? 0) >= 0.2), "a dragon roost (a big one: dragons need room)"],
      ["dragonYard", ds.owned.some((d) => (d.growth ?? 0) >= 0.2), "a dragon training area"],
    ];
    for (const [kind, need, label] of want) {
      if (!need || has(kind)) continue;
      const fire = w.campfires.find((f) => f.lit && Math.hypot(f.x - c.x, f.y - c.y) < 300);
      const b = kind === "hatchery" && fire ? this.placeNear(w, kind, fire.x, fire.y, [90, 130, 170]) : this.placeNear(w, kind, c.x, c.y + 60, kind === "roost" || kind === "dragonYard" ? [300, 360, 420, 480] : [200, 250, 300]);
      if (!b) continue;
      w.toast(BUILDINGS[kind].icon, `Auto planned ${label}.`, b.x, b.y);
      return true;
    }
    return false;
  }

  /** Stable, tack station and flyer perch, once there are trained dinosaurs to keep. */
  private planAnimals(w: World) {
    const c = w.camp;
    if (!c.learned.has("taming")) return false;
    const owned = w.dinos.filter((d) => d.owner && !isBaby(d) && !d.under);
    const has = (k: BuildingKind) => w.colony.buildings.some((b) => b.kind === k);
    const want: [BuildingKind, boolean, string][] = [
      ["tack", owned.length >= 2, "a tack + harness station for the trained dinosaurs"],
      ["stable", owned.some((d) => d.work?.partner || (d.work && Object.values(d.work.skills).some((v) => (v ?? 0) >= 1))), "a stable for the riding dinosaurs"],
      ["perch", owned.some((d) => sp(d.species).move === "fly"), "a perch for the flyers"],
    ];
    for (const [kind, need, label] of want) {
      if (!need || has(kind)) continue;
      const b = this.placeNear(w, kind, c.x, c.y + 40, [180, 230, 280]);
      if (!b) continue;
      w.toast(BUILDINGS[kind].icon, `Auto planned ${label}.`, b.x, b.y);
      return true;
    }
    return false;
  }

  private planZone(w: World) {
    const c = w.camp;
    for (const z of this.zones) {
      if (z.id === 0 || z.homes.length < 1) continue;
      if (!z.fires && c.learned.has("fire") && c.stock.stick >= 2) {
        for (let k = 0; k < 8; k++) {
          const a = k * (Math.PI / 4);
          const x = z.x + Math.cos(a) * 60;
          const y = z.y + 40 + Math.sin(a) * 30;
          if (!w.nav.passable("human", x, y)) continue;
          c.stock.stick -= 2;
          w.campfires.push({ id: w.nextId(), x, y, lit: true, fuel: 1, cook: 0 });
          z.fires++;
          w.toast("🔥", "Auto lit a campfire for the homes out there, so they have their own gathering place.", x, y);
          return true;
        }
      }
      if (!z.stores) {
        const kind: BuildingKind = c.learned.has("axe") ? "storage" : "post";
        for (const r of [90, 130, 170]) for (let k = 0; k < 12; k++) {
          const a = k * (Math.PI / 6);
          const b = w.colony.addBuilding(w, kind, z.x + Math.cos(a) * r, z.y + 30 + Math.sin(a) * r * 0.7);
          if (!b) continue;
          z.stores++;
          w.toast("📦", `Auto planned a ${kind === "storage" ? "storage hut" : "gathering post"} for the homes out there, so nobody walks all the way back to camp.`, b.x, b.y);
          return true;
        }
      }
    }
    return false;
  }

  private autoImprove(w: World) {
    if (w.day < 2 || w.elapsed - this.improvedAt < IMPROVE_EVERY) return;
    if (!w.humans.some((h) => h.role === "auto" && !h.child && !h.under && !h.stranger)) return;
    if (w.buildSites().filter((site) => !site.repair && !site.locked).length > 1) return;
    this.improvementDay = w.day;
    this.improvedAt = w.elapsed;
    const c = w.camp;
    const adults = w.humans.filter((h) => !h.child && !h.stranger).length;
    if (c.learned.has("farming") && this.foodTotal(w) < adults * 2 && this.farms.length < Math.min(8, Math.ceil(adults / 8))) {
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8;
        const x = c.x + Math.cos(a) * 190;
        const y = c.y + 90 + Math.sin(a) * 130;
        if (this.addFarm(w, x, y)) {
          w.toast("🌾", "Auto planned another farm to grow more food.", x, y);
          return;
        }
      }
    }
    if (this.planZone(w)) return;
    for (const kind of ["tannery", "workshop", "blacksmith"] as const) {
      if (!c.learned.has(BUILDINGS[kind].tech!) || w.colony.buildings.some((b) => b.kind === kind)) continue;
      const placed = this.placeNear(w, kind, c.x, c.y, [150, 205, 265]);
      if (placed) {
        w.toast(BUILDINGS[kind].icon, `Auto planned a ${BUILDINGS[kind].name.toLowerCase()} for camp equipment.`, placed.x, placed.y);
        return;
      }
    }
    if (this.planShade(w, adults)) return;
    if (this.planDefenceUpgrades(w)) return;
    if (this.planAnimals(w)) return;
    if (this.planDragons(w)) return;
    if (this.planSonic(w)) return;
    const plan = (kind: BuildingKind) => {
      for (const radius of [140, 205, 270]) for (let i = 0; i < 16; i++) {
        const a = (i + w.day * 3) * Math.PI / 8;
        const x = c.x + Math.cos(a) * radius;
        const y = c.y + 35 + Math.sin(a) * radius * 0.7;
        if (Math.hypot(x - c.pileX, y - c.pileY) < 70 || Math.hypot(x - c.caveX, y - c.caveY) < 70) continue;
        const b = w.colony.addBuilding(w, kind, x, y);
        if (b) {
          w.toast("🏗️", `Auto planned a ${kind === "foodStore" ? "food store" : kind === "waterStore" ? "water store" : kind === "healer" ? "healing hut" : "storage hut"}.`, b.x, b.y);
          return true;
        }
      }
      return false;
    };
    if (c.learned.has("basket") && !w.colony.buildings.some((b) => b.kind === "foodStore") && plan("foodStore")) return;
    if (c.learned.has("fire") && !w.colony.buildings.some((b) => b.kind === "waterStore") && plan("waterStore")) return;
    if (c.learned.has("axe") && !w.colony.buildings.some((b) => b.kind === "storage") && plan("storage")) return;
    if (c.learned.has("medicine") && !w.colony.buildings.some((b) => b.kind === "healer") && plan("healer")) return;
    // Bed capacity only increases when the player orders an addition or upgrade.
    const tower = this.towers.find((t) => t.stage >= TOWER_STAGES.length && t.hp > 0 && !t.stone && !t.up);
    if (tower && c.learned.has("stonewall") && this.upgradeTower(w, tower)) return;
    const wall = this.walls.find((wl) => wl.built >= 1 && wl.hp > 0 && wl.kind === "palisade" && !wl.upgrade);
    if (wall && c.learned.has("stonewall")) {
      wall.upgrade = true;
      this.version++;
      w.toast("🧱", "Auto planned a stone wall upgrade.", wall.tx * TILE + TILE / 2, wall.ty * TILE + TILE / 2);
    }
  }

  /** seconds to the next automatic "close the gaps" pass (when it's switched on) */
  private sealT = 10;

  update(w: World, dt: number) {
    this.wonCheer = Math.max(0, this.wonCheer - dt);
    // walls kept whole by themselves: holes filled, run ends linked, damage repaired (switched on from a wall's card)
    if (w.flags.has("autoSealWalls") && (this.sealT -= dt) <= 0) {
      this.sealT = 20;
      const r = closeGaps(w);
      if (r.joined + r.linked) w.toast("🧱", `Auto: ${r.joined + r.linked} wall piece${r.joined + r.linked === 1 ? "" : "s"} planned to close a gap.`);
    }
    this.assignT -= dt;
    if (this.assignT <= 0) {
      this.assignT = 3;
      this.assignJobs(w);
    }
    this.gateT -= dt;
    if (this.gateT <= 0) {
      this.gateT = 0.5;
      this.updateGates(w);
    }
    this.alarmT -= dt;
    if (this.alarmT <= 0) {
      this.alarmT = 2;
      this.updateFireAlarm(w);
      sonicDispatch(w);
    }
    updateZones(w, dt);
    this.planT -= dt;
    if (this.planT <= 0) {
      this.planT = 6;
      this.planning = true;
      try {
        this.autoPlan(w);
        this.autoImprove(w);
        // winter clothes on their own clock (not waiting on the slower improvement round)
        if (w.humans.some((h) => h.role === "auto" && !h.child && !h.under && !h.stranger)) this.planWinterGear(w);
      } finally {
        this.planning = false;
      }
    }
    const seasonal = season(w).farms * w.almanac.farmsMul();
    for (const f of this.farms) if (f.planted && f.growth < 1) f.growth = Math.min(1, f.growth + (dt / (f.crop === "grape" ? 150 : 80)) * (1 + w.weather.rain * 1.5) * (w.weather.temp > 0.85 ? 0.5 : 1) * (w.civ.has("cropRotation") ? 2 : 1) * seasonal);
    // crops near lava/fire get scorched
    for (const f of this.farms) {
      const tx = Math.floor(f.x / TILE);
      const ty = Math.floor(f.y / TILE);
      if (f.planted && (w.fire.at(tx, ty) > 0.3 || w.lava.heatAt(tx, ty) > 0.2)) {
        f.planted = false;
        f.growth = 0;
      }
    }
    // lava eats walls; fire eats palisades
    for (const wl of this.walls) {
      if (wl.built < 1 || wl.hp <= 0) continue;
      // polygon stone shrugs off fire and lava
      const lava = wl.kind !== "polygon" && w.lava.heatAt(wl.tx, wl.ty) > 0.3;
      const fire = wl.kind === "palisade" && w.fire.at(wl.tx, wl.ty) > 0.3;
      if (lava || fire) {
        wl.hp = Math.max(0, wl.hp - dt * (lava ? 80 : 25));
        if (wl.hp <= 0) this.collapse(w, wl);
      } else if (wl.hp <= 0) this.collapse(w, wl);
    }
    for (const t of this.towers) if (t.stage >= 1 && t.hp <= 0) {
      t.stage = 0;
      t.up = false;
      t.hp = towerMaxHp(t);
      this.version++;
      w.particles.burst(P.Dust, t.x, t.y - 20, 14, 70, { size: 12, max: 1.2, color: "rgba(160,130,90,0.6)" });
      w.toast("💥", "A watchtower came crashing down!", t.x, t.y);
    }
    // every finished tower shoots at threats through its arrow slits (towerDefence.ts)
    towerFireTick(w, dt);
    this.updateProjectiles(w, dt);
    this.updateRaid(w, dt);
    this.updateGrowth(w, dt);
  }

  /** A wall piece broke: it's rubble (a blueprint again) until rebuilt. */
  collapse(w: World, wl: Wall) {
    if (wl.built < 1) return;
    if (wl.boneUp) {
      wl.boneUp = false;
      wl.bone = true;
      wl.part = "gate";
    }
    wl.hp = 0;
    wl.built = 0;
    wl.have = 0;
    this.version++;
    w.particles.burst(P.Dust, wl.tx * TILE + 16, wl.ty * TILE + 16, 10, 60, { size: 10, max: 1, color: "rgba(160,130,90,0.6)" });
    // anyone up on it tumbles down
    for (const h of w.humans) if (h.level === 1 && Math.floor(h.x / TILE) === wl.tx && Math.floor(h.y / TILE) === wl.ty) {
      h.level = 0;
      h.path = null;
      h.pathKey = 0;
      hurtHuman(w, h, 0.15, h.x, h.y - 10, "rock");
    }
  }

  clear() {
    this.walls = [];
    this.wallMap.clear();
    this.farms = [];
    this.towers = [];
    this.projectiles = [];
    this.raid = null;
  }

  serialize() {
    return {
      walls: this.walls.map((wl) => [wl.tx, wl.ty, KIND_CODE[wl.kind], Math.round(wl.hp), Math.round(wl.built * 100) / 100, wl.upgrade ? (wl.upTo === "lava" ? 3 : wl.upTo === "polygon" ? 2 : 1) : 0, wl.part === "gate" ? 1 : wl.part === "stairs" ? 2 : 0, wl.open ? 1 : 0, (wl.bone ? 1 : 0) | (wl.boneUp ? 2 : 0) | (wl.mega ? 4 : 0) | (wl.pulley ? 8 : 0), wl.id] as const),
      farms: this.farms.map((f) => [Math.round(f.x), Math.round(f.y), Math.round(f.growth * 100) / 100, f.planted ? 1 : 0, f.crop ?? "wheat"] as const),
      towers: this.towers.map((t) => [Math.round(t.x), Math.round(t.y), t.stage, Math.max(0, t.have), t.tx, t.ty, Math.round(t.hp), (t.stone ? 1 : 0) | (t.up ? 2 : 0) | (t.lava ? 4 : 0) | (t.watch ? 8 : 0), t.id] as const),
      level: this.level,
      danger: this.danger,
      evolution: this.evolution,
      raidsWon: this.raidsWon,
      raidTimer: Math.round(this.raidTimer),
      improvementDay: this.improvementDay,
      improvedAt: Number.isFinite(this.improvedAt) ? Math.round(this.improvedAt) : null,
      erased: this.erased,
      jobGuard: { ...this.jobGuard },
    };
  }

  load(w: World, d: ReturnType<Tribe["serialize"]> | undefined) {
    if (!d) return;
    for (const row of d.walls) {
      const [tx, ty, stone, hp, built, up] = row;
      const part: WallPart = row[6] === 1 ? "gate" : row[6] === 2 ? "stairs" : "wall";
      const kind: WallKind = stone === 3 ? "lava" : stone === 2 ? "polygon" : stone ? "stone" : "palisade";
      const id = (row as readonly number[])[9] ?? w.nextId();
      w.reserveIds(id);
      const wl: Wall = { id, tx, ty, kind, part, open: row[7] === undefined ? true : !!row[7], auto: true, hp, built, have: 0, upgrade: !!up, ...(up === 3 ? { upTo: "lava" as WallKind } : up === 2 ? { upTo: "polygon" as WallKind } : {}) };
      const bone = row[8] ?? 0;
      if (bone & 1) wl.bone = true;
      if (bone & 2) wl.boneUp = true;
      if (bone & 4) {
        wl.mega = true;
        wl.auto = false;
      }
      if (bone & 8) wl.pulley = true;
      this.walls.push(wl);
      this.wallMap.set(ty * MAP_W + tx, wl);
    }
    for (const [x, y, growth, planted, crop] of d.farms) this.farms.push({ id: w.nextId(), x, y, growth, planted: !!planted, crop: crop ?? "wheat" });
    for (const row of d.towers) {
      const [x, y, stage, have] = row;
      // older saves stored towers by position only: snap them onto the tile grid
      const tx = row[4] ?? Math.floor(x / TILE - 0.5);
      const ty = row[5] ?? Math.floor(y / TILE) - 1;
      const flags = row[7] ?? 0;
      const id = (row as readonly number[])[8] ?? w.nextId();
      w.reserveIds(id);
      this.towers.push({ id, x: (tx + 1) * TILE, y: (ty + 2) * TILE - 4, tx, ty, stage, have, hp: row[6] ?? (flags & 4 ? 1600 : flags & 1 ? 900 : 400), ...(flags & 1 ? { stone: true } : {}), ...(flags & 2 ? { up: true } : {}), ...(flags & 4 ? { lava: true } : {}), ...(flags & 8 ? { watch: true } : {}) });
    }
    this.level = d.level;
    this.danger = d.danger;
    this.jobGuard = { ...DEFAULT_JOB_GUARD, ...((d as { jobGuard?: Partial<JobGuard> }).jobGuard ?? {}) };
    this.erased = (d as { erased?: { kind: string; x: number; y: number }[] }).erased?.map((e) => ({ ...e })) ?? [];
    this.evolution = d.evolution;
    this.raidsWon = d.raidsWon;
    this.raidTimer = d.raidTimer;
    this.improvementDay = d.improvementDay ?? w.day;
    // older saves only remember the day: treat the plan as made just now
    this.improvedAt = typeof d.improvedAt === "number" ? d.improvedAt : d.improvementDay !== undefined ? w.elapsed : -Infinity;
  }
}

/* ======================================================================= */
/*  Combat outcomes                                                         */
/* ======================================================================= */

/** A spear/arrow/bolt struck a dinosaur. */
const KIND_CODE: Record<WallKind, number> = { palisade: 0, stone: 1, polygon: 2, lava: 3 };

export function hitDino(w: World, d: Dino, dmg: number, fx: number, fy: number, attacker?: CombatUnit) {
  // in the zoo, or netted and bound: nothing more happens to it (zoo.ts)
  if (d.caged || d.netted) return;
  // a hot spring's peace: no harm done there, by anyone (hotSprings.ts)
  if (peaceAt(w, d.x, d.y) || (attacker && peaceAt(w, attacker.x, attacker.y))) return;
  rememberAttack(w, d, fx, fy, attacker);
  // a Stone Person: every blow knocks a chunk off it, and enough break it apart (stoneFolk.ts)
  if (isStoneFolk(d)) {
    stoneStruck(w, d, fx, fy);
    return;
  }
  // a Lava Monster: weapons + teeth just melt in it (a scratch at most). Water, snow + ice are what beat it (lavaFolk.ts)
  if (isLavaFolk(d)) {
    // a lava-stone shield turns the blow aside (lavaShield.ts)
    if (shieldBlock(w, d, "spear", fx, fy)) return;
    d.health -= (dmg * 0.12) / dinoMaxHp(d);
    w.particles.burst(P.Ember, d.x, d.y, 4, 40, { z: sizeOf(d) * 0.5, size: 3, max: 0.6, color: "#ffb03a" });
    w.sfx("thunk", d.x, d.y, 0.7);
    if (d.health <= 0) downDino(w, d);
    else lavaHit(w, d, fx, fy);
    return;
  }
  const def = sp(d.species);
  const bulk = Math.max(0.6, Math.pow(sizeOf(d) / 60, 1.1));
  // a Yeti of the clan: its armour takes half the sting out of it, and hurting one means war with the clan (yetiClan.ts)
  if (d.species === "yeti" && inClan(w, d)) {
    dmg *= clanArmor(w);
    clanStruck(w, d, fx, fy);
  }
  d.health -= dmg / dinoMaxHp(d);
  // a capture party's quarry is netted once it's worn down, never killed
  if (captureHit(w, d)) return;
  // a legendary beast worn down, with nets + a free zoo enclosure: taken alive (legends.ts)
  if (w.discovery.legends.captureHit(w, d)) return;
  // big animals barely flinch
  d.fear = Math.min(1, d.fear + 0.35 / Math.max(1, bulk));
  w.particles.burst(P.Star, d.x, d.y, 2, 30, { z: sizeOf(d) * 0.5, size: 5, max: 0.6 });
  w.particles.spawn(P.Ring, d.x, d.y, { z: sizeOf(d) * 0.4, size: 5, max: 0.35, color: "rgba(255,255,255,0.9)" });
  w.sfx("thunk", d.x, d.y, 0.7);
  if (d.health <= 0) {
    // the killing blow: a deed toward a hero's name (heroes.ts)
    const by = blowFrom(w, attacker, fx, fy);
    creditKill(w, d, by);
    // a legendary beast: its trophy, a hero's name, the word spreading (legends.ts)
    w.discovery.legends.felled(w, d, by);
    downDino(w, d);
    return;
  }
  emote(d, "💢", 1);
  if (d.raider) {
    if (d.health < 0.3) retreat(w, d);
    return;
  }
  if (d.state === "sleep" || d.state === "carried") setState(d, "idle");
  // big hungry predators turn on whoever is shooting; plant-eaters run (or charge, if they're tough)
  const shooter = nearestHuman(w, fx, fy, 400);
  // (a badly hurt hunter that isn't starving breaks off and runs instead of charging the people hurting it)
  const spent = def.diet !== "herbivore" && d.health < 0.3 && d.hunger < 0.9;
  const fights = (def.diet !== "herbivore" && !spent && (sizeOf(d) > 60 || d.hunger > 0.5)) || (def.defender && d.health > 0.5);
  if (fights && shooter && def.move === "walk") {
    d.targetId = shooter.id;
    setState(d, "chase", shooter.x, shooter.y);
    w.sfx(def.sound.kind, d.x, d.y, 0.9, def.sound.pitch);
    emote(d, "😡", 1.5);
  } else if (def.move === "walk") {
    const a = Math.atan2(d.y - fy, d.x - fx);
    setState(d, "flee", d.x + Math.cos(a) * 420, d.y + Math.sin(a) * 420);
  } else {
    setState(d, "flee", d.x + (w.rng() - 0.5) * 400, d.y - 200);
  }
}

function nearestHuman(w: World, x: number, y: number, r: number): Human | null {
  let best: Human | null = null;
  let bd = r;
  for (const h of w.humans) {
    const d = Math.hypot(h.x - x, h.y - y);
    if (d < bd && h.state !== "hide") {
      bd = d;
      best = h;
    }
  }
  return best;
}

/** Down: stars, a dust poof, and a body to harvest for meat, hide, bone + teeth. */
export function downDino(w: World, d: Dino) {
  // a Stone Person leaves a pile of rocks (stoneFolk.ts)
  if (isStoneFolk(d)) {
    crumble(w, d);
    return;
  }
  // a Lava Monster leaves no body: it cools into obsidian (lavaFolk.ts)
  if (isLavaFolk(d)) {
    coolDown(w, d);
    w.discover("hunted", d.x, d.y);
    w.removeDino(d);
    return;
  }
  const def = sp(d.species);
  // killed while it burned (fire, lava): charred remains
  const body = makeCarcass(w, d, { burnt: d.burn < 4 || (d.aflame ?? 0) > 0 });
  body.claimed = 0;
  w.particles.burst(P.Poof, d.x, d.y, 10, 60, { size: 12, max: 0.9, color: "rgba(235,228,210,0.95)" });
  w.particles.burst(P.Star, d.x, d.y, 3, 30, { z: 10, size: 6, max: 1 });
  w.sfx("bonk", d.x, d.y, 0.9);
  if (d.tier >= 2) {
    w.discover("alpha", d.x, d.y);
    w.headline("👑", `The ALPHA ${def.nick} is down!`, d.x, d.y);
    // its skull for the Trophy Hall (museum.ts)
    if (w.discovery.museum.add(w, `alpha:${d.species}`, "alpha", `Skull of an alpha ${def.nick}`, "💀")) w.toast("💀", `The alpha ${def.nick}'s skull goes to the Trophy Hall.`, d.x, d.y);
  } else if (!w.flags.has("firstHunt")) {
    w.flags.add("firstHunt");
    w.toast("🏹", `The hunters got a ${def.nick}! Harvest it for meat, hide and bones.`, d.x, d.y, FACTS.foodChain);
  }
  w.discover("hunted", d.x, d.y);
  beastDown(w, d);
  w.removeDino(d);
}

export function retreat(w: World, d: Dino) {
  const c = w.camp;
  const a = Math.atan2(d.y - c.y, d.x - c.x);
  d.raider = false;
  // a clan's war-dino limps home to its pen (to heal and come again)
  if (d.clan && w.rivals.clan(d.clan)) {
    emote(d, "💨", 1.5);
    setState(d, "flee", d.homeX, d.homeY);
    d.fear = 1;
    return;
  }
  // run off the edge of the world (migrants despawn there)
  d.migrant = true;
  d.homeX = c.x + Math.cos(a) * 6000;
  d.homeY = c.y + Math.sin(a) * 6000;
  emote(d, "💨", 1.5);
  setState(d, "flee", d.x + Math.cos(a) * 600, d.y + Math.sin(a) * 450);
  d.fear = 1;
}

/** Seconds someone lies knocked out before a predator can eat them (friends' window to save them). */
export const GOBBLE_AFTER = 45;

/** A predator caught somebody: they get hurt (and knocked out if it's bad). Raiders gobble the downed. */
export function bite(w: World, d: Dino, h: Human) {
  const def = sp(d.species);
  const eats = def.diet !== "herbivore" && w.tribe.danger !== "calm";
  // somebody already knocked out is dinner, but only once they've lain there a while with nobody armed
  // standing over them: that's the window for friends to drive it off and patch them up (death.ts)
  if (h.state === "down") {
    const guarded = w.humans.some((o) => o !== h && !o.stranger && o.state !== "down" && Math.hypot(o.x - h.x, o.y - h.y) < 150 && !!w.tribe.weaponFor(w, o) && !o.child);
    // (a predator that isn't hungry leaves them be; raiders came for this)
    if (eats && (h.downT ?? 0) > GOBBLE_AFTER && !guarded && (d.raider || d.hunger > 0.5)) gobble(w, d, h);
    return;
  }
  // armed grown-ups fight back
  const wp = w.tribe.weaponFor(w, h);
  if (wp && !h.child) {
    hitDino(w, d, wp.dmg * (wp.melee ? 1.4 : 0.7), h.x, h.y);
    if (!w.dinos.includes(d)) return;
  }
  // big jaws hurt a lot more: a raptor nips, a T. rex can knock someone out in two bites
  const dmg = (0.16 + Math.min(0.6, sizeOf(d) / 190) + d.tier * 0.08) * (d.raider ? 1.2 : 1) * (w.tribe.danger === "wild" ? 1.2 : 1);
  const out = hurtHuman(w, h, dmg, d.x, d.y, "bite");
  // knocked them out: it drops them and backs off a moment (no eating on the spot: see the down branch above)
  if (out) {
    emote(d, "😤", 1.5);
    d.targetId = 0;
    setState(d, "idle", d.x, d.y);
    d.think = 5;
    return;
  }
  emote(d, h.hp <= 0 ? "😋" : "😤", 1.5);
  d.hunger = Math.max(0, d.hunger - 0.08);
}

/** A raider finished off somebody who was down: cartoon poof, they're gone. */
export function gobble(w: World, d: Dino, h: Human) {
  const def = sp(d.species);
  w.particles.burst(P.Poof, h.x, h.y, 12, 70, { size: 14, max: 1, color: "rgba(235,228,210,0.95)" });
  w.sfx("chomp", h.x, h.y, 1);
  removeHuman(w, h);
  w.toast("😱", `Oh no! ${h.name} got gobbled by a ${def.nick}!`, h.x, h.y);
  d.hunger = 0;
  emote(d, "😋", 2);
  w.alarm(h.x, h.y, 500, 0.9, "😱", false);
  // raiders run off with their prize; wild predators settle down to digest
  if (d.raider) retreat(w, d);
  else {
    setState(d, "idle", d.x, d.y);
    d.targetId = 0;
    d.think = 4;
  }
}

/* ======================================================================= */
/*  Job behaviours (called from the cave-person brain)                     */
/* ======================================================================= */



/** A rallied rider steers the mount into threats while firing from its back. */
function mountedRallyThink(w: World, h: Human): boolean {
  let target: Dino | Brute | null = null;
  let distance = 900;
  for (const d of w.dinos) {
    if (!w.tribe.hostile(w, d)) continue;
    const gap = Math.hypot(d.x - h.x, d.y - h.y);
    if (gap < distance) { target = d; distance = gap; }
  }
  for (const b of w.rivals.brutes) {
    if (!w.rivals.hostile(w, b)) continue;
    const gap = Math.hypot(b.x - h.x, b.y - h.y);
    if (gap < distance) { target = b; distance = gap; }
  }
  if (target) {
    h.targetId = target.id;
    // Keep the dino charging into tusk range. The rider's shot runs independently.
    const offset = ((h.id % 3) - 1) * 12;
    go(h, "walk", target.x + offset, target.y + offset);
    return true;
  }
  h.targetId = 0;
  const angle = (h.id * 2.4) % (Math.PI * 2);
  const post = { x: w.camp.x + Math.cos(angle) * 110, y: w.camp.y + Math.sin(angle) * 75 + 28 };
  if (Math.hypot(h.x - post.x, h.y - post.y) > 30) go(h, "walk", post.x, post.y);
  else go(h, "guard", h.x, h.y);
  return true;
}

/** Returns true if the job took over this think tick. */
export function roleThink(w: World, h: Human): boolean {
  const tribe = w.tribe;
  const camp = w.camp;
  const role = tribe.roleOf(h);
  const wp = tribe.weaponFor(w, h);

  // direct orders from the player win (dragons first: they aren't dinos)
  // a Neanderthal: go get him
  const bruteOrder = h.order?.kind === "hunt" ? w.rivals.byId(h.order.id) : null;
  if (bruteOrder) {
    if (!wp) {
      say(h, "Need a weapon!");
      h.order = null;
    } else {
      h.targetId = bruteOrder.id;
      const reach = wp.melee ? wp.range + 14 : wp.range * 0.85;
      if (Math.hypot(bruteOrder.x - h.x, bruteOrder.y - h.y) < reach) go(h, "aim", h.x, h.y);
      else go(h, "hunt", bruteOrder.x, bruteOrder.y);
      return true;
    }
  }
  const dragonOrder = h.order?.kind === "hunt" ? w.dragons.byId(h.order.id) : null;
  if (dragonOrder) {
    if (!wp || wp.melee) {
      say(h, "Need a bow for that!");
      h.order = null;
    } else {
      h.targetId = dragonOrder.id;
      if (Math.hypot(dragonOrder.x - h.x, dragonOrder.y - h.y) < wp.range) go(h, "aim", h.x, h.y);
      else go(h, "hunt", dragonOrder.x, dragonOrder.y);
      return true;
    }
  }
  if (h.order?.kind === "hunt" && !bruteOrder) {
    const d = w.dinoById(h.order.id);
    if (!d) {
      h.order = null;
      say(h, "Got away…");
    } else if (wp) return startHunt(w, h, d, wp);
    else {
      h.order = null;
      say(h, "Need spear!");
    }
  }
  if (h.order?.kind === "guard") return guardAt(w, h, h.order.x, h.order.y, wp, undefined, !!h.order.top);

  switch (role) {
    case "dragonSlayer": {
      // a wild dragon troubling the camp: go after it; otherwise drill
      const dr = w.dragons.list.find((d) => w.diplomacy.hostileDragon(d) && d.state !== "leave" && d.state !== "flee" && d.state !== "perch" && Math.hypot(d.x - w.camp.x, d.y - w.camp.y) < 900);
      if (dr && wp) {
        h.order = { kind: "hunt", id: dr.id };
        return false;
      }
      return slayerDrillThink(w, h);
    }
    case "eggRunner":
      // between raids: carry any loose dragon eggs to the incubator, otherwise fetch + carry like gatherers
      return eggCourierThink(w, h);
    case "dragonKeeper":
      return keeperThink(w, h);
    case "guard": {
      if (h.riding && w.flags.has("rallyDinos")) return mountedRallyThink(w, h);
      if (!wp && !camp.learned.has("tools")) return false;
      const post = guardPost(w, h);
      return guardAt(w, h, post.x, post.y, wp, post.tower, !!post.top);
    }
    case "hunter": {
      if (!wp) return false;
      // packs: walk out with anyone working far from camp (once an ambush taught us)
      if (escort(w, h, wp)) return true;
      if (autoButcher(w, h, 1500)) return true;
      if (haulSomething(w, h)) return true;
      const prey = findPrey(w, h, wp);
      if (prey) return startHunt(w, h, prey, wp);
      return false;
    }
    case "cook": {
      // the lit fire nearest home, where people actually gather
      const area = homeArea(w, h);
      const fire = w.campfires.filter((f) => f.lit).sort((a, b) => Math.hypot(a.x - area.x, a.y - area.y) - Math.hypot(b.x - area.x, b.y - area.y))[0];
      if (!fire || (camp.stock.meat <= 0 && camp.stock.fish <= 0)) return wineThink(w, h);
      if (Math.hypot(h.x - fire.x - 24, h.y - fire.y) < 10) {
        go(h, "cook", h.x, h.y);
        h.dir = -1;
      } else {
        h.task = null;
        go(h, "walk", fire.x + 24, fire.y);
      }
      return true;
    }
    case "farmer": {
      const f = tribe.farms.find((f) => !f.planted && (f.crop === "grape" ? vinesReady(w, f) : berryCropVariant(f.crop ?? "wheat") >= 0 ? camp.stock.berries > 0 : camp.stock.grass > 0)) ?? tribe.farms.find((f) => f.planted && f.growth >= 1);
      if (!f) {
        // vineyards waiting for cuttings: bring berries
        if ((tribe.farms.some((f) => !f.planted && f.crop === "grape") && camp.stock.berries < 2) || (tribe.farms.some((f) => !f.planted && berryCropVariant(f.crop ?? "wheat") >= 0) && camp.stock.berries < 1)) {
          const src = sourceFor(w, h, "berries");
          if (src) {
            h.task = "berries";
            h.targetId = src.id;
            go(h, "walk", src.x, src.y);
            return true;
          }
        }
        // nothing to sow or reap: press the grapes into wine
        if (wineThink(w, h)) return true;
        if (tribe.farms.some((f) => !f.planted && f.crop !== "grape" && berryCropVariant(f.crop ?? "wheat") < 0)) {
          // need seed grass
          const src = sourceFor(w, h, "grass");
          if (src) {
            h.task = "grass";
            h.targetId = 0;
            go(h, "walk", src.x, src.y);
            return true;
          }
        }
        return false;
      }
      h.targetId = f.id;
      if (Math.hypot(h.x - f.x, h.y - f.y) < 14) go(h, "farm", h.x, h.y);
      else {
        h.task = null;
        go(h, "walk", f.x, f.y);
      }
      return true;
    }
    case "builder":
      return buildThink(w, h, () => true);
    case "researcher":
    case "shaper":
    case "technician":
    case "miner":
      return w.civ.roleThink(w, h, role);
    case "trainer":
      return trainerThink(w, h);
    case "smith": {
      const item = w.colony.current(w);
      if (!item) return false;
      if (!w.colony.affordable(w, w.colony.craftCost(item)) && w.colony.craftT <= 0) return false;
      const st = w.colony.station(w);
      if (Math.hypot(h.x - st.x, h.y - st.y) < 12) go(h, "smith", h.x, h.y);
      else {
        h.task = null;
        go(h, "walk", st.x, st.y);
      }
      return true;
    }
    default:
      return false;
  }
}

/**
 * Packs: once the clans have ambushed us, an armed hunter keeps close to
 * one of our people working out in the wild and fights off anything that
 * comes for them. One escort per worker.
 */
function escort(w: World, h: Human, wp: Weapon): boolean {
  h.escort = 0;
  if (!w.flags.has("packs") || !w.rivals.clans.length) return false;
  const c = w.camp;
  const R = CAMP_LEVELS[w.tribe.level].radius + 60;
  let best: Human | null = null;
  let bd = 1400;
  for (const o of w.humans) {
    if (o === h || o.child || o.stranger || o.captive || o.under || o.level !== 0) continue;
    if (o.state !== "gather" && o.state !== "walk" && o.state !== "carry" && o.state !== "fish" && o.state !== "haul") continue;
    if (Math.hypot(o.x - c.x, o.y - c.y) < R || w.tribe.enclosed(w, o.x, o.y)) continue;
    if (w.humans.some((q) => q !== h && q.escort === o.id)) continue;
    const d = Math.hypot(o.x - h.x, o.y - h.y);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  if (!best) return false;
  h.escort = best.id;
  if (w.rng() < 0.05) say(h, pick(w.rng, ["I watch your back!", "Stay close!", "I'm with you."]));
  return guardAt(w, h, best.x + (h.id % 2 ? 24 : -24), best.y + 12, wp);
}

function guardPost(w: World, h: Human): { x: number; y: number; tower?: Tower; top?: boolean } {
  const tribe = w.tribe;
  const c = w.camp;
  // assigned to a Scorpion: go crew it
  const sc = w.colony.scorpions.find((s) => s.crew === h.id && s.built >= 1);
  if (sc) {
    const spot = w.colony.crewSpot(sc);
    return { x: spot.x, y: spot.y, top: spot.top };
  }
  const home = h.home ? w.shelters.find((s) => s.id === h.home && shelterDone(s)) : null;
  if (home && Math.hypot(home.x - c.x, home.y - c.y) > 380) {
    const localGuards = w.humans.filter((o) => !o.child && tribe.roleOf(o) === "guard" && o.home && w.shelters.some((s) => s.id === o.home && Math.hypot(s.x - home.x, s.y - home.y) < 220)).sort((a, b) => a.id - b.id);
    const nearbyTowers = tribe.towers.filter((t) => t.stage >= TOWER_STAGES.length && Math.hypot(t.x - home.x, t.y - home.y) < 220)
      .sort((a, b) => (b.watch ? 1 : 0) - (a.watch ? 1 : 0) || Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y));
    const tower = nearbyTowers[localGuards.indexOf(h)];
    if (tower) return { x: tower.x, y: tower.y - 18, tower, top: true };
    const angle = (h.id * 2.4) % (Math.PI * 2);
    return { x: home.x + Math.cos(angle) * 75, y: home.y + Math.sin(angle) * 52 + 20 };
  }
  const guards = w.humans.filter((o) => !o.child && tribe.roleOf(o) === "guard" && !o.order && !w.colony.scorpions.some((s) => s.crew === o.id)).sort((a, b) => a.id - b.id);
  const idx = Math.max(0, guards.indexOf(h));
  // lookout towers are manned first (the lookout keeps watch from the crow's nest: lookout.ts)
  const towers = tribe.towers.filter((t) => t.stage >= TOWER_STAGES.length).sort((a, b) => (b.watch ? 1 : 0) - (a.watch ? 1 : 0));
  if (idx < towers.length) return { x: towers[idx].x, y: towers[idx].y - 18, tower: towers[idx], top: true };
  // the rest line the walls, if there's a walkway (and stairs) to stand on
  const walk = tribe.walls.filter((x) => x.part === "wall" && x.built >= 1 && x.hp > 0);
  if (walk.length && tribe.walls.some((x) => x.part === "stairs" && x.built >= 1)) {
    // on lava-stone walls the guards patrol: each walks its stretch of the walkway, back and forth (not in a raid)
    const patrol = !tribe.raid && walk.some((x) => x.kind === "lava") ? Math.sin((w.elapsed + h.id * 37) / 9) * 0.16 : 0;
    // a raid, or whatever a lookout has sounded the horn for: the wall guards turn to face it
    const warn = lookoutAlert(w);
    const base = (tribe.raid ? Math.atan2(tribe.raid.fromY - c.y, tribe.raid.fromX - c.x) : warn ? Math.atan2(warn.y - c.y, warn.x - c.x) : (idx * 2.4) % (Math.PI * 2)) + patrol;
    let best = walk[0];
    let bs = Infinity;
    for (const wl of walk) {
      const a = Math.atan2(wl.ty * TILE - c.y, wl.tx * TILE - c.x);
      const s = Math.abs(Math.atan2(Math.sin(a - base - (idx - towers.length) * 0.25), Math.cos(a - base - (idx - towers.length) * 0.25)));
      if (s < bs && !w.humans.some((o) => o !== h && o.level === 1 && Math.floor(o.x / TILE) === wl.tx && Math.floor(o.y / TILE) === wl.ty)) {
        bs = s;
        best = wl;
      }
    }
    return { x: best.tx * TILE + TILE / 2, y: best.ty * TILE + TILE / 2, top: true };
  }
  const R = CAMP_LEVELS[tribe.level].radius * 0.62;
  // face the raid if there is one
  const base = tribe.raid ? Math.atan2(tribe.raid.fromY - c.y, tribe.raid.fromX - c.x) : Math.PI / 2;
  const spread = tribe.raid ? 0.35 : 1.1;
  const a = base + (idx - (guards.length - 1) / 2) * spread;
  return { x: c.x + Math.cos(a) * R, y: c.y + 30 + Math.sin(a) * R * 0.75 };
}

function guardAt(w: World, h: Human, x: number, y: number, wp: Weapon | null, tower?: Tower, top = false) {
  const tribe = w.tribe;
  const high = h.level === 1;
  const range = (wp?.melee ? 120 : wp?.range ?? 90) + (high ? (tower ? 140 : 60) : 0);
  // a Scorpion crew works the Scorpion
  const sc = w.colony.scorpions.find((s) => s.crew === h.id && s.built >= 1);
  if (sc) {
    const spot = w.colony.crewSpot(sc);
    if (Math.hypot(h.x - spot.x, h.y - spot.y) < 10 && (h.level === 1) === spot.top) {
      go(h, "operate", h.x, h.y);
      return true;
    }
    h.wantTop = spot.top;
    h.task = null;
    go(h, "walk", spot.x, spot.y);
    return true;
  }
  // anything nasty in range? (melee fighters on the wall stay up there)
  let target: Dino | Dragon | Brute | null = null;
  let bd = range;
  for (const d of w.dinos) {
    if (!tribe.hostile(w, d)) continue;
    const dist = Math.hypot(d.x - h.x, d.y - h.y);
    if (dist < bd) {
      bd = dist;
      target = d;
    }
  }
  for (const b of w.rivals.brutes) {
    if (!w.rivals.hostile(w, b)) continue;
    // carriers first: that's one of ours on his shoulder
    const dist = Math.hypot(b.x - h.x, b.y - h.y) - (b.captive ? 60 : 0);
    if (dist < bd) {
      bd = dist;
      target = b;
    }
  }
  if (wp && !wp.melee) {
    for (const dr of w.dragons.list) {
    if (!w.diplomacy.hostileDragon(dr)) continue;
      if (dr.z > 260) continue;
      const dist = Math.hypot(dr.x - h.x, dr.y - h.y);
      if (dist < bd + 60) {
        bd = dist;
        target = dr;
      }
    }
  }
  if (target && wp?.melee && high) target = null;
  // posted up top: climb first, fight from the walkway (unless it's right on us)
  if (target && top && !high && bd > 90) target = null;
  if (target) {
    h.targetId = target.id;
    go(h, "aim", h.x, h.y);
    h.dir = target.x > h.x ? 1 : -1;
    if (!wp) {
      say(h, pick(w.rng, ["Shoo!", "Go away!", "Hyaaa!"]));
      if (target.kind === "dino") target.fear = Math.min(1, target.fear + 0.4);
    } else if (w.rng() < 0.15) say(h, pick(w.rng, target.kind === "brute" ? ["Fire!", "Neanderthals!", "Stop that brute!", "Hold the line!"] : ["Fire!", "Hold the line!", "Get back!", "Dino!"]));
    return true;
  }
  if (Math.hypot(h.x - x, h.y - y) > 10 || (top && h.level !== 1)) {
    h.task = null;
    h.wantTop = top;
    go(h, "walk", x, y);
  } else {
    go(h, "guard", h.x, h.y);
    if (w.rng() < 0.03) say(h, pick(w.rng, ["All clear!", "Watching…", "Nothing yet.", "*yawn*"]));
  }
  return true;
}

function findPrey(w: World, h: Human, wp: Weapon): Dino | null {
  const c = w.camp;
  let best: Dino | null = null;
  let bs = Infinity;
  for (const d of w.dinos) {
    const def = sp(d.species);
    if (def.move === "swim" || d.state === "carried") continue;
    const dc = Math.hypot(d.x - c.x, d.y - c.y);
    if (dc > 1500) continue;
    if (def.move === "fly") {
      if (wp.kind === "spear" && d.z > 8) continue;
    } else if (sizeOf(d) > wp.prey * (w.civ.has("huntingHorns") ? 1.4 : 1)) continue;
    // don't poke the big scary ones unless armed with bolts
    if (def.diet !== "herbivore" && def.move === "walk" && sizeOf(d) > 60 && wp.tier < 3) continue;
    let score = Math.hypot(d.x - h.x, d.y - h.y);
    if (isBaby(d)) score += 400; // leave the babies alone
    if (def.move === "fly") score -= 150;
    if (score < bs) {
      bs = score;
      best = d;
    }
  }
  return best;
}

function startHunt(w: World, h: Human, d: Dino, wp: Weapon) {
  h.targetId = d.id;
  const dist = Math.hypot(d.x - h.x, d.y - h.y);
  const reach = wp.melee ? wp.range + sizeOf(d) * 0.35 : wp.range * 0.85;
  if (dist < reach) {
    go(h, "aim", h.x, h.y);
    h.dir = d.x > h.x ? 1 : -1;
  } else {
    go(h, "hunt", d.x, d.y);
    if (w.rng() < 0.3) say(h, pick(w.rng, ["Shh…", "Dinner!", "Sneak sneak", "I see one!"]));
  }
  return true;
}

function haulSomething(w: World, h: Human) {
  const c = w.camp;
  let best: Item | null = null;
  let bd = 1600;
  for (const it of w.items) {
    if (it.kind !== "meat" || it.z > 2 || (it.draggedBy && it.draggedBy !== h.id)) continue;
    const d = Math.hypot(it.x - c.x, it.y - c.y);
    if (d < bd) {
      bd = d;
      best = it;
    }
  }
  if (!best) return false;
  if (best.draggedBy === h.id) {
    go(h, "haul", c.pileX - 30, c.pileY + 16);
    return true;
  }
  h.targetId = best.id;
  h.task = null;
  go(h, "hunt", best.x, best.y);
  return true;
}

/** Per-frame job states. Returns true if handled. */
export function roleAct(w: World, h: Human, dt: number): boolean {
  const tribe = w.tribe;
  h.cd = Math.max(0, h.cd - dt);
  // fighting a Lava Monster: buckets of water + snowballs, from out of its reach (lavaFolk.ts)
  if (lavaFightAct(w, h, dt)) return true;
  if (h.riding && h.cd <= 0) saddleVolley(w, h);
  if (h.riding && w.flags.has("rallyDinos") && tribe.roleOf(h) === "guard" && h.cd <= 0) {
    const target = w.dinoById(h.targetId) ?? w.rivals.byId(h.targetId);
    const wp = tribe.weaponFor(w, h);
    if (target && wp && !wp.melee && (target.kind === "dino" ? tribe.hostile(w, target) : w.rivals.hostile(w, target))
      && Math.hypot(target.x - h.x, target.y - h.y) <= wp.range) tribe.shoot(w, h, target, wp, 0.05);
  }
  switch (h.state) {
    case "hunt": {
      // stalking prey… or walking over to a carcass
      const it = w.itemById(h.targetId);
      if (it && it.kind === "meat") {
        h.tx = it.x;
        h.ty = it.y;
        if (moveHuman(w, h, dt)) {
          it.draggedBy = h.id;
          it.claimed = h.id;
          say(h, "Heave!");
          go(h, "haul", w.camp.pileX - 30, w.camp.pileY + 16);
        }
        return true;
      }
      const d = w.dinoById(h.targetId) ?? w.dragons.byId(h.targetId) ?? w.rivals.byId(h.targetId);
      const wp = tribe.weaponFor(w, h);
      if (!d || !wp || h.stateT > 40) {
        if (h.order?.kind === "hunt" && !d) h.order = null;
        go(h, "idle", h.x, h.y);
        return true;
      }
      // re-aim the path every so often while the prey moves
      if (Math.hypot(h.tx - d.x, h.ty - d.y) > 48) {
        h.tx = d.x;
        h.ty = d.y;
      }
      moveHuman(w, h, dt);
      const reach = wp.melee ? wp.range + (d.kind === "dino" ? sizeOf(d) * 0.35 : 30) : wp.range * 0.8;
      if (Math.hypot(d.x - h.x, d.y - h.y) < reach) go(h, "aim", h.x, h.y);
      return true;
    }
    case "aim": {
      const d = w.dinoById(h.targetId) ?? w.dragons.byId(h.targetId) ?? w.rivals.byId(h.targetId);
      const wp = tribe.weaponFor(w, h);
      h.vx = h.vy = 0;
      if (!d) {
        if (h.order?.kind === "hunt") h.order = null;
        go(h, "idle", h.x, h.y);
        h.think = 0;
        return true;
      }
      h.dir = d.x > h.x ? 1 : -1;
      const high = h.level === 1;
      const tower = high && w.nav.isTower(Math.floor(h.y / TILE) * MAP_W + Math.floor(h.x / TILE));
      const size = d.kind === "dino" ? sizeOf(d) : d.kind === "brute" ? 34 : 60;
      const range = wp?.melee ? wp.range + size * 0.4 : (wp?.range ?? 90) + (high ? (tower ? 140 : 60) : 0);
      const dist = Math.hypot(d.x - h.x, d.y - h.y);
      if (dist > range * 1.15 || h.stateT > 20 || (d.kind === "dragon" && (d.z > 280 || wp?.melee))) {
        go(h, "idle", h.x, h.y);
        h.think = 0;
        return true;
      }
      if (wp && h.cd <= 0) tribe.shoot(w, h, d, wp, high ? (tower ? 0.2 : 0.1) : 0);
      // ranged fighters keep their distance from things that bite (unless safe up on the wall)
      if (((d.kind === "dino" && sp(d.species).diet !== "herbivore") || d.kind === "brute") && !wp?.melee && dist < 45 && !high) {
        const a = Math.atan2(h.y - d.y, h.x - d.x);
        go(h, "flee", h.x + Math.cos(a) * 160, h.y + Math.sin(a) * 120);
      }
      // badly hurt fighters fall back
      if (h.hp < 0.3 && !high) {
        const a = Math.atan2(h.y - d.y, h.x - d.x);
        say(h, "Falling back!");
        go(h, "flee", h.x + Math.cos(a) * 220, h.y + Math.sin(a) * 160);
      }
      return true;
    }
    case "haul": {
      const it = w.items.find((i) => i.draggedBy === h.id);
      if (!it) {
        go(h, "idle", h.x, h.y);
        return true;
      }
      // dragging is slow work
      const arrived = moveHuman(w, h, dt * 0.55);
      const a = Math.atan2(it.y - h.y, it.x - h.x);
      const gap = 18 + Math.min(20, it.amount * 5);
      it.x = h.x + Math.cos(a) * gap;
      it.y = h.y + Math.sin(a) * gap;
      it.t = 0;
      if (w.rng() < dt * 3) w.particles.spawn(P.Dust, it.x, it.y, { vz: 6, size: 5, max: 0.6, color: "rgba(170,150,110,0.45)" });
      if (arrived) {
        const n = Math.max(1, Math.round(it.amount * 2));
        w.camp.stock.meat += n;
        w.removeItem(it);
        say(h, `Meat! (+${n})`);
        w.sfx("thud", h.x, h.y, 0.6);
        go(h, "idle", h.x, h.y);
      }
      return true;
    }
    case "cook": {
      const s = w.camp.stock;
      const fire = w.campfires.find((f) => f.lit);
      if (!fire || (s.meat <= 0 && s.fish <= 0)) {
        go(h, "idle", h.x, h.y);
        return true;
      }
      if (w.rng() < dt * 4) w.particles.spawn(P.Smoke, fire.x + (w.rng() - 0.5) * 10, fire.y - 6, { z: 10, vz: 24, size: 6, max: 1.4, color: "rgba(200,190,180,0.45)" });
      if (w.rng() < dt * 1.2) w.sfx("sizzle", fire.x, fire.y, 0.5);
      if (h.stateT > 5) {
        if (s.meat > 0) {
          s.meat--;
          s.cooked += 3;
          say(h, "Roasted! 🍖");
          if (!w.flags.has("feast")) {
            w.flags.add("feast");
            w.discover("feast", fire.x, fire.y);
            w.toast("🍗", "A roast dino feast! Cooked food feeds more people.", fire.x, fire.y, FACTS.cooked);
          }
        } else {
          s.fish--;
          s.cooked += 1;
          say(h, "Grilled fish!");
        }
        h.stateT = 0;
      }
      return true;
    }
    case "farm": {
      const f = tribe.farms.find((f) => f.id === h.targetId);
      if (!f) {
        go(h, "idle", h.x, h.y);
        return true;
      }
      if (w.rng() < dt * 3) w.particles.spawn(P.Crumb, f.x + (w.rng() - 0.5) * 30, f.y, { z: 4, vz: 30, vx: (w.rng() - 0.5) * 30, g: 140, size: 2, max: 0.5, color: "#7a5a3a" });
      if (h.stateT > 2.5 && f.crop === "grape") {
        tendVines(w, h, f);
        go(h, "idle", h.x, h.y);
        return true;
      }
      if (h.stateT > 2.5) {
        const berry = berryCropVariant(f.crop ?? "wheat") >= 0;
        const seedStock = berry ? "berries" : "grass";
        if (!f.planted && w.camp.stock[seedStock] > 0) {
          w.camp.stock[seedStock]--;
          f.planted = true;
          f.growth = 0;
          say(h, "Grow, grow!");
        } else if (f.planted && f.growth >= 1) {
          f.planted = berry;
          f.growth = 0;
          const crop = f.crop ?? "wheat";
          if (berry) w.camp.stock.berries += 5;
          else if (crop === "flower") w.camp.stock.berries += 2;
          else w.camp.stock.crop += 4;
          say(h, berry ? "Ripe berries! +5" : crop === "flower" ? "Flowers! +berries" : `${crop === "barley" ? "Barley" : "Wheat"}! +4`);
          w.discover("harvest", f.x, f.y);
        }
        go(h, "idle", h.x, h.y);
      }
      return true;
    }
    case "guard":
      if (h.stateT > 3) h.think = 0;
      return true;
    case "repair": {
      if (buildAct(w, h, dt)) return true;
      const wl = tribe.walls.find((x) => x.id === h.targetId);
      if (!wl || wl.built < 1) {
        go(h, "idle", h.x, h.y);
        return true;
      }
      wl.hp = Math.min(wallMaxHp(wl), wl.hp + dt * 40);
      if (w.rng() < dt * 3) w.sfx("knock", h.x, h.y, 0.35);
      if (wl.hp >= wallMaxHp(wl)) go(h, "idle", h.x, h.y);
      return true;
    }
  }
  return false;
}

/** When each builder ran out of things to build (not saved). */
const builderIdle = new WeakMap<Human, number>();
/** Seconds with nothing left to build before a builder goes back to Auto. */
const BUILDER_DONE_AFTER = 6;

/**
 * A builder with no build job left (every site built; only ones waiting on research remain) goes back to
 * Auto once they are free (not on an order or a task), so they help wherever the
 * tribe needs them. A site that's only short of materials still counts as work: they keep fetching.
 */
function builderDone(w: World, h: Human, work: boolean): boolean {
  if (h.order || h.taskId || h.child) return false;
  if (work) {
    builderIdle.delete(h);
    return false;
  }
  const since = builderIdle.get(h);
  if (since === undefined) {
    builderIdle.set(h, w.elapsed);
    return false;
  }
  if (w.elapsed - since < BUILDER_DONE_AFTER) return false;
  builderIdle.delete(h);
  h.role = "auto";
  h.think = 0;
  say(h, "All built! Back to Auto.");
  if (!w.flags.has("buildersToAuto")) {
    w.flags.add("buildersToAuto");
    w.toast("🔨", "Everything is built, so the builders went back to ✨ Auto. They pick up building again whenever a new job is placed.", h.x, h.y);
  }
  return false;
}

/* ======================================================================= */
/*  Raider brain (called from the dino AI)                                 */
/* ======================================================================= */

export function thinkRaider(w: World, d: Dino) {
  const tribe = w.tribe;
  if (!tribe.raid || tribe.raid.phase !== "attack") return;
  if (d.health < 0.3) {
    retreat(w, d);
    return;
  }
  if (d.state === "attackWall" || d.state === "tussle" || d.state === "knocked") return;
  // somebody tasty nearby?
  let prey: Human | null = null;
  let bd = 300;
  for (const h of w.humans) {
    if (h.state === "hide" || h.state === "sleep" || h.state === "tossed" || h.level === 1 || h.stranger) continue;
    if (h.state === "down" && w.tribe.danger === "calm") continue;
    const dist = Math.hypot(h.x - d.x, h.y - d.y);
    if (dist < bd) {
      bd = dist;
      prey = h;
    }
  }
  if (prey) {
    d.targetId = prey.id;
    setState(d, "chase", prey.x, prey.y);
    if (w.rng() < 0.3) w.sfx(sp(d.species).sound.kind, d.x, d.y, 0.8, sp(d.species).sound.pitch);
    return;
  }
  // nobody outside: raid the stockpile
  const c = w.camp;
  if (Math.hypot(d.x - c.pileX, d.y - c.pileY) < 60) {
    let ate = false;
    const wrapped = w.colony.kits.has("storageWraps") || w.civ.has("granary") || hasVault(w.mine);
    for (const r of ["cooked", "meat", "fish", "crop", "berries"] as Resource[]) {
      if (c.stock[r] > 0) {
        if (!wrapped || w.rng() < 0.4) c.stock[r] = Math.max(0, c.stock[r] - (wrapped ? 1 : 2));
        ate = true;
        break;
      }
    }
    if (ate) {
      emote(d, "😋", 1.5);
      w.sfx("chomp", d.x, d.y, 0.7);
      if (!w.flags.has("pileRaid")) {
        w.flags.add("pileRaid");
        w.toast("😠", "The raiders are eating our food! Guards, defend the camp!", d.x, d.y);
      }
      d.hunger = Math.max(0, d.hunger - 0.2);
      if (d.hunger < 0.1) retreat(w, d);
    } else retreat(w, d);
    return;
  }
  setState(d, "raid", c.pileX + (w.rng() - 0.5) * 40, c.pileY);
}

/** Per-frame raider states. Returns true if handled. */
export function actRaider(w: World, d: Dino, dt: number): boolean {
  const tribe = w.tribe;
  if (d.state === "raid") {
    // a wall between us and the camp? bash it (raiders don't politely walk around)
    const a = Math.atan2(d.ty - d.y, d.tx - d.x);
    // no way round (or the path leads into a wall): smash through
    let blocked = d.stuckT > 0.7 || (d.pathI === -1 && d.stateT > 1.5);
    for (const step of [18, 36, 54]) {
      if (blocked) break;
      blocked = !d.path && tribe.blocks(Math.floor((d.x + Math.cos(a) * step) / TILE), Math.floor((d.y + Math.sin(a) * step) / TILE));
    }
    if (blocked) {
      const wl = wallAhead(w, d);
      if (wl) {
        d.targetId = wl.id;
        setState(d, "attackWall", d.x, d.y);
        d.stuckT = 0;
      }
    }
    return true;
  }
  if (d.state === "attackWall") {
    const wl = tribe.walls.find((x) => x.id === d.targetId);
    if (!wl || wl.hp <= 0 || wl.built < 1 || (wl.part === "gate" && wl.open && w.nav.ok(navClassOf(d), wl.ty * MAP_W + wl.tx))) {
      setState(d, "raid", w.camp.pileX, w.camp.pileY);
      d.pathKey = 0;
      return true;
    }
    const dps = (6 + sizeOf(d) * 0.15) * (1 + d.tier * 0.5);
    wl.hp -= dps * dt;
    if (wl.part === "gate" && !w.flags.has("gateBash")) {
      w.flags.add("gateBash");
      w.toast("🚪", `The ${sp(d.species).nick} is trying to break down the gate!`, wl.tx * TILE, wl.ty * TILE);
    }
    d.dir = wl.tx * TILE + 16 > d.x ? 1 : -1;
    if (w.rng() < dt * 4) {
      w.particles.spawn(P.Crumb, wl.tx * TILE + 16, wl.ty * TILE + 10, { z: 16, vz: 50, vx: (w.rng() - 0.5) * 60, g: 160, size: 3, max: 0.6, color: wl.kind === "palisade" ? "#8a6238" : "#8f8a82" });
      w.sfx("thud", d.x, d.y, 0.6);
    }
    if (wl.hp <= 0) {
      tribe.collapse(w, wl);
      w.shake(4, 0.4);
      if (tribe.raid && !tribe.raid.breached) {
        tribe.raid.breached = true;
        w.toast("💥", "They smashed through the wall! Builders will need to fix it.", wl.tx * TILE, wl.ty * TILE);
      }
      setState(d, "raid", w.camp.pileX, w.camp.pileY);
    }
    return true;
  }
  return false;
}

function wallAhead(w: World, d: Dino) {
  const tribe = w.tribe;
  const a = Math.atan2(d.ty - d.y, d.tx - d.x);
  let best: Wall | null = null;
  let bd = 90;
  for (const wl of tribe.walls) {
    // (an open gate is no way in for a big raider either: nav.ts sealed classes. It bashes it like the rest)
    if (wl.built < 1 || wl.hp <= 0 || (wl.part === "gate" && wl.open && w.nav.ok(navClassOf(d), wl.ty * MAP_W + wl.tx))) continue;
    const x = wl.tx * TILE + 16;
    // gates are the weak spot: raiders go for them
    const dist = Math.hypot(x - d.x, wl.ty * TILE + 16 - d.y) - (wl.part === "gate" ? 30 : 0);
    const y = wl.ty * TILE + 16;
    if (dist > bd) continue;
    // roughly in the direction we want to go
    const da = Math.abs(((Math.atan2(y - d.y, x - d.x) - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (da < 1.4) {
      bd = dist;
      best = wl;
    }
  }
  return best;
}

export { isFood };
