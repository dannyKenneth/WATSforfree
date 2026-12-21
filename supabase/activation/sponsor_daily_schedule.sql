-- OWNER ACTIVATION ONLY. Requires existing Cron/pg_net/Vault; no deployment here.
do $$ begin
 if to_regnamespace('cron') is null or to_regnamespace('net') is null or to_regnamespace('vault') is null then
   raise exception 'Existing Cron, pg_net and Vault required';
 end if;
end $$;
create or replace function public.sponsor_daily_tick() returns void language plpgsql security definer set search_path='' as $$
declare endpoint text; secret text; local_now timestamp:=now() at time zone 'America/Toronto';
begin
 if local_now::time<time '06:15' or not exists(select 1 from public.sponsor_control where id=1 and enabled and access_approved and mode='public-page') then return; end if;
 if exists(select 1 from public.sponsor_runs where job_key='daily:'||local_now::date::text and (status='complete' or attempts>=3)) then return; end if;
 select decrypted_secret into endpoint from vault.decrypted_secrets where name='watsforfree_sponsor_endpoint';
 select decrypted_secret into secret from vault.decrypted_secrets where name='watsforfree_sponsor_cron_secret';
 if endpoint is null or endpoint !~ '^https://' or secret is null then return; end if;
 perform net.http_post(url:=endpoint,headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||secret),body:='{}'::jsonb,timeout_milliseconds:=60000);
end;
$$;
revoke all on function public.sponsor_daily_tick() from public,anon,authenticated;
select cron.schedule('watsforfree-sponsor-daily','15 * * * *','select public.sponsor_daily_tick();');
