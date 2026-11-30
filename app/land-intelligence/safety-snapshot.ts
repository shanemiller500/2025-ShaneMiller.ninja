import { REGISTRY_LINKS, SAFETY_RIGHTS } from "./community-safety";
import type { Coord } from "./geometry";

export type SafetyBlock = {
  sourceId:string; title:string; status:"found"|"none"|"partial"|"unavailable"|"outside";
  period:string; geography:string; unit:string; sourceUrl:string; sourceDate:string;
  lines:string[]; note:string; measures?:{crashes:number;fatalities:number};
};
export type SafetySnapshot = { checkedAt:string; point:Coord; bbox:number[]; scope:"parcel"|"study-area"|"point"; blocks:SafetyBlock[] };
const escape=(s:unknown)=>String(s??"").replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function safetySnapshotHtml(snapshot:SafetySnapshot|null|undefined){
  const registry=`<h3>Official Sex Offender Registry</h3><p>Official browser searches only. Enter the property address on the provider site and read its conditions. No personal registry records or registry overlays are included.</p><ul>${REGISTRY_LINKS.map(r=>`<li><a href="${escape(r.url)}">${escape(r.label)}</a></li>`).join('')}</ul>`;
  if(!snapshot)return registry+'<p>Community Safety data had not been loaded or was unavailable for this report. Coverage is unknown; missing data is not evidence of safety.</p>';
  const traffic=snapshot.blocks.filter(b=>b.measures&&SAFETY_RIGHTS[b.sourceId]?.export);
  const trend=traffic.length?'<h3>Annual mapped fatal-crash comparison</h3><table><thead><tr><th>Period</th><th>Crashes</th><th>Fatalities</th></tr></thead><tbody>'+traffic.map(b=>'<tr><td>'+escape(b.period)+'</td><td>'+escape(b.measures!.crashes)+'</td><td>'+escape(b.measures!.fatalities)+'</td></tr>').join('')+'</tbody></table><p>Same context envelope; final and initial release maturity differ. No precise percentage change inferred. Nonfatal crashes excluded.</p>':'';
  return registry+`<p>Safety snapshot checked ${escape(snapshot.checkedAt)}. Context: ${escape(snapshot.scope)}; selected reference point ${snapshot.point.map(v=>escape(v.toFixed(5))).join(', ')}. Neighborhood and regional statistics are not findings at this property.</p>`+trend+snapshot.blocks.map(b=>{
    const rights=SAFETY_RIGHTS[b.sourceId];
    if(!rights?.export)return `<section><h3>${escape(b.title)}</h3><p>Data withheld from export: source permission is not enabled. <a href="${escape(rights?.termsUrl||b.sourceUrl)}">Official source and conditions</a></p></section>`;
    return `<section><h3>${escape(b.title)} — ${escape(b.status)}</h3><p>Period: ${escape(b.period)}. Geography: ${escape(b.geography)}. Unit: ${escape(b.unit)}. Source date: ${escape(b.sourceDate)}.</p><ul>${b.lines.map(line=>`<li>${escape(line)}</li>`).join('')}</ul><p>${escape(b.note)}</p><p><a href="${escape(b.sourceUrl)}">${escape(rights.publisher)}</a>. ${escape(rights.basis)} Rights reviewed ${escape(rights.reviewed)}.</p></section>`;
  }).join('')+'<p>Facility distance is approximate proximity, not response time. Missing, withheld, capped or unavailable data is not a safety clearance. See existing engineering findings for environmental screening, wildfire hazards and service districts. No subjective safety score is calculated.</p>';
}
