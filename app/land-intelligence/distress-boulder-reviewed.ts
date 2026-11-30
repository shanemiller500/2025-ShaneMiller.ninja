import type { ImportRow } from "./distress-adapters";

// Finite, manually checked factual summaries, not sample opportunities or copies of notice text.
// Basis and scope: docs/land-intelligence/DISTRESSED_PROPERTY_PHASE2.md.
// No parties' names, allegations, notice prose, photographs or PDF files are republished.
export const BOULDER_FACTS_OBSERVED_AT = "2026-11-29T22:34:15.000Z";
export const BOULDER_REVIEWED_FACTS: ImportRow[] = [
  {
    case_id: "26CV31012", notice_match: "published_apn", county: "Boulder", kind: "proceeding", status: "notice",
    address: "1624 ADKINSON AVE, LONGMONT", parcel_id: "120528430007", account: "R0104857",
    published_on: "2026-11-04", response_deadline: "2026-12-02", original_loan_amount: "571500",
    source_url: "https://www.coloradojudicial.gov/sites/default/files/2026-11/2026CV31012%20-%201624%20Adkinson%20Avenue,%20Longmont,%20CO%2080501.pdf",
    evidence: "Notice pages 1-3: filed Rule 120 motion, court case and trustee reference 26-28820; issue and response dates. Published tax-account field holds this APN. Original loan amount is not a bid or current balance. No sale date or current outcome verified.",
  },
  {
    case_id: "2026CV31040", notice_match: "reviewed_legal", county: "Boulder", kind: "proceeding", status: "notice",
    address: "1850 FOLSOM ST 402, BOULDER", parcel_id: "146329305027", account: "R0076385",
    published_on: "2026-11-12", response_deadline: "2026-12-09", original_loan_amount: "448722",
    source_url: "https://www.coloradojudicial.gov/sites/default/files/2026-11/2026CV31040%20-%201850%20Folsom%20St%20402,%20Boulder,%20CO%2080302.pdf",
    evidence: "Notice pages 1-3 and legal attachment: filed Rule 120 motion, trustee reference 26-28819; issue and response dates. APN reviewed against the existing dated assessor crosswalk using unit 402 and Horizon West legal description. No sale date or current outcome verified.",
  },
  {
    case_id: "26CV31088", notice_match: "reviewed_legal", county: "Boulder", kind: "proceeding", status: "notice",
    address: "4876 VALKYRIE DR, BOULDER", parcel_id: "146309006005", account: "R0029922",
    published_on: "2026-11-24", response_deadline: "2026-12-18", original_loan_amount: "1130500",
    source_url: "https://www.coloradojudicial.gov/sites/default/files/2026-11/2026CV31088%20-%204876%20Valkyrie%20Drive,%20Boulder,%20Colorado%2080301.pdf",
    evidence: "Notice pages 1-3: Rule 120 proceeding submitted November 24; response December 18 at 09:00 Mountain. APN reviewed against existing dated assessor crosswalk with lot 6, block 5, Valhalla. Submission date is used as the document date; first website posting time is unknown. No auction date or current outcome verified.",
  },
  {
    case_id: "2026CV31056", notice_match: "reviewed_legal", county: "Boulder", kind: "proceeding", status: "notice",
    address: "5154 BUCKINGHAM RD CONDOMINIUM 4J, BOULDER", parcel_id: "146312231004", account: "R0115493",
    published_on: "2026-11-16", response_deadline: "2026-12-09", original_loan_amount: "589699.77",
    source_url: "https://www.coloradojudicial.gov/sites/default/files/2026-11/26CV31056%20-%20%205154%20Buckingham%20Rd.%20Condominium%204J,%20Boulder,%20CO%2080301.pdf",
    evidence: "Notice pages 1-2: signed November 16; response December 9 at 08:30 Mountain. APN reviewed against dated assessor account using condominium unit 4, building J, Fountain Greens II phase two and garage 27. Current parcel service omits the unit in its address; the legal crosswalk preserves it. No auction date or current outcome verified.",
  },
  {
    case_id: "2026CV030866", notice_match: "reviewed_legal", county: "Boulder", kind: "proceeding", status: "notice",
    address: "2544 COWLEY DR, LAFAYETTE", parcel_id: "146528324002", account: "R0130142",
    published_on: "2026-11-11", response_deadline: "2026-12-16", original_loan_amount: "563000",
    source_url: "https://www.coloradojudicial.gov/sites/default/files/2026-11/2026CV30866%20-%202544%20Cowley%20Dr,%20Lafayette,%20CO%2080026.pdf",
    evidence: "Notice pages 1-3: document case number retains its leading zero; signed November 11; response December 16. APN reviewed against dated assessor account using exact address and lot 18, Blue Heron South filing 3. No auction date or current outcome verified.",
  },
  {
    case_id: "2026CV31045", notice_match: "reviewed_address", county: "Boulder", kind: "proceeding", status: "notice",
    address: "8451 PEAK TO PEAK HWY 7, ALLENSPARK", parcel_id: "119702000029", account: "R0058277",
    published_on: "2026-11-12", response_deadline: "2026-12-16", original_loan_amount: "417000",
    source_url: "https://www.coloradojudicial.gov/sites/default/files/2026-11/2026CV31045%20-%208451%20Peak%20to%20Peak%20Hwy%207,%20Allenspark,%20CO%2080510.pdf",
    evidence: "Notice pages 1-4: signed November 12; response December 16. APN crosswalk is a reviewed unique street-address match in the dated assessor snapshot, with section 2/township 3N/range 73 agreement. Full metes-and-bounds extent has not been independently reconciled; this is weaker than a notice-supplied APN. No auction date or current outcome verified.",
  },
  {
    case_id: "25-006", notice_match: "account_legal", county: "Boulder", kind: "tax_deed", status: "notice",
    address: "152 HIGH, JAMESTOWN", parcel_id: "131919001031", account: "R0022066",
    published_on: "2026-05-13", effective_at: "2026-05-08", auction_date: "2026-07-09", auction_time: "11:00",
    source_url: "https://assets.bouldercounty.gov/wp-content/uploads/2026/05/tr-web-publication-notice-R0022066.pdf",
    evidence: "Treasurer notice pages 1-2: deed application 25-006, certificate 17-0518; issued May 8 and first publication May 13. Published auction concerns a certificate of option for a treasurer's deed. Account and lots 37-39, block 11, Jamestown match the dated assessor crosswalk. Historical schedule; no completed deed, redemption or current outcome verified.",
  },
  {
    case_id: "17-0518", notice_match: "account_legal", county: "Boulder", kind: "tax_lien", status: "sold",
    address: "152 HIGH, JAMESTOWN", parcel_id: "131919001031", account: "R0022066",
    published_on: "2026-05-13", effective_at: "2017-12-01", auction_date: "2017-12-01",
    source_url: "https://assets.bouldercounty.gov/wp-content/uploads/2026/05/tr-web-publication-notice-R0022066.pdf",
    evidence: "Treasurer notice page 1 explicitly reports sale of tax-lien certificate 17-0518 on December 1, 2017 for tax year 2016. This is a retrospective historical lien-sale fact from a 2026 publication, not a property sale, current balance or available lien investment.",
  },
];
