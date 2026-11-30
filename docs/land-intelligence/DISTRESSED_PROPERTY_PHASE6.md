# Phase 6: Statewide Colorado Distressed Property Intelligence

**Historical phase snapshot.** Current coverage, permissions, validation and release limits are consolidated in [DISTRESSED_PROPERTY_FINAL_AUDIT.md](DISTRESSED_PROPERTY_FINAL_AUDIT.md).

Reviewed November 29, 2026, America/Denver. Artifact timestamps use UTC (November 30 UTC is still November 29 locally).

## Delivered scope and limits

Controlled development-only expansion is implemented. **Statewide property-data coverage remains incomplete.** All 64 counties have a discovery entry and appear in the existing county selector/coverage disclosure. That does not mean 64 usable feeds, exhaustive research of every publishing channel, or that the maximum available record count has been established.

The app serves **16 individually reviewed observations across four counties**, **15 matched observations on 14 distinct parcel geometries**, and **one unmatched proceeding**. **Zero confirmed upcoming auctions**, **14 proceedings with unverified current outcomes**, **two historical tax/deed observations**, **zero automated provider feeds**. Three new observations were added, with two new exact parcel joins. Across the saved live checks, 24 distinct parcel identities passed: 14 integrated and ten research-only (six regional, four Clear Creek). No inferred auction, fabricated property, owner allegation, original notice prose or rehosted PDF was added.

| County | Integrated observations | Distinct mapped parcels | Current confirmed auctions | Scope |
| --- | ---: | ---: | ---: | --- |
| Boulder | 8 | 7 | 0 | Existing six proceedings and two historical Jamestown tax/deed observations preserved |
| Weld | 5 | 5 | 0 | Existing finite court-notice corpus preserved |
| Dolores | 2 | 1 | 0 | Two older proceedings; one published APN, one unresolved multi-section legal description |
| Montezuma | 1 | 1 | 0 | Older proceeding; independently reviewed county/address/lot/subdivision crosswalk |
| Other 60 counties | 0 | 0 | 0 | No active distress ingestion; absence of coverage is not absence of opportunities |

Verification of a parcel's geometry does not verify a proceeding's current status. Older proceedings remain current-status-unverified; elapsed response deadlines do not prove foreclosure, authorization, sale or resolution.

## Audit of Phases 1-5 and reuse

Reviewed the phase reports and existing source capability ledger, finite Boulder/Weld corpora, county adapters, exact parcel resolver, enrichment, store/refresh/backoff, browser-local monitoring, map layers, shared filters, calendar and inspector integration. Baseline distress tests passed (78). The previous report recorded 13 observations on 12 parcels and 277 Land Intelligence tests.

Reused the same adapter contract for the new counties; no new map, database, inspector, monitoring service, dependency, scheduler or infrastructure. The two small additional finite sources use the existing local-only gate, immutable observation model, parcel matching, cache and browser evidence validation.

County coverage and selection reuse the existing 64-county constant from land-notices.ts. Unsupported counties explicitly disclose missing connected distress coverage. The State selector now includes a real Colorado option (previously bare text inside the select). Existing selected-parcel/list/map/calendar pipeline and watches are unchanged. New unmatched evidence stays list-only. Existing historical calendar events remain two; response dates are never added as auctions.

## New individually reviewed records

The dated documents are linked for independent review; these are factual summaries, not a licensed court-data feed.

| County / case | Published document date / response deadline | Parcel evidence | Financial classification | Outcome |
| --- | --- | --- | --- | --- |
| Dolores 2026CV30002 | Filed Jan 8 / Apr 6, 2026 | 7252 Road 8.7; sections 20 and 29, T41N/R18W. No APN or safe complete parcel mapping established | Original principal $271,232 | Current status unverified; list-only |
| Dolores 26CV30005 | Issued Mar 31 / Apr 27, 2026 | Published APN 480704300074; OIT co:1162987 address includes lots 12 and 13, one parcel | Original principal $290,000 | Current status unverified; no sale date |
| Montezuma 26CV30001 | Filed Jan 12 / Feb 4, 2026; signed Jan 8 | APN 561125224001 / R012914 / co:2357158; exact 1601 E Empire address, lot 1, Gleeson subdivision agree | Original principal $247,000 | Current status unverified; no sale date |

