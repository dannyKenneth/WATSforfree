'use client';
import Link from 'next/link';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {setListingVote} from '@/app/actions/votes';
import {voteIntent,type VoteSnapshot,type VoteValue} from '@/lib/votes';

export default function VoteControl({id,title,initial}:{id:string;title:string;initial?:VoteSnapshot}){
  const [state,setState]=useState(initial),[pending,setPending]=useState(false),[error,setError]=useState(''),[reauth,setReauth]=useState(false);
  const lock=useRef(false);const router=useRouter();
  const signIn=`/login?next=${encodeURIComponent(`/listings/${id}`)}`;
  async function vote(value:VoteValue){
    if(lock.current)return;lock.current=true;setPending(true);setError('');
    // No optimistic state change: rejected requests leave the confirmed score/selection intact.
    try{
      const result=await setListingVote(id,value);
      if(result.ok){setState(result.state);router.refresh();}
      else{setReauth(result.reason==='auth');setError(result.reason==='auth'?'Sign in again to vote.':result.reason==='ineligible'?'This listing is no longer eligible for voting.':'Your vote was not saved. Please retry.');}
    }catch{setError('Your vote was not saved. Please retry.');}
    finally{lock.current=false;setPending(false);}
  }
  const button='min-h-11 rounded border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400 disabled:opacity-50';
  return <section aria-label={`Community votes for ${title}`} className="mt-5 border-t border-white/20 pt-4">
    {state?<p className="text-sm" role="status">Community score: {state.score} · Your vote: {state.ownVote===1?'upvote':state.ownVote===-1?'downvote':'none'}</p>:<p className="text-sm" role="status">Voting is temporarily unavailable.</p>}
    {state?.signedIn&&!reauth?<div className="mt-3 flex flex-wrap gap-3" aria-busy={pending}>
      <button className={`${button} ${state.ownVote===1?'border-amber-400 bg-amber-400 text-slate-950':'border-white/30'}`} type="button" disabled={pending} aria-pressed={state.ownVote===1} aria-label={state.ownVote===1?`Remove upvote for ${title}`:`Upvote ${title}`} onClick={()=>vote(voteIntent(state.ownVote,1))}>Upvote</button>
      <button className={`${button} ${state.ownVote===-1?'border-amber-400 bg-amber-400 text-slate-950':'border-white/30'}`} type="button" disabled={pending} aria-pressed={state.ownVote===-1} aria-label={state.ownVote===-1?`Remove downvote for ${title}`:`Downvote ${title}`} onClick={()=>vote(voteIntent(state.ownVote,-1))}>Downvote</button>
      {state.ownVote!==0&&<button className={`${button} border-white/30`} type="button" disabled={pending} onClick={()=>vote(0)} aria-label={`Remove your vote for ${title}`}>Remove vote</button>}
    </div>:state&&<Link className="mt-3 inline-block py-2 text-sm text-amber-200 underline focus-visible:outline-2 focus-visible:outline-amber-400" href={signIn}>Sign in to vote — return to this listing</Link>}
    {pending&&<p role="status" className="mt-2 text-sm">Saving vote…</p>}{error&&<p role="alert" className="mt-2 text-sm text-amber-200">{error}</p>}
    <p className="mt-3 text-xs text-slate-300">Votes are community feedback, not proof of availability. Check the organizer’s details before travelling.</p>
  </section>;
}
