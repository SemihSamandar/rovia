import { ConvexError, v } from 'convex/values';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { action, internalMutation, internalQuery, type ActionCtx } from './_generated/server';
import { nextStopText, storyFor, type Season } from '../src/data/narration';
import { chatJson } from './openrouter';
import { POIS } from '../src/data/pois';

/**
 * Durak anlatımlarını OpenRouter'ın ses modeline (TTS, /audio/speech) seslendirtir.
 * Rota üretilirken çağrılır; uygulama mp3'leri indirip saklar, kullanıcı yola çıktığında
 * her durağın sesi telefonda hazırdır (internet gerekmez). Üretilen ses Convex
 * depolamasında önbelleğe alınır: aynı metin ikinci kez parayla seslendirilmez.
 * Model OPENROUTER_TTS_MODEL ile, ses OPENROUTER_TTS_VOICE_TR / _EN (ya da tüm diller için
 * OPENROUTER_TTS_VOICE) ile değiştirilebilir.
 */

/**
 * ElevenLabs Eleven v4: en ifadeli model, 90+ dil, 1.000 karakter ≈ $0.08, mp3.
 * Sesleri çok dilli (Türkçeye özel ses yok); dil `language_code` ile açıkça verilir.
 * Ucuz seçenek: OPENROUTER_TTS_MODEL=microsoft/mai-voice-2.1-flash ve
 * OPENROUTER_TTS_VOICE_TR=tr-TR-Aydin:MAI-Voice-2.1-Flash (≈ $0.015 / 1.000 karakter, yerli Türkçe ses).
 */
const DEFAULT_TTS_MODEL = 'elevenlabs/eleven-v4';
/** Sıcak, samimi anlatıcı tonlu kadın sesi; iki dilde de aynı ses. */
const DEFAULT_TTS_VOICES = {
  tr: 'matilda',
  en: 'matilda',
} as const;
/**
 * ElevenLabs metindeki köşeli parantezli ses etiketleriyle ([warmly], [excited] …) duygu katar.
 * Etiketleri seslendirmeden önce bir sohbet modeli ekler; sürüm değişince önbellek yenilenir.
 */
const AUDIO_TAGS_VERSION = 'tags1';
/** Etiketleme isteği başına en fazla metin (çıktı uzunluğu sınırı için). */
const TAG_BATCH = 6;
const TIMEOUT_MS = 90_000;
const CONCURRENCY = 5;
/** Bir istekte en fazla durak: 5 gün × 5 durak, biraz pay. */
export const MAX_ITEMS = 40;

export const season = v.union(v.literal('kis'), v.literal('ilkbahar'), v.literal('yaz'), v.literal('sonbahar'));

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export const cached = internalQuery({
  args: { keys: v.array(v.string()) },
  returns: v.array(v.object({ key: v.string(), url: v.string() })),
  handler: async (ctx, { keys }) => {
    const out: { key: string; url: string }[] = [];
    for (const key of keys) {
      const row = await ctx.db
        .query('narrations')
        .withIndex('by_key', (q) => q.eq('key', key))
        .first();
      const url = row && (await ctx.storage.getUrl(row.storageId));
      if (url) out.push({ key, url });
    }
    return out;
  },
});

export const save = internalMutation({
  args: { items: v.array(v.object({ key: v.string(), storageId: v.id('_storage') })) },
  returns: v.array(v.object({ key: v.string(), url: v.string() })),
  handler: async (ctx, { items }) => {
    const out: { key: string; url: string }[] = [];
    for (const { key, storageId } of items) {
      const existing = await ctx.db
        .query('narrations')
        .withIndex('by_key', (q) => q.eq('key', key))
        .first();
      // Aynı anda başka biri de üretmişse onunkini kullan, bizimkini sil.
      if (existing) await ctx.storage.delete(storageId);
      else await ctx.db.insert('narrations', { key, storageId });
      const url = await ctx.storage.getUrl(existing?.storageId ?? storageId);
      if (url) out.push({ key, url });
    }
    return out;
  },
});

/** Seslendirilecek bir metin; `id` çağıranın, sonuç bu kimlikle döner. */
export interface SpeechJob {
  id: string;
  text: string;
}

/**
 * Metinleri seslendirir ve Convex depolamasında önbelleğe alır: aynı model, ses, dil ve
 * metin ikinci kez parayla seslendirilmez. Dönen haritada yalnızca sesi hazır olanlar var
 * (seslendirilemeyen metinde uygulama cihaz sesine düşer).
 */
