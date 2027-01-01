import {DEMO,QUESTIONS,DEFAULT_ANSWERS,normalizedAnswers,answerPalette,artSignature,orbParameters,renderOrb,makeEmbed,directEmbed,namespaceSvg,fetchProfile,parseGitHubProfile,automaticStyle,orbRecipe,parseOrbRecipe,clickableEmbed,readmeImageEmbed} from './core.mjs';
import {mountGlass,isCurrentGlassCapture,FANCY_PRESETS,renderFancyThumbnails,mountFancyGallery} from './glass.mjs';
import {GLASS_ENABLED,VISUAL_ONLY,PUBLIC_GLASS,ANIMATED_EXPORT} from './build-flags.mjs';
const $=id=>document.getElementById(id), flow=$('flow'), orb=$('orb');
let profile=DEMO, answers={...DEFAULT_ANSWERS}, stage=-1, transparent=false, animatedEmbed=false, active=null;
const cache=new Map(), maxStage=QUESTIONS.length;
const groups={interfaces:'flow',systems:'structure',tools:'structure',experiments:'space',eclipse:'space',magnetic:'flow',crystal:'structure',tide:'flow',iris:'space',nova:'space',resonance:'space',binary:'space',prism:'structure',aurora:'flow',helix:'structure',comet:'space',fractal:'structure',nebula:'space',pulse:'flow',mosaic:'structure',obsidian:'structure',opal:'structure',frost:'space',chrono:'structure',biolume:'flow',mirage:'flow'};
let loading=false,editingStyle=false,editingDraft=null;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function announce(s='',bad=false,node=$('status')){node.textContent=s;node.toggleAttribute('data-error',bad);}
function setArt(){
  clearGlass();orb.classList.remove('glass-active','glass-transparent');
  orb.innerHTML=namespaceSvg(renderOrb(profile,undefined,!transparent,answers,{interactive:true,badge:stage===maxStage}),'live-preview');
  orb.classList.remove('loaded');requestAnimationFrame(()=>orb.classList.add('loaded'));
  $('profile-mode').textContent=profile.demo?'FICTIONAL EXAMPLE':'PUBLIC GITHUB';
  $('edition').textContent='ORBIT / '+artSignature(profile,answers);
  $('preview-tag').textContent=transparent?'TRANSPARENT ART':'PERSONAL SIGNATURE';
}
function setProgress(){
 const fancy=preferredCollection==='glass',total=fancy?4:5,n=stage<0?0:fancy&&stage>1?stage:stage+1;$('step-count').textContent=String(n).padStart(2,'0')+' / '+String(total).padStart(2,'0');
 $('step-name').textContent=stage<0?'PROFILE':stage===4?'YOUR SIGNATURE':QUESTIONS[stage].key.toUpperCase();
 $('progress-bars').querySelectorAll('i').forEach((el,i)=>{el.hidden=i>=total;el.dataset.filled=String(i<n);});
}
function focusStage(){const h=$('stage-title');if(h){h.setAttribute('tabindex','-1');h.focus({preventScroll:true});const r=h.getBoundingClientRect();if(r.top<16)h.scrollIntoView({behavior:'auto',block:'start'});else if(r.bottom>innerHeight)h.scrollIntoView({behavior:'auto',block:'nearest'});}}
function renderStage(focus=false){
 setProgress();setArt();announce();
 if(stage<0){
  flow.innerHTML='<p class="step-kicker">THE FIRST STEP</p><h3 id="stage-title">A little piece of the universe, just for you.</h3><p class="desc">Enter a public GitHub profile above, or explore the creation experience with a fictional developer.</p><button id="jump-profile" class="btn primary full">Enter my GitHub ↗</button><button id="demo-start" class="btn ghost full">Use the example instead</button><p class="small">No private repository access. No score. Try different answers to see the art change.</p>';
  $('jump-profile').addEventListener('click',()=>{$('github-input').focus();$('github-input').scrollIntoView({behavior:'auto',block:'center'});});
  $('demo-start').addEventListener('click',demo); 
 }else if(stage<maxStage){
  const q=QUESTIONS[stage];
  flow.innerHTML='<p class="step-kicker">SHAPE YOUR ORB / '+(preferredCollection==='glass'&&stage>1?stage:stage+1)+'</p><h3 id="stage-title">'+esc(q.title)+'</h3><p class="desc">'+esc(q.hint)+'</p>'+'<fieldset id="question" class="choices"><legend class="sr-only">'+esc(q.title)+'</legend>'+q.choices.map(([key,label,detail])=>'<label class="choice" data-family="'+esc(groups[key]||'')+'"><input type="radio" name="'+esc(q.key)+'" value="'+esc(key)+'" '+(answers[q.key]===key?'checked':'')+'><span class="choice-mark" aria-hidden="true"></span><span><strong>'+esc(label)+'</strong><small>'+esc(detail)+'</small></span></label>').join('')+'</fieldset><div class="step-actions"><button id="back" class="btn ghost">← '+(stage===0?'Profile':'Back')+'</button><button id="skip" class="text-btn">Skip</button><button id="next" class="btn primary">'+(stage===3?'Reveal my orb':'Continue')+' ↗</button></div><p class="small">Your selection immediately changes the preview. Every question can be skipped.</p>';
  if(q.key==='build'){$('stage-title').textContent='Make it your style.';flow.querySelector('.desc').textContent='Choose the orb you like.';addCollectionPicker();}if(editingStyle&&stage===0){$('back').textContent='Cancel';}
  $('question').addEventListener('change',e=>{if(e.target.matches('input[type=radio]')){answers={...answers,[q.key]:e.target.value};refreshQuizArt();}});if(stage>0&&preferredCollection==='glass')refreshQuizArt();
  $('back').addEventListener('click',()=>{if(editingStyle&&stage===0){cancelOrbEdit();return;}stage--;if(stage===1&&preferredCollection==='glass')stage=0;renderStage(true);});
  $('skip').addEventListener('click',()=>{if(stage!==0)answers={...answers,[q.key]:DEFAULT_ANSWERS[q.key]};advanceStage();});
  $('next').addEventListener('click',advanceStage);
 }else{
  const sample=orbParameters(profile,undefined).mix.slice(0,3).map(([k,v])=>k+' '+v).join(' · ')||'No language sample';
  flow.innerHTML='<p class="step-kicker">YOUR CREATION / '+esc(artSignature(profile,answers))+'</p><h3 id="stage-title">Meet your orbit.</h3><p class="desc">Your exact public account identity code and constellation, its sampled languages, and your creative choices shape this signature. The constellation encodes a public ID, not identity proof. Make it yours again anytime.</p><div class="profile-result"><strong>@'+esc(profile.login)+'</strong></div><div class="style-result"><div><small>YOUR STYLE</small><b id="selected-style"></b></div><button id="change-style" class="btn ghost" type="button">Change orb</button></div><fieldset class="format segmented-options"><legend>Appearance</legend><label><input type="radio" name="format" value="card" '+(!transparent?'checked':'')+'> Dark Card</label><label><input type="radio" name="format" value="art" '+(transparent?'checked':'')+'> Transparent Card</label></fieldset><div class="embed-panel"><p class="step-kicker">COPY YOUR EMBED</p><fieldset class="format motion-format segmented-options"><legend>Animation</legend><label><input type="radio" name="embed-motion" value="static" '+(!animatedEmbed?'checked':'')+'> Static</label><label><input type="radio" name="embed-motion" value="animated" '+(animatedEmbed===true?'checked':'')+'> Gentle turn</label>'+(ANIMATED_EXPORT?'<label><input type="radio" name="embed-motion" value="loop" '+(animatedEmbed==='loop'?'checked':'')+'> Loop</label>':'')+'</fieldset><label id="markdown-label" for="markdown">'+(animatedEmbed==='loop'?'README HTML (motion-aware)':'README Markdown')+'</label><textarea id="markdown" rows="3" readonly spellcheck="false">'+esc((ANIMATED_EXPORT?clickableEmbed:directEmbed)(location.origin,profile,answers,transparent,animatedEmbed,true).markdown)+'</textarea><div class="result-actions"><button id="copy" class="btn primary">Copy README embed ↗</button><button id="copy-image" class="btn ghost">Copy image link</button></div><p class="small">'+(PUBLIC_GLASS?'Paste this public SVG image link into your README. Static images are recommended for reduced motion. The Loop option creates HTML with a static fallback for motion-sensitive viewers. Click the embed to open the matching orb. Playback can vary on GitHub. PNG downloads are static. The link contains a public snapshot and choices, not identity proof. Nothing is posted automatically.':'This preview link is for testing only. Animated SVG plays one gentle 4-second turn locally; GitHub/Camo playback has not been verified. PNG downloads are static. The link contains a public snapshot and choices, not identity proof. Nothing is posted automatically.')+'</p><a id="open-image" class="text-btn" href="'+esc((ANIMATED_EXPORT?clickableEmbed:directEmbed)(location.origin,profile,answers,transparent,animatedEmbed,true).image)+'" target="_blank" rel="noopener">Open served SVG ↗</a></div><details class="readme-detail"><summary>Download instead (offline-friendly)</summary><p>Download your image and add it next to README.md in your profile repository. Paste this local-file Markdown instead.</p><label class="sr-only" for="relative">Relative README Markdown</label><textarea id="relative" rows="2" readonly>'+esc(makeEmbed(profile.login,transparent))+'</textarea><div class="result-actions"><button id="download-png" class="btn ghost">PNG ↓</button><button id="download-svg" class="btn ghost">SVG ↓</button><button id="redo" class="btn ghost">Reset choices</button></div></details><button id="start-over" class="text-btn">Create from another profile</button>';
  $('change-style').addEventListener('click',()=>{beginOrbEdit();stage=0;renderStage(true);});
  flow.querySelector('.format').addEventListener('change',e=>{transparent=e.target.value==='art';setArt();refreshEmbed();$('relative').value=makeEmbed(profile.login,transparent);});
  function refreshEmbed(){const embed=(ANIMATED_EXPORT?clickableEmbed:directEmbed)(location.origin,profile,answers,transparent,animatedEmbed,true);$('markdown').value=embed.markdown;$('markdown-label').textContent=animatedEmbed==='loop'?'README HTML (motion-aware)':'README Markdown';$('open-image').href=embed.image;}
  flow.querySelector('.motion-format').addEventListener('change',e=>{animatedEmbed=e.target.value==='loop'?'loop':e.target.value==='animated';refreshEmbed();announce(animatedEmbed?'Experimental animated image link created.':'Static image link created.');});
  $('download-png').addEventListener('click',downloadPng);$('download-svg').addEventListener('click',()=>{save(svgBlob(),filename('svg'));announce('SVG ready — downloaded.');});
  $('redo').addEventListener('click',()=>{answers={...DEFAULT_ANSWERS};transparent=false;animatedEmbed=false;stage=0;renderStage(true);});
  $('start-over').addEventListener('click',()=>{stage=-1;transparent=false;animatedEmbed=false;answers={...DEFAULT_ANSWERS};profile=DEMO;renderStage();$('github-input').focus();$('github-input').scrollIntoView({behavior:'auto',block:'center'});});
  $('copy-image').addEventListener('click',async()=>{try{await navigator.clipboard.writeText((ANIMATED_EXPORT?clickableEmbed:directEmbed)(location.origin,profile,answers,transparent,animatedEmbed,true).image);announce('Image link copied.');}catch{$('open-image').focus();announce('Open the served SVG and copy its address.');}});
  $('copy').addEventListener('click',async()=>{const field=$('markdown');try{await navigator.clipboard.writeText(field.value);announce('README markup copied.');}catch{field.focus();field.select();announce('README markup selected. Press Ctrl+C or Command+C.');}});
 }
 if(stage===maxStage){bindGlassControls();if(VISUAL_ONLY)visualOnlyResult();}
 if(focus)focusStage();
}
function beginOrbEdit(){if(editingStyle)return;editingStyle=true;editingDraft={answers:{...answers},collection:preferredCollection,preset:preferredPreset,transparent,animatedEmbed,blob:glassBlob,url:glassUrl,animation:getAnimatedExportState?.()};}
function cancelOrbEdit(){const saved=editingDraft;editingStyle=false;editingDraft=null;if(saved){answers=saved.answers;preferredCollection=saved.collection;preferredPreset=saved.preset;transparent=saved.transparent;animatedEmbed=saved.animatedEmbed;}stage=maxStage;renderStage(true);if(saved?.collection==='glass'&&glass&&saved.blob){glassBlob=saved.blob;glassUrl=saved.url;$('save-glass').disabled=false;if(saved.url){$('glass-markdown').value=ANIMATED_EXPORT?glassLinkedMarkdown(saved.url):readmeImageEmbed(saved.url);$('open-glass').href=saved.url;$('open-glass').hidden=false;$('bake-glass').hidden=true;$('copy-glass').hidden=false;}fancyGalleryController?.release();glass.freeze().catch(()=>{});}if(saved?.collection==='glass'&&saved.animation)restoreAnimatedExportState?.(saved.animation);announce('Your previous orb is unchanged.');}
function advanceStage(){stage++;if(stage===1&&preferredCollection==='glass')stage=2;if(stage===maxStage){editingStyle=false;editingDraft=null;}renderStage(true);}
function showCreationDialog(){const modal=$('creation-mode');if(!modal.open)modal.showModal();}
$('mode-auto').addEventListener('click',()=>{const choice=automaticStyle(profile);preferredCollection=GLASS_ENABLED?choice.collection:'vector';preferredPreset=choice.preset;answers=choice.answers;editingStyle=false;editingDraft=null;stage=maxStage;$('creation-mode').close();reveal();announce('Your orb is generated from your public account and repository sample.');});
$('mode-manual').addEventListener('click',()=>{editingStyle=false;editingDraft=null;stage=0;$('creation-mode').close();reveal();});
function reveal(){renderStage();$('experience').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});focusStage();}
function demo(){active?.abort();active=null;loading=false;$('hero-create').disabled=false;$('hero-create').textContent='Create my orb ↗';profile=DEMO;answers={...DEFAULT_ANSWERS};editingStyle=false;editingDraft=null;stage=-1;transparent=false;animatedEmbed=false;announce('Fictional example loaded.',false,$('hero-status'));renderStage();showCreationDialog();}
$('example').addEventListener('click',demo);
$('hero-form').addEventListener('submit',async e=>{
 e.preventDefault();let login;
 try{login=parseGitHubProfile($('github-input').value);$('github-input').removeAttribute('aria-invalid');}
 catch(err){$('github-input').setAttribute('aria-invalid','true');announce(err.message,true,$('hero-status'));$('github-input').focus();return;}
 if(loading)return;
 active?.abort();const ctl=new AbortController();active=ctl;loading=true;
 const timer=setTimeout(()=>ctl.abort(),8000);$('hero-create').disabled=true;$('hero-create').textContent='Finding your profile…';announce('Fetching public profile and repository sample…',false,$('hero-status'));
 try{
  const prior=cache.get(login),result=prior&&prior.expires>Date.now()?prior.result:await fetchProfile(login,{signal:ctl.signal});
  if(active!==ctl)return;
  if(cache.size>=16)cache.delete(cache.keys().next().value);cache.set(login,{result,expires:Date.now()+600000});
  if(profile.id!==result.id||profile.demo){const selectedBuild=answers.build;answers={...DEFAULT_ANSWERS,build:selectedBuild};transparent=false;animatedEmbed=false;}editingStyle=false;editingDraft=null;
  profile=result;stage=-1;renderStage();announce('Found @'+profile.login+'. Let’s shape your signature.',false,$('hero-status'));showCreationDialog();
 }catch(err){if(active!==ctl)return;const msg=err.name==='AbortError'?'GitHub did not respond in time. Try again or use the example.':err instanceof TypeError?'Could not reach GitHub. Try again or use the example.':err.message;announce(msg,true,$('hero-status'));}
 finally{clearTimeout(timer);if(active===ctl){active=null;loading=false;$('hero-create').disabled=false;$('hero-create').textContent='Create my orb ↗';}}
});
$('github-input').addEventListener('input',()=>{$('github-input').removeAttribute('aria-invalid');});
function filename(ext){return profile.login+(transparent?'-orb-transparent':'-orb')+'.'+ext;}
function svgBlob(){return new Blob([renderOrb(profile,undefined,!transparent,answers,{badge:true})],{type:'image/svg+xml;charset=utf-8'});}
function save(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);}
async function encodePng(blob){
 const url=URL.createObjectURL(blob);try{const img=new Image();img.src=url;await img.decode();const canvas=document.createElement('canvas');canvas.width=img.naturalWidth*2;canvas.height=img.naturalHeight*2;const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas');ctx.drawImage(img,0,0,canvas.width,canvas.height);const png=await new Promise(r=>canvas.toBlob(r,'image/png'));if(!png)throw Error('PNG');return png;}finally{URL.revokeObjectURL(url);}
}
async function downloadPng(){const b=$('download-png'),name=filename('png');b.disabled=true;try{save(await encodePng(svgBlob()),name);announce('PNG ready — downloaded.');}catch{announce('PNG export unavailable; try SVG instead.',true);}finally{b.disabled=false;}}

// Glass is a distinct locally baked PNG mode; the vector renderer remains unchanged.
// Separate source collections, never blended.
let preferredCollection='vector',preferredPreset=0,thumbnailCache=null,fancyGalleryController=null;
function presetOptions(){return FANCY_PRESETS.map(([name,a,b,c,d,description],index)=>'<option value="'+index+'">'+esc(name)+' — '+esc(description)+'</option>').join('');}
function refreshQuizArt(){
 if(preferredCollection!=='glass'){setArt();return;}
 try{clearGlass();fancyGalleryController?.release();glass=mountGlass(orb,profile,answers,{preset:preferredPreset,transparent,paused:()=>document.body.dataset.motionPaused==='true',onActivity:()=>queueMicrotask(()=>fancyGalleryController?.sync()),onFallback:()=>{clearGlass();setArt();announce('GPU unavailable. Vector preview retained.',true);}});orb.classList.add('glass-active');orb.classList.toggle('glass-transparent',transparent);$('preview-tag').textContent='FANCY ORB / '+FANCY_PRESETS[preferredPreset][0].toUpperCase();}
 catch{setArt();announce('GPU unavailable. Vector preview retained.',true);}
}
function updateResultLabels(fancy){const b=$('selected-style');if(b)b.textContent=(fancy?'Fancy Orb · '+FANCY_PRESETS[preferredPreset][0]:'Orbprint · '+(QUESTIONS[0].choices.find(([v])=>v===answers.build)?.[1]||'Default'));}
function ensureFancyThumbs(){
 if(thumbnailCache)return thumbnailCache;
 const selected=glass;selected?.suspend();fancyGalleryController?.release();
 try{thumbnailCache=renderFancyThumbnails();return thumbnailCache;}catch{return null;}finally{selected?.unsuspend();}
}
function addCollectionPicker(){
 const field=document.createElement('fieldset');field.className='format collection-pick';field.innerHTML='<legend class="sr-only">Choose a collection</legend><div class="collection-tabs style-tabs"><button type="button" class="btn ghost" data-collection="vector">Orbprint</button><button type="button" class="btn ghost" data-collection="glass">Fancy Orb</button></div>';
 const question=$('question'),fancy=document.createElement('fieldset');fancy.className='choices visual-choices fancy-choices';fancy.innerHTML='<legend class="sr-only">Choose a Fancy Orb style</legend>';question.before(field);question.after(fancy);
 question.classList.add('visual-choices');for(const [i,label] of [...question.querySelectorAll('.choice')].entries()){const build=label.querySelector('input').value;const img=document.createElement('img');img.loading='lazy';img.alt='';img.width=96;img.height=96;const demo={...DEMO,id:DEMO.id+i*13},a={...DEFAULT_ANSWERS,build};img.src=VISUAL_ONLY?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(renderOrb(demo,undefined,false,a)):directEmbed(location.origin,demo,a,true).image;label.prepend(img);}
 function update(){const isFancy=preferredCollection==='glass';field.querySelectorAll('[data-collection]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.collection===preferredCollection)));question.hidden=isFancy;fancy.hidden=!isFancy;
 if(isFancy){const images=ensureFancyThumbs();fancy.innerHTML='<legend class="sr-only">Choose a Fancy Orb style</legend>'+FANCY_PRESETS.map(([name,a,b,c,d,desc],i)=>'<label class="choice fancy-style"><input type="radio" name="fancy-style" value="'+i+'" '+(i===preferredPreset?'checked':'')+'>'+(images?'<img src="'+images[i]+'" alt="" width="96" height="96">':'<span class="swatch-fallback" style="background:'+b+'"></span>')+'<span><strong>'+esc(name)+'</strong><small>'+esc(desc)+'</small></span></label>').join('');}
 refreshQuizArt();setProgress();}
 if(!GLASS_ENABLED){preferredCollection='vector';field.hidden=true;fancy.hidden=true;question.hidden=false;refreshQuizArt();setProgress();return;}field.addEventListener('click',e=>{const b=e.target.closest('[data-collection]');if(!b)return;preferredCollection=b.dataset.collection;update();});
 fancy.addEventListener('change',e=>{if(e.target.name==='fancy-style'){preferredPreset=Number(e.target.value);refreshQuizArt();}});
 update();
}

function initCollectionGallery(){
 const section=$('examples'),filter=$('gallery-filters'),vector=section.querySelector('.gallery-grid');if(!GLASS_ENABLED){vector.querySelectorAll('article').forEach((card,i)=>{card.classList.add('selectable-card');const host=card.querySelector('.gallery-orb');host.setAttribute('role','button');host.setAttribute('aria-label','Choose '+card.querySelector('h3').textContent+'; arrow keys turn the preview');const choose=()=>{if(stage===maxStage)beginOrbEdit();preferredCollection='vector';answers={...answers,build:galleryInfo[i][0]};if(stage>=0){stage=0;reveal();}else{$('github-input').focus();$('github-input').scrollIntoView({block:'center'});announce('Style selected. Enter your GitHub profile.',false,$('hero-status'));}};card.addEventListener('click',choose);host.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose();}});});return;}
 const tabs=document.createElement('div');tabs.className='collection-tabs';tabs.setAttribute('aria-label','Browse orb collections');tabs.innerHTML='<button class="btn ghost" id="show-vector-gallery" aria-pressed="true">Orbprint</button><button class="btn ghost" id="show-fancy-gallery" aria-pressed="false">Fancy Orb</button>';filter.before(tabs);
 const grid=document.createElement('div');grid.className='gallery-grid fancy-grid';grid.hidden=true;grid.innerHTML=FANCY_PRESETS.map(([name,a,b,c],i)=>'<article class="selectable-card" data-preset="'+i+'"><div class="fancy-thumbnail" data-thumb="'+i+'" role="button" tabindex="0" aria-label="Choose '+esc(name)+'; arrow keys turn the preview"><span class="thumb-wait">Shader preview</span></div><div class="sample-label"><h3>'+esc(name)+'</h3></div></article>').join('');
 vector.after(grid);const note=document.createElement('p');note.className='micro fancy-credit';note.hidden=true;note.textContent='Fancy Orb artwork by the original creator. Authorized local experiment; public distribution rights pending.';grid.after(note);
 function show(fancy){$('show-vector-gallery').setAttribute('aria-pressed',String(!fancy));$('show-fancy-gallery').setAttribute('aria-pressed',String(fancy));vector.hidden=fancy;filter.hidden=fancy;grid.hidden=!fancy;note.hidden=!fancy;if(!fancy||fancyGalleryController){fancyGalleryController?.sync();return;}
 const images=ensureFancyThumbs();if(images)grid.querySelectorAll('[data-thumb]').forEach((el,i)=>{const img=document.createElement('img');img.src=images[i];img.alt='';img.width=180;img.height=180;el.replaceChildren(img);});else grid.querySelectorAll('.thumb-wait').forEach(el=>el.textContent='Shader unavailable');
 fancyGalleryController=mountFancyGallery(grid,{paused:()=>document.body.dataset.motionPaused==='true',busy:()=>glass?.isActive()===true});fancyGalleryController.sync();}
 $('show-vector-gallery').addEventListener('click',()=>show(false));$('show-fancy-gallery').addEventListener('click',()=>show(true));
 function chooseFromGallery(collection,index){if(stage===maxStage)beginOrbEdit();preferredCollection=collection;if(collection==='glass')preferredPreset=index;else answers={...answers,build:galleryInfo[index][0]};if(stage>=0){stage=0;reveal();}else{$('github-input').focus();$('github-input').scrollIntoView({block:'center'});announce('Style selected. Enter your GitHub profile.',false,$('hero-status'));}}
 grid.addEventListener('click',e=>{const card=e.target.closest('[data-preset]');if(card)chooseFromGallery('glass',Number(card.dataset.preset));});
 grid.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.closest('[data-thumb]')){e.preventDefault();chooseFromGallery('glass',Number(e.target.closest('[data-preset]').dataset.preset));}});
 vector.querySelectorAll('article').forEach((card,i)=>{card.classList.add('selectable-card');const host=card.querySelector('.gallery-orb');host.setAttribute('role','button');host.setAttribute('aria-label','Choose '+card.querySelector('h3').textContent+'; arrow keys turn the preview');card.addEventListener('click',()=>chooseFromGallery('vector',i));host.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();chooseFromGallery('vector',i);}});});
}

