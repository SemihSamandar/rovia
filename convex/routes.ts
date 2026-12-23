import { ConvexError, v } from 'convex/values';
import { action } from './_generated/server';
import { AREAS } from '../src/data/areas';
import { POIS } from '../src/data/pois';
import { INTERESTS, MAX_TRIP_DAYS, matchesInterest } from '../src/lib/types';

/**
 * Yapay zekâ ile rota: OpenRouter'a mekân listesini ve kullanıcı tercihlerini
 * gönderir, her gün için sıralı mekân kimlikleri alır. API anahtarı yalnızca
 * Convex ortam değişkeninde (OPENROUTER_API_KEY) durur; uygulamaya hiç girmez.
 * Saatler ve yürüme süreleri uygulamada hesaplanır.
 */

const DEFAULT_MODEL = 'anthropic/claude-haiku-5.5';
const TIMEOUT_MS = 60_000;

const LANG_NAMES = {
  tr: 'Turkish',
  en: 'English',
  de: 'German',
  fr: 'French',
  es: 'Spanish',
  it: 'Italian',
  ru: 'Russian',
  ar: 'Arabic',
} as const;

const lang = v.union(...(Object.keys(LANG_NAMES) as (keyof typeof LANG_NAMES)[]).map((l) => v.literal(l)));
const interest = v.union(...INTERESTS.map((i) => v.literal(i)));

const dayResult = v.object({ title: v.string(), summary: v.string(), stopIds: v.array(v.string()) });

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['days'],
  properties: {
    days: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'summary', 'stopIds'],
        properties: {
          title: { type: 'string', description: 'Short day title, max 5 words' },
          summary: { type: 'string', description: 'One sentence about the day' },
          stopIds: { type: 'array', items: { type: 'string' }, description: 'Exactly 5 place ids in visiting order' },
        },
      },
    },
  },
};

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export const generate = action({
  args: {
    lang,
    days: v.number(),
    interests: v.array(interest),
    areaId: v.string(),
    /** Haritadan seçilen kalış noktası; yoksa semt merkezi. */
    start: v.optional(v.object({ lat: v.number(), lng: v.number() })),
  },
  returns: v.object({ model: v.string(), days: v.array(dayResult) }),
  handler: async (ctx, args) => {
    // Yalnız giriş yapmış kullanıcılar; anahtarın başkalarınca harcanmasını önler.
    if (!(await ctx.auth.getUserIdentity())) throw new ConvexError('unauthenticated');
    const key = process.env.OPENROUTER_API_KEY;
    if (!key) throw new ConvexError('not-configured');
    const model = process.env.OPENROUTER_MODEL || DEFAULT_MODEL;

    const dayCount = Math.min(MAX_TRIP_DAYS, Math.max(1, Math.round(args.days) || 1));
    const area = AREAS.find((a) => a.id === args.areaId) ?? AREAS[0];
    const places = POIS.map((p) => ({
      id: p.id,
      name: p.name.en,
      category: p.category,
      lat: p.lat,
      lng: p.lng,
      open: `${hhmm(p.opens)}-${hhmm(p.closes)}`,
      visitMin: p.visitMin,
      ...(matchesInterest(p, args.interests) ? { matchesInterest: true } : {}),
      ...(p.sofra ? { foodStop: true } : {}),
      ...(p.bookable ? { ticketed: true } : {}),
    }));

    const system = [
      'You plan walking routes in Istanbul. Use ONLY place ids from the given list.',
      `Return exactly ${dayCount} day(s), in order. Each day has exactly 5 stops (never fewer, unless the list runs out of usable places).`,
      'Never use the same place twice in the whole trip.',
      'Every day starts at 09:00 from the start point and should end by 19:00; walking speed is about 4.5 km/h.',
      'Each stop must be open when the traveler arrives and stay open for its visitMin.',
      'Keep each day geographically compact to minimize walking; order stops along a sensible path.',
      `The traveler chose these interests: ${args.interests.join(', ') || 'none'}. Places with matchesInterest: true fit those interests (by main category or a tag).`,
      '- Pick stops with matchesInterest: true. Use a place without it only when no unused matching place fits the day.',
      '- Spread the chosen interests across each day instead of using only one category.',
      '- Give each day a title that reflects the interests it covers.',
      // Telefon da aynı kuralı uygular (src/lib/planner.ts placeFood); burada rota baştan doğru gelsin.
      args.interests.includes('food')
        ? '- Food: every day has exactly one foodStop, and it is always the 3rd stop of the day.'
        : '- Food: the traveler did not choose food. Never use a foodStop; all 5 stops are places to visit.',
      `Write title and summary in ${LANG_NAMES[args.lang]}.`,
    ].join('\n');
    const user = JSON.stringify({
      days: dayCount,
      interests: args.interests,
      start: { name: `near ${area.name}`, lat: args.start?.lat ?? area.lat, lng: args.start?.lng ?? area.lng },
      places,
    });

    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal: abort.signal,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'X-Title': 'SOFRAM' },
        body: JSON.stringify({
          model,
          max_tokens: 4000,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          response_format: { type: 'json_schema', json_schema: { name: 'trip_plan', strict: true, schema: SCHEMA } },
          provider: { require_parameters: true },
        }),
      });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      console.error('OpenRouter', res.status, (await res.text()).slice(0, 500));
      throw new ConvexError(`openrouter-${res.status}`);
    }
    const data = (await res.json()) as {
      model?: string;
      choices?: { finish_reason?: string; message?: { content?: string } }[];
    };
    const raw = data.choices?.[0]?.message?.content ?? '';
    let parsed: { days?: { title?: unknown; summary?: unknown; stopIds?: unknown }[] };
    try {
      // Bazı modeller JSON'u kod bloğu ya da açıklamayla sarar: ilk { ile son } arası.
      parsed = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
    } catch {
      console.error('OpenRouter: JSON çözülemedi', data.choices?.[0]?.finish_reason, raw.length, raw.slice(-300));
      throw new ConvexError('bad-response');
    }

    // Modelin cevabını doğrula: bilinmeyen ve tekrar eden mekânları at.
    const known = new Set(POIS.map((p) => p.id));
    const used = new Set<string>();
    const days = (parsed.days ?? []).slice(0, dayCount).map((d) => ({
      title: typeof d.title === 'string' ? d.title.slice(0, 80) : '',
      summary: typeof d.summary === 'string' ? d.summary.slice(0, 240) : '',
      stopIds: (Array.isArray(d.stopIds) ? d.stopIds : [])
        .filter((id): id is string => {
          if (typeof id !== 'string' || !known.has(id) || used.has(id)) return false;
          used.add(id);
          return true;
        })
        .slice(0, 5),
    }));
    if (days.length !== dayCount || days.some((d) => d.stopIds.length === 0)) {
      console.error('OpenRouter: eksik plan', JSON.stringify(days).slice(0, 500));
      throw new ConvexError('incomplete-plan');
    }
    return { model: data.model ?? model, days };
  },
});
