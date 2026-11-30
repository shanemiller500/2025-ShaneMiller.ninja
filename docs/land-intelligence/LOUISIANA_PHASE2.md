# Louisiana Phase L2: property, engineering, environmental and market intelligence

Status: **complete in the `worktree-louisiana-l1` worktree, uncommitted, not deployed.** This report was completed on 2026-11-29. Phase L3 (distressed property, parcel-less site reports and final statewide validation) has **not started**. It waits for your approval.

Nothing was sent to any publisher. No Firebase or Firestore changes were made. No paid service, API key or subscription is used. Colorado behaviour is unchanged, and the full regression suite passes.

## 1. L1 audit (done first)

| Check | Result |
| --- | --- |
| Parish registry | 64 parishes, 11 government parcel layers. 2 are cleared and active in production: East Baton Rouge and Tangipahoa. The other 9 are served only with `LAND_LA_PREVIEW_PARISHES`, which is ignored when `VERCEL_ENV=production`. |
| Rights guard | Pending parcels get a 403. Regrid, test-account, token and consultant sources stay excluded (D4). |
| EBR detail | **Defect found and fixed:** requesting `SALE_YEAR` (or `outFields=*`) made the EBR server silently return 0 rows. The field is removed, and a test now guards it. |
| L1 TypeScript note | L1 recorded 42 "unrelated" TypeScript errors. They were all caused by Next's generated `.next/types` being missing before a build. With the types present, `tsc --noEmit` reports **0 errors**, so no unrelated TypeScript errors remain to document. |

## 2. What was integrated

All sources below are **queried live, one parcel at a time**. The only stored snapshots are three small aggregate files (section 6).

**Status key**
- **Cleared:** shown in production.
- **Pending:** returns "Not queried — reuse rights pending" in production. It is queried only when `LAND_LA_PREVIEW_SOURCES` lists it, which is local preview only.

### 2.1 Property and buildings

| Capability | Source | Status | Coverage |
| --- | --- | --- | --- |
| Tax-roll history: assessed and fair market value by year | EBR open data, tax roll (data.brla.gov, 4,019,268 rows) | Cleared | East Baton Rouge |
| Building footprints and characteristics | EBR open data | Cleared | East Baton Rouge |
| Building permits on and near the parcel | EBR open data | Cleared | East Baton Rouge |
| Building permits on and near the parcel | City of New Orleans open data (CC0; 350,938 permits) | Cleared source; Orleans parcels pending | Orleans: preview only, because Orleans parcels are rights-pending |
| Planning and land-use cases (no applicant names) | City of New Orleans open data | As above | Orleans: preview only |
| Structure inventory: occupancy, foundation, first-floor height | USACE National Structure Inventory | Pending | Statewide in preview |
| Assessment values, sale prices and tax-sale flag | TanGIS `TaxParcelAssessment_A` | Pending | Tangipahoa: hidden until confirmed |

How the EBR history is built:
- The roll has one row per component (improvement, lot). The history sums every row for each year.
- Checked against the layer's own `SUM_ASSESSED_VALUE` on 13 of 13 parcels: exact match.
- One validated parcel matched the roll exactly: assessed 1,097,870, fair market value 7,499,133.
- A parcel whose assessment covers several parcels is labelled as such.
- A parcel with no roll rows says so; no figures are invented.

### 2.2 Engineering

| Capability | Source | Status |
| --- | --- | --- |
| State roads within range, with the attributes LDOTD publishes | LDOTD Roads and Highways | Cleared ("no use limitations") |
| Bridges within range, with the attributes LDOTD publishes | LDOTD | Cleared |
| Bridge map overlay | LDOTD (MapServer layer 24) | Cleared |
| Rail lines within 250 m | USDOT BTS North American Rail Network | Cleared |
| HUC-12 watershed | USGS Watershed Boundary Dataset | Cleared |
| Subsidence rate | CPRA | Pending. The unit is not stated by CPRA and is shown as published. |

Roads, rail and bridges now use true distance-to-shape matching (`nearShapes`). Before this, lines and polygons beyond the parcel edge were dropped, which undercounted them. The new matching applies to Louisiana groups only; Colorado callers keep the earlier behaviour.

### 2.3 SONRIS oil, gas and geology (all pending)

There are 10 groups:
- Oil and gas wells within 2,000 ft
- Orphan wells
- Injection wells
- Tank batteries
- Legacy sites
- Water wells, using SONRIS field names. Owner and driller are never requested.
- Salt caverns
- State mineral leases
- Coastal zone
- Coastal use permits. Case titles are never requested.

All 10 are built and tested in preview, and all return `not_queried` in production until DENR confirms reuse.

### 2.4 Flood, coastal and environmental

