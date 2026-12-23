import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handleDailyImports,type DailyResult} from '../lib/imports/daily.ts';

const request=(authorization?:string)=>new Request('https://example.com/api/imports/daily',{headers:authorization?{authorization}:{}});
test('disabled or unauthorized scheduled calls cannot invoke imports or cleanup',async()=>{
  let calls=0;
  const run=async()=>{calls++;return {state:'finished'};};
  for(const [enabled,secret,header,status] of [[false,'fixture','Bearer fixture',503],[true,undefined,undefined,503],[true,'fixture',undefined,401],[true,'fixture','Bearer wrong',401]] as const){
    const response=await handleDailyImports(request(header),{enabled,secret,run});
    assert.equal(response.status,status);assert.equal(response.headers.get('cache-control'),'no-store');
  }
  assert.equal(calls,0);
});
test('daily responses distinguish successful refreshes and duplicates from failed source checks',async()=>{
  const cases:[DailyResult,number][]=[
    [{state:'finished',metrics:{publish:2,failed:0},expired:3},200],
    [{state:'duplicate',expired:0},200],
    [{state:'finished',metrics:{failed:1}},503],
    [{state:'disabled'},503],[{state:'unconfigured',expired:2},503],[{state:'backoff'},503],[{state:'retry_limit'},503],
  ];
  for(const [result,status] of cases){
    const response=await handleDailyImports(request('Bearer fixture'),{enabled:true,secret:'fixture',run:async()=>result});
    assert.equal(response.status,status);assert.deepEqual(await response.json(),result);
  }
});
test('storage errors produce a retryable response without leaking credentials',async()=>{
  const response=await handleDailyImports(request('Bearer fixture'),{enabled:true,secret:'fixture',run:async()=>{throw Error('private database details');}});
  assert.equal(response.status,503);assert.deepEqual(await response.json(),{state:'failed'});
});
