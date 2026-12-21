import 'server-only';
import {getSupabasePublicConfig} from '@/lib/supabase/config';
import { FIELD_REFS, type WebhookConfig } from './submissions';

export function typeformConfig():WebhookConfig|null {
  const formId=process.env.TYPEFORM_FORM_ID,secret=process.env.TYPEFORM_WEBHOOK_SECRET;
  if(!formId||!secret||!process.env.TYPEFORM_INGEST_TOKEN) return null;
  try{
    const mapping=JSON.parse(process.env.TYPEFORM_FIELD_MAP??'{}');
    if(!mapping||typeof mapping!=='object'||Array.isArray(mapping)) return null;
    const values=Object.values(mapping);
    if(Object.keys(mapping).some(key=>!FIELD_REFS.includes(key as typeof FIELD_REFS[number]))||values.some(v=>typeof v!=='string'||!v)||new Set(FIELD_REFS.map(ref=>mapping[ref]??ref)).size!==FIELD_REFS.length) return null;
    return {formId,secret,mapping};
  }catch{return null;}
}
export function submissionURL():string|null {
  if(process.env.TYPEFORM_SUBMISSIONS_ENABLED!=='true'||!getSupabasePublicConfig()||!typeformConfig()) return null;
  try{
    const url=new URL(process.env.TYPEFORM_FORM_URL??'');
    if(url.protocol!=='https:'||!url.hostname.endsWith('.typeform.com')||url.username||url.password||!url.pathname.startsWith('/to/'))return null;
    return url.toString();
  }catch{return null;}
}
