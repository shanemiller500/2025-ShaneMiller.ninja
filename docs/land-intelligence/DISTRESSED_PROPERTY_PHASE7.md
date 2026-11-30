# Phase 7 - Advanced Property Intelligence and Release Readiness

Reviewed November 29, 2026, America/Denver. UTC artifact timestamps on November 30 still fall on November 29 locally.

**Implemented locally; public release is not approved or fully verified.** This is the final planned phase, not a claim of complete statewide data coverage. No public deployment, paid API, subscription, external communication or new infrastructure occurred.

## Results

| Measure | Final verified result |
| --- | ---: |
| Integrated dated observations | 18 |
| Counties with development-only factual records | 5 |
| Observations matched to service geometry | 16 |
| Distinct mapped parcels | 15 |
| List-only observations | 2 |
| Confirmed upcoming auctions | 0 |
| Current-status-unverified observations | 16 |
| Historical tax/deed observations | 2 |
| Enabled finite development sources | 5 |
| Disabled provider sources | 13 |
| Automated distress collection sources | 0 |
| County-publication entries counted in complete parsed files/pages | 804 |
| Technical county/APN queries in the full bulk check | 452 |
| Unique-geometry passes in that bulk check | 285 |
| Land Intelligence regression tests | 292 passed / 0 failed |

The 804 publication entries and 285 technical matches are **research-only**. They are not enabled opportunities, cleared legal interests, current delinquency findings or confirmed auctions. No source restriction was relaxed to increase counts.

[Final audit](DISTRESSED_PROPERTY_FINAL_AUDIT.md) is the consolidated source/coverage/release assessment. [All-64-county inventory](phase7-artifacts/county-inventory.json) and [publication review](phase7-artifacts/publication-review.json) preserve counts and scope separately.

## Audit and reuse across seven phases

Before Phase 7 edits, reviewed the six phase reports and the current record model, capability ledger, county adapters, exact parcel matching/enrichment, caches, refresh/reconciliation, monitoring, map/list/calendar, existing inspector, investment helpers and printable report.

| Phase | Cumulative outcome |
| --- | --- |
| 1 | Existing-map filter, case/property list, calendar, exact parcel selection and governed imports; unresolved sources off |
| 2 | Eight Boulder observations / seven parcel identities; narrow local factual scope and evidence reconciliation |
| 3 | Distinct category markers/outlines, clustering, shared filters, calendar modes and inspector evidence |
| 4 | Browser-local watchlists, immutable observations, change tracking and permission-gated refresh/backoff |
| 5 | Five Weld court notices integrated; regional research joins; county-provider restrictions retained |
| 6 | Three Dolores/Montezuma observations; all-64-county discovery inventory; parcel recovery safeguards; 16 observations / 14 parcels |
| 7 | Complete publication sizing and bulk APN checks; two GSA announcements; acquisition/sensitivity tools, discovery refinements and final release audit |

No second map, database, watchlist, inspector, scheduler or competing valuation model was created. County data still uses the existing adapter contract. The growing finite corpus lookup was consolidated into one table in the existing store; capability checks still run before any data is served.

## Actual records integrated

| County | Observations | Mapped parcels | New this phase |
| --- | ---: | ---: | --- |
| Boulder | 8 | 7 | Existing corpus retained; all seven parcel/inspector identities checked |
| Weld | 5 | 5 | Existing corpus retained |
| Dolores | 2 | 1 | Existing older proceedings retained, including one unmatched legal extent |
| Montezuma | 1 | 1 | Existing legal/address crosswalk retained |
| Denver | 2 | 1 | Complete two-property set in GSA's July 31 sale announcement |
| Other 59 counties | 0 | 0 | No active distress ingestion |

