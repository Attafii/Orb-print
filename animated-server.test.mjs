
import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {createProductionHandler,productionConfig} from './production-server.mjs';
import {DEMO,DEFAULT_ANSWERS,makeOrbToken} from './core.mjs';
import {PUBLISH_ACTION,PUBLISH_TOKEN_HEADER} from './turnstile-server.mjs';
import {testPng} from './test-png.mjs';
import {ANIMATION_V2_BYTES,ANIMATION_V2_COLORS,canonicalizeAnimationV2,ANIMATION_V3_BYTES,canonicalizeAnimationV3} from './animation.mjs';

const now=Date.parse('2027-01-01T11:00:00Z');
const settings={ENABLE_AUTHORIZED_SHADER:'true',ORB_PUBLIC_GLASS:'true',ORB_PROTECTED_PREVIEW:'false',ORB_PUBLIC_GLASS_UPLOADS:'true',ORB_ANIMATED_EXPORT:'true',ORB_ANIMATED_UPLOADS:'true',ORB_TURNSTILE_SITE_KEY:'0x4SyntheticSiteKeyOnlyForTests',ORB_TURNSTILE_SECRET_KEY:'0x4SyntheticSecretOnlyForTests'};
const config=(origin,env)=>productionConfig({...settings,ORB_PUBLIC_ORIGIN:origin,...env},true,{test:true,buildPublicGlass:true,buildAnimated:true});
async function serve(env,run){
 const gifs=new Map(),pngs=new Map(),claimed=new Set();let verified=0,reads=0,handler;
 const get=m=>async d=>m.get(d)??null;
 const stat=m=>async d=>m.get(d)?.length??null;
 const put=m=>async(d,b)=>{const result=m.has(d)?'existing':'created';m.set(d,b);return {result};};
 const storage={put:put(pngs),putGif:put(gifs),get:get(pngs),getGif:get(gifs),stat:stat(pngs),statGif:stat(gifs),reserve(){throw Error('Unexpected unverified upload');},async reserveChallenge(){return {result:'reserved'};},async claimPublish(ip,key){if(claimed.has(key))return {result:'replay'};claimed.add(key);return {result:'reserved'};},async reserveRead(){reads++;return {result:'reserved'};}};
 const server=http.createServer((req,res)=>handler(req,res));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  handler=createProductionHandler(config(origin,env),{storage,challengeNow:()=>now,challengeFetch:async()=>{verified++;return Response.json({success:true,action:PUBLISH_ACTION,hostname:'127.0.0.1',challenge_ts:new Date(now).toISOString()});}});
  const post=(path,body,token,type,extra={})=>fetch(origin+path,{method:'POST',body,headers:{Origin:origin,'Content-Type':type,...(token?{[PUBLISH_TOKEN_HEADER]:token}:{}),...extra}});
  const early=(n,token,type,extra={},route='/glass-animation')=>new Promise((resolve,reject)=>{
   const req=http.request(origin+route,{method:'POST',headers:{Origin:origin,'Content-Type':type,'Content-Length':String(n),...(token?{[PUBLISH_TOKEN_HEADER]:token}:{}),...extra}},res=>{res.resume();res.on('end',()=>{resolve(res.statusCode);req.destroy();});});
   req.setTimeout(3000,()=>req.destroy(Error('Early upload rejection timed out')));req.on('error',reject);req.flushHeaders();
  });
  await run({origin,post,early,verify:()=>verified,reads:()=>reads});
 }finally{await new Promise(resolve=>server.close(resolve));}
}

