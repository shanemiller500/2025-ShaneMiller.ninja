# Texas statewide data audit

**Audit only.** This audit changed no code. It made no SQL writes, imports or Firebase changes, and sent no messages. Date: 2026-12-05.

Rules carried forward:
- Use free sources only.
- Label every figure as one of the following:
  - **Verified:** queried live on 2026-12-05.
  - **Source-stated:** the publisher says so, but I did not download it.
  - **Estimate:** calculated, with the method given.
  - **To verify:** found only indirectly.
- Do not publish data until its rights are recorded.
- Do not collect personal contact data.

Companion documents:
- [UTAH_UDOT_COMPREHENSIVE_AUDIT.md](UTAH_UDOT_COMPREHENSIVE_AUDIT.md)
- [TEXAS_UTAH_SOURCE_INVENTORY.md](TEXAS_UTAH_SOURCE_INVENTORY.md)
- [TEXAS_UTAH_SQL_STORAGE_AUDIT.md](TEXAS_UTAH_SQL_STORAGE_AUDIT.md)
- [TEXAS_UTAH_IMPLEMENTATION_PLAN.md](TEXAS_UTAH_IMPLEMENTATION_PLAN.md)

## 1. Bottom line

1. **Texas has the best free statewide parcel file of any state audited so far, but it cannot be queried live.**
   - TxGIO StratMap Land Parcels (October 2026 release) holds **14,279,874 parcels** in 253 of 254 counties. The licence is **CC0-1.0** (Verified).
   - Owner names are filled on **96.3%** of records (Verified).
   - However, TxGIO's only parcel service (a MapServer) **rejects every query** ("Requested operation is not supported"), and its identify call returns nothing. Map images (export/WMS) do work.
   - The live per-viewport query pattern the app uses for CO, UT, WA, FL, NC, WI and LA is therefore not available for Texas.
   - Texas attributes need either a one-time county-sharded build or each appraisal district's own service. That storage decision is in [TEXAS_UTAH_SQL_STORAGE_AUDIT.md](TEXAS_UTAH_SQL_STORAGE_AUDIT.md).
