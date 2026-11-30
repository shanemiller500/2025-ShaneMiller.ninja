# Louisiana data source inventory

Audit date: **2026-11-29**. Read-only. No application code, configuration, Firebase data or rules were changed; nothing was imported or stored. Companion documents: [audit](LOUISIANA_LAND_INTELLIGENCE_AUDIT.md) and [implementation plan](LOUISIANA_IMPLEMENTATION_PLAN.md).

## How to read this inventory

Every row below was checked from this workstation on 2026-11-29 unless marked otherwise. The verification levels follow [DATA_SOURCE_MATRIX.md](DATA_SOURCE_MATRIX.md):

| Level | Meaning |
| --- | --- |
| **Q** Query verified | Layer metadata read, `returnCountOnly` count returned, and at least one real record inspected. |
| **C** Count verified | Metadata and record count returned; no sample inspected (or sample query rejected). |
| **M** Metadata only | Service directory or metadata opened; no count. |
| **F** Failed request | The request failed (timeout, TLS, HTML instead of JSON, 5xx). This is **not** proof that the data is unavailable. |
| **T** Token required | The service answered `499 Token Required`. Restricted, not public. |
| **U** Unverified | Named by an official page or search result, but not opened from here. No endpoint claim is made. |

**Rights** describes only what was actually found. "Not stated" means no license or terms were found on the service, item or catalog record. It does **not** mean reuse is allowed. Under the project's standing rule, unresolved rights block publication.

Probes were bounded: metadata, one count, one record. Owner names and mailing addresses appeared in some samples. They are deliberately **not** reproduced here.

---

## 1. Property and cadastral data

### 1.1 Statewide