[GSA's dated announcement](https://www.gsa.gov/about-gsa/newsroom/news-releases/gsa-selling-historic-denver-five-points-garages-saving-taxpayer-dollars-07312026) identifies 2106 California Street and 2101 Welton Street. Welton matches unique APN **0234229008000**, locator **co:1152574**, with federal ownership corroborated through the existing inspector. The notice association remains explicitly address-based: full legal/IFB extent is not reconciled. California remains list-only; its street-interpolated geocoder result was rejected.

The GSA reference for Welton is explicitly a publication/address citation, not an invented official sale number. The evidence label now supports case, certificate or publication references. No auction date, asking price, minimum bid or sale outcome was inferred. A related page's current-bid display was not treated as a price or minimum bid.

The [GSA reuse policy](https://www.gsa.gov/website-information/website-policies) permits reuse of GSA-authored federal material subject to third-party exceptions. Only factual summaries, attribution and links were added. No photographs, third-party expression, bidding collection or automation. The application's existing development-only gate is preserved even for these federal facts.

## Complete county-publication review

### Clear Creek

All **2,612 parsed lines / four pages** were inspected for structural coverage: **403 distinct sale entries/accounts**, **403 totals**, **402 numeric APN references**, **400 distinct APNs**, one entry without an APN. All 400 available distinct APNs were queried through the existing permitted exact parcel resolver with two workers.

**233** returned a unique valid county/APN geometry. **135** were rejected for multiple matching parcel rows and **32** for invalid/incomplete responses. No ambiguous geometry was combined or selected, and no fractional/mineral interest was promoted to whole-property ownership. Two repeated APNs are not extra unique properties.

[Official publication](https://www.clearcreekcounty.us/DocumentCenter/View/7927/Clear-Creek-Tax-Lien-Sale-2026---PUBLISHED?bidId=), [rights notice](https://www.clearcreekcounty.us/Copyright), [bulk results](phase7-artifacts/bulk-parcel-validation.json). The county reserves rights; bulk display, retention, imports and automation remain uncleared. Published totals combine obligations and are not current payoff or property purchase prices. The advertised annual sale is past; unsold/current availability requires separate evidence.

### Lake

All **2,113 parsed lines / 26 pages** were covered: **348 distinct sale entries/accounts**, each with a total; account prefixes are R 260, M 39 and N 49. The publication supplies no APN column. No prefix alone was used to infer a land interest or property classification.

The cover's publication dates conflict with the 2026 instructions and filename; no publication or auction date was guessed. The associated GIS Experience page was attempted, but a reusable layer, APN crosswalk and reuse terms were not established. [PDF](https://www.lakecountyco.gov/DocumentCenter/View/3166/Revised-ADVERTISING-LIST-2026-10232026), [official map link](https://www.lakecountyco.gov/362/Delinquent-Tax-Lien-Sale), [rights notice](https://www.lakecountyco.gov/copyright). No Lake source was enabled.

### Broomfield

The complete **162-line HTML page** contains **53 entries**. The known conflicting APN for account R8874413 was excluded; all **52 remaining APNs** passed unique-geometry checks. These checks establish technical matching, not current tax status, rights to republish the list or full legal/financial allocation. [Publication](https://www.broomfield.org/4399/2026-Delinquent-Property-Tax-List), [rights notice](https://www.broomfield.org/site/copyright). No ingestion enabled.

Research artifacts retain aggregate findings and failed query identifiers, not a rehosted county dataset, owner list or source PDF.

## Other source/access findings

- **Boulder / Jefferson workbooks:** shell fetches returned EACCES. Jefferson's official download was also recognized as XLSX but rejected by the web parser's unsupported MIME handling. This is not evidence that either provider is unavailable. No workbook row count or data license was invented. Boulder GIS licensing does not establish tax-report rights.
- **Boulder Metropolitan notice:** official index still links the additional proceeding, but its PDF body/publication date remains unreadable in this environment. A known address/APN is insufficient to manufacture the required dated observation; it was not added.
- **HUD:** checked both cpdmaps/HudSfReo and the alternative official gotit/REOProperties service. Metadata is readable; bounded Colorado data retrieval still fails through the available paths. HUD's [web publication policy](https://www.hud.gov/sites/documents/webpubstandards.pdf) gives a general public-domain basis for HUD-created material, subject to exceptions. Actual Colorado rows, freshness, matching and automation scope remain unverified; source stays off.
- **Larimer December 9 candidate:** report page still exposes older reports and the linked auction page yields no verified property-specific current status. Notice retrieval failed on this pass. The earlier dated candidate is neither confirmed nor cancelled; restrictive county reuse terms remain unresolved.
- **Bank/institution-owned listings:** official HomeSteps and HomePath channels were reviewed. A public consumer listing/search page does not establish an app feed license, exact parcel match or current institutional ownership for every listing. No provider or short-sale record was enabled. HomePath also describes non-owned market listings, so presence on that site alone cannot classify ownership.
- **Government surplus:** GSA supplied the two defensible dated additions. Colorado state surplus domains were explicitly robots-blocked in the web tool; no bypass. Existing BLM realty-notice functionality was retained rather than duplicated. A realty notice or government ownership alone does not prove an available auction.
- **Short sales:** no free source with the necessary verified transaction classification and reuse scope was established. Category remains unavailable.

[Network diagnostics](phase7-artifacts/network-diagnostics.json) separate execution failures from provider terms. No CAPTCHA, login, robots rule, rate limit or protected export was bypassed. No account or bidder registration was created.

## Advanced inspector work

The existing ownership, rental, comparable-sales, development and environmental/zoning sections remain the single inspection experience.

Added to the existing calculator:

- Acquisition-cost and financing cash subtotals using price, down payment and closing-cost assumptions.
- Optional due-diligence/legal, repairs, buyer-paid liabilities and reserve inputs. Blank means unknown. A complete budget stays undetermined until all four categories are explicitly entered, including explicit zero where appropriate.
- Three deterministic price scenarios using a user-selected percentage on either side of the base input. Prices are rounded to cents; existing ownership/rental helpers supply calculations. These are sensitivity assumptions, not recommended offers or predicted discounts.
- Valuation/comparable-derived scenario prices now remain explicitly labelled assumptions. They are not asking prices or bids.
- Printable report parity for entered/unknown costs, budget subtotals, scenario prices and provenance labels.
- Proper linked investment tabs/panels, roving tab stops and Arrow/Home/End handling. Server-rendered semantics were tested; browser keyboard behavior remains unverified.

No original mortgage amount or published tax lien is automatically treated as buyer debt, acquisition cost, minimum bid or purchase price. Unknown costs are not silently zero. A scenario budget covers only its entered categories and assumed financing; it does not certify an auction deposit, settlement requirement or title liability.

Actual comparable API checks passed: Folsom unit 402 used eight sales and calculated a $383,000 midpoint / $325,000-$464,000 range; Adkinson used ten and calculated $569,000 / $483,000-$689,000. The existing source snapshot is October 25, 2026. These are calculated comparable ranges, not actual asking prices, appraisals or purchase forecasts. Montezuma correctly returned not_supported. [Evidence](phase7-artifacts/actual-comparables.json).

No current connected record supplies a cleared asking price or confirmed minimum bid. The existing guarded published-price/value comparison was retained; no actual discount or equity claim was created.

## Opportunity discovery and map integration

The existing shared monitoring selector now additionally supports:

- Recent document dates in an inclusive seven-day Mountain-time window.
- Confirmed upcoming auctions.
- Published pre-sale proceedings with unverified current status.

These remain distinct from new-to-this-browser tracking, watched properties, changed schedules, recent evidence, category, vacancy/property-type and auction-date filters. The map/list/calendar share the same filtered result set. Government now has two dated local records; bank-owned and short-sale categories remain unavailable. Original deadline/auction separation and evidence-driven postponement/cancellation/resolution rules are preserved.

All 64 counties remain selectable. Missing coverage is disclosed separately from zero matching covered results. Consolidated depths are 12 primary-read, four prior-reviewed, 36 discovery-only and 12 web-blocked entries; these are not 64 complete feeds or exhaustive fresh audits.

## Validation and release limits

- **292/292 Land Intelligence tests pass across 27 files**; nine Phase 7 tests supplement the earlier 283. Focused distress + Phase 6/7: 93 passed.
- Whole-repository TypeScript passed. Full output and summaries: [regression](phase7-artifacts/regression-summary.json), [test log](phase7-artifacts/regression-tests.txt), [typecheck](phase7-artifacts/typecheck.json).
- All **15 integrated parcel identities** and existing inspector links passed live validation, including all seven original Boulder parcels, Folsom unit 402 and the new Welton address association. Record association strength remains independent of geometry accuracy. [Live results](phase7-artifacts/statewide-validation.json).
- Complete bulk APN check: 452 processed, 285 unique geometries accepted, 167 rejected safely. Separate from application data.
- Live ordinary parcel checks returned covered data in Colorado, Utah, Washington, Florida, North Carolina and Wisconsin. Boulder views returned 290 and 191 polygons with residential/commercial/vacant/public classification.
- Phase 6's bounded MapServer/FeatureServer recovery, refusal to evade denial/rate limits, no-store failures, stale-response guard and one client retry were preserved and regression-tested. Genuine nonempty fallback under a live outage was not forced.
- Source gates, production revocation, finite-corpus tampering, imports, status reconciliation, watch serialization, multi-parcel/condominium fixtures, map style/clustering helpers, bounded queries and 1,000-record CPU preparation passed.
- One intermediate regional manifest had only 15 matched observations; the later full check returned all 16. The intermediate result is retained in [evidence](phase7-artifacts/regional-intermediate-observation.json). The prior Boulder visual disappearance was not reproduced in a working controlled browser. Zoom 14 visibility, view bounds, cache/source/layer lifecycle were audited; its original visual root cause remains unconfirmed.

**Browser verification remains blocked.** Chrome software rendering and Edge both exited 2147483651 before app verification. Windows denied GPU subprocess access. The user confirmed that no authorized CDP endpoint is available. No browser security restriction was disabled to obtain a pass. Desktop, tablet, mobile, live map clicks, keyboard/screen-reader behavior, actual browser storage persistence, WebGL performance and screenshots remain unverified. No screenshots were created. [Chrome](phase7-artifacts/browser-software/browser-results.json), [Edge](phase7-artifacts/browser-edge/browser-results.json).


Separate existing Boulder CSV/snapshot/comparable-index regression: **4/4 passed** (`node --test tests/land-intelligence-boulder.test.mjs`), in addition to the 292 CJS tests above. These fixture tests verify quoted CSV parsing, shared accounts, multi-building/basement aggregation, privacy exclusions and qualified comparable indexing; they do not verify a live provider or browser. [Boulder importer evidence](phase7-artifacts/boulder-import-tests.json).

## Performance, storage and costs

Final 18-record bundle: **72,860 uncompressed bytes**, requests 55.49 / 14.08 / 12.48 / 12.63 ms in the latest local probe. An earlier cold/provider-backed probe took **37,227.4 ms**; it is retained as a latency concern, not hidden by warm-cache numbers. No production latency guarantee or load-test result is claimed. [Cold probe](phase7-artifacts/cold-start-observation.json).

Final full-suite CPU measurements: 1,000 test-only records median 15.53 ms / p95 27.68 ms; monitoring merge/projection/filter 27.49 ms. These are helper timings, not browser frame rate.

Serializing the actual 18 observations through the existing monitoring helper projected **27,995 UTF-8 bytes** with no watches. This did not access or change browser storage. Existing caps remain 1,000 observations, 1,000 watches and a 2,097,152-code-unit serialized-text guard; actual browser quota is separately enforced by the browser. No database was introduced.

A planning scenario of 1,000 sessions, each open 15 minutes with 16 bundle transfers, yields **1,165,760,000 uncompressed body bytes (about 1.17 GB)**. It excludes tiles, other APIs, compression, retries, headers and provider-backed compute. This is an assumption-based volume estimate, not actual traffic or a bill. [Operating requirements](phase7-artifacts/operating-requirements.json).

**Data subscriptions $0; paid APIs $0; new purchased services/dependencies/infrastructure none; deployment none.** Existing hosting/network/compute bills and human review costs were not supplied. A dollar hosting estimate needs the actual host, runtime limits, account rates and traffic; total application operating cost is not claimed to be zero.

## Final review gate

Technical foundations and finite local review are delivered. Public distressed-data release remains **not ready for approval** until browser/device checks, source/public-release scopes, fresh auction/status evidence and cold-response behavior are accepted. Rights would unlock substantial historical tax-list coverage; they would not alone establish current investment availability.

The [final audit](DISTRESSED_PROPERTY_FINAL_AUDIT.md) includes all 64 counties, the source ledger, verified contact details, prioritized permission/status request drafts and acceptance gates. No request has been sent. No further phase or public deployment is authorized by completion of this report.
