# Distressed Property Intelligence: controlled Phase 1

**Historical phase snapshot.** Current coverage, permissions, validation and release limits are consolidated in [DISTRESSED_PROPERTY_FINAL_AUDIT.md](DISTRESSED_PROPERTY_FINAL_AUDIT.md).

**Historical Phase 1 report.** Current Boulder records, source scope and verification are in [the Phase 2 report](./DISTRESSED_PROPERTY_PHASE2.md).

Implementation/verification date: November 29, 2026 (America/Denver). App: `/land-intelligence`.

The reusable foundation is implemented locally. **No distress publication is activated.** All 11 registered sources remain disabled because the access/reuse/activation gates have not all passed. The application contains no seeded opportunities. The earlier audit's implementation stop was superseded by the user's explicit controlled Phase 1 approval; public deployment, restricted-source activation and additional costs still require approval.

## What is implemented

- A **Distressed Property** overlay in the existing map filters, using the existing Atlas/MapLibre GeoJSON source lifecycle, click handling and map key.
- A searchable property/case list and an upcoming auction agenda, sharing county, category, verification and date filters with the map. Supported categories: foreclosure notice, pre-sale proceeding, tax lien, tax deed auction, government-owned property and potential upcoming opportunity.
- Direct integration with the existing parcel inspector. Selecting a notice resolves its exact Colorado county/APN through the existing statewide parcel service and normalizer. It opens the existing inspector and polygon highlight only after identity and geometry validation. No address geocoding, nearby-parcel substitution or owner-name match is used.
- Source URL, publication date, source-effective timestamp, observation time, current verification time, case/certificate reference, parcel/account reference, evidence and prior observations.
- Separate confirmed-upcoming, historical, cancelled/resolved and current-status-unverified classifications. Court response deadlines are never auction dates. Tax-lien interests are explicitly distinguished from property ownership.
- Reusable header adapters for Boulder, Larimer, Weld, Adams, Jefferson, Broomfield, Gilpin and Grand, plus a common statewide contract for additional Colorado sources. These are **normalization adapters, not active county scrapers**.
- CSV/XLSX review and PDF text extraction through an upload-preview API. PDF text must be reviewed into structured rows; no OCR, guessed tables, AI extraction or invented dates. Scanned PDFs require transcription outside this parser.
- Source-specific server flags backed by a separate approval ledger. A flag alone cannot authorize a source. Separate capabilities govern display, storage, manual import and automation.
- Reviewed imports can persist in this browser only when the source is cleared for manual use and storage. Each read/save revalidates records and current source permission. Removing imports persists after reopening. For all presently unresolved sources, preview works but save is disabled.
- An approved shared-snapshot read contract with a 60-second process cache, atomic validation and explicit warnings. Browser clients refresh source availability every minute while the research layer or a parcel inspector is open. No background county downloader or scheduled job was introduced.

The default empty state means **coverage awaits clearance**, not that a county has no distressed properties. An APN without coordinates remains searchable; it does not produce an invented map point. Imported coordinates remain approximate and never replace the inspector's current parcel geometry.

## Live parcel verification

All four original audit identities were rechecked on November 29 against actual responses from the running local Next.js server's exact-match endpoint. Every request returned HTTP 200, one exact identity, valid polygon geometry and the expected address.

| Notice parcel ID | Exact property identity | Live parcel locator | Returned situs |
| --- | --- | --- | --- |
| 120528430007 | co:BOULDER:120528430007 | co:831761 | 1624 ADKINSON AVE, LONGMONT |
| 146329305027 | co:BOULDER:146329305027 | co:814838 | 1850 FOLSOM ST 402, BOULDER |
| 146309006005 | co:BOULDER:146309006005 | co:718102 | 4876 VALKYRIE DR, UNINCORPORATED |
| 131919001031 | co:BOULDER:131919001031 | co:730302 | 152 HIGH, JAMESTOWN |

Source: [Colorado GIS Public Parcels](https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/MapServer/0), queried through `GET /api/land-intelligence/distress/parcel?county=Boulder&parcelId=...`.

The Folsom lookup retained **unit 402**, avoiding the 119-row base-address ambiguity established in the audit. OIDs are current service locators, not durable property identities; county plus the typed APN remains the identity. These successes verify parcel identity/geometry, **not current foreclosure status, auction availability or distress-publication reuse rights**. The fourth notice remains a historical deed-auction publication in the audit.

