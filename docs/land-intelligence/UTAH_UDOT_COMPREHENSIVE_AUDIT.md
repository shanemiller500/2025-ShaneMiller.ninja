# Utah and UDOT comprehensive data audit

**Audit only.** This audit changed no code. It made no SQL writes, imports or Firebase changes, and sent no messages. Date: 2026-12-05. Labels are the same as in [TEXAS_STATEWIDE_DATA_AUDIT.md](TEXAS_STATEWIDE_DATA_AUDIT.md): **Verified**, **Source-stated**, **Estimate** and **To verify**.

## 1. Bottom line

1. **Utah is already live in the app, but it uses a thin slice of what is free.**
   - The parcel source reads the UGRC statewide layer: 1,602,275 parcels (Verified). It shows ID, address, `OWN_TYPE` and the county link.
   - `parcel-classify.ts` reads only `PROP_CLASS` from the county **LIR** (Land Information Record) layers.
   - Those same LIR layers are **CC BY 4.0** (Verified, UGRC item licence). They carry market value, land value, acres, year built, effective year built, building sq ft, floors, construction material, property type, tax district, subdivision, primary-residence flag and house count, all ignored today.
   - The coverage panel says Utah value, tax and legal are "Not published statewide" (`inspection-sections.ts:107`). **That is wrong for value and tax district**: they are published in 29 county LIR layers.
2. **`OWN_TYPE` is not an owner name.** It is a generalised class: Private 1,565,165; Federal 25,345; State 10,270; Tribal 1,471; null 13; blank 11 (Verified).
   - The statewide layer leaves out owner names on purpose. A 2008 state bill excluded "attributes that the counties rely on for data sales" (Source-stated, UGRC metadata).
   - Owner names exist only in **county** services. Four were found (Salt Lake, Utah, Weber, Tooele); their terms are unconfirmed.
3. **UDOT publishes a very large free engineering estate and the app uses none of it.**
   - `maps.udot.utah.gov/central`: 160 services, 1,281 layers.
   - `roads.udot.utah.gov` LRS: about 60 event layers.
   - UPLAN hub: 92 datasets.
   - Highlights:
     - 4,439 bridges with condition ratings
     - 120,377 culverts and storm drains with material, size and condition
     - 33,847 crashes in 2025, with every year from 2018
     - AADT 1981–2024 on 4,574 segments
     - 3,219 STIP projects with funding
     - 57,389 right-of-way parcels
     - lanes, shoulders, access category, speed limits, pavement and signals
4. **Sale prices: Utah is non-disclosure in practice.** The repo already says so. Never show LIR market value as a price.
5. **Open SGID** (public PostGIS at `opensgid.agrc.utah.gov:5432`, with publicly published read-only credentials) answers TCP from here (Verified 2026-12-05). No connection or query was made.
   - It is a read-only mirror of the 26 SGID categories, and the source for statewide water rights, land ownership and more.
   - The app does not need it for per-parcel queries, because UGRC FeatureServers already answer those. It is a T3 option for bulk joins.

## 2. Existing app: Utah fetched, displayed, missing (verified in code)

| Item | Where | Status |
|---|---|---|
| UGRC statewide parcels (`OBJECTID, PARCEL_ID, PARCEL_ADD, PARCEL_CITY, OWN_TYPE, ParcelsCur, County, CoParcel_URL`) | `parcel-sources.ts:30,240` | **Integrated and displayed.** `acres: null`, no zoning, no land use. |
| `RECORDER` field | `parcel-detail.ts:84` | **Fetched, not displayed.** No `ut` branch reads it; `normalizeParcelDetail` has branches for co, wa, fl, nc and wi only. |
| `PARCEL_ZIP`, `ACCOUNT_NUM`, `ParcelNotes` | statewide layer | **Available, not fetched** |
| LIR `PROP_CLASS` | `parcel-classify.ts:14-61` | **Partial.** Used for classification only. |
| LIR values, acres, buildings, tax district, subdivision | 29 `Parcels_<County>_LIR` layers | **Available, not fetched** |
| Parcel value layer | `layers.ts:34` scope "CO, WA, FL, NC, WI" | **Missing UT**, although LIR has `TOTAL_MKT_VALUE` and `PARCEL_ACRES` |
| Coverage text | `inspection-sections.ts:107` | **Inaccurate:** value and tax "no" |
| Roads layer and road inspection | `layers.ts:20`, `road-segment.ts:4` | CDOT only. **UDOT missing.** |
| Wells | `layers.ts:45` | CO only. **DOGM missing (to verify endpoint).** |
| Community safety | `community-safety.ts`, `CommunitySafetyFilters.tsx` | Utah BCI and SLC links present |
| `ROUGH` box | `view-state.ts:15` | UT present |
| `site-locate.ts` STATES | `site-locate.ts:9` | **UT (49) missing** |
| Federal groups gated to Louisiana | `parcel-inspection/route.ts:263` | Critical habitat, WBD, NRI, NFIP, levees, rail, CIMC and opportunity zones apply to Utah too |

