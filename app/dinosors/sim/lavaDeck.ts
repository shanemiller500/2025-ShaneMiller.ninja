/* ------------------------------------------------------------------ */
/*  The Lava Monsters' bridge decks, for the nav (nav.ts).             */
/*  lavaRoads.ts keeps this up to date; it lives on its own (no        */
/*  imports) so the nav doesn't pull the whole Lava Monster sim in.    */
/* ------------------------------------------------------------------ */
const decks = new WeakMap<object, { v: number; tiles: number[] }>();

/** A key that changes whenever a deck step is finished or a bridge falls. */
export const lavaDeckKey = (w: object) => decks.get(w)?.v ?? 0;
/** The finished deck tiles of every standing lava bridge: dry ground over the water, for everyone. */
export const lavaDeckTiles = (w: object): readonly number[] => decks.get(w)?.tiles ?? [];
/** (lavaRoads.ts) */
export function setLavaDeck(w: object, v: number, tiles: number[]) {
  decks.set(w, { v, tiles });
}
