# Texas and Utah: SQL and storage audit

**Audit only.** Date: 2026-12-05. This audit made no SQL writes, schema changes, imports, Firebase changes or new dependencies. Labels: **Verified** (measured on 2026-12-05), **Source-stated**, **Estimate** (method shown) and **To verify**.

## 1. Is there SQL infrastructure today? No (Verified)

| Check | Result |
|---|---|
| Database dependencies in `package.json` (pg, prisma, drizzle, knex, sqlite, mysql, supabase, neon) | **None.** Only `firebase` and `firebase-admin`. |
| `DATABASE_URL` / `POSTGRES_*` / `PG*` in `.env.local` | **None.** Env vars present: `LAND_ELPASO_DATA_APPROVED`, `LAND_COS_DATA_APPROVED`, `NEXT_PUBLIC_FIREBASE_*`. |
| Firestore use | `utils/firebase/client.ts`, `utils/geo/library.ts`, `useLibrary.ts`: the Atlas `GEO_DOCS` collection only. Land Intelligence does not use Firebase. `COMMUNITY_SAFETY_AUDIT.md` already records "No demonstrated need for Firebase". |
| Land Intelligence storage | **Versioned gzip JSON snapshots**, format `json-gzip-v1`: 256 hash buckets plus a `manifest.json`, under `data/land-intelligence/` |
| How snapshots ship | `next.config` `outputFileTracingIncludes` bundles only the current Boulder snapshot into the serverless function, and only when Boulder is approved (`next.config.js:7-18`) |
| Git | `data/land-intelligence/boulder/`, `elpaso/` and `distress/` and `app/land-intelligence/docs/*.csv` are git-ignored (`.gitignore:17-22`) |

**Measured local footprint (Verified):**
- boulder: 451 MB in total, four snapshots of 38–50 MB with 256 files each. The live snapshot holds 130,112 parcels in about 50 MB, roughly **384 B per parcel gzipped** using the rich schema 3, which includes comps and history.
- elpaso: 60 MB.
- market: 9 MB.
- comps: 6 MB.
- ecmc: 4 MB.
- la: 1 MB.
- Boulder source CSVs: 3.6–60 MB each.
- `distress-store.ts` caps a snapshot at 2 MB.

**Conclusion:** the app has no SQL and works well with live ArcGIS queries plus small bundled snapshots. That pattern scales to Utah unchanged. It does **not** scale to Texas, because Texas cannot be queried live (TxGIO has disabled query) and Texas is about 110 times the size of Boulder.

## 2. Measured sizes

| Dataset | Records | On disk | Label |
|---|---|---|---|
| TX StratMap county zips (253) | 14,279,874 | 6.16 GB zipped | Verified |
| …unzipped `.shp` (geometry) | — | 4.25 GB, about **298 B per parcel** | Verified |
| …unzipped `.dbf` (fixed width, padded) | — | 30.67 GB; 1.30 GB as compressed members | Verified |
| …county GDBs | — | 6.81 GB | Verified |
| TX statewide GDB | — | 2.71 GB zipped, 6.56 GB unzipped | Verified |
| TX populated attribute text (all audited fields incl. mail) | — | about 246.5 B per record, **≈3.5 GB** raw | Verified (streamed) |
| **TX minimal attribute shard, Travis** (prop_id, geo_id, owner, legal, areas, land use, values, situs, tax year, year built; **no mail fields**) | 386,752 | 166.6 MB raw JSON → **19.06 MB gzip-9 = 49.3 B per parcel** | **Verified** (built in memory only; nothing written) |
| TX minimal shards, statewide | 14.28M | **≈0.70 GB gzip** (49.3 B × 14.28M) | Estimate. Rural counties may compress differently. |
| TX minimal shards, 12 priority metros | 6,364,760 | **≈314 MB gzip** | Estimate |
| TX minimal shard, Harris | 1,546,774 | **≈76 MB gzip** | Estimate |
| TX parcel vector tiles (PMTiles, z12–z16, `prop_id` only) | 14.28M | **≈1–2 GB** | **Estimate**: vector tiles typically come to 25–50% of shapefile geometry. **Must be measured with a Harris pilot before any decision.** |
| UT statewide parcels | 1,602,275 | 0 B (live) | Verified count |
| UT LIR | 1,771,374 | 0 B (live) | Verified count |

## 3. Options compared

