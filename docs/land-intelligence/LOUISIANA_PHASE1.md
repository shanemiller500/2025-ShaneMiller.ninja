# Louisiana Phase L1: parcel foundation and source integration

Status: **complete on branch `worktree-louisiana-l1`; uncommitted and not deployed. Awaiting approval before Phase L2 or any public deployment.**
Date: 2026-11-29. Plan and evidence: [audit](LOUISIANA_LAND_INTELLIGENCE_AUDIT.md), [inventory](LOUISIANA_DATA_SOURCE_INVENTORY.md), [plan](LOUISIANA_IMPLEMENTATION_PLAN.md), [permission drafts](LOUISIANA_PERMISSION_REQUESTS.md), [browser-profile remediation](../security/BROWSER_PROFILE_REMEDIATION_PLAN.md).

## 1. Outcome in one table

| Measure | Result |
| --- | --- |
| Parish identities and coverage states | **64 of 64**, each with an evidenced state shown on the map |
| Parish parcel layers integrated (registry, field maps, identifiers, tests) | **11 of 11** government layers, 1,134,967 parcels |
| Parish layers **live on the public site** (rights cleared, D1) | **2**: East Baton Rouge (205,820 parcels) and Tangipahoa (76,253) = **282,073 parcels** |
| Parish layers gated (rights pending; local preview only) | **9**: Orleans, Jefferson, Calcasieu, St. Tammany, Ouachita, Terrebonne, Acadia, St. Bernard, East Feliciana = 852,894 parcels |
| Live parcel checks | 13 fixture parcels in 11 parishes (urban, suburban, rural, coastal): map, record and inspection all returned 200; every compared field matched the authoritative layer |
| Regression | 293 Land Intelligence tests: 288 pass, **0 fail**, 5 skipped (the same skips as the 277-test baseline) |
| Cost | **$0**; no Firebase, database, paid API or new dependency |

## 2. Phase structure (as approved)

| New phase | Contents (from the earlier L0–L6 plan) |
| --- | --- |
| **L1: parcel foundation** (this report) | L0 rights review and drafts, L1 parish parcels for all 11 layers, the coverage states that were part of L6 |
| **L2: property, engineering, environmental** | Former L2 (SONRIS, LDOTD, NSI, CPRA, caverns, subsidence), L3 (EBR, Orleans and St. Bernard enrichment, permits) and L4 (listings, HMDA, NFIP) |
| **L3: advanced intelligence and final validation** | Former L5 (Louisiana distress process), the L6 point report for parishes without parcels (approved, D5), and the final 64-parish validation |

## 3. Parish coverage now (64 parishes)

| Coverage state shown to users | Parishes | Count |
| --- | --- | ---: |
| **Connected** (rights cleared) | East Baton Rouge, Tangipahoa | 2 |
| **Rights pending**: integrated, served only in local preview | Acadia, Calcasieu, East Feliciana, Jefferson, Orleans, Ouachita, St. Bernard, St. Tammany, Terrebonne | 9 |
| **Restricted (login)** | Assumption, Avoyelles, Bossier, Caddo, Evangeline, Grant, Iberville, Lincoln, Natchitoches, Rapides, West Baton Rouge | 11 |
| **Source failed** | Ascension, Catahoula, Iberia, Lafayette, Vernon | 5 |
| **Unverified copy only** | Allen, Bienville, Cameron, Lafourche, Livingston, St. James, St. John the Baptist | 7 |
| **Third-party copy only** | Plaquemines, Richland, St. Landry, Vermilion | 4 |
| **No public parcels** | Beauregard, Caldwell, Claiborne, Concordia, De Soto, East Carroll, Franklin, Jackson, Jefferson Davis, LaSalle, Madison, Morehouse, Pointe Coupee, Red River, Sabine, St. Charles, St. Helena, St. Martin, St. Mary, Tensas, Union, Washington, Webster, West Carroll, West Feliciana, Winn | 26 |

