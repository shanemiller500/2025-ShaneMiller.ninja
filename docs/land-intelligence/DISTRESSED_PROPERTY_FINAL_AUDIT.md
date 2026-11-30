# Colorado Distressed Property Intelligence - Final Audit

November 29, 2026, America/Denver. This consolidates all seven phases and supersedes their current-state summaries while preserving their historical evidence.

## Release decision

**Not ready for public distressed-data launch. No deployment approved or performed.**

The existing application now offers a coherent local review experience, supported by passing unit/component/API checks. It does not yet offer a verified statewide current-auction feed. Browser/device verification is blocked, most providers remain uncleared, some associations remain weak or absent, and provider-backed latency is not proven suitable for the deployment target.

| Final measure | Evidence-based result |
| --- | --- |
| Integrated data | 18 dated observations across Boulder, Weld, Dolores, Montezuma and Denver |
| Map coverage | 16 observations on 15 distinct parcel geometries |
| List-only | Two observations without a safe parcel reference |
| Current opportunity verification | Zero confirmed upcoming auctions; 16 current-status-unverified observations |
| Historical coverage | Two historical Boulder tax/deed observations; not a complete sale/title history |
| Source capabilities | Five finite development-only corpora; 13 disabled provider sources; zero automated collection |
| County inventory | All 64 represented; five have local factual records, 59 have no active distress ingestion |
| Complete county publications reviewed | Clear Creek 403 entries; Lake 348; Broomfield 53 - 804 entries total, research-only |
| Complete available-APN check | 452 queries processed; 285 unique-geometry passes; 167 safe rejections |
| Regression | 292/292 Land Intelligence tests, 27 files; TypeScript passed |
| Browser/device verification | Blocked; no screenshots or device signoff |
| Incremental data subscriptions / paid APIs | $0 / $0 |
| New infrastructure or dependencies | None |

Counts are not additive: a publication entry, an observation, a case, a technical APN join and a unique parcel are different measures. A geometry match does not establish current ownership, current delinquency, sale authorization, legal-interest allocation or investment availability.

## Seven-phase delivery history

| Phase | Delivered functionality and evidence |
| --- | --- |
| [1](DISTRESSED_PROPERTY_PHASE1.md) | Map overlay, searchable list, auction agenda, exact parcel inspector integration, adapter/import and capability-gate foundation. Initially no source activation; report recorded 230 passing tests |
| [2](DISTRESSED_PROPERTY_PHASE2.md) | Eight Boulder facts / seven parcel identities; public-notice factual assessment and development-only scope; financial/date distinctions. Report recorded 237 tests |
| [3](DISTRESSED_PROPERTY_PHASE3.md) | Category markers/highlights, clustering, shared filters, calendar modes and inspector financial/source history; report recorded 257 tests |
| [4](DISTRESSED_PROPERTY_PHASE4.md) | Local watches/history, evidence fingerprints, monitoring filters, lifecycle and refresh/backoff; report recorded 269 tests |
| [5](DISTRESSED_PROPERTY_PHASE5.md) | Five Weld facts; regional research and permission drafts; report recorded 277 tests |
| [6](DISTRESSED_PROPERTY_PHASE6.md) | Three Dolores/Montezuma facts; 64-county discovery inventory; ordinary parcel recovery safeguards; 16 observations / 14 parcels; 283 tests |
| [7](DISTRESSED_PROPERTY_PHASE7.md) | Complete three-publication analysis, full APN checks, two GSA announcements, acquisition/sensitivity calculations, discovery and accessibility refinements, final consolidation; 18 observations / 15 parcels; 292 tests |

Historical test totals are those recorded in each phase, not an assertion that the suite grew monotonically by the number of feature tests. The final run is the authoritative present result.

All work extends the same map, county adapters, record model, list, calendar, monitor, property inspector and caches. No duplicated application, database, watchlist or scheduler was created.

## Functionality available locally

- Map-first discovery with category markers, shared-footprint parcel counting, clustering, zoom-dependent outlines, selected-parcel synchronization and existing inspection.
- Search/filter by county, reported locality/property type, kind/status, verification, valuation and published amounts. All 64 counties selectable with coverage disclosure.
- Actual auction dates remain separate from court response deadlines. Calendar supports published upcoming, postponed, cancelled and historical schedules; calendar placement never confirms a sale.
- Watches, observed history, recently observed changes and changed auction schedules, using browser-local storage and canonical evidence revalidation.
- New seven-day document-date filter, distinct from browser discovery time; confirmed-auction and published-proceeding views.
- Official source links, document/effective/observed/verified timestamps, notice association and geometry-check provenance.
- Existing assessor values, comparable sales, recorded sales, tax data, building/land facts, zoning, development screening, environmental/flood and engineering sections, subject to each source's actual coverage and existing rights gates.
- Existing ownership/rental/residual-land calculators plus acquisition subtotals and three explicit user-assumed price scenarios. Unknown costs stay unknown; valuation-derived price defaults are labelled assumptions.
- Printable report parity for scenarios, provenance, unknown-cost fields and arithmetic outputs.
- CSV/XLSX/PDF preview and governed import contract. Saving is unavailable for uncleared providers and the finite read-only corpora.

