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

export const MAX_ID=(1n<<64n)-1n;
export function canonicalIdentity(value){
 const str=typeof value==='number'?(Number.isSafeInteger(value)&&value>0?String(value):''):typeof value==='string'?value:'';
 if(!/^[1-9]\d{0,19}$/.test(str)||BigInt(str)>MAX_ID)throw Error('Invalid exact public numeric ID.');
 return str;
}
function mix64(z){
 z=BigInt.asUintN(64,z);
 z=BigInt.asUintN(64,(z^(z>>30n))*0xbf58476d1ce4e5b9n);
 z=BigInt.asUintN(64,(z^(z>>27n))*0x94d049bb133111ebn);
 return BigInt.asUintN(64,z^(z>>31n));
}
function rng64(seed){let n=BigInt(seed);return()=>{n=BigInt.asUintN(64,n+0x9e3779b97f4a7c15n);return Number(mix64(n)>>11n)/9007199254740992;};}
export function identityBits(profile){return BigInt(canonicalIdentity(profile.id)).toString(2).padStart(64,'0');}
export function identityCode(profile){return (profile.demo?'D':'G')+BigInt(canonicalIdentity(profile.id)).toString(36).toUpperCase().padStart(13,'0');}
export function accountVariation(profile){
 const n=BigInt(canonicalIdentity(profile.id)),seed=mix64(n^(profile.demo?0x4d454d4f4f524234n:0x4749544855425634n)),r=rng64(seed);
 return {seed:seed.toString(),axis:r()*Math.PI*2,incline:.28+r()*.96,frequency:2+Math.floor(r()*5),phase:r()*Math.PI*2,amplitude:.72+r()*.65,ringAngle:-40+r()*80,strands:24+Math.floor(r()*12),satelliteAngle:r()*Math.PI*2,starCount:120+Math.floor(r()*110),hueOffset:-7+r()*14};
}
function identityBand(profile,light,glow){
 const bits=identityBits(profile);let marks='';
 for(let i=0;i<64;i++){const a=-Math.PI/2+i*Math.PI*2/64,r=bits[i]==='1'?151:145;marks+='<circle cx="'+f(240+Math.cos(a)*r)+'" cy="'+f(230+Math.sin(a)*r)+'" r="'+(bits[i]==='1'?'1.45':'0.82')+'" fill="'+(bits[i]==='1'?light:glow)+'" opacity="'+(bits[i]==='1'?'.82':'.4')+'"/>';}
 const marker=profile.demo?'<path d="M240 69l3 3-3 3-3-3Z" fill="'+light+'"/>':'<circle cx="240" cy="72" r="2.15" fill="'+light+'"/>';
 return '<g aria-hidden="true">'+marks+marker+'</g>';
}

