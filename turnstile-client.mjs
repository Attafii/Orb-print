const PROVIDER_URL='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const ACTION='glass_publish';
let providerLoad;

function loadProvider(){
 if(globalThis.turnstile?.render&&globalThis.turnstile?.execute)return Promise.resolve(globalThis.turnstile);
 if(providerLoad)return providerLoad;
 providerLoad=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  const failed=()=>{clearTimeout(timer);script.remove();reject(Error('Verification could not load. Please try again.'));};
  const timer=setTimeout(failed,12000);
  script.src=PROVIDER_URL;script.async=true;
  script.onload=()=>{if(!globalThis.turnstile?.execute){failed();return;}clearTimeout(timer);resolve(globalThis.turnstile);};
  script.onerror=failed;
  document.head.append(script);
 }).catch(err=>{providerLoad=null;throw err;});
 return providerLoad;
}
function abortError(){return new DOMException('Verification canceled','AbortError');}
function withAbort(promise,signal){
 if(signal.aborted)return Promise.reject(abortError());
 return new Promise((resolve,reject)=>{
  const canceled=()=>reject(abortError());
  signal.addEventListener('abort',canceled,{once:true});
  promise.then(resolve,reject).finally(()=>signal.removeEventListener('abort',canceled));
 });
}
export function publishFailureMessage(kind,status){
 const format=kind==='gif'?'GIF':'PNG';
 if(status===403)return 'Verification expired or was already used. Please try again.';
 if(status===429)return 'The publishing limit was reached. Try again later or download your '+format+'.';
 if(status===410)return 'This image cannot be hosted.';
 if(status===503)return 'Publishing is temporarily unavailable. Try again later or download your '+format+'.';
 return 'Could not publish this image. Please try again.';
}
export async function verifyGlassPublisher(container,{signal,kind='png'}){
 const format=kind==='gif'?'GIF':'PNG';
 const requestSignal=AbortSignal.any([signal,AbortSignal.timeout(8000)]);
 const response=await fetch('/publish-config',{cache:'no-store',credentials:'same-origin',signal:requestSignal});
 if(!response.ok)throw Error('Publishing is temporarily unavailable.');
 const settings=await response.json();
 if(!settings.enabled||kind==='gif'&&settings.animationEnabled!==true||typeof settings.siteKey!=='string')throw Error('Publishing is paused. You can still download your '+format+'.');
 const provider=await withAbort(loadProvider(),signal);
 if(signal.aborted)throw abortError();
 return new Promise((resolve,reject)=>{
  let widget=null,settled=false;
  const finish=(callback,value)=>{
   if(settled)return;settled=true;clearTimeout(timer);signal.removeEventListener('abort',canceled);
   if(widget!==null){try{provider.remove(widget);}catch{/* Cleanup is best-effort. */}}
   container.replaceChildren();callback(value);
  };
  const canceled=()=>finish(reject,abortError());
  const failed=message=>finish(reject,Error(message));
  const timer=setTimeout(()=>failed('Verification timed out. Please try again.'),120000);
  signal.addEventListener('abort',canceled,{once:true});
  try{
   widget=provider.render(container,{
    sitekey:settings.siteKey,action:ACTION,execution:'execute',appearance:'interaction-only',
    theme:'auto',retry:'never','refresh-expired':'manual','response-field':false,
    callback(token){if(typeof token!=='string'||!token||token.length>2048){failed('Verification did not pass. Please try again.');return;}finish(resolve,token);},
    'expired-callback':()=>failed('Verification expired. Please try again.'),
    'timeout-callback':()=>failed('Verification timed out. Please try again.'),
    'error-callback':()=>{failed('Verification could not finish. Please try again.');return true;},
    'unsupported-callback':()=>failed('This browser cannot verify. You can still download your '+format+'.')
   });
   if(settled){try{provider.remove(widget);}catch{}return;}
   provider.execute(widget);
  }catch{failed('Verification could not start. Please try again.');}
 });
}

const GIF_UPLOAD_DEADLINE=60000;
const GIF_MAX=3145728;
export async function gifContentIdentity(blob){
 if(!(blob instanceof Blob)||blob.type!=='image/gif'||blob.size<57||blob.size>GIF_MAX)throw Error('Create a valid GIF before publishing.');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
 return {path:'/glass/'+digest+'.gif',etag:'"'+digest+'"',size:blob.size};
}
function validGifIdentity(identity){
 return identity&&/^\/glass\/[a-f0-9]{64}\.gif$/.test(identity.path)&&identity.etag==='"'+identity.path.slice(7,-4)+'"'&&Number.isSafeInteger(identity.size)&&identity.size>=57&&identity.size<=GIF_MAX;
}
function pause(ms,signal){
 if(!ms)return Promise.resolve();
 return new Promise((resolve,reject)=>{
  const stop=()=>{clearTimeout(timer);signal.removeEventListener('abort',stop);reject(abortError());};
  const timer=setTimeout(()=>{signal.removeEventListener('abort',stop);resolve();},ms);
  if(signal.aborted)stop();else signal.addEventListener('abort',stop,{once:true});
 });
}
// Probe only the exact locally computed public URL. No upload, token or bypass.
export async function confirmHostedGif(identity,{signal,fetcher=globalThis.fetch,delays=[0,1200,3000]}={}){
 if(!validGifIdentity(identity))throw Error('Invalid local GIF identity.');
 let allAbsent=true;
 for(const delay of delays){
  signal.throwIfAborted();await pause(delay,signal);signal.throwIfAborted();
  try{
   const response=await fetcher(identity.path,{method:'HEAD',cache:'no-store',credentials:'same-origin',redirect:'error',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.any([signal,AbortSignal.timeout(5000)])});
   if(response.status===200){
    const matches=response.headers.get('content-type')==='image/gif'&&response.headers.get('etag')===identity.etag&&response.headers.get('content-length')===String(identity.size);
    return matches?'found':'unknown';
   }
   if(response.status>=400&&response.status<500&&response.status!==404)return 'unknown';
   if(response.status!==404)allAbsent=false;
  }catch{signal.throwIfAborted();allAbsent=false;}
 }
 return allAbsent?'absent':'unknown';
}
export async function publishGifPacket(packet,identity,token,{signal,fetcher=globalThis.fetch,onConfirming=()=>{},timeoutMs=GIF_UPLOAD_DEADLINE,delays,version=1}={}){
 if(!validGifIdentity(identity)||![1,2,3].includes(version))throw Error('Invalid local GIF identity.');
 let response,ambiguous=false;
 try{
  response=await fetcher(version===3?'/glass-animation-v3':version===2?'/glass-animation-v2':'/glass-animation',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Orbprint-Turnstile':token},body:packet,credentials:'same-origin',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(timeoutMs)])});
 }catch{signal.throwIfAborted();ambiguous=true;}
 if(response&&!ambiguous){
  if(response.status>=400&&response.status<500){
   const error=Error(publishFailureMessage('gif',response.status));error.definite=true;throw error;
  }
  if(response.status===200||response.status===201){
   try{const data=await response.json();if(data?.path===identity.path)return identity.path;}catch{signal.throwIfAborted();}
  }
 }
 signal.throwIfAborted();onConfirming();
 const result=await confirmHostedGif(identity,{signal,fetcher,delays});
 if(result==='found')return identity.path;
 const error=Error('Publishing could not be confirmed. Check the hosted link again or download your GIF.');
 error.ambiguous=true;error.absent=result==='absent';throw error;
}