The map's status line names each parish in view that is not connected, and why. For example:

> "Louisiana · Bossier Parish: restricted (login) · Caddo Parish: restricted (login)."

Gated parishes say rights are pending, not "no parcels". The map key's state list reads "Louisiana · 2 of 64 parishes".

*Correction:* the audit's first tally said 12 unclear and 23 none. The real counts are 9 and 26 (7 unverified plus 5 failed above matches 9 unclear plus 3 government-host failures). The inventory and audit documents are corrected, and a unit test now checks the tally.

## 4. Rights decisions applied

**D1: what is shown.** A layer goes live only on an explicit licence or a defensible grant. Evidence (live, 2026-11-29):

- **East Baton Rouge: cleared.** The city–parish open-data portal publishes "Tax Parcel" (`ei2c-krsr`) under **Public Domain**, attributed to the EBR Parish Assessor. It is the same dataset as the map service (205,820 rows, same fields and description).
- **Tangipahoa: cleared.** TanGIS's item for `TaxParcel_A` states: "There are no limitations on how the end user may use these data except that they may not be marketed or sold to third parties, and the end user should attribute Tangipahoa Parish as the source." Shown with that attribution. The separate assessment layer (`TaxParcelAssessment_A`: values, sale prices, tax-sale flag) states no licence, so it is **not** used.
- **The other 9: pending.** They carry a disclaimer only, or nothing; quotes are in `louisiana-parishes.ts`. St. Tammany's "provided as required under the public records law" disclaims other uses and grants nothing explicitly. You may decide that the public-records basis suffices; it is not assumed.

**How the gate works:**

- Pending layers are never queried unless `LAND_LA_PREVIEW_PARISHES` lists the parish (`all` or FIPS codes) in `.env.local`. The flag is ignored when `VERCEL_ENV=production`.
- The record routes refuse a pending parcel key with HTTP 403 and the reason.
- Preview responses are sent `no-store`, so the edge never caches them.
- In preview, an amber banner says "Local preview only".

**D2: owners.** Owner of record is shown only for the 2 cleared parishes, as in Colorado. For pending parishes the owner field is **not requested at all**. Mailing-address and contact columns, present in several layers, are never requested; a test enforces this. A previewed parcel's card reads "Withheld: rights pending", not "not reported".

**D3: state and federal sources** (verified, details in [the drafts](LOUISIANA_PERMISSION_REQUESTS.md)):

| Source | Status | Basis |
| --- | --- | --- |
| LDOTD | Cleared | Its own items say "There are no use limitations of this data as provided by" LADOTD |
| GOHSEP hospitals | Cleared | "None (Public Use)" |
| SONRIS (DENR) | Request drafted | No licence found |
| CPRA | Confirmation drafted | Asks only that data be acquired from CPRA directly |
| NSI (USACE) | Confirmation drafted | Terms page unreadable |

Nothing was sent.

**D4: never used.** A new `EXCLUDED_SOURCES` list in `source-rights-guard.ts` blocks these in every state:

- the token assessor-vendor server;
- consultant orgs and the test-account org;
- Regrid-derived orgs and hosts;
- personal voter- and landowner-joined copies.

ArcGIS Online catalog discovery is **off for Louisiana**, in county-record fill and in zoning. The zoning section says that no reviewed zoning source is connected yet.

**D5:** the point site report is scheduled for Phase L3. **D6:** all 11 layers are integrated; only the 2 cleared ones are active.

## 5. What was built

