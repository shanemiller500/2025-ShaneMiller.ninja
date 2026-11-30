# Community Safety - Phase S2

Client date: **2026-11-29, America/Denver**. Provider evidence uses UTC timestamps, including November 30 UTC. Scope: the user's attached S2 authorization. **No S3 work or deployment is authorized by this document.**

The existing repository and branch were used. The original audit, source inventory, implementation plan and S1 report were reviewed. Existing S1 changes were preserved. No new branch/worktree, Firebase/database change, dependency, paid API, public deployment or external communication was introduced. Louisiana's separate worktree and Colorado distressed-property data/business logic were not modified.

## Actual implementation

- Removed parcel navigation locks, intercepted wheel/pinch/keyboard handlers, the message telling users to close the inspector to zoom, and the CSS hiding map controls during parcel selection. Normal pan, drag, zoom and filter controls remain available.
- Retained initial framing on an explicit parcel selection and the explicit Back to selected property action. Provider refreshes and window resizing do not continually recenter the map. Selecting a different parcel replaces the current parcel without closing the inspector first.
- Zooming below the existing parcel layer threshold, **14**, clears selection/highlights, closes the parcel inspector, clears comparables/finding selection and aborts obsolete parcel work. It leaves active map filters untouched. An additional guard prevents an obsolete identify response from reopening an inspector.
- Prominent **Official Sex Offender Registry** disclosure near the top of the left Community Safety category. All seven state entries and NSOPW remain ordinary external links.
- One expandable **Community Safety** section in the existing right-hand parcel inspector replaces the standalone nearby-facilities panel. It contains the relevant registry, a separate property address/copy action, Search Near Selected Parcel, lazy nearby facilities, available municipal statistics and code-case screening, and a link to existing engineering findings. It does not duplicate those findings or block ordinary property records.
- Seattle public-domain reported-offense and distinct police-call aggregates, mapped to the official published MCPP neighborhood polygons. Individual offense/call locations are never retrieved or displayed.
- Seattle property-offense history for 2023, 2024 and 2025 in the parcel safety section, using the existing point-in-polygon helper against the neighborhood containing the selected point. This is neighborhood context, never a count assigned to the property.
- Denver official annual citywide category statistics and published neighborhood property-offense statistics, displayed as tables. No unverified Denver neighborhood geometry or parcel-to-neighborhood assignment is invented.
- Seattle nearby code-enforcement case screening with official statuses, case dates and inspection results. No narratives, contacts or owner names are requested. These results are explicitly **not confirmed parcel matches or current unsafe-building orders**.
- S1 facilities, FARS, national FBI snapshot, EPA and existing environmental/fire-district/school integrations remain available. State/municipal dashboards are clearly distinguished from connected data.

## Integrated source inventory and permissions

All new source reads are anonymous and free. The existing source-rights registry includes the new contracts; the routes enforce rights gates. Seattle offense/call/code metadata is checked for `PUBLIC_DOMAIN` before retrieving aggregates/cases. A changed license fails closed, subject to the existing one-hour metadata cache. Export into the printable parcel report is **not enabled** for the new sources.

