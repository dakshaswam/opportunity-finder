import assert from 'node:assert/strict';
import { toOpportunityRow } from '../src/validate.js';
import { triage } from '../src/discover/triage.js';
import { queries } from '../src/discover/queries.js';
import type { ExtractedOpportunity } from '../src/schema.js';

const now = '2026-12-22T00:00:00Z';
const base: ExtractedOpportunity = {
  name: 'Summer Analyst Program', host: 'Example Capital', kind: 'internship', cycle: 'Summer 2027',
  applicationDeadline: '2027-01-31', startDate: '2027-08-10', endDate: '2027-06-01', compensation: '$12,000',
  cost: null, format: 'in_person', location: 'New York', levels: ['undergraduate'], yearsAllowed: null,
  schoolScope: 'any_school', schoolScopeQuote: 'Students from any accredited university may apply.',
  citizenship: 'unclear', citizenshipQuote: null, workAuthQuote: null, description: 'x', applyUrl: '/apply',
  isCurrentCycle: true,
};
const row = (o: Partial<ExtractedOpportunity>, page: string) => toOpportunityRow({ ...base, ...o }, 'https://ex.com/p', page, now).row;

// International: explicit wording kept; CPT/OPT support counts; negations never count.
const p1 = 'Students from any accredited university may apply. International students on F-1 visas are welcome to apply using CPT.';
assert.equal(row({ citizenship: 'open_international', citizenshipQuote: 'International students on F-1 visas are welcome to apply using CPT.' }, p1).eligibility, 'open_international');
const p2 = 'Students from any accredited university may apply. We do not sponsor visas for this program.';
assert.equal(row({ citizenship: 'open_international', citizenshipQuote: 'We do not sponsor visas for this program.' }, p2).eligibility, 'unclear');
const p3 = 'Students from any accredited university may apply. Applicants can opt in to our newsletter.';
assert.equal(row({ citizenship: 'open_international', citizenshipQuote: 'Applicants can opt in to our newsletter.' }, p3).eligibility, 'unclear');

// "Authorized to work" is not U.S.-only (CPT), but the sentence is kept as a work-auth note.
const p4 = 'Students from any accredited university may apply. Candidates must be authorized to work in the United States.';
const r4 = row({ citizenship: 'us_only', citizenshipQuote: 'Candidates must be authorized to work in the United States.', workAuthQuote: 'Candidates must be authorized to work in the United States.' }, p4);
assert.equal(r4.eligibility, 'unclear');
assert.equal(r4.work_auth_note, 'Candidates must be authorized to work in the United States.');
// Clearance / citizenship really is U.S.-only.
const p5 = 'Students from any accredited university may apply. Applicants must be U.S. citizens.';
assert.equal(row({ citizenship: 'us_only', citizenshipQuote: 'Applicants must be U.S. citizens.' }, p5).eligibility, 'us_only');
// Invented work-auth quote is dropped.
assert.equal(row({ workAuthQuote: 'We sponsor H-1B visas for all interns.' }, p1).work_auth_note, null);

// Dates: swapped start/end fixed; apply URL resolved.
const r6 = row({}, p1);
assert.equal(r6.start_date, '2027-06-01');
assert.equal(r6.end_date, '2027-08-10');
assert.equal(r6.apply_url, 'https://ex.com/apply');

// Triage for programs: real program pages pass, listicles and senior jobs don't.
const Y = 2027;
const ok = triage({ url: 'https://janestreet.com/x', title: 'Summer 2027 Internship Program for Undergraduates', snippet: 'Apply by January. International students welcome. Paid.' }, Y, 'opportunities');
assert.ok(ok.score >= 5, `program page scored ${ok.score}`);
assert.ok(triage({ url: 'https://blog.ex.com/a', title: 'Top 50 internships for students in 2027', snippet: 'Our list of the best' }, Y, 'opportunities').score < 5);
assert.ok(triage({ url: 'https://ex.com/j', title: 'Senior Manager, 5+ years', snippet: 'Full-time role' }, Y, 'opportunities').score < 5);

// Query rotation covers both tracks, programs twice as often.
const q = queries(new Date('2026-12-22'));
const opp = q.filter((x) => x.track === 'opportunities').length;
const comp = q.filter((x) => x.track === 'competitions').length;
assert.ok(opp > 0 && comp > 0);
assert.ok(q.every((x) => !x.q.includes('{Y}')));
assert.equal(q[0].track, 'opportunities');

console.log(`opportunity tests passed (${opp} program + ${comp} competition queries)`);