| Dataset | Publisher | Endpoint | Level | Findings |
| --- | --- | --- | --- | --- |
| Statewide parcel layer | — | none found | — | **No official statewide Louisiana parcel layer exists.** No LAGIC, Office of Technology Services or Louisiana Tax Commission product was found. A third-party aggregator claims 2,830,256 Louisiana parcel records ([landrecords.us](https://landrecords.us/documentation/coverage/states/22-louisiana)); that is a private compilation and was not used. |
| Parish boundaries | DENR (SONRIS COMMON layer 11), LDOTD, GOHSEP | `https://sonris-gis.dnr.la.gov/arcgis/rest/services/DNRSvc/COMMON/MapServer/11` | C | 64 polygons. Also in Census TIGER (already used by the app). |
| PLSS townships and sections | DENR SONRIS COMMON | `.../DNRSvc/COMMON/MapServer/6, 7, 12, 13` | C | 25,896 township lines and 151,426 section lines (1:24k); 6,246 townships and 63,931 sections (1:100k). Much of south Louisiana uses irregular colonial "sections" and arpent claims, so PLSS is not a uniform grid there. |
| State-owned and leased lands | DENR SONRIS COMMON layer 18 | `.../COMMON/MapServer/18` | C | 1,249 polygons. |
| Minerals retained from state land sales | DENR SONRIS COMMON layers 29/30 | `.../COMMON/MapServer/29` | C | 5,450 polygons: state-retained mineral interests. |
| Index of parish parcel links | ArcGIS Online user "GDITAdmin" | ArcGIS Online items titled "Parcels - LA - \<Parish\>" | M | An index of links, all registered 2022-07-16 for 27 parishes. It is **not a publisher**; each item points at the parish's or vendor's own server (see §1.2). Useful as a discovery aid only. |

### 1.2 Parish parcel services (all 64 parishes)

Method: three ArcGIS Online catalog searches per parish (`"<Parish> Parish" parcels`, `<Parish> Louisiana parcel`, `<Parish> parish assessor`), plus direct probes of government GIS servers. Every candidate layer's metadata and record count were requested. "None found" means no public parcel service surfaced in the ArcGIS Online catalog and none was found at the parish's known server. Many assessors use vendor web apps (for example qPublic) with no open API.

Classification:

- **A**: government publisher, public, queryable.
- **A-f**: government host, request failed.
- **B**: public, but publisher, licence or currency unclear.
- **C**: token required.
- **D**: third-party copy only. Not to be used.
- **E**: none found.

| FIPS | Parish | Class | Best candidate (publisher) | Records | Attributes beyond geometry | Notes |
| --- | --- | --- | --- | ---: | --- | --- |
| 22001 | Acadia | A | Assessor org: `services3.arcgis.com/cWVjJ3EL88oVeYPk/.../CAMA_Parcels_Public_View/FeatureServer/0` | 46,637 | Parcel no., assessment no., taxpayer and owner, acreage, ward | Edited 2026-10-30. No licence stated. Owner and mailing fields present (never request them). |
| 22003 | Allen | B | TotaLand (vendor): `gis3.totaland.com/.../Allen/AllenReference2/MapServer/14` | 17,481 | Not inspected | Vendor-hosted. A consultant copy (17,706) and a 2023 adjudicated-property extract (66) also exist. |
| 22005 | Ascension | A-f / partial | Parish server `geo.apgov.us/apgarc/...` returned HTML. Parish ArcGIS Online `AscensionGeneralBasic/FeatureServer/4` | 64,592 | Lot number, plat, subdivision, **zoning**, acreage | Layer 4 is subdivision **lots**, not tax parcels. Tax parcels exist only as consultant copies. |
| 22007 | Assumption | C | Consultant (CSRS) copy, token | — | — | A 2019 copy elsewhere (14,275) is a consultant duplicate. |
| 22009 | Avoyelles | C | `gissrv1.romlc.net/.../WebMaps/LA_Assessors/MapServer/2` | — | — | Shared vendor server for 9 parishes; **Token Required**. |
| 22011 | Beauregard | E | — | — | — | |
| 22013 | Bienville | B | `services7.arcgis.com/rxjYSJmWllCcGWDd/.../Bienville(Parcels)(2018)` | 18,032 | Not inspected | 2018 vintage. Publisher unknown. |
| 22015 | Bossier | C | romlc `LA_Assessors/MapServer/7` | — | — | Token. |
| 22017 | Caddo | C | romlc `LA_Assessors/MapServer/3` | — | — | Token. Shreveport and Caddo GIS hosts tried; not resolvable. |
| 22019 | Calcasieu | A | Calcasieu Parish Police Jury: `lak-dc-arcgis2.cppj.net/arcgis/rest/services/HubLayers/Parcels/FeatureServer/0` | 168,029 | PIN, assessment, physical address, ward, **zoning and ordinance** | Edited 2026-06. A TotaLand copy (109,867) also exists. No licence stated. |
| 22021 | Caldwell | E | — | — | — | |
| 22023 | Cameron | B | `services1.arcgis.com/mI6oAOl02j67RDtJ/.../Parcels_Cameron_Parish` | 11,918 | Not inspected | 2023. Publisher unclear. |
| 22025 | Catahoula | B / F | efsedge (vendor) `.../Catahoula_Parish/Parcels/FeatureServer/1` | — | — | Returned HTML (failed). |
| 22027 | Claiborne | E | — | — | — | |
| 22029 | Concordia | E | — | — | — | |
| 22031 | De Soto | E | — | — | — | |
| 22033 | East Baton Rouge | **A** | EBRGIS and Assessor: `maps.brla.gov/gis/rest/services/Cadastral/Tax_Parcel/MapServer/0` | 205,820 | Assessment no., PRONO, address, subdivision, lot/block, **legal description**, flood zone, sale year, status, homestead exemption, land / improvement / fair-market / assessed value | "Updated annually … maintained by the EBR Parish Assessor's Office." Open-data copies are **Public Domain** (§1.3). |
| 22035 | East Carroll | E | — | — | — | |
| 22037 | East Feliciana | A | Assessor org: `services6.arcgis.com/KLV8PjHx4dhS4u83/.../EFAOParcelsPV/FeatureServer/0` | 16,776 | PIN, lot no., zoning request | Edited 2026-11-20. No licence stated. |
| 22039 | Evangeline | C | Assessor vendor org (ES2), token | — | — | |
| 22041 | Franklin | E | — | — | — | |
| 22043 | Grant | C | romlc `LA_Assessors/MapServer/9` | — | — | Token. |
| 22045 | Iberia | A-f | `gis.iberiagov.net/server/rest/services/Parcels/AssessorServiceMay2020/MapServer/0` | — | — | TLS certificate name mismatch. A failed request, not an absence. |
| 22047 | Iberville | C | romlc `LA_Assessors/MapServer/1` (Iberville and West Baton Rouge) | — | — | Token. Consultant copies (17,471) exist. |
| 22049 | Jackson | E | — | — | — | |
| 22051 | Jefferson | **A** | Jefferson Parish: `jpgis.jeffparish.net/server/rest/services/Parcels/MapServer/0` (also `eweb.jeffparish.net/.../SCP/MPN/MapServer/3`) | 155,080 | Subdivision, square, lot, **primary zoning, overlay, flood zone, BFE, levee buffer zone** | No owner or value fields. Copyright "Jefferson Parish Planning Dept." The description disclaims survey accuracy. |
| 22053 | Jefferson Davis | E | — | — | — | |
| 22055 | Lafayette | A-f / D | Assessor `webgis.lafayetteassessor.com/.../Sidwell/TaxParcelPublic/MapServer` | — | — | Timed out. The only reachable copy (`Parish_Parcels__All_`, 116,693 Lafayette rows) is **Regrid-derived** (Regrid schema `ll_uuid`, `ll_gisacre`) and excluded. Lafayette Consolidated Government's `maps.lafayettela.gov` exposes address points and streets, but no parcels found. |
| 22057 | Lafourche | B | North Lafourche Conservation, Levee and Drainage District: `services7.arcgis.com/4SUeHSEFUQHen9tg/.../LafourcheParishParcels2020` | 56,246 | Not inspected | A 2020 copy held by a government agency that is not the assessor. |
| 22059 | LaSalle | E | — | — | — | |
| 22061 | Lincoln | C | romlc `LA_Assessors/MapServer/4` | — | — | Token. |
| 22063 | Livingston | B | `services8.arcgis.com/IUHRIaPhRaOrUMFb/.../Livingston_Parish_Assessor_Parcels` | 5,541 | Not inspected | Far below the parish total, so likely partial. The parish government's own service has no polygon layer, and its utility proxy errored. |
| 22065 | Madison | E | — | — | — | |
| 22067 | Morehouse | E | — | — | — | |
| 22069 | Natchitoches | C | romlc `LA_Assessors/MapServer/5` | — | — | Token. Personal copies (29,443) excluded. |
| 22071 | Orleans | **A** | City of New Orleans: `gis.nola.gov/arcgis/rest/services/LGIM/TaxParcelQuery/MapServer/0` | 161,893 | Parcel ID, use and class, site address, **land value, current/prior assessed value, taxable value, taxes owed**, residential floor area, year built, water/sewer service, lot/square, `LASTUPDATE` | Sample record: land value 28,800, assessed value 120,400, updated 2026-06-15. Many descriptive fields are null. **ArcGIS 10.4: rejects `resultRecordCount`; OBJECTIDs start near 109,365,217.** Disclaimer: "provided for general informational purposes." |
| 22073 | Ouachita | A | City of Monroe org: `services7.arcgis.com/MwglueBMxIOHOjKe/.../Public_Parcels/FeatureServer/0` | 92,073 | Parcel_ID, RPID only | Edited 2026-02-09. |
| 22075 | Plaquemines | D | `services1.arcgis.com/fe3XWHMASK948q2c/.../PlaqueminesParcelLayer` | 18,265 | — | The hosting org belongs to a test account ("daviddcbudtest"), so provenance is unknown. Consultant copies also exist. |
| 22077 | Pointe Coupee | E | — | — | — | |
| 22079 | Rapides | C | romlc `LA_Assessors/MapServer/0` | — | — | Token. |
| 22081 | Red River | E | — | — | — | |
| 22083 | Richland | D | Same test-account org: `RichlandParcels` | 18,753 | — | Provenance unknown. |
| 22085 | Sabine | E | — | — | — | |
| 22087 | St. Bernard | **A** | St. Bernard Parish Government: `lucity.sbpg.net/arcgis/rest/services/ComDev/Parcels3/FeatureServer/0` | 21,779 | Parcel no., address, legal description, S-T-R, **assessed value, homestead value, sale price, sale date, deed no., book/page, `Qualified`, `LTCStatus`** | "Provided for public information only." |
| 22089 | St. Charles | E | — | — | — | No parish GIS host resolved. |
| 22091 | St. Helena | E | — | — | — | |
| 22093 | St. James | B | `services7.arcgis.com/UgFir2NPOBP6GiJV/.../Tax_Parcels_View_2` | 10,487 | Not inspected | Edited 2026-11-17. Publisher not confirmed. The regional planning commission (SCPDC) holds a Gramercy subset (1,331). |
| 22095 | St. John the Baptist | B | South Central Planning and Development Commission (SCPDC): `services5.arcgis.com/NaE1rjvJf3JdTAkI/.../St_John_PBI_WFL1/FeatureServer/3` | 26,805 | Not inspected | Copy held by a regional planning body. The disclaimer reads "provided 'as is' without warranty." |
| 22097 | St. Landry | D | Test-account org: `StLandryParcels` | 62,213 | — | Provenance unknown. A 2020 I-49 project extract (3,419) is not a parish layer. |
| 22099 | St. Martin | E | — | — | — | |
| 22101 | St. Mary | E | — | — | — | |
| 22103 | St. Tammany | **A** | St. Tammany Assessor and Parish GIS: `services6.arcgis.com/qTudxJc3aZ26vKe6/.../STP_Parcels_2025/FeatureServer/0` | 135,083 | REID, Assessment, physical address, PARCEL_ID | Annual layer, last updated 2025-10-21. © St. Tammany Parish Assessor's Office and Parish Government. |
| 22105 | Tangipahoa | **A** | Tangipahoa Parish: `tangis.tangipahoa.org/server/rest/services/Cadastral/TaxParcelAssessment_A/MapServer/0` | 76,254 | Assessment and parcel no., tax year, S-T-R, subdivision, **transfer date, purchase price, `Verified`, instrument type, book/folio, `tax_sale`, tax-sale date**, occupancy, vacant lot, **drainage, fire, garbage, lighting, mosquito, recreation, road and school districts**, council and precinct | 41,766 rows have a price between 0 and 5 M. **Quality flags:** the sample had `tax_year` 2027 and a placeholder price of 99,999,900; `tax_sale='Y'` returns 0 rows. A date-filtered count query errored. Disclaimer: "not survey-quality." |
| 22107 | Tensas | E | — | — | — | |
| 22109 | Terrebonne | A | Terrebonne Parish Consolidated Government: `gis.tpcg.org/server/rest/services/Assessor/Parcel/FeatureServer/0` | 55,544 | Account no., `parishProp`, lat/long | IDs only. The TPCG Assessor folder also has `Assessors_Map`, `Parcel_Join` and `ParcelRoadROW`. |
| 22111 | Union | E | — | — | — | |
| 22113 | Vermilion | D | Regrid-derived copy only (44,509 Vermilion rows in `Parish_Parcels__All_`) | — | — | Excluded: Regrid licence. |
| 22115 | Vernon | B / F | efsedge (vendor) `.../Vernon_Parish/Vernon_Vector/MapServer/19` | — | — | Returned HTML (failed). |
| 22117 | Washington | E | — | — | — | Catalog matches were for Washington **State**. |
| 22119 | Webster | E | — | — | — | |
| 22121 | West Baton Rouge | C | romlc `LA_Assessors/MapServer/1` | — | — | Token. |
| 22123 | West Carroll | E | — | — | — | |
| 22125 | West Feliciana | E | — | — | — | |
| 22127 | Winn | E | — | — | — | |

**Totals:**

| Class | Parishes | Records verified |
| --- | ---: | --- |
| A (government, public, queryable) | 11 | 1,134,967 tax-parcel records (Tangipahoa counted from `TaxParcel_A`, 76,253) |
| A-f (government host failed) or partial (Ascension lots) | 3 | — |
| B (public, unclear publisher or licence) | 9 | — |
| C (token) | 11 | — |
| D (third-party copy only) | 4 | Vermilion, Plaquemines, Richland, St. Landry |
| E (none found) | 26 | — |

That is 64 parishes. Lafayette is counted under A-f.

*Corrected 2026-11-29 during Phase L1:* the first version listed B as 12 and E as 23 (which summed to 64 only by miscounting), and the A total as 1,134,968. Rows in the table above were unchanged; only the tally was wrong. The Phase L1 registry encodes these counts and a unit test checks them.

### 1.3 Parish and city open-data portals (property records)

| Dataset | Publisher | Endpoint | Level | Rows | Updated | Licence (as stated) |
| --- | --- | --- | --- | ---: | --- | --- |
| Tax Parcel | EBR Assessor and DIS | `data.brla.gov` `ei2c-krsr` | M | — | 2026-04-30 | Public Domain |
| **EBRP Tax Roll** (multi-year) | EBR Parish Assessor | `data.brla.gov/resource/myfc-nh6n.json` | C | 4,019,268 | 2026-01-20 | Public Domain |
| Property Information (lot, zoning, districts, land use) | City-Parish Planning Commission | `data.brla.gov/resource/re5c-hrw9.json` | C | 223,056 | 2026-11-23 | Public Domain |
| Adjudicated Parcel (geometry and values) | EBR Assessor | `data.brla.gov/resource/shrr-fsqq.json` | C | 4,527 | 2026-05-06 | Public Domain |
| Adjudicated Property (historic) | EBR Assessor | `data.brla.gov/resource/a4h4-zi7e.json` | C | 52,056 | 2024-02-27 | Public Domain |
| Parcels (geometry, situs, geopin, acres) | City of New Orleans | `data.nola.gov/resource/v9q5-fz7t.json` | C | 151,253 | 2026-11-29 | **None stated** |
| Lots / Parcels To Join | City of New Orleans | `m5br-772y`, `pzqp-4ri7` | M | — | 2026-11 | None stated |

EBR Tax Roll columns include `tax_year`, `assessment_no`, `assessment_status`, `transfer_date`, `instrument_type`, `conv_instrument_no`, `legal_description`, `homestead_exempt_type`, `fair_market_val`, `total_value`, `homestead_exemption`, `taxpayer_val`, `tax_freeze` and `restora_tax_abatements`. It also has taxpayer name and address columns, which are personal; never request them.

### 1.4 Statewide and assessment context

| Item | Source | Level | Notes |
| --- | --- | --- | --- |
| Louisiana Tax Commission | [latax.state.la.us](https://www.latax.state.la.us/) | U | Statewide oversight and annual parish assessment totals. No parcel-level API was found. |
| Assessor directory | [qPublic Louisiana Assessors](https://qpublic.net/la/laassessors/) | U | Vendor (Schneider) portal linking parish assessor sites. Commercial vendor, terms not reviewed. **Link-out only.** |

---

## 2. Residential and commercial buildings

| Dataset | Publisher | Endpoint | Level | Coverage | Findings |
| --- | --- | --- | --- | --- | --- |
| **National Structure Inventory (NSI)** | USACE Hydrologic Engineering Center | `https://nsi.sec.usace.army.mil/nsiapi/structures?bbox=<closed polygon lon,lat list>` | **Q** | All 64 parishes (national) | Sample (Orleans, block 220710135021003): occupancy `COM8`, building type, 3 stories, height 9.48, footprint 19,322 sq ft (Bing), sqft 57,966, **foundation type and height**, **ground elevation**, **FEMA zone** (`firmzone`), median year built 1938, structure and contents value. A 4-value `bbox` returned 0 features and `fips=` returned HTTP 500, so **send a closed polygon**. The site's terms page returned 403 to the reader. Rights: U.S. government work; **licence statement not located**. |
| USA Structures | FEMA / ORNL via Esri federal | `services2.arcgis.com/FiaPA4ga0iQKduv3/.../USA_Structures_View/FeatureServer/0` | Already integrated | National | Already in `open-enrichments.ts` (`structuresGroup`), which is **not** gated to Colorado. |
| Building footprints (with height, year built, floors, ground and roof elevation) | EBR Department of Information Services | `data.brla.gov/resource/w2dv-n5tp.json` | C | EBR | 197,392 rows; Public Domain. |
| Building footprints | New Orleans eGIS | `data.nola.gov/resource/prh5-qsuf.json` | C | Orleans | 162,486 rows; "Public Domain U.S. Government" tag. |
| **Building permits (with beds, baths, building area, construction value, zoning, historic district)** | New Orleans Safety and Permits | `data.nola.gov/resource/rcm3-fn58.json` | C | Orleans | 350,938 rows; updated daily (2026-11-29); **CC0**. Also includes owner, applicant and contractor names, which should not be requested. |
| Building permits | EBR Permits and Inspections | `data.brla.gov/resource/7fq7-8j7r.json` | C | EBR | 145,342 rows; daily; Public Domain. Includes square footage, project value, lat/long. Omit owner, applicant and contractor names. |
| Short-term rental licences and applications | New Orleans | `data.nola.gov` `en36-xvxg`, `ufdg-ajws` | C | Orleans | 39,190 applications (CC0). Contact columns are personal; omit them. |
| Residential floor area and year built | Orleans tax parcel layer | see §1.2 | Q | Orleans | Often null in sample. |

---

## 3. Real estate and market intelligence

### 3.1 Nationwide feeds already imported or used by the app

| Feed | App file | Louisiana coverage (verified 2026-11-29) |
| --- | --- | --- |
| Census ACS, FHFA HPI, Census BPS (state bundle) | `data/land-intelligence/market/state-22.json.gz` | **Already imported:** 64 parishes, 1,388 tracts. |
| Realtor.com county inventory CSV | `listing-market-import.mjs` (hard-coded `STATE_FIPS = '08'`) | **64 Louisiana rows** in the current national CSV. |
| Zillow ZHVI (county) | same importer | **64 parishes.** |
| Zillow ZORI (county) | same importer | **28 parishes.** |
| HMDA purchase prices | `hmda-import.mjs` (`STATE = 'CO'`) | The national data-browser API supports any state; Louisiana not yet fetched. |
| HUD REO (government-owned homes) | `distress-sources.ts` (`HudSfReo/MapServer/0`) | **47** Louisiana rows (`STATE_CODE='LA'`); layer total 1,992. |
| FRED / PMMS rates | `market-data.ts` | National. |

### 3.2 Louisiana sales, distress and disposition sources

| Dataset | Publisher | Endpoint | Level | Findings |
| --- | --- | --- | --- | --- |
| Parish-published sale price and date | St. Bernard (`SalesPrice`, `SaleDate`, `Qualified`); Tangipahoa (`purchase_price`, `transfer_date`, `Verified`); EBR (`SALE_YEAR`, tax roll `transfer_date` without price) | see §1.2 / §1.3 | Q | Louisiana is often described as a **non-disclosure** state. Sale prices are published by some parishes but not uniformly. Tangipahoa price data needs outlier filtering. |
| Sheriff Sales: Lien Foreclosures | Orleans Civil Sheriff via City | `data.nola.gov/resource/d52w-8nva.json` | C | 1,771 rows, **last updated 2018-11-16 (stale)**; no licence. Historical only. |
| NORA Uncommitted Property Inventory | New Orleans Redevelopment Authority | `data.nola.gov/resource/5ktx-e9wc.json` | C | 214 properties for disposition (zoning, square footage, geopin); CC0. |
| NORA Sold Properties | NORA | `data.nola.gov/resource/hpm5-48nj.json` | C | 5,626 dispositions with sale date and channel; CC0. |
| Adjudicated properties | EBR (§1.3); Allen 2023 extract (66, consultant) | — | C | Only EBR publishes an open, current adjudicated layer. |
| Tax lien and adjudicated auctions | CivicSource (Livingston links to `civicsource.com/auctions/?saleType=Adjudication`), GovEase, Zeus Auction (Vermilion Sheriff 2026 delinquent sale) | — | U | Commercial auction platforms: **link-out only**. Not scraped. |
| Code enforcement (blight) | New Orleans | `data.nola.gov` `u6yx-v2tw` (All Cases, 183,800 rows), `44ct-56tr` hearings, `3ehi-je3s` violations | C | CC0, daily. Key distress signal for Orleans. |
| Active listings, rentals, days on market per property | MLS / Zillow / Realtor | — | — | **Not legally free** (same as Colorado: see [COLORADO_REAL_ESTATE_DATA_AUDIT.md](COLORADO_REAL_ESTATE_DATA_AUDIT.md)). County aggregates and link-outs only. |

### 3.3 Louisiana property-tax and foreclosure process (legal context)

These rules differ from Colorado's and must drive the distress module. Verify them with counsel before relying on them.

- **Tax sales became tax lien sales on 2026-01-01.** [R.S. 47:2154](https://legis.la.gov/legis/Law.aspx?d=631549) (history: Acts 2024 No. 774; Acts 2025 No. 411; effective 2026-01-01) provides for auctioning a **tax lien certificate**. Bidders compete on "the monthly rate at which interest will accrue on the face value." Bids are capped at 1%/month and may not go below 0.7%/month. "If there is no bidder, the tax collector shall issue and record the tax lien certificate in favor of the political subdivision," accruing 1%/month on a non-compounding basis. Earlier law (Act 404 of 2022) conveyed "tax sale title." Older records carry that wording.
- A vendor summary ([taxsaleresources.com](https://taxsaleresources.com/blog/2025-louisiana-tax-sale-update), secondary, unverified) states that the **three-year redemption period** continues and that investors must start foreclosure within seven years. **The blighted/abandoned-property redemption period was not verified.**
- **Adjudicated property** is held by the parish or municipality and later sold. The tax sale is usually conducted by the **sheriff as ex-officio tax collector** (outside Orleans).
- **Mortgage foreclosure** uses **executory process** (judicial but expedited). The sheriff's sale requires appraisal. Under [C.C.P. art. 2336](https://law.justia.com/codes/louisiana/2011/ccp/ccp2336), property "shall not be sold if the price bid … is less than two-thirds of the appraised value," with a second sale otherwise. Sources describe **no post-sale redemption**. Notices are posted by each parish sheriff; no statewide open feed was found.
- The **Office of State Lands** separately sells state-held adjudicated property ([doa.louisiana.gov](https://doa.louisiana.gov/media/dmrpcyjf/sale-01_memo_procedures_application.pdf)).

---

## 4. Planning and development

| Dataset | Publisher | Endpoint | Level | Rows | Licence |
| --- | --- | --- | --- | ---: | --- |
| Zoning (polygons) | EBR City-Parish Planning Commission | `data.brla.gov` `2v82-p7fa` | C | 10,444 | Public Domain |
| Existing and future land use, subdivisions, lots, conditional use permits, historic overlays, TIF, economic development and enterprise zones, Louisiana Opportunity Zones | EBR | `data.brla.gov` `u7dr-94zn`, `jbhe-zjm4`, `gks8-t3yg`, `9ygd-j4f4`, `jhjh-h9dd`, `tbwy-gkx4`, `grgp-zm7k`, `qtmu-78iz`, `g39m-6i82`, `n8kq-uika` | M | — | Public Domain |
| Zoning districts, overlay/interim zoning, future land use, local historic districts, TIF, mandatory inclusionary zoning, NRHP districts | New Orleans City Planning Commission | `data.nola.gov` `bizp-xi7c` (1,496), `kb74-hpue`, `itxd-2247`, `vgpk-2scb`, `bwdf-rxmm`, `jcvy-gbgr`, `4egi-zc5t` | C/M | — | Mostly CC0 |
| Zoning on parcels | Jefferson (`PRIMARY_ZONING`, `OVERLAY`), Calcasieu (`ZONE`, `ORD_NO`), Ascension lots (`ZONING`) | see §1.2 | Q | — | Not stated |
| Opportunity Zones | Census-tract designations (HUD/CDFI); EBR copy `n8kq-uika` | — | M | — | Public domain (federal) |
| Coastal use permits (points, lines, polygons) | DENR Office of Coastal Management (SONRIS OCM) | `.../DNRSvc/OCM/MapServer/0, 6, 16` | C | 93,753 / 39,863 / 39,404 | Not stated |
| State Coastal Zone boundary | DENR OCM layer 26 | `.../OCM/MapServer/26` | C | 1 | Not stated |
| Comprehensive plans | Parish/city PDFs | — | U | — | Link-out |

---

## 5. Engineering and infrastructure

| Dataset | Publisher | Endpoint | Level | Rows | Notes |
| --- | --- | --- | --- | ---: | --- |
| **Louisiana Roadways** (centerlines, all public roads, address ranges, speed, lanes, ownership) | LDOTD | `https://maps.dotd.la.gov/road/rest/services/Roads_and_Highways_OpenData/FeatureServer/49` | **Q** | 685,620 | EPSG 26915; `maxRecordCount` 1,000,000. Sample `DataYear` 2016, last edited 2022. Licence: a third-party copy says "No credits are required"; DOTD's own terms not located (the open-data hub returned 404). |
| Bridges (route events) | LDOTD | `.../Roads_and_Highways_OpenData/FeatureServer/24` | Q | 12,961 | Polyline events with `BRKEY` (joins to the National Bridge Inventory); Major Structures layer 31. Posted bridges: `maps.dotd.la.gov/gdw/rest/services/Bridges/Posted_Bridges/MapServer`. |
| Local roads (alternate) | DENR SONRIS COMMON layer 9 | — | C | 695,359 | |
| NGS monuments | DENR SONRIS COMMON layer 4 | — | C | 20,352 | NGS marks are also already integrated nationally (`phase2.ts`). |
| CPRA GPS monuments (primary/secondary) | CPRA | `cimsgeo.coastal.louisiana.gov/arcgis/rest/services/ref/primGPS`, `secGPS`, `gpsMonuments` | M | — | Coastal survey control (subsidence-adjusted). |
| Statewide LiDAR (legacy 5 m DEM, 2000) | LSU Atlas / LAGIC | [atlas.ga.lsu.edu/datasets/lidar](https://atlas.ga.lsu.edu/datasets/lidar) | U | — | NAD83 / NAVD88 (GEOID99). Superseded. |
| 3DEP lidar (QL2 or better, about 95% of state) and 2017–2021 LDOTD lidar; 2022 NOAA post-Ida topobathy | USGS / LDOTD / NOAA | [USGS fact sheet 2025-3034](https://pubs.usgs.gov/publication/fs20253034); NOAA InPort 76759, 77763, 78300, 73696 | U | — | 3DEP elevation is **already integrated nationally** (`/terrain`, contours). |
| Five-foot contours (coastal) | DENR OCM layer 30 | — | C | 1,658,954 | |
| Water, wastewater and stormwater utilities | Parish and city systems (EBR, Jefferson `Utilities` folder, TPCG Drainage/Gas/Electric folders, NOLA catch basins `se4p-ierc`) | — | M | — | Per jurisdiction; licences mostly not stated. Orleans parcels carry `WATERSERV`/`SEWERSERV`. |
| Pipelines | PHMSA NPMS (public viewer only); BOEM offshore pipelines in CPRA layer 8 (16,723) | — | M | — | NPMS has no parcel API (±500 ft); unchanged from Colorado. |
| Railways | FRA (mileposts on GOHSEP list), national | — | U | — | Nationwide, not Louisiana-specific. |

---

## 6. Water, coastal and flood intelligence

| Dataset | Publisher | Endpoint | Level | Rows / type | Findings |
| --- | --- | --- | --- | --- | --- |
| FEMA NFHL (flood zones, BFE) | FEMA | `hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28` | **F** | — | TLS failure from this machine (known since 2026-11). The app already integrates it; production behaviour must be checked from Vercel. |
| Flood zone and **BFE on parcels** | Jefferson (`FLOOD_ZONE`, `BFE`, `LEVEE_BUFFER_ZONE`); EBR (`FLOOD_ZONE`; BFE layer `wjb2-k4jw`; flood hazard `68hc-v6h3`; panels `9p6y-czv3`) | see §1.2 / §1.3 | Q/C | — | Parish copies of FIRM data; check their effective dates. |
| Louisiana FloodMaps Portal (FIRMs, preliminary FIRMs, ABFE, elevation) | LSU AgCenter | [lsuagcenter.com/floodmaps](https://www.lsuagcenter.com/floodmaps); [apps.lsuagcenter.com/floodzone](https://apps.lsuagcenter.com/floodzone) | U | — | No public REST endpoint found. Link-out. DOTD also runs an estimated-BFE ("Blue Book") viewer. |
| **NFIP Redacted Claims** | FEMA (OpenFEMA) | `https://www.fema.gov/api/open/v3/NfipClaims?$filter=state eq 'LA'` | **Q** | **485,780** Louisiana claims | Redacted to census tract/block group. Includes date of loss, flood zone, elevation-certificate fields, amount paid and construction dates. Note that `originalConstructionDate` can be a placeholder (sample 1492-10-12). Refreshed 2026-08-04. Public domain. |
| NFIP Redacted Policies | OpenFEMA `v3/NfipPolicies` | — | F | — | Socket closed on the filtered count (74.8 M-row dataset). Retry with a narrower filter. |
| NFIP Multiple Loss Properties, Community Status Book, Penetration Rates | OpenFEMA v1 | — | C (0 rows) | — | Returned **0 rows with the state filter tried**. The filter field name differs; this is **not** an empty dataset. |
| Disaster declarations | OpenFEMA `v2/DisasterDeclarationsSummaries` | — | Q | 2,680 Louisiana rows | |
| FEMA-mitigated homes (elevated or acquired) | GOHSEP | `services1.arcgis.com/fXHQyq63u0UsTeSM/.../HMA_Mitigated_Residential_Structures_Nov_8_2024` | M | — | |
| **Levee systems / leveed areas** | USACE National Levee Database | `levees.sec.usace.army.mil/api-local/leveed-areas` (answers, but ignored `state=LA`); `geospatial.sec.usace.army.mil/.../NLD2_PUBLIC/FeatureServer` (**Token Required**); Esri federal copy `services2.arcgis.com/FiaPA4ga0iQKduv3/.../NLD2_PUBLIC_v1/FeatureServer` (CC BY) | T / M | — | Needs a working public path; candidate is the Esri federal copy (2023). |
| Levee gates | CPRA LIMS | `cimsgeo.coastal.louisiana.gov/.../LIMS/LeveeGates/MapServer/0` | C | 705 | |
| Coastal Master Plan 2023 structural risk reduction projects | CPRA | `.../mp/MasterPlan2023_SRR/MapServer/0, 1` | C | 129 pts, 154 lines | |
| Coastal Master Plan 2023 restoration projects | CPRA | `.../mp/MasterPlan2023_RP/MapServer/0–2` | C | 32 / 111 / 72 | |
| CPRA projects and infrastructure | CPRA | `.../prot_rest/CPRA_Projects/MapServer/0` (1,042 polygons + 1,043-row project table); `.../CPRA_Project_Infrastructure/MapServer` (881 / 9,414 / 4,516) | C | | Also mirrored in SONRIS OCPR (restoration features, CRMS sites 784, BOEM platforms 7,308). |
| **Subsidence (2023 Master Plan)** | CPRA | `.../subsidence/cmp2023_subsidence/MapServer/0` (raster), plus `subsidence_prediction`, `subsidence_standarderror` | M | Raster | Can be read at a point with MapServer `identify`; EPSG 32615. |
| Master Plan flood depth, land change and expected annual damage (rasters, 50-year scenarios) | CPRA MP-DAP / MPDV | [mpdap.coastal.la.gov](https://mpdap.coastal.la.gov/), [mpdv.coastal.la.gov](https://mpdv.coastal.la.gov/) | U | Raster downloads | Large grids. File names in [C.1 naming convention](https://coastal.la.gov/wp-content/uploads/2024/04/C.1_FileNamingConvention_Feb2024_v1.pdf). Terms not located. |
| Sea-level rise inundation (0–10 ft), marsh migration | NOAA Office for Coastal Management | `https://coast.noaa.gov/arcgis/rest/services/dc_slr/conf_<n>ft/MapServer` | M | Raster services | Public domain. |
| Storm surge risk | NOAA NHC National Storm Surge Risk Maps | — | U | — | Not probed; no endpoint claimed. |
| Coastal monitoring stations, real-time stations | CPRA (via SONRIS OCPR) | `.../DNRSvc/OCPR/MapServer/1, 2` | C | 21 / 29,368 | |
| Coastal basins, HUC-8, Mississippi River corridor, fastlands, cheniers | SONRIS OCPR/OCM | — | C | 10 / 91 / 56 / 90 / 13 | |
| **Oyster leases, public seed grounds, state water bottoms** | LDWF / DENR | `gis.wlf.la.gov/arcgis/rest/services/LDWF_ExplorerMap_01/MapServer/2, 3, 6`; SONRIS OCM 21/22; COMMON 17/20 | C | 7,865 / 26 / 9,659 | Unique to Louisiana. Water-bottom ownership affects coastal parcels. |
| Wetlands (NWI), hydrography (NHD), USGS water sites | Federal | Already integrated | — | — | Nationwide and not Colorado-gated. |
| Watersheds | LDEQ basins (`LDEQ_Watershed_Basins`), Louisiana Watershed Initiative regions (`lwi_modelingregions`, 2021) | ArcGIS Online | M | — | |
| Groundwater | DENR registered water wells (**231,551**), aquifer water level (7,500), USGS aquifer level (549), DNR water wells (17,506), aquifer polygons (2,388), groundwater areas of concern (3) | `.../DNRSvc/OC/MapServer/6–8, 25, 29`; COMMON 26 | C/Q | | The FEMA Region 6 copy (1,992 rows, 2020) of the well registry is not authoritative. |
| Drainage districts | EBR (3; `2gkm-e2ij`); Tangipahoa district names per parcel; NLCLDD (Lafourche); TPCG Drainage folder | — | C/M | — | No statewide layer. |
| Historical coastline / land change | USGS coastal Louisiana land-area change series | — | U | — | Not probed; candidate. |

---

## 7. Environmental and geological intelligence

| Dataset | Publisher | Endpoint | Level | Rows | Notes |
| --- | --- | --- | --- | ---: | --- |
| **Oil and gas wells** (status, operator, API no., depth, orphan flag, spud and permit dates, well-profile and document links, `GIS_UPD_DATE`) | DENR Office of Conservation (SONRIS) | `https://sonris-gis.dnr.la.gov/arcgis/rest/services/DNRSvc/OC/MapServer/0` | **C** (sample inspected on OMR/13, identical schema) | **247,367** | EPSG 26915; max 1,000/request; GeoJSON and PBF. Sample `GIS_UPD_DATE` 2026-11-27, so it is fresh. Copyright text: "Louisiana Department of Natural Resources, Office of Conservation." **No licence or terms located** (the DENR SONRIS page returned 403). The OMR/13 copy (14,543) is the state-lease subset. |
| Well bottom holes and bores; Haynesville / Tuscaloosa Marine Shale wells and units; Austin Chalk units | SONRIS OC | `OC/MapServer/1, 4, 5, 10, 11, 27, 28, 33` | C | 22,847 / 5,524 / 36 / 6,809 / 45 / 121 / 2,558 / 589 | |
| **Orphan well inspections**; regular / special-area inspections; well compliance; tank batteries; well pits | SONRIS OC | `OC/MapServer/21, 22, 19, 23, 24, 3` | C | 6,694 / 43,308 / 7,538 / 704 / 9,211 / 68,428 | Orphan / abandoned well signal. |
| Injection wells; commercial E&P waste facilities and wells | SONRIS OC | `OC/MapServer/9, 12–14` | C | 14,279 / 40 / 87 / 51 | |
| Legacy (oilfield contamination) court cases | SONRIS OC | `OC/MapServer/18` | C | 616 | |
| **Salt-dome caverns** | SONRIS Caverns | `.../DNRSvc/Caverns/MapServer/1, 2` | C | 273 / 28 | Relevant to sinkhole risk (2012 Bayou Corne event). Salt domes also in OCM 35 (5). |
| Lignite mines | SONRIS OC 30 | — | C | 3 | USGS USMIN is already integrated nationally. |
| State mineral leases, tracts, releases | DENR Office of Mineral Resources | `.../DNRSvc/OMR/MapServer/0–16` | C | 1,091 active leases; 5,878 releases; 12,284 tract archive | Public mineral-lease context; private mineral rights are not public. |
| Surface geology | SONRIS COMMON 25 | — | C | 4,409 | USGS SGMC also on ArcGIS Online. |
| Sinkholes | — | — | — | — | No statewide sinkhole inventory found. Caverns and salt domes are the proxy. |
| Contaminated sites, brownfields, Superfund, RCRA | U.S. EPA (CIMC Cleanups) | `services.arcgis.com/cJ9YHowT8TU7DUyn/ArcGIS/rest/services/Cleanups/FeatureServer/0` | C | **1,084** Louisiana sites (67,221 national) | Superfund, RCRA corrective action, brownfields indicators. EPA ECHO facilities and Superfund polygons are **already integrated** nationally. |
| LDEQ facilities / remediation | LDEQ | — | — | — | **No public LDEQ facility or remediation GIS layer found.** LDEQ's ArcGIS Online org (356 items) has water-quality, fish-advisory, debris and drone imagery. LDEQ-permitted facilities reach the app via EPA FRS/ECHO. Remediation detail stays in LDEQ EDMS (link-out). |
| Protected and conservation lands | LDWF (`LDWF_WMA_Refuge`, `LA_StateParks`, `USFWS_NWR`, `USACE_WMA_LA`, `Scenic_Rivers`, `TNC_Lands`, `KNF_LA_Property`) | `gis.wlf.la.gov/arcgis/rest/services/Wildlife_Services/*` | M | — | Plus SONRIS WMAs (64) and refuges (24); PAD-US (national). |
| Environmental permits | DENR coastal use permits (above); LDEQ permits via EPA ECHO | — | C | | |
| Mineral rights (private) | — | — | — | — | Not publicly available as data; recorded in parish conveyance records. |

---

## 8. Public facilities and community data

| Dataset | Publisher | Endpoint | Level | Notes |
| --- | --- | --- | --- | --- |
| Public schools (NCES) | NCES EDGE | Already integrated (`schoolsGroup`, not Colorado-gated) | — | National. |
| Hospitals | GOHSEP | `services1.arcgis.com/fXHQyq63u0UsTeSM/.../louisiana_hospitals/FeatureServer` | M | "None (Public Use)." |
| Emergency operations centres | GOHSEP | `.../louisiana_emergency_operations_centers/FeatureServer` | M | |
| Fire districts | EBR (`Governmental_Units/Fire_District`); Terrebonne fire tax districts (SCPDC); Tangipahoa per-parcel district fields | — | M/Q | No statewide layer. |
| Special taxing and service districts | Tangipahoa per-parcel (drainage, fire, garbage, lighting, mosquito, recreation, road, school districts); EBR Property Information (fire, police, school, economic, redevelopment, historic) | — | Q/C | No statewide district registry comparable to Colorado DOLA. |
| Census and demographics | Census ACS | Already imported (`state-22`) | Q | 64 parishes, 1,388 tracts. |
| Public transportation | Transit agencies (NORTA, CATS) GTFS | — | U | Not probed. |
| Public facility property | EBR `r54m-fq9g`; Terrebonne parish-owned property (708) | — | M | |

---

## 9. Requests that failed or were restricted (for retry)

| Endpoint | Result | Classification |
| --- | --- | --- |
| `hazards.fema.gov` (NFHL) | TLS / no connection | Failed from this network; verify from production. |
| `gissrv1.romlc.net/.../LA_Assessors/MapServer` (9 parishes) | 499 Token Required | Restricted. |
| `services6.arcgis.com/1fGAZVgZnPx4zcNH/*` (CSRS consultant) | Token Required | Restricted (consultant). |
| `geo.apgov.us` (Ascension) | HTML instead of JSON | Failed. |
| `gis.iberiagov.net` (Iberia) | TLS certificate name invalid | Failed. |
| `webgis.lafayetteassessor.com` (Lafayette) | Connect timeout | Failed. |
| `www.efsedge.com` (Catahoula, Vernon) | HTML instead of JSON | Failed. |
| `geospatial.sec.usace.army.mil/.../NLD2_PUBLIC` | Token Required | Restricted path; alternatives listed. |
| OpenFEMA `v3/NfipPolicies` with state filter | Socket closed | Failed (large dataset). |
| NSI `?fips=22071` | HTTP 500 | Failed; the polygon `bbox` form works. |
| DENR SONRIS page, NSI home page | 403 to the reader | Terms not readable. |
| `data-ladotd.opendata.arcgis.com` | 404 | DOTD open-data hub moved or retired. |
| Orleans tax parcel `resultRecordCount` | 400 "Failed to execute query" | Server limitation (ArcGIS 10.4); page by OBJECTID. |

## 10. Licensing summary

| Rights state | Sources |
| --- | --- |
| **Explicit open licence** | data.brla.gov (every dataset listed: "Public Domain"); data.nola.gov (most property, permit, zoning and code-enforcement datasets: CC0 1.0; exceptions flagged "none" above, including Parcels `v9q5-fz7t`); federal sources (OpenFEMA, NOAA, USGS, EPA, NCES, Census). |
| **Disclaimer only (no reuse grant, no restriction found)** | EBRGIS ArcGIS Online items ("For public use … provides the information herein…"); St. Bernard ("for public information only"); Tangipahoa ("not survey-quality"); NOLA GIS ("general informational purposes"); Jefferson (planning-purpose disclaimer); St. Tammany (copyright notice); SCPDC ("as is"). |
| **Not stated** | SONRIS (all DENR services); LDOTD Roads and Highways; CPRA cimsgeo and MP-DAP; Calcasieu, Acadia, East Feliciana, Ouachita and Terrebonne parcel layers; GOHSEP layers; USACE NSI (U.S. government work, but no licence page read). |
| **Restricted** | romlc assessor server (token); CSRS consultant org (token); Regrid-derived copies (licensed); commercial auction platforms and qPublic (link-out only). |

No source was found with Colorado Springs-style "all rights reserved" language. **However, "not stated" is not permission.** Each needs a recorded rights decision before publication (see the implementation plan, Gate L0).
