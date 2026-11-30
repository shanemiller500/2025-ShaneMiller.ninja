import {FBI_NATIONAL_2024,FBI_NATIONAL_2025_TREND} from "@/app/land-intelligence/fbi-safety-summary";
import {GET as regional} from "../regional/route";
import {fireProfileBlock} from "@/app/land-intelligence/usfa-fire-summary";
import { NextRequest,NextResponse } from "next/server";
import { GET as facilities } from "../map/route";
import { GET as crime } from "../crime/route";
import { GET as code } from "../property/route";
import { GET as crashes } from "../../crash-summary/route";
import { GET as denver } from "../denver/route";
import { SAFETY_FACILITIES } from "@/app/land-intelligence/community-safety";
import { distanceMeters,type Coord } from "@/app/land-intelligence/geometry";
import { parcelBounds,pointInParcel,pointToParcelMeters,type ParcelGeometry } from "@/app/land-intelligence/parcel-inspection";
import { seattleView } from "@/app/land-intelligence/municipal-safety";
import type {SafetyBlock,SafetySnapshot} from "@/app/land-intelligence/safety-snapshot";

async function read(handler:(request:NextRequest)=>Promise<Response>,query:Record<string,string>){
 const response=await handler(new NextRequest('http://internal.local/?'+new URLSearchParams(query)));const value=await response.json();
 if(!response.ok)throw Error(value.error||'Provider unavailable');return value;
}
export async function POST(request:NextRequest){
 let input:{point:Coord;geometry?:ParcelGeometry;state?:string;scope?:SafetySnapshot['scope']};
 try{input=await request.json();}catch{return NextResponse.json({error:'Invalid safety context'},{status:400});}
 const point=input?.point;
 if(!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite)||Math.abs(point[0])>180||Math.abs(point[1])>85)return NextResponse.json({error:'Valid geographic point required'},{status:400});
 const scope=input.scope||'point';if(!['parcel','study-area','point'].includes(scope))return NextResponse.json({error:'Invalid context'},{status:400});
 let geometry:ParcelGeometry|null=null;
 if(input.geometry){
  const g=input.geometry;if(!Array.isArray(g.coordinates))return NextResponse.json({error:"Invalid boundary coordinates"},{status:400});if(!['Polygon','MultiPolygon'].includes(g.type))return NextResponse.json({error:'Invalid boundary'},{status:400});
  const coords=g.type==='Polygon'?g.coordinates.flat():g.coordinates.flat(2);
  if(!coords.length||coords.length>4000||coords.some(p=>!Array.isArray(p)||p.length<2||!Number.isFinite(p[0])||!Number.isFinite(p[1])||Math.abs(p[0])>180||Math.abs(p[1])>85))return NextResponse.json({error:'Invalid or oversized boundary'},{status:400});
  geometry=g;
 }
 const origin=geometry?parcelBounds(geometry):[point[0],point[1],point[0],point[1]],dy=5000/111200,dx=dy/Math.max(.1,Math.cos(point[1]*Math.PI/180));
 const bbox=[origin[0]-dx,origin[1]-dy,origin[2]+dx,origin[3]+dy];
 if(bbox[2]-bbox[0]>2||bbox[3]-bbox[1]>2||bbox[0]<-180||bbox[2]>180)return NextResponse.json({error:'Safety context must fit a bounded two-degree view'},{status:422});
 const bboxQuery=bbox.map(n=>n.toFixed(5)).join(',');
 const blocks:Promise<SafetyBlock>[]=[];
 const run=(base:Omit<SafetyBlock,'lines'|'status'>,load:()=>Promise<Pick<SafetyBlock,'lines'|'status'>&Partial<SafetyBlock>>)=>blocks.push(load().then(value=>({...base,...value})).catch(e=>({...base,lines:[],status:'unavailable' as const,note:String(e.message||'Provider unavailable')+' Coverage unknown; no zero inferred.'})));
 for(const spec of SAFETY_FACILITIES)run({sourceId:'usgs-structures',title:spec.label,period:'Current published inventory',geography:'Within approximately 5 km of '+(geometry&&scope==='parcel'?'parcel boundary':'reference point'),unit:'Published public facilities; straight-line distance',sourceUrl:'https://carto.nationalmap.gov/arcgis/rest/services/structures/MapServer/'+spec.layer,sourceDate:'Per-record load dates',note:'USGS inventory; incomplete coverage and approximate positions. Not staffing, service boundaries, ED capability or response times.'},async()=>{
  const j=await read(facilities,{kind:spec.id,bbox:bboxQuery});
  const items=j.features.map((f:GeoJSON.Feature<GeoJSON.Point>)=>({p:f.properties!,d:geometry&&scope==='parcel'?pointToParcelMeters(f.geometry.coordinates as Coord,geometry):distanceMeters(point,f.geometry.coordinates as Coord)})).filter((f:{d:number})=>f.d<=5000).sort((a:{d:number},b:{d:number})=>a.d-b.d);
  return {status:j.limited||items.length>12?'partial':items.length?'found':'none',lines:items.slice(0,12).map((f:{p:Record<string,string>;d:number})=>`${f.p.name}: ${(f.d/1000).toFixed(2)} km approximate; source loaded ${f.p.sourceDate}`),note:'Up to 12 nearest returned '+spec.label.toLowerCase()+'. '+(j.limited?'Provider cap reached; results incomplete. ':'')+'Inventory omissions do not establish absence or emergency response times.'};
 });
 for(const year of [2023,2024])run({sourceId:'fars-'+year,title:'Fatal traffic crash history',period:String(year)+' calendar year',geography:'Fixed five-kilometer context envelope (not parcel crashes)',unit:'Mapped fatal crashes and fatalities',sourceUrl:'https://www.nhtsa.gov/crash-data-systems/fatality-analysis-reporting-system',sourceDate:year===2023?'2023 final release':'2024 initial release',note:'Same envelope across years. Release maturity differs; no precise trend percentage. Excludes nonfatal crashes and unlocated records.'},async()=>{
  const j=await read(crashes,{bbox:bboxQuery,year:String(year)});return {status:j.crashes?'found':'none',sourceUrl:j.sourceUrl,measures:{crashes:j.crashes,fatalities:j.fatalities},lines:[`${j.crashes} mapped fatal crashes; ${j.fatalities} fatalities`,...j.firstEvents.filter((e:{event:string})=>/pedestrian|pedalcycl|bicycl/i.test(e.event)).map((e:{event:string;crashes:number})=>`${e.event}: ${e.crashes} first-harmful-event crashes (not full road-user involvement)`)]};
 });
 if(seattleView([point[0],point[1],point[0],point[1]])){
  for(const year of [2023,2024,2025])for(const category of ['property','calls'])run({sourceId:category==='calls'?'seattle-calls':'seattle-crime',title:category==='calls'?'Seattle police calls':'Seattle property offenses',period:String(year)+' calendar year',geography:'Published MCPP neighborhood containing reference point',unit:category==='calls'?'Distinct CAD events within neighborhood, banded':'Distinct reported offense identifiers, banded',sourceUrl:'https://data.seattle.gov/d/'+(category==='calls'?'33kz-ixgy':'tazs-3rd5'),sourceDate:'Provider metadata date',note:'Fixed published MCPP boundary vintage 2023. Not incidents at this property. Suppressed/unmatched values are not zero; no precise percent changes from bands.'},async()=>{
   const j=await read(crime,{bbox:bboxQuery,year:String(year),category});const f=j.features.find((f:GeoJSON.Feature)=>pointInParcel(point,f.geometry as ParcelGeometry));
   return {status:f?'found':'unavailable',sourceDate:j.updatedAt||'Not published',lines:f?[`${f.properties.name}: ${f.properties.label}`]:[],note:j.note+' Neighborhood context, not parcel incidents. No matched/published value means unknown, not zero.'};
  });
  run({sourceId:'seattle-code',title:'Seattle nearby property code cases',period:'Available case history; provider opening/inspection dates',geography:'Within 50 m of reference point; not a confirmed parcel match',unit:'Public code cases, including complaints and closed cases',sourceUrl:'https://data.seattle.gov/d/ez4a-iug7',sourceDate:'Provider metadata date',note:'No unsafe/condemnation/order or criminal inference from a complaint.'},async()=>{
   const j=await read(code,{lat:String(point[1]),lng:String(point[0])});return {status:j.limited?'partial':j.records.length?'found':'none',sourceDate:new Date(j.updated*1000).toISOString(),lines:j.records.map((r:Record<string,string>)=>`Case ${r.recordnum}: ${r.recordtypedesc}; provider status ${r.statuscurrent}; opened ${r.opendate}; inspection ${r.lastinspdate}, result ${r.lastinspresult}`),note:j.note+(j.limited?' First 25 only.':'')};
  });
 }else if(point[0]>-105.12&&point[0]<-104.6&&point[1]>39.60&&point[1]<39.92){
  for(const year of [2023,2024,2025])run({sourceId:'denver-crime',title:'Denver reported offense categories',period:String(year)+' calendar year',geography:'Denver citywide; no parcel/neighborhood allocation',unit:'NIBRS offense records, banded; victim-related repetition possible',sourceUrl:'https://services1.arcgis.com/zdB7qR0BtYrg0Xpl/ArcGIS/rest/services/ODC_crimes_incl_sex/FeatureServer/44',sourceDate:'Dynamic weekday updates; retrieval date is not occurrence date',note:'Official categories may overlap. No precise percentage change from bands.'},async()=>{const j=await read(denver,{year:String(year)});return {status:j.rows.length?'found':'unavailable',lines:j.rows.map((r:{category:string;label:string})=>`${r.category}: ${r.label}`),note:j.note};});
 }
 if(point[0]>-105.32&&point[0]<-105.18&&point[1]>39.95&&point[1]<40.09)for(const year of [2023,2024,2025])for(const source of ['boulder','boulder-traffic']){if(source==='boulder-traffic'&&year===2025)continue;blocks.push(read(regional,{source,year:String(year)}).catch(e=>({sourceId:source==='boulder'?'boulder-calls':'boulder-crashes',title:source==='boulder'?'Boulder police calls':'Boulder traffic classifications',status:'unavailable' as const,period:String(year),geography:'Boulder citywide; not parcel incidents',unit:'Published call records, banded',sourceUrl:'https://bouldercolorado.gov/crime-dashboard',sourceDate:'Unknown',lines:[],note:e.message})));}
 if(point[0]>-88.1&&point[0]<-87.8&&point[1]>42.9&&point[1]<43.2)blocks.push(read(regional,{source:'milwaukee'}).catch(e=>({sourceId:'milwaukee-crime',title:'Milwaukee district burglary',status:'unavailable' as const,period:'Published monthly window',geography:'Milwaukee districts',unit:'Published burglary records, banded',sourceUrl:'https://city.milwaukee.gov/commoncouncil/council-members/dashboard-page-shares/crimemapsanddata',sourceDate:'Unknown',lines:[],note:e.message})));
 blocks.push(Promise.resolve({sourceId:'fbi-national-2024',title:'FBI historical national crime estimates',status:'found' as const,period:'2024 calendar year, original publication',geography:'United States, not state/agency/neighborhood/parcel',unit:'Estimated offenses, not arrests or convictions',sourceUrl:FBI_NATIONAL_2024.sourceUrl,sourceDate:FBI_NATIONAL_2024.released,lines:FBI_NATIONAL_2024.estimates.map(e=>e.category+': '+e.offenses.toLocaleString('en-US')+' estimated offenses'),note:FBI_NATIONAL_2024.note}));
 blocks.push(Promise.resolve({sourceId:'fbi-national-2025',title:'FBI national estimates and published annual changes',status:'found' as const,period:'2025 estimates; 2024-to-2025 changes on revised baseline',geography:'United States only; no smaller-area allocation',unit:'Estimated offenses and publisher-estimated national percentage changes',sourceUrl:FBI_NATIONAL_2025_TREND.sourceUrl,sourceDate:FBI_NATIONAL_2025_TREND.released,lines:[...FBI_NATIONAL_2025_TREND.estimates.map(e=>e.category+': '+e.offenses.toLocaleString('en-US')+' estimated offenses; '+e.ratePer100000+' per 100,000'),...FBI_NATIONAL_2025_TREND.changes.map(c=>c.category+': '+c.percent+'% (FBI estimate)')],note:FBI_NATIONAL_2025_TREND.note}));
 const fire=fireProfileBlock(input.state||'');if(fire)blocks.push(Promise.resolve(fire));
 const snapshot:SafetySnapshot={checkedAt:new Date().toISOString(),point,bbox,scope,blocks:await Promise.all(blocks)};
 return NextResponse.json(snapshot,{headers:{'Cache-Control':'no-store'}});
}
