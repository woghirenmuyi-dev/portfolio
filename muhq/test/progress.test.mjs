import {test} from 'node:test';import assert from 'node:assert/strict';
import {applyCompletion,normalizeGoals,shiftProgressPeriod,progressSummary} from '../public/progress.js';
import {nextOccurrence} from '../public/planner.js';
test('record date only when a task is marked done; undo clears the date',()=>{
 const completed=applyCompletion({id:'a',status:'Done'},'To do','2026-12-21');
 assert.equal(completed.completedOn,'2026-12-21');
 assert.equal(applyCompletion(completed,'Done','2026-12-22').completedOn,'2026-12-21');
 assert.equal(applyCompletion({...completed,status:'To do'},'Done','2026-12-22').completedOn,undefined);
 assert.equal(applyCompletion({status:'Done'},'Done','2026-12-22').completedOn,undefined);
});
test('monthly summary uses local completion dates, distinct checkoffs and active days',()=>{
 const tasks=[
  {status:'Done',completedOn:'2026-12-02',category:'School'},
  {status:'Done',completedOn:'2026-12-14',category:'Work'},
  {status:'Done',completedOn:'2026-11-30',category:'Work'},
  {status:'Done',category:'Old'},
  {status:'To do',completedOn:'2026-12-05'}
 ];
 const routine={completed:{'2026-12-02':['a','b','a'],'2026-12-03':['a'],'2026-11-30':['a']}};
 const r=progressSummary(tasks,routine,'2026-12');
 assert.equal(r.tasks,2);assert.equal(r.routine,3);assert.equal(r.activeDays,3);assert.equal(r.undated,1);
 assert.equal(r.bins[0].tasks,1);assert.equal(r.bins[1].tasks,1);assert.equal(r.bins[0].routine,3);
 assert.deepEqual(r.categories,[{name:'School',count:1},{name:'Work',count:1}]);
});
test('yearly summary keeps months separate and excludes other years',()=>{
 const r=progressSummary([{status:'Done',completedOn:'2026-01-01'},{status:'Done',completedOn:'2025-12-31'},{status:'Done',completedOn:'2026-12-21'}],{completed:{'2026-12-21':['x'],'2027-01-01':['x']}},'2026');
 assert.equal(r.tasks,2);assert.equal(r.routine,1);assert.equal(r.activeDays,2);
 assert.equal(r.bins[0].tasks,1);assert.equal(r.bins[11].tasks,1);
});
test('period shifting crosses year boundaries',()=>{
 assert.equal(shiftProgressPeriod('2026-01',-1),'2025-12');
 assert.equal(shiftProgressPeriod('2026-12',1),'2027-01');
 assert.equal(shiftProgressPeriod('2026',-1),'2025');
});
test('goal normalization rejects invalid period keys and bounds targets',()=>{
 assert.deepEqual(normalizeGoals({'2026-12':{tasks:10,routine:-3},'2026':{tasks:12.9,routine:999999},'oops':{tasks:8}}),{'2026-12':{tasks:10,routine:0},'2026':{tasks:12,routine:100000}});
});
test('next recurring task does not inherit its predecessor’s completion date',()=>{
 const next=nextOccurrence({id:'a',status:'Done',due:'2026-12-21',repeat:'daily',completedOn:'2026-12-21',subtasks:[]});
 assert.equal(next.completedOn,undefined);assert.equal(next.status,'To do');assert.equal(next.due,'2026-12-22');
});
