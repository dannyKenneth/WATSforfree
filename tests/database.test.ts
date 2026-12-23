import {test,before,after} from 'node:test';
import {createHmac} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {publicListing,type CommunityListing} from '../lib/community.ts';
import {handleTypeform,processReview} from '../lib/submissions.ts';
import {processVote,decodeVote} from '../lib/votes.ts';
import {submissionFields,typeformFixture} from './fixtures/typeform.ts';
import {PUBLIC_LISTING_COLUMNS} from '../lib/community-columns.ts';
import {fixture,recurring} from './fixtures/community.ts';

// Actual PostgreSQL in memory; minimal Auth schema replaces the external service.
// This file never loads .env, opens a network connection or runs activation SQL.
const db=new PGlite();
before(async()=>{
  await db.exec("create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key,email text);");
  await db.exec("create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;");
  const files=(await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort();
  for(const file of files){
    try{await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));}
    catch(error){throw new Error('Migration failed: '+file,{cause:error});}
  }
});
after(async()=>{await db.close();});
for(const file of ['listing_visibility.sql','submission_moderation.sql','community_votes.sql','daily_imports.sql','sponsor_offers.sql','review_regressions.sql','listing_expiry.sql']){
  test('PostgreSQL transaction: '+file,async()=>{
    try{await db.exec(await readFile(new URL('../supabase/tests/'+file,import.meta.url),'utf8'));}
    finally{await db.exec('rollback; reset role;');}
  });
}
test('signed delivery → private pending → approval → persisted account votes → unpublish uses actual SQL',async()=>{
  const admin='70000000-0000-4000-8000-000000000001',member='70000000-0000-4000-8000-000000000002';
  const claim=async(actor:string)=>db.exec("set local role authenticated;select set_config('request.jwt.claim.sub','"+actor+"',true);");
  const publicPost=async(id:string)=>{
    const result=await db.query<{row:CommunityListing}>('select to_jsonb(l) as row from (select '+PUBLIC_LISTING_COLUMNS+' from public.community_listings where id=$1) l',[id]);
    return result.rows[0]?publicListing({...result.rows[0].row,source_record_id:null}):null;
  };
  const review=async(form:FormData)=>processReview(form,async()=>{
    const role=await db.query<{allowed:boolean}>('select public.is_listing_admin() as allowed');
    if(!role.rows[0].allowed)throw Error('Non-admin');
    return async c=>{await db.query('select public.moderate_listing($1,$2,$3,$4,$5::jsonb,$6,$7)',[c.target,c.id,c.version,c.action,JSON.stringify(c.row),c.note,c.confirmed]);};
  });
  const vote=(id:string,value:number)=>processVote(id,value,{
    session:async()=>{const r=await db.query<{actor:string}>('select auth.uid() as actor');return r.rows[0].actor;},
    listing:publicPost,
    write:async(id,value)=>{const r=await db.query('select * from public.set_community_vote($1,$2::smallint)',[id,value]);return decodeVote(r.rows[0],true);},
  });
  try{
    await db.exec('begin;');
    await db.query('insert into auth.users(id,email) values($1,$2),($3,$4)',[admin,'flow-admin@example.com',member,'flow-member@example.com']);
    await db.query('insert into public.listing_admins(user_id) values($1)',[admin]);
    await db.exec("insert into public.listing_ingest_keys values('typeform',encode(sha256(convert_to('flow-ingest-token','UTF8')),'hex'));set local role anon;");
    const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()+86400000));
    const fields={...submissionFields,start_date:day,end_date:day},payload=typeformFixture();
    for(const answer of payload.form_response.answers)if(answer.field.ref==='start_date'||answer.field.ref==='end_date')Object.assign(answer,{text:day});
    payload.form_response.submitted_at=new Date().toISOString();
    const raw=JSON.stringify(payload),secret='fixture-signing-secret';
    for(let delivery=0;delivery<2;delivery++){
      const response=await handleTypeform(new Request('https://local.invalid/api/webhooks/typeform',{method:'POST',body:raw,headers:{'typeform-signature':'sha256='+createHmac('sha256',secret).update(raw).digest('base64')}}),
        {formId:'fixture-form',secret,mapping:{}},async submission=>{
          await db.query('select public.receive_listing_submission($1,$2,$3::jsonb,$4::jsonb)',['flow-ingest-token',submission.key,JSON.stringify(submission.fields),JSON.stringify(submission.provenance)]);
        });
      assert.equal(response.status,200);
    }
    assert.equal((await db.query('select id from public.community_listings')).rows.length,0);
    await claim(admin);
    const pending=await db.query<{id:string}>('select id from public.listing_submissions');
    assert.equal(pending.rows.length,1);
    const form=new FormData();
    for(const [key,value] of Object.entries(fields))if(typeof value==='string')form.set(key,value);
    for(const [key,value] of Object.entries({target:'submission',id:pending.rows[0].id,version:'0',action:'approve',confirmed:'on',availability:'unknown',source_record_id:'fixture-form:PRIVATE-RAW-RESPONSE'}))form.set(key,value);
    await review(form);
    const approved=await db.query<{listing_id:string}>('select listing_id from public.listing_submissions');
    const id=approved.rows[0].listing_id;
    await db.exec('set local role anon;');
    assert.ok(await publicPost(id));
    assert.doesNotMatch(JSON.stringify(await publicPost(id)),/private@example|PRIVATE-RAW/);
    await claim(member);
    assert.equal((await vote(id,1)).score,1);
    assert.equal((await vote(id,1)).score,1);
    await claim(admin);
    assert.equal((await vote(id,-1)).score,0);
    assert.equal((await vote(id,0)).score,1);
    await db.exec('commit;');
    // Reload a serialized PostgreSQL data directory, rather than a fake repository.
    const reopened=new PGlite({loadDataDir:await db.dumpDataDir()});
    try{
      await reopened.exec("set role authenticated;set request.jwt.claim.sub='"+member+"';");
      const persisted=await reopened.query('select * from public.community_vote_summary(array[$1::uuid])',[id]);
      assert.equal(decodeVote(persisted.rows[0],true).ownVote,1);
      assert.equal(decodeVote(persisted.rows[0],true).score,1);
    }finally{await reopened.close();}
    await db.exec('begin;');await claim(admin);
    const unpublish=new FormData();
    for(const [key,value] of Object.entries({target:'listing',id,version:'1',action:'unpublish',internal_note:'Fixture unpublish'}))unpublish.set(key,value);
    await review(unpublish);await db.exec('commit;begin;set local role anon;');
    assert.equal(await publicPost(id),null);
    await claim(member);
    await assert.rejects(vote(id,1));
  }finally{await db.exec('rollback;reset role;');}
});
test('SQL and application occurrence visibility agree across schedules, closures and clock changes',async()=>{
  const cases=[
    {row:fixture(),at:'2026-12-21T16:00:00Z'},
    {row:fixture({pricing_type:'pwyc'}),at:'2026-12-21T16:00:00Z'},
    {row:fixture({publication_status:'draft'}),at:'2026-12-21T16:00:00Z'},
    {row:recurring({recurrence:{frequency:'daily',start_date:'2026-12-01',end_date:'2026-12-20',start_time:'10:00',end_time:'11:00',excluded_dates:[],closures:[]}}),at:'2026-12-21T16:00:00Z'},
    ...['2027-03-14T06:00:00Z','2027-11-07T05:45:00Z','2027-11-07T07:30:00Z'].flatMap(at=>
      ['01:30','02:30','10:30'].map(start_time=>({row:recurring({recurrence:{frequency:'daily' as const,start_date:'2026-01-01',end_date:'2027-12-31',start_time,end_time:'03:30',excluded_dates:[],closures:[]}}),at}))),
    {row:recurring({recurrence:{frequency:'weekdays',start_date:'2026-01-01',end_date:'2027-12-31',start_time:'10:30',end_time:'14:00',excluded_dates:[],closures:[{start:'2026-12-01',end:'2027-12-31'}]}}),at:'2026-12-21T16:00:00Z'},
  ];
  for(const {row,at} of cases){
    const result=await db.query<{visible:boolean}>('select public.community_listing_visible(jsonb_populate_record(null::public.community_listings,$1::jsonb),$2::timestamptz) as visible',[JSON.stringify(row),at]);
    assert.equal(result.rows[0].visible,!!publicListing(row,new Date(at)),at+' '+JSON.stringify(row.recurrence));
  }
});
