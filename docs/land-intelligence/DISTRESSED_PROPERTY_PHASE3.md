# Distressed Property Intelligence: Phase 3

**Historical phase snapshot.** Current coverage, permissions, validation and release limits are consolidated in [DISTRESSED_PROPERTY_FINAL_AUDIT.md](DISTRESSED_PROPERTY_FINAL_AUDIT.md).

**Historical Phase 3 report.** The subsequent user-approved monitoring work is documented in [DISTRESSED_PROPERTY_PHASE4.md](./DISTRESSED_PROPERTY_PHASE4.md). Browser signoff and source restrictions remain outstanding.

Implementation and validation: November 29, 2026 (America/Denver). App: `/land-intelligence`.

**The map and discovery improvements are implemented locally. Browser validation and screenshots remain blocked; Phase 3 has no desktop/mobile browser signoff.** No public deployment, source activation, additional subscription or Phase 4 work occurred.

## Audit before changes

Phase 1/2 were read and the original **34 distress tests passed** before changes. The existing `DistressPanel`, evidence/import controls, map source lifecycle, exact parcel resolver, inspector, source registry, curated Boulder corpus and caches were retained.

The audit found basic filters, an upcoming-only calendar, unclustered points, no opportunity-colored parcel outlines, and a browser test that assumed the earlier panel structure. Selection already used exact county/APN resolution; this behavior remains authoritative.

## Completed map work

- The existing Distressed Property layer now draws above other land-context overlays.
- MapLibre's existing GeoJSON clustering runs through zoom 14, with expansion on cluster click/tap. Clusters appear from zoom 4. Parcel outlines appear from zoom 13.
- Color and letter keys distinguish foreclosure, pre-sale proceedings, delinquency, tax liens, tax deeds, short sales, bank-owned, government-owned and potential records. No new category is treated as an enabled source.
- Multiple records for the same parcel share one marker. Cluster counts represent parcels; numbered individual markers represent multiple records. Mixed categories use a neutral marker and are distinguished in the list/inspector.
- Outlines reuse the exact validated service geometry, including multipart polygons. No boundary is inferred from imported coordinates. A weaker notice association receives a dashed outline and an explicit text label.
- One memoized, deferred filtered result set drives both map and list. Optional map-view filtering uses the actual viewport bounds.
- Selecting a point or highlighted parcel resolves the exact identity again and opens the existing inspector. Returning to opportunities preserves the selected parcel and highlights matching list records.
- Fit results uses real coordinates and padding for the discovery panel. Opportunity selection offsets the camera around the existing mobile/tablet inspector.
- Compact screens collapse the existing map tools during discovery, with an accessible Tools toggle to restore them. Opening discovery switches to inspect/browse mode and closes the expanded map-filters menu; drawings and other datasets are not deleted.

The real corpus still contains **8 records across 7 parcels**. It has six unverified court proceedings and two historical tax/deed events, with **zero confirmed upcoming auctions**.

## Discovery filters and presentation

The existing panel now offers:

| Filter | Behavior and data limits |
| --- | --- |
| State / county / city | Currently Colorado; city/locality comes from the GIS record, not an inferred mailing city. Pending surrounding counties remain identifiable as unavailable coverage |
| Property type | Uses reported parcel classifications; unknown values remain unclassified |
| Opportunity type | All requested categories represented; short sale, bank-owned and other unconnected types are explicitly marked as having no connected source |
| Published status / verification | Independent lifecycle status and confirmed/historical/resolved/unverified classifications |
| Valuation range | Uses the published value and its named basis |
| Published minimum-bid range | Excludes original principal and missing amounts |
| Published tax-amount range | Excludes bids, original principal and missing amounts; no payoff claim |
| Next 7 / 30 / 60 / 90 days | Uses actual published auction dates in Mountain time; includes today and the final day of the named window. Court response deadlines are excluded |
| Historical | Includes historical and source-resolved records |
| Auction date range / map view | Shares the same result set across list and map |

Current/unverified research records are shown ahead of historical records in the default list. Selected parcels have both text and visual indicators. Loading, fetch failure, stale evidence, unreported financial amounts, unavailable categories and zero matching covered records have separate messages.

Refinement controls, source coverage, source health and imports use native disclosures. Rendering is limited to 50 cards at a time with a Show more control; all matching parcels remain available to the map. Focus indicators, 44-pixel control sizing, Escape-to-close, return focus and non-color category labels were added or retained.

**Current data limitation:** all seven parcels are unclassified in the permitted map feed's property-type field. The filter works for reported types, but residential/condominium use is not guessed. The existing inspector retains its richer records under its existing gates.

## Calendar and property inspection

The existing calendar is extended with upcoming, postponed, cancelled, historical and all-event views, plus month navigation. Upcoming filtering reuses the previous auction-grouping logic.

- Published auction dates remain separate from court response deadlines.
- Cancelled/postponed entries may refer to the last published schedule when no new date exists; that date is labeled, never invented.
- Current verification timestamps and source notices are available with events. A separately evidenced published auction URL is supported; none is fabricated for the current corpus.
- Placement on a calendar does not make an event confirmed.
- The existing parcel inspector presents opportunity evidence alongside its valuation, characteristics, comparables, zoning/development and environmental/flood sections. Those integrations and source guards were reused, not replaced.

Financial context explicitly separates minimum bids, asking prices, published taxes, original loan principal, unclassified amounts and the parcel's named valuation basis. GIS source-received dates are labeled as such, not as valuation dates.

