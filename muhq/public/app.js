import {dateKey,plusHours,urgency,nextOccurrence,parseIcs,mergeImports,classifyCalendarTask} from './planner.js';
import {weekLoad,estimateMinutes} from './focus.js';
import {frequencies,defaultRoutine,normalizeRoutine,routineForDate,setRoutineDone} from './routine.js';
import {applyCompletion,normalizeGoals,shiftProgressPeriod,progressSummary} from './progress.js';
import {commitmentKind,scheduledCommitment,commitmentLocked,commitmentChanged,commitmentOutcome,archiveCommitment,normalizeCommitmentHistory,commitmentSummary} from './commitments.js';
import {adaptiveStudyPlan,studyTarget,studyEffort,creditedMinutes,durationMinutes} from './study.js';
import {parseQuickTask,inferWorkspace,postponeToTomorrow,countTodayTasks} from './quick-add.js';
import {holidaysForDate} from './holidays.js';
const $=s=>document.querySelector(s);const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;};
const button=(text,fn,cls='secondary')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;};
const defaults=()=>({tasks:[],settings:{studyHours:3,studyStart:'16:00',categories:['School','Work','Gym','Music','Personal']},imports:{},routine:defaultRoutine(),progressGoals:{},studyTimer:null,commitmentHistory:[]});
let state=defaults(),revision=0,tab='today',month=new Date(),filter='',search='',statusFilter='All',queue=Promise.resolve(),saveFailed=false,account='',feedTimer=null,refreshing=false, pending=0, routineDate='',routineEditing=false,progressMode='month',progressPeriod='',undoAction=null,undoTimer=null,personalMode=false,browserOnly=false,lastWorkspace='Personal';
async function api(path,method='GET',data){const res=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},...(data!==undefined?{body:JSON.stringify(data)}:{})});const json=await res.json();if(!res.ok)throw Error(json.error);return json;}
function normalize(raw){const d=defaults();return {...d,...raw,tasks:Array.isArray(raw.tasks)?raw.tasks.map(classifyCalendarTask):[],settings:{...d.settings,...raw.settings,categories:[...new Set([...(Array.isArray(raw.settings?.categories)?raw.settings.categories:d.settings.categories),'School','Work','Gym','Music','Personal'])]},commitmentHistory:normalizeCommitmentHistory(raw.commitmentHistory),imports:raw.imports||{},routine:normalizeRoutine(raw.routine),progressGoals:normalizeGoals(raw.progressGoals)};}
function message(s){$('#message').textContent=s;}
function feedKey(source){return `muhq:feed:${browserOnly?'Guest preview':account}:${source}`;}
async function refreshFeeds(show=true){
 if(!account||refreshing||saveFailed)return;refreshing=true;let changed=false;const errors=[];
 try{
  for(const source of ['D2L','When2Work']){
   const url=localStorage.getItem(feedKey(source));if(!url)continue;
   try{
    let text;
    if(source==='D2L'&&personalMode&&!browserOnly){
     text=(await api('d2l-feed','POST',{url})).text;
    }else{
     const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Feed unavailable');text=await r.text();
    }
    if(text.length>2_000_000||!/^\s*(?:\uFEFF)?BEGIN:VCALENDAR\b/i.test(text))throw Error('Invalid calendar feed');
    const entries=parseIcs(text,source);
    state.tasks=mergeImports(state.tasks,entries);state.imports[source]=new Date().toLocaleString();changed=true;
   }catch{errors.push(source+' feed unavailable — '+(source==='D2L'&&browserOnly?'use the personal Mac launcher or import an ICS file':'check the subscription link or import a file'));}
  }
  if(changed){save();if(!$('#editor').open)render();}
  if(show||errors.length)message(errors.join('; ')||(changed?'Calendar refreshed · workload updated':'No feed URLs configured'));
 }finally{refreshing=false;}
}

