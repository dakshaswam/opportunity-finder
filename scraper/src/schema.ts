import { z } from 'zod';

/**
 * What Claude must return for each page. Every field the page doesn't state is null,
 * never a guess. Eligibility claims must come with a quote from the page; the
 * pipeline checks that quote against the page text and downgrades to "unclear"
 * if it can't find it (see validate.ts).
 */
export const ExtractedCompetition = z.object({
  name: z.string().describe('Official competition name, without the year unless the year is part of the name.'),
  host: z.string().describe('Organization or school running it.'),
  category: z.enum(['stock_pitch', 'case', 'investing', 'other']),
  cycle: z
    .string()
    .nullable()
    .describe('Season or year this listing is for, e.g. "2027" or "2026-27". Null if not stated.'),
  registrationDeadline: z
    .string()
    .nullable()
    .describe('Last day to register or submit, as YYYY-MM-DD. Null if no exact date is given.'),
  eventDate: z.string().nullable().describe('Final round / main event date as YYYY-MM-DD, or null.'),
  teamSizeMin: z.number().int().nullable(),
  teamSizeMax: z.number().int().nullable(),
  prize: z.string().nullable().describe('Prize as written, e.g. "$10,000 + internship interviews". Null if not stated.'),
  format: z.enum(['virtual', 'in_person', 'hybrid']).nullable(),
  location: z.string().nullable(),
  levels: z
    .array(z.enum(['undergraduate', 'graduate']))
    .describe('Which student levels can enter. Empty array if not stated.'),
  yearsAllowed: z
    .array(z.enum(['freshman', 'sophomore', 'junior', 'senior', 'grad']))
    .nullable()
    .describe('Only if the page restricts by class year (e.g. "sophomores only"). Otherwise null.'),
  schoolScope: z
    .enum(['any_school', 'host_school_only', 'invited_schools', 'unclear'])
    .describe(
      'any_school: students from any university can apply. host_school_only: only the host university\'s students. ' +
        'invited_schools: only invited/selected universities. unclear: page does not say.',
    ),
  schoolScopeQuote: z.string().nullable().describe('Exact sentence from the page supporting schoolScope, or null.'),
  citizenship: z
    .enum(['open_international', 'us_only', 'unclear'])
    .describe(
      'open_international: page explicitly allows international students / any citizenship. ' +
        'us_only: page restricts to U.S. citizens and/or permanent residents. unclear: page does not say. ' +
        'Silence about citizenship is "unclear", never "open_international".',
    ),
  citizenshipQuote: z.string().nullable().describe('Exact sentence from the page supporting citizenship, or null.'),
  description: z.string().describe('Two sentences, plain language: what you do and what the final round looks like.'),
  applyUrl: z.string().nullable().describe('Registration/application link if one is on the page.'),
  isCurrentCycle: z
    .boolean()
    .describe('False if the page only describes a past edition with no upcoming dates.'),
});

export const PageExtraction = z.object({
  competitions: z
    .array(ExtractedCompetition)
    .describe('Every distinct competition described on this page. Empty if the page lists none.'),
});

export type ExtractedCompetition = z.infer<typeof ExtractedCompetition>;
export type PageExtraction = z.infer<typeof PageExtraction>;

/** Row shape for the `competitions` table (see supabase/migrations). */
export interface CompetitionRow {
  id: string;
  source_url: string;
  name: string;
  host: string;
  category: ExtractedCompetition['category'];
  cycle: string | null;
  deadline: string | null;
  event_date: string | null;
  team_min: number | null;
  team_max: number | null;
  prize: string | null;
  format: ExtractedCompetition['format'];
  location: string | null;
  levels: string[];
  years_allowed: string[] | null;
  school_scope: ExtractedCompetition['schoolScope'];
  school_scope_note: string | null;
  eligibility: ExtractedCompetition['citizenship'];
  eligibility_note: string | null;
  description: string;
  apply_url: string | null;
  review_status: 'auto' | 'approved' | 'rejected';
  active: boolean;
  last_verified: string; // ISO timestamp
}

// ---------- Programs & internships track ----------

export const OPPORTUNITY_KINDS = ['internship', 'summer_program', 'startup', 'fellowship', 'other'] as const;