A price-to-value ratio is available only for an explicitly parcel-scoped published bid/asking price, a single-parcel property-sale record, an available named valuation basis and nonconflicting evidence. Tax-lien investments, delinquency records, case-wide amounts and multi-parcel cases are excluded. It is a factual comparison of reported figures, not a market-value estimate or return calculation.

**No current corpus record has a published bid or asking price**, so no actual price-to-value ratio is displayed. The six original loan figures are never substituted for those missing prices.

## Real-data and regression verification

- **257/257 Land Intelligence regression tests passed**, including **54 distress tests**. Phase 3 adds 20 tests covering filter boundaries, clustering through the installed library, unique-parcel counting, multipart outlines, unsupported category coverage, financial classification/allocation, multi-parcel safety, calendar states, stale evidence and bounded rendering.
- Whole-repository `npx.cmd tsc --noEmit --pretty false`: passed.
- `git diff --check`: passed.
- The running application route returned HTTP 200.
- Read-only validation again exercised all seven existing parcel identities and their existing property-detail API responses. Both Folsom unit 402 and Buckingham unit 4/building J retain their reviewed association evidence.
- Actual discovery API validation returned **8 records, 7 unique markers, 7 outlines and 0 confirmed upcoming auctions**. Exact Folsom/APN search returns one record; historical filtering returns two; upcoming-seven-day and published-minimum-bid filtering return zero.

The underlying association limits remain unchanged: six stronger APN/account/legal associations and one explicitly weaker reviewed-address association. Actual multi-parcel sales are absent from the permitted corpus; tests use isolated fixtures for those cases, never application seed records.

Review artifacts:

- [Regression summary](./phase3-artifacts/regression-summary.json)
- [Full regression output](./phase3-artifacts/regression-tests.txt)
- [Actual discovery response counts, filters and timings](./phase3-artifacts/discovery-metrics.json)
- [Seven-parcel/detail validation](./phase3-artifacts/records-validation.json)
- [Browser attempt result](./phase3-artifacts/browser-results.json)

### Accessibility and performance scope

Static rendered-DOM tests passed for named controls, unique IDs, disclosure references, selected-item semantics and absence of nested interactive controls. The panel's six tested foreground/background text-token pairs meet 4.5:1 contrast. These checks do **not** establish full WCAG conformance, computed browser contrast, keyboard/screen-reader behavior or touch usability.

Under the full regression run, preparation of 1,000 test-only records measured **11.35 ms median / 24.44 ms p95**. This measures projection/filter/GeoJSON CPU helpers, not WebGL frame rate. A cached Mountain-time formatter avoids constructing one per record.

Four local development API measurements were **210.64, 10.88, 10.31 and 11.86 ms**, with a **39,768-byte** response. These are small-sample local timings with development/cache effects, not production throughput or provider latency guarantees. Rendering remains capped at 50 cards per increment. The existing source-batch/record limits remain in place; no statewide continuously refreshed feed is implied.

## Browser testing and screenshots: blocked

The managed Chrome process still exits before the app loads with code **2147483651**. Earlier diagnostic attempts identified GPU subprocess access denied (-1073741790); standard headless/software configurations did not resolve it. Browser sandbox/security settings were not disabled.

No connected browser/document session or listening CDP endpoint was available on the checked local debugging ports. The user-provided `http://localhost:3000/land-intelligence` identifies the application; it does not provide a browser debugging connection. Instructions were supplied for a separate authorized Chrome test profile.

The updated browser script can attach to `LAND_BROWSER_CDP_URL`, create its own test tab, and test actual cluster clicks, a real condominium marker selection, map/list synchronization, unavailable-category filters, calendar modes/month navigation, import gates, browser accessibility-tree exposure, Escape/focus behavior and retained map tools. It can capture browser metrics and real screenshots at all three sizes below. It never activates sources or changes another tab.

| Viewport | Screenshot / interaction result |
| --- | --- |
| Desktop 1440 x 1000 | Not captured; browser execution blocked |
| Tablet 820 x 1180 | Not captured; browser execution blocked |
| Mobile 390 x 844 | Not captured; browser execution blocked |

**There are no fabricated or placeholder screenshots.** Actual map interaction, responsive layout, touch, browser accessibility and browser performance remain unverified. The saved failure artifact is not a passing browser test.

When an authorized debugger is available:

```powershell
$env:LAND_BROWSER_CDP_URL='http://127.0.0.1:9222'
node scripts/land-intelligence/check-distress-browser.mjs
```

Successful captures are written into `docs/land-intelligence/phase3-artifacts/` as discovery, inspector and calendar PNGs for desktop/tablet/mobile. The browser script validates the debugging endpoint independently of `LAND_BROWSER_URL`.

## Source safeguards, costs and next gate

The reviewed Boulder corpus remains development-only and disabled in production even with its feature flag set. All original 11 unresolved provider sources remain disabled. Arbitrary imports cannot expand the finite corpus. No source rights, status verification or production safeguards were weakened.

**Additional costs incurred: $0. Recurring data-subscription commitments: $0. New purchased services, infrastructure or dependencies: none.** Clustering uses the existing MapLibre infrastructure; tests use already installed packages. Existing hosting/compute and human review time are unmeasured.

No public deployment or Phase 4 work occurred. **Stop before Phase 4.** Complete the blocked browser checks and screenshot review in an authorized browser environment before treating Phase 3 as fully validated.
