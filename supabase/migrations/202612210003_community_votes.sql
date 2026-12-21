begin;
create table public.community_votes (
  listing_id uuid not null references public.community_listings(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  value smallint not null check(value in (-1,1)),
  updated_at timestamptz not null default now(),
  primary key(listing_id,user_id)
);
create index community_votes_user on public.community_votes(user_id);
alter table public.community_votes enable row level security;
revoke all on public.community_votes from public,anon,authenticated;
-- No direct row-read/write policies: voter identities stay private.

create function public.community_vote_eligible(l public.community_listings,at_time timestamptz)
returns boolean language plpgsql stable set search_path='' as $$
declare r jsonb; day date; last_day date; end_day date; start_time time; end_time time;
  occurrence_start timestamptz; occurrence_end timestamptz; frequency text; item jsonb; date_text text;
begin
  if l.publication_status<>'published' or l.verification_status<>'verified'
    or l.pricing_type<>'free' or l.category not in ('food','merch','supplies')
    or l.requires_purchase or l.requires_paid_ticket or l.availability='unavailable'
    or l.last_checked_at is null or l.last_checked_at>at_time
    or l.ends_at<=at_time or l.expires_at<=at_time or l.event_timezone<>'America/Toronto' then return false; end if;
  if l.recurrence is null then return true; end if;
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
revoke all on function public.community_vote_eligible(public.community_listings,timestamptz) from public,anon,authenticated;

create function public.community_vote_summary(p_ids uuid[])
returns table(listing_id uuid,score bigint,own_vote smallint)
language sql stable security definer set search_path='' as $$
  select l.id,coalesce(sum(v.value),0)::bigint,
    coalesce(max(v.value) filter(where v.user_id=auth.uid()),0)::smallint
  from public.community_listings l left join public.community_votes v on v.listing_id=l.id
  where l.id=any(p_ids) and cardinality(p_ids)<=200
    and public.community_vote_eligible(l,statement_timestamp())
  group by l.id;
$$;
revoke all on function public.community_vote_summary(uuid[]) from public;
grant execute on function public.community_vote_summary(uuid[]) to anon,authenticated;

create function public.set_community_vote(p_listing uuid,p_vote smallint)
returns table(listing_id uuid,score bigint,own_vote smallint)
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); item public.community_listings;
begin
  if actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if p_vote is null or p_vote not in (-1,0,1) then raise exception 'Invalid vote'; end if;
  -- Serialize against other votes and moderation; recheck expiry after waiting.
  select * into item from public.community_listings where id=p_listing for update;
  if not found or not public.community_vote_eligible(item,clock_timestamp()) then
    raise exception 'Listing is not eligible for voting' using errcode='42501';
  end if;
  if p_vote=0 then delete from public.community_votes v where v.listing_id=p_listing and v.user_id=actor;
  else
    insert into public.community_votes(listing_id,user_id,value) values(p_listing,actor,p_vote)
    on conflict on constraint community_votes_pkey do update set value=excluded.value,updated_at=now();
  end if;
  return query select p_listing,coalesce(sum(v.value),0)::bigint,
    coalesce(max(v.value) filter(where v.user_id=actor),0)::smallint
    from public.community_votes v where v.listing_id=p_listing;
end;
$$;
revoke all on function public.set_community_vote(uuid,smallint) from public,anon;
grant execute on function public.set_community_vote(uuid,smallint) to authenticated;
commit;
