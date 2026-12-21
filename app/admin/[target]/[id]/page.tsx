import Link from 'next/link';
import {notFound} from 'next/navigation';
import {requireListingAdmin} from '@/lib/admin-server';
import ReviewForm from '@/components/ReviewForm';
import CandidateResolutionForm from '@/components/CandidateResolutionForm';
export const dynamic='force-dynamic';
export default async function ReviewPage({params}:{params:Promise<{target:string;id:string}>}){
  let db;try{db=await requireListingAdmin();}catch{return <main className="p-8">Admin access required. <Link href="/login" className="underline">Sign in</Link></main>;}
  const {target,id}=await params;
  if(!['submission','listing'].includes(target)||!/^[a-f0-9-]{36}$/i.test(id))return notFound();
  const result=target==='submission'?await db.from('listing_submissions').select('*').eq('id',id).maybeSingle():await db.rpc('admin_listing_record',{p_id:id});
  if(result.error) return <main role="alert" className="p-8">Review unavailable. Reload to retry.</main>;
  if(!result.data)return notFound();
  if(target==='submission'&&result.data.listing_id){
    const linked=await db.rpc('admin_listing_record',{p_id:result.data.listing_id});
    if(linked.error||!linked.data)return <main role="alert">Linked listing unavailable; reload before resolving this candidate.</main>;
    return <main className="mx-auto max-w-4xl p-6"><Link className="text-amber-200 underline" href="/admin">Back to queue</Link><h1 className="my-6 text-2xl">Linked candidate review</h1>
      <p>Status: {result.data.status}. Linked post: {linked.data.title} ({linked.data.publication_status}).</p>
      <Link className="my-4 inline-block text-amber-200 underline" href={'/admin/listing/'+result.data.listing_id}>Edit and review the existing post</Link>
      <details className="my-6" open><summary>Private candidate details and provenance</summary><pre className="overflow-auto whitespace-pre-wrap break-words">{JSON.stringify({candidate:result.data.fields,original:result.data.original_fields,provenance:result.data.provenance,note:result.data.internal_note},null,2)}</pre></details>
      {result.data.status==='pending'&&<CandidateResolutionForm id={id} version={result.data.revision} listingVersion={linked.data.moderation_version}/>}
    </main>;
  }
  let privateDetails=null;
  if(target==='listing'){
    const privateResult=await db.from('community_listing_private').select('admin_notes,submitter_data,provenance,source_evidence').eq('listing_id',id).maybeSingle();
    if(privateResult.error)return <main role="alert">Private review details unavailable.</main>;
    privateDetails=privateResult.data;
  }
  return <main className="mx-auto max-w-4xl p-6"><Link href="/admin" className="text-amber-200 underline">Back to queue</Link><h1 className="my-6 text-3xl font-semibold">Review {target}</h1><ReviewForm target={target as 'listing'|'submission'} record={result.data} privateDetails={privateDetails}/></main>;
}
