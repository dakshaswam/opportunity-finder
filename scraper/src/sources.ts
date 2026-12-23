import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Store } from './store.js';
import { isTrackId, type TrackId } from './tracks.js';

export type Source = { url: string; note?: string; track: TrackId; origin: 'manual' | 'discovered' };

const here = path.dirname(fileURLToPath(import.meta.url));

type SourcesFile = { sources: { url: string; note?: string; track?: string }[]; _blocked?: { urls?: string[] } };

export async function readSourcesFile(): Promise<SourcesFile> {
  return JSON.parse(await readFile(path.resolve(here, '../sources.json'), 'utf8'));
}

/** Hand-picked sources (sources.json) + pages the discovery loop found and accepted. */
export async function loadSources(store: Store): Promise<Source[]> {
  const file = await readSourcesFile();
  const manual: Source[] = file.sources.map((s) => ({
    url: s.url,
    note: s.note,
    track: isTrackId(s.track) ? s.track : 'competitions',
    origin: 'manual',
  }));
  const seen = new Set(manual.map((s) => normalizeUrl(s.url)));
  const discovered: Source[] = [];
  for (const c of await store.listCandidates('accepted')) {
    const key = normalizeUrl(c.url);
    if (seen.has(key)) continue;
    seen.add(key);
    discovered.push({ url: c.url, note: c.title ?? undefined, track: c.track, origin: 'discovered' });
  }
  return [...manual, ...discovered];
}

/** Same page, same key: drop #fragments, tracking params, trailing slashes, "www.". */
export function normalizeUrl(raw: string): string {
  try {
    const u = new URL(raw);
    u.hash = '';
    for (const k of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|mc_|ref$|source$)/i.test(k)) u.searchParams.delete(k);
    }
    u.hostname = u.hostname.replace(/^www\./, '').toLowerCase();
    u.protocol = 'https:';
    if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, '');
    const out = u.toString();
    return out.endsWith('/') ? out.slice(0, -1) : out;
  } catch {
    return raw.trim();
  }
}
