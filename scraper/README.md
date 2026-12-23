# Scraper

Visits the competition pages in `sources.json`, has an AI model (Gemini or Claude) pull out the details,
checks the result, and saves it where the app reads it.

```
sources.json → fetch (robots.txt, rate limit) → clean HTML/PDF → model extraction (Gemini or Claude)
            → validate (quote check, dates, team size) → Supabase (or src/data/scraped.json)
```

## Run it

```bash
cd scraper
cp .env.example .env        # add GEMINI_API_KEY (free) or ANTHROPIC_API_KEY
npm install
npm run scrape:dry          # fetch + clean only: no model calls, nothing saved
npm run scrape              # the real thing
npm run scrape -- --only cfainstitute   # one source
npm run scrape -- --force   # re-extract even if pages didn't change
npm test                    # validator tests
```

Without Supabase keys, results go to `src/data/scraped.json` and the app shows them
with a "Local scrape" badge. With Supabase keys, they go to the `competitions` table.

## Which model reads the pages

| | Gemini (free tier) | Claude (paid) |
|---|---|---|
| Key | `GEMINI_API_KEY` from aistudio.google.com/apikey | `ANTHROPIC_API_KEY` from platform.claude.com |
| Cost | $0 | about $0.01–0.05 per changed page |
| Limits | Low, and Google changes them (as low as ~5/minute, ~20/day). The scraper spaces calls ~13s apart and retries on 429 | Not an issue at this scale |
| Data | Free-tier inputs may be used by Google to improve its products (we only send public pages) | Not used for training |

If both keys are set it uses Claude. Force one with `EXTRACTOR=gemini`. Both go through the
same prompt (`src/prompt.ts`), schema and validation, so switching later is one line in `.env`.
To add another provider, write `src/providers/<name>.ts` and register it in `src/extract.ts`.

## How it stays trustworthy

- **Nothing is guessed.** The prompt tells the model to return null for anything the page
  doesn't state.
- **Eligibility needs proof.** Every "open to internationals", "U.S. only" or "any school"
  claim must come with a sentence quoted from the page. `validate.ts` looks for that
  sentence in the page text, and if it isn't there the claim becomes "unclear".
- **Everything is labelled.** Listings start as `review_status = 'auto'`, and the app says
  "imported automatically, not yet checked by a person". Set a row to `approved` after
  checking it, or `rejected` to hide it for good (re-scrapes keep a rejection).
- **Old listings go away.** If a page stops mentioning a competition, or only describes
  a past edition, the listing is marked `active = false`.

## How it stays cheap and polite

- Each page's cleaned text is hashed. **If a page hasn't changed, the model isn't called**;
  the page just gets its `last_verified` date updated. Most daily runs cost close to nothing.
- One request per site every 3 seconds, robots.txt respected, honest user agent.
  Sites that answer 403 are listed under `_blocked` in `sources.json`. Don't try to get
  around a block. Check those sites by hand or ask the host to send you their listing.
- With Gemini's free tier it costs nothing. The first full run of a long source list may hit
  the daily limit; just run again the next day, since finished pages are skipped.
- When you change the prompt or schema, bump that track's `version` in `tracks.ts` so every
  page is re-extracted once.

## Two tracks: competitions and programs

The scraper collects two kinds of listing, each with its own prompt, schema and table
(`src/tracks.ts`). Everything else is shared: fetching, change detection, the quote checks,
discovery and dedupe.

| Track | App tab | Table | Examples |
|---|---|---|---|
| `competitions` | Competitions | `competitions` | stock pitch, case, investing competitions |
| `opportunities` | Programs | `opportunities` | internships, summer/research programs, accelerators, fellowships |

In `sources.json`, add `"track": "opportunities"` to a source for the Programs tab (the
default is competitions). For programs, an "international students can apply" claim needs a
quote that says so (international, F-1, CPT/OPT, sponsorship), and "we do not sponsor"
style sentences never count. Any sentence about work authorization is kept word for word
and shown on the detail page.

## Finding new listings automatically

`npm run watch` keeps running on your machine and, **every 10 minutes**, does one small
"tick" (`npm run discover` does a single tick):

1. If fewer than 2 found pages are waiting, it runs **one** Google search through SerpApi,
   taking the next query in the list in `src/discover/queries.ts`.
2. Each result is scored for free by `src/discover/triage.ts` (keywords, year, .edu, and
   skipped sites such as LinkedIn and Reddit). Only results scoring 5 or more are queued.
3. Up to 2 queued pages are read by the model. A page that lists a competition becomes a
   **permanent source**, re-checked every day with the others. A page that doesn't is
   rejected and never fetched again.

It also re-checks every known source once a day.

**Budget.** Searches are capped at the lower of `DISCOVER_MAX_SEARCHES_PER_DAY` (8) and
"SerpApi searches left ÷ days left in the month". That fits the free 250 searches a month
however often the loop runs. Page checks are capped at `DISCOVER_MAX_PAGES_PER_DAY` (40).
Running more often doesn't cost more; it just spreads the same daily budget across more ticks.
A failure caused by the model (busy or rate-limited) leaves the page queued for a later tick.

The file `.env` sets `SERPAPI_API_KEY` and, optionally, `DISCOVER_INTERVAL_MINUTES` and the caps.

**Where state lives.** Without Supabase, state goes to `state/local-db.json`: the queue,
rejected URLs, the daily budget and the query rotation. With Supabase it goes to
`discovery_candidates` and `discovery_meta` (migration `0002_discovery.sql`). You need
Supabase before discovery can run on GitHub Actions, because local files don't survive
between Actions runs.

## Adding sources

Add the **official** page (the host's own site, or its rules PDF) to `sources.json`.
Avoid aggregator blogs: they go stale and copy each other's mistakes. PDFs work, and both
models read them directly.

## Scheduling

`.github/workflows/scrape.yml` runs every day at about 5am Austin time and can also be
run by hand. Push the project to GitHub and add these repository secrets:
`GEMINI_API_KEY` (or `ANTHROPIC_API_KEY`), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.

## Files

| File | What it does |
|---|---|
| `src/run.ts` | Full scrape of every source: worker pool, summary |
| `src/pipeline.ts` | One page: fetch, change detection, extract, validate, save |
| `src/sources.ts` | `sources.json` plus discovered sources, URL normalisation |
| `src/discover.ts` / `src/watch.ts` | One discovery tick / the 10-minute loop |
| `src/tracks.ts` | The two listing kinds: prompt, schema, table, row builder |
| `src/discover/*.ts` | Search queries (both tracks), free triage scoring, tick logic and budgets |
| `src/search/serpapi.ts` | Google search through SerpApi, quota check |
| `src/fetch.ts` | robots.txt, rate limiting, timeouts, HTML vs PDF |
| `src/clean.ts` | HTML to text + links, content hash |
| `src/prompt.ts` | Instructions + request text shared by every model |
| `src/extract.ts` | Picks the provider from your `.env` |
| `src/providers/*.ts` | Gemini and Claude calls (structured output, retries) |
| `src/schema.ts` | The extraction schema and the database row type |
| `src/validate.ts` | Quote check, date/team sanity checks, stable IDs |
| `src/store.ts` | Supabase or local JSON storage |
