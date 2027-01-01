import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEMO,QUESTIONS,automaticStyle,normalizedAnswers} from './core.mjs';
test('automatic creation is deterministic, bounded and valid for both collections',()=>{
 const selections=new Set();for(let i=1;i<=150;i++){const profile={...DEMO,id:i,demo:false};const a=automaticStyle(profile);assert.deepEqual(a,automaticStyle(profile));assert.ok(['vector','glass'].includes(a.collection));assert.ok(a.preset>=0&&a.preset<11);assert.deepEqual(a.answers,normalizedAnswers(a.answers));assert.equal(a.answers.atmosphere,'auto');selections.add(a.collection);}
 assert.equal(selections.size,2);assert.deepEqual(automaticStyle(DEMO),automaticStyle({...DEMO,login:'renamed'}));
});