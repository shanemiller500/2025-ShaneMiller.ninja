/* ------------------------------------------------------------------ */
/*  Discovery: legends to hunt, finds to keep, places worth a mark.    */
/*                                                                     */
/*  Holds the legendary beasts (legends.ts) and the Trophy Hall's      */
/*  collection (museum.ts), saved together as one optional block: a    */
/*  save from before they existed loads with nothing found yet.        */
/*                                                                     */
/*  discoveryMarks() is what goes on the minimap (the engine draws it  */
/*  on the same map as everything else): a legend's rumour or tracks   */
/*  (a circle) or the legend itself, rare finds the tribe has spotted  */
/*  but not dug, caves looked into, where the peoples are at war, and  */
/*  the mysteries the finds point at.                                  */
/*                                                                     */
/*  The late game lives here too: the three mystery trails             */
/*  (mysteries.ts), the master sky watchers' lore (skyLore.ts), the     */
/*  Great Works (greatWorks.ts) and the Sky Stone (skyStone.ts).        */
/* ------------------------------------------------------------------ */
import { NODES } from "../data/colony";
import { EAST_CAVES } from "./terrain";
import { Legends, LEGEND_BY_ID, type LegendsSave } from "./legends";
import { Museum, type MuseumSave } from "./museum";
import { GreatWorks } from "./greatWorks";
import { Mysteries, type MysteriesSave } from "./mysteries";
import { SkyLore, type SkyLoreSave } from "./skyLore";
import { SkyStone, type SkyStoneSave } from "./skyStone";
import { iceSiege } from "./iceSiege";
import { kingdomSeat } from "./kingdomSeat";
import { atWar } from "./yetiClan";
import { MAP_W, TILE, type NodeKind, type ResNode } from "./types";
import type { World } from "./world";

export interface DiscoverySave {
  legends?: LegendsSave;
  museum?: MuseumSave;
  mysteries?: MysteriesSave;
  skyLore?: SkyLoreSave;
  skyStone?: SkyStoneSave;
}

export class Discovery {
  legends = new Legends();
  museum = new Museum();
  mysteries = new Mysteries();
  skyLore = new SkyLore();
  skyStone = new SkyStone();
  greatWorks = new GreatWorks();

  update(w: World, dt: number) {
    this.legends.update(w, dt);
    this.museum.update(w, dt);
    this.greatWorks.update(w, dt);
    this.skyLore.update(w, dt);
    this.mysteries.update(w, dt);
    this.skyStone.update(w, dt);
  }

  serialize(): DiscoverySave {
    return { legends: this.legends.serialize(), museum: this.museum.serialize(), mysteries: this.mysteries.serialize(), skyLore: this.skyLore.serialize(), skyStone: this.skyStone.serialize() };
  }
  /** After the world's dinos + buildings are loaded (World.deserialize). */
  load(w: World, s: DiscoverySave | undefined) {
    this.legends.load(s?.legends, w);
    this.museum.load(s?.museum);
    this.mysteries.load(s?.mysteries);
    this.skyLore.load(s?.skyLore);
    this.skyStone.load(s?.skyStone);
  }
}

/** A mark on the minimap. `r` (px) draws a circle (a rough area) instead of a spot. */
export interface MapMark {
  kind: "legend" | "find" | "cave" | "war" | "mystery";
  icon: string;
  label: string;
  x: number;
  y: number;
  r?: number;
  color?: string;
}

/** Rare finds worth a mark once spotted (the everyday stone, clay and wood aren't). */
const RARE_FINDS: Partial<Record<NodeKind, string>> = { diamond: "💎", meteorite: "☄️", crystal: "🔮", artifact: "🏺", fossil: "🦴" };
/** most marks of one kind of find */
export const FINDS_EACH = 4;

export function discoveryMarks(w: World): MapMark[] {
  const out: MapMark[] = [];
  // the legend: a rumour's wide circle, the tracks' smaller one, or the beast itself once seen
  const hunt = w.discovery.legends.hunt;
  if (hunt) {
    const def = LEGEND_BY_ID[hunt.id];
    const d = w.discovery.legends.beast(w);
    if (hunt.phase === "sighted" && d) out.push({ kind: "legend", icon: def.icon, label: `${def.name} (seen)`, x: d.x, y: d.y, color: "#facc15" });
    else out.push({ kind: "legend", icon: hunt.phase === "tracks" ? "🐾" : "📜", label: hunt.phase === "tracks" ? `${def.name}'s tracks` : `${def.name} is said to roam here`, x: hunt.cx, y: hunt.cy, r: hunt.r, color: hunt.phase === "tracks" ? "#fb923c" : "#fde68a" });
  }
  // rare finds spotted but not dug yet: the few nearest home of each kind (a late game's sky can drop meteorites everywhere)
  const finds = new Map<NodeKind, { n: ResNode; d: number }[]>();
  for (const n of w.colony.nodes) {
    if (!n.found || !RARE_FINDS[n.kind]) continue;
    let l = finds.get(n.kind);
    if (!l) finds.set(n.kind, (l = []));
    l.push({ n, d: Math.abs(n.x - w.camp.x) + Math.abs(n.y - w.camp.y) });
  }
  finds.forEach((l, kind) => {
    l.sort((a, b) => a.d - b.d);
    for (const { n } of l.slice(0, FINDS_EACH)) out.push({ kind: "find", icon: RARE_FINDS[kind]!, label: NODES[kind]?.name ?? kind, x: n.x, y: n.y });
  });
  // cave mouths someone has looked into
  EAST_CAVES.forEach((c, i) => {
    if (c.x < MAP_W && w.atlas.caves.has(i)) out.push({ kind: "cave", icon: "🕳️", label: c.kind === "desert" ? "A desert cave" : "A mountain cave", x: (c.x + 0.5) * TILE, y: (c.y + 0.5) * TILE });
  });
  // where the peoples are at war: the Yeti clan's war band, a Yeti siege of the Lava Kingdom
  let wx = 0;
  let wy = 0;
  let wn = 0;
  for (const d of w.dinos) {
    if (d.species !== "yeti" || d.health <= 0 || !atWar(w, d)) continue;
    wx += d.x;
    wy += d.y;
    wn++;
  }
  if (wn >= 2 && w.atlas.isSeen(wx / wn, wy / wn)) out.push({ kind: "war", icon: "⚔️", label: "The Yeti clan at war", x: wx / wn, y: wy / wn, color: "#f87171" });
  const siege = iceSiege(w);
  if (siege) {
    const s = kingdomSeat(w, siege.vi);
    if (w.atlas.isSeen(s.x, s.y)) out.push({ kind: "war", icon: "⚔️", label: "Yetis besiege the Lava Kingdom", x: s.x, y: s.y, color: "#f87171" });
  }
  // what the finds point at
  for (const t of w.discovery.museum.teasers) out.push({ kind: "mystery", icon: t.icon, label: t.name, x: t.x, y: t.y });
  // where each unsolved mystery trail leads now
  for (const m of w.discovery.mysteries.marks()) out.push({ kind: "mystery", icon: m.icon, label: m.label, x: m.x, y: m.y, color: "#c4b5fd" });
  // the line of falling stars (pointing on, past the last of them)
  const line = w.discovery.skyLore.line;
  if (line) out.push({ kind: "find", icon: "☄️", label: "Where the line of falling stars came down", x: line.x, y: line.y });
  return out;
}
