import {createHash} from 'node:crypto';

const SITEVERIFY='https://challenges.cloudflare.com/turnstile/v0/siteverify';
const MAX_AGE_MS=300_000, MAX_RESPONSE=8192;
export const PUBLISH_ACTION='glass_publish';
export const PUBLISH_TOKEN_HEADER='x-orbprint-turnstile';
export const TURNSTILE_ORIGIN='https://challenges.cloudflare.com';

export function challengeSettings(env,hostname,{allowTestKeys=false}={}){
 const siteKey=env.ORB_TURNSTILE_SITE_KEY,secretKey=env.ORB_TURNSTILE_SECRET_KEY;
 if(!/^[A-Za-z0-9_-]{16,128}$/.test(siteKey||'')||!/^[A-Za-z0-9_-]{24,256}$/.test(secretKey||''))throw Error('Public Glass needs a deployed Turnstile widget');
 if(!allowTestKeys&&[siteKey,secretKey].some(key=>/^[123]x0{8}/.test(key)))throw Error('Turnstile test keys cannot publish public artwork');
 return {siteKey,secretKey,hostname};
}
export function publishToken(headers){
 const token=headers[PUBLISH_TOKEN_HEADER];
 return typeof token==='string'&&token.length<=2048&&/^[\x21-\x2b\x2d-\x7e]+$/.test(token)?token:null;
}
async function boundedJson(response){
 if(!response.body)throw Error('Missing verification response');
 const reader=response.body.getReader();const chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_RESPONSE){await reader.cancel();throw Error('Verification response too large');}chunks.push(Buffer.from(value));}}
 finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export async function verifyPublishToken(token,challenge,{fetcher=globalThis.fetch,now=Date.now}={}){
 const response=await fetcher(SITEVERIFY,{
  method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(3500),
  headers:{Accept:'application/json'},
  body:new URLSearchParams({secret:challenge.secretKey,response:token})
 });
 if(!response.ok)throw Error('Verification service unavailable');
 const result=await boundedJson(response);
 if(!result||typeof result.success!=='boolean')throw Error('Invalid verification service response');
 if(result.success===false){
  if(Array.isArray(result['error-codes'])&&result['error-codes'].some(code=>['internal-error','missing-input-secret','invalid-input-secret','bad-request'].includes(code)))throw Error('Verification service unavailable');
  return null;
 }
 const timestamp=typeof result.challenge_ts==='string'?Date.parse(result.challenge_ts):NaN;
 const age=now()-timestamp;
 if(result.hostname!==challenge.hostname||result.action!==PUBLISH_ACTION||!Number.isFinite(age)||age < -5000||age>=MAX_AGE_MS)return null;
 return createHash('sha256').update(token).digest('hex');
}
