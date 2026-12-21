-- Disposable LOCAL Supabase only. No network/scheduler; all rows roll back.
begin;
update public.import_control set enabled=true,token_sha256=encode(sha256(convert_to('fixture-import-token','UTF8')),'hex') where id=1;
insert into public.import_sources(id,url,kind,enabled,access_approved,publish_approved,official,permission_note,organizers)
values('fixture-official','https://example.com/events/fixture','jsonld',true,true,true,true,'Synthetic local test only','["Fixture Club"]');
set local role anon;
do $$ begin
 begin
   perform public.import_job('incorrect-fixture-token','claim',null,null,'{"jobKey":"fixture:denied"}');
   raise exception 'Invalid token accepted';
 exception when insufficient_privilege then null; end;
 begin
   perform public.add_import_lead('https://example.com/lead','organizer','','');
   raise exception 'Non-admin lead accepted';
 exception when insufficient_privilege then null; end;
end $$;
do $$ declare claim jsonb; overlap jsonb; result jsonb; candidate jsonb; fields jsonb;
begin
  claim:=public.import_job('fixture-import-token','claim',null,null,'{"jobKey":"fixture:run-1"}');
  if claim->>'state'<>'claimed' then raise exception 'Claim failed'; end if;
  overlap:=public.import_job('fixture-import-token','claim',null,null,'{"jobKey":"fixture:run-2"}');
  if overlap->>'state'<>'overlap' then raise exception 'Overlap not prevented'; end if;
  fields:=jsonb_build_object('title','Fixture imported lunch','summary','Free pizza','organizer','Fixture Club','category','food',
    'pricing_type','free','price_conditions','Student ID, no purchase','requires_purchase',false,'requires_paid_ticket',false,
    'eligibility','Students','campus','waterloo','location','Fixture venue','venue_address','Fixture address, Waterloo',
    'starts_at',now()-interval '1 hour','ends_at',now()+interval '1 day','expires_at',now()+interval '1 day',
    'event_timezone','America/Toronto','availability','unknown','availability_notes','While quantities last',
    'source_url','https://example.com/events/fixture','source_record_id','fixture-event','last_checked_at',now());
  candidate:=jsonb_build_object('sourceId','fixture-official','recordId','fixture-event','url','https://example.com/events/fixture',
    'occurrence','fixture-occurrence','identity',repeat('a',64),'fingerprint',repeat('b',64),'contentHash',repeat('c',64),
    'fields',fields,'evidence','Free pizza','decision','publish','reasons','[]'::jsonb);
  result:=public.import_job('fixture-import-token','finish',(claim->>'runId')::uuid,(claim->>'lease')::uuid,jsonb_build_object('candidates',jsonb_build_array(candidate),'failures','[]'::jsonb));
  if result->'metrics'->>'publish'<>'1' then raise exception 'Expected one publication'; end if;
  result:=public.import_job('fixture-import-token','claim',null,null,'{"jobKey":"fixture:run-1"}');
  if result->>'state'<>'duplicate' then raise exception 'Duplicate job admitted'; end if;
  claim:=public.import_job('fixture-import-token','claim',null,null,'{"jobKey":"fixture:retry"}');
  result:=public.import_job('fixture-import-token','finish',(claim->>'runId')::uuid,(claim->>'lease')::uuid,jsonb_build_object('candidates',jsonb_build_array(candidate),'failures','[]'::jsonb));
  if result->'metrics'->>'merge'<>'1' then raise exception 'Retry duplicated a listing'; end if;
  begin
    perform public.import_job('fixture-import-token','finish',(claim->>'runId')::uuid,(claim->>'lease')::uuid,'{"candidates":[],"failures":[]}');
    raise exception 'Stale fence accepted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
 if (select count(*) from public.community_listings where source_record_id='fixture-event')<>1 then raise exception 'Non-idempotent publication'; end if;
end $$;
update public.community_listings set title='Deliberate admin correction',moderation_version=1 where source_record_id='fixture-event';
set local role anon;
do $$ declare claim jsonb; result jsonb;
begin
  claim:=public.import_job('fixture-import-token','claim',null,null,'{"jobKey":"fixture:failure"}');
  result:=public.import_job('fixture-import-token','finish',(claim->>'runId')::uuid,(claim->>'lease')::uuid,
    '{"candidates":[],"failures":[{"sourceId":"fixture-official","code":"network_failure","retryAfter":3600}]}');
end $$;
reset role;
do $$ begin
 if not exists(select 1 from public.community_listings where source_record_id='fixture-event' and title='Deliberate admin correction' and publication_status='published') then raise exception 'Fetch failure erased or overwrote verified data'; end if;
 if not exists(select 1 from public.import_items where needs_review) then raise exception 'Failure not flagged for review'; end if;
end $$;
rollback;
