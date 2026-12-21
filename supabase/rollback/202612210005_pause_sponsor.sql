-- Pause only; preserve offers and audit history.
begin;
update public.sponsor_control set enabled=false,healthy=false where id=1;
revoke execute on function public.sponsor_job(text,text,uuid,uuid,jsonb) from anon,authenticated;
revoke execute on function public.sponsor_admin(text,jsonb,text) from authenticated;
commit;
-- If activated, unschedule watsforfree-sponsor-daily through existing Cron.
-- Set SPONSOR_SYNC_ENABLED=false on the existing server.
