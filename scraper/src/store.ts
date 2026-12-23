import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { ListingRow } from './schema.js';
import type { TrackId } from './tracks.js';

export type SourceState = {
  url: string;
  content_hash: string | null;
  last_fetched_at: string;
  last_changed_at: string | null;
  last_status: 'ok' | 'unchanged' | 'error' | 'skipped';
  last_error: string | null;
  competitions_found: number;
};

/** A page the discovery loop found through search. Keyed by normalized URL. */
export type Candidate = {
  url: string;
  title: string | null;
  snippet: string | null;
  query: string;
  /** Which kind of listing the search was for; decides the prompt and table. */
  track: TrackId;
  score: number;
  status: 'pending' | 'accepted' | 'rejected' | 'error';
  reason: string | null;
  found_at: string;
  checked_at: string | null;
};

export interface Store {
  name: string;
  getSource(url: string): Promise<SourceState | null>;
  saveSource(state: SourceState): Promise<void>;
  /** Replace what we know from one source: upsert these rows, deactivate that source's others. */
  replaceFromSource(sourceUrl: string, rows: ListingRow[], table?: TrackId): Promise<void>;
  /** Page unchanged since last run: just bump last_verified on its rows. */
  touchSource(sourceUrl: string, nowIso: string, table?: TrackId): Promise<void>;
  finish(): Promise<void>;

  // Discovery
  getCandidate(url: string): Promise<Candidate | null>;
  saveCandidate(c: Candidate): Promise<void>;
  listCandidates(status: Candidate['status']): Promise<Candidate[]>;
  /** Small key/value state: search counters, query cursor, last full scrape. */
  getMeta<T>(key: string): Promise<T | null>;
  setMeta(key: string, value: unknown): Promise<void>;
}

// ---------- Supabase (production) ----------

class SupabaseStore implements Store {
  name = 'supabase';
  constructor(private db: SupabaseClient) {}

  async getSource(url: string) {
    const { data, error } = await this.db.from('sources').select('*').eq('url', url).maybeSingle();
    if (error) throw error;
    return (data as SourceState | null) ?? null;
  }

  async saveSource(state: SourceState) {
    const { error } = await this.db.from('sources').upsert(state);
    if (error) throw error;
  }

  async replaceFromSource(sourceUrl: string, rows: ListingRow[], table: TrackId = 'competitions') {
    // Keep a human "rejected" decision across re-scrapes.
    const ids = rows.map((r) => r.id);
    const { data: existing, error: e1 } = ids.length
      ? await this.db.from(table).select('id, review_status').in('id', ids)
      : { data: [], error: null };
    if (e1) throw e1;
    const rejected = new Set((existing ?? []).filter((r) => r.review_status === 'rejected').map((r) => r.id));
    const toWrite = rows.map((r) => (rejected.has(r.id) ? { ...r, review_status: 'rejected' as const } : r));

    if (toWrite.length) {
      const { error } = await this.db.from(table).upsert(toWrite);
      if (error) throw error;
    }
    let q = this.db.from(table).update({ active: false }).eq('source_url', sourceUrl);
    if (ids.length) q = q.not('id', 'in', `(${ids.join(',')})`);
    const { error: e2 } = await q;
    if (e2) throw e2;
  }

  async touchSource(sourceUrl: string, nowIso: string, table: TrackId = 'competitions') {
    const { error } = await this.db
      .from(table)
      .update({ last_verified: nowIso })
      .eq('source_url', sourceUrl)
      .eq('active', true);
    if (error) throw error;
  }

  async finish() {}

  async getCandidate(url: string) {
    const { data, error } = await this.db.from('discovery_candidates').select('*').eq('url', url).maybeSingle();
    if (error) throw error;
    return data ? ({ ...data, track: data.track ?? 'competitions' } as Candidate) : null;
  }
  async saveCandidate(c: Candidate) {
    const { error } = await this.db.from('discovery_candidates').upsert(c);
    if (error) throw error;
  }
  async listCandidates(status: Candidate['status']) {
    const { data, error } = await this.db
      .from('discovery_candidates')
      .select('*')
      .eq('status', status)
      .order('score', { ascending: false })
      .limit(1000);
    if (error) throw error;
    return (data ?? []).map((c) => ({ ...c, track: c.track ?? 'competitions' })) as Candidate[];
  }
  async getMeta<T>(key: string) {
    const { data, error } = await this.db.from('discovery_meta').select('value').eq('key', key).maybeSingle();
    if (error) throw error;
    return (data?.value as T | undefined) ?? null;
  }
  async setMeta(key: string, value: unknown) {
    const { error } = await this.db.from('discovery_meta').upsert({ key, value });
    if (error) throw error;
  }
}