Only source-evidenced status changes can reconcile a proceeding. Missing rows, elapsed deadlines, a filed motion, a geocoder pin, a tract statistic or an original loan amount never establishes foreclosure completion, sale, equity or a discount.

## Actual application observations

| County / corpus | Observations | Distinct mapped parcels | Limits |
| --- | ---: | ---: | --- |
| Boulder reviewed facts | 8 | 7 | Six court proceedings and two historical tax/deed events; one older address-based association remains weaker |
| Weld reviewed facts | 5 | 5 | Three notice APNs and two reviewed legal/address crosswalks; no current-status feed |
| Dolores reviewed facts | 2 | 1 | One published APN / combined lots; one unmatched multi-section legal extent |
| Montezuma reviewed facts | 1 | 1 | Exact address, account, lot and subdivision crosswalk; outcome unknown |
| GSA Denver reviewed facts | 2 | 1 | July 31 federal sale announcements; Welton address association is weaker, California remains list-only |
| Total | 18 | 15 | 16 geometry-matched observations, two without safe parcel references; zero confirmed upcoming auctions |

Boulder and Weld are not represented as complete county inventories. The two dated GSA announcements are not proof of current ownership or current availability. No current bid is a minimum bid or purchase price in the record model. The Welton publication reference is not represented as an official case number.

No connected observation supplies an eligible asking price or confirmed minimum bid. The existing guarded price/value comparison remains available for future permitted evidence but does not manufacture a ratio from original principal, taxes or assessed values.

Actual existing comparables checks: eight usable sales for Folsom unit 402 and ten for Adkinson, with October 25, 2026 source snapshots. The calculated value ranges were $325,000-$464,000 and $483,000-$689,000, respectively. These are modelled comparable ranges, not quoted transaction prices. [API evidence](phase7-artifacts/actual-comparables.json).

## Complete-publication results and matching accuracy

| Publication | Entries and identifiers | Technical parcel result | Integration decision |
| --- | --- | --- | --- |
| Clear Creek annual PDF | All four pages / 2,612 parsed lines; 403 unique sale/account entries; 403 totals; 402 APN references / 400 distinct APNs; one entry lacks APN | All 400 queried. 233 unique geometries; 135 multi-row ambiguities and 32 invalid/incomplete responses rejected | Research-only. No bulk reuse/current-status clearance. Fractional/mineral interests cannot be offered as whole properties |
| Lake advertising PDF | All 26 pages / 2,113 parsed lines; 348 unique accounts and totals; no APN column | No safe complete account/APN crosswalk. Account prefixes R 260 / M 39 / N 49 are not independently verified property classifications | Research-only. Conflicting document dates, GIS reuse and intended bulk use unresolved |
| Broomfield HTML list | All 162 parsed lines; 53 entries. One APN conflict excluded | All 52 eligible APNs returned unique geometries | Research-only. County reserves rights; current delinquency and intended reuse remain unverified |

This is complete structural analysis of these retrieved publications, not individual legal/title review of every entry. The 285 technical passes do not establish that 285 whole-property interests are safely transferable. Full independent account/legal/unit checks were performed for the previously reported research subset, including Broomfield unit 320 and Clear Creek unit 204; they must not be extrapolated to all 285.

No arbitrary sample limit was imposed where the complete parsed source was accessible. The full usable APN sets were checked through the existing permitted Colorado resolver, with two workers and no new provider proxy. Ambiguities and transfer-limit/incomplete responses were rejected rather than flattened or assigned to a neighbor.

The [publication summary](phase7-artifacts/publication-review.json) and [full bulk query outcomes](phase7-artifacts/bulk-parcel-validation.json) retain aggregate findings and failed identifiers. No county PDFs, owner lists or full bulk property dataset were republished.

## All 64 counties

This consolidates every county's latest available evidence. **It is not statewide property-data completeness or an exhaustive fresh review of every county publishing channel.** Twelve entries have primary-page/document reads (R), four reuse prior reviewed evidence (P), 36 remain discovery-only (D), and 12 have explicit web robots blocking (B). The latter does not prove provider unavailability.

All counties have zero confirmed upcoming auctions and zero approved automated collection. App observations / mapped parcels count only the enabled finite local corpora. Separately counted publication entries overlap with app data for Denver and must not be summed into opportunity counts.

[Machine-readable inventory](phase7-artifacts/county-inventory.json).

