import {readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {renderOrb,DEMO} from '../core.mjs';
// Run only to regenerate original, checked-in brand assets. No network/fonts/assets needed.
// Set ORBPRINT_QA_DIR and ORBPRINT_CHROME to the same isolated Chromium tooling as browser QA.
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const qa=process.env.ORBPRINT_QA_DIR,chrome=process.env.ORBPRINT_CHROME;
if(!qa||!chrome)throw Error('Set ORBPRINT_QA_DIR and ORBPRINT_CHROME');
const {chromium}=await import(pathToFileURL(join(qa,'node_modules/playwright-core/index.mjs')).href);
const favicon='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Orbprint mark"><rect x="1" y="1" width="62" height="62" rx="14" fill="#101420"/><circle cx="32" cy="32" r="22" fill="none" stroke="#b2f4dd" stroke-width="5"/><circle cx="32" cy="32" r="14" fill="#b2f4dd"/></svg>';
await writeFile(join(root,'favicon.svg'),favicon+'\n');
const art=renderOrb({...DEMO,login:'nova-labs'},undefined,false,{build:'interfaces',atmosphere:'0',flow:'fluid',presence:'balanced'});
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><style>
*{box-sizing:border-box}html,body{width:1200px;height:630px;margin:0;overflow:hidden}body{color:#f2f2fc;font-family:system-ui,sans-serif;background:radial-gradient(ellipse at 78% 46%,#25234c 0%,#101322 43%,#0c0d16 72%);position:relative}
.frame{position:absolute;inset:28px;border:1px solid #343a51;border-radius:24px}
.wordmark{position:absolute;display:flex;align-items:center;gap:12px;left:70px;top:69px;font-size:42px;font-weight:780;letter-spacing:-.055em;line-height:1}.wordmark svg{width:48px;height:48px}.dot{color:#b2f4dd}
.kicker{position:absolute;left:76px;top:169px;color:#b2f4dd;font:650 15px/1.1 ui-monospace,Consolas,monospace;letter-spacing:.19em}
.headline{position:absolute;left:70px;top:198px;font-size:77px;line-height:1.01;letter-spacing:-.064em;font-weight:760;margin:0;max-width:655px}.headline em{font:italic 400 82px/.99 Georgia,serif;color:#d1c5ff;letter-spacing:-.065em}
.lede{position:absolute;left:76px;top:388px;font-size:27px;line-height:1.35;letter-spacing:-.01em;color:#c3cadc;max-width:520px;margin:0}
.bottom{position:absolute;left:76px;bottom:69px;display:flex;align-items:center;gap:12px;color:#adb5c8;font:650 14px/1.3 ui-monospace,Consolas,monospace;letter-spacing:.1em}.bottom i{width:9px;height:9px;border-radius:50%;background:#b2f4dd;box-shadow:0 0 12px #b2f4dd66}
.art{position:absolute;left:663px;top:32px;width:510px;height:566px;display:grid;place-items:center;isolation:isolate}.art>svg{width:525px;height:auto;position:relative;z-index:2}.ring{position:absolute;border:1px solid #b6bbfd32;border-radius:50%;width:464px;height:464px;transform:rotate(-16deg)}.ring.two{width:518px;height:518px;border-style:dashed;border-color:#a7a9f521;transform:rotate(25deg)}.orbit-caption{position:absolute;right:52px;bottom:65px;color:#aeb9cf;font:650 12px/1.3 ui-monospace,Consolas,monospace;letter-spacing:.13em}
</style><body><div class="frame"></div><div class="wordmark">${favicon}<span>Orbprint<span class="dot">.</span></span></div><div class="kicker">GENERATIVE IDENTITY FOR DEVELOPERS</div><h1 class="headline">Your code has<br><em>a signature.</em></h1><p class="lede">Create your own developer orb<br>for your GitHub README.</p><div class="bottom"><i></i> FREE · NO SIGN-IN</div><div class="art"><div class="ring"></div><div class="ring two"></div>${art}</div><div class="orbit-caption">ORIGINAL VECTOR COLLECTION</div></body></html>`;
const browser=await chromium.launch({headless:true,executablePath:chrome});
try{
 const p=await browser.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1,reducedMotion:'reduce'});
 await p.route('**/*',route=>route.abort());await p.setContent(html);await p.screenshot({path:join(root,'og-orbprint-v1.png'),animations:'disabled'});
 const sizes=[16,32,48],pngs=[];
 for(const size of sizes){await p.setViewportSize({width:size,height:size});await p.setContent('<!doctype html><style>html,body{margin:0;width:100%;height:100%;background:transparent}svg{display:block;width:100%;height:100%}</style>'+favicon);pngs.push(await p.screenshot({omitBackground:true,animations:'disabled'}));}
 const directory=Buffer.alloc(6+16*sizes.length);directory.writeUInt16LE(1,2);directory.writeUInt16LE(sizes.length,4);let offset=directory.length;
 sizes.forEach((s,i)=>{const entry=6+16*i;directory[entry]=s;directory[entry+1]=s;directory.writeUInt16LE(1,entry+4);directory.writeUInt16LE(32,entry+6);directory.writeUInt32LE(pngs[i].length,entry+8);directory.writeUInt32LE(offset,entry+12);offset+=pngs[i].length;});
 await writeFile(join(root,'favicon.ico'),Buffer.concat([directory,...pngs]));
 for(let i=0;i<sizes.length;i++)await writeFile(join(qa,'orbprint-favicon-'+sizes[i]+'.png'),pngs[i]);
 await p.setViewportSize({width:600,height:315});const og=await readFile(join(root,'og-orbprint-v1.png'));await p.setContent('<!doctype html><style>html,body{margin:0}img{display:block;width:600px;height:315px}</style><img src="data:image/png;base64,'+og.toString('base64')+'" alt="">');await p.screenshot({path:join(qa,'orbprint-og-600-preview.png')});
 console.log('Generated original SVG favicon, multi-size ICO and 1200×630 OG PNG.');
}finally{await browser.close();}
