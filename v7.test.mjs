import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEMO,QUESTIONS,DEFAULT_ANSWERS,NEW_FAMILIES,renderOrb,makeOrbToken,parseOrbToken} from './core.mjs';
import {createHash} from 'node:crypto';import {readFileSync} from 'node:fs';const expected=JSON.parse(readFileSync(new URL('./legacy-vector-hashes.json',import.meta.url),'utf8'));
test('all original V4/V6 choices retain byte-for-byte static/animated SVG and token compatibility',()=>{
 for(const [build] of QUESTIONS[0].choices.slice(0,20))for(const animated of [true,false]){const a={...DEFAULT_ANSWERS,build};assert.equal(createHash("sha256").update(renderOrb(DEMO,undefined,true,a,{animated})).digest("hex"),expected[build+"-"+animated].svg);assert.equal(makeOrbToken(DEMO,a,false,animated),expected[build+"-"+animated].token);}
});
test('six new dimensional material structures have distinctive safe version-five artwork',()=>{
 const art=NEW_FAMILIES.map(build=>{const a={...DEFAULT_ANSWERS,build},svg=renderOrb(DEMO,undefined,true,a);assert.match(svg,new RegExp('data-family="'+build+'"'));assert.doesNotMatch(svg,/NaN|undefined|<script/);assert.equal(parseOrbToken(makeOrbToken(DEMO,a)).version,5);assert.equal(svg,renderOrb(DEMO,undefined,true,a));assert.notEqual(svg,renderOrb({...DEMO,id:DEMO.id+1},undefined,true,a));return svg;});
 assert.equal(new Set(art).size,6);
 const raw=JSON.parse(Buffer.from(makeOrbToken(DEMO,{...DEFAULT_ANSWERS,build:'obsidian'}),'base64url').toString());raw[0]=4;assert.throws(()=>parseOrbToken(Buffer.from(JSON.stringify(raw)).toString('base64url')));
});