test('GIF publishing verifies origin and shape without invoking provider; requires proof and shares replay across PNG',async()=>{
 await serve({},async({post,early,verify})=>{
  const type='application/octet-stream',n=2986896;
  assert.equal(await early(12,'bad-size',type),400);
  assert.equal(await early(n,'bad-origin',type,{Origin:'https://elsewhere.invalid'}),400);
  assert.equal(await early(n,'bad-type','image/gif'),400);
  assert.equal(await early(n,null,type),403);
  assert.equal(verify(),0);
  assert.equal((await post('/glass',testPng(),'cross-format-replay','image/png')).status,201);
  assert.equal(await early(n,'cross-format-replay',type),403);
  assert.equal(verify(),2);
 });
});
test('hosted fixed packet yields digest-addressed signed-out GIF with short cache, distinct extension and conditional HEAD',async()=>{
 await serve({},async({origin,post,reads})=>{
  const packet=Buffer.alloc(2986896);
  const written=await post('/glass-animation',packet,'gif-canonic-fixture','application/octet-stream');
  assert.equal(written.status,201);
  const {path}=await written.json();
  assert.match(path,/^\/glass\/[a-f0-9]{64}\.gif$/);
  const image=await fetch(origin+path),bytes=Buffer.from(await image.arrayBuffer());
  assert.equal(image.status,200);assert.equal(image.headers.get('content-type'),'image/gif');
  assert.equal(image.headers.get('cache-control'),'public,max-age=300,must-revalidate');
  assert.equal(bytes.subarray(0,6).toString(),'GIF89a');
  assert.equal(path.split('/').at(-1),createHash('sha256').update(bytes).digest('hex')+'.gif');
  const e=image.headers.get('etag');
  assert.equal((await fetch(origin+path,{headers:{'If-None-Match':e}})).status,304);
  const head=await fetch(origin+path,{method:'HEAD'});assert.equal(head.status,200);assert.equal(head.headers.get('content-length'),String(bytes.length));
  assert.equal((await fetch(origin+path.replace('.gif','.png'))).status,404);
  const before=reads();assert.equal((await fetch(origin+'/glass/bad.gif')).status,404);assert.equal(reads(),before);
 });
});
test('animated exports require exact build flag and both write switches; loop and legacy routes are distinct',async()=>{
 assert.throws(()=>config('https://orbprint.example',{ORB_ANIMATED_EXPORT:'false'}));
 assert.throws(()=>config('https://orbprint.example',{ORB_ANIMATED_UPLOADS:'yes'}));
 assert.equal(config('https://orbprint.example',{ORB_ANIMATED_UPLOADS:undefined}).animationEnabled,false);
 assert.equal(config('https://orbprint.example',{ORB_PUBLIC_GLASS_UPLOADS:'false'}).animationEnabled,false);
 await serve({ORB_ANIMATED_UPLOADS:'false'},async({origin,post,verify,reads})=>{
  const p=await fetch(origin+'/publish-config');assert.equal((await p.json()).animationEnabled,false);
  assert.equal((await post('/glass-animation',Buffer.alloc(10),'switch-disabled','application/octet-stream')).status,503);
  assert.equal(verify(),0);
  const before=reads(),still=makeOrbToken(DEMO,DEFAULT_ANSWERS,false,false),animated=makeOrbToken(DEMO,DEFAULT_ANSWERS,false,true);
  assert.equal((await fetch(origin+'/orb-loop/'+still+'.svg')).status,400);assert.equal(reads(),before);
  const legacy=await fetch(origin+'/orb/'+animated+'.svg'),loop=await fetch(origin+'/orb-loop/'+animated+'.svg');
  assert.equal(legacy.status,200);assert.equal(loop.status,200);
  assert.notEqual(legacy.headers.get('etag'),loop.headers.get('etag'));
  const beforeSvg=await legacy.text(),loopSvg=await loop.text();
  assert.match(beforeSvg,/repeatCount="1"/);assert.notEqual(beforeSvg,loopSvg);
   const branded=await fetch(origin+'/orb-loop-badge/'+animated+'.svg'),etag=branded.headers.get('etag');assert.equal(branded.status,200);assert.notEqual(etag,loop.headers.get('etag'));const body=await branded.text();assert.match(body,/Made with Orbprint/);assert.match(body,/repeatCount="indefinite"/);assert.match(body,/prefers-reduced-motion/);assert.equal((await fetch(origin+'/orb-loop-badge/'+animated+'.svg',{headers:{'If-None-Match':etag}})).status,304);assert.equal((await fetch(origin+'/orb-loop-badge/'+still+'.svg')).status,400);assert.doesNotMatch(loopSvg,/Made with Orbprint/);
 });
});


