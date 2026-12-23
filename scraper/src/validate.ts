import { sha256 } from './clean.js';
import type { CompetitionRow, ExtractedCompetition, ExtractedOpportunity, OpportunityRow } from './schema.js';

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[‘’“”]/g, "'")
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** True if the quote (or nearly all of it) really appears in the source text. */
export function quoteAppears(quote: string | null, pageText: string | null): boolean {
  if (!quote) return false;
  if (pageText === null) return true; // PDFs: we don't have the text locally, trust but keep review_status 'auto'
  const q = norm(quote);
  if (q.length < 8) return false;
  const page = norm(pageText);
  if (page.includes(q)) return true;
  // Allow small differences: 80% of the quote's words must appear in order as a run.
  const words = q.split(' ');
  const window = Math.max(4, Math.floor(words.length * 0.8));
  for (let i = 0; i + window <= words.length; i++) {
    if (page.includes(words.slice(i, i + window).join(' '))) return true;
  }
  return false;
}

function validDate(d: string | null): string | null {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const t = Date.parse(`${d}T12:00:00Z`);
  if (Number.isNaN(t)) return null;
  const year = Number(d.slice(0, 4));
  return year >= 2020 && year <= 2035 ? d : null;
}

function validTeam(min: number | null, max: number | null): [number | null, number | null] {
  const ok = (n: number | null) => (n !== null && n >= 1 && n <= 12 ? n : null);
  let a = ok(min);
  let b = ok(max);
  if (a !== null && b !== null && a > b) [a, b] = [b, a];
  return [a, b];
}

/** Stable id: same source + same competition name => same row, so re-scrapes update in place. */
export function competitionId(sourceUrl: string, name: string): string {
  return sha256(`${new URL(sourceUrl).host}${new URL(sourceUrl).pathname}|${norm(name)}`).slice(0, 16);
}

export type ValidationNote = { id: string; name: string; notes: string[] };

const INTERNATIONAL_WORDS = /\b(international (students?|undergrad\w*|applicants?)|all (citizenships|nationalities)|any (country|nationality|citizenship)|worldwide|from around the world|regardless of (citizenship|nationality|visa)|non-?u\.?s\.? (citizens?|students?)|visas?|cpt|opt(?![- ](in|out))|f-?1|sponsor(s|ship)?)\b/i;
/** "We do not sponsor visas", "unable to support CPT": the opposite of open. */
const NEGATED = /\b(not|no|unable|cannot|can't|won't|without|ineligible)\b[^.]{0,50}\b(sponsor\w*|visas?|cpt|opt|international)\b/i;
const US_ONLY_WORDS = /\b(citizens?|citizenship|permanent residents?|green card|u\.s\. persons?|security clearance|clearance)\b/i;
const HIGH_SCHOOL = /\b(high[- ]school|secondary school|middle school|grades? (9|10|11|12))\b/i;

/**
 * Competitions UT students can't enter at all (high school events). The pipeline drops these.
 * Only when nothing says undergraduate/graduate, so "high school outreach" mentions on a
 * college competition's page don't remove it.
 */
export function isHighSchoolOnly(c: {
  levels: string[];
  name: string;
  description: string;
  citizenshipQuote: string | null;
  schoolScopeQuote: string | null;
}): boolean {
  if (c.levels.length) return false;
  const text = [c.name, c.description, c.citizenshipQuote, c.schoolScopeQuote].filter(Boolean).join(' ');
  return HIGH_SCHOOL.test(text) && !/\b(undergrad|undergraduate|college students?|university students?|mba)\b/i.test(text);
}

/** Fields both tracks share for who-can-enter claims. */
type Claims = {
  citizenship: 'open_international' | 'us_only' | 'unclear';
  citizenshipQuote: string | null;
  schoolScope: 'any_school' | 'host_school_only' | 'invited_schools' | 'unclear';
  schoolScopeQuote: string | null;
};

/**
 * Keep a who-can-enter claim only if (1) its quote is really on the page and (2) the quote
 * actually talks about that. Anything else becomes "unclear": if unsure, say nothing.
 */
