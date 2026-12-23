import { ConvexError, v } from 'convex/values';
import { action } from './_generated/server';
import { MAX_ITEMS, season, synthesize } from './narration';
import { chatJson } from './openrouter';
import { INTERESTS, MAX_TRIP_DAYS, type Interest } from '../src/lib/types';

/**
 * Hazır mekân listesi olmayan yerler (İstanbul'un Tarihi Yarımadası dışı) için rota:
 * 1. `places`: yapay zekâ kalış noktasının yakınındaki gerçek gezilecek yerleri önerir.
 *    Uygulama konumları Apple Haritalar'da doğrular ve günleri kendisi dizer.
 * 2. `narrate`: doğrulanan duraklar için yapay zekâ uzun, mevsimlik anlatım yazar ve
 *    anlatımlar hemen seslendirilir (narration.ts ile aynı önbellek).
 */

const contentLang = v.union(v.literal('tr'), v.literal('en'));
const interest = v.union(...INTERESTS.map((i) => v.literal(i)));
const CATEGORIES = INTERESTS;
type Category = Interest;

const place = v.object({
  name: v.string(),
  searchName: v.string(),
  category: interest,
  lat: v.number(),
  lng: v.number(),
  opens: v.number(),
  closes: v.number(),
  visitMin: v.number(),
  radiusM: v.number(),
  ticketed: v.boolean(),
  summary: v.string(),
});

const PLACES_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['places'],
  properties: {
    places: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'searchName', 'category', 'lat', 'lng', 'opens', 'closes', 'visitMin', 'radiusM', 'ticketed', 'summary'],
        properties: {
          name: { type: 'string', description: 'Name as travelers know it, in the output language' },
          searchName: { type: 'string', description: 'Official local name to search on a map, with town name' },
          category: { type: 'string', enum: [...CATEGORIES] },
          lat: { type: 'number' },
          lng: { type: 'number' },
          opens: { type: 'number', description: 'Opening time, minutes after midnight (always-open: 0)' },
          closes: { type: 'number', description: 'Closing time, minutes after midnight (always-open: 1440)' },
          visitMin: { type: 'number', description: 'Suggested visit length in minutes' },
          radiusM: { type: 'number', description: 'Meters from the given point at which a walker has arrived' },
          ticketed: { type: 'boolean' },
          summary: { type: 'string', description: 'One factual sentence about the place, in the output language' },
        },
      },
    },
  },
};

const LANG_NAME = { tr: 'Turkish', en: 'English' } as const;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n) || lo));

export const places = action({
  args: {
    lang: contentLang,
    days: v.number(),
    interests: v.array(interest),
    start: v.object({ lat: v.number(), lng: v.number() }),
    /** Seçilen yerin adı (aramadan), modele bağlam olarak. */
    label: v.optional(v.string()),
  },
  returns: v.object({ model: v.string(), places: v.array(place) }),
  handler: async (ctx, args) => {
    if (!(await ctx.auth.getUserIdentity())) throw new ConvexError('unauthenticated');
    const dayCount = Math.min(MAX_TRIP_DAYS, Math.max(1, Math.round(args.days) || 1));
    // Bir kısmı haritada doğrulanamayabilir: gerekenden biraz fazla iste.
    const want = Math.min(MAX_ITEMS, dayCount * 5 + 5);

    const system = [
      'You are a local travel expert who plans walking trips anywhere in the world.',
      `Suggest exactly ${want} real places worth visiting near the traveler's start point.`,
      'Only suggest places you are certain exist today, with accurate coordinates. Never invent places.',
      'Prefer places within about 3 km walking distance of the start; in sparse areas you may go up to 8 km.',
      'The start point may itself be a sight (the traveler can pick a landmark on the map). If it is worth visiting, include it as one of the places.',
      'Archaeological sites, museums, monuments, mosques, churches, viewpoints, parks, markets and well-known local eateries all count.',
      `The traveler's interests: ${args.interests.join(', ') || 'none'}. Most places should match them; add a few others for variety.`,
      // Yemek seçilmediyse yemek yeri istenmez (telefon onları rotaya koymaz).
      args.interests.includes('food')
        ? `Include about ${dayCount} food place(s) (category food): a traditional local eatery, one per day.`
        : 'The traveler did not choose food: do not suggest food or coffee places.',
      'opens/closes are typical local hours in minutes after midnight; for open-air places that are always open use 0 and 1440.',
      'radiusM: small building 50-80, large mosque or museum 100-150, big archaeological site or park 200-400.',
      `Write name and summary in ${LANG_NAME[args.lang]}. searchName is the official local name plus the town, for a map search.`,
    ].join('\n');
    const user = JSON.stringify({ start: { ...args.start, ...(args.label ? { name: args.label } : {}) }, days: dayCount });

    const { model, json } = await chatJson({ system, user, name: 'nearby_places', schema: PLACES_SCHEMA, maxTokens: 6000 });
    const raw = (json as { places?: unknown[] }).places ?? [];
    const seen = new Set<string>();
    const out = raw.flatMap((p) => {
      const r = p as Record<string, unknown>;
      const name = typeof r.name === 'string' ? r.name.trim().slice(0, 80) : '';
      const lat = Number(r.lat);
      const lng = Number(r.lng);
      if (!name || seen.has(name) || !Number.isFinite(lat) || !Number.isFinite(lng)) return [];
      seen.add(name);
      const category = CATEGORIES.includes(r.category as Category) ? (r.category as Category) : 'history';
      const opens = clamp(Number(r.opens), 0, 1440);
      const closes = clamp(Number(r.closes), opens + 30, 1440);
      return [
        {
          name,
          searchName: typeof r.searchName === 'string' && r.searchName.trim() ? r.searchName.trim().slice(0, 120) : name,
          category,
          lat,
          lng,
          opens,
          closes,
          visitMin: clamp(Number(r.visitMin), 10, 240),
          radiusM: clamp(Number(r.radiusM), 50, 400),
          ticketed: r.ticketed === true,
          summary: typeof r.summary === 'string' ? r.summary.trim().slice(0, 300) : '',
        },
      ];
    });
    if (!out.length) throw new ConvexError('no-places');
    return { model, places: out.slice(0, want) };
  },
});

