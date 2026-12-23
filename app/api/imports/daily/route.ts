import {handleDailyImports} from '@/lib/imports/daily';
import {runImports} from '@/lib/imports/server';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(request:Request){
  return handleDailyImports(request,{enabled:process.env.IMPORTS_ENABLED==='true',secret:process.env.IMPORTS_CRON_SECRET,run:runImports});
}
export async function GET(request:Request){
  return handleDailyImports(request,{enabled:process.env.IMPORTS_ENABLED==='true',secret:process.env.CRON_SECRET,run:runImports});
}
