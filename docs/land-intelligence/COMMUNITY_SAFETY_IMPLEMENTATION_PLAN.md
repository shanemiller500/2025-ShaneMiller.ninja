# Community Safety Implementation Plan

Prepared **2026-11-29**. **PROPOSAL ONLY — NOT AUTHORIZED FOR IMPLEMENTATION.**

Read [the audit](COMMUNITY_SAFETY_AUDIT.md) and [source inventory](COMMUNITY_SAFETY_SOURCE_INVENTORY.md) before approving work. This is separate from the Louisiana expansion and Colorado Distressed Property Intelligence. It extends the existing application; no separate map application, Firebase database, dependency, paid service or deployment is proposed.

## Approval scope and delivery strategy

Keep the roadmap to the three phases below. A user can approve S1 alone or explicitly approve S1–S3 together. Approval to implement does not authorize external communications, paid services, bypassing provider restrictions or public deployment. Any source still lacking permissions stays disabled/link-only, without holding up already cleared sources or silently substituting another dataset.

Use an isolated worktree for future implementation, created from the then-approved integration baseline after checking Louisiana/Colorado branch status. Do not copy their uncommitted changes, merge their branches or edit the same shared files concurrently without coordination. This audit used only unique documentation paths; it did not create a worktree or alter those sessions.

Acceptance is coverage-aware: all seven states receive federal context and official registry links; local functions appear only where their source rights and completeness support them. Do not promise uniform neighborhood crime coverage or five years of every record type.

Estimated effort, **planning judgment rather than measured commitments**: S1 roughly 3–5 engineering days, S2 roughly 5–10 days for a small cleared municipal pilot plus state link-outs, S3 roughly 3–5 days. Full municipality coverage across seven states is not included in those estimates. Rights resolution and inaccessible endpoints can extend elapsed time; unknown datasets remain deferred rather than consume unauthorized collection work.

## Phase S1 — Federal data and foundational safety filters

**Outcome:** one Community Safety category in the current map, existing federal layers reused, nationwide emergency-facility context and official registry links with explicit coverage/date limits. No municipal event ingestion yet.

### Prioritized checklist

- [ ] **S1.1 — Reconfirm the baseline and source contracts.** Read current `LandApp.tsx`, `layers.ts`, Atlas types, inspector/report contracts and active Louisiana adapters after any approved merges. Confirm that all seven requested states are represented in source coverage without altering their parcel work. Recheck FARS and USGS metadata/rights. Fill actual count/date/CRS/limits evidence; unresolved rows stay disabled.
- [ ] **S1.2 — Extend source-rights records narrowly.** Reuse `SOURCE_RIGHTS` and `source-rights-guard.ts`. Record dataset-specific display/commercial/aggregate/export/cache/automation/retention rights, terms and review dates. Do not inherit an all-purpose `federal-gis` allowance or weaken existing restricted-publisher guards. Keep NOLA ingestion blocked and NERIS ingestion pending full terms.
- [ ] **S1.3 — Add the filter section to the existing UI.** Reuse the `FILTER_SECTIONS` accordion, `visibleLayers`, Atlas layer registry, citation/legend and style lifecycle. Offer Reported crime, Property safety, Emergency facilities, Traffic safety, Fire history and Official registry links, with unsupported sources visibly unavailable. Reuse existing FARS/EPA layer identities so one toggle state does not create duplicate data fetches.
- [ ] **S1.4 — Add USGS facilities using the existing GIS transport.** Pin feature layers 49/50/51/53; named public-facility fields only, bounded viewport, output EPSG:4326. Validate source coordinate bounds and point-location type. Cluster facilities at low zoom; cap responses and show partial status. Do not label a department headquarters as every station or as a coverage boundary.
- [ ] **S1.5 — Reuse environmental and district context.** Cross-reference existing ECHO/Superfund findings and DOLA fire/hospital districts where configured. Preserve contamination/proximity and boundary limitations. Keep existing wildfire/school information separate from structure-fire history and legal school zones.
- [ ] **S1.6 — Audit and extend the existing FARS adapter.** Preserve 2024 behavior while establishing available annual releases. Inventory map, road-segment, inspection and both report/export consumers before changing year selection. Add only verified historical years; preserve initial/final release provenance, cross-year identity, date/coordinate sentinel handling and cap reporting. Add pedestrian/cyclist aggregates only from validated official annual classifications; do not use `PEDS` as a cyclist proxy.
- [ ] **S1.7 — Add shared period capabilities.** Provide 30/90-day, 12-month, five-year and custom choices with per-source availability and resolution. Annual data gets year controls; unsupported recent periods display unavailable. Facilities have as-of dates. Define occurrence/report date, timezone and half-open interval behavior centrally for later map/inspector reuse.
- [ ] **S1.8 — Add registry links.** NSOPW plus the seven official state entry pages from R00–R08. Recheck current entry/conditions manually without executing personal searches. Open provider pages in a new tab with safe link attributes; no iframe, address prefill, API proxy, registry counts, alert subscriptions or downloaded personal data.
- [ ] **S1.9 — Establish bounded request/cache behavior.** Preserve abort/error/429 policy and provider cooldowns. Cache approved public facility data and FARS by source/release/bounds; measure payload and latency. No database, scheduler or paid plan. Do not treat empty/failed queries as safety clearance.

