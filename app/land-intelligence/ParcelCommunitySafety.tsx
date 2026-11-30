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


 return <div className="li-parcel-community-safety space-y-3 text-[11px] leading-relaxed">
 <section><h3 className="font-semibold">Official Sex Offender Registry</h3><p className="mt-1 break-words">Selected property address: <strong>{address||"Address not published"}</strong></p>{address&&<button className="my-2 min-h-10 rounded border border-white/20 px-3" type="button" onClick={async()=>{try{await navigator.clipboard.writeText(address);setCopied("Address copied");}catch{setCopied("Copy unavailable; select the address above.");}}}>Copy property address</button>}<p role="status">{copied}</p>
 <a className="my-2 inline-flex min-h-11 items-center rounded-lg bg-cyan-300 px-3 font-semibold text-slate-950" href={(registry||national).url} target="_blank" rel="noopener noreferrer">Search Near Selected Parcel ↗</a><p>{registry?.label||national.label}. Opens the official provider; enter the address there and accept its conditions. This app sends no address or search automatically.</p><p className="text-slate-400">{registry?.note} No registry records or residential markers are copied. County registry overlays are not integrated.</p><a href={national.url} target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline">National NSOPW geographic search ↗</a>{registry?.state==="North Carolina"&&<a className="ml-2 text-cyan-600 underline" href="https://sexoffender.ncsbi.gov/stats.aspx" target="_blank" rel="noopener noreferrer">Official county statistics</a>}{registry?.state==="Colorado"&&<a className="ml-2 text-cyan-600 underline" href="https://apps.colorado.gov/apps/dps/sor/info-web.jsf" target="_blank" rel="noopener noreferrer">Official registry publication information</a>}</section>
 <SafetySnapshotView snapshot={snapshot} loading={loading} error={loadError}/>
 <section><h3 className="font-semibold">Traffic, fire and environmental context</h3><p>Existing engineering findings contain road/crash history, environmental facilities, Superfund, wildfire hazards and service districts where covered. Fire-incident histories, emergency shelter status and response-time statistics are only available when explicitly listed in the safety snapshot.</p><button className="mt-2 min-h-10 rounded border border-white/20 px-3 text-cyan-200" type="button" onClick={onEngineering}>Open existing engineering findings</button></section>
 <p className="text-slate-400">Providers load independently of ordinary property records. Facility proximity does not predict response times. The printable report includes this same loaded safety snapshot, subject to individual source export permissions.</p>
 <button type="button" className="min-h-10 rounded border border-current/20 px-3" onClick={()=>void onLoad().catch(()=>{})}>Retry safety sources</button>
 </div>;
}
