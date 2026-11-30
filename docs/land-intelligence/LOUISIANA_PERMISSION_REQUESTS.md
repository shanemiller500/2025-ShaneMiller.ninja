# Louisiana permission and terms requests (drafts, not sent)

Prepared 2026-11-29 for decisions D1 and D3. **Nothing here has been sent.** Send only with your approval, from your own address. Contact addresses are given only where the publisher prints one in its own data notice; for the others, use the publisher's contact page and confirm the address first.

Each request asks for the same thing:

- Permission to **query the publisher's public service live** and **display** the results with attribution, in a free personal research tool (Land Intelligence on shanemiller.ninja).
- **No resale**, and **no bulk copy redistributed**.
- **Owner mailing addresses and contact fields are never requested.**

## Template

> **Subject:** Permission to display [dataset] in a free property research map
>
> Hello,
>
> I maintain Land Intelligence, a free, non-commercial property research map (https://shanemiller.ninja/land-intelligence). It shows public parcel boundaries and published assessor facts, each with its source and a link back to the publisher.
>
> I would like to show [dataset name] ([service URL]) for [Parish] Parish. The map would query your public service live, one map view or one selected parcel at a time. It would not store or resell a copy, would credit "[attribution]", and would never request owner mailing addresses or contact details.
>
> Your service currently states [quote or "no licence or terms of use"]. Could you confirm whether this use is permitted, and the attribution you prefer? If there are terms I should follow, or a different service I should use, I would be glad to follow them.
>
> Thank you,
> [name]

## Parish parcel layers (rights pending; served only in local preview)

| Parish | Publisher and service | What the publisher states now | Where to send |
| --- | --- | --- | --- |
| Orleans | City of New Orleans, `gis.nola.gov/.../LGIM/TaxParcelQuery/MapServer/0` (and Orleans Parish Assessor) | General-information disclaimer; open-data "Parcels" has no licence, unlike the city's CC0 datasets | City of New Orleans open data / GIS team (data.nola.gov contact). Also ask whether the Parcels dataset can carry the CC0 licence used by the city's permits and zoning data |
| Jefferson | Jefferson Parish Planning Department, `jpgis.jeffparish.net/.../Parcels/MapServer/0` | No licence; planning-purpose disclaimer | Jefferson Parish GIS / Planning Department |
| St. Tammany | St. Tammany Parish Assessor's Office and Parish GIS, `STP_Parcels_2025` | "Provided as required under the public records law"; disclaims other uses | St. Tammany Parish Assessor's Office, IT department (the notice names a contact) |
| Calcasieu | Calcasieu Parish Police Jury GIS, `HubLayers/Parcels` | No licence | Calcasieu Parish Police Jury GIS |
| Ouachita | City of Monroe GIS, `Public_Parcels` ("Ouachita Parish parcels for public consumption") | No licence | City of Monroe GIS; copy the Ouachita Parish Assessor |
| Terrebonne | Terrebonne Parish Consolidated Government, `Assessor/Parcel` | No licence | TPCG GIS; copy the Terrebonne Parish Assessor |
| Acadia | Acadia Parish Assessor (public view hosted by its vendor) | No licence | Acadia Parish Assessor |
| St. Bernard | St. Bernard Parish Government, `ComDev/Parcels3` | "Provided for public information only" | gis@sbpg.net (printed in the layer's notice) |
| East Feliciana | East Feliciana Parish Assessor, `EFAOParcelsPV` | No licence | East Feliciana Parish Assessor |

Also ask Tangipahoa (TanGIS) whether its existing terms ("no limitations … except that they may not be marketed or sold to third parties", attribution required) also cover `TaxParcelAssessment_A`. That layer carries values, sale prices and the tax-sale flag; it is not shown until confirmed.

## State and federal sources for Phase L2 (D3)

| Source | Rights found 2026-11-29 | Request |
| --- | --- | --- |
| LDOTD, Roads and Highways open data (roads, bridges) | DOTD's own catalog items: **"There are no use limitations of this data as provided by the Louisiana Department of Transportation and Development."** | **None needed.** Cleared with attribution "Louisiana Department of Transportation and Development". |
| GOHSEP, `louisiana_hospitals` | "None (Public Use)" (source: ORNL / NGA HSIP) | None needed for hospitals. The emergency-operations-centre layers state nothing: ask GOHSEP if needed. |
| DENR Office of Conservation and Office of Coastal Management, SONRIS GIS (`sonris-gis.dnr.la.gov/.../DNRSvc/*`) | Copyright text "Louisiana Department of Natural Resources, Office of Conservation"; **no licence or terms located** (DENR's SONRIS page refuses automated reads) | **Send.** Ask to display wells, orphan-well inspections, injection wells, water wells, coastal use permits and caverns, live, with attribution. |
| CPRA, `cimsgeo.coastal.louisiana.gov` (projects, infrastructure, subsidence, levee gates) | Catalog items recommend that data be "directly acquired from the distributor … and not indirectly through other sources"; no use restriction stated | **Send** a short confirmation; live direct queries match their stated preference. |
| USACE, National Structure Inventory API (`nsi.sec.usace.army.mil/nsiapi`) | U.S. government work; public API with no key. **No terms page could be read** (403). NSI is partly built from licensed inputs (parcel and building attributes), so federal authorship alone does not clear it | **Send** a short confirmation to the USACE HEC NSI team: ask whether per-structure attributes (occupancy, foundation, first-floor height, value estimate) may be displayed. |
| LDWF, oyster leases and water bottoms (added in Phase L2) | No licence or terms on the layers; the oyster-lease layer also carries **lessee names**, which are never requested | **Send.** Ask to display lease boundaries, lease numbers and status only (no lessee fields), live, with attribution. |
| FEMA National Risk Index (census-tract hazard scores) | FEMA's own publication (U.S. government work), queried from FEMA's own ArcGIS Online organisation | **None needed.** Cleared in Phase L2. |
| OpenFEMA NFIP redacted claims | OpenFEMA terms: public data, attribution to FEMA, no implied endorsement; the dataset is already redacted to the census block group | **None needed.** Cleared. Shown only as census-tract totals, never attributed to one property. |

## Phase L3 sources (found 2026-11-30)

These were integrated for **local preview only** (`LAND_LA_PREVIEW_SOURCES`, ignored when `VERCEL_ENV=production`). Use the template above. Every request should also say that **owner names, mailing addresses and free-text notes are never requested**, and that records are shown as government records, not as listings or offers.

| Source | What it holds | What the publisher states now | Request |
| --- | --- | --- | --- |
| City of Shreveport, `AdjudicatedProperty` (5,838 parcels) | Adjudicated property list | No licence, terms or credits on the item or service. The layer also has owner, mailing address and legal description fields; these are never requested | **Send** to City of Shreveport GIS. Ask to display parcel outline, geographic number, property address and adjudicated flag. |
| Shreveport-Caddo MPC, `MPC_Zoning06022026_view` (110,614 records) | Official zoning by parcel | No licence on the item ("OFFICIAL" in its title) | **Send** to the Metropolitan Planning Commission. Ask to display the base zone and the previous zone. |
| City of Bossier City Engineering, `Adjudicated_Property` (157 parcels, edited 2026-11-30) | Adjudicated property list | No licence. A name field is never requested | **Send** to Bossier City Engineering. |
| New Orleans Redevelopment Authority (NORA), listings on `gis.nola.gov/.../apps/NORA` (207) | Land bank inventory with asking prices | City general-information disclaimer, not a licence. The listings are not on the CC0 open data portal | **Send** to NORA, copying City of New Orleans GIS. Ask whether listing points, prices and descriptions may be shown, with a link back. |
| Build Baton Rouge, `Properties_on_Hold` (243 parcels) | Adjudicated properties the land bank has on hold | Hosted on an East Baton Rouge GIS account, but **not** on the Public Domain data.brla.gov portal; no licence on the item | **Send** to Build Baton Rouge. Owner fields are never requested. |
| City of Monroe, `City_Properties` (748 city-owned, 270 adjudicated, last edited 2021) | Public ownership and adjudication | No licence. Also stale, so it would be shown as historical | **Send** only if a current list exists. Ask whether a maintained version is published. |
| Lafayette Consolidated Government, `LCG_UDC_Zoning` (1,012 polygons) and `LCG_Parcels_with_CAMA_Data_View` (about 120,500 parcels) | Zoning; parcels with assessment data | Served from LCG's own server (`maps.lafayettela.gov`) with no licence or terms. The parcel view has owner and mailing fields, which would never be requested | **Send** to LCG Planning, Zoning and Development and LCG GIS. This would add Lafayette Parish parcels and zoning. |

### Cleared in Phase L3 (no request needed)

| Source | Basis |
| --- | --- |
| East Baton Rouge adjudicated parcels (`shrr-fsqq`) and condemnations (`uu23-j77y`) | Public Domain on data.brla.gov, like the L1/L2 EBR datasets. The owner field and free-text notes are never requested. |
| New Orleans code enforcement active pipeline (`8pqz-ftzc`) | CC0 1.0 on data.nola.gov. |
| USACE National Levee Database embankments and leveed areas | USACE-authored, served from USACE's own GIS server; U.S. government work. |
| HUD Qualified Opportunity Zones | HUD's own layer (copyright text: U.S. Department of Housing and Urban Development); U.S. government work. |

### Investigated and not used

| Source | Why |
| --- | --- |
| Caddo Parish adjudicated properties (NLCOG, via `utility.arcgis.com`) | Served through a credential proxy, so it counts as token-restricted (D4). |
| New Orleans "Sheriff Sales – Lien Foreclosures" (`d52w-8nva`) | No licence, last updated 2018, and it lists defendants by name. |
| Lafayette adjudicated property copies (2017, hackathon account) and the Allen Parish 2023 copy (consultant) | Not the publisher's own copies (D4). |
| FEMA flood zones (Esri Living Atlas copy) | Esri Master License; FEMA's own NFHL is used instead. |
