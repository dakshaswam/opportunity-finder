import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { Provider } from '../prompt.js';

const MODEL = process.env.CLAUDE_MODEL ?? 'claude-opus-5-5';

let client: Anthropic | null = null;

export const claudeProvider: Provider = {
  name: 'claude',
  model: MODEL,

  configured: () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),

  async extract(input, userText, spec) {
    // Zero-arg constructor reads ANTHROPIC_API_KEY (or an `ant auth login` profile).
    client ??= new Anthropic();
    const content: Anthropic.Beta.BetaContentBlockParam[] =
      input.kind === 'pdf'
        ? [
            { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: input.base64 } },
            { type: 'text', text: userText },
          ]
        : [{ type: 'text', text: userText }];

    const response = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      // Extraction is careful reading, not open-ended reasoning: medium effort is plenty.
      output_config: { effort: 'medium', format: betaZodOutputFormat(spec.schema) },
      // If a page trips a safety classifier, retry on the recommended fallback model instead of failing.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: spec.system,
      messages: [{ role: 'user', content }],
    });

    if (response.stop_reason === 'refusal') {
      throw new Error(`Model declined to process ${input.url} (${response.stop_details?.category ?? 'no category'})`);
    }
    if (response.stop_reason === 'max_tokens') {
      throw new Error(`Output hit max_tokens for ${input.url}; page may list too many items`);
    }
    if (!response.parsed_output) throw new Error(`Could not parse extraction for ${input.url}`);
    return spec.schema.parse(response.parsed_output); // re-validate: also gives the right type
  },

  isFatal: (e) => e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError,

  describeError(e) {
    if (e instanceof Anthropic.AuthenticationError) return 'Claude API key missing or invalid';
    if (e instanceof Anthropic.PermissionDeniedError) return 'Claude API key lacks permission (check billing/credits)';
    if (e instanceof Anthropic.RateLimitError) return 'Claude API rate limit hit; try again later';
    if (e instanceof Anthropic.APIError) return `Claude API error ${e.status}: ${e.message}`;
    return null;
  },
};
