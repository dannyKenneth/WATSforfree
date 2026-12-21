import {test} from 'node:test';
import assert from 'node:assert/strict';
import {approvedFixtureSource as source,eventFixture,fixtureHTML} from './fixtures/imports.ts';
import {normalizeEvent,parseJSONLD,parseBomber,planCandidate,torontoJobKey,type Known} from '../lib/imports/core.ts';
import {robotsAllowed,publicAddress,SourceFailure} from '../lib/imports/fetch.ts';
import {collectImports} from '../lib/imports/runner.ts';
const now=new Date('2026-12-21T16:00:00Z');
test('JSON-LD parser normalizes a verified explicit local offer, conditions and timezone without coordinates',()=>{
  const [c]=parseJSONLD(fixtureHTML([eventFixture()]),source,now);
  assert.equal(c.decision,'publish');assert.equal(c.fields.starts_at,'2027-01-18T16:00:00.000Z');
  assert.equal(c.fields.category,'food');assert.equal(c.fields.latitude,null);assert.match(String(c.fields.price_conditions),/RSVP and student ID/);
  assert.equal(parseJSONLD('<html>no structured events</html>',source,now).length,0);
});
test('vague free admission is not free food; discounts/purchases/paid tickets do not publish',()=>{
  for(const description of ['Free admission. Refreshments available.','Refreshments available','Free event refreshments available.'])assert.equal(normalizeEvent(eventFixture({description}),source,now).decision,'hold');
  for(const description of ['Free pizza with purchase required.','Buy one get one free pizza.','Free pizza coupon; 50% off.'])assert.equal(normalizeEvent(eventFixture({description}),source,now).decision,'skip');
  assert.equal(normalizeEvent(eventFixture({description:'Free pizza. No purchase required.'}),source,now).decision,'publish');
  assert.equal(normalizeEvent(eventFixture({description:'Free pizza with any purchase.'}),source,now).decision,'skip');
  assert.equal(normalizeEvent(eventFixture({offers:{price:5}}),source,now).decision,'skip');
  assert.equal(normalizeEvent(eventFixture({description:'Free pizza. Admission $10.'}),source,now).decision,'skip');
  assert.equal(normalizeEvent(eventFixture({description:'Free pizza. Suggested donation $5.'}),source,now).decision,'hold');
  assert.equal(normalizeEvent(eventFixture({name:'Pay what you can concert',description:'Pay what you can concert.'}),source,now).decision,'hold');
  const pwyc=normalizeEvent(eventFixture({name:'Pay what you can lunch',description:'Pay what you can meals for students. No purchase required.'}),source,now);
  assert.equal(pwyc.decision,'publish');assert.equal(pwyc.fields.pricing_type,'pwyc');
});

