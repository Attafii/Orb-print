import {inflateSync,deflateSync} from 'node:zlib';
export const PNG_MAX=3*1024*1024;
const WIDTH=960,HEIGHT=1000,SIGNATURE=Buffer.from([137,80,78,71,13,10,26,10]);
const TABLE=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n&1)?(0xedb88320^(n>>>1)):(n>>>1);return n>>>0;});
export function pngCrc(bytes){let c=0xffffffff;for(const b of bytes)c=TABLE[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function chunk(type,data){const t=Buffer.from(type,'ascii'),out=Buffer.alloc(12+data.length);out.writeUInt32BE(data.length,0);t.copy(out,4);data.copy(out,8);out.writeUInt32BE(pngCrc(out.subarray(4,8+data.length)),8+data.length);return out;}
const fail=()=>{throw new Error('Invalid or unsupported PNG');};
function paeth(a,b,c){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;}
// Restricted, non-interlaced 8-bit RGB/RGBA subset; decode all pixels, never trust file names or MIME.
export function canonicalizePng(input){
 if(!Buffer.isBuffer(input)||input.length<57||input.length>PNG_MAX||!input.subarray(0,8).equals(SIGNATURE))fail();
 let pos=8,count=0,channels=0,seenIdat=false,idatEnded=false,ended=false;const idat=[];
 while(pos+12<=input.length){
  if(++count>256)fail();const len=input.readUInt32BE(pos),end=pos+12+len;if(len>PNG_MAX||end>input.length)fail();
  const type=input.toString('ascii',pos+4,pos+8);if(!/^[A-Za-z]{2}[A-Z][A-Za-z]$/.test(type)||[...input.subarray(pos+4,pos+8)].some(n=>n>127))fail();
  const payload=input.subarray(pos+8,pos+8+len);if(input.readUInt32BE(pos+8+len)!==pngCrc(input.subarray(pos+4,pos+8+len)))fail();
  if(count===1){if(type!=='IHDR'||len!==13||payload.readUInt32BE(0)!==WIDTH||payload.readUInt32BE(4)!==HEIGHT||payload[8]!==8||![2,6].includes(payload[9])||payload[10]!==0||payload[11]!==0||payload[12]!==0)fail();channels=payload[9]===2?3:4;}
  else if(type==='IDAT'){if(idatEnded||!channels)fail();seenIdat=true;idat.push(payload);}
  else if(type==='IEND'){if(len!==0||!seenIdat||end!==input.length)fail();ended=true;break;}
  else {if(seenIdat)idatEnded=true; // Other critical chunks, palette transparency, animation and color-management metadata are rejected or stripped.
   if(type==='IHDR'||type[0]===type[0].toUpperCase()||['tRNS','acTL','fcTL','fdAT'].includes(type))fail();}
  pos=end;
 }
 if(!ended||!channels)fail();
 const compressed=Buffer.concat(idat),stride=WIDTH*channels,expected=(stride+1)*HEIGHT;if(!compressed.length)fail();
 let inflated;try{const result=inflateSync(compressed,{maxOutputLength:expected,info:true,rejectGarbageAfterEnd:true});inflated=result.buffer;if(result.engine.bytesWritten!==compressed.length)fail();}catch{fail();}
 if(inflated.length!==expected)fail();
 const rgba=Buffer.alloc((WIDTH*4+1)*HEIGHT),prev=Buffer.alloc(stride),row=Buffer.alloc(stride);
 for(let y=0;y<HEIGHT;y++){
  const off=y*(stride+1),filter=inflated[off];if(filter>4)fail();
  for(let x=0;x<stride;x++){const a=x>=channels?row[x-channels]:0,b=prev[x],c=x>=channels?prev[x-channels]:0;const add=filter===0?0:filter===1?a:filter===2?b:filter===3?((a+b)>>1):paeth(a,b,c);row[x]=(inflated[off+1+x]+add)&255;}
  const out=y*(WIDTH*4+1);rgba[out]=1; // Deterministic Sub filter, canonical RGBA, no metadata.
  const previous=[0,0,0,0];for(let x=0;x<WIDTH;x++){for(let c=0;c<4;c++){const v=c===3&&channels===3?255:row[x*channels+c];rgba[out+1+x*4+c]=(v-previous[c])&255;previous[c]=v;}}
  row.copy(prev);
 }
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(WIDTH,0);ihdr.writeUInt32BE(HEIGHT,4);ihdr[8]=8;ihdr[9]=6;
 const canonical=Buffer.concat([SIGNATURE,chunk('IHDR',ihdr),chunk('IDAT',deflateSync(rgba,{level:6})),chunk('IEND',Buffer.alloc(0))]);
 if(canonical.length>PNG_MAX)fail();return canonical;
}
