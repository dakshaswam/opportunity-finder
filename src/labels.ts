import { Category, Commitment, OpportunityKind, Role, Status, Year } from './types';

export const STATUS_LABELS: Record<Status, string> = {
  international: 'International student',
  permanent_resident: 'Permanent resident',
  citizen: 'U.S. citizen',
};

export const YEAR_LABELS: Record<Year, string> = {
  freshman: 'Freshman',
  sophomore: 'Sophomore',
  junior: 'Junior',
  senior: 'Senior',
  grad: 'Grad',
};

export const CATEGORY_LABELS: Record<Category, string> = {
  stock_pitch: 'Stock pitch',
  case: 'Case comp',
  investing: 'Investing',
  other: 'Other',
};

export const ROLE_LABELS: Record<Role, string> = {
  modeler: 'Financial modeling',
  researcher: 'Research',
  presenter: 'Presenting',
  designer: 'Slides & design',
};

export const COMMITMENT_LABELS: Record<Commitment, string> = {
  win: 'Here to win',
  experience: 'Here for the experience',
};

export const KIND_LABELS: Record<OpportunityKind, string> = {
  internship: 'Internship',
  summer_program: 'Summer program',
  startup: 'Startup',
  fellowship: 'Fellowship',
  other: 'Other',
};

/** What the money line means for each kind. */
export const MONEY_LABELS: Record<OpportunityKind, string> = {
  internship: 'Pay',
  summer_program: 'Stipend',
  startup: 'Funding',
  fellowship: 'Award',
  other: 'Pay',
};
