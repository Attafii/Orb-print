
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {ANIMATION_BYTES,canonicalizeAnimation,ANIMATION_V2_BYTES,canonicalizeAnimationV2,ANIMATION_V3_BYTES,canonicalizeAnimationV3} from './animation.mjs';
import {gifContentIdentity,confirmHostedGif,publishGifPacket} from './turnstile-client.mjs';
const packet=new Uint8Array(ANIMATION_BYTES),gif=Buffer.from(canonicalizeAnimation(packet));
const identity=await gifContentIdentity(new Blob([gif],{type:'image/gif'}));
const goodHeaders={'content-type':'image/gif','content-length':String(gif.length),etag:identity.etag};
const ctl=()=>new AbortController();
test('slow actual 2.986MB upload outlasts old client deadline; exact success does not probe or repeat',async()=>{
 let posts=0,heads=0,bytes=0;
 const server=http.createServer(async(req,res)=>{
  if(req.method==='HEAD'){heads++;res.writeHead(200,goodHeaders);res.end();return;}
  posts++;for await(const b of req)bytes+=b.length;
  res.writeHead(201,{'content-type':'application/json'});res.end(JSON.stringify({path:identity.path}));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const origin='http://127.0.0.1:'+server.address().port,start=performance.now(),controller=ctl();
  const fetched=await publishGifPacket(packet,identity,'fixture',{signal:controller.signal,fetcher:(p,opts)=>{
   if(opts.method!=='POST')return fetch(origin+p,opts);
   let offset=0;
   const stream=new ReadableStream({async pull(c){
    if(offset===packet.length){c.close();return;}
    await new Promise(resolve=>setTimeout(resolve,1100));
    const chunk=packet.subarray(offset,Math.min(packet.length,offset+190000));offset+=chunk.length;c.enqueue(chunk);
   }});
   return fetch(origin+p,{...opts,body:stream,duplex:'half',headers:{...opts.headers,'Content-Length':String(packet.length)}});
  }});
  assert.equal(fetched,identity.path);assert.equal(bytes,ANIMATION_BYTES);assert.equal(posts,1);assert.equal(heads,0);assert.ok(performance.now()-start>=15000);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
test('lost reply after durable publish is recovered with exact read-only digest; no duplicate POST or token on HEAD',async()=>{
 let posts=0,heads=0;const controller=ctl();
 const path=await publishGifPacket(packet,identity,'fixture-secret',{signal:controller.signal,delays:[0,0],fetcher:async(p,opts)=>{
  if(opts.method==='POST'){posts++;assert.equal(p,'/glass-animation');assert.equal(opts.body.length,ANIMATION_BYTES);throw Error('response lost after commit');}
  heads++;assert.equal(p,identity.path);assert.equal(opts.method,'HEAD');assert.equal(opts.cache,'no-store');assert.equal(opts.headers['X-Orbprint-Turnstile'],undefined);if(heads===1)return new Response(null,{status:404});
  return new Response(null,{status:200,headers:goodHeaders});
 }});
 assert.equal(path,identity.path);assert.equal(posts,1);assert.equal(heads,2);
});
test('wrong success path and 5xx require exact ETag/type/size; read 429 is not retried',async()=>{
 for(const response of [new Response(JSON.stringify({path:'/glass/'+'a'.repeat(64)+'.gif'}),{status:201}),new Response(null,{status:503})]){
  let posts=0,heads=0;
  await assert.rejects(publishGifPacket(packet,identity,'fixture',{signal:ctl().signal,delays:[0,0,0],fetcher:async(_,opts)=>{
   if(opts.method==='POST'){posts++;return response;}heads++;return new Response(null,{status:200,headers:{...goodHeaders,etag:'"wrong"'}});
  }}),e=>e.ambiguous===true);
  assert.equal(posts,1);assert.equal(heads,1);
 }
 for(const code of [400,401,403,410,429]){let reads=0;
 assert.equal(await confirmHostedGif(identity,{signal:ctl().signal,delays:[0,0,0],fetcher:async()=>{reads++;return new Response(null,{status:code});}}),'unknown');assert.equal(reads,1); }
});
test('definite invalid/rate/blocked publish errors do not probe; cancellation prevents recovery',async()=>{
 for(const code of [400,403,410,429]){
  let calls=0;await assert.rejects(publishGifPacket(packet,identity,'fixture',{signal:ctl().signal,fetcher:async()=>{calls++;return new Response(null,{status:code});}}),e=>e.definite===true);assert.equal(calls,1);
 }
 const controller=ctl();let calls=0;await assert.rejects(publishGifPacket(packet,identity,'fixture',{signal:controller.signal,fetcher:async()=>{calls++;controller.abort();throw Error('canceled');}}),e=>e.name==='AbortError');assert.equal(calls,1);
});

test('V2 retries only read-only confirmation via exact identity and uses compact upload route',async()=>{
 const compact=new Uint8Array(ANIMATION_V2_BYTES),data=canonicalizeAnimationV2(compact),id=await gifContentIdentity(new Blob([data],{type:'image/gif'}));let posts=0,heads=0;
 const resolved=await publishGifPacket(compact,id,'fixture',{version:2,signal:ctl().signal,delays:[0],fetcher:async(p,opts)=>{
  if(opts.method==='POST'){posts++;assert.equal(p,'/glass-animation-v2');assert.equal(opts.body.byteLength,ANIMATION_V2_BYTES);throw Error('lost response');}
  heads++;assert.equal(p,id.path);assert.equal(opts.headers['X-Orbprint-Turnstile'],undefined);return new Response(null,{status:200,headers:{'content-type':'image/gif','content-length':String(data.length),etag:id.etag}});
 }});assert.equal(resolved,id.path);assert.equal(posts,1);assert.equal(heads,1);
});

test('V3 lost reply recovers exact transparent GIF without repeating POST',async()=>{
 const compact=new Uint8Array(ANIMATION_V3_BYTES),data=canonicalizeAnimationV3(compact),id=await gifContentIdentity(new Blob([data],{type:'image/gif'}));let posts=0,heads=0;
 const path=await publishGifPacket(compact,id,'fixture',{version:3,signal:ctl().signal,delays:[0],fetcher:async(p,opts)=>{
  if(opts.method==='POST'){posts++;assert.equal(p,'/glass-animation-v3');assert.equal(opts.body.byteLength,ANIMATION_V3_BYTES);throw Error('lost response');}
  heads++;assert.equal(p,id.path);assert.equal(opts.headers['X-Orbprint-Turnstile'],undefined);return new Response(null,{status:200,headers:{'content-type':'image/gif','content-length':String(data.length),etag:id.etag}});
 }});assert.equal(path,id.path);assert.equal(posts,1);assert.equal(heads,1);
});
