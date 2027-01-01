import {deflateSync} from 'node:zlib';
import {pngCrc} from './png.mjs';
export const signature=Buffer.from([137,80,78,71,13,10,26,10]);
export function testChunk(type,data){const b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length,0);b.write(type,4,4,'ascii');data.copy(b,8);b.writeUInt32BE(pngCrc(b.subarray(4,8+data.length)),8+data.length);return b;}
export function testPng({channels=4,width=960,height=1000,tag='',filter=0,extra=0,concat=false,apng=false,value=20}={}){
 const h=Buffer.alloc(13);h.writeUInt32BE(width,0);h.writeUInt32BE(height,4);h[8]=8;h[9]=channels===4?6:2;
 const stride=width*channels,raw=Buffer.alloc((stride+1)*height+extra);
 for(let y=0;y<height;y++){const row=y*(stride+1);raw[row]=filter;for(let x=0;x<width;x++){const offset=row+1+x*channels;raw[offset]=value;raw[offset+1]=80;raw[offset+2]=220;if(channels===4)raw[offset+3]=255;}}
 let zip=deflateSync(raw);if(concat)zip=Buffer.concat([zip,deflateSync(Buffer.from([1]))]);
 return Buffer.concat([signature,testChunk('IHDR',h),...(tag?[testChunk('tEXt',Buffer.from(tag))]:[]),...(apng?[testChunk('acTL',Buffer.alloc(8))]:[]),testChunk('IDAT',zip),testChunk('IEND',Buffer.alloc(0))]);
}