test('GIF migration shares quota and moderation, preserves legacy PNG reads, and denies runtime mutation',{skip:!process.env.ORBPRINT_QA_DIR},async()=>{
 const {join}=await import('node:path'),{pathToFileURL}=await import('node:url'),{readFile}=await import('node:fs/promises');
 const {PGlite}=await import(pathToFileURL(join(process.env.ORBPRINT_QA_DIR,'node_modules','@electric-sql','pglite','dist','index.js')).href);
 const {canonicalizeAnimation,ANIMATION_BYTES}=await import('./animation.mjs');
 const db=new PGlite(),fn='(text,text,text,bigint,bigint,integer,integer,integer,integer)';
 try{
  for(const file of ['schema.sql','public-upload.sql','animated-gif.sql','animated-gif.sql'])await db.exec(await readFile('db/'+file,'utf8'));
  await db.exec('CREATE ROLE fixture; GRANT USAGE ON SCHEMA orbprint TO fixture; GRANT SELECT(digest,png,size_bytes) ON orbprint.artwork TO fixture; GRANT SELECT(digest,gif,size_bytes) ON orbprint.artwork_gif TO fixture; GRANT EXECUTE ON FUNCTION orbprint.accept_image'+fn+',orbprint.accept_gif'+fn+' TO fixture; SET ROLE fixture');
  const digest=b=>createHash('sha256').update(b).digest('hex');
  const bytes=Buffer.alloc(ANIMATION_BYTES),image=testPng(),gif=Buffer.from(canonicalizeAnimation(bytes));
  bytes[0]=240;
  const next=Buffer.from(canonicalizeAnimation(bytes));
  assert.notEqual(digest(next),digest(gif));
  const hour=Math.floor(Date.now()/3600000),day=Math.floor(Date.now()/86400000);
  const store=async(kind,b,{ip='a',ipLimit=3,dayLimit=20,maxImages=200,maxBytes=104857600}={})=>(await db.query('select * from orbprint.accept_'+kind+'($1,$2,$3,$4,$5,$6,$7,$8,$9)',[digest(b),b.toString('base64'),ip.repeat(64),hour,day,ipLimit,dayLimit,maxImages,maxBytes])).rows[0].result;
  assert.equal(await store('image',image),'created');
  assert.equal(await store('gif',gif,{maxImages:1}),'capacity');
  assert.equal(await store('gif',gif,{maxBytes:gif.length+image.length-1}),'capacity');
  assert.equal(await store('gif',gif),'created');
  assert.equal(await store('image',image,{ipLimit:2}),'rate_ip');
  assert.equal(await store('gif',next,{ip:'b',dayLimit:2}),'rate_global');
  assert.equal((await db.query('select count(digest)::int AS n from orbprint.artwork')).rows[0].n,1);
  assert.equal((await db.query('select count(digest)::int AS n from orbprint.artwork_gif')).rows[0].n,1);
  await assert.rejects(db.query('delete from orbprint.artwork_gif'));
  await assert.rejects(db.query('select orbprint.takedown_image($1)',[digest(gif)]));
  await db.exec('RESET ROLE');
  assert.equal((await db.query('select orbprint.takedown_image($1) as gone',[digest(gif)])).rows[0].gone,true);
  await db.exec('SET ROLE fixture');
  assert.equal(await store('gif',next,{ip:'b'}),'created');
  await assert.rejects(store('gif',gif,{ip:'b'}),e=>e.code==='P2001');
  await db.exec('RESET ROLE');
  assert.equal((await db.query('select orbprint.takedown_image($1) as gone',[digest(image)])).rows[0].gone,true);
 }finally{await db.close();}
});

