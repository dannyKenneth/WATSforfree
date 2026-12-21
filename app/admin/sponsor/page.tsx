import Link from 'next/link';
import {randomUUID} from 'node:crypto';
import {requireListingAdmin} from '@/lib/admin-server';
import {SPONSOR_URL} from '@/lib/sponsor/public';
import {refreshSponsorAction,manualSponsorSnapshot,hideSponsorOffers} from './actions';
export const dynamic='force-dynamic';
export const maxDuration=60;
export default async function SponsorAdmin({searchParams}:{searchParams:Promise<{result?:string}>}){
  let db;try{db=await requireListingAdmin();}catch{return <main className="p-8">Admin access required. <Link className="underline" href="/login">Sign in</Link></main>;}
  const {result}=await searchParams;
  const [control,runs,offers]=await Promise.all([
    db.from('sponsor_control').select('enabled,access_approved,permission_note,mode,healthy,verified_at,verified_until,last_error,next_attempt_at').eq('id',1).maybeSingle(),
    db.from('sponsor_runs').select('job_key,status,attempts,started_at,finished_at,metrics').order('started_at',{ascending:false}).limit(20),
    db.from('sponsor_offers').select('id,title,terms,conditions,valid_from,valid_until,active,verified_at,verified_until').order('position'),
  ]);
  const button='min-h-11 rounded border border-amber-300/50 px-4 py-2 text-amber-200 focus-visible:outline-2 focus-visible:outline-amber-400';
  return <main className="mx-auto max-w-5xl space-y-8 px-6 py-10">
    <Link className="text-amber-200 underline" href="/admin">Moderation queue</Link>
    <h1 className="text-3xl font-semibold">Chef On Call sponsor offers</h1>
    <p><a className="text-amber-200 underline" href={SPONSOR_URL} target="_blank" rel="noopener noreferrer">Verify the official student deals page</a>. Use Waterloo only. Never enter unpublished offers, coupon codes, private contacts or invented conditions.</p>
    {result&&<p role="status">Result: {['finished','failed','saved','hidden','disabled','manual','unapproved','overlap','duplicate','backoff','retry_limit'].includes(result)?result:'complete'}</p>}
    {(control.error||runs.error||offers.error)&&<p role="alert">Sponsor storage is unavailable. Apply the migration to your local database before testing writes.</p>}
    <section className="space-y-4"><h2 className="text-xl font-semibold">Refresh from the official page</h2><p>Normal checks run daily after owner activation. A manual snapshot pauses automatic replacement until you explicitly resume. Failed fetches hide cards; the official link remains.</p>
      <form action={refreshSponsorAction} className="space-y-4"><input type="hidden" name="key" value={randomUUID()}/>
        <label className="flex gap-3"><input type="checkbox" name="resume" value="yes"/>Resume automatic sync if a manual snapshot is active</label>
        <button className={button}>Refresh Waterloo offers now</button>
      </form>
      <form action={hideSponsorOffers}><button className={button}>Hide sponsor cards and show link only</button></form>
    </section>
    <section className="space-y-4"><h2 className="text-xl font-semibold">Authorized manual snapshot</h2>
      <p>Replace the complete Waterloo snapshot after checking the official page or receiving documented sponsor authorization. Missing deals are retired. An empty array confirms no offers. Every snapshot expires after 30 hours unless reverified. Use exact stated dates as ISO timestamps with offsets; leave dates null when unstated. Codes stay on the sponsor site.</p>
      <p className="text-sm">Each object needs a stable sponsor offer id, title, terms, conditions, valid_from and valid_until. No other fields are accepted. See docs/sponsor-offers.md for the schema.</p>
      <form action={manualSponsorSnapshot} className="space-y-4">
        <label className="grid gap-2">Complete verified offers (JSON)<textarea name="offers" required maxLength={500000} rows={12} defaultValue="[]" className="w-full rounded border border-white/30 bg-slate-950 p-3 font-mono text-sm focus-visible:outline-2 focus-visible:outline-amber-400"/></label>
        <label className="grid gap-2">Private verification / authorization note<textarea name="note" required minLength={10} maxLength={2000} rows={3} className="rounded border border-white/30 bg-slate-950 p-3"/></label>
        <label className="flex items-start gap-3"><input name="confirmed" type="checkbox" required/>I am authorized to publish this complete Waterloo snapshot, verified every term and stated date against the official source, and included no codes.</label>
        <button className={button}>Save verified manual snapshot</button>
      </form>
    </section>
    <section><h2 className="text-xl font-semibold">Sync status</h2><pre className="overflow-auto whitespace-pre-wrap break-words text-sm">{JSON.stringify(control.data,null,2)}</pre></section>
    <section><h2 className="text-xl font-semibold">Stored offers (includes retired records)</h2><pre className="overflow-auto whitespace-pre-wrap break-words text-sm">{JSON.stringify(offers.data??[],null,2)}</pre></section>
    <section><h2 className="text-xl font-semibold">Recent refreshes</h2><pre className="overflow-auto whitespace-pre-wrap break-words text-sm">{JSON.stringify(runs.data??[],null,2)}</pre></section>
  </main>;
}
