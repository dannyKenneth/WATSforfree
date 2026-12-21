import {publicListing,type CommunityListing,type PublicListing} from './community.ts';
export type VoteValue=-1|0|1;
export type VoteSnapshot={score:number;ownVote:VoteValue;signedIn:boolean};
export function isVoteEligible(row:CommunityListing,now=new Date()) {
  return row.pricing_type==='free'&&publicListing(row,now)!==null;
}
export function hasVoting(listing:Pick<PublicListing,'pricing'|'category'>) {
  return listing.pricing==='Free'&&['food','merch','supplies'].includes(listing.category);
}
export function voteIntent(current:VoteValue,clicked:-1|1):VoteValue {return current===clicked?0:clicked;}
export function listingReturnPath(input:unknown) {
  return typeof input==='string'&&/^\/listings\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(input)?input:'/listings';
}
export function decodeVote(input:unknown,signedIn:boolean):VoteSnapshot {
  if(!input||typeof input!=='object')throw new Error('Invalid vote state');
  const v=input as Record<string,unknown>;
  const score=Number(v.score),ownVote=Number(v.own_vote);
  if(!Number.isSafeInteger(score)||![-1,0,1].includes(ownVote))throw new Error('Invalid vote state');
  return {score,ownVote:(signedIn?ownVote:0) as VoteValue,signedIn};
}
export class VoteError extends Error {
  reason:'auth'|'invalid'|'ineligible'|'unavailable';
  constructor(reason:'auth'|'invalid'|'ineligible'|'unavailable'){super(reason);this.reason=reason;}
}
export async function processVote(id:unknown,requested:unknown,deps:{
  session:()=>Promise<string|null>;
  listing:(id:string)=>Promise<PublicListing|null>;
  write:(id:string,vote:VoteValue)=>Promise<VoteSnapshot>;
},now=new Date()) {
  if(!await deps.session())throw new VoteError('auth');
  if(typeof id!=='string'||listingReturnPath(`/listings/${id}`)!==`/listings/${id}`||![-1,0,1].includes(requested as number))throw new VoteError('invalid');
  const row=await deps.listing(id);
  if(!row||!hasVoting(row)||Date.parse(row.nextEnd)<=now.getTime())throw new VoteError('ineligible');
  // Identity is supplied exclusively by the server session / database auth.uid().
  return deps.write(id,requested as VoteValue);
}
