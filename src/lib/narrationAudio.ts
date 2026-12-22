import { Directory, File, Paths } from 'expo-file-system';
import { api } from '../../convex/_generated/api';
import { seasonOf, type Season } from '../data/narration';
import { contentLang } from '../i18n/langs';
import { convexClient } from './convexClient';
import type { DayPlan, Profile } from './types';

/** İndirilen anlatımların klasörü (belgeler: sistem silmez, uygulama güncellemesinde kalır). */
const dir = () => new Directory(Paths.document, 'narration');

/** Duraktaki anlatımın telefondaki dosyası; yoksa null (o durakta cihaz sesi okur). */
export function narrationFile(name: string | undefined): File | null {
  if (!name) return null;
  const f = new File(dir(), name);
  return f.exists ? f : null;
}

/** Gezinin n. günü (1'den) hangi mevsime düşüyor: anlatımın girişi ve ipucu mevsimlik. */
function seasonForDay(arrival: string, day: number): Season {
  const [y, m, d] = arrival.split('-').map(Number);
  const date = y && m && d ? new Date(y, m - 1, d + day - 1) : new Date();
  return seasonOf(date);
}

/** URL'den kısa, dosya adına uygun bir özet (aynı ses → aynı dosya). */
function shortHash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/**
 * Plandaki her durağın anlatımını OpenRouter ses modeline seslendirtir (Convex üzerinden)
 * ve mp3'leri telefona indirir. Dönen planda her durağın `audio` alanı dolu olur; yürüyüşte
 * durağa yaklaşınca bu dosya çalar, internet gerekmez. Ses alınamayan duraklar boş kalır.
 */
export async function prepareNarration(plan: DayPlan[], profile: Profile): Promise<DayPlan[]> {
  const lang = contentLang(profile.lang);
  const client = await convexClient();
  const items = plan.flatMap((d) =>
    d.stops
      .filter((s) => !isDiscovered(s.poi.id))
      .map((s) => ({ poiId: s.poi.id, season: seasonForDay(profile.arrival, d.day) })),
  );
  if (!items.length) return plan;
  const res = await client.action(api.narration.prepare, { lang, items });
  const files = await download(
    res.map((r) => ({ key: `${r.poiId}|${r.season}`, name: `${r.poiId}-${r.season}-${lang}-${shortHash(r.url)}.mp3`, url: r.url })),
  );
  return plan.map((d) => {
    const season = seasonForDay(profile.arrival, d.day);
    return { ...d, stops: d.stops.map((s) => ({ ...s, audio: files.get(`${s.poi.id}|${season}`) })) };
  });
}

/** Yapay zekânın bulduğu (hazır listede olmayan) durak mı. */
export const isDiscovered = (poiId: string) => poiId.startsWith('ai-');

/**
 * Yapay zekânın bulduğu duraklar için: anlatımı yapay zekâ yazar, sunucu hemen seslendirir,
 * mp3'ler telefona iner. Anlatım metni durağın hikâyesi olur (ses inmezse cihaz sesi okur).
 */
export async function prepareDiscoveredNarration(plan: DayPlan[], profile: Profile): Promise<DayPlan[]> {
  const lang = contentLang(profile.lang);
  const client = await convexClient();
  const items = plan.flatMap((d) =>
    d.stops.map((s) => ({
      id: s.poi.id,
      name: s.poi.name[lang],
      category: s.poi.category,
      lat: s.poi.lat,
      lng: s.poi.lng,
      season: seasonForDay(profile.arrival, d.day),
    })),
  );
  if (!items.length) return plan;
  const res = await client.action(api.discover.narrate, { lang, items });
  const text = new Map(res.map((r) => [r.id, r.text]));
  const files = await download(
    res.flatMap((r) => (r.url ? [{ key: r.id, name: `${r.id}-${lang}-${shortHash(r.url)}.mp3`, url: r.url }] : [])),
  );
  return plan.map((d) => ({
    ...d,
    stops: d.stops.map((s) => {
      const story = text.get(s.poi.id);
      return {
        ...s,
        poi: story ? { ...s.poi, story: { ...s.poi.story, [lang]: story } } : s.poi,
        audio: files.get(s.poi.id),
      };
    }),
  }));
}

/** Sesleri indirir (varsa yeniden indirmez); dönen harita: anahtar → dosya adı. */
async function download(entries: { key: string; name: string; url: string }[]): Promise<Map<string, string>> {
  const folder = dir();
  if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
  const files = new Map<string, string>();
  await Promise.all(
    entries.map(async (e) => {
      const file = new File(folder, e.name);
      try {
        if (!file.exists || file.size === 0) await File.downloadFileAsync(e.url, file, { idempotent: true });
        files.set(e.key, e.name);
      } catch (err) {
        console.warn('Anlatım indirilemedi:', e.key, err);
      }
    }),
  );
  return files;
}

/**
 * Duraklar arası duyuruları ("Sıradaki durağımız …") anlatımla aynı sesle seslendirtir ve
 * indirir; her durağın `announce` alanı dolar. Günün ilk durağında duyuru yok.
 */
export async function prepareAnnouncements(plan: DayPlan[], profile: Profile): Promise<DayPlan[]> {
  const lang = contentLang(profile.lang);
  const items = plan.flatMap((d) =>
    d.stops.flatMap((s, i) =>
      i === 0 ? [] : [{ id: `${d.day}-${i}`, name: s.poi.name[lang], last: i === d.stops.length - 1, walkMin: s.walkMin }],
    ),
  );
  if (!items.length) return plan;
  const client = await convexClient();
  const res = await client.action(api.narration.announce, { lang, items });
  const files = await download(
    res.map((r) => ({ key: r.id, name: `duyuru-${lang}-${shortHash(r.url)}.mp3`, url: r.url })),
  );
  return plan.map((d) => ({
    ...d,
    stops: d.stops.map((s, i) => ({ ...s, announce: files.get(`${d.day}-${i}`) })),
  }));
}

/** Plan dışında kalan (eski rotalardan) sesleri siler; anlatım ve duyuru dosyaları kalır. */
export function pruneNarration(plan: DayPlan[]) {
  const keep = new Set<string>();
  for (const d of plan)
    for (const s of d.stops) {
      if (s.audio) keep.add(s.audio);
      if (s.announce) keep.add(s.announce);
    }
  cleanup(keep);
}

function cleanup(keep: Set<string>) {
  const folder = dir();
  if (!folder.exists) return;
  for (const entry of folder.list()) {
    if (entry instanceof File && !keep.has(entry.name)) {
      try {
        entry.delete();
      } catch {
        // önemsiz
      }
    }
  }
}
