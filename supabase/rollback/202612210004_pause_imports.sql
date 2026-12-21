-- Non-destructive pause; preserve all provenance and known listings.
begin;
update public.import_control set enabled=false where id=1;
revoke execute on function public.import_job(text,text,uuid,uuid,jsonb) from anon,authenticated;
revoke execute on function public.add_import_lead(text,text,text,text) from authenticated;
commit;
-- If the optional schedule was activated: use cron.unschedule(jobid) for the
-- watsforfree-daily-imports job. Disable IMPORTS_ENABLED in the server as well.
