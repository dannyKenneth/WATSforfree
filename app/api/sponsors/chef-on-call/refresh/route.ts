import {timingSafeEqual} from 'node:crypto';
import {runSponsorRefresh} from '@/lib/sponsor/server';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(request:Request){
  const secret=process.env.SPONSOR_CRON_SECRET;
  if(process.env.SPONSOR_SYNC_ENABLED!=='true'||!secret)return Response.json({state:'disabled'},{status:503});
  const actual=Buffer.from(request.headers.get('authorization')??''),expected=Buffer.from('Bearer '+secret);
  if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return Response.json({state:'denied'},{status:401});
  try{return Response.json(await runSponsorRefresh());}catch{return Response.json({state:'failed'},{status:503});}
}
