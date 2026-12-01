// The state in view decides which state-specific layers, sections and links the map controls offer. Federal
// (nationwide) layers carry no `states` list and always show.

/** Two-letter codes of the states that have their own connected data somewhere in Land Intelligence. */
export type ViewState = string | null;

/** True when a layer (or panel item) applies to the state in view: federal items always; state items only in their states. */
export function appliesToState(item: object, state: ViewState) {
  const states = "states" in item ? item.states as readonly string[] | undefined : undefined;
  return !states || (!!state && states.includes(state));
}

/** Rough boxes used only until the boundary lookup answers (and if it fails), so the panel never waits on the network. */
const ROUGH: [string, [number, number, number, number]][] = [
  ["CO", [-109.06, 36.99, -102.04, 41.0]], ["UT", [-114.05, 37.0, -109.04, 42.0]], ["WA", [-124.8, 45.55, -116.92, 49.0]],
  ["WI", [-92.89, 42.49, -86.8, 47.08]], ["NC", [-84.32, 33.84, -75.46, 36.59]], ["FL", [-87.63, 24.4, -80.03, 31.0]], ["LA", [-94.04, 28.93, -88.82, 33.02]],
];
export function roughState([lng, lat]: [number, number]): ViewState {
  const hits = ROUGH.filter(([, [w, s, e, n]]) => lng >= w && lng <= e && lat >= s && lat <= n);
  return hits.length === 1 ? hits[0][0] : null;
}

const answers = new Map<string, ViewState>();
/** The state at a point (Census TIGERweb via /api/land-intelligence/state-at), cached per ~2 km cell for the session. */
export async function stateAt([lng, lat]: [number, number], signal?: AbortSignal): Promise<ViewState> {
  const key = `${lng.toFixed(2)},${lat.toFixed(2)}`;
  if (answers.has(key)) return answers.get(key)!;
  const response = await fetch(`/api/land-intelligence/state-at?lng=${lng.toFixed(4)}&lat=${lat.toFixed(4)}`, { signal });
  if (!response.ok) throw new Error("State lookup unavailable");
  const { state } = await response.json() as { state: ViewState };
  answers.set(key, state);
  return state;
}
