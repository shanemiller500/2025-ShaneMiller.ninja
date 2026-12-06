# Texas and Utah implementation plan

**Status: proposal only. Nothing below is implemented. Each phase starts only after your approval, and the plan stops again at the end of each phase.** Date: 2026-12-05.

Evidence:
- [TEXAS_STATEWIDE_DATA_AUDIT.md](TEXAS_STATEWIDE_DATA_AUDIT.md)
- [UTAH_UDOT_COMPREHENSIVE_AUDIT.md](UTAH_UDOT_COMPREHENSIVE_AUDIT.md)
- [TEXAS_UTAH_SOURCE_INVENTORY.md](TEXAS_UTAH_SOURCE_INVENTORY.md)
- [TEXAS_UTAH_SQL_STORAGE_AUDIT.md](TEXAS_UTAH_SQL_STORAGE_AUDIT.md)

**Constraints carried forward:**
- Free sources only. No new database, no Firebase change and no new dependency without approval.
- No owner mailing addresses, no owner-name search and no person profiles.
- Suppressed records stay suppressed. Never guess owners from neighbouring parcels.
- Never show assessed or appraised value as a sale price.
- Approximate pipelines are never shown as excavation-grade.
- Restricted sources (TxDOT, tokened RRC folders, secured UDOT layers) are link-out only.

## 1. Decisions needed before T1

| # | Decision | Recommendation |
|---|---|---|
| D1 | Texas storage: (A) CAD live services + TxGIO raster only; or (C) county-sharded build in object storage, after a measured local Harris pilot | Approve the **pilot** now. Choose the host after seeing measured sizes. |
| D2 | Show Texas owner names (StratMap CC0 owner of record) under the CO/LA rules (no mail fields, no owner search, suppressed kept as published) | Yes |
| D3 | Show "no stated licence" public data (Collin CAD, Dallas zoning and permits) with the Louisiana label | Yes, labelled |
| D4 | TxDOT: send a written-consent request (draft in §6), or federal NTAD/HPMS only | Federal now; consent request optional |
| D5 | Utah county owner names (Salt Lake, Utah, Weber, Tooele) after their terms are confirmed (drafts in §6) | Yes, per county, once rights are recorded |
| D6 | UDOT open layers with the "field-verify" disclaimer | Yes |

## 2. Map and UX plan (§11)

**Layers panel:**
- Add a "Texas" scope to `parcels`. In T1 this uses the TxGIO raster, labelled "boundaries only, click details where available".
- Add "Utah" to `parcel-value` (LIR `TOTAL_MKT_VALUE / PARCEL_ACRES`).
- Add new state-scoped layers:
  - TX oil and gas wells (RRC, zoom 12+)
  - TX pipelines, labelled "approximate"
  - UT and TX road traffic (AADT)
  - UT bridges (condition colour)
  - UT culverts (zoom 14+)
  - UT liquefaction, landslides and shallow groundwater
  - TX MUD and water districts
  - TX groundwater conservation districts

**Inspector:**
- **Ownership:**
  - Texas: "Owner of record (appraisal roll, 2026)". If suppressed, show "Withheld by the appraisal district". If the county is Smith or Donley, show "Not published in the statewide file; see <CAD link>".
  - Utah: "Ownership class (UGRC)", plus the county owner where rights allow.
- **Value:**
  - Texas: "Appraised market, land and improvement value (CAD, tax year 2026)". In the 20 counties with no value, show "Not published in the statewide file". Never show a price.
  - Utah: "County market value (LIR, as of <date>)".
- **Sales:**
  - Texas and Utah: "Sale prices are not public in <state>". Then show tract HMDA and Realtor.com medians, clearly labelled as area statistics.
- **Buildings (Utah LIR):** year built, effective year, sq ft, floors, construction material, house count, primary residence.
- **Tax (Utah):** tax district and tax entities. **Texas:** taxing units from CAD data where available, and the MUD from TCEQ.
- **Road frontage (new group):**
  - UT: UDOT AADT and trucks, lanes, speed, access category, functional class, surface, nearest bridge with condition.
  - TX: HPMS + NTAD.
  - CO keeps CDOT.
