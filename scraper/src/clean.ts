import { createHash } from 'node:crypto';
import * as cheerio from 'cheerio';

/** ~60k characters is roughly 15k tokens: plenty for a competition page, bounded cost. */
const MAX_CHARS = 60_000;

export type CleanedPage = { text: string; links: { text: string; href: string }[]; truncated: boolean };

/**
 * Turn HTML into readable text plus the page's links (registration forms and rules PDFs
 * are usually links, so Claude needs to see them).
 */
export function cleanHtml(html: string, baseUrl: string): CleanedPage {
  const $ = cheerio.load(html);
  // Don't remove <form>: many university CMSs (ASP.NET) wrap the whole page in one.
  $('script, style, noscript, svg, iframe, nav, footer, [role="navigation"]').remove();
  $('input, select, textarea, button, [aria-hidden="true"], .cookie, #cookie, .skip-link').remove();

  // Prefer <main>, but fall back to <body> when <main> is nearly empty (some sites misuse it).
  const main = $('main');
  const root = main.length && main.text().replace(/\s+/g, ' ').trim().length > 400 ? main : $('body');

  const links: { text: string; href: string }[] = [];
  root.find('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('javascript:')) return;
    try {
      links.push({ text: text.slice(0, 120), href: new URL(href, baseUrl).toString() });
    } catch {
      /* bad URL, skip */
    }
  });

  // Keep some structure: block elements become line breaks.
  root.find('br').replaceWith('\n');
  root.find('p, li, h1, h2, h3, h4, h5, h6, tr, div, section, article').each((_, el) => {
    $(el).append('\n');
  });

  const title = $('title').first().text().trim();
  let text = `${title ? `Page title: ${title}\n\n` : ''}${root.text()}`
    .replace(/[ \t ]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim();

  const truncated = text.length > MAX_CHARS;
  if (truncated) text = text.slice(0, MAX_CHARS);

  return { text, links: dedupeLinks(links).slice(0, 150), truncated };
}

function dedupeLinks(links: { text: string; href: string }[]) {
  const seen = new Set<string>();
  return links.filter((l) => (seen.has(l.href) ? false : (seen.add(l.href), true)));
}

export function sha256(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}
