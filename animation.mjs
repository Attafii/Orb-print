import {GIFEncoder,quantize,applyPalette} from './gifenc.mjs';
export const ANIMATION_WIDTH=360,ANIMATION_HEIGHT=375,ANIMATION_COUNT=22,ANIMATION_DELAY=200,ANIMATION_MAX=3145728;
const PIXELS=ANIMATION_WIDTH*ANIMATION_HEIGHT, PALETTE=768, FRAME_BYTES=PIXELS+PALETTE;
export const ANIMATION_BYTES=FRAME_BYTES*ANIMATION_COUNT;
export function animationTime(i){if(!Number.isInteger(i)||i<0||i>=ANIMATION_COUNT)throw Error('Invalid animation frame');return 1.6*(1-Math.cos(2*Math.PI*i/ANIMATION_COUNT));}
export function encodeAnimationFrame(rgba,packet,index){
 if(!(rgba instanceof Uint8ClampedArray)||rgba.length!==PIXELS*4||!(packet instanceof Uint8Array)||packet.length!==ANIMATION_BYTES||!Number.isInteger(index)||index<0||index>=ANIMATION_COUNT)throw Error('Invalid animation frame');
 const palette=quantize(rgba,256,{format:'rgb565'}),indices=applyPalette(rgba,palette,'rgb565'),start=index*FRAME_BYTES;
 if(!palette.length||palette.length>256||indices.length!==PIXELS)throw Error('Invalid palette');
 packet.fill(0,start,start+PALETTE);
 palette.forEach((rgb,i)=>packet.set(rgb,start+i*3));
 packet.set(indices,start+PALETTE);
}
// Fixed-size uncompressed indexed pixels only. Canonical first-seen colors
// make semantically identical palette reorderings/unused entries digest-identical.
export function canonicalizeAnimation(packet){
 if(!(packet instanceof Uint8Array)||packet.length!==ANIMATION_BYTES)throw Error('Invalid animation packet');
 const gif=GIFEncoder({initialCapacity:ANIMATION_BYTES});
 for(let i=0;i<ANIMATION_COUNT;i++){
  const start=i*FRAME_BYTES,colors=new Map(),palette=[],remap=new Int16Array(256).fill(-1),pixels=new Uint8Array(PIXELS);
  for(let j=0;j<PIXELS;j++){
   const old=packet[start+PALETTE+j];
   if(remap[old]<0){
    const off=start+old*3,r=packet[off],g=packet[off+1],b=packet[off+2],key=r*65536+g*256+b;
    let canonical=colors.get(key);
    if(canonical===undefined){canonical=palette.length;colors.set(key,canonical);palette.push([r,g,b]);}
    remap[old]=canonical;
   }
   pixels[j]=remap[old];
  }
  while(palette.length<256)palette.push([0,0,0]);
  gif.writeFrame(pixels,ANIMATION_WIDTH,ANIMATION_HEIGHT,{palette,repeat:0,delay:ANIMATION_DELAY,dispose:1,transparent:false,colorDepth:8});
  if(gif.bytesView().length>=ANIMATION_MAX)throw Error('Animation exceeds hosting size limit');
 }
 gif.finish();const bytes=gif.bytes();if(bytes.length>ANIMATION_MAX)throw Error('Animation exceeds hosting size limit');return bytes;
}

