import {test} from 'node:test';import assert from 'node:assert/strict';
import {parseQuickTask,postponeToTomorrow,countTodayTasks} from '../public/quick-add.js';
const now=new Date(2026,11,21,10);
test('natural quick capture extracts a weekday and workspace',()=>{
 const t=parseQuickTask('Pay rent next Friday #bills','Personal',now);
 assert.deepEqual(t,{title:'Pay rent',category:'bills',due:'2027-01-01',start:'',end:''});
});
test('handles date and time with two-hour default appointment',()=>{
 const t=parseQuickTask('Study at 5pm tomorrow #school','Personal',now);
 assert.equal(t.title,'Study');assert.equal(t.start,'2026-12-22T17:00');assert.equal(t.end,'2026-12-22T19:00');assert.equal(t.category,'school');
});
test('explicit date and 24-hour time cross midnight correctly',()=>{
 const t=parseQuickTask('Finish mix 2026-12-30 at 23:30','Music',now);
 assert.equal(t.due,'2026-12-30');assert.equal(t.end,'2026-12-31T01:30');
});
test('ordinary text is left as an undated task',()=>assert.equal(parseQuickTask('Send portfolio to recruiter','Work',now).title,'Send portfolio to recruiter'));
test('push to tomorrow keeps scheduled time and duration',()=>{
 const t=postponeToTomorrow({due:'2026-12-20',start:'2026-12-20T17:00',end:'2026-12-20T19:30'},now);
 assert.equal(t.due,'2026-12-22');assert.equal(t.start,'2026-12-22T17:00');assert.equal(t.end,'2026-12-22T19:30');
});
test('tab count deduplicates tasks due and scheduled today, excluding completed ones',()=>{
 assert.equal(countTodayTasks([{due:'2026-12-21',start:'2026-12-21T11:00',status:'To do'},{due:'2026-12-21',status:'Done'},{start:'2026-12-21T19:00',status:'In progress'}],'2026-12-21'),2);
});

test('this Friday is in the current calendar week; next Friday is in the following week',()=>{
 assert.equal(parseQuickTask('Pay rent this Friday','Personal',now).due,'2026-12-25');
 assert.equal(parseQuickTask('Pay rent Friday','Personal',now).due,'2026-12-25');
 assert.equal(parseQuickTask('Pay rent next Friday','Personal',now).due,'2027-01-01');
});
test('explicit next weekday uses the following Monday–Sunday calendar week',()=>{
 const sunday=new Date(2026,11,27,10);
 assert.equal(parseQuickTask('Start studying next Monday','School',sunday).due,'2026-12-28');
 assert.equal(parseQuickTask('Send application next Friday','Work',sunday).due,'2027-01-01');
 assert.equal(parseQuickTask('Send application this Friday','Work',sunday).due,'2026-12-25');
});

test('next week means seven calendar days from today, including month and year boundaries',()=>{
 assert.deepEqual(parseQuickTask('Meet Nic next week at 4pm #work','Personal',new Date(2026,11,27,10)),{title:'Meet Nic',category:'work',due:'2027-01-03',start:'2027-01-03T16:00',end:'2027-01-03T18:00'});
 assert.equal(parseQuickTask('Study next week','School',new Date(2026,11,23,10)).due,'2026-12-30');
 assert.equal(parseQuickTask('Study NEXT   WEEK','School',new Date(2027,2,10,10)).due,'2027-03-17');
});

test('automatic workspace recognizes natural task titles; explicit workspace wins',()=>{
 assert.equal(parseQuickTask('Gym tomorrow at 6pm','Auto',now).category,'Gym');
 assert.equal(parseQuickTask('Study algorithms next week','Auto',now).category,'School');
 assert.equal(parseQuickTask('Record vocals at 8pm','Auto',now).category,'Music');
 assert.equal(parseQuickTask('Meet Nic tomorrow','Auto',now).category,'Work');
 assert.equal(parseQuickTask('Pay rent','Auto',now).category,'Personal');
 assert.equal(parseQuickTask('Gym tomorrow #Personal','Auto',now).category,'Personal');
 assert.equal(parseQuickTask('Study music theory','School',now).category,'School');
});
