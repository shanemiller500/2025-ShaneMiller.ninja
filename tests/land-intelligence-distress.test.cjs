// Test-only rows are never loaded by the application.
const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm'), ts=require('typescript');
const {zipSync,strToU8}=require('fflate');
function loader(fetcher){
 const cache=new Map();
 function load(file){
  const abs=path.resolve(file);if(cache.has(abs))return cache.get(abs);
  const exports={};cache.set(abs,exports);
  const req=n=>n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(abs),n)+'.ts'):require(n);
  const js=ts.transpileModule(fs.readFileSync(abs,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  vm.runInNewContext(js,{exports,require:req,process,fetch:fetcher,URL,URLSearchParams,AbortSignal,Date,Intl,Map,Set,Math,Number,String,Array,Object,JSON,Promise,Error,Buffer,Uint8Array,TextDecoder,TextEncoder,Request,Response,FormData,File,AbortController},{filename:abs});return exports;
 }return load;
}
const load=loader(),core=load('app/land-intelligence/distress.ts'),adapt=load('app/land-intelligence/distress-adapters.ts'),formats=load('app/land-intelligence/distress-import.ts'),sources=load('app/land-intelligence/distress-sources.ts');
const source={...sources.distressSources({})[0],rights:'approved',rightsUrl:'https://example.org/permission',display:true,storage:true,manual:true,enabled:true};
const now=new Date('2026-11-29T18:00:00Z');
const input=(x={})=>({case_id:'TEST-1',county:'Boulder',kind:'foreclosure',status:'notice',address:'Test property',parcel_id:'001234567890',published_on:'2026-11-01',source_url:'https://example.org/notice',evidence:'Test-only source observation',...x});
const record=(x={},observed=now.toISOString())=>adapt.normalizeDistressRow(input(x),source,observed);
const plain=v=>JSON.parse(JSON.stringify(v));
test('all real sources stay off even when every flag is requested',()=>{
 const defs=sources.distressSources({});assert.equal(defs.length,18);
 const flags=Object.fromEntries(defs.map(s=>[s.flag,'true']));
 assert.ok(sources.distressSources(flags).every(s=>!s.enabled&&!sources.canServeDistress(s)&&!sources.canImportDistress(s)));
 assert.equal(sources.canServeDistress({...source,rightsUrl:''}),false);
 assert.equal(sources.canImportDistress({...source,manual:false}),false);
});
test('typed identities retain zeros; imported locations remain approximate',()=>{
 const r=record({longitude:'-105.2',latitude:'40'});
 assert.equal(r.propertyId,'co:BOULDER:001234567890');assert.equal(r.match,'unmatched');assert.equal(r.locationPrecision,'approximate');
 assert.notEqual(r.propertyId,core.distressPropertyId('Weld',r.parcelId));
});
test('explicit county aliases and extensible statewide common contract',()=>{
 assert.equal(adapt.normalizeDistressRow({...input(),Tax_Account:'R123'},source,now.toISOString()).account,'R123');
 assert.equal(adapt.normalizeDistressRow(input({county:'Mesa'}),{...source,county:'Colorado'},now.toISOString()).county,'Mesa');
 assert.throws(()=>record({county:'Weld'}),/County/);
});
test('invalid dates, status, kind, proof, URLs, amounts and locations fail closed',()=>{
 for(const x of [{published_on:'2026-02-30'},{published_on:'2027-01-01'},{effective_at:'yesterday'},{status:'guess'},{kind:'constructor'},{evidence:''},{source_url:'javascript:alert(1)'},{source_url:'https://user:pass@example.org'},{amount:'-3'},{longitude:'-105'},{longitude:'0',latitude:'40'}])assert.throws(()=>record(x));
});
test('court deadlines never become auction dates',()=>{
 const r=record({response_deadline:'2026-12-09'});assert.equal(r.auctionDate,'');
 assert.equal(core.auctionGroups(core.projectDistress([r],now),now).length,0);
 assert.throws(()=>record({status:'scheduled',response_deadline:'2026-12-09'}),/published auction/);
});
test('future schedules require fresh verification; potential events never confirm',()=>{
 assert.equal(core.classifyDistress(record({status:'scheduled',auction_date:'2026-12-09'}),false,now).state,'unverified');
 const r=record({status:'scheduled',auction_date:'2026-12-09',verification:'current_verified',current_verified_at:'2026-11-29T17:00:00Z'});
 assert.equal(core.classifyDistress(r,false,now).state,'confirmed');
 assert.equal(core.classifyDistress({...r,kind:'potential'},false,now).state,'unverified');
 assert.equal(core.classifyDistress({...r,currentVerifiedAt:'2026-11-27T12:00:00Z'},false,now).state,'unverified');
 assert.throws(()=>record({verification:'current_verified'}),/timestamp/);
});
test('near-sale checks expire after two hours; sale day remains unverified',()=>{
 const r=record({status:'scheduled',auction_date:'2026-11-30',verification:'current_verified',current_verified_at:'2026-11-29T15:00:00Z'});
 assert.equal(core.classifyDistress(r,false,now).state,'unverified');
 assert.equal(core.classifyDistress({...r,auctionDate:'2026-11-29',currentVerifiedAt:now.toISOString()},false,now).state,'unverified');
});
test('past schedule remains historical with unknown outcome, never auto-sold',()=>{
 const r=core.projectDistress([record({status:'scheduled',auction_date:'2026-11-20'})],now)[0];assert.equal(r.state,'historical');assert.equal(r.record.status,'scheduled');
});
test('postponement replaces calendar date and preserves history',()=>{
 const a=record({status:'scheduled',auction_date:'2026-12-02'}),b=record({status:'continued',auction_date:'2026-12-09',original_auction_date:'2026-12-02',effective_at:'2026-11-28'});
 const rows=core.projectDistress([a,b],now);assert.equal(rows[0].record.status,'postponed');assert.equal(rows[0].history.length,2);
 assert.deepEqual(plain(core.auctionGroups(rows,now).map(([d])=>d)),['2026-12-09']);assert.equal(rows[0].state,'unverified');
});
test('closures leave upcoming calendar',()=>{
 for(const status of ['cancelled','resolved','redeemed','withdrawn']){const rows=core.projectDistress([record({status,auction_date:'2026-12-09'})],now);assert.equal(rows[0].state,'resolved');assert.equal(core.auctionGroups(rows,now).length,0);}
});
test('late download cannot reactivate closure; distinct cases survive',()=>{
 const old=record({status:'scheduled',auction_date:'2026-12-09'}),closed=record({status:'withdrawn',effective_at:'2026-11-28'},'2026-11-28T18:00:00Z');
 const rows=core.projectDistress([old,closed,record({case_id:'TEST-2'})],now);assert.equal(rows.length,2);assert.equal(rows.find(r=>r.record.caseId==='TEST-1').state,'resolved');
});
test('conflicting simultaneous status observations are quarantined',()=>{
 const r=core.projectDistress([record({status:'scheduled',auction_date:'2026-12-09'}),record({status:'cancelled'})],now)[0];assert.equal(r.conflict,true);assert.equal(r.state,'unverified');
});
test('case-wide resolution applies to every parcel',()=>{
 const rows=core.projectDistress([record(),record({parcel_id:'009999999999'}),record({parcel_id:'',case_wide:'true',status:'withdrawn',effective_at:'2026-11-28'})],now);
 assert.equal(rows.length,2);assert.ok(rows.every(r=>r.state==='resolved'&&r.record.propertyId));
});
test('shared filtering and map exclusion for records without locations',()=>{
 const rows=core.projectDistress([record({longitude:'-105.1',latitude:'40'}),record({case_id:'TEST-2',parcel_id:''})],now);
 assert.equal(core.filterDistress(rows,{query:'001234',county:'Boulder',kind:'',state:'',from:'',to:''}).length,1);assert.equal(core.distressGeoJSON(rows).features.length,1);
});
test('CSV handles BOM, CRLF, quotes, multiline cells and rejects malformed rows',()=>{
 assert.deepEqual(plain(formats.parseDistressCSV('\uFEFFcase_id,evidence\r\nTEST,"a, b\nquote ""yes"""\r\n')),[{case_id:'TEST',evidence:'a, b\nquote "yes"'}]);
 for(const s of ['a,A\n1,2','a\n"unclosed','a\n"ok"bad','a\n1,2'])assert.throws(()=>formats.parseDistressCSV(s));
});
function workbook(cell,extra={}){
 return zipSync(Object.fromEntries(Object.entries({'xl/workbook.xml':'<workbook><sheets><sheet name="Review" sheetId="1" r:id="rId1"/></sheets></workbook>','xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>','xl/worksheets/sheet1.xml':'<worksheet><sheetData><row><c r="A1" t="inlineStr"><is><t>parcel_id</t></is></c></row><row>'+cell+'</row></sheetData></worksheet>',...extra}).map(([k,v])=>[k,strToU8(v)])));
}
test('XLSX supports strings, leading zeros, dates and worksheet selection',()=>{
 assert.equal(formats.parseDistressXLSX(workbook('<c r="A2" t="inlineStr"><is><t>001234567890</t></is></c>')).rows[0].parcel_id,'001234567890');
 assert.equal(formats.parseDistressXLSX(workbook('<c r="A2" t="s"><v>0</v></c>',{'xl/sharedStrings.xml':'<sst><si><t>00001</t></si></sst>'})).rows[0].parcel_id,'00001');
 assert.match(formats.parseDistressXLSX(workbook('<c r="A2" s="0"><v>46355</v></c>',{'xl/styles.xml':'<styleSheet><cellXfs><xf numFmtId="14"/></cellXfs></styleSheet>'})).rows[0].parcel_id,/^2026-/);
 assert.throws(()=>formats.parseDistressXLSX(workbook('<c r="A2"><v>1</v></c>'),1),/worksheet/);
});
test('XLSX rejects formulas, external sheets, expansion bombs and excess rows',()=>{
 assert.throws(()=>formats.parseDistressXLSX(workbook('<c r="A2"><f>1+1</f><v>2</v></c>')),/Formula/);
 assert.throws(()=>formats.parseDistressXLSX(workbook('<c r="A2"><v>1</v></c>',{'xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="rId1" Target="https://example.org/sheet"/></Relationships>'})),/external/);
 assert.throws(()=>formats.parseDistressXLSX(zipSync({'xl/sharedStrings.xml':new Uint8Array(13*1024*1024)})),/expanded size/);
 assert.throws(()=>formats.parseDistressCSV('a\n'+'x\n'.repeat(1001)),/1,000/);
});
test('exact parcel resolver checks county/ID and never substitutes a neighboring parcel',async()=>{
 let query='';const f={type:'Feature',geometry:{type:'Polygon',coordinates:[[[-105.2,40],[-105.19,40],[-105.19,40.01],[-105.2,40.01],[-105.2,40]]]},properties:{OBJECTID:123,parcel_id:'001234567890',countyName:'Boulder',situsAdd:'Test'}};
 const resolve=loader(async url=>{query=url;return {ok:true,text:async()=>JSON.stringify({type:'FeatureCollection',features:[f]})};})('app/land-intelligence/distress-parcel.ts').resolveDistressParcel;
 const r=await resolve('Boulder','001234567890');assert.equal(r.feature.properties.propertyId,'co:BOULDER:001234567890');assert.equal(r.feature.properties.parcelKey,'co:123');assert.match(decodeURIComponent(query),/UPPER\(countyName\)='BOULDER'/);
 const wrong=loader(async()=>({ok:true,text:async()=>JSON.stringify({type:'FeatureCollection',features:[{...f,properties:{...f.properties,countyName:'Weld'}}]})}))('app/land-intelligence/distress-parcel.ts').resolveDistressParcel;
 await assert.rejects(wrong('Boulder','001234567890'),/No exact/);await assert.rejects(resolve("Boulder' OR 1=1",'123'),/required/);
});
test('incomplete/provider-error parcel responses fail selection',async()=>{
 for(const payload of [{type:'FeatureCollection',features:[],exceededTransferLimit:true},{type:'FeatureCollection',features:[],error:{}}]){
 const resolve=loader(async()=>({ok:true,text:async()=>JSON.stringify(payload)}))('app/land-intelligence/distress-parcel.ts').resolveDistressParcel;await assert.rejects(resolve('Boulder','123'),/invalid or incomplete/);
 }
});
test('four audit records match the real dated Boulder snapshot without enabling publication',t=>{
 const base='data/land-intelligence/boulder';if(!fs.existsSync(base+'/manifest.json'))return t.skip('Snapshot absent; no fake substitute.');
 const m=JSON.parse(fs.readFileSync(base+'/manifest.json')),zlib=require('node:zlib');
 for(const [folio,bucket,account,address]of [['120528430007','33','R0104857','1624 ADKINSON AVE'],['146329305027','4b','R0076385','1850 FOLSOM ST 402'],['146309006005','bd','R0029922','4876 VALKYRIE DR'],['131919001031','90','R0022066','152 HIGH']]){
 const rows=JSON.parse(zlib.gunzipSync(fs.readFileSync(base+'/'+m.snapshot+'/'+bucket+'.json.gz')));assert.ok(rows[folio].accounts.some(r=>r.accountNo===account&&r.siteAddress===address));assert.equal(core.distressPropertyId('Boulder',folio),'co:BOULDER:'+folio);
 }
});

