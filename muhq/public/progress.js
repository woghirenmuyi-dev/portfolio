// Date-based progress: existing undated tasks remain undated rather than inventing history.
const progressDayPattern=/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const periodPattern=/^\d{4}(-(0[1-9]|1[0-2]))?$/;
export function applyCompletion(task,previousStatus,today){
 const copy={...task};
 if(copy.status==='Done'&&previousStatus!=='Done')copy.completedOn=today;
 if(copy.status!=='Done')delete copy.completedOn;
 return copy;
}
export function normalizeGoals(raw){
 const goals={};
 if(!raw||typeof raw!=='object')return goals;
 for(const [period,t] of Object.entries(raw).filter(([p])=>periodPattern.test(p)).sort(([a],[b])=>b.localeCompare(a)).slice(0,180)){
  if(!t||typeof t!=='object')continue;
  const target=n=>Math.max(0,Math.min(100000,Math.floor(Number(n)||0)));
  goals[period]={tasks:target(t.tasks),routine:target(t.routine)};
 }
 return goals;
}
export function shiftProgressPeriod(period,delta){
 const year=Number(period.slice(0,4));
 if(period.length===4)return String(year+delta).padStart(4,'0');
 const month=Number(period.slice(5)),d=new Date(year,month-1+delta,1);
 return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
}
export function progressSummary(tasks,routine,period){
 const monthly=period.length===7,year=Number(period.slice(0,4)),month=monthly?Number(period.slice(5)):0;
 const days=monthly?new Date(year,month,0).getDate():0;
 const bins=monthly?Array.from({length:Math.ceil(days/7)},(_,i)=>({label:(i*7+1)+'–'+Math.min(days,(i+1)*7),tasks:0,routine:0})):Array.from({length:12},(_,i)=>({label:new Date(2000,i,1).toLocaleString('en-US',{month:'short'}),tasks:0,routine:0}));
 const inPeriod=d=>typeof d==='string'&&progressDayPattern.test(d)&&d.startsWith(period+'-');
 function bucket(d){return monthly?Math.floor((Number(d.slice(8))-1)/7):Number(d.slice(5,7))-1;}
 const active=new Set(),categories=new Map();let taskCount=0,routineCount=0,undated=0;
 for(const t of tasks){
  if(t.status!=='Done'||t.commitmentOutcome==='missed'||(t.studyFor&&t.actualMinutes===0))continue;
  if(!progressDayPattern.test(t.completedOn||'')){undated++;continue;}
  if(!inPeriod(t.completedOn))continue;
  const bin=bins[bucket(t.completedOn)];if(!bin)continue;
  taskCount++;bin.tasks++;active.add(t.completedOn);
  const category=String(t.category||'Uncategorized');categories.set(category,(categories.get(category)||0)+1);
 }
 for(const [day,checkoffs] of Object.entries(routine?.completed||{})){
  if(!inPeriod(day)||!Array.isArray(checkoffs))continue;
  const count=new Set(checkoffs.filter(id=>typeof id==='string')).size,bin=bins[bucket(day)];if(!bin||!count)continue;
  routineCount+=count;bin.routine+=count;active.add(day);
 }
 return {tasks:taskCount,routine:routineCount,activeDays:active.size,undated,bins,categories:[...categories].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name))};
}
