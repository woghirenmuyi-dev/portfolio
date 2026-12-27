import {test} from 'node:test';
import assert from 'node:assert/strict';
import {focusPlan, weekLoad, estimateMinutes} from '../public/focus.js';
const now = new Date('2026-12-07T09:00');
test('focus plan fits budget, prioritizes urgent tasks and excludes scheduled work',()=>{
 const tasks=[{id:'a',due:'2026-12-07',priority:3,minutes:40},{id:'b',minutes:25},{id:'c',minutes:20,status:'Done'},{id:'d',minutes:5,start:'2026-12-07T13:00'},{id:'e',minutes:15}];
 const plan=focusPlan(tasks,60,now);assert.deepEqual(plan.chosen.map(x=>x.task.id),['a','e']);assert.equal(plan.remaining,5);
});
test('week load merges overlaps, splits midnight and keeps deadlines distinct',()=>{
 const tasks=[{start:'2026-12-07T23:00',end:'2026-12-08T01:00'},{start:'2026-12-07T22:30',end:'2026-12-07T23:30'},{due:'2026-12-08',minutes:45}];
 const week=weekLoad(tasks,now);assert.equal(week[0].booked,90);assert.equal(week[1].booked,60);assert.equal(week[1].unscheduled,45);assert.equal(week[1].due,1);
});
test('invalid durations use a consistent default',()=>assert.equal(estimateMinutes({minutes:-1,difficulty:3}),60));
