import type {SubmissionFields} from '../../lib/submissions.ts';
export const submissionFields:SubmissionFields={title:'Fixture food offer',organizer:'Fixture club',category:'food',campus:'waterloo',
  venue:'Fixture room',address:'Fixture address',start_date:'2027-02-01',start_time:'10:30',end_date:'2027-02-01',end_time:'14:00',
  what_is_free:'A fixture meal',conditions:'Student ID; no purchase required',pricing:'free',requires_purchase:false,requires_paid_ticket:false,
  source_link:'https://example.com/fixture',recurring_schedule:'',private_contact:'private@example.com'};
export function typeformFixture(){return {event_id:'fixture-event',event_type:'form_response',form_response:{form_id:'fixture-form',token:'stable-fixture-response',submitted_at:'2027-01-01T12:00:00Z',
  answers:Object.entries(submissionFields).map(([ref,value])=>typeof value==='boolean'?{type:'boolean',boolean:value,field:{ref}}:{type:'text',text:value,field:{ref}})}};}
