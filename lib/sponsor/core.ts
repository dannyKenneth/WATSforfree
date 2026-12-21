import {createHash} from 'node:crypto';
import {wallTime} from '../community.ts';
import {FRESH_HOURS,type SponsorOffer,type StoredSponsorOffer,type SponsorSnapshot} from './public.ts';
export * from './public.ts';

export const SPONSOR_SCRIPT='https://chefoncalldelivery.com/student-offers.js';
export const sponsorId=(value:string)=>createHash('sha256').update(value).digest('hex');
const object=(value:unknown):Record<string,unknown>=>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid_sponsor_data');
  return value as Record<string,unknown>;
};
function text(value:unknown,max:number){
  if(typeof value!=='string'||!value.trim()||value.length>max||/[<>]/.test(value))throw Error('invalid_sponsor_text');
  return value.trim();
}
export function statedDates(terms:string){
  const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
  const match=terms.match(/\bValid\s+([A-Za-z]+)\s+(\d{1,2})\s*[-–—]\s*(\d{1,2}),?\s+(\d{4})\b/i);
  if(!match){
    if(/\b(?:valid|expires?|ends?|until)\b.*\d/i.test(terms))throw Error('unrecognized_sponsor_dates');
    return {valid_from:null,valid_until:null};
  }
  const month=months.findIndex(m=>m.toLowerCase()===match[1].toLowerCase())+1;
  const day=(n:string)=>match[4]+'-'+String(month).padStart(2,'0')+'-'+n.padStart(2,'0');
  const start=day(match[2]),end=day(match[3]);
  if(!month||![start,end].every(d=>Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d)||start>end)throw Error('invalid_sponsor_dates');
  const next=new Date(Date.parse(end+'T00:00:00Z')+86400000).toISOString().slice(0,10);
  const from=wallTime(start,'00:00'),until=wallTime(next,'00:00');
  if(!from||!until)throw Error('invalid_sponsor_dates');
  return {valid_from:from.toISOString(),valid_until:until.toISOString()};
}
export function normalizeCampaign(value:unknown,slots:number,at:Date):SponsorSnapshot{
  const campaign=object(value);
  if(!Array.isArray(campaign.offers)||campaign.offers.length>100||!Number.isInteger(slots)||slots<1||slots>100)throw Error('invalid_sponsor_campaign');
  const shared=text(campaign.terms,3000),channel=text(campaign.channel,300);
  const commonDates=statedDates(shared);
  const offers=campaign.offers.slice(0,slots).map((raw,index)=>{
    const offer=object(raw),title=text(offer.title,240),copy=text(offer.copy,2000),fine=text(offer.fine,3000);
    const specificDates=statedDates(fine);
    const starts=[commonDates.valid_from,specificDates.valid_from].filter((v):v is string=>!!v).sort();
    const ends=[commonDates.valid_until,specificDates.valid_until].filter((v):v is string=>!!v).sort();
    const valid_from=starts.at(-1)??null,valid_until=ends[0]??null;
    if(valid_from&&valid_until&&valid_from>=valid_until)throw Error('conflicting_sponsor_dates');
    return {id:sponsorId(text(offer.term,200)),title,terms:copy,conditions:[channel,shared,fine].filter((s,i,a)=>a.indexOf(s)===i).join(' '),valid_from,valid_until,position:index};
  });
  if(new Set(offers.map(o=>o.id)).size!==offers.length)throw Error('duplicate_sponsor_id');
  // Never retain a code, image, future campaign, or another market's data.
  return {offers:offers.filter(o=>!o.valid_until||Date.parse(o.valid_until)>at.getTime()),checkedAt:at.toISOString()};
}
export function validateManualOffers(value:unknown,at=new Date()):SponsorOffer[]{
  if(!Array.isArray(value)||value.length>100)throw Error('invalid_manual_snapshot');
  const offers=value.map((raw,index)=>{
    const o=object(raw);
    if(Object.keys(o).some(k=>!['id','title','terms','conditions','valid_from','valid_until'].includes(k)))throw Error('unexpected_manual_field');
    const date=(v:unknown)=>{
      if(v===null||v===undefined||v==='')return null;
      if(typeof v!=='string'||!/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(v)||!Number.isFinite(Date.parse(v)))throw Error('invalid_manual_date');
      return new Date(v).toISOString();
    };
    const valid_from=date(o.valid_from),valid_until=date(o.valid_until);
    if(valid_until&&(Date.parse(valid_until)<=at.getTime()||valid_from&&valid_from>=valid_until))throw Error('expired_manual_offer');
    return {id:sponsorId(text(o.id,200)),title:text(o.title,240),terms:text(o.terms,2000),conditions:text(o.conditions,6000),valid_from,valid_until,position:index};
  });
  if(new Set(offers.map(o=>o.id)).size!==offers.length)throw Error('duplicate_sponsor_id');
  return offers;
}
export function reconcileSponsorOffers(rows:StoredSponsorOffer[],snapshot:SponsorSnapshot|null,at=new Date()){
  if(!snapshot)return {rows,healthy:false}; // Failure hides public cards, keeps private history.
  const verified_until=new Date(at.getTime()+FRESH_HOURS*3600000).toISOString();
  const next=new Map(rows.map(o=>[o.id,{...o,active:false}]));
  for(const o of snapshot.offers)next.set(o.id,{...o,active:true,verified_at:at.toISOString(),verified_until});
  return {rows:[...next.values()],healthy:true};
}
