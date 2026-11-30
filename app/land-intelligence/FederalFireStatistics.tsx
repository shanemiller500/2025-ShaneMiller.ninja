"use client";
import {useState} from "react";
import {USFA_FIRE_PROFILES,fireProfileBlock} from "./usfa-fire-summary";
export function FederalFireStatistics(){
 const [state,setState]=useState('Colorado');const b=fireProfileBlock(state)!;
 return <details className="space-y-2 text-[11px]"><summary className="cursor-pointer font-semibold text-cyan-600">Historical fire statistics · all seven supported states</summary><label className="block py-2">Published state profile<select aria-label="USFA fire statistics state" className="ml-2 rounded bg-slate-900 p-2 text-white" value={state} onChange={e=>setState(e.target.value)}>{USFA_FIRE_PROFILES.map(p=><option key={p.code}>{p.state}</option>)}</select></label><p>{b.period}. {b.geography}.</p><ul>{b.lines.map(l=><li key={l}>{l}</li>)}</ul><p className="text-slate-400">{b.note}</p><a href={b.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-cyan-600 underline">USFA official profile ↗</a></details>;
}
