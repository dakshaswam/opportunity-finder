import type { SearchResult } from '../search/serpapi.js';
import type { TrackId } from '../tracks.js';

/**
 * Cheap, no-API scoring of a search result, so model calls are only spent on pages that
 * look like an actual competition's own page. Tune the word lists here.
 */

/** Never worth fetching: social, jobs, Q&A, video, encyclopedias, sites that block bots. */
const SKIP_HOSTS = [
  'linkedin.com', 'facebook.com', 'instagram.com', 'x.com', 'twitter.com', 'youtube.com', 'tiktok.com',
  'reddit.com', 'pinterest.com', 'quora.com', 'glassdoor.com', 'indeed.com', 'handshake.com',
  'joinhandshake.com', 'wikipedia.org', 'medium.com', 'substack.com', 'scribd.com', 'slideshare.net',
  'managementconsulted.com', 'google.com', 'apple.com',
];

const COMPETITION_POSITIVE: [RegExp, number][] = [
  [/\b(competition|challenge|invitational|case comp|pitch comp)/i, 3],
  [/\b(stock pitch|equity research|case competition|investment competition|pitch competition)\b/i, 2],
  [/\b(undergrad|undergraduate|student|students|collegiate|intercollegiate|university|college)\b/i, 1],
  [/\b(register|registration|apply|application|deadline|submit|teams? of)\b/i, 2],
  [/\b(prize|prizes|cash award|\$\d)/i, 1],
];

const COMPETITION_NEGATIVE: [RegExp, number][] = [
  [/\b(winners? (announced|named)|takes (first|home)|recap|congratulations|wins\b|won\b|placed)\b/i, -3],
  [/\b(top \d+|best \d+|list of|ultimate guide|how to win|tips)\b/i, -3], // listicles / advice blogs
  [/\b(job|jobs|internship posting|careers at|salary)\b/i, -2],
  [/\b(high school|middle school|k-12)\b/i, -8],
];

const OPPORTUNITY_POSITIVE: [RegExp, number][] = [
  [/\b(internships?|summer (analyst|associate|program|school|research)|insight (week|program|day)|discovery (program|day)|research program|reu\b|fellowship|accelerator|incubator|scholarship|bootcamp for students|founders? program|venture (competition|challenge|fund))/i, 3],
  [/\b(undergrad|undergraduate|students?|college|university|sophomores?|freshm[ae]n|juniors?)\b/i, 1],
  [/\b(apply|applications?|deadline|applications? (open|close)|register)\b/i, 2],
  [/\b(stipend|paid|funding|grant|\$\d|housing)\b/i, 1],
  [/\b(international students?|f-?1|cpt|opt\b|visa|sponsor|any nationality|worldwide)\b/i, 2],
];

const OPPORTUNITY_NEGATIVE: [RegExp, number][] = [
  [/\b(top \d+|best \d+|list of|\d+ (internships|programs) (for|to)|ultimate guide|how to (get|land)|tips)\b/i, -3],
  [/\b(salary|salaries|full[- ]time|senior|manager|director|\d\+ years)\b/i, -3], // experienced hires
  [/\b(high school|middle school|k-12|pre-college)\b/i, -8],
  [/\b(news|announces|press release|recap|congratulations)\b/i, -2],
];

const WEIGHTS: Record<TrackId, { pos: [RegExp, number][]; neg: [RegExp, number][] }> = {
  competitions: { pos: COMPETITION_POSITIVE, neg: COMPETITION_NEGATIVE },
  opportunities: { pos: OPPORTUNITY_POSITIVE, neg: OPPORTUNITY_NEGATIVE },
};

export type Triage = { score: number; skip: string | null };

export function triage(r: SearchResult, seasonYear: number, track: TrackId = 'competitions'): Triage {
  let host: string;
  try {
    host = new URL(r.url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return { score: 0, skip: 'bad URL' };
  }
  if (SKIP_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return { score: 0, skip: `skipped site (${host})` };

  const text = `${r.title} ${r.snippet}`;
  let score = 0;
  const { pos, neg } = WEIGHTS[track];
  for (const [re, w] of pos) if (re.test(text)) score += w;
  for (const [re, w] of neg) if (re.test(text)) score += w;

  // Mentions the upcoming season: good. Only older years: probably a stale page or news.
  const years = [...text.matchAll(/\b(20\d\d)\b/g)].map((m) => Number(m[1]));
  if (years.includes(seasonYear) || years.includes(seasonYear - 1)) score += 2;
  else if (years.length && Math.max(...years) < seasonYear - 1) score -= 2;

  if (host.endsWith('.edu') || host.endsWith('.ac.uk') || host.endsWith('.ca')) score += 1;
  return { score, skip: null };
}

/** Results scoring below this are recorded as rejected without fetching. */
export const MIN_SCORE = 5;
