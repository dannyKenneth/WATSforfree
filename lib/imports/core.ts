import {createHash} from 'node:crypto';
import {publicListing,validRecurrence,type CommunityListing} from '../community.ts';
export type Source={id:string;url:string;kind:'jsonld'|'verified-json'|'bomber'|'manual';enabled:boolean;access_approved:boolean;publish_approved:boolean;official:boolean;permission_note:string;organizers:string[]};
export type Candidate={sourceId:string;recordId:string;url:string;occurrence:string;identity:string;fingerprint:string;contentHash:string;fields:Record<string,unknown>;evidence:string;decision:'publish'|'hold'|'skip'|'cancel';reasons:string[]};
export type Known={identity:string;sourceId:string;recordId:string;occurrence:string;fingerprint:string;contentHash:string;adminControlled:boolean;rejected:boolean};
export type Decision={candidate:Candidate;action:'publish'|'hold'|'merge'|'skip'|'cancel';reason:string};
export const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export function canonicalURL(value:string){
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||u.port)throw Error('unsafe_url');
  for(const key of [...u.searchParams.keys()]){
    if(/token|key|auth|secret|password|signature/i.test(key))throw Error('credential_url');
    if(!['id','p','event','event_id','lang'].includes(key))u.searchParams.delete(key);
  }
  u.hash='';u.searchParams.sort();return u.toString().replace(/\/$/,'');
}
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const str=(v:unknown)=>typeof v==='string'?v.trim():'';
export const norm=(v:unknown)=>str(v).toLowerCase().replace(/[^a-z0-9]/g,'');
function instant(v:unknown){const s=str(v);if(!/T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:\d{2})$/.test(s)||!Number.isFinite(Date.parse(s)))return '';return new Date(s).toISOString();}
function plain(value:unknown){return str(value).replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').slice(0,6000);}
export function normalizeEvent(raw:unknown,source:Source,at=new Date()):Candidate{
  const e=obj(raw),place=obj(e.location),address=obj(place.address),organizer=obj(e.organizer);
  const title=plain(e.name),description=plain(e.description),text=`${title}. ${description}`;
  const organizerNames=(Array.isArray(e.organizer)?e.organizer:[organizer]).map(o=>plain(obj(o).name)).filter(Boolean).sort();
  const organizerName=organizerNames.join(' / ');
  const url=canonicalURL(str(e.url)||source.url);
  const starts=instant(e.startDate),ends=instant(e.endDate);
  const locality=plain(address.addressLocality),venue=plain(place.name);
  const venueAddress=[address.streetAddress,address.addressLocality,address.addressRegion,address.postalCode].map(plain).filter(Boolean).join(', ');
  const pwyc=/pay[ -]what[ -]you[ -]can/i.test(text);
  const food=/\bfree\s+(?:(?:hot|fresh|vegan|vegetarian|halal|light)\s+)?(?:food|pizza|coffee|tea|lunch|breakfast|snacks?|meals?|donuts?|timbits|refreshments)\b/i.test(text)||pwyc&&/\b(?:food|meals?|lunch|breakfast|pizza|snacks?)\b/i.test(text);
  const merch=/\bfree\s+(?:(?:hot|fresh|vegan|vegetarian|halal|light)\s+)?(?:merch(?:andise)?|swag|t-?shirts?|hoodies|stickers)\b/i.test(text)||pwyc&&/\b(?:merch(?:andise)?|swag|t-?shirts?|hoodies|stickers)\b/i.test(text);
  const supplies=/\bfree\s+(?:(?:hot|fresh|vegan|vegetarian|halal|light)\s+)?(?:supplies|stationery|notebooks?|pens|textbooks?|books)\b/i.test(text)||pwyc&&/\b(?:supplies|stationery|notebooks?|pens|textbooks?|books)\b/i.test(text);
  const category=food?'food':merch?'merch':supplies?'supplies':'food';
  const prices=(Array.isArray(e.offers)?e.offers:[e.offers]).map(obj);
  const purchasingText=text.replace(/\bno purchase (?:is )?(?:required|necessary)\b/gi,'');
  const purchase=/free\s+with\s+(?:a\s+)?purchase|purchase\s+(?:is\s+)?required|with\s+(?:(?:a|an|any|every|qualifying)\s+)?(?:ticket\s+)?purchase|buy\s+one|\bbogo\b|coupon|\bdiscount|\b\d+%\s*off/i.test(purchasingText);
  const paidTicket=prices.some(p=>p.price!==undefined&&Number(p.price)>0)||/paid ticket|required paid admission|(?:tickets?|admission|entry)\s*(?:(?:cost|from|is|fee)\s*)?[:=]?\s*\$\s*[1-9]/i.test(text);
  // Currency anywhere can refer to a minimum, entry fee or a separate paid item.
  // Without a source-specific proof, hold even a suggested donation for review.
  const unclearPrice=/\$\s*\d|\b\d+(?:\.\d{2})?\s*(?:dollars?|CAD)\b|\b(?:not free|no free|isn.t free)\b/i.test(text);
  const local=/^(waterloo|kitchener)$/i.test(locality);
  const categoryCount=Number(food)+Number(merch)+Number(supplies);
  const reasons:string[]=[];
  if(!description)reasons.push('conditions need review');
  if(str(e.description).length>2000)reasons.push('long source description needs conditions review');
  if(unclearPrice)reasons.push('monetary or conflicting free wording requires pricing review');
  if(!source.access_approved||!source.permission_note)reasons.push('automated access not approved');
  const discoverySource=/(^|\.)(google\.com|instagram\.com|linkedin\.com|facebook\.com|wat2do\.ca|wat2do\.io)$/.test(new URL(source.url).hostname);
  if(discoverySource)reasons.push('search/social/aggregator lead needs official organizer confirmation');
  if(!source.official||!source.publish_approved)reasons.push('publication requires source approval');
  if(!organizerNames.length||organizerNames.some(name=>!source.organizers.map(norm).includes(norm(name))))reasons.push('organizer not allowlisted');
  if(new URL(url).hostname!==new URL(source.url).hostname)reasons.push('linked organizer page needs separate verification');
  if(!local)reasons.push('local venue not confirmed');
  if(!title||!organizerName||!venue||!venueAddress)reasons.push('missing title, organizer or exact venue/address');
  if(!starts||!ends||ends<=starts)reasons.push('exact start/end with timezone required');
  if(!food&&!merch&&!supplies)reasons.push('advertised food/merch/supplies not explicitly free/PWYC');
  if(categoryCount>1)reasons.push('multiple offer categories require review');
  let recurrence=null;
  if(e.recurrence!==undefined){if(validRecurrence(e.recurrence as never))recurrence=e.recurrence;else reasons.push('recurrence is incomplete');}
  if(/\bevery\s+(?:day|week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|\brecurring\b/i.test(text)&&!recurrence)reasons.push('recurring schedule needs structured dates and exceptions');
  const geo=obj(place.geo);const lat=Number(geo.latitude),lng=Number(geo.longitude);
  const exactGeo=geo.latitude!==undefined&&geo.longitude!==undefined&&geo.latitude!==null&&geo.longitude!==null&&Number.isFinite(lat)&&Number.isFinite(lng)&&lat>=43.35&&lat<=43.55&&lng>=-80.65&&lng<=-80.4&&local&&source.official;
  // Collection pages may omit @id and reuse their URL for simultaneous events.
  const recordId=str(e['@id'])||str(e.identifier)||`${url}#event-${digest([norm(title),norm(organizerName),norm(venueAddress+' '+venue),starts,ends].join('|'))}`;
  const fields={title,summary:description.slice(0,3000),organizer:organizerName,category,pricing_type:purchase||paidTicket||unclearPrice||(!food&&!merch&&!supplies)?'other':pwyc?'pwyc':'free',
    price_conditions:description.slice(0,2000),requires_purchase:purchase,requires_paid_ticket:paidTicket,
    eligibility:plain(e.eligibility).slice(0,1000),campus:['waterloo','laurier','community'].includes(str(e.campus))?str(e.campus):/wilfrid laurier|laurier university|\bwlu\b/i.test(`${venue} ${venueAddress}`)?'laurier':/university of waterloo|uwaterloo|\buw\b/i.test(venue)?'waterloo':'community',
    location:venue,venue_address:venueAddress,latitude:exactGeo?lat:null,longitude:exactGeo?lng:null,location_verified_at:exactGeo?at.toISOString():null,
    starts_at:starts||null,ends_at:ends||null,expires_at:ends||null,event_timezone:'America/Toronto',recurrence,
    availability:'unknown',availability_notes:'Confirm availability with the organizer; quantities may be limited.',source_url:url,source_record_id:recordId.slice(0,300),last_checked_at:at.toISOString()};
  const occurrence=recurrence?JSON.stringify(recurrence):`${starts}|${ends}`;
  const fingerprint=digest([norm(organizerName),norm(venueAddress+' '+venue),starts,ends,category,recurrence?JSON.stringify(recurrence):''].join('|'));
  const identity=digest([url,occurrence,category,norm(title),norm(organizerName),norm(venueAddress+' '+venue)].join('|'));
  const contentHash=digest(JSON.stringify({...fields,last_checked_at:null,location_verified_at:null,source_record_id:null}));
  let decision:Candidate['decision']=reasons.length?'hold':'publish';
  if(purchase||paidTicket){decision='skip';reasons.push('discount, required purchase or paid ticket is ineligible');}
  if(ends&&Date.parse(ends)<=at.getTime()){decision='skip';reasons.push('expired');}
  if(decision==='publish'&&!publicListing({...fields,id:'candidate',slug:'candidate',publication_status:'published',verification_status:'verified'} as CommunityListing,at)){decision='hold';reasons.push('no eligible occurrence or incomplete model');}
  if(/(?:^|\/)EventCancelled$/.test(str(e.eventStatus))){decision=source.official&&source.publish_approved&&source.access_approved&&!discoverySource&&new URL(url).hostname===new URL(source.url).hostname?'cancel':'hold';reasons.push('explicit cancellation, not a fetch failure');}
  return {sourceId:source.id,recordId,occurrence,identity,fingerprint,contentHash,url,fields,evidence:text.slice(0,500),decision,reasons};
}
export function parseJSONLD(html:string,source:Source,at=new Date()){
  const events:unknown[]=[];
  function visit(value:unknown){if(Array.isArray(value)){value.forEach(visit);return;}const v=obj(value);if(v['@type']==='Event'||Array.isArray(v['@type'])&&v['@type'].includes('Event'))events.push(v);if(v['@graph'])visit(v['@graph']);if(v.itemListElement)visit(v.itemListElement);if(v.item)visit(v.item);}
  for(const match of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){try{visit(JSON.parse(match[1]));}catch{/* malformed source blocks do not become events */}}
  return events.slice(0,100).map(e=>normalizeEvent(e,source,at));
}
export function parseBomber(html:string,source:Source,at=new Date()):Candidate[]{
  const text=plain(html.replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi,' ').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' '));
  if(!/Pay.What.You.Can/i.test(text)||!/10:30\s*am/i.test(text)||!/Monday to Friday/i.test(text)||!/while (?:quantities|supplies) last/i.test(text)||!/undergraduate/i.test(text)||!/WatCard/i.test(text)||!/excluding holidays/i.test(text))throw Error('source_changed');
  const event={name:'The Bomber Pay what you can meals',description:'Pay what you can meals for University of Waterloo undergraduate students with WatCard. Weekdays from 10:30am, excluding holidays, while quantities last. Verify program dates, closure exceptions and end time before publishing.',
    organizer:{name:'Waterloo Undergraduate Student Association'},location:{name:'The Bomber, Student Life Centre, University of Waterloo',address:{addressLocality:'Waterloo',addressRegion:'ON'}},url:source.url,identifier:'wusa-pwyc-program'};
  const candidate=normalizeEvent(event,source,at);
  candidate.decision='hold';candidate.reasons.push('program has no confirmed closing time or complete term end date; do not invent a recurrence');
  if(/December 12 to January 10/.test(text))candidate.reasons.push('published winter closure: December 12 through January 10; do not show available during closure');
  const closure=text.match(/Program will be unavailable from ([^.]{1,80})/i);
  candidate.fields.pricing_type='pwyc';candidate.fields.availability='unknown';
  if(closure)candidate.fields.availability_notes='Reported program closure: '+closure[1]+'. Verify current availability.';
  candidate.contentHash=digest(JSON.stringify({...candidate.fields,last_checked_at:null,location_verified_at:null,source_record_id:null}));
  return [candidate];
}
export function parseSource(body:string,source:Source,at=new Date()){
  if(source.kind==='jsonld')return parseJSONLD(body,source,at);
  if(source.kind==='bomber')return parseBomber(body,source,at);
  if(source.kind==='verified-json'){const data=JSON.parse(body);if(!Array.isArray(data)||data.length>100)throw Error('invalid_feed');return data.map(e=>normalizeEvent(e,source,at));}
  throw Error('manual_source');
}
export function planCandidate(candidate:Candidate,known:Known[]):Decision{
  const exact=known.find(k=>k.identity===candidate.identity||k.sourceId===candidate.sourceId&&k.recordId===candidate.recordId&&k.occurrence===candidate.occurrence);
  if(exact){
    if(candidate.decision==='cancel')return {candidate,action:'cancel',reason:'confirmed cancellation of the same source occurrence'};
    if(exact.adminControlled||exact.rejected)return {candidate,action:'skip',reason:'preserve deliberate admin review/edit'};
    if(exact.contentHash!==candidate.contentHash)return {candidate,action:'hold',reason:'source changed; preserve existing published version until review'};
    return {candidate,action:'merge',reason:'same source ID/URL and occurrence; refresh provenance without duplication'};
  }
  if(candidate.decision==='skip')return {candidate,action:'skip',reason:candidate.reasons.join('; ')};
  if(candidate.decision==='cancel')return {candidate,action:'hold',reason:'cancellation has no exact tracked occurrence'};
  if(known.some(k=>k.fingerprint===candidate.fingerprint))return {candidate,action:'hold',reason:'probable cross-source match; compare organizer, venue and exact occurrence before merging'};
  if(known.some(k=>k.sourceId===candidate.sourceId&&k.recordId===candidate.recordId))return {candidate,action:'hold',reason:'same source ID has a different occurrence; never collapse recurring dates'};
  return {candidate,action:candidate.decision,reason:candidate.reasons.join('; ')||'approved official source explicitly confirms an eligible offer'};
}
export function torontoJobKey(at=new Date()){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(at).map(p=>[p.type,p.value]));
  return `daily:${parts.year}-${parts.month}-${parts.day}`;
}
