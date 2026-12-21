import { fixture } from './community.ts';
export function mapFixtures(now = new Date()) {
  const past = new Date(now.getTime()-3600000).toISOString();
  const end = new Date(now.getTime()+86400000).toISOString();
  const common={starts_at:past,ends_at:end,expires_at:end,last_checked_at:past,location_verified_at:past};
  const uw={...common,latitude:43.4722101,longitude:-80.541051,location:'Davis Centre (fixture)',venue_address:'University of Waterloo (test data)'};
  const wlu={...common,latitude:43.4720557,longitude:-80.5287585,campus:'laurier' as const,location:'Martin Luther University College (fixture)',venue_address:'Wilfrid Laurier (test data)'};
  return [
    fixture({...uw,title:'Fixture Waterloo lunch'}),
    fixture({...uw,id:'22222222-2222-4222-8222-222222222222',title:'Fixture Waterloo snacks'}),
    fixture({...wlu,id:'33333333-3333-4333-8333-333333333333',title:'Fixture Laurier meal'}),
    fixture({...wlu,id:'44444444-4444-4444-8444-444444444444',latitude:43.4725,title:'Fixture upcoming food',starts_at:new Date(now.getTime()+3600000).toISOString()}),
    fixture({...uw,id:'55555555-5555-4555-8555-555555555555',title:'Fixture merch',category:'merch'}),
    fixture({...wlu,id:'66666666-6666-4666-8666-666666666666',title:'Fixture supplies',category:'supplies'}),
    fixture({...wlu,id:'77777777-7777-4777-8777-777777777777',title:'Fixture PWYC meal',pricing_type:'pwyc'}),
    fixture({...common,id:'88888888-8888-4888-8888-888888888888',title:'Fixture unknown coordinates'}),
    fixture({...uw,id:'99999999-9999-4999-8999-999999999999',title:'Hidden draft',publication_status:'draft'}),
    fixture({...uw,id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',title:'Expired fixture',ends_at:past,expires_at:past}),
  ];
}
