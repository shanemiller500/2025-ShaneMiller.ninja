export const SEATTLE_CRIME_URL = "https://data.seattle.gov/Public-Safety/SPD-Crime-Data-2008-Present/tazs-3rd5";
export const SEATTLE_CALLS_URL = "https://data.seattle.gov/Public-Safety/Call-Data/33kz-ixgy";
export const MCPP_URL = "https://services.arcgis.com/ZOyb2t4B0UYuYNYH/arcgis/rest/services/MCPPs_WebMerc/FeatureServer/0";
export const CRIME_YEARS = [2023, 2024, 2025] as const;
// NIBRS codes, not subjective risk classifications. Categories overlap; never sum them.
export const CRIME_CATEGORIES = [
  {id:"violent",label:"Violent crime",where:"offense_category='VIOLENT CRIME'",sensitive:true},
  {id:"property",label:"Property crime",where:"offense_category='PROPERTY CRIME'"},
  {id:"burglary",label:"Burglary",where:"nibrs_offense_code='220'"},
  {id:"robbery",label:"Robbery",where:"nibrs_offense_code='120'"},
  {id:"assault",label:"Assault",where:"nibrs_offense_code in ('13A','13B','13C')"},
  {id:"vehicle",label:"Vehicle theft",where:"nibrs_offense_code='240'"},
  {id:"theft",label:"Theft",where:"nibrs_offense_code like '23%'"},
  {id:"vandalism",label:"Vandalism",where:"nibrs_offense_code='290'"},
  {id:"arson",label:"Arson",where:"nibrs_offense_code='200'"},
  {id:"drugs",label:"Drug-related offenses",where:"nibrs_offense_code in ('35A','35B')"},
  {id:"firearms",label:"Firearm-related offenses",where:null},
  {id:"sexual",label:"Reported sexual offenses",where:"nibrs_offense_code in ('11A','11B','11C','11D','36A','36B')",sensitive:true},
  {id:"calls",label:"Police calls for service",where:"calls"},
] as const;
export type CrimeCategory = typeof CRIME_CATEGORIES[number]['id'];
export function crimeBand(value: unknown): {band:number;label:string} | null {
  const n=Number(value);
  if (!Number.isSafeInteger(n)||n<5) return null;
  return n<20?{band:1,label:"5–19"}:n<50?{band:2,label:"20–49"}:n<100?{band:3,label:"50–99"}:n<250?{band:4,label:"100–249"}:{band:5,label:"250+"};
}
export function seattleView(b:readonly number[]) { return b[0]<-122.23&&b[2]>-122.45&&b[1]<47.74&&b[3]>47.48; }
