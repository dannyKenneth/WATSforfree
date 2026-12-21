import Link from 'next/link';
import {notFound} from 'next/navigation';
import {requireListingAdmin} from '@/lib/admin-server';
import ReviewForm from '@/components/ReviewForm';
export const dynamic='force-dynamic';
export default async function ReviewPage({params}:{params:Promise<{target:string;id:string}>}){
  let db;try{db=await requireListingAdmin();}catch{return <main className="p-8">Admin access required. <Link href="/login" className="underline">Sign in</Link></main>;}
  const {target,id}=await params;
  if(!['submission','listing'].includes(target)||!/^[a-f0-9-]{36}$/i.test(id))return notFound();
  const result=await db.from(target==='submission'?'listing_submissions':'community_listings').select('*').eq('id',id).maybeSingle();
  if(result.error) return <main role="alert" className="p-8">Review unavailable. Reload to retry.</main>;
  if(!result.data)return notFound();
  if(target==='submission'&&result.data.listing_id) return <main className="mx-auto max-w-4xl p-6"><h1 className="text-2xl">Submission review history</h1><p className="my-4">This submission has a linked listing. Manage that listing to avoid conflicting review versions.</p><Link className="text-amber-200 underline" href={`/admin/listing/${result.data.listing_id}`}>Manage listing</Link><details className="my-6"><summary>Private original evidence and provenance</summary><pre className="whitespace-pre-wrap break-words">{JSON.stringify({original:result.data.original_fields,candidate:result.data.fields,provenance:result.data.provenance,note:result.data.internal_note},null,2)}</pre></details></main>;
  let privateDetails=null;
  if(target==='listing'){
    const privateResult=await db.from('community_listing_private').select('admin_notes,submitter_data,provenance,source_evidence').eq('listing_id',id).maybeSingle();
    if(privateResult.error)return <main role="alert">Private review details unavailable.</main>;
    privateDetails=privateResult.data;
  }
  return <main className="mx-auto max-w-4xl p-6"><Link href="/admin" className="text-amber-200 underline">Back to queue</Link><h1 className="my-6 text-3xl font-semibold">Review {target}</h1><ReviewForm target={target as 'listing'|'submission'} record={result.data} privateDetails={privateDetails}/></main>;
}
