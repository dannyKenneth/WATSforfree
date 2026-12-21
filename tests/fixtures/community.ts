import type { CommunityListing } from '../../lib/community.ts';
// Synthetic examples, never imported by app/ or lib/ production entry points.
export function fixture(overrides: Partial<CommunityListing> = {}): CommunityListing {
  return {id:'11111111-1111-4111-8111-111111111111',slug:'test-campus-giveaway',title:'Test campus giveaway',
    summary:'Synthetic test data',organizer:'Test organizer',category:'food',pricing_type:'free',price_conditions:'No purchase required',
    requires_purchase:false,requires_paid_ticket:false,eligibility:'Test students',campus:'waterloo',location:'Test venue',venue_address:'Test address',
    latitude:null,longitude:null,location_verified_at:null,starts_at:'2026-12-21T15:00:00Z',ends_at:'2026-12-21T18:00:00Z',
    event_timezone:'America/Toronto',recurrence:null,availability:'available',availability_notes:'While test supplies last',expires_at:'2026-12-21T18:00:00Z',
    publication_status:'published',verification_status:'verified',source_url:'https://example.com/test',source_record_id:'test-only',last_checked_at:'2026-12-20T12:00:00Z',...overrides};
}
export function recurring(overrides: Partial<CommunityListing> = {}): CommunityListing {
  return fixture({starts_at:'2026-01-01T05:00:00Z',ends_at:'2028-01-01T05:00:00Z',expires_at:'2028-01-01T05:00:00Z',
    last_checked_at:'2026-01-01T00:00:00Z',recurrence:{frequency:'weekdays',start_date:'2026-01-01',end_date:'2027-12-31',start_time:'10:30',end_time:'14:00',excluded_dates:[],closures:[]},...overrides});
}
