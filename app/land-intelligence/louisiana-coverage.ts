// Louisiana statewide coverage registry (Phase L3): 13 research dimensions for each of the 64 parishes, derived from
// the parcel, source and distress registries plus the 2026-11-29/30 source audits. Machine-readable (exported to
// docs/land-intelligence/louisiana-coverage.json by louisiana-coverage-export.mjs) and shown in the app.
// Statewide support means a user can research any Louisiana location (site reports); it does not mean every parish
// publishes complete parcel records. Pure and client-safe; production status only (preview flags do not change it).
import { LA_PARCEL_SOURCES, LA_PARISHES, type LaParish } from "./louisiana-parishes";
import { LA_DISTRESS_SOURCES } from "./louisiana-distress";
import { LA_SOURCES } from "./louisiana-sources";

export type LaCoverageStatus = "available" | "partial" | "permission_pending" | "source_unavailable" | "not_published" | "not_integrated";
export const LA_COVERAGE_STATUS_LABELS: Record<LaCoverageStatus, string> = {
  available: "Available", partial: "Partial coverage", permission_pending: "Permission pending", source_unavailable: "Source unavailable", not_published: "Not published", not_integrated: "Not yet integrated",
};
export const LA_COVERAGE_DIMENSIONS = {
  parcels: "Parcel boundaries", parcelRights: "Parcel reuse permission", assessment: "Property assessment", footprints: "Building footprints", permits: "Building permits", zoning: "Zoning",
  taxSales: "Tax sales", foreclosures: "Foreclosures", distressed: "Distressed properties", environmental: "Environmental intelligence", engineering: "Engineering intelligence", market: "Market intelligence", siteReport: "Site report",
} as const;
export type LaCoverageDimension = keyof typeof LA_COVERAGE_DIMENSIONS;
export type LaCoverageCell = { status: LaCoverageStatus; note: string };
export type LaParishCoverage = { fips: string; parish: string } & Record<LaCoverageDimension, LaCoverageCell>;
export const LA_COVERAGE_CHECKED = "2026-11-30";

const cell = (status: LaCoverageStatus, note: string): LaCoverageCell => ({ status, note });
const PARCEL_STATUS: Record<LaParish["coverage"], LaCoverageStatus> = { source: "available", restricted: "source_unavailable", failed: "source_unavailable", unverified: "not_integrated", copy_only: "not_published", none: "not_published" };

/** Parish-specific findings from the Phase L3 audit (2026-11-30) that the registries do not hold. */
const L3_NOTES: Record<string, Partial<Record<LaCoverageDimension, LaCoverageCell>>> = {
  "22055": {
    zoning: cell("permission_pending", "LCG Unified Development Code zoning (1,012 polygons) from LCG's own server; no licence stated. Integrated for local preview only."),
    distressed: cell("not_published", "Only 2017 hackathon copies of Lafayette adjudicated property were found; they are not used."),
  },
  "22017": {
    zoning: cell("permission_pending", "Shreveport-Caddo MPC official zoning by parcel (110,614 records); no licence stated. Integrated for local preview only."),
    distressed: cell("permission_pending", "City of Shreveport adjudicated property (5,838 parcels); no licence stated. Integrated for local preview only. The Caddo assessor view is served through a credential proxy and is not used."),
  },
  "22015": { distressed: cell("permission_pending", "Bossier City adjudicated property (157 parcels, edited 2026-11-30); no licence stated. Integrated for local preview only.") },
  "22073": { distressed: cell("permission_pending", "City of Monroe city-owned (748) and adjudicated (270, 2020 list) property; no licence stated and last edited 2021. Integrated for local preview only, labelled historical.") },
  "22069": { distressed: cell("not_integrated", "A 2022 parish-wide adjudicated property layer exists (no licence, four years old); not integrated.") },
  "22003": { distressed: cell("not_published", "Only a consultant's 2023 copy of adjudicated properties exists; consultant copies are not used.") },
  "22103": { zoning: cell("not_published", "Only consultants' zoning copies were found (AECOM, DesireLine, CSRS); they are not used.") },
};

function distressCell(fips: string): LaCoverageCell {
  const sources = LA_DISTRESS_SOURCES.filter((s) => s.fips === fips);
  const cleared = sources.filter((s) => LA_SOURCES[s.rights].status === "cleared"), pending = sources.filter((s) => LA_SOURCES[s.rights].status === "pending");
  if (cleared.length) return cell("available", `${cleared.map((s) => `${s.label} (${s.records.toLocaleString("en-US")})`).join("; ")}${pending.length ? `. Pending: ${pending.map((s) => s.label).join("; ")}` : ""}.`);
  if (pending.length) return cell("permission_pending", `${pending.map((s) => s.label).join("; ")}: no licence stated; local preview only.`);
  return cell("not_published", "No government distressed-property map data found (catalogue and portal search, 2026-11-30). Official portals are linked in the report.");
}

