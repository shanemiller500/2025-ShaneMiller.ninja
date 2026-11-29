// Official county and city record pages for a parcel's jurisdiction: links only, nothing is read from them, so they
// stay available while the publishers' data is withheld (source-rights-guard.ts). URLs checked 2026-11-28.
import type { OfficialLink } from "./source-rights-guard";

const COUNTY_LINKS: Record<string, OfficialLink[]> = {
  "colorado|el paso": [
    { label: "El Paso County Assessor: property search and data", url: "https://assessor.elpasoco.com/" },
    { label: "El Paso County Treasurer: tax bills", url: "https://treasurer.elpasoco.com/" },
    { label: "El Paso County Clerk and Recorder: recorded documents", url: "https://clerkandrecorder.elpasoco.com/" },
    { label: "Pikes Peak Regional Building Department: permits and floodplain", url: "https://www.pprbd.org/" },
    { label: "El Paso County development applications (EDARP)", url: "https://epcdevplanreview.com/" },
    { label: "El Paso County Planning and Community Development", url: "https://planningdevelopment.elpasoco.com/" },
    { label: "City of Colorado Springs Planning (inside city limits)", url: "https://coloradosprings.gov/planning" },
  ],
};

export function officialRecordLinks(state: string, county: string): OfficialLink[] {
  return COUNTY_LINKS[`${state.trim().toLowerCase()}|${county.trim().toLowerCase().replace(/\s+county$/, "")}`] ?? [];
}
