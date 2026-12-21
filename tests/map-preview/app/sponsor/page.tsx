import SponsorSection from '@/components/SponsorSection';
import CommunityFeed from '@/components/CommunityFeed';
import {visibleListings} from '@/lib/community';
import {reconcileSponsorOffers,visibleSponsorOffers,type SponsorOffer} from '@/lib/sponsor/core';
import {mapFixtures} from '../../../fixtures/map';
import {recurring} from '../../../fixtures/community';
export const dynamic='force-dynamic';
export default async function SponsorPreview({searchParams}:{searchParams:Promise<{scenario?:string}>}){
  const {scenario}=await searchParams,at=new Date();
  const make=(id:string,title:string):SponsorOffer=>({id,title,terms:'Fixture promotion: save $2 with a $10 purchase.',conditions:'SYNTHETIC: student ID required; official sponsor link for redemption.',valid_from:null,valid_until:null,position:id==='fixture-one'?0:1});
  const first=reconcileSponsorOffers([],{offers:[make('fixture-one','Fixture sponsor one'),make('fixture-two','Fixture sponsor two')],checkedAt:at.toISOString()},at);
  const next=scenario==='one'?reconcileSponsorOffers(first.rows,{offers:[make('fixture-one','Fixture sponsor updated')],checkedAt:at.toISOString()},at):
    scenario==='empty'?reconcileSponsorOffers(first.rows,{offers:[],checkedAt:at.toISOString()},at):
    scenario==='failed'?reconcileSponsorOffers(first.rows,null,at):first;
  const start=new Date(at.getTime()-14*86400000),end=new Date(at.getTime()+14*86400000);
  const localDay=(date:Date)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
  const regular=recurring({id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',title:'Fixture recurring meal',starts_at:start.toISOString(),ends_at:end.toISOString(),expires_at:end.toISOString(),last_checked_at:start.toISOString(),recurrence:{frequency:'weekdays',start_date:localDay(start),end_date:localDay(end),start_time:'10:30',end_time:'14:00',excluded_dates:[],closures:[]}});
  return <><SponsorSection offers={visibleSponsorOffers(next.rows,next.healthy,at)}/><CommunityFeed listings={visibleListings([regular,...mapFixtures()],at)}/></>;
}