- **Subsurface and resources:**
  - TX: RRC wells within 2,000 ft (with `RELIAB` and NAD27/83), pipelines within 500 ft ("approximate; call 811"), survey abstract, and a separate "Mineral activity is not surface ownership" note.
  - TX water: TWDB wells, depth only, no names.
  - UT: UIC wells and mines.
- **Hazards (UT):** liquefaction class, landslide inventory, shallow groundwater depth, Quaternary faults (already national), earthquake history.
- **Coverage panel:** add `Texas` to `STATE_COVERAGE` and correct `Utah` (value and tax are partial from LIR, not "no").

**Filters (parcel search and selection):**
- Texas: land-use class (`stat_land_use` A–X), appraised value range, acres (`legal_area`/`gis_area`), year built, county. No owner filter.
- Utah: `PROP_CLASS`, `PROP_TYPE`, market value range, acres, year built, primary residence, tax district.
- Shared: in a flood zone, within X ft of a well or pipeline, AADT frontage above X, opportunity zone.

## 3. Phase T1: parcel foundation, ownership, storage

**Reuse items (no new source):**
- [ ] T1.1: Texas recognition:
  - [ ] TX box in `view-state.ts` ROUGH
  - [ ] `"48":"Texas"` and `"49":"Utah"` in `site-locate.ts` STATES
  - [ ] TX in `ParcelCommunitySafety.tsx` STATE_NAMES
  - [ ] `Texas` in `STATE_COVERAGE`
- [ ] T1.2: un-gate the 9 federal groups from `isLouisiana` to a state list {LA, TX, UT}, with `noaa-coastal` for LA and TX only. Widen the `market-hmda`, `market-dom` and `market-price-cuts` states to include TX and UT.

**Utah parcel and ownership work:**
- [ ] T1.3: Utah LIR parcel detail:
  - [ ] add a `ut` branch to `normalizeParcelDetail` and display `RECORDER`
  - [ ] fetch LIR fields by `PARCEL_ID`: values, acres, buildings, tax district, subdivision, `CURRENT_ASOF`
  - [ ] add UGRC CC BY 4.0 + disclaimer to `SOURCE_RIGHTS`
  - [ ] fix the Utah coverage text
- [ ] T1.4: Utah `parcel-value` layer from LIR.
- [ ] T1.5: Utah county owner names, **only for counties whose terms are recorded** (rights gate per county in `SOURCE_RIGHTS`). Match only on the parcel's own ID. Fields: name only, never address.

**Texas parcel work:**
- [ ] T1.6: Texas boundaries: a TxGIO export/WMS raster layer (zoom 14+, CC0, "AS-IS, not survey grade").
- [ ] T1.7: Texas CAD service audit for the 12 metros (read-only). Record service URL, terms, fields and count. **Harris and Dallas first** (no StratMap values).
- [ ] T1.8: **Local Harris pilot** of the county-sharded build:
  - [ ] PMTiles + `json-gzip-v1` shards, git-ignored and not deployed
  - [ ] measure size, build time and click latency
  - [ ] add value-text parsing, `0 → null`, the suppressed-text rule and the `mail_*` drop
- [ ] T1.9: Texas parcel source `tx` (key `tx:<fips>:<prop_id>`, `PARCEL_KEY` extended), behind an env flag. It uses CAD live services where they exist and pilot shards locally.

**Close-out:**
- [ ] T1.10: Tests: key regex, value parsing (`$355,120.00`, 0 values), suppressed text, no `mail_*` in any response, Smith and Donley messages, Utah LIR normaliser.
- [ ] T1.11: Report with measured sizes, then **STOP**. You decide D1 (hosting) with real numbers.

**Exit criteria:**
- Utah shows values, buildings and tax districts.
- Texas shows boundaries everywhere, plus attributes for the pilot and CAD-service counties.
- No storage beyond the local pilot. No new dependency.

## 4. Phase T2: engineering, environmental and infrastructure intelligence

**Road frontage:**
- [ ] T2.1: UDOT road-frontage group: UPLAN AADT 2024, LRS lanes, speed, access and functional class, and `UDOTBridgesOpenData` within 0.5 mi with ratings. Duplicates are resolved per §4 of the Utah audit.
- [ ] T2.2: Texas road frontage from FHWA HPMS + NTAD (NBI bridges, rail crossings, freight network). TxDOT stays link-out unless D4 consent arrives.