| Capability | Source | Status | Kind of data |
| --- | --- | --- | --- |
| Flood insurance claims in the census tract | OpenFEMA NFIP redacted claims (snapshot) | Cleared | **Historical tract total; not this property.** 2010 and 2020 tracts are reported separately. |
| National Risk Index, tract hazard scores | FEMA NRI | Cleared | Modeled index, tract level |
| Storm surge, Category 1 and 3 overlays | NOAA NHC | Cleared (tiles only) | Modeled scenario, map overlay only |
| Sea-level rise, 3 ft overlay | NOAA Office for Coastal Management | Cleared (tiles only) | Modeled scenario, map overlay only |
| EPA cleanup sites nearby | EPA CIMC | Cleared | Authoritative site records |
| Critical habitat | USFWS | Cleared | Authoritative designation |
| CPRA projects and levee gates | CPRA | Pending | Authoritative infrastructure |
| Oyster leases and water bottoms (lessee names never requested) | LDWF | Pending | Authoritative lease boundaries |

**FEMA flood zones.** Connectivity was investigated without disabling certificate validation:
- FEMA's own host reset every TLS handshake from this machine's network in about 0.2 s. The VPN's DNS (103.86.96.100) returned a bad address.
- The only reachable copy is Esri's, which is under the Esri Master License, so it is not used.
- The existing FEMA group is unchanged. It now fails fast through the circuit breaker instead of delaying the inspection.
- **The authoritative flood-zone result could not be verified from this network.** It should be re-checked from another network or from Vercel before L3 closes.

### 2.5 Zoning and development

`louisianaZoningAt` checks three sources in order:
1. EBR zoning polygons.
2. EBR property information within 50 m.
3. New Orleans zoning.

Validation:
- EBR returned C5 and New Orleans returned VCC-2.
- The Shenandoah (EBR) parcel genuinely has no zoning code on record, and the panel says so.
- Opportunity Zones are published by EBR only.

### 2.6 Market

The Colorado market importers now take `--state=LA`. Aggregate figures are always labelled at parish or tract level and are never presented as a property valuation.

**Listing statistics** (Realtor.com Economic Research, plus Zillow ZHVI and ZORI):
- 64 parishes, October 2026.
- 16,123 active listings.
- ZHVI covers 64 parishes and ZORI covers 28.

**HMDA 2025:**
- 28,982 home-purchase loans.
- Median $265k.
- 1,098 census tracts.

**Other changes:**
- Market headers read "East Baton Rouge **Parish**".
- Listing search links use LA.
- Colorado foreclosure links never appear for Louisiana parishes that share a Colorado county name (Jefferson, Lincoln, Washington).
- No listing site is scraped. Listing searches are plain outbound links.

## 3. Source permissions

| Cleared (basis) | Pending (what is needed) |
| --- | --- |
| LDOTD: "no use limitations" on its own catalogue items | SONRIS (DENR): no licence found. Request drafted. |
| EBR open data: public domain, as used in L1 | CPRA: no use restriction stated. Short confirmation drafted. |
| New Orleans open data: CC0 (permits, zoning) | LDWF: no licence, and personal fields on the layer. Request drafted (new). |
| USDOT BTS, USGS WBD, EPA CIMC, USFWS: U.S. government works | USACE NSI: terms page unreadable, and licensed inputs. Request drafted. |
| FEMA NRI and OpenFEMA NFIP: FEMA publications | TanGIS assessment layer: ask whether existing terms cover it. |
| NOAA NHC surge, NOAA SLR: government tiles, overlay only | 9 parish parcel layers (from L1). Requests drafted. |

The drafts are in [LOUISIANA_PERMISSION_REQUESTS.md](LOUISIANA_PERMISSION_REQUESTS.md). **None have been sent.**

## 4. Inspection speed and resilience

**What caused the slowness:**
- Inspections were reaching about 11 s.
- FEMA was not the cause: it fails in about 0.2 s.
- The cause was USGS NHD, which timed out on every query.

**Changes, all without disabling certificate validation:**
- **Host circuit breaker.** It is keyed by host plus ArcGIS Online organisation, so one slow publisher cannot block FEMA, EPA or USFWS services on the same host.
  - A connection failure trips it at once.
  - Two consecutive timeouts trip it.
  - It lasts 3 minutes.
  - A success resets the timeout count. A caller's own cancel never trips it.
- **Per-request timeout** cut from 11 s to 9 s.
- **10 s inspection budget.** Groups still running at the deadline report a timeout note; the rest of the report still returns.
- **Concurrency** of 4 per provider and 12 overall, replacing a single global limit of 5.

Measured on 15 real parcels:

| Run | p50 | p95 | Max |
| --- | --- | --- | --- |
| Before (L1 groups) | 3.15 s | 11.56 s | 11.8 s |
| After the breaker, same groups | 1.75 s | 9.3 s | 9.4 s |
| L2 preview (all ~45 groups) | 3.4 s | 8.4 s | 9.5 s |
| L2 public (production configuration) | 4.8 s | 6.8 s | 7.5 s |

