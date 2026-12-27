import {dateKey, urgency} from './planner.js';

// Estimate task length when the user has not supplied one yet.
export function estimateMinutes(task) {
  const custom = Number(task.minutes);
  if (Number.isFinite(custom) && custom >= 5 && custom <= 720) return custom;
  const scheduled = (+new Date(task.end) - +new Date(task.start)) / 60000;
  return Number.isFinite(scheduled) && scheduled > 0 ? Math.min(720, Math.round(scheduled)) : 60;
}

// Choose tasks that actually fit the available time. Avoid scheduling the same task twice.
export function focusPlan(tasks, budget, now = new Date()) {
  let remaining = Math.max(0, Math.min(720, Number(budget) || 0));
  const candidates = tasks.filter(t => t.status !== 'Done' && !t.start && !t.studyFor)
    .sort((a,b) => urgency(b,now)-urgency(a,now) || estimateMinutes(a)-estimateMinutes(b));
  const chosen = [];
  for (const t of candidates) {
    const minutes = estimateMinutes(t);
    if (minutes > remaining) continue;
    chosen.push({task:t, minutes});
    remaining -= minutes;
  }
  return {chosen, remaining};
}

export function weekLoad(tasks, now = new Date(), estimate = estimateMinutes) {
  const start = new Date(now); start.setHours(0,0,0,0);
  start.setDate(start.getDate()-((start.getDay()+6)%7));
  return Array.from({length:7},(_,i) => {
    const day = new Date(start); day.setDate(day.getDate()+i);
    const end = new Date(day); end.setDate(end.getDate()+1);
    const intervals = tasks.filter(t=>t.status!=='Done' && t.start && t.end)
      .map(t=>[Math.max(+day,+new Date(t.start)),Math.min(+end,+new Date(t.end))])
      .filter(([a,b])=>a<b).sort((a,b)=>a[0]-b[0]);
    let ms=0, last=+day;
    for(const [a,b] of intervals){if(b>last)ms+=b-Math.max(a,last);last=Math.max(last,b);}
    const due = tasks.filter(t=>t.status!=='Done' && t.due===dateKey(day));
    return {date:dateKey(day), label:day.toLocaleDateString(undefined,{weekday:'short'}), booked:Math.round(ms/60000), due:due.length, unscheduled:due.filter(t=>!t.start).reduce((sum,t)=>sum+estimate(t),0)};
  });
}
