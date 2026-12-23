/**
 * Google results via SerpApi (https://serpapi.com). Free plan: 250 searches/month.
 * Key: SERPAPI_API_KEY in scraper/.env.
 */

export type SearchResult = { url: string; title: string; snippet: string };

export interface SearchProvider {
  name: string;
  configured(): boolean;
  search(query: string): Promise<SearchResult[]>;
  /** Searches left this billing period, if the provider can tell us. */
  remaining(): Promise<number | null>;
}

const BASE = 'https://serpapi.com';

export class SearchError extends Error {
  constructor(
    message: string,
    readonly fatal: boolean,
  ) {
    super(message);
  }
}

async function getJson(url: URL): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  } catch (e) {
    throw new SearchError(`SerpApi network error: ${(e as Error).message}`, false);
  }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const err = typeof body.error === 'string' ? body.error : null;
  if (res.status === 401 || /invalid api key/i.test(err ?? '')) throw new SearchError('SerpApi key missing or invalid', true);
  if (res.status === 429 || /run out of searches|plan.*limit/i.test(err ?? '')) {
    throw new SearchError('SerpApi monthly searches used up', true);
  }
  // "Google hasn't returned any results for this query" is not an error for us.
  if (err && /hasn't returned any results/i.test(err)) return { organic_results: [] };
  if (!res.ok || err) throw new SearchError(`SerpApi error ${res.status}: ${err ?? 'unknown'}`, false);
  return body;
}

export const serpApi: SearchProvider = {
  name: 'serpapi',

  configured: () => Boolean(process.env.SERPAPI_API_KEY),

  async search(query) {
    const url = new URL('/search.json', BASE);
    url.searchParams.set('engine', 'google');
    url.searchParams.set('q', query);
    url.searchParams.set('num', '10');
    url.searchParams.set('hl', 'en');
    url.searchParams.set('gl', 'us');
    url.searchParams.set('api_key', process.env.SERPAPI_API_KEY ?? '');
    const body = await getJson(url);
    const organic = Array.isArray(body.organic_results) ? (body.organic_results as Record<string, unknown>[]) : [];
    return organic
      .filter((r) => typeof r.link === 'string')
      .map((r) => ({
        url: r.link as string,
        title: typeof r.title === 'string' ? r.title : '',
        snippet: typeof r.snippet === 'string' ? r.snippet : '',
      }));
  },

  async remaining() {
    const url = new URL('/account.json', BASE);
    url.searchParams.set('api_key', process.env.SERPAPI_API_KEY ?? '');
    try {
      const body = await getJson(url);
      const left = body.plan_searches_left ?? body.total_searches_left;
      return typeof left === 'number' ? left : null;
    } catch (e) {
      if (e instanceof SearchError && e.fatal) throw e;
      return null; // can't tell: caller falls back to its own daily cap
    }
  },
};