| Area | Change |
| --- | --- |
| Registry | New `app/land-intelligence/louisiana-parishes.ts` (pure, client-safe). It holds the 64 parishes with TIGERweb bounding boxes and coverage notes, and the 11 parish layers. Each layer records its ID field, map and record field lists, a data field map, rights and evidence, record count and caution. It also provides the activation gate, preview flag, coverage notes and summary, and normalizers. |
| Parcel selection | `parcel-sources.ts`: `PARCEL_SOURCES` (statewide) is **unchanged**. New `activeParcelSources`, `parcelSourceById`, `registeredParcelSource` and `objectIdField`. `sourcesForBounds` adds active parish layers. `normalizeParcel` has a Louisiana branch with durable IDs `la:<parish FIPS>:<parish parcel ID>`. |
| Parish identifiers and schemas | ID fields verified live: `ID` (EBR), `FID` (Ouachita), `OBJECTID_12` (Calcasieu, which also has a non-ID `OBJECTID`), `OBJECTID` (the rest). Parish ID labels: Assessment number, Parcel ID, PIN, Planning site ID, Assessor account. Acreage text ("12.50 AC") is parsed. Record links get `https://` added (Tangipahoa, St. Bernard). |
| Server quirks handled | EBR returns nothing for `objectIds` lookups without geometry, and nothing when `SALE_YEAR` or `*` is requested. St. Bernard rejects `objectIds`. Louisiana lookups therefore use `<ID field>=<id>` (the ID is digits-only, enforced by the key regex), and EBR never requests `SALE_YEAR`. If a parish's full field list returns nothing, the record retries once with the map fields. |
| Map | `/parcel-map` keys features by each layer's own ID field and returns per-parish coverage notes. The status line shows them, and source labels read "Orleans Parish, Louisiana". |
| Record and inspection | `/parcel-detail` and `/parcel-inspection` refuse pending parishes (403). Mapped acreage is computed when the parish publishes none (12 of 13 fixtures). The Louisiana property-record block shows the parish ID, published extras (districts, ward, status code), taxes owed, caution, attribution, licence evidence and source layer. It appears in Map Inspection and in the printable report. |
| Labels | "X Parish" instead of "X County" for Louisiana. Values are labelled "as published". A Louisiana value note covers assessment ratios and the homestead exemption. EBR status AJ is glossed as adjudicated; its 4,527 count equals the Assessor's adjudicated dataset. |
| Coverage profile | Per-parish coverage rows from the field map (owner only where cleared). |
| Market | The existing Census ACS, FHFA and BPS bundle for Louisiana (`state-22`) now reaches Louisiana parcels. Tract and parish ACS and HPI were verified for all 13 fixtures. |
| Collision fixes | Colorado foreclosure links were keyed by county name only, so a Jefferson, Lincoln or Washington **Parish** parcel would have received Colorado county links. They are now state-checked. Listing searches used "CO" in every address and now use the parcel's state. |
| Foreclosure / tax-sale text | Louisiana process text: executory process and sheriff's sale, with a first sale at two-thirds or more of appraisal and no redemption; tax lien certificates since 2026-01-01 (R.S. 47:2154); adjudication. It replaces the Colorado Public Trustee text on Louisiana parcels. |
| Tests | New `tests/land-intelligence-louisiana.test.cjs`, 16 tests: registry, rights, preview gate (including the production block), no personal fields, owner withheld, schemas and IDs, key validation, 403 gate, coverage notes, exclusions, coverage profile, name collisions, summary card. |
| Security | `.gitignore` guard against browser profiles; [remediation plan](../security/BROWSER_PROFILE_REMEDIATION_PLAN.md). |

## 6. Validation (live, from this workstation)

Run on a dev server from the worktree (port 3007; your servers on 3000 and 3001 were untouched), twice:

- **Public mode (no preview flag).**
  - East Baton Rouge and Tangipahoa draw and select.
  - All 9 pending parishes return no parcels plus a "rights pending" note.
  - An Orleans record request and an Orleans inspection request both return **403**; a malformed key returns 400.
  - Evidence: [`louisiana-phase1-artifacts/live-public-validation.json`](louisiana-phase1-artifacts/live-public-validation.json).
- **Preview mode** (`LAND_LA_PREVIEW_PARISHES=all`): all 11 layers.

**Comparison with authoritative records.** Each fixture parcel was loaded through the app, then the same object was queried directly from the parish layer, outside the app:

