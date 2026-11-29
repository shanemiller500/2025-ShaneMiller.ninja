# Permission requests: El Paso County, City of Colorado Springs, Colorado Springs Utilities

**Drafts only. Not sent.** Prepared 2026-11-28 for the El Paso County expansion (see `COLORADO_SPRINGS_EXPANSION_PLAN.md`). Fill in the bracketed fields before sending. Recipient addresses were not verified, so use each office's published contact route.

Record every reply in `app/land-intelligence/inspection-sections.ts` (`SOURCE_RIGHTS`: `elpaso-assessor`, `elpaso-gis`, `cos-gis`). Turn on a source only with the matching flag (`LAND_ELPASO_DATA_APPROVED`, `LAND_COS_DATA_APPROVED`), and only once the written permission covers the use described.

| # | To | Covers | Terms that require permission |
|---|---|---|---|
| 1 | El Paso County: Board of County Commissioners, through the Assessor's Office and the County GIS office | Assessor weekly parcel file, monthly sales files, County GIS services | "No part … may be reproduced; used to prepare derivative products; or distributed without the specific written approval of the Board of County Commissioners." The county website reserves all rights in data compilations and downloads. |
| 2 | City of Colorado Springs: GIS office (Information Technology) | City GIS services: zoning, planning, buildings, stormwater, right-of-way, surveys, geologic hazards | "May not be reproduced, modified, distributed, published, used to prepare derivative works, publicly displayed or commercially exploited … without the prior express written consent of the City of Colorado Springs and Colorado Springs Utilities." |
| 3 | Colorado Springs Utilities: GIS or records office | The same City GIS items, which the City publishes "on behalf of" CSU | The same notice names CSU as a party whose consent is required. |

---

## 1. El Paso County

**Subject:** Request for written permission to display El Paso County assessor and GIS data in a free, non-commercial property research tool

Dear [Assessor's Office / Board of County Commissioners, via the GIS office],

I build Land Intelligence, a free, non-commercial property and land research tool on my personal portfolio site ([URL]). For each parcel, it shows public records next to their official sources: FEMA flood maps, USDA soils, USGS terrain, state oil and gas records and Census market data. I would like El Paso County parcels to show the County's own records as well, and I am asking for the Board's written approval to do so, as your data notice requires.

**Data requested**
1. The Assessor's weekly parcel file (EPC Parcel Data, with the published layout) and the monthly and reappraisal sales spreadsheets, from assessor.elpasoco.com/assessordata.
2. Read-only queries to these public County GIS services at gisservices.elpasoco.com: ZoningConsolidatedEPC, PlanningProjects, special-district layers, SurveyPoints and the PPROEM hazard layers.

**How it would be used**
- Values, building characteristics (year built, area, rooms) and qualified sales would appear only for the parcel a visitor selects. Each value would carry its source, its file date and a link to the Assessor's record.
- **Owner mailing addresses would never be shown or stored.** Owner names would appear only as published.
- Sales would be labeled with the Assessor's own qualification comment. No sale would be presented as a market value unless the Assessor marks it arms-length.
- Comparable-sales value ranges would be labeled as calculated estimates, never as an appraisal or as the Assessor's value.
- No bulk redistribution: no downloads of the files, no API for third parties, no resale. The site is free and has no advertising.
- The County's disclaimer and any attribution wording you specify would appear on every page that uses the data.
- If you withdraw permission, the data would be removed promptly.

**Questions**
1. May the tool display these records as described? Are there conditions (attribution text, refresh limits, excluded fields)?
2. Is there a preferred feed or service for automated use, so that the weekly file is not downloaded more often than needed?
3. If the weekly file is not available for this use, would read-only queries to the County GIS services be acceptable on their own?

Thank you for considering this. I am happy to send screenshots or a demonstration.

[Your name]
[Contact details]

---

## 2. City of Colorado Springs

**Subject:** Request for written consent to display City GIS data in a free, non-commercial property research tool

Dear City of Colorado Springs GIS team,

I build Land Intelligence, a free, non-commercial property and land research tool on my personal portfolio site ([URL]). The City's GIS services (gis.coloradosprings.gov) carry a notice requiring the express written consent of the City and Colorado Springs Utilities before the data is publicly displayed, so I am asking for that consent before connecting any of it.

**Services requested** (read-only, parcel-by-parcel queries, plus map tiles drawn from your server):
- PlanningZoning: base zones with the published UDC summaries, and the overlay layers.
- PlanningLandUseEntitlements, PlanDevTracker_PRO and PlanningCompPlan: entitlements, applications, land use and special districts.
- BuildingsImpSurfaces and ZoningPortal/Buildings: footprints and building heights.
- PublicWorksStormwater: storm lines and structures, drainage fee basins and floodplain.
- PublicWorksEngineering and RightofWayManagement: construction-plan index, survey monuments and right-of-way.
- GeologicHazards, Wildfire_Mitigation and LandRecords (subdivision plats only).

**How it would be used**
- Records would appear only for the parcel a visitor selects. Each record would show its layer name, edit date and a link back to the City's service, plus your disclaimer and any attribution you specify.
- Nothing would be bulk-copied, redistributed or resold. The site is free and has no advertising. Owner names and owner mailing addresses from LandRecords would not be used.
- Zoning would be labeled as the published map, with a link to the official UDC and the City's planning office.
- Utility and stormwater data would be labeled as not a locate. Visitors would be directed to 811 for excavation.
- If you withdraw consent, the data would be removed promptly.

**Questions**
1. May the tool display these layers as described, and under what conditions?
2. Do you want to coordinate this request with Colorado Springs Utilities, or should I write to CSU separately (as I am doing in parallel)?
3. Are there layers you would prefer I exclude, such as stormwater for security reasons?

Thank you for considering this.

[Your name]
[Contact details]

---

## 3. Colorado Springs Utilities

**Subject:** Consent request: City GIS data published on behalf of Colorado Springs Utilities

Dear Colorado Springs Utilities GIS / Records team,

The City of Colorado Springs' GIS services state that they are published on behalf of Colorado Springs Utilities and may not be publicly displayed without the written consent of both the City and CSU. I have asked the City for consent to display the layers listed below, parcel by parcel, in Land Intelligence, my free, non-commercial property research tool ([URL]). I am writing to ask for CSU's consent as well.

- **Layers:** zoning and planning, building footprints, stormwater (storm lines, inlets, outlets and drainage fee basins), right-of-way, survey monuments, the construction-plan index and geologic hazards.
- **Not requested:** CSU water, wastewater, gas or electric network data. The tool will keep directing visitors to 811 and to CSU for utility locations.
- **Use:** display only for a selected parcel, with source links, dates and your disclaimer. No bulk copying, redistribution or resale. Removed promptly if consent is withdrawn.

May I have CSU's consent for this use? Please also say whether any layer should be excluded or labeled differently.

Thank you,

[Your name]
[Contact details]

---

## Optional: Pikes Peak Regional Building Department

PPRBD's robots.txt disallows `/Search/`, so permit records are not queried. If you want permit history, ask PPRBD whether a data export or API exists for non-commercial display. Until then, the tool only links to pprbd.org.
