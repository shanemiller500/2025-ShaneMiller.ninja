# Texas and Utah source inventory

**Audit only.** Date: 2026-12-05. This file holds one row per dataset with the §13 verification fields. Labels:
- **V:** Verified live on 2026-12-05.
- **S:** Source-stated.
- **TV:** To verify.

**Shared facts, unless a row says otherwise:**
- **Auth and cost:** every source is anonymous and $0.
- **Method:**
  - **Live** means an ArcGIS REST query per viewport or per parcel, as the app does today.
  - **Build** means a one-time download plus a county-sharded snapshot.
  - **Link** means a link-out only.

**Rights columns:**
- **Store:** may we keep a copy.
- **Comm:** commercial use permitted.
- **Attr:** attribution required.
- **Auto:** automated access permitted.

**Rights values:**
- ✅ allowed or stated.
- ⚠️ no stated licence (public record; label it as such).
- ❌ prohibited without consent.
- ? not found.

## A. Texas: parcels and property

| ID | Dataset | Publisher | Endpoint | Count | CRS | Freshness | Auth / limits | Store | Comm | Attr | Auto | Method | In app |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| tx-stratmap | StratMap Land Parcels 2026 | TxGIO | `data.geographic.texas.gov/1d33dafb-6e9c-40ac-887d-f4577909ed9b/resources/stratmap26-landparcels_<fips>_lp.zip` (253 zips) + statewide GDB | 14,279,874 V | County zips: TV (`.prj`); service 3857 | Annual (acquired 2026-09-25) | None; HTTP range supported V | ✅ CC0 V | ✅ | Not required (credit TxGIO) | ✅ | Build | No |
| tx-stratmap-svc | StratMap parcel MapServer + WMS | TxGIO | `feature.geographic.texas.gov/arcgis/rest/services/Parcels/stratmap_land_parcels_48_most_recent/MapServer` | — | 3857 V | Follows release | **Query and identify disabled** V; export works | n/a | ✅ CC0 | — | ✅ | Live raster tiles only | No |
| tx-addr | Address Points | TxGIO | DataHub `117cf9e1-3b1e-48f2-97a3-47020d871035` | TV | TV | 2019-08 V | None | ✅ CC0 V | ✅ | — | ✅ | Build | No |
| tx-bldg | Building footprints | TxGIO | `feature.geographic.texas.gov` `Buidlings/TxGIO_Building_Footprints`, `FDST/BuildingFootprints` | TV | TV | TV | None | ? | ? | ? | ? | Live | No (FEMA USA Structures is live nationally) |
| tx-collin-cad | Collin CAD appraisal 2025 | Collin CAD via data.texas.gov | Socrata `vffy-snc6` (+ `nne4-8riu`, `pvdc-9ym5`, `t37e-qpsx`, 2020–2022) | 479,423 rows × 105 V | none (attributes) | Updated 2026-12-01 V | Socrata (app token optional) | ⚠️ licence null V | ⚠️ | ⚠️ | ✅ API | Live (SoQL by prop_id) | No |
| tx-collin-permits | Collin CAD building permits | Collin CAD | Socrata `82ee-gbj5` | 118,479 V | none | Daily V | Socrata | ⚠️ | ⚠️ | ⚠️ | ✅ | Live | No |
| tx-cad-metros | HCAD, DCAD, TAD, BCAD, TCAD, EPCAD, Denton, Fort Bend, Williamson, Montgomery, Hays | Each CAD | TV | — | — | — | — | ? | ? | ? | ? | TV (T1 research) | No |

## B. Texas: oil, gas, pipelines (RRC)

