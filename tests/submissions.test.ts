import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {handleTypeform,normalizeSubmission,parseTypeform,verifyTypeformSignature,requireAdminRole,reviewFields,processReview} from '../lib/submissions.ts';
import {submissionFields,typeformFixture} from './fixtures/typeform.ts';
import {publicListing,mapListings,type CommunityListing} from '../lib/community.ts';
const secret='synthetic-test-secret-not-a-live-credential';
const config={formId:'fixture-form',secret,mapping:{}};
const sign=(body:string)=>'sha256='+createHmac('sha256',secret).update(body).digest('base64');
const request=(body:string,signature=sign(body))=>new Request('http://localhost/api/webhooks/typeform',{method:'POST',headers:{'typeform-signature':signature},body});
test('signature verifies exact raw bytes; missing, invalid, malformed and changed payload signatures fail',()=>{
  const raw=JSON.stringify(typeformFixture());
  assert.ok(verifyTypeformSignature(Buffer.from(raw),sign(raw),secret));
  for(const value of [null,'sha256=nope',sign(raw+' '),'bad'])assert.equal(verifyTypeformSignature(Buffer.from(raw),value,secret),false);
});
test('webhook rejects invalid signatures before storage and validates signed malformed inputs',async()=>{
  let calls=0;const store=async()=>{calls++;};
  assert.equal((await handleTypeform(request('{}','bad'),config,store)).status,401);
  for(const body of ['{','{}',JSON.stringify({...typeformFixture(),event_type:'form_response_partial'})])assert.equal((await handleTypeform(request(body),config,store)).status,400);
  assert.equal((await handleTypeform(request('x'.repeat(65537)),config,store)).status,413);
  assert.equal((await handleTypeform(request('{}'),null,store)).status,503);assert.equal(calls,0);
});
test('valid deliveries and changed event IDs use stable response identity; retries cannot overwrite review',async()=>{
  const inbox=new Map<string,{status:string;title:string}>();
  const store=async(row:ReturnType<typeof parseTypeform>)=>{if(!inbox.has(row.key))inbox.set(row.key,{status:'pending',title:row.fields.title});};
  const payload=typeformFixture();
  assert.equal((await handleTypeform(request(JSON.stringify(payload)),config,store)).status,200);
  assert.equal(inbox.size,1);const saved=[...inbox.values()][0];assert.equal(saved.status,'pending');
  saved.status='rejected';payload.event_id='retry-different-event';payload.form_response.answers[0].text='Changed retry';
  assert.equal((await handleTypeform(request(JSON.stringify(payload)),config,store)).status,200);
  assert.equal(inbox.size,1);assert.equal(saved.status,'rejected');assert.equal(saved.title,submissionFields.title);
  assert.equal((await handleTypeform(request(JSON.stringify(payload)),config,async()=>{throw Error('database unavailable');})).status,503);
});
test('field refs or mapped IDs normalize into a private minimal inbox record',()=>{
  const payload=typeformFixture();payload.form_response.answers[0].field.ref='custom_title';
  const parsed=parseTypeform(payload,'fixture-form',{title:'custom_title'});
  assert.equal(parsed.fields.title,submissionFields.title);assert.equal(parsed.fields.private_contact,'private@example.com');
  assert.deepEqual(Object.keys(parsed.provenance).sort(),['event_id','form_id','submitted_at']);
  assert.throws(()=>parseTypeform(payload,'other-form',{}));
  assert.throws(()=>normalizeSubmission({...submissionFields,start_date:'2027-02-30'}));
  assert.throws(()=>normalizeSubmission({...submissionFields,source_link:'javascript:alert(1)'}));
  assert.equal(normalizeSubmission({...submissionFields,pricing:'Pay what you can'}).pricing,'pwyc');
  assert.equal(normalizeSubmission({...submissionFields,pricing:'unclear'}).pricing,'unclear');
});
test('missing session and non-admin accounts are denied independently of username/email',()=>{
  assert.throws(()=>requireAdminRole(null,false));assert.throws(()=>requireAdminRole('admin',false));
  assert.doesNotThrow(()=>requireAdminRole('authorized-user-id',true));
});
function form(patch:Partial<Record<string,string>>={}){
  const form=new FormData();for(const [key,value] of Object.entries(submissionFields))if(typeof value==='string')form.set(key,value);
  form.set('action','approve');form.set('confirmed','on');form.set('availability','available');
  for(const [key,value] of Object.entries(patch))if(value!==undefined)form.set(key,value);return form;
}
test('approval validator and shared visibility admit eligible approved posts, not pending/unpublished posts',()=>{
  const now=new Date('2027-02-01T16:00:00Z');
  const approved=reviewFields(form(),now);
  const row={...approved.row,id:'fixture-id',slug:'fixture',publication_status:'pending',verification_status:'unverified',last_checked_at:null} as CommunityListing;
  assert.equal(publicListing(row,now),null);
  Object.assign(row,{publication_status:'published',verification_status:'verified',last_checked_at:now.toISOString()});
  assert.ok(publicListing(row,now));
  for(const publication_status of ['unpublished','rejected','cancelled']){const hidden=publicListing({...row,publication_status},now);assert.equal(hidden,null);assert.equal(mapListings(hidden?[hidden]:[],now).length,0);}
  for(const patch of [{pricing:'other'},{pricing:'unclear'},{requires_purchase:'on'},{requires_paid_ticket:'on'},{confirmed:''},{latitude:'43',longitude:'-80'}])assert.throws(()=>reviewFields(form(patch),now));
  assert.throws(()=>reviewFields(form({action:'reject',internal_note:''}),now));
  assert.throws(()=>reviewFields(form({recurring_schedule:'Every Monday'}),now));
  for(const conditions of ['Required purchase of a drink','Registration fee applies','Pay at the door','Fees may apply']){
    assert.throws(()=>reviewFields(form({conditions}),now),conditions);
  }
});

test('review requests authorize before any write; approved/unpublished states flow through the same command service',async()=>{
  const now=new Date('2027-02-01T16:00:00Z');
  const input=form({latitude:'43.4722',longitude:'-80.5410',location_confirmed:'on'});input.set('target','submission');input.set('id','11111111-1111-4111-8111-111111111111');input.set('version','0');
  let writes=0;
  await assert.rejects(processReview(input,async()=>{requireAdminRole('ordinary-user',false);return async()=>{writes++;};},now));
  assert.equal(writes,0);
  let stored:CommunityListing|null=null;
  const authorize=async()=>{
    requireAdminRole('individually-authorized-user',true);
    return async(command:import('../lib/submissions.ts').ReviewCommand)=>{
      writes++;
      if(command.action==='approve')stored={...command.row,id:command.id,slug:'fixture',publication_status:'published',verification_status:'verified',last_checked_at:now.toISOString()} as CommunityListing;
      if(command.action==='unpublish'&&stored)stored={...stored,publication_status:'unpublished'};
    };
  };
  await processReview(input,authorize,now);assert.equal(writes,1);const published=publicListing(stored!,now)!;assert.ok(published);assert.equal(mapListings([published],now).length,1);assert.ok(!JSON.stringify(published).includes(submissionFields.private_contact));
  input.set('action','unpublish');input.set('version','1');await processReview(input,authorize,now);assert.equal(writes,2);assert.equal(publicListing(stored!,now),null);
});
