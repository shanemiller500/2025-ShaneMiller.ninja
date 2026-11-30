# Distressed Property Intelligence: audit and feasibility study

Research date: **November 29, 2026 (America/Denver)**. Application: this repository's `/land-intelligence` app.

**Follow-up revision, November 29:** [Section 14](#14-boulder-first-follow-up-record-evidence-access-diagnostics-and-revised-plan) contains the audit record-level evidence, four successful Boulder parcel-identity matches, an official future Larimer deed-auction notice, environmental diagnostics, licensing findings and source-readiness ranking. It supersedes the initial pass's unresolved-access findings where explicitly updated. Source discovery, technical access, matching and permission are assessed separately.

**Current status:** Approved Phase 5 regional work is documented in [DISTRESSED_PROPERTY_PHASE5.md](./DISTRESSED_PROPERTY_PHASE5.md). Development-only application coverage now contains 13 observations on 12 mapped Boulder/Weld parcels. Eleven additional/regional sample joins were validated, but research-only county sources remain disabled pending reuse/status clearance. Browser verification remains blocked; zero distress providers are cleared for automated collection. Earlier sections describe prior stages. Phase 6, public deployment, restricted-source activation and paid services require approval.

## 1. Decision and recommended scope

**A useful service with zero recurring data-subscription fees is feasible, with material coverage and freshness limits. A complete, continuously verified statewide distress feed is not established by this audit.**

Recommended product:

1. Reuse the existing parcel inspector, map, market statistics, sales and official links.
2. First clear **Boulder court-published foreclosure notices and county tax/deed records** using the actual matched examples in §14. These support a notice-research pilot; current trustee auction confirmation and reuse terms still require clearance.
3. Expand to Larimer and Weld next based on recovered official documents, then the other surrounding counties as each adapter passes the same gates. Keep the **HUD/FHA REO snapshot** as a separate candidate: metadata is available, but populated Colorado responses and matches remain unverified.
4. Keep separate categories for real-property sale opportunities, tax-lien investments, historical events and unconfirmed research indicators.
5. Show coverage and source failures explicitly. An unsupported county has no connected feed; it does not have zero distressed properties.

Do not promise free statewide MLS short sales, individual price-reduction histories, comprehensive bank REO, bankruptcy-sale coverage or real-time redemption verification. No source satisfying all those requirements was verified.

### Feasibility by requirement

| Requirement | Finding | Recommended disposition |
| --- | --- | --- |
| Active foreclosure/NED/pre-sale status | County trustee portals and reports exist; no statewide, open-licensed record API verified | Conditional county adapters; official links immediately reusable as a pattern |
| Postponements, withdrawals, completed sales | County status/report families support these; historical extent and machine access vary | Preserve event history; require fresh status observations |
| Delinquent taxes and tax-lien sales | Official lists, spreadsheets, PDFs and calendars exist | Seasonal imports only where permitted; distinguish publication date from current status |
| Unredeemed/active liens | Adams and Larimer publish dated lists; Gilpin publishes county-held entries | Snapshot evidence, not a real-time payoff or availability statement |
| Treasurer's-deed applications/auctions | Official county notices exist; current Colorado process has changed | Separate event family and law-version metadata |
| HUD/FHA REO | Official GIS metadata and query interface verified | Strongest new structured source candidate; snapshot badge mandatory |
| Other bank-owned properties | Trustee results can identify lender purchase; title/ongoing ownership requires later evidence | Lender purchase is a historical outcome until ownership is corroborated |
| Confirmed short sales | No unrestricted free authoritative listing feed verified | Defer automated filter; require explicit licensed listing evidence |
| Below-value asking prices, property DOM/price cuts | Existing county aggregates cannot identify individual listings | Defer without a permitted property-level listing source |
| Government surplus | Federal/state official sale pages and BLM notices exist | Link/research integration first; verify each sale and asset interest |
| Bankruptcy property sales | Docket evidence needed; PACER can incur fees | Defer automated coverage under the zero-subscription scope |

## 2. Evidence method and verification limits

This audit inspected source files, earlier audit documents and bounded official web pages/metadata/PDFs. External checks used read-only browsing. No accounts were registered, forms submitted, CAPTCHA bypassed, private endpoints reverse engineered or bulk files ingested.

Evidence labels used below:

| Label | Meaning |
| --- | --- |
| **Code** | Inspected in this checkout; does not establish deployed runtime behavior |
| **Page** | Official page, service-directory metadata or document was readable through the web tool on the research date |
| **Linked** | Official page links to the resource; its payload or complete interactive behavior was not verified |
| **Blocked** | A permitted request failed, redirected incorrectly, or the tool could not handle its content type |
| **Pending** | Access, rights, field contract, completeness or operational behavior remains unresolved |

**Page verification is not an origin uptime test.** The browsing tool sometimes serves indexed/cached content; its crawl age ranged from days to months. Initial direct Node `fetch` probes failed for eight sampled county/state URLs. Follow-up diagnosis (§14.1) exposed socket-level `EACCES`, also on a neutral control site: those local failures are an execution-environment limitation, not evidence of provider denial. Remote web-tool 403/404/redirect/parser failures are recorded separately. No successful current JSON record response or Colorado HUD count is claimed.

The repository was clean at the start. No `AGENTS.md` files were found by the repository file search. Existing application tests were not rerun: no application behavior changed. Prior reports' test/browser results are historical statements, not validation performed for this audit.

## 3. Existing application audit and reuse

### Earlier research reviewed

- [MASTER_AUDIT.md](MASTER_AUDIT.md): parcel trust boundary, provider coverage, source statuses, map and inspector reuse.
- [PROPERTY_MARKET_AUDIT.md](PROPERTY_MARKET_AUDIT.md): listings/licensing, provenance, matching and investment analytics.
- [COLORADO_PROPERTY_DATA_AUDIT.md](COLORADO_PROPERTY_DATA_AUDIT.md): statewide assessor coverage and county files.
- [COLORADO_SPRINGS_EXPANSION_PLAN.md](COLORADO_SPRINGS_EXPANSION_PLAN.md): publisher restrictions and local-only data access.
- [COLORADO_REAL_ESTATE_DATA_AUDIT.md](COLORADO_REAL_ESTATE_DATA_AUDIT.md): latest real-estate expansion, including appended implementation updates. Its original missing-feature list is superseded in several places by those updates and current source.

**New finding relative to the real-estate audit:** the lack of a verified HUD Home Store listing feed does not mean HUD has no structured REO data. The separate official HUD eGIS REO layer exists, but is a quarterly snapshot and does not supply live asking prices or auction deadlines (§5).

### Current capabilities

| Capability | Inspected integration point | Reuse and limits |
| --- | --- | --- |
| Atlas/MapLibre map, overlays and legend | `components/atlas/AtlasMap.tsx`; `app/land-intelligence/LandApp.tsx`, `layers.ts` | Add an overlay to the existing map; retain existing map state and controls |
| Address/place/coordinate search | `LandApp.tsx`; `colorado-address-search.ts`; `/api/land-intelligence/search` | Colorado address parser/ranker plus address points; address results can lead into parcel selection. This is not a validated foreclosure-record crosswalk |
| Parcel polygons and stable identities | `parcel-sources.ts`; `/api/land-intelligence/parcel-map` | Six state source configurations. `propertyId()` uses state-source, county and parcel number; `parcelKey`/OBJECTID is a service-row locator, not durable event identity |
| Assessor attributes/county enrichment | `parcel-detail.ts`, `county-record.ts`, `colorado-coverage.ts` | Owner/value/legal/last-sale coverage varies. County lookup requires parcel-ID agreement and uses address to break ties. AI-assisted field discovery must not decide legal case status |
| Existing filters | `layers.ts`, `LandApp.tsx`, `parcel-sources.ts` | Parcel categories: residential, commercial, agricultural, industrial, public, vacant, other. Value/vacant layers; recent-home-sales 3/6/12-month selector; county days-on-market and price-cut layers; permits, public land and hazard overlays |
| Sales and history | `county-sales.ts`, `recent-sales.ts`, `property-history.ts` | Denver, Adams, Douglas live adapters; statewide last-sale fallback. Recorded transfer is not necessarily foreclosure or currently purchasable property |
| Comparable valuation and scenarios | `comps.ts`, `county-comps.ts`, `boulder-comps.ts`, `investment.ts` | Existing valuation bands/scenarios should supply context. Assessed, actual, modeled and asking values must remain distinct |
| County market context | `listing-market.ts`, `market-data.ts`, `market-layers.ts` | County aggregates of inventory, DOM and price cuts; no individual listing histories |
| Distress search links | `listing-market.ts` `DISTRESS_LINKS`, `distressLinks()`; `MapInspection.tsx` | Already covers some official pages for Adams, Boulder, Broomfield, Jefferson, Weld, El Paso, Garfield. Larimer/Gilpin/Grand missing from this link registry. Do not build a second registry |
| Property research panel and exports | `MapInspection.tsx`, `inspection-sections.ts`, `export-parcel-report.ts`, `ParcelFindings.tsx` | Put distress evidence in the existing Listings and market availability section, with a timeline. Keep engineering and feasibility sections accessible |
| Flood/environment/buildings/terrain/zoning | `parcel-inspection.ts`; parcel-inspection routes; terrain/zoning routes | Reuse current findings and their unavailable/unknown/unqueried states. Selecting an opportunity must select the matched parcel and invoke the same inspector |
| Public-land research | `land-notices.ts`, `permits.ts`, `layers.ts` | BLM Federal Register notices already integrated by county; title-based county matching is not a parcel match or confirmed sale |
| Source rights | `inspection-sections.ts` `SOURCE_RIGHTS`; `source-rights-guard.ts`; `pending-sources.ts` | Existing display/export guard and restricted-publisher pattern. Extend to automation/storage/retention rights; do not assume current `display` booleans authorize ingestion |

### Existing limitations affecting this feature

- No normalized distress case/event model, county distress adapters, resolution reconciliation, auction calendar or searchable opportunity list was found.
- Current parcel inspection resolves geometry on the server using the selected service key. Preserve that boundary; an external marker must not authorize client-supplied parcel geometry.
- The map's bounded parcel queries can truncate at 500 features. A future opportunity list must use its own bounded pagination and report partial coverage rather than depend on all parcel polygons loading first.
- Rights for one county dataset do not extend to that county's trustee records, vendor platform, recorder images or assessor files. Boulder assessor approval and restricted Colorado Springs/El Paso paths remain independent.
- Current market aggregates can describe a county; they cannot support a property badge saying “price reduced,” “short sale” or “financial distress.”

## 4. County coverage matrix

All eight priority counties have a parcel base in the checked-in coverage measurement. All eight have official trustee/treasurer discovery pages; record payload validation is incomplete. **None is marked ready for automatic public republication by this audit.**

Legend: **P** = readable official page/document; **L** = official link, payload pending; **B** = request blocked or broken; **U** = not verified. These describe discovery, not comprehensive record coverage. “Deed” means the tax-deed process, separate from trustee foreclosure.

| County | Foreclosure / sale status | Delinquency / tax-lien sale | Active lien / redemption | Deed applications / auction | Existing links in app | Initial integration recommendation |
| --- | --- | --- | --- | --- | --- | --- |
| Boulder | P search/status/sale pages; embedded GTS search B | P calendar, L XLSX | P FAQ; current per-lien redemption U | P example official notice; future inventory U | Foreclosure + tax | First county pilot; obtain export/rights and account/APN crosswalk |
| Broomfield | P information/FAQ; actual search payload U | P 2026 calendar; latest linked list B | U current public machine status | U current inventory | Foreclosure | Link phase; obtain trustee export and tax result/redemption source |
| Weld | P trustee landing; foreclosure search B | P county page and vendor link | P process; live certificates U | P forthcoming-deed link; payload U | Tax | County export preferred over vendor automation |
| Larimer | P process; search B; official auction link L | P sale page and nightly seasonal export description | P dated county-held PDF; current certificate status U | P notices/pre-sale links and GovEase link | None | Strong second-wave candidate if exports/rights confirmed |
| Jefferson | P search/reports page; search shell P | P spreadsheet publication described; vendor L | U current per-lien status | Official deed page B; existence source-stated | Foreclosure + tax | Strong second-wave candidate; no feed implied by portal shell |
| Adams | P trustee/report guidance; search B | P calendar/CSV links | P dated unredeemed PDF; live redemption U | U current application/sale inventory | Foreclosure | Good tax-list candidate, but use account crosswalk and age checks |
| Gilpin | P search form/reports | P sale page; prominently linked 2024 list is stale | P county-held entries; live status U | P process/notices page, no current dated record verified | None | Small manual-review pilot after rights; weak address coverage |
| Grand | Official property/tax hub P; foreclosure link redirects to home B | P 2026 calendar and vendor link | U current certificate status | U current applications/results | None | Fix discovery manually before implementing adapter |

### Parcel matching and value coverage already available

These are **repository measurements dated 2026-11-28**, read from `colorado-coverage.ts`, not fresh counts from this audit. Percentages describe field fill, not accuracy, rights or match rates. Rows can represent multipart/other cadastral records, not unique purchasable properties.

| County | Parcel rows | Situs address filled | Total value filled | Implication |
| --- | ---: | ---: | ---: | --- |
| Boulder | 144,551 | 99.4% | 97.6% | Best address-match starting point; assessor account may differ from APN |
| Broomfield | 27,476 | 97.0% | 97.0% | Address useful; legacy pre-2001 county records need care |
| Weld | 163,491 | 81.2% | 97.5% | Prefer APN/account matches to address-only |
| Larimer | 180,961 | 87.6% | 0% | Do not manufacture a value filter without another approved source |
| Jefferson | 258,817 | 83.5% | 87.2% | Preserve unmatched cases and unknown values |
| Adams | 188,475 | 92.8% | 97.8% | Distinguish `R...` tax accounts from parcel-number keys |
| Gilpin | 7,724 | 44.1% | 97.5% | Rural/legal-description and multi-lot matching is important |
| Grand | 28,955 | 85.1% | 0% | Value comparison unavailable from the composite alone |

The remaining **56 Colorado counties were not individually audited**. Statewide structured coverage is limited to national source candidates and the existing parcel/market foundation; county foreclosure/tax feeds need their own inventory. No verified statewide record-level foreclosure or active-lien API was found. County statistical totals, where available, are not mappable cases.

## 5. Verified source inventory and access contracts

### 5.1 Shared rights and access rules

**R0: Official county record, rights pending.** Free public viewing is evidenced by the relevant page. No express permission for automated retrieval, public map display, commercial reuse, persistent caching or redistribution was established. No authenticated API, numerical rate limit or full historical retention contract was verified. Until resolved, use a plain official link and keep ingestion off. Absence of a license is an unresolved contract, not a conclusion that factual records are copyrighted or legally unusable.

For each R0 source, obtain the current terms or a written agency/vendor answer covering: permitted endpoint/export; request limits; commercial and noncommercial display; normalized facts versus images; caching/history retention; corrections/deletion; attribution; and fees. County authorization must also cover vendor data access where applicable. No outreach was sent during this audit.

**R1: Federal-authored factual data/public-domain basis.** Candidate for free public/commercial factual reuse and caching, with attribution and no endorsement claim. Review dataset-specific third-party exclusions. This does not authorize copying contractor listing photos/text or accessing an undocumented application backend.

**R2: Commercial feed.** A free quota or trial is not an unrestricted public-data license or a sustainable statewide refresh budget. No signup or trial activated.

Rows below inherit these explicit terms where stated. Publisher frequencies are distinguished from proposed polling (§9); unspecified means **unknown**, not daily.

### 5.2 County trustee sources

| ID / official source | Records and access verified | Time coverage / updates | Contract and remaining work |
| --- | --- | --- | --- |
| F-BOU: [Boulder foreclosure search](https://bouldercounty.gov/property-and-land/public-trustee/foreclosure/search/), [status explanations](https://bouldercounty.gov/property-and-land/public-trustee/foreclosure/search/status/), [sales](https://bouldercounty.gov/property-and-land/public-trustee/foreclosure/sale/) | Page. Links to `https://www.bouldercountypt.org/GTSSearch`; embedded tool request failed. Official status dictionary differentiates sold, deeded, redemption and other case stages | Pre-sale list posted Monday afternoon for Wednesday sales. Exact searchable history and payload schema unverified | R0. Source supports status semantics; no record API/export or current case inventory validated |
| F-BRO: [Broomfield foreclosure information](https://www.broomfield.org/805/Foreclosure-Information), [trustee](https://www.broomfield.org/255/Public-Trustee), [FAQ](https://www.broomfield.org/m/faq?cat=17) | Page. Notice/sale process; FAQ refers to Foreclosure Property Search and local publication | Current case fields, history depth and update cadence U | R0. Locate working search/export; do not infer cases from the informational timetable |
| F-WEL: [Weld trustee/treasurer](https://www.weld.gov/Government/Departments/Treasurer-Public-Trustee), [foreclosure search](https://www.weld.gov/Government/Departments/Treasurer-Public-Trustee/Public-Trustee/Property-Foreclosure-Search) | Landing Page; search request 403. Official landing links forthcoming-deed notices | Case attributes/history/cadence U | R0. Need permitted payload and record samples; GIS assessor license does not authorize trustee feed |
| F-LAR: [Larimer foreclosure information](https://www.larimer.gov/treasurer/publictrustee/foreclosures) | Page defines NED, current/original sale, continuance, withdrawal, sale, deed and rescission. Links [case search](https://apps.larimer.org/publictrustee/search/) and [auction site](https://larimer.realforeclose.com/) | Current/former cases advertised; search redirect loop. Pre-sale publication Monday, updated through Wednesday sale | R0. History extent and export schema U; vendor automation not authorized by the county link |
| F-JEF: [Jefferson search/reports](https://www.jeffco.us/2343/Search-Foreclosures), [GTS](https://gts.co.jefferson.co.us/) | Page; GTS returned an interactive shell. Official page advertises files, documents, weekly reports and map | Withdrawn/cured records remain viewable; retention start and update SLA U | R0. Need permitted export; permanent record existence does not establish active status |
| F-ADA: [Adams trustee](https://adamscountyco.gov/our-county/elected-officials/treasurer-public-trustee/public-trustee-division/), [sale/status procedure](https://adamscountyco.gov/our-county/elected-officials/treasurer-public-trustee/public-trustee-division/foreclosure-sale-bidding-post-sale-process/) | Pages; [search](https://apps.adcogov.org/PTForeclosureSearch/) 403. Published workflow includes pre-sale lists and after-sale updates | Monday preliminary, Tuesday amended, Wednesday outcome updates described; complete history U | R0. Obtain export with case/NED/status/date/bid/outcome; no current auction records verified |
| F-GIL: [Gilpin trustee](https://gilpincounty.colorado.gov/elected-officials/public-trustee), [search](https://pt.gilpincounty.org/), [reports](https://pt.gilpincounty.org/reports) | Pages. Form exposes foreclosure number, street/ZIP/subdivision, status, NED/sold/current-scheduled date ranges | Weekly reports described; changes and rescissions possible. Record query response/history extent U | R0. Most visible field contract among small-county portals; search form is not a documented JSON API |
| F-GRA: [Grand property/tax hub](https://www.co.grand.co.us/434/4084/Property-Taxes) | Page. Official foreclosure link targets `https://co.grand.co.us/137/Public-Trustee` but redirected to homepage | Current cases/reports/history U | R0. Discovery incomplete; no working foreclosure record endpoint claimed |

### 5.3 County tax and deed sources

| ID / official source | Records, fields and formats | History, upcoming information and freshness | Contract/access decision |
| --- | --- | --- | --- |
| T-BOU: [Boulder tax-lien sale](https://bouldercounty.gov/property-and-land/treasurer/taxes/tax-lien-sale/), [FAQ](https://bouldercounty.gov/property-and-land/treasurer/taxes/tax-lien-sale/frequently-asked-questions/) | Page links [advertised XLSX](https://assets.bouldercounty.gov/wp-content/uploads/2026/10/TR-tax-lien-web.xlsx); tool unsupported type, columns not inspected | Published 2026 sale Nov 13; list updated Fridays before sale. Historical archive/results/current redemptions U | R0; direct published download, not yet a verified machine payload |
| D-BOU: [Boulder official deed-auction notice](https://assets.bouldercounty.gov/wp-content/uploads/2026/05/tr-web-publication-notice-R0022066.pdf) | PDF readable: certificate, tax account, deed file, legal description, situs, notice/publication and scheduled auction dates | Notice in May for July 9, 2026. **Past event**, not a verified sale outcome or future opportunity today | R0; proves advance-notice feasibility only; do not copy personal mailing details |
| T-BRO: [Broomfield tax sale](https://broomfield.org/814/Tax-Lien-Sale-Information) | Page and parcel-search link. Latest linked [delinquent PDF](https://broomfield.org/DocumentCenter/View/69406/2026-Tax-Sale-List-For-Web-1132026) redirect loop | Published Nov 4, 2026 event; seasonal notice; history/results/deed applications U | R0; account numbers mentioned in sale output, crosswalk required |
| T-WEL: [Weld tax-lien information](https://www.weld.gov/Government/Departments/Treasurer-Public-Trustee/Treasurer/Tax-Lien-Sale-Information) | Page links `https://weld.coloradotaxsale.com/`; explicitly a tax-lien site, not foreclosure/deed sales | 2026 concluded; list daily during final three weeks; county-held list expected Jan 15, 2027. Live redemption is not established by investor notifications | R0; seasonal calendar does not verify auction results or persistent lien status |
| T-LAR: [Larimer tax-lien sale](https://www.larimer.gov/treasurer/thirdparty/liens/sale), [county-held PDF](https://www.larimer.gov/sites/default/files/county-held-liens-12-3-2025.pdf) | Pages and four-page historical PDF. Annual advertising Excel described; certificate/account fields must be sampled before adapter design | Sale held Nov 19, 2026; list nightly in season. County-held PDF dated Dec 3, 2025, so historical | R0; no perpetual active-lien claim from an annual list |
| D-LAR: [Larimer treasurer's deed](https://www.larimer.gov/treasurer/thirdparty/liens/deed) | Page links current newspaper notices, pre-sale lists and [GovEase deed auction](https://liveauctions.govease.com/co/colarimertread/1452/browsestandard) | Advance notices available in principle; current record inventory/update SLA U | R0; actual 2026 rule/version reconciliation required before calculating deadlines |
| T-JEF: [Jefferson pre-sale procedures](https://www.jeffco.us/2432/Pre-Sale-Procedures) | Page describes downloadable delinquent spreadsheet, PIN and tax-lien total; links Zeus auction registration | Published Nov 12–13, 2026 event; annual list. History/results/current redemption U | R0; download payload unverified; no automated vendor interface verified |
| D-JEF: [Jefferson treasurer's deed](https://www.jeffco.us/4850/Jefferson-County-Treasurers-Deed) | Official indexed result describes 2024/2026 changes; direct page returned 403 | Current applications, dates and outcomes U | R0; source-stated existence, not verified current sale inventory |
| T-ADA: [Adams tax-lien page](https://adamscountyco.gov/our-county/elected-officials/treasurer-public-trustee/treasurer-division/tax-lien-sale/) | Published unredeemed/county-held lists; endorsement CSV/XLS/PDF links. [Unredeemed PDF](https://adamscountyco.gov/wp-content/uploads/2026/07/TPT-07.23.2026_UNREDEEMED-TAX-LIEN-LIST-072426.pdf) readable: tax-account strings, years, amounts. [CSV](https://adamscountyco.gov/wp-content/uploads/2026/08/TPT-Endorsement-List-2026-080626.csv) unsupported by web tool | Calendar Oct 26–Nov 6, 2026; unredeemed file dated July, not current certificate verification | R0; this source family's combined evidence supports list-based research, not real-time balances |
| T-GIL: [Gilpin tax sale](https://gilpincounty.colorado.gov/elected-officials/treasurer/tax-lien-sale), [county-held liens](https://gilpincounty.colorado.gov/elected-officials/treasurer/county-held-tax-liens) | Pages; county-held entries include certificate, account and amount; some entries require BOCC assignment approval | 2024 list remains prominently linked; current-year completeness and dates U | R0; preserve restrictions per entry, do not label every county-held lien available |
| D-GIL: [Gilpin deeds in process](https://gilpincounty.colorado.gov/treasurer-deeds-in-process) | Page with notice sections and auction rules | Returned page says no KIP notices; no dated future item verified, cache age material | R0; “none” on this page is not proof of countywide absence |
| T-GRA: [Grand tax liens](https://www.co.grand.co.us/129/Tax-Liens) | Page links `https://grand.coloradotaxsale.com/`, available list and tax-sale brochure | Published Nov 5, 2026 sale and Oct 2 registration/list opening; history/results U | R0; current auction data and redemption payload U |

**As-of-date rule:** every named November 2026 tax sale above is already in the past on November 29. A calendar's future-tense wording must not promote it into “upcoming.” The initial pass verified no individual future auction record; §14 adds a Larimer notice for December 9, 2026, with current availability still unconfirmed. January 2027 list-publication expectations are not property auctions.

### 5.4 Federal, state, GIS and listing sources

| ID / source | Verified offering | Access, history and refresh | Rights/cost and recommendation |
| --- | --- | --- | --- |
| HUD-REO: [HUD eGIS service](https://egis.hud.gov/arcgis/rest/services/cpdmaps/HudSfReo/MapServer), [layer 0](https://egis.hud.gov/arcgis/rest/services/cpdmaps/HudSfReo/MapServer/0), [query form](https://egis.hud.gov/arcgis/rest/services/cpdmaps/HudSfReo/MapServer/0/query) | Page/metadata: national single-family FHA REO offered for sale; layer 0 Step 6, layer 1 All, layer 2 block-group summaries. Fields include `CASE_NUM`, `ADDRESS`, `CITY`, `STATE_CODE`, dates and point geometry; **no verified price/bid/date-of-auction fields** | Anonymous directory/query form readable; JSON/GeoJSON, pagination/statistics, 10,000 response limit, EPSG:3857. Colorado count request failed; populated CO rows and JSON contract remain Pending | R1 factual-data candidate. $0 subscription evidenced by public access; no guaranteed rate/SLA. Do not treat All layer as active for-sale inventory |
| HUD-META: [official metadata](https://hud.maps.arcgis.com/sharing/rest/content/items/a54aff75cc0a42de8456cc36a7335663/info/metadata/metadata.xml?format=default&output=html) | Page states **September 2026 snapshot**, quarterly maintenance; geocoding can be street interpolation or ZIP+4 centroid and omits ungeocodable records | Historical snapshot archive U; metadata dates are mixed, so measure actual payload freshness before release | Attribution HUD; warranty disclaimer. [HUD publication standards](https://www.hud.gov/sites/documents/webpubstandards.pdf) support public-domain reuse of HUD-authored content, with external-content exceptions. Snapshot remains unsuitable for a “confirmed available now” badge |
| HUD-LIVE: [HUD program](https://www.hud.gov/program_offices/housing/sfh/reo/hwtosell), [HUD Home Store](https://www.hudhomestore.gov/) | Official program identifies Home Store as sale channel and notes buyer-priority periods | Program Page; Home Store listing payload not tested. Current deadlines/eligibility must come from listing; no permitted feed verified | Link current listings; no contractor photos, descriptions or live listing scraping |
| VA: [official acquired-property guidance](https://www.benefits.va.gov/homeloans/realtors_property_mgmt.asp) | Page directs to VRM and local MLS | National potential coverage, CO inventory/history/update SLA U; no public API verified | R1 agency guidance; contractor listing reuse Pending. Link only |
| USDA: [RD/FSA resale site](https://www.resales.usda.gov/resales/public/home) | Page: homes, multifamily, farms/ranches, auction/other disposition channels | National search described; CO rows/history/sale dates and documented API U | R1 agency factual-data candidate; listing/export rights and access contract Pending; link initially |
| GSA: [RealEstateSales.gov](https://realestatesales.gov/) | Page: federal real-property competitive sales, listings/auction formats | National potential coverage; no CO record, official JSON feed, history or fixed cadence verified | Agency facts potentially R1; site/contractor materials need review. Free browsing; bidder terms/deposits separate from research costs. Asset inventory/disposal proposal is not confirmed sale |
| SLB: [public bids for sale](https://slb.colorado.gov/public-notices/public-bids), [buy/sell](https://slb.colorado.gov/buy-sell) | Pages link disposal map and bid packets | Returned bids page says no current bids, last updated Dec 15, 2025; cannot establish current availability. Automated API U | R0 for sale-packet reuse. Prior audit's [auction-results link](https://slb.colorado.gov/public-notices/auction-results) is **oil/gas leases**, not surface-property sales |
| BLM/FR: [Federal Register API catalog](https://catalog.data.gov/dataset/federalregister-gov-and-api), [documentation](https://www.federalregister.gov/developers/documentation/api/v1) | Public documented API; existing `land-notices.ts` uses `/api/v1/documents.json` and county/title matching | Catalog Page. Current bounded API response not revalidated; app searches notices since 2015. Proposed sales, exchanges, leases and final actions require different treatment | R1 federal-authored notices; $0 subscription. Use official linked PDF for legal notice. Reuse existing adapter, not a parallel feed |
| OIT parcels: [Colorado public parcel layer](https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/MapServer/0) | Page: polygon base, `parcel_id`, `account`, county/FIPS, situs and assessor fields | Anonymous ArcGIS query capability; JSON/GeoJSON/PBF, 2,000 limit. Existing coverage measurement §4, county delivery dates vary | Existing source rights registry allows display/export. Directory has blank copyright, which alone is not a new statewide licensing determination; evaluate sharing/item terms before any new bulk cache |
| County assessor/sales/recorder | Existing open county sales and composite supply joins/value context; Boulder recorder [search guidance](https://bouldercounty.gov/records/recording/search-public-records/) supports document discovery | County-specific; recorder document copy fees, login and index depth U. NED/reception/deed are useful cross-references | Reuse current approved adapters; none proves present debt, title or listability. New recorder data/images require separate rights and access review |
| RentCast: [pricing docs](https://developers.rentcast.io/reference/billing-and-pricing), [API description](https://help.rentcast.io/en/articles/7992900-rentcast-property-data-api) | Legitimate national property/listing API; documented 50 free requests/month for development | Key/account required; no request made; short-sale verification and county completeness not established | R2, not an authoritative county feed. Quota cannot support broad daily inventory reconciliation; reuse/cache/commercial rights require current terms |
| ATTOM: [API pricing](https://www.attomdata.com/solutions/delivery/property-data-api/pricing/) | Foreclosure data product advertised; basic plans from $500/month, premium scope priced separately | No authenticated call; trial is temporary | R2; exclude from zero-subscription implementation |
| REcolorado/IRES and public listing sites | Earlier market audit establishes brokerage/MLS licensing constraints; current app uses links and aggregates | No new unrestricted property-level short-sale/price-history API verified here | Defer feeds; no Zillow/Realtor/Redfin scraping. Do not convert county price-cut percentages into parcel flags |
| Bankruptcy: [PACER pricing](https://pacer.uscourts.gov/pacer-pricing-how-fees-work), [fee FAQ](https://pacer.uscourts.gov/help/faqs/how-much-does-it-cost-access-documents-using-pacer) | Official court records access; $0.10/page and quarterly fees waived at $30 or less | Account required; no account/calls used. No free comprehensive Colorado bankruptcy-sale calendar verified | Access charges are not subscription charges but break a guaranteed-zero-cost claim. Court sale notice/order, property match and current status required; filing alone is not sale authorization |

### 5.5 Reuse conclusion

The clearest new structured reusable candidate is **HUD-authored REO factual GIS data**, subject to the response/freshness checks above. Existing federal notices and approved open county sales provide supporting context. **No county distress feed was confirmed both technically operational at record level and expressly reusable for automated public/commercial caching.** That is a remaining research/permission task, not evidence that such a feed cannot be obtained free.

Free viewing, open licensing, no-auth access, commercial use, export, storage and automation are separate properties. The source registry must record each, with reviewed date and evidence URL. Never copy an “open” designation from assessor GIS onto the trustee or auction vendor.

## 6. Advance opportunity intelligence and classification

### 6.1 What can be known before sale

- **Recorded NED:** establishes a public foreclosure proceeding when tied to the trustee case. In Colorado this is already a foreclosure filing; “pre-foreclosure” should be explained as **before sale**, never as proof of private mortgage arrears before a filing. Larimer's official [process description](https://www.larimer.gov/treasurer/publictrustee/foreclosures) supports this distinction.
- **Current trustee pre-sale notice/calendar:** can support a scheduled event, subject to later changes. An original sale date alone is insufficient after continuances.
- **Published delinquency list:** documents tax delinquency at its stated date. It is neither proof of a lien sold nor an offer to sell the real estate.
- **Tax-lien sale list:** can identify a certificate investment before bidding. Availability ends or changes with payment, removal, sale or withdrawal; it does not give possession rights.
- **Treasurer's-deed application/notice:** can identify a later tax-related auction before it occurs, when the county publishes an actual notice. An application without a date remains “application published,” not “scheduled auction.”
- **Repeated postponements:** display the count and source-observed changes. Do not infer motive, property value, seller willingness or an imminent private sale.
- **Lender purchase:** indicates a foreclosure outcome; it does not establish current lender ownership, possession or availability for purchase.
- **Licensed short-sale listing or price history:** could support future listing-based indicators, but is not currently available from an approved source.

### 6.2 Colorado legal process versioning

[HB24-1056](https://www.leg.colorado.gov/bills/hb24-1056) introduced a public-auction process before issuance of a treasurer's deed. [SB26-144](https://www.leg.colorado.gov/bills/sb26-144) subsequently revised it, applying to deeds issued on or after June 1, 2026 regardless of earlier lien/application/proceeding dates. These are separate from Public Trustee deed-of-trust foreclosures.

**Implementation implication:** store the source's exact interest offered, notice type and legal-process version. Do not hard-code a universal “three years then owner gets deed” rule, a universal redemption clock, or rules copied from older county FAQs. County pages can lag statutory changes. Published deadlines take precedence in the UI; any calculated deadline requires current rule validation, jurisdiction, triggering event and explicit “calculated” labeling. Unknown deadlines remain unknown. The audit recommends recording a conflict for review rather than resolving it silently.

### 6.3 Proposed record dimensions

Use independent dimensions rather than a single mutually exclusive status:

- `eventFamily`: trustee foreclosure / tax delinquency / tax lien / treasurer deed auction / REO listing / licensed short sale / government sale / court-authorized sale.
- `interestOffered`: real-property interest / tax-lien certificate / deed-option certificate / lease or mineral interest / unknown.
- `lifecycle`: notice / filed / scheduled / postponed / stayed / sold / deeded / redeemed / withdrawn / cancelled / rescinded / unknown.
- `availability`: upcoming / open / historical / unresolved / not offered.
- `verification`: official record / licensed explicit listing / derived indicator / unverified.
- `match`: exact parcel / verified account crosswalk / reviewed address match / approximate location / unmatched / conflict.
- `freshness`: current within source policy / dated snapshot / stale / source unavailable.

One parcel may have several cases and concurrent lien/foreclosure events. A cancellation of one case must not clear all other events.

### 6.4 User-visible classification rules

Every label requires a record identifier, official/permitted source link, record/publication date, observation timestamp and a short explanation. Derived labels also require input records, rule version and calculation time. These are proposed product rules, not assertions about any homeowner.

| Requested classification | Minimum supporting evidence | Exclusion or explanation |
| --- | --- | --- |
| **Confirmed upcoming opportunity** | Permitted official sale record with a future date/open offer window, known asset interest, no newer adverse status and sufficiently fresh verification | “Confirmed published opportunity; subject to change.” Tax-lien investments clearly separated from property offers. Historic HUD snapshot alone cannot qualify |
| **Active foreclosure** | Trustee case or recorded NED with case link and current active status | A low value, tax balance or old notice is insufficient. A stayed case remains a proceeding but is excluded from available auctions |
| **Scheduled auction** | Latest published event date/time, asset type and official auction link | Retain original and current dates. Unknown time displays date only; a past date with no outcome becomes unresolved, not sold |
| **Active tax lien** | Official certificate/unredeemed record and its as-of date | Label “unredeemed as of [date]” for snapshots. Not a property sale, and not necessarily a certificate currently assignable |
| **Confirmed short sale** | Explicit short-sale designation in a current permitted listing or official seller/lender sale record | Low price, foreclosure filing, price cut, long DOM or assumed negative equity cannot establish it. Lender approval still conditional unless explicitly evidenced |
| **Potential distressed property** | Specific permitted property-level indicator with exact explanation and date | Optional research-only, off by default. No current listing-based input verified. No inference about personal finances; no speculative homeowner score |
| **Bank-owned property** | Current corroborated title/ownership or explicit current lender REO listing | Foreclosure sold-to-lender alone gets “lender purchase recorded [date], current ownership unverified.” HUD is labeled “government-owned REO,” not a bank |
| **Completed sale** | Official result/actual sale date and outcome | Sale, certificate and deed milestones remain distinct; rescission can change the outcome |
| **Cancelled or resolved** | Explicit cancellation, withdrawal, cure/redemption, rescission or equivalent official case status | Preserve the exact resolution; cancellation does not prove debt paid. Source disappearance/outage never qualifies |
| **Government-owned property sale** | Official agency offer/notice with asset identity and offer status | Government/exempt ownership, a disposal proposal or a BLM exchange notice alone does not qualify |

Potential-upcoming opportunities should be a research view of documented notices/applications lacking a confirmed sale window. Keep them out of the confirmed count. “Pre-foreclosure” is a stage filter over sourced foreclosure cases, not a separate inferred population.

### 6.5 Valuation indicators

If a permitted asking/minimum-bid amount becomes available, a comparison can show `(reference value - price) / reference value`, with amount type, valuation date, reference basis and uncertainty. This is an arithmetic comparison, not proof of discount, equity, profitability, short sale or distress. Tax-lien principal and deed-option minimum bids must not be compared as if they were a home asking price. County assessed value and county actual value have different meanings; no silent substitution. Skip the comparison when value is unknown, as in the current Larimer/Grand composite.

## 7. Map filter and user experience plan

### Entry point and filters

Add **Distressed Property Intelligence** under the existing map layers/filter controls. Default to verified, sufficiently fresh real-property sale events and show a visible county-coverage summary. Tax-lien investments are a clearly labeled separate toggle within the feature.

| Filter | Proposed behavior and launch constraint |
| --- | --- |
| Foreclosures | Official active cases; include before-sale stages; stayed/postponed selectable |
| Pre-foreclosures | Label “Foreclosure filed, before sale”; explanation beside the option |
| Tax liens | Published unredeemed certificates; always show as-of date, not “homes for sale” |
| Tax-lien auctions | Separate certificate-event calendar; no property-purchase implication |
| Short sales | Unavailable with “No permitted listing feed connected” until evidence exists |
| Bank-owned / government REO | Separate owner categories; initially HUD dated snapshot, subject to validation |
| Upcoming auctions | Future latest dates; known asset interest; suppress stale/unknown statuses |
| Potential upcoming opportunities | Published applications/notices, research toggle, excluded from confirmed counts |
| Recently completed sales | Official outcomes; 30/90/365-day selector; do not duplicate ordinary recent-sales layer |
| Government sales | Actual official property offers, distinct from public-land ownership and mineral leases |

Additional controls: county/city, residential/commercial/vacant/other property class, reference-value range and basis, published outstanding tax amount, published minimum bid, auction-date range, status, freshness, evidence tier and parcel-match quality. Numeric filters need an “include unknown” option; null is not zero. County follows parcel jurisdiction; city should not silently use mailing city as municipal jurisdiction.

### Map/list/calendar interaction

- Distinct marker shape/icon plus color: foreclosure, tax certificate, deed auction, REO and government sale. Text/status remains available for color-blind users. Cluster distant points; expand to parcels at suitable zoom.
- Highlight a parcel only for an exact/validated match. Approximate HUD geocodes get an approximate point, not an authoritative parcel outline. ZIP centroids must not attach to whichever parcel contains that point.
- One searchable, sortable list coordinated with map selection: address, case/certificate, county, class, current date, published bid/tax amount, freshness and evidence. Default upcoming order; unknown dates last. No owner-name prospecting search.
- Show counts separately for events and distinct properties. Unmatched records remain in the list with “Location unresolved,” and are excluded from misleading parcel counts.
- Calendar supports current date, postponed events and historical outcomes; source edits replace the active occurrence while preserving prior scheduled dates in the event timeline. Calendar export, if added later, uses stable UID/sequence and cancellation updates.
- Selecting a matched event resolves its durable property ID to the **current** parcel key, invokes existing parcel selection and opens the existing inspector. Keep zoning, buildings, flood/environmental findings, terrain and development feasibility available, each with current coverage/rights limitations.
- In Listings and market availability, add event summary, interest offered, timeline, official notice/auction links, source publication/observation times, match explanation and an immediate recheck link. Do not build a parallel property inspector.
- Mobile uses the existing bottom-sheet pattern, with list/calendar as alternate views and reachable filter/source controls. Keyboard selection, screen-reader labels, focus management and adequate touch targets are acceptance checks.
- Report export checks rights independently and includes source/as-of dates. Archived or stale evidence must not look like a current auction offer in print.

### Empty, partial and stale states

Different messages are required for: no connected source; source access pending; source unavailable; partial/truncated feed; no matches in a successfully queried covered interval; unmatched location; dated snapshot; stale verification. Preserve last-known data with a visible age where retention is allowed, but exclude stale events from “confirmed upcoming.” Do not fill an empty map with synthetic opportunities or use a missing value as a distress flag.

## 8. Integration architecture and parcel matching

### 8.1 Small extension of the existing architecture

Proposed future flow:

```text
Official permitted export/API
  -> county/source adapter + field validation + rights check
  -> normalized immutable observations and event revisions
  -> case/certificate identity + parcel-match review
  -> current event projection + freshness/availability policy
  -> bounded map/list/calendar API
  -> existing LandApp parcel selection -> MapInspection -> current parcel findings
```

Add source-specific adapters beside current land-intelligence data adapters, rather than extending generic AI field discovery to interpret legal notices. Use the existing ArcGIS query/conversion utilities, source guards and market/parcel components. Extend `distressLinks()` for fallback links. Reuse `land-notices.ts` for BLM research; do not promote its county-matched results into parcel opportunities without a validated land description and sale-status record.

Proposed contracts (design only):

- **SourceContract:** county/FIPS, source URL/endpoint, coverage, timezone, schema version, verified fields, documented API limits, display/export/automation/cache/commercial rights, retention, attribution, terms URL/review date, publication cadence and maximum age.
- **Observation:** source and source record ID, case/certificate/deed references, raw status, notice/record dates, fetched time, source update time if supplied, normalized fact values, source URL and content hash. Retain raw evidence only when allowed; minimize stored personal data.
- **OpportunityEvent:** stable internal ID; source namespace + county + native case/certificate number; event family/interest; original/current date and date precision; source-specific lifecycle; amount/currency/type; resolution evidence; version.
- **ParcelMatch:** durable existing `propertyId`, original county identifiers including identifier type, match method/evidence, geometry version, review status and ambiguity reasons. Many-to-many event/parcel relation.
- **CurrentProjection:** latest allowed observations, active status, snapshot/freshness labels, explicit conflicts and coverage state. Never persist a summary without its evidence references.

Existing rights metadata covers display/export but is too coarse for automated long-term distress caching. Extend it with the capability fields above and enforce them server-side **before fetching or serving**, including reports. A local approval flag cannot create a license; it records an actual permission decision.

### 8.2 County-specific identifier plan

The statewide service exposes both `parcel_id` and `account`. Preserve both as strings. Do not strip prefixes/leading zeros or assume a universal digit count. Exact formats and sample crosswalks have not been validated for every county, so the table deliberately does not invent APN regexes.

| County | Observed key issue | Adapter contract required |
| --- | --- | --- |
| Boulder | Official deed notice uses an `R`-prefixed tax account; app parcel identity uses assessor parcel number | Verify account-to-`parcel_id` join through approved assessor/account mapping; one notice may cover multiple lots |
| Broomfield | Tax output refers to accounts; legacy recorded instruments can originate in former counties | Verify account/APN aliases and current county/FIPS; preserve original recording jurisdiction |
| Weld | County assessor records have parcel/account concepts; trustee case schema unverified | Explicit source field mapping; do not assume deed number is parcel number |
| Larimer | County-held/foreclosure families use independent certificate/case identities | Sample actual account/parcel fields; validate one-to-many links before public mapping |
| Jefferson | Tax page describes PIN; trustee cases separately numbered | Verify PIN formatting against composite and account aliases, plus condo/unit behavior |
| Adams | Unredeemed PDF contains `R...` and `N...` accounts; existing sales match `parcelnb` to parcel ID | Identify real-property versus other account types; use a verified account crosswalk rather than regex guessing |
| Gilpin | County-held entries expose `R...` accounts; situs absent on many parcels | Account/APN mapping first; legal multi-lot review where address absent |
| Grand | Accounts, assessor search and state parcels need a sampled crosswalk | Confirm current parcel/account key contract; do not match from tax calendar alone |

### 8.3 Match order and ambiguity handling

1. County/FIPS + exact typed parcel ID. Confirm geometry/jurisdiction and detect duplicate/multipart rows.
2. County/FIPS + exact account through an authoritative crosswalk. Preserve mapping version/date and multiple parcels.
3. Source reception/deed/legal identifiers joined through a permitted official index to parcel IDs.
4. Normalize situs using existing Colorado address parsing (house number, direction, street type, city/ZIP), retaining unit. Require candidate uniqueness and parcel corroboration. A normalized textual match alone does not prove identity.
5. Point-in-parcel can corroborate a high-precision address point. Do not accept street-interpolated/ZIP-centroid HUD points without address evidence; adjacent condos, shared addresses, rural routes, vacant land and parcel splits go to review.

Do not use owner names, mailing addresses or AI guesses as automatic joins. Do not silently snap to the nearest parcel. Exact case evidence and exact parcel evidence are independent confidence dimensions. A current official case may remain unmatched; an exact parcel match cannot make an old status current.

### 8.4 Deduplication and conflicts

- County + source namespace + native foreclosure/certificate ID identifies the case. Certificate year is part of identity where numbers repeat. Keep separate proceeding IDs even on the same property.
- Deduplicate mirrors/PDF/calendar entries using authoritative case references and normalized document hashes; store source observations rather than deleting conflicting evidence.
- Model one sale involving several parcels, or one parcel with several liens, without multiplying auction counts or dropping legitimate liens.
- Latest authoritative current-status record normally controls; retain effective and observed times so a newer download of an old PDF cannot override a newer case status.
- Quarantine contradictory statuses/dates/amounts. Never resolve “sold” versus “withdrawn” by fetch order or a speculative AI summary.
- Parcel splits/mergers require crosswalk review. Existing `propertyId` normalization is reusable, but the new county adapter must not use punctuation stripping that merges distinct county identifiers.

## 9. Refresh, persistence and resolved-opportunity handling

All cadences below are **proposals**, contingent on source permission and limits. They are not measured provider SLAs.

| Source/event | Proposed refresh | Display policy |
| --- | --- | --- |
| Foreclosure notices/current status | Daily; up to hourly within 48 hours of sale if permitted | Mark stale after 24 hours, and after 2 hours in the near-sale window; source recheck before action |
| Scheduled tax/deed auctions | Daily in publication season; near-sale refresh only as allowed | Latest official status and date; outage removes confirmed-upcoming eligibility when age limit exceeded |
| Delinquent/annual lien lists | At publisher cadence; daily change check during active publication if permitted | Always retain original as-of date; never update that date merely because the file was downloaded again |
| Annual county-held/unredeemed lists | Check weekly/monthly outside season; consume newer dated version | Dated snapshot, not current confirmation; redemption unknown unless separately sourced |
| HUD REO snapshot | Check metadata weekly; ingest only changed approved snapshot | Show coverage month prominently; quarterly snapshot never gains live-listing status from a recent fetch |
| BLM/government notices | Daily metadata check where permitted | Proposed/final/open/closed stages explicit; no calendar entry without a verified sale date |
| Assessor/value/geometry | Existing refresh policy plus parcel re-resolution on selection | Valuation date separate from case date; invalid/deleted/split parcel goes to review |

Implementation should use conditional requests where supported, small bounded requests, provider backoff, concurrency limits, schema validation, retries with caps and an adapter circuit breaker. A 403/login/CAPTCHA or changed terms disables that adapter and falls back to official links. Do not rotate identities or bypass controls.

Persist observations and revisions before publishing a new projection. Source contracts determine permitted raw/normalized retention; no universal retention duration is assumed. Proposed operational retention is short-lived raw responses, longer normalized event history, and immediate purge on required rights withdrawal, with exact durations set per source. If the provider prohibits historical storage, offer only compliant current viewing/links.

**Status transitions must be evidence driven:**

- Changed date -> update current schedule, keep prior date and postponement observation.
- Explicit withdrawal/cancellation/redemption -> remove that event from active default views, show resolved timeline.
- Explicit sale -> completed sale; later deed/ownership evidence separately recorded.
- Rescission -> invalidate sale outcome and re-evaluate current case; do not leave completed badge unqualified.
- Past scheduled date with no result -> unresolved, removed from upcoming; never auto-sold.
- Record missing from a partial list, failed request or source refresh -> unknown/stale, not resolved. A complete snapshot's omission is a removal signal requiring source-specific confirmation semantics.
- Reopened case -> new revision; preserve earlier resolution and related IDs.

The existing process-local caches are insufficient for durable history or cross-instance change detection. A small pilot could publish approved normalized versioned gzip artifacts using the repository's established import pattern, with storage rights and a rollback manifest. If actual auction freshness/history require scheduled shared writes, use the repository's existing server-side persistence approach after checking deployment and rules; provision no new database by default. Do not put raw county/PDF personal data in `public/` or assume serverless local disk persists. Server routes should query cached projections rather than each browser crawling a county portal.

## 10. Complexity, ongoing costs and zero-subscription decision

### Implementation effort

Estimates below are engineering judgment for one experienced developer using the current app, excluding agency response time, legal review and waiting for a real auction cycle. They are not fixed bids or vendor quotes.

| Work package | Complexity | Estimated effort after approval and required access |
| --- | --- | --- |
| Source contracts, small payload verification, crosswalk samples | Medium | 3–5 developer days; permission turnaround unknown |
| Extend existing official links/coverage messages | Low | 1–2 days |
| HUD snapshot adapter, matching and stale/source UI | Medium | 3–5 days |
| Event model, revision history, rights/freshness reconciliation | High | 5–8 days |
| Boulder permitted export adapter and account crosswalk | Medium–high | 4–7 days after source contract |
| Existing-map filter/list/calendar/inspector/report integration | Medium–high | 5–8 days |
| Regression, accessibility, county spot checks and changed-date/outage exercises | Medium | 3–5 days |
| Each additional county | Medium–high | 2–5 days with a clean documented export; 5–10 with permitted PDFs/manual review |

A useful HUD/Boulder pilot is approximately **5–8 developer weeks** once access is available. The full eight-county objective is approximately **9–17 developer weeks**, assuming no portal reverse engineering and no fundamental feed blockers. Waiting for agency approval can exceed development time. Some counties may remain links-only indefinitely.

### Operating-cost assumptions

| Cost | Pilot planning allowance | Eight-county planning allowance | Limit |
| --- | --- | --- | --- |
| Data subscriptions | **$0/month target** | **$0/month target** | Only free/approved sources; paid APIs and MLS excluded |
| Incremental hosting, scheduled jobs, storage and egress | $0–$25/month | $10–$75/month | Illustrative budget, not a checked provider quote; depends on current plan, request volume and artifact history |
| Public records/custom exports | $0 target | Unknown, not assumed zero | Some agencies charge reproduction/custom-query fees; decline or separately approve before incurring |
| Routine monitoring/manual verification | 2–6 hours/month | 8–20 hours/month | Planning estimate; annual list changes and permission/schema work cause spikes |
| Legal/licensing review | Variable | Variable | No external review purchased or priced |

Illustrative request volume: eight county adapters × four checks/day × 30 days = **960 checks/month**, before pagination, retries or documents. Hourly checks would be 5,760; endpoints per county multiply those totals. Shared snapshots avoid a request per map visitor. These are capacity assumptions, not permission to poll at those rates.

**Answer:** zero recurring **data subscription** cost is realistic for a limited, permission-cleared public-data service. Zero total recurring cost, real-time accuracy, statewide completeness and zero human maintenance cannot be guaranteed. If an essential county offers only paid custom export or prohibits caching/automation, retain links-only coverage rather than quietly introducing a paid/scraped feed.

## 11. Phased implementation roadmap and acceptance gates

Nothing in this section is implemented by this audit. Each phase is reviewable independently and should preserve existing parcel/map/engineering behavior.

| Phase | Deliverable | Exit checks / limits |
| --- | --- | --- |
| **D0: source clearance** | HUD bounded Colorado sample/count; Boulder export/rights; eight-county source contracts and match samples | Record display/export/commercial/cache/automation rights and fees; no paid activation. If no feed contract, adapter remains off. Confirm current statutes and notice types |
| **D1: useful research baseline** | Extend existing official links and coverage messaging; optional HUD dated snapshot after D0 passes | Actual Colorado HUD records verified; source coverage month visible; imprecise points cannot select wrong parcels. No unverified short-sale filter |
| **D2: Boulder pilot** | Event history, permitted foreclosure/notices adapter, tax/deed family separation, parcel crosswalk and basic map/list/inspector | Validate the reviewed sample, status meanings, multiple parcels and unknowns. Keep zero-match/unmatched/failed distinct. No new parallel inspector |
| **D3: lifecycle/calendar** | Refresh job, revision history, source health, current schedule, resolution handling and calendar | Observe or manually verify a real pre-sale/post-sale cycle; exercise postponement, withdrawal, redemption, rescission and source outage. No historical date displayed as upcoming |
| **D4: regional expansion** | Adams/Jefferson/Larimer, then Weld/Broomfield, then Gilpin/Grand according to cleared access | County-specific field contracts and regression samples; rights and refresh gates per source. County priority can change if usable exports arrive sooner |
| **D5: Colorado coverage program** | Inventory remaining 56 counties, publish supported-event matrix, consolidate shared vendor adapters only where licensed | No statewide-complete label without denominator and coverage evidence; distinguish trustee/judicial/tax pathways |
| **D6: optional listing/court data** | Separate proposal for licensed short sales/price history, broader bank REO and bankruptcy sales | New explicit approval if costs/contract scope change. Keep research indicators distinct from confirmed events |

### Validation plan for future implementation

1. For each adapter, review at least 20 records or all records if fewer, deliberately including active, changed, closed and unmatched cases. Confirm against official current records; samples cannot prove countywide completeness.
2. Test exact APN/account joins, leading zeros/prefixes, duplicate cases, same case across reports, condo units, rural vacant land, multi-parcel deeds and split/merged parcels. Release mapping only where the reviewed sample has no false-positive matches; report unmatched rate separately.
3. Verify timestamp semantics: source as-of, effective date, observed time, unknown time, Mountain timezone/DST, past/future dates and revisions. A newly fetched old PDF must remain old.
4. Test rights enforcement across map API, list, inspector, history and export; blocked source data must not leak through alternate routes or archived assets.
5. Exercise stale cache, partial feed, 403/CAPTCHA, malformed PDF/CSV/schema changes and source disappearance. The active-opportunity count must never grow because the source failed.
6. Verify the existing property inspection still works for distress and ordinary parcels, including zoning, buildings, flood/environment, terrain and feasibility. Record actual provider availability separately from UI tests.
7. Browser-test desktop/mobile map/list/calendar, keyboard navigation, panel scrolling, conflicting filters, multiple events and selected-parcel focus. Source tests or type checks cannot establish runtime appearance.
8. Before public release, complete a near-sale update and outcome reconciliation check. If the necessary update rate is not available, label the feature as published-notice research and omit “confirmed upcoming” claims.

## 12. Nationwide expansion approach

Use the same event/evidence model and source-contract registry, but add state/county legal-process profiles. Do not extrapolate Colorado's Public Trustee model: other states use judicial sales, sheriffs, private trustees, different tax-lien/deed systems and different redemption/notice rules.

Start with HUD's national factual snapshot and existing federal-notice support. Add counties with official open exports and parcel crosswalks; group by platform only to reuse parser code, never to assume shared licensing or status semantics. Add state-approved statewide feeds where a clear contract exists. National parcel coverage requires a separate audit: six configured state services are not nationwide coverage.

Maintain a public coverage matrix by county, event family, temporal coverage, last successful refresh, rights and parcel-match completeness. Track both event and property denominators; do not derive geographic coverage from the presence of a federal record in one county. Keep unsupported counties accessible through official links. If comprehensive nationwide listings/foreclosure delivery becomes a requirement, bring a separate licensed-provider cost/rights proposal for approval.

## 13. Outstanding decisions and stopping point

The initial D0–D2 proposal is refined by **§14.8–14.9**: first finish Boulder source clearance and current-status checks, then seek approval for a narrowly scoped notice-research pilot. HUD remains conditional. Defer nationwide completeness, paid sources, automated listing distress indicators and bankruptcy aggregation.

Unresolved items that must remain explicit:

- Current permitted county record exports/APIs, commercial display, caching, history and refresh limits.
- Actual HUD Colorado response/count, dataset-level rights cross-check and parcel-match sample.
- Exact county account/APN contracts and unmatched rates.
- Current future auction records and observed schedule/outcome changes.
- Current tax/deed rules where county pages lag 2026 law.
- A working Grand foreclosure discovery route; interactive portals blocked in this environment.
- Actual deployed infrastructure/cost envelope and browser behavior, neither tested for this research.

**STOP: this document completes the authorized audit and plan. No implementation is authorized by it. Wait for the user's explicit approval before changing application code, UI, data, configuration, dependencies or deployment.**

## 14. Boulder-first follow-up: record evidence, access diagnostics and revised plan

Follow-up performed **November 29, 2026**. No application changes or new data imports. Existing local assessor files were read to check a few published records; remote documents were inspected through public read-only web access. This is an evidence update, not an implementation or a production dataset.

### 14.1 Why requests failed: environmental and provider evidence separated

The earlier generic `fetch failed` diagnosis was incomplete. Capturing the nested error now shows:

```text
Node fetch https://example.com/
  AggregateError: code EACCES
  nested errors: code EACCES, syscall connect
Node fetch Boulder County foreclosure page
  AggregateError: code EACCES, syscall connect
Node fetch Colorado OIT parcel metadata
  AggregateError: code EACCES, syscall connect
curl.exe -I --max-time 12 https://example.com/
  curl (7): failed to connect to example.com:443
```

**Conclusion:** the sampled local clients cannot open outbound sockets in this execution environment. They received no provider HTTP response. This explains these shell failures; it does not diagnose the separate browsing tool's upstream failures. Changing HTTP clients did not restore local access. No sandbox elevation, proxy evasion, TLS-verification disabling or alternative-identity requests were attempted.

| Failure family | Actual observation | Proper conclusion / legitimate alternative tried |
| --- | --- | --- |
| Local Node/curl networking | Immediate socket-level failures, including neutral control | Environment restriction; do not mark county sources unavailable |
| Boulder trustee legacy redirect | County link through `www` failed; same public non-`www` `GTSSearch/AllReports.aspx` rendered report catalog | Canonical-host/session handling matters. Public report catalog is accessible; report payload remains unresolved |
| ASP.NET public session/report links | Public catalog's report links returned cache misses; direct public report URLs and legacy `.aspx` report path also tried | Tool cannot complete this browsing path; no evidence that residents cannot use it |
| XLSX files, Boulder and Jefferson | Web tool says unsupported spreadsheet MIME type | **Tool parser limitation, not a provider 400/403.** Published binary download URL is discovered; workbook rows are not yet inspected |
| Weld | Search/NED downloads returned 403 through web tool; other official report PDFs and court PDFs worked | Source-family-specific remote access issue. Use published static alternatives; do not classify all Weld data unavailable |
| Broomfield | Latest official PDF redirect loop; older October PDF returned 404 | Current browser/download check still needed; older indexed link may be retired |
| Grand | Official foreclosure hub link redirected to homepage; active-sales PDF route failed; separate delinquency PDF succeeded | Broken/stale foreclosure route does not invalidate treasurer's static publications |
| ArcGIS query responses | Documented bounded JSON/`pjson` parcel and HUD queries failed through both available web-tool surfaces | No successful current query payload; local matches below do not establish live service response |

The official Boulder [reports page](https://bouldercounty.gov/property-and-land/public-trustee/foreclosure/reports/) links the public [report catalog](https://bouldercountypt.org/GTSSearch/AllReports.aspx). The recovered catalog offers pre-sale, post-sale and continuance report categories. This is a meaningful improvement over the initial “embedded tool blocked” finding. Its public session URLs are transient and should never be persisted as source identifiers. The catalog does not itself provide records, a feed license or permission to reverse engineer its backend.

Available legitimate methods used: published county landing pages, exact linked files, canonical hostname/redirect checks, official legacy public paths, public report catalogs, court-published PDFs, recorder search UI, open-data metadata/terms, documented ArcGIS GET queries, published legal-notice search and existing local assessor crosswalks. Some indexed results were readable where their linked endpoint was not; those were retained as discovery leads rather than successful payload checks. No authenticated session, bidder account or restriction bypass was used.

### 14.2 Actual Boulder samples and successful parcel-identity matches

The [Boulder court legal-postings page](https://www.coloradojudicial.gov/courts/trial-courts/boulder-county/legal-postings) exposes free official Rule 120 notice PDFs. Two sampled documents include a trustee case reference as well as a court case number. These are usable evidence of **published foreclosure-related proceedings**, not proof that an order has issued, an NED is currently active or an auction is still scheduled.

The following four documents were read and their property identity compared with the existing county-derived assessor snapshot. No owner names, mailing addresses or allegations about individual finances are reproduced here.

| Sample / actual official document | Verified record facts | Successful match in existing app data | Strength and temporal limit |
| --- | --- | --- | --- |
| B1: [1624 Adkinson Avenue notice](https://www.coloradojudicial.gov/sites/default/files/2026-11/2026CV31012%20-%201624%20Adkinson%20Avenue%2C%20Longmont%2C%20CO%2080501.pdf) | Court `26CV31012`; trustee `26-28820`; issued Nov 4, 2026; response deadline Dec 2, 2026. Document's “Tax Account” field contains `120528430007` | Folio `120528430007`; account `R0104857`; situs `1624 ADKINSON AVE`; legal lot 7/block 1/Woodmeadow filing 5 | Exact folio plus situs/legal agreement. Source field label is misleading: the value matches the parcel number, not the `R` account. Dec 2 is a **court response deadline**, not auction date |
| B2: [1850 Folsom St unit 402 notice](https://www.coloradojudicial.gov/sites/default/files/2026-11/2026CV31040%20-%201850%20Folsom%20St%20402%2C%20Boulder%2C%20CO%2080302.pdf) | Court `2026CV31040`; trustee `26-28819`; issued Nov 12, 2026; response deadline Dec 9. Attachment identifies Horizon West condominium unit 402 | Folio `146329305027`; account `R0076385`; situs `1850 FOLSOM ST 402`; legal identifies unit 402/Horizon West | Reviewed exact unit + development/legal match. Not an APN supplied by the notice. There are **119 assessor account/address candidate rows** at the base address; dropping the unit would be unsafe |
| B3: [4876 Valkyrie Drive notice](https://www.coloradojudicial.gov/sites/default/files/2026-11/2026CV31088%20-%204876%20Valkyrie%20Drive%2C%20Boulder%2C%20Colorado%2080301.pdf) | Court `26CV31088`; situs and lot 6/block 5/Valhalla; response deadline Dec 18, 2026 at 9 a.m. | Folio `146309006005`; account `R0029922`; situs `4876 VALKYRIE DR`; same lot/block/subdivision | Reviewed address + legal match. No auction date or current order/status verified |
| B4: [152 High, Jamestown deed-auction notice](https://assets.bouldercounty.gov/wp-content/uploads/2026/05/tr-web-publication-notice-R0022066.pdf) | Account `R0022066`; certificate `17-0518`; deed file `25-006`; published notice for July 9, 2026 at 11 a.m.; lots 37–39/block 11/Jamestown | Folio `131919001031`; account `R0022066`; situs `152 HIGH`; same three lots/block/subdivision | Exact account crosswalk plus legal/situs agreement. This is a **historical published schedule**; sale, redemption and current ownership remain unverified |

**Matching provenance:** `data/land-intelligence/boulder/manifest.json` selects `snapshot-2026-11-02T03-46-28-403Z`; import timestamp `2026-11-02T03:46:36.892Z`; county source date `10/25/2026 4:00:39 AM`. Relevant existing gzip buckets are `33.json.gz` (B1), `4b.json.gz` (B2), `bd.json.gz` (B3) and `90.json.gz` (B4). They were read in place without edits or re-import. The record values above were checked directly, and bucket hashes were computed during the audit for reproducibility.

Existing durable app identities are therefore:

```text
B1 co:BOULDER:120528430007
B2 co:BOULDER:146329305027
B3 co:BOULDER:146309006005
B4 co:BOULDER:131919001031
```

These four successes establish a practical **notice → assessor account/parcel identity** path. They do not measure countywide match accuracy, establish present title, or prove that the current OIT geometry service still contains the same parcel. A current polygon read and map selection remain release checks. The local snapshot's production publication gate remains in place; this audit has not changed its permission status.

Additional Boulder discovery: the court index listed `2026CV31091` for 1636 Metropolitan Drive with a Dec 23 response deadline, but its PDF fetch failed. A corresponding local address record exists; **do not count it as a fully inspected notice match**. Other court PDFs were readable, demonstrating more sample supply, but were not promoted into automated matches or a coverage claim.

### 14.3 Boulder source routes: what can actually be acquired free

| Route | What is verified now | Access / reuse / remaining check |
| --- | --- | --- |
| Judicial legal-postings HTML and notice PDFs | B1–B3 are actual property-level samples with future procedural deadlines and successful identity matches | Anonymous public reading succeeded; no signup/payment. Production systematic extraction/display/storage rights not affirmatively established; see §14.6 |
| County trustee report catalog | Pre-sale/post-sale/continuance categories recovered via canonical public `.aspx` URL | Public catalog works; file delivery still needs ordinary browser/session validation. No JSON API or CSV export confirmed |
| [Tax-lien publication XLSX](https://assets.bouldercounty.gov/wp-content/uploads/2026/10/TR-tax-lien-web.xlsx) | Official tax-sale page links the workbook; web tool recognizes spreadsheet MIME | No row-level tax balance or schema verified. A standard binary-capable download in an authorized environment is required; no new spreadsheet library is needed merely to inspect it manually |
| [Treasurer's-deed auctions page](https://bouldercounty.gov/property-and-land/treasurer/taxes/treasurers-deeds/) | Public table has fields for account, first/last publication, auction date and notice link. Returned page contained **no populated current rows** | A useful potential structured HTML source, with B4 proving linked notice format. Empty returned table is not a verified countywide negative or proof of no upcoming auctions |
| [Recorder public search](https://boulder.co.publicsearch.us/) | Search UI is accessible; returned page says verified through Nov 23, 2026 | County [guidance](https://bouldercounty.gov/records/recording/search-public-records/) explicitly allows free viewing/downloading/printing of watermarked copies. Non-watermarked copies can cost money. No recorded NED image retrieved or automated export verified |
| Assessor account/parcel crosswalk | Existing snapshot yields exact account and folio relations. [Download page](https://bouldercounty.gov/property-and-land/assessor/data-download/) states 4 a.m. daily refresh and links CSVs | Current CSVs were not downloaded wholesale. Existing local evidence is dated; reuse/crosswalk version must be recorded |
| Official published legal notices | Court PDFs and B4 prove direct-publication routes. [Colorado Press Association notice search](https://publicnoticecolorado.com/) rendered its public search form | Newspaper search is an alternative discovery channel; no actual Boulder future-auction newspaper notice or republication license verified. Aggregator summaries are not substituted for original notice/status evidence |

The [assessor data manual](https://assets.bouldercounty.gov/wp-content/uploads/2017/02/ar-property-data-download-help.pdf) confirms the crosswalk contract: `Account_Parcels` links account `strap` to `folio`/`PARCELNO`; parcel identifiers are 12-character alphanumeric **text**, and relations can be one-to-many. It distinguishes real-property `R` accounts from mobile-home `M` accounts. This resolves a material initial-audit unknown for Boulder. It also warns that assessor ownership updates can lag recorded deeds, so ownership is not a live REO determination.

**Boulder upcoming-auction conclusion:** actual filed-notice research is demonstrated; a current, property-specific future trustee sale has **not** been independently confirmed from the trustee's latest record. Do not relabel B1/B2/B3 court response dates as auction dates. The upcoming-auction release criterion remains open.

### 14.4 Surrounding counties: recovered property-level samples

These sources were pursued after the Boulder checks. They improve acquisition evidence without claiming the counties are implementation-ready.

| County / official source | Actual sample verified | Match and availability status |
| --- | --- | --- |
| **Larimer:** county-linked [deed-notice directory](https://apps.larimer.org/treasuryfiles/Treasury_Deeds/) and [filled notice](https://apps.larimer.org/treasuryfiles/Treasury_Deeds/TD20260003_2604-%20Notice%20of%20Public%20Auction%20Letter%20and%20Posting_10%2013%202026.pdf) | `TD20260003`; application reception `20260038088`; account `0321583`; parcel `3029106016`; lot 16/block 2/Hiawatha Heights. Notice dated Oct 14, 2026 publishes auction **Dec 9, 2026, 10 a.m.**, and intent-to-redeem deadline Dec 2. Situs field refers to legal description | **Actual future published tax/deed auction** as of audit date. Separate current cancellation/redemption and parcel-service read not verified. Direct notice requires no account/payment; GovEase displayed sign-in/register UI, with no record-level status obtained. No minimum bid verified |
| **Weld:** [official report index](https://www.weld.gov/Government/Departments/Treasurer-Public-Trustee/Public-Trustee/Foreclosure-Reports), [Sep 2 pre-sale PDF](https://www.weld.gov/files/sharedassets/public/v/1/departments/treasure-and-public-trustee/documents/reports/public-trustee-reports/2026/pre-sale/2026.09.02-pre-sale-list.pdf) | Case `26-0224`, 3009 43rd Ave/Greeley, APN `095923221054`, scheduled Sep 2, 2026, published lender bid $270,000 | Historical, not current availability. Explicit APN makes a future exact match feasible, but no independent parcel response succeeded |
| **Weld:** [court notice](https://www.coloradojudicial.gov/sites/default/files/2026-11/26cv31293%20494%20PONY%20EXPRESS%20TRAIL%2C%20AULT%2C%20CO%2080610.pdf) | Index case `26CV31293`, trustee `26-0468`; 494 Pony Express Trail/Ault; APN `070711462018`; issued Nov 2, response deadline Dec 2, 2026 | Readable official alternative despite trustee/NED 403s. Preserve APN's leading zero. Court case field in body is blank, so court number provenance is index/filename. Not an auction or independently matched parcel |
| **Weld:** [Nov 18 continuance PDF](https://www.weld.gov/files/sharedassets/public/v/1/departments/treasure-and-public-trustee/documents/reports/public-trustee-reports/2026/cont-list/2026.11.18-final-cont-list.pdf), [Nov 25 pre-sale PDF](https://www.weld.gov/files/sharedassets/public/v/1/departments/treasure-and-public-trustee/documents/reports/public-trustee-reports/2026/pre-sale/2026.11.25-pre-sale-list.pdf) | Actual status/date table; pre-sale document reports **0 foreclosures** for that sale date | Proves the need to handle valid empty reports and status revisions. Flattened continuance text loses column positions: do not auto-assign its dates without layout validation. Linked NED PDFs for Nov 2/9/16 returned 403; alternatives above succeeded |
| **Grand:** [official delinquent-tax PDF](https://www.co.grand.co.us/DocumentCenter/View/24193/Delinquent-Real-Property-Tax-List) | 2025/prior delinquency publication for Oct 31–Nov 5, 2026 sale. Example `R209703`: Lakota filing 2/tract A/lot 4; tax $4,750.08 + interest $332.51 + other $32 = **$5,114.59** | Real account/legal/amount sample, no situs or independently verified parcel mapping. Historical publication, not current payoff or active offer. This PDF succeeds despite failed foreclosure discovery |
| **Adams:** [published unredeemed-list PDF](https://adamscountyco.gov/wp-content/uploads/2026/07/TPT-07.23.2026_UNREDEEMED-TAX-LIEN-LIST-072426.pdf) | Example account `R0173567`, tax year 2009, listed balance **$10,464.66**; header explicitly identifies account/year/balance | Dated July list; not a current payoff. Account-to-parcel join not independently verified. Public file works although report/search paths returned 403 |
| **Larimer:** [county-held lien PDF](https://www.larimer.gov/sites/default/files/county-held-liens-12-3-2025.pdf) | Example schedule `0393991`, certificate `18814`, year 1996; legal description identifies a portion of a Loveland lot | Historical Dec 3, 2025 publication. Preserve schedule leading zero. No current availability, payoff or independent parcel match |
| **Gilpin:** [pre-sale report](https://pt.gilpincounty.org/Report_Files/Pre%20Sale%20List%2011-20-25.pdf), reached through public report catalog | Case `24-04PT`, APN `171108407167`, 133 Wallens Place/Black Hawk; Nov 20, **2025** schedule; published lender bid **$440,800** | Actual property-level source, but old. A catalog rendered “today” can still serve last year's report; no current-status or independent parcel match |
| **Jefferson:** [delinquency publication page](https://www.jeffco.us/2442/List-of-Delinquent-Properties) | Actual [XLSX link](https://www.jeffco.us/DocumentCenter/View/59088/2025-Delinquent-Real-Property-Taxes-Jefferson-County-Colorado-09212026) for 2025 taxes; spreadsheet MIME recognized | Workbook not parsed; no sample claim. Page expressly says listed publication will not be updated, payoff amounts are not on payment portal, county-held list available by request. Linked newspaper-notice PDF returned 404 |
| **Broomfield:** current linked delinquency PDF and older indexed PDF | Current Nov 3 link redirects in a loop; old Oct 30 link 404 | No new property-level sample verified. Ordinary browser/download or an alternate office-published file remains necessary |

The Larimer notice is the strongest newly recovered **future auction document**, while Boulder is the strongest **demonstrated matching** case. Neither alone meets all release requirements. The Larimer notice's procedural deadline is transcribed from the published form; this is not a legal deadline calculation or a statement that redemption has not occurred.

### 14.5 Government-owned property records

[HUD Home Store](https://www.hudhomestore.gov/) was readable anonymously, but its dynamic listing results were not exposed through the tool. It displayed a maintenance announcement for November 29; this is an additional temporal availability factor, not a finding that HUD inventory is unavailable. The bounded Colorado HUD GIS count query still failed through the tool. No verified Colorado HUD property row or parcel match was obtained; maintain the §5 snapshot candidate rather than inventing sample listings.

Official USDA/GSA/State Land Board routes from §5 remain valid discovery avenues. Searches did not produce a new verified current Boulder/surrounding-county government sale record. This is **not** evidence of no inventory. Contractor/broker/aggregator “government seller” labels were not adopted as authoritative free listings. Tax foreclosure/deed notices also do not establish that government owns the property.

### 14.6 Reuse permissions: confirmed scope and unresolved scope

| Source family | Confirmed permission/access evidence | Production reuse decision |
| --- | --- | --- |
| **Boulder Open Data Catalog datasets** | [County terms](https://bouldercounty.gov/government/open-data/terms-of-use/) expressly permit royalty-free use, modification and distribution for lawful purposes, with attribution/no endorsement, subject to dataset exceptions. The license hyperlink resolves to [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), which allows commercial sharing/adaptation with its conditions | **Affirmative open-license route for covered catalog datasets.** Page text confusingly includes “CC0 4.0”; linked license and attribution requirements indicate BY 4.0, not a CC0 waiver. Verify particular item's exceptions |
| **Assessor CSVs / crosswalk** | County publishes downloads and manual; a catalog item titled [Assessor's Property Data](https://opendata-bouldercounty.hub.arcgis.com/documents/d39100d04be34354b97ad52874f5e7d4/about) was discovered but its JS item/metadata details were unreadable | Need item-scope confirmation before treating catalog permission as covering every CSV. Do not change the existing publication flag based on the title alone |
| **Boulder trustee/tax/deed publications** | Public access and sampled notices demonstrated | No affirmative license/terms covering systematic retrieval, map display, normalized storage or commercial use found. Catalog license does **not** automatically apply to every county webpage or GTS vendor record |
| **Court notice PDFs** | Public reading succeeded. [CJD 05-01, effective Nov 9, 2026](https://www.coloradojudicial.gov/sites/default/files/2026-11/CJD%2005-01%20Amended%20Effective%20Nov.%209%202026%20A11Y%20WEB.pdf), distinguishes public access, remote access and compiled/bulk data | §4.30 generally withholds bulk CMS data; §4.40 provides a request process for compiled/aggregate data, normally no more often than monthly absent agreement. Those provisions are **not an automatic prohibition on reading posted notices**, nor an affirmative recurring republication license. Confirm the narrow posted-notice use with the records custodian; no court-database harvesting proposed |
| **Recorder images** | County explicitly permits free watermarked view/download/print | That access permission does not expressly authorize commercial rehosting, bulk image extraction or removal of watermarks. Prefer fact references and official links; archive/automation terms pending |
| **Larimer, Weld, Adams, Grand, Gilpin documents** | Actual anonymous file access succeeded as specified above | Public download is demonstrated; source-specific commercial/display/cache/automation clearance is not. General county GIS licenses do not clear these separate record families |
| **HUD-authored factual data** | [HUD publication standards](https://www.hud.gov/sites/documents/webpubstandards.pdf) provide public-domain reuse basis with external-content exceptions | Strong reuse route, but actual Colorado record delivery/matching remains unproven. Contractor photos, MLS descriptions and branding excluded |

**Do not conflate missing permission evidence with a legal conclusion that facts cannot be reused.** The release requirement here is a recorded, defensible basis covering the intended use. Attribution is not itself a license; public-record inspection rights and automated feed rights are separate. Explicit existing license terms can supply clearance without a new permission letter when their scope is established.

No county or court custodian was contacted and no permission was newly granted during this follow-up. The user requested research, not messages to outside parties. Therefore it would be inaccurate to label the entire distress feature “permissions confirmed.”

### 14.7 Implementation-readiness ranking

**Ready means all five checks pass:** actual records acquired, reliable parcel match, usable freshness/status, clear rights, and maintainable permitted delivery. No new distress feed passes all five yet. Rank below is order for completing validation, not approval to implement.

| Priority | Source | Actual records | Parcel match | Time/status evidence | Rights / final blocker |
| --- | --- | --- | --- | --- | --- |
| **1** | Boulder posted court notices + assessor crosswalk | Yes, B1–B3 | **Three reviewed identity matches** | Current published proceedings; future response deadlines, not confirmed auctions | Posted-notice reuse/automation scope and current-case reconciliation |
| **2** | Boulder treasurer deed page/notices | Yes, B4 historical | **One exact account/legal match** | Current returned table empty; no future Boulder auction confirmed | Notice reuse; find and validate a current record or honestly ship no current events |
| **3** | Larimer deed notices | **Yes, actual future notice** | APN/account supplied; independent join pending | Dec 9 published date; cancellation/redemption unknown | Rights, parcel response and current official auction status |
| **4** | Weld public report PDFs + court notices | Yes, actual pre-sale/status/court samples | APNs available; independent join pending | Multiple dated revisions; current NED payloads blocked, layout parsing needed | Rights, matching and a completed current-status check |
| **5** | Boulder tax-sale XLSX | Linked recognized file, rows pending | Crosswalk already demonstrated with separate Boulder notice | Seasonal publication; November sale has passed | Binary-capable sample inspection, row mapping and reuse |
| **6** | Grand/Adams delinquency and unredeemed PDFs | Yes, actual account/amount samples | Account crosswalk pending | Dated publications only | Rights, join and newer payment/redemption status |
| **7** | Larimer county-held / Gilpin pre-sale | Yes, actual samples | Join pending | Verified samples are from 2025 | Fresh source and reuse terms before active labels |
| **8** | HUD GIS REO | Metadata only for this scope | None | Quarterly snapshot; CO population unverified | Record response/match; do not prioritize ahead of proven Boulder samples |
| **9** | Jefferson tax XLSX / Broomfield PDF | Jefferson download discovered; Broomfield unresolved | None | Static annual publication | Payload, join, reuse; retain official-link support |

### 14.8 Maximum useful scope with zero recurring data subscriptions

**Demonstrated research capability:** free inspection of selected official foreclosure-related notices, linkage of four Boulder properties to existing parcel identities, dated tax/lien amounts in several counties, and identification of a published future Larimer tax/deed auction. This is substantially more useful than a links-only directory, but remains a bounded research result.

**Maximum defensible initial product after source clearance and explicit implementation approval:**

1. A Boulder **published property notices** map/list with typed proceeding/deed events, source links, original dates and reviewed parcel matches. Existing zoning, risk, terrain, value and feasibility context remains available through the current inspector.
2. A distinct seasonal **tax-delinquency/tax-lien research** view from approved XLSX/PDF publications, with amounts labeled by publication date. Never claim a published amount is today's payoff.
3. An **upcoming published auctions** calendar only where a current official property/date/status record passes verification. Larimer provides an actual candidate; Boulder court deadlines are excluded. Manual current-status review is acceptable for an initial small pilot and must be dated/labeled.
4. Event tracking with postponement, resolution and “current status unverified” states. A notice remaining online is not enough to keep it active.
5. Regional expansion using the recovered county files rather than requiring every interactive portal to expose an API. Governed manual file import is a valid future route where unattended delivery is not cleared.
6. Optional HUD dated snapshot once actual Colorado rows and reliable matches are obtained. No active listing price, photos, nationwide bank REO or licensed short-sale claims.

No paid feed is technically necessary for this limited scope. **Automatic comprehensive coverage is not demonstrated.** Data subscriptions can remain $0; agency custom-export fees, infrastructure and human verification remain separate costs. Periodic manual checks and publication-based imports are the tradeoff for avoiding commercial feeds. Do not budget away that work or market the result as real-time.

### 14.9 Revised game plan and remaining approval evidence

The previous broad implementation schedule is subordinate to the following evidence gates. These are next steps to review; no app implementation has started.

| Step | Concrete work | Evidence required before moving on |
| --- | --- | --- |
| **A — finish Boulder clearance** | Establish whether catalog terms cover the account crosswalk and whether narrowly extracting posted county/court notice facts is permitted for public/commercial map display and caching | Saved terms/item scope or custodian response; exact allowed fields/retention/cadence; no inference from a county logo or generic footer |
| **B — validate ordinary delivery** | From an authorized network/browser session, download the official tax workbook and a current trustee pre-sale/post-sale/continuance sample using published controls. Inspect only bounded rows/files | Real file schema, publication timestamp, deterministic account/APN join; record any login/terms and costs. Existing tool MIME/session failures must not be recorded as source unavailability |
| **C — complete current parcel/status checks** | Recheck B1–B4 parcel identities against current geometry; verify a currently scheduled Boulder auction if one is published. Verify Larimer `TD20260003` against latest county/auction status and its parcel | Current record URLs, timestamp, exact join, allowed interest offered and latest status. No event becomes “confirmed upcoming” from a response deadline or old notice |
| **D — present narrow pilot for approval** | Review the cleared source list, actual sample set and coverage/status wording for Boulder notice research, plus any separately cleared auction source | User approval **before** application/UI/config/data changes. If rights/delivery remain unresolved, continue audit or retain links-only scope |
| **E — implement approved pilot only** | Future work: existing map/list/inspector integration, rights/freshness enforcement, reviewed record workflow | Tests and browser/source checks specified in §11; no automatic regional scope expansion |
| **F — expand by evidence** | Larimer/Weld first, then Grand/Adams tax research, then other counties based on actual readiness | Each source independently passes access/sample/match/status/rights checks |

**Prepared source-clearance request, not sent:** ask the Boulder Treasurer/Public Trustee for an existing public CSV/XLSX/PDF or documented read-only feed covering case number, NED/recording date, account/APN, situs/legal, current/original sale dates, published bid and resolution. Ask which published report controls current status, permitted refresh rate, and whether normalized factual republication/commercial display/caching/history are allowed with attribution. Request existing materials only and **no fee-bearing work without a quote and separate approval**. Ask the assessor/open-data contact to confirm the catalog item's coverage of `Account_Parcels.csv`. Ask the court records custodian specifically about a small posted-Rule-120-notice index, distinct from bulk CMS access. Contact details and public feedback/records channels are on the linked official pages; no contact has occurred.

**Approval evidence checklist:** actual Boulder notice samples **passed**; four dated snapshot identity matches **passed**; independent current geometry **pending**; current Boulder property-specific auction **pending**; actual future regional published auction notice **passed (Larimer)**; current cancellation/redemption **pending**; Boulder workbook rows **pending due tool format/network limits**; open-catalog license text **confirmed within its scope**; source-specific distress reuse/automation **pending**.

**STOP — audit only. This follow-up does not authorize implementation. Obtain the user's explicit approval before any application changes.**


## 15. Controlled Phase 1 implementation and live verification

**Authorization update, November 29, 2026:** the user approved a controlled reusable implementation. That approval supersedes the earlier audit-only implementation stops; it does not approve public deployment, activating restricted sources or additional costs. The audit and section 14 are retained as the research record. See [the Phase 1 implementation and verification report](./DISTRESSED_PROPERTY_PHASE1.md) for the current operating contract and blockers.

The local app now includes a Distressed Property map filter/legend, searchable property/case list, upcoming auction agenda, parcel inspector integration, common statewide record/status model, eight county normalization adapters, source-specific flags and clearance ledger, approved-snapshot caching and bounded CSV/XLSX/PDF review. Postponements, cancellations, resolutions and conflicting source observations follow source-effective dates; no outcome is inferred from an elapsed sale date. All 11 candidate distress sources remain disabled. There are no fabricated/seeded opportunities and no enabled distress publication feed.

### Independent live parcel matches now passed

The existing authorized local Next.js server reached the official Colorado GIS Public Parcels service and returned these exact county/APN geometries on November 29:

| County/APN | Live service locator | Returned address |
| --- | --- | --- |
| Boulder / 120528430007 | co:831761 | 1624 ADKINSON AVE, LONGMONT |
| Boulder / 146329305027 | co:814838 | 1850 FOLSOM ST 402, BOULDER |
| Boulder / 146309006005 | co:718102 | 4876 VALKYRIE DR, UNINCORPORATED |
| Boulder / 131919001031 | co:730302 | 152 HIGH, JAMESTOWN |

All four exact-match API calls returned HTTP 200 and validated polygon geometry. This upgrades section 14's pending independent current-geometry gate to **passed for these four samples**. It does not establish current auction status or notice-republication rights. Unit 402 was preserved. Durable matching uses county + APN, not these service OIDs.

The earlier shell-level external EACCES failures therefore do not establish provider failure. Actual server-to-provider access is demonstrated for the existing permitted parcel service. Access to other unapproved feeds has not been inferred from that success.

### Additional free-source findings

- [Boulder's official report landing page](https://bouldercounty.gov/property-and-land/public-trustee/foreclosure/reports/) was retrieved again. Its linked session-based report portal remained inaccessible through the research tool after redirect. This remains a tool/path-specific failure, not a provider-wide unavailability claim.
- [Larimer's deed page](https://www.larimer.gov/treasurer/thirdparty/liens/deed) links [official auction reports](https://www.larimer.gov/treasurer/thirdparty/liens/deed/treasurers-deed-auction-reports). The reports page exposes March 2025 links and warns that dates/lists may change through sale and rescission. It does not freshly confirm the audit's December 9, 2026 property notice.
- The bounded Colorado HUD query still could not be retrieved through the research tool. HUD remains a disabled candidate.
- No agency has been contacted, and no new source-specific distress reuse permission was obtained. Activation ranking remains Boulder court notices after clearance, Boulder trustee/tax exports, Larimer/Weld, remaining surrounding sources and HUD/additional counties. Live parcel matching is now demonstrated infrastructure, rather than a distress-feed activation blocker for the four Boulder examples.

### Completed checks and release limits

The Phase 1 report records the full test count and commands, clean repository TypeScript validation, running CSV/PDF preview checks and the live parcel responses. Disabled sources cannot be saved into the map even after a successful file preview; approved sources require both recorded clearance capabilities and their specific activation flag. No generic proxy, paid service, new dependency, server upload storage or deployment was introduced.

Desktop/mobile browser checks were attempted with Chrome and Edge. Both crash before loading the app because GPU subprocesses fail with Windows access denied (-1073741790), then browser exit 2147483651. Desktop/mobile layout, map rendering and interaction are **not passed**. The reusable local smoke-check script is provided for an authorized browser-capable environment; no sandbox restriction was disabled.

**Costs incurred: $0. Recurring data subscriptions: $0. New purchased infrastructure: none.** Existing hosting usage and human review time are unmeasured, not asserted to be zero.

**Current stop:** no public deployment, restricted-source activation or additional cost without explicit approval. Finish browser checks and obtain a narrow source's access/reuse evidence before presenting its concrete activation review.


## 16. Boulder Phase 2: current local delivery and remaining gates

**November 29, 2026 update:** [the Phase 2 report](./DISTRESSED_PROPERTY_PHASE2.md) is the current implementation/verification record. The user authorized Boulder implementation to the extent supported by access and reuse rights, with no restricted-source activation, Phase 3 or public deployment.

Phase 1 was audited first and reused. One distinct, development-only corpus now serves **eight manually reviewed factual observations from seven official notices**, associated with **seven live parcel geometries**. It contains six Rule 120 proceedings and two historical tax/deed events. The map/list/inspector share those records; the upcoming auction calendar contains **zero confirmed events**. No current delinquency/payoff list, NED export or newly resolved case is claimed.

The corpus uses a documented **facts-only reuse assessment**, based on the U.S. Copyright Office's facts/expression distinction and the court's public-access policy, rather than a new provider license. The report records that inference and its limits. Full text, PDF rehosting, bulk CMS access, arbitrary imports and automated notice fetching are outside that clearance. All original 11 provider sources remain disabled. The distinct local corpus is also blocked in production even with every flag enabled.

The local corpus includes the court notices for Buckingham condominium 4J, Cowley Drive and Peak to Peak Highway, plus two separate historical events reported in the Jamestown notice. The six stronger notice associations rely on APN/account/legal evidence; Peak to Peak remains explicitly labeled as a weaker reviewed-address association. Property identity/geometry is independent of notice association and current proceeding status.

Latest live check completed 2026-11-29T22:36:25.509Z: all seven exact APN lookups and the existing parcel-detail API returned HTTP 200. Four original locators remain co:831761, co:814838, co:718102 and co:730302; the new ones are co:851111 (Buckingham), co:765144 (Cowley) and co:714882 (Peak to Peak). Folsom unit 402 and Buckingham unit 4/building J were preserved through the reviewed crosswalk.

Phase 2 also fixes unsupported parcel-less case-wide status propagation, detects conflicting auction times, labels original principal separately from bids/balances, and enriches records through the existing parcel cache. Client refresh reloads the corpus/settings and permitted parcel matches; it never turns that into a current court/auction-status check.

The canonical trustee report catalog was recovered again, but linked pre/post-sale/continuance payloads failed through the research tool. The tax-lien XLSX, current outcomes and broader feed reuse remain unresolved. The unresponsive Metropolitan Drive PDF was not fabricated or added. No agency contact or fee-bearing request occurred.

**Verification:** 237 regression tests pass, including 34 distress tests; whole-repository TypeScript passes; read-only real-data validation passes for eight observations/seven parcels and the existing detail API. Desktop/mobile browser execution is still blocked by Windows access-denied GPU subprocess crashes, including a software-rendering retry. The updated smoke script supports an explicitly supplied authorized CDP browser, but no such session was available; no visual/touch signoff is claimed.

**Additional costs: $0; recurring data subscriptions: $0; new purchased infrastructure/dependencies: none.** Existing compute and human review time are unmeasured. Phase 3/public release remain stopped; finish browser checks and source-specific delivery/status/reuse clearance before a broader feed or public launch.


## 17. Phase 3 map and discovery follow-up

The user approved Phase 3 UI/UX work. The existing layer, panel, calendar, source gates and inspector were extended with clustering, unique-parcel markers, exact parcel outlines, shared discovery filters, calendar status/month views and classified financial context. The reviewed corpus remains eight records on seven parcels, with no confirmed upcoming auctions. Production and unresolved-source safeguards are unchanged.

See [the Phase 3 report](./DISTRESSED_PROPERTY_PHASE3.md) and its linked regression, real-data, performance and failed-browser artifacts. Browser screenshots and desktop/tablet/mobile interaction checks remain unverified; no deployment or Phase 4 work occurred.

## 18. Phase 4 monitoring follow-up

The approved Phase 4 extended the existing observation model, hook, source store and map/list/calendar/inspector with browser watches, deduplicated history, monitoring filters and permission-gated refresh coordination. Source rights and production safeguards are unchanged; no provider automation was activated. See [the Phase 4 report](./DISTRESSED_PROPERTY_PHASE4.md) for current counts, test artifacts, limitations and the Phase 5 approval gate.

## 19. Phase 5 regional follow-up

Five court-hosted Weld factual summaries were added through the existing finite development-only review path. All five exact parcel/inspector matches succeeded, including two independently reviewed legal crosswalks. Larimer, Broomfield and Gilpin research samples also matched, but county feed reuse/current-status gates remain unresolved. Larimer and Weld county website restrictions were verified; their original provider feeds remain disabled. The December 9 Larimer notice is not a current auction confirmation. See [Phase 5](./DISTRESSED_PROPERTY_PHASE5.md) for per-county evidence, counts, diagnostics and tests, and [unsent request drafts](./DISTRESSED_PROPERTY_PHASE5_PERMISSION_REQUESTS.md). Stop before Phase 6.


## 20. Final consolidation: Phases 6 and 7

The current authority is [DISTRESSED_PROPERTY_FINAL_AUDIT.md](DISTRESSED_PROPERTY_FINAL_AUDIT.md), with implementation details in [DISTRESSED_PROPERTY_PHASE7.md](DISTRESSED_PROPERTY_PHASE7.md). The development app contains 18 dated observations across five counties, 16 observations on 15 mapped parcels, two list-only records and zero confirmed upcoming auctions. Full parsed-publication review counted 804 research-only county entries; 285 of 452 technical APN checks returned unique geometries. These research entries are not enabled opportunities. All 64 counties have a consolidated coverage entry; statewide data completeness is not claimed.

Final regression: 292 tests passed; TypeScript passed. Browser/device verification and screenshots remain blocked. Five finite local corpora retain development-only restrictions; 13 provider sources remain disabled and no automated distress collection is enabled. No permission request, expenditure, public deployment or further phase was authorized by the report. See the final audit for verified contacts, draft requests, costs and release gates.
