import { Category, Competition, EligibilityTag, Opportunity, OpportunityKind, SchoolScope, Year } from '../types';
import { supabase } from '../lib/supabase';
import { SAMPLE_COMPETITIONS } from './competitions';
import { dedupe } from '../lib/dedupe';
import scraped from './scraped.json';
import scrapedPrograms from './opportunities.json';

/**
 * Where listings come from, in order of preference:
 *   live    → Supabase `competitions` table (filled by the scheduled scraper)
 *   scraped → src/data/scraped.json (written by `npm run scrape` when Supabase isn't set up)
 *   sample  → made-up placeholders, so the UI is never empty during development
 */
export type DataSource = 'live' | 'scraped' | 'sample';

export type LoadResult = { competitions: Competition[]; source: DataSource; loadedAt: string };

/** Row shape shared by the Supabase table and scraped.json (see scraper/src/schema.ts). */
type Row = {
  id: string;
  source_url: string;
  name: string;
  host: string;
  category: Category;
  deadline: string | null;
  event_date: string | null;
  team_min: number | null;
  team_max: number | null;
  prize: string | null;
  format: Competition['format'];
  location: string | null;
  levels: string[] | null;
  years_allowed: string[] | null;
  school_scope: SchoolScope;
  school_scope_note: string | null;
  eligibility: EligibilityTag;
  eligibility_note: string | null;
  description: string;
  apply_url: string | null;
  review_status: 'auto' | 'approved' | 'rejected';
  active: boolean;
  last_verified: string;
};

function fromRow(r: Row): Competition {
  const min = r.team_min ?? r.team_max;
  const max = r.team_max ?? r.team_min;
  return {
    id: r.id,
    name: r.name,
    host: r.host,
    category: r.category,
    deadline: r.deadline,
    eventDate: r.event_date,
    teamSize: min !== null && max !== null ? { min, max } : null,
    prize: r.prize,
    format: r.format,
    location: r.location,
    levels: (r.levels ?? []) as Competition['levels'],
    eligibility: r.eligibility,
    eligibilityNote: r.eligibility_note,
    schoolScope: r.school_scope,
    schoolScopeNote: r.school_scope_note,
    yearsAllowed: (r.years_allowed as Year[] | null) ?? null,
    description: r.description,
    sourceUrl: r.source_url,
    applyUrl: r.apply_url,
    lastVerified: r.last_verified,
    reviewStatus: r.review_status === 'approved' ? 'approved' : 'auto',
  };
}

const visible = (r: Row) => r.active && r.review_status !== 'rejected';

export async function loadCompetitions(): Promise<LoadResult> {
  const loadedAt = new Date().toISOString();

  if (supabase) {
    // RLS already hides inactive/rejected rows; the filter here is belt-and-braces.
    const { data, error } = await supabase
      .from('competitions')
      .select('*')
      .eq('active', true)
      .order('deadline', { ascending: true, nullsFirst: false })
      .limit(500);
    if (error) throw new Error(`Couldn't load listings: ${error.message}`);
    return { competitions: dedupe((data as Row[]).filter(visible).map(fromRow)), source: 'live', loadedAt };
  }

  const local = (scraped as unknown as Row[]).filter(visible);
  if (local.length) return { competitions: dedupe(local.map(fromRow)), source: 'scraped', loadedAt };

  return { competitions: SAMPLE_COMPETITIONS, source: 'sample', loadedAt };
}

/**
 * When the scraper last ran (any tick, even one that found nothing new), from the
 * `last_tick` heartbeat. null if it isn't readable yet (migration 0004 not run) or offline.
 */
export async function loadLastCheck(): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('discovery_meta').select('value').eq('key', 'last_tick').maybeSingle();
  if (error || !data || typeof data.value !== 'string') return null;
  return data.value;
}

// ---------- Programs tab ----------

type OpportunityRow = {
  id: string;
  source_url: string;
  name: string;
  host: string;
  kind: OpportunityKind;
  deadline: string | null;
  start_date: string | null;
  end_date: string | null;
  compensation: string | null;
  cost: string | null;
  format: Opportunity['format'];
  location: string | null;
  levels: string[] | null;
  years_allowed: string[] | null;
  school_scope: SchoolScope;
  school_scope_note: string | null;
  eligibility: EligibilityTag;
  eligibility_note: string | null;
  work_auth_note: string | null;
  description: string;
  apply_url: string | null;
  review_status: 'auto' | 'approved' | 'rejected';
  active: boolean;
  last_verified: string;
};

function fromOpportunityRow(r: OpportunityRow): Opportunity {
  return {
    id: r.id,
    name: r.name,
    host: r.host,
    category: r.kind,
    deadline: r.deadline,
    startDate: r.start_date,
    endDate: r.end_date,
    compensation: r.compensation,
    cost: r.cost,
    format: r.format,
    location: r.location,
    levels: (r.levels ?? []) as Opportunity['levels'],
    yearsAllowed: (r.years_allowed as Year[] | null) ?? null,
    eligibility: r.eligibility,
    eligibilityNote: r.eligibility_note,
    workAuthNote: r.work_auth_note,
    schoolScope: r.school_scope,
    schoolScopeNote: r.school_scope_note,
    description: r.description,
    sourceUrl: r.source_url,
    applyUrl: r.apply_url,
    lastVerified: r.last_verified,
    reviewStatus: r.review_status === 'approved' ? 'approved' : 'auto',
  };
}

export type ProgramsResult = { programs: Opportunity[]; source: DataSource; loadedAt: string };

/** No sample data here: an empty list just means the scraper hasn't found any yet. */
export async function loadOpportunities(): Promise<ProgramsResult> {
  const loadedAt = new Date().toISOString();
  if (supabase) {
    const { data, error } = await supabase
      .from('opportunities')
      .select('*')
      .eq('active', true)
      .order('deadline', { ascending: true, nullsFirst: false })
      .limit(1000);
    // Table not created yet (migration 0003 not run): show the empty state, not an error.
    if (error && error.code === 'PGRST205') return { programs: [], source: 'live', loadedAt };
    if (error) throw new Error(`Couldn't load programs: ${error.message}`);
    const rows = (data as OpportunityRow[]).filter((r) => r.active && r.review_status !== 'rejected');
    return { programs: dedupe(rows.map(fromOpportunityRow)), source: 'live', loadedAt };
  }
  const local = (scrapedPrograms as unknown as OpportunityRow[]).filter((r) => r.active && r.review_status !== 'rejected');
  return { programs: dedupe(local.map(fromOpportunityRow)), source: 'scraped', loadedAt };
}
