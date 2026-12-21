begin;
create table public.listing_admins (
  user_id uuid primary key references auth.users(id),
  granted_at timestamptz not null default now()
);
alter table public.listing_admins enable row level security;
revoke all on public.listing_admins from anon, authenticated;

create function public.is_listing_admin() returns boolean language sql stable security definer
set search_path = '' as $$
  select exists(select 1 from public.listing_admins where user_id=auth.uid());
$$;
revoke all on function public.is_listing_admin() from public;
grant execute on function public.is_listing_admin() to authenticated;

create table public.listing_ingest_keys (
  provider text primary key check (provider='typeform'),
  token_sha256 text not null check (token_sha256 ~ '^[a-f0-9]{64}$')
);
alter table public.listing_ingest_keys enable row level security;
revoke all on public.listing_ingest_keys from anon,authenticated;

create table public.listing_submissions (
  id uuid primary key default gen_random_uuid(),
  origin text not null check (origin in ('typeform','import')),
  submission_key text not null unique,
  original_fields jsonb not null,
  fields jsonb not null check(jsonb_typeof(fields)='object'),
  provenance jsonb not null default '{}',
  status text not null default 'pending' check(status in ('pending','approved','rejected','unpublished','cancelled')),
  internal_note text not null default '',
  listing_id uuid references public.community_listings(id),
  revision bigint not null default 0,
  received_at timestamptz not null default now()
);
create index listing_submission_queue on public.listing_submissions(status,received_at);
alter table public.listing_submissions enable row level security;
revoke all on public.listing_submissions from anon, authenticated;
grant select on public.listing_submissions to authenticated;
create policy submission_admin_read on public.listing_submissions for select to authenticated
using(public.is_listing_admin());

create table public.listing_moderation_audit (
  id uuid primary key default gen_random_uuid(), actor uuid not null references auth.users(id),
  target_id uuid not null, action text not null, created_at timestamptz not null default now()
);
alter table public.listing_moderation_audit enable row level security;
revoke all on public.listing_moderation_audit from anon,authenticated;
grant select on public.listing_moderation_audit to authenticated;
create policy moderation_audit_read on public.listing_moderation_audit for select to authenticated using(public.is_listing_admin());

-- Only the verified webhook server holds this narrow ingestion capability.
-- A retry never overwrites an administrator's corrections or review decision.
create function public.receive_listing_submission(p_token text,p_key text,p_fields jsonb,p_provenance jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  if not exists(select 1 from public.listing_ingest_keys where provider='typeform'
    and token_sha256=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_token,'UTF8')),'hex')) then
    raise exception 'Ingestion denied' using errcode='42501';
  end if;
  if length(p_key)>300 or p_key is null or length(trim(p_key))=0 or jsonb_typeof(p_fields)<>'object'
     or pg_column_size(p_fields)>64000 or pg_column_size(p_provenance)>4000 then
    raise exception 'Invalid submission';
  end if;
  insert into public.listing_submissions(origin,submission_key,fields,original_fields,provenance)
    values('typeform',p_key,p_fields,p_fields-'private_contact',p_provenance)
    on conflict(submission_key) do nothing returning id into result;
  if result is null then select id into result from public.listing_submissions where submission_key=p_key; end if;
  return result;
end;
$$;
revoke all on function public.receive_listing_submission(text,text,jsonb,jsonb) from public;
grant execute on function public.receive_listing_submission(text,text,jsonb,jsonb) to anon,authenticated;

alter table public.community_listings add column moderation_version bigint not null default 0;
grant select on public.community_listing_private to authenticated;
create policy listing_private_admin_read on public.community_listing_private for select to authenticated using(public.is_listing_admin());
create policy listing_admin_read on public.community_listings for select to authenticated using(public.is_listing_admin());

