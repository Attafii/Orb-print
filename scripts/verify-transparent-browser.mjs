import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import http from 'node:http';
import {pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
const qa=process.env.ORBPRINT_QA_DIR,chrome=process.env.ORBPRINT_CHROME;
if(!qa||!chrome)throw Error('Set ORBPRINT_QA_DIR and ORBPRINT_CHROME to isolated QA tooling; see docs/PUBLIC_LAUNCH.md');
const artifact=resolve(process.env.ORBPRINT_PUBLIC_ARTIFACT||'dist-fancy-animated-r3');
const {createProductionHandler,productionConfig}=await import(pathToFileURL(join(artifact,'server.mjs')).href);
const {neonStorage}=await import(pathToFileURL(join(artifact,'storage.mjs')).href);
const {chromium}=await import(pathToFileURL(join(qa,'node_modules/playwright-core/index.mjs')).href);
const {PGlite}=await import(pathToFileURL(join(qa,'node_modules/@electric-sql/pglite/dist/index.js')).href);
const db=new PGlite();let browser,server;
try{
 await db.exec(await readFile('db/schema.sql','utf8'));
 await db.exec(await readFile('db/public-upload.sql','utf8')); await db.exec(await readFile('db/animated-gif.sql','utf8'));
 await db.exec('CREATE ROLE orbprint_fixture;GRANT USAGE ON SCHEMA orbprint TO orbprint_fixture;GRANT SELECT(digest,png,size_bytes) ON orbprint.artwork TO orbprint_fixture;GRANT EXECUTE ON FUNCTION orbprint.accept_image(text,text,text,bigint,bigint,integer,integer,integer,integer),orbprint.reserve_attempt(text,bigint,bigint,integer,integer),orbprint.reserve_read(text,bigint,bigint,integer,integer),orbprint.claim_publish_attempt(text,text,bigint,bigint,integer,integer),orbprint.reserve_challenge_attempt(text,bigint,bigint,integer,integer) TO orbprint_fixture;GRANT SELECT(digest,gif,size_bytes) ON orbprint.artwork_gif TO orbprint_fixture;GRANT EXECUTE ON FUNCTION orbprint.accept_gif(text,text,text,bigint,bigint,integer,integer,integer,integer) TO orbprint_fixture;SET ROLE orbprint_fixture;');
 const actual=neonStorage(async (strings,...values)=>(await db.query(strings.flatMap((s,i)=>i<values.length?[s,'$'+(i+1)]:[s]).join(''),values)).rows,{secret:'local-browser-only-fixture-'.repeat(3)});
 let postBarrier=null;
 const storage={...actual,async put(...args){const barrier=postBarrier;if(!barrier)return actual.put(...args);postBarrier=null;barrier.entered();await barrier.released;try{return await actual.put(...args);}finally{barrier.finished();}}};
 let handler,posts=0,verified=0,scriptLoads=0,widgetMode='success',gifHeads=0,postPaths=[];
 server=http.createServer((req,res)=>{if(req.method==='POST'){posts++;postPaths.push(req.url);}if(req.method==='HEAD'&&req.url.endsWith('.gif'))gifHeads++;return handler(req,res)});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port;
 const cfg=productionConfig({ENABLE_AUTHORIZED_SHADER:'true',ORB_PUBLIC_GLASS:'true',ORB_PUBLIC_GLASS_UPLOADS:'true',ORB_ANIMATED_EXPORT:'true',ORB_ANIMATED_UPLOADS:'true',ORB_PROTECTED_PREVIEW:'false',ORB_PUBLIC_ORIGIN:url,ORB_TURNSTILE_SITE_KEY:'0x4LocalBrowserFixtureSiteKey',ORB_TURNSTILE_SECRET_KEY:'0x4LocalBrowserFixtureSecretKey'},true,{test:true,buildPublicGlass:true});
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
   const body="let options,counter=0;window.fixtureWidgetStarted=false;window.turnstile={render:(element,value)=>{options=value;return 'fixture-widget'},execute:()=>{window.fixtureWidgetStarted=true;const token='synthetic-local-'+(++counter===1?'success':'post')+'-token';window.fixtureLateWidgetCallback=()=>options.callback(token);setTimeout(window.fixtureLateWidgetCallback,50);},remove:()=>{}};";
   return route.fulfill({contentType:'application/javascript',body});
  }
  return route.abort('blockedbyclient');
 });


 const page=await context.newPage();page.setDefaultTimeout(30000);const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('Page error:',e.message);});
 const {canonicalizeAnimationV3,ANIMATION_V3_BYTES,ANIMATION_V2_COLORS,ANIMATION_V2_WIDTH,ANIMATION_V2_HEIGHT,ANIMATION_V2_UNIQUE}=await import(pathToFileURL(join(artifact,'animation.mjs')).href);
 console.log('Opening fixture');await page.goto(url,{waitUntil:'domcontentloaded'});console.log('Selecting Fancy collection');await page.locator('#example').click();await page.locator('#mode-manual').click();await page.locator('button[data-collection=glass]').click();await page.locator('label.fancy-style').nth(7).click({timeout:12000});for(let n=0;n<3;n++)await page.locator('#next').click();
 const canvas=page.locator('#orb canvas');await canvas.waitFor();console.log('Dark canvas mounted');
 assert.equal(await page.locator('input[name=glass-format][value=card]').isChecked(),true);
 const liveAlpha=async p=>p.locator('#orb canvas').evaluate(c=>{const x=c.getContext('2d');return [x.getImageData(0,0,1,1).data[3],x.getImageData(480,440,1,1).data[3],x.getImageData(480,874,1,1).data[3],x.getImageData(900,900,1,1).data[3]]});
 assert.deepEqual(await liveAlpha(page),[255,255,255,255]);
 // Changing appearance during a dark capture cancels it; stale data cannot become copyable.
 await page.locator('#make-gif').click();await page.locator('label:has(input[name=glass-format][value=art])').click();await canvas.waitFor();assert.equal(await page.locator('input[name=glass-format][value=art]').isChecked(),true);assert.equal(await page.locator('#gif-actions').isVisible(),false);assert.equal(await page.locator('#gif-markdown').inputValue(),'');
 console.log('Transparent toggled');assert.deepEqual(await liveAlpha(page),[0,255,255,0]);assert.ok(await page.locator('#orb').evaluate(el=>el.classList.contains('glass-transparent')));await page.screenshot({path:join(qa,'transparent-fancy-preview-desktop.png')});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);await page.locator('#orb').scrollIntoViewIfNeeded();await page.screenshot({path:join(qa,'transparent-fancy-preview-mobile.png')});await page.setViewportSize({width:1440,height:900});
 // PNG local download and verified hosted PNG share identical decoded pixels/alpha.
 console.log('Transparent PNG download');const dl=page.waitForEvent('download');await page.locator('#save-glass').click();const pngDownload=await dl;assert.match(pngDownload.suggestedFilename(),/-glass-transparent\.png$/);const png=await readFile(await pngDownload.path());assert.equal(png.readUInt32BE(16),960);assert.equal(png.readUInt32BE(20),1000);assert.equal(png[25],6);await writeFile(join(qa,'transparent-glass-local.png'),png);
 await page.locator('#bake-glass').click();await page.locator('.glass-publish-dialog[open]').waitFor();await page.locator('#glass-confirm-publish').click();await page.locator('#copy-glass:visible').waitFor({timeout:30000});const pngURL=await page.locator('#open-glass').getAttribute('href'),pngMarkdown=await page.locator('#glass-markdown').inputValue();assert.match(pngMarkdown,/^<p align="center">/);assert.ok(pngMarkdown.includes(pngURL));const response=await fetch(pngURL),hostedPng=Buffer.from(await response.arrayBuffer());assert.equal(response.status,200);assert.equal(createHash('sha256').update(hostedPng).digest('hex'),new URL(pngURL).pathname.slice(7,-4));await writeFile(join(qa,'transparent-glass-hosted.png'),hostedPng);
 await page.locator('#copy-glass').click();assert.equal(await page.evaluate(()=>window.fixtureClipboard),pngMarkdown);
 const pixelCheck=await page.evaluate(async({local,hosted})=>{async function pixels(b64){const blob=new Blob([Uint8Array.from(atob(b64),x=>x.charCodeAt(0))],{type:'image/png'}),bmp=await createImageBitmap(blob),c=document.createElement('canvas');c.width=bmp.width;c.height=bmp.height;const x=c.getContext('2d');x.drawImage(bmp,0,0);return x.getImageData(0,0,c.width,c.height).data;}const a=await pixels(local),b=await pixels(hosted);let changes=0,partial=0,transparent=0;for(let i=0;i<a.length;i++){if(a[i]!==b[i])changes++;if(i%4===3){if(a[i]===0)transparent++;if(a[i]>0&&a[i]<255)partial++;}}const alpha=(x,y)=>a[(y*960+x)*4+3];return {changes,partial,transparent,corner:alpha(0,0),center:alpha(480,440),badge:alpha(480,874),bottom:alpha(900,900)};},{local:png.toString('base64'),hosted:hostedPng.toString('base64')});
 assert.equal(pixelCheck.changes,0);assert.ok(pixelCheck.partial>100);assert.ok(pixelCheck.transparent>200000);assert.equal(pixelCheck.corner,0);assert.equal(pixelCheck.center,255);assert.equal(pixelCheck.badge,255);assert.equal(pixelCheck.bottom,0);assert.deepEqual(postPaths,['/glass']);
 // True binary-transparent V3 GIF, separate file and exact hosted digest verification.
 console.log('Transparent GIF capture');await page.locator('#make-gif').click();await page.locator('#gif-actions:visible').waitFor({timeout:120000});assert.equal(await page.locator('#gif-markdown').inputValue(),'');assert.equal(await page.locator('#copy-gif').isDisabled(),true);
 await page.locator('#gif-local-options summary').click();const dw=page.waitForEvent('download');await page.locator('#download-gif').click();const gifDownload=await dw;assert.equal(gifDownload.suggestedFilename(),'orbprint-transparent.gif');const gif=await readFile(await gifDownload.path());await writeFile(join(qa,'transparent-glass-local.gif'),gif);assert.match(await page.locator('#gif-local-markdown').inputValue(),/src="\.\/orbprint-transparent\.gif"/);
 console.log('Transparent V3 GIF publish');widgetMode='post';await page.locator('#publish-gif').click();await page.locator('.glass-publish-dialog[open]').waitFor();let committedPath;const drop=async route=>{const result=await route.fetch();assert.equal(result.status(),201);committedPath=(await result.json()).path;await route.abort('failed');};await page.route('**/glass-animation-v3',drop);await page.locator('#glass-confirm-publish').click();await page.locator('#open-gif:visible').waitFor({timeout:45000});await page.unroute('**/glass-animation-v3',drop);const gifURL=await page.locator('#open-gif').getAttribute('href');assert.equal(gifURL,url+committedPath);assert.deepEqual(postPaths,['/glass','/glass-animation-v3']);assert.equal(verified,2);const gifResponse=await fetch(gifURL),hostedGif=Buffer.from(await gifResponse.arrayBuffer());assert.equal(gifResponse.status,200);assert.ok(gif.equals(hostedGif));assert.equal(createHash('sha256').update(gif).digest('hex'),new URL(gifURL).pathname.slice(7,-4));await writeFile(join(qa,'transparent-glass-hosted.gif'),gif);
 const markup=await page.locator('#gif-markdown').inputValue();assert.match(markup,/^<p align="center">/);assert.ok(markup.includes(gifURL));assert.doesNotMatch(markup,/orbprint-transparent.gif/);const recipe=markup.match(/href="([^"]+)"/)[1];await page.locator('#copy-gif').click();assert.equal(await page.evaluate(()=>window.fixtureClipboard),markup);
 // Decode all composited frames. Exterior must stay truly transparent; opaque orb and fixed badge must remain.
 console.log('Decoding all transparent frames');const decoded=await page.evaluate(async u=>{const dec=new ImageDecoder({data:await (await fetch(u)).arrayBuffer(),type:'image/gif'});await dec.tracks.ready;const c=document.createElement('canvas');c.width=320;c.height=334;const ctx=c.getContext('2d',{willReadFrequently:true});let prior=null,alphaDifferences=0,nonBinary=0,changed=0,minBright=Infinity,maxBright=0,minTransparent=Infinity,frames=[];const count=dec.tracks.selectedTrack.frameCount;for(let i=0;i<count;i++){const {image}=await dec.decode({frameIndex:i});ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(image,0,0);const p=ctx.getImageData(0,0,c.width,c.height).data;let bright=0,transparent=0;for(let j=0;j<p.length;j+=4){if(p[j+3]===0)transparent++;else if(p[j+3]!==255)nonBinary++;if(prior){if(p[j+3]!==prior[j+3])alphaDifferences++;if(i===18&&p[j+3]&&p[j]!==prior[j])changed++;}const x=(j/4)%320,y=Math.floor(j/4/320);if(y>=283&&y<300&&x>=99&&x<221&&p[j+3]===255&&p[j]>175&&p[j+1]>175&&p[j+2]>175)bright++;}if(!prior)prior=new Uint8ClampedArray(p);const alpha=(x,y)=>p[(y*320+x)*4+3];if(alpha(0,0)!==0||alpha(160,147)!==255||alpha(160,291)!==255||alpha(300,300)!==0)throw Error('alpha mismatch '+i);minBright=Math.min(minBright,bright);maxBright=Math.max(maxBright,bright);minTransparent=Math.min(minTransparent,transparent);if([0,18,35].includes(i))frames.push({index:i,png:c.toDataURL().split(',')[1]});if(image.duration!==120000)throw Error('delay');image.close();}const out={count,loop:dec.tracks.selectedTrack.repetitionCount,alphaDifferences,nonBinary,changed,minBright,maxBright,minTransparent,frames};dec.close();return out;},gifURL);
 for(const frame of decoded.frames)await writeFile(join(qa,'transparent-glass-gif-frame-'+frame.index+'.png'),Buffer.from(frame.png,'base64'));delete decoded.frames;
 assert.equal(decoded.count,36);assert.equal(decoded.loop,Infinity);assert.equal(decoded.nonBinary,0);assert.equal(decoded.alphaDifferences,0);assert.ok(decoded.changed>500);assert.ok(decoded.minBright>70);assert.ok(decoded.minTransparent>20000);
 // A moving opaque pixel patch proves disposal clears prior frame pixels, not merely a stationary mask.
 const packet=new Uint8Array(ANIMATION_V3_BYTES),palette=ANIMATION_V2_COLORS*3,step=ANIMATION_V2_WIDTH*ANIMATION_V2_HEIGHT+palette;for(let i=0;i<ANIMATION_V2_UNIQUE;i++){const off=i*step;packet.set([255,0,0],off+3);packet[off+palette+10*320+10+i]=1;}
 const moving=Buffer.from(canonicalizeAnimationV3(packet)).toString('base64');const disposal=await page.evaluate(async b64=>{const d=new ImageDecoder({data:Uint8Array.from(atob(b64),x=>x.charCodeAt(0)),type:'image/gif'});await d.tracks.ready;const c=document.createElement('canvas');c.width=320;c.height=334;const x=c.getContext('2d');for(let i=0;i<3;i++){const {image}=await d.decode({frameIndex:i});x.clearRect(0,0,320,334);x.drawImage(image,0,0);if(x.getImageData(10+i,10,1,1).data[3]!==255)return false;if(i&&x.getImageData(10+i-1,10,1,1).data[3]!==0)return false;image.close();}d.close();return true;},moving);assert.equal(disposal,true);
 // Restore exact transparent recipe, recover already published link without POST, then change appearance.
 console.log('Restoring transparent recipe');const restored=await context.newPage();restored.on('pageerror',e=>errors.push(e.message));await restored.goto(recipe,{waitUntil:'domcontentloaded'});await restored.locator('#orb canvas').waitFor();assert.equal(await restored.locator('input[name=glass-format][value=art]').isChecked(),true);assert.deepEqual(await liveAlpha(restored),[0,255,255,0]);assert.equal(await restored.locator('#gif-actions').isVisible(),false);await restored.locator('#make-gif').click();await restored.locator('#gif-actions:visible').waitFor({timeout:120000});await restored.locator('#check-gif').click();await restored.locator('#open-gif:visible').waitFor({timeout:30000});assert.equal(await restored.locator('#open-gif').getAttribute('href'),gifURL);assert.equal(posts,2);assert.equal(verified,2);
 await restored.locator('label:has(input[name=glass-format][value=card])').click();await restored.locator('#orb canvas').waitFor();assert.deepEqual(await liveAlpha(restored),[255,255,255,255]);assert.equal(await restored.locator('#gif-actions').isVisible(),false);assert.equal(await restored.locator('#gif-markdown').inputValue(),'');assert.equal(await restored.locator('#glass-markdown').inputValue(),'');assert.equal(await restored.locator('#orb').evaluate(el=>el.classList.contains('glass-transparent')),false);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({pixelCheck,decoded,posts,verified,postPaths,errors}));console.log('PASS actual transparent Fancy PNG and V3 GIF alpha, matching hosted/locale pixels and exact bytes, lost reply recovery, disposal, centered links, mobile, appearance invalidation and dark restoration.');
 }catch(err){console.error(err);const p=browser?.contexts().at(-1)?.pages().at(-1);if(p){await p.screenshot({path:join(qa,'transparent-browser-failure.png')}).catch(()=>{});console.log('Status',await p.locator('#status').textContent({timeout:1000}).catch(()=>''));}throw err;}finally{if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));await db.close();}
