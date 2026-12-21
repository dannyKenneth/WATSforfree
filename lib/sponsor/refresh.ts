import {parseSponsorPage} from './public-page.ts';
import {SPONSOR_URL,SPONSOR_SCRIPT,type SponsorSnapshot} from './core.ts';
export type SponsorStore={
  claim:(key:string)=>Promise<{state:string;runId?:string;lease?:string}>;
  finish:(run:string,lease:string,snapshot:SponsorSnapshot|null,failure:string|null,retryAfter:number)=>Promise<{state:string;metrics?:unknown}>;
};
export async function refreshSponsor(store:SponsorStore,fetcher:(url:string)=>Promise<string>,jobKey:string,at=new Date()){
  const claim=await store.claim(jobKey);
  if(claim.state!=='claimed')return {state:claim.state};
  let snapshot:SponsorSnapshot|null=null,failure:string|null=null,retryAfter=3600;
  try{
    const html=await fetcher(SPONSOR_URL+'?campus=waterloo');
    const script=await fetcher(SPONSOR_SCRIPT);
    snapshot=parseSponsorPage(html,script,at);
  }catch(error){
    failure=error instanceof Error&&/^[a-z0-9_]+$/.test(error.message)?error.message:'sponsor_source_failed';
    if(error&&typeof error==='object'&&'retryAfter'in error)retryAfter=Math.max(3600,Math.min(86400,Number(error.retryAfter)||3600));
  }
  return store.finish(claim.runId!,claim.lease!,snapshot,failure,retryAfter);
}
