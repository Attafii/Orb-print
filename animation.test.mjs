import test from 'node:test';
import assert from 'node:assert/strict';
import {ANIMATION_BYTES,ANIMATION_WIDTH,ANIMATION_HEIGHT,ANIMATION_COUNT,animationTime,canonicalizeAnimation} from './animation.mjs';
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
 assert.equal(glass.preset,7);assert.equal(glass.profile.login,DEMO.login);assert.deepEqual(glass.answers,a);
 const loop=clickableEmbed(base,DEMO,a,true,'loop');assert.match(loop.image,/\/orb-loop-badge\//);assert.equal(parseOrbRecipe(new URL(loop.markdown.match(/href="([^"]+)"/)[1]).hash).animated,'loop');
 assert.match(loop.markdown,/<picture>/);assert.ok(loop.markdown.includes('<source media="(prefers-reduced-motion: no-preference)" srcset="'+loop.image+'">'));assert.ok(loop.markdown.includes('<img src="'+directEmbed(base,DEMO,a,true,false,true).image+'" alt="My Orbprint">'));assert.match(clickableEmbed(base,DEMO,a,true,true).markdown,/^\[!\[/);assert.throws(()=>parseOrbRecipe(new URL(u).hash.replace('glass=7.','glass=11.')));assert.throws(()=>parseOrbRecipe('#orb=bad'));assert.throws(()=>parseOrbRecipe('#loop='+directEmbed(base,DEMO,a).image.split('/').pop().slice(0,-4)));
 const ordinary=renderOrb(DEMO,undefined,true,a,{animated:true}),loopSvg=renderOrb(DEMO,undefined,true,a,{animated:true,loop:true});assert.match(ordinary,/repeatCount="1"/);assert.doesNotMatch(ordinary,/orb-loop/);assert.match(loopSvg,/repeatCount="indefinite"/);assert.ok(loopSvg.includes(LOOP_STYLE));
});
