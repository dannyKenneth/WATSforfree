begin;
create table public.sponsor_control (
 id integer primary key check(id=1),enabled boolean not null default false,
 access_approved boolean not null default false,permission_note text not null default '',
 mode text not null default 'public-page' check(mode in ('public-page','manual')),
 token_sha256 text check(token_sha256 ~ '^[a-f0-9]{64}$'),
 healthy boolean not null default false,verified_at timestamptz,verified_until timestamptz,
 last_error text,next_attempt_at timestamptz,active_run uuid,active_lease uuid,lease_until timestamptz
);
insert into public.sponsor_control(id) values(1);
create table public.sponsor_offers (
 id text primary key check(id ~ '^[a-f0-9]{64}$'),title text not null check(length(trim(title)) between 1 and 240),
 terms text not null check(length(trim(terms)) between 1 and 2000),
 conditions text not null check(length(trim(conditions)) between 1 and 6500),
 valid_from timestamptz,valid_until timestamptz,position integer not null check(position between 0 and 99),
 active boolean not null,verified_at timestamptz not null,verified_until timestamptz not null,
 origin text not null check(origin in ('public-page','manual')),
 check(valid_from is null or valid_until is null or valid_until>valid_from)
);
create table public.sponsor_runs (
 id uuid primary key default gen_random_uuid(),job_key text not null unique,
 status text not null check(status in ('running','complete','failed')),attempts integer not null default 1,
 lease uuid not null,started_at timestamptz not null default now(),finished_at timestamptz,metrics jsonb not null default '{}'
);
alter table public.sponsor_control enable row level security;
alter table public.sponsor_offers enable row level security;
alter table public.sponsor_runs enable row level security;
revoke all on public.sponsor_control,public.sponsor_offers,public.sponsor_runs from public,anon,authenticated;
grant select(id,enabled,access_approved,permission_note,mode,healthy,verified_at,verified_until,last_error,next_attempt_at,lease_until) on public.sponsor_control to authenticated;
grant select on public.sponsor_runs to authenticated;
grant select(id,title,terms,conditions,valid_from,valid_until,position,active,verified_at,verified_until) on public.sponsor_offers to anon,authenticated;
create policy sponsor_control_admin on public.sponsor_control for select to authenticated using(public.is_listing_admin());
create policy sponsor_runs_admin on public.sponsor_runs for select to authenticated using(public.is_listing_admin());

create function public.sponsor_is_current() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select enabled and healthy and verified_until>now() from public.sponsor_control where id=1),false)
$$;
revoke all on function public.sponsor_is_current() from public;
grant execute on function public.sponsor_is_current() to anon,authenticated;
create policy sponsor_public_read on public.sponsor_offers for select to anon,authenticated using(
 public.sponsor_is_current() and active and verified_at<=now() and verified_until>now()
 and (valid_from is null or valid_from<=now()) and (valid_until is null or valid_until>now())
);
create policy sponsor_admin_read on public.sponsor_offers for select to authenticated using(public.is_listing_admin());

