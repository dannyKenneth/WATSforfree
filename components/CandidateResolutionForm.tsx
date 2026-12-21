'use client';
import {useActionState,useEffect} from 'react';
import {useRouter} from 'next/navigation';
import {resolveCandidate} from '@/app/admin/actions';
export default function CandidateResolutionForm({id,version,listingVersion}:{id:string;version:number;listingVersion:number}){
  const [state,action,pending]=useActionState(resolveCandidate,{error:null,saved:false});
  const router=useRouter();
  useEffect(()=>{if(state.saved)router.refresh();},[state,router]);
  return <form action={action} className="my-6 space-y-4">
    <input type="hidden" name="id" value={id}/><input type="hidden" name="version" value={version}/><input type="hidden" name="listing_version" value={listingVersion}/>
    <p>Resolve this candidate while keeping the linked post’s current details and publication state. To apply corrected details, edit and review the linked post separately.</p>
    <label className="grid gap-2">Internal resolution note<textarea name="note" required maxLength={3000} rows={3} className="rounded border border-white/30 bg-slate-950 p-3 focus-visible:outline-2 focus-visible:outline-amber-400"/></label>
    <label className="flex items-start gap-3"><input name="confirmed" type="checkbox" required/>I compared the candidate and linked post, and understand this action keeps the existing post unchanged.</label>
    <div className="flex flex-wrap gap-3">{(['merge','reject'] as const).map(value=><button key={value} name="action" value={value} disabled={pending} className="min-h-12 rounded border border-amber-300/50 px-4 py-3 text-amber-200 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-50">{value==='merge'?'Keep existing post and merge provenance':'Reject this candidate only'}</button>)}</div>
    {state.error&&<p role="alert">{state.error}</p>}{state.saved&&<p role="status">Candidate resolved.</p>}
  </form>;
}
