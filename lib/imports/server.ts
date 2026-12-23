import 'server-only';
import {createSupabaseServerClient} from '@/lib/supabase/server';
import {collectImports} from './runner';
import {fetchPermittedSource} from './fetch';
import {torontoJobKey,type Source} from './core';
export async function runImports(manualKey?:string){
  if(process.env.IMPORTS_ENABLED!=='true'||!process.env.IMPORTS_DB_TOKEN)return {state:'disabled'};
  const db=await createSupabaseServerClient();
  // Expire old public offers before network work, even on a repeated daily run.
  // Failed source fetches cannot keep an expired offer published.
  const {data:maintenance,error:expiryError}=await db.rpc('expire_community_listings',{p_token:process.env.IMPORTS_DB_TOKEN});
  if(expiryError)throw Error('listing_expiry_unavailable');
  const expired=Number(maintenance?.expired)||0;
  if(!maintenance?.enabled)return {state:'disabled',expired};
  if(!maintenance.sources)return {state:'unconfigured',expired};
  const invoke=async(op:string,run:string|null,lease:string|null,payload:unknown)=>{
    const {data,error}=await db.rpc('import_job',{p_token:process.env.IMPORTS_DB_TOKEN,p_op:op,p_run:run,p_lease:lease,p_payload:payload});
    if(error)throw Error('import_storage_unavailable');return data;
  };
  const claim=await invoke('claim',null,null,{jobKey:manualKey?`manual:${manualKey}`:torontoJobKey()});
  if(claim.state!=='claimed')return {state:String(claim.state),expired};
  const report=await collectImports(claim.sources as Source[],fetchPermittedSource);
  const result=await invoke('finish',claim.runId,claim.lease,{candidates:report.decisions.map(d=>d.candidate),failures:report.failures,successes:report.successes});
  // Return counts/state only. Candidate bodies, source URLs and tokens are not logs.
  return {state:String(result.state),metrics:result.metrics,expired};
}