| ID | Dataset | Endpoint | Count | CRS | Freshness | Limits | Store | Comm | Attr | Auto | Method | In app |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| tx-rrc-wells | Well locations | `gis.rrc.texas.gov/server/rest/services/rrc_public/RRC_Public_Viewer_Srvs/MapServer/1` | 1,398,631 V | WGS84 service; NAD27 + NAD83 fields V | Twice weekly S | maxRecordCount 1000, minScale 1:100k V | ✅ "free of charge" S | ✅ S (public record) | RRC credit | ✅ | Live (zoom 12+) + Build for counts | No |
| tx-rrc-inj | Injection and disposal | `…/MapServer/4` | 46,895 V | WGS84 | S | 1000 | ✅ | ✅ | ✅ | ✅ | Live | No |
| tx-rrc-pipe | Pipelines | `…/MapServer/13`, `/14` | 487,536 + 52,948 V | WGS84 | S | 1000 | ✅ | ✅ | ✅ | ✅ | Live; **approximate** | No |
| tx-rrc-survey | Survey abstracts | `…/MapServer/24` | 311,196 V | WGS84 | S | 1000 | ✅ | ✅ | ✅ | ✅ | Live | No |
| tx-rrc-cleanup | Operator Cleanup / Voluntary Cleanup / Brownfield | same service | 3,432 / 186 / 42 V | WGS84 | S | 1000 | ✅ | ✅ | ✅ | ✅ | Live | No |
| tx-rrc-bulk | Permits (nightly), wellbore (weekly), production (monthly), P-5 | rrc.texas.gov data-sets page | — | lat/long | S | Download | ✅ S | ✅ | ✅ | ✅ | Build (T3) | No |
| tx-rrc-hosted | Hosted and SB3 folders | `…/rest/services/Hosted`, SB3 | — | — | — | **Token required** | ❌ | — | — | ❌ | **Do not access** | No |

## C. Texas: water and environment

| ID | Dataset | Endpoint | Count | Freshness | Rights | Method | In app |
|---|---|---|---|---|---|---|---|
| tx-twdb-gwdb | TWDB Groundwater Database | `services.twdb.texas.gov/arcgis/rest/services/Public/TWDB_Groundwater_database` | 143,367 V | TV | ? (state agency; TV) | Live | No |
| tx-twdb-sdr | Submitted Driller's Reports | `…/Public/WellReports` | 716,136 V | TV | ? (contains owner and driller names; show location and depth only) | Live | No |
| tx-twdb-plug | Plugging reports | `…/Public/PluggingReports` | 251,535 V | TV | ? | Live | No |
| tx-twdb-gcd | Groundwater conservation districts | `…/Base/GroundWaterConservationDistricts` | 101 V | TV | ? | Live | No |
| tx-twdb-pws | Public water service areas | `…/PWS/Public_Water_Service_Areas` | 4,621 V | TV | ? | Live | No |
| tx-puc-ccn | PUC water CCNs | `…/PWS/Public_Utility_Commission_CCN_Water` | 3,844 V | TV | ? | Live | No |
| tx-tceq-districts | TCEQ water districts (MUD, WCID and others) | data.texas.gov `hr84-s96f` | 3,141 V | TV | ⚠️ | Live | No |
| tx-tceq-gis | TCEQ Public GIS (Regions, outfalls, Brownfields, water rights, Edwards Aquifer) | `gisweb.tceq.texas.gov/arcgis/rest/services/Public/...` | **Unreachable** | — | ? | TV | No |
| tx-glo | GLO Land and Lease (PSF land, leases), weekly | glo.texas.gov GIS Maps and Data | — | Weekly S | ? (`gis.glo.texas.gov` returned an access gateway page) | TV | No |
| tx-geology | Geologic Database of Texas 1:250k | TxGIO | — | — | ? | Live | No |

## D. Texas: transportation

| ID | Dataset | Endpoint | Count | Rights | Method | In app |
|---|---|---|---|---|---|---|
| tx-txdot-hub | 241 TxDOT open-data datasets: AADT, truck AADT, congestion, roadway inventory (2012–current), lanes, widths, surface, speed, functional class, NHS, freight, control sections, reference markers, bridges (SNBI), vertical clearance, projects, ROW proposed parcels and access control, rail, airports, seaports, toll, hazmat, energy corridors, nonattainment, bike, truck parking, border crossings, cemeteries, boundaries, streams, alt-fuel; LRBM MapServer | `gis-txdot.opendata.arcgis.com/data.json`; services org `KTcxiTD9dsQw4r7Z`; `maps.dot.state.tx.us` | 241 V | ❌ **233 datasets**: no commercial use, no resale, no third-party distribution without written consent V. About 5 are "informational purposes only". | **Link** until consent | No |
| fed-ntad | BTS NTAD (NBI, tunnels, NHS, NHFN, FAF, rail network, crossings, rail bridges and yards, aviation, ports, dams, transit, TMAS, WIM, truck parking, STRAHNET, military bases, alt-fuel corridors) | ArcGIS org `xOi1kZaI0eWDREZv` (1,133 services) | V | ✅ Public domain (US DOT) | Live | Partly: rail group (LA only), FARS (all) |
| fed-hpms | FHWA HPMS (AADT, lanes, surface) | FHWA HPMS public release | — | ✅ Public domain S | Live or Build | No |