export function normalizeProfile(u, repos) {
  if (!u || !validLogin(u.login) || !u.id) throw new Error('GitHub returned an unreadable profile.');
  if (!Array.isArray(repos)) throw new Error('GitHub returned an unreadable repository list.');
  return {
    id: canonicalIdentity(u.id), login:u.login, name:fit(u.name,90) || u.login, bio:fit(u.bio,240), followers:number(u.followers),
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
  const seed=accountVariation(profile).seed;
  const mix=languageMix(profile.repos);
  return { seed, id:identityCode(profile), mix,
    palette: PALETTES[paletteIndex] || PALETTES[Number((BigInt(seed)+BigInt(hash(mix[0]?.[0]||'unclassified')))%BigInt(PALETTES.length))] };
}
const f = (v) => v.toFixed(2);
const xml = v => String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function shiftHue(hex,delta){
 const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255), [r,g,b]=rgb,max=Math.max(...rgb),min=Math.min(...rgb),d=max-min,l=(max+min)/2;
 let h=0,s=0;if(d){s=d/(1-Math.abs(2*l-1));h=max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4;h=(h*60+360+delta)%360;}
 const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2;
 let v=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
 return '#'+v.map(n=>Math.max(0,Math.min(255,Math.round((n+m)*255))).toString(16).padStart(2,'0')).join('');
}
export function renderOrb(profile, paletteIndex, card=false, answers=null, options={}) {
  const badge=options?.badge===true, height=card?500:badge?496:460;
  const choices=answers?normalizedAnswers(answers):null;
  const {seed,palette,id:baseId}=orbParameters(profile,choices?answerPalette(choices):paletteIndex);
  const id=choices?artSignature(profile,choices):baseId;
  const rnd=rng64(seed),variation=accountVariation(profile);
  const flow=choices?({quiet:.5,fluid:1,charged:1.65}[choices.flow]):1;
  const presence=choices?({subtle:.68,balanced:1,statement:1.3}[choices.presence]):1;
  const family=choices?.build||'interfaces';
  const [,light,rawGlow,rawMid,dark]=palette;
  const glow=shiftHue(rawGlow,variation.hueOffset),mid=shiftHue(rawMid,variation.hueOffset);
  const spin=variation.axis, incline=variation.incline;
  const size=480, cx=240, cy=230, r=139;
  let strokes='', sparks='';
  const lines=Math.max(8,Math.min(48,Math.round((['eclipse','binary'].includes(family)?10:(profile.repos.length?Math.min(42,variation.strands+languageMix(profile.repos).length*2):25))*presence)));
  for(let i=0;i<lines;i++) {
    let path='';
    const b=(i/(lines-1)-.5)*2.83;
    // Project a family of warped sphere latitudes from a tilted camera.
    for(let j=0;j<=120;j++) {
      const a=j/120*Math.PI*2;
      let wobble=(.16*Math.sin(a*variation.frequency+spin+b*3)+.06*Math.sin(a*7+b*4+variation.phase))*flow*variation.amplitude;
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
  for(let i=0;i<Math.round(variation.starCount*presence);i++){const a=rnd()*Math.PI*2,dist=Math.sqrt(rnd())*r; sparks+='<circle cx="'+f(cx+Math.cos(a)*dist)+'" cy="'+f(cy+Math.sin(a)*dist)+'" r="'+f(.2+rnd()*.83)+'" opacity="'+f(.1+rnd()*.55)+'" fill="'+light+'"/>';}
  const labelSize=Math.min(20, Math.floor(400/(profile.login.length+1))); const tail=card?'<text fill="#e9edff" x="240" y="'+(badge?439:449)+'" text-anchor="middle" font-family="system-ui,sans-serif" font-size="'+labelSize+'" font-weight="600">@'+xml(profile.login)+'</text><text fill="#9aa5ba" x="240" y="'+(badge?457:474)+'" text-anchor="middle" font-family="monospace" font-size="10" letter-spacing="2">DEVELOPER ORBIT / '+id+'</text>':'';
  let extras='';
  if(family==='systems')extras='<g fill="none" stroke="'+glow+'" stroke-opacity=".32"><path d="M240 61L389 146L389 315L240 400L91 315L91 146Z"/><path d="M240 61V400M389 146L91 315M91 146L389 315"/></g>';
  if(family==='tools')extras='<g fill="none" stroke="'+light+'" stroke-opacity=".54" stroke-width="1.5"><circle cx="240" cy="230" r="165" stroke-dasharray="40 11 13 9"/><circle cx="240" cy="230" r="180" stroke-dasharray="2 12"/><path d="M240 36v22M240 402v22M46 230h22M412 230h22"/></g>';
  if(family==='experiments')extras='<g fill="none" stroke="'+glow+'" opacity=".5" transform="rotate('+f(variation.ringAngle)+' 240 230)"><ellipse cx="240" cy="230" rx="205" ry="74" stroke-width="2"/><ellipse cx="240" cy="230" rx="188" ry="58" stroke-dasharray="4 9"/></g>';
  if(family==='magnetic')extras='<g fill="none" stroke="'+glow+'" opacity=".5"><path d="M240 60C-20 -5 -20 465 240 400M240 60C500 -5 500 465 240 400" stroke-width="1.8"/><path d="M240 62C30 20 30 440 240 398M240 62C450 20 450 440 240 398" stroke-width="1.2" stroke-dasharray="4 7"/></g>';
  if(family==='eclipse')extras='<circle cx="240" cy="230" r="145" fill="none" stroke="'+light+'" stroke-opacity=".34" stroke-width="1.4"/>';
  if(family==='crystal')extras='<g fill="none" stroke="'+light+'" opacity=".55" stroke-width="1.2"><path d="M240 60L416 171L367 360L240 407L113 360L64 171Z"/><path d="M240 60L240 407M64 171L367 360M416 171L113 360M64 171H416"/></g>';
  if(family==='tide')extras='<g fill="none" stroke="'+glow+'" opacity=".55"><path d="M52 229Q132 160 240 229T428 229M54 246Q142 181 240 246T426 246M62 264Q142 199 240 264T418 264" stroke-width="1.6"/></g>';
  if(family==='iris'){
   const starRng=rng64(BigInt(seed)+732n);let cloud='';for(let i=0;i<70;i++){const a=starRng()*Math.PI*2,d=143+starRng()*62;cloud+='<circle cx="'+f(240+Math.cos(a)*d)+'" cy="'+f(230+Math.sin(a)*d)+'" r="'+f(.2+starRng()*1.7)+'" opacity="'+f(.15+starRng()*.65)+'" fill="'+light+'"/>';}
   let spirals='';for(let i=0;i<28;i++){let path='';const ang=i*Math.PI*2/28;for(let j=0;j<=28;j++){const d=145+j*2.1,a=ang+j*.026*flow;path+=(j===0?'M':'L')+f(240+Math.cos(a)*d)+' '+f(230+Math.sin(a)*d);}spirals+='<path d="'+path+'"/>';} extras='<g>'+cloud+'</g><g fill="none" stroke="'+glow+'" opacity=".45">'+spirals+'</g>';
  }
  if(family==='resonance')extras='<g fill="none" stroke="'+light+'" stroke-opacity=".65" stroke-width="1.4">'+[0,60,120].map(ang=>'<ellipse cx="240" cy="230" rx="205" ry="69" transform="rotate('+ang+' 240 230)"/>').join('')+'</g><circle cx="420" cy="230" r="5" fill="'+glow+'"/>';
  if(family==='nova'){let rays='';for(let i=0;i<42;i++){const a=i*Math.PI*2/42,l=i%3===0?203:179;rays+='<path d="M'+f(240+Math.cos(a)*149)+' '+f(230+Math.sin(a)*149)+'L'+f(240+Math.cos(a)*l)+' '+f(230+Math.sin(a)*l)+'"/>';}extras='<g stroke="'+glow+'" stroke-width="1.5" opacity=".55">'+rays+'</g>';}
  if(family==='binary')extras='<g fill="none" stroke="'+light+'" opacity=".45"><ellipse cx="240" cy="230" rx="202" ry="95" transform="rotate(-30 240 230)" stroke-dasharray="5 6"/></g><circle cx="388" cy="121" r="51" fill="url(#body)" stroke="'+light+'" stroke-opacity=".55"/><circle cx="92" cy="339" r="31" fill="url(#body)" stroke="'+light+'" stroke-opacity=".45"/>';
  let overlay=family==='eclipse'?'<g opacity=".32"><ellipse cx="195" cy="161" rx="19" ry="14" fill="'+dark+'"/><circle cx="281" cy="202" r="12" fill="'+dark+'"/><ellipse cx="210" cy="287" rx="31" ry="18" fill="'+dark+'"/><ellipse cx="262" cy="321" rx="18" ry="11" fill="'+dark+'"/></g><path d="M240 91A139 139 0 0 0 126 310" fill="none" stroke="'+light+'" stroke-opacity=".75" stroke-width="2.5"/>':'';
  if(family==='crystal')overlay='<g fill="'+light+'" opacity=".1"><path d="M240 91L379 230L240 230Z"/><path d="M101 230L240 230L240 369Z"/></g><path d="M240 91L379 230L240 369L101 230Z" fill="none" stroke="'+light+'" stroke-opacity=".6" stroke-width="1.6"/>';
  if(family==='binary')overlay='<ellipse cx="202" cy="174" rx="34" ry="17" fill="white" opacity=".28" transform="rotate(-28 202 174)"/>';
  if(family==='prism'){
 let facets='';for(let i=0;i<3;i++){let path='';const sides=5+i*2;for(let j=0;j<=sides;j++){const a=variation.phase+j*Math.PI*2/sides+i*.22,r=165+i*13;path+=(j===0?'M':'L')+f(240+Math.cos(a)*r)+' '+f(230+Math.sin(a)*r);}facets+='<path d="'+path+'Z" fill="none" stroke="'+(i===0?light:glow)+'" opacity="'+f(.65-i*.13)+'" stroke-width="1.7"/>';}extras='<g>'+facets+'</g>';
 }
 if(family==='aurora'){
 let curtains='';for(let i=0;i<12;i++){const x=78+i*29,dy=Math.sin(i*.63+variation.phase)*34;curtains+='<path d="M'+x+' 86Q'+f(x-61)+' '+f(176+dy)+' '+f(x+5)+' 230T'+f(x+24)+' 365" stroke="'+(i%3===0?light:glow)+'" stroke-opacity=".29" stroke-width="'+f(1.5+i%3*1.8)+'" fill="none"/>';}extras='<g>'+curtains+'</g>';
 }
 if(family==='helix'){
 let ladders='',a='',b='';for(let i=0;i<=36;i++){const y=42+i*10.4,dx=Math.sin(i*.32+variation.phase)*57,x1=240+dx,x2=240-dx;a+=(i?'L':'M')+f(x1)+' '+f(y);b+=(i?'L':'M')+f(x2)+' '+f(y);if(i%3===0)ladders+='<path d="M'+f(x1)+' '+f(y)+'L'+f(x2)+' '+f(y)+'" stroke="'+light+'" opacity=".46"/>';}
 extras='<g transform="rotate('+f(variation.ringAngle)+' 240 230)" fill="none">'+ladders+'<path d="'+a+'" stroke="'+glow+'" stroke-width="3"/><path d="'+b+'" stroke="'+light+'" stroke-width="2"/></g>';
 }
 if(family==='comet'){
 let streaks='';for(let i=0;i<11;i++){const y=214+i*3;streaks+='<path d="M'+f(240+i*3)+' '+y+'Q'+f(440+i*3)+' '+f(130-i*5)+' '+f(444-i*3)+' '+f(20+i*7)+'" fill="none" stroke="'+(i%3?glow:light)+'" stroke-opacity="'+f(.48-i*.025)+'" stroke-width="'+f(1+i%4*.4)+'"/>';}extras='<g transform="rotate('+f(variation.ringAngle)+' 240 230)">'+streaks+'</g>';
 }
 if(family==='fractal'){
 let branches='';function branch(x,y,a,l,depth){const xx=x+Math.cos(a)*l,yy=y+Math.sin(a)*l;branches+='<path d="M'+f(x)+' '+f(y)+'L'+f(xx)+' '+f(yy)+'" stroke="'+(depth===0?light:glow)+'" stroke-opacity=".48" fill="none"/>';if(depth>0){branch(xx,yy,a-.43,l*.61,depth-1);branch(xx,yy,a+.45,l*.61,depth-1);}}
 for(let i=0;i<10;i++){const a=variation.phase+i*Math.PI/5;branch(240+Math.cos(a)*137,230+Math.sin(a)*137,a,38,3);}extras='<g>'+branches+'</g>';
 }
 if(family==='nebula'){
 let dust='';const rr=rng64(BigInt(seed)^77n);for(let i=0;i<210;i++){const a=variation.phase+(rr()-.5)*3.4,d=115+rr()*92;dust+='<circle cx="'+f(240+Math.cos(a)*d)+'" cy="'+f(230+Math.sin(a)*d)+'" r="'+f(.3+rr()*2.7)+'" fill="'+(i%5?glow:light)+'" opacity="'+f(.14+rr()*.38)+'"/>';}extras='<g>'+dust+'</g>';
 }
 if(family==='pulse'){
 let rings='';for(let i=0;i<4;i++){let p='';for(let j=0;j<=96;j++){const a=j*Math.PI*2/96,r=158+i*13+Math.sin(a*variation.frequency+variation.phase+i*.55)*(8+i*2);p+=(j?'L':'M')+f(240+Math.cos(a)*r)+' '+f(230+Math.sin(a)*r);}rings+='<path d="'+p+'Z" stroke="'+(i===0?light:glow)+'" stroke-width="1.6" stroke-opacity="'+f(.7-i*.12)+'" fill="none"/>';}extras='<g>'+rings+'</g>';
 }
 if(family==='mosaic'){
 let tiles='';const rr=rng64(BigInt(seed)^991n);for(let row=0;row<8;row++)for(let col=0;col<8;col++){const x=100+col*36,y=90+row*36,shade=rr()>.5?light:mid;tiles+='<path d="M'+x+' '+y+'l36 0-18 36Z" fill="'+shade+'" opacity="'+f(.06+rr()*.15)+'" stroke="'+glow+'" stroke-opacity=".36"/><path d="M'+x+' '+y+'l18 36-36 0Z" fill="'+glow+'" opacity=".09"/>';}
 overlay='<g>'+tiles+'</g>';
 }
  // V7-only spherical materials: custom seeded structures replace the generic latitude texture.
  if(NEW_FAMILIES.includes(family)){
   const rr=rng64(BigInt(seed)^0x56374d41544c424en),pt=(x,y)=>f(x)+' '+f(y);
   let surface='',veil='',dots='';const center=[240,230];
   function graphPath(a,b,len,steps,warp){let p='';for(let i=0;i<=steps;i++){const t=i/steps,ang=a+Math.sin(t*2.7+b+variation.phase)*warp;const radi=len*t;p+=(i?'L':'M')+pt(240+Math.cos(ang)*radi,230+Math.sin(ang)*radi);}return p;}
   function fissure(x,y,a,l,depth){let p='M'+pt(x,y),nx=x,ny=y;for(let j=0;j<5;j++){a+=(rr()-.5)*.85;nx+=Math.cos(a)*l/5;ny+=Math.sin(a)*l/5;p+='L'+pt(nx,ny);}surface+='<path d="'+p+'" fill="none" stroke="'+glow+'" stroke-width="'+f(3.4-depth*.7)+'" opacity=".32"/><path d="'+p+'" fill="none" stroke="'+light+'" stroke-width="'+f(1.25-depth*.18)+'" opacity=".86"/>';if(depth<2){fissure(nx,ny,a-.65,l*.65,depth+1);fissure(nx,ny,a+.72,l*.58,depth+1);}}
   if(family==='obsidian'){
    surface='<circle cx="240" cy="230" r="139" fill="#070813" opacity=".82"/>';
    for(let i=0;i<7;i++){const a=variation.phase+i*Math.PI*2/7;fissure(240+Math.cos(a)*36,230+Math.sin(a)*36,a+.15,92,0);}
    veil='<path d="M126 220Q183 96 299 109" fill="none" stroke="'+light+'" stroke-width="6" opacity=".34"/>';
   }
   if(family==='opal'){
    for(let i=0;i<40;i++){const a=rr()*Math.PI*2,d=Math.sqrt(rr())*143,x=240+Math.cos(a)*d,y=230+Math.sin(a)*d,rad=11+rr()*25,sides=5+(i%3);let p='';for(let j=0;j<sides;j++){const a=j*Math.PI*2/sides+rr()*.36,r=rad*(.7+rr()*.6);p+=(j?'L':'M')+pt(x+Math.cos(a)*r,y+Math.sin(a)*r);}surface+='<path d="'+p+'Z" fill="'+[light,glow,mid][i%3]+'" opacity="'+f(.11+rr()*.28)+'" stroke="'+light+'" stroke-opacity=".37" stroke-width=".9"/>';}
    veil='<ellipse cx="209" cy="178" rx="83" ry="29" fill="white" opacity=".14" transform="rotate(-33 209 178)"/>';
   }
   if(family==='frost'){
    surface='<circle cx="240" cy="230" r="139" fill="'+dark+'" opacity=".48"/>';
    function dendrite(x,y,a,l,depth){const xx=x+Math.cos(a)*l,yy=y+Math.sin(a)*l;surface+='<path d="M'+pt(x,y)+'L'+pt(xx,yy)+'" stroke="'+(depth<2?light:glow)+'" stroke-width="'+f(2.4-depth*.45)+'" opacity="'+f(.9-depth*.13)+'" fill="none"/>';if(depth<3){dendrite(xx,yy,a+(rr()-.5)*.25,l*.68,depth+1);dendrite(x+(xx-x)*.68,y+(yy-y)*.68,a+.74,l*.58,depth+1);dendrite(x+(xx-x)*.68,y+(yy-y)*.68,a-.74,l*.58,depth+1);}}
    for(let i=0;i<9;i++){const a=variation.phase+i*2*Math.PI/9;dendrite(240+Math.cos(a)*8,230+Math.sin(a)*8,a,60+rr()*16,0);}
   }
   if(family==='chrono'){
    surface='<circle cx="240" cy="230" r="139" fill="#0a0b19" opacity=".56"/>';
    for(let i=0;i<10;i++){const y=117+i*25,dy=y-230,w=Math.sqrt(Math.max(0,139*139-dy*dy));let p='M'+pt(240-w,y);for(let j=0;j<=24;j++){const t=j/24,x=240-w+2*w*t,curve=22*Math.sin(t*Math.PI)*(1-Math.abs(dy)/145)+(j%4===0?3:-1);p+='L'+pt(x,y+curve);}surface+='<path d="'+p+'" stroke="'+glow+'" stroke-width="7" opacity=".29" fill="none"/><path d="'+p+'" stroke="'+light+'" stroke-width="2" opacity=".72" fill="none" stroke-dasharray="13 3 3 3"/>';}
    veil='<g transform="rotate('+f(variation.ringAngle)+' 240 230)"><path d="M201 96Q163 230 201 364M275 96Q313 230 275 364" stroke="'+dark+'" stroke-width="8" fill="none" opacity=".65"/><path d="M201 96Q163 230 201 364M275 96Q313 230 275 364" stroke="'+light+'" stroke-width="1.3" fill="none" opacity=".7"/></g>';
   }
   if(family==='biolume'){
    const nodes=[];for(let i=0;i<47;i++){const a=rr()*Math.PI*2,d=Math.sqrt(rr())*139;nodes.push([240+Math.cos(a)*d,230+Math.sin(a)*d,5+rr()*13]);}
    for(let i=0;i<nodes.length;i++){const [x,y,r]=nodes[i];const near=nodes.map((p,j)=>[j,Math.hypot(x-p[0],y-p[1])]).filter(([j,d])=>j>i&&d<57).sort((a,b)=>a[1]-b[1]).slice(0,3);for(const [j] of near){const [xx,yy]=nodes[j];surface+='<path d="M'+pt(x,y)+'Q'+pt((x+xx)/2+(rr()-.5)*15,(y+yy)/2+(rr()-.5)*15)+' '+pt(xx,yy)+'" stroke="'+glow+'" stroke-opacity=".35" fill="none"/>';}surface+='<circle cx="'+f(x)+'" cy="'+f(y)+'" r="'+f(r)+'" fill="url(#mist)" opacity=".72"/><circle cx="'+f(x)+'" cy="'+f(y)+'" r="'+f(r*.46)+'" fill="'+glow+'" opacity=".44" stroke="'+light+'" stroke-opacity=".55"/><circle cx="'+f(x-r*.16)+'" cy="'+f(y-r*.18)+'" r="'+f(r*.14)+'" fill="'+light+'" opacity=".9"/>';}
   }
   if(family==='mirage'){
    for(let i=0;i<21;i++){const y=90+i*14,delta=y-230,w=Math.sqrt(Math.max(0,139*139-delta*delta));let p='';for(let j=0;j<=44;j++){const t=j/44,x=240-w+2*w*t,curve=Math.sin(t*Math.PI)*Math.sin(i*.38+variation.phase)*19+Math.sin(t*Math.PI*2+i*.18)*7;p+=(j?'L':'M')+pt(x,y+curve);}surface+='<path d="'+p+'" fill="none" stroke="'+[light,glow,mid][i%3]+'" stroke-width="'+f(4.5+2*Math.sin(i*.65))+'" opacity=".36"/><path d="'+p+'" stroke="'+light+'" stroke-width=".85" opacity=".68" fill="none"/>';}
    surface='<g transform="rotate('+f(variation.ringAngle+24)+' 240 230)">'+surface+'</g>';
    veil='<ellipse cx="205" cy="170" rx="87" ry="37" fill="url(#lens)" opacity=".78" transform="rotate(-31 205 170)"/>';
   }
   strokes='<g data-family="'+family+'">'+surface+'</g>';sparks='';overlay=veil;extras='';
  }

  let clouds='';const cr=rng64(BigInt(seed)^0x4c49474854n);
 for(let i=0;i<(NEW_FAMILIES.includes(family)?5:16);i++){const a=cr()*Math.PI*2,d=Math.sqrt(cr())*120,r=34+cr()*42;
  clouds+='<circle cx="'+f(240+Math.cos(a)*d)+'" cy="'+f(230+Math.sin(a)*d)+'" r="'+f(r)+'" fill="url(#mist)" opacity="'+f(.12+cr()*.15)+'"/>';
 }
 const motion=options?.interactive?' class="orb-surface"':options?.loop?' class="orb-loop-motion"':'';
  const animatedTexture=options?.interactive||options?.animated?'<g'+motion+'>'+clouds+strokes+sparks+(options.animated?'<animateTransform attributeName="transform" type="rotate" values="0 240 230;24 240 230;0 240 230" keyTimes="0;0.5;1" dur="4s" repeatCount="'+(options.loop?'indefinite':'1')+'" fill="remove"/>':'')+'</g>':clouds+strokes+sparks;
  const texture=animatedTexture+(options?.loop?'<g class="orb-loop-static" display="none">'+clouds+strokes+sparks+'</g>':'');
  const bg=card?'<rect width="480" height="500" rx="28" fill="#0a0d1a"/><path d="M36 40h408M36 420h408" stroke="#252d43"/>':'';
  return '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Generated developer orb for '+xml(profile.login)+'" viewBox="0 0 '+size+' '+height+'" width="480" height="'+height+'">'+(options?.loop?'<style>'+LOOP_STYLE+'</style>':'')+'<defs>'+
    '<radialGradient id="halo"><stop offset="60%" stop-color="'+glow+'" stop-opacity=".12"/><stop offset="78%" stop-color="'+mid+'" stop-opacity=".16"/><stop offset="100%" stop-color="'+mid+'" stop-opacity="0"/></radialGradient>'+
    '<radialGradient id="body" cx="33%" cy="23%" r="75%"><stop stop-color="'+light+'"/><stop offset="20%" stop-color="'+glow+'"/><stop offset="48%" stop-color="'+mid+'"/><stop offset="86%" stop-color="'+dark+'"/><stop offset="100%" stop-color="#090b23"/></radialGradient>'+
    '<radialGradient id="focus" cx="35%" cy="25%" r="73%"><stop stop-color="white" stop-opacity=".66"/><stop offset="48%" stop-color="'+glow+'" stop-opacity=".12"/><stop offset="87%" stop-color="#080a24" stop-opacity=".22"/><stop offset="100%" stop-color="'+glow+'" stop-opacity=".4"/></radialGradient>'+
    '<radialGradient id="mist"><stop stop-color="'+glow+'" stop-opacity=".64"/><stop offset="48%" stop-color="'+mid+'" stop-opacity=".35"/><stop offset="100%" stop-color="'+mid+'" stop-opacity="0"/></radialGradient>'+
    '<radialGradient id="rim" cx="50%" cy="50%" r="50%"><stop offset="78%" stop-color="'+glow+'" stop-opacity="0"/><stop offset="93%" stop-color="'+dark+'" stop-opacity=".35"/><stop offset="98%" stop-color="'+light+'" stop-opacity=".62"/><stop offset="100%" stop-color="'+mid+'" stop-opacity=".42"/></radialGradient>'+
    '<radialGradient id="lens" cx="31%" cy="21%" r="52%"><stop stop-color="#fff" stop-opacity=".53"/><stop offset="23%" stop-color="'+light+'" stop-opacity=".25"/><stop offset="68%" stop-color="'+glow+'" stop-opacity=".03"/><stop offset="100%" stop-color="'+glow+'" stop-opacity="0"/></radialGradient>'+
    '<clipPath id="edge"><circle cx="240" cy="230" r="139"/></clipPath>'+(badge&&!card?'<clipPath id="badge-art-clip"><rect width="480" height="460"/></clipPath>':'')+'</defs>'+(badge&&!card?'<g clip-path="url(#badge-art-clip)">':'')+bg+
    '<circle cx="240" cy="230" r="'+f(206+Math.max(0,presence-1)*22)+'" fill="url(#halo)"/>'+extras+'<circle cx="240" cy="230" r="139" fill="url(#body)"/>'+
    '<g clip-path="url(#edge)">'+texture+'<circle cx="240" cy="230" r="139" fill="url(#focus)"/>'+overlay+'<circle cx="240" cy="230" r="139" fill="url(#rim)"/><circle cx="240" cy="230" r="139" fill="url(#lens)"/></g>'+
    '<circle cx="240" cy="230" r="139" fill="none" stroke="'+light+'" stroke-opacity=".55"/><circle cx="240" cy="230" r="142" fill="none" stroke="'+glow+'" stroke-opacity=".2"/>'+identityBand(profile,light,glow)+tail+(badge&&!card?'</g>':'')+(badge?orbprintBadge(card?469:466):'')+'</svg>';
}
// Artwork-integrated, noninteractive brand mark. Kept outside the moving texture.
function orbprintBadge(y){return '<g data-orbprint-badge="1" transform="translate(0 '+y+')"><rect x="149" y="0" width="182" height="24" rx="12" fill="#111a26" stroke="#587e78" stroke-width=".8"/><circle cx="165" cy="12" r="6" fill="none" stroke="#aef0db" stroke-width="1.25"/><circle cx="165" cy="12" r="2.6" fill="#aef0db"/><text x="177" y="16.5" fill="#ecfaf5" font-family="system-ui,sans-serif" font-size="12.5" font-weight="650">Made with Orbprint</text></g>';}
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
function centeredReadme(content){return '<p align="center">\n  '+content+'\n</p>';}
export function readmeImageEmbed(image,recipe=null,alt='My Orbprint'){const markup='<img src="'+xml(image)+'" alt="'+xml(alt)+'">';return centeredReadme(recipe?'<a href="'+xml(recipe)+'">'+markup+'</a>':markup);}
export function makeEmbed(login, transparent=false) {
  if(!validLogin(login)) throw new Error('Invalid login.');
  return readmeImageEmbed('./'+login+(transparent?'-orb-transparent.png':'-orb.png'),null,'Developer orbit for @'+login);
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

export const NEW_FAMILIES=Object.freeze(['obsidian','opal','frost','chrono','biolume','mirage']);
export const QUESTIONS=[
 {key:'build',title:'What do you love building?',hint:'Pick the kind of work you get lost in.',choices:[['interfaces','Interfaces','Layered, flowing silk'],['systems','Systems','Clean geometric lattice'],['tools','Useful tools','Structured radial arcs'],['experiments','Experiments','Organic, exploratory spirals'],['eclipse','Lunar depth','Textured moonlit sphere'],['magnetic','Connected ideas','Magnetic field waves'],['crystal','Architecture','Faceted crystal geometry'],['tide','Data streams','Layered ocean currents'],['iris','Creative worlds','Radiating iris filaments'],['resonance','Scientific ideas','Intersecting resonance fields'],['nova','Energetic launches','Radiant nova crown'],['binary','Small details','Two luminous satellite bodies'],['prism','Color and structure','Layered refracting polygons'],['aurora','Atmospheric worlds','Flowing luminous curtains'],['helix','Connected systems','Twisting double strands'],['comet','Exploration','Asymmetric curved trail'],['fractal','Emergent patterns','Bounded branching filaments'],['nebula','Dreamlike spaces','Asymmetric luminous dust'],['pulse','Rhythm and energy','Oscillating radial rings'],['mosaic','Composing details','Triangular tessellation'],['obsidian','Obsidian','Dark glass branching fissures'],['opal','Opal','Iridescent cellular inlays'],['frost','Frost','Seeded ice dendrites'],['chrono','Chronosphere','Stepped mechanical ribs'],['biolume','Biolume','Organic luminous cell network'],['mirage','Mirage','Lenticular diffraction ribs']]},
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
export function artSignature(profile,answers){return identityCode(profile)+'-'+hash((NEW_FAMILIES.includes(normalizedAnswers(answers).build)?'orbprint-v5|':'orbprint-v4|')+JSON.stringify(normalizedAnswers(answers))).toString(16).toUpperCase().padStart(8,'0').slice(0,4);}

const encodeUtf8=value=>btoa(String.fromCharCode(...new TextEncoder().encode(value))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const decodeUtf8=value=>new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0)));
export function makeOrbToken(profile,answers,transparent=false,animated=false) {
 const snapshot=[NEW_FAMILIES.includes(normalizedAnswers(answers).build)?5:4,canonicalIdentity(profile.id),profile.login,Boolean(profile.demo),profile.repos.slice(0,30).map(r=>r.language||''),normalizedAnswers(answers),Boolean(transparent),Boolean(animated)];
 const token=encodeUtf8(JSON.stringify(snapshot));
 parseOrbToken(token);
 return token;
}
export function parseOrbToken(token) {
 if(typeof token!=='string'||token.length>4096||!/^[-_A-Za-z0-9]+$/.test(token))throw new Error('Invalid orb token');
 let v;try{v=JSON.parse(decodeUtf8(token))}catch{throw new Error('Invalid orb token');}
 if(!Array.isArray(v)||!([2,3].includes(v[0])&&v.length===7&&Number.isSafeInteger(v[1])&&v[1]>0||[4,5].includes(v[0])&&v.length===8&&typeof v[1]==='string'&&typeof v[7]==='boolean')||!validLogin(v[2])||typeof v[3]!=='boolean'||!Array.isArray(v[4])||v[4].length>30||v[4].some(x=>typeof x!=='string'||x.length>32||/[\u0000-\u001f\u007f]/.test(x))||typeof v[6]!=='boolean')throw Error('Invalid orb snapshot');
 const canonical=canonicalIdentity(v[1]);if([4,5].includes(v[0])&&canonical!==v[1])throw Error('Invalid canonical identity');
 const a=v[5];if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).length!==QUESTIONS.length||QUESTIONS.some(q=>!q.choices.some(([code])=>code===a[q.key])))throw Error('Invalid style choices');
 if((v[0]===5)!==NEW_FAMILIES.includes(a.build))throw Error('Style/version mismatch');
 return {profile:{id:[4,5].includes(v[0])?canonical:v[1],login:v[2],demo:v[3],repos:v[4].map(language=>({language}))},answers:normalizedAnswers(a),transparent:v[6],animated:[4,5].includes(v[0])?v[7]:v[0]===3,version:v[0]};
}
export function directEmbed(origin,profile,answers,transparent=false,animated=false,badge=false) {
 const url=new URL(origin);
 if(url.pathname!=='/'||url.search||url.hash||url.username||url.password||!['https:','http:'].includes(url.protocol))throw Error('Invalid image origin');
 const image=url.origin+(badge?'/orb-badge/':'/orb/')+makeOrbToken(profile,answers,transparent,animated)+'.svg';
 return {image,markdown:readmeImageEmbed(image)};
}

