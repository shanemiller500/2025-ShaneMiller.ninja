# Louisiana Phase L3: distressed properties, site reports and statewide completion

**Status (2026-11-30):** complete in the `worktree-louisiana-l1` worktree.
- Uncommitted and not deployed.
- No permission request was sent.
- No Firebase or Firestore change.
- No paid API, key or subscription.

**Every acceptance criterion is met,** with three standing qualifications:
- FEMA flood zones are still unverified from this network (§7).
- Several parish sources stay preview-only until their publishers grant permission.
- Tax sales and sheriff's sales are not published anywhere as open map data, so they are links only.

Companion documents:
- [LOUISIANA_STATEWIDE_COVERAGE.md](LOUISIANA_STATEWIDE_COVERAGE.md): statewide coverage, with the machine-readable [louisiana-coverage.json](louisiana-coverage.json).
- [LOUISIANA_PERMISSION_REQUESTS.md](LOUISIANA_PERMISSION_REQUESTS.md): updated drafts, not sent.
- Evidence: [louisiana-phase3-artifacts/](louisiana-phase3-artifacts/).

## 1. Audit before changes

Colorado already had these pieces:
- a distressed-property system (notices, auctions and a calendar, from Colorado county sources);
- a pin, route and area "Location report" built on Colorado-centric sources;
- a parcel inspection pipeline.

L3 extends that pipeline rather than adding a parallel one:
- The parcel-inspection route now accepts a **study area** (a point with a radius, or a drawn polygon) in place of a parcel key.
- Site reports therefore run through the same groups, rights gates, host breaker, timeouts and 10-second budget.
- Colorado's own distress system is unchanged. Its notices panel now appears only on Colorado parcels.

## 2. Distressed properties

### Sources (research across all 64 parishes, 2026-11-30)

| Source | Records | Categories | Rights | In production |
| --- | ---: | --- | --- | --- |
| East Baton Rouge adjudicated parcels (`shrr-fsqq`) | 4,527 | Adjudicated | Public Domain (data.brla.gov) | **Yes** |
| Baton Rouge condemnations (`uu23-j77y`) | 1,168 | Condemned, including demolished and rescinded as historical | Public Domain | **Yes** |
| New Orleans code enforcement pipeline (`8pqz-ftzc`) | 44,861 | Blighted (code enforcement) | CC0 1.0 | **Yes** |
| Shreveport adjudicated property | 5,838 | Adjudicated | No licence | Preview only |
| Bossier City adjudicated property | 157 | Adjudicated | No licence | Preview only |
| NORA listings (New Orleans land bank) | 207 | Land bank | Disclaimer, not a licence | Preview only |
| Build Baton Rouge properties on hold | 243 | Land bank | No licence | Preview only |
| City of Monroe city-owned (748) and adjudicated (270), 2021 | 1,018 | Government property, adjudicated | No licence; stale, so shown as historical | Preview only |

**Not used:**
- The Caddo assessor view, which goes through a credential proxy (D4).
- The 2018 New Orleans lien-foreclosure table, which has no licence and names defendants.
- Hackathon and consultant copies.

**Not published as open map data in any parish:** tax sales, sheriff's (foreclosure) sales, vacant-property registries and government surplus lists. Every report links instead to official portals, all checked to load on 2026-11-30:
- Louisiana Tax Commission
- Louisiana Sheriffs' Association
- Build Baton Rouge
- East Baton Rouge Sheriff
- New Orleans Code Enforcement
- Jefferson and Caddo sheriffs
- HUD Home Store
- GSA Real Estate Sales

Nothing is scraped.

### Map

The left panel has a collapsible **Distressed Properties** category with eight toggles: tax sales, foreclosures, adjudicated, vacant, blighted, condemned, government surplus and land bank.
- **Icons:** each category has a canvas-drawn icon with its own colour, shape and two-letter code. Historical or unknown-status records use a dashed, faded icon.
- **Loading:** markers cluster and load for the view from zoom 12. Map-view queries do not trip, or obey, the inspection host breaker, so heavy map use cannot make parcel inspections skip a host.
- **Sources without data:** categories with no source say so, instead of showing an empty map.
- **Marker click:** opens the record in the right-hand panel, with an option to "Open a site report at this location".