| Fixture (setting) | Fields compared with the parish layer | Independent channel |
| --- | --- | --- |
| EBR downtown (urban), EBR Shenandoah (suburban) | Assessment, address, fair market value, assessed value, legal description, owner: **all match** | data.brla.gov `ei2c-krsr` (Public Domain): address and FMV **match**. One assessment covers 2 parcels with different addresses; noted in the parish caution. |
| Tangipahoa Hammond (urban), Kentwood area (rural) | Assessment, street, owner: **match** | TanGIS assessment layer: same assessment and address **match** (read for comparison only) |
| Orleans French Quarter (urban, preview) | Parcel ID, address, assessed value: **match**; owner withheld | — |
| Jefferson Metairie (suburban, preview) | Site ID, zoning: **match** | — |
| St. Tammany Mandeville (suburban, preview) | Assessment, address: **match** | — |
| Acadia (rural, preview) | Parcel number: **match**; owner withheld | — |
| East Feliciana Clinton (rural, preview) | PIN: **match** | — |
| Ouachita Monroe (urban, preview) | Parcel ID: **match** | — |
| Calcasieu Lake Charles (coastal, preview) | PIN, address, zoning: **match**; owner withheld | — |
| Terrebonne Chauvin (coastal, preview) | Account: **match** | — |
| St. Bernard Chalmette (coastal, preview) | Parcel, assessed value: **match**; owner withheld | — |

**Not done:** a comparison against each assessor's public web viewer by hand. The checks above compare the app with each publisher's own service, plus independent publications for EBR and Tangipahoa.

**Nationwide inspection groups** returned findings on Louisiana parcels:

- soils (13 of 13 fixtures);
- EPA facilities (12), NGS survey marks (13) and USGS groundwater sites (13);
- USA Structures footprints (11) and expansive soils (6);
- wildfire hazard (13), NCES schools (13) and NWI wetlands (2).

**FEMA flood failed on every parcel** (`source_error`): `hazards.fema.gov` refuses connections from this workstation, a known issue, so flood is **unverified** here and must be checked from a deployed environment. USGS waterways failed intermittently during the runs. The 10 `outside_coverage` groups are Colorado-only, as designed.

**Parish boundaries and dense views:**

