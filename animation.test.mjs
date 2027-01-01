import test from 'node:test';
import assert from 'node:assert/strict';
import {ANIMATION_BYTES,ANIMATION_WIDTH,ANIMATION_HEIGHT,ANIMATION_COUNT,animationTime,canonicalizeAnimation,ANIMATION_V2_COUNT,ANIMATION_V2_UNIQUE,ANIMATION_V2_BYTES,ANIMATION_V2_WIDTH,ANIMATION_V2_HEIGHT,ANIMATION_V2_COLORS,ANIMATION_V2_DELAY,canonicalizeAnimationV2,animationTimeV2,ANIMATION_V3_BYTES,encodeAnimationFrameV3,canonicalizeAnimationV3} from './animation.mjs';
import {DEMO,DEFAULT_ANSWERS,orbRecipe,parseOrbRecipe,clickableEmbed,directEmbed,renderOrb,LOOP_STYLE} from './core.mjs';
test('identical indexed pixels canonicalize regardless of palette order or unused colors',()=>{
 const a=new Uint8Array(ANIMATION_BYTES),b=new Uint8Array(ANIMATION_BYTES),pixels=ANIMATION_WIDTH*ANIMATION_HEIGHT,step=pixels+768;
 for(let frame=0;frame<ANIMATION_COUNT;frame++){
  const off=frame*step;a.set([11,22,33,130,155,170],off);b.set([130,155,170,11,22,33,99,99,99],off);
  for(let j=0;j<pixels;j++){const bit=((j+frame)%7===0)?1:0;a[off+768+j]=bit;b[off+768+j]=1-bit;}
 }
 const first=canonicalizeAnimation(a),second=canonicalizeAnimation(b);assert.deepEqual(first,second);assert.equal(Buffer.from(first.slice(0,6)).toString(),'GIF89a');assert.throws(()=>canonicalizeAnimation(a.slice(1)));assert.throws(()=>animationTime(22));assert.ok(animationTime(1)<animationTime(11));assert.equal(animationTime(1).toFixed(10),animationTime(21).toFixed(10));
});
test('recipe restores exact canonical public snapshot and rejects malformed or cross-kind inputs',()=>{
 const base='https://orbprint.vercel.app',a={...DEFAULT_ANSWERS,flow:'charged'};
 const u=orbRecipe(base,DEMO,a,{preset:7}),glass=parseOrbRecipe(new URL(u).hash);
 assert.equal(glass.preset,7);assert.equal(glass.profile.login,DEMO.login);assert.deepEqual(glass.answers,a);assert.equal(glass.transparent,false);const transparent=orbRecipe(base,DEMO,a,{preset:7,transparent:true});assert.equal(parseOrbRecipe(new URL(transparent).hash).transparent,true);assert.equal(parseOrbRecipe(new URL(transparent).hash).preset,7);assert.throws(()=>parseOrbRecipe(new URL(orbRecipe(base,DEMO,a,{preset:7,transparent:true,animated:true})).hash));
 const loop=clickableEmbed(base,DEMO,a,true,'loop');assert.match(loop.image,/\/orb-loop-badge\//);assert.equal(parseOrbRecipe(new URL(loop.markdown.match(/href="([^"]+)"/)[1]).hash).animated,'loop');
 assert.match(loop.markdown,/<picture>/);assert.ok(loop.markdown.includes('<source media="(prefers-reduced-motion: no-preference)" srcset="'+loop.image+'">'));assert.ok(loop.markdown.includes('<img src="'+directEmbed(base,DEMO,a,true,false,true).image+'" alt="My Orbprint">'));assert.match(clickableEmbed(base,DEMO,a,true,true).markdown,/^<p align="center">\n  <a href=/);assert.throws(()=>parseOrbRecipe(new URL(u).hash.replace('glass=7.','glass=11.')));assert.throws(()=>parseOrbRecipe('#orb=bad'));assert.throws(()=>parseOrbRecipe('#loop='+directEmbed(base,DEMO,a).image.split('/').pop().slice(0,-4)));
 const ordinary=renderOrb(DEMO,undefined,true,a,{animated:true}),loopSvg=renderOrb(DEMO,undefined,true,a,{animated:true,loop:true});assert.match(ordinary,/repeatCount="1"/);assert.doesNotMatch(ordinary,/orb-loop/);assert.match(loopSvg,/repeatCount="indefinite"/);assert.ok(loopSvg.includes(LOOP_STYLE));
});

test('V2 compact mirrored packet is fixed-size, canonical and bounded; v1 remains unchanged',()=>{
 assert.equal(ANIMATION_BYTES,2986896);assert.equal(ANIMATION_V2_BYTES,2036192);assert.equal(ANIMATION_V2_COUNT,36);assert.equal(ANIMATION_V2_UNIQUE,19);assert.equal(ANIMATION_V2_DELAY,120);
 const p=new Uint8Array(ANIMATION_V2_BYTES),q=new Uint8Array(ANIMATION_V2_BYTES),pixels=ANIMATION_V2_WIDTH*ANIMATION_V2_HEIGHT,palette=ANIMATION_V2_COLORS*3,step=pixels+palette;
 for(let i=0;i<ANIMATION_V2_UNIQUE;i++){const pos=i*step;p.set([11,22,33,130,155,170],pos);q.set([130,155,170,11,22,33,99,99,99],pos);for(let j=0;j<pixels;j++){const bit=(j+i)%7===0?1:0;p[pos+palette+j]=bit;q[pos+palette+j]=1-bit;}}
 const bytes=canonicalizeAnimationV2(p);assert.deepEqual(bytes,canonicalizeAnimationV2(q));assert.equal(Buffer.from(bytes.slice(0,6)).toString(),'GIF89a');
 assert.throws(()=>canonicalizeAnimationV2(p.subarray(1)));assert.throws(()=>canonicalizeAnimationV2(new Uint8Array(ANIMATION_BYTES)));
 p[palette]=ANIMATION_V2_COLORS;assert.throws(()=>canonicalizeAnimationV2(p),/palette index/);assert.throws(()=>animationTimeV2(19));assert.ok(animationTimeV2(18)>animationTimeV2(17));
 const entropy=new Uint8Array(ANIMATION_V2_BYTES);let state=0x12345678;const rand=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return state>>>0;};
 for(let i=0;i<ANIMATION_V2_UNIQUE;i++){const offset=i*step;for(let j=0;j<palette;j++)entropy[offset+j]=rand()&255;for(let j=palette;j<step;j++)entropy[offset+j]=rand()%ANIMATION_V2_COLORS;}
 assert.throws(()=>canonicalizeAnimationV2(entropy),/size limit/);
});

