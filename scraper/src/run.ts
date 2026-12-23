import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchPage } from './fetch.js';
import { cleanHtml } from './clean.js';
import { pickProvider } from './extract.js';
import { describeError, scrapeSource } from './pipeline.js';
import { openStore } from './store.js';
import { loadSources } from './sources.js';

/**
 * Re-check every known source: the hand-picked ones in sources.json plus the ones the
 * discovery loop has found and accepted. Unchanged pages cost nothing.
 *
 *   npm run scrape                 all sources
 *   npm run scrape -- --only uky   sources whose URL contains "uky"
 *   npm run scrape -- --force      re-extract even unchanged pages
 *   npm run scrape:dry             fetch + clean only, no model calls, nothing saved
 */

const CONCURRENCY = 4;

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const force = args.includes('--force');
const onlyIdx = args.indexOf('--only');
const only = onlyIdx >= 0 ? args[onlyIdx + 1] : undefined;
const trackIdx = args.indexOf('--track'); // --track opportunities | competitions
const trackArg = trackIdx >= 0 ? args[trackIdx + 1] : undefined;

export async function scrapeAll(opts: { force?: boolean; only?: string; track?: string } = {}) {
  const provider = pickProvider();
  if (!provider) {
    throw new Error(
      'No model API key found. Put GEMINI_API_KEY (free) or ANTHROPIC_API_KEY in scraper/.env (see .env.example).',
    );
  }
  const store = await openStore();
  const sources = await loadSources(store);
  const todo = sources.filter(
    (s) => (!opts.only || s.url.includes(opts.only)) && (!opts.track || s.track === opts.track),
  );
  console.log(`Scraping ${todo.length} sources → ${store.name} (${provider.name}: ${provider.model})\n`);

  const summary = { ok: 0, unchanged: 0, errors: 0, found: 0, downgraded: 0 };
  let fatal: string | null = null;

  // Small worker pool; fetch.ts still spaces out requests to the same host.
  const queue = [...todo];
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
      while (queue.length && !fatal) {
        const src = queue.shift()!;
        const r = await scrapeSource(src.url, { store, provider, track: src.track, force: opts.force });
        if (r.status === 'ok') summary.ok++;
        else if (r.status === 'unchanged') summary.unchanged++;
        else summary.errors++;
        summary.found += r.rows.length;
        summary.downgraded += r.downgraded;
        if (r.fatal) fatal = r.error;
      }
    }),
  );
  await store.finish();

  console.log(
    `\nDone. ${summary.ok} extracted, ${summary.unchanged} unchanged, ${summary.errors} failed, ` +
      `${summary.found} listings found, ${summary.downgraded} eligibility claims downgraded to "unclear".`,
  );
  if (fatal) console.error(`\nStopped early: ${fatal}`);
  return { ...summary, fatal, total: todo.length };
}

async function dryRunAll() {
  const store = await openStore();
  const sources = await loadSources(store);
  const todo = only ? sources.filter((s) => s.url.includes(only)) : sources;
  console.log(`DRY RUN ${todo.length} sources → nothing written\n`);
  let ok = 0;
  let failed = 0;
  for (const s of todo) {
    const tag = new URL(s.url).host;
    try {
      const page = await fetchPage(s.url);
      const cleaned = page.kind === 'html' ? cleanHtml(page.html, page.url) : null;
      const size = cleaned ? `${cleaned.text.length} chars, ${cleaned.links.length} links` : 'PDF';
      console.log(`✓ ${tag}  ${size}${cleaned?.truncated ? ' (truncated)' : ''}`);
      ok++;
    } catch (e) {
      console.log(`✗ ${tag}  ${describeError(e, null)}`);
      failed++;
    }
  }
  console.log(`\nDone. ${ok} fetched OK, ${failed} failed. Nothing was sent to a model or saved.`);
}

// Run only when executed directly (watch.ts imports scrapeAll).
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  (dryRun ? dryRunAll() : scrapeAll({ force, only, track: trackArg }))
    .then((r) => {
      if (r && (r.fatal || (r.errors === r.total && r.total > 0))) process.exitCode = 1;
    })
    .catch((e) => {
      console.error(e instanceof Error ? e.message : String(e));
      process.exit(1);
    });
}
