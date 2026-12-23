import type { EligibilityTag, SchoolScope } from '../types';

/** What dedupe needs; Competition and Opportunity both fit. */
export interface Listing {
  name: string;
  host: string;
  category: string;
  deadline: string | null;
  sourceUrl: string;
  lastVerified: string;
  reviewStatus: string;
  eligibility: EligibilityTag;
  eligibilityNote?: string | null;
  schoolScope: SchoolScope;
  schoolScopeNote?: string | null;
  applyUrl?: string | null;
  secondhand?: string;
  alsoListedOn?: string[];
}

/**
 * The same competition is often found on several pages: its own site, a second page on that
 * site, and third-party lists (blogs that round up "stock pitch competitions to enter").
 * This module
 *   1. spots third-party lists (one page listing competitions from 3+ unrelated hosts),
 *   2. strips eligibility claims from them (secondhand, so we don't repeat them as fact),
 *   3. merges duplicates, keeping the best version: organizer's own page first, then the
 *      one with the most stated facts.
 *
 * Matching is deliberately conservative: two listings merge only when their distinctive
 * words (names of people, schools, clubs) line up. Generic titles like "Undergraduate Stock
 * Pitch Competition" from two different schools stay separate.
 */

/** Words that say nothing about WHICH competition it is. */
const GENERIC = new Set(
  (
    'the a an of for and at in on to by with & ' +
    'annual inaugural intercollegiate international global national undergraduate undergrad graduate mba student students ' +
    'stock pitch pitching equity research case investment investing investor competition challenge comp contest invitational cup ' +
    'conference summit program series event finals final round ' +
    'school college university business center centre institute club society association department program ' +
    'financial finance markets market policy capital value management fund ' +
    // Topics: many different competitions share these, so they don't identify one.
    'real estate venture trading trade valuation hedge portfolio consulting accounting sustainability sustainable esg ' +
    'fintech quant quantitative analytics data credit banking wealth asset assets private public tax insurance energy ' +
    'healthcare sports impact social entrepreneurship innovation strategy analysis analyst high frequency algorithmic ' +
    'internship internships summer fellowship fellows scholars scholarship accelerator startup startups founder founders'
  ).split(/\s+/),
);

export function tokens(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)) {
    if (raw.length < 2 || /^\d+$/.test(raw) || GENERIC.has(raw)) continue;
    out.add(raw);
  }
  return out;
}

function overlap(a: Set<string>, b: Set<string>): { shared: number; ratio: number } {
  let shared = 0;
  for (const t of a) if (b.has(t)) shared++;
  const min = Math.min(a.size, b.size);
  return { shared, ratio: min ? shared / min : 0 };
}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

const DAY = 86_400_000;
/** Both deadlines known and far apart: different editions or different events. */
function deadlinesConflict(a: Listing, b: Listing): boolean {
  if (!a.deadline || !b.deadline) return false;
  return Math.abs(Date.parse(a.deadline) - Date.parse(b.deadline)) > 45 * DAY;
}

export function sameCompetition(a: Listing, b: Listing): boolean {
  // One page listing two items means they're two items (e.g. Jane Street's FOCUS and IN FOCUS).
  if (a.sourceUrl === b.sourceUrl) return false;
  if (deadlinesConflict(a, b)) return false;
  const nameA = tokens(a.name);
  const nameB = tokens(b.name);
  const hostA = tokens(a.host);
  const hostB = tokens(b.host);
  const n = overlap(nameA, nameB);
  const sameOrganizer = overlap(hostA, hostB).shared >= 1;

  // A very specific name (3+ distinctive words in common) is enough on its own.
  if (n.shared >= 3 && n.ratio >= 0.8) return true;
  // Otherwise the organizer must match too: different schools often reuse the same title.
  if (!sameOrganizer) return false;

  // Distinctive name words line up ("bianca caragliano", "princeton", "uchicago").
  if (n.shared >= 2 && n.ratio >= 0.8) return true;
  if (n.shared >= 1 && n.ratio === 1) return true;

  // Generic name: compare everything distinctive about name + host together.
  const all = overlap(new Set([...nameA, ...hostA]), new Set([...nameB, ...hostB]));
  if (all.shared >= 2 && all.ratio >= 0.8) return true;
  // Two pages of the same site about the same kind of event, one host name a shorter form
  // of the other ("Psaros Center" vs "Georgetown Psaros Center").
  return a.category === b.category && hostOf(a.sourceUrl) === hostOf(b.sourceUrl) && all.ratio === 1;
}

/** Source pages that list competitions from 3+ unrelated organizers. */
export function thirdPartySources(list: Listing[]): Set<string> {
  const bySource = new Map<string, Set<string>[]>();
  for (const c of list) {
    const hosts = bySource.get(c.sourceUrl) ?? [];
    hosts.push(new Set([...tokens(c.host), ...tokens(c.name)]));
    bySource.set(c.sourceUrl, hosts);
  }
  const out = new Set<string>();
  for (const [src, hosts] of bySource) {
    // Count organizers that share nothing distinctive with each other.
    const distinct: Set<string>[] = [];
    for (const h of hosts) if (!distinct.some((d) => overlap(d, h).shared > 0)) distinct.push(h);
    if (distinct.length >= 3) out.add(src);
  }
  return out;
}

/** How much a listing actually tells you; breaks ties between versions. */
function richness(c: Listing): number {
  const x = c as Listing & { teamSize?: unknown; prize?: unknown; compensation?: unknown; startDate?: unknown };
  return (
    (c.deadline ? 3 : 0) +
    (c.schoolScope !== 'unclear' ? 2 : 0) +
    (c.eligibility !== 'unclear' ? 2 : 0) +
    (x.teamSize ? 1 : 0) +
    (x.prize || x.compensation ? 1 : 0) +
    (x.startDate ? 1 : 0) +
    (c.applyUrl ? 1 : 0)
  );
}

export function dedupe<T extends Listing>(list: T[]): T[] {
  const thirdParty = thirdPartySources(list);

  // Secondhand listings keep their facts (name, dates) but not who-can-enter claims.
  const items = list.map((c) =>
    thirdParty.has(c.sourceUrl)
      ? {
          ...c,
          secondhand: hostOf(c.sourceUrl),
          eligibility: 'unclear' as const,
          eligibilityNote: null,
          schoolScope: 'unclear' as const,
          schoolScopeNote: null,
          ...('workAuthNote' in c ? { workAuthNote: null } : {}),
        }
      : c,
  );

  // Union-find: A~B and B~C puts all three in one group.
  const parent = items.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++)
      if (sameCompetition(items[i], items[j])) parent[find(j)] = find(i);

  const groups = new Map<number, T[]>();
  items.forEach((c, i) => {
    const g = groups.get(find(i)) ?? [];
    g.push(c);
    groups.set(find(i), g);
  });

  const out: T[] = [];
  for (const g of groups.values()) {
    g.sort(
      (a, b) =>
        Number(!!a.secondhand) - Number(!!b.secondhand) || // organizer's own page first
        Number(b.reviewStatus === 'approved') - Number(a.reviewStatus === 'approved') ||
        richness(b) - richness(a) ||
        Date.parse(b.lastVerified) - Date.parse(a.lastVerified),
    );
    const best = g[0];
    const others = [...new Set(g.slice(1).map((c) => hostOf(c.sourceUrl)))].filter((h) => h !== hostOf(best.sourceUrl));
    out.push(others.length ? { ...best, alsoListedOn: others } : best);
  }
  return out;
}
