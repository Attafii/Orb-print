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
