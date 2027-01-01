import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testPng} from './test-png.mjs';
import {DEMO,DEFAULT_ANSWERS} from './core.mjs';
import {glassSpec,isCurrentGlassCapture} from './glass.mjs';
import {canonicalizePng} from './png.mjs';
test('glass profile seed and style deterministic, identity and flow change the spec',()=>{
 const a=glassSpec(DEMO,DEFAULT_ANSWERS),b=glassSpec({...DEMO,id:DEMO.id+1},DEFAULT_ANSWERS);
 assert.deepEqual(a,glassSpec(DEMO,DEFAULT_ANSWERS));assert.notEqual(a.phase,b.phase);
 assert.notEqual(a.frequency,glassSpec(DEMO,{...DEFAULT_ANSWERS,flow:'charged'}).frequency);
 assert.notEqual(a.arch,glassSpec(DEMO,{...DEFAULT_ANSWERS,build:'systems'}).arch);
});
test('stale asynchronous capture cannot commit across a profile or renderer revision',async()=>{
 const old={},fresh={};let renderer=old,generation=1,blob;
 let resolve;const result=new Promise(r=>resolve=r);
 const task=(async()=>{const local=await result;if(isCurrentGlassCapture(1,old,generation,renderer))blob=local;})();
 renderer=fresh;generation=2;blob='new account';resolve('old account');await task;
 assert.equal(blob,'new account');assert.equal(isCurrentGlassCapture(2,fresh,generation,renderer),true);
 assert.equal(isCurrentGlassCapture(2,old,generation,renderer),false);
});
test('synthetic 960x1000 PNG validates; truncation, wrong dimensions and random content rejected',()=>{
 const b=testPng();assert.ok(canonicalizePng(b).length>57);assert.throws(()=>canonicalizePng(b.subarray(0,b.length-5)));const wrong=Buffer.from(b);wrong.writeUInt32BE(961,16);assert.throws(()=>canonicalizePng(wrong));assert.throws(()=>canonicalizePng(Buffer.alloc(300)));
});