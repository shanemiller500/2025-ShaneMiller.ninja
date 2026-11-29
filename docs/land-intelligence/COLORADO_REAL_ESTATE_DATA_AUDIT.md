# Colorado real estate data: research and feasibility audit

Audited 2026-11-29. **Research only.** No application code, configuration, dependencies or data were changed, and nothing was ingested. This file is the only repository change.

It builds on, and does not repeat, the earlier audits:
- [PROPERTY_MARKET_AUDIT.md](PROPERTY_MARKET_AUDIT.md) (2026-11-01): the MLS feasibility study and the paid-provider comparison.
- [COLORADO_PROPERTY_DATA_AUDIT.md](COLORADO_PROPERTY_DATA_AUDIT.md) (2026-11-02): county assessor sources.
- [COLORADO_SPRINGS_EXPANSION_PLAN.md](COLORADO_SPRINGS_EXPANSION_PLAN.md): El Paso data, which runs local-only.

> **Update, 2026-11-29: phases R1 and R2 are built** (approved the same day, not committed).
>
> - **R1, open county sales.** `county-sales.ts` queries Adams and Douglas sales live, per parcel and for the "Recent home sales" layer. Adams keys on `parcelnb` = `parcel_id`. Douglas keys on `ACCOUNT_NO` = the composite `account` field, so no crosswalk was needed. Multi-parcel deeds are detected by a shared recording number. Sales are labelled "rule-based" (a priced warranty deed on one parcel), never "qualified".
> - **R2, market availability.** `listing-market-import.mjs` (`npm run land:market:listings`, monthly) writes `data/land-intelligence/market/co-listings.json.gz` (39 KB): 64 counties, Realtor.com Oct 2026 data with a 25-month trend, ZHVI and ZORI. Section 4 is now "Listings and market availability", with county statistics, listing-search links and verified foreclosure and tax-lien links. Two county choropleths were added: days on market and price cuts.
> - **Also fixed:** the Adams Property Values service repeats identical rows, which hid Adams values and doubled the tax estimate. Rows are now de-duplicated.
> - **Verified:** 182/182 tests pass. Live routes and a headless browser pass on Adams, Douglas and El Paso parcels showed no console errors.

> **Update, 2026-11-29 (later): phases R4 and R5 are built** (not committed).
>
> **R4, comparables in Adams, Douglas and Denver.**
>
> - **How it works:** `county-comps-import.mjs` (`npm run land:comps:sync`, monthly) builds `data/land-intelligence/comps/<county>.json.gz`. These hold 5 years of priced, single-parcel warranty sales joined to each county's open building records and parcel points. The same Boulder method is used, plus a holdout backtest and a calibration written into each file. The panel reads the subject's building live (`county-comps.ts`).
>
> | County | Comparable rows | Median error | Held-out coverage |
> | --- | ---: | ---: | ---: |
> | Adams | 42,585 | 6.8% | 80% |
> | Douglas | 41,233 | 7.3% | 83% |
> | Denver | 52,087 | 11.9% | 80% |
>
> For comparison, Boulder's median error is 11.5%.
> - **Limits:**
>   - Douglas vacant-land comparables are limited to parcels of half an acre or more. Smaller "vacant" lots are mostly new homes the county has not yet recorded (419 of 434 such sales were in the last 18 months).
>   - Adams has no land comparables, because it publishes no vacant flag.
>   - Adams's low-confidence band reached only 59% held-out coverage, on 32 sales. The panel shows that figure.
>   - Denver properties missing from the residential-characteristics table are not valued (2,774 sales skipped).
>
> **R5, development activity and public land.**
>
> - **Building permits** (`permits.ts`, `/api/land-intelligence/permits`): Douglas County (unincorporated, CC BY 4.0), Denver residential and commercial (CC BY 3.0) and Boulder County (unincorporated). Each permit is classed as new home, new commercial, addition, demolition or other. They appear as a map layer and as a half-mile summary in section 8. Adams permits are not connected, because the item states no licence.
> - **BLM notices of realty action** (`land-notices.ts`) come from the Federal Register API. They are matched by the county named in the title and listed in section 8. Mapping their legal descriptions would need GovInfo's free API key, because the Federal Register's full text is CAPTCHA-protected for scripts.
> - **New map layers:** "Public land ownership" (BLM surface management tiles, which include State Land Board trust land) and "Vacant land (parcels)".
>
> **Verified:** 192/192 tests pass. A headless browser pass covered comparables, section 8 and the three new layers, with no console errors.

> **Update, 2026-11-29 (latest): phase R3 is built** (not committed).
>
> - **HMDA purchase prices.** `hmda-import.mjs` (`npm run land:market:hmda`, run yearly) writes `co-hmda.json.gz` (41 KB). It covers 2025 and 2024 first-lien purchases of owner-occupied, single site-built homes: 65,638 in 2025. Results are tract, county and state medians, shown only where an area has 5 or more purchases (1,374 tracts in 2025).
> - **Where it appears:** a section 6 card, the "Purchase prices (CO tracts)" map layer, and the printable report.
> - **HUD Fair Market Rents** now work without a token, from HUD's published FMR area layer (FY2026, area level). With `HUD_API_TOKEN` set, the API's Small Area (ZIP-level) rents are used instead.
> - **Deferred:** FHFA appraisal statistics. The latest release is December 2024 (a 145 MB tract file), and it overlaps HMDA, which is a year fresher.
> - **Also fixed:** Boulder County permits published as several points are counted once.

Standing rules carried over:
- Free data only, with no recurring subscriptions.
- No scraping, no undocumented endpoints, and no bypassing access controls.
- "Publicly accessible" is not the same as "reusable".
- Nothing is published until its rights are recorded.
- Each value is labelled as an official record, a calculation or an assumption.

**Evidence labels**

| Label | Meaning |
| --- | --- |
| **Verified (live)** | A read-only request made on 2026-11-29 returned the stated count, fields or file (ArcGIS `returnCountOnly` and statistics queries, HTTP HEAD, or small public CSV downloads to the session scratchpad, not the repo). |
| **Verified (page)** | The provider's own page was read on 2026-11-29. |
| **Source-stated** | Search results or a secondary copy describe it. The page was not read directly, often because it blocks automated fetches. |
| **To verify** | Not confirmed. Needs a person or a written answer. |

