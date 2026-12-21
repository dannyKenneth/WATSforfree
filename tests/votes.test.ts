import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,recurring} from './fixtures/community.ts';
import {publicListing,type CommunityListing} from '../lib/community.ts';
import {isVoteEligible,hasVoting,processVote,voteIntent,listingReturnPath,decodeVote,type VoteValue} from '../lib/votes.ts';
const now=new Date('2026-12-21T16:00:00Z');
const listing=fixture();
function repository(){
  const votes=new Map<string,VoteValue>();
  let row:CommunityListing=listing;
  let writes=0;
  function deps(account:string|null){return {
    session:async()=>account,
    listing:async()=>publicListing(row,now),
    write:async(id:string,value:VoteValue)=>{
      // Fake repository exercises command semantics; PostgreSQL locking/RLS is
      // covered by the separate local-only SQL integration test, not this Map.
      writes++;const key=`${id}:${account}`;
      if(value===0)votes.delete(key);else votes.set(key,value);
      return {score:[...votes.values()].reduce<number>((sum,v)=>sum+v,0),ownVote:votes.get(key)??0,signedIn:true};
    },
  };}
  return {deps,votes,read:(account:string)=>({score:[...votes.values()].reduce<number>((sum,v)=>sum+v,0),ownVote:votes.get(`${listing.id}:${account}`)??0,signedIn:true}),setRow:(v:CommunityListing)=>{row=v;},writes:()=>writes};
}
test('anonymous vote commands are rejected before reads/writes and never accept a client user ID',async()=>{
  const db=repository();await assert.rejects(processVote(listing.id,1,db.deps(null),now),{message:'auth'});
  assert.equal(db.writes(),0);assert.equal(db.votes.size,0);
  await assert.rejects(processVote(listing.id,{user_id:'other-account',value:1},db.deps('alice'),now),{message:'invalid'});
});
test('repeated explicit upvotes, switching, repeated removal and separate accounts have exact scores',async()=>{
  const db=repository();const alice=db.deps('alice'),bob=db.deps('bob');
  assert.equal((await processVote(listing.id,1,alice,now)).score,1);
  assert.equal((await processVote(listing.id,1,alice,now)).score,1);assert.equal(db.votes.size,1);
  assert.equal((await processVote(listing.id,-1,alice,now)).score,-1);
  assert.equal((await processVote(listing.id,1,bob,now)).score,0);assert.equal(db.votes.size,2);
  assert.equal((await processVote(listing.id,0,alice,now)).score,1);
  assert.equal((await processVote(listing.id,0,alice,now)).score,1);assert.equal(db.votes.size,1);
  assert.equal((await processVote(listing.id,0,bob,now)).score,0);
});
test('simultaneous repeat commands target one row; reopening a repository session preserves selected state',async()=>{
  const db=repository();await Promise.all(Array.from({length:12},()=>processVote(listing.id,1,db.deps('alice'),now)));
  assert.equal(db.votes.size,1);
  const writesBeforeRefresh=db.writes();
  const refreshed=db.read('alice');assert.equal(db.writes(),writesBeforeRefresh);
  assert.deepEqual(refreshed,{score:1,ownVote:1,signedIn:true});
});
test('all Free categories qualify, but PWYC, Other, private states, expired and exhausted schedules cannot receive votes',async()=>{
  for(const category of ['food','merch','supplies'] as const)assert.ok(isVoteEligible(fixture({category}),now));
  const invalid=[...['pending','draft','unpublished','rejected','cancelled','expired'].map(publication_status=>fixture({publication_status})),
    fixture({pricing_type:'pwyc'}),fixture({pricing_type:'other'}),fixture({requires_purchase:true}),fixture({requires_paid_ticket:true}),
    fixture({verification_status:'unverified'}),fixture({expires_at:now.toISOString()}),fixture({ends_at:now.toISOString()})];
  const exhausted=recurring();exhausted.recurrence!.end_date='2026-12-01';invalid.push(exhausted);
  for(const row of invalid){
    assert.equal(isVoteEligible(row,now),false);const db=repository();db.setRow(row);
    await assert.rejects(processVote(row.id,1,db.deps('alice'),now),{message:'ineligible'});assert.equal(db.writes(),0);
  }
  assert.equal(hasVoting({pricing:'Pay what you can',category:'food'}),false);
});
test('stale/unpublished requests and server write errors leave confirmed client state unchanged',async()=>{
  const db=repository();const current=await processVote(listing.id,1,db.deps('alice'),now);
  db.setRow(fixture({publication_status:'unpublished'}));
  await assert.rejects(processVote(listing.id,-1,db.deps('alice'),now));
  assert.equal(current.ownVote,1);assert.equal(current.score,1);assert.equal(db.writes(),1);
  const broken={...db.deps('alice'),listing:async()=>publicListing(listing,now),write:async()=>{throw new Error('unavailable');}};
  await assert.rejects(processVote(listing.id,-1,broken,now));assert.equal(current.score,1);
});
test('selected arrows remove votes, and safe return paths block external or arbitrary redirects',()=>{
  assert.equal(voteIntent(1,1),0);assert.equal(voteIntent(-1,-1),0);assert.equal(voteIntent(1,-1),-1);assert.equal(voteIntent(0,1),1);
  const path=`/listings/${listing.id}`;assert.equal(listingReturnPath(path),path);
  for(const path of ['https://evil.example','//evil.example','/admin','/listings/x','/listings/'+listing.id+'?next=https://evil.example',null])assert.equal(listingReturnPath(path),'/listings');
});
test('vote DTO publishes only score, own state and sign-in flag, not voter identities',()=>{
  assert.deepEqual(decodeVote({score:'12',own_vote:1,user_id:'not-public'},true),{score:12,ownVote:1,signedIn:true});
  assert.deepEqual(decodeVote({score:12,own_vote:1},false),{score:12,ownVote:0,signedIn:false});
  assert.throws(()=>decodeVote({score:'invalid',own_vote:1},true));
});
