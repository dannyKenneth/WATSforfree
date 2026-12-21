import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { publicListing, visibleListings, type CommunityListing } from './community';

// Do not use select('*'): adding a column must not expand public responses.
const columns = 'id,slug,title,summary,organizer,category,pricing_type,price_conditions,requires_purchase,requires_paid_ticket,eligibility,campus,location,venue_address,latitude,longitude,location_verified_at,starts_at,ends_at,event_timezone,recurrence,availability,availability_notes,expires_at,publication_status,verification_status,source_url,source_record_id,last_checked_at';
async function query(offset: number, now: string) {
  if (!getSupabasePublicConfig()) throw new Error('Listings database is not configured.');
  const db = await createSupabaseServerClient();
  return db.from('community_listings').select(columns)
    .eq('publication_status','published').eq('verification_status','verified')
    .in('pricing_type',['free','pwyc']).eq('requires_purchase',false).eq('requires_paid_ticket',false)
    .neq('availability','unavailable').gt('expires_at',now).gt('ends_at',now)
    .order('id').range(offset,offset+999);
}
export async function loadPublicListings() {
  const at=new Date();
  const rows: CommunityListing[]=[];
  for(let offset=0;;){
    const {data,error}=await query(offset,at.toISOString());
    if(error) throw new Error('Unable to load listings.');
    if(!data?.length) break;
    rows.push(...data as CommunityListing[]);
    offset+=data.length;
  }
  return visibleListings(rows,at);
}
export async function loadPublicListing(id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  if (!getSupabasePublicConfig()) throw new Error('Listings database is not configured.');
  const db=await createSupabaseServerClient();
  const {data,error}=await db.from('community_listings').select(columns).eq('id',id)
    .eq('publication_status','published').eq('verification_status','verified').maybeSingle();
  if(error) throw new Error('Unable to load listing.');
  return data ? publicListing(data as CommunityListing):null;
}
