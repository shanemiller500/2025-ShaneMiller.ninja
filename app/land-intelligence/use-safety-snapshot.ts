"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import type {Coord} from "./geometry";
import type {ParcelGeometry} from "./parcel-inspection";
import type {SafetySnapshot} from "./safety-snapshot";
export function useSafetySnapshot(point:Coord|null,geometry:ParcelGeometry|null,state="",scope:SafetySnapshot["scope"]="parcel"){
 const key=JSON.stringify({point,geometry,state,scope}),currentKey=useRef(key);currentKey.current=key;
 const active=useRef<{key:string;controller:AbortController;promise:Promise<SafetySnapshot>}|null>(null);
 const stored=useRef<{key:string;value:SafetySnapshot}|null>(null);
 const [result,setResult]=useState<{key:string;value:SafetySnapshot}|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
 useEffect(()=>{setError('');setLoading(false);return()=>{if(active.current?.key===key){active.current.controller.abort();active.current=null;}};},[key]);
 const load=useCallback(async(force=false)=>{
  if(!point)throw Error('Select a parcel first');
  if(!force&&stored.current?.key===key)return stored.current.value;
  if(active.current?.key===key)return active.current.promise;
  const controller=new AbortController();setLoading(true);setError('');
  const promise=fetch('/api/land-intelligence/community-safety/summary',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({point,geometry:geometry||undefined,scope,state}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(45000)])}).then(async r=>{const j=await r.json();if(!r.ok||!Array.isArray(j.blocks))throw Error(j.error||'Safety context unavailable');if(controller.signal.aborted||currentKey.current!==key)throw Object.assign(Error('Obsolete parcel request cancelled'),{name:'AbortError'});stored.current={key,value:j};setResult({key,value:j});return j as SafetySnapshot;}).catch(e=>{if(!controller.signal.aborted&&currentKey.current===key)setError(e.message);throw e;}).finally(()=>{if(currentKey.current===key)setLoading(false);if(active.current?.key===key)active.current=null;});
  active.current={key,controller,promise};return promise;
 },[key]);
 return {snapshot:result?.key===key?result.value:null,loading,error,load};
}