Sources: [Dolores January notice](https://www.coloradojudicial.gov/sites/default/files/2026-01/2026CV30002%20Notice.pdf), [Dolores March notice](https://www.coloradojudicial.gov/sites/default/files/2026-04/26CV30005%20Notice%20of%20Response%20Deadline.pdf), [Montezuma notice](https://www.coloradojudicial.gov/sites/default/files/2026-01/26CV30001%20Notice.pdf). The official index/filenames supply case numbers where notice-body fields are blank. The first website posting time is unknown; the explicit filing/issue date is the document-date basis.

Montezuma's initial geocoder result only located a small parcel search. It was not used as proof of a match. Exact address, county, account, lot and subdivision were checked through the existing inspector. The Dolores notice-supplied APN avoids a geocoder that returned an unrelated Costilla street; those unrelated candidates were rejected.

The unmatched Dolores notice also mentions an April hearing. That hearing was not classified as a property auction. No amounts above are outstanding balances, minimum bids, asking prices or purchase prices; no discount-to-value claim was introduced.

## Rights and enabled sources

The four enabled development sources are boulder-reviewed-facts, weld-reviewed-facts, dolores-reviewed-facts and montezuma-reviewed-facts. All have localOnly=true, display/storage only, manual=false, automated=false. Production remains hard-disabled even if every feature flag is requested. Source-specific false flags revoke local visibility. Browser-edited observations cannot expand the finite corpus or forge current verification.

The new three-record summaries use the existing narrow facts/expression assessment, rechecked against the [U.S. Copyright Office FAQ](https://www.copyright.gov/help/faq/faq-protect.html) and [CJD 05-01 amended November 9, 2026](https://www.coloradojudicial.gov/sites/default/files/2026-11/CJD%2005-01%20Amended%20Effective%20Nov.%209%202026%20A11Y%20WEB.pdf). This is an assessment for limited factual summaries of already-posted records, **not an express county/court license, commercial-feed approval, bulk CMS agreement, automated collection permission or public-release clearance**. The notices contain third-party material; their expressive text and files are not republished. Arbitrary CSV/XLSX/PDF imports cannot extend these read-only sources.

All **11 original unresolved provider sources remain disabled**, including Boulder court/trustee/tax providers, Larimer deed, Weld trustee, Adams, Jefferson, Broomfield, Gilpin, Grand and HUD REO. No restricted feed was activated. No additional county feed clearance was inferred from public accessibility or from unrelated GIS licensing. Existing El Paso assessor production safeguards were preserved.

## County discovery inventory: all 64

Depth distinguishes evidence, rather than suggesting uniform completion:

- **R**: primary page/document read in this phase; may still lack complete extraction, rights, current status or a matching parcel.
- **P**: prior Phase 5 reviewed evidence reused; regional parcel joins were rerun where identifiers were available.
- **D**: county-specific source discovery/search only; neither a completed source audit nor verified property inventory.
- **B**: explicit nonretryable robots block in the web tool. This is an access limitation of that tool and does not establish provider unavailability.

Nine R, six P, 37 D and 12 B entries. All counties have zero confirmed upcoming auctions and zero automated distress refresh. For counties outside the four finite corpora, app ingestion stays off. See the [machine-readable inventory](phase6-artifacts/county-inventory.json). Counts below are app observations / distinct app-mapped parcels, not rows advertised by third parties.

| County | Integrated / mapped | Depth | Source and finding |
| --- | ---: | :---: | --- |
| Adams | 0 / 0 | P | [Source](https://adamscountyco.gov/our-county/elected-officials/treasurer-public-trustee/treasurer-division/tax-lien-sale/): July 2026 lien PDF readable; account-to-APN crosswalk and reuse pending. |
| Alamosa | 0 / 0 | D | [Source](https://www.alamosacounty.org/324/County-Held-Tax-Liens): County-held lien list and deed notices discovered; full current inventory and reuse not verified. |
| Arapahoe | 0 / 0 | D | [Source](https://files.arapahoeco.gov/your_county/county_departments/public_trustee/sales_information/index.php): Official sale-report page and GTS reports discovered; property rows and reuse not verified. |
| Archuleta | 0 / 0 | R | [Source](https://foreclosuresearch.archuletacounty.org/reports?AspxAutoDetectCookieSupport=1): Report catalog discovered; separate judicial node 16304 readable: 1165 Beucler Ln, response April 24. No reliable document publication date or parcel crosswalk, excluded. |
| Baca | 0 / 0 | D | [Source](https://www.bacacountyco.gov/government/county-treasurer/): Official GovEase announcement discovered; October tax sale is past, not current property availability. |
| Bent | 0 / 0 | D | [Source](https://bentcountyco-treasurer.tylerhost.net/treasurer/web/): Tyler EagleWeb and official procedural PDF discovered; JS/cookie flow, no verified property export or reuse. |
| Boulder | 8 / 7 | R | [Source](https://www.coloradojudicial.gov/courts/trial-courts/boulder-county/legal-postings): 8 existing reviewed observations, 7 mapped parcels. New index candidate 2026CV31091 excluded pending readable notice and publication date. |
| Broomfield | 0 / 0 | P | [Source](https://www.broomfield.org/4399/2026-Delinquent-Property-Tax-List): HTML alternative recovered; 4 Phase 5 research APNs matched including condo 320. Reuse unresolved; none integrated. |
| Chaffee | 0 / 0 | D | [Source](https://search.chaffeecounty.org/Treasurer): Official page discovered; stale sale information does not establish current inventory. |
| Cheyenne | 0 / 0 | R | [Source](https://www.co.cheyenne.co.us/departments/treasurer.html): Official page and general deed PDF read. Current tax/deed-sale PDFs linked but cache-miss retrieval; policy PDF is not a property list. |
| Clear Creek | 0 / 0 | R | [Source](https://www.clearcreekcounty.us/DocumentCenter/View/7927/Clear-Creek-Tax-Lien-Sale-2026---PUBLISHED?bidId=): 4-page annual PDF accessible with APNs/accounts/totals; 4 research parcel/account/legal joins verified including condo 204. Full extraction and reuse clearance pending; no integration. |
| Conejos | 0 / 0 | D | [Source](https://conejoscountyco-treasurer.tylerhost.net/treasurer/web/): Tyler portal plus independently published October newspaper tax list discovered; reuse and current status pending. |
| Costilla | 0 / 0 | D | [Source](https://www.costillacounty.gov/treasurerpublic-trustee): Official GovEase and Tyler links, deed notice media 5826 discovered; property rows/rights not verified. |
| Crowley | 0 / 0 | D | [Source](https://crowleycountyco-tsrweb.tylerhost.net/treasurer/web/): Tyler public search discovered; no verified bulk export or intended-reuse clearance. |
| Custer | 0 / 0 | D | [Source](https://custercounty-co.gov/government/elected-officials/treasurer-public-trustee/): Office source discovered; no verified property-level inventory or reuse. |
| Delta | 0 / 0 | D | [Source](https://www.deltacountyco.gov/141/Annual-Sales): Annual sales/deed pages discovered; recurring weekday schedule is not an actual auction record. |
| Denver | 0 / 0 | D | [Source](https://www.denvergov.org/Government/Agencies-Departments-Offices/Agencies-Departments-Offices-Directory/Denver-Clerk-and-Recorder/Recording-Division/Denver-Public-Trustee): Official trustee and sheriff pages discovered. 2024 tract-level foreclosure GIS is aggregate, excluded from property opportunities. |
| Dolores | 2 / 1 | R | [Source](https://www.coloradojudicial.gov/node/16402): 2 individually reviewed court notices integrated; 1 published APN matched, 1 unmatched multi-section legal. Current outcomes unverified. |
| Douglas | 0 / 0 | D | [Source](https://www.douglasco.gov/treasurer/tax-lien-sale-information/): Treasurer and public trustee sources discovered; advertised annual tax-lien date is past, no current property availability verified. |
| Eagle | 0 / 0 | D | [Source](https://www.eaglecounty.us/03%20TD%20KIP%20NOTICE%20R601160.pdf): Official prior deed notice R601160 discovered; later resolution and reuse not established. |
| El Paso | 0 / 0 | D | [Source](https://treasurer.elpasoco.com/tax-lien-sale/): Official annual real-estate/mineral PDF discovered. Restricted assessor snapshot remains gated; no new source activated. |
| Elbert | 0 / 0 | D | [Source](https://www.elbertcounty-co.gov/321/Tax-Lien-Sale): Official annual and alternate weather dates discovered, both past; no property-level status or reuse verified. |
| Fremont | 0 / 0 | D | [Source](https://fremontcountyco.gov/treasurer/foreclosure-deeds-trust): Official trustee reports and November 18 pre-sale PDF discovered; pre-sale report cannot establish completed outcome. |
| Garfield | 0 / 0 | D | [Source](https://www.garfieldcountyco.gov/public-trustee/): Official pre-sale/report pages and tax-sale vendor discovered; current rows and reuse not verified. |
| Gilpin | 0 / 0 | P | [Source](https://pt.gilpincounty.org/reports): Historical 2025 pre-sale candidate exactly matched in Phase 5; old post-sale catalog not proof of sale. Rights unresolved. |
| Grand | 0 / 0 | P | [Source](https://www.co.grand.co.us/129/Tax-Liens): Historical tax PDF has accounts R209703/R207259 including condo 1703; no exact parcel crosswalk or reuse clearance. |
| Gunnison | 0 / 0 | D | [Source](https://www.gunnisoncounty.org/213/Online-Tax-Lien-Sale): Official Zeus/SRI annual sale and public trustee page discovered; no paid paper copies requested or current inventory verified. |
| Hinsdale | 0 / 0 | B | [Source](https://hinsdalecounty.colorado.gov/): Nonretryable robots block in web environment. Ordinary assessor tax rolls are not delinquency evidence; no verified distress rows. |
| Huerfano | 0 / 0 | D | [Source](https://huerfano.us/treasurer/): Official treasurer source discovered; no current property-level export or reuse verified. |
| Jackson | 0 / 0 | B | [Source](https://jacksoncounty.colorado.gov/): Official site robots-blocked in web environment; third-party calendar is not property evidence. |
| Jefferson | 0 / 0 | P | [Source](https://www.jeffco.us/2442/List-of-Delinquent-Properties): Official XLSX DocumentCenter 59088 discovered; web MIME/local-network blocker. GIS license does not extend to trustee reports. |
| Kiowa | 0 / 0 | D | [Source](https://www.kiowacounty-colorado.com/kiowa_county_treasurer.htm): Official source with old report links discovered; no verified current rows. |
| Kit Carson | 0 / 0 | B | [Source](https://kitcarsoncounty.colorado.gov/): Official site robots-blocked in web environment; assessor search alone does not evidence distress. |
| La Plata | 0 / 0 | R | [Source](https://foreclosures.lpcgov.org/): Procedural PDFs and judicial case page read; stale index label disagrees with linked case/address. Excluded until document identity/date verified. |
| Lake | 0 / 0 | R | [Source](https://www.lakecountyco.gov/DocumentCenter/View/3166/Revised-ADVERTISING-LIST-2026-10232026): 26-page PDF accessible; initial account/unit entries and conflicting publication/sale dates reviewed. Full row count, APN crosswalks, reuse and current status not established. |
| Larimer | 0 / 0 | R | [Source](https://www.larimer.gov/treasurer/thirdparty/liens/deed/treasurers-deed-auction-reports): December 9 TD20260003 candidate rechecked: old report links, notice fetch unavailable, GovEase no verified property status. Commercial reuse restricted. |
| Las Animas | 0 / 0 | B | [Source](https://lasanimascounty.colorado.gov/): Official site robots-blocked in web environment; December 1 calendar listing is not a verified property auction. |
| Lincoln | 0 / 0 | B | [Source](https://lincolncounty.colorado.gov/): Official site robots-blocked in web environment; no independently verified current property rows. |
| Logan | 0 / 0 | D | [Source](https://www.logancountyco.gov/208/Tax-Liens-Sale): Official page discovered with 2027 schedule; cannot present as an upcoming 2026 property opportunity. |
| Mesa | 0 / 0 | D | [Source](https://www.mesacounty.us/sites/default/files/2025-02/n082241_ts2021-12948_known_interested_parties_notice.pdf): Older official deed-notice PDFs discovered; latest status and intended reuse not verified. |
| Mineral | 0 / 0 | B | [Source](https://mineralcounty.colorado.gov/): Official site robots-blocked; separate newspaper publication discovered but no licensed app ingestion. |
| Moffat | 0 / 0 | D | [Source](https://www.moffattax.com/tax-lien-information): Treasurer-branded official source discovered; November annual sale is past, no current property rows/reuse verified. |
| Montezuma | 1 / 1 | R | [Source](https://www.coloradojudicial.gov/node/15615): 1 reviewed court notice integrated and exact address/lot/subdivision crosswalk validated. Other indexed cases lack verified readable documents. |
| Montrose | 0 / 0 | D | [Source](https://montrosecounty.net/169/Treasurer---Public-Trustee): Official office and sale-procedure sources discovered; list at office is not an available licensed export. |
| Morgan | 0 / 0 | B | [Source](https://morgancounty.colorado.gov/): Official site robots-blocked; normal tax statements in board packet are not delinquency evidence. |
| Otero | 0 / 0 | B | [Source](https://oterocounty.colorado.gov/): Official site robots-blocked; third-party past sale date not a verified property record. |
| Ouray | 0 / 0 | D | [Source](https://www.ouraycountyco.gov/DocumentCenter/View/22696/TAX-LIEN-SALE-BROCHURE-2026): Official annual brochure discovered; past RealAuction schedule, no verified property inventory or reuse. |
| Park | 0 / 0 | D | [Source](https://www.parkcountyco.gov/453/Tax-Lien-Sale): Official tax-sale source discovered; third-party property counts not accepted as authoritative data. |
| Phillips | 0 / 0 | B | [Source](https://phillipscounty.colorado.gov/): Official site robots-blocked; third-party advertised counts not verified or integrated. |
| Pitkin | 0 / 0 | D | [Source](https://www.pitkincounty.com/333/Tax-Lien-Sale): Official RealAuction source discovered; historical terms/date not property-level current evidence. |
| Prowers | 0 / 0 | D | [Source](https://www.prowersco.gov/departments/treasurer): Official treasurer/important-dates sources discovered; current property list and rights not verified. |
| Pueblo | 0 / 0 | D | [Source](https://county.pueblo.org/treasurers-department/2026-tax-lien-sale-information): Official annual tax-sale source and judicial notice filenames discovered; no current verified/licensed corpus integrated. |
| Rio Blanco | 0 / 0 | D | [Source](https://www.rioblanco.gov/government/elected_officials/treasurer/tax_lien_sale.php): Official and legacy-domain tax-sale pages discovered; mixed dates need reconciliation before property event classification. |
| Rio Grande | 0 / 0 | B | [Source](https://www.riograndecounty.org/): Official website robots-blocked. Separate public Tyler host discovered; no automated collection or reuse approval. |
| Routt | 0 / 0 | D | [Source](https://co.routt.co.us/1004/Tax-Lien-Sale): Official annual RealAuction source discovered; past date does not prove lien sold or currently assignable. |
| Saguache | 0 / 0 | D | [Source](https://saguachecountyco-treasurer.tylerhost.net/treasurer/web/): Tyler search discovered; no verified property export/reuse. Court criminal case is unrelated and excluded. |
| San Juan | 0 / 0 | B | [Source](https://sanjuancounty.colorado.gov/): Official site robots-blocked; cached historical deed reference not reclassified as current opportunity. |
| San Miguel | 0 / 0 | D | [Source](https://sanmiguelcountyco.gov/261/Tax-Lien-Sale): Official tax-sale/treasurer sources discovered; current property rows and reuse not verified. |
| Sedgwick | 0 / 0 | B | [Source](https://sedgwickcounty.colorado.gov/): Colorado official site robots-blocked. Kansas Sedgwick results excluded. |
| Summit | 0 / 0 | D | [Source](https://www.summitcountyco.gov/): County-domain search found assessor/procedural documents, no verified distress-property inventory; deeper trustee review remains. |
| Teller | 0 / 0 | D | [Source](https://www.tellercounty.gov/987/2026-Tax-Lien-Sale-Rules): Official sale rules and foreclosure information discovered; no verified current property-level export/reuse. |
| Washington | 0 / 0 | D | Not established: County-specific search did not establish a primary distress publication. Assessor search is not an opportunity source; deeper office verification remains. |
| Weld | 5 / 5 | P | [Source](https://www.coloradojudicial.gov/courts/trial-courts/weld-county/legal-postings): 5 reviewed court notices retained with 5 exact parcel matches. County trustee feed remains restricted; separate finite court facts only. |
| Yuma | 0 / 0 | D | [Source](https://yumacounty.net/treasurer/): Colorado official treasurer discovered; tax-year/event-year distinction unresolved. Arizona sources excluded. |

## Bulk-file opportunities and unresolved cases

**Clear Creek is the strongest newly identified bulk-file candidate.** Its official four-page annual PDF is readable and carries parcel IDs, accounts, legal descriptions and published totals. Four research crosswalks passed the existing exact parcel resolver and inspector, including account R000967 / APN 170735317105, condominium unit 204. The other checked APNs are 208511301010, 183703102020 and 183725201002. See [research results](phase6-artifacts/clear-creek-research-matches.json). These four records are **not app data**. Published total due is an aggregate, not separately established tax principal or current payoff. The complete PDF was not extracted/counted, and partial mineral interests require special scope review before any whole-property presentation. [Official file](https://www.clearcreekcounty.us/DocumentCenter/View/7927/Clear-Creek-Tax-Lien-Sale-2026---PUBLISHED?bidId=).

**Lake has a readable 26-page advertising PDF**, including accounts, unit identifiers and aggregate totals, and an officially linked ArcGIS Experience map. Initial entries and document dates were reviewed; no complete row extraction or total count was established. The cover's publication year conflicts with its 2026 sale instructions, while the county page retains older tentative dates. No single current publication/auction date was invented. The account list is not an APN crosswalk. No Lake record was activated. [Official page](https://www.lakecountyco.gov/362/Delinquent-Tax-Lien-Sale), [PDF](https://www.lakecountyco.gov/DocumentCenter/View/3166/Revised-ADVERTISING-LIST-2026-10232026).

**Boulder:** all seven existing APNs passed fresh parcel/inspector checks. The official index now lists 2026CV31091, 1636 Metropolitan Drive, response December 23. OIT returned unique APN 120536229004 / R0149114 / lot 4 block 1 Golden Bear. The linked notice could not be retrieved after legitimate direct-link/URL-encoding/download attempts; its actual publication/filing date and legal body remain unchecked. It was excluded from the corpus. An index response deadline cannot substitute for a document date or sale date. [Court index](https://www.coloradojudicial.gov/courts/trial-courts/boulder-county/legal-postings).

**Larimer December 9 candidate:** rechecked the county deed-report page, county-hosted notice URL and linked GovEase page. The report page still exposes March 2025 reports and a page-load error. The notice URL was not retrievable in this tool on this pass; prior Phase 5 evidence published December 9, 2026 at 10:00 Mountain for TD20260003, account 0321583 / APN 3029106016. Its exact parcel join passed again. GovEase showed login/search UI and no verified property-specific current result. No registration was made. Therefore **current status remains unverified**, rather than cancelled, sold, withdrawn or confirmed. The December 2 intent-to-redeem deadline is not a court deadline or auction date. Larimer's restrictive commercial terms remain a separate blocker. [Official reports](https://www.larimer.gov/treasurer/thirdparty/liens/deed/treasurers-deed-auction-reports), [terms](https://www.larimer.gov/bocc/legal).

**Prior regional blockers:** eleven regional APN checks passed again (Weld five, Broomfield four including unit 320, Larimer one, Gilpin one). Six of these research parcels remain outside the application. Adams' dated account-only lien data and Grand's condo/account records still lack safe parcel crosswalks. Jefferson's published XLSX has a retrieval/parser-environment blocker; its GIS license does not clear the treasurer report. Weld's county terms remain unresolved; the separate finite court facts do not activate county reports. Gilpin's old pre-sale figures do not prove a completed sale.

**Judicial alternatives:** county-level legal postings and the statewide Cases of Interest publication are useful alternatives to trustee reports, but linked index text and retrieved content can disagree or be stale. A La Plata index label linked to a different case/address, so it was rejected rather than associating the index case with that property. Archuleta's readable response-deadline page lacked a verified publication date/notice; it remains research-only. Criminal, family-law and other unrelated cases were excluded.

## Statewide and federal candidates

The [Colorado foreclosure sales dataset](https://data.colorado.gov/Local-Aggregation/Foreclosure-Sales-in-Colorado-2016/tn2f-pf3u) offers a public-domain designation but contains quarterly county totals. A recent metadata update is not a recent property record. No totals or tract aggregates were converted into opportunities.

The [HUD REO property layer](https://egis.hud.gov/arcgis/rest/services/cpdmaps/HudSfReo/MapServer/1) is property-level and has fields for address, case, stage and acquisition/closing dates. Stage 6 is listed; stages 1-5 are acquired but not yet listed; stages 7-9 are in the sale process, not necessarily closed; stage 10 is closed. No Colorado row set was successfully retrieved here, and its service's blank copyright field is not an express grant of all intended capabilities. It remains disabled. A direct shell count query failed with **EACCES**, while web metadata was readable and web query retrieval failed. This demonstrates an execution-environment failure; it does not demonstrate HUD is unavailable. [Network diagnostic](phase6-artifacts/network-diagnostic.json).

[USAGov's federal property-sale directory](https://www.usa.gov/real-estate-sales) identifies GSA, Treasury, Marshals and BLM channels. No primary property-specific Colorado offering with verified current status, exact parcel mapping and the required reuse scope was established from those channels in this pass. An agency owning land is not proof that it is for sale. Third-party auction aggregators, bank listings and alleged short sales were not treated as authoritative evidence or licensed sources.

## Shared publishing platforms and access requirements

| Platform | Reusable existing path | Access/rights distinction |
| --- | --- | --- |
| Colorado Judicial Drupal HTML/PDF | Individually reviewed facts through existing county adapter and finite corpus | Reviewed public documents require no account. Public posting is not bulk CMS or automation approval. New document identity/date still must be checked |
| GTS foreclosure-report portals | Existing governed manual CSV/XLSX/PDF import contract | Report catalogs may need JS/cookies/session; exact readable rows, export terms and display/storage/refresh scope remain unverified |
| Tyler EagleWeb | Existing county-specific alias mapping and reviewed import contract | Public search may require JS/cookies/guest flow; ordinary tax records do not establish delinquency; no undocumented scraping |
| CivicPlus DocumentCenter / official PDF/XLSX | Existing reviewed importer after approval | A file may be directly downloadable without sign-in while intended reuse remains unresolved; no file rehosting |
| GovEase, RealAuction, Zeus/SRI | Link out to official publication; governed import only after clearance | Public information and bidding registration are distinct. No account, bidder registration, payment or protected export was attempted |
| Official ArcGIS services | Existing exact county/APN resolver and bounded map API | GIS parcel permission is separate from distress-record permission; map access and blank copyright text do not authorize arbitrary republication |

No CAPTCHA, login, robots rule, rate limit or provider restriction was bypassed. Failed web retrieval, unsupported MIME, local EACCES, and provider terms are recorded separately. Independently published newspaper notices were discovery leads, not a workaround for a blocked provider or a license for ingestion.

## Boulder ordinary parcel regression audit and changes

**Current API evidence:** near Folsom, a bounded request returned 290 polygons (174 residential, 96 commercial, 11 vacant, six public, three unclassified). Near Adkinson, 191 polygons (189 residential, two public) returned. Both were covered and not truncated. This confirms data delivery and classification in those requests; it does not prove browser rendering.

The normal parcel fetch/cache is independent of distress record filters. Ordinary fills/outlines require zoom 14 and bounded views no larger than 0.2 degrees; fitting a wider opportunity view can leave those layers below their visibility threshold. The distress overlay uses separate sources/layers and was not found to replace ordinary parcel data. Source/layer order and style-reload handlers were inspected, but the reported visual symptom was not reproduced in an authorized working browser. **The original regression's root cause remains unconfirmed.**

Three scoped resilience changes:

1. Colorado map pages can retry the same official FeatureServer interface after a transport/server/invalid-payload failure on MapServer, preserving fields, bounds, order, page size and offset. Both published layer metadata endpoints were readable. This fallback is tested with injected failures, not claimed as a live provider-outage exercise.
2. The client retries a transient initial failure once after two seconds without requiring another pan. It keeps cached parcels, aborts obsolete work and rejects parsed results from cancelled requests. Moving, toggling layers or unmounting cancels pending work.
3. Failed/partial parcel responses now use no-store, preventing a transient error from receiving the normal ten-minute shared-cache lifetime.

HTTP access/authentication/rate-limit errors and equivalent ArcGIS error codes trigger neither an alternate-interface attempt nor the client retry. Query budgets remain five pages of 1,000 per source, an 8 MB page cap, 18-second per-request timeout and the existing viewport cap. Fallback can double attempts for an affected Colorado page; it adds no retries for other states. These are resilience fixes, not a claim that zoom thresholds or provider behavior caused the earlier symptom.

Both official [MapServer](https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/MapServer/0) and [FeatureServer](https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/FeatureServer/0) publish the same named parcel layer and relevant query fields. Live nonempty ordinary parcel results were checked through the existing API's selected path; direct live nonempty FeatureServer failover was not forced.

## Validation and performance

Evidence: [regression summary](phase6-artifacts/regression-summary.json), [full regression output](phase6-artifacts/regression-tests.txt), [statewide live validation](phase6-artifacts/statewide-validation.json), [regional revalidation](phase6-artifacts/regional-validation.json).

- **283/283 tests pass across 26 Land Intelligence test files**, preserving the prior 277 and adding six Phase 6 tests. Focused distress plus Phase 6: 84/84.
- Whole-repository TypeScript: node node_modules/typescript/bin/tsc --noEmit --pretty false passed. git diff --check passed.
- All 14 integrated exact parcel identities passed geometry and existing inspector HTTP 200 checks. All seven existing Boulder matches retained; condominium 402 and the Dolores combined lots validated. Unit 320 remains a verified research-only Broomfield match. Unit 204 is a verified research-only Clear Creek match.
- Source/production gates, new finite corpora, all-county coverage, cross-county watch serialization/deduplication, forged-evidence rejection, elapsed deadlines, no invented auction dates/financial classifications and failure recovery were checked. Browser-local storage behavior is unit-tested through serialization/revalidation, not newly verified in a running browser.
- Injected map failures test exact bounded fallback, no alternate on access/rate-limit errors, exhausted recovery, genuine empty results, other-state independence and no-store failures. A statewide-size ordinary parcel query returned 422; an invalid parcel identifier returned 400.
- Bounded live ordinary map checks all returned covered: Colorado 290/191 parcels; Utah three; Washington six; Florida 14; North Carolina seven; Wisconsin one. These are small viewport smoke checks, not complete state coverage or device tests.
- Four cached distress endpoint requests took 60.66, 112.1, 10.67 and 10.95 ms, each 65,697 bytes. These are warm local measurements, not cold-start or public-production performance.
- Existing 1,000 test-only record CPU checks passed: median 10.11 ms, p95 17.91 ms for map/list preparation; monitoring merge/projection/filter 23.11 ms. Test fixtures never enter app data. No statewide-scale browser/frame-rate result is claimed.

### Browser verification remains blocked

Both installed Chrome and Edge were retried using the existing authorized browser harness, separate temporary profiles and normal browser security. Both exited **2147483651** before browser verification completed. Checks of loopback CDP ports 9222/9223 found no endpoint; the application's port 3000 is not a browser debugging service. No public remote browser or security-disabled browser was introduced.

[Chrome result](phase6-artifacts/chrome/browser-results.json), [Edge result](phase6-artifacts/edge/browser-results.json). **Desktop, tablet, mobile, rendered map clicks/clusters, actual watch persistence, full browser accessibility and screenshots remain unverified. No screenshots were created.** Component/unit/API results are not substituted for those checks.

## Refresh, freshness and zero-cost operating boundary

No automated distress-source collection is approved or enabled. The existing minute-level bundle reload refreshes governed corpus settings and parcel enrichment; it does not redownload notices or verify court outcomes. Each record retains its actual document date and observation timestamp. A healthy geometry/cache refresh must not set currentVerifiedAt or convert a record to confirmed.

Existing monitored observations, duplicate prevention and evidence-based changed-date/cancellation/resolution reconciliation remain available for permitted reviewed updates. Missing records are not treated as resolved. Arbitrary import preview does not grant storage or activation permission. No new database or background job was introduced.

**Incremental recurring data subscriptions: $0. Paid APIs: $0. New services/dependencies/infrastructure: none. Additional expenditure/deployment: none.** Existing hosting, network/compute usage and human review effort may have costs; this work does not establish that the entire existing application is free to operate. Sustainable free bulk maintenance and the maximum legitimate statewide record count remain unproven.

## Source readiness and remaining Phase 6 work

| Rank | Source/work | Readiness and next evidence needed |
| --- | --- | --- |
| 1 | Four finite reviewed court corpora | Working local development review; 16 observations, 14 mapped parcels. No public/automated feed clearance |
| 2 | Clear Creek annual parcel-ID PDF | Four exact research joins; request explicit display/storage/import/refresh permission and complete extraction/date/scope review |
| 3 | Broomfield HTML and Lake PDF/map | Accessible alternatives; Broomfield four joins, Lake dates/APNs unresolved. Confirm reuse and full bounded export scope |
| 4 | HUD statewide REO | Official property-level service; metadata works but Colorado row retrieval, freshness, licensing/capability scope and exact joins unresolved |
| 5 | Larimer December 9 deed candidate | Exact research join; freshest property-specific status and restrictive commercial rights unresolved |
| 6 | Other county exports, GTS/Tyler/auction systems | Discovery leads only in many counties; pursue explicit permitted exports and source-specific status evidence |
| 7 | State county/tract aggregates | Useful context only; cannot supply property opportunities |

The 37 discovery-only counties and 12 web-blocked counties need deeper primary-source review; not every recorder, court, treasurer, public GIS and government-owned property channel has been exhausted. No total volume or maximum statewide coverage is asserted from this inventory. No verified short-sale or bank-owned feed was established. The original Boulder visual root cause and authorized browser/device checks remain open.

## Permission/status requests prepared - not sent

Use each verified office's contact page from the inventory; verify the recipient before any sending. Do not create bidding accounts or accept new terms to send these requests.

**Shared county request draft**

Subject: Permission for free factual property-notice reuse in Land Intelligence

Please identify a no-cost, authoritative property-level export for published foreclosure, tax-lien or treasurer's-deed proceedings and clarify whether we may (a) manually download, (b) retain dated factual observations and history, (c) display factual identifiers, dates, amounts and source links in a commercial application, and (d) refresh through a documented API or download at an approved interval. Please specify license/terms, attribution, field exclusions, retention, rate limits, correction/redaction requirements and publication/status timestamps. We will not rehost PDFs, photographs, personal allegations or notice prose and will not activate a source until its permitted scope is recorded. If automation is not permitted, please confirm whether reviewed manual imports are allowed. No paid export or service is authorized.

**Source-specific additions**

- Larimer: confirm TD20260003's current scheduled/cancelled/continued/redeemed status and the timestamp/source of that status; clarify APN 3029106016/account 0321583 and whether written scope can permit factual reuse despite the commercial restrictions.
- Clear Creek: identify the annual list's final publication/date basis, current redemptions/withdrawals, a complete permitted machine-readable export, and separate real-property, mineral/partial interests and manufactured-home records.
- Lake: reconcile cover publication dates with the 2026 instructions; supply account-to-APN crosswalk, current sale/redemption status and licensing for the linked tax-lien map.
- Jefferson/Adams/Grand: request a no-cost accessible export and exact county parcel/account/unit identifiers; distinguish principal, interest, fees and aggregate totals.
- Broomfield/Weld and other counties: ask whether factual fields and dated status changes may be retained/displayed separately from copyrighted report content; unrelated GIS licenses are insufficient.
- HUD GIS: confirm this REO layer's current owner/update cadence, supported bounded Colorado query/export, source-specific reuse terms and permitted refresh interval; clarify stage meanings and whether a listing remains publicly available.

No permission request, message, account creation or external write was sent. **No public deployment. Phase 7 remains on hold pending explicit user approval.**