**Texas subsurface and water:**
- [ ] T2.3: RRC wells, injection, pipelines and survey abstracts (live, zoom 12+, 1,000-record pages). Accuracy labelling per §7 of the Texas audit.
- [ ] T2.4: TWDB wells (depth and status only), GCDs, water service areas, PUC CCNs; TCEQ water districts (MUD). Retry TCEQ GIS for the Edwards Aquifer zones.

**Utah hazards and water:**
- [ ] T2.5: Utah geologic hazards (liquefaction, landslides, shallow groundwater, epicentres), UIC wells, mines, culverts (HDR set).
- [ ] T2.6: Utah water rights (points of diversion) from the Division of Water Rights or Open SGID endpoint, once verified.

**Close-out:**
- [ ] T2.7: Tests and timing: every new group under 8 s with a timeout and a "source unavailable" state.
- [ ] T2.8: Report, then **STOP**.

## 5. Phase T3: advanced intelligence, remaining datasets, integration, optimisation, validation

**Texas statewide and metro data:**
- [ ] T3.1: If D1 approves hosting, publish the statewide Texas shards and PMTiles (about 0.7 GB + about 1–2 GB, to be measured).
- [ ] T3.2: Metro zoning, permits and ETJ: Dallas, Fort Worth (CC BY), Austin, San Antonio, Collin CAD permits; Houston "no zoning" notice; El Paso once found. Date-stamp ETJ layers (SB 2038).

**Utah datasets:**
- [ ] T3.3: Utah UDOT secondary layers (signals, projects/STIP without contacts, crashes aggregated, pavement, sidewalks, Mandli assets) and the UGRC tax entity and zoning layers.
- [ ] T3.4: Open SGID read-only bulk joins **only if** a feature needs them (would need a client dependency, so approval first).

**Reports, optimisation and validation:**
- [ ] T3.5: Map and report integration: PDF/report sections for road frontage, subsurface and hazards; filters per §2.
- [ ] T3.6: Optimisation: cache per-parcel results, check bundle size, keep shard bucket sizes under 1 MB.
- [ ] T3.7: Validation: 30 random parcels per state checked against the county record link; owner-suppression audit; check that no mailing address appears anywhere.
- [ ] T3.8: Final audit, then **STOP**.

## 6. Permission requests (drafts only; nothing sent)

**TxDOT (Open Data / GIS):**
> We'd like to display a small number of TxDOT open-data layers (AADT, roadway inventory, bridges) in a free, non-commercial property-research map, with attribution and a link to the TxDOT hub. Your licence requires written consent before distributing these layers to third parties. Could you give that consent, or tell us the right way to request it?

**Utah county assessors (Salt Lake, Utah, Weber, Tooele; also Davis, Cache, Summit, Washington):**
> We'd like to show the owner of record for one parcel at a time, when a user selects that parcel, in a free property-research map. The owner name would come from your public ArcGIS service, with attribution and a link to your record. We would not store or show mailing addresses, would not offer owner-name search, and would honour any GRAMA private classifications. Do your terms permit this?

**Collin CAD (data.texas.gov datasets with no stated licence):**
> May appraisal fields from your data.texas.gov datasets (values, exemptions, improvements) be displayed per parcel, with attribution, in a free property-research map?

**TxGIO (optional):**
> Is there a queryable endpoint for StratMap Land Parcels (the MapServer has query disabled)? We also noticed Donley County has been missing since 2024.

## 7. Risks

| Risk | Mitigation |
|---|---|
| Users read appraised value as price | Fixed labels, and a sales section that states non-disclosure |
| Suppressed owners revealed indirectly | Never join across parcels or sources; show suppressed text verbatim |
| Pipeline or well positions over-trusted | Approximate styling, `RELIAB` shown, "call 811" text, no excavation wording |
| Rights change (counties, TxDOT) | `SOURCE_RIGHTS` gate per source; flag off by default |
| Storage cost creep | Measure with the pilot first; free tier only; two releases kept |
| Stale counties (Sanpete 2015, Box Elder LIR 2020, Donley) | Per-county as-of dates in the inspector |
