import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const qa=process.env.ORBPRINT_QA_DIR,chrome=process.env.ORBPRINT_CHROME;
if(!qa||!chrome)throw Error('Set ORBPRINT_QA_DIR and ORBPRINT_CHROME to isolated QA tooling');
const artifact=resolve(process.env.ORBPRINT_PUBLIC_ARTIFACT||'dist-fancy-public');
const proof=process.env.ORBPRINT_HERO_PROOF_DIR;
if(proof)await mkdir(proof,{recursive:true});
const {createProductionHandler,productionConfig}=await import(pathToFileURL(join(artifact,'server.mjs')).href);
const {chromium}=await import(pathToFileURL(join(qa,'node_modules/playwright-core/index.mjs')).href);
const words=['signature.','story.','soul.','pulse.'];
let handler,browser,requests=0,posts=0;
const server=http.createServer((req,res)=>{requests++;if(req.method==='POST')posts++;return handler(req,res)});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const config=productionConfig({ENABLE_AUTHORIZED_SHADER:'true',ORB_PUBLIC_GLASS:'true',ORB_PUBLIC_GLASS_UPLOADS:'true',ORB_ANIMATED_EXPORT:'true',ORB_ANIMATED_UPLOADS:'true',ORB_PROTECTED_PREVIEW:'false',ORB_PUBLIC_ORIGIN:base,ORB_TURNSTILE_SITE_KEY:'0x4LocalBrowserFixtureSiteKey',ORB_TURNSTILE_SECRET_KEY:'0x4LocalBrowserFixtureSecretKey'},true,{test:true,buildPublicGlass:true,buildAnimated:true});
const blocked=()=>{throw Error('Hero test must not read or write artwork or quotas')};
handler=createProductionHandler(config,{storage:Object.fromEntries(['reserveRead','reserveChallenge','claimPublish','reserve','put','get','stat','putGif','getGif','statGif'].map(name=>[name,blocked])),challengeFetch:blocked});
const selector='.hero-word-rotation>em';
async function open(viewport,options={}){
 const context=await browser.newContext({viewport,...options});
 const external=[];
 await context.route('**/*',route=>{if(new URL(route.request().url()).origin===base)return route.continue();external.push(route.request().url());return route.abort()});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 assert.equal((await page.goto(base,{waitUntil:'networkidle'})).status(),200);
 assert.equal(await page.getByRole('heading',{name:'Your code has a signature.',exact:true,level:1}).count(),1);
 assert.equal(await page.locator('h1').count(),1);
 assert.equal(await page.locator('.hero-word-rotation').evaluate(el=>el.closest('[aria-hidden="true"]')!==null),true);
 assert.equal(await page.locator('.hero-word-rotation [aria-live]').count(),0);
 return {page,context,errors,external};
}
async function metrics(page){
 return page.evaluate(()=>{
  const dims=el=>{const r=el.getBoundingClientRect();return [r.x+scrollX,r.y+scrollY,r.width,r.height]};
  const elements=[...document.querySelectorAll('.hero-word-rotation>em')];
  const opacities=elements.map(e=>Number(getComputedStyle(e).opacity));
  return {opacities,names:elements.map(e=>e.textContent),width:innerWidth,scrollWidth:document.documentElement.scrollWidth,overflow:document.documentElement.scrollWidth>innerWidth,rects:['h1','.hero-word-rotation','.lede','#hero-form','#hero-orb'].map(s=>dims(document.querySelector(s))),wordRect:elements.map(e=>dims(e)),animated:elements.map(e=>getComputedStyle(e).animationName),paused:document.body.dataset.motionPaused??null};
 });
}
async function still(page,label,allowedOverflow=0){
 const state=await metrics(page);
 assert.deepEqual(state.names,words,label);
 assert.deepEqual(state.opacities,[1,0,0,0],label+' only signature');
 assert.ok(state.animated.every(name=>name==='none'),label+' no title animation');
 assert.ok(state.scrollWidth<=state.width+allowedOverflow,label+' no new document overflow');
 return state;
}
function sameLayout(before,after,label,allowedOverflow=0){
 for(let i=0;i<before.rects.length;i++)for(let j=0;j<4;j++)assert.ok(Math.abs(before.rects[i][j]-after.rects[i][j])<.5,label+' stable geometry '+i+': '+before.rects[i]+' -> '+after.rects[i]);
 assert.ok(after.scrollWidth<=after.width+allowedOverflow,label+' no new document overflow');
 for(const r of after.wordRect)assert.ok(r[0]>=-0.5&&r[0]+r[2]<=after.width+.5,label+' word inside viewport');
}
try{
 browser=await chromium.launch({headless:true,executablePath:chrome,args:['--enable-unsafe-swiftshader']});
 for(const viewport of [{width:1440,height:900},{width:375,height:812}]){
  const label=viewport.width+'px';
  const {page,context,errors,external}=await open(viewport);
  try{
   await page.waitForFunction(()=>document.body.dataset.motionPaused==='false');
   const before=await metrics(page);
   assert.equal(before.overflow,false,label);
   assert.ok(before.animated.every(name=>name==='hero-word-cycle'),label+' CSS loop active');
   // Sample real animation frames for > one complete cycle, without changing
   // its timing. Every word must become fully visible; no blank crossfade.
   const sampler=page.evaluate(()=>new Promise(resolve=>{
    const els=[...document.querySelectorAll('.hero-word-rotation>em')],seen=new Set();
    let minSum=Infinity,start=performance.now(),frames=0;
    function tick(now){
     const o=els.map(e=>Number(getComputedStyle(e).opacity));frames++;
     minSum=Math.min(minSum,o.reduce((a,b)=>a+b,0));
     for(let i=0;i<o.length;i++)if(o[i]>.98)seen.add(els[i].textContent);
     if(now-start>=16400)resolve({seen:[...seen],minSum,frames});else requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
   }));
   for(const [index,word] of words.entries()){
    await page.waitForFunction(i=>{
     const list=[...document.querySelectorAll('.hero-word-rotation>em')].map(e=>Number(getComputedStyle(e).opacity));
     return list[i]>.99&&list.every((o,j)=>j===i||o<.01);
    },index,{timeout:19000});
    const state=await metrics(page);sameLayout(before,state,label+' '+word);
    if(proof)await page.screenshot({path:join(proof,label+'-'+word.slice(0,-1)+'.png')});
   }
   const cycle=await sampler;
   assert.equal(cycle.seen.length,4,label+' all four words genuinely animate');
   assert.ok(cycle.minSum>=.97,label+' no blank crossfade, min='+cycle.minSum);
   assert.ok(cycle.frames>60,label+' real frames sampled');
   // Motion control is the existing focused orb shortcut, not a new button.
   await page.locator('#hero-orb').focus();await page.keyboard.press('m');
   await page.waitForFunction(()=>document.body.dataset.motionPaused==='true');sameLayout(before,await still(page,label+' M pause'),label);
   await page.keyboard.press('m');await page.waitForFunction(()=>document.body.dataset.motionPaused==='false');
   // Existing visibility handler prevents background animation and restores
   // signature, with no timer or document-level polling added by this patch.
   await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))});
   await page.waitForFunction(()=>document.body.dataset.motionPaused==='true');sameLayout(before,await still(page,label+' hidden document'),label);
   await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
   await page.waitForFunction(()=>document.body.dataset.motionPaused==='false');
   await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.body.dataset.motionPaused==='true');
   await still(page,label+' live reduced motion');
   assert.deepEqual(errors,[],label);assert.deepEqual(external,[],label);
   console.log(label+': real loop, '+cycle.frames+' frames, min opacity sum '+cycle.minSum.toFixed(3)+', all words, no CLS/overflow, pause/visibility/reduced passed');
  }finally{await context.close()}
 }
 for(const width of [320,390,768,1920]){
  const {page,context,errors,external}=await open({width,height:900},{reducedMotion:'reduce'});
  try{
   // At 768 the exact pre-change page has a 20px decorative halo-ring
   // protrusion. The title and controls must stay inside the viewport and
   // this patch must not increase that unrelated existing overflow.
   const allowedOverflow=width===768?20:0;
   const state=await still(page,width+' reduced',allowedOverflow);sameLayout(state,state,width+' reduced',allowedOverflow);
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  }finally{await context.close()}
 }
 for(const width of [320,1440]){
  const {page,context,errors,external}=await open({width,height:900},{javaScriptEnabled:false});
  try{
   const state=await still(page,width+' no JS');sameLayout(state,state,width+' no JS');
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   if(proof)await page.screenshot({path:join(proof,width+'px-no-js.png')});
  }finally{await context.close()}
 }
 assert.equal(posts,0);
 console.log('Hero rotation verified in isolated real Chromium; '+requests+' local requests, no posts or external calls.');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
