-- Non-destructive rollback. Roll application code back before using this locally.
begin;
revoke all on public.community_listings, public.community_listing_private from anon, authenticated;
alter table public.community_listings rename to community_listings_paused;
alter table public.community_listing_private rename to community_listing_private_paused;
commit;
-- To resume: rename both tables back and restore SELECT on community_listings
-- to anon/authenticated. Existing RLS policies and data remain attached.
