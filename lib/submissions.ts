import {createHmac, timingSafeEqual} from 'node:crypto';
import {wallTime, validRecurrence, publicListing, type CommunityListing} from './community.ts';
import {pricingConditions} from './pricing.ts';

export type SubmissionFields = {
  title:string; organizer:string; category:'food'|'merch'|'supplies'; campus:'waterloo'|'laurier'|'community';
  venue:string; address:string; start_date:string; start_time:string; end_date:string; end_time:string;
  what_is_free:string; conditions:string; pricing:'free'|'pwyc'|'other'|'unclear';
  requires_purchase:boolean; requires_paid_ticket:boolean; source_link:string;
  recurring_schedule:string; private_contact:string;
};
export const FIELD_REFS = ['title','organizer','category','campus','venue','address','start_date','start_time','end_date','end_time','what_is_free','conditions','pricing','requires_purchase','requires_paid_ticket','source_link','recurring_schedule','private_contact'] as const;
type ObjectValue=Record<string,unknown>;
export function object(value:unknown):ObjectValue {
  if(!value || typeof value!=='object'||Array.isArray(value)) throw new Error('Expected object');
  return value as ObjectValue;
}
function text(value:unknown,max=500,optional=false) {
  if(optional && (value===undefined||value===null||value==='')) return '';
  if(typeof value!=='string'||(!optional&&!value.trim())||value.length>max||value.includes('\u0000')) throw new Error('Invalid text');
  return value.trim();
}
function choice<T extends string>(value:unknown,values:readonly T[]):T {
  const raw=text(value,60).toLowerCase();
  const aliases:Record<string,string>={'pay what you can':'pwyc','university of waterloo':'waterloo','wilfrid laurier university':'laurier','local community':'community','not sure':'unclear'};
  const normalized=aliases[raw]??raw;
  if(!values.includes(normalized as T)) throw new Error('Invalid choice');
  return normalized as T;
}
export function safeURL(value:unknown) {
  const url=new URL(text(value,2000));
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password) throw new Error('Invalid source URL');
  return url.toString();
}
function date(value:unknown) {
  const result=text(value,40).slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(result)||!Number.isFinite(Date.parse(result))||new Date(result).toISOString().slice(0,10)!==result) throw new Error('Invalid date');
  return result;
}
function time(value:unknown) {
  const result=text(value,5);if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(result)) throw new Error('Invalid time');return result;
}
function boolean(value:unknown) {if(typeof value!=='boolean') throw new Error('Answer yes or no');return value;}
export function normalizeSubmission(input:unknown):SubmissionFields {
  const v=object(input);
  const result:SubmissionFields={
    title:text(v.title,160),organizer:text(v.organizer,160),category:choice(v.category,['food','merch','supplies']),
    campus:choice(v.campus,['waterloo','laurier','community']),venue:text(v.venue,240),address:text(v.address,400),
    start_date:date(v.start_date),start_time:time(v.start_time),end_date:date(v.end_date),end_time:time(v.end_time),
    what_is_free:text(v.what_is_free,3000),conditions:text(v.conditions,2000),pricing:choice(v.pricing,['free','pwyc','other','unclear']),
    requires_purchase:boolean(v.requires_purchase),requires_paid_ticket:boolean(v.requires_paid_ticket),source_link:safeURL(v.source_link),
    recurring_schedule:text(v.recurring_schedule,2000,true),private_contact:text(v.private_contact,254,true),
  };
  const start=wallTime(result.start_date,result.start_time),end=wallTime(result.end_date,result.end_time);
  if(!start||!end||end<=start) throw new Error('Invalid Toronto interval');
  return result;
}
export function verifyTypeformSignature(raw:Uint8Array,signature:string|null,secret:string) {
  if(!secret||!signature||!/^sha256=[A-Za-z0-9+/]{43}=$/.test(signature)) return false;
  const expected=createHmac('sha256',secret).update(raw).digest();
  const actual=Buffer.from(signature.slice(7),'base64');
  return actual.length===expected.length&&timingSafeEqual(actual,expected);
}
export type IncomingSubmission={key:string;fields:SubmissionFields;provenance:{form_id:string;event_id:string;submitted_at:string}};
export function parseTypeform(payload:unknown,formId:string,mapping:Record<string,string>={}):IncomingSubmission {
  const root=object(payload),response=object(root.form_response);
  if(root.event_type!=='form_response'||response.form_id!==formId) throw new Error('Unexpected form or event');
  const token=text(response.token,200),eventId=text(root.event_id,200),submitted=text(response.submitted_at,50);
  if(!Number.isFinite(Date.parse(submitted))) throw new Error('Invalid submission timestamp');
  if(!Array.isArray(response.answers)||response.answers.length>80) throw new Error('Invalid answers');
  const fields:Record<string,unknown>={};
  for(const raw of response.answers){
    const answer=object(raw),field=object(answer.field);
    const canonical=FIELD_REFS.find(ref=>(mapping[ref]??ref)===field.ref||(mapping[ref]??ref)===field.id);
    if(!canonical) continue;
    if(canonical in fields) throw new Error('Duplicate answer');
    fields[canonical]=answer.type==='choice'?object(answer.choice).label:answer[typeof answer.type==='string'?answer.type:''];
  }
  return {key:`${formId}:${token}`,fields:normalizeSubmission(fields),provenance:{form_id:formId,event_id:eventId,submitted_at:submitted}};
}
export type WebhookConfig={formId:string;secret:string;mapping:Record<string,string>};
export async function handleTypeform(request:Request,config:WebhookConfig|null,store:(submission:IncomingSubmission)=>Promise<void>) {
  const reply=(status:number)=>Response.json({received:status===200},{status});
  if(!config) return reply(503);
  if(!request.body) return reply(400);
  const reader=request.body.getReader();const chunks:Uint8Array[]=[];let size=0;
  try {
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>65536){await reader.cancel();return reply(413);}chunks.push(value);}
  } catch {return reply(400);}
  const raw=Buffer.concat(chunks);
  if(!verifyTypeformSignature(raw,request.headers.get('typeform-signature'),config.secret)) return reply(401);
  let submission:IncomingSubmission;
  try{submission=parseTypeform(JSON.parse(raw.toString('utf8')),config.formId,config.mapping);}catch{return reply(400);}
  try{await store(submission);}catch{return reply(503);}
  return reply(200);
}

