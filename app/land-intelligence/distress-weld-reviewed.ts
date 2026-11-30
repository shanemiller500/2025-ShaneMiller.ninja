import type { ImportRow } from "./distress-adapters";

// Five individually reviewed court-hosted factual summaries, not a provider feed or PDF republication.
// Same limited facts/public-access assessment as Boulder; see DISTRESSED_PROPERTY_PHASE5.md.
// No county-hosted report content, party names, default allegations or inferred outcomes are served.
export const WELD_FACTS_OBSERVED_AT = "2026-11-30T00:16:24.000Z";
export const WELD_REVIEWED_FACTS: ImportRow[] = [
  {
    case_id: "26CV31293", county: "Weld", kind: "proceeding", status: "notice", notice_match: "published_apn",
    address: "494 PONY EXPRESS TRAIL, AULT", parcel_id: "070711462018", account: "R8971773", published_on: "2026-11-02", response_deadline: "2026-12-02", original_loan_amount: "398620",
    source_url: "https://www.coloradojudicial.gov/sites/default/files/2026-11/26cv31293%20494%20PONY%20EXPRESS%20TRAIL,%20AULT,%20CO%2080610.pdf",
    evidence: "Court-hosted notice pages 1-3: APN, address, original note amount, issue/response dates and trustee reference 26-0468. Court case reference comes from the official posting filename; body case field is blank. Legal description: lot 18, block 3, sixth replat of Conestoga first filing. No auction or current outcome verified. Geometry and notice status are checked separately.",
  },
  {
    case_id: "26CV31272", county: "Weld", kind: "proceeding", status: "notice", notice_match: "published_apn",
    address: "423 N 3RD STREET, LA SALLE", parcel_id: "096131404005", account: "R4050986", published_on: "2026-10-27", response_deadline: "2026-11-25", original_loan_amount: "525000",
    source_url: "https://www.coloradojudicial.gov/sites/default/files/2026-10/26cv31272%20423%20N%203RD%20STREET,%20LA%20SALLE,%20CO%2080645.pdf",
    evidence: "Court-hosted notice pages 1-3: APN, address, original instrument amount, issue/response dates and trustee reference 26-0485. Court number is the official posting filename reference; body case field is blank. Legal: lot 3, block 14, replat of part of block 14, McCutcheons second addition. Elapsed response deadline does not establish authorization, sale or resolution. Notice status and service geometry are checked separately.",
  },
  {
    case_id: "26CV31271", county: "Weld", kind: "proceeding", status: "notice", notice_match: "published_apn",
    address: "905 LONGVIEW DR, FORT LUPTON", parcel_id: "130932315006", account: "R5324686", published_on: "2026-10-27", response_deadline: "2026-11-25", original_loan_amount: "417302",
    source_url: "https://www.coloradojudicial.gov/sites/default/files/2026-10/26cv31271%20905%20LONGVIEW%20DR,%20FORT%20LUPTON,%20CO%2080621.pdf",
    evidence: "Court-hosted notice pages 1-3: APN, address, original note amount, issue/response dates and trustee reference 26-0461. Court number is the official posting filename reference; body case field is blank. Legal covers east 40 feet of lot 2 and west 40 feet of lot 3, block 1, Lancaster North third filing; two lot portions are not assumed to be two parcels. No auction or current outcome verified. Geometry and notice status are checked separately.",
  },
  {
    case_id: "26CV31305", county: "Weld", kind: "proceeding", status: "notice", notice_match: "reviewed_legal",
    address: "375 E KIPP AVE, KEENESBURG", parcel_id: "130526106002", account: "R0091688", published_on: "2026-11-05", response_deadline: "2026-11-30", original_loan_amount: "163500",
    source_url: "https://www.coloradojudicial.gov/sites/default/files/2026-11/26cv31305%20375%20E.%20Kipp%20Ave,%20Keenesburg,%20CO%2080643.pdf",
    evidence: "Court-hosted notice pages 1-2: signed date, response deadline, address and original note amount. Court number is the official posting filename reference; body case field is blank. Legal: lot 2, Gingerich subdivision. Notice has no APN. Independently reviewed OIT parcel detail co:2832745 links the address and lot 2, Gingerich subdivision to APN 130526106002/account R0091688. Address points only located candidates; legal description established the crosswalk. No sale date or current outcome verified.",
  },
  {
    case_id: "26CV31260", county: "Weld", kind: "proceeding", status: "notice", notice_match: "reviewed_legal",
    address: "215 10TH ST, GREELEY", parcel_id: "096105419008", account: "R2846886", published_on: "2026-10-26", response_deadline: "2026-11-19", original_loan_amount: "184167",
    source_url: "https://www.coloradojudicial.gov/sites/default/files/2026-10/26cv31260%20%20215%2010th%20St,%20Greeley,%20CO%2080631.pdf",
    evidence: "Court-hosted notice pages 1-2: signed date, response deadline, address and original note amount. Court number is the official posting filename reference; body case field is blank. Legal: west half of west half of southeast quarter of block 127 in Greeley. Notice has no APN. Independently reviewed OIT parcel detail co:2721064 agrees on address and W2W2SE4 block 127, linking APN 096105419008/account R2846886. No auction date or current outcome verified.",
  },
];
