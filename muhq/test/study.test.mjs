import {test} from 'node:test';import assert from 'node:assert/strict';
import {adaptiveStudyPlan,studyEffort,studyTarget,creditedMinutes} from '../public/study.js';
const now=new Date(2026,11,21,10),settings={studyHours:2,studyStart:'16:00'};
const task={id:'a',title:'Algorithms Midterm',category:'School',due:'2026-12-24',status:'To do'};
test('D2L exam workload uses differentiated effort and prioritizes due prep',()=>{
 const p=adaptiveStudyPlan([task],settings,now);assert.equal(studyEffort(task),180);assert.equal(p.remaining,180);assert.equal(p.suggested,180);assert.ok(p.blocks.every(t=>t.start<'2026-12-25'&&t.studyFor==='a'));
});
test('completed study earns actual credit and missed blocks are rescheduled',()=>{
 const done={studyFor:'a',status:'Done',actualMinutes:35,completedOn:'2026-12-21',start:'2026-12-21T08:00',end:'2026-12-21T09:00'};
 const missed={studyFor:'a',status:'To do',start:'2026-12-20T16:00',end:'2026-12-20T17:00'};
 const p=adaptiveStudyPlan([task,done,missed],settings,now);assert.equal(p.remaining,145);assert.equal(p.missed,60);assert.equal(p.thisWeek,35);assert.equal(p.suggested,145);
});
test('future blocks count as planned, not completed; no double booking',()=>{
 const block={studyFor:'a',status:'To do',start:'2026-12-21T16:00',end:'2026-12-21T17:00'};
 const p=adaptiveStudyPlan([task,block],settings,now);assert.equal(p.remaining,180);assert.equal(p.planned,60);assert.equal(p.suggested,120);assert.ok(p.blocks.every(t=>t.start>='2026-12-21T17:00'));
});
test('readiness adjusts target; completed deadline removes prep; skip records no time',()=>{
 assert.equal(studyTarget({...task,studyConfidence:'needs-more'}),270);assert.equal(studyTarget({...task,studyConfidence:'ready'}),120);
 assert.equal(creditedMinutes({studyFor:'a',status:'Done',actualMinutes:0,start:'2026-12-21T16:00',end:'2026-12-21T17:00'}),0);
 assert.equal(adaptiveStudyPlan([{...task,status:'Done'}],settings,now).remaining,0);
});
test('plans stay outside work and respect exam cutoff, with honest capacity shortfall',()=>{
 const work={start:'2026-12-21T16:00',end:'2026-12-21T18:00',category:'Work'};
 const p=adaptiveStudyPlan([{...task,due:'2026-12-21',deadlineAt:'2026-12-21T19:00'},work],settings,now);
 assert.equal(p.suggested,60);assert.equal(p.shortfall,120);assert.equal(p.blocks[0].start,'2026-12-21T18:00');
});