export function laParishCoverage(parish: LaParish): LaParishCoverage {
  const source = LA_PARCEL_SOURCES.find((s) => s.fips === parish.fips);
  const cleared = source?.rights.status === "cleared", unlicensed = source?.rights.status === "unlicensed";
  const parcels = source ? cleared ? cell("available", `${source.source} (${source.records.toLocaleString("en-US")} parcels).`)
      : unlicensed ? cell("available", `${source.source} (${source.records.toLocaleString("en-US")} parcels), shown without a stated reuse licence (site owner's decision, 2026-11-30); labelled in the app.`)
      : cell("permission_pending", `${source.source} publishes parcels without a stated licence; local preview only.`)
    : cell(PARCEL_STATUS[parish.coverage], parish.note || "No public parcel service found.");
  const parcelRights = source ? cleared ? cell("available", source.rights.basis)
      : cell("permission_pending", unlicensed ? "No licence stated by the publisher; data is shown, labelled, while a permission request is prepared." : "Permission request drafted, not sent.")
    : cell(parcels.status === "source_unavailable" ? "source_unavailable" : "not_published", "No reusable parish parcel source to clear.");
  const publishesValues = !!source && !!(source.map.assessed || source.map.market || source.map.taxable);
  const ebr = parish.fips === "22033", orleans = parish.fips === "22071", tangipahoa = parish.fips === "22105";
  const row: LaParishCoverage = {
    fips: parish.fips, parish: parish.name, parcels, parcelRights,
    assessment: ebr ? cell("available", "EBR tax roll by year (assessed and fair market value), Public Domain.") : tangipahoa ? cell("partial", "TanGIS parcel facts are shown; the values, sales and tax-sale layer awaits confirmation.")
      : source && unlicensed ? publishesValues ? cell("available", "Assessed values from the parish parcel layer, shown without a stated licence (labelled).") : cell("not_published", "The parish parcel layer carries no values; the assessor's own search site is the source.")
      : source ? cell("permission_pending", "Assessment fields come with the parish parcel layer, which awaits permission.") : cell("not_published", "No reusable assessment data published as a service; the assessor's own search site is the source."),
    footprints: ebr ? cell("available", "EBR footprints with year built, floors, height and elevations.") : orleans ? cell("available", "New Orleans footprints (CC0); characteristics come with permits.")
      : cell("partial", "FEMA/ORNL USA Structures footprints statewide (no characteristics). USACE NSI structure attributes await permission."),
    permits: ebr ? cell("available", "EBR building permits (Public Domain, daily).") : orleans ? cell("available", "New Orleans permits (CC0, daily), in parcel and site reports.")
      : cell("not_published", "No open building-permit dataset found for this parish (2026-11-30)."),
    zoning: ebr ? cell("available", "EBR zoning polygons and Planning Commission property information (Public Domain).") : orleans ? cell("available", "New Orleans zoning districts (CC0).")
      : cell("not_published", "No government zoning map service found (2026-11-30)."),
    taxSales: cell("not_published", "Tax sales (tax lien certificate sales since 2026) are run by the parish tax collector and are not published as open map data. Official portals are linked."),
    foreclosures: cell("not_published", orleans ? "Sheriff's sales are not open map data; a 2018 city lien-foreclosure table has no licence and is stale, so it is not used." : "Sheriff's sales are not published as open map data. Official portals are linked."),
    distressed: distressCell(parish.fips),
    environmental: cell("available", "Wetlands, EPA cleanups, critical habitat, watershed, FEMA National Risk Index and tract flood-insurance claims statewide. FEMA flood zones could not be verified from the test network; SONRIS, CPRA and LDWF layers await permission."),
    engineering: cell("available", "LDOTD roads and bridges, BTS rail, USACE levees and leveed areas, NOAA NGS survey marks and USGS elevation statewide. SONRIS wells and CPRA subsidence await permission."),
    market: cell("available", "Parish listing statistics (Realtor.com, Zillow ZHVI) and 2025 HMDA home-purchase lending; Zillow rent index where published (28 parishes). Aggregates, never a property valuation."),
    siteReport: cell("available", "Any location: engineering, environmental, distress, zoning where published and parish market context. No parcel attributes."),
  };
  return { ...row, ...(L3_NOTES[parish.fips] ?? {}) };
}

export const LA_COVERAGE: LaParishCoverage[] = LA_PARISHES.map(laParishCoverage);
export const laCoverageFor = (fips: string) => LA_COVERAGE.find((row) => row.fips === fips) ?? null;
export function laCoverageTotals() {
  const totals = {} as Record<LaCoverageDimension, Record<LaCoverageStatus, number>>;
  for (const dimension of Object.keys(LA_COVERAGE_DIMENSIONS) as LaCoverageDimension[]) {
    totals[dimension] = Object.fromEntries(Object.keys(LA_COVERAGE_STATUS_LABELS).map((status) => [status, 0])) as Record<LaCoverageStatus, number>;
    for (const row of LA_COVERAGE) totals[dimension][row[dimension].status]++;
  }
  return totals;
}
