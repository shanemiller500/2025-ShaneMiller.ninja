// Tiny, reviewed federal aggregate snapshot; no raw criminal or person records.
// Source: FBI UCR Summary of Reported Crimes in the Nation 2024, released August 2025,
// printed pages 1 (participation), 3 (violent estimate) and 10 (property estimate).
export const FBI_NATIONAL_2024 = {
  publisher: "FBI Uniform Crime Reporting Program", year: 2024, geography: "United States",
  geographicLevel: "national", released: "August 2025", reviewed: "2026-11-29",
  sourceUrl: "https://cde.ucr.cjis.gov/LATEST/resources/reports/UCR%20Summary%20of%20Reported%20Crimes%20in%20the%20Nation%202024.pdf",
  participatingAgencies: 16675, reportingPopulationPercent: 95.6,
  estimates: [
    { category: "Violent crime", offenses: 1221345, ratePer100000: 359.1, definition: "Murder/nonnegligent manslaughter, rape, robbery and aggravated assault" },
    { category: "Property crime", offenses: 5986400, ratePer100000: 1760.1, definition: "Burglary, larceny-theft and motor vehicle theft" },
  ],
  note: "Published national estimated offenses, not calls, arrests or convictions. This historical release is not a neighborhood statistic. Agency participation and methodology affect comparisons; local absence cannot be interpreted as safety.",
} as const;


// Reviewed official federal publication, printed pages 6-8. Percentages are publisher estimates.
export const FBI_NATIONAL_2025_TREND={year:2025,baseYear:2024,released:'2026-08',asOf:'2026-04-02',reviewed:'2026-11-29',participatingAgencies:17075,reportingPopulationPercent:96.2,sourceUrl:'https://cde.ucr.cjis.gov/LATEST/resources/reports/UCR_Summary_of_Reported_Crimes_in_the_Nation_2025.pdf',estimates:[{category:'Violent crime',offenses:1119768,ratePer100000:327.6},{category:'Property crime',offenses:5245768,ratePer100000:1534.8}],changes:[{category:'Violent crime',percent:-9.3},{category:'Property crime',percent:-12.4},{category:'Murder and nonnegligent manslaughter',percent:-18.1},{category:'Rape',percent:-7.6},{category:'Aggravated assault',percent:-7.2},{category:'Robbery',percent:-18.5}],note:'United States national estimates in the FBI 2025 publication, not state/agency/neighborhood/parcel findings. Published percentage changes compare 2024 to 2025 using the FBI revised 2024 base; do not recalculate from the separately pinned original 2024 snapshot. Reporting population coverage 96.2%; 17,075 participating agencies. Release August 2026; data as of April 2, 2026.'};