test('canonical records survive revalidation with original precision and identity',()=>{
 const r=record({longitude:'-105.2',latitude:'40',auction_time:'10:00'});
 const again=adapt.normalizeDistressRow(r,source,r.observedAt);
 assert.deepEqual(plain(again),plain(r));
 assert.equal(core.isoStamp('2026-02-30T12:00:00Z'),'');
});
test('distress manifest serves no unresolved feeds',async()=>{
 const route=load('app/api/land-intelligence/distress/route.ts');
 const r=await route.GET();assert.equal(r.status,200);
 const data=await r.json();assert.equal(data.records.length,0);assert.equal(data.sources.length,18);assert.ok(data.sources.every(s=>!s.enabled));
 assert.equal(r.headers.get('cache-control'),'no-store');
});
test('import route previews a real audit identity but never activates an unresolved source',async()=>{
 const {NextRequest}=require('next/server'),route=load('app/api/land-intelligence/distress/import/route.ts');
 const row=input({case_id:'26CV31012',parcel_id:'120528430007',published_on:'2020-11-04',address:'1624 ADKINSON AVE'});
 const form=new FormData();form.set('sourceId','boulder-court');form.set('file',new File([formats.rowsToCSV([row])],'audit.csv'));
 const r=await route.POST(new NextRequest('http://localhost/api/land-intelligence/distress/import',{method:'POST',body:form}));
 assert.equal(r.status,200);const data=await r.json();assert.equal(data.records.length,1);assert.equal(data.canImport,false);
 assert.equal(data.records[0].parcelId,'120528430007');assert.equal(data.records[0].responseDeadline,'');
 form.set('sourceId','boulder-reviewed-facts');const locked=await route.POST(new NextRequest('http://localhost/api/land-intelligence/distress/import',{method:'POST',body:form}));const limited=await locked.json();assert.equal(limited.canImport,false);assert.match(limited.reason,/does not permit additional manual imports/);
});
test('import route rejects cross-origin requests and oversized bodies before parsing',async()=>{
 const {NextRequest}=require('next/server'),route=load('app/api/land-intelligence/distress/import/route.ts');
 const cross=await route.POST(new NextRequest('http://localhost/api/land-intelligence/distress/import',{method:'POST',headers:{origin:'https://other.example'},body:'x'}));
 assert.equal(cross.status,403);
 const big=await route.POST(new NextRequest('http://localhost/api/land-intelligence/distress/import',{method:'POST',headers:{'content-length':String(3*1024*1024)},body:'x'}));
 assert.equal(big.status,413);
});

