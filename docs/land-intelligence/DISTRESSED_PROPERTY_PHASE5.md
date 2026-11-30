# Distressed Property Intelligence: Phase 5

**Historical phase snapshot.** Current coverage, permissions, validation and release limits are consolidated in [DISTRESSED_PROPERTY_FINAL_AUDIT.md](DISTRESSED_PROPERTY_FINAL_AUDIT.md).

Reviewed and implemented November 29, 2026 (America/Denver). App: `/land-intelligence`. UTC artifact timestamps after midnight November 30 are still November 29 locally.

**Delivered locally: five actual Weld foreclosure-related court notices, five exact parcel matches and existing inspector integration.** Combined development coverage is **13 observations on 12 parcels**: Boulder 8/7 and Weld 5/5. All 13 observations have exact service geometries at final validation. **Zero confirmed upcoming auctions.** Other researched county publications remain excluded from application ingestion pending their own reuse/status gates. No public deployment, paid service or Phase 6 work occurred. Browser signoff remains blocked.

## Audit and reuse

Read Phases 1–4 and inspected the source ledger, immutable observation model, county normalizers, reviewed corpora, enrichment/exact resolver, refresh coordinator, browser monitoring storage, shared filters, calendar and inspector. The existing **70 distress tests passed before changes**.

Reused that architecture throughout. No second map, list, watchlist, calendar, database or county scraper was built. Added one finite Weld court-fact corpus; generalized the existing reviewed-corpus branch to serve either county; added county counts to the existing source disclosure; recorded source-specific blockers; extended validation. The resolver can try the same official parcel service's FeatureServer interface after a valid empty MapServer response, with identical exact identifiers, bounds and ambiguity checks. It does not alter IDs, geocode a notice into a parcel or accept a neighboring polygon.

## Actual county coverage

These are **individually reviewed samples**, not complete county inventories. “Matched” below means an independently returned exact county/APN geometry and existing parcel-detail identity, not current title, auction availability or permission to ingest the underlying notice feed.

| County | Actual records examined in this phase | Exact sample parcel matches | Application records enabled | Confirmed upcoming |
| --- | --- | --- | --- | --- |
| Larimer | 1 published treasurer's-deed candidate, TD20260003 | 1 | 0 | 0 |
| Weld | 5 individually posted Rule 120 notices; also reviewed valid empty November 25 pre-sale report | 5 | 5, development only | 0 |
| Jefferson | Delinquency workbook located but not parsed; 3 named public-school disposition entries examined separately | 0 | 0 | 0 |
| Adams | 1 selected account/year/balance row from dated unredeemed-lien publication | 0; account crosswalk unresolved | 0 | 0 |
| Broomfield | 4 selected official delinquency rows, including condominium unit 320 | 4 | 0; reuse scope unresolved | 0 |
| Gilpin | 1 historical pre-sale record, 24-04PT | 1 | 0 | 0 |
| Grand | 2 selected delinquency/legal-description rows, including condominium unit 1703 | 0; account crosswalk unresolved | 0 | 0 |

The regional validation artifact records **11 successful exact sample joins across Weld, Larimer, Broomfield and Gilpin**. All 11 existing parcel-detail API calls also returned HTTP 200 with matching property identities. The seven original Boulder identities separately returned valid geometry and inspector responses. Research-only matches do not activate those counties' distress feeds.

## Weld: records integrated

The source is the **Colorado Judicial Branch's individually posted notices**, independently of the restricted Weld county report website. These summaries omit parties' names, default allegations, contact details and notice prose.

