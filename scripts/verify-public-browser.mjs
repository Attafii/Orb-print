import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import http from 'node:http';
import {pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
const qa=process.env.ORBPRINT_QA_DIR,chrome=process.env.ORBPRINT_CHROME;
if(!qa||!chrome)throw Error('Set ORBPRINT_QA_DIR and ORBPRINT_CHROME to isolated QA tooling; see docs/PUBLIC_LAUNCH.md');
const artifact=resolve(process.env.ORBPRINT_PUBLIC_ARTIFACT||'dist-fancy-public');
const {createProductionHandler,productionConfig}=await import(pathToFileURL(join(artifact,'server.mjs')).href);
const {neonStorage}=await import(pathToFileURL(join(artifact,'storage.mjs')).href);
const {chromium}=await import(pathToFileURL(join(qa,'node_modules/playwright-core/index.mjs')).href);
const {PGlite}=await import(pathToFileURL(join(qa,'node_modules/@electric-sql/pglite/dist/index.js')).href);
const db=new PGlite();let browser,server;
try{
 await db.exec(await readFile('db/schema.sql','utf8'));
 await db.exec(await readFile('db/public-upload.sql','utf8'));
 await db.exec('CREATE ROLE orbprint_fixture;GRANT USAGE ON SCHEMA orbprint TO orbprint_fixture;GRANT SELECT(digest,png,size_bytes) ON orbprint.artwork TO orbprint_fixture;GRANT EXECUTE ON FUNCTION orbprint.accept_image(text,text,text,bigint,bigint,integer,integer,integer,integer),orbprint.reserve_attempt(text,bigint,bigint,integer,integer),orbprint.reserve_read(text,bigint,bigint,integer,integer),orbprint.claim_publish_attempt(text,text,bigint,bigint,integer,integer),orbprint.reserve_challenge_attempt(text,bigint,bigint,integer,integer) TO orbprint_fixture;SET ROLE orbprint_fixture;');
 const actual=neonStorage(async (strings,...values)=>(await db.query(strings.flatMap((s,i)=>i<values.length?[s,'$'+(i+1)]:[s]).join(''),values)).rows,{secret:'local-browser-only-fixture-'.repeat(3)});
 let postBarrier=null;
 const storage={...actual,async put(...args){const barrier=postBarrier;if(!barrier)return actual.put(...args);postBarrier=null;barrier.entered();await barrier.released;try{return await actual.put(...args);}finally{barrier.finished();}}};
 let handler,posts=0,verified=0,scriptLoads=0,widgetMode='success';
 server=http.createServer((req,res)=>{if(req.method==='POST')posts++;return handler(req,res)});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port;
 const cfg=productionConfig({ENABLE_AUTHORIZED_SHADER:'true',ORB_PUBLIC_GLASS:'true',ORB_PUBLIC_GLASS_UPLOADS:'true',ORB_PROTECTED_PREVIEW:'false',ORB_PUBLIC_ORIGIN:url,ORB_TURNSTILE_SITE_KEY:'0x4LocalBrowserFixtureSiteKey',ORB_TURNSTILE_SECRET_KEY:'0x4LocalBrowserFixtureSecretKey'},true,{test:true,buildPublicGlass:true});
 handler=createProductionHandler(cfg,{storage,challengeFetch:async(target,options)=>{
  assert.equal(target,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  assert.equal(options.body.has('remoteip'),false);
  assert.match(options.body.get('response'),/^synthetic-local-(success|post)-token$/);
  verified++;return Response.json({success:true,hostname:'127.0.0.1',action:'glass_publish',challenge_ts:new Date().toISOString()});
 }});
 browser=await chromium.launch({executablePath:chrome,headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,reducedMotion:'reduce'});
 await context.addInitScript(()=>{
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.fixtureClipboard=String(text)}}});
  // The renderer draws into a detached WebGL source and composites to the visible 2D canvas.
  const register=HTMLCanvasElement.prototype.addEventListener;
  HTMLCanvasElement.prototype.addEventListener=function(type,...args){
   if(type==='webglcontextlost')window.fixtureGlassSource=this;
   return register.call(this,type,...args);
  };
 });
 await context.route('**/*',route=>{
  const target=route.request().url();
  if(target.startsWith(url+'/'))return route.continue();
  if(target==='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'){
   scriptLoads++;
   const mode=widgetMode;
   const body="let options;window.fixtureWidgetStarted=false;window.turnstile={render:(element,value)=>{options=value;return 'fixture-widget'},execute:()=>{window.fixtureWidgetStarted=true;window.fixtureLateWidgetCallback=()=>options.callback('synthetic-local-"+mode+"-token');"+(mode==='challenge'?'':'setTimeout(window.fixtureLateWidgetCallback,50);')+"},remove:()=>{}};";
   return route.fulfill({contentType:'application/javascript',body});
  }
  return route.abort('blockedbyclient');
 });
 const page=await context.newPage();page.setDefaultTimeout(18000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 async function chooseGlass(target){
  await target.goto(url,{waitUntil:'domcontentloaded'});
  await target.locator('#example').click();
  await target.locator('#mode-manual').click();
  await target.locator('button[data-collection=glass]').click();
  for(let n=0;n<3;n++)await target.locator('#next').click();
  await target.locator('#orb canvas').waitFor({state:'visible'});
  return target;
 }
 async function loseGpu(target){
  const lost=await target.evaluate(()=>new Promise((resolve,reject)=>{
   const source=window.fixtureGlassSource;
   const family=document.querySelector('#orb canvas')?.dataset.backend;
   const gl=source?.getContext(family);
   const lose=gl?.getExtension('WEBGL_lose_context');
   if(!lose||gl.isContextLost())return reject(Error('Active GPU source with context-loss extension unavailable'));
   const timer=setTimeout(()=>reject(Error('GPU did not lose its context')),5000);
   source.addEventListener('webglcontextlost',event=>{
    clearTimeout(timer);resolve({prevented:event.defaultPrevented,lost:gl.isContextLost()});
   },{once:true});
   lose.loseContext();
  }));
  assert.deepEqual(lost,{prevented:true,lost:true});
  await target.locator('.glass-publish-dialog[open]').waitFor({state:'hidden'});
  await target.locator('#open-image:visible').waitFor();
  assert.equal(await target.locator('#copy-glass:visible').count(),0);
  assert.equal(await target.locator('#change-style').evaluate(el=>el===document.activeElement),true);
 }
 await page.goto(url,{waitUntil:'domcontentloaded'});
 assert.equal(await page.locator('#examples .gallery-grid:not(.fancy-grid) article').count(),26);
 await page.locator('#show-fancy-gallery').click();
 assert.equal(await page.locator('#examples .fancy-grid article').count(),11);
 await page.locator('#example').click();
 await page.locator('#mode-manual').click();
 await page.locator('button[data-collection=vector]').click();
 for(let n=0;n<4;n++)await page.locator('#next').click();
 const svgUrl=await page.locator('#open-image').getAttribute('href');
 assert.match(svgUrl,/\/orb-badge\/.*\.svg$/);
 const svg=await fetch(svgUrl);assert.equal(svg.status,200);assert.match(await svg.text(),/Made with Orbprint/);
 await page.locator('#change-style').click();
 await page.locator('button[data-collection=glass]').click();
 for(let n=0;n<3;n++)await page.locator('#next').click();
 await page.locator('#orb canvas').waitFor({state:'visible'});
 const waited=page.waitForEvent('download');await page.locator('#save-glass').click();
 const download=await waited;
 const local=await readFile(await download.path());
 assert.equal(local.toString('ascii',1,4),'PNG');await writeFile(join(qa,'glass-badge-local.png'),local);
 assert.equal(posts,0);assert.equal(verified,0);assert.equal(scriptLoads,0);
 await page.locator('#bake-glass').click();
 await page.locator('.glass-publish-dialog[open]').waitFor();
 assert.equal(posts,0);assert.equal(scriptLoads,0);
 await page.keyboard.press('Escape');
 await page.locator('.glass-publish-dialog[open]').waitFor({state:'hidden'});
 assert.equal(posts,0);
 await page.setViewportSize({width:390,height:844});
 await page.locator('#bake-glass').click();
 await page.locator('.glass-publish-dialog[open]').waitFor();
 const sizes=await page.locator('.glass-publish-dialog').evaluate(el=>({width:el.getBoundingClientRect().width,screen:window.innerWidth,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth}));
 assert.ok(sizes.width<=sizes.screen-20,JSON.stringify(sizes));assert.ok(sizes.overflow<=1,JSON.stringify(sizes));
 await page.screenshot({path:join(qa,'public-glass-confirm-mobile.png')});
 await page.locator('#glass-confirm-publish').click();
 await page.locator('#copy-glass:visible').waitFor({timeout:30000});
 const markdown=await page.locator('#glass-markdown').inputValue();assert.doesNotMatch(markdown,/<sub>|Made with Orbprint/i);
 const pngUrl=await page.locator('#open-glass').getAttribute('href');await page.locator('#copy-glass').click();assert.equal(await page.evaluate(()=>window.fixtureClipboard),markdown);
 assert.match(markdown,/^<p align="center">\n  <img src="http:\/\/127\.0\.0\.1:\d+\/glass\/[a-f0-9]{64}\.png" alt="My Orbprint">/);
 const png=await fetch(pngUrl),data=Buffer.from(await png.arrayBuffer());
 assert.equal(png.status,200);assert.equal(png.headers.get('content-type'),'image/png');
 assert.equal(createHash('sha256').update(data).digest('hex'),new URL(pngUrl).pathname.slice(7,-4));await writeFile(join(qa,'glass-badge-hosted.png'),data);const badge=await page.evaluate(async url=>{const img=await createImageBitmap(await (await fetch(url)).blob());const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);const px=ctx.getImageData(298,940,364,48).data;let bright=0;for(let i=0;i<px.length;i+=4)if(px[i]>180&&px[i+1]>180&&px[i+2]>180)bright++;return {w:img.width,h:img.height,bright};},pngUrl);assert.equal(badge.w,960);assert.equal(badge.h,1000);assert.ok(badge.bright>500,JSON.stringify(badge));
 assert.equal(posts,1);assert.equal(verified,1);assert.equal(scriptLoads,1);
 await page.screenshot({path:join(qa,'public-glass-result-mobile.png')});
 await page.close();
 widgetMode='challenge';
 const duringChallenge=await chooseGlass(await context.newPage());
 duringChallenge.on('pageerror',e=>errors.push(e.message));
 await duringChallenge.locator('#bake-glass').click();
 await duringChallenge.locator('#glass-confirm-publish').click();
 await duringChallenge.waitForFunction(()=>window.fixtureWidgetStarted===true);
 await loseGpu(duringChallenge);
 await duringChallenge.evaluate(()=>window.fixtureLateWidgetCallback());
 assert.equal(posts,1);assert.equal(verified,1);
 await duringChallenge.locator('#change-style').click();
 await duringChallenge.locator('#back:visible').waitFor();
 await duringChallenge.close();
 console.log('PASS context loss during challenge closes modal, restores focus, and ignores late token without upload.');

 widgetMode='post';
 const duringPost=await chooseGlass(await context.newPage());
 duringPost.on('pageerror',e=>errors.push(e.message));
 let entered,release,finished;
 const reached=new Promise(resolve=>{entered=resolve;});
 const released=new Promise(resolve=>{release=resolve;});
 const committed=new Promise(resolve=>{finished=resolve;});
 postBarrier={entered,released,finished};
 try{
  await duringPost.locator('#bake-glass').click();
  await duringPost.locator('#glass-confirm-publish').click();
  await Promise.race([reached,new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('POST did not reach isolated storage')),15000);timer.unref();})]);
  assert.equal(await duringPost.locator('#glass-cancel-publish').isDisabled(),true);
  await loseGpu(duringPost);
  assert.match(await duringPost.locator('#status').textContent(),/upload may have completed, but no image link was confirmed/);
 }finally{release();}
 await committed;const settled=await fetch(pngUrl);
 assert.equal(settled.status,200);
 assert.match(await duringPost.locator('#status').textContent(),/no image link was confirmed/);
 assert.equal(await duringPost.locator('#open-glass:visible').count(),0);
 await duringPost.locator('#change-style').click();
 await duringPost.locator('#back:visible').waitFor();
 await duringPost.close();
 assert.deepEqual(errors,[]);
 console.log('PASS context loss during POST closes the locked dialog, restores edited controls, and ignores stale publication completion.');
 console.log(JSON.stringify({gallery:'26 original / 11 Fancy',localDownloaded:local.length,signedOutSvg:svg.status,signedOutPng:png.status,pngBytes:data.length,posts,verified,scriptLoads,mobile:sizes,pageErrors:errors.length,contextLoss:'challenge + post passed'}));
 console.log('PASS isolated Chrome + real local PostgreSQL through release app. Provider mocked, no external traffic or accounts.');
}finally{
 if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));await db.close();
}