test('XLSX import route normalizes reviewed rows without granting permission',async()=>{
 const {NextRequest}=require('next/server'),route=load('app/api/land-intelligence/distress/import/route.ts');
 const values=[Object.keys(input()),Object.values(input())];
 const xml='<worksheet><sheetData>'+values.map((row,i)=>'<row>'+row.map((v,c)=>'<c r="'+String.fromCharCode(65+c)+(i+1)+'" t="inlineStr"><is><t>'+String(v)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>';
 const bytes=workbook('',{'xl/worksheets/sheet1.xml':xml}),form=new FormData();form.set('sourceId','boulder-court');form.set('file',new File([bytes],'review.xlsx'));
 const r=await route.POST(new NextRequest('http://localhost/api/land-intelligence/distress/import',{method:'POST',body:form}));
 assert.equal(r.status,200);const body=await r.json();assert.equal(body.records.length,1);assert.equal(body.canImport,false);
});
test('property list, calendar controls, clearance state and inspector evidence render',()=>{
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 const panel=load('app/land-intelligence/DistressPanel.tsx');
 const controller={rows:[],bundle:{records:[],sources:sources.distressSources({}),warnings:[],checkedAt:now.toISOString()},local:[],clock:now,loading:false,error:'',refresh(){},save(){},remove(){}};
 const props={controller,filters:{query:'',county:'',kind:'',state:'',from:'',to:''},onFilters(){},onSelect(){},onClose(){},selectionError:'',selecting:false};
 const html=renderToStaticMarkup(React.createElement(panel.DistressPanel,props));
 for(const text of ['Search properties','Calendar','County sources are awaiting clearance','Import a permitted file','No sample opportunities are displayed'])assert.ok(html.toLowerCase().includes(text.toLowerCase()),text);
 assert.equal(html.includes('li-distress-card'),false);
 assert.ok(html.includes('<option value="Colorado">Colorado</option>'),'State filter has a real selectable option');
 for(const c of ['Dolores','Montezuma','Yuma','San Juan'])assert.ok(html.includes('<option>'+c+'</option>'),c+' selectable even without a feed');
 assert.ok(html.includes('Yuma</strong>: No connected distress source; county coverage unavailable'));
 const inspected=renderToStaticMarkup(React.createElement(panel.DistressParcelEvidence,{rows:core.projectDistress([record()],now),propertyId:record().propertyId,onOpen(){}}));
 assert.ok(inspected.includes('county and parcel ID match'));assert.ok(inspected.includes('does not verify current case status'));
});

test('distress overlay installs valid MapLibre styling and shares the existing legend',()=>{
 const {LAND_LAYERS}=load('app/land-intelligence/layers.ts'),{validateStyleMin}=require('@maplibre/maplibre-gl-style-spec');
 const mapSources={},layers=[];const ids=LAND_LAYERS.find(l=>l.id==='land-distress').install({addSource(id,s){mapSources[id]=s},addLayer(l){layers.push(l)}});
 assert.deepEqual(plain(ids),layers.map(l=>l.id));assert.equal(mapSources['land-distress-source'].cluster,true);assert.equal(mapSources['land-distress-source'].clusterMaxZoom,14);assert.ok(layers.find(l=>l.id==='land-distress-parcels').minzoom>=13);
 const errors=validateStyleMin({version:8,glyphs:"https://example.org/fonts/{fontstack}/{range}.pbf",sources:plain(mapSources),layers:plain(layers)});
 assert.equal(errors.length,0,errors.map(e=>e.message).join(';'));
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),{MapKey}=load('app/land-intelligence/MapKey.tsx');
 const legend=renderToStaticMarkup(React.createElement(MapKey,{distress:true,soils:false,parcels:false,crashes:false,facilities:false,soilStatus:'',parcelStatus:'',crashStatus:'',facilityStatus:''}));
 assert.ok(legend.includes('Distress record types'));for(const label of Object.values(core.DISTRESS_KINDS))assert.ok(legend.includes(label));
});

test('Phase 2 reviewed facts are local only; original provider flags remain blocked',()=>{
 const dev=sources.distressSources({NODE_ENV:'development'});
 const local=dev.find(s=>s.id==='boulder-reviewed-facts');assert.ok(local.enabled&&local.localOnly);
 assert.equal(sources.canImportDistress(local),false);assert.equal(local.automated,false);
 assert.ok(dev.filter(s=>!s.localOnly).every(s=>!s.enabled));
 assert.equal(sources.distressSources({NODE_ENV:'development',[local.flag]:'false'}).find(s=>s.id===local.id).enabled,false);
 const prod=Object.fromEntries(dev.map(s=>[s.flag,'true']));prod.NODE_ENV='production';
 assert.ok(sources.distressSources(prod).every(s=>!s.enabled),'public deployment cannot expose the finite corpus even with every flag');
});
test('real reviewed corpus has eight factual observations, seven parcel IDs and no confirmed upcoming auction',()=>{
 const {BOULDER_REVIEWED_FACTS,BOULDER_FACTS_OBSERVED_AT}=load('app/land-intelligence/distress-boulder-reviewed.ts');
 const s=sources.distressSources({NODE_ENV:'development'}).find(s=>s.id==='boulder-reviewed-facts');
 const parsed=adapt.normalizeDistressRows(BOULDER_REVIEWED_FACTS,s,BOULDER_FACTS_OBSERVED_AT);
 assert.deepEqual(plain(parsed.errors),[]);assert.equal(parsed.records.length,8);
 assert.equal(new Set(parsed.records.map(r=>r.propertyId)).size,7);
 const projected=core.projectDistress(parsed.records,new Date(BOULDER_FACTS_OBSERVED_AT));
 assert.equal(projected.filter(r=>r.state==='confirmed').length,0);assert.equal(projected.filter(r=>r.state==='historical').length,2);
 assert.equal(projected.filter(r=>r.state==='unverified').length,6);assert.equal(core.auctionGroups(projected,new Date(BOULDER_FACTS_OBSERVED_AT)).length,0);
 assert.equal(parsed.records.find(r=>r.caseId==='2026CV31040').address,'1850 FOLSOM ST 402, BOULDER');
 assert.equal(parsed.records.find(r=>r.caseId==='26CV31012').originalLoanAmount,571500);
 assert.equal(parsed.records.find(r=>r.caseId==='26CV31012').amount,null,'original principal cannot be displayed as bid or tax');
 assert.equal(parsed.records.find(r=>r.kind==='tax_lien').auctionDate,'2017-12-01');
 for(const r of parsed.records){assert.equal(r.verification,'published_record');assert.equal(r.currentVerifiedAt,'');assert.ok(r.sourceUrl.startsWith('https://'))}
});
test('missing parcel on an ordinary status row does not close or reactivate matched parcels',()=>{
 const rows=core.projectDistress([record({status:'resolved',effective_at:'2026-11-26'}),record({parcel_id:'',status:'notice',effective_at:'2026-11-28'})],now);
 assert.equal(rows.length,2);assert.equal(rows.find(r=>r.record.propertyId).state,'resolved');
 const partial=core.projectDistress([record(),record({parcel_id:'',status:'cancelled',effective_at:'2026-11-28'})],now);
 assert.equal(partial.find(r=>r.record.propertyId).state,'unverified');
 assert.throws(()=>record({case_wide:'maybe'}),/case_wide/);assert.throws(()=>record({case_wide:'true',status:'notice'}),/closure evidence/);
});
test('same-day inconsistent auction times remain unverified',()=>{
 const rows=core.projectDistress([record({status:'scheduled',auction_date:'2026-12-09',auction_time:'10:00'}),record({status:'scheduled',auction_date:'2026-12-09',auction_time:'11:00'})],now);
 assert.equal(rows[0].conflict,true);assert.equal(rows[0].state,'unverified');
});
test('county-agnostic enrichment joins distinct parcels once and preserves failed records without map points',async()=>{
 const {matchDistressRecords}=load('app/land-intelligence/distress-enrichment.ts');
 const a=record(),b=record({case_id:'TEST-2'}),c=record({parcel_id:'009999999999',longitude:'-105.3',latitude:'40'});
 let calls=0;const result=await matchDistressRecords([a,b,c],async(county,parcelId)=>{
  calls++;if(parcelId===c.parcelId)throw Error('Unavailable');
  return {feature:{properties:{propertyId:a.propertyId,sourceUrl:'https://example.org/parcel'}},center:[-105.2,40],matchedAt:now.toISOString()};
 });
 assert.equal(calls,2);assert.equal(result.records.length,3);assert.equal(result.records[0].match,'exact_parcel');assert.equal(result.records[0].parcelMatchedAt,now.toISOString());
 assert.equal(result.records[2].location,null);assert.equal(result.warnings.length,1);assert.equal(result.records[0].currentVerifiedAt,'');
 const mismatch=await matchDistressRecords([a],async()=>({feature:{properties:{propertyId:'co:WELD:WRONG'}},center:[-105.2,40],matchedAt:now.toISOString()}));
 assert.equal(mismatch.records[0].location,null);assert.equal(mismatch.records[0].match,'unmatched');
});

test('delinquency publications cannot masquerade as scheduled investment/property auctions',()=>{
 const r=record({kind:'tax_delinquency',status:'notice',auction_date:'2026-12-09',verification:'current_verified',current_verified_at:now.toISOString()});
 const rows=core.projectDistress([r],now);assert.equal(rows[0].state,'unverified');assert.equal(core.auctionGroups(rows,now).length,0);
 assert.throws(()=>record({kind:'tax_delinquency',status:'scheduled',auction_date:'2026-12-09'}),/Delinquency is not an auction/);
});
test('reviewed records retain their distinct notice-association strength',()=>{
 const {BOULDER_REVIEWED_FACTS,BOULDER_FACTS_OBSERVED_AT}=load('app/land-intelligence/distress-boulder-reviewed.ts');
 const s=sources.distressSources({NODE_ENV:'development'}).find(s=>s.id==='boulder-reviewed-facts');
 const {records}=adapt.normalizeDistressRows(BOULDER_REVIEWED_FACTS,s,BOULDER_FACTS_OBSERVED_AT);
 assert.equal(records.find(r=>r.caseId==='2026CV31045').noticeMatch,'reviewed_address');
 assert.equal(records.find(r=>r.caseId==='2026CV31056').noticeMatch,'reviewed_legal');
 assert.equal(records.find(r=>r.caseId==='26CV31012').noticeMatch,'published_apn');
 const weak=records.find(r=>r.noticeMatch==='reviewed_address');weak.location=[-105.2,40];weak.locationPrecision='parcel';assert.equal(core.distressGeoJSON(core.projectDistress([weak],now)).features[0].properties.approximate,true);
});

const discovery=load('app/land-intelligence/distress-discovery.ts');
const emptyFilters={query:'',county:'',kind:'',state:'',from:'',to:''};
const info=(overrides={})=>({state:'Colorado',city:'Boulder',propertyType:'residential',acres:0.2,zoning:'Reported zone',landUse:'Residential',value:500000,valueBasis:'County actual value',sourceDate:'4/23/2026',sourceUrl:'https://example.org/parcel',checkedAt:now.toISOString(),...overrides});
const enriched=(fields={},metadata={})=>({...record(fields),parcelInfo:info(metadata)});

test('Phase 3 location, type, status and verification filters share exact semantics',()=>{
 const rows=core.projectDistress([enriched(),enriched({case_id:'TEST-2'},{city:'Longmont',propertyType:'vacant'})],now);
 assert.equal(core.filterDistress(rows,{...emptyFilters,regionState:'Colorado',county:'Boulder',city:'Boulder',propertyType:'residential',status:'notice',state:'unverified'},now).length,1);
 assert.equal(core.filterDistress(rows,{...emptyFilters,regionState:'Utah'},now).length,0);
 assert.equal(core.filterDistress(rows,{...emptyFilters,city:'bOuLdEr'},now).length,1);
 assert.equal(core.filterDistress(rows,{...emptyFilters,query:'TEST-2'},now)[0].record.caseId,'TEST-2');
});
test('financial filters exclude unknown amounts and original principal',()=>{
 const rows=core.projectDistress([enriched({original_loan_amount:'900000'}),enriched({case_id:'BID',minimum_bid:'200000',tax_amount:'2500'})],now);
 assert.equal(core.filterDistress(rows,{...emptyFilters,bidMin:'1'},now).length,1);
 assert.equal(core.filterDistress(rows,{...emptyFilters,taxMin:'2500',taxMax:'2500'},now).length,1);
 assert.equal(core.filterDistress(rows,{...emptyFilters,valueMin:'500001'},now).length,0);
 assert.equal(core.filterDistress(core.projectDistress([record()],now),{...emptyFilters,valueMin:'0'},now).length,0);
 assert.equal(core.filterDistress(rows,{...emptyFilters,bidMin:'bad'},now).length,0);
 assert.ok(core.distressFilterErrors({...emptyFilters,valueMin:'20',valueMax:'10'}).length);
});
test('7/30/60/90-day windows include the named final day and exclude deadlines or closures',()=>{
 for(const [period,end,outside]of [['7','2026-12-05','2026-12-06'],['30','2026-12-28','2026-12-29'],['60','2027-01-27','2027-01-28'],['90','2027-02-26','2027-02-27']]){
  const rows=core.projectDistress([record({case_id:'IN',auction_date:end}),record({case_id:'OUT',auction_date:outside}),record({case_id:'DEADLINE',response_deadline:end}),record({case_id:'CLOSED',status:'cancelled',auction_date:end})],now);
  assert.deepEqual(plain(core.filterDistress(rows,{...emptyFilters,period},now).map(r=>r.record.caseId)),['IN']);
 }
});
test('historical discovery retains past schedules and source-resolved cases',()=>{
 const rows=core.projectDistress([record({case_id:'PAST',auction_date:'2026-10-01'}),record({case_id:'RESOLVED',status:'resolved'}),record({case_id:'UNKNOWN'})],now);
 assert.equal(core.filterDistress(rows,{...emptyFilters,period:'historical'},now).length,2);
});
test('viewport filtering never substitutes a location for an unmatched record',()=>{
 const rows=core.projectDistress([record({longitude:'-105.2',latitude:'40'}),record({case_id:'OUT',longitude:'-104.5',latitude:'39'}),record({case_id:'NO-POINT'})],now);
 assert.equal(core.filterDistress(rows,{...emptyFilters,inView:true,bounds:[-105.3,39.9,-105.1,40.1]},now).length,1);
 assert.equal(core.filterDistress(rows,{...emptyFilters,inView:true},now).length,0);
});
test('map counts unique parcels while retaining multiple categories and selected identity',()=>{
 const rows=core.projectDistress([record({longitude:'-105.2',latitude:'40'}),record({case_id:'LIEN',kind:'tax_lien',longitude:'-105.2',latitude:'40'})],now);
 const fc=core.distressGeoJSON(rows,rows[0].record.propertyId);
 assert.equal(fc.features.length,1);assert.equal(fc.features[0].properties.recordCount,2);assert.equal(fc.features[0].properties.kind,'multiple');assert.equal(fc.features[0].properties.selected,true);
});
test('parcel highlights use only exact matched source geometry and preserve multipart records',()=>{
 const polygon={type:'MultiPolygon',coordinates:[[[[-105.2,40],[-105.19,40],[-105.19,40.01],[-105.2,40]]],[[[-105.18,40],[-105.17,40],[-105.17,40.01],[-105.18,40]]]]};
 const r={...enriched({longitude:'-105.2',latitude:'40'}),match:'exact_parcel',parcelInfo:info({geometry:polygon})};
 const rows=core.projectDistress([r,{...r,id:'second',caseId:'ANOTHER'}],now);
 assert.equal(core.distressBoundaries(rows).features.length,1);
 assert.equal(core.distressBoundaries(rows).features[0].geometry.type,'MultiPolygon');
 assert.equal(core.distressBoundaries(core.projectDistress([{...r,match:'unmatched'}],now)).features.length,0);
});
test('actual clustering library reduces low-zoom points and returns expansion zoom',async()=>{
 const {default:Supercluster}=await import('supercluster');
 const rows=core.projectDistress(Array.from({length:12},(_,i)=>record({case_id:'C'+i,parcel_id:'P'+i,longitude:String(-105.2+i*.0001),latitude:'40'})),now);
 const points=plain(core.distressGeoJSON(rows).features),index=new Supercluster({radius:48,maxZoom:14}).load(points);
 const clusters=index.getClusters([-106,39,-104,41],6);assert.ok(clusters.length<points.length);
 const cluster=clusters.find(c=>c.properties.cluster);assert.ok(cluster);assert.equal(index.getLeaves(cluster.properties.cluster_id,100).length,12);
 assert.ok(index.getClusterExpansionZoom(cluster.properties.cluster_id)>6);
 assert.equal(index.getClusters([-106,39,-104,41],16).length,12);
});
test('category coverage distinguishes unsupported short sales/banks from zero local results',()=>{
 const {BOULDER_REVIEWED_FACTS,BOULDER_FACTS_OBSERVED_AT}=load('app/land-intelligence/distress-boulder-reviewed.ts');
 const defs=sources.distressSources({NODE_ENV:'development'}),s=defs.find(s=>s.id==='boulder-reviewed-facts');
 const rows=core.projectDistress(adapt.normalizeDistressRows(BOULDER_REVIEWED_FACTS,s,BOULDER_FACTS_OBSERVED_AT).records,now);
 const coverage=discovery.distressCoverage(defs,rows,emptyFilters);
 assert.equal(coverage.find(c=>c.id==='proceeding').count,6);
 assert.equal(coverage.find(c=>c.id==='short_sale').connected,false);assert.equal(coverage.find(c=>c.id==='bank_owned').connected,false);
 assert.ok(discovery.distressCoverage(defs,rows,{...emptyFilters,county:'Adams'}).every(c=>!c.connected));
});
test('single-parcel published prices can be compared only with a named valuation basis',()=>{
 const row=core.projectDistress([enriched({minimum_bid:'200000',financial_scope:'parcel'})],now)[0];
 const comparison=discovery.distressComparison(row);assert.equal(comparison.ratio,.4);assert.equal(comparison.basis,'County actual value');
 const principal=core.projectDistress([enriched({original_loan_amount:'200000',financial_scope:'parcel'})],now)[0];
 assert.equal(discovery.distressComparison(principal),null);
 const unknown=core.projectDistress([enriched({minimum_bid:'200000'})],now)[0];assert.equal(discovery.distressComparison(unknown),null);
 const lien=core.projectDistress([enriched({kind:'tax_lien',minimum_bid:'200000',financial_scope:'parcel'})],now)[0];assert.equal(discovery.distressComparison(lien),null);
});
test('multi-parcel case amounts are never treated as individual parcel purchase ratios',()=>{
 const rows=core.projectDistress([enriched({minimum_bid:'200000',financial_scope:'parcel'}),enriched({parcel_id:'P002',minimum_bid:'200000',financial_scope:'parcel'})],now);
 assert.ok(rows.every(r=>r.caseParcelCount===2&&discovery.distressComparison(r)===null));
});
test('contradictory prices/scopes are unverified and conflicting within-row amounts are rejected',()=>{
 const rows=core.projectDistress([enriched({minimum_bid:'200000',financial_scope:'parcel'}),enriched({minimum_bid:'300000',financial_scope:'parcel'})],now);
 assert.equal(rows[0].conflict,true);assert.equal(discovery.distressComparison(rows[0]),null);
 assert.throws(()=>record({amount:'100',amount_type:'minimum_bid',minimum_bid:'200'}),/Conflicting/);
 assert.throws(()=>record({asking_price:'-1'}),/nonnegative/);
 assert.throws(()=>record({auction_url:'javascript:alert(1)'}),/HTTPS/);
});
test('calendar separates upcoming, postponed, cancelled, historical and response deadlines',()=>{
 const scheduled=record({auction_date:'2026-12-09',status:'scheduled'});
 const rows=core.projectDistress([scheduled,record({case_id:'POST',auction_date:'2026-12-10',status:'postponed'}),record({case_id:'PAST',auction_date:'2026-10-09'}),record({case_id:'CANCEL',auction_date:'2026-12-11',status:'cancelled'}),record({case_id:'RESPONSE',response_deadline:'2026-12-09'})],now);
 assert.equal(discovery.distressCalendar(rows,'upcoming',now).length,2);
 assert.equal(discovery.distressCalendar(rows,'postponed',now).length,1);
 assert.equal(discovery.distressCalendar(rows,'cancelled',now).length,1);
 assert.equal(discovery.distressCalendar(rows,'historical',now).length,1);
 assert.equal(discovery.distressCalendar(rows,'all',now).length,4);
 assert.ok(discovery.distressCalendar(rows,'upcoming',now).every(e=>e.row.state!=='confirmed'));
 assert.equal(discovery.distressCalendar(rows,'all',now,'2026-10').length,1);
 assert.equal(discovery.shiftDistressMonth('2026-12',1),'2027-01');assert.equal(discovery.shiftDistressMonth('2026-01',-1),'2025-12');
});
test('cancelled calendar entries may retain a last-published schedule without inventing a replacement',()=>{
 const r=record({auction_date:'2026-12-09'}),closed=record({status:'cancelled',effective_at:'2026-11-28'});
 const rows=core.projectDistress([r,closed],now),events=discovery.distressCalendar(rows,'cancelled',now);
 assert.equal(events[0].date,'2026-12-09');assert.match(events[0].dateBasis,/Last published schedule/);assert.equal(events[0].row.state,'resolved');
});
test('geometry refresh never freshens stale notice evidence',()=>{
 const old=record({},'2026-11-02T18:00:00Z');old.parcelMatchedAt=now.toISOString();
 const row=core.projectDistress([old],now)[0];assert.match(discovery.distressEvidenceAge(row,now),/Older/);assert.equal(row.state,'unverified');
});
test('static accessibility audit: named controls, unique IDs, valid disclosures and no nested controls',()=>{
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),{parseHTML}=require('linkedom'),panel=load('app/land-intelligence/DistressPanel.tsx');
 const rows=core.projectDistress([enriched(),enriched({case_id:'T2',parcel_id:'P2'})],now);
 const controller={rows,bundle:{records:rows.map(r=>r.record),sources:sources.distressSources({NODE_ENV:'development'}),warnings:[],checkedAt:now.toISOString()},local:[],clock:now,loading:false,error:'',refresh(){},save(){},remove(){}};
 const html=renderToStaticMarkup(React.createElement(panel.DistressPanel,{controller,filters:emptyFilters,onFilters(){},onSelect(){},onClose(){},selectionError:'',selecting:false,selectedPropertyId:rows[0].record.propertyId}));
 const {document}=parseHTML('<html><body>'+html+'</body></html>');
 const ids=Array.from(document.querySelectorAll('[id]')).map(e=>e.id);assert.equal(new Set(ids).size,ids.length);
 for(const e of document.querySelectorAll('button,input,select,textarea')){
  const name=e.getAttribute('aria-label')||e.closest('label')?.textContent||(['BUTTON'].includes(e.tagName)?e.textContent:'');
  assert.ok(name?.trim(),'Every control needs an accessible name: '+e.outerHTML.slice(0,150));
  if(e.tagName==='BUTTON')assert.equal(e.querySelector('button,a,input,select,textarea'),null);
 }
 for(const e of document.querySelectorAll('[aria-controls]'))assert.ok(document.getElementById(e.getAttribute('aria-controls')));
 assert.equal(document.querySelectorAll('article[aria-current=true]').length,1);
 assert.ok(html.includes('Short sale (no connected source)'));assert.ok(html.includes('Bank-owned property (no connected source)'));
});
test('large result sets bound rendered cards to fifty without removing map results',()=>{
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),{parseHTML}=require('linkedom'),panel=load('app/land-intelligence/DistressPanel.tsx');
 const rows=core.projectDistress(Array.from({length:120},(_,i)=>record({case_id:'PAGE'+i,parcel_id:'P'+i,longitude:'-105.2',latitude:'40'})),now);
 const controller={rows,bundle:{records:[],sources:[],warnings:[],checkedAt:''},local:[],clock:now,loading:false,error:'',refresh(){},save(){},remove(){}};
 const {document}=parseHTML(renderToStaticMarkup(React.createElement(panel.DistressPanel,{controller,filters:emptyFilters,onFilters(){},onSelect(){},onClose(){},selectionError:'',selecting:false})));
 assert.equal(document.querySelectorAll('.li-distress-card').length,50);assert.equal(core.distressGeoJSON(rows).features.length,120);
 assert.ok(document.body.textContent.includes('50 more')||document.documentElement.textContent.includes('50 more'));
});
test('component palette tokens meet text contrast against both panel themes',()=>{
 const luminance=hex=>{const values=hex.match(/[a-f0-9]{2}/gi).map(s=>parseInt(s,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return values[0]*.2126+values[1]*.7152+values[2]*.0722};
 for(const [fg,bg]of [['e2e8f0','020617'],['94a3b8','020617'],['67e8f9','020617'],['0f172a','f8fafc'],['475569','f8fafc'],['0e7490','f8fafc']]){
  const a=luminance(fg),b=luminance(bg),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);assert.ok(ratio>=4.5,fg+' on '+bg+' = '+ratio);
 }
});
test('performance: 1,000 test-only records retain bounded map/list preparation costs',t=>{
 const {performance}=require('node:perf_hooks');
 const records=Array.from({length:1000},(_,i)=>({...record({case_id:'PERF'+i,parcel_id:'P'+i,longitude:String(-105.7+(i%40)*.01),latitude:String(39.7+Math.floor(i/40)*.01)}),parcelInfo:info()}));
 const samples=[];for(let n=0;n<15;n++){const start=performance.now(),rows=core.projectDistress(records,now),filtered=core.filterDistress(rows,{...emptyFilters,valueMin:'100'},now),geo=core.distressGeoJSON(filtered);assert.equal(geo.features.length,1000);samples.push(performance.now()-start)}
 samples.sort((a,b)=>a-b);const p95=samples[Math.floor(samples.length*.95)];assert.ok(p95<1000,'Preparation exceeds the generous one-second CPU budget');
 t.diagnostic('1000 records: median '+samples[7].toFixed(2)+' ms; p95 '+p95.toFixed(2)+' ms (CPU helpers only; not browser frame timing)');
});

test('case-wide closure preserves trusted parcel context for location filters and outlines',()=>{
 const geometry={type:'Polygon',coordinates:[[[-105.2,40],[-105.19,40],[-105.19,40.01],[-105.2,40]]]};
 const original={...enriched({notice_match:'published_apn',longitude:'-105.2',latitude:'40'}),match:'exact_parcel',parcelMatchedAt:now.toISOString(),parcelInfo:info({geometry})};
 const closed=record({parcel_id:'',status:'resolved',case_wide:'true',effective_at:'2026-11-28'});
 const rows=core.projectDistress([original,closed],now);
 assert.equal(rows.length,1);assert.equal(rows[0].state,'resolved');
 assert.equal(core.filterDistress(rows,{...emptyFilters,city:'Boulder',period:'historical'},now).length,1);
 assert.equal(core.distressBoundaries(rows).features.length,1);assert.equal(rows[0].record.currentVerifiedAt,'');
 assert.equal(rows[0].record.noticeMatch,'published_apn');
});
const monitor=load('app/land-intelligence/distress-monitor.ts'),refreshing=load('app/land-intelligence/distress-refresh.ts');
const later=new Date('2026-11-30T18:00:00Z');
const tracked=(records,previous=monitor.emptyDistressMonitor(),at=now)=>monitor.mergeDistressMonitor(previous,records,[source],records,at);
test('monitoring deduplicates downloads, parcel refreshes and verification checks',()=>{
 const r=record(),a=tracked([r]);
 const repeat={...r,id:'another-download',observedAt:later.toISOString(),parcelMatchedAt:later.toISOString(),parcelInfo:info()};
 const b=tracked([repeat],a,later);assert.equal(b.observations.length,1);assert.equal(b.observations[0].firstSeen,now.toISOString());assert.equal(b.observations[0].record.observedAt,r.observedAt);
 const row=core.projectDistress([repeat],later)[0];assert.equal(monitor.distressTracking(row,b,later).recentlyUpdated,false);
 assert.equal(monitor.distressFingerprint(r),monitor.distressFingerprint(repeat));
});
test('first import of historical evidence does not claim newly changed proceedings',()=>{
 const records=[record(),record({status:'cancelled',effective_at:'2026-11-28'})],m=tracked(records);
 const t=monitor.distressTracking(core.projectDistress(records,now)[0],m,now);assert.equal(t.newlySeen,true);assert.equal(t.recentlyUpdated,false);
});
test('incremental new evidence preserves history and changed auction dates',()=>{
 const a=record({status:'scheduled',auction_date:'2026-12-03'}),b=record({status:'postponed',auction_date:'2026-12-10',original_auction_date:'2026-12-03',effective_at:'2026-11-30'},later.toISOString());
 const m=tracked([b],tracked([a]),later),row=core.projectDistress(m.observations.map(v=>v.record),later)[0],t=monitor.distressTracking(row,m,later);
 assert.equal(row.history.length,2);assert.equal(t.changedDate,true);assert.equal(t.recentlyUpdated,true);assert.equal(row.state,'unverified');
 assert.equal(monitor.filterDistressTracking([row],'changed_date',m,later).length,1);assert.equal(monitor.filterDistressTracking([row],'updated',m,later).length,1);
});
test('watch persistence, removal and source revocation survive storage round trips',()=>{
 const r=record();let m=monitor.toggleDistressWatch(tracked([r]),r.propertyId);
 m=monitor.readDistressMonitor(monitor.serializeDistressMonitor(m),[source],[r],now);
 assert.equal(m.watched[0],r.propertyId);assert.equal(monitor.filterDistressTracking(core.projectDistress([r],now),'watched',m,now).length,1);
 m=monitor.toggleDistressWatch(m,r.propertyId);assert.equal(monitor.readDistressMonitor(monitor.serializeDistressMonitor(m),[source],[r],now).watched.length,0);
 const revoked=monitor.readDistressMonitor(monitor.serializeDistressMonitor(tracked([r])),[{...source,enabled:false}],[],now);assert.equal(revoked.observations.length,0);
 assert.throws(()=>monitor.toggleDistressWatch(m,'not-a-parcel'));
});
test('finite read-only corpus rejects forged observations and verification',()=>{
 const s=sources.distressSources({NODE_ENV:'development'})[0],facts=load('app/land-intelligence/distress-boulder-reviewed.ts');
 const rows=adapt.normalizeDistressRows(facts.BOULDER_REVIEWED_FACTS,s,facts.BOULDER_FACTS_OBSERVED_AT).records;
 const at=new Date('2026-11-30T18:00:00Z'),m=monitor.mergeDistressMonitor(monitor.emptyDistressMonitor(),rows,[s],rows,at);
 const forged=JSON.parse(monitor.serializeDistressMonitor(m));forged.observations[0].record.currentVerifiedAt=at.toISOString();forged.observations[0].record.verification='current_verified';forged.observations[0].record.observedAt=at.toISOString();
 const checked=monitor.readDistressMonitor(JSON.stringify(forged),[s],rows,at);assert.equal(checked.observations[0].record.currentVerifiedAt,'');
 forged.observations[0].record.status='cancelled';const rejected=monitor.readDistressMonitor(JSON.stringify(forged),[s],rows,at);assert.equal(rejected.observations.length,7);
 assert.equal(monitor.readDistressMonitor(monitor.serializeDistressMonitor(m),sources.distressSources({NODE_ENV:'production'}),[],at).observations.length,0);
});
test('monitoring bounds and malformed storage fail without mutating prior history',()=>{
 const m=tracked([record()]);assert.throws(()=>monitor.readDistressMonitor('{',[source],[],now));assert.equal(m.observations.length,1);
 assert.throws(()=>monitor.readDistressMonitor(JSON.stringify({version:1,watched:[],observations:[{record:record(),firstSeen:'tomorrow'}]}),[source],[],now));
 const records=Array.from({length:1001},(_,i)=>record({case_id:'LIMIT-'+i}));assert.throws(()=>tracked(records),/1,000/);assert.equal(m.observations.length,1);
 assert.ok(!monitor.serializeDistressMonitor(tracked([{...record(),parcelInfo:info()}])).includes('parcelInfo'));
});
test('missing reports never resolve or erase approved observed cases',()=>{
 const r=record({status:'scheduled',auction_date:'2026-12-03'}),m=tracked([],tracked([r]),later);
 const row=core.projectDistress(m.observations.map(v=>v.record),later)[0];assert.equal(row.record.status,'scheduled');assert.equal(row.state,'unverified');assert.equal(row.history.length,1);
});
test('cancellations update monitoring and leave upcoming auctions without invented outcomes',()=>{
 const a=record({status:'scheduled',auction_date:'2026-12-03'}),b=record({status:'cancelled',effective_at:'2026-11-30'},later.toISOString()),m=tracked([b],tracked([a]),later);
 const rows=core.projectDistress(m.observations.map(v=>v.record),later);assert.equal(rows[0].state,'resolved');assert.equal(discovery.distressCalendar(rows,'upcoming',later).length,0);assert.equal(discovery.distressCalendar(rows,'cancelled',later)[0].date,'2026-12-03');
});
test('lifecycle never infers authorization, foreclosure or sale from elapsed deadlines',()=>{
 const row=core.projectDistress([record({kind:'proceeding',response_deadline:'2026-11-28'})],now)[0];
 assert.ok(monitor.distressLifecycle(row,now).includes('Current status unverified'));assert.ok(!monitor.distressLifecycle(row,now).some(v=>v.includes('Awaiting')));
 const explicit=core.projectDistress([record({status:'awaiting_authorization'})],now)[0];assert.ok(monitor.distressLifecycle(explicit,now).some(v=>v.includes('explicit source evidence')));
 const due=core.projectDistress([record({kind:'proceeding',response_deadline:'2026-12-02'})],now)[0];assert.ok(monitor.distressLifecycle(due,now).some(v=>v.includes('not an auction')));
 const lien=core.projectDistress([record({kind:'tax_lien',status:'sold'})],now)[0];assert.ok(monitor.distressLifecycle(lien,now).some(v=>v.includes('not property ownership')));
});
test('automated refresh is gated before any adapter or pending cache is accessed',async()=>{
 const refresh=refreshing.createDistressRefresher();let calls=0;const adapter={mode:'automated',load:async()=>{calls++;return {records:[record()]}}};
 for(const s of sources.distressSources({NODE_ENV:'development'}))assert.equal((await refresh(s,adapter,now)).health.state,'disabled');
 assert.equal(calls,0);assert.equal((await refresh({...source,automated:true},adapter,now)).records.length,1);assert.equal(calls,1);
 assert.equal((await refresh({...source,enabled:false},adapter,now)).records.length,0);
});
test('refresh failures and rate limits back off, recover and never imply resolution',async()=>{
 const refresh=refreshing.createDistressRefresher(),s={...source,automated:true};let calls=0;
 const adapter={mode:'automated',load:async()=>{calls++;if(calls===1)throw new refreshing.DistressRefreshError('429',120000);return {records:[record()]}}};
 const failed=await refresh(s,adapter,now);assert.equal(failed.health.state,'failed');assert.equal(failed.health.nextCheckAt,'2026-11-29T18:02:00.000Z');
 const delayed=await refresh(s,adapter,new Date('2026-11-29T18:01:00Z'));assert.equal(delayed.health.state,'backoff');assert.equal(calls,1);
 const recovered=await refresh(s,adapter,new Date('2026-11-29T18:02:00Z'));assert.equal(recovered.health.state,'ok');assert.equal(calls,2);
});
test('concurrent source checks share one adapter request and synchronous failures recover',async()=>{
 const refresh=refreshing.createDistressRefresher();let release,calls=0;const gate=new Promise(resolve=>release=resolve);
 const adapter={mode:'snapshot',load:async()=>{calls++;await gate;return {records:[record()]}}};
 const a=refresh(source,adapter,now),b=refresh(source,adapter,now);release();await Promise.all([a,b]);assert.equal(calls,1);
 const next=refreshing.createDistressRefresher();assert.equal((await next(source,{mode:'snapshot',load(){throw Error('missing')}},now)).health.state,'failed');
 assert.equal((await next(source,{mode:'snapshot',load:async()=>({records:[]})},later)).health.state,'ok');
});
test('all eight actual observations retain seven identities across monitoring reloads',()=>{
 const s=sources.distressSources({NODE_ENV:'development'})[0],facts=load('app/land-intelligence/distress-boulder-reviewed.ts'),at=new Date('2026-11-30T18:00:00Z');
 const rows=adapt.normalizeDistressRows(facts.BOULDER_REVIEWED_FACTS,s,facts.BOULDER_FACTS_OBSERVED_AT).records;
 let m=monitor.mergeDistressMonitor(monitor.emptyDistressMonitor(),rows,[s],rows,at);m=monitor.readDistressMonitor(monitor.serializeDistressMonitor(m),[s],rows,at);m=monitor.mergeDistressMonitor(m,rows,[s],rows,at);
 assert.equal(m.observations.length,8);assert.equal(new Set(m.observations.map(v=>v.record.propertyId)).size,7);assert.ok(core.projectDistress(m.observations.map(v=>v.record),at).every(v=>v.state!=='confirmed'));
});
test('monitoring performance uses a shared evidence index for 1,000 test records',t=>{
 const {performance}=require('node:perf_hooks'),records=Array.from({length:1000},(_,i)=>record({case_id:'MONITOR-'+i,parcel_id:'P'+i}));
 const start=performance.now(),m=tracked(records),rows=core.projectDistress(records,now),filtered=monitor.filterDistressTracking(rows,'new',m,now),duration=performance.now()-start;
 assert.equal(filtered.length,1000);assert.ok(duration<1500);t.diagnostic('Monitoring merge + projection + filter (1000): '+duration.toFixed(2)+' ms; CPU only');
});
test('monitoring controls and inspector watches render with correct accessible states',()=>{
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),{parseHTML}=require('linkedom'),panel=load('app/land-intelligence/DistressPanel.tsx');
 const r=record(),rows=core.projectDistress([r],now),m=monitor.toggleDistressWatch(tracked([r]),r.propertyId);
 const controller={rows,bundle:{records:[r],sources:[source],warnings:[],checkedAt:now.toISOString()},local:[],clock:now,loading:false,error:'',refresh(){},save(){},remove(){},monitor:m,monitorError:'',watch(){},clearMonitoring(){}};
 const html=renderToStaticMarkup(React.createElement(panel.DistressPanel,{controller,filters:{...emptyFilters,monitoring:'watched'},onFilters(){},onSelect(){},onClose(){},selectionError:'',selecting:false}));
 const {document}=parseHTML('<html><body>'+html+'</body></html>');assert.equal(document.querySelector('[data-distress-watch]').getAttribute('aria-pressed'),'true');
 assert.equal(document.querySelectorAll('.li-distress-card').length,1);assert.ok(html.includes('New to this browser'));assert.ok(html.includes('no background alerts'));
 for(const e of document.querySelectorAll('button,input,select,textarea'))assert.ok((e.getAttribute('aria-label')||e.closest('label')?.textContent||e.textContent)?.trim());
 const inspector=renderToStaticMarkup(React.createElement(panel.DistressParcelEvidence,{rows,controller,propertyId:r.propertyId,onOpen(){}}));assert.ok(inspector.includes('aria-pressed="true"'));assert.ok(inspector.includes('Watching property'));
});
test('long provider retry-after periods are honored without early retries',async()=>{
 const refresh=refreshing.createDistressRefresher(),s={...source,automated:true};let calls=0;
 const adapter={mode:'automated',load:async()=>{calls++;throw new refreshing.DistressRefreshError('429',7200000)}};
 const a=await refresh(s,adapter,now);assert.equal(a.health.nextCheckAt,'2026-11-29T20:00:00.000Z');
 assert.equal((await refresh(s,adapter,new Date('2026-11-29T19:30:00Z'))).health.state,'backoff');assert.equal(calls,1);
});
const regional=load('app/land-intelligence/distress-weld-reviewed.ts');
const regionalSources=sources.distressSources({NODE_ENV:'development'}),weldSource=regionalSources.find(s=>s.id==='weld-reviewed-facts');
const regionalNow=new Date('2026-11-30T00:30:00Z');
const weldFacts=()=>adapt.normalizeDistressRows(regional.WELD_REVIEWED_FACTS,weldSource,regional.WELD_FACTS_OBSERVED_AT).records;
test('Phase 5 finite Weld source preserves provider and production restrictions',()=>{
 assert.ok(weldSource.enabled&&weldSource.localOnly&&weldSource.storage);assert.equal(weldSource.manual,false);assert.equal(weldSource.automated,false);
 assert.equal(regionalSources.filter(s=>s.enabled).length,5);assert.ok(regionalSources.filter(s=>!s.localOnly).every(s=>!s.enabled));
 assert.ok(sources.distressSources({NODE_ENV:'production',...Object.fromEntries(regionalSources.map(s=>[s.flag,'true']))}).every(s=>!s.enabled));
 assert.ok(!sources.distressSources({NODE_ENV:'development',[weldSource.flag]:'false'}).find(s=>s.id===weldSource.id).enabled);
 assert.match(regionalSources.find(s=>s.id==='larimer-deed').reason,/restrict commercial/);assert.match(regionalSources.find(s=>s.id==='weld-trustee').reason,/restrict/);
});
test('five real Weld proceedings preserve published/reviewed APNs, legal scope and principal classifications',()=>{
 const normalized=adapt.normalizeDistressRows(regional.WELD_REVIEWED_FACTS,weldSource,regional.WELD_FACTS_OBSERVED_AT);assert.equal(normalized.errors.length,0);const records=normalized.records;
 assert.equal(records.length,5);assert.equal(records.filter(r=>r.parcelId).length,5);assert.equal(records.find(r=>r.caseId==='26CV31293').parcelId,'070711462018');
 assert.equal(records.find(r=>r.caseId==='26CV31272').parcelId,'096131404005');assert.equal(records.find(r=>r.caseId==='26CV31271').parcelId,'130932315006');
 assert.ok(records.every(r=>r.kind==='proceeding'&&!r.auctionDate&&!r.currentVerifiedAt&&!r.location&&r.originalLoanAmount>0&&core.distressFinancials(r).bid===null));
 assert.equal(core.auctionGroups(core.projectDistress(records,regionalNow),regionalNow).length,0);assert.ok(core.projectDistress(records,regionalNow).every(r=>r.state==='unverified'));
 assert.ok(records.find(r=>r.caseId==='26CV31271').evidence.includes('two parcels'));
});
test('regional county coverage counts references separately from matched map parcels',()=>{
 const b=load('app/land-intelligence/distress-boulder-reviewed.ts'),bs=regionalSources.find(s=>s.id==='boulder-reviewed-facts');
 const boulder=adapt.normalizeDistressRows(b.BOULDER_REVIEWED_FACTS,bs,b.BOULDER_FACTS_OBSERVED_AT).records,rows=core.projectDistress([...boulder,...weldFacts()],regionalNow);
 const coverage=discovery.distressCountyCoverage(regionalSources,rows),w=coverage.find(c=>c.county==='Weld');
 assert.equal(w.records,5);assert.equal(w.referenced,5);assert.equal(w.mapped,0);assert.equal(w.noParcelReference,0);assert.equal(w.confirmed,0);
 assert.equal(coverage.find(c=>c.county==='Larimer').connected,0);assert.equal(coverage.find(c=>c.county==='Boulder').records,8);
 assert.equal(core.filterDistress(rows,{...emptyFilters,county:'Weld'},regionalNow).length,5);assert.equal(core.filterDistress(rows,{...emptyFilters,county:'Weld',query:'070711462018'},regionalNow).length,1);
 assert.equal(core.distressGeoJSON(core.filterDistress(rows,{...emptyFilters,county:'Weld'},regionalNow)).features.length,0);
});
test('watches and dedup preserve same parcel text and case IDs in different counties',()=>{
 const a=record({case_id:'SHARED',parcel_id:'000123'}),s={...source,id:'test-weld',county:'Weld'},b=adapt.normalizeDistressRow({...input({case_id:'SHARED',parcel_id:'000123',county:'Weld'})},s,now.toISOString());
 let m=monitor.mergeDistressMonitor(monitor.emptyDistressMonitor(),[a,b],[source,s],[a,b],now);m=monitor.toggleDistressWatch(m,b.propertyId);
 const rows=core.projectDistress([a,b],now),watched=monitor.filterDistressTracking(rows,'watched',m,now);assert.equal(rows.length,2);assert.equal(watched.length,1);assert.equal(watched[0].record.county,'Weld');
 const roundtrip=monitor.readDistressMonitor(monitor.serializeDistressMonitor(m),[source,s],[a,b],now);assert.equal(roundtrip.observations.length,2);assert.equal(roundtrip.watched[0],'co:WELD:000123');
 const geo=core.distressGeoJSON(rows.map(row=>({...row,record:{...row.record,location:[-105.1,40],locationPrecision:'parcel'}})));assert.equal(geo.features.length,2);
});
test('finite Weld observations cannot be extended or verified by editing monitoring storage',()=>{
 const records=weldFacts(),m=monitor.mergeDistressMonitor(monitor.emptyDistressMonitor(),records,regionalSources,records,regionalNow),tampered=JSON.parse(monitor.serializeDistressMonitor(m));
 tampered.observations[0].record.status='cancelled';assert.equal(monitor.readDistressMonitor(JSON.stringify(tampered),regionalSources,records,regionalNow).observations.length,4);
 assert.equal(monitor.readDistressMonitor(monitor.serializeDistressMonitor(m),sources.distressSources({NODE_ENV:'production'}),[],regionalNow).observations.length,0);
});
test('exact parcel matching tries the official alternate interface only after a valid empty response',async()=>{
 const calls=[],fn=async url=>{calls.push(String(url));if(calls.length===1)return new Response(JSON.stringify({type:'FeatureCollection',features:[]}));return new Response(JSON.stringify({type:'FeatureCollection',features:[{type:'Feature',geometry:{type:'Polygon',coordinates:[[[-105.2,40],[-105.19,40],[-105.19,40.01],[-105.2,40]]]},properties:{OBJECTID:123,parcel_id:'070711462018',countyName:'Weld',situsAdd:'494 PONY EXPRESS TRL'}}]}))};
 const resolver=loader(fn)('app/land-intelligence/distress-parcel.ts'),result=await resolver.resolveDistressParcel('Weld','070711462018');
 assert.equal(result.feature.properties.propertyId,'co:WELD:070711462018');assert.equal(calls.length,2);assert.ok(calls[0].includes('/MapServer/'));assert.ok(calls[1].includes('/FeatureServer/'));
 assert.equal(new URL(calls[0]).search,new URL(calls[1]).search);assert.ok(decodeURIComponent(calls[1]).includes('070711462018'));
});
test('empty alternate responses fail without substituting nearby parcels',async()=>{
 let calls=0;const resolver=loader(async()=>{calls++;return new Response(JSON.stringify({type:'FeatureCollection',features:[]}))})('app/land-intelligence/distress-parcel.ts');
 await assert.rejects(()=>resolver.resolveDistressParcel('Larimer','3029106016'),/No exact/);assert.equal(calls,2);
});
test('Weld manual import preview cannot extend the read-only factual corpus',async()=>{
 const {NextRequest}=require('next/server'),route=load('app/api/land-intelligence/distress/import/route.ts'),form=new FormData();form.set('sourceId','weld-reviewed-facts');form.set('file',new File(['case_id,county,kind,status,published_on,source_url,evidence\nEXTRA,Weld,proceeding,notice,2026-11-01,https://example.org/x,Test only'],'test.csv'));
 const r=await route.POST(new NextRequest('http://localhost/api/land-intelligence/distress/import',{method:'POST',body:form}));assert.equal(r.status,200);assert.equal((await r.json()).canImport,false);
});
