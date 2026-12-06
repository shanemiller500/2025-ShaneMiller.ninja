"use client";
import {SafetySnapshotView} from "./SafetySnapshotView";
import type {SafetySnapshot} from "./safety-snapshot";

import {useState} from "react";
import {REGISTRY_LINKS} from "./community-safety";

import type {Coord} from "./geometry";
import type {ParcelGeometry} from "./parcel-inspection";
const STATE_NAMES:Record<string,string>={CO:"Colorado",UT:"Utah",WA:"Washington",FL:"Florida",NC:"North Carolina",WI:"Wisconsin",LA:"Louisiana"};
export function ParcelCommunitySafety({state,address,point,geometry,onEngineering,snapshot,loading,error:loadError,onLoad}:{state:string;address:string;point:Coord;geometry:ParcelGeometry|null;onEngineering:()=>void;snapshot:SafetySnapshot|null;loading:boolean;error:string;onLoad:()=>Promise<SafetySnapshot>}){
 const [copied,setCopied]=useState("");
 const registry=REGISTRY_LINKS.find(r=>r.state===(STATE_NAMES[state]||state)),national=REGISTRY_LINKS[0];


 return <div className="li-parcel-community-safety space-y-3">
 <section className="li-safety-card">
  <div className="li-safety-card-head"><h4>Sex offender registry</h4></div>
  <p className="li-safety-lead">Search the official {registry ? registry.state : "national"} registry around <strong>{address||"this property"}</strong>. It opens on the registry's own site, where you accept its terms.</p>
  <div className="mt-2 flex flex-wrap gap-2"><a className="li-safety-primary" href={(registry||national).url} target="_blank" rel="noopener noreferrer">Search near this property ↗</a>{address&&<button className="li-safety-secondary" type="button" onClick={async()=>{try{await navigator.clipboard.writeText(address);setCopied("Address copied");}catch{setCopied("Copy unavailable; select the address above.");}}}>Copy address</button>}</div>
  <p role="status" className="li-safety-note">{copied}</p>
  <details className="li-safety-about"><summary>About this data</summary><p>{registry?.label||national.label}. {registry?.note} Registry records aren't copied into this app.</p><a href={national.url} target="_blank" rel="noopener noreferrer">National NSOPW search ↗</a>{registry?.state==="North Carolina"&&<a href="https://sexoffender.ncsbi.gov/stats.aspx" target="_blank" rel="noopener noreferrer">Official county statistics ↗</a>}{registry?.state==="Colorado"&&<a href="https://apps.colorado.gov/apps/dps/sor/info-web.jsf" target="_blank" rel="noopener noreferrer">Registry publication information ↗</a>}</details>
 </section>
 <SafetySnapshotView snapshot={snapshot} loading={loading} error={loadError}/>
 <div className="flex flex-wrap gap-2"><button className="li-safety-secondary" type="button" onClick={onEngineering}>Roads, fire &amp; environment findings</button><button type="button" className="li-safety-secondary" onClick={()=>void onLoad().catch(()=>{})}>Retry safety sources</button></div>
 </div>;
}
