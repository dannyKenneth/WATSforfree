import {randomUUID} from 'node:crypto';
import Link from 'next/link';
import {requireListingAdmin} from '@/lib/admin-server';
import {addSourceLead,manualImportRun} from './actions';
export const dynamic='force-dynamic';
export const maxDuration=60;
export default async function Imports({searchParams}:{searchParams:Promise<{result?:string}>}){
  let db;try{db=await requireListingAdmin();}catch{return <main className="p-8">Admin access required. <Link href="/login" className="underline">Sign in</Link></main>;}
  const {result}=await searchParams;
  const [runs,sources,stale]=await Promise.all([
    db.from('import_runs').select('id,job_key,status,attempts,metrics,started_at').order('started_at',{ascending:false}).limit(30),
    db.from('import_sources').select('id,kind,enabled,access_approved,publish_approved,last_success_at,last_error,next_attempt_at').order('id'),
    db.from('import_items').select('id,review_reason,listing_id,submission_id,fields').eq('needs_review',true).limit(100),
  ]);
  const input='block w-full rounded border border-white/30 bg-slate-950 p-3';
  return <main className="mx-auto max-w-5xl space-y-6 p-6"><Link href="/admin" className="text-amber-200 underline">Moderation queue</Link><h1 className="text-3xl">Daily imports</h1>
    {result&&<p role="status">Last action: {['finished','disabled','duplicate','overlap','failed','not-saved','retry_limit','backoff'].includes(result)?result:'complete'}</p>}
    <section><h2 className="text-xl">Submit a source lead manually</h2><p className="my-3">Search and social posts are leads. No URL is fetched by this form; verify public organizer evidence and permission before approval.</p>
      <form action={addSourceLead} className="grid gap-4"><label>Public source URL<input className={input} name="url" type="url" required maxLength={2000}/></label><label>Discovery channel<select className={input} name="channel">{['wat2do','google','instagram','linkedin','facebook','campus','organizer'].map(v=><option key={v}>{v}</option>)}</select></label><label>Occurrence hint (date/series; distinguish recurring occurrences)<input className={input} name="hint" maxLength={100}/></label><label>Internal review note<textarea className={input} name="note" maxLength={2000}/></label><button className="min-h-12 rounded bg-amber-400 px-4 py-3 font-semibold text-slate-950">Queue for review</button></form></section>
    <section><h2 className="text-xl">Protected manual run</h2><p className="my-3">Uses only approved enabled sources. Disabled until the owner configures and activates the pipeline. No dry-run writes occur from the local CLI.</p><form action={manualImportRun}><input type="hidden" name="key" value={randomUUID()}/><button className="min-h-12 rounded border border-white/30 px-4 py-3">Run approved sources</button></form></section>
    {(runs.error||sources.error||stale.error)&&<p role="alert">Import tables unavailable; apply the migration to your local database first.</p>}
    <section><h2 className="text-xl">Source status</h2><pre className="overflow-auto whitespace-pre-wrap break-words text-sm">{JSON.stringify(sources.data??[],null,2)}</pre></section>
    <section><h2 className="text-xl">Needs review / stale sources</h2><ul>{stale.data?.map(row=><li key={row.id} className="my-3">{row.review_reason} {row.submission_id?<Link className="text-amber-200 underline" href={`/admin/submission/${row.submission_id}`}>Review candidate</Link>:row.listing_id?<Link className="text-amber-200 underline" href={`/admin/listing/${row.listing_id}`}>Review listing</Link>:null}<details><summary>Latest source candidate (private)</summary><pre className="overflow-auto whitespace-pre-wrap break-words text-sm">{JSON.stringify(row.fields,null,2)}</pre></details></li>)}</ul></section>
    <section><h2 className="text-xl">Recent run metrics</h2><pre className="overflow-auto whitespace-pre-wrap break-words text-sm">{JSON.stringify(runs.data??[],null,2)}</pre></section>
  </main>;
}
