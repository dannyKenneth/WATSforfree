import type {Source} from '../../lib/imports/core.ts';
export const approvedFixtureSource:Source={id:'fixture-organizer',url:'https://example.com/events/fixture',kind:'jsonld',enabled:true,access_approved:true,publish_approved:true,official:true,permission_note:'Synthetic fixture, not a real access permission',organizers:['Fixture Club']};
export function eventFixture(overrides:Record<string,unknown>={}){return {
  '@type':'Event','@id':'fixture-event',url:'https://example.com/events/fixture',name:'Fixture lunch',description:'Free pizza for students. No purchase required. RSVP and student ID required; while supplies last.',
  startDate:'2027-01-18T11:00:00-05:00',endDate:'2027-01-18T13:00:00-05:00',organizer:{name:'Fixture Club'},
  location:{name:'Fixture venue, University of Waterloo',address:{streetAddress:'Fixture address',addressLocality:'Waterloo',addressRegion:'ON'}},...overrides,
};}
export const fixtureHTML=(events:unknown[])=>`<html><script type="application/ld+json">${JSON.stringify({'@graph':events})}</script></html>`;
