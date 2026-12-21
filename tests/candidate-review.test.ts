import {test} from 'node:test';
import assert from 'node:assert/strict';
import {processCandidateResolution} from '../lib/candidate-review.ts';
function request(action='reject'){
  const form=new FormData();
  for(const [key,value] of Object.entries({id:'11111111-1111-4111-8111-111111111111',version:'2',listing_version:'3',action,note:'Verified duplicate source',confirmed:'on'}))form.set(key,value);
  return form;
}
test('candidate resolution authorizes first and accepts only confirmed versioned commands',async()=>{
  let calls=0;
  await assert.rejects(processCandidateResolution(request(),async()=>{throw Error('Non-admin');}));
  for(const field of ['id','version','listing_version','note','confirmed']){
    const form=request();form.set(field,'invalid');
    if(field==='note')form.set(field,'');
    await assert.rejects(processCandidateResolution(form,async()=>async()=>{calls++;}));
  }
  assert.equal(calls,0);
  for(const action of ['merge','reject']){
    await processCandidateResolution(request(action),async()=>async command=>{assert.equal(command.action,action);assert.equal(command.version,2);assert.equal(command.listingVersion,3);calls++;});
  }
  assert.equal(calls,2);
  await assert.rejects(processCandidateResolution(request('cancel'),async()=>async()=>{calls++;}));
});
