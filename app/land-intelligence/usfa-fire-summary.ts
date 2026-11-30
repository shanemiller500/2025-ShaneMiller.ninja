import type {SafetyBlock} from "./safety-snapshot";
// Reviewed public USFA state profiles, NFIRS 2023 section only. No incident microdata.
export const USFA_FIRE_PROFILES=[
 {state:"Colorado",code:"CO",slug:"colorado",departments:256,fires:2.3,hazards:2.2,deaths:1.2,injuries:7.3},
 {state:"Utah",code:"UT",slug:"utah",departments:124,fires:4.1,hazards:4,deaths:2.4,injuries:5.8},
 {state:"Washington",code:"WA",slug:"washington",departments:305,fires:3.9,hazards:1.3,deaths:1.9,injuries:4},
 {state:"Florida",code:"FL",slug:"florida",departments:330,fires:1.6,hazards:1.4,deaths:1.6,injuries:8.9},
 {state:"North Carolina",code:"NC",slug:"north-carolina",departments:671,fires:4.4,hazards:3.3,deaths:1.9,injuries:8.6},
 {state:"Wisconsin",code:"WI",slug:"wisconsin",departments:772,fires:3.7,hazards:3.1,deaths:3.9,injuries:11.8},
 {state:"Louisiana",code:"LA",slug:"louisiana",departments:345,fires:6.5,hazards:3.3,deaths:1.9,injuries:3.3},
] as const;
export function fireProfileBlock(state:string):SafetyBlock|null{
 const p=USFA_FIRE_PROFILES.find(p=>p.state===state||p.code===state);if(!p)return null;
 return {sourceId:"usfa-fire-2023",title:"USFA historical fire statistics",status:"found",period:"2023 calendar year; pinned published summary",geography:p.state+" statewide NFIRS participants, not parcel/neighborhood findings",unit:"Published percentages and casualties per 1,000 reported fires",sourceUrl:"https://www.usfa.fema.gov/statistics/states/"+p.slug+".html",sourceDate:"NFIRS 2023; reviewed 2026-11-29",lines:[p.departments+" fire departments reported NFIRS data in 2023",p.fires+"% of reported incidents were fires; "+p.hazards+"% hazards",p.deaths+" reported deaths and "+p.injuries+" reported injuries per 1,000 fires"],note:"Voluntary NFIRS participation is incomplete and reporting varies. These published rates are not total state fire counts, annual incident trends or a neighborhood risk score. Only one reviewed year is connected; no precise cross-year comparison. Other sections on the source page use different years and are not combined."};
}
