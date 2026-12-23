import assert from 'node:assert/strict';
import { MIN_SCORE, triage } from '../src/discover/triage.js';
import { normalizeUrl } from '../src/sources.js';

const Y = 2027;
const r = (url: string, title: string, snippet = '') => ({ url, title, snippet });

// A real competition page should pass.
const good = triage(
  r('https://business.example.edu/stock-pitch', '2027 Undergraduate Stock Pitch Competition', 'Registration deadline Jan 15. Teams of 3-4 students. $10,000 in prizes.'),
  Y,
);
assert.equal(good.skip, null);
assert.ok(good.score >= MIN_SCORE, `expected pass, got ${good.score}`);

// Social / job sites are skipped outright.
assert.ok(triage(r('https://www.linkedin.com/posts/abc', 'Stock pitch competition 2027'), Y).skip);
assert.ok(triage(r('https://news.reddit.com/r/x', 'case competition'), Y).skip);

// Winner recaps and listicles fall below the bar.
assert.ok(triage(r('https://news.example.edu/a', 'Students win 2025 case competition', 'Congratulations to the winners'), Y).score < MIN_SCORE);
assert.ok(triage(r('https://blog.example.com/b', 'Top 10 case competitions for students'), Y).score < MIN_SCORE);
assert.ok(triage(r('https://x.example.org/c', 'High school stock pitch challenge 2027', 'Register now'), Y).score < MIN_SCORE);

// URL normalisation dedupes the same page found by different queries.
assert.equal(
  normalizeUrl('http://www.Example.edu/comp/?utm_source=google&id=2#apply'),
  normalizeUrl('https://example.edu/comp?id=2'),
);

console.log('triage tests passed');
