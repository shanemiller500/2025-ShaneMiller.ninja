// Run against an existing local app and an installed or explicitly supplied authorized CDP browser.
// No server is started/stopped, no sources are activated, and no test records enter the application.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const artifacts = process.env.LAND_BROWSER_ARTIFACTS || "docs/land-intelligence/community-safety-s1-artifacts";
mkdirSync(artifacts,{recursive:true});
const base = process.env.LAND_BROWSER_URL || "http://localhost:3000";
const startedAt = new Date().toISOString();
const parcelState=process.env.LAND_BROWSER_PARCEL_STATE||"Colorado";
const parcelTarget=parcelState==="Utah"?[-111.89,40.76]:[-105.283,40.019];
const registryPrefix=parcelState==="Utah"?"https://bci.utah.gov/":"https://apps.colorado.gov/";
const reviewUrl = base + "/land-intelligence?communitySafetyReview=" + encodeURIComponent(startedAt);
const profile = mkdtempSync(join(tmpdir(), "land-distress-check-"));
const attached = process.env.LAND_BROWSER_CDP_URL;
const graphics = process.env.LAND_BROWSER_GRAPHICS === "software" ? ["--use-angle=swiftshader", "--in-process-gpu", "--no-sandbox", "--disable-gpu-shader-disk-cache"] : [];
const browser = attached ? null : spawn(process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  ["--headless=new", "--disable-gpu", ...graphics, "--no-first-run", "--no-default-browser-check",
    "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--user-data-dir=" + profile, "--window-size=1440,1000", "about:blank"],
  { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
let socket, debugBase, targetId, exited = false;
const pending = new Map(), delay = ms => new Promise(resolve => setTimeout(resolve, ms));
browser?.stderr.on("data", d => { if (process.env.CDP_DEBUG) process.stderr.write(d); });
browser?.on("error", error => { exited = true; for (const resolve of pending.values()) resolve({ error: { message: error.message } }); pending.clear(); });
browser?.on("exit", (code, signal) => {
  exited = true;
  for (const resolve of pending.values()) resolve({ error: { message: "Browser exited before verification: " + code + " " + signal } });
  pending.clear();
});
try {
  if (attached) {
    const endpoint = new URL(attached);
    assert.ok(["http:", "https:"].includes(endpoint.protocol) && !endpoint.username && !endpoint.password, "Use an authorized HTTP CDP endpoint without embedded credentials");
    debugBase = endpoint.origin;
    const versionResponse = await fetch(debugBase + "/json/version",{signal:AbortSignal.timeout(10000)});
    const version = await versionResponse.json().catch(()=>null);
    assert.ok(version?.webSocketDebuggerUrl,"Expected a browser debugging endpoint exposing /json/version. LAND_BROWSER_URL is the application URL.");
  } else {
    const portFile = join(profile, "DevToolsActivePort");
    for (let n = 0; !existsSync(portFile) && !exited && n < 100; n++) await delay(100);
    assert.ok(existsSync(portFile) && !exited, "Browser must start in this authorized execution environment");
    debugBase = "http://127.0.0.1:" + readFileSync(portFile, "utf8").split("\n")[0];
  }
  // Create our own tab; never inspect or close another tab in an attached browser.
  const target = await (await fetch(debugBase + "/json/new?about:blank", { method: "PUT", signal: AbortSignal.timeout(10000) })).json();
  targetId = target.id;
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Browser CDP connection timed out")), 10000);
    socket.onopen = () => { clearTimeout(timer); resolve(); };
    socket.onerror = error => { clearTimeout(timer); reject(error); };
  });
  let id = 0, touch = false;
  const exceptions = [];
  let municipalRequests=0;
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id) { pending.get(message.id)?.(message); pending.delete(message.id); }
    if (message.method === "Network.requestWillBeSent" && message.params.request.url.includes("/community-safety/crime?")) municipalRequests++;
    if (message.method === "Runtime.exceptionThrown") exceptions.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
  };
  const send = async (method, params = {}) => {
    if (exited) throw Error("Browser exited; desktop/mobile verification unavailable");
    const result = await new Promise((resolve, reject) => {
      const requestId = ++id, timer = setTimeout(() => { pending.delete(requestId); reject(Error("CDP timed out: " + method)); }, 45000);
      pending.set(requestId, message => { clearTimeout(timer); resolve(message); });
      socket.send(JSON.stringify({ id: requestId, method, params }));
    });
    if (result.error) throw Error(JSON.stringify(result.error));
    return result.result;
  };
  const evaluate = async expression => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  const wait = async expression => {
    for (let n = 0; n < 200; n++) { if (await evaluate(expression)) return; await delay(200); }
    throw Error("UI wait failed: " + expression + "; " + await evaluate("document.body.innerText.slice(-2500)"));
  };
  const click = async selector => {
    const point = await evaluate("(()=>{const e=document.querySelector(" + JSON.stringify(selector) + ");if(!e)throw Error('Missing control');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()");
    if (touch) {
      await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
      await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 });
    await delay(200);
  };
  const setSearch = async value => {
    await evaluate("(()=>{const e=document.querySelector('.li-distress-panel input[type=search]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e," + JSON.stringify(value) + ");e.dispatchEvent(new Event('input',{bubbles:true}))})()");
    await delay(250);
  };
  const action = async text => {
    await evaluate("Array.from(document.querySelectorAll('.li-distress-actions button')).find(e=>e.textContent.includes(" + JSON.stringify(text) + ")).click()");
    await delay(200);
  };

  await send("Page.enable"); await send("Runtime.enable"); await send("Performance.enable"); await send("Network.enable");
  const mapExpression = "(()=>{const root=document.querySelector('.li-app');let fiber=root?.[Object.keys(root).find(k=>k.startsWith('__reactFiber'))];while(fiber){if(fiber.type?.name==='LandApp'){let hook=fiber.memoizedState;while(hook){const value=hook.memoizedState;if(value&&typeof value.getZoom==='function'&&typeof value.jumpTo==='function')return value;hook=hook.next;}}fiber=fiber.return;}throw Error('Map instance unavailable')})()";
  const downloads=resolve(artifacts,'downloads');mkdirSync(downloads,{recursive:true});
  await send('Browser.setDownloadBehavior',{behavior:'deny',downloadPath:downloads});
  let printableFile=null;
  const checks=[];
  for (const [name,width,height,mobile] of [["desktop",1440,1000,false],["tablet",820,1180,true],["mobile",390,844,true]]) {
    touch=mobile;
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile});
    await send("Emulation.setTouchEmulationEnabled",{enabled:mobile});
    await send("Page.navigate",{url:reviewUrl});
    await wait("!!document.querySelector(\".li-app\")");
    await evaluate('Array.from(document.querySelectorAll("button")).find(e=>e.textContent.trim()==="Continue to the map")?.click()');
    await click('[aria-label="Map filters and key"]');
    await click('.li-community-safety > summary');
    assert.equal(await evaluate('document.querySelector(".li-community-safety").open'),true);
    const labels=await evaluate('document.querySelector(".li-community-safety").innerText');
    for (const label of ['Police stations','Fire and EMS stations','Ambulance facilities','Hospitals','Traffic accident history','Official Sex Offender Registry']) assert.ok(labels.includes(label),label);
    await click('.li-community-safety input[type=checkbox]');
    await delay(1500);
    const state=await evaluate("(()=>{const e=document.querySelector(\".li-community-safety\"); const controls=Array.from(e.querySelectorAll(\"input,select,button\"));return {policeOn:controls[0].checked,overflow:document.documentElement.scrollWidth>innerWidth,years:Array.from(e.querySelector('[aria-label=\"FARS published year\"]').options).map(o=>o.value),unsupportedPeriods:Array.from(e.querySelector('[aria-label=\"Community Safety historical period\"]').options).filter(o=>o.disabled).map(o=>o.value),canvas:!!document.querySelector(\"canvas.maplibregl-canvas\")}})()");
    assert.ok(state.policeOn && state.canvas);assert.equal(state.overflow,false);assert.deepEqual(state.years,['2023','2024']);assert.deepEqual(state.unsupportedPeriods,['30d','90d','12m','5y']);
    await evaluate("window.__safetyTestMap="+mapExpression+";true");
    await wait("window.__safetyTestMap.isStyleLoaded()");
    console.log('Browser parcel checks:',name);
    await evaluate("window.__safetyTestMap.jumpTo({center:"+JSON.stringify(parcelTarget)+",zoom:17});true");

    await wait("window.__safetyTestMap.querySourceFeatures('land-parcels-source').length>0");
    const parcelTargets=await evaluate("(()=>{const m=window.__safetyTestMap;return Array.from(new Map(m.querySourceFeatures('land-parcels-source').map(f=>[f.properties.parcelKey,f])).values()).filter(f=>f.properties?.parcelKey&&f.geometry.type==='Polygon').slice(0,2).map(f=>{const ring=f.geometry.coordinates[0];const points=ring.slice(0,-1);return {key:f.properties.parcelKey,center:points.reduce((a,p)=>[a[0]+p[0]/points.length,a[1]+p[1]/points.length],[0,0])}})})()");
    assert.equal(parcelTargets.length,2,'Two actual provider parcels required');
    const selectParcel=async target=>{
      await evaluate('window.__safetyTestMap.jumpTo({center:'+JSON.stringify(target.center)+',zoom:17,padding:{top:0,bottom:0,left:0,right:0}});window.__safetyTestMap.panBy([innerWidth/2-(innerWidth>=768?340:innerWidth-30),innerHeight/2-130],{duration:0});true');await delay(1000);
      const p=await evaluate('(()=>{const m=window.__safetyTestMap,r=m.getCanvas().getBoundingClientRect(),p=m.project('+JSON.stringify(target.center)+');return{x:r.x+p.x,y:r.y+p.y}})()');
      if(touch){await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
      else for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,...p,button:'left',clickCount:1});
      await wait("!!document.querySelector('.li-property-reader')");await wait("window.__safetyTestMap.getSource('land-parcels-selected-source')._data.geojson.features[0]?.properties.parcelKey==="+JSON.stringify(target.key));await delay(800);
    };
    await click('[aria-label="Map filters and key"]');
    await selectParcel(parcelTargets[0]);
    assert.ok(await evaluate("window.__safetyTestMap.scrollZoom.isEnabled()&&window.__safetyTestMap.dragPan.isEnabled()&&window.__safetyTestMap.touchZoomRotate.isEnabled()"));
    const centerBefore=await evaluate("window.__safetyTestMap.getCenter().toArray()");
    const gesture={x:width>=768?340:width-25,y:85};
    if(touch){
      await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[gesture]});
      for(let step=1;step<=6;step++){await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:gesture.x-step*5,y:gesture.y+step*3}]});await delay(30);}
      await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }else{
      await send('Input.dispatchMouseEvent',{type:'mouseMoved',...gesture});
      await send('Input.dispatchMouseEvent',{type:'mousePressed',...gesture,button:'left',clickCount:1});
      for(let step=1;step<=6;step++){await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:gesture.x-step*5,y:gesture.y+step*3,button:'left',buttons:1});await delay(30);}
      await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:gesture.x-30,y:gesture.y+18,button:'left',clickCount:1});
    }
    await delay(1200);
    const centerAfter=await evaluate("window.__safetyTestMap.getCenter().toArray()");assert.notDeepEqual(centerAfter,centerBefore);assert.ok(await evaluate("!!document.querySelector('.li-property-reader')"));
    await click('[data-testid="open-parcel-safety"]');
    assert.ok(await evaluate("document.querySelector('.li-parcel-community-safety a').href.startsWith("+JSON.stringify(registryPrefix)+")"));
    await wait("!!document.querySelector('.li-parcel-community-safety [data-testid=safety-snapshot]')");
    const inspectorShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});writeFileSync(join(artifacts,name+'-inspector.png'),Buffer.from(inspectorShot.data,'base64'));
    await evaluate("(()=>{const root=document.querySelector('.li-parcel-community-safety [data-testid=safety-snapshot]');root.scrollIntoView({block:'start'});const detail=root.querySelector('details');if(detail)detail.open=true;return true})()");
    const loadedShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});writeFileSync(join(artifacts,name+'-safety-data.png'),Buffer.from(loadedShot.data,'base64'));
    if(name==='desktop'){
      await wait("!!document.querySelector('.li-inspection-download')&&!document.querySelector('.li-inspection-download').disabled");
      const existing=new Set(readdirSync(downloads));
      await evaluate("(()=>{const original=URL.createObjectURL.bind(URL);URL.createObjectURL=blob=>{window.__safetyReportBlob=blob;return original(blob)};return true})()");
      await click('.li-inspection-download');
      await wait("window.__safetyReportBlob instanceof Blob");
      const html=await evaluate('window.__safetyReportBlob.text()');printableFile=resolve(artifacts,'desktop-parcel-report.html');writeFileSync(printableFile,html);assert.ok(html.includes('9. Community Safety'));assert.ok(html.includes('USFA historical fire statistics'));assert.ok(html.includes('No personal registry records'));state.parcelReportBlobGenerated=true;
    }
    await selectParcel(parcelTargets[1]);
    console.log('Browser zoom controls:',name);
    const zoomBefore=await evaluate('window.__safetyTestMap.getZoom()');
    await click('[aria-label="Zoom in"]');await delay(450);
    assert.ok(await evaluate('window.__safetyTestMap.getZoom()')>zoomBefore,'Zoom control works during selection');
    for(let n=0;n<8&&await evaluate("!!document.querySelector('.li-property-reader')");n++){await click('[aria-label="Zoom out"]');await delay(400);}
    await wait("!document.querySelector('.li-property-reader')");
    assert.equal(await evaluate("window.__safetyTestMap.getSource('land-parcels-selected-source')._data.geojson.features.length"),0);
    await delay(1000);assert.equal(await evaluate("!!document.querySelector('.li-property-reader')"),false);
    state.parcelJurisdiction=parcelState;state.parcelNavigation=true;state.zoomOutDeselected=true;state.selectedTwoDistinctParcels=parcelTargets[0].key!==parcelTargets[1].key;assert.ok(state.selectedTwoDistinctParcels);assert.equal(await evaluate("window.__safetyTestMap.getLayoutProperty('safety-police-points','visibility')"),"visible");
    await click('[aria-label="Map filters and key"]');
    await evaluate("(()=>{const e=document.querySelector('.li-community-safety');e.open=true;const label=Array.from(e.querySelectorAll('label')).find(n=>n.textContent.includes('Seattle reported crime'));label.querySelector('input').click();window.__safetyTestMap.jumpTo({center:[-122.335,47.61],zoom:12})})()");
    await wait("window.__safetyTestMap.getSource('safety-crime-source')?._data?.geojson?.features?.length>0");
    const beforePans=municipalRequests;
    for(let step=0;step<3;step++){await evaluate("window.__safetyTestMap.panBy([5,0],{duration:0});true");await delay(550);}
    assert.equal(municipalRequests,beforePans,'Panning within Seattle reuses cached municipal polygons');state.repeatPanRequests=municipalRequests-beforePans;
    state.crimeNeighborhoods=await evaluate("window.__safetyTestMap.getSource('safety-crime-source')._data.geojson.features.length");
    // Expand a real provider cluster using the rendered MapLibre feature and pointer input.
    await click('[aria-label="Map filters and key"]');
    await evaluate("window.__safetyTestMap.jumpTo({center:"+JSON.stringify([-122.335,47.61])+",zoom:10,padding:{top:0,bottom:0,left:0,right:0}});true");
    await wait("window.__safetyTestMap.queryRenderedFeatures({layers:['safety-police-clusters']}).length>0");
    if(mobile){await evaluate("(()=>{const m=window.__safetyTestMap,f=m.queryRenderedFeatures({layers:['safety-police-clusters']})[0],p=m.project(f.geometry.coordinates);m.panBy([p.x-(innerWidth-35),p.y-350],{duration:0});return true})()");await delay(1200);}
    await delay(2500);await wait("window.__safetyTestMap.isSourceLoaded('safety-police-source')");
    const clusterPoint=await evaluate("(()=>{const m=window.__safetyTestMap,r=m.getCanvas().getBoundingClientRect();const fs=m.queryRenderedFeatures({layers:['safety-police-clusters']});const choices=fs.map(f=>m.project(f.geometry.coordinates)).filter(p=>p.x>330&&p.y>250&&p.x<innerWidth-15&&p.y<innerHeight-15);const p=choices[0];return p?{x:r.x+p.x,y:r.y+p.y}:null})()");
    if(clusterPoint){const z=await evaluate('window.__safetyTestMap.getZoom()');if(touch){await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[clusterPoint]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}else for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,...clusterPoint,button:'left',clickCount:1});await delay(900);assert.ok(await evaluate('window.__safetyTestMap.getZoom()')>z);state.facilityClusterExpanded=true;}else{throw Error('No accessible real facility cluster in '+name);}
    await evaluate("window.__safetyTestMap.jumpTo({center:[-122.335,47.61],zoom:12,padding:{top:0,bottom:0,left:0,right:0}});true");
    await wait("window.__safetyTestMap.getSource('safety-crime-source')._data.geojson.features.length>0");
    await send('Network.enable');await send('Network.setBlockedURLs',{urls:['*api/land-intelligence/community-safety/crime*']});
    await click('[aria-label="Map filters and key"]');
    await evaluate("(()=>{const e=document.querySelector('.li-community-safety');e.open=true;const s=e.querySelector('[aria-label=\"Municipal crime year\"]');s.value='2024';s.dispatchEvent(new Event('change',{bubbles:true}));return true})()");
    await wait("window.__safetyTestMap.getSource('safety-crime-source')._data.geojson.features.length===0");
    await delay(1200);
    await send('Network.setBlockedURLs',{urls:[]});
    await evaluate("window.__safetyTestMap.panBy([-10,0],{duration:0});true");
    await wait("window.__safetyTestMap.getSource('safety-crime-source')._data.geojson.features.length>0");
    await click('[aria-label="Map filters and key"]');
    state.providerFailureRecovered=true;console.log('Browser interaction checks passed:',name);
    const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});writeFileSync(join(artifacts,name+'.png'),Buffer.from(shot.data,'base64'));
    if(name==='desktop'&&printableFile){
      await send('Page.navigate',{url:pathToFileURL(printableFile).href});await wait("document.body.innerText.includes('9. Community Safety')");
      await send('Emulation.setEmulatedMedia',{media:'print'});
      const pdf=await send('Page.printToPDF',{printBackground:true,preferCSSPageSize:true});
      writeFileSync(join(artifacts,'desktop-parcel-report.pdf'),Buffer.from(pdf.data,'base64'));
      const image=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});writeFileSync(join(artifacts,'desktop-print-preview.png'),Buffer.from(image.data,'base64'));
      await send('Emulation.setEmulatedMedia',{media:''});state.printPdfGenerated=true;
    }
    const metrics=await send('Performance.getMetrics');state.browserMetrics=Object.fromEntries(metrics.metrics.filter(m=>['TaskDuration','ScriptDuration','LayoutDuration','JSHeapUsedSize'].includes(m.name)).map(m=>[m.name,m.value]));
    checks.push({name,width,height,...state});
  }

  // Exercise the actual drawing and pin tools, independent safety loading, and export blobs.
  touch=false;await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await send('Emulation.setTouchEmulationEnabled',{enabled:false});
  await send('Page.navigate',{url:reviewUrl});await wait("!!document.querySelector('.li-app')");await evaluate('Array.from(document.querySelectorAll("button")).find(e=>e.textContent.trim()==="Continue to the map")?.click();true');
  await evaluate('window.__safetyTestMap='+mapExpression+';true');await wait('window.__safetyTestMap.isStyleLoaded()');
  await evaluate("window.__safetyTestMap.jumpTo({center:[-111.89,40.76],zoom:14});true");
  await click('button[title="Click around a site or study area"]');
  for(const p of [{x:800,y:400},{x:1000,y:400},{x:1000,y:550}])for(const type of ['mousePressed','mouseReleased']){await send('Input.dispatchMouseEvent',{type,...p,button:'left',clickCount:1});await delay(100);}
  await click('[data-testid="finish-study"]');await wait("!!document.querySelector('[data-testid=download-study-report]')&&!document.querySelector('[data-testid=download-study-report]').disabled");
  async function exportStudy(name,scope){
    await evaluate("(()=>{window.__safetyReportBlob=null;const original=URL.createObjectURL.bind(URL);URL.createObjectURL=blob=>{window.__safetyReportBlob=blob;return original(blob)};return true})()");
    await click('[data-testid="download-study-report"]');await wait('window.__safetyReportBlob instanceof Blob');
    const html=await evaluate('window.__safetyReportBlob.text()');assert.ok(html.includes('Community Safety'));assert.ok(html.includes('Context: '+scope));assert.ok(html.includes('FBI national estimates and published annual changes'));
    const file=resolve(artifacts,name+'.html');writeFileSync(file,html);return file;
  }
  const areaReport=await exportStudy('study-area-report','study-area');
  await click('[aria-label="Clear drawing"]');
  for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x:900,y:450,button:'left',clickCount:1});
  await wait("!!document.querySelector('[data-testid=download-study-report]')&&!document.querySelector('[data-testid=download-study-report]').disabled");
  const pinReport=await exportStudy('pin-report','point');
  await send('Page.navigate',{url:pathToFileURL(pinReport).href});await wait("document.body.innerText.includes('Community Safety')");
  const studyPdf=await send('Page.printToPDF',{printBackground:true,preferCSSPageSize:true});writeFileSync(join(artifacts,'pin-report.pdf'),Buffer.from(studyPdf.data,'base64'));
  checks.push({name:'drawing-and-pin-reports',areaHtmlGenerated:!!areaReport,pinHtmlGenerated:!!pinReport,pinPdfGenerated:true});
  writeFileSync(join(artifacts,'browser.json'),JSON.stringify({startedAt,completedAt:new Date().toISOString(),appUrl:reviewUrl,checks,exceptions},null,2));
  assert.equal(exceptions.length,0,exceptions.join('\n'));
  console.log(JSON.stringify({checks,exceptions}));
} catch(error) {
  writeFileSync(join(artifacts,'browser-unavailable.json'),JSON.stringify({error:error.message,verified:false},null,2));
  console.error(error); process.exitCode=1;
} finally {
  if (targetId && debugBase) await fetch(debugBase+'/json/close/'+targetId).catch(()=>{});
  socket?.close(); browser?.kill();
}