| Official court posting | Property | APN / existing parcel locator | Document date / response deadline | Published original instrument amount |
| --- | --- | --- | --- | --- |
| [26CV31293](https://www.coloradojudicial.gov/sites/default/files/2026-11/26cv31293%20494%20PONY%20EXPRESS%20TRAIL,%20AULT,%20CO%2080610.pdf) | 494 Pony Express Trail, Ault | 070711462018 / co:2852631 | Nov 2 / Dec 2, 2026 | $398,620 |
| [26CV31272](https://www.coloradojudicial.gov/sites/default/files/2026-10/26cv31272%20423%20N%203RD%20STREET,%20LA%20SALLE,%20CO%2080645.pdf) | 423 N 3rd Street, La Salle | 096131404005 / co:2764441 | Oct 27 / Nov 25, 2026 | $525,000 |
| [26CV31271](https://www.coloradojudicial.gov/sites/default/files/2026-10/26cv31271%20905%20LONGVIEW%20DR,%20FORT%20LUPTON,%20CO%2080621.pdf) | 905 Longview Drive, Fort Lupton | 130932315006 / co:2834460 | Oct 27 / Nov 25, 2026 | $417,302 |
| [26CV31305](https://www.coloradojudicial.gov/sites/default/files/2026-11/26cv31305%20375%20E.%20Kipp%20Ave,%20Keenesburg,%20CO%2080643.pdf) | 375 E Kipp Avenue, Keenesburg | 130526106002 / co:2832745 | Nov 5 / Nov 30, 2026 | $163,500 |
| [26CV31260](https://www.coloradojudicial.gov/sites/default/files/2026-10/26cv31260%20%20215%2010th%20St,%20Greeley,%20CO%2080631.pdf) | 215 10th Street, Greeley | 096105419008 / co:2721064 | Oct 26 / Nov 19, 2026 | $184,167 |

All five remain **published proceedings / current status unverified**. The court references above come from official posting filenames; body case-number fields are blank. Response dates are **not auction dates**. No elapsed response deadline establishes an order, foreclosure sale, cancellation or resolution. The published instrument amounts are **not current balances, opening bids or asking prices**; no loan-to-valuation investment ratios are shown.

Three notices publish their APN. The two additional matches were independently reviewed against the existing statewide parcel-detail record:

- Kipp: account R0091688, **lot 2, Gingerich subdivision**, matching address and APN 130526106002. Address-point/map searches located candidates; the legal-description comparison established the crosswalk.
- 10th Street: account R2846886, **W2W2SE4, block 127**, matching address and APN 096105419008.

The other legal descriptions also agree with the existing parcel API: Conestoga lot 18/block 3, McCutcheons lot 3/replat block 14 and Lancaster North's east/west lot portions. The latter is one returned parcel; two lot portions are not counted as two opportunities. Live source-published land use classifies these five as residential; this is not an inferred property classification. County actual values and GIS dates remain explicitly labeled separately from publication amounts.

The existing map points/outlines, filters, list, parcel inspector and watch controls now receive all five. The calendar receives no invented Weld auctions. “New to this browser” means a monitoring observation, not a new filing date.

## Larimer December 9 candidate: latest verified evidence and limit

The county-linked [deed-notice directory](https://apps.larimer.org/treasuryfiles/Treasury_Deeds/) still exposes [TD20260003's October notice](https://apps.larimer.org/treasuryfiles/Treasury_Deeds/TD20260003_2604-%20Notice%20of%20Public%20Auction%20Letter%20and%20Posting_10%2013%202026.pdf). It identifies account **0321583**, APN **3029106016**, application reception **20260038088**, and publishes **December 9, 2026 at 10:00 Mountain**. Its intent-to-redeem deadline is **December 2**, not a court response deadline or auction date.

An exact independent parcel join now succeeds: **co:2145541**, account **0321583**, valid geometry and existing inspector API. The statewide record has no street address or legal-description text; neither was manufactured. This verifies identifier/geometry correspondence, not the complete notice legal extent or present case outcome.

**Current official auction status remains unverified.** The [county deed report page](https://www.larimer.gov/treasurer/thirdparty/liens/deed/treasurers-deed-auction-reports) exposed older 2025 report links, not a fresh property-specific December confirmation. The [officially linked GovEase site](https://liveauctions.govease.com/co/colarimertread/1452/browsestandard) exposed login/registration UI without a readable property-status result. No account or bidding registration was created. No later dated cancellation/redemption/continuance was established. The continuing presence of the October notice is not a fresh status check, and lack of a new report is not proof of cancellation.

Larimer's [website terms](https://www.larimer.gov/bocc/legal) explicitly restrict commercial reuse and reserve reproduction/storage rights. The county feed remains disabled. A concrete status/permission request is drafted; it has not been sent.

## Other county findings

**Broomfield:** The linked November 3 download loops in the research client, but the [official HTML table](https://www.broomfield.org/4399/2026-Delinquent-Property-Tax-List) works. An [October 30 PDF](https://broomfield.org/DocumentCenter/View/69376/2026-Tax-Sale-List-For-Web-10302026) supplies addresses, legal descriptions and financial components. Four selected records independently join current geometry and the existing inspector:

| Account | APN / inspector locator | Published property | Base tax / dated total due |
| --- | --- | --- | --- |
| R1017845 | 157525430009 / co:869226 | 927 E 10th Ave | $2,001.60 / $2,156.71 |
| R1081778 | 157524308014 / co:877997 | 313 Fairplay Ave | $3,730.24 / $4,006.36 |
| R8868495 | 157305309075 / co:869501 | 3453 Princeton Pl | $9,403.96 / $10,077.24 |
| R8866507 | 157528207101 / co:860077 | 13456 Via Varra **unit 320** | $1,488.88 / $1,593.21 |

The condominium's source legal description identifies Vantage Pointe Lofts unit 320 and common allocation 0.5252%; inspector identity/address retain the unit. These are dated publications, not current payoff amounts or property purchase offers. The November 4 sale date has passed; no result is inferred. Another row, R8874413, has conflicting parcel references in the HTML and indexed download and is excluded from the reviewed matches. [Copyright terms](https://broomfield.org/site/copyright) reserve rights; intended display/storage/automation scope remains unresolved, so these records are research-only.

**Adams:** The anonymous [July 23 unredeemed-lien PDF](https://adamscountyco.gov/wp-content/uploads/2026/07/TPT-07.23.2026_UNREDEEMED-TAX-LIEN-LIST-072426.pdf) remains readable. Sample account **R0173567**, tax year **2009**, listed balance **$10,464.66** is a dated account/year balance, not current payoff, tax principal alone, a minimum bid or an available property. No independent account-to-parcel join established. The report catalog returned 403 in the research client; official PDF and [tax-page download links](https://adamscountyco.gov/our-county/elected-officials/treasurer-public-trustee/treasurer-division/tax-lien-sale/) are legitimate alternatives. Permission and current-status gaps remain.

**Grand:** The [official PDF](https://www.co.grand.co.us/DocumentCenter/View/24193/Delinquent-Real-Property-Tax-List) supplies actual account/legal/amount rows. **R209703**, Lakota filing 2/tract A/lot 4: base tax **$4,750.08**, interest **$332.51**, other **$32**, total **$5,114.59**. **R207259**, Zephyr Mountain Lodge unit **1703**: base tax **$6,347.72**, interest **$444.34**, other **$32**, total **$6,824.06**. Both are historical annual-publication evidence; current payment, sale outcome and account-to-parcel matching remain unverified. No condo geometry was guessed.

**Gilpin:** The [pre-sale catalog](https://pt.gilpincounty.org/report?t=1) leads to a [November 20, 2025 report](https://pt.gilpincounty.org/Report_Files/Pre%20Sale%20List%2011-20-25.pdf), not a 2026 offering. Case **24-04PT**, APN **171108407167**, 133 Wallens Place now joins **co:1683588** and the inspector. The notice and GIS legal descriptions agree on the combined **lot 4A**, formerly lots 4 and 11. The published lender bid **$440,800** is distinct from total indebtedness **$507,323.86** and deficiency **$66,523.86**. No actual completed sale is established. The sampled post-sale catalog points to January 2016 TIFF content. [Current tax-sale information](https://gilpincounty.colorado.gov/elected-officials/treasurer/tax-lien-sale) includes 2026 dates alongside stale 2025 list wording; county dates do not identify a current property opportunity. Reuse and current feeds remain unresolved.

**Jefferson:** The [official delinquency page](https://www.jeffco.us/2442/List-of-Delinquent-Properties) links the September 21 XLSX. The research tool recognizes spreadsheet MIME but cannot parse it; direct shell download is environment-blocked. The newspaper-notice link returns 404. No workbook sample is claimed. The [public trustee report catalog](https://gts.co.jefferson.co.us/report?t=6) publishes a November 26 holiday no-sale notice; that does not mean no foreclosures exist. The [GIS download CC BY 4.0 license](https://www.jeffco.us/3165/Maps-Data-Download) is affirmative for covered GIS datasets, not automatic clearance for treasurer/trustee reports.

For government property, [Jeffco Public Schools' disposition page](https://www.jeffcopublicschools.org/services/facilities/property-disposition/) identifies **Allendale, Zerger and Vivian** as under contract and describes the municipal-interest/broker process. These are researched public-entity disposition entries, **not confirmed available auctions**; no APN joins, current offer terms or reuse clearance were established. They are not in the app. No commercial listing, short-sale claim or bank-owned status was inferred from a foreclosure, an exempt parcel classification, a general surplus portal or a policy document. HUD remains disabled without a verified populated Colorado delivery/matching result.

## Access diagnostics and permissions

Direct Node downloads of Larimer/Jefferson official resources failed with **EACCES** while the web research tool could read official pages/PDFs. That establishes an execution-environment restriction on those direct requests, not provider unavailability. Spreadsheet MIME failures, redirect loops, 403 responses and valid empty reports are recorded separately. No authentication/CAPTCHA, access control or website restriction was bypassed, and no general proxy was added.

Initial exact parcel attempts failed for regional samples, and one cold corpus response temporarily lacked Boulder geometries. Existing approved API retries subsequently returned all **11 regional sample identities**, including their inspector records, and all **7 Boulder identities**. The initial failure artifact is retained rather than hidden. These results demonstrate transient access problems; they do not establish a countywide GIS coverage rate or provider reliability guarantee.

| Source | Enabled scope | Still disabled |
| --- | --- | --- |
| `boulder-reviewed-facts` | Existing 8 finite facts, development only | Public release, arbitrary imports, collection automation |
| `weld-reviewed-facts` | Five individually reviewed court-fact summaries, development only | Public release, arbitrary imports, collection automation, county-hosted reports |
| Original 11 provider sources | None | All provider ingestion; flags cannot grant rights |
| Research candidates outside the registry, including school disposition entries | Research documentation only | Application display, storage feed and automation |

The Weld local-review basis is an explicitly recorded **assessment**, not a newly granted provider license: the [U.S. Copyright Office facts/expression distinction](https://www.copyright.gov/help/faq/faq-protect.html), independently posted court notices, and [CJD 05-01 sections 2.00/4.20](https://www.coloradojudicial.gov/sites/default/files/2026-11/CJD%2005-01%20Amended%20Effective%20Nov.%209%202026%20A11Y%20WEB.pdf). It follows the prior finite Boulder scope. The court policy establishes public access, not a blanket republication or harvesting license. No expressive notice text, allegations, names or PDFs are republished. Full-source scraping, bulk CMS access and general commercial/public release are outside this clearance. A separate corpus cannot accept arbitrary uploads or browser-edited new facts.

Weld's [county-site terms](https://www.weld.gov/Government/Departments/Finance-and-Administration/Privacy-Statement-and-Disclaimer) restrict using/modifying site information. The county trustee feed remains disabled; its source is not substituted into the independent court-fact corpus. No county GIS license is treated as licensing an unrelated distress report.

**Zero distress sources are cleared for automated collection.** The inherited refresh coordinator reloads reviewed facts and permitted parcel context; it does not discover fresh county filings or reverify proceedings. Governed manual preview remains available; save remains disabled for unresolved sources and finite read-only corpora. No source rights or production gate was weakened.

Concrete [permission/status request drafts](./DISTRESSED_PROPERTY_PHASE5_PERMISSION_REQUESTS.md) cover all seven offices and posted-court-notice scope. **None was sent.** No chargeable request or agreement was accepted.

Parcel attribution: **State of Colorado Public parcels were accessed on November 29, 2026 from https://gis.colorado.gov/public/rest/services/Address_and_Parcel**. The [official service terms](https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/MapServer) allow commercial use with attribution and prohibit resale of the data. Existing GIS use is retained; no dataset resale is introduced.

## Validation and performance

- **277/277 Land Intelligence regression tests passed**, including **78 distress tests**; repository TypeScript check passed. Eight new tests cover source/production gates, real Weld facts and APNs, county coverage counts, cross-county filtering/watch persistence, same-text county identities, finite-corpus tampering, exact alternate-interface behavior and import restrictions.
- Live API validation: **5/5 new Weld geometries and inspector identities**, **7/7 original Boulder geometries and inspector identities**, plus **6 research-only regional joins** (Larimer 1, Broomfield 4, Gilpin 1). All research-only inspector identities returned HTTP 200. Broomfield unit 320 and its legal/common-allocation fields were checked; it remains excluded from app ingestion.
- Five Weld references correspond to five properties; the two legal crosswalks are separate from geometry verification. Multi-lot descriptions are not counted as multiple parcels. Existing synthetic multi-parcel, shared-footprint, county-identity and clustering tests remain in the regression suite. No actual new multi-parcel sale is claimed.
- The existing shared result pipeline now renders **13 observations, 12 unique parcel markers and 12 outlines**, with **11 unverified proceedings and 2 historical tax/deed events**. Upcoming confirmed count remains zero. Historical annual lists and elapsed court deadlines are never promoted to available sales.
- CPU preparation of 1,000 test-only records measured **12.30 ms median / 17.51 ms p95** in the saved full run; monitoring merge/projection/filter measured **33.76 ms**. These are helper CPU measurements, not browser/WebGL frame rates.
- Four cached development manifest requests measured **48.70, 9.68, 9.69 and 11.15 ms**, response **55,370 bytes**. Cold source/enrichment checks were materially slower and produced transient failures; the cached sample is not a cold-load or production SLA.

Artifacts: [full regression output](./phase5-artifacts/regression-tests.txt), [regression summary](./phase5-artifacts/regression-summary.json), [regional identity/inspector validation](./phase5-artifacts/regional-validation.json), [reviewed legal/account crosswalks](./phase5-artifacts/reviewed-crosswalks.json), [Boulder preservation checks](./phase5-artifacts/boulder-validation.json), [discovery counts/timings](./phase5-artifacts/discovery-metrics.json), [initial failed checks](./phase5-artifacts/regional-initial-failures.json).

## Browser validation remains blocked

Fresh managed **Chrome and installed Edge** attempts both exited before verification with **2147483651**. [Chrome result](./phase5-artifacts/browser-chrome-results.json), [Edge result](./phase5-artifacts/browser-edge-results.json). No desktop/tablet/mobile browser test passed; no screenshots were captured. No connected document/browser session was found, and debugger probes on ports 9222, 9223 and 9333 returned ECONNREFUSED. Browser security settings were preserved.

The existing runner now includes the Weld county filter/map-count check in addition to cluster/marker selection, Folsom condominium inspector selection, calendar navigation, watch reload/removal persistence, responsive layout and accessibility-tree checks. These assertions exist but **did not execute successfully**. Static rendered-DOM and storage-serialization tests are not browser/device signoff.

An authorized CDP debugger is still required; app URLs on port 3000 do not provide browser control. Once a separate authorized browser is available:

```powershell
$env:LAND_BROWSER_CDP_URL='http://127.0.0.1:9222'
node scripts/land-intelligence/check-distress-browser.mjs
```

Genuine captures will be saved in `phase5-artifacts/`. Desktop 1440×1000, tablet 820×1180 and mobile 390×844 screenshots, touch/keyboard behavior, actual watch persistence and browser map/list/calendar interaction remain outstanding.

## Readiness order

Weld is ready for finite local factual review. Broomfield follows for clearance work because official HTML, detailed amounts and four exact matches now exist. Larimer has an actual future-dated document and a parcel join but needs both current-status evidence and reuse clearance. Gilpin has an exact historical match but stale report coverage. Adams and Grand need rights and account crosswalks. Jefferson needs a parsed tax workbook or a permitted property-level government-sale source. This ordering reflects demonstrated readiness, not a declaration that any county has no distress records.

## Costs, limitations and next gate

**Additional incurred costs: $0. Recurring data subscriptions: $0. New dependencies, purchased services, databases and infrastructure: none.** Existing hosting/compute and human review time are unmeasured. No paid API or public deployment occurred.

Actual new application coverage is **Weld**, not all seven proposed counties. The other source findings and matches make access/reuse requests concrete, but do not grant feed permission. Larimer's latest current auction status, Jefferson's workbook rows, Adams/Grand account crosswalks, current Gilpin inventory and broader source licenses remain unresolved. Bank-owned/verified short-sale feeds and a populated, verified government-sale feed remain unavailable. A comprehensive statewide or continuously current distress service is not claimed.

**Stopped before Phase 6 — Statewide Colorado Expansion.** User approval is required before Phase 6, public deployment, restricted-source activation, sending permission requests or any expenditure.
