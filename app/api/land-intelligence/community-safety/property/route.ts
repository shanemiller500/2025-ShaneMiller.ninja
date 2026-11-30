import {NextRequest,NextResponse} from "next/server";
import {federalQuery} from "../provider";
import {safetySourceAllowed} from "@/app/land-intelligence/community-safety";
export async function GET(request:NextRequest){
 const q=request.nextUrl.searchParams,lat=Number(q.get('lat')),lng=Number(q.get('lng'));
 if(!q.has('lat')||!q.has('lng')||!Number.isFinite(lat)||!Number.isFinite(lng)||lat<47.48||lat>47.74||lng< -122.45||lng> -122.23)return NextResponse.json({error:"Seattle coordinate required."},{status:400});
 if(!safetySourceAllowed('seattle-code'))return NextResponse.json({error:"Source not cleared"},{status:403});
 try{
  const metadata=await federalQuery('https://data.seattle.gov/api/views/ez4a-iug7.json',new URLSearchParams());
  if(metadata.licenseId!=="PUBLIC_DOMAIN")throw Error("Source license changed; pending review.");
  const rows=await federalQuery('https://data.seattle.gov/resource/ez4a-iug7.json',new URLSearchParams({'$select':'recordnum,recordtypemapped,recordtypedesc,opendate,lastinspdate,lastinspresult,statuscurrent','$where':`within_circle(location1,${lat.toFixed(5)},${lng.toFixed(5)},50)`,'$order':'opendate DESC,recordnum','$limit':'26'}));
  if(!Array.isArray(rows))throw Error('Invalid code-enforcement response');
  const fields=['recordnum','recordtypemapped','recordtypedesc','opendate','lastinspdate','lastinspresult','statuscurrent'];
  return NextResponse.json({records:rows.slice(0,25).map(row=>Object.fromEntries(fields.map(f=>[f,String(row[f]||'Not published').slice(0,200)]))),limited:rows.length>25,updated:metadata.rowsUpdatedAt,sourceUrl:'https://data.seattle.gov/d/ez4a-iug7',note:'Seattle code cases within 50 m of selected point; proximity does not confirm a parcel match. Includes complaints and historical/closed cases. A complaint is not a confirmed violation or current unsafe-building order. Do not infer crime from property conditions.'});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Code source unavailable'},{status:503});}
}