---

## 1. Bottom line

1. **Live, property-level for-sale and for-rent listings cannot legally be had for free in an independent public tool.** That covers MLS homes, land, commercial and rentals, with price changes, days on market, photos and descriptions. This re-confirms the November finding:
   - Every MLS route (REcolorado through Bridge, IRES through MLS Grid, Spark, Trestle, Repliers) is licensed to a participating broker for one use: IDX, VOW or back office.
   - REcolorado's 2026 IDX/VOW policy (revised April 2026) still requires a subscriber IDX licence before any access. Its feeds move to Bridge's CONNECT dashboard in September 2026.
   - Zillow's Bridge Public Records API is invite-only.
   - Its legacy Zestimate API was shut down in 2021.
   - Redfin, HUD Home Store and GSA publish no feed, and Redfin's terms are personal and non-commercial.
   - Scrapers for these sites exist (for example, HUD Home Store scrapers on Apify). Using them would break the standing rules.
2. **Much more free, open-licensed sold data exists than the November audit found.** Two county sales services are licensed **CC BY 4.0** and are updated daily:
   - **Adams:** 771,133 transfers (Verified (live)).
   - **Douglas:** 687,620 transfers (Verified (live)).
   - Together with **Denver** (315,999 transfers, CC BY 3.0, already connected), the three counties give open-licensed, multi-year sales histories for **593,550 parcels, 23% of the statewide parcel composite**.
3. **Market-level listing statistics are available for all 64 counties, free, with attribution.**
   - **Realtor.com Economic Research** county file (Verified (live), Oct 2026): 64 Colorado counties and 33,013 active listings, with median list price, new, pending and price-reduced counts, price-reduction share and median days on market, monthly.
   - **Zillow ZHVI:** home values in 64 counties. **Zillow ZORI:** rents in 33 counties.
   - These are aggregates, not individual listings. Their commercial-use terms are unconfirmed, which suits a personal portfolio but needs written confirmation before any commercial use (§5).
4. **A useful Colorado real estate research experience is possible on free data alone.** It can show:
   - Recorded sales and sales history: open-licensed in 3 counties; 5 more with permission; a single last sale statewide in 44 counties.
   - Comparables with a backtested value range in the counties with sales history.
   - County market conditions in all 64 counties: listing inventory, days on market, price cuts, value and rent indexes.
   - Tract-level mortgage-purchase prices from HMDA, statewide.
   - Government land for disposal (State Land Board, BLM).
   - Foreclosure and tax-lien **links** for each county.
   - Building activity.
   - All of the existing engineering, environmental and parcel screening.

   What it cannot show is "this house is for sale right now at $X". That needs one of two things:
   - **Outbound "view listings for this address" links.** They are legal and carry no data; recommended.
   - **A partnership with a Colorado broker for IDX.** That is a product decision (§11).

---

## 2. Phase 1: existing capabilities (verified, code)

### 2.1 What Land Intelligence already has for real estate

| Capability | Where | Coverage | Notes |
| --- | --- | --- | --- |
| Statewide parcels: owner, value, last sale, land use | `parcel-sources.ts`, `parcel-detail.ts`; OIT *Colorado Public Parcels* (2,599,954 parcels, Verified (live)) | 44 of 64 counties; per-county fill in `colorado-coverage.ts` (measured 2026-11-28) | One sale per parcel, unqualified, updated yearly. El Paso and Washington have boundaries only. Larimer, Douglas, Pueblo, Park, Summit, Teller and others publish no sale price. |
| Statewide address search | `colorado-address-search.ts` (uncommitted), OIT Colorado Public Addresses | Statewide | Places the pin inside the right parcel. This is the base for matching addresses to parcels. |
| Denver sales history | `colorado-live.ts`, `recent-sales.ts` | Denver | Live query; `PARID` = composite parcel id. Feeds the "Recent home sales" map layer (3/6/12 months) and a nearby list. |
| Adams values | `colorado-live.ts` (Property_Values service, CC BY 4.0) | Adams | Values and mill levy, **not sales**. Adams sales are a new finding (§3). |
| Boulder full assessor file | `boulder-import.mjs`, `boulder-property.ts`, `boulder-comps.ts` | Boulder | 279k qualified deeds. Comparables backtested at an 11.5% median absolute error. Gated on `LAND_BOULDER_DATA_APPROVED`, because rights are pending. |
| El Paso assessor file and monthly sale files | `elpaso-import.mjs`, `elpaso-property.ts` | El Paso | **Local only** (`.env.local` flags); the County's terms are "all rights reserved". Comparables are not built yet. |
| Comparables engine | `comps.ts` (`selectComparables`, tiers, calibration), `/api/land-intelligence/comparables` | Boulder (calibrated) | Works with any county once that county has a `CompRow[]` and a backtest. |
| Market context | `market.ts`, `market-data.ts`, `market-import.mjs`, `market-layers.ts`; `data/land-intelligence/market/` | National, by state | ACS 5-year, FHFA HPI, Census building permits, FRED. HUD FMR is coded but needs `HUD_API_TOKEN` (unset). |
| Investment calculator | `investment.ts` | Any parcel | Scenario only: ownership, rental and residual land value. |
| Property history timeline | `property-history.ts` | Where sales exist | — |
| Rights registry and guard | `inspection-sections.ts` (`SOURCE_RIGHTS`, `sectionAllowed`), `source-rights-guard.ts` | All sources | Blocks a section or export when its rights are unresolved. **New sources plug in here.** |
| Section 4, "Listings & Leases" | `inspection-sections.ts` | — | Already in the registry. It currently says no licensed listing source exists. |
| County links | `county-links.ts` | Statewide | Already the place for county outbound links (recorder, assessor). |
| Pending-source register | `pending-sources.ts` | — | Already records sources awaiting rights. |

### 2.2 What is missing

- Sales history outside Denver, Boulder and El Paso.
- Comparables outside Boulder.
- County market conditions: listing inventory, days on market, price reductions.
- Any rent data finer than ACS or HUD.
- Foreclosure and tax-lien awareness.
- Government land disposals.
- Building-permit activity outside Boulder.
- "View listings" outbound links.
- A for-sale, sold, rental or land map filter.

### 2.3 Components that can carry future integrations

