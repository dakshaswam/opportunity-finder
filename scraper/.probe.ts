import { fetchPage } from './src/fetch.ts';
import { cleanHtml } from './src/clean.ts';
const urls = process.argv.slice(2);
await Promise.all(urls.map(async (u) => {
  try {
    const p = await fetchPage(u);
    const c = p.kind === 'html' ? cleanHtml(p.html, p.url) : null;
    console.log(`${c ? c.text.length : 'PDF'}\t${u}${p.url !== u ? `  → ${p.url}` : ''}\t${c ? c.text.slice(0, 90).replace(/\s+/g, ' ') : ''}`);
  } catch (e) { console.log(`ERR\t${u}\t${(e as Error).message.slice(0, 80)}`); }
}));