let glass=null,glassBlob=null,glassUrl='',glassGeneration=0,clearPublicPublish=null,clearAnimatedExport=null,getAnimatedExportState=null,restoreAnimatedExportState=null;
function clearGlass(){glassGeneration++;const cleanup=clearPublicPublish;clearPublicPublish=null;const animationCleanup=clearAnimatedExport;clearAnimatedExport=null;getAnimatedExportState=null;restoreAnimatedExportState=null;animationCleanup?.();const interrupted=cleanup?.();glass?.dispose();glass=null;glassBlob=null;glassUrl='';queueMicrotask(()=>fancyGalleryController?.sync());return interrupted;}
function visualOnlyResult(){if(preferredCollection==='glass'){const b=$('bake-glass');if(b)b.textContent='Create PNG';const p=flow.querySelector('.glass-panel');if(p){p.querySelector('.desc').textContent='Protected visual preview. Create your PNG to download it; direct image links are not available yet.';p.querySelector('label[for=glass-markdown]').hidden=true;$('glass-markdown').hidden=true;p.querySelector('.small').textContent='No upload or GitHub write. Direct embeds require the verified database connection.';}}else{const panel=flow.querySelector('.embed-panel');if(panel){panel.hidden=true;$('markdown').value='';$('open-image').removeAttribute('href');}const options=flow.querySelector('.readme-detail');if(options){options.open=true;options.querySelector('summary').textContent='Download your image';}announce('Protected visual preview: download your orb. Direct image links are not available yet.');}}
function bindGlassControls(){if(!GLASS_ENABLED){preferredCollection='vector';updateResultLabels(false);return;}
 const panel=document.createElement('section');panel.className='embed-panel glass-panel';panel.hidden=true;panel.innerHTML='<p class="step-kicker">YOUR README</p><p class="desc">Your orb is ready. Create its image link for your GitHub profile.</p><fieldset class="format segmented-options"><legend>Appearance</legend><label><input type="radio" name="glass-format" value="card" '+(!transparent?'checked':'')+'> Dark Card</label><label><input type="radio" name="glass-format" value="art" '+(transparent?'checked':'')+'> Transparent Orb</label></fieldset><p class="small">'+(transparent?'The space around the orb is transparent. PNG preserves soft edges; GIF uses binary transparency.':'Your artwork is on a dark background.')+'</p><div class="result-actions"><button id="bake-glass" class="btn primary">Create README embed</button><button id="copy-glass" class="btn primary" hidden>Copy README embed</button></div><label for="glass-markdown">README Markdown</label><textarea id="glass-markdown" readonly rows="3" placeholder="Create your image link"></textarea><div class="result-actions secondary-export"><button id="resume-glass" class="btn ghost">Resume animation</button><button id="save-glass" class="btn ghost" disabled>Download PNG</button><a id="open-glass" class="text-btn" hidden target="_blank" rel="noopener">Open image</a></div><p class="small">'+(PUBLIC_GLASS?'Download your PNG without uploading it, or publish it to get a public README link. Nothing is posted to GitHub automatically.':'Preview image link only. Nothing is posted to GitHub.')+'</p>';flow.querySelector('.embed-panel').after(panel);
 const vectorSections=[...flow.querySelectorAll('.format,.embed-panel:not(.glass-panel),.readme-detail,.vector-options')].filter(el=>el.classList.contains('embed-panel')||!el.closest('.embed-panel'));
 function showVector(){preferredCollection='vector';updateResultLabels(false);const interrupted=clearGlass();setArt();orb.classList.remove('glass-active');panel.hidden=true;vectorSections.forEach(x=>x.hidden=false);return interrupted;}
 function showGlass(){preferredCollection='glass';updateResultLabels(true);clearGlass();try{fancyGalleryController?.release();glass=mountGlass(orb,profile,answers,{preset:preferredPreset,transparent,paused:()=>document.body.dataset.motionPaused==='true',onActivity:()=>queueMicrotask(()=>fancyGalleryController?.sync()),onFallback:()=>{const interrupted=showVector();if(interrupted?.wasOpen)$('change-style').focus();announce(interrupted?.wasPosting?'GPU unavailable. The upload may have completed, but no image link was confirmed. Your vector orb is ready instead.':'GPU unavailable. Your vector orb is ready instead.',true);}});orb.classList.add('glass-active');orb.classList.toggle('glass-transparent',transparent);vectorSections.forEach(x=>x.hidden=true);panel.hidden=false;$('preview-tag').textContent=FANCY_PRESETS[preferredPreset][0].toUpperCase()+' / '+(transparent?'TRANSPARENT / ':'')+glass.backend.toUpperCase();$('glass-markdown').value='';$('copy-glass').hidden=true;$('save-glass').disabled=true;$('open-glass').hidden=true;$('bake-glass').hidden=false;$('bake-glass').disabled=false;}catch{showVector();announce('GPU unavailable. Your vector orb is ready instead.',true);}}
 if(preferredCollection==='glass')showGlass();else updateResultLabels(false);
 panel.querySelector('fieldset').addEventListener('change',e=>{if(e.target.name!=='glass-format'||preferredCollection!=='glass')return;const next=e.target.value==='art';if(next===transparent)return;transparent=next;renderStage();const selected=flow.querySelector('input[name=glass-format]:checked');selected?.focus({preventScroll:true});announce(transparent?'Transparent orb ready. Create a new PNG or GIF for this appearance.':'Dark card ready. Create a new PNG or GIF for this appearance.');});
 if(PUBLIC_GLASS)bindPublicGlassPublish(panel);
 else $('bake-glass').addEventListener('click',async()=>{const instance=glass,revision=++glassGeneration;if(!instance)return;const button=$('bake-glass');button.disabled=true;button.textContent='Creating image…';glassBlob=null;glassUrl='';$('glass-markdown').value='';$('open-glass').hidden=true;$('copy-glass').hidden=true;$('save-glass').disabled=true;try{fancyGalleryController?.release();const blob=await instance.freeze();if(!isCurrentGlassCapture(revision,instance,glassGeneration,glass))return;glassBlob=blob;$('save-glass').disabled=false;if(VISUAL_ONLY){button.hidden=true;announce('Your PNG is ready to download.');return;}const response=await fetch('/glass',{method:'POST',headers:{'Content-Type':'image/png'},body:blob});if(!response.ok)throw Error(await response.text());const data=await response.json();if(!isCurrentGlassCapture(revision,instance,glassGeneration,glass))return;if(!/^\/glass\/[a-f0-9]{64}\.png$/.test(data.path))throw Error('Bad local URL');glassUrl=location.origin+data.path;$('glass-markdown').value=readmeImageEmbed(glassUrl);$('open-glass').href=glassUrl;$('open-glass').hidden=false;button.hidden=true;$('copy-glass').hidden=false;announce('Your README image is ready.');}catch(err){if(revision===glassGeneration)announce('Could not create the link. Download the PNG if available. '+err.message,true);}finally{if(revision===glassGeneration){button.disabled=false;button.textContent=VISUAL_ONLY?'Create PNG':'Create README embed';}}});
 $('resume-glass').addEventListener('click',()=>{glass?.resume();announce('Animation resumed. Your saved image stays the same.');});
 if(!PUBLIC_GLASS)$('save-glass').addEventListener('click',()=>{if(glassBlob)save(glassBlob,profile.login+'-'+FANCY_PRESETS[preferredPreset][0].toLowerCase()+(transparent?'-glass-transparent.png':'-glass.png'));});
 $('copy-glass').addEventListener('click',async()=>{if(!glassUrl)return;const t=$('glass-markdown');try{await navigator.clipboard.writeText(t.value);announce('README Markdown copied.');}catch{t.focus();t.select();announce('Markdown selected. Press Ctrl+C or Command+C.');}});
}

