import { Competition, Profile } from '../types';
import { YEAR_LABELS } from '../labels';

export type EligibilityResult = 'eligible' | 'not_eligible' | 'unclear';

export type Assessment = {
  result: EligibilityResult;
  /** One short line for the card, e.g. "Open to international students". */
  headline: string;
  /** Every check that mattered, for the detail screen. */
  reasons: string[];
};

/** Is this competition hosted by UT itself (so "host school only" includes us)? */
export function isUtHosted(c: { host: string }): boolean {
  return /\b(ut austin|university of texas at austin|mccombs|texas mccombs|ut-austin|utexas)\b/i.test(c.host);
}

/**
 * Combine every rule. Any hard "no" wins; otherwise any "don't know" makes it unclear.
 * Unclear is not a no: we show it, flagged, unless the user hides unclear listings.
 */
export function assessEligibility(c: Competition, p: Profile): Assessment {
  const no: string[] = [];
  const unsure: string[] = [];
  const yes: string[] = [];

  // 1. Which schools can enter
  switch (c.schoolScope) {
    case 'host_school_only':
      (isUtHosted(c) ? yes : no).push(isUtHosted(c) ? 'Open to UT students' : `Only for ${c.host} students`);
      break;
    case 'invited_schools':
      unsure.push('Invited schools only: check whether UT is on the list');
      break;
    case 'unclear':
      unsure.push("Doesn't say which schools can enter");
      break;
    case 'any_school':
      yes.push('Open to students from any school');
  }

  // 2. Undergrad vs grad
  if (c.levels && c.levels.length) {
    const mine = p.year === 'grad' ? 'graduate' : 'undergraduate';
    if (!c.levels.includes(mine)) no.push(mine === 'graduate' ? 'Undergraduates only' : 'Graduate students only');
  }

  // 3. Class year
  if (c.yearsAllowed && c.yearsAllowed.length && !c.yearsAllowed.includes(p.year)) {
    no.push(`${c.yearsAllowed.map((y) => YEAR_LABELS[y]).join(', ')} only`);
  }

  // 4. Citizenship
  if (c.eligibility === 'us_only') {
    (p.status === 'international' ? no : yes).push('U.S. citizens and permanent residents only');
  } else if (c.eligibility === 'unclear') {
    // Citizens are fine either way; for everyone else we genuinely don't know.
    if (p.status !== 'citizen') unsure.push("Doesn't say whether international students can enter");
  } else {
    yes.push('Open to international students');
  }

  if (no.length) return { result: 'not_eligible', headline: no[0], reasons: [...no, ...unsure] };
  if (unsure.length) return { result: 'unclear', headline: unsure[0], reasons: [...unsure, ...yes] };
  return { result: 'eligible', headline: yes[yes.length - 1] ?? 'You can enter', reasons: yes };
}

/**
 * No profile yet (before sign-in): describe the listing's own rules instead of judging them
 * against a person. Red only for things that rule out every UT student (another school's
 * internal competition); amber for restrictions that apply to some students or missing info.
 */
/** The fields assessListing reads; both competitions and programs have them. */
type ListingRules = Pick<Competition, 'host' | 'schoolScope' | 'levels' | 'yearsAllowed' | 'eligibility'>;

export function assessListing(c: ListingRules, verb: 'enter' | 'apply' = 'enter'): Assessment {
  const no: string[] = [];
  const limits: string[] = [];
  const yes: string[] = [];

  if (c.schoolScope === 'host_school_only') {
    (isUtHosted(c) ? yes : no).push(isUtHosted(c) ? 'Open to UT students' : `Only for ${c.host} students`);
  } else if (c.schoolScope === 'invited_schools') limits.push('Invited schools only');
  else if (c.schoolScope === 'any_school') yes.push('Open to students from any school');
  else limits.push(`Doesn't say which schools can ${verb}`);

  // Most listings are undergrad-only, like most users; only flag the unusual case.
  if (c.levels?.length === 1 && c.levels[0] === 'graduate') limits.push('Graduate students only');
  if (c.yearsAllowed?.length) limits.push(`${c.yearsAllowed.map((y) => YEAR_LABELS[y]).join(', ')} only`);

  if (c.eligibility === 'us_only') limits.unshift('U.S. citizens and permanent residents only');
  else if (c.eligibility === 'unclear') limits.push(`Doesn't say whether international students can ${verb}`);
  else yes.push('Open to international students');

  if (no.length) return { result: 'not_eligible', headline: no[0], reasons: [...no, ...limits] };
  if (limits.length) return { result: 'unclear', headline: limits[0], reasons: [...limits, ...yes] };
  return { result: 'eligible', headline: yes[yes.length - 1] ?? 'Open', reasons: yes };
}

export function checkEligibility(c: Competition, p: Profile): EligibilityResult {
  return assessEligibility(c, p).result;
}

export type EligibilityFilter = 'eligible' | 'eligible_or_unclear' | 'all';

export function passesFilter(c: Competition, p: Profile, filter: EligibilityFilter): boolean {
  if (filter === 'all') return true;
  const r = checkEligibility(c, p);
  if (r === 'not_eligible') return false;
  return r === 'eligible' || filter === 'eligible_or_unclear';
}
