import {dateKey,localInput,plusHours} from './planner.js';
import {holidayDatePhrase} from './holidays.js';
const quickDays=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
function quickShift(day,days){const d=new Date(day);d.setDate(d.getDate()+days);return d;}
function validQuickDate(value){
 const d=new Date(value+'T12:00:00');return !Number.isNaN(+d)&&dateKey(d)===value;
}
// Specific phrases take precedence over broad words. An explicit workspace always wins.
const workspaceWords=[
 ['Music',/\b(?:music|record(?:ing)? (?:vocals?|a song|a hook|a verse)|studio session|ableton|mix(?:ing)? (?:a |the |my )?(?:song|beat|vocals?|track)|write (?:lyrics|a song|a hook|a verse)|make (?:a |some )?beats?|melod(?:y|ies)|record|songwriting|lyrics|beats?)\b/i],
 ['Gym',/\b(?:gym|work\s*out|workout|lift(?:ing)?|leg day|push day|pull day|cardio|run(?:ning)?|basketball|hoop(?:ing)?|strength training)\b/i],
 ['School',/\b(?:study(?:ing)?|homework|assignment|quiz|exam|midterm|finals?|lecture|class|d2l|school|coursework|ksu|office hours|review notes|lab report)\b/i],
 ['Work',/\b(?:work shift|shift|client|nic|fade (?:and|&) draw|internship|job application|recruiter|interview|resume|résumé|portfolio)\b/i]
];
export function inferWorkspace(title, fallback='Personal'){
 const text=String(title);
 for(const [name,pattern] of workspaceWords)if(pattern.test(text))return name;
 return fallback;
}
// Deliberately small grammar: common English date/time phrases and one #workspace tag.
// A preview shows the interpretation before the task is created.
export function parseQuickTask(input,defaultCategory='Auto',now=new Date()){
 let text=String(input).trim(),category=defaultCategory,due='',start='',end='';
 const tag=text.match(/(?:^|\s)#([\p{L}\p{N}_-]+)/u);
 if(tag){category=tag[1].replace(/_/g,' ');text=text.replace(tag[0],' ');}
 const iso=text.match(/\b\d{4}-\d{2}-\d{2}\b/);
 if(iso&&validQuickDate(iso[0])){due=iso[0];text=text.replace(iso[0],' ');}
 else{
  const holiday=holidayDatePhrase(text,now);
  if(holiday){due=holiday.date;text=text.replace(holiday.match,' ');}
  const relative=due?null:text.match(/\b(today|tomorrow|next\s+week|(?:this|next)\s+(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i);
  if(relative){
   const part=relative[0].toLowerCase().replace(/\s+/g,' '),isNext=/^next\s+/.test(part),isThis=/^this\s+/.test(part);
   if(part==='today')due=dateKey(now);
   else if(part==='tomorrow')due=dateKey(quickShift(now,1));
   else if(part==='next week')due=dateKey(quickShift(now,7));
   else{
    const weekday=quickDays.indexOf(part.replace(/^(?:this|next)\s+/,''));
    // Interpret explicit week references using Monday–Sunday calendar weeks.
    // A bare weekday means its nearest upcoming occurrence (including today).
    const currentWeekday=(now.getDay()+6)%7,targetWeekday=(weekday+6)%7;
    const delta=isThis?targetWeekday-currentWeekday:isNext?7+targetWeekday-currentWeekday:(weekday-now.getDay()+7)%7;
    due=dateKey(quickShift(now,delta));
   }
   text=text.replace(relative[0],' ');
  }
 }
 const time=text.match(/\b(?:at\s+)?(?:(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)|([01]?\d|2[0-3]):([0-5]\d)|\b(noon|midnight)\b)(?=\s|$|[,.!?])/i);
 if(time){
  let h,m;
  if(time[3]){h=Number(time[1])%12+(time[3].toLowerCase()==='pm'?12:0);m=Number(time[2]||0);}
  else if(time[4]!==undefined){h=Number(time[4]);m=Number(time[5]);}
  else{h=time[6].toLowerCase()==='noon'?12:0;m=0;}
  due=due||dateKey(now);start=due+'T'+String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');end=plusHours(start);text=text.replace(time[0],' ');
 }
 const title=text.replace(/\s+/g,' ').trim().replace(/[,:;]$/,'').trim();
 if(!tag&&category==='Auto')category=inferWorkspace(title);
 return {title,category,due,start,end};
}
export function postponeToTomorrow(task,now=new Date()){
 const tomorrow=dateKey(quickShift(now,1)),out={...task,due:tomorrow};
 if(task.start&&task.end){
  const duration=+new Date(task.end)-+new Date(task.start);
  const shifted=new Date(tomorrow+'T'+task.start.slice(11));
  if(Number.isFinite(duration)&&duration>0&&!Number.isNaN(+shifted)){
   out.start=localInput(shifted);out.end=localInput(new Date(+shifted+duration));
  }
 }
 return out;
}
export function countTodayTasks(tasks,today){
 return tasks.filter(t=>t.status!=='Done'&&(t.due===today||t.start?.slice(0,10)===today)).length;
}
