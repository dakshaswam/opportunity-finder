import robotsParser from 'robots-parser';

/**
 * Polite fetching: an honest user agent, robots.txt respected, one request per host
 * every few seconds, hard timeouts and a size cap. Keep it this way: being blocked
 * by a host is far more expensive long-term than scraping a little slower.
 */

export const USER_AGENT =
  process.env.SCRAPER_USER_AGENT ?? 'UTOppsBot/0.1 (student competition directory; contact via site)';

const PER_HOST_DELAY_MS = 3000;
const TIMEOUT_MS = 20_000;
const MAX_BYTES = 8 * 1024 * 1024;

export type FetchedPage =
  | { kind: 'html'; url: string; html: string }
  | { kind: 'pdf'; url: string; base64: string };

export class FetchError extends Error {
  constructor(
    message: string,
    public readonly reason: 'robots' | 'http' | 'timeout' | 'too_large' | 'unsupported' | 'network',
  ) {
    super(message);
  }
}

const robotsCache = new Map<string, ReturnType<typeof robotsParser> | null>();
const lastHit = new Map<string, number>();

/** Reserve the next free slot for this host (safe when several sources share a host). */
async function waitForHost(host: string) {
  const now = Date.now();
  const last = lastHit.get(host);
  const slot = last === undefined ? now : Math.max(now, last + PER_HOST_DELAY_MS);
  lastHit.set(host, slot);
  if (slot > now) await new Promise((r) => setTimeout(r, slot - now));
}

async function timedFetch(url: string): Promise<Response> {
  try {
    return await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/pdf;q=0.9,*/*;q=0.5' },
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    if (e instanceof Error && e.name === 'TimeoutError') throw new FetchError(`Timed out: ${url}`, 'timeout');
    throw new FetchError(`Network error for ${url}: ${(e as Error).message}`, 'network');
  }
}

async function isAllowed(url: string): Promise<boolean> {
  const { origin, host } = new URL(url);
  if (!robotsCache.has(origin)) {
    const robotsUrl = `${origin}/robots.txt`;
    try {
      await waitForHost(host);
      const res = await timedFetch(robotsUrl);
      // No robots.txt (404) means everything is allowed; a server error means "don't know", so be cautious.
      if (res.status >= 500) robotsCache.set(origin, robotsParser(robotsUrl, 'User-agent: *\nDisallow: /'));
      else robotsCache.set(origin, res.ok ? robotsParser(robotsUrl, await res.text()) : null);
    } catch {
      robotsCache.set(origin, null);
    }
  }
  const robots = robotsCache.get(origin);
  return robots ? robots.isAllowed(url, USER_AGENT) !== false : true;
}

export async function fetchPage(url: string): Promise<FetchedPage> {
  if (!(await isAllowed(url))) throw new FetchError(`robots.txt disallows ${url}`, 'robots');

  await waitForHost(new URL(url).host);
  const res = await timedFetch(url);
  if (!res.ok) throw new FetchError(`HTTP ${res.status} for ${url}`, 'http');

  const length = Number(res.headers.get('content-length') ?? 0);
  if (length > MAX_BYTES) throw new FetchError(`Too large (${length} bytes): ${url}`, 'too_large');

  const type = (res.headers.get('content-type') ?? '').toLowerCase();
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.byteLength > MAX_BYTES) throw new FetchError(`Too large: ${url}`, 'too_large');

  // Trust the bytes, not the URL: some ".pdf" links return an HTML page (login, redirect, error).
  const isPdf = buf.subarray(0, 5).toString('latin1') === '%PDF-';
  if (isPdf) return { kind: 'pdf', url: res.url, base64: buf.toString('base64') };
  if (type.includes('application/pdf')) throw new FetchError(`Server said PDF but sent something else: ${url}`, 'unsupported');
  if (type.includes('html') || type.includes('text/plain') || type === '') {
    return { kind: 'html', url: res.url, html: buf.toString('utf8') };
  }
  throw new FetchError(`Unsupported content-type "${type}" for ${url}`, 'unsupported');
}
