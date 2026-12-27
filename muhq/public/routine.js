// A routine is a reusable list. Completions are stored separately by local date.
export const periods=['Morning','Daytime','Evening'];
export const frequencies=['Daily','Weekdays','Weekends'];
const starter=[
 ['plan','Check tomorrow’s calendar and choose three priorities','Evening','Daily'],
 ['d2l','Check D2L for deadlines and upcoming assignments','Evening','Weekdays'],
 ['career','Take one career step: apply, network or improve a project','Evening','Weekdays'],
 ['spending','Review spending and upcoming bills','Evening','Daily'],
 ['prep','Prepare clothes, bag and essentials for tomorrow','Evening','Daily'],
 ['reset','Review unfinished tasks and reschedule if needed','Evening','Daily'],
 ['self-care','Finish hygiene, skincare and reset your space','Evening','Daily']
];
export function defaultRoutine(){
 return {items:starter.map(([id,title,period,frequency])=>({id,title,period,frequency})),completed:{}};
}
export function normalizeRoutine(raw){
 if(!raw||!Array.isArray(raw.items))return defaultRoutine();
 const seen=new Set();
 const items=raw.items.filter(i=>i&&typeof i.id==='string'&&i.id.length<=100&&typeof i.title==='string'&&i.title.trim()&&periods.includes(i.period)&&frequencies.includes(i.frequency)).slice(0,60).filter(i=>{if(seen.has(i.id))return false;seen.add(i.id);return true;}).map(i=>({id:i.id,title:i.title.trim().slice(0,160),period:i.period,frequency:i.frequency}));
 const completed={};
 for(const [day,ids] of Object.entries(raw.completed||{}).filter(([d])=>/^\d{4}-\d{2}-\d{2}$/.test(d)).sort(([a],[b])=>b.localeCompare(a)).slice(0,3650)){
  if(Array.isArray(ids))completed[day]=[...new Set(ids.filter(id=>seen.has(id)))];
 }
 return {items,completed};
}
export function routineForDate(routine,date){
 const weekday=new Date(date+'T12:00:00').getDay(),weekend=weekday===0||weekday===6;
 const done=new Set(routine.completed[date]||[]);
 return routine.items.filter(i=>i.frequency==='Daily'||(i.frequency==='Weekdays'&&!weekend)||(i.frequency==='Weekends'&&weekend)).map(i=>({...i,done:done.has(i.id)}));
}
export function setRoutineDone(routine,date,id,checked){
 const next=new Set(routine.completed[date]||[]);
 if(checked&&routineForDate(routine,date).some(i=>i.id===id))next.add(id);
 else next.delete(id);
 if(next.size)routine.completed[date]=[...next];
 else delete routine.completed[date];
}
