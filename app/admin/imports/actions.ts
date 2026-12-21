'use server';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {requireListingAdmin} from '@/lib/admin-server';
import {canonicalURL} from '@/lib/imports/core';
import {runImports} from '@/lib/imports/server';
export async function addSourceLead(form:FormData){
  let id:string|null=null;
  try{
    const db=await requireListingAdmin();
    const url=canonicalURL(String(form.get('url')??''));
    const channel=String(form.get('channel')??'organizer'),hint=String(form.get('hint')??'').slice(0,100),note=String(form.get('note')??'').slice(0,2000);
    if(!['wat2do','google','instagram','linkedin','facebook','campus','organizer'].includes(channel))throw Error('invalid_channel');
    const {data,error}=await db.rpc('add_import_lead',{p_url:url,p_channel:channel,p_hint:hint,p_note:note});
    if(error)throw Error('unavailable');id=data;
  }catch{redirect('/admin/imports?result=not-saved');}
  revalidatePath('/admin');redirect(`/admin/submission/${id}`);
}
export async function manualImportRun(form:FormData){
  let state='failed';
  try{await requireListingAdmin();const key=String(form.get('key')??'');if(!/^[a-f0-9-]{36}$/i.test(key))throw Error('invalid_key');const result=await runImports(key);state=String(result.state);}catch{/* generic state only */}
  revalidatePath('/admin/imports');revalidatePath('/admin');revalidatePath('/login');
  redirect(`/admin/imports?result=${encodeURIComponent(state)}`);
}
