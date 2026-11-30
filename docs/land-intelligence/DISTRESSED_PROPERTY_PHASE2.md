# Boulder Distressed Property Intelligence: Phase 2

**Historical phase snapshot.** Current coverage, permissions, validation and release limits are consolidated in [DISTRESSED_PROPERTY_FINAL_AUDIT.md](DISTRESSED_PROPERTY_FINAL_AUDIT.md).

**Historical Phase 2 report.** The approved UI follow-up is recorded in [DISTRESSED_PROPERTY_PHASE3.md](./DISTRESSED_PROPERTY_PHASE3.md). Source restrictions remain in force.

Verified November 29, 2026 (America/Denver). Application: `/land-intelligence`.

**Delivered locally: eight actual factual observations from seven official notices, associated with seven live parcel geometries and the existing property-detail API.** Six are foreclosure-related Rule 120 proceedings; two are historical tax/deed events. **Zero confirmed upcoming auctions.** This is a finite reviewed corpus, not a complete or continuously verified county feed. Public deployment and Phase 3 remain stopped.

## Phase 1 audit and reuse

The Phase 1 baseline's 27 focused tests passed before changes. A dedicated delinquency category distinguishes unpaid-tax publications from auctioned tax-lien investments; no current delinquency records are fabricated. Existing map/filter/list/calendar/inspector components, record model, permission registry, import parser, county header adapters and caches were retained.

| Finding in Phase 1 | Phase 2 change |
| --- | --- |
| Source registry had no served records | Added one finite, development-only factual corpus; original 11 provider feeds remain disabled |
| Parcel lookup worked on selection but did not enrich map records | Added a county-agnostic enrichment step: bounded two-worker joins (50 distinct parcel identities per reviewed batch), one lookup per distinct county/APN, existing five-minute parcel cache and exact geometry validator |
| Notice association and current geometry matching could be confused | Separate notice-association basis, geometry-check timestamp/source, and case-status verification |
| Missing parcel references could propagate unrelated updates | A blank parcel cannot imply case-wide scope; explicit `case_wide=true` is required for supported whole-case closures |
| Same-effective-time auction conflicts ignored time of day | Conflicting published times now also remain unverified |
| Original loan amounts had no safe bid/balance distinction | Added original-principal field and explicit labels; never copied into bid/tax/current-balance fields |
| Browser check assumed zero records | Updated it for actual API records, exact condominium search, real inspector selection and desktop/mobile/touch checks; added attachment to an explicitly supplied authorized CDP browser |

No second map, list, calendar, inspector, import subsystem or county-data database was built.

## Real records and matching

All eight observations use publication/document dates and original official links. Current status was not inferred from court deadlines. No owner/borrower names, allegations, notice prose, photographs or PDF files are republished.

