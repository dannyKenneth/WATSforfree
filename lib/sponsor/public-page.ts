// Parse data from the official public renderer. Never execute fetched JavaScript.
import acorn from 'next/dist/compiled/acorn/acorn.js';
import {normalizeCampaign,type SponsorSnapshot} from './core.ts';
type Ast={type:string;[key:string]:unknown};
const node=(v:unknown):Ast=>{
  if(!v||typeof v!=='object'||!('type'in v)||typeof v.type!=='string')throw Error('sponsor_renderer_changed');
  return v as Ast;
};
const nodes=(v:unknown)=>{if(!Array.isArray(v))throw Error('sponsor_renderer_changed');return v.map(node);};
const key=(v:unknown)=>{if(typeof v!=='string'||['__proto__','constructor','prototype'].includes(v))throw Error('sponsor_renderer_changed');return v;};

export function readPublicCampaign(script:string,at:Date):unknown{
  if(script.length>100000)throw Error('sponsor_renderer_too_large');
  const program=node(acorn.parse(script,{ecmaVersion:'latest'}));
  const expressions=nodes(program.body).filter(n=>n.type==='ExpressionStatement');
  const call=node(expressions[0]?.expression),fn=node(call.callee);
  if(call.type!=='CallExpression'||fn.type!=='FunctionExpression')throw Error('sponsor_renderer_changed');
  const body=nodes(node(fn.body).body);
  const exportsText="if(typeofmodule==='object'&&module.exports)module.exports=api;elseroot.StudentOffers=api;";
  for(const statement of body){
    if(['VariableDeclaration','FunctionDeclaration'].includes(statement.type))continue;
    if(statement.type==='ExpressionStatement'&&node(statement.expression).type==='Literal'&&node(statement.expression).value==='use strict')continue;
    if(statement.type==='IfStatement'&&script.slice(Number(statement.start),Number(statement.end)).replace(/\s+/g,'')===exportsText)continue;
    throw Error('sponsor_renderer_changed');
  }
  const functions=body.filter(n=>n.type==='FunctionDeclaration');
  const selector=functions.find(n=>node(n.id).name==='select');
  if(!selector)throw Error('sponsor_market_selection_changed');
  const campaign=functions.find(n=>node(n.id).name==='campaignFor');
  if(!campaign)throw Error('sponsor_renderer_changed');
  const declarations=new Map<string,Ast>();
  for(const statement of body.filter(n=>n.type==='VariableDeclaration')){
    for(const d of nodes(statement.declarations))declarations.set(key(node(d.id).name),node(d.init));
  }
  const api=declarations.get('api');
  if(!api||api.type!=='ObjectExpression'||!['select','campaignFor'].every(name=>nodes(api.properties).some(p=>node(p.key).name===name&&node(p.value).name===name)))throw Error('sponsor_renderer_changed');
  const env=new Map<string,unknown>([['search','?campus=waterloo'],['now',at.getTime()]]);
  const resolving=new Set<string>();let budget=0;
  function evaluate(ast:Ast):unknown{
    if(++budget>10000)throw Error('sponsor_renderer_limit');
    switch(ast.type){
      case 'Literal':if(ast.regex||!['string','number','boolean'].includes(typeof ast.value)&&ast.value!==null)throw Error('sponsor_renderer_changed');return ast.value;
      case 'Identifier':{
        const name=key(ast.name);if(env.has(name))return env.get(name);
        if(resolving.has(name)||!declarations.has(name))throw Error('sponsor_renderer_changed');
        resolving.add(name);const value=evaluate(declarations.get(name)!);resolving.delete(name);env.set(name,value);return value;
      }
      case 'ArrayExpression':return nodes(ast.elements).map(evaluate);
      case 'ObjectExpression':{
        const out:Record<string,unknown>=Object.create(null);
        for(const p of nodes(ast.properties)){
          if(p.type!=='Property'||p.computed||p.method||p.kind!=='init')throw Error('sponsor_renderer_changed');
          const k=node(p.key),name=key(k.name??k.value);
          if(['code','image','imageAlt'].includes(name))continue;
          out[name]=evaluate(node(p.value));
        }return out;
      }
      case 'MemberExpression':{
        const o=evaluate(node(ast.object)),property=ast.computed?evaluate(node(ast.property)):node(ast.property).name;
        const name=key(property);
        if(name==='length'&&(Array.isArray(o)||typeof o==='string'))return o.length;
        if(!o||typeof o!=='object'||!Object.hasOwn(o,name))throw Error('sponsor_renderer_changed');
        return (o as Record<string,unknown>)[name];
      }
      case 'CallExpression':{
        const callee=node(ast.callee),args=nodes(ast.arguments);
        const callText=script.slice(Number(callee.start),Number(callee.end)).replace(/\s+/g,'');
        if(callText==='Object.prototype.hasOwnProperty.call'&&args.length===2){
          const target=evaluate(args[0]),name=evaluate(args[1]);return !!target&&typeof target==='object'&&Object.hasOwn(target,key(name));
        }
        if(callee.type==='MemberExpression'&&node(callee.property).name==='get'&&args.length===1){
          const target=evaluate(node(callee.object)),name=evaluate(args[0]);
          if(target instanceof URLSearchParams&&typeof name==='string')return target.get(name);
          throw Error('sponsor_renderer_changed');
        }
        if(callee.type!=='MemberExpression'||node(callee.object).name!=='Date'||node(callee.property).name!=='parse'||args.length!==1)throw Error('sponsor_renderer_changed');
        const value=evaluate(args[0]);if(typeof value!=='string'||!Number.isFinite(Date.parse(value)))throw Error('sponsor_renderer_changed');return Date.parse(value);
      }
      case 'NewExpression':{
        const args=nodes(ast.arguments);
        if(node(ast.callee).name!=='URLSearchParams'||args.length!==1)throw Error('sponsor_renderer_changed');
        const search=evaluate(args[0]);if(typeof search!=='string')throw Error('sponsor_renderer_changed');return new URLSearchParams(search);
      }
      case 'ConditionalExpression':return evaluate(node(ast.test))?evaluate(node(ast.consequent)):evaluate(node(ast.alternate));
      case 'LogicalExpression':{
        const left=evaluate(node(ast.left));
        if(ast.operator==='&&')return left&&evaluate(node(ast.right));
        if(ast.operator==='||')return left||evaluate(node(ast.right));
        throw Error('sponsor_renderer_changed');
      }
      case 'BinaryExpression':{
        const l=evaluate(node(ast.left)),r=evaluate(node(ast.right));
        if(ast.operator==='===')return l===r;if(ast.operator==='!==')return l!==r;
        if(typeof l!=='number'||typeof r!=='number')throw Error('sponsor_renderer_changed');
        if(ast.operator==='<')return l<r;if(ast.operator==='>')return l>r;
        if(ast.operator==='<=')return l<=r;if(ast.operator==='>=')return l>=r;
        throw Error('sponsor_renderer_changed');
      }
      default:throw Error('sponsor_renderer_changed');
    }
  }
  if(nodes(selector.params)[0]?.name!=='search')throw Error('sponsor_market_selection_changed');
  const selected=statements(nodes(node(selector.body).body));
  if(!selected.returned||selected.value!=='waterloo')throw Error('sponsor_market_selection_changed');
  env.set('marketKey',selected.value);
  function statements(list:Ast[]):{returned:boolean;value?:unknown}{
    for(const s of list){
      if(s.type==='VariableDeclaration'){
        for(const d of nodes(s.declarations))env.set(key(node(d.id).name),evaluate(node(d.init)));
      }else if(s.type==='ReturnStatement')return {returned:true,value:evaluate(node(s.argument))};
      else if(s.type==='IfStatement'){
        const branch=evaluate(node(s.test))?s.consequent:s.alternate;
        if(branch){const n=node(branch),result=statements(n.type==='BlockStatement'?nodes(n.body):[n]);if(result.returned)return result;}
      }else throw Error('sponsor_renderer_changed');
    }return {returned:false};
  }
  const parameters=nodes(campaign.params);
  if(parameters[0]?.name!=='marketKey'||node(parameters[1]?.left).name!=='now')throw Error('sponsor_renderer_changed');
  const result=statements(nodes(node(campaign.body).body));
  if(!result.returned)throw Error('sponsor_renderer_changed');
  return result.value;
}
export function parseSponsorPage(html:string,script:string,at=new Date()):SponsorSnapshot{
  const compact=html.replace(/\s+/g,'');
  for(const expected of ['src="student-offers.js"','StudentOffers.campaignFor(marketKey)','StudentOffers.select(window.location.search)','varoffer=campaign.offers[index];card.hidden=!offer;']){
    if(!compact.includes(expected))throw Error('sponsor_page_changed');
  }
  const slots=[...html.matchAll(/<article\b[^>]*\bdata-offer-card=["'][^"']*["'][^>]*>/gi)].length;
  return normalizeCampaign(readPublicCampaign(script,at),slots,at);
}
