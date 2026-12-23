import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

/**
 * One-off: copy everything the scraper saved locally (state/local-db.json) into Supabase,
 * so switching storage loses nothing. Safe to re-run: it upserts by primary key.
 *   npm run import-local
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.resolve(here, '../state/local-db.json');

const url = process.env.SUPABASE_URL?.trim().replace(/\/(rest\/v1\/?)?$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in scraper/.env first.');
const db = createClient(url, key, { auth: { persistSession: false } });

const local = JSON.parse(await readFile(file, 'utf8'));
const tables: [string, unknown[]][] = [
  ['sources', Object.values(local.sources ?? {})],
  ['competitions', Object.values(local.competitions ?? {})],
  ['discovery_candidates', Object.values(local.candidates ?? {})],
  ['discovery_meta', Object.entries(local.meta ?? {}).map(([k, value]) => ({ key: k, value }))],
];
for (const [table, rows] of tables) {
  if (!rows.length) continue;
  const { error } = await db.from(table).upsert(rows);
  if (error) throw new Error(`${table}: ${error.message}`);
  console.log(`✓ ${table}: ${rows.length} rows`);
}
console.log('Done. The scraper and app now use Supabase.');
