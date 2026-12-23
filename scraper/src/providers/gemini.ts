import { ApiError, GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import type { Provider } from '../prompt.js';

/**
 * Google Gemini via the free tier of Google AI Studio (https://aistudio.google.com/apikey).
 *
 * Free-tier limits are low and change often, and the newest models are often "busy" (503).
 * So this provider works through a FALLBACK CHAIN of models:
 *
 *   primary = newest plain Flash (e.g. gemini-3.8-flash)
 *   backups = next two Flash models + the two newest Flash-Lite models (separate capacity)
 *
 * - Busy (503/500): switch to the next model immediately; skip the busy one for 2 minutes.
 * - Rate limited (429): skip that model until Google says it's free again; use the next.
 * - No/zero quota or daily quota gone: skip that model for the rest of the run.
 * - Whichever model last worked is tried first for the next page.
 *
 * The chain is built from the models your key can actually use, so it doesn't go stale.
 * Override it with GEMINI_MODELS=model-a,model-b,... (or a single GEMINI_MODEL).
 */
const OVERRIDE = (process.env.GEMINI_MODELS ?? process.env.GEMINI_MODEL ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const BACKUPS = 4;
const BUSY_COOLDOWN_MS = 2 * 60_000;
const MIN_INTERVAL_MS = Number(process.env.GEMINI_MIN_INTERVAL_MS ?? 6_000); // spacing between calls
const MAX_WAIT_FOR_FREE_MODEL_MS = 45_000; // if every model is cooling down, wait at most this long
const REQUEST_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS ?? 90_000); // a hung request counts as busy

let client: GoogleGenAI | null = null;
let nextSlot = 0;
let chain: string[] | null = null;
let chainPromise: Promise<string[]> | null = null; // built once, shared by concurrent pages
let active = 0; // index of the model that last worked
const benchedUntil = new Map<string, number>(); // model -> timestamp it can be used again

const version = (re: RegExp) => (n: string) => Number(re.exec(n)?.[1] ?? 0);
const FLASH = /^gemini-(\d+(?:\.\d+)?)-flash$/;
const LITE = /^gemini-(\d+(?:\.\d+)?)-flash-lite$/;

async function listGenerateModels(ai: GoogleGenAI): Promise<string[]> {
  const names: string[] = [];
  for await (const m of await ai.models.list()) {
    if (m.name && (m.supportedActions ?? []).includes('generateContent')) names.push(m.name.replace(/^models\//, ''));
  }
  return names;
}

async function buildChain(ai: GoogleGenAI): Promise<string[]> {
  if (OVERRIDE.length) return OVERRIDE;
  const names = await listGenerateModels(ai);
  const byNewest = (re: RegExp) => names.filter((n) => re.test(n)).sort((a, b) => version(re)(b) - version(re)(a));
  const flash = byNewest(FLASH);
  const lite = byNewest(LITE);
  if (!flash.length && !lite.length) {
    throw new Error('No Gemini Flash models available to this key; set GEMINI_MODELS in .env');
  }
  // Primary + 4 backups, mixing Flash and Flash-Lite so a busy model family has an escape.
  const preferred = [flash[0], flash[1], flash[2], lite[0], lite[1]].filter((m): m is string => Boolean(m));
  const rest = [...flash, ...lite].filter((m) => !preferred.includes(m));
  return [...preferred, ...rest].slice(0, 1 + BACKUPS);
}

/** Serialise calls and keep them MIN_INTERVAL_MS apart (safe with the scraper's worker pool). */
async function takeSlot() {
  const now = Date.now();
  const slot = Math.max(now, nextSlot);
  nextSlot = slot + MIN_INTERVAL_MS;
  if (slot > now) await new Promise((r) => setTimeout(r, slot - now));
}

/** Gemini's JSON-schema support is a subset: drop keys it doesn't need. */
function geminiSchema(zodSchema: z.ZodType): unknown {
  const { $schema, ...schema } = z.toJSONSchema(zodSchema) as Record<string, unknown>;
  void $schema;
  return schema;
}

/** Google's error bodies often say e.g. "Please retry in 34.5s". */
function retryAfterMs(e: ApiError): number | null {
  const m = /retry in ([\d.]+)s/i.exec(e.message);
  return m ? Math.ceil(Number(m[1]) * 1000) + 1000 : null;
}

const isDailyQuota = (e: ApiError) => e.status === 429 && /per ?day|daily/i.test(e.message);
const isZeroQuota = (e: ApiError) => e.status === 429 && /limit:\s*0\b/i.test(e.message);

/** Thrown when no model in the chain could take the request. */
class ChainExhausted extends Error {
  constructor(
    message: string,
    readonly reason: 'quota' | 'busy',
  ) {
    super(message);
  }
}

/** Next usable model, starting from the one that last worked. */
function pickModel(now: number): number | null {
  const c = chain!;
  for (let k = 0; k < c.length; k++) {
    const i = (active + k) % c.length;
    if ((benchedUntil.get(c[i]) ?? 0) <= now) return i;
  }
  return null;
}

function bench(model: string, ms: number, why: string) {
  benchedUntil.set(model, ms === Infinity ? Infinity : Date.now() + ms);
  const next = pickModel(Date.now());
  console.log(`    … ${model} ${why}${next !== null ? `, trying ${chain![next]}` : ''}`);
}

export const geminiProvider: Provider = {
  name: 'gemini',
  get model() {
    if (!chain) return OVERRIDE.length ? OVERRIDE.join(' → ') : `auto (newest Flash + ${BACKUPS} backups)`;
    return chain[active];
  },

  configured: () => Boolean(process.env.GEMINI_API_KEY),

  async extract(input, userText, spec) {
    const SYSTEM = spec.system;
    const jsonSchema = geminiSchema(spec.schema);
    client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    if (!chainPromise) {
      chainPromise = buildChain(client).then((c) => {
        console.log(`    (Gemini models: ${c[0]}, backups: ${c.slice(1).join(', ') || 'none'})`);
        return c;
      });
    }
    chain = await chainPromise;
    const parts =
      input.kind === 'pdf'
        ? [{ inlineData: { mimeType: 'application/pdf', data: input.base64 } }, { text: userText }]
        : [{ text: userText }];

    let useSchema = true;
    let waited = 0;
    const maxTries = chain.length * 3 + 2;

    for (let tries = 0; tries < maxTries; tries++) {
      let i = pickModel(Date.now());
      if (i === null) {
        // Everything is cooling down. Daily/zero quota everywhere = give up; otherwise wait briefly.
        const soonest = Math.min(...chain.map((m) => benchedUntil.get(m) ?? 0));
        if (soonest === Infinity) {
          throw new ChainExhausted('Gemini free-tier quota is used up on every model in the chain', 'quota');
        }
        const wait = Math.max(1000, soonest - Date.now());
        if (waited + wait > MAX_WAIT_FOR_FREE_MODEL_MS) {
          throw new ChainExhausted(`Every Gemini model in the chain (${chain.join(', ')}) is busy right now`, 'busy');
        }
        console.log(`    … all models busy, waiting ${Math.round(wait / 1000)}s`);
        await new Promise((r) => setTimeout(r, wait));
        waited += wait;
        i = pickModel(Date.now());
        if (i === null) continue;
      }
      const model = chain[i];

      await takeSlot();
      try {
        const res = await client.models.generateContent({
          model,
          contents: [{ role: 'user', parts }],
          config: {
            systemInstruction: useSchema
              ? SYSTEM
              : `${SYSTEM}\n\nReply with JSON only, matching this JSON Schema:\n${JSON.stringify(jsonSchema)}`,
            responseMimeType: 'application/json',
            ...(useSchema ? { responseJsonSchema: jsonSchema } : {}),
            temperature: 0,
            abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          },
        });

        const finish = res.candidates?.[0]?.finishReason;
        if (finish === 'MAX_TOKENS') throw new Error(`Output hit the token limit for ${input.url}`);
        if (finish === 'SAFETY' || finish === 'PROHIBITED_CONTENT') {
          throw new Error(`Gemini declined to process ${input.url} (${finish})`);
        }
        const text = res.text;
        if (!text) throw new Error(`Gemini returned no text for ${input.url} (finish reason: ${finish ?? 'unknown'})`);

        // Validate against the same schema Claude is held to: never trust raw JSON.
        let json: unknown;
        try {
          json = JSON.parse(text);
        } catch {
          throw new Error(`Gemini returned invalid JSON for ${input.url}`);
        }
        const parsed = spec.schema.safeParse(json);
        if (!parsed.success) {
          throw new Error(`Gemini output didn't match the schema for ${input.url}: ${parsed.error.issues[0]?.message}`);
        }
        active = i; // sticky: start here next page
        return parsed.data;
      } catch (e) {
        if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
          bench(model, BUSY_COOLDOWN_MS, `didn't answer within ${REQUEST_TIMEOUT_MS / 1000}s`);
          continue;
        }
        if (!(e instanceof ApiError)) throw e;

        if (e.status === 503 || e.status === 500) {
          bench(model, BUSY_COOLDOWN_MS, 'is busy');
          continue;
        }
        if (e.status === 429) {
          if (isDailyQuota(e) || isZeroQuota(e)) bench(model, Infinity, 'has no free quota left today');
          else bench(model, retryAfterMs(e) ?? 60_000, 'is rate-limited');
          continue;
        }
        if (e.status === 404) {
          bench(model, Infinity, 'is not available to this key');
          continue;
        }
        // Some models reject parts of a JSON schema: describe it in the prompt instead.
        if (e.status === 400 && useSchema && /schema/i.test(e.message)) {
          useSchema = false;
          continue;
        }
        throw e;
      }
    }
    throw new ChainExhausted(`Gave up on ${input.url} after trying every Gemini model`, 'busy');
  },

  isFatal(e) {
    if (e instanceof ChainExhausted) return e.reason === 'quota';
    if (!(e instanceof ApiError)) return false;
    if (e.status === 401 || e.status === 403) return true;
    return e.status === 400 && /api key/i.test(e.message);
  },

  describeError(e) {
    if (e instanceof ChainExhausted) {
      return e.reason === 'quota'
        ? `${e.message}. Run again tomorrow (finished pages are skipped).`
        : `${e.message}. Try again in a few minutes.`;
    }
    if (!(e instanceof ApiError)) return null;
    if (e.status === 400 && /api key/i.test(e.message)) return 'Gemini API key missing or invalid';
    if (e.status === 401 || e.status === 403) return 'Gemini API key rejected (check it in Google AI Studio)';
    return `Gemini API error ${e.status}: ${e.message.slice(0, 300)}`;
  },
};
