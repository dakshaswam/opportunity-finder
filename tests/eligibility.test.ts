import assert from 'node:assert/strict';
import { assessEligibility, passesFilter } from '../src/lib/eligibility';
import { SAMPLE_COMPETITIONS } from '../src/data/competitions';

const intl = { id: 'me', name: 'A', email: 'a@utexas.edu', status: 'international', year: 'sophomore', major: 'Finance', skills: ['modeler'], commitment: 'win', hoursPerWeek: 5 } as const;
const citizen = { ...intl, status: 'citizen', year: 'junior' } as const;
const by = (id: string) => SAMPLE_COMPETITIONS.find((c) => c.id === id)!;

assert.equal(assessEligibility(by('c1'), intl).result, 'eligible');                // open + any school
assert.equal(assessEligibility(by('c2'), intl).result, 'eligible');                // UT-hosted, host-only
assert.equal(assessEligibility(by('c3'), intl).result, 'not_eligible');            // us_only
assert.equal(assessEligibility(by('c3'), citizen).result, 'unclear');              // invited schools only
assert.equal(assessEligibility(by('c7'), citizen).result, 'eligible');             // juniors ok, citizen ok
assert.equal(assessEligibility(by('c7'), intl).result, 'not_eligible');            // sophomore + us_only
assert.equal(assessEligibility({ ...by('c1'), host: 'Georgetown University', schoolScope: 'host_school_only' }, citizen).result, 'not_eligible');
assert.equal(assessEligibility({ ...by('c1'), levels: ['graduate'] }, intl).headline, 'Graduate students only');
assert.equal(passesFilter(by('c4'), intl, 'eligible'), false);
assert.equal(passesFilter(by('c4'), intl, 'eligible_or_unclear'), true);
assert.equal(passesFilter(by('c3'), intl, 'all'), true);
console.log('eligibility: all assertions passed');
