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
