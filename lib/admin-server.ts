import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import {requireAdminRole} from './submissions';
export async function requireListingAdmin(){
  if(!getSupabasePublicConfig()) throw new Error('Admin access unavailable');
  const db=await createSupabaseServerClient();
  const {data:{user},error}=await db.auth.getUser();
  if(error||!user)throw new Error('Admin required');
  const {data:isAdmin,error:roleError}=await db.rpc('is_listing_admin');
  requireAdminRole(user.id,!roleError&&isAdmin===true);
  return db;
}
