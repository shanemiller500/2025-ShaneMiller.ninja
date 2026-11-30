# Distressed Property Intelligence: Phase 4

**Historical phase snapshot.** Current coverage, permissions, validation and release limits are consolidated in [DISTRESSED_PROPERTY_FINAL_AUDIT.md](DISTRESSED_PROPERTY_FINAL_AUDIT.md).

**Historical Phase 4 report.** Subsequent user-approved county work is documented in [DISTRESSED_PROPERTY_PHASE5.md](./DISTRESSED_PROPERTY_PHASE5.md). Source restrictions and the browser blocker remain in force.

Implementation and validation: November 29, 2026 (America/Denver). App: `/land-intelligence`.

**Implemented locally: browser watchlists, incremental observation tracking, monitoring filters, evidence-based lifecycle labels and permission-gated refresh coordination. Browser signoff remains blocked. No automated distress feed is authorized or active.** No public deployment or Phase 5 work occurred.

## Audit of Phases 1–3

Read the three phase reports and inspected the record model, permission ledger, adapters, import path, source store, hook, map/list/calendar and inspector before edits. All **54 existing distress tests passed** before Phase 4 changes.

The existing architecture already supplied immutable dated observations, effective-time reconciliation, explicit case-wide closure handling, county adapters, import preview/revalidation, exact parcel joins, clustering, shared filters, calendar modes and source safeguards. These remain the foundation. The gaps were persisted watch references, discovery/change metadata, retained monitoring observations and source-specific refresh health/backoff. Existing authentication, parcel detail, zoning, comparable-sales and other Land Intelligence services were retained.

## Completed functionality

- **Watch properties** from the existing discovery cards or parcel inspector. One county/APN watch covers all connected observations for that parcel. Save/remove survives storage round trips; browser storage events trigger reloading in other open tabs. Watch controls reread storage before changing a watch. No new database or account service.
- **Browser-local monitoring ledger:** first-seen time, immutable published observations and explicitly dated verification. Content fingerprints prevent repeated downloads, unchanged reimports, GIS updates and status-verification checks from creating duplicate proceeding events. Historical observations survive later snapshot omissions when their source permits retention. Missing data never resolves a case.
- **Shared monitoring filters:** watched properties, new to this browser in seven days, additional evidence observed in seven days and changed auction schedules. They compose with existing county/type/status, valuation, financial and 7/30/60/90-day auction filters. One filtered result set drives map markers/outlines and the list/calendar; the inspector continues to show available property history.
- **Evidence-based lifecycle:** published foreclosure proceeding, approaching published court response deadline, explicit awaiting-authorization status, scheduled/postponed/cancelled auction, reported sale/deed, redeemed/resolved/withdrawn/stayed/rescinded and unverified current status. A motion or elapsed deadline does not establish authorization or a completed foreclosure. “New to this browser” is tracking metadata, not a claim that a case was newly filed. Initial import of several historical observations is not treated as a newly changed proceeding.
- **Expanded source-event history** includes effective/publication/observation/verification dates, published auction dates and times, response deadlines, separately classified amounts, explicit whole-case scope, evidence and source links. It states that connected history is not a complete court or title history.
- **Reusable source refresh coordination:** capability gates run before adapter execution or pending-data reuse; concurrent checks coalesce; failures use exponential retry delays; supplied retry-after periods are honored. Health distinguishes reviewed reloads, snapshot reads and automated adapters. The existing 60-second source cache and five-minute parcel cache remain in use.
- **Manual review path retained:** CSV/XLSX/PDF preview and source-specific permission checks. Saving permitted structured rows enters the same monitoring path. PDF extraction is preview-only. None of the unresolved provider sources gains import/save rights in this phase.
- **Storage/error states:** versioned bounded ledger (1,000 observations, 1,000 watch references, 2 MB serialized text limit), canonical revalidation, permission revocation checks, readable storage/full-history errors and clear controls. Geometry and valuation context are excluded from monitoring storage. Corrupt storage is not silently overwritten; watches require a reset if monitoring storage is invalid. Clearing resets browser tracking; current permitted records can be observed again on later refresh.

