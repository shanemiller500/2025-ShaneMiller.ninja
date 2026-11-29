# Colorado Springs and El Paso County: expansion plan

Audit and plan only, with no code changes. Date: 2026-11-28. This follows the standing rules from the 6-phase plan: free sources only; no scraping; no bypassing terms or robots rules; no undocumented endpoints; nothing published until its rights are recorded. It also follows the gate: one phase at a time, stopping for approval with a report.

**Evidence labels**

| Label | Meaning |
|---|---|
| **Verified** | Queried live on 2026-11-28 (metadata, record counts, and at least one real record) |
| **Source-stated** | The publisher's page or metadata says so, but I did not test it |
| **Unverified** | Not reachable or not checked today. Not treated as operational. |

Test parcels used in this audit:
- 6418216004: 113 E Pikes Peak Ave, downtown Colorado Springs (FBZ-CEN).
- 4306317065: Jaoul Pt, Peyton, an unincorporated suburb.

---

## 1. Summary

**What we have:** El Paso County is in the tool today, but only as a thin statewide record. The tool shows the parcel boundary, the 10-digit parcel number and a link to the assessor's property page. On top of that come all the nationwide and Colorado layers (FEMA, wetlands, soils, terrain, faults, wells, undermined areas, EPA, Census market data). There is no address, owner, value, sale, building, zoning or permit data for the county's 277,007 parcels.

**What exists:** almost everything the vision asks for is published by three public bodies, in good shape and joinable on one parcel number:
- **The El Paso County Assessor:** a weekly parcel file with values, beds, baths, square footage, year built and last sale, plus monthly qualified sales spreadsheets.
- **The El Paso County GIS:** countywide consolidated zoning, development applications, special districts and hazards.
- **The City of Colorado Springs GIS:** zoning with the development standards text, building footprints with heights, storm sewers, floodplain, right-of-way, survey monuments, construction-plan index, geologic hazards and development applications.

**The catch is rights, not availability.** Both the County and the City attach explicit "all rights reserved" terms to their GIS data:
- The County forbids reproduction, derivative products or distribution "without the specific written approval of the Board of County Commissioners".
- The City forbids reproducing, publishing or *publicly displaying* the data "without the prior express written consent of the City of Colorado Springs and Colorado Springs Utilities".

These are stronger than Boulder's terms, and Boulder is still gated. Under the standing rule, none of the local layers can ship until the City and County approve in writing.

**Recommendation:**
- Integrate **El Paso County as a whole** (§6), with City of Colorado Springs layers as an inner tier inside city limits.
- Build in three tracks:
  - **Track A, build now (clear rights):** state and federal enrichments that already cover El Paso County. These add situs addresses, metro and special districts, wildfire risk, schools and the coverage profile.
  - **Track B, build behind approval flags:** the County Assessor adapter (values, buildings, sales, comparables) and the City and County GIS layers (zoning, planning, engineering, local hazards). Develop and test them locally exactly as Boulder was, and serve them only once the rights are confirmed.
  - **Track C, link-outs only:** the property record card, building permits (PPRBD), development application pages, the Clerk & Recorder, the Treasurer and 811.
- **Fix a rights problem that already exists, first.** The current zoning lookup and the AI field-map property fill discover services through the ArcGIS catalog. Both very likely already reach the City's restricted "Planning - Zoning - SV" and "Land Records - SV" services (§2.4).

**Costs:** $0 in data or API fees. The real costs are rights outreach (emails to the City GIS office, Colorado Springs Utilities and El Paso County), engineering time, and about 20 MB per weekly assessor snapshot.

---

## 2. Phase 1: audit of the existing application

### 2.1 Architecture (reuse targets)

| Area | Where | What it does today | Reuse for El Paso |
|---|---|---|---|
| Parcel base | `parcel-sources.ts` `PARCEL_SOURCES.co`, `normalizeParcel`, `propertyId` | Statewide OIT parcels → `ParcelRecord`, durable id `co:<COUNTY>:<parcel>` | El Paso parcel ids are already 10-digit schedule numbers. This is the join key for every El Paso source (§7). |
| Map layers | `layers.ts` `LAND_OVERLAYS` / `LAND_LAYERS` | Raster ArcGIS export tiles or GeoJSON layers with legends, hover labels and citations | New El Paso and City layers are new `LAND_OVERLAYS` entries; rasters reuse `arcgisExportTiles`. |
| Parcel inspection | `api/land-intelligence/parcel-inspection/*` (`arcgisFeatures`, `spatial-match`, `provider-policy`, groups with `found / outside_coverage / source_error / not_queried`) | Intersects the full-resolution parcel polygon with each source; caches reports and geometry in memory; marks failed sources | El Paso hazard, stormwater, right-of-way and district sources plug in as new groups, gated to Colorado or El Paso like the ECMC group. |
| Property detail | `parcel-detail.ts` `ParcelDetail`; `colorado-live.ts` `coloradoCountyLive` → `applyCountyLive` | Statewide fields, then a county overlay (Denver sales, Adams values) with source and `checkedAt` | The El Paso Assessor becomes a third county overlay (`county: "El Paso"`). |
| County snapshots | `boulder-import.mjs`, `boulder-property.ts`, `boulder-centroids.mjs`, `boulder-comps.ts`, `comps.ts` | Bulk files → gzip snapshot → per-parcel lookup, comparables with a holdout backtest | Generalize into a county adapter. El Paso is the second county. |
| Rights | `inspection-sections.ts` `SOURCE_RIGHTS`, `sectionAllowed`; `LAND_BOULDER_DATA_APPROVED` + `next.config.js` trace gate | A section shows or exports only if every source allows it; Boulder files are kept out of builds until approved | Add `elpaso-assessor`, `elpaso-gis` and `cos-gis` rights entries, plus a `LAND_ELPASO_DATA_APPROVED` / `LAND_COS_DATA_APPROVED` gate. |
| Coverage | `coverageProfile()` `STATE_COVERAGE` + county overrides | Says per family whether data is published here | Add El Paso rows so an empty field reads "withheld pending rights" or "not published", never "none". |
| Zoning | `zoning-lookup.ts` (parcel attribute → ArcGIS catalog discovery → buffered retry), `zoning-code.ts` | Live discovery, no per-county config | See the 2.4 risk. Replace discovery with a registered source for El Paso. |
| Property fill | `county-record.ts` + `property-fill.ts` | Finds a county parcel layer in the catalog; AI names the fields; values are read from the record; personal fields are stripped | See the 2.4 risk. |
| Market | `market-data.ts`, `data/land-intelligence/market/` | ACS, FHFA tract HPI, BPS, PMMS and HUD FMR nationwide | Already covers El Paso tracts. No new work. |
| Underground | `underground.ts` (DRMS undermined areas, USMIN, CGS openings) | Statewide | Matters here: the Colorado Springs coal field underlies the north-central city (the City even publishes a "Coal Mine Subsidence Hazard" layer). Verify that the DRMS polygons cover it during testing. |
| Tests | `tests/land-intelligence-*.test.cjs` (16 files), transpile + vm harness | Pure parsers and registries | Same pattern: a fixture per El Paso parser. |

### 2.2 What El Paso County returns today (Verified)