2. **Gaps in the statewide file (Verified by streaming every county's .dbf; no names stored):**
   - **Donley County is missing.** It has been absent from the 2024-02, 2025-06 and 2026-09 releases.
   - **Smith County has 0% owner names** (141,463 parcels).
   - **20 counties carry 0 in every value field**, covering 2,836,872 parcels (19.9%). They include **Harris (1,546,774) and Dallas (697,171)**, the two largest counties. Raw-byte sampling confirmed the literal "0".
   - 30 counties store market value as text (`"$355,120.00"`), so any reader must parse it.
3. **Texas is a non-disclosure state for sale prices.** Tax Code §22.27 makes sale prices given to appraisal districts confidential (Source-stated; verify current text). There is **no free statewide sale-price source**. Assessed or market values must **never** be shown as sale prices.
4. **The TxDOT open-data licence blocks redistribution.**
   - 233 of TxDOT's 241 hub datasets carry this text: *"may not be used for commercial purposes or resold. Distribution of this content to third parties without TxDOT's written consent is strictly prohibited"* (Verified, hub data.json).
   - Showing TxDOT layers inside the app counts as distribution, so they are **restricted** until TxDOT gives written consent.
   - Public-domain federal equivalents cover most of the engineering need: BTS NTAD bridges, rail, freight, HPMS, NHS and grade crossings.
5. **Railroad Commission data is excellent and free.**
   - 1,398,631 well locations carrying both NAD27 and NAD83 coordinates and a reliability code.
   - 540,484 pipeline segments across two layers.
   - 311,196 survey abstracts.
   - The bulk downloads are stated to be free of charge.
   - Pipelines are **approximate** and must never be presented as excavation-grade. Surface ownership (StratMap) and mineral interests (RRC leases and operators) are separate records and must stay separate.
6. **The app has zero Texas code paths.** There is no `tx` parcel source and no Texas entry in `view-state.ts` ROUGH, `site-locate.ts` STATES or `ParcelCommunitySafety.tsx` STATE_NAMES. However, about 25 national layers and inspection groups already work in Texas, and 9 federal groups that are currently Louisiana-only would also work there (§9).

## 2. Existing app: what Texas gets today (verified in code)

**What works in Texas now (national sources, no code needed):**
- FEMA NFHL flood, USFWS NWI wetlands, USGS NHD and Qfaults, BLM SMA land status
- Census ACS values, rents and FHFA trend tracts; Census BPS permits
- NRCS soils, USGS contours
- NHC surge cat 1/3 and NOAA SLR (Gulf coast)
- FARS crashes, EPA ECHO facilities, USMIN
- In the inspection route: NEPAssist superfund, USA Structures, SDA expansive soils, USFS wildfire hazard, NCES schools, NGS survey control, USGS groundwater sites, karst

**What is missing for Texas:**

| Gap | Where | Effect |
|---|---|---|
| No `tx` entry in `PARCEL_SOURCES` | `app/land-intelligence/parcel-sources.ts` | No parcel boundaries, owners or values |
| `PARCEL_KEY` regex has no `tx` | `app/land-intelligence/parcel-detail.ts:135` | Texas parcel keys would be rejected |
| No TX box in `ROUGH` | `app/land-intelligence/view-state.ts:14-17` | Falls back to the TIGERweb state-at call for every view |
| `STATES` holds only `"22"` and `"08"` | `app/api/land-intelligence/parcel-inspection/site-locate.ts:9` | Site-located Texas inspections get no state |
| `STATE_NAMES` has no TX | `app/land-intelligence/ParcelCommunitySafety.tsx:10` | No Texas registry link |
| No `Texas` in `STATE_COVERAGE` | `app/land-intelligence/inspection-sections.ts` | Coverage panel cannot explain Texas gaps |
| Louisiana-only federal groups | `parcel-inspection/route.ts:239,263` (`isLouisiana`) | Rail, CIMC, critical habitat, WBD, NRI, NFIP, NOAA coastal, levees and opportunity zones are skipped in TX |
| Layers restricted to CO/LA | `app/land-intelligence/layers.ts:20,27-29,37,45,49-52` | No roads, HMDA, days-on-market, price cuts, WUI, wells, sales, permits or distress in TX |
| Road inspection is CDOT only | `app/land-intelligence/road-segment.ts:4` | No road segment facts in TX |

## 3. StratMap Land Parcels: verified profile

| Item | Value | Label |
|---|---|---|
| Publisher | Texas Geographic Information Office (TxGIO, formerly TNRIS) | Verified |
| Collection | `1d33dafb-6e9c-40ac-887d-f4577909ed9b` "Land Parcels": acquired 2026-09-25, published 2026-10-01 | Verified (api.tnris.org) |
| Licence | **Creative Commons Zero v1.0 Universal** (also CC0 on the 2025-06 and 2019-03 releases and on Address Points) | Verified |
| Disclaimer | "AS-IS"; "basemap and cartographic data… not for detailed analysis"; "not survey grade" | Verified |
| Counties | 253 of 254 (**Donley missing**) | Verified |
| Records | **14,279,874** (sum of `.shx` record counts read from each county zip's central directory) | Verified |
| Downloads | 254 resources: 253 county zips plus a statewide GDB zip of 2,714,312,383 bytes (6.56 GB unzipped) | Verified |
| County zips | 6.16 GB zipped; shp 4.25 GB, dbf 30.67 GB (fixed-width padding) and GDB 6.81 GB unzipped | Verified |
| Compressed dbf total | 1,300,214,708 bytes | Verified |
| Map service | `https://feature.geographic.texas.gov/arcgis/rest/services/Parcels/stratmap_land_parcels_48_most_recent/MapServer` (WMS too); Web Mercator; minScale 1:500k; **query and identify disabled** | Verified |
| Tax year | 2026 in all 253 counties; `date_acq` 2026 in 251 | Verified |
| Earlier releases | 2019-03 (230 counties); 2021-07, 2022-07 and 2023-02 (254 counties); 2024-02 and 2025-06 | Verified |
| Catalog metadata quality | The Hunt County catalog filesize (49.7 MB) was wrong; the real file is 30,756,876 bytes. Always HEAD the file. | Verified |

**Fields:** `prop_id, geo_id, owner_name, name_care, legal_area (+unit), gis_area (+unit), legal_desc, stat_land_use, loc_land_use, land_value, imp_value, mkt_value, situs_* (addr, num, street parts, city, state, zip), mail_* (addr, line1/2, city, state, zip), source, date_acq, fips, county, tax_year, year_built`.

**Privacy rule:**
- `mail_*` is the owner's **mailing address**. The brief forbids collecting private mailing addresses, so these fields must never be stored or displayed.
- `name_care` ("care of") is shown only on the parcel record, never indexed.

## 4. Statewide fill rates (Verified, all 253 counties streamed)

The method streamed only the `.dbf` member of each county zip over HTTP range requests and counted non-empty values; numeric fields count as filled only when greater than 0. No names or addresses were written anywhere. Harris (two `.dbf` parts, east and west) is merged.

| Field | Records filled | Share |
|---|---|---|
| owner_name | 13.75M | **96.3%** |
| situs_addr | 14.11M | 98.8% |
| legal_desc | 11.50M | 80.5% |
| mkt_value (>0) | 10.90M | **76.3%** |
| land_value (>0) | 9.64M | 67.5% |
| imp_value (>0) | 6.83M | 47.8% |
| legal_area (>0) | 8.72M | 61.1% |
| loc_land_use | 7.31M | 51.2% |
| stat_land_use | 5.51M | 38.6% (139 counties have some land use) |
| year_built (>0) | 5.13M | 35.9% (115 counties) |
| Owner text suggesting suppression ("confidential", "withheld" and similar) | 20,170 | 0.14% (El Paso 10,418; Tarrant 2,945; Galveston 1,523; Hidalgo 1,366; Cameron 879) |

**Value field types are inconsistent:**
- 196 counties store `mkt_value` as float and 27 as numeric.
- **30 counties store it as text** (`$355,120.00`): Bexar, Callahan, Cameron, Denton, Eastland, Ector, Ellis, Galveston, Hidalgo, Houston, Johnson, Kleberg, Limestone, Lubbock, Maverick, Montague, Montgomery, Nueces, Reeves, Rockwall, Smith, Taylor, Terry, Travis, Uvalde, Val Verde, Victoria, Walker, Williamson and Winkler.
- `year_built` is text in every county.

**Counties with no value at all (all value fields are 0):** Archer, Dallas, Eastland, Garza, Harris, Houston, Hunt, Jackson, Jim Wells, Live Oak, Montague, Navarro, Potter, Randall, Red River, Robertson, Runnels, Smith, Terry and Winkler. Together they hold 2,836,872 parcels.

**Low value fill:** Grimes 23%, Motley 39%, Frio 48%, Floyd 54%, Dimmit 56%, Lipscomb 57%, Cottle 60% and Goliad 68%.

**Low owner fill (under 85%):** Motley 39%, Frio 48%, Floyd 54%, Dimmit 56%, Cottle 60%, Lipscomb 64%, Goliad 68%, Reeves 75%, Borden 78%, Knox 80%, Jim Hogg 81%, Collingsworth 83%, Newton 83%, La Salle 84%, Pecos 84%, Red River 84% and Jones 85%. Smith is 0%.

## 5. Owner, value, tax and exemption fields: what Texas can and cannot provide

| Need | StratMap | Better free source | Notes |
|---|---|---|---|
| Owner name | 96.3% | Appraisal district (CAD) downloads | Show it as "owner of record (appraisal roll)". Never search across owners, never build person profiles, and never join owners across parcels to assemble a portfolio for a private individual. |
| Suppressed owners | Text such as "CONFIDENTIAL" | — | Tax Code §25.025 lets protected people (peace officers, judges, family-violence victims, address-confidentiality participants and others) make their home address confidential, and §25.027 limits internet posting (Source-stated; verify at statutes.capitol.texas.gov `tx.25.htm`). Show "withheld by the appraisal district" and **never** try to reveal it from other parcels or sources. |
| Market, land and improvement value | 76.3% / 67.5% / 47.8% | CAD certified rolls (e.g. Collin on data.texas.gov) | Label as "appraised market value (CAD)", never as a price. |
| Sale price | **None** | **None free** | Texas is non-disclosure: Tax Code §22.27, and Gov't Code §552.149 for private-entity sales data. Do not substitute appraised values, and do not show HMDA tract medians as parcel prices. |
| Taxable value, exemptions, entities | Not in StratMap | CAD rolls. Collin CAD on data.texas.gov (`vffy-snc6`: 479,423 rows, 105 columns including exemptions, entity codes and deed volume and page) | Collin's data.texas.gov listing states **no licence**. Rights to verify before display. |
| Tax rates | — | Comptroller property tax rate data; CAD and entity rate pages | **To verify:** Comptroller rate data (not yet confirmed). |
| Building facts | year_built 35.9% only | CAD improvement files (Collin includes improvements) | Square footage and bedrooms are county-by-county. |
| Deed or transfer history | — | County clerk indexes (per county, often paid) | Out of scope under the free-only rule unless a county offers it free and openly licensed. |
| Tax delinquency and foreclosure | — | County tax office and trustee sale postings (Property Code §51.002 notices at the county clerk); Harris and Bexar post lists | Per county, mostly PDF. Link out only unless a county publishes an open dataset. **To verify per county.** |

## 6. Appraisal districts (253 CADs) and the Collin model

- Texas has **254 counties and 253 appraisal districts**. One CAD serves two counties; identify which in the T1 county table (**to verify**).
- CAD bulk exports, such as the Comptroller-standard "8.0.x appraisal export" layouts, are free for most large CADs, but each carries its own terms. The repo has not verified any of them.
- **Collin CAD** is the cleanest open example. On data.texas.gov:
  - 2025 appraisal (`vffy-snc6`, 479,423 rows, 105 columns)
  - preliminary appraisal (`nne4-8riu`)
  - value history (`pvdc-9ym5`)
  - notices (`t37e-qpsx`)
  - building permits (`82ee-gbj5`, 118,479 rows)
  - plus 2020–2022 years
  - All carry `license: null`. Treat them as public records with **no stated licence** (the same treatment as the Louisiana parishes) until the user decides.
- Priority-metro CADs to audit in T1 for live ArcGIS services or free exports: Harris (HCAD), Dallas (DCAD), Tarrant (TAD), Bexar (BCAD), Travis (TCAD), El Paso (EPCAD), Collin, Denton, Fort Bend, Williamson, Montgomery and Hays.
  - These 12 counties hold **6,364,760 parcels (44.6%)**, 2.55 GB zipped.
  - **Harris and Dallas matter most** because StratMap has no values for them.

## 7. Railroad Commission (oil, gas and pipelines)

`https://gis.rrc.texas.gov/server/rest/services/rrc_public/RRC_Public_Viewer_Srvs/MapServer`: WGS84, maxRecordCount 1000, minScale 1:100k (Verified).

| Layer | Count | Key fields |
|---|---|---|
| 1 Well locations | **1,398,631** | API, `GIS_LAT27/LONG27`, `GIS_LAT83/LONG83`, `RELIAB` (location reliability), location source, symbol |
| 2 Orphan wells | 0 (layer empty) | — |
| 4 Injection and disposal | 46,895 | — |
| 13 Pipelines | 487,536 | operator, commodity, diameter, T-4 permit, status, interstate |
| 14 Pipelines (second set) | 52,948 | as above |
| 24 Survey abstracts | 311,196 | abstract, survey, block, section |
| Cleanup programs | Operator Cleanup 3,432; Voluntary Cleanup 186; Brownfield 42 | — |
| Other layers | Commercial disposal, LPG, bay and offshore tracts, alert areas | — |

**Restricted:** the `Hosted` and SB3 folders require a token. Do not access them.

**Bulk data** (RRC data-sets page, "available … free of charge", Source-stated):
- county shapefiles for wells, pipelines and surveys, twice weekly
- drilling permits with lat/long, nightly
- full wellbore, weekly
- production ledger (EBCDIC) and production data query dump (CSV), monthly
- P-5 organizations, field rules and completions, nightly

**Accuracy rules:**
- Keep **both** NAD27 and NAD83 coordinates. Show `RELIAB`, and never silently shift NAD27 points.
- Label pipelines as **"approximate location; call 811 before digging"**, exactly as the app already does for Colorado. Never style them like surveyed utilities.
- Mineral ownership is **not** surface ownership. RRC operators and leases describe production rights, not who owns the land. The inspector must keep separate "Surface owner (appraisal roll)" and "Oil and gas activity (RRC)" sections.

## 8. Water, environment and state land

| Source | Endpoint | Verified count | Use |
|---|---|---|---|
| TWDB Groundwater Database | `services.twdb.texas.gov/arcgis/rest/services/Public/TWDB_Groundwater_database` | 143,367 wells | Water levels and well depth near the site |
| TWDB Submitted Driller's Reports | `Public/WellReports` | 716,136 | Private well logs. Show location and depth only; driller and owner names are personal. |
| TWDB Plugging Reports | `Public/PluggingReports` | 251,535 | Abandoned water wells |
| Groundwater Conservation Districts | `Base/GroundWaterConservationDistricts` | 101 | Permit authority for new wells |
| Public water service areas | `PWS/Public_Water_Service_Areas` | 4,621 | "Is the site inside a water utility?" |
| PUC water CCNs | `PWS/Public_Utility_Commission_CCN_Water` | 3,844 | Certificated service area: who must serve |
| BRACS, GAM, regional planning areas, precipitation | TWDB | — | T3 |
| TCEQ Water Districts (MUDs, WCIDs and others) | data.texas.gov `hr84-s96f` | 3,141 | MUD taxes are a key cost in Houston and Austin |
| TCEQ GIS (Regions, outfalls, Brownfields, water rights viewer, Edwards Aquifer) | `gisweb.tceq.texas.gov/arcgis/rest/services/Public/...` | **Unreachable from here twice** | Edwards recharge and contributing zones are critical around San Antonio and Austin. Retry in T2. |
| TCEQ copies republished by a Harris County user (PST/LPST, VCP, IOP, MSD, dry cleaners, IHW) | ArcGIS Online `harcuser` | — | Third-party copies. **Do not use**; use TCEQ's own data. |
| GLO Land and Lease viewer (Permanent School Fund land, leases), updated weekly | `glo.texas.gov` GIS Maps and Data | `gis.glo.texas.gov` returned an access gateway page | Terms not found. T2 to verify. |
| TxGIO Address Points (CC0) | DataHub collection `117cf9e1…` (2019-08) | — | Geocoding fallback |
| TxGIO building footprints, hydrography, watersheds, city boundaries, lidar index, Geologic Database of Texas 1:250k | `feature.geographic.texas.gov` | — | Licence per collection; Land Parcels and Address Points are CC0 (Verified). Others **to verify**. |
| Comptroller sales-tax permit datasets | data.texas.gov (`jrea-zgmq` and others) | — | Public domain. Business locations only; low value for land. |

## 9. Federal reuse for Texas (no new sources)

**Already live in the app, only needs un-gating:** the Louisiana-only groups in `parcel-inspection/route.ts:263`:
- `usdot-bts-rail`
- `epa-cimc`
- `usfws-critical-habitat`
- `usgs-wbd`
- `fema-nri`
- `openfema-nfip`
- `noaa-coastal` (Texas coast)
- `usace-levees`
- `hud-opportunity-zones`

All are national federal sources whose rights are already recorded.

**New public-domain federal sources that replace TxDOT** (BTS NTAD, org `xOi1kZaI0eWDREZv`, 1,133 services, Verified):
- National Bridge Inventory (+ elements), National Tunnel Inventory
- National Highway System, Highway Freight Network, Freight Analysis Framework
- North American Rail Network lines and nodes, grade crossings, rail bridges, rail yards
- Aviation facilities, strategic seaports, dams, National Transit Map
- NHS bridge hazard exposure, TMAS and weigh-in-motion stations, truck parking
- STRAHNET, military bases, alternative fuel corridors

FHWA HPMS state shapefiles give AADT, lanes and surface type for TX and UT. **To verify:** the 2024 download URL.

**Market layers:** `market-hmda` (national HMDA), `market-dom` and `market-price-cuts` (Realtor.com research, national) are gated to CO and LA only by `states`. Their rights are already recorded, so adding TX and UT means changing the gate, not adding a source.

## 10. Real estate and development: priority metros

| Metro | Zoning | Permits | Notes |
|---|---|---|---|
| Houston | **No zoning ordinance.** Deed restrictions and Chapter 42 development rules apply instead. | City open data and ArcGIS (**to verify**) | Show "Houston has no zoning", never "unzoned = anything allowed". |
| Dallas | `dallasopendata.com` Base Zoning `f3t3-a5rd` / `w2rm-qutg` (updated 2026-11-08) | Building Permits `e7gq-4sah` (updated 2026-12-05), ROW permits | Licence null. Verify terms. |
| Fort Worth | Not in the Socrata catalog; check the city ArcGIS | Development Permits `quz7-xnsy`, **CC BY 4.0** (updated 2025-07-17) | — |
| Austin | `data.austintexas.gov`: Zoning By Address `nbzi-qabm`, Zoning Cases `edir-dcnf`, Zoning Ordinance | Austin issued permits (**to verify** dataset id) | 101 zoning-related datasets |
| San Antonio | Open Data SA (CKAN) "COSA Zoning" | BuildSA permits from July 2020 (stated 430k+, secondary source); legacy 2003–2020 | The portal states an open licence (**to verify** which) |
| El Paso | City GIS (**to verify**) | **To verify** | — |
| Collin County (Plano, Frisco, McKinney) | — | Collin CAD building permits `82ee-gbj5` (118,479) | — |

**ETJ:** SB 2038 (2023, effective 2023-09-01) lets landowners petition or vote out of a city's extraterritorial jurisdiction. Litigation followed, and city ETJ maps now change often. Show ETJ as "as published by the city on <date>", with a warning that releases may not be reflected. TxDOT's city-boundary layer is restricted, so use Census places plus city-published ETJ layers.

**Sales and comparables:** there is no free source. Options are listed in the implementation plan:
- HMDA tract medians, clearly labelled
- Realtor.com research medians
- otherwise none

**Never** derive "estimated sale price" from appraised value.

## 11. Texas county matrix (254 counties)

**Columns:**
- Owner %, Value %, Situs %, Legal % and Year % are the share of records with a non-empty (or above-zero) value.
- Land-use % is the higher of the state and local land-use codes.
- Supp = owner text that suggests suppression.
- Zip = county download size in MB.

All figures are Verified on 2026-12-05 from the October 2026 release.

| County | Records | Owner % | Value % | Situs % | Legal % | Year % | Land-use % | Supp | Zip MB | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| Anderson | 43,854 | 100 | 100 | 100 | 100 | 0 | 0 | 0 | 18.6 |  |
| Andrews | 10,743 | 99 | 99 | 100 | 99 | 67 | 99 | 0 | 4.0 |  |
| Angelina | 60,763 | 98 | 98 | 100 | 98 | 62 | 98 | 1 | 30.6 |  |
| Aransas | 27,005 | 96 | 96 | 100 | 96 | 64 | 96 | 1 | 11.5 |  |
| Archer | 9,576 | 94 | 0 | 100 | 94 | 0 | 94 | 43 | 5.3 | no values |
| Armstrong | 4,239 | 98 | 98 | 100 | 98 | 0 | 0 | 11 | 1.5 |  |
| Atascosa | 37,147 | 97 | 97 | 100 | 97 | 58 | 97 | 4 | 15.7 |  |
| Austin | 23,114 | 99 | 99 | 100 | 99 | 64 | 99 | 0 | 12.0 |  |
| Bailey | 5,942 | 98 | 98 | 89 | 98 | 0 | 0 | 0 | 2.1 |  |
| Bandera | 33,833 | 96 | 96 | 100 | 96 | 33 | 94 | 1 | 18.1 |  |
| Bastrop | 65,281 | 99 | 99 | 100 | 99 | 0 | 0 | 41 | 28.3 |  |
| Baylor | 6,337 | 90 | 89 | 100 | 90 | 0 | 0 | 0 | 2.8 |  |
| Bee | 23,063 | 94 | 94 | 100 | 94 | 57 | 94 | 1 | 10.1 |  |
| Bell | 169,443 | 97 | 97 | 100 | 97 | 0 | 0 | 33 | 67.3 |  |
| Bexar | 721,499 | 99 | 98 | 99 | 99 | 0 | 99 | 88 | 283.9 | value as text |
| Blanco | 15,149 | 96 | 96 | 100 | 96 | 45 | 96 | 0 | 6.2 |  |
| Borden | 4,526 | 78 | 78 | 100 | 78 | 0 | 0 | 0 | 1.3 | low owner |
| Bosque | 20,055 | 98 | 98 | 100 | 98 | 0 | 0 | 0 | 109.5 |  |
| Bowie | 53,026 | 100 | 100 | 98 | 100 | 0 | 0 | 22 | 22.3 |  |
| Brazoria | 280,274 | 90 | 90 | 100 | 90 | 61 | 90 | 16 | 149.5 |  |
| Brazos | 77,458 | 99 | 99 | 100 | 99 | 83 | 99 | 60 | 38.8 |  |
| Brewster | 20,584 | 87 | 87 | 100 | 87 | 22 | 87 | 1 | 9.8 |  |
| Briscoe | 4,121 | 95 | 95 | 100 | 95 | 0 | 0 | 0 | 1.8 |  |
| Brooks | 6,029 | 90 | 90 | 100 | 90 | 0 | 0 | 3 | 2.6 |  |
| Brown | 31,369 | 99 | 99 | 100 | 99 | 42 | 96 | 0 | 12.2 |  |
| Burleson | 27,342 | 97 | 97 | 100 | 97 | 52 | 97 | 0 | 10.5 |  |
| Burnet | 50,800 | 98 | 98 | 100 | 98 | 50 | 98 | 9 | 26.4 |  |
| Caldwell | 28,036 | 98 | 98 | 100 | 98 | 65 | 98 | 0 | 11.7 |  |
| Calhoun | 23,975 | 100 | 100 | 100 | 100 | 0 | 55 | 0 | 13.1 |  |
| Callahan | 12,484 | 89 | 88 | 100 | 61 | 0 | 0 | 0 | 4.8 | value as text |
| Cameron | 185,061 | 100 | 98 | 100 | 99 | 67 | 99 | 879 | 85.1 | value as text |
| Camp | 11,708 | 98 | 98 | 100 | 98 | 49 | 98 | 1 | 6.0 |  |
| Carson | 7,368 | 93 | 93 | 100 | 93 | 54 | 93 | 0 | 3.0 |  |
| Cass | 35,172 | 91 | 91 | 100 | 91 | 49 | 87 | 0 | 17.6 |  |
| Castro | 6,682 | 95 | 95 | 100 | 95 | 9 | 95 | 0 | 2.4 |  |
| Chambers | 38,217 | 97 | 97 | 100 | 97 | 0 | 0 | 150 | 15.3 |  |
| Cherokee | 47,020 | 95 | 95 | 100 | 95 | 39 | 95 | 0 | 21.0 |  |
| Childress | 6,134 | 98 | 98 | 100 | 98 | 0 | 0 | 66 | 2.5 |  |
| Clay | 14,830 | 98 | 97 | 100 | 98 | 0 | 0 | 27 | 11.1 |  |
| Cochran | 5,752 | 91 | 91 | 100 | 91 | 4 | 91 | 0 | 2.5 |  |
| Coke | 8,308 | 90 | 90 | 100 | 90 | 22 | 89 | 0 | 3.0 |  |
| Coleman | 12,963 | 87 | 87 | 100 | 87 | 0 | 0 | 0 | 5.5 |  |
| Collin | 387,736 | 99 | 97 | 100 | 99 | 87 | 99 | 29 | 197.4 |  |
| Collingsworth | 5,932 | 83 | 83 | 100 | 83 | 0 | 0 | 1 | 1.8 | low owner |
| Colorado | 24,471 | 93 | 93 | 100 | 93 | 50 | 93 | 0 | 10.9 |  |
| Comal | 107,615 | 99 | 99 | 100 | 99 | 73 | 99 | 2 | 60.7 |  |
| Comanche | 17,710 | 95 | 95 | 100 | 95 | 51 | 95 | 0 | 9.2 |  |
| Concho | 8,035 | 98 | 97 | 100 | 98 | 0 | 0 | 0 | 3.1 |  |
| Cooke | 33,710 | 99 | 100 | 100 | 100 | 0 | 0 | 3 | 15.5 |  |
| Coryell | 31,804 | 99 | 99 | 100 | 99 | 79 | 99 | 9 | 15.8 |  |
| Cottle | 17,842 | 60 | 60 | 100 | 60 | 0 | 0 | 18 | 4.5 | low owner; low value |
| Crane | 7,229 | 85 | 85 | 100 | 85 | 0 | 0 | 0 | 2.3 |  |
| Crockett | 9,166 | 97 | 97 | 100 | 97 | 0 | 0 | 0 | 3.1 |  |
| Crosby | 6,840 | 96 | 96 | 100 | 96 | 0 | 0 | 0 | 2.2 |  |
| Culberson | 13,345 | 94 | 94 | 100 | 94 | 0 | 0 | 0 | 3.6 |  |
| Dallam | 6,619 | 96 | 96 | 100 | 96 | 18 | 96 | 0 | 2.7 |  |
| Dallas | 697,171 | 92 | 0 | 100 | 12 | 0 | 93 | 8 | 235.6 | no values |
| Dawson | 9,682 | 95 | 95 | 100 | 95 | 0 | 0 | 7 | 3.1 |  |
| DeWitt | 20,793 | 100 | 100 | 100 | 100 | 0 | 0 | 55 | 27.9 |  |
| Deaf Smith | 10,955 | 98 | 98 | 100 | 98 | 28 | 98 | 0 | 4.5 |  |
| Delta | 6,471 | 94 | 94 | 100 | 94 | 39 | 94 | 0 | 8.7 |  |
| Denton | 353,631 | 100 | 98 | 100 | 100 | 85 | 100 | 55 | 157.1 | value as text |
| Dickens | 5,144 | 95 | 95 | 100 | 95 | 0 | 0 | 7 | 1.5 |  |
| Dimmit | 15,649 | 56 | 56 | 100 | 56 | 19 | 56 | 0 | 5.2 | low owner; low value |
| Duval | 15,319 | 87 | 87 | 100 | 87 | 4 | 86 | 0 | 5.8 |  |
| Eastland | 21,448 | 97 | 0 | 100 | 4 | 0 | 97 | 0 | 7.7 | no values; value as text |
| Ector | 88,980 | 100 | 99 | 100 | 99 | 76 | 88 | 9 | 27.9 | value as text |
| Edwards | 10,038 | 97 | 97 | 100 | 97 | 39 | 97 | 0 | 6.8 |  |
| El Paso | 401,228 | 100 | 100 | 100 | 100 | 0 | 0 | 10418 | 187.6 |  |
| Ellis | 101,497 | 99 | 100 | 100 | 100 | 0 | 0 | 3 | 51.8 | value as text |
| Erath | 123,794 | 97 | 97 | 100 | 97 | 0 | 0 | 0 | 60.1 |  |
| Falls | 18,835 | 96 | 96 | 100 | 96 | 27 | 96 | 0 | 10.2 |  |
| Fannin | 29,359 | 95 | 94 | 100 | 95 | 0 | 0 | 8 | 15.3 |  |
| Fayette | 24,174 | 98 | 98 | 100 | 98 | 52 | 98 | 7 | 13.0 |  |
| Fisher | 7,606 | 98 | 98 | 100 | 98 | 0 | 0 | 5 | 2.8 |  |
| Floyd | 13,217 | 54 | 54 | 0 | 54 | 0 | 54 | 0 | 3.4 | low owner; low value |
| Foard | 5,724 | 93 | 93 | 100 | 93 | 0 | 0 | 15 | 1.9 |  |
| Fort Bend | 375,108 | 100 | 77 | 100 | 100 | 0 | 0 | 93 | 190.2 |  |
| Franklin | 16,535 | 99 | 99 | 100 | 99 | 43 | 98 | 0 | 7.2 |  |
| Freestone | 26,861 | 98 | 98 | 100 | 98 | 0 | 0 | 73 | 11.1 |  |
| Frio | 13,311 | 48 | 48 | 100 | 48 | 0 | 48 | 0 | 4.7 | low owner; low value |
| Gaines | 17,948 | 99 | 99 | 100 | 99 | 43 | 99 | 0 | 6.7 |  |
| Galveston | 190,730 | 99 | 99 | 85 | 99 | 0 | 98 | 1523 | 71.6 | value as text |
| Garza | 6,601 | 89 | 0 | 100 | 89 | 18 | 89 | 0 | 2.8 | no values |
| Gillespie | 32,785 | 99 | 99 | 100 | 99 | 55 | 93 | 3 | 38.3 |  |
| Glasscock | 2,816 | 92 | 92 | 100 | 92 | 0 | 0 | 2 | 0.9 |  |
| Goliad | 10,272 | 68 | 68 | 100 | 68 | 49 | 68 | 0 | 4.9 | low owner; low value |
| Gonzales | 20,854 | 98 | 98 | 100 | 98 | 0 | 0 | 130 | 8.0 |  |
| Gray | 16,325 | 93 | 92 | 100 | 93 | 65 | 92 | 7 | 5.4 |  |
| Grayson | 89,339 | 99 | 99 | 99 | 99 | 0 | 0 | 14 | 38.0 |  |
| Gregg | 78,015 | 99 | 99 | 100 | 99 | 72 | 99 | 38 | 34.3 |  |
| Grimes | 27,844 | 99 | 23 | 100 | 99 | 11 | 26 | 0 | 11.2 | low value |
| Guadalupe | 100,650 | 98 | 98 | 100 | 98 | 75 | 98 | 10 | 45.7 |  |
| Hale | 19,173 | 98 | 98 | 100 | 98 | 44 | 98 | 0 | 11.6 |  |
| Hall | 6,893 | 94 | 94 | 100 | 94 | 0 | 0 | 9 | 2.3 |  |
| Hamilton | 14,001 | 94 | 93 | 100 | 94 | 0 | 0 | 0 | 7.8 |  |
| Hansford | 5,798 | 91 | 91 | 100 | 91 | 0 | 0 | 9 | 2.0 |  |
| Hardeman | 7,400 | 95 | 94 | 100 | 95 | 0 | 0 | 0 | 2.5 |  |
| Hardin | 44,211 | 93 | 93 | 100 | 93 | 51 | 93 | 5 | 16.2 |  |
| Harris | 1,546,774 | 100 | 0 | 100 | 0 | 87 | 0 | 45 | 429.9 | no values; 2 files |
| Harrison | 51,310 | 98 | 97 | 100 | 98 | 0 | 0 | 4 | 22.0 |  |
| Hartley | 5,665 | 98 | 98 | 100 | 98 | 0 | 0 | 0 | 2.2 |  |
| Haskell | 9,836 | 94 | 93 | 100 | 94 | 0 | 0 | 5 | 4.4 |  |
| Hays | 121,110 | 99 | 74 | 100 | 99 | 0 | 0 | 90 | 57.8 |  |
| Hemphill | 5,551 | 92 | 92 | 100 | 92 | 0 | 0 | 6 | 1.9 |  |
| Henderson | 106,332 | 96 | 96 | 100 | 96 | 0 | 0 | 43 | 38.7 |  |
| Hidalgo | 334,039 | 99 | 99 | 96 | 98 | 81 | 99 | 1366 | 130.8 | value as text |
| Hill | 39,427 | 100 | 100 | 100 | 100 | 32 | 100 | 0 | 18.3 |  |
| Hockley | 17,598 | 90 | 90 | 100 | 90 | 40 | 90 | 0 | 6.9 |  |
| Hood | 52,192 | 99 | 97 | 100 | 7 | 0 | 0 | 3 | 27.0 |  |
| Hopkins | 25,436 | 98 | 98 | 0 | 98 | 0 | 98 | 0 | 15.2 |  |
| Houston | 26,621 | 98 | 0 | 100 | 98 | 0 | 98 | 0 | 10.8 | no values; value as text |
| Howard | 20,586 | 96 | 96 | 100 | 96 | 66 | 96 | 11 | 7.4 |  |
| Hudspeth | 24,106 | 88 | 88 | 100 | 88 | 0 | 0 | 0 | 7.2 |  |
| Hunt | 70,341 | 99 | 0 | 99 | 99 | 0 | 0 | 6 | 30.8 | no values |
| Hutchinson | 19,812 | 93 | 93 | 100 | 93 | 0 | 92 | 0 | 6.8 |  |
| Irion | 4,137 | 88 | 88 | 100 | 88 | 0 | 0 | 3 | 1.3 |  |
| Jack | 13,641 | 95 | 95 | 100 | 95 | 0 | 0 | 33 | 5.3 |  |
| Jackson | 18,437 | 98 | 0 | 100 | 98 | 0 | 0 | 2 | 8.2 | no values |
| Jasper | 34,290 | 90 | 90 | 100 | 90 | 24 | 90 | 5 | 16.7 |  |
| Jeff Davis | 7,462 | 89 | 89 | 100 | 89 | 0 | 0 | 3 | 2.2 |  |
| Jefferson | 122,325 | 100 | 100 | 100 | 100 | 69 | 100 | 31 | 66.5 |  |
| Jim Hogg | 4,446 | 81 | 81 | 100 | 81 | 0 | 0 | 22 | 1.5 | low owner |
| Jim Wells | 27,945 | 100 | 0 | 100 | 100 | 0 | 0 | 64 | 9.9 | no values |
| Johnson | 102,383 | 100 | 98 | 99 | 0 | 0 | 0 | 550 | 34.6 | value as text |
| Jones | 27,751 | 85 | 85 | 100 | 85 | 0 | 0 | 60 | 9.5 | low owner |
| Karnes | 14,953 | 95 | 95 | 100 | 95 | 0 | 0 | 15 | 5.6 |  |
| Kaufman | 99,589 | 98 | 98 | 100 | 98 | 73 | 98 | 4 | 41.3 |  |
| Kendall | 31,157 | 96 | 96 | 100 | 96 | 64 | 96 | 0 | 21.1 |  |
| Kenedy | 584 | 99 | 99 | 100 | 99 | 9 | 99 | 0 | 0.4 |  |
| Kent | 4,058 | 98 | 98 | 100 | 98 | 0 | 0 | 1 | 1.4 |  |
| Kerr | 36,659 | 96 | 96 | 100 | 96 | 52 | 96 | 0 | 19.7 |  |
| Kimble | 9,963 | 95 | 95 | 100 | 95 | 40 | 95 | 0 | 6.7 |  |
| King | 2,472 | 93 | 93 | 100 | 93 | 0 | 0 | 22 | 0.8 |  |
| Kinney | 11,071 | 96 | 96 | 100 | 96 | 13 | 96 | 0 | 4.7 |  |
| Kleberg | 14,909 | 100 | 99 | 100 | 100 | 0 | 99 | 0 | 8.1 | value as text |
| Knox | 6,408 | 80 | 80 | 100 | 80 | 0 | 0 | 0 | 3.1 | low owner |
| La Salle | 9,894 | 84 | 84 | 100 | 84 | 33 | 84 | 0 | 4.6 | low owner |
| Lamar | 36,525 | 99 | 99 | 100 | 99 | 47 | 99 | 1 | 18.2 |  |
| Lamb | 13,910 | 92 | 92 | 100 | 92 | 29 | 92 | 0 | 5.4 |  |
| Lampasas | 17,425 | 94 | 94 | 100 | 94 | 40 | 94 | 32 | 7.5 |  |
| Lavaca | 20,833 | 99 | 99 | 100 | 99 | 57 | 99 | 0 | 10.0 |  |
| Lee | 16,185 | 97 | 97 | 100 | 97 | 56 | 97 | 2 | 8.6 |  |
| Leon | 28,254 | 93 | 93 | 100 | 93 | 0 | 0 | 76 | 12.5 |  |
| Liberty | 164,598 | 96 | 96 | 100 | 96 | 34 | 96 | 0 | 55.5 |  |
| Limestone | 22,175 | 100 | 100 | 100 | 100 | 0 | 0 | 1 | 9.6 | value as text |
| Lipscomb | 6,311 | 64 | 57 | 29 | 64 | 0 | 55 | 0 | 1.6 | low owner; low value |
| Live Oak | 17,256 | 88 | 0 | 100 | 88 | 16 | 86 | 0 | 6.7 | no values |
| Llano | 38,954 | 97 | 97 | 100 | 97 | 46 | 97 | 0 | 22.6 |  |
| Loving | 2,864 | 98 | 98 | 100 | 98 | 0 | 0 | 1 | 0.9 |  |
| Lubbock | 135,112 | 100 | 99 | 98 | 100 | 78 | 0 | 11 | 55.3 | value as text |
| Lynn | 7,948 | 95 | 95 | 100 | 95 | 0 | 0 | 10 | 2.6 |  |
| Madison | 10,394 | 98 | 98 | 100 | 98 | 40 | 98 | 0 | 5.0 |  |
| Marion | 19,757 | 90 | 90 | 100 | 90 | 33 | 90 | 4 | 8.6 |  |
| Martin | 7,385 | 87 | 85 | 100 | 87 | 0 | 0 | 4 | 2.4 |  |
| Mason | 9,393 | 93 | 93 | 100 | 93 | 34 | 93 | 0 | 4.8 |  |
| Matagorda | 37,232 | 96 | 96 | 96 | 96 | 0 | 0 | 1 | 19.0 |  |
| Maverick | 26,212 | 100 | 96 | 100 | 100 | 0 | 0 | 4 | 10.1 | value as text |
| McCulloch | 22,120 | 93 | 92 | 100 | 93 | 0 | 92 | 0 | 5.1 |  |
| McLennan | 116,150 | 99 | 99 | 100 | 99 | 0 | 99 | 45 | 57.4 |  |
| McMullen | 4,229 | 86 | 86 | 100 | 86 | 1 | 86 | 0 | 2.1 |  |
| Medina | 46,799 | 97 | 97 | 100 | 97 | 56 | 96 | 0 | 20.2 |  |
| Menard | 12,010 | 99 | 99 | 100 | 99 | 0 | 0 | 4 | 3.8 |  |
| Midland | 77,335 | 98 | 95 | 100 | 98 | 0 | 0 | 8 | 28.5 |  |
| Milam | 20,804 | 99 | 99 | 100 | 99 | 0 | 99 | 0 | 14.9 |  |
| Mills | 9,061 | 96 | 95 | 100 | 96 | 0 | 0 | 0 | 4.3 |  |
| Mitchell | 8,637 | 99 | 99 | 100 | 99 | 51 | 99 | 0 | 2.9 |  |
| Montague | 26,548 | 88 | 0 | 0 | 88 | 0 | 0 | 0 | 8.2 | no values; value as text |
| Montgomery | 320,910 | 99 | 92 | 100 | 100 | 0 | 0 | 53 | 188.7 | value as text |
| Moore | 12,399 | 96 | 96 | 100 | 96 | 36 | 96 | 0 | 4.5 |  |
| Morris | 11,972 | 96 | 96 | 100 | 96 | 0 | 0 | 30 | 6.0 |  |
| Motley | 8,123 | 39 | 39 | 5 | 39 | 0 | 39 | 0 | 1.8 | low owner; low value |
| Nacogdoches | 48,002 | 94 | 94 | 100 | 94 | 0 | 94 | 3 | 24.7 |  |
| Navarro | 46,146 | 99 | 0 | 62 | 99 | 0 | 0 | 1 | 22.4 | no values |
| Newton | 23,363 | 83 | 83 | 100 | 83 | 38 | 82 | 1 | 13.9 | low owner |
| Nolan | 13,208 | 92 | 92 | 100 | 92 | 0 | 0 | 7 | 4.4 |  |
| Nueces | 158,832 | 99 | 99 | 100 | 99 | 77 | 99 | 7 | 73.2 | value as text |
| Ochiltree | 6,791 | 99 | 99 | 100 | 99 | 0 | 0 | 5 | 2.3 |  |
| Oldham | 4,181 | 91 | 91 | 100 | 91 | 0 | 0 | 0 | 1.4 |  |
| Orange | 50,691 | 99 | 75 | 100 | 99 | 44 | 60 | 1 | 22.3 |  |
| Palo Pinto | 39,019 | 92 | 92 | 100 | 92 | 0 | 0 | 0 | 14.9 |  |
| Panola | 18,848 | 90 | 90 | 100 | 90 | 0 | 0 | 37 | 8.0 |  |
| Parker | 102,062 | 94 | 92 | 100 | 44 | 0 | 0 | 21 | 48.4 |  |
| Parmer | 6,640 | 92 | 92 | 100 | 92 | 38 | 92 | 0 | 2.8 |  |
| Pecos | 17,908 | 84 | 84 | 100 | 84 | 0 | 0 | 7 | 4.9 | low owner |
| Polk | 59,975 | 97 | 97 | 100 | 97 | 45 | 97 | 3 | 30.0 |  |
| Potter | 53,466 | 100 | 0 | 100 | 100 | 0 | 100 | 4 | 14.9 | no values |
| Presidio | 19,785 | 94 | 94 | 100 | 94 | 20 | 94 | 0 | 6.9 |  |
| Rains | 12,437 | 96 | 96 | 100 | 96 | 55 | 95 | 0 | 4.6 |  |
| Randall | 65,530 | 100 | 0 | 100 | 100 | 0 | 100 | 9 | 19.3 | no values |
| Reagan | 4,899 | 97 | 97 | 100 | 97 | 0 | 0 | 0 | 1.4 |  |
| Real | 8,302 | 95 | 95 | 100 | 95 | 8 | 95 | 0 | 4.1 |  |
| Red River | 13,803 | 84 | 0 | 100 | 84 | 0 | 0 | 0 | 6.0 | low owner; no values |
| Reeves | 23,494 | 75 | 75 | 100 | 75 | 0 | 0 | 0 | 7.5 | low owner; value as text |
| Refugio | 14,464 | 92 | 92 | 100 | 92 | 0 | 0 | 5 | 5.8 |  |
| Roberts | 2,412 | 100 | 90 | 87 | 100 | 0 | 0 | 0 | 1.9 |  |
| Robertson | 17,237 | 96 | 0 | 100 | 96 | 25 | 0 | 0 | 7.4 | no values |
| Rockwall | 55,134 | 99 | 100 | 100 | 100 | 0 | 0 | 13 | 34.6 | value as text |
| Runnels | 13,506 | 98 | 0 | 0 | 98 | 0 | 0 | 2 | 4.5 | no values |
| Rusk | 40,321 | 92 | 92 | 100 | 92 | 0 | 0 | 64 | 17.7 |  |
| Sabine | 23,731 | 95 | 95 | 100 | 95 | 0 | 13 | 0 | 9.3 |  |
| San Augustine | 13,252 | 85 | 85 | 100 | 85 | 0 | 0 | 7 | 6.3 |  |
| San Jacinto | 36,555 | 98 | 98 | 100 | 98 | 46 | 98 | 0 | 19.5 |  |
| San Patricio | 51,392 | 98 | 98 | 100 | 98 | 65 | 98 | 0 | 19.9 |  |
| San Saba | 12,606 | 94 | 94 | 100 | 94 | 0 | 94 | 0 | 5.3 |  |
| Schleicher | 6,613 | 92 | 92 | 100 | 92 | 30 | 92 | 0 | 2.1 |  |
| Scurry | 13,852 | 90 | 90 | 100 | 90 | 55 | 90 | 0 | 5.3 |  |
| Shackelford | 5,626 | 88 | 88 | 100 | 88 | 33 | 87 | 0 | 4.8 |  |
| Shelby | 21,455 | 100 | 100 | 100 | 100 | 0 | 0 | 0 | 9.7 |  |
| Sherman | 3,515 | 98 | 98 | 100 | 98 | 0 | 0 | 1 | 1.5 |  |
| Smith | 141,463 | 0 | 0 | 100 | 100 | 0 | 0 | 0 | 54.9 | NO OWNERS; no values; value as text |
| Somervell | 6,776 | 100 | 100 | 100 | 100 | 0 | 100 | 0 | 5.1 |  |
| Starr | 40,525 | 91 | 91 | 100 | 91 | 21 | 90 | 0 | 16.8 |  |
| Stephens | 13,010 | 88 | 88 | 100 | 2 | 0 | 0 | 0 | 4.9 |  |
| Sterling | 3,702 | 100 | 100 | 100 | 100 | 0 | 0 | 2 | 1.0 |  |
| Stonewall | 5,420 | 94 | 94 | 100 | 94 | 0 | 0 | 12 | 2.0 |  |
| Sutton | 5,917 | 95 | 95 | 100 | 95 | 0 | 0 | 6 | 2.8 |  |
| Swisher | 6,637 | 98 | 98 | 100 | 98 | 34 | 98 | 0 | 2.5 |  |
| Tarrant | 765,647 | 100 | 100 | 100 | 98 | 86 | 100 | 2945 | 313.4 |  |
| Taylor | 72,654 | 97 | 97 | 100 | 97 | 73 | 97 | 0 | 37.0 | value as text |
| Terrell | 5,545 | 91 | 91 | 8 | 91 | 0 | 0 | 0 | 4.3 |  |
| Terry | 9,126 | 97 | 0 | 100 | 97 | 39 | 97 | 0 | 3.7 | no values; value as text |
| Throckmorton | 5,250 | 87 | 87 | 100 | 87 | 0 | 0 | 0 | 1.5 |  |
| Titus | 20,955 | 99 | 99 | 100 | 99 | 65 | 99 | 0 | 11.9 |  |
| Tom Green | 59,030 | 99 | 96 | 100 | 49 | 0 | 0 | 1 | 22.7 |  |
| Travis | 386,752 | 98 | 98 | 100 | 98 | 0 | 98 | 29 | 187.5 | value as text |
| Trinity | 26,028 | 94 | 94 | 100 | 94 | 27 | 94 | 0 | 13.0 |  |
| Tyler | 32,913 | 99 | 99 | 100 | 99 | 28 | 99 | 0 | 11.8 |  |
| Upshur | 30,544 | 99 | 99 | 100 | 99 | 52 | 99 | 20 | 16.1 |  |
| Upton | 8,695 | 99 | 99 | 100 | 99 | 0 | 0 | 16 | 2.3 |  |
| Uvalde | 21,771 | 95 | 95 | 100 | 95 | 50 | 95 | 0 | 11.5 | value as text |
| Val Verde | 31,660 | 100 | 96 | 100 | 100 | 0 | 0 | 28 | 15.8 | value as text |
| Van Zandt | 43,840 | 94 | 93 | 100 | 94 | 0 | 0 | 0 | 18.6 |  |
| Victoria | 43,838 | 98 | 98 | 100 | 98 | 78 | 0 | 0 | 22.5 | value as text |
| Walker | 36,857 | 94 | 94 | 100 | 94 | 43 | 94 | 8 | 27.8 | value as text |
| Waller | 52,777 | 99 | 99 | 100 | 99 | 59 | 99 | 9 | 22.4 |  |
| Ward | 15,514 | 98 | 98 | 100 | 98 | 0 | 0 | 31 | 4.8 |  |
| Washington | 23,675 | 99 | 99 | 100 | 99 | 69 | 99 | 0 | 11.9 |  |
| Webb | 102,548 | 98 | 98 | 100 | 98 | 0 | 98 | 0 | 38.2 |  |
| Wharton | 94,418 | 99 | 98 | 100 | 99 | 0 | 0 | 3 | 17.4 |  |
| Wheeler | 8,579 | 94 | 94 | 100 | 94 | 0 | 0 | 21 | 2.5 |  |
| Wichita | 58,667 | 98 | 98 | 100 | 98 | 80 | 98 | 10 | 27.1 |  |
| Wilbarger | 11,746 | 90 | 90 | 100 | 90 | 50 | 90 | 0 | 4.5 |  |
| Willacy | 14,173 | 87 | 87 | 50 | 87 | 0 | 0 | 15 | 6.6 |  |
| Williamson | 287,194 | 100 | 94 | 100 | 100 | 0 | 100 | 78 | 122.0 | value as text |
| Wilson | 29,144 | 96 | 96 | 100 | 96 | 54 | 96 | 0 | 21.5 |  |
| Winkler | 7,877 | 94 | 0 | 100 | 0 | 0 | 94 | 0 | 2.2 | no values; value as text |
| Wise | 53,011 | 95 | 95 | 100 | 95 | 63 | 95 | 3 | 23.9 |  |
| Wood | 45,058 | 96 | 96 | 100 | 96 | 49 | 96 | 21 | 20.7 |  |
| Yoakum | 7,226 | 95 | 95 | 100 | 95 | 13 | 95 | 0 | 2.9 |  |
| Young | 16,668 | 96 | 96 | 100 | 96 | 59 | 94 | 0 | 7.4 |  |
| Zapata | 12,664 | 89 | 89 | 100 | 89 | 49 | 88 | 0 | 5.2 |  |
| Zavala | 9,716 | 94 | 94 | 100 | 94 | 44 | 94 | 0 | 4.5 |  |
| **Donley** | **0** | – | – | – | – | – | – | – | – | **Missing from release (2024-02, 2025-06, 2026-09)**: use the CAD directly or ask TxGIO |

## 12. Open questions (no action taken)

1. **Texas storage:** a county-sharded build hosted in object storage, or CAD live services for the metros? See the storage audit. **User decision.**
2. **TxDOT:** request written consent (draft in the implementation plan, not sent) or rely on federal NTAD only? **User decision.**
3. **Owner names:** display the CC0 StratMap owner of record the way CO and LA already do? Rules: no mail address, suppressed owners left suppressed, no owner search. **User decision.**
4. **Collin CAD** and other "no stated licence" county data: apply the Louisiana label ("official county data, no stated licence")? **User decision.**
