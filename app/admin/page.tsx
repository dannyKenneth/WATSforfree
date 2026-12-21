import Link from 'next/link';
import {requireListingAdmin} from '@/lib/admin-server';
export const dynamic='force-dynamic';
export default async function AdminQueue({searchParams}:{searchParams:Promise<{view?:string;page?:string}>}){
  let db;
  try{db=await requireListingAdmin();}catch{return <main className="p-8"><h1 className="text-2xl">Admin access required</h1><p className="my-4">Sign in with an individually authorized account.</p><Link href="/login" className="text-amber-200 underline">Sign in</Link></main>;}
  const {view,page:pageValue}=await searchParams;
  const page=Math.max(0,Math.min(10000,Number.parseInt(pageValue??'0',10)||0));
  const all=view==='all';
  const submissionQuery=db.from('listing_submissions').select('id,origin,status,received_at,fields');
  const listingQuery=db.from('community_listings').select('id,title,publication_status');
  const [submissions,listings]=await Promise.all([
    (all?submissionQuery:submissionQuery.eq('status','pending')).order('received_at',{ascending:false}).order('id').range(page*50,page*50+49),
    (all?listingQuery:listingQuery.in('publication_status',['pending','draft','unpublished'])).order('created_at',{ascending:false}).order('id').range(page*50,page*50+49),
  ]);
  if(submissions.error||listings.error) return <main className="p-8" role="alert">Review queue unavailable. Check the local moderation migration and try again.</main>;
  return <main className="mx-auto max-w-5xl p-6"><h1 className="text-3xl font-semibold">Moderation queue</h1><p className="my-4">50 entries per queue per page. The default view prioritizes pending review. Import candidates use the same review flow.</p>
    <nav className="flex flex-wrap gap-5 text-amber-200 underline"><Link href="/admin/sponsor">Chef On Call sponsor</Link><Link href="/admin/imports">Imports and source leads</Link><Link href="/admin">Pending review</Link><Link href="/admin?view=all">All states</Link>{page>0&&<Link href={`/admin?view=${all?'all':'pending'}&page=${page-1}`}>Previous page</Link>}<Link href={`/admin?view=${all?'all':'pending'}&page=${page+1}`}>Next page</Link></nav>
    <h2 className="mt-8 text-xl">Submissions and import candidates</h2><ul className="divide-y divide-white/20">{submissions.data?.map(row=><li key={row.id} className="py-4"><Link className="text-amber-200 underline" href={`/admin/submission/${row.id}`}>{String(row.fields?.title??'Untitled candidate')}</Link><p className="text-sm">{row.origin} · {row.status} · {row.received_at}</p></li>)}</ul>{!submissions.data?.length&&<p className="py-4">No submissions yet.</p>}
    <h2 className="mt-8 text-xl">Existing listings and pending listing candidates</h2><ul className="divide-y divide-white/20">{listings.data?.map(row=><li key={row.id} className="py-4"><Link className="text-amber-200 underline" href={`/admin/listing/${row.id}`}>{row.title}</Link> · {row.publication_status}</li>)}</ul>
  </main>;
}
