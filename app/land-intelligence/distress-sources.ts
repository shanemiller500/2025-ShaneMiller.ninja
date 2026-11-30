import type { DistressSource } from "./distress";

// Approval ledger. Flags cannot grant rights. Provider feeds remain separate from the local factual corpus.
const definitions = [
  ["boulder-reviewed-facts", "Boulder", "Boulder manually reviewed public-notice facts", "https://www.coloradojudicial.gov/courts/trial-courts/boulder-county/legal-postings"],
  ["weld-reviewed-facts", "Weld", "Weld manually reviewed court-notice facts", "https://www.coloradojudicial.gov/courts/trial-courts/weld-county/legal-postings"],
  ["dolores-reviewed-facts", "Dolores", "Dolores manually reviewed court-notice facts", "https://www.coloradojudicial.gov/node/16402"],
  ["montezuma-reviewed-facts", "Montezuma", "Montezuma manually reviewed court-notice facts", "https://www.coloradojudicial.gov/node/15615"],
  ["gsa-reviewed-facts", "Denver", "GSA manually reviewed Denver sale-announcement facts", "https://www.gsa.gov/about-gsa/newsroom/news-releases/gsa-selling-historic-denver-five-points-garages-saving-taxpayer-dollars-07312026"],
  ["boulder-court", "Boulder", "Boulder court notices", "https://www.coloradojudicial.gov/courts/trial-courts/boulder-county/legal-postings"],
  ["boulder-trustee", "Boulder", "Boulder foreclosure reports", "https://bouldercounty.gov/property-and-land/public-trustee/foreclosure/reports/"],
  ["boulder-tax", "Boulder", "Boulder tax liens and deed auctions", "https://bouldercounty.gov/property-and-land/treasurer/taxes/treasurers-deeds/"],
  ["larimer-deed", "Larimer", "Larimer deed auctions", "https://www.larimer.gov/treasurer/thirdparty/liens/deed"],
  ["weld-trustee", "Weld", "Weld foreclosure publications", "https://www.weld.gov/Government/Departments/Treasurer-Public-Trustee/Public-Trustee/Foreclosure-Reports"],
  ["adams-tax", "Adams", "Adams tax publications", "https://adamscountyco.gov/our-county/elected-officials/treasurer-public-trustee/treasurer-division/tax-lien-sale/"],
  ["jefferson-tax", "Jefferson", "Jefferson delinquent taxes", "https://www.jeffco.us/2442/List-of-Delinquent-Properties"],
  ["broomfield-tax", "Broomfield", "Broomfield tax publications", "https://broomfield.org/814/Tax-Lien-Sale-Information"],
  ["gilpin-trustee", "Gilpin", "Gilpin foreclosure reports", "https://pt.gilpincounty.org/reports"],
  ["grand-tax", "Grand", "Grand tax publications", "https://www.co.grand.co.us/129/Tax-Liens"],
  ["clear-creek-tax", "Clear Creek", "Clear Creek annual tax-lien publication", "https://www.clearcreekcounty.us/548/2026-Tax-Lien-Sale"],
  ["lake-tax", "Lake", "Lake tax-lien publication and map", "https://www.lakecountyco.gov/362/Delinquent-Tax-Lien-Sale"],
  ["hud-reo", "Colorado", "HUD government-owned REO snapshot", "https://egis.hud.gov/arcgis/rest/services/cpdmaps/HudSfReo/MapServer/0"],
] as const;
type Clearance = Pick<DistressSource, "rightsUrl" | "reviewedOn" | "display" | "storage" | "manual" | "automated" | "localOnly" | "rightsBasis" | "kinds">;
// This limited factual corpus is distinct from the unresolved provider feeds below.
// No blanket notice/PDF license is asserted, and arbitrary uploads cannot extend its scope.
export const DISTRESS_CLEARANCES: Record<string, Clearance | undefined> = {
  "gsa-reviewed-facts": {
    rightsUrl: "https://www.gsa.gov/website-information/website-policies", reviewedOn: "2026-11-29",
    display: true, storage: true, manual: false, automated: false, localOnly: true, kinds: ["government"],
    rightsBasis: "GSA Reuse and copyright policy permits copying/distributing GSA-authored federal material, subject to third-party exceptions. Finite two-property factual summaries from the July 31 announcement only, linked and attributed. No photos, protected third-party material, arbitrary imports, bidding collection or automation. Existing development-only/public-release gate preserved.",
  },
  "dolores-reviewed-facts": {
    rightsUrl: "https://www.copyright.gov/help/faq/faq-protect.html", reviewedOn: "2026-11-29",
    display: true, storage: true, manual: false, automated: false, localOnly: true, kinds: ["proceeding"],
    rightsBasis: "Finite two-record court-hosted factual summaries only, assessed under the same facts/expression distinction and CJD 05-01 public-access basis as Phases 2/5. This is not a provider license. No notice prose/PDF republication, bulk CMS access, arbitrary imports or automated collection. Development review only; public release blocked.",
  },
  "montezuma-reviewed-facts": {
    rightsUrl: "https://www.copyright.gov/help/faq/faq-protect.html", reviewedOn: "2026-11-29",
    display: true, storage: true, manual: false, automated: false, localOnly: true, kinds: ["proceeding"],
    rightsBasis: "Finite one-record court-hosted factual summary only, assessed under the same facts/expression distinction and CJD 05-01 public-access basis as Phases 2/5. This is not a provider license. No notice prose/PDF republication, bulk CMS access, arbitrary imports or automated collection. Development review only; public release blocked.",
  },
  "weld-reviewed-facts": {
    rightsUrl: "https://www.copyright.gov/help/faq/faq-protect.html", reviewedOn: "2026-11-29",
    display: true, storage: true, manual: false, automated: false, localOnly: true, kinds: ["proceeding"],
    rightsBasis: "Finite five-record court-hosted factual summaries only, assessed under the facts/expression distinction and CJD 05-01 sections 2.00/4.20; same narrow local-review scope as Boulder. No provider license, county report reuse, PDF/full-text republication, bulk CMS access, arbitrary imports or automated collection. Public release remains blocked.",
  },
  "boulder-reviewed-facts": {
    rightsUrl: "https://www.copyright.gov/help/faq/faq-protect.html", reviewedOn: "2026-11-29",
    display: true, storage: true, manual: false, automated: false, localOnly: true,
    kinds: ["proceeding", "tax_deed", "tax_lien"],
    rightsBasis: "Finite manually reviewed factual summaries only; U.S. Copyright Office facts distinction and CJD 05-01 sections 2.00/4.20 public access. No provider license, full-text reuse, bulk CMS access or automated notice refresh. Local Phase 2 review only; public release remains blocked.",
  },
};
// These findings describe access/reuse gaps; they do not grant capabilities or activate providers.
const SOURCE_LIMITATIONS: Record<string, string> = {
  "larimer-deed": "Disabled: county terms restrict commercial reuse; written scope clearance needed. December 9 notice remains current-status unverified despite an exact parcel join.",
  "weld-trustee": "Disabled: county terms restrict using/modifying site information; report reuse needs clearance. Court-hosted facts are a separate finite source, not this provider feed.",
  "jefferson-tax": "Disabled: official XLSX is published but not parsed in this environment; GIS CC BY terms do not establish treasurer-report reuse rights.",
  "adams-tax": "Disabled: dated lien PDF is readable; storage/display/automation rights and account-to-parcel mapping remain unresolved.",
  "broomfield-tax": "Disabled: complete HTML publication has 53 entries; one conflicting APN is excluded from technical matching. County reserves rights; intended bulk reuse/current status remain unresolved. Total due is not tax principal or payoff.",
  "clear-creek-tax": "Disabled: complete four-page PDF has 403 entries, 402 numeric parcel references and 400 distinct APNs. County reserves rights; bulk display/storage/import/automation are not cleared. Some entries concern partial/mineral interests; dated totals are not current payoff or purchase price.",
  "lake-tax": "Disabled: complete 26-page PDF has 348 entries/accounts and no published APN column. Publication years conflict with sale instructions; county reserves rights. Map reuse, crosswalks, current status and bulk ingestion remain unresolved.",
  "hud-reo": "Disabled: official HUD web publication policy establishes a general public-domain basis for HUD-created material, subject to third-party exceptions. Colorado row retrieval, matching, freshness and automation scope remain unverified; no snapshot or provider collection enabled.",
  "gilpin-trustee": "Disabled: public catalog recovered, but sampled pre-sale report is November 2025 and post-sale catalog January 2016. Reuse and current coverage remain unresolved.",
  "grand-tax": "Disabled: official historical tax list is readable; account-to-parcel matching, current status and intended reuse remain unresolved.",
};
export function distressSources(env: Record<string, string | undefined> = process.env): DistressSource[] {
  return definitions.map(([id, county, label, url]) => {
    const flag = `LAND_DISTRESS_${id.replace(/-/g, "_").toUpperCase()}_ENABLED`;
    // To clear a source, record its approved rights evidence and capabilities here AFTER user approval.
    // HUD has a reuse basis, but successful bounded Colorado delivery/matching is still outstanding.
    const clearance = DISTRESS_CLEARANCES[id];
    const approved = !!clearance?.rightsUrl && !!clearance.reviewedOn;
    const localReview = clearance?.localOnly === true;
    const requested = localReview ? env.NODE_ENV === "development" && env[flag] !== "false" : env[flag] === "true";
    const enabled = approved && !!clearance?.display && requested && (!localReview || env.NODE_ENV === "development");
    return { id, county, label, url, flag, rights: approved ? "approved" : "pending", rightsUrl: "", reviewedOn: "2026-11-29", display: false, storage: false, manual: false, automated: false, ...clearance, enabled,
      reason: enabled ? localReview ? "Local review of a finite factual corpus; provider feeds and public release are disabled." : "Source clearance and feature flag recorded." : approved ? localReview ? "Reviewed facts are available only in local development; public release is blocked." : "Reuse clearance recorded; activation flag is off." : SOURCE_LIMITATIONS[id] || (env[flag] === "true" ? "Flag requested, but source clearance is unresolved; no data served." : "Source disabled pending access and intended-reuse clearance.") };
  });
}
export function canServeDistress(source: DistressSource | undefined) {
  return !!source && source.enabled && source.rights === "approved" && source.display && !!source.rightsUrl && !!source.reviewedOn;
}
export function canImportDistress(source: DistressSource | undefined) {
  return canServeDistress(source) && !!source?.manual && !!source.storage;
}
