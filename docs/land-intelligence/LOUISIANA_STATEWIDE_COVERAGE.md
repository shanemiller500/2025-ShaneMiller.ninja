# Louisiana statewide coverage

Coverage as checked on 2026-11-30, in the production configuration.

**Update (2026-11-30, owner decision):** the ten parishes whose official parcel layers are public but state no reuse licence (Orleans, Jefferson, St. Tammany, Calcasieu, Ouachita, Terrebonne, Acadia, St. Bernard, East Feliciana and Lafayette) are now shown in full, owner of record included. Every parcel panel, parish record and printable report labels them: "Official parish data shown without a stated reuse licence; not endorsed by the parish." Their reuse permission stays "Permission pending" while the requests are prepared.

**What "statewide" means here.** A user can research any location in Louisiana, in any of the 64 parishes, with a site report. It does **not** mean every parish publishes parcel, assessment, permit or zoning records.

**Where the data lives.**
- The registry is code: `app/land-intelligence/louisiana-coverage.ts`.
- It is exported as machine-readable JSON to [louisiana-coverage.json](louisiana-coverage.json).
- The full parish table is in [louisiana-coverage-table.md](louisiana-coverage-table.md).
- Both files are regenerated with `npm run land:la:coverage`.
- The app shows the same registry in the "Parish research coverage" card on every Louisiana parcel and site report.

## Statuses

| Status | Meaning |
| --- | --- |
| Available | Integrated and shown in production, from a source with a stated licence or U.S. government authorship. |
| Partial coverage | Shown in production, but limited. Example: national footprints without building characteristics. |
| Permission pending | A government source exists but states no licence. It is integrated for local preview only, and a request is drafted but not sent. |
| Source unavailable | The source exists but cannot be used: it needs a login token, failed, or its security certificate does not match. |
| Not published | No government source publishes this as reusable data. Official portals are linked where they exist. |
| Not yet integrated | A candidate exists but was not integrated, for example because it is stale and unlicensed. |

## Statewide totals (64 parishes)

| Dimension | Available | Partial | Permission pending | Source unavailable | Not published | Not integrated |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Parcel boundaries | 12 | | | 15 | 30 | 7 |
| Parcel reuse permission | 2 | | 10 | 15 | 37 | |
| Property assessment | 4 | 1 | | | 59 | |
| Building footprints | 2 | 62 | | | | |
| Building permits | 2 | | | | 62 | |
| Zoning | 2 | | 2 | | 60 | |
| Tax sales | | | | | 64 | |
| Foreclosures | | | | | 64 | |
| Distressed properties | 2 | | 3 | | 58 | 1 |
| Environmental intelligence | 64 | | | | | |
| Engineering intelligence | 64 | | | | | |
| Market intelligence | 64 | | | | | |
| Site report | 64 | | | | | |

## Parishes with more than the statewide baseline

| Parish | Production now | Pending permission |
| --- | --- | --- |
| East Baton Rouge | <ul><li>Parcels and owner of record</li><li>Tax-roll history</li><li>Footprints with characteristics</li><li>Permits</li><li>Zoning and planning record</li><li>Adjudicated parcels (4,527)</li><li>Condemnations and demolitions (1,168)</li></ul> | Build Baton Rouge properties on hold |
| Orleans | <ul><li>Permits, footprints and zoning (CC0; in site reports)</li><li>Code enforcement (blight) cases (44,861)</li></ul> | <ul><li>Orleans parcels</li><li>NORA land bank listings</li></ul> |
| Tangipahoa | Parcels | TanGIS assessment values, sales and tax-sale flag |
| Lafayette | Site reports only | LCG parcels with assessment data; LCG zoning |
| Caddo | Site reports only | <ul><li>Shreveport adjudicated property</li><li>Shreveport-Caddo MPC official zoning</li></ul> |
| Bossier | Site reports only | Bossier City adjudicated property |
| Ouachita | Site reports only | <ul><li>Monroe parish parcels (from L1)</li><li>City of Monroe city-owned and adjudicated property (2021, historical)</li></ul> |
| Jefferson, St. Tammany, Calcasieu, Terrebonne, Acadia, St. Bernard, East Feliciana | Site reports only | Parish parcel layers (from L1) |

## Statewide baseline (every parish, in production)

### Site report
Works at any location, for a radius of 100 m to 2 km or a drawn area up to 25 km².

### Environmental
- USFWS wetlands and critical habitat
- EPA cleanups and regulated facilities
- USGS watershed (HUC-12) and hydrography
- USDA soils
- FEMA National Risk Index for the census tract
- NFIP claims for the census tract, as tract totals only
- NOAA sea-level rise and storm-surge overlays

FEMA flood zones are queried live from FEMA's own NFHL. They could not be verified from the test network; see the Phase 3 report.

### Engineering
- LDOTD roads and bridges
- BTS rail
- USACE levees and leveed areas
- NOAA NGS survey marks
- USGS elevation and karst
- FEMA/ORNL USA Structures footprints

### Market
- Parish listing statistics (64 parishes)
- 2025 HMDA home-purchase lending (1,098 tracts)
- Zillow rent index where published (28 parishes)

### Distressed-property portals
Tax sales and sheriff's sales are not published as open map data in any parish. Every report links to the official portals.

## Not available anywhere, and why

| Item | Reason |
| --- | --- |
| Tax sales | Run by each parish tax collector; tax lien certificate sales since 2026-01-01. Published as auction-platform listings or PDFs, not open map data. Platform listings are not scraped. |
| Sheriff's (foreclosure) sales | Published on sheriff websites and auction platforms, not as open data. |
| Statewide parcels | Louisiana has no statewide parcel layer. Its own parishes are covered parish by parish. |
| Coastal land loss as a per-site value | USGS publishes land/water change as project-area rasters and downloads, not as a statewide queryable service. Hosting a raster would add infrastructure. |
| LDEQ remediation sites | LDEQ publishes remediation files in its document system (EDMS), not as a map service. EPA cleanup sites are shown instead. |