## 3. Utah 29-county parcel and ownership matrix

**Columns:**
- **UGRC parcels:** the statewide layer.
- **Cur:** `ParcelsCur`.
- **Addr %:** `PARCEL_ADD` filled.
- **Link %:** `CoParcel_URL` filled.
- **LIR:** records in `Parcels_<County>_LIR`. This can exceed the parcel count because of condominium and multi-serial records.
- **As-of:** the LIR `CURRENT_ASOF`.
- **Mkt %, Land %, Year %, SqFt %, Class %, TaxDist %:** the share of LIR records with that field filled.

All Verified 2026-12-05 by ArcGIS `outStatistics`; no records were downloaded.

| County | UGRC parcels | Cur | Addr % | Link % | LIR | As-of | Mkt % | Land % | Year % | SqFt % | Class % | TaxDist % | Owner names |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Beaver | 9,103 | 2026-06-04 | 35 | 100 | 11,406 | 2025-10-23 | 94 | 93 | 51 | 51 | 96 | 96 | Not found in this audit — ask county assessor |
| BoxElder | 53,461 | 2026-09-23 | 47 | 100 | 46,730 | 2020-07-17 | 95 | 94 | 35 | 35 | 85 | 0 | Not found in this audit — ask county assessor |
| Cache | 60,651 | 2026-11-24 | 76 | 100 | 76,763 | 2026-10-13 | 92 | 91 | 76 | 76 | 98 | 98 | Host unreachable — research |
| Carbon | 23,810 | 2026-10-19 | 53 | 100 | 26,736 | 2025-11-26 | 43 | 43 | 28 | 28 | 99 | 59 | Not found in this audit — ask county assessor |
| Daggett | 3,324 | 2025-07-17 | 69 | 100 | 5,217 | 2024-07-17 | 92 | 88 | 61 | 61 | 96 | 96 | Not found in this audit — ask county assessor |
| Davis | 128,631 | 2026-11-19 | 91 | 100 | 152,563 | 2025-11-26 | 53 | 58 | 85 | 53 | 58 | 0 | Host unreachable — research |
| Duchesne | 32,354 | 2026-09-21 | 30 | 100 | 46,443 | 2025-10-23 | 97 | 96 | 53 | 53 | 99 | 99 | Not found in this audit — ask county assessor |
| Emery | 14,110 | 2026-06-11 | 36 | 100 | 18,691 | 2024-07-17 | 80 | 80 | 51 | 51 | 98 | 98 | Not found in this audit — ask county assessor |
| Garfield | 17,185 | 2026-09-16 | 49 | 100 | 17,861 | 2025-10-23 | 60 | 59 | 24 | 24 | 62 | 62 | Not found in this audit — ask county assessor |
| Grand | 7,879 | 2026-07-09 | 76 | 100 | 12,029 | 2025-10-23 | 96 | 96 | 70 | 70 | 99 | 99 | Not found in this audit — ask county assessor |
| Iron | 58,976 | 2026-08-31 | 49 | 100 | 68,965 | 2024-07-18 | 88 | 88 | 48 | 48 | 95 | 95 | Not found in this audit — ask county assessor |
| Juab | 16,208 | 2026-08-04 | 26 | 100 | 15,259 | 2025-11-26 | 65 | 65 | 0 | 24 | 65 | 65 | Not found in this audit — ask county assessor |
| Kane | 21,773 | 2026-09-21 | 45 | 100 | 29,136 | 2026-10-13 | 94 | 93 | 52 | 52 | 95 | 95 | Not found in this audit — ask county assessor |
| Millard | 17,670 | 2025-12-17 | 29 | 100 | 27,255 | 2025-10-23 | 95 | 95 | 58 | 58 | 100 | 100 | Not found in this audit — ask county assessor |
| Morgan | 8,694 | 2026-11-19 | 63 | 100 | 14,072 | 2026-10-05 | 92 | 92 | 74 | 74 | 98 | 98 | Not found in this audit — ask county assessor |
| Piute | 2,939 | 2026-10-16 | 39 | 100 | 4,851 | 2026-10-13 | 95 | 95 | 63 | 63 | 99 | 99 | Not found in this audit — ask county assessor |
| Rich | 11,809 | 2026-09-23 | 48 | 100 | 18,027 | 2026-10-13 | 91 | 0 | 51 | 49 | 97 | 97 | Not found in this audit — ask county assessor |
| SaltLake | 399,067 | 2026-11-25 | 99 | 100 | 399,032 | 2026-09-29 | 99 | 99 | 88 | 88 | 99 | 99 | County service (own_name) — terms to confirm |
| SanJuan | 8,711 | 2025-07-28 | 37 | 100 | 9,401 | 2024-07-23 | 82 | 82 | 28 | 30 | 83 | 83 | Not found in this audit — ask county assessor |
| Sanpete | 12,064 | 2015-10-19 | 5 | 0 | 12,976 | 2025-10-23 | 26 | 26 | 14 | 14 | 26 | 26 | Not found in this audit — ask county assessor |
| Sevier | 19,701 | 2026-08-24 | 53 | 100 | 31,819 | 2025-10-23 | 99 | 98 | 70 | 70 | 99 | 99 | Not found in this audit — ask county assessor |
| Summit | 43,908 | 2026-07-08 | 82 | 100 | 37,294 | 2025-11-26 | 90 | 63 | 56 | 0 | 90 | 90 | Host unreachable — research |
| Tooele | 36,839 | 2026-11-16 | 78 | 100 | 45,656 | 2025-10-23 | 96 | 96 | 78 | 78 | 96 | 96 | County service (PrimaryOwnerName) — terms to confirm |
| Uintah | 24,025 | 2026-08-24 | 96 | 100 | 24,059 | 2025-10-23 | 90 | 88 | 50 | 50 | 90 | 90 | Not found in this audit — ask county assessor |
| Utah | 286,277 | 2026-12-01 | 81 | 100 | 289,858 | 2026-09-30 | 79 | 79 | 70 | 70 | 91 | 91 | County service (OWNER_NAME) — county metadata: no constraints (to confirm) |
| Wasatch | 32,248 | 2026-05-19 | 78 | 100 | 31,843 | 2024-10-31 | 87 | 80 | 53 | 57 | 93 | 93 | Not found in this audit — ask county assessor |
| Washington | 131,295 | 2026-12-01 | 77 | 100 | 137,523 | 2026-09-30 | 90 | 90 | 73 | 73 | 90 | 90 | Host unreachable — research |
| Wayne | 3,711 | 2026-10-20 | 51 | 100 | 6,746 | 2025-10-23 | 97 | 97 | 75 | 75 | 98 | 98 | Not found in this audit — ask county assessor |
| Weber | 115,852 | 2026-11-19 | 84 | 100 | 153,163 | 2026-09-29 | 92 | 86 | 60 | 60 | 98 | 98 | County service (NAME_ONE) — terms to confirm |