test('purchase and fee wording from the review never auto-publishes',()=>{
  for(const description of ['Free pizza when you buy a drink.','Free pizza. Required purchase of a beverage.','Free pizza. Registration fee applies.','Free pizza. Pay at the door.','Free pizza. A purchase of an entree qualifies.','Free pizza. Fees may apply.']){
    const candidate=normalizeEvent(eventFixture({description}),source,now);
    assert.notEqual(candidate.decision,'publish',description);
    assert.equal(candidate.fields.pricing_type,'other',description);
  }
  assert.equal(normalizeEvent(eventFixture({description:'Free pizza for students.'}),source,now).decision,'hold');
  for(const description of ['Free pizza. No purchase required.','Free pizza. No purchase required. No registration fee.','Pay what you can meals. No purchase necessary.']){
    assert.equal(normalizeEvent(eventFixture({description}),source,now).decision,'publish',description);
  }
});
test('unapproved/social/discovery/nonlocal/unclear dates remain review leads',()=>{
  assert.equal(normalizeEvent(eventFixture(),{...source,publish_approved:false},now).decision,'hold');
  assert.equal(normalizeEvent(eventFixture(),{...source,official:false},now).decision,'hold');
  assert.equal(normalizeEvent(eventFixture({location:{name:'Venue',address:{streetAddress:'Address',addressLocality:'Toronto'}}}),source,now).decision,'hold');
  assert.equal(normalizeEvent(eventFixture({endDate:undefined}),source,now).decision,'hold');
});
function known(c:ReturnType<typeof normalizeEvent>,patch:Partial<Known>={}):Known{return {...c,adminControlled:false,rejected:false,...patch};}
test('source ID/URL reruns merge, cross-source probable matches hold and recurring occurrences stay separate',()=>{
  const c=normalizeEvent(eventFixture(),source,now);
  assert.equal(planCandidate(c,[known(c)]).action,'merge');
  assert.equal(planCandidate(c,[known(c,{adminControlled:true})]).action,'skip');
  assert.equal(planCandidate(c,[known(c,{rejected:true})]).action,'skip');
  const syndicated=normalizeEvent(eventFixture({url:'https://example.com/events/elsewhere','@id':'other-id'}),source,now);
  assert.equal(planCandidate(syndicated,[known(c)]).action,'hold');
  const next=normalizeEvent(eventFixture({startDate:'2027-01-25T11:00:00-05:00',endDate:'2027-01-25T13:00:00-05:00'}),source,now);
  assert.notEqual(next.identity,c.identity);assert.notEqual(next.fingerprint,c.fingerprint);assert.equal(planCandidate(next,[known(c)]).action,'hold');
});
test('explicit cancellation differs from fetch failure; absent records never imply cancellation',async()=>{
  const c=normalizeEvent(eventFixture(),source,now);
  const cancelled=normalizeEvent(eventFixture({eventStatus:'https://schema.org/EventCancelled'}),source,now);
  assert.equal(planCandidate(cancelled,[known(c)]).action,'cancel');
  assert.equal(planCandidate(cancelled,[]).action,'hold');
  const failure=await collectImports([source],async()=>{throw new SourceFailure('rate_limited',7200);},[known(c)],now);
  assert.equal(failure.decisions.length,0);assert.equal(failure.failures[0].retryAfter,7200);assert.equal(failure.metrics.cancel,0);
});
test('expiry and recorded recurring closures are respected; no invented Bomber interval',()=>{
  assert.equal(normalizeEvent(eventFixture({startDate:'2026-01-01T11:00:00-05:00',endDate:'2026-01-01T12:00:00-05:00'}),source,now).decision,'skip');
  const recurring=eventFixture({startDate:'2026-12-01T10:00:00-05:00',endDate:'2027-04-30T14:00:00-04:00',recurrence:{frequency:'weekdays',start_date:'2026-12-01',end_date:'2027-04-30',start_time:'10:00',end_time:'14:00',excluded_dates:[],closures:[{start:'2026-12-12',end:'2027-01-10'}]}});
  const candidate=normalizeEvent(recurring,source,now);assert.equal(candidate.decision,'publish');assert.deepEqual((candidate.fields.recurrence as Record<string,unknown>).closures,[{start:'2026-12-12',end:'2027-01-10'}]);
  const [bomber]=parseBomber('Pay-What-You-Can Monday to Friday 10:30am excluding holidays while quantities last undergraduate WatCard December 12 to January 10',source,now);
  assert.equal(bomber.decision,'hold');assert.equal(bomber.fields.pricing_type,'pwyc');assert.equal(bomber.fields.ends_at,null);
});
test('robots disallows internal APIs and longest/specific rules win; private addresses are blocked',()=>{
  assert.equal(robotsAllowed('User-agent: *\nAllow: /\nDisallow: /api/','/api/events'),false);
  assert.equal(robotsAllowed('User-agent: *\nDisallow: /\nUser-agent: WATSFORFREEBot\nAllow: /events/','/events/one'),true);
  assert.equal(robotsAllowed('User-agent: WATS\nAllow: /\nUser-agent: WATSFORFREEBot\nDisallow: /events/','/events/one'),false);
  assert.throws(()=>robotsAllowed('User-agent: *\nCrawl-delay: 10','/events'));
  for(const ip of ['127.0.0.1','10.0.0.1','192.168.1.1','169.254.169.254','::1','::ffff:127.0.0.1'])assert.equal(publicAddress(ip),false);
});
test('daily keys use Toronto dates across DST and retries produce stable identities',async()=>{
  assert.equal(torontoJobKey(new Date('2027-01-01T02:00:00Z')),'daily:2026-12-31');
  assert.equal(torontoJobKey(new Date('2027-07-01T03:00:00Z')),'daily:2027-06-30');
  const first=await collectImports([source],async()=>fixtureHTML([eventFixture()]),[],now);
  const retry=await collectImports([source],async()=>fixtureHTML([eventFixture()]),[known(first.decisions[0].candidate)],now);
  assert.equal(first.decisions[0].action,'publish');assert.equal(retry.decisions[0].action,'merge');
});

test('an approved empty JSON feed is an honest success and never means delete missing records',async()=>{
 const result=await collectImports([{...source,kind:'verified-json'}],async()=>'[]',[],now);
 assert.deepEqual(result.successes,[source.id]);assert.equal(result.failures.length,0);assert.equal(result.decisions.length,0);
});

test('separate venue occurrences on a collection URL do not collapse into one item',()=>{
 const first=normalizeEvent(eventFixture(),source,now);
 const second=normalizeEvent(eventFixture({'@id':'different-event',location:{name:'Different venue',address:{streetAddress:'Different address',addressLocality:'Waterloo'}}}),source,now);
 assert.notEqual(first.identity,second.identity);assert.notEqual(first.fingerprint,second.fingerprint);
 assert.equal(planCandidate(second,[known(first)]).action,'publish');
 const noIds=[first,second].map((_,i)=>normalizeEvent(eventFixture({'@id':undefined,identifier:undefined,location:{name:`Venue ${i}`,address:{streetAddress:`${i} Campus Road`,addressLocality:'Waterloo'}}}),source,now));
 assert.notEqual(noIds[0].recordId,noIds[1].recordId);
});
