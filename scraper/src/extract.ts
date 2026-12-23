import type { Provider } from './prompt.js';
import { claudeProvider } from './providers/claude.js';
import { geminiProvider } from './providers/gemini.js';

/**
 * One prompt and one schema, more than one model provider. Pick with EXTRACTOR=claude|gemini,
 * or leave it unset and the scraper uses whichever API key is present (Claude first).
 * Every provider's output goes through the same validation in validate.ts.
 */

export { buildUserText, type ExtractInput, type Provider } from './prompt.js';

const PROVIDERS: Record<string, Provider> = { claude: claudeProvider, gemini: geminiProvider };

export function pickProvider(): Provider | null {
  const wanted = process.env.EXTRACTOR?.toLowerCase();
  if (wanted) {
    const p = PROVIDERS[wanted];
    if (!p) throw new Error(`Unknown EXTRACTOR "${wanted}". Use one of: ${Object.keys(PROVIDERS).join(', ')}`);
    return p;
  }
  return Object.values(PROVIDERS).find((p) => p.configured()) ?? null;
}

