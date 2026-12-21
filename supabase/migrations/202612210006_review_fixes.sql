begin;
-- Raw provider IDs and moderation versions are private even through the Data API.
revoke select on public.community_listings from public,anon,authenticated;
grant select(id,slug,title,summary,organizer,category,pricing_type,price_conditions,requires_purchase,requires_paid_ticket,
 eligibility,campus,location,venue_address,latitude,longitude,location_verified_at,starts_at,ends_at,event_timezone,
 recurrence,availability,availability_notes,expires_at,publication_status,verification_status,source_url,last_checked_at,created_at)
 on public.community_listings to anon,authenticated;

update public.community_listings l set source_record_id='submission-'||encode(sha256(convert_to(s.submission_key,'UTF8')),'hex')
 from public.listing_submissions s where s.listing_id=l.id and s.origin='typeform';

create function public.community_listing_visible(l public.community_listings,at_time timestamptz)
returns boolean language plpgsql stable set search_path='' as $$
declare r jsonb; day date; last_day date; end_day date; start_time time; end_time time;
  occurrence_start timestamptz; occurrence_end timestamptz; frequency text; item jsonb; date_text text;
begin
  if l.publication_status<>'published' or l.verification_status<>'verified'
    or l.pricing_type not in ('free','pwyc') or l.category not in ('food','merch','supplies')
    or l.requires_purchase or l.requires_paid_ticket or l.availability='unavailable'
    or l.last_checked_at is null or l.last_checked_at>at_time
    or l.ends_at<=at_time or l.expires_at<=at_time or l.event_timezone<>'America/Toronto' then return false; end if;
  if l.recurrence is null then return l.starts_at<least(l.ends_at,l.expires_at); end if;
  r:=l.recurrence;frequency:=r->>'frequency';
  if frequency is null or frequency not in ('daily','weekdays','weekly','custom')
    or jsonb_typeof(r->'excluded_dates') is distinct from 'array'
    or jsonb_typeof(r->'closures') is distinct from 'array'
    or coalesce(r->>'start_time','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    or coalesce(r->>'end_time','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then return false; end if;
  if frequency in ('weekly','custom') and (jsonb_typeof(r->'weekdays') is distinct from 'array' or jsonb_array_length(r->'weekdays')=0) then return false; end if;
  if coalesce(r->>'start_date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or coalesce(r->>'end_date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or (r->>'end_date')::date<(r->>'start_date')::date then return false; end if;
  for date_text in select jsonb_array_elements_text(r->'excluded_dates') loop
    if date_text is null or date_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or date_text::date::text<>date_text then return false; end if;
  end loop;
  for item in select * from jsonb_array_elements(r->'closures') loop
    if coalesce(item->>'start','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or coalesce(item->>'end','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or (item->>'end')::date<(item->>'start')::date then return false; end if;
  end loop;
  if r ? 'weekdays' then
    if jsonb_typeof(r->'weekdays')<>'array' then return false; end if;
    for item in select * from jsonb_array_elements(r->'weekdays') loop
      if jsonb_typeof(item)<>'number' or item::text !~ '^[0-6]$' then return false; end if;
    end loop;
  end if;
  day:=greatest((r->>'start_date')::date,(at_time at time zone 'America/Toronto')::date-1);
  last_day:=least((r->>'end_date')::date,day+3659);
  start_time:=(r->>'start_time')::time;end_time:=(r->>'end_time')::time;
  if day is null or last_day is null or start_time is null or end_time is null then return false; end if;
  while day<=last_day loop
    if (frequency<>'weekdays' or extract(dow from day) between 1 and 5)
      and (frequency not in ('weekly','custom') or (r->'weekdays') @> jsonb_build_array(extract(dow from day)::integer)) then
      end_day:=day+case when end_time<=start_time then 1 else 0 end;
      if not ((r->'excluded_dates') ? day::text) and not ((r->'excluded_dates') ? end_day::text)
        and not exists(select 1 from jsonb_array_elements(r->'closures') c
          where (day between (c->>'start')::date and (c->>'end')::date)
             or (end_day between (c->>'start')::date and (c->>'end')::date)) then
        occurrence_start:=(day+start_time) at time zone 'America/Toronto';
        occurrence_end:=(end_day+end_time) at time zone 'America/Toronto';
        -- Match the application's earlier instance during the autumn clock change.
        if ((occurrence_start-interval '1 hour') at time zone 'America/Toronto')::time=start_time then occurrence_start:=occurrence_start-interval '1 hour'; end if;
        if ((occurrence_end-interval '1 hour') at time zone 'America/Toronto')::time=end_time then occurrence_end:=occurrence_end-interval '1 hour'; end if;
        if (occurrence_start at time zone 'America/Toronto')::time=start_time
          and (occurrence_end at time zone 'America/Toronto')::time=end_time
          and occurrence_start>=l.starts_at and occurrence_start<least(l.ends_at,l.expires_at)
          and least(occurrence_end,l.ends_at,l.expires_at)>greatest(at_time,occurrence_start) then return true; end if;
      end if;
    end if;
    day:=day+1;
  end loop;
  return false;
exception when others then return false;
end;
$$;

revoke all on function public.community_listing_visible(public.community_listings,timestamptz) from public;
grant execute on function public.community_listing_visible(public.community_listings,timestamptz) to anon,authenticated;
drop policy community_listings_public_read on public.community_listings;
create policy community_listings_public_read on public.community_listings for select to anon,authenticated
 using(public.community_listing_visible(community_listings,statement_timestamp()));
create or replace function public.community_vote_eligible(l public.community_listings,at_time timestamptz)
 returns boolean language sql stable set search_path='' as $$
 select l.pricing_type='free' and public.community_listing_visible(l,at_time)
$$;

create function public.admin_listing_record(p_id uuid) returns jsonb
 language plpgsql security definer set search_path='' as $$
begin
 if not public.is_listing_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 return (select to_jsonb(l) from public.community_listings l where l.id=p_id);
end;
$$;
revoke all on function public.admin_listing_record(uuid) from public;
grant execute on function public.admin_listing_record(uuid) to authenticated;

create or replace function public.moderate_listing(p_target text,p_id uuid,p_version bigint,p_action text,p_fields jsonb,p_note text,p_confirmed boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare inbox public.listing_submissions; existing public.community_listings;
  edited public.community_listings; listing_uuid uuid; next_state text;
begin
  if not public.is_listing_admin() then raise exception 'Admin required' using errcode='42501'; end if;
  if p_action is null or p_target is null or p_action not in ('save','approve','reject','unpublish','cancel') or p_target not in ('submission','listing') then raise exception 'Invalid action'; end if;
  if p_action='reject' and length(trim(coalesce(p_note,'')))=0 then raise exception 'Rejection note required'; end if;
  if p_target='submission' then
    select * into strict inbox from public.listing_submissions where id=p_id for update;
    if p_version is null or inbox.revision<>p_version then raise exception 'Review changed; reload'; end if;
    listing_uuid:=inbox.listing_id;
    if listing_uuid is not null then raise exception 'Resolve the candidate separately or manage the linked listing directly'; end if;
  else listing_uuid:=p_id;
  end if;
  if listing_uuid is not null then
    select * into strict existing from public.community_listings where id=listing_uuid for update;
    if p_target='listing' and (p_version is null or existing.moderation_version<>p_version) then raise exception 'Listing changed; reload'; end if;
  end if;

  if p_action='approve' and (p_confirmed is distinct from true or p_fields->>'pricing_type' not in ('free','pwyc')
    or coalesce((p_fields->>'requires_purchase')::boolean,true) or coalesce((p_fields->>'requires_paid_ticket')::boolean,true)
    or nullif(trim(p_fields->>'venue_address'),'') is null or nullif(trim(p_fields->>'price_conditions'),'') is null) then
    raise exception 'Verify venue, source, conditions and eligible pricing before publication';
  end if;
  next_state:=case p_action when 'approve' then 'published' when 'reject' then 'rejected' when 'cancel' then 'cancelled' when 'unpublish' then 'unpublished' else case when listing_uuid is null then 'pending' else 'unpublished' end end;

  if p_action='approve' or (listing_uuid is not null and p_action='save') then
    edited:=jsonb_populate_record(null::public.community_listings,p_fields);
    if p_target='submission' and inbox.origin='typeform' then edited.source_record_id:='submission-'||encode(sha256(convert_to(inbox.submission_key,'UTF8')),'hex'); end if;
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


-- Resolve a duplicate/source-change candidate without modifying its linked post.
create function public.resolve_listing_candidate(p_id uuid,p_version bigint,p_listing_version bigint,p_action text,p_note text)
 returns void language plpgsql security definer set search_path='' as $$
declare inbox public.listing_submissions; listing public.community_listings;
begin
 if not public.is_listing_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 if p_action is null or p_action not in ('merge','reject') or length(trim(coalesce(p_note,'')))<1 or length(p_note)>3000 then raise exception 'Invalid resolution'; end if;
 select * into strict inbox from public.listing_submissions where id=p_id for update;
 if inbox.listing_id is null or inbox.status<>'pending' or p_version is null or inbox.revision<>p_version then raise exception 'Candidate changed; reload'; end if;
 select * into strict listing from public.community_listings where id=inbox.listing_id for update;
 if p_listing_version is null or listing.moderation_version<>p_listing_version then raise exception 'Linked listing changed; reload'; end if;
 if p_action='merge' then
   insert into public.community_listing_private(listing_id,provenance)
    values(listing.id,jsonb_build_object('linked_candidates',jsonb_build_array(jsonb_build_object('submission_id',inbox.id,'origin',inbox.origin,'source',coalesce(inbox.fields->>'source_url',inbox.fields->>'source_link'),'reviewed_at',now()))))
    on conflict(listing_id) do update set provenance=coalesce(public.community_listing_private.provenance,'{}'::jsonb)||
      jsonb_build_object('linked_candidates',coalesce(public.community_listing_private.provenance->'linked_candidates','[]'::jsonb)||(excluded.provenance->'linked_candidates')),updated_at=now();
 end if;
 update public.listing_submissions set status=case p_action when 'merge' then 'approved' else 'rejected' end,
  revision=revision+1,internal_note=p_note where id=p_id;
 insert into public.listing_moderation_audit(actor,target_id,action) values(auth.uid(),p_id,p_action||'_candidate');
end;
$$;
revoke all on function public.resolve_listing_candidate(uuid,bigint,bigint,text,text) from public;
grant execute on function public.resolve_listing_candidate(uuid,bigint,bigint,text,text) to authenticated;
commit;