| Option | Texas | Utah | Storage | Cost | New infrastructure | Verdict |
|---|---|---|---|---|---|---|
| **A. Live queries only** (current pattern) | **Not possible statewide.** TxGIO query is disabled. Possible per county where a CAD publishes a queryable service (to verify for the 12 metros). | ✅ UGRC parcels + LIR + county owner services, all queryable | 0 | $0 | None | **Use for Utah. Use for Texas metros only where a CAD service exists.** |
| **B. TxGIO raster tiles** (export/WMS) | ✅ Statewide boundary *picture*; click cannot return a parcel | n/a | 0 | $0 | None | **Use as the Texas boundary layer in T1.** No attributes. |
| **C. County-sharded build** (existing `json-gzip-v1` pattern: attribute shards by county and hash bucket, plus PMTiles for click geometry) | ✅ Statewide owners, values and land use with click | Not needed | ≈0.7 GB attributes + ≈1–2 GB tiles (estimate) | $0 if hosted on a free tier | **Object storage with HTTP range support**: none exists in the project today | **Recommended for Texas**, after a measured pilot and a hosting approval |
| D. Bundle snapshots into the Vercel function | Metros alone ≈314 MB, above the 250 MB unzipped function limit (Source-stated, Vercel; to verify current limit) | — | — | — | None | **Not viable** beyond a few small counties |
| E. PostGIS (managed) | ✅ | ✅ | ≈200 B attributes + ≈298 B geometry + ≈30 B row overhead + ≈100 B indexes ≈ **630 B × 14.28M ≈ 9 GB** (estimate) | Free tiers are about 0.5 GB (Supabase, Neon; to verify), so this is **paid** | New database + new dependency | **Not recommended.** Fails the free-only rule and needs approval. No query in the product needs SQL joins. |
| F. Firebase / Firestore | Document reads per parcel; 14M documents | — | ≈9+ GB | Paid above the free quota | Firebase changes | **Not recommended.** Wrong tool for spatial data; the brief forbids it without demonstrated need. |
| G. Open SGID PostGIS (read-only, public) | n/a | Optional bulk joins (water rights, land ownership) | 0 | $0 | Postgres client dependency (needs approval) | **T3 only, if a need appears.** Per-parcel FeatureServer queries are enough. |

### Hosting for option C (needs your approval; no account created)

| Host | Free allowance | Fit | Notes |
|---|---|---|---|
| Cloudflare R2 | 10 GB-month storage, zero egress (Source-stated; to verify) | ✅ Range requests for PMTiles; CDN | New vendor account |
| Firebase Storage (existing project) | Depends on plan; newer buckets may need the Blaze plan (to verify) | ✅ Range requests | Counts as a Firebase change, which the brief forbids without approval |
| Vercel Blob | Small hobby allowance (to verify) | ✅ | Likely too small for 2–3 GB |
| Repository / `public/` | — | ❌ | GBs in git or in the deployment: no |

**Recommendation:**
1. **Utah:** option A. Zero storage; add the LIR fields and county owner services live.
2. **Texas T1:**
   - Option B for statewide boundaries.
   - Option A for metros where a CAD service exists.
   - Plus a **local, unpublished Harris pilot** of option C to *measure* PMTiles and shard sizes, as the Boulder snapshots were measured.
3. **Texas T1 decision gate:** with the measured numbers, you choose a host for option C, or stay with A + B. No database.

## 4. Snapshot design for option C (if approved)

This reuses the existing `json-gzip-v1` conventions from `boulder-import.mjs`.

**Layout:**
- `tx/<fips>/snapshot-<iso>/<bucket>.json.gz`, with buckets by `hash(prop_id) % 64`; small counties get 1 bucket.
- A manifest `{format:'json-gzip-v1', schema, county, fips, parcelCount, sourceRelease:'2026-10-01', licence:'CC0-1.0', droppedFields:['mail_*']}`.

**Fields kept:** `prop_id, geo_id, owner_name (as published; suppressed text kept verbatim), legal_desc, legal_area+unit, gis_area, stat_land_use, loc_land_use, land_value, imp_value, mkt_value (parsed from text, 0 → null), situs, tax_year, year_built (0 → null)`.

**Fields dropped:** `mail_addr, mail_line1/2, mail_city, mail_stat, mail_zip`. `name_care` is kept off any index.

**PMTiles:** `tx-parcels-<release>.pmtiles`, z12–z16, holding only `prop_id` and `fips`. Clicking a parcel reads its feature, then fetches one shard.

**Versioning:** keep the current and previous release, then delete older ones. Releases are annual.

**Refresh:** TxGIO is annual, so this is a manual rebuild with no scheduled job. The release date shows in the inspector.

**Estimated annual cost:** $0 on a free tier. Bandwidth: a shard is about 0.2–1.2 MB per click (estimate from 49 B × bucket size) and is cached.

## 5. Utah live-query cost

- **Per parcel inspection:** +1 LIR query (UGRC, anonymous; the existing `parcel-classify.ts` already pages LIR at 2,000 records per page) and, once rights are confirmed, +1 county owner query for 4 counties.
- **UDOT inspection group:** about 6–8 point or buffer queries per inspection, in parallel, with the existing 8 s timeouts.
- **Storage:** 0.
