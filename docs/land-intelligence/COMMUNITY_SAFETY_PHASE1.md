# Nationwide Community Safety - Phase S1

Client date: **2026-11-29, America/Denver**. Scope: user-approved S1 foundation only. **S2 is not authorized and has not started.**

Implementation is present in the local working tree. Federal API verification and focused tests passed. **Browser acceptance remains incomplete:** installed Chrome and Edge exited before CDP validation could begin. Do not treat local HTTP/source checks as desktop, tablet or mobile interaction verification. No deployment was performed.

## Integrated functionality

- Dedicated **Community Safety** accordion within the existing map filters. All ordinary map sections and parcel selection remain in place.
- USGS hospitals (49), ambulance facilities (50), fire/EMS stations (51) and police stations (53), individually selectable, using the existing Atlas/MapLibre map and native clustering. Symbols use distinct category colors with H, +, F and P. Cluster labels count returned facilities, not people or response resources.
- Public facility popups use escaped DOM text and preserve the selected parcel. Names, categories, approximate coordinates, record load dates and USGS attribution are retained; addresses, staff names, contacts and narratives are never requested.
- Lazy **nearby emergency facilities** panel in the existing parcel inspector: searches about 5 km around the parcel boundary, then measures straight-line distance to the actual boundary when available, otherwise the selected point. Shows up to 12 nearest returned locations and explicitly reports any provider cap/failure. This is neither travel time nor emergency response time.
- Existing EPA layer is accessible through the new category with the same layer ID/data requests. Existing Superfund, wildfire, school and Colorado service-district findings can be toggled for a selected parcel; no duplicate source ingestion. The district control includes all existing service-district findings, not an exclusively fire-only national boundary layer.
- Original FARS adapter extended to **2023 final release** and **2024 initial release**. The selected annual year reaches the map, Colorado road detail, drawing/pin report and its printable export. Default 2024 behavior is retained.
- New bounded FARS summary: complete provider monthly aggregate counts for the viewport, separating crashes from fatalities, independent of the displayed 500-point limit. Pedestrian/pedalcyclist counts describe **first harmful event subsets**, not all involvement, road-user fatality totals or nonfatal accidents. Denver's sampled 2024 view returned 66 fatal crashes / 67 fatalities, including 17 pedestrian-first-event and 2 pedalcyclist-first-event crashes.
- Optional historical crash density uses the **existing FARS GeoJSON source**, not a second point fetch. It visualizes displayed-point concentrations; capped views are explicitly incomplete and it is not a risk score.
- A reviewed **two-record national FBI 2024 aggregate snapshot**, taken from the official FBI CDE publication: violent crime 1,221,345 estimated offenses (359.1 per 100,000); property crime 5,986,400 (1,760.1 per 100,000). Source release August 2025; population reporting coverage 95.6%, participating agencies 16,675. Labelled national estimated offenses, never allocated to states, agencies, parcels or neighborhoods. Current API and regional totals remain unconnected.
- Plain official registry entry links for NSOPW and CO, UT, WA, FL, NC, WI and LA. No automated registry queries, private residential markers, copied registrant records, person profiles or subscriptions.

## Authoritative endpoints and permissions

| Source | Endpoint / evidence | Rights / limits / operational behavior |
| --- | --- | --- |
| USGS National Structures | https://carto.nationalmap.gov/arcgis/rest/services/structures/MapServer ; feature layers 49, 50, 51, 53 | Service explicitly describes free public-domain structures data and GIS use. Anonymous bounded live reads; commercial display and short-lived cache on that basis. Not a complete/current operational station or ED inventory. Source-record LOADDATE is a loading timestamp, not a site inspection date. |
| FARS 2023 final | https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_Fatality_Analysis_Reporting_System_FinalRelease_Accidents/FeatureServer/0 | Official description verifies 2023 final and explicitly states unrestricted public use. Annual release; approximate mapped locations and missing/geocoding limitations apply. |
| FARS 2024 initial | https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_Fatality_Analysis_Reporting_System_InitialRelease_Accidents/FeatureServer/0 | Existing authoritative layer, explicit unrestricted public use. Initial release may be revised; not current-year traffic and not all accidents. |
| FBI national 2024 summary | https://cde.ucr.cjis.gov/LATEST/resources/reports/UCR%20Summary%20of%20Reported%20Crimes%20in%20the%20Nation%202024.pdf | FBI-authored federal public-domain work; printed pages 1, 3 and 10. Only two national estimates and participation metadata are transcribed. No API key, personal data or runtime polling. Estimates differ from raw reported offense counts and arrests. |
| Existing environmental / district / school layers | Existing layer and parcel-inspection registries | Existing rights restrictions retained. No publisher was newly approved by inheriting a broad federal-GIS flag. CSFS remains its existing view-only configuration. |

