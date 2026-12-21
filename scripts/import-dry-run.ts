// Read-only: this CLI never imports database code, loads .env, or has an apply mode.
import {readFile,open,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {collectImports} from '../lib/imports/runner.ts';
import {fetchPermittedSource} from '../lib/imports/fetch.ts';
import type {Source} from '../lib/imports/core.ts';
import {approvedFixtureSource,eventFixture,fixtureHTML} from '../tests/fixtures/imports.ts';

const args=process.argv.slice(2);
let sources:Source[]=[];let mode='';let fakeBody:string|null=null;
if(args.length===1&&args[0]==='--fixtures'){
  mode='SYNTHETIC FIXTURES ONLY — never published';sources=[approvedFixtureSource];
  fakeBody=fixtureHTML([
    eventFixture(),eventFixture(),
    eventFixture({'@id':'paid',url:'https://example.com/events/paid',description:'Free pizza with purchase required.'}),
    eventFixture({'@id':'vague',url:'https://example.com/events/vague',description:'Free admission. Refreshments available.'}),
  ]);
}else if(args.length===1&&args[0]==='--live-wusa'){
  mode='LIVE PUBLIC READ-ONLY — no database and no publication';
  sources=[{id:'wusa-bomber',url:'https://wusa.ca/services/student-supports/pwyc/',kind:'bomber',enabled:true,access_approved:true,publish_approved:false,official:true,
    permission_note:'User-authorized one-off public-source inspection only; not recurring automation or republication approval',organizers:['Waterloo Undergraduate Student Association']}];
}else if(args.length===2&&args[0]==='--sources'){
  mode='APPROVED MANIFEST READ-ONLY — no database and no publication';sources=JSON.parse(await readFile(resolve(args[1]),'utf8'));
  if(!Array.isArray(sources)||sources.length>3)throw Error('Manifest must have at most three explicitly approved pages');
}else{process.stdout.write('Usage: npm run imports:dry-run -- --fixtures | --live-wusa | --sources path/to/approved-manifest.json\n');process.exit(0);}
const lockPath=resolve('.imports-dry-run.lock');
let lock;
try{
  lock=await open(lockPath,'wx');
  const report=await collectImports(sources,async source=>fakeBody??await fetchPermittedSource(source),[],fakeBody?new Date('2026-12-21T16:00:00Z'):new Date());
  process.stdout.write(JSON.stringify({mode,jobKey:report.jobKey,metrics:report.metrics,failures:report.failures,
    candidates:report.decisions.map(d=>({title:d.candidate.fields.title,organizer:d.candidate.fields.organizer,category:d.candidate.fields.category,start:d.candidate.fields.starts_at,end:d.candidate.fields.ends_at,venue:d.candidate.fields.location,pricing:d.candidate.fields.pricing_type,action:d.action,reason:d.reason}))},null,2)+'\n');
}finally{if(lock){await lock.close();await unlink(lockPath);}}
