export const PALETTES = [
  ['Aether','#d5fbff','#58ccea','#7167fb','#101039'],
  ['Halo','#fff3d1','#ffbc6d','#f56a99','#3a103b'],
  ['Verdant','#e2ffe1','#64e9b3','#267fea','#0d233d'],
  ['Velour','#ffe2fe','#d08bff','#644ceb','#25123c'],
  ['Amber','#ffefd5','#fcd26a','#f27d4e','#39203a'],
];
export const DEMO = {
  id: 428, login: 'nova-labs', name: 'Nova Labs', bio: 'Independent builder exploring tools for the creative web.',
  publicRepos: 5, followers: 28,
  repos: [
    { name:'lightfield', language:'TypeScript', description:'Experiments in interactive light and color.', stars:18 },
    { name:'tracekit', language:'Rust', description:'Small, explainable tools for local workflows.', stars:8 },
    { name:'swatch-lab', language:'TypeScript', description:'An accessible palette workspace.', stars:4 },
    { name:'a11y-notes', language:'JavaScript', stars:1 },
    { name:'seabed', language:'Python', stars:0 }
  ], demo:true
};
export const validLogin = (v) => typeof v === 'string' && /^(?=.{1,39}$)[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(v);
const fit = (v, cap) => typeof v === 'string' ? v.slice(0, cap) : '';
const number = v => Number.isSafeInteger(v) && v >= 0 ? v : 0;
export function normalizeProfile(u, repos) {
  if (!u || !validLogin(u.login) || !Number.isSafeInteger(u.id)) throw new Error('GitHub returned an unreadable profile.');
  if (!Array.isArray(repos)) throw new Error('GitHub returned an unreadable repository list.');
  return {
    id: u.id, login:u.login, name:fit(u.name,90) || u.login, bio:fit(u.bio,240), followers:number(u.followers),
    publicRepos:number(u.public_repos), demo:false,
    repos:repos.filter(r=>r && !r.fork && !r.archived && typeof r.name==='string' && /^[A-Za-z0-9._-]{1,100}$/.test(r.name))
      .slice(0,30).map(r=>({name:r.name,language:fit(r.language,32),description:fit(r.description,140),stars:number(r.stargazers_count)}))
  };
}
export function languageMix(repos) {
  const counts = new Map();
  for (const r of repos) if (r.language) counts.set(r.language,(counts.get(r.language)||0)+1);
  return [...counts.entries()].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0],'en'));
}
export function hash(v) {
  let h=2166136261;
  for (const c of String(v)) { h^=c.codePointAt(0); h=Math.imul(h,16777619); }
  return h>>>0;
}
function rng(seed) { return () => { seed=(seed+0x6D2B79F5)|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
export function orbParameters(profile, paletteIndex) {
  const seed=hash('orbit-v1/'+(profile.demo?'demo:':'github:')+profile.id);
  const mix=languageMix(profile.repos);
  return { seed, id:seed.toString(16).slice(0,6).toUpperCase().padStart(6,'0'), mix,
    palette: PALETTES[paletteIndex] || PALETTES[(seed+hash(mix[0]?.[0]||'unclassified'))%PALETTES.length] };
}
const f = (v) => v.toFixed(2);
const xml = v => String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export function renderOrb(profile, paletteIndex, card=false, answers=null, options={}) {
  const choices=answers?normalizedAnswers(answers):null;
  const {seed,palette,id:baseId}=orbParameters(profile,choices?answerPalette(choices):paletteIndex);
  const id=choices?artSignature(profile,choices):baseId;
  const rnd=rng(seed);
  const flow=choices?({quiet:.5,fluid:1,charged:1.65}[choices.flow]):1;
  const presence=choices?({subtle:.68,balanced:1,statement:1.3}[choices.presence]):1;
  const family=choices?.build||'interfaces';
  const [,light,glow,mid,dark]=palette;
  const spin=rnd()*6.28, incline=rnd()*0.66+0.35;
  const size=480, cx=240, cy=230, r=139;
  let strokes='', sparks='';
  const lines=Math.max(8,Math.min(48,Math.round((['eclipse','binary'].includes(family)?10:(profile.repos.length?Math.min(38,26+languageMix(profile.repos).length*2):25))*presence)));
  for(let i=0;i<lines;i++) {
    let path='';
    const b=(i/(lines-1)-.5)*2.83;
    // Project a family of warped sphere latitudes from a tilted camera.
    for(let j=0;j<=120;j++) {
      const a=j/120*Math.PI*2;
      let wobble=(.16*Math.sin(a*3+spin+b*3)+.06*Math.sin(a*7+b*4))*flow;
      if(family==='systems')wobble=.025*Math.sin(a*4+b*3)*flow;
      if(family==='tools')wobble=.12*Math.sin(a*2+b*7)*flow;
      if(family==='eclipse')wobble=.03*Math.sin(a*2+spin)*flow;
      if(family==='magnetic')wobble=.27*Math.sin(a*2+b*7)*flow;
      if(family==='crystal')wobble=.01*Math.sin(a*6+b)*flow;
      if(family==='tide')wobble=.13*Math.sin(a*2+b*5)*flow;
      if(family==='iris')wobble=.36*Math.sin(a*3+b*9)*flow;
      if(family==='resonance')wobble=.05*Math.sin(a*3+b*2)*flow;
      if(family==='nova')wobble=.18*Math.sin(a*7+b*9)*flow;
      if(family==='binary')wobble=.025*Math.sin(a*2+b*2)*flow;
      if(family==='experiments')wobble=(.25*Math.sin(a*4+spin+b*5)+.1*Math.sin(a*9+b*5))*flow;
      const ang=b+wobble*Math.cos(b), x=Math.cos(ang)*Math.cos(a), z=Math.cos(ang)*Math.sin(a), y=Math.sin(ang);
      const turn=family==='tide'?0:family==='crystal'?(i%3)*Math.PI/3:family==='magnetic'?spin+Math.sin(b*3)*.6:family==='tools'?spin+i/lines*1.6:family==='systems'?spin+(i%2)*1.57:spin;
      const xp=x*Math.cos(turn)+y*Math.sin(turn), yp=y*Math.cos(turn)-x*Math.sin(turn);
      const sy=yp*Math.cos(incline)-z*Math.sin(incline), depth=yp*Math.sin(incline)+z*Math.cos(incline);
      path+=(j===0?'M':'L')+f(cx+xp*r*(1+depth*.055))+','+f(cy+sy*r*(1+depth*.055));
    }
    strokes+='<path d="'+path+'" fill="none" stroke="'+(i%7===0?light:i%2===0?glow:mid)+'" opacity="'+f(Math.min(.9,(.12+rnd()*.5)*presence))+'" stroke-width="'+f(i%7===0?1.32:.46+rnd()*.52)+'"/>';
  }
  for(let i=0;i<Math.round(180*presence);i++){const a=rnd()*Math.PI*2,dist=Math.sqrt(rnd())*r; sparks+='<circle cx="'+f(cx+Math.cos(a)*dist)+'" cy="'+f(cy+Math.sin(a)*dist)+'" r="'+f(.2+rnd()*.83)+'" opacity="'+f(.1+rnd()*.55)+'" fill="'+light+'"/>';}
  const labelSize=Math.min(20, Math.floor(400/(profile.login.length+1))); const tail=card?'<text fill="#e9edff" x="240" y="449" text-anchor="middle" font-family="system-ui,sans-serif" font-size="'+labelSize+'" font-weight="600">@'+xml(profile.login)+'</text><text fill="#9aa5ba" x="240" y="474" text-anchor="middle" font-family="monospace" font-size="10" letter-spacing="2">DEVELOPER ORBIT / '+id+'</text>':'';
  let extras='';
  if(family==='systems')extras='<g fill="none" stroke="'+glow+'" stroke-opacity=".32"><path d="M240 61L389 146L389 315L240 400L91 315L91 146Z"/><path d="M240 61V400M389 146L91 315M91 146L389 315"/></g>';
  if(family==='tools')extras='<g fill="none" stroke="'+light+'" stroke-opacity=".54" stroke-width="1.5"><circle cx="240" cy="230" r="165" stroke-dasharray="40 11 13 9"/><circle cx="240" cy="230" r="180" stroke-dasharray="2 12"/><path d="M240 36v22M240 402v22M46 230h22M412 230h22"/></g>';
  if(family==='experiments')extras='<g fill="none" stroke="'+glow+'" opacity=".5" transform="rotate(-30 240 230)"><ellipse cx="240" cy="230" rx="205" ry="74" stroke-width="2"/><ellipse cx="240" cy="230" rx="188" ry="58" stroke-dasharray="4 9"/></g>';
  if(family==='magnetic')extras='<g fill="none" stroke="'+glow+'" opacity=".5"><path d="M240 60C-20 -5 -20 465 240 400M240 60C500 -5 500 465 240 400" stroke-width="1.8"/><path d="M240 62C30 20 30 440 240 398M240 62C450 20 450 440 240 398" stroke-width="1.2" stroke-dasharray="4 7"/></g>';
  if(family==='eclipse')extras='<circle cx="240" cy="230" r="153" fill="none" stroke="'+light+'" stroke-opacity=".7" stroke-width="2"/>';
  if(family==='crystal')extras='<g fill="none" stroke="'+light+'" opacity=".55" stroke-width="1.2"><path d="M240 60L416 171L367 360L240 407L113 360L64 171Z"/><path d="M240 60L240 407M64 171L367 360M416 171L113 360M64 171H416"/></g>';
  if(family==='tide')extras='<g fill="none" stroke="'+glow+'" opacity=".55"><path d="M52 229Q132 160 240 229T428 229M54 246Q142 181 240 246T426 246M62 264Q142 199 240 264T418 264" stroke-width="1.6"/></g>';
  if(family==='iris'){
   const starRng=rng(seed+732);let cloud='';for(let i=0;i<70;i++){const a=starRng()*Math.PI*2,d=143+starRng()*62;cloud+='<circle cx="'+f(240+Math.cos(a)*d)+'" cy="'+f(230+Math.sin(a)*d)+'" r="'+f(.2+starRng()*1.7)+'" opacity="'+f(.15+starRng()*.65)+'" fill="'+light+'"/>';}
   let spirals='';for(let i=0;i<28;i++){let path='';const ang=i*Math.PI*2/28;for(let j=0;j<=28;j++){const d=145+j*2.1,a=ang+j*.026*flow;path+=(j===0?'M':'L')+f(240+Math.cos(a)*d)+' '+f(230+Math.sin(a)*d);}spirals+='<path d="'+path+'"/>';} extras='<g>'+cloud+'</g><g fill="none" stroke="'+glow+'" opacity=".45">'+spirals+'</g>';
  }
  if(family==='resonance')extras='<g fill="none" stroke="'+light+'" stroke-opacity=".65" stroke-width="1.4">'+[0,60,120].map(ang=>'<ellipse cx="240" cy="230" rx="205" ry="69" transform="rotate('+ang+' 240 230)"/>').join('')+'</g><circle cx="420" cy="230" r="5" fill="'+glow+'"/>';
  if(family==='nova'){let rays='';for(let i=0;i<42;i++){const a=i*Math.PI*2/42,l=i%3===0?203:179;rays+='<path d="M'+f(240+Math.cos(a)*149)+' '+f(230+Math.sin(a)*149)+'L'+f(240+Math.cos(a)*l)+' '+f(230+Math.sin(a)*l)+'"/>';}extras='<g stroke="'+glow+'" stroke-width="1.5" opacity=".55">'+rays+'</g>';}
  if(family==='binary')extras='<g fill="none" stroke="'+light+'" opacity=".45"><ellipse cx="240" cy="230" rx="202" ry="95" transform="rotate(-30 240 230)" stroke-dasharray="5 6"/></g><circle cx="388" cy="121" r="51" fill="url(#body)" stroke="'+light+'" stroke-opacity=".55"/><circle cx="92" cy="339" r="31" fill="url(#body)" stroke="'+light+'" stroke-opacity=".45"/>';
  let overlay=family==='eclipse'?'<circle cx="253" cy="226" r="126" fill="#090b1c" opacity=".94"/><path d="M240 91A139 139 0 0 0 126 310" fill="none" stroke="'+light+'" stroke-opacity=".8" stroke-width="3"/>':'';
  if(family==='crystal')overlay='<g fill="'+light+'" opacity=".1"><path d="M240 91L379 230L240 230Z"/><path d="M101 230L240 230L240 369Z"/></g><path d="M240 91L379 230L240 369L101 230Z" fill="none" stroke="'+light+'" stroke-opacity=".6" stroke-width="1.6"/>';
  if(family==='binary')overlay='<ellipse cx="202" cy="174" rx="34" ry="17" fill="white" opacity=".28" transform="rotate(-28 202 174)"/>';
  const motion=options?.interactive?' class="orb-surface"':options?.animated?'':'';
  const texture=options?.interactive||options?.animated?'<g'+motion+'>'+strokes+sparks+(options.animated?'<animateTransform attributeName="transform" type="rotate" values="0 240 230;24 240 230;0 240 230" keyTimes="0;0.5;1" dur="4s" repeatCount="1" fill="remove"/>':'')+'</g>':strokes+sparks;
  const bg=card?'<rect width="480" height="500" rx="28" fill="#0a0d1a"/><path d="M36 40h408M36 420h408" stroke="#252d43"/>':'';
  return '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Generated developer orb for '+xml(profile.login)+'" viewBox="0 0 '+size+' '+(card?500:460)+'" width="480" height="'+(card?500:460)+'"><defs>'+
    '<radialGradient id="halo"><stop offset="60%" stop-color="'+glow+'" stop-opacity=".12"/><stop offset="78%" stop-color="'+mid+'" stop-opacity=".16"/><stop offset="100%" stop-color="'+mid+'" stop-opacity="0"/></radialGradient>'+
    '<radialGradient id="body" cx="33%" cy="23%" r="75%"><stop stop-color="'+light+'"/><stop offset="20%" stop-color="'+glow+'"/><stop offset="48%" stop-color="'+mid+'"/><stop offset="86%" stop-color="'+dark+'"/><stop offset="100%" stop-color="#090b23"/></radialGradient>'+
    '<radialGradient id="focus" cx="35%" cy="25%" r="73%"><stop stop-color="white" stop-opacity=".66"/><stop offset="48%" stop-color="'+glow+'" stop-opacity=".12"/><stop offset="87%" stop-color="#080a24" stop-opacity=".22"/><stop offset="100%" stop-color="'+glow+'" stop-opacity=".4"/></radialGradient>'+
    '<clipPath id="edge"><circle cx="240" cy="230" r="139"/></clipPath></defs>'+bg+
    '<circle cx="240" cy="230" r="'+f(206+Math.max(0,presence-1)*22)+'" fill="url(#halo)"/>'+extras+'<circle cx="240" cy="230" r="139" fill="url(#body)"/>'+
    '<g clip-path="url(#edge)">'+texture+'<circle cx="240" cy="230" r="139" fill="url(#focus)"/>'+overlay+'</g>'+
    '<circle cx="240" cy="230" r="139" fill="none" stroke="'+light+'" stroke-opacity=".55"/><circle cx="240" cy="230" r="142" fill="none" stroke="'+glow+'" stroke-opacity=".2"/>'+tail+'</svg>';
}
export async function fetchProfile(login,{signal,fetcher=fetch}={}) {
  if(!validLogin(login)) throw new Error('Enter a valid GitHub username (up to 39 characters).');
  const url='https://api.github.com/users/'+encodeURIComponent(login);
  const options={signal,headers:{Accept:'application/vnd.github+json'}};
  const get=async endpoint=>{
    const res=await fetcher(endpoint,options);
    if(res.status===404) throw new Error('That public GitHub profile was not found.');
    if(res.status===403||res.status===429) throw new Error('GitHub is limiting public requests. Try again later or load the demo.');
    if(!res.ok) throw new Error('GitHub didn’t respond. Try again or load the demo.');
    return res.json();
  };
  const u=await get(url);
  const repos=await get(url+'/repos?type=owner&sort=pushed&direction=desc&per_page=30');
  return normalizeProfile(u,repos);
}
export function makeEmbed(login, transparent=false) {
  if(!validLogin(login)) throw new Error('Invalid login.');
  return '![Developer orbit for @'+login+'](./'+login+(transparent?'-orb-transparent.png':'-orb.png')+')';
}

export function parseGitHubProfile(input) {
  if(typeof input!=='string')throw new Error('Enter a GitHub username or profile URL.');
  const value=input.trim();
  let login=value.replace(/^@/,'');
  if (value.includes('/')||value.includes(':')||value.includes('.')) {
    let url;
    try{url=new URL(/^https?:\/\//i.test(value)?value:'https://'+value)}catch{throw new Error('Use a GitHub profile URL, such as github.com/octocat.');}
    if(url.protocol!=='https:'||url.hostname.toLowerCase()!=='github.com'||url.port||url.username||url.password||url.search||url.hash||!/^\/[^/]+\/?$/.test(url.pathname))throw new Error('Use a public GitHub profile URL, not a repository or another website.');
    login=url.pathname.replace(/^\/|\/$/g,'');
  }
  if(!validLogin(login))throw new Error('Enter a valid GitHub username or profile URL.');
  return login.toLowerCase();
}

export const QUESTIONS=[
 {key:'build',title:'What do you love building?',hint:'Pick the kind of work you get lost in.',choices:[['interfaces','Interfaces','Layered, flowing silk'],['systems','Systems','Clean geometric lattice'],['tools','Useful tools','Structured radial arcs'],['experiments','Experiments','Organic, exploratory spirals'],['eclipse','Quiet moments','Minimal eclipse silhouette'],['magnetic','Connected ideas','Magnetic field waves'],['crystal','Architecture','Faceted crystal geometry'],['tide','Data streams','Layered ocean currents'],['iris','Creative worlds','Radiating iris filaments'],['resonance','Scientific ideas','Intersecting resonance fields'],['nova','Energetic launches','Radiant nova crown'],['binary','Small details','Two luminous satellite bodies']]},
 {key:'atmosphere',title:'What atmosphere feels like you?',hint:'Choose a color world or let your language sample decide.',choices:[['auto','Language-led','Derived from the public repo sample'],['0','Aether','Calm blue'],['1','Halo','Warm dusk'],['2','Verdant','Green clarity'],['3','Velour','Violet depth'],['4','Amber','Golden ember']]},
 {key:'flow',title:'How do you like to create?',hint:'Your preference changes the shape and movement, not a personality score.',choices:[['quiet','Quiet','Soft, restrained motion'],['fluid','Fluid','Smooth, balanced waves'],['charged','Charged','Bold, expressive ripples']]},
 {key:'presence',title:'How should your orb show up?',hint:'Choose how much presence it has in your README.',choices:[['subtle','Subtle','A gentle visual accent'],['balanced','Balanced','A confident signature'],['statement','Statement','More radiance and detail']]}
];
export const DEFAULT_ANSWERS=Object.freeze({build:'interfaces',atmosphere:'auto',flow:'fluid',presence:'balanced'});
export function normalizedAnswers(input={}) {
 const out={...DEFAULT_ANSWERS};
 for(const q of QUESTIONS){if(q.choices.some(([id])=>id===input[q.key]))out[q.key]=input[q.key];}
 return out;
}
export function answerPalette(answers){const v=normalizedAnswers(answers).atmosphere;return v==='auto'?undefined:Number(v);}
export function artSignature(profile,answers){return hash('orbprint-v2|'+profile.id+'|'+JSON.stringify(normalizedAnswers(answers))).toString(16).toUpperCase().padStart(8,'0').slice(0,8);}

const encodeUtf8=value=>btoa(String.fromCharCode(...new TextEncoder().encode(value))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const decodeUtf8=value=>new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0)));
export function makeOrbToken(profile,answers,transparent=false,animated=false) {
 const snapshot=[animated?3:2,profile.id,profile.login,Boolean(profile.demo),profile.repos.slice(0,30).map(r=>r.language||''),normalizedAnswers(answers),Boolean(transparent)];
 const token=encodeUtf8(JSON.stringify(snapshot));
 parseOrbToken(token);
 return token;
}
export function parseOrbToken(token) {
 if(typeof token!=='string'||token.length>4096||!/^[-_A-Za-z0-9]+$/.test(token))throw new Error('Invalid orb token');
 let v;try{v=JSON.parse(decodeUtf8(token))}catch{throw new Error('Invalid orb token');}
 if(!Array.isArray(v)||v.length!==7||![2,3].includes(v[0])||!Number.isSafeInteger(v[1])||v[1]<=0||!validLogin(v[2])||typeof v[3]!=='boolean'||!Array.isArray(v[4])||v[4].length>30||v[4].some(x=>typeof x!=='string'||x.length>32||/[\u0000-\u001f\u007f]/.test(x))||typeof v[6]!=='boolean')throw Error('Invalid orb snapshot');
 const a=v[5];if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).length!==QUESTIONS.length||QUESTIONS.some(q=>!q.choices.some(([code])=>code===a[q.key])))throw Error('Invalid style choices');
 return {profile:{id:v[1],login:v[2],demo:v[3],repos:v[4].map(language=>({language}))},answers:normalizedAnswers(a),transparent:v[6],animated:v[0]===3};
}
export function directEmbed(origin,profile,answers,transparent=false,animated=false) {
 const url=new URL(origin);
 if(url.pathname!=='/'||url.search||url.hash||url.username||url.password||!['https:','http:'].includes(url.protocol))throw Error('Invalid image origin');
 const image=url.origin+'/orb/'+makeOrbToken(profile,answers,transparent,animated)+'.svg';
 return {image,markdown:'![My Orbprint]('+image+')'};
}

export function namespaceSvg(svg,name) {
 if(!/^[a-z][a-z0-9-]{0,28}$/.test(name))throw Error('Invalid SVG mount namespace');
 return svg.replace(/id="(halo|body|focus|edge)"/g,(_,id)=>'id="'+name+'-'+id+'"').replace(/url\(#(halo|body|focus|edge)\)/g,(_,id)=>'url(#'+name+'-'+id+')');
}
