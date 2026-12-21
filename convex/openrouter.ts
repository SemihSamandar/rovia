import { ConvexError } from 'convex/values';

/**
 * OpenRouter'a JSON şemalı sohbet isteği. API anahtarı yalnızca Convex ortam değişkeninde
 * (OPENROUTER_API_KEY) durur. Model OPENROUTER_MODEL ile değiştirilebilir.
 */

const DEFAULT_MODEL = 'anthropic/claude-haiku-5.5';

export async function chatJson(opts: {
  system: string;
  user: string;
  name: string;
  schema: object;
  maxTokens: number;
  timeoutMs?: number;
}): Promise<{ model: string; json: unknown }> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new ConvexError('not-configured');
  const model = process.env.OPENROUTER_MODEL || DEFAULT_MODEL;

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), opts.timeoutMs ?? 120_000);
  let res: Response;
  try {
    res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: abort.signal,
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'X-Title': 'SOFRAM' },
      body: JSON.stringify({
        model,
        max_tokens: opts.maxTokens,
        messages: [
          { role: 'system', content: opts.system },
          { role: 'user', content: opts.user },
        ],
        response_format: { type: 'json_schema', json_schema: { name: opts.name, strict: true, schema: opts.schema } },
        provider: { require_parameters: true },
      }),
    });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    console.error('OpenRouter', opts.name, res.status, (await res.text()).slice(0, 500));
    throw new ConvexError(`openrouter-${res.status}`);
  }
  const data = (await res.json()) as {
    model?: string;
    choices?: { finish_reason?: string; message?: { content?: string } }[];
  };
  const raw = data.choices?.[0]?.message?.content ?? '';
  try {
    // Bazı modeller JSON'u kod bloğu ya da açıklamayla sarar: ilk { ile son } arası.
    return { model: data.model ?? model, json: JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) };
  } catch {
    console.error('OpenRouter: JSON çözülemedi', opts.name, data.choices?.[0]?.finish_reason, raw.length, raw.slice(-300));
    throw new ConvexError('bad-response');
  }
}
