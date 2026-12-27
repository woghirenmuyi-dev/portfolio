import {test} from 'node:test';import assert from 'node:assert/strict';
import {validateD2LFeed,getD2LCalendar} from '../calendar-feed.mjs';
import {parseIcs,mergeImports} from '../public/planner.js';
const url='https://kennesaw.view.usg.edu/d2l/le/calendar/feed/user/feed.ics?token=example';
test('only trusted exact Brightspace calendar URL allowed; no credentials, redirects or arbitrary hosts',()=>{
 assert.equal(validateD2LFeed(url),url);
 assert.equal(validateD2LFeed(url.replace('https:','webcal:')),url);
 for(const bad of [url.replace('kennesaw.view.usg.edu','127.0.0.1'),url.replace('kennesaw.view.usg.edu','kennesaw.view.usg.edu.evil.test'),url.replace('https:','http:'),url.replace('https://','https://user:pass@'),url.replace('/feed.ics','/other'),url.replace('kennesaw.view.usg.edu','kennesaw.view.usg.edu:8443')])assert.throws(()=>validateD2LFeed(bad));
});
test('calendar reader refuses HTML and does not follow redirects or send credentials',async()=>{
 const sample='BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n';
 const text=await getD2LCalendar(url,async(u,opts)=>{assert.equal(u,url);assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');return new Response(sample);});
 assert.equal(text,sample);await assert.rejects(()=>getD2LCalendar(url,async()=>new Response('<html>sign in</html>')));
});
test('D2L due date and meeting time classification; imported edits preserve local work',()=>{
 const ics='BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:a\nSUMMARY:Homework due\nDTSTART:20261222T200000\nDTEND:20261222T200000\nEND:VEVENT\nBEGIN:VEVENT\nUID:b\nSUMMARY:Office hours\nDTSTART:20261223T140000\nDTEND:20261223T150000\nEND:VEVENT\nEND:VCALENDAR';
 const [due,meeting]=parseIcs(ics,'D2L');assert.equal(due.calendarKind,'deadline');assert.equal(due.start,'');assert.equal(due.deadlineAt,'2026-12-22T20:00');assert.equal(meeting.calendarKind,'appointment');assert.equal(meeting.start,'2026-12-23T14:00');
 const first=mergeImports([], [due]);first[0].status='Done';first[0].minutes=120;
 const updated=mergeImports(first,parseIcs(ics.replace('20261222','20261224'),'D2L'));assert.equal(updated.find(t=>t.externalId==='a:').status,'Done');assert.equal(updated.find(t=>t.externalId==='a:').minutes,120);
});
