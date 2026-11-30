# Louisiana implementation plan

Status: **proposed; awaiting approval.** Nothing in this plan has been implemented. Sources and evidence: [audit](LOUISIANA_LAND_INTELLIGENCE_AUDIT.md), [inventory](LOUISIANA_DATA_SOURCE_INVENTORY.md).

Principles:

- Louisiana becomes another state inside the existing Land Intelligence platform.
- Reuse the existing map, inspector, sections, rights registry, snapshot pattern and test harness.
- Free sources only.
- Live authoritative queries before stored copies.
- No Firestore.
- One phase at a time, stopping after each with a report (changes, tests, live evidence, blockers).

## 1. Decisions needed from you before Phase L1

| # | Decision | Recommendation |
| --- | --- | --- |
| D1 | Rights basis for parish parcel layers that state **no licence** but are publicly served by the parish (Acadia, Calcasieu, East Feliciana, Jefferson, Ouachita, St. Tammany, Terrebonne, Tangipahoa, St. Bernard, Orleans GIS). | Treat them like the Colorado statewide layer: query live, display with attribution and a source link, **no bulk storage**, owner and mailing fields never requested. Record each as `reviewed: <date>` in `SOURCE_RIGHTS`. Alternatively, hold them behind an env flag until each parish replies (slower). |
| D2 | Owner names on screen. Present in EBR, Calcasieu, Acadia, St. Bernard and Tangipahoa. | Show owner of record only where Colorado already does (the overview line). Never request mailing addresses or taxpayer contact fields. |
| D3 | Rights basis for state sources with no stated licence (SONRIS, LDOTD, CPRA, GOHSEP, NSI). | Live query with attribution. Send short confirmation emails (drafted in Phase L0) to DENR, DOTD and CPRA, but do not block on replies, because they are public agency services. |
| D4 | Parishes behind the vendor token server (9) and consultant copies. | Do not use them. Draft permission requests to the 9 assessors in Phase L0. |
| D5 | Parcel-less parishes (27+). | Build the **point site report** (statewide and nationwide groups at a clicked point), clearly labelled "No parcel record available in this parish." |
| D6 | Scope of Phase L1 parishes. | Start with the 5 richest: Orleans, East Baton Rouge, Jefferson, St. Tammany and Calcasieu (about 826k parcels). Then add Tangipahoa, St. Bernard, Terrebonne, Ouachita, Acadia and East Feliciana. |

## 2. Target architecture (smallest change that fits)

```text
PARCEL_SOURCES (statewide)  ──┐
LA_PARISH_SOURCES (new list) ─┴─► sourcesForBounds(bounds) ─► /parcel-map ─► AtlasMap
                                         │                         (keys la-<fips>:<OBJECTID>)
                                         ▼
                              normalizeParcel(source, attrs)  ← per-source field map (data, not code branches)
                                         ▼
           /parcel-detail  ·  /parcel-inspection (+ Louisiana groups)  ·  inspection-sections SOURCE_RIGHTS
```

1. **Parish source registry** (`app/land-intelligence/louisiana-parishes.ts`, client-safe data). One entry per approved parish layer:
   - `id` (`la-22033`), parish name and FIPS.
   - `url`, `fields` and per-source **field map** (id, assessment, address, acres, land use, zoning, value, sale price/date, flags).
   - Bounds (computed once from the parish polygon).
   - CRS, paging mode (`offset` or `objectid`).
   - `rightsId`, `reviewed` date.
   - `pinned: true`, which disables catalog discovery for this state.

   The entries are added to the existing `PARCEL_SOURCES` lookup, so `sourcesForBounds`, `/parcel-map`, `/parcel-detail` and keys keep working. Keys use the existing `<source id>:<OBJECTID>` shape. A `la-` prefix test (`isLouisiana`) gates the Louisiana groups, just as `co:` gates Colorado.
2. **Generalize `normalizeParcel` / `parcel-detail` branches into field maps** for Louisiana entries only. The existing state branches stay untouched, so Colorado behaviour is unchanged.
3. **Louisiana inspection groups**, beside the Colorado ones, in a new `parcel-inspection/louisiana.ts`:
   - `laWellsGroup` (SONRIS OC/0 plus orphan inspections OC/21 and injection OC/9).
   - `laRoadGroup` / `laBridgeGroup` (LDOTD 49 / 24).
   - `laCoastalGroup` (coastal zone, coastal use permits, CPRA projects and infrastructure, oyster leases and water bottoms).
   - `laSubsidenceGroup` (CPRA raster identify at the parcel centroid).
   - `laCavernsGroup` (SONRIS caverns within a set distance).
   - `laWaterWellsGroup` (SONRIS OC/6).
   - `nsiStructuresGroup`: nationwide, so not Louisiana-gated.
