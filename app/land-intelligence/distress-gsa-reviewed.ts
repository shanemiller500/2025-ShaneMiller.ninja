import type { ImportRow } from "./distress-adapters";

// Complete two-property set in the dated GSA announcement, manually reviewed.
// GSA-authored factual summaries only; no photos, prose, live bidding data or automated collection.
// Both current availability and the unmatched site's geometry remain unverified.
export const GSA_FACTS_OBSERVED_AT = "2026-11-30T01:13:45.000Z";
const publication = "https://www.gsa.gov/about-gsa/newsroom/news-releases/gsa-selling-historic-denver-five-points-garages-saving-taxpayer-dollars-07312026";
export const GSA_REVIEWED_FACTS: ImportRow[] = [
  {
    case_id: "7-G-CO-0714-AA", county: "Denver", kind: "government", status: "notice",
    address: "2106 CALIFORNIA ST, DENVER", published_on: "2026-07-31", notice_match: "unmatched",
    source_url: publication, auction_url: "https://realestatesales.gov/asset-details/?property_id=67",
    evidence: "Dated GSA sale announcement; linked federal page identifies this case. No safe parcel crosswalk established; street-interpolated geocoder location was rejected. Later page shows pending review and an old bidding reminder; neither proves a completed sale or current availability. No current bid is treated as a minimum bid or purchase price.",
  },
  {
    case_id: "Publication: 2101 Welton, 2026-07-31", county: "Denver", kind: "government", status: "notice",
    address: "2101 WELTON ST, DENVER", parcel_id: "0234229008000", published_on: "2026-07-31", notice_match: "reviewed_address",
    source_url: publication, auction_url: "https://realestatesales.gov/asset-details/?property_id=68",
    evidence: "Dated GSA sale announcement. Reference is a publication/address citation, not an official sale number. Unique OIT county/address match co:1152574, with federal ownership corroborated in the existing inspector. Full legal/IFB extent remains unverified. Published announcement requires a separate bid deposit for each offering; no amount or current availability is asserted.",
  },
];
