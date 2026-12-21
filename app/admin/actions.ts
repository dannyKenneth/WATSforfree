'use server';
import {revalidatePath} from 'next/cache';
import {requireListingAdmin} from '@/lib/admin-server';
import {processReview} from '@/lib/submissions';
export interface ReviewState {error:string|null;saved:boolean}
export async function reviewSubmission(_previous:ReviewState,form:FormData):Promise<ReviewState>{
  try{
    await processReview(form,async()=>{
      const db=await requireListingAdmin();
      return async command=>{
        const {error}=await db.rpc('moderate_listing',{p_target:command.target,p_id:command.id,p_version:command.version,p_action:command.action,p_fields:command.row,p_note:command.note,p_confirmed:command.confirmed});
        if(error)throw new Error('Review not saved');
      };
    });
    revalidatePath('/admin');revalidatePath('/login');revalidatePath('/listings','layout');
    return {error:null,saved:true};
  }catch{return {error:'Not saved. Confirm admin access, eligible pricing, dates, location and review fields; reload if another reviewer changed this record.',saved:false};}
}
