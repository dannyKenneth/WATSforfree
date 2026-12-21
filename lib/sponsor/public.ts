export const SPONSOR_URL='https://chefoncalldelivery.com/studentdeals';
export const FRESH_HOURS=30;
export type SponsorOffer={
  id:string; title:string; terms:string; conditions:string;
  valid_from:string|null; valid_until:string|null; position:number;
};
export type StoredSponsorOffer=SponsorOffer&{active:boolean;verified_at:string;verified_until:string};
export type SponsorSnapshot={offers:SponsorOffer[];checkedAt:string};
export function visibleSponsorOffers(rows:StoredSponsorOffer[],healthy:boolean,at=new Date()){
  return healthy?rows.filter(o=>o.active&&Date.parse(o.verified_at)<=at.getTime()&&Date.parse(o.verified_until)>at.getTime()
    &&(!o.valid_from||Date.parse(o.valid_from)<=at.getTime())&&(!o.valid_until||Date.parse(o.valid_until)>at.getTime()))
    .sort((a,b)=>a.position-b.position):[];
}