test('compact V2 upload uses same challenge replay, byte limits, digest and storage as legacy',async()=>{
 await serve({},async({origin,post,verify,early})=>{
  const type='application/octet-stream',packet=Buffer.alloc(ANIMATION_V2_BYTES),legacy=Buffer.alloc(2986896);
  assert.equal(await early(legacy.length,'bad-size-v2',type,{},'/glass-animation-v2'),400);assert.equal(await early(packet.length,'bad-size-v1',type),400);
  assert.equal(await early(packet.length,'foreign-v2',type,{Origin:'https://elsewhere.invalid'},'/glass-animation-v2'),400);
  assert.equal(await early(packet.length,null,type,{},'/glass-animation-v2'),403);assert.equal(verify(),0);
  assert.equal((await post('/glass-animation',legacy,'shared-token',type)).status,201);assert.equal(await early(packet.length,'shared-token',type,{},'/glass-animation-v2'),403);
  const invalid=Buffer.from(packet);invalid[ANIMATION_V2_COLORS*3]=ANIMATION_V2_COLORS;assert.equal((await post('/glass-animation-v2',invalid,'invalid-index',type)).status,400);
  const created=await post('/glass-animation-v2',packet,'valid-v2',type);assert.equal(created.status,201);const {path}=await created.json();const content=await fetch(origin+path),expected=Buffer.from(canonicalizeAnimationV2(packet));assert.equal(content.status,200);assert.deepEqual(Buffer.from(await content.arrayBuffer()),expected);assert.equal(path,'/glass/'+createHash('sha256').update(expected).digest('hex')+'.gif');
  assert.equal((await fetch(origin+path,{method:'HEAD'})).headers.get('content-length'),String(expected.length));
  assert.equal((await fetch(origin+path,{headers:{'If-None-Match':content.headers.get('etag')}})).status,304);
 });
 await serve({ORB_ANIMATED_UPLOADS:'false'},async({early,verify})=>{assert.equal(await early(ANIMATION_V2_BYTES,'disabled-v2','application/octet-stream',{},'/glass-animation-v2'),503);assert.equal(verify(),0);});
});

test('transparent V3 publishing shares strict origin, replay, fixed size, digest and write switch',async()=>{
 await serve({},async({origin,post,verify,early})=>{
  const type='application/octet-stream',packet=Buffer.alloc(ANIMATION_V3_BYTES);
  assert.equal(await early(2986896,'bad-v3-length',type,{},'/glass-animation-v3'),400);
  assert.equal(await early(packet.length,'bad-v3-origin',type,{Origin:'https://foreign.invalid'},'/glass-animation-v3'),400);
  assert.equal(await early(packet.length,null,type,{},'/glass-animation-v3'),403);assert.equal(verify(),0);
  assert.equal((await post('/glass-animation-v2',packet,'shared-v3-token',type)).status,201);
  assert.equal(await early(packet.length,'shared-v3-token',type,{},'/glass-animation-v3'),403);
  const invalid=Buffer.from(packet);invalid[ANIMATION_V2_COLORS*3]=ANIMATION_V2_COLORS;assert.equal((await post('/glass-animation-v3',invalid,'bad-v3-index',type)).status,400);
  const written=await post('/glass-animation-v3',packet,'new-v3-token',type);assert.equal(written.status,201);const {path}=await written.json(),bytes=Buffer.from(canonicalizeAnimationV3(packet)),response=await fetch(origin+path);assert.equal(response.status,200);assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);assert.equal(path,'/glass/'+createHash('sha256').update(bytes).digest('hex')+'.gif');const head=await fetch(origin+path,{method:'HEAD'});assert.equal(head.headers.get('content-length'),String(bytes.length));assert.equal((await fetch(origin+path,{headers:{'If-None-Match':head.headers.get('etag')}})).status,304);
 });
 await serve({ORB_ANIMATED_UPLOADS:'false'},async({early,verify})=>{assert.equal(await early(ANIMATION_V3_BYTES,'disabled-v3','application/octet-stream',{},'/glass-animation-v3'),503);assert.equal(verify(),0);});
});
