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
 let handler,posts=0,verified=0,scriptLoads=0,widgetMode='success',gifHeads=0;
 server=http.createServer((req,res)=>{if(req.method==='POST')posts++;if(req.method==='HEAD'&&req.url.endsWith('.gif'))gifHeads++;return handler(req,res)});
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
   const mode=widgetMode;
   const body="let options;window.fixtureWidgetStarted=false;window.turnstile={render:(element,value)=>{options=value;return 'fixture-widget'},execute:()=>{window.fixtureWidgetStarted=true;window.fixtureLateWidgetCallback=()=>options.callback('synthetic-local-"+mode+"-token');"+(mode==='challenge'?'':'setTimeout(window.fixtureLateWidgetCallback,50);')+"},remove:()=>{}};";
   return route.fulfill({contentType:'application/javascript',body});
  }
  return route.abort('blockedbyclient');
 });

 const page=await context.newPage();page.setDefaultTimeout(90000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url,{waitUntil:'domcontentloaded'});
 // Social metadata must be present without app mutation; Chrome must decode actual served assets.
 const brand=await page.evaluate(async()=>{const get=(q,a)=>document.querySelector(q)?.getAttribute(a),imgs=[];for(const path of ['/favicon.svg','/favicon.ico','/og-orbprint-v1.png']){const img=new Image();img.src=path;await img.decode();imgs.push({path,width:img.naturalWidth,height:img.naturalHeight});}return {canonical:get('link[rel=canonical]','href'),og:get('meta[property="og:image"]','content'),twitter:get('meta[name="twitter:card"]','content'),icons:[...document.querySelectorAll('link[rel=icon]')].map(x=>x.getAttribute('href')),imgs};});
 assert.equal(brand.canonical,'https://orbprint.vercel.app/');assert.equal(brand.og,'https://orbprint.vercel.app/og-orbprint-v1.png');assert.equal(brand.twitter,'summary_large_image');assert.deepEqual(brand.icons,['/favicon.ico','/favicon.svg']);assert.equal(brand.imgs[2].width,1200);assert.equal(brand.imgs[2].height,630);assert.ok(brand.imgs[1].width>=16);console.log('PASS static social metadata and both favicon formats plus 1200x630 OG decode in actual Chrome.');

 // All orbs remain interactive; no visible global motion button. Focused-orb shortcut and system reduced motion remain.
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.locator('#how-orb').scrollIntoViewIfNeeded();
 await page.locator('#how-orb svg').waitFor();
 assert.equal(await page.locator('#how-orb').getAttribute('role'),'group');
 assert.equal(await page.locator('#how-orb').getAttribute('tabindex'),'0');
 assert.equal(await page.locator('#how-orb .orb-surface').count(),1);
 await page.waitForFunction(()=>getComputedStyle(document.querySelector('#how-orb .orb-surface')).animationPlayState==='running');
 await page.locator('#how-orb').focus();await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>document.querySelector('#how-orb').style.getPropertyValue('--turn')!=='');await page.keyboard.press('Escape');
 const maker=page.locator('footer .footer-credit');assert.equal(await maker.textContent(),'Made by Attafi');assert.equal(await maker.getAttribute('href'),'https://attafii.dev/');
 await page.locator('footer').scrollIntoViewIfNeeded();assert.equal(await page.locator('footer').evaluate(el=>el.getAnimations({subtree:true}).length),0);
 assert.equal(await page.locator('footer button, footer #motion-toggle').count(),0);assert.doesNotMatch(await page.locator('footer').textContent(),/pause motion|pause animation|resume motion/i);
 await page.screenshot({path:join(qa,'footer-credit-desktop.png')});
 await page.locator('footer a.logo').focus();await page.keyboard.press('Tab');assert.ok(await maker.evaluate(el=>el===document.activeElement&&getComputedStyle(el).outlineStyle!=='none'&&parseFloat(getComputedStyle(el).outlineWidth)>0));
 assert.equal(await page.locator('#motion-toggle, .motion-control, .hero-motion').count(),0);assert.equal(await page.getByRole('button',{name:/pause (motion|animation)|resume motion/i}).count(),0);await page.locator('#github-input').fill('');await page.locator('#github-input').press('m');assert.equal(await page.locator('#github-input').inputValue(),'m');assert.equal(await page.locator('body').getAttribute('data-motion-paused'),'false');await page.locator('#github-input').fill('');const hero=page.locator('#hero-orb');await hero.focus();assert.equal(await hero.getAttribute('aria-keyshortcuts'),'M');await page.keyboard.press('m');assert.equal(await page.locator('body').getAttribute('data-motion-paused'),'true');assert.equal(await page.locator('#motion-status').textContent(),'Website motion off.');
 await page.keyboard.press('m');assert.equal(await page.locator('body').getAttribute('data-motion-paused'),'false');assert.equal(await page.locator('#motion-status').textContent(),'Website motion on.');await hero.evaluate(el=>el.blur());await page.locator('.hero').scrollIntoViewIfNeeded();await page.screenshot({path:join(qa,'hero-no-motion-button-desktop.png')});
 await page.locator('#hero-orb').scrollIntoViewIfNeeded();await page.waitForFunction(()=>getComputedStyle(document.querySelector('#hero-orb .orb-surface')).animationPlayState==='running');
 await page.locator('#sample-18').scrollIntoViewIfNeeded();await page.locator('#sample-18 .orb-surface').waitFor();await page.waitForFunction(()=>getComputedStyle(document.querySelector('#sample-18 .orb-surface')).animationPlayState==='running');
 assert.match(await page.locator('#sample-18').locator('xpath=..').textContent(),/Pulse/);
 await page.locator('#sample-18').focus();await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>document.querySelector('#sample-18').style.getPropertyValue('--turn')!=='');await page.keyboard.press('Escape');
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.body.dataset.motionPaused==='true');await hero.focus();await page.keyboard.press('m');assert.equal(await page.locator('body').getAttribute('data-motion-paused'),'true');await hero.evaluate(el=>el.blur());
 assert.equal(await page.locator('#how-orb .orb-surface').evaluate(el=>getComputedStyle(el).animationName),'none');
 assert.equal(await page.locator('#hero-orb .orb-surface').evaluate(el=>getComputedStyle(el).animationName),'none');
 for(const width of [320,390]){await page.setViewportSize({width,height:844});await page.locator('footer').scrollIntoViewIfNeeded();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);assert.ok(await maker.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth}));if(width===390)await page.screenshot({path:join(qa,'footer-credit-mobile.png')});await hero.scrollIntoViewIfNeeded();assert.equal(await page.locator('.hero-caption button').count(),0);if(width===390)await page.screenshot({path:join(qa,'hero-no-motion-button-mobile.png')});}
 await page.setViewportSize({width:1440,height:900});
 console.log('PASS no global motion button in hero/footer/DOM, focused-orb M shortcut, text input unaffected, OS motion preference, all orb interactivity and mobile.');

 await page.locator('#example').click();await page.locator('#mode-manual').click();await page.locator('button[data-collection=glass]').click();
 console.log('Choose Fancy preset');await page.locator('label.fancy-style').nth(7).click({timeout:12000});
 for(let n=0;n<3;n++)await page.locator('#next').click();
 await page.locator('#orb canvas').waitFor();
 console.log('Capture cancel');await page.locator('#make-gif').click();
 await page.locator('#cancel-gif').click();
 await page.locator('#gif-status').filter({hasText:'Capture canceled'}).waitFor();
 console.log('Capture full GIF');await page.locator('#make-gif').click();await page.locator('#gif-actions:visible').waitFor({timeout:120000});
 assert.equal(posts,0);assert.equal(scriptLoads,0);
 console.log('Capture ready');assert.equal(await page.locator('#gif-markdown').inputValue(),'');assert.equal(await page.locator('#copy-gif').isVisible(),false);assert.equal(await page.locator('#copy-gif').isDisabled(),true);assert.equal(await page.locator('#gif-local-markdown').inputValue(),'');assert.equal(await page.locator('#copy-local-gif').isDisabled(),true);assert.equal(await page.locator('#gif-local-ready').isVisible(),false);assert.match(await page.locator('#gif-instructions').textContent(),/on this device only/);assert.equal(await page.locator('#publish-gif').textContent(),'Publish GIF for GitHub');await page.locator('#gif-actions').screenshot({path:join(qa,'gif-local-only-ready.png')});await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);await page.locator('#gif-actions').screenshot({path:join(qa,'gif-local-only-ready-mobile.png')});await page.setViewportSize({width:1440,height:900});await page.locator('#gif-local-options summary').click();assert.match(await page.locator('#gif-local-options').textContent(),/does not work until that file is committed/);const dw=page.waitForEvent('download');await page.locator('#download-gif').click();const downloaded=await dw;assert.equal(downloaded.suggestedFilename(),'orbprint.gif');
 const local=await readFile(await downloaded.path());await writeFile(join(qa,'orbprint-animated-demo.gif'),local);await page.locator('.animated-export').screenshot({path:join(qa,'orbprint-animated-controls.png')});assert.equal(local.toString('ascii',0,6),'GIF89a');assert.ok(local.length<=3145728);
 const markdown=await page.locator('#gif-local-markdown').inputValue();assert.match(markdown,/src="\.\/orbprint\.gif"/);assert.equal(await page.locator('#gif-markdown').inputValue(),'');assert.equal(await page.locator('#copy-gif').isVisible(),false);assert.match(await page.locator('#gif-local-ready').textContent(),/Upload orbprint.gif beside README.md first/);await page.locator('#gif-actions').screenshot({path:join(qa,'gif-local-download-ready.png')});assert.doesNotMatch(markdown,/<sub>|Made with Orbprint/i);assert.match(markdown,/^<p align="center">/);const recipe=markdown.match(/href="([^"]+)"/)[1];await page.locator('#copy-local-gif').click();assert.equal(await page.evaluate(()=>window.fixtureClipboard),markdown);
 console.log('Publishing synthetic GIF');await page.locator('#publish-gif').click();await page.locator('.glass-publish-dialog[open]').waitFor();assert.equal(posts,0);const quotaRoute=route=>route.fulfill({status:429,body:'Local synthetic quota response'});await page.route('**/glass-animation-v2',quotaRoute);await page.locator('#glass-confirm-publish').click();await page.locator('#glass-publish-status').filter({hasText:'Try again later or download your GIF.'}).waitFor();assert.equal(await page.locator('#gif-markdown').inputValue(),'');assert.equal(await page.locator('#copy-gif').isDisabled(),true);await page.unroute('**/glass-animation-v2',quotaRoute);assert.equal(posts,0);assert.equal(gifHeads,0);let committedPath;const dropReply=async route=>{const response=await route.fetch();assert.equal(response.status(),201);committedPath=(await response.json()).path;await route.abort('failed');};await page.route('**/glass-animation-v2',dropReply);await page.locator('#glass-confirm-publish').click();
 await page.locator('#open-gif:visible').waitFor({timeout:45000});const hostedUrl=await page.locator('#open-gif').getAttribute('href');assert.equal(hostedUrl,url+committedPath);assert.equal(gifHeads,1);await page.unroute('**/glass-animation-v2',dropReply);
 const hosted=await fetch(hostedUrl),data=Buffer.from(await hosted.arrayBuffer());assert.equal(hosted.status,200);assert.equal(hosted.headers.get('content-type'),'image/gif');assert.ok(local.equals(data));assert.equal(createHash('sha256').update(data).digest('hex'),new URL(hostedUrl).pathname.slice(7,-4));
 console.log('Decode hosted GIF');const decoded=await page.evaluate(async u=>{
  const decoder=new ImageDecoder({data:await (await fetch(u)).arrayBuffer(),type:'image/gif'});await decoder.tracks.ready;
  const first=await decoder.decode({frameIndex:0}),middle=await decoder.decode({frameIndex:18}),last=await decoder.decode({frameIndex:35});
  const a=new Uint8Array(first.image.allocationSize()),b=new Uint8Array(middle.image.allocationSize()),c=new Uint8Array(last.image.allocationSize());
  await first.image.copyTo(a);await middle.image.copyTo(b);await last.image.copyTo(c);
  let changed=0,seam=0;for(let i=0;i<a.length;i++){if(a[i]!==b[i])changed++;if(a[i]!==c[i])seam++;}
  let badgePixels=0,badgeShift=0;for(let y=314;y<331;y++)for(let x=99;x<221;x++){const i=(y*320+x)*4;if(a[i]>175&&a[i+1]>175&&a[i+2]>175){badgePixels++;if(b[i]<130||b[i+1]<130||b[i+2]<130||c[i]<130||c[i+1]<130||c[i+2]<130)badgeShift++;}}
  const out={badgePixels,badgeShift,frames:decoder.tracks.selectedTrack.frameCount,repetition:decoder.tracks.selectedTrack.repetitionCount,width:first.image.displayWidth,height:first.image.displayHeight,duration:first.image.duration,changed,seam};
  first.image.close();middle.image.close();last.image.close();decoder.close();return out;
 },hostedUrl);
 assert.equal(decoded.frames,36);assert.equal(decoded.repetition,Infinity);assert.equal(decoded.width,320);assert.equal(decoded.height,334);assert.equal(decoded.duration,120000);assert.ok(decoded.changed>1000);assert.ok(decoded.seam<decoded.changed);assert.ok(decoded.badgePixels>80,JSON.stringify(decoded));assert.ok(decoded.badgeShift<decoded.badgePixels*.08,JSON.stringify(decoded));
 const oldGifMarkdown=await page.locator('#gif-markdown').inputValue();assert.equal(await page.locator('#copy-gif').isVisible(),true);assert.equal(await page.locator('#copy-gif').isDisabled(),false);assert.equal(await page.locator('#copy-gif').textContent(),'Copy hosted GIF Markdown');await page.locator('#gif-actions').screenshot({path:join(qa,'gif-confirmed-hosted-ready.png')});await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);await page.locator('#gif-actions').screenshot({path:join(qa,'gif-confirmed-hosted-ready-mobile.png')});await page.setViewportSize({width:1440,height:900});assert.equal(oldGifMarkdown,'<p align="center">\n  <a href="'+recipe+'"><img src="'+hostedUrl+'" alt="My Orbprint"></a>\n</p>');await page.locator('#copy-gif').click();assert.equal(await page.evaluate(()=>window.fixtureClipboard),oldGifMarkdown); await page.locator('#change-style').click(); await page.locator('label.fancy-style').nth(4).click(); await page.locator('#back').click(); assert.equal(await page.locator('#gif-markdown').inputValue(),oldGifMarkdown);assert.equal(await page.locator('#open-gif').getAttribute('href'),hostedUrl);assert.equal(await page.locator('#gif-local-markdown').inputValue(),markdown);await page.locator('#gif-local-options summary').click();const redownload=page.waitForEvent('download');await page.locator('#download-gif').click();assert.ok(local.equals(await readFile(await (await redownload).path())));
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);
 await page.screenshot({path:join(qa,'animated-glass-mobile.png')});
 console.log('Restore exact recipe');await page.close();
 const restore=await context.newPage();restore.on('pageerror',e=>errors.push(e.message));await restore.goto(recipe,{waitUntil:'domcontentloaded'});await restore.locator('#orb canvas').waitFor();assert.match(await restore.locator('#selected-style').textContent(),/Fancy Orb.*Lumen/);assert.equal(await restore.locator('#gif-status').textContent(),'');
 console.log('Read-only check after new capture');await restore.locator('#make-gif').click();await restore.locator('#gif-actions:visible').waitFor({timeout:120000});assert.equal(await restore.locator('#gif-markdown').inputValue(),'');assert.equal(await restore.locator('#gif-local-markdown').inputValue(),'');assert.equal(await restore.locator('#copy-gif').isDisabled(),true);await restore.locator('#check-gif').click();await restore.locator('#open-gif:visible').waitFor({timeout:30000});assert.equal(await restore.locator('#open-gif').getAttribute('href'),hostedUrl);assert.equal(await restore.locator('#gif-markdown').inputValue(),oldGifMarkdown);assert.equal(await restore.locator('#copy-gif').isDisabled(),false);assert.equal(await restore.locator('#gif-local-markdown').inputValue(),'');assert.equal(posts,1);assert.equal(verified,1);assert.equal(gifHeads,2);
 console.log('Context loss during an in-flight read-only check');let startProbe;const probeReached=new Promise(resolve=>{startProbe=resolve;});let releaseProbe;const holdProbe=new Promise(resolve=>{releaseProbe=resolve;});const delayedProbe=async route=>{if(route.request().method()!=='HEAD')return route.continue();startProbe();await holdProbe;await route.continue().catch(()=>{});};await restore.route('**/glass/*.gif',delayedProbe);await restore.locator('#check-gif').click();await probeReached;await restore.evaluate(()=>{const source=window.fixtureGlassSource;const family=document.querySelector('#orb canvas').dataset.backend;source.getContext(family).getExtension('WEBGL_lose_context').loseContext();});await restore.locator('#open-image:visible').waitFor();releaseProbe();await restore.unroute('**/glass/*.gif',delayedProbe);assert.equal(await restore.locator('#open-gif:visible').count(),0);assert.equal(posts,1);assert.equal(verified,1);
 await restore.locator('#change-style').click();await restore.locator('button[data-collection=vector]').click();for(let n=0;n<4;n++)await restore.locator('#next').click();

 for(const motion of ['static','animated','loop']){
  await restore.locator('label:has(input[name=embed-motion][value='+motion+'])').click();
  const snippet=await restore.locator('#markdown').inputValue(),image=await restore.locator('#open-image').getAttribute('href');
  assert.doesNotMatch(snippet,/<sub>|Made with Orbprint/i);assert.match(snippet,/^<p align="center">/);assert.match(image,/orb(?:-loop)?-badge/);assert.ok(snippet.includes(image));await restore.locator('#copy').click();assert.equal(await restore.evaluate(()=>window.fixtureClipboard),snippet);await restore.locator('#copy-image').click();assert.equal(await restore.evaluate(()=>window.fixtureClipboard),image);
 }
 await restore.locator('details.readme-detail:not(#gif-local-options) summary').click();await restore.locator('label:has(input[name=embed-motion][value=static])').click();
 for(const appearance of ['card','art']){await restore.locator('label:has(input[name=format][value='+appearance+'])').click();assert.equal(await restore.locator('#orb [data-orbprint-badge]').count(),1);await restore.locator('#orb').screenshot({path:join(qa,'vector-badge-'+appearance+'.png')});const pending=restore.waitForEvent('download');await restore.locator('#download-png').click();const png=await readFile(await (await pending).path());await writeFile(join(qa,'vector-badge-download-'+appearance+'.png'),png);assert.equal(png.readUInt32BE(16),960);assert.equal(png.readUInt32BE(20),appearance==='card'?1000:992);const check=await restore.evaluate(async ({b64,legacyUrl})=>{const blob=new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],{type:'image/png'});const bmp=await createImageBitmap(blob);const c=document.createElement('canvas');c.width=bmp.width;c.height=bmp.height;const ctx=c.getContext('2d');ctx.drawImage(bmp,0,0);const corner=ctx.getImageData(20,970,1,1).data;const pill=ctx.getImageData(480,950,1,1).data;let changed=0;if(legacyUrl){const oldBlob=await (await fetch(legacyUrl)).blob(),u=URL.createObjectURL(oldBlob);try{const old=new Image();old.src=u;await old.decode();const before=document.createElement('canvas');before.width=960;before.height=920;const bctx=before.getContext('2d');bctx.drawImage(old,0,0,960,920);const a=bctx.getImageData(0,0,960,920).data,b=ctx.getImageData(0,0,960,920).data;for(let i=0;i<a.length;i+=4)if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]),Math.abs(a[i+3]-b[i+3]))>4)changed++;}finally{URL.revokeObjectURL(u);}}return {alpha:corner[3],pill:pill[3],changed};},{b64:png.toString('base64'),legacyUrl:appearance==='art'?(await restore.locator('#open-image').getAttribute('href')).replace('/orb-badge/','/orb/'):null});assert.equal(check.alpha,appearance==='card'?255:0);assert.equal(check.pill,255);if(appearance==='art')assert.ok(check.changed<500,JSON.stringify(check));}
 await restore.locator('label:has(input[name=format][value=card])').click();const relative=await restore.locator('#relative').inputValue();assert.doesNotMatch(relative,/<sub>|Made with Orbprint/i);assert.ok(relative.includes('src="./nova-labs-orb'));assert.match(relative,/^<p align="center">/);
 await restore.locator('label:has(input[name=embed-motion][value=loop])').click();const loop=await restore.locator('#open-image').getAttribute('href');assert.match(loop,/orb-loop/);const r=await fetch(loop);assert.equal(r.status,200);const svg=await r.text();assert.match(svg,/repeatCount="indefinite"/);assert.match(svg,/prefers-reduced-motion/);const reducedPage=await context.newPage();await reducedPage.goto(loop);const reducedStyles=await reducedPage.evaluate(()=>({static:getComputedStyle(document.querySelector('.orb-loop-static')).display,moving:getComputedStyle(document.querySelector('.orb-loop-motion')).display}));assert.equal(reducedStyles.static,'inline');assert.equal(reducedStyles.moving,'none');await reducedPage.emulateMedia({reducedMotion:'no-preference'});const regularStyles=await reducedPage.evaluate(()=>({static:getComputedStyle(document.querySelector('.orb-loop-static')).display,moving:getComputedStyle(document.querySelector('.orb-loop-motion')).display}));assert.equal(regularStyles.static,'none');assert.equal(regularStyles.moving,'inline');await reducedPage.close();
 const vectorMarkdown=await restore.locator('#markdown').inputValue();assert.doesNotMatch(vectorMarkdown,/<sub>|Made with Orbprint/i);const vectorRecipe=vectorMarkdown.match(/href="([^"]+)"/)[1];
 const motionPicture=await context.newPage();await motionPicture.setContent(vectorMarkdown);
 await motionPicture.waitForFunction(()=>document.querySelector('img').currentSrc.includes('/orb-badge/'));const stillSrc=await motionPicture.locator('img').evaluate(img=>img.currentSrc);
 assert.match(stillSrc,/\/orb-badge\//);assert.equal(await motionPicture.locator('source').getAttribute('srcset'),loop);
 await motionPicture.emulateMedia({reducedMotion:'no-preference'});await motionPicture.waitForFunction(target=>document.querySelector('img').currentSrc===target,loop);
 await motionPicture.close();
 await restore.close();const v=await context.newPage();v.on('pageerror',e=>errors.push(e.message));await v.goto(vectorRecipe,{waitUntil:'domcontentloaded'});await v.locator('#orb svg').waitFor();assert.equal(await v.locator('input[name=embed-motion][value=loop]').isChecked(),true);assert.equal(await v.locator('#open-image').getAttribute('href'),loop);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({bytes:local.length,decoded,hosted:hosted.status,posts,verified,scriptLoads,exactRecipe:true,loopSvg:true,gifHeads,errors}));console.log('PASS actual isolated WebGL capture, GIF download and hosted identical bytes, animation decode, cancellation, exact recipe, loop URL and mobile.');
}catch(err){console.error(err);if(browser){const p=browser.contexts().at(-1)?.pages().at(-1);if(p){console.error('status',await p.locator('#status').textContent().catch(()=>''),await p.locator('#gif-status').textContent({timeout:1000}).catch(()=>''));await p.screenshot({path:join(qa,'animated-browser-failure.png')}).catch(()=>{});}}throw err;}finally{if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));await db.close();}
