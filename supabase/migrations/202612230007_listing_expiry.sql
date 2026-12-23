begin;

-- Remove expired offers from publication without breaking moderation, votes or
-- import deduplication references. Public RLS already hides them at expiry time.
create function public.expire_community_listings(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare control public.import_control; expired_count integer; source_count integer;
begin
 select * into strict control from public.import_control where id=1 for update;
 if control.token_sha256 is null or control.token_sha256<>encode(sha256(convert_to(coalesce(p_token,''),'UTF8')),'hex') then
   raise exception 'Import denied' using errcode='42501';
 end if;
 if not control.enabled then return jsonb_build_object('expired',0,'enabled',false,'sources',0); end if;
 update public.community_listings
 set publication_status='expired'
 where publication_status='published' and (ends_at<=now() or expires_at<=now());
 get diagnostics expired_count=row_count;
 select count(*) into source_count from public.import_sources
 where enabled and access_approved and kind<>'manual' and length(trim(permission_note))>0;
 return jsonb_build_object('expired',expired_count,'enabled',true,'sources',source_count);
end;
$$;
revoke all on function public.expire_community_listings(text) from public;
grant execute on function public.expire_community_listings(text) to anon,authenticated;

commit;