## E. Texas: real estate and development

| ID | Dataset | Endpoint | Updated | Rights | Method | In app |
|---|---|---|---|---|---|---|
| tx-dallas-zoning | Dallas Base Zoning | dallasopendata.com `f3t3-a5rd` / `w2rm-qutg` | 2026-11-08 V | ⚠️ null | Live | No |
| tx-dallas-permits | Dallas Building Permits / ROW permits | `e7gq-4sah` / `yi5a-ym5z`, `xum9-x6px` | 2026-12-05 V | ⚠️ null | Live | No |
| tx-fw-permits | Fort Worth Development Permits | data.fortworthtexas.gov `quz7-xnsy` | 2025-07-17 V | ✅ CC BY 4.0 V | Live | No |
| tx-austin-zoning | Austin Zoning By Address / Zoning Cases / Ordinance | data.austintexas.gov `nbzi-qabm`, `edir-dcnf`, `q3y3-ungd` | TV | TV | Live | No |
| tx-sa | San Antonio Open Data SA: COSA Zoning, BuildSA permits | data.sanantonio.gov (CKAN) | Permits stated 2024-05 (may be stale) | "open licence" S (TV) | Live | No |
| tx-houston | Houston (no zoning), permits | City GIS / open data | TV | TV | Link / Live | No |
| tx-elpaso | El Paso zoning and permits | City GIS | TV | TV | TV | No |
| tx-etj | City ETJ layers (SB 2038 releases) | Per city | Changes often | TV | Live with date stamp | No |
| tx-delinquent | Tax delinquency and trustee sales | County tax offices and clerks | Monthly | Public notices; mostly PDF | Link | No |
| tx-comptroller | Sales-tax permit holders | data.texas.gov `jrea-zgmq` | Daily V | ✅ Public domain V | Not needed | No |

## F. Utah: parcels and property

| ID | Dataset | Endpoint | Count | CRS | Freshness | Rights | Method | In app |
|---|---|---|---|---|---|---|---|---|
| ut-parcels | UGRC statewide parcels | `services1.arcgis.com/99lidPhWCzftIe9K/arcgis/rest/services/UtahStatewideParcels/FeatureServer/0` | 1,602,275 V | 3857 | Per county; Sanpete 2015 V | ✅ UGRC, attribution + disclaimer | Live | **INT+D** |
| ut-lir | County LIR (29 layers) | `…/Parcels_<County>_LIR/FeatureServer/0` | 1,771,374 V | 3857 | 2020-07 to 2026-10 V | ✅ **CC BY 4.0** V | Live | **PART** (`PROP_CLASS` only) |
| ut-parcels-county | UGRC `Parcels_<County>` (boundaries) | `…/Parcels_<County>` | V | 3857 | — | ✅ | Not needed (**DUP**) | No |
| ut-slco-owner | Salt Lake County assessor parcels | `apps.saltlakecounty.gov/arcgis/rest/services/Assessor/Parcel_Viewer_external/MapServer/5` | TV | TV | Annual roll (May) S | ? | Live once rights are known | No |
| ut-utahco-owner | Utah County tax parcels | `maps.utahcounty.gov/arcgis/rest/services/Assessor/TaxParcelAll_NoLabel/MapServer/0` | TV | TV | TV | ? ("no constraints", secondary source) | Live once rights are known | No |
| ut-weber-owner | Weber assessed values 2026 | `maps.webercountyutah.gov/arcgis/rest/services/assessor/Assessed_Values_Map_2026/MapServer/0` | TV | TV | 2026 | ? | Live once rights are known | No |
| ut-tooele-owner | Tooele parcels and values | `tcgisws.tooeleco.gov/server/rest/services/Parcels/MapServer/0-6`, `Property_Values_Map_Public/3` | TV | TV | TV | ? | Live once rights are known | No |
| ut-tax | Tax areas and entities 2018–2025 | UGRC `TaxAreas2024`, `economy_tax_entities_2025` | TV | 3857 | Annual | ✅ UGRC | Live | No |

## G. Utah: UDOT

See [UTAH_UDOT_COMPREHENSIVE_AUDIT.md §4](UTAH_UDOT_COMPREHENSIVE_AUDIT.md) for the full layer-by-layer classification.

