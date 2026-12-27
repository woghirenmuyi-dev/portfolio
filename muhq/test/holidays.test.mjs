import {test} from 'node:test';
import assert from 'node:assert/strict';
import {holidaysForDate,holidayDatePhrase} from '../public/holidays.js';
import {parseQuickTask} from '../public/quick-add.js';
test('actual and observed federal holidays remain distinct',()=>{
 assert.ok(holidaysForDate('2026-07-03').some(h=>h.id==='independence'&&h.observed));
 assert.ok(holidaysForDate('2026-07-04').some(h=>h.id==='independence'&&!h.observed));
 assert.ok(holidaysForDate('2021-12-31').some(h=>h.id==='new-years-day'&&h.observed));
 assert.ok(holidaysForDate('2027-03-28').some(h=>h.id==='easter'));
});
test('holiday quick add knows the next occurrence and keeps ordinary titles',()=>{
 const now=new Date(2026,11,21,10);
 assert.equal(parseQuickTask('Call Mom on Christmas at 4pm','Auto',now).start,'2026-12-25T16:00');
 assert.equal(parseQuickTask('Buy Christmas gifts','Auto',now).due,'');
 assert.equal(holidayDatePhrase('Call on Christmas observed',new Date(2026,11,27)).date,'2027-12-24');
});