// V2 compact symmetric capture: 36 frames at 120ms, only 19 distinct poses.
// Fixed packet dimensions and palette are validated independently of legacy v1.
export const ANIMATION_V2_COUNT=36,ANIMATION_V2_UNIQUE=19,ANIMATION_V2_DELAY=120;
export const ANIMATION_V2_COLORS=96;
export const ANIMATION_V2_WIDTH=320,ANIMATION_V2_HEIGHT=334;
const V2_PIXELS=ANIMATION_V2_WIDTH*ANIMATION_V2_HEIGHT;
const V2_PALETTE=ANIMATION_V2_COLORS*3,V2_FRAME_BYTES=V2_PIXELS+V2_PALETTE;
export const ANIMATION_V2_BYTES=V2_FRAME_BYTES*ANIMATION_V2_UNIQUE;
export function animationTimeV2(i){if(!Number.isInteger(i)||i<0||i>=ANIMATION_V2_UNIQUE)throw Error('Invalid animation frame');return 1.6*(1-Math.cos(2*Math.PI*i/ANIMATION_V2_COUNT));}
export function encodeAnimationFrameV2(rgba,packet,index){
 if(!(rgba instanceof Uint8ClampedArray)||rgba.length!==V2_PIXELS*4||!(packet instanceof Uint8Array)||packet.length!==ANIMATION_V2_BYTES||!Number.isInteger(index)||index<0||index>=ANIMATION_V2_UNIQUE)throw Error('Invalid animation frame');
 const palette=quantize(rgba,ANIMATION_V2_COLORS,{format:'rgb565'}),indices=applyPalette(rgba,palette,'rgb565'),start=index*V2_FRAME_BYTES;
 if(!palette.length||palette.length>ANIMATION_V2_COLORS||indices.length!==V2_PIXELS)throw Error('Invalid palette');
 packet.fill(0,start,start+V2_PALETTE);palette.forEach((rgb,i)=>packet.set(rgb,start+i*3));packet.set(indices,start+V2_PALETTE);
}
export function canonicalizeAnimationV2(packet){
 if(!(packet instanceof Uint8Array)||packet.length!==ANIMATION_V2_BYTES)throw Error('Invalid compact animation packet');
 const gif=GIFEncoder({initialCapacity:ANIMATION_MAX});
 // Canonicalize each unique frame once. Reuse the mirrored indexed pixels.
 const frames=[];
 for(let i=0;i<ANIMATION_V2_UNIQUE;i++){
  const start=i*V2_FRAME_BYTES,colors=new Map(),palette=[],remap=new Int16Array(ANIMATION_V2_COLORS).fill(-1),pixels=new Uint8Array(V2_PIXELS);
  for(let j=0;j<V2_PIXELS;j++){
   const old=packet[start+V2_PALETTE+j];if(old>=ANIMATION_V2_COLORS)throw Error('Invalid compact animation palette index');
   if(remap[old]<0){const off=start+old*3,r=packet[off],g=packet[off+1],b=packet[off+2],key=r*65536+g*256+b;let current=colors.get(key);if(current===undefined){current=palette.length;colors.set(key,current);palette.push([r,g,b]);}remap[old]=current;}
   pixels[j]=remap[old];
  }
  while(palette.length<ANIMATION_V2_COLORS)palette.push([0,0,0]);frames.push({palette,pixels});
 }
 for(let i=0;i<ANIMATION_V2_COUNT;i++){const {palette,pixels}=frames[Math.min(i,ANIMATION_V2_COUNT-i)];gif.writeFrame(pixels,ANIMATION_V2_WIDTH,ANIMATION_V2_HEIGHT,{palette,repeat:0,delay:ANIMATION_V2_DELAY,dispose:1,transparent:false,colorDepth:7});if(gif.bytesView().length>=ANIMATION_MAX)throw Error('Animation exceeds hosting size limit');}
 gif.finish();const bytes=gif.bytes();if(bytes.length>ANIMATION_MAX)throw Error('Animation exceeds hosting size limit');return bytes;
}
// V3 keeps the exact bounded V2 dimensions and compact frame count, but
// reserves palette index 0 for binary alpha. Opaque pixels have indices 1..95.
export const ANIMATION_V3_BYTES=ANIMATION_V2_BYTES;
const V3_ALPHA_THRESHOLD=128;
export function encodeAnimationFrameV3(rgba,packet,index){
 if(!(rgba instanceof Uint8ClampedArray)||rgba.length!==V2_PIXELS*4||!(packet instanceof Uint8Array)||packet.length!==ANIMATION_V3_BYTES||!Number.isInteger(index)||index<0||index>=ANIMATION_V2_UNIQUE)throw Error('Invalid transparent animation frame');
 const opaque=new Uint8ClampedArray(rgba.length);let n=0;
 for(let p=0;p<rgba.length;p+=4){if(rgba[p+3]>=V3_ALPHA_THRESHOLD){opaque[n++]=rgba[p];opaque[n++]=rgba[p+1];opaque[n++]=rgba[p+2];opaque[n++]=255;}}
 const palette=n?quantize(opaque.subarray(0,n),ANIMATION_V2_COLORS-1,{format:'rgb565'}):[[0,0,0]],indices=applyPalette(rgba,palette,'rgb565'),start=index*V2_FRAME_BYTES;
 if(!palette.length||palette.length>=ANIMATION_V2_COLORS||indices.length!==V2_PIXELS)throw Error('Invalid transparent palette');
 packet.fill(0,start,start+V2_PALETTE);
 palette.forEach((rgb,i)=>packet.set(rgb,start+(i+1)*3));
 for(let p=0;p<V2_PIXELS;p++)packet[start+V2_PALETTE+p]=rgba[p*4+3]>=V3_ALPHA_THRESHOLD?indices[p]+1:0;
}
export function canonicalizeAnimationV3(packet){
 if(!(packet instanceof Uint8Array)||packet.length!==ANIMATION_V3_BYTES)throw Error('Invalid transparent animation packet');
 const gif=GIFEncoder({initialCapacity:ANIMATION_MAX}),frames=[];
 for(let i=0;i<ANIMATION_V2_UNIQUE;i++){
  const start=i*V2_FRAME_BYTES,colors=new Map(),palette=[[0,0,0]],remap=new Int16Array(ANIMATION_V2_COLORS).fill(-1),pixels=new Uint8Array(V2_PIXELS);
  remap[0]=0; // never merge an opaque black pixel with transparent index 0
  for(let j=0;j<V2_PIXELS;j++){
   const old=packet[start+V2_PALETTE+j];if(old>=ANIMATION_V2_COLORS)throw Error('Invalid transparent animation palette index');
   if(remap[old]<0){const off=start+old*3,r=packet[off],g=packet[off+1],b=packet[off+2],key=r*65536+g*256+b;let current=colors.get(key);if(current===undefined){current=palette.length;colors.set(key,current);palette.push([r,g,b]);}remap[old]=current;}
   pixels[j]=remap[old];
  }
  while(palette.length<ANIMATION_V2_COLORS)palette.push([0,0,0]);frames.push({palette,pixels});
 }
 for(let i=0;i<ANIMATION_V2_COUNT;i++){const {palette,pixels}=frames[Math.min(i,ANIMATION_V2_COUNT-i)];gif.writeFrame(pixels,ANIMATION_V2_WIDTH,ANIMATION_V2_HEIGHT,{palette,repeat:0,delay:ANIMATION_V2_DELAY,dispose:2,transparent:true,transparentIndex:0,colorDepth:7});if(gif.bytesView().length>=ANIMATION_MAX)throw Error('Animation exceeds hosting size limit');}
 gif.finish();const bytes=gif.bytes();if(bytes.length>ANIMATION_MAX)throw Error('Animation exceeds hosting size limit');return bytes;
}
// Same-origin module worker; bounded one outstanding request, no GPU or network.
// All validation/encoding remains identical in fallback and server.
if(typeof DedicatedWorkerGlobalScope!=='undefined'&&self instanceof DedicatedWorkerGlobalScope){
 let packet=new Uint8Array(ANIMATION_V2_BYTES),next=0,version=2;
 self.onmessage=({data})=>{try{if(data?.kind==='init'&&data.version===3&&next===0&&version===2){version=3;self.postMessage({kind:'init'});}else if(data?.kind==='frame'&&data.index===next){(version===3?encodeAnimationFrameV3:encodeAnimationFrameV2)(data.rgba,packet,next++);self.postMessage({kind:'frame',index:data.index});}else if(data?.kind==='finish'&&next===ANIMATION_V2_UNIQUE){const bytes=(version===3?canonicalizeAnimationV3:canonicalizeAnimationV2)(packet);self.postMessage({kind:'finish',packet,bytes},[packet.buffer,bytes.buffer]);}else throw Error('Invalid animation worker operation');}catch{self.postMessage({kind:'error'});}};
 self.postMessage({kind:'ready'});
}
export async function createAnimationEncoderV2(signal,version=2){
 if(![2,3].includes(version))throw Error('Unsupported animation encoder version');
 signal?.throwIfAborted();
 if(typeof Worker==='function'){
  let worker,request=null,closed=false;
  const close=()=>{if(closed)return;closed=true;worker?.terminate();signal?.removeEventListener('abort',abort);if(request){request.reject(signal?.reason||Error('Animation encoder closed'));request=null;}};
  const abort=()=>close();
  try{
   worker=new Worker(new URL(import.meta.url),{type:'module'});
   signal?.addEventListener('abort',abort,{once:true});
   worker.onerror=()=>close();worker.onmessageerror=()=>close();
   worker.onmessage=({data})=>{const awaited=request;if(!awaited)return;request=null;if(data?.kind==='error'||data?.kind!==awaited.kind){awaited.reject(Error('Animation encoder failed'));close();}else awaited.resolve(data);};
   let startup;try{await new Promise((resolve,reject)=>{request={kind:'ready',resolve,reject};startup=setTimeout(close,3000);});}finally{clearTimeout(startup);}
   function ask(data,transfer=[]){signal?.throwIfAborted();if(closed||request)throw Error('Animation encoder busy');return new Promise((resolve,reject)=>{request={kind:data.kind,resolve,reject};worker.postMessage(data,transfer);});}
   if(version===3)await ask({kind:'init',version:3});
   return {async encode(rgba,index){await ask({kind:'frame',rgba,index},[rgba.buffer]);},async finish(){const {packet,bytes}=await ask({kind:'finish'});return {packet,bytes};},close};
  }catch{close();signal?.throwIfAborted();}
 }
 const packet=new Uint8Array(ANIMATION_V2_BYTES);
 return {async encode(rgba,index){signal?.throwIfAborted();(version===3?encodeAnimationFrameV3:encodeAnimationFrameV2)(rgba,packet,index);},async finish(){signal?.throwIfAborted();return {packet,bytes:(version===3?canonicalizeAnimationV3:canonicalizeAnimationV2)(packet)};},close(){}};
}
