/* ------------------------------------------------------------------ */
/*  Headlines: the big moments, lifted out of the everyday chatter.    */
/*                                                                     */
/*  Most messages go quietly into the 🔔 list. A headline is the same  */
/*  message marked `major`: it shows as a banner over the game even    */
/*  with pop-ups switched off, sits under "Big events" in the list,    */
/*  and (when it has a place) has a 📍 to fly the camera there.        */
/*                                                                     */
/*  The same headline twice in a row (a siege that keeps announcing    */
/*  itself) drops back to an ordinary message for a little while.      */
/* ------------------------------------------------------------------ */
import type { World } from "./world";

/** Seconds before the same headline (by key) can be a banner again. */
export const HEADLINE_GAP = 25;

const lastAt = new WeakMap<World, Map<string, number>>();

/**
 * A big-event message. Returns true if it went out as a headline (false: it was a repeat inside
 * HEADLINE_GAP, so it went out as an ordinary message instead).
 */
export function headline(w: World, icon: string, text: string, x?: number, y?: number, fact?: string, key = text): boolean {
  let seen = lastAt.get(w);
  if (!seen) lastAt.set(w, (seen = new Map()));
  const at = seen.get(key);
  if (at !== undefined && w.elapsed - at < HEADLINE_GAP) {
    w.events.push({ type: "toast", icon, text, x, y, fact });
    return false;
  }
  seen.set(key, w.elapsed);
  if (seen.size > 64) {
    const old: string[] = [];
    seen.forEach((t, k) => {
      if (w.elapsed - t > HEADLINE_GAP) old.push(k);
    });
    for (const k of old) seen.delete(k);
  }
  w.events.push({ type: "toast", icon, text, x, y, fact, major: true });
  return true;
}
