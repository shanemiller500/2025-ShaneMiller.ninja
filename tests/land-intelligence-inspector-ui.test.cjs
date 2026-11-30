const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const cache=new Map();function load(file){const abs=path.resolve(file);if(cache.has(abs))return cache.get(abs);const exports={};cache.set(abs,exports);const req=n=>{if(!n.startsWith('.')&&!n.startsWith('@/'))return require(n);const p=n.startsWith('@/')?path.resolve(n.slice(2)):path.resolve(path.dirname(abs),n);return load(fs.existsSync(p+'.ts')?p+'.ts':p+'.tsx');};vm.runInNewContext(ts.transpileModule(fs.readFileSync(abs,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require:req,process:{env:{},cwd:()=>process.cwd()},URL,URLSearchParams,AbortSignal,Date,Intl,Map,Set,Math,Number,String,Array,Object,JSON,Promise,Error,Buffer,setTimeout,clearTimeout},{filename:abs});return exports;}
const display=load('app/land-intelligence/inspection-display.ts');
test('display formatting uses US grouping, preserves cents and handles missing/nonfinite values',()=>{
 assert.equal(display.displayMoney(705628.129999),'$705,628.13');assert.equal(display.displayMoney(0),'$0');assert.equal(display.displayMoney(-1234.5),'-$1,234.50');
 assert.equal(display.displayNumber(24606),'24,606');assert.equal(display.displayNumber(.749),'0.749');
 for(const value of [null,undefined,NaN,Infinity]){assert.equal(display.displayMoney(value),'Not in this feed');assert.equal(display.displayNumber(value),'Not reported');}
});
test('tab alignment scrolls only the containing reader and clamps the top offset',()=>{
 let moved;const reader={scrollTop:900,getBoundingClientRect:()=>({top:100}),scrollTo:options=>{moved=options}};
 const target={closest:selector=>{assert.equal(selector,'.li-inspection-scroll');return reader},getBoundingClientRect:()=>({top:-300})};
 display.scrollReaderTo(target);assert.equal(moved.top,492);assert.equal(moved.behavior,'auto');
 reader.scrollTop=0;display.scrollReaderTo(target);assert.equal(moved.top,0);
 assert.doesNotThrow(()=>display.scrollReaderTo(null));assert.doesNotThrow(()=>display.scrollReaderTo({closest:()=>null}));
});
test('calculations initially have an accessible toggle but do not mount forms or run lazy children',()=>{
 const {CalculationDisclosure}=load('app/land-intelligence/MapInspection.tsx');let mounts=0;
 const html=renderToStaticMarkup(React.createElement(CalculationDisclosure,{title:'Scenario calculators',children:()=>{mounts++;return React.createElement('input',{type:'number'})}}));
 assert.equal(mounts,0);assert.match(html,/aria-expanded="false"/);assert.match(html,/hidden=""/);assert.match(html,/Scenario calculators/);assert.doesNotMatch(html,/<input/);
 const id=html.match(/aria-controls="([^"]+)"/)[1];assert.ok(html.includes(`id="${id}"`));
});
test('assessor tabs have icons, associated panels and one keyboard tab stop; IDs keep leading zeros',()=>{
 const {BoulderAccountCard}=load('app/land-intelligence/MapInspection.tsx');
 const account={accountNo:'R0001493',owners:['Test-only owner'],sales:[],buildings:[],permits:[],landUses:['Residential'],siteAddress:'Fixture address',city:'Boulder',taxArea:'000010',millLevy:89.2,land:[{gisAcres:.749}]};
 const html=renderToStaticMarkup(React.createElement(BoulderAccountCard,{account}));
 assert.equal((html.match(/role="tab"/g)||[]).length,5);assert.equal((html.match(/role="tabpanel"/g)||[]).length,5);assert.equal((html.match(/aria-selected="true"/g)||[]).length,1);
 for(const match of html.matchAll(/aria-controls="([^"]+)"/g))assert.ok(html.includes(`id="${match[1]}"`));
 assert.match(html,/000010/);assert.match(html,/R0001493/);assert.match(html,/0.749 acres/);assert.match(html,/li-record-tabs/);assert.ok((html.match(/<svg/g)||[]).length>=5);
});
test('listing cards identify provider-owned images and external links without a third-party logo API',()=>{
 const {PropertySourceLink}=load('app/land-intelligence/PropertySourceLink.tsx');
 for(const [domain,name] of [['www.zillow.com','Zillow'],['www.realtor.com','Realtor.com'],['www.redfin.com','Redfin'],['www.hudhomestore.gov','HUD Home Store']]){
  const html=renderToStaticMarkup(React.createElement(PropertySourceLink,{url:`https://${domain}/`,label:name+': search homes'}));
  assert.ok(html.includes(name));assert.match(html,/Opens in a new tab/);assert.match(html,/rel="noopener noreferrer nofollow"/);assert.match(html,/<img/);assert.doesNotMatch(html,/google.*favicon|clearbit|logo\.dev/);
 }
 const county=renderToStaticMarkup(React.createElement(PropertySourceLink,{url:'https://bouldercounty.gov/example',label:'Public trustee'}));assert.match(county,/Official county source/);assert.doesNotMatch(county,/<img/);
});