export type ReviewAction='save'|'approve'|'reject'|'unpublish'|'cancel';
export function requireAdminRole(userId:string|null,isAdmin:boolean) {
  if(!userId||!isAdmin) throw new Error('Admin required');
}
// Same validation for submission corrections and imported/existing candidates.
export function reviewFields(form:FormData,now=new Date()) {
  const base=normalizeSubmission(Object.fromEntries(FIELD_REFS.map(key=>[key,
    ['requires_purchase','requires_paid_ticket'].includes(key)?form.get(key)==='on':form.get(key)??''])));
  const recurrenceText=text(form.get('recurrence'),6000,true);
  const recurrence=recurrenceText?JSON.parse(recurrenceText):null;
  if(recurrence!==null&&(typeof recurrence!=='object'||!validRecurrence(recurrence))) throw new Error('Invalid recurrence');
  const latitudeText=text(form.get('latitude'),30,true),longitudeText=text(form.get('longitude'),30,true);
  if(!!latitudeText!==!!longitudeText) throw new Error('Provide both coordinates');
  const latitude=latitudeText?Number(latitudeText):null,longitude=longitudeText?Number(longitudeText):null;
  if(latitude!==null&&(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude!)>180)) throw new Error('Invalid coordinates');
  const confirmed=form.get('confirmed')==='on';
  if(latitude!==null&&form.get('location_confirmed')!=='on') throw new Error('Confirm coordinates');
  const row={title:base.title,summary:base.what_is_free,organizer:base.organizer,category:base.category,
    pricing_type:base.pricing==='unclear'?'other':base.pricing,price_conditions:base.conditions,
    requires_purchase:base.requires_purchase,requires_paid_ticket:base.requires_paid_ticket,
    campus:base.campus,location:base.venue,venue_address:base.address,latitude,longitude,
    location_verified_at:latitude!==null?now.toISOString():null,
    starts_at:wallTime(base.start_date,base.start_time)!.toISOString(),ends_at:wallTime(base.end_date,base.end_time)!.toISOString(),
    expires_at:wallTime(base.end_date,base.end_time)!.toISOString(),event_timezone:'America/Toronto',recurrence,
    eligibility:text(form.get('eligibility'),1000,true),availability:choice(form.get('availability'),['available','unavailable','unknown']),
    availability_notes:text(form.get('availability_notes'),1500,true),source_url:base.source_link,
    source_record_id:text(form.get('source_record_id'),300,true)||null,
  };
  const action=choice(form.get('action'),['save','approve','reject','unpublish','cancel']);
  const note=text(form.get('internal_note'),3000,true);
  if(action==='reject'&&!note) throw new Error('Internal rejection note required');
  if(action==='approve'){
    const conditions=pricingConditions(base.title+' '+base.what_is_free+' '+base.conditions);
    if(conditions.requiresPurchase||conditions.requiresPaidTicket||conditions.promotion||conditions.uncertain)throw new Error('Resolve purchase or fee wording before publication');
    if(base.recurring_schedule&&!recurrence&&form.get('one_off_confirmed')!=='on')throw new Error('Resolve recurring request');
    if(!confirmed)throw new Error('Confirm source, eligibility, venue and pricing');
    const candidate={...row,id:'review',slug:'review',publication_status:'published',verification_status:'verified',last_checked_at:now.toISOString()} as CommunityListing;
    if(!publicListing(candidate,now)) throw new Error('Offer is ineligible, unavailable or expired');
  }
  return {row,action,note,confirmed};
}

export type ReviewCommand={target:'submission'|'listing';id:string;version:number;action:ReviewAction;row:Record<string,unknown>;note:string;confirmed:boolean};
export async function processReview(form:FormData,authorize:()=>Promise<(command:ReviewCommand)=>Promise<void>>,now=new Date()){
  // Authorize before parsing content or obtaining any private record/storage handle.
  const commit=await authorize();
  const target=form.get('target'),id=form.get('id'),version=Number(form.get('version')),action=form.get('action');
  if(!['submission','listing'].includes(String(target))||typeof id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)||!Number.isSafeInteger(version)||version<0)throw new Error('Invalid review');
  if(!['save','approve','reject','unpublish','cancel'].includes(String(action)))throw new Error('Invalid action');
  let row:Record<string,unknown>={},note=String(form.get('internal_note')??'').trim(),confirmed=false;
  if(note.length>3000||action==='reject'&&!note)throw new Error('Internal rejection note required');
  if(action==='approve'||action==='save'){const checked=reviewFields(form,now);row=checked.row;note=checked.note;confirmed=checked.confirmed;}
  await commit({target:target as ReviewCommand['target'],id,version,action:action as ReviewAction,row,note,confirmed});
}
