import { SYSTEM, SYSTEM_OPPORTUNITIES, type ExtractSpec } from './prompt.js';
import { OpportunityExtraction, PageExtraction, type ListingRow } from './schema.js';
import { isHighSchoolOnly, toOpportunityRow, toRow } from './validate.js';

/**
 * A track is one kind of listing with its own prompt, schema and table. Everything else
 * (fetching, change detection, discovery, storage, dedupe) is shared.
 *
 *   competitions  → stock pitch / case / investing competitions (the Competitions tab)
 *   opportunities → internships, summer programs, startup programs, fellowships (the Programs tab)
 */
export type TrackId = 'competitions' | 'opportunities';
export const TRACKS: TrackId[] = ['competitions', 'opportunities'];

export interface Track {
  id: TrackId;
  /** Supabase table / local file the rows go to. */
  table: TrackId;
  /** Part of each page's change-detection hash: bump to re-extract every page of this track once. */
  version: string;
  spec: ExtractSpec<unknown>;
  toRows(
    extraction: unknown,
    url: string,
    pageText: string | null,
    nowIso: string,
    log: (s: string) => void,
  ): { rows: ListingRow[]; downgraded: number };
}

function collect<T extends { name: string; levels: string[]; description: string; citizenshipQuote: string | null; schoolScopeQuote: string | null }>(
  items: T[],
  build: (item: T) => { row: ListingRow; notes: string[] },
  log: (s: string) => void,
) {
  const rows: ListingRow[] = [];
  let downgraded = 0;
  for (const item of items) {
    if (isHighSchoolOnly(item)) {
      log(`    - ${item.name}: left out (high school)`);
      continue;
    }
    const { row, notes } = build(item);
    rows.push(row);
    if (notes.length) {
      downgraded += notes.filter((n) => n.includes('downgraded')).length;
      log(`    ! ${row.name}: ${notes.join('; ')}`);
    }
  }
  return { rows, downgraded };
}

const competitions: Track = {
  id: 'competitions',
  table: 'competitions',
  version: 'v2', // v2: stricter international check, no high school events
  spec: { system: SYSTEM, schema: PageExtraction } as ExtractSpec<unknown>,
  toRows: (x, url, text, now, log) =>
    collect((x as PageExtraction).competitions, (c) => toRow(c, url, text, now), log),
};

const opportunities: Track = {
  id: 'opportunities',
  table: 'opportunities',
  version: 'o1',
  spec: { system: SYSTEM_OPPORTUNITIES, schema: OpportunityExtraction } as ExtractSpec<unknown>,
  toRows: (x, url, text, now, log) =>
    collect((x as OpportunityExtraction).opportunities, (o) => toOpportunityRow(o, url, text, now), log),
};

export const TRACK: Record<TrackId, Track> = { competitions, opportunities };

export const isTrackId = (v: unknown): v is TrackId => v === 'competitions' || v === 'opportunities';