All of these exist, so no new architecture is needed:
- `colorado-live.ts`: the per-county live-query adapter pattern, with an 8 s timeout and a fallback notice.
- `recent-sales.ts`: viewport sales points and the residential-class filter.
- `comps.ts`: tiers and calibration.
- `market-import.mjs`: static gzip import keyed by FIPS.
- `inspection-sections.ts` and `source-rights-guard.ts`: rights per source.
- `county-links.ts`: outbound links.
- `layers.ts` and `market-layers.ts`: map overlays.
- `colorado-address-search.ts`: address normalization.

---

## 3. Verified data source inventory

**Rights classes:** **A** = free and legally reusable (open licence or public domain) · **B** = free with attribution · **C** = free but needs registration or approval · **D** = personal or non-commercial use only, or the terms forbid reuse · **E** = paid · **F** = restricted or unavailable.

### 3.1 Recorded sales and assessor data (property level)

| # | Source | Endpoint (verified) | Records | Key fields | Freshness | Licence / class | Matching key |
| --- | --- | --- | ---: | --- | --- | --- | --- |
| S1 | **Adams County Property Sales** (new) | `services3.arcgis.com/4PNQOtAivErR7nbT/arcgis/rest/services/Property_Sales/FeatureServer/0` | 771,133; 562,626 priced; 11,842 priced since 2025-11-01 | `accountno, parcelnb, recptno, book, page, deedtype, saledt, grantor, grantee, docfee, docdt, pin, salep` | Edited 2026-11-29 (daily) | **CC BY 4.0 (A/B)**, stated in the ArcGIS item licence | `parcelnb` = composite `parcel_id` (the same key already used for Adams values) |
| S2 | **Douglas County Property Sales Data** (new) | `services.arcgis.com/seTexOicoRXDvRsJ/arcgis/rest/services/OpenData/FeatureServer/7` | 687,620; 472,295 priced; 11,946 priced since 2025-11-01 | `SalesKey, ACCOUNT_NO, SALE_DATE, SALE_PRICE, DEED_TYPE, GRANTOR, GRANTEE, BOOK, PAGE, RECORDING_NO, Location` | Edited 2026-11-29 (daily) | **CC BY 4.0 (A/B)**, with an "as is" disclaimer | `ACCOUNT_NO`. An account-to-parcel crosswalk is needed (Douglas open data parcels layer; **to verify**). |
| S3 | Denver Real Property Sales and Transfers | `services1.arcgis.com/zdB7qR0BtYrg0Xpl/.../ODC_real_property_sales_and_transfers/FeatureServer/51` | 315,999 (up from 314,041 on 2026-11-02) | Parcel, reception, instrument, date, price, grantor, grantee, class, neighborhood | Ongoing | CC BY 3.0 (A/B), already connected | `PARID` |
| S4 | OIT Colorado Public Parcels | `gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/MapServer/0` | 2,599,954 parcels | Owner, actual value, last sale price and date, land use, legal | Yearly | Public (A), already connected | `parcel_id` |
| S5 | Weld County Sales (`Sales_Point_open_data`) | `services.arcgis.com/ewjSqmSyHJnkfBLL/arcgis/rest/services/Sales_Point_open_data/FeatureServer/1` | 244,141 | **`ValuationSale`** (qualified flag), `AccountsInSale`, `GLA`, beds, baths, year built, land acres, property type, class, subdivision, deed code, grantor, grantee, address | Not measured | **D/F until permission is given.** Its licence reads "developed solely for internal use only by Weld County". | `PARCELNO` |
| S6 | Arapahoe `Assessor_Sales_2025`, `Commercial_Sales_2025` | `services2.arcgis.com/OSbOBWdLkmvu5I9F/.../Assessor_Sales_2025/FeatureServer/0` | 18,567 + 569 | `PARCEL_ID, saledate, qu_flg` (qualified), `price, heat_ar` (heated area), address; the commercial layer adds values, square footage and **owner mailing address** | Static (edited 2025-04-29) | **F (to verify).** A staff-owned item in the county organisation with no licence text. Treat it as a reappraisal working file, not a publication. | `PARCEL_ID` |
| S7 | Boulder assessor CSVs | Already imported | 753k sale rows | Full | Nightly at the county | Pending (B1), gated | Folio |
| S8 | El Paso assessor and monthly sale files | assessor.elpasoco.com/assessordata | 277k parcels | Full | Weekly / monthly | **F in production** (local-only decision of 2026-11-28) | Schedule number |
| S9 | Larimer Assessor Public Data Center (Account, Owner, **Sales**, Improvement, Value CSVs; files can exceed 100 MB) | larimer.gov/assessor/publicdata | 181k parcels | Full | Source-stated | Source-stated: "free to the public". The page returns 403 to automated requests, so it was not read. Republication **to verify (C)**. | Account / parcel |
| S10 | Gunnison "Database Downloads", San Juan "Abstract of Assessment & Parcel Data", Weld "Assessor Data Download" | County pages | Small counties | Assessor tables | Source-stated | **To verify** | — |
| S11 | Larimer staff sale-point layers (`SalePoints_070120thru063022`, `ComSalePoints_…063024`) | `services.arcgis.com/4Y5FNypV9g2Wgf92/...` | Not counted | Reappraisal sale points | Fixed periods | **F (to verify).** Staff-owned. | — |
| — | Jefferson, Pueblo, Mesa, Broomfield, Summit, Eagle, Routt, Pitkin, El Paso | No public sales service found in the ArcGIS Online catalog | — | — | — | Jefferson open data is CC BY 4.0, but no sales table was found | — |

**Data-quality notes (Verified (live)):**
- Adams `saledt` ranges from 1901 to **2029-06-19**, so future dates need the same date filter Boulder uses.
- Douglas dates start in 1880.
- No county here publishes a "qualified" flag on its open-licensed layer. Weld's `ValuationSale` and Arapahoe's `qu_flg` both sit on restricted layers. Adams and Douglas therefore need the rule Denver already uses: priced, a warranty-type deed, one parcel. Label it "rule-based, not a county qualification".
- Grantor and grantee are personal names. Show them only where the county itself does, and follow the Phase 2 privacy rule: no mailing addresses.

### 3.2 Listing-level data (for sale, for rent, pending)

