import {createProductionHandler,productionConfig} from '../server.mjs';
import {connectNeon} from '../storage.mjs';
import {isIP} from 'node:net';
let initialized;
function platformIp(request){
 if(process.env.VERCEL!=='1'||process.env.ORB_VERCEL_TRUST!=='true')return null;
 const value=request.headers.get('x-vercel-forwarded-for');return value&&isIP(value)&&!value.includes(',')?value:null;
}
export function requestAdapter(request,ip){
 const url=new URL(request.url),headers=Object.fromEntries(request.headers.entries());headers.host=url.host;
 let reader=null,cancelled=false;return {method:request.method,url:url.pathname+url.search,headers,socket:{remoteAddress:ip},destroy(){cancelled=true;reader?.cancel().catch(()=>{});},async *[Symbol.asyncIterator](){if(!request.body)return;reader=request.body.getReader();try{while(!cancelled){const {done,value}=await reader.read();if(done)break;yield Buffer.from(value);}}finally{reader.releaseLock();reader=null;}}};
}
export async function webResponse(request,handler,ip){
 const req=requestAdapter(request,ip);let status=503,headers={'Cache-Control':'no-store'},body=null,completed=false;
 const res={destroyed:false,writeHead(s,h){status=s;headers=h;},end(value){completed=true;body=value??null;}};
 await handler(req,res);if(!completed)return new Response('Request incomplete',{status:400,headers:{'Cache-Control':'no-store'}});
 const h=new Headers(headers);h.delete('connection');return new Response(request.method==='HEAD'||[204,304].includes(status)?null:body,{status,headers:h});
}
export default {async fetch(request){
 try{const ip=platformIp(request);if(!ip)return new Response('Verified platform connection required',{status:503,headers:{'Cache-Control':'no-store'}});
  initialized??=(async()=>{const config=productionConfig();return createProductionHandler(config,{storage:config.visualOnly?null:await connectNeon(process.env)});})();
  const handler=await initialized;return await webResponse(request,handler,ip);
 }catch{initialized=undefined;return new Response('Preview configuration unavailable',{status:503,headers:{'Cache-Control':'no-store','Retry-After':'60'}});}
}};