| County | App observations / mapped parcels | Separately counted publication entries | Depth | Source and remaining limit |
| --- | ---: | ---: | :---: | --- |
| Adams | 0 / 0 | Not established | P | [Official source](https://adamscountyco.gov/our-county/elected-officials/treasurer-public-trustee/treasurer-division/tax-lien-sale/): July 2026 lien PDF readable; account-to-APN crosswalk and reuse pending. |
| Alamosa | 0 / 0 | Not established | D | [Official source](https://www.alamosacounty.org/324/County-Held-Tax-Liens): County-held lien list and deed notices discovered; full current inventory and reuse not verified. |
| Arapahoe | 0 / 0 | Not established | D | [Official source](https://files.arapahoeco.gov/your_county/county_departments/public_trustee/sales_information/index.php): Official sale-report page and GTS reports discovered; property rows and reuse not verified. |
| Archuleta | 0 / 0 | Not established | R | [Official source](https://foreclosuresearch.archuletacounty.org/reports?AspxAutoDetectCookieSupport=1): Report catalog discovered; separate judicial node 16304 readable: 1165 Beucler Ln, response April 24. No reliable document publication date or parcel crosswalk, excluded. |
| Baca | 0 / 0 | Not established | D | [Official source](https://www.bacacountyco.gov/government/county-treasurer/): Official GovEase announcement discovered; October tax sale is past, not current property availability. |
| Bent | 0 / 0 | Not established | D | [Official source](https://bentcountyco-treasurer.tylerhost.net/treasurer/web/): Tyler EagleWeb and official procedural PDF discovered; JS/cookie flow, no verified property export or reuse. |
| Boulder | 8 / 7 | Not established | R | [Official source](https://www.coloradojudicial.gov/courts/trial-courts/boulder-county/legal-postings): Eight finite facts and all seven parcel/inspector matches preserved. Workbook shell access EACCES; new Metropolitan notice PDF still unreadable. No new court date or tax balance invented. |
| Broomfield | 0 / 0 | 53 | R | [Official source](https://www.broomfield.org/4399/2026-Delinquent-Property-Tax-List): Complete HTML list: 53 entries. One conflicting APN excluded; all other 52 APNs matched a unique geometry. Bulk reuse and current delinquency/sale status remain uncleared. |
| Chaffee | 0 / 0 | Not established | D | [Official source](https://search.chaffeecounty.org/Treasurer): Official page discovered; stale sale information does not establish current inventory. |
| Cheyenne | 0 / 0 | Not established | R | [Official source](https://www.co.cheyenne.co.us/departments/treasurer.html): Official page and general deed PDF read. Current tax/deed-sale PDFs linked but cache-miss retrieval; policy PDF is not a property list. |
| Clear Creek | 0 / 0 | 403 | R | [Official source](https://www.clearcreekcounty.us/DocumentCenter/View/7927/Clear-Creek-Tax-Lien-Sale-2026---PUBLISHED?bidId=): Complete 4-page publication: 403 entries, 402 APN references / 400 unique APNs. Of 400 technical checks, 233 unique geometries passed; 135 ambiguous and 32 incomplete responses rejected. Bulk reuse/current status remain uncleared. |
| Conejos | 0 / 0 | Not established | D | [Official source](https://conejoscountyco-treasurer.tylerhost.net/treasurer/web/): Tyler portal plus independently published October newspaper tax list discovered; reuse and current status pending. |
| Costilla | 0 / 0 | Not established | D | [Official source](https://www.costillacounty.gov/treasurerpublic-trustee): Official GovEase and Tyler links, deed notice media 5826 discovered; property rows/rights not verified. |
| Crowley | 0 / 0 | Not established | D | [Official source](https://crowleycountyco-tsrweb.tylerhost.net/treasurer/web/): Tyler public search discovered; no verified bulk export or intended-reuse clearance. |
| Custer | 0 / 0 | Not established | D | [Official source](https://custercounty-co.gov/government/elected-officials/treasurer-public-trustee/): Office source discovered; no verified property-level inventory or reuse. |
| Delta | 0 / 0 | Not established | D | [Official source](https://www.deltacountyco.gov/141/Annual-Sales): Annual sales/deed pages discovered; recurring weekday schedule is not an actual auction record. |
| Denver | 2 / 1 | 2 | R | [Official source](https://www.gsa.gov/about-gsa/newsroom/news-releases/gsa-selling-historic-denver-five-points-garages-saving-taxpayer-dollars-07312026): Two dated GSA sale announcements integrated locally: one reviewed address/APN association, one list-only. GSA-authored material has a reuse basis; current outcomes/full legal extent unverified. County trustee source remains unconnected. |
| Dolores | 2 / 1 | Not established | R | [Official source](https://www.coloradojudicial.gov/node/16402): 2 individually reviewed court notices integrated; 1 published APN matched, 1 unmatched multi-section legal. Current outcomes unverified. |
| Douglas | 0 / 0 | Not established | D | [Official source](https://www.douglasco.gov/treasurer/tax-lien-sale-information/): Treasurer and public trustee sources discovered; advertised annual tax-lien date is past, no current property availability verified. |
| Eagle | 0 / 0 | Not established | D | [Official source](https://www.eaglecounty.us/03%20TD%20KIP%20NOTICE%20R601160.pdf): Official prior deed notice R601160 discovered; later resolution and reuse not established. |
| El Paso | 0 / 0 | Not established | D | [Official source](https://treasurer.elpasoco.com/tax-lien-sale/): Official annual real-estate/mineral PDF discovered. Restricted assessor snapshot remains gated; no new source activated. |
| Elbert | 0 / 0 | Not established | D | [Official source](https://www.elbertcounty-co.gov/321/Tax-Lien-Sale): Official annual and alternate weather dates discovered, both past; no property-level status or reuse verified. |
| Fremont | 0 / 0 | Not established | D | [Official source](https://fremontcountyco.gov/treasurer/foreclosure-deeds-trust): Official trustee reports and November 18 pre-sale PDF discovered; pre-sale report cannot establish completed outcome. |
| Garfield | 0 / 0 | Not established | D | [Official source](https://www.garfieldcountyco.gov/public-trustee/): Official pre-sale/report pages and tax-sale vendor discovered; current rows and reuse not verified. |
| Gilpin | 0 / 0 | Not established | P | [Official source](https://pt.gilpincounty.org/reports): Historical 2025 pre-sale candidate exactly matched in Phase 5; old post-sale catalog not proof of sale. Rights unresolved. |
| Grand | 0 / 0 | Not established | P | [Official source](https://www.co.grand.co.us/129/Tax-Liens): Historical tax PDF has accounts R209703/R207259 including condo 1703; no exact parcel crosswalk or reuse clearance. |
| Gunnison | 0 / 0 | Not established | D | [Official source](https://www.gunnisoncounty.org/213/Online-Tax-Lien-Sale): Official Zeus/SRI annual sale and public trustee page discovered; no paid paper copies requested or current inventory verified. |
| Hinsdale | 0 / 0 | Not established | B | [Official source](https://hinsdalecounty.colorado.gov/): Nonretryable robots block in web environment. Ordinary assessor tax rolls are not delinquency evidence; no verified distress rows. |
| Huerfano | 0 / 0 | Not established | D | [Official source](https://huerfano.us/treasurer/): Official treasurer source discovered; no current property-level export or reuse verified. |
| Jackson | 0 / 0 | Not established | B | [Official source](https://jacksoncounty.colorado.gov/): Official site robots-blocked in web environment; third-party calendar is not property evidence. |
| Jefferson | 0 / 0 | Not established | R | [Official source](https://www.jeffco.us/2442/List-of-Delinquent-Properties): Official tax page read; workbook retrieval still blocked by tool MIME / shell EACCES. 2026 annual sale dates are past. GIS licensing does not clear treasurer reports. |
| Kiowa | 0 / 0 | Not established | D | [Official source](https://www.kiowacounty-colorado.com/kiowa_county_treasurer.htm): Official source with old report links discovered; no verified current rows. |
| Kit Carson | 0 / 0 | Not established | B | [Official source](https://kitcarsoncounty.colorado.gov/): Official site robots-blocked in web environment; assessor search alone does not evidence distress. |
| La Plata | 0 / 0 | Not established | R | [Official source](https://foreclosures.lpcgov.org/): Procedural PDFs and judicial case page read; stale index label disagrees with linked case/address. Excluded until document identity/date verified. |
| Lake | 0 / 0 | 348 | R | [Official source](https://www.lakecountyco.gov/DocumentCenter/View/3166/Revised-ADVERTISING-LIST-2026-10232026): Complete 26-page publication: 348 accounts, no APN column. Date conflicts and GIS crosswalk/reuse unresolved. No source enabled. |
| Larimer | 0 / 0 | Not established | R | [Official source](https://www.larimer.gov/treasurer/thirdparty/liens/deed/treasurers-deed-auction-reports): TD20260003 exact parcel join retained. Official report page still has 2025 links; old notice/current listing retrieval yields no verified current status. December 9 candidate remains disabled under restrictive reuse terms. |
| Las Animas | 0 / 0 | Not established | B | [Official source](https://lasanimascounty.colorado.gov/): Official site robots-blocked in web environment; December 1 calendar listing is not a verified property auction. |
| Lincoln | 0 / 0 | Not established | B | [Official source](https://lincolncounty.colorado.gov/): Official site robots-blocked in web environment; no independently verified current property rows. |
| Logan | 0 / 0 | Not established | D | [Official source](https://www.logancountyco.gov/208/Tax-Liens-Sale): Official page discovered with 2027 schedule; cannot present as an upcoming 2026 property opportunity. |
| Mesa | 0 / 0 | Not established | D | [Official source](https://www.mesacounty.us/sites/default/files/2025-02/n082241_ts2021-12948_known_interested_parties_notice.pdf): Older official deed-notice PDFs discovered; latest status and intended reuse not verified. |
| Mineral | 0 / 0 | Not established | B | [Official source](https://mineralcounty.colorado.gov/): Official site robots-blocked; separate newspaper publication discovered but no licensed app ingestion. |
| Moffat | 0 / 0 | Not established | D | [Official source](https://www.moffattax.com/tax-lien-information): Treasurer-branded official source discovered; November annual sale is past, no current property rows/reuse verified. |
| Montezuma | 1 / 1 | Not established | R | [Official source](https://www.coloradojudicial.gov/node/15615): 1 reviewed court notice integrated and exact address/lot/subdivision crosswalk validated. Other indexed cases lack verified readable documents. |
| Montrose | 0 / 0 | Not established | D | [Official source](https://montrosecounty.net/169/Treasurer---Public-Trustee): Official office and sale-procedure sources discovered; list at office is not an available licensed export. |
| Morgan | 0 / 0 | Not established | B | [Official source](https://morgancounty.colorado.gov/): Official site robots-blocked; normal tax statements in board packet are not delinquency evidence. |
| Otero | 0 / 0 | Not established | B | [Official source](https://oterocounty.colorado.gov/): Official site robots-blocked; third-party past sale date not a verified property record. |
| Ouray | 0 / 0 | Not established | D | [Official source](https://www.ouraycountyco.gov/DocumentCenter/View/22696/TAX-LIEN-SALE-BROCHURE-2026): Official annual brochure discovered; past RealAuction schedule, no verified property inventory or reuse. |
| Park | 0 / 0 | Not established | D | [Official source](https://www.parkcountyco.gov/453/Tax-Lien-Sale): Official tax-sale source discovered; third-party property counts not accepted as authoritative data. |
| Phillips | 0 / 0 | Not established | B | [Official source](https://phillipscounty.colorado.gov/): Official site robots-blocked; third-party advertised counts not verified or integrated. |
| Pitkin | 0 / 0 | Not established | D | [Official source](https://www.pitkincounty.com/333/Tax-Lien-Sale): Official RealAuction source discovered; historical terms/date not property-level current evidence. |
| Prowers | 0 / 0 | Not established | D | [Official source](https://www.prowersco.gov/departments/treasurer): Official treasurer/important-dates sources discovered; current property list and rights not verified. |
| Pueblo | 0 / 0 | Not established | D | [Official source](https://county.pueblo.org/treasurers-department/2026-tax-lien-sale-information): Official annual tax-sale source and judicial notice filenames discovered; no current verified/licensed corpus integrated. |
| Rio Blanco | 0 / 0 | Not established | D | [Official source](https://www.rioblanco.gov/government/elected_officials/treasurer/tax_lien_sale.php): Official and legacy-domain tax-sale pages discovered; mixed dates need reconciliation before property event classification. |
| Rio Grande | 0 / 0 | Not established | B | [Official source](https://www.riograndecounty.org/): Official website robots-blocked. Separate public Tyler host discovered; no automated collection or reuse approval. |
| Routt | 0 / 0 | Not established | D | [Official source](https://co.routt.co.us/1004/Tax-Lien-Sale): Official annual RealAuction source discovered; past date does not prove lien sold or currently assignable. |
| Saguache | 0 / 0 | Not established | D | [Official source](https://saguachecountyco-treasurer.tylerhost.net/treasurer/web/): Tyler search discovered; no verified property export/reuse. Court criminal case is unrelated and excluded. |
| San Juan | 0 / 0 | Not established | B | [Official source](https://sanjuancounty.colorado.gov/): Official site robots-blocked; cached historical deed reference not reclassified as current opportunity. |
| San Miguel | 0 / 0 | Not established | D | [Official source](https://sanmiguelcountyco.gov/261/Tax-Lien-Sale): Official tax-sale/treasurer sources discovered; current property rows and reuse not verified. |
| Sedgwick | 0 / 0 | Not established | B | [Official source](https://sedgwickcounty.colorado.gov/): Colorado official site robots-blocked. Kansas Sedgwick results excluded. |
| Summit | 0 / 0 | Not established | D | [Official source](https://www.summitcountyco.gov/): County-domain search found assessor/procedural documents, no verified distress-property inventory; deeper trustee review remains. |
| Teller | 0 / 0 | Not established | D | [Official source](https://www.tellercounty.gov/987/2026-Tax-Lien-Sale-Rules): Official sale rules and foreclosure information discovered; no verified current property-level export/reuse. |
| Washington | 0 / 0 | Not established | D | County-specific search did not establish a primary distress publication. Assessor search is not an opportunity source; deeper office verification remains. |
| Weld | 5 / 5 | Not established | P | [Official source](https://www.coloradojudicial.gov/courts/trial-courts/weld-county/legal-postings): 5 reviewed court notices retained with 5 exact parcel matches. County trustee feed remains restricted; separate finite court facts only. |
| Yuma | 0 / 0 | Not established | D | [Official source](https://yumacounty.net/treasurer/): Colorado official treasurer discovered; tax-year/event-year distinction unresolved. Arizona sources excluded. |


## Source permissions and release boundary

The final [source capability ledger](phase7-artifacts/operating-requirements.json) records 18 registered sources.

| Enabled local source | Permitted implemented scope | Remaining boundary |
| --- | --- | --- |
| boulder-reviewed-facts | Eight finite factual summaries; display/storage in development | Facts/expression/public-access assessment, not an express provider feed licence; no arbitrary imports, automation or public release |
| weld-reviewed-facts | Five finite court-hosted summaries; development only | County report restrictions remain separate; no county-provider activation |
| dolores-reviewed-facts | Two finite summaries; development only | No current court/auction feed, imports, automation or public release |
| montezuma-reviewed-facts | One finite summary; development only | Same limited factual assessment; no wider provider clearance |
| gsa-reviewed-facts | Complete two-property set in the dated GSA announcement; attributed federal facts | GSA-authored material reuse basis, subject to third-party exceptions. App remains development-only; no photos, arbitrary imports, bidding automation or current-sale confirmation |

Court scopes rely on the existing facts/expression assessment and public-posting access basis. CJD 05-01 is not represented as a blanket redistribution or CMS-harvesting licence. The [Copyright Office explanation](https://www.copyright.gov/help/faq/faq-protect.html) and the current [CJD 05-01](https://www.coloradojudicial.gov/sites/default/files/2026-11/CJD%2005-01%20Amended%20Effective%20Nov.%209%202026%20A11Y%20WEB.pdf) remain the recorded basis. Broad commercial/public release still needs its own review.

[GSA's reuse policy](https://www.gsa.gov/website-information/website-policies) supplies a stronger express basis for GSA-authored material; protected third-party items and photographs were excluded. This does not weaken any existing production restriction.

**Disabled sources:** boulder-court, boulder-trustee, boulder-tax, larimer-deed, weld-trustee, adams-tax, jefferson-tax, broomfield-tax, gilpin-trustee, grand-tax, clear-creek-tax, lake-tax and hud-reo. Feature flags alone cannot grant capability or rights.

All five local sources have manual=false and automated=false. Production tests force all flags true and still receive no enabled corpus. No approval of this document silently changes those gates.

### Permissions that would unlock the most known records

Clear Creek's 403 entries, Lake's 348 and Broomfield's 53 are the largest quantified outstanding publications in this review. Permissions could unlock historical factual display/retention, subject to data-quality review. They would not establish current availability or authorize an automated refresh unless that capability is also expressly cleared. Broomfield currently has the clearest technical path; Clear Creek has more rows but substantial split/interest complexity.

Volumes for Boulder/Jefferson workbooks, current HUD Colorado inventory, broad court feeds and other county exports remain unquantified. They must not be assigned projected counts from generic statewide totals or third-party advertising.

### Other source decisions

- **HUD:** two official services were investigated. General reuse of HUD-created web material has a public-domain basis in [HUD's publication policy](https://www.hud.gov/sites/documents/webpubstandards.pdf), with third-party exceptions. Actual bounded Colorado rows, freshness, matches and collection scope remain unverified. Stage 6 denotes listed properties; acquisition or sale-processing stages do not establish a currently open auction or a closed sale.
- **Boulder/Jefferson:** official workbooks remain unparsed through the available authorised paths; no counts or field allocations were guessed. GIS licences do not automatically cover treasurer/trustee exports.
- **Larimer:** the earlier TD20260003 notice published December 9, 2026 at 10:00 Mountain; current property-specific status is still unverified. Older report links, an empty login-driven auction table or disappearance from a page cannot establish cancellation, sale or resolution. The December 2 intent-to-redeem deadline is not an auction date.
- **HomeSteps/HomePath:** reviewed as official institution-owned/consumer listing leads. No free app-feed licence and verified record/parcel set were established. HomePath also includes other market listings, so site membership is insufficient ownership evidence. No bank-owned or short-sale integration was enabled.
- **State surplus / BLM:** state surplus domains were robots-blocked; the existing BLM realty-notice functionality was retained. A land ownership or proposed-realty notice alone does not establish sale availability or a parcel auction.
- **Government aggregates:** county foreclosure totals and tract maps are context, not property observations. Recent metadata dates do not make historical aggregate data current property records.

## Access diagnosis and safeguards

[Network diagnostics](phase7-artifacts/network-diagnostics.json) confirm shell EACCES for Boulder/Jefferson workbook downloads and an official HUD count query. The web tool can read related official pages and parsed PDFs; Jefferson's spreadsheet MIME and the GSA IFB's binary MIME remain parser limitations. These are not provider HTTP-denial conclusions.

The associated Lake map, specific court notices, federal listing/IFB paths and alternatives were investigated without bypassing restrictions. No CAPTCHA/login bypass, bidder registration, unapproved background collection, external message or paid request occurred. Robots blocks were respected.

All 452 permitted parcel checks completed; that establishes functioning official GIS delivery through the existing app execution path. It does not establish accessibility or licensing of unrelated provider downloads. No general fetching proxy or additional infrastructure was introduced.

## Map, inspector, monitoring and security audit

| Area | Verified evidence | Remaining limit |
| --- | --- | --- |
| Ordinary Boulder parcels | Two live bounded views returned 290 and 191 polygons with classifications; fills/outlines, visibility, source/cache/style paths inspected | Original visual disappearance not reproduced; root cause not established in a working browser |
| Zoom and overlays | Ordinary parcels require zoom 14 and bounded view; distress uses separate sources and existing layered rendering | Fitting wide results can leave ordinary parcel layers below their threshold; not proven as original symptom's cause |
| MapServer / FeatureServer | Published metadata and existing fallback logic reviewed; injected failures verify identical bounded queries, recovery and no evasion on denial/rate limits | Live nonempty failover under a forced provider outage not performed |
| Parcel selection | All 15 integrated parcel identities and inspector API links checked; weak notice associations remain labelled | Two records remain list-only; exact geometry is not proof of full legal extent |
| Search/filter/calendar | Shared pure-function/component/API tests; published dates separated from observed dates and deadlines | Actual rendered clicks/navigation not browser-verified |
| Watchlists and history | Serialization, deduplication, revocation, changed schedules and evidence-backed reconciliation tests pass | Actual browser persistence/cross-tab interaction not signed off |
| Financial accuracy | Price proxies labelled assumptions; unknown costs preserved; minimum bids, tax amounts, principal and valuations remain distinct | No actual current eligible bid/asking-price record; no factual equity/return claim |
| Accessibility | Static controls, contrast/markup checks retained; scenario tab/panel references and roving tab stops verified | No complete keyboard, screen-reader, computed-browser or WCAG signoff |
| Mobile/tablet | Existing responsive layout and contained scenario-table overflow retained | No genuine device/layout screenshot verification |
| Security | Production/flag gates, source revocation, finite-corpus tampering, cross-origin/size/format rejection, HTML escaping and bounded queries covered by tests | No external penetration test or public-production security review claimed |
| Other supported states | Small live parcel queries returned covered data in Utah, Washington, Florida, North Carolina and Wisconsin, plus Colorado | Not exhaustive state coverage or a regression proof for every real-world parcel |

The earlier parcel recovery work retains cached data on transient failure, refuses aborted stale responses, retries once only for transient errors, avoids caching failed/partial results and preserves normal query caps. API access/rate-limit failures do not trigger an alternate interface or retry intended to evade restrictions.

One intermediate regional manifest exposed only 15 geometry-matched observations; a later manifest returned all 16. The earlier result was preserved in [intermediate evidence](phase7-artifacts/regional-intermediate-observation.json). Geometry availability can vary with provider/cache state; no proceeding was reclassified or removed as a result.

## Validation, measurements and browser blocker

Final full run: **292 tests passed, zero failed, 27 files**. TypeScript passed. Whitespace diff checks passed. Test-only scenarios and synthetic fixtures never populate app opportunities.

Separate existing Boulder CSV/snapshot/comparable-index regression: **4/4 passed** (`node --test tests/land-intelligence-boulder.test.mjs`), in addition to the 292 CJS tests above. These fixture tests verify quoted CSV parsing, shared accounts, multi-building/basement aggregation, privacy exclusions and qualified comparable indexing; they do not verify a live provider or browser. [Boulder importer evidence](phase7-artifacts/boulder-import-tests.json).


- [Regression summary](phase7-artifacts/regression-summary.json)
- [Full test output](phase7-artifacts/regression-tests.txt)
- [TypeScript result](phase7-artifacts/typecheck.json)
- [Final live parcel/count/state smoke checks](phase7-artifacts/statewide-validation.json)
- [Regional research revalidation](phase7-artifacts/regional-validation.json)
- [Actual comparable-sales responses](phase7-artifacts/actual-comparables.json)
- [Complete bulk APN outcomes](phase7-artifacts/bulk-parcel-validation.json)

Final full-suite CPU timing for 1,000 test-only records: median **15.53 ms**, p95 **27.68 ms**; monitoring merge/projection/filter **27.49 ms**. These are CPU helpers, not browser rendering or public load tests.

The 18-record bundle was **72,860 uncompressed bytes**. Warm local requests were in the low tens of milliseconds; an earlier cold/provider-backed request took **37.23 seconds**. [Cold observation](phase7-artifacts/cold-start-observation.json). Source latency and serverless/runtime limits need review before public release; warm cache results are insufficient evidence.

**Browser signoff did not pass.** Standard Chrome/software rendering and Edge exited 2147483651 before application verification; GPU subprocess access was denied. The user confirmed no authorized browser debugging endpoint is available. Security-disabled flags were not used. [Chrome evidence](phase7-artifacts/browser-software/browser-results.json), [Edge evidence](phase7-artifacts/browser-edge/browser-results.json).

No desktop, tablet or mobile screenshot was created. No browser map-click, actual keyboard, screen-reader, persisted-storage or WebGL performance result is claimed from unit tests or HTTP 200s.

## Hosting, storage and actual costs

| Item | Actual or measured scope |
| --- | --- |
| Data subscriptions / paid APIs | $0 introduced |
| New services / dependencies / database / scheduler | None |
| Public deployment | None |
| Bundle payload | 72,860 uncompressed bytes in the recorded 18-record measurement |
| Existing source / parcel caches | Process-local bundle cache about 60 seconds; exact parcel cache five minutes / 100 entries; process restart clears them |
| Browser ledger | Actual-record serialization projected 27,995 UTF-8 bytes with no watches; no browser storage was accessed by this estimate |
| Existing storage guards | 1,000 observations / 1,000 watches; serialized text guard checks 2,097,152 code units. Browser quota is a separate limit |
| Incremental traffic planning example | 1,000 sessions x 15 active minutes x 16 bundle responses = 1,165,760,000 uncompressed body bytes, about 1.17 GB |
| Hosting bill / human review cost | Not supplied or measured; not claimed to be zero |

The traffic example excludes map tiles, other APIs, headers, compression, retries and provider compute. Minute-level polling runs while research/inspection is open, not as a new unattended monitoring service. Actual host rates, runtime ceilings, connection limits and expected concurrency are needed for a defensible dollar estimate. No hosting plan or expenditure was introduced to fill that gap.

[Operating measurement and source ledger](phase7-artifacts/operating-requirements.json). Sustainable no-subscription data use is demonstrated for finite reviewed records and the existing permitted parcel services; a complete unattended statewide current-opportunity service is not established.

## Prioritized permission and status actions - drafts only

Contacts below were checked on official pages during this phase. **No communication was sent. No paid request is authorized.** Reconfirm contacts before later sending.

| Priority / known volume | Official office and verified contact | Request focus |
| --- | --- | --- |
| 1 - Clear Creek, 403 entries / 233 unique technical matches | [Treasurer & Public Trustee](https://www.clearcreekcounty.us/193/Treasurer-Public-Trustee): clee@clearcreekcounty.us; 303-679-2353 (office), 303-679-2329 (listed Treasurer) | Free factual display/storage/import scope; complete dated export and correction/status changes; explain split/mineral interests and missing APN |
| 2 - Broomfield, 53 entries / 52 eligible matches | [Treasurer](https://www.broomfield.org/375/Treasurer): 303-464-5810; property-tax questions also listed at 303-438-6390 | Intended reuse, stable dated export and the R8874413 APN discrepancy; current payment/redemption status |
| 3 - Lake, 348 entries / no full APN crosswalk | [Treasurer](https://www.lakecountyco.gov/360/Treasurer): psmith@lakecountyco.gov; 719-486-4117 | Resolve publication years, account/APN crosswalk, GIS map licence/export and current status |
| 4 - Boulder, workbook volume unknown | [Treasurer](https://bouldercounty.gov/property-and-land/treasurer/): treasurer@bouldercounty.gov; 303-441-3520; foreclosure contact eforeclosures@bouldercounty.gov | Binary-accessible/free export, actual dates, case status and specific commercial/public/retention/refresh rights |
| 5 - Jefferson, workbook volume unknown | [Treasurer tax-list page](https://www.jeffco.us/2442/List-of-Delinquent-Properties): 303-271-8330; county-held list contact 303-271-8336 | Free CSV/accessible workbook, parcel identifiers/units, dated status and reuse scope; no fee-bearing request |
| 6 - HUD, statewide volume not retrieved | [Official REO layer](https://egis.hud.gov/arcgis/rest/services/cpdmaps/HudSfReo/MapServer/1): GIShelpdesk@hud.gov; [catalog](https://data.hud.gov/datasets): OpenData@hud.gov | Supported bounded Colorado delivery, update cadence, third-party exceptions and permitted collection interval |
| 7 - Larimer, one known dated candidate plus unknown feed volume | [Treasurer & Public Trustee](https://www.larimer.gov/treasurer): 970-498-7020; use the official office contact form | Current status of TD20260003, APN 3029106016/account 0321583; explicit commercial factual reuse despite restrictive terms |
| Existing court-corpus public scope | [Colorado Judicial access guide](https://www.coloradojudicial.gov/access-guide-public-records) and designated district custodians | Wider public/commercial factual redistribution and retention; separately clarify bulk CMS versus individually posted notices |

### Shared permission request draft

Subject: No-cost factual property-notice reuse and dated export scope

Please identify the existing free authoritative property-level publication/export for foreclosure, tax-lien, delinquency or treasurer's-deed proceedings. Please confirm separately whether Land Intelligence may manually retrieve it, retain dated factual observations and history, display factual property identifiers/dates/amounts/source links in a public or commercial application, accept reviewed manual imports, and refresh through a documented API/download at an approved interval.

Please specify the applicable licence/terms, attribution, field exclusions, retention/correction/redaction requirements, rate limits and publication/status timestamps. We will not rehost source PDFs, photographs, party allegations or protected prose. If automation is not permitted, please clarify the permitted manual-review scope. No fee-bearing export, subscription or service is authorized.

### Source-specific status additions

- Clear Creek: identify partial/fractional/mineral interests and the appropriate property/interest crosswalk; confirm current county-held assignments without treating a past advertised sale as availability.
- Broomfield: reconcile HTML APN 157304212205 versus indexed-file reference 157340421205 for R8874413. That record is excluded from proposed joins.
- Lake: reconcile cover publication years with 2026 instructions and provide a dated account/APN/unit crosswalk; clarify the associated GIS map's reuse terms.
- Boulder/Jefferson: provide an existing no-cost CSV or accessible binary download; explain which amounts are principal, fees/interest or aggregate totals, and which current statuses are actually updated.
- HUD: clarify the supported current REO service, stage meanings, update timestamps, available Colorado rows and collection scope. Acquisition, sale processing, and closure must remain distinct.
- Larimer: identify the freshest property-specific published schedule, cancellation, continuance, redemption or outcome for TD20260003 and the evidence timestamp. No missing page or expired deadline will be treated as a resolution.
- Court custodians: distinguish public-posted factual summaries from bulk CMS data, and clarify whether broader public/commercial use requires additional authorization beyond the existing local assessment.

## Acceptance conditions before public deployment

1. Run the genuine authorized browser harness on desktop, tablet and mobile, capture screenshots and verify map selection/clusters, all filters, calendar, investment tabs/calculations, watch persistence/removal and accessible keyboard behavior.
2. Reproduce or dismiss the reported ordinary-parcel visual symptom through actual rendered behavior; confirm zoom, source/style reload and failure recovery without losing unrelated map functionality.
3. Record source-specific public-display/retention/automation scopes before changing any gate. Current flags and development restrictions remain in force.
4. Obtain fresh official event/status evidence before promoting any auction to confirmed. Separately verify transfer interest, parcel allocation, deposit/payment requirements and financial classifications.
5. Review cold/provider-backed response behavior against the actual host's runtime limits and expected concurrency; measure full map/API traffic and storage in the target authorized environment.
6. Re-run the appropriate regressions after any resulting changes, then obtain the user's explicit deployment approval.

The final planned phase is delivered for review with these unresolved conditions. No further phase, source activation, external communication, expenditure or public deployment is authorized by this audit.