const NARRATION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'text'],
        properties: { id: { type: 'string' }, text: { type: 'string' } },
      },
    },
  },
};

const SEASON_NAME = { kis: 'winter', ilkbahar: 'spring', yaz: 'summer', sonbahar: 'autumn' } as const;
/** Bir yapay zekâ isteğinde en fazla durak: cevap uzun, küçük gruplar paralel yazılınca çok daha hızlı. */
const CHUNK = 2;

export const narrate = action({
  args: {
    lang: contentLang,
    items: v.array(
      v.object({ id: v.string(), name: v.string(), category: interest, lat: v.number(), lng: v.number(), season }),
    ),
  },
  returns: v.array(v.object({ id: v.string(), text: v.string(), url: v.optional(v.string()) })),
  handler: async (ctx, args) => {
    if (!(await ctx.auth.getUserIdentity())) throw new ConvexError('unauthenticated');
    const items = args.items.slice(0, MAX_ITEMS).map((it) => ({ ...it, name: it.name.slice(0, 120) }));
    if (!items.length) return [];

    const system = [
      'You write spoken narration for a walking audio guide. It is read aloud by a text-to-speech voice when the traveler arrives at each place.',
      `Write in natural, warm, spoken ${LANG_NAME[args.lang]}, addressing the listener politely (in Turkish use "siz").`,
      'For each place write one flowing text of 110-160 words, in this order:',
      '1. One welcoming sentence that fits the given season.',
      '2. Four to six sentences: what the traveler sees in front of them, its history and one interesting story about it.',
      '3. One practical tip for visiting in that season.',
      'Refer to the place as being in front of the listener ("karşınızda" / "in front of you"); never say left or right.',
      'Accuracy matters more than color: use only facts you are confident about. Never invent dates, names, numbers or legends. Leave out anything you are unsure of instead of hedging: no disclaimers such as "this is not certain" or "ask a guide". A legend may be told once, introduced naturally ("rivayete göre" / "legend has it"). If you know little about a place, describe what can be seen and experienced there.',
      'No lists, headings, markdown, emojis or quotation marks. Return the id you were given with each text.',
    ].join('\n');

    const chunks: (typeof items)[] = [];
    for (let i = 0; i < items.length; i += CHUNK) chunks.push(items.slice(i, i + CHUNK));
    const texts = new Map<string, string>();
    await Promise.all(
      chunks.map(async (chunk) => {
        try {
          const user = JSON.stringify(
            chunk.map((it) => ({ id: it.id, name: it.name, category: it.category, lat: it.lat, lng: it.lng, season: SEASON_NAME[it.season] })),
          );
          const { json } = await chatJson({ system, user, name: 'narrations', schema: NARRATION_SCHEMA, maxTokens: 8000 });
          const ids = new Set(chunk.map((c) => c.id));
          for (const r of (json as { items?: { id?: unknown; text?: unknown }[] }).items ?? []) {
            if (typeof r.id === 'string' && ids.has(r.id) && typeof r.text === 'string' && r.text.trim()) {
              texts.set(r.id, r.text.trim().slice(0, 2000));
            }
          }
        } catch (e) {
          // Bir grubun anlatımı yazılamazsa o duraklar kısa özetle (cihaz sesiyle) kalır.
          console.error('Anlatım yazılamadı', String(e).slice(0, 300));
        }
      }),
    );

    const jobs = items.flatMap((it) => {
      const text = texts.get(it.id);
      return text ? [{ id: it.id, text }] : [];
    });
    const urls = await synthesize(ctx, args.lang, jobs);
    return jobs.map((j) => {
      const url = urls.get(j.id);
      return url ? { id: j.id, text: j.text, url } : { id: j.id, text: j.text };
    });
  },
});
