import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { typeformConfig } from '@/lib/submission-config';
import { handleTypeform } from '@/lib/submissions';
export const runtime='nodejs';
export async function POST(request:Request){
  const config=getSupabasePublicConfig()?typeformConfig():null;
  return handleTypeform(request,config,async submission=>{
    const db=await createSupabaseServerClient();
    const {error}=await db.rpc('receive_listing_submission',{
      p_token:process.env.TYPEFORM_INGEST_TOKEN,p_key:submission.key,p_fields:submission.fields,p_provenance:submission.provenance,
    });
    if(error)throw new Error('Submission storage unavailable');
  });
}