The finite read-only Boulder corpus is rechecked against the current server corpus when loading saved observations. Edited browser storage cannot add properties, change statuses or manufacture a current verification for it. Production and disabled-source gates still apply before records can be displayed.

## Actual data coverage

Live recheck at **2026-11-29 23:33:48 UTC** (16:33 Mountain): **8 observations, 7 unique parcel identities, 8 matched observations, 7 map points and 7 parcel outlines, 0 confirmed upcoming auctions**. No additional opportunities were fabricated or imported during validation.

| Coverage | Actual records |
| --- | --- |
| Published Rule 120 foreclosure-related proceedings | 6; current case status unverified |
| Historical treasurer's-deed auction publication | 1; July 9, 2026 schedule, outcome unverified |
| Historical tax-lien sale publication | 1; reports December 1, 2017 certificate sale, not property ownership |
| Confirmed upcoming foreclosure or deed auctions | 0 |
| Current delinquency notices, new tax-lien offerings, government inventory, verified short sales or bank-owned listings | 0 connected records |
| Current minimum bids, asking prices or payoff quotes | 0; original loan principal is not substituted |

All seven live exact matches and the existing parcel-detail API returned HTTP 200:

| Boulder APN | Existing parcel locator | Property / observations |
| --- | --- | --- |
| 120528430007 | co:831761 | 1624 Adkinson Ave / 1 |
| 146329305027 | co:814838 | 1850 Folsom St **402** / 1 |
| 146309006005 | co:718102 | 4876 Valkyrie Dr / 1 |
| 146312231004 | co:851111 | 5154 Buckingham Rd, notice condominium **4J** / 1 |
| 146528324002 | co:765144 | 2544 Cowley Dr / 1 |
| 119702000029 | co:714882 | 8451 Peak to Peak Hwy 7 / 1 |
| 131919001031 | co:730302 | 152 High, Jamestown / 2 |

Exact GIS identity is separate from notice association. Peak to Peak retains its weaker reviewed-address association and unreconciled full legal extent. The Buckingham GIS situs omits its unit; the reviewed notice retains it. Property types remain unclassified where the parcel provider does not supply a supported classification. No actual multi-parcel sale is invented; synthetic regression cases validate multi-parcel and case-wide behavior.

## Source permissions and automation scope

| Source group | Display/storage | Manual extension | Automated collection | Production |
| --- | --- | --- | --- | --- |
| `boulder-reviewed-facts` | Finite reviewed facts in development only | Disabled | Disabled | Hard disabled |
| Original 11 provider sources | Disabled pending established access/reuse/activation | Disabled | Disabled | Disabled |
| Existing Colorado parcel service | Existing exact parcel enrichment/inspection path retained | No distress-feed permission implied | Existing bounded GIS requests/cache only | Existing parcel safeguards retained |

The factual-corpus basis remains the reviewed facts/expression distinction and public-access provisions documented in Phase 2 and the source ledger. It is **not** a blanket notice/PDF license or permission for bulk court/provider collection. No new rights were established, no provider was activated and no source restrictions were weakened. **Zero distress sources are cleared for automatic publication discovery.**

Consequently, refresh currently reloads the finite reviewed corpus and parcel context. It does not scrape court postings, fetch trustee/tax inventories, discover new provider filings or verify current auction status. The refresh coordinator supports an explicitly cleared adapter later; it does not automatically interpret a feature flag as permission or grant an adapter access. No scheduler, paid API, background notification service or continuous monitoring while the app is closed was added.

Historical retention and change reconciliation are incremental within the existing 1,000-observation review scope. This is a reusable foundation, not demonstrated statewide data throughput. Browser-only storage does not provide cross-device sync, durable server backups or notifications. Source outages hide unavailable records rather than advertising stale confirmed opportunities; retained allowed observations and watch references do not establish current availability.

## Validation and artifacts