| Family | Today | Source |
|---|---|---|
| Boundary, parcel number | **Yes** (277,007 parcels) | OIT Colorado Public Parcels |
| Assessor record link | **Yes**: `URL` → the assessor's property record viewer (`property.spatialest.com/co/elpaso/#/property/<parcel>`) | OIT composite |
| Situs address | **No**: El Paso rows have no `situsAdd` | — |
| Owner, value, sale, legal, land use, zoning | **No**: all 0% filled for El Paso | — |
| Building facts | **No** | — |
| Zoning | Probably yes, via catalog discovery, **from a restricted City source** (2.4) | City GIS (unlicensed) |
| Flood, wetlands, waterways, soils, contours, faults, EPA, crashes, wells, undermined, terrain | Yes (nationwide or statewide) | Federal and state |
| Market (tract values, rents, HPI, permits, rates) | Yes | Census, FHFA, Freddie Mac |
| Comparables | No ("needs county sale records") | — |
| Recent sales layer | Statewide last sale only, and El Paso has none, so effectively nothing | — |

The OIT record for the test parcel carries only `countyName`, `countyFips`, `parcel_id`, `URL` and `dateReceived` (4/24/2026). `coverageProfile("Colorado","El Paso")` currently claims Colorado-wide owner = yes, value = yes and legal = yes. **That is wrong for El Paso**, because the statewide row assumes the composite is filled. Phase CS-1 fixes it.

### 2.3 Missing, incomplete or outdated

- **Missing:** situs address; owner; actual and assessed value; building facts (beds, baths, square footage, year built, style, units); sales history; qualified sales; legal description; land-use code; zoning standards; development applications; building permits; special and metro districts (tax drivers); local geologic hazards (expansive soils, dipping bedrock, debris flow); stormwater infrastructure; right-of-way; survey control; wildfire risk (statewide gap, matters greatly on the west side); schools.
- **Inaccurate:** the coverage profile overstates El Paso (above).
- **Outdated:** the OIT composite is annual (April 2026 vintage). The County publishes weekly.

### 2.4 Existing rights exposure (pre-existing; fix first)

1. **Zoning lookup.** `catalogQueries()` searches `"Colorado Springs" Colorado zoning (Feature Service OR Map Service)`. Reproduced live, the top service result is the City's **"Planning - Zoning - SV"** (`gis.coloradosprings.gov/.../GeneralUse/PlanningZoning/MapServer`). Its "Base Zone - Fill" layer passes `isZoningName`. The tool therefore very likely shows City zoning publicly today, and that item's license forbids public display without consent.
2. **Property fill.** `county-record.ts` keeps catalog parcel layers whose owner matches `/gov|county|…/`. The City's **"Land Records - SV"** item (owner `…@coloradosprings.gov`) qualifies. Personal fields are stripped, but zoning, acreage and other attributes would still be republished.

Both are "likely" and not proven end to end, because the dev server on port 3001 was serving another app during this audit. **Proposed fix (CS-0):** a source-rights guard shared by both discovery paths. It blocks hosts with unresolved rights (`gis.coloradosprings.gov`, `gisstaging.coloradosprings.gov`, `gisservices.elpasoco.com`) until their flag is set, and the click shows "Zoning: official source withheld pending rights, see the City zoning map" plus the link.

---

## 3. Phase 2: data source inventory

Rights column: **Open** = public domain or a stated open license; **Display-only** = viewing from the publisher's own service is allowed but rehosting is not; **Restricted** = all rights reserved, written consent required; **Unknown**.

### 3.1 Land and property

