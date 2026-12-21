'use server';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {requireListingAdmin} from '@/lib/admin-server';
import {validateManualOffers} from '@/lib/sponsor/core';
import {runSponsorRefresh} from '@/lib/sponsor/server';
function invalidate(){
  revalidatePath('/admin/sponsor');revalidatePath('/login');revalidatePath('/listings');
}
export async function refreshSponsorAction(form:FormData){
  let state='failed';
  try{
    const db=await requireListingAdmin();
    const key=String(form.get('key')??'');
    if(!/^[a-f0-9-]{36}$/i.test(key))throw Error('invalid_key');
    if(form.get('resume')==='yes'){
      const {data,error}=await db.rpc('sponsor_admin',{p_action:'resume'});
      if(error||data.state!=='resumed')throw Error('resume_failed');
    }
    state=(await runSponsorRefresh(key)).state;
  }catch{/* Generic result only; never log submitted values or credentials. */}
  invalidate();redirect('/admin/sponsor?result='+encodeURIComponent(state));
}
export async function manualSponsorSnapshot(form:FormData){
  let state='failed';
  try{
    const db=await requireListingAdmin();
    if(form.get('confirmed')!=='on')throw Error('verification_required');
    const raw=String(form.get('offers')??'');if(raw.length>500000)throw Error('too_large');
    const offers=validateManualOffers(JSON.parse(raw)),note=String(form.get('note')??'').trim();
    if(note.length<10||note.length>2000)throw Error('verification_note_required');
    const {error}=await db.rpc('sponsor_admin',{p_action:'manual',p_offers:offers,p_note:note});
    if(error)throw Error('save_failed');state='saved';
  }catch{/* No raw payload logging. */}
  invalidate();redirect('/admin/sponsor?result='+state);
}
export async function hideSponsorOffers(){
  let state='failed';
  try{const db=await requireListingAdmin();const {error}=await db.rpc('sponsor_admin',{p_action:'hide'});if(!error)state='hidden';}catch{}
  invalidate();redirect('/admin/sponsor?result='+state);
}
