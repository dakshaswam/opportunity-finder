import type { Opportunity } from '../types';
import { assessListing, isUtHosted, type Assessment } from './eligibility';
import { shortDate } from './dates';

/** Same rules as competitions, worded for applying. */
export const assessProgram = (o: Opportunity): Assessment => assessListing(o, 'apply');

/**
 * Programs nobody at UT on a student visa can use are left out of the list (the tab says how
 * many and why). Only on a quoted, explicit restriction: "unclear" always stays visible.
 */
export function hiddenReason(o: Opportunity): 'us_only' | 'other_school' | null {
  if (o.eligibility === 'us_only') return 'us_only';
  if (o.schoolScope === 'host_school_only' && !isUtHosted(o)) return 'other_school';
  return null;
}

export function programDates(o: Opportunity): string {
  if (o.startDate && o.endDate) return `${shortDate(o.startDate)} – ${shortDate(o.endDate)}`;
  if (o.startDate) return `From ${shortDate(o.startDate)}`;
  if (o.endDate) return `Until ${shortDate(o.endDate)}`;
  return 'Not stated';
}

export const moneyLabel = (o: Opportunity) => o.compensation ?? 'Not stated';
