import { fetchPage, FetchError } from './fetch.js';
import { cleanHtml, sha256 } from './clean.js';
import { buildUserText, type Provider } from './extract.js';
import type { SourceState, Store } from './store.js';
import type { ListingRow } from './schema.js';
import { TRACK, type TrackId } from './tracks.js';

// To force every page of a track to be re-extracted once (after a prompt or schema change),
// bump that track's `version` in tracks.ts.

export type ScrapeResult = {
  status: 'ok' | 'unchanged' | 'error' | 'skipped';
  rows: ListingRow[];
  error: string | null;
  /** Bad key / quota gone: every further page would fail the same way. */
  fatal: boolean;
  downgraded: number;
};

export type ScrapeContext = {
  store: Store;
  provider: Provider;
  /** Which kind of listing this page holds. Default: competitions. */
  track?: TrackId;
  force?: boolean;
  log?: (line: string) => void;
};

export function describeError(e: unknown, provider: Provider | null): string {
  return provider?.describeError(e) ?? (e instanceof Error ? e.message : String(e));
}

/** Fetch one page, skip it if unchanged, otherwise extract, validate and store its listings. */
export async function scrapeSource(url: string, ctx: ScrapeContext): Promise<ScrapeResult> {
  const { store, provider, force = false, log = console.log } = ctx;
  const track = TRACK[ctx.track ?? 'competitions'];
  const nowIso = new Date().toISOString();
  const tag = new URL(url).host;
  const prev = await store.getSource(url);
  const state: SourceState = {
    url,
    content_hash: prev?.content_hash ?? null,
    last_fetched_at: nowIso,
    last_changed_at: prev?.last_changed_at ?? null,
    last_status: 'ok',
    last_error: null,
    competitions_found: prev?.competitions_found ?? 0,
  };
  const result: ScrapeResult = { status: 'ok', rows: [], error: null, fatal: false, downgraded: 0 };

  try {
    const page = await fetchPage(url);
    const cleaned = page.kind === 'html' ? cleanHtml(page.html, page.url) : null;
    const hash = sha256(track.version + (cleaned ? cleaned.text : page.kind === 'pdf' ? page.base64 : ''));

    if (!force && prev?.content_hash === hash) {
      await store.touchSource(url, nowIso, track.table);
      state.last_status = 'unchanged';
      result.status = 'unchanged';
      log(`= ${tag}  unchanged since ${prev.last_changed_at?.slice(0, 10) ?? '?'}, re-verified`);
      await store.saveSource(state);
      return result;
    }

    const input = cleaned
      ? { kind: 'html' as const, url: page.url, cleaned }
      : (page as { kind: 'pdf'; url: string; base64: string });
    const extraction = await provider.extract(input, buildUserText(input, nowIso.slice(0, 10)), track.spec);
    const { rows, downgraded } = track.toRows(extraction, url, cleaned?.text ?? null, nowIso, log);
    result.rows = rows;
    result.downgraded = downgraded;
    await store.replaceFromSource(url, result.rows, track.table);

    state.content_hash = hash;
    state.last_changed_at = nowIso;
    state.competitions_found = result.rows.length;
    log(
      `✓ ${tag}  ${result.rows.length} ${track.id === 'competitions' ? 'competition(s)' : 'program(s)'}: ${
        result.rows.map((r) => `${r.name}${r.active ? '' : ' [past]'}`).join(', ') || '-'
      }`,
    );
  } catch (e) {
    result.status = e instanceof FetchError && e.reason === 'robots' ? 'skipped' : 'error';
    result.error = describeError(e, provider);
    result.fatal = provider.isFatal(e);
    state.last_status = result.status;
    state.last_error = result.error;
    log(`✗ ${tag}  ${result.error}`);
  }
  await store.saveSource(state);
  return result;
}