The L2 public run is dominated by USFWS wetlands latency on the day, 2.2 to 7.5 s. USGS karst was slow at the provider, at 12 to 15 s, and is bounded by the budget. Raw runs: `louisiana-phase2-artifacts/perf-1…4*.json`.

## 5. Validation

**Live, preview mode (13 real parcels across EBR, Tangipahoa, Orleans, St. Bernard, Ouachita, Terrebonne and others):**
- Zero `source_error` results.
- Group counts were compared with a direct count from each authority. All agree except three edge cases, each off by one feature lying on the search boundary:

  | Parcel | Group | Here | Authority |
  | --- | --- | --- | --- |
  | Tangipahoa | Roads | 6 | 5 |
  | Ouachita | EPA sites | 7 | 8 |
  | St. Bernard | Water wells | 32 | 33 |

**Live, public mode (production configuration):**
- All 16 pending groups return `not_queried` with the rights-pending label.
- Pending parishes return 403.
- The TanGIS assessment layer is hidden.
- File: `live-public-validation.json`.

**Browser tests (headless Chrome, profile kept outside the repository):**
- Viewports: desktop 1440, tablet 820 and mobile 390.
- 0 page exceptions and no horizontal scroll.
- The only console error is Mixpanel's missing local key, which predates this work.
- Screenshots: EBR tax history, permits, hazards (gated SONRIS wording), engineering and listings; Tangipahoa engineering; Caddo restricted notice.
- Results: `browser-results.json`.

**Regression and build:**
- `node --test tests/land-intelligence-*.test.cjs`: 304 tests, 299 pass, 0 fail, 5 skipped (the existing skips).
- This includes 11 new L2 tests covering:
  - source gating and the breaker;
  - per-organisation host keys and `nearShapes` opt-in;
  - personal-field exclusion;
  - EBR roll summing and NFIP tract separation;
  - Louisiana market bundles.
- `tsc --noEmit` reports 0 errors.
- The production build compiles. The parcel-inspection trace includes `data/land-intelligence/la/*.json.gz`.

## 6. Cost and infrastructure

- **$0 recurring.** No API keys, no paid tiers and no new services.
- **Snapshots** (regenerated by `npm run land:la:nfip`, `land:la:listings` and `land:la:hmda`):

  | File | Size |
  | --- | --- |
  | `la/nfip-tracts.json.gz` | 23 KB |
  | `market/la-listings.json.gz` | 38 KB |
  | `market/la-hmda.json.gz` | 32 KB |

- **NFIP snapshot detail:** 466,184 of 485,780 claims map to 1,604 tracts, as of 2026-11-16. Of those, 350,301 map to 2020 tracts; the rest are on 2010 tracts and are reported apart.
- **Artifacts:** `louisiana-phase2-artifacts/`, 6.6 MB of screenshots and JSON.

## 7. Remaining gaps and restrictions

1. **FEMA flood zones are unverified from this network** (section 2.4). Re-check from another network.
2. **Pending sources:**
   - SONRIS: 10 groups.
   - CPRA: 3.
   - LDWF: 2.
   - NSI: 1.
   - TanGIS assessment.
   - 9 parish parcel layers.

   Each is waiting on a permission reply that has not been sent.
3. **Orleans** permits, planning and footprints work in preview only, until Orleans parcels are cleared.
4. **St. Bernard sales comparables are not built.** The sales layer sits behind the St. Bernard parcel rights.
5. **Coverage gaps:**
   - Opportunity Zones: EBR only.
   - Not integrated: land loss, National Levee Database levees and LDEQ remediation sites.
6. **Overlay-only data:** sea-level rise and storm surge are map overlays only, with no per-parcel numbers.
7. **Known data limits:**
   - The CPRA subsidence unit is not stated by the publisher.
   - The three off-by-one boundary cases above.
   - The Shenandoah parcel has no roll rows and no zoning code.
8. **EBR server quirks** are documented in code:
   - `outFields=*` and `SALE_YEAR` return 0 rows.
   - `SUM_FAIR_MARKET_VALUE` is often 0 while the assessed value is filled.

## 8. Merge notes (Codex's Colorado work)

No Colorado files were edited for Colorado behaviour. These shared files are also touched here and may overlap at merge:
- The `parcel-map` route (final line).
- `LandApp.tsx` (`loadParcels`).
- `package.json` (three `land:la:*` scripts).
- `next.config.js` (trace include).
- `market-data.ts` and the two market importers: multi-state, defaulting to Colorado.

Review them together when merging; do not overwrite either side.

## 9. Approval gate

L2 stops here. Before L3, please decide:
- whether to send any of the permission drafts;
- whether to re-check FEMA from another network;
- whether to approve **Phase L3: Distressed Property Intelligence, Parcel-less Site Reports and Final Statewide Validation**.
