import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, recurring } from './fixtures/community.ts';
import { publicListing, visibleListings, filterListings, mapListings, nextOccurrence, findPublicListing } from '../lib/community.ts';

const now=new Date('2026-12-21T16:00:00Z');
test('feed and detail-ID lookup fail closed on every private state and unverified records',()=>{
  for(const publication_status of ['draft','pending','rejected','unpublished','cancelled','expired']) {
    const row=fixture({publication_status});
    assert.equal(findPublicListing([row],row.id,now),null);
    assert.deepEqual(visibleListings([row],now),[]);
  }
  assert.equal(publicListing(fixture({verification_status:'unverified'}),now),null);
  assert.equal(publicListing(fixture({last_checked_at:null}),now),null);
  assert.equal(publicListing(fixture({last_checked_at:'2027-01-01T00:00:00Z'}),now),null);
});
test('free and PWYC share feed/map; purchase, paid ticket and other prices are ineligible',()=>{
  const geo={latitude:43.47,longitude:-80.54,location_verified_at:'2026-12-20T00:00:00Z'};
  const rows=visibleListings([fixture({...geo}),fixture({...geo,id:'22222222-2222-4222-8222-222222222222',pricing_type:'pwyc'})],now);
  assert.equal(rows.length,2);assert.equal(mapListings(rows,now).length,2);
  for(const patch of [{pricing_type:'other' as const},{requires_purchase:true},{requires_paid_ticket:true}]) assert.equal(publicListing(fixture(patch),now),null);
});
test('future offers are upcoming; expired/unavailable offers disappear; unknown availability is explicit',()=>{
  const row=publicListing(fixture(),new Date('2026-12-21T14:00:00Z'))!;
  assert.equal(row.availability,'Upcoming');assert.equal(mapListings([row],new Date('2026-12-21T14:00:00Z')).length,0);
  assert.equal(publicListing(fixture(),new Date('2026-12-21T18:00:00Z')),null);
  assert.equal(publicListing(fixture({availability:'unavailable'}),now),null);
  assert.equal(publicListing(fixture({availability:'unknown'}),now)?.availability,'Availability unconfirmed');
});
test('category/campus filters intersect and map requires verified food coordinates',()=>{
  const rows=visibleListings([fixture(),fixture({id:'two',category:'merch',campus:'laurier'}),fixture({id:'three',category:'supplies',campus:'community'})],now);
  assert.equal(filterListings(rows,'merch','laurier').length,1);
  assert.equal(filterListings(rows,'food','laurier').length,0);
  assert.equal(filterListings(rows,'supplies','community').length,1);
  assert.equal(mapListings(rows,now).length,0);
});
test('private and submitter information cannot pass the public DTO boundary',()=>{
  const row={...fixture(),admin_notes:'secret',submitter_data:{email:'private@example.com'},source_evidence:{raw:'private'}};
  const result=JSON.stringify(publicListing(row,now));
  assert.ok(!result.includes('secret'));assert.ok(!result.includes('private'));assert.ok(!result.includes('source_evidence'));
});
test('current recurring offers rank above one-offs and show their next eligible occurrence',()=>{
  const row=recurring({id:'recurring'});
  const rows=visibleListings([fixture(),row],now);
  assert.equal(rows[0].id,'recurring');assert.match(rows[0].schedule,/Weekdays/);
  assert.equal(nextOccurrence(row,new Date('2026-12-26T12:00:00Z'))?.start.toISOString(),'2026-12-28T15:30:00.000Z');
});
test('closures, exceptions, series end and expiration are honored',()=>{
  const row=recurring();row.recurrence!.excluded_dates=['2026-12-21'];row.recurrence!.closures=[{start:'2026-12-22',end:'2027-01-10'}];
  assert.equal(nextOccurrence(row,now)?.start.toISOString(),'2027-01-11T15:30:00.000Z');
  row.recurrence!.end_date='2026-12-31';assert.equal(nextOccurrence(row,now),null);
  assert.equal(nextOccurrence(recurring({expires_at:now.toISOString()}),now),null);
});
test('Toronto schedule stays at local 10:30 across spring and fall time changes',()=>{
  for(const [date,expected] of [['2026-03-06T00:00:00Z','2026-03-06T15:30:00.000Z'],['2026-03-09T00:00:00Z','2026-03-09T14:30:00.000Z'],['2026-10-30T00:00:00Z','2026-10-30T14:30:00.000Z'],['2026-11-02T00:00:00Z','2026-11-02T15:30:00.000Z']]) assert.equal(nextOccurrence(recurring(),new Date(date))?.start.toISOString(),expected);
});
test('nonexistent spring wall times skip that day; ambiguous fall times choose earlier instant',()=>{
  const row=recurring();Object.assign(row.recurrence!,{frequency:'daily',start_time:'02:30',end_time:'03:30'});
  assert.equal(nextOccurrence(row,new Date('2026-03-08T05:00:00Z'))?.start.toISOString(),'2026-03-09T06:30:00.000Z');
  Object.assign(row.recurrence!,{start_time:'01:30',end_time:'02:30'});
  assert.equal(nextOccurrence(row,new Date('2026-11-01T04:00:00Z'))?.start.toISOString(),'2026-11-01T05:30:00.000Z');
});
test('weekly/overnight schedules and malformed recurrence fail safely',()=>{
  const row=recurring();Object.assign(row.recurrence!,{frequency:'weekly',weekdays:[1],start_time:'23:00',end_time:'01:00'});
  assert.equal(nextOccurrence(row,new Date('2026-12-22T05:30:00Z'))?.start.toISOString(),'2026-12-22T04:00:00.000Z');
  row.recurrence!.start_time='99:00';assert.equal(publicListing(row,now),null);
});
