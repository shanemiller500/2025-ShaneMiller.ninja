// Read-only checks against the existing authorized local app. No source activation or imports.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {projectDistress,filterDistress,distressGeoJSON,distressBoundaries,EMPTY_DISTRESS_FILTERS} from '../../app/land-intelligence/distress.ts';
const base=process.env.LAND_BROWSER_URL||'http://localhost:3000',dir=process.env.LAND_DISTRESS_ARTIFACTS||'docs/land-intelligence/phase7-artifacts';
mkdirSync(dir,{recursive:true});
const timings=[];
async function get(path){const start=performance.now(),r=await fetch(base+path,{signal:AbortSignal.timeout(45000),cache:'no-store'});const raw=await r.text();return{status:r.status,ms:+(performance.now()-start).toFixed(2),bytes:Buffer.byteLength(raw),cacheControl:r.headers.get('cache-control'),body:JSON.parse(raw)};}
let bundle;
for(let i=0;i<4;i++){const r=await get('/api/land-intelligence/distress');assert.equal(r.status,200);bundle=r.body;timings.push({ms:r.ms,bytes:r.bytes});}
assert.equal(bundle.records.length,18);assert.equal(bundle.records.filter(r=>r.match==='exact_parcel').length,16);
assert.ok(bundle.sources.filter(s=>!s.localOnly).every(s=>!s.enabled&&!s.manual&&!s.automated));
assert.equal(bundle.sources.filter(s=>s.enabled).length,5);
const now=new Date(),rows=projectDistress(bundle.records,now),points=distressGeoJSON(rows),boundaries=distressBoundaries(rows);
assert.equal(points.features.length,15);assert.equal(boundaries.features.length,15);assert.equal(rows.filter(r=>r.state==='confirmed').length,0);
const matches=[],identities=[...new Map(bundle.records.filter(r=>r.parcelId).map(r=>[r.propertyId,r])).values()];
for(const record of identities){
 const r=await get('/api/land-intelligence/distress/parcel?'+new URLSearchParams({county:record.county,parcelId:record.parcelId}));assert.equal(r.status,200);const p=r.body.feature.properties;
 assert.equal(p.propertyId,record.propertyId);assert.ok(['Polygon','MultiPolygon'].includes(r.body.feature.geometry.type));
 const d=await get('/api/land-intelligence/parcel-detail?key='+encodeURIComponent(p.parcelKey));assert.equal(d.status,200);assert.equal(d.body.detail.parcel.propertyId,record.propertyId);
 if(record.parcelId==='146329305027')assert.ok(d.body.detail.parcel.address.includes('402'));
 if(record.parcelId==='480704300074')assert.match(p.address,/12.*13/);
 if(record.parcelId==='561125224001'){assert.match(d.body.detail.legalDescription,/GLEESON/i);assert.equal(d.body.detail.lot,'1');assert.equal(d.body.detail.accountNumber,'R012914');}
 matches.push({county:record.county,parcelId:record.parcelId,parcelKey:p.parcelKey,address:p.address,inspectorStatus:d.status,matchedAt:r.body.matchedAt,ms:r.ms});
}
const countyCounts=Object.fromEntries(['Boulder','Weld','Dolores','Montezuma','Denver','Yuma'].map(county=>[county,filterDistress(rows,{...EMPTY_DISTRESS_FILTERS,county},now).length]));
assert.deepEqual(countyCounts,{Boulder:8,Weld:5,Dolores:2,Montezuma:1,Denver:2,Yuma:0});
const unmatched=bundle.records.filter(r=>!r.propertyId);assert.equal(unmatched.length,2);assert.ok(unmatched.every(r=>!r.location&&!r.parcelGeometry));
const views=[];
for(const[state,bbox]of [['Colorado','-105.264,40.018,-105.260,40.022'],['Colorado','-105.12,40.194,-105.115,40.198'],['Utah','-111.891,40.759,-111.890,40.760'],['Washington','-122.336,47.609,-122.335,47.610'],['Florida','-80.192,25.774,-80.191,25.775'],['North Carolina','-78.640,35.779,-78.639,35.780'],['Wisconsin','-89.385,43.074,-89.384,43.075']]){
 const r=await get('/api/land-intelligence/parcel-map?bbox='+bbox),j=r.body;
 views.push({state,bbox,http:r.status,coverage:j.coverage,count:j.features?.length,limited:j.limited,categories:Object.fromEntries([...new Set((j.features||[]).map(f=>f.properties.category))].map(c=>[c,j.features.filter(f=>f.properties.category===c).length])),ms:r.ms,bytes:r.bytes,cacheControl:r.cacheControl});
 if(state==='Colorado'){assert.equal(r.status,200);assert.equal(j.coverage,'covered');assert.ok(j.features.length>0);assert.ok(j.features.some(f=>f.properties.category==='residential'));}
}
const wide=await get('/api/land-intelligence/parcel-map?bbox=-109,37,-102,41');assert.equal(wide.status,422);
const invalid=await get('/api/land-intelligence/distress/parcel?county=Boulder&parcelId=bad%27id');assert.equal(invalid.status,400);
const result={checkedAt:now.toISOString(),records:bundle.records.length,mappedObservations:16,distinctMappedParcels:15,unmatchedRecords:2,confirmedUpcoming:0,historical:rows.filter(r=>r.state==='historical').length,unverified:rows.filter(r=>r.state==='unverified').length,countyCounts,enabledSources:bundle.sources.filter(s=>s.enabled).map(s=>s.id),automatedSources:bundle.sources.filter(s=>s.enabled&&s.automated).length,endpointTimings:timings,matches,ordinaryParcelViews:views,wideQueryStatus:wide.status,invalidIdentityStatus:invalid.status,warnings:bundle.warnings};
writeFileSync(dir+'/statewide-validation.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));

