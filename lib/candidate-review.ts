export type CandidateResolution={id:string;version:number;listingVersion:number;action:'merge'|'reject';note:string};
export async function processCandidateResolution(form:FormData,authorize:()=>Promise<(command:CandidateResolution)=>Promise<void>>){
  const commit=await authorize();
  const id=String(form.get('id')??''),version=Number(form.get('version')),listingVersion=Number(form.get('listing_version'));
  const action=form.get('action'),note=String(form.get('note')??'').trim();
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)
    ||!Number.isSafeInteger(version)||version<0||!Number.isSafeInteger(listingVersion)||listingVersion<0
    ||!['merge','reject'].includes(String(action))||!note||note.length>3000||form.get('confirmed')!=='on')throw Error('Invalid candidate resolution');
  await commit({id,version,listingVersion,action:action as CandidateResolution['action'],note});
}
