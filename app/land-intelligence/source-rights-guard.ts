// Publishers whose GIS data is "all rights reserved": nothing from them is read, stored or shown until they grant
// permission in writing and the deployment sets the publisher's approval flag. This guard covers every path that
// discovers services on its own (zoning lookup, county parcel record). Plain links to a publisher's own pages stay
// allowed; they republish nothing. Terms checked 2026-11-28 (docs/land-intelligence/COLORADO_SPRINGS_EXPANSION_PLAN.md).
// Pure and client-safe; `env` defaults to process.env on the server.

export type RestrictedPublisherId = "cos-gis" | "elpaso-gis";
export type OfficialLink = { label: string; url: string };
export type RestrictedPublisher = {
  id: RestrictedPublisherId;
  label: string;
  /** Environment variable that, set to "true", records written permission and lifts the guard. */
  flag: string;
  terms: string;
  officialLinks: OfficialLink[];
  hosts: RegExp[];
  /** ArcGIS Online organisations (services*.arcgis.com/<org>/…) owned by, or republishing, this publisher. */
  orgs: string[];
  /** Other paths on shared hosts (the assessor's record viewer). */
  paths?: { host: RegExp; path: RegExp }[];
};

export const RESTRICTED_PUBLISHERS: RestrictedPublisher[] = [
  {
    id: "cos-gis", label: "City of Colorado Springs and Colorado Springs Utilities GIS", flag: "LAND_COS_DATA_APPROVED",
    terms: "The City's GIS items state: “may not be reproduced, modified, distributed, published, used to prepare derivative works, publicly displayed or commercially exploited in any manner without the prior express written consent of the City of Colorado Springs and Colorado Springs Utilities.”",
    officialLinks: [{ label: "City of Colorado Springs Planning", url: "https://coloradosprings.gov/planning" }],
    hosts: [/(^|\.)coloradosprings\.gov$/i, /(^|\.)csu\.org$/i],
    orgs: ["V0JDguEsaeBdf94U"],
  },
  {
    id: "elpaso-gis", label: "El Paso County GIS and Assessor data", flag: "LAND_ELPASO_DATA_APPROVED",
    terms: "El Paso County's data states: “No part of this document or data contained hereon may be reproduced; used to prepare derivative products; or distributed without the specific written approval of the Board of County Commissioners.” The county website reserves all rights in its data compilations and downloads.",
    officialLinks: [
      { label: "El Paso County Planning and Community Development", url: "https://planningdevelopment.elpasoco.com/" },
      { label: "El Paso County Assessor", url: "https://assessor.elpasoco.com/" },
    ],
    hosts: [/(^|\.)elpasoco\.com$/i],
    // r1Gf4AJYRBIM0N25: El Paso County's ArcGIS Online organisation. 0plDVQODvYjBRQXP: PPACG, whose parcel layer is built
    // from the county assessors' files, so it carries the county's restriction.
    orgs: ["r1Gf4AJYRBIM0N25", "0plDVQODvYjBRQXP"],
    paths: [{ host: /^property\.spatialest\.com$/i, path: /^\/co\/elpaso\b/i }],
  },
];

const approved = (publisher: RestrictedPublisher, env: Record<string, string | undefined>) => env[publisher.flag] === "true";
const runtimeEnv = (): Record<string, string | undefined> => (typeof process !== "undefined" && process.env) ? process.env : {};

