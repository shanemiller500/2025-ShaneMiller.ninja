// Bounded read-only county checks. Research candidates are never activated or imported.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
const base=process.env.LAND_BROWSER_URL||'http://localhost:3000',dir=process.env.LAND_DISTRESS_ARTIFACTS||'docs/land-intelligence/phase7-artifacts';
mkdirSync(dir,{recursive:true});
const r=await fetch(base+'/api/land-intelligence/distress',{signal:AbortSignal.timeout(45000)});assert.equal(r.status,200);const bundle=await r.json();
assert.equal(bundle.records.length,18);const weld=bundle.records.filter(r=>r.county==='Weld');assert.equal(weld.length,5);
assert.ok(weld.every(r=>r.kind==='proceeding'&&!r.auctionDate&&!r.currentVerifiedAt&&r.minimumBid==null&&r.taxAmount==null));
assert.ok(bundle.sources.filter(s=>!s.localOnly).every(s=>!s.enabled&&!s.automated&&!s.manual));
const matches=[];
for(const [county,parcelId] of [['Weld','070711462018'],['Weld','096131404005'],['Weld','130932315006'],['Weld','130526106002'],['Weld','096105419008'],['Larimer','3029106016'],['Broomfield','157525430009'],['Broomfield','157524308014'],['Broomfield','157305309075'],['Broomfield','157528207101'],['Gilpin','171108407167']]){
 const r=await fetch(base+'/api/land-intelligence/distress/parcel?'+new URLSearchParams({county,parcelId}),{signal:AbortSignal.timeout(45000)}),j=await r.json();
 if(r.ok){assert.equal(j.feature?.properties.propertyId,`co:${county.toUpperCase()}:${parcelId}`);assert.ok(['Polygon','MultiPolygon'].includes(j.feature.geometry.type));const detailResponse=await fetch(base+'/api/land-intelligence/parcel-detail?key='+j.feature.properties.parcelKey,{signal:AbortSignal.timeout(45000)});assert.equal(detailResponse.status,200);const d=await detailResponse.json();assert.equal(d.detail.parcel.propertyId,j.feature.properties.propertyId);if(parcelId==='157528207101')assert.ok(d.detail.parcel.address.includes('320'));j.inspectorStatus=detailResponse.status;j.legal=d.detail.legalDescription;}else{assert.equal(r.status,503);assert.ok(j.error);}
 matches.push({county,parcelId,httpStatus:r.status,matched:r.ok,parcelKey:j.feature?.properties.parcelKey,address:j.feature?.properties.address,inspectorStatus:j.inspectorStatus,legal:j.legal,error:j.error});
}
const result={checkedAt:new Date().toISOString(),servedRecords:bundle.records.length,servedCounties:Object.fromEntries([...new Set(bundle.records.map(r=>r.county))].map(c=>[c,bundle.records.filter(r=>r.county===c).length])),enabledSources:bundle.sources.filter(s=>s.enabled).map(s=>s.id),automatedSources:bundle.sources.filter(s=>s.enabled&&s.automated).length,servedMatchedObservations:bundle.records.filter(r=>r.match==='exact_parcel').length,regionalMatches:matches.filter(r=>r.matched).length,matches,weld:weld.map(r=>({caseId:r.caseId,parcelId:r.parcelId,address:r.address,publishedOn:r.publishedOn,responseDeadline:r.responseDeadline,originalLoanAmount:r.originalLoanAmount,sourceUrl:r.sourceUrl,match:r.match})),health:bundle.health,warnings:bundle.warnings};
writeFileSync(dir+'/regional-validation.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
