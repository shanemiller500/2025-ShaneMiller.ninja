// Map key text for the parcel layer, per state in view: where the parcels come from and how their colours are set
// there. Only the state at the map centre is described; the key changes when the map moves into another state.
import { LA_LIVE_PARISHES } from "./louisiana-parishes";

export type ParcelKeyState = {
  name: string;
  /** The parcel layer shown in this state. */
  source: string;
  /** Where colours come from, in the order they are tried. */
  colours: string[];
  /** A short caution specific to this state (slow server, partial coverage). */
  note?: string;
};

const BUILDING = "Otherwise, the use of the largest mapped building on the parcel (FEMA/ORNL USA Structures)";

export const PARCEL_KEY: Record<string, ParcelKeyState> = {
  CO: { name: "Colorado", source: "Colorado statewide public parcels (county assessors)", colours: ["The county assessor's land use", "Boulder County: the assessor's account type", BUILDING], note: "El Paso County parcels publish no land use statewide, so many stay gray there." },
  UT: { name: "Utah", source: "Utah UGRC statewide parcels", colours: ["The county assessor's property class (UGRC county land records)", BUILDING], note: "The statewide layer itself publishes no land use or values." },
  WA: { name: "Washington", source: "Washington WaTech statewide parcels", colours: ["The Department of Revenue land-use code (e.g. 11 single family, 58 eating and drinking)", BUILDING] },
  FL: { name: "Florida", source: "Florida Department of Revenue statewide cadastral", colours: ["The DOR use code (e.g. 001 single family, 071 churches)", BUILDING], note: "Florida's state parcel server is slow at times; a view can take up to 40 seconds." },
  NC: { name: "North Carolina", source: "NC OneMap statewide parcels", colours: ["The county's land-use description (wording differs by county; Wake uses its land class)", BUILDING] },
  WI: { name: "Wisconsin", source: "Wisconsin statewide parcels (V12)", colours: ["The property tax class (1 residential, 2 commercial, 3 manufacturing, 4 agricultural, X exempt…)", BUILDING], note: "Wisconsin's state parcel server is slow at times; a view can take up to 40 seconds." },
  LA: { name: "Louisiana", source: `Parish parcel layers (${LA_LIVE_PARISHES.length} parishes connected; there is no statewide layer)`, colours: ["The parish's own land use, where published (Lafayette)", "East Baton Rouge: the Planning Commission's existing land use", BUILDING, "Last, zoning (what is allowed, not necessarily what is there)"], note: "Parishes without a connected layer show no parcels; open a parcel to see which source set its colour." },
};

/** Key text for the state in view, or null outside the connected states. */
export function parcelKeyFor(state: string | null) {
  return state ? PARCEL_KEY[state] ?? null : null;
}

export const PARCEL_KEY_OUTSIDE = `Parcels are connected in Colorado, Utah, Washington, Florida, North Carolina, Wisconsin and ${LA_LIVE_PARISHES.length} Louisiana parishes. Zoom in over one of them to see parcel boundaries and colours.`;