### S1 validation and acceptance gate

Use meaningful focused checks for changed contracts: source rights fail closed, valid state/bounds restrictions, requested year/release consistency, invalid/missing coordinates, transfer limits, source errors and no duplicate layer fetches. Test cancellation and style reinstallation in the browser. Do not create implementation-mirroring tests just to increase counts.

Verify one representative viewport in **CO, UT, WA, FL, NC, WI and LA**, plus outside-coverage and sparse rural cases. Confirm readable facility symbols, source dates, unknown-coverage behavior, accessible controls and usable mobile filter layout. Check that enabling safety layers preserves selected parcels and existing Colorado/Louisiana behavior. Successful TypeScript/unit checks alone do not satisfy this gate.

S1 is accepted when the above works in the local reviewed build, rights are documented, existing FARS remains correct, registry links require no app collection, and no Firebase/dependency/billing/deployment changes occurred. Do not activate unsupported history merely to fill every period button.

## Phase S2 — State and municipal crime, property and emergency-service datasets

**Outcome:** a small, honest set of licensed local aggregates, supplemented by official statistical links across all seven states. No person-level crime or medical-event map and no nationwide completeness claim.

### Prioritized checklist

- [ ] **S2.1 — Verify a municipal pilot before implementing adapters.** Start with Seattle crime `tazs-3rd5` and police response calls `33kz-ixgy` because official metadata explicitly states Public Domain. Confirm current API host/alias, schema, date basis/timezone, reporting geography, exact bounded counts, distinct event/offense semantics, freshness, API/version quotas and applicable terms. Portal aliases are not a means to evade access denial.
- [ ] **S2.2 — Build a small aggregate adapter on existing infrastructure.** Query published neighborhood/beat/district and fixed time bins server-side. Only allowlisted categories/columns/operators; no arbitrary upstream URL/SQL proxy. Share existing timeouts, aborts, in-flight deduplication and error statuses. Add small JSON/SoQL aggregate handling alongside existing ArcGIS transport; do not route crime through a point-returning parcel helper unchanged.
- [ ] **S2.3 — Implement suppression before data reaches the client.** Prefer already published safe aggregates. Apply initial count threshold 5, complementary suppression and stricter geography/time for sensitive categories as validated. Protect against date/category/zoom differencing; disable custom combinations that reveal hidden values. Do not place exact suppressed counts in logs, cache URLs, GeoJSON properties or exports.
- [ ] **S2.4 — Add offense-category mappings and measurement labels.** Cover violent/property/homicide/assault/robbery/burglary/vehicle theft/theft/vandalism/arson/drug/firearm/sexual/hate categories only where the source supports each. Preserve official category and unit definitions, including incidents versus offenses/victims and call final/initial types. An unsupported category is unavailable, not zero. Exclude victim/suspect/witness/resident identifiers, narratives and private addresses.
- [ ] **S2.5 — Add all seven state statistical entries.** Use SC-CO through SC-LA and federal fallback. Link-out first; import only explicitly reusable official aggregate releases. Retain reporting participation and SRS/NIBRS breaks. FBI/state/municipal observations are alternative views of potentially overlapping data; never sum them as new incidents.
- [ ] **S2.6 — Add a second municipality only after rights clearance.** Prioritize Denver's neighborhood table, Raleigh or Milwaukee according to verified rights/schema. Denver requires table 44, string-date validation and published geographic identifiers. Milwaukee's monthly category layers overlap and do not prove five years of history. SLC/Tampa dashboards remain official links unless a reusable export is established.
- [ ] **S2.7 — Integrate property safety narrowly.** Reuse parcel/county record links and geometry matching for officially established current unsafe/condemnation/orders. Seattle code metadata is promising but its dataset-specific rights remain unresolved here. Other cities can remain links. Keep complaints, corrected/closed cases, demolition permits and official demolition orders distinct; remove people/contact/narrative fields.
- [ ] **S2.8 — Add fire/emergency supplements where cleared.** Reuse USGS, evaluate CMS hospital ED capability with a pinned release, and use official service-district polygons when available. Evaluate historical NFIRS public aggregate releases and SLC aggregate performance links. NERIS requires its governing terms and public export/retention rights before ingestion; never use a private reporting API or presume a rolling feed grants archival rights. Seattle fire dispatches need their own license and medical privacy checks.
- [ ] **S2.9 — Add road-safety supplements where cleared.** Evaluate TR-CO through TR-LA public aggregate outputs. Prefer NCDOT published intersection/road-section summaries and permitted state road-user totals. Do not use CRSS for local points, named crash reports for enrichment, or school buffers as legal school zones. Label historical counts and reporting periods rather than assign intersection danger scores.
- [ ] **S2.10 — Package only small approved aggregates if needed.** Reuse native gzip/manifests/state shards and lazy readers. Include source/release/coverage/rights/suppression metadata. No raw city event archive, new database, continuous crawler or Firebase collection. Rolling-window retention requires separate verified storage rights.