function saveStatus(text){$('#saveStatus').textContent=text;$('#saveStatus').classList.toggle('save-error',text==='Not saved');}
function save(){const snapshot=structuredClone(state);pending++;saveStatus('Saving…');queue=queue.then(async()=>{try{if(saveFailed){saveStatus('Not saved');return;}const out=await api('state','PUT',{state:snapshot,revision});revision=out.revision;if(pending===1)saveStatus('✓ Saved');}catch(e){saveFailed=true;saveStatus('Not saved');message(e.message+' Changes remain on this screen. Export a backup.');}finally{pending--;}});}
function login(data){account=data.email;personalMode=Boolean(data.personal);browserOnly=Boolean(data.browserOnly);state=normalize(data.state);revision=data.revision;saveFailed=false;saveStatus('✓ Saved');$('#auth').hidden=true;$('#workspace').hidden=false;const a=$('#account');a.replaceChildren(el('span',personalMode?'Personal workspace':data.email+' '));if(!personalMode)a.append(button('Sign out',async()=>{await queue;try{await api('logout','POST',{});location.reload();}catch(e){message(e.message);}}));render();clearInterval(feedTimer);feedTimer=setInterval(()=>refreshFeeds(false),15*60*1000);refreshFeeds(false);}
$('#authForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{login(await api(e.submitter.value,'POST',Object.fromEntries(f)));}catch(err){$('#authError').textContent=err.message;}};
api('state').then(login).catch(e=>{$('#auth').hidden=false;if(e.message!=='Sign in first')$('#authError').textContent='Could not reach MuHQ. Check your connection and reload.';});
async function refreshAccount(){if(!account||pending||saveFailed||$('#editor').open)return;try{const latest=await api('state');if(!pending&&!saveFailed&&!$('#editor').open&&latest.revision>revision){state=normalize(latest.state);revision=latest.revision;render();saveStatus('✓ Synced');}}catch{ /* Keep the current view available if the network drops. */ }}
window.addEventListener('focus',refreshAccount);window.addEventListener('focus',()=>{if(account&&!$('#editor').open&&tab==='today')render();});setInterval(refreshAccount,30000);
$('#tabs').onclick=e=>{if(!e.target.dataset.tab)return;tab=e.target.dataset.tab;render();};$('#newTask').onclick=()=>edit();$('#closeEditor').onclick=()=>$('#editor').close();
const fields=$('#taskForm').elements;function updateTaskEnd(){if(fields.start.value)fields.end.value=plusHours(fields.start.value,Number(fields.minutes.value)>0?Number(fields.minutes.value)/60:2);}
fields.start.onchange=updateTaskEnd;fields.minutes.onchange=updateTaskEnd;fields.end.onchange=()=>{const duration=durationMinutes({start:fields.start.value,end:fields.end.value});if(duration)fields.minutes.value=duration;};
function showStudyLink(){const school=fields.category.value.toLowerCase()==='school';$('#studyLinkField').hidden=!school;if(!school)fields.studyFor.value='';}
let manualWorkspace=false;fields.category.onchange=()=>{manualWorkspace=true;showStudyLink();};fields.title.oninput=()=>{if(manualWorkspace||fields.id.value)return;const inferred=inferWorkspace(fields.title.value);if(categories().includes(inferred)){fields.category.value=inferred;showStudyLink();}};const categories=()=>[...new Set([...state.settings.categories,...state.tasks.map(t=>t.category)])].filter(Boolean);
function edit(t={}){
 manualWorkspace=Boolean(t.id||t.category||(tab==='tasks'&&filter)||tab==='study');
 $('#editorTitle').textContent=t.id?'Edit task':'New task';$('#deleteTask').hidden=!t.id;
 const workspace=t.category||(tab==='tasks'&&filter?filter:tab==='study'?'School':'Personal');
 $('#categories').replaceChildren(...[...new Set([...categories(),workspace])].map(c=>{const o=el('option',c);o.value=c;return o;}));
 const studyOptions=$('#studyForOptions');studyOptions.replaceChildren();const general=el('option','General / not linked');general.value='';studyOptions.append(general);for(const item of state.tasks.filter(x=>x.id!==t.id&&String(x.category).toLowerCase()==='school'&&!x.studyFor&&x.calendarKind!=='appointment'&&x.activity!=='Study'&&(x.status!=='Done'||x.id===t.studyFor))){const o=el('option',item.title);o.value=item.id;studyOptions.append(o);}
 for(const key of ['id','title','category','status','priority','minutes','due','repeat','studyFor','start','end','notes'])fields[key].value=t[key]??({category:workspace,status:'To do',priority:2,repeat:'none'}[key]||'');
 if(t.start&&t.end&&!t.minutes)fields.minutes.value=durationMinutes(t)||'';showStudyLink();fields.subtasks.value=(t.subtasks||[]).map(s=>s.title).join('\n');$('#commitmentHint').textContent=commitmentLocked(t)?'This planned commitment is within the two-hour cutoff. A late change keeps the original in progress history.':'Scheduled Study, Gym and Music blocks are tracked. Change or cancel them up to two hours before start without penalty.';$('#editor').showModal();
}
$('#taskForm').onsubmit=e=>{e.preventDefault();const t=Object.fromEntries(new FormData(e.target));if((t.start&&!t.end)||(!t.start&&t.end)|| (t.start&&t.end<=t.start)){message('Choose an end time after the start.');fields.end.setCustomValidity('Choose an end time after the start.');fields.end.reportValidity();fields.end.setCustomValidity('');return;}const existing=state.tasks.find(x=>x.id===t.id);lastWorkspace=t.category;t.id=t.id||crypto.randomUUID();t.priority=Number(t.priority);t.minutes=t.minutes?Number(t.minutes):null;if(t.studyFor)t.category='School';t.subtasks=t.subtasks.split('\n').map(s=>s.trim()).filter(Boolean).map(title=>({title,done:existing?.subtasks?.find(s=>s.title===title)?.done||false}));let merged=applyCompletion({...existing,...t},existing?.status,dateKey(new Date()));delete merged.difficulty;if(!existing||existing.category!==t.category)delete merged.activity;if(merged.status!=='Done'){delete merged.commitmentOutcome;delete merged.actualMinutes;}if(existing&&commitmentChanged(existing,merged)&&commitmentLocked(existing)){if(!confirm('The two-hour cutoff has passed. Keep the original commitment in progress history and apply this change?'))return;state.commitmentHistory.push(archiveCommitment(existing,crypto.randomUUID(),'Late schedule change'));merged={...merged,commitmentOutcome:undefined,actualMinutes:undefined};if(scheduledCommitment(merged)){merged.status='To do';delete merged.completedOn;}}if(existing)state.tasks=state.tasks.map(x=>x.id===t.id?merged:x);else state.tasks.push(merged);if(merged.status==='Done'&&existing?.status!=='Done'){addNext(merged);}$('#editor').close();save();render();};
$('#deleteTask').onclick=()=>{const existing=state.tasks.find(t=>t.id===fields.id.value);if(!existing)return;const previous=structuredClone(existing);let archived=null;if(commitmentLocked(existing)){if(!confirm('The two-hour cutoff has passed. Delete the block but retain its original commitment in progress history?'))return;archived=archiveCommitment(existing,crypto.randomUUID(),'Late cancellation');state.commitmentHistory.push(archived);}state.tasks=state.tasks.filter(t=>t.id!==existing.id);$('#editor').close();save();render();offerUndo('Task deleted',()=>{if(!state.tasks.some(t=>t.id===previous.id)){state.tasks.push(previous);if(archived)state.commitmentHistory=state.commitmentHistory.filter(x=>x.id!==archived.id);save();render();}});};
function addNext(t){const next=nextOccurrence(t);if(next&&!state.tasks.some(x=>x.previousOccurrence===t.id))state.tasks.push({...next,previousOccurrence:t.id});}
function complete(t){
 const previous=structuredClone(t),updated=applyCompletion({...t,status:t.status==='Done'?'To do':'Done',...(t.status==='Done'?{actualMinutes:undefined,commitmentOutcome:undefined}:{})},t.status,dateKey(new Date()));
 state.tasks=state.tasks.map(x=>x.id===updated.id?updated:x);
 const after=structuredClone(updated),before=new Set(state.tasks.map(x=>x.id));if(updated.status==='Done')addNext(updated);
 const created=state.tasks.filter(x=>!before.has(x.id)).map(x=>structuredClone(x));
 save();render();
 offerUndo(updated.status==='Done'?'Task completed':'Task reopened',()=>{
  const current=state.tasks.find(x=>x.id===updated.id);
  if(!current||JSON.stringify(current)!==JSON.stringify(after)){message('Task changed since the last action; undo is unavailable.');return;}
  state.tasks=state.tasks.map(x=>x.id===previous.id?previous:x).filter(x=>!created.some(c=>c.id===x.id&&JSON.stringify(c)===JSON.stringify(x)));
  save();render();
 });
}
function offerUndo(text,action){
 clearTimeout(undoTimer);undoAction=action;$('#undoText').textContent=text;$('#undoToast').hidden=false;
 undoTimer=setTimeout(()=>{undoAction=null;$('#undoToast').hidden=true;},5000);
}
function runUndo(){if(!undoAction)return;const action=undoAction;clearTimeout(undoTimer);undoAction=null;$('#undoToast').hidden=true;action();}
$('#undoButton').onclick=runUndo;
document.addEventListener('keydown',e=>{const target=e.target;if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&!e.shiftKey&&undoAction&&!$('#editor').open&&!target?.matches?.('input,textarea,select,[contenteditable="true"]')){e.preventDefault();runUndo();}});
function postpone(t){
 const previous=structuredClone(t),updated=postponeToTomorrow(t),after=structuredClone(updated);let archived=null;if(commitmentLocked(t)&&commitmentChanged(t,updated)){if(!confirm('Move this block after the two-hour cutoff? The original commitment stays in your history.'))return;archived=archiveCommitment(t,crypto.randomUUID(),'Late reschedule');state.commitmentHistory.push(archived);}
 state.tasks=state.tasks.map(x=>x.id===updated.id?updated:x);save();render();
 offerUndo('Moved to tomorrow',()=>{
  const current=state.tasks.find(x=>x.id===updated.id);
  if(current&&JSON.stringify(current)===JSON.stringify(after)){state.tasks=state.tasks.map(x=>x.id===previous.id?previous:x);if(archived)state.commitmentHistory=state.commitmentHistory.filter(x=>x.id!==archived.id);save();render();}
 });
}
function taskRow(t){const row=el('div',undefined,'task '+(t.status==='Done'?'done':''));const main=el('div',undefined,'taskmain');main.append(el('strong',t.title),el('small',[t.category,t.commitmentOutcome==='missed'?'Missed':t.status,(t.studyFor?durationMinutes(t):t.category==='School'&&t.calendarKind!=='appointment'?studyEffort(t):estimateMinutes(t))+' min',t.due?'Due '+t.due:'',t.start?t.start.replace('T',' '):'',t.repeat&&t.repeat!=='none'?t.repeat:''].filter(Boolean).join(' · ')));if(t.notes)main.append(el('small',t.notes));for(const s of t.subtasks||[]){const label=el('label',undefined,'subtask');const check=el('input');check.type='checkbox';check.checked=s.done;check.onchange=()=>{s.done=check.checked;save();};label.append(check,document.createTextNode(s.title));main.append(label);}const actions=el('div',undefined,'actions');actions.append(el('span',['','Low','Normal','High'][t.priority]||'Normal','pill '+(t.priority===3?'high':'')),button(t.status==='Done'?'Undo':t.studyFor?'Studied '+durationMinutes(t)+'m':'Done',()=>complete(t)));if(t.studyFor||commitmentKind(t)==='Study'&&scheduledCommitment(t))actions.append(button('Log time',()=>logBlock(t)));if(scheduledCommitment(t)&&t.status!=='Done'&&+new Date(t.start)<=Date.now())actions.append(button('Missed',()=>markMissed(t)));const today=dateKey(new Date());if(t.status!=='Done'&&t.calendarKind!=='deadline'&&(!t.due||t.due<=today)&&(!t.start||t.start.slice(0,10)<=today))actions.append(button('Tomorrow',()=>postpone(t)));if(t.status!=='Done'&&t.calendarKind!=='appointment')actions.append(button(state.studyTimer?.taskId===t.id?'Open timer':'Focus',()=>beginFocus(t)));actions.append(button('Edit',()=>edit(t)));row.append(main,actions);return row;}
function panel(title,items){const p=el('section',undefined,'panel');p.append(el('h2',title));if(!items.length)p.append(el('p','Nothing here yet.'));else p.append(...items);return p;}
const sorted=tasks=>[...tasks].sort((a,b)=>urgency(b)-urgency(a));
function updateTabTitle(){if(!account)return;const remaining=countTodayTasks(state.tasks,dateKey(new Date()));document.title=(remaining?'('+remaining+') ':'')+'MuHQ';}
window.addEventListener('focus',updateTabTitle);setInterval(()=>{updateTabTitle();if(account&&!$('#editor').open&&tab==='today'&&dateKey(new Date())!==lastRenderDay)render();},60000);
let lastRenderDay='';
function render(){lastRenderDay=dateKey(new Date());const titles={today:'Overview',tasks:'All tasks',calendar:'Calendar',routine:'Non-negotiables',study:'Study plan',progress:'Progress',settings:'Settings'};$('#viewTitle').textContent=titles[tab];$('#todayDate').textContent=new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})+holidaysForDate(dateKey(new Date())).map(h=>' · '+h.name).join('');$('#stats').hidden=tab==='progress';const active=state.tasks.filter(t=>t.status!=='Done');const today=dateKey(new Date());updateTabTitle();$('#stats').replaceChildren(...[[active.length,'Open tasks'],[active.filter(t=>t.due&&t.due<today).length,'Overdue'],[state.tasks.filter(t=>t.status==='Done'&&t.commitmentOutcome!=='missed'&&!(t.studyFor&&t.actualMinutes===0)).length,'Completed']].map(([n,l])=>{const x=el('div',undefined,'stat');x.classList.add(l==='Overdue'&&n>0?'stat-alert':'stat-neutral');x.append(el('small',l),el('b',n));return x;}));for(const b of $('#tabs').children){const active=b.dataset.tab===tab;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}const view=$('#view');view.replaceChildren();if(state.studyTimer)view.append(focusPanel());if(tab==='today'){const urgent=sorted(active.filter(t=>(t.due&&t.due<=today)||(t.start&&t.start.slice(0,10)<=today)));const ids=new Set(urgent.map(t=>t.id));const upcoming=sorted(active.filter(t=>!ids.has(t.id))).slice(0,8);const cols=el('div',undefined,'columns overview-tasks');cols.append(panel('Today & overdue',urgent.map(taskRow)),panel('Upcoming & unscheduled',upcoming.map(taskRow)));view.append(quickCapture(),cols,commitmentCheckins(),routineSummary(),progressSummaryCard(),studyOverview(),weekPanel());return;}
 if(tab==='routine'){view.append(routinePanel());return;}
 if(tab==='progress'){view.append(progressPanel());return;}

 if(tab==='tasks'){const controls=el('div',undefined,'toolbar');const select=el('select');for(const c of ['All workspaces',...categories()]){const o=el('option',c);o.value=c==='All workspaces'?'':c;select.append(o);}select.value=filter;select.onchange=()=>{filter=select.value;render();};const q=el('input');q.placeholder='Search tasks';q.value=search;q.onchange=()=>{search=q.value;render();};const status=el('select');for(const s of ['All','To do','In progress','Done'])status.append(el('option',s));status.value=statusFilter;status.onchange=()=>{statusFilter=status.value;render();};controls.append(select,q,status);view.append(controls,panel('Tasks',sorted(state.tasks.filter(t=>(!filter||t.category===filter)&&(statusFilter==='All'||t.status===statusFilter)&&t.title.toLowerCase().includes(search.toLowerCase()))).map(taskRow)));return;}
 if(tab==='calendar'){const p=el('section',undefined,'panel');const bar=el('div',undefined,'toolbar');bar.append(button('Previous',()=>{month=new Date(month.getFullYear(),month.getMonth()-1,1);render();}),el('h2',month.toLocaleString(undefined,{month:'long',year:'numeric'})),button('Next',()=>{month=new Date(month.getFullYear(),month.getMonth()+1,1);render();}));const grid=el('div',undefined,'calendar');for(const d of ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'])grid.append(el('div',d,'weekday'));const start=new Date(month.getFullYear(),month.getMonth(),1);start.setDate(1-start.getDay());for(let i=0;i<42;i++){const d=new Date(start);d.setDate(start.getDate()+i);const key=dateKey(d);const box=el('div',undefined,'day '+(d.getMonth()!==month.getMonth()?'out ':'')+(key===today?'today':''));box.append(button(String(d.getDate()),()=>edit({due:key})));for(const holiday of holidaysForDate(key)){const tag=el('span',holiday.name,'calendar-holiday '+(holiday.federal?'federal':''));tag.title=holiday.observed?'Observed federal holiday':holiday.federal?'Federal holiday':'Calendar observance';box.append(tag);}for(const t of state.tasks.filter(t=>t.start?.slice(0,10)===key||t.due===key))box.append(button(t.title,()=>edit(t)));grid.append(box);}p.append(bar,grid);view.append(p);return;}
 if(tab==='study'){view.append(studyPanel());return;}
 if(tab==='settings'){const p=el('section',undefined,'panel');p.append(el('h2','Preferences'));const f=el('form');for(const [name,label,type,val] of [['studyHours','Maximum study time per day (hours)','number',state.settings.studyHours],['studyStart','Preferred study start','time',state.settings.studyStart],['categories','Workspaces (comma separated)','text',state.settings.categories.join(', ')]]){const l=el('label',label);const i=el('input');i.name=name;i.type=type;i.value=val;i.required=true;if(type==='number'){i.min='1';i.max='12';}l.append(i);f.append(l);}const sb=el('button','Save preferences');sb.type='submit';f.append(sb);f.onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(f));state.settings={studyHours:Number(d.studyHours),studyStart:d.studyStart,categories:[...new Set(d.categories.split(',').map(s=>s.trim()).filter(Boolean))]};save();render();};p.append(f);const imp=el('section',undefined,'panel');imp.append(el('h2','Calendar connections'),el('p','D2L: open Calendar → Settings → enable calendar feeds → Subscribe → All Calendars and Tasks. Copy the private subscription URL below; do not use your KSU password. MuHQ updates on launch and every 15 minutes while open. Alternatively import an ICS file. Only calendar events and due dates are available, not grades or assignment submissions. A direct Brightspace account connection requires KSU administrator registration of an OAuth app; no password is needed for the calendar feed.'));for(const source of ['D2L','When2Work']){const label=el('label',source+' · '+(state.imports[source]||'Not imported yet'));const input=el('input');input.type='file';input.accept='.ics,text/calendar';input.onchange=async()=>{try{const file=input.files[0];if(!file)return;if(file.size>2_000_000)throw Error('Calendar file too large');const incoming=parseIcs(await file.text(),source);if(!incoming.length)throw Error('No supported events found');state.tasks=mergeImports(state.tasks,incoming);state.imports[source]=new Date().toLocaleString();save();render();}catch(e){message(e.message);}};label.append(input);imp.append(label);const link=el('label',source+' private HTTPS calendar URL (optional)');const field=el('input');field.type='password';field.autocomplete='off';field.value=localStorage.getItem(feedKey(source))||'';field.placeholder='https://…';link.append(field);imp.append(link,button('Save '+source+' feed',()=>{try{if(field.value.trim()){const u=new URL(field.value.trim().replace(/^webcal:/i,'https:'));if(u.protocol!=='https:'||u.username||u.password)throw Error('Use an HTTPS calendar URL without embedded login credentials');localStorage.setItem(feedKey(source),u.href);}else localStorage.removeItem(feedKey(source));message('Calendar connection saved. Refreshing…');refreshFeeds(true);}catch(e){message(e.message);}}));}imp.append(button('Refresh feeds now',()=>refreshFeeds(true)),el('p','Private feed links stay in this browser. The personal Mac server can read KSU D2L calendars without browser CORS restrictions. In the standalone HTML, direct feeds depend on the provider; use the launcher or import an ICS file. Never share a private subscription URL.'));const backup=el('section',undefined,'panel');backup.append(el('h2','Backup & restore'),button('Export JSON',()=>{const a=el('a');const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));a.href=url;a.download='muhq-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}),el('p','Restore replaces your current planner. Export a backup first.'));const restore=el('input');restore.type='file';restore.accept='.json';restore.onchange=async()=>{try{const file=restore.files[0];if(!file)return;if(file.size>2_000_000)throw Error('Backup too large');const parsed=JSON.parse(await file.text());if(!Array.isArray(parsed.tasks)||parsed.tasks.some(t=>typeof t.title!=='string'||typeof t.id!=='string'||!Array.isArray(t.subtasks||[])))throw Error('Invalid backup');if(confirm('Replace planner with this backup?')){state=normalize(parsed);save();render();}}catch(e){message(e.message);}};backup.append(restore);const stack=el('div',undefined,'stack');stack.append(p,imp,backup);view.append(stack);}
}

function quickCapture(){
 const p=el('section',undefined,'panel quick');p.append(el('h2','Quick capture'));
 const f=el('form',undefined,'quickform'),title=el('input'),category=el('select'),submit=el('button','Add task');
 title.placeholder='Study algorithms tomorrow at 4pm';title.required=true;title.maxLength=220;title.setAttribute('aria-label','Quick task');category.setAttribute('aria-label','Workspace');
 const auto=el('option','Auto-detect workspace');auto.value='Auto';category.append(auto);for(const c of categories())category.append(el('option',c));category.value='Auto';
 const preview=el('small','Try “Gym tomorrow at 6pm”, “Study next week”, or “Record vocals #Music”.','quick-preview');
 const parse=()=>{
  const t=parseQuickTask(title.value,category.value);
  t.category=categories().find(c=>c.toLowerCase()===t.category.toLowerCase())||t.category;
  return t;
 };
 const update=()=>{const t=parse();preview.textContent=title.value.trim()?[t.title||'Add a task name',t.category,t.due?'Due '+t.due:'No date',t.start?t.start.slice(11)+'–'+t.end.slice(11):''].filter(Boolean).join(' · '):'Try “Gym tomorrow at 6pm”, “Study next week”, or “Record vocals #Music”.';};
 title.oninput=category.onchange=update;
 f.append(title,category,submit);f.onsubmit=e=>{e.preventDefault();const t=parse();if(!t.title){preview.textContent='Include a task name before the date or workspace.';return;}lastWorkspace=t.category;state.tasks.push({id:crypto.randomUUID(),...t,title:t.title.slice(0,150),status:'To do',priority:2,repeat:'none',subtasks:[]});save();render();};p.append(f,preview);return p;
}
const minsText=n=>n>=60?Math.floor(n/60)+'h'+(n%60?' '+n%60+'m':''):n+'m';
function addStudyBlocks(blocks){
 for(const block of blocks)state.tasks.push({...block,id:crypto.randomUUID(),status:'To do',repeat:'none',subtasks:[]});
 if(blocks.length){save();render();message(blocks.length+' study block'+(blocks.length===1?'':'s')+' added to your calendar.');}
}
function logBlock(t){
 const current=t.actualMinutes??durationMinutes(t);
 const result=prompt('How many minutes did you actually study? Enter 0 if you skipped it.',String(current));
 if(result===null)return;const n=Number(result);
 if(!result.trim()||!Number.isInteger(n)||n<0||n>720){message('Enter whole minutes from 0 to 720.');return;}
 const updated=applyCompletion({...t,status:'Done',actualMinutes:n,commitmentOutcome:n===0?'missed':undefined},t.status,dateKey(new Date()));
 state.tasks=state.tasks.map(item=>item.id===t.id?updated:item);if(t.status!=='Done')addNext(updated);save();render();
}
function studyOverview(){
 const p=el('section',undefined,'panel study-summary'),head=el('div',undefined,'heading');
 const plan=adaptiveStudyPlan(state.tasks,state.settings);
 head.append(el('h2','Study outlook'),button('Open study plan',()=>{tab='study';render();}));
 const metrics=el('div',undefined,'progress-mini');
 for(const [name,n] of [['Studied this week',plan.thisWeek],['Prep still needed',plan.remaining],['New study time to schedule',plan.suggested]]){
  const cell=el('div');cell.append(el('small',name),el('b',minsText(n)));metrics.append(cell);
 }
 p.append(head,metrics);
 if(plan.shortfall)p.append(el('p',minsText(plan.shortfall)+' cannot fit before deadlines or within the next seven days. Review your task durations and priorities.','study-warning'));
 if(plan.missed)p.append(el('small',minsText(plan.missed)+' of past study blocks are unconfirmed and not counted as completed.'));
 if(!plan.rows.length)p.append(el('small','Add school tasks or connect the D2L calendar in Settings to plan the next seven days.'));
 return p;
}
function studyPanel(){
 const plan=adaptiveStudyPlan(state.tasks,state.settings),stack=el('div',undefined,'stack');
 const summary=studyOverview();summary.querySelector('.heading button')?.remove();
 const header=el('p','Recommendations use deadlines, duration, your calendar and confirmed time. Readiness changes the estimate; it is not a grade prediction.');
 summary.append(header);stack.append(summary);
 const assignments=el('section',undefined,'panel');assignments.append(el('h2','What to work on'));
 if(!plan.rows.length)assignments.append(el('p','No open school deadlines or unscheduled school tasks in the next seven days.'));
 for(const row of plan.rows){
  const item=el('div',undefined,'study-item'),title=el('div',undefined,'heading');
  title.append(el('strong',row.task.title),el('small',row.task.due?'Due '+row.task.due:'No deadline'));item.append(title);
  const meter=el('progress');meter.max=Math.max(1,row.target);meter.value=Math.min(row.target,row.studied);meter.setAttribute('aria-label','Confirmed study time');
  item.append(el('small',minsText(row.studied)+' studied / '+minsText(row.target)+' duration · '+minsText(row.planned)+' already planned'),meter);
  const buttons=el('div',undefined,'actions study-checkin');
  for(const [val,label] of [['needs-more','Need practice'],['on-track','On track'],['ready','Feel ready']]){
   const b=button(label,()=>{row.task.studyConfidence=val;save();render();},(row.task.studyConfidence||'on-track')===val?'':'secondary');b.setAttribute('aria-pressed',String((row.task.studyConfidence||'on-track')===val));buttons.append(b);
  }
  buttons.append(button('Edit duration',()=>edit(row.task)),button('Start focus',()=>beginFocus(row.task),''));
  item.append(buttons);
  if(row.shortfall)item.append(el('small',minsText(row.shortfall)+' still needs a time slot.','study-warning'));
  assignments.append(item);
 }
 stack.append(assignments);
 const scheduled=state.tasks.filter(t=>(t.studyFor||commitmentKind(t)==='Study'&&scheduledCommitment(t))&&t.status!=='Done').sort((a,b)=>(a.start||'').localeCompare(b.start||''));
 const checkins=el('section',undefined,'panel');checkins.append(el('h2','Study check-ins'),el('p','Mark a block studied or log a different duration. Unconfirmed blocks never count as study.'));
 if(!scheduled.length)checkins.append(el('small','No scheduled study blocks yet.'));
 for(const t of scheduled.slice(0,30))checkins.append(taskRow(t));
 stack.append(checkins);
 const recommendations=el('section',undefined,'panel');const headings=el('div',undefined,'heading');
 headings.append(el('h2','Suggested blocks · next 7 days'));
 if(plan.blocks.length)headings.append(button('Add all '+plan.blocks.length+' blocks',()=>addStudyBlocks(adaptiveStudyPlan(state.tasks,state.settings).blocks),''));
 recommendations.append(headings);
 if(!plan.blocks.length)recommendations.append(el('p',plan.remaining?'No additional blocks fit now. Complete existing blocks or adjust your availability.':'No further study blocks needed for the current estimates.'));
 for(const day of plan.days){
  const blocks=plan.blocks.filter(b=>b.due===day.date);
  if(!blocks.length)continue;
  const dayHead=el('div',undefined,'heading study-day');
  dayHead.append(el('strong',new Date(day.date+'T12:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})+' · '+minsText(day.suggested)),button('Add day',()=>addStudyBlocks(adaptiveStudyPlan(state.tasks,state.settings).blocks.filter(b=>b.due===day.date))));
  recommendations.append(dayHead);
  for(const b of blocks){const row=el('div',undefined,'task'),left=el('div',undefined,'taskmain');left.append(el('strong',b.title),el('small',b.start.slice(11)+' – '+b.end.slice(11)+' · '+minsText(b.minutes)));row.append(left,button('Add',()=>{const fresh=adaptiveStudyPlan(state.tasks,state.settings).blocks.find(x=>x.studyFor===b.studyFor&&x.start===b.start);if(fresh)addStudyBlocks([fresh]);else render();}));recommendations.append(row);}
 }
 stack.append(recommendations);return stack;
}
function weekPanel(){
 const p=el('section',undefined,'panel week');p.append(el('h2','Weekly workload'),el('small','Booked time, due coursework and recommended study blocks. Monday–Sunday. D2L deadlines are not booked appointments.'));
 const plan=adaptiveStudyPlan(state.tasks,state.settings),grid=el('div',undefined,'weekgrid');
 for(const d of weekLoad(state.tasks,new Date(),t=>t.category==='School'&&t.calendarKind!=='appointment'?studyEffort(t):estimateMinutes(t))){
  const col=el('div',undefined,'weekdaycard');col.append(el('strong',d.label),el('small',d.date.slice(5)));
  const meter=el('meter');meter.min=0;meter.max=1440;meter.value=Math.min(1440,d.booked);meter.setAttribute('aria-label',d.booked+' minutes booked');
  const rec=plan.days.find(day=>day.date===d.date);
  col.append(meter,el('small',minsText(d.booked)+' booked'),el('small',d.due+' due · '+minsText(d.unscheduled)+' duration due'));
  if(rec?.suggested)col.append(el('strong',minsText(rec.suggested)+' suggested','study-accent'));grid.append(col);
 }
 p.append(grid);return p;
}
function elapsedFocus(timer,now=Date.now()){
 return Math.min(720*60000,Math.max(0,Number(timer?.elapsedMs)||0)+(timer?.startedAt?Math.max(0,now-timer.startedAt):0));
}
function beginFocus(task){
 if(state.studyTimer){tab='today';render();if(state.studyTimer.taskId!==task.id)message('Finish or discard the active focus session first.');return;}
 state.studyTimer={taskId:task.id,elapsedMs:0,startedAt:Date.now(),budget:Math.min(120,task.category==='School'?studyEffort(task):estimateMinutes(task))};tab='today';save();render();
}
function updateFocusClock(){
 const clock=$('#focusClock');if(!clock||!state.studyTimer)return;
 const sec=Math.floor(elapsedFocus(state.studyTimer)/1000);
 clock.textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');
}
function finishFocus(){
 const timer=state.studyTimer;if(!timer)return;
 const task=state.tasks.find(t=>t.id===timer.taskId),minutes=Math.max(0,Math.min(720,Math.round(elapsedFocus(timer)/60000)));
 if(task?.studyFor||(task&&scheduledCommitment(task))){
  const updated=applyCompletion({...task,status:'Done',actualMinutes:minutes,commitmentOutcome:minutes===0?'missed':undefined},task.status,dateKey(new Date()));
  state.tasks=state.tasks.map(t=>t.id===task.id?updated:t);if(task.status!=='Done')addNext(updated);
 }else if(task&&String(task.category).toLowerCase()==='school'&&minutes){
  state.tasks.push({id:crypto.randomUUID(),studyFor:task.id,title:'Study: '+task.title,category:'School',status:'Done',actualMinutes:minutes,completedOn:dateKey(new Date()),due:dateKey(new Date()),repeat:'none',subtasks:[],priority:2});
 }else if(task&&minutes){task.actualMinutes=(task.actualMinutes||0)+minutes;}
 state.studyTimer=null;save();render();message(minutes+' minute'+(minutes===1?'':'s')+' completed'+(task?.studyFor||task?.category?.toLowerCase()==='school'?' · study plan updated.':task&&scheduledCommitment(task)?' · commitment updated.':'. Mark the task done if it is finished.'));
}
function focusPanel(){
 const p=el('section',undefined,'panel focus-workspace');p.append(el('h2','Active focus session'));
 const timer=state.studyTimer,task=timer&&state.tasks.find(t=>t.id===timer.taskId);
 if(timer){
  p.append(el('strong',task?.title||'Task removed'),el('p',timer.startedAt?'Session running':'Session paused'));
  const clock=el('div','00:00','focus-clock');clock.id='focusClock';p.append(clock,el('small','Suggested session: '+minsText(timer.budget)+' · finish when you stop working on the task.'));
  const actions=el('div',undefined,'actions');actions.append(button(timer.startedAt?'Pause':'Resume',()=>{if(timer.startedAt){timer.elapsedMs=elapsedFocus(timer);timer.startedAt=null;}else timer.startedAt=Date.now();save();render();}),button('Finish & log',finishFocus,''),button('Discard',()=>{if(confirm('Discard this session without logging time?')){state.studyTimer=null;save();render();}}));p.append(actions);queueMicrotask(updateFocusClock);
  return p;
 }
 return p;
}
setInterval(updateFocusClock,1000);
function routineProgress(items){
 const count=items.filter(i=>i.done).length;
 const wrap=el('div',undefined,'routine-progress'),bar=el('progress');
 bar.max=Math.max(items.length,1);bar.value=count;bar.setAttribute('aria-label','Before the end of the day progress');
 wrap.append(el('strong',count+' of '+items.length+' complete'),bar);return wrap;
}
function routineSummary(){
 const items=routineForDate(state.routine,dateKey(new Date()));
 const p=el('section',undefined,'panel routine-summary'),head=el('div',undefined,'heading');
 head.append(el('h2','Today’s non-negotiables'),button('Open checklist',()=>{tab='routine';routineDate='';routineEditing=false;render();}));
 p.append(head,routineProgress(items));return p;
}
function routineSelect(values,current,label){
 const select=el('select');select.setAttribute('aria-label',label);
 for(const value of values)select.append(el('option',value));
 select.value=current;return select;
}
function routinePanel(){
 const today=dateKey(new Date()),day=routineDate||today,items=routineForDate(state.routine,day);
 const stack=el('div',undefined,'stack'),p=el('section',undefined,'panel routine-panel'),head=el('div',undefined,'heading');
 head.append(el('h2','Before the end of the day'),button(routineEditing?'Done editing':'Edit checklist',()=>{routineEditing=!routineEditing;render();}));
 const date=el('input');date.type='date';date.value=day;date.max=today;date.setAttribute('aria-label','Checklist date');
 date.onchange=()=>{if(date.value&&date.value<=today){routineDate=date.value===today?'':date.value;render();}};
 const datebar=el('div',undefined,'toolbar routine-date');
 datebar.append(date,button('Today',()=>{routineDate='';render();}));p.append(head,datebar,routineProgress(items));
 if(!items.length)p.append(el('p','Nothing on the checklist for this day. Edit it to add something.'));
 const block=el('div',undefined,'routine-group');
 for(const item of items){
  const label=el('label',undefined,'routine-check '+(item.done?'checked':'')),check=el('input');check.type='checkbox';check.checked=item.done;
  check.onchange=()=>{setRoutineDone(state.routine,day,item.id,check.checked);save();render();};
  const content=el('span');content.append(el('strong',item.title),el('small',item.frequency));
  label.append(check,content);block.append(label);
 }
 p.append(block);
 stack.append(p);
 if(routineEditing){
  const editor=el('section',undefined,'panel routine-editor');editor.append(el('h2','Manage non-negotiables'),el('p','Choose your must-do items for the day. Changes affect the checklist template; existing completion dates are kept for items you retain.'));
  for(const item of state.routine.items){
   const row=el('form',undefined,'routine-edit-row'),title=el('input');title.value=item.title;title.required=true;title.maxLength=160;title.setAttribute('aria-label','Checklist item');
   const freq=routineSelect(frequencies,item.frequency,'Frequency');
   const submit=el('button','Save');submit.type='submit';
   const remove=button('Remove',()=>{if(confirm('Remove this checklist item and its completion history?')){state.routine.items=state.routine.items.filter(i=>i.id!==item.id);state.routine=normalizeRoutine(state.routine);save();render();}});
   row.append(title,freq,submit,remove);
   row.onsubmit=e=>{e.preventDefault();if(!title.value.trim())return;Object.assign(item,{title:title.value.trim(),period:'Evening',frequency:freq.value});save();render();};
   editor.append(row);
  }
  const add=el('form',undefined,'routine-add'),title=el('input');title.placeholder='Add a non-negotiable…';title.maxLength=160;title.required=true;title.setAttribute('aria-label','New non-negotiable');
  const freq=routineSelect(frequencies,'Daily','Frequency'),submit=el('button','Add item');submit.type='submit';
  add.append(title,freq,submit);add.onsubmit=e=>{e.preventDefault();if(!title.value.trim())return;if(state.routine.items.length>=60){message('Limit: 60 checklist items. Remove one before adding another.');return;}state.routine.items.push({id:crypto.randomUUID(),title:title.value.trim(),period:'Evening',frequency:freq.value});save();render();};
  editor.append(add);stack.append(editor);
 }
 return stack;
}

function markMissed(t){
 const updated=applyCompletion({...t,status:'Done',commitmentOutcome:'missed',...(commitmentKind(t)==='Study'?{actualMinutes:0}:{})},t.status,dateKey(new Date()));
 state.tasks=state.tasks.map(x=>x.id===t.id?updated:x);const ids=new Set(state.tasks.map(x=>x.id));addNext(updated);const created=state.tasks.filter(x=>!ids.has(x.id));save();render();offerUndo('Marked missed',()=>{state.tasks=state.tasks.map(x=>x.id===t.id?t:x).filter(x=>!created.some(c=>c.id===x.id));save();render();});
}
function newCommitment(kind){
 const start=new Date();start.setMinutes(0,0,0);start.setHours(start.getHours()+1);
 const stamp=dateKey(start)+'T'+String(start.getHours()).padStart(2,'0')+':00';
 edit({title:kind==='Study'?'Study session':kind==='Gym'?'Gym session':'Music session',category:kind==='Study'?'School':kind,start:stamp,end:plusHours(stamp,1),due:dateKey(start)});
}
function commitmentCheckins(){
 const p=el('section',undefined,'panel commitment-checkins'),head=el('div',undefined,'heading');
 head.append(el('h2','Commitments'),button('View consistency',()=>{tab='progress';progressMode='month';progressPeriod='';render();}));p.append(head);
 const actions=el('div',undefined,'actions');for(const kind of ['Study','Gym','Music'])actions.append(button('+ '+kind,()=>newCommitment(kind)));p.append(actions);
 const now=Date.now(),today=dateKey(new Date()),eligible=state.tasks.filter(t=>scheduledCommitment(t)&&t.status!=='Done');
 const check=eligible.filter(t=>+new Date(t.start)<=now||t.start.slice(0,10)===today).sort((a,b)=>a.start.localeCompare(b.start)).slice(0,12);
 if(!check.length)p.append(el('small','Nothing to check in on yet. Schedule a study, gym or music block to start tracking consistency.'));
 for(const t of check){
  const row=el('div',undefined,'task'),main=el('div',undefined,'taskmain'),past=+new Date(t.end)<=now,live=+new Date(t.start)<=now;
  main.append(el('strong',t.title),el('small',commitmentKind(t)+' · '+t.start.replace('T',' ')+'–'+t.end.slice(11)+' · '+(past?'Check-in needed':live?'Scheduled now':'Upcoming')));
  const buttons=el('div',undefined,'actions');
  if(live){buttons.append(button('Did it',()=>complete(t),''),button('Missed',()=>markMissed(t)));if(!past&&commitmentKind(t)==='Study')buttons.append(button('Start focus',()=>beginFocus(t)));}
  buttons.append(button('Edit',()=>edit(t)));row.append(main,buttons);p.append(row);
 }
 return p;
}
function accountabilityPanel(period){
 const panel=el('section',undefined,'panel accountability');panel.append(el('h2','Commitment consistency'),el('p','Kept ÷ ended commitments. Upcoming blocks are excluded. Unconfirmed, partial and missed are separate; a late cancellation stays in history.'));
 const rows=commitmentSummary(state.tasks,state.commitmentHistory,period),grid=el('div',undefined,'accountability-grid');
 for(const row of rows){
  const card=el('article',undefined,'accountability-card');card.append(el('h3',row.activity),el('strong',row.percent===null?'—':row.percent+'%','adherence-score'));
  const meter=el('progress');meter.max=Math.max(1,row.total);meter.value=row.kept;meter.setAttribute('aria-label',row.activity+' kept commitments');card.append(meter,el('small',row.kept+' kept / '+row.total+' ended'),el('small',row.missed+' missed · '+row.partial+' partial · '+row.unconfirmed+' unconfirmed'),el('small',minsText(row.confirmedMinutes)+' confirmed / '+minsText(row.plannedMinutes)+' planned'),el('small',row.upcoming+' upcoming'));
  if(row.missedDays.length)card.append(el('small','Missed dates: '+row.missedDays.map(d=>d.slice(5)).join(', '),'study-warning'));
  const events=row.events.filter(e=>e.outcome!=='upcoming').slice(0,15);
  if(events.length){const details=el('details');details.append(el('summary','Recent commitments'));for(const e of events){const line=el('div',undefined,'commitment-event');line.append(el('strong',e.start.slice(0,10)+' · '+e.title),el('small',e.outcome+(e.reason?' · '+e.reason:'')));details.append(line);}card.append(details);}
  grid.append(card);
 }panel.append(grid);return panel;
}

function currentPeriod(){const today=dateKey(new Date());return progressMode==='month'?today.slice(0,7):today.slice(0,4);}
function progressSummaryCard(){
 const period=dateKey(new Date()).slice(0,7),result=progressSummary(state.tasks,state.routine,period);
 const p=el('section',undefined,'panel progress-summary'),head=el('div',undefined,'heading');
 head.append(el('h2','This month'),button('View progress',()=>{tab='progress';progressMode='month';progressPeriod='';render();}));p.append(head);
 const row=el('div',undefined,'progress-mini');
 for(const [name,value] of [['Tasks completed',result.tasks],['Checklist checkoffs',result.routine],['Active days',result.activeDays]]){
  const item=el('div');item.append(el('b',value),el('small',name));row.append(item);
 }
 p.append(row);return p;
}
function progressComparison(current,previous){
 if(previous===0)return current===0?'No recorded change':'New activity vs. previous period';
 const delta=current-previous;return delta===0?'Same as previous period':(delta>0?'+':'')+delta+' vs. previous period';
}
function progressPanel(){
 const period=progressPeriod||currentPeriod(),result=progressSummary(state.tasks,state.routine,period),prior=progressSummary(state.tasks,state.routine,shiftProgressPeriod(period,-1));
 const stack=el('div',undefined,'stack'),p=el('section',undefined,'panel progress-panel');
 const head=el('div',undefined,'heading'),title=el('h2',progressMode==='month'?'Monthly progress':'Yearly progress');
 const actions=el('div',undefined,'actions');
 actions.append(button('Monthly',()=>{progressMode='month';progressPeriod='';render();},progressMode==='month'?'':'secondary'),button('Yearly',()=>{progressMode='year';progressPeriod='';render();},progressMode==='year'?'':'secondary'));
 head.append(title,actions);p.append(head);
 const dates=el('div',undefined,'toolbar progress-period');
 const input=el('input');input.type=progressMode==='month'?'month':'number';input.value=period;input.max=currentPeriod();
 if(progressMode==='year'){input.min='1900';input.step='1';}input.setAttribute('aria-label',progressMode==='month'?'Progress month':'Progress year');
 input.onchange=()=>{if((progressMode==='month'?/^\d{4}-(0[1-9]|1[0-2])$/:/^\d{4}$/).test(input.value)&&input.value<=currentPeriod()){progressPeriod=input.value;render();}};
 const back=button('Previous',()=>{progressPeriod=shiftProgressPeriod(period,-1);render();});
 const next=button('Next',()=>{const candidate=shiftProgressPeriod(period,1);if(candidate<=currentPeriod()){progressPeriod=candidate;render();}});next.disabled=period>=currentPeriod();
 dates.append(back,input,next,button('Current',()=>{progressPeriod='';render();}));p.append(dates);
 const metrics=el('div',undefined,'progress-metrics');
 for(const [name,value,old] of [['Tasks completed',result.tasks,prior.tasks],['Checklist checkoffs',result.routine,prior.routine],['Active days',result.activeDays,prior.activeDays]]){
  const item=el('div',undefined,'progress-metric');item.append(el('small',name),el('b',value),el('small',progressComparison(value,old)));metrics.append(item);
 }
 p.append(metrics,el('p',progressMode==='month'?'Weekly groups show activity during days 1–7, 8–14, and so on.':'Monthly groups show completed tasks and checked non-negotiables.'));
 const chart=el('div',undefined,'progress-chart'),legend=el('div',undefined,'progress-legend');legend.append(el('span','Tasks','task-legend'),el('span','Non-negotiables','routine-legend'));p.append(legend);
 const max=Math.max(1,...result.bins.flatMap(b=>[b.tasks,b.routine]));
 for(const b of result.bins){
  const row=el('div',undefined,'progress-chart-row'),tracks=el('div',undefined,'progress-tracks');
  for(const [value,kind] of [[b.tasks,'task'],[b.routine,'routine']]){
   const line=el('div',undefined,'progress-track-line'),track=el('div',undefined,'progress-track');
   // Progress bars use a native progress element to avoid inline-style restrictions on the hosted app.
   const meter=el('progress');meter.max=max;meter.value=value;meter.setAttribute('aria-label',kind+' '+b.label+': '+value);track.append(meter);line.append(track,el('small',value));line.classList.add(kind);tracks.append(line);
  }
  row.append(el('strong',b.label),tracks);chart.append(row);
 }
 p.append(chart);
 if(result.undated)p.append(el('small',result.undated+' older completed task(s) have no recorded completion date and are not included in period totals.'));
 stack.append(p,accountabilityPanel(period));
 const goalPanel=el('section',undefined,'panel progress-goals');goalPanel.append(el('h2','Goals for '+period),el('p','Set optional completion targets for this period. Use 0 to leave a target unset.'));
 const goals=state.progressGoals[period]||{tasks:0,routine:0},form=el('form',undefined,'progress-goal-form');
 for(const [name,label,count] of [['tasks','Task completions',result.tasks],['routine','Checklist checkoffs',result.routine]]){
  const block=el('div',undefined,'goal-block'),l=el('label',label),i=el('input');i.type='number';i.name=name;i.min=0;i.max=100000;i.step=1;i.required=true;i.value=goals[name];l.append(i);block.append(l);
  if(goals[name]>0){const meter=el('progress');meter.max=goals[name];meter.value=Math.min(count,goals[name]);meter.setAttribute('aria-label',label+' goal');block.append(meter,el('small',count+' / '+goals[name]+' · '+Math.round(count/goals[name]*100)+'%'));}
  form.append(block);
 }
 const submit=el('button','Save goals');submit.type='submit';form.append(submit);
 form.onsubmit=e=>{e.preventDefault();const f=new FormData(form);state.progressGoals=normalizeGoals({...state.progressGoals,[period]:{tasks:Number(f.get('tasks')),routine:Number(f.get('routine'))}});save();render();};goalPanel.append(form);stack.append(goalPanel);
 const categories=el('section',undefined,'panel');categories.append(el('h2','Completions by workspace'));
 if(!result.categories.length)categories.append(el('p','No date-tracked completions in this period.'));
 else for(const c of result.categories){const row=el('div',undefined,'progress-category');row.append(el('strong',c.name),el('span',c.count+' completed'));categories.append(row);}
 stack.append(categories);return stack;
}
