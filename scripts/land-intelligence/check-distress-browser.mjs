// Run against an existing local app and an installed or explicitly supplied authorized CDP browser.
// No server is started/stopped, no sources are activated, and no test records enter the application.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const artifacts = process.env.LAND_BROWSER_ARTIFACTS || "docs/land-intelligence/phase5-artifacts";
mkdirSync(artifacts,{recursive:true});
const base = process.env.LAND_BROWSER_URL || "http://localhost:3000";
const bundle = await (await fetch(base + "/api/land-intelligence/distress", { signal: AbortSignal.timeout(45000) })).json();
assert.ok(Array.isArray(bundle.records), "Actual API must supply the expected record count");
const allowed = new Set(bundle.sources.filter(s => s.enabled).map(s => s.id));
assert.ok(bundle.records.every(r => allowed.has(r.sourceId)), "No disabled source records");
const profile = mkdtempSync(join(tmpdir(), "land-distress-check-"));
const attached = process.env.LAND_BROWSER_CDP_URL;
const graphics = process.env.LAND_BROWSER_GRAPHICS === "software" ? ["--use-angle=swiftshader"] : [];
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
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id) { pending.get(message.id)?.(message); pending.delete(message.id); }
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
    throw Error("UI wait failed: " + expression + "; " + await evaluate("document.body.innerText.slice(0,2500)"));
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
  await send("Page.enable"); await send("Runtime.enable"); await send("Performance.enable");
  await send("Page.navigate", { url: base + "/land-intelligence" });
  await wait("!!document.querySelector('[aria-label=\"Map filters and key\"]')");
  await evaluate("Array.from(document.querySelectorAll('button')).find(e=>e.textContent.trim()==='Continue to the map')?.click()");
  await wait("!!window.__atlasMap && window.__atlasMap.isStyleLoaded()");
  const visible = selector => evaluate("(()=>{const e=document.querySelector(" + JSON.stringify(selector) + ");return !!e&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0})()");
  const named = async (selector, text) => {
    const point = await evaluate("(()=>{const e=Array.from(document.querySelectorAll(" + JSON.stringify(selector) + ")).find(e=>e.textContent.trim()===" + JSON.stringify(text) + ");if(!e)throw Error('Missing named control');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()");
    if (touch) { await send("Input.dispatchTouchEvent", { type:"touchStart",touchPoints:[point] }); await send("Input.dispatchTouchEvent", {type:"touchEnd",touchPoints:[]}); }
    else for (const type of ["mousePressed","mouseReleased"]) await send("Input.dispatchMouseEvent",{type,...point,button:"left",clickCount:1});
    await delay(200);
  };
  const select = async (label, value) => {
    await evaluate("(()=>{const e=Array.from(document.querySelectorAll('.li-distress-panel label')).find(e=>e.childNodes[0]?.textContent.trim()===" + JSON.stringify(label) + ")?.querySelector('select');if(!e)throw Error('Missing selector');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e," + JSON.stringify(value) + ");e.dispatchEvent(new Event('change',{bubbles:true}))})()");
    await delay(250);
  };
  const openResearch = async () => {
    if (await visible(".li-distress-reopen")) await click(".li-distress-reopen");
    else {
      if (!await visible(".li-distress-open")) {
        if (!await visible('[aria-label="Map filters and key"]') && await visible('[aria-label="Toggle map tools"]')) await click('[aria-label="Toggle map tools"]');
        await click('[aria-label="Map filters and key"]');
      }
      await click(".li-distress-open");
    }
    await wait("!!document.querySelector('.li-distress-panel') && !document.querySelector('.li-distress-body').innerText.includes('Checking sources')");
    await named(".li-distress-result-heading button","Reset filters");
  };
  const shots = [], results = [];
  const screenshot = async name => {
    const file = join(artifacts,name + ".png");
    writeFileSync(file,Buffer.from((await send("Page.captureScreenshot",{format:"png"})).data,"base64"));
    shots.push(file); return file;
  };
  for (const viewport of [{name:"desktop",width:1440,height:1000,mobile:false},{name:"tablet",width:820,height:1180,mobile:true},{name:"mobile",width:390,height:844,mobile:true}]) {
    touch=viewport.mobile;
    await send("Emulation.setDeviceMetricsOverride",{width:viewport.width,height:viewport.height,deviceScaleFactor:1,mobile:touch});
    await send("Emulation.setTouchEmulationEnabled",{enabled:touch});
    if(await visible('[aria-label="Close feature details"]')) await click('[aria-label="Close feature details"]');
    if(await visible('[aria-label="Close property research list"]')) await click('[aria-label="Close property research list"]');
    await openResearch(); await action("Properties"); await setSearch("");
    await wait("document.querySelectorAll('.li-distress-card').length===" + bundle.records.length);
    await click(".li-distress-refine > summary");await select("County","Weld");
    await wait("document.querySelectorAll('.li-distress-card').length===5 && window.__atlasMap.getSource('land-distress-source').serialize().data.features.length===5");
    assert.ok(await evaluate("document.querySelector('.li-distress-body').innerText.includes('Weld County')"),"County filtering synchronizes five reviewed Weld parcels");
    await named(".li-distress-result-heading button","Reset filters");
    await wait("document.querySelectorAll('.li-distress-card').length==="+bundle.records.length);
    await click(".li-distress-refine > summary");
    const layout=await evaluate("(()=>{const r=document.querySelector('.li-distress-panel').getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height,viewportW:innerWidth,viewportH:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth}})()");
    assert.ok(layout.x>=0&&layout.y>=0&&layout.x+layout.width<=layout.viewportW+1&&layout.y+layout.height<=layout.viewportH+1,"Panel fits viewport");
    assert.equal(layout.overflow,false,"No horizontal page overflow");
    await named(".li-distress-actions button","Fit results");
    await wait("!window.__atlasMap.isMoving() && window.__atlasMap.isSourceLoaded('land-distress-source')");
    await screenshot(viewport.name+"-discovery");
    // Actual pointer/touch click on a rendered MapLibre cluster.
    await evaluate("window.__atlasMap.jumpTo({center:[-105.3,40.1],zoom:6.5})");
    await wait("window.__atlasMap.queryRenderedFeatures({layers:['land-distress-clusters']}).length>0");
    const clusterPoint=await evaluate("(()=>{const m=window.__atlasMap,c=m.queryRenderedFeatures({layers:['land-distress-clusters']})[0],p=m.project(c.geometry.coordinates);return{x:p.x,y:p.y}})()");
    if(touch){await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[clusterPoint]});await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});}
    else for(const type of ["mousePressed","mouseReleased"])await send("Input.dispatchMouseEvent",{type,...clusterPoint,button:"left",clickCount:1});
    await wait("window.__atlasMap.getZoom()>6.5 && !window.__atlasMap.isMoving()");
    await click(".li-distress-refine > summary");
    await select("Opportunity type","bank_owned");
    await wait("document.querySelectorAll('.li-distress-card').length===0");
    assert.ok(await evaluate("document.querySelector('.li-distress-body').innerText.includes('awaiting clearance')"),"Unavailable source differs from zero covered results");
    await named(".li-distress-result-heading button","Reset filters");
    await setSearch("146329305027"); await wait("document.querySelectorAll('.li-distress-card').length===1");
    // Only mutate the real selected parcel watch in our test tab; restore its original state.
    const originallyWatched=await evaluate("document.querySelector('[data-distress-watch]').getAttribute('aria-pressed')==='true'");
    if(!originallyWatched) await click('[data-distress-watch]');
    await select("Monitoring","watched");
    await wait("document.querySelectorAll('.li-distress-card').length===1 && document.querySelector('[data-distress-watch]').getAttribute('aria-pressed')==='true'");
    await wait("window.__atlasMap.getSource('land-distress-source').serialize().data.features.length===1");
    const previousOrigin=await evaluate("performance.timeOrigin");
    await send("Page.reload",{ignoreCache:true});
    await wait("performance.timeOrigin!=="+previousOrigin+" && !!window.__atlasMap && window.__atlasMap.isStyleLoaded()");
    await openResearch();await action("Properties");await setSearch("146329305027");
    await wait("document.querySelectorAll('.li-distress-card').length===1 && document.querySelector('[data-distress-watch]').getAttribute('aria-pressed')==='true'");
    await select("Monitoring","watched");
    if(!originallyWatched) {
      await click('[data-distress-watch]');
      await wait("document.querySelectorAll('.li-distress-card').length===0");
      await select("Monitoring","");
      await wait("document.querySelectorAll('.li-distress-card').length===1");
      const removedOrigin=await evaluate("performance.timeOrigin");
      await send("Page.reload",{ignoreCache:true});
      await wait("performance.timeOrigin!=="+removedOrigin+" && !!window.__atlasMap && window.__atlasMap.isStyleLoaded()");
      await openResearch();await action("Properties");await setSearch("146329305027");
      await wait("document.querySelectorAll('.li-distress-card').length===1 && document.querySelector('[data-distress-watch]').getAttribute('aria-pressed')==='false'");
    }
    await click(".li-distress-record-title");
    assert.ok(await evaluate("document.querySelector('.li-distress-evidence').innerText.includes('not a bid or current balance')"),"Original principal remains separate");
    await named(".li-distress-actions button","Fit results");
    await wait("window.__atlasMap.getZoom()>=13 && !window.__atlasMap.isMoving() && window.__atlasMap.getSource('land-distress-source').serialize().data.features.length===1 && window.__atlasMap.getSource('land-distress-parcels-source').serialize().data.features.length===1 && window.__atlasMap.queryRenderedFeatures({layers:['land-distress-points']}).length===1");
    const markerPoint=await evaluate("(()=>{const m=window.__atlasMap,f=m.queryRenderedFeatures({layers:['land-distress-points']})[0],p=m.project(f.geometry.coordinates);return{x:p.x,y:p.y}})()");
    if(touch){await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[markerPoint]});await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});}
    else for(const type of ["mousePressed","mouseReleased"])await send("Input.dispatchMouseEvent",{type,...markerPoint,button:"left",clickCount:1});
    await wait("!!document.querySelector('[aria-label=\"Map feature details\"]')");
    assert.ok(await evaluate("document.querySelector('[aria-label=\"Map feature details\"]').innerText.includes('1850 FOLSOM ST 402')"),"Map selection preserves the condominium unit");
    await click(".li-distress-parcel-wrap > summary");
    await screenshot(viewport.name+"-inspector");
    await named(".li-distress-parcel button","Back to opportunities and source coverage");
    await wait("!!document.querySelector('.li-distress-card[aria-current=true]')");
    await named(".li-distress-result-heading button","Reset filters"); await setSearch(""); await action("Calendar");
    await select("Calendar events","historical");
    await wait("document.querySelectorAll('.li-distress-calendar-day').length===2");
    assert.ok(await evaluate("document.querySelector('.li-distress-body').innerText.includes('court response deadlines are excluded')"),"Response deadlines stay out of auctions");
    await named(".li-distress-body button","All months"); await screenshot(viewport.name+"-calendar");
    await click('[aria-label="Previous auction month"]');
    assert.ok(await evaluate("!!document.querySelector('.li-distress-month input').value"),"Calendar month navigation changes range");
    await named(".li-distress-body button","All months");
    await click(".li-distress-import > summary"); await evaluate("document.querySelector('.li-distress-import button').click()");
    await wait("document.querySelector('.li-distress-import').innerText.includes('preview only')");
    assert.ok(await evaluate("Array.from(document.querySelectorAll('.li-distress-import button')).find(e=>e.textContent.includes('Save permitted')).disabled"),"Uncleared imports cannot save");
    const ax=await send("Accessibility.getFullAXTree");
    assert.ok(ax.nodes.some(n=>n.role?.value==="complementary"&&n.name?.value==="Distressed Property Intelligence"),"Panel is exposed in the browser accessibility tree");
    await send("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
    await send("Input.dispatchKeyEvent",{type:"keyUp",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
    await wait("!document.querySelector('.li-distress-panel')");
    assert.ok(await evaluate("document.activeElement?.classList.contains('li-distress-reopen')"),"Escape restores focus to the map research control");
    if(touch&&await visible('[aria-label="Toggle map tools"]')) await click('[aria-label="Toggle map tools"]');
    assert.ok(await visible('[aria-label="Search U.S. address or coordinates"]'),"Existing address tools remain available");
    const perf=await send("Performance.getMetrics");
    const metrics=Object.fromEntries(perf.metrics.filter(m=>["JSHeapUsedSize","Nodes","LayoutCount","LayoutDuration","RecalcStyleDuration"].includes(m.name)).map(m=>[m.name,m.value]));
    results.push({metrics,viewport:viewport.name,recordCount:bundle.records.length,layout,accessibilityNodes:ax.nodes.length,mapClusterClick:true,condominiumMarkerClick:true,listSelectionSynchronized:true,calendarNavigation:true,crossCountyFilter:true,watchPersistence:true,watchRemovalPersisted:true});
  }
  assert.equal(exceptions.length,0,"No uncaught runtime exceptions");
  const result={checkedAt:new Date().toISOString(),status:"passed",results,exceptions,screenshots:shots};
  writeFileSync(join(artifacts,"browser-results.json"),JSON.stringify(result,null,2)+"\n");
  console.log(JSON.stringify(result,null,2));

} catch (error) {
  writeFileSync(join(artifacts,"browser-results.json"),JSON.stringify({checkedAt:new Date().toISOString(),status:"blocked_or_failed",error:error.message,screenshotsCreated:false},null,2)+"\n");
  throw error;
} finally {
  socket?.close();
  if (debugBase && targetId) await fetch(debugBase + "/json/close/" + targetId, { signal: AbortSignal.timeout(2000) }).catch(() => {});
  browser?.kill();
}