export function namespaceSvg(svg,name) {
 if(!/^[a-z][a-z0-9-]{0,28}$/.test(name))throw Error('Invalid SVG mount namespace');
 return svg.replace(/id="(halo|body|focus|edge|mist|rim|lens|badge-art-clip)"/g,(_,id)=>'id="'+name+'-'+id+'"').replace(/url\(#(halo|body|focus|edge|mist|rim|lens|badge-art-clip)\)/g,(_,id)=>'url(#'+name+'-'+id+')');
}

// Deterministic suggestion, not a judgment about the developer.
export function automaticStyle(profile){
 const seed=BigInt(accountVariation(profile).seed),metadata=BigInt(hash(JSON.stringify(languageMix(profile.repos.slice(0,30))))),basis=seed^metadata;
 const pick=(salt,n)=>Number(mix64(basis^salt)%BigInt(n));
 const collection=pick(0x4155544f434f4c4cn,3)===0?'glass':'vector';
 const build=QUESTIONS[0].choices[pick(0x4155544f5354594cn,QUESTIONS[0].choices.length)][0];
 const preset=pick(0x4155544f474c4153n,11);
 const flow=['quiet','fluid','charged'][pick(0x4155544f464c4f57n,3)],presence=['subtle','balanced','statement'][pick(0x4155544f50524553n,3)];
 return {collection,preset,answers:{build,atmosphere:'auto',flow,presence}};
}

// Explicit fragment-only restore of validated immutable public snapshots.
// The public image server never receives the fragment or any extra data.
export function orbRecipe(origin,profile,answers,{transparent=false,animated=false,preset=null}={}){
 const token=makeOrbToken(profile,answers,transparent,Boolean(animated));
 const fragment=preset===null?(animated==='loop'?'loop':'orb')+'='+token:'glass='+preset+'.'+token;
 return new URL('/#'+fragment,origin).href;
}
export function parseOrbRecipe(hash){
 if(typeof hash!=='string'||hash.length>4120)throw Error('Invalid orb recipe');
 const found=/^#(orb|loop|glass)=((?:[0-9]{1,2}\.)?[-_A-Za-z0-9]+)$/.exec(hash);if(!found)throw Error('Invalid orb recipe');
 let token=found[2],preset=null;const kind=found[1];
 if(kind==='glass'){const match=/^(0|[1-9]|10)\.([-_A-Za-z0-9]+)$/.exec(token);if(!match)throw Error('Invalid Glass recipe');preset=Number(match[1]);token=match[2];}
 const data=parseOrbToken(token);
 if(data.version<4||makeOrbToken(data.profile,data.answers,data.transparent,data.animated)!==token||kind==='loop'&&!data.animated||kind==='glass'&&(data.transparent||data.animated))throw Error('Invalid canonical recipe');
 return {...data,animated:kind==='loop'?'loop':data.animated,preset,kind};
}
export function clickableEmbed(origin,profile,answers,transparent=false,animated=false,badge=true){
 const e=directEmbed(origin,profile,answers,transparent,Boolean(animated),badge);
 const recipe=orbRecipe(origin,profile,answers,{transparent,animated});
 if(animated==='loop'){
  e.image=badge?e.image.replace('/orb-badge/','/orb-loop-badge/'):e.image.replace('/orb/','/orb-loop/');
  const still=directEmbed(origin,profile,answers,transparent,false,badge).image;
  // HTML picture provides the static default even when browsers ignore CSS
  // motion preferences inside embedded SVG images. The direct image stays unchanged.
  return {...e,markdown:centeredReadme('<a href="'+xml(recipe)+'">\n    <picture>\n      <source media="(prefers-reduced-motion: no-preference)" srcset="'+xml(e.image)+'">\n      <img src="'+xml(still)+'" alt="My Orbprint">\n    </picture>\n  </a>')};
 }
 return {...e,markdown:readmeImageEmbed(e.image,recipe)};
}

export const LOOP_STYLE=".orb-loop-static{display:none}@media(prefers-reduced-motion:reduce){.orb-loop-motion{display:none}.orb-loop-static{display:inline}}";