| # | Source | Finding | Class |
| --- | --- | --- | --- |
| L1 | REcolorado (Denver metro and the Front Range) through Bridge | IDX, VOW and PDAP licences only. The April 2026 policy requires a subscriber IDX licence. Feeds move to Bridge CONNECT in September 2026. Pricing comes from datalicensing@recolorado.com. The participant setup fee is $275 one-time and the subscription $59.50/month; these are member fees, not data licences (Verified (page)). REcolorado also has an appraiser "Data Export License" (Feb 2026) for appraisers only. | F (independent tool); E (through a broker) |
| L2 | IRES (Northern Colorado) through MLS Grid | A broker-signed licence for each use | F / E |
| L3 | Other Colorado MLSs (Pikes Peak REALTOR® Services, Grand Junction, Durango and others) | Not researched one by one. The same national IDX/VOW framework applies. | F / E |
| L4 | Zillow Bridge Public Records API; Zestimate API | Invite-only; the legacy API was shut down 2021-09-30 (Source-stated, Zillow's page) | F |
| L5 | Redfin | Personal and non-commercial terms; scraping forbidden; no API | D / F |
| L6 | Realtor.com, Homes.com, LoopNet, Crexi, Apartments.com | No outbound API; their terms forbid compiling or scraping | F |
| L7 | HUD Home Store (HUD-owned homes) | No feed or API; no reuse terms on the page (Verified (page)). Third-party scrapers exist and are not used. | F (data); a link is fine |
| L8 | GSA realestatesales.gov (surplus federal property) | No feed or API. Listings read on 2026-11-29 show **no Colorado properties**. | F (data); a link is fine |
| L9 | RentCast API | A free tier of 50 requests a month exists, and the licence permits display. **Excluded by the standing free-only, no-RentCast rule.** Noted for completeness. | C / E |
| L10 | Colorado Housing Search (state-sponsored rental search) | Not verified; no API is known | To verify |

### 3.3 Market-level statistics (aggregates)

| # | Source | Endpoint | Colorado coverage (Verified (live)) | Fields | Freshness | Rights |
| --- | --- | --- | --- | --- | --- | --- |
| M1 | **Realtor.com Economic Research**, county inventory | `econdata.s3-us-west-2.amazonaws.com/Reports/Core/RDC_Inventory_Core_Metrics_County.csv` (903 KB); `…_County_History.csv` (104 MB) | **All 64 counties**, Oct 2026: 33,013 active listings. Examples: El Paso 3,806 active, median list $475k, 70 days on market, 29.7% with price cuts; Jefferson $625k and 36% with price cuts. | Median list price, active/new/pending/price-increased/price-reduced counts and shares, median days on market, pending ratio, month-over-month and year-over-year changes, quality flag. ZIP and metro files also exist. | Monthly (file dated 2026-11-04) | **B (to confirm).** Realtor.com asks for credit to "Realtor.com® Economic Research" and a link back (Source-stated from a mirror; realtor.com blocks automated fetches). FRED marks these series as copyrighted. Commercial terms unconfirmed. |
| M2 | **Zillow ZHVI** (typical home value) | `files.zillowstatic.com/research/public_csvs/zhvi/County_zhvi_uc_sfrcondo_tier_0.33_0.67_sm_sa_month.csv` | **64 counties**, monthly from 2000 through 2026-10 | Index value. ZIP, city and neighborhood files also exist. | Monthly | **B.** "free for public use by consumers, media, analysts, academics and policymakers … Proper and clear attribution of all data to Zillow is required" (Verified (page)). Commercial use is not addressed. |
| M3 | **Zillow ZORI** (observed rent) | `…/zori/County_zori_uc_sfrcondomfr_sm_month.csv` | **33 counties**, through 2026-10 | Rent index | Monthly | B, as M2 |
| M4 | Redfin Data Center market tracker | The old S3 paths now return **403**. The new download page is JavaScript-driven. | — | Sold price, sale-to-list, inventory | Weekly / monthly | **D** (personal, non-commercial). Avoid. |
| M5 | Colorado Association of REALTORS® monthly county reports (prepared by 10K Research from MLS data) | coloradorealtors.com/market-trends | County | Median sold price, days on market, inventory | Monthly | **To verify.** The figures are MLS-derived, so reuse rights depend on CAR and the MLSs. **Link only.** |
| M6 | **HMDA** (FFIEC Data Browser API) | `ffiec.cfpb.gov/v2/data-browser-api/view/aggregations` and `/view/csv` | **79,809 Colorado home-purchase originations in 2024** (Verified (live)). Loan level by census tract. | `census_tract, property_value` (binned), `loan_amount, loan_to_value_ratio, interest_rate, total_units, occupancy_type, construction_method` | Yearly, plus a weekly dynamic dataset | **A** (federal, public) |
| M7 | FHFA HPI (tract, ZIP, county) | Already imported | Statewide | Repeat-sales index | Yearly / quarterly | A, connected |
| M8 | **FHFA UAD aggregate statistics** | fhfa.gov/data/uniform-appraisal-dataset-aggregate-statistics | County and **tract** (Source-stated) | Appraised values, property characteristics, from 23M+ appraisals including condos and FHA | Periodic | A (federal) |
| M9 | Census ACS 5-year | Already imported | Tract and up | Median value, median rent, vacancy, tenure | Yearly | A, connected |
| M10 | Census Building Permits Survey, county | `www2.census.gov/econ/bps/County/` (monthly files through `co2610c.txt` = Oct 2026, Verified (live)) | 64 counties | Permitted units by structure size | Monthly | A, connected (annual today) |
| M11 | HUD Fair Market Rents and **Small Area FMR** (ZIP) | `huduser.gov/hudapi/public/fmr/...` returns `Unauthenticated` without a token (Verified (live)). SAFMR is also on HUD's ArcGIS FeatureServer. | County; ZIP within metros | 40th-percentile rent by bedroom count | Yearly | **C** (free token). HUD's "not endorsed" notice is required. |
| M12 | FRED (mortgage rates; Realtor.com series) | Already used | — | — | Weekly | A for federal series; the Realtor.com series on FRED keep Realtor.com's copyright |
| M13 | Colorado Division of Housing multifamily vacancy and rent survey | doh.colorado.gov/vacancy-and-rent-surveys | Market areas | Vacancy, average rent | **Discontinued after Q2 2020** (state budget) | A (historical PDFs) |
| M14 | Colorado Division of Housing quarterly foreclosure reports | State Library PDFs | All 64 counties (filings and sales) | Counts and rates | Latest found is 2021 Q1. **Whether it continues is to verify.** | A |

### 3.4 Foreclosures, auctions and tax liens

| # | Source | Finding | Class |
| --- | --- | --- | --- |
| F1 | County Public Trustees (all 64 counties run foreclosure sales) | Web search only, no bulk or open dataset found. Jefferson: foreclosure search plus weekly reports and a pre-sale list (posted Tuesday, updated Wednesday and Thursday); sales on GovEase. Adams: search page; online sales at adams.realforeclose.com from 2026-08-12. Boulder: pre-sale list posted Mondays. Denver: moved to "GTS" software on 2026-05-01. Jefferson warns that third-party foreclosure sites "may contain inaccurate or out of date information". | **Link only** (C/F for data) |
| F2 | County Treasurer tax lien sales (yearly, October–November) | Jefferson: delinquent list downloadable as a spreadsheet. Larimer: Excel list from early October, updated nightly. Weld and El Paso: hosted on RealAuction. The lists hold owner names for delinquent taxes. | **Link only.** Ingesting them is technically possible, but it is a privacy-sensitive list of distressed owners and adds little research value. |
| F3 | HUD Home Store / VA / USDA RD / Fannie HomePath / Freddie HomeSteps | No public feeds | Link only |

### 3.5 Land, development and new construction

| # | Source | Finding | Class |
| --- | --- | --- | --- |
| D1 | **Colorado State Land Board** | Publishes auction results and a public GIS map server (slb.colorado.gov/maps). Surface disposals require public bid and notice (C.R.S. 36-1-124). Mineral lease auctions run through EnergyNet in April, August and December. No open surface-sale feed was found. | A (GIS layers, to verify per layer); link for sales |
| D2 | **BLM Notices of Realty Action** | Published in the Federal Register. Example: a 2026 direct sale of 2.13 acres (Browns Park School, Moffat County). The **Federal Register API is free and public domain**, so BLM Colorado realty notices can be found by query. BLM oil and gas lease-sale parcels are on data.gov. | **A** |
| D3 | **Adams County Building Permits** ("Eye On Adams") | `services3.arcgis.com/4PNQOtAivErR7nbT/.../Building_Permits_Eye_On_Adams/FeatureServer/0`: **72,556 permits**, edited 2026-11-28. Fields: type and class of work, use, square footage, status, Accela link. No licence text on the item (the Adams organisation generally uses CC BY 4.0; **to verify**). | A/B (to verify) |
| D4 | Boulder County Building Permits | `maps.bouldercounty.org/.../PLANNING/OP_Accela_Point/MapServer/0` | CC (Verified, catalog licence) |
| D5 | Denver permits; El Paso PlanningProjects; Colorado Springs | Denver: source-stated (open data, CC BY). El Paso and Colorado Springs: local-only. | — |
| D6 | Vacant land identification | Composite `landUse` (filled for most counties) plus Boulder and El Paso land classes, combined with the existing flood, wetland, slope, soil, wells, mines and zoning screening | Derived (D) |
| D7 | USFS and BLM "lands for sale" layers (Eagle County) | Personal ArcGIS items with no licence. Not authoritative. | F |

### 3.6 Outbound links (no data copied)

Linking to a public search page for an address, without framing, copying or scraping, transfers no data. This is the legitimate way to answer "is this property listed right now?". For each parcel the panel can offer "Search listings for this address on Realtor.com / Zillow / Redfin". The same section can link the county Public Trustee foreclosure search, the Treasurer's tax-lien page, HUD Home Store (by ZIP) and the CAR county report. **Check each site's linking terms before launch** (to verify); none was found to forbid plain links.

---

## 4. Coverage by county

**Sales-history tiers:**
- **Open:** a multi-year sales history under an open licence.
- **Permission:** a sales history exists but needs written permission.
- **Last sale:** only the composite's single last sale is available.
- **None:** the composite has no sale price.

| County | Parcels | Sales history | Comparables possible | Values (composite fill) | Market stats (Realtor.com / ZHVI / ZORI) |
| --- | ---: | --- | --- | --- | --- |
| El Paso | 277,007 | **Permission** (S8, local-only today) | Yes, locally | 0% (local file has values) | ✓ / ✓ / ✓ |
| Jefferson | 258,817 | Last sale (52%) | No | 87% | ✓ / ✓ / ✓ |
| Denver | 240,257 | **Open** (S3) | Yes, needs a backtest | 99% | ✓ / ✓ / ✓ |
| Arapahoe | 231,438 | Last sale (64%); **Permission** (S6) | Only with permission | 98% | ✓ / ✓ / ✓ |
| Adams | 188,475 | **Open** (S1) | Yes, needs building facts (§6) | 98% | ✓ / ✓ / ✓ |
| Larimer | 180,961 | None; **Permission** (S9) | Only with permission | 0% | ✓ / ✓ / ✓ |
| Douglas | 164,818 | **Open** (S2) | Yes, needs building facts | 95% | ✓ / ✓ / ✓ |
| Weld | 163,491 | Last sale (79%); **Permission** (S5) | Only with permission (best comps fields) | 98% | ✓ / ✓ / ✓ |
| Boulder | 144,551 | **Permission** (S7, built and gated) | Yes, calibrated | 98% | ✓ / ✓ / ✓ |
| Pueblo | 101,146 | None | No | 100% | ✓ / ✓ / ✓ |
| Mesa | 78,984 | Last sale (85%) | No | 97% | ✓ / ✓ / ✓ |
| Broomfield | 27,476 | Last sale (69%) | No | 97% | ✓ / ✓ / ✓ |
| La Plata, Garfield, Routt, Eagle, Pitkin, Archuleta, Elbert, Montezuma, Rio Grande, Lake, Gilpin, Rio Blanco, Hinsdale, San Juan | 6,000–36,000 each | Last sale (28–85%) | No | 68–100% | ✓ / ✓ / some |
| Park, Summit, Teller, Grand, Clear Creek, Gunnison, Huerfano, Morgan, Saguache, Logan, Yuma, San Miguel, Moffat, Custer, Ouray, Dolores, Sedgwick | 3,000–43,000 each | None (Gunnison: download, to verify) | No | 0–99% | ✓ / ✓ / few |
| Washington | 6,505 | None | No | 0% | ✓ / ✓ / – |
| **20 counties not in the composite** (Alamosa, Baca, Bent, Chaffee, Cheyenne, Conejos, Costilla, Crowley, Delta, Fremont, Jackson, Kiowa, Kit Carson, Las Animas, Lincoln, Mineral, Montrose, Otero, Phillips, Prowers) | — | None | No | — | ✓ / ✓ / – |

**Totals:**

| Tier | Counties | Parcels | Share of the composite |
| --- | --- | ---: | ---: |
| Open | Denver, Adams, Douglas | 593,550 | 22.8% |
| Open + Permission | Adds Boulder, El Paso, Weld, Larimer, Arapahoe | 1,590,998 | 61.2% |

Market statistics cover all 64 counties. HMDA and ACS cover every tract.

---

## 5. Licensing and legal limits

1. **CC BY sources (Adams, Douglas, Denver):** these may be stored, displayed, combined and redistributed, including commercially. Attribution must name the county and link the licence, and any changes must be indicated. The UI must show the attribution next to the data and in exported reports. `SOURCE_RIGHTS` already supports this.
2. **County "as is" disclaimers** (Douglas, Weld) are warranty disclaimers, not use bans. Weld's "solely for internal use only" wording is different: it restricts use, so **do not publish Weld until permission is given**.
3. **A staff-owned working layer is not a publication** (Arapahoe S6, Larimer S11). Being public on ArcGIS Online does not grant reuse. Ask first.
4. **Colorado Open Records Act:** county records are public, and Colorado is a disclosure state for sale prices. A county may still put licence terms on its own download products. Ask each county in writing, as was done for Boulder and El Paso. *This is not legal advice.*
5. **Zillow and Realtor.com aggregates:** attribution is required. Zillow names "consumers, media, analysts, academics and policymakers", which fits a personal portfolio research tool. **Commercial use is not addressed by either.** Get written confirmation before any monetised or client use.
6. **MLS-derived numbers** (CAR reports, Redfin) are link-only.
7. **Personal data:** grantor and grantee names come from public deed records. Show them only per deed, never as an owner profile, and never with mailing addresses. Do not ingest tax-lien or foreclosure owner lists.
8. **No caching limits** apply to the open sources. For the B-class aggregates, store only the monthly files as published and keep the attribution with them.

---

## 6. Integration feasibility (Phase 4)

| Topic | Assessment |
| --- | --- |
| **Matching sales to parcels** | Adams: `parcelnb` = composite `parcel_id`, an exact match. Denver: `PARID`, already done. Douglas: `ACCOUNT_NO` needs a crosswalk to the parcel. Douglas open data includes parcels; whether that layer carries `ACCOUNT_NO` is **to verify**. Fallback: the `Location` field, normalized by `colorado-address-search.ts`, then point-in-polygon, at "candidate" confidence. |
| **Address normalization** | `colorado-address-search.ts` already parses directions, street types and states, and resolves to OIT address points that fall inside parcels. Reuse it for outbound listing links and the Douglas fallback. |
| **Duplicates across providers** | For sales, key by county reception number (Adams `recptno`, Douglas `RECORDING_NO`, Denver reception). The composite's last sale is a duplicate of a county row: prefer the county row and drop the composite sale when the date and price match. Listing duplicates do not arise, because no listing feed is used. |
| **Freshness / expired listings** | Sales: Adams and Douglas are edited daily. Query them live, with a 6 h cache, as Denver works today. Monthly aggregates: a static import, with "as of" dates shown. Not applicable to listings. |
| **Historical sales and comparables** | Adams and Douglas sales carry **no building facts** (area, beds). Comparables need living area. Adams and Douglas assessor building data was not located in this audit (Adams has a twice-yearly "detailed data dump"; Douglas has an MS Access download; both **to verify**). Without building facts, comparables fall back to land $/acre for vacant land and to price only with a wide range. **Each county needs its own holdout backtest** before a range is shown, as Boulder had. |
| **Map search and filters** | Existing "Recent home sales" layer, extended to Adams and Douglas: a viewport `where saledt >= X` query plus the parcel centroid. Filters: **Sold** (3 counties open, 5 with permission), **Vacant land** (land use plus the land-sale rule), **Gov land disposals** (SLB/BLM). **For sale and For rent: not available** (§1); in their place, a county inventory choropleth from Realtor.com active listings and days on market, and ZORI for rent. |
| **Inside parcel inspection** | Section 3 (Sales History) gains Adams and Douglas. Section 4 (Listings & Leases) becomes "Market availability": county inventory, days on market, price-cut share, ZORI or HUD rent, outbound listing links, and foreclosure and tax-lien links. Section 5 gets comparables per county once backtested. Section 6 gets HMDA tract purchase prices and the ZHVI trend. Section 8 gets SLB/BLM disposals and the permit pipeline. |
| **Caching / refresh** | Live county queries: in-process cache (existing pattern), with the CDN on viewport routes. Monthly: `npm run land:market:sync`-style script, gzip, about 1–3 MB for Colorado (Realtor.com current file 0.9 MB national; ZHVI 13.6 MB national, a few hundred KB once cut to Colorado). HMDA: yearly tract aggregate, under 1 MB. |
| **Statewide scale** | No database is needed. Live per-county queries only touch the viewport or one parcel. Static aggregates are keyed by FIPS. Firestore stays unused until a paid provider exists. |
| **Performance** | ArcGIS county services answered in under 1 s in these probes, and the Denver pattern measured 0.1–0.9 s warm. Keep the 8 s timeout and fallback. |
| **Infrastructure cost** | $0 data. Vercel function time and bandwidth stay in the current tier (assumption, given personal-portfolio traffic). |

**Verdict:** free data supports a useful Colorado research experience covering sold, values, market conditions, land and development. It cannot provide live for-sale or rental listings.

---

## 7. Sources ranked by value and reliability

| Rank | Source | Value | Reliability | Rights | Complexity |
| ---: | --- | --- | --- | --- | --- |
| 1 | Adams Property Sales (S1) | High: 188k parcels, 770k transfers, daily | High (official, daily) | A/B | Low: copy the Denver adapter; exact key |
| 2 | Douglas Property Sales (S2) | High: 165k parcels, 688k transfers | High | A/B | Medium: account crosswalk |
| 3 | Realtor.com county inventory (M1) | High: the only free listing-market signal, 64 counties | High (monthly, quality flag) | B (confirm) | Low: static import |
| 4 | Zillow ZHVI / ZORI (M2/M3) | Medium-high: value and rent trends | High | B | Low |
| 5 | HMDA tract purchases (M6) | Medium-high: statewide tract-level price evidence | High (federal) | A | Low-medium |
| 6 | Outbound listing / foreclosure / tax-lien links (§3.6, F1, F2) | High user value at zero data risk | — | n/a | Low: extend `county-links.ts` |
| 7 | Federal Register BLM realty + SLB GIS (D1/D2) | Medium: land-for-sale signal | High | A | Medium |
| 8 | Adams building permits (D3) | Medium: development activity | High | To verify | Low |
| 9 | FHFA UAD tract statistics (M8) | Medium | High | A | Medium (large file) |
| 10 | HUD FMR/SAFMR (M11) | Medium: rent benchmark | High | C (free token) | Very low (code exists) |
| 11 | Weld / Arapahoe / Larimer sales (S5/S6/S9) | Very high **if** granted (qualified flags, GLA) | High | Permission | Medium |
| 12 | Census BPS monthly (M10) | Low-medium (already yearly) | High | A | Very low |

---

## 8. Estimated ongoing costs

| Item | Monthly |
| --- | ---: |
| All recommended data sources | **$0** |
| HUD API token | $0 |
| Hosting (existing Vercel), Firestore unused | $0 incremental (assumption) |
| **Excluded paid options, for reference:** RentCast (free 50 requests, then paid), ATTOM (from $500), MLS through a broker (REcolorado and IRES licence fees unpublished; Spark $50 per MLS) | not planned |

---

## 9. Proposed integration architecture

No new architecture. Three thin additions are generalisations of existing code:

```
                      ┌────────────── inspection-sections.ts (SOURCE_RIGHTS, attribution) ─────────────┐
                      │                                                                                │
County sales registry (new, generalises colorado-live.ts):                                             │
  { county, url, keyField→parcel, dateField, priceField, deedField, marketRule, licence, attribution }   │
    ├─ denver  (exists)   ├─ adams (S1)   ├─ douglas (S2, crosswalk)   └─ [weld|arapahoe|larimer] gated  │
        │ per-parcel history (section 3)    │ viewport sold points (recent-sales layer)                  │
        └──────────────► CompRow[] ──► comps.ts + per-county calibration (after backtest) ─► section 5    │
                                                                                                         │
Monthly market import (extends market-import.mjs):                                                       │
  Realtor.com county + ZHVI + ZORI + HMDA tract → data/land-intelligence/market/co-*.json.gz ─► sections 4/6, choropleths
                                                                                                         │
Links (extends county-links.ts): listing search, Public Trustee, Treasurer lien sale, HUD Home Store ─► section 4
Land disposals: Federal Register API (BLM CO) + SLB layers → small cached list/points ─► section 8, map filter
```

Each source carries `licenseId`, `attribution`, `collectedAt` and a `verification` tier: "official record", "rule-based market sale" or "aggregate index".

---

## 10. Phased implementation plan (for approval, one phase at a time)

| Phase | Scope | Needs permission? | Effort (est.) | Validation |
| --- | --- | --- | --- | --- |
| **R1: Open county sales** | County sales registry; Adams + Douglas adapters (date sanity, rule-based market sale, CC BY attribution); Sales History and the recent-sales map layer for 3 counties; Douglas crosswalk | No | 3–5 days | Fixture tests per county; live spot-checks against the county viewers; probe log |
| **R2: Market availability (all 64 counties)** | Monthly import of Realtor.com county inventory, ZHVI and ZORI (Colorado only, with attribution); section 4 rebuilt as "Market availability"; county inventory, days-on-market and price-cut choropleths; outbound listing, foreclosure and tax-lien links per county | No (confirm Realtor.com terms first) | 3–4 days | Totals reconcile with the source files (33,013 active, Oct 2026); link checker |
| **R3: Price evidence statewide** | HMDA tract purchase-value aggregates; FHFA UAD tract statistics; HUD FMR/SAFMR (free token) | Token only | 3–4 days | Tract joins; ACS cross-check |
| **R4: Comparables beyond Boulder** | Find Adams and Douglas building facts (assessor downloads); comps rows; holdout backtest and calibration per county; vacant-land $/acre comps | No for Adams/Douglas | 5–8 days | Backtest MAE and range coverage reported per county; no range shown until it passes |
| **R5: Land and development** | Federal Register BLM CO realty notices; SLB layers; Adams (and Boulder) permit layer; "Vacant land" and "Gov land disposal" map filters | No | 3–5 days | Notice count vs. Federal Register search; layer licences recorded |
| **R6: Permission-gated counties** | Send permission emails (no code) to Weld, Arapahoe, Larimer and Jefferson (does a sales table exist?), and the Boulder follow-up; build behind per-county flags, local-only until approval | **Yes** | Emails 0.5 day; adapters 2–3 days each | Written answers filed in `pending-sources.ts` |
| **Decision gate** | Live listings: (a) stay with links (recommended), (b) a Colorado broker IDX partnership, (c) lift the RentCast exclusion | Your decision | — | — |

---

## 11. Remaining gaps and alternatives

| Gap | Why | Best legitimate alternative |
| --- | --- | --- |
| Active for-sale homes, land and commercial, with price, price cuts, days on market, photos and descriptions | MLS-licensed; no free API | Outbound listing links; county aggregates (M1); **or** a broker IDX partnership, which makes the product a broker site under IDX display rules |
| Pending sales per property | MLS only | Pending counts and pending ratio by county (M1) |
| Rental listings | No free source | ZORI, HUD FMR/SAFMR, ACS rent; outbound links |
| Commercial for-sale and lease comps | CoStar, LoopNet, Crexi forbid reuse | Commercial sales from county records (Adams, Douglas, and Weld with permission); scenario calculator |
| Qualified-sale flags in the open counties | Only on restricted layers | A documented rule; ask Weld and Arapahoe for their flags |
| Property-level AVM | No free licensed AVM | Assessor actual value plus backtested comparables; never call it "market value" |
| Foreclosure and tax-lien data | Web searches only, privacy-sensitive | Per-county links; Division of Housing county rates if still published |
| 20 counties missing from the composite and 25+ with no sale price | Not published by those counties | Ask OIT about the next composite vintage; per-county outreach where it matters |
| Owner-submitted listings | Possible (owners may list their own property), but needs accounts and moderation | Not recommended for now |

---

## 12. Decisions needed

1. Approve **R1 + R2** as the first build (my recommendation: no permissions needed, 3 open counties plus all-county market data).
2. Should I draft written-confirmation emails to Realtor.com (economics@realtor.com) and Zillow Research about display in a public portfolio tool?
3. Should I draft permission emails to Weld, Arapahoe, Larimer and Jefferson (phase R6)?
4. Live listings: confirm "links only", or open the broker or RentCast discussion.

---

## Sources

**Verified (live) endpoints, 2026-11-29**
- [Adams County Property Sales FeatureServer](https://services3.arcgis.com/4PNQOtAivErR7nbT/arcgis/rest/services/Property_Sales/FeatureServer/0) · [Adams Building Permits](https://services3.arcgis.com/4PNQOtAivErR7nbT/arcgis/rest/services/Building_Permits_Eye_On_Adams/FeatureServer/0)
- [Douglas County Property Sales Data](https://services.arcgis.com/seTexOicoRXDvRsJ/arcgis/rest/services/OpenData/FeatureServer/7)
- [Denver Real Property Sales and Transfers](https://services1.arcgis.com/zdB7qR0BtYrg0Xpl/arcgis/rest/services/ODC_real_property_sales_and_transfers/FeatureServer/51)
- [Weld Sales_Point_open_data](https://services.arcgis.com/ewjSqmSyHJnkfBLL/arcgis/rest/services/Sales_Point_open_data/FeatureServer/1) · [Arapahoe Assessor_Sales_2025](https://services2.arcgis.com/OSbOBWdLkmvu5I9F/arcgis/rest/services/Assessor_Sales_2025/FeatureServer/0)
- [OIT Colorado Public Parcels](https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/MapServer/0)
- [Realtor.com county inventory CSV](https://econdata.s3-us-west-2.amazonaws.com/Reports/Core/RDC_Inventory_Core_Metrics_County.csv) · [Zillow ZHVI county CSV](https://files.zillowstatic.com/research/public_csvs/zhvi/County_zhvi_uc_sfrcondo_tier_0.33_0.67_sm_sa_month.csv) · [Zillow ZORI county CSV](https://files.zillowstatic.com/research/public_csvs/zori/County_zori_uc_sfrcondomfr_sm_month.csv)
- [HMDA Data Browser API](https://ffiec.cfpb.gov/documentation/api/data-browser/) · [Census BPS county files](https://www2.census.gov/econ/bps/County/) · [HUD FMR API](https://www.huduser.gov/portal/datasets/fmr.html)

**Provider pages**
- [REcolorado data delivery](https://recolorado.com/data/) · [REcolorado data policy](https://cdn.recolorado.com/files/data/DataPolicy.pdf) · [REcolorado appraiser export licence](https://recolorado.com/?p=27315)
- [Zillow public data terms](https://zillowgroup.com/developers/api/public-data/real-estate-metrics) · [Zillow Public Records API (invite-only)](https://www.zillowgroup.com/developers/api/public-data/public-records-api/) · [Zillow Zestimate API](https://www.zillowgroup.com/developers/api/zestimate/zestimates-api/)
- [Redfin Terms of Use](https://www.redfin.com/about/terms-of-use) · [Redfin Data Center downloads](https://www.redfin.com/news/data-center/downloads/)
- [GSA Real Estate Sales](https://www.realestatesales.gov/) · [HUD Home Store](https://www.hudhomestore.gov/)
- [FHFA UAD aggregate statistics](https://www.fhfa.gov/data/uniform-appraisal-dataset-aggregate-statistics) · [HUD SAFMR FeatureServer](https://services.arcgis.com/VTyQ9soqVukalItT/ArcGIS/rest/services/HUD_PDR_Small_Area_Fair_Market_Rents/FeatureServer)
- [CO Division of Housing vacancy and rent surveys](https://doh.colorado.gov/vacancy-and-rent-surveys) · [DOH foreclosure report, 2021 Q1](https://spl.cde.state.co.us/artemis/locserials/loc1118internet/loc11182021q1internet.pdf)
- [CAR market trends](https://coloradorealtors.com/market-trends/)
- [State Land Board auction results](https://slb.colorado.gov/public-notices/auction-results) · [SLB maps](https://slb.colorado.gov/maps) · [BLM Browns Park School sale](https://www.blm.gov/announcement/blm-seeks-input-proposed-sale-browns-park-school-land) · [Federal Register notice 2026-00509](https://public-inspection.federalregister.gov/2026-00509.pdf)
- [Jefferson County foreclosure search](https://www.jeffco.us/2343/Search-Foreclosures) · [Adams Public Trustee](https://adamscountyco.gov/our-county/elected-officials/treasurer-public-trustee/public-trustee-division) · [Denver Public Trustee](https://denvergov.org/Government/Agencies-Departments-Offices/Agencies-Departments-Offices-Directory/Denver-Clerk-and-Recorder/Recording-Division/Denver-Public-Trustee) · [Boulder foreclosure sales](https://bouldercounty.gov/property-and-land/public-trustee/foreclosure/sale)
- [Jefferson tax lien pre-sale](https://www.jeffco.us/2432/Pre-Sale-Procedures) · [Larimer tax lien sale](https://www.larimer.gov/treasurer/liens/sale) · [Weld tax lien sale](https://www.weld.gov/Government/Departments/Treasurer-Public-Trustee/Treasurer/Tax-Lien-Sale-Information) · [El Paso tax lien sale](https://treasurer.elpasoco.com/?p=3143)
- [Larimer Assessor Public Data Center](https://larimer.gov/assessor/publicdata) · [Weld assessor data download](https://www.weld.gov/Government/Departments/Assessor/Data-Download) · [Gunnison database downloads](https://gunnisoncounty.org/821/Database-Downloads) · [San Juan parcel data](https://sanjuancounty.colorado.gov/data) · [Colorado ARL ch. 3, sales confirmation](https://arl.colorado.gov/chapter-3-sales-confirmation-and-stratification)
