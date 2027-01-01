import {test} from 'node:test';import assert from 'node:assert/strict';import http from 'node:http';import {createHash} from 'node:crypto';import {mkdtemp,readFile,readdir} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {testPng} from './test-png.mjs';import {canonicalizePng,PNG_MAX} from './png.mjs';
import {productionConfig,createProductionHandler,clientIp} from './production-server.mjs';
import {rateKey,boundedLimits,neonStorage} from './storage.mjs';
import {buildRelease} from './build.mjs';
import {DEMO,DEFAULT_ANSWERS,directEmbed} from './core.mjs';
const origin='https://orb.example',config=productionConfig({ORB_PUBLIC_ORIGIN:origin,ORB_PROTECTED_PREVIEW:'false'},false);const USERPASS='preview:synthetic-test-secret';const AUTH='Basic '+Buffer.from(USERPASS).toString('base64');const AUTH_HASH=createHash('sha256').update(USERPASS).digest('hex');const readOK={reserveRead:async()=>({result:'reserved'})};
test('canonical PNG validates full decode, strips metadata and canonicalizes RGB and RGBA identically',()=>{
 const a=testPng({channels:3,tag:'Comment\0example'}),b=testPng(),c=canonicalizePng(a);assert.deepEqual(c,canonicalizePng(b));assert.deepEqual(c,canonicalizePng(c));assert.equal(c.includes(Buffer.from('Comment')),false);
 for(const filter of [0,1,2,3,4])assert.ok(canonicalizePng(testPng({filter})).length>57);
});
test('reject malicious PNG CRC, trailing bytes, invalid dimensions, filters, inflate overrun, appended stream and animation',()=>{
 const a=testPng(),wrong=Buffer.from(a);wrong[20]^=1;
 for(const b of [wrong,a.subarray(0,a.length-1),Buffer.concat([a,Buffer.from([0])]),testPng({width:959}),testPng({filter:5}),testPng({extra:1}),testPng({concat:true}),testPng({apng:true}),Buffer.alloc(PNG_MAX+1)])assert.throws(()=>canonicalizePng(b));
});
test('fail closed environment, exact origin, trusted proxy only, bounded limits and rotating address HMAC',()=>{
 assert.throws(()=>productionConfig({},false));assert.throws(()=>productionConfig({ORB_PUBLIC_ORIGIN:'http://orb.example'},false));assert.throws(()=>productionConfig({ORB_PUBLIC_ORIGIN:origin,ENABLE_AUTHORIZED_SHADER:'true'},false));assert.throws(()=>productionConfig({ORB_PUBLIC_ORIGIN:origin},true));
 assert.throws(()=>boundedLimits({ORB_IP_HOUR:'4'}));const req={socket:{remoteAddress:'::ffff:192.0.2.1'},headers:{'x-forwarded-for':'203.0.113.4'}};
 assert.equal(clientIp(req,config),'192.0.2.1');assert.equal(clientIp(req,{proxies:new Set(['192.0.2.1'])}),'203.0.113.4');assert.equal(clientIp({...req,headers:{'x-forwarded-for':'203.0.113.4, 192.0.2.1'}},{proxies:new Set(['192.0.2.1'])}),null);
 const secret='test-secret-'.repeat(4);assert.notEqual(rateKey(secret,'192.0.2.1',0).key,rateKey(secret,'192.0.2.1',3600000).key);assert.equal(rateKey(secret,'192.0.2.1',0).key.includes('192.0.2.1'),false);
});
test('Neon adapter uses tagged parameters and rejects malformed replies without exposing IP',async()=>{
 const calls=[],sql=async(strings,...values)=>{calls.push({strings,values});return [{result:strings.join('').includes('reserve_attempt')?'reserved':'created',retry_after:0}];};const s=neonStorage(sql,{secret:'long-test-secret-'.repeat(3),now:()=>0});await s.reserve('192.0.2.1');await s.put('a'.repeat(64),Buffer.from('x'),'192.0.2.1');assert.equal(calls.length,2);assert.equal(JSON.stringify(calls).includes('192.0.2.1'),false);assert.equal(calls[1].values[0],'a'.repeat(64));
});
async function useHttp(glass,storage,fn){
 let handler;const server=http.createServer((q,r)=>handler(q,r));await new Promise(r=>server.listen(0,'127.0.0.1',r));const addr=server.address(),url='http://127.0.0.1:'+addr.port;
 handler=createProductionHandler(productionConfig({ORB_PUBLIC_ORIGIN:url,ORB_PROTECTED_PREVIEW:String(glass),ORB_PREVIEW_AUTH_HASH:AUTH_HASH,ENABLE_AUTHORIZED_SHADER:String(glass)},glass,{test:true}),{storage:storage||readOK});
 try{await fn(url);}finally{await new Promise(r=>server.close(r));}
}
test('real loopback HTTP vector-only SVG immutable cache, HEAD, ETag, path/rights gates',async()=>{
 await useHttp(false,null,async url=>{const path=directEmbed(url,DEMO,DEFAULT_ANSWERS).image;const r=await fetch(path),svg=await r.text(),etag=r.headers.get('etag');assert.equal(r.status,200);assert.match(svg,/<svg/);assert.match(r.headers.get('cache-control'),/immutable/);assert.ok(etag);assert.equal((await fetch(path,{headers:{'If-None-Match':etag}})).status,304);assert.equal((await fetch(path,{method:'HEAD'})).headers.get('etag'),etag);
 for(const p of ['/fancy-shader.mjs','/glass/'+'f'.repeat(64)+'.png','/.env','/db/schema.sql'])assert.equal((await fetch(url+p)).status,404);
 assert.equal((await fetch(path+'?x=1')).status,400);assert.equal((await fetch(url+'/glass',{method:'POST',body:testPng(),headers:{Origin:url,'Content-Type':'image/png'}})).status,404);
 });
});
test('real loopback HTTP glass canonical digest, safe image response, foreign origin, limits, storage failure',async()=>{
 const m=new Map();let attempts=0,blobReads=0,stats=0;let unavailable=false;const storage={async reserveRead(){return {result:'reserved'};},async stat(d){stats++;return m.has(d)?m.get(d).length:null;},async reserve(){if(unavailable)throw Error('db down');return ++attempts>4?{result:'rate_ip',retry:60}:{result:'reserved'};},async put(digest,b){const result=m.has(digest)?'existing':'created';m.set(digest,b);return {result};},async get(d){blobReads++;if(unavailable)throw Error('db down');return m.get(d)||null;}};
 await useHttp(true,storage,async url=>{const send=(b,o=url)=>fetch(url+'/glass',{method:'POST',body:b,headers:{Origin:o,'Content-Type':'image/png',Authorization:AUTH}});
 assert.equal((await fetch(url+'/')).status,401);assert.equal((await fetch(url+'/glass',{method:'POST',body:testPng(),headers:{Origin:url,'Content-Type':'image/png'}})).status,401);assert.equal((await send(testPng(),'https://foreign.example')).status,400);const r=await send(testPng({tag:'example'}));assert.equal(r.status,201);const path=(await r.json()).path;assert.match(path,/^\/glass\/[a-f0-9]{64}\.png$/);const image=await fetch(url+path,{headers:{Authorization:AUTH}});const body=Buffer.from(await image.arrayBuffer());assert.equal(createHash('sha256').update(body).digest('hex'),path.slice(7,-4));assert.equal(image.headers.get('content-type'),'image/png');assert.equal(image.headers.get('x-content-type-options'),'nosniff');assert.equal(image.headers.get('cache-control'),'private,no-store');const before=blobReads;assert.equal((await fetch(url+path,{method:'HEAD',headers:{Authorization:AUTH}})).status,200);assert.equal((await fetch(url+path,{headers:{Authorization:AUTH,'If-None-Match':image.headers.get('etag')}})).status,304);assert.equal(blobReads,before);assert.equal(stats,2);assert.equal((await send(testPng())).status,200);assert.equal(m.size,1);assert.equal((await send(Buffer.alloc(200))).status,400);assert.equal((await send(testPng({value:30}))).status,201);const cap=await send(testPng({value:40}));assert.equal(cap.status,429);assert.equal(cap.headers.get('retry-after'),'60');unavailable=true;assert.equal((await fetch(url+path,{headers:{Authorization:AUTH}})).status,503);assert.equal((await send(testPng())).status,503);
 });
});
test('release allowlist excludes rights assets by default and includes only authorized renderer when explicitly enabled',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'orbprint-release-')),a=join(dir,'vector'),b=join(dir,'fancy');const x=await buildRelease(a),y=await buildRelease(b,{glass:true});assert.equal(x.shaderAuthorized,false);assert.equal(y.shaderAuthorized,true);assert.ok(!('fancy-shader.mjs' in x.files));assert.ok('fancy-shader.mjs' in y.files);assert.doesNotMatch(await readFile(join(a,'glass.mjs'),'utf8'),/data:image\/png|highQualityFragmentShader|Serein/);assert.match(await readFile(join(a,'build-flags.mjs'),'utf8'),/false/);assert.match(await readFile(join(b,'build-flags.mjs'),'utf8'),/true/);assert.ok(!Object.keys(y.files).some(p=>/\.env|Attafii|node_modules|test\.mjs/.test(p)));await assert.rejects(()=>buildRelease(a));
});