### Report section

Each record shows:
- category and classification;
- the publisher's own status text;
- dated events;
- published amounts, each labelled with its meaning, such as "Published demolition cost (city record; not an amount owed unless liened)";
- the auction, or "No auction details published by this source";
- the official ID, authority and source link;
- **Last verified** (the time of the live read) and the source's own update date;
- limitations.

Records are grouped as **current**, **historical** and **status unknown**; historical ones are collapsed. The section explains when sources are pending, unavailable or not published.

Every report states that distress records are government case and tax records, not listings, and not proof that a property can be bought. Owner names, mailing addresses, legal descriptions and free-text notes are never requested.

## 3. Site Intelligence Reports (any Louisiana location)

### How to open one
- Click anywhere in Louisiana that isn't a cleared parcel or another map feature.
- Search for an address or coordinates where no cleared parcel exists.
- Use **Site report at a location**, which works anywhere.
- Draw an **Area** in Louisiana. The drawn polygon is the study area, up to 25 km².

The radius is selectable: 100 m, 250 m, 500 m, 1 km or 2 km. The choice persists between selections.

### How it is kept distinct from a parcel report
- The heading reads "Site intelligence report · location-based".
- The panel says: "Location-based report, not a parcel record. No parcel boundary, owner, acreage, assessed value or legal description is shown or inferred."
- The map draws a **dashed cyan study circle**, never the yellow parcel outline.
- Measurements are labelled "Study area (not a parcel)". Distances are to the study-area edge.
- When the parish publishes cleared parcels, the report says to zoom in and click a parcel for the parcel report.

### Contents
- **Engineering, environment and hazards:** every statewide and Louisiana group, in 12 subject areas.
- **Distressed properties.**
- **Zoning:** EBR and New Orleans; Lafayette and Shreveport in preview.
- **Parish market:** listing statistics, HMDA lending and listing links.
- **Parish coverage card.**
- **Inspect other visible layers.**

The parish is identified from U.S. Census TIGERweb, with a fallback to the parish boxes.

New statewide groups:

| Group | Source | Rights |
| --- | --- | --- |
| USACE levees within 1 km | National Levee Database: 656 embankments in Louisiana's extent | Cleared |
| USACE leveed area | 66 leveed areas, with LSAC rating and FEMA accreditation | Cleared |
| Qualified Opportunity Zone | Statewide, from HUD; replaces EBR-only coverage | Cleared |
| Parish and city zoning | Lafayette and Shreveport-Caddo | Preview only |

## 4. Map usability

- **Selections:** the map stays fully interactive with a selection open. Selecting another parcel or location replaces the report, and map filters and layers persist.
- **Deselect:** a **Deselect** button is on every report, next to the close icon.
- **Zoom-out:**
  - Clears a parcel below zoom 13, a distress record below 11, and a site report below 8.
  - Waits 3 seconds after a selection, so a fly-to that is still running cannot close the report.
  - On phones, the existing re-centre now waits for an in-progress fly-to instead of cutting it short.
- **Stale responses:**
  - Each inspection is keyed and aborted when the selection changes. The stream reader never delivers an update after an abort.
  - Tested: three taps in 0.9 s produced a report and study area for the **last** location only.
- **Progressive results:**
  - Parcel and site inspections stream group by group as NDJSON, batched every 150 ms.
  - The first findings appear in about 0.1 s, while slow providers are still answering.

## 5. Outstanding L2 research