function bindPublicGlassPublish(panel){
 const lookup=id=>panel.querySelector('#'+id),bake=lookup('bake-glass'),download=lookup('save-glass');
 const dialog=document.createElement('dialog');dialog.className='glass-publish-dialog';dialog.setAttribute('aria-labelledby','glass-publish-title');
 dialog.innerHTML='<div class="mode-dialog"><p class="step-kicker">HOSTED README IMAGE</p><h2 id="glass-publish-title">Publish this orb?</h2><p>Anyone with the link can see this PNG, including on GitHub. Don’t publish personal or sensitive information. Cloudflare Turnstile checks this action; you do not need an account.</p><p><a href="#hosting-privacy" id="glass-privacy-link">Privacy and removal</a></p><div id="glass-verification-widget"></div><p id="glass-publish-status" role="status" aria-live="polite"></p><div class="result-actions"><button type="button" id="glass-confirm-publish" class="btn primary">Publish publicly</button><button type="button" id="glass-retry-publish" class="btn ghost" hidden>Publish again</button><button type="button" id="glass-cancel-publish" class="btn ghost">Cancel</button></div></div>';
 panel.append(dialog);
 const submit=lookup('glass-confirm-publish'),retry=lookup('glass-retry-publish'),cancel=lookup('glass-cancel-publish'),widget=lookup('glass-verification-widget'),status=lookup('glass-publish-status');
 let capturing=false,posting=false,operation=null,publishKind='png';
 const animated=ANIMATED_EXPORT?bindAnimationControls(panel,()=>{publishKind='gif';resetDialog();dialog.querySelector('h2').textContent='Publish this animated orb?';dialog.querySelector('.mode-dialog > p:nth-of-type(2)').textContent='Anyone with the link can see your looping GIF. Never publish sensitive information. Cloudflare checks this action. No account needed.';dialog.showModal();submit.focus();}):null;
 function resetDialog(){status.textContent=publishKind==='gif'&&animated?.pending()?'Check the previous publication before trying again.':'';status.removeAttribute('data-error');submit.disabled=false;cancel.disabled=false;retry.hidden=true;submit.textContent=publishKind==='gif'&&animated?.pending()?'Check hosted link':'Publish publicly';}
 function cancelOperation(){const prior=operation;operation=null;prior?.abort();posting=false;resetDialog();}
 // Context loss, profile edits and teardown must always release the modal, even
 // while an upload is in flight. Only this dialog owns its controller.
 clearPublicPublish=()=>{const interrupted={wasOpen:dialog.open,wasPosting:posting};cancelOperation();if(dialog.open)dialog.close();return interrupted;};
 function dismiss(){if(!posting){cancelOperation();dialog.close();}}
 cancel.addEventListener('click',dismiss);
 dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss();});
 dialog.addEventListener('close',()=>{if(!dialog.open)cancelOperation();});
 lookup('glass-privacy-link').addEventListener('click',event=>{if(posting){event.preventDefault();return;}dismiss();const details=$('hosting-privacy');if(details)details.open=true;});
 async function capture(){
  if(!glass||capturing||animated?.busy())return null;
  if(glassBlob)return glassBlob;
  const instance=glass,revision=++glassGeneration;capturing=true;bake.disabled=true;download.disabled=true;
  try{
   fancyGalleryController?.release();
   const blob=await instance.freeze();
   if(!isCurrentGlassCapture(revision,instance,glassGeneration,glass))return null;
   glassBlob=blob;return blob;
  }catch{if(revision===glassGeneration)announce('Could not capture your orb. Try again or switch to an original orb.',true);return null;}
  finally{capturing=false;if(revision===glassGeneration){bake.disabled=false;download.disabled=false;}}
 }
 download.disabled=false;
 download.addEventListener('click',async()=>{const blob=await capture();if(blob){save(blob,profile.login+'-'+FANCY_PRESETS[preferredPreset][0].toLowerCase()+(transparent?'-glass-transparent.png':'-glass.png'));announce('PNG downloaded. Nothing was uploaded.');}});
 bake.addEventListener('click',async()=>{const blob=await capture();if(!blob||!dialog.isConnected)return;publishKind='png';resetDialog();dialog.querySelector('h2').textContent='Publish this orb?';dialog.querySelector('.mode-dialog > p:nth-of-type(2)').textContent='Anyone with the link can see this PNG, including on GitHub. Don’t publish personal or sensitive information. Cloudflare Turnstile checks this action; you do not need an account.';dialog.showModal();submit.focus();});

 async function submitPublish(retryIntent=false){
  const kind=publishKind,blob=kind==='gif'?animated?.packet():glassBlob;
  if(submit.disabled||!blob||!dialog.open)return;
  const instance=glass,revision=glassGeneration,hadPending=kind==='gif'&&Boolean(animated.pending());
  operation?.abort();const controller=new AbortController();operation=controller;
  const current=()=>operation===controller&&!controller.signal.aborted&&dialog.open&&isCurrentGlassCapture(revision,instance,glassGeneration,glass);
  const finishGif=path=>{posting=false;operation=null;dialog.close();animated.published(location.origin+path);announce('Your public animated README image is ready.');};
  submit.disabled=true;retry.hidden=true;submit.textContent='Verifying...';status.textContent='Checking your browser. Complete the challenge if it appears.';status.removeAttribute('data-error');
  try{
   const {verifyGlassPublisher,publishFailureMessage,gifContentIdentity,confirmHostedGif,publishGifPacket}=await import('./turnstile-client.mjs');
   if(!current())return;
   let identity;
   if(kind==='gif'){
    identity=await gifContentIdentity(animated.localBlob());if(!current())return;
    if(animated.pending()){
     submit.textContent='Checking...';status.textContent='Checking whether your previous publish completed. No upload is being made.';
     const outcome=await confirmHostedGif(identity,{signal:controller.signal});if(!current())return;
     if(outcome==='found'){finishGif(identity.path);return;}
     if(!retryIntent||outcome!=='absent'){
      status.textContent=outcome==='absent'?'No hosted link confirmed yet. You can check again or explicitly publish again, which may use another upload allowance.':'No hosted link confirmed yet. Check again later or download your GIF.';
      retry.hidden=outcome!=='absent';return;
     }
    }
   }
   status.textContent='Checking your browser. Complete the challenge if it appears.';submit.textContent='Verifying...';
   const token=await verifyGlassPublisher(widget,{signal:controller.signal,kind});
   if(!current())return;
   posting=true;cancel.disabled=true;submit.textContent='Publishing...';status.textContent='Publishing your '+kind.toUpperCase()+'.';
   if(kind==='gif'){
    animated.markPending(identity);
    const path=await publishGifPacket(blob,identity,token,{signal:controller.signal,version:animated.version(),onConfirming:()=>{if(current()){submit.textContent='Confirming...';status.textContent='Checking whether your GIF was hosted. No upload is being repeated.';}}});
    if(current())finishGif(path);return;
   }
   const response=await fetch('/glass',{method:'POST',headers:{'Content-Type':'image/png','X-Orbprint-Turnstile':token},body:blob,signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
   if(!current())return;
   if(!response.ok)throw Error(publishFailureMessage(kind,response.status));
   const data=await response.json();
   if(!current())return;
   if(typeof data?.path!=='string'||!/^\/glass\/[a-f0-9]{64}\.png$/.test(data.path))throw Error('Could not read the published image link.');
   glassUrl=location.origin+data.path;lookup('glass-markdown').value=ANIMATED_EXPORT?glassLinkedMarkdown(glassUrl):readmeImageEmbed(glassUrl);
   lookup('open-glass').href=glassUrl;lookup('open-glass').hidden=false;bake.hidden=true;lookup('copy-glass').hidden=false;
   posting=false;operation=null;dialog.close();lookup('copy-glass').focus();announce('Your public README image is ready.');
  }catch(err){
   if(current()&&err.name!=='AbortError'){
    if(kind==='gif'&&err.definite&&!hadPending)animated.markPending(null);
    if(kind==='gif'&&err.ambiguous)retry.hidden=true;
    status.textContent=err.name==='TimeoutError'?'Could not confirm publishing. Try again or download your '+kind.toUpperCase()+'.':err.message;status.setAttribute('data-error','');
   }
  }finally{
   if(operation===controller){operation=null;posting=false;submit.disabled=false;cancel.disabled=false;submit.textContent=kind==='gif'&&animated.pending()?'Check hosted link':'Try publishing again';}
  }
 }
 submit.addEventListener('click',()=>submitPublish());
 retry.addEventListener('click',()=>submitPublish(true));
}


function glassLinkedMarkdown(image){return readmeImageEmbed(image,orbRecipe(location.origin,profile,answers,{preset:preferredPreset,transparent}));}
function bindAnimationControls(panel,onPublish){
 const gifFileName=transparent?'orbprint-transparent.gif':'orbprint.gif';
 const box=document.createElement('section');box.className='animated-export';box.innerHTML='<p class="step-kicker">ANIMATED README</p><p class="desc">Create a looping GIF of your orb, then publish it to get a working GitHub README image link. Nothing is uploaded until you confirm. Static PNG remains available for reduced motion.</p><div class="result-actions"><button id="make-gif" type="button" class="btn ghost">Create animated GIF</button><button id="cancel-gif" hidden type="button" class="btn ghost">Cancel capture</button></div><p id="gif-status" class="small" role="status"></p><div id="gif-actions" hidden><p id="gif-instructions" class="small"></p><div class="result-actions"><button id="publish-gif" type="button" class="btn primary">Publish GIF for GitHub</button><button id="check-gif" type="button" class="btn ghost">Check hosted link</button></div><div id="gif-hosted" hidden><label for="gif-markdown">Hosted GIF README markup</label><textarea id="gif-markdown" rows="3" readonly spellcheck="false"></textarea><div class="result-actions"><button id="copy-gif" type="button" class="btn primary" disabled>Copy hosted GIF Markdown</button><a id="open-gif" class="text-btn" hidden target="_blank" rel="noopener">Open hosted GIF</a></div></div><details class="readme-detail" id="gif-local-options"><summary>Download GIF instead (local file)</summary><p class="small">Save the GIF, then upload it to the same GitHub repository folder as README.md. The local-file snippet does not work until that file is committed.</p><button id="download-gif" type="button" class="btn ghost">Download GIF</button><div id="gif-local-ready" hidden><p class="small"><strong>Upload '+gifFileName+' beside README.md first.</strong> Keep the filename exactly '+gifFileName+', then paste this local-file markup.</p><label for="gif-local-markdown">Local-file README markup</label><textarea id="gif-local-markdown" rows="3" readonly spellcheck="false"></textarea><button id="copy-local-gif" type="button" class="btn ghost" disabled>Copy local-file GIF Markdown</button></div></details></div>';
 panel.append(box);
 const find=id=>box.querySelector('#'+id),make=find('make-gif'),cancel=find('cancel-gif'),actions=find('gif-actions'),status=find('gif-status'),field=find('gif-markdown');
 let controller=null,result=null,hostedUrl='',pendingIdentity=null,previousSave=false,downloadRequested=false;
 const localField=find('gif-local-markdown'),localCopy=find('copy-local-gif'),hostedCopy=find('copy-gif');
 const finish=()=>{make.disabled=false;cancel.hidden=true;panel.querySelector('#save-glass').disabled=previousSave;panel.querySelector('#bake-glass').disabled=false;panel.querySelector('#resume-glass').disabled=false;};
 const resetOutputs=()=>{field.value='';localField.value='';hostedCopy.disabled=true;localCopy.disabled=true;find('gif-hosted').hidden=true;find('gif-local-ready').hidden=true;find('gif-local-options').open=false;find('open-gif').hidden=true;find('open-gif').removeAttribute('href');actions.hidden=true;};
 clearAnimatedExport=()=>{if(controller){controller.abort();controller=null;finish();}result=null;hostedUrl='';pendingIdentity=null;downloadRequested=false;resetOutputs();};
 getAnimatedExportState=()=>result?{result,hostedUrl,pendingIdentity,downloadRequested}:null;
 const showLocal=()=>{localField.value=downloadRequested?glassLinkedMarkdown('./'+gifFileName):'';localCopy.disabled=!downloadRequested;find('gif-local-ready').hidden=!downloadRequested;};
 const showResult=()=>{const confirmed=Boolean(hostedUrl);field.value=confirmed?glassLinkedMarkdown(hostedUrl):'';hostedCopy.disabled=!confirmed;find('gif-hosted').hidden=!confirmed;const link=find('open-gif');if(confirmed){link.href=hostedUrl;link.hidden=false;}else{link.hidden=true;link.removeAttribute('href');}find('gif-instructions').textContent=confirmed?'Your hosted GIF is ready. Copy the markup and paste it directly into your GitHub README.':'Your GIF is on this device only. Publish it to get a public image link for GitHub. If you previously published this exact GIF, check the hosted link instead.';actions.hidden=false;showLocal();status.textContent=confirmed?'Hosted animated GIF ready.':pendingIdentity?'Previous publication not confirmed. Check the hosted link before publishing again, or download your GIF.':'Local GIF ready ('+Math.round(result.blob.size/1024)+' KiB). Not published.';find('publish-gif').hidden=confirmed;find('publish-gif').textContent=pendingIdentity?'Check previous publication':'Publish GIF for GitHub';find('check-gif').textContent=confirmed?'Verify hosted link':'Check hosted link';};
 restoreAnimatedExportState=saved=>{result=saved.result;hostedUrl=saved.hostedUrl;pendingIdentity=saved.pendingIdentity??null;downloadRequested=Boolean(saved.downloadRequested);showResult();};
 make.addEventListener('click',async()=>{
  if(controller||!glass||panel.querySelector('#bake-glass').disabled)return;
  const instance=glass,ctl=new AbortController();controller=ctl;result=null;hostedUrl='';pendingIdentity=null;downloadRequested=false;resetOutputs();make.disabled=true;cancel.hidden=false;previousSave=panel.querySelector('#save-glass').disabled;panel.querySelector('#save-glass').disabled=true;panel.querySelector('#bake-glass').disabled=true;panel.querySelector('#resume-glass').disabled=true;
  status.textContent='Capturing the animation locally...';
  try{
   fancyGalleryController?.release();
   const captured=await instance.captureAnimation({signal:ctl.signal,onProgress:(done,total)=>{if(controller===ctl)status.textContent='Creating animation: '+Math.round(done/total*100)+'%';}});
   if(controller!==ctl||instance!==glass)return;
   result=captured;showResult();
  }catch(err){if(controller===ctl)status.textContent=err.name==='AbortError'?'Capture canceled.':'Could not capture GIF. Your static image remains available.';}
  finally{if(controller===ctl){controller=null;finish();}}
 });
 cancel.addEventListener('click',()=>controller?.abort());
 find('download-gif').addEventListener('click',()=>{if(!result)return;save(result.blob,gifFileName);downloadRequested=true;showLocal();status.textContent='Download requested. Save and commit '+gifFileName+' beside README.md before using the local-file markup.';});
 find('publish-gif').addEventListener('click',()=>{if(!result||controller)return;if(hostedUrl){find('copy-gif').focus();return;}onPublish();});
 find('check-gif').addEventListener('click',async()=>{
  if(!result||controller)return;const captured=result,instance=glass,ctl=new AbortController();controller=ctl;const check=find('check-gif');check.disabled=true;make.disabled=true;find('publish-gif').disabled=true;status.textContent='Checking for this exact hosted GIF. Nothing is being uploaded.';
  try{const {gifContentIdentity,confirmHostedGif}=await import('./turnstile-client.mjs');const identity=await gifContentIdentity(captured.blob);const found=await confirmHostedGif(identity,{signal:ctl.signal});if(controller!==ctl||captured!==result||instance!==glass)return;if(found==='found'){hostedUrl=location.origin+identity.path;pendingIdentity=null;showResult();find('copy-gif').focus();}else{if(found==='absent'&&hostedUrl){hostedUrl='';showResult();}status.textContent=hostedUrl?'Could not recheck your previously confirmed hosted link. Try again later.':'No hosted link confirmed yet. Check again later, or publish explicitly if you have not already done so.';}}
  catch(err){if(controller===ctl&&err.name!=='AbortError')status.textContent='Could not confirm the hosted link. Download your GIF or check again later.';}
  finally{if(controller===ctl){controller=null;check.disabled=false;make.disabled=false;find('publish-gif').disabled=false;}}
 });
 hostedCopy.addEventListener('click',async()=>{if(!result||!hostedUrl||!field.value)return;try{await navigator.clipboard.writeText(field.value);status.textContent='Hosted GIF Markdown copied. Paste it into your README.';}catch{field.focus();field.select();status.textContent='Hosted GIF markup selected. Copy it using your keyboard.';}});
 localCopy.addEventListener('click',async()=>{if(!result||!downloadRequested||!localField.value)return;try{await navigator.clipboard.writeText(localField.value);status.textContent='Local-file markup copied. Commit '+gifFileName+' beside README.md before using it.';}catch{localField.focus();localField.select();status.textContent='Local-file markup selected. Commit '+gifFileName+' beside README.md first.';}});
 return {busy:()=>Boolean(controller),packet:()=>result?.packet,version:()=>result?.version??1,localBlob:()=>result?.blob,pending:()=>pendingIdentity,markPending:identity=>{pendingIdentity=identity;if(result)showResult();},published:url=>{hostedUrl=url;pendingIdentity=null;showResult();find('copy-gif').focus();}};
}

const galleryInfo=[
 ['interfaces','nova-labs','0','fluid','balanced'],['systems','atlas-labs','4','quiet','subtle'],['experiments','lyra-labs','3','charged','statement'],['tools','sol-labs','3','fluid','statement'],
 ['eclipse','umbra-labs','4','quiet','subtle'],['magnetic','vela-labs','0','charged','statement'],['crystal','crystal-labs','0','fluid','balanced'],['tide','tide-labs','2','fluid','balanced'],
 ['iris','iris-labs','3','charged','balanced'],['nova','nova-crown','1','fluid','balanced'],['resonance','resonance-labs','4','fluid','balanced'],['binary','binary-labs','0','fluid','balanced'],
 ['prism','prism-labs','3','fluid','balanced'],['aurora','aurora-labs','2','quiet','statement'],['helix','helix-labs','0','fluid','balanced'],['comet','comet-labs','4','charged','statement'],
 ['fractal','fractal-labs','2','fluid','balanced'],['nebula','nebula-labs','3','quiet','statement'],['pulse','pulse-labs','1','charged','balanced'],['mosaic','mosaic-labs','0','fluid','balanced'],['obsidian','obsidian-labs','4','charged','statement'],['opal','opal-labs','3','fluid','balanced'],['frost','frost-labs','0','quiet','statement'],['chrono','chrono-labs','4','fluid','statement'],['biolume','biolume-labs','2','fluid','balanced'],['mirage','mirage-labs','3','fluid','statement']
];
function mountGallery(id,i){const el=$(id);if(!el||el.dataset.mounted==='true')return;const [build,login,atmosphere,flow,presence]=galleryInfo[i];el.innerHTML=namespaceSvg(renderOrb({...DEMO,id:DEMO.id+i*13,login},undefined,false,{build,atmosphere,flow,presence},{interactive:true}),id);el.dataset.mounted='true';}
mountGallery('hero-orb',0);mountGallery('how-orb',1);
const galleryObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){const i=Number(entry.target.dataset.index);mountGallery(entry.target.id,i);galleryObserver.unobserve(entry.target);}},{rootMargin:'300px'});
for(let i=0;i<galleryInfo.length;i++){const el=$('sample-'+i);el.dataset.index=String(i);el.closest('article').dataset.family=groups[galleryInfo[i][0]];galleryObserver.observe(el);}
const galleryFilters=document.querySelector('#gallery-filters');
galleryFilters.addEventListener('click',e=>{const b=e.target.closest('[data-filter]');if(!b)return;galleryFilters.querySelectorAll('button').forEach(item=>item.setAttribute('aria-pressed',String(item===b)));document.querySelectorAll('.gallery-grid:not(.fancy-grid) article').forEach(el=>{el.hidden=b.dataset.filter!=='all'&&el.dataset.family!==b.dataset.filter;});});
renderStage();
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let motionPaused=false;
const targets=[...document.querySelectorAll('#hero-orb,#how-orb,#orb,.gallery-orb')];
const observers=new IntersectionObserver(entries=>{for(const entry of entries)entry.target.dataset.inview=String(entry.isIntersecting);},{threshold:0.03});
function applyMotion(){
 queueMicrotask(()=>{glass?.sync();fancyGalleryController?.sync();});
 const halted=motionPaused||reduced.matches||document.hidden;
 document.body.dataset.motionPaused=String(halted);
 if(halted)targets.forEach(resetMotion);
}
reduced.addEventListener('change',applyMotion);document.addEventListener('visibilitychange',applyMotion);
function resetMotion(el){el.style.removeProperty('--tilt-x');el.style.removeProperty('--tilt-y');el.style.removeProperty('--turn');el.dataset.interacting='false';}
function attachMotion(el){
 el.classList.add('interactive-orb');el.tabIndex=0;el.setAttribute('role','group');el.setAttribute('aria-label','Interactive orb preview — use arrow keys to turn; Escape resets; M toggles website motion');el.setAttribute('aria-keyshortcuts','M');
 observers.observe(el);let pending=null,raf=0,drag=null,kx=0,ky=0;
 function update(x,y,z){pending=[x,y,z];if(raf)return;raf=requestAnimationFrame(()=>{raf=0;if(!pending||motionPaused||reduced.matches||document.hidden)return;const [a,b,c]=pending;el.dataset.interacting='true';el.style.setProperty('--tilt-x',a.toFixed(1)+'deg');el.style.setProperty('--tilt-y',b.toFixed(1)+'deg');el.style.setProperty('--turn',c.toFixed(1)+'deg');});}
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
 el.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')drag={x:e.clientX,y:e.clientY};});
 el.addEventListener('pointermove',e=>{
  if(motionPaused||reduced.matches||document.hidden)return;
  const r=el.getBoundingClientRect();if(!r.width||!r.height)return;
  if(e.pointerType==='touch'){if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dy)>Math.abs(dx)*1.3)return;update(clamp(-dy*.08,-8,8),clamp(dx*.13,-15,15),clamp(dx*.2,-36,36));}
  else{const x=clamp((e.clientX-r.left)/r.width-.5,-.5,.5),y=clamp((e.clientY-r.top)/r.height-.5,-.5,.5);update(-y*18,x*24,x*48);}
 });
 function clear(){drag=null;pending=null;if(raf){cancelAnimationFrame(raf);raf=0;}kx=0;ky=0;resetMotion(el);}
 for(const ev of ['pointerleave','pointercancel','pointerup','blur'])el.addEventListener(ev,clear);
 el.addEventListener('keydown',e=>{if(e.target===el&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey&&!e.repeat&&e.key.toLowerCase()==='m'){if(!reduced.matches){e.preventDefault();motionPaused=!motionPaused;applyMotion();$('motion-status').textContent=motionPaused?'Website motion off.':'Website motion on.';}return;}if(motionPaused||reduced.matches)return;if(e.key==='Escape'||e.key==='Home'){clear();return}const deltas={ArrowLeft:[-4,0],ArrowRight:[4,0],ArrowUp:[0,4],ArrowDown:[0,-4]};if(!deltas[e.key])return;e.preventDefault();const [dx,dy]=deltas[e.key];kx=clamp(kx+dx,-16,16);ky=clamp(ky+dy,-10,10);update(ky,kx,kx*2);});
}
targets.forEach(attachMotion);applyMotion();initCollectionGallery();
if(ANIMATED_EXPORT&&/^#(?:orb|loop|glass)=/.test(location.hash)){try{const recipe=parseOrbRecipe(location.hash);if(recipe.kind==='glass'&&!GLASS_ENABLED)throw Error('Glass unavailable');profile=recipe.profile;answers=recipe.answers;transparent=recipe.transparent;animatedEmbed=recipe.animated;preferredCollection=recipe.kind==='glass'?'glass':'vector';preferredPreset=recipe.preset??0;stage=maxStage;reveal();announce('Matching public orb snapshot restored.');}catch{announce('This orb recipe is invalid or unavailable. Create a new orb instead.',true,$('hero-status'));}}
if(location.hostname==='127.0.0.1'&&new URLSearchParams(location.search).has('verify-export')){
 (async()=>{try{const results=[];for(const art of [false,true]){const svg=new Blob([renderOrb(profile,undefined,!art,answers,{badge:true})],{type:'image/svg+xml'});const parsed=new DOMParser().parseFromString(await svg.text(),'image/svg+xml');if(parsed.querySelector('parsererror'))throw Error('Invalid SVG');const png=await encodePng(svg),data=new Uint8Array(await png.arrayBuffer()),view=new DataView(data.buffer);if(data[0]!==137||String.fromCharCode(...data.slice(1,4))!=='PNG'||view.getUint32(16)!==960||view.getUint32(20)!==(art?992:1000))throw Error('Invalid PNG');results.push('SVG '+svg.size+' / PNG '+png.size+' bytes, 960×'+(art?992:1000));}announce('Export self-test PASSED: '+results.join('; ')+'. No downloads.');}catch(e){announce('Export self-test FAILED: '+e.message,true);}})();
}