Rights contracts in community-safety.ts are reused by the existing SOURCE_RIGHTS registry in inspection-sections.ts. New federal map routes enforce the source-specific allowlist and rights gate. Pending FEMA/CMS/live FBI sources fail closed; no general-purpose remote URL or SQL proxy is exposed. No NOLA, municipal crime or NERIS source was activated.

National USGS coverage does not depend on the app's parcel-state list and can support future states wherever the federal inventory contains records. The current main branch still lists six statewide parcel adapters; Louisiana's separate parish worktree was not merged or modified. Federal facility/FARS reads were nevertheless verified in Louisiana independently of parcel availability.

## Actual records checked in all seven states

[Raw read-only validation evidence](community-safety-s1-artifacts/live-records.json) records exact bounds, HTTP statuses, returned counts, unique IDs, named records, payload sizes and local route durations. There were **14 viewports, 56 facility requests and 28 annual FARS summary requests**. All returned HTTP 200. Facility results contained **480 records in total across these queries**, with no duplicate IDs within any response and no transfer-limit flags. These are bounded sample counts, **not statewide or nationwide dataset totals**.

| State | Sample | Police | Fire/EMS | Ambulance | Hospital | Fatal crashes 2023 | Fatal crashes 2024 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Colorado | urban - Denver | 19 | 37 | 6 | 15 | 82 | 66 |
| Colorado | rural - Alamosa | 2 | 2 | 1 | 1 | 0 | 2 |
| Utah | urban - Salt Lake City | 13 | 28 | 4 | 15 | 39 | 32 |
| Utah | rural - Moab | 2 | 3 | 1 | 1 | 2 | 2 |
| Washington | urban - Seattle | 6 | 35 | 1 | 9 | 31 | 42 |
| Washington | rural - Forks | 1 | 0 | 0 | 1 | 0 | 2 |
| Florida | urban - Tampa | 8 | 26 | 1 | 8 | 64 | 70 |
| Florida | rural - Clewiston | 2 | 1 | 1 | 1 | 4 | 0 |
| North Carolina | urban - Raleigh | 6 | 21 | 7 | 6 | 38 | 30 |
| North Carolina | rural - Boone | 2 | 6 | 2 | 1 | 5 | 1 |
| Wisconsin | urban - Milwaukee | 18 | 30 | 9 | 7 | 61 | 58 |
| Wisconsin | rural - Ashland | 4 | 2 | 1 | 1 | 1 | 1 |
| Louisiana | urban - New Orleans | 17 | 62 | 1 | 15 | 66 | 63 |
| Louisiana | rural - Natchitoches | 2 | 7 | 0 | 2 | 5 | 5 |

Returned category totals across the sample queries: {"police":102,"fire":260,"ambulance":35,"hospital":83}. A zero means no record was returned within those exact bounds, not no service or no emergency risk. Rural/urban labels describe the selected test places, not a formal Census classification.

The direct shell cannot reach external datasets (socket EACCES). The already-running authorized local application can perform normal server-side provider reads, and its bounded routes supplied the actual federal responses above. No provider authentication or terms restrictions were bypassed. Official metadata was also checked through browsing.

## Historical behavior and limitations

The shared historical control presents previous 30 days, 90 days, 12 months, five years, custom years and published years. Recent daily periods and a complete trailing five-year interval are **disabled** for the connected annual FARS releases. Custom selection is one actual published calendar year (2023 or 2024); unsupported years/ranges are rejected server-side. No current period silently falls back to 2024. Facility layers are inventories with source dates, not historical event feeds. The FBI card separately fixes its actual 2024 national release and is not changed by the FARS control.