| Item | Result |
| --- | --- |
| National Levee Database | **Integrated** (USACE's own server). The 2026-11-29 "token-gated" note applied to a different path. |
| Statewide Opportunity Zones | **Integrated** (HUD). |
| Coastal land loss | Not integrated. USGS publishes land/water change as project-area rasters and downloads, not as a queryable statewide service; hosting a raster adds infrastructure. |
| LDEQ remediation | Not integrated. LDEQ publishes remediation files in EDMS, a document system, and its GIS services are water-quality layers. EPA cleanup sites remain the screening layer. |
| St. Bernard sales comparables | Still blocked: the sales layer sits behind the pending St. Bernard parcel rights. |
| More permits and zoning | Lafayette (LCG) zoning and Shreveport-Caddo MPC zoning found and integrated as preview. LCG's own parcel layer with assessment data was found and added to the permission requests. No other parish publishes open permit data. |
| More assessment and sales records | Lafayette LCG parcels with assessment data only; pending. |
| FEMA flood zones | See §7. |

## 6. Statewide coverage

The 64-parish by 13-dimension registry is in [LOUISIANA_STATEWIDE_COVERAGE.md](LOUISIANA_STATEWIDE_COVERAGE.md), with the JSON export.

**Available in every parish:**
- site reports
- environmental intelligence
- engineering intelligence
- market intelligence

**Narrower coverage:**

| Dimension | Coverage |
| --- | --- |
| Parcels | 2 parishes available, 10 permission pending |
| Distressed properties | 2 available, 3 pending |
| Zoning | 2 available, 2 pending |
| Tax sales and foreclosures | Not published (64 of 64) |

## 7. Permissions and FEMA

Production gating is unchanged and was re-proved for L3. The server ran with `VERCEL_ENV=production` and **both preview flags set to `all`**; [l3-gating-public.json](louisiana-phase3-artifacts/l3-gating-public.json) passed 13 of 13:
- Pending distress sources (Shreveport, Bossier, NORA, Build Baton Rouge) returned `not_queried`, with no request made.
- Pending parish parcels returned 403.
- The site report left SONRIS, CPRA, LDWF, NSI and Lafayette zoning unqueried.
- Cleared sources answered.

Across all 64 production site reports, every pending group was `not_queried` in all 64.

**FEMA:**
- `hazards.fema.gov` and `msc.fema.gov` drop the TLS handshake from this machine on both of their addresses. `www.fema.gov` connects normally.
- Certificate validation stayed on throughout.
- A second check from the available cloud runtime went out through the same network: a commercial VPN (NordVPN) exit. It returned the identical result, so it is not independent confirmation.
- Most likely, FEMA's GIS hosts block the VPN exit. The group fails fast (breaker) and is labelled as unavailable.
- **To verify:** run the FEMA group with the VPN off, or from the deployed server. Esri's copy was not used.

## 8. Performance (real locations, streamed)

**Parcels** (the same 15 parcels as L2, two rounds):

| Run | First findings shown, p50 | Total p50 | Total p95 | Max |
| --- | ---: | ---: | ---: | ---: |
| L2, production config (no streaming; panel waited for the total) | 4.8 s | 4.8 s | 6.8 s | 7.5 s |
| **L3, production config** | **0.08 s** | 5.4 s | 9.1 s | 9.1 s |
| L2, preview (all groups) | 3.4 s | 3.4 s | 8.4 s | 9.5 s |
| L3, preview (all groups) | 0.04 s | 4.6 s | 10.4 s | 15.4 s* |

\* The first, cold Denver request: about 5 s of parcel geometry lookup before the 10 s inspection budget starts.

Totals rose with up to 15 more groups per Louisiana parcel and slower providers that day: EBR footprints timed out, and the USGS groundwater API returned HTTP 429 after test bursts. Users see findings almost immediately now, instead of waiting for the slowest provider.

**Site reports** (64 parishes, 250 m, Census internal points, one at a time):

| Run | Reports | Parish identified correctly | First findings p50 | Total p50 | Total p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Production config | 64 / 64 | 64 / 64 | 0.11 s | 2.4 s | 9.4 s |
| Preview (all sources) | 64 / 64 | 64 / 64 | 0.12 s | 9.1 s | 10.3 s |

Breaker refinements made during validation:
- **ArcGIS services:** self-hosted servers are now keyed per service. Slow USGS NHD had been skipping the WBD watershed on the same host.
- **Socrata datasets:** portals are now keyed per dataset. Slow New Orleans footprints had been skipping New Orleans permits and code enforcement.

## 9. The three L2 boundary discrepancies

Each case was re-checked by feature ID against the authority, using WGS84 ellipsoidal distances ([l3-discrepancies.json](louisiana-phase3-artifacts/l3-discrepancies.json)).

| Case | Feature | True distance | Search radius | Cause | Now |
| --- | --- | ---: | ---: | --- | --- |
| St. Tammany (Mandeville) water wells. L2 recorded this as St. Bernard; corrected here. | Well 103-1017 | 499.3 m | 500 m | **Geometry precision (ours).** Our spherical distance overstated it past 500 m. | **Fixed:** 33 = 33 |
| Ouachita (Monroe) EPA cleanups | Registry 110071090046 | 499.3 m | 500 m | **Geometry precision (ours)**, same cause | **Fixed:** 8 = 8 |
| Tangipahoa (Hammond) roads | Segment 476741 | 29.7 m | 30 m | **Provider behaviour.** LDOTD buffers in UTM 15N and excludes it; ours includes it correctly. | Kept: ours 6, LDOTD 5 |

Distances now use WGS84 local scales (`wgs84Scale`), accurate to about 0.01% at these radii, for points, lines and polygons. A regression test pins the 499.3 m case.

## 10. Validation and testing

| Check | Result |
| --- | --- |
| Regression (`node --test tests/land-intelligence-*.test.cjs`) | **315 tests: 310 pass, 0 fail, 5 skipped** (existing local-snapshot skips). Includes 11 new L3 tests and updated L2 source and host-key tests. |
| TypeScript (`tsc --noEmit`) | **0 errors** |
| Production build (`next build`) | **Exit 0** |
| Browser, desktop 1440 / tablet 820 / mobile 390, production config | **L3 suite 63/63** ([browser-results.json](louisiana-phase3-artifacts/browser-results.json)); **parcel and enrichment suite 46/46** ([parcels-browser-results.json](louisiana-phase3-artifacts/parcels-browser-results.json)); 0 page exceptions; only console error: the existing missing Mixpanel key |
| Live statewide | 64 of 64 parish site reports in both modes, all parishes correctly identified |
| Production gating | 13 of 13 |

**Browser coverage:**
- Site report opens on click.
- The parish is identified.
- No parcel attributes appear on site reports.
- Radius change re-runs the report.
- Rapid taps show only the last location.
- Distress markers load and cluster.
- A marker opens its record with last-verified time and limitations.
- Cleared EBR parcels open the parcel report with distress and coverage sections.
- Panning works with a selection open.
- Zoom-out clears the selection.
- Coordinate search works.
- Deselect works.
- No horizontal scroll.
- Parcels render, and the enriched parcel record opens, for East Baton Rouge, Tangipahoa and Colorado (Boulder).

**Fixed while validating the parcel panel:**
- **Duplicate transfers:** the EBR roll repeats a transfer on each component row, and Tangipahoa's assessment rows did the same. These were listed twice and caused React duplicate-key warnings; each transfer is now listed once.
- **Address and zoning enrichment:** EBR parcels without an address now get the address, existing land use and zoning from the Planning Commission address points inside the parcel (Public Domain). Where none lie inside, zoning comes from the official zoning polygon at the parcel's centre. The nearest address is named "for orientation only", never as the parcel's own address.
- **Planning and permit positions (L2 bug):** these findings were mapped at [0, 0] because Socrata "location" columns were misread. They now sit on the parcel.
- **Empty rows:** on Louisiana parcels, "Owner type" and "Data received" appear only when the parish publishes them.

## 11. Remaining limitations

1. **FEMA flood zones** are unverified from this network (§7).
2. **Pending permission (preview only).** The requests are drafted, not sent.
   - **Parcels and assessment:** 9 parish parcel layers, Lafayette LCG parcels and the TanGIS assessment layer.
   - **Distress:** Shreveport, Bossier City, NORA, Build Baton Rouge and Monroe.
   - **Zoning:** Lafayette and Shreveport-Caddo MPC.
   - **Statewide sources:** SONRIS, CPRA, LDWF and NSI.
3. **Not published anywhere:** tax sales, sheriff's sales, vacant registries and surplus lists (links only). St. Bernard sales comparables stay blocked by its parcel rights.
4. **USGS groundwater monitoring locations** returned HTTP 429 (rate limited) after the test bursts. The keyless quota is the provider's; a free key exists but is excluded by the no-API-keys rule.
5. **Site reports report what each source returns.** Dense city circles can reach a group's record cap; the group then says "partial".
6. **There is no printable site report.** The printable report remains parcel-only.
7. **The NGS survey-mark service** is sometimes slow for rural boxes (existing behaviour); it reports unavailable rather than holding the report.
8. **The Colorado statewide parcel service** twice failed to answer within its 18-second limit during the browser runs. The map said "The public parcel source did not respond". Five direct requests minutes later took under 1.2 s, and the rerun passed 46/46. The route was not changed in L3; this is provider-side.

## 12. Deployment readiness

**Ready for review; do not deploy yet.** Production builds keep every pending source and parish dark: the preview flags are ignored when `VERCEL_ENV=production`, proved live in §7. The parts that are cleared work statewide:
- site reports
- EBR and New Orleans distress layers
- levees and Opportunity Zones

**Before a production deployment:**
1. Your approval.
2. A FEMA check from a network outside the VPN.
3. A decision on the permission drafts.
4. Merge with the Colorado work (§13).

The development-only map hook `window.__landIntelMap` is set only when `NODE_ENV === "development"`.

**Build:** `next build` exit 0 ("Compiled successfully"). The `la-distress` route is built, and the parcel-inspection trace still includes `data/land-intelligence/la/nfip-tracts.json.gz`.

## 13. Merge notes (shared with Colorado development)

These shared files changed in L3. Merge them together with the Colorado session's work, and overwrite neither side.

**App and map:**
- `app/land-intelligence/LandApp.tsx`: selection model, site mode, distress category, streaming inspection, zoom-out clearing, mobile re-centre. It also overlaps with the L1 changes to `loadParcels`.
- `app/land-intelligence/MapInspection.tsx`: site and distress panels, Deselect, Colorado notices limited to Colorado, Louisiana-only row filtering.
- `app/land-intelligence/ParcelFindings.tsx`: an optional `site` mode. Parcel wording is unchanged.

**Inspection and detail:**
- `app/api/land-intelligence/parcel-inspection/route.ts`: site studies, NDJSON streaming, cache key including the preview set, `INSPECTION_VERSION` 10.
- `app/api/land-intelligence/parcel-inspection/arcgis-query.ts`: breaker and limiter keys per ArcGIS service and per Socrata dataset.
- `app/api/land-intelligence/parcel-inspection/spatial-match.ts` and `app/land-intelligence/parcel-inspection.ts`: WGS84 distance scales (these affect Colorado distances by up to about 0.3%, now more accurate), `circlePolygon`, `asGeometry`, `parcelWkt`, and the new groups.
- `app/api/land-intelligence/parcel-detail/route.ts`: EBR address and zoning enrichment.
- `app/land-intelligence/parcel-analysis.ts`: new groups in the discipline lists.

**Config:**
- `package.json`: `land:la:coverage`.

**New files:**
- `louisiana-distress.ts`
- `louisiana-coverage.ts`
- `louisiana-coverage-export.mjs`
- `LouisianaDistress.tsx`
- `inspection-stream.ts`
- `api/land-intelligence/la-distress/route.ts`
- `parcel-inspection/louisiana-distress.ts`
- `parcel-inspection/site-locate.ts`
- `tests/land-intelligence-louisiana-l3.test.cjs`