export const ExtractedOpportunity = z.object({
  name: z.string().describe('Official program name, without the year unless the year is part of the name.'),
  host: z.string().describe('Company, university or organization running it.'),
  kind: z
    .enum(OPPORTUNITY_KINDS)
    .describe(
      'internship: a paid or unpaid internship / co-op / summer analyst role. ' +
        'summer_program: summer schools, research programs (REU-style), insight/discovery weeks, skills programs for college students. ' +
        'startup: accelerators, incubators, founder fellowships, startup grants, venture/business-plan competitions for founders. ' +
        'fellowship: non-startup fellowships, scholarships, leadership programs, awards. other: anything else useful to students.',
    ),
  cycle: z.string().nullable().describe('Season or year, e.g. "Summer 2027". Null if not stated.'),
  applicationDeadline: z.string().nullable().describe('Last day to apply as YYYY-MM-DD. Null if no exact date.'),
  startDate: z.string().nullable().describe('Program start as YYYY-MM-DD, or null.'),
  endDate: z.string().nullable().describe('Program end as YYYY-MM-DD, or null.'),
  compensation: z
    .string()
    .nullable()
    .describe('Pay, stipend, funding or investment as written, e.g. "$8,000 stipend + housing" or "$500K for 7%". Null if not stated.'),
  cost: z.string().nullable().describe('Fees students must pay, as written. Null if not stated.'),
  format: z.enum(['virtual', 'in_person', 'hybrid']).nullable(),
  location: z.string().nullable(),
  levels: z.array(z.enum(['undergraduate', 'graduate'])).describe('Student levels that can apply. Empty if not stated.'),
  yearsAllowed: z
    .array(z.enum(['freshman', 'sophomore', 'junior', 'senior', 'grad']))
    .nullable()
    .describe('Only if the page restricts by class year. Otherwise null.'),
  schoolScope: z
    .enum(['any_school', 'host_school_only', 'invited_schools', 'unclear'])
    .describe('any_school: students from any university. host_school_only: only the host university. invited_schools: selected universities only. unclear: not stated.'),
  schoolScopeQuote: z.string().nullable().describe('Exact sentence from the page supporting schoolScope, or null.'),
  citizenship: z
    .enum(['open_international', 'us_only', 'unclear'])
    .describe(
      'open_international: page explicitly says international students / any nationality can apply, or that it supports visas, CPT/OPT or sponsorship. ' +
        'us_only: page restricts to U.S. citizens/permanent residents (or requires a security clearance). unclear: anything else.',
    ),
  citizenshipQuote: z.string().nullable().describe('Exact sentence from the page supporting citizenship, or null.'),
  workAuthQuote: z
    .string()
    .nullable()
    .describe('Exact sentence about work authorization, visas, CPT/OPT or sponsorship, word for word, if the page has one. Otherwise null.'),
  description: z.string().describe('Two plain sentences: what you do and what you get out of it.'),
  applyUrl: z.string().nullable().describe('Application link if one is on the page.'),
  isCurrentCycle: z.boolean().describe('False if the page only describes a past cycle with no upcoming dates.'),
});

export const OpportunityExtraction = z.object({
  opportunities: z
    .array(ExtractedOpportunity)
    .describe('Every distinct program/internship/opportunity described on this page. Empty if none.'),
});

export type ExtractedOpportunity = z.infer<typeof ExtractedOpportunity>;
export type OpportunityExtraction = z.infer<typeof OpportunityExtraction>;

/** Row shape for the `opportunities` table (supabase/migrations/0003_opportunities.sql). */
export interface OpportunityRow {
  id: string;
  source_url: string;
  name: string;
  host: string;
  kind: ExtractedOpportunity['kind'];
  cycle: string | null;
  deadline: string | null;
  start_date: string | null;
  end_date: string | null;
  compensation: string | null;
  cost: string | null;
  format: ExtractedOpportunity['format'];
  location: string | null;
  levels: string[];
  years_allowed: string[] | null;
  school_scope: ExtractedOpportunity['schoolScope'];
  school_scope_note: string | null;
  eligibility: ExtractedOpportunity['citizenship'];
  eligibility_note: string | null;
  work_auth_note: string | null;
  description: string;
  apply_url: string | null;
  review_status: 'auto' | 'approved' | 'rejected';
  active: boolean;
  last_verified: string;
}

/** Anything the store can save per source page. */
export type ListingRow = CompetitionRow | OpportunityRow;
