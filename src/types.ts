export type Status = 'international' | 'permanent_resident' | 'citizen';
export type Year = 'freshman' | 'sophomore' | 'junior' | 'senior' | 'grad';
export type Category = 'stock_pitch' | 'case' | 'investing' | 'other';
export type Commitment = 'win' | 'experience';
export type Role = 'modeler' | 'researcher' | 'presenter' | 'designer';

/**
 * open_international: page explicitly allows international students
 * us_only:            U.S. citizens / permanent residents only
 * unclear:            page doesn't say; user should check the rules
 */
export type EligibilityTag = 'open_international' | 'us_only' | 'unclear';

/** Which universities' students can enter. Most school-run pitches are host_school_only. */
export type SchoolScope = 'any_school' | 'host_school_only' | 'invited_schools' | 'unclear';

/**
 * auto:     extracted by the scraper, not yet checked by a person
 * approved: a person checked it against the source
 * sample:   placeholder data bundled with the app
 */
export type ReviewStatus = 'auto' | 'approved' | 'sample';

export interface Competition {
  id: string;
  name: string;
  host: string;
  category: Category;
  deadline: string | null; // YYYY-MM-DD; null = not announced
  eventDate?: string | null;
  teamSize: { min: number; max: number } | null; // null = not stated
  prize: string | null;
  format?: 'virtual' | 'in_person' | 'hybrid' | null;
  location?: string | null;
  levels?: ('undergraduate' | 'graduate')[];
  eligibility: EligibilityTag;
  eligibilityNote?: string | null; // quote from the source page
  schoolScope: SchoolScope;
  schoolScopeNote?: string | null;
  yearsAllowed?: Year[] | null; // null/undefined = any year
  description: string;
  sourceUrl: string;
  applyUrl?: string | null;
  lastVerified: string; // ISO date or timestamp
  reviewStatus: ReviewStatus;
  /** Set when this listing comes from a third-party list (that site's host), not the organizer. */
  secondhand?: string;
  /** Other sites the same competition was found on (merged duplicates). */
  alsoListedOn?: string[];
}

/** Programs tab. Same trust rules as competitions; see scraper/src/schema.ts. */
export type OpportunityKind = 'internship' | 'summer_program' | 'startup' | 'fellowship' | 'other';

export interface Opportunity {
  id: string;
  name: string;
  host: string;
  /** The kind of opportunity (named `category` so shared code like dedupe works on both). */
  category: OpportunityKind;
  deadline: string | null;
  startDate: string | null;
  endDate: string | null;
  compensation: string | null; // pay / stipend / funding, as written
  cost: string | null; // fees, as written
  format?: 'virtual' | 'in_person' | 'hybrid' | null;
  location?: string | null;
  levels?: ('undergraduate' | 'graduate')[];
  yearsAllowed?: Year[] | null;
  eligibility: EligibilityTag;
  eligibilityNote?: string | null;
  /** Exact sentence about visas / CPT / OPT / work authorization, if the page has one. */
  workAuthNote?: string | null;
  schoolScope: SchoolScope;
  schoolScopeNote?: string | null;
  description: string;
  sourceUrl: string;
  applyUrl?: string | null;
  lastVerified: string;
  reviewStatus: ReviewStatus;
  secondhand?: string;
  alsoListedOn?: string[];
}

export interface Profile {
  id: string;
  name: string;
  email: string; // must be @utexas.edu
  status: Status;
  year: Year;
  major: string;
  skills: Role[];
  commitment: Commitment;
  hoursPerWeek: number;
}

export interface Team {
  id: string;
  competitionId: string;
  memberIds: string[];
  lookingFor: Role[];
}