-- Transactions include queue state, publication, private notes and audit. Auth is
-- checked in this function as well as on every application read and action.
create function public.moderate_listing(p_target text,p_id uuid,p_version bigint,p_action text,p_fields jsonb,p_note text,p_confirmed boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare inbox public.listing_submissions; existing public.community_listings;
  edited public.community_listings; listing_uuid uuid; next_state text;
begin
  if not public.is_listing_admin() then raise exception 'Admin required' using errcode='42501'; end if;
  if p_action not in ('save','approve','reject','unpublish','cancel') or p_target not in ('submission','listing') then raise exception 'Invalid action'; end if;
  if p_action='reject' and length(trim(coalesce(p_note,'')))=0 then raise exception 'Rejection note required'; end if;
  if p_target='submission' then
    select * into strict inbox from public.listing_submissions where id=p_id for update;
    if inbox.revision<>p_version then raise exception 'Review changed; reload'; end if;
    listing_uuid:=inbox.listing_id;
  else listing_uuid:=p_id;
  end if;
  if listing_uuid is not null then
    select * into strict existing from public.community_listings where id=listing_uuid for update;
    if p_target='listing' and existing.moderation_version<>p_version then raise exception 'Listing changed; reload'; end if;
  end if;

  if p_action='approve' and (p_confirmed is distinct from true or p_fields->>'pricing_type' not in ('free','pwyc')
    or coalesce((p_fields->>'requires_purchase')::boolean,true) or coalesce((p_fields->>'requires_paid_ticket')::boolean,true)
    or nullif(trim(p_fields->>'venue_address'),'') is null or nullif(trim(p_fields->>'price_conditions'),'') is null) then
    raise exception 'Verify venue, source, conditions and eligible pricing before publication';
  end if;
  next_state:=case p_action when 'approve' then 'published' when 'reject' then 'rejected' when 'cancel' then 'cancelled' when 'unpublish' then 'unpublished' else case when listing_uuid is null then 'pending' else 'unpublished' end end;

  if p_action='approve' or (listing_uuid is not null and p_action='save') then
    edited:=jsonb_populate_record(null::public.community_listings,p_fields);
    if listing_uuid is null then listing_uuid:=gen_random_uuid(); end if;
    edited.id:=listing_uuid;
    edited.slug:=coalesce(existing.slug,'community-'||listing_uuid::text);
    edited.publication_status:=next_state;
    edited.verification_status:=case when p_action='approve' then 'verified' else 'unverified' end;
    edited.last_checked_at:=case when p_action='approve' then now() else existing.last_checked_at end;
    edited.event_timezone:='America/Toronto'; edited.created_at:=coalesce(existing.created_at,now());
    edited.moderation_version:=coalesce(existing.moderation_version,0)+1;
    insert into public.community_listings select edited.*
    on conflict(id) do update set
      title=excluded.title,summary=excluded.summary,organizer=excluded.organizer,category=excluded.category,
      pricing_type=excluded.pricing_type,price_conditions=excluded.price_conditions,requires_purchase=excluded.requires_purchase,
      requires_paid_ticket=excluded.requires_paid_ticket,eligibility=excluded.eligibility,campus=excluded.campus,
      location=excluded.location,venue_address=excluded.venue_address,latitude=excluded.latitude,longitude=excluded.longitude,
      location_verified_at=excluded.location_verified_at,starts_at=excluded.starts_at,ends_at=excluded.ends_at,
      recurrence=excluded.recurrence,availability=excluded.availability,availability_notes=excluded.availability_notes,
      expires_at=excluded.expires_at,publication_status=excluded.publication_status,verification_status=excluded.verification_status,
      source_url=excluded.source_url,source_record_id=excluded.source_record_id,last_checked_at=excluded.last_checked_at,
      moderation_version=excluded.moderation_version;
  elsif listing_uuid is not null then
    update public.community_listings set publication_status=next_state,moderation_version=moderation_version+1 where id=listing_uuid;
  end if;
  if p_target='submission' then
    update public.listing_submissions set fields=case when p_action in ('save','approve') then p_fields || jsonb_build_object('private_contact',inbox.fields->>'private_contact') else fields end,
      status=case p_action when 'approve' then 'approved' when 'save' then 'pending' when 'reject' then 'rejected' when 'cancel' then 'cancelled' else 'unpublished' end,
      internal_note=case when length(trim(p_note))>0 then p_note else internal_note end,listing_id=listing_uuid,revision=revision+1 where id=p_id;
  end if;
  if listing_uuid is not null then
    insert into public.community_listing_private(listing_id,admin_notes,submitter_data,provenance)
      values(listing_uuid,p_note,case when p_target='submission' then jsonb_build_object('contact',inbox.fields->>'private_contact') else null end,
        case when p_target='submission' then inbox.provenance else '{}'::jsonb end)
      on conflict(listing_id) do update set admin_notes=case when excluded.admin_notes<>'' then excluded.admin_notes else public.community_listing_private.admin_notes end,updated_at=now();
  end if;
  insert into public.listing_moderation_audit(actor,target_id,action) values(auth.uid(),p_id,p_action);
  return listing_uuid;
end;
$$;
revoke all on function public.moderate_listing(text,uuid,bigint,text,jsonb,text,boolean) from public;
grant execute on function public.moderate_listing(text,uuid,bigint,text,jsonb,text,boolean) to authenticated;
commit;
