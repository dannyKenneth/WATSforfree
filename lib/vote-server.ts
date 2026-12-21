import 'server-only';
import {createSupabaseServerClient} from '@/lib/supabase/server';
import {hasVoting,decodeVote,type VoteSnapshot} from './votes';
import type {PublicListing} from './community';
export async function loadVoteStates(listings:PublicListing[]):Promise<Record<string,VoteSnapshot>>{
  const states:Record<string,VoteSnapshot>={};
  const ids=listings.filter(hasVoting).map(l=>l.id);
  if(!ids.length)return states;
  try{
    const db=await createSupabaseServerClient();
    const {data:{user},error}=await db.auth.getUser();
    const signedIn=!!user&&!error;
    for(let offset=0;offset<ids.length;offset+=200){
      const {data,error:readError}=await db.rpc('community_vote_summary',{p_ids:ids.slice(offset,offset+200)});
      if(readError)continue;
      for(const row of data??[])states[row.listing_id]=decodeVote(row,signedIn);
    }
  }catch{/* An unapplied migration never makes the listing itself unavailable. */}
  return states;
}
