// Synthetic public-page shape only. Never contains real promotion codes.
export const sponsorHTML='<script src="student-offers.js"></script><article data-offer-card="0"></article><article data-offer-card="1"></article><script>var marketKey = StudentOffers.select(window.location.search); var campaign = StudentOffers.campaignFor(marketKey); var offer = campaign.offers[index]; card.hidden = !offer;</script>';
export const fixtureOffer=(patch:Record<string,unknown>={})=>({
  title:'Fixture student meal promotion',copy:'Save $2 with a $10 purchase.',fine:'Valid December 1–31, 2026. Student ID required. One redemption.',term:'fixture-meal',code:'SYNTHETIC_DO_NOT_COPY',...patch,
});
export function sponsorScript(offers:unknown[],patch:{end?:string;terms?:string}={}){
  return '(function(root){var markets={waterloo:{name:"Waterloo",offers:[{}]},western:{offers:[]}};'+
    'var starts=Date.parse("2026-12-01T05:00:00Z");var ends=Date.parse('+JSON.stringify(patch.end??'2027-01-01T05:00:00Z')+');'+
    'var publicOffers='+JSON.stringify(offers)+';'+
    'function campaignFor(marketKey,now=Date.now()){var market=markets[marketKey];var available=now>=starts&&now<ends&&market.offers.length>0;'+
    'return {terms:'+JSON.stringify(patch.terms??'Valid December 1–31, 2026. Direct ordering only.')+',channel:"Web ordering",offers:available?publicOffers:[]};}'+
    "function select(search){var params=new URLSearchParams(search);var explicit=params.get('campus');if(Object.prototype.hasOwnProperty.call(markets,explicit))return explicit;return 'waterloo';}"+
    "var api={select:select,campaignFor:campaignFor};if(typeof module==='object'&&module.exports)module.exports=api;else root.StudentOffers=api;"+
    '})(this);';
}