4. **Property enrichments** (`louisiana-property.ts`), live, by parish:
   - EBR Socrata tax roll (`myfc-nh6n` by `assessment_no`, value columns only) and Property Information (`re5c-hrw9`: zoning, land use, districts).
   - Orleans values (GIS layer) plus permits (`rcm3-fn58` by `pin`) and code enforcement (`u6yx-v2tw` by `geopin`).
   - St. Bernard and Tangipahoa sales (validated).
   - EBR permits (`7fq7-8j7r`, by address or point).
5. **Market:** parameterize `listing-market-import.mjs` and `hmda-import.mjs` by state (`--state=LA`) to produce `la-listings.json.gz` and `la-hmda.json.gz`. `listing-market.ts` builds link-outs with the parcel's state, not "CO".
6. **Flood claims snapshot:** `nfip-import.mjs` produces `data/land-intelligence/la/nfip-tracts.json.gz` (claims count, years, paid totals by tract; no row-level data). Surfaced in the engineering section next to FEMA zones.
7. **Distress (Louisiana rules):** new reviewed sources: EBR adjudicated parcels, Orleans code-enforcement stage, NORA inventory and sales, St. Bernard `LTCStatus`, and HUD REO (already wired). Plus link-outs to the parish sheriff and tax collector and to the auction platforms. Labels follow the Louisiana process: tax lien certificate, adjudicated, sheriff's sale. No Colorado "tax lien sale / treasurer's deed" wording.
8. **Point site report for parcel-less parishes:** reuse `/report` and the statewide and nationwide groups at a point. The UI states that no parcel record is available.
9. **Discovery guard:** add the excluded hosts and orgs to `source-rights-guard.ts`, and disable `county-record.ts` / `zoning-lookup.ts` catalog discovery for Louisiana. Excluded are the Regrid-derived org, consultant orgs, the test-account org and the vendor token server.
10. **No Firebase changes.** No new environment variables, except optional rights flags if D1 is answered "hold behind flag."

## 3. Phases

Each phase ends with a stop-and-report, as in previous work.

| Phase | Scope | Main files | Exit evidence |
| --- | --- | --- | --- |
| **L0** Rights and registry (docs plus data only) | Answer D1–D6. Draft permission and terms emails (9 token parishes, the vendor server operator, DENR, DOTD, CPRA, the failed-host parishes) in `LOUISIANA_PERMISSION_REQUESTS.md`. Freeze the parish registry list. | docs | Signed-off source list. |
| **L1** Parish parcels (5 parishes) | Registry, `sourcesForBounds` integration, field maps, OBJECTID paging for Orleans, `la-` keys, "Parish" labels, `SOURCE_RIGHTS` entries, discovery guard. | `louisiana-parishes.ts`, `parcel-sources.ts`, `parcel-detail.ts`, `/parcel-map`, `inspection-sections.ts`, `source-rights-guard.ts` | Live: parcels draw and select in Orleans, EBR, Jefferson, St. Tammany and Calcasieu. Nationwide inspection groups return for each. Colorado regression suite green. |
| **L2** Statewide Louisiana groups | SONRIS wells, orphan, injection and water wells; LDOTD roads and bridges; caverns; NSI structures; coastal (CPRA, coastal zone, permits, oyster and water bottoms); subsidence. | `parcel-inspection/louisiana.ts`, `route.ts`, `layers.ts` (SONRIS and LDOTD raster overlays) | Known-feature checks: a parcel containing a known SONRIS well, a parcel crossed by a known LDOTD road, a coastal parcel inside the coastal zone. Out-of-state parcel returns `outside_coverage`. |
| **L3** Property enrichment | EBR tax roll and planning attributes, Orleans values, permits and code enforcement, St. Bernard and Tangipahoa sales (validation filters), EBR permits. Remaining 6 open parishes added to the registry. | `louisiana-property.ts`, `/parcel-detail`, sections 2, 3 and 7 | Values match the parish viewer for 5 parcels per parish. Tangipahoa outliers (placeholder prices, future tax years) filtered and tested. |
| **L4** Market and flood history | Parameterized listing and HMDA importers; NFIP tract aggregate; disaster declarations (link). | importers, `market-data.ts`, `listing-market.ts` | Snapshot sizes recorded; section 4/6 render for Louisiana; CO output byte-identical. |
| **L5** Distress (Louisiana process) | Reviewed sources (EBR adjudicated, Orleans code enforcement, NORA, St. Bernard LTC status, HUD REO); link-outs; Louisiana-specific labels. | `distress-sources.ts`, `distress-adapters.ts`, `DistressPanel.tsx` | Legal wording reviewed against R.S. 47:2154 and C.C.P. art. 2336; no record claims an auction date it does not have. |
| **L6** Parcel-less point report and coverage page | Point report for parishes without parcels; generated 64-parish coverage table shown in the map key and report. | `/report`, `MapKey.tsx`, coverage generator | Every parish shows an honest state: parcel source, restricted, failed or none. |

