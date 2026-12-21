-- Local disposable database only. Everything is rolled back; do not run remotely.
begin;
insert into public.community_listings
 (id,slug,title,summary,organizer,category,pricing_type,price_conditions,campus,location,venue_address,starts_at,ends_at,expires_at,source_url)
values ('00000000-0000-4000-8000-000000000001','local-draft','Local draft','Test','Test','food','free','None','waterloo','Test','Test',now(),now()+interval '1 day',now()+interval '1 day','https://example.com');
insert into public.community_listing_private(listing_id,admin_notes) values ('00000000-0000-4000-8000-000000000001','private test');
set local role anon;
do $$ begin
  if exists(select 1 from public.community_listings where id='00000000-0000-4000-8000-000000000001') then
    raise exception 'Draft ID leaked through RLS';
  end if;
  begin
    perform * from public.community_listing_private;
    raise exception 'Private table readable';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role authenticated;
do $$ begin
  if exists(select 1 from public.community_listings where id='00000000-0000-4000-8000-000000000001') then
    raise exception 'Authenticated draft ID leaked';
  end if;
end $$;
rollback;
