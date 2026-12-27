import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultRoutine,normalizeRoutine,routineForDate,setRoutineDone} from '../public/routine.js';
test('routine shows only the items scheduled for that day',()=>{
 const r=defaultRoutine();
 assert.equal(routineForDate(r,'2026-12-21').length,7);
 assert.equal(routineForDate(r,'2026-12-20').length,5);
});
test('completion is tracked by date and does not carry over',()=>{
 const r=defaultRoutine();
 setRoutineDone(r,'2026-12-21','plan',true);
 assert.equal(routineForDate(r,'2026-12-21').find(i=>i.id==='plan').done,true);
 assert.equal(routineForDate(r,'2026-12-22').find(i=>i.id==='plan').done,false);
 setRoutineDone(r,'2026-12-21','plan',false);
 assert.deepEqual(r.completed,{});
});
test('normalization keeps valid custom items and removes deleted completion IDs',()=>{
 const r=normalizeRoutine({items:[{id:'a',title:'Read',period:'Morning',frequency:'Daily'},{id:'a',title:'Duplicate',period:'Morning',frequency:'Daily'}],completed:{'2026-12-21':['a','deleted','a'],'bad-date':['a']}});
 assert.equal(r.items.length,1);
 assert.deepEqual(r.completed,{'2026-12-21':['a']});
 assert.equal(normalizeRoutine({items:[]}).items.length,0);
});
test('starter template is migrated into older planner state',()=>{
 assert.equal(normalizeRoutine(undefined).items.length,7);
});
