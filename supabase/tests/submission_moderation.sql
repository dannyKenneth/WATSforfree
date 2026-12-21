-- Disposable LOCAL Supabase only. Includes synthetic auth rows, all rolled back.
begin;
insert into auth.users(id,email) values
 ('10000000-0000-4000-8000-000000000001','fixture-admin@example.com'),
 ('10000000-0000-4000-8000-000000000002','fixture-user@example.com');
insert into public.listing_admins(user_id) values('10000000-0000-4000-8000-000000000001');
insert into public.listing_ingest_keys(provider,token_sha256)
values('typeform',encode(sha256(convert_to('local-test-only-token','UTF8')),'hex'))
on conflict(provider) do update set token_sha256=excluded.token_sha256;
set local role anon;
do $$ declare first_id uuid; second_id uuid;
begin
  first_id:=public.receive_listing_submission('local-test-only-token','fixture-form:fixture-response','{"title":"Fixture candidate"}','{}');
  second_id:=public.receive_listing_submission('local-test-only-token','fixture-form:fixture-response','{"title":"Must not overwrite"}','{}');
  if first_id<>second_id then raise exception 'Retry was duplicated'; end if;
end $$;
reset role;
-- Fixed ID makes subsequent role-specific assertions easy to reproduce.
update public.listing_submissions set id='20000000-0000-4000-8000-000000000001' where submission_key='fixture-form:fixture-response';
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
do $$ begin
  if public.is_listing_admin() then raise exception 'Non-admin granted role'; end if;
  if exists(select 1 from public.listing_submissions) then raise exception 'Private inbox leaked'; end if;
  begin
    perform public.moderate_listing('submission','20000000-0000-4000-8000-000000000001',0,'reject','{}','No',false);
    raise exception 'Non-admin moderation allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
do $$ declare payload jsonb;
begin
  payload:=jsonb_build_object('title','Approved fixture','summary','Synthetic meal','organizer','Fixture organizer',
    'category','food','pricing_type','free','price_conditions','No purchase','requires_purchase',false,'requires_paid_ticket',false,
    'eligibility','Students','campus','waterloo','location','Fixture room','venue_address','Fixture address',
    'starts_at',now()-interval '1 hour','ends_at',now()+interval '1 day','expires_at',now()+interval '1 day',
    'event_timezone','America/Toronto','availability','available','availability_notes','Fixture only',
    'source_url','https://example.com/fixture','source_record_id','fixture-response');
  perform public.moderate_listing('submission','20000000-0000-4000-8000-000000000001',0,'approve',payload,'Verified locally',true);
end $$;
reset role;
set local role anon;
do $$ begin
  if not exists(select 1 from public.community_listings where title='Approved fixture') then raise exception 'Approved offer not public'; end if;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
select public.moderate_listing('listing',(select listing_id from public.listing_submissions where id='20000000-0000-4000-8000-000000000001'),1,'unpublish','{}','Paused locally',false);
reset role;
set local role anon;
do $$ begin
  if exists(select 1 from public.community_listings where title='Approved fixture') then raise exception 'Unpublished offer leaked'; end if;
end $$;
rollback;