| Case / certificate | Address / APN | Document date | Published event | Published original principal |
| --- | --- | --- | --- | --- |
| [26CV31012](https://www.coloradojudicial.gov/sites/default/files/2026-11/2026CV31012%20-%201624%20Adkinson%20Avenue,%20Longmont,%20CO%2080501.pdf) | 1624 Adkinson Ave / 120528430007 | 2026-11-04 | Response due Dec 2; trustee reference 26-28820 | $571,500 |
| [2026CV31040](https://www.coloradojudicial.gov/sites/default/files/2026-11/2026CV31040%20-%201850%20Folsom%20St%20402,%20Boulder,%20CO%2080302.pdf) | 1850 Folsom St **402** / 146329305027 | 2026-11-12 | Response due Dec 9; trustee reference 26-28819 | $448,722 |
| [26CV31088](https://www.coloradojudicial.gov/sites/default/files/2026-11/2026CV31088%20-%204876%20Valkyrie%20Drive,%20Boulder,%20Colorado%2080301.pdf) | 4876 Valkyrie Dr / 146309006005 | 2026-11-24 | Response due Dec 18, 09:00 Mountain | $1,130,500 |
| [2026CV31056](https://www.coloradojudicial.gov/sites/default/files/2026-11/26CV31056%20-%20%205154%20Buckingham%20Rd.%20Condominium%204J,%20Boulder,%20CO%2080301.pdf) | 5154 Buckingham Rd, condominium **4J** / 146312231004 | 2026-11-16 | Response due Dec 9, 08:30 Mountain | $589,699.77 |
| [2026CV030866](https://www.coloradojudicial.gov/sites/default/files/2026-11/2026CV30866%20-%202544%20Cowley%20Dr,%20Lafayette,%20CO%2080026.pdf) | 2544 Cowley Dr / 146528324002 | 2026-11-11 | Response due Dec 16; retains case-number zero from document | $563,000 |
| [2026CV31045](https://www.coloradojudicial.gov/sites/default/files/2026-11/2026CV31045%20-%208451%20Peak%20to%20Peak%20Hwy%207,%20Allenspark,%20CO%2080510.pdf) | 8451 Peak to Peak Hwy 7 / 119702000029 | 2026-11-12 | Response due Dec 16 | $417,000 |
| [25-006](https://assets.bouldercounty.gov/wp-content/uploads/2026/05/tr-web-publication-notice-R0022066.pdf) | 152 High, Jamestown / 131919001031 | First publication 2026-05-13; issued May 8 | Historical July 9, 2026, 11:00 schedule for a certificate of option for treasurer's deed; outcome unknown | Not published |
| [17-0518](https://assets.bouldercounty.gov/wp-content/uploads/2026/05/tr-web-publication-notice-R0022066.pdf) | Same Jamestown parcel | 2026-05-13 retrospective publication | Explicitly reported tax-lien certificate sale Dec 1, 2017, for 2016 taxes; historical investment interest | Not published |

The six principal figures are original loan amounts, **not current debts, tax balances, minimum bids or sale prices**. Document issue/signature dates are used for court notices; first website posting times are unknown. Two rows from the Jamestown notice represent distinct events, not two properties.

Actual running-server verification completed **2026-11-29T22:36:25.509Z**:

| APN | Current service locator | Existing property-detail API | Notice association |
| --- | --- | --- | --- |
| 120528430007 | co:831761 | HTTP 200; exact identity | APN expressly in notice |
| 146329305027 | co:814838 | HTTP 200; unit 402 retained | Reviewed unit + development/legal crosswalk |
| 146309006005 | co:718102 | HTTP 200 | Reviewed street + lot/block/subdivision crosswalk |
| 131919001031 | co:730302 | HTTP 200 | Account + lot/block legal crosswalk |
| 146312231004 | co:851111 | HTTP 200 | Unit 4/building J, Fountain Greens II phase two, garage 27; service situs omits unit |
| 146528324002 | co:765144 | HTTP 200 | Address + lot 18, Blue Heron South filing 3 |
| 119702000029 | co:714882 | HTTP 200 | **Weaker reviewed address association**; full metes-and-bounds extent not reconciled |

All seven selected APNs returned one valid live service polygon. The first six notice associations have stronger APN/account/legal support; the seventh is explicitly labeled as address-based. A successful APN-to-service lookup is not a cadastral survey or proof of case status.

Crosswalk provenance remains the existing assessor snapshot `snapshot-2026-11-02T03-46-28-403Z`, county source date October 25. Only minimal association facts are used; the existing broader assessor publication gate was not changed.

Counts: **8 observations; 7 unique parcel references; 8 observations with service geometry; 6 unverified proceedings; 2 historical events; 0 confirmed upcoming auctions; 0 newly verified resolved proceedings; 0 current delinquency/payoff records.** The historical deed row does not establish a completed property sale. Court notices do not establish separately recorded NEDs.

## Narrow reuse basis and enforced boundary

The [U.S. Copyright Office](https://www.copyright.gov/help/faq/faq-protect.html) distinguishes factual information from protected expression. [Colorado CJD 05-01](https://www.coloradojudicial.gov/sites/default/files/2026-11/CJD%2005-01%20Amended%20Effective%20Nov.%209%202026%20A11Y%20WEB.pdf), sections 2.00 and 4.20, provides public access including commercial information users and website-published records. Section 4.40(a) concerns requests for CMS-derived data not already available under 4.20 or an existing report.

**Implementation assessment:** these support this limited, manually written factual-summary use. This is an inference about a narrow use, not a new provider permission letter or a blanket license for notices, website compilations or automated feeds. The county's open-catalog license was not extended to unrelated tax/trustee publications.

The distinct `boulder-reviewed-facts` registry entry:

- Serves only the finite in-code reviewed corpus, with the recorded rights basis and date.
- Is available only when `NODE_ENV=development`; `LAND_DISTRESS_BOULDER_REVIEWED_FACTS_ENABLED=false` disables it.
- Is blocked in production **even if its flag and every other source flag are true**.
- Allows neither arbitrary browser imports nor automated court/county fetching. A user-supplied CSV cannot enlarge this clearance.
- Does not read an operator-supplied JSON snapshot for this source.
- Republishes no notice PDF or full notice text. The original 11 provider sources remain unresolved/off.

The financial facts are source-attributed observations, not claims of present default or availability.

## Source access work and remaining coverage

| Official route | Phase 2 result | Remaining requirement |
| --- | --- | --- |
| [Court legal postings](https://www.coloradojudicial.gov/courts/trial-courts/boulder-county/legal-postings) | Six readable foreclosure-related notice PDFs reviewed and summarized; all associated with service parcels | Metropolitan Drive PDF still failed; no court CMS access or bulk feed sought; no current sale/resolution confirmation |
| [Trustee report catalog](https://bouldercountypt.org/GTSSearch/AllReports.aspx) | Canonical .aspx path again resolved to the public catalog; pre-sale, post-sale and continuance report links found | Each linked session-bearing report failed in the tool; report payloads/status rows and automation/reuse conditions unverified |
| [Tax-lien sale](https://bouldercounty.gov/property-and-land/treasurer/taxes/tax-lien-sale/) / [linked XLSX](https://assets.bouldercounty.gov/wp-content/uploads/2026/10/TR-tax-lien-web.xlsx) | Official download route remains identified; alternate research connector also tried | Workbook payload not acquired here; no current rows, balances, sale results or permissions invented; third-party row counts excluded |
| [Treasurer's deeds](https://bouldercounty.gov/property-and-land/treasurer/taxes/treasurers-deeds/) | Historical notice re-read; current table did not establish an upcoming property-specific auction | Obtain current notices/outcomes or an existing permitted export |
| [County open-data terms](https://bouldercounty.gov/government/open-data/terms-of-use/) | Catalog license rechecked; policy leaves release decisions with individual offices; “Additional Data” explicitly differs from Open Data | No blanket tax/trustee clearance inferred; assessor catalog item API still inaccessible through research tools |
| [Recorder guidance](https://bouldercounty.gov/records/recording/search-public-records/) | Existing free watermarked viewing route retained | No new recorded NED image, bulk export or systematic reuse clearance obtained |

No external messages or fee-bearing records requests were sent. Source-specific permission/export requests prepared in the audit remain available for a separately authorized contact. The remaining source limits are not represented as countywide absence of distressed properties.

The restricted shell still returns EACCES on external downloads. The existing authorized Next.js server reaches the permitted Colorado parcel service; the seven live joins demonstrate that execution-path distinction. No generic fetching proxy or restriction bypass was added.

## Refresh and reconciliation

The existing client reloads source availability and records every minute while in use. The server bundle cache lasts 60 seconds; exact parcel lookups reuse their existing five-minute cache and retain the **actual geometry-check timestamp**. Failed joins leave the published fact searchable with no invented map point.

Court/tax case-status refresh remains **manual and evidence-driven**, not automatic. Reopening a notice or refreshing geometry does not set `currentVerifiedAt`. New reviewed source observations must carry their actual source-effective date. The model preserves prior observations, handles supported postponement/cancellation/redemption/resolution states, quarantines contradictory dates/times, and requires explicit whole-case scope before applying a parcel-less closure across parcels. Disappearance from a list and an elapsed deadline never imply resolution.

This completes refresh that is supported by the permitted current service and manually reviewed corpus; an unattended current-auction feed remains blocked by the access/status/reuse gaps above.

## Tests, browser blocker and costs

- **237/237 Land Intelligence tests pass**, including **34 distress tests**. Added coverage checks real corpus counts/dates/classification, local-only/public-release gates, disabled provider flags, explicit case-wide scope, inconsistent auction times, enrichment deduplication, failed/mismatched lookups and separation of principal/geometry/case verification.
- Whole-repository `npx.cmd tsc --noEmit --pretty false`: passed.
- `check-distress-records.mjs`: passed against the running server, verifying all seven actual geometries and existing inspector property-detail responses.
- Browser smoke check: retried standard Chrome headless and software rendering. Still fails before app load with GPU subprocess exit -1073741790 (Windows access denied), then browser exit 2147483651. Phase 1 also reproduced it in Edge.
- No connected document/browser session was available, and conventional local CDP ports were not listening. The browser check can now attach to an explicitly supplied authorized CDP browser, creating/closing only its own tab. It covers desktop 1440×1000, mobile 390×844, touch events, actual record counts, condominium search, import gating, calendar and inspector navigation.
- **Desktop/mobile visual and interaction checks remain blocked and are not passed.** There is no browser screenshot or public-release signoff. Normal headless/software configurations were tried; browser security/sandbox restrictions were not disabled.
- No production build/deployment or Phase 3 work was performed.

Repeat:

```powershell
npx.cmd tsc --noEmit --pretty false
node --test tests/land-intelligence-*.test.cjs tests/land-intelligence-boulder.test.mjs
node scripts/land-intelligence/check-distress-records.mjs
node scripts/land-intelligence/check-distress-browser.mjs
```

For a browser already running in an authorized environment, set `LAND_BROWSER_CDP_URL` to its debugging HTTP origin and run the browser script. `LAND_BROWSER_URL` selects the existing app; `CHROME_PATH` selects an installed executable; `LAND_BROWSER_GRAPHICS=software` is an optional graphics configuration. No browser security disabling or paid service is required by the script.

**Costs incurred: $0. Recurring data subscriptions: $0. New purchased infrastructure or dependencies: none.** Existing hosting/compute and human review time are not measured and are not claimed to be free at scale.

Stop before Phase 3 or public deployment. Before a broader Boulder feed or public release, resolve current trustee/tax payload delivery and intended reuse, obtain actual lifecycle/status records and complete the blocked desktop/mobile browser checks.