| Source | Endpoint (Verified unless noted) | Key attributes | Coverage / count | Format, access | Update | Rights | Approach |
|---|---|---|---|---|---|---|---|
| OIT Colorado Public Parcels | `gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/MapServer/0` | parcel_id, URL; El Paso attributes empty | County, 277,007 | ArcGIS REST, no key | Annual (rec'd 2026-04-24) | Open (`sharing: Public`, state data) | **Already integrated.** Keep as the base geometry and identity. |
| OIT Colorado Public Addresses | `gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Addresses/FeatureServer/0` | AddrFull, PlaceName, Zipcode, lat/lon, MOD_DATE | County, **342,821** points | ArcGIS REST, no key | Periodic (MOD_DATE per point) | Open (`sharing: Public`) | **Track A.** Situs address by point-in-parcel; marked "address point, not the assessor's situs". |
| EPC Assessor weekly parcel file | `epc-assets.elpasoco.com/.../Data/EPC-Parcel-Data-20261117.zip` (20.4 MB, Last-Modified 2026-11-23); layout `.../EPC-Parcel-Layout.pdf` | 41 fields: PARCEL, LOCATION, LOCATIONZIP, PLATNUM, PARTIALLEGAL, CmntyArea, SchoolDist, ZONING, MARKETVALUE, ASSESSEDVALUE, LANDCODE/DESCR, Acreage, IMPCount, IMPSTATECODE/DESCR, IMPLOCALCODE/DESCR, YrBlt, UNITS, RESSTYLE, Rooms, Beds, Baths, TotalFinishedArea, TotalBSMT, FinishedBSMT, IMPSQFT, sdate, sprice, nprop, AsrSaleCmnt, OWNER1–3, MAIL* | County, all real property | Zip (format inside: Unverified, to inspect at build). Direct download, no key | **Weekly** (file date in `LastUpdate`) | **Restricted** (county site: "All rights reserved", covering "data compilations" and "digital downloads"). No dataset-specific terms on the page. | **Track B**, gated. Snapshot import (Boulder pattern), mailing fields dropped at import. |
| EPC Assessor sales spreadsheets | Same folder: `ExistingSFRSales_<Mon><YYYY>.xlsx`, Multi-family, Comm, Vacant, Platted residential land, Ag, Farm/ranch, Manufacturing, Mobile home; `ThreeMonthSaleReport_<Mon><YYYY>.xlsx`; reappraisal sets `ReApp/*SP2025.xlsx` | PARCEL, PROPERTY LOCATION, ZONING, land-use code, parcel sq ft, acreage, IMP use count/code, occupancy code, YEAR BUILT, UNITS, IMPSQFT, SALEDATE (Excel serial), SALEPRICE, **ASR SALE COMMENT** (e.g. "Arms-Length Sale"), owner names | County. Sept 2026 single-family file = **628 sales** | XLSX, direct download | **Monthly** (listed through Sept 2026), plus the reappraisal-period set | Restricted (as above) | **Track B.** Sales history + comparables. Only rows the assessor marks "Arms-Length Sale" count as qualified; blank comment = "not stated". |
| EPC Assessor certification of value | `.../Data/InitialCOV2026_DLG_57.pdf` etc. | Countywide value totals by entity | County | PDF | Annual | Restricted | Not needed (DOLA covers district and tax context). |
| EPC GIS Parcels | `gisservices.elpasoco.com/arcgis2/rest/services/HubPublic/Parcels/FeatureServer/0` | PARCEL, HYPERLINK only | County, 278,440 | ArcGIS REST, maxRecordCount 2000 | Hub item modified 2026-11 (Source-stated) | **Restricted** (item license: "No part … may be reproduced; used to prepare derivative products; or distributed without the specific written approval of the Board of County Commissioners") | Not needed; OIT geometry suffices. |
| EPC GIS MailingLabelParcels | `…/Public/MailingLabelParcels/FeatureServer/0` | Lot, block, tract, zoning, owner names + mailing address | County, 279,012 | ArcGIS REST | — | Restricted; also personal data | **Do not use** (privacy rule). |
| City Land Records | `gis.coloradosprings.gov/arcgis/rest/services/GeneralUse/LandRecords/MapServer` (0 Address Points, 1 Subaddresses, 2 Subdivisions, 3 labels, 4 Parcels, 5 PLSS) | Parcels: PARCEL, ZONING, ParcelAdr, OwnerName, owner mailing address; LEGAL, ACREAGE, HYPERLINK all **0% filled**. Subdivisions: NAME, RECDATE, RECEPTNO, BOOK/PAGE, PPLAT | **Countywide** parcels (243,579, extent = county) | ArcGIS REST, maxRecordCount 500 | Item modified 2025-07 (Source-stated) | **Restricted** (City and CSU, "may not be … publicly displayed …") | Track B: subdivisions (plat name and reception number) only; the assessor file supersedes the parcels. |
| SOS Business Entities | `data.colorado.gov/resource/4ykn-tg5h.json` | Entity status, type, formation | Statewide | Socrata | Daily | Open (public domain) | **Already integrated**; activates once El Paso owners exist. |

### 3.2 Housing and buildings

| Source | Endpoint | Attributes | Coverage | Rights | Approach |
|---|---|---|---|---|---|
| EPC Assessor parcel file | above | Year built, units, style, rooms, beds, baths, finished area, basement, building sq ft, primary improvement use | County | Restricted | Track B (building facts). |
| City Buildings (planimetric) | `…/GeneralUse/BuildingsImpSurfaces/MapServer/0` | BUILDINGTYPE, FEATURECODE, address range, ELECID; footprint polygons | 409,646 footprints; layer 1 = impervious surfaces | Restricted | Track B (footprint + coverage ratio). |
| City Zoning Portal buildings | `…/ZoningPortal/Buildings/MapServer/0` | PARCEL, **ELEVATION, Building_Height**, imp_stor | 325,054 | Restricted | Track B (height and stories → feasibility). |
| Statewide building footprints | None found from OIT. Microsoft and Overture footprints are open (ODbL / CDLA), but the bulk-file route and Overpass were not verified today. | — | — | Open (license-dependent) | Optional fallback for Track A if the City declines (Unverified). |
| Listings and rentals | None free and licensed (MLS/IDX needs a brokerage license; Zillow and Realtor terms forbid scraping) | — | — | Not available | Keep `listings` section hidden (no change). |
| Rent and market proxies | ACS tract rents, HUD FMR (Colorado Springs MSA) | — | Already | Open | Already integrated. |

### 3.3 Planning and development

| Source | Endpoint | Attributes | Coverage | Rights | Approach |
|---|---|---|---|---|---|
| EPC Consolidated Zoning | `gisservices.elpasoco.com/arcgis2/rest/services/Public/ZoningConsolidatedEPC/FeatureServer/0` | Zoning_Orig, ZoningOrig_Desc, ZoneCategory, **Jurisdiction**, Source, **SourceDate** | 13,074 polygons: unincorporated EPC (source 2026-08), Colorado Springs (2025-01), Fountain, Monument, Manitou (2025-08), Palmer Lake, Green Mountain Falls | Restricted (county) | **Track B, primary zoning source.** One countywide layer, with each municipality's date shown. The metadata says it "do[es] not replace or supersede the official zoning", so label it that way and link each jurisdiction's map. |
| City Base Zone | `gis.coloradosprings.gov/…/GeneralUse/PlanningZoning/MapServer/11` | ZONE_CODE, LABEL, ORD_NO, FILE_NUM, and **UDC standards text per zone**: Purpose, Allowed_Uses, Dimensional_Standards, Parking, Building_Design, Landscaping, Lighting, Signs | City, 3,896 | Restricted | Track B: the richest zoning record in the region (standards summaries, not just codes). Layers 1–10 and 13–14 are overlays: Airport, USAFA, High-Rise, Hillside, Streamside, WUI, Historic, North Nevada, APZ/RPZ, Noise, highway and military buffers. |
| City zoning code text | Colorado Springs Unified Development Code (official text, link-out) | — | City | Link only | Track C link in feasibility. |
| City planning applications | `…/Planning/PlanDevTracker_PRO/MapServer/0` | record_id, type, name, description, status, address | 1,067 current | Restricted | Track B. |
| City entitlements (historical) | `…/GeneralUse/PlanningLandUseEntitlements/MapServer` (0–6) | FILE_NUM, LUIS; plan intake, PUD/overlays | 13,504 polygons (layer 4) | Restricted | Track B (entitlement history on the parcel). |
| EPC Planning Projects | `gisservices.elpasoco.com/arcgis2/rest/services/Public/PlanningProjects/MapServer/0` | Project_Name, File_Number, Year, Status, Parcels, **Link → epcdevplanreview.com (EDARP) project page** | Unincorporated, 483 | Restricted | Track B; the link itself is Track C. |
| City Comprehensive Plan | `…/GeneralUse/PlanningCompPlan/MapServer` (0 Current Land Use, 1 2020 Land Use, 2–7 districts, 8 Master Plans, 9 three-mile buffer) | Land-use designation, master plan names | City | Restricted | Track B (future land use). |
| EPC Housing / Areas of Change / Priority Development Areas | `services3.arcgis.com/r1Gf4AJYRBIM0N25/…` (Housing_and_Communities_Framework, HLA_AreasOfChange, Priority_Development_Areas, Commercial_Development_Areas) | Master-plan framework | County | Item text: "provided by El Paso County … for informational and planning purposes" (full terms Unverified) | Track B, pending the same county approval. |
| PPACG Planned Developments / New Home Construction | `services1.arcgis.com/0plDVQODvYjBRQXP/…` | Regional pipeline | Region | Disclaimer only (no reuse restriction in the text read). Derived from county assessor data, so its rights inherit the county's. | Evaluate in CS-4. |
| Subdivisions / plats | City LandRecords layer 2 (9,450) | Plat name, reception no., book/page | City-mapped | Restricted | Track B; plus PLATNUM from the assessor file. |
| Building permits | Pikes Peak Regional Building Department (pprbd.org) | — | Region (city + county) | **robots.txt disallows `/Search/`**; no API found | **Track C link-out only.** Census BPS already gives county permit volume. |
| Setbacks / development regulations | City base-zone `Dimensional_Standards` text (above); EPC Land Development Code (link) | — | — | — | Show the City text as published, unparsed; county = link. |

### 3.4 Engineering and infrastructure

| Source | Endpoint | Attributes | Coverage | Rights | Approach |
|---|---|---|---|---|---|
| City stormwater | `…/GeneralUse/PublicWorksStormwater/MapServer`: 1 manholes, 2 inlets, 3 outlets, **4 storm lines** (Type, Material, Size_X/Y, Basin, Installed, Owner), 5 water-quality structures, **6 drainage fee basins** (NAME, FEE), 7 SWENT review areas, 8 GEC inspection areas, 9/10 flood 100/500-yr (FEMA mirror), 11 HUC10, 12 planned infiltration | City; 34,318 storm lines, 48 fee basins | Restricted | Track B, the "Stormwater and drainage" inspection group. The drainage fee basin feeds the feasibility costs. |
| City Public Works Engineering | `…/GeneralUse/PublicWorksEngineering/MapServer`: 0 construction plans index (Project_Title, PLAN_NUM, Sheet, WEB_LINK), 1 survey, 2 survey monuments | 10,595 plan sheets; 436 survey points | Restricted | Track B ("Available surveys and as-builts"). |
| City right-of-way | `…/GeneralUse/RightofWayManagement/MapServer/0` | ROW polygons, Jurisdiction, Owner, Maintenance | 1,217 | Restricted | Track B. |
| City easements | `services1.arcgis.com/V0JDguEsaeBdf94U/.../RPTOS_EASEMENTS/FeatureServer` (catalog hit) | — | Unverified | Restricted (city org) | Investigate in CS-4. |
| City transportation | `…/GeneralUse/Transportation/MapServer` (roads, sidewalks, bike, bus stops and routes, rail, airports) | — | City | Restricted | Track B (access context). |
| EPC Survey Points (section corners) | `…/HubPublic/SurveyPoints/FeatureServer/0` | NAME, ELEVATION, COLLECTMETHOD | 7,175 | Restricted | Track B. NOAA NGS marks are already connected (Open). |
| EPC Sections / Townships | `…/HubPublic/Sections`, `Townships` | PLSS | County | Restricted | Optional; OIT/BLM PLSS is open. |
| Water, sewer, gas, electric lines | Colorado Springs Utilities: no public network service found. The City server's `Utilities` folder holds only geoprocessing tools. | — | — | Not available | Unchanged: the existing `wet-utilities` / `dry-utilities` groups say "owner records and 811". Add the CSU and district names from DOLA districts (Track A). |
| Water and sanitation districts | DOLA All Active Districts (below), EPC `HubPublic/WaterDistricts` (13), `SanitationDistricts` | Who serves the parcel | — | DOLA Open / EPC Restricted | **Track A via DOLA.** |
| Elevation, contours, slope | USGS 3DEP (EPQS, contours: already integrated). **3DEP 1 m DEM available** at the test parcel (`CO_ArapahoRooseveltPikeNF_D23` pub. 2026-03-20; `CO_EasternColorado_2018`). City Terrain service (contours, Slope > 15%, relief) | — | — | 3DEP Open / City Restricted | Already integrated (terrain route). Optionally add a 1 m slope summary from 3DEP (CS-5). |

### 3.5 Environmental and risk

| Source | Endpoint | Coverage | Rights | Approach |
|---|---|---|---|---|
| FEMA NFHL | already integrated (`hazards.fema.gov/…/NFHL/MapServer/28`); timed out during this audit (intermittent; the existing `source_error` path handles it) | National | Open | No change. The City's layers 9/10 mirror it, so FEMA stays authoritative. |
| PPRBD floodplain administration | Regional floodplain manager (LOMRs, local studies) | Region | Link | Track C link. |
| **USFS Wildfire Risk to Communities** | `imagery.geoplatform.gov/iipp/rest/services/Fire_Aviation/USFS_EDW_RMRS_WRC_HousingUnitRisk/ImageServer` (also WildfireHazardPotential, BurnProbability, HousingUnitExposure). Identify **Verified** (value 6000 on the west side; needs a JSON point geometry with wkid 4326) | National | Open (U.S. government-funded; item text) | **Track A.** Parcel-centroid identify plus optional raster tiles. |
| CSFS Colorado Wildfire Risk Assessment (CO-WRA 2022) | `tiledimageservices3.arcgis.com/unh8qj8OkZd7wlfi/…/WildlandUrbanInterfaceRisk_…` (+ WUI, Values at Risk, Surface Fuels) | Statewide | **Display-only**: "provided … to facilitate visualization … in web mapping applications. Data is not to be reproduced and hosted by another entity without prior consent." | **Track A as a map layer only** (tiles from CSFS's service, with attribution and the CSFS agreement link). No stored values. |
| City WUI / Wildfire Mitigation | `…/Wildfire_Mitigation/WUI`, `WildfireMitigation` (169 treatment areas, risk rating key) | City | Restricted | Track B. |
| EPC PPROEM hazards (Tetra Tech) | `…/Public/TetraTechPPROEMHazards/FeatureServer`: WUI, subsidence/sinkholes, rockfall, landslide (904, CGS-sourced with report numbers), FL100/500, debris flow, avalanche | County | Restricted | Track B. |
| City Geologic Hazards | `…/GeneralUse/GeologicHazards/MapServer`: CGS landslide susceptibility, **coal mine subsidence hazard**, hillside, streamside, **dipping bedrock**, **expansive soils** (rating per soil unit), debris flow, faults (several), slopes > 15% | City | Restricted | Track B; high value (expansive soils and dipping bedrock are the main Front Range foundation issues). |
| Colorado Geological Survey | `cgsarcimage.mines.edu/arcgis/rest/services/Hazards/Hazards_Viewer/MapServer` (layer 28 already used) | Statewide | Public state agency (terms Unverified) | **Unverified today** (no response on two attempts). Re-probe in CS-1; if it is reachable, CGS landslide and collapsible-soil layers are the open alternative to the City and County hazard layers. |
| Wetlands, waterways, soils, faults, EPA, undermined, mines, wells | Already integrated | — | Open | No change. Verify El Paso returns during CS-5. |

### 3.6 Market and community

| Source | Endpoint | Rights | Approach |
|---|---|---|---|
| Census ACS, FHFA HPI, BPS, PMMS, HUD FMR | already integrated | Open | No change. |
| EPC Assessor monthly sales | above | Restricted | Track B: real local sales trends (median price per sq ft by month and community area). |
| **DOLA All Active Districts** (via OIT) | `services3.arcgis.com/DgjqnJA1rgO92Soi/arcgis/rest/services/All_Active_DOLA_Districts_-_private_staging_area_view/FeatureServer/0`. Verified at the Peyton parcel: Falcon 49 School District, Woodmen Hills Metropolitan District, Falcon FPD, Pikes Peak Library District, Upper Black Squirrel Creek Groundwater MD, EPC Conservation District. Data edited 2026-11. | Open state data with an "as is" disclaimer; DOLA itself says its boundaries are **not authoritative** | **Track A.** "Taxing and service districts" group, with each district's `lastupdate` and source shown. Metro districts get a flag ("may add a debt mill levy"; link to DOLA and the Treasurer). No tax figure. |
| Schools | NCES EDGE public school points (`nces.ed.gov/opengis/rest/services/K12_School_Locations/…`, latest year to confirm); district from DOLA | Open | Track A: nearest schools and the district. No attendance-zone claim (zones are not published openly). |
| Neighborhoods | City `AdministrationLocal/2 Neighborhoods`, EPC `UnincorporatedTowns`, `IncorporatedCities` | Restricted | Track B; Census places and tracts (Open) in the meantime. |
| Planned infrastructure | City `Capital Projects Spending` (Socrata `9x87-g8nk`, **Public Domain**, updated 2026-11-10; spending, not geometry); PPRTA, PPACG TIP | Open / Unknown | CS-5 optional (Unverified). |
| City open-data portal | `data.coloradosprings.gov` (Tyler/Socrata): 16 assets (budget, checkbook, trails, sidewalks, bike, urban renewal, opportunity zones, airport) | Mixed ("Public Domain" / "See Terms of Use") | Nothing parcel-level; urban renewal areas are a minor optional item. |

### 3.7 Link-outs (Track C: allowed, nothing republished)

| Link | Built from |
|---|---|
| Assessor property record | Already in the OIT `URL` field |
| PPRBD permit search for the address | Plain link to pprbd.org, no query automation |
| EDARP project page | From the County record when approved; otherwise a search-page link |
| El Paso County Clerk & Recorder | Recorded documents |
| Treasurer | Tax bill |
| City UDC text and County Land Development Code | Code text |
| Colorado 811 | Locates |

---

## 4. Coverage and gap analysis

| Vision item | Today | After Track A | After Track B (if approved) | Remains unavailable |
|---|---|---|---|---|
| Parcel boundary and ID | Yes | Yes | Yes | — |
| Situs address | No | **Yes** (state address points) | Yes (assessor LOCATION) | — |
| Owner | No | No | Yes (names only; mailing never shown) | — |
| Legal / subdivision | No | No | Partial (first legal line, plat number, subdivision plat) | Full legal (Clerk & Recorder) |
| Values | No | No | Actual + assessed (weekly) | — |
| Property tax | No | Districts listed, no amount | Estimate needs the tax-area mill levy, which the file does not carry → **labeled range or link to the Treasurer** | Exact bill (Treasurer) |
| Building facts | No | No | Yes (beds, baths, sq ft, year, style, units) + footprint and height (City) | — |
| Sales history | No | No | Last sale (file) + all monthly sales since the first archived month, with qualification | Sales before the archive (deeds at the Clerk) |
| Comparables / valuation | No | No | Yes, after a backtest passes | — |
| Listings | No | No | No | MLS (paid/licensed) |
| Zoning + standards | Likely (unlicensed) | **Withheld + link** (rights guard) | Yes (countywide; City standards text) | — |
| Development applications | No | No | Yes (City + County) | — |
| Permits | No | Link | Link | Permit records (robots) |
| Stormwater / drainage | No | No | Yes (City) | Outside the city: county DPW data not found |
| Water / sewer / dry utilities | Not queried | Serving districts named | Same | Line locations (CSU / 811) |
| ROW / easements | No | No | ROW (City); easements to investigate | Private easements (title) |
| Topography | Yes | Yes | + City slope > 15% | — |
| Surveys | NGS marks | Same | + City monuments, construction-plan index, County section corners | Private surveys |
| Flood | Yes (FEMA) | Yes | + local overlays | — |
| Wildfire | No | **Yes** (USFS WRC + CSFS display) | + City WUI and mitigation, County WUI | — |
| Geologic / geotechnical | Faults, soils, undermined | + CGS if reachable | Expansive soils, dipping bedrock, debris flow, landslide, rockfall, subsidence | Site geotechnical reports |
| Market | Yes | Yes | + local sales trends | — |
| Schools / districts | No | **Yes** | Yes | Attendance zones |

---

## 5. Recommended architecture (reuse, no new services)

1. **A source registry for El Paso** (`app/land-intelligence/elpaso-sources.ts`): one const array like `LAND_OVERLAYS`. Each entry holds the URL, layer, fields, rights id, coverage (`county` | `city`), the date field, and the inspection group it feeds. Both the map layers and the inspection groups are generated from it, so there is no hand-wiring per layer.
2. **Rights:**
   - New `SourceId`s: `elpaso-assessor`, `elpaso-gis`, `cos-gis`, `dola-districts`, `usfs-wrc`, `csfs-cowra`, `nces-schools`, `co-addresses`.
   - The env flags `LAND_ELPASO_DATA_APPROVED` and `LAND_COS_DATA_APPROVED` follow the Boulder pattern: the server withholds data with `rights_pending`, and the `next.config.js` trace gate keeps snapshot files out of builds.
   - A host guard in the shared ArcGIS helpers enforces the same flags for any catalog-discovered URL (fixes 2.4).
3. **The county overlay:** extend `CountyLive` / `applyCountyLive` with `county: "El Paso"`, fed from the local snapshot (not a live query). It fills `owners`, `sales`, `assessedTotal`, `estimatedMarketValue`, `yearBuilt`, `livingAreaSqft`, `buildingCount`, `legalDescription`, `subdivision`, `residentialUnits`, and new `beds` / `baths` / `basementSqft` fields. Each field keeps `valueLabels` and `valueNote` with the file's `LastUpdate`.
4. **A generic county adapter:** factor `boulder-import.mjs` into `county-import/` with per-county parsers (`elpaso.mjs`), so Boulder keeps working (its regression test stays green).
5. **Comparables:** `comps.ts` unchanged. Add an El Paso calibration table set only after its holdout backtest. The method is Boulder's; the published target is the same kind of median-absolute-error report.
6. **UI:** none new.
   - Sections 1–3 and 5–8 already render whatever is filled.
   - New inspection groups appear under the existing disciplines (Hazards; Water and drainage; Access and right-of-way; Survey; Districts).
   - Coverage rows explain the gaps.
   - Mobile behavior is inherited.

---

## 6. County-wide vs city-only

| Factor | El Paso County as a whole | Colorado Springs city limits only |
|---|---|---|
| Parcel identity and geometry | Same (OIT countywide, 277k) | Same source, clipped |
| Assessor data (values, buildings, sales) | One countywide file covering every parcel | The same file, discarding about 40% (Fountain, Monument, Falcon, Black Forest, Security-Widefield, Peyton…) |
| Zoning | **One consolidated layer** across 7 jurisdictions (EPC GIS) | City layer has richer standards text |
| Engineering (stormwater, ROW, monuments, construction plans) | City only. No county equivalent was found. | City |
| Hazards | County Tetra Tech set + City geologic set + statewide | City geologic set |
| Districts, wildfire, schools, addresses | Statewide sources → county for free | Same, clipped |
| Rights work | Two approvals (County, City/CSU) | One approval (City/CSU), but the assessor file is the County's anyway |
| Effort | Same adapter; slightly more QA | Saves little: the clip is extra work, not less |

**Recommendation: integrate countywide.** The richest property data (the assessor file) is countywide and the County's rights are needed in either case. Restricting to the city adds a clip and leaves the fastest-growing areas (Falcon, Peyton, Monument) empty. City-only layers (stormwater, ROW, surveys, UDC standards) show as an inner tier, and outside city limits the group reads "City of Colorado Springs data. This parcel is outside city limits", never "none found".

---

## 7. Normalization, parcel matching and deduplication

- **Join key:** the 10-digit El Paso schedule number. The same parcel, 6418216004, appears in all of these:
  - OIT `parcel_id`;
  - City `PARCEL` / `PAR`;
  - County GIS `PARCEL`;
  - assessor file `PARCEL`;
  - sales sheets `PARCEL`;
  - City Zoning Portal buildings `PARCEL`.

  The existing `propertyId` gives `co:EL-PASO:6418216004`. **Measure the full-file join rate at import** and report unmatched counts (OIT 277,007 vs County GIS 278,440 vs mailing-label parcels 279,012 → expect about 1–2k timing differences such as splits and new plats).
- **Spatial matching** (no parcel number): addresses, districts, zoning, hazards, stormwater, buildings and plans use the existing `spatial-match.ts` on the full-resolution parcel polygon (on-parcel vs nearby). Buildings use the parcel number where present and fall back to spatial.
- **Precedence** (shown with the source on every field):
  1. Assessor file (weekly);
  2. monthly sales sheets;
  3. City/County GIS;
  4. OIT composite (annual).
- **Deduplicating sales:** key = parcel + sale date + price. The same sale appears in the file's `sdate`/`sprice`, a monthly sheet and possibly the reappraisal set. Keep one row and record every source it appeared in.
  - Multi-parcel sales (`nprop > 1`) are kept and flagged, and excluded from comparables.
  - Excel serial dates are converted with the 1900 date system and checked against the month in the file name.
- **Codes:** land-use and improvement codes keep the assessor's own descriptions (`LANDCODEDESCR`, `IMPSTATEDESCR`). `parcelCategory()` maps them through the existing text rules. State improvement codes (e.g. 1212 single-family) map to residential; codes not yet decoded stay "other".
- **Privacy:** `MAILADR`, `MAILCITY`, `MAILSTATE`, `MAILZIPCODE`, `MAILINTLPROBADR` and the City layer's owner `ADDRESS1/2`, `CITY`, `STATE`, `zip` are **dropped at import or never requested**.

  Note: the City layer's `CITY`/`zip` are the *owner's mailing* city, not the situs city. Example: a Peyton parcel shows the owner's mailing city "PEYTON", and a downtown parcel shows an owner's "ENGLEWOOD".

---

## 8. Caching and performance

| Data | Strategy |
|---|---|
| Assessor snapshot | Imported to compact per-parcel JSON, gzipped and sharded by parcel prefix (Boulder pattern). The 20.4 MB zip probably compresses to about 15–25 MB after dropping mailing and unused fields. That is an estimate, to be measured in CS-2. Loaded lazily per shard on the server; LRU in memory. |
| Sales sheets | Merged into the snapshot at import; a month index for trends. |
| Live GIS groups (City, County, state, federal) | Existing `arcgisFeatures` with the full parcel polygon. Per-report in-memory cache (existing `reportCache`), plus in-flight request sharing. 8 s per-source timeout; failure → `source_error`, never "none". Fields are always named (no `outFields=*`). City layers cap at 500–1000 records, so the code requests only geometry inside the parcel plus its buffer. |
| Map layers | Raster export tiles for City and County hazards and engineering (`arcgisExportTiles`, minzoom 13–15); CSFS and USFS as their own tile and image services. No vector download of large layers. |
| Districts / schools | Point query at the parcel centroid; `s-maxage=86400`. |
| Bundle size | Approved counties only (trace gate). Revisit the Firestore option only if Boulder + El Paso together exceed about 100 MB. |

---

## 9. Refresh strategy

| Source | Publisher cadence | Our refresh | How |
|---|---|---|---|
| Assessor parcel file | Weekly | Weekly or on demand | `npm run land:import:elpaso`. Reads the current file name from the assessor page link (no guessing), checks the layout against the 41 expected columns, fails loudly on drift, and stores `LastUpdate`. |
| Assessor sales sheets | Monthly | Monthly | Same script; adds new months, never rewrites old ones. |
| Live GIS layers | Varies (City items 2025; County zoning sources 2025–2026) | Live | Show each record's own date (`SourceDate`, `last_edited_date`, DOLA `lastupdate`) plus `checkedAt`. |
| Statewide / federal | As now | As now | — |

Every El Paso field displays its source and as-of date, matching the existing pattern.

---

## 10. Testing and validation

1. **Parser fixtures** (no network):
   - Assessor row → `ParcelDetail` overlay;
   - sales sheet → `ParcelSale` (Excel serial date, "Arms-Length Sale" → qualified, blank → not stated, `nprop > 1` → multi-parcel);
   - mailing fields absent from output;
   - City base-zone record → zoning standards;
   - DOLA district → district rows;
   - USFS identify → risk class.
2. **Rights tests:**
   - With the flags unset, every El Paso and City field returns `rights_pending` and nothing restricted reaches the client;
   - the catalog host guard blocks `gis.coloradosprings.gov` / `gisservices.elpasoco.com`;
   - the trace gate keeps snapshots out of builds.
3. **Live accuracy checks** against authoritative records. Compare values, beds, baths, sq ft and year built with the assessor's public property record for 15–20 real parcels:
   - downtown commercial;
   - Old Colorado City;
   - Briargate;
   - Banning Lewis Ranch (new build, metro district);
   - Broadmoor (hillside, WUI);
   - Mountain Shadows (WUI);
   - north-central (coal-field subsidence);
   - Security-Widefield;
   - Fountain;
   - Monument;
   - Falcon/Peyton (well and septic, metro district);
   - Black Forest (wildfire);
   - a vacant parcel;
   - a condo;
   - a multi-parcel sale.

   Record the source page date and any mismatch.
4. **Join-rate report:** OIT ↔ assessor ↔ sales (unmatched counts by reason).
5. **Comparables backtest:** holdout on arms-length single-family sales, with a median absolute error report. Not enabled unless it is comparable to Boulder's (11.5%).
6. **Regression:**
   - All 16 `tests/land-intelligence-*` suites;
   - Boulder / Denver / Adams spot parcels unchanged;
   - one parcel each in UT, WA, FL, NC and WI still renders;
   - the 8-section parity test.
7. **Browser pass:** desktop and mobile widths, using the existing headless-Chrome pattern.
8. **No mocks as evidence:** fixtures test parsers only. "Integrated" means a live El Paso parcel returned the record in the browser.

---

## 11. Costs, limitations and risks

| Item | Cost / severity | Mitigation |
|---|---|---|
| Data and API fees | **$0**. Every source listed is free; no keys needed (HUD remains optional). | — |
| **County and City rights** (explicit "all rights reserved"; City adds "publicly displayed"; consent from City **and** Colorado Springs Utilities) | **Blocker for all of Track B in production** | Written requests (drafts on request) to the El Paso County Assessor and BOCC (via the GIS office) and the City GIS office / CSU. Build Track B locally behind the flags meanwhile. If declined, Track B stays local-only and the parcel shows links. |
| Pre-existing discovery exposure (2.4) | High (live today, likely) | CS-0 host guard, before anything else. |
| Assessor file may change name or layout weekly | Medium | Read the link from the page; validate the header against the layout; fail closed. |
| Sales qualification is partial (blank comments) | Medium | Only "Arms-Length Sale" counts; everything else is "not stated". Never present one sale as market value. |
| Tax estimate needs the tax-area mill levy (not in the file) | Medium | Show districts plus a link to the Treasurer; a tax range only if a free official levy-by-tax-area table is confirmed. |
| DOLA boundaries not authoritative (DOLA's own statement) | Low–medium | Label as screening; link to the district. |
| CSFS display-only | Low | Tiles from their service only, with attribution; no values stored. |
| CGS server unreachable today | Low | Treat as optional; existing `source_error`. |
| FEMA intermittently slow | Low | Existing handling. |
| Bundle size | Low–medium | Measure in CS-2; Firestore only if needed. |
| Utilities (CSU lines) not public | Permanent gap | 811 and owner records, as today. |
| Building permits (robots disallow) | Permanent gap unless PPRBD offers data | Link only; optionally ask PPRBD alongside the rights emails. |

---

## 12. Phased checklist

Each phase ends with the usual report (changes, tests with live evidence, blockers, readiness) and waits for approval.

**CS-0: Rights guard and outreach** (complexity S)
- [ ] Host guard in the zoning lookup and county-record discovery for the City and County hosts; the parcel shows "withheld pending rights" plus official links.
- [ ] Correct `coverageProfile` for El Paso (statewide fields are empty there).
- [ ] Draft rights-request emails: County Assessor and BOCC, City GIS and CSU, optionally PPRBD. You send them; answers are recorded in `SOURCE_RIGHTS`.

**CS-1: Track A open enrichments** (M)
- [ ] Situs address from OIT Colorado Public Addresses.
- [ ] "Taxing and service districts" group (DOLA), with a metro-district flag.
- [ ] Wildfire: USFS WRC values at the parcel plus a CSFS CO-WRA display layer.
- [ ] Nearest public schools (NCES) plus the school district.
- [ ] Re-probe CGS; add its open hazard layers if reachable.
- [ ] Link-outs: PPRBD, Clerk & Recorder, Treasurer, City UDC, County LDC, EDARP search.
- [ ] Tests plus a live check on 10 parcels.

**CS-2: El Paso Assessor adapter (gated)** (L)
- [ ] Generalize the Boulder importer; El Paso parser; mailing fields dropped.
- [ ] Sales sheets merged (all published months plus the reappraisal set), deduplicated, qualification labeled.
- [ ] `applyCountyLive` El Paso overlay; new building fields; coverage rows.
- [ ] `LAND_ELPASO_DATA_APPROVED` gate plus trace gate; snapshot size measured.
- [ ] Join-rate report; 20-parcel accuracy check against the assessor's property records.

**CS-3: Comparables and local market (gated)** (M)
- [ ] El Paso comparables calibration; holdout backtest report; enabled only if it passes.
- [ ] Recent-sales map layer and local monthly sales trend from the assessor sheets.

**CS-4: City and County GIS (gated on City/CSU and County approval)** (L)
- [ ] Registry (`elpaso-sources.ts`) generating layers and inspection groups.
- [ ] Zoning: County consolidated (all jurisdictions, source dates) plus City base-zone standards text and City overlays.
- [ ] Planning: City PlanDevTracker and entitlements, County planning projects (EDARP links), comprehensive and master plans, subdivisions.
- [ ] Engineering: stormwater network and drainage fee basins, ROW, survey monuments, construction-plan index, County section corners, easements (if verified).
- [ ] Buildings: footprints, height and stories, lot coverage.
- [ ] Hazards: City geologic set (expansive soils, dipping bedrock, coal subsidence, debris flow, landslide, slopes); County Tetra Tech set; City WUI and mitigation.
- [ ] City-only groups outside the city read "outside City of Colorado Springs coverage".

**CS-5: Validation, regression, docs** (M)
- [ ] Full regression (all suites, other states, Boulder/Denver/Adams).
- [ ] Desktop and mobile browser pass on the parcel test list.
- [ ] Optional: 3DEP 1 m slope summary; City capital projects.
- [ ] Update this document with completed integrations, measured numbers and remaining gaps.

---

## 13. Decisions needed

1. **Approve countywide scope** (recommended), or city-only.
2. **Approve CS-0** (the rights guard for the existing zoning and property-fill discovery). It changes current behavior in Colorado Springs.
3. **Rights outreach:** will you contact the County and the City/CSU, and do you want draft emails?
4. **Track B while rights are pending:** build CS-2 and CS-4 locally behind the flags (as Boulder was), or wait for the answers first?
5. **Which phase to start with.** I recommend CS-0, then CS-1. Both are fully shippable today.

## Sources (all checked 2026-11-28)

- OIT Colorado Public Parcels: <https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/MapServer/0>
- OIT Colorado Public Addresses: <https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Addresses/FeatureServer/0>
- El Paso County Assessor data page: <https://assessor.elpasoco.com/assessordata/>; file layout <https://epc-assets.elpasoco.com/wp-content/uploads/sites/4/Data/EPC-Parcel-Layout.pdf>
- El Paso County general disclaimer and copyright: <https://www.elpasoco.com/general-disclaimer/>
- El Paso County GIS services: <https://gisservices.elpasoco.com/arcgis2/rest/services> (HubPublic, Public); open data hub <https://opendata-elpasoco.hub.arcgis.com>
- City of Colorado Springs GIS services: <https://gis.coloradosprings.gov/arcgis/rest/services> (GeneralUse, Planning, ZoningPortal, Wildfire_Mitigation); item license on "Land Records - SV" and "Planning - Zoning - SV" (ArcGIS Online, org `V0JDguEsaeBdf94U`)
- City open data portal: <https://data.coloradosprings.gov/> (catalog via the Socrata discovery API)
- DOLA districts via OIT: <https://services3.arcgis.com/DgjqnJA1rgO92Soi/arcgis/rest/services/All_Active_DOLA_Districts_-_private_staging_area_view/FeatureServer/0>
- USFS Wildfire Risk to Communities: <https://imagery.geoplatform.gov/iipp/rest/services/Fire_Aviation/>
- CSFS CO-WRA services and terms (ArcGIS Online org `unh8qj8OkZd7wlfi`); Colorado Forest Atlas <https://coloradoforestatlas.org>
- NCES EDGE school locations: <https://nces.ed.gov/opengis/rest/services/K12_School_Locations>
- USGS TNM Access (3DEP 1 m availability): <https://tnmaccess.nationalmap.gov/api/v1/products>
- PPRBD robots.txt: <https://pprbd.org/robots.txt>
- PPACG Parcels (2025) item and disclaimer (ArcGIS Online org `0plDVQODvYjBRQXP`)

---

## 14. Status: CS-0 and CS-1 implemented (2026-11-28)

Approved scope: countywide; CS-0 and CS-1; no restricted data until permission is confirmed. Nothing is committed.

### What was built

| Item | Where | Notes |
|---|---|---|
| Rights guard by host, organisation and path | `app/land-intelligence/source-rights-guard.ts` | Blocks the City and CSU (gis.coloradosprings.gov, AGOL org `V0JDguEsaeBdf94U`), El Paso County (elpasoco.com, org `r1Gf4AJYRBIM0N25`), PPACG parcels (org `0plDVQODvYjBRQXP`, built from county assessor files) and the assessor's record viewer. Lifted only by `LAND_COS_DATA_APPROVED` / `LAND_ELPASO_DATA_APPROVED`. |
| Rights guard by license text (all states) | `restrictiveLicense()` | Catalog items whose own license reserves rights are skipped everywhere. This caught the **City of Fountain** zoning item ("may not be altered or shared publicly"), which the old discovery was displaying. |
| Zoning lookup | `zoning-lookup.ts`, `zoning.ts`, `MapInspection.tsx` | New status `withheld`, with the official planning links. Restricted layers are never queried. Also fixes a discovery false positive: Fountain's "Roadway_Zones" traffic layer was being read as zoning. |
| County parcel record (AI property fill) | `county-record.ts`, `property-fill/route.ts` | Restricted layers are never discovered; AI web values cited from restricted pages are dropped. |
| Coverage correction (all 44 composite counties) | `colorado-coverage-import.mjs` → `colorado-coverage.ts` (`npm run land:co:coverage`) | Measured from the state service. The old Colorado row claimed owner, value and legal "yes" everywhere. Measured gaps: El Paso (0% on every field), value missing in 15 counties, sale price in 22, legal in 7, owner in 3 (El Paso, Summit, Washington). New coverage rows: address, zoning, districts, wildfire. Buildings are "partial" nationwide now (footprints). |
| Site address | `colorado-live.ts` (`coloradoAddressPoints`), `parcel-detail/route.ts` | OIT Colorado Public Addresses inside the parcel, used only when the statewide record has no address; origin and unit count are shown, and so is a failed or empty lookup. |
| Taxing and service districts | `parcel-inspection/open-enrichments.ts` | DOLA (via OIT): 35 type codes named, metro districts flagged, DOLA profile links, labeled as screening. |
| Nearest public schools | same | NCES EDGE 2024–25, nationwide; distance only, never attendance. |
| Wildfire hazard | same + `layers.ts`, `MapKey.tsx` | USFS WHP 2023 class sampled inside the parcel (nationwide). The CSFS CO-WRA WUI-risk tiles are view-only, drawn from CSFS's own cache (z ≤ 16). |
| Building footprints | same | FEMA/ORNL USA Structures (CC BY 4.0), nationwide. Fetched unpaged, because the view hangs on `resultOffset`. |
| Expansive (shrink-swell) soils | same | NRCS SSURGO linear extensibility (NSSH classes), nationwide. This is the open replacement for the City's restricted expansive-soils map. |
| Official record links | `county-links.ts` | Assessor, Treasurer, Clerk and Recorder, PPRBD, EDARP, County and City planning. Links only. |
| Declared-not-connected sources | `pending-sources.ts` | The 8 restricted sources, with their verified fields, join key and excluded mailing fields. `connectableSources()` stays empty until a flag is set. |
| Permission emails (not sent) | `docs/land-intelligence/EL_PASO_PERMISSION_REQUESTS.md` | County (BOCC/Assessor), City, CSU; optional PPRBD. |

### Tests

- 17 Land Intelligence suites, **156 tests, 0 failures**. The new suite is `tests/land-intelligence-colorado-springs.test.cjs` (17 tests).
- `tsc --noEmit`: 0 errors.
- Existing tests changed only where behavior changed on purpose:
  - 13 disciplines;
  - the report-cache mock now answers the new providers;
  - the single-call parcel-detail test now supplies an address.

### Live validation (dev server; 14 El Paso parcels, 7 regression parcels)

| Parcel (schedule no.) | Address source | Districts | Wildfire (USFS) | Shrink-swell | Footprints | Zoning |
|---|---|---|---|---|---|---|
| 6418216004 downtown | address point (2) | D11, DDA, BID, library, SECWCD | non-burnable | low | yes | withheld |
| 4306317002 Peyton | address points (8) | Falcon 49, **Woodmen Hills Metro**, Falcon FPD… | non-burnable | low | yes | withheld |
| 5205307015 Black Forest | address point | Academy 20, Black Forest FPD… | **High, Moderate** | low | yes | withheld |
| 7435303003 Broadmoor | address point | Cheyenne Mtn 12, Broadmoor FPD… | non-burnable | **Moderate (Bresser)** | yes | withheld |
| 7300000342 Mountain Shadows | address point | Manitou 14… | **Very high, High** | Moderate | yes | withheld |
| 7400000336 Old Colorado City (121 ac) | none in parcel | D11… | High, Moderate | **High (Razor)** | yes | withheld |
| 5605330005 Fountain | address point | Fountain 8, Fountain Sanitation… | non-burnable | low | yes | withheld (after fix) |
| 7405336007 Manitou Springs | address point | Manitou 14, Manitou Metro, BID… | non-burnable | Moderate | yes | found, Manitou's own layer (public-courtesy license; open decision) |

Also checked: Briargate, North-central, Security-Widefield, Monument, Banning Lewis Ranch and Falcon. Every El Paso parcel returned details, inspection, districts, schools, wildfire and soils.

**Accuracy against authoritative records:**
- Addresses for 6418216004 (113 E PIKES PEAK AVE) and 4306317065 (7553 JAOUL PT) match the City parcel records read during the audit.
- The Woodmen Hills metro district matches DOLA's own record.
- The wildfire classes match direct USFS `getSamples` calls.
- Parcels with no address point are large tracts (9–1,020 ac); the panel now says so.

**Regression parcels:** Denver, Boulder, Salt Lake City, Seattle, Miami (fl:5737875), Charlotte and Madison all load details and inspections. Every new group answers there too: footprints, schools, wildfire and soils; districts are `outside_coverage` outside Colorado.

### Upstream problems found (not caused by this change)

| Source | Status on 2026-11-28 | Effect |
|---|---|---|
| FEMA NFHL | TLS handshake fails from this machine (`schannel`) | Flood groups show "did not respond" everywhere. Recheck from production. |
| ECMC wells | The `ECMC_Public` folder is gone from gisdnr.state.co.us ("Service not found"; the folder now needs a token) | The wells group and map layer fail statewide. Needs ECMC's new official endpoint (separate task). |
| CGS Hazards_Viewer | Unreachable all day | The abandoned-mine-openings group fails; no open CGS landslide layer could be verified. |
| OIT address points under heavy parallel load | Occasional timeouts (the timeout is now 12 s, and the panel says when it did not respond) | Retry on reopen. |

### Remaining gaps after CS-1

- **Restricted (waiting on permission):** owner, values, building facts (beds, baths, finished area), sales history, comparables, legal, City/County zoning and UDC standards, development applications, stormwater, right-of-way, survey monuments and plans, City geologic hazards.
- **No legal free equivalent exists:** sale prices (Colorado sales sit only with county assessors), beds and baths, permits (PPRBD disallows `/Search/`), listings, utility lines.
- **Verified open candidates for the next phase (need your approval):**
  - **Colorado DWR well permits API** (`dwr.state.co.us/Rest/GET/api/v2/wellpermits`). Needs a `county=` filter. Locations are often only "spotted from quarters" (about 400 m), so they must be labeled. Relevant for the well-and-septic east county.
  - **FEMA National Risk Index**, census tracts.
  - **Census BPS place-level permits**, for Colorado Springs permit volume.
  - **USGS 3DEP 1 m** slope summary.

---

## 15. Restricted data connected for local development only (2026-11-28)

Decision: "Local only". The City and County data is built and switched on in `.env.local` (`LAND_ELPASO_DATA_APPROVED=true`, `LAND_COS_DATA_APPROVED=true`). Production stays off:

- the snapshot folder `data/land-intelligence/elpaso/` is gitignored, so Vercel never receives it;
- `next.config.js` excludes it from every traced route;
- production has no flags set, so the rights guard keeps blocking the City and County services.

Before publishing, written permission is still required (see `EL_PASO_PERMISSION_REQUESTS.md`).

### What a Colorado Springs or El Paso parcel shows now (locally)

| Data | Source | Module |
|---|---|---|
| Owners, actual value, assessed value (non-school/school), zoning code, land use, acreage, legal (first line), plat, school district | El Paso County Assessor weekly parcel file (2026-11-17) | `elpaso-import.mjs` → `elpaso-property.ts` (overlay on `ParcelDetail`) |
| Year built, beds, baths, rooms, finished/basement/building area, style, improvement use, units | Same file | Same |
| Sales history with the assessor's qualification ("Arms-Length Sale" = market; other comments = non-market; blank = not stated) | 37 monthly, three-month and reappraisal workbooks; 32,765 sales | Same |
| Zoning with authority and map date; Colorado Springs base zones with links into the official UDC (allowed uses, parking, design, landscaping, lighting, signs) | County consolidated zoning (7 jurisdictions) + City base zone | `zoning-lookup.ts` (`elPasoZoning`) |
| Storm sewers and drainage fee basin; city right-of-way; survey monuments, construction-plan index, County section corners; City and County geologic hazard maps; City zoning overlays; City and County development applications, entitlements and master plans | City and County GIS, queried live | `parcel-inspection/local-gis.ts` (registry, 6 groups) |

The import runs with `npm run land:elpaso:sync` (it refuses without the flag). It reads the current file names from the assessor page, checks the column layout, and never reads the mailing-address columns.

### Also fixed

- **ECMC oil and gas wells** work again. ECMC withdrew its public map service, so the parcel group now reads ECMC's own daily well download:
  - `npm run land:ecmc:sync` writes `data/land-intelligence/ecmc/wells.json.gz` (124,502 wells, 3.9 MB, public; commit it).
  - The map layer draws Colorado DNR's official well tiles.
  - The dead service was removed from point identify.
- **Mapped acreage:** a parcel with no recorded area gets its area measured from the parcel polygon, labeled as measured.
- **Address:** the assessor's site address, keeping the city and ZIP from the matching state address point.

### Verification (live, dev server)

All 14 El Paso test parcels return assessor data, zoning (13 of 14) and the six local groups. Examples:

| Parcel | Results |
|---|---|
| 5205307015 (Black Forest) | 4 beds, 3 baths, 3,480 sq ft, built 1991, actual value $907,188, RR-5 |
| 7435303003 (Broadmoor) | 5 beds, 3.5 baths, R-E with the Hillside overlay, City geologic hazard |
| 6320100004 (north-central) | 12 storm pipes, 30 hazard records, 9 overlays (USAFA, Hillside), 7 development records |

- **Weld wells:** a Weld County parcel returns 36 ECMC wells with ECMC record links.
- **Regression parcels** (Denver, Boulder, Salt Lake City, Seattle, Charlotte, Madison) are unchanged, and no El Paso groups appear outside the county.
- **Tests:** 18 Land Intelligence suites, 161 tests, 0 failures; `tsc` reports 0 errors.

### Known source gaps

- **Monument (parcel 7114300006):** the County consolidated layer has no polygon here, so zoning reads "none". The assessor's zoning code (`P`) still shows in the property overview.
- **Missing building facts on some parcels:** many commercial and land parcels have no beds, baths or year built in the assessor file; it publishes those only for residential improvements.
- **Sale prices:** the parcel file's own last sale usually has no price. Prices come from the sales workbooks, which cover the recent months and the reappraisal period, not full history.
- **Upstream outages (unchanged):** FEMA (TLS from this machine) and CGS (unreachable).
- **Not built yet:** El Paso comparables. The data now supports them (arms-length sales with building area); building them needs the per-county calibration and backtest.