**Totals:** 1,602,275 statewide parcels; 1,771,374 LIR records.

**Freshness flags:**
- **Sanpete** statewide boundaries are dated **2015-10-19** and have no county links.
- **Box Elder LIR** is dated **2020-07-17**.
- Daggett, San Juan and Millard boundaries are from 2025. Davis LIR is from 2025-11.

**Field gaps:**
- Davis and Box Elder have 0% tax district.
- Juab has 0% year built.
- Rich has 0% land value.
- Summit has 0% building sq ft.

### Owner-name services found (schema checked only; no names read or stored)

| County | Service | Owner fields | Terms |
|---|---|---|---|
| Salt Lake | `apps.saltlakecounty.gov/arcgis/rest/services/Assessor/Parcel_Viewer_external/MapServer/5` (+ `ParcelsPrelim/0`, `TaxDistricts`) | `own_name`, `multi_names`, `own_addr…` | The county site has a general disclaimer only; licence **not found**. The assessor publishes a shapefile download with its own disclaimer (**to verify**). |
| Utah | `maps.utahcounty.gov/arcgis/rest/services/Assessor/TaxParcelAll_NoLabel/MapServer/0` (92 fields); DigiPlat TaxParcel (151 fields); `CommercialAppraiser/10`; `Sketches_BuildingSummary`; `MayTaxSale` | `OWNER_NAME`, `CARE_NAME`, `OWN_*` address | "No constraints… attribute to Utah County GIS" per a **secondary** library guide (**to verify** on is.utahcounty.gov/gis/downloads) |
| Weber | `maps.webercountyutah.gov/arcgis/rest/services/assessor/Assessed_Values_Map_2026/MapServer/0`; `appraisal_comparables/7`; `LEA_Layers` (zoning) | `NAME_ONE` | Not found |
| Tooele | `tcgisws.tooeleco.gov/server/rest/services/Parcels/MapServer/0-6`; `Property_Values_Map_Public/3`; `TylerASR_Parcels/0`; `LandOwnership/0`; `TaxDistricts` | `PrimaryOwnerName`, `AllOwners`, `MailToName` | Not found |
| Davis, Cache, Summit, Washington | County GIS hosts did not resolve or reset the connection from here | — | T1 research |
| Other 21 counties | None found in this audit | — | Link out to the county recorder (the `CoParcel_URL` already does this) |

