const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const exportsForFocus = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('app/land-intelligence/parcel-focus.ts','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText, {exports:exportsForFocus});
const {parcelFocusBounds,parcelFocusPadding,lockParcelNavigation} = exportsForFocus;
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
test('focus locks zoom while leaving drag-pan enabled and restores prior controls', () => {
  const names=['scrollZoom','boxZoom','dragRotate','dragPan','keyboard','doubleClickZoom','touchZoomRotate','touchPitch'];
  const map=Object.fromEntries(names.map((name,i)=>[name,{enabled:name==='dragPan'||i%3!==0,isEnabled(){return this.enabled},enable(){this.enabled=true},disable(){this.enabled=false}}]));
  const before=names.map(n=>map[n].isEnabled());
  const restore=lockParcelNavigation(map);
  assert.ok(names.filter(n=>n!=='dragPan').every(n=>!map[n].isEnabled()));assert.equal(map.dragPan.isEnabled(),before[names.indexOf('dragPan')]);
  restore();assert.deepEqual(names.map(n=>map[n].isEnabled()),before);
  const restoreAgain=lockParcelNavigation(map);restoreAgain();assert.deepEqual(names.map(n=>map[n].isEnabled()),before);
});

test('focused reader renders the complete eight-section journey with a labelled region and explicit map exit', () => {
  const path=require('node:path'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
  const cache=new Map();function load(file){const abs=path.resolve(file);if(cache.has(abs))return cache.get(abs);const exports={};cache.set(abs,exports);const req=n=>{if(!n.startsWith('.')&&!n.startsWith('@/'))return require(n);const p=n.startsWith('@/')?path.resolve(n.slice(2)):path.resolve(path.dirname(abs),n);return load(fs.existsSync(p+'.ts')?p+'.ts':p+'.tsx');};vm.runInNewContext(ts.transpileModule(fs.readFileSync(abs,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require:req,process:{env:{},cwd:()=>process.cwd()},URL,URLSearchParams,AbortSignal,Date,Intl,Map,Set,Math,Number,String,Array,Object,JSON,Promise,Error,Buffer,setTimeout,clearTimeout},{filename:abs});return exports;}
  const {MapInspection}=load('app/land-intelligence/MapInspection.tsx');
  const properties={parcelKey:'TEST:1',propertyId:'TEST:1',id:'0001',address:'Test-only parcel',state:'Colorado',county:'Adams',landUse:'Residential',acres:10,source:'Fixture',sourceUrl:'https://example.org',recordUrl:'',received:'2026-11-29'};
  const noop=()=>{};
  const html=renderToStaticMarkup(React.createElement(MapInspection,{inspection:{kind:'parcel',point:[-105,40],properties},loading:false,components:null,error:'',propertyDetail:null,propertyLoading:true,propertyError:'',parcelInspection:null,parcelGeometry:polygon,parcelInspectionLoading:false,parcelInspectionError:'',visibleFindingGroups:{},selectedFindingId:null,onToggleFindingGroup:noop,onSetFindingGroupsVisible:noop,onSelectFinding:noop,onClose:noop,onBackToSelected:noop,onInspectOther:noop}));
  assert.match(html,/role="region"/);assert.doesNotMatch(html,/aria-modal="true"/);assert.match(html,/aria-labelledby="li-property-reader-title"/);assert.match(html,/Close property details and return to map/);
  assert.match(html,/Close property focus to zoom freely/);assert.match(html,/10 acres/);assert.match(html,/Test-only parcel/);
  for(const id of ['overview','ownership','sales','listings','comparables','market','engineering','feasibility'])assert.ok(html.includes(`id="li-section-${id}"`),id);
  assert.doesNotMatch(html,/Minimize feature details/);assert.match(html,/Back to selected property/);
});
