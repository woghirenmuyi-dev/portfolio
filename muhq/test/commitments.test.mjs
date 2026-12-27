import {test} from 'node:test';import assert from 'node:assert/strict';
import {commitmentKind,scheduledCommitment,commitmentLocked,commitmentOutcome,commitmentChanged,archiveCommitment,commitmentSummary} from '../public/commitments.js';
const gym={id:'g',title:'Upper body',category:'Gym',start:'2026-12-21T17:00',end:'2026-12-21T18:00',status:'To do'};
test('only scheduled intentional activities count, never imported exam deadlines or generic tasks',()=>{
 assert.equal(commitmentKind(gym),'Gym');assert.equal(scheduledCommitment(gym),true);
 assert.equal(scheduledCommitment({...gym,start:'',end:''}),false);
 assert.equal(commitmentKind({...gym,category:'School',calendarKind:'deadline',activity:'Study'}),'');
 assert.equal(commitmentKind({...gym,activity:'None'}),'');
});
test('two-hour cutoff and moved session history retain accountability',()=>{
 assert.equal(commitmentLocked(gym,new Date('2026-12-21T14:59')),false);
 assert.equal(commitmentLocked(gym,new Date('2026-12-21T15:00')),true);
 assert.equal(commitmentChanged(gym,{...gym,start:'2026-12-22T17:00',end:'2026-12-22T18:00'}),true);
 assert.equal(archiveCommitment(gym,'a','Late reschedule',new Date('2026-12-21T16:00')).outcome,'missed');
});
test('unconfirmed is not labeled missed; partial study and skips stay separate',()=>{
 const now=new Date('2026-12-21T20:00');assert.equal(commitmentOutcome(gym,now),'unconfirmed');
 assert.equal(commitmentOutcome({...gym,status:'Done'},now),'kept');
 const study={...gym,category:'School',studyFor:'s',status:'Done'};
 assert.equal(commitmentOutcome({...study,actualMinutes:30},now),'partial');
 assert.equal(commitmentOutcome({...study,actualMinutes:0},now),'missed');
});
test('monthly and yearly adherence separate categories and exclude future blocks',()=>{
 const tasks=[{...gym,status:'Done'},{...gym,id:'g2',start:'2026-12-20T17:00',end:'2026-12-20T18:00',commitmentOutcome:'missed',status:'Done'},{...gym,id:'g3',start:'2026-12-30T17:00',end:'2026-12-30T18:00'},{...gym,id:'m',category:'Music'}];
 const now=new Date('2026-12-21T20:00'),history=[archiveCommitment({...gym,start:'2026-11-21T17:00',end:'2026-11-21T18:00'},'old','Late cancellation',now)];
 const monthly=commitmentSummary(tasks,history,'2026-12',now);
 assert.equal(monthly.find(x=>x.activity==='Gym').percent,50);assert.equal(monthly.find(x=>x.activity==='Gym').upcoming,1);
 assert.deepEqual(monthly.find(x=>x.activity==='Gym').missedDays,['2026-12-20']);
 assert.equal(monthly.find(x=>x.activity==='Music').unconfirmed,1);
 assert.equal(commitmentSummary(tasks,history,'2026',now).find(x=>x.activity==='Gym').missed,2);
});