**Ownership rules (from the brief, made concrete):**
1. Show `OWN_TYPE` as "Ownership class (UGRC)", never as "Owner".
2. Show an owner name **only** from that parcel's own county record, matched by `PARCEL_ID`/`SERIAL_NUM`, and only once the county's terms are recorded in `SOURCE_RIGHTS`.
3. **Never** guess or carry an owner over from neighbouring parcels, the same street or a similar address.
4. Never display or store owner **mailing** addresses (`own_addr`, `MailToName`, `OWN_*`). Never index owner names for search.
5. Utah GRAMA §63G-2-303 lets at-risk government employees (peace officers, justices and others) have their home and situs address and parcel classified private. Utah County's form lists `parcel_id` as private. A missing record must therefore read "not published by the county", with no attempt to fill it.

## 4. Complete UDOT inventory

**Classification key:**
- **INT+D:** integrated and displayed.
- **INT-ND:** integrated, not displayed.
- **PART:** partial.
- **AVAIL:** available but missing.
- **RESTR:** restricted.
- **DUP:** duplicate of another source.

Counts are Verified unless marked.

### 4a. maps.udot.utah.gov/central (160 services, 1,281 layers)

| Dataset | Endpoint (service) | Count | Key fields | Class |
|---|---|---|---|---|
| Bridges (open data) | `UDOTBridgesOpenData/0` | 4,439 | deck, superstructure, substructure and culvert ratings, `SUFFICIENCY_RATING`, PHI, BHI, ADT, vertical clearance, inspection date, owner, year built | **AVAIL** (T2 priority) |
| Structures (open data) | `UDOT_Structures_Open_Data/10` | 4,439 | same structures | **DUP** of the above |
| Crash locations 2018–2025 | `Crash_Locations` (layer per year) | 2025: 33,847 | severity, manner, light, weather, road and person-level flags | **AVAIL**. FARS (fatal only) is already **INT+D** nationally. Do not show person-level fields. |
| Speed limits | `UDOT_Speed_Limits` | 1,484 | posted speed | **AVAIL** |
| STIP projects | `Stip_Projects` | 3,219 | `PROJECT_VALUE`, federal and state dollars, dates, `PUB_CTC_*` | **AVAIL**. Drop the `PUB_CTC_*` contact fields. |
| TIGS project lines | `TIGS` | 6,329 | projects | **AVAIL** |
| ROW parcel update | `ROW/UDOT_Parcel_Update` | 57,389 | parcel geometry, acquisition, `ORIGINAL_OWNER`, prices, `CONTACT_EMAIL` | **RESTR (fields)**: show only "UDOT right-of-way parcel" geometry and status. Owner, price and contact fields stay excluded. |
| Pavement condition (OCI) 2012–2018 | `Pavement_Condition_Data` | 2018: 1,300 segments | OCI, IRI | **AVAIL** (dated) |
| Historical pavement properties | `Historical_Pavement_Properties` | — | thickness, base | **AVAIL** |
| Mandli asset inventory 2017 and 2019 | `Asset_Data_2019`, `Asset_Data_2017` | — | barriers, lanes, signs, shoulders, intersections, driveways, medians, cattle guards, rumble strips, roadway utilities, billboards | **AVAIL** (T3) |
| Sight distance, at-grade intersection safety (predicted crashes), design exceptions | `SightDistance`, `AT_Intersection_Safety_Data`, `Design_Exceptions` | — | — | **AVAIL** (T3) |
| Rail grade separations | `Grade_Separation_Points` | — | — | **AVAIL**. Overlaps NTAD crossings (**DUP** partly). |
| Sidewalk inventory | `Sidewalk_Inventory` | Count query timed out | — | **AVAIL** (to verify) |
| Skid number, route elevations, avalanche paths, express lanes, ramp meters, RSUs, TEOs and studies | various | — | — | **AVAIL** (T3) |
| About 100 road-safety-audit services | various | — | — | **AVAIL**, low priority |
| Liquor-licence heat map, DUI citations | — | — | — | **Excluded** (irrelevant or sensitive) |
| Special event permits | — | — | applicant contacts | **RESTR**. Exclude. |

