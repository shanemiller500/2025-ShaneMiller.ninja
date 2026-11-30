import type { ImportRow } from "./distress-adapters";

// Finite factual summaries reviewed individually, not an automated court or county feed.
// Same facts/expression assessment and development-only scope as Phases 2/5; see Phase 6 report.
// Names, allegations, notice prose and documents are not republished. Unknown outcomes stay unknown.
export const SOUTHWEST_FACTS_OBSERVED_AT = "2026-11-30T00:36:52.000Z";
export const DOLORES_REVIEWED_FACTS: ImportRow[] = [
  {
    case_id: "2026CV30002", county: "Dolores", kind: "proceeding", status: "notice",
    address: "7252 ROAD 8.7, DOVE CREEK", notice_match: "unmatched",
    published_on: "2026-01-08", response_deadline: "2026-04-06", original_loan_amount: "271232",
    source_url: "https://www.coloradojudicial.gov/sites/default/files/2026-01/2026CV30002%20Notice.pdf",
    evidence: "Court-hosted notice pages 1-2: filed January 8; court index identifies case 2026CV30002 (number blank in notice). Published legal concerns portions of sections 20 and 29, township 41N, range 18W. No APN supplied or safe complete parcel crosswalk established. April 13 hearing is not an auction. Response deadline elapsed; sale authorization and current outcome unverified.",
  },
  {
    case_id: "26CV30005", county: "Dolores", kind: "proceeding", status: "notice",
    address: "10199 ROAD C, DOVE CREEK", parcel_id: "480704300074", notice_match: "published_apn",
    published_on: "2026-03-31", response_deadline: "2026-04-27", original_loan_amount: "290000",
    source_url: "https://www.coloradojudicial.gov/sites/default/files/2026-04/26CV30005%20Notice%20of%20Response%20Deadline.pdf",
    evidence: "Notice pages 1-3: issued March 31; court filename/index supplies case (number blank in body), trustee 2026-01. Published APN and address match OIT record co:1162987, which explicitly carries lots 12 and 13; one mapped parcel, not two invented properties. Response deadline elapsed; no auction date, sale authorization or current outcome verified. Loan principal is not a bid or outstanding balance.",
  },
];
export const MONTEZUMA_REVIEWED_FACTS: ImportRow[] = [
  {
    case_id: "26CV30001", county: "Montezuma", kind: "proceeding", status: "notice",
    address: "1601 E EMPIRE ST, CORTEZ", parcel_id: "561125224001", account: "R012914", notice_match: "reviewed_legal",
    published_on: "2026-01-12", response_deadline: "2026-02-04", original_loan_amount: "247000",
    source_url: "https://www.coloradojudicial.gov/sites/default/files/2026-01/26CV30001%20Notice.pdf",
    evidence: "Notice pages 1-3: signed January 8, court filing January 12 used as document date; first website posting time unknown. Court index/filename supplies case. Notice has no APN. Independently reviewed OIT exact county/address record co:2357158 and existing inspector account R012914 agree on lot 1, Gleeson subdivision. Initial geocoder candidate was used only to locate a bounded search, not as a parcel match. Response deadline elapsed; sale authorization, auction date and current outcome unverified.",
  },
];