Additional annual FARS archives were investigated. An official 2023 final endpoint was verified and enabled. Broader merged/park-related and third-party services were not assumed to be authoritative, licensed national accident releases. The original PEDS field is now labeled internally as nonmotorists; it is **not** exposed as a precise pedestrian count. Full pedestrian/cyclist involvement would require verified person/auxiliary classifications and is not claimed.

Full safety integration into the shared eight-section parcel report remains S3. The S1 nearby-facility panel explicitly says those results are not yet part of that printable report. Existing drawing/pin and road FARS consumers do carry the selected year and release. No subjective neighborhood/resident safety score or housing recommendation was added.

## Registry verification

Verified official entry pages and the provider notices that were readable on this audit date:

| Jurisdiction | Link | Check / limitation |
| --- | --- | --- |
| National | https://www.nsopw.gov/ | FAQ and conditions: browser-only search, no public API; plain links permitted. https://www.nsopw.gov/faqs and https://www.nsopw.gov/conditions-use |
| Colorado | https://apps.colorado.gov/apps/dps/sor/search-agreement.jsf | Readable agreement, anti-harassment rules, accuracy and public-coverage exclusions. User accepts on the provider site. |
| Utah | https://bci.utah.gov/offender-registry/ | Official DPS/BCI entry confirms provider link and current disclaimer/53-29-404 reference. No automatic search or enrollment. |
| Washington | https://www.waspc.org/sex-offender-information | Official WASPC entry confirms WASOR. Downstream search/conditions remain for the user to review on that provider. |
| Florida | https://offender.fdle.state.fl.us/offender/sops/search.jsf | Readable official search notice, neighborhood-search navigation and misuse/accuracy restrictions. |
| North Carolina | https://www.ncsbi.gov/Services/Sex-Offender-Registry | Official SBI entry confirms registry/statistics links. No personal search or bulk file requested. |
| Wisconsin | https://wistaysafe.gov/ | Official DOC registry entry identified; current page was not machine-readable. Full current provider-condition content remains unverified; provider handles consent before searches. |
| Louisiana | https://lsp.org/community-outreach/sex-offender-registry/ | Readable LSP conditions, agreement gate and reporting-lag disclaimer. No gate accepted or search performed. |

These are verified official entry links, not a claim that every downstream geographic search and every provider condition was fully browser-tested. Links send no parcel address or user search automatically. No result records are retained in app data, logs or reports.

## Pending sources - not activated

- FEMA Open Shelters: readable public schema at https://gis.fema.gov/arcgis/rest/services/NSS/FEMA_NSS/MapServer/0 . Contributor reuse and actual operational freshness were not sufficiently established; official link only. No live availability/occupancy claim and no shelter population/medical needs collection.
- CMS Hospital General Information: https://data.cms.gov/provider-data/dataset/xubh-q36u . Pinned release/export schema and facility identity join remain unverified, so no ED-capability overlay or real-time availability claim. Existing USGS hospital points are still useful.
- FBI live national/state/agency API: official CDE UI and API documentation route were investigated but readable current endpoint/authentication/participation contracts were not established. The approved federal report snapshot above is the integrated alternative. State/agency geography remains an official link; neighborhood coverage is unavailable.
- Municipal crime, property unsafe/condemnation notices, emergency performance and additional district boundaries remain S2 or later and visibly marked pending. NOLA commercial-reuse restriction remains honored; no rows ingested. NERIS full terms/retention remain unresolved and no source is activated.

## Architecture, performance and cost

No Firebase changes, database, new package, subscription, account registration, message, import daemon or deployment. No raw event histories or personal registry snapshots were written. The tiny FBI summary does not justify a compressed snapshot pipeline or database.

New facility requests validate geographic bounds (at most two degrees per dimension), hardcode the four allowed categories, request only five public fields and cap responses at 500 features. Invalid/out-of-bounds geometries are excluded. Source failures remain explicit unknown coverage; they do not become cached zeros. Counts/IDs were checked against real responses, including the source's lowercase attribute names.

The shared federal query helper limits concurrent upstream safety requests to four, deduplicates identical in-flight requests, caches successful bounded replies (128 entries; facilities one hour / FARS ten minutes), limits decoded response size to 2 MB, times out provider fetches after 12 seconds and honors provider cooldowns/Retry-After. Client viewport requests are debounced 350 ms, abort superseded consumers and ignore obsolete results. An already-shared upstream request may finish to populate its short-lived cache; no durable writes occur. These caches are process-local, not shared across serverless instances. CDN cache headers complement them.

