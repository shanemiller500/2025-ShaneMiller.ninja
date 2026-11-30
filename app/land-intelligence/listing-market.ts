// County listing-market statistics (Realtor.com Economic Research inventory, Zillow ZHVI/ZORI) and outbound "is it
// listed?" links. Client-safe types and pure helpers; the server loader is in market-data.ts and the importer is
// listing-market-import.mjs. Nothing here is an individual listing: no free source may legally supply MLS listings
// (docs/land-intelligence/COLORADO_REAL_ESTATE_DATA_AUDIT.md §1), so the panel links to public listing searches instead.
import type { OfficialLink } from "./source-rights-guard";

export type RealtorCounty = {
  fips: string; name: string; month: string; medianList: number | null; medianListYoY: number | null; active: number | null; activeYoY: number | null;
  newListings: number | null; pending: number | null; pendingRatio: number | null; priceReduced: number | null; reducedShare: number | null;
  dom: number | null; domYoY: number | null; medianSqft: number | null; pricePerSqft: number | null; flagged: boolean;
};
export type IndexSummary = { month: string; value: number; oneYear: number | null; fiveYear: number | null };
export type ListingCounty = {
  name: string; realtor?: RealtorCounty;
  /** [month, active listings, median list price, median days on market], oldest first. */
  realtorTrend?: [string, number | null, number | null, number | null][];
  zhvi?: IndexSummary & { series: [string, number][] }; zori?: IndexSummary | null;
};
export type ListingBundle = { builtAt: string; state: string; sources: Record<"realtor" | "zhvi" | "zori", { url: string; month: string; modified: string; counties: number }>; counties: Record<string, ListingCounty> };
/** What the market route returns: one county without the long value series. */
export type ListingMarket = {
  fips: string; name: string; realtor: RealtorCounty | null; trend: NonNullable<ListingCounty["realtorTrend"]>; zhvi: IndexSummary | null; zori: IndexSummary | null;
  sources: ListingBundle["sources"]; builtAt: string;
};

export const REALTOR_ATTRIBUTION = "Listing statistics: Realtor.com® Economic Research (realtor.com/research/data).";
export const ZILLOW_ATTRIBUTION = "Home value and rent indexes: Zillow Research, Zillow Home Value Index (ZHVI) and Zillow Observed Rent Index (ZORI).";
export const REALTOR_DATA_URL = "https://www.realtor.com/research/data/";
export const ZILLOW_DATA_URL = "https://www.zillow.com/research/data/";

export function listingMarketFor(bundle: ListingBundle | null, fips: string): ListingMarket | null {
  const county = bundle?.counties[fips];
  if (!bundle || !county) return null;
  const { series: _series, ...zhvi } = county.zhvi ?? { series: [] };
  return { fips, name: county.name, realtor: county.realtor ?? null, trend: county.realtorTrend ?? [], zhvi: county.zhvi ? zhvi as IndexSummary : null, zori: county.zori ?? null, sources: bundle.sources, builtAt: bundle.builtAt };
}

/** Months of inventory is not published; the pending ratio (pending ÷ active) is, so the panel reports that instead. */
export function marketTone(realtor: RealtorCounty | null) {
  if (!realtor || realtor.dom == null) return "";
  const cuts = realtor.reducedShare ?? 0;
  if (realtor.dom >= 90 || cuts >= 0.3) return "slow: homes take longer to sell and many have had price cuts";
  if (realtor.dom < 45 && cuts < 0.15) return "fast: homes sell quickly with few price cuts";
  return "balanced";
}

const plus = (value: number | null) => value == null ? "" : `${value >= 0 ? "+" : "−"}${Math.abs(value * 100).toFixed(1)}%`;
/** One-line summary for the section status chip. */
/** "Adams County"; Louisiana (state FIPS 22) county equivalents are parishes: "East Baton Rouge Parish". */
export const marketAreaName = (market: Pick<ListingMarket, "name"> & { fips?: string }) => `${market.name} ${String(market.fips ?? "").startsWith("22") ? "Parish" : "County"}`;

export function listingStatus(market: ListingMarket | null) {
  const r = market?.realtor;
  if (!market || !r) return "";
  return [marketAreaName(market), r.active != null ? `${r.active.toLocaleString()} active listings` : "", r.dom != null ? `${r.dom} days on market` : ""].filter(Boolean).join(" · ");
}
export const yoy = plus;

// ---------------------------------------------------------------------------------------------------------------------
// Outbound links. Plain links to public search pages: nothing is fetched, framed or copied from them.

/** Searches for the parcel's own address (Zillow) and its ZIP (Realtor.com, Redfin), plus HUD-owned homes. */
export function listingSearchLinks(address: string, city: string, zip: string, stateCode = "CO"): OfficialLink[] {
  const place = [address, city, stateCode, zip].map((part) => part.trim()).filter(Boolean).join(" ");
  const links: OfficialLink[] = [];
  if (address.trim()) links.push({ label: `Zillow: search this address`, url: `https://www.zillow.com/homes/${encodeURIComponent(place.replace(/\s+/g, "-"))}_rb/` });
  if (/^\d{5}$/.test(zip)) {
    links.push({ label: `Realtor.com: homes for sale in ${zip}`, url: `https://www.realtor.com/realestateandhomes-search/${zip}` });
    links.push({ label: `Redfin: homes for sale in ${zip}`, url: `https://www.redfin.com/zipcode/${zip}` });
  }
  links.push({ label: "HUD Home Store: HUD-owned homes for sale", url: "https://www.hudhomestore.gov/" });
  return links;
}

/** Foreclosure (Public Trustee) and tax lien sale (Treasurer) pages, checked to load on 2026-11-29. */
const DISTRESS_LINKS: Record<string, OfficialLink[]> = {
  adams: [{ label: "Adams County Public Trustee: foreclosure listings and sales", url: "https://adamscountyco.gov/our-county/elected-officials/treasurer-public-trustee/public-trustee-division" }],
  boulder: [
    { label: "Boulder County Public Trustee: foreclosure sales", url: "https://bouldercounty.gov/property-and-land/public-trustee/foreclosure/sale" },
    { label: "Boulder County Treasurer: tax lien sale", url: "https://bouldercounty.gov/property-and-land/treasurer/taxes/tax-lien-sale/frequently-asked-questions/" },
  ],
  broomfield: [{ label: "Broomfield Public Trustee: foreclosure information", url: "https://broomfield.org/805/Foreclosure-Information" }],
  "el paso": [{ label: "El Paso County Treasurer: tax lien sale", url: "https://treasurer.elpasoco.com/?p=3143" }],
  garfield: [{ label: "Garfield County Treasurer: tax lien sale", url: "https://www.garfieldcountyco.gov/treasurer/?p=95" }],
  jefferson: [
    { label: "Jefferson County Public Trustee: search foreclosures", url: "https://www.jeffco.us/2343/Search-Foreclosures" },
    { label: "Jefferson County Treasurer: tax lien sale list", url: "https://www.jeffco.us/2432/Pre-Sale-Procedures" },
  ],
  weld: [{ label: "Weld County Treasurer: tax lien sale", url: "https://www.weld.gov/Government/Departments/Treasurer-Public-Trustee/Treasurer/Tax-Lien-Sale-Information" }],
};
// Colorado county pages only: county names repeat across states (Jefferson, Lincoln and Washington are also Louisiana parishes).
export const distressLinks = (county: string, state = "Colorado") => state === "Colorado" ? DISTRESS_LINKS[county.trim().toLowerCase().replace(/\s+county$/, "")] ?? [] : [];
