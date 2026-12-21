'use client';
import {useActionState,useEffect} from 'react';
import {useRouter} from 'next/navigation';
import {reviewSubmission} from '@/app/admin/actions';

type Data=Record<string,unknown>;
const inputClass='block w-full rounded border border-white/30 bg-slate-950 p-3 text-white focus-visible:outline-2 focus-visible:outline-amber-400';
function value(v:unknown){return v===null||v===undefined?'':String(v);}
function localDate(v:unknown){
  const date=new Date(value(v));if(!Number.isFinite(date.getTime()))return {day:'',time:''};
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).map(p=>[p.type,p.value]));
  return {day:`${parts.year}-${parts.month}-${parts.day}`,time:`${parts.hour}:${parts.minute}`};
}
export default function ReviewForm({target,record,privateDetails}:{target:'submission'|'listing';record:Data;privateDetails:Data|null}){
  const [state,action,pending]=useActionState(reviewSubmission,{error:null,saved:false});
  const router=useRouter();
  useEffect(()=>{if(state.saved)router.refresh();},[state,router]);
  const r=(target==='submission'?record.fields:record) as Data;
  const start=localDate(r.starts_at),end=localDate(r.ends_at);
  const requested=r.recurring_schedule??(record.original_fields as Data|null)?.recurring_schedule;
  const defaults:Data={...r,venue:r.venue??r.location,address:r.address??r.venue_address,
    start_date:r.start_date??start.day,start_time:r.start_time??start.time,end_date:r.end_date??end.day,end_time:r.end_time??end.time,
    what_is_free:r.what_is_free??r.summary,conditions:r.conditions??r.price_conditions,
    pricing:r.pricing??r.pricing_type,source_link:r.source_link??r.source_url};
  const field=(name:string,label:string,type='text',required=true)=><label key={name} className="grid gap-2 text-sm">{label}<input className={inputClass} name={name} type={type} step={type==='number'?'any':undefined} defaultValue={value(defaults[name])} required={required} maxLength={name==='source_link'?2000:['title','organizer'].includes(name)?160:name==='venue'?240:400}/></label>;
  const area=(name:string,label:string,required=false)=><label key={name} className="grid gap-2 text-sm">{label}<textarea className={inputClass} name={name} defaultValue={value(defaults[name])} rows={3} maxLength={name==='conditions'?2000:name==='eligibility'?1000:name==='availability_notes'?1500:3000} required={required}/></label>;
  const select=(name:string,label:string,options:string[],fallback:string)=><label key={name} className="grid gap-2 text-sm">{label}<select className={inputClass} name={name} defaultValue={value(defaults[name])||fallback}>{options.map(v=><option key={v} value={v}>{v}</option>)}</select></label>;
  return <>
    <p className="mb-6">Status: {value(record.status??record.publication_status)}. Saving corrections to a published record unpublishes it until you approve again.</p>
    <details className="my-6 rounded border border-white/20 p-4"><summary className="cursor-pointer">Private provenance and original evidence</summary><pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words text-sm">{JSON.stringify({provenance:record.provenance??privateDetails?.provenance,original:record.original_fields,evidence:privateDetails?.source_evidence},null,2)}</pre><p className="mt-4">Private clarification contact: {value(r.private_contact??(privateDetails?.submitter_data as Data|null)?.contact)||'Not provided'}</p></details>
    <form action={action} className="space-y-5">
      <input type="hidden" name="target" value={target}/><input type="hidden" name="id" value={value(record.id)}/><input type="hidden" name="version" value={value(record.revision??record.moderation_version)}/>
      <input type="hidden" name="recurring_schedule" value={value(requested)}/>
      <input type="hidden" name="source_record_id" value={value(r.source_record_id??record.submission_key)}/>
      <div className="grid gap-5 sm:grid-cols-2">{field('title','Title')}{field('organizer','Organizer/group')}{select('category','Category',['food','merch','supplies'],'food')}{select('campus','Campus',['waterloo','laurier','community'],'waterloo')}{field('venue','Exact venue')}{field('address','Address')}{field('start_date','Start/series start date (Toronto)','date')}{field('start_time','Start time','time')}{field('end_date','End/series end date (Toronto)','date')}{field('end_time','End time','time')}{select('pricing','Advertised item pricing',['free','pwyc','other','unclear'],'unclear')}{select('availability','Availability',['unknown','available','unavailable'],'unknown')}</div>
      {area('what_is_free','What is free / summary',true)}{area('conditions','Price and redemption conditions',true)}{area('eligibility','Eligibility / student ID / RSVP')}{area('availability_notes','Availability notes')}
      <label className="flex items-start gap-3"><input className="mt-1" type="checkbox" name="requires_purchase" defaultChecked={r.requires_purchase===true}/>Requires another purchase (ineligible for publication)</label>
      <label className="flex items-start gap-3"><input className="mt-1" type="checkbox" name="requires_paid_ticket" defaultChecked={r.requires_paid_ticket===true}/>Requires a paid ticket (ineligible for publication)</label>
      {field('source_link','Source link','url')}
      {/^https?:\/\//.test(value(defaults.source_link))&&<a className="inline-block text-amber-200 underline" href={value(defaults.source_link)} target="_blank" rel="noopener noreferrer">Open source evidence in a new tab</a>}
      {requested ? <p className="rounded border border-white/20 p-4">Requested recurring schedule (verify before converting): {value(requested)}</p>:null}
      <label className="grid gap-2 text-sm">Verified recurring schedule JSON (blank for one-off)<textarea className={inputClass} rows={5} maxLength={6000} name="recurrence" defaultValue={r.recurrence?JSON.stringify(r.recurrence,null,2):''}/><span>Use start_date/end_date, start_time/end_time, frequency, weekdays, excluded_dates and closures. See docs/listing-foundation.md. Do not approve an unconverted recurring request as a one-off.</span></label>
      {requested ? <label className="flex items-start gap-3"><input type="checkbox" name="one_off_confirmed"/>I checked the requested recurrence and confirmed this is actually a one-off (otherwise provide recurrence JSON).</label>:null}
      <div className="grid gap-5 sm:grid-cols-2">{field('latitude','Exact latitude (optional)','number',false)}{field('longitude','Exact longitude (optional)','number',false)}</div>
      <label className="flex items-start gap-3"><input className="mt-1" type="checkbox" name="location_confirmed"/>I verified these exact coordinates against the venue. Leave coordinates blank when unknown.</label>
      <label className="flex items-start gap-3"><input className="mt-1" type="checkbox" name="confirmed"/>I verified the source, venue, dates, eligibility and pricing. The advertised food/item itself is Free or Pay what you can, without a required purchase or paid ticket.</label>
      <label className="grid gap-2 text-sm">Internal note (required for rejection; never public)<textarea className={inputClass} name="internal_note" maxLength={3000} rows={3} defaultValue={value(record.internal_note??privateDetails?.admin_notes)}/></label>
      {state.error&&<p role="alert" className="text-amber-200">{state.error}</p>}{state.saved&&<p role="status">Review saved. Current state and version have been refreshed.</p>}
      <div className="flex flex-wrap gap-3">{(['save','approve','reject','unpublish','cancel'] as const).map(v=><button key={v} disabled={pending} name="action" value={v} formNoValidate={!['save','approve'].includes(v)} className={`min-h-12 rounded px-5 py-3 font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400 disabled:opacity-50 ${v==='approve'?'bg-amber-400 text-slate-950':'border border-white/30'}`}>{v==='approve'?'Approve and publish':v==='save'?'Save corrections':v}</button>)}</div>
    </form>
  </>;
}
