import {timingSafeEqual} from 'node:crypto';
import {runImports} from '@/lib/imports/server';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(request:Request){
  const secret=process.env.IMPORTS_CRON_SECRET;
  if(!secret||process.env.IMPORTS_ENABLED!=='true')return Response.json({state:'disabled'},{status:503});
  const actual=Buffer.from(request.headers.get('authorization')??''),expected=Buffer.from(`Bearer ${secret}`);
  if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return Response.json({state:'denied'},{status:401});
  try{return Response.json(await runImports());}catch{return Response.json({state:'failed'},{status:503});}
}
