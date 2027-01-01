import {makeOrbToken as legacyToken,parseOrbToken as legacyParse,renderOrb as legacyRender} from './legacy-v3.mjs';
import {createProductionHandler,productionConfig} from './production-server.mjs';
const serve=createProductionHandler(productionConfig({ORB_PUBLIC_ORIGIN:'https://orb.example',ORB_PROTECTED_PREVIEW:'false'},false),{storage:{reserveRead:async()=>({result:'reserved'})}});
import test from 'node:test';
import assert from 'node:assert/strict';
import {DEMO,validLogin,normalizeProfile,languageMix,renderOrb,makeEmbed,readmeImageEmbed,clickableEmbed,orbRecipe,fetchProfile,orbParameters,parseGitHubProfile,normalizedAnswers,DEFAULT_ANSWERS,QUESTIONS,makeOrbToken,parseOrbToken,directEmbed,namespaceSvg,identityBits,identityCode,accountVariation,canonicalIdentity} from './core.mjs';
const user={id:42,login:'test-person',name:'Test',bio:'A bio',followers:5,public_repos:7};
const response=(body,status=200)=>({status,ok:status>=200&&status<300,json:async()=>body});
test('validates GitHub usernames and rejects URL delimiters',()=>{
  for(const v of ['Attafii','a-b','0'])assert.equal(validLogin(v),true);
  for(const v of ['','@octocat','a--b','a/abc','9?x','-a','a-','a'.repeat(40)])assert.equal(validLogin(v),false);
});
test('normalizes public repo sample and skips archived/forked entries',()=>{
  const p=normalizeProfile(user,[{name:'lab',language:'Rust',stargazers_count:3},{name:'foo',archived:true},{name:'bar',fork:true},{name:'bad/name'}]);
  assert.deepEqual(p.repos,[{name:'lab',language:'Rust',description:'',stars:3}]);assert.equal(p.publicRepos,7);
});
test('language mix counts primary language only',()=>assert.deepEqual(languageMix(DEMO.repos),[['TypeScript',2],['JavaScript',1],['Python',1],['Rust',1]]));
test('render is deterministic and changes per id and swatch',()=>{
  const first=renderOrb(DEMO,undefined,true);assert.equal(first,renderOrb(DEMO,undefined,true));assert.notEqual(first,renderOrb({...DEMO,id:429},undefined,true));
  assert.notEqual(renderOrb(DEMO,0,true),renderOrb(DEMO,1,true));assert.equal(orbParameters(DEMO,0).id,orbParameters(DEMO,2).id);
});
test('sparse profiles render safely and markup attributes are escaped',()=>{
  const image=renderOrb({...DEMO,login:'x" onload="<script>',repos:[]},undefined,true);
  assert.match(image,/&quot;/);assert.doesNotMatch(image,/<script|onload="/);assert.match(image,/<svg/);
});
test('README uses a valid relative filename and rejects invalid login',()=>{
  assert.equal(makeEmbed('test-person'),'<p align="center">\n  <img src="./test-person-orb.png" alt="Developer orbit for @test-person">\n</p>');assert.equal(makeEmbed('test-person',true),'<p align="center">\n  <img src="./test-person-orb-transparent.png" alt="Developer orbit for @test-person">\n</p>');assert.throws(()=>makeEmbed('../bad'));
});
test('GitHub requests use fixed paths and only explicit public endpoints',async ()=>{
  const paths=[];const p=await fetchProfile('test-person',{fetcher:async url=>{paths.push(url);return response(paths.length===1?user:[]);}});
  assert.equal(p.login,'test-person');assert.equal(paths.length,2);assert.equal(paths[0],'https://api.github.com/users/test-person');
  assert.equal(paths[1],'https://api.github.com/users/test-person/repos?type=owner&sort=pushed&direction=desc&per_page=30');
});
test('GitHub API error states are distinct from no public sample',async ()=>{
  await assert.rejects(fetchProfile('ok',{fetcher:async()=>response({},404)}),/not found/);
  await assert.rejects(fetchProfile('ok',{fetcher:async()=>response({},429)}),/limiting/);
  await assert.rejects(fetchProfile('x/y',{fetcher:async()=>assert.fail('must not fetch')}),/valid/);
});

test('long GitHub usernames shrink to remain inside the 400px label area',()=>{
  const short=renderOrb({...DEMO,login:'Attafii'},undefined,true);
  const long=renderOrb({...DEMO,login:'W'.repeat(39)},undefined,true);
  assert.match(short,/font-size="20" font-weight="600">@Attafii/);
  const match=long.match(/font-size="(\d+)" font-weight="600">@W{39}/);
  assert.ok(match);assert.ok(Number(match[1])*40<=400);
});
test('public profile URL parser rejects arbitrary hosts and paths',()=>{
 for(const value of ['Attafii','@Attafii','github.com/Attafii','https://github.com/Attafii/'])assert.equal(parseGitHubProfile(value),'attafii');
 for(const value of ['http://github.com/Attafii','https://github.com.evil.test/A','github.com/A/repo','https://github.com/A?x=1','https://a@github.com/A','https://github.com:444/A','github.com/%41','a.b'])assert.throws(()=>parseGitHubProfile(value));
});
test('twenty-six families and preference choices yield different deterministic geometry',()=>{
 const outputs=QUESTIONS[0].choices.map(([build])=>renderOrb(DEMO,undefined,true,{...DEFAULT_ANSWERS,build}));
 assert.equal(new Set(outputs).size,26);
 for(const output of outputs){assert.match(output,/<svg/);assert.doesNotMatch(output,/NaN|undefined/);}
 assert.notEqual(renderOrb(DEMO,undefined,true,{...DEFAULT_ANSWERS,flow:'quiet'}),renderOrb(DEMO,undefined,true,{...DEFAULT_ANSWERS,flow:'charged'}));
 assert.deepEqual(normalizedAnswers({build:'bad'}),DEFAULT_ANSWERS);
 assert.equal(outputs[0],renderOrb(DEMO,undefined,true,DEFAULT_ANSWERS));
});
test('snapshot token is deterministic, bounded, and reproduces the original image',()=>{
 const choices={...DEFAULT_ANSWERS,build:'eclipse',atmosphere:'4'},token=makeOrbToken(DEMO,choices,true);
 const data=parseOrbToken(token);assert.equal(token,makeOrbToken(DEMO,choices,true));
 assert.equal(renderOrb(DEMO,undefined,false,choices),renderOrb(data.profile,undefined,false,data.answers));
 assert.throws(()=>parseOrbToken('a'.repeat(4097)));
 assert.throws(()=>parseOrbToken('%%%'));
 const injection=Buffer.from(JSON.stringify([2,42,'evil"><script>',false,[],DEFAULT_ANSWERS,false])).toString('base64url');assert.throws(()=>parseOrbToken(injection));
 const bad=Buffer.from(JSON.stringify([2,42,'Test',false,[],{...DEFAULT_ANSWERS,build:'<script>'},false])).toString('base64url');assert.throws(()=>parseOrbToken(bad));
 const embed=directEmbed('http://127.0.0.1:4329',DEMO,choices,true);
 assert.equal(embed.image,'http://127.0.0.1:4329/orb/'+token+'.svg');
 assert.equal(embed.markdown,'<p align="center">\n  <img src="'+embed.image+'" alt="My Orbprint">\n</p>');
});
test('static image endpoint serves SVG with safe headers and rejects invalid requests',async()=>{
 const target=directEmbed('http://127.0.0.1:4329',DEMO,DEFAULT_ANSWERS,false).image;
 const path=new URL(target).pathname;
 async function invoke(url,method='GET'){let result={};await serve({url,method,headers:{host:"orb.example"},socket:{remoteAddress:'192.0.2.1'}},{writeHead(status,headers){result.status=status;result.headers=headers;},end(body){result.body=body;}});return result;}
 const r=await invoke(path);assert.equal(r.status,200);assert.match(r.headers['Content-Type'],/^image\/svg\+xml/);assert.match(r.headers['Content-Security-Policy'],/sandbox/);
 assert.match(r.body,/<svg/);assert.equal(r.body,(await invoke(path)).body);assert.equal((await invoke(path,'HEAD')).body,undefined);
 assert.equal((await invoke('/orb/bad.svg')).status,400);assert.equal((await invoke('/orb/'+'a'.repeat(4097)+'.svg')).status,400);assert.equal((await invoke(path,'POST')).status,405);
});

test('inline orb namespaces keep multiple SVG paints and clips independent',()=>{
 const a=namespaceSvg(renderOrb(DEMO,undefined,true,DEFAULT_ANSWERS),'hero-orb');
 const b=namespaceSvg(renderOrb(DEMO,undefined,true,{...DEFAULT_ANSWERS,atmosphere:'4'}),'sample-1');
 const ids=x=>[...x.matchAll(/id="([^"]+)"/g)].map(v=>v[1]);
 for(const id of ids(a))assert.ok(!ids(b).includes(id));
 for(const svg of [a,b])for(const m of svg.matchAll(/url\(#([^)]+)\)/g))assert.ok(ids(svg).includes(m[1]));
 assert.throws(()=>namespaceSvg(a,'bad"><script>'));
});

test('v4 motion is explicit, bounded and script-free',async()=>{
 const old=makeOrbToken(DEMO,DEFAULT_ANSWERS,false,false);
 const next=makeOrbToken(DEMO,DEFAULT_ANSWERS,false,true);
 assert.equal(parseOrbToken(old).animated,false);assert.equal(parseOrbToken(next).animated,true);
 assert.notEqual(old,next);
 const staticSvg=renderOrb(DEMO,undefined,true,DEFAULT_ANSWERS);
 const moving=renderOrb(DEMO,undefined,true,DEFAULT_ANSWERS,{animated:true});
 assert.doesNotMatch(staticSvg,/animateTransform|orb-surface/);
 assert.match(moving,/dur="4s" repeatCount="1" fill="remove"/);
 assert.equal([...moving.matchAll(/<animateTransform /g)].length,1);
 assert.doesNotMatch(moving,/<script|<foreignObject|https?:\/\/(?!www.w3.org\/2000\/svg)|repeatCount="indefinite"/);
 assert.match(renderOrb(DEMO,undefined,true,DEFAULT_ANSWERS,{interactive:true}),/class="orb-surface"/);
 assert.doesNotMatch(renderOrb(DEMO,undefined,true,DEFAULT_ANSWERS,{interactive:true}),/animateTransform/);
 const embed=directEmbed('http://127.0.0.1:4334',DEMO,DEFAULT_ANSWERS,false,true);
 const path=new URL(embed.image).pathname;let response={};
 await serve({url:path,method:'GET',headers:{host:'orb.example'},socket:{remoteAddress:'192.0.2.1'}},{writeHead(status,headers){response.status=status;response.headers=headers;},end(body){response.body=body;}});
 assert.equal(response.status,200);assert.match(response.body,/<animateTransform /);assert.match(response.headers['Content-Security-Policy'],/sandbox/);
});

test('canonical positive uint64 ID strictly rejects precision loss and malformed identities',()=>{
 for(const id of [1,2,4294967297,Number.MAX_SAFE_INTEGER,'9007199254740992','18446744073709551615'])assert.match(canonicalIdentity(id),/^[1-9]\d*$/);
 for(const id of [0,-1,1.2,Number.MAX_SAFE_INTEGER+1,'01','1e3','18446744073709551616','-1','0','',null])assert.throws(()=>canonicalIdentity(id));
 const p=normalizeProfile({...user,id:'18446744073709551615'},[]);assert.equal(p.id,'18446744073709551615');
 assert.throws(()=>normalizeProfile({...user,id:Number.MAX_SAFE_INTEGER+1},[]));
});
test('64-bit reversible identity bits, code and seed are distinct over 10,000 public IDs',()=>{
 const codes=new Set(),bits=new Set(),seeds=new Set();
 const ids=[1n,2n,4294967297n,9007199254740991n,9007199254740992n,18446744073709551615n];
 for(let i=0;i<9994;i++)ids.push(123456789n+BigInt(i)*1000000007n);
 for(const id of ids){const profile={...DEMO,id:id.toString(),demo:false};const b=identityBits(profile),code=identityCode(profile),v=accountVariation(profile);assert.equal(BigInt('0b'+b),id);assert.equal(b.length,64);codes.add(code);bits.add(b);seeds.add(v.seed);}
 assert.equal(codes.size,ids.length);assert.equal(bits.size,ids.length);assert.equal(seeds.size,ids.length);
 assert.notEqual(identityCode({...DEMO,demo:false}),identityCode(DEMO));assert.notEqual(accountVariation({...DEMO,demo:false}).seed,accountVariation(DEMO).seed);
});
test('128 generated accounts differ with identical name and choices; rename preserves art geometry',()=>{
 const seen=new Set();
 for(let i=1;i<=128;i++){const profile={...DEMO,id:String(9007199254740000n+BigInt(i)*7777n),demo:false,login:'sample'};const svg=renderOrb(profile,undefined,false,DEFAULT_ANSWERS);assert.doesNotMatch(svg,/undefined|NaN|Infinity/);seen.add(svg);}
 assert.equal(seen.size,128);
 const p={...DEMO,id:'18446744073709551615',demo:false,login:'before'};
 const strip=svg=>svg.replace(/aria-label="Generated developer orb for [^"]+"/,'aria-label="orb"');
 assert.equal(strip(renderOrb(p,undefined,false,DEFAULT_ANSWERS)),strip(renderOrb({...p,login:'after'},undefined,false,DEFAULT_ANSWERS)));
 assert.equal(identityCode(p),identityCode({...p,login:'after'}));
});
test('legacy v2/v3 endpoint output remains exactly the frozen renderer bytes',async()=>{
 for(const transparent of [false,true])for(const animated of [false,true]){
 const token=legacyToken(DEMO,DEFAULT_ANSWERS,transparent,animated);
 const l=legacyParse(token),expected=legacyRender(l.profile,undefined,!l.transparent,l.answers,{animated:l.animated});
 let out={};await serve({url:'/orb/'+token+'.svg',method:'GET',headers:{host:'orb.example'},socket:{remoteAddress:'192.0.2.1'}},{writeHead(status){out.status=status;},end(body){out.body=body;}});
 assert.equal(out.status,200);assert.equal(out.body,expected);
 }
 const p={...DEMO,id:'18446744073709551615'},token=makeOrbToken(p,DEFAULT_ANSWERS,false,true);
 const parsed=parseOrbToken(token);assert.equal(parsed.version,4);assert.equal(parsed.profile.id,p.id);assert.equal(parsed.animated,true);
 assert.throws(()=>parseOrbToken(Buffer.from(JSON.stringify([4,9007199254740992,'Test',false,[],DEFAULT_ANSWERS,false,true])).toString('base64url')));
});
test('new families provide structural landmarks independent of their identity label',()=>{
 const paths={prism:'facets',aurora:'curtains',helix:'ladders',comet:'streaks',fractal:'branches',nebula:'dust',pulse:'rings',mosaic:'tiles'};
 const forms=Object.keys(paths).map(build=>renderOrb(DEMO,undefined,false,{...DEFAULT_ANSWERS,build}));
 assert.equal(new Set(forms).size,8);
 assert.ok(forms.every(s=>s.includes('id="mist"')&&s.includes('id="rim"')&&s.includes('id="lens"')));
 assert.ok(forms.some(s=>s.includes('stroke-opacity="0.48"')||s.includes('stroke-opacity=".48"')));
});

test('README embeds carry only artwork and existing recipe, badge paths use the same tokens',()=>{
 const origin='https://orbprint.vercel.app',a=DEFAULT_ANSWERS,image=origin+'/glass/'+'a'.repeat(64)+'.png',recipe=orbRecipe(origin,DEMO,a,{preset:2});
 const center=(s)=>'<p align="center">\n  '+s+'\n</p>',element=(src)=>'<img src="'+src+'" alt="My Orbprint">',linked=(src,href)=>'<a href="'+href+'">'+element(src)+'</a>';
 assert.equal(readmeImageEmbed(image),center(element(image)));assert.equal(readmeImageEmbed(image,recipe),center(linked(image,recipe)));
 const gif=image.replace('.png','.gif');assert.equal(readmeImageEmbed(gif,recipe),center(linked(gif,recipe)));assert.equal(readmeImageEmbed('orbprint.gif',recipe),center(linked('orbprint.gif',recipe)));
 for(const motion of [false,true,'loop']){
  const e=clickableEmbed(origin,DEMO,a,true,motion),link=orbRecipe(origin,DEMO,a,{transparent:true,animated:motion});
  const old=directEmbed(origin,DEMO,a,true,Boolean(motion)).image;
  assert.equal(e.image,old.replace('/orb/',motion==='loop'?'/orb-loop-badge/':'/orb-badge/'));
  assert.doesNotMatch(e.markdown,/<sub>|Made with Orbprint/i);
  if(motion==='loop'){const still=directEmbed(origin,DEMO,a,true,false,true).image;assert.equal(e.markdown,center('<a href="'+link+'">\n    <picture>\n      <source media="(prefers-reduced-motion: no-preference)" srcset="'+e.image+'">\n      <img src="'+still+'" alt="My Orbprint">\n    </picture>\n  </a>'));}
  else assert.equal(e.markdown,center(linked(e.image,link)));
 }
});
test('new badge artwork is opt-in and noninteractive, preserves transparent geometry and immutable legacy route',async()=>{
 const origin='https://orb.example',a=DEFAULT_ANSWERS;
 const hash=(await import('node:crypto')).createHash;
 for(const transparent of [false,true]){
  const token=makeOrbToken(DEMO,a,transparent,false),old=renderOrb(DEMO,undefined,!transparent,a),branded=renderOrb(DEMO,undefined,!transparent,a,{badge:true});
  assert.doesNotMatch(old,/Made with Orbprint/);assert.equal((branded.match(/Made with Orbprint/g)||[]).length,1);
  assert.match(branded,new RegExp('viewBox="0 0 480 '+(transparent?496:500)+'" width="480" height="'+(transparent?496:500)+'"'));
  assert.match(branded,/data-orbprint-badge="1"/);assert.doesNotMatch(branded,/<a[ >]|<script|href=/);
  if(transparent){assert.match(branded,/<clipPath id="badge-art-clip"><rect width="480" height="460"\/>/);assert.match(namespaceSvg(branded,'preview'),/id="preview-badge-art-clip"/);assert.doesNotMatch(branded,/<rect width="480" height="500" rx=/);}
  else{assert.match(branded,/y="439" text-anchor/);assert.match(branded,/y="457" text-anchor/);}
  const invoke=async(url,method='GET',etag)=>{let result={};await serve({url,method,headers:{host:'orb.example',...(etag?{'if-none-match':etag}:{})},socket:{remoteAddress:'192.0.2.1'}},{writeHead(status,headers){result.status=status;result.headers=headers;},end(body){result.body=body;}});return result;};
  const first=await invoke('/orb/'+token+'.svg'),second=await invoke('/orb-badge/'+token+'.svg');
  assert.equal(first.status,200);assert.equal(second.status,200);assert.equal(first.body,old);assert.equal(second.body,branded);
  assert.equal(first.headers.ETag,'"'+hash('sha256').update('orbprint-fixed-renderer-v4:'+token).digest('hex')+'"');
  assert.equal(second.headers.ETag,'"'+hash('sha256').update('orbprint-badge-renderer-v1:'+token).digest('hex')+'"');
  assert.equal((await invoke('/orb-badge/'+token+'.svg','GET',second.headers.ETag)).status,304);
  assert.equal((await invoke('/orb-badge/'+token+'.svg','GET',first.headers.ETag)).status,200);
  assert.equal((await invoke('/orb-badge/'+token+'.svg','HEAD')).body,undefined);
  assert.equal((await invoke('/orb-badge/bad.svg')).status,400);
 }
});
