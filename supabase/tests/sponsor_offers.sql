-- Disposable LOCAL Supabase only. Everything rolls back; no HTTP/schedule.
begin;
update public.sponsor_control set enabled=true,access_approved=true,permission_note='Synthetic local test only',
 token_sha256=encode(sha256(convert_to('fixture-sponsor-token','UTF8')),'hex') where id=1;
set local role anon;
do $$ declare claim jsonb; result jsonb; one jsonb; two jsonb; denied boolean:=false;
begin
 begin
   perform public.sponsor_admin('hide');
 exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Non-admin action allowed'; end if;
 begin
   perform public.sponsor_job('wrong','claim',null,null,'{"jobKey":"fixture:denied"}');
   raise exception 'Invalid token allowed';
 exception when insufficient_privilege then null; end;
 claim:=public.sponsor_job('fixture-sponsor-token','claim',null,null,'{"jobKey":"fixture:two"}');
 result:=public.sponsor_job('fixture-sponsor-token','claim',null,null,'{"jobKey":"fixture:overlap"}');
 if result->>'state'<>'overlap' then raise exception 'Overlap admitted'; end if;
 one:=jsonb_build_object('id',repeat('a',64),'title','Fixture one','terms','Save $2 with $10 purchase','conditions','Synthetic only','position',0,'valid_from',null,'valid_until',null);
 two:=one||jsonb_build_object('id',repeat('b',64),'title','Fixture two','position',1);
 result:=public.sponsor_job('fixture-sponsor-token','finish',(claim->>'runId')::uuid,(claim->>'lease')::uuid,
  jsonb_build_object('snapshot',jsonb_build_object('offers',jsonb_build_array(one,two))));
 if (select count(*) from public.sponsor_offers)<>2 then raise exception 'Missing sponsor offers'; end if;
 result:=public.sponsor_job('fixture-sponsor-token','claim',null,null,'{"jobKey":"fixture:two"}');
 if result->>'state'<>'duplicate' then raise exception 'Duplicate run admitted'; end if;
end $$;
reset role;
-- Owner advances only local test backoff; never use this as production recovery.
update public.sponsor_control set next_attempt_at=null;
set local role anon;
do $$ declare claim jsonb; result jsonb; one jsonb;
begin
 claim:=public.sponsor_job('fixture-sponsor-token','claim',null,null,'{"jobKey":"fixture:one"}');
 one:=jsonb_build_object('id',repeat('a',64),'title','Fixture updated','terms','Save $3 with $12 purchase','conditions','Synthetic only','position',0,'valid_from',null,'valid_until',null);
 result:=public.sponsor_job('fixture-sponsor-token','finish',(claim->>'runId')::uuid,(claim->>'lease')::uuid,
  jsonb_build_object('snapshot',jsonb_build_object('offers',jsonb_build_array(one))));
 if (select count(*) from public.sponsor_offers)<>1 or not exists(select 1 from public.sponsor_offers where title='Fixture updated') then raise exception 'Snapshot did not update/retire'; end if;
end $$;
reset role;
update public.sponsor_control set next_attempt_at=null;
set local role anon;
do $$ declare claim jsonb; result jsonb;
begin
 claim:=public.sponsor_job('fixture-sponsor-token','claim',null,null,'{"jobKey":"fixture:failure"}');
 result:=public.sponsor_job('fixture-sponsor-token','finish',(claim->>'runId')::uuid,(claim->>'lease')::uuid,'{"failure":"network_failure","retryAfter":3600}');
 if exists(select 1 from public.sponsor_offers) then raise exception 'Failed-source offers leaked publicly'; end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from public.sponsor_offers)<>2 then raise exception 'Failure erased history'; end if;
end $$;
update public.sponsor_control set next_attempt_at=null;
set local role anon;
do $$ declare claim jsonb; result jsonb;
begin
 claim:=public.sponsor_job('fixture-sponsor-token','claim',null,null,'{"jobKey":"fixture:empty"}');
 result:=public.sponsor_job('fixture-sponsor-token','finish',(claim->>'runId')::uuid,(claim->>'lease')::uuid,'{"snapshot":{"offers":[]}}');
 if exists(select 1 from public.sponsor_offers) then raise exception 'Empty snapshot retained public cards'; end if;
 begin
   perform public.sponsor_job('fixture-sponsor-token','finish',(claim->>'runId')::uuid,(claim->>'lease')::uuid,'{"snapshot":{"offers":[]}}');
   raise exception 'Stale lease accepted';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
