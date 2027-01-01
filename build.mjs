import {mkdir,readFile,writeFile,copyFile,readdir} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=dirname(fileURLToPath(import.meta.url));
export async function buildRelease(out,{glass=false,visualOnly=false}={}){
 const target=resolve(out);await mkdir(target,{recursive:true});if((await readdir(target)).length)throw Error('Release output must be empty; refuses stale assets');
 const files=['app.mjs','core.mjs','style.css','index.html','png.mjs','storage.mjs','package.json','package-lock.json','db/schema.sql','legacy-v3.mjs','ATTRIBUTION.md','LAUNCH.md'];
 const pairs=files.map(x=>[x,x]);pairs.push(['production-server.mjs','server.mjs'],['vercel-template/api/index.mjs','api/index.mjs'],['vercel-template/vercel.json','vercel.json'],['glass-disabled.mjs','glass-disabled.mjs']);
 if(glass)pairs.push(['glass.mjs','glass.mjs'],['fancy-shader.mjs','fancy-shader.mjs']);else pairs.push(['glass-disabled.mjs','glass.mjs']);
 for(const [src,dest] of pairs){const dst=join(target,dest);await mkdir(dirname(dst),{recursive:true});await copyFile(join(root,src),dst);}
 if(!glass){const html=await readFile(join(target,'index.html'),'utf8');await writeFile(join(target,'index.html'),html.replace('Two distinct collections. Choose the artwork that feels like you.','Choose the artwork that feels like you.'));}
 await writeFile(join(target,'build-flags.mjs'),'export const GLASS_ENABLED='+JSON.stringify(glass)+';export const VISUAL_ONLY='+JSON.stringify(visualOnly)+';\n');
 // Build has a fixed file allowlist. No secrets, dev preview files, uploaded samples, source leftovers or tests.
 const deployedPackage=JSON.parse(await readFile(join(target,'package.json'),'utf8'));deployedPackage.scripts={start:'node server.mjs'};await writeFile(join(target,'package.json'),JSON.stringify(deployedPackage,null,2)+'\n');const all=[...pairs.map(x=>x[1]),'build-flags.mjs'];const manifest={shaderAuthorized:glass,visualOnly,files:{}};
 for(const p of all){manifest.files[p]=createHash('sha256').update(await readFile(join(target,p))).digest('hex');}
 await writeFile(join(target,'release-manifest.json'),JSON.stringify(manifest,null,2)+'\n');return manifest;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const glass=process.env.ENABLE_AUTHORIZED_SHADER==='true',visualOnly=process.env.ORB_VISUAL_ONLY==='true',out=join(root,(glass?'dist-fancy':'dist-vector')+(visualOnly?'-visual':''));await buildRelease(out,{glass,visualOnly});console.log('Release built:',glass?'authorized full collection':'vector only');
}
