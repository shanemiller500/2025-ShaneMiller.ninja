import {NextRequest,NextResponse} from "next/server";
import {federalQuery} from "../provider";
import {crimeBand} from "@/app/land-intelligence/municipal-safety";
import {safetySourceAllowed} from "@/app/land-intelligence/community-safety";
const SOURCE="https://services1.arcgis.com/zdB7qR0BtYrg0Xpl/ArcGIS/rest/services/ODC_crimes_incl_sex/FeatureServer/44";
export async function GET(request:NextRequest){
 if(request.nextUrl.searchParams.has('from')||request.nextUrl.searchParams.has('to')||(request.nextUrl.searchParams.has('period')&&request.nextUrl.searchParams.get('period')!=='annual'))return NextResponse.json({error:'Only published annual periods are supported.'},{status:400});
 if(request.nextUrl.searchParams.has('scope')&&!['citywide','neighborhood'].includes(request.nextUrl.searchParams.get('scope')!))return NextResponse.json({error:'Unknown reporting geography'},{status:400});
 const year=Number(request.nextUrl.searchParams.get('year'));
 const neighborhood=request.nextUrl.searchParams.get('scope')==='neighborhood',category=request.nextUrl.searchParams.get('category')||'burglary';
 if(neighborhood&&!['burglary','auto-theft','larceny','theft-from-motor-vehicle','arson'].includes(category))return NextResponse.json({error:'Unsupported neighborhood category'},{status:400});
 if(![2023,2024,2025].includes(year))return NextResponse.json({error:'Choose a published year (2023-2025)'},{status:400});
 if(!safetySourceAllowed('denver-crime'))return NextResponse.json({error:'Source not cleared'},{status:403});
 try{
 const json=await federalQuery(SOURCE+'/query',new URLSearchParams({f:'json',where:"is_crime=1 AND first_occurrence_date LIKE '%/"+year+" %'"+(neighborhood?" AND offense_category_id='"+category+"'":""),returnGeometry:'false',groupByFieldsForStatistics:neighborhood?'neighborhood_id':'offense_category_id',outStatistics:JSON.stringify([{statisticType:'count',onStatisticField:'offense_id',outStatisticFieldName:'n'}]),resultRecordCount:'100'}));
 if(!Array.isArray(json.features)||json.exceededTransferLimit||json.features.length>=100)throw Error('Incomplete Denver aggregate response');
 return NextResponse.json({year,scope:neighborhood?"neighborhood":"citywide",category:neighborhood?category:null,rows:json.features.flatMap((f:{attributes:{offense_category_id:string;neighborhood_id?:string;n:number}})=>{const b=crimeBand(f.attributes.n);return b?[{category:neighborhood?f.attributes.neighborhood_id:f.attributes.offense_category_id,label:b.label}]:[];}),sourceUrl:SOURCE,checkedAt:new Date().toISOString(),note:(neighborhood?'Published Denver neighborhood '+category+' bands; no boundary overlay or selected-parcel neighborhood match. ':'')+'Denver annual reported NIBRS offense records; victim-related repetition may occur. Not distinct incidents, arrests or convictions. Official category labels retained; counts banded and under-five withheld. No parcel/neighborhood allocation. Occurrence-date string pattern M/D/YYYY follows the published table; no current-year substitution. Dynamic weekday updates, corrections and reporting omissions apply. Contains City and County of Denver Open Data Catalog information, CC BY 3.0; count-banding is our modification.'});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Denver statistics unavailable'},{status:503});}
}
