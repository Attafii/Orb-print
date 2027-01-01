import {mkdir,readFile,writeFile,copyFile,readdir} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=dirname(fileURLToPath(import.meta.url));
const NOTICES="<details id=\"hosting-privacy\"><summary>Public artwork, privacy and support</summary><p>Orbprint reads public GitHub profile and sampled repository-language metadata in your browser. An SVG embed URL includes a public account snapshot and your selected style. It is not proof of account ownership or identity.</p><p>A Glass PNG stays on your device unless you choose Publish publicly. Orbprint validates and re-encodes the PNG without metadata, then stores it and serves it to anyone with the link. Don’t publish sensitive or unauthorized material. Public links can be removed for abuse and are intended for README artwork, not general-purpose hosting.</p><p>When you choose to publish, Cloudflare Turnstile processes browser and device signals to check for abuse. See <a href=\"https://www.cloudflare.com/turnstile-privacy-policy/\" rel=\"noopener\" target=\"_blank\">Cloudflare’s Turnstile Privacy Addendum</a>. Orbprint stores short-lived rate-limit buckets derived from your address and a one-time verification fingerprint, not the raw address or challenge token in its application database. Hosting providers may process standard network logs.</p><p>For a removal request, send the public image URL to <a href=\"mailto:hi@attafii.dev?subject=Orbprint%20image%20removal\">hi@attafii.dev</a>. Removing an image from Orbprint doesn’t revoke already downloaded or cached copies. No GitHub changes are made automatically.</p></details>";
export async function buildRelease(out,{glass=false,visualOnly=false,publicGlass=false,animated=false}={}){
 if(animated&&!publicGlass)throw Error('Animation requires public Glass build');
 if(publicGlass&&(!glass||visualOnly))throw Error('Public Glass requires the authorized, durable build');
 const target=resolve(out);await mkdir(target,{recursive:true});if((await readdir(target)).length)throw Error('Release output must be empty; refuses stale assets');
 const files=['app.mjs','core.mjs','style.css','index.html','favicon.svg','favicon.ico','og-orbprint-v1.png','robots.txt','png.mjs','storage.mjs','turnstile-server.mjs','package.json','package-lock.json','db/schema.sql','legacy-v3.mjs','ATTRIBUTION.md','LAUNCH.md'];
 const pairs=files.map(x=>[x,x]);pairs.push(['production-server.mjs','server.mjs'],['vercel-template/api/index.mjs','api/index.mjs'],['vercel-template/vercel.json','vercel.json'],['glass-disabled.mjs','glass-disabled.mjs']);
 if(glass)pairs.push(['glass.mjs','glass.mjs'],['fancy-shader.mjs','fancy-shader.mjs']);else pairs.push(['glass-disabled.mjs','glass.mjs']);
 if(publicGlass)pairs.push(['turnstile-client.mjs','turnstile-client.mjs'],['db/public-upload.sql','db/public-upload.sql']);
 if(animated)pairs.push(...['animation.mjs','gifenc.mjs','GIFENC-LICENSE.md','db/animated-gif.sql'].map(p=>[p,p]));
 for(const [src,dest] of pairs){const dst=join(target,dest);await mkdir(dirname(dst),{recursive:true});await copyFile(join(root,src),dst);}
 if(!glass){const html=await readFile(join(target,'index.html'),'utf8');await writeFile(join(target,'index.html'),html.replace('Two distinct collections. Choose the artwork that feels like you.','Choose the artwork that feels like you.'));}
 if(publicGlass){
  let html=await readFile(join(target,'index.html'),'utf8');
  html=html.replace('Direct embeds require public hosting.','Direct SVG and published Glass PNG links are hosted on Orbprint.').replace('Nothing for this local version.','Nothing during this free beta.').replace(' · Local preview',' · Free beta');
  if(!html.includes('</details></div></section>\n</main>')&&!html.includes('</details></div></section>\r\n</main>'))throw Error('Public privacy disclosure insertion point unavailable');
  html=html.replace(/(<\/details>)(<\/div><\/section>\r?\n<\/main>)/,'$1'+NOTICES+'$2');
  if(animated)html=html.replace('Direct SVG and published Glass PNG links','Direct SVG and published Glass PNG/GIF links').replace('A Glass PNG stays','A Glass PNG or animated GIF stays').replace('validates and re-encodes the PNG without metadata','validates PNGs and encodes GIFs from fixed-size pixel frames without metadata');
  if(!html.includes('id="hosting-privacy"'))throw Error('Public privacy disclosure required');
  await writeFile(join(target,'index.html'),html);
 }
 await writeFile(join(target,'build-flags.mjs'),'export const GLASS_ENABLED='+JSON.stringify(glass)+';export const VISUAL_ONLY='+JSON.stringify(visualOnly)+';export const PUBLIC_GLASS='+JSON.stringify(publicGlass)+';export const ANIMATED_EXPORT='+JSON.stringify(animated)+';\n');
 // Build has a fixed file allowlist. No secrets, dev preview files, uploaded samples, source leftovers or tests.
 const deployedPackage=JSON.parse(await readFile(join(target,'package.json'),'utf8'));deployedPackage.scripts={start:'node server.mjs'};await writeFile(join(target,'package.json'),JSON.stringify(deployedPackage,null,2)+'\n');const all=[...pairs.map(x=>x[1]),'build-flags.mjs'];const manifest={shaderAuthorized:glass,visualOnly,publicGlass,...(animated?{animated:true}:{}),files:{}};
 for(const p of all){manifest.files[p]=createHash('sha256').update(await readFile(join(target,p))).digest('hex');}
 await writeFile(join(target,'release-manifest.json'),JSON.stringify(manifest,null,2)+'\n');return manifest;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const glass=process.env.ENABLE_AUTHORIZED_SHADER==='true',visualOnly=process.env.ORB_VISUAL_ONLY==='true',publicGlass=process.env.ORB_PUBLIC_GLASS==='true',animated=process.env.ORB_ANIMATED_EXPORT==='true',out=join(root,(glass?'dist-fancy':'dist-vector')+(visualOnly?'-visual':publicGlass?'-public':''));await buildRelease(out,{glass,visualOnly,publicGlass,animated});console.log('Release built:',publicGlass?'public authorized full collection':glass?'authorized full collection':'vector only');
}
