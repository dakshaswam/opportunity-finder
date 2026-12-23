import assert from 'node:assert/strict';
import { dedupe, sameCompetition } from '../src/lib/dedupe';
import type { Competition } from '../src/types';

let n = 0;
const c = (name: string, host: string, src: string, extra: Partial<Competition> = {}): Competition => ({
  id: String(n++), name, host, category: 'stock_pitch', deadline: null, teamSize: null, prize: null,
  eligibility: 'unclear', schoolScope: 'unclear', description: '', sourceUrl: src,
  lastVerified: '2026-12-22T00:00:00Z', reviewStatus: 'auto', ...extra,
});
const BLOG = 'https://rapunzl.com/blog/list';

// ---- real duplicates merge ----
assert.ok(sameCompetition(
  c('Bianca Caragliano Stock Pitch', 'Raymond A. Mason School of Business', 'https://mason.wm.edu/x'),
  c('Bianca Caragliano Stock Pitch', 'William & Mary Mason School of Business', BLOG)));
assert.ok(sameCompetition(
  c('Undergraduate Stock Pitch Competition', 'Georgetown Psaros Center for Financial Markets and Policy', 'https://finpolicy.georgetown.edu/a'),
  c('Georgetown Psaros Center Undergraduate Stock Pitch Competition', 'Georgetown Psaros Center', BLOG)));
assert.ok(sameCompetition(
  c('Undergraduate Stock Pitch Competition', 'Georgetown Psaros Center for Financial Markets and Policy', 'https://finpolicy.georgetown.edu/a'),
  c('Undergraduate Stock Pitch Competition', 'Psaros Center for Financial Markets and Policy', 'https://finpolicy.georgetown.edu/b')));

// ---- look-alikes stay separate ----
assert.ok(!sameCompetition( // same title, different organizers
  c('Global Stock Pitch Competition', 'McGill Investment Club', 'https://mcgillinvestmentclub.ca'),
  c('Global Stock Pitch Competition', 'Young Investors Society', 'https://yis.org')));
assert.ok(!sameCompetition( // generic title, different schools
  c('Undergraduate Stock Pitch Competition', 'Georgetown Psaros Center', 'https://georgetown.edu'),
  c('Undergraduate Stock Pitch Competition', 'University of Kentucky Gatton College', 'https://gatton.uky.edu')));
assert.ok(!sameCompetition( // same host, different events on the same site
  c('Undergraduate Stock Pitch Competition', 'Psaros Center', 'https://finpolicy.georgetown.edu/a'),
  c('Undergraduate Case Competition', 'Psaros Center', 'https://finpolicy.georgetown.edu/b', { category: 'case' })));
assert.ok(!sameCompetition( // two programs listed on the same page
  c('FOCUS', 'Jane Street', 'https://janestreet.com/programs', { category: 'summer_program' as never }),
  c('IN FOCUS', 'Jane Street', 'https://janestreet.com/programs', { category: 'summer_program' as never })));
assert.ok(!sameCompetition( // same event, different years
  c('Bianca Caragliano Stock Pitch', 'Mason School', 'https://mason.wm.edu/2025', { deadline: '2025-12-10' }),
  c('Bianca Caragliano Stock Pitch', 'Mason School', 'https://mason.wm.edu/2026', { deadline: '2026-12-11' })));

assert.ok(!sameCompetition( // same topic, different organizers (the NYU / Eisenberg bug)
  c('NYU Schack Creative Opportunities in Real Estate (CORE) Competition', 'NYU SPS Schack Institute of Real Estate', 'https://nyu.edu/core', { category: 'case' }),
  c('Real Estate Challenge', 'Harold E. Eisenberg Foundation', 'https://eisenbergfoundation.org', { category: 'case' })));
assert.ok(!sameCompetition(
  c('Real Estate Challenge', 'Harold E. Eisenberg Foundation', 'https://eisenbergfoundation.org', { category: 'case' }),
  c('Real Estate Challenge', 'ICSC', 'https://icsc.com/rec', { category: 'case' })));
assert.ok(!sameCompetition(
  c('High Frequency Trading Competition', 'Stevens Institute of Technology', 'https://stevens.edu/hft'),
  c('High Frequency Trading Competition', 'Rutgers Business School', 'https://rutgers.edu/hft')));
// ...while real copies still merge.
assert.ok(sameCompetition(
  c('NYU Schack Creative Opportunities in Real Estate (CORE) Competition', 'NYU SPS Schack Institute of Real Estate', 'https://nyu.edu/core'),
  c('Creative Opportunities in Real Estate (CORE) Competition', 'NYU SPS Schack Institute of Real Estate', 'https://sifter.finance/x')));
assert.ok(sameCompetition(
  c('Stevens High Frequency Trading Competition', 'Stevens Institute of Technology School of Business', 'https://stevens.edu/hft'),
  c('High Frequency Trading Competition', 'Stevens Institute of Technology, Hanlon Financial Systems Center', 'https://sifter.finance/y')));
assert.ok(sameCompetition(
  c('The Princeton Stock Pitch', 'Tiger Investments', 'https://princetonstockpitch.vercel.app'),
  c('Princeton Stock Pitch', 'Tiger Investments, Princeton University', 'https://sifter.finance/z')));

// ---- merge keeps the organizer's version; third-party claims are dropped ----
const out = dedupe([
  c('Bianca Caragliano Stock Pitch', 'Mason School of Business', 'https://mason.wm.edu/x', { deadline: '2026-12-11' }),
  c('Bianca Caragliano Stock Pitch', 'William & Mary Mason School', BLOG, { prize: '$8,500' }),
  c('Florida Investment Conference', 'University of Florida Warrington', BLOG, { eligibility: 'open_international', eligibilityNote: 'all welcome' }),
  c('Blue Chips Intercollegiate Stock Pitch', 'University of Chicago', BLOG),
]);
assert.equal(out.length, 3);
const bianca = out.find((x) => x.name.startsWith('Bianca'))!;
assert.equal(bianca.sourceUrl, 'https://mason.wm.edu/x');
assert.deepEqual(bianca.alsoListedOn, ['rapunzl.com']);
const florida = out.find((x) => x.name.startsWith('Florida'))!;
assert.equal(florida.secondhand, 'rapunzl.com');
assert.equal(florida.eligibility, 'unclear');
assert.equal(florida.eligibilityNote, null);

console.log('dedupe tests passed');