| Publisher/source | Verified endpoint, fields and geography | Rights, dates and integration |
| --- | --- | --- |
| Seattle Police, reported crime | [Dataset](https://data.seattle.gov/Public-Safety/SPD-Crime-Data-2008-Present/tazs-3rd5); `/api/views/tazs-3rd5.json`; `/resource/tazs-3rd5.json`. Aggregate `count(distinct offense_id)`, grouped by `neighborhood`, filtered by `offense_date`, official category/NIBRS codes. No address, coordinate or personal fields. | Live metadata: `PUBLIC_DOMAIN`. Commercial display, aggregate processing and temporary caching permitted on that basis. Daily/revised reports; online/telephone approval delays can reach two weeks. Connected years: 2023–2025. Distinct reported offense identifiers, not distinct incidents/arrests/convictions. |
| Seattle Police, calls | [Dataset](https://data.seattle.gov/Public-Safety/Call-Data/33kz-ixgy); metadata/API paths as above with `33kz-ixgy`. Aggregate `count(distinct cad_event_number)`, `dispatch_neighborhood`, `cad_event_original_time_queued`. | Live metadata: `PUBLIC_DOMAIN`. Rows can describe multiple responding units; counting rows as calls would overcount. Distinct CAD events are counted within each published neighborhood. No response-time claims or unit-level response records are imported. |
| Seattle Police GIS, MCPP | [Official layer](https://services.arcgis.com/ZOyb2t4B0UYuYNYH/arcgis/rest/services/MCPPs_WebMerc/FeatureServer/0); item `c1656fa1a86e4e1eab8b7a4a0aa727e6`, owner `SPDGIS_Admin`. Only `neighborhood` and polygons; Web Mercator source, requested EPSG:4326 at five decimal places. | Official city Open Data boundary publication; [Seattle Open Data policy](https://seattle.gov/documents/Departments/Tech/OpenData/COS_OpenDataPolicy.pdf) permits commercial/noncommercial reuse. Item's accuracy disclaimer preserved. Published boundary version 2023; no claim of historical boundary reconstruction. Names must match exactly after case/whitespace normalization; unmatched areas omitted. |
| Seattle SDCI, code cases | [Dataset](https://data.seattle.gov/d/ez4a-iug7); `/api/views/ez4a-iug7.json`; `/resource/ez4a-iug7.json`. `recordnum,recordtypemapped,recordtypedesc,opendate,lastinspdate,lastinspresult,statuscurrent`. Provider-side `within_circle(location1, lat, lng, 50)`; coordinates never returned. | Live metadata: `PUBLIC_DOMAIN`. Up to 25 cases within 50 m of the selected point, with a 26th row used to detect a cap. All available history, ordered by opening date. Includes complaints and closed/historical cases. Not a certified current condemnation/demolition/unsafe-order feed. |
| Denver Police, crime | [Official table 44](https://services1.arcgis.com/zdB7qR0BtYrg0Xpl/ArcGIS/rest/services/ODC_crimes_incl_sex/FeatureServer/44). ArcGIS statistics only: `count(offense_id)`, grouped by `offense_category_id` or `neighborhood_id`; `is_crime=1`; fixed annual pattern on string `first_occurrence_date`. No geometry, address, victim or coordinate fields. | [Denver GIS catalog policy](https://www.denvergov.org/Government/Agencies-Departments-Offices/Agencies-Departments-Offices-Directory/Technology-Services/Functions/GIS): CC BY 3.0. The [official crime-map guide](https://qa.denvergov.org/files/assets/public/v/1/police-department/documents/crime-information/denver-crime-map-help-guide.pdf) identifies crime as that catalog source. Attribution and our count-banding modification are displayed. Table disclaimer reviewed. Weekday updates; previous five calendar years plus current year. Connected fixed years 2023–2025. Counts are offense records and may contain victim-related repetition, **not distinct incidents**. |

Source calendar-date filters use the publisher's floating calendar values, without an invented UTC conversion. Source metadata timestamps are load/update dates, not proof that reporting is complete through that date. Seattle returned live source-update timestamps on November 29 UTC. Dataset-wide row totals and formal completeness percentages were not acquired; the counts below describe **actual returned aggregate areas/categories and bounded property cases**, not total offenses or nationwide inventories.

## Enabled filters and historical/privacy behavior

Seattle category controls are individual radio options with one displayed category at a time because categories overlap. Supported: property crime, burglary, robbery, assault, vehicle theft, theft, vandalism, arson, drug-related offenses and police calls. Assault includes NIBRS aggravated/simple assault and intimidation; drugs include drug/narcotic and equipment classifications. These are factual source classifications, not resident risk labels.

Violent crime and reported sexual offenses use **citywide annual bands only**, because violent totals include sensitive offenses. They intentionally produce no neighborhood overlay. A firearm-related option is visible but disabled until a firearm-specific classification is verified; a weapons-law offense is not silently substituted for firearm involvement.

Published bands are **5–19, 20–49, 50–99, 100–249, 250+**. Under-five counts, unknown geography and unmatched names are omitted. Exact neighborhood totals, city totals that could expose suppressed cells by subtraction, individual points, addresses and category-sum exports are not returned. No population or protected demographic characteristics are used. These are count-band choropleths, not normalized crime rates, a safety score or an allocation of regional counts into smaller areas.

Fixed 2023, 2024 and 2025 annual bins constrain date/category differencing. Previous 30 days, 90 days, 12 months, five years and arbitrary custom dates are shown as unavailable for this municipal adapter under its privacy controls. This is an intentional limitation, **not a claim that Seattle lacks daily source records**. There is no silent date substitution. FARS retains its separate actual 2023 final and 2024 initial releases and disabled unsupported recent periods. Code cases use their actual opening/inspection dates and are not presented as a time-filtered crime layer.

Banding/suppression reduces disclosure; it is not a formal differential-privacy guarantee, and changes across publisher revisions can still reveal information. Do not add overlapping custom periods, exact residual totals, finer grids or sensitive neighborhood categories without reviewing disclosure risk. Historical neighborhood bands do not support precise percent-change calculations.

Denver citywide statistics retain the publisher's 14 category names. Neighborhood statistics are limited to burglary, auto-theft, larceny, theft-from-motor-vehicle and arson; sensitive categories are rejected server-side for neighborhood requests. The date field is a string, verified in the publisher's M/D/YYYY format; the adapter uses the fixed `LIKE '%/YYYY %'` annual pattern. It does not use lexicographic min/max as chronological coverage or accept arbitrary client SQL.

## Seven-state coverage

| State | Preserved federal foundation | Official registry | New local crime/code coverage |
| --- | --- | --- | --- |
| Colorado | USGS facilities; FARS; existing source-dependent environmental context | CBI official agreement/search | Denver annual citywide categories and named neighborhood property-offense tables; no Denver crime polygon overlay or current unsafe-order feed |
| Utah | Same national facility/FARS coverage | DPS/BCI official entry | Official BCI/Salt Lake City links; no imported municipal crime/code/response statistics |
| Washington | Same national facility/FARS coverage | WASPC official entry to WASOR | Seattle annual MCPP crime/call bands, selected-point neighborhood property-offense history, nearby SDCI cases |
| Florida | Same national facility/FARS coverage | FDLE official search | FDLE/Tampa links; no imported local crime/code/crash supplement |
| North Carolina | Same national facility/FARS coverage | SBI entry plus separate official county-statistics link | SBI/Raleigh links; no Raleigh ingestion without resolving reuse restriction |
| Wisconsin | Same national facility/FARS coverage | DOC official entry | DOJ/Milwaukee links; no newly approved local aggregate feed |
| Louisiana | Federal facilities/FARS independently of parish parcel availability | LSP conditions/search | Official statistical links; **no New Orleans restricted dataset activated** |

The national foundation supports future states where federal records exist. This does not claim that every state's municipal data or parcel adapter exists in this branch. The six-state parcel adapter list and separate Louisiana work remain distinct. S1's [14 urban/rural viewport checks](community-safety-s1-artifacts/live-records.json) provide the prior seven-state federal evidence; S2 does not relabel those as a new federal nationwide census.

## Registry capabilities and limits

The state/national official URLs and provider conditions from S1 were retained and reviewed alongside the current authorization. NSOPW has no public search API. Search Near Selected Parcel opens the relevant official entry/consent service; it **does not transmit the property address, accept provider conditions, perform a search or copy results**. The separately displayed copy button requires an explicit user action. Search/terms remain on the provider site, without framing or automated parameter injection.

North Carolina's [official county statistics page](https://sexoffender.ncsbi.gov/stats.aspx) was verified as a non-identifying statistical publication. It describes approximate totals, processing errors/delays, exclusions and pending registrations. It is linked, not scraped or overlaid, because commercial republication/automation rights were not established. No officially supported reusable registry API or county-overlay contract was verified for the other states. Registry overlays remain unavailable. No registrant name, photograph, residence, victim/juvenile information or personal criminal profile is collected or stored.

## Sources deliberately not activated

- **Raleigh:** [web legal notice](https://raleighnc.gov/engage-city/services/web-legal-notices) restricts commercial use without written permission to the extent allowed by law. A free police dashboard/API is not sufficient clearance. A dataset-specific open license or other applicable authorization must be established before ingestion. No permission request was sent.
- **Milwaukee:** monthly GIS categories exist, but current commercial reuse/storage/automation clearance and historical coverage remain unresolved. Overlapping category layers cannot be summed as independent crimes.
- **Salt Lake City/Tampa:** official dashboard links retained. A permitted bounded export/API and stable measurement contract were not established. Tampa's deliberate location shifts must never be reversed.
- **FBI/state agency feeds:** national FBI 2024 snapshot preserved. State/agency dashboards linked; no new unverified API/authentication contract or parcel allocation.
- **CMS emergency services:** current official dictionary confirms an `Emergency Services` field and the [CMS data guidance](https://data.cms.gov/provider-data/topics/hospitals/about-data/) permits use of federal works. The public metadata API attempt returned **HTTP 403** here. No alternate host was used to evade it. Pinned release/schema/identity join remain unconnected; USGS hospitals are not represented as verified emergency departments.
- **FEMA shelters, NFIRS/NERIS fire histories, nonfatal/pedestrian/cyclist state crash supplements, emergency response-time aggregates and additional service boundaries:** no new cleared/verified adapter. Existing official links and S1 context remain; no unsupported real-time claims. NERIS contributor/retention terms and New Orleans commercial restrictions remain blocking. This implementation is not comprehensive coverage of every requested source family.
- **Condemnation, demolition orders, abandoned/blighted designations and dumping/hazmat notices:** Seattle code cases do not establish these conditions merely from proximity, an open complaint or a case title. No general current-order or criminal-activity inference is made.

## Validation and evidence

**Land Intelligence regression:** 34 test files, **337 passed, zero failures, zero timeouts**, after the final municipal adapter/test additions. [Summary](community-safety-s2-artifacts/regression-summary.json), [full per-file output](community-safety-s2-artifacts/regression.txt). Meaningful checks cover source-rights/license drift, category/year injection rejection, out-of-coverage requests, sensitive city-only aggregation, under-five suppression, field minimization, provider caps/failures and Denver neighborhood restrictions, alongside existing parcel/road/report tests.

**TypeScript:** full repository `tsc --noEmit --incremental false --pretty false` passed; final result recorded in [typescript.txt](community-safety-s2-artifacts/typescript.txt).

**Live source checks:** [46-request matrix](community-safety-s2-artifacts/live-records.json) covers twelve supported Seattle categories across three years, Denver citywide and burglary-neighborhood statistics across three years, three Seattle property-case areas and an outside-Seattle view. Final matrix: all HTTP 200. These include intentional citywide responses without map features, not missing crime.

- Seattle property-offense and call views return **58 matched neighborhood bands** for each connected year in the final check. Other categories omit suppressed/unmatched areas; e.g. 2025 burglary 57, robbery 45, arson 13 and drug offenses 30 areas.
- Denver citywide responses return **14 category bands** each year. Burglary returns **78 neighborhood bands in 2023; 77 in 2024 and 2025**.
- Nearby Seattle cases: Downtown 25 and Capitol Hill 25, both explicitly capped/partial; Ballard 18 without a cap. These are bounded case-query counts, not counts of confirmed unsafe buildings.
- The first 2023 Seattle-call attempt timed out after about 12.3 seconds and returned 503. A later bounded retry returned 200/58 neighborhoods in about 7.7 seconds: [retry evidence](community-safety-s2-artifacts/live-retry.json). The final matrix is a later run; it does not erase that observed failure.

**Browser:** final interaction result is recorded in [fresh browser.json](community-safety-s2-artifacts/fresh-review/browser.json), with newly captured desktop/tablet/mobile map and inspector screenshots in the same `fresh-review` folder. The result records run start/end times and a cache-busted application URL; earlier images are not used for this final visual review. Chrome runs in a fresh temporary profile against the authorized local application. Software rendering and a temporary `--no-sandbox` test-process flag resolved the restricted environment's GPU/renderer startup failure; no installed personal browser profile or persistent browser configuration was changed. Device metrics/touch emulation are genuine browser execution, **not physical-device certification**. The checker uses the real map, actual returned parcel polygons and provider clusters; it does not inject test parcels or fabricate provider data. The desktop, tablet and mobile runs passed drag/touch panning, zoom-in/out buttons during selection, two distinct real parcel selections, automatic inspector closure/highlight removal below zoom 14, preserved facility filters, official registry links, 58-neighborhood Seattle rendering, real cluster expansion, and a deliberately blocked-request/recovery check. There were zero uncaught browser exceptions. Earlier failed attempts remain historical and do not replace this final result.

**Unrelated Dinosors exceptions:** S1's [complete repository regression summary](community-safety-s1-artifacts/regression-summary.json) recorded 19 failed assertions/tests and one timed-out file, all in Dinosors. No Dinosors files were changed here. Those were not established to be baseline failures, and were not rerun or fixed as part of S2. They remain separate from the passing full Land Intelligence suite.

Reproduce the scoped suite with PowerShell:

```powershell
$env:LAND_TEST_PREFIX='land-intelligence'
$env:LAND_TEST_ARTIFACTS='docs/land-intelligence/community-safety-s2-artifacts'
node scripts/land-intelligence/check-community-safety-regression.mjs
node scripts/land-intelligence/check-community-safety-s2-records.mjs
$env:LAND_BROWSER_GRAPHICS='software'
$env:LAND_BROWSER_ARTIFACTS='docs/land-intelligence/community-safety-s2-artifacts'
node scripts/land-intelligence/check-community-safety-browser.mjs
```

## Performance, architecture and costs

One additional native MapLibre GeoJSON source holds the Seattle neighborhood collection, with fill/outline layers in the existing layer registry. It does not duplicate the USGS/FARS/EPA sources. Municipal queries are gated to a maximum two-degree viewport and Seattle coverage, and upstream geography is a small bounded city inventory. Server queries never accept arbitrary URLs, fields or SQL. Code proximity has a fixed 50 m radius; Denver returns at most 100 aggregate groups per query and fails on transfer-limit/incomplete responses.

The shared provider retains one-hour process-local caches, identical-query in-flight deduplication, four concurrent upstream queries, a 12-second deadline, a two-megabyte decoded-response budget, bounded cache entries and 429/503 cooldown/Retry-After handling. Provider errors are not cached as zeros. Client move requests debounce 350 ms, abort obsolete consumers and ignore stale responses. Shared upstream flights may finish to their deadline rather than cancel another consumer's work. No raw offense/call archive, scheduled ingestion, compressed history database or Firebase store was introduced. Repeated within-city map changes can still retrieve the cached polygon payload from the local route; cross-viewport client memoization remains a possible optimization.

The final 46-request local matrix measured **8–8,899 ms** per route response and a largest decoded JSON response of **386,917 bytes**. Results mix compilation, cache hits and live queries; these are not production cold-start guarantees. The earlier timeout demonstrates why independent loading and explicit unknown/failure states are required. Rural absence, missing coordinates, reporting participation and publisher caps remain coverage limitations rather than safety conclusions.

**Actual added subscription/API/license/database cost: $0.** No paid service, key/account purchase or new infrastructure was used. Existing hosting/network/CPU consumption is not asserted to be universally free at unlimited scale; no production operating bill was generated by this undeployed change. Provider numeric quotas/SLA are not contractual guarantees; honor future terms and throttling.

## Review boundary

This delivers the licensed municipal pilot, registry/inspector improvements and map navigation changes. Wider jurisdiction coverage, current building orders, fire/emergency/road supplements and fine-grained historical controls remain explicitly limited as above. Printable safety report integration and broader final acceptance belong to **S3 and require separate approval**. No public deployment was performed.