## Access diagnosis and continued source research

The restricted shell's earlier external `EACCES` results were not proof of provider unavailability. The existing authorized local Next.js server successfully performed the four bounded official parcel queries above. The app's server route is the appropriate execution path for this permitted provider; no proxy service, credentials, alternative identity or security restriction bypass was used.

This does **not** establish that every trustee/HUD endpoint works in that server environment. No generic fetching proxy was added and no unapproved feed was activated.

The [Boulder official reports page](https://bouldercounty.gov/property-and-land/public-trustee/foreclosure/reports/) was retrieved again through the research tool. Its linked `www.bouldercountypt.org/GTSSearch/AllReports.aspx` redirected to a session-bearing reports URL that the tool could not retrieve. Treat this as a tool/path-specific failure, not a provider-wide outage.

The [Larimer official deed page](https://www.larimer.gov/treasurer/thirdparty/liens/deed) still links both published notices and [auction reports](https://www.larimer.gov/treasurer/thirdparty/liens/deed/treasurers-deed-auction-reports). The report page returned dated March 2025 links and warns that lists can change through bidding and after a rescinded sale. It is not independent confirmation that the audit's December 9, 2026 notice remains scheduled. A bounded Colorado HUD query remained inaccessible through the research tool, so HUD remains disabled.

The source-clearance requests prepared in the audit have **not been sent**. Neither public visibility nor parcel access grants reuse rights for court/trustee/tax notices.

## Status and revision rules

Source + county + case/certificate + category identifies a proceeding stream. A multi-parcel case retains each parcel; an explicit case-wide resolution applies across those references. Streams from different publishers/categories are not silently merged.

Source-effective time takes precedence over download time. Downloading an old sale list later cannot reactivate a resolved case. Contradictory statuses or dates with the same effective timestamp become unverified. A new published postponement replaces the calendar date and preserves the earlier observation. Cancelled, resolved, redeemed, withdrawn, sold, deeded, stayed and rescinded cases leave the upcoming calendar as appropriate. A passed scheduled date becomes historical with unknown outcome; the system never infers a completed sale.

?Confirmed upcoming? requires an explicitly scheduled future auction and a source-status verification within 24 hours, reduced to 2 hours within 48 hours of the date. Date-only events stop being confirmed on sale day. Potential opportunities never become confirmed solely from their future date. These are conservative display thresholds, not provider guarantees or an automated status-check service.

## Import and source activation contract

Open **Map filters and key ? Distressed Property**, or **Open property list and auction calendar**. Source coverage and file review are in the research panel.

Canonical CSV header:

```csv
case_id,county,kind,status,address,parcel_id,account,published_on,effective_at,source_url,evidence,auction_date,auction_time,response_deadline,verification,current_verified_at,amount,amount_type,longitude,latitude
```

Use ISO dates (M/D/YYYY is also accepted), timezone-bearing ISO timestamps and text APNs preserving prefixes/leading zeros. Auction time is HH:mm in America/Denver. `source_url` must be HTTPS; `evidence` must identify the publication/page/row. Amount types are `tax`, `minimum_bid` or `unknown`. A reviewer must explicitly supply a current verification timestamp to request that verification tier.

Bounds: 2 MB/file, 1,000 data rows and 50 columns; XLSX expansion 12 MB/300 entries/20 worksheets; PDF 25 pages/200,000 text characters. Workbook formulas and external worksheet references are rejected. Shared snapshots are validated atomically; one invalid row prevents that source's snapshot from being served.

Activation, after a separate approval, requires:

1. Record the actual source-specific access and intended-reuse evidence, allowed display/storage/manual/automation capabilities and review date in `distress-sources.ts`'s clearance ledger.
2. Enable only that source's `LAND_DISTRESS_<SOURCE_ID>_ENABLED=true` flag. The ledger is currently empty; setting every flag still serves zero sources.
3. For permitted manual use, review the original file, validate all rows, check the review acknowledgment and save to this browser. Preview never saves or activates anything.
4. For an approved shared snapshot, publish a local operator-managed `data/land-intelligence/distress/<source-id>.json` containing `{ "observedAt": "<ISO timestamp>", "rows": [<canonical file rows>] }`. This directory is gitignored. There is no upload-write endpoint or cloud database.
5. Verify real current identities, source lifecycle updates, rights revocation and browser behavior before any public release.

The current pilot's 1,000-observation cap is deliberate. Statewide types, IDs and adapters are reusable, but statewide continuous ingestion, archival retention, pagination and automation require a later bounded design. No statewide completeness claim is made. Browser imports are per origin/browser, not account-synchronized.

## Validation and limits

- **230/230 Land Intelligence tests passed**, including 27 new distress tests. Coverage includes date validation, status freshness, postponements/closures/conflicts, multi-parcel resolutions, filters/GeoJSON, CSV quoting, XLSX leading zeros/dates/formula and expansion rejection, permission gates, exact parcel resolution, API preview restrictions, component server rendering, MapLibre style validation/shared legend, canonical record revalidation, and the four real dated Boulder snapshot matches.
- Whole-repository `npx.cmd tsc --noEmit --pretty false` passed.
- Running local API: empty gated manifest HTTP 200; CSV preview of an audit identity HTTP 200 with one row and `canImport:false`; PDF text extraction HTTP 200 with zero inferred records and `canImport:false`. XLSX structured preview is covered by the API test.
- Four **live** parcel matches through the running local server, in addition to the snapshot tests, as recorded above.
- Desktop/mobile browser smoke checks were attempted with installed Chrome and Edge using normal headless execution and temporary profiles. Both failed before loading the application: GPU subprocess exit `-1073741790` (Windows access denied), followed by fatal ?GPU process isn't usable,? browser exit `2147483651`. Standard headless and disable-GPU configurations did not resolve it. Browser security/sandbox restrictions were not disabled.
- **Desktop/mobile layout, touch, visual map rendering and full notice-to-inspector interaction remain unverified.** Component rendering/type/tests are not substitutes. The browser check script covers 1440?1000 and 390?844, calendar, no fabricated cards, gated import, focus, panel bounds and retained controls when run in an authorized browser-capable environment. Physical-device checks also remain.
- No production build/deployment or production data-ingestion validation was performed.

Repeat checks:

```powershell
npx.cmd tsc --noEmit --pretty false
node --test tests/land-intelligence-*.test.cjs tests/land-intelligence-boulder.test.mjs
node scripts/land-intelligence/check-distress-browser.mjs
```

The browser script defaults to localhost:3000 and installed Chrome. `LAND_BROWSER_URL`, `CHROME_PATH` and optional `CDP_DEBUG=1` support another authorized local browser environment. It never starts/stops the app server, activates a source or deploys.

## Source readiness and next sequence

| Priority | Source/capability | Actual readiness | Remaining gate |
| --- | --- | --- | --- |
| 1 | Existing Colorado parcel service | Four live exact matches passed | Browser inspector flow; future APN/schema changes remain source dependent |
| 2 | Boulder court notices | Real notice identities and live parcel joins demonstrated; preview/adapter ready | Specific republication/storage/manual permission; current case status; activation approval |
| 3 | Boulder trustee/tax/deed reports | Registry and normalization/review foundation ready | Obtain actual usable status export/workbook, verify status examples and rights |
| 4 | Larimer deed publications | Actual future published notice in audit; adapter ready | Current redemption/continuance, live parcel join and reuse clearance |
| 5 | Weld foreclosure publications | Official documents recovered in audit; adapter ready | Same record/status/parcel/rights gates |
| 6 | Adams/Grand and other surrounding tax sources | Dated publications identified; adapters/source flags ready | Recent property-level samples, exact joins, reuse/automation terms |
| 7 | HUD and additional Colorado counties | Common statewide schema and extension pattern ready | Successful records, geometry/status semantics, rights and separate activation approval |

Finish the blocked browser checks first in an authorized environment. Then clear one narrow Boulder publication and bring forward a concrete source activation review containing the actual permitted rows and lifecycle evidence. Expand to Larimer/Weld and remaining surrounding counties source by source. Add automated fetchers only where their intended access/refresh rights are established; no endpoint scraping is implied by this foundation.

## Actual costs and release boundary

**Additional costs incurred: $0. Recurring data-subscription commitments: $0. New infrastructure/services/dependencies: none.** Existing `fflate`, `unpdf`, React, Atlas/MapLibre and Next.js were reused. Storage is approved local snapshots/browser storage; caches are in process. No paid API, subscription, deployment, email or records request was initiated.

Existing hosting bandwidth/compute and human review time are not measured here and should not be represented as zero total operating cost at scale. The controlled build introduces no new purchased service. Public deployment, restricted-source activation and any additional cost remain stopped pending explicit user approval.
