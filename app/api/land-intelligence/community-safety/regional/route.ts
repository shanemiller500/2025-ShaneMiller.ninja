import {NextRequest,NextResponse} from "next/server";
import {federalQuery} from "../provider";
import {crimeBand} from "@/app/land-intelligence/municipal-safety";
import {safetySourceAllowed} from "@/app/land-intelligence/community-safety";
import type {SafetyBlock} from "@/app/land-intelligence/safety-snapshot";
const BOULDER='https://services.arcgis.com/ePKBjXrBZ2vEEgWd/arcgis/rest/services/BPD_Calls_For_Services/FeatureServer/0';
const MILWAUKEE='https://milwaukeemaps.milwaukee.gov/arcgis/rest/services/MPD/MPD_Monthly/MapServer/5';
export async function GET(request:NextRequest){
 const q=request.nextUrl.searchParams,source=q.get('source'),year=Number(q.get('year'));
 if(q.has('from')||q.has('to')||q.has('where'))return NextResponse.json({error:'Custom periods/queries unsupported'},{status:400});
 if(source==='boulder-traffic'){
  if(![2017,2018,2019,2020,2021,2022,2023,2024].includes(year))return NextResponse.json({error:'Choose an actual published traffic year, 2017 through 2024; 2025 is unavailable'},{status:400});
  if(!safetySourceAllowed('boulder-crashes'))return NextResponse.json({error:'Source withheld'},{status:403});
  try{
   const url='https://services.arcgis.com/ePKBjXrBZ2vEEgWd/arcgis/rest/services/Crash/FeatureServer/0';
   const json=await federalQuery(url+'/query',new URLSearchParams({f:'json',where:'ReportedYear='+year,returnGeometry:'false',groupByFieldsForStatistics:'Severity,BicyclesInvolved,PedestriansInvolved',outStatistics:JSON.stringify([{statisticType:'count',onStatisticField:'ESRI_OID',outStatisticFieldName:'n'}]),resultRecordCount:'200'}));
   if(!Array.isArray(json.features)||json.exceededTransferLimit||json.features.length>=200)throw Error('Incomplete city crash aggregate');
   const lines=json.features.flatMap((f:{attributes:Record<string,unknown>})=>{const a=Object.fromEntries(Object.entries(f.attributes).map(([k,v])=>[k.toLowerCase(),v]));const band=crimeBand(a.n);return band?[String(a.severity||'Severity not published')+'; cyclist flag '+String(a.bicyclesinvolved||'not published')+'; pedestrian flag '+String(a.pedestriansinvolved||'not published')+': '+band.label+' crash records']:[];});
   const block:SafetyBlock={sourceId:'boulder-crashes',title:'Boulder reported traffic crash classifications',status:lines.length?'found':'unavailable',period:year+' reported calendar year (ReportedYear), not necessarily collision year',geography:'City of Boulder published crash dataset, not crashes at the selected property',unit:'Published crash records, banded by official severity and pedestrian/cyclist flags',sourceUrl:url,sourceDate:'Dynamic city publication; retrieved '+new Date().toISOString(),lines,note:'City of Boulder Open Data CC0 1.0. Includes published nonfatal severity classes as labelled by the provider. Flags do not count people or injuries. Under-five cells withheld; missing flags are unknown, not No. Citywide geography differs from the nearby FARS envelope: do not sum or directly compare these series. No addresses, case numbers or crash coordinates were requested.'};
   return NextResponse.json(block);
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'City traffic statistics unavailable'},{status:503});}
 }
 if(!['boulder','milwaukee'].includes(source||'')||(source==='boulder'&&![2023,2024,2025].includes(year)))return NextResponse.json({error:'Choose a verified source and supported annual period'},{status:400});
 if(source==='milwaukee')return NextResponse.json({error:'Official monthly service currently fails even a count-only query. Integration unavailable; use the official publisher link.'},{status:503});
 const id=source==='boulder'?'boulder-calls':'milwaukee-crime';if(!safetySourceAllowed(id))return NextResponse.json({error:'Source rights withheld'},{status:403});
 try{
  const url=source==='boulder'?BOULDER:MILWAUKEE,field=source==='boulder'?'response_date':'REPORTEDDATETIME',group=source==='boulder'?'problem':'POLICE';
  const params=new URLSearchParams({f:'json',returnGeometry:'false',where:source==='boulder'?field+" >= TIMESTAMP '"+year+"-01-01 00:00:00' AND "+field+" < TIMESTAMP '"+(year+1)+"-01-01 00:00:00'":'1=1',groupByFieldsForStatistics:group,outStatistics:JSON.stringify([{statisticType:'count',onStatisticField:source==='boulder'?'id':'OBJECTID',outStatisticFieldName:'n'}]),resultRecordCount:'500'});

  const json=await federalQuery(url+'/query',params);
  if(!Array.isArray(json.features)||json.exceededTransferLimit||json.features.length>=500)throw Error('Incomplete aggregate coverage');
  const screened=json.features.flatMap((f:{attributes:Record<string,unknown>})=>{const values=Object.fromEntries(Object.entries(f.attributes).map(([k,v])=>[k.toUpperCase(),v]));const b=crimeBand(values.N);return b?[String(values[group.toUpperCase()]||'Unspecified').slice(0,120)+': '+b.label]:[];});
  let period=year+' calendar year (provider response-date field)',sourceDate='Provider metadata date not verified';
  if(source==='milwaukee'){
   const dates=await federalQuery(url+'/query',new URLSearchParams({f:'json',where:'1=1',returnGeometry:'false',outStatistics:JSON.stringify([{statisticType:'min',onStatisticField:field,outStatisticFieldName:'first'},{statisticType:'max',onStatisticField:field,outStatisticFieldName:'last'}])}));
   const attrs=dates.features?.[0]?.attributes;if(!Number.isFinite(attrs?.first)||!Number.isFinite(attrs?.last))throw Error('Published reporting window unavailable');
   period=new Date(attrs.first).toISOString()+' through '+new Date(attrs.last).toISOString()+' (actual published monthly window, UTC)';sourceDate=new Date(attrs.last).toISOString();
  }else{const metadata=await federalQuery(url,new URLSearchParams({f:'json'}));sourceDate=metadata.editingInfo?.lastEditDate?new Date(metadata.editingInfo.lastEditDate).toISOString():'Not published';}
  const block:SafetyBlock={sourceId:id,title:source==='boulder'?'Boulder police calls by published problem type':'Milwaukee burglary by published police district',status:screened.length?'found':'unavailable',period,geography:source==='boulder'?'City of Boulder citywide, not Boulder County or a selected parcel':'City of Milwaukee police districts; no parcel association or boundary overlay',unit:source==='boulder'?'Published call records, banded; event IDs may repeat':'Published burglary records, banded',sourceUrl:url,sourceDate,lines:screened,note:source==='boulder'?'City of Boulder Open Data CC0 1.0; no endorsement. Count of published call records, not unique incidents, confirmed crimes, arrests or convictions. Provider clock/timezone and completeness limitations apply. Under-five cells suppressed; no exact totals or precise percentages. No addresses, event identifiers or response-time records retrieved.':'City of Milwaukee Open Data policy dedicates published datasets to the public domain. Preliminary WIBRS classifications may change and cannot be compared to prior UCR methodology. Do not infer area safety or sum overlapping offense categories. Under-five cells suppressed. This is only the currently published window, not an annual series or a verified zero.'};
  return NextResponse.json(block);
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Regional aggregate unavailable'},{status:503});}
}
