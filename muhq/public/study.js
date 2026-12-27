import {dateKey,localInput} from './planner.js';
import {estimateMinutes} from './focus.js';
import {commitmentKind,scheduledCommitment} from './commitments.js';

// Planning estimates, not grade predictions. A confirmed session earns credit;
// simply leaving a study block on the calendar never counts as studying.
export function studyEffort(task){
 const custom=Number(task.minutes);
 if(Number.isFinite(custom)&&custom>=5&&custom<=720)return custom;
 const title=String(task.title||'').toLowerCase();
 if(/\b(exam|midterm|final exam|finals|test)\b/.test(title))return 180;
 if(/\b(project|paper|essay|presentation|lab report)\b/.test(title))return 150;
 if(/\b(quiz|discussion|reading)\b/.test(title))return 60;
 if(/\b(assignment|homework|worksheet|problem set|lab)\b/.test(title))return 90;
 return estimateMinutes(task);
}
export function durationMinutes(task){
 const n=(+new Date(task.end)-+new Date(task.start))/60000;
 return Number.isFinite(n)&&n>0?Math.min(720,Math.round(n)):0;
}
export function creditedMinutes(task){
 if(task.status!=='Done'||(!task.studyFor&&commitmentKind(task)!=='Study'))return 0;
 const actual=task.actualMinutes;
 return actual!==null&&actual!==undefined&&Number.isFinite(Number(actual))?Math.max(0,Math.min(720,Math.round(Number(actual)))):durationMinutes(task);
}
export function studyTarget(task){
 const factor=task.studyConfidence==='needs-more'?1.5:task.studyConfidence==='ready'?.65:1;
 return Math.ceil(studyEffort(task)*factor/5)*5;
}
const dateAt=(day,h=0,m=0)=>new Date(day+'T'+String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':00');
function shiftDay(day,n){const d=dateAt(day,12);d.setDate(d.getDate()+n);return dateKey(d);}
function cutoff(task){const due=task.deadlineAt||task.due;if(!due)return Infinity;return +(new Date(due.length===10?due+'T23:59:59':due));}
function interval(task){const a=+new Date(task.start),b=+new Date(task.end);return Number.isFinite(a)&&Number.isFinite(b)&&b>a?[a,b]:null;}
function overlapMinutes(a,b,start,end){return Math.max(0,(Math.min(b,end)-Math.max(a,start))/60000);}
export function adaptiveStudyPlan(tasks,settings={},now=new Date()){
 const today=dateKey(now),last=shiftDay(today,6),current=+now;
 const isSession=t=>!!t.studyFor||(commitmentKind(t)==='Study'&&scheduledCommitment(t));
 const dailyLimit=Math.min(720,Math.max(30,(Number(settings.studyHours)||3)*60));
 const [h,m]=/^\d{2}:\d{2}$/.test(settings.studyStart||'')?settings.studyStart.split(':').map(Number):[16,0];
 const school=tasks.filter(t=>t.status!=='Done'&&String(t.category).toLowerCase()==='school'&&!isSession(t)&&t.activity!=='Study'&&t.calendarKind!=='appointment'&&(!t.due||t.due<=last))
 .sort((a,b)=>cutoff(a)-cutoff(b)||(b.priority||2)-(a.priority||2));
 const rows=school.map(task=>{
  const linked=tasks.filter(t=>t.studyFor===task.id);
  const studied=linked.reduce((s,t)=>s+creditedMinutes(t),0);
  const target=studyTarget(task),remaining=Math.max(0,target-studied);
  const plannedBlocks=linked.filter(t=>t.status!=='Done'&&interval(t)&&+new Date(t.start)>=current&&+new Date(t.end)<=cutoff(task)&&t.start.slice(0,10)<=last);
  const planned=Math.min(remaining,plannedBlocks.reduce((s,t)=>s+durationMinutes(t),0));
  const missed=linked.filter(t=>t.status!=='Done'&&interval(t)&&+new Date(t.end)<=current).reduce((s,t)=>s+durationMinutes(t),0);
  return {task,target,studied,remaining,planned,missed,unplanned:remaining-planned};
 });
 const busy=tasks.filter(t=>t.status!=='Done'&&interval(t)&&(!t.studyFor||(+new Date(t.start)>=current))).map(interval);
 const days=Array.from({length:7},(_,i)=>{
  const date=shiftDay(today,i),dayStart=+dateAt(date),dayEnd=+dateAt(shiftDay(date,1));
  let cursor=Math.max(Math.ceil(current/60000)*60000,+dateAt(date,h,m));
  // Hard cap on study time; split across available gaps until 11 PM.
  const end=+dateAt(date,23);
  const credited=tasks.filter(t=>isSession(t)&&t.completedOn===date).reduce((s,t)=>s+creditedMinutes(t),0);
  const reserved=tasks.filter(t=>isSession(t)&&t.status!=='Done'&&interval(t)&&+new Date(t.start)>=current)
   .reduce((s,t)=>s+overlapMinutes(...interval(t),dayStart,dayEnd),0);
  const scheduled=Math.round(reserved);
  return {date,cursor,end,credited,scheduled,capacity:Math.max(0,dailyLimit-credited-scheduled),suggested:0};
 });
 const blocks=[];
 for(const row of rows){
  let left=row.unplanned;
  // Don't allocate after an upcoming deadline. An already overdue task can be caught up.
  const due=cutoff(row.task),deadline=due<=current?Infinity:due;
  for(const day of days){
   if(left<=0)break;
   const end=Math.min(day.end,deadline);
   let cursor=day.cursor;
   while(left>0&&day.capacity>=5&&cursor<end){
    const collision=busy.filter(([a,b])=>a<=cursor&&b>cursor).sort((a,b)=>b[1]-a[1])[0];
    if(collision){cursor=collision[1];continue;}
    const next=busy.filter(([a])=>a>cursor).sort((a,b)=>a[0]-b[0])[0];
    const free=Math.floor((Math.min(end,next?.[0]??Infinity)-cursor)/60000);
    const minutes=Math.min(60,left,day.capacity,free);
    if(minutes<Math.min(15,left)){if(next&&next[0]<end){cursor=next[1];continue;}break;}
    const finish=cursor+minutes*60000;
    blocks.push({title:'Study: '+row.task.title,category:'School',priority:row.task.priority||2,studyFor:row.task.id,minutes,start:localInput(new Date(cursor)),end:localInput(new Date(finish)),due:day.date});
    busy.push([cursor,finish]);day.suggested+=minutes;day.capacity-=minutes;left-=minutes;cursor=finish+10*60000;
   }
   day.cursor=cursor;
  }
  row.shortfall=left;
 }
 const sum=key=>rows.reduce((s,row)=>s+row[key],0);
 const monday=shiftDay(today,-((now.getDay()+6)%7));
 const thisWeek=tasks.filter(t=>(isSession(t)||t.activity==='Study')&&t.completedOn>=monday&&t.completedOn<=today).reduce((s,t)=>s+creditedMinutes(t),0);
 return {rows,days,blocks,remaining:sum('remaining'),planned:sum('planned'),suggested:blocks.reduce((s,b)=>s+b.minutes,0),shortfall:sum('shortfall'),missed:sum('missed'),thisWeek,last};
}
