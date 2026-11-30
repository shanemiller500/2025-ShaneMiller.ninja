// Test-only inputs never enter the application or provider sources.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function loader(){const cache=new Map();function load(file){const abs=path.resolve(file);if(cache.has(abs))return cache.get(abs);const exports={};cache.set(abs,exports);const req=n=>{if(!n.startsWith('.')&&!n.startsWith('@/'))return require(n);const p=n.startsWith('@/')?path.resolve(n.slice(2)):path.resolve(path.dirname(abs),n);return load(fs.existsSync(p+'.ts')?p+'.ts':p+'.tsx');};vm.runInNewContext(ts.transpileModule(fs.readFileSync(abs,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require:req,process:{env:{},cwd:()=>process.cwd()},URL,URLSearchParams,AbortSignal,Date,Intl,Map,Set,Math,Number,String,Array,Object,JSON,Promise,Error,Buffer,setTimeout,clearTimeout},{filename:abs});return exports;}return load;}
const load=loader(),invest=load('app/land-intelligence/investment.ts'),monitor=load('app/land-intelligence/distress-monitor.ts'),core=load('app/land-intelligence/distress.ts'),sources=load('app/land-intelligence/distress-sources.ts'),adapt=load('app/land-intelligence/distress-adapters.ts');
const plain=v=>JSON.parse(JSON.stringify(v));
const input={price:400000,downPct:20,ratePct:6,years:30,taxAnnual:4000,insuranceAnnual:1600,hoaMonthly:0,closingCostPct:3,monthlyRent:3000,vacancyPct:5,maintenancePct:8,managementPct:8,reservesPct:5};
test('acquisition budget keeps blank liabilities and repairs unknown rather than inventing a complete estimate',()=>{
 const result=invest.acquisitionBudget({...input,originalLoanAmount:999999,taxAmount:55000});
 assert.equal(result.subtotal,412000);assert.equal(result.cashSubtotal,92000);assert.equal(result.total,null);assert.equal(result.cashRequired,null);assert.equal(result.missing.length,4);
 const full=invest.acquisitionBudget({...input,dueDiligence:500,repairs:15000,buyerLiabilities:0,acquisitionReserve:5000});
 assert.equal(full.total,432500);assert.equal(full.cashRequired,112500);assert.equal(full.enteredExtras,20500);assert.equal(full.missing.length,0);
 const zero=invest.acquisitionBudget({...input,dueDiligence:0,repairs:0,buyerLiabilities:0,acquisitionReserve:0});assert.equal(zero.total,412000);
});
test('acquisition and sensitivity reject invalid costs and percentages without clamping them into credible numbers',()=>{
 for(const change of [{price:0},{price:Infinity},{price:NaN},{downPct:-1},{downPct:101},{closingCostPct:101},{closingCostPct:NaN},{repairs:-1},{buyerLiabilities:Infinity},{dueDiligence:NaN}])assert.equal(invest.acquisitionBudget({...input,...change}),null);
 for(const spread of [-1,100,Infinity,NaN])assert.equal(invest.priceScenarios(input,spread).length,0);
 assert.equal(invest.priceScenarios({...input,years:0},10).length,0);assert.equal(invest.priceScenarios({...input,repairs:-1},10).length,0);
});
test('price scenarios deterministically reuse ownership and rental arithmetic with explicit user variation',()=>{
 const result=invest.priceScenarios(input,10);assert.deepEqual(plain(result.map(v=>v.price)),[360000,400000,440000]);
 assert.equal(result[1].ownership.monthlyTotal,invest.ownershipCost(input).monthlyTotal);assert.equal(result[1].rental.cashFlow,invest.rentalAnalysis(input).cashFlow);
 assert.equal(result[1].acquisition.total,null);assert.ok(result[0].ownership.monthlyTotal<result[2].ownership.monthlyTotal);assert.ok(result[0].rental.cashFlow>result[2].rental.cashFlow);
 assert.deepEqual(plain(result),plain(invest.priceScenarios(input,10)));
});
test('an assessor or comparable valuation used as a purchase price remains an explicit assumption',()=>{
 const fromComp=invest.scenarioDefaults(null,{estimate:{value:750000},subject:{basis:'building',units:1800}},null);
 assert.equal(fromComp.price.value,750000);assert.equal(fromComp.price.assumption,true);assert.match(fromComp.price.source,/not an asking price/);
 const fromCounty=invest.scenarioDefaults({estimatedMarketValue:600000,valueLabels:{market:'County actual value'},sales:[]},null,null);
 assert.equal(fromCounty.price.assumption,true);assert.match(fromCounty.price.source,/County actual value/);
});
const now=new Date('2026-11-30T02:00:00Z'),source={...sources.distressSources({})[0],rights:'approved',rightsUrl:'https://example.org/permission',enabled:true,display:true,storage:true};
function observation(day,caseId){return adapt.normalizeDistressRow({case_id:caseId,county:'Boulder',kind:'proceeding',status:'notice',parcel_id:caseId,published_on:day,source_url:'https://example.org/test',evidence:'Test fixture only'},source,now.toISOString());}
const recent=observation('2026-11-23','TEST1'),old=observation('2026-11-22','TEST2'),rows=core.projectDistress([recent,old],now);
test('recent document filtering uses the inclusive Mountain-date window, not browser discovery time',()=>{
 const m=monitor.mergeDistressMonitor(monitor.emptyDistressMonitor(),[recent,old],[source],[recent,old],now);
 assert.equal(monitor.filterDistressTracking(rows,'new',m,now).length,2);
 assert.equal(monitor.filterDistressTracking(rows,'published',m,now).length,1);
 assert.equal(monitor.filterDistressTracking(rows,'published',m,now)[0].record.caseId,'TEST1');
 assert.equal(monitor.filterDistressTracking(rows,'confirmed',m,now).length,0);
 assert.equal(monitor.filterDistressTracking(rows,'proceeding',m,now).length,2);
 const closed=core.projectDistress([{...recent,status:'resolved'}],now);assert.equal(monitor.filterDistressTracking(closed,'proceeding',m,now).length,0);
});
test('bulk publications remain disabled for display, imports and collection even when flags are requested',()=>{
 const defs=sources.distressSources({NODE_ENV:'development'});assert.equal(defs.length,18);
 const flags=Object.fromEntries(defs.map(s=>[s.flag,'true'])),requested=sources.distressSources({NODE_ENV:'development',...flags});
 for(const id of ['clear-creek-tax','lake-tax','broomfield-tax','hud-reo']){const s=requested.find(s=>s.id===id);assert.ok(s&&!s.enabled&&!s.manual&&!s.automated&&!sources.canServeDistress(s));}
 assert.ok(sources.distressSources({NODE_ENV:'production',...flags}).every(s=>!s.enabled));
});
test('existing investment inspector renders assumption labels, unknown costs and accessible scenario table',()=>{
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),{InvestmentSection}=load('app/land-intelligence/MapInspection.tsx');
 const html=renderToStaticMarkup(React.createElement(InvestmentSection,{point:[-105,40],detail:null,comps:{estimate:{value:750000},subject:{basis:'building',units:1800}},market:{error:'Test-only offline market'},onMarketLoaded(){}}));
 for(const text of ['Acquisition budget and price scenarios','Unknown until entered','Full budget undetermined','Scenario purchase price','lower assumption','higher assumption'])assert.ok(html.includes(text),text);
 const ids=new Set([...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]));for(const m of html.matchAll(/aria-(?:controls|labelledby)="([^"]+)"/g))assert.ok(ids.has(m[1]),'All scenario tabs and panels have valid references');assert.equal([...html.matchAll(/role="tabpanel"/g)].length,3);assert.ok(html.includes('tabindex="-1"'));
 assert.ok(html.includes('aria-label="Hypothetical purchase price scenarios"'));assert.ok(html.includes('<th scope="col">'));assert.ok(html.includes('not a published asking price'));assert.ok(!html.includes('NaN'));
});
test('downloaded report preserves unknown costs and the user-assumed price variation',()=>{
 const {parcelReportHtml}=load('app/land-intelligence/export-parcel-report.ts');
 const polygon={type:'Polygon',coordinates:[[[-105,40],[-104.99,40],[-104.99,40.01],[-105,40.01],[-105,40]]]};
 const scenario={input:{...input,units:1,salePricePerUnit:400000,buildingSqft:2000,hardCostPerSqft:250,softCostPct:20,financingPct:6,saleCostPct:6,profitPct:15,priceSpreadPct:10},defaults:invest.scenarioDefaults(null,null,null),edited:true};
 const html=parcelReportHtml({parcelKey:'co:1',checkedAt:now.toISOString(),groups:[]},polygon,{name:'Test only',id:'TEST',locality:'Boulder, Colorado',sourceUrl:'https://example.org/test'},null,null,null,scenario);
 assert.ok(html.includes('unknown (not zero)'));assert.ok(html.includes('Full budget undetermined'));assert.ok(html.includes('Hypothetical price variation: 10%'));assert.ok(html.includes('$360,000'));assert.ok(html.includes('$440,000'));
 assert.ok(html.includes('not a published asking price'));assert.ok(html.includes('not an auction quote')||html.includes('not a complete auction quote'));
});


