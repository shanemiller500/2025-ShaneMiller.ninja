import {writeFileSync,mkdirSync} from 'node:fs';
const directory=process.env.LAND_RECORD_ARTIFACTS||'docs/land-intelligence/community-safety-s2-artifacts';mkdirSync(directory,{recursive:true});
const base=process.env.LAND_BROWSER_URL||'http://localhost:3000';
const results=[];
const categories=['violent','property','burglary','robbery','assault','vehicle','theft','vandalism','arson','drugs','sexual','calls'];
async function check(path,identity){const start=performance.now();const response=await fetch(base+path,{signal:AbortSignal.timeout(30000)});const text=await response.text();let json;try{json=JSON.parse(text);}catch{json={error:text.slice(0,100)}};results.push({...identity,status:response.status,ms:Math.round(performance.now()-start),bytes:Buffer.byteLength(text),features:json.features?.length,rows:json.rows?.length,cases:json.records?.length,limited:json.limited,sourceUpdated:json.updatedAt,sourceUrl:json.sourceUrl,cityBand:json.cityBand,error:json.error});}
for(const year of [2023,2024,2025]){for(let index=0;index<categories.length;index+=2)await Promise.all(categories.slice(index,index+2).map(category=>check('/api/land-intelligence/community-safety/crime?year='+year+'&category='+category+'&bbox=-122.44,47.49,-122.24,47.73',{source:'Seattle',year,category})));await check('/api/land-intelligence/community-safety/denver?year='+year,{source:'Denver',year});}
for(const year of [2023,2024,2025])await check('/api/land-intelligence/community-safety/denver?year='+year+'&scope=neighborhood&category=burglary',{source:'Denver neighborhoods',year,category:'burglary'});
for(const [place,lat,lng] of [['Downtown',47.6062,-122.3321],['Capitol Hill',47.6144,-122.3209],['Ballard',47.6687,-122.3864]])await check('/api/land-intelligence/community-safety/property?lat='+lat+'&lng='+lng,{source:'Seattle SDCI',place});
await check('/api/land-intelligence/community-safety/crime?year=2025&category=property&bbox=-105,39,-104.9,39.1',{source:'Outside Seattle coverage'});
writeFileSync(directory+'/live-records.json',JSON.stringify({checkedAt:new Date().toISOString(),results},null,2));
console.log(JSON.stringify({requests:results.length,failures:results.filter(r=>r.status!==200),featureCounts:results.filter(r=>r.source==='Seattle').map(({year,category,features,cityBand})=>({year,category,features,cityBand})),property:results.filter(r=>r.source==='Seattle SDCI'),maxBytes:Math.max(...results.map(r=>r.bytes)),maxMs:Math.max(...results.map(r=>r.ms))},null,2));
if(results.some(r=>r.status!==200))process.exitCode=1;
