import assert from 'node:assert/strict';
import { quoteAppears, toRow } from '../src/validate.js';

const page = `The 2027 Collegiate Pitch is open to all full-time undergraduate students, regardless of citizenship.
Teams of 3–4 students from any accredited university may apply. Registration closes January 30, 2027.`;

// quote present (curly quote / punctuation differences tolerated)
assert.equal(quoteAppears('open to all full-time undergraduate students, regardless of citizenship', page), true);
assert.equal(quoteAppears('Teams of 3-4 students from any accredited university may apply.', page), true);
// hallucinated quote rejected
assert.equal(quoteAppears('International students are welcome to apply.', page), false);
assert.equal(quoteAppears(null, page), false);
assert.equal(quoteAppears('short', page), false);

const base = {
  name: 'Collegiate Pitch', host: 'Sample Society', category: 'stock_pitch' as const, cycle: '2027',
  registrationDeadline: '2027-01-30', eventDate: '2027-03-01', teamSizeMin: 4, teamSizeMax: 3,
  prize: '$5,000', format: 'virtual' as const, location: null, levels: ['undergraduate' as const], yearsAllowed: [],
  schoolScope: 'any_school' as const, schoolScopeQuote: 'Teams of 3–4 students from any accredited university may apply.',
  citizenship: 'open_international' as const, citizenshipQuote: 'regardless of citizenship', description: 'x',
  applyUrl: '/register', isCurrentCycle: true,
};
let { row, notes } = toRow(base, 'https://example.org/pitch', page, '2026-12-22T00:00:00Z');
assert.equal(row.eligibility, 'open_international');
assert.equal(row.school_scope, 'any_school');
assert.deepEqual([row.team_min, row.team_max], [3, 4]);          // swapped min/max fixed
assert.equal(row.apply_url, 'https://example.org/register');     // relative URL resolved
assert.equal(row.years_allowed, null);                           // empty array -> null
assert.equal(notes.length, 0);

// hallucinated eligibility gets downgraded
({ row, notes } = toRow({ ...base, citizenship: 'open_international', citizenshipQuote: 'International students welcome!' }, 'https://example.org/pitch', page, 'now'));
assert.equal(row.eligibility, 'unclear');
assert.equal(row.eligibility_note, null);
assert.equal(notes.length, 1);

// bad dates dropped, same name => same id
const r2 = toRow({ ...base, registrationDeadline: '2027-13-45' }, 'https://example.org/pitch', page, 'now');
assert.equal(r2.row.deadline, null);
assert.equal(r2.row.id, row.id);
console.log('validate: all assertions passed');

// ---- v2: international claims need international wording; high school events are dropped ----
{
  const { isHighSchoolOnly } = await import('../src/validate.js');
  const globalPage = 'The Stock Pitch is an annual global competition for undergraduate students.';
  const r1 = toRow({ ...base, citizenship: 'open_international', citizenshipQuote: 'The Stock Pitch is an annual global competition for undergraduate students.' }, 'https://x.edu', globalPage, '2026-12-22T00:00:00Z');
  assert.equal(r1.row.eligibility, 'unclear', '"global competition" is not an international-students claim');
  const worldPage = 'Open to all undergraduate students worldwide.';
  const r2 = toRow({ ...base, citizenship: 'open_international', citizenshipQuote: 'Open to all undergraduate students worldwide.' }, 'https://x.edu', worldPage, '2026-12-22T00:00:00Z');
  assert.equal(r2.row.eligibility, 'open_international');
  assert.equal(isHighSchoolOnly({ ...base, levels: [], citizenshipQuote: 'Open to U.S. and International High School Students only' }), true);
  assert.equal(isHighSchoolOnly({ ...base, levels: ['undergraduate'], description: 'We also run a high school outreach day.' }), false);
  console.log('validate v2: passed');
}
