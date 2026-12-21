-- Pause voting without deleting votes or listing data. Roll back app code too.
begin;
revoke execute on function public.set_community_vote(uuid,smallint) from authenticated;
revoke execute on function public.community_vote_summary(uuid[]) from anon,authenticated;
commit;
-- Restore only the corresponding EXECUTE grants from the migration to resume.