-- Internal helper: complete snapshots only; never callable by app roles.
create function public.apply_sponsor_snapshot(p_offers jsonb,p_origin text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare offer jsonb; old public.sponsor_offers; added integer:=0; changed integer:=0; retired integer:=0;
begin
 if jsonb_typeof(p_offers) is distinct from 'array' or jsonb_array_length(p_offers)>100 or pg_column_size(p_offers)>1000000 then raise exception 'Invalid sponsor snapshot'; end if;
 if (select count(*) from jsonb_array_elements(p_offers))<>(select count(distinct v->>'id') from jsonb_array_elements(p_offers) v) then raise exception 'Duplicate sponsor identity'; end if;
 for offer in select * from jsonb_array_elements(p_offers) loop
   if offer ? 'code' or offer ? 'codes' then raise exception 'Codes must remain on sponsor site'; end if;
   select * into old from public.sponsor_offers where id=offer->>'id';
   if old.id is null then added:=added+1;
   elsif (old.title,old.terms,old.conditions,old.valid_from,old.valid_until,old.active) is distinct from
     (offer->>'title',offer->>'terms',offer->>'conditions',(offer->>'valid_from')::timestamptz,(offer->>'valid_until')::timestamptz,true) then changed:=changed+1; end if;
   insert into public.sponsor_offers(id,title,terms,conditions,valid_from,valid_until,position,active,verified_at,verified_until,origin)
   values(offer->>'id',offer->>'title',offer->>'terms',offer->>'conditions',(offer->>'valid_from')::timestamptz,
     (offer->>'valid_until')::timestamptz,(offer->>'position')::integer,true,now(),now()+interval '30 hours',p_origin)
   on conflict(id) do update set title=excluded.title,terms=excluded.terms,conditions=excluded.conditions,
     valid_from=excluded.valid_from,valid_until=excluded.valid_until,position=excluded.position,active=true,
     verified_at=excluded.verified_at,verified_until=excluded.verified_until,origin=excluded.origin;
 end loop;
 update public.sponsor_offers set active=false where active and
   (id not in(select v->>'id' from jsonb_array_elements(p_offers) v) or valid_until<=now());
 get diagnostics retired=row_count;
 update public.sponsor_control set healthy=true,verified_at=now(),verified_until=now()+interval '30 hours',last_error=null where id=1;
 return jsonb_build_object('added',added,'changed',changed,'retired',retired,'received',jsonb_array_length(p_offers));
end;
$$;
revoke all on function public.apply_sponsor_snapshot(jsonb,text) from public,anon,authenticated;

create function public.sponsor_job(p_token text,p_op text,p_run uuid default null,p_lease uuid default null,p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare control public.sponsor_control; run public.sponsor_runs; lease_id uuid; key text; result jsonb; failure text;
begin
 select * into strict control from public.sponsor_control where id=1 for update;
 if control.token_sha256 is null or control.token_sha256<>encode(sha256(convert_to(coalesce(p_token,''),'UTF8')),'hex') then raise exception 'Sponsor job denied' using errcode='42501'; end if;
 if not control.enabled then return jsonb_build_object('state','disabled'); end if;
 if p_op='claim' then
   if control.mode<>'public-page' then return jsonb_build_object('state','manual'); end if;
   if not control.access_approved or length(trim(control.permission_note))=0 then return jsonb_build_object('state','unapproved'); end if;
   if control.lease_until>clock_timestamp() then return jsonb_build_object('state','overlap'); end if;
   key:=p_payload->>'jobKey';if key is null or length(key)>100 then raise exception 'Invalid job key'; end if;
   select * into run from public.sponsor_runs where job_key=key;
   if run.status='complete' then return jsonb_build_object('state','duplicate'); end if;
   if run.attempts>=3 then return jsonb_build_object('state','retry_limit'); end if;
   if control.next_attempt_at>now() then return jsonb_build_object('state','backoff'); end if;
   lease_id:=gen_random_uuid();
   insert into public.sponsor_runs(job_key,status,lease) values(key,'running',lease_id)
    on conflict(job_key) do update set status='running',lease=excluded.lease,attempts=public.sponsor_runs.attempts+1,started_at=now(),finished_at=null returning * into run;
   update public.sponsor_control set active_run=run.id,active_lease=lease_id,lease_until=clock_timestamp()+interval '5 minutes',next_attempt_at=now()+interval '10 minutes' where id=1;
   return jsonb_build_object('state','claimed','runId',run.id,'lease',lease_id);
 end if;
 if p_op is distinct from 'finish' or p_run is null or p_lease is null or p_run is distinct from control.active_run or p_lease is distinct from control.active_lease or control.lease_until is null or control.lease_until<=clock_timestamp() then raise exception 'Stale sponsor lease' using errcode='42501'; end if;
 failure:=p_payload->>'failure';
 if failure is not null then
   if failure !~ '^[a-z0-9_]{1,80}$' then failure:='sponsor_source_failed'; end if;
   update public.sponsor_control set healthy=false,last_error=failure,next_attempt_at=now()+make_interval(secs=>greatest(3600,least(86400,coalesce((p_payload->>'retryAfter')::integer,3600)))) where id=1;
   result:=jsonb_build_object('failed',1);
 else
   if control.mode<>'public-page' or not control.access_approved then raise exception 'Source approval changed'; end if;
   result:=public.apply_sponsor_snapshot(p_payload->'snapshot'->'offers','public-page');
 end if;
 update public.sponsor_runs set status=case when failure is null then 'complete' else 'failed' end,finished_at=now(),metrics=result where id=p_run;
 update public.sponsor_control set active_run=null,active_lease=null,lease_until=null where id=1;
 return jsonb_build_object('state',case when failure is null then 'finished' else 'failed' end,'metrics',result);
end;
$$;
revoke all on function public.sponsor_job(text,text,uuid,uuid,jsonb) from public;
grant execute on function public.sponsor_job(text,text,uuid,uuid,jsonb) to anon,authenticated;

-- Authenticated admin RPC: manual verification never needs a shared job token.
create function public.sponsor_admin(p_action text,p_offers jsonb default null,p_note text default '') returns jsonb
language plpgsql security definer set search_path='' as $$
declare control public.sponsor_control; result jsonb;
begin
 if not public.is_listing_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 select * into strict control from public.sponsor_control where id=1 for update;
 if p_action='manual' then
   if length(trim(p_note))<10 or length(p_note)>2000 then raise exception 'Verification note required'; end if;
   result:=public.apply_sponsor_snapshot(p_offers,'manual');
   update public.sponsor_control set mode='manual',active_run=null,active_lease=null,lease_until=null where id=1;
   insert into public.sponsor_runs(job_key,status,lease,finished_at,metrics) values('manual-verified:'||gen_random_uuid()::text,'complete',gen_random_uuid(),now(),result||jsonb_build_object('admin',auth.uid(),'verification_note',p_note));
   return jsonb_build_object('state','saved');
 elsif p_action='resume' then
   if control.lease_until>clock_timestamp() then return jsonb_build_object('state','overlap'); end if;
   update public.sponsor_control set mode='public-page' where id=1;
   return jsonb_build_object('state','resumed');
 elsif p_action='hide' then
   update public.sponsor_control set healthy=false,active_run=null,active_lease=null,lease_until=null where id=1;
   return jsonb_build_object('state','hidden');
 end if;
 raise exception 'Invalid sponsor action';
end;
$$;
revoke all on function public.sponsor_admin(text,jsonb,text) from public;
grant execute on function public.sponsor_admin(text,jsonb,text) to authenticated;
commit;