function checkClaims(c: Claims, pageText: string | null, notes: string[]) {
  let eligibility = c.citizenship;
  let eligibilityNote = c.citizenshipQuote;
  if (eligibility !== 'unclear' && !quoteAppears(c.citizenshipQuote, pageText)) {
    notes.push(`citizenship "${eligibility}" downgraded to unclear: supporting quote not found on page`);
    eligibility = 'unclear';
    eligibilityNote = null;
  }
  const quote = eligibilityNote ?? '';
  if (eligibility === 'open_international' && (!INTERNATIONAL_WORDS.test(quote) || NEGATED.test(quote))) {
    notes.push(`citizenship "open_international" downgraded to unclear: quote doesn't say international students can apply`);
    eligibility = 'unclear';
    eligibilityNote = null;
  } else if (eligibility === 'us_only' && !US_ONLY_WORDS.test(quote)) {
    notes.push(`citizenship "us_only" downgraded to unclear: quote doesn't mention citizenship or residency`);
    eligibility = 'unclear';
    eligibilityNote = null;
  }

  let schoolScope = c.schoolScope;
  let schoolNote = c.schoolScopeQuote;
  if (schoolScope !== 'unclear' && !quoteAppears(c.schoolScopeQuote, pageText)) {
    notes.push(`schoolScope "${schoolScope}" downgraded to unclear: supporting quote not found on page`);
    schoolScope = 'unclear';
    schoolNote = null;
  }
  return { eligibility, eligibilityNote, schoolScope, schoolNote };
}

export function toRow(
  c: ExtractedCompetition,
  sourceUrl: string,
  pageText: string | null,
  nowIso: string,
): { row: CompetitionRow; notes: string[] } {
  const notes: string[] = [];

  const { eligibility, eligibilityNote, schoolScope, schoolNote } = checkClaims(c, pageText, notes);

  const deadline = validDate(c.registrationDeadline);
  if (c.registrationDeadline && !deadline) notes.push(`dropped invalid deadline "${c.registrationDeadline}"`);
  const [teamMin, teamMax] = validTeam(c.teamSizeMin, c.teamSizeMax);

  let applyUrl: string | null = null;
  if (c.applyUrl) {
    try {
      applyUrl = new URL(c.applyUrl, sourceUrl).toString();
    } catch {
      notes.push('dropped invalid apply URL');
    }
  }

  return {
    notes,
    row: {
      id: competitionId(sourceUrl, c.name),
      source_url: sourceUrl,
      name: c.name.trim(),
      host: c.host.trim(),
      category: c.category,
      cycle: c.cycle,
      deadline,
      event_date: validDate(c.eventDate),
      team_min: teamMin,
      team_max: teamMax,
      prize: c.prize,
      format: c.format,
      location: c.location,
      levels: c.levels,
      years_allowed: c.yearsAllowed && c.yearsAllowed.length ? c.yearsAllowed : null,
      school_scope: schoolScope,
      school_scope_note: schoolNote,
      eligibility,
      eligibility_note: eligibilityNote,
      description: c.description.trim(),
      apply_url: applyUrl,
      review_status: 'auto',
      active: c.isCurrentCycle,
      last_verified: nowIso,
    },
  };
}

/** Programs & internships track: same claim checks, its own fields. */
export function toOpportunityRow(
  o: ExtractedOpportunity,
  sourceUrl: string,
  pageText: string | null,
  nowIso: string,
): { row: OpportunityRow; notes: string[] } {
  const notes: string[] = [];
  const { eligibility, eligibilityNote, schoolScope, schoolNote } = checkClaims(o, pageText, notes);

  let workAuth = o.workAuthQuote;
  if (workAuth && !quoteAppears(workAuth, pageText)) {
    notes.push('dropped work-authorization quote: not found on page');
    workAuth = null;
  }

  const deadline = validDate(o.applicationDeadline);
  if (o.applicationDeadline && !deadline) notes.push(`dropped invalid deadline "${o.applicationDeadline}"`);
  let start = validDate(o.startDate);
  let end = validDate(o.endDate);
  if (start && end && start > end) [start, end] = [end, start];

  let applyUrl: string | null = null;
  if (o.applyUrl) {
    try {
      applyUrl = new URL(o.applyUrl, sourceUrl).toString();
    } catch {
      notes.push('dropped invalid apply URL');
    }
  }

  return {
    notes,
    row: {
      id: competitionId(sourceUrl, `${o.kind}|${o.name}`),
      source_url: sourceUrl,
      name: o.name.trim(),
      host: o.host.trim(),
      kind: o.kind,
      cycle: o.cycle,
      deadline,
      start_date: start,
      end_date: end,
      compensation: o.compensation,
      cost: o.cost,
      format: o.format,
      location: o.location,
      levels: o.levels,
      years_allowed: o.yearsAllowed && o.yearsAllowed.length ? o.yearsAllowed : null,
      school_scope: schoolScope,
      school_scope_note: schoolNote,
      eligibility,
      eligibility_note: eligibilityNote,
      work_auth_note: workAuth,
      description: o.description.trim(),
      apply_url: applyUrl,
      review_status: 'auto',
      active: o.isCurrentCycle,
      last_verified: nowIso,
    },
  };
}
