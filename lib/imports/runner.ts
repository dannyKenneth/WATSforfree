import {parseSource,planCandidate,torontoJobKey,type Source,type Candidate,type Known,type Decision} from './core.ts';
export type ImportReport={jobKey:string;successes:string[];decisions:Decision[];failures:{sourceId:string;code:string;retryAfter:number}[];metrics:Record<string,number>};
export async function collectImports(sources:Source[],fetcher:(s:Source)=>Promise<string>,known:Known[]=[],at=new Date()):Promise<ImportReport>{
  const report:ImportReport={jobKey:torontoJobKey(at),successes:[],decisions:[],failures:[],metrics:{publish:0,hold:0,merge:0,skip:0,cancel:0,failed:0,manual:0}};
  const seen=[...known];
  for(const source of sources){
    if(!source.enabled||!source.access_approved||source.kind==='manual'){report.metrics.manual++;continue;}
    try{
      const body=await fetcher(source);const candidates=parseSource(body,source,at);
      if(!candidates.length&&source.kind!=='verified-json')throw Error('no_structured_events');
      report.successes.push(source.id);
      for(const candidate of candidates){
        const decision=planCandidate(candidate,seen);report.decisions.push(decision);report.metrics[decision.action]++;
        seen.push({...candidate,adminControlled:false,rejected:false});
      }
    }catch(error){
      const code=error instanceof Error&&/^[a-z0-9_]+$/.test(error.message)?error.message:'source_failure';
      const retryAfter=error&&typeof error==='object'&&'retryAfter'in error?Number(error.retryAfter)||3600:3600;
      report.failures.push({sourceId:source.id,code,retryAfter});report.metrics.failed++;
    }
  }
  return report;
}
export function safeImportMetrics(report:ImportReport){return {jobKey:report.jobKey,...report.metrics};}
export type ImportBatch={sourceId:string;candidates:Candidate[]};
