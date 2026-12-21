begin;
create table public.import_control (
 id integer primary key check(id=1),enabled boolean not null default false,
 token_sha256 text check(token_sha256 ~ '^[a-f0-9]{64}$'),
 active_run uuid,active_lease uuid,lease_until timestamptz
);
insert into public.import_control(id) values(1);
create table public.import_sources (
 id text primary key,url text not null,kind text not null check(kind in ('jsonld','verified-json','bomber','manual')),
 enabled boolean not null default false,access_approved boolean not null default false,
 publish_approved boolean not null default false,official boolean not null default false,
 permission_note text not null default '',organizers jsonb not null default '[]',
 next_attempt_at timestamptz,last_success_at timestamptz,last_error text
);
insert into public.import_sources(id,url,kind) values
 ('wat2do','https://wat2do.ca','manual'),
 ('wusa-bomber','https://wusa.ca/services/student-supports/pwyc/','bomber'),
 ('google','https://www.google.com','manual'),('instagram','https://www.instagram.com','manual'),
 ('linkedin','https://www.linkedin.com','manual'),('facebook','https://www.facebook.com','manual');
create table public.import_runs (
 id uuid primary key default gen_random_uuid(),job_key text not null unique,
 status text not null check(status in ('running','complete','failed')),attempts integer not null default 1,
 lease uuid not null,started_at timestamptz not null default now(),finished_at timestamptz,
 metrics jsonb not null default '{}'
);
create table public.import_items (
 id uuid primary key default gen_random_uuid(),
 identity text not null unique check(identity ~ '^[a-f0-9]{64}$'),
 fingerprint text not null check(fingerprint ~ '^[a-f0-9]{64}$'),
 source_id text not null references public.import_sources(id),record_id text not null,occurrence text not null,
 content_hash text not null check(content_hash ~ '^[a-f0-9]{64}$'),fields jsonb not null,submission_id uuid references public.listing_submissions(id),
 listing_id uuid references public.community_listings(id),needs_review boolean not null default false,
 review_reason text not null default '',last_seen_at timestamptz not null default now()
);
create index import_probable_matches on public.import_items(fingerprint);
create table public.import_observations (
 source_id text not null references public.import_sources(id),record_hash text not null,occurrence_hash text not null,
 item_id uuid not null references public.import_items(id),source_url text not null,excerpt text not null,
 checked_at timestamptz not null default now(),primary key(source_id,record_hash,occurrence_hash)
);
alter table public.import_control enable row level security;
alter table public.import_sources enable row level security;
alter table public.import_runs enable row level security;
alter table public.import_items enable row level security;
alter table public.import_observations enable row level security;
revoke all on public.import_control,public.import_sources,public.import_runs,public.import_items,public.import_observations from public,anon,authenticated;
grant select on public.import_sources,public.import_runs,public.import_items,public.import_observations to authenticated;
create policy import_source_admin_read on public.import_sources for select to authenticated using(public.is_listing_admin());
create policy import_run_admin_read on public.import_runs for select to authenticated using(public.is_listing_admin());
create policy import_item_admin_read on public.import_items for select to authenticated using(public.is_listing_admin());
create policy import_observation_admin_read on public.import_observations for select to authenticated using(public.is_listing_admin());