- **269/269 full Land Intelligence tests passed**, including **70 distress tests** (16 new Phase 4 tests). Repository TypeScript check passed. Browser-script syntax and tracked diff whitespace checks passed.
- Tests cover new observations, repeat downloads, first-import baseline history, incremental revisions, changed dates, cancellations, missing reports, source revocation/production gates, finite-corpus tampering, watch save/remove storage round trips, malformed/full storage, lifecycle evidence, coalesced checks, synchronous/asynchronous source failures, recovery and rate-limit retry-after periods.
- Actual-data tests preserve all eight observations and seven identities across monitor serialization/reload; separate live checks verify all seven geometries and existing inspector API identities, including Folsom unit 402. This is API/source verification, not browser interaction verification.
- Static rendered-DOM checks cover accessible control names, watch pressed states, inspector controls, unique IDs, disclosures, existing bounded rendering and design-token contrast. These are not full WCAG or assistive-technology signoff.
- Full-run preparation of 1,000 test-only records: **7.83 ms median / 23.56 ms p95** for existing projection/filter/map helpers. Monitoring merge + projection + monitoring filter: **17.10 ms**. These are local CPU checks, not browser frame-rate measurements.
- Four development manifest requests measured **566.99, 20.32, 30.93 and 41.97 ms**, response **40,049 bytes**. Small-sample development/cache timings do not establish production throughput.

Artifacts: [regression summary](./phase4-artifacts/regression-summary.json), [full regression output](./phase4-artifacts/regression-tests.txt), [live seven-parcel validation](./phase4-artifacts/records-validation.json), [discovery counts and timings](./phase4-artifacts/discovery-metrics.json), [browser attempt result](./phase4-artifacts/browser-results.json), [Chrome attempt](./phase4-artifacts/browser-chrome-results.json), [Edge attempt](./phase4-artifacts/browser-edge-results.json).

## Browser blocker and remaining checks

Fresh managed Chrome and installed Edge attempts both exited before verification with **2147483651**. No desktop, tablet or mobile interaction tests passed and **no screenshots were captured**. No connected document/browser session or responding local debugger on checked ports 9222/9223/9333 was available. The supplied `localhost:3000` and `10.5.0.2:3000` URLs identify the application, not a CDP browser endpoint. Existing browser security was preserved.

The existing browser runner was extended for actual property watch/save, watched-map synchronization, reload persistence and removal persistence, alongside Phase 3 cluster/marker/condominium selection, calendar navigation, responsive layout, accessibility-tree and existing-tool checks. Those assertions are implemented but remain **unexecuted successfully**. Storage round-trip unit tests do not replace real browser persistence testing.

For an authorized separate Chrome profile started outside the blocked runner:

```powershell
& 'C:\Program Files\Google\Chrome\Application\chrome.exe' --no-first-run --remote-debugging-address=127.0.0.1 --remote-debugging-port=9222 --user-data-dir="$env:TEMP\land-intel-review-browser" http://localhost:3000/land-intelligence
```

Then point the test runner to the actual browser debugger:

```powershell
$env:LAND_BROWSER_CDP_URL='http://127.0.0.1:9222'
node scripts/land-intelligence/check-distress-browser.mjs
```

The runner uses its own test tab and writes genuine captures into `phase4-artifacts/` when successful. Desktop 1440×1000, tablet 820×1180 and mobile 390×844 screenshots, keyboard/touch behavior, browser persistence, WebGL performance and real map/list/calendar interactions remain review requirements.

## Costs and next gate

**Additional incurred costs: $0. Recurring data-subscription commitments: $0. New dependencies, purchased services, databases and infrastructure: none.** Existing local hosting/compute and human review time are unmeasured. Browser persistence uses existing localStorage; refresh reuses existing caches and APIs.

Maximum currently permitted functionality is local, evidence-backed monitoring of the reviewed corpus with exact parcel context and gated manual/adapter extension. Wider current discovery remains blocked by source access/reuse clearance; browser signoff remains blocked by execution access. These are outstanding limitations, not completed features.

**Stopped before Phase 5 — Surrounding County Expansion.** User approval is required before Phase 5, public deployment, restricted-source activation or paid services.
