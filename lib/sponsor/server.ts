import 'server-only';
import {createSupabaseServerClient} from '@/lib/supabase/server';
import {getSupabasePublicConfig} from '@/lib/supabase/config';
import {fetchPermittedSource} from '@/lib/imports/fetch';
import {torontoJobKey} from '@/lib/imports/core';
import {refreshSponsor} from './refresh';
import {visibleSponsorOffers,type StoredSponsorOffer,SPONSOR_URL} from './core';

export async function loadSponsorOffers(){
  if(!getSupabasePublicConfig())return [];
  try{
    const db=await createSupabaseServerClient();
    const current=await db.rpc('sponsor_is_current');
    if(current.error||current.data!==true)return [];
    const {data,error}=await db.from('sponsor_offers')
      .select('id,title,terms,conditions,valid_from,valid_until,position,active,verified_at,verified_until').order('position');
    return error?[]:visibleSponsorOffers(data as StoredSponsorOffer[],true);
  }catch{return [];}
}
export async function runSponsorRefresh(manualKey?:string){
  if(process.env.SPONSOR_SYNC_ENABLED!=='true'||!process.env.SPONSOR_DB_TOKEN)return {state:'disabled'};
  const db=await createSupabaseServerClient();
  const invoke=async(op:string,run:string|null,lease:string|null,payload:unknown)=>{
    const {data,error}=await db.rpc('sponsor_job',{p_token:process.env.SPONSOR_DB_TOKEN,p_op:op,p_run:run,p_lease:lease,p_payload:payload});
    if(error)throw Error('sponsor_storage_unavailable');
    return data;
  };
  return refreshSponsor({
    claim:key=>invoke('claim',null,null,{jobKey:key}),
    finish:(run,lease,snapshot,failure,retryAfter)=>invoke('finish',run,lease,{snapshot,failure,retryAfter}),
  },url=>fetchPermittedSource({id:'chef-on-call',url,kind:'jsonld',enabled:true,access_approved:true,publish_approved:false,official:true,
    permission_note:'Owner-approved public-page sponsor refresh; approval checked by sponsor_job claim',organizers:[]}),
  manualKey?'manual:'+manualKey:torontoJobKey());
}
export {SPONSOR_URL};