create function public.import_job(p_token text,p_op text,p_run uuid default null,p_lease uuid default null,p_payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare control public.import_control; run public.import_runs; source public.import_sources;
 item public.import_items; inbox public.listing_submissions; listing public.community_listings; edited public.community_listings;
 c jsonb; f jsonb; failure jsonb; item_uuid uuid; inbox_uuid uuid; listing_uuid uuid; probable uuid;
 key text; v_record_hash text; v_occurrence_hash text; action text; why text; protected boolean;
 decisions jsonb:='[]'; run_metrics jsonb:='{}'; sources jsonb; lease_id uuid;
begin
 select * into strict control from public.import_control where id=1 for update;
 if control.token_sha256 is null or control.token_sha256<>encode(sha256(convert_to(coalesce(p_token,''),'UTF8')),'hex') then
   raise exception 'Import denied' using errcode='42501';
 end if;
 if not control.enabled then return jsonb_build_object('state','disabled'); end if;
 if p_op='claim' then
   key:=p_payload->>'jobKey';
   if key is null or length(key)>100 then raise exception 'Invalid job key'; end if;
   if control.lease_until>clock_timestamp() then return jsonb_build_object('state','overlap'); end if;
   select * into run from public.import_runs where job_key=key;
   if run.status='complete' then return jsonb_build_object('state','duplicate'); end if;
   if run.attempts>=3 then return jsonb_build_object('state','retry_limit'); end if;
   if (select count(*) from public.import_sources where enabled and access_approved and kind<>'manual')>3 then raise exception 'Import source budget exceeded; configure at most three pages'; end if;
   if exists(select 1 from public.import_sources where enabled and access_approved and kind<>'manual' and last_error is not null and next_attempt_at>now()) then return jsonb_build_object('state','backoff'); end if;
   if exists(select 1 from public.import_sources where enabled and access_approved and kind<>'manual') and not exists(select 1 from public.import_sources where enabled and access_approved and kind<>'manual' and (next_attempt_at is null or next_attempt_at<=now())) then return jsonb_build_object('state','backoff'); end if;
   lease_id:=gen_random_uuid();
   insert into public.import_runs(job_key,status,lease) values(key,'running',lease_id)
     on conflict(job_key) do update set status='running',lease=excluded.lease,attempts=public.import_runs.attempts+1,started_at=now(),finished_at=null
     returning * into run;
   update public.import_control set active_run=run.id,active_lease=lease_id,lease_until=clock_timestamp()+interval '10 minutes' where id=1;
   select coalesce(jsonb_agg(s),'[]') into sources from (select * from public.import_sources
     where enabled and access_approved and kind<>'manual' and (next_attempt_at is null or next_attempt_at<=now()) order by id limit 3) s;
   return jsonb_build_object('state','claimed','runId',run.id,'lease',lease_id,'sources',sources);
 end if;
 if p_op is distinct from 'finish' or p_run is null or p_lease is null or control.lease_until is null or p_run is distinct from control.active_run or p_lease is distinct from control.active_lease
   or control.lease_until<=clock_timestamp() then raise exception 'Stale import lease' using errcode='42501'; end if;
 if pg_column_size(p_payload)>1500000 or jsonb_array_length(p_payload->'candidates')>300 then raise exception 'Import batch too large'; end if;
 for c in select * from jsonb_array_elements(p_payload->'candidates') loop
   select * into strict source from public.import_sources where id=c->>'sourceId';
   if not source.enabled or not source.access_approved or source.kind='manual' then continue; end if;
   f:=c->'fields';v_record_hash:=encode(sha256(convert_to(c->>'recordId','UTF8')),'hex');
   v_occurrence_hash:=encode(sha256(convert_to(c->>'occurrence','UTF8')),'hex');
   item:=null;inbox:=null;listing:=null;probable:=null;listing_uuid:=null;inbox_uuid:=null;
   select i.* into item from public.import_items i join public.import_observations o on o.item_id=i.id
     where o.source_id=source.id and o.record_hash=v_record_hash and o.occurrence_hash=v_occurrence_hash;
   if item.id is null then select * into item from public.import_items where identity=c->>'identity'; end if;
   action:=c->>'decision';why:=coalesce(c->'reasons','[]')::text;
   if item.id is not null then
     if item.submission_id is not null then select * into inbox from public.listing_submissions where id=item.submission_id for update; end if;
     listing_uuid:=coalesce(inbox.listing_id,item.listing_id);
     if listing_uuid is not null then select * into listing from public.community_listings where id=listing_uuid for update; end if;
     protected:=coalesce(inbox.revision,0)>0 or coalesce(inbox.status,'pending') in ('rejected','unpublished','cancelled') or coalesce(listing.moderation_version,0)>0;
     if (source.id=item.source_id or c->>'url'=item.fields->>'source_url') and source.official and source.publish_approved and
        (action='cancel' or (action='skip' and (coalesce((f->>'requires_purchase')::boolean,false) or coalesce((f->>'requires_paid_ticket')::boolean,false)))) then
       if listing_uuid is not null and listing.publication_status='published' then update public.community_listings set publication_status=case when action='cancel' then 'cancelled' else 'unpublished' end where id=listing_uuid; end if;
       update public.import_items set needs_review=true,review_reason='confirmed cancellation or ineligible pricing' where id=item.id;
       action:=case when action='cancel' then 'cancel' else 'hold' end;
     elsif protected then
       if item.content_hash<>c->>'contentHash' then update public.import_items set fields=f,content_hash=c->>'contentHash',needs_review=true,review_reason='source changed under admin control; public edits/rejection retained' where id=item.id; end if;
       action:='skip';why:='preserved admin review/edit';
     elsif item.content_hash=c->>'contentHash' then
       action:=case when item.needs_review then 'hold' else 'merge' end;
       why:=case when item.needs_review then item.review_reason else 'same source/URL and occurrence' end;
       if not item.needs_review and listing_uuid is not null and c->>'decision'='publish' then update public.community_listings set last_checked_at=now() where id=listing_uuid; end if;
     else
       action:='hold';why:='source changed; retain last verified public state until review/known expiry';
       if item.submission_id is null then
         insert into public.listing_submissions(origin,submission_key,fields,original_fields,provenance,listing_id,internal_note) values('import','import:'||item.identity,f,f,jsonb_build_object('source_id',source.id,'source_url',c->>'url'),listing_uuid,why) returning id into inbox_uuid;
         update public.import_items set submission_id=inbox_uuid where id=item.id;
       else update public.listing_submissions set fields=f,status='pending',revision=revision+1,internal_note=why,provenance=provenance||jsonb_build_object('latest_excerpt',c->>'evidence','checked_at',now()) where id=item.submission_id; end if;
       update public.import_items set fields=f,content_hash=c->>'contentHash',needs_review=true,review_reason=why where id=item.id;
     end if;
     item_uuid:=item.id;
   else
     select id into probable from public.import_items where fingerprint=c->>'fingerprint' limit 1;
     if probable is null then
       select id into listing_uuid from public.community_listings l where
         regexp_replace(lower(l.organizer),'[^a-z0-9]','','g')=regexp_replace(lower(f->>'organizer'),'[^a-z0-9]','','g')
         and regexp_replace(lower(l.venue_address||' '||l.location),'[^a-z0-9]','','g')=regexp_replace(lower((f->>'venue_address')||' '||(f->>'location')),'[^a-z0-9]','','g')
         and l.starts_at=(f->>'starts_at')::timestamptz and l.ends_at=(f->>'ends_at')::timestamptz and l.category=f->>'category'
         and l.recurrence is not distinct from nullif(f->'recurrence','null'::jsonb) limit 1;
     end if;
     if probable is not null then select coalesce(i.listing_id,s.listing_id) into listing_uuid from public.import_items i left join public.listing_submissions s on s.id=i.submission_id where i.id=probable; end if;
     if action<>'skip' and (probable is not null or listing_uuid is not null or exists(select 1 from public.import_items where source_id=source.id and record_id=c->>'recordId')) then action:='hold';why:='probable duplicate or changed source occurrence; review without merging dates'; end if;
     if action='cancel' then action:='hold';why:='cancellation has no exact tracked occurrence'; end if;
     if action='publish' and not (source.official and source.publish_approved and source.access_approved and length(source.permission_note)>0) then action:='hold';why:='publication not approved'; end if;
     if action='publish' and (f->>'pricing_type' not in ('free','pwyc') or (f->>'requires_purchase')::boolean or (f->>'requires_paid_ticket')::boolean
       or (f->>'ends_at')::timestamptz<=now() or nullif(f->>'venue_address','') is null) then action:='hold';why:='ineligible or incomplete'; end if;
     if action<>'skip' then
       insert into public.listing_submissions(origin,submission_key,fields,original_fields,provenance,listing_id,internal_note)
       values('import','import:'||(c->>'identity'),f,f,jsonb_build_object('source_id',source.id,'source_url',c->>'url','excerpt',c->>'evidence','checked_at',now(),'decision',why,'probable_item',probable),listing_uuid,why)
       on conflict(submission_key) do nothing returning id into inbox_uuid;
       if inbox_uuid is null then select * into inbox from public.listing_submissions where submission_key='import:'||(c->>'identity') for update; inbox_uuid:=inbox.id;listing_uuid:=inbox.listing_id;action:='skip';why:='existing inbox key preserved';end if;
       if action='publish' then
         edited:=jsonb_populate_record(null::public.community_listings,f);listing_uuid:=gen_random_uuid();
         edited.id:=listing_uuid;edited.slug:='community-'||listing_uuid::text;
         edited.publication_status:='published';edited.verification_status:='verified';edited.created_at:=now();edited.moderation_version:=0;
         insert into public.community_listings select edited.*;
         update public.listing_submissions set listing_id=listing_uuid,status='approved' where id=inbox_uuid;
         insert into public.community_listing_private(listing_id,provenance,source_evidence)
           values(listing_uuid,jsonb_build_object('source_id',source.id,'checked_at',now()),jsonb_build_object('url',c->>'url','excerpt',c->>'evidence'));
       end if;
     end if;
     insert into public.import_items(identity,fingerprint,source_id,record_id,occurrence,content_hash,fields,submission_id,listing_id,needs_review,review_reason)
     values(c->>'identity',c->>'fingerprint',source.id,c->>'recordId',c->>'occurrence',c->>'contentHash',f,inbox_uuid,listing_uuid,action='hold',why) returning id into item_uuid;
   end if;
   insert into public.import_observations(source_id,record_hash,occurrence_hash,item_id,source_url,excerpt)
   values(source.id,v_record_hash,v_occurrence_hash,item_uuid,c->>'url',left(c->>'evidence',500))
   on conflict(source_id,record_hash,occurrence_hash) do update set checked_at=now(),excerpt=excluded.excerpt;
   update public.import_items set last_seen_at=now() where id=item_uuid;
   run_metrics:=jsonb_set(run_metrics,array[action],to_jsonb(coalesce((run_metrics->>action)::integer,0)+1));
   decisions:=decisions||jsonb_build_array(jsonb_build_object('sourceId',source.id,'action',action,'reason',why));
 end loop;
 for failure in select * from jsonb_array_elements(p_payload->'failures') loop
   update public.import_sources set last_error=left(failure->>'code',80),next_attempt_at=now()+make_interval(secs=>greatest(3600,least(86400,(failure->>'retryAfter')::integer))) where id=failure->>'sourceId';
   update public.import_items set needs_review=true,review_reason='source fetch failed; public data retained until known expiry' where source_id=failure->>'sourceId';
 end loop;
 update public.import_sources set last_success_at=now(),last_error=null,next_attempt_at=now()+interval '1 hour'
   where id in(select jsonb_array_elements_text(coalesce(p_payload->'successes','[]'::jsonb)));
 run_metrics:=run_metrics||jsonb_build_object('failed',jsonb_array_length(p_payload->'failures'));
 update public.import_runs set status=case when jsonb_array_length(p_payload->'failures')>0 then 'failed' else 'complete' end,metrics=run_metrics,finished_at=now() where id=p_run;
 update public.import_control set active_run=null,active_lease=null,lease_until=null where id=1;
 return jsonb_build_object('state','finished','metrics',run_metrics,'decisions',decisions);
end;
$$;
revoke all on function public.import_job(text,text,uuid,uuid,jsonb) from public;
grant execute on function public.import_job(text,text,uuid,uuid,jsonb) to anon,authenticated;

create function public.add_import_lead(p_url text,p_channel text,p_hint text,p_note text) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid; key text;
begin
 if not public.is_listing_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 if p_url !~ '^https://' or length(p_url)>2000 or length(p_note)>2000 or length(p_hint)>100 then raise exception 'Invalid lead'; end if;
 key:='manual-import:'||encode(sha256(convert_to(p_url||'|'||coalesce(p_hint,''),'UTF8')),'hex');
 insert into public.listing_submissions(origin,submission_key,fields,original_fields,provenance,internal_note)
 values('import',key,jsonb_build_object('title','Source lead: needs verification','source_link',p_url,'pricing','unclear'),
 jsonb_build_object('source_url',p_url),jsonb_build_object('source_url',p_url,'channel',p_channel,'occurrence_hint',p_hint,'added_by',auth.uid()),p_note)
 on conflict(submission_key) do nothing returning id into result;
 if result is null then select id into result from public.listing_submissions where submission_key=key; end if;
 return result;
end;
$$;
revoke all on function public.add_import_lead(text,text,text,text) from public;
grant execute on function public.add_import_lead(text,text,text,text) to authenticated;

create function public.resolve_import_review_flags() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='listing_submissions' then
   if new.revision>old.revision then
     update public.import_items set needs_review=false,review_reason='reviewed by admin',listing_id=coalesce(new.listing_id,listing_id) where submission_id=new.id;
   end if;
 else
   if new.moderation_version>old.moderation_version then
     update public.import_items set needs_review=false,review_reason='reviewed by admin' where listing_id=new.id;
   end if;
 end if;
 return new;
end;
$$;
revoke all on function public.resolve_import_review_flags() from public,anon,authenticated;
create trigger import_submission_review_resolved after update on public.listing_submissions for each row execute function public.resolve_import_review_flags();
create trigger import_listing_review_resolved after update on public.community_listings for each row execute function public.resolve_import_review_flags();
commit;
