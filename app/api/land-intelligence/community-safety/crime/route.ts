import { NextRequest, NextResponse } from "next/server";
import { federalQuery, SafetyProviderError } from "../provider";
import { safetyBounds, safetySourceAllowed } from "@/app/land-intelligence/community-safety";
import { CRIME_CATEGORIES, CRIME_YEARS, MCPP_URL, SEATTLE_CALLS_URL, SEATTLE_CRIME_URL, crimeBand, seattleView } from "@/app/land-intelligence/municipal-safety";

export async function GET(request: NextRequest) {
  const q=request.nextUrl.searchParams, category=CRIME_CATEGORIES.find(c=>c.id===q.get("category")),year=Number(q.get("year")),bbox=safetyBounds(q.get("bbox"));
  if(q.has("from")||q.has("to")||(q.has("period")&&q.get("period")!=="annual")) return NextResponse.json({error:"Custom/rolling periods are unavailable for this privacy-screened annual adapter."},{status:400});
  if(!category?.where || !CRIME_YEARS.includes(year as 2023|2024|2025)||!bbox) return NextResponse.json({error:"Choose a supported category, published calendar year and bounds."},{status:400});
  if(bbox[2]-bbox[0]>2||bbox[3]-bbox[1]>2)return NextResponse.json({error:"Zoom in for municipal statistics."},{status:422});
  const calls=category.id==="calls",id=calls?"33kz-ixgy":"tazs-3rd5",sourceUrl=calls?SEATTLE_CALLS_URL:SEATTLE_CRIME_URL;
  if(!safetySourceAllowed(calls?"seattle-calls":"seattle-crime")||!safetySourceAllowed("seattle-mcpp"))return NextResponse.json({error:"Source not approved."},{status:403});
  if(!seattleView(bbox))return NextResponse.json({type:"FeatureCollection",features:[],coverage:"Outside Seattle municipal coverage; no local inference is available.",sourceUrl});
  try {
    const metadata=await federalQuery("https://data.seattle.gov/api/views/"+id+".json",new URLSearchParams());
    if(metadata.licenseId!=="PUBLIC_DOMAIN")throw Error("Provider license changed; integration paused for review.");
    const date=calls?"cad_event_original_time_queued":"offense_date",geo=calls?"dispatch_neighborhood":"neighborhood",sensitive="sensitive" in category&&category.sensitive;
    const select=calls?"count(distinct cad_event_number) as n":"count(distinct offense_id) as n";
    const params=new URLSearchParams({"$select":sensitive?select:geo+" as neighborhood,"+select,"$where":date+" >= '"+year+"-01-01T00:00:00' AND "+date+" < '"+(year+1)+"-01-01T00:00:00'"+(calls?"":" AND ("+category.where+")"),"$limit":"100"});
    if(!sensitive)params.set("$group",geo);
    const raw=await federalQuery("https://data.seattle.gov/resource/"+id+".json",params);
    if(!Array.isArray(raw)||raw.length>=100)throw Error("Aggregate coverage could not be established.");
    const coverage="Seattle only; "+year+" calendar year. "+(calls?"Distinct CAD calls, not dispatched units or confirmed crimes.":"Distinct reported offense identifiers, not arrests, convictions or distinct incidents.")+" Records may be revised; missing or suppressed values are not zero.";
    const common={coverage,sourceUrl,year,category:category.id,checkedAt:new Date().toISOString(),updatedAt:typeof metadata.rowsUpdatedAt==="number"?new Date(metadata.rowsUpdatedAt*1000).toISOString():null,note:"Fixed annual bins and count bands only. Under-five counts withheld; no exact totals, cross-category sums or arbitrary date differencing. Categories overlap. Not population-normalized or a safety score."};
    if(sensitive)return NextResponse.json({type:"FeatureCollection",features:[],...common,cityBand:crimeBand(raw[0]?.n)?.label??"Not published",note:common.note+" Sensitive categories are citywide only, never neighborhood overlays."});
    const geometry=await federalQuery(MCPP_URL+"/query",new URLSearchParams({where:"1=1",outFields:"neighborhood",returnGeometry:"true",outSR:"4326",geometryPrecision:"5",f:"geojson"}));
    if(geometry.type!=="FeatureCollection"||!Array.isArray(geometry.features)||geometry.exceededTransferLimit)throw Error("Neighborhood boundary coverage unavailable.");
    const names=new Map(raw.map((r:{neighborhood?:string;n:string})=>[String(r.neighborhood||"").trim().toUpperCase(),crimeBand(r.n)]));
    const features=geometry.features.flatMap((f:GeoJSON.Feature)=>{
      const name=String(f.properties?.neighborhood||"").trim(),b=names.get(name.toUpperCase());
      if(!b || !["Polygon","MultiPolygon"].includes(f.geometry?.type))return [];
      return [{type:"Feature",id:name,geometry:f.geometry,properties:{name,band:b.band,label:b.label,year,category:category.id}}];
    });
    return NextResponse.json({type:"FeatureCollection",features,...common,boundarySource:MCPP_URL,boundaryVersion:"2023 published MCPP boundaries; unmatched or suppressed areas omitted."});
  }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Municipal provider unavailable",coverage:"Unknown; retry later."},{status:error instanceof SafetyProviderError?error.status:503,headers:{"Cache-Control":"no-store"}});}
}
