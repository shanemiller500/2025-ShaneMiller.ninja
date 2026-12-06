const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const exportsForFocus = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('app/land-intelligence/parcel-focus.ts','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText, {exports:exportsForFocus});
const {parcelFocusBounds,parcelFocusPadding} = exportsForFocus;
const plain = value => JSON.parse(JSON.stringify(value));
const polygon = {type:'Polygon',coordinates:[[[-105,40],[-104.99,40],[-104.99,40.01],[-105,40]]]};
test('parcel framing includes every polygon part and rejects invalid coordinates', () => {
  assert.deepEqual(plain(parcelFocusBounds(polygon)),[[-105,40],[-104.99,40.01]]);
  const multi={type:'MultiPolygon',coordinates:[polygon.coordinates,[[[-105.1,39.9],[-105.09,39.9],[-105.09,39.91],[-105.1,39.9]]]]};
  assert.deepEqual(plain(parcelFocusBounds(multi)),[[-105.1,39.9],[-104.99,40.01]]);
  for(const bad of [null,{type:'Polygon',coordinates:[]},{type:'Polygon',coordinates:[[[NaN,40]]]},{type:'Polygon',coordinates:[[[190,40]]]}])assert.equal(parcelFocusBounds(bad),null);
});
test('desktop, tablet and mobile framing leaves usable map space beside the reader', () => {
  for(const [width,height] of [[1440,900],[1024,768],[768,1024],[390,844],[375,667]]){
    const p=parcelFocusPadding(width,height);
    assert.ok(width-p.left-p.right>200,`map width at ${width}`);
    assert.ok(height-p.top-p.bottom>150,`map height at ${height}`);
    if(width>=768)assert.ok(p.right>=452);else assert.ok(p.bottom>height*.68);
  }
});
test('phone framing uses the measured controls and sheet, and always keeps a visible gap for the parcel', () => {
  // Folded controls (bottom 70px) and a half-height sheet (506px of 844): the parcel sits between them.
  assert.deepEqual(plain(parcelFocusPadding(390,844,{top:70,bottom:506})),{top:82,bottom:522,left:24,right:24});
  // A full-height sheet would leave no map: the sheet side gives way so 120px stays free.
  for(const [height,cover] of [[844,{top:70,bottom:768}],[667,{top:70,bottom:600}],[667,{top:400,bottom:400}]]){
    const p=parcelFocusPadding(390,height,cover);
    assert.ok(height-p.top-p.bottom>=120,`gap at ${height} with ${JSON.stringify(cover)}`);
    assert.ok(p.top>=16&&p.bottom>=16);
  }
  // Desktop ignores the phone measurements.
  assert.deepEqual(plain(parcelFocusPadding(1440,900,{top:500,bottom:500})),plain(parcelFocusPadding(1440,900)));
});
test('only a zoom the person makes closes the inspector, so a search result found mid-flight stays open', () => {
  const source=fs.readFileSync('app/land-intelligence/LandApp.tsx','utf8');
  assert.match(source,/if \(!event\.originalEvent && !event\.userZoom\) return;/);
  assert.match(source,/map\?\.zoomOut\(\{\}, \{ userZoom: true \}\)/);
  assert.match(source,/map\?\.zoomIn\(\{\}, \{ userZoom: true \}\)/);
});
test('focused reader renders the complete eight-section journey with a labelled region and explicit map exit', () => {
  const path=require('node:path'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
  const cache=new Map();function load(file){const abs=path.resolve(file);if(cache.has(abs))return cache.get(abs);const exports={};cache.set(abs,exports);const req=n=>{if(!n.startsWith('.')&&!n.startsWith('@/'))return require(n);const p=n.startsWith('@/')?path.resolve(n.slice(2)):path.resolve(path.dirname(abs),n);return load(fs.existsSync(p+'.ts')?p+'.ts':p+'.tsx');};vm.runInNewContext(ts.transpileModule(fs.readFileSync(abs,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require:req,process:{env:{},cwd:()=>process.cwd()},URL,URLSearchParams,AbortSignal,Date,Intl,Map,Set,Math,Number,String,Array,Object,JSON,Promise,Error,Buffer,setTimeout,clearTimeout},{filename:abs});return exports;}
  const {MapInspection}=load('app/land-intelligence/MapInspection.tsx');
  const properties={parcelKey:'TEST:1',propertyId:'TEST:1',id:'0001',address:'Test-only parcel',state:'Colorado',county:'Adams',landUse:'Residential',acres:10,source:'Fixture',sourceUrl:'https://example.org',recordUrl:'',received:'2026-11-29'};
  const noop=()=>{};
  const html=renderToStaticMarkup(React.createElement(MapInspection,{inspection:{kind:'parcel',point:[-105,40],properties},loading:false,components:null,error:'',propertyDetail:null,propertyLoading:true,propertyError:'',parcelInspection:null,parcelGeometry:polygon,parcelInspectionLoading:false,parcelInspectionError:'',visibleFindingGroups:{},selectedFindingId:null,onToggleFindingGroup:noop,onSetFindingGroupsVisible:noop,onSelectFinding:noop,onClose:noop,onBackToSelected:noop,onInspectOther:noop}));
  assert.match(html,/role="region"/);assert.doesNotMatch(html,/aria-modal="true"/);assert.match(html,/aria-labelledby="li-property-reader-title"/);assert.match(html,/Close property details and return to map/);
  assert.match(html,/Pan and zoom freely/);assert.match(html,/10 acres/);assert.match(html,/Test-only parcel/);
  for(const id of ['overview','ownership','sales','listings','comparables','market','engineering','feasibility'])assert.ok(html.includes(`id="li-section-${id}"`),id);
  assert.doesNotMatch(html,/Minimize feature details/);assert.match(html,/Back to selected property/);
  // Phone sheet: a property opens full screen with a resize handle (hidden from 768px up).
  assert.match(html,/data-sheet="full"/);assert.match(html,/aria-label="Resize property details \(now full screen\)"/);assert.match(html,/li-sheet-handle md:hidden/);
  // The back bar appears only when the map offers a way back (a second property or a comparable was opened).
  const first=renderToStaticMarkup(React.createElement(MapInspection,{inspection:{kind:'parcel',point:[-105,40],properties},loading:false,components:null,error:'',propertyDetail:null,propertyLoading:true,propertyError:'',parcelInspection:null,parcelGeometry:polygon,parcelInspectionLoading:false,parcelInspectionError:'',visibleFindingGroups:{},selectedFindingId:null,onToggleFindingGroup:noop,onSetFindingGroupsVisible:noop,onSelectFinding:noop,onClose:noop,onInspectOther:noop}));
  assert.doesNotMatch(first,/Back to selected property/);assert.doesNotMatch(first,/li-comparable-navigation/);
  const app=fs.readFileSync('app/land-intelligence/LandApp.tsx','utf8');
  assert.match(app,/onBackToSelected=\{backAvailable \? backToSelected : undefined\}/);
  assert.match(app,/const backAvailable = !!comparablePreview \|\| \(inspection\?\.kind === "parcel" && !!focusOrigin\.current && focusOrigin\.current\.inspection\.properties\.parcelKey !== inspection\.properties\.parcelKey\)/);
  const soil=renderToStaticMarkup(React.createElement(MapInspection,{inspection:{kind:'soil',point:[-105,40],properties:{muname:'Test loam'}},loading:false,components:[],error:'',propertyDetail:null,propertyLoading:false,propertyError:'',parcelInspection:null,parcelGeometry:null,parcelInspectionLoading:false,parcelInspectionError:'',visibleFindingGroups:{},selectedFindingId:null,onToggleFindingGroup:noop,onSetFindingGroupsVisible:noop,onSelectFinding:noop,onClose:noop,onInspectOther:noop}));
  assert.match(soil,/aria-label="Minimize feature details"/);assert.match(soil,/data-sheet="half"/);assert.doesNotMatch(soil,/Back to selected property/);
});
