import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {isIP} from 'node:net';
import {createHash,timingSafeEqual} from 'node:crypto';
import {parseOrbToken,renderOrb,makeOrbToken} from './core.mjs';
import {parseOrbToken as parseLegacy,renderOrb as renderLegacy,makeOrbToken as legacyToken} from './legacy-v3.mjs';
import {canonicalizePng,PNG_MAX} from './png.mjs';
import {connectNeon,boundedLimits} from './storage.mjs';
import * as flags from './build-flags.mjs';
const {GLASS_ENABLED,VISUAL_ONLY,PUBLIC_GLASS,ANIMATED_EXPORT=false}=flags;
import {challengeSettings,publishToken,verifyPublishToken,TURNSTILE_ORIGIN} from './turnstile-server.mjs';
const staticFiles=new Map([['/',['index.html','text/html']],['/index.html',['index.html','text/html']],['/style.css',['style.css','text/css']],['/app.mjs',['app.mjs','text/javascript']],['/core.mjs',['core.mjs','text/javascript']],['/glass.mjs',['glass.mjs','text/javascript']],['/build-flags.mjs',['build-flags.mjs','text/javascript']],['/robots.txt',['robots.txt','text/plain']]]);
const brandAssets=new Map([['/favicon.svg',['favicon.svg','image/svg+xml; charset=utf-8',86400]],['/favicon.ico',['favicon.ico','image/x-icon',86400]],['/og-orbprint-v1.png',['og-orbprint-v1.png','image/png',31536000]]]);
const baseHeaders={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=(), accelerometer=(), gyroscope=()','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' https://api.github.com; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",'Cache-Control':'no-store'};
const publicPageHeaders={...baseHeaders,'Content-Security-Policy':baseHeaders['Content-Security-Policy'].replace("script-src 'self';", "script-src 'self' "+TURNSTILE_ORIGIN+"; frame-src "+TURNSTILE_ORIGIN+";")};
const imageHeaders={...baseHeaders,'Content-Security-Policy':"default-src 'none'; style-src 'none'; sandbox",'Cache-Control':'public,max-age=31536000,immutable'};
const code=(res,status,body='',headers={})=>{res.writeHead(status,{...baseHeaders,'Content-Type':'text/plain; charset=utf-8',...headers});res.end(body);};
const normalizeIp=ip=>{if(typeof ip!=='string')return null;const v=ip.replace(/^::ffff:/i,'');return isIP(v)?v:null;};
export function productionConfig(env=process.env,buildGlass=GLASS_ENABLED,{test=false,buildVisualOnly=VISUAL_ONLY,buildPublicGlass=PUBLIC_GLASS,buildAnimated=ANIMATED_EXPORT}={}){
 let origin;try{origin=new URL(env.ORB_PUBLIC_ORIGIN);}catch{throw Error('Explicit public origin required');}
 if((origin.protocol!=='https:'&&!(test&&origin.protocol==='http:'&&origin.hostname==='127.0.0.1'))||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash||origin.origin!==env.ORB_PUBLIC_ORIGIN)throw Error('Invalid exact public origin');
 const flag=env.ENABLE_AUTHORIZED_SHADER==='true';if(flag!==buildGlass)throw Error('Shader build/runtime gate mismatch');
 const proxies=(env.ORB_TRUSTED_PROXY_IPS||'').split(',').filter(Boolean).map(x=>normalizeIp(x.trim()));if(proxies.some(x=>!x))throw Error('Invalid trusted proxy address');
 const protectedPreview=env.ORB_PROTECTED_PREVIEW!=='false';const authHash=env.ORB_PREVIEW_AUTH_HASH;
 if(protectedPreview&&!/^[a-f0-9]{64}$/.test(authHash||''))throw Error('Protected preview credential hash required');
 const visualOnly=env.ORB_VISUAL_ONLY==='true',publicGlass=env.ORB_PUBLIC_GLASS==='true';
 if(visualOnly!==buildVisualOnly||visualOnly&&!protectedPreview)throw Error('Visual-only build/runtime gate mismatch');
 if(publicGlass!==buildPublicGlass||(publicGlass&&(!flag||visualOnly)))throw Error('Public Glass build/runtime gate mismatch');
 if(flag&&!protectedPreview&&!publicGlass)throw Error('Public glass uploads are disabled');
 const write=env.ORB_PUBLIC_GLASS_UPLOADS;
 if(write!==undefined&&write!=='true'&&write!=='false'||write==='true'&&!publicGlass)throw Error('Invalid public Glass write flag');
 const mode=env.ORB_ANIMATED_EXPORT,animated=mode==='true',aw=env.ORB_ANIMATED_UPLOADS;
 if(mode!==undefined&&!['true','false'].includes(mode)||animated!==buildAnimated||animated&&!publicGlass||aw!==undefined&&!['true','false'].includes(aw)||aw==='true'&&!animated)throw Error('Invalid animation build/runtime configuration');
 const challenge=publicGlass?challengeSettings(env,origin.hostname):null;
 return {animated,animationEnabled:animated&&aw==='true'&&write==='true',visualOnly,publicGlass,publicGlassUploads:write==='true',challenge,origin:origin.origin,host:origin.host,glass:flag,proxies:new Set(proxies),limits:boundedLimits(env),secure:origin.protocol==='https:',protectedPreview,authHash};
}
export function clientIp(req,config){
 const direct=normalizeIp(req.socket?.remoteAddress);if(!direct)return null;
 if(!config.proxies.has(direct))return direct;
 // Only the explicitly configured reverse proxy may supply one verified client address.
 const x=req.headers['x-forwarded-for'];if(typeof x!=='string'||x.includes(','))return null;return normalizeIp(x.trim());
}
function authorized(req,config){if(!config.protectedPreview)return true;const raw=req.headers.authorization;if(typeof raw!=='string'||raw.length>512||!/^Basic [A-Za-z0-9+/]+={0,2}$/.test(raw))return false;const decoded=Buffer.from(raw.slice(6),'base64');if(decoded.length<16||decoded.length>256)return false;const actual=createHash('sha256').update(decoded).digest(),expected=Buffer.from(config.authHash,'hex');return timingSafeEqual(actual,expected);}
function matched(req,etag){const v=req.headers['if-none-match'];return typeof v==='string'&&v.length<2048&&v.split(',').some(x=>x.trim().replace(/^W\//,'')===etag||x.trim()==='*');}
function responseImageHeaders(config,type,etag){
 const cache=config.protectedPreview?{'Cache-Control':'private,no-store','Vary':'Authorization'}:(type==='image/png'||type==='image/gif')?{'Cache-Control':'public,max-age=300,must-revalidate','CDN-Cache-Control':'public,s-maxage=300'}:{'CDN-Cache-Control':'public,s-maxage=31536000'};
 return {...imageHeaders,'Content-Type':type,ETag:etag,...cache,...(config.secure?{'Strict-Transport-Security':'max-age=31536000'}:{})};
}
function sendImage(req,res,body,type,config,knownEtag=null,headers=null){
 const etag=knownEtag||'"'+createHash('sha256').update(body).digest('hex')+'"';
 const h=headers||responseImageHeaders(config,type,etag);
 if(matched(req,etag)){res.writeHead(304,h);res.end();return;}
 res.writeHead(200,{...h,'Content-Length':Buffer.byteLength(body)});res.end(req.method==='HEAD'?undefined:body);
}
function acceptUpload(req,config,animationBytes){
 const n=Number(req.headers['content-length']);
 return req.headers.origin===config.origin&&req.headers['content-type']===(animationBytes?'application/octet-stream':'image/png')&&req.headers['transfer-encoding']===undefined&&
 typeof req.headers['content-length']==='string'&&/^[1-9][0-9]{1,6}$/.test(req.headers['content-length'])&&Number.isSafeInteger(n)&&(animationBytes?n===animationBytes:n>=57&&n<=PNG_MAX)&&
 (!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin')&&clientIp(req,config);
}
async function bodyOf(req,n){let total=0;const chunks=[];const timer=setTimeout(()=>req.destroy(),7000);timer.unref?.();
 try{for await(const b of req){total+=b.length;if(total>n||total>PNG_MAX){req.destroy();throw Error('Image too large');}chunks.push(b);}if(total!==n)throw Error('Invalid image length');return Buffer.concat(chunks);}
 finally{clearTimeout(timer);}
}
export function createProductionHandler(config,{storage=null,read=readFile,challengeFetch=globalThis.fetch,challengeNow=Date.now}={}){
 if(!config||!config.origin)throw Error('Production configuration required');
 if(!config.visualOnly&&(!storage||typeof storage.reserveRead!=='function'))throw Error('Shared read limiter required');if(!config.visualOnly&&config.glass&&(!storage||typeof storage.put!=='function'||typeof storage.get!=='function'||typeof storage.stat!=='function'||typeof storage.reserve!=='function'))throw Error('Durable storage required for glass');
 if(config.publicGlass&&(!config.challenge||typeof storage?.reserveChallenge!=='function'||typeof storage?.claimPublish!=='function'))throw Error('Shared public upload challenge storage required');
 if(config.animated&&(!storage?.putGif||!storage?.statGif||!storage?.getGif))throw Error('Animated storage required');
 let inFlight=0;
 async function permitRead(req,res){
  const ip=clientIp(req,config);if(!ip){code(res,400,'Unverified client');return false;}
  try{const out=await storage.reserveRead(ip);if(out.result==='reserved')return true;code(res,429,'Read limit reached',{'Retry-After':String(out.retry||60)});}
  catch{code(res,503,'Read limiter unavailable',{'Retry-After':'60'});}return false;
 }
 const files=new Map(staticFiles);if(config.glass)files.set('/fancy-shader.mjs',['fancy-shader.mjs','text/javascript']);else files.set('/glass.mjs',['glass-disabled.mjs','text/javascript']);
 if(config.publicGlass)files.set('/turnstile-client.mjs',['turnstile-client.mjs','text/javascript']);
 if(config.animated){files.set('/animation.mjs',['animation.mjs','text/javascript']);files.set('/gifenc.mjs',['gifenc.mjs','text/javascript']);}
 return async(req,res)=>{
  if(req.headers.host!==config.host){code(res,400,'Invalid host',{'Connection':'close'});return;}if(!authorized(req,config)){code(res,401,'Protected preview',{'WWW-Authenticate':'Basic realm="Orbprint preview", charset="UTF-8"','Cache-Control':'private,no-store','Vary':'Authorization','Connection':'close'});return;}
  const path=req.url||'/';
  if(path.length>4200||path.includes('?')||path.includes('#')||path.includes('%')||path.includes('\\')){code(res,400,'Invalid path');return;}
  if(config.visualOnly&&(path==='/glass'||path.startsWith('/glass/')||path.startsWith('/orb/')||path.startsWith('/orb-badge/')||path.startsWith('/orb-loop/')||path.startsWith('/orb-loop-badge/'))){code(res,503,'Protected visual preview only; image links unavailable',{'Retry-After':'3600'});return;}if((path==='/glass'||path==='/glass-animation'||path==='/glass-animation-v2'||path==='/glass-animation-v3')&&req.method==='POST'){
   const animationV2=path==='/glass-animation-v2',animationV3=path==='/glass-animation-v3',animation=path==='/glass-animation'||animationV2||animationV3;
   if(animation&&!config.animated){code(res,404,'Not found');return;}
   if(animation&&!config.animationEnabled){code(res,503,'Animation publishing is paused.',{'Retry-After':'3600','Connection':'close'});return;}
   if(!config.glass){code(res,404,'Not found',{'Connection':'close'});return;}
   if(config.publicGlass&&!config.publicGlassUploads){code(res,503,'Publishing is paused. You can still download your PNG.',{'Retry-After':'3600','Connection':'close'});return;}
   let encoder;if(animation){try{encoder=await import('./animation.mjs');}catch{code(res,503,'Animation encoder unavailable',{'Retry-After':'60','Connection':'close'});return;}}
   const ip=acceptUpload(req,config,animationV3?encoder.ANIMATION_V3_BYTES:animationV2?encoder.ANIMATION_V2_BYTES:encoder?.ANIMATION_BYTES);if(!ip){code(res,400,'Invalid image request',{'Connection':'close'});return;}
   const token=config.publicGlass?publishToken(req.headers):null;
   if(config.publicGlass&&!token){code(res,403,'Complete the verification before publishing.',{'Connection':'close'});return;}
   if(inFlight>=2){code(res,429,'Try again shortly',{'Retry-After':'5','Connection':'close'});return;}
   inFlight++;
   try{
    let pre;
    if(config.publicGlass){
     const check=await storage.reserveChallenge(ip);
     if(check.result!=='reserved'){code(res,429,'Verification limit reached. Try again later.',{'Retry-After':String(check.retry||60),'Connection':'close'});return;}
     let fingerprint;try{fingerprint=await verifyPublishToken(token,config.challenge,{fetcher:challengeFetch,now:challengeNow});}
     catch{code(res,503,'Verification is temporarily unavailable. Try again or download your PNG.',{'Retry-After':'30','Connection':'close'});return;}
     if(!fingerprint){code(res,403,'Verification expired or did not pass. Please try again.',{'Connection':'close'});return;}
     pre=await storage.claimPublish(ip,fingerprint);
     if(pre.result==='replay'){code(res,403,'Verification already used. Please try again.',{'Connection':'close'});return;}
    }else pre=await storage.reserve(ip);
    if(pre.result!=='reserved'){code(res,429,'Upload limit reached',{'Retry-After':String(pre.retry||60),'Connection':'close'});return;}
    let image;try{const input=await bodyOf(req,Number(req.headers['content-length']));image=animation?Buffer.from(animationV3?encoder.canonicalizeAnimationV3(input):animationV2?encoder.canonicalizeAnimationV2(input):encoder.canonicalizeAnimation(input)):canonicalizePng(input);if(image.length>PNG_MAX)throw Error('Image too large');}catch{if(!res.destroyed)code(res,400,animation?'Invalid or unsupported animation':'Invalid or unsupported PNG');return;}
    const digest=createHash('sha256').update(image).digest('hex'),out=animation?await storage.putGif(digest,image,ip):await storage.put(digest,image,ip);
    if(['rate_ip','rate_global','capacity'].includes(out.result)){code(res,429,'Upload limit reached',{'Retry-After':String(out.retry||60)});return;}
    if(out.result==='blocked'){code(res,410,'This image cannot be hosted.');return;}
    if(!['created','existing'].includes(out.result))throw Error('Storage unavailable');
    res.writeHead(out.result==='created'?201:200,{...baseHeaders,'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({path:'/glass/'+digest+(animation?'.gif':'.png')}));
   }catch{if(!res.destroyed)code(res,503,'Image storage temporarily unavailable',{'Retry-After':'60','Connection':'close'});}
   finally{inFlight--;}return;
  }
  if(path.startsWith('/glass/')&&!config.glass){code(res,404,'Not found');return;}if(!['GET','HEAD'].includes(req.method)){code(res,405,'Method not allowed',{'Allow':'GET, HEAD'});return;}if(path==='/publish-config'&&config.publicGlass){
   const info=JSON.stringify({enabled:config.publicGlassUploads,siteKey:config.publicGlassUploads?config.challenge.siteKey:null,...(config.animated?{animationEnabled:config.animationEnabled}:{})});
   res.writeHead(200,{...baseHeaders,'Content-Type':'application/json; charset=utf-8','Content-Length':Buffer.byteLength(info)});res.end(req.method==='HEAD'?undefined:info);return;
  }
  if(path.startsWith('/orb-loop/')||path.startsWith('/orb-loop-badge/')){if(!config.animated){code(res,404,'Not found');return;}try{
   const badge=path.startsWith('/orb-loop-badge/'),m=/^\/orb-loop(?:-badge)?\/([-_A-Za-z0-9]{1,4096})\.svg$/.exec(path);if(!m)throw Error('Invalid token');const d=parseOrbToken(m[1]);if(d.version<4||!d.animated||makeOrbToken(d.profile,d.answers,d.transparent,true)!==m[1])throw Error('Invalid token');
   if(!await permitRead(req,res))return;
   const etag='"'+createHash('sha256').update((badge?'orbprint-loop-badge-renderer-v1:':'orbprint-loop-renderer-v1:')+m[1]).digest('hex')+'"',type='image/svg+xml; charset=utf-8',h=responseImageHeaders(config,type,etag);
   h['Content-Security-Policy']=h['Content-Security-Policy'].replace("style-src 'none'","style-src 'sha256-X+dyQKuWet4CG2bs9LRokVxskGYKO+WrlT+0Y9OoG7g='");
   if(matched(req,etag)){res.writeHead(304,h);res.end();return;}if(req.method==='HEAD'){res.writeHead(200,h);res.end();return;}
   sendImage(req,res,renderOrb(d.profile,undefined,!d.transparent,d.answers,{animated:true,loop:true,badge}),type,config,etag,h);
  }catch{code(res,400,'Invalid orb image link');}return;}
  if(path.startsWith('/orb/')||path.startsWith('/orb-badge/')){try{
   const badge=path.startsWith('/orb-badge/'),m=path.match(/^\/orb(?:-badge)?\/([-_A-Za-z0-9]{1,4096})\.svg$/);if(!m)throw Error('Invalid token');const data=parseOrbToken(m[1]);if(badge&&data.version<4)throw Error('Invalid badge token');let older=null;const canonical=data.version<4?(older=parseLegacy(m[1]),legacyToken(older.profile,older.answers,older.transparent,older.animated)):makeOrbToken(data.profile,data.answers,data.transparent,data.animated);if(canonical!==m[1])throw Error('Noncanonical token');
   if(!await permitRead(req,res))return;
   const etag='"'+createHash('sha256').update((badge?'orbprint-badge-renderer-v1:':'orbprint-fixed-renderer-v'+data.version+':')+canonical).digest('hex')+'"',h=responseImageHeaders(config,'image/svg+xml; charset=utf-8',etag);
   if(matched(req,etag)){res.writeHead(304,h);res.end();return;}if(req.method==='HEAD'){res.writeHead(200,h);res.end();return;}
   const svg=older?renderLegacy(older.profile,undefined,!older.transparent,older.answers,{animated:older.animated}):renderOrb(data.profile,undefined,!data.transparent,data.answers,{animated:data.animated,badge});sendImage(req,res,svg,'image/svg+xml; charset=utf-8',config,etag);
  }catch{code(res,400,req.method==='HEAD'?'':'Invalid orb image link');}return;}
  if(path.startsWith('/glass/')){if(!config.glass){code(res,404,'Not found');return;}const m=path.match(/^\/glass\/([a-f0-9]{64})\.(png|gif)$/);if(!m||m[2]==='gif'&&!config.animated){code(res,404,'Not found');return;}
   if(!await permitRead(req,res))return;
   try{const gif=m[2]==='gif',type=gif?'image/gif':'image/png',etag='"'+m[1]+'"',h=responseImageHeaders(config,type,etag);
    if(req.method==='HEAD'||req.headers['if-none-match']){const size=gif?await storage.statGif(m[1]):await storage.stat(m[1]);if(size===null){code(res,404,'Not found',config.protectedPreview?{}:{'Cache-Control':'public,max-age=30'});return;}if(!Number.isSafeInteger(size)||size<57||size>PNG_MAX)throw Error('Storage integrity');if(matched(req,etag)){res.writeHead(304,h);res.end();return;}if(req.method==='HEAD'){res.writeHead(200,{...h,'Content-Length':size});res.end();return;}}
    const stored=gif?await storage.getGif(m[1]):await storage.get(m[1]);if(!stored){code(res,404,'Not found',config.protectedPreview?{}:{'Cache-Control':'public,max-age=30'});return;}if(!Buffer.isBuffer(stored)||stored.length>PNG_MAX||createHash('sha256').update(stored).digest('hex')!==m[1])throw Error('Storage integrity');sendImage(req,res,stored,type,config,etag);
   }catch{code(res,503,'Image storage temporarily unavailable',{'Retry-After':'60'});}return;}

  // Fixed, original brand assets only. Dynamic artwork and its caching are unchanged.
  if(brandAssets.has(path)){try{const [file,type,ttl]=brandAssets.get(path),body=await read(new URL('./'+file,import.meta.url));const etag='"'+createHash('sha256').update(body).digest('hex')+'"',h=responseImageHeaders(config,type,etag);if(!config.protectedPreview){h['Cache-Control']='public,max-age='+ttl+(ttl===31536000?',immutable':',must-revalidate');h['CDN-Cache-Control']='public,s-maxage='+ttl;}sendImage(req,res,body,type,config,etag,h);}catch{code(res,503,'Brand asset unavailable',{'Retry-After':'60'});}return;}
  if(!files.has(path)){code(res,404,'Not found');return;}
  try{const [file,type]=files.get(path),body=await read(new URL('./'+file,import.meta.url));res.writeHead(200,{...(config.publicGlass&&type==='text/html'?publicPageHeaders:baseHeaders),'Content-Type':type+'; charset=utf-8','Content-Length':body.length,...(config.secure?{'Strict-Transport-Security':'max-age=31536000'}:{})});res.end(req.method==='HEAD'?undefined:body);}catch{code(res,503,'Preview unavailable',{'Retry-After':'60'});}
 };
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const config=productionConfig();const storage=config.visualOnly?null:await connectNeon(process.env);const server=http.createServer({requestTimeout:10000,headersTimeout:8000,maxHeaderSize:8192},createProductionHandler(config,{storage}));server.listen(Number(process.env.PORT)||8080,process.env.HOST||'127.0.0.1',()=>console.log('Orbprint candidate ready.'));}catch{console.error('Orbprint refused to start: configuration or durable storage unavailable.');process.exitCode=1;}
}
