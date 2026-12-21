-- Disposable LOCAL Supabase database only; all synthetic rows rolled back.
begin;
insert into auth.users(id,email) values
 ('30000000-0000-4000-8000-000000000001','vote-a@example.com'),
 ('30000000-0000-4000-8000-000000000002','vote-b@example.com');
insert into public.community_listings(id,slug,title,summary,organizer,category,pricing_type,price_conditions,
 campus,location,venue_address,starts_at,ends_at,expires_at,source_url,publication_status,verification_status,last_checked_at,availability)
values('40000000-0000-4000-8000-000000000001','local-vote-test','Vote fixture','Test','Test','food','free','None',
 'waterloo','Test venue','Test address',now()-interval '1 hour',now()+interval '1 day',now()+interval '1 day',
 'https://example.com','published','verified',now(),'available');
set local role authenticated;
set local request.jwt.claim.sub='30000000-0000-4000-8000-000000000001';
do $$ declare snapshot record;
begin
  select * into snapshot from public.set_community_vote('40000000-0000-4000-8000-000000000001',1::smallint);
  select * into snapshot from public.set_community_vote('40000000-0000-4000-8000-000000000001',1::smallint);
  if snapshot.score<>1 or snapshot.own_vote<>1 then raise exception 'Repeat upvote counted twice'; end if;
  select * into snapshot from public.set_community_vote('40000000-0000-4000-8000-000000000001',-1::smallint);
  if snapshot.score<>-1 or snapshot.own_vote<>-1 then raise exception 'Switch failed'; end if;
  begin perform * from public.community_votes;raise exception 'Voter identities readable';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub='30000000-0000-4000-8000-000000000002';
do $$ declare snapshot record;
begin
  select * into snapshot from public.set_community_vote('40000000-0000-4000-8000-000000000001',1::smallint);
  if snapshot.score<>0 or snapshot.own_vote<>1 then raise exception 'Separate account vote failed';end if;
end $$;
set local request.jwt.claim.sub='30000000-0000-4000-8000-000000000001';
do $$ declare snapshot record;
begin
  select * into snapshot from public.community_vote_summary(array['40000000-0000-4000-8000-000000000001'::uuid]);
  if snapshot.own_vote<>-1 then raise exception 'Refresh lost own vote'; end if;
  perform public.set_community_vote('40000000-0000-4000-8000-000000000001',0::smallint);
  select * into snapshot from public.set_community_vote('40000000-0000-4000-8000-000000000001',0::smallint);
  if snapshot.score<>1 or snapshot.own_vote<>0 then raise exception 'Idempotent removal failed'; end if;
end $$;
reset role;
update public.community_listings set publication_status='unpublished' where id='40000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
  begin perform public.set_community_vote('40000000-0000-4000-8000-000000000001',1::smallint);raise exception 'Unpublished vote accepted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.community_listings set publication_status='published',expires_at=now(),starts_at=now()-interval '1 day' where id='40000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
  begin perform public.set_community_vote('40000000-0000-4000-8000-000000000001',1::smallint);raise exception 'Expired vote accepted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
  begin perform public.set_community_vote('40000000-0000-4000-8000-000000000001',1::smallint);raise exception 'Anonymous vote accepted';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