test('two actual GSA announcements preserve publication references, weak/missing associations and unknown current availability',()=>{
 const facts=load('app/land-intelligence/distress-gsa-reviewed.ts'),defs=sources.distressSources({NODE_ENV:'development'}),s=defs.find(s=>s.id==='gsa-reviewed-facts');
 assert.ok(s.enabled&&s.localOnly&&!s.manual&&!s.automated);assert.match(s.rightsUrl,/gsa.gov/);
 const normalized=adapt.normalizeDistressRows(facts.GSA_REVIEWED_FACTS,s,facts.GSA_FACTS_OBSERVED_AT);assert.equal(normalized.errors.length,0);assert.equal(normalized.records.length,2);
 const rows=core.projectDistress(normalized.records,now);assert.ok(rows.every(r=>r.state==='unverified'&&r.record.kind==='government'&&!r.record.auctionDate&&!r.record.currentVerifiedAt&&r.record.minimumBid===null&&r.record.askingPrice===null));
 const welton=normalized.records.find(r=>r.parcelId);assert.equal(welton.parcelId,'0234229008000');assert.equal(welton.noticeMatch,'reviewed_address');assert.match(welton.caseId,/Publication:/);
 assert.equal(normalized.records.filter(r=>!r.propertyId&&!r.location).length,1);assert.ok(!sources.canImportDistress(s));
 const production=sources.distressSources({NODE_ENV:'production',[s.flag]:'true'}).find(v=>v.id===s.id);assert.ok(!production.enabled);
});

