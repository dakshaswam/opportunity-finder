import assert from 'node:assert/strict';
import { googleCalendarUrl, reminderFor, shortcutUrl } from '../src/lib/reminderPayload';

const l = { name: 'Rice Business Plan Competition', host: 'Rice Alliance', deadline: '2027-01-29', applyUrl: 'https://rbpc.rice.edu/apply', sourceUrl: 'https://rbpc.rice.edu/' };
const p = reminderFor(l);
assert.equal(p.title, 'Fill out Rice Business Plan Competition');
assert.equal(p.due, 'January 29, 2027 at 9:00 AM');
assert.ok(p.notes.includes('https://rbpc.rice.edu/apply'));

// No deadline: never invent one; remind to check back in a week.
const q = reminderFor({ ...l, deadline: null }, new Date(2026, 11, 22));
assert.equal(q.title, 'Check deadline: Rice Business Plan Competition');
assert.equal(q.due, 'December 29, 2026 at 9:00 AM');

// URL: Apple's documented run-shortcut scheme, JSON text that round-trips.
const url = shortcutUrl(p);
assert.ok(url.startsWith('shortcuts://run-shortcut?name=UT-Opps-Add&input=text&text='));
const sent = JSON.parse(decodeURIComponent(url.split('&text=')[1]));
assert.deepEqual(sent, { title: p.title, due: p.due, notes: p.notes });

// Fallback: all-day Google Calendar event on the due date.
assert.ok(googleCalendarUrl(p).includes('dates=20270129%2F20270130'));
console.log('reminders tests passed');
