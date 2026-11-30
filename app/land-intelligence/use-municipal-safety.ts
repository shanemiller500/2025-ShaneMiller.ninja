"use client";
import {useEffect,useState} from "react";
import type {Map} from "maplibre-gl";
import {cachedMunicipal,municipalCollection,type MunicipalCollection} from "./municipal-cache";
import {seattleView,type CrimeCategory} from "./municipal-safety";
const EMPTY:GeoJSON.FeatureCollection={type:"FeatureCollection",features:[]};
export function useMunicipalSafety(map:Map|null,enabled:boolean,category:CrimeCategory,year:number){
  const [collection,setCollection]=useState(EMPTY),[status,setStatus]=useState("");
  useEffect(()=>{
    setCollection(EMPTY);
    if(!map||!enabled)return;
    let controller:AbortController|undefined,timer:ReturnType<typeof setTimeout>;
    const load=()=>{
      controller?.abort();const b=map.getBounds(),bounds=[b.getWest(),b.getSouth(),b.getEast(),b.getNorth()];
      setCollection(EMPTY);
      if(!seattleView(bounds)){setStatus("Outside Seattle coverage. No municipal data available here.");return;}
      if(bounds[2]-bounds[0]>2||bounds[3]-bounds[1]>2){setStatus("Zoom in for Seattle municipal coverage.");return;}
      const key=category+':'+year;
      const apply=(j:MunicipalCollection)=>{setCollection(j);setStatus(j.coverage+' '+(j.cityBand?'Citywide count band: '+j.cityBand+'. No neighborhood overlay. ':j.features.length+' published neighborhood bands. ')+(j.updatedAt?'Source updated '+j.updatedAt.slice(0,10)+'. ':'')+j.note);};
      const cached=cachedMunicipal(key);if(cached){apply(cached);return;}
      const current=new AbortController();controller=current;setStatus('Loading Seattle annual aggregates...');
      municipalCollection(key,`/api/land-intelligence/community-safety/crime?category=${category}&year=${year}&bbox=${bounds.map(n=>n.toFixed(4)).join(',')}`).then(j=>{if(current.signal.aborted)return;apply(j);}).catch(e=>{if(!current.signal.aborted)setStatus(`${e.message} Coverage unknown. Move the map or toggle to retry.`);});
    };
    const schedule=()=>{controller?.abort();clearTimeout(timer);timer=setTimeout(load,350);};
    map.on("moveend",schedule);schedule();return()=>{clearTimeout(timer);controller?.abort();map.off("moveend",schedule);};
  },[map,enabled,category,year]);
  return {collection,status};
}