| ID | Dataset | Endpoint | Count | Rights | Method | Class |
|---|---|---|---|---|---|---|
| ut-udot-bridges | Bridges (open data) | `maps.udot.utah.gov/central/rest/services/.../UDOTBridgesOpenData/MapServer/0` (TV path) | 4,439 V | UDOT open data (TV terms) | Live | AVAIL |
| ut-udot-aadt | AADT 1981–2024 | UPLAN `AADT2024_Unrounded/FeatureServer/3` | 4,574 V | UPLAN disclaimer V | Live | AVAIL |
| ut-udot-lrs | LRS event layers (about 60) | `roads.udot.utah.gov/server/rest/services/LrsEnabled/Read_Only_LRS_Network_Service/FeatureServer` | V | TV | Live | AVAIL |
| ut-udot-culverts | HDR culverts and storm drains | UPLAN `HDR_Delivery_Culverts` | 120,377 V | UPLAN disclaimer | Live | AVAIL |
| ut-udot-crash | Crash locations 2018–2025 | `Crash_Locations` | 2025: 33,847 V | TV | Live (aggregated) | AVAIL |
| ut-udot-stip | STIP projects | `Stip_Projects` | 3,219 V | TV | Live (drop contact fields) | AVAIL |
| ut-udot-projects | All projects | UPLAN `All_Projects/1` | 20,221 V | UPLAN disclaimer | Live | AVAIL |
| ut-udot-signals | Traffic signals | UPLAN `Statewide_Traffic_Signals/1` | 2,376 V | UPLAN disclaimer | Live | AVAIL |
| ut-udot-row | ROW parcels | `ROW/UDOT_Parcel_Update` | 57,389 V | **Fields restricted** (owner, price, email) | Live (geometry and status only) | RESTR (fields) |
| ut-udot-ada | ADA ramps | UPLAN | — | **Secured** | Do not access | RESTR |

## H. Utah: SGID, water, geology

| ID | Dataset | Endpoint | Count | Rights | Method | In app |
|---|---|---|---|---|---|---|
| ut-open-sgid | Open SGID PostGIS (read-only mirror) | `opensgid.agrc.utah.gov:5432`, db `opensgid` | Port open V; not queried | ✅ UGRC terms (github.com/agrc/open-sgid) | Optional T3 bulk joins | No |
| ut-liq | Liquefaction potential | UGRC `LiquefactionPotential` | 122 V | ✅ | Live | No |
| ut-landslide | Landslide inventory | UGRC `LandslideInventoryPolygons` | 2,381 V | ✅ | Live | No |
| ut-shallow-gw | Shallow groundwater | UGRC `ShallowGroundWater` | 180 V | ✅ | Live | No |
| ut-quake | Earthquake epicentres 1850–2016 | UGRC `EarthquakeEpicenters_1850to2016` | TV | ✅ | Live | No |
| ut-mines | Coal and uranium mines, minerals, UIC wells | UGRC `CoalMines_UGS`, `PermittedUraniumMines`, `Minerals`, `UICWell` | TV | ✅ | Live | No (USMIN national is INT+D) |
| ut-water-pod | Water-right points of diversion | Division of Water Rights hosted layer / Open SGID | TV (daily S) | TV | Live | No |
| ut-wrlu | Water-related land use | UGRC `WaterRelatedLandUse` | TV | ✅ | Live | No |
| ut-dogm | DOGM oil and gas wells | TV | TV | TV | Live | No |
| ut-zoning | Generalised zoning | UGRC `planning_generalized_zoning` | TV | ✅ | Live | No |

## I. Federal sources reusable in TX and UT (already integrated)

| ID (existing) | Today | Change needed (after approval) |
|---|---|---|
| `usdot-bts-rail`, `epa-cimc`, `usfws-critical-habitat`, `usgs-wbd`, `fema-nri`, `openfema-nfip`, `usace-levees`, `hud-opportunity-zones` | Louisiana only (`route.ts:263`) | Widen the state gate to TX and UT |
| `noaa-coastal` | Louisiana only | Widen to TX (Gulf coast) |
| `market-hmda`, `market-dom`, `market-price-cuts` | `states: ["CO","LA"]` | Add TX and UT (data is national) |
| `roads` (CDOT) | CO only | Add UDOT for UT; NTAD/HPMS for TX |
| `oil-gas-wells` (ECMC) | CO only | RRC for TX; DOGM for UT (TV) |
| `wildfire-wui` (CSFS) | CO only | USFS WHP (already in inspection) or TxWRAP (TV) |
