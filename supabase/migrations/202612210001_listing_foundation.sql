begin;

create table public.community_listings (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (length(trim(title)) > 0),
  summary text not null,
  organizer text not null,
  category text not null check (category in ('food','merch','supplies')),
  pricing_type text not null check (pricing_type in ('free','pwyc','other')),
  price_conditions text not null,
  requires_purchase boolean not null default false,
  requires_paid_ticket boolean not null default false,
  eligibility text not null default '',
  campus text not null check (campus in ('waterloo','laurier','community')),
  location text not null,
  venue_address text not null,
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  location_verified_at timestamptz,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  event_timezone text not null default 'America/Toronto' check (event_timezone = 'America/Toronto'),
  -- Local wall-clock recurrence: see docs/listing-foundation.md.
  recurrence jsonb check (recurrence is null or jsonb_typeof(recurrence) = 'object'),
  availability text not null default 'unknown' check (availability in ('available','unavailable','unknown')),
  availability_notes text not null default '',
  expires_at timestamptz not null,
  publication_status text not null default 'pending' check (publication_status in ('draft','pending','published','rejected','unpublished','cancelled','expired')),
  verification_status text not null default 'unverified' check (verification_status in ('unverified','verified')),
  source_url text not null check (source_url ~ '^https?://'),
  source_record_id text,
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (expires_at >= starts_at),
  check ((latitude is null) = (longitude is null)),
  check (latitude is null or location_verified_at is not null),
  check (publication_status <> 'published' or
    (verification_status = 'verified' and last_checked_at is not null
     and pricing_type in ('free','pwyc') and not requires_purchase and not requires_paid_ticket))
);

create unique index community_listings_source on public.community_listings(source_url, source_record_id)
  where source_record_id is not null;
create index community_listings_public on public.community_listings(publication_status, expires_at, category, campus);

-- Separate table: private material is never selected into a public DTO.
create table public.community_listing_private (
  listing_id uuid primary key references public.community_listings(id),
  admin_notes text not null default '',
  submitter_data jsonb,
  source_evidence jsonb,
  provenance jsonb,
  updated_at timestamptz not null default now()
);

create function public.keep_community_listing_identity() returns trigger language plpgsql
set search_path = '' as $$
begin
  if new.id <> old.id or new.slug <> old.slug then
    raise exception 'Listing identity is immutable; unpublish instead of reusing URLs';
  end if;
  return new;
end;
$$;
create trigger community_listing_identity before update on public.community_listings
for each row execute function public.keep_community_listing_identity();

alter table public.community_listings enable row level security;
alter table public.community_listing_private enable row level security;
revoke all on public.community_listings, public.community_listing_private from anon, authenticated;
grant select on public.community_listings to anon, authenticated;
create policy community_listings_public_read on public.community_listings for select to anon, authenticated
using (publication_status = 'published' and verification_status = 'verified'
  and last_checked_at is not null and last_checked_at <= now() and pricing_type in ('free','pwyc')
  and not requires_purchase and not requires_paid_ticket
  and availability <> 'unavailable' and expires_at > now() and ends_at > now());
-- No public/authenticated write policies; no private-table access policies.
commit;
