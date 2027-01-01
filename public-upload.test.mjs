import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildRelease} from './build.mjs';
import {DEMO,DEFAULT_ANSWERS,directEmbed} from './core.mjs';
import {canonicalizePng} from './png.mjs';
import {createProductionHandler,productionConfig} from './production-server.mjs';
import {neonStorage} from './storage.mjs';
import {PUBLISH_ACTION,PUBLISH_TOKEN_HEADER} from './turnstile-server.mjs';
import {testPng} from './test-png.mjs';

const NOW=Date.parse('2027-01-01T11:00:00Z');
const cfg={
 ENABLE_AUTHORIZED_SHADER:'true',ORB_PUBLIC_GLASS:'true',ORB_PROTECTED_PREVIEW:'false',ORB_PUBLIC_GLASS_UPLOADS:'true',
 ORB_TURNSTILE_SITE_KEY:'0x4SyntheticSiteKeyOnlyForTests',ORB_TURNSTILE_SECRET_KEY:'0x4SyntheticSecretOnlyForTests'
};
const approve={success:true,action:PUBLISH_ACTION,hostname:'127.0.0.1',challenge_ts:new Date(NOW).toISOString()};
const config=(url,env={})=>productionConfig({...cfg,ORB_PUBLIC_ORIGIN:url,...env},true,{test:true,buildPublicGlass:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
function harness(){
 const pngs=new Map(),claims=new Set(),blocked=new Set(),events=[];
 const state={challenge:'reserved',claim:'reserved',put:null,read:'reserved',siteverify:approve,siteverifyCalls:0};
 const storage={
  async reserve(){throw Error('Unverified upload allowance must not be used');},
  async reserveChallenge(){events.push('limit-verify');return {result:state.challenge,retry:83};},
  async claimPublish(ip,fingerprint){events.push('claim');assert.match(fingerprint,/^[a-f0-9]{64}$/);if(claims.has(fingerprint))return {result:'replay'};claims.add(fingerprint);return {result:state.claim,retry:73};},
  async reserveRead(){events.push('limit-read');return {result:state.read,retry:63};},
  async put(digest,png){events.push('store');if(blocked.has(digest))return {result:'blocked'};if(state.put)return {result:state.put,retry:53};const result=pngs.has(digest)?'existing':'created';pngs.set(digest,png);return {result};},
  async get(digest){return pngs.get(digest)||null;},
  async stat(digest){return pngs.get(digest)?.length??null;}
 };
 const challengeFetch=async(url,request)=>{
  events.push('verify');state.siteverifyCalls++;
  assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  assert.equal(request.method,'POST');assert.equal(request.redirect,'error');
  assert.deepEqual([...request.body.keys()],['secret','response']);assert.equal(request.body.get('secret'),cfg.ORB_TURNSTILE_SECRET_KEY);
  if(typeof state.siteverify==='function')return state.siteverify(request);
  return Response.json(state.siteverify);
 };
 return {pngs,claims,blocked,events,state,storage,challengeFetch};
}
async function serve(env,fn){
 const h=harness();let handler;
 const server=http.createServer((req,res)=>handler(req,res));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port;
 try{
  handler=createProductionHandler(config(url,env),{storage:h.storage,challengeFetch:h.challengeFetch,challengeNow:()=>NOW});
  function publish(token,body=testPng(),extra={}){
   return fetch(url+'/glass',{method:'POST',body,headers:{Origin:url,'Content-Type':'image/png',...(token===null?{}:{[PUBLISH_TOKEN_HEADER]:token}),...extra}});
  }
  await fn({url,publish,...h});
 }finally{await new Promise(resolve=>server.close(resolve));}
}

test('public launch requires an explicit matching build, production widget keys and explicit write switch',()=>{
 const url='https://orbprint.example';
 assert.equal(config(url).publicGlassUploads,true);
 assert.equal(config(url,{ORB_PUBLIC_GLASS_UPLOADS:undefined}).publicGlassUploads,false);
 assert.throws(()=>config(url,{ORB_PUBLIC_GLASS_UPLOADS:'yes'}));
 assert.throws(()=>config(url,{ORB_TURNSTILE_SECRET_KEY:undefined}));
 assert.throws(()=>config(url,{ORB_TURNSTILE_SITE_KEY:'1x00000000000000000000AA'}));
 assert.throws(()=>config(url,{ORB_TURNSTILE_SECRET_KEY:'1x0000000000000000000000000000000AA'}));
 assert.throws(()=>config(url,{ORB_PUBLIC_GLASS:'false'}));
 assert.throws(()=>productionConfig({...cfg,ORB_PUBLIC_ORIGIN:url},true,{buildPublicGlass:false}));
 assert.throws(()=>createProductionHandler(config(url),{storage:{reserveRead(){},reserve(){},put(){},get(){},stat(){}}}));
});

test('anonymous UI and both embed formats work; the published PNG is normalized, digest addressed and short cached',async()=>{
 await serve({},async({url,publish,pngs,events,state})=>{
  const home=await fetch(url);assert.equal(home.status,200);assert.equal(home.headers.get('www-authenticate'),null);
  assert.match(home.headers.get('content-security-policy'),/script-src 'self' https:\/\/challenges\.cloudflare\.com; frame-src https:\/\/challenges\.cloudflare\.com;/);
  assert.equal((await fetch(url+'/fancy-shader.mjs')).status,200);
  const config=await fetch(url+'/publish-config');
  assert.equal(config.headers.get('cache-control'),'no-store');
  assert.deepEqual(await config.json(),{enabled:true,siteKey:cfg.ORB_TURNSTILE_SITE_KEY});
  assert.equal((await fetch(url+'/turnstile-server.mjs')).status,404);
  assert.equal((await fetch(url+'/db/public-upload.sql')).status,404);
  const svg=await fetch(directEmbed(url,DEMO,DEFAULT_ANSWERS).image);
  assert.equal(svg.status,200);assert.match(await svg.text(),/<svg/);assert.match(svg.headers.get('cache-control'),/immutable/);
  assert.equal(state.siteverifyCalls,0);
  events.length=0;
  const raw=testPng({tag:'note-example'}),response=await publish('fixture-publish-token',raw);
  assert.equal(response.status,201);assert.deepEqual(events,['limit-verify','verify','claim','store']);
  const canonical=canonicalizePng(raw),digest=sha(canonical),{path}=await response.json();
  assert.equal(path,'/glass/'+digest+'.png');assert.deepEqual(pngs.get(digest),canonical);
  const served=await fetch(url+path);assert.equal(served.status,200);assert.equal(served.headers.get('content-type'),'image/png');
  assert.equal(served.headers.get('cache-control'),'public,max-age=300,must-revalidate');
  assert.equal(served.headers.get('cdn-cache-control'),'public,s-maxage=300');
  assert.deepEqual(Buffer.from(await served.arrayBuffer()),canonical);
  const etag=served.headers.get('etag');assert.equal(etag,'"'+digest+'"');
  assert.equal((await fetch(url+path,{headers:{'If-None-Match':etag}})).status,304);
  let head=await fetch(url+path,{method:'HEAD'});assert.equal(head.status,200);assert.equal(head.headers.get('content-length'),String(canonical.length));
  assert.equal(await head.text(),'');
 });
});

test('absent, oversized, malformed, cross-origin, rejected, wrong host/action and expired verification cannot reach PNG storage',async()=>{
 await serve({},async({url,publish,events,state})=>{
  const invalid=Buffer.alloc(200);
  for(const token of [null,'x'.repeat(2049),'multiple,tokens','contains a space']){
   const response=await publish(token,invalid);assert.equal(response.status,403);
  }
  assert.equal((await publish('valid-shaped',invalid,{Origin:'https://other.example'})).status,400);
  assert.equal(state.siteverifyCalls,0);
  for(const provider of [
   {success:false,'error-codes':['timeout-or-duplicate']},
   {...approve,hostname:'other.example'},
   {...approve,action:'wrong'},
   {...approve,challenge_ts:new Date(NOW-300000).toISOString()},
   {...approve,challenge_ts:new Date(NOW+6000).toISOString()},
   {...approve,challenge_ts:'not-a-date'}
  ]){
   state.siteverify=provider;
   assert.equal((await publish('valid-shaped',invalid)).status,403);
  }
  assert.equal(events.includes('claim'),false);
  assert.equal(events.includes('store'),false);
  state.siteverify=approve;
  assert.equal((await publish('verified-invalid-body',invalid)).status,400);
  assert.deepEqual(events.slice(-3),['limit-verify','verify','claim']);
 });
});

test('provider timeout, HTTP outage, misconfiguration and malformed responses fail closed',async()=>{
 await serve({},async({publish,events,state})=>{
  const invalid=Buffer.alloc(200);
  for(const provider of [
   ()=>new Response('',{status:502}),
   ()=>new Response('bad json'),
   ()=>new Response(' '.repeat(8193)),
   {success:false,'error-codes':['invalid-input-secret']}
  ]){
   state.siteverify=provider;
   const res=await publish('token-outage',invalid);
   assert.equal(res.status,503);assert.equal(res.headers.get('retry-after'),'30');
  }
  state.siteverify=({signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
  assert.equal((await publish('token-timeout',invalid)).status,503);
  assert.equal(events.includes('claim'),false);assert.equal(events.includes('store'),false);
 });
});

test('only one concurrent redemption proceeds when both provider validations succeed',async()=>{
 await serve({},async({publish,pngs,claims,events,state})=>{
  const body=testPng();
  const complete=[];
  state.siteverify=()=>new Promise(resolve=>{
   complete.push(resolve);
   if(complete.length===2)for(const done of complete)done(Response.json(approve));
  });
  const both=await Promise.all([publish('one-fingerprint',body),publish('one-fingerprint',body)]);
  assert.deepEqual(both.map(x=>x.status).sort(),[201,403]);
  assert.equal(claims.size,1);assert.equal(pngs.size,1);
  assert.equal(events.filter(e=>e==='store').length,1);
 });
});

test('separate verification/attempt/storage/read caps and independent upload kill switch',async()=>{
 await serve({},async({url,publish,state,events,blocked,pngs})=>{
  state.challenge='rate_ip';
  let res=await publish('test-one');assert.equal(res.status,429);assert.equal(res.headers.get('retry-after'),'83');assert.equal(state.siteverifyCalls,0);
  state.challenge='reserved';state.claim='rate_global';
  res=await publish('test-two');assert.equal(res.status,429);assert.equal(res.headers.get('retry-after'),'73');assert.equal(events.includes('store'),false);
  state.claim='reserved';state.put='capacity';
  res=await publish('test-three');assert.equal(res.status,429);assert.equal(res.headers.get('retry-after'),'53');
  state.put=null;const png=canonicalizePng(testPng()),digest=sha(png);
  blocked.add(digest);
  assert.equal((await publish('test-four')).status,410);assert.equal((await fetch(url+'/glass/'+digest+'.png')).status,404);assert.equal(pngs.size,0);
  events.length=0;
  assert.equal((await fetch(url+'/orb/not-orb.svg')).status,400);
  assert.equal((await fetch(url+'/glass/not-png.png')).status,404);
  assert.equal(events.includes('limit-read'),false);
  state.read='rate_global';
  res=await fetch(directEmbed(url,DEMO,DEFAULT_ANSWERS).image);assert.equal(res.status,429);assert.equal(res.headers.get('retry-after'),'63');
 });
 await serve({ORB_PUBLIC_GLASS_UPLOADS:'false'},async({url,publish,state,pngs})=>{
  const png=canonicalizePng(testPng()),digest=sha(png);pngs.set(digest,png);
  assert.equal((await fetch(url)).status,200);
  assert.equal((await fetch(url+'/glass/'+digest+'.png')).status,200);
  assert.equal((await fetch(directEmbed(url,DEMO,DEFAULT_ANSWERS).image)).status,200);
  assert.deepEqual(await (await fetch(url+'/publish-config')).json(),{enabled:false,siteKey:null});
  assert.equal((await publish('disabled')).status,503);
  assert.equal(state.siteverifyCalls,0);
 });
});

test('Neon adapter uses only scoped SQL functions with pseudonymous rate keys and converts blocked digest status',async()=>{
 const queries=[],sql=async(strings,...values)=>{
  const query=strings.join('?');queries.push({query,values});
  if(query.includes('accept_image'))throw Object.assign(Error('blocked'),{code:'P2001'});
  return [{result:query.includes('claim_publish_attempt')?'replay':'reserved',retry_after:0}];
 };
 const storage=neonStorage(sql,{secret:'synthetic-rate-key'.repeat(3),now:()=>NOW});
 const fingerprint='d'.repeat(64),ip='192.0.2.1';
 assert.equal((await storage.reserveChallenge(ip)).result,'reserved');
 assert.equal((await storage.claimPublish(ip,fingerprint)).result,'replay');
 assert.equal((await storage.put(fingerprint,Buffer.alloc(57),ip)).result,'blocked');
 assert.match(queries[0].query,/orbprint\.reserve_challenge_attempt/);
 assert.match(queries[1].query,/orbprint\.claim_publish_attempt/);assert.equal(queries[1].values[0],fingerprint);
 assert.ok(!JSON.stringify(queries).includes(ip));
});

test('public artifact carries only allowed runtime files and mandatory privacy notice; protected build stays distinct',async()=>{
 const base=await mkdtemp(join(tmpdir(),'orbprint-public-build-'));
 await assert.rejects(buildRelease(join(base,'wrong'),{publicGlass:true}));
 await assert.rejects(buildRelease(join(base,'wrong2'),{glass:true,publicGlass:true,visualOnly:true}));
 const output=join(base,'public'),artifact=await buildRelease(output,{glass:true,publicGlass:true});
 assert.equal(artifact.publicGlass,true);assert.equal(artifact.shaderAuthorized,true);
 assert.match(await readFile(join(output,'build-flags.mjs'),'utf8'),/PUBLIC_GLASS=true/);
 assert.match(await readFile(join(output,'index.html'),'utf8'),/id="hosting-privacy"/);
 assert.ok(artifact.files['turnstile-client.mjs']);assert.ok(artifact.files['db/public-upload.sql']);
 for(const file of Object.keys(artifact.files))assert.ok(!/scripts\/|\.env|\.test\.mjs|docs\//.test(file));
 const protectedArtifact=await buildRelease(join(base,'protected'),{glass:true});
 assert.equal(protectedArtifact.publicGlass,false);assert.equal(protectedArtifact.files['turnstile-client.mjs'],undefined);
});
