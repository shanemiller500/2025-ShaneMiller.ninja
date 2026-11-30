const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const cache=new Map();function load(file){const abs=path.resolve(file);if(cache.has(abs))return cache.get(abs);const exports={};cache.set(abs,exports);const req=n=>{if(!n.startsWith('.')&&!n.startsWith('@/'))return require(n);const p=n.startsWith('@/')?path.resolve(n.slice(2)):path.resolve(path.dirname(abs),n);return load(fs.existsSync(p+'.ts')?p+'.ts':p+'.tsx');};vm.runInNewContext(ts.transpileModule(fs.readFileSync(abs,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require:req,process:{env:{},cwd:()=>process.cwd()},URL,URLSearchParams,AbortSignal,Date,Intl,Map,Set,Math,Number,String,Array,Object,JSON,Promise,Error,Buffer,setTimeout,clearTimeout},{filename:abs});return exports;}
const maps=load('app/land-intelligence/comparable-map.ts');
// Test-only observations never enter application data.
const comp={folio:'00123',account:'R0001',date:'2026-07-02',price:888000,reception:'000456',deedType:'WD',siteAddress:'Test-only sale',city:'Erie',neighborhood:'01',subdivision:'Fixture',type:'House',basis:'building',units:2580,landSqft:7000,yearBuilt:1999,effectiveYear:1999,bedrooms:3,quality:'Good',point:[-105,40],changedAfterSale:false,perUnit:344.186,distanceMiles:.33,monthsAgo:4,sizeRatio:1,score:0,outlier:false};
const result={subject:{folio:'subject',type:'House',basis:'building',units:2319,yearBuilt:1999,neighborhood:'01',point:[-105.01,40]},asOf:'2026-10-25',tier:{id:1,radiusMiles:1,months:24,sizeBand:.3},locationMethod:'distance',comps:[comp,{...comp,folio:'00456',account:'R0002',siteAddress:'Unlocated record',point:null,outlier:true}],used:1,candidates:2,stats:null,estimate:null,confidence:'insufficient',reasons:['Fewer than three comparable sales']};
test('numbered map markers share stable list identities and never invent missing locations',()=>{
 const geo=maps.comparableMapFeatures(result);assert.equal(geo.features.length,2);assert.equal(geo.features[0].properties.kind,'subject');
 const point=geo.features[1];assert.equal(point.properties.compId,maps.comparableMapId(comp));assert.equal(point.properties.number,1);assert.equal(point.properties.address,'Test-only sale, Erie');assert.equal(point.properties.price,888000);assert.deepEqual(JSON.parse(JSON.stringify(point.geometry.coordinates)),[-105,40]);
 assert.equal(maps.comparableMapFeatures(null).features.length,0);
 for(const p of [null,[NaN,40],[-105,Infinity],[200,40]])assert.equal(maps.comparableMapTarget({...comp,point:p}).point,null);
 assert.notEqual(maps.comparableMapId(comp),maps.comparableMapId({...comp,folio:'000123'}));
});
test('outliers stay explicit and use the same marker number as their position in the list',()=>{
 const geo=maps.comparableMapFeatures({...result,comps:[comp,{...comp,folio:'456',point:[-105.02,40],outlier:true}]});
 assert.equal(geo.features[2].properties.number,2);assert.equal(geo.features[2].properties.kind,'outlier');assert.match(geo.features[2].properties.label,/outlier, not used/);
});
test('comparable list exposes selected state, keyboard buttons and honest missing-location states',()=>{
 const {ComparablesSection}=load('app/land-intelligence/MapInspection.tsx');const html=renderToStaticMarkup(React.createElement(ComparablesSection,{parcelKey:'co:test',data:{status:'ready',result,source:{windowStart:'2021-10-25',asOf:'2026-10-25'}},onLoaded:()=>{},detail:null,selectedId:maps.comparableMapId(comp),onSelect:()=>{}}));
 assert.match(html,/aria-pressed="true"/);assert.match(html,/Map location unavailable in this source/);assert.match(html,/disabled=""/);assert.match(html,/Numbers match the map markers/);assert.match(html,/Outlier - not used/);assert.match(html,/\$888,000/);
});