Observed facility-route durations across the 56 sample calls: min 98 ms, median 128 ms, p95 2830 ms, max 2907 ms. Largest facility response 34031 bytes. These local measurements include mixed cache/compile states; no production cold-start or load SLA is established.

Dataset subscriptions and API fees: **$0**. No incremental database cost is required. Hosting/egress still depend on the existing plan/allowances; free data does not guarantee free hosting at scale. No billing or paid infrastructure was enabled.

## Validation performed

- Thirteen new behavioral tests passed (including aggregate independence, error semantics and recovery): fail-closed rights, registry-link structure, lowercase field normalization/privacy, bounds/category validation, truncation/geometry handling, cache/in-flight deduplication, provider cooldown, unsupported historical periods, FARS source/year/date semantics and native cluster/density source configuration.
- Phase 5 and S1 contract suites in the final Land run: 23 passed, preserving the original default 2024 FARS request behavior.
- TypeScript no-emit checks passed; final output is retained in [TypeScript result](community-safety-s1-artifacts/typescript.txt).
- Real USGS/FARS HTTP records across all seven states: evidence and counts above; no mocks used for those measurements.
- Local /land-intelligence returned HTTP 200 after changes. This is a route/compilation check, not visual runtime verification.
- Desktop/tablet/mobile CDP script is provided at scripts/land-intelligence/check-community-safety-browser.mjs. Chrome and Edge attempts exited with code 2147483651 before verification. [Failure evidence](community-safety-s1-artifacts/browser-unavailable.json). **No browser, touch, cluster-click, parcel-click, responsive-layout or screenshot success is claimed.** An authorized working browser/CDP session remains required.
- Full repository regression completed over all 125 .test.cjs/.test.mjs files, including S1, using fresh per-file processes and a 60-second per-file limit. Results: **1,038 passed, 19 failed, one file timed out**. All failures/timeouts are in Dinosors suites. This is not a clean repository regression pass. No Dinosors source or test file was changed; the baseline cause of those failures was not established by this work. The initial unbounded run and an in-process-timeout attempt were interrupted when they did not terminate; the final process-isolated run attempted every file.
- Final Land Intelligence regression: **328 passed, zero failed**, across 33 files. See [Land regression log](community-safety-s1-artifacts/land-regression.txt), [full regression summary](community-safety-s1-artifacts/regression-summary.json), [per-file status](community-safety-s1-artifacts/regression-status.json), and [complete output](community-safety-s1-artifacts/regression.txt).

## Workspace and scope

Initial main working tree was clean at committed baseline e453e46. Creating a separate Git worktree was attempted but Git metadata writes were denied when creating the branch lock; no permission escalation was available. Scoped S1 edits therefore remain in the current working tree. The locked Louisiana worktree was not modified, merged or checked out. No distressed-property business logic or data bundle was edited.

This S1 implementation does not authorize S2. **Stop here for review.** Remaining source-permission and browser acceptance limits must stay visible; implementation presence must not be reported as fully validated release readiness.

## Full regression exceptions

| Test file | Failed assertions/tests | Process timeout |
| --- | --- | --- |
| tests/dinosors-courage.test.cjs | 5 | No |
| tests/dinosors-dragonraid.test.cjs | 1 | No |
| tests/dinosors-keepers.test.cjs | 1 | No |
| tests/dinosors-land-deposits.test.cjs | 1 | No |
| tests/dinosors-lavawalls.test.cjs | 1 | No |
| tests/dinosors-megagate.test.cjs | 1 | No |
| tests/dinosors-move.test.cjs | 2 | No |
| tests/dinosors-mountains.test.cjs | 1 | No |
| tests/dinosors-people.test.cjs | 0 | Yes; unfinished tests are not counted as passed |
| tests/dinosors-sonic.test.cjs | 1 | No |
| tests/dinosors-snowlands.test.cjs | 2 | No |
| tests/dinosors-treefolk.test.cjs | 1 | No |
| tests/dinosors.test.cjs | 2 | No |

Reproduce the bounded complete run with `node scripts/land-intelligence/check-community-safety-regression.mjs`. This runs each file in a fresh process using `--test-isolation=none` within that process, with at most two files running and a 60-second file deadline. It changes no application data.