test('V3 reserves true binary alpha, normalizes hidden colors, separates opaque black and caps output',()=>{
 assert.equal(ANIMATION_V3_BYTES,2036192);
 const pixels=ANIMATION_V2_WIDTH*ANIMATION_V2_HEIGHT,palette=ANIMATION_V2_COLORS*3,step=pixels+palette,rgba=new Uint8ClampedArray(pixels*4);
 // Transparent RGB may be arbitrary, alpha 127 is transparent; alpha 128 is opaque.
 rgba.set([200,20,40,0,220,80,40,127,0,0,0,128,240,240,240,255]);
 const a=new Uint8Array(ANIMATION_V3_BYTES),b=new Uint8Array(ANIMATION_V3_BYTES);
 encodeAnimationFrameV3(rgba,a,0);rgba.set([1,2,3,0,30,40,50,127]);encodeAnimationFrameV3(rgba,b,0);
 assert.deepEqual(a,b);assert.equal(a[palette],0);assert.equal(a[palette+1],0);assert.ok(a[palette+2]>0);assert.ok(a[palette+3]>0);assert.equal(a[palette+4],0);
 assert.deepEqual([...a.slice(0,3)],[0,0,0]);for(let i=1;i<ANIMATION_V2_UNIQUE;i++){a.copyWithin(i*step,0,step);b.copyWithin(i*step,0,step);}
 // Palette[0] color is never data-bearing; opaque black is a distinct index.
 for(let i=0;i<ANIMATION_V2_UNIQUE;i++){b[i*step]=255;b[i*step+1]=100;b[i*step+2]=15;}
 const first=canonicalizeAnimationV3(a);assert.deepEqual(first,canonicalizeAnimationV3(b));assert.equal(Buffer.from(first.slice(0,6)).toString(),'GIF89a');assert.notDeepEqual(first,canonicalizeAnimationV2(a));
 assert.throws(()=>canonicalizeAnimationV3(a.subarray(1)));a[palette]=ANIMATION_V2_COLORS;assert.throws(()=>canonicalizeAnimationV3(a),/palette index/);
 const entropy=new Uint8Array(ANIMATION_V3_BYTES);let state=0x9f321234;const rand=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return state>>>0;};
 for(let i=0;i<ANIMATION_V2_UNIQUE;i++){const offset=i*step;for(let j=0;j<palette;j++)entropy[offset+j]=rand()&255;for(let j=palette;j<step;j++)entropy[offset+j]=rand()%ANIMATION_V2_COLORS;}
 assert.throws(()=>canonicalizeAnimationV3(entropy),/size limit/);
});