/** The publisher whose terms bar reading this URL, or null when it is not restricted (or permission is recorded). */
export function restrictedPublisher(rawUrl: string, env: Record<string, string | undefined> = runtimeEnv()): RestrictedPublisher | null {
  let url: URL;
  try { url = new URL(rawUrl); } catch { return null; }
  const host = url.hostname.toLowerCase();
  const org = /(^|\.)arcgis\.com$/.test(host) ? url.pathname.split("/").filter(Boolean)[0] ?? "" : "";
  for (const publisher of RESTRICTED_PUBLISHERS) {
    const hit = publisher.hosts.some((pattern) => pattern.test(host))
      || (org !== "" && publisher.orgs.includes(org))
      || (publisher.paths ?? []).some((item) => item.host.test(host) && item.path.test(url.pathname));
    if (hit) return approved(publisher, env) ? null : publisher;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Never used (decision D4, 2026-11-29; LOUISIANA_DATA_SOURCE_INVENTORY.md): token-restricted services, unauthorized
// consultant copies, test-account datasets and Regrid-derived data. Unlike restricted publishers there is no approval
// flag: these are copies or gated services, not a publisher's own open data. Checked in every state.

export type ExcludedSource = { id: string; reason: string; hosts?: RegExp[]; orgs?: string[] };
export const EXCLUDED_SOURCES: ExcludedSource[] = [
  { id: "la-assessor-vendor-token", reason: "Shared Louisiana assessor-vendor server that requires a login token (9 parishes)", hosts: [/^gissrv1\.romlc\.net$/i] },
  { id: "consultant-copies", reason: "Engineering consultants' copies of parish parcel layers (one org token-gated)", orgs: ["1fGAZVgZnPx4zcNH", "FqQ2BQIKVGpUWqAa", "LJwIycC0yIuqCBxq"] },
  { id: "test-account-copies", reason: "Parcel copies hosted by a test account (Plaquemines, Richland, St. Landry)", orgs: ["fe3XWHMASK948q2c"] },
  { id: "regrid-derived", reason: "Regrid-derived parcel data (licensed; not free to reuse)", hosts: [/(^|\.)regrid\.com$/i, /(^|\.)landgrid\.com$/i], orgs: ["Brg1qbmzmFn7JtpX", "KzeiCaQsMoeCfoCq"] },
  { id: "personal-joined-copies", reason: "Personal copies joined with voter or landowner lists", orgs: ["eR5n9maFLflJFdXU", "tuaF829zGxPzrij9"] },
];

/** The exclusion that bars this URL, or null. */
export function excludedSource(rawUrl: string): ExcludedSource | null {
  let url: URL;
  try { url = new URL(rawUrl); } catch { return null; }
  const host = url.hostname.toLowerCase();
  // services*.arcgis.com/<org>/… and tiles.arcgis.com/tiles/<org>/…
  const parts = url.pathname.split("/").filter(Boolean);
  const org = /(^|\.)arcgis\.com$/.test(host) ? (parts[0] === "tiles" ? parts[1] : parts[0]) ?? "" : "";
  return EXCLUDED_SOURCES.find((item) => (item.hosts ?? []).some((pattern) => pattern.test(host)) || (org !== "" && (item.orgs ?? []).includes(org))) ?? null;
}

/**
 * States where automatic ArcGIS Online catalog discovery (county parcel records, zoning) is off because the catalog's
 * results there are dominated by copies. Louisiana uses only its reviewed parish registry.
 */
export function catalogDiscoveryDisabled(state: string) {
  return /^(louisiana|la)$/i.test(state.trim());
}

/** Restricted publishers whose own data covers this jurisdiction (so a missing record reads "withheld", not "none"). */
export function restrictedPublishersFor(state: string, county: string, env: Record<string, string | undefined> = runtimeEnv()): RestrictedPublisher[] {
  const inElPaso = /^colorado$|^co$/i.test(state.trim()) && /^el paso( county)?$/i.test(county.trim());
  return inElPaso ? RESTRICTED_PUBLISHERS.filter((publisher) => !approved(publisher, env)) : [];
}

/**
 * True when a catalog item's own license text reserves rights against public display or redistribution, e.g. the
 * City of Fountain's zoning item: "may not be altered or shared publicly". Discovery skips such items everywhere, not
 * only in El Paso County. Disclaimers of accuracy or liability alone do not count.
 */
export function restrictiveLicense(text: string) {
  const plain = text.replace(/<[^>]+>/g, " ").replace(/&nbsp;|\s+/g, " ");
  return /all rights reserved|may not be (?:[a-z]+, )*(?:or )?(?:reproduced|altered|shared|distributed|published|publicly displayed|redistributed)|not (?:be )?(?:shared|redistributed|republished) publicly|without (?:the )?(?:prior )?(?:express |specific )?written (?:consent|approval|permission)|for (?:internal|official) use only|for use by (?:city|county|agency) employees/i.test(plain);
}