// ---------- Local JSON (development, before Supabase exists) ----------

const here = path.dirname(fileURLToPath(import.meta.url));
const STATE_FILE = path.resolve(here, '../state/local-db.json');
/** The app reads this file when Supabase isn't configured. */
const APP_FILES: Record<TrackId, string> = {
  competitions: path.resolve(here, '../../src/data/scraped.json'),
  opportunities: path.resolve(here, '../../src/data/opportunities.json'),
};

type LocalDb = {
  sources: Record<string, SourceState>;
  competitions: Record<string, ListingRow>;
  opportunities: Record<string, ListingRow>;
  candidates: Record<string, Candidate>;
  meta: Record<string, unknown>;
};

class LocalStore implements Store {
  name = 'local json';
  private constructor(private db: LocalDb) {}

  static async open() {
    let db: Partial<LocalDb> = {};
    try {
      db = JSON.parse(await readFile(STATE_FILE, 'utf8'));
    } catch {
      /* first run */
    }
    return new LocalStore({ sources: {}, competitions: {}, opportunities: {}, candidates: {}, meta: {}, ...db } as LocalDb);
  }

  async getSource(url: string) {
    return this.db.sources[url] ?? null;
  }
  async saveSource(state: SourceState) {
    this.db.sources[state.url] = state;
    await this.finish(); // save after every page so an interrupted run keeps its work
  }
  async replaceFromSource(sourceUrl: string, rows: ListingRow[], table: TrackId = 'competitions') {
    const ids = new Set(rows.map((r) => r.id));
    for (const c of Object.values(this.db.competitions)) {
      if (c.source_url === sourceUrl && !ids.has(c.id)) c.active = false;
    }
    for (const r of rows) {
      const prev = this.db.competitions[r.id];
      this.db.competitions[r.id] = prev?.review_status === 'rejected' ? { ...r, review_status: 'rejected' } : r;
    }
  }
  async touchSource(sourceUrl: string, nowIso: string) {
    for (const c of Object.values(this.db.competitions)) {
      if (c.source_url === sourceUrl && c.active) c.last_verified = nowIso;
    }
  }
  async finish() {
    await mkdir(path.dirname(STATE_FILE), { recursive: true });
    await writeFile(STATE_FILE, JSON.stringify(this.db, null, 2));
    for (const table of ['competitions', 'opportunities'] as const) {
      const visible = Object.values(this.db[table])
        .filter((c) => c.active && c.review_status !== 'rejected')
        .sort((a, b) => (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999'));
      await writeFile(APP_FILES[table], JSON.stringify(visible, null, 2) + '\n');
    }
  }

  async getCandidate(url: string) {
    const c = this.db.candidates[url];
    return c ? { ...c, track: c.track ?? 'competitions' } : null;
  }
  async saveCandidate(c: Candidate) {
    this.db.candidates[c.url] = c;
    await this.finish();
  }
  async listCandidates(status: Candidate['status']) {
    return Object.values(this.db.candidates)
      .filter((c) => c.status === status)
      .map((c) => ({ ...c, track: c.track ?? 'competitions' }))
      .sort((a, b) => b.score - a.score);
  }
  async getMeta<T>(key: string) {
    return (this.db.meta[key] as T | undefined) ?? null;
  }
  async setMeta(key: string, value: unknown) {
    this.db.meta[key] = value;
    await this.finish();
  }
}

export async function openStore(): Promise<Store> {
  // Accept the URL with or without a pasted /rest/v1/ suffix.
  const url = process.env.SUPABASE_URL?.trim().replace(/\/(rest\/v1\/?)?$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (url && key) {
    return new SupabaseStore(createClient(url, key, { auth: { persistSession: false } }));
  }
  return LocalStore.open();
}
