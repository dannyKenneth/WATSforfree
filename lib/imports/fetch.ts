import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';
import {request} from 'node:https';
import {canonicalURL,type Source} from './core.ts';
export class SourceFailure extends Error{
  retryAfter:number;
  constructor(code:string,retryAfter=3600){super(code);this.retryAfter=retryAfter;}
}
export function publicAddress(ip:string){
  if(isIP(ip)===4){const [a,b]=ip.split('.').map(Number);return !(a===0||a===10||a===127||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&b===168||a===100&&b>=64&&b<=127||a>=224||a===198&&(b===18||b===19)||a===192&&(b===0||b===88)||a===198&&b===51||a===203&&b===0);}
  // Fail closed on mapped/transitional IPv6; only global unicast is supported.
  return isIP(ip)===6&&/^[23][0-9a-f]{3}:/i.test(ip)&&!/^2001:(?:db8|0:|10:)/i.test(ip);
}
export function robotsAllowed(text:string,path:string){
  const groups:{agents:string[];rules:{allow:boolean;path:string}[];delay:number}[]=[];
  let group={agents:[] as string[],rules:[] as {allow:boolean;path:string}[],delay:0};let hasRule=false;
  for(const line of text.split(/\r?\n/)){
    const clean=line.split('#')[0].trim(),colon=clean.indexOf(':');if(colon<0)continue;
    const key=clean.slice(0,colon).toLowerCase(),v=clean.slice(colon+1).trim();
    if(key==='user-agent'){if(hasRule){groups.push(group);group={agents:[],rules:[],delay:0};hasRule=false;}group.agents.push(v.toLowerCase());}
    else if(group.agents.length&&(key==='allow'||key==='disallow')){hasRule=true;if(v)group.rules.push({allow:key==='allow',path:v});}
    else if(group.agents.length&&key==='crawl-delay'){hasRule=true;group.delay=Number(v)||0;}
  }
  groups.push(group);
  const specificity=(g:typeof group)=>Math.max(0,...g.agents.filter(a=>a!=='*'&&'watsforfreebot'.includes(a)).map(a=>a.length));
  const longest=Math.max(0,...groups.map(specificity));
  const chosen=longest?groups.filter(g=>specificity(g)===longest):groups.filter(g=>g.agents.includes('*'));
  if(chosen.some(g=>g.delay>1))throw new SourceFailure('crawl_delay_requires_manual_schedule');
  const matches=chosen.flatMap(g=>g.rules).filter(r=>{
    const end=r.path.endsWith('$');const body=(end?r.path.slice(0,-1):r.path).split('*').map(p=>p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('.*');
    return new RegExp('^'+body+(end?'$':'')).test(path);
  }).sort((a,b)=>b.path.length-a.path.length||Number(b.allow)-Number(a.allow));
  return matches[0]?.allow??true;
}
const lastRequest=new Map<string,number>();
async function get(url:URL,maxBytes:number){
  if(url.protocol!=='https:'||url.port||url.username||url.password||isIP(url.hostname.replace(/^\[|\]$/g,'')))throw new SourceFailure('unsafe_url');
  const wait=Math.max(0,(lastRequest.get(url.hostname)??0)+1100-Date.now());
  if(wait)await new Promise(resolve=>setTimeout(resolve,wait));
  lastRequest.set(url.hostname,Date.now());
  const addresses=await lookup(url.hostname,{all:true,family:4});
  if(!addresses.length||addresses.some(a=>!publicAddress(a.address)))throw new SourceFailure('private_address');
  const pinned=addresses[0];
  return new Promise<{body:string;status:number;retryAfter:number;contentType:string}>((resolve,reject)=>{
    const timer=setTimeout(()=>req.destroy(new SourceFailure('fetch_timeout')),8000);
    const req=request(url,{family:4,method:'GET',headers:{'User-Agent':'WATSFORFREEBot/1.0','Accept':'text/html, application/ld+json, application/json, text/plain'},
      lookup:(_host,_options,callback)=>callback(null,pinned.address,pinned.family)},res=>{
      const status=res.statusCode??0;
      const retry=Math.max(3600,Math.min(86400,Number(res.headers['retry-after'])||Math.ceil((Date.parse(String(res.headers['retry-after']))-Date.now())/1000)||3600));
      if(status!==200){clearTimeout(timer);res.resume();reject(new SourceFailure(status===429?'rate_limited':status===401||status===403?'access_denied':status>=300&&status<400?'redirect_requires_approval':`http_${status}`,retry));return;}
      const chunks:Buffer[]=[];let size=0;
      res.on('data',(chunk:Buffer)=>{size+=chunk.length;if(size>maxBytes){req.destroy(new SourceFailure('body_too_large'));return;}chunks.push(chunk);});
      res.on('end',()=>{clearTimeout(timer);resolve({body:Buffer.concat(chunks).toString('utf8'),status,retryAfter:retry,contentType:String(res.headers['content-type']??'')});});
      res.on('error',error=>{clearTimeout(timer);reject(error);});
    });
    req.on('error',error=>{clearTimeout(timer);reject(error instanceof SourceFailure?error:new SourceFailure('network_failure'));});req.end();
  });
}
export async function fetchPermittedSource(source:Source){
  if(!source.enabled||!source.access_approved||!source.permission_note||source.kind==='manual')throw new SourceFailure('manual_or_unapproved');
  canonicalURL(source.url);const url=new URL(source.url);
  const robots=await get(new URL('/robots.txt',url),128000);
  if(!robots.contentType.includes('text/plain')||!/^\s*User-agent\s*:/mi.test(robots.body))throw new SourceFailure('robots_unreadable');
  if(!robotsAllowed(robots.body,url.pathname+url.search))throw new SourceFailure('robots_denied');
  // Respect a minimum interval between robots and page requests, without retries.
  await new Promise(resolve=>setTimeout(resolve,1100));
  return (await get(url,1000000)).body;
}
