// Database-free, read-only. No environment loading or publication mode.
import {readFile,open,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fetchPermittedSource} from '../lib/imports/fetch.ts';
import {parseSponsorPage} from '../lib/sponsor/public-page.ts';
import {SPONSOR_URL,SPONSOR_SCRIPT} from '../lib/sponsor/core.ts';
import {sponsorHTML,sponsorScript,fixtureOffer} from '../tests/fixtures/sponsor.ts';
const args=process.argv.slice(2);
if(!['--fixtures','--live','--files'].includes(args[0]??'')){
  process.stdout.write('Usage: npm run sponsor:dry-run -- --fixtures | --live | --files page.html renderer.js\n');process.exit(0);
}
const lockPath=resolve('.sponsor-dry-run.lock');let lock;
try{
  lock=await open(lockPath,'wx');
  let html:string,script:string,at=new Date();
  if(args[0]==='--fixtures'){
    html=sponsorHTML;script=sponsorScript([fixtureOffer()]);at=new Date('2026-12-21T16:00:00Z');
  }else if(args[0]==='--files'){
    if(args.length!==3)throw Error('two_public_files_required');
    html=await readFile(resolve(args[1]),'utf8');script=await readFile(resolve(args[2]),'utf8');
  }else{
    const fetchPage=(url:string)=>fetchPermittedSource({id:'chef-on-call',url,kind:'jsonld',enabled:true,access_approved:true,publish_approved:false,official:true,
      permission_note:'User-authorized one-off public sponsor inspection only; not scheduled access approval',organizers:[]});
    html=await fetchPage(SPONSOR_URL+'?campus=waterloo');script=await fetchPage(SPONSOR_SCRIPT);
  }
  const snapshot=parseSponsorPage(html,script,at);
  process.stdout.write(JSON.stringify({mode:'READ-ONLY: no database or publication',source:SPONSOR_URL,market:'Waterloo',...snapshot},null,2)+'\n');
}catch(error){process.stdout.write(JSON.stringify({state:'failed',reason:error instanceof Error&&/^[a-z0-9_]+$/.test(error.message)?error.message:'sponsor_source_failed',published:0})+'\n');process.exitCode=1;}
finally{if(lock){await lock.close();await unlink(lockPath);}}
