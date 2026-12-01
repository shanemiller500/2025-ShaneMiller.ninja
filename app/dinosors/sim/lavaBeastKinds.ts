/* ------------------------------------------------------------------ */
/*  Which animals are the lava lands' own (lavaBeasts.ts): fire and    */
/*  lava can't hurt them, they wade through it, and the Lava Monsters  */
/*  leave them be. (A file of its own, with no imports, so the core    */
/*  movement + hazard code can ask without an import cycle.)           */
/* ------------------------------------------------------------------ */
import type { Dino, SpeciesId } from "./types";

/** The lava lands' made-up beasts (the lava snake is one of them too: riverBeasts.ts). */
export const LAVA_BEAST_LIST: readonly SpeciesId[] = ["magmaRex", "cinderhorn", "emberwing", "clinkerback", "magmaWyrm"];
export const LAVA_BEASTS = new Set<SpeciesId>([...LAVA_BEAST_LIST, "lavaSnake"]);
export const isLavaBeast = (d: Pick<Dino, "species">) => LAVA_BEASTS.has(d.species);
