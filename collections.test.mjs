import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FANCY_PRESETS,fancyPresetSpec,renderFancyThumbnails} from './glass.mjs';
import {DEMO,DEFAULT_ANSWERS} from './core.mjs';
test('all 11 upstream preset names, exact source palettes, densities and unique original phases remain represented',()=>{
 assert.deepEqual(FANCY_PRESETS.map(p=>p[0]),['Aster','Vesper','Fathom','Serein','Nacre','Morrow','Cinder','Lumen','Nocturne','Halcyon','Ember']);
 assert.deepEqual(FANCY_PRESETS.slice(0,2).map(p=>p.slice(1,5)),[['#6d8cff','#c7b8ff','#9de5ff',.24],['#846bff','#e19bff','#ff94d7',.30]]);
 const all=FANCY_PRESETS.map((p,i)=>fancyPresetSpec(i));
 assert.equal(new Set(all.map(s=>s.phase)).size,11);assert.equal(new Set(all.map(s=>s.palette.join(','))).size,11);
 all.forEach((s,i)=>{assert.equal(s.density,FANCY_PRESETS[i][4]);assert.equal(s.phase,(i*17.13+4.7)*.73+s.name.length*.13);assert.ok(s.arch>=0&&s.arch<4);});
});
test('personalization retains original palette and archetype, validates preset index and uses unique stable phase',()=>{
 for(let i=0;i<11;i++){const p=fancyPresetSpec(i,DEMO,DEFAULT_ANSWERS),q=fancyPresetSpec(i,{...DEMO,id:DEMO.id+1},DEFAULT_ANSWERS);assert.deepEqual(p.palette,q.palette);assert.equal(p.arch,q.arch);assert.notEqual(p.phase,q.phase);assert.deepEqual(p,fancyPresetSpec(i,DEMO,DEFAULT_ANSWERS));}
 for(const v of [-1,11,1.5,'0',NaN])assert.throws(()=>fancyPresetSpec(v));
});
test('all canonical Fancy previews are pre-baked distinct actual PNGs, no browser/GPU needed to load them',()=>{
 const thumbs=renderFancyThumbnails();assert.equal(thumbs.length,11);assert.equal(new Set(thumbs).size,11);for(const src of thumbs){assert.match(src,/^data:image\/png;base64,/);const png=Buffer.from(src.split(',')[1],'base64');assert.equal(png.readUInt32BE(16),180);assert.equal(png.readUInt32BE(20),180);}
});