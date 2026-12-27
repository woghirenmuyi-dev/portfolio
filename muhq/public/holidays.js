import {dateKey} from './planner.js';

// US federal calendar, plus commonly requested observances. Dates are local.
const dayAt=(year,month,day)=>new Date(year,month-1,day,12);
const nthWeekday=(year,month,weekday,n)=>{
 const first=dayAt(year,month,1);
 return dayAt(year,month,1+(weekday-first.getDay()+7)%7+(n-1)*7);
};
const lastWeekday=(year,month,weekday)=>{
 const last=dayAt(year,month+1,0);
 last.setDate(last.getDate()-(last.getDay()-weekday+7)%7);return last;
};
function easterSunday(year){
 const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25);
 const g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4;
 const l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
 return dayAt(year,Math.floor((h+l-7*m+114)/31),(h+l-7*m+114)%31+1);
}
function holidayRows(year){
 const fixed=[
  ['new-years-day','New Year’s Day',1,1],['juneteenth','Juneteenth',6,19],
  ['independence','Independence Day',7,4],['veterans','Veterans Day',11,11],['christmas','Christmas Day',12,25]
 ];
 const rows=[];
 const add=(id,name,date,federal=false,observed=false)=>rows.push({id,name,date:dateKey(date),federal,observed});
 for(const [id,name,month,day] of fixed){
  if(id==='juneteenth'&&year<2021)continue;
  const date=dayAt(year,month,day);add(id,name,date,true);
  if([0,6].includes(date.getDay())){
   const shifted=new Date(date);shifted.setDate(date.getDate()+(date.getDay()===6?-1:1));
   add(id,name+' (observed)',shifted,true,true);
  }
 }
 for(const [id,name,date] of [
  ['mlk','Martin Luther King Jr. Day',nthWeekday(year,1,1,3)],
  ['presidents','Presidents’ Day',nthWeekday(year,2,1,3)],
  ['memorial','Memorial Day',lastWeekday(year,5,1)],
  ['labor','Labor Day',nthWeekday(year,9,1,1)],
  ['columbus','Columbus / Indigenous Peoples’ Day',nthWeekday(year,10,1,2)],
  ['thanksgiving','Thanksgiving',nthWeekday(year,11,4,4)]
 ])add(id,name,date,true);
 for(const [id,name,date] of [
  ['valentines','Valentine’s Day',dayAt(year,2,14)],['easter','Easter',easterSunday(year)],
  ['mothers','Mother’s Day',nthWeekday(year,5,0,2)],['fathers','Father’s Day',nthWeekday(year,6,0,3)],
  ['halloween','Halloween',dayAt(year,10,31)],['christmas-eve','Christmas Eve',dayAt(year,12,24)],
  ['new-years-eve','New Year’s Eve',dayAt(year,12,31)]
 ])add(id,name,date);
 return rows;
}
export function holidaysForDate(key){
 const year=Number(String(key).slice(0,4));
 if(!Number.isInteger(year)||year<1900||year>2200)return [];
 return [year-1,year,year+1].flatMap(holidayRows).filter(row=>row.date===key);
}
const aliases=[
 ['christmas-eve',"christmas eve"],['new-years-eve',"new year['’]?s eve"],
 ['new-years-day',"new year['’]?s(?: day)?"],['christmas','christmas(?: day)?'],
 ['thanksgiving','thanksgiving(?: day)?'],['mlk','(?:martin luther king(?: jr\\.?)? day|mlk day)'],
 ['presidents',"presidents['’]? day|washington['’]s birthday"],['memorial','memorial day'],
 ['juneteenth','juneteenth'],['independence','independence day|(?:the )?fourth of july'],
 ['labor','labor day'],['columbus',"columbus day|indigenous peoples['’]? day"],
 ['veterans','veterans day'],['valentines',"valentine['’]?s day"],['easter','easter(?: sunday)?'],
 ['mothers',"mother['’]?s day"],['fathers',"father['’]?s day"],['halloween','halloween']
];
export function holidayDatePhrase(text,now=new Date()){
 const today=dateKey(now),year=now.getFullYear();
 for(const [id,pattern] of aliases){
  // Require a date preposition, "next", or a trailing holiday so "Christmas gifts" stays a title.
  const full=new RegExp('(?:\\b(?:on|by|before|next)\\s+)(?:'+pattern+')(?:\\s+\\(?(observed)\\)?)?\\b|\\b(?:'+pattern+')(?:\\s+\\(?(observed)\\)?)?(?=\\s*(?:$|[,.!?]|at\\s))','i');
  const match=text.match(full);if(!match)continue;
  const observed=Boolean(match[1]||match[2]),next=/^next\s/i.test(match[0]);
  const candidates=[year-1,year,year+1,year+2].flatMap(y=>{
   const rows=holidayRows(y).filter(row=>row.id===id);
   return observed&&rows.some(row=>row.observed)?rows.filter(row=>row.observed):rows.filter(row=>!row.observed);
  }).sort((a,b)=>a.date.localeCompare(b.date));
  const result=candidates.find(row=>row.date>=today&&(!next||row.date>today));
  if(result)return {match:match[0],date:result.date};
 }
 return null;
}