### 4b. roads.udot.utah.gov/server: LRS (22 services)

`LrsEnabled/Read_Only_LRS_Network_Service/FeatureServer` has about 60 event layers, all **AVAIL**:
- **Traffic:** Traffic Segments (AADT, single-unit and combination trucks), Future AADT, Future Facility, Unified Plan lines and points (cost, phase), EPM project geometry, crashes
- **Cross-section:** total, through, turn and peak lanes; lane width; shoulders; median; HOV
- **Pavement:** surface type, pavement samples (thickness, base), pavement treatment history
- **Alignment and access:** widening (obstacle and potential), ownership, access category, access control, curve classification, grade, percent sight distance, section control (signals)
- **Networks:** NHFN, National Truck Network, STRAHNET, NHS
- **Other:** speed limit, structure type, bridge point locations, functional class, road funding classification, toll, unbuilt, municipalities, county code, UDOT routes, HPMS sample sections

Public MapServers: `Highway_Feature_Inventory`, `ROW_Access_Categories`, `ROW_Access_Control`, mile-point measures, `Freeway_Exits`, `Federal_Aid_Mile_Point_Measures`.

**Recommended first use:** a "Road frontage" inspection group that is the Utah twin of `road-segment.ts` (CDOT). It would cover AADT, truck share, lanes, speed, access category, functional class, surface and the nearest bridge.

### 4c. UPLAN hub (data-uplan.opendata.arcgis.com; 92 datasets)

The licence text reads: *"for informational purposes and must be field verified"*. That is a disclaimer, not a prohibition. It permits display, with the disclaimer kept (**to verify** against the UDOT Data Portal terms page).

