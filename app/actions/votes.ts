'use server';
import {revalidatePath} from 'next/cache';
import {createSupabaseServerClient} from '@/lib/supabase/server';
import {loadPublicListing} from '@/lib/community-server';
import {decodeVote,processVote,VoteError,type VoteSnapshot} from '@/lib/votes';
export type VoteResult={ok:true;state:VoteSnapshot}|{ok:false;reason:'auth'|'ineligible'|'unavailable'};
export async function setListingVote(id:unknown,requested:unknown):Promise<VoteResult>{
  try{
    const db=await createSupabaseServerClient();
    const state=await processVote(id,requested,{
      session:async()=>{const {data:{user},error}=await db.auth.getUser();return error?null:user?.id??null;},
      listing:loadPublicListing,
      write:async(listingId,value)=>{
        const {data,error}=await db.rpc('set_community_vote',{p_listing:listingId,p_vote:value});
        if(error)throw new VoteError('unavailable');
        return decodeVote(data?.[0],true);
      },
    });
    revalidatePath('/login');revalidatePath('/listings');revalidatePath(`/listings/${id}`);
    return {ok:true,state};
  }catch(error){return {ok:false,reason:error instanceof VoteError&&error.reason==='auth'?'auth':error instanceof VoteError&&['invalid','ineligible'].includes(error.reason)?'ineligible':'unavailable'};}
}