### S2 validation and acceptance gate

Reconcile a small, fixed, rights-cleared period/geography with an official published aggregate; document intentional suppression and unit differences. Test duplicate keys/overlapping layers, missing geography, dates at timezone boundaries, revised categories, unsupported filters, truncation and reporting gaps. Test direct API payloads and printable/download paths for prohibited fields and exact suppressed counts, not just visible UI. Repeated adjacent ranges must not reconstruct hidden values.

Verify that partial/nonreporting states are visible, a failed upstream query cannot create a zero count, and no incident coordinate/address reaches a client heatmap or parcel inspector. Review one sparse rural case and sensitive-category case. Confirm zero requests are made to blocked NOLA/registry/private NERIS interfaces. At least one complete local aggregate pilot must pass; unlicensed remaining cities stay link-only with a coverage checklist rather than an invented success claim.

## Phase S3 — Parcel inspection integration, historical trends and final validation

**Outcome:** the existing parcel inspector and printable report present the same approved factual context and transparent history/coverage, with final cross-system validation.

### Prioritized checklist

- [ ] **S3.1 — Add one shared Community Safety inspection section.** Extend `inspection-sections.ts`, typed report data, `MapInspection.tsx` and `export-parcel-report.ts` together. Neighborhood context uses published containing geography; property notices use validated parcel/structure association. Never append personal criminal profiles to a parcel or owner record.
- [ ] **S3.2 — Preserve evidence and coverage through print/export.** Include selected date range, actual covered interval, occurrence/report date basis, unit, source release, as-of/retrieval dates, geographic precision, participation, missingness, suppression and attribution. Enforce source export/retention restrictions independently of display permission. Print withheld/unavailable reasons and official links. Check the separate drawing/pin `/report` route and `export-report.ts` as well as the parcel report; its existing count-plus-five-examples response must not expose crime examples or contradict the chosen FARS year.
- [ ] **S3.3 — Add eligible historical comparisons.** Same geography/vintage, reporting unit, definition, source and complete comparable periods only. Support absolute and eligible percent change; no percentage when prior count is zero/suppressed. Do not join different method eras without an explicit break. A 30-day selection must not silently compare a partial month to a full month.
- [ ] **S3.4 — Validate emergency-service statements.** Distance to a station is approximate proximity, not predicted dispatch/arrival time. Published historical response measures must retain start/end-clock definitions, priority, exclusions, sample size and mean/median/percentile meaning. Missing metadata means link-only performance, not an inferred value. ED flags and shelter status must show source dates.
- [ ] **S3.5 — Measure performance and quotas.** Benchmark cold/warm viewports, pan cancellation, dense-city/coarse statewide views and lazy inspection. Initial targets: up to 500 screened cells or facility points, about 1 MB compressed/response, four safety-provider calls at once and 10–15-second timeout; tune based on actual measurements, source terms and existing app budget. Count-only/aggregate requests may still be expensive at the provider.
- [ ] **S3.6 — Validate seven-state and existing-feature compatibility.** Test ordinary parcels, boundaries, Louisiana parish coverage, restricted Colorado sources, basemap/theme switches, map selection, existing permits/distress/market layers, source errors, keyboard/mobile use and print pagination. No merge/deployment is implied; report separately what ran locally and what remains unverified.
- [ ] **S3.7 — Complete final privacy and rights review.** Inspect browser network payloads, caches, generated report HTML and logs. Confirm no resident identifiers, individual registry records, medical-event locations, reconstructed redactions or protected-demographic scoring. Recheck license/terms URLs and dates; revoked or expired permissions disable new retrieval and follow required deletion/retention rules.
- [ ] **S3.8 — Deliver the reviewable result.** Summarize enabled filters and per-state/per-city coverage, source/rights decisions, exact validation performed, measured latency/payloads, operating assumptions and remaining gaps. Keep deployment, external requests and any paid/shared-storage decisions outside the authorized scope unless separately approved.

