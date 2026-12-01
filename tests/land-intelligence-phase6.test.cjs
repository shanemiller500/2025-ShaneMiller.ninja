const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function loader(fetchMock){
 const cache=new Map();
 function load(file){const abs=path.resolve(file);if(cache.has(abs))return cache.get(abs);const exports={};cache.set(abs,exports);
 const req=n=>n==='next/server'?{NextResponse:{json:(body,options={})=>({body,status:options.status??200,headers:options.headers})}}:n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(abs),n)+'.ts'):require(n);
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(abs,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:req,fetch:fetchMock,process:{env:{}},URL,URLSearchParams,AbortSignal,Date,Intl,Map,Set,Math,Number,String,Array,Object,JSON,Promise,Error,Buffer,RegExp},{filename:abs});return exports;
 }return load;
}
const request=bbox=>({nextUrl:new URL('http://local/?bbox='+bbox)});
const shape={type:'FeatureCollection',features:[{type:'Feature',geometry:{type:'Polygon',coordinates:[[[-105,39],[-104.999,39],[-104.999,39.001],[-105,39.001],[-105,39]]]},properties:{OBJECTID:42,parcel_id:'test-only',countyName:'Denver',landUseDsc:'Commercial'}}]};
test('Colorado parcel map recovers through the same official FeatureServer with identical bounded queries',async()=>{
 const calls=[];
 const route=loader(async(url,options)=>{calls.push({url,body:String(options.body)});return calls.length===1?{ok:false,status:503}:{ok:true,text:async()=>JSON.stringify(shape)};})('app/api/land-intelligence/parcel-map/route.ts');
 const result=await route.GET(request('-105,39,-104.99,39.01'));
 assert.equal(result.body.coverage,'covered');assert.equal(result.body.features.length,1);assert.equal(result.body.features[0].properties.category,'commercial');
 assert.match(result.headers['Cache-Control'],/s-maxage=600/);assert.equal(calls.length,2);assert.match(calls[0].url,/MapServer/);assert.match(calls[1].url,/FeatureServer/);assert.equal(calls[0].body,calls[1].body);
});
test('parcel map never switches interfaces to evade access, authentication or rate limits',async()=>{
 for(const status of [400,401,403,429]){let calls=0;const route=loader(async()=>{calls++;return{ok:false,status};})('app/api/land-intelligence/parcel-map/route.ts');
 const result=await route.GET(request('-105,39,-104.99,39.01'));assert.equal(result.body.coverage,'unavailable');assert.equal(result.body.retryable,false);assert.equal(calls,1);}
 for(const code of [403,429,498,499]){let calls=0;const route=loader(async()=>{calls++;return{ok:true,text:async()=>JSON.stringify({error:{code}})};})('app/api/land-intelligence/parcel-map/route.ts');
 const result=await route.GET(request('-105,39,-104.99,39.01'));assert.equal(result.body.coverage,'unavailable');assert.equal(result.body.retryable,false);assert.equal(calls,1);}
});
test('parcel recovery is bounded, preserves true empty results, and leaves other states alone',async()=>{
 let calls=0,utahCalls=0;const route=loader(async(url)=>{calls++;if(/UtahStatewideParcels/.test(url))utahCalls++;throw Error('test-only transport failure');})('app/api/land-intelligence/parcel-map/route.ts');
 const failed=await route.GET(request('-105,39,-104.99,39.01'));assert.equal(failed.body.coverage,'unavailable');assert.equal(failed.headers['Cache-Control'],'no-store');assert.equal(failed.body.retryable,true);assert.equal(calls,2);
 calls=0;assert.equal((await route.GET(request('-111.9,40.7,-111.89,40.71'))).body.coverage,'unavailable');assert.equal(utahCalls,1,'Utah parcels are never retried through another interface (building use is a separate lookup)');
 calls=0;assert.equal((await route.GET(request('-105,39,-104,40'))).status,422);assert.equal(calls,0);
 const empty=loader(async()=>{calls++;return{ok:true,text:async()=>JSON.stringify({type:'FeatureCollection',features:[]})};})('app/api/land-intelligence/parcel-map/route.ts');
 assert.equal((await empty.GET(request('-105,39,-104.99,39.01'))).body.features.length,0);assert.equal(calls,1);
});
const load=loader(),sources=load('app/land-intelligence/distress-sources.ts'),core=load('app/land-intelligence/distress.ts'),adapt=load('app/land-intelligence/distress-adapters.ts'),facts=load('app/land-intelligence/distress-southwest-reviewed.ts'),discovery=load('app/land-intelligence/distress-discovery.ts'),monitor=load('app/land-intelligence/distress-monitor.ts');
const defs=sources.distressSources({NODE_ENV:'development'}),now=new Date('2026-11-30T01:00:00Z');
const records=['dolores','montezuma'].flatMap(county=>{const s=defs.find(s=>s.id===county+'-reviewed-facts');const parsed=adapt.normalizeDistressRows(county==='dolores'?facts.DOLORES_REVIEWED_FACTS:facts.MONTEZUMA_REVIEWED_FACTS,s,facts.SOUTHWEST_FACTS_OBSERVED_AT);assert.equal(parsed.errors.length,0);return parsed.records;});
test('southwest real notices retain actual dates, principal, legal scope and unknown outcomes',()=>{
 assert.equal(records.length,3);assert.equal(new Set(records.filter(r=>r.propertyId).map(r=>r.propertyId)).size,2);
 assert.ok(records.every(r=>r.kind==='proceeding'&&r.status==='notice'&&!r.auctionDate&&!r.currentVerifiedAt&&r.minimumBid===null&&r.taxAmount===null));
 assert.equal(records.find(r=>r.parcelId==='480704300074').originalLoanAmount,290000);
 assert.equal(records.find(r=>r.parcelId==='561125224001').noticeMatch,'reviewed_legal');
 assert.equal(records.find(r=>r.caseId==='2026CV30002').propertyId,'');
 assert.ok(core.projectDistress(records,now).every(r=>r.state==='unverified'));assert.equal(discovery.distressCalendar(core.projectDistress(records,now),'upcoming',now).length,0);
});
test('all 64 counties disclose missing coverage; sources do not become statewide feeds',()=>{
 const coverage=discovery.distressCountyCoverage(defs,core.projectDistress(records,now));
 assert.equal(coverage.length,64);assert.equal(new Set(coverage.map(c=>c.county)).size,64);
 assert.equal(coverage.find(c=>c.county==='Dolores').records,2);assert.equal(coverage.find(c=>c.county==='Dolores').noParcelReference,1);
 assert.equal(coverage.find(c=>c.county==='Montezuma').referenced,1);assert.equal(coverage.find(c=>c.county==='Yuma').connected,0);
 assert.ok(coverage.every(c=>c.automated===0));
});
test('new county watchlists persist only trusted evidence; production revokes it',()=>{
 let m=monitor.mergeDistressMonitor(monitor.emptyDistressMonitor(),[...records,...records],defs,records,now);assert.equal(m.observations.length,3);
 for(const r of records.filter(r=>r.propertyId))m=monitor.toggleDistressWatch(m,r.propertyId);
 const roundtrip=monitor.readDistressMonitor(monitor.serializeDistressMonitor(m),defs,records,now);assert.equal(roundtrip.watched.length,2);assert.equal(roundtrip.observations.length,3);
 assert.equal(monitor.mergeDistressMonitor(m,[{...records[0],caseId:'forged-extra'}],defs,records,now).observations.length,3);
 const prod=sources.distressSources({NODE_ENV:'production',...Object.fromEntries(defs.map(s=>[s.flag,'true']))});assert.ok(prod.every(s=>!s.enabled));
 assert.equal(monitor.readDistressMonitor(monitor.serializeDistressMonitor(m),prod,records,now).observations.length,0);
 assert.ok(defs.filter(s=>s.localOnly).every(s=>!s.manual&&!s.automated));
});

