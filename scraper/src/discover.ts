import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickProvider } from './extract.js';
import { openStore } from './store.js';
import { serpApi } from './search/serpapi.js';
import { discoverTick, type TickResult } from './discover/tick.js';

/**
 * One discovery tick: `npm run discover`. Safe to call from cron / GitHub Actions as often
 * as you like; daily budgets in tick.ts stop it from overspending.
 * For a long-running loop on your own machine use `npm run watch` instead.
 */

export function summarize(r: TickResult): string {
  const parts = [
    r.query ? `searched "${r.query}"` : 'no search',
    `${r.queued} queued`,
    `${r.checked} checked`,
    r.accepted.length ? `NEW: ${r.accepted.join('; ')}` : '0 new sources',
    `budget today: ${r.budget.searches}/${r.budget.searchCap} searches, ${r.budget.pages} pages`,
  ];
  if (r.note) parts.push(r.note);
  return parts.join(' · ');
}

export async function setup() {
  const provider = pickProvider();
  if (!provider) throw new Error('No model API key found (GEMINI_API_KEY or ANTHROPIC_API_KEY in scraper/.env).');
  if (!serpApi.configured()) throw new Error('No SERPAPI_API_KEY in scraper/.env: discovery needs a search API.');
  return { provider, search: serpApi, store: await openStore() };
}

async function main() {
  const ctx = await setup();
  const r = await discoverTick(ctx);
  console.log(summarize(r));
  if (r.fatal) {
    console.error(`Stopped: ${r.fatal}`);
    process.exitCode = 1;
  }
}

// Run only when executed directly (watch.ts imports setup/summarize).
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  });
}