### S3 validation and acceptance gate

Map/inspector/print must agree on geography, range, totals, suppression and provenance for the same selection. No source may convert unavailable, stale, partial, outside-coverage or suppressed into a definitive zero or safe-area statement. Verify custom-date restrictions remain enforced at the server, independent of UI controls. Browser/mobile/print checks and real permitted upstream aggregate reconciliation are required in addition to focused automated tests.

Final acceptance records the actual enabled coverage for every requested state and category. It must explicitly list link-only/deferred sources and periods that remain unsupported. No subjective safety score, resident tracking, protected-demographic recommendation, unauthorized storage or public deployment is part of completion.

## Shared design and operating decisions

Proposed aggregate contract: source ID and release, geography ID/level/boundary vintage, fixed bin, date basis/timezone, official category definition, measurement unit, screened value/suppression status, coverage/participation, publication and retrieval timestamps, quality/partial status, source/terms links and attribution. This can extend existing report/source models; it does not require a new database schema.

Rendering: use choropleths for source-published areas and approved fixed-grid density only when genuinely supported. Raw point clustering cannot anonymize crime GeoJSON. Facility points can use existing MapLibre clustering. Preserve full-cell totals across viewports, deduplicate IDs, and do not substitute bounded point samples for complete aggregate queries.

Rights and failure behavior: source-specific allowlists, named fields, bounded queries, quotas/cooldowns and explicit status. Suggested statuses include `found`, verified `no_features`, `partial`, `suppressed`, `outside_coverage`, `coverage_unknown`, `not_queried`, `unavailable`, `source_error` and `withheld_rights`; extend existing types minimally after baseline review. Positive broad geography does not prove full reporting participation.

Free-operation target: $0 dataset fees and no new database. Hosting and egress depend on existing quotas and commercial-use eligibility; no guaranteed free production SLA. Start with source-specific public caches and optional small gzip summaries. If usage exceeds allowances, reduce views, detail, refresh frequency or use link-outs before proposing any paid service. See the audit's explicit request/egress assumptions.

## Current stop point

All checkboxes are **proposals, not work performed**. Live counts/aggregate reconciliation, unresolved licenses, current API/schema behavior, browser/mobile/print tests and load measurements remain future work. The audit itself changed only the three requested documents.

**STOP — obtain explicit user approval before beginning implementation.**
