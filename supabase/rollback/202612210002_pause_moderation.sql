-- Non-destructive pause; preserves submissions, roles and audit history.
begin;
revoke execute on function public.receive_listing_submission(text,text,jsonb,jsonb) from anon,authenticated;
revoke execute on function public.moderate_listing(text,uuid,bigint,text,jsonb,text,boolean) from authenticated;
drop policy submission_admin_read on public.listing_submissions;
drop policy listing_private_admin_read on public.community_listing_private;
drop policy listing_admin_read on public.community_listings;
drop policy moderation_audit_read on public.listing_moderation_audit;
revoke select on public.listing_submissions,public.community_listing_private,public.listing_moderation_audit from authenticated;
commit;
-- Resume using the corresponding CREATE POLICY and GRANT statements from the
-- migration; do not recreate populated tables. Roll back app code separately.