## 4. Estimated sizes and costs

All sources are free. Costs are infrastructure only, on the existing Vercel deployment.

| Item | Storage | Estimated size | Ongoing cost |
| --- | --- | --- | --- |
| Parish registry and coverage table | git (`app/land-intelligence/`) | under 50 KB | $0 |
| Parish parcels (about 1.13 M polygons, open parishes) | **Not stored**; live per viewport | — | $0 (Vercel function time within the current plan) |
| SONRIS wells (247,367), LDOTD roads (685,620) | **Not stored**; live per parcel plus raster overlays | — | $0 |
| NSI structures | Not stored; live per parcel | — | $0 |
| NFIP claims tract aggregate | `data/land-intelligence/la/` | estimated 0.1–0.3 MB gzip | $0 |
| Realtor and Zillow Louisiana rows; HMDA Louisiana | `data/land-intelligence/market/` | estimated 0.1–1 MB gzip each (CO equivalents are of that order) | $0 |
| CPRA Master Plan rasters (flood depth, land change) | **Not stored** in this plan | GBs (downloads) | Deferred; a raster-tile or COG decision would be needed |
| Firebase (Firestore / Storage) | none | 0 | $0 |

One-time import cost: $0. Ongoing refresh: monthly scripts (listings, HMDA yearly, NFIP every release), run locally like the Colorado importers. Size figures are estimates and will be measured and reported at each phase exit.

## 5. Testing requirements

- **Unit (existing vm harness):**
  - Registry integrity (64-parish FIPS list, no duplicate ids, every entry has `rightsId`).
  - Field-map normalization fixtures for each parish schema.
  - `la-` key routing.
  - Orleans OBJECTID paging.
  - Tangipahoa sale-validation filters.
  - Discovery guard rejects the excluded orgs and hosts.
  - Louisiana groups return `outside_coverage` for `co:` keys and vice versa.
  - Section rights parity test extended.
- **Recorded live fixtures (bounded):** one known parcel each.

  | Setting | Parishes |
  | --- | --- |
  | Urban | Orleans (French Quarter), EBR (downtown) |
  | Suburban | Jefferson (Metairie), St. Tammany (Mandeville) |
  | Rural | Tangipahoa, Acadia |
  | Coastal | Terrebonne (lower parish), St. Bernard, Calcasieu (Cameron line) |
  | Restricted | A token parish (Caddo): expect "restricted" |
  | No source | A no-source parish (Winn): expect the point report |

- **Accuracy:** compare 5 parcels per parish against the parish's own viewer for ID, address, acreage, value and sale. Compare 3 SONRIS wells against the SONRIS well profile. Record results in the phase report.
- **Regression:** the full `tests/land-intelligence-*.test.cjs` suite, plus Colorado fixtures (Boulder, Denver, El Paso local-only) unchanged.
- **Browser:** headless Chrome CDP pass (desktop and mobile) on the 9 fixture parcels: selection, Map Inspection sections, printable report, layer toggles, keyboard. Note: keep the CDP profile directories out of git (see audit §2.4).
- **Performance:** p50/p95 for `/parcel-map` at parish boundaries and `/parcel-inspection`. The 4.5 MB response cap must be respected.

## 6. Implementation checklist

- [ ] D1–D6 answered.
- [ ] L0: permission and terms email drafts; frozen registry list.
- [ ] L1: `louisiana-parishes.ts` registry (5 parishes); `sourcesForBounds` and `/parcel-map` integration; Orleans OBJECTID paging; `la-` keys and "Parish" labels; `SOURCE_RIGHTS` entries; discovery guard for excluded orgs and hosts; tests; live evidence; Colorado regression; stop and report.
- [ ] L2: SONRIS, LDOTD, NSI, caverns, coastal and subsidence groups; map overlays; known-feature tests; stop and report.
- [ ] L3: EBR, Orleans, St. Bernard and Tangipahoa enrichments; remaining 6 open parishes; viewer comparisons; stop and report.
- [ ] L4: state-parameterized listing and HMDA importers; NFIP tract aggregate; stop and report.
- [ ] L5: Louisiana distress sources and wording; legal review; stop and report.
- [ ] L6: point report for parcel-less parishes; 64-parish coverage table; browser pass; final coverage, cost and gap report.

## 7. Out of scope unless separately approved

- Paid data (Regrid, ATTOM, MLS, RentCast).
- Scraping qPublic or auction platforms.
- Storing parish parcel datasets.
- Firestore collections.
- CPRA raster hosting.
- Removing the tracked browser profiles from git (recommended, but a separate change).
