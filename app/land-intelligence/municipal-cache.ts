export type MunicipalCollection=GeoJSON.FeatureCollection & {coverage:string;cityBand?:string;updatedAt?:string;note:string};
const entries=new Map<string,{until:number;value:MunicipalCollection}>();
const flights=new Map<string,Promise<MunicipalCollection>>();
// Each result represents the whole published Seattle geography, not a clipped viewport.
export function cachedMunicipal(key:string,now=Date.now()){
 const entry=entries.get(key);if(!entry||entry.until<=now){entries.delete(key);return null;}return entry.value;
}
export function cacheMunicipal(key:string,value:MunicipalCollection,now=Date.now()){
 if(value.type!=='FeatureCollection'||!Array.isArray(value.features))return;
 if(entries.size>=6&&!entries.has(key))entries.delete(entries.keys().next().value!);
 entries.set(key,{until:now+5*60*1000,value});
}
export async function municipalCollection(key:string,url:string,fetcher:typeof fetch=fetch){
 const cached=cachedMunicipal(key);if(cached)return cached;
 const flight=flights.get(key);if(flight)return flight;
 const promise=fetcher(url,{signal:AbortSignal.timeout(30000)}).then(async response=>{
  const value=await response.json();if(!response.ok||value.type!=='FeatureCollection')throw Error(value.error||'Invalid municipal aggregate response');
  cacheMunicipal(key,value);return value as MunicipalCollection;
 });
 flights.set(key,promise);try{return await promise;}finally{flights.delete(key);}
}