export async function synthesize(
  ctx: ActionCtx,
  lang: 'tr' | 'en',
  items: SpeechJob[],
): Promise<Map<string, string>> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new ConvexError('not-configured');
  const model = process.env.OPENROUTER_TTS_MODEL || DEFAULT_TTS_MODEL;
  const voice =
    process.env[`OPENROUTER_TTS_VOICE_${lang.toUpperCase()}`] ||
    process.env.OPENROUTER_TTS_VOICE ||
    DEFAULT_TTS_VOICES[lang];

  const tagged = model.startsWith('elevenlabs/');
  const keyBase = `${model}|${voice}|${lang}|${tagged ? AUDIO_TAGS_VERSION : ''}`;
  const jobs = await Promise.all(items.map(async (it) => ({ ...it, key: await sha256(`${keyBase}|${it.text}`) })));
  const urls = new Map<string, string>();
  for (const c of await ctx.runQuery(internal.narration.cached, { keys: [...new Set(jobs.map((j) => j.key))] })) {
    urls.set(c.key, c.url);
  }

  const missing = [...new Map(jobs.filter((j) => !urls.has(j.key)).map((j) => [j.key, j])).values()];
  // Yalnızca seslendirilecek (önbellekte olmayan) metinlere duygu etiketi eklenir.
  const spoken = tagged ? await addAudioTags(lang, missing) : new Map<string, string>();
  const stored: { key: string; storageId: Id<'_storage'> }[] = [];
  let next = 0;
  const worker = async () => {
    while (next < missing.length) {
      const job = missing[next++];
      try {
        const audio = await speak(apiKey, model, voice, lang, spoken.get(job.key) ?? job.text);
        stored.push({ key: job.key, storageId: await ctx.storage.store(audio) });
      } catch (e) {
        // Tek metnin sesi alınamazsa ötekiler sürer; uygulama orada cihaz sesine düşer.
        console.error('TTS başarısız', job.id, String(e).slice(0, 300));
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, missing.length) }, worker));
  if (stored.length) {
    for (const s of await ctx.runMutation(internal.narration.save, { items: stored })) urls.set(s.key, s.url);
  }

  const out = new Map<string, string>();
  for (const j of jobs) {
    const url = urls.get(j.key);
    if (url) out.set(j.id, url);
  }
  return out;
}

export const prepare = action({
  args: {
    lang: v.union(v.literal('tr'), v.literal('en')),
    items: v.array(v.object({ poiId: v.string(), season })),
  },
  returns: v.array(v.object({ poiId: v.string(), season, url: v.string() })),
  handler: async (ctx, args) => {
    if (!(await ctx.auth.getUserIdentity())) throw new ConvexError('unauthenticated');

    // Yalnız bilinen mekânlar; metin sunucuda kurulur (istemci rastgele metin seslendiremez).
    const byId = new Map(POIS.map((p) => [p.id, p]));
    const jobs: { poiId: string; season: Season; id: string; text: string }[] = [];
    for (const it of args.items.slice(0, MAX_ITEMS)) {
      const poi = byId.get(it.poiId);
      const id = `${it.poiId}|${it.season}`;
      if (!poi || jobs.some((j) => j.id === id)) continue;
      // Kayıtlı ses yürüme yönünü bilemez: "{Yon}" yerine "karşınızda".
      jobs.push({ ...it, id, text: storyFor(poi, args.lang, { season: it.season }) });
    }

    const urls = await synthesize(ctx, args.lang, jobs);
    return jobs.flatMap((j) => {
      const url = urls.get(j.id);
      return url ? [{ poiId: j.poiId, season: j.season, url }] : [];
    });
  },
});

/**
 * Duraklar arası kısa duyurular ("Sıradaki durağımız …"): rota hazırlanırken anlatımlarla
 * aynı sesle seslendirilir; uygulama yürüyüşte bu dosyayı çalar. Metin sunucuda kurulur.
 */