test('shared read limiter blocks cold SVG work; unknown or exhausted storage fails closed',async()=>{
 let count=0;const storage={async reserveRead(){count++;return count===1?{result:'reserved'}:{result:'rate_global',retry:120};}};await useHttp(false,storage,async url=>{const p=directEmbed(url,DEMO,DEFAULT_ANSWERS).image;assert.equal((await fetch(p)).status,200);const blocked=await fetch(p);assert.equal(blocked.status,429);assert.equal(blocked.headers.get('retry-after'),'120');});
 assert.throws(()=>createProductionHandler(config));assert.throws(()=>productionConfig({ORB_PUBLIC_ORIGIN:origin,ENABLE_AUTHORIZED_SHADER:'true',ORB_PROTECTED_PREVIEW:'false'},true));
});
test('Vercel Web adapter preserves exact paths, private authentication and bounded HTTP responses',async()=>{
 const root=await mkdtemp(join(tmpdir(),'orbprint-web-adapter-'));await buildRelease(join(root,'fancy'),{glass:true});const {webResponse}=await import(new URL('file:///'+join(root,'fancy','api','index.mjs').replace(/\\/g,'/')).href);
 const protectedCfg=productionConfig({ORB_PUBLIC_ORIGIN:origin,ENABLE_AUTHORIZED_SHADER:'true',ORB_PREVIEW_AUTH_HASH:AUTH_HASH},true);const storage={...readOK,reserve:async()=>({result:'reserved'}),stat:async()=>null,get:async()=>null,put:async()=>({result:'created'})};const handler=createProductionHandler(protectedCfg,{storage});
 const url=directEmbed(origin,DEMO,DEFAULT_ANSWERS).image;assert.equal((await webResponse(new Request(url),handler,'192.0.2.9')).status,401);const response=await webResponse(new Request(url,{headers:{Authorization:AUTH}}),handler,'192.0.2.9');assert.equal(response.status,200);assert.match(await response.text(),/<svg/);assert.equal(response.headers.get('cache-control'),'private,no-store');
});
test('protected visual-only release works without durable storage but cannot mint or serve image links',async()=>{
 const cfg=productionConfig({ORB_PUBLIC_ORIGIN:origin,ENABLE_AUTHORIZED_SHADER:'true',ORB_PROTECTED_PREVIEW:'true',ORB_PREVIEW_AUTH_HASH:AUTH_HASH,ORB_VISUAL_ONLY:'true'},true,{buildVisualOnly:true});const handler=createProductionHandler(cfg);
 let res={};await handler({method:'GET',url:'/orb/'+encodeURIComponent('invalid'),headers:{host:'orb.example',authorization:AUTH},socket:{remoteAddress:'192.0.2.2'}},{writeHead(s,h){res.status=s;res.headers=h;},end(v){res.body=v;}});assert.equal(res.status,503);
 assert.throws(()=>productionConfig({ORB_PUBLIC_ORIGIN:origin,ORB_PROTECTED_PREVIEW:'false',ORB_VISUAL_ONLY:'true'},false,{buildVisualOnly:true}));
 const dir=await mkdtemp(join(tmpdir(),'orbprint-visual-'));const x=await buildRelease(join(dir,'visual'),{glass:true,visualOnly:true});assert.equal(x.visualOnly,true);assert.match(await readFile(join(dir,'visual','build-flags.mjs'),'utf8'),/VISUAL_ONLY=true/);
});
test('social brand metadata and assets have exact safe URLs, MIME, dimensions, cache and protected gates',async()=>{
 const canonical='https://orbprint.vercel.app/',image=canonical+'og-orbprint-v1.png';
 const expected=[['/favicon.svg','image/svg+xml; charset=utf-8','public,max-age=86400,must-revalidate'],['/favicon.ico','image/x-icon','public,max-age=86400,must-revalidate'],['/og-orbprint-v1.png','image/png','public,max-age=31536000,immutable']];
 const assetBytes=new Map();
 await useHttp(false,null,async url=>{
  const page=await fetch(url,{headers:{'User-Agent':'Twitterbot'}}),html=await page.text();assert.equal(page.status,200);
  assert.ok(html.includes('<link rel="canonical" href="'+canonical+'">'));assert.ok(html.includes('<meta property="og:url" content="'+canonical+'">'));assert.ok(html.includes('<meta property="og:image" content="'+image+'">'));assert.ok(html.includes('<meta name="twitter:image" content="'+image+'">'));
  for(const m of ['<meta property="og:type" content="website">','<meta property="og:site_name" content="Orbprint">','<meta property="og:image:type" content="image/png">','<meta property="og:image:width" content="1200">','<meta property="og:image:height" content="630">','<meta name="twitter:card" content="summary_large_image">','<link rel="icon" href="/favicon.ico"','<link rel="icon" href="/favicon.svg"'])assert.ok(html.includes(m),m);
  for(const property of ['og:title','og:description','og:image:alt'])assert.match(html,new RegExp('property="'+property+'" content="[^"]+"'));for(const name of ['twitter:title','twitter:description','twitter:image:alt'])assert.match(html,new RegExp('name="'+name+'" content="[^"]+"'));
  for(const [p,type,cache] of expected){const r=await fetch(url+p,{headers:{'User-Agent':'facebookexternalhit'}}),body=Buffer.from(await r.arrayBuffer());assetBytes.set(p,body);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),type);assert.equal(r.headers.get('cache-control'),cache);assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.match(r.headers.get('content-security-policy'),/sandbox/);assert.equal(body.length,Number(r.headers.get('content-length')));const etag=r.headers.get('etag');assert.equal(etag,'"'+createHash('sha256').update(body).digest('hex')+'"');const head=await fetch(url+p,{method:'HEAD'});assert.equal(head.headers.get('content-length'),String(body.length));assert.equal((await head.arrayBuffer()).byteLength,0);assert.equal((await fetch(url+p,{headers:{'If-None-Match':etag}})).status,304);}
  const robot=await fetch(url+'/robots.txt');assert.equal(robot.status,200);assert.equal((await robot.text()).replaceAll('\r\n','\n'),'User-agent: Twitterbot\nUser-agent: facebookexternalhit\nUser-agent: LinkedInBot\nAllow: /$\nAllow: /og-orbprint-v1.png$\nAllow: /favicon.svg$\nAllow: /favicon.ico$\nDisallow: /\n\nUser-agent: *\nDisallow: /\n');assert.equal((await fetch(url+'/og-orbprint-v2.png')).status,404);assert.equal((await fetch(url+'/og-orbprint-v1.png?x=1')).status,400);
 });
 const svg=assetBytes.get('/favicon.svg').toString('utf8');assert.match(svg,/viewBox="0 0 64 64"/);assert.match(svg,/#b2f4dd/);assert.doesNotMatch(svg,/<script|href=|onload=/);
 const png=assetBytes.get('/og-orbprint-v1.png');assert.equal(png.subarray(1,4).toString(),'PNG');assert.equal(png.readUInt32BE(16),1200);assert.equal(png.readUInt32BE(20),630);
 const ico=assetBytes.get('/favicon.ico');assert.equal(ico.readUInt16LE(2),1);assert.equal(ico.readUInt16LE(4),3);for(const [i,size] of [16,32,48].entries()){const entry=6+i*16;assert.equal(ico[entry],size);assert.equal(ico[entry+1],size);const n=ico.readUInt32LE(entry+8),offset=ico.readUInt32LE(entry+12),data=ico.subarray(offset,offset+n);assert.equal(data.length,n);assert.equal(data.subarray(1,4).toString(),'PNG');assert.equal(data.readUInt32BE(16),size);assert.equal(data.readUInt32BE(20),size);}
 const storage={reserveRead:async()=>({result:'reserved'}),put:async()=>{throw Error('Not used')},get:async()=>null,stat:async()=>null,reserve:async()=>{throw Error('Not used')}};
 await useHttp(true,storage,async url=>{for(const p of ['/',...expected.map(a=>a[0]),'/robots.txt'])assert.equal((await fetch(url+p)).status,401);for(const [p,type] of expected){const r=await fetch(url+p,{headers:{Authorization:AUTH}});assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private,no-store');assert.equal(r.headers.get('content-type'),type);assert.equal(r.headers.get('vary'),'Authorization');}});
 const temp=await mkdtemp(join(tmpdir(),'orbprint-brand-assets-')),manifest=await buildRelease(join(temp,'vector'));for(const [p] of expected){const file=p.slice(1),bytes=await readFile(join(temp,'vector',file));assert.equal(manifest.files[file],createHash('sha256').update(bytes).digest('hex'));assert.deepEqual(bytes,assetBytes.get(p));}
 const vercel=JSON.parse(await readFile(join(temp,'vector','vercel.json'),'utf8'));for(const file of ['favicon.svg','favicon.ico','og-orbprint-v1.png','robots.txt'])assert.ok(vercel.functions['api/index.mjs'].includeFiles.includes(file));
 assert.ok(vercel.buildCommand.includes("copyFileSync('robots.txt','public/robots.txt')"));assert.ok(manifest.files['robots.txt']);
});
