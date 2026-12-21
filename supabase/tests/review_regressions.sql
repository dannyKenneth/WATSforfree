-- Disposable LOCAL database only. Minimal synthetic identities; all rolled back.
begin;
insert into auth.users(id,email) values
 ('60000000-0000-4000-8000-000000000001','review-admin@example.com'),
 ('60000000-0000-4000-8000-000000000002','review-member@example.com');
insert into public.listing_admins(user_id) values('60000000-0000-4000-8000-000000000001');
insert into public.listing_submissions(id,origin,submission_key,fields,original_fields)
 values('61000000-0000-4000-8000-000000000001','typeform','form:PRIVATE-RESPONSE-TOKEN',
 '{"title":"Review fixture","private_contact":"private@example.com"}','{}');
set local role authenticated;
set local request.jwt.claim.sub='60000000-0000-4000-8000-000000000002';
do $$ begin
 begin perform public.admin_listing_record('62000000-0000-4000-8000-000000000001');raise exception 'Non-admin record access allowed';
 exception when insufficient_privilege then null;end;
 begin perform public.resolve_listing_candidate('61000000-0000-4000-8000-000000000001',0,0,'reject','No');raise exception 'Non-admin candidate write allowed';
 exception when insufficient_privilege then null;end;
 if exists(select 1 from public.listing_submissions) then raise exception 'Private submission leaked';end if;
end $$;
set local request.jwt.claim.sub='60000000-0000-4000-8000-000000000001';
do $$ declare payload jsonb; listing uuid;
begin
 payload:=jsonb_build_object('title','Review approved fixture','summary','Synthetic meal','organizer','Fixture club',
 'category','food','pricing_type','free','price_conditions','No purchase required','requires_purchase',false,'requires_paid_ticket',false,
 'eligibility','Students','campus','waterloo','location','Fixture room','venue_address','Fixture address',
 'starts_at',now()-interval '1 hour','ends_at',now()+interval '1 day','expires_at',now()+interval '1 day','event_timezone','America/Toronto',
 'availability','unknown','availability_notes','Fixture','source_url','https://example.com/fixture','source_record_id','PRIVATE-RESPONSE-TOKEN');
 listing:=public.moderate_listing('submission','61000000-0000-4000-8000-000000000001',0,'approve',payload,'Verified',true);
 perform set_config('review.listing',listing::text,true);
 if public.admin_listing_record(listing)->>'source_record_id' not like 'submission-%' then raise exception 'Raw Typeform identity copied';end if;
end $$;
reset role;
insert into public.listing_submissions(id,origin,submission_key,fields,original_fields,listing_id) values
 ('61000000-0000-4000-8000-000000000002','import','fixture:duplicate','{"title":"Duplicate lead"}','{}',current_setting('review.listing')::uuid),
 ('61000000-0000-4000-8000-000000000003','import','fixture:merge','{"title":"Another source","source_url":"https://example.com/other"}','{}',current_setting('review.listing')::uuid);
set local role anon;
do $$ begin
 if not exists(select 1 from public.community_listings where id=current_setting('review.listing')::uuid) then raise exception 'Approved fixture hidden';end if;
 begin perform source_record_id from public.community_listings;raise exception 'Raw IDs selectable';
 exception when insufficient_privilege then null;end;
 begin perform moderation_version from public.community_listings;raise exception 'Moderation metadata selectable';
 exception when insufficient_privilege then null;end;
 begin perform * from public.community_listing_private;raise exception 'Private contact selectable';
 exception when insufficient_privilege then null;end;
end $$;
set local role authenticated;
set local request.jwt.claim.sub='60000000-0000-4000-8000-000000000001';
do $$ begin
 begin
  perform public.moderate_listing('submission','61000000-0000-4000-8000-000000000002',0,'reject','{}','Reject duplicate',false);
  raise exception 'Linked candidate used listing moderation';
 exception when raise_exception then if sqlerrm='Linked candidate used listing moderation' then raise;end if;end;
 perform public.resolve_listing_candidate('61000000-0000-4000-8000-000000000002',0,1,'reject','Duplicate, retain original');
 perform public.resolve_listing_candidate('61000000-0000-4000-8000-000000000003',0,1,'merge','Same offer, keep verified details');
 if public.admin_listing_record(current_setting('review.listing')::uuid)->>'publication_status'<>'published' then raise exception 'Candidate resolution hid original';end if;
 if (select status from public.listing_submissions where id='61000000-0000-4000-8000-000000000002')<>'rejected' then raise exception 'Rejected candidate still pending';end if;
 if (select status from public.listing_submissions where id='61000000-0000-4000-8000-000000000003')<>'approved' then raise exception 'Merged candidate still pending';end if;
 if (select jsonb_array_length(provenance->'linked_candidates') from public.community_listing_private where listing_id=current_setting('review.listing')::uuid) is distinct from 1 then raise exception 'Provenance not merged';end if;
 begin
  perform public.resolve_listing_candidate('61000000-0000-4000-8000-000000000003',0,1,'reject','Stale request');
  raise exception 'Stale candidate accepted';
 exception when raise_exception then if sqlerrm='Stale candidate accepted' then raise;end if;end;
 perform public.moderate_listing('listing',current_setting('review.listing')::uuid,1,'unpublish','{}','Paused',false);
end $$;
reset role;
-- An exhausted series must also be hidden through raw table reads.
insert into public.community_listings(id,slug,title,summary,organizer,category,pricing_type,price_conditions,campus,location,venue_address,
 starts_at,ends_at,expires_at,source_url,publication_status,verification_status,last_checked_at,recurrence)
 values('62000000-0000-4000-8000-000000000001','exhausted-fixture','Exhausted series','Synthetic','Fixture','food','pwyc','PWYC',
 'waterloo','Fixture room','Fixture address',now()-interval '10 days',now()+interval '10 days',now()+interval '10 days','https://example.com/series','published','verified',now()-interval '1 day',
 jsonb_build_object('frequency','daily','start_date',((now() at time zone 'America/Toronto')::date-10)::text,'end_date',((now() at time zone 'America/Toronto')::date-1)::text,
 'start_time','10:00','end_time','11:00','excluded_dates','[]'::jsonb,'closures','[]'::jsonb));
set local role anon;
do $$ begin
 if exists(select 1 from public.community_listings where id in(current_setting('review.listing')::uuid,'62000000-0000-4000-8000-000000000001'::uuid)) then raise exception 'Unpublished/exhausted record leaked';end if;
end $$;
rollback;
