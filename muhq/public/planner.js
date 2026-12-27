export const dateKey = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
export function localInput(date){return `${dateKey(date)}T${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;}
export function plusHours(start,hours=2){const d=new Date(start);return Number.isNaN(+d)?'':localInput(new Date(+d+hours*3600000));}
export function urgency(task, now=new Date()){if(task.status==='Done')return 0;const days=task.due?(new Date(task.due+'T23:59')-now)/86400000:30;return (Number(task.priority)||2)*10+(days<0?30:days<=1?20:days<=3?12:days<=7?5:0);}
export function nextOccurrence(task){if(!['daily','weekly'].includes(task.repeat)||!(task.start||task.due))return null;const days=task.repeat==='daily'?1:7;const shift=(s)=>{if(!s)return '';const d=new Date(s.length===10?s+'T12:00':s);d.setDate(d.getDate()+days);return s.length===10?dateKey(d):localInput(d);};return {...task,id:globalThis.crypto.randomUUID(),start:shift(task.start),end:shift(task.end),due:shift(task.due),status:'To do',completedOn:undefined,actualMinutes:undefined,commitmentOutcome:undefined,subtasks:(task.subtasks||[]).map(s=>({...s,done:false}))};}
export function studySuggestions(tasks,settings,now=new Date()){
 const max=Math.max(1,Math.min(12,Number(settings.studyHours)||3))*60;
 const [h,m]=(settings.studyStart||'16:00').split(':').map(Number);
 const ranked=tasks.filter(t=>t.status!=='Done'&&t.category==='School'&&!t.studyFor).sort((a,b)=>urgency(b,now)-urgency(a,now));
 const start=new Date(now);start.setHours(h||0,m||0,0,0);if(start<now)start.setDate(start.getDate()+1);
 const end=new Date(+start+max*60000);const suggestions=[];let cursor=+start;
 const busy=tasks.filter(t=>t.start&&t.end&&t.status!=='Done').map(t=>[+new Date(t.start),+new Date(t.end)]).sort((a,b)=>a[0]-b[0]);
 for(const t of ranked){if(tasks.some(x=>x.studyFor===t.id&&x.status!=='Done'&&x.end&&new Date(x.end)>now))continue;const mins=Number(t.minutes)>=5&&Number(t.minutes)<=720?Number(t.minutes):60;for(const [a,b] of busy){if(cursor<b&&cursor+mins*60000>a)cursor=b;}if(cursor+mins*60000>+end)break;suggestions.push({title:`Study: ${t.title}`,start:localInput(new Date(cursor)),end:localInput(new Date(cursor+mins*60000)),category:'School',priority:t.priority,difficulty:t.difficulty,studyFor:t.id});cursor+=(mins+10)*60000;}
 return suggestions;
}
// D2L calendar events expose dates, not grades or submission state.
// Treat coursework dates as deadlines, and actual meetings/classes as appointments.
export function classifyCalendarTask(task){
 if(task.source!=='D2L'||task.calendarKind)return task;
 const title=String(task.title||'');
 const assignment=/\b(assignment|homework|quiz|test|exam|midterm|final|project|discussion|paper|essay|lab|due|submission|deadline|reading)\b/i.test(title);
 const meeting=/\b(office hours|lecture|class meeting|class session|review session|meeting|workshop)\b/i.test(title);
 if(meeting&&!assignment)return {...task,calendarKind:'appointment'};
 return {...task,calendarKind:'deadline',deadlineAt:task.start||task.due,start:'',end:''};
}
export function parseIcs(text,source){
 const lines=String(text).replace(/\r?\n[ \t]/g,'').split(/\r?\n/),result=[];let e=null;
 const unescape=s=>s.replace(/\\[nN]/g,'\n').replace(/\\([,;\\])/g,'$1');
 // Support UTC, floating local times and named IANA timezones.
 function date(raw,zone){
  const m=raw?.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/);if(!m)return '';
  const day=`${m[1]}-${m[2]}-${m[3]}`;if(!m[4])return day;
  const dt=`${day}T${m[4]}:${m[5]}`,seconds=m[6]||'00';
  if(m[7])return localInput(new Date(dt+':'+seconds+'Z'));
  if(zone){
   try{
    const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
    const target=Date.parse(dt+':'+seconds+'Z');let instant=target;
    for(let i=0;i<3;i++){
     const parts=Object.fromEntries(formatter.formatToParts(new Date(instant)).map(x=>[x.type,x.value]));
     const actual=Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`);
     instant+=target-actual;
    }
    return localInput(new Date(instant));
   }catch{/* Fall back to the supplied wall time for unknown timezone aliases. */}
  }
  return dt;
 }
 for(const line of lines){
  if(line==='BEGIN:VEVENT'){e={};continue;}
  if(line==='END:VEVENT'&&e){
   const start=date(e.DTSTART?.value,e.DTSTART?.zone),end=date(e.DTEND?.value,e.DTEND?.zone),summary=e.SUMMARY?.value;
   if(summary&&start&&e.STATUS?.value!=='CANCELLED'){
    const t={title:unescape(summary),start:start.length>10&&end>start?start:'',end:end.length>10&&end>start?end:'',due:start.slice(0,10),category:source==='D2L'?'School':'Work',source,externalId:e.UID?`${e.UID.value}:${e['RECURRENCE-ID']?.value||''}`:`${summary}:${start}`,notes:unescape(e.DESCRIPTION?.value||'')};
    if(source==='D2L'){
     const classified=classifyCalendarTask({...t,start:start.length>10?start:'',end:end.length>10&&end>start?end:''});
     if(classified.calendarKind==='appointment'&&!classified.end)classified.start='';
     result.push(classified);
    }else result.push(t);
   }e=null;continue;
  }
  if(e&&line.includes(':')){const i=line.indexOf(':'),header=line.slice(0,i),name=header.split(';')[0],zone=header.match(/(?:^|;)TZID="?([^";]+)"?/i)?.[1];e[name]={value:line.slice(i+1),zone};}
 }
 return result;
}
export function mergeImports(tasks,incoming){
 const result=[...tasks];
 for(const t of incoming){
  const idx=result.findIndex(x=>x.source===t.source&&x.externalId===t.externalId);
  if(idx>=0){
   const old=result[idx];
   result[idx]={...old,...t,category:old.category||t.category}; // preserve local completion/effort/confidence
  }else result.push({...t,id:globalThis.crypto.randomUUID(),priority:2,status:'To do',repeat:'none',subtasks:[]});
 }
 return result;
}
