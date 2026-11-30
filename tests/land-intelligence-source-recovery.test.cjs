const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function loader(fetchMock=global.fetch){const loaded=new Map();function load(file){const abs=path.resolve(file);if(loaded.has(abs))return loaded.get(abs);const exports={};loaded.set(abs,exports);const req=n=>n==='next/server'?{NextResponse:{json:(body,options={})=>({body,status:options.status??200})}}:n.startsWith('.')||n.startsWith('@/')?load((n.startsWith('@/')?n.slice(2):path.resolve(path.dirname(abs),n))+(fs.existsSync((n.startsWith('@/')?n.slice(2):path.resolve(path.dirname(abs),n))+'.ts')?'.ts':'.tsx')):require(n);vm.runInNewContext(ts.transpileModule(fs.readFileSync(abs,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,{exports,require:req,fetch:fetchMock,process:{env:{},cwd:()=>process.cwd()},URL,URLSearchParams,AbortSignal,AbortController,Date,Intl,Map,Set,Math,Number,String,Array,Object,JSON,Promise,Error,RegExp,Buffer,setTimeout,clearTimeout},{filename:abs});return exports;}return load;}
const load=loader(),recovery=load('app/land-intelligence/inspection-recovery.ts'),errors=load('app/api/land-intelligence/parcel-inspection/source-errors.ts');
const group=(id,status,findings=[])=>({id,status,findings,label:id,source:'Fixture provider',sourceUrl:'https://example.org/source',note:'Provider note',checkedAt:'2026-11-29T20:00:00Z'});
const report=groups=>({parcelKey:'co:7',checkedAt:'2026-11-29T20:00:00Z',groups});
test('recovery separates failed requests, empty coverage and disconnected or restricted feeds',()=>{
 const now=Date.parse('2026-11-30T03:00:00Z');const r=report([group('wetlands','found'),group('flood','source_error'),group('roads','coverage_unknown'),group('utilities','not_queried'),{...group('cert','source_error'),issue:{code:'source_certificate_error',message:'Expired',retryable:false}},{...group('limit','source_error'),issue:{code:'rate_limited',retryable:true,retryAfter:'2026-11-30T04:00:00Z'}}]);
 assert.deepEqual(JSON.parse(JSON.stringify(recovery.sourceRetryIds(r,now))),['flood','roads']);assert.equal(recovery.sourceAttention(r).length,5);assert.match(recovery.sourceStateLabel(r.groups[2]),/completed/);assert.match(recovery.sourceStateLabel(r.groups[3]),/No connected/);
});
test('targeted retry preserves unrelated groups, prior findings on failure and their original check time',()=>{
 const saved={id:'record-1',name:'Published feature'};const current=report([group('wetlands','found',[saved]),group('flood','source_error'),group('utilities','not_queried')]);
 const next=report([{...group('wetlands','source_error'),checkedAt:'2026-11-30T03:00:00Z'},group('flood','found',[{id:'new'}])]);next.checkedAt='2026-11-30T03:00:00Z';
 const merged=recovery.mergeInspectionRetry(current,next,['wetlands']);assert.equal(merged.groups[0].status,'partial');assert.equal(merged.groups[0].findings[0],saved);assert.equal(merged.groups[0].checkedAt,current.groups[0].checkedAt);assert.equal(merged.groups[1],current.groups[1]);assert.equal(merged.groups[2],current.groups[2]);assert.match(merged.groups[0].note,/not newly verified/);
 assert.throws(()=>recovery.mergeInspectionRetry(current,{...next,parcelKey:'co:8'},['wetlands']),/different parcel/);
});
test('diagnostics identify certificate, environment, access and rate-limit causes without disabling verification',()=>{
 assert.equal(errors.inspectionIssue({message:'fetch failed',cause:{code:'CERT_HAS_EXPIRED'}}).retryable,false);assert.equal(errors.inspectionIssue({cause:{code:'EACCES'}}).code,'execution_access_denied');assert.equal(errors.inspectionIssue({httpStatus:403,message:'Denied'}).retryable,false);assert.equal(errors.inspectionIssue({httpStatus:429,retryAfter:'2026-11-30T04:00:00Z'}).retryAfter,'2026-11-30T04:00:00Z');assert.match(errors.inspectionIssue({cause:{code:'ECONNRESET'}}).message,/connection closed/);
});
const polygon={type:'Polygon',coordinates:[[[-105,40],[-104.999,40],[-104.999,40.001],[-105,40.001],[-105,40]]]};
const featureCollection={type:'FeatureCollection',features:[]};
test('source retries query only named connected groups and reject arbitrary URLs or disconnected utilities',async()=>{
 const calls=[];const fetchMock=async(url,options={})=>{calls.push(String(url));return {ok:true,status:200,headers:new Headers(),text:async()=>JSON.stringify(String(url).includes('Colorado_Public_Parcels')?{type:'FeatureCollection',features:[{id:7,geometry:polygon,properties:{OBJECTID:7}}]}:featureCollection)}};
 const {POST}=loader(fetchMock)('app/api/land-intelligence/parcel-inspection/route.ts');
 for(const ids of [[],['https://example.org'],['wet-utilities']]){const bad=await POST({json:async()=>({parcelKey:'co:7',retryGroups:ids})});assert.equal(bad.status,400);}assert.equal(calls.length,0);
 const good=await POST({json:async()=>({parcelKey:'co:7',retryGroups:['wetlands']})});assert.equal(good.status,200);assert.equal(good.body.groups.length,1);assert.equal(good.body.groups[0].id,'wetlands');assert.equal(calls.filter(url=>url.includes('Wetlands/MapServer/0')).length,1);assert.ok(calls.every(url=>url.includes('Colorado_Public_Parcels')||url.includes('Wetlands/MapServer/0')));
});
test('ArcGIS method fallback is bounded and never retries an access restriction',async()=>{
 const calls=[];const {arcgisFeatures}=loader(async(url,options={})=>{calls.push({url:String(url),options});return calls.length===1?{ok:false,status:405,headers:new Headers()}:{ok:true,status:200,headers:new Headers(),text:async()=>JSON.stringify(featureCollection)}})('app/api/land-intelligence/parcel-inspection/arcgis-query.ts');
 await arcgisFeatures('https://example.org/service/0',polygon,'OBJECTID');assert.equal(calls.length,2);assert.equal(calls[0].options.method,'POST');assert.equal(new URL(calls[1].url).searchParams.get('geometryType'),'esriGeometryPolygon');
 let restrictedCalls=0;const restricted=loader(async()=>{restrictedCalls++;return {ok:false,status:403,headers:new Headers()}})('app/api/land-intelligence/parcel-inspection/arcgis-query.ts');await assert.rejects(()=>restricted.arcgisFeatures('https://example.org/restricted',polygon,'OBJECTID'));assert.equal(restrictedCalls,1);
});
test('provider Retry-After prevents a second network call during its cooldown',async()=>{
 let count=0;const {arcgisFeatures}=loader(async()=>{count++;return {ok:false,status:429,headers:new Headers({'retry-after':'120'})}})('app/api/land-intelligence/parcel-inspection/arcgis-query.ts');
 await assert.rejects(()=>arcgisFeatures('https://example.org/limited',polygon,'OBJECTID'));await assert.rejects(()=>arcgisFeatures('https://example.org/limited',polygon,'OBJECTID'));assert.equal(count,1);
});
test('source recovery renders distinct counts and a retry control without offering utility retrieval',()=>{
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),{SourceRecovery}=load('app/land-intelligence/SourceRecovery.tsx');const html=renderToStaticMarkup(React.createElement(SourceRecovery,{report:report([group('flood','source_error'),group('utilities','not_queried')]),loading:false,error:'',onRetry:()=>{}}));assert.match(html,/1 failed or partial checks/);assert.match(html,/1 coverage or connection limits/);assert.match(html,/Retry 1 available checks/);assert.match(html,/View issues/);
});