- A Tangipahoa / St. Tammany boundary view returned parcels from both layers (84 + 465).
- An EBR / Ascension view correctly shows Ascension as "source failed".
- Dense 0.1° views of Orleans, St. Tammany and EBR each stop at the existing **5,000-feature cap** with `limited: true`. Responses were 2.8–3.2 MB (under Vercel's 4.5 MB limit) in 1.8–4.9 s.
- A view wider than 0.2° is refused (422), unchanged.

**Other states.**

- Denver returned 188 parcels and Tampa 99.
- One Denver run in the first pass returned "unavailable" after 18 s. Colorado's MapServer answered a direct query in 8.5 s while its FeatureServer took 0.55 s. That is upstream slowness, the case the concurrent Colorado session's FeatureServer fallback addresses; the rerun returned in 342 ms.

**Browser** (headless Chrome, desktop 1440×1000 and mobile 390×844; profile in the session scratchpad, never in the repository). The search, map and parcel click opened the parish record for:

- EBR: "Louisiana · East Baton Rouge Parish", the assessment number, parish record block, attribution and licence evidence link;
- Tangipahoa: district rows;
- Orleans (preview): the amber banner and the withheld-owner wording.

The Shreveport status line read "Caddo Parish: restricted (login)". There were no JavaScript exceptions and no horizontal scroll on mobile. The only console error, also shown by the Next.js dev badge, is the existing "Mixpanel token is missing" (no `.env.local` in the worktree). Screenshots of the cleared parishes are in [`louisiana-phase1-artifacts/`](louisiana-phase1-artifacts/). Preview screenshots of pending parishes were kept out of the repository.

**Build.** `next build --webpack --experimental-build-mode compile` succeeded. `tsc --noEmit` shows no errors in any Land Intelligence file; its 42 errors are all in unrelated pages that were not touched.

## 7. Performance (13 fixtures, preview mode)

| Request | p50 | p95 | Max | Notes |
| --- | ---: | ---: | ---: | --- |
| `/parcel-map` (0.004° view) | 544 ms | 840 ms | 1,186 ms | 98 KB median; 627 parcels max (Orleans) |
| `/parcel-detail` | 276 ms | 413 ms | 494 ms | Includes the polygon query for mapped acreage |
| `/parcel-inspection` | 11.1 s | 11.2 s | 11.4 s | Bounded by the unreachable FEMA service's timeout from this network; 1.0–3.5 s on fixtures where FEMA failed fast |
| `/market` | 789 ms | 935 ms | 1,414 ms | Census geocoder plus the bundled `state-22` |

## 8. Costs

**$0 added**:

- no Firestore collections, no rule changes, no Storage objects, no database;
- no paid API and no new dependency;
- no data snapshot (all parcel data is queried live from the publishers);
- no recurring subscription.

Repository growth: one 36 KB registry module, tests and documentation, plus about 2.5 MB of evidence screenshots, which can be dropped before committing if you prefer.

## 9. Coordination with the concurrent session

- All work is in the worktree `.claude/worktrees/louisiana-l1` on branch `worktree-louisiana-l1`, created from `8d931a8` (= `origin/main`). The main checkout's uncommitted changes, from the other session, were not touched.
- The three Louisiana audit documents (untracked files I wrote in the main checkout) were **moved** into the branch, so they cannot block a later merge.
- **Expected merge overlap** with the other session's uncommitted edits:
  - `app/api/land-intelligence/parcel-map/route.ts`: the final `NextResponse.json(...)` line. They add `retryable` and change `Cache-Control`; this branch adds `parishes` and labels. Combine both.
  - `app/land-intelligence/LandApp.tsx`: the parcel status line inside `loadParcels`. They add retry handling; this branch prefixes the parish note.
  - Nothing else overlaps.
- Nothing was committed or pushed.

## 10. Security findings (summary)

The three tracked browser profiles are in public history on `origin/main` (commits `d1f4dc3`, `4ed743b`). Their cookie, password, autofill and history stores are **empty**, and no credential patterns were found. Low severity: the crash dumps contain the Windows username path. [The remediation plan](../security/BROWSER_PROFILE_REMEDIATION_PLAN.md) recommends untracking them, without a history rewrite, after the other session's work lands. Nothing was deleted or rewritten.

## 11. Remaining blockers and gaps

1. **Rights:** 9 parish layers wait on publisher permission (drafts ready, not sent). The Tangipahoa assessment layer (sale prices, tax-sale flag) is awaiting TanGIS confirmation.
2. **FEMA flood** is unverifiable from this workstation; confirm from a deployment before relying on Louisiana flood results.
3. **27 or more parishes have no usable parcels** (restricted, failed, copies, none). This is addressed by the L3 point report (D5) and by permission requests to the token-server parishes.
4. **East Baton Rouge sale year** cannot be read from its map service (a server quirk). The Public Domain Socrata copy has it, for L2.
5. **Inspection latency** about 11 s here (FEMA timeout). Production latency is unmeasured.
6. **Production:** not deployed, per your instruction. Before deploying, decide on the evidence screenshots, merge with the Colorado session's work, and make sure `LAND_LA_PREVIEW_PARISHES` is unset in production (it is ignored there in any case).
7. Comparison with each assessor's web viewer by hand is still to do. The automated comparison covers the publishers' own services.

## 12. How to preview the pending parishes locally

Add `LAND_LA_PREVIEW_PARISHES=all` (or FIPS codes such as `22071,22051`) to `.env.local` and restart `npm run dev`. Pending parishes then draw with an amber "Local preview only" banner, and their owner names stay unrequested. Remove the line to return to the public behaviour.
