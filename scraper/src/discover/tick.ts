import type { Provider } from '../prompt.js';
import { scrapeSource } from '../pipeline.js';
import { normalizeUrl, readSourcesFile } from '../sources.js';
import type { Candidate, Store } from '../store.js';
import { SearchError, type SearchProvider } from '../search/serpapi.js';
import { queries, seasonYear } from './queries.js';
import { MIN_SCORE, triage } from './triage.js';

/**
 * One discovery "tick". Cheap by design so it can run every few minutes:
 *
 *  1. If the queue of found-but-unchecked pages is short and today's search budget allows,
 *     run ONE search (next query in the rotation) and queue the promising new results.
 *  2. Check up to PAGES_PER_TICK queued pages with the normal scraper.
 *     Page lists at least one competition (current or past edition) → accepted: it joins
 *     the sources re-checked every day. Otherwise → rejected, never fetched again.
 *
 * Budgets (per calendar day, UTC): searches are capped by DISCOVER_MAX_SEARCHES_PER_DAY and
 * by SerpApi's remaining monthly quota spread over the days left; page checks by
 * DISCOVER_MAX_PAGES_PER_DAY (each is one model call).
 */

const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d);
const MAX_SEARCHES_PER_DAY = num(process.env.DISCOVER_MAX_SEARCHES_PER_DAY, 8);
const MAX_PAGES_PER_DAY = num(process.env.DISCOVER_MAX_PAGES_PER_DAY, 40);
const PAGES_PER_TICK = num(process.env.DISCOVER_PAGES_PER_TICK, 2);

type Usage = { day: string; searches: number; pages: number; searchCap: number };

export type TickResult = {
  query: string | null;
  queued: number;
  checked: number;
  accepted: string[];
  rejected: number;
  budget: Usage;
  fatal: string | null;
  note: string | null;
};

function daysLeftInMonth(now: Date): number {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
  return end.getUTCDate() - now.getUTCDate() + 1;
}

async function todaysUsage(store: Store, search: SearchProvider, now: Date): Promise<Usage> {
  const day = now.toISOString().slice(0, 10);
  const saved = await store.getMeta<Usage>('discovery_usage');
  if (saved?.day === day) return saved;
  // New day: work out how many searches we can afford today.
  const left = await search.remaining();
  const fair = left === null ? MAX_SEARCHES_PER_DAY : Math.floor(left / daysLeftInMonth(now));
  const usage = { day, searches: 0, pages: 0, searchCap: Math.max(0, Math.min(MAX_SEARCHES_PER_DAY, fair)) };
  await store.setMeta('discovery_usage', usage);
  return usage;
}

export async function discoverTick(opts: {
  store: Store;
  provider: Provider;
  search: SearchProvider;
  log?: (s: string) => void;
}): Promise<TickResult> {
  const { store, provider, search, log = console.log } = opts;
  const now = new Date();
  const usage = await todaysUsage(store, search, now);
  const result: TickResult = {
    query: null,
    queued: 0,
    checked: 0,
    accepted: [],
    rejected: 0,
    budget: usage,
    fatal: null,
    note: null,
  };

  // ---- 1. Search (only when the queue is running low) ----
  let pending = await store.listCandidates('pending');
  if (pending.length < PAGES_PER_TICK && usage.searches < usage.searchCap) {
    const list = queries(now);
    const cursor = (await store.getMeta<number>('discovery_cursor')) ?? 0;
    const { q: query, track } = list[cursor % list.length];
    await store.setMeta('discovery_cursor', cursor + 1);
    result.query = query;

    try {
      const hits = await search.search(query);
      usage.searches++;
      await store.setMeta('discovery_usage', usage);

      const file = await readSourcesFile();
      const known = new Set([...file.sources.map((s) => s.url), ...(file._blocked?.urls ?? [])].map(normalizeUrl));
      const year = seasonYear(now);

      for (const h of hits) {
        const url = normalizeUrl(h.url);
        if (known.has(url) || (await store.getCandidate(url))) continue;
        const t = triage(h, year, track);
        const good = !t.skip && t.score >= MIN_SCORE;
        const c: Candidate = {
          url,
          title: h.title || null,
          snippet: h.snippet || null,
          query,
          track,
          score: t.score,
          status: good ? 'pending' : 'rejected',
          reason: good ? null : (t.skip ?? `low score (${t.score})`),
          found_at: now.toISOString(),
          checked_at: good ? null : now.toISOString(),
        };
        await store.saveCandidate(c);
        if (good) result.queued++;
        else result.rejected++;
      }
      log(`🔎 "${query}": ${hits.length} results, ${result.queued} new worth checking`);
    } catch (e) {
      if (e instanceof SearchError && e.fatal) {
        result.fatal = e.message;
        return result;
      }
      log(`✗ search failed: ${(e as Error).message}`);
    }
    pending = await store.listCandidates('pending');
  } else if (pending.length < PAGES_PER_TICK) {
    result.note = `search budget for today used (${usage.searches}/${usage.searchCap})`;
  }

  // ---- 2. Check queued pages ----
  const room = Math.max(0, Math.min(PAGES_PER_TICK, MAX_PAGES_PER_DAY - usage.pages));
  if (room === 0 && pending.length) result.note = `page budget for today used (${usage.pages}/${MAX_PAGES_PER_DAY})`;

  for (const c of pending.slice(0, room)) {
    const r = await scrapeSource(c.url, { store, provider, track: c.track, log });
    usage.pages++;
    result.checked++;
    c.checked_at = new Date().toISOString();
    const transient = r.fatal || /busy|rate|try again|quota/i.test(r.error ?? '');
    if (r.status === 'error' && transient) {
      c.status = 'pending'; // model problem, not the page's fault: retry on a later tick
      c.reason = `retry: ${r.error}`;
    } else if (r.status === 'error' || r.status === 'skipped') {
      c.status = 'error';
      c.reason = r.error;
    } else if (r.rows.length > 0) {
      c.status = 'accepted';
      c.reason = `${r.rows.length} listing(s): ${r.rows.map((x) => x.name).join(', ')}`;
      result.accepted.push(r.rows.map((x) => x.name).join(', '));
    } else {
      c.status = 'rejected';
      c.reason = 'nothing listable on the page';
      result.rejected++;
    }
    await store.saveCandidate(c);
    await store.setMeta('discovery_usage', usage);
    if (r.fatal) {
      result.fatal = r.error;
      break;
    }
  }
  // Heartbeat the app shows as "checked Xm ago" (readable by the app: migration 0004).
  await store.setMeta('last_tick', new Date().toISOString());
  await store.finish();
  return result;
}
