# Nationwide Community Safety Intelligence Audit

Audit date: **2026-11-29 (America/Denver)**. Status: **AUDIT ONLY — implementation requires user approval**.

Companion documents: [source inventory](COMMUNITY_SAFETY_SOURCE_INVENTORY.md) and [three-phase implementation plan](COMMUNITY_SAFETY_IMPLEMENTATION_PLAN.md).

## 1. Decision

Extend the existing Land Intelligence map and property report with a dedicated **Community Safety** category. A useful nationwide foundation is feasible using federal facility locations, the existing FARS integration, existing environmental screening, and official registry links. Neighborhood crime and building-safety coverage must be enabled jurisdiction by jurisdiction. No verified nationwide source supplies complete, current, neighborhood-level crime, building violations, nonfatal crashes, emergency response times, or emergency-service coverage boundaries.

Recommended first implementation, **only after approval**: reuse FARS and environmental layers; add USGS police, fire/EMS, ambulance and hospital locations; add source/period/coverage controls and official registry links. Use Seattle's explicitly public-domain crime and police-response datasets as the first municipal aggregate pilot. Withhold other datasets until their specific reuse, storage and automation rights are established. Federal publication or a free dashboard is not by itself permission to reuse every underlying contributor's data.

Three material findings:

- Denver's supplied service currently exposes **table 44**, with neighborhood/district fields and coordinate attributes, rather than a point layer 0. Existing polygon-query code cannot be plugged into that table unchanged. [Official directory](https://services1.arcgis.com/zdB7qR0BtYrg0Xpl/ArcGIS/rest/services/ODC_crimes_incl_sex/FeatureServer).
- NERIS Public describes a **60-day trailing window**. Its full governing terms could not be retrieved; it is not approved here for automated ingestion, commercial reuse or a five-year archive. [Explorer](https://public.neris.fsri.org/), [dataset terms](https://public.neris.fsri.org/terms.html).
- USFA says NFIRS ended in January 2026, with 2025 the last public-release year; its older fire-department registry is frozen at changes before June 2026. Historical NFIRS and current NERIS require separate coverage and schema treatment. [NFIRS](https://www.usfa.fema.gov/data-insights/nfirs/data/), [registry notice](https://apps.usfa.fema.gov/registry/verify).

## 2. Scope, evidence and changes

Only the three requested Markdown documents were created. No application edits, dependencies, source imports, database/Firebase writes, provider accounts, messages, paid services or deployments were performed. No registry searches, personal criminal-record queries, registry database downloads or incident-row downloads were performed. Research used official landing pages, public metadata/schema pages and attempted count-only queries. No terms acceptance or authenticated interfaces were bypassed.

The working tree already contains extensive Colorado development changes. It also has a separate locked Louisiana worktree at `.claude/worktrees/louisiana-l1`. The audit read relevant files without changing, checking out, staging or committing them. A new worktree was unnecessary for three unique documentation paths and would not contain the current uncommitted architecture. The observations below describe the current working files, not a clean released build.

**Important branch distinction:** main's `parcel-sources.ts` currently lists CO, UT, WA, FL, NC and WI. The Louisiana worktree adds parish adapters through `louisiana-parishes.ts`; that work was inspected read-only and was not merged. This audit covers **all seven requested states**, without asserting Louisiana has already shipped on main.

Evidence levels in the inventory distinguish retrieved metadata, official indexed excerpts, landing pages, source-code observations and unresolved endpoints. Browsing may return indexed/cached material; a crawl date is not an origin uptime test. Direct Node fetches to Denver, Milwaukee, Seattle, NOLA terms and FARS failed with socket **EACCES**. Remote count-only attempts for Denver, Milwaukee and Seattle also failed. Thus exact live counts, date extrema, completeness percentages and working JSON integrations are **not verified**. This is an explicit limit of this audit, not a claim that the providers denied access or contain zero records.

## 3. Existing architecture to reuse

Paths below are relative to the repository root and were inspected in this audit.

| Existing component | Evidence and reusable behavior | Change needed after approval |
| --- | --- | --- |
| MapLibre / Atlas | `components/atlas/types.ts`, `app/land-intelligence/LandApp.tsx`, `layers.ts`: `AtlasLayer` provides installation, group, citation, click/hover and style lifecycle; `AtlasMap` receives layer/data/visibility registries | Add layers to this map; preserve theme/basemap reinstallation and selection |
| Filter UI | `LandApp.tsx`: `FILTER_SECTIONS`, `visibleLayers`, existing map-filter accordion and lazy viewport fetches; `MapKey.tsx` has source-specific legends | Add one section and shared historical controls; reuse existing layer IDs for FARS/EPA rather than duplicate queries |
| Parcel geometry | `parcel-sources.ts`, `parcel-inspection.ts`, server parcel-inspection modules: canonical parcel keys, full polygon, spatial relationships and explicit coverage/status | Neighborhood aggregates describe the containing published area; never attach crime records or resident labels to a parcel |
| Inspector and print | `MapInspection.tsx`, `inspection-sections.ts`, `export-parcel-report.ts`, `ParcelFindings.tsx`: shared section registry and per-source attribution/display/export gates | Add one shared Community Safety section, lazily; preserve screen/print parity and existing numbering consumers |
| Fatal crashes | `crash.ts`, `/api/land-intelligence/crash-map/route.ts`, `/api/land-intelligence/road-segment/route.ts`, `road-segment.ts` | Extend the existing adapter's release/history support; do not build a second FARS pipeline |
| Drawing/pin research report | `/api/land-intelligence/report/route.ts`, `report-types.ts`, `export-report.ts`: independent shape-based research, count-only GIS query plus up to five example features; successful report cache up to 100 entries / 15 minutes | Reuse count transport and status/provenance; keep this report consistent with parcel print. Existing example features are not a privacy-safe crime response contract |
| Environmental safety | `facility.ts`, `/facility-map`, parcel `provider-policy.ts`: EPA ECHO facilities/compliance and Superfund screening already exist | Cross-reference existing findings; distinguish compliance, proximity and actual contamination |
| Property infrastructure | `permits.ts`, `property-history.ts`, county record/parcel adapters, distress records and source links | Reuse parcel matching, evidence dates and official links; a permit or distressed sale is not an unsafe-building finding |
| Emergency-related context | `parcel-inspection/open-enrichments.ts`: NCES schools, DOLA fire/hospital/service district types, USFS wildfire potential and USA Structures | Reuse school points and Colorado district screening; these do not prove school-zone boundaries, fire response performance or building condition |
| Rights guard | `inspection-sections.ts` `SOURCE_RIGHTS`; `source-rights-guard.ts` host/org/path restrictions; `pending-sources.ts` | Extend per-dataset rights to automation, storage, aggregation, commercial use, retention and attribution; broad existing `federal-gis` permission is insufficient |
| GIS helper | `parcel-inspection/arcgis-query.ts`: explicit fields, 40-row pages, 120-feature cap, concurrency 5, 11-second timeout, cancellation, transfer-limit handling and provider cooldown | Reuse transport/error policy. Crime needs aggregate JSON/SoQL support, not delivery of those 120 incident points |
| Caches | Parcel inspection route: geometry cache up to 30 entries; report cache up to 12, both about 3 minutes; in-flight sharing and geometry fingerprint/version keys | Add bounded aggregate cache keys; process-local Maps are not a shared durable historical store |
| Compressed snapshots | `market-import.mjs`, `market-data.ts`, `hmda-import.mjs`, `boulder-property.ts`: native `node:zlib`, manifests, state shards, lazy reads | Reuse for permitted small aggregate snapshots; never package raw crime histories or registry data |
| Firebase | `firebase.json` names database `shanemiller`; `utils/firebase/firestore.rules` covers games and geo documents; no Firebase/Firestore imports found in inspected Land Intelligence/Atlas paths | **No demonstrated need for Firebase** for read-only public safety. Do not introduce collections, rules, scheduled writes or a migration |

The existing source-rights guard also protects restricted Colorado publishers. Do not weaken it for this category. Existing permissions for permits, parcels or sales do not authorize a new crime, fire or code-enforcement dataset from the same city.

## 4. Existing FARS audit

`crash.ts` points to BTS's [2024 initial-release accident layer](https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_Fatality_Analysis_Reporting_System_InitialRelease_Accidents/FeatureServer/0). Official metadata explicitly permits unrestricted public use; it is one row per fatal crash, EPSG:4326, with a service maximum of 2,000 rows. Its displayed data edit timestamp was July 1, 2026; that is not a 2026 crash vintage.

The map route hard-codes `YEAR=2024`, validates a viewport no larger than two degrees per dimension, requests 500 points and a named field list, rejects responses over 3 MB, uses a 15-second timeout and returns a `limited` flag. CDN caching is 600 seconds plus 1,800 seconds stale-while-revalidate. The Colorado road route uses the same source/year, an approximately 60 m bounding pad and 50 m distance filter; it explicitly describes approximate proximity rather than verified road assignment. The UI labels the year.

The separate `/api/land-intelligence/report` route also fixes `YEAR=2024`: pin research uses an approximate 1 km search box, while lines/areas query the drawing geometry. Its `featureSet` makes a count-only request separately from up to five examples, so examples must not be mistaken for the total. `export-report.ts` carries that report's FARS label. The parcel report and the drawing/pin report are separate existing consumers; both need consistent date/release treatment in a future extension.

Needed work: discover supported annual releases, distinguish initial/final revisions, use `(year, state, ST_CASE)` as cross-year identity, validate unknown/sentinel coordinates and date codes, and audit all map/inspection/road/report consumers together. `PEDS` is not sufficient for a cyclist filter: use the documented annual person-type classification and publish only derived non-identifying totals. Count **crashes** separately from **fatalities**. An annual vintage does not satisfy recent 30/90-day requests. [FARS definitions](https://www.nhtsa.gov/crash-data-systems/fatality-analysis-reporting-system).

Do not use CRSS to invent a nationwide local nonfatal-crash overlay: it is a statistical sample and public files do not identify specific crash locations. [Federal CRSS description](https://highways.dot.gov/safety/data-analysis-tools/rsdp/rsdp-tools/crash-report-sampling-system-crss).

## 5. Coverage matrix

This matrix concerns **candidate source availability**, not activated features or confirmed commercial clearance. Federal sources extend to future states automatically where the source actually has records. Local data stays bounded to its jurisdiction; an agency is not a county polygon.

| State | Federal foundation | State crime aggregates | Municipal crime / calls | Property conditions | Emergency districts / performance | Nonfatal road safety | Registry |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Colorado | FARS, USGS, EPA; partial fire reporting | CBI TOPS, nightly reports | Denver table, weekday refresh; permissions pending | Existing permits; Denver notices/search, feed unverified | Existing DOLA screening; no nationwide response-time source | CDOT downloads, local validation pending | CBI official link |
| Utah | Same | BCI UCR/NIBRS dashboard | SLC summary, six-month map, 48-hour cleared calls; link-first | SLC Civil Enforcement portal | SLC monthly priority 1–3 response dashboard; link-first | Utah portal 2010 onward; UDOT GIS candidate | DPS/BCI official link |
| Washington | Same | WASPC annual reports | Seattle public-domain offense and response data | Seattle SDCI complaints/violations; rights pending | USGS locations; Seattle fire dispatch candidate | WSDOT ten years + current summary | WASPC / WASOR official link |
| Florida | Same | FDLE FIBRS 2021 onward, reporting gaps | Tampa past-week calls; shifted addresses; link-first | Tampa Accela enforcement search | USGS locations; local service boundaries not established | FDOT/FLHSMV public dashboards, access restrictions differ | FDLE official link |
| North Carolina | Same | SBI agency/counties and reporting status | Raleigh GIS candidate; Charlotte catalog alternative | Raleigh development/code portal | USGS locations; no verified local response feed | NCDOT quarterly intersection/section summaries | SBI link, published county registry statistics |
| Wisconsin | Same | DOJ UCR/WIBRS dashboards | Milwaukee monthly GIS; archive alternative, rights pending | Milwaukee DNS/property/condemnation links | USGS locations; no verified response feed | WisDOT Community Maps 2010 onward | Wisconsin DOC / WI Stay Safe link |
| Louisiana | Same; parish app integration is separate | LCLE/LSAC reports, LIBRS context; use FBI fallback | NOLA 2025 CFS **excluded** under user restriction | NOLA code/blight **excluded pending rights**; no import | USGS locations; partial NFIRS/NERIS | DOTD/LSU public aggregate tools | LSP official link |

No row establishes complete municipal coverage for its state. Fire incidents are participating-department data, hospital lists do not establish ED operating status, and missing data must remain visibly unavailable.

## 6. Crime definitions and availability

| Requested topic | Suitable measurement | Essential limit |
| --- | --- | --- |
| Violent crime | Publisher-defined murder/non-negligent manslaughter, rape, robbery and aggravated assault aggregate | Preserve definitions, reporting mode and revisions; do not silently include simple assault |
| Homicide | Published offense totals; distinguish negligent/non-negligent classifications | Offenses, incidents and victim totals differ |
| Assault / robbery | Separate offense categories, with simple/aggravated assault distinguished | Multiple offenses can occur within one incident |
| Property crime | Published burglary, larceny/theft, motor-vehicle theft and applicable arson categories | Preserve source's definition; arson reporting can be incomplete |
| Burglary / theft / vehicle theft | NIBRS or publisher category aggregates | Avoid double-counting category totals and subcategories |
| Vandalism | Destruction/damage/vandalism category | Not an inference from blight or vacancy |
| Arson | Crime aggregate; separately label fire agency's cause determinations | Fire cause and criminal offense are different observations |
| Drug-related activity | Reported drug/narcotic offenses only, or separately labeled arrest totals | Strongly affected by enforcement/reporting; no measure of all drug use |
| Firearm-related activity | Published weapon-involvement aggregate where defined | Weapons-law offenses, shots-fired calls and firearm assaults are not interchangeable |
| Sexual offenses | Coarse official aggregates; broad time bins and suppression | No point maps, parcel links, victim attributes or reconstructed redactions |
| Hate crimes | Official reported bias-motivated incident aggregates | Underreporting, classification changes and small counts; no demographic neighborhood profiling |
| Police calls for service | CAD events, separated from approved offense reports | A call may be non-criminal, duplicated, cancelled or reclassified |
| Arrests / convictions | Keep outside the neighborhood offense total | Neither an allegation nor an arrest establishes a conviction; no personal profiles |

FBI CDE supports agency/state/national context and participation information, not parcel-level events. Do not spread an agency total across Census tracts using population weights. Never add municipal crime totals to the corresponding FBI/state totals: they can describe the same reports. [FBI UCR](https://www.fbi.gov/how-we-can-help-you/more-fbi-services-and-information/ucr).

## 7. Property and environmental conditions

Preserve distinct statuses: complaint received, investigation, violation established, order issued, appealed, corrected, closed. A complaint is not an outstanding violation. A demolition permit is not a demolition order or completed demolition. Assessor-classified vacant land is not an abandoned building. Permit, foreclosure and tax-default records must not be relabeled as crime or unsafe structures.

Use a current official unsafe/condemnation/order status and source date for parcel-specific notices. Show an official record link, case/order identifier, affected structure/parcel relationship and current status only when publication rights permit. Exclude complainant, owner-contact, tenant, inspector-contact and narrative text. Reuse existing parcel matching and preserve unmatched/ambiguous records without assigning them to a home by nearest centroid.

Illegal-dumping complaints are service requests until verified. Fire history is aggregate unless an independently published official property order establishes a relevant building condition. EPA facilities, Superfund boundaries and hazardous-material spill reports are environmental records: proximity or a reported release is not proof of parcel contamination, exposure, criminal activity or an active emergency. Reuse existing limitations and distinguish historical notices from current advisories.

## 8. Proposed map and inspection experience

Add **Community Safety** to the existing map-filter accordion. Keep filters off until selected, with coverage shown before a query. Group controls as follows:

| Filter family | Proposed controls and presentation |
| --- | --- |
| Reported crime | Violent/property presets and the individual categories above; publisher-defined category descriptions |
| Historical activity | Privacy-screened neighborhood/tract/district choropleth; optional density on fixed approved cells, never incident pins |
| Police response calls | Separate overlay and legend; initial/final call classification clearly labeled |
| Property safety notices | Condemnation/unsafe orders, outstanding verified building violations, demolition notices; separate complaint and closed-history options |
| Environmental notices | Reuse EPA layers and add only cleared official notices/spill aggregates |
| Emergency facilities | Police, fire/EMS, ambulance, hospitals, verified ED capability; clearly separate facilities from districts |
| Service districts | Official published fire/EMS boundaries, where available; no nearest-station Voronoi service claims |
| Road safety | Existing FARS; permitted nonfatal crash summaries, pedestrian/cyclist categories and historical intersection concentrations |
| Fire history | Separate fire incidents, hazmat events and dispatch calls; source/department participation shown |
| Official registry searches | Plain NSOPW and selected-state links; no registrant layer, names, photographs, addresses, count heatmap or person tracking |

Offer **previous 30 days, 90 days, 12 months, five years and custom dates**, but gate each selection by source resolution, history and publication lag. A request outside source coverage must show the actual available interval and require explicit selection of it; never silently substitute 2024 or a partial rolling window. Facilities use an as-of date, not an incident-range control. Building notices need separate issued-during-period and currently-outstanding modes.

Use local source timezones and half-open intervals `[start, end)` converted consistently for queries. Display occurrence date versus report date explicitly. For monthly data, allow whole months only; annual sources use whole years. A partial latest period is visibly provisional. Custom date ranges may summarize already approved fixed time bins; they must not expose arbitrarily precise suppressed aggregates.

Inside `MapInspection`, add **Community Safety** with: the selected containing geography; approved category totals; source window and completeness; trend eligibility; official property notices; nearby emergency facilities with approximate distance; FARS summary with year/release; official registry links; and limitations. Neighborhood context is not a claim that an incident happened at the selected parcel. Map filter changes should not cancel or replace the user's selected parcel.

Use the same data model for `export-parcel-report.ts`: selected geography/period, measurement unit, publication version, retrieved/as-of dates, coverage and suppression notes, allowed source links and attribution. Withheld sources get a reason; they must not disappear into an apparent zero. Do not export underlying incident records or personal information.

## 9. Geographic aggregation and privacy

Prefer publisher-issued neighborhood/district/tract aggregates. Where an explicitly permitted source only supplies events, request server-side group/count statistics by its published geography and fixed time bin. Do not retrieve incident addresses merely to draw a heatmap. Denver's published neighborhood identifiers are preferable to geocoding its table's coordinate/address fields.

Proposed baseline, subject to privacy validation: suppress **counts 1–4**; use coarser geography/time and a stronger threshold for sexual offenses, hate crime, juveniles or sparse rural cells. This is a product policy proposal, not a guarantee of anonymity or a provider's mandated threshold. Use complementary suppression where totals reveal a hidden cell. Prevent differencing across overlapping dates, filters and zoom levels. Never send exact suppressed values to the browser, downloads, print output, URLs, logs or caches visible to clients.

Allow fixed approved month/quarter/year bins for sensitive categories. If arbitrary custom ranges permit reconstruction, disable them for that source/category and explain why. MapLibre clustering alone does **not** anonymize points: raw GeoJSON remains inspectable. Cluster public facility points only; crime graphics receive already screened aggregates. Do not reverse-geocode shifted points or join redacted locations to parcels.

For a permitted grid, use stable 500–1,000 m or coarser cells in an appropriate equal-area/meter CRS, never finer than source precision; select size based on density/privacy testing. This is a design target, not a decision that all sources support grids. Return EPSG:4326 polygons for MapLibre. Cells crossing a viewport are counted whole and deduplicated by ID. Fixed release/time/category/geography keys prevent pan-dependent counts. Preserve boundary vintage; do not claim a cross-boundary trend without a validated crosswalk.

Historical comparisons require identical source definitions, event units, geography, participation and complete comparable periods. Report absolute change; percent change is unavailable when the baseline is zero/suppressed. Do not mix FBI estimates with raw municipal reports. Population rates require a compatible geographic denominator and vintage, not protected demographic characteristics. No overall safety score, neighborhood ranking, housing recommendation, resident risk label, suspect/victim identity or juvenile information is proposed.

## 10. Performance, caching and cost

Use existing viewport triggers, debounce (initial target 300–500 ms), cancellation and lazy inspector queries. Check coverage before fetching. Suggested initial budgets: 500 facility points or 500 screened polygons per response, 1 MB compressed response, four concurrent safety-provider calls, 10–15 second timeout; measure before adopting. Large views should request a coarser approved geography rather than page through a citywide incident table. A truncated feature sample cannot produce a valid neighborhood total.

Cache keys need source ID/schema/release, geography level and boundary vintage, date basis, fixed time interval, category definition, suppression-policy version and rights version. Separate successful zero from unavailable, missing, suppressed, stale and partial. Never cache an outage as zero. Honor `Retry-After` and back off; do not rotate hosts/tokens or switch interfaces to evade limits. Socrata documentation gives differing generic quota descriptions, so verify the selected API version/portal rather than promise unlimited calls. [Tokens](https://dev.socrata.com/docs/app-tokens), [consumer guide](https://dev.socrata.com/consumers/getting-started.html).

Proposed TTLs: facilities one day; annual federal summaries one to seven days; municipal screened aggregates one to six hours; current notices 15–60 minutes if the publisher supports it; open shelters a few minutes with explicit freshness/official verification. A stale shelter status should fall back to an official link. Rights may require shorter retention or prohibit caching entirely.

Prefer live GIS aggregates plus optional versioned state/month gzip files produced from licensed aggregates. Use native Node gzip and existing geometry tools; no dependency or database is inherently necessary. Expanding a rolling provider window into a permanent archive requires explicit retention/republication permission, not merely technical ability to poll it.

| Operating component | Estimate and assumptions |
| --- | --- |
| Dataset fees | **$0** for proposed public-domain/federal baseline; no paid sources authorized. Keys/accounts may still be needed for specific APIs |
| Database | **$0 incremental database requirement**; no Firebase proposed |
| Hosting/egress | Potentially $0 incremental within existing allowance, **not guaranteed free at scale**. Existing hosting plan and commercial-use eligibility were not audited |
| Example modest usage | 1,000 research sessions/month × 5 views × 2 safety queries = 10,000 route requests; at 80% valid cache hits about 2,000 origin queries. At 100 KB compressed/response about 1 GB delivery/month; estimates, not measurements |
| Small snapshots | 100,000 aggregate rows at assumed 80–150 bytes/row: roughly 8–15 MB uncompressed; compression must be measured; shard by state/release |
| Maintenance | Schema/rights checks and manual refresh review remain real work; no vendor support or free SLA assumed |

If current hosting quotas are insufficient, reduce scope/refresh frequency or retain link-outs. Do not enable billing, a paid plan or an unattended shared-storage service as part of this audit or by implication from a future first-phase approval.

## 11. Approval boundary and unresolved checks

The inventory is comprehensive across the requested subject families and seven states **at candidate level**. It is not an exhaustive census of every city/county or a claim that every candidate is commercially reusable. Several endpoints are landing pages rather than verified APIs. Counts, legal/terms details and access behavior not established in this environment are explicitly marked unknown and are implementation prerequisites, not assumed facts.

The plan contains exactly three phases: **S1 federal foundation**, **S2 state/municipal datasets**, **S3 inspector/history/final validation**. Each has a concrete acceptance gate. Runtime JSON checks, browser/mobile interaction, print/export privacy, live response-time definitions, load testing and deployment have not been verified in this audit. Application tests were not run because application code was not changed.

**STOP: No implementation is authorized. Obtain the user's approval before S1 or any application, import, database, dependency or deployment work.**
