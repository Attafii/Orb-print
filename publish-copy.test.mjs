import test from 'node:test';
import assert from 'node:assert/strict';
import {publishFailureMessage,verifyGlassPublisher} from './turnstile-client.mjs';
test('publish quota and temporary errors offer the correct local asset',()=>{
 for(const status of [429,503]){
  assert.match(publishFailureMessage('gif',status),/download your GIF\./);
  assert.match(publishFailureMessage('png',status),/download your PNG\./);
 }
 assert.match(publishFailureMessage('gif',403),/Verification expired/);
});
test('paused GIF and PNG show the matching fallback before loading verification',async()=>{
 const original=globalThis.fetch;
 try{
  globalThis.fetch=async()=>Response.json({enabled:true,animationEnabled:false,siteKey:'fixture'});
  await assert.rejects(verifyGlassPublisher(null,{signal:new AbortController().signal,kind:'gif'}),/download your GIF\./);
  globalThis.fetch=async()=>Response.json({enabled:false,siteKey:null});
  await assert.rejects(verifyGlassPublisher(null,{signal:new AbortController().signal}),/download your PNG\./);
 }finally{globalThis.fetch=original;}
});
