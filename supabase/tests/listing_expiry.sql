-- Disposable test database only; all records and cleanup roll back.
begin;
update public.import_control set enabled=false,
 token_sha256=encode(sha256(convert_to('fixture-expiry-token','UTF8')),'hex') where id=1;
insert into public.community_listings(id,slug,title,summary,organizer,category,pricing_type,price_conditions,
 eligibility,campus,location,venue_address,starts_at,ends_at,expires_at,publication_status,verification_status,source_url,last_checked_at)
select ('81000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'expiry-fixture-'||n,'Expiry fixture','Synthetic test','Fixture organizer',
 'food','free','No purchase required','Students','waterloo','Fixture venue','Fixture address',now()-interval '2 days',
 case when n in (1,4) then now()-interval '1 day' else now()+interval '2 days' end,
 case when n in (1,4) then now()-interval '1 day' when n=2 then now()-interval '1 hour' else now()+interval '2 days' end,
 case when n=4 then 'draft' else 'published' end,'verified','https://example.com/expiry',now()-interval '3 days'
from generate_series(1,5) as n;
update public.community_listings set recurrence=jsonb_build_object('frequency','daily',
 'start_date',((now() at time zone 'America/Toronto')::date-2)::text,
 'end_date',((now() at time zone 'America/Toronto')::date+2)::text,
 'start_time','10:00','end_time','12:00','excluded_dates','[]'::jsonb,'closures','[]'::jsonb)
where slug='expiry-fixture-5';
insert into public.community_listing_private(listing_id,admin_notes)
 values('81000000-0000-4000-8000-000000000001','Retain review history');
insert into auth.users(id) values('81000000-0000-4000-8000-000000000099');
insert into public.community_votes(listing_id,user_id,value)
 values('81000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000099',1);
set local role anon;
do $$ begin
 begin
   perform public.expire_community_listings('wrong-token');
   raise exception 'Invalid cleanup token was accepted';
 exception when insufficient_privilege then null; end;
 if public.expire_community_listings('fixture-expiry-token')<>jsonb_build_object('expired',0,'enabled',false,'sources',0) then raise exception 'Disabled cleanup mutated listings'; end if;
end $$;
reset role;
update public.import_control set enabled=true where id=1;
set local role anon;
do $$ begin
 if public.expire_community_listings('fixture-expiry-token')<>jsonb_build_object('expired',2,'enabled',true,'sources',0) then raise exception 'Expected expired end and expired verification deadline, with no configured sources'; end if;
 if (public.expire_community_listings('fixture-expiry-token')->>'expired')::integer<>0 then raise exception 'Cleanup is not idempotent'; end if;
 if exists(select 1 from public.community_listings where slug in ('expiry-fixture-1','expiry-fixture-2','expiry-fixture-4')) then
   raise exception 'Expired or draft listing visible publicly';
 end if;
end $$;
reset role;
insert into public.import_sources(id,url,kind,enabled,access_approved,permission_note)
 values('expiry-official','https://example.com/approved','jsonld',true,true,'Synthetic test'),
 ('expiry-manual','https://example.com/manual','manual',true,true,'Manual only'),
 ('expiry-unapproved','https://example.com/unapproved','jsonld',true,false,'Unapproved');
set local role anon;
do $$ begin
 if (public.expire_community_listings('fixture-expiry-token')->>'sources')::integer<>1 then raise exception 'Readiness included manual or unapproved sources'; end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from public.community_listings where slug like 'expiry-fixture-%')<>5 then raise exception 'Cleanup deleted history'; end if;
 if (select count(*) from public.community_listings where slug like 'expiry-fixture-%' and publication_status='expired')<>2 then raise exception 'Expired states not saved'; end if;
 if (select count(*) from public.community_listings where slug in ('expiry-fixture-3','expiry-fixture-5') and publication_status='published')<>2 then raise exception 'Active or continuing recurring offer expired'; end if;
 if (select publication_status from public.community_listings where slug='expiry-fixture-4')<>'draft' then raise exception 'Draft was changed'; end if;
 if not exists(select 1 from public.community_listing_private where admin_notes='Retain review history') then raise exception 'Private history lost'; end if;
 if not exists(select 1 from public.community_votes where listing_id='81000000-0000-4000-8000-000000000001') then raise exception 'Votes lost'; end if;
end $$;
rollback;