export const announce = action({
  args: {
    lang: v.union(v.literal('tr'), v.literal('en')),
    items: v.array(v.object({ id: v.string(), name: v.string(), last: v.boolean(), walkMin: v.number() })),
  },
  returns: v.array(v.object({ id: v.string(), url: v.string() })),
  handler: async (ctx, args) => {
    if (!(await ctx.auth.getUserIdentity())) throw new ConvexError('unauthenticated');
    const jobs = args.items.slice(0, MAX_ITEMS).map((it) => ({
      id: it.id,
      text: nextStopText(it.name.trim().slice(0, 80), args.lang, {
        last: it.last,
        walkMin: Math.min(240, Math.max(0, it.walkMin)),
      }),
    }));
    const urls = await synthesize(ctx, args.lang, jobs);
    return jobs.flatMap((j) => {
      const url = urls.get(j.id);
      return url ? [{ id: j.id, url }] : [];
    });
  },
});

const TAGS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['key', 'text'],
        properties: { key: { type: 'string' }, text: { type: 'string' } },
      },
    },
  },
};

/** Etiketleri atınca metin aynı kalmalı: model kelime değiştirdiyse etiketli hâli kullanılmaz. */
const plain = (t: string) => t.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Metinlere ElevenLabs ses etiketleri ekler (anahtar → etiketli metin). Başarısız olan ya da
 * metni bozan sonuçlar haritada yer almaz; o metin etiketsiz seslendirilir.
 */
async function addAudioTags(lang: 'tr' | 'en', jobs: { key: string; text: string }[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const language = lang === 'tr' ? 'Turkish' : 'English';
  const system = [
    `You direct a warm, expressive ${language} female tour guide narrating to a traveler on a walk in Istanbul.`,
    'Insert ElevenLabs inline audio tags into each text so the voice carries real emotion: warmth, wonder, curiosity, gentle humor, nostalgia.',
    'Tags are short English words in square brackets placed right before the words they color, e.g. [warmly], [excited], [curious], [softly], [awed], [smiling], [playfully], [nostalgic], [whispers], [short pause].',
    'Use about one tag every one or two sentences; a single short sentence gets one tag. Match each tag to the meaning of the sentence.',
    'NEVER change, add, remove, translate or reorder any word or punctuation of the original text. Only insert tags.',
    'Return every item with its key unchanged.',
  ].join('\n');
  const batches: { key: string; text: string }[][] = [];
  for (let i = 0; i < jobs.length; i += TAG_BATCH) batches.push(jobs.slice(i, i + TAG_BATCH));
  await Promise.all(
    batches.map(async (batch) => {
      try {
        const chars = batch.reduce((n, j) => n + j.text.length, 0);
        const { json } = await chatJson({
          system,
          user: JSON.stringify({ items: batch.map((j) => ({ key: j.key, text: j.text })) }),
          name: 'audio_tags',
          schema: TAGS_SCHEMA,
          maxTokens: Math.min(16000, Math.ceil(chars / 2) + 1500),
          timeoutMs: 90_000,
        });
        const items = (json as { items?: { key?: unknown; text?: unknown }[] }).items ?? [];
        for (const it of items) {
          const job = batch.find((j) => j.key === it.key);
          if (job && typeof it.text === 'string' && plain(it.text) === plain(job.text)) out.set(job.key, it.text);
        }
      } catch (e) {
        console.error('Ses etiketleri eklenemedi', String(e).slice(0, 300));
      }
    }),
  );
  if (jobs.length) console.log(`Ses etiketleri: ${out.size}/${jobs.length}`, [...out.values()][0]?.slice(0, 200) ?? '');
  return out;
}

async function speak(apiKey: string, model: string, voice: string, lang: 'tr' | 'en', input: string): Promise<Blob> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch('https://openrouter.ai/api/v1/audio/speech', {
      method: 'POST',
      signal: abort.signal,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'X-Title': 'SOFRAM' },
      body: JSON.stringify({
        model,
        input,
        voice,
        response_format: 'mp3',
        // ElevenLabs dili metinden tahmin eder; Türkçe anlatımda aksan şaşmasın diye açıkça ver.
        ...(model.startsWith('elevenlabs/') ? { provider: { options: { elevenlabs: { language_code: lang } } } } : {}),
      }),
    });
    if (!res.ok) throw new Error(`openrouter-tts-${res.status}: ${(await res.text()).slice(0, 300)}`);
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength < 1024) throw new Error(`ses çok kısa (${bytes.byteLength} bayt)`);
    return new Blob([bytes], { type: 'audio/mpeg' });
  } finally {
    clearTimeout(timer);
  }
}
