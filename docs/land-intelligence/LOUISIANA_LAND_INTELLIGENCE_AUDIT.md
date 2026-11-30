# Louisiana Land Intelligence audit

Audit date: **2026-11-29**. Status: **Phase 1 and Phase 2 audit complete. Awaiting approval. No implementation has started.**

This audit changed nothing in the application, configuration, dependencies, Firebase collections, rules or production data. No bulk downloads or imports were made. All live checks were bounded metadata, count or single-record requests. The only files added are this document, the [source inventory](LOUISIANA_DATA_SOURCE_INVENTORY.md) and the [implementation plan](LOUISIANA_IMPLEMENTATION_PLAN.md).

## 1. Summary

1. **Louisiana has no statewide parcel layer.** Every other state in the app (CO, UT, WA, FL, NC, WI) has one. Louisiana's parcel data is held by 64 independently elected parish assessors. Of the 64 parishes:
   - **11** publish an open, queryable government parcel layer, about **1.13 M** parcels in total. They include the five largest: East Baton Rouge, Calcasieu, Orleans, Jefferson and St. Tammany.
   - **3** have government hosts that failed from here (Iberia, Lafayette, and Ascension's server).
   - **9** have public copies whose publisher, licence or currency is unclear (two of them, Catahoula and Vernon, also failed).
   - **11** are behind a token on a shared vendor server.
   - **4** exist only as third-party copies, including Regrid-derived data.
   - **26** have no public parcel service at all.

   *(Tally corrected in Phase L1; the first version said 12 and 23. See LOUISIANA_PHASE1.md.)*
2. **Without a parcel, nothing happens.** The parcel inspector, property record and every enrichment start from a clicked parcel. The Census-based market bundle for Louisiana is already imported (64 parishes, 1,388 tracts), and about 15 nationwide inspection groups would already work. Yet a Louisiana user sees no parcels and gets no parcel report today. **A parish-level parcel source registry is the critical path.**
3. **Louisiana is stronger than Colorado in several areas, all free and public.**
   - **Wells:** SONRIS oil and gas wells (247,367), plus orphan inspections, injection wells and water wells (231,551).
   - **Roads:** LDOTD statewide road centerlines (685,620).
   - **Coastal:** coastal use permits, oyster leases and state water bottoms.
   - **Flood and coastal risk:** CPRA restoration and risk-reduction projects, subsidence rasters and levee gates; 485,780 NFIP claims from OpenFEMA.
   - **Buildings:** a USACE structure inventory with foundation height and ground elevation.
4. **The richest property records are in four places.** East Baton Rouge (Public Domain open data, including a 4.0 M-row multi-year tax roll), Orleans (CC0 permits, code enforcement and footprints, plus assessed values), Tangipahoa and St. Bernard (sale prices, tax-sale status and service districts per parcel).
5. **Firebase is not used by Land Intelligence at all.** The platform is built on live authoritative ArcGIS queries, gzip snapshots under `data/land-intelligence/` and process-memory caches. The recommendation is to keep that design for Louisiana and add **no Firestore collections**. Firebase Storage is a fallback only if a snapshot becomes too large for the repository (see §6).
6. **Most Louisiana sources state no licence.** Only Baton Rouge, New Orleans and federal data carry an explicit open licence. Under the project's rule (never publish data whose rights are unresolved), each parish and state source needs a recorded rights decision. That decision list is the first approval gate in the plan.

## 2. Existing platform audit (Colorado as the baseline)

### 2.1 Architecture as built

| Layer | Implementation | Louisiana impact |
| --- | --- | --- |
| Map | `components/atlas/AtlasMap.tsx` (MapLibre), `app/land-intelligence/layers.ts` registry, `LandApp.tsx` | Reusable as is. Raster and vector overlays are just registry entries. |
| Parcel selection | `parcel-sources.ts` `PARCEL_SOURCES`: one statewide ArcGIS layer per state, selected by a state bounding rectangle (`sourcesForBounds`). `/parcel-map` pages 5 × 1,000 features and strips source fields to stay under Vercel's 4.5 MB response limit. Keys are `<state>:<OBJECTID>`. | **Blocking.** The model assumes one layer per state. Louisiana needs many layers per state, selected by parish footprint. |
| Parcel normalization | `normalizeParcel` and `parcel-detail.ts`: per-state field maps (`source.id === "co"` etc.) | Needs a per-parish field map. Parish schemas differ completely (EBR `ASSESSMENT_NUM`, Orleans `PARCELID`, Tangipahoa `ASSESSMENT_NO`, St. Bernard `ParcelNumber`). |
| Parcel inspection | `/api/land-intelligence/parcel-inspection/route.ts` resolves the polygon server-side and runs about 26 groups in parallel with bounded concurrency. Results get a 3-minute process cache. | About 15 groups are nationwide and run for any parcel. About 10 are gated by `parcelKey.startsWith("co:")`. |
| Rights | `inspection-sections.ts` `SOURCE_RIGHTS` / `sectionAllowed`; `source-rights-guard.ts` (`RESTRICTED_PUBLISHERS`, `restrictiveLicense()`); environment-flag gates (`LAND_BOULDER_DATA_APPROVED`, `LAND_ELPASO_DATA_APPROVED`, `LAND_COS_DATA_APPROVED`) | Reusable. Louisiana sources slot in as new `SourceId` entries. |
| Snapshots | Gzip JSON under `data/land-intelligence/`: market 8.8 MB (committed), comps 5.1 MB, ECMC wells 3.8 MB (committed). Boulder 451 MB and El Paso 60 MB are git-ignored and local-only. | Same pattern for any Louisiana snapshot. |
| Discovery fallbacks | `county-record.ts` (ArcGIS Online catalog discovery of county parcel layers plus an AI field map), `zoning-lookup.ts` (catalog discovery of zoning) | Usable, but **dangerous for Louisiana**. Catalog discovery surfaces consultants' copies, test accounts and Regrid-derived layers (§3.3). They must be blocked by an explicit allow/deny registry. |
| Market | `market-data.ts` per-state bundles: ACS, FHFA, BPS (Census geocoder for FIPS) | **Louisiana already covered** (`state-22.json.gz`). |
| Listings and HMDA | `listing-market-import.mjs` (`STATE_FIPS = '08'`), `hmda-import.mjs` (`STATE = 'CO'`), `listing-market.ts` (hard-coded "CO" in link-out address) | Parameterize by state. Source CSVs already contain all 64 parishes (Realtor.com, ZHVI) and 28 (ZORI). |
| Distress | `distress-*.ts`: reviewed facts and approved snapshots, HUD REO | HUD REO has 47 Louisiana homes. Louisiana's lien and adjudication process differs (§4). |
| Address search | `colorado-address-search.ts` (`inColorado` gate); Census geocoder elsewhere | Louisiana falls back to the Census geocoder; acceptable. |
| Tests | `tests/land-intelligence-*.test.cjs` (`ts.transpileModule` + vm harness, 26 files) | Same harness. Remember the vm-realm array gotcha. |

### 2.2 Colorado-only code paths (would report "outside coverage" for Louisiana)

Each of these checks `parcelKey.startsWith("co:")`:

- `parcel-detail` route: Boulder, Adams, Denver and Douglas enrichment.
- `comparables` route.
- `colorado-transport.ts`: CDOT local roads and bridges.
- `colorado-energy.ts`: ECMC wells.
- `phase3.ts`: Denver storm mains, Colorado tanks.
- `open-enrichments.ts`: DOLA districts.
- `underground.ts`: DRMS undermined areas, CGS mine openings.
- `local-gis.ts`: El Paso.
- `PROVIDER_POLICY.roads` (`state: "co"`).
- `recent-sales` route and `report/route.ts` (`inColorado`).

Louisiana equivalents exist for most of them (§3.2).

### 2.3 Nationwide groups that already apply to Louisiana once a parcel exists

- FEMA NFHL flood.
- USFWS NWI wetlands.
- USGS NHD waterways.
- NRCS soils and expansive soils.
- USGS Qfaults and karst.
- EPA ECHO facilities and Superfund.
- USGS USMIN mines.
- NOAA NGS survey marks.
- USGS groundwater sites.
- USA Structures.
- USFS wildfire hazard potential (CONUS).
- NCES schools.
- Market section (ACS, FHFA, BPS, PMMS, HUD FMR).
- BLM surface management.
- FARS crashes.
- 3DEP terrain and contours.

Live behaviour in Louisiana is **not yet verified**. FEMA NFHL is not reachable from this workstation at all.

### 2.4 Repository observations (not Louisiana-specific)

- Browser profile directories `.chrome-land-check/`, `.chrome-land-phase1/` and `.edge-land-phase1/` are **tracked in git**. They include `Cookies`, `Login Data`, `History` and crash dumps from headless test runs. They should be removed from the index and git-ignored. This was **not changed** (out of scope for an audit-only task).
- `utils/firebase/firestore.rules` and `storage.rules` hard-code the atlas admin's email address in `isAtlasAdmin()`. That's acceptable for rules, but worth knowing if the repository is public.

## 3. Louisiana findings by category

Full endpoint detail, counts and licence text are in the [source inventory](LOUISIANA_DATA_SOURCE_INVENTORY.md). The table compares capability with Colorado.

### 3.1 Colorado versus Louisiana capability comparison

| Capability | Colorado today | Louisiana availability | Parity outlook |
| --- | --- | --- | --- |
| Statewide parcel geometry | One statewide layer (all 64 counties) | **None.** 11 parishes with open government layers (about 1.13 M parcels); 12 unclear; 11 token; 27 none or copies only | **Partial**: about 17% of parishes. Their combined record count is likely about 40% of the state, measured against an unverified third-party total of about 2.8 M. |
| Owner of record | Statewide field | Present in EBR, Calcasieu, Acadia, St. Bernard, Tangipahoa (and EBR tax roll) | Partial. Owner names are personal data; display rules apply. |
| Assessed / market value | Statewide `apprValTot` plus county files | EBR (FMV, assessed, land, improvement), Orleans (land, assessed, taxable, taxes owed), St. Bernard, EBR tax roll | Partial, about 5 parishes. |
| Legal description | Statewide (per-county fill) | EBR, St. Bernard; PLSS statewide (SONRIS) | Partial. |
| Sales history | Denver, Adams, Douglas live; statewide last sale | St. Bernard (price, qualified flag), Tangipahoa (price, verified flag; noisy), EBR (transfer dates, no price) | Partial; non-disclosure practice limits it. |
| Building characteristics | Boulder file; USA Structures | **NSI statewide**: stories, foundation height and type, ground elevation, value, occupancy. EBR footprints (height, year built, floors); Orleans footprints and permits (beds, baths, area) | **Better than Colorado** statewide via NSI. |
| Building permits | Douglas, Denver, Boulder | Orleans (350,938, CC0), EBR (145,342, Public Domain) | Comparable for the two largest cities. |
| Zoning | Catalog discovery plus El Paso | EBR, Orleans (CC0), Jefferson and Calcasieu on parcels, Ascension lots | Comparable in the major cities; none in rural parishes. |
| Special districts | DOLA statewide | No statewide registry. Tangipahoa per parcel; EBR planning attributes; scattered fire and drainage layers | **Gap.** |
| Roads and bridges | CDOT highway pilot, local roads, bridges | **LDOTD statewide roadways (685,620) and bridges (12,961)** | Better coverage. |
| Oil and gas wells | ECMC daily file (statewide) | **SONRIS 247,367 wells, live, updated daily** (sample 2026-11-27) plus orphan inspections, injection and pits | Parity or better. |
| Mines / undermined | DRMS, CGS, USMIN | Lignite (3), USMIN; **salt-dome caverns (273)** | Different hazard: caverns and subsidence. |
| Flood | FEMA NFHL | FEMA NFHL, plus parish BFE copies, **NFIP claims by tract (485,780)**, CPRA flood-depth rasters (downloads), NOAA sea-level rise, LSU FloodMaps (link) | Much richer. |
| Coastal | n/a | CPRA projects and infrastructure, Master Plan 2023, **subsidence raster**, coastal zone, coastal use permits, oyster leases and water bottoms, levee gates | Louisiana-only. |
| Levees | n/a | USACE NLD (public paths token-gated or stale copy), CPRA levee gates | Partial. |
| Groundwater | USGS sites | USGS sites, plus **231,551 registered water wells**, aquifer levels and polygons | Better. |
| Environmental sites | EPA ECHO, Superfund, CO tanks | EPA ECHO, Superfund, EPA CIMC cleanups (1,084 Louisiana), legacy oilfield court cases (616). No LDEQ GIS | Comparable; LDEQ remediation detail missing. |
| Wildfire | CSFS CO-WRA, USFS WHP | USFS WHP (national) | Lower relevance. |
| Market aggregates | ACS, FHFA, BPS, Realtor, Zillow, HMDA (CO) | ACS, FHFA and BPS already imported. Realtor 64, ZHVI 64, ZORI 28 parishes available. HMDA available | **Full parity** after parameterizing two importers. |
| Distressed property | Reviewed Boulder and Weld facts; HUD REO | HUD REO (47); EBR adjudicated parcels (4,527); Orleans code enforcement (183,800 cases); NORA inventory and sales; Orleans sheriff sales (stale 2018); St. Bernard `LTCStatus`; Tangipahoa `tax_sale` (all `N`) | Different process; partial, city-focused. |
| Active listings | Not connected (licensing) | Same constraint | Same. Aggregates and link-outs only. |

### 3.2 Louisiana equivalents for Colorado-only adapters

| Colorado adapter | Louisiana counterpart | Reuse |
| --- | --- | --- |
| `coloradoWellsGroup` (ECMC) | SONRIS `DNRSvc/OC/MapServer/0` (wells), `/21` (orphan inspections), `/9` (injection) | Same group shape; a live ArcGIS query, no snapshot needed. |
| `coloradoLocalRoadGroup` / `coloradoBridgeGroup` (CDOT) | LDOTD `Roads_and_Highways_OpenData/FeatureServer/49` and `/24` | Same intersect and 250 m logic; different fields. |
| `coloradoDistrictsGroup` (DOLA) | No statewide layer. Use parish layers where present (Tangipahoa, EBR) | Partial. |
| `underminedGroup` / `coloradoAmlGroup` | SONRIS caverns and salt domes; CPRA subsidence raster | New groups, same pattern. |
| `colorado-coverage.ts` (field fill rates) | Per-parish coverage table generated from the registry | Same idea, new generator. |
| `county-sales.ts` / `county-comps*` | St. Bernard (qualified sales), Tangipahoa (verified, filtered) | Reuse the classifier; Louisiana needs its own validation rules. |
| `permits.ts` | NOLA `rcm3-fn58`, EBR `7fq7-8j7r` (Socrata, like Denver) | Direct reuse of the Socrata path. |
| `distress-sources.ts` | EBR adjudicated, NOLA code enforcement, NORA | New reviewed sources under the same rights contract. |

### 3.3 Discovery hazards specific to Louisiana

ArcGIS Online catalog search returns many layers that must **never** be treated as parish records:

- **Engineering consultants' duplicates.** CSRS and Westwood copies for EBR, Jefferson, Plaquemines, St. James, Iberville, Ascension and Assumption.
- **A test account's copies.** A test account's ArcGIS Online org (`fe3XWHMASK948q2c`) hosts Plaquemines, Richland and St. Landry parcels, and is linked from a 2022 index.
- **Regrid-derived data.** The layer `services1.arcgis.com/Brg1qbmzmFn7JtpX/.../Parish_Parcels__All_` holds 161,202 rows for Lafayette and Vermilion in Regrid's schema. It is excluded under the free-only and no-Regrid rule.
- **Project extracts**: I-49 corridor, TGP landowners, voter-joined parcels.
- **The 2022 "GDITAdmin" index.** Its titles look official but are only links.

The current `county-record.ts` owner heuristic (`/gov|county|…|gis|assessor/i`) would accept several of these (for example `ldl14`, `ds.admin`). For Louisiana, discovery must be replaced by a **pinned, reviewed parish registry**, with catalog discovery disabled.

## 4. Louisiana-specific requirements

1. **Parish, not county.** UI strings, report labels, `ParcelRecord.county` semantics and FIPS (`22001`–`22127`, odd numbers) must say "Parish" for Louisiana.
2. **Identifiers.** Parishes mix parcel numbers, assessment numbers and REID/PRONO/geopin:
   - EBR `ASSESSMENT_NUM` plus `PRONO`.
   - Orleans `PARCELID` / `GEOPIN`; the tax bill uses `TAXBILLID`.
   - St. Tammany `REID` plus `Assessment` plus `PARCEL_ID`.
   - Terrebonne `ACCT_NUM`.

   The stable `propertyId` must be `la:<parish fips>:<parish parcel id>`, with a per-parish crosswalk from parcel ID to assessment number where both exist.
3. **Assessment rules.** Louisiana assesses as a percentage of fair market value: residential land and improvements commonly 10%, commercial improvements 15%. It grants a homestead exemption on owner-occupied homes and reappraises on a multi-year cycle. These figures come from general knowledge and **must be confirmed with the Louisiana Tax Commission** before any calculated value is labelled. Always show the parish's published values and label any derived value "calculated."
4. **Sale prices** are not uniformly published (Louisiana is commonly treated as a non-disclosure state). Never infer a price. Only show parish-published prices, with their qualified or verified flag.
5. **Tax enforcement** (verified statute text; see the inventory §3.3):
   - Since 2026-01-01, parishes sell **tax lien certificates**, with bids from 1%/month down to a 0.7%/month floor.
   - Certificates nobody bids on go to the political subdivision; the parish then holds the property as adjudicated.
   - Records from before 2026 refer to "tax sale title" (Act 404 of 2022).
   - Auctions run on commercial platforms (CivicSource, GovEase, Zeus Auction): link-out only.
   - Redemption periods (three years generally; shorter for blighted property) are **not verified** from primary text.
6. **Foreclosure** is executory process and sheriff's sale, with a two-thirds-of-appraisal first sale and no post-sale redemption. Notices are per sheriff; there is no open statewide feed.
7. **Civil-law property concepts.** Usufruct and naked ownership, community property, forced heirship and arpent or long-lot surveys affect what "owner" and "legal description" mean. Show source text verbatim; do not parse ownership interests.
8. **Coastal and water-bottom ownership.** State water bottoms, oyster leases and the coastal zone affect coastal parcels. Land loss means parcel polygons can overlap open water.
9. **Vertical datums.** Subsidence means elevations and BFEs depend on datum and epoch (NAVD88 realizations, GEOID versions). Report the datum with every elevation; never compare elevations from different products.

## 5. Coverage matrix (64 parishes)

Legend:

- ● available, open and verified.
- ◐ available but partial, unclear rights, or failed request.
- ○ not found or restricted.
- **N** nationwide source already integrated.
- **S** Louisiana statewide source (SONRIS / LDOTD / CPRA / OpenFEMA / NSI); ● for every parish unless noted.

Columns:

- **Par**: parcel geometry.
- **Own/Val**: owner and value.
- **Sale**: sale price.
- **Zon**: zoning.
- **Pmt**: permits.
- **Dist**: distress records.
- **Bldg**: building characteristics (NSI is statewide, so every parish is ● S).
- **Flood**: flood (FEMA N plus NFIP claims S, so every parish is ●).
- **Wells**: SONRIS, statewide.
- **Roads**: LDOTD, statewide.
- **Coast**: CPRA coastal zone layers; ● only for parishes inside the State Coastal Zone.

| Parish | Par | Own/Val | Sale | Zon | Pmt | Dist | Coast |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Acadia | ● | ◐ owner | ○ | ○ | ○ | ○ | ○ |
| Allen | ◐ vendor | ○ | ○ | ○ | ○ | ◐ 2023 extract | ○ |
| Ascension | ◐ lots | ○ | ○ | ◐ lots | ○ | ○ | ◐ |
| Assumption | ○ token | ○ | ○ | ○ | ○ | ○ | ● |
| Avoyelles | ○ token | ○ | ○ | ○ | ○ | ○ | ○ |
| Beauregard | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| Bienville | ◐ 2018 | ○ | ○ | ○ | ○ | ○ | ○ |
| Bossier | ○ token | ○ | ○ | ○ | ○ | ○ | ○ |
| Caddo | ○ token | ○ | ○ | ○ | ○ | ○ | ○ |
| Calcasieu | ● | ◐ owner | ○ | ● | ○ | ○ | ● |
| Caldwell | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| Cameron | ◐ 2023 | ○ | ○ | ○ | ○ | ○ | ● |
| Catahoula | ◐ failed | ○ | ○ | ○ | ○ | ○ | ○ |
| Claiborne | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| Concordia | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| De Soto | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| East Baton Rouge | ● | ● | ◐ year only | ● | ● | ● adjudicated | ○ |
| East Carroll | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| East Feliciana | ● | ○ | ○ | ◐ | ○ | ○ | ○ |
| Evangeline | ○ token | ○ | ○ | ○ | ○ | ○ | ○ |
| Franklin | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| Grant | ○ token | ○ | ○ | ○ | ○ | ○ | ○ |
| Iberia | ◐ failed | ○ | ○ | ○ | ○ | ○ | ● |
| Iberville | ○ token | ○ | ○ | ○ | ○ | ○ | ◐ |
| Jackson | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| Jefferson | ● | ○ | ○ | ● | ○ | ○ | ● |
| Jefferson Davis | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| Lafayette | ◐ failed | ○ | ○ | ○ | ○ | ○ | ◐ |
| Lafourche | ◐ 2020 | ○ | ○ | ○ | ○ | ○ | ● |
| LaSalle | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| Lincoln | ○ token | ○ | ○ | ○ | ○ | ○ | ○ |
| Livingston | ◐ partial | ○ | ○ | ○ | ○ | ○ | ◐ |
| Madison | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| Morehouse | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| Natchitoches | ○ token | ○ | ○ | ○ | ○ | ○ | ○ |
| Orleans | ● | ● values | ○ | ● | ● | ● code enf., NORA | ● |
| Ouachita | ● | ○ | ○ | ○ | ○ | ○ | ○ |
| Plaquemines | ○ copy | ○ | ○ | ○ | ○ | ○ | ● |
| Pointe Coupee | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| Rapides | ○ token | ○ | ○ | ○ | ○ | ○ | ○ |
| Red River | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| Richland | ○ copy | ○ | ○ | ○ | ○ | ○ | ○ |
| Sabine | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| St. Bernard | ● | ● | ● qualified | ○ | ○ | ◐ LTC status | ● |
| St. Charles | ○ | ○ | ○ | ○ | ○ | ○ | ● |
| St. Helena | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| St. James | ◐ | ○ | ○ | ○ | ○ | ○ | ● |
| St. John the Baptist | ◐ regional | ○ | ○ | ○ | ○ | ○ | ● |
| St. Landry | ○ copy | ○ | ○ | ○ | ○ | ○ | ○ |
| St. Martin | ○ | ○ | ○ | ○ | ○ | ○ | ● |
| St. Mary | ○ | ○ | ○ | ○ | ○ | ○ | ● |
| St. Tammany | ● | ○ | ○ | ○ | ○ | ○ | ● |
| Tangipahoa | ● | ◐ owner | ◐ verified flag, noisy | ○ | ○ | ◐ tax-sale flag | ◐ |
| Tensas | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| Terrebonne | ● | ○ | ○ | ○ | ○ | ○ | ● |
| Union | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| Vermilion | ○ Regrid only | ○ | ○ | ○ | ○ | ○ | ● |
| Vernon | ◐ failed | ○ | ○ | ○ | ○ | ○ | ○ |
| Washington | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| Webster | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| West Baton Rouge | ○ token | ○ | ○ | ○ | ○ | ○ | ○ |
| West Carroll | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| West Feliciana | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| Winn | ○ | ○ | ○ | ○ | ○ | ○ | ○ |

The **Coast** column is indicative only: it reflects whether the parish lies wholly or partly inside the Louisiana Coastal Zone as generally defined. The authoritative test at implementation is a spatial intersect with SONRIS OCM layer 26 (State Coastal Zone Boundary). ◐ means partly inside or unverified.

Columns that are statewide for every parish, and so omitted from the table:

- Building characteristics (NSI).
- Flood (FEMA NFHL, NFIP claims by tract).
- Wells (SONRIS).
- Roads and bridges (LDOTD).
- Soils, wetlands, hydrography, schools, structures and wildfire (nationwide).
- Market aggregates (ACS, FHFA, BPS, Realtor, Zillow).

Once a parish has parcels, these statewide and nationwide sources fill most of the engineering, environmental and market sections. Parcel availability is the gating column.

**Parcel-less fallback.** For the 27 or more parishes without usable parcels, a point inspection (click anywhere) could still deliver every statewide and nationwide group. This needs a "site report without parcel" mode; the existing `/report` drawing flow is close. It must be labelled clearly: no parcel identity, owner or value.

## 6. Firebase audit and recommendation

### 6.1 What exists

| Component | Use today | Land Intelligence use |
| --- | --- | --- |
| Firestore (named database, `firebase.json` → `utils/firebase/firestore.rules`) | Game saves (Dinosaur Land, Fight World), Fight World leaderboard, Atlas `geoDocs` library and `chunks` | **None** |
| Firebase Storage (`storage.rules`) | `geo-library/*`: content-addressed PDFs and datasets, public read, admin write, 300 MB per-file cap | **None** |
| Firebase Auth / App Check | Passwordless email link, reCAPTCHA Enterprise | **None** |
| Land Intelligence data path | Live ArcGIS/Socrata queries; gzip snapshots in `data/land-intelligence/` packaged with the Vercel build; process caches (3 min inspection, 60 s distress); env-flag rights gates | — |

### 6.2 Evaluation for Louisiana

| Option | Fit | Cost and complexity |
| --- | --- | --- |
| **Live authoritative queries (recommended default)** | Parish parcel layers, SONRIS, LDOTD, CPRA, NSI, Socrata. Data stays at the publisher, always current, no duplication, no redistribution question for the bulk data. | $0. Latency of 0.5–3 s per source; same bounded-concurrency pattern as Colorado. |
| **Gzip snapshots in `data/land-intelligence/la/` (existing pattern)** | Small derived tables only: the parish registry and coverage table, NFIP claims aggregated to tracts, Realtor/Zillow parish rows, HMDA Louisiana. | $0; each estimated at tens to hundreds of KB. No new infrastructure. |
| **Firebase Storage** | Only if a snapshot exceeds what should live in git or the build: for example, if SONRIS or the NSI fail live and must be cached (about 250k well points, estimated 8–15 MB gzip; not measured). | Small at these sizes: a few cents per month on standard published pricing (to be confirmed at implementation). It adds a new rules path and a server-side reader, so use it only if live access proves unreliable. |
| **Firestore documents per parcel** | Not recommended. About 1.1 M+ documents would duplicate assessor data whose rights are mostly unresolved. Firestore has no native polygon or spatial query, so map views would need geohash indexing and many reads per pan. | Initial writes cost only a few dollars, but ongoing reads, the indexing work and the rights exposure make it the most complex option for the least benefit. |
| **Vector tiles** | Not needed initially. Parcels render from `/parcel-map` GeoJSON at zoom 14+, like other states. If parish servers prove slow, static PMTiles per parish (in Storage) are the next step. Storing tiles of unlicensed data is a redistribution question. | Deferred. |

**Conclusion.** No Firestore collections, no security-rule changes and no Storage objects are needed for the first Louisiana release. Provenance, update timestamps and versioning stay in the existing patterns:

- A source registry with `reviewed` dates.
- `checkedAt`, `sourceUpdatedAt` and `recordDate` on each finding.
- A generated `manifest.json` (with `builtAt` and source hashes) for each snapshot.
- Git history for rollback.

## 7. Performance considerations

- **Parcel map fan-out.** A viewport near a parish line can intersect two or three parish layers, and each source pages 1,000 features. Keep the overall 5,000-feature and 4.5 MB caps. Request only the mapped fields, generalize with `maxAllowableOffset` at lower zooms, and parallelize per parish with a timeout.
- **Server quirks:**
  - Orleans (ArcGIS 10.4) rejects `resultRecordCount`; page it by OBJECTID ranges.
  - Several parish servers are on 10.x and the CRS varies: EPSG 3452 (EBR, Jefferson, Tangipahoa, St. Bernard), 26915 (Calcasieu, SONRIS, LDOTD), 6479 (St. Tammany), 3451 (Ouachita), 3857 (Orleans, Acadia). Always request `outSR=4326`.
- **SONRIS** returns at most 1,000 records per request; parcel-scale queries stay far below that. It supports PBF. Use the MapServer `export` as a raster overlay for the statewide well map instead of pulling points.
- **NSI** API: one request per parcel (closed polygon `bbox`), typically a handful of structures. Cache per parcel key.
- **OpenFEMA**: pre-aggregate NFIP claims to tracts at import. Never query 485k rows per click.
- **Unreliable hosts** (Iberia TLS, Lafayette timeout, efsedge HTML): circuit-break per host and report `source_error`, never "no parcels."

## 8. Remaining gaps

1. Parcel geometry for 27+ parishes, including Caddo/Shreveport, Lafayette, Rapides, Bossier and Ouachita values. Routes to fill it:
   - Permission requests to assessors and to the shared vendor server operator.
   - Fixing the failed hosts.
   - A parcel-less point report.
2. Owner, value and sale data outside about 5 parishes.
3. A statewide special-district registry (no DOLA equivalent).
4. An LDEQ remediation-site GIS layer.
5. Statewide sheriff-sale and tax-lien auction feeds (commercial platforms only).
6. A public USACE NLD path without a token.
7. NOAA NHC storm-surge service endpoint (unverified).
8. Licence statements for SONRIS, LDOTD, CPRA, NSI and most parish layers.
9. FEMA NFHL reachability (unverifiable from this workstation).
10. Primary-source confirmation of redemption periods and assessment ratios.

## 9. Evidence

The probe scripts and raw outputs are in this session's scratchpad:

- `probe.mjs`: one layer's metadata, count and a sample record.
- `svc.mjs`: every layer in a service, with counts.
- `parishes.mjs` → `parishes-out.json`: the 64-parish discovery.
- `soda.mjs`: Socrata dataset probes.
- `cat.mjs`, `org.mjs`: ArcGIS Online catalog searches.
- `ofema*.mjs`: OpenFEMA and NSI checks.

They are **not** committed, per the documents-only rule. If wanted in the repository, move them to `scripts/land-intelligence/` after approval. No personal data from the samples is recorded in these documents.
