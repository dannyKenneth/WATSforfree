import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mapFixtures} from './fixtures/map.ts';
import {publicListing,visibleListings,findPublicListing} from '../lib/community.ts';
import {CAMPUS_BOUNDS,DEFAULT_MAP_FILTERS,mapFeedListings,groupVenues,clusterVenues,listingHref} from '../lib/community-map.ts';
const now=new Date('2026-12-21T16:00:00Z');
const raw=mapFixtures(now);
const rows=visibleListings(raw,now);
test('default shared filter keeps all eligible free food including upcoming and unknown-location cards',()=>{
  const feed=mapFeedListings(rows,DEFAULT_MAP_FILTERS,now.getTime());
  assert.equal(feed.length,5);
  const pins=groupVenues(feed,now.getTime());
  assert.equal(pins.flatMap(v=>v.listings).length,4);
  assert.ok(feed.some(r=>r.availability==='Upcoming'));
  assert.ok(!feed.some(r=>r.title==='Hidden draft'||r.title==='Expired fixture'));
  assert.ok(!pins.flatMap(v=>v.listings).some(r=>r.title==='Fixture unknown coordinates'));
});
test('both campus fixture venues fall inside initial/reset bounds',()=>{
  for(const [lat,lng] of [[43.4722101,-80.541051],[43.4720557,-80.5287585]]){
    assert.ok(lat>CAMPUS_BOUNDS[0][0]&&lat<CAMPUS_BOUNDS[1][0]);
    assert.ok(lng>CAMPUS_BOUNDS[0][1]&&lng<CAMPUS_BOUNDS[1][1]);
  }
});
test('campus/category/pricing filters supply the same posts to venue groups and cards',()=>{
  for(const campus of ['all','waterloo','laurier'])for(const category of ['food','merch','supplies'])for(const pricing of ['free','all'] as const){
    const feed=mapFeedListings(rows,{campus,category,pricing},now.getTime());
    const ids=groupVenues(feed,now.getTime()).flatMap(v=>v.listings).map(r=>r.id).sort();
    assert.deepEqual(ids,feed.filter(r=>r.coordinates).map(r=>r.id).sort());
    assert.ok(feed.every(r=>(campus==='all'||r.campus===campus)&&r.category===category&&(pricing==='all'||r.pricing==='Free')));
  }
});
test('shared venues retain all posts and each chooser/detail target is stable and publicly resolvable',()=>{
  const venues=groupVenues(mapFeedListings(rows,DEFAULT_MAP_FILTERS,now.getTime()),now.getTime());
  const shared=venues.find(v=>v.listings.length===2)!;
  assert.equal(shared.listings.length,2);
  for(const row of shared.listings){assert.equal(listingHref(row),`/listings/${row.id}`);assert.ok(findPublicListing(raw,row.id,now));}
  assert.equal(findPublicListing(raw,'99999999-9999-4999-8999-999999999999',now),null);
});
test('nearby venues cluster across a grid boundary and separate at close zoom without losing posts',()=>{
  const venues=groupVenues(mapFeedListings(rows,DEFAULT_MAP_FILTERS,now.getTime()),now.getTime());
  const project=(v:typeof venues[number])=>({x:v.longitude*10000,y:v.latitude*10000});
  const groups=clusterVenues(venues,project,13);
  assert.ok(groups.length<venues.length);
  assert.equal(groups.flat().flatMap(v=>v.listings).length,4);
  assert.equal(clusterVenues(venues,project,17).length,venues.length);
});
test('unverified/empty/future-verified venue coordinates never become pins',()=>{
  for(const patch of [{location_verified_at:null},{venue_address:''},{location:''},{location_verified_at:'2027-01-01T00:00:00Z'}]){
    const row=publicListing({...raw[0],...patch},now)!;
    assert.equal(row.coordinates,null);assert.equal(groupVenues([row],now.getTime()).length,0);
  }
});
