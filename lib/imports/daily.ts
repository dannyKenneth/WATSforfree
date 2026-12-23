import {timingSafeEqual} from 'node:crypto';

export type DailyResult={state:string;metrics?:Record<string,number>;expired?:number};
type DailyDependencies={enabled:boolean;secret?:string;run:()=>Promise<DailyResult>};

// Shared by Vercel's GET cron and the existing Supabase POST scheduler.
export async function handleDailyImports(request:Request,deps:DailyDependencies){
  const reply=(body:DailyResult,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
  if(!deps.secret||!deps.enabled)return reply({state:'disabled'},503);
  const actual=Buffer.from(request.headers.get('authorization')??''),expected=Buffer.from(`Bearer ${deps.secret}`);
  if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return reply({state:'denied'},401);
  try{
    const result=await deps.run();
    const retryable=['disabled','failed','unconfigured','backoff','retry_limit'].includes(result.state)||(result.metrics?.failed??0)>0;
    return reply(result,retryable?503:200);
  }catch{return reply({state:'failed'},503);}
}
