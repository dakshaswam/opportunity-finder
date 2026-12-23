import 'dotenv/config';
import { openStore } from './store.js';
import { scrapeAll } from './run.js';
import { discoverTick } from './discover/tick.js';
import { setup, summarize } from './discover.js';

/**
 * Long-running loop for your own machine: `npm run watch`.
 *
 *  - every DISCOVER_INTERVAL_MINUTES (default 10): one discovery tick (search a little,
 *    check a couple of new pages). Daily budgets in tick.ts keep this cheap however often it runs.
 *  - once every 24 h: a full re-scrape of every known source, so deadlines stay fresh.
 *
 * Ticks start every INTERVAL minutes (start to start, so a slow tick doesn't push the schedule
 * later). Runs never overlap: if a tick takes longer than the interval, the next starts right after.
 * Ctrl+C stops after the current step; a second Ctrl+C quits immediately.
 */

const INTERVAL_MIN = Math.max(1, Number(process.env.DISCOVER_INTERVAL_MINUTES) || 10);
const FULL_SCRAPE_EVERY_MS = 24 * 60 * 60 * 1000;

let stopping = false;
let timer: NodeJS.Timeout | null = null;
let wake: (() => void) | null = null;

process.on('SIGINT', () => {
  if (stopping) process.exit(130);
  stopping = true;
  console.log('\nStopping after the current step… (Ctrl+C again to quit now)');
  if (timer) clearTimeout(timer);
  wake?.();
});

const stamp = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    wake = resolve;
    timer = setTimeout(resolve, ms);
  });

async function maybeFullScrape() {
  const store = await openStore();
  const last = await store.getMeta<string>('last_full_scrape');
  if (last && Date.now() - Date.parse(last) < FULL_SCRAPE_EVERY_MS) return;
  console.log(`[${stamp()}] Daily re-check of all known sources…`);
  const r = await scrapeAll();
  if (!r.fatal) {
    const fresh = await openStore(); // scrapeAll wrote through its own store
    await fresh.setMeta('last_full_scrape', new Date().toISOString());
    await fresh.finish();
  }
}

async function main() {
  const { provider, search } = await setup();
  console.log(
    `Watching: a discovery tick every ${INTERVAL_MIN} min, full re-scrape daily ` +
      `(${provider.name}: ${provider.model}, search: ${search.name}). Ctrl+C to stop.\n`,
  );

  while (!stopping) {
    const started = Date.now();
    try {
      await maybeFullScrape();
      if (stopping) break;
      const store = await openStore(); // fresh each time, so we never work from stale state
      const r = await discoverTick({ store, provider, search });
      console.log(`[${stamp()}] ${summarize(r)}`);
      if (r.fatal) {
        console.error(`Stopped: ${r.fatal}`);
        process.exitCode = 1;
        break;
      }
    } catch (e) {
      // One bad tick shouldn't kill the loop; log and try again next time.
      console.error(`[${stamp()}] tick failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (!stopping) await sleep(Math.max(0, INTERVAL_MIN * 60_000 - (Date.now() - started)));
  }
  console.log('Stopped.');
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