| Dataset | Count | Class |
|---|---|---|
| AADT 2024 unrounded (`AADT2024_Unrounded/FeatureServer/3`): AADT 1981–2024, SUTRK and CUTRK 2018–2024 | 4,574 | **AVAIL**. Best traffic history. Overlaps LRS Traffic Segments (**DUP**: pick one). |
| HDR Comprehensive Culverts and Storm Drains | **120,377** | **AVAIL**. Material, diameter, condition, corrosion. T2 drainage. |
| Culverts | 48,009 | **DUP** (subset; prefer the HDR set) |
| UDOT Structures (open data) | 3,105 | **DUP** (older; prefer the 4,439 set) |
| Functional class | 4,739 | **AVAIL** |
| Lanes | 20,621 | **AVAIL** (also in LRS) |
| Statewide traffic signals (`/1`) | 2,376 | **AVAIL** |
| All projects (`/1`) | 20,221 | **AVAIL** |
| UDOT routes (ALRS) | 3,695 | **AVAIL** |
| Scenic byways | 53 | **AVAIL** |
| Right-of-way parcels by region (layers 0–4) | — | **RESTR (fields)**, as in 4a |
| ADA ramps | — | **RESTR**: secured service, do not access |
| Permits, Utah Trail Network, broadband, maintenance stations, signs, barriers, billboards | — | **AVAIL** (T3) |

**Current UDOT integration: none.** Nothing is INT+D, INT-ND or PART; everything is AVAIL, DUP or RESTR.

## 5. SGID (UGRC), Open SGID and water rights

The SGID category index (`gis.utah.gov/products/sgid/`) lists **26 category pages** on 2026-12-05 (the brief cites 27):
- address, aerial photography, base maps, bioscience, boundaries, cadastre
- climate, demographic, economy, elevation, energy, environment
- farming, geoscience, health, history, indices, location
- planning, political, recreation, society, topo, transportation
- utilities, water

**High-value UGRC services verified on `services1.arcgis.com/99lidPhWCzftIe9K` (907 services):**
- `Parcels_<County>` and `Parcels_<County>_LIR` for all 29 counties
- tax areas and tax entities (2018–2024, `economy_tax_entities_2025`), `SalesTaxAreas`, `TransitSpecialTaxAreas`
- Geology: `QuaternaryFaults`, `LiquefactionPotential` (122 polygons, `PCODE`), Wasatch-front liquefaction, `ShallowGroundWater` (180 polygons, `DEPTH`)
- Landslides: `LandslideInventoryPolygons` (2,381, with movement type, activity and confidence), `LandslideCompilation*`
- `EarthquakeEpicenters` (1850–2016)
- Mines and energy: `CoalMines_UGS`, `PermittedUraniumMines`, `Minerals`, `UICWell`, energy and mineral project points and lines
- Water: `WaterRelatedLandUse`, `SpringsNHDHighRes`, `Utah_Floodplains_2017`, Great Salt Lake flooding layers
- `Soils` / `Utah_Soils`
- Mineral ownership: `SITLA_MineralOwner_PLSSEditTracking`, `BLM_MineralOwner_PLSSEditTracking`
- Buildings: `Buildings`, `StateFacilityBuildingFootprints`
- Schools: `Schools_PreKto12`, `Schools_HigherEducation`
- Broadband layers
- `planning_generalized_zoning`: listed, layer type not resolved (to verify)

**Water rights:**
- The Division of Water Rights publishes points of diversion daily as a hosted feature layer and through Open SGID (Source-stated, waterrights.utah.gov/gisinfo).
- `maps.waterrights.utah.gov/arcgis/rest/services` returned non-JSON from here (to verify).
- UDOT's `ROW/Water_Rights` MapServer is **derived** (located from the nearest UDOT parcel). Do not use it as the source of record.

**Land ownership:** state trust land (SITLA) and federal ownership are already covered by BLM SMA in the app (`land-status`). UGRC's statewide land ownership layer is in Open SGID cadastre (to verify the hosted endpoint).

**Oil and gas:** Utah DOGM wells. Endpoint **to verify**; `UICWell` covers underground injection.

**Licence:** UGRC data carries **CC BY 4.0** on the LIR items (Verified). Its licence page says republished UGRC data must carry the State of Utah disclaimer unmodified and hold the state harmless.

## 6. Utah open questions

1. Expand the Utah parcel record to the CC BY 4.0 LIR fields? This is low effort and low risk. **Recommended for T1.**
2. Show county owner names for Salt Lake, Utah, Weber and Tooele once their terms are recorded? **User decision**, with permission requests drafted in the implementation plan.
3. UDOT: adopt UPLAN and `maps.udot` open layers with the field-verify disclaimer? **User decision.**
